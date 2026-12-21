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
    Choupo::gibbsDescent

Description
    THE TWO-PHASE STATES OF A FEED BY DESCENT ON THE GIBBS ENERGY (C1002).

    The flash iterates K-values: fast, but nothing in it says that a step goes
    towards equilibrium, and in a strongly non-ideal liquid it can collapse to one
    phase or settle on a state that is not the lowest.  This is the independent
    question asked of its answer, and the route taken when it has none.

    Over an ideal-gas vapour, with l_i the liquid amounts (v_i = z_i - l_i),

        G/RT = sum l_i (ln x_i + ln K_i(x)) + sum v_i ln y_i ,

    K_i = gamma_i Psat_i/P as the package computes it, referred to the pure ideal
    gases at (T, P); single vapour sum z ln z, single liquid sum z (ln z + ln K(z)).
    With K frozen at the current liquid, the Rachford-Rice state minimises a convex
    model of G whose gradient IS the gradient of G there (Gibbs-Duhem removes the
    derivative of ln gamma).  The step towards it is therefore a descent direction,
    and halving it until G falls cannot leave for a higher state (Michelsen &
    Mollerup 2007, ch. 10; the line search is Armijo's).  Newton on ln K finishes.

    TWO LIQUIDS are the same question with the second phase on the liquid's surface:
    K_i = gamma_i(x_alpha) / gamma_i(x_beta), the same frozen model, the same
    descent (`liquidPairs`; the two liquids share one activity model, which the
    flash has already required).

    THREE PHASES FROM THE NARROWER ANSWERS (`threePhases`).  A feed that is nearly
    all gas (a hydrogen loop's separator, 4 % liquid) has its three phases in a
    corner the general search misses.  Vapour and one liquid, that liquid's own
    split, then both liquids and the vapour together: successive substitution on
    the two sets of K, each pass solving the two-fraction Rachford-Rice problem,
    the minimum of a convex function (Michelsen 1994).  It reads K through the
    package, so a Henry solute is allowed.

    Starts: the incipient liquid reached from a liquid nearly pure in each component
    present, and the incipient vapour of the feed as a liquid.  A finite set of
    starts is a search, not a proof of the global minimum.

    Asked only where the equations above hold: an ideal-gas vapour with no
    association, no solid phase, every component present with a vapour-pressure curve and no Henry
    constant.  Elsewhere `applies` is false and the flash is what it was.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "solver/NewtonND.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/ThermoPackage.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "unitOperations/flash/IncipientPhase.H"

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <exception>
#include <limits>
#include <vector>

namespace Choupo {
namespace gibbsDescent {

struct State
{
    scalar  V = 0.0;              // vapour fraction (0 one liquid, 1 one vapour),
                                  // or the second liquid's when liquidLiquid
    bool    liquidLiquid = false;
    sVector x, y, K;
    scalar  G = 0.0;              // G/RT per mole of feed, reference above
    scalar  residual = 0.0;       // max |d ln f|; 0 for a single phase
    int     iterations = 0;
};

inline bool applies(const ThermoPackage& thermo, const sVector& z)
{
    if (thermo.hasReactiveEquilibrium() || thermo.vleWorld() == "phiPhi"
        || !thermo.hasVapourModel() || thermo.phasesOfType("liquid").empty()
        || !thermo.phasesOfType("solid").empty())
        return false;
    if (thermo.eos().modelName() != "idealGas" || thermo.vapourAssociationPriced()
        || thermo.activity().modelName() == "ideal") return false;
    std::size_t present = 0;
    for (std::size_t i = 0; i < z.size(); ++i)
    {
        if (!(z[i] > 0.0)) continue;
        ++present;
        if (!thermo.hasSaturationCurve(i) || thermo.isHenrySolute(i)
            || thermo.isMixedHenrySolute(i)) return false;
    }
    return present > 1;
}

//  sum a_i ln(a_i / sum a), and sum a_i (ln(a_i / sum a) + ln K_i).
inline scalar mixing(const sVector& a)
{
    scalar s = 0.0, g = 0.0;
    for (const scalar v : a) s += v;
    for (const scalar v : a) if (v > 0.0) g += v * std::log(v / s);
    return g;
}
inline sVector normalised(const sVector& a)
{
    scalar s = 0.0;
    for (const scalar v : a) s += v;
    sVector w(a);
    if (s > 0.0) for (auto& v : w) v /= s;
    return w;
}
inline scalar liquidG(const ThermoPackage& thermo, scalar T, scalar P, const sVector& l)
{
    const sVector x = normalised(l);
    const sVector K = thermo.Kvec(T, P, x, x);
    scalar g = mixing(l);
    for (std::size_t i = 0; i < l.size(); ++i)
        if (l[i] > 0.0) g += l[i] * std::log(K[i]);
    return g;
}

//  The Rachford-Rice state at frozen K, bounded: V = 0 or 1 when g has no root.
inline scalar boundedRR(const sVector& z, const sVector& K)
{
    auto g = [&](scalar V) {
        scalar s = 0.0;
        for (std::size_t i = 0; i < z.size(); ++i)
            if (z[i] > 0.0) s += z[i] * (K[i] - 1.0) / (1.0 + V * (K[i] - 1.0));
        return s;
    };
    if (!(g(0.0) > 0.0)) return 0.0;
    if (!(g(1.0) < 0.0)) return 1.0;
    scalar lo = 0.0, hi = 1.0;
    for (int k = 0; k < 100; ++k)
    {
        const scalar m = 0.5 * (lo + hi);
        (g(m) > 0.0 ? lo : hi) = m;
    }
    return 0.5 * (lo + hi);
}

//  From liquid amounts `l` down to a two-phase state; false when the descent ends
//  on a single phase or above fugacityTol.
inline bool descend(const ThermoPackage& thermo, scalar T, scalar P, const sVector& z,
                    sVector l, scalar fugacityTol, State& out,
                    bool secondIsLiquid = false)
{
    const std::size_t n = z.size();
    auto vap = [&](const sVector& a) {
        sVector v(n, 0.0);
        for (std::size_t i = 0; i < n; ++i) v[i] = std::max(z[i] - a[i], 0.0);
        return v;
    };
    out.liquidLiquid = secondIsLiquid;
    auto secondG = [&](const sVector& v) {
        return secondIsLiquid ? liquidG(thermo, T, P, v) : mixing(v); };
    //  K of the phase pair; the second phase's own factor is 1 for the vapour.
    auto Kof = [&](const sVector& x, const sVector& y) {
        sVector K = thermo.Kvec(T, P, x, secondIsLiquid ? x : y);
        if (secondIsLiquid)
        {
            const sVector Kb = thermo.Kvec(T, P, y, y);
            for (std::size_t i = 0; i < n; ++i) if (z[i] > 0.0) K[i] /= Kb[i];
        }
        return K;
    };
    auto G = [&](const sVector& a) { return liquidG(thermo, T, P, a) + secondG(vap(a)); };
    auto total = [](const sVector& a) { scalar s = 0.0; for (scalar v : a) s += v; return s; };
    scalar g = G(l);
    constexpr int maxSteps = 300;
    for (int it = 0; it < maxSteps; ++it)
    {
        out.iterations = it + 1;
        const sVector x = normalised(l);
        const sVector y = normalised(vap(l));
        const sVector K = Kof(x, y);
        const scalar V = boundedRR(z, K);
        sVector d(n, 0.0);
        scalar slope = 0.0, big = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            if (!(z[i] > 0.0)) continue;
            d[i] = (1.0 - V) * z[i] / (1.0 + V * (K[i] - 1.0)) - l[i];
            slope += d[i] * (std::log(x[i]) + std::log(K[i]) - std::log(y[i]));
            big = std::max(big, std::abs(d[i]) / std::min(l[i], z[i] - l[i]));
        }
        if (!std::isfinite(slope) || !(slope < 0.0) || big < 1.0e-7) break;
        scalar t = 1.0;
        sVector a(n, 0.0);
        bool down = false;
        for (int h = 0; h < 40; ++h, t *= 0.5)
        {
            bool inside = true;
            for (std::size_t i = 0; i < n; ++i)
            {
                a[i] = l[i] + t * d[i];
                if (z[i] > 0.0 && !(a[i] > 0.0 && a[i] < z[i])) inside = false;
            }
            if (!inside) continue;
            const scalar ga = G(a);
            if (ga <= g + 1.0e-4 * t * slope) { g = ga; down = true; break; }
        }
        if (!down) break;                       // G is flat to round-off
        l = a;
        const scalar L = total(l);
        if (L < 1.0e-12 || L > 1.0 - 1.0e-12) return false;
    }

    //  Newton on ln K from there (the flash's own finish: the same equations).
    std::vector<std::size_t> act;
    for (std::size_t i = 0; i < n; ++i) if (z[i] > 0.0) act.push_back(i);
    sVector u0(act.size());
    {
        const sVector x = normalised(l);
        const sVector K = Kof(x, normalised(vap(l)));
        for (std::size_t k = 0; k < act.size(); ++k) u0[k] = std::log(K[act[k]]);
    }
    auto read = [&](const sVector& u, State& s) {
        s.K.assign(n, 0.0);
        for (std::size_t k = 0; k < act.size(); ++k) s.K[act[k]] = std::exp(u[k]);
        s.V = boundedRR(z, s.K);
        s.x.assign(n, 0.0); s.y.assign(n, 0.0);
        for (const std::size_t i : act)
        {
            s.x[i] = z[i] / (1.0 + s.V * (s.K[i] - 1.0));
            s.y[i] = s.K[i] * s.x[i];
        }
        return s.V > 0.0 && s.V < 1.0;
    };
    auto F = [&](const sVector& u) {
        sVector f(u.size(), std::numeric_limits<scalar>::quiet_NaN());
        State s;
        if (!read(u, s)) return f;
        const sVector K = Kof(s.x, s.y);
        for (std::size_t k = 0; k < act.size(); ++k) f[k] = u[k] - std::log(K[act[k]]);
        return f;
    };
    auto worst = [&](const sVector& u) {
        scalar r = 0.0;
        for (const scalar v : F(u)) r = std::isfinite(v) ? std::max(r, std::abs(v))
                                                         : std::numeric_limits<scalar>::infinity();
        return r;
    };
    sVector u = u0;
    if (!(worst(u0) < 0.01 * fugacityTol))
    {
        solver::NDOptions no;
        no.tolerance = 0.01 * fugacityTol;
        no.maxIter   = 40;
        try
        {
            const auto r = solver::newtonND(F, u0, no);
            if (r.x.size() == u0.size() && worst(r.x) < worst(u0)) u = r.x;
        }
        catch (const std::exception&) { rethrowHardRefusal(); }
    }
    if (!read(u, out)) return false;
    out.residual = worst(u);
    if (!(out.residual < fugacityTol)) return false;
    sVector lf(n, 0.0), vf(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    { lf[i] = (1.0 - out.V) * out.x[i]; vf[i] = out.V * out.y[i]; }
    out.G = liquidG(thermo, T, P, lf) + secondG(vf);
    if (secondIsLiquid)                          // two copies of one liquid are one
    {
        scalar apart = 0.0;
        for (std::size_t i = 0; i < n; ++i) apart = std::max(apart, std::abs(out.x[i] - out.y[i]));
        return apart > 1.0e-4;
    }
    return true;
}

//  Every vapour-liquid state found, a stable single phase included, lowest
//  Gibbs energy first.
inline std::vector<State> states(const ThermoPackage& thermo, scalar T, scalar P,
                                 const sVector& z, scalar fugacityTol)
{
    const std::size_t n = z.size();
    std::vector<State> all;
    State v; v.V = 1.0; v.y = z; v.x.assign(n, 0.0); v.K = thermo.Kvec(T, P, z, z);
    v.G = mixing(z);
    State l; l.V = 0.0; l.x = z; l.y.assign(n, 0.0); l.K = v.K;
    l.G = liquidG(thermo, T, P, z);
    //  One phase is a state only if no other phase forms from it (S <= 1): when a
    //  split exists and the descent does not reach it, nothing is offered for it.
    constexpr scalar forms = 1.0 + 1.0e-8;
    bool vapourStands = true;
    //  Amounts `share` of a phase of composition w taken from the feed: the largest
    //  share that keeps the rest positive, halved until G is below the whole feed's.
    auto start = [&](const sVector& w, bool liquidTrial) {
        scalar most = 1.0;
        for (std::size_t i = 0; i < n; ++i)
            if (w[i] > 0.0) most = std::min(most, z[i] / w[i]);
        const scalar whole = liquidTrial ? v.G : l.G;
        scalar share = 0.5 * most;
        for (int h = 0; h < 50; ++h, share *= 0.5)
        {
            sVector a(n, 0.0);
            bool inside = true;
            for (std::size_t i = 0; i < n; ++i)
            {
                a[i] = liquidTrial ? share * w[i] : z[i] - share * w[i];
                if (z[i] > 0.0 && !(a[i] > 0.0 && a[i] < z[i])) inside = false;
            }
            if (!inside) continue;
            sVector rest(n, 0.0);
            for (std::size_t i = 0; i < n; ++i) rest[i] = z[i] - a[i];
            if (!(liquidG(thermo, T, P, a) + mixing(rest) < whole)) continue;
            State s;
            if (descend(thermo, T, P, z, a, fugacityTol, s)) all.push_back(std::move(s));
            return;
        }
    };
    for (const auto& c : incipientPhase::liquidCorners(thermo, T, P, z))
    {
        if (c.S > 1.0) start(c.trial, true);
        if (c.S > forms) vapourStands = false;
    }
    const auto b = incipientPhase::vapour(thermo, T, P, z, v.K);
    if (b.S > 1.0 && std::isfinite(b.S)) start(b.trial, false);
    if (vapourStands)     all.push_back(v);
    if (!(b.S > forms))   all.push_back(l);
    std::stable_sort(all.begin(), all.end(),
                     [](const State& p, const State& q) { return p.G < q.G; });
    return all;
}

//  Every liquid pair found, lowest Gibbs energy first.  Starts: a liquid nearly
//  pure in each component present, the midpoint of each two, and `more`.
inline std::vector<State> liquidPairs(const ThermoPackage& thermo, scalar T, scalar P,
                                      const sVector& z, scalar fugacityTol,
                                      const std::vector<sVector>& more = {})
{
    const std::size_t n = z.size();
    std::vector<std::size_t> act;
    for (std::size_t i = 0; i < n; ++i) if (z[i] > 0.0) act.push_back(i);
    std::vector<sVector> trials(more);
    constexpr scalar rich = 0.999;
    for (std::size_t a = 0; a < act.size(); ++a)
        for (std::size_t b = a; b < act.size(); ++b)
        {
            sVector w(n, 0.0);
            for (const std::size_t i : act)
                w[i] = (1.0 - rich) / static_cast<scalar>(act.size());
            w[act[a]] += 0.5 * rich;
            w[act[b]] += 0.5 * rich;
            trials.push_back(normalised(w));
        }
    const scalar whole = liquidG(thermo, T, P, z);
    std::vector<State> all;
    for (const auto& w : trials)
    {
        scalar most = 1.0;
        for (const std::size_t i : act) if (w[i] > 0.0) most = std::min(most, z[i] / w[i]);
        sVector a(n, 0.0);
        for (std::size_t i = 0; i < n; ++i) a[i] = 0.9 * most * w[i];
        State s;
        if (descend(thermo, T, P, z, a, fugacityTol, s, true) && s.G < whole)
            all.push_back(std::move(s));
    }
    std::stable_sort(all.begin(), all.end(),
                     [](const State& p, const State& q) { return p.G < q.G; });
    return all;
}

struct ThreePhases
{
    bool    converged = false;
    scalar  betaV = 0.0, betaA = 0.0, betaB = 0.0;
    sVector y, xA, xB;
    scalar  residual = 0.0;                      // max |d ln f| between the phases
    int     iterations = 0;
    const char* why = "";
};

inline ThreePhases threePhases(const ThermoPackage& thermo, scalar T, scalar P,
                               const sVector& z, sVector y, sVector xA, sVector xB,
                               scalar tol)
{
    ThreePhases r;
    const std::size_t n = z.size();
    sVector a(n, 0.0), b(n, 0.0);                // 1/K - 1 of each liquid
    scalar u = 0.1, w = 0.1;                     // fractions of liquids A and B
    auto D = [&](std::size_t i, scalar p, scalar q) { return 1.0 + p * a[i] + q * b[i]; };
    auto value = [&](scalar p, scalar q) {
        scalar f = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            if (!(z[i] > 0.0)) continue;
            const scalar d = D(i, p, q);
            if (!(d > 0.0)) return std::numeric_limits<scalar>::infinity();
            f -= z[i] * std::log(d);
        }
        return f;
    };
    sVector lnA(n, 0.0), lnB(n, 0.0);
    constexpr int maxIter = 2000;
    for (int it = 0; it < maxIter; ++it)
    {
        r.iterations = it + 1;
        const sVector KA = thermo.Kvec(T, P, xA, y), KB = thermo.Kvec(T, P, xB, y);
        scalar res = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            if (!(z[i] > 0.0)) continue;
            if (!(KA[i] > 0.0) || !(KB[i] > 0.0) || !std::isfinite(KA[i]) || !std::isfinite(KB[i]))
            { r.why = "a component has no K-value in one of the liquids"; return r; }
            if (it > 0) res = std::max({res, std::abs(std::log(KA[i]) - lnA[i]),
                                             std::abs(std::log(KB[i]) - lnB[i])});
            lnA[i] = std::log(KA[i]); lnB[i] = std::log(KB[i]);
            a[i] = 1.0 / KA[i] - 1.0; b[i] = 1.0 / KB[i] - 1.0;
        }
        r.residual = res;
        if (it > 0 && res < tol)
        {
            if (!(r.betaV > 0.0 && r.betaA > 0.0 && r.betaB > 0.0))
            { r.why = "one phase vanishes"; return r; }
            scalar apart = 0.0;
            for (std::size_t i = 0; i < n; ++i) apart = std::max(apart, std::abs(xA[i] - xB[i]));
            if (!(apart > 1.0e-3)) { r.why = "the two liquids are one"; return r; }
            r.y = y; r.xA = xA; r.xB = xB;
            r.converged = true;
            return r;
        }
        //  The fractions at these K: Newton with halving on the convex function.
        if (!std::isfinite(value(u, w))) { u = 0.0; w = 0.0; }
        for (int k = 0; k < 100; ++k)
        {
            scalar g1 = 0.0, g2 = 0.0, h11 = 0.0, h12 = 0.0, h22 = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            {
                if (!(z[i] > 0.0)) continue;
                const scalar d = D(i, u, w), p = a[i] / d, q = b[i] / d;
                g1 -= z[i] * p;  g2 -= z[i] * q;
                h11 += z[i] * p * p;  h12 += z[i] * p * q;  h22 += z[i] * q * q;
            }
            const scalar det = h11 * h22 - h12 * h12;
            if (!(det > 1.0e-14 * h11 * h22)) { r.why = "the two liquids are one"; return r; }
            const scalar d1 = -( h22 * g1 - h12 * g2) / det;
            const scalar d2 = -(-h12 * g1 + h11 * g2) / det;
            const scalar f0 = value(u, w), slope = g1 * d1 + g2 * d2;
            if (!(slope < -1.0e-26)) break;
            scalar t = 1.0;
            while (t > 1.0e-12 && !(value(u + t * d1, w + t * d2) <= f0 + 1.0e-4 * t * slope)) t *= 0.5;
            if (!(t > 1.0e-12)) break;
            u += t * d1;  w += t * d2;
        }
        r.betaA = u; r.betaB = w; r.betaV = 1.0 - u - w;
        for (std::size_t i = 0; i < n; ++i)
        {
            if (!(z[i] > 0.0)) { y[i] = xA[i] = xB[i] = 0.0; continue; }
            y[i]  = z[i] / D(i, u, w);
            xA[i] = y[i] * (a[i] + 1.0);
            xB[i] = y[i] * (b[i] + 1.0);
        }
        y = normalised(y); xA = normalised(xA); xB = normalised(xB);
    }
    r.why = "the substitution did not converge";
    return r;
}

} // namespace gibbsDescent
} // namespace Choupo
