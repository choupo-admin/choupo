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

#include "StabilityTest.H"

#include "thermo/PropertyDomainError.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/phase/LiquidPhase.H"
#include "thermo/activityCoefficient/HenryMixedSolventActivity.H"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <limits>
#include <stdexcept>

namespace Choupo::solver {

namespace {

// One probe of the Michelsen iteration with a single starting bias.
struct ProbeOutcome
{
    sVector  Y;            // final mole-vector (not normalised)
    sVector  y;            // final composition  y = Y / ΣY
    scalar   tm;           // tangent-plane-distance value at convergence
    int      iters;
    bool     ok;
    //  C682 S4 (StabilityTest.H, "TERMINATION IS THE STATIONARITY RESIDUAL").
    bool     stepExitContinued = false;   // step under ssTol with the residual open
    bool     trivialApproach   = false;   // Michelsen's r_t test ended the substitution
    scalar   residual = std::numeric_limits<scalar>::infinity();  // last one read
};

//  The activity-model liquid as a trial phase: the arithmetic the test has
//  always done (gamma <= 0 reads ln gamma = 0), behind the one interface.
class ActivityTrialPhase : public TrialPhase
{
public:
    ActivityTrialPhase(const Phase& phase, scalar T, const ActivityModel* activity)
        : phase_(phase), T_(T), activity_(activity) {}
    bool lnCoefficient(const sVector& w, sVector& lnC) const override
    {
        const auto g = phase_.activityCoefficients(T_, w);
        lnC.resize(w.size());
        for (std::size_t i = 0; i < w.size(); ++i)
            lnC[i] = (g[i] > 0.0) ? std::log(g[i]) : 0.0;
        return true;
    }
    bool derivatives(const sVector& w, sVector& M) const override
    {
        if (!activity_) return false;
        sVector dT;
        activity_->lnGammaDerivatives(T_, w, M, dT);
        return true;
    }
private:
    const Phase&         phase_;
    scalar               T_;
    const ActivityModel* activity_;
};

//  M_ik = N d ln c_i / d n_k at composition wv by central differences in mole
//  numbers (one-sided where w_k is at or near zero); `evals` counts the
//  coefficient calls.
void differencedM(const TrialPhase& trial, const sVector& wv, sVector& M, int& evals)
{
    const std::size_t n = wv.size();
    M.assign(n * n, 0.0);
    const scalar step = 1.0e-6;
    sVector np(n), lp(n), lm(n);
    for (std::size_t k = 0; k < n; ++k)
    {
        const bool oneSided = wv[k] < 2.0 * step;
        auto shifted = [&](scalar d, sVector& lg)
        {
            scalar s = 0.0;
            for (std::size_t i = 0; i < n; ++i) { np[i] = wv[i] + (i == k ? d : 0.0); s += np[i]; }
            for (auto& v : np) v /= s;
            trial.lnCoefficient(np, lg);
            ++evals;
        };
        shifted(step, lp);
        shifted(oneSided ? 0.0 : -step, lm);
        const scalar den = oneSided ? step : 2.0 * step;
        for (std::size_t i = 0; i < n; ++i) M[i * n + k] = (lp[i] - lm[i]) / den;
    }
}

// The modified tangent-plane distance at a raw mole-number vector Y, with
// lnGamma = ln gamma_i(y) at its composition y = Y / sum Y:
//
//     tm(Y) = 1 + sum_i Y_i ( ln Y_i + ln gamma_i(y) - h_i - 1 )
//
// THE ln gamma TERM IS THE TEST (DEV.md 4c C123, finding 5).  This helper
// used to omit it, which made `tm` equal -g^E(y)/RT at the trivial point
// Y = z and -(sum Y_i ln gamma_i) off it: any liquid with a positive excess
// Gibbs energy above 1e-3 RT was declared UNSTABLE, so the LL flash ran its
// minimisation on stable feeds and the advisory on the converged phases
// fired "tm = -0.18 ... -0.33" on phases that reproduce measured tie lines
// -- the phases' own -g^E/RT.  A point with the true tm < 0 is a PROOF that
// splitting off a little of y lowers the Gibbs energy; a point of the old
// function proved nothing.
scalar evalTm(const sVector& Y, const sVector& lnGamma, const sVector& h)
{
    scalar tm = 1.0;
    for (std::size_t i = 0; i < Y.size(); ++i)
    {
        const scalar Yi = std::max(Y[i], 1.0e-30);
        tm += Yi * (std::log(Yi) + lnGamma[i] - h[i] - 1.0);
    }
    return tm;
}

ProbeOutcome runProbe(const TrialPhase& trial,
    const sVector&  h,            // h_i = ln(z_i c_i(z))
    const sVector&  z,
    sVector         Y0,           // initial Y (will be normalised)
    int             maxIter,
    scalar          ssTol,
    bool            residualExit, // the equation-of-state path's exits
    scalar          residualTol)
{
    const std::size_t n = Y0.size();
    sVector Y = Y0;

    // -----------------------------------------------------------------
    //  Symmetric LLE (e.g. water/nButanol with the same NRTL on both
    //  phases) has the feed composition Y = z as a *spurious* trivial
    //  fixed point of the SS iteration: the gradient of TPD vanishes
    //  there and the iteration drifts back to it even from a strongly
    //  biased start.  But the trajectory traverses the non-trivial
    //  minimum on the way; if we record the lowest tm visited along
    //  the path (rather than only the endpoint) we capture the real
    //  incipient-phase composition.  This is a cheap alternative to
    //  the full Michelsen 2nd-order Newton on TPD, sufficient for the
    //  binary and ternary LLE cases the simulator currently targets.
    // -----------------------------------------------------------------
    sVector bestY   = Y0;
    scalar  bestTm  = std::numeric_limits<scalar>::infinity();

    //  ln gamma at the composition of a raw Y, and tm there (the trajectory
    //  minimum is taken over every Y visited, the start and the last
    //  iterate included -- each evaluated with ITS OWN ln gamma).
    sVector y(n), lnG(n);
    auto lnGammaAt = [&](const sVector& Yv) -> bool
    {
        scalar sumY = 0.0;
        for (auto v : Yv) sumY += v;
        if (!(sumY > 0.0)) return false;
        for (std::size_t i = 0; i < n; ++i) y[i] = Yv[i] / sumY;
        return trial.lnCoefficient(y, lnG);
    };
    auto visit = [&](const sVector& Yv) -> scalar
    {
        const scalar tm = evalTm(Yv, lnG, h);
        if (tm < bestTm) { bestTm = tm; bestY = Yv; }
        return tm;
    };
    //  The stationarity residual max_i |ln Y_i + ln c_i(Y) - h_i| at a Y whose
    //  ln c is in lnG.  A NaN makes it NaN (never "small").
    auto residualAt = [&](const sVector& Yv) -> scalar
    {
        scalar r = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            if (!(Yv[i] > 1.0e-30)) continue;     // an absent component (z_i floored)
            const scalar v = std::abs(std::log(Yv[i]) + lnG[i] - h[i]);
            if (!(v <= r)) r = v;
        }
        return r;
    };

