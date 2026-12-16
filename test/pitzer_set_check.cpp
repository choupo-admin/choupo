/*---------------------------------------------------------------------------*\
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later
  Part of Choupo (GPL-3.0-or-later); see NOTICE and AUTHORS.
\*---------------------------------------------------------------------------*/
/*---------------------------------------------------------------------------*\
  pitzer_set_check -- low-T slice L1a: the Pitzer parameter-SET home
  (src/thermo/electrolyte/PitzerSet.{H,cpp}) and its kernel leg.

  A SYNTHETIC two-record closed set (test/fixtures/pitzerSet/constant/parameters/
  Pitzer/Synth2: Na-Cl and K-Cl, an A_phi with an invT and an invT2 term) is read
  by PitzerSet::load and priced by PitzerHMW(set).  The probe writes the 1:1
  single-salt Pitzer equations itself (long double; Pitzer 1973: f^gamma, B^gamma,
  C^gamma = 1.5 Cphi, and the osmotic coefficient), with the SET's A_phi(T), and
  never calls a kernel function.

    1. pinned: gammaNamed and the osmotic coefficient of PitzerHMW(set) against
       the hand-built values, both salts, three T, three m, to 1e-13.
    2. I1: every series basis (invT2 among them) equals 0 at 298.15 K and its
       dDelta and d2Delta match a Richardson difference; the set's daPhi_dT too.
    3. I2: aPhi(298.15 K) == 0.391475 exactly.
    4. R-P1 .. R-P4 and the missing reason, each fired ONCE by name, each with a
       negative control that does not fire (an admitted trace ion; a repeated
       selection of the same set).

  Build and run FROM THE REPOSITORY ROOT (bin/curate/check_pitzer_set.py does):
    g++ -std=c++17 -O1 -Wall -Wextra -Wpedantic -I src -I . test/pitzer_set_check.cpp \
        -L build/linux64Gcc -lchoupo -Wl,-rpath,build/linux64Gcc -o /tmp/psc
    /tmp/psc      # one "PASS|FAIL <row> <value> <limit>" per row; exit 1 on FAIL
\*---------------------------------------------------------------------------*/

#include "thermo/electrolyte/PitzerHMW.H"
#include "thermo/electrolyte/PitzerSet.H"
#include "thermo/electrolyte/PitzerTemperatureSeries.H"
#include "thermo/electrolyte/SpeciationSolver.H"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <functional>
#include <iostream>
#include <memory>
#include <sstream>
#include <string>
#include <unistd.h>
#include <vector>

using namespace Choupo;
using namespace Choupo::electrolyte;

namespace {

int n_fail = 0, n_pass = 0;

void row(const std::string& name, double value, double limit)
{
    const bool ok = std::isfinite(value) && std::fabs(value) <= limit;
    (ok ? n_pass : n_fail)++;
    std::printf("%s %-58s %.3e %.1e\n", ok ? "PASS" : "FAIL", name.c_str(), value, limit);
}

void rowTrue(const std::string& name, bool ok)
{
    (ok ? n_pass : n_fail)++;
    std::printf("%s %-58s %d 1\n", ok ? "PASS" : "FAIL", name.c_str(), ok ? 1 : 0);
}

//  Does fn() throw a runtime_error whose text carries every needle?
bool refuses(const std::function<void()>& fn, const std::vector<std::string>& needles)
{
    try { fn(); }
    catch (const std::exception& e)
    {
        const std::string w = e.what();
        for (const auto& n : needles) if (w.find(n) == std::string::npos) return false;
        return true;
    }
    return false;
}

//  The hand-built 1:1 single salt (Pitzer 1973), A = A_phi (not 3 A_phi).
struct Salt { long double b0, b1, cphi; };

long double lnGammaPM(const Salt& s, long double m, long double A)
{
    const long double b = 1.2L, alpha = 2.0L, sq = std::sqrt(m);
    const long double f = -A * (sq / (1.0L + b * sq) + (2.0L / b) * std::log(1.0L + b * sq));
    const long double g = 1.0L - std::exp(-alpha * sq) * (1.0L + alpha * sq - alpha * alpha * m / 2.0L);
    const long double B = 2.0L * s.b0 + 2.0L * s.b1 * g / (alpha * alpha * m);
    return f + m * B + m * m * 1.5L * s.cphi;
}

long double osmotic(const Salt& s, long double m, long double A)
{
    const long double b = 1.2L, alpha = 2.0L, sq = std::sqrt(m);
    return 1.0L - A * sq / (1.0L + b * sq) + m * (s.b0 + s.b1 * std::exp(-alpha * sq))
         + m * m * s.cphi;
}

}

