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
    Choupo::singleVolatile

Description
    THE VAPOUR-LIQUID SPLIT WHEN EXACTLY ONE COMPONENT IS VOLATILE, AS ONE
    SCALAR EQUATION (C776 S3b, 2026-12-23).

    When the feed carries exactly one component v whose K is positive and
    every other present component has K = 0 (nonvolatile), the vapour is
    pure v (y = e_v) and the liquid keeps the nonvolatiles in their feed
    ratio.  With s = x_v the liquid is
        x_v = s,   x_j = z_j (1 - s) / (1 - z_v)   (j != v),
    the material balance gives V/F = (z_v - s) / (1 - s), and equilibrium
    is the bubble condition of that liquid at the flash's T and P,
        f(s) = ln K_v(T, P, x(s), e_v) + ln s = 0,
    which is exactly max_i |ln f_i^L - ln f_i^V| (the nonvolatiles carry no
    vapour term).  One unknown, one equation, no chemistry: K comes from
    the caller's one K door.

    WHY.  The flash's substitution x_v <- z_v / (1 + V (K_v(x) - 1)) is a
    fixed point whose slope is -d ln K_v / d ln x_v (at fixed V); when the
    volatile's activity coefficient falls steeply with its own mole
    fraction (|d ln gamma_v / d ln x_v| > 1) the fixed point REPELS and the
    iterates leave towards a composition the package may refuse.  The root
    of f is the same state, found by a bracket that never leaves it.

    THE SEARCH.  f(z_v) > 0 is the feed liquid above its bubble point (the
    caller has already said a split exists; f(z_v) <= 0 returns
    `notBoiling` and the caller keeps its own path).  From a = z_v the
    search steps DOWN in s (step 1 % of z_v, doubled after each accepted
    trial with f > 0) until f < 0, which brackets the root; Illinois
    regula falsi then closes it.  Every trial the package refuses (any
    exception from the K door) is the EDGE of the search: the refused point
    becomes the far end and bisection walks the gap between the last
    accepted trial and the refused one.  When the root is not inside what
    the package accepts, the result is `edge` with the package's own
    sentence and the last accepted s; it is never a number and never a
    crash.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <cmath>
#include <cstddef>
#include <exception>
#include <functional>
#include <limits>
#include <string>