    bool stepExitContinued = false, trivialApproach = false;
    scalar lastResidual = std::numeric_limits<scalar>::infinity();

    int it = 0;
    bool haveGamma = lnGammaAt(Y);
    for (; haveGamma && it < maxIter; ++it)
    {
        const scalar tmHere = visit(Y);

        if (residualExit)
        {
            lastResidual = residualAt(Y);
            if (lastResidual < residualTol) break;          // stationary
            //  Michelsen (1982) Part I: approach to the trivial solution.
            scalar beta = 0.0;
            for (std::size_t i = 0; i < n; ++i)
                beta += (Y[i] - z[i])
                      * (std::log(std::max(Y[i], 1.0e-30)) + lnG[i] - h[i]);
            if (tmHere > 1.0e-7 && tmHere < 1.0e-3 && beta > 0.0
                && std::abs(2.0 * tmHere / beta - 1.0) < 0.2)
            { trivialApproach = true; break; }
        }

        sVector Y_new(n);
        scalar delta = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            Y_new[i] = std::exp(h[i] - lnG[i]);
            delta   += std::abs(Y_new[i] - Y[i]);
        }

        Y = Y_new;
        haveGamma = lnGammaAt(Y);
        //  The activity path's exit (was: the step alone).  The step must be
        //  small AND the iterate that is returned must be stationary to
        //  tmStationarityTol; otherwise the substitution goes on, counted.
        if (!residualExit && delta < ssTol)
        {
            if (!haveGamma) { ++it; break; }
            lastResidual = residualAt(Y);
            if (lastResidual < std::max(ssTol, tmStationarityTol)) { ++it; break; }
            stepExitContinued = true;
        }
    }
    if (haveGamma) visit(Y);       // the last iterate, with its own ln gamma

