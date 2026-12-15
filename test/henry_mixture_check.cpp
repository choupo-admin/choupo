/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
-------------------------------------------------------------------------------
\*---------------------------------------------------------------------------*/
/*
henry_mixture_check -- C729 S1: the mixed-solvent Henry KERNEL
(src/thermo/henrysLaw/HenryMixture.{H,cpp}) held to the Gibbs function it is
derived from, WITHOUT the kernel judging itself.

Build and run FROM THE REPOSITORY ROOT (bin/curate/check_henry_mixture.py does):
    g++ -std=c++17 -O1 -pthread -I src -I . test/henry_mixture_check.cpp \
        src/thermo/henrysLaw/HenryMixture.cpp \
        -L build/linux64Gcc -lchoupo -Wl,-rpath,build/linux64Gcc -o /tmp/hmc
    /tmp/hmc        # one "PASS|FAIL <row> <value> <limit>" per row; exit 1 on FAIL

The G of design §1.4 is written HERE, in long double, from the closed-form g^E
of a test liquid (never from the kernel):

    G/RT = sum_k n_k ln x_k + n_S+ g^E(x'') + sum_i n_i [sum_j x'_j ln H_ij - g^E(x'')]

and the kernel's mu_k = ln x_k + lnGamma_k (non-solute), ln x_i + lnHmix_i
(solute) must be its derivative (Richardson central difference) and satisfy
Euler's sum.  What each row would catch:
  * a wrong sign of g^E in ln H_mix        -> mu(solute), Margules closed form
  * a missing or wrong partner term         -> mu(solvent), Euler
  * weights at x'' or g^E at x'             -> the spectator rows
  * a one-solvent answer that is not today's-> the bit-equality rows
  * a NaN at x_S = 0 / x_S+ = 0             -> the domain rows
  * a wrong hHenry or h^E weight            -> the Gibbs-Helmholtz row
The single-solvent reference is HenrysLaw::H of a shipped record (libchoupo).
*/

#include "core/Constants.H"
#include "core/Dictionary.H"
#include "thermo/henrysLaw/HenryMixture.H"
#include "thermo/henrysLaw/HenrysLaw.H"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <functional>
#include <stdexcept>
#include <string>
#include <vector>

using namespace Choupo;

