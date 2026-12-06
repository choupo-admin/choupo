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
File
    src/postProcessing/views/Ternary.cpp

Description
    The reader, the field, the residue curves, the singular points and the
    expansion of the postDict `ternary` request; see Ternary.H.  The curve
    and singular-point arithmetic is the port of gui/src/case/residueCurves.ts
    (fieldAt, driving, halfCurve, edgeBrackets, interiorZeros, ringDeltas,
    jacobian), with the engine's own package in place of the page's.
\*---------------------------------------------------------------------------*/

#include "postProcessing/views/Ternary.H"

#include "solver/ParallelFor.H"
#include "solver/StabilityTest.H"
#include "thermo/SaturationCurves.H"
#include "thermo/ThermoPackage.H"
#include "thermo/phase/Phase.H"
#include "unitOperations/distillation/ColumnStageSplit.H"
#include "unitOperations/flash/IsothermalFlash.H"

#include <algorithm>
#include <array>
#include <chrono>
#include <cstdlib>
#include <functional>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <limits>
#include <set>
#include <sstream>
#include <stdexcept>
#include <streambuf>

namespace Choupo {
namespace views {
namespace ternary {

namespace {

const scalar kNaN = std::numeric_limits<scalar>::quiet_NaN();
const scalar kSqrt3 = std::sqrt(3.0);
//  Parallel evaluation of independent slots.  The first kProbe slots run in this thread and
//  are timed; the rest go to worker threads only when their projected serial time exceeds
//  the start-up cost of the pool (kMinWorkMs; CHOUPO_PARALLEL_MIN_MS overrides, 0 forces
//  the pool).  Measured on column23's package (NRTL, ideal vapour): a grid node costs about
//  7 microseconds and a thread start about 50-100, so the 325 nodes of grid 24 (2 ms) and
//  the 1891 of grid 60 (13 ms) stay serial; an equation-of-state or UNIFAC package, 50-500
//  times dearer per node, goes parallel.  The slots write only their own output, so the
//  result is the same bits on either path.
const std::size_t kProbe = 16;
const double kMinWorkMs = 20.0;

double minWorkMs()
{
    if (const char* e = std::getenv("CHOUPO_PARALLEL_MIN_MS"))
    {
        char* end = nullptr;
        const double v = std::strtod(e, &end);
        if (end != e && *end == '\0' && v >= 0.0) return v;
    }
    return kMinWorkMs;
}

//  body(slot) for every slot; returns the thread count used and writes the note.
std::size_t runSlots(std::size_t n, const std::string& who, std::string& note,
                     const std::function<void(std::size_t)>& body)
{
    using clock = std::chrono::steady_clock;
    const std::size_t probe = std::min(kProbe, n);
    const auto t0 = clock::now();
    for (std::size_t i = 0; i < probe; ++i) body(i);
    const double perMs = probe ? std::chrono::duration<double, std::milli>(clock::now() - t0).count() / probe : 0.0;
    const std::size_t rest = n - probe;
    const double projMs = perMs * rest;
    std::size_t threads = 1;
    if (rest > 0 && projMs >= minWorkMs()) threads = solver::workerThreads(0, rest, who);
    std::ostringstream o;
    o << who << ": " << n << " slots, " << std::fixed << std::setprecision(1) << perMs * 1000.0 << " us each, projected "
      << std::setprecision(2) << perMs * n << " ms serial; " << threads << " thread(s)"
      << (threads > 1 ? std::string(" (one output slot per task, same bits on any count; CHOUPO_THREADS caps)")
                      : " (serial: below " + std::to_string(static_cast<int>(minWorkMs())) + " ms of work, or CHOUPO_THREADS=1)");
    note = o.str();
    if (rest > 0)
        solver::parallelFor(rest, threads, [&](std::size_t k) { body(probe + k); });
    return threads;
}

[[noreturn]] void refuse(const std::string& where, const std::string& what)
{
    throw std::runtime_error("system/postDict ternary, " + where + ": " + what);
}

bool isWord(const std::string& s)
{
    if (s.empty()) return false;
    for (char c : s)
        if (!(std::isalnum(static_cast<unsigned char>(c)) || c == '_')) return false;
    return true;
}

using Vec2 = std::array<scalar, 2>;
using Vec3 = std::array<scalar, 3>;

struct Node
{
    bool ok = false;
    scalar T = 0.0;
    Vec3 y{};
    //  C627: how the liquid of this composition boils.  liquids = 2: the overall liquid x
    //  is two liquids xI, xII (I the one of lower mean molar mass) with the lever fraction
    //  beta of II, and T, y are those of the HETEROGENEOUS bubble point.  flagged: the
    //  tangent-plane test found the one-liquid bubble point unstable and the node is still
    //  priced as one liquid (a package with one liquid phase); it is counted and announced,
    //  never silent.  On a two-liquid package a flagged node has NO stable pair (a third
    //  liquid, or a flash that failed): it is NOT a state of the field (ok = false), the
    //  curves stop at it and the map marks it.  untested: the stability test itself threw.
    int liquids = 1;
    Vec3 xI{}, xII{};
    scalar beta = 0.0;
    bool flagged = false;
    bool untested = false;
};

//  The case's package asked at one composition: the bubble temperature and the
//  vapour in equilibrium, y*(x), on the corner order of the request.
//
//  ONE OR TWO LIQUIDS (C627).  A package whose liquid carries an activity model is
//  asked, at the one-liquid bubble point of x, whether that liquid is stable (the
//  Michelsen tangent-plane test, solver/StabilityTest.H, with the binary midpoints as
//  extra starts).  Where it is not, and the package declares two liquid phases, the
//  node is solved as the HETEROGENEOUS bubble point: at a trial T the overall liquid x
//  is split by the package's own liquid-liquid flash (IsothermalFlash::solveCore,
//  phaseSet LL: Gibbs minimisation and equal-activity polish, the one home of that
//  law), the vapour is y_i = K_i(T, P, xI) xI_i (equal activities make it the same
//  vapour from either liquid) and T is moved by a secant until sum y = 1.  The residue
//  curve stays dx/dxi = x - y* on the OVERALL liquid.  A package with one liquid phase
//  cannot be split here: its unstable nodes are counted and announced.
class Evaluator
{
public:
    Evaluator(const ThermoPackage& th, const std::array<std::size_t, 3>& idx, scalar P)
        : th_(th), idx_(idx), P_(P)
    {
        for (int k = 0; k < 3; ++k)
        {
            Vec3 v{}; v[k] = 1.0;
            const Node nd = solve(v, 350.0);
            Tpure_[k] = nd.ok ? nd.T : 350.0;
        }
        const auto liq = th.phasesOfType("liquid");
        tests_ = th.hasActivity() && !liq.empty();
        splits_ = tests_ && liq.size() >= 2 && !th.phasesOfType("vapor").empty();
        if (!liq.empty()) liq0_ = liq[0];
        mw_.assign(th.n(), 0.0);
        if (splits_)
            for (std::size_t i = 0; i < th.n(); ++i) mw_[i] = th.comp(i).MW();
    }

    scalar Tpure(int k) const { return Tpure_[k]; }
    //  true when the package declares two liquid phases: the field may hold two-liquid nodes
    bool splits() const { return splits_; }

