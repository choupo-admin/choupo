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
Reference
    See MADS.H: what was read, what was not, and every place this file
    differs from the published rules.
\*---------------------------------------------------------------------------*/

#include "MADS.H"
#include "ParallelFor.H"
#include "QuadraticModel.H"

#include <algorithm>
#include <cmath>
#include <functional>
#include <iomanip>
#include <iostream>
#include <limits>
#include <map>
#include <sstream>
#include <stdexcept>

namespace Choupo::solver {

namespace {

constexpr scalar kInf = std::numeric_limits<scalar>::infinity();

//  The first primes: the Halton bases (one per variable; 64 variables is far
//  beyond any case the driver will see).
const int kPrimes[] = {
      2,  3,  5,  7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53,
     59, 61, 67, 71, 73, 79, 83, 89, 97,101,103,107,109,113,127,131,
    137,139,149,151,157,163,167,173,179,181,191,193,197,199,211,223,
    227,229,233,239,241,251,257,263,269,271,277,281,283,293,307,311};
constexpr std::size_t kNPrimes = sizeof(kPrimes) / sizeof(kPrimes[0]);

scalar radicalInverse(long index, int base)
{
    scalar f = 1.0, r = 0.0;
    while (index > 0)
    {
        f /= base;
        r += f * static_cast<scalar>(index % base);
        index /= base;
    }
    return r;
}

struct Entry
{
    sVector x;
    scalar  f  = kInf;
    scalar  h  = kInf;      // 0 feasible, > 0 infeasible, +inf failed
    sVector c;
    bool    ok = false;
};

using Key = sVector;

//  Are +/- the columns of B (n vectors of length n) a positive spanning set?
//  Yes iff B is nonsingular.  Gaussian elimination with pivoting.
bool nonsingular(std::vector<sVector> cols)
{
    const std::size_t n = cols.size();
    for (std::size_t k = 0; k < n; ++k)
    {
        std::size_t p = k;
        for (std::size_t j = k + 1; j < n; ++j)
            if (std::abs(cols[j][k]) > std::abs(cols[p][k])) p = j;
        if (std::abs(cols[p][k]) < 1.0e-9) return false;
        std::swap(cols[p], cols[k]);
        for (std::size_t j = k + 1; j < n; ++j)
        {
            const scalar m = cols[j][k] / cols[k][k];
            for (std::size_t i = k; i < n; ++i) cols[j][i] -= m * cols[k][i];
        }
    }
    return true;
}

} // anonymous namespace

MADSResult mads(const MADSEvaluator& eval,
                const sVector& x0,
                const sVector& lo,
                const sVector& hi,
                const MADSOptions& opts)
{
    const std::size_t n = x0.size();
    if (lo.size() != n || hi.size() != n || n == 0 || n > kNPrimes)
        throw std::runtime_error("mads: bounds and start must have the same"
                                 " size, between 1 and 64");
    if (!(opts.tau > 0.0 && opts.tau < 1.0))
        throw std::runtime_error("mads: tau must lie in (0,1)");

    std::vector<bool> isInt = opts.isInt;
    isInt.resize(n, false);
    sVector range(n);
    bool allInt = true;
    for (std::size_t i = 0; i < n; ++i)
    {
        range[i] = hi[i] - lo[i];
        if (!(range[i] > 0.0)) throw std::runtime_error("mads: hi must exceed lo");
        if (!isInt[i]) allInt = false;
    }

    MADSResult R;
    std::map<Key, Entry> cache;
    std::vector<const Entry*> all;          // insertion order (stable pointers)

    auto project = [&](sVector x) {
        for (std::size_t i = 0; i < n; ++i)
        {
            if (isInt[i]) x[i] = std::round(x[i]);
            x[i] = std::min(std::max(x[i], lo[i]), hi[i]);
        }
        return x;
    };

    //  Evaluate (or fetch) a point; returns the cache entry.
    auto evaluate = [&](const sVector& xin, bool& fromCache) -> const Entry& {
        sVector x = project(xin);
        auto it = cache.find(x);
        if (it != cache.end()) { fromCache = true; ++R.cacheHits; return it->second; }
        fromCache = false;
        ++R.evaluations;
        Entry e;
        e.x = x;
        const MADSResponse r = eval(x);
        e.ok = r.ok && std::isfinite(r.f);
        for (scalar cj : r.c) if (!std::isfinite(cj)) e.ok = false;
        if (e.ok)
        {
            e.f = r.f; e.c = r.c; e.h = 0.0;
            for (scalar cj : r.c) if (cj > 0.0) e.h += cj * cj;
        }
        else ++R.failures;
        auto ins = cache.emplace(x, std::move(e));
        all.push_back(&ins.first->second);
        return ins.first->second;
    };

    const Entry* xF = nullptr;      // feasible incumbent
    const Entry* xI = nullptr;      // infeasible incumbent
    scalar hMax = kInf;

    //  F^k, U^k, I^k from the whole cache (definitions of G-2019-65 / 2012.10173).
    auto recomputeIncumbents = [&]() {
        xF = nullptr; xI = nullptr;
        for (const Entry* e : all)
            if (e->ok && e->h == 0.0 && (!xF || e->f < xF->f)) xF = e;
        for (const Entry* e : all)
        {
            if (!e->ok || !(e->h > 0.0) || e->h > hMax) continue;
            bool dominated = false;
            for (const Entry* y : all)
            {
                if (!y->ok || !(y->h > 0.0)) continue;
                if ((y->h < e->h && y->f <= e->f) || (y->h <= e->h && y->f < e->f))
                { dominated = true; break; }
            }
            if (!dominated && (!xI || e->f < xI->f)) xI = e;
        }
    };

    auto dominatesInf = [](const Entry& a, const Entry& b) {
        return (a.h < b.h && a.f <= b.f) || (a.h <= b.h && a.f < b.f);
    };

    //  The start.
    bool fc;
    evaluate(x0, fc);
    recomputeIncumbents();

    scalar Delta = opts.pollSize0;
    std::string reason = "iteration cap reached";

    //  The last dominating success (C587 A.5, `search speculative`): the point
    //  and the step that reached it, from the centre it was polled around.
    bool    haveDir = false;
    sVector lastBase, lastDir;

    for (int k = 0; k < opts.maxIter; ++k)
    {
        R.iterations = k + 1;
        if (!xF && !xI)
        { reason = "no valid evaluation (every point failed)"; break; }
        if (R.evaluations >= opts.maxEval)
        { reason = "evaluation budget reached"; break; }

        const scalar delta = std::min(Delta, Delta * Delta);
        const scalar DeltaUsed = Delta;

        //  Mesh and frame, variable by variable (integers: floor of 1).
        sVector m(n), e(n);
        bool floorAll = true;
        for (std::size_t i = 0; i < n; ++i)
        {
            m[i] = delta * range[i];
            e[i] = Delta * range[i];
            if (isInt[i])
            {
                m[i] = std::max(1.0, std::round(m[i]));
                e[i] = std::max(e[i], 1.0);
                if (!(m[i] <= 1.0 && e[i] <= 1.0)) floorAll = false;
            }
            else floorAll = false;
        }

        //  Directions: Householder of the Halton vector, scaled to the frame.
        const long t = static_cast<long>(opts.seed) + k + 1;
        sVector u(n);
        scalar nu2 = 0.0;
        for (std::size_t j = 0; j < n; ++j)
        {
            u[j] = 2.0 * radicalInverse(t, kPrimes[j]) - 1.0;
            nu2 += u[j] * u[j];
        }
        if (nu2 < 1.0e-12) { u.assign(n, 0.0); u[0] = 1.0; nu2 = 1.0; }
        std::vector<sVector> cols(n, sVector(n, 0.0));   // displacement vectors
        for (std::size_t j = 0; j < n; ++j)
        {
            scalar mx = 0.0;
            sVector col(n);
            for (std::size_t i = 0; i < n; ++i)
            {
                col[i] = (i == j ? nu2 : 0.0) - 2.0 * u[i] * u[j];
                mx = std::max(mx, std::abs(col[i]));
            }
            for (std::size_t i = 0; i < n; ++i)
                cols[j][i] = m[i] * std::round(e[i] * (col[i] / mx) / m[i]);
        }
        {
            //  Singular after rounding => the coordinate directions.
            std::vector<sVector> unit(n, sVector(n, 0.0));
            for (std::size_t j = 0; j < n; ++j)
                for (std::size_t i = 0; i < n; ++i)
                    unit[j][i] = cols[j][i] / e[i];       // in frame units
            if (!nonsingular(unit))
                for (std::size_t j = 0; j < n; ++j)
                {
                    cols[j].assign(n, 0.0);
                    cols[j][j] = std::max(e[j], m[j]);
                }
        }

        const Entry* fOld = xF;
        const Entry* iOld = xI;
        const scalar hIold = iOld ? iOld->h : kInf;

        //  Primary / secondary poll centres.
        const Entry* primary   = nullptr;
        const Entry* secondary = nullptr;
        if (xF && (!xI || xF->f <= xI->f)) { primary = xF; secondary = xI; }
        else                               { primary = xI; secondary = xF; }

        bool dominating = false, improving = false;
        int nEval = 0, nCache = 0;
        const sVector* curCentre = nullptr;      // centre of the point being classified
        const Entry*   domEntry  = nullptr;      // the first dominating point, list order
        sVector        domStep;                  // its step from its centre
        int            domStage  = 0;            // 1 = search, 2 = poll
        int            stage     = 0;

        auto markDom = [&](const Entry& tr) {
            if (!dominating && curCentre)
            {
                domEntry = &tr; domStage = stage;
                domStep.resize(n);
                for (std::size_t i = 0; i < n; ++i) domStep[i] = tr.x[i] - (*curCentre)[i];
            }
            dominating = true;
        };

        auto classify = [&](const Entry& tr) {
            if (!tr.ok) return;
            if (tr.h == 0.0)
            {
                if (!fOld || tr.f < fOld->f) markDom(tr);
                return;
            }
            if (tr.h > hMax) return;                     // beyond the barrier
            if (iOld && dominatesInf(tr, *iOld)) { markDom(tr); return; }
            if (tr.h < hIold) improving = true;
        };

        //  One ordered list, consumed in blocks of `blockSize` consecutive
        //  points (C587 A.4).  A point already in the cache, or equal to an
        //  earlier point of the same block, is not sent (a cache hit, counted
        //  in order); a block is cut to the evaluations the budget still
        //  allows; the block's results enter the cache and are classified in
        //  list order; a dominating point drops the rest of the list.
        auto runList = [&](const std::vector<sVector>& list, std::size_t blockSize,
                           const std::vector<sVector>& centres) {
            std::size_t pos = 0;
            while (pos < list.size() && !dominating && R.evaluations < opts.maxEval)
            {
                const long remaining = static_cast<long>(opts.maxEval) - R.evaluations;
                std::vector<sVector> items;                 // projected, list order
                std::vector<bool>    isNew;
                std::vector<sVector> send;
                for (std::size_t q = pos; q < list.size() && items.size() < blockSize; ++q)
                {
                    sVector x = project(list[q]);
                    bool hit = cache.count(x) > 0;
                    if (!hit)
                        for (const sVector& s : send) if (s == x) { hit = true; break; }
                    if (!hit)
                    {
                        if (static_cast<long>(send.size()) >= remaining) break;
                        send.push_back(x);
                    }
                    items.push_back(std::move(x));
                    isNew.push_back(!hit);
                }
                std::vector<MADSResponse> resp;
                if (!send.empty())
                {
                    if (opts.evalBlock)
                    {
                        resp = opts.evalBlock(send);
                        if (resp.size() != send.size())
                            throw std::runtime_error("mads: the block evaluator returned"
                                " a different number of responses than points");
                    }
                    else
                        for (const sVector& s : send) resp.push_back(eval(s));
                }
                std::size_t si = 0;
                for (std::size_t q = 0; q < items.size(); ++q)
                {
                    const Entry* tr = nullptr;
                    if (isNew[q])
                    {
                        const MADSResponse& r = resp[si++];
                        ++R.evaluations;
                        Entry en;
                        en.x = items[q];
                        en.ok = r.ok && std::isfinite(r.f);
                        for (scalar cj : r.c) if (!std::isfinite(cj)) en.ok = false;
                        if (en.ok)
                        {
                            en.f = r.f; en.c = r.c; en.h = 0.0;
                            for (scalar cj : r.c) if (cj > 0.0) en.h += cj * cj;
                        }
                        else ++R.failures;
                        auto ins = cache.emplace(items[q], std::move(en));
                        all.push_back(&ins.first->second);
                        tr = &ins.first->second;
                        ++nEval;
                    }
                    else
                    {
                        ++R.cacheHits; ++nCache;
                        tr = &cache.find(items[q])->second;
                    }
                    curCentre = &centres[pos + q];
                    classify(*tr);
                }
                pos += items.size();
            }
        };

        //  Step 1, the search (A.5).  Its points are ALWAYS THEIR OWN BLOCK,
        //  whatever `block` is; a dominating one skips the poll.
        //  `speculative`: one point further along the last dominating step,
        //  from the point it reached, the step put on the CURRENT mesh
        //  (integers: whole numbers, at least 1 when the step moved them).
        int nSearch = 0;
        std::string searchInfo;

        //  The speculative point (also the fallback of `quadratic`): empty
        //  when there is no direction, it does not move, or it is cached.
        auto speculativePoint = [&]() {
            std::vector<sVector> out;
            if (!haveDir) return out;
            sVector xs(n);
            bool moved = false;
            for (std::size_t i = 0; i < n; ++i)
            {
                scalar di = lastDir[i];
                if (di != 0.0)
                {
                    scalar q = m[i] * std::round(di / m[i]);
                    if (q == 0.0) q = (di > 0.0 ? m[i] : -m[i]);
                    di = q;
                }
                xs[i] = lastBase[i] + di;
            }
            xs = project(xs);
            for (std::size_t i = 0; i < n; ++i)
                if (xs[i] != lastBase[i]) moved = true;
            if (moved && !cache.count(xs)) out.push_back(xs);
            return out;
        };

        //  `quadratic` (A.5): per centre, models of f and of each c_j on the
        //  cache points within `searchRadius` FRAMES of the centre (coordinates
        //  u = (x - centre)/frame, per variable), minimised by mads on the
        //  models inside the box and the radius; the minimiser put on the
        //  mesh around the centre.  The models of the primary centre are kept
        //  to order the poll.
        struct CentreModel { QuadraticModel f; std::vector<QuadraticModel> c; sVector centre; bool ok = false; };
        CentreModel primModel;
        std::vector<sVector> quadPts, quadCentres;
        if (opts.search == MADSOptions::Search::quadratic)
        {
            const Entry* cs[2] = { xF, xI };
            const char*  nm[2] = { "feas", "infeas" };
            for (int ci = 0; ci < 2; ++ci)
            {
                const Entry* ce = cs[ci];
                if (!ce || (ci == 1 && ce == cs[0])) continue;
                std::vector<sVector> U;
                std::vector<const Entry*> pts;
                for (const Entry* en : all)
                {
                    if (!en->ok) continue;
                    sVector u(n);
                    bool inside = true;
                    for (std::size_t i = 0; i < n && inside; ++i)
                    {
                        u[i] = (en->x[i] - ce->x[i]) / e[i];
                        if (std::abs(u[i]) > opts.searchRadius) inside = false;
                    }
                    if (inside) { U.push_back(std::move(u)); pts.push_back(en); }
                }
                sVector yf(pts.size());
                for (std::size_t r = 0; r < pts.size(); ++r) yf[r] = pts[r]->f;
                CentreModel cm;
                cm.centre = ce->x;
                cm.f = fitQuadratic(U, yf);
                bool good = cm.f.ok();
                const std::size_t mc = ce->c.size();
                for (std::size_t j = 0; j < mc && good; ++j)
                {
                    sVector yc(pts.size());
                    for (std::size_t r = 0; r < pts.size(); ++r) yc[r] = pts[r]->c[j];
                    cm.c.push_back(fitQuadratic(U, yc));
                    if (!cm.c.back().ok()) good = false;
                }
                cm.ok = good;
                if (!searchInfo.empty()) searchInfo += "; ";
                searchInfo += nm[ci];
                searchInfo += ": ";
                if (!good)
                {
                    ++R.modelsNone;
                    searchInfo += "no model (" + (cm.f.ok()
                        ? std::string("a constraint model is degenerate")
                        : cm.f.label()) + ")";
                    continue;
                }
                if (cm.f.kind == QuadraticModel::Kind::LS) ++R.modelsLS; else ++R.modelsMFN;
                searchInfo += cm.f.label();
                if (ce == primary) primModel = cm;
                //  The subproblem, on the models.
                sVector slo(n), shi(n);
                for (std::size_t i = 0; i < n; ++i)
                {
                    slo[i] = std::max(lo[i], ce->x[i] - opts.searchRadius * e[i]);
                    shi[i] = std::min(hi[i], ce->x[i] + opts.searchRadius * e[i]);
                    if (isInt[i]) { slo[i] = std::ceil(slo[i]); shi[i] = std::floor(shi[i]); }
                }
                bool boxOk = true;
                for (std::size_t i = 0; i < n; ++i) if (!(shi[i] > slo[i])) boxOk = false;
                if (!boxOk) { searchInfo += " (model box empty)"; continue; }
                auto mEval = [&](const sVector& x) {
                    sVector u(n);
                    for (std::size_t i = 0; i < n; ++i) u[i] = (x[i] - ce->x[i]) / e[i];
                    MADSResponse r;
                    r.f = cm.f.eval(u);
                    for (const QuadraticModel& q : cm.c) r.c.push_back(q.eval(u));
                    return r;
                };
                MADSOptions io;
                io.maxEval = 2000; io.maxIter = 500; io.epsStop = 1.0e-6;
                io.seed = 0; io.isInt = isInt;
                const MADSResult sub = mads(mEval, ce->x, slo, shi, io);
                if (!sub.found) { searchInfo += " (model minimisation failed)"; continue; }
                sVector xm(n);
                for (std::size_t i = 0; i < n; ++i)
                    xm[i] = ce->x[i] + m[i] * std::round((sub.x[i] - ce->x[i]) / m[i]);
                xm = project(xm);
                const sVector um = [&]() { sVector u(n); for (std::size_t i = 0; i < n; ++i) u[i] = (xm[i] - ce->x[i]) / e[i]; return u; }();
                bool same = true;
                for (std::size_t i = 0; i < n; ++i) if (xm[i] != ce->x[i]) same = false;
                bool dup = false;
                for (const sVector& qp : quadPts) if (qp == xm) dup = true;
                if (same) { searchInfo += " (model minimiser is the centre)"; continue; }
                if (cache.count(xm) || dup) { searchInfo += " (model minimiser already evaluated)"; continue; }
                {
                    std::ostringstream os;
                    os << std::setprecision(4) << " -> predicted f " << cm.f.eval(um);
                    searchInfo += os.str();
                }
                quadPts.push_back(xm); quadCentres.push_back(ce->x);
            }
        }

        std::vector<sVector> searchList, searchCentres;
        if (opts.search == MADSOptions::Search::quadratic)
        {
            searchList = quadPts; searchCentres = quadCentres;
            if (searchList.empty())
            {
                const std::vector<sVector> sp = speculativePoint();
                if (!sp.empty())
                {
                    searchList = sp; searchCentres = {lastBase};
                    ++R.searchFallbacks;
                    searchInfo += "  => no model point: speculative point instead";
                }
                else searchInfo += "  => no model point, no speculative point: no search";
            }
        }
        else if (opts.search == MADSOptions::Search::speculative)
        {
            searchList = speculativePoint();
            if (!searchList.empty()) searchCentres = {lastBase};
        }
        if (!searchList.empty())
        {
            const int before = nEval;
            stage = 1;
            runList(searchList, searchList.size(), searchCentres);
            nSearch = nEval - before;
            R.searchTried += nSearch;
        }
        const bool searchWon = dominating;

        //  Step 2, the poll: primary (direction j, sign + then -), then the
        //  secondary centre's reduced poll (first direction), as one list.
        if (!dominating)
        {
            std::vector<sVector> pollList;
            std::vector<sVector> centres;
            auto addAround = [&](const Entry* centre, std::size_t nDir) {
                for (std::size_t j = 0; j < nDir; ++j)
                    for (int sgn = 1; sgn >= -1; sgn -= 2)
                    {
                        sVector xt = centre->x;
                        for (std::size_t i = 0; i < n; ++i)
                            xt[i] += sgn * cols[j][i];
                        pollList.push_back(std::move(xt));
                        centres.push_back(centre->x);
                    }
            };
            addAround(primary, n);
            if (primModel.ok)
            {
                //  Ordered by the primary centre's models: predicted feasible
                //  first, then predicted f, ties by the list index (stable).
                const std::size_t np = pollList.size();
                std::vector<std::size_t> idx(np);
                std::vector<scalar> pf(np), ph(np);
                for (std::size_t a = 0; a < np; ++a)
                {
                    idx[a] = a;
                    const sVector xp = project(pollList[a]);
                    sVector uu(n);
                    for (std::size_t i = 0; i < n; ++i) uu[i] = (xp[i] - primary->x[i]) / e[i];
                    pf[a] = primModel.f.eval(uu);
                    ph[a] = 0.0;
                    for (const QuadraticModel& q : primModel.c)
                        { const scalar v = q.eval(uu); if (v > 0.0) ph[a] += v * v; }
                }
                std::stable_sort(idx.begin(), idx.end(), [&](std::size_t a, std::size_t b) {
                    const bool fa = (ph[a] == 0.0), fb = (ph[b] == 0.0);
                    if (fa != fb) return fa;
                    return pf[a] < pf[b];
                });
                std::vector<sVector> pl2;
                for (std::size_t a : idx) pl2.push_back(pollList[a]);
                pollList = pl2;
            }
            if (secondary) addAround(secondary, 1);
            stage = 2;
            runList(pollList, static_cast<std::size_t>(std::max(1, opts.block)), centres);

            //  The rounded poll directions may be diagonal, so an unsuccessful
            //  poll at the floor of the mesh has not tried every neighbour.
            //  Before the run may stop, x +- 1 along each integer is tried.
            const bool wouldStop = !improving
                && ((allInt && floorAll) || (!allInt && Delta * opts.tau < opts.epsStop));
            if (!dominating && wouldStop)
            {
                std::vector<sVector> axial, axialCentres;
                for (std::size_t i = 0; i < n; ++i)
                    for (int sgn = 1; isInt[i] && sgn >= -1; sgn -= 2)
                    {
                        sVector xt = primary->x;
                        xt[i] += sgn;
                        if (xt[i] < lo[i] || xt[i] > hi[i]) continue;
                        axial.push_back(std::move(xt));
                        axialCentres.push_back(primary->x);
                    }
                runList(axial, static_cast<std::size_t>(std::max(1, opts.block)), axialCentres);
            }
        }

        std::string outcome;
        if (dominating)
        {
            outcome = "dominating";
            hMax = hIold;                                 // h_I^k
            Delta = std::min(1.0, Delta / opts.tau);
        }
        else if (improving)
        {
            outcome = "improving";
            scalar hm = 0.0;
            for (const Entry* v : all)
                if (v->ok && v->h > 0.0 && v->h < hIold) hm = std::max(hm, v->h);
            hMax = hm;               // max{h(v) : h(v) < h_I^k, v in the cache}
        }
        else
        {
            outcome = "unsuccessful";
            hMax = hIold;
            Delta *= opts.tau;
        }
        recomputeIncumbents();
        if (dominating && domEntry)
        {
            haveDir = true; lastBase = domEntry->x; lastDir = domStep;
            if (domStage == 1) ++R.searchWins;
        }
        else if (opts.search != MADSOptions::Search::none && !dominating)
            haveDir = false;                      // the direction is spent

        MADSTrace tr;
        tr.iteration = k + 1;
        tr.pollSize = DeltaUsed; tr.meshSize = delta;      // the sizes this iteration POLLED with
        tr.nPoll = nEval; tr.nCached = nCache; tr.outcome = outcome;
        tr.fFeasible = xF ? xF->f : kInf;
        tr.fInfeas = xI ? xI->f : kInf;
        tr.hInfeas = xI ? xI->h : kInf;
        tr.hMax = hMax;
        const Entry* best = xF ? xF : xI;
        if (best) { tr.x = best->x; tr.f = best->f; tr.h = best->h; }
        tr.evaluations = R.evaluations;
        tr.nSearch = nSearch;
        tr.searchInfo = searchInfo;
        tr.foundBy = !dominating ? "" : (searchWon ? "search" : "poll");
        if (opts.onIter) opts.onIter(tr);

        if (R.evaluations >= opts.maxEval)
        { reason = "evaluation budget reached"; break; }
        if (Delta < opts.epsStop)
        { reason = "poll size below tolerance"; R.converged = true; break; }
        if (allInt && floorAll && outcome == "unsuccessful")
        { reason = "integer neighbourhood exhausted (mesh at its floor of 1)";
          R.converged = true; break; }
    }

    R.pollSize = Delta;
    R.reason = reason;
    const Entry* best = xF ? xF : xI;
    if (best)
    {
        R.found = true; R.x = best->x; R.f = best->f; R.h = best->h;
        R.c = best->c; R.feasible = (best->h == 0.0);
    }
    return R;
}

// ===========================================================================
//  verifyMADS -- two published problems, every run.
// ===========================================================================
namespace {

struct MadsProblem
{
    std::string name;
    std::function<scalar(const sVector&)> f;
    std::vector<std::function<scalar(const sVector&)>> c;   // <= 0
    sVector lo, hi, x0;
    scalar fStar;
    scalar tol;
};

//  `block` 0: the one-point evaluator (today's path); otherwise the block
//  evaluator, each block run by parallelFor on `threads` threads.  `hist`
//  collects every iteration's trace for an exact comparison.
MADSResult solveMads(const MadsProblem& p, int seed, int block = 0,
                     std::size_t threads = 1, std::vector<MADSTrace>* hist = nullptr,
                     MADSOptions::Search search = MADSOptions::Search::none)
{
    auto eval = [&](const sVector& x) {
        MADSResponse r;
        r.f = p.f(x);
        for (const auto& cj : p.c) r.c.push_back(cj(x));
        return r;
    };
    MADSOptions o;
    if (block >= 1)
    {
        o.block = block;
        o.evalBlock = [&](const std::vector<sVector>& pts) {
            std::vector<MADSResponse> out(pts.size());
            parallelFor(pts.size(), threads,
                        [&](std::size_t i) { out[i] = eval(pts[i]); });
            return out;
        };
    }
    if (hist) o.onIter = [hist](const MADSTrace& t) { hist->push_back(t); };
    o.maxEval = 4000;
    o.maxIter = 1000;
    o.epsStop = 1.0e-5;
    o.seed    = seed;
    o.search  = search;
    return mads(eval, p.x0, p.lo, p.hi, o);
}

scalar checkMads(const MadsProblem& p, int verbosity, bool contracts)
{
    const MADSResult R  = solveMads(p, 0);
    const MADSResult R2 = solveMads(p, 0);
    const scalar err = std::abs(R.f - p.fStar);
    if (verbosity >= 3)
        std::cout << "  [verifyMADS] " << std::left << std::setw(5) << p.name
                  << std::right << "  f = " << std::setprecision(8) << std::fixed
                  << R.f << "  (published " << p.fStar << ")  |df| = "
                  << std::scientific << std::setprecision(2) << err
                  << "  evals " << R.evaluations << "  " << R.reason << "\n";
    if (!R.feasible || !(err < p.tol))
        throw std::runtime_error("verifyMADS FAILED on " + p.name + ": f="
            + std::to_string(R.f) + " vs published " + std::to_string(p.fStar)
            + " (|df|=" + std::to_string(err) + " > " + std::to_string(p.tol)
            + (R.feasible ? "" : ", infeasible") + ").  The MADS has a bug --"
            " FIX it, do NOT loosen the tolerance.");
    if (R.f != R2.f || R.evaluations != R2.evaluations)
        throw std::runtime_error("verifyMADS FAILED on " + p.name + ": two"
            " runs with the same seed differ -- the search is not deterministic");

    if (!contracts) return err;

    //  THE BLOCK CONTRACT (C587 A.4).  (a) block 1 through the block
    //  evaluator IS the one-point path; (b) block 4 gives the same history at
    //  1 and at 4 threads, and still reaches the published optimum.
    auto sameHist = [](const std::vector<MADSTrace>& a, const std::vector<MADSTrace>& b) {
        if (a.size() != b.size()) return false;
        for (std::size_t i = 0; i < a.size(); ++i)
            if (a[i].iteration != b[i].iteration || a[i].pollSize != b[i].pollSize
                || a[i].nPoll != b[i].nPoll || a[i].nCached != b[i].nCached
                || a[i].outcome != b[i].outcome || a[i].f != b[i].f
                || a[i].h != b[i].h || a[i].x != b[i].x
                || a[i].evaluations != b[i].evaluations
                || a[i].nSearch != b[i].nSearch || a[i].foundBy != b[i].foundBy) return false;
        return true;
    };
    std::vector<MADSTrace> h0, h1, h4a, h4b;
    const MADSResult R0 = solveMads(p, 0, 0, 1, &h0);
    const MADSResult R1 = solveMads(p, 0, 1, 1, &h1);
    const MADSResult B1 = solveMads(p, 0, 4, 1, &h4a);
    const MADSResult B4 = solveMads(p, 0, 4, 4, &h4b);
    if (!sameHist(h0, h1) || R0.f != R1.f || R0.evaluations != R1.evaluations
        || R0.cacheHits != R1.cacheHits)
        throw std::runtime_error("verifyMADS FAILED on " + p.name + ": block 1 through the"
            " block evaluator differs from the one-point path");
    if (!sameHist(h4a, h4b) || B1.f != B4.f || B1.x != B4.x
        || B1.evaluations != B4.evaluations || B1.cacheHits != B4.cacheHits)
        throw std::runtime_error("verifyMADS FAILED on " + p.name + ": block 4 at 1 and"
            " at 4 threads gave different histories -- the block contract is broken");
    const scalar errB = std::abs(B1.f - p.fStar);
    if (!B1.feasible || !(errB < p.tol))
        throw std::runtime_error("verifyMADS FAILED on " + p.name + ": block 4 f="
            + std::to_string(B1.f) + " vs published " + std::to_string(p.fStar));
    if (verbosity >= 3)
        std::cout << "  [verifyMADS] " << p.name << "  block identity: block 1 == one-point"
                  << " (" << R0.evaluations << " evals); block 4 at 1 and 4 threads identical"
                  << " (" << B1.evaluations << " evals, " << h4a.size() << " iterations, |df| = "
                  << std::scientific << std::setprecision(2) << errB << ")\n";

    //  THE SEARCH (C587 A.5, `search speculative`): reaches the published
    //  optimum, is deterministic, and its history is the same at block 4 on
    //  1 and on 4 threads (the search is always its own block).
    {
        const auto spec = MADSOptions::Search::speculative;
        std::vector<MADSTrace> s1, s4;
        const MADSResult S1 = solveMads(p, 0, 4, 1, &s1, spec);
        const MADSResult S4 = solveMads(p, 0, 4, 4, &s4, spec);
        const MADSResult S0 = solveMads(p, 0, 0, 1, nullptr, spec);
        const MADSResult S0b = solveMads(p, 0, 0, 1, nullptr, spec);
        const scalar errS = std::abs(S0.f - p.fStar);
        if (!S0.feasible || !(errS < p.tol))
            throw std::runtime_error("verifyMADS FAILED on " + p.name + ": search speculative f="
                + std::to_string(S0.f) + " vs published " + std::to_string(p.fStar));
        if (S0.f != S0b.f || S0.evaluations != S0b.evaluations)
            throw std::runtime_error("verifyMADS FAILED on " + p.name
                + ": search speculative is not deterministic");
        if (!sameHist(s1, s4) || S1.f != S4.f || S1.evaluations != S4.evaluations)
            throw std::runtime_error("verifyMADS FAILED on " + p.name + ": search speculative"
                " at block 4 gave different histories at 1 and 4 threads");
        if (verbosity >= 3)
            std::cout << "  [verifyMADS] " << p.name << "  search speculative: |df| = "
                      << std::scientific << std::setprecision(2) << errS << ", "
                      << S0.evaluations << " evals (none: " << R.evaluations << "), "
                      << S0.searchWins << " of " << S0.searchTried
                      << " search points dominated\n";
    }

    //  THE QUADRATIC SEARCH (C587 A.5): the same four contracts, and the
    //  counts beside `none` and `speculative` (the table of S-A4b).
    {
        const auto quad = MADSOptions::Search::quadratic;
        std::vector<MADSTrace> q1, q4;
        const MADSResult Q1 = solveMads(p, 0, 4, 1, &q1, quad);
        const MADSResult Q4 = solveMads(p, 0, 4, 4, &q4, quad);
        const MADSResult Q0 = solveMads(p, 0, 0, 1, nullptr, quad);
        const MADSResult Q0b = solveMads(p, 0, 0, 1, nullptr, quad);
        const scalar errQ = std::abs(Q0.f - p.fStar);
        if (!Q0.feasible || !(errQ < p.tol))
            throw std::runtime_error("verifyMADS FAILED on " + p.name + ": search quadratic f="
                + std::to_string(Q0.f) + " vs published " + std::to_string(p.fStar));
        if (Q0.f != Q0b.f || Q0.evaluations != Q0b.evaluations || Q0.x != Q0b.x)
            throw std::runtime_error("verifyMADS FAILED on " + p.name
                + ": search quadratic is not deterministic");
        if (!sameHist(q1, q4) || Q1.f != Q4.f || Q1.evaluations != Q4.evaluations
            || Q1.x != Q4.x)
            throw std::runtime_error("verifyMADS FAILED on " + p.name + ": search quadratic"
                " at block 4 gave different histories at 1 and 4 threads");
        if (verbosity >= 3)
        {
            const MADSResult Sp = solveMads(p, 0, 0, 1, nullptr, MADSOptions::Search::speculative);
            std::cout << "  [verifyMADS] " << p.name << "  search quadratic: |df| = "
                      << std::scientific << std::setprecision(2) << errQ << ", "
                      << Q0.evaluations << " evals (none " << R.evaluations
                      << ", speculative " << Sp.evaluations << "), "
                      << Q0.searchWins << " of " << Q0.searchTried
                      << " search points dominated; models LS " << Q0.modelsLS
                      << " MFN " << Q0.modelsMFN << " none " << Q0.modelsNone
                      << ", speculative fallbacks " << Q0.searchFallbacks
                      << "; block 4 at 1 and 4 threads identical (" << Q1.evaluations
                      << " evals)\n";
        }
    }
    return err;
}

} // anonymous namespace

scalar verifyMADS(int verbosity, bool contracts)
{
    scalar worst = verifyQuadraticModel(verbosity);

    //  HS35 (Beale): objective and constraint as in the SQP self-check;
    //  published optimum f* = 0.11111111 (Schittkowski, "An updated set of
    //  306 test problems for nonlinear programming with validated optimal
    //  solutions", table row 35).  The box [0,3]^3 is MADS's (the SQP's upper
    //  bound is +inf); it does not cut the optimum, since x1 + x2 + 2 x3 <= 3
    //  and x >= 0 imply x_i <= 3.
    {
        MadsProblem p;
        p.name = "HS35";
        p.f = [](const sVector& x) {
            return 9.0 - 8*x[0] - 6*x[1] - 4*x[2]
                 + 2*x[0]*x[0] + 2*x[1]*x[1] + x[2]*x[2]
                 + 2*x[0]*x[1] + 2*x[0]*x[2];
        };
        p.c = { [](const sVector& x){ return x[0] + x[1] + 2*x[2] - 3.0; } };
        p.lo = {0, 0, 0};  p.hi = {3, 3, 3};  p.x0 = {0.5, 0.5, 0.5};
        p.fStar = 0.11111111;  p.tol = 5.0e-3;
        worst = std::max(worst, checkMads(p, verbosity, contracts));
    }

    //  CB3: f = max{ x1^4 + x2^2, (2-x1)^2 + (2-x2)^2, 2 exp(-x1 + x2) },
    //  non-smooth (three pieces meet at the minimum); published optimum
    //  f* = 2 (HANSO comparison table, arXiv:2009.01037 Table 1; the chained
    //  form with n = 2 in arXiv:2404.16273 gives 2(n-1) = 2).
    {
        MadsProblem p;
        p.name = "CB3";
        p.f = [](const sVector& x) {
            return std::max({ std::pow(x[0], 4) + x[1]*x[1],
                              std::pow(2 - x[0], 2) + std::pow(2 - x[1], 2),
                              2.0 * std::exp(-x[0] + x[1]) });
        };
        p.lo = {-5, -5};  p.hi = {5, 5};  p.x0 = {2.0, 2.0};
        p.fStar = 2.0;  p.tol = 2.0e-3;
        worst = std::max(worst, checkMads(p, verbosity, contracts));
    }
    return worst;
}

} // namespace Choupo::solver
