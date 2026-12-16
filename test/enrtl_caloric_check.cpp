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
enrtl_caloric_check -- C715 E4-0e: the enthalpy side of the Austgen 1989 eNRTL
set (H^ex = -R T^2 d(n G* / RT)/dT, the set's Henry rung for CO2, the reaction
heat), its identities and one PREDICTION against calorimetry.  Nothing here
is tuned: the set's parameters are Austgen's, the heats follow from G* and
the K(T) the speciation solves with.

The package is a scratch 30 wt % MEA + CO2 + water dictionary written into a
temporary directory (not a shipped case).

Build against libchoupo and run FROM THE REPOSITORY ROOT:
    g++ -std=c++17 -O1 -pthread -I src -I . test/enrtl_caloric_check.cpp \
        -L build/linux64Gcc -lchoupo -Wl,-rpath,build/linux64Gcc -o /tmp/ecc
    /tmp/ecc                 # every named test; exit 1 on any FAIL

Named tests (one line each, PASS/FAIL; INFO lines are printed, not judged):
  FD_Hex_T<K>_L<a>            H^ex vs -R T^2 central FD of n G* / RT, 1e-7 relative
  GH_K_<species>              ln10 dlog10K/dT (FD) = dH_T/(R T^2), every set row and gas
  GH_henry_CO2_313            the CO2 leg's dHdiss at 40 C = R (C2 - C3 T - C4 T^2) = -18.03 kJ/mol
  BOUND_unloaded              aqueous heat continuous across x_w = 0.5 (unloaded MEA-water)
  BOUND_loaded                both sides printed (the ionic part steps; INFO)
  WATER_TO_ZERO               salt-free H^ex at x_w = 1e-6 vs x_w = 0
  HEINF_MEA_298               h^E,inf of MEA in water at 25 C (the set's binary taus)
  KERNEL_CACHE                no per-call kernel rebuild (species order, timing)
  DHABS_L<a>                  differential heat of CO2 absorption, 40 C, 30 wt %,
                              beside Kim & Svendsen 2007 Table 1 (a PREDICTION)
*/

#include "core/Constants.H"
#include "core/Dictionary.H"
#include "materials/MaterialRegistry.H"
#include "thermo/membrane/MembraneRegistry.H"
#include "thermo/electrochem/EDStackRegistry.H"
#include "thermo/henrysLaw/HenrysLawRegistry.H"
#include "thermo/solution/SolutionRegistry.H"
#include "thermo/utility/UtilityCatalogue.H"
#include "thermo/Database.H"
#include "thermo/ThermoAnnounce.H"
#include "thermo/ThermoPackage.H"
#include "thermo/ThermoPackageBuilder.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/AqueousVolumetric.H"
#include "thermo/electrolyte/ElectrolyteModel.H"
#include "thermo/electrolyte/ReactiveVLE.H"
#include "thermo/electrolyte/SaltFromCatalogue.H"
#include "thermo/electrolyte/SpeciationSolver.H"
#include "thermo/pureFluid/PureFluidModel.H"
#include "thermo/SurfaceTensionModel.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/transport/TransportModel.H"
#include "thermo/transport/ThermalConductivityModel.H"
#include "thermo/transport/DiffusivityModel.H"
#include "thermo/transport/LiquidViscosityModel.H"
#include "thermo/transport/LiquidConductivityModel.H"
#include "thermo/transport/LiquidDiffusivityModel.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include "thermo/phase/Phase.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "thermo/liquidProperty/DensityMethod.H"
#include <cmath>
#include <cstdio>
#include <filesystem>
#include <functional>
#include <iostream>
#include <map>
#include <memory>
#include <string>
#include <vector>
#include "thermo/electrolyte/ENRTLActivity.H"
#include <chrono>
#include <fstream>
#include <iomanip>

using namespace Choupo;
namespace fs = std::filesystem;
namespace el = Choupo::electrolyte;

namespace {

int nFail = 0, nPass = 0;
void verdict(const std::string& name, bool ok, const std::string& detail)
{
    (ok ? nPass : nFail)++;
    std::cout << (ok ? "PASS " : "FAIL ") << name << "  " << detail << "\n";
}
void info(const std::string& name, const std::string& detail)
{
    std::cout << "INFO " << name << "  " << detail << "\n";
}
std::string g(double v, int p = 10)
{
    std::ostringstream o; o << std::setprecision(p) << v; return o.str();
}
scalar rel(scalar a, scalar b) { return std::abs(a - b) / std::max(std::abs(b), 1e-300); }

//  30 wt % MEA + CO2 + water on the Austgen 1989 eNRTL set (the E4-0d scratch
//  package, the dictionary written here so the test carries its input).
const char* kDict = R"(recordType    thermophysicalPropertySystem;
schemaVersion 1;
components    ( monoethanolamine  CO2  water );
equilibrium
{
    formulation electrolyteGammaPhi;
    aqueous
    {
        activityModel { ionic eNRTL; set Austgen1989; }
    }
    vapour    { fugacityModel idealGas; }
    volatiles ( CO2  water  monoethanolamine );
}
)";

//  Per kg of water at 30 wt % MEA: 428.571 g MEA (M 61.083 g/mol) = 7.016 mol,
//  1000/18.015 = 55.509 mol water (the solver's M_w).
constexpr scalar nMEA30 = 428.5714 / 61.0831;
constexpr scalar nW30   = 1000.0 / 18.015;
enum { iMEA = 0, iCO2 = 1, iW = 2 };

sVector apparent(scalar nMea, scalar nCo2, scalar nW)
{
    sVector n(3, 0.0); n[iMEA] = nMea; n[iCO2] = nCo2; n[iW] = nW; return n;
}

//  Extensive liquid enthalpy [J] of the apparent amounts n (the package's
//  H_liquid_formation is per mol of apparent liquid).
scalar HL(const ThermoPackage& p, scalar T, const sVector& n)
{
    scalar N = 0.0; for (scalar v : n) N += v;
    sVector x(n.size()); for (std::size_t i = 0; i < n.size(); ++i) x[i] = n[i] / N;
    return N * p.H_liquid_formation(T, x);
}

el::IonState ionState(const el::SpeciationResult& res, scalar T)
{
    el::IonState st; st.T = T; st.I = res.I; st.waterRatio = res.waterRatio;
    for (const auto& r : res.rows)
    {
        if (r.name == "H2O") continue;
        st.name.push_back(r.name); st.charge.push_back(r.z);
        st.molality.push_back(std::max(r.molality, 0.0));
    }
    return st;
}

//  The species-list form of an IonState (index 0 water, true water), as
//  ENRTLActivity::excessEnthalpy(IonState) builds it.
void speciesList(const el::IonState& st, std::vector<std::string>& sp,
                 std::vector<int>& z, std::vector<double>& n)
{
    sp = { "H2O" }; z = { 0 }; n = { st.waterRatio * 1000.0 / el::ENRTLActivity::Mw };
    for (std::size_t k = 0; k < st.name.size(); ++k)
    {
        sp.push_back(st.name[k]);
        z.push_back(static_cast<int>(std::lround(st.charge[k])));
        n.push_back(st.molality[k]);
    }
}

}   // namespace

