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
-------------------------------------------------------------------------------
Reference
    See QuadraticModel.H.
\*---------------------------------------------------------------------------*/

#include "QuadraticModel.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <stdexcept>

namespace Choupo::solver {

namespace {

constexpr scalar kPivotTol = 1.0e-10;

//  Gaussian elimination with full pivoting; false when the smallest pivot
//  is below kPivotTol of the largest.
bool solveFullPivot(std::vector<sVector> A, sVector b, sVector& x)
{
    const std::size_t N = b.size();
    std::vector<std::size_t> col(N);
    for (std::size_t i = 0; i < N; ++i) col[i] = i;
    scalar big = 0.0, small = 1.0e300;
    for (std::size_t k = 0; k < N; ++k)
    {
        std::size_t pr = k, pc = k;
        scalar mx = 0.0;
        for (std::size_t i = k; i < N; ++i)
            for (std::size_t j = k; j < N; ++j)
                if (std::abs(A[i][j]) > mx) { mx = std::abs(A[i][j]); pr = i; pc = j; }
        if (k == 0) big = mx;
        small = std::min(small, mx);
        if (!(mx > kPivotTol * big) || mx == 0.0) return false;
        std::swap(A[k], A[pr]); std::swap(b[k], b[pr]);
        if (pc != k)
        {
            for (std::size_t i = 0; i < N; ++i) std::swap(A[i][k], A[i][pc]);
            std::swap(col[k], col[pc]);
        }
        for (std::size_t i = k + 1; i < N; ++i)
        {
            const scalar m = A[i][k] / A[k][k];
            for (std::size_t j = k; j < N; ++j) A[i][j] -= m * A[k][j];
            b[i] -= m * b[k];
        }
    }
    sVector z(N);
    for (std::size_t k = N; k-- > 0;)
    {
        scalar s = b[k];
        for (std::size_t j = k + 1; j < N; ++j) s -= A[k][j] * z[j];
        z[k] = s / A[k][k];
    }
    x.assign(N, 0.0);
    for (std::size_t k = 0; k < N; ++k) x[col[k]] = z[k];
    return true;
}

//  Least squares A z = b by Householder QR; false on a small R pivot.
bool solveLS(std::vector<sVector> A, sVector b, sVector& z)
{
    const std::size_t m = A.size(), q = A[0].size();
    scalar rmax = 0.0, rmin = 1.0e300;
    for (std::size_t k = 0; k < q; ++k)
    {
        scalar nrm = 0.0;
        for (std::size_t i = k; i < m; ++i) nrm += A[i][k] * A[i][k];
        nrm = std::sqrt(nrm);
        if (nrm == 0.0) return false;
        const scalar alpha = (A[k][k] > 0.0 ? -nrm : nrm);
        sVector v(m, 0.0);
        for (std::size_t i = k; i < m; ++i) v[i] = A[i][k];
        v[k] -= alpha;
        scalar vv = 0.0;
        for (std::size_t i = k; i < m; ++i) vv += v[i] * v[i];
        if (vv > 0.0)
        {
            for (std::size_t j = k; j < q; ++j)
            {
                scalar s = 0.0;
                for (std::size_t i = k; i < m; ++i) s += v[i] * A[i][j];
                s *= 2.0 / vv;
                for (std::size_t i = k; i < m; ++i) A[i][j] -= s * v[i];
            }
            scalar s = 0.0;
            for (std::size_t i = k; i < m; ++i) s += v[i] * b[i];
            s *= 2.0 / vv;
            for (std::size_t i = k; i < m; ++i) b[i] -= s * v[i];
        }
        const scalar d = std::abs(A[k][k]);
        rmax = std::max(rmax, d); rmin = std::min(rmin, d);
    }
    if (!(rmin > kPivotTol * rmax)) return false;
    z.assign(q, 0.0);
    for (std::size_t k = q; k-- > 0;)
    {
        scalar s = b[k];
        for (std::size_t j = k + 1; j < q; ++j) s -= A[k][j] * z[j];
        z[k] = s / A[k][k];
    }
    return true;
}

} // anonymous namespace

scalar QuadraticModel::eval(const sVector& u) const
{
    scalar v = c;
    for (std::size_t i = 0; i < n; ++i)
    {
        v += g[i] * u[i];
        scalar hu = 0.0;
        for (std::size_t j = 0; j < n; ++j) hu += H[i][j] * u[j];
        v += 0.5 * u[i] * hu;
    }
    return v;
}

std::string QuadraticModel::label() const
{
    switch (kind)
    {
        case Kind::LS:  return "LS " + std::to_string(nPoints);
        case Kind::MFN: return "MFN " + std::to_string(nPoints);
        default:        return "none (" + note + ")";
    }
}

QuadraticModel fitQuadratic(const std::vector<sVector>& U, const sVector& y)
{
    QuadraticModel M;
    const std::size_t p = U.size();
    M.nPoints = static_cast<int>(p);
    M.n = p ? U[0].size() : 0;
    const std::size_t n = M.n;
    const std::size_t q = (n + 1) * (n + 2) / 2;
    if (n == 0 || p < n + 1)
    {
        M.kind = QuadraticModel::Kind::None;
        M.note = std::to_string(p) + " points < " + std::to_string(n + 1);
        return M;
    }
    M.g.assign(n, 0.0);
    M.H.assign(n, sVector(n, 0.0));
    if (p < q)
    {
        //  Minimum-Frobenius-norm: unknowns lambda (p) and (c, g) (n+1).
        const std::size_t N = p + n + 1;
        std::vector<sVector> A(N, sVector(N, 0.0));
        sVector b(N, 0.0);
        for (std::size_t i = 0; i < p; ++i)
        {
            for (std::size_t j = 0; j < p; ++j)
            {
                scalar d = 0.0;
                for (std::size_t k = 0; k < n; ++k) d += U[i][k] * U[j][k];
                A[i][j] = 0.5 * d * d;
            }
            A[i][p] = 1.0; A[p][i] = 1.0;
            for (std::size_t k = 0; k < n; ++k)
            { A[i][p + 1 + k] = U[i][k]; A[p + 1 + k][i] = U[i][k]; }
            b[i] = y[i];
        }
        sVector z;
        if (!solveFullPivot(A, b, z))
        {
            M.kind = QuadraticModel::Kind::Degenerate;
            M.note = "MFN system singular";
            return M;
        }
        M.c = z[p];
        for (std::size_t k = 0; k < n; ++k) M.g[k] = z[p + 1 + k];
        for (std::size_t i = 0; i < n; ++i)
            for (std::size_t j = 0; j < n; ++j)
            {
                scalar s = 0.0;
                for (std::size_t k = 0; k < p; ++k) s += z[k] * U[k][i] * U[k][j];
                M.H[i][j] = s;
            }
        M.kind = QuadraticModel::Kind::MFN;
        return M;
    }
    //  Least squares on 1, u_i, u_i u_j (i <= j); H_ii = 2 a_ii, H_ij = a_ij.
    std::vector<sVector> A(p, sVector(q, 0.0));
    for (std::size_t r = 0; r < p; ++r)
    {
        std::size_t col = 0;
        A[r][col++] = 1.0;
        for (std::size_t i = 0; i < n; ++i) A[r][col++] = U[r][i];
        for (std::size_t i = 0; i < n; ++i)
            for (std::size_t j = i; j < n; ++j) A[r][col++] = U[r][i] * U[r][j];
    }
    sVector z;
    if (!solveLS(A, y, z))
    {
        M.kind = QuadraticModel::Kind::Degenerate;
        M.note = "LS pivot below 1e-10";
        return M;
    }
    std::size_t col = 0;
    M.c = z[col++];
    for (std::size_t i = 0; i < n; ++i) M.g[i] = z[col++];
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = i; j < n; ++j)
        {
            const scalar a = z[col++];
            if (i == j) M.H[i][i] = 2.0 * a;
            else { M.H[i][j] = a; M.H[j][i] = a; }
        }
    M.kind = QuadraticModel::Kind::LS;
    return M;
}

