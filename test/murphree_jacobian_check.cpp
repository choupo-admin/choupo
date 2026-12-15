// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//  C603 S3: the chain-rule Jacobian of a Murphree column (columnMurphree::jacobian) against the
//  dense central finite differences of the COMPOSITE residual F(u) = H(u, M(y*(u))), on a
//  synthetic column with the MESH's structure: y*_k reads stage k only (nonlinear), H's rows of
//  stage j read the unknowns of stages j-1, j, j+1 and the vapour of stages j-1, j, j+1.  The
//  defect it catches: a Murphree coefficient, a colouring or an attribution wrong in the
//  assembly (any of them moves an entry by O(1) of its row, far above the 1e-6 it is held to).
//   (1) E = 1.191, the map on every tray (jTop 0), no box;
//   (2) E = 0.6, jTop 1 (stage 1 a device), a box that turns some probes one-sided;
//   (3) the map applied by applyMap equals the residual's own recursion, entry for entry;
//   (4) THE KINK: a trace component whose vapour sits at ~1e-16 and a row term priced only for
//       y > 0 (the vapour's ideal-gas enthalpy skips y_i <= 0, ThermoPackage.cpp:1912).  With
//       E = 1.191 the map's (1 - E) < 0 alternates the sign of a probe's displacement down the
//       trays, so the dense differences themselves cross zero; the chain rule must give what
//       they give (before the two side slopes of C603 S3 it gave one side: 0.24 of a row on
//       column14's energy rows).
//   (5) C734 S2, E PER TRAY: a non-uniform profile with an E = 1 tray mid-column (its factor
//       (1 - E) = 0 cuts every reach through it: `if (c == 0.0) continue`), trays above 1 and a
//       kink in the profile, on 3 components; held to 1e-7 of the row.  Then the same profile
//       with jTop 1 and the box, and the same profile on the y = 0 kink of case (4).
//   (6) a UNIFORM vector through applyMap is the scalar recursion bit for bit (the declared-E
//       cases' bytes: the running product of the Jacobian is checked by their runs).
//  Build: g++ -std=c++17 -I src test/murphree_jacobian_check.cpp
//             src/unitOperations/distillation/ColumnMurphreeJacobian.cpp
#include "unitOperations/distillation/ColumnMurphreeJacobian.H"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <vector>

using namespace Choupo;
namespace cm = Choupo::columnMurphree;

static int fails = 0;
static void check(bool ok, const char* what, double v = 0.0)
{
    std::printf("%s %s (%.3e)\n", ok ? "PASS" : "FAIL", what, v);
    if (!ok) ++fails;
}

static const std::size_t N = 9, bs = 4, n = 3;

static bool kinkOn = false;          // case (4)
static sVector u0kink;               // the point case (4) is taken at

static sVector yStar(const sVector& u, std::size_t k)
{
    const double* b = &u[k*bs];
    sVector y(n);
    for (std::size_t i = 0; i < n; ++i)
        y[i] = (1.0 + 0.1*i) * std::exp(0.3*b[0] - 0.2*(i+1)*b[2]) * (1.0 + b[1]*b[3]) / (1.0 + i);
    if (kinkOn)   // the last component a trace: ~1e-16 at u0, an O(1e-2) slope in u
        y[n-1] = 1.0e-16 * (1.0 + 0.3*k) + 1.0e-2 * (b[0] - u0kink[k*bs]) - 2.0e-2 * (b[3] - u0kink[k*bs + 3]);
    return y;
}

static sVector rows(const sVector& u, const std::vector<sVector>& y)
{
    sVector g(N*bs, 0.0);
    for (std::size_t j = 0; j < N; ++j)
        for (std::size_t r = 0; r < bs; ++r)
        {
            double s = std::sin(u[j*bs + r]) * y[j][r % n] + 0.5 * y[j][(r+1) % n] * y[j][(r+1) % n];
            if (j + 1 < N) s += u[(j+1)*bs + (r+2) % bs] * y[j+1][r % n] + std::exp(0.1*y[j+1][(r+2) % n]);
            if (j > 0)     s += std::cos(u[(j-1)*bs + r]) * (1.0 + 0.2*y[j-1][(r+1) % n]);
            if (kinkOn)   // the ideal-gas-like term: y_i h_i for y_i > 0, nothing for y_i <= 0
                for (std::size_t i = 0; i < n; ++i)
                {
                    if (y[j][i] > 0.0) s += (2.0 + r + i) * y[j][i];
                    if (j + 1 < N && y[j+1][i] > 0.0) s -= (1.5 + i) * y[j+1][i];
                }
            g[j*bs + r] = s;
        }
    return g;
}

