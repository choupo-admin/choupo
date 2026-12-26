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
    3 n_s (isothermal) or 3 (n_s + 1) + 3 (thermal), dense LU with partial
    pivoting inside each block.
\*---------------------------------------------------------------------------*/

#include "PackedSection.H"
#include "HighFluxFilm.H"

#include <algorithm>
#include <cmath>
#include <functional>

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

// Solve  Lo_k dx_{k-1} + D_k dx_k + Up_k dx_{k+1} = -F_k  for k = 0..M-1 by block
// forward elimination and back substitution.  `blocks(k, Lo, D, Up)` fills the
// three B x B blocks of cell k.  False on a singular block.
bool blockTridiagonalSolve(int M, int B, const std::function<void(int, Mat&, Mat&, Mat&)>& blocks,
                           const std::vector<double>& F, std::vector<double>& dx)
{
    std::vector<Mat> Z(M), Y(M);
    Mat Lo(B*B), D(B*B), Up(B*B);
    for (int k = 0; k < M; ++k)
    {
        blocks(k, Lo, D, Up);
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
        if (!denseSolve(sys, rz, B, B + 1)) return false;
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

// ---- The thermal section (S3a) ------------------------------------------
// Species index i = 0..n_s-1 the solutes, n_s the solvent; a composition
// handed to the surface has n_s + 2 entries, the last the inert.
struct ThermalSection
{
    const SectionInput& in;
    int M, n, nw, B;
    double hRef, flowScale, soluteScale;
    std::vector<double> gIn, lIn;      // [i] inlet flows of species 0..n_s

    explicit ThermalSection(const SectionInput& i)
    : in(i), M(i.nCells), n(i.nSpecies), nw(i.nSpecies + 1), B(3*(i.nSpecies + 1) + 3),
      hRef(8.314462618*std::max(i.gasInletT, i.liquidInletT)), flowScale(0.0), soluteScale(0.0),
      gIn(i.gasInlet), lIn(i.liquidInlet)
    {
        gIn.push_back(i.gasSolventInlet);
        lIn.push_back(i.liquidSolventInlet);
        flowScale = i.gasInert + i.liquidInert;
        for (int q = 0; q < nw; ++q) flowScale += gIn[q] + lIn[q];
        for (int s = 0; s < n; ++s) soluteScale = std::max(soluteScale, gIn[s] + lIn[s]);
        if (soluteScale <= 0.0) soluteScale = 1e-300;
    }

    int iG(int k, int q) const { return k*B + q; }
    int iL(int k, int q) const { return k*B + nw + q; }
    int iW(int k, int q) const { return k*B + 2*nw + q; }
    int iTG(int k) const { return k*B + 3*nw; }
    int iTL(int k) const { return k*B + 3*nw + 1; }
    int iTI(int k) const { return k*B + 3*nw + 2; }

    // the gas entering cell k from below and the liquid entering from above
    const double* gasFace(const std::vector<double>& x, int k) const
    {
        return (k + 1 < M) ? &x[iG(k + 1, 0)] : gIn.data();
    }
    double gasFaceT(const std::vector<double>& x, int k) const
    {
        return (k + 1 < M) ? x[iTG(k + 1)] : in.gasInletT;
    }
    const double* liqFace(const std::vector<double>& x, int k) const
    {
        return (k > 0) ? &x[iL(k - 1, 0)] : lIn.data();
    }
    double liqFaceT(const std::vector<double>& x, int k) const
    {
        return (k > 0) ? x[iTL(k - 1)] : in.liquidInletT;
    }
    // full composition [species, inert] and the total of a face
    double compose(const double* f, double inert, std::vector<double>& z) const
    {
        double t = inert;
        for (int q = 0; q < nw; ++q) t += f[q];
        for (int q = 0; q < nw; ++q) z[q] = f[q]/t;
        z[nw] = inert/t;
        return t;
    }

    // The 3 nw + 3 rows of cell k into F[k*B ...]; optional diagnostics.
    void cellRows(const std::vector<double>& x, int k, double* F,
                  std::vector<double>* xIout = nullptr, std::vector<double>* hbOut = nullptr,
                  double* eVout = nullptr, double* qAbsOut = nullptr,
                  std::vector<double>* srcOut = nullptr, double* filmOut = nullptr) const
    {
        const double* gu = gasFace(x, k);
        const double* gl = &x[iG(k, 0)];
        const double* lu = liqFace(x, k);
        const double* ll = &x[iL(k, 0)];
        const double TGu = gasFaceT(x, k), TGl = x[iTG(k)];
        const double TLu = liqFaceT(x, k), TLl = x[iTL(k)];
        const double TI = x[iTI(k)];
        std::vector<double> yu(nw + 1), yl(nw + 1), xu(nw + 1), xl(nw + 1);
        const double Gu = compose(gu, in.gasInert, yu), Gl = compose(gl, in.gasInert, yl);
        const double Lu = compose(lu, in.liquidInert, xu), Ll = compose(ll, in.liquidInert, xl);
        std::vector<double> yb(nw + 1), xb(nw + 1), xI(nw + 1);
        for (int q = 0; q <= nw; ++q)
        {
            yb[q] = 0.5*(yu[q] + yl[q]);
            xb[q] = 0.5*(xu[q] + xl[q]);
            xI[q] = xb[q];
        }
        for (int q = 0; q < nw; ++q)
        {
            const double W = x[iW(k, q)];
            F[iG(0, q)] = gl[q] - gu[q] - W;
            F[iL(0, q)] = ll[q] - lu[q] + W;
        }
        //  THE REACTION SOURCE (R1b): cell k's box means only; no energy term (elements datum)
        if (in.source)
        {
            std::vector<double> S(nw, 0.0);
            in.source(k, 0.5*(TLu + TLl), xb, S);
            for (int q = 0; q < nw; ++q) F[iL(0, q)] -= S[q];
            if (srcOut) *srcOut = S;
        }
        if (in.highFlux)
        {
            highFluxRows(x, k, F, TI, yb, xb, xI, 0.5*(TGu + TGl));
            if (xIout) *xIout = xI;
            const std::vector<double> hb = partialMolarEnthalpies(in.hLiq, TI, xI, in.partialMolarStep);
            double eV = in.gamV[k]*ackermann(x, k, TI, 0.5*(TGu + TGl))*(TI - 0.5*(TGu + TGl));
            double eL = in.gamL[k]*(0.5*(TLu + TLl) - TI);
            double qAbs = 0.0;
            for (int q = 0; q < nw; ++q)
            {
                const double W = x[iW(k, q)];
                const double hv = in.hBarGas(q, TI);
                eV += W*hv;
                eL += W*hb[q];
                qAbs += W*(hb[q] - hv);
            }
            F[iTG(0)] = (Gl*in.hGas(TGl, yl) - Gu*in.hGas(TGu, yu) - eV)/hRef;
            F[iTL(0)] = (Ll*in.hLiq(TLl, xl) - Lu*in.hLiq(TLu, xu) + eL)/hRef;
            F[iTI(0)] = (eV - eL)/hRef;
            if (hbOut) *hbOut = hb;
            if (eVout) *eVout = eV;
            if (qAbsOut) *qAbsOut = qAbs;
            return;
        }
        for (int s = 0; s < n; ++s)
        {
            const int c = k*n + s;
            const double m = in.kValue(s, TI, xb);
            const double kyE = in.ky[c]*(in.drift.empty() ? 1.0 : in.drift[c]);
            if (s == in.filmSolute)
            {
                //  THE LINEAR REACTIVE FILM (C677 S1): the enhanced liquid side, and what the film consumes
                const double a = in.filmA[k], b = in.filmB[k], kxE = a*in.kx[c], W = x[iW(k, s)];
                const double Ky = 1.0/(1.0/kyE + m/kxE);
                F[iW(0, s)] = W - in.area[c]*Ky*((b/a)*m*xb[s] - yb[s]);
                xI[s] = (b*in.kx[c]*xb[s] + kyE*yb[s])/(kxE + m*kyE);
                const double X = (1.0 - b/a)*(-W) + in.area[c]*in.kx[c]*((a*a - b*b)/a)*xb[s];
                for (int q = 0; q < nw; ++q) F[iL(0, q)] -= in.filmNu[q]*X;
                if (filmOut) *filmOut = X;
                continue;
            }
            const double Ky = 1.0/(1.0/kyE + m/in.kx[c]);
            F[iW(0, s)] = x[iW(k, s)] - in.area[c]*Ky*(m*xb[s] - yb[s]);
            xI[s] = (in.kx[c]*xb[s] + kyE*yb[s])/(in.kx[c] + m*kyE);
        }
        {
            const double Kw = in.kValue(n, TI, xb);
            const double kyw = in.kySolvent[k]*(in.driftSolvent.empty() ? 1.0 : in.driftSolvent[k]);
            F[iW(0, n)] = x[iW(k, n)] - in.areaSolvent[k]*kyw*(Kw*xb[n] - yb[n]);
        }
        const std::vector<double> hb = partialMolarEnthalpies(in.hLiq, TI, xI, in.partialMolarStep);
        double eV = in.gamV[k]*(TI - 0.5*(TGu + TGl));
        double eL = in.gamL[k]*(0.5*(TLu + TLl) - TI);
        double qAbs = 0.0;
        for (int q = 0; q < nw; ++q)
        {
            const double W = x[iW(k, q)];
            const double hv = in.hBarGas(q, TI);
            eV += W*hv;
            eL += W*hb[q];
            qAbs += W*(hb[q] - hv);
        }
        F[iTG(0)] = (Gl*in.hGas(TGl, yl) - Gu*in.hGas(TGu, yu) - eV)/hRef;
        F[iTL(0)] = (Ll*in.hLiq(TLl, xl) - Lu*in.hLiq(TLu, xu) + eL)/hRef;
        F[iTI(0)] = (eV - eL)/hRef;
        if (xIout) *xIout = xI;
        if (hbOut) *hbOut = hb;
        if (eVout) *eVout = eV;
        if (qAbsOut) *qAbsOut = qAbs;
    }

    // ---- the high-flux gas film (E4b) ------------------------------------
    // N_t per unit area: the sum of the cell's transfers over their areas
    double totalFlux(const std::vector<double>& x, int k) const
    {
        double nt = x[iW(k, n)]/in.areaSolvent[k];
        for (int s = 0; s < n; ++s) nt += x[iW(k, s)]/in.area[k*n + s];
        return nt;
    }
    // Ackermann's factor Xi(Phi_H), Phi_H = sum_i W_i Cp_i^V / Gam_V, the Cp of the
    // caller's ideal-gas enthalpy at the film's mean temperature (Treybal eq 3.70)
    double phiHeat(const std::vector<double>& x, int k, double TI, double TGbar) const
    {
        if (!(in.gamV[k] > 0.0)) return 0.0;
        const double Tm = 0.5*(TI + TGbar), dT = 0.5;
        double C = 0.0;
        for (int q = 0; q < nw; ++q)
            C += x[iW(k, q)]*(in.hBarGas(q, Tm + dT) - in.hBarGas(q, Tm - dT))/(2.0*dT);
        return C/in.gamV[k];
    }
    double ackermann(const std::vector<double>& x, int k, double TI, double TGbar) const
    {
        return highFlux::xi(phiHeat(x, k, TI, TGbar));
    }
    // The 2 nw transfer rows replaced: solute s with its liquid film
    // W_s = A kx (xbar_s - x_I,s), y_I,s = m_s(T_I) x_I,s; the solvent's gas film
    // only (y_I,w = K_w(T_I) xbar_w).  Each gas film is the high-flux film.
    void highFluxRows(const std::vector<double>& x, int k, double* F, double TI,
                      const std::vector<double>& yb, const std::vector<double>& xb,
                      std::vector<double>& xI, double /*TGbar*/) const
    {
        const double nt = totalFlux(x, k);
        for (int s = 0; s < n; ++s)
        {
            const int c = k*n + s;
            const double m = in.kValue(s, TI, xb);
            const double W = x[iW(k, s)], A = in.area[c];
            xI[s] = xb[s] - W/(A*in.kx[c]);
            F[iW(0, s)] = W - A*highFlux::flux(in.ky[c], m*xI[s], yb[s], nt);
        }
        const double Kw = in.kValue(n, TI, xb);
        F[iW(0, n)] = x[iW(k, n)] - in.areaSolvent[k]*highFlux::flux(in.kySolvent[k], Kw*xb[n], yb[n], nt);
    }

    // Row weights: a solute row is judged on the solute scale, the rest on the flows.
    double rowScale(int r) const
    {
        const int q = r % B;
        if (q < 3*nw)
        {
            const int sp = q % nw;
            return (sp < n) ? soluteScale : flowScale;
        }
        return flowScale;
    }
    double stepOf(const std::vector<double>& x, int j) const
    {
        const int q = j % B;
        if (q >= 3*nw) return in.tStep;
        const int sp = q % nw;
        const double sc = (sp < n) ? soluteScale : flowScale;
        return 1e-7*std::max(std::fabs(x[j]), sc);
    }

    void residual(const std::vector<double>& x, std::vector<double>& F) const
    {
        for (int k = 0; k < M; ++k) cellRows(x, k, &F[k*B]);
    }

    // Jacobian blocks of every cell by central differences of the cell rows:
    // the unknowns of cell p enter the rows of cells p-1, p, p+1 only.
    void jacobian(std::vector<double> x, std::vector<Mat>& Lo, std::vector<Mat>& D,
                  std::vector<Mat>& Up) const
    {
        Lo.assign(M, Mat(B*B, 0.0)); D.assign(M, Mat(B*B, 0.0)); Up.assign(M, Mat(B*B, 0.0));
        std::vector<double> Fp(B), Fm(B);
        for (int p = 0; p < M; ++p)
        {
            for (int c = 0; c < B; ++c)
            {
                const int j = p*B + c;
                const double h = stepOf(x, j), x0 = x[j];
                for (int k = std::max(0, p - 1); k <= std::min(M - 1, p + 1); ++k)
                {
                    x[j] = x0 + h; cellRows(x, k, Fp.data());
                    x[j] = x0 - h; cellRows(x, k, Fm.data());
                    x[j] = x0;
                    Mat& blk = (k == p) ? D[k] : (k == p + 1 ? Lo[k] : Up[k]);
                    for (int r = 0; r < B; ++r) blk[r*B + c] = (Fp[r] - Fm[r])/(2.0*h);
                }
            }
        }
    }
};

SectionResult solveSectionThermal(const SectionInput& in)
{
    SectionResult res;
    const int M = in.nCells, n = in.nSpecies;
    if (in.dilute)
    {
        res.message = "packed section: the thermal block needs the running totals (`dilute`"
                      " false); a frozen total does not close the energy";
        return res;
    }
    if (!in.hGas || !in.hLiq || !in.hBarGas || !in.kValue
        || int(in.areaSolvent.size()) != M || int(in.kySolvent.size()) != M
        || int(in.gamV.size()) != M || int(in.gamL.size()) != M
        || (!in.driftSolvent.empty() && int(in.driftSolvent.size()) != M)
        || (in.highFlux && (!in.drift.empty() || !in.driftSolvent.empty()))
        || !(in.gasInletT > 0.0) || !(in.liquidInletT > 0.0)
        || in.gasSolventInlet < 0.0 || in.liquidSolventInlet < 0.0)
    {
        res.message = "packed section: the thermal block lacks its surface, its solvent"
                      " coefficients, its film heat conductances or an inlet temperature";
        return res;
    }
    for (int k = 0; k < M; ++k)
    {
        if (!(in.kySolvent[k] > 0.0) || !(in.areaSolvent[k] > 0.0)
            || !(in.gamV[k] >= 0.0) || !(in.gamL[k] >= 0.0))
        {
            res.message = "packed section: non-positive solvent ky or area, or negative film"
                          " heat conductance";
            return res;
        }
    }
    if (in.filmSolute >= 0)
    {
        bool ok = !in.highFlux && in.filmSolute < n && int(in.filmA.size()) == M && int(in.filmB.size()) == M
               && int(in.filmNu.size()) == n + 1 && in.filmNu[in.filmSolute] == -1.0;
        for (int k = 0; ok && k < M; ++k)
            ok = std::isfinite(in.filmA[k]) && in.filmB[k] >= 0.0 && in.filmB[k] <= 1.0 && in.filmA[k] >= 1.0;
        if (!ok)
        {
            res.message = "packed section: the linear reactive film needs a >= 1 >= b >= 0 per cell, one mole of its"
                          " solute consumed per mole, and a gas film without the high-flux correction";
            return res;
        }
    }
    ThermalSection S(in);
    const int B = S.B, N = M*B, nw = S.nw;
    // seed: inlet flows through every cell, no transfer, each phase at its inlet T,
    // the interface between them
    std::vector<double> x(N, 0.0), F(N), dx(N);
    for (int k = 0; k < M; ++k)
    {
        for (int q = 0; q < nw; ++q) { x[S.iG(k, q)] = S.gIn[q]; x[S.iL(k, q)] = S.lIn[q]; }
        x[S.iTG(k)] = in.gasInletT;
        x[S.iTL(k)] = in.liquidInletT;
        x[S.iTI(k)] = 0.5*(in.gasInletT + in.liquidInletT);
    }
    std::vector<Mat> Lo, D, Up;
    bool singular = false;
    auto newton = [&](const ThermalSection& T, bool clip, int maxIter, bool stopWhenHeld) -> bool
    {
        int held = 0;                                      // steps in a row that a flow at zero held back
        for (int it = 0; it <= maxIter; ++it)
        {
            T.residual(x, F);
            double nr = 0.0, raw = 0.0;
            for (int r = 0; r < N; ++r)
            {
                nr = std::max(nr, std::fabs(F[r])/T.rowScale(r));
                raw = std::max(raw, std::fabs(F[r]));
            }
            res.newtonHistory.push_back(nr);
            res.residual = raw;
            res.iterations = it;
            if (!std::isfinite(nr)) return false;
            if (nr <= in.tol) { return true; }
            if (it == maxIter) return false;
            T.jacobian(x, Lo, D, Up);
            if (!blockTridiagonalSolve(M, B,
                    [&](int k, Mat& lo, Mat& d, Mat& up) { lo = Lo[k]; d = D[k]; up = Up[k]; }, F, dx))
            {
                singular = true;
                return false;
            }
            // fraction to the boundary on every flow; a temperature moves at most 25 K a step.
            //  A flow at the round-off of the flow balances (below 1e-15 of the total flow) that
            //  the step would make negative steps to zero instead of limiting the step (R1b,
            //  measured on a species absent from both inlets: its flows are 1e-20 noise around
            //  zero, the solve's noise step -1e-18 drove alpha to 1e-14 and the Newton stalled).
            const double flowFloor = 1.0e-15*S.flowScale;
            double alpha = 1.0;
            for (int k = 0; k < M; ++k)
            {
                for (int q = 0; q < nw; ++q)
                {
                    for (int idx : {S.iG(k, q), S.iL(k, q)})
                    {
                        if (x[idx] + dx[idx] >= 0.0) continue;
                        if (x[idx] <= flowFloor) { dx[idx] = -std::max(x[idx], 0.0); continue; }
                        if (clip) { dx[idx] = -0.995*x[idx]; continue; }
                        alpha = std::min(alpha, 0.995*x[idx]/(-dx[idx]));
                    }
                }
                for (int idx : {S.iTG(k), S.iTL(k), S.iTI(k)})
                {
                    if (std::fabs(dx[idx]) > 25.0) alpha = std::min(alpha, 25.0/std::fabs(dx[idx]));
                }
            }
            //  A flow at the wall of zero cuts every step by about 200 (0.995 of what is left of it), and the
            //  next flow then takes its turn: the residual stands still for as long as it is let (C1086, a bed
            //  whose bulk reaction makes products that neither inlet brings).  Four such steps in a row end a
            //  direct solve that has another way in.
            held = (alpha < 1.0e-4) ? held + 1 : 0;
            if (stopWhenHeld && held == 4) return false;
            for (int i = 0; i < N; ++i) x[i] += alpha*dx[i];
        }
        return false;
    };
    const std::vector<double> seed = x;
    //  (a direct solve that such an inlet stalls shows it within a few steps)
    const bool enters = in.filmSolute >= 0 && S.lIn[in.filmSolute] > 0.0;
    const bool reacts = in.filmSolute >= 0 || in.source;
    res.converged = newton(S, false, enters ? 12 : in.maxIter, reacts);
    //  THE REACTION BROUGHT IN BY STEPS (C677 S1; a source without a film too since C1086), only where the
    //  direct solve fails.  A reactant that enters with the liquid lies orders of magnitude below its inlet
    //  value down the bed, and a product that enters with neither phase starts from zero: the seed is far off
    //  and the first step asks for negative flows.  The same bed without the reaction is an easy start, and the film
    //  (a, b) and the source follow a fraction f from 0 to 1, each solution the seed of the next; the last
    //  solve is the section itself.  Here a flow that would go negative is held back alone (`clip`): one
    //  exhausted cell must not stop the whole step.
    if (!res.converged && reacts)
    {
        x = seed;
        std::vector<double> good = seed;
        double f = 0.0, step = 0.25, reached = -1.0;
        for (int tries = 0; tries < 24 && reached < 1.0; ++tries)
        {
            SectionInput part = in;
            for (int k = 0; in.filmSolute >= 0 && k < M; ++k)
            {
                part.filmA[k] = 1.0 + f*(in.filmA[k] - 1.0);
                part.filmB[k] = 1.0 - f*(1.0 - in.filmB[k]);
            }
            if (in.source)
                part.source = [&in, f](int k, double T, const std::vector<double>& xb, std::vector<double>& s)
                { in.source(k, T, xb, s); for (double& v : s) v *= f; };
            singular = false;
            if (f < 1.0 ? newton(ThermalSection(part), true, 30, false) : newton(S, true, 30, false)) { good = x; reached = f; }
            else if (reached < 0.0) break;                  // not even without the reaction
            else { x = good; step *= 0.5; }
            f = std::min(1.0, std::max(reached, 0.0) + step);
        }
        res.converged = (reached >= 1.0);
        res.continued = true;
    }
    if (singular)
    {
        res.message = "packed section: singular Jacobian block (thermal)";
        return res;
    }
    if (!res.converged) res.message = "packed section: Newton did not converge (thermal)";

    const int nc = n + 2;
    res.G.resize(M*n); res.L.resize(M*n); res.W.resize(M*n);
    res.yBar.resize(M*n); res.xBar.resize(M*n); res.yI.resize(M*n); res.xI.resize(M*n);
    res.GW.resize(M); res.LW.resize(M); res.WW.resize(M);
    res.TG.resize(M); res.TL.resize(M); res.TI.resize(M); res.eV.resize(M);
    res.absorptionHeat.resize(M); res.xIfull.resize(M*nc); res.hBarLiq.resize(M*nc);
    if (in.highFlux) { res.phiMass.assign(M, 0.0); res.phiHeat.assign(M, 0.0); }
    std::vector<double> Fk(B), xI, hb, yu(nc), yl(nc), xu(nc), xl(nc);
    for (int k = 0; k < M; ++k)
    {
        double eV = 0.0, qA = 0.0;
        std::vector<double> Sk;
        double Xk = 0.0;
        S.cellRows(x, k, Fk.data(), &xI, &hb, &eV, &qA, &Sk, &Xk);
        if (in.filmSolute >= 0) res.filmExtent.push_back(Xk);
        if (in.source)
        {
            if (res.source.empty()) res.source.assign(static_cast<std::size_t>(M)*nw, 0.0);
            for (int q = 0; q < nw; ++q) res.source[static_cast<std::size_t>(k)*nw + q] = Sk[q];
        }
        S.compose(S.gasFace(x, k), in.gasInert, yu); S.compose(&x[S.iG(k, 0)], in.gasInert, yl);
        S.compose(S.liqFace(x, k), in.liquidInert, xu); S.compose(&x[S.iL(k, 0)], in.liquidInert, xl);
        for (int s = 0; s < n; ++s)
        {
            const int q = k*n + s;
            res.G[q] = x[S.iG(k, s)];
            res.L[q] = x[S.iL(k, s)];
            res.W[q] = x[S.iW(k, s)];
            res.yBar[q] = 0.5*(yu[s] + yl[s]);
            res.xBar[q] = 0.5*(xu[s] + xl[s]);
            res.xI[q] = xI[s];
            std::vector<double> xb(nc);
            for (int c = 0; c < nc; ++c) xb[c] = 0.5*(xu[c] + xl[c]);
            res.yI[q] = in.kValue(s, x[S.iTI(k)], xb)*xI[s];
        }
        res.GW[k] = x[S.iG(k, n)]; res.LW[k] = x[S.iL(k, n)]; res.WW[k] = x[S.iW(k, n)];
        res.TG[k] = x[S.iTG(k)]; res.TL[k] = x[S.iTL(k)]; res.TI[k] = x[S.iTI(k)];
        res.eV[k] = eV; res.absorptionHeat[k] = qA;
        if (in.highFlux)
        {
            const double TGu = S.gasFaceT(x, k);
            res.phiMass[k] = S.totalFlux(x, k)/in.kySolvent[k];
            res.phiHeat[k] = S.phiHeat(x, k, x[S.iTI(k)], 0.5*(TGu + x[S.iTG(k)]));
        }
        for (int c = 0; c < nc; ++c) { res.xIfull[k*nc + c] = xI[c]; res.hBarLiq[k*nc + c] = hb[c]; }
    }
    // the section's energy books, recomputed from its four end streams
    std::vector<double> z(nc);
    const double GinT = S.compose(S.gIn.data(), in.gasInert, z);
    res.energyIn = GinT*in.hGas(in.gasInletT, z);
    const double LinT = S.compose(S.lIn.data(), in.liquidInert, z);
    res.energyIn += LinT*in.hLiq(in.liquidInletT, z);
    const double GoT = S.compose(&x[S.iG(0, 0)], in.gasInert, z);
    res.energyOut = GoT*in.hGas(x[S.iTG(0)], z);
    const double LoT = S.compose(&x[S.iL(M - 1, 0)], in.liquidInert, z);
    res.energyOut += LoT*in.hLiq(x[S.iTL(M - 1)], z);
    return res;
}

} // namespace

SectionResult solveSection(const SectionInput& in)
{
    SectionResult res;
    if (in.thermal) return solveSectionThermal(in);
    if (in.filmSolute >= 0)
    {
        res.message = "packed section: the linear reactive film is solved by the thermal block only";
        return res;
    }
    if (in.source)
    {
        res.message = "packed section: a reaction source is solved by the thermal block only"
                      " (the isothermal kernel confines the solvent the reaction may consume)";
        return res;
    }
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
        if (!blockTridiagonalSolve(M, B,
                [&S, &x](int k, Mat& Lo, Mat& D, Mat& Up) { S.jacobian(x, k, Lo, D, Up); },
                F, dx))
        {
            res.message = "packed section: singular Jacobian block";
            return res;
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

std::vector<double> partialMolarEnthalpies(
    const std::function<double(double, const std::vector<double>&)>& h,
    double T, const std::vector<double>& x, double step)
{
    const int nc = int(x.size());
    double sum = 0.0;
    for (double v : x) sum += v;
    std::vector<double> nm(nc), z(nc), hb(nc, 0.0);
    for (int i = 0; i < nc; ++i) nm[i] = x[i]/sum;
    auto H = [&](const std::vector<double>& nv)
    {
        double t = 0.0;
        for (double v : nv) t += v;
        for (int i = 0; i < nc; ++i) z[i] = nv[i]/t;
        return t*h(T, z);
    };
    for (int i = 0; i < nc; ++i)
    {
        std::vector<double> a = nm;
        if (a[i] < step) a[i] = step;
        std::vector<double> b = a;
        a[i] += step;
        b[i] -= step;
        hb[i] = (H(a) - H(b))/(2.0*step);
    }
    return hb;
}

} // namespace packed
} // namespace Choupo
