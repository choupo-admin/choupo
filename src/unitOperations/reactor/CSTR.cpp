/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

#include "thermo/phase/PurePhase.H"
#include "CSTR.H"
#include "thermo/PropertyDomainError.H"
#include "core/PropertySourceLog.H"
#include "thermo/LiquidPropertyDoor.H"
#include "CatalystPellet.H"
#include "ReactionHeat.H"
#include "ReactorOutlet.H"
#include "core/Advisory.H"
#include "core/Constants.H"
#include "core/InfeasibleTrial.H"
#include "thermo/reaction/ExpressionRate.H"
#include "thermo/reaction/ReactionRate.H"
#include "thermo/reaction/Reaction.H"
#include "solver/NewtonRaphson.H"
#include "solver/NewtonND.H"
#include "unitOperations/flash/StreamEquilibrium.H"   // the ONE resolve-and-price home

#include <cmath>
#include <iomanip>
#include <iostream>
#include <limits>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>
#include <memory>
namespace Choupo {

namespace {

//  ---- THE DUTY IS PRICED ON THE STATE THE STREAMS CARRY (2026-09-27) ------
//
//  Both duty sites below used to price the inlet and the outlet with
//  `H_stream_formation(T, P, vf, z)` -- a QUALITY BLEND at the overall
//  composition z, carrying the inlet's vapour fraction onto the outlet --
//  while the energy report resolves every unpinned stream at its own
//  (T, P, z) and prices the equilibrium phases.  The two agree on every
//  single-phase stream and part on every two-phase one.  The flagship
//  plant's fermentor is the witness: its outlet at 310 K carries 12.2 kmol/h
//  of CO2 the report resolves as a vapour, the unit priced it on the blend,
//  and the row read dH = -168.7729 kW against a declared Q = -205.7716 kW
//  (82.02 %) -- +36.9987 kW of that plant's first law, on one reactor.  The
//  family is CLAUDE.md 6's: THE STATE A UNIT COMPUTES WITH IS NOT THE STATE
//  ITS STREAMS CARRY.  Now both terms go through `flashState::priceState`,
//  the call the report's own rule is, and the two cannot part.
scalar cstrDutyKW(scalar                            F_in_kmols,
                  scalar                            T_in,
                  scalar                            P,
                  bool                              pinned_in,
                  scalar                            vf_in,
                  const sVector&                    z_in,
                  const std::vector<ProcessStream>& produced,
                  const ThermoPackage&              thermo)
{
    const scalar H_in_kW = flashState::priceState(T_in, P, z_in, F_in_kmols,
        pinned_in, vf_in, thermo, "cstr inlet", nullptr);
    scalar H_out_kW = 0.0;
    //  An outlet this unit produced is UNPINNED (it pins nothing), exactly as
    //  the report will read it.
    for (const auto& s : produced)
        H_out_kW += flashState::priceState(s.T, P, s.z, s.F, false, s.vf,
                                           thermo, "cstr outlet", nullptr);
    return H_out_kW - H_in_kW;   // F[kmol/s]*h[kJ/kmol] = kW
}

//  The unit's name, for the outlet-state locus (the flowsheet names the dict).
std::string unitNameOf(const DictPtr& dict)
{
    return !dict->name().empty() ? dict->name()
                                 : dict->lookupWordOrDefault("name", "cstr");
}

//  ---- THE FEED'S VOLUMETRIC FLOW, BY THE PHASE THE FEED IS IN -------------
//  (DEV.md 4c C378 pilot plan, Q6; defect 2.)  The unit's model is a constant
//  volumetric flow Q, fixed at the feed: C_i = F_i / Q, tau = V_R / Q.  Until
//  2026-11-13 Q was F * sum z_i Vliq_i (each record's 25 C liquid volume)
//  WHATEVER the feed's phase: the water-gas shift fed at 600 K and 10 bar, a
//  gas, was given a space time 186 times its own.  The feed's phase is a
//  RESULT -- the `vf_in` both solve paths already hold, from
//  `flashState::resolvedInletVaporFraction` (StreamEquilibrium.H), never a
//  declared flag -- and THIS is the one place that reads it for Q:
//    * all liquid (vf = 0): the liquid basis, M / rho_L from the property
//      kernel at the feed state (C378 pilot; until then the 25 C volumes);
//    * all vapour (vf = 1): Q = F / rho_molar, the package's VAPOUR density
//      at the feed state (the case's equation of state, ThermoPackage::density);
//    * two phases: the liquid basis, kept and ANNOUNCED once per unit with the
//      vapour fraction (a stirred liquid carrying a trace of gas, the
//      fermentors' CO2, is what the model still means; a real two-phase
//      reactor is not this model).
enum class FeedBasis { liquid, vapour, twoPhaseOnLiquid };

FeedBasis feedBasisOf(scalar vf_in)
{
    if (vf_in >= 1.0 - 1.0e-9) return FeedBasis::vapour;
    if (vf_in > 1.0e-9)        return FeedBasis::twoPhaseOnLiquid;
    return FeedBasis::liquid;
}

//  The words a rate law is told about c[i] (RateOffer::concentrationBasis).
const char* concentrationBasisWords(FeedBasis b)
{
    return b == FeedBasis::vapour
        ? "F_i / Q, Q on the gas basis F * v_vapour(T_feed, P_feed) from the case's equation of state"
        : "F_i / Q, Q on the liquid basis F M / rho_liquid at the feed state (the property kernel's method for the feed's constituents)";
}

//  A vapour volume from the equation of state is not a liquid property: its
//  own tag, under its own property word, in the same per-unit table.
const NamedSource vapourVolumeEquationOfState
    { "kernel.vapourVolume.equationOfState",
      "property kernel: the feed is all vapour, so its molar volume is the vapour's, from the case's equation of state at the feed temperature and pressure (not a liquid property)" };

struct FeedFlow
{
    scalar    Q     = 0.0;    // m3/s
    scalar    vMol  = 0.0;    // m3/mol
    FeedBasis basis = FeedBasis::liquid;
};

FeedFlow feedVolumetricFlow(const ThermoPackage& thermo, scalar F_in /*mol/s*/,
                            const sVector& z_in, scalar T, scalar P,
                            scalar vf_in, const std::string& unit)
{
    const std::size_t n = thermo.n();
    FeedFlow f;
    f.basis = feedBasisOf(vf_in);
    if (f.basis == FeedBasis::vapour)
    {
        scalar Mbar = 0.0;                                   // g/mol
        for (std::size_t i = 0; i < n; ++i) Mbar += z_in[i] * thermo.comp(i).MW();
        const scalar rhoV = thermo.density(T, P, z_in, DensityPhase::Vapour);   // kg/m3
        const scalar M_kg = Mbar * 1.0e-3;                   // kg/mol
        f.vMol = M_kg / rhoV;
        f.Q    = F_in * f.vMol;
        PropertySourceLog::instance().useHere("vapourVolume", vapourVolumeEquationOfState,
            "kernel", took(f.vMol, T, P, compositionKey(z_in)), "applied");
        return f;
    }
    //  THE LIQUID BASIS: the property kernel's density at the FEED state
    //  (C378 pilot, ruling 2), over the constituents present -- the method
    //  resolved once per constituent set, the use recorded by the kernel.
    {
        scalar Mbar = 0.0;                                   // g/mol
        for (std::size_t i = 0; i < n; ++i) Mbar += z_in[i] * thermo.comp(i).MW();
        liquidProperty::Request ask;
        ask.thermo = &thermo; ask.T = T; ask.P = P; ask.x = z_in;
        const scalar rhoL = liquidProperty::density(ask).value;     // kg/m3
        f.vMol = (Mbar * 1.0e-3) / rhoL;                             // m3/mol
    }
    f.Q = F_in * f.vMol;
    if (f.basis == FeedBasis::twoPhaseOnLiquid)
    {
        std::ostringstream m;
        m << "the feed is TWO-PHASE (vapour fraction "
          << vf_in << "), but the concentrations stay on the LIQUID basis"
             " F / rho_liquid(feed): this unit is a stirred liquid of constant"
             " volumetric flow, and the vapour's volume is not in Q";
        if (AdvisoryLog::instance().addAnnouncedOnce("cstrTwoPhaseFeed:" + unit,
                "approximation", "info", "cstr " + unit, m.str()))
            std::cout << "  [cstr] " << m.str() << "\n";
    }
    return f;
}

} // namespace

int CSTR::solve(const DictPtr& dict,
                const ThermoPackage& thermo,
                int verbosity)
{
    auto feedDict = dict->subDict("feed");
    auto operDict = dict->subDict("operation");
    auto compDict = dict->subDict("composition");
    // `reaction` is read AFTER the multi-reaction branch below: a multi-reaction
    // unit declares `reactions ( r1 r2 );` and carries no single `reaction`.

    const scalar F_in_kmols = feedDict->lookupScalar("F",   Dims::molarFlow);
    const scalar T          = feedDict->lookupScalar("T",   Dims::temperature);
    const scalar V_R        = operDict->lookupScalar("V_R", Dims::volume);

    const std::size_t n = thermo.n();
    sVector z_in(n, 0.0);
    scalar zsum = 0.0;
    for (const auto& key : compDict->keys())
    {
        std::size_t i = thermo.indexOf(key);
        z_in[i] = compDict->lookupScalar(key);
        zsum   += z_in[i];
    }
    for (auto& v : z_in) v /= zsum;

    // Inlet vapour fraction -- the INLET's, read for pricing the inlet (the
    // T-solves price the outlet's own state, C77).
    // It is NOT the outlet's: since C73 (2026-10-17) the product is
    // published at its OWN equilibrium (`reactorOutlet::outletState`), the
    // old "a reactor is not a phase-change device, the product leaves in the
    // phase it entered" having published a liquid feed's gas at vf = 0.
    // The flowsheet does NOT infer it before this unit runs: an UNPINNED
    // authored feed carries the default 0, so it is resolved here at its own
    // (T, P, z), single phase included (R-E2; DEV.md C33/C34).  A produced
    // feed keeps its producer's answer, a pinned one its declaration.
    const scalar vf_in = flashState::resolvedInletVaporFraction(
        feedDict, T, feedDict->lookupScalarOrDefault("P", 101325.0), z_in,
        thermo, "cstr inlet");

    // ---- MULTI-REACTION?  `reactions ( r1 r2 ... );` -----------------
    //  R coupled design equations solved together; the single-reaction path
    //  below (`reaction <name>;`, bracketed Newton-1D) is ISOTHERMAL; with
    //  another thermalMode the one reaction goes through here too (C288).
    if (dict->hasDictList("reactions")
        || reactorOutlet::kineticThermalMode(*operDict, "cstr", unitNameOf(dict)) != "isothermal")
        return solveMultiReaction(dict, thermo, verbosity, F_in_kmols, T,
                                  feedDict->lookupScalarOrDefault("P", 101325.0),
                                  V_R, vf_in, z_in);

    //  ---- THE OPERATING TEMPERATURE, when the case declares one ---------
    //
    //  The model's own note on thermalMode reads "isothermal (default -- T
    //  IMPOSED, duty a result)", and the case author read that note.  The code
    //  did not honour it: it took T from the FEED and there was no way to
    //  impose another, so `operation { T 310 K; }` sat in the dict doing
    //  nothing.  The ChemicalPlantTutorial fermenter declared
    //
    //      T  310 K;        // isothermal (mild fermentation temperature)
    //
    //  and ran at 314.95 K -- five degrees hotter than the temperature the
    //  lesson is about, with the yeast's tolerance being the whole point.
    //  (Found by the unread-key diagnostic on its first pass over the corpus,
    //  which is what that instrument is for.)
    //
    //  ABSENT the key, T_react == the feed temperature: every existing case is
    //  byte-identical.  Declared, it is the reactor's temperature -- the
    //  kinetics run at it, the outlet leaves at it, and the duty (an exact
    //  H_out - H_in on the elements datum, already general) picks up the
    //  sensible heating without any change here.
    const scalar T_react =
        operDict->lookupScalarOrDefault("T", T, Dims::temperature);
    if (T_react != T && verbosity >= 2)
        std::cout << "  [cstr] operating temperature IMPOSED: " << T_react
                  << " K (feed enters at " << T << " K) -- the duty below"
                     " carries the sensible heating\n";

    auto rxnDict = dict->subDict("reaction");

    // ---- Reaction stoichiometry & kinetics --------------------------
    sVector nu   (n, 0.0);
    sVector order(n, 0.0);
    auto stoich = rxnDict->lookupDictList("stoichiometry");
    for (const auto& s : stoich)
    {
        std::size_t i = thermo.indexOf(s->lookupWord("component"));
        nu[i]    = s->lookupScalar("nu");
        order[i] = Reaction::forwardOrder(*s, nu[i],
            s->lookupWord("component"), "CSTR");
    }
    const std::string limiting = rxnDict->lookupWord("limitingReactant");
    const std::size_t iLim = thermo.indexOf(limiting);
    if (nu[iLim] >= 0.0)
        throw std::runtime_error("CSTR: limitingReactant '" + limiting
            + "' has non-negative ν -- must be a reactant");
    //  A declared `heatOfReaction {}` is compared with the formation route and
    //  reported; the duty below is the streams' enthalpy difference either way.
    const auto declaredHeatKpis = steadyDeclaredHeats(thermo, { rxnDict },
        { rxnDict->name() }, { nu }, "cstr", unitNameOf(dict), "isothermal");

    auto kinDict = rxnDict->subDict("kinetics");
    const std::string ktype = kinDict->lookupWord("type");
    if (ktype != "Arrhenius")
        throw std::runtime_error("CSTR: the single-reaction path (`reaction <name>;`)"
            " reads `kinetics { type Arrhenius; }` only -- its Damkohler number and"
            " closed-form checks are about that law (got '" + ktype + "').  Every"
            " other law -- LHHW, `type expression`, a law registered from the"
            " case's code/ -- is read on the multi-reaction path: declare the"
            " reaction in a `reactions ( <name> );` list (one element is fine).");
    const scalar A_pre = kinDict->lookupScalar("A");
    const scalar Ea    = kinDict->lookupScalar("Ea");

    const scalar k = Reaction::arrheniusRate(A_pre, Ea, T_react);

    // Optional reversible reaction:
    //   When `reversible true;` is set on the reaction, the reverse rate
    //   constant follows from detailed balance, k_rev = k_fwd / Kc, with Kc
    //   the concentration-basis equilibrium constant (Reaction::equilibriumKc).
    const bool reversible = rxnDict->lookupWordOrDefault("reversible", "false") == "true";
    scalar K_eq = 0.0;
    scalar k_rev = 0.0;
    if (reversible)
    {
        Reaction::refuseLiquidBasisDetailedBalance(*rxnDict, nu,
            rxnDict->name(), "CSTR");
        Reaction::refuseNonMassActionDetailedBalance(*rxnDict,
            rxnDict->name(), "CSTR");
        K_eq  = Reaction::equilibriumKc(thermo, nu, T_react);
        k_rev = k / K_eq;
    }

    // CATALYST LOADING -- the SAME conversion the multi-reaction path applies:
    // r[mol/(m3.s)] = 1000 * rho_cat[kg/m3] * r[mol/(g.s)].  Until 2026-08-30
    // only `reactions ( ... )` read this key: the single-reaction grammar left
    // a declared loading UNREAD, so per-gram rate constants ran as if already
    // volumetric -- wrong by 1000*rho_cat, at exit 0.  Two grammars, one
    // physics.  Absent (the homogeneous case) the factor is 1 and nothing
    // changes.
    const scalar catLoad   = operDict->lookupScalarOrDefault("catalystLoading", 0.0);  // kg/m^3
    const scalar catFactor = (catLoad > 0.0) ? 1000.0 * catLoad : 1.0;
    announceUnresolvedPellet("cstr", catLoad, verbosity);

    // ---- Convert to mol/s for the inner arithmetic ------------------
    // Stream F is kmol/s SI; we use mol/s inside this routine
    // because the thermo's Cp / ΔH are reported per mole.
    const scalar F_in = F_in_kmols * 1000.0;         // mol/s
    sVector F_i_in(n);
    for (std::size_t i = 0; i < n; ++i) F_i_in[i] = z_in[i] * F_in;

    // Feed molar volume (m³/mol) — assumed constant inside reactor; its
    // basis follows the feed's resolved phase (feedVolumetricFlow above).
    const FeedFlow feedQ = feedVolumetricFlow(thermo, F_in, z_in, T,
        feedDict->lookupScalarOrDefault("P", 101325.0), vf_in, unitNameOf(dict));
    const scalar V_mol_in = feedQ.vMol;
    const scalar Q = feedQ.Q;                // m³/s (feed volumetric flow)
    const scalar tau = V_R / Q;              // s    (residence time)

    if (verbosity >= 3)
    {
        std::cout << "Feed:        F = " << (F_in_kmols * 3600.0) << " kmol/h  ("
                  << F_in << " mol/s)\n"
                  << "Reactor:     V_R = " << V_R << " m³\n"
                  << "Temperature: T = " << T_react << " K  (the reactor's; the kinetics run at it)\n"
                  << "Feed comp.:\n";
        for (std::size_t i = 0; i < n; ++i)
            std::cout << "  " << thermo.comp(i).name() << "  = " << z_in[i] << "\n";

        std::cout << "\nKinetics:\n"
                  << "  type:   Arrhenius"
                  << (reversible ? "  (reversible)\n" : "\n")
                  << "  k_fwd:  " << std::scientific << std::setprecision(4) << k
                  << "  (units depend on rate-law order)\n"
                  << "  A_pre:  " << A_pre << "\n"
                  << "  Ea:     " << Ea << "  J/mol\n";
        if (reversible)
        {
            const auto eq = Reaction::equilibrium(thermo, nu, T_react);
            std::cout << "  Kp(T):  " << std::scientific << std::setprecision(4)
                      << eq.Kp << "   Σν = " << std::showpos << eq.sumNu
                      << std::noshowpos << "\n"
                      << "  Kc(T):  " << eq.Kc
                      << "  (= Kp·(P°/RuT)^Σν, concentration basis)\n"
                      << "  k_rev = k_fwd / Kc = " << k_rev << "\n";
        }
        if (feedQ.basis == FeedBasis::vapour)
            std::cout << "\nFeed basis:  all vapour at the feed (T, P) -- v_mol from the"
                         " case's equation of state, concentrations on the gas basis";
        std::cout << "\nFeed v_mol  = " << std::scientific << V_mol_in
                  << " m³/mol\nVolumetric Q = " << Q << " m³/s\n"
                  << "Residence τ  = " << std::fixed << std::setprecision(4)
                  << tau << " s  (= " << (tau/60.0) << " min)\n\n";
    }

    // ---- Residual for Newton in ξ -----------------------------------
    // Irreversible:  g(ξ) = ξ - k V_R Π_j C_j(ξ)^β_j = 0
    // Reversible:    g(ξ) = ξ - (k_fwd · Π_react C^a - k_rev · Π_prod C^b) V_R
    //                (orders default to |ν| on each side when reversible)
    //  THE FORWARD EXTENT STOPS WHERE THE FIRST CONSUMED SPECIES RUNS OUT
    //  (C498, review R-011), not where the NAMED limiting reactant does:
    //  `limitingReactant` is the reference of the reported conversion X and
    //  nothing more.  Bounding by it alone let a zero-order law (the acid in
    //  cstr01_first_order) drive another reactant to a mole fraction of
    //  -0.357 at 100 % "converged".  Every nu < 0 species bounds the extent;
    //  the reverse extent, when the reaction may run backwards (reversible
    //  law, a product present in the feed), is bounded the same way by the
    //  species with nu > 0.
    scalar xi_max   = std::numeric_limits<scalar>::infinity();
    std::size_t iOut = iLim;                              // runs out first
    for (std::size_t j = 0; j < n; ++j)
        if (nu[j] < 0.0 && F_i_in[j] / (-nu[j]) < xi_max)
        {
            xi_max = F_i_in[j] / (-nu[j]);
            iOut   = j;
        }
    scalar xi_back = std::numeric_limits<scalar>::infinity();
    for (std::size_t j = 0; j < n; ++j)
        if (nu[j] > 0.0 && F_i_in[j] / nu[j] < xi_back)
            xi_back = F_i_in[j] / nu[j];
    if (!std::isfinite(xi_back)) xi_back = 0.0;
    auto rate = [&](scalar xi)
    {
        scalar r_fwd = k;
        for (std::size_t j = 0; j < n; ++j)
        {
            if (order[j] == 0.0) continue;
            scalar Fj = F_i_in[j] + nu[j] * xi;
            if (Fj < 0.0) Fj = 0.0;
            scalar Cj = Fj / Q;
            r_fwd *= std::pow(Cj, order[j]);
        }
        if (!reversible) return catFactor * r_fwd;
        // Reverse term: products are species with nu > 0; their kinetic
        // order on the reverse leg defaults to nu (mass-action) when not
        // overridden.  Reactants don't appear in the reverse rate.
        scalar r_rev = k_rev;
        for (std::size_t j = 0; j < n; ++j)
        {
            if (nu[j] <= 0.0) continue;
            scalar Fj = F_i_in[j] + nu[j] * xi;
            if (Fj < 0.0) Fj = 0.0;
            scalar Cj = Fj / Q;
            r_rev *= std::pow(Cj, nu[j]);   // mass-action on products
        }
        return catFactor * (r_fwd - r_rev);
    };

    //  THE MONOTONE-BRACKET AID BELOW IS A CLAIM, and the declared law
    //  decides whether it is true.  g(xi) = xi - rate(xi)*V_R is monotone
    //  increasing when the forward rate cannot RISE with conversion: every
    //  declared nonzero order sits on a REACTANT (nu < 0; nu = 0 is a
    //  spectator whose concentration never moves) and is positive.  (The
    //  reverse leg is mass-action on products, which only helps.)  An
    //  AUTOCATALYTIC order (on a product) or a NEGATIVE order breaks that:
    //  g can then hold several roots, and the bracket tightening in
    //  newton1D -- which has only monotone modes -- can expel the true one
    //  and report a wrong conversion at exit 0.  REFUSE, naming the solver
    //  that makes no such claim: the multi-reaction grammar's NewtonND
    //  handles the same law with a full Jacobian and no monotone aid.
    for (std::size_t j = 0; j < n; ++j)
        if (order[j] != 0.0 && (nu[j] > 0.0 || order[j] < 0.0))
            throw std::runtime_error("CSTR: the declared rate law puts a "
                + std::string(order[j] < 0.0 ? "NEGATIVE order"
                                             : "forward order on a PRODUCT")
                + " ('" + thermo.comp(j).name() + "', nu "
                + std::to_string(nu[j]) + ", order "
                + std::to_string(order[j]) + ") -- the single-reaction "
                  "extent Newton relies on g(xi) being monotone, which this "
                  "law does not guarantee, so it could report a wrong root "
                  "silently.  Declare the reaction under `reactions ( ... )` "
                  "instead: the multi-reaction path solves it from the feed "
                  "(xi = 0) and, for a one-reaction set, finds every root of "
                  "the extent equation at the reported temperature and "
                  "announces them with their stability.");

    auto g  = [&](scalar xi) { return xi - rate(xi) * V_R; };
    auto dg = [&](scalar xi)
    {
        const scalar h = std::max(1.0e-6 * xi_max, 1.0e-12);
        return (g(xi + h) - g(xi - h)) / (2.0 * h);
    };

    //  The extent's own scale (the largest the reaction can go).  The stopping
    //  tolerance below is the historical one (an absolute floor of 1 mol/s in
    //  max(), which every shipped case at ordinary scale converges well past);
    //  what makes the answer RELATIVE is the check after the solve, which
    //  holds the residual to 1e-6 of this scale and polishes with a relative
    //  1e-9 when the first stop was too loose for a small flow (C498, R-012: a
    //  1e-9 mol/s residual is 1e-3 of a flow of 1e-6 mol/s).
    const scalar xiScale = (xi_max > 0.0) ? xi_max : std::max(F_in, 1.0e-300);
    solver::NROptions nro;
    nro.tolerance          = 1.0e-9 * std::max(xi_max, 1.0);
    nro.maxIter            = 80;
    nro.lower              = 0.0;
    nro.upper              = 0.9999 * xi_max;
    //  The reaction runs BACKWARDS at the feed (net rate < 0: a reversible law
    //  with product in the feed beyond equilibrium): the root is a negative
    //  extent, bounded by the products' amounts.
    if (reversible && g(0.0) > 0.0)
        nro.lower = -0.9999 * xi_back;
    nro.bracket            = true;
    nro.monotoneIncreasing = true;          // PROVEN above: no product/negative order
    nro.maxStep            = 0.25 * xi_max;

    if (verbosity >= 3)
    {
        std::cout << "Newton in extent ξ  (ξ_max = " << std::scientific
                  << std::setprecision(4) << xi_max << " mol/s):\n"
                  << "   it       ξ [mol/s]       g(ξ)        dg/dξ          Δξ\n"
                  << "  ----  -----------  -------------  -------------  -------------\n";
    }
    nro.onIter = [this, verbosity](const solver::NRTrace& tr)
    {
        recordResidual(std::abs(tr.f));
        if (verbosity >= 3)
        {
            std::cout << "  " << std::setw(4) << tr.iteration
                      << "  " << std::scientific << std::setprecision(5)
                      << std::setw(11) << tr.x
                      << "  " << std::setw(13) << tr.f
                      << "  " << std::setw(13) << tr.dfdx
                      << "  " << std::setw(13) << tr.dx << "\n";
        }
    };

    auto r = solver::newton1D(g, dg, 0.5 * xi_max, nro);
    if (std::abs(g(r.x)) > 1.0e-6 * xiScale)
    {
        //  A stop that was loose for this flow: polish with a relative
        //  tolerance from where it stopped (one extra pass at ordinary
        //  scale never happens: the test above is 1e-6 of the extent).
        nro.tolerance = 1.0e-9 * xiScale;
        r = solver::newton1D(g, dg, r.x, nro);
    }
    const scalar xi = r.x;

    //  THE CONVERGED STATE IS CHECKED BEFORE ANYTHING IS CLIPPED OR PRINTED
    //  (C498).  newton1D returns the bound when the bracket holds no root, and
    //  the extent equation xi = r(xi) V_R must hold at the answer to the
    //  tolerance, with every outlet flow non-negative.  A law with NO root
    //  inside the feasible interval (a reactant runs out while the rate stays
    //  positive: a zero order in it, or a rate too fast for the reactor
    //  volume) has no steady state of this reactor; it is refused by name,
    //  never cut at the bound and reported as a conversion.
    {
        const scalar gAt = g(xi);
        bool negative = false;
        for (std::size_t i = 0; i < n; ++i)
            if (F_i_in[i] + nu[i] * xi < -1.0e-9 * F_in) negative = true;
        if (std::abs(gAt) > 1.0e-6 * xiScale || negative)
        {
            const scalar rAtBound = rate(xi);
            std::ostringstream m;
            m << std::setprecision(6)
              << "CSTR: the extent equation xi = r(xi) V_R has no root inside the"
                 " feasible interval, so this reactor has no steady state at these"
                 " feeds and this volume -- ";
            if (xi >= 0.9999 * xi_max * (1.0 - 1e-9) && xi_max > 0.0)
                m << "'" << thermo.comp(iOut).name() << "' runs out at xi = "
                  << xi_max << " mol/s (" << (F_i_in[iOut] * 3.6) << " kmol/h fed, nu "
                  << nu[iOut] << ") while the rate there is still r = " << rAtBound
                  << " mol/(m3 s), which asks for xi = r V_R = " << rAtBound * V_R
                  << " mol/s, more than the reactant can supply";
            else
                m << "the Newton iteration ended at xi = " << xi
                  << " mol/s with residual g = " << gAt << " (scale " << xiScale << ")";
            if (order[iOut] == 0.0)
                m << ".  The declared rate is ZERO order in '" << thermo.comp(iOut).name()
                  << "', so it does not fall as '" << thermo.comp(iOut).name()
                  << "' is consumed and nothing stops the reaction before it is gone";
            m << ".  Reduce the volume or the rate constant, feed more '"
              << thermo.comp(iOut).name() << "', or give the law a positive order in it.";
            throw InfeasibleTrial(m.str());
        }
    }

    // ---- Outlet composition & conversion ----------------------------
    sVector F_i_out(n);
    scalar  F_out = 0.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        F_i_out[i] = F_i_in[i] + nu[i] * xi;
        F_out += F_i_out[i];
    }
    sVector z_out(n);
    for (std::size_t i = 0; i < n; ++i) z_out[i] = F_i_out[i] / F_out;