static double compare(const sVector& E, std::size_t jTop, const sVector& u, const sVector* lo, const sVector* hi)
{
    cm::ChainProblem p;
    p.N = N; p.bs = bs; p.n = n; p.E = E; p.jTop = jTop;
    p.yStarStage = yStar;  p.rowsGivenY = rows;
    p.lower = lo;  p.upper = hi;
    std::vector<sVector> J;
    cm::jacobian(p, u, J);
    auto F = [&](const sVector& w) {
        std::vector<sVector> y(N);
        for (std::size_t k = 0; k < N; ++k) y[k] = yStar(w, k);
        cm::applyMap(y, E, jTop);
        return rows(w, y);
    };
    //  the dense central differences (one-sided into the box), the solver's legacy step
    const std::size_t NU = N*bs;
    std::vector<sVector> Jd(NU, sVector(NU, 0.0));
    for (std::size_t c = 0; c < NU; ++c)
    {
        const double h = 1.0e-7 * std::max(std::abs(u[c]), 1.0);
        sVector a = u, b = u;
        const bool downOut = lo && u[c] - h < (*lo)[c];
        a[c] += h;  if (!downOut) b[c] -= h;
        const sVector Fa = F(a), Fb = F(b);
        for (std::size_t r = 0; r < NU; ++r) Jd[r][c] = (Fa[r] - Fb[r]) / (a[c] - b[c]);
    }
    double mis = 0.0, far = 0.0;
    for (std::size_t r = 0; r < NU; ++r)
    {
        double rowMax = 0.0;
        for (std::size_t c = 0; c < NU; ++c) rowMax = std::max(rowMax, std::abs(Jd[r][c]));
        for (std::size_t c = 0; c < NU; ++c)
        {
            mis = std::max(mis, std::abs(J[r][c] - Jd[r][c]) / rowMax);
            if (c / bs > r / bs + 1) far = std::max(far, std::abs(Jd[r][c]) / rowMax);
        }
    }
    std::printf("  E %.3f%s jTop %zu: max |J_chain - J_dense| / row max = %.3e; largest dense entry"
                " beyond the band (the Murphree reach) = %.3e\n", E[0],
                std::equal(E.begin() + 1, E.end() - 1, E.begin()) ? "" : " (per tray)", jTop, mis, far);
    return mis;
}

int main()
{
    sVector u(N*bs);
    for (std::size_t c = 0; c < u.size(); ++c) u[c] = 0.3 + 0.37 * std::sin(1.3 * c);
    const sVector E1191(N, 1.191), E06(N, 0.6);
    const double m1 = compare(E1191, 0, u, nullptr, nullptr);
    check(m1 < 1.0e-6, "E 1.191: chain rule equals the dense differences", m1);
    sVector lo(u.size(), -1.0e30), hi(u.size(), 1.0e30);
    for (std::size_t k = 0; k < N; k += 2) lo[k*bs + 1] = u[k*bs + 1];   // on the bound: forward probes
    const double m2 = compare(E06, 1, u, &lo, &hi);
    check(m2 < 1.0e-6, "E 0.6, jTop 1, box: chain rule equals the dense differences", m2);
    {
        std::vector<sVector> y(N), z;
        for (std::size_t k = 0; k < N; ++k) y[k] = yStar(u, k);
        z = y;
        const double E = 1.191;
        for (std::size_t j = N - 1; j-- > 0; )
            for (std::size_t i = 0; i < n; ++i) z[j][i] = z[j+1][i] + E * (z[j][i] - z[j+1][i]);
        cm::applyMap(y, sVector(N, E), 0);
        double d = 0.0;
        for (std::size_t j = 0; j < N; ++j) for (std::size_t i = 0; i < n; ++i) d = std::max(d, std::abs(y[j][i] - z[j][i]));
        check(d == 0.0, "applyMap is the residual's recursion, bit for bit", d);
    }
    {
        kinkOn = true;  u0kink = u;
        const double m4 = compare(E1191, 0, u, nullptr, nullptr);
        check(m4 < 1.0e-6, "E 1.191, a trace vapour at the y = 0 kink: chain rule equals the dense differences", m4);
        kinkOn = false;
    }
    {
        //  (5) one E per tray: E = 1 on stage 5 (index 4), above 1 on stages 3 and 7, a kink
        //  0.58 -> 1.27 between neighbours; the reboiler's entry (index 8) is never read.
        const sVector Ej = {0.62, 0.85, 1.18, 0.71, 1.0, 0.93, 1.27, 0.58, 0.40};
        const double m5 = compare(Ej, 0, u, nullptr, nullptr);
        check(m5 < 1.0e-7, "E per tray (an E = 1 tray mid-column, E > 1, a kink), 3 components:"
              " chain rule equals the dense differences to 1e-7", m5);
        const double m5b = compare(Ej, 1, u, &lo, &hi);
        check(m5b < 1.0e-7, "E per tray, jTop 1, box: chain rule equals the dense differences to 1e-7", m5b);
        kinkOn = true;  u0kink = u;
        const double m5c = compare(Ej, 0, u, nullptr, nullptr);
        check(m5c < 1.0e-6, "E per tray at the y = 0 kink: chain rule equals the dense differences", m5c);
        kinkOn = false;
    }
    {
        //  (6) a uniform vector is the scalar map, bit for bit, at E = 0.7 and 1.191
        for (const double E : {0.7, 1.191})
        {
            std::vector<sVector> y(N), z;
            for (std::size_t k = 0; k < N; ++k) y[k] = yStar(u, k);
            z = y;
            for (std::size_t j = N - 1; j-- > 1; )
                for (std::size_t i = 0; i < n; ++i) z[j][i] = z[j+1][i] + E * (z[j][i] - z[j+1][i]);
            cm::applyMap(y, sVector(N, E), 1);
            bool same = true;
            for (std::size_t j = 0; j < N; ++j) for (std::size_t i = 0; i < n; ++i) same = same && y[j][i] == z[j][i];
            check(same, "a uniform E vector through applyMap is the scalar recursion, bit for bit", E);
        }
    }
    std::printf("%s\n", fails ? "FAILED" : "ALL PASS");
    return fails ? 1 : 0;
}
