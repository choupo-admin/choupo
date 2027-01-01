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

#include "GibbsReactor.H"
#include "thermo/PropertyDomainError.H"
#include "core/InfeasibleTrial.H"   // the adiabatic T search refuses a trial (C245 3a)
#include "core/Advisory.H"
#include "core/Constants.H"
#include "gibbsMethod/GibbsMethod.H"
#include "gibbsMethod/InteriorPointGibbs.H"
#include "solver/NewtonRaphson.H"
#include "unitOperations/flash/StreamEquilibrium.H"   // the ONE resolve-and-price home
#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>
#include "ReactionHeat.H"
namespace Choupo {

scalar GibbsReactor::stateEnthalpy_W(const GibbsProblem&     prob,
                                     const GibbsEquilibrium& eq,
                                     scalar                  T)
{   //  Each PHASE priced as its published stream is (priceState, unpinned), never a blend at z.
    const ThermoPackage& thermo = *prob.thermo;
    scalar Ng = 0.0, Nl = 0.0;
    sVector y(thermo.n(), 0.0), x(thermo.n(), 0.0);
    for (std::size_t i = 0; i < prob.N(); ++i)
    {
        Ng += eq.nGas[i];                       y[prob.compIdx[i]] = eq.nGas[i];
        if (!eq.nLiq.empty()) { Nl += eq.nLiq[i]; x[prob.compIdx[i]] = eq.nLiq[i]; }
    }
    for (auto& v : y) v = (Ng > 0.0) ? v / Ng : 0.0;
    for (auto& v : x) v = (Nl > 0.0) ? v / Nl : 0.0;
    const auto leg = [&](const sVector& z, scalar F, scalar vf, const char* where)
    {   //  F in mol/s, so priceState's F x (J/mol) is W.
        return F > 0.0 ? pricedOrAsPublished(T, prob.P, z, F, false, vf, thermo, where) : 0.0;
    };
    return leg(y, Ng, 1.0, "gibbsReactor gas") + leg(x, Nl, 0.0, "gibbsReactor condensate") + pureSolidEnthalpy_W(prob, eq, T);
}

GibbsReactor::ApproachDirection
GibbsReactor::approachDirection(const GibbsMethod&    method,
                                const GibbsProblem&   prob,
                                scalar                T,
                                scalar                magnitude,
                                const AdiabaticProbe* adiabatic)
{
    ApproachDirection d;
    const ThermoPackage& thermo = *prob.thermo;
    const std::size_t    N      = prob.N();

    //  The probe: the TRUE equilibrium from this feed at the physical T.
    //  The extent it reaches is the only extent a stoichiometry-free reactor
    //  has, and the isothermal enthalpy change over it is the thermicity of
    //  the transformation AS IT RUNS from this feed -- which is what decides
    //  the direction a real bed falls short in.
    GibbsProblem probe = prob;
    probe.dTapproach = 0.0;
    const GibbsEquilibrium e0 = method.solve(probe, T, {});

    scalar Nin = 0.0;
    for (auto v : prob.nIn) Nin += v;
    scalar extent = 0.0;     // max |n_out - n_in| / N_in, dimensionless
    if (e0.converged && Nin > 0.0)
    {
        for (std::size_t i = 0; i < N; ++i)
        {
            const scalar nOut = e0.nGas[i] + (e0.nLiq.empty() ? 0.0 : e0.nLiq[i]);
            extent = std::max(extent, std::abs(nOut - prob.nIn[i]) / Nin);
        }
        sVector zIn(thermo.n(), 0.0);
        for (std::size_t i = 0; i < N; ++i) zIn[prob.compIdx[i]] = prob.nIn[i] / Nin;
        const scalar H_in_W  = Nin * thermo.H_stream_formation(T, prob.P, 1.0, zIn);
        const scalar H_eq_W  = stateEnthalpy_W(prob, e0, T);
        d.dH_kJ_per_kmolFeed = (H_eq_W - H_in_W) / Nin;   // J/mol == kJ/kmol
    }

    //  The RULE has ONE home, TemperatureApproach.H (included by the header),
    //  shared with the per-reaction reading of `equilibriumReactor`: this
    //  function only reads the one thermicity a stoichiometry-free reactor
    //  has -- the overall transformation from this feed -- and hands it over.
    //  (Eleven lines, as the code they replace: EduTool lessons cite this
    //  file by line number, so its numbering is kept.)
    const temperatureApproach::ApproachSign s = temperatureApproach::fromThermicity(
        d.dH_kJ_per_kmolFeed, e0.converged && extent > 1.0e-12);
    d.determined = s.determined;
    d.sign       = s.sign;
    d.word       = s.word;

    std::ostringstream m;
    m << std::fixed << std::setprecision(2);
    m << "temperatureApproach " << magnitude << " K is a MAGNITUDE; the engine"
         " assigned its direction";
    //  ADIABATIC: the reading is at the dT = 0 ADIABATIC outlet, never at
    //  the seed (2026-10-03) -- say which state decided, and what reached it.
    if (adiabatic)
        m << " (adiabatic mode: the physical T is the answer, so the reading"
             " is taken at the dT = 0 ADIABATIC outlet T0 = " << T << " K --"
             " the state THIS bed reaches with no approach, solved first from"
             " the seed " << adiabatic->T_seed << " K in "
          << adiabatic->outerIterations << " outer iteration"
          << (adiabatic->outerIterations == 1 ? "" : "s")
          << (adiabatic->converged ? "" : ", NOT converged")
          << "; the seed cannot move the sign)";
    m << ": the overall transformation from THIS feed to its equilibrium at T = "
      << T << " K is ";
    if (d.determined)
    {
        m << (d.sign > 0 ? "EXOTHERMIC" : "ENDOTHERMIC")
          << " (dH = " << d.dH_kJ_per_kmolFeed
          << " kJ per kmol of feed, isothermal, on the package's enthalpy"
             " surface -- never the published Q_kW), so the REACTION"
             " equilibrium is evaluated at T "
          << (d.sign > 0 ? "+ " : "- ") << magnitude << " K -- a "
          << (d.sign > 0 ? "HIGHER" : "LOWER")
          << " evaluation temperature is the one that under-predicts an "
          << d.word << " reaction.";
    }
    else
    {
        m << "thermally UNDETERMINED ("
          << (!e0.converged ? "the equilibrium probe did not converge"
              : extent <= 1.0e-12 ? "the feed is already at equilibrium: no conversion"
              : "dH = 0 exactly")
          << "), so the direction takes the DEFAULT, T + " << magnitude
          << " K, and says so.";
    }
    m << "  The reading is GLOBAL (the OVERALL thermicity decided; a reaction"
         " of the other thermicity riding inside it -- a shift inside a"
         " reformer -- is not resolved) and is taken from THIS FEED: a feed"
         " already past the equilibrium at T (a quench stage) runs the"
         " transformation the other way, and the approach then lands on the"
         " feed's own side, which the engine reads and does not judge.";
    d.message = m.str();
    return d;
}

int GibbsReactor::solve(const DictPtr& dict,
                        const ThermoPackage& thermo,
                        int verbosity)
{
    auto feedDict = dict->subDict("feed");
    auto operDict = dict->subDict("operation");
    auto compDict = dict->subDict("composition");

    const scalar F_in_kmols = feedDict->lookupScalar("F", Dims::molarFlow);
    const scalar T_guess   = operDict->lookupScalar("T", Dims::temperature);
    if (!(T_guess > 0.0))
        throw std::runtime_error("GibbsReactor: operation.T = "
            + std::to_string(T_guess) + " K is at or below absolute zero --"
            " the reactor temperature (or, in adiabatic mode, the outer"
            " Newton's seed) is absolute (DEV.md 4c C40)");
    const scalar P         = operDict->lookupScalar("P", Dims::pressure);
    const std::string mode = operDict->lookupWordOrDefault("mode", "isothermal");
    if (mode != "isothermal" && mode != "adiabatic")
        throw std::runtime_error("GibbsReactor: unknown mode '" + mode
            + "' (expected 'isothermal' or 'adiabatic')");
    const scalar Q_kJ_per_kmol = operDict->lookupScalarInOrDefault("Q", 0.0, Dims::molarEnergy, "kJ/kmol");   /* C454 family 18: bare = kJ/kmol; a POWER (`Q -500 kW;`) is refused by its dimensions, it ran as -500 J/mol */ if (dict->hasDictList("reactions")) for (const auto& rx : dict->lookupDictList("reactions")) refuseDeclaredHeat(*rx, "gibbsReactor", "It has no reactions and therefore no extents to multiply a per-extent heat by: it minimises G over element-conserving species, so a measured heat of reaction has nothing to correct.  Use a cstr, conversionReactor or batchReactor with the declared reaction.");

    // `approachTemperature` is RETIRED (2026-09-26).  It was a SECOND approach
    // key read by this same solve, 76 lines above the one that announces
    // itself, and a DIFFERENT model: it shifted the temperature ARGUMENT
    // handed to the Gibbs method, so Psat and the fugacity coefficients moved
    // with the chemistry, while `temperatureApproach` (below) shifts the
    // reaction alone and keeps enthalpy, Psat and the energy balance at the
    // physical T.  It printed nothing, published no KPI, and the two ADDED
    // when both were declared -- the "dT survived in a copied dict" accident
    // the announcement below exists to prevent, sitting unannounced above it.
    // The key is read ONLY to refuse by name (the `Heater` `Tout` posture).
    if (operDict->found("approachTemperature"))
    {
        throw std::runtime_error(
            "GibbsReactor: 'approachTemperature' is no longer a valid operation "
            "key (retired 2026-09-26).  Declare 'temperatureApproach <dT>;' "
            "instead.\n"
            "  The two were DIFFERENT models, not two spellings of one: "
            "'approachTemperature' shifted the whole equilibrium evaluation to "
            "(T + dT), so Psat and the fugacity coefficients moved with the "
            "chemistry, silently and with no KPI; 'temperatureApproach' "
            "evaluates the REACTION equilibrium at (T + dT) and keeps enthalpy, "
            "Psat and the energy balance at the physical T, is ANNOUNCED on "
            "every run and published as the KPI temperatureApproach_K.\n"
            "  Declare 'temperatureApproach' as a MAGNITUDE (>= 0 K): the "
            "engine assigns its direction from the reaction's thermochemistry "
            "-- T + dT for an exothermic overall transformation (ammonia "
            "synthesis, shift), T - dT for an endothermic one (steam "
            "reforming) -- and announces which it chose and why.");
    }

    // Solution method: selectable sub-model, default elementPotential
    // (ideal gas + ideal liquid).  In the `model` slot right after `type`,
    // falling back to a `model` key inside operation for older cases.
    const std::string modelName = dict->lookupWordOrDefault(
        "model", operDict->lookupWordOrDefault("model", "elementPotential"));
    auto method = GibbsMethod::New(modelName);
    //  THE OPTIONAL `interiorPoint { }` BLOCK (design record sec. 3.3, slice B1): read by the
    //  interiorPoint method alone, REFUSED by name under any other model.
    std::string ipLogPath;
    if (dict->found("interiorPoint"))
    {
        auto* ip = dynamic_cast<InteriorPointGibbs*>(method.get());
        if (!ip) InteriorPointGibbs::refuseBlockUnder(modelName);
        const InteriorPointGibbs::Options o = InteriorPointGibbs::readBlock(dict->subDict("interiorPoint"));
        ip->setOptions(o);
        ipLogPath = o.log;
    }

    // -- Elements and species ----------------------------------------------
    auto elems = operDict->lookupWordList("elements");
    const std::size_t M = elems.size();
    if (M == 0) throw std::runtime_error("GibbsReactor: 'elements' is empty");
    auto specs = operDict->lookupDictList("species");
    const std::size_t N = specs.size();
    if (N == 0) throw std::runtime_error("GibbsReactor: 'species' is empty");
    if (N <= M)
        throw std::runtime_error("GibbsReactor: need more species than elements"
            " for a non-degenerate equilibrium (got " + std::to_string(N)
            + " species and " + std::to_string(M) + " elements)");

    std::vector<std::vector<scalar>> A(M, std::vector<scalar>(N, 0.0));
    std::vector<std::size_t>         compIdx(N);
    std::vector<std::string>         specNames(N);
    std::vector<bool>                condensable(N, false);
    for (std::size_t i = 0; i < N; ++i)
    {
        auto sd = specs[i];
        const std::string sname = sd->lookupWord("name");
        compIdx[i]   = thermo.indexOf(sname);
        specNames[i] = sname;
        auto atoms = sd->lookupList("atoms");
        if (atoms.size() != M)
            throw std::runtime_error("GibbsReactor: species '" + sname
                + "' atoms list has " + std::to_string(atoms.size())
                + " entries, expected " + std::to_string(M));
        for (std::size_t j = 0; j < M; ++j) A[j][i] = atoms[j];
        if (!thermo.comp(compIdx[i]).hasGibbsData())
            throw std::runtime_error("GibbsReactor: species '" + sname
                + "' is missing a standardThermochemistry block in its.dat file");
        (void)thermo.comp(compIdx[i]).S298();   // refuses by name before any solve
        // A species can condense if it carries a vapour-pressure model; the
        // method's supersaturation check decides whether it actually does.
        condensable[i] = thermo.comp(compIdx[i]).hasVaporPressure();
    }

    // -- Feed -> species mole numbers + element balance --------------------
    const scalar F_mol_s = F_in_kmols * 1000.0;
    sVector z(thermo.n(), 0.0);
    scalar zsum = 0.0;
    for (const auto& key : compDict->keys())
    {
        std::size_t k = thermo.indexOf(key);
        z[k] = compDict->lookupScalar(key);
        zsum += z[k];
    }
    for (auto& v : z) v /= zsum;

    //  A fed species the case leaves out of `operation.species` would vanish
    //  from the minimisation inventory: refuse by name (both Gibbs methods
    //  read nIn from here).
    {
        std::string missing;
        for (std::size_t k = 0; k < z.size(); ++k)
        {
            //  below kUnlistedTrace a fed amount is a finite-difference probe of
            //  a zero tear flow (Newton-on-tears perturbs EVERY component), not
            //  a feed: refusing it made a tear with an absent species unstartable
            constexpr double kUnlistedTrace = 1.0e-6;
            if (z[k] <= kUnlistedTrace) continue;
            bool listed = false;
            for (std::size_t i = 0; i < N; ++i) if (compIdx[i] == k) listed = true;
            if (!listed) missing += (missing.empty() ? "" : ", ") + thermo.comp(k).name();
        }
        if (!missing.empty())
            throw std::runtime_error(
                "GibbsReactor: the feed carries species not listed in"
                " operation.species: " + missing + ".  Their moles would be"
                " dropped from the Gibbs inventory.  Add them to"
                " operation.species, or remove them from the feed.");
    }
    sVector nIn(N, 0.0);
    for (std::size_t i = 0; i < N; ++i) nIn[i] = z[compIdx[i]] * F_mol_s;

    //  A SOLID IN THE FEED IS NOT CARRIED, SO IT REFUSES BY NAME (DEV.md 4c
    //  C110 G6), on `equilibriumReactor`'s posture (EquilibriumReactor.cpp,
    //  "a solid in the feed is not implemented").  The pure-solid phase here
    //  is only what the equilibrium DEPOSITS (C14).  A feed's solid phase
    //  `s[]` reaches this unit as a `solids {}` block that nothing below
    //  reads, so it was dropped at exit 0 -- MEASURED on a copy of gibbs11
    //  whose feedLow carried 0.91 kmol/h of graphite as its solid phase: the
    //  run converged, the plant's carbon came in at 2.91 and left at 2.00
    //  kmol-atom/h, and only the element-balance report said so.  A pure
    //  solid in the FLUID composition is refused here too, by name: it enters
    //  the element totals, and the run then died pricing the inlet enthalpy
    //  on the ideal-gas rung (the reference-rung refusal, after the solve) --
    //  a refusal that names a Cp block it tells the reader not to add, not
    //  the solid in the feed.  Carrying a feed solid is a feature (its atoms
    //  into `b`, its enthalpy on the solid rung on both duty paths), not a
    //  guard to relax.
    {
        const std::string unitName = dict->name().empty()
            ? dict->lookupWordOrDefault("name", "(unnamed)") : dict->name();
        if (dict->found("solids"))
        {
            std::string names;
            auto sd = dict->subDict("solids");
            if (sd->found("solidMolarFlows"))
                for (const auto& key : sd->subDict("solidMolarFlows")->keys())
                    names += (names.empty() ? "" : ", ") + key;
            throw std::runtime_error("gibbsReactor " + unitName
                + ": the feed carries a SOLID phase"
                + (names.empty() ? std::string() : " (" + names + ")")
                + " -- a solid in the feed is not implemented (the unit reads"
                " the fluid composition only, and would drop the solid, its"
                " atoms and its enthalpy).  The solid phase here is only what"
                " the equilibrium deposits.");
        }
        for (std::size_t k = 0; k < thermo.n(); ++k)
            if (z[k] > 0.0 && pureSolidPhase::isPureSolid(thermo.comp(k)))
                throw std::runtime_error("gibbsReactor " + unitName
                    + ": the feed carries pure solid '" + thermo.comp(k).name()
                    + "' in its fluid composition -- a solid in the feed is not"
                    " implemented; the solid phase here is only what the"
                    " equilibrium deposits.  Remove it from the feed, or feed the"
                    " fluid alone.");
    }

    sVector b(M, 0.0);
    for (std::size_t j = 0; j < M; ++j)
        for (std::size_t i = 0; i < N; ++i) b[j] += A[j][i] * nIn[i];
    for (std::size_t j = 0; j < M; ++j)
        if (b[j] <= 0.0)
            throw std::runtime_error("GibbsReactor: element '" + elems[j]
                + "' has zero or negative balance (feed must contain it)");

    GibbsProblem prob;
    prob.thermo = &thermo;
    prob.A = A; prob.b = b; prob.nIn = nIn; prob.compIdx = compIdx;
    prob.condensable = condensable; prob.P = P; prob.elements = elems;
    //  `temperatureApproach` is the ONE approach key: the method receives
    //  the physical T and applies `prob.dTapproach` to g_pure_ig alone
    //  (ElementPotential.cpp).  THE CASE DECLARES A MAGNITUDE; THE ENGINE ASSIGNS THE DIRECTION
    //  (Vitor, 2026-09-26).  A negative value is not a sign to be judged but
    //  an invalid magnitude, refused by name.  The direction is resolved
    //  below, once the enthalpy surface is in hand (`approachDirection`).
    const scalar dTmagnitude = operDict->found("temperatureApproach")
                             ? operDict->lookupTemperatureDifference("temperatureApproach") : 0.0;
    if (dTmagnitude < 0.0)
    {
        std::ostringstream m;
        m << "GibbsReactor: 'temperatureApproach' must be a MAGNITUDE (>= 0 K);"
             " got " << dTmagnitude << ".  Declare the SIZE of the approach"
             " to equilibrium; the engine assigns its sign from the reaction's"
             " thermochemistry -- the REACTION equilibrium is evaluated at"
             " T + dT for an exothermic overall transformation and at T - dT"
             " for an endothermic one -- and announces which it chose and why."
             "  A real bed never crosses its own equilibrium curve, so the"
             " approach has no sign of its own to declare.";
        throw std::runtime_error(m.str());
    }
    prob.dTapproach = 0.0;   // resolved (signed) below when a magnitude is declared

    scalar N0 = 0.0; for (auto v : nIn) N0 += v;

    // Verbose Newton-trace hook (records + prints at verbosity >= 3).
    auto makeHook = [&](bool record) -> GibbsMethod::IterHook {
        if (!record) return [this](int, scalar nf, scalar){ recordResidual(nf); };
        if (verbosity >= 3)
            return [this](int it, scalar nf, scalar al){
                recordResidual(nf);
                std::cout << "    iter " << std::setw(3) << it
                          << "   |F| = " << std::scientific << std::setprecision(4) << nf
                          << "   α = " << std::fixed << std::setprecision(4) << al << "\n";
            };
        return [this](int, scalar nf, scalar){ recordResidual(nf); };
    };

    //  ---- ENTHALPY ON THE PACKAGE'S OWN SURFACE -------------------------
    //
    //  This used to sum `h_pure_ig` per component -- ideal gas -- while the
    //  streams this reactor produces are priced by the package, which may be
    //  a cubic EoS.  The adiabatic mode then solved `H_out,ig = H_in,ig + Q`
    //  and wrote a temperature at which the PUBLISHED enthalpies differ by
    //  exactly the residual functions: `R_out - R_in`, -938.21 kW on
    //  ammonia02's converter at 200 bar, on a unit whose correct residual is
    //  zero.  The ISOTHERMAL mode of this same unit already used
    //  `H_stream_formation` (below), so one unit ran two enthalpy surfaces
    //  depending on its mode.  Now both use the package's.
    //
    //  SCOPE, unchanged and stated: the balance is over the reactor's OWN
    //  declared species (`compIdx`).  A feed component outside that list is
    //  not in `nIn` and is not in this balance -- as before.
    //  The arithmetic lives in `stateEnthalpy_W` (one home) because the
    //  approach DIRECTION reads the same surface (below).
    auto enthalpy = [&](const GibbsEquilibrium& eq, scalar T) -> scalar {
        return stateEnthalpy_W(prob, eq, T);
    };

    //  ---- THE DIRECTION OF THE APPROACH, ASSIGNED HERE AND ANNOUNCED ------
    //
    //  Forum-ratified 2026-07-02: chemistry at T+dT, physical state at T,
    //  announced LOUD here AND at the point of consumption (a KPI carries it
    //  into every results block -- the "dT=50 survived in a copied dict for
    //  months" accident).  Ruled 2026-09-26: the SIGN is the engine's, read
    //  off the thermicity of the overall transformation from this feed at the
    //  physical T (see `approachDirection`).  ISOTHERMAL: the physical T is
    //  `operation.T`, so the reading is taken here, before the solve.
    //  ADIABATIC: the physical T is the ANSWER, so the reading is taken
    //  inside the adiabatic branch below, at the dT = 0 adiabatic outlet --
    //  never at the seed, which decided the sign until 2026-10-03 and could
    //  decide it wrong (GibbsReactor.H, `AdiabaticProbe`).  ONE announcement
    //  for both modes.
    auto announceApproach = [&](const ApproachDirection& dir) {
        prob.dTapproach = dir.sign * dTmagnitude;
        std::cout << "  [gibbs] temperatureApproach = " << dTmagnitude
                  << " K: REACTION equilibrium evaluated at T "
                  << (prob.dTapproach > 0 ? "+ " : "- ")
                  << std::abs(prob.dTapproach)
                  << " K; enthalpy, Psat and the energy balance stay at the"
                     " physical T.\n"
                     "          " << dir.message << "\n"
                     "          This is an EMPIRICAL closeness-to-equilibrium"
                     " parameter (calibrated, never predicted); 0 = true"
                     " equilibrium.  GLOBAL: it cannot resolve per-reaction"
                     " approaches (e.g. WGS vs methanol), and at high P it"
                     " will absorb missing fugacity corrections.\n";
        AdvisoryLog::instance().add("model", dir.determined ? "info" : "warning",
                                    "gibbsReactor "
                                    + dict->lookupWordOrDefault("name", "(unnamed)"),
                                    dir.message);
    };
    if (dTmagnitude > 0.0 && mode == "isothermal")
        announceApproach(approachDirection(*method, prob, T_guess, dTmagnitude));

    //  ---- THE NEWTON LOG, OPT-IN (2026-09-27, commission C15) ------------
    //
    //  `newtonLog <file>;` in the operation block writes the method's
    //  structured log (GibbsMethod.H, `GibbsLogRecord`) as CSV once the solve
    //  ends: every iterate's element potentials, ln N, residuals and ln n_i,
    //  the step, the seed route, and the liquid / solid phase searches.  It
    //  exists because a console is not a channel: the EduTool that walks the
    //  element-potential method draws these rows, it does not recompute them.
    //  Absent, nothing is collected and nothing is written.
    //
    //  WHAT IS LOGGED IS THE SOLVE THAT PRODUCED THE ANSWER: the isothermal
    //  solve, or in adiabatic mode the final solve at the converged T (the
    //  outer Newton's trial temperatures are not logged).  A method that
    //  does not implement the log is REFUSED by name rather than handed a
    //  file that looks complete and is not -- reactiveFlash's liquid loop and
    //  directMin's simplex write nothing into it.
    const std::string newtonLogPath =
        operDict->lookupWordOrDefault("newtonLog", "");
    std::vector<GibbsLogRecord> logRecords;
    GibbsLog logSink;
    if (!ipLogPath.empty())
        logSink = [&logRecords](const GibbsLogRecord& r) { logRecords.push_back(r); };
    if (!newtonLogPath.empty())
    {
        if (method->name() != "elementPotential")
            throw std::runtime_error("GibbsReactor: `newtonLog` is written by"
                " the elementPotential method only; model '" + modelName
                + "' (" + method->name() + ") does not record its iterations"
                ", so the log would look complete and not be.  Remove"
                " `newtonLog`, or select `model elementPotential;`.");
        refuseGibbsLogPath(newtonLogPath);
        logSink = [&logRecords](const GibbsLogRecord& r)
            { logRecords.push_back(r); };
    }

    // -- Mode dispatch ------------------------------------------------------
    scalar T_final = T_guess;
    GibbsEquilibrium eq;
    int outerIter = 0;
    int probeOuterIter = -1;   // the dT = 0 probe's count; -1 = no probe ran
    if (mode == "adiabatic")
    {
        const scalar T_in = feedDict->lookupScalar("T", Dims::temperature);
        //  THE INLET ON THE SAME SURFACE AND IN THE STATE IT CARRIES -- the
        //  report's own reading of the feed (`feedEnthalpy_W`, C112 point 6);
        //  a two-phase feed priced as a gas is short its liquid's latent heat.
        scalar  Nin = 0.0;
        for (std::size_t i = 0; i < N; ++i) Nin += nIn[i];
        //  Nin only guards an empty feed: the composition is read inside
        //  `feedEnthalpy_W` from the problem, so both modes read ONE inlet.
        //  AT THE FEED'S OWN PRESSURE, not the reactor's.  ammonia02's
        //  preheatedFeed arrives at 232.3 bar and the converter operates at
        //  200: evaluating the inlet at the operating pressure charges the
        //  reactor a departure-function step that belongs to the pipe.
        const scalar P_in = feedDict->found("P")
                          ? feedDict->lookupScalar("P", Dims::pressure) : P;
        const scalar H_in = (Nin > 0.0)
            ? feedEnthalpy_W(feedDict, T_in, P_in, prob) : 0.0;
        const scalar Q_J_s = Q_kJ_per_kmol * F_mol_s;

        //  AN UNCONVERGED INNER EQUILIBRIUM IS AN INFEASIBLE TRIAL, NOT A
        //  NUMBER (C245 slice 3a).  It was a 1e30 penalty that the central
        //  difference below differenced into a slope of order 1e30 (announced
        //  since 2026-09-27, DEV.md §5 A3; removed by C245).  Where the inner
        //  equilibrium does not converge there is no enthalpy to balance, so
        //  the residual THROWS `InfeasibleTrial`; the 1-D solve below catches
        //  it and backtracks toward the last accepted temperature, never
        //  treating the point as a value.  Each temperature at which it
        //  happened is still counted (`penalisedT`) and the run says so.
        std::vector<scalar> penalisedT;
        auto fT = [&](scalar Tt) -> scalar {
            //  `nro.bracket` is false, so `nro.lower` binds only the seed and a
            //  Newton step may leave physics entirely (gibbs05 given
            //  `Q -2.0e5;` walked to T = -100 K).  No state exists there:
            //  REFUSE by name rather than evaluate one (DEV.md 4c C40).
            if (!(Tt > 0.0))
                throw std::runtime_error("GibbsReactor (adiabatic): the outer"
                    " Newton on T stepped to " + std::to_string(Tt) + " K, at"
                    " or below absolute zero -- the declared duty Q has no"
                    " adiabatic outlet this feed can reach.  Check the sign"
                    " and size of `Q` (kJ per kmol of feed; positive = heat"
                    " INTO the reactor) or the seed `operation.T`.");
            auto e = method->solve(prob, Tt, {});
            if (!e.converged)
            {
                penalisedT.push_back(Tt);
                throw InfeasibleTrial("GibbsReactor: the inner equilibrium"
                    " did not converge at T = " + std::to_string(Tt) + " K");
            }
            return enthalpy(e, Tt) - H_in - Q_J_s;
        };

        solver::NROptions nro;
        nro.tolerance = 1.0e-2; nro.maxIter = 30;
        nro.lower = 250.0; nro.upper = 5000.0;
        nro.bracket = false; nro.monotoneIncreasing = true; nro.maxStep = 200.0;
        nro.onIter = [this](const solver::NRTrace& tr){ recordResidual(std::abs(tr.f)); };

        //  SAFEGUARDED 1-D SOLVE (solver::newton1DSafeguarded): newton1D's
        //  iteration while every trial answers, so no feasible case moves;
        //  an infeasible trial is backtracked toward the last accepted T and
        //  never differenced as a value.
        auto safeguardedNewtonT = [&](scalar Tstart) -> solver::NRResult
        {
            try { return solver::newton1DSafeguarded(fT, Tstart, 0.5, nro); }
            catch (const std::runtime_error& e)
            {
                if (std::string(e.what()).rfind("newton1DSafeguarded", 0) != 0)
                    throw;
                throw std::runtime_error(std::string("GibbsReactor (adiabatic):"
                    " the inner equilibrium does not converge on the energy"
                    " balance's trial temperatures (") + e.what()
                    + "); move `operation.T`.");
            }
        };
        auto outerNewton = [&](scalar Tstart) {
            if (verbosity >= 2)
                std::cout << "GibbsReactor (adiabatic): outer Newton on T from "
                          << Tstart << " K\n";
            return safeguardedNewtonT(Tstart);
        };
        //  The augmented dict carries the unit's name as the DICTIONARY'S OWN
        //  name and strips the `name` entry (DistillationColumn.cpp records
        //  the same finding), so a `name` lookup would say "(unnamed)".
        const std::string unitLocus = "gibbsReactor '"
            + (dict->name().empty()
                   ? dict->lookupWordOrDefault("name", "(unnamed)")
                   : dict->name()) + "'";

        //  ---- THE DIRECTION IS READ FROM THE ANSWER, NEVER FROM THE SEED --
        //
        //  2026-10-03 (DEV.md 5, 2026-10-01).  Until this day the direction
        //  was read at the SEED `operation.T`: the thermicity of feed ->
        //  equilibrium AT THE SEED.  A downstream bed whose feed already
        //  carries product, seeded hotter than the temperature at which that
        //  feed is itself at equilibrium, read the transformation as
        //  DECOMPOSITION (endothermic), took T - |dT|, and ended MORE
        //  converted than its own equilibrium outlet -- measured on an
        //  ammonia bed at 150 bar: seeded 60 K hotter than the cold seed the
        //  SAME case took the other sign and published 0.5 % more NH3 than
        //  the dT = 0 outlet.  A solver aid whose sign a seed can move is a
        //  seed that decides the answer, which the 2026-05-30 rule forbids.
        //  So: solve the bed ONCE with no approach -- its own equilibrium
        //  outlet T0, which no seed can move -- read the thermicity of
        //  feed -> THAT state, announce it with T0, then re-solve from T0
        //  with the signed approach.  One outer Newton more, counted and
        //  published (`approachProbeOuterIterations`).
        scalar Tseed = T_guess;
        if (dTmagnitude > 0.0)
        {
            prob.dTapproach = 0.0;
            const auto r0 = outerNewton(T_guess);
            AdiabaticProbe probe;
            probe.T_seed          = T_guess;
            probe.outerIterations = r0.iterations;
            probe.converged       = r0.converged;
            if (!r0.converged)   // the dT = 0 probe is announced like any outer solve
                announceOuterNotConverged(unitLocus + " (dT = 0 probe for the"
                    " approach direction)", r0.x, r0.residual, r0.iterations);
            announceApproach(approachDirection(*method, prob, r0.x, dTmagnitude,
                                               &probe));
            probeOuterIter = r0.iterations;
            Tseed = r0.x;
        }
        auto rT = outerNewton(Tseed);
        outerIter = rT.iterations;
        T_final = rT.x;
        eq = method->solve(prob, T_final, {}, logSink);
        if (!rT.converged)   // ANNOUNCED, not a bare cerr line (DEV.md §5 A3)
            announceOuterNotConverged(unitLocus, rT.x, rT.residual, rT.iterations);
        if (!penalisedT.empty())
        {
            scalar tLo = penalisedT.front(), tHi = penalisedT.front();
            for (scalar t : penalisedT)
            { tLo = std::min(tLo, t); tHi = std::max(tHi, t); }
            std::ostringstream m;
            m << "adiabatic outer Newton on T: the inner equilibrium did NOT"
                 " converge at " << penalisedT.size() << " trial temperature"
              << (penalisedT.size() == 1 ? "" : "s") << " (T in [" << tLo
              << ", " << tHi << "] K); each was REFUSED as an infeasible"
                 " trial (no penalty value is differenced) and the step was"
                 " backtracked toward the last accepted temperature";
            AdvisoryLog::instance().add("solver", "warning", unitLocus,
                m.str() + ".");
            std::cout << "  [solver] " << unitLocus << ": " << m.str()
                      << " (announced).\n";
        }
        if (verbosity >= 2 && (rT.seedClamped || rT.stepsLimited > 0))
            std::cout << "  [solver] " << unitLocus << ": outer Newton on T"
                      << (rT.seedClamped
                            ? " -- the seed was moved into [250, 5000] K" : "")
                      << (rT.stepsLimited > 0
                            ? " -- " + std::to_string(rT.stepsLimited)
                              + " step(s) capped at the 200 K step limit"
                            : std::string())
                      << " (solver aids, announced).\n";
    }
    else
    {
        if (verbosity >= 2)
            std::cout << "GibbsReactor (" << modelName << ") at T = " << T_guess
                      << " K, P = " << (P * 1.0e-5) << " bar; " << N
                      << " species over " << M << " elements\n";
        eq = method->solve(prob, T_final, makeHook(true), logSink);
        if (!eq.converged)   // WHY, when a Newton route says (GibbsMethod.cpp)
            std::cerr << "GibbsReactor: did NOT converge (final |F| = " << eq.residual
                      << ")" << (eq.notConvergedCause.empty() ? "" : ": " + eq.notConvergedCause) << "\n";
    }

    // -- Outputs -----------------------------------------------------------
    const scalar Ng = eq.Ntotal_gas;
    const scalar Nl = eq.Ntotal_liq;
    produced_.clear();
    ProcessStream gasOut;
    gasOut.name = "out";
    //  A TRACE THE CASE DID NOT LIST PASSES THROUGH UNCHANGED (see the
    //  kUnlistedTrace guard above): its moles go from the feed to the gas
    //  outlet, taking no part in the minimisation, so the mass and element
    //  balances close with it.
    sVector nTrace(thermo.n(), 0.0);
    scalar Ntrace = 0.0;
    for (std::size_t k = 0; k < z.size(); ++k)
    {
        bool listed = false;
        for (std::size_t i = 0; i < N; ++i) if (compIdx[i] == k) listed = true;
        if (!listed && z[k] > 0.0) { nTrace[k] = z[k] * F_mol_s; Ntrace += nTrace[k]; }
    }
    gasOut.F = (Ng + Ntrace) / 1000.0;
    gasOut.T = T_final; gasOut.P = P; gasOut.vf = 1.0;
    gasOut.z.assign(thermo.n(), 0.0);
    for (std::size_t i = 0; i < N; ++i)
        gasOut.z[compIdx[i]] = (Ng + Ntrace > 0.0) ? eq.nGas[i] / (Ng + Ntrace) : 0.0;
    for (std::size_t k = 0; k < thermo.n(); ++k)
        if (nTrace[k] > 0.0) gasOut.z[k] += nTrace[k] / (Ng + Ntrace);
    //  A PURE SOLID LEAVES IN THE SAME OUTLET, AS ITS SOLID PHASE (C14).
    //  `F`/`z` stay the fluid; `s[]` carries the deposit [kmol/s], which the
    //  energy report prices on the solid rung and the mass and element
    //  balances count -- the crystalliser's magma convention.  A separate
    //  outlet port would bind positionally and move with whether a
    //  condensate formed; a coke deposit does not leave by its own pipe.
    scalar Ns = 0.0;
    for (std::size_t i = 0; i < eq.nSolid.size() && i < N; ++i)
        if (eq.nSolid[i] > 0.0)
        {
            if (gasOut.s.empty()) gasOut.s.assign(thermo.n(), 0.0);
            gasOut.s[compIdx[i]] += eq.nSolid[i] / 1000.0;
            Ns += eq.nSolid[i];
        }
    produced_.push_back(gasOut);

    //  THE PHASE SET IS ANNOUNCED, EITHER WAY.  A declared pure solid is
    //  tested on the solid-free equilibrium (ln a_s > 0 there means it
    //  deposits) and the verdict, with the activity that decided it, is
    //  printed and logged -- a coke-free reformer says WHY it is coke-free.
    for (const auto& v : eq.solids)
    {
        const std::string m = pureSolidPhase::verdict(specNames[v.i],
            v.lnActivityWithout, v.present, eq.nSolid[v.i], v.lnActivity,
            "the Gibbs minimum", std::to_string(v.bisections)
                + " fluid solves in the bisection on n_s");
        std::cout << "  [gibbs] " << m << "\n";
        AdvisoryLog::instance().add("model", "info",
            "gibbsReactor " + (dict->name().empty()
                                   ? dict->lookupWordOrDefault("name", "(unnamed)")
                                   : dict->name()),
            m);
    }

    if (eq.twoPhase && Nl > 0.0)
    {
        //  A CONDENSATE NEEDS A PIPE (C131 reactors review, 2026-10-25).  The
        //  liquid leaves as a SECOND produced stream, bound positionally to
        //  the second declared outlet.  The flowsheet refuses a unit that
        //  produces FEWER streams than it declares, and binds only as many as
        //  it declares -- so a case declaring ONE outlet lost the whole liquid
        //  at exit 0 (measured: MTBE synthesis at 343 K, 20 bar under
        //  `directMin`, 99.6 % of the material condensed and the plant mass
        //  balance closed at 0.254 %).  Refuse, naming the liquid formed.
        if (dict->found("outputs") && dict->lookupWordList("outputs").size() < 2)
        {
            std::ostringstream m;
            m << "GibbsReactor: a LIQUID formed at the equilibrium ("
              << std::setprecision(6) << (Nl / 1000.0) * 3600.0
              << " kmol/h, " << (100.0 * Nl / (Ng + Nl)) << " % of the outlet)"
                 " and this unit declares ONE outlet, so the condensate has no"
                 " stream to leave by -- it would be dropped and matter destroyed."
                 "  Declare `outputs ( <gas> <condensate> );` (the second name"
                 " receives the liquid), or operate where no liquid forms.";
            throw std::runtime_error(m.str());
        }
        ProcessStream liqOut;
        liqOut.name = "condensate";
        liqOut.F = Nl / 1000.0;
        liqOut.T = T_final; liqOut.P = P; liqOut.vf = 0.0;
        liqOut.z.assign(thermo.n(), 0.0);
        for (std::size_t i = 0; i < N; ++i)
            liqOut.z[compIdx[i]] = eq.nLiq[i] / Nl;
        produced_.push_back(liqOut);
    }

    // -- KPIs --------------------------------------------------------------
    const scalar RT_final = constant::R * T_final;
    kpis_.clear();
    kpis_["T"]            = T_final;
    kpis_["P"]            = P;
    kpis_["F_in_kmol_h"]  = F_in_kmols * 3600.0;
    kpis_["F_out_kmol_h"] = gasOut.F * 3600.0;
    kpis_["N_in_mol_s"]   = N0;
    kpis_["N_out_mol_s"]  = Ng + Nl + Ns;
    kpis_["converged"]    = eq.converged ? 1.0 : 0.0;
    kpis_["iterations"]   = static_cast<scalar>(eq.iterations);
    if (mode == "adiabatic") kpis_["outerIterations"] = static_cast<scalar>(outerIter);
    //  The dT = 0 probe that decided the approach direction: its cost, so a
    //  reader can see what the rule bought (published only when it ran).
    if (probeOuterIter >= 0)
        kpis_["approachProbeOuterIterations"] = static_cast<scalar>(probeOuterIter);

    // -- Reactor duty on the ELEMENTS datum (heat that crosses the boundary) --
    // In ISOTHERMAL (fixed-T) mode the reactor must exchange heat with the
    // surroundings to hold T against the reaction enthalpy: the chemical energy
    // released / absorbed by combustion (etc.) crosses the system boundary as a
    // REAL duty.  On the ONE datum (elements, 25 C) that duty is simply the
    // stream-enthalpy change H_out - H_in (the formation reference carries
    // dH_rxn), computed EXACTLY as the energy-balance report does -- so the
    // per-unit and the global plant-boundary ledgers agree.  Sign: + = heat
    // ADDED to the process, - = heat REMOVED.  Without this KPI the combustion
    // chemical energy silently leaks out of globalEnergyBoundary.csv (the 70 %
    // hole on combined01_brayton_rankine next to the 0.55 % headline closure).
    //
    // Adiabatic mode by definition exchanges no heat to hold T (its T floats to
    // absorb the reaction enthalpy; any externally imposed `Q` is already the
    // user's spec), so it emits no boundary duty here.
    if (mode == "isothermal")
    {   //  BOTH ENDS AS THE REPORT PRICES THEM (C112 point 6): the feed in the
        //  state it carries, each outlet unpinned through flashState::priceState.
        const scalar T_in = feedDict->lookupScalar("T", Dims::temperature);
        const scalar P_in = feedDict->found("P") ? feedDict->lookupScalar("P", Dims::pressure) : P;
        const scalar H_in_kW = feedEnthalpy_W(feedDict, T_in, P_in, prob) / 1000.0;
        scalar H_out_kW = 0.0;
        for (const auto& s : produced_)   //  this unit pins nothing it publishes
            H_out_kW += pricedOrAsPublished(s.T, s.P, s.z, s.F, false, s.vf, thermo, "gibbsReactor '"
                + dict->lookupWordOrDefault("name", "(unnamed)") + "' outlet '" + s.name + "'");
        //  The deposit on the SOLID rung -- the report's own leg for `s[]`.
        H_out_kW += pureSolidEnthalpy_W(prob, eq, T_final) / 1000.0;
        kpis_["Q_kW"] = H_out_kW - H_in_kW;   // F[kmol/s]*h[kJ/kmol] = kW
    }

    // lambda_* only when the method actually produced element potentials --
    // an empty pi is an absent claim, never a row of zeros (2026-08-22:
    // directMin published M fabricated zeros here and a golden pinned them).
    if (eq.pi.size() == M)
        for (std::size_t j = 0; j < M; ++j)
            kpis_["lambda_" + elems[j]] = eq.pi[j] * RT_final;
    if (prob.dTapproach != 0.0)
        kpis_["temperatureApproach_K"] = prob.dTapproach;
    for (const auto& kv : method->extraKpis()) kpis_[kv.first] = kv.second;   //- interiorPoint's own (empty otherwise)
    for (std::size_t i = 0; i < N; ++i)
        kpis_["y_" + specNames[i]] = (Ng > 0.0) ? eq.nGas[i] / Ng : 0.0;
    //  A declared pure solid publishes its amount and its ACTIVITY at the
    //  answer (1 when present, < 1 when absent): the carbon activity is the
    //  number a reformer's coking margin is read from.
    for (const auto& v : eq.solids)
        pureSolidPhase::publishKpis(kpis_, specNames[v.i], eq.nSolid[v.i],
                                    std::exp(v.lnActivity));
    if (!eq.solids.empty())
        pureSolidPhase::publishSolidFlow(kpis_, Ns / 1000.0);
    if (eq.twoPhase && Nl > 0.0)
    {
        kpis_["twoPhase"]            = 1.0;
        kpis_["N_liq_mol_s"]         = Nl;
        kpis_["F_condensate_kmol_h"] = (Nl / 1000.0) * 3600.0;
        kpis_["liquidFraction"]      = Nl / (Ng + Nl);
        for (std::size_t i = 0; i < N; ++i)
            if (eq.nLiq[i] > 0.0) kpis_["x_" + specNames[i]] = eq.nLiq[i] / Nl;
    }

    // -- Report ------------------------------------------------------------
    std::cout << "\n=======================  Gibbs reactor  =========================\n"
              << "  Method:       " << modelName
              << (Ns > 0.0 ? (eq.twoPhase ? "   (gas + liquid + pure solid)"
                                          : "   (gas + pure solid)")
                           : (eq.twoPhase ? "   (gas + liquid)" : "   (single gas phase)"))
              << "\n"
              << "  Mode:         " << mode
              << "    P = " << std::fixed << std::setprecision(3) << (P * 1.0e-5) << " bar\n"
              << "  T:            " << std::setprecision(2) << T_final << " K"
              << (mode == "adiabatic" ? "   (adiabatic flame T)" : "   (isothermal)") << "\n"
              << "  Conv.:        " << (eq.converged ? "yes" : "NO")
              << "   in " << eq.iterations
              << (eq.stopReason.empty() ? " Newton-ND iters\n"
                                        : " simplex iters\n");
    if (mode == "adiabatic")
        std::cout << "  Outer conv.:  in " << outerIter << " Newton-1D iters on T\n";
    if (eq.stopReason.empty())
        std::cout << "  Final |F|:    " << std::scientific
                  << std::setprecision(3) << eq.residual << "\n\n";
    else   // a derivative-free route has no |F|; print the claim it earned
        std::cout << "  Stop:         " << eq.stopReason << "\n\n";
    const bool solidCol = !eq.solids.empty();
    std::cout << "  Species         n_in [mol/s]    n_gas [mol/s]   n_liq [mol/s]"
              << (solidCol ? "   n_sol [mol/s]" : "") << "\n"
              << "  ----------------------------------------------------------------"
              << (solidCol ? "----------------" : "") << "\n";
    for (std::size_t i = 0; i < N; ++i)
    {
        std::cout << "  " << std::left << std::setw(14) << specNames[i]
                  << std::right << std::scientific << std::setprecision(4)
                  << "  " << std::setw(13) << nIn[i]
                  << "  " << std::setw(13) << eq.nGas[i]
                  << "  " << std::setw(13) << (eq.nLiq.empty() ? 0.0 : eq.nLiq[i]);
        if (solidCol)
            std::cout << "  " << std::setw(13)
                      << (i < eq.nSolid.size() ? eq.nSolid[i] : 0.0);
        std::cout << "\n";
    }
    std::cout << "  " << std::left << std::setw(14) << "Total"
              << std::right << std::scientific << std::setprecision(4)
              << "  " << std::setw(13) << N0
              << "  " << std::setw(13) << Ng
              << "  " << std::setw(13) << Nl;
    if (solidCol) std::cout << "  " << std::setw(13) << Ns;
    std::cout << "\n";
    if (eq.twoPhase)
        std::cout << "  Liquid fraction: " << std::fixed << std::setprecision(4)
                  << (Nl / (Ng + Nl)) << "  (condensate stream emitted)\n";
    //  THE METHOD'S OWN ACCOUNT OF ITS FINAL SOLVE (interiorPoint: the bridge pi = -lambda, the
    //  polish, and at verbosity 3 the iteration table).  Empty for every other method.
    {
        const std::string rep = method->report(verbosity >= 3);
        if (!rep.empty()) std::cout << rep;
    }
    std::cout << "==================================================================\n\n";

    if (!ipLogPath.empty())
    {
        const long n = writeGibbsLogCsv(ipLogPath, logRecords);
        if (n < 0)
            std::cerr << "GibbsReactor: `interiorPoint { log " << ipLogPath
                      << "; }` could not be opened for writing; no log written.\n";
        else
            std::cout << "  [gibbs] interiorPoint log: " << n << " records of the "
                      << (mode == "adiabatic" ? "final solve at the converged T" : "isothermal solve")
                      << " written to " << ipLogPath << "\n";
    }

    //  The declared log, written whether or not the solve converged: a
    //  Newton that stopped is exactly the one whose iterates are worth
    //  reading.  A file that cannot be opened is SAID, never fatal.
    if (!newtonLogPath.empty())
    {
        const long n = writeGibbsLogCsv(newtonLogPath, logRecords);
        if (n < 0)
            std::cerr << "GibbsReactor: `newtonLog " << newtonLogPath
                      << "` could not be opened for writing; no log written.\n";
        else
            std::cout << "  [gibbs] newtonLog: " << n << " records of the "
                      << (mode == "adiabatic" ? "final solve at the converged T"
                                              : "isothermal solve")
                      << " written to " << newtonLogPath << "\n";
    }

    //  A GAS ANSWER THAT LEAVES A CONDENSABLE SUPERSATURATED IS NOT THE
    //  EQUILIBRIUM (2026-10-25, DEV.md 4c C150 R07).  The element-potential
    //  method condenses ONE pure liquid; with two condensables supersaturated
    //  it used to hand back the gas-only answer, converged and unannounced,
    //  and after condensing one it never re-tested the others -- a problem
    //  different from the one posed, published at exit 0.  The method now
    //  MARKS such an answer (GibbsEquilibrium::supersaturatedNotCondensed)
    //  and the reactor refuses it here, on the FINAL solve only (an adiabatic
    //  outer Newton's trial temperatures may pass through such a state on the
    //  way to an answer that has none).  The table above and the log are
    //  already written, so the refused state can still be read.
    if (!eq.supersaturatedNotCondensed.empty())
        throw std::runtime_error("GibbsReactor (" + modelName + "): at T = "
            + std::to_string(T_final) + " K the answer leaves "
            + eq.supersaturatedNotCondensed + " -- supersaturated in the gas"
              " (y_i P > Psat_i, or for a mixed liquid sum_i y_i P/(gamma_i"
              " Psat_i) > 1), so it is not the equilibrium, and no answer"
              " is published.  "
            + (modelName == "reactiveFlash"
                 ? std::string("`reactiveFlash` condenses the condensables"
                     " supersaturated in the GAS-ONLY answer and nothing"
                     " else, so a species that saturates only once the others"
                     " have condensed (or a liquid its Newton could not"
                     " close) is outside it.")
                 : "The `" + modelName + "` method condenses ONE pure liquid"
                     " and cannot carry a liquid of several condensables --"
                     " by design: it is the route the element-potential lesson"
                     " walks, so a mixed liquid is refused by name rather"
                     " than widened into it (C173).")
            + "  Use `model directMin;` (a multi-component liquid by direct"
              " minimisation of G), or declare only the condensable the"
              " exercise is about.");

    return eq.converged ? 0 : 1;
}

//  THE ADIABATIC OUTER NEWTON THAT DID NOT CONVERGE (DEV.md §5 A3, the item
//  it named "a bare cerr line with no AdvisoryLog entry").  What the reactor
//  then publishes is the equilibrium at the LAST TRIAL temperature, where the
//  energy balance H_out - H_in - Q is the residual printed here -- not the
//  adiabatic answer the mode promises.  The run is not refused (it never
//  was, and whether it should be is named in DEV.md, not decided here); it
//  is SAID, at its site and in the end-of-run caveat block, with the number
//  that tells the reader how far from adiabatic the published state is.
void GibbsReactor::announceOuterNotConverged(const std::string& unitLocus,
                                             scalar             T_last,
                                             scalar             residual_W,
                                             int                iterations)
{
    std::ostringstream m;
    m << "adiabatic outer Newton on T did NOT converge in " << iterations
      << " iterations: the reactor publishes the equilibrium at the LAST"
         " TRIAL T = " << std::fixed << std::setprecision(2) << T_last
      << " K, where the energy balance H_out - H_in - Q is still "
      << std::scientific << std::setprecision(4) << residual_W * 1.0e-3
      << " kW -- that state is NOT the adiabatic answer";
    if (AdvisoryLog::instance().add("solver", "warning", unitLocus, m.str() + "."))
        std::cerr << "  [solver] " << unitLocus << ": " << m.str()
                  << " (announced).\n";
}

//  ---- THE FEED, IN THE STATE IT CARRIES (2026-10-20, DEV.md 4c C112 point 6)
//
//  Both duty sites used to price the inlet as `H_stream_formation(T_in, P,
//  1.0, z)` -- a VAPOUR, whatever the stream was.  The energy report resolves
//  an unpinned authored stream at its own (T, P, z) and prices the
//  equilibrium phases, so the two parted by exactly the latent heat of the
//  feed's liquid: gibbs07's 1 CO : 3 steam at 350 K and 1 bar is at vf =
//  0.4315 there, the reactor charged its 0.5685 kmol/h of liquid water as
//  vapour, and the row read dH = +2.2519 kW against a published Q =
//  -4.4392 kW -- +6.6911 kW unattributed, 150.728 % of the plant's exchanged
//  energy, pinned in check_energy_closure.KNOWN_OPEN with its two siblings
//  (gibbs08 reactiveFlash, gibbs09 directMin).  The family CLAUDE.md 6 names:
//  THE STATE A UNIT COMPUTES WITH IS NOT THE STATE ITS STREAMS CARRY.  The
//  reading of the inlet is the one `conversionReactor` takes (a feed dict
//  with no `vf` is a vapour, as this unit always assumed); the pricing is
//  the report's own call.
scalar GibbsReactor::feedEnthalpy_W(const DictPtr&      feedDict,
                                    scalar              T_in,
                                    scalar              P_in,
                                    const GibbsProblem& prob)
{
    const ThermoPackage& thermo = *prob.thermo;
    scalar Nin = 0.0;
    for (auto v : prob.nIn) Nin += v;
    if (!(Nin > 0.0)) return 0.0;
    sVector zIn(thermo.n(), 0.0);
    for (std::size_t i = 0; i < prob.N(); ++i)
        zIn[prob.compIdx[i]] = prob.nIn[i] / Nin;
    const std::string locus = "gibbsReactor inlet";
    const bool   pinned = feedDict->lookupScalarOrDefault("phasePinned", 0.0) > 0.5;
    const scalar vf_in  = !feedDict->found("vf") ? 1.0
        : flashState::resolvedInletVaporFraction(feedDict, T_in, P_in, zIn,
                                                 thermo, locus);
    //  Nin in mol/s, so F x (J/mol) is W.
    return pricedOrAsPublished(T_in, P_in, zIn, Nin, pinned, vf_in, thermo, locus);
}

scalar GibbsReactor::pricedOrAsPublished(scalar               T,
                                         scalar               P,
                                         const sVector&       z,
                                         scalar               F,
                                         bool                 pinned,
                                         scalar               vf,
                                         const ThermoPackage& thermo,
                                         const std::string&   locus)
{
    try
    {
        return flashState::priceState(T, P, z, F, pinned, vf, thermo, locus, nullptr);
    }
    catch (const std::exception& ex)
    {
        rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
        //  The report's own reading of this state cannot be priced either
        //  (EnergyBalanceReport.cpp catches the same throw and files the
        //  stream as a GAP, its energy balance UNAVAILABLE), so there is no
        //  report number to agree with.  Price the state the unit carries,
        //  and say so -- the 2026-05-30 rule: an aid is announced, never
        //  disguised.
        const std::string why = ex.what();
        const std::string msg = locus + ": the energy report's resolution of"
            " this state cannot be priced (" + why + "), so the report's"
            " energy balance is UNAVAILABLE for it; the duty prices the state"
            " the unit publishes instead (vf = " + std::to_string(vf) + ").";
        if (AdvisoryLog::instance().addAnnouncedOnce(
                "gibbsReactor.pricedAsPublished|" + locus + "|" + why,
                "model", "warning", locus, msg))
            std::cerr << "  [gibbs] " << msg << "\n";
        return F * thermo.H_stream_formation(T, P, vf, z);
    }
}

} // namespace Choupo