    // Final composition + tm taken from the best point seen.
    scalar sumY = 0.0;
    for (auto v : bestY) sumY += v;
    sVector yBest(n);
    for (std::size_t i = 0; i < n; ++i) yBest[i] = bestY[i] / sumY;

    return ProbeOutcome{ bestY, yBest, bestTm, it, sumY > 0.0,
                         stepExitContinued, trivialApproach, lastResidual };
}

// ---------------------------------------------------------------------------
//  SECOND-ORDER FINISH (C550 S1).  Michelsen & Mollerup (2007), Ch. 10
//  sec. 9, p. 269, eqs. (53)-(55); see the header of StabilityTest.H.
// ---------------------------------------------------------------------------

enum class FinishKind { minimum, trivial, saddle, notConverged };

struct FinishOutcome
{
    FinishKind kind = FinishKind::notConverged;
    sVector    W;                 // final unnormalised trial phase
    sVector    y;                 // W / sum W
    scalar     tm       = 0.0;
    scalar     gradient = 0.0;    // max |g_i|
    int        iterations = 0;
    int        gammaEvals = 0;
    int        derivEvals = 0;
};

//  In-place Cholesky of the symmetric n x n matrix A (row-major, lower
//  triangle used) and solution of A x = b.  False when A is not positive
//  definite to working precision: that is the test of a minimum and the
//  trigger of the diagonal shift.
bool choleskySolve(std::vector<scalar> A, const sVector& b, sVector& x)
{
    const std::size_t n = b.size();
    for (std::size_t j = 0; j < n; ++j)
    {
        scalar d = A[j * n + j];
        for (std::size_t k = 0; k < j; ++k) d -= A[j * n + k] * A[j * n + k];
        if (!(d > 1.0e-14)) return false;
        d = std::sqrt(d);
        A[j * n + j] = d;
        for (std::size_t i = j + 1; i < n; ++i)
        {
            scalar v = A[i * n + j];
            for (std::size_t k = 0; k < j; ++k) v -= A[i * n + k] * A[j * n + k];
            A[i * n + j] = v / d;
        }
    }
    x = b;
    for (std::size_t i = 0; i < n; ++i)
    {
        for (std::size_t k = 0; k < i; ++k) x[i] -= A[i * n + k] * x[k];
        x[i] /= A[i * n + i];
    }
    for (std::size_t ii = n; ii-- > 0;)
    {
        for (std::size_t k = ii + 1; k < n; ++k) x[ii] -= A[k * n + ii] * x[k];
        x[ii] /= A[ii * n + ii];
    }
    return true;
}

