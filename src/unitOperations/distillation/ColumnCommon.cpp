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

//  C566 S3: moved VERBATIM out of DistillationColumn.cpp; the shared declarations are in ColumnInternal.H.

#include "unitOperations/distillation/ColumnInternal.H"
#include <sstream>
#include <set>
#include <stdexcept>
#include <iomanip>

#include <mutex>

namespace Choupo
{
namespace columnInternal
{
//  C554 slice 1: the one announced line of a constant-molar-overflow column.
std::string cmoModelLine(const std::string& unit)
{
    return "  [model] " + unit + ": constant molar overflow -- no stage energy balance;"
           " the rigorous MESH (stage energy balances) is model fullMESH.\n";
}


//  A FEED OR A SIDE DRAW ON STAGE 1 IS REFUSED BY THE MESH METHODS, IN ONE
//  SENTENCE (C123, 2026-10-21).  The simultaneous MESH -- CMO and full --
//  writes stage 1's balances with NO feed and NO draw term (the `j == 0` rows
//  of `residual` and `residualF` in `solveSimultaneous`), while the bottoms
//  come from the TOTAL feed (`Bf = sum F - D - sum draws`).  So a stage-1
//  feed was ACCEPTED and then LOST: a pressure-swing benchmark with its
//  recycle on stage 1 published a 109.27 % mass closure and an element
//  balance 50 % off, "converged", at exit 0.  The single-feed form had always
//  refused `feedStage 1`; the multi-feed list, the legacy inline feeds and
//  the side draws did not.  Every one of those sites calls this function, so
//  the refusal cannot be worded four ways.  (Wang-Henke, single feed only,
//  DOES carry a feed on stage 1 -- its tridiagonal has the term -- and keeps
//  it under a total condenser, where stage 1 is the top tray.)
[[noreturn]] void refuseStageOneTerm(const std::string& unit,
                                     const std::string& what,
                                     const std::string& remedy)
{
    throw std::runtime_error("DistillationColumn(simultaneous) '" + unit
        + "': " + what + " is declared on stage 1, and this method refuses it."
        "  Stage 1 is the top of the column, where the reflux returns, and the"
        " MESH writes its balances there with no feed and no draw term -- so it"
        " would be accepted and then LOST from the column's balance (the"
        " bottoms are computed from the total feed).  " + remedy);
}

CondenserType readCondenserType(const DictPtr&     operDict,
                                const std::string& unit,
                                int                verbosity)
{
    std::string word = "total";
    bool declared = false;
    if (operDict->found("condenser"))
    {
        DictPtr cd;
        try { cd = operDict->subDict("condenser"); }
        catch (const std::exception&)
        {
            throw std::runtime_error("DistillationColumn '" + unit + "': "
                "`condenser` is the condenser's own block -- write"
                " `condenser { type total; }` or `condenser { type partial; }`"
                " (the same block that names its utility).");
        }
        if (cd && cd->found("type"))
        {
            word = cd->lookupWord("type");
            declared = true;
        }
    }
    if (word != "total" && word != "partial" && word != "decanter")
        throw std::runtime_error("DistillationColumn '" + unit + "': "
            + registryRefusal::message("condenser type", word,
                {"total", "partial", "decanter"}, "Accepted"));

    //  A DEFAULT THAT IS USED IS ANNOUNCED, once per column per process (a
    //  recycle or a sweep solves the column many times); a declared type
    //  announces nothing, so silence keeps meaning "nothing was assumed".
    if (!declared && verbosity >= 1)
    {
        static std::mutex lock;
        static std::set<std::string> said;
        std::lock_guard<std::mutex> g(lock);
        if (said.insert(unit).second)
            std::cout << "  [column] " << unit << ": condenser TOTAL (the"
                         " default; declare `condenser { type total|partial; }`)"
                         " -- nStages counts the EQUILIBRIUM stages, stage 1 is"
                         " the top tray and the last the reboiler; the total"
                         " condenser above stage 1 is not one of them, and the"
                         " reflux and the distillate leave it at x_D = y_1.\n";
    }
    return word == "partial" ? CondenserType::partial
         : word == "decanter" ? CondenserType::decanter : CondenserType::total;
}

//  y = K x at a stage, normalised -- the composition a duty is priced at.
sVector normalisedVapour(const sVector& K, const sVector& x)
{
    sVector y(x.size(), 0.0);
    scalar s = 0.0;
    for (std::size_t i = 0; i < x.size(); ++i) { y[i] = K[i] * x[i]; s += y[i]; }
    if (s > 0.0) for (auto& v : y) v /= s;
    return y;
}

//  THE VAPOUR'S FUGACITY IS EVALUATED AT THE VAPOUR (DEV.md 4c C169 item 2).
//
//  WHAT WAS WRONG.  Every column model asked `stageK(T, P, x, x, x)` -- the
//  K-values with the LIQUID composition in the vapour's slot -- so a stage
//  satisfied  y_i phi_i(T, P, x) P = x_i gamma_i Psat_i  instead of the
//  package's equilibrium  y_i phi_i(T, P, y) P = x_i gamma_i Psat_i.  Under an
//  ideal vapour phi = 1 and the two are the same equation, which is why the
//  corpus never saw it; on SRK the published state missed the package's own
//  equilibrium by max |ln(y / (x K(x, y)))| = 9.4e-4 (column15, 75 stages)
//  while satisfying the equation implemented to 1e-11.
//
//  THE RULE.  The K a stage uses is the package's K at the vapour the stage
//  sends up: the incipient vapour of its liquid, y <- K(x, y) x / sum(K x),
//  iterated to 1e-13 by `incipientPhase::vapour` -- the ONE home of that
//  iteration, already read by the bubble pressure and the flash's phase
//  test -- and seeded from the stage's previous vapour where the caller has
//  one.  At a converged stage sum(K x) = 1, so the published y = K x IS that
//  vapour and the fugacities are equal.  A phi-phi package reads its two
//  roots the same way, each phase at its own composition.
//
//  WHERE IT IS SKIPPED, and why that is not an approximation: a vapour whose
//  fugacity coefficient does not depend on its composition (an ideal gas:
//  phi = 1, so K(x, y) = K(x, x) exactly, and every such column is
//  byte-identical), and a package that resolves reactive equilibrium, whose
//  `stageK` is the stage's own reactive flash and reads neither slot.
//  An ASSOCIATED ideal-gas vapour (DEV.md 4c C201 item 1) is the second
//  case: its fugacity coefficients are the dimer split's, which depends on
//  y -- the package says which (`vapourFugacityDependsOnComposition`, one
//  home), so the column cannot name the EoS case and forget this one.
bool vapourFugacityDependsOnY(const ThermoPackage& thermo)
{
    return !thermo.hasReactiveEquilibrium() && thermo.hasEos()
        && thermo.vapourFugacityDependsOnComposition();
}

//  C545: TRUE when every K_i of the package is gamma_i(T, x) R_i(T, P) with R_i
//  from KvecAtGamma(T, P, x, y, 1): a gamma-phi package (the vapour does not
//  carry the liquid's phi), every component volatile and with a liquid model,
//  no Henry solute (its K has no gamma), no associating vapour, no reactive
//  equilibrium, no electrolyte engine.  Then d ln K_i / dx_j and d ln K_i / dT
//  are the activity model's own derivatives plus d ln R_i / dT (the MESH's
//  analytic Jacobian, C545).
bool gammaTimesTemperatureFactorK(const ThermoPackage& thermo)
{
    if (!thermo.hasEos() || !thermo.liquidGammaIndependentOfVapour()
        || thermo.hasReactiveEquilibrium() || thermo.activity().asElectrolyte())
        return false;
    if (thermo.associatingComponent() < thermo.n() && thermo.vapourAssociationPriced())
        return false;
    for (std::size_t i = 0; i < thermo.n(); ++i)
    {
        const Component& c = thermo.comp(i);
        if (c.isNonvolatile() || c.isGasOnly() || c.hasNoLiquidModel()
            || thermo.isHenrySolute(i) || thermo.isMixedHenrySolute(i))
            return false;
    }
    return true;
}

sVector stageVapourK(const ThermoPackage& thermo, scalar T, scalar P,
                     const sVector& x, const sVector* ySeed,
                     bool* converged)
{
    if (converged) *converged = true;
    if (!vapourFugacityDependsOnY(thermo))
        return thermo.stageK(T, P, x, x, x);
    //  A Newton trial may carry a slightly negative fraction; the vapour it
    //  sends up is read off the physical liquid (negatives as absent).  At a
    //  converged state every fraction is non-negative and this is x itself.
    sVector xp(x.size(), 0.0);
    bool clipped = false;
    scalar sp = 0.0;
    for (std::size_t i = 0; i < x.size(); ++i)
    {
        if (x[i] < 0.0) clipped = true;
        xp[i] = std::max(x[i], 0.0);
        sp += xp[i];
    }
    //  C245 3d: a clipped composition no longer sums to what it did; the
    //  activity model reads a mole-fraction vector, so it is renormalised
    //  (only when something was clipped: a converged stage is untouched).
    if (clipped && sp > 0.0) for (auto& v : xp) v /= sp;
    const sVector K0 = thermo.Kvec(T, P, xp, ySeed ? *ySeed : xp);
    const auto r = incipientPhase::vapour(thermo, T, P, xp, K0);
    if (converged) *converged = r.converged;
    return r.K.empty() ? K0 : r.K;
}

//  The BUBBLE POINT of a liquid with its own incipient vapour -- the reflux
//  and the distillate of a total condenser.  On a vapour whose fugacity does
//  not depend on y this is `bubbleT` at y = x, unchanged.  Otherwise the
//  temperature and the vapour are solved together: T at a fixed vapour
//  (`bubbleT`'s Newton, one home), the vapour at that T (`incipientPhase`),
//  repeated until the vapour stops moving.  `converged` is false when it
//  does not, AND when the bubble-T Newton that returned T did not meet its
//  own tolerance (DEV.md 4c C186 item 6, the architect's ruling: a verdict
//  dropped is the defect) -- and the caller says so.
scalar bubbleTWithItsVapour(const ThermoPackage& thermo, const sVector& x,
                            scalar P, scalar Tguess, scalar tol,
                            bool* converged, sVector* yOut)
{
    if (converged) *converged = true;
    bool tOk = true;
    if (!vapourFugacityDependsOnY(thermo))
    {
        const scalar T0 = bubbleT(thermo, x, P, Tguess, tol, nullptr, &tOk);
        if (converged) *converged = tOk;
        return T0;
    }
    sVector y = normalisedVapour(thermo.Kvec(Tguess, P, x, x), x);
    scalar T = Tguess;
    bool ok = false;
    for (int it = 0; it < 50 && !ok; ++it)
    {
        T = bubbleT(thermo, x, P, T, tol, &y, &tOk);
        const auto r = incipientPhase::vapour(thermo, T, P, x,
                                              thermo.Kvec(T, P, x, y));
        if (r.trial.empty()) break;
        scalar dy = 0.0;
        for (std::size_t i = 0; i < y.size(); ++i)
            dy = std::max(dy, std::abs(r.trial[i] - y[i]));
        y  = r.trial;
        ok = dy < 1.0e-12;
    }
    if (ok) T = bubbleT(thermo, x, P, T, tol, &y, &tOk);
    //  The verdict that counts is the LAST solve's, the one whose T is
    //  returned; an inner solve that missed and was then superseded is an
    //  iterate.
    if (converged) *converged = ok && tOk;
    if (yOut) *yOut = y;
    return T;
}

//  Announced once per column per process when a PUBLISHED stage's vapour
//  iteration did not converge: that stage's K is then the last iterate's.
void announceUnconvergedVapour(const std::string& unit)
{
    static std::mutex lock;
    static std::set<std::string> said;
    std::lock_guard<std::mutex> g(lock);
    if (!said.insert(unit).second) return;
    std::cout << "  [column] " << unit << ": WARNING -- the incipient-vapour"
                 " iteration y <- K(x, y) x did not converge on at least one"
                 " published stage, so that stage's K is the last iterate's"
                 " and its fugacities are equal only to that iterate's"
                 " precision.\n";
    AdvisoryLog::instance().add("numerics", "warning",
        "distillationColumn vapour",
        "the incipient-vapour iteration did not converge on a published stage"
        " of '" + unit + "'; its K-values are the last iterate's.");
}

//  THE DISTILLATE LEAVES AT ITS OWN BUBBLE POINT, not at the top tray's
//  temperature -- and this lives in ONE function because the column has TWO
//  solver paths (Wang-Henke and the simultaneous MESH) that each used to build
//  this stream for themselves.  One decision, two transcriptions: a fix
//  applied to either alone would have been right on half the corpus.
//
//  WHAT WAS WRONG.  Both paths wrote `T = T[0]` beside `vf = 0`, and those two
//  statements cannot both be true.  Stage 1's equilibrium makes T[0]
//  simultaneously the bubble point of the liquid x_1 and the DEW point of the
//  vapour y_1; with a total condenser x_D = y_1, so publishing the condensate
//  at T[0] reports a saturated LIQUID at the temperature where that
//  composition is a saturated VAPOUR.  A total condenser without subcooling
//  delivers it at the bubble point of x_D, which is lower -- measured at
//  0.58 K on column01 (354.2109 published against 353.6301 computed), always
//  in the same direction, widening with the boiling range and closing as the
//  product approaches purity.  Every downstream unit that priced this stream
//  inherited that bias.
ProcessStream makeDistillate(const ThermoPackage& thermo,
                             const sVector&       xD,
                             scalar               D,
                             scalar               P,
                             scalar               T_topTray,
                             CondenserType        condenser)
{
    ProcessStream d;
    d.name = "distillate";
    d.F    = D;
    d.P    = P;
    d.z    = xD;
    d.vf   = 0.0;                       // a total condenser: already condensed

    //  A PARTIAL CONDENSER SENDS A SATURATED VAPOUR: stage 1 is that
    //  condenser, its T_1 is the bubble point of x_1 and therefore the DEW
    //  point of y_1 = x_D, so the vapour leaves at T_1 exactly.  That is a
    //  declaration of the stream's phase, as the total condenser's liquid is.
    if (condenser == CondenserType::partial)
    {
        d.T           = T_topTray;
        d.vf          = 1.0;
        d.phasePinned = true;
        return d;
    }

    //  WHERE THE PACKAGE RESOLVES CHEMISTRY, THIS CORRECTION DOES NOT APPLY,
    //  and pretending otherwise is worse than the defect it fixes.
    //  `BubblePoint::compute` asks `Kvec` on the APPARENT composition, and in
    //  a reactive electrolyte system that is not the equilibrium the stage
    //  actually solved -- the reactive path owns that question through
    //  `stageK`/`ReactiveVLE`, which resolve the speciation at each trial
    //  state.  Applied blindly it made two sour-water columns WORSE, not
    //  better: `column13` began publishing a distillate its own energy report
    //  could prove impossible as a liquid, and `stripper01`'s energy residual
    //  grew from 12.79 to 15.47 kW.  So the reactive columns keep the top
    //  tray's temperature and are TOLD that they do -- a named gap, not a
    //  silent one, and the next slice's work.
    if (thermo.hasReactiveEquilibrium())
    {
        d.T = T_topTray;
        //  C566 S16: the announce-once flag is guarded like the other announce-once sets.
        static std::mutex announcedLock;
        static bool announcedReactive = false;
        bool firstReactive = false;
        {
            std::lock_guard<std::mutex> g(announcedLock);
            firstReactive = !announcedReactive;
            announcedReactive = true;
        }
        if (firstReactive)
        {
            std::cout << "  [distillate] this package resolves reactive"
                         " equilibrium, so the distillate's own bubble point is"
                         " NOT computed here: the apparent-basis K-values a"
                         " bubble point would use are not the equilibrium this"
                         " column solved.  Its temperature is the TOP TRAY's,"
                         " which with a total condenser is the composition's"
                         " DEW point -- so this stream is published warm, by"
                         " an amount nobody has measured for a reactive"
                         " system.\n";
        }
        AdvisoryLog::instance().add("model", "warning",
            "distillationColumn distillate",
            "the distillate temperature is the top tray's, not this"
            " composition's bubble point, because the package resolves"
            " reactive equilibrium and a bubble point on the apparent basis"
            " would not be the equilibrium the column solved.  With a total"
            " condenser the top tray's temperature is the DEW point, so the"
            " stream is published warm; anything downstream that prices it"
            " inherits that.");
        return d;
    }

    //  T_topTray is the initial guess, and a good one: it is the DEW point of
    //  this same composition, so the bubble point sits just below it.
    //  On a vapour whose fugacity depends on its composition the bubble point
    //  is solved WITH its own incipient vapour (C169 item 2; the reflux row
    //  of the full MESH calls the same function, so the reflux and the
    //  published distillate are one temperature); on an ideal vapour it is
    //  `BubblePoint::compute`, unchanged.
    BubblePoint::Result bub;
    if (vapourFugacityDependsOnY(thermo))
    {
        bool ok = false;
        sVector yInc;
        bub.T = bubbleTWithItsVapour(thermo, xD, P, T_topTray, 1.0e-12, &ok, &yInc);
        const sVector Kb = thermo.Kvec(bub.T, P, xD, yInc);
        scalar S = 0.0;
        for (std::size_t i = 0; i < xD.size(); ++i) S += Kb[i] * xD[i];
        bub.residual  = S - 1.0;
        bub.converged = ok && std::abs(S - 1.0) <= 1.0e-8
                     && !trivialSaturationRoot(thermo, bub.T, P, xD, Kb);
    }
    else
        bub = BubblePoint::compute(thermo, xD, P, T_topTray);
    if (bub.converged)
    {
        d.T = bub.T;
        //  A TOTAL CONDENSER DECLARES ITS OUTLET'S PHASE (2026-09-12).  This
        //  stream is not a guess about a state: the condenser condenses ALL of
        //  the overhead and this very function has just solved for the
        //  temperature at which that composition is a saturated liquid.  That
        //  is a declaration in exactly the sense R-E2 means, so it is PINNED
        //  and no reader re-solves it.
        //
        //  What that was costing: a bubble-point stream left unpinned gets
        //  re-flashed by `reporting/BalanceMath.H`, whose flash returns
        //  V/F ~ 1e-6 -- numerical zero, but above the 1e-9 threshold that
        //  decides "two-phase" -- so the report priced a vapour whisker the
        //  column never made.  Measured AFTER every other defect in this slice
        //  was fixed, it was the whole of what remained: 3.4107 W on
        //  column15_klemola_ideal_trays against a residual of 0.003411 kW, and
        //  1.6957 W on column14 against 0.001696 kW.
        //
        //  ONLY ON THIS ROUTE.  The two routes below publish `T_topTray`, which
        //  is the composition's DEW point and is the wrong temperature for a
        //  liquid -- both say so.  Pinning a state we have just called wrong
        //  would convert an announced approximation into a declaration, and a
        //  consumer would price a superheated liquid instead of re-resolving.
        d.phasePinned = true;
        return d;
    }

    //  NEVER silently fall back on the temperature we have just called wrong.
    //  Report the old value so the run completes, and say which number this is.
    d.T = T_topTray;
    //  C669 slice 4: THE STREAM CARRIES THE PHASE ITS OWN EQUILIBRIUM NAMES.
    //  It is published unpinned at its DEW point, where the flash answers
    //  V/F = 1 to within its own error, and every reader (the column's
    //  `distillateEnthalpy`, the energy report) prices a state that is not a
    //  split on the vapour fraction it CARRIES.  That was left at the total
    //  condenser's 0, so the price hung on which side of the 1 - 1e-9 split
    //  threshold the flash's error fell: a flash stopped on its step answered
    //  1 - 2.7e-7 (a split, priced as the vapour it is) and one converged on
    //  its fugacities 1 - 1e-12 (no split, priced as a LIQUID at its dew
    //  temperature: aceticAcid02_plant's lightsColumn, Q_condenser -32.27 ->
    //  -38.72 kW, the distillate's whole latent heat, for a distillate with
    //  6.5 % CO whose bubble-point sum K x is 9.2 -- no liquid exists).  With
    //  the resolved fraction carried, both sides of the threshold price the
    //  same state.  A package that cannot resolve it keeps the 0.
    {
        std::string deferred;
        const auto fs = flashState::equilibriumAt(d.T, P, xD, false, d.vf, thermo,
                                                  "distillationColumn distillate",
                                                  "numerics", &deferred);
        if (fs) d.vf = flashState::vapourFractionOf(*fs);
    }
    std::cout << "  [distillate] WARNING: the bubble point of the distillate"
                 " did not converge (residual " << bub.residual << " after "
              << bub.iterations << " iterations), so its temperature is"
                 " reported as the TOP TRAY's " << T_topTray << " K.  With a"
                 " total condenser that is this composition's DEW point, so"
                 " the stream is published WARM, carrying the vapour fraction"
                 " its own equilibrium has there (" << d.vf << ").\n";
    AdvisoryLog::instance().add("numerics", "warning",
        "distillationColumn distillate",
        "the distillate's bubble point did not converge, so the top tray's"
        " temperature is reported instead.  With a total condenser that is"
        " this composition's DEW point, so the stream is published warmer"
        " than it leaves, and anything downstream that prices it inherits"
        " that.");
    return d;
}

//  |F| in scientific notation: a near-converged retry (|F| ~ 1e-7) must not print as 0.000000.
std::string sciStr(scalar v)
{
    std::ostringstream o;
    o << std::scientific << std::setprecision(3) << v;
    return o.str();
}

void announceMurphreeAboveOne(double Emv, int verbosity)
{
    if (Emv > 1.0 && verbosity >= 1)
        std::cout << "  [column] Murphree vapour efficiency E_MV = " << Emv
                  << " EXCEEDS 1.  That is physical on a cross-flow tray whose"
                     " liquid is not well mixed (the vapour meets liquid richer"
                     " than the outlet), and is measured on industrial columns."
                     "  NOT CHECKED: the plug-flow ceiling, which needs the point"
                     " efficiency and mV/L -- neither is declared here.\n";
}

} // namespace columnInternal
} // namespace Choupo
