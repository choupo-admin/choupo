// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//  C682 S1: the phase boundary of a fixed composition by continuation
//  (src/unitOperations/saturation/SaturationLine.{H,cpp}; Michelsen & Mollerup 2007, Ch. 12).
//  The test reads ONLY the kernel's outputs.  Peng-Robinson, kij = 0, the critical constants of
//  data/standards/components.  The reference numbers are those of the C682 study, section 0.3:
//  an independent prototype (Python, own cubic solver, central differences) that shares the
//  equation of state and the constants -- they certify the ALGORITHM, not the model.  Three kinds
//  of number there were read on a parabola or a cubic of the prototype's SAMPLES and are replaced
//  here by the prototype's own converged points, re-run for this test on a fine grid: the maxima
//  (0.65: 69.8044 bar at 248.31 K, 253.2805 K; 0.50: 68.3984 bar, 268.9489 K; gas: 80.3498 bar,
//  258.5920 K) and the gas's critical point (bracketed by converged points at ln K = -+1e-3:
//  203.029-203.053 K, 58.803-58.833 bar; the study's table says 203.00 K, 58.77 bar).
//  (J) MEASURED, not asserted: one PC-SAFT envelope at two corrector tolerances.
//   (A) CH4 0.65 / ethane: critical point, cricondenbar, cricondentherm; the line closes;
//   (B) bubble T at 64 bar = 236.0738 K; the upper dew point 253.2290 K; the two false roots of
//       the study (240.18 K and 249.01 K, the spinodal temperatures) are NOT returned;
//   (C) 75 bar: no saturation point, by name, with the cricondenbar in the sentence;
//   (D) 69.8 bar (between the critical pressure and the maximum): two DEW points, no bubble point;
//   (E) at a temperature: bubble P at 240 K; two dew pressures at 250 K (retrograde);
//   (F) CH4 0.50 / ethane: dew T at 40 bar = 259.1819 K, bubble 220.3539 K, the critical point,
//       two BUBBLE points at 68.3 bar, none at 75 bar;
//   (G) the 7-component natural gas of M&M Fig. 12.1 traced through its critical point;
//   (H) the analytic Jacobian against the differenced one; a pure component refused by name;
//   (I) MEASURED, not asserted (study, open point 2): on how many points of the line the K door
//       with LABELLED roots (liquid for x, vapour for y) differs from the kernel's K.
//  Build and run from the repository root after `make all` (one line):
//    g++ -std=c++17 -O1 -Wall -Wextra -Wpedantic -Isrc test/saturation_line_check.cpp
//        -Lbuild/linux64Gcc -lchoupo -Wl,-rpath,$PWD/build/linux64Gcc
//        -o /tmp/saturation_line_check && /tmp/saturation_line_check
//    (the build directory is the one `make all` prints; CHOUPO_HOME or the cwd finds data/)
#include "unitOperations/saturation/SaturationLine.H"

#include "core/Dictionary.H"
#include "thermo/Database.H"
#include "thermo/ThermoPackage.H"
#include "thermo/ThermoPackageBuilder.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include "thermo/liquidProperty/DensityMethod.H"
#include "thermo/phase/Phase.H"
#include "thermo/pureFluid/PureFluidModel.H"
#include "thermo/vaporPressure/VaporPressureModel.H"

#include <cmath>
#include <cstdio>
#include <string>
#include <vector>

using namespace Choupo;
namespace sl = Choupo::saturationLine;

static int fails = 0;
static void check(bool ok, const std::string& what)
{
    std::printf("%s %s\n", ok ? "PASS" : "FAIL", what.c_str());
    if (!ok) ++fails;
}
static void near(scalar got, scalar want, scalar tol, const std::string& what)
{
    char b[256];
    std::snprintf(b, sizeof b, "%s: %.6f against %.6f (tolerance %.0e)", what.c_str(), got, want, tol);
    check(std::abs(got - want) <= tol, b);
}
static bool has(const std::string& s, const char* part) { return s.find(part) != std::string::npos; }

static ThermoPackage pengRobinson(const std::string& components, const Database& db)
{
    const std::string s =
        "recordType thermophysicalPropertySystem;\nschemaVersion 1;\n"
        "components ( " + components + " );\n"
        "equilibrium\n{\n    formulation phiPhi;\n"
        "    equationOfState { model PengRobinson; mixingRule vanDerWaalsOneFluid; binaryInteractions { } }\n"
        "    liquid { fugacityRoute equationOfState; root liquid; }\n"
        "    vapour { fugacityRoute equationOfState; root vapour; }\n}\n"
        "caloric\n{\n    energyBasis elementsDatum;\n"
        "    liquid { departureRoute equilibriumEquationOfState; root liquid; }\n"
        "    vapour { departureRoute equilibriumEquationOfState; root vapour; }\n}\n";
    return ThermoPackageBuilder::build(Dictionary::fromString(s, "saturation_line_check"), db);
}

