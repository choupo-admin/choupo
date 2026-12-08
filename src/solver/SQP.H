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
    Hand-rolled line-search Sequential Quadratic Programming for the
    nonlinear program

        min_x   f(x)
        s.t.    h_j(x) =  0      (equalities)
                g_k(x) <= 0      (inequalities)
                lo <= x <= hi    (box bounds)

    Primary reference (public-domain method, NOT a port of any code):
      Nocedal & Wright, Numerical Optimization, 2nd ed. (2006), Ch. 18
        (line-search SQP, damped-BFGS Hessian, L1 merit function;
         eq. 18.29 for the merit directional derivative).
      Powell (1978), "A fast algorithm for nonlinearly constrained
        optimization calculations", Lecture Notes in Mathematics 630
        (the damped-BFGS modification rule).

    Each iteration:
      1. Linearise f and the constraints at x (FD gradients).
      2. Solve the convex QP (activeSetQP) for the step d and the QP
         multipliers lambda.
      3. damped-BFGS update of the LAGRANGIAN Hessian B (kept SPD).
      4. L1 merit + Armijo backtracking line search for the step length.
      5. KKT termination test (stationarity, feasibility, complementarity).

    Glass-box: every iteration announces the BFGS theta, the merit mu, the
    active set, the Lagrange multipliers (shadow prices), and the Armijo
    alpha.  At the optimum it prints the 5-line KKT certificate.

    Everything is finite-difference (no analytic sensitivities) -- the
    objective and the FULL constraint Jacobian come from ONE perturbation
    of each variable, so a forward-difference iteration costs n+1
    evaluations of the response callback (central: 2n).

    Failed computations are not results (C178, 2026-10-27): a derivative is
    never built from a failed evaluation (the other side is used, announced;
    both failing stops the SQP unconverged, naming the variable), and a QP
    subproblem the active-set solver reports INFEASIBLE is solved under
    Powell's (1978) relaxation -- the residuals the step must remove scaled
    by the largest consistent theta in [0, 1], announced -- and the SQP stops
    unconverged when even theta = 0 has no solution.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <functional>
#include <limits>
#include <string>
#include <vector>

namespace Choupo::solver {

// A single evaluation of all responses at a point x.
//   f      : objective value
//   h      : equality residuals  (h_j(x), to be driven to 0)
//   g      : inequality values   (g_k(x), feasible when <= 0)
struct SQPResponse
{
    scalar  f = 0.0;
    sVector h;
    sVector g;
    bool    ok = true;     // false if the underlying model failed at x
};

using SQPEvaluator = std::function<SQPResponse(const sVector& x)>;

//  C587 S-A5: several points at once, the responses in the ORDER OF THE LIST
//  (the evaluation pool).  Used only by the fixed-step finite differences.
using SQPBlockEvaluator =
    std::function<std::vector<SQPResponse>(const std::vector<sVector>& xs)>;

// Per-iteration trace handed to the optional callback.
struct SQPTrace
{
    int     iteration   = 0;
    sVector x;
    scalar  f           = 0.0;
    sVector h;                 // equality residuals
    sVector g;                 // inequality values
    std::vector<bool> gActive; // which inequalities are active at the QP soln
    sVector lambdaEq;          // equality multipliers (shadow prices)
    sVector lambdaIneq;        // inequality multipliers (shadow prices)
    scalar  kktStat     = 0.0; // ||grad L||inf
    scalar  kktFeasEq   = 0.0; // max|h|
    scalar  kktFeasIneq = 0.0; // max g+
    scalar  kktCompl    = 0.0; // max|lambda_k g_k|
    scalar  theta       = 1.0; // damped-BFGS damping factor this step
    bool    bfgsSkipped = false;
    scalar  mu          = 0.0; // L1 merit penalty
    scalar  alpha       = 1.0; // Armijo step length accepted
    bool    watchdog    = false; // full step forced this iteration
    std::string note;
    //  C496: filled only by the optional paths (adaptiveFd).  fdReport says
    //  which differencing step each variable took and why; sigmaLam* are the
    //  error bars the gradient noise puts on the multipliers (NaN = unknown).
    std::string fdReport;
    sVector sigmaLamEq;
    sVector sigmaLamIneq;
};

struct SQPResult
{
    sVector x;
    scalar  f = 0.0;
    sVector lambdaEq;
    sVector lambdaIneq;
    int     iterations  = 0;
    int     evaluations = 0;     // response-callback calls
    bool    converged   = false;
    bool    feasible    = false; // start (and finish) feasible enough to trust
    std::string reason;
    //  Finite differences taken ONE-SIDED because the other side's model
    //  evaluation failed (C178): each is announced in the iteration trace;
    //  this is the count, for the final report.
    int     fdOneSided  = 0;
    //  Iterations whose QP linearisation was INCONSISTENT with the box and
    //  was solved under Powell's (1978) relaxation (C178): announced in the
    //  trace with the theta used; this is the count.
    int     relaxedSteps = 0;

