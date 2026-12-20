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
Class
    Choupo::solver::RowSecant

Description
    A Hessian of the Lagrangian assembled row by row:
        W = sigma H_f + sum_j lambda_j H_j ,
    each H a symmetric rank-one secant (SR1; Nocedal & Wright, Numerical
    Optimization, 2nd ed., eq. 6.24 with the skip test 6.26) of ONE function,
    built from that function's own gradient differences.

    Why not one damped BFGS on grad L (DampedBFGS.H): there the pair
    y = grad L(x+) - grad L(x) carries the multipliers of the moment, and the
    matrix is forced positive definite although W is indefinite whenever a
    constraint's curvature enters with its sign.  Here a row's H does not depend
    on the multipliers, may be indefinite (Algorithm IC repairs the inertia of
    the KKT matrix), and a LINEAR row is found by measurement: its gradient
    never changes, every update is skipped and it holds no matrix at all.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <vector>

namespace Choupo::solver
{

class RowSecant
{
public:
    using Matrix = std::vector<sVector>;

    explicit RowSecant(std::size_t n) : n_(n) {}

    //  The new iterate with its objective gradient and constraint Jacobian
    //  (rows), the weights of this iteration; returns W.
    Matrix update(const sVector& x, const sVector& gradF, const Matrix& J,
                  scalar sigma, const sVector& lambda)
    {
        const std::size_t n = n_, m = J.size();
        if (H_.size() != m + 1) H_.assign(m + 1, Matrix());
        if (hasPrev_ && prevJ_.size() == m)
        {
            sVector s(n);
            scalar ss = 0.0;
            for (std::size_t i = 0; i < n; ++i) { s[i] = x[i] - prevX_[i]; ss += s[i] * s[i]; }
            if (ss > 0.0)
                for (std::size_t k = 0; k <= m; ++k)
                    one(H_[k], s, ss, k < m ? J[k] : gradF, k < m ? prevJ_[k] : prevGradF_);
        }
        prevX_ = x;  prevGradF_ = gradF;  prevJ_ = J;
        hasPrev_ = true;

        Matrix W(n, sVector(n, 0.0));
        for (std::size_t k = 0; k <= m; ++k)
        {
            if (H_[k].empty()) continue;
            const scalar w = k < m ? (k < lambda.size() ? lambda[k] : 0.0) : sigma;
            if (w == 0.0) continue;
            for (std::size_t i = 0; i < n; ++i)
                for (std::size_t c = 0; c < n; ++c) W[i][c] += w * H_[k][i][c];
        }
        return W;
    }

    int updates() const { return updates_; }
    int skipped() const { return skipped_; }
    //  Functions that showed a changing gradient (the objective counted).
    std::size_t curvedRows() const
    { std::size_t c = 0; for (const Matrix& h : H_) c += h.empty() ? 0 : 1; return c; }

private:
    void one(Matrix& H, const sVector& s, scalar ss, const sVector& g1, const sVector& g0)
    {
        const std::size_t n = n_;
        sVector v(n);                               //- y - H s
        scalar vv = 0.0, sv = 0.0, gg = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            v[i] = g1[i] - g0[i];
            gg = std::max(gg, std::max(std::abs(g1[i]), std::abs(g0[i])));
            if (!H.empty()) for (std::size_t c = 0; c < n; ++c) v[i] -= H[i][c] * s[c];
        }
        for (std::size_t i = 0; i < n; ++i) { vv += v[i] * v[i]; sv += s[i] * v[i]; }
        //  The secant already holds to the round-off of the gradient: a linear row, or nothing to learn.
        if (!(std::sqrt(vv) > kRoundOff * gg)) return;
        //  N&W (6.26): skip when s'(y - H s) is small against |s| |y - H s|.
        if (!(std::abs(sv) >= kSkip * std::sqrt(ss * vv)) || !std::isfinite(sv)) { ++skipped_; return; }
        if (H.empty()) H.assign(n, sVector(n, 0.0));
        for (std::size_t i = 0; i < n; ++i)
            for (std::size_t c = 0; c < n; ++c) H[i][c] += v[i] * v[c] / sv;
        ++updates_;
    }

    static constexpr scalar kSkip = 1.0e-8;         //- r of N&W (6.26)
    static constexpr scalar kRoundOff = 1.0e-12;    //- a gradient difference below this fraction of the gradient is zero
    std::size_t n_;
    std::vector<Matrix> H_;                         //- one per row, then the objective; empty = zero
    sVector prevX_, prevGradF_;
    Matrix  prevJ_;
    bool hasPrev_ = false;
    int updates_ = 0, skipped_ = 0;
};

} // namespace Choupo::solver
