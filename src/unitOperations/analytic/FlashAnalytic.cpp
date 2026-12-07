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
Description
    Choupo::analytic::FlashAnalytic -- see FlashAnalytic.H.  PROVISIONAL.
\*---------------------------------------------------------------------------*/

#include "unitOperations/analytic/FlashAnalytic.H"

#include <algorithm>
#include <cmath>
#include <exception>

namespace Choupo::analytic
{

bool FlashAnalytic::describes(const FlashSolution& sol, const FlashOptions& opts,
                              bool reactivePackage, std::string& why)
{
    if (opts.phaseSet != PhaseSet::VL) { why = "phase set is not VL"; return false; }
    if (reactivePackage) { why = "reactive package (speciation is state)"; return false; }
    if (sol.threePhase || sol.liquidLiquid || sol.sleBranch
        || !sol.solidFlows.empty())
    { why = "three-phase, liquid-liquid or solid branch"; return false; }
    if (!sol.converged) { why = "the flash did not converge"; return false; }
    if (sol.regime != "two-phase")
    { why = "regime is \"" + sol.regime + "\", not two-phase"; return false; }
    if (!(sol.V_over_F > 0.0 && sol.V_over_F < 1.0))
    { why = "vapour fraction on a bound"; return false; }
    return true;
}

FlashAnalytic::FlashAnalytic(const FlashInput& in, const FlashSolution& sol,
                             const ThermoPackage& thermo)
    : thermo_(thermo), n_(thermo.n())
{
    const std::size_t n = n_;
    auto name = [&](std::size_t i) { return thermo.comp(i).name(); };
    for (std::size_t i = 0; i < n; ++i)
        vars_.push_back({"liquid[" + name(i) + "]", VarKind::State, false,
                         0.0, in.F, in.F * (1.0 - sol.V_over_F), "kmol/s"});
    for (std::size_t i = 0; i < n; ++i)
        vars_.push_back({"vapour[" + name(i) + "]", VarKind::State, false,
                         0.0, in.F, in.F * sol.V_over_F, "kmol/s"});
    for (std::size_t i = 0; i < n; ++i)
        vars_.push_back({"feed.F[" + name(i) + "]", VarKind::Inlet, false,
                         0.0, in.F, in.F * in.z[i], "kmol/s"});
    vars_.push_back({"T", VarKind::Design, false, 0.0, 0.0, in.T, "K"});
    vars_.push_back({"P", VarKind::Design, false, 0.0, 0.0, in.P, "Pa"});
    for (std::size_t i = 0; i < n; ++i)
        rows_.push_back({"component balance " + name(i), "material", in.F});
    for (std::size_t i = 0; i < n; ++i)
        rows_.push_back({"equilibrium " + name(i), "equilibrium", 1.0});

    v0_.assign(3 * n + 2, 0.0);
    const scalar V = in.F * sol.V_over_F, L = in.F - V;
    for (std::size_t i = 0; i < n; ++i)
    {
        v0_[i]         = L * sol.x[i];
        v0_[n + i]     = V * sol.y[i];
        v0_[2 * n + i] = in.F * in.z[i];
        if (in.z[i] > 0.0) ++nActive_;
    }
    v0_[3 * n]     = in.T;
    v0_[3 * n + 1] = in.P;
    regime_ = "VL two-phase, " + std::to_string(n) + " components, "
            + std::to_string(nActive_) + " present";
}

Status FlashAnalytic::residual(const sVector& v, sVector& r) const
{
    const std::size_t n = n_;
    ++calls_;
    scalar L = 0.0, V = 0.0;
    for (std::size_t i = 0; i < n; ++i) { L += v[i]; V += v[n + i]; }
    if (!(L > 0.0) || !(V > 0.0)) return Status::leftRegime;
    sVector x(n), y(n);
    for (std::size_t i = 0; i < n; ++i)
    {
        if (v[i] < 0.0 || v[n + i] < 0.0) return Status::leftRegime;
        x[i] = v[i] / L;
        y[i] = v[n + i] / V;
    }
    sVector K;
    try { K = thermo_.Kvec(v[3 * n], v[3 * n + 1], x, y); }
    catch (const std::exception&) { return Status::cannotPrice; }
    r.assign(2 * n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        r[i]     = v[2 * n + i] - v[i] - v[n + i];
        r[n + i] = y[i] - K[i] * x[i];
    }
    return Status::ok;
}

Derivative FlashAnalytic::derivativeOf(std::size_t col) const
{
    return (col >= 2 * n_ && col < 3 * n_) ? Derivative::analytic
                                           : Derivative::finiteDifference;
}

Status FlashAnalytic::jacobian(const sVector& v, unsigned blocks,
                               std::vector<Entry>& J) const
{
    const std::size_t n = n_;
    J.clear();
    auto fdColumn = [&](std::size_t col, scalar h) -> Status
    {
        //  central, or forward when the backward step would leave the
        //  non-negative orthant of an amount
        sVector vp = v, vm = v, rp, rm, r0;
        const bool amount = col < 2 * n;
        const bool oneSided = amount && v[col] - h < 0.0;
        vp[col] += h;
        vm[col] -= h;
        Status s = residual(vp, rp);
        if (s != Status::ok) return s;
        if (oneSided) s = residual(v, rm);
        else          s = residual(vm, rm);
        if (s != Status::ok) return s;
        const scalar den = oneSided ? h : 2.0 * h;
        for (std::size_t i = n; i < 2 * n; ++i)
            J.push_back({i, col, (rp[i] - rm[i]) / den});
        return Status::ok;
    };
    if (blocks & StateBlock)
    {
        for (std::size_t i = 0; i < n; ++i)
        {
            J.push_back({i, i, -1.0});
            J.push_back({i, n + i, -1.0});
        }
        for (std::size_t j = 0; j < 2 * n; ++j)
        {
            const scalar h = 1.0e-6 * std::max(std::abs(v[j]), 1.0e-3 * vars_[j].typical + 1e-30);
            Status s = fdColumn(j, h);
            if (s != Status::ok) return s;
        }
    }
    if (blocks & InletBlock)
        for (std::size_t i = 0; i < n; ++i) J.push_back({i, 2 * n + i, 1.0});
    if (blocks & DesignBlock)
        for (std::size_t j = 3 * n; j < 3 * n + 2; ++j)
        {
            Status s = fdColumn(j, 1.0e-6 * std::abs(v[j]));
            if (s != Status::ok) return s;
        }
    return Status::ok;
}

Status FlashAnalytic::outlet(const sVector& v, sVector& o) const
{
    const std::size_t n = n_;
    o.assign(2 * (n + 2), 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        o[i]         = v[i];
        o[n + 2 + i] = v[n + i];
    }
    o[n]         = o[2 * n + 2]     = v[3 * n];
    o[n + 1]     = o[2 * n + 3]     = v[3 * n + 1];
    return Status::ok;
}

Status FlashAnalytic::outletJacobian(const sVector&, std::vector<Entry>& G) const
{
    const std::size_t n = n_;
    G.clear();
    for (std::size_t i = 0; i < n; ++i)
    {
        G.push_back({i, i, 1.0});
        G.push_back({n + 2 + i, n + i, 1.0});
    }
    for (std::size_t k = 0; k < 2; ++k)
    {
        G.push_back({n + k, 3 * n + k, 1.0});
        G.push_back({2 * n + 2 + k, 3 * n + k, 1.0});
    }
    return Status::ok;
}

std::vector<Port> FlashAnalytic::inlets() const
{
    Port p;
    p.stream = "feed";
    p.first  = 2 * n_;
    p.n      = n_;     // the components; the feed T, P are not columns here
    p.sensitivitiesAvailable = nActive_ > 1;
    if (!p.sensitivitiesAvailable)
        p.whyNot = "single-component stream: fixed by its vaporFraction pin, "
                   "not by (T, P) (settled-contracts.md, A STREAM IS FIXED BY "
                   "TWO VARIABLES)";
    return {p};
}

std::vector<Port> FlashAnalytic::outlets() const
{
    Port l, g;
    l.stream = "liquid"; l.first = 0;      l.n = n_ + 2;
    g.stream = "vapour"; g.first = n_ + 2; g.n = n_ + 2;
    if (nActive_ <= 1)
    {
        l.sensitivitiesAvailable = g.sensitivitiesAvailable = false;
        l.whyNot = g.whyNot =
            "single-component two-phase outlet is fixed by its vaporFraction "
            "pin, not by (T, P) (settled-contracts.md, A STREAM IS FIXED BY "
            "TWO VARIABLES)";
    }
    return {l, g};
}

} // namespace Choupo::analytic