    const scalar X = (F_i_in[iLim] - F_i_out[iLim]) / F_i_in[iLim];
    const scalar Da = k * tau;   // Damköhler number for a 1st-order reaction

    if (verbosity >= 2)
    {
    std::cout << "\n============================  CSTR Result  ===========================\n"
              << "  Converged:        " << (r.converged ? "yes" : "NO") << "\n"
              << "  Iterations:       " << r.iterations << "\n"
              << "  ξ (extent):       " << std::scientific << std::setprecision(5)
              << xi << " mol/s\n"
              << "  Conversion X(" << limiting << "):  "
              << std::fixed << std::setprecision(4) << (X * 100) << " %\n"
              << "  Damköhler (kτ):   " << std::fixed << std::setprecision(4)
              << Da << "\n"
              << "  τ (residence):    " << std::fixed << std::setprecision(4)
              << tau << " s  (= " << (tau/60.0) << " min)\n"
              << "  F_out (total):    " << std::fixed << std::setprecision(4)
              << (F_out * 3600.0 / 1000.0) << " kmol/h\n\n";

    std::cout << "  Component         z_in     z_out     F_in [kmol/h]  F_out [kmol/h]   ν\n"
              << "  ----------------------------------------------------------------------\n";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << "  " << std::left << std::setw(14) << thermo.comp(i).name()
                  << std::right << std::fixed
                  << "  " << std::setprecision(5) << std::setw(7) << z_in[i]
                  << "  " << std::setprecision(5) << std::setw(7) << z_out[i]
                  << "  " << std::setprecision(4) << std::setw(13)
                  << (F_i_in[i]  * 3.6)
                  << "  " << std::setw(13) << (F_i_out[i] * 3.6)
                  << "  " << std::setprecision(1) << std::setw(5) << nu[i] << "\n";
    std::cout << "=====================================================================\n\n";
    }