//  Restricted-step Newton on tm in alpha_i = 2 sqrt(W_i), started at W0 (a
//  probe's trajectory minimum).  `activity` is the liquid's own model when
//  the phase is a LiquidPhase (its lnGammaDerivatives, analytic or its own
//  announced differences); null for any other Phase, whose M is then taken
//  here by central differences in mole numbers.
FinishOutcome newtonFinish(const TrialPhase&    trial,
    const sVector&       h,
    const sVector&       z,
    const sVector&       W0)
{
    const std::size_t n = W0.size();
    const int    maxNewton  = 60;
    const scalar gTol       = 1.0e-10;     // on max |g_i| (dimensionless)
    const scalar lambdaMax  = 1.0e10;

    FinishOutcome out;
    sVector W(n), w(n), lnG(n);
    for (std::size_t i = 0; i < n; ++i) W[i] = std::max(W0[i], 1.0e-30);

    auto lnGammaAt = [&](const sVector& Wv, sVector& wv, sVector& lg) -> bool
    {
        scalar s = 0.0;
        for (auto v : Wv) s += v;
        if (!(s > 0.0) || !std::isfinite(s)) return false;
        for (std::size_t i = 0; i < n; ++i) wv[i] = Wv[i] / s;
        const bool have = trial.lnCoefficient(wv, lg);
        ++out.gammaEvals;
        if (!have) return false;
        for (std::size_t i = 0; i < n; ++i)
            if (!std::isfinite(lg[i])) return false;
        return true;
    };
    //  M_ik = N d ln gamma_i / d n_k at composition wv.
    auto derivativesAt = [&](const sVector& wv, sVector& M)
    {
        ++out.derivEvals;
        if (trial.derivatives(wv, M)) return;
        differencedM(trial, wv, M, out.gammaEvals);
    };

    if (!lnGammaAt(W, w, lnG)) { out.W = W; out.y = w; return out; }
    scalar tm = evalTm(W, lnG, h);
    scalar lambda = 0.0;
    sVector M, g(n), alpha(n), dAlpha(n), Wn(n), wn(n), lnGn(n);
    std::vector<scalar> H(n * n);
    bool converged = false, positiveDefinite = false;

    for (int it = 0; it < maxNewton; ++it)
    {
        derivativesAt(w, M);
        scalar gMax = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            alpha[i] = 2.0 * std::sqrt(W[i]);
            g[i]     = std::sqrt(W[i]) * (std::log(W[i]) + lnG[i] - h[i]);
            gMax     = std::max(gMax, std::abs(g[i]));
        }
        for (std::size_t i = 0; i < n; ++i)
            for (std::size_t j = 0; j < n; ++j)
                H[i * n + j] = std::sqrt(w[i] * w[j]) * 0.5 * (M[i * n + j] + M[j * n + i])
                             + (i == j ? 1.0 + g[i] / alpha[i] : 0.0);
        out.gradient = gMax;
        if (gMax < gTol)
        {
            converged = true;
            sVector dummy;
            sVector zero(n, 0.0);
            positiveDefinite = choleskySolve(H, zero, dummy);
            break;
        }

        //  The restricted step: raise the constant on the diagonal until the
        //  shifted Hessian is positive definite, alpha stays positive and tm
        //  falls (sufficient decrease on the model's own slope).
        bool accepted = false;
        sVector rhs(n);
        for (std::size_t i = 0; i < n; ++i) rhs[i] = -g[i];
        while (lambda <= lambdaMax)
        {
            std::vector<scalar> Hs = H;
            for (std::size_t i = 0; i < n; ++i) Hs[i * n + i] += lambda;
            bool ok = choleskySolve(Hs, rhs, dAlpha);
            scalar slope = 0.0;
            if (ok)
                for (std::size_t i = 0; i < n; ++i)
                {
                    const scalar a = alpha[i] + dAlpha[i];
                    if (!(a > 0.0)) { ok = false; break; }
                    Wn[i]  = 0.25 * a * a;
                    slope += g[i] * dAlpha[i];
                }
            if (ok && lnGammaAt(Wn, wn, lnGn))
            {
                const scalar tmNew = evalTm(Wn, lnGn, h);
                if (tmNew <= tm + 1.0e-4 * slope + 1.0e-15)
                {
                    W = Wn; w = wn; lnG = lnGn; tm = tmNew;
                    accepted = true;
                    break;
                }
            }
            lambda = (lambda > 0.0) ? 10.0 * lambda : 1.0e-3;
        }
        ++out.iterations;
        if (!accepted) break;
        lambda = (lambda <= 1.0e-3) ? 0.0 : 0.1 * lambda;
    }

    out.W = W; out.y = w; out.tm = tm;
    if (!converged) { out.kind = FinishKind::notConverged; return out; }
    scalar d = 0.0;
    for (std::size_t i = 0; i < n; ++i) d = std::max(d, std::abs(w[i] - z[i]));
    if (d <= tmMarginalDistinct)   out.kind = FinishKind::trivial;
    else if (!positiveDefinite)    out.kind = FinishKind::saddle;
    else                           out.kind = FinishKind::minimum;
    return out;
}

