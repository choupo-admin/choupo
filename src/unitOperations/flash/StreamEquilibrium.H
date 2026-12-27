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
-------------------------------------------------------------------------------
File
    src/unitOperations/flash/StreamEquilibrium.H

Description
    ONE HOME for "what state is this stream actually in, and what does that
    state cost on the elements datum".

    R-E5 of `docs/design/tp-stream-energy-coherence.md` says the unit duty
    and the balance report must price a given stream identically -- resolved
    state for an unpinned stream, declared state for a pinned one, solid rung
    for any crystal.  It was implemented twice (the flash's duty block and
    `reporting/BalanceMath.H`), and the day after the two agreed, a THIRD
    surface was found disagreeing with both: the `heater` inverted its Q on a
    sensible Cp relation and wrote an outlet that, resolved at its own
    (T, P, z), was two-phase and cost 8x the declared duty (process02,
    827 % closure, 2026-08-09).  A rule enforced by repetition is a rule with
    an arity of three.

    So the two primitives live here, in `unitOperations` -- the lowest band
    that may call a flash:

      * `equilibriumAt(...)`  -- the constitution's unpinned reading.  An
        unpinned (T, P, z) MEANS its own equilibrium; a pinned stream keeps
        its declared reading and is not re-solved.  A package that refuses to
        resolve the state returns nothing and says so (never a crash, never a
        silent fall-back to the carried representation).

      * `hOfState(...)` -- the per-mole enthalpy of a resolved state on the
        elements datum: the phase blend at the equilibrium compositions, plus
        each crystallised mole moved from the apparent-liquid rung onto
        `h_formation(T, "solid")` (R-E3).

    `reporting/BalanceMath.H` and `unitOperations/heatTransfer/Heater.cpp`
    both read them; `applications/` never sees this header.
\*---------------------------------------------------------------------------*/

#pragma once

#include "thermo/phase/PurePhase.H"
#include "core/Advisory.H"
#include "thermo/PropertyDomainError.H"
#include "core/Dictionary.H"
#include "core/Types.H"
#include "streams/ProcessStream.H"
#include "thermo/ThermoPackage.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/PureSaturation.H"
#include "thermo/pureFluid/PureFluidModel.H"
#include "unitOperations/flash/IsothermalFlash.H"
#include "unitOperations/flash/PureSaturationPlateau.H"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <exception>
#include <iostream>
#include <limits>
#include <optional>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

