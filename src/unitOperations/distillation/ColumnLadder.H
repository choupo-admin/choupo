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
Namespace
    Choupo::columnLadder

Description
    THE LADDER OF A COLUMN'S NEWTON (C566 S6c, S8).

    ONE HOME EACH for the continuations and the retry that the simultaneous
    MESH and the full MESH ran twice (S8): the K_a continuation, the
    catalyst-mass continuation (the adaptive one) and the retry from the
    thermodynamic profile.  Each takes the PROBLEM as callables (the Newton to
    run from a start, the continuation parameter's setter, the rung's
    preparation), so the constant-molal and the full residual walk the same
    loop with the same rule and the same announcement.

    THE ONE OPTIONS BUILDER (S6c).

    The simultaneous MESH and the full MESH each declared the same box
    ingredients inline: the tolerance, the parallel finite differences, and
    the saturation range of the components fed that bounds every stage
    temperature in [0.5 Tsat,min, 1.2 Tsat,max].  They are built here once;
    each caller still declares its own layout box, globalisation and
    structure, which differ.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "solver/NewtonND.H"
#include "thermo/ThermoPackage.H"

#include <cstddef>
#include <functional>
#include <string>
#include <utility>
#include <vector>

namespace Choupo::columnLadder {

//  A column Newton's base: tolerance 1e-9, `maxIter`, parallel finite differences
//  (the MESH residual is a pure function, thread-safe).
solver::NDOptions baseNewtonOptions(int maxIter);

//  The coldest pure saturation temperature at the TOP's pressure and the hottest at the
//  SUMP's (C765; the same P on a uniform column) of the components fed (0, 0 when none has a
//  saturation curve).
struct SaturationRange { scalar tsMin = 0.0; scalar tsMax = 0.0; };

SaturationRange feedSaturationRange(const ThermoPackage& thermo, scalar Ptop, scalar Pbottom, std::size_t N,
                                    std::size_t n, const std::vector<scalar>& Ffeed,
                                    const std::vector<sVector>& zfeed);

//  K_a CONTINUATION (DEV.md 5 A7).  The target is K_eff = K_a exp(-(1 - s) lnOffset),
//  s from 0 (the seed satisfies it) to 1 (the declared column): the full step s = 1 is
//  tried FIRST; a step that fails is halved and retried from the last accepted s, a
//  step that succeeds doubles.  Below 1/64 it gives up (not converged, never quietly
//  returned).  `setS` sets the continuation parameter (called with 1 at the end),
//  `solveFrom` runs the Newton from a start.  `announceHead` is the verbosity-2 line
//  up to " in N continuation step(s)"; "" prints nothing.
solver::NDResult kaContinuation(const std::function<void(scalar)>& setS,
                                const std::function<solver::NDResult(const sVector&)>& solveFrom,
                                const sVector& uStart, int verbosity,
                                const std::string& announceHead,
                                const std::function<void(const sVector&)>& onFirstAccepted = nullptr);
//  `onFirstAccepted(x)` (S9a) is called once, with the iterate of the first accepted step and the
//  continuation parameter still at that step (the C545 audit reads the closed form there).

//  CATALYST-MASS CONTINUATION (the adaptive one, C233).  The reaction is switched on at a
//  fraction s of the declared catalyst mass, s raised by growth (x3) while the Newton
//  converges and bisected toward the last accepted s when it does not (floor: a step of
//  1e-4).  s = 1 is the declared column; the column is NOT converged unless it is reached.
//  `setScale` sets s (called with 1 at the end).  `stepLabel` prefixes the verbosity-3
//  per-step line ("kinetic full MESH"); `announceHead` is the verbosity-2 line up to
//  " in N continuation step(s)".
solver::NDResult catalystContinuation(const std::function<void(scalar)>& setScale,
                                      const std::function<solver::NDResult(const sVector&)>& solveFrom,
                                      const sVector& uStart, int verbosity,
                                      const std::string& stepLabel, const std::string& announceHead);

//  THE RETRY FROM THE THERMODYNAMIC PROFILE (C184 slice 2).  The same equations are
//  re-solved from the profile; the verdict is the problem's own residual; the first
//  attempt's iterate is kept when the retry fails too.  Optional by construction: a
//  refusal during the retry is announced and the first result stands.
struct ThermoRetry
{
    std::string rung;            // "simultaneous" / "fullMESH" / ...
    std::string failedRun;       // names the run that did not converge
    std::string firstStopped;    // "the default seed" / "the CMO-seeded run"
    scalar      firstResidual = 0.0;
    //  evidence frozen before the profile is built
    std::function<void()> freezeFirstAttempt;
    //  the profile (T, x); false with a reason when it cannot be built
    std::function<bool(sVector&, std::vector<sVector>&, std::string&)> thermodynamicSeed;
    //  announcement of the rung (rung, failedRun, outcome, rescued)
    std::function<void(const std::string&, const std::string&, const std::string&, bool)> announce;
    //  the problem's state set for the retry (outside the guarded block)
    std::function<void(const sVector&, const std::vector<sVector>&)> prepare;
    //  the Newton phases from the profile (inside the guarded block); may adjust the profile
    std::function<solver::NDResult(sVector&, std::vector<sVector>&)> run;
    //  the retry converged: it replaces the first attempt
    std::function<void(const solver::NDResult&)> onRescued;
    //  the retry failed or was refused: the first attempt's state and iterate stand
    std::function<void()> keepFirst;
};
//  Returns the note of a retry that did not rescue the column ("" when it did).
std::string thermodynamicRetry(const ThermoRetry& r);

//  THE RUNG "reaction-off seed" (C566 S10, ruling e of the MESH-core design).
//  SCOPE, exactly: the constant-molal phase 1 (reaction OFF) of a column that carries a
//  `reaction` block, under the default `newton bounded`.  With the reaction off the
//  products nobody feeds sit on x = 0, a degenerate face the fraction-to-boundary rule
//  turns into a wall, so this one solve runs the LEGACY Newton: monotone line search,
//  no box (lower, upper, typX cleared), fraction refusals off.  It only SEEDS: phase 2,
//  the full MESH and every column without a `reaction` block run the bounded Armijo
//  contract, and a case that declares `newton legacy;` is already legacy throughout
//  (the rung does not apply to it).  Announced at verbosity >= 1, each time it runs.
//  `opts` is set for the solve and restored to `boxedOpts` after it; `refuseFractions`
//  is switched off for the solve and back on after it; `phase1` runs the Newton.
extern const char* const kReactionOffSeedRung;
bool reactionOffSeedApplies(bool hasReactionBlock, bool newtonBounded);
solver::NDResult reactionOffSeed(solver::NDOptions& opts, const solver::NDOptions& boxedOpts,
                                 bool& refuseFractions,
                                 const std::function<solver::NDResult()>& phase1, int verbosity);

//  THE PSEUDO-TRANSIENT RUNGS (C538 P1, Young): after the seed ladder has failed, the
//  march (rung 2) and, if its hand-off stalled, the march again to a tight hand-off
//  (rung 3).  Same equations, same Newton as the finisher; the first attempt's iterate
//  is kept when the march fails too.  Announced on stderr.
struct PseudoTransientRungs
{
    std::string unitName;
    std::function<void()> freezeFirstAttempt;                         // if not already frozen
    std::function<solver::NDResult(const std::string&)> march;        // the march, by rung label
    std::function<void()> restoreFirst;                               // the first attempt's options and flags
    std::function<std::pair<scalar, int>()> tighten;                  // rung 3's settings -> {handOffTol, maxSteps}
    std::function<void()> untighten;
    std::function<void(const solver::NDResult&)> onRescued;
};
void pseudoTransientRungs(const PseudoTransientRungs& p);

} // namespace Choupo::columnLadder