//  THE ONE ENGINE: the starts, the substitution, the trajectory minimum, the
//  second-order finish and the verdict, for any trial phase.
StabilityResult runTest(const TrialPhase& trial,
    const sVector& h,
    const sVector& z,
    scalar         tmTol,
    int            maxIter,
    scalar         ssTol,
    const StabilityStarts& extra,
    bool           secondOrder,
    bool           residualExit,
    scalar         residualTol)
{
    const std::size_t n = z.size();

    StabilityResult best;
    best.tmMin = std::numeric_limits<scalar>::infinity();

    // -----------------------------------------------------------------
    //  Michelsen 1982 recommends a small set of canonical starting
    //  points so that every "well" of the TPD surface is found at
    //  least once.  For an n-component system Choupo uses up to 4
    //  starts:
    //
    //    1, 2... n   one probe per pure component (heavy bias on x_k)
    //    n+1          mildly perturbed feed (small step away from z)
    //
    //  For binary systems this gives 3 starts; for ternary 4; etc.
    //  Each probe is one successive-substitution loop on Y; we keep
    //  the trialY with the lowest (most negative) tm.
    // -----------------------------------------------------------------
    scalar tmFirst = std::numeric_limits<scalar>::infinity();
    if (secondOrder)
    {
        best.secondOrder         = true;
        best.analyticDerivatives = trial.analyticDerivatives();
    }

    auto tryProbe = [&](sVector Y0, int probeId) {
        auto out = runProbe(trial, h, z, std::move(Y0), maxIter, ssTol,
                            residualExit, residualTol);
        ++best.starts;
        if (out.stepExitContinued) ++best.stepExitsContinued;
        if (out.trivialApproach)   ++best.trivialApproach;
        if (std::isfinite(out.residual))
            best.residualMax = std::max(best.residualMax, out.residual);
        if (secondOrder)
        {
            //  The finish starts at the probe's trajectory minimum (out.Y is
            //  bestY), never at the substitution's last iterate.
            tmFirst = std::min(tmFirst, out.tm);
            ++best.probes;
            best.firstOrderIterations += out.iters;
            //  A trial phase caught falling into the feed's own bowl is not
            //  finished: its minimum is the trivial one (tm = 0 at W = z).
            if (out.ok && !out.trivialApproach)
            {
                const FinishOutcome f = newtonFinish(trial, h, z, out.Y);
                best.newtonIterations      += f.iterations;
                best.gammaEvaluations      += f.gammaEvals;
                best.derivativeEvaluations += f.derivEvals;
                switch (f.kind)
                {
                    case FinishKind::trivial:      ++best.refusedTrivial; break;
                    case FinishKind::saddle:       ++best.saddles;        break;
                    case FinishKind::notConverged: ++best.notConverged;   break;
                    case FinishKind::minimum:
                    {
                        bool known = false;
                        for (const auto& m : best.minima)
                        {
                            scalar d = 0.0;
                            for (std::size_t i = 0; i < n; ++i)
                                d = std::max(d, std::abs(m.y[i] - f.y[i]));
                            if (d < 1.0e-6) { known = true; break; }
                        }
                        if (!known)
                        {
                            TpdMinimum m;
                            m.y = f.y; m.tm = f.tm; m.gradient = f.gradient;
                            m.probeIndex = probeId; m.iterations = f.iterations;
                            best.minima.push_back(std::move(m));
                        }
                        //  A minimum replaces the trajectory value only when
                        //  it is not above it (tm never rose on the way).
                        if (f.tm <= out.tm) { out.tm = f.tm; out.y = f.y; }
                        break;
                    }
                }
            }
        }
        if (out.tm < best.tmMin)
        {
            best.tmMin      = out.tm;
            best.trialY     = out.y;
            best.iterations = out.iters;
            best.probeIndex = probeId;
        }
    };

    // Probes 1..n: pure-component biased.
    const scalar bias = 0.99;
    for (std::size_t k = 0; k < n; ++k)
    {
        if (std::find(extra.noSelfProbe.begin(), extra.noSelfProbe.end(), k)
            != extra.noSelfProbe.end())
            continue;                                   // C729 S2
        sVector Y0(n, (1.0 - bias) / static_cast<scalar>(std::max<std::size_t>(n - 1, 1)));
        Y0[k] = bias;
        tryProbe(std::move(Y0), static_cast<int>(k));
    }

    // Probe n+1: mildly perturbed feed (catches "weak" instabilities
    // where pure-component starts overshoot into the wrong basin).
    {
        sVector Y0(n);
        for (std::size_t i = 0; i < n; ++i)
            Y0[i] = std::max<scalar>(1.0e-6, z[i] + (i == 0 ? 0.05 : -0.05));
        // Normalise
        scalar s = 0.0;
        for (auto v : Y0) s += v;
        for (auto& v : Y0) v /= s;
        tryProbe(std::move(Y0), static_cast<int>(n));
    }

    //  Extra starts (C538 slice A), after the flash's own, so a caller that
    //  asks for none gets the same probes and the same probeIndex as before.
    int extraId = static_cast<int>(n) + 1;
    if (extra.binaryMidpoints)
        for (std::size_t i = 0; i < n; ++i)
            for (std::size_t j = i + 1; j < n; ++j)
            {
                sVector Y0(n, 1.0e-3);
                Y0[i] = 0.5; Y0[j] = 0.5;
                tryProbe(std::move(Y0), extraId++);
            }
    for (const auto& c : extra.compositions)
    {
        if (c.size() != n) continue;
        sVector Y0(n);
        for (std::size_t i = 0; i < n; ++i) Y0[i] = std::max<scalar>(1.0e-6, c[i]);
        tryProbe(std::move(Y0), extraId++);
    }

    if (secondOrder)
    {
        best.tmMinFirstOrder = tmFirst;
        std::stable_sort(best.minima.begin(), best.minima.end(),
            [](const TpdMinimum& a, const TpdMinimum& b) { return a.tm < b.tm; });
    }

    // Discriminate: tm < tmTol  ⇒  feed is unstable, split exists.
    best.unstable = (best.tmMin < tmTol);
    //  The band between tmTol and the arithmetic floor (C553 a): a weak but
    //  real instability, flagged for the caller to confirm or announce.
    if (!best.unstable && best.tmMin < -tmMarginalFloor && best.trialY.size() == n)
    {
        scalar d = 0.0;
        for (std::size_t i = 0; i < n; ++i)
            d = std::max(d, std::abs(best.trialY[i] - z[i]));
        best.marginal = d > tmMarginalDistinct;
    }
    return best;
}