int main(int argc, char** argv)
{
    //  The fixture is a case tree: its constant/ is found by walking up from
    //  the cwd (RecordResolver localRecord), exactly as a case's own is.
    const std::string fx = argc > 1 ? argv[1] : "test/fixtures/pitzerSet";
    if (chdir(fx.c_str()) != 0)
    {
        std::printf("FAIL fixture directory %s not found\n", fx.c_str());
        return 1;
    }
    std::ostringstream quiet;
    auto* oldBuf = std::cerr.rdbuf(quiet.rdbuf());   // [pitzer-set], [set-open] lines

    // ---- the set
    const auto set = PitzerSet::load("Synth2");
    const double A0 = 0.391475;

    // ---- 3. I2
    rowTrue("I2: aPhi(298.15 K) == 0.391475 exactly", set->aPhi(298.15) == A0);
    rowTrue("I2: the set's two members and its closed flag read",
            set->closed && set->pairs().size() == 2 && set->admitsIon("K")
            && set->admitsIon("H") && set->admitsIon("OH") && !set->admitsIon("Mg"));

    // ---- 2. I1: every basis, invT2 included
    {
        const double T0pole = 250.0, T0pole2 = 400.0;
        struct B { const char* w; bool pole; double T0; };
        const B bases[] = {{"T", 0, 0}, {"T2", 0, 0}, {"T3", 0, 0}, {"invT", 0, 0}, {"lnT", 0, 0},
                           {"invTminusT0", 1, T0pole}, {"invT0minusT", 1, T0pole2},
                           {"lnTminusT0", 1, T0pole}, {"invT2", 0, 0}};
        double zero = 0.0, d1 = 0.0, d2 = 0.0;
        for (const auto& b : bases)
        {
            TemperatureSeries ts;
            ts.add(b.w, 0.7, b.pole, b.T0, std::string("pitzer_set_check ") + b.w);
            zero = std::max(zero, std::fabs(ts.delta(298.15)));
            for (double T : {280.0, 298.15, 330.0})
            {
                const double h = 0.1;
                const double fd1 = (ts.delta(T + h) - ts.delta(T - h)) / (2 * h);
                const double fd1b = (ts.delta(T + h / 2) - ts.delta(T - h / 2)) / h;
                const double r1 = (4 * fd1b - fd1) / 3;                     // Richardson
                const double fd2 = (ts.dDelta(T + h) - ts.dDelta(T - h)) / (2 * h);
                const double fd2b = (ts.dDelta(T + h / 2) - ts.dDelta(T - h / 2)) / h;
                const double r2 = (4 * fd2b - fd2) / 3;
                d1 = std::max(d1, std::fabs(r1 - ts.dDelta(T)) / std::fabs(ts.dDelta(T)));
                d2 = std::max(d2, std::fabs(r2 - ts.d2Delta(T)) / std::fabs(ts.d2Delta(T)));
            }
        }
        row("I1: every series is 0 at 298.15 K (9 bases)", zero, 0.0);
        row("I1: dDelta vs Richardson, 9 bases x 3 T (relative)", d1, 1e-9);
        row("I1: d2Delta vs Richardson, 9 bases x 3 T (relative)", d2, 1e-8);
        //  invT2 alone, against its closed form (-2/T^3, 6/T^4) and the set's A_phi slope.
        TemperatureSeries t2;
        t2.add("invT2", 1.0, false, 0.0, "pitzer_set_check invT2");
        const double T = 313.15;
        row("I1: invT2 dDelta == -2/T^3 (relative)",
            (t2.dDelta(T) + 2.0 / (T * T * T)) / (2.0 / (T * T * T)), 1e-14);
        row("I1: invT2 d2Delta == 6/T^4 (relative)",
            (t2.d2Delta(T) - 6.0 / (T * T * T * T)) / (6.0 / (T * T * T * T)), 1e-14);
        double dA = 0.0;
        for (double Tk : {273.15, 298.15, 333.15})
        {
            const double h = 0.25;
            const double a = (set->aPhi(Tk + h) - set->aPhi(Tk - h)) / (2 * h);
            const double b2 = (set->aPhi(Tk + h / 2) - set->aPhi(Tk - h / 2)) / h;
            dA = std::max(dA, std::fabs((4 * b2 - a) / 3 - set->daPhi_dT(Tk)) / std::fabs(set->daPhi_dT(Tk)));
        }
        row("I1: the set's daPhi_dT vs Richardson of aPhi (relative)", dA, 1e-9);
        rowTrue("I1: A_phi moves with T through invT AND invT2 (273 vs 333 K)",
                set->aPhi(273.15) != set->aPhi(333.15)
                && std::fabs(set->aPhi(333.15) - A0 - (-70.0 * (1.0 / 333.15 - 1.0 / 298.15)
                     + 3000.0 * (1.0 / (333.15 * 333.15) - 1.0 / (298.15 * 298.15)))) < 1e-15);
    }

    // ---- 1. pinned == hand-built kernel
    {
        const PitzerHMW model(set);
        const Salt na{0.0765L, 0.2664L, 0.00127L}, kc{0.04835L, 0.2122L, -0.00084L};
        double worstG = 0.0, worstP = 0.0;
        for (int salt = 0; salt < 2; ++salt)
        {
            const std::string cat = salt ? "K" : "Na";
            const Salt& s = salt ? kc : na;
            for (double T : {273.15, 298.15, 333.15})
                for (double m : {0.1, 1.0, 3.0})
                {
                    IonState st;
                    st.name = {cat, "Cl"};
                    st.molality = {m, m};
                    st.charge = {1.0, -1.0};
                    st.I = m;
                    st.T = T;
                    const ActivityResult r = model.evaluate(st, T);
                    const long double A = set->aPhi(T);
                    const double lg = 0.5 * (std::log(r.gammaNamed(cat, 1.0))
                                           + std::log(r.gammaNamed("Cl", -1.0)));
                    worstG = std::max(worstG, std::fabs(lg - (double)lnGammaPM(s, m, A)));
                    worstP = std::max(worstP, std::fabs(r.osmotic() - (double)osmotic(s, m, A)));
                }
        }
        row("pinned: ln gamma+- of PitzerHMW(set) vs hand-built, 18 states", worstG, 1e-13);
        row("pinned: osmotic coefficient of PitzerHMW(set) vs hand-built", worstP, 1e-13);
        //  The set's A_phi is the one used: the tree kernel (no set) prices NaCl differently.
        IonState st;
        st.name = {"Na", "Cl"};  st.molality = {1.0, 1.0};  st.charge = {1.0, -1.0};
        st.I = 1.0;  st.T = 333.15;
        const double gSet = PitzerHMW(set).evaluate(st, 333.15).gammaNamed("Na", 1.0);
        const double gTree = PitzerHMW().evaluate(st, 333.15).gammaNamed("Na", 1.0);
        rowTrue("the set's A_phi and records move the answer vs the tree", gSet != gTree);
    }

    // ---- 4. the refusals, each once
    rowTrue("R-P1: a foreign ion (Mg) in a closed set refuses",
            refuses([&] { set->checkIonsInPlay({"Na", "Cl", "Mg"}, {1.0, -1.0, 2.0}); },
                    {"R-P1", "Mg"}));
    rowTrue("R-P1 control: a member ion, an admitted trace ion and a neutral do not",
            !refuses([&] { set->checkIonsInPlay({"Na", "K", "Cl", "H", "OH", "CO2"},
                                                {1.0, 1.0, -1.0, 1.0, -1.0, 0.0}); }, {""}));
    rowTrue("R-P2: a member without the set's convention refuses at load",
            refuses([&] { PitzerSet::load("SynthNoConv"); }, {"R-P2", "convention"}));
    rowTrue("R-P4: an unknown set refuses by name",
            refuses([&] { PitzerSet::load("NoSuchSet"); }, {"R-P4", "NoSuchSet"}));
    PitzerSet::resetSelectionForTest();
    rowTrue("missing reason: select() with an empty reason refuses",
            refuses([&] { PitzerSet::select("Synth2", "", "check"); }, {"reason"}));
    rowTrue("missing reason: nothing was selected by the refusal",
            PitzerSet::selected().empty());
    rowTrue("select: the first selection records (name, reason)",
            PitzerSet::select("Synth2", "synthetic fixture", "check") != nullptr
            && PitzerSet::selected() == "Synth2");
    rowTrue("R-P3 control: the same set again is a no-op",
            !refuses([&] { PitzerSet::select("Synth2", "again", "check2"); }, {""}));
    rowTrue("R-P3: a second, different set refuses",
            refuses([&] { PitzerSet::select("SynthB", "other", "check3"); }, {"R-P3", "SynthB"}));
    PitzerSet::resetSelectionForTest();

    // ---- D6 (low-T L1b): the eq-32 loader against ColdChem.dat, 4 temperatures
    //  Toner & Catling 2017b (J. Chem. Eng. Data 62, 3151) Table 11, journal
    //  p. 3163 (page M of the ASAP PDF; read on the page image, 200 dpi):
    //  ln K = a0 + a1(1/T-1/Tr) + a2 ln(T/Tr) + a3(T-Tr) + a4(T^2-Tr^2)
    //         + a5(1/T^2-1/Tr^2).  ColdChem.dat prints the same row as PHREEQC
    //  -analytic A1..A6 (log10 K = A1 + A2 T + A3/T + A4 log10 T + A5/T^2 + A6 T^2).
    //  The limit is the PAGE's precision: Table 11 prints 7 significant digits
    //  and ColdChem was built from the unrounded fit, so each A_i differs from
    //  the page-derived one by up to 3e-7 relative (measured: ice 1e-8..9e-8,
    //  halite up to 3e-7).  The loader's exactness is the eq-32 row (1e-12); the
    //  ColdChem row is the independent check at the page's digits, 1e-6, taken
    //  relative to the sum of the absolute terms.
    {
        struct Probe { const char* name; std::vector<double> a; std::array<double,6> cc; };
        const std::vector<Probe> probes = {
            {"ice", {2.378262e-01, 8.033261e+02, 3.654094e+00, 1.178913e-02, -1.173369e-05, -1.731021e+04},
             {-1.10976341E+01, 5.11995404E-03, 3.48880086E+02, 3.65409383E+00, -7.51772938E+03, -5.09587694E-06}},
            {"halite", {3.659521e+00, 3.252065e+03, 4.375405e+01, -1.642877e-01, 7.855043e-05, -1.660947e+05},
             {-9.23625740E+01, -7.13492206E-02, 1.41235386E+03, 4.37540523E+01, -7.21340330E+04, 3.41140194E-05}}};
        const double Ts[4] = {298.15, 273.15, 248.15, 223.15};
        for (const auto& pr : probes)
        {
            KTcorrection kt;  double lk25 = 0.0;
            toner32ToAnalytic(pr.a, kt, lk25);
            double worst = 0.0, worstEq = 0.0;
            for (double T : Ts)
            {
                const double l10 = std::log(10.0), Tr = 298.15;
                auto ana = [&](const std::array<double,6>& c)
                { return c[0] + c[1]*T + c[2]/T + c[3]*std::log10(T) + c[4]/(T*T) + c[5]*T*T; };
                auto mag = [&](const std::array<double,6>& c)
                { return std::fabs(c[0]) + std::fabs(c[1]*T) + std::fabs(c[2]/T)
                       + std::fabs(c[3]*std::log10(T)) + std::fabs(c[4]/(T*T)) + std::fabs(c[5]*T*T); };
                const double engine = ana(kt.a);
                worst = std::max(worst, std::fabs(engine - ana(pr.cc)) / mag(pr.cc));
                const auto& a = pr.a;
                const double eq32 = (a[0] + a[1]*(1/T - 1/Tr) + a[2]*std::log(T/Tr) + a[3]*(T - Tr)
                                    + a[4]*(T*T - Tr*Tr) + a[5]*(1/(T*T) - 1/(Tr*Tr))) / l10;
                worstEq = std::max(worstEq, std::fabs(engine - eq32));
            }
            row(std::string("D6: ") + pr.name + " toner32ToAnalytic vs ColdChem log K, 4 T (rel to term sum)",
                worst, 1e-6);
            row(std::string("D6: ") + pr.name + " toner32ToAnalytic vs eq 32 as printed, 4 T (abs log10)",
                worstEq, 1e-12);
            row(std::string("D6: ") + pr.name + " logK25 == a0/ln10", lk25 - pr.a[0] / std::log(10.0), 1e-15);
        }
    }

    std::cerr.rdbuf(oldBuf);
    std::printf("%s  %d PASS  %d FAIL\n", n_fail == 0 ? "PITZER_SET_OK" : "PITZER_SET_FAIL",
                n_pass, n_fail);
    return n_fail == 0 ? 0 : 1;
}
