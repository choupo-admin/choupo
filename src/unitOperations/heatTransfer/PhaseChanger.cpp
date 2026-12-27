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

#include "PhaseChanger.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/LiquidPropertyDoor.H"
#include "unitOperations/flash/IsothermalFlash.H"
#include "unitOperations/flash/PureSaturationPlateau.H"
#include "unitOperations/flash/StreamEquilibrium.H"
#include "unitOperations/saturation/BubblePoint.H"
#include "unitOperations/saturation/DewPoint.H"
#include "unitOperations/saturation/TwoLiquidBubblePoint.H"
#include "core/Advisory.H"
#include "unitOperations/heatTransfer/htc/PhaseChangeHTC.H"
#include "materials/MaterialRegistry.H"
#include "solver/NewtonRaphson.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <optional>
#include <limits>
#include <sstream>
#include <stdexcept>
#include "thermo/PureSaturation.H"
#include "thermo/pureFluid/PureFluidModel.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"

namespace Choupo {

namespace {

// Saturation temperature [K] of the DOMINANT component at pressure P for the
// dome-crossing solve, or NOTHING when it has no saturation dome at P.  The
// number is the package's one saturation relation (thermo/PureSaturation.H),
// the same one a valve or a (P, V/F) flash lands on: a declared pure-fluid
// method's line, the equation of state's equal-fugacity line, or the record's
// vapour-pressure curve on a gamma-phi package.
// For a genuine multicomponent mixture the dome has WIDTH in T (bubble..dew),
// so the saturated / quality targets are solved on the flash directly and this
// single Tsat is used only as a bracket centre.
//
//  A SUPERCRITICAL DOMINANT COMPONENT HAS NO Tsat (C256 (a)).  Above its
//  critical point a component has no vapour pressure; the engine CONTINUES its
//  Psat curve there, and a bisection on that continued curve returned 150 K,
//  the lower bracket, for hydrogen (Tc = 33 K).  The relation returns WHY there
//  is no value, so the unit's sentence is true.
//  THE DOMINANT COMPONENT, ORDER-FREE (C514).  The largest mole fraction;
//  components within 1e-9 (relative) of it are TIED and the tie goes to the
//  lowest species NAME, never to the list position.  It was `z[i] > z[dom]`
//  from index 0, so an equimolar benzene/toluene feed took whichever was
//  listed first: Tsat 352.8 K or 383.3 K, and the published latent/sensible
//  split moved with the list (phasechange01: Q_latent -556.4 against -541.7
//  kW, total Q equal to 1e-8).
std::size_t dominantIndex(const ThermoPackage& thermo, const sVector& z)
{
    std::size_t dom = 0;
    for (std::size_t i = 1; i < thermo.n(); ++i)
    {
        const scalar tol = 1.0e-9 * std::max(z[dom], z[i]);
        if (z[i] > z[dom] + tol
            || (std::abs(z[i] - z[dom]) <= tol
                && thermo.comp(i).name() < thermo.comp(dom).name()))
            dom = i;
    }
    return dom;
}

std::optional<scalar> saturationT(const ThermoPackage& thermo, scalar P_Pa,
                                  const sVector& z, PureSaturation* full = nullptr)
{
    const std::size_t dom = dominantIndex(thermo, z);
    if (!thermo.hasSaturationCurve(dom))
        throw std::runtime_error(
            "phaseChanger: dominant component '" + thermo.comp(dom).name()
            + "' has no vapour-pressure model -- cannot locate the saturation "
              "dome.  Add an Antoine block to its .dat or flag a pureFluids "
              "kernel.");
    const PureSaturation s = pureSaturationTemperature(thermo, dom, P_Pa);
    if (full) *full = s;
    return s.value;
}

//  WHOSE Tsat IT IS, said beside the number (C1068).  It is the boiling point of
//  the dominant component ALONE at the TOTAL pressure.  With a second component
//  in the stream (air in a steam condenser) condensation starts at the dew point
//  of the mixture, at the component's own partial pressure, and that is lower.
std::string TsatWords(const ThermoPackage& thermo, const sVector& z)
{
    std::string w = "  of " + thermo.comp(dominantIndex(thermo, z)).name()
                  + " alone at the total pressure";
    if (!flashState::soleComponent(z))
        w += ";\n                   this stream is a mixture, and its phase change runs"
             " between its own dew and bubble points";
    return w;
}

//  The sentence every caller says, once per unit, when the dominant component
//  has no usable saturation temperature at the outlet pressure -- and the
//  reason is the true one.
std::string noDomeSentence(const ThermoPackage& thermo, const sVector& z,
                           scalar P_Pa)
{
    const std::size_t dom = dominantIndex(thermo, z);
    PureSaturation s;
    saturationT(thermo, P_Pa, z, &s);
    std::ostringstream m;
    m << "the dominant component " << thermo.comp(dom).name();
    switch (s.why)
    {
      case SaturationMiss::belowBracket:
        m << " has its saturation temperature at " << (P_Pa / 1.0e5)
          << " bar below the lowest temperature the unit searches ("
          << s.Tlow << " K)";
        break;
      case SaturationMiss::noTwoRoots:
        m << " has no saturation dome at " << (P_Pa / 1.0e5) << " bar on this "
             "package: " << thermo.eos().modelName() << " shows one density "
             "root, not a liquid and a vapour, at every temperature searched";
        break;
      case SaturationMiss::notConverged:
        m << " has a saturation line at " << (P_Pa / 1.0e5) << " bar that "
          << thermo.eos().modelName() << " does not resolve: ln K does not "
             "settle within the model's numerical noise";
        break;
      case SaturationMiss::noCurve:
        m << " has no saturation line on this package (a nonvolatile or "
             "gas-only species, or a record without the critical constants its "
             "equation of state needs)";
        break;
      default:
        m << " has no saturation dome at " << (P_Pa / 1.0e5) << " bar (critical "
          << "temperature " << thermo.comp(dom).Tc() << " K, critical pressure "
          << thermo.comp(dom).Pc() << " bar: at this pressure it is above its "
             "critical point at every temperature the unit spans, where there "
             "is no vapour pressure and the continued Psat curve is a "
             "numerical surface, not a saturation temperature)";
    }
    return m.str();
}

// Dome-aware molar enthalpy [J/mol] of the flashed state at (T, P).  Uses the
// EQUILIBRIUM phase compositions weighted by the split -- the very enthalpies
// the produced liquid / vapour streams carry (mirrors the flash duty kernel).
scalar streamEnthalpy(const ThermoPackage& thermo, const FlashSolution& sol,
                      scalar T, scalar P, const sVector& z)
{
    if (sol.twoLiquids) return flashState::hOfState(sol, T, P, z, thermo);   // C1013
    const scalar bV = sol.V_over_F;
    if (bV <= 1.0e-9)  return thermo.H_stream_formation(T, P, 0.0, z);
    if (bV >= 1.0 - 1.0e-9) return thermo.H_stream_formation(T, P, 1.0, z);
    return (1.0 - bV) * thermo.H_stream_formation(T, P, 0.0, sol.x)
         +        bV  * thermo.H_stream_formation(T, P, 1.0, sol.y);
}

//  THE SUPERCRITICAL ROOT IS DISCARDED HERE TOO (2026-10-01).  Every flash
//  this unit takes went to `solveCore` bare -- the three sites DEV.md named
//  on 2026-09-26 as not yet reading the one home of the rule.  A hot gas
//  above every present component's Tc can resolve TWO-PHASE when a Henry
//  pair or an Antoine is read far past its window, and the unit then priced
//  its duty on a liquid that cannot exist while the report priced the same
//  stream as the gas it is.  Measured on the PEQ 2026-27 green-ammonia case:
//  the first inter-bed cooler, fed at 813 K, closed its own energy balance
//  331.8 kW short.  The discard is `flashState::supercriticalSplitDiscarded`
//  (one home, the sentence included); the state it leaves is the single gas
//  phase.  The sentence is DEFERRED: a duty search evaluates many trial
//  temperatures, and the caller says it once, at its own site.  The
//  replacement state and the sentence moved to `StreamEquilibrium.H`
//  (2026-10-04, C34) when the valve, the adiabatic flash, the pipe and the
//  isothermal flash needed the same rule: one home, five callers.
FlashSolution resolveAt(const FlashInput& in, const ThermoPackage& thermo,
                        std::string& discarded)
{
    FlashOptions opts; opts.verbosity = 0;
    return flashState::flashDiscardingSupercriticalSplit(in, thermo, opts,
                                                         discarded);
}

//  Say the deferred sentence once, if a split was discarded.
void reportDiscard(const std::string& discarded, int verbosity)
{
    flashState::reportSupercriticalDiscard(discarded, "phaseChanger",
                                           "phaseChanger", verbosity);
}

} // anonymous namespace

int PhaseChanger::solve(const DictPtr& dict,
                        const ThermoPackage& thermo,
                        int verbosity)
{
    auto feedDict = dict->subDict("feed");
    auto operDict = dict->subDict("operation");
    auto compDict = dict->subDict("composition");

    const scalar F    = feedDict->lookupScalar("F", Dims::molarFlow);
    const scalar T_in = feedDict->lookupScalar("T", Dims::temperature);
    const scalar P_in = feedDict->lookupScalar("P", Dims::pressure);

    const std::size_t n = thermo.n();
    sVector z(n, 0.0);
    scalar zsum = 0.0;
    for (const auto& key : compDict->keys())
    {
        const std::size_t i = thermo.indexOf(key);
        z[i] = compDict->lookupScalar(key);
        zsum += z[i];
    }
    if (zsum <= 0.0)
        throw std::runtime_error("phaseChanger: feed composition is empty");
    for (auto& v : z) v /= zsum;

    // ---- Outlet pressure: held from inlet unless set explicitly ----------
    const scalar P_out = operDict->found("P")
                       ? operDict->lookupScalar("P", Dims::pressure)
                       : P_in;

    // =====================================================================
    //  SEVENTH resolution: `model geometry;` -- a film-condensation HTC
    //  builds the duty FROM the surface geometry + a coolant, instead of one
    //  of the six outlet-coordinate specs.  Gated behind the model word so
    //  the six existing spec modes (and their goldens) stay byte-stable.
    // =====================================================================
    //  A feed that DECLARES its phase is priced at the declaration, by the
    //  one home the energy report's rule lives in
    //  (`flashState::declaredInletEnthalpy`): a pure two-phase pin at its
    //  quality (C36 item 3), a pinned single phase on the branch it names.
    //  The flash below would hand back one side of a pure fluid's curve by
    //  the last digits of P: a `phase gas;` IF97 steam at 446.5 K, cooled by
    //  1 kW, left fully condensed at P = p_sat and 97 % vapour at
    //  p_sat (1 - 5e-7), the report disagreeing by 36.70 kW (review TD-01,
    //  2026-11-13).  NaN when the feed is unpinned: then it is resolved.
    const auto H_inDecl = flashState::declaredInletEnthalpy(
        feedDict, T_in, P_in, z, thermo, "phaseChanger inlet");
    const scalar H_inDeclared = H_inDecl
        ? *H_inDecl : std::numeric_limits<scalar>::quiet_NaN();

    const std::string model = dict->lookupWordOrDefault("model", "");
    if (model == "geometry")
    {
        return solveGeometry(operDict, thermo, verbosity,
                             F, T_in, P_in, P_out, z, H_inDeclared);
    }

    // ---- Pick EXACTLY ONE outlet coordinate (DOF guard) ------------------
    const bool hasQ      = operDict->found("Q");
    const bool hasState  = operDict->found("outletState");
    const bool hasQual   = operDict->found("outletQuality");
    const bool hasSup    = operDict->found("superheat");
    const bool hasSub    = operDict->found("subcool");
    const bool hasToutK  = operDict->found("outletT");

    const int nCoord = (hasQ ? 1 : 0) + (hasState ? 1 : 0) + (hasQual ? 1 : 0)
                     + (hasSup ? 1 : 0) + (hasSub ? 1 : 0) + (hasToutK ? 1 : 0);
    if (nCoord != 1)
        throw std::runtime_error(
            "phaseChanger: pick exactly ONE outlet coordinate among "
            "Q | outletState | outletQuality | superheat | subcool | outletT; "
            "P is held (or set P).  The rest are results.  (got "
            + std::to_string(nCoord) + " coordinates)");

    // ---- A flash at (T, P_out) over z (reused everywhere) ----------------
    std::string scDiscarded;     // a supercritical split, discarded (said once)
    auto flashAt = [&](scalar T) -> FlashSolution
    {
        FlashInput in; in.F = 1.0; in.T = T; in.P = P_out; in.z = z;
        return resolveAt(in, thermo, scDiscarded);
    };

    // Dominant component + pure-dome detection.  On a PURE / dominant-component
    // dome the saturation plateau is a single T = Tsat with vf as the free
    // coordinate (H spans [h_f, h_g] at constant T).  A multicomponent dome has
    // WIDTH in T (bubble..dew), so vf(T) is smooth there.  The two need
    // different solves for the duty and vapour-fraction targets.
    const std::size_t domIdx = dominantIndex(thermo, z);
    const bool pureDome = ThermoPackage::isEffectivelyPure(z, domIdx);

    // Temperature floor for the outer Newton.  A pure-fluid kernel (IF97) has a
    // hard low-T validity edge (the triple point); keep the search inside it so
    // a bisection probe never reaches into the kernel's forbidden region.
    scalar T_floor = 150.0;
    if (thermo.hasPureFluid(domIdx) && pureDome)
        T_floor = 274.0;

    // ---- Inlet enthalpy [J/mol] (flash the feed at its own state) --------
    //  The inlet's own vapour fraction, for the latent / sensible split only
    //  (the duty above is priced on the resolved inlet state).  An UNPINNED
    //  authored inlet means its own equilibrium (R-E2), single phase
    //  included: the carried default 0 booked the whole of a superheated
    //  vapour's cooling as condensation (DEV.md C33/C34).  -1 when the dict
    //  carries no `vf` at all: then the feed is re-flashed below.
    //  A pure two-phase feed's pin comes back from the one home as its vf
    //  (DEV.md C37 item 1).
    const scalar vf_in_decl = !feedDict->found("vf") ? -1.0
        : flashState::resolvedInletVaporFraction(feedDict, T_in, P_in, z,
                                                 thermo, "phaseChanger inlet");
    scalar H_in;
    {
        FlashInput fin; fin.F = 1.0; fin.T = T_in; fin.P = P_in; fin.z = z;
        FlashSolution fsol = resolveAt(fin, thermo, scDiscarded);
        H_in = streamEnthalpy(thermo, fsol, T_in, P_in, z);
        if (H_inDecl)        // a declared phase: the declaration is the state
            H_in = *H_inDecl;
    }

    // ---- Resolve the single coordinate -> (T_out, mode label) ------------
    scalar T_out = T_in;
    std::string specMode;       // human label for the report
    bool selfTarget = false;    // true = Q solved to hit the unit's own outlet
    // On a PURE / dominant-component dome the saturation plateau is a single
    // T = Tsat and vf is the FREE coordinate -- a flash at Tsat returns an
    // AMBIGUOUS vf (it lands on whichever side it converges to).  When a
    // vapour-fraction target is requested on a pure dome we therefore CARRY
    // the requested vf forward explicitly rather than reading it back.  -1 =
    // not forced (read vf from the converged flash, the normal case).
    scalar vf_forced = -1.0;

    if (hasQ)
    {
        const scalar Q_W       = operDict->lookupScalar("Q", Dims::power);
        const scalar F_mol_s   = F * 1000.0;
        const scalar Q_per_mol = Q_W / F_mol_s;
        const scalar H_target  = H_in + Q_per_mol;
        specMode = "Q (given) -> T_out, vf_out (results)";

        // PURE dome: the target enthalpy may land ON the plateau (H_target in
        // [h_f, h_g] at Tsat), where T is fixed and vf is the free coordinate.
        // A single Newton on T cannot represent that (H(T) is a step at Tsat),
        // so test the plateau FIRST; only outside it do we Newton on T in the
        // single-phase region.
        bool resolved = false;
        //  A supercritical dominant component has no plateau: the duty is
        //  inverted on the single-phase branch below (C256 (a)).
        const std::optional<scalar> TsatQ = pureDome ? saturationT(thermo, P_out, z)
                                                     : std::nullopt;
        if (TsatQ)
        {
            const scalar Tsat = *TsatQ;
            // Saturated-liquid / saturated-vapour enthalpies bracketing the
            // plateau.  Evaluated with a tiny step INTO the two-phase region so
            // the dome-aware split (h = (1-vf)h_f + vf h_g) is exercised --
            // H_stream at exactly vf = 1 on the saturation line would read the
            // LIQUID branch (p == psat routes to region 1) and miss the latent
            // heat.  The linear extrapolation back to vf = 0 / 1 recovers the
            // true endpoints.
            //  The ends of the plateau, through the ONE home of that
            //  extrapolation (`flash/PureSaturationPlateau.H`).  The form it
            //  replaces scaled the legs about ZERO instead of translating
            //  them, off by ~eps |h_L| on the elements datum (C36 item 3).
            const auto   legs = flashState::pureSaturationLegs(Tsat, P_out, z,
                                                               thermo);
            const scalar h_f  = legs.hLiquid;
            const scalar h_g  = legs.hVapour;
            if (H_target >= h_f - 1.0e-3 && H_target <= h_g + 1.0e-3)
            {
                T_out     = Tsat;
                vf_forced = std::clamp((H_target - h_f) / (h_g - h_f), 0.0, 1.0);
                resolved  = true;
            }
        }

        if (!resolved)
        {
            // Single-phase region (sub-cooled liquid or super-heated vapour):
            // H(T) is smooth and monotone increasing -> Newton on T.
            auto f  = [&](scalar T) {
                return streamEnthalpy(thermo, flashAt(T), T, P_out, z) - H_target;
            };
            auto df = [&](scalar T) {
                const scalar dT = 0.25;
                return (f(T + dT) - f(T - dT)) / (2.0 * dT);
            };
            solver::NROptions o;
            o.tolerance = 1.0; o.maxIter = 60; o.lower = T_floor; o.upper = 1500.0;
            o.bracket = true; o.monotoneIncreasing = true; o.maxStep = 60.0;
            o.onIter = [this](const solver::NRTrace& tr){ recordResidual(std::abs(tr.f)); };
            auto r = solver::newton1D(f, df, T_in, o);
            if (!r.converged)
            {
                const std::string line = flashState::threePhaseLineSentence(
                    thermo, z, r.x, P_out);
                if (!line.empty()) throw std::runtime_error("phaseChanger: " + line + ".");
                throw std::runtime_error("phaseChanger: duty-mode Newton on "
                    "T_out did not converge (check Q / F are physical)");
            }
            T_out = r.x;
        }
    }
    else if (hasToutK)
    {
        T_out = operDict->lookupScalar("outletT", Dims::temperature);
        specMode = "outletT (given) -> Q (result)";
        selfTarget = true;
    }
    else if (hasSup || hasSub)
    {
        const std::optional<scalar> TsatOpt = saturationT(thermo, P_out, z);
        if (!TsatOpt)
            throw std::runtime_error(
                "phaseChanger: '" + std::string(hasSup ? "superheat" : "subcool")
                + "' is a distance from the saturation temperature, and "
                + noDomeSentence(thermo, z, P_out)
                + ".  Give `outletT` (or `Q`) instead (DEV.md 4c C256).");
        const scalar Tsat = *TsatOpt;
        if (hasSup)
        {
            const scalar dK = operDict->lookupTemperatureDifference("superheat");
            T_out = Tsat + dK;
            specMode = "superheat (given) -> Q (result)";
        }
        else
        {
            const scalar dK = operDict->lookupTemperatureDifference("subcool");
            T_out = Tsat - dK;
            specMode = "subcool (given) -> Q (result)";
        }
        selfTarget = true;
    }
    else  // hasState or hasQual -> a vapour-fraction target
    {
        scalar vf_target = 0.0;
        if (hasQual)
        {
            vf_target = operDict->lookupScalar("outletQuality");
            if (vf_target < 0.0 || vf_target > 1.0)
                throw std::runtime_error("phaseChanger: outletQuality must be "
                    "in [0,1] (got " + std::to_string(vf_target) + ")");
            specMode = "outletQuality (given) -> Q (result)";
        }
        else
        {
            const std::string st = operDict->lookupWord("outletState");
            if (st == "saturatedVapour")        vf_target = 1.0;
            else if (st == "saturatedLiquid")   vf_target = 0.0;
            else if (st == "subcooledLiquid" || st == "superheatedVapour")
            {
                // These are single-phase states OUTSIDE the dome -- they need a
                // delta (subcool / superheat) to be located.  Refuse loudly
                // rather than silently snap to the dome edge.
                throw std::runtime_error(
                    "phaseChanger: outletState '" + st + "' is OUTSIDE the dome "
                    "and needs a distance from saturation -- use 'superheat "
                    "<K>;' (for superheatedVapour) or 'subcool <K>;' (for "
                    "subcooledLiquid) instead, which set the coordinate "
                    "directly.");
            }
            else
                throw std::runtime_error(
                    "phaseChanger: unknown outletState '" + st + "' (supported: "
                    "saturatedVapour, saturatedLiquid; for the single-phase "
                    "states use superheat / subcool)");
            specMode = "outletState " + st + " (given) -> Q (result)";
        }
        selfTarget = true;

        // For a PURE / dominant-component dome the saturation plateau is at a
        // single T = Tsat and vf is the free coordinate there (vf(T) is a step,
        // not smooth -- Newton-on-T would fail).  Set T at Tsat directly.  For a
        // genuine multicomponent dome (width in T), Newton on T for
        // vf(T) = target is well-posed (bubble..dew).
        if (pureDome)
        {
            const std::optional<scalar> TsatOpt = saturationT(thermo, P_out, z);
            if (!TsatOpt)
                throw std::runtime_error(
                    "phaseChanger: a saturated / quality target ("
                    + specMode + ") needs a saturation temperature, and "
                    + noDomeSentence(thermo, z, P_out)
                    + ".  Give `outletT` (or `Q`) instead (DEV.md 4c C256).");
            T_out     = *TsatOpt;
            vf_forced = vf_target;   // vf is the free coordinate at Tsat
        }
        else
        {
            // vf(T) for a multicomponent mixture rises monotonically from 0
            // (below the bubble point) to 1 (above the dew point) over the dome.
            // OUTSIDE the dome it is dead-flat (0 or 1), so a Newton started off
            // the dome stalls on a zero derivative.  Scan for the narrow
            // sign-changing bracket FIRST, then drive Newton (with bisection
            // fall-back) inside it.
            auto fvf = [&](scalar T){ return flashAt(T).V_over_F - vf_target; };
            auto dvf = [&](scalar T){
                const scalar dT = 0.1;
                return (fvf(T + dT) - fvf(T - dT)) / (2.0 * dT);
            };

            //  No dome at P_out for the dominant component (above its Tc,
            //  C256 (a)): the centre is the feed T, and `gasDominant` below.
            const std::optional<scalar> TcOpt = saturationT(thermo, P_out, z);
            const scalar Tc = TcOpt.value_or(T_in);            // dome centre
            scalar scanLo = Tc - 120.0, scanHi = Tc + 120.0;
            //  A DOMINANT COMPONENT THAT IS A GAS HAS NO DOME CENTRE (C123).
            //  The centre above is the DOMINANT component's Antoine
            //  saturation T at P_out.  When that lands above the component's
            //  own critical temperature, no saturation curve exists there and
            //  the number is an extrapolation of a fit -- a methanol-loop
            //  effluent at 78 bar is 73 % H2, whose "dome centre" came out at
            //  675 K, 450 K above every temperature at which anything in the
            //  stream condenses; the scan around it met no real crossing and
            //  the Newton failed.  Then the window is the feed temperature
            //  and the 300 K below it (floored), scanned upward as before:
            //  the first crossing of vf(T) = target from below is the one.
            //  Said once.  A subcritical dominant component takes the old
            //  window, bit for bit.
            const scalar TcDom = thermo.comp(domIdx).Tc();
            if (TcDom > 0.0 && (!TcOpt || TcDom <= 150.0))
            {
                scanHi = T_in;
                scanLo = std::max(T_floor, T_in - 300.0);
                const std::string un = !dict->name().empty() ? dict->name()
                                     : dict->lookupWordOrDefault("name", "phaseChanger");
                std::ostringstream m;
                m << std::fixed << std::setprecision(2)
                  << "the dominant component " << thermo.comp(domIdx).name()
                  << " is a gas of the mixture (critical temperature " << TcDom
                  << " K, at or below the 150 K floor of a dome centre, or no "
                     "saturation T at " << (P_out / 1.0e5) << " bar), so the "
                     "mixture has no dome centre; the vapour-fraction "
                     "target is searched between " << scanLo << " K and the "
                     "feed's " << scanHi << " K instead (DEV.md 4c C123)";
                if (AdvisoryLog::instance().addAnnouncedOnce(
                        "phaseChangerGasDominant:" + un, "numerics", "info",
                        "phaseChanger '" + un + "'", m.str()))
                    std::cerr << "[phaseChanger] " << m.str() << "\n";
            }
            //  A SATURATED STATE OF A MIXTURE IS ITS BUBBLE POINT (vf 0) OR ITS
            //  DEW POINT (vf 1) AT P_out (DEV.md 4c C202).  vf(T) is EXACTLY
            //  0 below the bubble point (1 above the dew point), so "vf - target"
            //  is exactly zero over a whole interval there, and a scan that
            //  accepts `f_prev * f_cur <= 0` takes the first flat interval and
            //  returns its midpoint -- a liquid 119 K sub-cooled, at exit 0.
            //  The saturation point has its own solver, on the unit's own
            //  package: use it.  Not for a gas-dominant stream (no dome centre,
            //  above): that keeps the search below, which now needs a STRICT
            //  sign change.
            const bool gasDominant = (TcDom > 0.0 && (!TcOpt || TcDom <= 150.0));
            if ((vf_target == 0.0 || vf_target == 1.0) && !gasDominant)
            {
                const bool bubble = (vf_target == 0.0);
                bool ok = false;
                scalar Tsat_mix = 0.0;
                if (bubble)
                {
                    //  C1013: on a package that declares two liquids, a liquid
                    //  inside the gap boils as two.
                    const BubblePoint::Result b = flashState::declaresTwoLiquids(thermo)
                        ? twoLiquidBubble::temperature(thermo, z, P_out)
                        : BubblePoint::compute(thermo, z, P_out, Tc);
                    ok = b.converged; Tsat_mix = b.T;
                }
                else
                {
                    const DewPoint::Result d = DewPoint::compute(thermo, z, P_out, Tc);
                    ok = d.converged; Tsat_mix = d.T;
                }
                if (!ok || !(Tsat_mix > 0.0) || !std::isfinite(Tsat_mix))
                {
                    std::ostringstream m;
                    m << "phaseChanger: the " << (bubble ? "bubble" : "dew")
                      << " point of the outlet (the saturated "
                      << (bubble ? "liquid" : "vapour") << ") at P = " << P_out
                      << " Pa did not converge (T reached " << Tsat_mix
                      << " K) -- the saturation state cannot be located";
                    throw std::runtime_error(m.str());
                }
                //  Verify against the flash this unit prices the outlet with:
                //  1 K on the single-phase side must be single-phase, 1 K on
                //  the other side must be two-phase.  A disagreement is a
                //  refusal, never a silently different state.
                const scalar vfSingle = flashAt(bubble ? Tsat_mix - 1.0 : Tsat_mix + 1.0).V_over_F;
                const scalar vfOther  = flashAt(bubble ? Tsat_mix + 1.0 : Tsat_mix - 1.0).V_over_F;
                const bool consistent = bubble
                    ? (vfSingle <= 1.0e-6 && vfOther > 1.0e-6)
                    : (vfSingle >= 1.0 - 1.0e-6 && vfOther < 1.0 - 1.0e-6);
                if (!consistent)
                {
                    std::ostringstream m;
                    m << std::setprecision(8)
                      << "phaseChanger: the " << (bubble ? "bubble" : "dew")
                      << " point " << Tsat_mix << " K at P = " << P_out
                      << " Pa disagrees with this unit's flash (vf at "
                      << (bubble ? Tsat_mix - 1.0 : Tsat_mix + 1.0) << " K = "
                      << vfSingle << ", at "
                      << (bubble ? Tsat_mix + 1.0 : Tsat_mix - 1.0) << " K = "
                      << vfOther << ")";
                    throw std::runtime_error(m.str());
                }
                T_out = Tsat_mix;
                //  C1013: two liquids of two components boil at ONE temperature
                //  and there (T, P, z) do not fix the vapour fraction, so a
                //  stream cannot say "saturated liquid" ON that line.  It is
                //  published a millikelvin below it, where the vapour fraction
                //  is 0 for every reader, and the run says so.
                if (bubble && !flashState::threePhaseLineSentence(
                                  thermo, z, Tsat_mix, P_out).empty())
                {
                    T_out = Tsat_mix - 1.0e-3;
                    if (verbosity >= 1)
                        std::cout << "  [phaseChanger] the outlet boils as TWO"
                                     " liquids, at one temperature whatever its"
                                     " composition: " << std::fixed
                                  << std::setprecision(4) << Tsat_mix
                                  << " K.  Published 0.001 K below it, as two"
                                     " liquids with no vapour.\n";
                }
            }
            else
            {
            scalar lo = -1.0, hi = -1.0;
            scalar Tprev = scanLo, fprev = fvf(Tprev);
            const scalar dT_scan = 2.0;
            for (scalar T = Tprev + dT_scan; T <= scanHi; T += dT_scan)
            {
                const scalar fcur = fvf(T);
                //  STRICT: an f that is exactly zero over an interval is a flat
                //  side of the dome, not a root (C202).
                if (fprev * fcur < 0.0 || (fcur == 0.0 && fprev != 0.0))
                { lo = Tprev; hi = T; break; }
                Tprev = T; fprev = fcur;
            }
            if (lo < 0.0)
                throw std::runtime_error("phaseChanger: could not bracket the "
                    "vapour-fraction target on the dome (quality unreachable at "
                    "this P?)");

            solver::NROptions o;
            o.tolerance = 1.0e-7; o.maxIter = 80;
            o.lower = lo; o.upper = hi;
            o.bracket = true; o.monotoneIncreasing = true;
            o.maxStep = (hi - lo);
            o.onIter = [this](const solver::NRTrace& tr){ recordResidual(std::abs(tr.f)); };
            auto r = solver::newton1D(fvf, dvf, 0.5 * (lo + hi), o);
            if (!r.converged)
            {
                const std::string line = flashState::threePhaseLineSentence(
                    thermo, z, r.x, P_out);
                if (!line.empty()) throw std::runtime_error("phaseChanger: " + line + ".");
                throw std::runtime_error("phaseChanger: vf-target Newton on "
                    "T_out did not converge");
            }
            T_out = r.x;
            }
        }
    }

    // ---- Final flashed outlet state at (T_out, P_out) --------------------
    FlashSolution sol = flashAt(T_out);
    scalar vf_out, H_out;
    if (vf_forced >= 0.0)
    {
        // Pure dome: vf is the free coordinate at Tsat.  Build the saturated
        // mixture enthalpy from the dome-aware H_stream (h = (1-vf)h_f + vf h_g,
        // which the IF97 / generic two-phase route handles internally).
        vf_out = std::clamp(vf_forced, 0.0, 1.0);
        H_out  = thermo.H_stream_formation(T_out, P_out, vf_out, z);
    }
    else
    {
        vf_out = std::clamp(sol.V_over_F, 0.0, 1.0);
        H_out  = streamEnthalpy(thermo, sol, T_out, P_out, z);
        //  C1013: the outlet of a package that declares two liquids.
        const std::string layers = flashState::twoLayersSentence(sol, thermo);
        if (!layers.empty() && verbosity >= 1)
            std::cout << "  [phaseChanger] " << layers << ".\n";
    }

    // ---- Duty (always a RESULT) -----------------------------------------
    const scalar Q_W  = F * 1000.0 * (H_out - H_in);    // W
    const scalar Q_kW = Q_W / 1000.0;

    // Latent / sensible split: the latent share is the part associated with
    // the vapour-fraction change across the unit; the rest is sensible.
    scalar vf_in_eff;
    FlashSolution fsIn;                     // the inlet's own phases (no-dome split)
    {
        FlashSolution fs = flashAt(T_in);   // feed re-flashed at the SAME P_out
        fsIn = fs;
        // (use the genuine inlet state if declared single-phase)
        vf_in_eff = (vf_in_decl >= 0.0) ? std::clamp(vf_in_decl, 0.0, 1.0)
                                        : std::clamp(fs.V_over_F, 0.0, 1.0);
    }
    // Latent duty: vaporise/condense the changed fraction at saturation.
    // h_g - h_f is the molar latent heat at Tsat -- evaluated with a tiny step
    // INTO the two-phase region (the same reason as the plateau bracket: vf = 1
    // exactly on the saturation line would read the liquid branch).
    //  A MIXTURE WHOSE DOMINANT COMPONENT IS A LOW-Tc GAS (N2 80 / toluene 20)
    //  has no dome centre either: the dominant component's own Tsat (77 K) is
    //  not where the mixture's phase change happens, and a latent heat of the
    //  feed composition at it is not the heat of condensing the toluene.  Such a
    //  stream takes the no-dome split, as it did when the bracket was 150 K.
    const scalar TcDomOut = thermo.comp(domIdx).Tc();
    const bool gasMixture = !pureDome && TcDomOut > 0.0 && TcDomOut <= 150.0;
    std::optional<scalar> TsatOut = saturationT(thermo, P_out, z);
    if (gasMixture) TsatOut = std::nullopt;
    const scalar Tsat = TsatOut.value_or(std::numeric_limits<scalar>::quiet_NaN());
    scalar latent_kW = 0.0;
    if (!TsatOut)
    {
        //  NO DOME, NO LATENT HEAT (C256 (a)): the whole duty is sensible.
        const std::string un = !dict->name().empty() ? dict->name()
                             : dict->lookupWordOrDefault("name", "phaseChanger");
        //  THE SENSIBLE PART, WITHOUT A SATURATION T: the heat the inlet's own
        //  phases (their compositions and split frozen) would take going from
        //  T_in to T_out; the LATENT part is the rest, i.e. exactly the effect
        //  of the re-partitioning between the phases at T_out (ammonia
        //  condensing out of a hydrogen-rich gas).  An inlet that declares one
        //  phase is frozen as that phase.  A cooler that changes no phase
        //  splits to latent = 0 exactly.
        FlashSolution frozen = fsIn;
        if (vf_in_decl >= 0.0 && (vf_in_decl <= 1.0e-9 || vf_in_decl >= 1.0 - 1.0e-9))
        {
            frozen.V_over_F = std::clamp(vf_in_decl, 0.0, 1.0);
            frozen.x = z; frozen.y = z;
        }
        if (T_out <= T_in)
        {
            //  COOLING: the cold end is T_out.  Cool the inlet's phases frozen,
            //  then re-partition at T_out (the vapour condenses there).
            const scalar sens_molar = streamEnthalpy(thermo, frozen, T_out, P_out, z)
                                    - streamEnthalpy(thermo, frozen, T_in,  P_out, z);
            latent_kW = Q_kW - F * sens_molar;
        }
        else
        {
            //  HEATING: the cold end is T_in.  Re-partition AT T_in (the liquid
            //  vaporises where it is cold -- never carried past its Tc to be
            //  vaporised there), then heat the OUTLET's phases frozen to T_out.
            const scalar lat_molar = streamEnthalpy(thermo, sol,    T_in, P_out, z)
                                   - streamEnthalpy(thermo, frozen, T_in, P_out, z);
            latent_kW = F * lat_molar;
        }
        if (std::abs(vf_out - vf_in_eff) <= 1.0e-9) latent_kW = 0.0;
        const std::string msg = (gasMixture
              ? "the dominant component " + thermo.comp(domIdx).name() + " (critical temperature "
                + std::to_string(TcDomOut) + " K) is a gas of this mixture, so it has no dome centre"
              : noDomeSentence(thermo, z, P_out))
            + ": no Tsat is reported; the phase change is priced at the COLD end "
              "of the unit (cooling: the inlet's phases frozen from T_in to T_out, "
              "then re-partitioned at T_out; heating: re-partitioned at T_in, "
              "then the outlet's phases frozen from T_in to T_out), the rest "
              "being sensible";
        if (AdvisoryLog::instance().addAnnouncedOnce(
                "phaseChangerNoDome:" + un, "validity", "info",
                "phaseChanger '" + un + "'", msg))
            std::cerr << "[phaseChanger] '" << un << "': " << msg << ".\n";
    }
    else
    {
        const scalar eps  = 1.0e-4;
        const scalar h_lo = thermo.H_stream_formation(Tsat, P_out, eps,       z);
        const scalar h_hi = thermo.H_stream_formation(Tsat, P_out, 1.0 - eps, z);
        const scalar latent_molar = (h_hi - h_lo) / (1.0 - 2.0 * eps);
        const scalar dvf = vf_out - vf_in_eff;
        latent_kW = F * 1000.0 * dvf * latent_molar / 1000.0;
    }
    const scalar sensible_kW = Q_kW - latent_kW;

    // ---- Direction + regime label ---------------------------------------
    std::string regime;
    if (vf_out <= 1.0e-6)            regime = "subcooled / saturated liquid";
    else if (vf_out >= 1.0 - 1.0e-6) regime = "superheated / saturated vapour";
    else                             regime = "wet (two-phase, 0 < vf < 1)";

    std::string role;
    if      (Q_W >  1.0e-6) role = (vf_out >= 1.0 - 1.0e-6 ? "boiler"
                                    : (vf_out > 1.0e-6 ? "partial boiler" : "heater"));
    else if (Q_W < -1.0e-6) role = (vf_out <= 1.0e-6 ? "condenser"
                                    : (vf_out < 1.0 - 1.0e-6 ? "partial condenser" : "cooler"));
    else                    role = "isenthalpic (no duty)";

    // ---- Report ----------------------------------------------------------
    if (verbosity >= 2)
    {
        std::cout << "\n==========================  PhaseChanger Result  ====================\n"
                  << "  Spec mode:       " << specMode << "\n";
        if (selfTarget)
            std::cout << "  SELF-TARGET:     Q was SOLVED to land the outlet on the\n"
                      << "                   declared spec (built-in inverse solve; no\n"
                      << "                   outerDict / variables needed).\n";
        std::cout << "  Role:            " << role << "\n"
                  << "  Outlet regime:   " << regime << "\n"
                  << "  P_out:           " << std::fixed << std::setprecision(4)
                  << (P_out / 1.0e5) << "  bar  ("
                  << (operDict->found("P") ? "set" : "held from inlet") << ")\n"
                  << "  Tsat(P_out):     " << std::fixed << std::setprecision(3);
        if (TsatOut)
            std::cout << Tsat << "  K  ( " << (Tsat - 273.15) << " degC )"
                      << TsatWords(thermo, z) << "\n";
        else
            std::cout << "none (no dome: the dominant component is supercritical at this P, or a gas of the mixture)\n";
        std::cout
                  << "  T_in:            " << std::fixed << std::setprecision(3)
                  << T_in  << "  K  ( " << (T_in  - 273.15) << " degC )\n"
                  << "  T_out:           " << std::fixed << std::setprecision(3)
                  << T_out << "  K  ( " << (T_out - 273.15) << " degC )"
                  << "  <- result" << "\n"
                  << "  vf_in:           " << std::fixed << std::setprecision(5)
                  << vf_in_eff << "\n"
                  << "  vf_out:          " << std::fixed << std::setprecision(5)
                  << vf_out << "   <- result\n"
                  << "  H_in:            " << std::scientific << std::setprecision(5)
                  << H_in  << "  J/mol\n"
                  << "  H_out:           " << H_out << "  J/mol\n"
                  << "  DUTY (result):   " << std::fixed << std::setprecision(4)
                  << Q_kW << "  kW    (+ = added, - = removed)\n"
                  << "     latent:       " << std::fixed << std::setprecision(4)
                  << latent_kW   << "  kW\n"
                  << "     sensible:     " << std::fixed << std::setprecision(4)
                  << sensible_kW << "  kW\n"
                  << "=====================================================================\n\n";
    }

    // ---- Produced stream -------------------------------------------------
    produced_.clear();
    ProcessStream out;
    out.name = "out";
    out.F    = F;
    out.T    = T_out;
    out.P    = P_out;
    out.z    = z;
    out.vf   = vf_out;
    //  A PURE outlet ON its plateau carries its quality as a PIN: (T, P) do
    //  not fix the split of one component (CLAUDE.md §3; C36 item 3).  A
    //  mixture never: its (T, P) between bubble and dew fix the split.
    out.phasePinned = vf_out > 1.0e-9 && vf_out < 1.0 - 1.0e-9
                   && flashState::soleComponent(z).has_value();
    produced_.push_back(out);

    // ---- KPIs ------------------------------------------------------------
    kpis_.clear();
    kpis_["Q"]           = Q_W;            // SI canonical (W), the RESULT duty
    kpis_["Q_kW"]        = Q_kW;
    kpis_["Q_latent_kW"] = latent_kW;
    kpis_["Q_sensible_kW"] = sensible_kW;
    kpis_["T_in"]        = T_in;
    kpis_["T_out"]       = T_out;
    if (TsatOut) kpis_["Tsat"] = Tsat;   // no dome, no Tsat (C256 (a))
    kpis_["vf_in"]       = vf_in_eff;
    kpis_["vf_out"]      = vf_out;
    kpis_["F"]           = F;
    kpis_["P"]           = P_out;

    reportDiscard(scDiscarded, verbosity);
    return 0;
}

// ===========================================================================
//  model geometry  --  film-condensation HTC -> duty
// ===========================================================================
//
//  The duty is NOT specified: it EMERGES from the condensing film coefficient
//  (Nusselt 1916 laminar film), the wall, and the coolant, exactly as a real
//  condenser does.  The condensing-side dT_film = Tsat - T_wall and the
//  coolant-side dT both depend on the (unknown) wall temperature, so we solve
//  a 1-D energy balance at the wall:
//
//      f(T_wall) = h_pc(dT_film) * dT_film  -  U_rest * (T_wall - T_cool) = 0
//      dT_film   = Tsat - T_wall
//      1/U_rest  = 1/h_coolant + t_wall / k_wall   (per unit area)
//
//  h_pc is the Nusselt film coefficient evaluated at the CURRENT dT_film with
//  the film properties at T_f = (Tsat + T_wall)/2 (re-evaluated each iter).
//  The root is bracketed in (T_cool, Tsat) -> robust (bisection fall-back).
//  This whole solve sits inside ONE flash evaluation -- it is NOT interleaved
//  with the recycle tear.  Then Q = h_pc * A * dT_film and the outlet is the
//  dome-flash at that Q (the existing duty path).
//
//  References: Nusselt (1916); Incropera & DeWitt, Fund. of Heat & Mass
//  Transfer, Ch. 10 (Ex. 10.3 vertical plate, Ex. 10.4 horizontal tube).
//
//  ---------------------------------------------------------------------------
//  THE PHASE THE GEOMETRY MODE ASSUMES MUST STILL EXIST (review 5, 2026-11-25).
//  Both geometry modes price the duty at ONE film coefficient on a
//  condensing (boiling) surface held at Tsat.  That duty is a heat flux times
//  an area: nothing in it knows how much latent heat the feed HAS.  With more
//  area (24 -> 34 tubes on condenser01_film_nusselt, or a feed cut to 8 kmol/h
//  on reboiler_water_copper) the flux times the area exceeded the feed's whole
//  latent (plus sensible-to-saturation) capacity; the enthalpy inversion then
//  walked the outlet on along the single-phase branch to 284.5 K against a
//  300 K coolant (reboiler: vapour at 638.8 K against a 393 K heating medium)
//  at exit 0, balance closed -- a violation of the second law the balance
//  cannot see.
//  WHY A REFUSAL AND NOT A ZONED SOLUTION: the unit's coolant (heating medium)
//  is declared by a film coefficient and an INLET temperature only, with no
//  flow and no heat capacity, so the sensible zone that follows (subcooling
//  the condensate down toward the coolant, superheating the vapour) has no
//  outlet temperature bounded by the utility's own energy balance: a
//  desuperheat/condense/subcool path would invent a second coefficient and a
//  utility rise the case never declared.  The honest answer is stated, by
//  name, with the three numbers the user needs: the largest duty the phase
//  can carry, the area that already exhausts it (exact: the wall-temperature
//  iteration does not depend on the area, so Q is proportional to it) and the
//  remedy.  A heatExchanger (eps-NTU, with the utility as a stream carrying
//  its own flow and heat capacity) is the unit that models the zones.
//  ---------------------------------------------------------------------------
static void refuseExhaustedPhase(const char* mode, const char* what,
                                 scalar Q_geometryW, scalar Q_capacityW,
                                 scalar area, const char* utilityWord,
                                 const char* remedy)
{
    if (!(Q_geometryW > Q_capacityW * (1.0 + 1.0e-9) + 1.0e-6)) return;
    std::ostringstream m;
    m << "phaseChanger(" << mode << "): the geometry demands "
      << Q_geometryW / 1000.0 << " kW but the feed can give (take) at most "
      << Q_capacityW / 1000.0 << " kW as " << what
      << " -- the phase this model assumes is EXHAUSTED (the film flux x area"
      << " is not bounded by the latent heat).  The area that already exhausts"
      << " it is " << area * Q_capacityW / Q_geometryW << " m2 (given " << area
      << " m2).  Beyond it the outlet would leave the saturated state and its"
      << " temperature would be set by the " << utilityWord
      << ", which this model carries only as a film coefficient and an inlet"
      << " temperature (no flow, no heat capacity).  " << remedy;
    throw std::runtime_error(m.str());
}

int PhaseChanger::solveGeometry(const DictPtr& operDict,
                                const ThermoPackage& thermo,
                                int verbosity,
                                scalar F, scalar T_in, scalar P_in,
                                scalar P_out, const sVector& z,
                                scalar H_inDeclared)
{
    const std::size_t n = thermo.n();

    // -- BOILING branch.  A `boiling { ... }` block routes the geometry-mode
    //    duty through the Rohsenow nucleate-boiling flux (student-supplied
    //    surface-fluid C_sf + citation -- no default, +/-100% scatter) with
    //    the Zuber CHF as the HARD burnout ceiling.  The condensation branch
    //    (NusseltFilm) continues below for a `coolant{}` block.
    if (operDict->found("boiling"))
        return solveBoilingGeometry(operDict, thermo, verbosity,
                                    F, T_in, P_in, P_out, z, H_inDeclared);

    if (!operDict->found("geometry"))
        throw std::runtime_error("phaseChanger(geometry): a `geometry { ... }` "
            "block is required (orientation, charLength/tubeOD, tubeL, nTubes, "
            "wall).");
    if (!operDict->found("coolant"))
        throw std::runtime_error("phaseChanger(geometry): a `coolant { T_in; h; }` "
            "block is required (the cold-side temperature and film coefficient).");

    auto g    = operDict->subDict("geometry");
    auto cool = operDict->subDict("coolant");

    // -- geometry -----------------------------------------------------------
    const std::string orientation =
        g->lookupWordOrDefault("orientation", "horizontalTube");
    const bool horiz = (orientation == "horizontalTube");

    // Characteristic length: tube DIAMETER for a horizontal tube, the vertical
    // HEIGHT (tubeL / charLength) for a vertical surface.
    scalar charLength = 0.0, tubeOD = 0.0, tubeID = 0.0, tubeL = 0.0;
    const int nTubes = g->lookupCountOrDefault("nTubes", 1);
    if (horiz)
    {
        tubeOD = g->lookupScalar("tubeOD", Dims::length);
        charLength = tubeOD;
        tubeL = g->lookupScalar("tubeL", Dims::length);
        // Inner diameter from an explicit tubeID, else from a wall thickness.
        if (g->found("tubeID")) tubeID = g->lookupScalar("tubeID", Dims::length);
        else if (g->found("wallThickness"))
            tubeID = tubeOD - 2.0 * g->lookupScalar("wallThickness", Dims::length);
        else tubeID = tubeOD;   // thin-wall: handled below (t_wall ~ 0)
    }
    else
    {
        // vertical plate / tube: charLength is the height.
        charLength = g->found("charLength")
            ? g->lookupScalar("charLength", Dims::length)
            : g->lookupScalar("tubeL", Dims::length);
        tubeL = charLength;
        if (g->found("tubeOD")) tubeOD = g->lookupScalar("tubeOD", Dims::length);
        if (g->found("tubeID")) tubeID = g->lookupScalar("tubeID", Dims::length);
        else if (tubeOD > 0.0 && g->found("wallThickness"))
            tubeID = tubeOD - 2.0 * g->lookupScalar("wallThickness", Dims::length);
    }
    if (charLength <= 0.0 || tubeL <= 0.0 || nTubes <= 0)
        throw std::runtime_error("phaseChanger(geometry): need charLength/tubeOD"
            " > 0, tubeL > 0, nTubes > 0.");

    // Heat-transfer AREA (outside, condensing side).
    scalar area = 0.0;
    if (horiz || tubeOD > 0.0)
        area = M_PI * tubeOD * tubeL * static_cast<scalar>(nTubes);
    else
    {
        // a bare vertical plate: width * height (plateWidth optional, default 1 m).
        const scalar w = g->lookupScalarOrDefault("plateWidth", 1.0);
        area = w * charLength * static_cast<scalar>(nTubes);
    }
    if (area <= 0.0)
        throw std::runtime_error("phaseChanger(geometry): computed area <= 0"
            " (give tubeOD for a tube, or plateWidth for a vertical plate).");

    // Wall conductivity: explicit `wallK` or `wall <material>;`.
    scalar k_wall = 0.0;
    if (g->found("wallK")) k_wall = g->lookupScalar("wallK");
    else if (g->found("wall"))
    {
        const std::string mat = g->lookupWord("wall");
        k_wall = MaterialRegistry::byName(mat).thermalConductivity;
        if (k_wall <= 0.0)
            throw std::runtime_error("phaseChanger(geometry): material '" + mat
                + "' carries no thermalConductivity -- add it to"
                  " data/standards/assets/" + mat + ".dat or give `wallK`.");
    }
    else throw std::runtime_error("phaseChanger(geometry): give `wallK` or"
        " `wall <material>;` in the geometry block.");

    // Wall resistance per unit (outside) area: t_wall / k_wall.  Use the
    // cylindrical form when an inner diameter is known, the flat-plate form
    // otherwise.
    scalar R_wall = 0.0;
    bool haveTubeGeom = false; scalar r_o_saved = 0.0, r_i_saved = 1.0;
    if (tubeOD > 0.0 && tubeID > 0.0 && tubeID < tubeOD)
    {
        const scalar r_o = 0.5 * tubeOD, r_i = 0.5 * tubeID;
        R_wall = r_o * std::log(r_o / r_i) / k_wall;     // on outside area
        haveTubeGeom = true; r_o_saved = r_o; r_i_saved = r_i;
    }
    else if (g->found("wallThickness"))
        R_wall = g->lookupScalar("wallThickness", Dims::length) / k_wall;
    // else thin-wall: R_wall = 0 (the condensing/coolant films dominate).

    // -- coolant ------------------------------------------------------------
    const scalar T_cool   = cool->lookupScalar("T_in", Dims::temperature);
    const scalar h_cool   = cool->lookupScalar("h", Dims::heatTransfer_h);
    if (h_cool <= 0.0)
        throw std::runtime_error("phaseChanger(geometry): coolant `h` must be > 0.");
    // pass-9 (student): R_wall was outside-area-referenced but R_cool was not
    // -- two conventions under one 'Resistances (outside area)' label.  The
    // coolant film is INSIDE the tubes (a Dittus-Boelter-class h), so on the
    // outside area it carries A_o/A_i = r_o/r_i.
    scalar R_cool = 1.0 / h_cool;
    if (haveTubeGeom) R_cool *= r_o_saved / r_i_saved;
    const scalar U_rest   = 1.0 / (R_cool + R_wall);     // everything but the film

    // -- condensation model -------------------------------------------------
    PhaseChangeHTC::registerBuiltins();   // idempotent
    const std::string pcModel = operDict->found("condensation")
        ? operDict->subDict("condensation")->lookupWordOrDefault("model", "NusseltFilm")
        : "NusseltFilm";
    auto pc = PhaseChangeHTC::New(pcModel);
    if (operDict->found("condensation"))
        pc->readParameters(operDict->subDict("condensation"));

    // -- saturation + latent heat (the existing idioms) ---------------------
    const std::optional<scalar> TsatOpt = saturationT(thermo, P_out, z);
    if (!TsatOpt)
        throw std::runtime_error("phaseChanger(geometry): film condensation "
            "needs a saturation temperature, and "
            + noDomeSentence(thermo, z, P_out) + " (DEV.md 4c C256).");
    const scalar Tsat = *TsatOpt;
    if (T_cool >= Tsat)
        throw std::runtime_error("phaseChanger(geometry): coolant T_in (" +
            std::to_string(T_cool) + " K) is not below Tsat (" +
            std::to_string(Tsat) + " K) -- no condensation driving force.");

    // Molar mass (kg/kmol) for the per-mass film properties / latent heat.
    scalar Mbar = 0.0;
    for (std::size_t i = 0; i < n; ++i)
        if (z[i] > 0.0) Mbar += z[i] * thermo.comp(i).MW();
    if (Mbar <= 0.0)
        throw std::runtime_error("phaseChanger(geometry): empty composition.");
    const scalar M_kg_per_mol = Mbar / 1000.0;           // kg/kmol -> kg/mol

    // Latent heat h_fg [J/kg] from the dome-aware H_stream eps-step at Tsat
    // (the SAME idiom the spec-mode latent split uses: vf=1 exactly would read
    // the liquid branch and miss the latent heat).
    scalar h_fg_mass = 0.0;
    {
        const scalar eps  = 1.0e-4;
        const scalar h_lo = thermo.H_stream_formation(Tsat, P_out, eps,       z);
        const scalar h_hi = thermo.H_stream_formation(Tsat, P_out, 1.0 - eps, z);
        const scalar latent_molar = (h_hi - h_lo) / (1.0 - 2.0 * eps); // J/mol
        h_fg_mass = latent_molar / M_kg_per_mol;          // J/kg
    }

    // Saturated-vapour density at Tsat (rho_v) -- constant over the iteration.
    const scalar rho_v = thermo.density(Tsat, P_out, z, DensityPhase::Vapour);

    // Film properties at T_f = (Tsat + T_wall)/2 -> the per-iteration evaluator.
    auto filmProps = [&](scalar T_wall, PhaseChangeContext& ctx)
    {
        const scalar T_f = 0.5 * (Tsat + T_wall);
        ctx.orientation = orientation;
        ctx.charLength  = charLength;
        ctx.gravity     = 9.81;
        ctx.rho_v       = rho_v;
        ctx.h_fg        = h_fg_mass;
        ctx.dT_film     = Tsat - T_wall;
        // Surface tension (saturation line, at Tsat).  UNUSED by NusseltFilm
        // (condensation) -- wired here so the context the boiling path shares
        // is always populated when it CAN be (pure-fluid R1-76 or a transport
        // surfaceTension block); harmless and best-effort for condensation.
        if (thermo.hasSurfaceTension() || !thermo.pureFluidSelections().empty())
        {
            try { ctx.sigma = liquidProperty::evaluateUnrecorded(thermo, liquidProperty::Property::surfaceTension, Tsat, P_out, z).value; }
            catch (const std::exception&) { rethrowHardRefusal(); ctx.sigma = 0.0; }
        }
        ctx.rho_l       = liquidProperty::evaluate(thermo, liquidProperty::Property::density, T_f, P_out, z).value;
        ctx.lambda_l    = liquidProperty::evaluate(thermo, liquidProperty::Property::thermalConductivity, T_f, P_out, z).value;
        ctx.mu_l        = liquidProperty::evaluate(thermo, liquidProperty::Property::viscosity, T_f, P_out, z).value;
        // mass cp: molar Cp_liquid / M.
        scalar cp_molar = 0.0;
        for (std::size_t i = 0; i < n; ++i)
            if (thermo.comp(i).hasCpLiquid())
                cp_molar += z[i] * thermo.comp(i).cpLiquid().Cp(T_f);
        ctx.cp_l = (M_kg_per_mol > 0.0) ? cp_molar / M_kg_per_mol : 0.0;
    };

    auto h_pc_at = [&](scalar T_wall) -> PhaseChangeResult
    {
        PhaseChangeContext ctx;
        filmProps(T_wall, ctx);
        return pc->evaluate(ctx);
    };

    // -- wall-T inner iteration (bracketed Newton in (T_cool, Tsat)) --------
    //   f(T_wall) = q_cond(T_wall) - q_cool(T_wall)
    //   q_cond = h_pc(dT_film) * dT_film,   q_cool = U_rest * (T_wall - T_cool)
    // q_cond decreases with T_wall (dT_film -> 0), q_cool increases -> f is
    // monotone DECREASING with a single root in (T_cool, Tsat).
    auto fwall = [&](scalar T_wall) -> scalar
    {
        const scalar dT_film = Tsat - T_wall;
        const scalar q_cond  = h_pc_at(T_wall).h * dT_film;
        const scalar q_cool  = U_rest * (T_wall - T_cool);
        return q_cond - q_cool;
    };
    auto dfwall = [&](scalar T_wall)
    {
        const scalar dT = 0.05;
        scalar lo = std::max(T_cool + 1.0e-4, T_wall - dT);
        scalar hi = std::min(Tsat - 1.0e-4, T_wall + dT);
        return (fwall(hi) - fwall(lo)) / (hi - lo);
    };

    solver::NROptions o;
    o.tolerance = 1.0e-3;            // residual is a heat flux [W/m^2]
    o.maxIter   = 80;
    o.lower     = T_cool + 1.0e-3;
    o.upper     = Tsat   - 1.0e-3;
    o.bracket   = true;
    o.monotoneIncreasing = false;   // f decreasing in T_wall
    o.maxStep   = (Tsat - T_cool);
    o.onIter = [this](const solver::NRTrace& tr){ recordResidual(std::abs(tr.f)); };

    // Per-iteration glass-box trace (printed in the SEE).
    struct IterRow { int it; scalar T_wall, dT_film, h_cond, residual; };
    std::vector<IterRow> trace;
    o.onIter = [&](const solver::NRTrace& tr)
    {
        recordResidual(std::abs(tr.f));
        const scalar dT_film = Tsat - tr.x;
        trace.push_back({tr.iteration, tr.x, dT_film,
                         h_pc_at(tr.x).h, tr.f});
    };

    const scalar Tw0 = 0.5 * (T_cool + Tsat);
    auto rwall = solver::newton1D(fwall, dfwall, Tw0, o);
    if (!rwall.converged)
        throw std::runtime_error("phaseChanger(geometry): wall-temperature "
            "iteration did not converge (check coolant T_in/h vs Tsat).");

    const scalar T_wall  = rwall.x;
    const scalar dT_film = Tsat - T_wall;
    const PhaseChangeResult film = h_pc_at(T_wall);
    const scalar h_cond = film.h;
    const scalar R_film = 1.0 / h_cond;                  // condensing-film resist.

    // -- duty (the RESULT) from the converged film -------------------------
    const scalar Q_cond_W = h_cond * area * dT_film;     // > 0 leaving the steam

    // -- outlet = the dome-flash at duty -Q (condensing removes heat) -------
    // Reuse the existing duty path: flash the feed enthalpy minus the removed
    // duty.  Compute H_in, the target H_out, then locate the outlet state.
    std::string scDiscarded;     // a supercritical split, discarded (said once)
    auto flashAt = [&](scalar T) -> FlashSolution
    {
        FlashInput in; in.F = 1.0; in.T = T; in.P = P_out; in.z = z;
        return resolveAt(in, thermo, scDiscarded);
    };
    scalar H_in;
    {
        FlashInput fin; fin.F = 1.0; fin.T = T_in; fin.P = P_in; fin.z = z;
        FlashSolution fsol = resolveAt(fin, thermo, scDiscarded);
        H_in = streamEnthalpy(thermo, fsol, T_in, P_in, z);
        if (std::isfinite(H_inDeclared))   // a declared phase is its state
            H_in = H_inDeclared;
    }
    const scalar F_mol_s   = F * 1000.0;                 // kmol/s -> mol/s
    const scalar Q_per_mol = -Q_cond_W / F_mol_s;        // heat REMOVED < 0
    const scalar H_target  = H_in + Q_per_mol;
    scalar Q_capacity_W = 0.0;   // published: the phase's whole capacity
    {
        //  Capacity = everything down to the SATURATED LIQUID at Tsat
        //  (desuperheat + latent); see refuseExhaustedPhase.
        scalar h_sat_liq;
        const std::size_t di = dominantIndex(thermo, z);
        if (ThermoPackage::isEffectivelyPure(z, di))
            h_sat_liq = flashState::pureSaturationLegs(Tsat, P_out, z, thermo).hLiquid;
        else
        {
            const scalar eps = 1.0e-4;
            const scalar h_lo = thermo.H_stream_formation(Tsat, P_out, eps, z);
            const scalar h_hi = thermo.H_stream_formation(Tsat, P_out, 1.0 - eps, z);
            h_sat_liq = h_lo - eps * (h_hi - h_lo) / (1.0 - 2.0 * eps);
        }
        Q_capacity_W = std::max<scalar>(0.0, F_mol_s * (H_in - h_sat_liq));
        refuseExhaustedPhase("geometry", "condensation to saturated liquid",
            Q_cond_W, Q_capacity_W, area,
            "coolant",
            "Reduce the area (nTubes / tubeL / charLength) or raise the feed"
            " flow; to subcool the condensate use a heatExchanger with the"
            " coolant as a stream, or a heater after this condenser.");
    }

    // Dome-aware outlet (same logic as the duty spec mode).
    const std::size_t domIdx = dominantIndex(thermo, z);
    const bool pureDome = ThermoPackage::isEffectivelyPure(z, domIdx);

    scalar T_out = T_in, vf_out = 0.0, H_out = H_target;
    bool resolved = false;
    {
        //  The plateau's ends: one home, `flash/PureSaturationPlateau.H`
        //  (see the duty mode above for the extrapolation it replaced).
        const auto   legs = flashState::pureSaturationLegs(Tsat, P_out, z,
                                                           thermo);
        const scalar h_f  = legs.hLiquid;
        const scalar h_g  = legs.hVapour;
        if (pureDome && H_target >= h_f - 1.0e-3 && H_target <= h_g + 1.0e-3)
        {
            T_out  = Tsat;
            vf_out = std::clamp((H_target - h_f) / (h_g - h_f), 0.0, 1.0);
            H_out  = thermo.H_stream_formation(T_out, P_out, vf_out, z);
            resolved = true;
        }
    }
    if (!resolved)
    {
        auto f  = [&](scalar T) {
            return streamEnthalpy(thermo, flashAt(T), T, P_out, z) - H_target;
        };
        auto df = [&](scalar T) {
            const scalar dT = 0.25;
            return (f(T + dT) - f(T - dT)) / (2.0 * dT);
        };
        scalar T_floor = 150.0;
        if (thermo.hasPureFluid(domIdx) && pureDome) T_floor = 274.0;
        solver::NROptions of;
        of.tolerance = 1.0; of.maxIter = 60; of.lower = T_floor; of.upper = 1500.0;
        of.bracket = true; of.monotoneIncreasing = true; of.maxStep = 60.0;
        auto r = solver::newton1D(f, df, T_in, of);
        if (!r.converged)
            throw std::runtime_error("phaseChanger(geometry): outlet dome-flash "
                "did not converge.");
        T_out  = r.x;
        FlashSolution sol = flashAt(T_out);
        vf_out = std::clamp(sol.V_over_F, 0.0, 1.0);
        H_out  = streamEnthalpy(thermo, sol, T_out, P_out, z);
    }

    const scalar Q_W  = F_mol_s * (H_out - H_in);        // RESULT duty (signed)
    const scalar Q_kW = Q_W / 1000.0;

    // -- resistances + which controls (on outside area) --------------------
    std::string controlling;
    if (R_film >= R_wall && R_film >= R_cool)      controlling = "condensing film";
    else if (R_cool >= R_wall)                     controlling = "coolant-side";
    else                                           controlling = "wall";

    // -- U*A*LMTD cross-check (coolant assumed isothermal at T_cool here:
    //    the coolant-side is modelled by its film h, not a counter-flow rise) -
    const scalar U_overall = 1.0 / (R_film + R_wall + R_cool);
    const scalar dT_overall = Tsat - T_cool;             // condensing side is iso-T
    const scalar Q_UAdT_W = U_overall * area * dT_overall;

    // ---- SEE (verbosity >= 2) -------------------------------------------
    if (verbosity >= 2)
    {
        std::cout << "\n===========  PhaseChanger (geometry -> film condensation)  ==========\n"
                  << std::fixed
                  << "  Condensation model:  " << pc->type() << "   ["
                  << pc->validityWindow() << "]\n"
                  << "  Orientation:         " << orientation
                  << "   (char length = " << std::setprecision(4) << charLength
                  << " m)\n"
                  << "  Area (outside):      " << std::setprecision(4) << area
                  << " m^2   (" << nTubes << " x  pi D L)\n"
                  << "  Tsat(P_out):         " << std::setprecision(3) << Tsat
                  << " K  ( " << (Tsat - 273.15) << " degC )" << TsatWords(thermo, z) << "\n"
                  << "  h_fg @ Tsat:         " << std::setprecision(1)
                  << (h_fg_mass / 1000.0) << " kJ/kg\n"
                  << "  -- wall-temperature iteration (q_cond == q_cool) --\n"
                  << "      it      T_wall      dT_film     h_cond       residual\n";
        for (const auto& r : trace)
            std::cout << "     " << std::setw(3) << r.it
                      << "   " << std::setprecision(3) << std::setw(9) << r.T_wall
                      << "   " << std::setw(9) << r.dT_film
                      << "   " << std::setprecision(1) << std::setw(9) << r.h_cond
                      << "   " << std::scientific << std::setprecision(3)
                      << std::setw(11) << r.residual << std::fixed << "\n";
        std::cout << "     CONVERGED: T_wall = " << std::setprecision(3) << T_wall
                  << " K,  dT_film = " << dT_film << " K\n"
                  << "  Condensing film:     h = " << std::setprecision(1) << h_cond
                  << " W/(m^2.K),  Re_film = " << std::setprecision(2)
                  << film.Re_film << "  (" << film.regime << ")\n";
        if (!film.valid)
            std::cout << "     WARN: " << film.validityNote << "\n";
        std::cout << "  Coolant side:        T_in = " << std::setprecision(3)
                  << T_cool << " K,  h = " << std::setprecision(1) << h_cool
                  << " W/(m^2.K)\n"
                  << "  Resistances (outside area, m^2.K/W):\n"
                  << "     R_film = " << std::scientific << std::setprecision(3)
                  << R_film << ",  R_wall = " << R_wall
                  << ",  R_coolant = " << R_cool << "\n"
                  << "     controlling resistance: " << controlling << "\n"
                  << std::fixed
                  << "  DUTY (result):       " << std::setprecision(4) << Q_kW
                  << " kW   (- = heat removed by condensation)\n"
                  << "     cross-check U*A*dT = " << std::setprecision(4)
                  << (Q_UAdT_W / 1000.0) << " kW  (U = " << std::setprecision(1)
                  << U_overall << " W/(m^2.K), dT = " << std::setprecision(2)
                  << dT_overall << " K)\n"
                  << "  Outlet:              T_out = " << std::setprecision(3)
                  << T_out << " K,  vf_out = " << std::setprecision(5) << vf_out
                  << "\n"
                  << "=====================================================================\n\n";
    }

    // ---- Produced stream -------------------------------------------------
    produced_.clear();
    ProcessStream out;
    out.name = "out";
    out.F = F; out.T = T_out; out.P = P_out; out.z = z; out.vf = vf_out;
    out.phasePinned = vf_out > 1.0e-9 && vf_out < 1.0 - 1.0e-9   // a pure
                   && flashState::soleComponent(z).has_value();  // plateau
    produced_.push_back(out);

    // ---- KPIs ------------------------------------------------------------
    kpis_.clear();
    kpis_["Q"]                = Q_W;
    kpis_["Q_kW"]             = Q_kW;
    kpis_["T_in"]             = T_in;
    kpis_["T_out"]            = T_out;
    kpis_["Tsat"]             = Tsat;
    kpis_["T_wall"]           = T_wall;
    kpis_["dT_film"]          = dT_film;
    kpis_["h_condensation"]   = h_cond;
    kpis_["Re_film"]          = film.Re_film;
    kpis_["R_film"]           = R_film;
    kpis_["R_wall"]           = R_wall;
    kpis_["R_coolant"]        = R_cool;
    // controllingResistance numeric code: 0 = condensing film, 1 = coolant, 2 = wall.
    kpis_["controllingResistanceCode"] =
          (controlling == "condensing film") ? 0.0
        : (controlling == "coolant-side")    ? 1.0 : 2.0;
    kpis_["area"]             = area;
    kpis_["vf_out"]           = vf_out;
    kpis_["T_utility_in"]     = T_cool;      // coolant inlet T: no outlet colder
    kpis_["Q_capacity_kW"]    = Q_capacity_W / 1000.0;
    kpis_["vf_in"]            = 1.0;   // geometry mode condenses a vapour feed
    kpis_["F"]                = F;
    kpis_["P"]                = P_out;
    kpis_["U_overall"]        = U_overall;
    kpis_["Q_UAdT_kW"]        = Q_UAdT_W / 1000.0;

    reportDiscard(scDiscarded, verbosity);
    return 0;
}

// ===========================================================================
//  model geometry + boiling{}  --  Rohsenow nucleate flux -> duty, Zuber CHF
// ===========================================================================
//
//  A heated SURFACE (the wall outside-fed by a heating medium) boils a
//  saturated pool.  The duty EMERGES from the nucleate-boiling flux, exactly
//  as a real reboiler's does -- but the nucleate flux is +/-100% uncertain
//  (C_sf is surface-finish lab data), so the design is governed by the RELIABLE
//  Zuber CHF ceiling, and a design above CHF is HARD-REFUSED (burnout).
//
//  RE-DERIVED root-find (NOT the condensation bracket -- the physics is
//  inverted: boiling super-heats, condensation sub-cools, and q_boil is the
//  CUBE of the wall superheat, a convex INCREASING limb):
//
//      f(T_surface) = q_boil(dT_excess)  -  q_heat(T_medium - T_surface) = 0
//      dT_excess    = T_surface - Tsat          (the wall superheat)
//      q_boil       = Rohsenow nucleate flux ~ dT_excess^3   (increasing+convex)
//      q_heat       = U_rest (T_medium - T_surface)          (decreasing)
//   -> f is monotone INCREASING in T_surface with a single root in
//      (Tsat, T_medium); newton1D bracketed there, maxStep capped at the span
//      (a pure Newton overshoots the cubic limb).
//
//  References: Rohsenow (1952); Zuber (1959) CHF; Incropera & DeWitt Ch.10
//  (Table 10.1 C_sf, the nucleate worked example, the CHF anchor).
//
int PhaseChanger::solveBoilingGeometry(const DictPtr& operDict,
                                       const ThermoPackage& thermo,
                                       int verbosity,
                                       scalar F, scalar T_in, scalar P_in,
                                       scalar P_out, const sVector& z,
                                       scalar H_inDeclared)
{
    const std::size_t n = thermo.n();

    if (!operDict->found("geometry"))
        throw std::runtime_error("phaseChanger(geometry,boiling): a "
            "`geometry { ... }` block is required (orientation, tubeOD, tubeL, "
            "nTubes, wall).");
    if (!operDict->found("heatingMedium"))
        throw std::runtime_error("phaseChanger(geometry,boiling): a "
            "`heatingMedium { T_in; h; }` block is required (the hot-side "
            "temperature and film coefficient -- the sign-flipped twin of the "
            "condenser's coolant{}).");

    auto g    = operDict->subDict("geometry");
    auto boil = operDict->subDict("boiling");
    auto heat = operDict->subDict("heatingMedium");

    // -- geometry (mirrors the condensation reader) -------------------------
    const std::string orientation =
        g->lookupWordOrDefault("orientation", "horizontalTube");
    const bool horiz = (orientation == "horizontalTube");

    scalar charLength = 0.0, tubeOD = 0.0, tubeID = 0.0, tubeL = 0.0;
    const int nTubes = g->lookupCountOrDefault("nTubes", 1);
    if (horiz)
    {
        tubeOD = g->lookupScalar("tubeOD", Dims::length);
        charLength = tubeOD;
        tubeL = g->lookupScalar("tubeL", Dims::length);
        if (g->found("tubeID")) tubeID = g->lookupScalar("tubeID", Dims::length);
        else if (g->found("wallThickness"))
            tubeID = tubeOD - 2.0 * g->lookupScalar("wallThickness", Dims::length);
        else tubeID = tubeOD;
    }
    else
    {
        charLength = g->found("charLength")
            ? g->lookupScalar("charLength", Dims::length)
            : g->lookupScalar("tubeL", Dims::length);
        tubeL = charLength;
        if (g->found("tubeOD")) tubeOD = g->lookupScalar("tubeOD", Dims::length);
        if (g->found("tubeID")) tubeID = g->lookupScalar("tubeID", Dims::length);
        else if (tubeOD > 0.0 && g->found("wallThickness"))
            tubeID = tubeOD - 2.0 * g->lookupScalar("wallThickness", Dims::length);
    }
    if (charLength <= 0.0 || tubeL <= 0.0 || nTubes <= 0)
        throw std::runtime_error("phaseChanger(geometry,boiling): need "
            "charLength/tubeOD > 0, tubeL > 0, nTubes > 0.");

    scalar area = 0.0;
    if (horiz || tubeOD > 0.0)
        area = M_PI * tubeOD * tubeL * static_cast<scalar>(nTubes);
    else
    {
        const scalar w = g->lookupScalarOrDefault("plateWidth", 1.0);
        area = w * charLength * static_cast<scalar>(nTubes);
    }
    if (area <= 0.0)
        throw std::runtime_error("phaseChanger(geometry,boiling): computed "
            "area <= 0 (give tubeOD for a tube, or plateWidth for a plate).");

    // Wall conductivity + outside-area resistance (same idiom as condensation).
    scalar k_wall = 0.0;
    if (g->found("wallK")) k_wall = g->lookupScalar("wallK");
    else if (g->found("wall"))
    {
        const std::string mat = g->lookupWord("wall");
        k_wall = MaterialRegistry::byName(mat).thermalConductivity;
        if (k_wall <= 0.0)
            throw std::runtime_error("phaseChanger(geometry,boiling): material '"
                + mat + "' carries no thermalConductivity -- add it to "
                "data/standards/assets/" + mat + ".dat or give `wallK`.");
    }
    else throw std::runtime_error("phaseChanger(geometry,boiling): give `wallK` "
        "or `wall <material>;` in the geometry block.");

    scalar R_wall = 0.0;
    if (tubeOD > 0.0 && tubeID > 0.0 && tubeID < tubeOD)
    {
        const scalar r_o = 0.5 * tubeOD, r_i = 0.5 * tubeID;
        R_wall = r_o * std::log(r_o / r_i) / k_wall;
    }
    else if (g->found("wallThickness"))
        R_wall = g->lookupScalar("wallThickness", Dims::length) / k_wall;

    // -- heating medium (the sign-flipped twin of coolant{}) ----------------
    const scalar T_med = heat->lookupScalar("T_in", Dims::temperature);
    const scalar h_med = heat->lookupScalar("h", Dims::heatTransfer_h);
    if (h_med <= 0.0)
        throw std::runtime_error("phaseChanger(geometry,boiling): heatingMedium "
            "`h` must be > 0.");
    const scalar R_med  = 1.0 / h_med;
    const scalar U_rest = 1.0 / (R_med + R_wall);    // everything but the boiling

    // -- boiling model + the REFUSAL-TO-DEFAULT C_sf / citation -------------
    const std::string boilModel = boil->lookupWordOrDefault("model", "Rohsenow");
    // Citation is MANDATORY (provenance for the surface-finish C_sf) -- the
    // correlation cannot check a string, so the caller enforces it here.
    if (!boil->found("citation"))
        throw std::runtime_error(
            "phaseChanger(geometry,boiling): boiling{} needs a `citation \"...\";`"
            " -- the surface-fluid C_sf is surface-finish lab data (+/-100%), so"
            " its source MUST be stated; e.g. citation \"Incropera & DeWitt Tab"
            " 10.1, water-copper polished\";");
    const std::string citation = boil->lookupWord("citation");
    // C_sf: REFUSE if absent (no default).  Read raw (dimensionless).
    if (!boil->found("Csf"))
        throw std::runtime_error(
            "Rohsenow nucleate boiling needs a surface-fluid C_sf (no default --"
            " it is surface-finish lab data, +/-100%); supply `Csf <value>;` and"
            " a `citation \"...\";` in the boiling{} block; e.g. water-copper"
            " Csf 0.013 from Incropera & DeWitt Table 10.1.");
    const scalar C_sf = boil->lookupScalar("Csf");
    // Prandtl exponent s: 1.0 water / 1.7 others (the case states it).
    const scalar s_exp = boil->lookupScalarOrDefault("s", 1.0);

    PhaseChangeHTC::registerBuiltins();   // idempotent
    auto boilHTC = PhaseChangeHTC::New(boilModel);
    auto chfHTC  = PhaseChangeHTC::New("ZuberCHF");

    // -- saturation + latent heat (the existing idioms) ---------------------
    const std::optional<scalar> TsatOpt = saturationT(thermo, P_out, z);
    if (!TsatOpt)
        throw std::runtime_error("phaseChanger(geometry,boiling): boiling "
            "needs a saturation temperature, and "
            + noDomeSentence(thermo, z, P_out) + " (DEV.md 4c C256).");
    const scalar Tsat = *TsatOpt;
    if (T_med <= Tsat)
        throw std::runtime_error("phaseChanger(geometry,boiling): heatingMedium "
            "T_in (" + std::to_string(T_med) + " K) is not above Tsat (" +
            std::to_string(Tsat) + " K) -- no boiling driving force.");

    // Surface tension at Tsat (MANDATORY for boiling -- both Rohsenow & Zuber).
    if (!thermo.hasSurfaceTension() && thermo.pureFluidSelections().empty())
        throw std::runtime_error("phaseChanger(geometry,boiling): boiling needs "
            "surface tension sigma -- add `transport { surfaceTension { model "
            "BrockBird; } }` to the thermoPackage, or flag a pure-fluid kernel "
            "(IF97 supplies sigma via IAPWS R1-76).");
    const scalar sigma = liquidProperty::evaluate(thermo, liquidProperty::Property::surfaceTension, Tsat, P_out, z).value;

    // Molar mass + latent heat per kg (same idiom as condensation).
    scalar Mbar = 0.0;
    for (std::size_t i = 0; i < n; ++i)
        if (z[i] > 0.0) Mbar += z[i] * thermo.comp(i).MW();
    if (Mbar <= 0.0)
        throw std::runtime_error("phaseChanger(geometry,boiling): empty composition.");
    const scalar M_kg_per_mol = Mbar / 1000.0;
    scalar h_fg_mass = 0.0;
    {
        const scalar eps  = 1.0e-4;
        const scalar h_lo = thermo.H_stream_formation(Tsat, P_out, eps,       z);
        const scalar h_hi = thermo.H_stream_formation(Tsat, P_out, 1.0 - eps, z);
        const scalar latent_molar = (h_hi - h_lo) / (1.0 - 2.0 * eps);
        h_fg_mass = latent_molar / M_kg_per_mol;
    }

    // Saturated densities at Tsat.  The pure-fluid (IF97) density route resolves
    // its region from (T,P) and is PHASE-BLIND -- exactly ON the saturation line
    // (T = Tsat, P = Psat) both phases would read the same region.  Nudge a
    // hair off the line to land on the correct branch: rho_v just ABOVE Tsat
    // (region 2, vapour), rho_l just BELOW (region 1, liquid).  The generic
    // (non-pure-fluid) route honours the DensityPhase argument and is unaffected
    // by the +/-eps.  (Same idiom as the dome-aware H_stream eps-step.)
    const scalar dTsat = 0.05;   // 50 mK off the line -- enough to switch region
    const scalar rho_v = thermo.density(Tsat + dTsat, P_out, z, DensityPhase::Vapour);
    const scalar rho_l = liquidProperty::evaluate(thermo, liquidProperty::Property::density, Tsat - dTsat, P_out, z).value;

    // Liquid film properties just below Tsat (saturated liquid -- pool boiling).
    const scalar mu_l     = liquidProperty::evaluate(thermo, liquidProperty::Property::viscosity, Tsat - dTsat, P_out, z).value;
    const scalar lambda_l = liquidProperty::evaluate(thermo, liquidProperty::Property::thermalConductivity, Tsat - dTsat, P_out, z).value;
    // Liquid mass-cp at Tsat.  Prefer the pure-fluid kernel (IF97 cp_molar on
    // the saturated-liquid line) when the dominant component is flagged; else
    // the component cpLiquid model.  cp_l is LOAD-BEARING for Rohsenow (the
    // cube of cp_l dT_excess) -- a zero cp would silently zero the flux, so
    // refuse loudly if neither source is available.
    scalar cp_l = 0.0;
    {
        const std::size_t dom = dominantIndex(thermo, z);
        if (thermo.hasPureFluid(dom)
            && ThermoPackage::isEffectivelyPure(z, dom))
        {
            // Saturated-LIQUID cp: evaluate just below Tsat (region 1), since
            // exactly on the line the IF97 region is ambiguous.
            const scalar T_liq = Tsat - dTsat;
            const scalar p_sat = thermo.pureFluid(dom).p_sat(T_liq);
            cp_l = thermo.pureFluid(dom).cp_molar(T_liq, p_sat) / M_kg_per_mol;
        }
        else
        {
            scalar cp_molar = 0.0;
            for (std::size_t i = 0; i < n; ++i)
                if (thermo.comp(i).hasCpLiquid())
                    cp_molar += z[i] * thermo.comp(i).cpLiquid().Cp(Tsat);
            cp_l = (M_kg_per_mol > 0.0) ? cp_molar / M_kg_per_mol : 0.0;
        }
    }
    if (cp_l <= 0.0)
        throw std::runtime_error("phaseChanger(geometry,boiling): liquid cp is "
            "unavailable (need a cpLiquid model in the component .dat, or a "
            "pure-fluid kernel) -- Rohsenow's q ~ (cp_l dT_excess)^3 needs it.");

    // A boiling context at a trial surface temperature.
    auto boilCtx = [&](scalar T_surface) -> PhaseChangeContext
    {
        PhaseChangeContext ctx;
        ctx.orientation = orientation;
        ctx.charLength  = charLength;
        ctx.gravity     = 9.81;
        ctx.rho_l       = rho_l;
        ctx.rho_v       = rho_v;
        ctx.lambda_l    = lambda_l;
        ctx.mu_l        = mu_l;
        ctx.cp_l        = cp_l;
        ctx.h_fg        = h_fg_mass;
        ctx.sigma       = sigma;
        ctx.dT_excess   = T_surface - Tsat;   // the wall superheat (NOT dT_film)
        ctx.C_sf        = C_sf;
        ctx.n_exp       = s_exp;
        return ctx;
    };

    auto q_boil_at = [&](scalar T_surface) -> scalar
    {
        return boilHTC->evaluate(boilCtx(T_surface)).q_flux;
    };

    // -- Zuber CHF (constant -- no dT dependence) ---------------------------
    const scalar q_CHF = chfHTC->evaluate(boilCtx(Tsat + 1.0)).q_CHF;

    // -- surface-T inner iteration: q_boil(dT_excess) == q_heat -------------
    //   f(T_surface) = q_boil - U_rest (T_med - T_surface), INCREASING + convex
    auto fsurf = [&](scalar T_surface) -> scalar
    {
        const scalar q_b = q_boil_at(T_surface);
        const scalar q_h = U_rest * (T_med - T_surface);
        return q_b - q_h;
    };
    auto dfsurf = [&](scalar T_surface)
    {
        const scalar dT = 0.05;
        scalar lo = std::max(Tsat + 1.0e-4, T_surface - dT);
        scalar hi = std::min(T_med - 1.0e-4, T_surface + dT);
        return (fsurf(hi) - fsurf(lo)) / (hi - lo);
    };

    struct IterRow { int it; scalar T_surface, dT_excess, q_boil, residual; };
    std::vector<IterRow> trace;
    solver::NROptions o;
    o.tolerance = 1.0e-3;            // residual is a heat flux [W/m^2]
    o.maxIter   = 80;
    o.lower     = Tsat  + 1.0e-3;
    o.upper     = T_med - 1.0e-3;
    o.bracket   = true;
    o.monotoneIncreasing = true;    // q_boil rises (cube), q_heat falls -> f up
    o.maxStep   = (T_med - Tsat);   // cap: pure Newton overshoots the cubic limb
    o.onIter = [&](const solver::NRTrace& tr)
    {
        recordResidual(std::abs(tr.f));
        trace.push_back({tr.iteration, tr.x, tr.x - Tsat,
                         q_boil_at(tr.x), tr.f});
    };

    const scalar Ts0 = Tsat + 0.25 * (T_med - Tsat);   // a low-superheat start
    auto rsurf = solver::newton1D(fsurf, dfsurf, Ts0, o);
    if (!rsurf.converged)
        throw std::runtime_error("phaseChanger(geometry,boiling): surface-"
            "temperature iteration did not converge (check heatingMedium "
            "T_in/h vs Tsat).");

    const scalar T_surface = rsurf.x;
    const scalar dT_excess = T_surface - Tsat;
    const PhaseChangeResult boilRes = boilHTC->evaluate(boilCtx(T_surface));
    const scalar q_nucleate = boilRes.q_flux;
    const scalar margin     = (q_CHF > 0.0) ? q_nucleate / q_CHF : 0.0;

    // The +/-100% scatter band [q/2, 2q] (C_sf +/-25% cubed).
    const scalar q_lo = 0.5 * q_nucleate;
    const scalar q_hi = 2.0 * q_nucleate;

    // -- HARD-REFUSE above CHF (burnout) -- ModelBoundaryAudit refuse style --
    if (q_nucleate >= q_CHF)
        throw std::runtime_error(
            "phaseChanger(geometry,boiling): design flux q''=" +
            std::to_string(q_nucleate / 1.0e6) + " MW/m^2 exceeds Zuber CHF "
            "q''_max=" + std::to_string(q_CHF / 1.0e6) + " MW/m^2 by " +
            std::to_string((margin - 1.0) * 100.0) + "% -- BURNOUT; a pool "
            "boiler cannot operate above CHF; reduce dT_excess, area, or "
            "heating-medium T.");

    // -- duty (the RESULT) from the converged nucleate flux ----------------
    const scalar Q_boil_W = q_nucleate * area;       // > 0 added to the pool

    // -- outlet = the dome-flash at duty +Q (boiling adds heat) ------------
    std::string scDiscarded;     // a supercritical split, discarded (said once)
    auto flashAt = [&](scalar T) -> FlashSolution
    {
        FlashInput in; in.F = 1.0; in.T = T; in.P = P_out; in.z = z;
        return resolveAt(in, thermo, scDiscarded);
    };
    scalar H_in;
    {
        FlashInput fin; fin.F = 1.0; fin.T = T_in; fin.P = P_in; fin.z = z;
        FlashSolution fsol = resolveAt(fin, thermo, scDiscarded);
        H_in = streamEnthalpy(thermo, fsol, T_in, P_in, z);
        if (std::isfinite(H_inDeclared))   // a declared phase is its state
            H_in = H_inDeclared;
    }
    const scalar F_mol_s   = F * 1000.0;
    const scalar Q_per_mol = +Q_boil_W / F_mol_s;    // heat ADDED > 0
    const scalar H_target  = H_in + Q_per_mol;
    scalar Q_capacity_W = 0.0;   // published: the phase's whole capacity
    {
        //  Capacity = everything up to the SATURATED VAPOUR at Tsat
        //  (preheat + latent); see refuseExhaustedPhase.
        scalar h_sat_vap;
        const std::size_t di = dominantIndex(thermo, z);
        if (ThermoPackage::isEffectivelyPure(z, di))
            h_sat_vap = flashState::pureSaturationLegs(Tsat, P_out, z, thermo).hVapour;
        else
        {
            const scalar eps = 1.0e-4;
            const scalar h_lo = thermo.H_stream_formation(Tsat, P_out, eps, z);
            const scalar h_hi = thermo.H_stream_formation(Tsat, P_out, 1.0 - eps, z);
            h_sat_vap = h_hi + eps * (h_hi - h_lo) / (1.0 - 2.0 * eps);
        }
        Q_capacity_W = std::max<scalar>(0.0, F_mol_s * (h_sat_vap - H_in));
        refuseExhaustedPhase("geometry,boiling", "boiling to saturated vapour",
            Q_boil_W, Q_capacity_W, area,
            "heating medium",
            "Reduce the area (nTubes / tubeL / charLength) or raise the feed"
            " flow; to superheat the vapour use a heatExchanger with the"
            " heating medium as a stream, or a heater after this boiler.");
    }

    const std::size_t domIdx = dominantIndex(thermo, z);
    const bool pureDome = ThermoPackage::isEffectivelyPure(z, domIdx);

    scalar T_out = T_in, vf_out = 0.0, H_out = H_target;
    bool resolved = false;
    {
        //  The plateau's ends: one home, `flash/PureSaturationPlateau.H`
        //  (see the duty mode above for the extrapolation it replaced).
        const auto   legs = flashState::pureSaturationLegs(Tsat, P_out, z,
                                                           thermo);
        const scalar h_f  = legs.hLiquid;
        const scalar h_g  = legs.hVapour;
        if (pureDome && H_target >= h_f - 1.0e-3 && H_target <= h_g + 1.0e-3)
        {
            T_out  = Tsat;
            vf_out = std::clamp((H_target - h_f) / (h_g - h_f), 0.0, 1.0);
            H_out  = thermo.H_stream_formation(T_out, P_out, vf_out, z);
            resolved = true;
        }
    }
    if (!resolved)
    {
        auto f  = [&](scalar T) {
            return streamEnthalpy(thermo, flashAt(T), T, P_out, z) - H_target;
        };
        auto df = [&](scalar T) {
            const scalar dT = 0.25;
            return (f(T + dT) - f(T - dT)) / (2.0 * dT);
        };
        scalar T_floor = 150.0;
        if (thermo.hasPureFluid(domIdx) && pureDome) T_floor = 274.0;
        solver::NROptions of;
        of.tolerance = 1.0; of.maxIter = 60; of.lower = T_floor; of.upper = 1500.0;
        of.bracket = true; of.monotoneIncreasing = true; of.maxStep = 60.0;
        auto r = solver::newton1D(f, df, T_in, of);
        if (!r.converged)
            throw std::runtime_error("phaseChanger(geometry,boiling): outlet "
                "dome-flash did not converge.");
        T_out  = r.x;
        FlashSolution sol = flashAt(T_out);
        vf_out = std::clamp(sol.V_over_F, 0.0, 1.0);
        H_out  = streamEnthalpy(thermo, sol, T_out, P_out, z);
    }

    const scalar Q_W  = F_mol_s * (H_out - H_in);    // RESULT duty (signed +)
    const scalar Q_kW = Q_W / 1000.0;

    // ---- SEE (verbosity >= 2): CHF LEADING; superheat SPELLED OUT --------
    if (verbosity >= 2)
    {
        auto toMW = [](scalar q){ return q / 1.0e6; };
        std::cout << "\n===========  PhaseChanger (geometry -> pool boiling)  ==============\n"
                  << std::fixed
                  << "  -- boiling (pool, heated " << orientation << ") --\n"
                  << "  Tsat " << std::setprecision(1) << (Tsat - 273.15)
                  << " C   T_surface " << std::setprecision(1)
                  << (T_surface - 273.15) << " C   wall superheat dT_excess = "
                     "T_surface-Tsat = " << std::setprecision(1) << dT_excess
                  << " K\n"
                  << "  regime      " << boilRes.regime << "\n"
                  << "  q_CHF       " << std::setprecision(2) << toMW(q_CHF)
                  << " MW/m^2   [Zuber, RELIABLE +/-15%]   <- design ceiling\n"
                  << "  q_" << boilModel << "  " << std::setprecision(2)
                  << toMW(q_nucleate) << " MW/m^2   [INDICATIVE +/-100% : "
                  << boilModel << ", C_sf surface-finish lab data]\n"
                  << "  q scatter   [" << std::setprecision(2) << toMW(q_lo)
                  << ", " << toMW(q_hi) << "] MW/m^2   (C_sf +/-25% -> flux x2; "
                     "q ~ dT_excess^3 amplifies it)\n"
                  << "  CHF margin  q/q_CHF = " << std::setprecision(2) << margin
                  << "   " << (margin < 1.0 ? "SAFE (below burnout)"
                                            : "BURNOUT") << "\n"
                  << "  C_sf        " << std::setprecision(4) << C_sf
                  << "  [STUDENT-SUPPLIED; " << citation << "]\n"
                  << "  -- the cube: q ~ (dT_excess / C_sf)^3 -- a modest C_sf "
                     "error is amplified threefold --\n"
                  << "  Area (outside):      " << std::setprecision(4) << area
                  << " m^2   (" << nTubes << " x  pi D L)\n"
                  << "  h_fg @ Tsat:         " << std::setprecision(1)
                  << (h_fg_mass / 1000.0) << " kJ/kg\n"
                  << "  Heating medium:      T_in = " << std::setprecision(2)
                  << (T_med - 273.15) << " C,  h = " << std::setprecision(1)
                  << h_med << " W/(m^2.K)\n"
                  << "  -- surface-temperature iteration (q_boil == q_heat) --\n"
                  << "      it   T_surface     dT_excess     q_boil[MW/m2]   residual\n";
        for (const auto& r : trace)
            std::cout << "     " << std::setw(3) << r.it
                      << "   " << std::setprecision(2) << std::setw(9)
                      << (r.T_surface - 273.15)
                      << "   " << std::setw(9) << r.dT_excess
                      << "   " << std::setprecision(4) << std::setw(11)
                      << toMW(r.q_boil)
                      << "   " << std::scientific << std::setprecision(3)
                      << std::setw(11) << r.residual << std::fixed << "\n";
        std::cout << "  DUTY (result):       " << std::setprecision(4) << Q_kW
                  << " kW   (+ = heat added by boiling)\n"
                  << "  Outlet:              T_out = " << std::setprecision(3)
                  << T_out << " K,  vf_out = " << std::setprecision(5) << vf_out
                  << "\n"
                  << "=====================================================================\n\n";
    }

    // ---- Produced stream -------------------------------------------------
    produced_.clear();
    ProcessStream out;
    out.name = "out";
    out.F = F; out.T = T_out; out.P = P_out; out.z = z; out.vf = vf_out;
    out.phasePinned = vf_out > 1.0e-9 && vf_out < 1.0 - 1.0e-9   // a pure
                   && flashState::soleComponent(z).has_value();  // plateau
    produced_.push_back(out);

    // ---- KPIs ------------------------------------------------------------
    kpis_.clear();
    kpis_["Q"]            = Q_W;
    kpis_["Q_kW"]         = Q_kW;
    kpis_["T_in"]         = T_in;
    kpis_["T_out"]        = T_out;
    kpis_["Tsat"]         = Tsat;
    kpis_["T_surface"]    = T_surface;
    kpis_["dT_excess"]    = dT_excess;
    kpis_["q_nucleate"]   = q_nucleate;     // W/m^2
    kpis_["q_CHF"]        = q_CHF;          // W/m^2
    kpis_["chf_margin"]   = margin;
    // regime numeric code: 0 = nucleate (the only regime v1 reaches; film
    // boiling is refused via the CHF guard before it can occur).
    kpis_["regime"]       = 0.0;
    kpis_["area"]         = area;
    kpis_["vf_out"]       = vf_out;
    kpis_["T_utility_in"] = T_med;           // medium inlet T: no outlet hotter
    kpis_["Q_capacity_kW"] = Q_capacity_W / 1000.0;
    kpis_["vf_in"]        = 0.0;            // boiling mode boils a liquid feed
    kpis_["F"]            = F;
    kpis_["P"]            = P_out;

    reportDiscard(scDiscarded, verbosity);
    return 0;
}

} // namespace Choupo
