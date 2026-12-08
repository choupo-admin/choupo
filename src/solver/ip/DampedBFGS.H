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
    Choupo::solver::DampedBFGS

Description
    The damped BFGS approximation of the Hessian of the Lagrangian
    sigma f + lambda' c (Powell 1978; Nocedal & Wright 2006, Procedure
    18.2), kept positive definite, first scaled by y'y / y's (N&W eq. 6.20),
    updated once per iterate from gradients the caller already has.  Moved
    here from the outer interior-point adapter (OptimizationDriverIP.cpp) by
    C587 S-B4a so that `method interiorPoint;` and `method
    columnRelaxation;` share ONE home; the arithmetic is the adapter's,
    statement for statement.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <cmath>
#include <cstddef>
#include <vector>

namespace Choupo::solver
{

class DampedBFGS
{
public:
    using Matrix = std::vector<sVector>;

    explicit DampedBFGS(std::size_t n) : n_(n), B_(n, sVector(n, 0.0))
    {
        for (std::size_t i = 0; i < n; ++i) B_[i][i] = 1.0;
    }

    //  The new iterate x with its objective gradient and constraint Jacobian
    //  (rows), the weights of this iteration; returns the approximation.
    const Matrix& update(const sVector& x, const sVector& gradF, const Matrix& J,
                         scalar sigma, const sVector& lambda)
    {
        const std::size_t n = n_;
        auto gradL = [&](const sVector& gF, const Matrix& JJ)
        {
            sVector g(n);
            for (std::size_t i = 0; i < n; ++i) g[i] = sigma * gF[i];
            for (std::size_t j = 0; j < JJ.size() && j < lambda.size(); ++j)
                for (std::size_t i = 0; i < n; ++i) g[i] += lambda[j] * JJ[j][i];
            return g;
        };
        auto dot = [](const sVector& a, const sVector& b)
        { scalar v = 0.0; for (std::size_t i = 0; i < a.size(); ++i) v += a[i] * b[i]; return v; };
        auto times = [&](const sVector& v)
        {
            sVector r(n, 0.0);
            for (std::size_t i = 0; i < n; ++i) r[i] = dot(B_[i], v);
            return r;
        };

        if (hasPrev_)
        {
            sVector s(n), y(n);
            const sVector g1 = gradL(gradF, J), g0 = gradL(prevGradF_, prevJ_);
            for (std::size_t i = 0; i < n; ++i) { s[i] = x[i] - prevX_[i]; y[i] = g1[i] - g0[i]; }
            const scalar ss = dot(s, s);
            if (ss > 0.0)
            {
                scalar sy = dot(s, y);
                if (!scaled_ && sy > 0.0)       //- N&W eq. 6.20, once, before the first update
                {
                    const scalar gamma = dot(y, y) / sy;
                    for (std::size_t i = 0; i < n; ++i)
                        for (std::size_t k = 0; k < n; ++k) B_[i][k] = (i == k) ? gamma : 0.0;
                    scaled_ = true;
                }
                const sVector Bs = times(s);
                const scalar sBs = dot(s, Bs);
                const scalar theta = (sy >= 0.2 * sBs) ? 1.0 : 0.8 * sBs / (sBs - sy);
                sVector r(n);
                for (std::size_t i = 0; i < n; ++i) r[i] = theta * y[i] + (1.0 - theta) * Bs[i];
                const scalar sr = dot(s, r);
                if (sBs > 0.0 && sr > 1.0e-12 * std::sqrt(ss * dot(r, r)) && std::isfinite(sr))
                {
                    for (std::size_t i = 0; i < n; ++i)
                        for (std::size_t k = 0; k < n; ++k)
                            B_[i][k] += r[i] * r[k] / sr - Bs[i] * Bs[k] / sBs;
                    ++updates_;
                    if (theta < 1.0) ++damped_;
                }
                else ++skipped_;
            }
        }
        prevX_ = x;  prevGradF_ = gradF;  prevJ_ = J;
        hasPrev_ = true;
        return B_;
    }

    int updates() const { return updates_; }
    int damped()  const { return damped_; }
    int skipped() const { return skipped_; }

private:
    std::size_t n_;
    Matrix  B_;
    sVector prevX_, prevGradF_;
    Matrix  prevJ_;
    bool hasPrev_ = false, scaled_ = false;
    int updates_ = 0, damped_ = 0, skipped_ = 0;
};

} // namespace Choupo::solver