namespace Choupo {
namespace flashState {

//  The equilibrium of (T, P, z) in `thermo`'s world, or nothing.
//
//  Returns nothing when:
//    * the stream is PINNED to a single phase (R-E2 -- a declaration is not
//      re-solved; a saturation-quality pin, 0 < vf < 1, IS resolvable);
//    * the package has no vapour phase (an LL-only world has nothing to
//      split against here);
//    * the flash did not converge;
//    * the package REFUSED the state -- announced, or captured in `deferTo`
//      when the caller evaluates the same state many times (a Newton on T)
//      and must announce once rather than once per iteration.
//
//  A CONVERGED SINGLE-PHASE answer is returned, not discarded: the caller
//  that must decide a stream's vapour fraction needs to know the resolution
//  said "all liquid" rather than "could not tell".
//  IS THERE A SATURATION STATE TO SPEAK OF AT ALL?
//
//  Above the highest pure critical temperature among the components PRESENT
//  there is no liquid and no dew point, so any statement of the form "this
//  stream is below its dew point" is not false -- it is not a statement.  Two
//  readers need this and they must not each invent it: the resolver below
//  (which discards an impossible two-phase root) and the energy report's
//  incipient-phase test (which would otherwise ACCUSE a correctly labelled
//  supercritical vapour, 2026-09-08 -- Vitor caught exactly that on
//  ammonia02's converter outlet at 839.6 K, where the highest Tc present is
//  ammonia's 405.5 K).
//
//  A component with no declared Tc does not vote: absence is not evidence.
//  If nothing present declares one, the answer is false and the caller
//  proceeds -- this rule never fires on ignorance.
inline bool aboveEveryCriticalT(scalar T, const sVector& z,
                                const ThermoPackage& thermo,
                                scalar* TcMaxOut = nullptr)
{
    scalar TcMax = 0.0;
    for (std::size_t i = 0; i < z.size() && i < thermo.n(); ++i)
        if (z[i] > 1.0e-12 && thermo.comp(i).Tc() > TcMax)
            TcMax = thermo.comp(i).Tc();
    if (TcMaxOut) *TcMaxOut = TcMax;
    return (TcMax > 0.0 && T > TcMax);
}

//  A TWO-PHASE ROOT ABOVE EVERY Tc IS NOT A SPLIT -- discard it, and SAY so.
//
//  The ONE home of the discard (2026-09-26).  `equilibriumAt` below had it
//  inline since 2026-09-08, which served every reader that resolves a stream
//  THROUGH this header -- the balance report, the heater, the exchanger, the
//  column, the evaporator, the conversion reactor, the model-boundary ledger.
//  `IsothermalFlash`'s duty does not: it re-resolves its feed through
//  `solveCore` directly (R-E1, with the unit's own phase set), so the report
//  discarded the root and the unit blended it -- two readers of one state
//  disagreeing about what counts as a phase.  Measured on
//  `ammoniaReactor04_kineticSizing`: the separator, fed at 844.86 K and 200 bar,
//  closed at 90.32 % and the whole plant residual, -22 274.7 kW (5.918 %),
//  was that one unit.
//
//  Returns the sentence when the root was discarded (the caller may print it
//  at its own site), nothing when `fs` is single-phase or the state is not
//  above every present component's Tc.  The advisory rides `AdvisoryLog`
//  under `category` / `locus`, or is handed to `deferTo` for a caller that
//  evaluates the same state many times.  Judges nothing about the case: it
//  says what was found and what was done.
//
//  `nameT`: whether the sentence quotes the temperature.  `AdvisoryLog`
//  dedups on the exact message, so a reader that resolves ONE accepted state
//  (the balance report) names T and gets one line; a reader re-solved on
//  every recycle pass and Jacobian perturbation (a unit's duty) must NOT, or
//  each trial T is a new entry -- measured: 18 lines for one fact in
//  ammoniaReactor04's caveat block on the first build.  Such a caller prints T
//  at its own site instead and puts the stream's identity in `locus`.
//  C467 (external review R-010, 2026-11-21): the discard is ROUTE-DEPENDENT.
//  The sentence "a correlation evaluated outside its window" is true for the
//  gamma-phi routes (Psat or a Henry H(T) extrapolated above Tc).  Under a
//  phi-phi package K = phi_L/phi_V from ONE cubic and neither correlation is
//  read; a converged split there can be real: a mixture's critical locus
//  normally lies between the pure Tc, but it CAN pass above the heavier
//  component's Tc (a strongly negative kij does it; IUPAC 1998, Bolz et al.,
//  Pure Appl. Chem. 70, 2233).  So the pure-Tc rule is kept for gamma-phi
//  and, under phi-phi, replaced by a judgement of the split itself: it stands
//  when neither phase sits on a cubic PSEUDO-root and it lowers G/nRT below
//  the best homogeneous root at (T, P, z).  `P` is in Pa, like FlashInput::P.
//  `why` receives the reason when the split is NOT kept (the G values, the
//  pseudo-root, or the exception), for the advisory.
inline bool phiPhiSplitLowersGibbs(const FlashSolution& fs,
                                   scalar               T,
                                   scalar               P,
                                   const sVector&       z,
                                   const ThermoPackage& thermo,
                                   std::string*         why = nullptr)
{
    const std::size_t n = z.size();
    if (fs.x.size() != n || fs.y.size() != n)
    {
        if (why) *why = "the split carries no phase compositions";
        return false;
    }
    try
    {
        if (thermo.eos().vapourRootIsPseudo(T, P, fs.y)
            || thermo.eos().liquidRootIsPseudo(T, P, fs.x))
        {
            if (why) *why = std::string("the ")
                + (thermo.eos().vapourRootIsPseudo(T, P, fs.y) ? "vapour" : "liquid")
                + " phase of the split sits on a cubic PSEUDO-root (no real root of"
                  " that kind exists there), so the split is not a physical one";
            return false;
        }
        auto gOf = [&](const sVector& c, const sVector& lnphi)
        {
            scalar g = 0.0;
            for (std::size_t i = 0; i < n; ++i)
                if (c[i] > 0.0) g += c[i] * (std::log(c[i]) + lnphi[i]);
            return g;
        };
        auto ln = [](sVector v)
        {
            for (auto& e : v) e = (e > 0.0) ? std::log(e) : 0.0;
            return v;
        };
        const sVector lnV_y = ln(thermo.eos().phi(T, P, fs.y));
        const sVector lnL_x = ln(thermo.eos().phiLiquid(T, P, fs.x));
        const scalar  b     = fs.V_over_F;
        const scalar  Gsplit = b * gOf(fs.y, lnV_y) + (1.0 - b) * gOf(fs.x, lnL_x);
        const scalar  Gvap = gOf(z, ln(thermo.eos().phi(T, P, z)));
        const scalar  Gliq = gOf(z, ln(thermo.eos().phiLiquid(T, P, z)));
        const scalar  Ghom = std::min(Gvap, Gliq);
        if (Gsplit < Ghom - 1.0e-9) return true;
        if (why)
        {
            std::ostringstream m;
            m << "the Gibbs-energy test does not keep it: G_split/nRT = " << Gsplit
              << " is not below the best homogeneous root G_hom/nRT = " << Ghom;
            *why = m.str();
        }
        return false;
    }
    catch (const std::exception& ex)
    {
        if (why) *why = std::string("the Gibbs-energy test could not be evaluated: ")
                        + ex.what();
        return false;
    }
}

inline std::optional<std::string>
supercriticalSplitDiscarded(const FlashSolution& fs,
                            scalar               T,
                            scalar               P,
                            const sVector&       z,
                            const ThermoPackage& thermo,
                            const std::string&   locus,
                            const char*          category,
                            std::string*         deferTo = nullptr,
                            bool                 nameT   = true)
{
    //  A SINGLE LIQUID ABOVE EVERY Tc IS THE SAME IMPOSSIBLE STATE (DEV.md 4c
    //  C256 (c), 2026-11-24).  Measured on ammonia02's feed-effluent exchanger:
    //  the cold outlet, every component above its Tc (669.8 K, 231 bar), is a gas
    //  -- until the CONTINUED NH3 vapour pressure is scaled by 10, which makes
    //  the dilute-solution (Henry) solutes' K collapse (K_N2 1.44 -> 0.0026,
    //  they are referred to the solvent's saturation) and the flash returns
    //  V/F = 0, "subcooled liquid" (the outlet then reads 619.0 K; K values measured in a
    //  scratch flash of that stream at 690 K).  A liquid root and a two-phase
    //  root above every Tc are one defect, a correlation read far outside its
    //  window, and have one remedy: discard it.  Restricted to the gamma-phi
    //  route (a phi-phi package judges its own roots), to a stream with no
    //  electrolyte speciation or organic liquid, and to a stream whose every
    //  present component declares a Tc -- a molten salt or a polymer has none,
    //  and absence is not evidence.
    const bool singleLiquid = (fs.V_over_F <= 1.0e-9) && !fs.threePhase
                              && !fs.liquidLiquid && !fs.speciation
                              && !fs.organicLiquid
                              && thermo.vleWorld() != "phiPhi";
    bool everyTcDeclared = true;
    if (singleLiquid)
        for (std::size_t i = 0; i < z.size() && i < thermo.n(); ++i)
            if (z[i] > 1.0e-12 && !(thermo.comp(i).Tc() > 0.0))
                everyTcDeclared = false;
    if (!(fs.V_over_F > 1.0e-9 && fs.V_over_F < 1.0 - 1.0e-9)
        && !(singleLiquid && everyTcDeclared))
        return std::nullopt;
    const bool liquidRoot = !(fs.V_over_F > 1.0e-9 && fs.V_over_F < 1.0 - 1.0e-9);
    scalar TcMax = 0.0;
    if (!aboveEveryCriticalT(T, z, thermo, &TcMax))
        return std::nullopt;
    //  phi-phi: the split is judged by Gibbs energy, not by the pure Tc.
    std::string phiWhy;
    const bool  phiPhiRoute = (thermo.vleWorld() == "phiPhi");
    if (phiPhiRoute && phiPhiSplitLowersGibbs(fs, T, P, z, thermo, &phiWhy))
        return std::nullopt;
    const std::string msg = phiPhiRoute
      ? std::string("resolved TWO-PHASE ")
        + (nameT ? "at T = " + std::to_string(T) + " K, which is"
                 : std::string("at a temperature"))
        + " above the highest critical temperature of any component present ("
        + std::to_string(TcMax) + " K) on a phi-phi package, and the split is"
          " DISCARDED: " + phiWhy + ".  A stream whose state nothing declares"
          " is the one fluid phase it can be, read on the vapour leg; a"
          " declared or produced state is priced as it is carried"
      :
        std::string(liquidRoot ? "resolved a single LIQUID phase " : "resolved TWO-PHASE ")
        + (nameT ? "at T = " + std::to_string(T) + " K, which is"
                 : std::string("at a temperature"))
        + " above the highest critical temperature of any"
          " component present (" + std::to_string(TcMax) + " K): no"
          " liquid can exist there, so the split is DISCARDED: a stream"
          " whose state nothing declares is the one fluid phase it can be,"
          " read on the vapour leg; a declared or produced state is"
          " priced as it is carried.  A root like"
          " this comes from a correlation evaluated far outside its"
          " declared window -- read the [henry] and [psat]"
          " extrapolation lines for this run";
    if (deferTo) *deferTo = msg;
    else AdvisoryLog::instance().add(category, "warning", locus, msg);
    return msg;
}

//  ---- THE SAME DISCARD, FOR A UNIT THAT SEARCHES ITS OWN OUTLET -----------
//
//  `equilibriumAt` answers for a stream that EXISTS: a discarded root leaves
//  the stream priced on the state it carries.  A unit searching for its
//  OUTLET has no carried state -- the flash IS the answer it will publish --
//  so the discarded root needs a replacement, and above every present
//  component's Tc there is one: the single fluid phase, on the vapour leg.
//  `phaseChanger` wrote exactly that on 2026-10-01 in its anonymous
//  namespace; the valve's and the adiabatic flash's outlet searches, the
//  pipe's inlet-regime test and the isothermal flash's own operating
//  resolution called `solveCore` bare and accepted the root (DEV.md §5,
//  2026-09-26, named not fixed; C34 wave 1).  Five callers of one rule, so it
//  lives here, beside the test it applies.
//
//  A THREE-phase answer is left alone (its `V_over_F` is a liquid fraction,
//  not a vapour one).  The sentence is DEFERRED into `discarded` (kept from
//  the first trial only): an outlet search evaluates many trial
//  temperatures, and the caller says it once, at its own site, through
//  `reportSupercriticalDiscard`.  Returns whether the root was discarded.
inline bool takeSupercriticalAsSinglePhase(FlashSolution&       fs,
                                           scalar               T,
                                           scalar               P,
                                           const sVector&       z,
                                           const ThermoPackage& thermo,
                                           std::string&         discarded)
{
    if (fs.threePhase) return false;
    const bool wasLiquid = !(fs.V_over_F > 1.0e-9);
    std::string said;
    if (!supercriticalSplitDiscarded(fs, T, P, z, thermo, "", "", &said,
                                     /*nameT=*/false))
        return false;
    fs.V_over_F = 1.0;
    fs.x        = z;
    fs.y        = z;
    fs.regime   = wasLiquid ? "single phase above every Tc (single-liquid root discarded)"
                            : "single phase above every Tc (two-phase root discarded)";
    //  Nothing of the impossible liquid may survive the discard.
    fs.speciation.reset();
    fs.organicLiquid.reset();
    if (discarded.empty()) discarded = said;
    return true;
}

//  `IsothermalFlash::solveCore` at `in`, with the discard above applied.
inline FlashSolution flashDiscardingSupercriticalSplit(const FlashInput&    in,
                                                       const ThermoPackage& thermo,
                                                       const FlashOptions&  opts,
                                                       std::string&         discarded)
{
    FlashSolution fs = IsothermalFlash::solveCore(in, thermo, opts);
    takeSupercriticalAsSinglePhase(fs, in.T, in.P, in.z, thermo, discarded);
    //  C1013: on a package that declares two liquids, the liquid of this
    //  answer may be two layers with another vapour beside them.
    if (opts.phaseSet == PhaseSet::VL) resolveTwoLiquids(fs, in, thermo);
    return fs;
}

//  Say a deferred discard ONCE: on `AdvisoryLog` (the end-of-run caveat
//  block) and, at verbosity >= 1, at the unit's own site as `[<category>]`.
inline void reportSupercriticalDiscard(const std::string& discarded,
                                       const char*        category,
                                       const std::string& locus,
                                       int                verbosity)
{
    if (discarded.empty()) return;
    AdvisoryLog::instance().add(category, "warning", locus, discarded);
    if (verbosity >= 1)
        std::cout << "  [" << category << "] " << discarded << "\n";
}

//  ---- WHICH PACKAGES HAVE A VAPOUR TO RESOLVE AGAINST (C776 S3c) ----------
//
//  A package has a vapour when it registers a phase of type `vapor` (the
//  two-phase and named-phase assemblies) OR when it registers no phase
//  object at all and still carries a vapour model (`hasVapourModel`): the
//  assembly that adopts a ready activity model and an EoS builds the K door
//  the flash uses, but no `Phase` objects.  Its volatile solvent has a vapour
//  all the same.  Until 2026-12-23 the second kind was read as "no vapour",
//  so every reader below priced it on the state it carried: a heater at
//  7.4 kPa took a boiling aqueous solution to 468.54 K as a liquid, silently.
//  A package that DECLARES its phases and declares none of type vapour (a
//  liquid-liquid or liquid-solid package) is left alone: that is a choice.
inline bool hasVapourToResolve(const ThermoPackage& thermo)
{
    if (!thermo.phasesOfType("vapor").empty()) return true;
    return thermo.nPhases() == 0 && thermo.hasVapourModel();
}

//  `beyondOut`: set, to the flash's own sentence (its regime: the last
//  accepted state and the package's refusal), when the state lies beyond
//  every state the package accepts (`FlashSolution::aboveAcceptedStates`);
//  cleared otherwise.  A caller SEARCHING for a temperature reads it as "the
//  answer is lower" (the heater does); a caller that leaves it null gets the
//  announced fall-back below.
inline std::optional<FlashSolution> equilibriumAt(scalar               T,
                                                  scalar               P,
                                                  const sVector&       z,
                                                  bool                 pinned,
                                                  scalar               vfCarried,
                                                  const ThermoPackage& thermo,
                                                  const std::string&   locus,
                                                  const char*          category,
                                                  std::string*         deferTo = nullptr,
                                                  const FlashOptions*  recipe  = nullptr,
                                                  bool*                discardedOut = nullptr,
                                                  std::string*         beyondOut = nullptr)
{
    if (beyondOut) beyondOut->clear();
    const bool resolvable = pinned
        ? (vfCarried > 1.0e-9 && vfCarried < 1.0 - 1.0e-9)
        : true;
    if (!resolvable)                  return std::nullopt;
    if (!hasVapourToResolve(thermo))  return std::nullopt;

    FlashInput fin; fin.F = 1.0; fin.T = T; fin.P = P; fin.z = z;
    //  `recipe`: the search the stream's CONSUMER resolves it with, when that
    //  search is richer than vapour-liquid -- a `phaseSet VLLE` flash
    //  (`IsothermalFlash::inletEquilibriumOptions`, C35 item 4).  Absent, the
    //  vapour-liquid default every reader applied before.
    FlashOptions fopts;
    if (recipe) fopts = *recipe;
    fopts.verbosity    = 0;
    fopts.residualSink = nullptr;
    FlashSolution fs;
    try
    {
        fs = IsothermalFlash::solveCore(fin, thermo, fopts);
    }
    catch (const std::exception& ex)
    {
        rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
        //  A STREAM WHOSE OWN EQUILIBRIUM THE PACKAGE WILL NOT RESOLVE still
        //  has a defined enthalpy under the state it carries -- and refusing
        //  outright would report NOTHING about a unit whose energy is
        //  perfectly computable (flash19's vapour outlet carries no Ca, so
        //  the reactive package refuses to speciate it at all).  The caller
        //  prices what the stream carries, and SAYS SO: an announced
        //  fall-back is a reading the student can check, a silent one is the
        //  crutch.
        const std::string msg =
            "priced on the state it CARRIES (vf = " + std::to_string(vfCarried)
            + "): its own equilibrium at (T, P, z) could not be resolved -- "
            + ex.what();
        if (deferTo) *deferTo = msg;
        else AdvisoryLog::instance().add(category, "info", locus, msg);
        return std::nullopt;
    }
    if (!fs.converged)
    {
        //  C776 S3b: the one-volatile route stopped at the package's edge
        //  (FlashSolution::aboveAcceptedStates).  The caller prices what the
        //  stream carries, as above, and that is SAID: this stream's
        //  equilibrium is not the state priced.
        if (fs.aboveAcceptedStates)
        {
            if (beyondOut) *beyondOut = fs.regime.empty()
                ? std::string("the state lies beyond the states the package accepts")
                : fs.regime;
            const std::string msg =
                "priced on the state it CARRIES (vf = " + std::to_string(vfCarried)
                + "): its own equilibrium at (T, P, z) lies beyond the states the"
                  " package accepts -- " + fs.regime;
            if (deferTo) *deferTo = msg;
            else AdvisoryLog::instance().add(category, "warning", locus, msg);
        }
        return std::nullopt;
    }

    //  ---- A LIQUID CANNOT EXIST ABOVE EVERY COMPONENT'S Tc ---------------
    //
    //  MEASURED, 2026-09-08: ammonia02's converter outlet -- 842.9 K, 200 bar,
    //  N2/H2/NH3/Ar -- resolves to V/F = 0.2589.  74 % LIQUID in a mixture
    //  whose highest pure critical temperature is ammonia's 405.5 K.  The
    //  K-values say why: K_H2 = 0.5396 and K_N2 = 0.7713, both below 1,
    //  because their Henry pairs are being read ~500 K past the windows their
    //  own records declare and van't Hoff carried that far collapses H(T) to
    //  5 % of the fitted value.  A correlation asked far outside its data can
    //  return a root that violates no equation and is physically impossible.
    //
    //  Nothing downstream could tell: the report priced the converter outlet
    //  on that split and misattributed 22 376 kW between the reactor and the
    //  feed-effluent exchanger, at exit 0.
    //
    //  The test is the strongest one available without a mixture critical
    //  locus: above the HIGHEST pure Tc among the components actually present
    //  there is no liquid.  A mixture's critical temperature can exceed a
    //  single component's, but it is bounded well below this -- the case that
    //  forced this rule sits 437 K past the maximum, not a few degrees.  A
    //  component with no declared Tc does not vote (absence is not evidence),
    //  and if NO present component declares one the test does not run.
    //
    //  What happens then: the SPLIT is discarded and the caller prices the
    //  state the stream carries, announced -- never a silent substitution.
    //
    //  THE DISCARD ITSELF LIVES ONE FUNCTION UP (`supercriticalSplitDiscarded`,
    //  2026-09-26): `IsothermalFlash`'s duty re-resolves its feed through
    //  `solveCore` directly and needed the SAME sentence, and the day it had
    //  its own copy of the test it had none -- ammoniaReactor04's separator
    //  accepted the root this block discards and the plant lost 22 274.7 kW.
    //  A three-phase or two-liquid answer (only a VLLE `recipe` returns
    //  one) carries a LIQUID fraction in `V_over_F`, which the discard would
    //  misread as a vapour fraction.  It is left alone, as
    //  `takeSupercriticalAsSinglePhase` leaves a three-phase answer alone.
    if (!fs.threePhase && !fs.liquidLiquid
        && supercriticalSplitDiscarded(fs, T, P, z, thermo, locus, category, deferTo))
    {
        if (discardedOut) *discardedOut = true;
        return std::nullopt;
    }
    //  C1013: a stream means its OWN equilibrium (R-E2), and on a package that
    //  declares a vapour and two liquids that may be two layers.  Asked here,
    //  where the units, the stream table and the energy report all resolve a
    //  stream, so the three read one state.  A `recipe` is a VLLE search
    //  already and answers it itself.
    if (fopts.phaseSet == PhaseSet::VL) resolveTwoLiquids(fs, fin, thermo);
    return fs;
}

//  ---- A PURE STREAM ON ITS OWN SATURATION CURVE IS NOT YET A STATE --------
//
//  DEV.md C36 item 1 (Vitor, 2026-10-05).  By Duhem's theorem a stream of
//  known component flows has two intensive degrees of freedom, and for a
//  MIXTURE (T, P) are those two (CLAUDE.md §3, "A STREAM IS FIXED BY TWO
//  VARIABLES").  For a PURE component they are not, exactly where it
//  matters: on its saturation curve T and P are ONE condition, and the
//  second variable -- which phase, how much of each -- is missing.
//
//  What the engine did with the missing word, measured on the C35 #4
//  regression: once the flash learned to skip absent components, a pure
//  undeclared stream at Tsat(P) was classified by the LAST DIGITS of T --
//  check_evaporator_chest_phase's fixture at Tsat(200 kPa) = 392.1781136 K
//  read as vapour, the same stream 0.008 K colder as liquid.  Nothing in the
//  case said which; the rounding did.
//
//  THE BAND, from the numerics and nothing else.  For a single component the
//  Rachford-Rice residual is RR(V) = (K - 1) / (1 + V (K - 1)), whose
//  magnitude over 0 <= V <= 1 is at most |K - 1| / min(1, K) ~ |ln K| near
//  K = 1.  So when |ln K| <= the flash's OWN convergence tolerance
//  (`FlashOptions::tolerance`, the flash `equilibriumAt` runs), EVERY vapour
//  fraction satisfies the criterion that flash accepts as converged: the
//  answer it returns is undetermined in its own terms.  That is the band --
//  no wider (a wider band is a modelling judgement, not a numerical fact,
//  and would refuse streams the flash decides cleanly), and stated in the
//  refusal in both forms, |ln K| and the equivalent |T - Tsat|.
//
//  Returns nothing -- the question has no meaning -- when the stream is not
//  pure (one present component), the package has no vapour phase, the
//  component is above its Tc, is a Henry solute (K = H/P has no saturation
//  curve without a solvent) or nonvolatile (K = 0), or its K does not move
//  with T (a single-root cubic gives K = phi_L/phi_V = 1 identically; that
//  is not a saturation curve, and the flash seeds past it with Wilson).
//  Never a crash: a package that refuses the K returns nothing here and the
//  stream goes on to be resolved and announced as before.
struct SaturationProximity
{
    std::size_t component = 0;   //  index of the one present component
    scalar      lnK       = 0.0; //  ln K at the stream's own (T, P)
    scalar      dlnKdT    = 0.0; //  slope of ln K along T at fixed P [1/K]
    scalar      Tsat      = 0.0; //  the package's Tsat(P) (PureSaturation.H)
    scalar      band      = 0.0; //  the |ln K| band: the flash's tolerance
};

inline scalar saturationBand() { return FlashOptions{}.tolerance; }

inline std::optional<SaturationProximity>
pureSaturationProximity(scalar               T,
                        scalar               P,
                        const sVector&       z,
                        const ThermoPackage& thermo)
{
    std::size_t idx = 0;
    int nPresent = 0;
    for (std::size_t i = 0; i < z.size() && i < thermo.n(); ++i)
        if (z[i] > 0.0) { ++nPresent; idx = i; }
    if (nPresent != 1)                        return std::nullopt;
    if (!hasVapourToResolve(thermo))          return std::nullopt;   // C776 S4
    if (thermo.isHenrySolute(idx))            return std::nullopt;
    if (thermo.isMixedHenrySolute(idx))       return std::nullopt;   // C729 S2
    if (aboveEveryCriticalT(T, z, thermo))    return std::nullopt;

    const scalar NaN = std::numeric_limits<scalar>::quiet_NaN();
    auto lnKat = [&](scalar Tq) -> scalar
    {
        const sVector K = thermo.Kvec(Tq, P, z, z);
        if (idx >= K.size() || !(K[idx] > 0.0) || !std::isfinite(K[idx]))
            return NaN;
        return std::log(K[idx]);
    };
    SaturationProximity sp;
    sp.component = idx;
    sp.band      = saturationBand();
    try
    {
        //  A central difference over +-1 mK: ln K is smooth there on every
        //  surface the corpus uses, and the slope only scales the T form of
        //  the band and the Tsat printed -- never the decision, which is
        //  taken on |ln K| itself.
        const scalar h = 1.0e-3;
        sp.lnK    = lnKat(T);
        //  FAR from the curve the decision is already taken: return before
        //  any evaluation away from the stream's own T.  The slope and Tsat
        //  below only serve the refusal's message, and a search of the curve
        //  can leave an extrapolation caveat in a run whose answer never used
        //  it (heatExchanger01, found by the C36 full regression).
        if (std::isfinite(sp.lnK) && std::fabs(sp.lnK) > sp.band)
        {
            sp.Tsat = NaN;
            return sp;
        }
        sp.dlnKdT = (lnKat(T + h) - lnKat(T - h)) / (2.0 * h);
        if (!std::isfinite(sp.lnK) || !std::isfinite(sp.dlnKdT)
            || std::fabs(sp.dlnKdT) < 1.0e-12)
            return std::nullopt;
        sp.Tsat = pureSaturationTemperature(thermo, idx, P).value.value_or(T);
    }
    catch (const std::exception&)
    {
        rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
        return std::nullopt;
    }
    return sp;
}

//  Tsat(P) of the one present component for a message, from the package's one
//  saturation relation; NaN when the package gives none.
inline scalar saturationTemperature(scalar P, const sVector& z,
                                    const ThermoPackage& thermo)
{
    std::size_t idx = 0;
    for (std::size_t i = 0; i < z.size() && i < thermo.n(); ++i)
        if (z[i] > 0.0) idx = i;
    try
    {
        return pureSaturationTemperature(thermo, idx, P)
            .value.value_or(std::numeric_limits<scalar>::quiet_NaN());
    }
    catch (const std::exception&) { rethrowHardRefusal(); }
    return std::numeric_limits<scalar>::quiet_NaN();
}

//  `%.<n>g` as a string (the refusal text of a wet pure stream).
inline std::string fmtG(scalar v, int digits)
{
    char b[64];
    std::snprintf(b, sizeof b, "%.*g", digits, v);
    return b;
}

//  A stream dict that carries a pure two-phase state: one component, 0 < vf
//  < 1, and either PINNED (authored) or PRODUCED (`authoredInlet` 0, absent
//  meaning authored, as `consumerSearchApplies` reads it).  Its quality, or
//  nothing.
//
//  For such a stream (T, P) sit on the saturation curve and do not fix the
//  split; the quality IS the state (CLAUDE.md §3).  A reader that resolves
//  the stream by a flash at (T, P, z) gets one side of the curve, chosen by
//  the last digits of T, and loses it -- so the one home that reads an
//  inlet's vapour fraction, `resolvedInletVaporFraction` (and
//  `resolveStreamThermalState` beside it), asks this first, for every unit
//  (DEV.md C37 item 1); a unit calls it directly only to PRICE its inlet at
//  the quality.  A produced stream carries its producer's answer, which for
//  a pure fluid inside the dome IS the state exactly as a pin is (a
//  condensing turbine's exhaust, a valve's flash outlet).
//
//  THE BAND CONDITION: a carried 0 < vf < 1 means something only ON the
//  saturation line, |ln K| <= the flash's tolerance at the stream's own
//  (T, P) (`pureSaturationProximity`).  Off it, a PRODUCED stream's quality
//  is stale (water at 400 K and 10 bar, Tsat 453 K, "half vapour" would be
//  priced as a plateau state and a cooling duty would raise T by 53 K): the
//  carried value is dropped, the old (T, P) route resolves the stream, and
//  the drop is announced.  A PINNED stream off the line is a declaration
//  that no pure fluid can satisfy: REFUSED by name.  Where no saturation
//  curve exists to test (the proximity is empty) the carried quality stands.
inline std::optional<scalar> pinnedPureQuality(const DictPtr&       streamDict,
                                               scalar               T,
                                               scalar               P,
                                               const sVector&       z,
                                               const ThermoPackage& thermo,
                                               const std::string&   locus)
{
    if (!streamDict) return std::nullopt;
    const bool pinned   =
        streamDict->lookupScalarOrDefault("phasePinned", 0.0) > 0.5;
    const bool produced =
        streamDict->lookupScalarOrDefault("authoredInlet", 1.0) < 0.5;
    if (!pinned && !produced) return std::nullopt;
    const scalar vf = streamDict->lookupScalarOrDefault("vf", 0.0);
    if (!(vf > 0.0 && vf < 1.0)) return std::nullopt;
    if (!soleComponent(z)) return std::nullopt;
    const auto sp = pureSaturationProximity(T, P, z, thermo);
    if (!sp || std::fabs(sp->lnK) <= sp->band) return vf;
    char buf[512];
    if (pinned)
    {
        //  Tsat is not computed far from the curve (see the early return in
        //  `pureSaturationProximity`), so the message finds it here.
        const scalar Tsat = saturationTemperature(P, z, thermo);
        std::size_t idx = 0;
        for (std::size_t i = 0; i < z.size() && i < thermo.n(); ++i)
            if (z[i] > 0.0) idx = i;
        const std::string cname  = thermo.comp(idx).name();
        const std::string method = thermo.pureFluidMethod(idx);
        const std::string source = method.empty()
            ? "the case's own K-value model" : method;
        //  The two-variable rule: a wet pure stream is T-or-P plus vf.
        std::string msg = "stream " + locus + " is OVER-SPECIFIED: a wet pure "
            "stream is fixed by TWO variables (P with the vapour fraction, or "
            "T with the vapour fraction), and it declares T, P and a vapour "
            "fraction (vaporFraction " + fmtG(vf, 6) + ") at T = "
            + fmtG(T, 10) + " K, P = " + fmtG(P, 10) + " Pa.  The saturation "
            "temperature at its P is Tsat(" + fmtG(P / 1.0e5, 6) + " bar) = "
            + fmtG(Tsat, 7) + " K (" + source + "); the declared T differs by "
            + fmtG(T - Tsat, 3) + " K (|ln K| = "
            + fmtG(std::fabs(sp->lnK), 3) + " > " + fmtG(sp->band, 1) + ").";
        if (cname == ThermoPackage::defaultAqueousSolvent()
            && std::fabs(P - 101325.0) < 1.0)
            msg += "  100 C (373.15 K) is not the boiling point of water at "
                   "1 atm on ITS-90: it is 99.97 C.";
        msg += "  Remedy: keep T, P and vaporFraction but write T = Tsat(P) "
               "on this package's own curve, T = " + fmtG(Tsat, 12)
            + " K at P = " + fmtG(P, 10) + " Pa (or obtain it from "
               "choupoProps `flashSpec` with pair PVF); the engine does not "
               "solve a missing T from vaporFraction when it reads a stream, "
               "so T must stay in the 0/ file.  For a single phase, drop "
               "`vaporFraction`.";
        throw std::runtime_error(msg);
    }
    std::snprintf(buf, sizeof buf,
        "stream %s carries vf=%.6g at T=%.10g K, P=%.10g Pa, which is OFF "
        "the saturation line (|ln K| = %.3e > %.0e): the carried quality is "
        "not a state of this pure fluid and is dropped; the stream is "
        "resolved at its own (T, P).",
        locus.c_str(), vf, T, P, std::fabs(sp->lnK), sp->band);
    AdvisoryLog::instance().add("model", "warning", locus, buf);
    return std::nullopt;
}

//  The refusal itself, or nothing.  `name` and `file` are for the message;
//  the caller decides WHICH streams are declarations (only an authored,
//  unpinned inlet is: a unit's outlet or a tear seed is the engine's own
//  answer, and "declare the phase" is not a remedy anyone can apply to it).
inline std::optional<std::string>
undeterminedSaturationRefusal(const std::string&   name,
                              const std::string&   file,
                              scalar               T,
                              scalar               P,
                              const sVector&       z,
                              const ThermoPackage& thermo)
{
    const auto sp = pureSaturationProximity(T, P, z, thermo);
    if (!sp || std::fabs(sp->lnK) > sp->band) return std::nullopt;
    char buf[640];
    std::snprintf(buf, sizeof buf,
        "stream '%s' (%s) is PURE %s declared by T and P alone, and that "
        "(T, P) lies ON its saturation curve: T = %.10g K against the "
        "package's own Tsat(P = %.10g Pa) = %.10g K, |ln K| = %.3e <= %.0e "
        "(the flash's own convergence tolerance; |T - Tsat| <= %.3e K here).",
        name.c_str(), file.c_str(), thermo.comp(sp->component).name().c_str(),
        T, P, sp->Tsat, std::fabs(sp->lnK), sp->band,
        sp->band / std::fabs(sp->dlnKdT));
    return std::string(buf)
        + "  On the saturation curve of a pure component (T, P) are ONE "
          "condition, not two: the Rachford-Rice residual meets the flash's "
          "tolerance at EVERY vapour fraction, so which phase this stream "
          "is in would be decided by the last digits of T, not by the case.  "
          "Say which state it is: `phase liquid;` (saturated liquid) or "
          "`phase gas;` (saturated vapour) -- or, for a wet stream, "
          "`vaporFraction q;` (the pure-component exception of the "
          "two-variable rule).  Record: "
          "docs/design/a-stream-is-fixed-by-two-variables.md";
}

//  The refusal of a whole run, from every offender collected first.  ONE
//  sentence for every binary that applies the rule (DEV.md C37 item 5): the
//  steady flowsheet (`Flowsheet::solve`, the global world and each unit's
//  own) and the time-integrated driver (`dynamicDriver`).  `who` prefixes
//  it ("" for choupoSolve, which has always refused unprefixed).
inline std::string undeterminedStreamsMessage(
    const std::vector<std::string>& undetermined,
    const std::string&              who = "")
{
    std::string msg = (who.empty() ? std::string() : who + ": ")
        + "UNDETERMINED STREAM STATE -- "
        + std::to_string(undetermined.size())
        + " authored stream(s) sit on a pure component's saturation "
          "curve with no phase declared:";
    for (const auto& u : undetermined) msg += "\n  * " + u;
    return msg;
}

//  ---- A DECLARED PHASE THAT ITS OWN (T, P) CONTRADICT (review TD-04) -----
//
//  The mirror of the rule above.  A PURE stream priced by a pure-fluid
//  formulation (`pureFluids { <c> { method ...; } }`) that DECLARES one
//  phase -- `phase liquid;` / `vaporFraction 0;`, or `phase gas;` /
//  `vaporFraction 1;` -- while its (T, P) lie on the OTHER side of its
//  saturation line by more than the band (`pureFluidSaturationBand`, 1e-6 of
//  p_sat(T)) is over-specified AND inconsistent: the stream functions price
//  it at (T, P), on the other branch, while a unit that holds the declared
//  phase priced the saturated state (TD-04: +40.65 kW left on the boundary of
//  a pump at 373.15 K, at exit 0).  The decision is `pureFluidPhaseState`'s
//  `farAcross`, the same one the phase-taking property calls read -- ONE
//  rule, not a second band.  Inside the band the pin decides (the saturated
//  state, C378); a T with no saturation line (at or above Tc, below the
//  triple point) is not judged.  Only the pure-fluid route has the band; any
//  other package is left as it was (its declared phase is honoured as before).
inline std::optional<std::string>
declaredPhaseBeyondBandRefusal(const std::string&   name,
                               const std::string&   file,
                               const ProcessStream& s,
                               const ThermoPackage& thermo)
{
    if (!s.phasePinned || !(s.vf <= 0.0 || s.vf >= 1.0)) return std::nullopt;
    const auto i = soleComponent(s.z);
    if (!i || *i >= thermo.n()) return std::nullopt;
    const PureFluidModel* m = thermo.pureFluidModel(*i);
    if (!m) return std::nullopt;
    const bool liquid = s.vf <= 0.0;
    const PureFluidPhaseState st = pureFluidPhaseState(*m, s.T, s.P, liquid);
    if (!st.farAcross) return std::nullopt;
    const scalar ps = m->p_sat(s.T);
    char buf[1400];
    std::snprintf(buf, sizeof buf,
        "stream '%s' (%s) is PURE %s on the pure-fluid formulation %s and "
        "DECLARES the %s phase (`%s` / `vaporFraction %d;`), but its T and P "
        "lie on the OTHER side of the saturation line, beyond the band: "
        "T = %.10g K, P = %.10g Pa, p_sat(T) = %.10g Pa, P/p_sat - 1 = "
        "%+.3e (the band is %.0e).  The stream is over-specified and "
        "inconsistent: the stream functions price it at (T, P), a %s, while a "
        "unit holding the declared phase would price the saturated %s.  Say "
        "one state: delete the phase word and let T and P decide (the stream "
        "is then a %s at T = %.10g K, P = %.10g Pa); or, if the saturated %s "
        "is meant, write `P %.10g Pa;` (p_sat(T), to the digits printed).",
        name.c_str(), file.c_str(), thermo.comp(*i).name().c_str(),
        m->type().c_str(), liquid ? "LIQUID" : "VAPOUR",
        liquid ? "phase liquid;" : "phase gas;", liquid ? 0 : 1,
        s.T, s.P, ps, s.P / ps - 1.0, pureFluidSaturationBand,
        liquid ? "vapour" : "compressed liquid", liquid ? "liquid" : "vapour",
        liquid ? "VAPOUR" : "LIQUID", s.T, s.P, liquid ? "liquid" : "vapour",
        ps);
    return std::string(buf);
}

//  ---- THE VERDICT ON ANY DECLARED PHASE: match, announced, opposite (C559 S1) ----
//
//  R-E2 honours a declared single phase (`phase gas;` / `phase liquid;`) as a
//  constrained, metastable reading.  It has no bound, and the pure-fluid
//  refusal above reaches only a pure stream on a `pureFluids{}` formulation.
//  This is the SAME question for every other stream, asked at the SAME home
//  and by the same stamp walk: what does the UNPINNED equilibrium of the
//  consuming world say at the stream's own (T, P, z)?
//
//    match      the equilibrium is the declared single phase (or the
//               question has no meaning: a pure stream within the
//               saturation band -- the pin decides --, above Tc, a Henry
//               solute, a split discarded above every Tc, an unconverged or
//               three-phase answer, or a pure stream the pure-fluid refusal
//               above already judges).  Silent.
//    announced  a mixture whose equilibrium is TWO-phase: the declaration is
//               a saturated or metastable reading.
//    opposite   the equilibrium is entirely the OTHER single phase.
//
//  S2: `opposite` is REFUSED (`judgeDeclaredPhase`), `announced` stays an
//  advisory row; in the second case the declaration is kept, no number moves.
struct DeclaredPhaseVerdict
{
    enum class Kind { match, announced, opposite };
    Kind        kind = Kind::match;
    std::string message;
};

inline DeclaredPhaseVerdict
declaredPhaseVerdict(const std::string&   name,
                     const std::string&   file,
                     const ProcessStream& s,
                     const ThermoPackage& thermo)
{
    using Kind = DeclaredPhaseVerdict::Kind;
    DeclaredPhaseVerdict out;
    if (!s.phasePinned || !(s.vf <= 0.0 || s.vf >= 1.0)) return out;
    //  C776 S4: NOT yet `hasVapourToResolve`.  Measured with it: six
    //  electrolyte evaporator tutorials are refused -- evaporator06-09 and
    //  thermoTest/model2_pitzer_evaporator author their heating steam
    //  `saturatedSteam130C` (`phase gas;`) at 401.6288333 K and 270 kPa,
    //  1.49 K below their own package's Tsat (403.116 K); evaporator11 its
    //  `steam` at 388.75 K and 178.66826 kPa, 1.08 K below 389.832 K.  This
    //  verdict never saw a package with no phase object.  The cases' data
    //  must be put right first (their numbers move); until then the verdict
    //  keeps the old test.
    if (!(s.F > 0.0) || thermo.phasesOfType("vapor").empty()) return out;
    const bool declaredLiquid = s.vf <= 0.0;
    const auto sole = soleComponent(s.z);
    if (sole && *sole < thermo.n() && thermo.pureFluidModel(*sole))
        return out;                         // judged by the refusal above

    //  The probe flash is a SIDE QUESTION, not a state the run publishes: what
    //  a property correlation announces while it answers (an Antoine read
    //  above Tc, say) is a trial, never a caveat about the answer.
    AdvisoryFrame probeFrame("declared-phase verdict", true);
    scalar eqVf = 0.0;
    std::string tsatNote;
    if (sole)
    {
        const auto sp = pureSaturationProximity(s.T, s.P, s.z, thermo);
        if (!sp)
        {
            //  NAMED LIMIT (C559 S2): where the package yields no K for a
            //  pure fluid below its critical T (electrolyteGammaPhi), the
            //  declared phase cannot be judged -- say so, once.
            if (!thermo.isHenrySolute(*sole) && !thermo.isMixedHenrySolute(*sole)
                && !aboveEveryCriticalT(s.T, s.z, thermo))
                AdvisoryLog::instance().add("model", "info",
                    "stream '" + name + "'",
                    "the declared phase of stream '" + name + "' (" + file
                    + ") is NOT JUDGED: the package of the consuming unit "
                      "yields no saturation line for this pure fluid, so a "
                      "declared phase cannot be checked against its (T, P) "
                      "here (a named limit, C559).");
            return out;
        }
        if (std::fabs(sp->lnK) <= sp->band) return out;         // pin decides
        const bool vapourAtTP = sp->lnK > 0.0;
        if (vapourAtTP == !declaredLiquid) return out;           // match
        eqVf = vapourAtTP ? 1.0 : 0.0;
        const scalar Tsat = saturationTemperature(s.P, s.z, thermo);
        if (std::isfinite(Tsat))
        {
            char tb[160];
            std::snprintf(tb, sizeof tb,
                " (this package's saturation temperature at this P is "
                "%.6g K, %.3g K away)", Tsat, std::fabs(s.T - Tsat));
            tsatNote = tb;
        }
        out.kind = Kind::opposite;
    }
    else
    {
        //  NAMED LIMIT (C559 S2): a species with NO liquid model that the
        //  stream carries (role gasData: ideal-gas data only) leaves the
        //  package no equilibrium to ask -- the K site reaches its Psat and
        //  refuses by name.  That refusal belongs to the UNIT that asks a
        //  liquid property of it (it names the unit); thrown from this
        //  probe it would name none, and would refuse a gas-phase reactor
        //  that asks no liquid property at all.  Not judged, said once.
        for (std::size_t i = 0; i < thermo.n() && i < s.z.size(); ++i)
            if (s.z[i] > 0.0 && thermo.components()[i].hasNoLiquidModel()
                && !thermo.pureFluidModel(i))
            {
                AdvisoryLog::instance().add("model", "info",
                    "stream '" + name + "'",
                    "the declared phase of stream '" + name + "' (" + file
                    + ") is NOT JUDGED: it carries '"
                    + thermo.components()[i].name() + "', a species with no "
                      "liquid model, so its package has no unpinned "
                      "equilibrium to check the declaration against (a named "
                      "limit, C559).");
                return out;
            }
        std::string defer;
        bool        discarded = false;
        const auto  fs = equilibriumAt(s.T, s.P, s.z, false, s.vf, thermo,
                                       "stream '" + name + "'", "model",
                                       &defer, nullptr, &discarded);
        if (!fs && !defer.empty())
        {
            //  NAMED LIMIT (C559 S2): the package will not resolve this
            //  stream's own equilibrium (electrolyteGammaPhi on a mixed-basis
            //  state), so the declared phase cannot be judged here.  Say so.
            AdvisoryLog::instance().add("model", "info",
                "stream '" + name + "'",
                "the declared phase of stream '" + name + "' (" + file
                + ") is NOT JUDGED: the package cannot resolve this stream's "
                  "own equilibrium at its (T, P, z) -- " + defer);
            return out;
        }
        if (!fs || discarded || fs->threePhase || fs->liquidLiquid) return out;
        eqVf = fs->V_over_F;
        if (eqVf <= 1.0e-9)
        {
            if (declaredLiquid) return out;
            out.kind = Kind::opposite;
        }
        else if (eqVf >= 1.0 - 1.0e-9)
        {
            if (!declaredLiquid) return out;
            out.kind = Kind::opposite;
        }
        else out.kind = Kind::announced;
    }
    char buf[1500];
    const char* eqWord = out.kind == Kind::opposite
        ? (eqVf >= 0.5 ? "entirely vapour" : "entirely liquid") : "two-phase";
    if (out.kind == Kind::opposite)
        std::snprintf(buf, sizeof buf,
            "stream '%s' (%s) declares the %s phase (`%s`), but the unpinned "
            "equilibrium of its own package at T = %.10g K, P = %.10g Pa says "
            "vapour fraction %.6g (%s)%s.  A declared single phase is a "
            "constrained, metastable reading (R-E2) only where the package "
            "also admits it; here the declaration is the OTHER single phase, "
            "so every unit would price a state the package says does not "
            "exist.  Say one state: delete the phase word and let T and P "
            "decide, or move T or P to the declared side.",
            name.c_str(), file.c_str(), declaredLiquid ? "LIQUID" : "VAPOUR",
            declaredLiquid ? "phase liquid;" : "phase gas;", s.T, s.P, eqVf,
            eqWord, tsatNote.c_str());
    else
        std::snprintf(buf, sizeof buf,
            "DECLARED PHASE IS METASTABLE AT ITS (T, P) -- stream '%s' (%s) "
            "declares the %s phase (`%s`), but the unpinned equilibrium of "
            "its own package at T = %.10g K, P = %.10g Pa says vapour "
            "fraction %.6g (%s).  The declaration is KEPT (a constrained, "
            "metastable single phase, R-E2) and the units price the state it "
            "names; delete the phase word to let T and P decide, or move T or "
            "P to the declared side.",
            name.c_str(), file.c_str(), declaredLiquid ? "LIQUID" : "VAPOUR",
            declaredLiquid ? "phase liquid;" : "phase gas;", s.T, s.P, eqVf,
            eqWord);
    out.message = buf;
    return out;
}

//  The ONE judgement of a declared phase (C559 S2): `opposite` is a REFUSAL
//  (the returned sentence, collected by the caller's stamp walk and thrown
//  with the others); `announced` is an advisory row once per stream and
//  sentence on `AdvisoryLog`, and nothing is returned.
//
//  NAMED LIMIT: under `electrolyteGammaPhi` the unpinned flash cannot be
//  asked for a mixed-basis state, so the verdict is `match` there (the
//  package cannot judge a declared phase); the first such stream says so once.
inline std::optional<std::string>
judgeDeclaredPhase(const std::string&   name,
                   const std::string&   file,
                   const ProcessStream& s,
                   const ThermoPackage& thermo,
                   const std::string&   suffix = "")
{
    const auto v = declaredPhaseVerdict(name, file, s, thermo);
    if (v.kind == DeclaredPhaseVerdict::Kind::match) return std::nullopt;
    if (v.kind == DeclaredPhaseVerdict::Kind::opposite)
        return v.message + suffix;
    AdvisoryLog::instance().add("model", "warning", "stream '" + name + "'",
                                v.message + suffix);
    return std::nullopt;
}

//  ---- A COMPUTED INLET ITS CONSUMER'S OWN WORLD PLACES ACROSS THE LINE ----
//
//  Review TD-17 (the coordinator's ruling): a unit that holds ONE phase of
//  its inlet -- the pump a liquid, the compressor and the turbine a vapour,
//  their declared acceptance -- REFUSES a computed pure inlet that its OWN
//  world places beyond the band on the other side of the saturation line,
//  because priced at (T, P), as every stream function of that world prices
//  it, it is the other phase.  It arises where a saturated state crosses a
//  model boundary: the producer put it on ITS line, the consumer's line is
//  elsewhere.  So the message names both worlds and the distance.  The
//  producer's world is stamped on the stream by the flowsheet
//  (`ProcessStream::producedInWorld`, from this function), the consumer's
//  is the package the unit is handed.

//  One line naming the world a pure stream is computed in at T: its
//  pure-fluid formulation and p_sat(T) there, or that it has none.
//
//  THE STAMP ASKS NOTHING THAT ANNOUNCES, AND NOTHING THAT MAY BE ABSENT.
//  It runs on EVERY outlet of EVERY unit, and its sentence is read only by
//  the refusal below, which fires only when the CONSUMER's world has a
//  pure-fluid formulation (and prints p_sat from THAT model).  So in a world
//  with no pure-fluid formulation the stamp says exactly that and evaluates
//  no saturation curve: the record's vapour-pressure correlation announces
//  an excursion outside its Trange (`VaporPressureModel::noteRange`), and
//  calling it here raised advisories about a p_sat the run never used
//  (measured: evaporator01_brine, water at 374.546 K); and a component with
//  no vapour-pressure model at all (a heat-transfer fluid, a salt) has
//  nothing to evaluate -- asking crashed the run (lithiumBrinePlant,
//  utility01-03).  A pure-fluid formulation's own p_sat announces nothing
//  and is asked only inside its saturation window.
inline std::string pureWorldName(const ThermoPackage& thermo,
                                 const sVector& z, scalar T)
{
    const auto i = soleComponent(z);
    if (!i || *i >= thermo.n()) return std::string();
    char buf[300];
    if (const PureFluidModel* m = thermo.pureFluidModel(*i))
    {
        const auto w = m->saturationWindow();
        if (T >= w.first && T < w.second)
            std::snprintf(buf, sizeof buf, "the pure-fluid formulation %s "
                "(p_sat(T) = %.10g Pa there)", m->densityFormulation().c_str(),
                m->p_sat(T));
        else
            std::snprintf(buf, sizeof buf, "the pure-fluid formulation %s "
                "(no saturation line at T)", m->densityFormulation().c_str());
        return buf;
    }
    std::snprintf(buf, sizeof buf, "no pure-fluid formulation for %s",
                  thermo.comp(*i).name().c_str());
    return buf;
}

inline std::optional<std::string>
heldPhaseBeyondBandRefusal(const std::string&   unitLocus,
                           const ProcessStream& s,
                           bool                 heldLiquid,
                           const ThermoPackage& thermo)
{
    const auto i = soleComponent(s.z);
    if (!i || *i >= thermo.n() || !(s.F > 0.0)) return std::nullopt;
    const PureFluidModel* m = thermo.pureFluidModel(*i);
    if (!m) return std::nullopt;
    if (!pureFluidPhaseState(*m, s.T, s.P, heldLiquid).farAcross)
        return std::nullopt;
    const scalar ps = m->p_sat(s.T);
    const std::string from = s.producedBy.empty()
        ? std::string("no unit has produced it in this pass (a tear seed read "
                      "from its 0/ file)")
        : "it was produced by unit '" + s.producedBy + "', computing in "
          + (s.producedInWorld.empty() ? std::string("a world not recorded")
                                       : s.producedInWorld);
    char buf[1000];
    std::snprintf(buf, sizeof buf,
        "%s cannot take inlet '%s': it holds a %s, but in its own world (the "
        "pure-fluid formulation %s) T = %.10g K and P = %.10g Pa lie on the "
        "%s side of the saturation line -- p_sat(T) = %.10g Pa there, "
        "P/p_sat - 1 = %+.3e against the %.0e band -- so priced at (T, P), "
        "as every stream function of that world prices it, it is a %s.  ",
        unitLocus.c_str(), s.name.c_str(), heldLiquid ? "LIQUID" : "VAPOUR",
        m->densityFormulation().c_str(), s.T, s.P,
        heldLiquid ? "vapour" : "liquid", ps, s.P / ps - 1.0,
        pureFluidSaturationBand, heldLiquid ? "VAPOUR" : "LIQUID");
    return std::string(buf) + "As carried, " + from + ".  Put producer and "
        "consumer in one thermophysical world, or do not ask a saturated state "
        "to cross a model boundary.";
}

inline std::string contradictedStreamsMessage(
    const std::vector<std::string>& contradicted,
    const std::string&              who = "")
{
    std::string msg = (who.empty() ? std::string() : who + ": ")
        + "DECLARED PHASE CONTRADICTED BY T AND P -- "
        + std::to_string(contradicted.size())
        + " authored stream(s) declare a phase their own (T, P) place on "
          "the other side of the saturation line (a pure stream) or whose "
          "package says is entirely the other single phase (a mixture):";
    for (const auto& c : contradicted) msg += "\n  * " + c;
    return msg;
}

//  ---- THE SEARCH A STREAM'S CONSUMER RESOLVES IT WITH (2026-10-05) --------
//
//  C35 item 4.  A stream fed to a `phaseSet VLLE` flash carries that unit's
//  dict (`ProcessStream::equilibriumConsumer`, stamped by the flowsheet);
//  this turns it into the search, through the ONE call the unit makes on its
//  own feed.  Nothing for every other stream: the vapour-liquid default.
//
//  WHICH STREAMS MEAN THEIR CONSUMER'S SEARCH (2026-10-05, DEV.md C37 item 4).
//  An AUTHORED inlet declares (T, P, z) and means its own equilibrium (R-E2),
//  which for a feed to a unit that admits a vapour and two liquids is the
//  three-phase one.  A PRODUCED stream is different: it keeps its PRODUCER's
//  answer (CLAUDE.md §3), and a heater or a mixer resolved and priced its
//  outlet through the default door.  Re-reading that outlet with the consumer's
//  three-phase search priced ONE stream two ways -- the producer's row and
//  the report parted by the whole difference (193.92 kW on the witness
//  `vlle05_produced_feed`, the heater's outlet two-phase vapour-liquid at
//  352.3 K and three-phase under the decanter's search).  Since C1013 the
//  default door itself gives two layers on a package that declares two
//  liquids, so that heater now ends at 343.46 K in the state the decanter
//  would find; the rule stays, because the consumer's search carries the
//  consumer's own tolerances and seeds.  The exception is a
//  stream a three-phase search itself published
//  (`ProcessStream::fromThreePhaseSearch`): its producer's search IS that
//  rich, so reading it with the consumer's does not overrule the producer.
//  ONE rule, three readers: the flowsheet's stamp (`equilibriumConsumer`),
//  hence the energy report and the stream table, and the VLLE unit's own
//  pricing of its feed (through the feed dict, overload below).
inline bool consumerSearchApplies(bool authoredInlet, bool fromThreePhaseSearch)
{
    return authoredInlet || fromThreePhaseSearch;
}
inline bool consumerSearchApplies(const ProcessStream& s)
{
    return consumerSearchApplies(s.authoredInlet, s.fromThreePhaseSearch);
}
//  A unit's feed dict (`UnitInputs`): `authoredInlet` is always written in a
//  flowsheet; ABSENT means the unit was handed its feed outside one (a unit
//  test, a bench), where the feed is the caller's own declaration.
inline bool consumerSearchApplies(const DictPtr& feedDict)
{
    if (!feedDict) return true;
    return consumerSearchApplies(
        feedDict->lookupScalarOrDefault("authoredInlet", 1.0) > 0.5,
        feedDict->lookupScalarOrDefault("fromThreePhaseSearch", 0.0) > 0.5);
}

inline std::optional<FlashOptions> consumerRecipe(const ProcessStream& s,
                                                  const ThermoPackage& thermo)
{
    if (!s.equilibriumConsumer) return std::nullopt;
    return IsothermalFlash::inletEquilibriumOptions(s.equilibriumConsumer,
                                                    thermo, s.T, s.P, s.z);
}

//  ---- WHAT A RESOLVED STATE IS, WHATEVER ITS KIND (2026-10-05) ------------
//
//  A vapour-liquid answer carries its vapour fraction in `V_over_F`; a
//  three-phase answer (a `phaseSet VLLE` search, C35 item 4) carries the
//  ALPHA LIQUID fraction there and the vapour in `betaVapor`; a VLLE search
//  that found no vapour carries the beta LIQUID fraction there.  A reader
//  that must know whether a state is a split, or how much of it is vapour,
//  asks these two -- never `V_over_F` alone.
inline bool isSplit(const FlashSolution& fs)
{
    if (fs.threePhase || fs.liquidLiquid || fs.twoLiquids) return true;
    return fs.V_over_F > 1.0e-9 && fs.V_over_F < 1.0 - 1.0e-9;
}
inline scalar vapourFractionOf(const FlashSolution& fs)
{
    const scalar v = fs.threePhase   ? fs.betaVapor
                   : fs.liquidLiquid ? 0.0
                                     : fs.V_over_F;
    return (v <= 1.0e-9) ? 0.0 : (v >= 1.0 - 1.0e-9) ? 1.0 : v;
}

//  Per-mole enthalpy [J/mol] of a RESOLVED state on the elements datum.
//
//  The phase blend uses the equilibrium phase COMPOSITIONS (x, y), not the
//  overall z: the two differ by exactly the latent heat of separation, which
//  is what a blend-by-z would report as a phantom duty next to a Q = 0 flash.
//
//  R-E3: a resolved state may carry crystals the caller's own stream record
//  does not.  `fs.x` is the APPARENT liquid -- any precipitate resolved here
//  is still inside it, priced as dissolved -- so each such mole moves onto
//  the solid formation rung, the SAME leg `solidH_elements` reads.  Amounts
//  are on the flash's F = 1 basis, so the result is per mole of stream.
inline scalar hOfState(const FlashSolution& fs,
                       scalar               T,
                       scalar               P,
                       const sVector&       z,
                       const ThermoPackage& thermo)
{
    const scalar bV = fs.V_over_F;
    scalar h;
    if (fs.threePhase || fs.liquidLiquid)
    {
        //  A VLLE resolution (C35 item 4): each phase at its own composition,
        //  the vapour as a vapour and BOTH liquids as liquids, through the
        //  ONE unpacking the unit's ports read (`vllePorts`).
        const auto ports = vllePorts(fs, thermo.n());
        h = 0.0;
        for (const VllePhase* ph : { &ports.vapour, &ports.alpha, &ports.beta })
            if (ph->beta > 0.0)
                h += ph->beta * thermo.H_stream_formation(T, P, ph->vf, ph->z);
    }
    else if (fs.twoLiquids)
    {
        //  C1013: the vapour, and each liquid layer at its own composition.
        const auto& l = *fs.twoLiquids;
        h = l.alpha * thermo.H_stream_formation(T, P, 0.0, l.xAlpha)
          + l.beta  * thermo.H_stream_formation(T, P, 0.0, l.xBeta);
        if (bV > 1.0e-9) h += bV * thermo.H_stream_formation(T, P, 1.0, fs.y);
        return h;
    }
    else if (bV <= 1.0e-9)       h = thermo.H_stream_formation(T, P, 0.0, z);
    else if (bV >= 1.0 - 1.0e-9) h = thermo.H_stream_formation(T, P, 1.0, z);
    else
        h = (1.0 - bV) * thermo.H_stream_formation(T, P, 0.0, fs.x)
          +        bV  * thermo.H_stream_formation(T, P, 1.0, fs.y);

    sVector e(thermo.n(), 0.0);
    for (std::size_t i = 0; i < fs.solidFlows.size() && i < thermo.n(); ++i)
    {
        const scalar s_i = fs.solidFlows[i];
        if (s_i <= 0.0) continue;
        e.assign(thermo.n(), 0.0);
        e[i] = 1.0;
        h += s_i * (thermo.purePhase(i, "solid").h(T)
                    - thermo.H_liquid_formation(T, e));
    }
    //  C631 S3b-2: the liquid's reaction heat is a state function of the
    //  liquid that EXISTS.  `fs.x` still holds the precipitate, so the term
    //  H_liquid_formation added above speciated a supersaturated liquid; it
    //  is moved onto the liquid less its crystals, the material the outlet
    //  stream of the same state is priced on (flash16: without this the
    //  report reads 0.0333 kW between an unpinned feed and its own products).
    //  Zero off the reactive package and with a declared organic liquid.
    if (!(fs.threePhase || fs.liquidLiquid) && bV < 1.0 - 1.0e-9)
    {
        bool crystals = false;
        const scalar bL = (bV <= 1.0e-9) ? 1.0 : 1.0 - bV;
        const sVector& xl = (bV <= 1.0e-9) ? z : fs.x;
        sVector with(thermo.n(), 0.0), less(thermo.n(), 0.0);
        for (std::size_t i = 0; i < thermo.n() && i < xl.size(); ++i)
        {
            const scalar s_i = (i < fs.solidFlows.size())
                             ? std::max(fs.solidFlows[i], 0.0) : 0.0;
            if (s_i > 0.0) crystals = true;
            with[i] = bL * xl[i];
            less[i] = std::max(with[i] - s_i, 0.0);
        }
        if (crystals)
            h += thermo.reactionEnthalpy(T, less)
               - thermo.reactionEnthalpy(T, with);
    }
    return h;
}

//  Per-mole ENTROPY [J/(mol K)] of a resolved state -- the companion of
//  `hOfState`, phase for phase (DEV.md 4c C214 W1, 2026-11-03).
//
//  Each phase at its OWN composition on `ThermoPackage::S_stream_formation`,
//  whose liquid leg is the entropy partner of the liquid enthalpy the report
//  prices and whose vapour leg is `S_real`; the phases are summed with their
//  fractions and no mixing term BETWEEN them (two phases in equilibrium do not
//  mix).  A state carrying a precipitate is REFUSED: `hOfState` moves each
//  crystallised mole onto the solid formation rung, and the matching entropy
//  move is not written -- pricing the crystal as dissolved would hand an
//  isentropic search a state on a surface no balance uses.
inline scalar sOfState(const FlashSolution& fs,
                       scalar               T,
                       scalar               P,
                       const sVector&       z,
                       const ThermoPackage& thermo)
{
    for (const scalar s_i : fs.solidFlows)
        if (s_i > 0.0)
            throw std::runtime_error("sOfState: the state carries a"
                " precipitated solid; its entropy on the solid rung is not"
                " written beside hOfState's enthalpy rung, so the entropy of"
                " this state is refused rather than priced as dissolved.");
    const scalar bV = fs.V_over_F;
    if (fs.threePhase || fs.liquidLiquid)
    {
        const auto ports = vllePorts(fs, thermo.n());
        scalar s = 0.0;
        for (const VllePhase* ph : { &ports.vapour, &ports.alpha, &ports.beta })
            if (ph->beta > 0.0)
                s += ph->beta * thermo.S_stream_formation(T, P, ph->vf, ph->z);
        return s;
    }
    if (fs.twoLiquids)
    {
        const auto& l = *fs.twoLiquids;
        scalar s = l.alpha * thermo.S_stream_formation(T, P, 0.0, l.xAlpha)
                 + l.beta  * thermo.S_stream_formation(T, P, 0.0, l.xBeta);
        if (bV > 1.0e-9) s += bV * thermo.S_stream_formation(T, P, 1.0, fs.y);
        return s;
    }
    if (bV <= 1.0e-9)       return thermo.S_stream_formation(T, P, 0.0, z);
    if (bV >= 1.0 - 1.0e-9) return thermo.S_stream_formation(T, P, 1.0, z);
    return (1.0 - bV) * thermo.S_stream_formation(T, P, 0.0, fs.x)
         +        bV  * thermo.S_stream_formation(T, P, 1.0, fs.y);
}

//  IS THIS STREAM'S EFFECTIVE STATE A TWO-PHASE SPLIT?  (2026-09-12)
//
//  `equilibriumAt` answers "what is the equilibrium", which is a different
//  question from "does this stream have a split to price".  A CONVERGED
//  single-phase answer is deliberately returned by the former (a caller
//  deciding a vapour fraction needs to know the resolution said "all liquid"
//  rather than "could not tell") and is deliberately NOT a split.
//
//  The distinction had ONE reader, `reporting/BalanceMath.H::streamSplit`, and
//  it was about to get a second: the distillation column must price its feed
//  the way the balance report prices it, or the two disagree by exactly the
//  latent heat of the feed's vapour half -- 630.861080 kW on `column01`, 24.68 %
//  of that plant's exchanged energy, for four months, at exit 0.
//
//  So the rule lives HERE, where both bands can reach it, rather than being
//  transcribed into `unitOperations` from a header in `reporting` that
//  `unitOperations` may not include.  Two readers of one sentence, not two
//  sentences that happen to agree today.
inline std::optional<FlashSolution> twoPhaseSplit(scalar               T,
                                                  scalar               P,
                                                  const sVector&       z,
                                                  bool                 pinned,
                                                  scalar               vfCarried,
                                                  const ThermoPackage& thermo,
                                                  const std::string&   locus,
                                                  const char*          category,
                                                  std::string*         deferTo = nullptr,
                                                  const FlashOptions*  recipe  = nullptr)
{
    auto fs = equilibriumAt(T, P, z, pinned, vfCarried, thermo,
                            locus, category, deferTo, recipe);
    //  Without a recipe the answer is vapour-liquid and `isSplit` reduces to
    //  0 < V/F < 1 exactly as before; with one (a VLLE consumer) a
    //  three-phase or two-liquid answer is a split too, and its readers
    //  price it through `hOfState`, never through `V_over_F` as a vf.
    if (fs && isSplit(*fs))
        return fs;
    return std::nullopt;
}

//  ---- THE SAME QUESTION, ASKED OF A STREAM DICT ----------------------------
//
//  A unit does not hold a `ProcessStream`; the flowsheet hands it a dictionary
//  (`Flowsheet::streamToDict` / the `feed {}` block), so a unit that must know
//  which phase its inlet is in has to read `vf` + `phasePinned` off that dict
//  and then apply exactly the rule above.  That was written out once inside
//  `DistillationColumn.cpp` (2026-09-12, the feed-quality slice) and a second
//  unit needed it the same week -- the evaporator, whose chest steam it never
//  read at all.  Two copies of a rule about second homes is the joke this
//  project has already paid for twice, so the rule lives here, beside the
//  primitive it calls.
//
//  WHY RESOLVE RATHER THAN READ THE DECLARED FIELD.  A stream that declares no
//  `vaporFraction` is not thereby a liquid: it is unpinned, and an unpinned
//  (T, P, z) MEANS its own equilibrium (R-E2).  `origin` records which of the
//  three routes answered, so a refusal or a banner can say HOW it knows.
struct StreamThermalState
{
    scalar                       vf = 0.0;   //  the vapour fraction actually used
    std::optional<FlashSolution> split;      //  the resolution, when it is two-phase
    std::string                  origin;     //  how `vf` was arrived at, for the log
};

inline StreamThermalState resolveStreamThermalState(const DictPtr&       streamDict,
                                                    scalar               T,
                                                    scalar               P,
                                                    const sVector&       z,
                                                    const ThermoPackage& thermo,
                                                    const std::string&   locus,
                                                    const char*          category = "model")
{
    StreamThermalState st;
    const scalar vfCarried = streamDict->lookupScalarOrDefault("vf", 0.0);
    const bool   pinned    =
        streamDict->lookupScalarOrDefault("phasePinned", 0.0) > 0.5;

    //  A PURE two-phase stream that DECLARES its quality: on its saturation
    //  curve (T, P) do not fix the split, so the pin is the state and there is
    //  nothing to resolve (the rule `resolvedInletVaporFraction` applies
    //  below, DEV.md C37 item 1).
    if (const auto q = pinnedPureQuality(streamDict, T, P, z, thermo, locus))
    {
        st.vf     = *q;
        st.origin = "declared by the stream (pure, on its saturation curve)";
        return st;
    }

    st.split = twoPhaseSplit(T, P, z, pinned, vfCarried, thermo,
                             locus, category);

    if (st.split)
    {
        st.vf     = st.split->V_over_F;
        st.origin = "resolved at its own (T, P, z)";
    }
    else
    {
        //  Not a split: either the author PINNED a single phase (a declaration
        //  is never re-solved) or the resolution said single-phase / could not
        //  tell.  Price what the stream carries -- which is what the balance
        //  report does in the same state, by the same rule.
        st.vf     = vfCarried;
        st.origin = pinned ? "declared by the stream"
                           : "carried by the stream (single phase)";
    }
    return st;
}

//  ---- THE VAPOUR FRACTION AN INLET MEANS, single phase included -----------
//
//  `resolveStreamThermalState` answers "is there a split to price", and on a
//  converged SINGLE-phase answer it keeps the carried value -- right for
//  pricing, wrong for a unit that must know WHICH phase it was handed: an
//  unpinned all-vapour inlet carries the struct default 0 and would read as a
//  liquid (the phasechange01 trap, 2026-09-12).  This is the reading the
//  flowsheet's post-solve surface pass takes (Flowsheet.cpp, 2026-10-03),
//  made available to the units that read their inlet DURING the solve
//  (valve, adiabaticFlash, heatExchanger, storageTank -- DEV.md C33; the
//  mixer, splitter, cstr, pfr, conversionReactor, shortcutColumn, the three
//  dryers, heater, phaseChanger and multiStreamHX -- C34; the distillation
//  column, both branches, through its `resolveFeedThermalState` -- C35/D1),
//  each in its own
//  thermo world.  Which readers were LEFT, and why, is the table in C33.  A pinned single phase is a declaration and is
//  returned as carried; a resolution that fails or is refused leaves the
//  carried value and is announced by `equilibriumAt` itself.
inline scalar resolvedInletVaporFraction(const DictPtr&       streamDict,
                                         scalar               T,
                                         scalar               P,
                                         const sVector&       z,
                                         const ThermoPackage& thermo,
                                         const std::string&   locus)
{
    const scalar vfCarried = streamDict->lookupScalarOrDefault("vf", 0.0);
    const bool   pinned    =
        streamDict->lookupScalarOrDefault("phasePinned", 0.0) > 0.5;
    //  A PURE two-phase inlet DECLARES its quality (pinned, 0 < vf < 1, one
    //  present component): on its saturation curve (T, P) are ONE condition,
    //  so a flash at (T, P, z) would hand back one side of the curve chosen
    //  by the last digits of T and lose the pin.  The pin IS the state
    //  (CLAUDE.md §3, the pure-component exception of the two-variable rule).
    //  Read here, in the one home, for EVERY caller (DEV.md C37 item 1):
    //  until then only heatExchanger, heater and phaseChanger asked
    //  `pinnedPureQuality` first, and every other unit got one side of the
    //  curve.
    if (const auto q = pinnedPureQuality(streamDict, T, P, z, thermo, locus)) return *q;
    //  Only an AUTHORED inlet is resolved: a produced stream keeps its
    //  producer's answer (column12's mixer writes the right vf at a
    //  fictitious T), the rule the flowsheet's own surface pass applies.
    if (streamDict->lookupScalarOrDefault("authoredInlet", 1.0) < 0.5)
        return vfCarried;
    //  A DISCARDED split (above every present Tc) leaves an UNPINNED authored
    //  stream the one fluid phase it can be, on the vapour leg -- the same
    //  replacement `takeSupercriticalAsSinglePhase` makes for an outlet
    //  search.  Keeping the carried 0 priced a gas above every Tc on the
    //  LIQUID rung (DEV.md 5, 2026-09-26 (b); closed by 4c C40).  A pinned
    //  stream is a declaration and keeps it.
    bool discarded = false;
    auto fs = equilibriumAt(T, P, z, pinned, vfCarried, thermo, locus,
                            "streamState", nullptr, nullptr, &discarded);
    if (!fs) return (discarded && !pinned) ? 1.0 : vfCarried;
    return (fs->V_over_F <= 1.0e-9)       ? 0.0
         : (fs->V_over_F >= 1.0 - 1.0e-9) ? 1.0 : fs->V_over_F;
}

//  ---- PRICE A STATE EXACTLY AS THE ENERGY REPORT PRICES IT -----------------
//
//  THE THIRD CALLER MOVED IT HERE (2026-09-27).  This function was written on
//  2026-09-25 inside `ConversionReactor.cpp`'s anonymous namespace, the day
//  that reactor was taken off the ideal-gas surface.  Two days later the
//  flagship plant's first law was traced to THREE more units computing their
//  energy balance on a surface their streams are not priced on -- the spray
//  dryer (a constant-Cp air balance and a Watson latent heat), the solid
//  dryer (the same, plus a temperature floor that evaporated water nobody
//  paid for) and the CSTR (a quality blend at the overall z where the report
//  resolves the split).  Four copies of "price it the way the report does"
//  would be the arity sin in the machinery that ends it, so there is one.
//
//  What it does is the `streamH_elements` rule of `reporting/BalanceMath.H`,
//  which `unitOperations` may not include: resolve the state
//  (`twoPhaseSplit`), price the EQUILIBRIUM phases (`hOfState`) when it is a
//  split, else price the state the stream carries (`H_stream_formation` at the
//  carried vapour fraction).  NOT `H_stream_formation(T, P, vf, z)` alone: that
//  is a quality blend at the overall composition, exact only for a pure fluid
//  (the 5.509232 kW `column01` paid for on 2026-09-12).
//
//  kW when F is in kmol/s (kJ/kmol x kmol/s).  The advisory the resolution may
//  raise is DEFERRED into `notes` rather than logged: a recycle solves a unit
//  against states it does not end on, and the report raises the same note
//  about the same stream at the answer, where it is true.
inline scalar priceState(scalar                    T,
                         scalar                    P,
                         const sVector&            z,
                         scalar                    F,
                         bool                      pinned,
                         scalar                    vfCarried,
                         const ThermoPackage&      thermo,
                         const std::string&        locus,
                         std::vector<std::string>* notes,
                         const FlashOptions*       recipe = nullptr)
{
    std::string deferred;
    auto sp = twoPhaseSplit(T, P, z, pinned, vfCarried, thermo,
                            locus, "model", &deferred, recipe);
    if (!deferred.empty() && notes) notes->push_back(locus + ": " + deferred);
    if (sp) return F * hOfState(*sp, T, P, z, thermo);
    return F * thermo.H_stream_formation(T, P, vfCarried, z);
}

//  ---- THE ENTHALPY OF AN INLET THAT DECLARES ITS PHASE ----------------------
//
//  Per mole [J/mol] of a stream dict whose state is a DECLARATION
//  (`phasePinned`), priced exactly as the energy report prices the same stream
//  (`reporting/BalanceMath.H::streamH_elements`): a pure two-phase pin at its
//  quality; a pinned single phase on the branch its `vf` names, never
//  re-resolved; a pinned two-phase MIXTURE at its own equilibrium split.
//  `std::nullopt` for an UNPINNED stream -- the caller resolves it as before.
//
//  WHY A UNIT MUST ASK THIS AND NOT FLASH (T, P).  On a pure fluid's
//  saturation curve (T, P) are one condition: inside the band a flash returns
//  whichever side the last digits of P fall on, while the report, since the
//  package's stream functions read the carried `vf`, prices the declared
//  branch.  phaseChanger, heatExchanger and pipe flashed a pinned inlet, so a
//  `phase gas;` IF97 steam at 446.5 K, cooled by 1 kW, left fully condensed
//  at 433.78 K at P = p_sat and 97 % vapour at p_sat (1 - 5e-7), with a
//  36.70 kW plant residual on one side (review TD-01/02/03, 2026-11-13).
inline std::optional<scalar> declaredInletEnthalpy(const DictPtr&       streamDict,
                                                   scalar               T,
                                                   scalar               P,
                                                   const sVector&       z,
                                                   const ThermoPackage& thermo,
                                                   const std::string&   locus)
{
    if (!streamDict) return std::nullopt;
    //  A pure fluid INSIDE the dome, pinned or produced (a wet turbine
    //  exhaust): its quality is the state, priced at that quality, never by
    //  a (T, P) flash that names one side of the plateau.
    if (const auto q = pinnedPureQuality(streamDict, T, P, z, thermo, locus))
        return thermo.H_stream_formation(T, P, *q, z);
    if (streamDict->lookupScalarOrDefault("phasePinned", 0.0) < 0.5)
    {
        //  C1007: a PRODUCED pure stream on its saturation curve, saturated
        //  liquid or saturated vapour.  Its producer's phase is the state: a
        //  flash at (T, P) names one side by the last digits of P, and an
        //  evaporator fed with saturated liquid published Q = 0.
        if (streamDict->lookupScalarOrDefault("authoredInlet", 1.0) > 0.5
            || !soleComponent(z)) return std::nullopt;
        const scalar vf = streamDict->lookupScalarOrDefault("vf", 0.0);
        if (vf > 1.0e-9 && vf < 1.0 - 1.0e-9) return std::nullopt;
        const auto sp = pureSaturationProximity(T, P, z, thermo);
        if (!sp || std::fabs(sp->lnK) > sp->band) return std::nullopt;
        const auto legs = pureSaturationLegs(T, P, z, thermo);
        return vf > 0.5 ? legs.hVapour : legs.hLiquid;
    }
    //  `resolveStreamThermalState` is the one reading of a pinned dict: a
    //  pure two-phase pin comes back as its quality with no split, a pinned
    //  single phase as its carried vf, a pinned two-phase mixture as its
    //  equilibrium split.
    const auto st = resolveStreamThermalState(streamDict, T, P, z, thermo,
                                              locus, "duty");
    if (st.split) return hOfState(*st.split, T, P, z, thermo);
    return thermo.H_stream_formation(T, P, st.vf, z);
}

//  The phase an inlet DECLARES as single, or `std::nullopt`: 0 for a pinned
//  liquid, 1 for a pinned vapour.  A unit that picks a REGIME from its inlet
//  (the pipe's liquid / two-phase / refused-gas paths) reads the declaration
//  instead of flashing (T, P) -- the same reason as above.
inline std::optional<scalar> declaredSinglePhase(const DictPtr& streamDict)
{
    if (!streamDict) return std::nullopt;
    if (streamDict->lookupScalarOrDefault("phasePinned", 0.0) < 0.5)
        return std::nullopt;
    const scalar vf = streamDict->lookupScalarOrDefault("vf", 0.0);
    if (vf <= 1.0e-9)       return 0.0;
    if (vf >= 1.0 - 1.0e-9) return 1.0;
    return std::nullopt;
}

//  The CRYSTALLINE phase a stream carries in `s[]` (kmol/s), on the solid
//  formation rung -- the leg `reporting/BalanceMath.H::solidH_elements` adds
//  to every stream it prices.  kW.  A unit whose streams carry crystals must
//  add it to `priceState` or its balance and the report's part by the solid.
inline scalar priceSolids(const sVector& s, scalar T, const ThermoPackage& thermo)
{
    scalar h = 0.0;
    for (std::size_t i = 0; i < s.size() && i < thermo.n(); ++i)
        if (s[i] > 0.0) h += s[i] * thermo.purePhase(i, "solid").h(T);
    return h;
}

} // namespace flashState
} // namespace Choupo
