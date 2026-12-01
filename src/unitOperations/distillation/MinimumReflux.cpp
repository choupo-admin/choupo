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
    This file is part of Choupo (GPL-3.0-or-later).  See MinimumReflux.H.
\*---------------------------------------------------------------------------*/
/* SPDX-License-Identifier: GPL-3.0-or-later */

#include "MinimumReflux.H"

#include "thermo/SaturationCurves.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/saturation/DewPoint.H"

#include <algorithm>
#include <cmath>
#include <functional>
#include <limits>
#include <memory>
#include <stdexcept>

namespace Choupo::minimumReflux {

namespace {

scalar maxAbsDiff(const sVector& a, const sVector& b)
{
    scalar m = 0.0;
    for (std::size_t i = 0; i < a.size(); ++i) m = std::max(m, std::abs(a[i] - b[i]));
    return m;
}

//  |(zP - x) x (y - x)| in the plane of the first two fractions (4.60 / 4.62).
scalar cross2(const sVector& zP, const sVector& x, const sVector& y)
{
    if (x.size() < 3) return 0.0;
    return std::abs((zP[0] - x[0]) * (y[1] - x[1]) - (zP[1] - x[1]) * (y[0] - x[0]));
}

struct P2 { scalar a, b; };
P2 p2(const sVector& x) { return { x[0], x[1] }; }

scalar pointSegment(const P2& p, const P2& u, const P2& v)
{
    const scalar dx = v.a - u.a, dy = v.b - u.b;
    const scalar L2 = dx * dx + dy * dy;
    scalar t = L2 > 0.0 ? ((p.a - u.a) * dx + (p.b - u.b) * dy) / L2 : 0.0;
    t = std::min(1.0, std::max(0.0, t));
    return std::hypot(p.a - (u.a + t * dx), p.b - (u.b + t * dy));
}

//  u + t (v - u) = w + g (z - w) with t, g in [0,1]; parallel segments do not cross.
bool segments(const P2& u, const P2& v, const P2& w, const P2& z, scalar& t, scalar& g)
{
    const scalar d1a = v.a - u.a, d1b = v.b - u.b, d2a = z.a - w.a, d2b = z.b - w.b;
    const scalar den = d1a * d2b - d1b * d2a;
    if (std::abs(den) < 1.0e-300) return false;
    t = ((w.a - u.a) * d2b - (w.b - u.b) * d2a) / den;
    g = ((w.a - u.a) * d1b - (w.b - u.b) * d1a) / den;
    return t >= 0.0 && t <= 1.0 && g >= 0.0 && g <= 1.0;
}

//  `stop` (binary, rectifying march in a feasibility test only): the march ends
//  as soon as the liquid composition of component `stop.c`, signed by `stop.sg`,
//  has passed `stop.u` -- the far end of the stripping profile.  Past that
//  point the profiles overlap whatever the rest of the march does, so the test
//  needs no more stages; marching on to the pinch (thousands of stages beside
//  a tangent pinch) is only needed for the design stage count.
struct Stop
{
    int    c  = -1;
    scalar sg = 1.0;
    scalar u  = 0.0;
};

Profile march(const Equilibrium& eq, const Spec& spec, bool stripping, scalar r, scalar s,
              const Options& opt, const Stop& stop = Stop())
{
    Profile pr;
    const std::size_t n = spec.zF.size();
    const sVector& zP = stripping ? spec.xB : spec.xD;

    Stage st;
    st.x = zP;
    if (!eq.bubble(st.x, st.y, st.T)) { pr.end = End::notConverged; return pr; }
    //  The reflux is not a stage: its "vapour" is the top vapour, y = x_D.
    if (!stripping) st.y = zP;
    pr.stages.push_back(st);

    for (int k = 0; k < opt.maxStages; ++k)
    {
        const Stage& prev = pr.stages.back();
        Stage nx;
        if (stripping)
        {
            //  4.12 solved for the liquid of the stage above: x = (s y + x_B)/(s + 1)
            nx.x.resize(n);
            for (std::size_t i = 0; i < n; ++i) nx.x[i] = (s * prev.y[i] + zP[i]) / (s + 1.0);
            if (!eq.bubble(nx.x, nx.y, nx.T)) { pr.end = End::notConverged; return pr; }
        }
        else
        {
            //  4.11: the vapour entering from below; the stage's liquid is its dew liquid
            nx.y.resize(n);
            for (std::size_t i = 0; i < n; ++i) nx.y[i] = (r * prev.x[i] + zP[i]) / (r + 1.0);
            nx.x = prev.x;      // the hint: the previous stage's liquid (see packageEquilibrium)
            if (!eq.dew(nx.y, nx.x, nx.T)) { pr.end = End::notConverged; return pr; }
            //  The dew liquid is held to the bubble point it must invert: a dew
            //  solve that settled on another root is not a stage.
            sVector yb;
            scalar Tb = 0.0;
            if (!eq.bubble(nx.x, yb, Tb) || maxAbsDiff(yb, nx.y) > 1.0e-6)
            { pr.end = End::notConverged; return pr; }
        }
        const scalar step = maxAbsDiff(nx.x, prev.x);
        pr.stages.push_back(nx);
        if (step < opt.tolPinch) { pr.end = End::pinch; break; }
        if (stop.c >= 0 && stop.sg * nx.x[static_cast<std::size_t>(stop.c)] <= stop.u)
        { pr.end = End::crossed; break; }
    }

    const Stage& last = pr.stages.back();
    sVector yp;
    scalar Tp = 0.0;
    if (pr.stages.size() > 1 && eq.bubble(last.x, yp, Tp))
    {
        scalar res = 0.0;
        for (std::size_t i = 0; i < n; ++i)
            res = std::max(res, std::abs(stripping
                ? (s + 1.0) * last.x[i] - s * yp[i] - zP[i]          // 4.58
                : (r + 1.0) * yp[i] - r * last.x[i] - zP[i]));       // 4.57
        pr.pinchResidual = res;
        pr.collinearity  = cross2(zP, last.x, yp);
    }
    return pr;
}

//  The fractional index at which a monotone sequence u[0..] passes value v, or -1.
scalar indexAt(const std::vector<scalar>& u, scalar v)
{
    for (std::size_t j = 0; j + 1 < u.size(); ++j)
    {
        const scalar a = u[j], b = u[j + 1];
        if ((a - v) * (b - v) <= 0.0 && a != b)
            return static_cast<scalar>(j) + (a - v) / (a - b);
    }
    return -1.0;
}

void crossBinary(const Spec& spec, Evaluation& ev)
{
    //  One composition axis: the component the two products differ most in,
    //  signed so that the distillate lies above the bottoms.
    const std::size_t c = std::abs(spec.xD[0] - spec.xB[0]) >= std::abs(spec.xD[1] - spec.xB[1]) ? 0 : 1;
    const scalar sg = spec.xD[c] >= spec.xB[c] ? 1.0 : -1.0;
    std::vector<scalar> us, ur;
    for (const auto& st : ev.strip.stages) us.push_back(sg * st.x[c]);
    for (const auto& st : ev.rect.stages)  ur.push_back(sg * st.x[c]);
    const scalar gap = ur.back() - us.back();      // > 0: the pinches have not met
    ev.feasible = gap <= 0.0;
    ev.distance = std::max(0.0, gap);
    if (!ev.feasible) return;
    //  Every stripping stage inside the overlap is a possible feed stage.
    for (std::size_t i = 0; i < us.size(); ++i)
    {
        const scalar j = indexAt(ur, us[i]);
        if (j < 0.0) continue;
        Crossing cr;
        cr.nStrip = static_cast<scalar>(i);
        cr.nRect  = j;
        cr.x      = ev.strip.stages[i].x;
        ev.crossings.push_back(cr);
    }
    if (ev.crossings.empty())
    {
        //  the overlap holds no marched stripping point: take the rectifying end
        const scalar i = indexAt(us, ur.back());
        if (i >= 0.0)
        {
            Crossing cr;
            cr.nStrip = i;
            cr.nRect  = static_cast<scalar>(ur.size() - 1);
            cr.x      = ev.rect.stages.back().x;
            ev.crossings.push_back(cr);
        }
    }
}

void crossTernary(Evaluation& ev)
{
    const auto& S = ev.strip.stages;
    const auto& R = ev.rect.stages;
    scalar dmin = std::numeric_limits<scalar>::max();
    for (std::size_t i = 0; i + 1 < S.size(); ++i)
        for (std::size_t j = 0; j + 1 < R.size(); ++j)
        {
            scalar t = 0.0, g = 0.0;
            if (!segments(p2(S[i].x), p2(S[i + 1].x), p2(R[j].x), p2(R[j + 1].x), t, g)) continue;
            Crossing cr;
            cr.nStrip = static_cast<scalar>(i) + t;
            cr.nRect  = static_cast<scalar>(j) + g;
            cr.x.resize(S[i].x.size());
            for (std::size_t k = 0; k < cr.x.size(); ++k)
                cr.x[k] = S[i].x[k] + t * (S[i + 1].x[k] - S[i].x[k]);
            ev.crossings.push_back(cr);
        }
    ev.feasible = !ev.crossings.empty();
    if (ev.feasible) { ev.distance = 0.0; return; }
    for (std::size_t i = 0; i < S.size(); ++i)
        for (std::size_t j = 0; j + 1 < R.size(); ++j)
            dmin = std::min(dmin, pointSegment(p2(S[i].x), p2(R[j].x), p2(R[j + 1].x)));
    for (std::size_t j = 0; j < R.size(); ++j)
        for (std::size_t i = 0; i + 1 < S.size(); ++i)
            dmin = std::min(dmin, pointSegment(p2(R[j].x), p2(S[i].x), p2(S[i + 1].x)));
    ev.distance = dmin;
}

const Crossing* fewestStages(const Evaluation& ev)
{
    const Crossing* best = nullptr;
    for (const auto& c : ev.crossings)
        if (!best || c.nStrip + c.nRect < best->nStrip + best->nRect) best = &c;
    return best;
}

} // namespace

const char* endName(End e)
{
    switch (e)
    {
        case End::pinch:        return "pinch";
        case End::crossed:      return "crossed the stripping pinch (feasible; not marched on)";
        case End::maxStages:    return "maxStages";
        case End::notConverged: return "equilibrium solve not converged";
    }
    return "";
}

namespace
{
bool binaryDewByBubble(const std::function<bool(const sVector&, sVector&, scalar&)>& bubble,
                       const sVector& y, sVector& x, scalar& T)
{
    const scalar target = y[0];
    const scalar uHi0 = x[0];
    if (!(uHi0 > 0.0 && uHi0 <= 1.0)) return false;
    auto f = [&](scalar u, scalar& Tu) -> scalar
    {
        sVector xv{ u, 1.0 - u }, yv;
        if (!bubble(xv, yv, Tu)) return std::numeric_limits<scalar>::quiet_NaN();
        return yv[0] - target;
    };
    scalar Tu = 0.0;
    scalar hi = uHi0, fh = f(hi, Tu);
    if (!std::isfinite(fh) || fh <= 0.0) return false;     // the line must lie below the curve
    const int nSeg = 400;
    scalar lo = hi, fl = fh;
    bool bracket = false;
    for (int k = 1; k <= nSeg; ++k)
    {
        const scalar u = uHi0 * (1.0 - static_cast<scalar>(k) / static_cast<scalar>(nSeg));
        const scalar fu = f(u, Tu);
        if (!std::isfinite(fu)) continue;
        if (fu <= 0.0) { lo = u; fl = fu; bracket = true; break; }
        hi = u; fh = fu;
    }
    if (!bracket) return false;
    for (int it = 0; it < 200 && hi - lo > 1.0e-15; ++it)
    {
        const scalar mid = 0.5 * (lo + hi);
        const scalar fm = f(mid, Tu);
        if (!std::isfinite(fm)) return false;
        if (fm > 0.0) hi = mid; else lo = mid;
    }
    (void)fl;
    const scalar u = 0.5 * (lo + hi);
    sVector yv;
    if (!bubble({ u, 1.0 - u }, yv, T)) return false;
    x = { u, 1.0 - u };
    return true;
}
} // namespace

Equilibrium packageEquilibrium(const ThermoPackage& thermo, scalar P)
{
    const std::size_t n = thermo.n();
    auto Tsat = std::make_shared<sVector>(n, 350.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        const scalar t = pureSaturationTemperature(thermo, i, P);
        if (t > 0.0) (*Tsat)[i] = t;
    }
    Equilibrium eq;
    eq.bubble = [&thermo, P, Tsat, n](const sVector& x, sVector& y, scalar& T)
    {
        scalar Tg = 0.0;
        for (std::size_t i = 0; i < n; ++i) Tg += x[i] * (*Tsat)[i];
        const BubbleTSolve sv = bubbleTSolve(thermo, x, P, Tg, 1.0e-12);
        if (!sv.converged && !(std::abs(sv.residual) <= kTxyAcceptResidual)) return false;
        const sVector K = thermo.Kvec(sv.T, P, x, x);
        if (trivialSaturationRoot(thermo, sv.T, P, x, K)) return false;
        y.assign(n, 0.0);
        scalar sum = 0.0;
        for (std::size_t i = 0; i < n; ++i) { y[i] = K[i] * x[i]; sum += y[i]; }
        if (!(sum > 0.0) || !std::isfinite(sum)) return false;
        for (auto& v : y) v /= sum;
        T = sv.T;
        return true;
    };
    eq.dew = [&thermo, P, Tsat, n, bub = eq.bubble](const sVector& y, sVector& x, scalar& T)
    {
        scalar Tg = 0.0;
        for (std::size_t i = 0; i < n; ++i) Tg += y[i] * (*Tsat)[i];
        const DewPoint::Result dr = DewPoint::compute(thermo, y, P, Tg);
        if (!dr.converged || dr.x.size() != n)
        {
            //  The package's dew iteration can fail on a strongly non-ideal binary
            //  (acetone + water on UNIFAC, y = 0.8: its x-update cycles).  A binary's
            //  dew liquid is the root of y*(x) = y, y* from the package's own bubble
            //  point; the rectifying stage is the first root BELOW the previous
            //  stage's liquid (`x` on entry), so a bracketed bisection from there
            //  finds it and no other, even beside an azeotrope.  The march then
            //  holds it to the bubble point it must invert, as for any dew point.
            if (n != 2 || x.size() != 2) return false;
            return binaryDewByBubble(bub, y, x, T);
        }
        x = dr.x;
        scalar sum = 0.0;
        for (const auto v : x) sum += v;
        if (!(sum > 0.0) || !std::isfinite(sum)) return false;
        for (auto& v : x) v /= sum;
        T = dr.T;
        return true;
    };
    return eq;
}

Equilibrium constantAlpha(const sVector& alpha)
{
    Equilibrium eq;
    eq.bubble = [alpha](const sVector& x, sVector& y, scalar& T)
    {
        scalar sum = 0.0;
        y.assign(x.size(), 0.0);
        for (std::size_t i = 0; i < x.size(); ++i) { y[i] = alpha[i] * x[i]; sum += y[i]; }
        for (auto& v : y) v /= sum;
        T = 0.0;
        return true;
    };
    eq.dew = [alpha](const sVector& y, sVector& x, scalar& T)
    {
        scalar sum = 0.0;
        x.assign(y.size(), 0.0);
        for (std::size_t i = 0; i < y.size(); ++i) { x[i] = y[i] / alpha[i]; sum += x[i]; }
        for (auto& v : x) v /= sum;
        T = 0.0;
        return true;
    };
    return eq;
}

Spec balance(const sVector& zF, const sVector& xD, std::size_t kB, scalar xBk, scalar q)
{
    Spec sp;
    sp.zF = zF;
    sp.xD = xD;
    sp.q  = q;
    const scalar den = xD[kB] - xBk;
    if (std::abs(den) < 1.0e-14)
        throw std::runtime_error("minimumReflux: the declared bottoms fraction equals the "
                                 "distillate's; D/F is undetermined");
    sp.DF = (zF[kB] - xBk) / den;          // Eqs. 4.4-4.6 on component kB
    sp.BF = 1.0 - sp.DF;
    if (!(sp.DF > 0.0) || !(sp.DF < 1.0))
        throw std::runtime_error("minimumReflux: the declared products give D/F = "
            + std::to_string(sp.DF) + ", outside (0,1): the feed does not lie between "
              "the distillate and the bottoms in the declared component");
    sp.xB.resize(zF.size());
    for (std::size_t i = 0; i < zF.size(); ++i)
    {
        sp.xB[i] = (zF[i] - sp.DF * xD[i]) / sp.BF;
        if (sp.xB[i] < -1.0e-12)
            throw std::runtime_error("minimumReflux: the overall balance makes bottoms fraction "
                + std::to_string(i + 1) + " negative (" + std::to_string(sp.xB[i])
                + "): the declared products are not reachable from this feed");
        sp.xB[i] = std::max(0.0, sp.xB[i]);
    }
    sp.xB[kB] = xBk;
    return sp;
}

scalar reboilRatio(const Spec& spec, scalar r)
{
    return (r + spec.q) * spec.DF / spec.BF + spec.q - 1.0;     // 4.10
}

Evaluation evaluate(const Equilibrium& eq, const Spec& spec, scalar r, const Options& opt,
                    bool testOnly)
{
    Evaluation ev;
    ev.r = r;
    ev.s = reboilRatio(spec, r);
    ev.distance = std::numeric_limits<scalar>::quiet_NaN();
    if (!(ev.s > 0.0)) return ev;          // no vapour leaves the reboiler at this r and q
    ev.strip = march(eq, spec, true, r, ev.s, opt);
    Stop stop;
    if (testOnly && spec.zF.size() == 2 && ev.strip.stages.size() >= 2)
    {
        stop.c  = std::abs(spec.xD[0] - spec.xB[0]) >= std::abs(spec.xD[1] - spec.xB[1]) ? 0 : 1;
        stop.sg = spec.xD[static_cast<std::size_t>(stop.c)] >= spec.xB[static_cast<std::size_t>(stop.c)] ? 1.0 : -1.0;
        stop.u  = stop.sg * ev.strip.stages.back().x[static_cast<std::size_t>(stop.c)];
    }
    ev.rect  = march(eq, spec, false, r, ev.s, opt, stop);
    if (ev.strip.stages.size() < 2 || ev.rect.stages.size() < 2) return ev;
    if (spec.zF.size() == 2) crossBinary(spec, ev);
    else                     crossTernary(ev);
    return ev;
}

Result solve(const Equilibrium& eq, const Spec& spec, scalar refluxFactor, const Options& opt,
             scalar refluxRatio)
{
    Result res;
    auto rOf = [](scalar tau) { return tau / (1.0 - tau); };

    int firstEdge = -1;                     // index of the first feasible point after an infeasible one
    bool prev = false;
    for (int k = 0; k < opt.nScan; ++k)
    {
        const scalar tau = static_cast<scalar>(k) / static_cast<scalar>(opt.nScan);
        const Evaluation ev = evaluate(eq, spec, rOf(tau), opt, true);
        ScanRow row;
        row.tau = tau;
        row.r = ev.r;
        row.feasible = ev.feasible;
        row.distance = ev.distance;
        row.stages = static_cast<int>(ev.strip.stages.size() + ev.rect.stages.size());
        row.ended = ev.strip.end == End::pinch && (ev.rect.end == End::pinch || ev.rect.end == End::crossed);
        res.scan.push_back(row);
        if (ev.feasible && !prev)
        {
            ++res.windows;
            if (res.windows == 1) firstEdge = k;
        }
        prev = ev.feasible;
    }
    if (firstEdge < 0) return res;          // infeasible at every reflux of the scan
    res.found = true;

    if (firstEdge == 0)
    {
        res.atZero = true;
        res.atMin = evaluate(eq, spec, 0.0, opt, false);
    }
    else
    {
        scalar lo = res.scan[firstEdge - 1].tau, hi = res.scan[firstEdge].tau;
        res.distanceBelow = res.scan[firstEdge - 1].distance;
        for (int it = 0; it < 200; ++it)
        {
            if (rOf(hi) - rOf(lo) <= opt.tolR * std::max(1.0, rOf(hi))) break;
            const scalar mid = 0.5 * (lo + hi);
            Evaluation ev = evaluate(eq, spec, rOf(mid), opt, true);
            if (ev.feasible) hi = mid;
            else             { lo = mid; res.distanceBelow = ev.distance; }
        }
        res.tauMin = hi;
        res.rMin   = rOf(hi);
        //  the bisection judged feasibility on marches stopped at the crossing; the
        //  reported profiles at r_min are marched in full
        res.atMin  = evaluate(eq, spec, res.rMin, opt, false);
    }
    res.sMin   = reboilRatio(spec, res.rMin);
    res.VBFmin = (res.rMin + spec.q) * spec.DF + (spec.q - 1.0) * spec.BF;     // 4.69
    //  A distance that has not closed at the infeasible end of the bracket is a
    //  jump in feasibility: the mark of a tangent pinch (Example 4.9, pp. 173-174).
    if (!res.atZero && res.distanceBelow > 1.0e-3) res.controllingPinch = 2;
    else res.controllingPinch = spec.zF.size() == 2 ? 0 : 1;

    const scalar rOp = refluxRatio >= 0.0 ? refluxRatio : refluxFactor * res.rMin;
    res.design = evaluate(eq, spec, rOp, opt, false);
    if (const Crossing* c = fewestStages(res.design))
    {
        res.hasDesign = true;
        res.nRect  = c->nRect;
        res.nStrip = c->nStrip;
        res.nTotal = static_cast<int>(std::ceil(c->nRect + c->nStrip - 1.0e-9));
        res.feedStage = std::max(1, static_cast<int>(std::lround(c->nRect)));
    }
    return res;
}

} // namespace Choupo::minimumReflux