    // The 5 KKT residuals at the returned point (the certificate).
    scalar  kktStat     = 0.0;
    scalar  kktFeasEq   = 0.0;
    scalar  kktFeasIneq = 0.0;
    scalar  kktCompl    = 0.0;
    scalar  kktDualFeas = 0.0;   // max(0, -min lambda) over active ineqs

    //  C496 (adaptiveFd only): error bars of the final multipliers, empty
    //  otherwise; a bar larger than the multiplier means "not resolved".
    sVector sigmaLamEq;
    sVector sigmaLamIneq;
    int     restarts     = 0;    // BFGS restarts after a failed line search
    //  C496 (adaptiveFd only).  ineqActive: which user inequalities were
    //  active in the final QP (an inactive row has multiplier exactly 0 and
    //  NO error bar: NaN).  statBar: the error bar the gradient noise puts on
    //  ||grad L||inf at the returned point (NaN = unavailable: the noise was
    //  not measured).  certified: the KKT test was met AND the gradient was
    //  re-estimated AT the returned point AND statBar <= the tolerance used
    //  (scaled tolerance, see SQPOptions::scaledStationarity).  converged is
    //  true only when certified is.  stationaryUncertified: the residuals
    //  met their tolerances but the bar did not allow the claim.
    std::vector<bool> ineqActive;
    scalar  statBar      = std::numeric_limits<scalar>::quiet_NaN();
    scalar  statTolUsed  = 0.0;
    //  The tolerances USED by the verdict (scaled): the worst component's residual
    //  and its tolerance, the bar and tolerance of the component whose bar binds,
    //  and the complementarity tolerance.  Per component: tol_j = tolStat S_j.
    scalar  statRes      = std::numeric_limits<scalar>::quiet_NaN();
    scalar  statResTol   = 0.0;
    scalar  complTolUsed = 0.0;
    bool    certified    = false;
    bool    stationaryUncertified = false;
    //  C561 (b): the stationarity tolerance of some component was raised to the rounding
    //  bar of the gradient (every response's noise at eps |f|); the driver announces it
    bool    roundingFloorUsed = false;
};

struct SQPOptions
{
    int     maxIter      = 100;

    // KKT tolerances (N&W-style).
    scalar  tolStat      = 1.0e-5;   // ||grad L||inf
    scalar  tolFeasEq    = 1.0e-6;   // max|h|
    scalar  tolFeasIneq  = 1.0e-6;   // max g+
    scalar  tolCompl     = 1.0e-6;   // max|lambda g|

    // Finite-difference gradients.
    scalar  fdStep       = 1.0e-5;   // relative step
    bool    central      = false;    // forward (n+1) default; central (2n) opt-in
    sVector typX;                    // typical magnitudes (for the FD step);
                                     //   empty -> uses max(|xj|, 1).

    // Merit / line search.
    scalar  armijoC1     = 1.0e-4;   // sufficient-decrease constant
    scalar  alphaMin     = 1.0e-8;   // smallest backtracking step
    scalar  muSafety     = 1.10;     // mu >= muSafety * ||lambda||inf

    // The ONLY Maratos mitigation in v1: accept the full step every K iters.
    int     watchdogEvery = 5;

    //  C496, OPTIONAL, both off by default (every shipped case byte-identical).
    //  adaptiveFd (outerDict `fdMode auto;`): the step of each variable comes
    //    from the response's own noise (estimated from points close together)
    //    and curvature, forward or central per variable, never across a bound;
    //    the Armijo test is relaxed by the merit's noise, gradients computed
    //    for the BFGS update are reused by the next iteration, and a failed
    //    line search restarts once from B = I with central differences before
    //    stopping.  Sources: Shi, Xuan, Oztoprak & Nocedal (2021) eq. 2.13,
    //    2.14 and Procedure I; More & Wild (2011) for the noise estimate.
    //    The relaxed Armijo test is our simplified form, NOT their eq. 2.19.
    //    The agreement factor 4 and the sign-change rule of the noise estimate,
    //    the second (quarter-width) stencil, the bounds for responses whose
    //    curvature the noise hides, the multiplier bars and the certificate
    //    rule are OUR OWN rules.  A verdict `converged` needs the gradient
    //    re-estimated at the point and its error bar below the tolerance.
    bool    adaptiveFd   = false;