//  Smallest eigenvalue of the symmetric n x n matrix A (cyclic Jacobi).
scalar symmetricLambdaMin(std::vector<scalar> A, std::size_t n)
{
    for (int sweep = 0; sweep < 60; ++sweep)
    {
        scalar off = 0.0;
        for (std::size_t p = 0; p < n; ++p)
            for (std::size_t q = p + 1; q < n; ++q) off += A[p * n + q] * A[p * n + q];
        if (off < 1.0e-30) break;
        for (std::size_t p = 0; p < n; ++p)
            for (std::size_t q = p + 1; q < n; ++q)
            {
                const scalar apq = A[p * n + q];
                if (apq == 0.0) continue;
                const scalar theta = 0.5 * (A[q * n + q] - A[p * n + p]) / apq;
                const scalar t = (theta >= 0.0 ? 1.0 : -1.0)
                               / (std::abs(theta) + std::sqrt(theta * theta + 1.0));
                const scalar c = 1.0 / std::sqrt(t * t + 1.0), sn = t * c;
                for (std::size_t k = 0; k < n; ++k)
                {
                    const scalar akp = A[k * n + p], akq = A[k * n + q];
                    A[k * n + p] = c * akp - sn * akq;
                    A[k * n + q] = sn * akp + c * akq;
                }
                for (std::size_t k = 0; k < n; ++k)
                {
                    const scalar apk = A[p * n + k], aqk = A[q * n + k];
                    A[p * n + k] = c * apk - sn * aqk;
                    A[q * n + k] = sn * apk + c * aqk;
                }
            }
    }
    scalar lmin = std::numeric_limits<scalar>::infinity();
    for (std::size_t i = 0; i < n; ++i) lmin = std::min(lmin, A[i * n + i]);
    return lmin;
}

} // anonymous

