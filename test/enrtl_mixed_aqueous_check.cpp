// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// C715 E4-0c kernel test for ENRTLMixedAqueous (Austgen et al. 1989, Ind. Eng. Chem. Res. 28,
// eqs 6-12, pp. 1063-1065).  Built against libchoupo and run from the repository root by
// bin/curate/check_activity_derivatives.py (arm `enrtl-mixed-aqueous`), which then runs the
// independent numpy re-code test/scratch/enrtl_eq9.py on the states this program writes.
//
//   usage: enrtl_mixed_aqueous_check [states.json]
//
// Checks (exit 1 on any failure):
//   A. A_phi(25 C, pure water) from constants = 0.3915 (review S3-8: a gate, not a print);
//   B. eq 8 in SI equals the Gaussian form with its 10^-2, to round-off;
//   C. the EXACT ln gamma = d(n G*/RT)/dn_i against a central difference of n G*/RT, 1e-8;
//      d(n G*/RT)/dT likewise;
//   D. the SERVED closed form equals the frozen-fraction derivative of the same G* (1e-12) and
//      the Euler sum sum n_i ln gamma_i(served) = n G*/RT (1e-12 relative);
//   E. salt-free H2O-MEA equals the engine's molecular NRTL with Table IV's taus (1e-12);
//   F. single salt in water equals ENRTLSingleSalt (1:1 and 2:1), ln gamma+- and ln a_w (1e-10);
//   G. Table V: K_mc = K_7a (1000/M_w) / gamma_MEA^inf = 0.03941 (40 C), 0.1802 (120 C).
//   H. refined convention (Hessen et al. 2010): H1 the Y-live derivative vs a five-point FD
//      (1e-8); H2 its x_w -> 1 reference: first-order approach and an independent ratio-10
//      Richardson (1e-8 rel); H3 Euler; H4 d/dT; H5 single salt = Chen-Evans; H6 alpha refusal;
//      H7 an ABSENT ion on a neutral state (FD, reference, Euler) and the non-neutral cold start
//      of the speciation (served = Chen-Evans there, the refined pieces scale as 1/sum X_c).
// Printed: served minus exact, the differential Gibbs-Duhem residual of the served form, and
// ln gamma*_CO2 under both conventions.

#include "core/Dictionary.H"
#include "thermo/activityCoefficient/NRTL.H"
#include "thermo/electrolyte/ENRTLMixedAqueous.H"
#include "thermo/electrolyte/ENRTLSingleSalt.H"
#include "thermo/electrolyte/SolventProperties.H"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

using namespace Choupo;
using namespace Choupo::electrolyte;