    //  C649, OPTIONAL (outerDict `hessianUpdate dfp;`; default bfgs = today's
    //  run bit for bit).  The quasi-Newton update of the Lagrangian Hessian B:
    //  false = damped BFGS (Powell 1978), true = damped DFP (Davidon 1959;
    //  Fletcher & Powell 1963) written in its DIRECT form on B,
    //      B+ = (I - rho r s^T) B (I - rho s r^T) + rho r r^T,  rho = 1/(s^T r),
    //  which is algebraically the DFP update of the inverse H = B^-1 (the QP
    //  consumes B, so B is what is carried).  Both use the same Powell-damped
    //  r and the same skip rule, so s^T r > 0 and B stays SPD under either.
    //  Theory Guide sec:sqp-dfp-bfgs.
    bool    dfpUpdate    = false;

    //  C496 F11 (adaptiveFd only): the stationarity tolerance is tolStat times
    //  S = max(1, ||grad f||inf, max_i |lambda_i| ||grad c_i||inf), the size
    //  of the terms whose cancellation grad L measures (a scaling of our own,
    //  in the spirit of the usual relative dual-infeasibility test); the step
    //  must also be small (||d||inf <= 1e-4 max(1,|x|)) and the complementarity
    //  tolerance is tolCompl max(1, ||lambda||inf).  Off: the absolute tolerances.
    bool    scaledStationarity = true;

    //  C587 S-A5, OPTIONAL (empty = today's run): the perturbed points of one
    //  fixed-step gradient are handed to this function in one list; the
    //  differences are then formed exactly as before.  Not read under
    //  adaptiveFd.
    SQPBlockEvaluator evalBlock;

    // Per-iteration callback (logging / CSV).
    std::function<void(const SQPTrace&)> onIter;
};

// Solve the NLP.  x0 is the (bound-clipped) start; lo/hi are the box bounds
// (use +/-inf where unbounded).  nEq / nIneq tell the solver how many
// equality / inequality responses the evaluator returns.
SQPResult sqp(const SQPEvaluator& eval,
              const sVector&      x0,
              const sVector&      lo,
              const sVector&      hi,
              std::size_t         nEq,
              std::size_t         nIneq,
              const SQPOptions&   opts);

// A response is USABLE when the model evaluated, every number is finite and
// it carries exactly nEq / nIneq residuals (C178).
bool usableResponse(const SQPResponse& r, std::size_t nEq, std::size_t nIneq);

// THE fixed-step finite differences of f and of every constraint, from ONE
// perturbation per variable (forward: n evaluations beside `base`; central:
// 2n), step h_j = fdStep max(|x_j|, typX_j).  One home: sqp() calls it when
// adaptiveFd is off, and the process optimiser's interior-point back-end
// (outerDriver, `method interiorPoint`) calls it for its gradient and
// Jacobian.  A derivative is never built from a failed evaluation: the other
// side is taken, announced in `fdNote` and counted in `oneSided`; both sides
// failing returns false with `fdFailure` naming the variable and the step.
// With a box (lo, hi; optional) a side outside it is not evaluated at all and
// counts as a side that cannot be taken.
bool fdResponseGradients(const SQPEvaluator& E, const sVector& x, const SQPResponse& base,
                         std::size_t nEq, std::size_t nIneq,
                         scalar fdStep, bool central, const sVector& typX,
                         sVector& gradF, std::vector<sVector>& Jh, std::vector<sVector>& Jg,
                         int& oneSided, std::string& fdNote, std::string& fdFailure,
                         const sVector* lo = nullptr, const sVector* hi = nullptr,
                         const SQPBlockEvaluator* block = nullptr);

// Glass-box self-checks: solve the Hock-Schittkowski problems HS35, HS21,
// HS71 (analytic objectives/constraints, gradients via FD-of-analytic) and
// assert convergence to the published optima within 1e-4.  Returns the
// worst optimum error seen; throws std::runtime_error on any failure
// (merge-blocking gate).  These isolate the SQP algorithm from simulator
// noise.
scalar verifySQP(int verbosity = 0);

// C496: the same problems under the noise-aware differences (adaptiveFd), clean
// and with 1e-7 noise; throws on a miss.  Run by cases that select fdMode auto.
scalar verifySQPAdaptive(int verbosity = 0);

} // namespace Choupo::solver
