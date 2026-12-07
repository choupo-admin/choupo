/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
-------------------------------------------------------------------------------
Namespace
    Choupo::llSplit

Description
    THE LIQUID-LIQUID SPLIT, SOLVED -- what the LL flash does AFTER its
    Gibbs minimisation has decided which basin the answer is in (DEV.md 4c
    C123, finding 3).  "Gibbs decides, the Newton solves": the posture the
    reactive second liquid took on 2026-07-27, now on the molecular path.

    The Nelder-Mead minimisation (`IsothermalFlash.cpp`, the LL branch)
    stops at tolX 1e-5 on compositions -- a basin, not an answer.  An
    equilibrium is the state where every component's ACTIVITY is equal in
    the two liquids:

        f_i  = ln(x_alpha_i gamma_alpha_i) - ln(x_beta_i gamma_beta_i) = 0
        f_n  = sum_i x_minor_i - 1                                   = 0

    The unknowns are the composition of the MINOR liquid (the one with the
    smaller fraction of the feed, one mole fraction per PRESENT component)
    and that fraction; the major liquid comes from the mass balance,
    x_major = (z - beta_minor x_minor) / (1 - beta_minor), and the closure
    is sum_i x_minor_i = 1 (C553 b: eliminating the minor liquid instead
    divides by its fraction and loses the Jacobian near a binodal).  Newton
    with a forward-difference Jacobian and a step that is halved until the
    two liquids stay positive, beta stays inside (0, 1) and the residual
    falls.  Accepted only when it CONVERGES (max |f| below `tol`), the two
    liquids stay DISTINCT (the trivial solution x_alpha = x_beta = z
    satisfies the same equations, so a Newton that walks onto it has found
    nothing), and the Gibbs energy does not RISE above the minimisation's
    -- otherwise the caller keeps the minimisation's answer and says so.

    The second function is the LABEL rule.  The two liquids of a split
    are an unordered pair; which one leaves on the alpha port is a
    convention, and it is the author's: `alphaRich <c>;` (and `betaRich`)
    name the component each port is rich in.  It is applied to the ANSWER,
    so the answer itself never depends on the hint -- before this file the
    hints biased three of the four minimisation starts, and a feed that
    split with one hint order returned ONE liquid with the other.

    Header-only, like IncipientPhase.H: two small functions, one reader.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "solver/NewtonND.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/phase/LiquidPhase.H"
#include "thermo/phase/Phase.H"

#include <algorithm>
#include <cmath>
#include <functional>
#include <string>
#include <vector>