namespace {

int failures = 0;
void verdict(const std::string& what, double err, double tol)
{
    const bool ok = std::isfinite(err) && err <= tol;
    std::printf("%-4s %-68s %.3e (tol %.0e)\n", ok ? "PASS" : "FAIL", what.c_str(), err, tol);
    if (!ok) ++failures;
}

constexpr double Mw   = 18.01528;   // g/mol
constexpr double Mmea = 61.0831;    // g/mol

// Water: the engine's epsWater(T) and Kell density (as the anchored v_w); slopes by a central
// difference of those polynomials (h = 1e-3 K: truncation ~1e-12 relative).
double rhoWater(double T) { return 1.0e-3 * Mw / SolventProperties::vWater(T); }
// MEA: D from Austgen Table II (p. 1064, Ikada et al. 1968); density a STAND-IN for the test
// (the engine's value comes from liquidProperty::evaluate in E4-0d), linear about 1012 kg/m3.
double epsMEA(double T) { return 35.76 + 14836.0 * (1.0 / T - 1.0 / 273.15); }
double rhoMEA(double T) { return 1012.0 - 0.80 * (T - 298.15); }

ENRTLSolventState solvent(double T, std::size_t nSpecies, bool withMEA)
{
    ENRTLSolventState s;
    s.D.assign(nSpecies, 0.0); s.dDdT = s.D; s.density = s.D; s.dDensitydT = s.D;
    const double h = 1.0e-3;
    s.D[0] = SolventProperties::epsWater(T);
    s.dDdT[0] = (SolventProperties::epsWater(T + h) - SolventProperties::epsWater(T - h)) / (2 * h);
    s.density[0] = rhoWater(T);
    s.dDensitydT[0] = (rhoWater(T + h) - rhoWater(T - h)) / (2 * h);
    if (withMEA)
    {
        s.D[1] = epsMEA(T); s.dDdT[1] = -14836.0 / (T * T);
        s.density[1] = rhoMEA(T); s.dDensitydT[1] = -0.80;
    }
    return s;
}

// The MEA-CO2-H2O species of the set, Table IV (p. 1065) and the p. 1064-1065 defaults.
enum { W, MEA, CO2, MEAH, H3O, MEACOO, HCO3, CO3, OH, NS };
ENRTLMixedAqueous austgen()
{
    ENRTLMixedAqueousParameters p;
    p.species = {
        { "water", 0, true, Mw, 3e-10 },        { "monoethanolamine", 0, true, Mmea, 3e-10 },
        { "CO2", 0, false, 44.0095, 3e-10 },     { "MEAH", 1, false, 62.091, 3e-10 },
        { "H3O", 1, false, 19.023, 3e-10 },      { "MEACOO", -1, false, 104.08, 3e-10 },
        { "HCO3", -1, false, 61.017, 3e-10 },    { "CO3", -2, false, 60.009, 3e-10 },
        { "OH", -1, false, 17.007, 3e-10 } };
    p.allocate();
    p.setMoleculePair(W, MEA, { 1.674, 0.0 }, { 0.0, -649.75 }, 0.2);
    p.setMoleculePair(W, CO2, { 10.064, -3268.14 }, { 10.064, -3268.14 }, 0.2);
    p.setMoleculePair(MEA, CO2, { 0.0, 0.0 }, { 0.0, 0.0 }, 0.2);
    for (int c : { MEAH, H3O })
        for (int a : { MEACOO, HCO3, CO3, OH })
        {
            p.setIonPair(W, c, a, { 8.0, 0.0 }, { -4.0, 0.0 }, 0.2);
            p.setIonPair(MEA, c, a, { 15.0, 0.0 }, { -8.0, 0.0 }, 0.1);
            p.setIonPair(CO2, c, a, { 15.0, 0.0 }, { -8.0, 0.0 }, 0.1);
        }
    p.setIonPair(W, MEAH, MEACOO, { 10.268, 0.0 }, { -5.098, 0.0 }, 0.2);
    p.setIonPair(W, MEAH, HCO3, { 4.550, 1218.19 }, { -4.088, 0.0 }, 0.2);
    return ENRTLMixedAqueous(p);
}

// 30 wt % MEA (4.911 mol MEA, 38.86 mol water per kg of solution), three loadings; a speciation
// chosen by hand, electroneutral (the identities hold at ANY composition; E4-0d solves for it).
struct State { const char* label; double T; std::vector<double> n; };
std::vector<State> states()
{
    //                                  W      MEA    CO2     MEAH   H3O     MEACOO HCO3  CO3   OH
    return {
        { "40C_loading0.2",  313.15, { 38.80, 3.0208, 1.0e-5, 0.9902, 1.0e-12, 0.90, 0.05, 0.02, 2.0e-4 } },
        { "40C_loading0.5",  313.15, { 38.20, 0.6110, 1.0e-3, 2.5000, 1.0e-11, 1.80, 0.60, 0.05, 1.0e-5 } },
        { "120C_loading0.7", 393.15, { 37.50, 0.0700, 3.0e-2, 3.4400, 1.0e-10, 1.40, 2.00, 0.02, 1.0e-6 } } };
}

double maxAbs(const std::vector<double>& a, const std::vector<double>& b)
{
    double m = 0.0;
    for (std::size_t i = 0; i < a.size(); ++i) m = std::max(m, std::abs(a[i] - b[i]));
    return m;
}

} // namespace

