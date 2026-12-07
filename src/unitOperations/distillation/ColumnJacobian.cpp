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
    The closed-form pair of a column's Newton, one builder (C566 S9a); see
    ColumnJacobian.H.
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/ColumnJacobian.H"

#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <iostream>
#include <stdexcept>
#include <string>
#include <utility>

namespace Choupo::columnJacobian {

namespace {
//  A GATE'S SABOTAGE, never a setting: a wrong factor on the nu_i/x_i terms, said aloud once.
scalar sabotageFactor()
{
    static const scalar f = []
    {
        const char* e = std::getenv("CHOUPO_COLUMN_LNQ_SABOTAGE");
        if (!(e && std::string(e) == "1")) return 1.0;
        std::cout << "  [solver] SABOTAGED closed-form ln x term (CHOUPO_COLUMN_LNQ_SABOTAGE=1:"
                     " the nu_i/x_i terms times 1.02, a gate's planted wrong factor; this run"
                     " is not a result)\n";
        return 1.02;
    }();
    return f;
}
}  // namespace

void lnQClosedForm(const LnQProblem& p, const sVector& xj, std::size_t row, std::size_t col0,
                   std::vector<sVector>& J)
{
    const sVector& nu = *p.nu;
    const std::size_t n = p.n;
    const scalar f = sabotageFactor();
    const scalar last = (nu[n-1] != 0.0 && xj[n-1] > 0.0) ? f * nu[n-1] / xj[n-1] : 0.0;
    for (std::size_t i = 0; i + 1 < n; ++i)
        J[row][col0 + i] += ((nu[i] != 0.0 && xj[i] > 0.0) ? f * nu[i] / xj[i] : 0.0) - last;
}

ClosedFormPair lnQPair(const LnQProblem& p,
                       std::function<sVector(const sVector&)> smooth,
                       std::function<bool()> active,
                       std::function<void(const sVector&, std::size_t, sVector&)> stageX,
                       std::size_t rowBase, std::size_t stride)
{
    ClosedFormPair pr;
    pr.fdResidual = std::move(smooth);
    pr.closedFormJacobian = [p, active = std::move(active), stageX = std::move(stageX),
                             rowBase, stride](const sVector& u, std::vector<sVector>& J)
    {
        if (!active()) return;                               // the row is xi_k
        sVector xj;
        for (std::size_t k = 0; k < p.rxStages->size(); ++k)
        {
            stageX(u, (*p.rxStages)[k], xj);
            lnQClosedForm(p, xj, rowBase + k, (*p.rxStages)[k]*stride, J);
        }
    };
    return pr;
}

void install(solver::NDOptions& opts, const ClosedFormPair& pair)
{
    opts.fdResidual = pair.fdResidual;
    opts.closedFormJacobian = pair.closedFormJacobian;
}

solver::NDOptions clearForPadded(const solver::NDOptions& base)
{
    if (base.fdResidual || base.closedFormJacobian)
        throw std::logic_error("columnJacobian::clearForPadded: the base options carry the"
            " closed-form pair of the equilibrium rows; the padded system has another residual"
            " and is correct only while a reaction and two liquids are refused together");
    solver::NDOptions ob = base;
    ob.fdResidual = nullptr;  ob.closedFormJacobian = nullptr;   // another residual: all finite-difference
    return ob;
}

void lnQAudit(const LnQProblem& p,
              const std::function<sVector(const sVector&)>& full,
              const std::function<sVector(const sVector&)>& smooth,
              const std::function<void(const sVector&, std::vector<sVector>&)>& closed,
              const sVector& u, std::size_t row0, std::size_t stride, const char* tag)
{
    if (!std::getenv("CHOUPO_COLUMN_LNQ_AUDIT")) return;
    const sVector& nu = *p.nu;
    const std::size_t n = p.n;
    const std::vector<std::size_t>& rxStages = *p.rxStages;
    std::vector<sVector> Jc(u.size(), sVector(u.size(), 0.0));
    closed(u, Jc);
    scalar worst = 0.0, worstOwn = 0.0, xMin = 1.0;  long entries = 0;
    for (std::size_t k = 0; k < rxStages.size(); ++k)
    {
        const std::size_t r = row0 + k;
        sVector ref(n, 0.0), mix(n, 0.0);
        scalar rowMax = 0.0;
        for (std::size_t i = 0; i + 1 < n; ++i)
        {
            const std::size_t c = rxStages[k]*stride + i;
            //  the step on the scale of the smaller of the two fractions it moves
            scalar xn = 1.0;
            for (std::size_t m = 0; m + 1 < n; ++m) xn -= u[rxStages[k]*stride + m];
            const scalar h = 1.0e-4 * ((nu[n-1] != 0.0 && xn > 0.0) ? std::min(u[c], xn) : u[c]);
            if (!(h > 0.0)) continue;
            sVector up = u, dn = u;  up[c] += h;  dn[c] -= h;
            ref[i] = (full(up)[r] - full(dn)[r]) / (2.0*h);
            mix[i] = (smooth(up)[r] - smooth(dn)[r]) / (2.0*h) + Jc[r][c];
            rowMax = std::max(rowMax, std::abs(ref[i]));
            xMin = std::min(xMin, u[c]);  ++entries;
        }
        if (!(rowMax > 0.0)) continue;
        for (std::size_t i = 0; i + 1 < n; ++i)
        {
            worst = std::max(worst, std::abs(mix[i] - ref[i]) / rowMax);
            if (nu[i] != 0.0 && ref[i] != 0.0)       // a reacting species: on its own entry
                worstOwn = std::max(worstOwn, std::abs(mix[i] - ref[i]) / std::abs(ref[i]));
        }
    }
    std::cout << "  [audit] " << tag << " equilibrium row, closed-form ln x term + FD of"
                 " the rest against a central difference of the whole row (h = 1e-4 x): "
              << entries << " entries, smallest fraction " << xMin
              << ", max difference " << worst << " of the row's largest entry, "
              << worstOwn << " of a reacting species' own entry\n";
}

}  // namespace Choupo::columnJacobian