    // ---- Produced stream ------------------------------------------------
    //  THE OUTLET MEANS ITS OWN EQUILIBRIUM (DEV.md 4c C73, 2026-10-17): its
    //  vapour fraction is resolved at its own (T, P, z_out) by the one home
    //  (`reactorOutlet::outletState`, ReactorOutlet.H) -- no longer copied
    //  from the inlet under "a reactor is not a phase-change device", which
    //  published a liquid feed's gaseous product at vf = 0.  P is the feed's:
    //  the flowsheet fills this outlet's P = 0 with its inlet's, so that is
    //  the pressure the stream will carry.  The duty below prices exactly
    //  this published state (`cstrDutyKW` reads `produced_`).
    const scalar P_feed = feedDict->lookupScalarOrDefault("P", 101325.0);
    const bool   pinned_in =
        feedDict->lookupScalarOrDefault("phasePinned", 0.0) > 0.5;
    const reactorOutlet::OutletState outSt = reactorOutlet::outletState(
        T_react, P_feed, z_out, pinned_in, vf_in, thermo, "cstr",
        unitNameOf(dict));
    if (verbosity >= 2) reactorOutlet::printOutletState(outSt);
    produced_.clear();
    ProcessStream out;
    out.name = "out";
    out.F    = F_out / 1000.0;              // mol/s -> kmol/s (canonical SI)
    out.T    = T_react;
    out.P    = 0.0;                          // P not tracked here — set by flowsheet
    out.z    = z_out;
    out.vf   = outSt.vf;                     // its own equilibrium (C73)
    produced_.push_back(out);

    // ---- KPIs (published for outer drivers / post-processors) ----------
    kpis_.clear();
    kpis_["V_R"]            = V_R;
    //  The REACTOR's temperature, not the feed's.  This reported the feed
    //  while the reactor ran at the imposed T -- a KPI that disagrees with
    //  the outlet stream beside it is the same silence one field over.
    kpis_["T"]              = T_react;
    kpis_["tau_s"]          = tau;
    kpis_["k"]              = k;
    kpis_["Da_kTau"]        = Da;
    kpis_["xi_mol_per_s"]   = xi;
    kpis_["X_limiting"]     = X;
    // Consumption rate of the limiting reactant AT the reactor state,
    // -r_lim = |nu_lim| * xi / V_R  [mol/(m^3.s)] -- the height of the
    // Levenspiel rectangle (V = F_lim,in * X / (-r_lim) is the CSTR design
    // equation read backwards); published so the classroom construction is
    // a view over an engine number, never a TS re-derivation of kinetics.
    kpis_["minus_r_" + limiting] = -nu[iLim] * xi / V_R;
    kpis_["F_in_kmol_h"]    = F_in_kmols * 3600.0;
    kpis_["F_out_kmol_h"]   = F_out * 3600.0 / 1000.0;

