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

#include "Mixer.H"
#include "unitOperations/analytic/ChainJacobian.H"
#include "thermo/PropertyDomainError.H"
#include "streams/PsdOnGrid.H"
#include "unitOperations/flash/StreamEquilibrium.H"
#include "unitOperations/flash/SpecifiedFlash.H"
#include "unitOperations/reactor/ReactorOutlet.H"
#include "solver/NewtonRaphson.H"

#include <cmath>
#include <iomanip>
#include <memory>
#include <sstream>
#include <iostream>
#include <limits>
#include <stdexcept>

namespace Choupo {

// Phase-aware adiabatic mixer (credo / FLOWTRAN AFLSH, combine half).
// Combines N inlet streams into ONE outlet:
//
//   * P_out = min(P_inlet) --- high-P streams let down into the lowest-P
//     header (the physical outcome of an unguarded junction); the surplus
//     mechanical energy dissipates.  To RECOVER it, put an explicit
//     turbine / pressure-exchanger upstream (a visible step, never hidden).
//   * F_out = Σ F_k,  z_out = Σ F_k z_k / F_out,  solids summed through.
//   * Energy: ADIABATIC by default -- T_out is a RESULT, the temperature at
//     which the outlet, RESOLVED at its own equilibrium (T, P_out, z_out),
//     carries the inlets' enthalpy, every stream priced as the energy report
//     prices it (2026-10-24; the block after the inlet loop says why).  No
//     heat is added (heat has a source -> a visible heater, never inside
//     the mixer) -- unless the author DECLARES `operation { T ...; }`, and
//     then the duty that temperature implies is published (C74).
//
// The ADIABATIC mixer publishes the vapour fraction its outlet resolves to,
// a split included; it does NOT SEPARATE the phases -- one combined outlet,
// a flash drum's job downstream ("mixers mix, flashes separate").  The
// DECLARED-T mixer still labels its outlet with the flow-weighted DOMINANT
// phase and never resolves it (the only form of which "a mixer does not
// flash" stays true), and so does the datum-less legacy path below.
//
// Enthalpy datum: formation-reference H_stream when every component carries
// standardThermochemistry (the only datum that sums a gas and a liquid stream
// consistently); else the sensible Hliquid datum (legacy liquid-only cases).
// For a non-reacting mix the datum cancels in H_out - H_in.
int Mixer::solve(const DictPtr& dict,
                 const ThermoPackage& thermo,
                 int verbosity)
{
    auto inputs = dict->lookupDictList("inputStreams");
    if (inputs.empty())
        throw std::runtime_error("Mixer: no input streams");

    const std::size_t n = thermo.n();
    const scalar Tref = 298.15;

    bool useFormation = true;
    for (std::size_t i = 0; i < n; ++i)
        if (!thermo.pricedOnFormationSurface(i)) { useFormation = false; break; }

    //  THE DECLARED OUTLET TEMPERATURE, read BEFORE the inlet loop.  It used
    //  to be read after it, which cost nothing until an inlet arrived that
    //  the package cannot PRICE: the loop summed inlet enthalpies
    //  unconditionally, and `Hin_total` feeds exactly one thing -- `h_req`,
    //  the target of the ADIABATIC Newton.  An isothermal mixer never reads
    //  it, so a case that DECLARES its outlet temperature was being refused
    //  over an arithmetic the run does not perform (found 2026-09-16 on an
    //  electrodialysis recycle loop whose ionic components carry no liquid
    //  heat capacity -- a refusal that is right for the adiabatic balance and
    //  meaningless here).  The isothermal mixer DOES price its streams since
    //  2026-10-17 (DEV.md 4c C74), for the duty its declared T implies -- and
    //  a term it cannot price makes that duty UNAVAILABLE, said, never a
    //  refusal of the run (see the duty block below the phase decision).
    bool   isothermal = false;
    scalar T_spec     = 0.0;
    if (dict->found("operation"))
    {
        auto operDict0 = dict->subDict("operation");
        if (operDict0->found("T"))
        { isothermal = true; T_spec = operDict0->lookupScalar("T"); }
    }

    scalar  F_out     = 0.0;
    sVector Fz(n, 0.0);
    sVector s_out(n, 0.0);
    scalar  Hin_total = 0.0;            // Σ F_k · h_k   [(kmol/s)(J/mol)]
    scalar  vfw       = 0.0;            // Σ F_k · vf_k  (flow-weighted vf)
    //  How many inlets arrive on each side -- not for the arithmetic (that is
    //  vfw's job) but so the unit can say whether the dominant label was a
    //  choice at all.  See the announcement below the phase decision.
    std::size_t nVapIn = 0, nLiqIn = 0;
    int     nLiquidInlets = 0;          // fluid-bearing vf < 0.5 count (the emulsion line)
    scalar  P_out     = std::numeric_limits<scalar>::infinity();
    scalar  T_first   = 0.0;
    scalar  FT        = 0.0;            // Σ F_k · T_k  (a SEED for the T-solve)
    bool    haveFirst = false;

    //  Each inlet's state AS THE ENERGY REPORT WILL PRICE IT, kept for the
    //  duty a declared outlet T implies (C74, below) and, since 2026-10-24,
    //  for the enthalpy the ADIABATIC outlet must carry.  `vf` is the RESOLVED
    //  reading (`resolvedInletVaporFraction`), not the dominant-phase vote
    //  the one-phase balance may override it with.
    struct InletState
    {
        std::string name;
        scalar      F = 0.0, T = 0.0, P = 0.0, vf = 0.0;
        bool        pinned = false;
        sVector     z, s;
    };
    std::vector<InletState> inletStates;
    //  Every inlet's crystals and temperature, kept for a merge of SOLIDS
    //  ONLY (below the inlet loop, DEV.md 4c C97); read by nothing else.
    struct SolidInlet { std::string name; scalar T = 0.0, P = 0.0; sVector s; };
    std::vector<SolidInlet> solidInlets;
    //  Each inlet's CARRIED QUANTITIES (streams/Carried.H): the size
    //  distribution weighed by the solid mass that carries it (C361), and
    //  whatever else the stream carries.  The mixer knows no kind; the kinds'
    //  own laws blend them below.
    std::vector<std::pair<std::string, std::vector<CarriedQuantity>>> carriedInlets;

    auto hInlet = [&](scalar T, scalar P, scalar vf, const sVector& z) -> scalar
    {
        return useFormation ? thermo.H_stream_formation(T, P, vf, z)
                            : thermo.Hliquid(T, z, Tref);
    };

    if (verbosity >= 3) std::cout << "Mixer inputs:\n";
    for (const auto& sd : inputs)
    {
        const scalar F  = sd->lookupScalar("F");
        const scalar T  = sd->lookupScalar("T");
        const scalar P  = sd->lookupScalar("P");

        auto cd = sd->subDict("composition");
        sVector z(n, 0.0);
        scalar zsum = 0.0;
        for (const auto& key : cd->keys())
        {
            std::size_t i = thermo.indexOf(key);
            z[i] = cd->lookupScalar(key);
            zsum += z[i];
        }
        if (zsum > 0.0) for (auto& v : z) v /= zsum;
        //  The inlet's phase prices its enthalpy and votes for the outlet's
        //  dominant phase.  An UNPINNED authored inlet means its own
        //  equilibrium (R-E2), single phase included: the carried default 0
        //  read an all-vapour feed as a liquid (DEV.md C33/C34).  A produced
        //  inlet keeps its producer's answer.
        //
        //  A TWO-PHASE authored inlet into a DECLARED-T mixer is the
        //  exception, TAKEN ON A STATED DEFAULT (2026-10-04, C34) and
        //  announced: that mixer labels its outlet with ONE dominant phase
        //  and never splits, so a resolved fraction would flip the vote.
        //  (Its duty prices every inlet at its resolved state regardless --
        //  `inletStates` below keeps `vfResolved`.)  The ADIABATIC mixer has
        //  no vote since 2026-10-24: its outlet is RESOLVED at its own
        //  equilibrium (the block after the inlet loop), so an inlet is read
        //  as what it means and nothing is announced.  Measured on cavett01,
        //  whose 322 K, 18.6 bar feed is two-phase: under the old dominant-
        //  phase balance the vote went to vapour and the adiabatic Newton
        //  found no outlet temperature in [150, 2500] K -- which is why the
        //  default was taken.
        const std::string inName = sd->lookupWordOrDefault("streamName", "?");
        const scalar vfCarried = sd->lookupScalarOrDefault("vf", 0.0);
        scalar vf = flashState::resolvedInletVaporFraction(
            sd, T, P, z, thermo, "mixer inlet '" + inName + "'");
        const scalar vfResolved = vf;
        if (isothermal && vf > 1.0e-9 && vf < 1.0 - 1.0e-9 && vf != vfCarried)
        {
            const std::string msg =
                "inlet '" + inName + "' resolves TWO-PHASE at its own (T, P, z)"
                " (V/F = " + std::to_string(vf) + "), but this mixer DECLARES"
                " its outlet temperature and labels its outlet with one"
                " dominant phase, never splitting: for that vote it is read as"
                " the state it carries (vf = " + std::to_string(vfCarried) + ")."
                "  Put a flash after the mixer to make the split explicit"
                " (DEV.md C33)";
            AdvisoryLog::instance().add("mixer", "info", "mixer inlet '"
                                        + inName + "'", msg);
            if (verbosity >= 2) std::cout << "  [mixer] " << msg << "\n";
            vf = vfCarried;
        }

        sVector s_in(n, 0.0);
        if (sd->found("solids"))
        {
            auto sol = sd->subDict("solids");
            if (sol->found("solidMolarFlows"))
            {
                auto sf = sol->subDict("solidMolarFlows");
                for (const auto& key : sf->keys())
                {
                    const std::size_t i = thermo.indexOf(key);
                    s_in[i]  += sf->lookupScalar(key);
                    s_out[i] += sf->lookupScalar(key);
                }
            }
        }
        //  The inlet's carried quantities; the size distribution is weighed
        //  by its solid MASS (C361).
        {
            scalar m = 0.0;
            for (std::size_t i = 0; i < n; ++i)
                if (s_in[i] > 0.0) m += s_in[i] * thermo.comp(i).MW();
            auto cq = carriedOfInlet(*sd, m);
            if (!cq.empty()) carriedInlets.emplace_back(inName, std::move(cq));
        }
        solidInlets.push_back({ inName, T, P, s_in });
        {
            InletState st;
            st.name   = inName;
            st.F = F; st.T = T; st.P = P; st.vf = vfResolved;
            st.pinned = sd->lookupScalarOrDefault("phasePinned", 0.0) > 0.5;
            st.z = z; st.s = s_in;
            inletStates.push_back(std::move(st));
        }

        if (verbosity >= 3)
        {
            std::cout << "  F = " << std::setw(8) << (F * 3600.0) << " kmol/h"
                      << "   T = " << std::setw(7) << T << " K"
                      << "   P = " << (P * 1.0e-5) << " bar"
                      << "   vf = " << std::setprecision(3) << vf << "    (";
            for (std::size_t i = 0; i < n; ++i)
                std::cout << thermo.comp(i).name() << "=" << z[i]
                          << (i+1<n?", ":")");
            std::cout << "\n";
        }

        F_out += F;
        for (std::size_t i = 0; i < n; ++i) Fz[i] += F * z[i];
        if (P < P_out) P_out = P;
        if (!isothermal) Hin_total += F * hInlet(T, P, vf, z);
        vfw       += F * vf;
        //  An inlet with NO fluid (a powder: F = 0, its vf a default) is
        //  neither a vapour nor a liquid inlet -- counting it as a liquid
        //  made two powders print "2 liquid inlets merged ... emulsion".
        if (F > 0.0)
        {
            (vf >= 0.5 ? nVapIn : nLiqIn)++;
            if (vf < 0.5) ++nLiquidInlets;
        }
        FT        += F * T;
        if (!haveFirst) { T_first = T; haveFirst = true; }
    }

    //  THE BLEND OF EVERY CARRIED QUANTITY (DEV.md 4c C361, C427).  Each
    //  kind owns its law of mixing: the size distribution's (exact on the
    //  case's grid, re-binned and announced otherwise, refused on two grids)
    //  is in SizeDistributionKind::mix, moved there from this file unchanged;
    //  a mass flow and a moment of a chain-length distribution simply add.
    std::vector<CarriedQuantity> carriedMix;
    {
        CarriedMixContext ctx;
        ctx.unitDict  = dict.get();
        ctx.verbosity = verbosity;
        ctx.advise = [&](const std::string& inlet, const std::string& msg)
        {
            AdvisoryLog::instance().add("mixer", "info",
                "mixer inlet '" + inlet + "' re-binned", msg);
            if (verbosity >= 1) std::cout << "  [psd-grid] " << msg << "\n";
        };
        carriedMix = mixCarried(carriedInlets, ctx);
    }
    auto publishPsdBlend = [&](const std::vector<CarriedQuantity>& qs)
    { publishCarriedKpis(kpis_, qs); };

    //  THE UNSOLVED DECOMPOSITION, said at its site (DEV.md item 9, the
    //  lithium plant's emulsion; announcement authorised 2026-08-24, the
    //  stream-grammar half stays with the C3 uniform-phases review).  A
    //  mixer merges and never solves a phase split, so two liquid inlets
    //  leave as ONE apparent liquid whether they are miscible or not --
    //  and the outlet FILE cannot say which.  This line says so where the
    //  merge happens.  LOG-ONLY, deliberately: it is true of every
    //  liquid+liquid merge (no immiscibility is claimed or checked --
    //  that would be a phase model this unit does not have), so riding
    //  the durable caveat surface would put a conditional sentence in
    //  every converged result; the file-level answer is C3's.
    if (verbosity >= 2 && nLiquidInlets >= 2)
        std::cout << "  [mixer] " << nLiquidInlets << " liquid inlets merged"
                     " as ONE apparent liquid -- no phase split is solved"
                     " here; if these liquids are immiscible the outlet is"
                     " an unresolved emulsion until a downstream unit"
                     " (settler / flash) owns the split\n";

    //  ---- A MERGE OF SOLIDS ONLY (2026-10-18, DEV.md 4c C97) -------------
    //
    //  Powders are blended: every inlet carries its material in `s[]` and no
    //  fluid at all.  Until then this unit refused such a merge ("total inlet
    //  flow is zero") although its material balance is exact -- the solids
    //  are summed -- and the only thing missing was a temperature.  It is now
    //  solved on the SOLID rung, the leg the energy report prices crystals
    //  on (`flashState::priceSolids`):
    //      SUM_k H_solid(s_k, T_k) = H_solid(s_out, T_out)        (adiabatic)
    //  or, with `operation { T ...; }`, T_out is declared and the duty
    //  Q = H_solid(s_out, T_out) - SUM_k H_solid(s_k, T_k) is published as
    //  `Q_kW`, exactly as the fluid branch's declared-T duty is.  A merge
    //  that carries any fluid never reaches this block, so every case that
    //  ran before is untouched.
    scalar s_total = 0.0;
    for (auto v : s_out) s_total += v;
    if (F_out <= 0.0 && s_total > 0.0)
    {
        scalar H_in = 0.0;                                         // kW
        for (const auto& si : solidInlets)
            H_in += flashState::priceSolids(si.s, si.T, thermo);
        scalar T_sol = isothermal ? T_spec : T_first;
        if (!isothermal)
        {
            //  H_solid(s_out, T) rises with T (a positive heat capacity), so
            //  the root is bracketed by the coldest and the hottest inlet.
            scalar lo = 1.0e300, hi = -1.0e300;
            for (const auto& si : solidInlets)
            {
                scalar m = 0.0; for (auto v : si.s) m += v;
                if (m > 0.0) { lo = std::min(lo, si.T); hi = std::max(hi, si.T); }
            }
            auto g = [&](scalar T) { return flashState::priceSolids(s_out, T, thermo) - H_in; };
            if (hi - lo < 1.0e-12) T_sol = lo;
            else
            {
                scalar a = lo, b = hi, ga = g(a);
                for (int k = 0; k < 200 && (b - a) > 1.0e-10; ++k)
                {
                    const scalar m = 0.5 * (a + b), gm = g(m);
                    if ((gm > 0.0) == (ga > 0.0)) { a = m; ga = gm; } else b = m;
                }
                T_sol = 0.5 * (a + b);
            }
        }
        const scalar Q_sol = flashState::priceSolids(s_out, T_sol, thermo) - H_in;   // kW
        if (verbosity >= 2)
        {
            std::cout << "\n=========================  Mixer Result  =========================\n"
                      << "  Inlets:        " << inputs.size() << "  (SOLIDS ONLY -- no fluid phase)\n"
                      << "  Solids out:    " << std::fixed << std::setprecision(6)
                      << (s_total * 3600.0) << "  kmol/h\n"
                      << "  T_out:         " << std::fixed << std::setprecision(2) << T_sol
                      << "  K  <- " << (isothermal
                          ? "declared (the duty below brings the powder there)"
                          : "result (adiabatic, on the SOLID rung: SUM H_solid(in) = H_solid(out))")
                      << "\n";
            if (isothermal)
                std::cout << "  Duty Q:        " << std::fixed << std::setprecision(6) << Q_sol
                          << "  kW  = H_solid(outlet) - SUM H_solid(inlets)\n";
            std::cout << "==================================================================\n\n";
        }
        produced_.clear();
        ProcessStream out;
        out.name = "mixed";
        out.F    = 0.0;
        out.T    = T_sol;
        out.P    = std::isfinite(P_out) ? P_out : 101325.0;
        out.z    = sVector(n, 0.0);
        out.vf   = 0.0;
        out.s    = s_out;
        applyCarried(out, carriedMix);
        produced_.push_back(out);
        kpis_.clear();
        kpis_["F_out"] = 0.0;
        kpis_["T_out"] = T_sol;
        kpis_["P_out"] = out.P;
        kpis_["vf"]    = 0.0;
        kpis_["n_in"]  = static_cast<scalar>(inputs.size());
        if (isothermal) kpis_["Q_kW"] = Q_sol;
        publishPsdBlend(carriedMix);
        return 0;
    }
    //  ---- NOTHING ARRIVES (C1012 E7) -------------------------------------
    //
    //  Every inlet at zero flow: the outlet is an EMPTY stream (F = 0, no
    //  composition), which is an answer and not a failure -- the product a
    //  plant does not make at one end of a design search.  Until then the
    //  unit refused, so an optimiser could not visit the point.  T and P are
    //  labels, nothing carries them: the declared T or the first inlet's, and
    //  the lowest inlet pressure.  A composition asked of the stream is
    //  refused by name (ResponseExtractor.cpp).  An inlet with a NEGATIVE
    //  flow is still refused.
    if (F_out <= 0.0)
    {
        for (const auto& st : inletStates)
            if (st.F != 0.0)
                throw std::runtime_error("Mixer: inlet '" + st.name + "' has F = "
                    + std::to_string(st.F * 3600.0) + " kmol/h and the inlets sum to "
                    + std::to_string(F_out * 3600.0) + " kmol/h: no stream state exists");
        ProcessStream out;
        out.name = "mixed";
        out.F    = 0.0;
        out.T    = isothermal ? T_spec : T_first;
        out.P    = std::isfinite(P_out) ? P_out : 101325.0;
        out.z    = sVector(n, 0.0);
        out.vf   = 0.0;
        out.s    = s_out;
        const std::string msg = "every inlet is at zero flow: the outlet is an EMPTY"
            " stream (F = 0, no composition); its T and P are labels";
        AdvisoryLog::instance().add("mixer", "info", "empty merge", msg);
        if (verbosity >= 1) std::cout << "  [mixer] " << msg << "\n";
        kpis_.clear();
        kpis_["F_out"] = 0.0;
        kpis_["T_out"] = out.T;
        kpis_["P_out"] = out.P;
        kpis_["vf"]    = 0.0;
        kpis_["n_in"]  = static_cast<scalar>(inputs.size());
        if (isothermal) kpis_["Q_kW"] = 0.0;
        produced_.clear();
        produced_.push_back(out);
        return 0;
    }

    sVector z_out(n);
    for (std::size_t i = 0; i < n; ++i) z_out[i] = Fz[i] / F_out;

    const scalar h_req = Hin_total / F_out;                // J/mol target
    const scalar vf_in = vfw / F_out;                      // dominant phase

    // Energy basis: the dominant phase (flow-weighted vf) --- smooth, monotonic.
    const bool   gasDominant = useFormation && (vf_in >= 0.5);
    const scalar vfFix       = gasDominant ? 1.0 : 0.0;

    // ISOTHERMAL OPTION (operation.T given): the student DECLARES the mix
    // temperature and the mixer skips the adiabatic energy balance.  Honest
    // and explicit --- the mixer ANNOUNCES it, and since C74 PUBLISHES the
    // duty that temperature implies (`Q_kW`, the block below the phase
    // decision): the heat has a source, as the header asks.  Use it when (a) a furnace /
    // heater downstream fixes T anyway (e.g. the HDA reactor feed lumps its
    // furnace into operation.T 900), or (b) the adiabatic single-phase balance
    // is ill-posed: in a genuine gas+liquid mix the liquid species carry a
    // large formation+latent gap on the dominant (gas) basis, which can push
    // the 1-D Newton in T off its [150, 2500] K bracket (no root -> "failed to
    // converge").  Mixing is exact regardless; only the energy datum for T is
    // the question, and here the author owns it.
    //  (`isothermal` / `T_spec` are read above the inlet loop -- see there.)
    scalar T_out     = T_first;
    bool   converged = true;
    scalar vf_out    = vfFix;
    bool   outletPinned   = false;    // a pure fluid's quality, see below
    bool   resolvedOutlet = false;    // the adiabatic outlet on the report's surface
    bool   ownEquilibrium = false;    // a declared-T outlet that left the inlets' one phase
    std::string regime = gasDominant ? "vapour" : "liquid";
    const std::string unitName = dict->name().empty() ? type() : dict->name();

    //  ---- THE ADIABATIC OUTLET, ON THE SURFACE THE REPORT PRICES ------------
    //  (2026-10-24: the delegated decision of 2026-10-21, DEV.md 4c (b)).
    //
    //  Until this date the adiabatic balance below was solved on ONE dominant
    //  phase: every inlet priced with `H_stream_formation` at the vapour
    //  fraction it carries (a QUALITY BLEND at the overall z for a two-phase
    //  one), the outlet on the flow-weighted dominant rung (vf = 0 or 1), and
    //  that label published.  The energy report prices the same streams
    //  through `flashState::priceState`: an unpinned stream at its OWN
    //  equilibrium, a two-phase one on its equilibrium phases.  Whenever the
    //  inlets were not of one phase, or the mixed stream is two-phase, the two
    //  disagreed -- by the latent heat of whatever the label hid -- and the
    //  plant's first law carried it: 49.97 MW on benchmark A's variant with
    //  adiabatic mixers (the Cavett sample as the reference simulator ships
    //  it, DEV.md 4c 2026-10-21).  CLAUDE.md 6's family, THE STATE A UNIT COMPUTES WITH IS NOT
    //  THE STATE ITS STREAMS CARRY, in its enumerated member "the ADIABATIC
    //  `mixer`".
    //
    //  THE RULE (what C77 did for the cstr and the pfr): the outlet is the
    //  state of EQUAL ENTHALPY, resolved at its own (T, P_out, z_out) and
    //  priced by the rule the report applies.  H_in is SUM priceState(inlet)
    //  + priceSolids(crystals) on each inlet's state as it means it (the
    //  reading `inletStates` keeps); T_out is the temperature at which the
    //  outlet, published at its own equilibrium, carries exactly H_in
    //  (`reactorOutlet::temperatureOfEnthalpy`, the one inversion, with the
    //  crystals priced beside the fluid); and the vapour fraction published
    //  is that equilibrium's.  So the report's remainder for an adiabatic
    //  mixer is zero by construction, and "a mixer does not flash" stays true
    //  of the DECLARED-T mixer only.  A PURE fluid whose enthalpy falls inside
    //  its saturation jump (steam into condensate) is published at its
    //  saturation temperature with its QUALITY pinned, the pure-component
    //  exception of CLAUDE.md 3.
    //
    //  The datum-less legacy path (`Hliquid`, a case whose components carry
    //  no formation data) keeps the dominant-phase balance: the report is
    //  UNAVAILABLE for those streams, so there is no second surface to agree
    //  with.  So does a mixer whose inlet the package cannot price (said).
    bool legacyAdiabatic = isothermal || !useFormation;
    if (!isothermal && useFormation)
    {
        std::vector<std::string> notes;
        scalar      H_in = 0.0;                                    // kW
        std::string gap;
        try
        {
            for (const auto& st : inletStates)
                H_in += flashState::priceState(st.T, st.P, st.z, st.F,
                            st.pinned, st.vf, thermo,
                            "mixer '" + unitName + "' inlet '" + st.name + "'",
                            &notes)
                      + flashState::priceSolids(st.s, st.T, thermo);
        }
        catch (const std::exception& ex)
        {
            rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
            gap = ex.what();
        }
        if (gap.empty() && !std::isfinite(H_in))
            gap = "the priced inlet enthalpies are not finite";
        if (!gap.empty())
        {
            legacyAdiabatic = true;
            const std::string msg =
                "mixer '" + unitName + "': an inlet cannot be priced on the"
                " surface the energy report uses (" + gap + "), so the"
                " adiabatic balance falls back to the dominant-phase rung and"
                " its outlet label is a choice, not a resolution";
            if (AdvisoryLog::instance().addAnnouncedOnce(
                    "mixerAdiabaticLegacy:" + unitName, "model", "warning",
                    "mixer '" + unitName + "'", msg))
                std::cerr << "[mixer] " << msg << "\n";
        }
        else
        {
            scalar s_sum = 0.0;
            for (auto v : s_out) s_sum += v;
            const scalar h_target = H_in / F_out;   // kW / (kmol/s) = J/mol
            const scalar T_seed   = FT / F_out;
            if (s_sum <= 0.0)
            {
                //  THE OUTLET STATE IS `flashState::specifiedFlash`'s (D9,
                //  2026-11-28; docs/design/a-general-flash-specification.md
                //  sections 5-6): the state at (P_out, SUM H(inlets)) by the one
                //  (P, H) home.  The unit's inversion in T had no root where a
                //  PURE fluid is mixed into its saturation plateau (36 kmol/h
                //  water 300 K + 36 kmol/h steam 450 K, IF97, 1 bar: it asked
                //  IF97 for 175 K and failed); the home answers it in closed
                //  form (T = Tsat, quality by the lever rule) and every other
                //  state by its bracketed search.
                FlashOptions iopts;
                iopts.tolerance   = 1.0e-9;
                iopts.maxIter     = 60;
                iopts.verbosity   = (verbosity >= 4) ? 3 : 0;
                iopts.accelerator = OuterAccelerator::Wegstein;
                flashState::FlashSpecification spec;
                spec.pair   = flashState::SpecPair::PH;
                spec.P      = P_out;
                spec.target = h_target;
                spec.seed   = T_seed;
                spec.flash  = iopts;
                spec.controls = flashState::FlashSpecification::defaultControls(
                                    flashState::SpecPair::PH);
                //  ABSOLUTE, in J/mol (the verdict reads the raw residual where
                //  the normaliser is degenerate): the balance is closed to
                //  1e-6 J/mol, as the report's remainder is zero by construction.
                spec.controls.tolerance = 1.0e-6;
                spec.controlsDeclared   = true;
                try
                {
                    const flashState::SpecifiedState st =
                        flashState::specifiedFlash(thermo, z_out, spec, verbosity, false);
                    T_out  = st.T;
                    vf_out = st.phases.V_over_F;
                    if (st.onSaturationPlateau)
                    {
                        //  A pure fluid on its saturation curve: (T, P) do not
                        //  fix the quality, so the enthalpy does and the stream
                        //  DECLARES it (pinned), as a pure two-phase inlet does.
                        vf_out       = st.vaporFraction;
                        outletPinned = true;
                    }
                    resolvedOutlet = true;
                    for (const auto& note : st.notes)
                        notes.push_back(note);
                }
                catch (const std::exception& e)
                {
                    rethrowHardRefusal();
                    //  One bad iterate (a recycle's tear) must not end the run:
                    //  say it with the remedy, publish the seed state and
                    //  report NOT converged.
                    converged = false;
                    std::cout << "Mixer '" << unitName << "': the ADIABATIC energy"
                                 " balance found no outlet state.\n"
                                 "  The material mix is EXACT and is not in"
                                 " question -- only the temperature is.\n  "
                              << e.what() << "\n"
                                 "  A RECYCLE seed far from its answer is the usual"
                                 " cause: give the tear a better seed in 0/, or tear a"
                                 " different stream.  If a downstream unit fixes the"
                                 " temperature anyway, declare the mixer ISOTHERMAL --"
                                 " `operation { T <K>; }`.\n";
                    T_out  = T_seed;
                    vf_out = vfFix;
                }
            }
            else
            {
                //  DOCUMENTED EXCEPTION: crystals riding the stream are priced
                //  beside the fluid at T_out, which the (P, H) home does not
                //  carry; this inversion stays for them (registered debt).
                const auto inv = reactorOutlet::temperatureOfEnthalpy(
                    h_target, P_out, z_out, T_seed, vfFix, vfFix, thermo,
                    s_sum > 0.0 ? &s_out : nullptr, F_out);
                T_out  = inv.T;
                vf_out = inv.vf;
                resolvedOutlet = true;

                std::size_t nPresent = 0;
                for (auto v : z_out) if (v > 1.0e-12) ++nPresent;
                if (inv.unmatched_J_per_mol != 0.0 && nPresent == 1)
                {
                    //  A pure fluid on its saturation curve: (T, P) do not fix the
                    //  quality, so the enthalpy fixes it and the stream DECLARES
                    //  it (pinned), exactly as a pure two-phase inlet does.
                    const scalar hS = s_sum > 0.0
                        ? flashState::priceSolids(s_out, T_out, thermo) / F_out : 0.0;
                    const scalar hL = thermo.H_stream_formation(T_out, P_out, 0.0, z_out);
                    const scalar hV = thermo.H_stream_formation(T_out, P_out, 1.0, z_out);
                    const scalar q  = (hV != hL) ? (h_target - hS - hL) / (hV - hL) : -1.0;
                    if (q > 0.0 && q < 1.0)
                    {
                        vf_out       = q;
                        outletPinned = true;
                    }
                    else
                        reactorOutlet::announceUnmatchedEnthalpy("mixer", unitName,
                            "adiabatic", T_out, inv.unmatched_J_per_mol * F_out);
                }
                else if (inv.unmatched_J_per_mol != 0.0)
                {
                    //  No temperature in [10, 6000] K carries the enthalpy: the
                    //  mixer has no outlet.  The same diagnosis the old balance
                    //  gave, on the surface it now uses.
                    std::ostringstream m;
                    m << "Mixer '" << unitName << "': the ADIABATIC energy balance"
                         " found no outlet temperature.\n"
                         "  The material mix is EXACT and is not in question -- only"
                         " the temperature is.\n"
                         "  The outlet, resolved at its own equilibrium and priced as"
                         " the energy report prices it, cannot carry the inlets'"
                         " enthalpy anywhere in [10, 6000] K (closest T = "
                      << T_out << " K, short by " << inv.unmatched_J_per_mol
                      << " J/mol).\n"
                         "  A RECYCLE seed far from its answer is the usual cause:"
                         " give the tear a better seed in 0/, or tear a different"
                         " stream.  If a downstream unit fixes the temperature"
                         " anyway, declare the mixer ISOTHERMAL -- `operation { T"
                         " <K>; }` -- and it publishes the duty that implies.";
                    throw std::runtime_error(m.str());
                }
            }

            regime = outletPinned
                ? "two-phase (a pure fluid on its saturation curve: its quality is pinned)"
                : (vf_out <= 1.0e-9       ? "liquid (resolved at its own equilibrium)"
                 : vf_out >= 1.0 - 1.0e-9 ? "vapour (resolved at its own equilibrium)"
                                          : "two-phase (resolved at its own equilibrium)");
            for (const auto& note : notes)
                if (verbosity >= 3) std::cout << "    [state] " << note << "\n";
        }
    }

    if (isothermal)
    {
        T_out = T_spec;
    }
    else if (legacyAdiabatic)
    {
        // Energy balance on the dominant phase --- smooth, monotonic, robust.
        auto f  = [&](scalar T) {
            const scalar h = useFormation ? thermo.H_stream_formation(T, P_out, vfFix, z_out)
                                          : thermo.Hliquid(T, z_out, Tref);
            return h - h_req;
        };
        auto df = [&](scalar T) { const scalar d = 0.5; return (f(T+d) - f(T-d)) / (2.0*d); };

        solver::NROptions nro;
        nro.tolerance          = 1.0;
        nro.maxIter            = 40;
        nro.lower              = 150.0;
        nro.upper              = gasDominant ? 2500.0 : 700.0;
        nro.bracket            = true;
        nro.monotoneIncreasing = true;
        nro.maxStep            = 50.0;
        auto r = solver::newton1D(f, df, T_first, nro);
        T_out     = r.x;
        converged = r.converged;

        //  ---- THE DIAGNOSIS EXISTED AND ONLY THE COMMENT HAD IT ----------
        //
        //  The paragraph above this block states precisely why an adiabatic
        //  mix fails and what the author should do about it -- and it said so
        //  to a reader of the SOURCE.  A student saw `Flowsheet: unit 'mix'
        //  failed to converge`, with no residual, no bracket, no iterate and
        //  no remedy, on what is the single commonest failure in a first
        //  flowsheet: a recycle whose seed is not yet near its answer.  That
        //  is a field the engine cannot see, one level up -- the engine KNEW
        //  and told nobody.
        //
        //  It throws here rather than returning 1, because the flowsheet
        //  turns any non-zero return into a generic sentence and the detail
        //  would be discarded at exactly the moment it is needed.
        //
        //  MIXING IS EXACT REGARDLESS, and saying so is not consolation: it
        //  tells the reader the material balance is not in question and stops
        //  them looking for an error in their flowsheet's topology.
        if (!converged)
        {
            std::ostringstream m;
            m << "Mixer: the ADIABATIC energy balance found no outlet"
                 " temperature.\n"
                 "  The material mix is EXACT and is not in question -- only"
                 " the temperature is.\n"
                 "  Newton on H(T) = H_inlets searched ["
              << nro.lower << ", " << nro.upper << "] K (the "
              << (gasDominant ? "vapour" : "liquid")
              << "-dominant bracket), reached T = " << r.x
              << " K after " << r.iterations << " iteration(s), and the"
                 " enthalpy still misses by " << f(r.x) << " J/s.\n"
                 "  THIS IS USUALLY NOT A TOLERANCE.  Two causes, and both"
                 " are about the DATUM, not the solver:\n"
                 "    * the inlets are at very different states and the"
                 " adiabatic mix is genuinely ill-posed\n"
                 "      on one phase basis -- a liquid species mixed into a"
                 " dominant gas carries a large\n"
                 "      formation+latent gap, and the balance has no root"
                 " inside any physical bracket;\n"
                 "    * a RECYCLE seed that is still far from its answer, so"
                 " the mix is being asked about\n"
                 "      a state the converged flowsheet never visits.\n"
                 "  REMEDY: if a downstream unit fixes the temperature anyway"
                 " (a furnace, a reactor with\n"
                 "  its own operation.T), declare the mixer ISOTHERMAL --"
                 " `operation { T <K>; }` -- and the\n"
                 "  author owns that datum explicitly instead of the solver"
                 " inventing one.  Otherwise give\n"
                 "  the tear a better seed in 0/, or tear a different stream.";
            throw std::runtime_error(m.str());
        }
    }


    //  ---- A DECLARED T THAT CROSSES THE INLETS' OWN PHASE (C1067) ----
    //
    //  The label below is the inlets' phase, and it is exact when they agree
    //  AND the outlet stays on their side.  A declared T need not: two cold
    //  liquids merged at `T 385 K;`, 11 K above their dew point, left as a
    //  LIQUID (vf 0) with the duty of a liquid -- 762 kW where bringing that
    //  stream to a vapour takes 2546 -- at exit 0 and without a word.  So
    //  where every inlet is of ONE phase, the outlet is asked its own
    //  equilibrium at (T, P, z), as the adiabatic form's is, and publishes
    //  it.  Inlets of UNLIKE phases keep the dominant label, which the
    //  sentence further down explains and the energy report judges.
    if (isothermal && (nVapIn == 0 || nLiqIn == 0) && F_out > 0.0)
    {
        std::string deferred;
        const auto fs = flashState::equilibriumAt(T_out, P_out, z_out, false, vf_out,
            thermo, "mixer '" + unitName + "' outlet", "model", &deferred);
        if (fs)
        {
            const scalar vfEq = flashState::vapourFractionOf(*fs);
            if (std::abs(vfEq - vf_out) > 1.0e-6)
            {
                std::ostringstream m;
                m << std::setprecision(5) << "every inlet is " << regime
                  << ", but at the declared T = " << T_out << " K and P = "
                  << P_out / 1.0e5 << " bar this mixture is "
                  << (vfEq >= 1.0 ? "all vapour"
                      : vfEq <= 0.0 ? "all liquid"
                      : "part vapour (vf = " + flashState::fmtG(vfEq, 5) + ")")
                  << ": the outlet is published, and its duty priced, in that state";
                if (AdvisoryLog::instance().addAnnouncedOnce(
                        "mixerDeclaredTCrossesPhase:" + unitName, "model", "info",
                        "mixer '" + unitName + "'", m.str()) && verbosity >= 1)
                    std::cout << "  [mixer] " << m.str() << ".\n";
                vf_out = vfEq;
                regime = vfEq >= 1.0 ? "vapour (its own equilibrium at the declared T)"
                       : vfEq <= 0.0 ? "liquid (its own equilibrium at the declared T)"
                                     : "two-phase (its own equilibrium at the declared T)";
                ownEquilibrium = true;
            }
        }
    }

    //  ---- THE DUTY A DECLARED OUTLET TEMPERATURE IMPLIES (DEV.md 4c C74) ----
    //
    //  A declared `operation { T ...; }` is legitimate -- it is a mixer and a
    //  heater (or cooler) drawn as one box -- but the heat that takes the
    //  merged stream to T_spec has to come from somewhere.  Until 2026-10-17
    //  this unit published NO duty for it, so the heat came from nowhere: the
    //  energy report priced the outlet at T_spec, found no energy item to
    //  reconcile it against, and the plant boundary carried it as a residual.
    //  Measured on aceticAcid02_plant, whose M1 merges a 300 K liquid, a
    //  300 K gas and a 330 K recycle at a declared 320 K: +82.77 kW
    //  unattributed at M1, and the plant's first law open at -79.98 kW --
    //  the family CLAUDE.md 6 names, a unit computing with a state (T_spec)
    //  whose energy nobody paid for.
    //
    //  The duty is  Q = H(outlet) - SUM H(inlets),  every term through
    //  `flashState::priceState` (+ `priceSolids` for the crystals), the call
    //  the energy report's own rule is: each inlet on the state it carries
    //  (an unpinned authored inlet at its own resolved vapour fraction, the
    //  reading the flowsheet's surface pass publishes; a produced one at its
    //  producer's answer), the outlet unpinned at the label this unit
    //  publishes.  So the report's remainder for this unit is zero by
    //  construction, and `Q_kW` reaches the plant boundary and the utility
    //  allocation exactly as a heater's does (`reporting::energyItemKpis`,
    //  `reporting::unitHeatDuties`, served at `T_out`).
    //
    //  When a term has NO enthalpy route (a present species with no datum on
    //  the elements surface -- an electrodialysis loop's ions), the duty is
    //  UNAVAILABLE: no `Q_kW` is published and that is SAID, never a partial
    //  sum, and the run is NOT refused -- the material mix is exact and the
    //  report is UNAVAILABLE for the same streams anyway.  An adiabatic mixer
    //  publishes no duty, because it has none.
    bool   haveDuty = false;
    scalar Q_kW     = 0.0;
    std::vector<std::string> dutyNotes;
    std::string              dutyGap;
    if (isothermal)
    {
        try
        {
            scalar H_in = 0.0;                                     // kW
            for (const auto& st : inletStates)
                H_in += flashState::priceState(st.T, st.P, st.z, st.F,
                            st.pinned, st.vf, thermo,
                            "mixer '" + unitName + "' inlet '" + st.name + "'",
                            &dutyNotes)
                      + flashState::priceSolids(st.s, st.T, thermo);
            //  The outlet as this unit publishes it: unpinned (it pins
            //  nothing), carrying the dominant label.
            const scalar H_out =
                  flashState::priceState(T_out, P_out, z_out, F_out,
                      false, vf_out, thermo,
                      "mixer '" + unitName + "' outlet", &dutyNotes)
                + flashState::priceSolids(s_out, T_out, thermo);
            Q_kW     = H_out - H_in;       // F[kmol/s] x h[kJ/kmol] = kW
            haveDuty = std::isfinite(Q_kW);
            if (!haveDuty) dutyGap = "the priced enthalpies are not finite";
        }
        catch (const std::exception& ex)
        {
            rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
            haveDuty = false;
            dutyGap  = ex.what();
        }
        if (!haveDuty)
        {
            const std::string msg =
                "mixer '" + unitName + "' declares its outlet temperature ("
                + std::to_string(T_out) + " K) but the duty that temperature"
                " implies is UNAVAILABLE: a stream it merges has no enthalpy"
                " route on the elements datum (" + dutyGap + ").  No `Q_kW` is"
                " published -- the material mix is exact, the energy balance"
                " of this unit is not computed.  Curate the missing datum to"
                " have the duty priced (DEV.md 4c C74)";
            if (AdvisoryLog::instance().addAnnouncedOnce(
                    "mixerDutyUnavailable:" + unitName, "model", "warning",
                    "mixer '" + unitName + "'", msg))
                std::cerr << "[mixer] " << msg << "\n";
        }
    }

    //  ---- "DOMINANT" IS A LABEL, AND THE READER CANNOT ACT ON THE WORD ----
    //
    //  A DECLARED-T mixer MIXES; it does not FLASH (the adiabatic one
    //  resolves its outlet since 2026-10-24 and needs no such sentence).  Its
    //  outlet carries the flow-weighted dominant phase as a single label, which is exact when
    //  the inlets agree and is a CHOICE when they do not.  Printing the word
    //  "dominant" told the reader a decision had been made without telling
    //  them one had been available.
    //
    //  It matters because the consequence surfaces far away and in someone
    //  else's voice: mixing a vapour reactor feed with a liquid recycle
    //  labelled the outlet LIQUID at 900 K, and the energy report -- 200
    //  lines later, per unit, several times over -- proved with a
    //  Rachford-Rice residual that no fluid can hold that label.  The report
    //  is right and its detection stays the ONE home for the check; what was
    //  missing is the unit saying what it DID, where it did it.
    //
    //  A statement about the action, never a second detection.
    if (verbosity >= 2)
    {
        if (!resolvedOutlet && nVapIn > 0 && nLiqIn > 0)
            std::cout << "\n  [mixer] the inlets are of UNLIKE phases ("
                      << nVapIn << " vapour, " << nLiqIn << " liquid) and this"
                         " unit mixes without flashing, so\n"
                         "          the outlet carries the flow-weighted"
                         " dominant label (" << regime << ").  If the mixed"
                         " state is really\n"
                         "          two-phase, that label is a CHOICE and not"
                         " a result: put a `flash` or a\n"
                         "          `phaseChanger` after this unit and let it"
                         " resolve the split.  The energy report\n"
                         "          checks the label against Rachford-Rice and"
                         " will say so if it is impossible.\n";
    }

    if (verbosity >= 2)
    {
        std::cout << "\n=========================  Mixer Result  =========================\n"
                  << "  Inlets:        " << inputs.size() << "\n"
                  << (converged ? "" : "  Converged:     NO (no outlet state; T_out is the seed)\n")
                  << "  Total F_out:   " << std::fixed << std::setprecision(4)
                  << (F_out * 3600.0) << "  kmol/h\n"
                  << "  P_out:         " << std::fixed << std::setprecision(3)
                  << (P_out * 1.0e-5) << "  bar  (= min of inlet pressures)\n"
                  << "  T_out:         " << std::fixed << std::setprecision(2)
                  << T_out << "  K  (" << (T_out - 273.15) << " °C)   <- "
                  << (resolvedOutlet ? "result (adiabatic: the outlet, resolved at its own"
                                       " equilibrium and priced as the energy report prices it,"
                                       " carries SUM H(inlets))"
                      : !isothermal ? "result (adiabatic energy balance on the dominant phase)"
                      : haveDuty    ? "declared (isothermal; the duty below brings it there)"
                                    : "declared (isothermal; duty UNAVAILABLE -- see above)")
                  << "\n";
        if (isothermal && haveDuty)
        {
            std::cout << "  Duty Q:        " << std::fixed << std::setprecision(4)
                      << Q_kW << "  kW" << (Q_kW < 0.0 ? "  (removed)" : "  (added)")
                      << "  = H(outlet) - SUM H(inlets), priced on the package's"
                         " own surface\n"
                         "                 -- the SAME rule the energy report"
                         " prices these streams with\n";
            for (const auto& note : dutyNotes)
                std::cout << "    [state] " << note << "\n";
        }
        std::cout
                  << "  Phase:         " << regime
                  << (resolvedOutlet || ownEquilibrium ? "  (vf = " : "  (dominant; vf = ")
                  << std::fixed << std::setprecision(6) << vf_out << ")\n"
                  << "  Datum:         " << (useFormation ? "formation (H_stream)"
                                                          : "sensible (Hliquid)") << "\n"
                  << "  Composition:\n";
        for (std::size_t i = 0; i < n; ++i)
            std::cout << "    " << thermo.comp(i).name() << "  = "
                      << std::fixed << std::setprecision(6) << z_out[i] << "\n";
        std::cout << "==================================================================\n\n";
    }

    //  THE VIEW THE RECYCLE LOOP READS (C587 S-C1), IN CLOSED FORM.  The
    //  mixer's equations differentiated, never the mixer re-solved:
    //    F_out,i = SUM_k F_k,i                 d F_out,i / d F_k,i = 1
    //    P_out   = min_k P_k                   d P_out / d P_k* = 1 (the first
    //                                          inlet at the minimum), else 0
    //    T_out   = T_spec (declared)           no dependence
    //    H_out(F_out, T_out, P_out) = SUM_k H_k(F_k, T_k, P_k)   (adiabatic)
    //      d T_out = (d SUM H_k - dH_out/dF_out dF_out - dH_out/dP_out dP_out)
    //                / (dH_out/dT_out)          (implicit function)
    //  with every H priced by `priceState`, the surface the balance closes
    //  on; its slopes are central differences of the PRICE (no (P, H)
    //  flash).  A mixer outside that regime (crystals riding it, the legacy
    //  dominant-phase rung, a pinned saturated outlet, no outlet state) says
    //  why and the loop differences it alone.
    chainView_.reset();
    if (analytic::chainRecording())
    {
        std::vector<std::string> outs;
        if (dict->found("outputs")) outs = dict->lookupWordList("outputs");
        scalar sSum = 0.0;
        for (auto v : s_out) sSum += v;
        std::string why;
        if (outs.size() != 1)                    why = "the mixer does not have one outlet";
        else if (sSum > 0.0)                     why = "crystals ride the mixed stream";
        else if (!isothermal && legacyAdiabatic) why = "the adiabatic balance is on the legacy dominant-phase rung";
        else if (!converged)                     why = "the adiabatic balance found no outlet state";
        else if (outletPinned)                   why = "the outlet is a pure fluid pinned on its saturation curve";
        for (const auto& st : inletStates)
            if (st.name.empty() || st.name == "?") why = "an inlet carries no stream name";
        if (!why.empty()) chainView_ = analytic::unavailableChainView(why);
        else
        {
            const std::size_t m = n + 2, K = inletStates.size();
            auto v = std::make_shared<analytic::ChainView>();
            v->available = true; v->nComp = n;
            v->outStreams = outs;
            for (const auto& st : inletStates) v->inStreams.push_back(st.name);
            v->L.assign(m, sVector(K * m, 0.0));
            //  P_out = min_k P_k.  At a TIE (inlets at one pressure, the usual
            //  case of a loop closed through a valve) min has no derivative;
            //  its two one-sided slopes average to 1 / (number tied) for each
            //  tied inlet, which is what a central difference of the loop
            //  sees.  That average is taken, said here, not hidden.
            std::vector<std::size_t> tied;
            for (std::size_t k = 0; k < K; ++k)
                if (std::abs(inletStates[k].P - P_out) <= 1.0e-12 * std::max(std::abs(P_out), 1.0))
                    tied.push_back(k);
            std::vector<scalar> wP(K, 0.0);
            for (auto k : tied) wP[k] = 1.0 / static_cast<scalar>(tied.size());
            for (std::size_t k = 0; k < K; ++k)
                for (std::size_t i = 0; i < n; ++i) v->L[i][k * m + i] = 1.0;
            for (std::size_t k = 0; k < K; ++k) v->L[n + 1][k * m + n + 1] = wP[k];
            v->derivative = analytic::Derivative::analytic;
            v->regime = isothermal ? "closed form, declared T" : "closed form, adiabatic";
            if (!isothermal)
            {
                v->derivative = analytic::Derivative::finiteDifference;   // the price's slopes
                //  H of a stream given by its component flows, T, P
                auto H = [&](const sVector& Fi, scalar T, scalar P, bool pinned,
                             scalar vf, const std::string& locus) {
                    scalar F = 0.0;
                    for (auto a : Fi) F += a;
                    sVector zz(n, 0.0);
                    for (std::size_t i = 0; i < n; ++i) zz[i] = (F > 0.0) ? Fi[i] / F : 0.0;
                    std::vector<std::string> scratch;
                    ++v->residualCalls;
                    return flashState::priceState(T, P, zz, F, pinned, vf, thermo,
                                                  locus, &scratch);
                };
                //  d H / d (Fi.., T, P) of one stream, central (one-sided at a
                //  zero flow)
                auto slopes = [&](const sVector& Fi, scalar T, scalar P, bool pinned,
                                  scalar vf, const std::string& locus) {
                    sVector g(m, 0.0);
                    scalar F = 0.0;
                    for (auto a : Fi) F += a;
                    for (std::size_t b = 0; b < m; ++b)
                    {
                        const scalar x0 = (b < n) ? Fi[b] : (b == n ? T : P);
                        const scalar h = 1.0e-6 * ((b < n) ? std::max(F, 1.0e-30)
                                                           : std::max(std::abs(x0), 1.0));
                        const bool one = (b < n) && (x0 - h < 0.0);
                        auto at = [&](scalar dx) {
                            sVector f = Fi; scalar t = T, p = P;
                            if (b < n) f[b] += dx; else if (b == n) t += dx; else p += dx;
                            return H(f, t, p, pinned, vf, locus);
                        };
                        g[b] = one ? (at(h) - at(0.0)) / h : (at(h) - at(-h)) / (2.0 * h);
                    }
                    return g;
                };
                sVector Fo(n);
                for (std::size_t i = 0; i < n; ++i) Fo[i] = F_out * z_out[i];
                const sVector go = slopes(Fo, T_out, P_out, false, vf_out,
                                          "mixer '" + unitName + "' outlet");
                if (!(std::abs(go[n]) > 0.0) || !std::isfinite(go[n]))
                    chainView_ = analytic::unavailableChainView(
                        "the outlet enthalpy has no slope in T (a saturation plateau)");
                else
                {
                    for (std::size_t k = 0; k < K; ++k)
                    {
                        const auto& st = inletStates[k];
                        sVector Fi(n);
                        for (std::size_t i = 0; i < n; ++i) Fi[i] = st.F * st.z[i];
                        const sVector gk = slopes(Fi, st.T, st.P, st.pinned, st.vf,
                                                  "mixer '" + unitName + "' inlet '" + st.name + "'");
                        for (std::size_t b = 0; b < m; ++b)
                        {
                            scalar dHout = 0.0;            // H_out moved at fixed T_out
                            if (b < n) dHout = go[b];
                            else if (b == n + 1) dHout = wP[k] * go[n + 1];
                            v->L[n][k * m + b] = (gk[b] - dHout) / go[n];
                        }
                    }
                }
            }
            if (!chainView_) chainView_ = v;
        }
    }

    produced_.clear();
    ProcessStream out;
    out.name = "mixed";
    out.F    = F_out;
    out.T    = T_out;
    out.P    = P_out;
    out.z    = z_out;
    out.vf   = vf_out;
    out.s    = s_out;
    applyCarried(out, carriedMix);
    out.phasePinned = outletPinned;    // a pure fluid's quality, declared
    produced_.push_back(out);

    kpis_.clear();
    kpis_["F_out"] = F_out;
    kpis_["T_out"] = T_out;
    kpis_["P_out"] = P_out;
    kpis_["vf"]    = vf_out;
    kpis_["n_in"]  = static_cast<scalar>(inputs.size());
    //  Only an ISOTHERMAL mixer has a duty, and only a priced one is
    //  published: an adiabatic mixer's row is byte-identical to before C74.
    if (isothermal && haveDuty) kpis_["Q_kW"] = Q_kW;
    publishPsdBlend(carriedMix);

    return converged ? 0 : 1;
}

//  WHAT THE UNIT ACCEPTS (DEV.md 4c C188 item 5, slice D): the unit models
//  whatever component it is handed, in any phase, as its sentence says; it
//  has no component-subset rule, so the sentence is the whole contract.
UnitAcceptance Mixer::acceptance() const
{
    UnitAcceptance a;
    a.declared = true;
    a.models.sentence =
        "every component of every inlet, summed; the outlet is the "
        "package's equilibrium at the outlet pressure, at the temperature "
        "that closes the adiabatic balance or at the declared one (then the "
        "duty it implies is published and the outlet carries the dominant "
        "phase's label)";
    a.carried.declared = true;
    a.carried.allKinds = true;
    a.carried.sentence =
        "every carried quantity of every inlet, blended by the law of its own "
        "kind (a mass flow and a chain moment add; a size distribution is "
        "blended class by class, weighted by the solid mass)";
    return a;
}

} // namespace Choupo
