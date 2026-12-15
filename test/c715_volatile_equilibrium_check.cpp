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
c715_volatile_equilibrium_check -- C715 E0a: the read-only accessor
ThermoPackage::volatileEquilibrium on flash21_brine_co2_pitzer.

Build against libchoupo and run FROM THE REPOSITORY ROOT:
    g++ -std=c++17 -O1 -pthread -I src -I . test/c715_volatile_equilibrium_check.cpp \
        -L build/linux64Gcc -lchoupo -Wl,-rpath,build/linux64Gcc -o /tmp/ve
    /tmp/ve

Prints, per component, what the accessor returns at the flash's T (313.15 K).
For CO2 it is checked against the record's own analytic K(T) typed by hand
(CO2-dissolution.dat: logK25 -1.468, analytic 10.5624 ... ), so a wrong index,
a wrong record or a second copy of the doctrine would show.
*/

#include "core/Constants.H"
#include "core/Dictionary.H"
#include "materials/MaterialRegistry.H"
#include "thermo/membrane/MembraneRegistry.H"
#include "thermo/electrochem/EDStackRegistry.H"
#include "thermo/henrysLaw/HenrysLawRegistry.H"
#include "thermo/solution/SolutionRegistry.H"
#include "thermo/utility/UtilityCatalogue.H"
#include "thermo/AqueousCaloric.H"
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


using namespace Choupo;
namespace fs = std::filesystem;

namespace fs = std::filesystem;

std::unique_ptr<Database> db;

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
    db = std::make_unique<Database>(dataRoot);
    MaterialRegistry::loadFrom(dataRoot);
    MembraneRegistry::loadFrom(dataRoot);
    EDStackRegistry::loadFrom(dataRoot);
    HenrysLawRegistry::loadFrom(dataRoot);
    SolutionRegistry::loadFrom(dataRoot);
    UtilityCatalogue::loadFrom(dataRoot);
    thermoAnnounceLevel() = 0;

    fs::current_path(repo / "tutorials/steady/flash/flash21_brine_co2_pitzer");
    const ThermoPackage p = ThermoPackageBuilder::build(
        Dictionary::fromFile("constant/thermoPhysPropDict"), *db, nullptr);
    const double T = 313.15;
    int fail = 0, found = 0;
    for (std::size_t i = 0; i < p.components().size(); ++i)
    {
        const auto v = p.volatileEquilibrium(i, T);
        std::printf("%-10s ", p.components()[i].name().c_str());
        if (!v) { std::printf("none\n"); continue; }
        ++found;
        std::printf("gas %s -> %s  log10K(%.2f K) = %.6f  K = %.6g\n",
                    v->gas.c_str(), v->dissolvedSpecies.c_str(), T,
                    v->log10K, std::pow(10.0, v->log10K));
        if (p.components()[i].name() == "CO2")
        {
            const double a[6] = { 10.5624, -0.023547, -3972.8, 0.0, 587460.0, 1.9194e-05 };
            auto f = [&](double t)
            { return a[0] + a[1]*t + a[2]/t + a[3]*std::log10(t) + a[4]/(t*t) + a[5]*t*t; };
            const double ref = -1.468 + (f(T) - f(298.15));
            const bool ok = std::abs(ref - v->log10K) < 1e-9;
            std::printf("  CO2 by hand %.6f  %s\n", ref, ok ? "PASS" : "FAIL");
            if (!ok) ++fail;
        }
    }
    if (found == 0) { std::printf("FAIL no volatile found\n"); ++fail; }
    std::printf("RESULT fail=%d\n", fail);
    return fail == 0 ? 0 : 1;
}
catch (const std::exception& e)
{
    std::fprintf(stderr, "error: %s\n", e.what());
    return 2;
}