// ---------------------------------------------------------------------------
//  The equation-of-state trial phase (C682 S4).
// ---------------------------------------------------------------------------

bool EosTrialPhase::onLiquidRoot(const sVector& w) const
{
    if (!eos_.hasLiquidRoot()) return false;
    const bool pseudoV = eos_.vapourRootIsPseudo(T_, P_, w);
    const bool pseudoL = eos_.liquidRootIsPseudo(T_, P_, w);
    if (pseudoL && !pseudoV) return false;
    if (pseudoV && !pseudoL) return true;
    if (root_ == EosRoot::vapour) return false;
    if (root_ == EosRoot::liquid) return true;
    const sVector pv = eos_.phi(T_, P_, w), pl = eos_.phiLiquid(T_, P_, w);
    scalar gv = 0.0, gl = 0.0;
    for (std::size_t i = 0; i < w.size(); ++i)
    {
        if (!(w[i] > 0.0)) continue;
        gv += w[i] * std::log(pv[i]);
        gl += w[i] * std::log(pl[i]);
    }
    return gl < gv;
}

bool EosTrialPhase::lnCoefficient(const sVector& w, sVector& lnC) const
{
    try
    {
        const sVector p = onLiquidRoot(w) ? eos_.phiLiquid(T_, P_, w)
                                          : eos_.phi(T_, P_, w);
        lnC.resize(w.size());
        for (std::size_t i = 0; i < w.size(); ++i)
        {
            if (!(p[i] > 0.0) || !std::isfinite(p[i])) return false;
            lnC[i] = std::log(p[i]);
        }
        return true;
    }
    catch (const std::exception&)
    {
        rethrowHardRefusal();
        return false;
    }
}

bool EosTrialPhase::derivatives(const sVector& w, sVector& M) const
{
    try
    {
        sVector dT, dP;
        eos_.lnPhiDerivatives(T_, P_, w, onLiquidRoot(w), M, dT, dP);
        for (auto v : M) if (!std::isfinite(v)) return false;
        return M.size() == w.size() * w.size();
    }
    catch (const std::exception&)
    {
        rethrowHardRefusal();
        return false;
    }
}

bool EosTrialPhase::analyticDerivatives() const
{
    return eos_.hasAnalyticPhiDerivatives();
}

// ---------------------------------------------------------------------------
//  The two public doors.
// ---------------------------------------------------------------------------

StabilityResult michelsenTPD(const Phase&   phase,
    scalar         T,
    scalar         /*P*/,
    const sVector& z,
    scalar         tmTol,
    int            maxIter,
    scalar         ssTol,
    const StabilityStarts& extra)
{
    const std::size_t n = z.size();

    // Reference h_i at the feed.
    auto gamma_z = phase.activityCoefficients(T, z);
    sVector h(n);
    for (std::size_t i = 0; i < n; ++i)
    {
        const scalar zi = std::max(z[i], 1.0e-30);
        const scalar gi = std::max(gamma_z[i], 1.0e-30);
        h[i] = std::log(zi) + std::log(gi);
    }

    const ActivityModel* activity = nullptr;
    if (extra.secondOrder)
        if (const auto* liq = dynamic_cast<const LiquidPhase*>(&phase))
            activity = &liq->activity();

    //  The adapter says "analytic" exactly as the test always did.
    struct Adapter : ActivityTrialPhase
    {
        using ActivityTrialPhase::ActivityTrialPhase;
        bool analytic = false;
        bool analyticDerivatives() const override { return analytic; }
    } trial(phase, T, activity);
    trial.analytic = activity && activity->hasAnalyticDerivatives();

    //  C729 S2: a mixed-group Henry solute seeds no probe of its own.
    StabilityStarts starts = extra;
    if (const auto* liq = dynamic_cast<const LiquidPhase*>(&phase))
        if (const auto* hm = liq->activity().asHenryMixedSolvent())
            for (std::size_t i = 0; i < n; ++i)
                if (hm->isSolute(i)) starts.noSelfProbe.push_back(i);
    StabilityResult r = runTest(trial, h, z, tmTol, maxIter, ssTol, starts,
                                extra.secondOrder, false, 0.0);
    if (r.stepExitsContinued > 0)
    {
        static const bool audit = std::getenv("CHOUPO_TPD_AUDIT") != nullptr;
        if (audit)
            std::fprintf(stderr,
                "[tpd-audit] %d of %d substitutions had a step under %.1e with the"
                " stationarity residual above %.1e and went on (tm_min %.6e)\n",
                r.stepExitsContinued, r.starts, ssTol,
                std::max(ssTol, tmStationarityTol), r.tmMin);
    }
    return r;
}