    Node eval(const Vec3& x) const
    {
        scalar Tg = 0.0;
        for (int k = 0; k < 3; ++k) Tg += x[k] * Tpure_[k];
        Node nd = solve(x, Tg);
        if (!tests_ || !nd.ok) return nd;
        int present = 0;
        for (int k = 0; k < 3; ++k) if (x[k] > 0.0) ++present;
        if (present < 2) return nd;
        sVector z(th_.n(), 0.0);
        for (int k = 0; k < 3; ++k) z[idx_[k]] = x[k];
        bool suspect = false;
        try
        {
            solver::StabilityStarts st;
            st.binaryMidpoints = true;
            const auto r = solver::michelsenTPD(th_.phase(liq0_), nd.T, P_ / 1.0e5, z, -1.0e-3, 100, 1.0e-6, st);
            //  a MARGINAL verdict is one liquid within the test's resolution (the flash's own
            //  doctrine, C553 a): only a verdict that crosses the threshold is split
            suspect = r.unstable;
        }
        catch (const std::exception&) { nd.untested = true; return nd; }
        if (!suspect) return nd;
        if (!splits_) { nd.flagged = true; return nd; }
        Node het;
        if (heterogeneous(z, nd.T, het)) return het;
        //  unstable as one liquid and no stable pair: not a state this field can hold
        nd.flagged = true;
        nd.ok = false;
        return nd;
    }

private:
    Node solve(const Vec3& xc, scalar Tg) const
    {
        sVector x(th_.n(), 0.0);
        for (int k = 0; k < 3; ++k) x[idx_[k]] = xc[k];
        const BubbleTSolve s = bubbleTSolve(th_, x, P_, Tg, 1.0e-9);
        Node nd;
        if (!s.converged && !(std::abs(s.residual) <= kTxyAcceptResidual)) return nd;
        const auto K = th_.Kvec(s.T, P_, x, x);
        if (trivialSaturationRoot(th_, s.T, P_, x, K)) return nd;
        nd.T = s.T;
        for (int k = 0; k < 3; ++k) nd.y[k] = K[idx_[k]] * xc[k];
        nd.ok = true;
        return nd;
    }

    //  The liquid x at one trial temperature: split (or not) and the vapour it gives.
    struct Trial
    {
        bool ok = false, split = false;
        sVector xA, xB, y;
        scalar beta = 0.0, sumY = 0.0;
    };

    Trial atT(const sVector& z, scalar T, sVector& warmK) const
    {
        Trial t;
        sVector xl = z;
        try
        {
            FlashInput fin;
            fin.F = 1.0; fin.T = T; fin.P = P_; fin.z = z;
            FlashOptions fo;
            fo.phaseSet = PhaseSet::LL;
            fo.verbosity = 0;
            fo.llWarmK = warmK;
            const FlashSolution sol = IsothermalFlash::solveCore(fin, th_, fo);
            if (sol.converged && sol.liquidLiquid && sol.V_over_F > 0.0 && sol.V_over_F < 1.0)
            {
                t.split = true;
                t.xA = sol.x; t.xB = sol.y; t.beta = sol.V_over_F;
                xl = sol.x;
                //  the next trial starts from this split (accepted by the flash only when it
                //  converges and both liquids pass its own stability test)
                bool pos = true;
                for (std::size_t i = 0; i < z.size(); ++i)
                    if (z[i] > 0.0 && !(sol.x[i] > 0.0 && sol.y[i] > 0.0)) pos = false;
                if (pos)
                {
                    warmK.assign(z.size(), 1.0);
                    for (std::size_t i = 0; i < z.size(); ++i)
                        if (z[i] > 0.0) warmK[i] = sol.y[i] / sol.x[i];
                }
            }
        }
        catch (const std::exception&) { t.split = false; xl = z; }
        try
        {
            //  the vapour of liquid xl at (T, P); its own composition feeds the fugacity
            //  model (an ideal-gas vapour is unchanged by the passes)
            sVector y = xl;
            for (int pass = 0; pass < 4; ++pass)
            {
                const auto K = th_.Kvec(T, P_, xl, y);
                scalar s = 0.0;
                t.y.assign(z.size(), 0.0);
                for (std::size_t i = 0; i < z.size(); ++i) { t.y[i] = K[i] * xl[i]; s += t.y[i]; }
                if (!(s > 0.0) || !std::isfinite(s)) return t;
                t.sumY = s;
                for (std::size_t i = 0; i < z.size(); ++i) y[i] = t.y[i] / s;
            }
        }
        catch (const std::exception&) { return t; }
        t.ok = true;
        return t;
    }

    bool heterogeneous(const sVector& z, scalar T0, Node& out) const
    {
        sVector warm;
        Trial a = atT(z, T0, warm);
        if (!a.ok || !a.split) return false;
        scalar Ta = T0, fa = a.sumY - 1.0;
        //  first step from d ln P / dT of a boiling liquid (about 3.5 %/K), then a secant
        scalar Tb = T0 - std::max(-10.0, std::min(10.0, fa / 0.035));
        if (std::abs(Tb - Ta) < 1.0e-6) Tb = Ta - 1.0e-3;
        Trial b = a;
        bool conv = std::abs(fa) < 1.0e-11;
        for (int it = 0; it < 40 && !conv; ++it)
        {
            b = atT(z, Tb, warm);
            if (!b.ok) return false;
            const scalar fb = b.sumY - 1.0;
            if (std::abs(fb) < 1.0e-11) { a = b; Ta = Tb; conv = true; break; }
            if (fb == fa) return false;
            scalar Tn = Tb - fb * (Tb - Ta) / (fb - fa);
            Tn = std::max(Tb - 15.0, std::min(Tb + 15.0, Tn));
            Ta = Tb; fa = fb; a = b;
            if (std::abs(Tn - Tb) < 1.0e-10) { conv = true; break; }
            Tb = Tn;
        }
        if (!conv || !a.split) return false;
        const auto lab = columnStageSplit::label(a.xA, a.xB, a.beta, mw_);
        out = Node();
        out.ok = true;
        out.T = Ta;
        out.liquids = 2;
        out.beta = lab.beta;
        for (int k = 0; k < 3; ++k)
        {
            out.y[k] = a.y[idx_[k]] / a.sumY;
            out.xI[k] = lab.xI[idx_[k]];
            out.xII[k] = lab.xII[idx_[k]];
        }
        return true;
    }