static std::vector<const sl::Point*> ofKind(const sl::Answer& a, sl::Kind k)
{
    std::vector<const sl::Point*> v;
    for (const auto& c : a.crossings) if (c.p.kind == k) v.push_back(&c.p);
    return v;
}

static void describe(const char* name, const sl::Line& L)
{
    int maxIt = 0;
    for (const auto& p : L.points) maxIt = std::max(maxIt, p.newtonIterations);
    std::printf("INFO %s: %zu points, %d corrector solves, %d steps abandoned, analytic Jacobian %s,"
                " most iterations at a point %d\n     start: %s\n     stop:  %s\n",
                name, L.points.size(), L.correctorSolves, L.abandoned,
                L.analyticJacobian ? "yes" : "no", maxIt, L.start.c_str(), L.stop.c_str());
    if (L.critical) std::printf("     critical point %.4f K, %.4f bar\n", L.critical->T, L.critical->P / 1e5);
    if (L.maxP) std::printf("     cricondenbar %.4f bar at %.4f K\n", L.maxP->P / 1e5, L.maxP->T);
    if (L.maxT) std::printf("     cricondentherm %.4f K at %.4f bar\n", L.maxT->T, L.maxT->P / 1e5);
}

int main()
{
    VaporPressureModel::registerBuiltins();
    ActivityModel::registerBuiltins();
    PureFluidModel::registerBuiltins();
    liquidProperty::DensityMethod::registerBuiltins();
    EquationOfState::registerBuiltins();
    HeatCapacityModel::registerBuiltins();
    Phase::registerBuiltins();
    const Database db;

    // ---- CH4 / ethane ------------------------------------------------------
    const ThermoPackage binary = pengRobinson("CH4 ethane", db);
    {
        const sVector z = {0.65, 0.35};
        const sl::Line L = sl::trace(binary, z);
        describe("CH4 0.65 / ethane", L);
        // (A)
        check(L.closed, "(A) the line of the 0.65 mixture closes (comes back to the pressure floor)");
        check(L.critical.has_value() && L.maxP.has_value() && L.maxT.has_value(),
              "(A) critical point, cricondenbar and cricondentherm are found");
        if (L.critical && L.maxP && L.maxT)
        {
            near(L.critical->T, 247.98, 0.05, "(A) critical temperature / K");
            near(L.critical->P / 1e5, 69.80, 0.05, "(A) critical pressure / bar");
            near(L.maxP->P / 1e5, 69.8044, 1e-3, "(A) cricondenbar / bar");
            near(L.maxP->T, 248.307, 0.02, "(A) temperature of the cricondenbar / K");
            near(L.maxT->T, 253.2805, 1e-3, "(A) cricondentherm / K");
            near(L.maxT->P / 1e5, 62.66, 0.1, "(A) pressure of the cricondentherm / bar");
            check(std::abs(L.maxP->dXdS[3] / L.maxP->dXdS[L.maxP->X[0] != 0.0 ? 0 : 1]) < 1e-6,
                  "(A) at the cricondenbar d ln P / d ln K vanishes (a solved point, not a sample)");
        }
        // (B)
        {
            const sl::Answer a = sl::locate(binary, L, sl::Target::pressure, 64e5);
            const auto bub = ofKind(a, sl::Kind::bubble), dew = ofKind(a, sl::Kind::dew);
            check(a.crossings.size() == 2 && bub.size() == 1 && dew.size() == 1,
                  "(B) 64 bar: one bubble point and one dew point, nothing else");
            if (bub.size() == 1)
            {
                near(bub[0]->T, 236.0738, 1e-3, "(B) bubble T at x_CH4 0.65, 64 bar / K");
                near(bub[0]->incipient[0], 0.775503, 1e-5, "(B) y_CH4 of the incipient vapour");
                near(bub[0]->P / 1e5, 64.0, 1e-9, "(B) the point is AT the pressure asked / bar");
                check(bub[0]->residual < 1e-8, "(B) residual of the bubble point below 1e-8");
            }
            if (dew.size() == 1) near(dew[0]->T, 253.2290, 1e-3, "(B) upper dew T at 64 bar / K");
            bool falseRoot = false;
            for (const auto& c : a.crossings)
                if (std::abs(c.p.T - 240.18) < 0.5 || std::abs(c.p.T - 249.01) < 0.5) falseRoot = true;
            check(!falseRoot, "(B) the false roots 240.18 K and 249.01 K (spinodal) are not returned");
            for (scalar Pb : {60e5, 67e5, 69e5})
            {
                const sl::Answer a2 = sl::locate(binary, L, sl::Target::pressure, Pb);
                const auto b2 = ofKind(a2, sl::Kind::bubble);
                const scalar want = Pb == 60e5 ? 230.8843 : (Pb == 67e5 ? 240.5911 : 244.6063);
                if (b2.size() == 1) near(b2[0]->T, want, 1e-3, "(B) bubble T at " + std::to_string(int(Pb / 1e5)) + " bar / K");
                else check(false, "(B) one bubble point at " + std::to_string(int(Pb / 1e5)) + " bar");
            }
        }
        // (C)
        {
            const sl::Answer a = sl::locate(binary, L, sl::Target::pressure, 75e5);
            std::printf("INFO (C) %s\n", a.none.c_str());
            check(a.crossings.empty() && has(a.none, "no saturation point at 75.000 bar")
                  && has(a.none, "cricondenbar") && has(a.none, "69.80"),
                  "(C) 75 bar: 'no saturation point' by name, with the cricondenbar 69.80 bar");
        }
        // (D)
        {
            const sl::Answer a = sl::locate(binary, L, sl::Target::pressure, 69.8e5);
            const auto bub = ofKind(a, sl::Kind::bubble), dew = ofKind(a, sl::Kind::dew);
            check(bub.empty() && dew.size() == 2, "(D) 69.8 bar: two dew points and no bubble point");
            if (dew.size() == 2)
            {
                near(std::min(dew[0]->T, dew[1]->T), 248.0671, 2e-3, "(D) lower dew T at 69.8 bar / K");
                near(std::max(dew[0]->T, dew[1]->T), 248.5391, 2e-3, "(D) upper dew T at 69.8 bar / K");
            }
        }
        // (E)
        {
            const sl::Answer a = sl::locate(binary, L, sl::Target::temperature, 240.0);
            const auto bub = ofKind(a, sl::Kind::bubble);
            const auto dw = ofKind(a, sl::Kind::dew);
            check(a.crossings.size() == 2 && bub.size() == 1 && dw.size() == 1,
                  "(E) 240 K: one bubble pressure and the low-pressure dew pressure");
            if (bub.size() == 1) near(bub[0]->P / 1e5, 66.6436, 1e-3, "(E) bubble P at 240 K / bar");
            if (dw.size() == 1) std::printf("INFO (E) dew P at 240 K: %.4f bar\n", dw[0]->P / 1e5);
            const sl::Answer r = sl::locate(binary, L, sl::Target::temperature, 250.0);
            const auto dew = ofKind(r, sl::Kind::dew);
            check(r.crossings.size() == 2 && dew.size() == 2, "(E) 250 K: two dew pressures (retrograde), no bubble");
            if (dew.size() == 2)
            {
                near(std::min(dew[0]->P, dew[1]->P) / 1e5, 49.0019, 1e-3, "(E) lower dew P at 250 K / bar");
                near(std::max(dew[0]->P, dew[1]->P) / 1e5, 69.5340, 1e-3, "(E) upper dew P at 250 K / bar");
            }
            const sl::Answer n = sl::locate(binary, L, sl::Target::temperature, 260.0);
            std::printf("INFO (E) %s\n", n.none.c_str());
            check(n.crossings.empty() && has(n.none, "cricondentherm"), "(E) 260 K: none, the cricondentherm named");
        }
        // (H) Jacobian
        {
            scalar worst = 0.0;
            for (std::size_t k = 0; k < L.points.size(); k += 5)
                worst = std::max(worst, sl::jacobianMismatch(binary, L, L.points[k]));
            char b[160];
            std::snprintf(b, sizeof b, "(H) analytic Jacobian within 1e-5 of the differenced one along the line (worst %.1e)", worst);
            check(L.analyticJacobian && worst < 1e-5, b);
        }
        // (I) measured: the labelled-root K door against the kernel's K
        {
            int differs = 0, refused = 0, pseudo = 0;
            const EquationOfState& eos = binary.eos();
            for (const auto& p : L.points)
            {
                try
                {
                    const sVector K = binary.Kvec(p.T, p.P, z, p.incipient);
                    if (std::abs(std::log(K[0]) - p.lnK[0]) > 1e-6 || std::abs(std::log(K[1]) - p.lnK[1]) > 1e-6) ++differs;
                    if (eos.liquidRootIsPseudo(p.T, p.P, z) || eos.vapourRootIsPseudo(p.T, p.P, p.incipient)) ++pseudo;
                }
                catch (const std::exception&) { ++refused; }
            }
            std::printf("INFO (I) of %zu points of the line, the labelled-root K door (z as liquid, incipient as"
                        " vapour) differs from the kernel's K on %d, prices a pseudo-root on %d, refuses %d\n",
                        L.points.size(), differs, pseudo, refused);
        }
    }
    // (F)
    {
        const sVector z = {0.5, 0.5};
        sl::Line L;
        const sl::Answer a = sl::at(binary, z, sl::Target::pressure, 40e5, sl::Options(), &L);
        describe("CH4 0.50 / ethane", L);
        const auto bub = ofKind(a, sl::Kind::bubble), dew = ofKind(a, sl::Kind::dew);
        check(bub.size() == 1 && dew.size() == 1, "(F) 40 bar: one bubble and one dew point");
        if (dew.size() == 1)
        {
            near(dew[0]->T, 259.1819, 1e-3, "(F) dew T at y_CH4 0.5, 40 bar / K");
            near(dew[0]->incipient[0], 0.219176, 1e-5, "(F) x_CH4 of the incipient liquid");
        }
        if (bub.size() == 1) near(bub[0]->T, 220.3539, 1e-3, "(F) bubble T at 40 bar / K");
        if (L.critical)
        {
            near(L.critical->T, 265.72, 0.05, "(F) critical temperature / K");
            near(L.critical->P / 1e5, 68.28, 0.05, "(F) critical pressure / bar");
        }
        else check(false, "(F) critical point found");
        if (L.maxP) near(L.maxP->P / 1e5, 68.3984, 1e-3, "(F) cricondenbar / bar");
        else check(false, "(F) cricondenbar found");
        if (L.maxT) near(L.maxT->T, 268.9489, 1e-3, "(F) cricondentherm / K");
        const sl::Answer b = sl::locate(binary, L, sl::Target::pressure, 68.3e5);
        const auto bb = ofKind(b, sl::Kind::bubble);
        check(b.crossings.size() == 2 && bb.size() == 2, "(F) 68.3 bar: two bubble points and no dew point");
        if (bb.size() == 2)
        {
            near(std::min(bb[0]->T, bb[1]->T), 263.3290, 2e-3, "(F) lower bubble T at 68.3 bar / K");
            near(std::max(bb[0]->T, bb[1]->T), 265.6241, 2e-3, "(F) upper bubble T at 68.3 bar / K");
        }
        for (scalar Pd : {60e5, 66e5})
        {
            const sl::Answer a2 = sl::locate(binary, L, sl::Target::pressure, Pd);
            const auto d2 = ofKind(a2, sl::Kind::dew);
            if (d2.size() == 1) near(d2[0]->T, Pd == 60e5 ? 268.6703 : 268.4204, 1e-3,
                                     "(F) dew T at " + std::to_string(int(Pd / 1e5)) + " bar / K");
            else check(false, "(F) one dew point at " + std::to_string(int(Pd / 1e5)) + " bar");
        }
        const sl::Answer n = sl::locate(binary, L, sl::Target::pressure, 75e5);
        check(n.crossings.empty() && has(n.none, "cricondenbar") && has(n.none, "68.398"),
              "(F) 75 bar: none, the cricondenbar 68.398 bar named");
    }
    // (H) a pure component
    {
        bool refused = false;
        try { sl::trace(binary, {1.0, 0.0}); }
        catch (const std::exception& e) { refused = has(e.what(), "pure component"); }
        check(refused, "(H) a pure component is refused by name");
    }

    // ---- (G) the 7-component natural gas of M&M Fig. 12.1 --------------------
    {
        const ThermoPackage gas = pengRobinson("CH4 ethane propane nButane nPentane nHexane N2", db);
        const sVector z = {0.943, 0.027, 0.0074, 0.0049, 0.0027, 0.0010, 0.014};
        const sl::Line L = sl::trace(gas, z);
        describe("natural gas (7 components)", L);
        check(L.closed, "(G) the line of the natural gas closes");
        if (L.critical)
        {
            near(L.critical->T, 203.00, 0.05, "(G) critical temperature / K (the study's table; the book, its own EoS: 203.1)");
            near(L.critical->P / 1e5, 58.77, 0.05, "(G) critical pressure / bar (the study's table; the book: 58.9)");
            //  the prototype's two CONVERGED points at ln K_ref = -+1e-3 on either side
            check(L.critical->T > 203.0291 && L.critical->T < 203.0534
                  && L.critical->P / 1e5 > 58.8029 && L.critical->P / 1e5 < 58.8331,
                  "(G) critical point inside the bracket 203.0291-203.0534 K, 58.8029-58.8331 bar");
        }
        else check(false, "(G) critical point found");
        if (L.maxP)
        {
            near(L.maxP->P / 1e5, 80.3498, 1e-3, "(G) cricondenbar / bar (the book: 82.2 at 233 K)");
            near(L.maxP->T, 231.55, 0.1, "(G) temperature of the cricondenbar / K");
        }
        else check(false, "(G) cricondenbar found");
        if (L.maxT)
        {
            near(L.maxT->T, 258.5920, 1e-3, "(G) cricondentherm / K");
            near(L.maxT->P / 1e5, 37.03, 0.1, "(G) pressure of the cricondentherm / bar");
        }
        else check(false, "(G) cricondentherm found");
        const sl::Answer a = sl::locate(gas, L, sl::Target::pressure, 50.65e5);
        const auto bub = ofKind(a, sl::Kind::bubble), dew = ofKind(a, sl::Kind::dew);
        check(bub.size() == 1 && dew.size() == 1, "(G) 50.65 bar: one bubble and one dew point");
        if (bub.size() == 1) near(bub[0]->T, 196.3823, 2e-3, "(G) bubble T at 50.65 bar / K");
        if (dew.size() == 1) near(dew[0]->T, 256.9806, 2e-3, "(G) dew T at 50.65 bar / K");
        const sl::Answer r = sl::locate(gas, L, sl::Target::pressure, 70e5);
        const auto d2 = ofKind(r, sl::Kind::dew);
        check(r.crossings.size() == 2 && d2.size() == 2, "(G) 70 bar: two dew points (retrograde)");
        if (d2.size() == 2)
        {
            near(std::min(d2[0]->T, d2[1]->T), 212.2946, 2e-3, "(G) lower dew T at 70 bar / K");
            near(std::max(d2[0]->T, d2[1]->T), 248.5710, 2e-3, "(G) upper dew T at 70 bar / K");
        }
        const sl::Answer n = sl::locate(gas, L, sl::Target::pressure, 90e5);
        std::printf("INFO (G) %s\n", n.none.c_str());
        check(n.crossings.empty() && has(n.none, "no saturation point") && has(n.none, "cricondenbar"),
              "(G) 90 bar: 'no saturation point' by name");
        scalar worst = 0.0;
        for (std::size_t k = 0; k < L.points.size(); k += 7)
            worst = std::max(worst, sl::jacobianMismatch(gas, L, L.points[k]));
        char b[160];
        std::snprintf(b, sizeof b, "(H) natural gas: analytic Jacobian within 1e-5 of the differenced one (worst %.1e)", worst);
        check(worst < 1e-5, b);
    }

    // ---- (J) MEASURED, not asserted: one PC-SAFT envelope (study, open point 4) ----
    try
    {
        const std::string s =
            "recordType thermophysicalPropertySystem;\nschemaVersion 1;\ncomponents ( CH4 propane );\n"
            "equilibrium { formulation phiPhi; equationOfState { model PCSAFT; } }\n";
        const ThermoPackage saft = ThermoPackageBuilder::build(Dictionary::fromString(s, "saturation_line_check"), db);
        for (scalar tol : {1.0e-9, 1.0e-6})
        {
            sl::Options o;
            o.tolerance = tol;
            const sl::Line L = sl::trace(saft, {0.7, 0.3}, o);
            char name[96];
            std::snprintf(name, sizeof name, "(J) PC-SAFT CH4 0.7 / propane, tolerance %.0e", tol);
            describe(name, L);
        }
    }
    catch (const std::exception& e) { std::printf("INFO (J) PC-SAFT envelope not traced: %s\n", e.what()); }

    std::printf("%s: %d failure(s)\n", fails == 0 ? "saturation_line_check PASSED" : "saturation_line_check FAILED", fails);
    return fails == 0 ? 0 : 1;
}