namespace Choupo::llSplit {

struct Polished
{
    bool        accepted   = false;
    int         iterations = 0;
    scalar      residual0  = 0.0;     // max |f| where the minimisation stopped
    scalar      residual   = 0.0;     // max |f| at the last iterate
    scalar      beta       = 0.0;
    sVector     xA, xB;
    std::string reason;               // why it was NOT accepted (empty if it was)
    //  C550 S3a: which Jacobian the Newton used, for the round table:
    //  "forward differences" (the default, unchanged) or "analytic" (the
    //  liquids' own d ln gamma / d n, when the caller asked and the model
    //  has them; "analytic, differences where a derivative was not finite"
    //  if an iteration fell back).
    std::string jacobian;
    //  C550 S3v2: successive-substitution steps on K that splitFromK took
    //  before the Newton (two ln gamma calls each); a work count, read only
    //  by the VLLE sequence's work line.
    int         kSteps     = 0;
};

//  C550 S3a: the liquid's activity model when it has ANALYTIC mole-number
//  derivatives (ActivityModel.H:134-137), else null -- the caller then keeps
//  forward differences, as before.
inline const ActivityModel* analyticActivity(const Phase& p)
{
    if (const auto* liq = dynamic_cast<const LiquidPhase*>(&p))
        if (liq->activity().hasAnalyticDerivatives()) return &liq->activity();
    return nullptr;
}

//  d ln gamma_i / d x_k at x over the present components, from the model's
//  M_ik = N d ln gamma_i / d n_k at the NORMALISED composition: every model
//  with analytic derivatives is degree 0 in x (ActivityModel.H:120-127), so
//  the partial in the unnormalised x the Newton evaluates at is M_ik / sum x.
//  False when a derivative is not finite.
inline bool dLnGammaDx(const ActivityModel& am, scalar T, const sVector& x,
                       const std::vector<std::size_t>& act,
                       std::vector<sVector>& D)
{
    const std::size_t n = x.size();
    scalar s = 0.0;
    for (std::size_t i : act) s += x[i];
    if (!(s > 0.0)) return false;
    sVector xn(n, 0.0);
    for (std::size_t i : act) xn[i] = x[i] / s;
    sVector M, dT;
    am.lnGammaDerivatives(T, xn, M, dT);
    const std::size_t nA = act.size();
    D.assign(nA, sVector(nA, 0.0));
    for (std::size_t a = 0; a < nA; ++a)
        for (std::size_t b = 0; b < nA; ++b)
        {
            D[a][b] = M[act[a] * n + act[b]] / s;
            if (!std::isfinite(D[a][b])) return false;
        }
    return true;
}

//  The Gibbs energy of mixing per mole of feed, /RT -- the same function the
//  minimisation descends (IsothermalFlash.cpp), restated over the present
//  components so the polish can be held to it.
inline scalar gibbsOfSplit(const Phase& pA, const Phase& pB, scalar T,
                           const std::vector<std::size_t>& act, scalar beta,
                           const sVector& xA, const sVector& xB)
{
    const auto gA = pA.activityCoefficients(T, xA);
    const auto gB = pB.activityCoefficients(T, xB);
    scalar G = 0.0;
    for (std::size_t i : act)
        G += (1.0 - beta) * xA[i]
                 * (std::log(xA[i]) + std::log(std::max<scalar>(gA[i], 1.0e-30)))
           +        beta  * xB[i]
                 * (std::log(xB[i]) + std::log(std::max<scalar>(gB[i], 1.0e-30)));
    return G;
}

//  THE NEWTON, on the unknowns (x_minor, beta_minor): the liquid named
//  `pMin` is solved for and the one named `pMaj` comes from the balance,
//  x_major = (z - beta_minor x_minor) / (1 - beta_minor).  The caller
//  (polishEqualActivity) decides which of the two liquids is the minor one.
inline Polished polishMinorUnknown(const Phase& pMaj, const Phase& pMin, scalar T,
                                   const sVector& z,
                                   const std::vector<std::size_t>& act,
                                   scalar betaMin0,
                                   const sVector& xMaj0, const sVector& xMin0,
                                   scalar gMinimised,
                                   scalar tol, int maxIter,
                                   bool analyticJacobian = false)
{
    const std::size_t n  = z.size();
    const std::size_t nA = act.size();
    const std::size_t m  = nA + 1;            // x_minor[act...], beta_minor

    //  Returned in the kernel's own frame: xA = the major liquid, xB = the
    //  minor liquid, beta = the minor liquid's fraction of the feed.
    Polished out;
    out.beta = betaMin0; out.xA = xMaj0; out.xB = xMin0;

    //  u -> (x_major, x_minor, beta_minor), or false when the state is not one.
    auto unpack = [&](const sVector& u, sVector& xMaj, sVector& xMin,
                      scalar& beta) -> bool
    {
        beta = u[nA];
        if (!(beta > 0.0 && beta < 1.0)) return false;
        xMaj.assign(n, 0.0); xMin.assign(n, 0.0);
        for (std::size_t a = 0; a < nA; ++a)
        {
            const std::size_t i = act[a];
            xMin[i] = u[a];
            xMaj[i] = (z[i] - beta * xMin[i]) / (1.0 - beta);
            if (!(xMaj[i] > 0.0) || !(xMin[i] > 0.0)) return false;
        }
        return true;
    };
    auto residual = [&](const sVector& u, sVector& f) -> bool
    {
        sVector xMaj, xMin; scalar beta;
        if (!unpack(u, xMaj, xMin, beta)) return false;
        const auto gMaj = pMaj.activityCoefficients(T, xMaj);
        const auto gMin = pMin.activityCoefficients(T, xMin);
        f.assign(m, 0.0);
        scalar sMin = 0.0;
        for (std::size_t a = 0; a < nA; ++a)
        {
            const std::size_t i = act[a];
            if (!(gMaj[i] > 0.0) || !(gMin[i] > 0.0)) return false;
            f[a]  = std::log(xMaj[i] * gMaj[i]) - std::log(xMin[i] * gMin[i]);
            sMin += xMin[i];
        }
        f[nA] = sMin - 1.0;
        for (auto v : f) if (!std::isfinite(v)) return false;
        return true;
    };
    auto norm = [](const sVector& f) {
        scalar r = 0.0;
        for (auto v : f) r = std::max(r, std::abs(v));
        return r;
    };

    sVector u(m, 0.0);
    for (std::size_t a = 0; a < nA; ++a) u[a] = xMin0[act[a]];
    u[nA] = betaMin0;

    sVector f;
    if (!residual(u, f)) { out.reason = "the starting split is not a state"; return out; }
    scalar r = norm(f);
    out.residual0 = r;
    out.residual  = r;

    //  C550 S3a: the exact Jacobian of the residual above, when asked and
    //  both liquids' models have analytic derivatives.  With
    //  x_maj_i = (z_i - beta x_min_i)/(1 - beta):
    //    d x_maj_i / d x_min_k = -delta_ik beta/(1 - beta),
    //    d x_maj_i / d beta    = (z_i - x_min_i)/(1 - beta)^2,
    //  and d ln gamma_i / d x_k = M_ik / sum x (dLnGammaDx).
    const ActivityModel* amMaj = analyticJacobian ? analyticActivity(pMaj) : nullptr;
    const ActivityModel* amMin = analyticJacobian ? analyticActivity(pMin) : nullptr;
    const bool useAnalytic = amMaj && amMin;
    auto analyticJ = [&](const sVector& uu, std::vector<sVector>& J) -> bool
    {
        sVector xMaj, xMin; scalar beta;
        if (!unpack(uu, xMaj, xMin, beta)) return false;
        std::vector<sVector> DMaj, DMin;
        if (!dLnGammaDx(*amMaj, T, xMaj, act, DMaj)) return false;
        if (!dLnGammaDx(*amMin, T, xMin, act, DMin)) return false;
        const scalar dk = -beta / (1.0 - beta);
        sVector c(nA);
        for (std::size_t a = 0; a < nA; ++a)
        {
            const std::size_t i = act[a];
            c[a] = (z[i] - xMin[i]) / ((1.0 - beta) * (1.0 - beta));
        }
        J.assign(m, sVector(m, 0.0));
        for (std::size_t a = 0; a < nA; ++a)
        {
            const std::size_t i = act[a];
            for (std::size_t b = 0; b < nA; ++b)
                J[a][b] = DMaj[a][b] * dk - DMin[a][b];
            J[a][a] += dk / xMaj[i] - 1.0 / xMin[i];
            scalar db = c[a] / xMaj[i];
            for (std::size_t b = 0; b < nA; ++b) db += DMaj[a][b] * c[b];
            J[a][nA] = db;
            J[nA][a] = 1.0;
        }
        for (const auto& row : J)
            for (scalar v : row) if (!std::isfinite(v)) return false;
        return true;
    };
    out.jacobian = useAnalytic ? "analytic" : "forward differences";

    int it = 0;
    for (; it < maxIter && r > tol; ++it)
    {
        //  Forward-difference Jacobian, the step scaled on each unknown.
        std::vector<sVector> J(m, sVector(m, 0.0));
        bool haveJ = false;
        if (useAnalytic)
        {
            haveJ = analyticJ(u, J);
            if (!haveJ)
                out.jacobian = "analytic, differences where a derivative was not finite";
        }
        if (!haveJ)
        {
            bool jacOk = true;
            for (std::size_t k = 0; k < m && jacOk; ++k)
            {
                scalar h = 1.0e-7 * std::max<scalar>(std::abs(u[k]), 1.0e-6);
                sVector up = u, fp;
                up[k] += h;
                if (!residual(up, fp))
                {
                    up[k] = u[k] - h; h = -h;
                    if (!residual(up, fp)) { jacOk = false; break; }
                }
                for (std::size_t q = 0; q < m; ++q) J[q][k] = (fp[q] - f[q]) / h;
            }
            if (!jacOk) { out.reason = "no admissible finite-difference step"; break; }
        }

        sVector rhs(m);
        for (std::size_t q = 0; q < m; ++q) rhs[q] = -f[q];
        sVector du;
        try { du = solver::gaussSolve(J, rhs); }
        catch (const std::exception&) { out.reason = "singular Jacobian"; break; }

        //  Halve the step until the state is admissible and the residual falls.
        scalar alpha = 1.0;
        bool   moved = false;
        for (int ls = 0; ls < 40; ++ls, alpha *= 0.5)
        {
            sVector ut(m), ft;
            for (std::size_t q = 0; q < m; ++q) ut[q] = u[q] + alpha * du[q];
            if (!residual(ut, ft)) continue;
            const scalar rt = norm(ft);
            if (rt < r) { u = ut; f = ft; r = rt; moved = true; break; }
        }
        if (!moved) { out.reason = "no step reduces the residual"; break; }
    }
    out.iterations = it;
    out.residual   = r;
    if (r > tol)
    {
        if (out.reason.empty()) out.reason = "did not converge";
        return out;
    }

    sVector xMaj, xMin; scalar beta;
    unpack(u, xMaj, xMin, beta);

    //  DISTINCT: the trivial root x_alpha = x_beta = z solves the same
    //  equations and is no split at all.
    scalar gap = 0.0;
    for (std::size_t i : act) gap = std::max(gap, std::abs(xMaj[i] - xMin[i]));
    if (gap < 1.0e-6) { out.reason = "converged onto the trivial root x_alpha = x_beta"; return out; }

    //  NOT UPHILL: an equal-activity root that is not the minimum the
    //  Gibbs energy chose is a different stationary point.
    const scalar g = gibbsOfSplit(pMaj, pMin, T, act, beta, xMaj, xMin);
    if (g > gMinimised + 1.0e-9)
    {
        out.reason = "the root it reached lies above the minimised Gibbs energy";
        return out;
    }

    out.accepted = true;
    out.beta = beta; out.xA = xMaj; out.xB = xMin;
    return out;
}

//  THE MINOR LIQUID IS THE UNKNOWN (C553 b).  Whichever liquid the balance
//  eliminates is divided by its own fraction of the feed, so eliminating a
//  liquid that is 1e-4 of the feed makes d x_eliminated / d x_unknown ~ 1e4
//  and the Jacobian nearly singular (measured on ethanol/water/benzene at
//  the organic binodal, aqueous fraction 1.19e-4: cond(J) 6.5e7, the
//  forward-difference step cannot resolve it and the Newton stalls at 6e-8;
//  with the minor liquid as the unknown cond(J) is 74 and it converges in
//  two iterations).  So the polish always solves for the liquid with the
//  SMALLER fraction and eliminates the larger one; the answer is returned
//  under the caller's own alpha / beta names.
inline Polished polishEqualActivity(const Phase& pA, const Phase& pB, scalar T,
                                    const sVector& z,
                                    const std::vector<std::size_t>& act,
                                    scalar beta0,
                                    const sVector& xA0, const sVector& xB0,
                                    scalar gMinimised,
                                    scalar tol = 1.0e-12, int maxIter = 60,
                                    bool analyticJacobian = false)
{
    const bool minorIsBeta = (beta0 <= 0.5);
    if (minorIsBeta)
        return polishMinorUnknown(pA, pB, T, z, act, beta0, xA0, xB0,
                                  gMinimised, tol, maxIter, analyticJacobian);
    Polished k = polishMinorUnknown(pB, pA, T, z, act, 1.0 - beta0, xB0, xA0,
                                    gMinimised, tol, maxIter, analyticJacobian);
    std::swap(k.xA, k.xB);          // kernel frame (major, minor) -> (alpha, beta)
    k.beta = 1.0 - k.beta;
    return k;
}

//  MICHELSEN'S ROUTE FROM THE STABILITY TEST, for the feed a bounded
//  minimisation cannot reach.  The Nelder-Mead box keeps every liquid-alpha
//  mole fraction above 1e-4 (IsothermalFlash.cpp, the LL branch), so a feed
//  carrying a component BELOW that -- a binary water/MIBK stage with 7e-5 of
//  acetone, measured on benchmark C's stage cascade -- has no admissible
//  split near its answer, and the minimisation finds nothing below the feed
//  that the stability test has proved is there.  The textbook route has no
//  box: the incipient phase w gives K_i = gamma_i(z) / gamma_i(w), Rachford-Rice gives
//  beta, successive substitution on K_i = gamma_alpha_i / gamma_beta_i
//  approaches the split, and the equal-activity Newton finishes it.  The
//  answer is held to the same tests as any other: converged, distinct, and
//  strictly below the feed's Gibbs energy `gFeed`.
//
//  Rachford-Rice + successive substitution + the Newton, from K-values
//  K_i = x_beta_i / x_alpha_i.  Shared by the route from the incipient
//  phase below and by a warm start from a previous answer.
inline Polished splitFromK(const Phase& pA, const Phase& pB, scalar T,
                           const sVector& z,
                           const std::vector<std::size_t>& act,
                           sVector K, scalar gFeed,
                           bool analyticJacobian = false)
{
    const std::size_t n = z.size();
    Polished none;
    auto rr = [&](scalar beta) {
        scalar f = 0.0;
        for (std::size_t i : act) f += z[i] * (K[i] - 1.0) / (1.0 + beta * (K[i] - 1.0));
        return f;
    };
    scalar beta = 0.5;
    sVector xA(n, 0.0), xB(n, 0.0);
    int kSteps = 0;
    for (int it = 0; it < 100; ++it)
    {
        ++kSteps;
        //  Rachford-Rice by bisection on (0, 1): f decreases in beta.
        if (!(rr(1.0e-12) > 0.0 && rr(1.0 - 1.0e-12) < 0.0))
        { none.reason = "no Rachford-Rice root in (0, 1) from these K-values"; return none; }
        scalar lo = 1.0e-12, hi = 1.0 - 1.0e-12;
        for (int b = 0; b < 200 && hi - lo > 1.0e-15; ++b)
        {
            const scalar mid = 0.5 * (lo + hi);
            (rr(mid) > 0.0 ? lo : hi) = mid;
        }
        beta = 0.5 * (lo + hi);
        //  At the root both liquids sum to one and (1 - beta) x_alpha +
        //  beta x_beta = z holds term by term, by construction.
        for (std::size_t i : act)
        {
            xA[i] = z[i] / (1.0 + beta * (K[i] - 1.0));
            xB[i] = K[i] * xA[i];
        }
        const auto gA = pA.activityCoefficients(T, xA);
        const auto gB = pB.activityCoefficients(T, xB);
        scalar dK = 0.0;
        for (std::size_t i : act)
        {
            const scalar Kn = std::max<scalar>(gA[i], 1.0e-300) / std::max<scalar>(gB[i], 1.0e-300);
            dK = std::max(dK, std::abs(std::log(Kn / K[i])));
            K[i] = Kn;
        }
        if (dK < 1.0e-6) break;
    }
    Polished p = polishEqualActivity(pA, pB, T, z, act, beta, xA, xB, gFeed,
                                     1.0e-12, 60, analyticJacobian);
    p.kSteps = kSteps;
    if (p.accepted
        && !(gibbsOfSplit(pA, pB, T, act, p.beta, p.xA, p.xB) < gFeed - 1.0e-10))
    {
        p.accepted = false;
        p.reason   = "the split it reached is not below the feed's Gibbs energy";
    }
    return p;
}

inline Polished splitFromIncipientPhase(const Phase& pA, const Phase& pB,
                                        scalar T, const sVector& z,
                                        const std::vector<std::size_t>& act,
                                        const sVector& w, scalar gFeed,
                                        bool analyticJacobian = false)
{
    const std::size_t n = z.size();
    //  The feed as liquid alpha, the incipient phase as liquid beta:
    //  K_i = gamma_i(z) / gamma_i(w), which is Y_i / z_i at the stability
    //  test's stationary point (Y unnormalised) -- and Sum_i z_i K_i = Sum Y
    //  > 1 there exactly when tm < 0, so Rachford-Rice has its root above
    //  beta = 0.  (K = w / z, the normalised trial, puts the root AT zero.)
    sVector K(n, 1.0);
    sVector wn(n, 0.0);
    scalar sw = 0.0;
    for (std::size_t i : act) { wn[i] = std::max<scalar>(w[i], 1.0e-300); sw += wn[i]; }
    for (std::size_t i : act) wn[i] /= sw;
    const auto gZ = pA.activityCoefficients(T, z);
    const auto gW = pB.activityCoefficients(T, wn);
    for (std::size_t i : act)
        K[i] = std::max<scalar>(gZ[i], 1.0e-300) / std::max<scalar>(gW[i], 1.0e-300);
    return splitFromK(pA, pB, T, z, act, K, gFeed, analyticJacobian);
}

//  ===========================================================================
//  THREE PHASES (C550 S3v1): THE EQUAL-FUGACITY NEWTON AT THE FIXED SET
//  (V, L_alpha, L_beta) -- the three-phase rows beside the two-phase ones.
//
//  The VLLE flash's Gibbs minimisation ends in a "polish" of five tight
//  Nelder-Mead restarts of the best start (IsothermalFlash.cpp).  This is
//  the second-order replacement, opt-in under `model tpdNewton;`.  Unknowns:
//  the MOLE NUMBERS, per mole of feed, of every present condensable
//  component in the vapour (v_i) and in the alpha liquid (l_i); the beta
//  liquid is the balance b_i = z_i - v_i - l_i.  A gas-only species stays
//  wholly in the vapour (v_g = z_g), as in the search.  With
//
//      mu^V_i = ln y_i + ln(P / f_ref_i) + ln phi_i(y),   y = v / N_V,
//      mu^A_i = ln x^A_i + ln gamma_i(x^A),               x^A = l / N_A,
//      mu^B_i = ln x^B_i + ln gamma_i(x^B),               x^B = b / N_B,
//
//  the 2 n_A equations are  mu^V_i - mu^B_i = 0  and  mu^A_i - mu^B_i = 0:
//  the gradient of the objective the search descends,
//  G/RT = sum_i (v_i mu^V_i + l_i mu^A_i + b_i mu^B_i) (+ the gas-only
//  vapour terms), so the Jacobian is that objective's Hessian,
//
//      J = [ H^V + H^B      H^B     ]     H^p_ik = d mu^p_i / d n^p_k
//          [    H^B      H^A + H^B  ],           = delta_ik / n^p_i - 1 / N_p
//                                                  + d ln(gamma|phi)_i / d n^p_k.
//
//  The liquids' d ln gamma / d n are the model's own analytic derivatives
//  when it has them (`dLnGammaDx`), forward differences in the mole numbers
//  otherwise; the vapour's d ln phi / d n is zero for an ideal gas and
//  forward differences of the caller's ln phi otherwise.  The step is halved
//  until every mole number stays positive, max |f| falls AND G does not
//  rise.  Accepted only when max |f| < tol, the two liquids are distinct and
//  G is not above where the Newton started; otherwise the caller keeps its
//  five restarts and says so.
//
//  A binary has no three-phase state at a (T, P) chosen freely (phase rule),
//  so there J is singular or the residual has no root: the Newton reports it
//  and the restarts run, as before.
//  ===========================================================================
struct PolishedVLLE
{
    bool        accepted    = false;
    int         iterations  = 0;
    int         evaluations = 0;      // states evaluated (residual + G), line search included
    int         derivEvals  = 0;      // extra property calls of a differenced Jacobian block
    scalar      residual0   = 0.0;    // max |f| where the search stopped
    scalar      residual    = 0.0;    // max |f| at the last iterate
    scalar      gibbs0      = 0.0;    // G/RT at the start
    scalar      gibbs       = 0.0;    // G/RT at the last iterate
    scalar      bV = 0.0, bA = 0.0;   // vapour and alpha-liquid fractions of the feed
    sVector     y, xA, xB;
    std::string reason;               // why it was NOT accepted (empty if it was)
    std::string jacobian;             // which derivatives the Hessian used
};

inline PolishedVLLE polishEqualFugacityVLLE(
    const Phase& pA, const Phase& pB, scalar T, const sVector& z,
    const std::vector<std::size_t>& act,
    const std::vector<std::size_t>& gasAct,
    const sVector& lnPoverRef,
    const std::function<sVector(const sVector&)>& lnPhiVap,
    bool vapourIdeal,
    scalar bV0, scalar bA0, const sVector& y0, const sVector& xA0,
    scalar tol, int maxIter)
{
    const std::size_t n  = z.size();
    const std::size_t nA = act.size();
    const std::size_t m  = 2 * nA;            // v[act...], l[act...]

    PolishedVLLE out;
    out.bV = bV0; out.bA = bA0; out.y = y0; out.xA = xA0;

    scalar zGas = 0.0;
    for (std::size_t g : gasAct) zGas += z[g];

    struct State
    {
        scalar  NV = 0.0, NA = 0.0, NB = 0.0, G = 0.0;
        sVector y, xA, xB;            // mole fractions, full length
        sVector lgA, lgB, lphi;       // ln gamma, ln phi, full length
        sVector f;                    // the 2 nA residuals
    };
    //  u -> the state, its residual and its Gibbs energy; false when u is
    //  not a state (a mole number not positive, a property not finite).
    auto eval = [&](const sVector& u, State& s) -> bool
    {
        s.NV = zGas; s.NA = 0.0; s.NB = 0.0;
        for (std::size_t a = 0; a < nA; ++a)
        {
            const scalar b = z[act[a]] - u[a] - u[nA + a];
            if (!(u[a] > 0.0) || !(u[nA + a] > 0.0) || !(b > 0.0)) return false;
            s.NV += u[a]; s.NA += u[nA + a]; s.NB += b;
        }
        s.y.assign(n, 0.0); s.xA.assign(n, 0.0); s.xB.assign(n, 0.0);
        for (std::size_t a = 0; a < nA; ++a)
        {
            const std::size_t i = act[a];
            s.y [i] = u[a] / s.NV;
            s.xA[i] = u[nA + a] / s.NA;
            s.xB[i] = (z[i] - u[a] - u[nA + a]) / s.NB;
        }
        for (std::size_t g : gasAct) s.y[g] = z[g] / s.NV;
        ++out.evaluations;
        const auto gA = pA.activityCoefficients(T, s.xA);
        const auto gB = pB.activityCoefficients(T, s.xB);
        s.lphi = lnPhiVap(s.y);
        s.lgA.assign(n, 0.0); s.lgB.assign(n, 0.0);
        s.f.assign(m, 0.0);
        s.G = 0.0;
        for (std::size_t a = 0; a < nA; ++a)
        {
            const std::size_t i = act[a];
            if (!(gA[i] > 0.0) || !(gB[i] > 0.0)) return false;
            s.lgA[i] = std::log(gA[i]);
            s.lgB[i] = std::log(gB[i]);
            const scalar muV = std::log(s.y [i]) + lnPoverRef[i] + s.lphi[i];
            const scalar muA = std::log(s.xA[i]) + s.lgA[i];
            const scalar muB = std::log(s.xB[i]) + s.lgB[i];
            s.f[a]      = muV - muB;
            s.f[nA + a] = muA - muB;
            s.G += u[a] * muV + u[nA + a] * muA
                 + (z[i] - u[a] - u[nA + a]) * muB;
        }
        for (std::size_t g : gasAct)
            s.G += z[g] * (std::log(s.y[g]) + lnPoverRef[g] + s.lphi[g]);
        for (scalar v : s.f) if (!std::isfinite(v)) return false;
        return std::isfinite(s.G);
    };
    auto norm = [](const sVector& f) {
        scalar r = 0.0;
        for (auto v : f) r = std::max(r, std::abs(v));
        return r;
    };

    sVector u(m, 0.0);
    for (std::size_t a = 0; a < nA; ++a)
    {
        u[a]      = bV0 * y0 [act[a]];
        u[nA + a] = bA0 * xA0[act[a]];
    }
    State s;
    if (!eval(u, s)) { out.reason = "the starting point is not a three-phase state"; return out; }
    scalar r = norm(s.f);
    out.residual0 = r;  out.residual = r;
    out.gibbs0    = s.G; out.gibbs   = s.G;

    const ActivityModel* amA = analyticActivity(pA);
    const ActivityModel* amB = analyticActivity(pB);
    out.jacobian = std::string("liquids ")
        + ((amA && amB) ? "analytic" : "forward differences")
        + ", vapour " + (vapourIdeal ? "ideal gas (exact)" : "forward differences of ln phi");

    //  d ln gamma_a / d n_b of one liquid whose mole numbers are `mol`
    //  (full length, total N), into D (nA x nA).
    auto gammaBlock = [&](const Phase& p, const ActivityModel* am,
                          const sVector& mol, scalar N, const sVector& lg0,
                          std::vector<sVector>& D) -> bool
    {
        if (am && dLnGammaDx(*am, T, mol, act, D)) return true;
        D.assign(nA, sVector(nA, 0.0));
        for (std::size_t b = 0; b < nA; ++b)
        {
            const scalar h = 1.0e-7 * std::max<scalar>(mol[act[b]], 1.0e-6);
            sVector xp(n, 0.0);
            for (std::size_t i : act) xp[i] = mol[i] / (N + h);
            xp[act[b]] = (mol[act[b]] + h) / (N + h);
            ++out.derivEvals;
            const auto gp = p.activityCoefficients(T, xp);
            for (std::size_t a = 0; a < nA; ++a)
            {
                if (!(gp[act[a]] > 0.0)) return false;
                D[a][b] = (std::log(gp[act[a]]) - lg0[act[a]]) / h;
                if (!std::isfinite(D[a][b])) return false;
            }
        }
        return true;
    };

    int it = 0;
    for (; it < maxIter && r > tol; ++it)
    {
        sVector molA(n, 0.0), molB(n, 0.0);
        for (std::size_t a = 0; a < nA; ++a)
        {
            molA[act[a]] = u[nA + a];
            molB[act[a]] = z[act[a]] - u[a] - u[nA + a];
        }
        std::vector<sVector> DA, DB, DV(nA, sVector(nA, 0.0));
        if (!gammaBlock(pA, amA, molA, s.NA, s.lgA, DA)
         || !gammaBlock(pB, amB, molB, s.NB, s.lgB, DB))
        { out.reason = "a liquid's activity derivative is not finite"; break; }
        if (!vapourIdeal)
        {
            bool ok = true;
            for (std::size_t b = 0; b < nA && ok; ++b)
            {
                const scalar h  = 1.0e-7 * std::max<scalar>(u[b], 1.0e-6);
                const scalar Np = s.NV + h;
                sVector yp(n, 0.0);
                for (std::size_t a = 0; a < nA; ++a) yp[act[a]] = u[a] / Np;
                yp[act[b]] = (u[b] + h) / Np;
                for (std::size_t g : gasAct) yp[g] = z[g] / Np;
                ++out.derivEvals;
                const sVector lp = lnPhiVap(yp);
                for (std::size_t a = 0; a < nA; ++a)
                {
                    DV[a][b] = (lp[act[a]] - s.lphi[act[a]]) / h;
                    if (!std::isfinite(DV[a][b])) ok = false;
                }
            }
            if (!ok) { out.reason = "the vapour's ln phi derivative is not finite"; break; }
        }

        std::vector<sVector> J(m, sVector(m, 0.0));
        for (std::size_t a = 0; a < nA; ++a)
            for (std::size_t b = 0; b < nA; ++b)
            {
                const scalar d  = (a == b) ? 1.0 : 0.0;
                const scalar hV = d / u[a]            - 1.0 / s.NV + DV[a][b];
                const scalar hA = d / u[nA + a]       - 1.0 / s.NA + DA[a][b];
                const scalar hB = d / molB[act[a]]    - 1.0 / s.NB + DB[a][b];
                J[a][b]           = hV + hB;
                J[a][nA + b]      = hB;
                J[nA + a][b]      = hB;
                J[nA + a][nA + b] = hA + hB;
            }

        sVector rhs(m);
        for (std::size_t q = 0; q < m; ++q) rhs[q] = -s.f[q];
        sVector du;
        try { du = solver::gaussSolve(J, rhs); }
        catch (const std::exception&) { out.reason = "singular Jacobian (no isolated three-phase state)"; break; }
        bool finite = true;
        for (scalar v : du) if (!std::isfinite(v)) finite = false;
        if (!finite) { out.reason = "singular Jacobian (no isolated three-phase state)"; break; }

        //  Halve the step until the state is admissible, the residual falls
        //  and the Gibbs energy does not rise (1e-13: the rounding of G).
        scalar alpha = 1.0;
        bool   moved = false;
        for (int ls = 0; ls < 40; ++ls, alpha *= 0.5)
        {
            sVector ut(m);
            for (std::size_t q = 0; q < m; ++q) ut[q] = u[q] + alpha * du[q];
            State st;
            if (!eval(ut, st)) continue;
            const scalar rt = norm(st.f);
            if (rt < r && st.G <= s.G + 1.0e-13)
            { u = ut; s = st; r = rt; moved = true; break; }
        }
        if (!moved) { out.reason = "no step lowers the residual without raising G"; break; }
    }
    out.iterations = it;
    out.residual   = r;
    out.gibbs      = s.G;
    if (r > tol)
    {
        if (out.reason.empty()) out.reason = "did not converge";
        return out;
    }

    scalar gap = 0.0;
    for (std::size_t i : act) gap = std::max(gap, std::abs(s.xA[i] - s.xB[i]));
    if (gap < 1.0e-6) { out.reason = "converged onto two copies of one liquid"; return out; }
    if (s.G > out.gibbs0 + 1.0e-12)
    { out.reason = "the root it reached lies above the search's Gibbs energy"; return out; }

    out.accepted = true;
    out.bV = s.NV; out.bA = s.NA;
    out.y = s.y; out.xA = s.xA; out.xB = s.xB;
    return out;
}

//  ===========================================================================
//  PHASE FRACTIONS OF THREE PHASES AT FIXED K-VALUES (C550 S3v2).
//
//  Michelsen & Mollerup (2007), Thermodynamic Models, 2nd ed., Ch. 11, p. 288
//  (the fluid-phase part of eqs. 24-26, no solid former): at composition-
//  independent fugacity coefficients the phase fractions minimise
//
//      Q(beta) = sum_f beta_f - sum_i z_i ln E_i,   E_i = sum_f beta_f / phi_if,
//      dQ/d beta_f          = 1 - sum_i z_i / (E_i phi_if),               (25)
//      d2Q/d beta_f d beta_k = sum_i z_i / (E_i^2 phi_if phi_ik),         (26)
//
//  a convex function; x_if = z_i / (E_i phi_if) (p. 289).  Written here with
//  the alpha liquid as the reference, 1/phi_i = (1, K^V_i, K^B_i) for (alpha,
//  vapour, beta), K^V_i = y_i / x^A_i and K^B_i = x^B_i / x^A_i.  Newton with
//  the book's step rule (p. 288, iii-iv): the step is reduced so that every
//  fraction stays positive and Q falls.  Returns false when a fraction ends
//  below `floor` (that phase is not present at these K-values) or the
//  iteration does not converge; the caller then has no three-phase estimate.
//  Present condensable components only (`act`).
//  ===========================================================================
inline bool threePhaseFractions(const sVector& z,
                                const std::vector<std::size_t>& act,
                                const sVector& KV, const sVector& KB,
                                scalar& bV, scalar& bA, scalar& bB,
                                sVector& y, sVector& xA, sVector& xB,
                                int& iterations, scalar floor = 1.0e-6)
{
    const std::size_t n = z.size();
    scalar b[3] = { bA, bV, bB };                 // alpha, vapour, beta
    auto kOf = [&](std::size_t f, std::size_t i) {
        return f == 0 ? 1.0 : (f == 1 ? KV[i] : KB[i]);
    };
    auto qOf = [&](const scalar* bb, scalar& Q) -> bool
    {
        Q = bb[0] + bb[1] + bb[2];
        for (std::size_t i : act)
        {
            const scalar E = bb[0] + bb[1] * KV[i] + bb[2] * KB[i];
            if (!(E > 0.0)) return false;
            Q -= z[i] * std::log(E);
        }
        return std::isfinite(Q);
    };
    scalar Q = 0.0;
    if (!(b[0] > 0.0 && b[1] > 0.0 && b[2] > 0.0) || !qOf(b, Q)) return false;
    bool conv = false;
    iterations = 0;
    for (int it = 0; it < 100; ++it)
    {
        scalar g[3] = { 1.0, 1.0, 1.0 };
        scalar H[3][3] = { {0,0,0}, {0,0,0}, {0,0,0} };
        for (std::size_t i : act)
        {
            const scalar E = b[0] + b[1] * KV[i] + b[2] * KB[i];
            for (std::size_t f = 0; f < 3; ++f)
            {
                g[f] -= z[i] * kOf(f, i) / E;
                for (std::size_t k = 0; k < 3; ++k)
                    H[f][k] += z[i] * kOf(f, i) * kOf(k, i) / (E * E);
            }
        }
        const scalar gmax = std::max({ std::abs(g[0]), std::abs(g[1]), std::abs(g[2]) });
        if (gmax < 1.0e-12) { conv = true; break; }
        ++iterations;
        //  H d = g by Gaussian elimination with partial pivoting
        scalar A[3][4];
        for (int r = 0; r < 3; ++r) { for (int c = 0; c < 3; ++c) A[r][c] = H[r][c]; A[r][3] = g[r]; }
        bool singular = false;
        for (int c = 0; c < 3 && !singular; ++c)
        {
            int piv = c;
            for (int r = c + 1; r < 3; ++r) if (std::abs(A[r][c]) > std::abs(A[piv][c])) piv = r;
            if (!(std::abs(A[piv][c]) > 1.0e-300)) { singular = true; break; }
            if (piv != c) for (int q = 0; q < 4; ++q) std::swap(A[c][q], A[piv][q]);
            for (int r = c + 1; r < 3; ++r)
            {
                const scalar m = A[r][c] / A[c][c];
                for (int q = c; q < 4; ++q) A[r][q] -= m * A[c][q];
            }
        }
        if (singular) return false;
        scalar d[3];
        for (int r = 2; r >= 0; --r)
        {
            scalar sum = A[r][3];
            for (int c = r + 1; c < 3; ++c) sum -= A[r][c] * d[c];
            d[r] = sum / A[r][r];
        }
        scalar lam = 1.0;
        for (int f = 0; f < 3; ++f)               // no fraction below a tenth of itself
            if (d[f] > 0.0) lam = std::min(lam, 0.9 * b[f] / d[f]);
        bool stepped = false;
        for (int h = 0; h < 40; ++h, lam *= 0.5)
        {
            const scalar t[3] = { b[0] - lam * d[0], b[1] - lam * d[1], b[2] - lam * d[2] };
            scalar Qt = 0.0;
            if (qOf(t, Qt) && Qt <= Q)
            { b[0] = t[0]; b[1] = t[1]; b[2] = t[2]; Q = Qt; stepped = true; break; }
        }
        if (!stepped) return false;
    }
    if (!conv) return false;
    if (b[0] < floor || b[1] < floor || b[2] < floor) return false;
    bA = b[0]; bV = b[1]; bB = b[2];
    y.assign(n, 0.0); xA.assign(n, 0.0); xB.assign(n, 0.0);
    for (std::size_t i : act)
    {
        const scalar E = b[0] + b[1] * KV[i] + b[2] * KB[i];
        xA[i] = z[i] / E;
        y [i] = KV[i] * xA[i];
        xB[i] = KB[i] * xA[i];
    }
    return true;
}

//  THE LABEL RULE.  Liquid alpha is the one richer in `iA` relative to `iB`
//  (the score x[iA] - x[iB] is antisymmetric, so naming the hints the other
//  way round names the SAME two liquids the other way round, and nothing
//  else).  Returns true when it swapped them.  `beta` is the beta-liquid
//  fraction of the feed and follows its liquid.
inline bool labelByHints(std::size_t iA, std::size_t iB,
                         scalar& beta, sVector& xA, sVector& xB)
{
    const std::size_t n = xA.size();
    auto score = [&](const sVector& x) {
        return (iA < n ? x[iA] : 0.0) - (iB < n ? x[iB] : 0.0);
    };
    if (score(xB) > score(xA))
    {
        std::swap(xA, xB);
        beta = 1.0 - beta;
        return true;
    }
    return false;
}

} // namespace Choupo::llSplit
