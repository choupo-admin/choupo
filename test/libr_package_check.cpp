// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//  C776 S3: a package whose components are exactly {LiBr, water} answers the flowsheet from
//  the dedicated formulation found at load (PatekLiBr; DedicatedFormulation.H,
//  ElectrolyteActivity "THE DEDICATED FORMULATION", AqueousCaloric evaluateDedicated).  The
//  package is the one of tutorials/steady/flash/libr03_absorber_mixer.  The test reads ONLY
//  the package's own answers:
//   (A) the bubble pressure (BubblePoint::pressure, the engine's one home) at the six states
//       of the paper's Table 9 (p. 573), against the record's check values `p`, in units of
//       the last printed digit;
//   (B) zero salt is the engine's water: H_liquid_formation and S_liquid_formation of
//       {0, 1} against the water's own legs, and the limit x_LiBr -> 0;
//   (C) the window: a state above 500 K, one above 75 wt %, one below the crystallisation
//       line are refused, the sentence naming the window and the state.
//  Build and run from the repository root after `make all` (one line):
//    g++ -std=c++17 -O1 -Wall -Wextra -Wpedantic -Isrc test/libr_package_check.cpp
//        -Lbuild/linux64Gcc -lchoupo -Wl,-rpath,$PWD/build/linux64Gcc
//        -o /tmp/libr_package_check && /tmp/libr_package_check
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
#include "thermo/electrolyte/PatekLiBr.H"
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
#include "unitOperations/saturation/BubblePoint.H"

#include <cmath>
#include <filesystem>
#include <iomanip>
#include <iostream>
#include <memory>
#include <string>

using namespace Choupo;
namespace fs = std::filesystem;

namespace {
int nFail = 0, nPass = 0;
void verdict(const std::string& name, bool ok, const std::string& detail)
{
    (ok ? nPass : nFail)++;
    std::cout << (ok ? "PASS " : "FAIL ") << name << "  " << detail << "\n";
}
}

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

    fs::current_path(repo / "tutorials/steady/flash/libr03_absorber_mixer");
    const ThermoPackage p = ThermoPackageBuilder::build(
        Dictionary::fromFile("constant/thermoPhysPropDict"), db, nullptr);
    const std::size_t iS = p.indexOf("LiBr"), iW = p.indexOf("water");
    const auto& k = *p.dedicatedFormulation("PatekLiBr", "libr_package_check").patekLiBr;
    verdict("route", p.hasElectrolyte() && p.electrolyte().dedicated() != nullptr,
            "the package's electrolyte model answers from " + p.electrolyte().modelName());

    //  (A) bubble pressure at Table 9.
    std::cout << "\n(A) bubble pressure of the package at the paper's Table 9 states\n"
                 "      x      T [K]      P_bubble [Pa]     Table 9 [Pa]   dev [last digit]\n";
    double worst = 0.0;
    for (const auto& r : k.checks())
    {
        if (r.property != "p") continue;
        sVector x(p.n(), 0.0);
        x[iS] = r.x; x[iW] = 1.0 - r.x;
        if (k.wOfX(r.x) > k.wMax())
        {
            //  Table 9 prints a state above the window the paper states
            //  (x 0.4 is 76.27 wt %): the package refuses it, by decision.
            try { (void)BubblePoint::pressure(p, x, r.T, r.want); verdict("Table 9 row above the window", false, "NOT refused"); }
            catch (const std::exception& e)
            {
                std::cout << std::setw(8) << r.x << std::setw(9) << r.T << "   refused: w = "
                          << 100.0 * k.wOfX(r.x) << " wt % > " << 100.0 * k.wMax() << " wt %\n";
                verdict("Table 9 row above the window", std::string(e.what()).find("outside the formulation's window") != std::string::npos, "refused by name");
            }
            continue;
        }
        const auto b = BubblePoint::pressure(p, x, r.T, r.want);
        const double d = std::abs(b.P - r.want) / r.unit;
        worst = std::max(worst, d);
        std::cout << std::setw(8) << r.x << std::setw(9) << r.T << std::setw(19)
                  << std::setprecision(10) << b.P << std::setw(17) << r.want
                  << std::setw(12) << std::setprecision(3) << d << (b.converged ? "" : "  NOT CONVERGED") << "\n";
        verdict("bubble x=" + std::to_string(r.x) + " T=" + std::to_string(r.T),
                b.converged && d <= 1.0, "within one unit of the last printed digit");
    }
    std::cout << "    worst " << worst << " of the last printed digit\n";

    //  (B) zero salt is the engine's water.
    std::cout << "\n(B) zero salt\n";
    for (const double T : { 280.0, 330.0, 420.0 })
    {
        sVector w(p.n(), 0.0); w[iW] = 1.0;
        const double hW = p.speciesPhaseEnthalpy(iW, T, constant::Pref, "liquid",
                              ThermoPackage::ReferenceContext::StandardPhase);
        const double sW = p.comp(iW).s_formation(T, "liquid");
        const double h0 = p.H_liquid_formation(T, w), s0 = p.S_liquid_formation(T, w);
        sVector e(p.n(), 0.0); e[iS] = 1.0e-9; e[iW] = 1.0 - 1.0e-9;
        const double he = p.H_liquid_formation(T, e), se = p.S_liquid_formation(T, e);
        std::cout << "  T " << T << ": H(water) " << std::setprecision(12) << h0 << " vs leg " << hW
                  << ";  S " << s0 << " vs leg " << sW << ";  x_LiBr 1e-9: dH " << he - h0
                  << " dS " << se - s0 << "\n";
        verdict("zero salt T=" + std::to_string(T), h0 == hW && std::abs(s0 - sW) < 1e-9
                && std::abs(he - h0) < 1e-3 && std::abs(se - s0) < 1e-5, "H, S of {0,1} = engine water");
    }

    //  (C) the window.
    std::cout << "\n(C) refusals\n";
    auto refused = [&](const std::string& name, double T, double wLiBr)
    {
        const double xs = k.xOfW(wLiBr);
        sVector x(p.n(), 0.0); x[iS] = xs; x[iW] = 1.0 - xs;
        try { (void)p.H_liquid_formation(T, x); }
        catch (const std::exception& e)
        {
            std::cout << "  " << name << ": " << e.what() << "\n";
            verdict(name, std::string(e.what()).find("valid 273.16-500 K") != std::string::npos,
                    "refused, naming the window");
            return;
        }
        verdict(name, false, "NOT refused");
    };
    refused("T above the window", 505.0, 0.50);
    refused("w above the window", 400.0, 0.80);
    refused("below crystallisation", 290.0, 0.65);

    std::cout << "\n" << nPass << " PASS, " << nFail << " FAIL\n";
    return nFail ? 1 : 0;
}
catch (const std::exception& e)
{
    std::cerr << "libr_package_check: " << e.what() << "\n";
    return 2;
}
