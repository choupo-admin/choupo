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
    The unknown/row map of the column's Newton (C566 S5).  See ColumnLayout.H.
\*---------------------------------------------------------------------------*/

#include "ColumnLayout.H"

#include <algorithm>
#include <limits>
#include <string>

namespace Choupo::columnLayout {

void Layout::unpackStage(const sVector& u, std::size_t j, sVector& x, scalar& T) const
{
    const std::size_t s = stride();
    x.assign(n, 0.0);
    scalar sum = 0.0;
    for (std::size_t i = 0; i + 1 < n; ++i) { x[i] = u[j*s + i]; sum += x[i]; }
    x[n-1] = 1.0 - sum;
    T = u[j*s + (n-1)];
}

void Layout::unpackStage(const sVector& u, std::size_t j, sVector& x, scalar& T,
                         scalar& V, scalar& L) const
{
    unpackStage(u, j, x, T);
    const std::size_t s = stride();
    V = u[j*s + n];
    L = u[j*s + n + 1];
}

void Layout::packStage(sVector& u, std::size_t j, const sVector& x, scalar T) const
{
    const std::size_t s = stride();
    for (std::size_t i = 0; i + 1 < n; ++i) u[j*s + i] = x[i];
    u[j*s + (n-1)] = T;
}

void Layout::box(sVector& lower, sVector& upper, scalar tsMin, scalar tsMax,
                 const sVector& Tref) const
{
    constexpr scalar inf = std::numeric_limits<scalar>::infinity();
    const std::size_t s = stride();
    lower.assign(size(), -inf);
    upper.assign(size(),  inf);
    for (std::size_t j = 0; j < N; ++j)
    {
        for (std::size_t i = 0; i + 1 < n; ++i)
        { lower[j*s + i] = 0.0; upper[j*s + i] = 1.0; }
        if (tsMax > 0.0)
        {
            lower[j*s + (n-1)] = std::min(0.5 * tsMin, 0.9 * Tref[j]);
            upper[j*s + (n-1)] = std::max(1.2 * tsMax, 1.1 * Tref[j]);
        }
        if (kind == Kind::full)
        {
            lower[j*s + n]   = 0.0;               // V_j
            lower[j*s + n+1] = 0.0;               // L_j
        }
    }
    if (kind == Kind::full && distillateUnknown) lower[distillateOffset()] = 0.0;
    if (nDecanter > 0)
    {
        const std::size_t o = decanterOffset();
        lower[o] = 1.0e-6;
        lower[o + 1] = 0.0;  upper[o + 1] = 1.0;
        for (std::size_t k = 2; k < nDecanter; ++k) { lower[o + k] = 0.0; upper[o + k] = 1.0; }
    }
}

void Layout::typX(sVector& typ, scalar flowScale, scalar Rseed) const
{
    const std::size_t s = stride();
    typ.assign(size(), 1.0);
    for (std::size_t j = 0; j < N; ++j)
    {
        for (std::size_t i = 0; i + 1 < n; ++i) typ[j*s + i] = 0.1;
        typ[j*s + (n-1)] = 300.0;
    }
    for (std::size_t k = 0; k < nExtents; ++k) typ[extentsOffset() + k] = flowScale;
    if (nDecanter > 0)
    {
        const std::size_t o = decanterOffset();
        typ[o] = std::max<scalar>(Rseed, 1.0);
        typ[o + 1] = 0.5;
        for (std::size_t k = 2; k < nDecanter; ++k) typ[o + k] = 0.1;
    }
}

std::string Layout::stageWord(std::size_t j) const
{
    std::string s = "stage " + std::to_string(j + 1);
    if (j == 0)                          s += (partialCondenser ? " (the partial condenser)" : " (the top tray)");
    else if (j + 1 == N)                 s += " (the reboiler)";
    else if (static_cast<int>(j) == feedStage) s += " (the feed stage)";
    return s;
}

std::string Layout::compName(std::size_t i) const
{
    static const std::string unnamed = "a component";
    return i < comp.size() ? comp[i] : unnamed;
}

std::string Layout::rowName(std::size_t r) const
{
    const std::size_t s = stride();
    const std::size_t main = N * s;
    if (r >= main)
    {
        std::size_t k = r - main;
        if (k < nExtents)
            return "the chemical equilibrium of reaction " + std::to_string(k + 1) + " (K_a)";
        k -= nExtents;
        if (kind == Kind::full && distillateUnknown)
        {
            if (k == 0) return "the overall material balance that fixes the distillate rate";
            --k;
        }
        if (nDecanter > 0 && k < nDecanter)
        {
            if (k < n)       return "the iso-activity of " + compName(k) + " between the decanter's two layers";
            if (k + 1 < 2*n) return "the lever (condensate split) row of " + compName(k - n) + " at the decanter";
            return "the decanter's reflux-layer row (R, w)";
        }
        return "a row beyond the stages (row " + std::to_string(r - main) + ")";
    }
    const std::size_t j = r / s, i = r % s;
    if (i >= blockSize)
        return "the liquid-split row " + std::to_string(i - blockSize + 1) + " of " + stageWord(j);
    if (i + 1 < n)
        return "the material balance of " + compName(i) + " on " + stageWord(j);
    if (i + 1 == n)
        return "the summation sum(y) = 1 of " + stageWord(j) + " (its bubble point, which fixes the stage temperature)";
    if (kind == Kind::full && i == n)
        return j == 0 ? std::string("the vapour link of the top stage to the condenser, V1 = (R + 1) D")
                      : "the total flow balance of " + stageWord(j);
    if (kind == Kind::full && i == n + 1)
    {
        if (j == 0)       return partialCondenser ? std::string("the reflux (or boil-up) specification")
                                                  : std::string("the energy balance of the condenser and top tray");
        if (j + 1 == N)   return "the bottoms-rate specification of " + stageWord(j);
        return "the energy balance of " + stageWord(j);
    }
    return "an equation of " + stageWord(j);
}

std::string Layout::unknownName(std::size_t c) const
{
    const std::size_t s = stride();
    const std::size_t main = N * s;
    if (c >= main)
    {
        std::size_t k = c - main;
        if (k < nExtents) return "the molar extent of reaction " + std::to_string(k + 1);
        k -= nExtents;
        if (kind == Kind::full && distillateUnknown)
        {
            if (k == 0) return "the distillate rate D";
            --k;
        }
        if (nDecanter > 0 && k < nDecanter)
        {
            if (k == 0) return "the reflux ratio R of the decanter";
            if (k == 1) return "the organic fraction w of the decanter's condensate";
            if (k < 2 + (n - 1)) return "the mole fraction of " + compName(k - 2) + " in the decanter's organic layer";
            return "the mole fraction of " + compName(k - 2 - (n - 1)) + " in the decanter's aqueous layer";
        }
        return "an unknown beyond the stages (column " + std::to_string(c - main) + ")";
    }
    const std::size_t j = c / s, i = c % s;
    if (i >= blockSize)
    {
        const std::size_t m = i - blockSize;
        if (m + 1 < n) return "the mole fraction of " + compName(m) + " in the second liquid of " + stageWord(j);
        return "the phase fraction beta of the second liquid of " + stageWord(j);
    }
    if (i + 1 < n) return "the mole fraction of " + compName(i) + " on " + stageWord(j);
    if (i + 1 == n) return "the temperature of " + stageWord(j);
    if (kind == Kind::full && i == n) return "the vapour flow leaving " + stageWord(j);
    if (kind == Kind::full && i == n + 1) return "the liquid flow leaving " + stageWord(j);
    return "an unknown of " + stageWord(j);
}

} // namespace Choupo::columnLayout