namespace {

int n_fail = 0, n_pass = 0;

void row(const std::string& name, double value, double limit)
{
    const bool ok = std::isfinite(value) && std::fabs(value) <= limit;
    (ok ? n_pass : n_fail)++;
    std::printf("%s %-52s %.3e %.1e\n", ok ? "PASS" : "FAIL", name.c_str(), value, limit);
}

void rowTrue(const std::string& name, bool ok)
{
    (ok ? n_pass : n_fail)++;
    std::printf("%s %-52s %d 1\n", ok ? "PASS" : "FAIL", name.c_str(), ok ? 1 : 0);
}

//  A test liquid: roles, measured ln H, and the solute-free model in closed form.
struct System
{
    std::size_t n = 0;
    HenryMixture::Roles roles;
    std::vector<sVector> lnH;                                       // [solute][solvent]
    std::function<long double(const std::vector<long double>&)> gE; // g^E/RT at x''
    std::function<sVector(const sVector&)> lnGamma;                 // inner model at x''
};

HenryMixture::Result kernel(const System& s, const sVector& x, const std::vector<sVector>& dH = {})
{
    const HenryMixture::Basis b = HenryMixture::basis(x, s.roles);
    return HenryMixture::evaluate(x, s.roles, b, s.lnH, dH, s.lnGamma(b.xReduced));
}

//  The postulated G/RT, independent of the kernel.
long double gibbs(const System& s, const std::vector<long double>& nv)
{
    std::vector<char> solute(s.n, 0), solvent(s.n, 0);
    for (std::size_t i : s.roles.solutes) solute[i] = 1;
    for (std::size_t j : s.roles.solvents) solvent[j] = 1;
    long double nt = 0.0L, n_plus = 0.0L, n_s = 0.0L;
    for (std::size_t k = 0; k < s.n; ++k)
    {
        nt += nv[k];
        if (!solute[k]) n_plus += nv[k];
        if (solvent[k]) n_s += nv[k];
    }
    std::vector<long double> x2;
    for (std::size_t k = 0; k < s.n; ++k) if (!solute[k]) x2.push_back(nv[k] / n_plus);
    const long double ge = s.gE(x2);
    long double g = n_plus * ge;
    for (std::size_t k = 0; k < s.n; ++k) g += nv[k] * std::log(nv[k] / nt);
    for (std::size_t i = 0; i < s.roles.solutes.size(); ++i)
    {
        long double lin = 0.0L;
        for (std::size_t j = 0; j < s.roles.solvents.size(); ++j)
            lin += nv[s.roles.solvents[j]] / n_s * static_cast<long double>(s.lnH[i][j]);
        g += nv[s.roles.solutes[i]] * (lin - ge);
    }
    return g;
}

//  mu = dG/dn and Euler, for one system at one n.
void identities(const std::string& tag, const System& s, const sVector& nv)
{
    double nt = 0.0;
    for (double v : nv) nt += v;
    sVector x(s.n);
    for (std::size_t k = 0; k < s.n; ++k) x[k] = nv[k] / nt;
    const HenryMixture::Result r = kernel(s, x);

    sVector mu(s.n);
    for (std::size_t k = 0; k < s.n; ++k) mu[k] = std::log(x[k]) + r.lnGamma[k];
    for (std::size_t i = 0; i < s.roles.solutes.size(); ++i)
        mu[s.roles.solutes[i]] = std::log(x[s.roles.solutes[i]]) + r.lnHmix[i];

    std::vector<char> solute(s.n, 0);
    for (std::size_t i : s.roles.solutes) solute[i] = 1;
    double worst_solute = 0.0, worst_other = 0.0;
    const std::vector<long double> n0(nv.begin(), nv.end());
    for (std::size_t k = 0; k < s.n; ++k)
    {
        auto central = [&](long double h)
        {
            std::vector<long double> a = n0, b = n0;
            a[k] += h; b[k] -= h;
            return (gibbs(s, a) - gibbs(s, b)) / (2.0L * h);
        };
        const long double h = 1.0e-3L * n0[k];
        const long double fd = (4.0L * central(0.5L * h) - central(h)) / 3.0L;
        const double gap = std::fabs(static_cast<double>(fd - static_cast<long double>(mu[k])));
        (solute[k] ? worst_solute : worst_other) = std::max(solute[k] ? worst_solute : worst_other, gap);
    }
    row(tag + " mu=dG/dn solutes", worst_solute, 1.0e-9);
    row(tag + " mu=dG/dn solvents", worst_other, 1.0e-9);

    long double euler = gibbs(s, n0);
    for (std::size_t k = 0; k < s.n; ++k) euler -= n0[k] * static_cast<long double>(mu[k]);
    row(tag + " Euler G-sum(n mu)", static_cast<double>(euler), 1.0e-13);

    //  sum x ln gamma^eff (non-solutes) = x_S+ g^E: the partner adds nothing.
    const HenryMixture::Basis b = HenryMixture::basis(x, s.roles);
    double sum = 0.0, part = 0.0;
    for (std::size_t k = 0; k < s.n; ++k)
        if (!solute[k]) { sum += x[k] * r.lnGamma[k]; part += x[k] * r.partner[k]; }
    const std::vector<long double> x2(b.xReduced.begin(), b.xReduced.end());
    row(tag + " sum x lnGammaEff - xS+ gE", sum - b.xSplus * static_cast<double>(s.gE(x2)), 1.0e-14);
    row(tag + " sum x partner", part, 1.0e-14);
}

//  Two-suffix Margules pair, a = 2.2: inside the spinodal (x1 x2 > 1/(2a)).
System margulesPair(double a)
{
    System s;
    s.n = 4;                                   // [solvent, solvent, solute, solute]
    s.roles.solvents = {0, 1};
    s.roles.solutes  = {2, 3};
    s.lnH = {{std::log(7.1e9), std::log(1.3e9)}, {std::log(5.0e9), std::log(2.0e8)}};
    s.gE = [a](const std::vector<long double>& x) { return static_cast<long double>(a) * x[0] * x[1]; };
    s.lnGamma = [a](const sVector& x) { return sVector{a * x[1] * x[1], a * x[0] * x[0]}; };
    return s;
}

//  Asymmetric cubic liquid  g = sum_{j!=k} A_jk x_j^2 x_k  on the reduced list;
//  ln gamma_m = 2 x_m sum_k A_mk x_k + sum_j A_jm x_j^2 - 2 g.
void cubic(System& s, const std::vector<std::vector<double>>& A)
{
    s.gE = [A](const std::vector<long double>& x)
    {
        long double g = 0.0L;
        for (std::size_t j = 0; j < A.size(); ++j)
            for (std::size_t k = 0; k < A.size(); ++k)
                if (j != k) g += static_cast<long double>(A[j][k]) * x[j] * x[j] * x[k];
        return g;
    };
    s.lnGamma = [A](const sVector& x)
    {
        const std::size_t m_n = A.size();
        double g = 0.0;
        for (std::size_t j = 0; j < m_n; ++j)
            for (std::size_t k = 0; k < m_n; ++k)
                if (j != k) g += A[j][k] * x[j] * x[j] * x[k];
        sVector out(m_n);
        for (std::size_t m = 0; m < m_n; ++m)
        {
            double v = -2.0 * g;
            for (std::size_t k = 0; k < m_n; ++k)
                if (k != m) v += 2.0 * x[m] * A[m][k] * x[k] + A[k][m] * x[k] * x[k];
            out[m] = v;
        }
        return out;
    };
}

bool refusedAs(const std::string& name, const std::function<void()>& f)
{
    try { f(); }
    catch (const std::domain_error& e)
    {
        return std::string(e.what()).rfind("HenryMixture: " + name + ":", 0) == 0;
    }
    catch (...) { return false; }
    return false;
}

std::uint64_t bits(double v) { std::uint64_t u; std::memcpy(&u, &v, sizeof u); return u; }

} // namespace