namespace Choupo {
namespace singleVolatile {

enum class Outcome
{
    notEligible,   // not exactly one volatile, or nothing else present
    notBoiling,    // the feed liquid is at or below its bubble point
    found,         // the root, to `tol` in ln f
    edge           // the root lies beyond what the package accepts
};

struct Result
{
    Outcome     outcome = Outcome::notEligible;
    std::size_t v = 0;               // index of the volatile component
    scalar      s = 0.0;             // x_v at the root (or the last accepted trial)
    scalar      V = 0.0;             // V/F
    sVector     x, y, K;             // liquid, vapour, the package's K at (x, y)
    scalar      residual = std::numeric_limits<scalar>::infinity();   // |f| = max|d ln f|
    int         evaluations = 0;     // K evaluations (accepted and refused)
    int         refused = 0;         // trials the package refused
    std::string refusal;             // the package's sentence at the edge
    //  `edge` only: the last state the package accepted is a liquid STILL
    //  above its bubble point (f > 0), i.e. the equilibrium at this T lies on
    //  the far, concentrated side of the package's edge.  False when the feed
    //  itself was refused or the bracket closed on round-off.
    bool        boilingAtEdge = false;
};

using KDoor = std::function<sVector(const sVector& x, const sVector& y)>;

//  The liquid at s (nonvolatiles in their feed ratio) and the pure vapour.
inline void stateAt(const sVector& z, std::size_t v, scalar s,
                    sVector& x, sVector& y)
{
    const std::size_t n = z.size();
    x.assign(n, 0.0);
    y.assign(n, 0.0);
    const scalar rest = 1.0 - z[v];
    for (std::size_t j = 0; j < n; ++j)
        if (j != v) x[j] = z[j] * (1.0 - s) / rest;
    x[v] = s;
    y[v] = 1.0;
}

//  `Kfeed` is the K the caller already holds at the feed (only its zeros and
//  positives are read, to tell volatile from nonvolatile).  `tol` is on |f|.
inline Result solve(const sVector& z, const sVector& Kfeed, const KDoor& Kof,
                    scalar tol, int maxEvaluations = 400)
{
    Result r;
    const std::size_t n = z.size();
    if (Kfeed.size() != n) return r;
    std::size_t nVol = 0, nPresent = 0;
    for (std::size_t i = 0; i < n; ++i)
    {
        if (!(z[i] > 0.0)) continue;
        ++nPresent;
        const scalar k = Kfeed[i];
        if (!std::isfinite(k) || k < 0.0) return r;   // an unpriced K: not this route
        if (k > 0.0) { ++nVol; r.v = i; }
    }
    if (nVol != 1 || nPresent < 2 || !(z[r.v] < 1.0)) return r;
    const std::size_t v = r.v;

    //  f at s; false when the package refuses the trial (its sentence kept).
    sVector xs, ys;
    auto f = [&](scalar s, scalar& fv) -> bool
    {
        ++r.evaluations;
        stateAt(z, v, s, xs, ys);
        try
        {
            const sVector K = Kof(xs, ys);
            const scalar k = (K.size() == n) ? K[v] : -1.0;
            if (!(k > 0.0) || !std::isfinite(k))
            {
                ++r.refused;
                r.refusal = "the package returned no positive K for the volatile";
                return false;
            }
            fv = std::log(k) + std::log(s);
            return std::isfinite(fv);
        }
        catch (const std::exception& e)
        {
            ++r.refused;
            r.refusal = e.what();
            return false;
        }
    };

    const scalar zv = z[v];
    scalar fa = 0.0;
    if (!f(zv, fa)) { r.outcome = Outcome::edge; r.s = zv; return r; }
    if (!(fa > 0.0)) { r.outcome = Outcome::notBoiling; r.s = zv; r.residual = std::abs(fa); return r; }

    //  ---- the bracket: step down in s from the feed --------------------------
    scalar a = zv;                 // accepted, f(a) > 0
    scalar b = 0.0, fb = 0.0;      // accepted, f(b) < 0, once found
    bool   bracketed = false;
    scalar refusedAt = -1.0;       // the nearest refused s below a, once met
    scalar h = 0.01 * zv;
    while (r.evaluations < maxEvaluations)
    {
        scalar t;
        if (refusedAt >= 0.0)
        {
            if (a - refusedAt <= 1.0e-12 * zv) break;     // the edge, located
            t = 0.5 * (a + refusedAt);
        }
        else
        {
            t = a - h;
            if (!(t > 1.0e-12 * zv)) break;               // no root above s = 0
        }
        scalar ft = 0.0;
        if (!f(t, ft)) { refusedAt = t; continue; }
        if (ft > 0.0) { a = t; fa = ft; h *= 2.0; continue; }
        b = t; fb = ft; bracketed = true;
        break;
    }
    if (!bracketed)
    {
        r.outcome = Outcome::edge;
        r.boilingAtEdge = true;
        r.s = a; r.residual = fa;
        stateAt(z, v, a, r.x, r.y);
        r.V = (zv - a) / (1.0 - a);
        if (r.refusal.empty())
            r.refusal = "no state with f < 0 was reached before x_v = 0";
        return r;
    }

    //  ---- Illinois regula falsi on [b, a], f(b) < 0 < f(a) --------------------
    scalar s = a, fs = fa;
    int side = 0;
    while (r.evaluations < maxEvaluations)
    {
        s = (a * fb - b * fa) / (fb - fa);
        if (!(s > b && s < a)) s = 0.5 * (a + b);
        if (!f(s, fs))
        {
            //  A refused state INSIDE the bracket: the package's domain is
            //  not an interval here; that is the edge, said as such.
            r.outcome = Outcome::edge;
            r.boilingAtEdge = true;          // f(a) > 0 at the accepted end
            r.s = a; r.residual = fa;        // the last accepted state
            stateAt(z, v, a, r.x, r.y);
            r.V = (zv - a) / (1.0 - a);
            return r;
        }
        if (std::abs(fs) < tol || (a - b) <= 4.0e-16 * a) break;
        if (fs > 0.0) { a = s; fa = fs; if (side == +1) fb *= 0.5; side = +1; }
        else          { b = s; fb = fs; if (side == -1) fa *= 0.5; side = -1; }
    }
    r.s = s;
    r.residual = std::abs(fs);
    stateAt(z, v, s, r.x, r.y);
    r.V = (zv - s) / (1.0 - s);
    try { r.K = Kof(r.x, r.y); }
    catch (const std::exception& e) { r.outcome = Outcome::edge; r.refusal = e.what(); return r; }
    r.outcome = (r.residual < tol) ? Outcome::found : Outcome::edge;
    if (r.outcome == Outcome::edge && r.refusal.empty())
        r.refusal = "the bracket closed (round-off or the evaluation budget) with |f| above the tolerance";
    return r;
}

} // namespace singleVolatile
} // namespace Choupo
