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
\*---------------------------------------------------------------------------*/

#include "ElectrolyteFilm.H"

#include "unitOperations/membrane/transport/PoreNernstPlanck.H"
#include "unitOperations/separation/packed/LinearReactiveFilm.H"

#include <algorithm>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <stdexcept>

namespace Choupo {
namespace packed {

using electrolyte::SpeciationResult;

namespace {

//  sinh(u) / sinh(Ha) for 0 <= u <= Ha without overflow (the linear film's
//  profile, used only for the initial guess).
scalar sinhRatio(scalar u, scalar Ha)
{
    if (Ha < 1e-8) return (Ha > 0.0) ? u / Ha : 0.0;
    return std::exp(u - Ha) * (-std::expm1(-2.0 * u)) / (-std::expm1(-2.0 * Ha));
}

//  Solve M X = Y in place (M m x m row-major, Y m x c row-major), partial
//  pivoting.  Throws on a singular pivot.
void denseSolve(std::vector<scalar> M, std::vector<scalar>& Y,
                std::size_t m, std::size_t c)
{
    for (std::size_t k = 0; k < m; ++k)
    {
        std::size_t piv = k;
        for (std::size_t i = k + 1; i < m; ++i)
            if (std::fabs(M[i * m + k]) > std::fabs(M[piv * m + k])) piv = i;
        if (!(std::fabs(M[piv * m + k]) > 0.0))
            throw std::runtime_error("electrolyte film: singular Jacobian"
                " block (row " + std::to_string(k) + ")");
        if (piv != k)
        {
            for (std::size_t j = 0; j < m; ++j) std::swap(M[k * m + j], M[piv * m + j]);
            for (std::size_t j = 0; j < c; ++j) std::swap(Y[k * c + j], Y[piv * c + j]);
        }
        for (std::size_t i = k + 1; i < m; ++i)
        {
            const scalar f = M[i * m + k] / M[k * m + k];
            if (f == 0.0) continue;
            for (std::size_t j = k; j < m; ++j) M[i * m + j] -= f * M[k * m + j];
            for (std::size_t j = 0; j < c; ++j) Y[i * c + j] -= f * Y[k * c + j];
        }
    }
    for (std::size_t kk = m; kk-- > 0;)
        for (std::size_t j = 0; j < c; ++j)
        {
            scalar v = Y[kk * c + j];
            for (std::size_t i = kk + 1; i < m; ++i) v -= M[kk * m + i] * Y[i * c + j];
            Y[kk * c + j] = v / M[kk * m + kk];
        }
}

struct Node
{
    SpeciationResult sp;
    std::vector<scalar> m;      // molality per flux species
    std::vector<scalar> r;      // rate per step, mol/m3/s
    scalar aGas = 0.0;          // activity of the gas solute
};

} // namespace

ElectrolyteFilmSolution solveElectrolyteFilm(
    const ElectrolyteFilmProblem& pb, const ElectrolyteFilmSettings& st,
    const ElectrolyteFilmSolution* warm)
{
    const auto t0 = std::chrono::steady_clock::now();
    if (!pb.film || !pb.film->ready())
        throw std::runtime_error("electrolyte film: the FilmSpeciation is not"
            " restricted (call restrictOn on the bulk reference first)");
    if (!(pb.kL > 0.0))
        throw std::runtime_error("electrolyte film: kL <= 0 (no liquid film:"
            " delta = D/kL is undefined)");
    if (!(pb.kgwPerM3 > 0.0))
        throw std::runtime_error("electrolyte film: kgwPerM3 <= 0");
    if (st.cells < 2)
        throw std::runtime_error("electrolyte film: fewer than 2 cells");

    const FilmSpeciation& film = *pb.film;
    const FilmTableau& tb = film.tableau();
    const std::size_t nT = tb.transported.size();
    const std::size_t nH = tb.nHeld;
    const std::size_t m = nT;              // nT-1 compositions + phi
    const std::size_t iPhi = nT - 1;
    const std::size_t N = st.cells;
    const std::size_t g = pb.gasHeld;
    const auto& steps = film.steps();
    if (pb.kf.size() != steps.size())
        throw std::runtime_error("electrolyte film: " + std::to_string(pb.kf.size())
            + " kf for " + std::to_string(steps.size()) + " kinetic steps");
    if (g >= nH)
        throw std::runtime_error("electrolyte film: gasHeld names no held step");
    if (pb.bulk.held.size() != nH)
        throw std::runtime_error("electrolyte film: bulk carries "
            + std::to_string(pb.bulk.held.size()) + " held totals, the film "
            + std::to_string(nH));
    const scalar kgw = pb.kgwPerM3;

    ElectrolyteFilmSolution out;

    //  ---- the bulk node, the unknown vector, the species columns ----------
    std::vector<scalar> xb(m, 0.0);
    for (std::size_t k = 0; k < nH; ++k)
    {
        if (!(pb.bulk.held[k] > 0.0))
            throw std::runtime_error("electrolyte film: bulk " + tb.transported[k]
                + " is not positive (ln m is the film's unknown)");
        xb[k] = std::log(pb.bulk.held[k]);
    }
    for (std::size_t k = nH; k < nT - 1; ++k)
    {
        const auto it = pb.bulk.masters.find(tb.transported[k]);
        if (it == pb.bulk.masters.end() || !(it->second > 0.0))
            throw std::runtime_error("electrolyte film: bulk total of '"
                + tb.transported[k] + "' missing or not positive");
        xb[k] = std::log(it->second);
    }

    auto speciate = [&](const std::vector<scalar>& x, const SpeciationResult* seed)
    {
        FilmNodeTotals t;
        t.held.resize(nH);
        for (std::size_t k = 0; k < nH; ++k) t.held[k] = std::exp(x[k]);
        for (std::size_t k = nH; k < nT - 1; ++k)
            t.masters[tb.transported[k]] = std::exp(x[k]);
        ++out.speciations;
        return film.solveNode(t, pb.T, seed);
    };

    const SpeciationResult bulkSp = speciate(xb, nullptr);

    std::vector<std::string> sp;
    std::vector<scalar> z, Dsp;
    std::vector<std::vector<scalar>> content;     // [i][k]
    for (const auto& r : bulkSp.rows)
    {
        sp.push_back(r.name);
        z.push_back(r.z);
        const auto d = pb.D.find(r.name);
        if (d == pb.D.end() || !(d->second > 0.0))
            throw std::runtime_error("electrolyte film: no diffusivity for '"
                + r.name + "', a species of the restricted network -- supply"
                " D for every species the film carries");
        Dsp.push_back(d->second);
        std::vector<scalar> c(nT, 0.0);
        bool held = false;
        for (std::size_t k = 0; k < nH; ++k)
            if (tb.transported[k] == r.name) { c[k] = 1.0; held = true; }
        if (!held)
            for (const auto& [mm, v] : film.form(r.name, pb.T).masters)
            {
                std::size_t j = nT;
                for (std::size_t k = nH; k < nT; ++k)
                    if (tb.transported[k] == mm) j = k;
                if (j == nT)
                {
                    if (v != 0.0)
                        throw std::runtime_error("electrolyte film: species '"
                            + r.name + "' carries master '" + mm
                            + "', not transported");
                    continue;
                }
                c[j] += v;
            }
        content.push_back(std::move(c));
    }
    const std::size_t nS = sp.size();
    const std::string& gasName = tb.transported[g];
    std::size_t iGas = nS;
    for (std::size_t i = 0; i < nS; ++i) if (sp[i] == gasName) iGas = i;
    if (iGas == nS)
        throw std::runtime_error("electrolyte film: the gas solute '" + gasName
            + "' is not a row of the bulk speciation");

    //  A held species is a SPECTATOR master of the restricted solver: its
    //  molality IS its total.  The row is set to the total exactly (activity
    //  scaled by the same factor), so a total below the solver's 1e-12
    //  species floor (CO2aq deep in a fast film over 1 M NaOH: about 1e-12)
    //  is transported and reacted as the unknown says, not as the floor.
    auto makeNode = [&](SpeciationResult&& s, const std::vector<scalar>& xv)
    {
        Node n;
        n.sp = std::move(s);
        for (auto& r : n.sp.rows)
            for (std::size_t k = 0; k < nH; ++k)
                if (r.name == tb.transported[k])
                {
                    const scalar mt = std::exp(xv[k]);
                    if (r.molality > 0.0) r.activity *= mt / r.molality;
                    r.molality = mt;
                }
        n.m.assign(nS, 0.0);
        for (const auto& r : n.sp.rows)
            for (std::size_t i = 0; i < nS; ++i)
                if (sp[i] == r.name) { n.m[i] = r.molality; if (i == iGas) n.aGas = r.activity; }
        n.r.resize(steps.size());
        for (std::size_t k = 0; k < steps.size(); ++k)
            n.r[k] = film.rate(k, n.sp, pb.T, pb.kf[k], kgw);
        return n;
    };

    //  ---- grid ----------------------------------------------------------
    const scalar Dref = pb.D.at(gasName);
    out.delta = Dref / pb.kL;
    out.s.resize(N + 1);
    for (std::size_t p = 0; p <= N; ++p)
    {
        const scalar xi = scalar(p) / scalar(N);
        out.s[p] = (st.grading > 1e-12)
            ? out.delta * std::expm1(st.grading * xi) / std::expm1(st.grading)
            : out.delta * xi;
    }
    out.s[N] = out.delta;
    std::vector<scalar> V(N + 1, 0.0);
    V[0] = 0.5 * (out.s[1] - out.s[0]);
    for (std::size_t p = 1; p < N; ++p) V[p] = 0.5 * (out.s[p + 1] - out.s[p - 1]);

    //  ---- Ha of the gas solute's step at the bulk -----------------------
    out.kprime = pb.kf[g];
    for (const auto& [name, nu] : steps[g].reactants)
    {
        if (name == gasName) continue;
        scalar c = 0.0;
        for (const auto& r : bulkSp.rows) if (r.name == name) c = r.molality * kgw;
        out.kprime *= std::pow(c, nu);
    }
    out.Ha = std::sqrt(out.kprime * Dref) / pb.kL;

    //  ---- initial unknowns -------------------------------------------------
    std::vector<std::vector<scalar>> x(N + 1, xb);
    std::vector<Node> nodes(N + 1);
    nodes[N] = makeNode(SpeciationResult(bulkSp), xb);
    const scalar gammaB = (bulkSp.rows[iGas].molality > 0.0)
        ? nodes[N].aGas / nodes[N].m[iGas] : 1.0;
    const scalar Cb0 = nodes[N].m[iGas] * kgw;
    scalar CIguess;
    {
        LinearFilmInput li;
        li.D_A = Dref; li.kL = pb.kL; li.kG = pb.kG; li.kprime = out.kprime;
        li.mc = pb.mcActivity * gammaB / kgw;
        li.CGb = pb.CGb; li.Cb = Cb0;
        CIguess = linearReactiveFilm(li).CI;
    }
    const bool useWarm = warm && warm->x.size() == N + 1 && warm->nodes.size() == N + 1;
    if (useWarm)
        for (std::size_t p = 0; p < N; ++p) x[p] = warm->x[p];
    else
        for (std::size_t p = 0; p < N; ++p)
        {
            const scalar xi = out.s[p] / out.delta;
            const scalar C = CIguess * sinhRatio(out.Ha * (1.0 - xi), out.Ha)
                           + Cb0 * sinhRatio(out.Ha * xi, out.Ha);
            const scalar lin = CIguess * (1.0 - xi) + Cb0 * xi;
            const scalar Cg = (out.Ha < 1e-8) ? lin : C;
            x[p][g] = std::log(std::max(Cg, 1e-6 * std::max(Cb0, CIguess)) / kgw);
        }

    //  ---- scales ------------------------------------------------------------
    std::vector<scalar> scale(nT, 0.0);
    {
        const scalar floorC = std::max(CIguess, Cb0);
        for (std::size_t k = 0; k < nT; ++k)
        {
            scalar tot = 0.0;
            for (std::size_t i = 0; i < nS; ++i) tot += content[i][k] * nodes[N].m[i] * kgw;
            scale[k] = pb.kL * std::max(std::fabs(tot), floorC) + 1e-300;
        }
    }
    const bool dirichlet = std::isinf(pb.kG);
    const scalar aStar = pb.CGb / pb.mcActivity;

    //  ---- residual of node p (nodes p-1, p, p+1 as stored) --------------
    auto face = [&](std::size_t p, std::vector<scalar>& F, std::vector<scalar>* Js)
    {
        const Node& a = nodes[p];
        const Node& b = nodes[p + 1];
        const scalar h = out.s[p + 1] - out.s[p];
        const scalar dphi = x[p + 1][iPhi] - x[p][iPhi];
        F.assign(nT, 0.0);
        for (std::size_t i = 0; i < nS; ++i)
        {
            const scalar u = z[i] * dphi;
            const scalar J = Dsp[i] / h * kgw
                * (membrane::pore::bernoulli(u) * a.m[i]
                   - membrane::pore::bernoulli(-u) * b.m[i]);
            if (Js) (*Js)[i] = J;
            for (std::size_t k = 0; k < nT; ++k) F[k] += content[i][k] * J;
        }
    };
    std::vector<scalar> Fin, Fout;
    auto residual = [&](std::size_t p, scalar* R)
    {
        face(p, Fout, nullptr);
        if (p > 0) face(p - 1, Fin, nullptr);
        else
        {
            Fin.assign(nT, 0.0);
            if (!dirichlet) Fin[g] = pb.kG * (pb.CGb - pb.mcActivity * nodes[0].aGas);
        }
        for (std::size_t k = 0; k < nT; ++k)
        {
            scalar src = 0.0;
            for (std::size_t s = 0; s < steps.size(); ++s)
                src += tb.source[s][k] * nodes[p].r[s];
            R[k] = (Fin[k] - Fout[k] + V[p] * src) / scale[k];
        }
        if (p == 0 && dirichlet)
            R[g] = (aStar > 0.0) ? (nodes[0].aGas - aStar) / aStar : (nodes[0].aGas - aStar);
    };

    auto evaluateAll = [&](const std::vector<Node>* seeds)
    {
        for (std::size_t p = 0; p < N; ++p)
            nodes[p] = makeNode(speciate(x[p],
                seeds ? &(*seeds)[p].sp : &nodes[p].sp), x[p]);
    };
    std::vector<scalar> R((N) * m, 0.0);
    auto normR = [&]()
    {
        scalar w = 0.0;
        for (std::size_t p = 0; p < N; ++p)
        {
            residual(p, &R[p * m]);
            for (std::size_t k = 0; k < m; ++k) w = std::max(w, std::fabs(R[p * m + k]));
        }
        return w;
    };

    if (useWarm)
    {
        std::vector<Node> seeds(N + 1);
        for (std::size_t p = 0; p <= N; ++p) seeds[p].sp = warm->nodes[p];
        evaluateAll(&seeds);
    }
    else
    {
        //  unseeded first node, then each seeded from its neighbour (bulk side)
        for (std::size_t p = N; p-- > 0;)
            nodes[p] = makeNode(speciate(x[p], &nodes[p + 1].sp), x[p]);
    }
    scalar norm = normR();

    //  ---- Newton ---------------------------------------------------------
    std::vector<std::vector<scalar>> A(N, std::vector<scalar>(m * m, 0.0)),
                                     B = A, C = A;
    std::vector<scalar> Rt(m);
    const scalar h = st.fdStep;
    //  A scaled residual below this is the speciation's own noise (1e-12 in
    //  the solver's residual, amplified by D/h over the background totals):
    //  a trial state there is accepted without a decrease test.
    const scalar noiseFloor = 1e-10;
    for (int it = 0; it < st.maxIter; ++it)
    {
        out.iterations = it + 1;
        //  Jacobian blocks, film-local FD
        for (std::size_t q = 0; q < N; ++q)
            for (std::size_t j = 0; j < m; ++j)
            {
                const Node saved = nodes[q];
                const scalar x0 = x[q][j];
                x[q][j] = x0 + h;
                if (j != iPhi) nodes[q] = makeNode(speciate(x[q], &saved.sp), x[q]);
                for (std::size_t p = (q > 0 ? q - 1 : 0); p <= std::min(q + 1, N - 1); ++p)
                {
                    residual(p, Rt.data());
                    std::vector<scalar>& blk = (p + 1 == q) ? C[p] : (p == q ? B[p] : A[p]);
                    for (std::size_t k = 0; k < m; ++k)
                        blk[k * m + j] = (Rt[k] - R[p * m + k]) / h;
                }
                x[q][j] = x0;
                nodes[q] = saved;
            }
        //  block Thomas: A_p dx_{p-1} + B_p dx_p + C_p dx_{p+1} = -R_p
        std::vector<std::vector<scalar>> G(N), gv(N);
        std::vector<scalar> Bp;
        for (std::size_t p = 0; p < N; ++p)
        {
            Bp = B[p];
            std::vector<scalar> d(m);
            for (std::size_t k = 0; k < m; ++k) d[k] = -R[p * m + k];
            if (p > 0)
                for (std::size_t i = 0; i < m; ++i)
                    for (std::size_t l = 0; l < m; ++l)
                    {
                        const scalar a = A[p][i * m + l];
                        if (a == 0.0) continue;
                        for (std::size_t j = 0; j < m; ++j)
                            Bp[i * m + j] -= a * G[p - 1][l * m + j];
                        d[i] -= a * gv[p - 1][l];
                    }
            std::vector<scalar> Y(m * (m + 1), 0.0);
            for (std::size_t i = 0; i < m; ++i)
            {
                for (std::size_t j = 0; j < m; ++j)
                    Y[i * (m + 1) + j] = (p + 1 < N) ? C[p][i * m + j] : 0.0;
                Y[i * (m + 1) + m] = d[i];
            }
            denseSolve(Bp, Y, m, m + 1);
            G[p].assign(m * m, 0.0);
            gv[p].assign(m, 0.0);
            for (std::size_t i = 0; i < m; ++i)
            {
                for (std::size_t j = 0; j < m; ++j) G[p][i * m + j] = Y[i * (m + 1) + j];
                gv[p][i] = Y[i * (m + 1) + m];
            }
        }
        std::vector<std::vector<scalar>> dx(N, std::vector<scalar>(m, 0.0));
        for (std::size_t p = N; p-- > 0;)
            for (std::size_t i = 0; i < m; ++i)
            {
                scalar v = gv[p][i];
                if (p + 1 < N)
                    for (std::size_t j = 0; j < m; ++j) v -= G[p][i * m + j] * dx[p + 1][j];
                dx[p][i] = v;
            }
        //  The SIGNIFICANT step.  A held molality far below the film's own
        //  scale (CO2aq deep in a fast film, 1e-12 against 3e-2 at the
        //  interface) moves nothing the balances can see, yet its ln can move
        //  by tens; its ln step is weighted by m / (m + 1e-9 m_max).  The cap
        //  and the convergence test read the weighted step; the raw ln step
        //  is capped at 30 only against overflow.
        std::vector<scalar> mMax(nH, 0.0);
        for (std::size_t p = 0; p < N; ++p)
            for (std::size_t k = 0; k < nH; ++k)
                mMax[k] = std::max(mMax[k], std::exp(x[p][k]));
        scalar dmax = 0.0, draw = 0.0;
        for (std::size_t p = 0; p < N; ++p)
            for (std::size_t k = 0; k < m; ++k)
            {
                scalar w = 1.0;
                if (k < nH)
                {
                    const scalar mk = std::exp(x[p][k]);
                    w = mk / (mk + 1e-9 * mMax[k]);
                }
                dmax = std::max(dmax, w * std::fabs(dx[p][k]));
                draw = std::max(draw, std::fabs(dx[p][k]));
            }
        if (!std::isfinite(dmax) || !std::isfinite(draw))
            throw std::runtime_error("electrolyte film: non-finite Newton step");

        //  converged: the full step is below the tolerance, or the residual
        //  is at the speciation's own noise and the step within 1e3 tol (there
        //  the step is the noise mapped through the Jacobian; a decrease test
        //  is moot)
        if (dmax < st.tol || (norm < noiseFloor && dmax < 1e3 * st.tol))
        {
            for (std::size_t p = 0; p < N; ++p)
                for (std::size_t k = 0; k < m; ++k) x[p][k] += dx[p][k];
            evaluateAll(nullptr);
            norm = normR();
            out.converged = true;
            break;
        }
        //  damped update.  A held molality that the Newton step DECREASES moves
        //  in molality, not in ln: m <- m (1 + lam dx), floored at m kHeldCut.
        //  Deep in a fast film (Ha 74-139 on the Tontiwachwuthikul runs) the
        //  held CO2aq obeys equations LINEAR in m (OH- is flat there) and its
        //  solution lies 10-20 orders below the start; the ln step is then
        //  dx -> -1 (the linear target m = 0 seen through ln) and the ln
        //  iteration gains one e-fold per pass: T7's cell 1 stalled at scaled
        //  residual 6e-6 after 60 passes with dx = -0.99 at s/delta = 0.9,
        //  CO2aq 7e-13 against its 8e-19 bulk.  In molality the step is the
        //  Newton step of that linear problem.  An increase stays in ln.
        const scalar kHeldCut = 1e-3;
        auto stepOf = [&](std::size_t k, scalar lamDx)
        {
            if (k < nH && lamDx < 0.0)
                return std::log(std::max(1.0 + lamDx, kHeldCut));
            return lamDx;
        };
        scalar dcap = 0.0, rcap = 0.0;
        for (std::size_t p = 0; p < N; ++p)
            for (std::size_t k = 0; k < m; ++k)
            {
                scalar w = 1.0;
                if (k < nH)
                {
                    const scalar mk = std::exp(x[p][k]);
                    w = mk / (mk + 1e-9 * mMax[k]);
                }
                //  a decrease in molality is bounded by construction (m kHeldCut
                //  at worst): it does not cap the step of the others
                if (k < nH && dx[p][k] < 0.0) continue;
                const scalar a = std::fabs(dx[p][k]);
                dcap = std::max(dcap, w * a);
                rcap = std::max(rcap, a);
            }
        const std::vector<std::vector<scalar>> xOld = x;
        const std::vector<Node> nodesOld = nodes;
        const scalar lamMax = (dcap > 0.0) ? 2.0 / dcap : 1.0;
        const scalar lamRaw = (rcap > 0.0) ? 30.0 / rcap : 1.0;
        const scalar lam0 = std::min<scalar>({ 1.0, lamMax, lamRaw });
        scalar lam = lam0;
        bool accepted = false;
        for (int ls = 0; ls < 30 && !accepted; ++ls, lam *= 0.5)
        {
            for (std::size_t p = 0; p < N; ++p)
                for (std::size_t k = 0; k < m; ++k)
                    x[p][k] = xOld[p][k] + stepOf(k, lam * dx[p][k]);
            try { evaluateAll(&nodesOld); }
            catch (const std::exception&) { x = xOld; nodes = nodesOld; continue; }
            const scalar nn = normR();
            if (nn < norm || nn < noiseFloor || lam <= lam0 / 64.0)
            {
                norm = nn;
                accepted = true;
                break;
            }
            x = xOld;
            nodes = nodesOld;
        }
        if (std::getenv("CHOUPO_FILM_TRACE"))
            std::fprintf(stderr, "film pass %d: |dx| %.3e lambda %.3e scaled |R| %.3e\n",
                         it + 1, dmax, lam, norm);
        if (!accepted)
            throw std::runtime_error("electrolyte film: no admissible Newton step"
                " (pass " + std::to_string(it + 1) + ", scaled residual "
                + std::to_string(norm) + ")");
    }
    out.residual = norm;
    if (!out.converged)
        throw std::runtime_error("electrolyte film: Newton did not converge in "
            + std::to_string(st.maxIter) + " passes (scaled residual "
            + std::to_string(norm) + ", Ha " + std::to_string(out.Ha) + ")");

    //  ---- results ----------------------------------------------------------
    out.x = x;
    out.species = sp;
    out.nodes.resize(N + 1);
    out.rate.resize(N + 1);
    for (std::size_t p = 0; p <= N; ++p)
    {
        out.nodes[p] = nodes[p].sp;
        out.rate[p] = nodes[p].r;
        scalar q = 0.0, qa = 0.0;
        for (std::size_t i = 0; i < nS; ++i)
        {
            q  += z[i] * nodes[p].m[i];
            qa += std::fabs(z[i]) * nodes[p].m[i];
        }
        if (qa > 0.0) out.worstNodeCharge = std::max(out.worstNodeCharge, std::fabs(q) / qa);
    }
    out.speciesFlux.assign(N, std::vector<scalar>(nS, 0.0));
    out.faceFlux.assign(N, std::vector<scalar>(nT, 0.0));
    for (std::size_t p = 0; p < N; ++p)
    {
        face(p, out.faceFlux[p], &out.speciesFlux[p]);
        scalar q = 0.0, qa = 0.0;
        for (std::size_t i = 0; i < nS; ++i)
        {
            q  += z[i] * out.speciesFlux[p][i];
            qa += std::fabs(z[i] * out.speciesFlux[p][i]);
        }
        if (qa > 0.0) out.worstFaceCharge = std::max(out.worstFaceCharge, std::fabs(q) / qa);
    }
    out.consumed.assign(steps.size(), 0.0);
    for (std::size_t s = 0; s < steps.size(); ++s)
        for (std::size_t p = 0; p < N; ++p) out.consumed[s] += V[p] * nodes[p].r[s];
    scalar src0 = 0.0;
    for (std::size_t s = 0; s < steps.size(); ++s) src0 += tb.source[s][g] * nodes[0].r[s];
    out.J0 = out.faceFlux[0][g] - V[0] * src0;
    out.closure.assign(nT, 0.0);
    for (std::size_t k = 0; k < nT; ++k)
    {
        scalar src = 0.0;
        for (std::size_t s = 0; s < steps.size(); ++s) src += tb.source[s][k] * out.consumed[s];
        out.closure[k] = (k == g ? out.J0 : 0.0) - out.faceFlux[N - 1][k] + src;
    }
    out.CI = nodes[0].m[iGas] * kgw;
    out.Cb = nodes[N].m[iGas] * kgw;
    out.E = (out.CI != out.Cb) ? out.J0 / (pb.kL * (out.CI - out.Cb)) : 0.0;
    out.seconds = std::chrono::duration<scalar>(
        std::chrono::steady_clock::now() - t0).count();
    return out;
}

} // namespace packed
} // namespace Choupo