    const ThermoPackage& th_;
    std::array<std::size_t, 3> idx_;
    scalar P_;
    Vec3 Tpure_{};
    bool tests_ = false, splits_ = false;
    std::size_t liq0_ = 0;
    sVector mw_;
};

//  ---- the grid field and its interpolation (residueCurves.ts: fieldAt) -------

struct Field
{
    int n = 0;
    std::vector<Node> nodes;   // (i, j), i + j <= n, row-major in i
    const Node* node(int i, int j) const
    {
        if (i < 0 || j < 0 || i + j > n) return nullptr;
        const Node& nd = nodes[static_cast<std::size_t>(i) * (n + 1) + j];
        return nd.ok ? &nd : nullptr;
    }
};

Vec2 clampSimplex(Vec2 p)
{
    scalar a = std::max(0.0, p[0]), b = std::max(0.0, p[1]);
    const scalar s = a + b;
    if (s > 1.0) { a /= s; b /= s; }
    return { a, b };
}

Vec3 full(const Vec2& p) { return { p[0], p[1], 1.0 - p[0] - p[1] }; }

bool fieldAt(const Field& f, scalar x1, scalar x2, Node& out)
{
    const Vec2 c = clampSimplex({ x1, x2 });
    const int n = f.n;
    const scalar a = c[0] * n, b = c[1] * n;
    const int i = std::min(std::max(static_cast<int>(std::floor(a)), 0), n - 1);
    const int j = std::min(std::max(static_cast<int>(std::floor(b)), 0), n - 1 - i);
    const scalar fa = a - i, fb = b - j;
    std::array<const Node*, 3> k;
    Vec3 w;
    if (fa + fb <= 1.0 || i + j == n - 1)
    {
        k = { f.node(i, j), f.node(i + 1, j), f.node(i, j + 1) };
        w = { std::max(0.0, 1.0 - fa - fb), fa, fb };
    }
    else
    {
        k = { f.node(i + 1, j + 1), f.node(i, j + 1), f.node(i + 1, j) };
        w = { fa + fb - 1.0, 1.0 - fa, 1.0 - fb };
    }
    if (!k[0] || !k[1] || !k[2]) return false;
    out = Node();
    for (int m = 0; m < 3; ++m)
    {
        out.T += w[m] * k[m]->T;
        for (int q = 0; q < 3; ++q) out.y[q] += w[m] * k[m]->y[q];
    }
    out.ok = true;
    return true;
}

bool driving(const Field& f, const Vec2& p, Vec2& g)
{
    Node nd;
    if (!fieldAt(f, p[0], p[1], nd)) return false;
    g = { p[0] - nd.y[0], p[1] - nd.y[1] };
    return true;
}

//  ---- singular points ----------------------------------------------------------

enum SType { Undetermined = 0, UnstableNode = 1, StableNode = 2, Saddle = 3 };

const char* typeName(int t)
{
    switch (t)
    {
        case UnstableNode: return "unstable node";
        case StableNode:   return "stable node";
        case Saddle:       return "saddle";
        default:           return "undetermined";
    }
}

struct Singular
{
    int kind = 0;           // 0 pure, 1 binary azeotrope, 2 ternary azeotrope
    Vec3 x{};
    scalar T = 0.0;
    int type = Undetermined;    // from the temperatures on a ring
    int jtype = Undetermined;   // from the eigenvalues of d(x - y*)/dx
    int a = -1, b = -1;         // edge of a binary azeotrope
    Node at;                    // the package's answer at the point (C627: one or two liquids)
};

int typeFromRing(const Field& f, const Vec2& x, scalar Tx, scalar r)
{
    int nPos = 0, nNeg = 0, nAll = 0;
    for (int k = 0; k < 24; ++k)
    {
        const scalar th = 2.0 * M_PI * k / 24.0;
        const scalar dx = r * std::cos(th), dy = r * std::sin(th);
        const scalar d2 = (2.0 / kSqrt3) * dy;
        const scalar d1 = -dx - 0.5 * d2;
        const Vec2 q = { x[0] + d1, x[1] + d2 };
        if (q[0] < -1e-12 || q[1] < -1e-12 || q[0] + q[1] > 1.0 + 1e-12) continue;
        Node nd;
        if (!fieldAt(f, q[0], q[1], nd)) continue;
        const scalar d = nd.T - Tx;
        ++nAll;
        if (d > 0) ++nPos;
        if (d < 0) ++nNeg;
    }
    if (nAll > 0 && nPos == nAll) return UnstableNode;
    if (nAll > 0 && nNeg == nAll) return StableNode;
    return Saddle;
}

bool jacobian(const Field& f, const Vec2& x, scalar J[2][2])
{
    const scalar h = 0.5 / f.n;
    Vec2 g0;
    if (!driving(f, x, g0)) return false;
    static const Vec2 dirs[6] = { { 1, 0 }, { 0, 1 }, { -1, 0 }, { 0, -1 }, { -1, 1 }, { 1, -1 } };
    struct Step { Vec2 d, g; };
    std::vector<Step> steps;
    for (const auto& d : dirs)
    {
        const Vec2 q = { x[0] + h * d[0], x[1] + h * d[1] };
        if (q[0] < -1e-12 || q[1] < -1e-12 || q[0] + q[1] > 1.0 + 1e-12) continue;
        Vec2 g;
        if (!driving(f, q, g)) continue;
        if (steps.size() == 1)
        {
            const Vec2& d0 = steps[0].d;
            if (std::abs(d0[0] * d[1] - d0[1] * d[0]) < 1e-12) continue;
        }
        steps.push_back({ d, { (g[0] - g0[0]) / h, (g[1] - g0[1]) / h } });
        if (steps.size() == 2) break;
    }
    if (steps.size() < 2) return false;
    const Step& s1 = steps[0];
    const Step& s2 = steps[1];
    const scalar det = s1.d[0] * s2.d[1] - s2.d[0] * s1.d[1];
    const scalar inv[2][2] = { { s2.d[1] / det, -s2.d[0] / det }, { -s1.d[1] / det, s1.d[0] / det } };
    const scalar G[2][2] = { { s1.g[0], s2.g[0] }, { s1.g[1], s2.g[1] } };
    for (int r = 0; r < 2; ++r)
        for (int c = 0; c < 2; ++c)
            J[r][c] = G[r][0] * inv[0][c] + G[r][1] * inv[1][c];
    return true;
}

int typeFromJacobian(const Field& f, const Vec2& p)
{
    scalar J[2][2];
    if (!jacobian(f, p, J)) return Undetermined;
    const scalar tr = J[0][0] + J[1][1], det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
    if (det < 0) return Saddle;
    if (det > 0 && tr > 0) return UnstableNode;
    if (det > 0 && tr < 0) return StableNode;
    return Undetermined;
}

void classify(const Field& f, const Vec2& p, scalar T, Singular& s)
{
    s.type = typeFromRing(f, p, T, 1.5 / f.n);
    s.jtype = typeFromJacobian(f, p);
}

Vec3 edgePoint(int a, int b, scalar s)
{
    Vec3 x{};
    x[a] = s;
    x[b] = 1.0 - s;
    return x;
}

std::vector<Singular> singularPoints(const Field& f, const Evaluator& ev)
{
    std::vector<Singular> out;
    const int n = f.n;
    for (int v = 0; v < 3; ++v)
    {
        Singular s;
        s.kind = 0;
        s.x[v] = 1.0;
        s.T = ev.Tpure(v);
        classify(f, { s.x[0], s.x[1] }, s.T, s);
        out.push_back(s);
    }
    //  binary azeotropes: a sign change of y_a - x_a at the interior nodes of an edge,
    //  then bisected on the package itself
    static const int edges[3][2] = { { 0, 1 }, { 0, 2 }, { 1, 2 } };
    for (const auto& e : edges)
    {
        const int a = e[0], b = e[1];
        bool havePrev = false;
        scalar sPrev = 0.0, gPrev = 0.0;
        for (int k = 1; k < n; ++k)
        {
            const scalar s = static_cast<scalar>(k) / n;
            const Vec3 x = edgePoint(a, b, s);
            Node nd;
            if (!fieldAt(f, x[0], x[1], nd)) { havePrev = false; continue; }
            const scalar g = nd.y[a] - x[a];
            if (havePrev && gPrev * g < 0)
            {
                scalar lo = sPrev, hi = s;
                Node nlo = ev.eval(edgePoint(a, b, lo)), nhi = ev.eval(edgePoint(a, b, hi));
                scalar glo = nlo.y[a] - lo, ghi = nhi.y[a] - hi;
                Node nm;
                scalar mid = 0.5 * (lo + hi);
                if (nlo.ok && nhi.ok && glo * ghi < 0)
                {
                    for (int it = 0; it < 60; ++it)
                    {
                        mid = 0.5 * (lo + hi);
                        nm = ev.eval(edgePoint(a, b, mid));
                        if (!nm.ok) break;
                        const scalar gm = nm.y[a] - mid;
                        if (gm * glo < 0) { hi = mid; ghi = gm; }
                        else { lo = mid; glo = gm; }
                    }
                }
                else
                    nm = ev.eval(edgePoint(a, b, mid));
                Singular sp;
                sp.kind = 1;
                sp.a = a;
                sp.b = b;
                sp.x = edgePoint(a, b, mid);
                sp.T = nm.ok ? nm.T : nd.T;
                classify(f, { sp.x[0], sp.x[1] }, sp.T, sp);
                out.push_back(sp);
            }
            havePrev = true;
            sPrev = s;
            gPrev = g;
        }
    }
    //  interior zeros of the linear interpolant of x - y*, then Newton on the package
    struct Cn { Vec2 p, g; bool ok; };
    auto at = [&](int i, int j) -> Cn
    {
        const Node* nd = f.node(i, j);
        if (!nd) return { { 0, 0 }, { 0, 0 }, false };
        return { { static_cast<scalar>(i) / n, static_cast<scalar>(j) / n },
                 { static_cast<scalar>(i) / n - nd->y[0], static_cast<scalar>(j) / n - nd->y[1] }, true };
    };
    std::vector<Vec3> zeros;
    auto tryCell = [&](const Cn& A, const Cn& B, const Cn& C)
    {
        if (!A.ok || !B.ok || !C.ok) return;
        const scalar m11 = A.g[0] - C.g[0], m12 = B.g[0] - C.g[0];
        const scalar m21 = A.g[1] - C.g[1], m22 = B.g[1] - C.g[1];
        const scalar det = m11 * m22 - m12 * m21;
        if (std::abs(det) < 1e-18) return;
        const scalar r1 = -C.g[0], r2 = -C.g[1];
        const scalar wA = (r1 * m22 - m12 * r2) / det, wB = (m11 * r2 - r1 * m21) / det;
        const scalar wC = 1.0 - wA - wB;
        const scalar tol = -0.05;
        if (wA < tol || wB < tol || wC < tol) return;
        const Vec2 p = { wA * A.p[0] + wB * B.p[0] + wC * C.p[0], wA * A.p[1] + wB * B.p[1] + wC * C.p[1] };
        const Vec3 x = full(p);
        for (scalar v : x) if (v < 0.25 / n) return;
        Vec2 g;
        if (!driving(f, p, g) || std::hypot(g[0], g[1]) > 0.05 / n) return;
        for (const auto& o : zeros)
            if (std::hypot(o[0] - x[0], o[1] - x[1]) < 1.5 / n) return;
        zeros.push_back(x);
    };
    for (int i = 0; i < n; ++i)
        for (int j = 0; j < n - i; ++j)
        {
            tryCell(at(i, j), at(i + 1, j), at(i, j + 1));
            if (i + j + 2 <= n) tryCell(at(i + 1, j + 1), at(i, j + 1), at(i + 1, j));
        }
    for (Vec3 x : zeros)
    {
        //  Newton on the package: g(x1, x2) = (x1 - y1*, x2 - y2*), finite-difference Jacobian
        Vec2 p = { x[0], x[1] };
        auto g = [&](const Vec2& q, Vec2& out) -> bool
        {
            const Node nd = ev.eval(full(q));
            if (!nd.ok) return false;
            out = { q[0] - nd.y[0], q[1] - nd.y[1] };
            return true;
        };
        bool conv = false;
        for (int it = 0; it < 12; ++it)
        {
            Vec2 g0, g1, g2;
            const scalar h = 1e-6;
            if (!g(p, g0) || !g({ p[0] + h, p[1] }, g1) || !g({ p[0], p[1] + h }, g2)) break;
            const scalar a11 = (g1[0] - g0[0]) / h, a21 = (g1[1] - g0[1]) / h;
            const scalar a12 = (g2[0] - g0[0]) / h, a22 = (g2[1] - g0[1]) / h;
            const scalar det = a11 * a22 - a12 * a21;
            if (std::abs(det) < 1e-14) break;
            const scalar d1 = (-g0[0] * a22 + g0[1] * a12) / det;
            const scalar d2 = (-g0[1] * a11 + g0[0] * a21) / det;
            p = { p[0] + d1, p[1] + d2 };
            if (p[0] < 0 || p[1] < 0 || p[0] + p[1] > 1) break;
            if (std::hypot(d1, d2) < 1e-12) { conv = true; break; }
        }
        if (conv) x = full(p);
        const Node nd = ev.eval(x);
        Singular sp;
        sp.kind = 2;
        sp.x = x;
        sp.T = nd.ok ? nd.T : 0.0;
        classify(f, { x[0], x[1] }, sp.T, sp);
        out.push_back(sp);
    }
    return out;
}

//  ---- residue curves (residueCurves.ts: halfCurve, residueCurve, seedGrid) ------

struct HalfCurve { std::vector<Vec2> pts; int hit = -1; std::string why; };

HalfCurve halfCurve(const Field& f, const Vec2& start, int dir, const std::vector<Singular>& sps)
{
    const scalar step = 0.25 / f.n;
    const int maxSteps = 4 * f.n * 20;
    const scalar capture = 0.6 / f.n;
    auto rhs = [&](const Vec2& p, Vec2& d) -> bool
    {
        Vec2 g;
        if (!driving(f, p, g)) return false;
        const scalar m = std::hypot(g[0], g[1]);
        if (m < 1e-12) d = { 0.0, 0.0 };
        else d = { dir * g[0] / m, dir * g[1] / m };
        return true;
    };
    HalfCurve hc;
    hc.pts.push_back(start);
    Vec2 p = start;
    auto hitOf = [&](const Vec2& q) -> int
    {
        for (std::size_t k = 0; k < sps.size(); ++k)
        {
            if (sps[k].type == Saddle) continue;     // a curve ends only at a node
            if (std::hypot(q[0] - sps[k].x[0], q[1] - sps[k].x[1]) < capture) return static_cast<int>(k);
        }
        return -1;
    };
    const scalar h = step;
    for (int it = 0; it < maxSteps; ++it)
    {
        Vec2 k1, k2, k3, k4;
        const char* gone = "a grid cell the field does not hold";
        if (!rhs(p, k1)) { hc.why = gone; return hc; }
        if (!rhs(clampSimplex({ p[0] + h / 2 * k1[0], p[1] + h / 2 * k1[1] }), k2)) { hc.why = gone; return hc; }
        if (!rhs(clampSimplex({ p[0] + h / 2 * k2[0], p[1] + h / 2 * k2[1] }), k3)) { hc.why = gone; return hc; }
        if (!rhs(clampSimplex({ p[0] + h * k3[0], p[1] + h * k3[1] }), k4)) { hc.why = gone; return hc; }
        const Vec2 q = clampSimplex({ p[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
                                      p[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) });
        hc.pts.push_back(q);
        const int hit = hitOf(q);
        if (hit >= 0)
        {
            hc.pts.push_back({ sps[hit].x[0], sps[hit].x[1] });
            hc.hit = hit;
            hc.why = "reached a singular point";
            return hc;
        }
        if (std::hypot(q[0] - p[0], q[1] - p[1]) < 1e-9) { hc.why = "stalled"; return hc; }
        p = q;
    }
    hc.why = "step limit";
    return hc;
}

//  equilateral picture: corner 1 on top, 2 left, 3 right
Vec2 planar(const Vec3& x) { return { x[2] + 0.5 * x[0], 0.5 * kSqrt3 * x[0] }; }

std::string num(scalar v, int prec = 6)
{
    std::ostringstream o;
    o << std::setprecision(prec) << v;
    return o.str();
}

PublishedTable makeTable(const std::string& name, const std::string& description,
                         const std::vector<std::string>& cols)
{
    PublishedTable t;
    t.name = name;
    t.description = description;
    for (const auto& c : cols)
        t.columns.push_back({ c, (c == "T" || c == "T_K") ? "K" : "-" });
    return t;
}

}   // namespace

std::vector<Request> parse(const DictPtr& postDict)
{
    std::vector<Request> out;
    const auto list = postDict->lookupDictList("ternary");
    static const std::set<std::string> known = { "name", "components", "pressure", "units",
                                                  "residueCurves", "grid", "seeds" };
    for (std::size_t k = 0; k < list.size(); ++k)
    {
        const auto& d = list[k];
        const std::string at = "ternary[" + std::to_string(k) + "]";
        for (const auto& key : d->keys())
        {
            if (key == "boundaries")
                refuse(at, "`boundaries` is not built yet (slice S2 of C542: the separatrices); the request draws"
                           " residue curves, singular points, column paths and lever lines");
            if (key == "decanter")
                refuse(at, "`decanter` is not built yet (slice S4 of C542: it waits for the decanter unit)");
            if (!known.count(key))
                refuse(at, "unknown key `" + key + "` -- the request reads name, components, pressure, units,"
                           " residueCurves, grid, seeds (the model is never written: it is the one the case"
                           " prices with)");
        }
        for (const char* req : { "name", "components" })
            if (!d->found(req)) refuse(at, std::string("declare `") + req + "`");
        Request q;
        q.name = d->lookupWord("name");
        if (!isWord(q.name)) refuse(at, "a name is a word (letters, digits, _)");
        for (const auto& o : out)
            if (o.name == q.name) refuse(at, "name '" + q.name + "' declared twice");
        q.comps = d->lookupWordList("components");
        if (q.comps.size() != 3)
            refuse(at, "`components` names exactly three components (got " + std::to_string(q.comps.size())
                       + "); a binary pair is a `profile` view or a `calibration txy`, and four or more need a"
                         " projection rule that v1 does not have");
        if (q.comps[0] == q.comps[1] || q.comps[0] == q.comps[2] || q.comps[1] == q.comps[2])
            refuse(at, "`components` names three DIFFERENT components");
        if (d->found("pressure")) q.P = d->lookupScalar("pressure");
        if (d->found("pressure") && !(q.P > 0.0)) refuse(at, "`pressure` is a positive pressure");
        if (d->found("units")) q.units = d->lookupWordList("units");
        if (d->found("residueCurves"))
        {
            const std::string v = d->lookupWord("residueCurves");
            if (v != "on" && v != "off") refuse(at, "residueCurves is on or off (got '" + v + "')");
            q.curves = (v == "on");
        }
        if (d->found("grid")) q.grid = static_cast<int>(std::lround(d->lookupScalar("grid")));
        if (d->found("seeds")) q.seeds = static_cast<int>(std::lround(d->lookupScalar("seeds")));
        if (q.grid < 6 || q.grid > 60) refuse(at, "`grid` is between 6 and 60 nodes per edge");
        if (q.seeds < 3 || q.seeds > 30) refuse(at, "`seeds` is between 3 and 30");
        for (const auto& u : q.units)
            if (!isWord(u)) refuse(at, "unit name '" + u + "' is not a word");
        out.push_back(std::move(q));
    }
    return out;
}

std::vector<DictPtr> expandedViews(const std::vector<Request>& reqs, const std::vector<Publication>* pubs)
{
    std::vector<DictPtr> out;
    auto add = [&](const std::string& txt)
    {
        out.push_back(Dictionary::fromString("v ( " + txt + " );", "<ternary>")->lookupDictList("v").at(0));
    };
    for (const auto& q : reqs)
    {
        const std::string op = "ternary:" + q.name;
        //  C627: the two-liquid series exist only when the run published them
        bool het = false, noPair = false;
        if (pubs)
            for (const auto& p : *pubs)
                if (p.name == op)
                    for (const auto& t : p.tables)
                    {
                        if (t.name == "binodal") het = true;
                        if (t.name == "nopair") noPair = true;
                    }
        auto ser = [&](const std::string& nm, const std::string& label, const std::string& tbl,
                       const std::string& x, const std::string& y, const std::string& style)
        {
            return "{ name " + nm + "; label \"" + label + "\"; op " + op + "; table " + tbl
                 + "; x " + x + "; y " + y + "; style " + style + "; }";
        };
        std::string series = ser("outline", "triangle", "outline", "X", "Y", "lines");
        if (q.curves) series += ser("curves", "residue curves", "curves", "X", "Y", "lines");
        if (het)
        {
            series += ser("binodal", "boiling two-liquid envelope", "binodal", "X", "Y", "markers");
            series += ser("tielines", "tie lines", "tielines", "X", "Y", "lines");
        }
        if (noPair) series += ser("nopair", "no stable pair (left out of the field)", "nopair", "X", "Y", "markers");
        series += ser("singular", "singular points", "singular", "X", "Y", "markers");
        for (const auto& u : q.units)
        {
            series += ser("path_" + u, u + ", liquid", "path_" + u, "X", "Y", "lines");
            series += ser("lever_" + u, u + ", lever line D-F-B", "lever_" + u, "X", "Y", "lines");
        }
        const std::string corners = q.comps[0] + " (top), " + q.comps[1] + " (left), " + q.comps[2] + " (right)";
        add("{ name map; type series; op " + op + "; title \"Ternary map " + q.name + "\";"
            " xAxis { label \"equilateral X (corners: " + corners + ")\"; unit \"-\"; scale linear; }"
            " yAxis { label \"equilateral Y\"; unit \"-\"; scale linear; }"
            " note \"Residue curves dx/dxi = x - y* of the case's own package at one pressure; the"
            " paths are the columns' own one-liquid stage profiles; the lever line passes through the"
            " column's feed between its distillate and bottoms."
            + std::string(het ? " Inside the boiling two-liquid envelope x is the OVERALL liquid: it boils as"
                                " two liquids (the tie lines) under one vapour y*." : "")
            + "\"; series ( " + series + " ); }");
        if (q.curves)
            add("{ name curves; type table; op " + op + "; title \"residue curves\"; table curves;"
                " x row; y ( curve xa xb xc T X Y ); }");
        add("{ name grid; type table; op " + op + "; title \"the field\"; table grid;"
            " x node; y ( i j xa xb xc T ya yb yc ); }");
        add("{ name singular; type table; op " + op + "; title \"singular points\"; table singular;"
            " x id; y ( kind xa xb xc T type jacobianType X Y" + std::string(het ? " liquids" : "") + " ); }");
        if (het)
        {
            add("{ name liquids; type table; op " + op + "; title \"one or two liquids at each node\"; table liquids;"
                " x node; y ( i j liquids beta xIa xIb xIc xIIa xIIb xIIc ); }");
            add("{ name binodal; type table; op " + op + "; title \"boiling two-liquid envelope\"; table binodal;"
                " x row; y ( branch xa xb xc T X Y ); }");
            add("{ name tielines; type table; op " + op + "; title \"tie lines\"; table tielines;"
                " x row; y ( line xa xb xc T X Y ); }");
        }
        if (noPair)
            add("{ name nopair; type table; op " + op + "; title \"nodes with no stable pair of liquids\"; table nopair;"
                " x row; y ( xa xb xc X Y ); }");
        for (const auto& u : q.units)
        {
            add("{ name path_" + u + "; type table; op " + op + "; title \"" + u + ": stage path\"; table path_" + u
                + "; x stage; y ( xa xb xc ya yb yc X Y ); }");
            add("{ name lever_" + u + "; type table; op " + op + "; title \"" + u + ": lever line\"; table lever_" + u
                + "; x point; y ( xa xb xc X Y ); }");
        }
        //  a map with no column has no lever line to close (C627: it was refused for its empty table)
        if (!q.units.empty())
            add("{ name closure; type table; op " + op + "; title \"lever-rule closure\"; table closure;"
                " x unit; y ( flow_residual lever_residual ); }");
    }
    return out;
}

void publish(const std::vector<Request>& reqs, const SimulationResult& result,
             std::vector<Publication>& pubs, int /*verbosity*/, Reader* reader)
{
    if (reqs.empty()) return;
    if (!result.thermoForPost)
        throw std::runtime_error("system/postDict ternary: this run offers no thermophysical package");
    const auto thermoPtr = result.thermoForPost();
    const ThermoPackage& th = *thermoPtr;
    std::cout << "\n=== Ternary diagram (postDict `ternary`) ===\n";
    for (const auto& q : reqs)
    {
        const std::string at = "'" + q.name + "'";
        if (th.n() == 2)
            refuse(at, "ternary needs three components; use a `profile` view or `calibration txy`");
        if (th.n() > 3)
            refuse(at, "the case has " + std::to_string(th.n()) + " components and v1 has no projection rule: a"
                       " ternary is drawn for a three-component package only");
        std::array<std::size_t, 3> idx{};
        for (int k = 0; k < 3; ++k)
        {
            idx[k] = th.n();
            for (std::size_t i = 0; i < th.n(); ++i)
                if (th.comp(i).name() == q.comps[k]) idx[k] = i;
            if (idx[k] == th.n())
                refuse(at, "component '" + q.comps[k] + "' is not in the case's components");
        }
        //  the columns
        std::vector<const FlatUnit*> cols;
        for (const auto& u : q.units)
        {
            const FlatUnit* fu = nullptr;
            std::string have;
            for (const auto& t : result.topology)
            {
                if (t.name == u) fu = &t;
                if (t.type == "distillationColumn") have += " " + t.name;
            }
            if (!fu) refuse(at, "unit '" + u + "' is not a unit of this run (columns:" + have + ")");
            if (fu->type != "distillationColumn")
                refuse(at, "unit '" + u + "' is a " + fu->type + ", not a distillationColumn (columns:" + have + ")");
            cols.push_back(fu);
        }
        //  the pressure
        scalar P = q.P;
        if (P < 0.0)
        {
            if (cols.empty())
                refuse(at, "declare `pressure` (no column is named to read it from)");
            //  the column's operating pressure is the one its distillate leaves at
            const FlatUnit& c0 = *cols.front();
            if (c0.outs.empty() || !result.streams.count(c0.outs[0]))
                refuse(at, "declare `pressure`: unit '" + c0.name + "' has no outlet stream to read it from");
            P = result.streams.at(c0.outs[0]).P;
        }
        Evaluator ev(th, idx, P);

        //  the field
        Field f;
        f.n = q.grid;
        f.nodes.assign(static_cast<std::size_t>(f.n + 1) * (f.n + 1), Node());
        //  The grid nodes are INDEPENDENT bubble-T solves (the package is const and its
        //  caches are guarded, core/CacheGuard.H): each writes only its own slot, so the
        //  field is the same bits on any thread count.  Below kParallelMinNodes the
        //  thread start-up costs more than the solves (Theory Guide, sec:ternary-case-view).
        std::vector<std::pair<int, int>> cells;
        for (int i = 0; i <= f.n; ++i)
            for (int j = 0; j <= f.n - i; ++j) cells.emplace_back(i, j);
        std::string gridNote;
        const auto nodeBody = [&](std::size_t c)
        {
            const int i = cells[c].first, j = cells[c].second;
            const Vec3 x = { static_cast<scalar>(i) / f.n, static_cast<scalar>(j) / f.n,
                             static_cast<scalar>(f.n - i - j) / f.n };
            f.nodes[static_cast<std::size_t>(i) * (f.n + 1) + j] = ev.eval(x);
        };
        //  The liquid-liquid flash writes its own NOTE lines on the error stream, once per
        //  call: under a map that is one line per node with no owner.  They are held here
        //  and reported as ONE attributed line after the singular points.
        std::ostringstream flashNotes;
        std::streambuf* const cerrWas = ev.splits() ? std::cerr.rdbuf(flashNotes.rdbuf()) : nullptr;
        struct CerrBack
        {
            std::streambuf* was;
            ~CerrBack() { if (was) std::cerr.rdbuf(was); }
        } cerrBack{ cerrWas };
        if (ev.splits())
        {
            //  C627: a two-liquid package calls the liquid-liquid flash per node; that solver
            //  is not declared re-entrant, so these nodes are walked on one thread
            for (std::size_t c = 0; c < cells.size(); ++c) nodeBody(c);
            gridNote = "ternary grid: " + std::to_string(cells.size())
                     + " slots; 1 thread(s) (serial: the package carries two liquids, each node may call the liquid-liquid flash)";
        }
        else
            runSlots(cells.size(), "ternary grid", gridNote, nodeBody);
        int nMissing = 0, nUntested = 0;
        for (const auto& c : cells)
        {
            const Node& nd = f.nodes[static_cast<std::size_t>(c.first) * (f.n + 1) + c.second];
            if (!nd.ok && !nd.flagged) ++nMissing;
            if (nd.untested) ++nUntested;
        }
        auto sps = singularPoints(f, ev);
        int nTwo = 0, nFlagged = 0;
        for (const auto& c : cells)
        {
            const Node& nd = f.nodes[static_cast<std::size_t>(c.first) * (f.n + 1) + c.second];
            if (nd.ok && nd.liquids == 2) ++nTwo;
            if (nd.flagged) ++nFlagged;
        }
        if (ev.splits())
            for (auto& s : sps)
            {
                if (s.kind == 0) continue;
                s.at = ev.eval(s.x);
                //  inside a two-liquid region the boiling temperature is FLAT along the tie line
                //  (one vapour for every overall liquid on it), so the ring of temperatures cannot
                //  type the point: the eigenvalues of d(x - y*)/dx do
                if (s.at.ok && s.at.liquids == 2 && s.jtype != Undetermined) s.type = s.jtype;
            }
        if (cerrWas)
        {
            std::cerr.rdbuf(cerrWas);
            cerrBack.was = nullptr;
            std::istringstream held(flashNotes.str());
            std::string line, first;
            int nLines = 0;
            while (std::getline(held, line))
                if (!line.empty()) { if (!nLines) first = line; ++nLines; }
            if (nLines)
                std::cerr << "    [ternary " << q.name << "] the liquid-liquid flash wrote " << nLines
                          << " line(s) while the map solved its nodes and singular points; the first: " << first << "\n";
        }
        PublishedTable gridT = makeTable("grid", "the field the curves integrate: bubble temperature and equilibrium vapour at each node (i, j) of the triangular grid, x = (i, j, n-i-j)/n",
                                         { "node", "i", "j", "xa", "xb", "xc", "T", "ya", "yb", "yc" });
        for (int i = 0; i <= f.n; ++i)
            for (int j = 0; j <= f.n - i; ++j)
            {
                const Node& nd = f.nodes[static_cast<std::size_t>(i) * (f.n + 1) + j];
                gridT.rows.push_back({ static_cast<scalar>(gridT.rows.size() + 1), static_cast<scalar>(i), static_cast<scalar>(j),
                                       static_cast<scalar>(i) / f.n, static_cast<scalar>(j) / f.n,
                                       static_cast<scalar>(f.n - i - j) / f.n,
                                       nd.ok ? nd.T : kNaN, nd.ok ? nd.y[0] : kNaN, nd.ok ? nd.y[1] : kNaN,
                                       nd.ok ? nd.y[2] : kNaN });
            }

        Publication pub;
        pub.name = "ternary:" + q.name;
        pub.type = "ternary";
        PublishedTable outline = makeTable("outline", "the triangle's corners in the equilateral picture", { "X", "Y" });
        for (const Vec3 c : { Vec3{ 0, 1, 0 }, Vec3{ 0, 0, 1 }, Vec3{ 1, 0, 0 }, Vec3{ 0, 1, 0 } })
        {
            const Vec2 pl = planar(c);
            outline.rows.push_back({ pl[0], pl[1] });
        }
        pub.tables.push_back(std::move(outline));
        pub.tables.push_back(std::move(gridT));

        std::cout << "  " << q.name << "  (components " << q.comps[0] << " / " << q.comps[1] << " / "
                  << q.comps[2] << ", P " << num(P / 1.0e5, 6) << " bar, grid " << q.grid << ", package: the case's own)\n";
        //  on stderr: the log's numbers are thread-independent, the timing is not
        std::cerr << "    [threads] " << gridNote << "\n";
        if (nMissing)
            std::cout << "    NOTE  " << nMissing << " grid node(s) the package could not solve are left out of the field\n";
        if (nUntested)
            std::cout << "    WARNING  " << nUntested << " grid node(s) could NOT be tested for a second liquid (the tangent-plane"
                         " test threw); they are priced as one liquid, unverified\n";
        if (ev.splits())
            std::cout << "    two liquids: " << nTwo << " of " << cells.size() << " grid nodes boil as TWO liquids under one"
                         " vapour (tangent-plane test at the one-liquid bubble point, then the package's own liquid-liquid"
                         " flash); there x is the overall liquid and y* the vapour of the heterogeneous bubble point\n";
        if (nFlagged && ev.splits())
            std::cout << "    WARNING  " << nFlagged << " of " << cells.size() << " grid nodes are UNSTABLE as one liquid (tangent-plane"
                         " test) and the liquid-liquid flash returned no stable PAIR of liquids there: a THIRD liquid of the"
                         " package's activity model is the likely cause (the engine solves at most two), or a flash that"
                         " failed.  They are LEFT OUT of the field: a residue curve stops where it meets one, and the map"
                         " marks them (series `no stable pair`; table `liquids`, column liquids = 0)\n";
        if (nFlagged && !ev.splits())
            std::cout << "    WARNING  " << nFlagged << " of " << cells.size() << " grid nodes are UNSTABLE as one liquid at their"
                         " bubble point (tangent-plane test): this mixture boils as TWO liquids there, and the map below is"
                         " the ONE-liquid map, not physical inside that region.  The case's package declares one liquid"
                         " phase; declare `formulation gammaGamma;` with two `liquidPhases` in constant/thermoPhysPropDict"
                         " and the map is drawn on the heterogeneous bubble point.\n";

        //  C627: the boiling two-liquid envelope and its tie lines, from the two-liquid nodes
        if (ev.splits())
        {
            PublishedTable liqT = makeTable("liquids", "one row per grid node: liquids at its bubble point (1, 2, or 0 = unstable as one liquid with no stable pair found, left out of the field) and, where 2, the lever fraction beta of liquid II and the two liquids (I the one of lower mean molar mass)",
                                            { "node", "i", "j", "liquids", "beta", "xIa", "xIb", "xIc", "xIIa", "xIIb", "xIIc" });
            PublishedTable noPair = makeTable("nopair", "the grid nodes that are unstable as one liquid and for which the liquid-liquid flash returned no stable pair (a third liquid is the likely cause); they are not part of the field",
                                              { "row", "xa", "xb", "xc", "X", "Y" });
            struct Tie { Vec3 xI, xII; scalar T, len; };
            std::vector<Tie> ties;
            for (int i = 0; i <= f.n; ++i)
                for (int j = 0; j <= f.n - i; ++j)
                {
                    const Node& nd = f.nodes[static_cast<std::size_t>(i) * (f.n + 1) + j];
                    const bool two = nd.ok && nd.liquids == 2;
                    if (nd.flagged)
                    {
                        const Vec2 pl = planar({ static_cast<scalar>(i) / f.n, static_cast<scalar>(j) / f.n,
                                                 static_cast<scalar>(f.n - i - j) / f.n });
                        noPair.rows.push_back({ static_cast<scalar>(noPair.rows.size() + 1), static_cast<scalar>(i) / f.n,
                                                static_cast<scalar>(j) / f.n, static_cast<scalar>(f.n - i - j) / f.n, pl[0], pl[1] });
                    }
                    liqT.rows.push_back({ static_cast<scalar>(liqT.rows.size() + 1), static_cast<scalar>(i), static_cast<scalar>(j),
                                          nd.flagged ? 0.0 : nd.ok ? static_cast<scalar>(nd.liquids) : kNaN, two ? nd.beta : kNaN,
                                          two ? nd.xI[0] : kNaN, two ? nd.xI[1] : kNaN, two ? nd.xI[2] : kNaN,
                                          two ? nd.xII[0] : kNaN, two ? nd.xII[1] : kNaN, two ? nd.xII[2] : kNaN });
                    if (!two) continue;
                    scalar l2 = 0.0;
                    for (int c = 0; c < 3; ++c) l2 += (nd.xI[c] - nd.xII[c]) * (nd.xI[c] - nd.xII[c]);
                    ties.push_back({ nd.xI, nd.xII, nd.T, std::sqrt(l2) });
                }
            pub.tables.push_back(std::move(liqT));
            if (!noPair.rows.empty()) pub.tables.push_back(std::move(noPair));
            if (!ties.empty())
            {
                //  listed from the longest tie line to the shortest; with ONE family of tie lines that
                //  is the walk towards the plait point, with several it is only a listing (drawn as points)
                std::stable_sort(ties.begin(), ties.end(), [](const Tie& a, const Tie& b) { return a.len > b.len; });
                std::vector<Tie> uniq;
                for (const auto& t : ties)
                {
                    if (!uniq.empty())
                    {
                        scalar d = 0.0;
                        for (int c = 0; c < 3; ++c)
                            d = std::max({ d, std::abs(t.xI[c] - uniq.back().xI[c]), std::abs(t.xII[c] - uniq.back().xII[c]) });
                        if (d < 1.0e-6) continue;
                    }
                    uniq.push_back(t);
                }
                PublishedTable bn = makeTable("binodal", "the boiling two-liquid envelope as points: the two liquids of every two-liquid grid node, each at its own heterogeneous bubble temperature; branch 1 the liquid-I ends, branch 2 the liquid-II ends, both listed by tie-line length (longest first on branch 1, reversed on branch 2); the points are not one ordered curve when the model holds more than one family of tie lines",
                                              { "row", "branch", "xa", "xb", "xc", "T", "X", "Y" });
                for (const auto& t : uniq)
                {
                    const Vec2 pl = planar(t.xI);
                    bn.rows.push_back({ static_cast<scalar>(bn.rows.size() + 1), 1.0, t.xI[0], t.xI[1], t.xI[2], t.T, pl[0], pl[1] });
                }
                for (auto it = uniq.rbegin(); it != uniq.rend(); ++it)
                {
                    const Vec2 pl = planar(it->xII);
                    bn.rows.push_back({ static_cast<scalar>(bn.rows.size() + 1), 2.0, it->xII[0], it->xII[1], it->xII[2], it->T, pl[0], pl[1] });
                }
                PublishedTable tl = makeTable("tielines", "tie lines of the boiling envelope, two rows per line (liquid I, liquid II), a blank row between lines",
                                              { "row", "line", "xa", "xb", "xc", "T", "X", "Y" });
                const std::size_t nDraw = std::min<std::size_t>(9, uniq.size());
                for (std::size_t k = 0; k < nDraw; ++k)
                {
                    const Tie& t = uniq[nDraw > 1 ? k * (uniq.size() - 1) / (nDraw - 1) : 0];
                    if (k) tl.rows.push_back({ static_cast<scalar>(tl.rows.size() + 1), kNaN, kNaN, kNaN, kNaN, kNaN, kNaN, kNaN });
                    for (const Vec3& x : { t.xI, t.xII })
                    {
                        const Vec2 pl = planar(x);
                        tl.rows.push_back({ static_cast<scalar>(tl.rows.size() + 1), static_cast<scalar>(k + 1), x[0], x[1], x[2], t.T, pl[0], pl[1] });
                    }
                }
                std::cout << "    boiling envelope: " << uniq.size() << " tie lines, from " << std::fixed << std::setprecision(2)
                          << uniq.front().T << " K (length " << std::setprecision(4) << uniq.front().len << ") to "
                          << std::setprecision(2) << uniq.back().T << " K (length " << std::setprecision(4) << uniq.back().len
                          << "); " << nDraw << " drawn" << std::defaultfloat << std::setprecision(6) << "\n";
                pub.tables.push_back(std::move(bn));
                pub.tables.push_back(std::move(tl));
            }
        }

        //  singular points
        PublishedTable sing = makeTable("singular", "one row per singular point: kind (0 pure, 1 binary azeotrope, 2 ternary azeotrope), composition, T, type (1 unstable node, 2 stable node, 3 saddle; the ring reading) and jacobianType (the eigenvalue reading)",
                                        { "id", "kind", "xa", "xb", "xc", "T", "type", "jacobianType", "X", "Y" });
        if (ev.splits()) sing.columns.push_back({ "liquids", "-" });
        std::cout << "    singular points: " << sps.size() << "\n";
        for (std::size_t k = 0; k < sps.size(); ++k)
        {
            const Singular& s = sps[k];
            const Vec2 pl = planar(s.x);
            sing.rows.push_back({ static_cast<scalar>(k + 1), static_cast<scalar>(s.kind), s.x[0], s.x[1], s.x[2], s.T,
                                  static_cast<scalar>(s.type), static_cast<scalar>(s.jtype), pl[0], pl[1] });
            if (ev.splits()) sing.rows.back().push_back(static_cast<scalar>(s.at.ok ? s.at.liquids : 1));
            std::string what;
            if (s.kind == 0)
            {
                for (int c = 0; c < 3; ++c) if (s.x[c] > 0.5) what = "pure " + q.comps[c];
            }
            else if (s.kind == 1)
                what = "azeotrope " + q.comps[s.a] + " / " + q.comps[s.b] + "  x(" + q.comps[s.a] + ") "
                     + num(s.x[s.a], 4);
            else
                what = "ternary azeotrope  x (" + num(s.x[0], 4) + ", " + num(s.x[1], 4) + ", " + num(s.x[2], 4) + ")";
            std::cout << "      " << std::left << std::setw(44) << what << std::right << " T " << std::fixed
                      << std::setprecision(2) << s.T << " K  " << typeName(s.type);
            if (s.jtype != s.type)
                std::cout << "  (eigenvalue reading: " << typeName(s.jtype) << ")";
            std::cout << std::defaultfloat << std::setprecision(6) << "\n";
            if (s.at.ok && s.at.liquids == 2)
                std::cout << "        HETEROGENEOUS: two liquids  I (" << num(s.at.xI[0], 4) << ", " << num(s.at.xI[1], 4) << ", "
                          << num(s.at.xI[2], 4) << ")  II (" << num(s.at.xII[0], 4) << ", " << num(s.at.xII[1], 4) << ", "
                          << num(s.at.xII[2], 4) << ")  lever fraction of II " << num(s.at.beta, 4) << "; the vapour has the"
                             " overall composition (typed by the eigenvalues: T is flat along a tie line)\n";
        }
        pub.tables.push_back(std::move(sing));

        //  residue curves
        if (q.curves)
        {
            PublishedTable ct = makeTable("curves", "the residue curves, one row per point, a blank row between curves; T is the interpolated boiling temperature",
                                          { "row", "curve", "xa", "xb", "xc", "T", "X", "Y" });
            int nCurves = 0, nEnd = 0;
            const int k = q.seeds;
            std::vector<Vec2> seedPts;
            for (int i = 1; i < k; ++i)
                for (int j = 1; j < k - i; ++j)
                    seedPts.push_back({ static_cast<scalar>(i) / k, static_cast<scalar>(j) / k });
            //  each seed integrates its two half curves into its own slot (the field is read-only)
            std::vector<std::pair<HalfCurve, HalfCurve>> halves(seedPts.size());
            std::string seedNote;
            runSlots(seedPts.size(), "residue-curve seeds", seedNote, [&](std::size_t sd)
            {
                halves[sd].first = halfCurve(f, seedPts[sd], -1, sps);
                halves[sd].second = halfCurve(f, seedPts[sd], 1, sps);
            });
            std::cerr << "    [threads] " << seedNote << "\n";
            for (const auto& hv : halves)
            {
                const HalfCurve& back = hv.first;
                const HalfCurve& fwd = hv.second;
                std::vector<Vec2> ps(back.pts.rbegin(), back.pts.rend());
                ps.insert(ps.end(), fwd.pts.begin() + 1, fwd.pts.end());
                ++nCurves;
                if (back.hit >= 0 && fwd.hit >= 0) ++nEnd;
                if (nCurves > 1) ct.rows.push_back({ static_cast<scalar>(ct.rows.size() + 1), kNaN, kNaN, kNaN, kNaN, kNaN, kNaN, kNaN });
                for (const Vec2& p : ps)
                {
                    const Vec3 x = full(p);
                    Node nd;
                    const scalar T = fieldAt(f, p[0], p[1], nd) ? nd.T : kNaN;
                    const Vec2 pl = planar(x);
                    ct.rows.push_back({ static_cast<scalar>(ct.rows.size() + 1), static_cast<scalar>(nCurves), x[0], x[1], x[2], T, pl[0], pl[1] });
                }
            }
            std::cout << "    residue curves: " << nCurves << " (dx/dxi = x - y*), " << nEnd
                      << " run from a node to a node\n";
            pub.tables.push_back(std::move(ct));
        }

        //  column paths and lever lines
        PublishedTable clos = makeTable("closure", "per column: the flow residual (F - D - B)/F and the largest composition gap between the feed and the lever-rule mix of D and B",
                                        { "unit", "flow_residual", "lever_residual" });
        int ucount = 0;
        for (const FlatUnit* fu : cols)
        {
            ++ucount;
            const auto pr = result.profiles.find(fu->name);
            if (pr == result.profiles.end() || pr->second.columns.empty())
                refuse(at, "unit '" + fu->name + "' published no stage profile");
            const UnitProfile& up = pr->second;
            std::array<const std::vector<scalar>*, 3> xl{}, yv{};
            for (int c = 0; c < 3; ++c)
            {
                const auto ix = up.columns.find("x_" + q.comps[c]);
                if (ix == up.columns.end())
                    refuse(at, "the stage profile of '" + fu->name + "' has no column `x_" + q.comps[c] + "`");
                xl[c] = &ix->second;
                const auto iy = up.columns.find("y_" + q.comps[c]);
                yv[c] = iy == up.columns.end() ? nullptr : &iy->second;
            }
            const auto is = up.columns.find("stage");
            PublishedTable pt = makeTable("path_" + fu->name, "the column's stage profile on the triangle: liquid x and vapour y, stage 1 the condenser side",
                                          { "stage", "xa", "xb", "xc", "ya", "yb", "yc", "X", "Y" });
            scalar sumMin = 1.0;
            for (std::size_t s = 0; s < xl[0]->size(); ++s)
            {
                const Vec3 x = { (*xl[0])[s], (*xl[1])[s], (*xl[2])[s] };
                sumMin = std::min(sumMin, x[0] + x[1] + x[2]);
                const Vec2 pl = planar(x);
                pt.rows.push_back({ is != up.columns.end() ? is->second[s] : static_cast<scalar>(s + 1),
                                    x[0], x[1], x[2],
                                    yv[0] ? (*yv[0])[s] : kNaN, yv[1] ? (*yv[1])[s] : kNaN, yv[2] ? (*yv[2])[s] : kNaN,
                                    pl[0], pl[1] });
            }
            pub.tables.push_back(std::move(pt));
            std::cout << "    path " << fu->name << ": " << xl[0]->size() << " stages";
            if (sumMin < 0.98)
                std::cout << "  (NOTE: the three components are only " << num(100.0 * sumMin, 4)
                          << " % of the liquid on the leanest stage; the rest is not drawn)";
            std::cout << "\n";

            //  lever line: the inlets mixed, the first two outlets
            std::array<scalar, 3> nIn{ 0, 0, 0 };
            scalar FIn = 0.0;
            for (const auto& sn : fu->ins)
            {
                const auto st = result.streams.find(sn);
                if (st == result.streams.end()) continue;
                FIn += st->second.F;
                for (int c = 0; c < 3; ++c) nIn[c] += st->second.F * st->second.z[idx[c]];
            }
            if (fu->outs.size() < 2 || !result.streams.count(fu->outs[0]) || !result.streams.count(fu->outs[1]))
                refuse(at, "unit '" + fu->name + "' needs a distillate and a bottoms outlet for its lever line");
            const ProcessStream& D = result.streams.at(fu->outs[0]);
            const ProcessStream& B = result.streams.at(fu->outs[1]);
            const Vec3 zD = { D.z[idx[0]], D.z[idx[1]], D.z[idx[2]] };
            const Vec3 zB = { B.z[idx[0]], B.z[idx[1]], B.z[idx[2]] };
            Vec3 zF{};
            for (int c = 0; c < 3; ++c) zF[c] = FIn > 0 ? nIn[c] / FIn : 0.0;
            scalar lev = 0.0;
            const scalar Fd = D.F + B.F;
            for (int c = 0; c < 3; ++c)
                lev = std::max(lev, std::abs((D.F * zD[c] + B.F * zB[c]) / Fd - zF[c]));
            const scalar flowRes = FIn > 0 ? std::abs(FIn - Fd) / FIn : 0.0;
            PublishedTable lt = makeTable("lever_" + fu->name, "the lever line: point 2 the distillate, 1 the column's total feed (inlets mixed), 3 the bottoms",
                                          { "point", "xa", "xb", "xc", "X", "Y" });
            const std::array<std::pair<scalar, Vec3>, 3> pts = { std::make_pair(2.0, zD), std::make_pair(1.0, zF),
                                                                 std::make_pair(3.0, zB) };
            for (const auto& pnt : pts)
            {
                const Vec2 pl = planar(pnt.second);
                lt.rows.push_back({ pnt.first, pnt.second[0], pnt.second[1], pnt.second[2], pl[0], pl[1] });
            }
            pub.tables.push_back(std::move(lt));
            clos.rows.push_back({ static_cast<scalar>(ucount), flowRes, lev });
            std::cout << "    lever " << fu->name << ": feed (" << num(zF[0], 4) << ", " << num(zF[1], 4) << ", "
                      << num(zF[2], 4) << ") lies between D and B; flow residual " << num(flowRes, 3)
                      << ", composition residual " << num(lev, 3) << "\n";
            if (lev > 1.0e-6)
                std::cout << "    NOTE  the lever rule misses by more than 1e-6 on " << fu->name
                          << ": the feed, distillate and bottoms of this column do not close the balance\n";
        }
        if (!cols.empty()) pub.tables.push_back(std::move(clos));
        else std::cout << "    closure: no column is named, so there is no lever line to close\n";
        pubs.push_back(std::move(pub));
    }
    //  the views, now that each publication says whether it holds two-liquid tables
    if (reader) reader->addViews(expandedViews(reqs, &pubs), "postDict ternary");
}

} // namespace ternary
} // namespace views
} // namespace Choupo
