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
    Implementation of PackedSection.H: block-tridiagonal Newton, block size
    3 n_s, dense LU with partial pivoting inside each block.
\*---------------------------------------------------------------------------*/

#include "PackedSection.H"

#include <algorithm>
#include <cmath>

namespace Choupo
{
namespace packed
{

namespace
{

typedef std::vector<double> Mat;   // row-major

// Solve A X = B in place (A n x n, B n x nrhs); A is destroyed.  False if singular.
bool denseSolve(Mat& A, Mat& B, int n, int nrhs)
{
    for (int c = 0; c < n; ++c)
    {
        int p = c;
        for (int r = c + 1; r < n; ++r)
        {
            if (std::fabs(A[r*n + c]) > std::fabs(A[p*n + c])) p = r;
        }
        if (A[p*n + c] == 0.0) return false;
        if (p != c)
        {
            for (int j = 0; j < n; ++j) std::swap(A[p*n + j], A[c*n + j]);
            for (int j = 0; j < nrhs; ++j) std::swap(B[p*nrhs + j], B[c*nrhs + j]);
        }
        for (int r = c + 1; r < n; ++r)
        {
            const double f = A[r*n + c]/A[c*n + c];
            if (f == 0.0) continue;
            for (int j = c; j < n; ++j) A[r*n + j] -= f*A[c*n + j];
            for (int j = 0; j < nrhs; ++j) B[r*nrhs + j] -= f*B[c*nrhs + j];
        }
    }
    for (int c = n - 1; c >= 0; --c)
    {
        for (int j = 0; j < nrhs; ++j)
        {
            double s = B[c*nrhs + j];
            for (int q = c + 1; q < n; ++q) s -= A[c*n + q]*B[q*nrhs + j];
            B[c*nrhs + j] = s/A[c*n + c];
        }
    }
    return true;
}

struct Section
{
    const SectionInput& in;
    int M, n, B;
    double Gt0, Lt0;

    explicit Section(const SectionInput& i)
    : in(i), M(i.nCells), n(i.nSpecies), B(3*i.nSpecies), Gt0(i.gasInert), Lt0(i.liquidInert)
    {
        for (int s = 0; s < n; ++s) { Gt0 += i.gasInlet[s]; Lt0 += i.liquidInlet[s]; }
    }

    int iG(int k, int s) const { return k*B + s; }
    int iL(int k, int s) const { return k*B + n + s; }
    int iW(int k, int s) const { return k*B + 2*n + s; }

    // flows on the gas face above cell k (G of cell k+1, or the inlet) and the liquid face above it
    const double* gasFace(const std::vector<double>& x, int k) const
    {
        return (k + 1 < M) ? &x[iG(k + 1, 0)] : in.gasInlet.data();
    }
    const double* liqFace(const std::vector<double>& x, int k) const
    {
        return (k > 0) ? &x[iL(k - 1, 0)] : in.liquidInlet.data();
    }
    double gasTotal(const double* g) const
    {
        if (in.dilute) return Gt0;
        double t = in.gasInert;
        for (int s = 0; s < n; ++s) t += g[s];
        return t;
    }
    double liqTotal(const double* l) const
    {
        if (in.dilute) return Lt0;
        double t = in.liquidInert;
        for (int s = 0; s < n; ++s) t += l[s];
        return t;
    }
    // d(flow_s/total)/d(flow_j)
    double dfrac(const double* f, double total, int s, int j) const
    {
        const double d = (s == j) ? 1.0/total : 0.0;
        return in.dilute ? d : d - f[s]/(total*total);
    }
    double Ky(int k, int s) const
    {
        const int q = k*n + s;
        const double dr = in.drift.empty() ? 1.0 : in.drift[q];
        return 1.0/(1.0/(in.ky[q]*dr) + in.m[q]/in.kx[q]);
    }

    void averages(const std::vector<double>& x, int k, std::vector<double>& yb,
                  std::vector<double>& xb) const
    {
        const double* gu = gasFace(x, k);
        const double* gl = &x[iG(k, 0)];
        const double* lu = liqFace(x, k);
        const double* ll = &x[iL(k, 0)];
        const double Gu = gasTotal(gu), Gl = gasTotal(gl), Lu = liqTotal(lu), Ll = liqTotal(ll);
        for (int s = 0; s < n; ++s)
        {
            yb[s] = 0.5*(gu[s]/Gu + gl[s]/Gl);
            xb[s] = 0.5*(lu[s]/Lu + ll[s]/Ll);
        }
    }