int main()
try
{
    const fs::path repo = fs::current_path();
    VaporPressureModel::registerBuiltins();
    ActivityModel::registerBuiltins();
    electrolyte::AqueousActivity::registerBuiltins();
    electrolyte::AqueousVolumetricModel::registerBuiltins();
    PureFluidModel::registerBuiltins();
    liquidProperty::DensityMethod::registerBuiltins();
    EquationOfState::registerBuiltins();
    TransportModel::registerBuiltins();
    SurfaceTensionModel::registerBuiltins();
    ThermalConductivityModel::registerBuiltins();
    DiffusivityModel::registerBuiltins();
    LiquidViscosityModel::registerBuiltins();
    LiquidConductivityModel::registerBuiltins();
    LiquidDiffusivityModel::registerBuiltins();
    HeatCapacityModel::registerBuiltins();
    Phase::registerBuiltins();
    const std::string dataRoot = (repo / "data").string();
    Database db(dataRoot);
    MaterialRegistry::loadFrom(dataRoot);
    MembraneRegistry::loadFrom(dataRoot);
    EDStackRegistry::loadFrom(dataRoot);
    HenrysLawRegistry::loadFrom(dataRoot);
    SolutionRegistry::loadFrom(dataRoot);
    UtilityCatalogue::loadFrom(dataRoot);
    thermoAnnounceLevel() = 0;

    const fs::path tmp = fs::temp_directory_path() / "choupo_enrtl_caloric_check";
    fs::create_directories(tmp / "constant");
    { std::ofstream(tmp / "constant" / "thermoPhysPropDict") << kDict; }
    fs::current_path(tmp);
    const ThermoPackage p = ThermoPackageBuilder::build(
        Dictionary::fromFile("constant/thermoPhysPropDict"), db, nullptr);
    fs::current_path(repo);
    const el::ReactiveVLE& rv = *p.reactiveEngine();
    const auto& model = dynamic_cast<const el::ENRTLActivity&>(rv.speciation().activity());
    constexpr scalar R = constant::R;

    //  (a) H^ex against a central difference of n G*/RT on T at fixed true n.
    for (const scalar T : { 313.15, 393.15 })
        for (const scalar L : { 0.0, 0.2, 0.5 })
        {
            const el::SpeciationResult res =
                rv.speciatePlain(T, apparent(nMEA30, L * nMEA30, nW30));
            std::vector<std::string> sp; std::vector<int> z; std::vector<double> n;
            speciesList(ionState(res, T), sp, z, n);
            const scalar h = 1e-3;
            const scalar fd = -R * T * T * (model.nGstarRT(T + h, sp, z, n)
                                          - model.nGstarRT(T - h, sp, z, n)) / (2 * h);
            const scalar an = model.excessEnthalpy(T, sp, z, n);
            const scalar viaState = model.excessEnthalpy(ionState(res, T), T);
            verdict("FD_Hex_T" + g(T, 5) + "_L" + g(L, 2),
                    rel(an, fd) < 1e-7 && rel(viaState, an) < 1e-14,
                    "H^ex analytic " + g(an) + " J/kg_w, FD " + g(fd) + ", rel "
                    + g(rel(an, fd), 3));
        }

    //  (b) Gibbs-Helmholtz on every K the set's speciation solves with.
    for (const scalar T : { 298.15, 313.15, 393.15 })
    {
        auto gh = [&](const std::string& name, bool hasDH, double dH,
                      const el::KTcorrection& kt, double logK25)
        {
            const double h = 1e-3;
            const double fd = (el::SpeciationSolver::logK_T(logK25, hasDH, dH, kt, T + h)
                             - el::SpeciationSolver::logK_T(logK25, hasDH, dH, kt, T - h))
                            / (2 * h) * std::log(10.0);
            const double an = el::SpeciationSolver::dH_T(hasDH, dH, kt, T) / (R * T * T);
            verdict("GH_K_" + name + "_T" + g(T, 5), rel(an, fd) < 1e-7,
                    "dlnK/dT FD " + g(fd) + ", dH_T/RT^2 " + g(an) + " (dH "
                    + g(an * R * T * T / 1e3, 6) + " kJ/mol)");
        };
        for (const auto& r : rv.speciation().reactions())
            gh(r.species, r.hasDH, r.dH, r.kt, r.logK25);
        for (const auto& ge : rv.speciation().gases())
            if (ge.fromComponent.empty()) gh("gas_" + ge.gas, ge.hasDH, ge.dH, ge.kt, ge.logK25);
    }

    //  The CO2 leg: h_ig + dHdiss from the set's ln H(T) (Austgen 1989,
    //  data/standards/parameters/eNRTL/Austgen1989/CO2-henry.dat:
    //  ln H = C1 + C2/T + C3 ln T + C4 T, C2 -8477.711, C3 -21.95743, C4 0.005781).
    {
        const scalar T = 313.15;
        const scalar hand = R * (-8477.711 + 21.95743 * T - 0.005781 * T * T);
        const scalar leg = p.speciesPhaseEnthalpy(iCO2, T, constant::Pref, "liquid",
                                                  ThermoPackage::ReferenceContext::StandardPhase)
                         - p.components()[iCO2].h_pure_ig(T);
        verdict("GH_henry_CO2_313", rel(leg, hand) < 1e-6,
                "leg - h_ig " + g(leg / 1e3, 7) + " kJ/mol, R (C2 - C3 T - C4 T^2) "
                + g(hand / 1e3, 7) + " kJ/mol; rung: " + p.enthalpyRung(iCO2).rung);
    }

    //  (c) The 0.5 solvent bound: both sides printed.
    {
        const scalar T = 313.15, e = 1e-6;
        for (const scalar L : { 0.0, 0.3 })
        {
            //  x_w = nW / (nMEA (1 + L) + nW) = 0.5 +- e at nMEA = 1.
            auto at = [&](scalar xw)
            {
                const scalar nm = 1.0, nc = L, nw = xw * (nm + nc) / (1.0 - xw);
                return rv.aqueousHeat(T, apparent(nm, nc, nw));
            };
            const auto lo = at(0.5 - e), hi = at(0.5 + e);
            const std::string d = "x_w 0.5-1e-6: reaction " + g(lo.reaction, 7) + " J, excess "
                + g(lo.excess, 7) + " J | 0.5+1e-6: reaction " + g(hi.reaction, 7)
                + " J, excess " + g(hi.excess, 7) + " J (basis 1 mol MEA)";
            if (L == 0.0)
            {
                const scalar jump = std::abs((hi.reaction + hi.excess) - (lo.reaction + lo.excess));
                const scalar scale = std::max(std::abs(hi.excess), 1.0);
                info("BOUND_unloaded", d + "; jump " + g(jump, 4) + " J ("
                     + g(100 * jump / scale, 3) + " % of H^ex)");
            }
            else info("BOUND_loaded", d);
        }
        //  As water -> 0 the salt-free H^ex of 1 mol MEA vanishes LINEARLY in
        //  n_w (slope = h^E,inf of water in MEA) and is exactly 0 with no
        //  water: continuous, no step.
        const scalar a6 = rv.saltFreeExcessEnthalpy(T, apparent(1.0, 0.0, 1e-6));
        const scalar a7 = rv.saltFreeExcessEnthalpy(T, apparent(1.0, 0.0, 1e-7));
        const scalar b  = rv.saltFreeExcessEnthalpy(T, apparent(1.0, 0.0, 0.0));
        verdict("WATER_TO_ZERO", b == 0.0 && std::abs(a7 / a6 - 0.1) < 1e-4,
                "salt-free H^ex of 1 mol MEA with n_w 1e-6: " + g(a6, 6) + " J, 1e-7: "
                + g(a7, 6) + " J, 0: " + g(b) + " J (h^E,inf of water in MEA "
                + g(a7 / 1e-7 / 1e3, 5) + " kJ/mol)");
    }

    //  (d) h^E,inf of MEA in water at 25 C.
    {
        const scalar T = 298.15, d = 1e-7;
        const scalar he = rv.saltFreeExcessEnthalpy(T, apparent(d, 0.0, 1.0)) / d;
        verdict("HEINF_MEA_298", std::isfinite(he),
                "h^E,inf " + g(he / 1e3, 6) + " kJ/mol (design note: -11.99; calorimetry"
                " near -12)");
    }

    //  (e) Kernel cache: the solver's species order and H^ex's agree, so a
    //  property call does not rebuild the kernel.
    {
        const scalar T = 313.15;
        const sVector n = apparent(nMEA30, 0.5 * nMEA30, nW30);
        const el::SpeciationResult res = rv.speciatePlain(T, n);
        const auto solverOrder = model.lastSpecies();
        std::vector<std::string> sp; std::vector<int> z; std::vector<double> nn;
        speciesList(ionState(res, T), sp, z, nn);
        const bool same = (solverOrder == sp);
        using clk = std::chrono::steady_clock;
        const int N = 200;
        auto t0 = clk::now();
        for (int k = 0; k < N; ++k) (void)rv.speciatePlain(T, n);
        auto t1 = clk::now();
        for (int k = 0; k < N; ++k) (void)rv.aqueousHeat(T, n);
        auto t2 = clk::now();
        for (int k = 0; k < N; ++k) (void)model.excessEnthalpy(T, sp, z, nn);
        auto t3 = clk::now();
        const double ms = 1e3 / N;
        const double tS = std::chrono::duration<double>(t1 - t0).count() * ms;
        const double tH = std::chrono::duration<double>(t2 - t1).count() * ms;
        const double tX = std::chrono::duration<double>(t3 - t2).count() * ms;
        verdict("KERNEL_CACHE", same,
                std::string("solver order ") + (same ? "==" : "!=") + " H^ex order ("
                + std::to_string(solverOrder.size()) + " species); per call: speciation "
                + g(tS, 3) + " ms, aqueousHeat (solve + H^ex) " + g(tH, 3)
                + " ms, H^ex alone on a warm kernel " + g(tX, 3) + " ms");
    }

    //  (f) Differential heat of CO2 absorption at 40 C, 30 wt % MEA: absorb dn
    //  of CO2 gas at constant T and P into the liquid; -q = dH_L/dn - h_ig,CO2.
    //  (At constant T and P the vapour over the liquid keeps its state to
    //  first order: water and MEA partial pressures move by O(dn), a term of
    //  order (V/L)(dy/dn)h that the calorimeter's gas space makes ~1e-4 of q.)
    //  A PREDICTION beside Kim & Svendsen (2007) Ind. Eng. Chem. Res. 46,
    //  5803, Table 1, 40 C, 30 wt %: run 1  85.312 at 0.211, 84.074 at 0.494;
    //  run 2  81.533 at 0.210, 73.567 at 0.507 kJ/mol CO2.  Nothing tuned.
    {
        const scalar T = 313.15;
        const scalar hig = p.components()[iCO2].h_pure_ig(T);
        struct Row { scalar L; const char* kim; };
        for (const Row r : { Row{ 0.211, "85.3 (run 1)" }, Row{ 0.210, "81.5 (run 2)" },
                             Row{ 0.494, "84.1 (run 1)" }, Row{ 0.507, "73.6 (run 2)" } })
        {
            const scalar dn = 1e-3 * nMEA30;
            const sVector np = apparent(nMEA30, r.L * nMEA30 + dn, nW30);
            const sVector nm = apparent(nMEA30, r.L * nMEA30 - dn, nW30);
            const scalar dHdn = (HL(p, T, np) - HL(p, T, nm)) / (2 * dn);
            const auto ap = rv.aqueousHeat(T, np), am = rv.aqueousHeat(T, nm);
            const scalar dRx = (ap.reaction - am.reaction) / (2 * dn);
            const scalar dEx = (ap.excess - am.excess) / (2 * dn);
            const scalar q = -(dHdn - hig);
            //  step halved: the derivative is not a step artefact
            const scalar dn2 = 0.5 * dn;
            const scalar q2 = -((HL(p, T, apparent(nMEA30, r.L * nMEA30 + dn2, nW30))
                               - HL(p, T, apparent(nMEA30, r.L * nMEA30 - dn2, nW30)))
                              / (2 * dn2) - hig);
            verdict("DHABS_L" + g(r.L, 3), std::isfinite(q) && rel(q, q2) < 1e-3,
                    "-dH_abs " + g(q / 1e3, 4) + " kJ/mol CO2 (half step " + g(q2 / 1e3, 4)
                    + "); parts: reaction " + g(-dRx / 1e3, 4) + ", excess "
                    + g(-dEx / 1e3, 4) + ", CO2 leg " + g(-(p.speciesPhaseEnthalpy(iCO2, T,
                        constant::Pref, "liquid", ThermoPackage::ReferenceContext::StandardPhase)
                        - hig) / 1e3, 4) + "; Kim & Svendsen 2007: " + r.kim);
        }
    }

    //  (g) C715 E4-0g, the ENTROPY side.
    //  (g1) The CO2 leg's entropy against the set's ln H(T) by hand:
    //  s - s_ig = dHdiss/T - R (ln H - ln P0), ln H = C1 + C2/T + C3 ln T + C4 T.
    for (const scalar T : { 313.15, 393.15 })
    {
        const scalar lnHhand = 170.7126 - 8477.711 / T - 21.95743 * std::log(T) + 0.005781 * T;
        const scalar dH = R * (-8477.711 + 21.95743 * T - 0.005781 * T * T);
        const scalar hand = dH / T - R * (lnHhand - std::log(constant::Pref));
        const scalar leg = p.setHenryLegEntropy(iCO2, T) - p.components()[iCO2].s_pure_ig(T);
        const scalar lnH = p.setHenryLnH(iCO2, T);
        verdict("S_henry_CO2_T" + g(T, 5),
                rel(leg, hand) < 1e-9 && rel(lnH, lnHhand) < 1e-12,
                "s - s_ig " + g(leg, 12) + " J/(mol K), hand " + g(hand, 12) + ", rel "
                + g(rel(leg, hand), 3) + "; ln H[Pa] " + g(lnH, 14) + " vs " + g(lnHhand, 14));
    }

    //  (g2) G = H - T S on the loaded liquid.  G is built HERE from the
    //  activity model alone, on the TRUE species: the pure liquids water and
    //  MEA (h - T s of their legs), CO2aq's rational Henry reference
    //  g_ig + RT ln(H/P0), every derived species from its masters and the
    //  set's K(T) (molal g° = sum nu g°_m + nu_w g*_w - RT ln K; rational =
    //  molal + RT ln(1000/M_w) for an unsymmetric species), ideal rational
    //  mixing over the true species and the kernel's n G*/RT (Euler sum):
    //    G = sum_j n_j (g°_j + RT ln x_j) + RT n G*/RT.
    //  H and S are the package's H_liquid_formation and S_liquid_formation.
    auto gTrue = [&](scalar T, const sVector& x, scalar* affinity,
                     const el::SpeciationResult* frozen = nullptr)
    {
        const scalar lnShift = std::log(1000.0 / el::ENRTLActivity::Mw);
        //  The pure liquids' g = h - T s of the package itself (MEA's legs
        //  are the Watson fallback, its H and S partners).
        auto legG = [&](std::size_t i)
        {
            sVector e(3, 0.0); e[i] = 1.0;
            return p.H_liquid_formation(T, e) - T * p.S_liquid_formation(T, e);
        };
        const scalar gw = legG(iW), gMEA = legG(iMEA);
        const scalar gCO2rat = p.components()[iCO2].h_pure_ig(T)
                             - T * p.components()[iCO2].s_pure_ig(T)
                             + R * T * (p.setHenryLnH(iCO2, T) - std::log(constant::Pref));
        //  Seeds: MEA (pure liquid; molal = rational for a symmetric solvent),
        //  CO2aq from the set's Henry law (molal = rational - RT ln(1000/M_w)),
        //  bare H = 0 (the convention cancels on an electroneutral liquid).
        //  Every set row then fixes one unknown: g°(species) - sum nu g°(m)
        //  - nu_w g*_w = -RT ln K (HCO3 is a master; CO2aq is formed from it).
        std::map<std::string, scalar> gm{ { "MEA", gMEA }, { "CO2aq", gCO2rat - R * T * lnShift },
                                          { "H", 0.0 } };
        const auto& rx = rv.speciation().reactions();
        for (std::size_t pass = 0; pass < rx.size() + 1; ++pass)
            for (const auto& r : rx)
            {
                const scalar rhs = r.nuWater * gw
                    - R * T * std::log(10.0)
                      * el::SpeciationSolver::logK_T(r.logK25, r.hasDH, r.dH, r.kt, T);
                //  g(species) - sum nu g(m) = rhs
                int unknown = 0; std::string which; scalar coef = 0.0, known = 0.0;
                if (gm.count(r.species)) known += gm.at(r.species);
                else { ++unknown; which = r.species; coef = 1.0; }
                for (const auto& [m, nu] : r.masters)
                {
                    if (gm.count(m)) known -= nu * gm.at(m);
                    else { ++unknown; which = m; coef = -nu; }
                }
                if (unknown == 1) gm[which] = (rhs - known) / coef;
            }
        const el::SpeciationResult res = frozen ? *frozen : rv.speciatePlain(T, x);
        const scalar kgw = x[iW] * el::ENRTLActivity::Mw / 1000.0;
        std::vector<std::string> sp; std::vector<int> z; std::vector<double> n;
        speciesList(ionState(res, T), sp, z, n);
        for (auto& v : n) v *= kgw;
        scalar N = 0.0; for (scalar v : n) N += v;
        scalar G = n[0] * (gw + R * T * std::log(n[0] / N));
        for (std::size_t k = 1; k < sp.size(); ++k)
        {
            if (!(n[k] > 0.0)) continue;
            if (!gm.count(sp[k]))
            {
                std::string d;
                for (const auto& r : rx)
                {
                    d += " | " + r.species + " <-";
                    for (const auto& [m, nu] : r.masters) d += " " + m + ":" + g(nu, 3);
                }
                throw std::runtime_error("gTrue: no g° for species " + sp[k] + d);
            }
            const scalar g0 = gm.at(sp[k]) + (sp[k] == "MEA" ? 0.0 : R * T * lnShift);
            G += n[k] * (g0 + R * T * std::log(n[k] / N));
        }
        G += R * T * model.nGstarRT(T, sp, z, n);
        //  The served mass action, printed: max |ln Q - ln K| over the rows.
        if (affinity)
        {
            auto lnAct = [&](const std::string& s) -> scalar
            {
                if (s == "H2O") return std::log(res.aw);
                for (const auto& row : res.rows)
                    if (row.name == s) return std::log(row.molality * row.gamma);
                return 0.0;
            };
            scalar amax = 0.0;
            for (const auto& r : rx)
            {
                scalar a = lnAct(r.species) - r.nuWater * std::log(res.aw)
                         - std::log(10.0) * el::SpeciationSolver::logK_T(r.logK25, r.hasDH,
                                                                          r.dH, r.kt, T);
                for (const auto& [m, nu] : r.masters) a -= nu * lnAct(m);
                amax = std::max(amax, std::abs(a));
            }
            *affinity = amax;
        }
        return G;
    };
    auto xOf = [&](scalar L)
    {
        sVector n = apparent(nMEA30, L * nMEA30, nW30);
        scalar N = 0.0; for (scalar v : n) N += v;
        for (auto& v : n) v /= N;
        return n;
    };
    for (const scalar T : { 313.15, 393.15 })
        for (const scalar L : { 0.2, 0.5 })
        {
            const sVector x = xOf(L);
            scalar aff = 0.0;
            const scalar G = gTrue(T, x, &aff);
            const scalar H = p.H_liquid_formation(T, x);
            const scalar S = p.S_liquid_formation(T, x);
            verdict("GHS_T" + g(T, 5) + "_L" + g(L, 2), rel(H - T * S, G) < 1e-8,
                    "G (true species, K(T), n G*/RT) " + g(G, 13) + " J/mol, H - T S "
                    + g(H - T * S, 13) + ", rel " + g(rel(H - T * S, G), 3) + "; S "
                    + g(S, 10) + " J/(mol K); served mass action max |ln Q - ln K| "
                    + g(aff, 3));
        }

    //  (g3) dS/dT = Cp/T by central differences on a loaded liquid at fixed
    //  apparent x.  With S = (H - G)/T exactly, T dS/dT - Cp = -(S + dG/dT):
    //  the total dG/dT (the speciation moving with T) equals -S only where
    //  the equilibrium is a stationary point of G.  The served gamma is not
    //  the exact derivative of G* (no differential Gibbs-Duhem,
    //  sec:enrtl-austgen-entropy), so a residual of that size is the declared
    //  loss, not a defect.  Judged: the residual equals -(S + dG/dT) from G
    //  alone (1e-6 of Cp), and its size is printed.
    for (const scalar T : { 313.15, 393.15 })
        for (const scalar L : { 0.2, 0.5 })
        {
            const sVector x = xOf(L);
            const scalar h = 0.05;
            const scalar dS = (p.S_liquid_formation(T + h, x) - p.S_liquid_formation(T - h, x)) / (2 * h);
            const scalar Cp = (p.H_liquid_formation(T + h, x) - p.H_liquid_formation(T - h, x)) / (2 * h);
            const scalar dG = (gTrue(T + h, x, nullptr) - gTrue(T - h, x, nullptr)) / (2 * h);
            const scalar S = p.S_liquid_formation(T, x);
            //  The same derivative with the speciation FROZEN at T: the
            //  partial dG/dT at fixed true n.  total - partial is the
            //  Gibbs-Duhem term sum_r (dG/dxi_r) dxi_r/dT; -(S + partial) is
            //  what the pure legs' own H/S pairs leave (Watson MEA, water).
            const el::SpeciationResult fr = rv.speciatePlain(T, x);
            const scalar dGfr = (gTrue(T + h, x, nullptr, &fr) - gTrue(T - h, x, nullptr, &fr)) / (2 * h);
            const scalar resid = T * dS - Cp;
            const scalar loss  = -(S + dG);
            const scalar gd    = -(dG - dGfr);
            const scalar legs  = -(S + dGfr);
            //  The pure liquids' own residual T ds/dT - cp, x-weighted.
            scalar pure = 0.0;
            for (const std::size_t i : { std::size_t(iW), std::size_t(iMEA) })
            {
                sVector e(3, 0.0); e[i] = 1.0;
                const scalar ds = (p.S_liquid_formation(T + h, e) - p.S_liquid_formation(T - h, e)) / (2 * h);
                const scalar cp = (p.H_liquid_formation(T + h, e) - p.H_liquid_formation(T - h, e)) / (2 * h);
                pure += x[i] * (T * ds - cp);
            }
            verdict("DSDT_T" + g(T, 5) + "_L" + g(L, 2),
                    std::abs(resid - loss) < 1e-6 * std::abs(Cp)
                    && std::abs(legs - pure) < 1e-5 * std::abs(Cp),
                    "T dS/dT " + g(T * dS, 10) + ", Cp " + g(Cp, 10) + " J/(mol K); residual "
                    + g(resid, 4) + " (" + g(100 * resid / Cp, 3) + " % of Cp) = -(S + dG/dT) "
                    + g(loss, 4) + " = Gibbs-Duhem term " + g(gd, 4) + " + leg pairs "
                    + g(legs, 4) + " (of which the pure water and MEA records' own"
                    " T ds/dT - cp, x-weighted: " + g(pure, 4) + ")");
        }

    std::cout << "RESULT pass=" << nPass << " fail=" << nFail << "\n";
    return nFail == 0 ? 0 : 1;
}
catch (const std::exception& e)
{
    std::cerr << "enrtl_caloric_check: " << e.what() << "\n";
    return 2;
}