StabilityResult michelsenTPD(const TrialPhase& reference,
    const TrialPhase& trial,
    const sVector&    z,
    const StabilityStarts& extra,
    scalar            tmTol,
    int               maxIter,
    scalar            residualTol)
{
    const std::size_t n = z.size();
    sVector lnC;
    if (!reference.lnCoefficient(z, lnC) || lnC.size() != n)
        throw std::runtime_error("tangent-plane test: the given phase has no"
            " fugacity coefficient at the state asked");
    sVector h(n);
    for (std::size_t i = 0; i < n; ++i)
        h[i] = std::log(std::max(z[i], 1.0e-30)) + lnC[i];
    return runTest(trial, h, z, tmTol, maxIter, residualTol, extra,
                   true, true, residualTol);
}

scalar tangentPlaneHessianLambdaMin(const TrialPhase& reference, const sVector& z)
{
    const std::size_t n = z.size();
    sVector M;
    if (!reference.derivatives(z, M) || M.size() != n * n)
    {
        int evals = 0;
        sVector probe;
        if (!reference.lnCoefficient(z, probe))
            return std::numeric_limits<scalar>::quiet_NaN();
        differencedM(reference, z, M, evals);
    }
    std::vector<scalar> H(n * n);
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = 0; j < n; ++j)
        {
            const scalar v = std::sqrt(std::max(z[i], 0.0) * std::max(z[j], 0.0))
                           * 0.5 * (M[i * n + j] + M[j * n + i])
                           + (i == j ? 1.0 : 0.0);
            if (!std::isfinite(v)) return std::numeric_limits<scalar>::quiet_NaN();
            H[i * n + j] = v;
        }
    return symmetricLambdaMin(std::move(H), n);
}

std::string secondOrderWorkLine(const StabilityResult& r)
{
    if (!r.secondOrder) return {};
    char buf[256];
    std::string s = "[stability] second-order tm: ";
    std::snprintf(buf, sizeof buf,
        "%d probes, %d substitution steps, %d Newton iterations, %d ln-gamma + %d derivative evaluations (%s derivatives); ",
        r.probes, r.firstOrderIterations, r.newtonIterations, r.gammaEvaluations,
        r.derivativeEvaluations, r.analyticDerivatives ? "analytic" : "finite-difference");
    s += buf;
    std::snprintf(buf, sizeof buf, "%zu minima", r.minima.size());
    s += buf;
    for (const auto& m : r.minima)
    {
        std::snprintf(buf, sizeof buf, " [tm %.6e at y =", m.tm);
        s += buf;
        for (auto v : m.y) { std::snprintf(buf, sizeof buf, " %.6f", v); s += buf; }
        std::snprintf(buf, sizeof buf, ", |g| %.1e, probe %d, %d it]", m.gradient, m.probeIndex, m.iterations);
        s += buf;
    }
    std::snprintf(buf, sizeof buf,
        "; refused as y = z: %d; saddles: %d; not converged: %d; tm_min %.6e by substitution, %.6e after the finish",
        r.refusedTrivial, r.saddles, r.notConverged, r.tmMinFirstOrder, r.tmMin);
    s += buf;
    return s;
}

} // namespace Choupo::solver
