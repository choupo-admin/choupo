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

#include "ReactiveFlash.H"

#include "core/Constants.H"
#include "solver/NewtonND.H"
#include "thermo/Component.H"

#include <cmath>
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/vaporPressure/VaporPressureModel.H"

namespace Choupo {

GibbsEquilibrium ReactiveFlash::equilibrium(const GibbsProblem& p, scalar T,
                                            const IterHook& onIter, const GibbsLog& /*log*/) const
{
    const auto&       thermo = *p.thermo;
    const std::size_t M = p.M(), N = p.N();
    const scalar      P   = p.P;

    sVector g_over_RT(N);
    for (std::size_t i = 0; i < N; ++i)
        g_over_RT[i] = thermo.comp(p.compIdx[i]).g_pure_ig(T + p.dTapproach)
                     / (constant::R * (T + p.dTapproach));   // chemistry at T+dT (approach); Psat/enthalpy stay at T

    // 1. Gas-only equilibrium.
    GibbsEquilibrium eq = gibbsGasSolve(p, T, g_over_RT, p.b, onIter);
    if (!eq.converged) return eq;

    // 2. Active set: condensables supersaturated in the gas-only result.
    std::vector<std::size_t> act;
    sVector Psat(N, 0.0);
    for (std::size_t i = 0; i < N; ++i)
    {
        if (!canCondenseAt(p, i, T)) continue;     // above Tc: no pure liquid (C256 (b))
        Psat[i] = thermo.pureLiquidReference(p.compIdx[i], T, P);
        const scalar y_i = eq.nGas[i] / eq.Ntotal_gas;
        if (y_i * P > Psat[i]) act.push_back(i);
    }
    //  THE LIQUID CARRIES EVERY CONDENSABLE PRESENT, NOT ONLY THE SPECIES
    //  THAT ARE SUPERSATURATED ON THEIR OWN (C173, widened by C1067).  A gas
    //  may be below its dew point with no species above its own Psat, and
    //  once ANY liquid forms an undersaturated condensable dissolves in it:
    //  benzene at y P/Psat = 0.2 beside a condensing cumene is one fifth of
    //  that liquid.  So as soon as a liquid forms (one species
    //  supersaturated, or the mixed-liquid onset of
    //  `supersaturatedCondensables`, the ONE test), the active set is every
    //  condensable whose y P/Psat is at least 1e-8 of the sum.
    if (act.empty() && supersaturatedCondensables(p, eq, T).empty()) return eq;
    bool mixedOnset = false;
    {
        const std::size_t nSuper = act.size();
        sVector ratio(N, 0.0);
        scalar  sum = 0.0;
        for (std::size_t i = 0; i < N; ++i)
            if (canCondenseAt(p, i, T) && eq.nGas[i] > 0.0)
            {
                Psat[i]  = thermo.pureLiquidReference(p.compIdx[i], T, P);
                ratio[i] = eq.nGas[i] / eq.Ntotal_gas * P / Psat[i];
                sum     += ratio[i];
            }
        act.clear();
        for (std::size_t i = 0; i < N; ++i)
            if (ratio[i] > 1.0e-8 * sum) act.push_back(i);
        mixedOnset = act.size() > nSuper;     // an undersaturated one has no excess to seed from
    }
    const std::size_t K = act.size();

    // 3. Newton on x = ln(n_c^L) for the active condensables.  Residual is the
    //    VLE mismatch with the nested gas-only Gibbs at reduced b.
    GibbsEquilibrium gasAt;             // gas solve at the current liquid
    auto fill = [&](const sVector& lnL, GibbsEquilibrium& g) -> sVector {
        sVector nL(N, 0.0);
        scalar  Lsum = 0.0;
        for (std::size_t a = 0; a < K; ++a) { nL[act[a]] = std::exp(lnL[a]); Lsum += nL[act[a]]; }
        sVector b_gas = p.b;
        for (std::size_t j = 0; j < M; ++j)
            for (std::size_t a = 0; a < K; ++a) b_gas[j] -= p.A[j][act[a]] * nL[act[a]];
        g = gibbsGasSolve(p, T, g_over_RT, b_gas, {});
        sVector x(N, 0.0);
        if (Lsum > 0.0) for (std::size_t i = 0; i < N; ++i) x[i] = nL[i] / Lsum;
        sVector gam = thermo.activity().gamma(T, x);
        sVector r(K, 0.0);
        for (std::size_t a = 0; a < K; ++a)
        {
            const std::size_t c = act[a];
            const scalar y_c = g.nGas[c] / g.Ntotal_gas;
            const scalar lhs = std::log(std::max(y_c * P, 1.0e-300));
            const scalar rhs = std::log(std::max(gam[c] * x[c] * Psat[c], 1.0e-300));
            r[a] = lhs - rhs;
        }
        return r;
    };
    auto residual = [&](const sVector& lnL) -> sVector { return fill(lnL, gasAt); };

    // Seed: each condensable's supersaturation excess.
    sVector x0(K, 0.0);
    for (std::size_t a = 0; a < K; ++a)
    {
        const std::size_t c = act[a];
        const scalar y_c = eq.nGas[c] / eq.Ntotal_gas;
        scalar L_guess = eq.nGas[c] * (1.0 - Psat[c] / (y_c * P));
        if (L_guess <= 0.0) L_guess = 1.0e-4 * eq.Ntotal_gas;
        x0[a] = std::log(L_guess);
    }
    //  An UNDERSATURATED member has no supersaturation excess, and at a
    //  tiny liquid the Newton's Jacobian is singular (only the liquid's
    //  COMPOSITION moves the residual, not its amount).  The seed is then the
    //  Rachford-Rice split of the gas-only answer on Raoult K = Psat/P (a
    //  non-condensable, or an inactive one, stays in the gas: K -> infinity).
    if (mixedOnset)
    {
        std::vector<bool> inAct(N, false);
        for (auto c : act) inAct[c] = true;
        auto rr = [&](scalar V) {
            scalar s = 0.0;
            for (std::size_t i = 0; i < N; ++i)
            {
                const scalar z = eq.nGas[i] / eq.Ntotal_gas;
                if (!(z > 0.0)) continue;
                if (!inAct[i]) { s += z / V; continue; }
                const scalar Ki = Psat[i] / P;
                s += z * (Ki - 1.0) / (1.0 + V * (Ki - 1.0));
            }
            return s;                 // decreasing in V on (0, 1]
        };
        scalar lo = 1.0e-12, hi = 1.0;
        for (int it = 0; it < 200; ++it)
        {
            const scalar mid = 0.5 * (lo + hi);
            (rr(mid) > 0.0 ? lo : hi) = mid;
        }
        const scalar V = 0.5 * (lo + hi);
        for (std::size_t a = 0; a < K; ++a)
        {
            const std::size_t c = act[a];
            const scalar z  = eq.nGas[c] / eq.Ntotal_gas;
            const scalar Ki = Psat[c] / P;
            const scalar L  = eq.Ntotal_gas * (1.0 - V) * z / (1.0 + V * (Ki - 1.0));
            if (L > 0.0) x0[a] = std::log(L);
        }
    }

    solver::NDOptions ndo;
    ndo.tolerance = 1.0e-9;
    ndo.maxIter   = 100;
    auto r = solver::newtonND(residual, x0, ndo);

    // Reconstruct.
    GibbsEquilibrium two;
    fill(r.x, two);                    // refreshes `gasAt` via `two`
    two.nLiq.assign(N, 0.0);
    scalar Lsum = 0.0;
    for (std::size_t a = 0; a < K; ++a) { two.nLiq[act[a]] = std::exp(r.x[a]); Lsum += two.nLiq[act[a]]; }
    two.Ntotal_liq = Lsum;
    two.twoPhase   = (Lsum > 1.0e-10 * (two.Ntotal_gas + Lsum));
    two.converged  = r.converged && two.converged;
    //  NEITHER RETURN MAY PASS A SUPERSATURATED GAS OFF AS THE EQUILIBRIUM
    //  (C150 R07).  The active set is decided on the GAS-ONLY answer; a
    //  condensable that saturates only once the others have condensed is
    //  outside it, and a failed Newton hands back the gas-only answer with
    //  the active set still supersaturated.  Both are marked, and the
    //  reactor refuses them by name.
    if (!two.twoPhase || !two.converged)
    {
        eq.supersaturatedNotCondensed = supersaturatedCondensables(p, eq, T);
        return eq;
    }
    std::vector<bool> inLiquid(N, false);
    for (std::size_t a = 0; a < K; ++a) inLiquid[act[a]] = true;
    two.supersaturatedNotCondensed = supersaturatedCondensables(p, two, T, inLiquid);
    return two;
}

} // namespace Choupo