scalar verifyQuadraticModel(int verbosity)
{
    //  A deterministic pseudo-random sequence (LCG), the same on every run.
    unsigned long long s = 12345ULL;
    auto rnd = [&]() {
        s = s * 6364136223846793005ULL + 1442695040888963407ULL;
        return static_cast<scalar>((s >> 11) & 0xFFFFFFFFFFFFFULL) / 4503599627370496.0 * 2.0 - 1.0;
    };
    scalar worst = 0.0;
    for (std::size_t n : {std::size_t(2), std::size_t(3)})
    {
        //  f(u) = 3 - 2 u0 + 0.5 u1 + 4 u0^2 - u0 u1 + 1.5 u1^2 (+ u2 terms for n = 3)
        auto f = [&](const sVector& u) {
            scalar v = 3.0 - 2.0 * u[0] + 0.5 * u[1] + 4.0 * u[0] * u[0]
                     - u[0] * u[1] + 1.5 * u[1] * u[1];
            if (u.size() > 2) v += 0.7 * u[2] - 2.0 * u[2] * u[2] + 0.3 * u[0] * u[2];
            return v;
        };
        const std::size_t q = (n + 1) * (n + 2) / 2;
        std::vector<sVector> U;
        sVector y;
        for (std::size_t k = 0; k < 2 * q; ++k)
        {
            sVector u(n);
            for (auto& ui : u) ui = 2.0 * rnd();
            U.push_back(u); y.push_back(f(u));
        }
        const QuadraticModel M = fitQuadratic(U, y);
        if (M.kind != QuadraticModel::Kind::LS)
            throw std::runtime_error("verifyQuadraticModel FAILED: LS not built (" + M.label() + ")");
        scalar err = 0.0;
        for (int k = 0; k < 6; ++k)
        {
            sVector u(n);
            for (auto& ui : u) ui = 2.0 * rnd();
            err = std::max(err, std::abs(M.eval(u) - f(u)));
        }
        //  MFN on q-1 points reproduces its data.
        std::vector<sVector> U2(U.begin(), U.begin() + (q - 1));
        sVector y2(y.begin(), y.begin() + (q - 1));
        const QuadraticModel F = fitQuadratic(U2, y2);
        if (F.kind != QuadraticModel::Kind::MFN)
            throw std::runtime_error("verifyQuadraticModel FAILED: MFN not built (" + F.label() + ")");
        scalar errF = 0.0;
        for (std::size_t k = 0; k < U2.size(); ++k)
            errF = std::max(errF, std::abs(F.eval(U2[k]) - y2[k]));
        if (verbosity >= 3)
            std::cout << "  [verifyQuadratic] n = " << n << "  LS " << U.size()
                      << " points: max error at 6 random points " << std::scientific
                      << std::setprecision(2) << err << ";  MFN " << U2.size()
                      << " points: max data error " << errF << "\n";
        if (!(err < 1.0e-10) || !(errF < 1.0e-9))
            throw std::runtime_error("verifyQuadraticModel FAILED: LS error "
                + std::to_string(err) + ", MFN data error " + std::to_string(errF));
        worst = std::max(worst, std::max(err, errF));
    }
    return worst;
}

} // namespace Choupo::solver
