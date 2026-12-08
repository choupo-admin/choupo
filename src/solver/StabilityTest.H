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
    Choupo::solver

Description
    Michelsen tangent-plane-distance (TPD) stability test, simplified
    for the educational target.  Reference: Michelsen (1982),
    "The Isothermal Flash Problem. Part I. Stability".

    Given a feed composition z at (T, P) and the activity-coefficient
    model of one phase, the test asks:

        "Is there another composition y at which the chemical potential
         of every component lies strictly below the tangent plane drawn
         at z ?"

    If yes (TPD < 0), the feed is unstable and a phase split exists.
    The converged y is then a sound initial guess for the dominant
    incipient phase in a 2-phase Rachford-Rice solve.

    Numerical procedure (successive substitution on Y, where y = Y/ΣY):

        h_i      = ln(z_i  · γ_i(z) )
        Y_i^{0}  = small bias toward a single pure component (one trial
                   per pure component is sufficient for binary; more for
                   higher dimensions)

        Y_i^{m+1}    = exp(h_i - ln γ_i(y^{m}) )
        y^{m+1}      = Y^{m+1} / Σ Y^{m+1}
        tm(Y)        = 1 + Σ Y_i (ln Y_i + ln γ_i(y) - h_i - 1)

        converged → check  ΣY > 1  (or tm < 0  for stability decision)

    The ln γ_i(y) term is the test: without it tm is -g^E(y)/RT at the
    trivial point Y = z, and every liquid with a positive excess Gibbs
    energy reads "unstable" (DEV.md 4c C123, finding 5 -- this formula
    was written here, and computed, without it).  The trajectory minimum
    of the TRUE tm is kept over every iterate visited: a Y with tm < 0 is
    a proof of instability whether or not the iteration then drifts back
    to the trivial point.

    For multi-component, runs one probe per pure-component starting
    point and keeps the most stable (lowest tm) one.

    SECOND-ORDER FINISH (C550 S1; opt-in, `StabilityStarts::secondOrder`).
    Michelsen & Mollerup (2007), Thermodynamic Models, 2nd ed., Ch. 10
    sec. 9 "Procedures for minimizing tm", p. 269, eqs. (53)-(55): with

        alpha_i = 2 sqrt(W_i)                                          (53)
        g_i     = sqrt(W_i) ( ln W_i + ln gamma_i(w) - h_i )           (54)
        H_ij    = delta_ij ( 1 + g_i / alpha_i )
                  + sqrt(w_i w_j) M_ij                                 (55)

    (w = W / sum W; M_ij = N d ln gamma_i / d n_j, the mole-number form
    of ActivityModel::lnGammaDerivatives, standing where the book writes
    Phi_ij; the book writes fugacity coefficients and d_i for this file's
    h_i.  The second term of (55) is here DERIVED from (54), d g_i/d alpha_j
    = sqrt(W_i W_j) d ln gamma_i / d W_j, and checked against differences
    in test/stability_second_order_check.cpp; the book's definition of
    Phi_ij, in its Ch. 9, was not read).  W is UNNORMALISED, so no simplex constraint enters
    and M is used as stored.  "A restricted step procedure is recommended,
    where step length control is accomplished by addition of a constant
    term to the diagonal of H" (p. 269): here the constant is raised until
    H + lambda I is positive definite, alpha stays positive and tm falls.

    Each probe's Newton starts from the probe's TRAJECTORY MINIMUM (the
    lowest tm the substitution visited), never from the substitution's
    last iterate, which for a symmetric model is the trivial point.  tm
    never rises along the Newton, so a start below zero cannot end at
    W = z (tm = 0 there).  Convergence to y = z (every mole fraction
    within tmMarginalDistinct of the feed) is REFUSED as a result and
    counted; a stationary point whose Hessian is not positive definite is
    a saddle, counted and not returned.  What is returned are MINIMA.
    A finish can only DEEPEN a tm the substitution already found, or add
    a minimum (possibly positive, the book's case ii) from a start that
    had none: it never changes the sign of a proven instability.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "thermo/phase/Phase.H"

#include <string>
#include <vector>

namespace Choupo::solver {

//  One converged MINIMUM of tm (second-order finish only).  At a stationary
//  point tm = 1 - sum W (Michelsen & Mollerup 2007, p. 268, eq. 47).
struct TpdMinimum
{
    sVector   y;                      // composition of the trial phase
    scalar    tm         = 0.0;       // tm at the minimum
    scalar    gradient   = 0.0;       // max |g_i| there (eq. 54)
    int       probeIndex = -1;        // the probe whose trajectory minimum started it
    int       iterations = 0;         // Newton iterations of that finish
};

struct StabilityResult
{
    bool      unstable   = false;     // true if a phase split was detected
    scalar    tmMin      = 0.0;       // smallest tm found across all probes
    sVector   trialY;                 // converged composition of incipient phase
    int       iterations = 0;
    int       probeIndex = -1;        // which pure-component probe gave tmMin
    //  MARGINAL (C553 a): the test did not cross tmTol, yet a trial phase
    //  DISTINCT from the feed has tm below the arithmetic floor.  tm is
    //  exactly 0 at Y = z and a negative value at any other Y is a proof of
    //  instability, so this is a real, weak instability (the neighbourhood
    //  of a plait or consolute point, where tm goes to zero quadratically
    //  with the distance between the layers).  `unstable` stays false: the
    //  caller must either CONFIRM the split by solving it or ANNOUNCE the
    //  verdict as marginal; it is never published silently as one liquid.
    bool      marginal   = false;

    //  SECOND-ORDER FINISH (C550 S1).  All of it stays empty / zero unless
    //  the caller asked (`StabilityStarts::secondOrder`).  `tmMin` and
    //  `trialY` above are then the deepest of the first-order trajectory
    //  minima and the converged minima; `tmMinFirstOrder` keeps what the
    //  substitution alone had found, so the two can be printed side by side.
    bool      secondOrder          = false;   // the finish ran
    bool      analyticDerivatives  = false;   // the model's own d ln gamma / d n
    std::vector<TpdMinimum> minima;           // distinct minima, lowest tm first
    scalar    tmMinFirstOrder      = 0.0;
    int       firstOrderIterations = 0;       // substitution steps, all probes
    int       probes               = 0;
    int       newtonIterations     = 0;       // all probes
    int       gammaEvaluations     = 0;       // ln gamma calls of the finish
    int       derivativeEvaluations = 0;      // d ln gamma / d n calls of the finish
    int       refusedTrivial       = 0;       // finishes that converged to y = z
    int       saddles              = 0;       // stationary, Hessian not positive definite
    int       notConverged         = 0;       // iteration or step budget spent
};

//  The marginal band's inner edge.  tm is dimensionless (a Gibbs energy per
//  mole of trial phase over RT), so the floor is already relative to the
//  problem's scale: 1e-8 is four orders above the roundoff of evalTm (1e-12)
//  and of any activity model's own iteration, and a trial closer to the feed
//  than 1e-3 in every mole fraction is the trivial point, not a phase.
constexpr scalar tmMarginalFloor    = 1.0e-8;

//  The flash's own refusal threshold: a trial phase with tm below this makes
//  the test say `unstable` (the default of `michelsenTPD`'s `tmTol`).  The
//  stability certificate of the flash (C655) proves on the SAME number, so
//  the proof and the search judge on one band.
constexpr scalar tmRefusalThreshold = -1.0e-3;
constexpr scalar tmMarginalDistinct = 1.0e-3;

//  EXTRA TRIAL STARTS (C538 slice A).  The default is the flash's own set
//  (one start per pure component plus one perturbed feed), unchanged byte for
//  byte.  A caller that must not miss a gap far from every vertex (the
//  column's stage liquids) asks for the binary midpoints (x_i = x_j = 0.5,
//  every pair) and may pass compositions of its own (neighbouring stages).
//  They are starts, not a proof: a test that finds no tm < 0 does not prove
//  stability.
struct StabilityStarts
{
    bool                 binaryMidpoints = false;
    std::vector<sVector> compositions;
    //  C550 S1: finish every probe by the restricted-step Newton on tm (see
    //  the file header).  Default false: the first-order path, byte for byte.
    //  The isothermal flash asks for it under `model tpdNewton;` (C550 S3a).
    bool                 secondOrder = false;
};

// Run the Michelsen stability test.
//   phase  — the liquid phase whose γ(T,x) is queried
//   T      — temperature [K]
//   P      — pressure [bar]  (unused for liquid γ models but kept uniform)
//   z      — feed composition (Σz = 1)
//   tmTol  — threshold for declaring instability (typical: -1e-3 to 0);
//            between tmTol and -tmMarginalFloor the result is `marginal`
StabilityResult michelsenTPD(const Phase&    phase,
    scalar          T,
    scalar          P,
    const sVector&  z,
    scalar          tmTol     = tmRefusalThreshold,
    int             maxIter   = 100,
    scalar          ssTol     = 1.0e-6,
    const StabilityStarts& extra = StabilityStarts{});

//  The work line of a second-order test (C550 S1): probes, substitution steps,
//  Newton iterations, evaluations, the minima with their tm and composition,
//  what was refused (y = z), saddles, and tm_min before and after the finish.
//  Empty when the finish did not run.
std::string secondOrderWorkLine(const StabilityResult& r);

} // namespace Choupo::solver