    void residual(const std::vector<double>& x, std::vector<double>& F) const
    {
        std::vector<double> yb(n), xb(n);
        for (int k = 0; k < M; ++k)
        {
            const double* gu = gasFace(x, k);
            const double* lu = liqFace(x, k);
            averages(x, k, yb, xb);
            for (int s = 0; s < n; ++s)
            {
                const double W = x[iW(k, s)];
                F[iG(k, s)] = x[iG(k, s)] - gu[s] - W;
                F[iL(k, s)] = x[iL(k, s)] - lu[s] + W;
                F[iW(k, s)] = W - in.area[k*n + s]*Ky(k, s)*(in.m[k*n + s]*xb[s] - yb[s]);
            }
        }
    }

    // Jacobian blocks of cell k: Lo (cols of cell k-1), D, Up (cols of cell k+1)
    void jacobian(const std::vector<double>& x, int k, Mat& Lo, Mat& D, Mat& Up) const
    {
        std::fill(Lo.begin(), Lo.end(), 0.0);
        std::fill(D.begin(), D.end(), 0.0);
        std::fill(Up.begin(), Up.end(), 0.0);
        const double* gu = gasFace(x, k);
        const double* gl = &x[iG(k, 0)];
        const double* lu = liqFace(x, k);
        const double* ll = &x[iL(k, 0)];
        const double Gu = gasTotal(gu), Gl = gasTotal(gl), Lu = liqTotal(lu), Ll = liqTotal(ll);
        for (int s = 0; s < n; ++s)
        {
            D[(s)*B + s] += 1.0;               D[(s)*B + 2*n + s] -= 1.0;
            if (k + 1 < M) Up[(s)*B + s] -= 1.0;
            D[(n + s)*B + n + s] += 1.0;       D[(n + s)*B + 2*n + s] += 1.0;
            if (k > 0) Lo[(n + s)*B + n + s] -= 1.0;
            const int r = 2*n + s;
            D[r*B + 2*n + s] += 1.0;
            const double c = in.area[k*n + s]*Ky(k, s);
            const double m = in.m[k*n + s];
            for (int j = 0; j < n; ++j)
            {
                // r2 = W - c (m xb - yb);  yb, xb averages of two faces
                D[r*B + j]     += c*0.5*dfrac(gl, Gl, s, j);          // d/dG_k,j
                if (k + 1 < M) Up[r*B + j] += c*0.5*dfrac(gu, Gu, s, j);   // d/dG_k+1,j
                D[r*B + n + j] -= c*m*0.5*dfrac(ll, Ll, s, j);        // d/dL_k,j
                if (k > 0) Lo[r*B + n + j] -= c*m*0.5*dfrac(lu, Lu, s, j);  // d/dL_k-1,j
            }
        }
    }
};

} // namespace

SectionResult solveSection(const SectionInput& in)
{
    SectionResult res;
    const int M = in.nCells, n = in.nSpecies;
    if (M < 1 || n < 1 || int(in.gasInlet.size()) != n || int(in.liquidInlet.size()) != n
        || int(in.area.size()) != M*n || int(in.ky.size()) != M*n || int(in.kx.size()) != M*n
        || int(in.m.size()) != M*n || (!in.drift.empty() && int(in.drift.size()) != M*n))
    {
        res.message = "packed section: inconsistent input sizes";
        return res;
    }
    for (int q = 0; q < M*n; ++q)
    {
        if (!(in.ky[q] > 0.0) || !(in.kx[q] > 0.0) || !(in.area[q] > 0.0)
            || !std::isfinite(in.m[q]))
        {
            res.message = "packed section: non-positive ky, kx or area, or non-finite m";
            return res;
        }
    }
    Section S(in);
    if (!(S.Gt0 > 0.0) || !(S.Lt0 > 0.0))
    {
        res.message = "packed section: the gas or liquid inlet carries no flow";
        return res;
    }
    const int B = S.B, N = M*B;
    double scale = 0.0;
    for (int s = 0; s < n; ++s) scale = std::max(scale, in.gasInlet[s] + in.liquidInlet[s]);
    if (scale <= 0.0) scale = 1e-300;

    std::vector<double> x(N, 0.0), F(N), dx(N);
    for (int k = 0; k < M; ++k)
    {
        for (int s = 0; s < n; ++s) { x[S.iG(k, s)] = in.gasInlet[s]; x[S.iL(k, s)] = in.liquidInlet[s]; }
    }
    std::vector<Mat> Dp(M), Z(M), Y(M);
    Mat Lo(B*B), D(B*B), Up(B*B);
    for (int it = 0; it <= in.maxIter; ++it)
    {
        S.residual(x, F);
        double nr = 0.0;
        for (double f : F) nr = std::max(nr, std::fabs(f));
        res.residual = nr;
        res.iterations = it;
        if (nr <= in.tol*scale) { res.converged = true; break; }
        if (it == in.maxIter) break;
        // block forward elimination of  Lo x_{k-1} + D x_k + Up x_{k+1} = -F_k
        for (int k = 0; k < M; ++k)
        {
            S.jacobian(x, k, Lo, D, Up);
            Mat rhs(B);
            for (int i = 0; i < B; ++i) rhs[i] = -F[k*B + i];
            if (k > 0)
            {
                for (int i = 0; i < B; ++i)
                {
                    for (int j = 0; j < B; ++j)
                    {
                        double a = 0.0;
                        for (int q = 0; q < B; ++q) a += Lo[i*B + q]*Z[k-1][q*B + j];
                        D[i*B + j] -= a;
                    }
                    double r = 0.0;
                    for (int q = 0; q < B; ++q) r += Lo[i*B + q]*Y[k-1][q];
                    rhs[i] -= r;
                }
            }
            Mat sys = D;
            Mat rz(B*(B + 1));
            for (int i = 0; i < B; ++i)
            {
                for (int j = 0; j < B; ++j) rz[i*(B + 1) + j] = Up[i*B + j];
                rz[i*(B + 1) + B] = rhs[i];
            }
            if (!denseSolve(sys, rz, B, B + 1))
            {
                res.message = "packed section: singular Jacobian block";
                return res;
            }
            Z[k].assign(B*B, 0.0);
            Y[k].assign(B, 0.0);
            for (int i = 0; i < B; ++i)
            {
                for (int j = 0; j < B; ++j) Z[k][i*B + j] = rz[i*(B + 1) + j];
                Y[k][i] = rz[i*(B + 1) + B];
            }
        }
        for (int k = M - 1; k >= 0; --k)
        {
            for (int i = 0; i < B; ++i)
            {
                double v = Y[k][i];
                if (k + 1 < M)
                {
                    for (int q = 0; q < B; ++q) v -= Z[k][i*B + q]*dx[(k + 1)*B + q];
                }
                dx[k*B + i] = v;
            }
        }
        // fraction to the boundary: component flows stay >= 0
        double alpha = 1.0;
        for (int k = 0; k < M; ++k)
        {
            for (int s = 0; s < n; ++s)
            {
                for (int idx : {S.iG(k, s), S.iL(k, s)})
                {
                    if (x[idx] + dx[idx] < 0.0) alpha = std::min(alpha, 0.995*x[idx]/(-dx[idx]));
                }
            }
        }
        for (int i = 0; i < N; ++i) x[i] += alpha*dx[i];
    }
    if (!res.converged) res.message = "packed section: Newton did not converge";

    res.G.resize(M*n); res.L.resize(M*n); res.W.resize(M*n);
    res.yBar.resize(M*n); res.xBar.resize(M*n); res.yI.resize(M*n); res.xI.resize(M*n);
    std::vector<double> yb(n), xb(n);
    for (int k = 0; k < M; ++k)
    {
        S.averages(x, k, yb, xb);
        for (int s = 0; s < n; ++s)
        {
            const int q = k*n + s;
            res.G[q] = x[S.iG(k, s)];
            res.L[q] = x[S.iL(k, s)];
            res.W[q] = x[S.iW(k, s)];
            res.yBar[q] = yb[s];
            res.xBar[q] = xb[s];
            const double dr = in.drift.empty() ? 1.0 : in.drift[q];
            const double kyE = in.ky[q]*dr, kxE = in.kx[q], m = in.m[q];
            res.xI[q] = (kxE*xb[s] + kyE*yb[s])/(kxE + m*kyE);
            res.yI[q] = m*res.xI[q];
        }
    }
    return res;
}

} // namespace packed
} // namespace Choupo