    // -- Reactor duty on the ELEMENTS datum (heat crossing the boundary) ----
    // The CSTR is isothermal (T_out = T_in = T), so the heat it must exchange
    // to hold T against the reaction enthalpy is, on the ONE datum (elements,
    // 25 C), simply H_out - H_in -- computed EXACTLY as the energy-balance
    // report sums stream enthalpy, so the per-unit and global plant-boundary
    // ledgers agree.  The flowsheet inherits the product P from the inlet, so
    // the feed P used here matches the P the report will see.  Mirrors the
    // GibbsReactor fix; without it an isothermal reactor's heat of reaction
    // leaks out of globalEnergyBoundary.csv (the ~8.6% hole on process05).
    kpis_["Q_kW"] = cstrDutyKW(F_in_kmols, T, P_feed, pinned_in, vf_in,
                               z_in, produced_, thermo);
    kpis_.insert(declaredHeatKpis.begin(), declaredHeatKpis.end());

    return r.converged ? 0 : 1;
}

// ---------------------------------------------------------------------------
//  MULTI-REACTION CSTR.  R coupled steady design equations,
//        g_j(xi) = xi_j - r_j(xi) V_R = 0,     F_i = F_i0 + SUM_j nu_ij xi_j,
//  solved TOGETHER by the multivariate Newton (finite-difference Jacobian).
//  Each reaction carries its own Arrhenius kinetics and, optionally, a reverse
//  leg by detailed balance (k_rev = k_fwd / Kc).  This is what makes SELECTIVITY
//  modellable -- series (A->B->C) and parallel (A->B, A->C) networks, where a
//  single-reaction reactor cannot express the competition at all.
// ---------------------------------------------------------------------------
int CSTR::solveMultiReaction(const DictPtr&       dict,
                             const ThermoPackage& thermo,
                             int                  verbosity,
                             scalar               F_in_kmols,
                             scalar               T,
                             scalar               P,
                             scalar               V_R,
                             scalar               vf_in,
                             const sVector&       z_in)
{
    const std::size_t n = thermo.n();
    const auto rxnList = reactorOutlet::reactionList(dict);
    const std::size_t R = rxnList.size();
    if (R == 0) throw std::runtime_error("CSTR: the `reactions ( ... )` list is empty");

    std::vector<sVector>     nu(R, sVector(n, 0.0));
    std::vector<std::string> rname(R);
    // The RATE LAW is parsed once and evaluated at whatever temperature the
    // solver is currently trying -- in a non-isothermal CSTR that is the UNKNOWN
    // outlet temperature.  Power law or LHHW, the reactor does not care.
    //  Every law comes through the ONE factory (thermo/reaction/ReactionRate):
    //  Arrhenius, LHHW, a `type expression` written in the case, or a law a
    //  case's code/ registered.  The reactor hands it T, P, the liquid-basis
    //  concentrations in mol/m3 and the mole fractions.
    std::vector<std::unique_ptr<ReactionRate>> law;
    law.reserve(R);
    RateOffer offer;
    offer.concentrationBasis = concentrationBasisWords(feedBasisOf(vf_in));
    //  A law that reads P gets the FEED's declared pressure, never the
    //  1 atm the reactor otherwise assumes for its phase resolution.
    if (!(dict->subDict("feed")->lookupScalarOrDefault("P", 0.0) > 0.0))
    {
        offer.pressure = false;
        offer.pressureAbsent = "the reactor's feed stream declares no P (or P = 0) --"
            " declare it on the inlet stream.";
    }
    for (std::size_t j = 0; j < R; ++j)
    {
        rname[j] = rxnList[j]->lookupWordOrDefault("name", "rxn" + std::to_string(j + 1));
        for (const auto& s : rxnList[j]->lookupDictList("stoichiometry"))
            nu[j][thermo.indexOf(s->lookupWord("component"))] = s->lookupScalar("nu");
        Reaction::refuseLiquidBasisDetailedBalance(*rxnList[j], nu[j], rname[j], "CSTR");
        law.push_back(ReactionRate::New(rxnList[j], thermo,
                                        "CSTR: reaction '" + rname[j] + "'", offer));
    }

    // ---- THERMAL MODE -------------------------------------------------
    //  `isothermal` (default -- T imposed, duty a result), `adiabatic`, or
    //  `heatExchange` (a jacket of conductance UA removing U A (T - T_c)).
    //  NON-ISOTHERMAL: the outlet T becomes an UNKNOWN, solved WITH the extents.
    //  There is NO dH_rxn source term: on the ELEMENTS datum the heat of reaction
    //  already lives inside H, so the energy equation is simply
    //      H_out(T, xi) = H_in + Q_external.
    //  H_out is the enthalpy the outlet would be PUBLISHED and PRICED at, were
    //  it at that T (`reactorOutlet::pricedOutlet`, C77): resolved at its own
    //  (T, P, z) and priced by the energy report's rule -- never on the
    //  inlet's phase rung, which left the latent heat of a product that boils
    //  (or condenses) out of the balance and in the published duty.
    //  This is where a CSTR shows MULTIPLICITY -- up to three steady states.  The
    //  Newton lands on ONE of them, chosen by `T_guess`; sweep it to find them all.
    auto operDict = dict->subDict("operation");
    const std::string tmode = reactorOutlet::kineticThermalMode(*operDict, "cstr", unitNameOf(dict));
    const bool isoT  = (tmode == "isothermal");
    const bool adiab = (tmode == "adiabatic");
    const bool hx    = (tmode == "heatExchange");
    if (!isoT && !adiab && !hx)
        throw std::runtime_error("CSTR: thermalMode must be `isothermal`, `adiabatic` "
            "or `heatExchange` (got '" + tmode + "')");
    const auto declaredHeatKpis = steadyDeclaredHeats(thermo, rxnList, rname, nu,
        "cstr", unitNameOf(dict), tmode);
    const scalar UA = hx ? operDict->lookupScalar("UA") : 0.0;               // W/K
    const scalar Tc = hx ? operDict->lookupScalar("T_coolant", Dims::temperature) : 0.0;
    const scalar Tguess = operDict->lookupScalarOrDefault("T_guess", T, Dims::temperature);

    //  The IMPOSED temperature under `thermalMode isothermal` -- see the note
    //  in the single-reaction path above.  Absent, it is the feed's, which is
    //  what every existing case gets.  It is meaningless under adiabatic or
    //  heatExchange, where T_out is the UNKNOWN the energy balance solves, so
    //  declaring it there is refused rather than quietly ignored: that would
    //  be the very silence this key was added to end.
    const bool hasImposedT = operDict->found("T");
    if (hasImposedT && !isoT)
        throw std::runtime_error("CSTR: `operation { T ...; }` imposes the"
            " reactor temperature and only means something under"
            " `thermalMode isothermal`; this unit declares thermalMode '"
            + tmode + "', where T_out is the RESULT the energy balance solves"
            " for.  Remove the T, or switch to isothermal.");
    const scalar T_iso =
        isoT ? operDict->lookupScalarOrDefault("T", T, Dims::temperature) : T;
    if (isoT && T_iso != T && verbosity >= 2)
        std::cout << "  [cstr] operating temperature IMPOSED: " << T_iso
                  << " K (feed enters at " << T << " K) -- the duty carries"
                     " the sensible heating\n";

    // CATALYST LOADING.  A heterogeneous rate constant is reported per gram of dry
    // catalyst, not per cubic metre of reactor.  Declare the bulk loading and the
    // reactor converts:  r[mol/(m3.s)] = 1000 . rho_cat[kg/m3] . r[mol/(g.s)].
    // Absent (the homogeneous case) the rate is already volumetric.
    const scalar catLoad   = operDict->lookupScalarOrDefault("catalystLoading", 0.0);  // kg/m^3
    const scalar catFactor = (catLoad > 0.0) ? 1000.0 * catLoad : 1.0;
    //  The conversion is all it is: the pellet stays a POINT and eta = 1 is
    //  assumed.  Say so -- see reactor/CatalystPellet.H.
    announceUnresolvedPellet("cstr", catLoad, verbosity);
    for (std::size_t j = 0; j < R; ++j)
        law[j]->checkLoading(catLoad > 0.0, "CSTR: reaction '" + rname[j] + "'");

    if (!isoT)
        for (std::size_t j = 0; j < R; ++j)
            for (std::size_t i = 0; i < n; ++i)
                if (nu[j][i] != 0.0)
                {
                    //  What the energy balance needs is a SPECIES ENTHALPY ON THE
                    //  ELEMENTS DATUM, not specifically the ideal-gas leg.  A record
                    //  on a `pureLiquid` reference is refused by h_pure_ig (its
                    //  rung guard, Component.cpp requireIdealGasRung) although
                    //  the stream pricer prices it through the liquid leg
                    //  (speciesPhaseEnthalpy -> h_formation(T, "liquid"), the route
                    //  H_stream_formation takes for a datum off the gas rung).
                    //  So: accept the ideal-gas leg, else the liquid leg; refuse
                    //  only when neither prices, and say which reference the
                    //  record is on and what each leg lacked (DEV.md 4c C259 (d)).
                    const Component& ci = thermo.comp(i);
                    std::string igWhy;
                    try { (void) ci.h_pure_ig(T); continue; }
                    catch (const std::exception& e) { rethrowHardRefusal(); igWhy = e.what(); }
                    if (!ci.hasGibbsData())
                        throw std::runtime_error("CSTR: thermalMode `" + tmode + "` needs the "
                            "elements datum on every reacting species -- '" + ci.name()
                            + "' has no `standardThermochemistry` block "
                            "(a fictitious species carries none; use thermalMode isothermal)");
                    std::string liqWhy;
                    try
                    {
                        //  Off the gas rung the liquid datum is read directly
                        //  (its own refusal names the missing Cp); the Watson
                        //  fallback of speciesPhaseEnthalpy would re-enter
                        //  h_pure_ig and report the rung guard, a true sentence
                        //  about the wrong leg.
                        if (!ci.datumOnIdealGasRung())
                            (void) PurePhase::of(ci, ci.naturalPhase()).h(T);
                        else
                            (void) thermo.speciesPhaseEnthalpy(i, T, P, "liquid",
                                ThermoPackage::ReferenceContext::StandardPhase);
                        continue;
                    }
                    catch (const std::exception& e) { rethrowHardRefusal(); liqWhy = e.what(); }
                    throw std::runtime_error("CSTR: thermalMode `" + tmode + "` needs the "
                        "elements datum on every reacting species -- '" + ci.name()
                        + "' carries a `standardThermochemistry` block on the "
                        + ci.referenceStateWord() + " reference, but it cannot be priced: "
                        + (ci.datumOnIdealGasRung() ? "ideal-gas leg: " + igWhy + "  |  " : std::string())
                        + "datum leg: " + liqWhy);
                }

    // Inlet (mol/s) + the liquid-basis volumetric flow (as the single path).
    const scalar F_in = F_in_kmols * 1000.0;
    sVector F_i_in(n, 0.0);
    for (std::size_t i = 0; i < n; ++i) F_i_in[i] = z_in[i] * F_in;
    const FeedFlow feedQ = feedVolumetricFlow(thermo, F_in, z_in, T, P, vf_in,
                                              unitNameOf(dict));
    const scalar Q   = feedQ.Q;              // m^3/s
    const scalar tau = V_R / Q;              // s

    // Inlet enthalpy flow [W] on the ELEMENTS datum -- only when non-isothermal --
    // priced exactly as the published duty prices it (`cstrDutyKW`): the
    // report's rule, so a two-phase feed is its equilibrium phases (C77).
    const bool pinned_in = dict->subDict("feed")
        ->lookupScalarOrDefault("phasePinned", 0.0) > 0.5;
    const scalar H_in_W = isoT ? 0.0
        : flashState::priceState(T, P, z_in, F_in, pinned_in, vf_in, thermo,
                                 "cstr inlet", nullptr);
    //  The outlet's enthalpy flow [W] at a trial T on the surface it will be
    //  published on (ReactorOutlet.H, C77).  `Fmol` in mol/s.
    auto H_outlet_W = [&](scalar Tk, scalar Fmol, const sVector& zz)
    {
        return reactorOutlet::pricedOutlet(Tk, P, zz, Fmol, vf_in, thermo).H;
    };

    scalar lastRes = 0.0;
    bool  converged = true;
    int   nIter = 0;

    // Outlet molar flows from a set of extents.
    auto flowsOf = [&](const sVector& xi)
    {
        sVector Fi(n, 0.0);
        for (std::size_t i = 0; i < n; ++i)
        {
            scalar v = F_i_in[i];
            for (std::size_t j = 0; j < R; ++j) v += nu[j][i] * xi[j];
            Fi[i] = std::max(v, 0.0);
        }
        return Fi;
    };

    // The R design equations at a FIXED temperature.  For a law whose rate
    // falls as its reactants are consumed the residual is monotone in each
    // extent, and a Newton from xi = 0 lands on the one root.  THAT IS A CLAIM
    // ABOUT THE LAW, NOT ABOUT THE CSTR (C131 reactors review, 2026-10-25): an
    // AUTOCATALYTIC law (an order on a product) or a negative order can hold
    // several roots at one T -- A + B -> 2B fed no B holds xi = 0 (washout,
    // unstable) and xi = F(1 - 1/Da); a cubic A + 2B -> 3B holds three.  The
    // single-reaction path refuses such a law and sends it here, so here a
    // one-reaction set is AUDITED at the temperature the run reports
    // (`auditExtentRoots` below): every root on the feasible interval is
    // found and announced with its stability, beside the one reported.  A
    // set of several reactions is not audited (said there).
    //  C245 3b: the last extents a solve CONVERGED to, the warm start of a
    //  retry at a neighbouring temperature.  The first attempt is still the
    //  cold one from xi = 0 (which root a run reports is the cold start's,
    //  see above); the warm start only rescues a cold start that failed.
    sVector lastGoodXi(R, 0.0);
    sVector lastIterate(R, 0.0);
    bool    haveGoodXi = false;
    bool maxStepAnnounced = false;
    //  g_i(T) for the species of every law whose reverse leg is detailed
    //  balance, evaluated ONCE per temperature: the extent solve calls the
    //  residual many times at one Tk, and g does not depend on the extents.
    //  Empty when no law reads it (the law then computes nothing extra).
    std::vector<char> gWant;
    for (std::size_t j = 0; j < R; ++j)
        if (const sVector* nuLaw = law[j]->gibbsStoichiometry())
        {
            if (gWant.empty()) gWant.assign(n, 0);
            Reaction::markSpecies(gWant, *nuLaw);
        }
    auto gibbsAtT = [&](scalar Tk) -> sVector
    { return gWant.empty() ? sVector() : Reaction::gibbsVector(thermo, gWant, Tk); };
    auto extentsAt = [&](scalar Tk, bool& okOut)
    {
        const sVector gT = gibbsAtT(Tk);
        auto res = [&](const sVector& xi) -> sVector
        {
            //  A TRIAL EXTENT THAT DRIVES AN OUTLET FLOW BELOW ZERO IS NOT A
            //  STATE (C245 slice 2, kernel audit Rank 2): the clamp inside
            //  flowsOf made the rate law see a flat flow while the Jacobian
            //  still moved.  The trial is REFUSED -- the Newton's own
            //  "shorten the step" -- instead.  The tolerance, 1e-6 of the
            //  feed, is the room a finite-difference probe needs at a VERTEX
            //  of the feasible set: in A -> B -> C fed pure A, at xi = 0 the
            //  second extent cannot move either way (B = 0, C = 0), and a
            //  strict test leaves its Jacobian column unprobeable (measured
            //  on cstr03, 2026-11-08).  A flow inside that room is read as
            //  zero by flowsOf, as it always was.
            for (std::size_t i = 0; i < n; ++i)
            {
                scalar v = F_i_in[i];
                for (std::size_t j = 0; j < R; ++j) v += nu[j][i] * xi[j];
                //  RELATIVE to the feed, never an absolute mol/s (C498,
                //  R-012: with `max(F_in, 1.0)` a feed of 1e-6 mol/s admitted
                //  a flow of -1e-6, a 100 % violation, and the clip below
                //  then created 44 % of the mass).
                if (!(v >= -1.0e-6 * F_in))
                    throw InfeasibleTrial("CSTR: a trial extent makes the"
                        " outlet flow of '" + thermo.comp(i).name()
                        + "' negative (infeasible trial)");
            }
            const sVector Fi = flowsOf(xi);
            sVector conc(n, 0.0), xx(n, 0.0);
            scalar Ftot = 0.0;
            for (std::size_t i = 0; i < n; ++i) { conc[i] = Fi[i] / Q; Ftot += Fi[i]; }
            if (Ftot > 0.0) for (std::size_t i = 0; i < n; ++i) xx[i] = Fi[i] / Ftot;

            sVector g(R, 0.0);
            for (std::size_t j = 0; j < R; ++j)
            {
                RateState rs;
                rs.T = Tk; rs.P = P; rs.conc = &conc; rs.x = &xx;
                rs.amountPerKmol = 1000.0;                  // conc in mol/m3
                rs.gibbs = gT.empty() ? nullptr : &gT;
                g[j] = xi[j] - catFactor * law[j]->netRate(thermo, rs) * V_R;
            }
            return g;
        };
        solver::NDOptions o;
        o.tolerance = 1.0e-14 * std::max(F_in, 1.0);
        o.maxIter   = 200;
        //  The Armijo contract with the extent's own scale (the feed, mol/s)
        //  as typX, so the finite-difference step is not the absolute 1e-7 of
        //  a flow of 1e-3 mol/s; the negative-flow refusal above is the
        //  feasibility the contract's line search honours.
        o.typX.assign(R, std::max(F_in, 1.0e-12));
        o.globalisation = solver::Globalisation::armijo;
        //  `cstr { maxStepExtent f; }` in system/solverDict (DEV.md 4c C246
        //  (3)): no extent moves more than f x the feed flow per Newton step.
        //  Absent = no cap.  Announced with its value.
        if (dict->found("maxStepExtent"))
        {
            const scalar f = dict->lookupScalar("maxStepExtent");
            if (!(f > 0.0))
                throw std::runtime_error("CSTR: solverDict `maxStepExtent` must be"
                    " > 0 (a fraction of the feed flow per Newton step), got "
                    + std::to_string(f));
            o.maxStep.assign(R, f * std::max(F_in, 1.0e-12));
            if (!maxStepAnnounced && verbosity >= 1)
            {
                std::cout << "  [solver] CSTR Newton step cap (system/solverDict):"
                          << " maxStepExtent = " << f << " x feed flow\n";
                maxStepAnnounced = true;
            }
        }
        auto sl = solver::newtonND(res, sVector(R, 0.0), o);
        nIter  += sl.iterations;
        if (!sl.converged && haveGoodXi)
        {
            auto sw = solver::newtonND(res, lastGoodXi, o);
            nIter  += sw.iterations;
            if (sw.converged) sl = std::move(sw);
        }
        //  THE START-UP, WHEN THE NEWTON FROM ZERO EXTENTS MISSES (C1067).
        //  tau dxi/dt = r(xi) V_R - xi with xi = 0 at t = 0 is this reactor
        //  filled with its feed and left to run, at this temperature and with
        //  the feed's Q; where it stands still is a steady state, and one the
        //  reactor holds.  Implicit Euler with the step growing from tau/100
        //  (backward steps are stable for any step), then the same Newton
        //  polishes the point it ends at to 1e-11 of the feed.  Reached only
        //  where the solve has failed, so no answer that existed moves.  A
        //  law with no root drives a species below zero, every step fails,
        //  and the refusal below speaks as before.
        if (!sl.converged)
        {
            sVector x(R, 0.0);
            scalar  h = 0.01;                                   // [tau]
            solver::NDOptions os = o;
            os.tolerance = 1.0e-9 * F_in;      // a step on the way, not the answer
            for (int step = 0; step < 200 && h > 1.0e-9 && h < 1.0e6; ++step)
            {
                auto resStep = [&](const sVector& xi) -> sVector
                {
                    sVector g = res(xi);                        // xi - r V_R
                    for (std::size_t j = 0; j < R; ++j)
                        g[j] = (xi[j] - x[j]) / (1.0 + h) + h / (1.0 + h) * g[j];
                    return g;
                };
                try
                {
                    auto st = solver::newtonND(resStep, x, os);
                    nIter += st.iterations;
                    if (st.converged) { x = st.x; h *= 2.0; continue; }
                }
                catch (const InfeasibleTrial&) {}
                h *= 0.25;
            }
            if (h >= 1.0e6)
            {
                os.tolerance = 1.0e-11 * F_in;     // of the feed: a stiff law's round-off floor
                auto sp = solver::newtonND(res, x, os);
                nIter += sp.iterations;
                if (sp.converged)
                {
                    sl = std::move(sp);
                    if (AdvisoryLog::instance().addAnnouncedOnce(
                            "cstrStartUpRoute:" + unitNameOf(dict), "model", "info",
                            "cstr '" + unitNameOf(dict) + "'",
                            "the steady state was reached by following the reactor's"
                            " start-up from a vessel full of feed: the direct solve"
                            " from zero extents did not converge.  It is the state"
                            " that start-up leads to; another start may lead to"
                            " another") && verbosity >= 1)
                        std::cout << "  [cstr] the direct solve from zero extents did not"
                                     " converge; the steady state below is the one the"
                                     " start-up of a vessel full of feed leads to\n";
                }
            }
        }
        if (sl.converged) { lastGoodXi = sl.x; haveGoodXi = true; }
        okOut = sl.converged;
        lastRes = sl.residual;
        lastIterate = sl.x;
        return sl.x;
    };

    //  AN EXTENT SOLVE THAT FOUND NO ROOT IS REFUSED WITH ITS REASON (C498).
    //  When the feasible region holds no root -- a reactant is exhausted while
    //  the law keeps a positive rate (a zero order in it, or a rate too fast
    //  for the volume) -- the Newton can only end at the boundary of the
    //  region, and "failed to converge" says nothing a student can act on.
    //  Read off the last iterate: the species whose outlet flow was driven to
    //  zero, by which reaction, and what to change.  Only when such a species
    //  exists; any other non-convergence keeps its own report.
    //
    //  AND IT CLAIMS "NO STEADY STATE" ONLY WHERE THE BOUNDARY PROVES IT
    //  (C1067).  With the species' own amount at zero, its balance is
    //  dn/dt = F_in + V_R SUM nu r.  Positive, the reactor refills it: the
    //  boundary repels, a root may lie inside, and what failed is the SEARCH
    //  (Monod growth with decay, whose rates vanish with the substrate, was
    //  told it had no steady state while the transient reached one).
    auto refuseNoRoot = [&](const sVector& xiLast, scalar Tk)
    {
        std::string refilled;
        std::ostringstream m;
        bool any = false;
        for (std::size_t i = 0; i < n; ++i)
        {
            scalar v = F_i_in[i];
            scalar consumedBy = 0.0;
            std::string by;
            for (std::size_t j = 0; j < R; ++j)
            {
                v += nu[j][i] * xiLast[j];
                if (nu[j][i] < 0.0) { consumedBy = 1.0; by += (by.empty() ? "" : ", ") + rname[j]; }
            }
            if (consumedBy > 0.0 && F_i_in[i] > 0.0 && v <= 1.0e-5 * F_in)
            {
                sVector Fi = flowsOf(xiLast);
                Fi[i] = 0.0;
                sVector conc(n, 0.0), xx(n, 0.0);
                scalar Ftot = 0.0;
                for (std::size_t k = 0; k < n; ++k) { conc[k] = Fi[k] / Q; Ftot += Fi[k]; }
                if (Ftot > 0.0) for (std::size_t k = 0; k < n; ++k) xx[k] = Fi[k] / Ftot;
                const sVector gT = gibbsAtT(Tk);
                RateState rs;
                rs.T = Tk; rs.P = P; rs.conc = &conc; rs.x = &xx;
                rs.amountPerKmol = 1000.0;
                rs.gibbs = gT.empty() ? nullptr : &gT;
                scalar dndt = F_i_in[i];
                for (std::size_t j = 0; j < R; ++j)
                    dndt += nu[j][i] * catFactor * law[j]->netRate(thermo, rs) * V_R;
                if (dndt > 0.0)
                {
                    refilled += (refilled.empty() ? "'" : ", '") + thermo.comp(i).name() + "'";
                    continue;
                }
                if (!any)
                    m << "CSTR: the extent equations have no root inside the feasible"
                         " region, so this reactor has no steady state at these feeds"
                         " and this volume -- ";
                else m << "; ";
                m << "'" << thermo.comp(i).name() << "' (fed "
                  << F_i_in[i] * 3.6 << " kmol/h) is exhausted by " << by
                  << " while the rate law still asks for more (extent residual "
                  << lastRes << " mol/s at the boundary)";
                any = true;
            }
        }
        if (!any && !refilled.empty())
            throw InfeasibleTrial("CSTR: the extent search, started from zero"
                " extents, ended where " + refilled + " runs out, and that is NOT"
                " a proof that this reactor has no steady state: with none left"
                " the consuming rates stop and the feed brings more, so a root may"
                " lie inside.  This unit has no other starting point; run the same"
                " reactor as a `dynamicCSTR` (choupoCtrl) until it stands still,"
                " or approach the volume in steps.");
        if (!any) return;
        m << ".  A rate that does not fall to zero as its reactant does (a ZERO"
             " order in it) or a volume too large for the feed has no root;"
             " reduce the volume or the rate constant, feed more of the"
             " exhausted reactant, or give the law a positive order in it.";
        throw InfeasibleTrial(m.str());
    };

    //  THE EXTENT ROOTS OF A ONE-REACTION SET, at the reported temperature.
    //  g(xi) = xi - r(xi) V_R on the interval where every flow is >= 0,
    //  scanned on 400 intervals and bisected at each sign change (an exact
    //  zero counts).  A root is STABLE when dg/dxi > 0 there (the isothermal
    //  CSTR's own linear stability, d xi/dt ~ -g).  Several roots are
    //  ANNOUNCED -- printed and logged -- naming each, its conversion of the
    //  limiting reactant, its stability, and the one the run reports; the
    //  reported root is not changed (which steady state a reactor holds is
    //  its start-up's, and the Newton starts from the feed, xi = 0).  One
    //  root says nothing; a set of several reactions is not scanned.
    auto auditExtentRoots = [&](scalar Tk, scalar xiReported)
    {
        if (R != 1) return;
        scalar xiHi = std::numeric_limits<scalar>::infinity();
        scalar xiLo = -std::numeric_limits<scalar>::infinity();
        for (std::size_t i = 0; i < n; ++i)
        {
            if (nu[0][i] < 0.0) xiHi = std::min(xiHi, F_i_in[i] / (-nu[0][i]));
            if (nu[0][i] > 0.0) xiLo = std::max(xiLo, -F_i_in[i] / nu[0][i]);
        }
        if (!std::isfinite(xiHi) || !std::isfinite(xiLo) || !(xiHi > xiLo)) return;
        const sVector gT = gibbsAtT(Tk);
        auto g1 = [&](scalar x)
        {
            const sVector Fi = flowsOf(sVector(1, x));
            sVector conc(n, 0.0), xx(n, 0.0);
            scalar Ftot = 0.0;
            for (std::size_t i = 0; i < n; ++i) { conc[i] = Fi[i] / Q; Ftot += Fi[i]; }
            if (Ftot > 0.0) for (std::size_t i = 0; i < n; ++i) xx[i] = Fi[i] / Ftot;
            RateState rs;
            rs.T = Tk; rs.P = P; rs.conc = &conc; rs.x = &xx;
            rs.amountPerKmol = 1000.0;
            rs.gibbs = gT.empty() ? nullptr : &gT;
            return x - catFactor * law[0]->netRate(thermo, rs) * V_R;
        };
        const int    nGrid = 400;
        const scalar span  = xiHi - xiLo;
        std::vector<scalar> found;
        scalar xa = xiLo, ga = g1(xa);
        if (ga == 0.0) found.push_back(xa);
        for (int k = 1; k <= nGrid; ++k)
        {
            const scalar xb = xiLo + span * scalar(k) / scalar(nGrid);
            const scalar gb = g1(xb);
            if (gb == 0.0) found.push_back(xb);
            else if (ga != 0.0 && ga * gb < 0.0)
            {
                scalar a = xa, b = xb, fa = ga;
                for (int it = 0; it < 200 && b - a > 1.0e-15 * span; ++it)
                {
                    const scalar m = 0.5 * (a + b), fm = g1(m);
                    if (fa * fm <= 0.0) b = m; else { a = m; fa = fm; }
                }
                found.push_back(0.5 * (a + b));
            }
            xa = xb; ga = gb;
        }
        if (found.size() < 2) return;
        const std::size_t iL = [&] {
            std::size_t best = n;
            for (std::size_t i = 0; i < n; ++i)
                if (nu[0][i] < 0.0 && F_i_in[i] > 0.0
                    && (best == n || F_i_in[i] / -nu[0][i] < F_i_in[best] / -nu[0][best]))
                    best = i;
            return best; }();
        std::ostringstream m;
        m << std::setprecision(6)
          << "reaction '" << rname[0] << "': the extent equation xi = r(xi) V_R has "
          << found.size() << " roots at T = " << Tk << " K -- the declared law is not"
             " monotone in the extent (autocatalytic, or a negative order)";
        //  Under an ENERGY BALANCE (adiabatic, heatExchange) T is an unknown:
        //  at the reported T only the reported extent satisfies the energy
        //  balance, so the other roots are NOT steady states of this reactor,
        //  and dg/dxi at fixed T is not its stability (T moves with the
        //  extent).  C131 reactors refutation, 2026-10-25: the first text
        //  called every root "a steady state of this CSTR" and labelled its
        //  stability in every mode.
        if (isoT)
            m << ", and each root is a steady state of this CSTR:";
        else
            m << ".  This CSTR solves an energy balance (thermalMode " << tmode
              << "), so at this T only the REPORTED extent satisfies it: the other"
                 " roots are NOT steady states of this reactor, no stability is"
                 " read off them, and the T-scan -- which solves the extent from"
                 " the feed (xi = 0) at every T -- can miss a branch whose extent"
                 " is not the feed's root:";
        for (const scalar r : found)
        {
            const scalar h  = 1.0e-7 * span;
            const scalar dg = (g1(std::min(r + h, xiHi)) - g1(std::max(r - h, xiLo)))
                            / (std::min(r + h, xiHi) - std::max(r - h, xiLo));
            const scalar r0 = r + 0.0;   // never print -0
            m << "  xi = " << r0 << " mol/s";
            if (iL < n) m << " (X(" << thermo.comp(iL).name() << ") = "
                          << (nu[0][iL] * -r0 / F_i_in[iL] + 0.0) << ")";
            if (isoT) m << (dg > 0.0 ? " stable" : " UNSTABLE");
            if (std::abs(r - xiReported) <= 1.0e-6 * std::max(span, 1.0e-30))
                m << " [REPORTED]";
            m << ";";
        }
        m << "  The run reports the root its Newton reached from the feed"
             " (xi = 0); which steady state a real reactor holds is decided by"
             " its start-up, not by this solve.";
        std::cout << "  [cstr] MULTIPLE STEADY STATES IN THE EXTENT: " << m.str() << "\n";
        AdvisoryLog::instance().add("model", "warning",
            "cstr " + dict->lookupWordOrDefault("name", "(unnamed)"), m.str());
    };

    sVector xi(R, 0.0);
    scalar  T_out = T;
    std::vector<scalar> roots;

    if (isoT)
    {
        bool ok = false;
        T_out = T_iso;                       // imposed, or the feed's
        xi = extentsAt(T_iso, ok);
        converged = ok;
        recordResidual(lastRes);
        if (!ok) refuseNoRoot(xi, T_iso);
        auditExtentRoots(T_iso, xi[0]);
        if (!ok && verbosity >= 1)
            std::cout << "  [cstr] WARNING: the multi-reaction Newton did not converge "
                         "(residual " << lastRes << ")\n";
    }
    else
    {
        // The energy residual, with the extents eliminated:  the textbook
        // "heat generated" vs "heat removed" balance, written as one function of T.
        //
        //     phi(T) = H_out(T, xi(T)) - H_in - Q_ext(T)          [W]
        //
        // There is NO dH_rxn source term: on the ELEMENTS datum the heat of
        // reaction already lives inside H.  phi may have up to THREE roots -- the
        // extinguished, unstable and ignited steady states of a non-isothermal
        // CSTR.  We do not pretend otherwise: we SCAN, report every root we find,
        // and hand back the one nearest T_guess.
        //
        // The scan visits temperatures the answer is not at, and since C77
        // each one resolves the outlet's phase (a flash, which may raise a
        // validity advisory at a temperature nobody publishes).  The search
        // is framed as a TRIAL (core/Advisory.H): what it raises is filed as
        // the path, and the outlet state below, resolved at the steady state
        // the run reports, is what speaks about the answer.
        AdvisoryFrame walk("cstr energy-balance T search", /*trial=*/true);
        //  C245 3b: phi is a function of T only where the extents solve
        //  CONVERGED.  Where it did not, the value is NaN -- never a number
        //  built on unconverged extents -- and the root scan below refuses to
        //  report a root next to it.  Every such temperature is counted.
        auto phi = [&](scalar Tk) -> scalar
        {
            bool ok = false;
            const sVector x = extentsAt(Tk, ok);
            if (!ok) { return std::numeric_limits<scalar>::quiet_NaN(); }
            const sVector Fi = flowsOf(x);
            scalar Ftot = 0.0;
            for (std::size_t i = 0; i < n; ++i) Ftot += Fi[i];
            sVector zz(n, 0.0);
            if (Ftot > 0.0) for (std::size_t i = 0; i < n; ++i) zz[i] = Fi[i] / Ftot;
            const scalar Hout = H_outlet_W(Tk, Ftot, zz);
            const scalar Qext = hx ? UA * (Tc - Tk) : 0.0;
            return Hout - H_in_W - Qext;
        };

        //  THE VAN HEERDEN DECOMPOSITION, DERIVED -- not a second model.
        //  Split the SAME phi into the textbook pair by adding and subtracting
        //  the outlet composition's enthalpy AT THE FEED TEMPERATURE:
        //
        //      phi(T) = [H(T,x) - H(T_in,x)] - Qext  -  [H_in - H(T_in,x)]
        //             =            R(T)              -        G(T)
        //
        //  G is the heat the reaction RELEASES (evaluated at T_in, so it is
        //  pure chemistry: composition changes, temperature does not) and R is
        //  what the reactor REMOVES (sensible heat leaving with the product,
        //  plus whatever the exchanger takes).  On the elements datum this is
        //  an IDENTITY, not an approximation -- R - G reproduces phi exactly,
        //  which is what makes the classroom's "generation meets removal"
        //  picture an honest view of the engine's own equation rather than a
        //  parallel model.  Published as the unit's profile so the Van Heerden
        //  construction can be drawn from engine numbers.
        auto vanHeerden = [&](scalar Tk, scalar& G, scalar& R)
        {
            bool ok2 = false;
            const sVector x = extentsAt(Tk, ok2);
            const sVector Fi = flowsOf(x);
            scalar Ftot = 0.0;
            for (std::size_t i = 0; i < n; ++i) Ftot += Fi[i];
            sVector zz(n, 0.0);
            if (Ftot > 0.0) for (std::size_t i = 0; i < n; ++i) zz[i] = Fi[i] / Ftot;
            const scalar H_feedT = H_outlet_W(T,  Ftot, zz);
            const scalar H_atT   = H_outlet_W(Tk, Ftot, zz);
            const scalar Qext    = hx ? UA * (Tc - Tk) : 0.0;
            G = H_in_W - H_feedT;                 // released by reaction  [W]
            R = (H_atT - H_feedT) - Qext;         // sensible + exchanger  [W]
        };

        // The bracket must span EVERY possible steady state, so it cannot stop at
        // the first sign change: the ignited branch may sit far above.  The
        // physical ceiling is the temperature reached at COMPLETE conversion --
        // beyond it there is no chemical energy left to spend.  Probe the extents
        // at a temperature where the rates are certainly reactant-limited, then
        // close the enthalpy balance on that saturated composition.
        scalar Tlo = std::min(T, hx ? Tc : T) - 25.0;
        if (Tlo < 50.0) Tlo = 50.0;

        bool okSat = false;
        const sVector xiSat = extentsAt(std::max(T, hx ? Tc : T) + 1000.0, okSat);
        const sVector FiSat = flowsOf(xiSat);
        scalar FtotSat = 0.0;
        for (std::size_t i = 0; i < n; ++i) FtotSat += FiSat[i];
        sVector zSat(n, 0.0);
        if (FtotSat > 0.0) for (std::size_t i = 0; i < n; ++i) zSat[i] = FiSat[i] / FtotSat;

        auto fOf = [&](scalar Tt)
        {
            return H_outlet_W(Tt, FtotSat, zSat)
                 - H_in_W - (hx ? UA * (Tc - Tt) : 0.0);
        };
        scalar Tad = std::max(T, hx ? Tc : T);
        for (int it = 0; it < 80; ++it)
        {
            const scalar f = fOf(Tad), dT = 1.0e-3;
            const scalar df = (fOf(Tad + dT) - f) / dT;
            if (std::abs(df) < 1.0e-12) break;
            const scalar step = std::max(-100.0, std::min(100.0, -f / df));
            Tad += step;
            if (Tad < Tlo) Tad = Tlo;
            if (Tad > 3000.0) { Tad = 3000.0; break; }
            if (std::abs(step) < 1.0e-6) break;
        }
        //  The Newton above assumes a smooth balance.  On the published
        //  surface (C77) a product that boils puts a KINK in it at its bubble
        //  point, and the Newton can stall there (measured: cstr04 at 1 atm
        //  stopped at the feed's 350 K, and the scan's ceiling then sat below
        //  the steady state).  The balance is monotone in T at a fixed
        //  composition, so when the Newton's answer does not satisfy it, the
        //  ceiling is BRACKETED upward from the start and bisected instead.
        //  A Newton that converged is kept as it was.
        const scalar Tstart = std::max(T, hx ? Tc : T);
        if (std::abs(fOf(Tad)) > 1.0e-6 * std::max(1.0, std::abs(H_in_W))
            && fOf(Tstart) < 0.0)
        {
            scalar a = Tstart, b = Tstart;
            scalar fb = fOf(b);
            while (fb < 0.0 && b < 3000.0)
            {
                a  = b;
                b  = std::min(3000.0, b + 50.0);
                fb = fOf(b);
            }
            if (fb >= 0.0)
                for (int it = 0; it < 60 && b - a > 1.0e-6; ++it)
                {
                    const scalar m = 0.5 * (a + b);
                    if (fOf(m) < 0.0) a = m; else b = m;
                }
            Tad = b;
        }
        scalar Thi = std::max(std::max(T, hx ? Tc : T), Tad) + 25.0;
        if (Thi > 3000.0) Thi = 3000.0;

        if (verbosity >= 3)
            std::cout << "  [cstr] scanning the energy balance on T in ["
                      << Tlo << ", " << Thi << "] K for steady states  "
                      << "(ceiling = complete conversion at " << Tad << " K)\n";

        // Scan for sign changes, then bisect each one.  ~1 K resolution.
        const int nScan = std::min(1000, std::max(120, int(Thi - Tlo)));

        //  The scan grid IS the Van Heerden diagram: publish G, R and their
        //  difference at every temperature the engine already visits, so the
        //  construction costs one extra enthalpy evaluation per point and no
        //  second sweep.
        UnitProfile vh;
        vh.xAxis = "T_K";
        vh.columns["T_K"].reserve(nScan + 1);
        vh.columns["G_kW"].reserve(nScan + 1);
        vh.columns["R_kW"].reserve(nScan + 1);
        vh.columns["phi_kW"].reserve(nScan + 1);
        auto pushVH = [&](scalar Tk)
        {
            scalar G = 0.0, R = 0.0;
            vanHeerden(Tk, G, R);
            vh.columns["T_K"].push_back(Tk);
            vh.columns["G_kW"].push_back(G / 1000.0);
            vh.columns["R_kW"].push_back(R / 1000.0);
            vh.columns["phi_kW"].push_back((R - G) / 1000.0);
        };
        pushVH(Tlo);

        //  Bisect one sign change between two temperatures where phi is
        //  DEFINED; a midpoint where the extents solve fails abandons the
        //  root (it cannot be certified) and is counted.
        auto bisectRoot = [&](scalar a, scalar b, scalar fa)
        {
            for (int it = 0; it < 100; ++it)
            {
                const scalar m = 0.5 * (a + b), fm = phi(m);
                if (std::isnan(fm)) return;
                if (fa * fm <= 0.0) b = m; else { a = m; fa = fm; }
                if (b - a < 1.0e-9) break;
            }
            roots.push_back(0.5 * (a + b));
        };
        int phiFailedScan = 0;           // scan points (not bisection probes)
        scalar Tp = Tlo, fp = phi(Tlo);
        if (std::isnan(fp)) ++phiFailedScan;
        for (int k = 1; k <= nScan; ++k)
        {
            const scalar Tq = Tlo + (Thi - Tlo) * scalar(k) / scalar(nScan);
            const scalar fq = phi(Tq);
            if (std::isnan(fq)) ++phiFailedScan;
            pushVH(Tq);
            if (std::isnan(fp) || std::isnan(fq))
            {
                //  SPLIT THE INTERVAL: sample it finely and test only
                //  neighbouring points where phi is defined.
                const int nSub = 16;
                scalar Ta = Tp, fa = fp;
                for (int m = 1; m <= nSub; ++m)
                {
                    const scalar Tb = (m == nSub) ? Tq
                        : Tp + (Tq - Tp) * scalar(m) / scalar(nSub);
                    const scalar fb = (m == nSub) ? fq : phi(Tb);
                    if (!std::isnan(fa) && !std::isnan(fb))
                    {
                        if (fa == 0.0) roots.push_back(Ta);
                        else if (fa * fb < 0.0) bisectRoot(Ta, Tb, fa);
                    }
                    Ta = Tb; fa = fb;
                }
            }
            else if (fp == 0.0) roots.push_back(Tp);
            else if (fp * fq < 0.0) bisectRoot(Tp, Tq, fp);
            Tp = Tq; fp = fq;
        }
        //  ANNOUNCED, whether or not it is zero (cstr05: 0).
        if (verbosity >= 2 || phiFailedScan > 0)
            std::cout << "  [cstr] extents solve failed at " << phiFailedScan
                      << " of " << (nScan + 1) << " scan temperatures"
                      << (phiFailedScan > 0
                          ? " -- no root is reported inside or across them;"
                            " intervals next to them were split" : "")
                      << "\n";
        profile_ = std::move(vh);

        if (roots.empty())
        {
            if (verbosity >= 1)
                std::cout << "  [cstr] WARNING: no steady state found on T in ["
                          << Tlo << ", " << Thi << "] K -- reporting T_guess\n";
            T_out = Tguess;
        }
        else
        {
            T_out = roots[0];
            for (const scalar r : roots)
                if (std::abs(r - Tguess) < std::abs(T_out - Tguess)) T_out = r;

            //  Mark every crossing on the diagram, and say which one the run
            //  REPORTS -- with three roots the middle one is the unstable
            //  state no start-up procedure can hold, and a diagram that hid
            //  which branch was taken would be the silence the case header
            //  argues against.
            if (profile_)
                for (std::size_t k = 0; k < roots.size(); ++k)
                    profile_->markers.push_back(
                        { roots[k],
                          std::string("steady state ") + std::to_string(k + 1)
                          + (std::abs(roots[k] - T_out) < 1.0e-9
                             ? " (reported)" : "") });
        }
        walk.close();                        // the search ends; the answer speaks
        bool ok = false;
        xi = extentsAt(T_out, ok);
        converged = ok && !roots.empty();
        recordResidual(lastRes);
        if (!ok) refuseNoRoot(xi, T_out);
        auditExtentRoots(T_out, xi[0]);

        if (verbosity >= 2)
        {
            std::cout << "  [cstr] steady state" << (roots.size() == 1 ? "" : "s")
                      << " found: " << roots.size();
            if (!roots.empty())
            {
                std::cout << "  (";
                for (std::size_t k = 0; k < roots.size(); ++k)
                    std::cout << (k ? ", " : "") << roots[k] << " K";
                std::cout << ")";
            }
            if (roots.size() > 1)
                std::cout << "  -- MULTIPLICITY; reporting the one nearest T_guess = " << Tguess << " K";
            std::cout << "\n";
        }
    }

    // ---- Outlet -------------------------------------------------------
    //  THE CONVERGED STATE IS CHECKED BEFORE ANY CLIP (C498, R-012).  The
    //  probe tolerance above is room for a finite-difference step at a vertex
    //  of the feasible set; it is never a licence to ACCEPT a final state with
    //  a negative flow (the clip then reads it as zero and creates mass).  The
    //  tolerance here is the Newton's own, relative to the feed.
    if (converged)
        for (std::size_t i = 0; i < n; ++i)
        {
            scalar v = F_i_in[i];
            for (std::size_t j = 0; j < R; ++j) v += nu[j][i] * xi[j];
            if (!(v >= -1.0e-9 * F_in))
                throw InfeasibleTrial("CSTR: the converged extents give '"
                    + thermo.comp(i).name() + "' an outlet flow of "
                    + std::to_string(v * 3.6) + " kmol/h (feed "
                    + std::to_string(F_i_in[i] * 3.6) + " kmol/h): a reaction"
                    " cannot consume more of a species than it is fed, so the"
                    " rate law has no steady state inside the feasible region"
                    " at these feeds and this volume.  Refused rather than"
                    " clipped to zero, which would create mass.");
        }
    sVector F_i_out(n, 0.0); scalar F_out = 0.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        scalar v = F_i_in[i];
        for (std::size_t j = 0; j < R; ++j) v += nu[j][i] * xi[j];
        F_i_out[i] = std::max(0.0, v);
        F_out     += F_i_out[i];
    }
    sVector z_out(n, 0.0);
    if (F_out > 0.0) for (std::size_t i = 0; i < n; ++i) z_out[i] = F_i_out[i] / F_out;

    //  Its own equilibrium at (T_out, P, z_out) -- C73, the single-reaction
    //  site's comment.  P is the feed's, which the flowsheet gives the outlet.
    const reactorOutlet::OutletState outSt = reactorOutlet::outletState(
        T_out, P, z_out, pinned_in, vf_in, thermo, "cstr", unitNameOf(dict));
    produced_.clear();
    ProcessStream out;
    out.name = "out";
    out.F  = F_out / 1000.0;                 // mol/s -> kmol/s
    out.T  = T_out;                          // a RESULT when non-isothermal
    out.P  = 0.0;                            // set by the flowsheet
    out.z  = z_out;
    out.vf = outSt.vf;                       // its own equilibrium (C73)
    produced_.push_back(out);

    // ---- KPIs ---------------------------------------------------------
    kpis_.clear();
    closures_.clear();
    kpis_["V_R"]            = V_R;
    kpis_["T"]              = T_out;
    kpis_["tau_s"]          = tau;
    kpis_["nReactions"]     = static_cast<scalar>(R);
    kpis_["newtonResidual"] = lastRes;
    kpis_["F_in_kmol_h"]    = F_in_kmols * 3600.0;
    kpis_["F_out_kmol_h"]   = F_out * 3600.0 / 1000.0;
    kpis_["T_out"] = T_out;
    if (!isoT)
    {
        kpis_["dT_rise"]      = T_out - T;
        kpis_["T_guess"]      = Tguess;
        kpis_["steadyStates"] = scalar(roots.size());   // 3 means multiplicity
    }
    //  The outlet state, for a law whose rate constant reads more than T.
    sVector concOut(n, 0.0), xOut(n, 0.0);
    {
        const sVector Fo = flowsOf(xi);
        scalar Fsum = 0.0;
        for (std::size_t i = 0; i < n; ++i) { concOut[i] = Fo[i] / Q; Fsum += Fo[i]; }
        if (Fsum > 0.0) for (std::size_t i = 0; i < n; ++i) xOut[i] = Fo[i] / Fsum;
    }
    RateState outState;
    outState.T = T_out; outState.P = P; outState.conc = &concOut; outState.x = &xOut;
    outState.amountPerKmol = 1000.0;
    for (std::size_t j = 0; j < R; ++j)
    {
        kpis_["xi_" + rname[j] + "_mol_per_s"] = xi[j];
        if (law[j]->hasRateConstant())
            kpis_["k_"  + rname[j]] = law[j]->rateConstant(thermo, outState);
        //  Declared as one `reaction <name>;` (C288): the conversion keeps the
        //  name it has on the isothermal path, so a view of the case still reads it.
        if (!dict->hasDictList("reactions"))
        {
            const std::size_t iLim = thermo.indexOf(rxnList[j]->lookupWord("limitingReactant"));
            if (F_i_in[iLim] > 0.0) kpis_["X_limiting"] = -nu[j][iLim] * xi[j] / F_i_in[iLim];
        }
    }
    // Duty from the ENTHALPY BALANCE on the formation datum (one reaction-heat
    // resolver -- never a per-reaction dH_rxn key).
    try
    {
        kpis_["Q_kW"] = cstrDutyKW(F_in_kmols, T, P, pinned_in, vf_in,
                                   z_in, produced_, thermo);
    }
    catch (const std::exception&) { rethrowHardRefusal(); /* a species lacks formation data -- no duty */ }
    kpis_.insert(declaredHeatKpis.begin(), declaredHeatKpis.end());
    //  The non-isothermal balance above is solved on the surface the duty is
    //  priced on (C77), so the duty IS the external heat: zero adiabatic, the
    //  jacket's U A (T_c - T_out) jacketed.  A steady state that leaves more
    //  is a pure product on its saturation jump (ReactorOutlet.H) -- said.
    if (!isoT && kpis_.count("Q_kW") && !roots.empty())
    {
        const scalar Qext_kW  = hx ? UA * (Tc - T_out) / 1000.0 : 0.0;
        const scalar gap_kW   = kpis_["Q_kW"] - Qext_kW;
        const scalar tol_kW   = 1.0e-6 * std::max(1.0, std::abs(H_in_W) / 1000.0);
        if (std::abs(gap_kW) > tol_kW)
            reactorOutlet::announceUnmatchedEnthalpy("cstr", unitNameOf(dict),
                tmode, T_out, gap_kW);
        //  A CLOSURE VARIABLE (DEV.md 4c C174).  Under an energy balance the
        //  published Q_kW is H(out) - H(in) on the published streams, so the
        //  report's closure over this unit is zero for ANY outlet temperature
        //  -- a T-solve that missed would publish its miss as a duty and the
        //  plant's first law would still close.  The model ALSO says what the
        //  heat is (zero adiabatic, U A (T_c - T_out) jacketed): that is the
        //  second route, and the record is `verified` only when they agree --
        //  the very comparison the announcement above has always made.
        ClosureVariable c;
        c.balance    = "energy";
        c.variable   = "Q_kW";
        c.rule       = "Q_kW = H(outlet) - H(inlet) on the published streams";
        c.blindTo    = "whether the outlet temperature satisfies the "
                       + std::string(hx ? "jacket's" : "adiabatic")
                       + " energy balance -- the closure holds for ANY T_out";
        c.check      = hx ? "the jacket: U A (T_c - T_out)"
                          : "adiabatic: no heat crosses";
        c.hasCheck   = true;
        c.checkValue = Qext_kW;
        c.gap        = gap_kW;
        c.tolerance  = tol_kW;
        c.mustAgree  = true;
        c.verified   = std::abs(gap_kW) <= tol_kW;
        if (!c.verified)
            c.note = "the published duty is not the heat the model says "
                     "crossed: the outlet's enthalpy is one no temperature on "
                     "the priced surface carries (a pure product on its "
                     "saturation jump, reactorOutlet.H) -- announced above";
        closures_.push_back(std::move(c));
    }

    if (verbosity >= 2) reactorOutlet::printOutletState(outSt);
    if (verbosity >= 2)
    {
        std::cout << "\n=================  CSTR (multi-reaction) Result  ====================\n"
                  //  nIter is CUMULATIVE: every trial T of the steady-state
                  //  scan (and each bisection) re-enters the extent Newton and
                  //  adds its count, so an adiabatic case prints hundreds where
                  //  the answer itself took a handful.  Say so on the line --
                  //  the isothermal flash learned the same lesson
                  //  ("CUMULATIVE ... across ALL composition-outer passes").
                  //  Found 2026-09-02 writing cstr04_adiabatic's README: a
                  //  student reading "Newton 882 it" for ONE reaction concludes
                  //  the solver is struggling.
                  << "  Reactions:        " << R << "   (Newton " << nIter
                  << " it CUMULATIVE across the steady-state scan, final residual "
                  << std::scientific << std::setprecision(2)
                  << lastRes << ")\n" << std::fixed << std::setprecision(5)
                  << "  V_R = " << V_R << " m^3    tau = " << std::setprecision(2)
                  //  F_out is mol/s; mol/s -> kmol/h is x3.6 and nothing else.
                  //  This line printed "* 3.6 / 1000.0" and so reported a
                  //  1 kmol/h feed as "F_out = 0.0010 kmol/h" -- the KPI beside
                  //  it (F_out_kmol_h, golden-pinned) was right all along, only
                  //  the console the student reads first was 1000x off.  Same
                  //  day, same README.
                  << tau << " s    F_out = " << std::setprecision(4)
                  << (F_out * 3.6) << " kmol/h\n";
        if (catLoad > 0.0)
            std::cout << "  catalyst:         " << std::fixed << std::setprecision(1)
                      << catLoad << " kg/m^3 bulk  (rate constants are per gram of catalyst)\n";
        std::cout << "  thermalMode:      " << tmode;
        if (!isoT) std::cout << "   T_in = " << std::setprecision(2) << T
                             << " K -> T_out = " << T_out << " K   (dT = "
                             << (T_out - T) << " K, landed from T_guess = " << Tguess << " K)";
        std::cout << "\n";
        for (std::size_t j = 0; j < R; ++j)
        {
            std::cout << "  " << std::left << std::setw(12) << rname[j] << std::right
                      << "  k(T_out) = " << std::scientific << std::setprecision(3);
            if (law[j]->hasRateConstant())
                std::cout << law[j]->rateConstant(thermo, outState);
            else
                std::cout << "(none declared)";
            std::cout << "   xi = " << xi[j] << " mol/s"
                      << "   [" << law[j]->typeName() << "]\n" << std::fixed;
            if (const ExpressionRate* ex = law[j]->asExpression())
                std::cout << ex->describe("      ");
        }
        std::cout << "=====================================================================\n\n";
    }
    return converged ? 0 : 1;
}

} // namespace Choupo