int main()
{
    //  (A) Margules pair inside the LLE region, two solutes at 3 % and 2 %.
    const System mp = margulesPair(2.2);
    identities("margulesLLE", mp, {0.55, 0.40, 0.03, 0.02});

    //  (B) three solvents + two solutes + ONE SPECTATOR, indices interleaved:
    //      [solvent, solute, solvent, spectator, solvent, solute].
    System sp;
    sp.n = 6;
    sp.roles.solvents = {0, 2, 4};
    sp.roles.solutes  = {1, 5};
    sp.lnH = {{21.0, 22.7, 20.5}, {20.2, 21.1, 23.0}};
    cubic(sp, {{0, 1.8, 0.7, 0.6}, {2.9, 0, 1.3, 1.1}, {0.5, 0.2, 0, 1.6}, {0.4, 0.9, 0.8, 0}});
    identities("spectator", sp, {0.45, 0.03, 0.27, 0.08, 0.15, 0.02});

    //  (C) three solvents, no spectator, asymmetric liquid.
    System rv;
    rv.n = 5;
    rv.roles.solvents = {0, 1, 2};
    rv.roles.solutes  = {3, 4};
    rv.lnH = {{21.0, 22.7, 20.5}, {20.2, 21.1, 23.0}};
    cubic(rv, {{0, 1.8, 0.6}, {2.9, 0, 1.1}, {0.4, 0.9, 0}});
    identities("threeSolvents", rv, {0.5, 0.3, 0.15, 0.03, 0.02});

    //  (C') the SIZE of the partner term on the reviewer's state (the pair of
    //       (A): 5 % solute): 0.06-0.08 in ln gamma of a solvent (review S1; measured 0.0588 and -0.0809).
    {
        const HenryMixture::Result r = kernel(mp, {0.55, 0.40, 0.03, 0.02});
        std::printf("INFO partner terms at x_H = 0.05: %.4f %.4f\n", r.partner[0], r.partner[1]);
        const double lo = std::min(std::fabs(r.partner[0]), std::fabs(r.partner[1]));
        const double hi = std::max(std::fabs(r.partner[0]), std::fabs(r.partner[1]));
        rowTrue("partner size at x_H=0.05 in [0.055, 0.085]", lo >= 0.055 && hi <= 0.085);
    }

    //  (D) the Margules closed form.  Binary solvent, solute at infinite dilution:
    //      ln H_mix = x1 ln H1 + x3 ln H3 - a x1 x3; and the symmetric ternary,
    //      ln gamma_2^inf = a12 x1 + a23 x3 - a13 x1 x3 with ln H_2j = ln f0 + a_2j.
    {
        const double a13 = 2.2, a12 = 0.9, a23 = 1.7, lnf0 = 18.0;
        System s = margulesPair(a13);
        s.lnH = {{lnf0 + a12, lnf0 + a23}, {20.2, 21.1}};
        double worst = 0.0, worst_sym = 0.0;
        for (double x1 = 0.05; x1 < 1.0; x1 += 0.1)
        {
            const double x3 = 1.0 - x1;
            const HenryMixture::Result r = kernel(s, {x1 * (1.0 - 2e-9), x3 * (1.0 - 2e-9), 1e-9, 1e-9});
            const HenryMixture::Basis b = HenryMixture::basis({x1, x3, 1e-9, 1e-9}, s.roles);
            const double p1 = b.xPrime[0], p3 = b.xPrime[1];
            worst = std::max(worst, std::fabs(r.lnHmix[0]
                - (p1 * s.lnH[0][0] + p3 * s.lnH[0][1] - a13 * p1 * p3)));
            worst_sym = std::max(worst_sym, std::fabs(r.lnHmix[0] - lnf0
                - (a12 * p1 + a23 * p3 - a13 * p1 * p3)));
        }
        row("margules closed form x1 lnH1+x3 lnH3-a x1 x3", worst, 1.0e-13);
        row("margules symmetric-model gamma_inf", worst_sym, 1.0e-13);
    }

    //  (E) ONE SOLVENT: bit-equal to today's single-solvent Henry formula.
    {
        HenrysLaw rec;
        rec.readFromDict(Dictionary::fromFile("data/standards/parameters/Henry/CO2-water.dat"));
        System s;
        s.n = 2;
        s.roles.solvents = {0};
        s.roles.solutes  = {1};
        s.gE = [](const std::vector<long double>&) { return 0.0L; };
        s.lnGamma = [](const sVector& x) { return sVector{2.2 * (1.0 - x[0]) * (1.0 - x[0])}; };
        bool same = true;
        double worst_ulp_exp = 0.0;
        int n_states = 0;
        for (double T = 275.0; T <= 372.0; T += 3.7)
            for (double xh : {1.0e-9, 1.0e-4, 0.013, 0.05, 0.31})
            {
                const double Hr = rec.H(T), lnHr = rec.lnH(T), dH = rec.dissolutionEnthalpy(T);
                s.lnH = {{lnHr}};
                const sVector x = {1.0 - xh, xh};
                const HenryMixture::Result r = kernel(s, x, {{dH}});
                const double gamma = std::exp(r.lnGamma[1]);
                const double f_new = x[1] * gamma * Hr;      // design §2.1
                const double f_old = x[1] * Hr;              // today's K P x
                same = same && bits(r.lnHmix[0]) == bits(lnHr) && bits(gamma) == bits(1.0)
                    && bits(gamma * Hr) == bits(Hr) && bits(f_new) == bits(f_old)
                    && bits(r.partner[0]) == bits(0.0) && bits(r.lnGamma[0]) == bits(0.0)
                    && bits(r.hHenry) == bits(0.0) && r.domain == "inside";
                worst_ulp_exp = std::max(worst_ulp_exp,
                    std::fabs(std::exp(r.lnHmix[0]) - Hr) / (std::nextafter(Hr, 2.0 * Hr) - Hr));
                ++n_states;
            }
        std::printf("INFO one solvent: %d states of CO2-water; exp(lnHmix) vs H(T): %.1f ulp "
                    "(the K path uses gamma*H_r, not this)\n", n_states, worst_ulp_exp);
        rowTrue("one solvent bit-equal (H_mix=H_r, gamma=1, D=0, hHenry=0)", same);
    }

    //  (F) the DOMAIN: finite on x_S+ in [0, 1], both ends; the flag; the names.
    {
        bool finite = true, flag_ok = true, names_ok = true;
        for (int g = 0; g <= 100; ++g)
        {
            const double xs = g / 100.0;                // x_S+ = x_S + spectator
            for (double split : {0.0, 0.3, 1.0})        // share of solvent 0 in x_S
                for (double spect : {0.0, 0.2, 1.0})    // share of the spectator in x_S+
                {
                    const double xsolv = xs * (1.0 - spect);
                    const sVector x = {xsolv * split, 0.6 * (1.0 - xs), xsolv * (1.0 - split) * 0.5,
                                       xs * spect, xsolv * (1.0 - split) * 0.5, 0.4 * (1.0 - xs)};
                    const HenryMixture::Result r = kernel(sp, x, {{-1.9e4, -1.2e4, 3.0e3}, {5.0e3, -8.0e3, 0.0}});
                    for (double v : r.lnGamma) finite = finite && std::isfinite(v) && std::fabs(v) <= 50.0;
                    for (double v : r.lnHmix)  finite = finite && std::isfinite(v);
                    finite = finite && std::isfinite(r.hHenry) && std::isfinite(r.gE);
                    const double xh = x[1] + x[5];
                    flag_ok = flag_ok && (r.outsideDiluteConvention == (xh > 0.5));
                    const bool no_solvent = !(x[0] + x[2] + x[4] > 0.0);
                    names_ok = names_ok && (r.noSolventPresent == no_solvent)
                        && (r.domain == (no_solvent ? "noSolventPresent"
                                         : xh > 0.5 ? "outsideDiluteConvention" : "inside"));
                    const bool thrown = refusedAs(r.domain,
                        [&] { HenryMixture::requireInDomain(r, "test"); });
                    names_ok = names_ok && (thrown == (r.domain != "inside"));
                }
        }
        rowTrue("domain: finite on x_S+ in [0,1], both ends", finite);
        rowTrue("domain: outsideDiluteConvention iff x_H > 0.5", flag_ok);
        rowTrue("domain: x_S = 0 and x_H > 0.5 refused by name", names_ok);

        const sVector x = {0.45, 0.03, 0.27, 0.08, 0.15, 0.02};
        const HenryMixture::Basis b = HenryMixture::basis(x, sp.roles);
        const sVector lg = sp.lnGamma(b.xReduced);
        const double nan = std::nan("");
        rowTrue("refusal noSolventDeclared", refusedAs("noSolventDeclared",
            [&] { HenryMixture::basis(x, {{1, 5}, {}}); }));
        rowTrue("refusal soluteIsSolvent", refusedAs("soluteIsSolvent",
            [&] { HenryMixture::basis(x, {{1, 5}, {0, 1}}); }));
        rowTrue("refusal badComposition (negative)", refusedAs("badComposition",
            [&] { HenryMixture::basis({0.5, -0.1, 0.3, 0.1, 0.1, 0.1}, sp.roles); }));
        rowTrue("refusal badComposition (NaN)", refusedAs("badComposition",
            [&] { HenryMixture::basis({0.5, nan, 0.3, 0.1, 0.1, 0.1}, sp.roles); }));
        rowTrue("refusal missingHenryPair", refusedAs("missingHenryPair",
            [&] { HenryMixture::evaluate(x, sp.roles, b, {{21.0, 22.7}, {20.2, 21.1, 23.0}}, {}, lg); }));
        rowTrue("refusal nonFiniteInput (inner gamma)", refusedAs("nonFiniteInput",
            [&] { HenryMixture::evaluate(x, sp.roles, b, sp.lnH, {}, {0.1, nan, 0.2, 0.3}); }));
        rowTrue("refusal shapeMismatch (inner gamma)", refusedAs("shapeMismatch",
            [&] { HenryMixture::evaluate(x, sp.roles, b, sp.lnH, {}, {0.1, 0.2}); }));
    }

    //  (G) Gibbs-Helmholtz: h^excess = sum x_i dH_ir + hHenry + (x_S+ - x_H) h^E
    //      against -R T^2 d/dT [ x_S+ g^E + sum x_i ln H_i,mix ], van't Hoff ln H(T),
    //      a(T) = a0 + b/T  (h^E = R b x1 x2).
    {
        const double T0 = 330.0, Tref = 298.15, a0 = 1.1, bT = 363.0;
        const std::vector<sVector> lnHref = {{21.0, 22.7}, {20.2, 21.1}};
        const std::vector<sVector> dH = {{-1.94e4, -6.0e3}, {4.0e3, -1.1e4}};
        const sVector x = {0.55, 0.40, 0.03, 0.02};
        auto at = [&](double T, HenryMixture::Result& r)
        {
            System s = margulesPair(a0 + bT / T);
            for (std::size_t i = 0; i < 2; ++i)
                for (std::size_t j = 0; j < 2; ++j)
                    s.lnH[i][j] = lnHref[i][j] + dH[i][j] / constant::R * (1.0 / T - 1.0 / Tref);
            r = kernel(s, x, dH);
            const HenryMixture::Basis b = HenryMixture::basis(x, s.roles);
            return b.xSplus * r.gE + x[2] * r.lnHmix[0] + x[3] * r.lnHmix[1];
        };
        HenryMixture::Result r0, tmp;
        at(T0, r0);
        auto central = [&](double h) { return (at(T0 + h, tmp) - at(T0 - h, tmp)) / (2.0 * h); };
        const double dphi = (4.0 * central(0.5) - central(1.0)) / 3.0;
        const double h_fd = -constant::R * T0 * T0 * dphi;
        const HenryMixture::Basis b = HenryMixture::basis(x, mp.roles);
        const double hE = constant::R * bT * b.xReduced[0] * b.xReduced[1];
        const double h_kernel = x[2] * dH[0][0] + x[3] * dH[1][0] + r0.hHenry
                              + r0.excessEnthalpyWeight * hE;
        std::printf("INFO hHenry = %.6f J/mol, h_excess = %.6f J/mol\n", r0.hHenry, h_kernel);
        row("gibbs-helmholtz h_excess (relative)", (h_fd - h_kernel) / h_kernel, 1.0e-8);
    }

    std::printf("%s  %d PASS  %d FAIL\n", n_fail == 0 ? "HENRY_MIXTURE_OK" : "HENRY_MIXTURE_FAIL",
                n_pass, n_fail);
    return n_fail == 0 ? 0 : 1;
}
