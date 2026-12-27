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
#include "unitOperations/saturation/TwoLiquidBubblePoint.H"

#include "core/Advisory.H"
#include "solver/StabilityTest.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/phase/Phase.H"
#include "unitOperations/flash/LiquidLiquidSplit.H"

#include <algorithm>
#include <cmath>
#include <vector>

namespace Choupo::twoLiquidBubble {

namespace {

//  The liquid phase whose activity model prices the row, and the components
//  present in it.  Null when the question cannot be put to this package.
struct Asked
{
    const Phase* liquid = nullptr;
    std::vector<std::size_t> act;
};

Asked ask(const ThermoPackage& thermo, const sVector& x)
{
    Asked a;
    if (!thermo.hasActivity() || thermo.hasReactiveEquilibrium()) return a;
    if (thermo.vleWorld() == "phiPhi") return a;
    const auto liq = thermo.phasesOfType("liquid");
    if (liq.empty()) return a;
    for (std::size_t i = 0; i < x.size(); ++i) if (x[i] > 0.0) a.act.push_back(i);
    if (a.act.size() < 2) return a;
    a.liquid = &thermo.phase(liq[0]);
    return a;
}

//  The screen of the file header: true = no gap at this T, no test made.
bool screenedOut(const Asked& a, scalar T, std::size_t n)
{
    if (a.act.size() != 2) return false;
    const std::size_t i = a.act[0], j = a.act[1];
    const auto lnG = [&](scalar x1, bool first)
    {
        sVector x(n, 0.0);
        x[i] = x1; x[j] = 1.0 - x1;
        return std::log(a.liquid->activityCoefficients(T, x)[first ? i : j]);
    };
    constexpr scalar dilute = 1.0e-9;
    if (std::abs(lnG(dilute, true)) < lnGammaInfNoGap
        && std::abs(lnG(1.0 - dilute, false)) < lnGammaInfNoGap)
        return true;
    //  ln a_1 against x_1: 2.5 % steps, finer toward the two ends.
    scalar last = -1.0e300;
    const auto rises = [&](scalar x1)
    {
        const scalar v = std::log(x1) + lnG(x1, true);
        const bool up = v > last;
        last = v;
        return up;
    };
    for (scalar e : {1.0e-3, 3.0e-3, 1.0e-2}) if (!rises(e)) return false;
    for (int k = 1; k < 40; ++k) if (!rises(0.025 * k)) return false;
    for (scalar e : {1.0e-2, 3.0e-3, 1.0e-3}) if (!rises(1.0 - e)) return false;
    return true;
}

//  The two liquids of the feed z at T from the incipient composition w.
llSplit::Polished splitAt(const Asked& a, scalar T, const sVector& z, const sVector& w)
{
    const auto g = a.liquid->activityCoefficients(T, z);
    scalar gFeed = 0.0;
    for (std::size_t i : a.act)
        gFeed += z[i] * (std::log(z[i]) + std::log(std::max<scalar>(g[i], 1.0e-300)));
    return llSplit::splitFromIncipientPhase(*a.liquid, *a.liquid, T, z, a.act, w, gFeed, true);
}

//  The first split at the one-liquid answer (T1, x), or not accepted.
llSplit::Polished firstSplit(const Asked& a, scalar T, scalar P, const sVector& x)
{
    llSplit::Polished none;
    if (screenedOut(a, T, x.size())) return none;
    solver::StabilityStarts st;
    st.binaryMidpoints = true;
    st.secondOrder     = true;
    const auto r = solver::michelsenTPD(*a.liquid, T, P / 1.0e5, x,
                                        solver::tmRefusalThreshold, 100, 1.0e-6, st);
    //  `marginal` is a weak instability the caller must confirm: solving the
    //  split is the confirmation.
    if (!(r.unstable || r.marginal) || r.trialY.empty()) return none;
    return splitAt(a, T, x, r.trialY);
}

//  Where x sits between the two liquids: the beta share, from the component
//  whose two mole fractions differ most.  Outside (0, 1) = not between them.
scalar betaShare(const Asked& a, const sVector& x, const llSplit::Polished& s)
{
    std::size_t k = a.act[0];
    for (std::size_t i : a.act)
        if (std::abs(s.xB[i] - s.xA[i]) > std::abs(s.xB[k] - s.xA[k])) k = i;
    return (x[k] - s.xA[k]) / (s.xB[k] - s.xA[k]);
}

sVector midpoint(const llSplit::Polished& s)
{
    sVector m(s.xA.size());
    for (std::size_t i = 0; i < m.size(); ++i) m[i] = 0.5 * (s.xA[i] + s.xB[i]);
    return m;
}

void record(Liquids* out, const llSplit::Polished& s, scalar share, scalar one)
{
    if (!out) return;
    out->two = true;
    out->xAlpha = s.xA;  out->xBeta = s.xB;
    out->betaFraction   = share;
    out->oneLiquidValue = one;
}

} // namespace

BubblePoint::Result temperature(const ThermoPackage& thermo, const sVector& x,
                                scalar P, Liquids* liquids)
{
    if (liquids) *liquids = Liquids{};
    const auto one = BubblePoint::compute(thermo, x, P);
    const Asked a = ask(thermo, x);
    if (!one.converged || !a.liquid) return one;
    try
    {
        AdvisoryFrame walk("boiling point of two liquids: temperature search");
        auto s = firstSplit(a, one.T, P, x);
        if (!s.accepted) return one;

        //  F(T) = T_bubble(x_alpha(T)) - T, by secant; x_alpha moves slowly
        //  with T, so the first step (F alone) is already close.  The split at
        //  the next T starts from the last pair, with a feed midway between
        //  them: x itself may leave the gap on the way.
        BubblePoint::Result b;
        const auto F = [&](scalar T, bool& ok)
        {
            const sVector m = midpoint(s);
            const auto next = splitAt(a, T, m, s.xB);
            ok = next.accepted;
            if (!ok) return scalar(0.0);
            s = next;
            b = BubblePoint::compute(thermo, s.xA, P, T);
            ok = b.converged;
            return b.T - T;
        };
        bool ok = true;
        scalar Ta = one.T, fa = F(Ta, ok);
        if (!ok) return one;
        scalar Tb = Ta + fa;
        for (int it = 0; it < 30 && std::abs(fa) > 1.0e-7; ++it)
        {
            const scalar fb = F(Tb, ok);
            if (!ok) return one;
            const scalar slope = (Tb != Ta) ? (fb - fa) / (Tb - Ta) : -1.0;
            Ta = Tb; fa = fb;
            Tb = Ta - fa / ((slope < -0.05) ? slope : -1.0);
        }
        const scalar share = betaShare(a, x, s);
        if (std::abs(fa) > 1.0e-7 || !(share > 0.0 && share < 1.0)) return one;
        record(liquids, s, share, one.T);
        b.iterations += one.iterations;
        return b;
    }
    catch (const std::exception&)
    {
        rethrowHardRefusal();
        return one;             // the split could not be priced: one liquid, as asked
    }
}

BubblePoint::PressureResult pressure(const ThermoPackage& thermo, const sVector& x,
                                     scalar T, scalar P_start, Liquids* liquids)
{
    if (liquids) *liquids = Liquids{};
    const auto one = BubblePoint::pressure(thermo, x, T, P_start);
    const Asked a = ask(thermo, x);
    if (!one.converged || one.belowFloor || !a.liquid) return one;
    try
    {
        const auto s = firstSplit(a, T, one.P, x);
        if (!s.accepted) return one;
        const auto b = BubblePoint::pressure(thermo, s.xA, T, one.P);
        if (!b.converged || b.belowFloor) return one;
        record(liquids, s, betaShare(a, x, s), one.P);
        return b;
    }
    catch (const std::exception&)
    {
        rethrowHardRefusal();
        return one;
    }
}

} // namespace Choupo::twoLiquidBubble