int main(int argc, char** argv)
{
    // ---- A. A_phi(25 C, pure water) -------------------------------------------------------
    {
        const double T = 298.15;
        const double Aphi = ENRTLMixedAqueous::aPhi(T, SolventProperties::epsWater(T), rhoWater(T));
        std::printf("A_phi(25 C, water: D %.2f, d %.3f kg/m3) = %.5f\n", SolventProperties::epsWater(T),
                    rhoWater(T), Aphi);
        verdict("A: A_phi(25 C) from constants vs 0.3915", std::abs(Aphi - 0.3915), 1.0e-3);
    }

    // ---- B. eq 8, SI against Gaussian -------------------------------------------------------
    {
        const double T = 313.15, Ds = 60.0, Dw = 73.0, r = 3e-10;
        const double eEsu = 4.80320471257e-10, kErg = 1.380649e-16;          // esu, erg/K
        const double gauss = eEsu * eEsu / (2.0 * kErg * T) * (1.0 / Ds - 1.0 / Dw) / r * 1e-2;
        const double si = ENRTLMixedAqueous::bornFactorSI(T, Ds, Dw) / r;
        std::printf("eq 8 per x z^2: SI %.10f, Gaussian x 1e-2 %.10f\n", si, gauss);
        verdict("B: eq 8 SI vs Gaussian (relative)", std::abs(si / gauss - 1.0), 1.0e-9);
    }

    const ENRTLMixedAqueous k = austgen();
    std::ofstream json;
    if (argc > 1) json.open(argv[1]);
    if (json) json << "{\"states\": [\n";

    for (std::size_t si = 0; si < states().size(); ++si)
    {
        const State st = states()[si];
        const double T = st.T;
        const ENRTLSolventState s = solvent(T, NS, true);
        const auto t = k.terms(T, st.n, s);
        std::vector<double> served, servedAD, exact;
        k.lnGammaServed(T, st.n, s, served);
        k.lnGammaServedByDifferentiation(T, st.n, s, servedAD);
        k.lnGammaExact(T, st.n, s, exact);
        std::printf("\n[%s] nG*/RT = %.10f (PDH %.6f, Born %.6f, NRTL %.6f, reference %.6f); "
                    "D_s %.3f, d_s %.2f, M_s %.3f, A_phi %.5f, I_x %.5f\n", st.label, t.total, t.pdh,
                    t.born, t.nrtl, t.reference, t.Ds, t.ds, t.Ms, t.Aphi, t.Ix);

        // C. exact against central differences of n G*/RT.
        std::vector<double> fd(NS);
        const double h = 1.0e-5;
        for (int i = 0; i < NS; ++i)
        {
            std::vector<double> np = st.n, nm = st.n;
            np[i] += h; nm[i] -= h;
            fd[i] = (k.nGstarRT(T, np, s) - k.nGstarRT(T, nm, s)) / (2 * h);
        }
        verdict(std::string("C: exact ln gamma vs central FD of nG*/RT, ") + st.label, maxAbs(exact, fd), 1e-8);
        {
            const double hT = 1.0e-3;
            const double fdT = (k.nGstarRT(T + hT, st.n, solvent(T + hT, NS, true))
                                - k.nGstarRT(T - hT, st.n, solvent(T - hT, NS, true))) / (2 * hT);
            const double an = k.dnGstarRTdT(T, st.n, s);
            std::printf("     d(nG*/RT)/dT analytic %.12e, central FD %.12e\n", an, fdT);
            verdict(std::string("C: d(nG*/RT)/dT vs central FD, ") + st.label, std::abs(an - fdT), 1e-8);
        }

        // D. served closed form vs frozen-fraction derivative; Euler.
        verdict(std::string("D: served closed form vs frozen-Y derivative, ") + st.label,
                maxAbs(served, servedAD), 1e-12);
        double euler = 0.0;
        for (int i = 0; i < NS; ++i) euler += st.n[i] * served[i];
        verdict(std::string("D: Euler sum n_i ln gamma_i(served) = nG*/RT (rel), ") + st.label,
                std::abs(euler - t.total) / std::abs(t.total), 1e-12);

        std::printf("     %-18s %14s %14s %12s\n", "species", "served", "exact", "served-exact");
        for (int i = 0; i < NS; ++i)
            std::printf("     %-18s %14.8f %14.8f %12.3e\n", k.parameters().species[i].name.c_str(),
                        served[i], exact[i], served[i] - exact[i]);
        std::printf("     ln gamma*_CO2: served %.8f, exact %.8f (P_CO2 ratio exp(diff) = %.5f)\n",
                    served[CO2], exact[CO2], std::exp(served[CO2] - exact[CO2]));

        // Printed: the differential Gibbs-Duhem residual of the served form,
        // max_k |sum_i n_i d ln gamma_i / d n_k| by central differences.
        {
            double gd = 0.0, gdExact = 0.0;
            for (int kk = 0; kk < NS; ++kk)
            {
                std::vector<double> np = st.n, nm = st.n, gp, gm, ep, em;
                const double hh = 1.0e-5;
                np[kk] += hh; nm[kk] -= hh;
                k.lnGammaServed(T, np, s, gp); k.lnGammaServed(T, nm, s, gm);
                k.lnGammaExact(T, np, s, ep); k.lnGammaExact(T, nm, s, em);
                double r = 0.0, re = 0.0;
                for (int i = 0; i < NS; ++i)
                {
                    r += st.n[i] * (gp[i] - gm[i]) / (2 * hh);
                    re += st.n[i] * (ep[i] - em[i]) / (2 * hh);
                }
                gd = std::max(gd, std::abs(r));
                gdExact = std::max(gdExact, std::abs(re));
            }
            std::printf("     Gibbs-Duhem max_k |sum_i n_i d ln gamma_i/dn_k|: served %.3e, exact %.3e\n",
                        gd, gdExact);
        }

        if (json)
        {
            json << (si ? ",\n" : "") << "{\"label\": \"" << st.label << "\", \"T\": " << T
                 << ", \"rho\": 14.9, \"species\": [";
            for (int i = 0; i < NS; ++i)
                json << (i ? ", " : "") << "\"" << k.parameters().species[i].name << "\"";
            char buf[64];
            auto arr = [&](const std::vector<double>& v)
            {
                std::string o = "[";
                for (std::size_t i = 0; i < v.size(); ++i)
                {
                    std::snprintf(buf, sizeof buf, "%.17g", v[i]);
                    o += (i ? ", " : "") + std::string(buf);
                }
                return o + "]";
            };
            json << "], \"n\": " << arr(st.n) << ", \"D\": " << arr(s.D) << ", \"density\": "
                 << arr(s.density) << ", \"served\": " << arr(served) << ", \"exact\": " << arr(exact)
                 << ", \"nGstarRT\": " << arr({ t.total }) << "}";
        }
    }
    if (json) json << "\n]}\n";

    // ---- E. salt-free limit: H2O + MEA against the engine's molecular NRTL ------------------
    {
        ENRTLMixedAqueousParameters p;
        p.species = { { "water", 0, true, Mw, 3e-10 }, { "monoethanolamine", 0, true, Mmea, 3e-10 } };
        p.allocate();
        p.setMoleculePair(0, 1, { 1.674, 0.0 }, { 0.0, -649.75 }, 0.2);
        const ENRTLMixedAqueous kb(p);
        auto dict = Dictionary::fromString(
            "model NRTL;\npairs\n(\n{ i water; j monoethanolamine; a_ij 1.674; b_ij 0; a_ji 0; "
            "b_ji -649.75; alpha 0.2; }\n);\n");
        const NRTL nrtl(dict, { "water", "monoethanolamine" });
        double err = 0.0;
        for (double T : { 298.15, 313.15, 393.15 })
            for (double xw : { 0.999, 0.9, 0.6, 0.3, 0.05 })
            {
                const std::vector<double> n = { xw, 1.0 - xw };
                std::vector<double> lg;
                kb.lnGammaServed(T, n, solvent(T, 2, true), lg);
                const auto g = nrtl.gamma(T, { xw, 1.0 - xw });
                err = std::max({ err, std::abs(lg[0] - std::log(g[0])), std::abs(lg[1] - std::log(g[1])) });
            }
        verdict("E: salt-free H2O-MEA vs engine NRTL (Table IV taus), 15 states", err, 1e-12);
    }

    // ---- F. single salt in water against ENRTLSingleSalt -----------------------------------
    for (int zc : { 1, 2 })
    {
        ENRTLMixedAqueousParameters p;
        p.species = { { "water", 0, true, Mw, 3e-10 }, { "M", zc, false, 1.0, 3e-10 },
                      { "X", -1, false, 1.0, 3e-10 } };
        p.allocate();
        // ENRTLSingleSalt's tau(T) = tau_ref 298.15 / T is a = 0, b = tau_ref 298.15.
        const double tmca = 8.885, tcam = -4.549;
        p.setIonPair(0, 1, 2, { 0.0, tmca * 298.15 }, { 0.0, tcam * 298.15 }, 0.2);
        const ENRTLMixedAqueous ks(p);
        ENRTLSingleSalt ss;
        ss.nu_c = 1; ss.z_c = zc; ss.nu_a = zc; ss.z_a = 1;
        ss.tau_m_ca = tmca; ss.tau_ca_m = tcam; ss.alpha = 0.2; ss.Mw = Mw;
        double errG = 0.0, errW = 0.0;
        for (double T : { 298.15, 343.15 })
            for (double m : { 0.01, 0.5, 2.0, 5.0 })
            {
                const ENRTLSolventState s = solvent(T, 3, false);
                const std::vector<double> n = { 1000.0 / Mw, m, zc * m };
                std::vector<double> lg;
                ks.lnGammaServed(T, n, s, lg);
                const auto t = ks.terms(T, n, s);
                const double A = std::sqrt(1000.0 / Mw) * t.Aphi;
                const double nu = 1.0 + zc;
                const double lnPM = (lg[1] + zc * lg[2]) / nu;
                errG = std::max(errG, std::abs(lnPM - ss.lnGammaX(m, A, Mw, T)));
                ss.A_DH = A / SolventProperties::debyeHuckelFactor(T);
                const double xw = n[0] / (n[0] + n[1] + n[2]);
                errW = std::max(errW, std::abs(lg[0] + std::log(xw) - std::log(ss.waterActivity(m, T))));
            }
        verdict("F: single salt z_c=" + std::to_string(zc) + ": ln gamma+- (x) vs ENRTLSingleSalt", errG, 1e-10);
        verdict("F: single salt z_c=" + std::to_string(zc) + ": ln a_w vs ENRTLSingleSalt", errW, 1e-10);
    }

    // ---- G. Table V: K_mc through the kernel's gamma_MEA at infinite dilution ---------------
    {
        const double expected[2] = { 0.03941, 0.18020 };
        int idx = 0;
        for (double T : { 313.15, 393.15 })
        {
            std::vector<double> n(NS, 0.0), lg;
            n[W] = 1.0;
            k.lnGammaServed(T, n, solvent(T, NS, true), lg);
            const double K7a = std::exp(2.8898 - 3635.09 / T);         // Table I, row 7a MEA
            const double Kmc = K7a * (1000.0 / Mw) / std::exp(lg[MEA]);
            std::printf("Table V T=%.2f K: ln gamma_MEA^inf %.5f, gamma %.5f, K_mc %.5f (paper %.4g)\n", T,
                        lg[MEA], std::exp(lg[MEA]), Kmc, expected[idx]);
            verdict("G: Table V K_mc at " + std::to_string(int(T - 273.15 + 0.5)) + " C (relative to 4 digits)",
                    std::abs(Kmc - expected[idx]) / expected[idx], 5e-4);
            ++idx;
        }
        // 6a back-converted to the molal pK at 25 C: K_m = K_6a (1000/M_w) / gamma_MEA^inf.
        const double T = 298.15;
        std::vector<double> n(NS, 0.0), lg;
        n[W] = 1.0;
        k.lnGammaServed(T, n, solvent(T, NS, true), lg);
        const double lnK6a = 2.1211 - 8189.38 / T - 0.007484 * T;
        std::printf("6a at 25 C: molal pK = %.4f (design note 9.4960; Goldberg 2002 record 9.498)\n",
                    -std::log10(std::exp(lnK6a) * (1000.0 / Mw) / std::exp(lg[MEA])));
    }

    // ---- H. refined convention (Hessen et al. 2010, Chem. Eng. Sci. 65, 3638; C715 E4-H) ----
    //  Table 2 (p. 3641) MEA rows; defaults p. 3642; alphas p. 3643 (molecule-molecule 0.2 assumed).
    {
        auto hessen = [](ENRTLDerivative d)
        {
            ENRTLMixedAqueousParameters p;
            p.species = {
                { "water", 0, true, Mw, 3e-10 },        { "monoethanolamine", 0, true, Mmea, 3e-10 },
                { "CO2", 0, false, 44.0095, 3e-10 },     { "MEAH", 1, false, 62.091, 3e-10 },
                { "H3O", 1, false, 19.023, 3e-10 },      { "MEACOO", -1, false, 104.08, 3e-10 },
                { "HCO3", -1, false, 61.017, 3e-10 },    { "CO3", -2, false, 60.009, 3e-10 },
                { "OH", -1, false, 17.007, 3e-10 } };
            p.derivative = d;
            p.allocate();
            p.setMoleculePair(W, MEA, { -0.5897, 250.6 }, { 1.998, -1030.0 }, 0.2);
            p.setMoleculePair(W, CO2, { -2.929, 1080.0 }, { 25.34, -8429.0 }, 0.2);
            p.setMoleculePair(MEA, CO2, { 8.22, 0.0 }, { 0.756, 181.0 }, 0.2);
            for (int c : { MEAH, H3O })
                for (int a : { MEACOO, HCO3, CO3, OH })
                {
                    p.setIonPair(W, c, a, { 8.0, 0.0 }, { -4.0, 0.0 }, 0.2);
                    p.setIonPair(MEA, c, a, { 15.0, 0.0 }, { -8.0, 0.0 }, 0.1);
                    p.setIonPair(CO2, c, a, { 15.0, 0.0 }, { -8.0, 0.0 }, 0.1);
                }
            p.setIonPair(W, MEAH, MEACOO, { 8.563, 31.08 }, { -4.350, 0.0 }, 0.2);
            p.setIonPair(W, MEAH, HCO3, { 2.430, -4659.0 }, { -11.35, -2175.0 }, 0.2);
            return ENRTLMixedAqueous(p);
        };
        const ENRTLMixedAqueous kr = hessen(ENRTLDerivative::refinedBollas2008);
        const ENRTLMixedAqueous kc = hessen(ENRTLDerivative::chenEvans1986);
        for (const State& st : states())
        {
            const double T = st.T;
            const ENRTLSolventState s = solvent(T, NS, true);
            std::vector<double> dN, inf, lr, lc;
            kr.refinedPieces(T, st.n, dN, inf);
            // H1: the refined short-range derivative against a five-point central difference of
            //     n g_NRTL (Y live).  The three-point stencil at h = 1e-5 missed by 1.7e-8: its error
            //     scaled as h^2 (1.6e-4, 1.6e-6, 1.6e-8 at h = 1e-3, 1e-4, 1e-5), i.e. truncation,
            //     not the 1e-12 species (n g_NRTL is polynomial-rational through n_i = 0).  Five
            //     points at h = 1e-3: truncation O(h^4), measured 3e-7 .. 8e-11 at 1e-3, 2e-10 .. 2e-9
            //     at 1e-4 (round-off floor); h = 1e-4 is used.
            {
                const double h = 1.0e-4;
                std::vector<double> fd(NS);
                for (int i = 0; i < NS; ++i)
                {
                    auto f = [&](double d) { std::vector<double> m = st.n; m[i] += d; return kr.terms(T, m, s).nrtl; };
                    fd[i] = (8.0 * (f(h) - f(-h)) - (f(2 * h) - f(-2 * h))) / (12.0 * h);
                }
                verdict(std::string("H1: refined d(n g_NRTL)/dn vs 5-point FD, ") + st.label, maxAbs(dN, fd), 1e-8);
            }
            // H2: the reference is the x_w -> 1 limit.  The derivative at n_w = 1, n_i = delta r_i
            //     approaches it at FIRST order with slopes up to 2.4e4 (so a direct evaluation at
            //     delta = 1e-9 is still 2e-5 away, and below 1e-10 round-off takes over).  Two checks
            //     independent of the kernel's delta: (a) first order onto the kernel's limit,
            //     log10[(f(1e-5) - L)/(f(1e-6) - L)] = 1; (b) an independent ratio-10 three-point
            //     Richardson over delta = 1e-4, 1e-5, 1e-6 equals L (relative to max(1, |L|)).
            {
                double sol = 0.0;
                for (int i = 1; i < NS; ++i) sol += st.n[i];
                auto at = [&](double d)
                {
                    std::vector<double> nl(NS), d2, i2;
                    nl[0] = 1.0;
                    for (int i = 1; i < NS; ++i) nl[i] = d * st.n[i] / sol;
                    kr.refinedPieces(T, nl, d2, i2);
                    return d2;
                };
                const std::vector<double> a = at(1e-4), b = at(1e-5), c = at(1e-6);
                double order = 0.0, lim = 0.0;
                for (int i = 1; i < NS; ++i)
                {
                    order = std::max(order, std::abs(std::log10(std::abs((b[i] - inf[i]) / (c[i] - inf[i]))) - 1.0));
                    const double r1 = (10.0 * b[i] - a[i]) / 9.0, r2 = (10.0 * c[i] - b[i]) / 9.0;
                    const double L = (100.0 * r2 - r1) / 99.0;
                    lim = std::max(lim, std::abs(L - inf[i]) / std::max(1.0, std::abs(inf[i])));
                }
                verdict(std::string("H2a: x_w -> 1 approach is first order, |log10 ratio - 1|, ") + st.label, order, 1e-3);
                verdict(std::string("H2b: reference vs ratio-10 Richardson (1e-4..1e-6) (rel), ") + st.label, lim, 1e-8);
            }
            // H3: Euler on the refined served gamma; H4: d(nG*/RT)/dT vs central FD (refined G*).
            kr.lnGammaServed(T, st.n, s, lr);
            kc.lnGammaServed(T, st.n, s, lc);
            const auto t = kr.terms(T, st.n, s);
            double euler = 0.0;
            for (int i = 0; i < NS; ++i) euler += st.n[i] * lr[i];
            verdict(std::string("H3: Euler sum n_i ln gamma_i(refined) = nG*/RT (rel), ") + st.label,
                    std::abs(euler - t.total) / std::abs(t.total), 1e-10);
            {
                const double hT = 1.0e-3;
                const double fdT = (kr.nGstarRT(T + hT, st.n, solvent(T + hT, NS, true))
                                    - kr.nGstarRT(T - hT, st.n, solvent(T - hT, NS, true))) / (2 * hT);
                verdict(std::string("H4: refined d(nG*/RT)/dT vs central FD, ") + st.label,
                        std::abs(kr.dnGstarRTdT(T, st.n, s) - fdT), 1e-8);
            }
            std::printf("     %-18s %14s %14s %12s\n", "species", "refined", "Chen-Evans", "difference");
            for (int i = 0; i < NS; ++i)
                std::printf("     %-18s %14.8f %14.8f %12.3e\n", kr.parameters().species[i].name.c_str(),
                            lr[i], lc[i], lr[i] - lc[i]);
        }
        // H5: one cation, one anion: Y is 1, the refined and Chen-Evans derivatives coincide.
        {
            ENRTLMixedAqueousParameters p;
            p.species = { { "water", 0, true, Mw, 3e-10 }, { "M", 1, false, 1.0, 3e-10 },
                          { "X", -1, false, 1.0, 3e-10 } };
            p.allocate();
            p.setIonPair(0, 1, 2, { 8.885, 0.0 }, { -4.549, 0.0 }, 0.2);
            const ENRTLMixedAqueous a(p);
            p.derivative = ENRTLDerivative::refinedBollas2008;
            const ENRTLMixedAqueous b(p);
            const std::vector<double> n = { 55.5, 2.0, 2.0 };
            std::vector<double> ga, gb;
            const ENRTLSolventState s = solvent(298.15, 3, false);
            a.lnGammaServed(298.15, n, s, ga);
            b.lnGammaServed(298.15, n, s, gb);
            verdict("H5: single salt, refined = Chen-Evans", maxAbs(ga, gb), 1e-10);
        }
        // H6: the refined switch refuses unequal alphas on one molecule's ion pairs (eqs 22-25).
        {
            ENRTLMixedAqueousParameters p;
            p.species = { { "water", 0, true, Mw, 3e-10 }, { "M", 1, false, 1.0, 3e-10 },
                          { "X", -1, false, 1.0, 3e-10 }, { "Y", -1, false, 1.0, 3e-10 } };
            p.allocate();
            p.setIonPair(0, 1, 2, { 8.0, 0.0 }, { -4.0, 0.0 }, 0.2);
            p.setIonPair(0, 1, 3, { 8.0, 0.0 }, { -4.0, 0.0 }, 0.3);
            p.derivative = ENRTLDerivative::refinedBollas2008;
            bool refused = false;
            try { ENRTLMixedAqueous k6(p); } catch (const std::invalid_argument&) { refused = true; }
            verdict("H6: refined refuses unequal alphas (eqs 22-25)", refused ? 0.0 : 1.0, 0.5);
        }
        // H7 (C715, 2026-12-15).  The refined derivative carries X_a / sum X_c' (Bollas et al. 2008
        //     eq 6, p. 1611): bounded on neutral states, unbounded where one charge sign is almost
        //     missing.  The speciation's cold start is such a state (every master free: HCO3- at its
        //     total, MEAH+ 0, H+ 1e-7 the only cation): ln gamma(MEAH+) was -3.2e6 and the Newton
        //     singular.  (a) MEAH+ ABSENT on a NEUTRAL state: the refined derivative is finite and
        //     equals a five-point FD through n_MEAH = 0 (n g_NRTL is analytic there), Euler holds;
        //     (b) the cold start: the refined pieces scale as sum X_a / sum X_c (x100 per decade of
        //     H+), and the SERVED value there is the Chen-Evans one, bit for bit.
        {
            const double T = 313.15;
            const ENRTLSolventState s = solvent(T, NS, true);
            //                        W      MEA    CO2     MEAH  H3O      MEACOO HCO3  CO3   OH
            std::vector<double> n = { 38.20, 0.6110, 1.0e-3, 0.0, 2.50001, 1.80, 0.60, 0.05, 1.0e-5 };
            std::vector<double> dN, inf, lr;
            kr.refinedPieces(T, n, dN, inf);
            const double h = 1.0e-4;
            auto f = [&](double d) { std::vector<double> m = n; m[MEAH] += d; return kr.terms(T, m, s).nrtl; };
            const double fd = (8.0 * (f(h) - f(-h)) - (f(2 * h) - f(-2 * h))) / (12.0 * h);
            verdict("H7a: MEAH+ absent, neutral: refined d(n g_NRTL)/dn_MEAH vs 5-point FD",
                    std::abs(dN[MEAH] - fd), 1e-8);
            kr.lnGammaServed(T, n, s, lr);
            double euler = 0.0;
            for (int i = 0; i < NS; ++i) euler += n[i] * lr[i];
            const double tot = kr.terms(T, n, s).total;
            verdict("H7a: MEAH+ absent, neutral: served refined, Euler (rel)",
                    kr.servesRefined(n) ? std::abs(euler - tot) / std::abs(tot) : 1.0, 1e-10);
            //  The absent ion's value is the limit of the present one: MEAH+ at 1e-9 (H+ lowered by
            //  as much, neutrality kept) moves every ln gamma by O(1e-9) only.
            {
                std::vector<double> m = n, lm;
                m[MEAH] = 1.0e-9; m[H3O] -= 1.0e-9;
                kr.lnGammaServed(T, m, s, lm);
                verdict("H7a: MEAH+ absent = limit of MEAH+ 1e-9, every ln gamma", maxAbs(lr, lm), 1e-6);
            }
            std::printf("     ln gamma*(MEAH+) absent on a neutral state: %.6f (dN %.6f, reference %.6f)\n",
                        lr[MEAH], dN[MEAH], inf[MEAH]);

            std::vector<double> c1 = { 50.53481, 7.016205, 0.0, 0.0, 1.0e-7, 0.0, 4.97449, 0.0, 0.0 };
            std::vector<double> c2 = c1;
            c2[H3O] = 1.0e-5;
            std::vector<double> d1, i1, d2, i2, sr, sc;
            kr.refinedPieces(T, c1, d1, i1);
            kr.refinedPieces(T, c2, d2, i2);
            const double scale = (d1[MEAH] - i1[MEAH]) / (d2[MEAH] - i2[MEAH]);
            std::printf("     cold start: refined pieces ln gamma*(MEAH+) = %.4e at H+ 1e-7, %.4e at 1e-5\n",
                        d1[MEAH] - i1[MEAH], d2[MEAH] - i2[MEAH]);
            verdict("H7b: cold start, refined pieces scale as sum X_a / sum X_c (|ratio/100 - 1|)",
                    std::abs(scale / 100.0 - 1.0), 1e-2);
            kr.lnGammaServed(T, c1, s, sr);
            kc.lnGammaServed(T, c1, s, sc);
            verdict("H7b: cold start (imbalance 1): served = Chen-Evans, not refined",
                    kr.servesRefined(c1) ? 1.0 : maxAbs(sr, sc), 0.0);
        }
    }

    std::printf("\n%s: %d failure(s)\n", failures ? "FAIL" : "PASS", failures);
    return failures ? 1 : 0;
}
