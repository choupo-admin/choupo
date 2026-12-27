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
c715_packed_reaction_reader_check -- C715 R1a: the packed-bed reaction reader
(columnInternal::readPackedReaction): each locus parses; every refusal fires by name.

Build against libchoupo and run FROM THE REPOSITORY ROOT:
    g++ -std=c++17 -O1 -pthread -I src -I . test/c715_packed_reaction_reader_check.cpp \
        -L build/linux64Gcc -lchoupo -Wl,-rpath,build/linux64Gcc -o /tmp/prr
    /tmp/prr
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
#include "thermo/reaction/ReactionRate.H"
#include "unitOperations/distillation/ColumnSpec.H"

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
namespace ci = Choupo::columnInternal;

std::unique_ptr<Database> db;

static int fails = 0;
static void check(bool ok, const std::string& what)
{
    std::printf("%s %s\n", ok ? "PASS" : "FAIL", what.c_str());
    if (!ok) ++fails;
}

//  A reaction record of column20's law (Rehfinger & Hoffmann), the volume form for a bulk locus.
static std::string reactionText(const std::string& locusLine, const std::string& basis,
                                const std::string& extraInReaction,
                                const std::string& capacity)
{
    return std::string(
        "reaction\n{\n" + locusLine + extraInReaction +
        "  stoichiometry ( { component methanol; nu -1; } { component isoButene; nu -1; }"
        " { component methylTertButylEther; nu 1; } );\n"
        "  kinetics\n  {\n    model expression;\n"
        "    source \"Rehfinger & Hoffmann 1990, Eq. 12 (reader test)\";\n"
        "    basis " + basis + ";\n    rateOf extent;\n"
        "    parameters\n    {\n      k90 0.2438 1/s;\n      E 92400 J/mol;\n      T90 363.15 K;\n"
        "      RgK 8.314462 J/mol;\n      Kelvin 1 K;\n      capacity " + capacity + ";\n"
        "      Ka298 300.5 -;\n    }\n"
        "    definitions\n    {\n      aMeOH \"a[methanol]\";\n      aIB \"a[isoButene]\";\n"
        "      aMTBE \"a[methylTertButylEther]\";\n"
        "      k \"k90 * exp(-E / RgK * Kelvin * (1/T - 1/T90))\";\n    }\n"
        "    rate \"k * capacity * (aIB / aMeOH - aMTBE / (Ka298 * aMeOH * aMeOH))\";\n"
        "  }\n}\n");
}

static const std::string kMass = "4.9 mol/kg", kVol = "4900 mol/m3";

//  expect a refusal whose message contains `needle`
static void refuses(const std::string& label, const std::string& text, const std::string& needle,
                    const ThermoPackage& p)
{
    try
    {
        auto d = Dictionary::fromString(text, "test");
        ci::readPackedReaction(d, p, "PackedAbsorber 'test'");
        check(false, label + " (no refusal)");
    }
    catch (const std::exception& e)
    {
        const std::string m = e.what();
        const bool ok = m.find(needle) != std::string::npos;
        check(ok, label + "  -> " + m.substr(0, 110));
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
    ReactionRate::registerBuiltins();
    const std::string dataRoot = (repo / "data").string();
    db = std::make_unique<Database>(dataRoot);
    MaterialRegistry::loadFrom(dataRoot);
    MembraneRegistry::loadFrom(dataRoot);
    EDStackRegistry::loadFrom(dataRoot);
    HenrysLawRegistry::loadFrom(dataRoot);
    SolutionRegistry::loadFrom(dataRoot);
    UtilityCatalogue::loadFrom(dataRoot);
    thermoAnnounceLevel() = 0;

    fs::current_path(repo / "tutorials/steady/distillation/column20_mtbe_kinetic_mesh");
    const ThermoPackage p = ThermoPackageBuilder::build(
        Dictionary::fromFile("constant/thermoPhysPropDict"), *db, nullptr);
    const std::string cat = "catalyst { mass 220 kg; }\n";

    //  each locus parses
    {
        auto r = ci::readPackedReaction(Dictionary::fromString(
            reactionText("  locus bulk;\n", "reactorVolume", "", kVol), "t"), p, "who");
        check(r.reactive && r.kinetic && r.kineticExpr && r.locus == ci::ReactionLocus::bulk
              && r.bedCatalystMass == 0.0 && r.rxStages.empty(), "locus bulk, basis reactorVolume");
    }
    {
        auto r = ci::readPackedReaction(Dictionary::fromString(cat +
            reactionText("  locus catalyst;\n", "catalystMass", "", kMass), "t"), p, "who");
        check(r.locus == ci::ReactionLocus::catalyst && std::abs(r.bedCatalystMass - 220.0) < 1e-12,
              "locus catalyst, bed catalyst mass 220 kg");
    }
    {
        auto r = ci::readPackedReaction(Dictionary::fromString(
            reactionText("  locus film;\n", "reactorVolume", "", kVol), "t"), p, "who");
        check(r.locus == ci::ReactionLocus::film, "locus film");
    }
    //  refusals, by name
    {
        const auto r = ci::readPackedReaction(Dictionary::fromString(
            reactionText("  locus liquid;\n", "reactorVolume", "", kVol), "t"), p, "who");
        check(r.locus == ci::ReactionLocus::liquid && r.bedCatalystMass == 0.0, "locus liquid, basis reactorVolume");
    }
    refuses("no locus", reactionText("", "reactorVolume", "", kVol), "declares WHERE it acts", p);
    refuses("unknown locus", reactionText("  locus wall;\n", "reactorVolume", "", kVol),
            "reaction locus", p);
    refuses("volume basis with locus catalyst", cat +
            reactionText("  locus catalyst;\n", "reactorVolume", "", kVol), "needs a law with `basis catalystMass", p);
    refuses("catalyst basis with locus bulk",
            reactionText("  locus bulk;\n", "catalystMass", "", kMass), "needs a law with `basis reactorVolume", p);
    refuses("catalyst block missing", reactionText("  locus catalyst;\n", "catalystMass", "", kMass),
            "needs the bed's", p);
    refuses("two loci", reactionText("  locus bulk;\n", "reactorVolume", "  loci ( bulk catalyst );\n", kVol),
            "ONE `locus`", p);
    refuses("two loci as a list", reactionText("  locus ( bulk film );\n", "reactorVolume", "", kVol),
            "ONE `locus`", p);
    refuses("Ka and a rate",
            reactionText("  locus bulk;\n", "reactorVolume",
                         "  equilibrium { Ka 300.5; }\n", kVol), "BOTH `kinetics`", p);
    refuses("catalyst block with locus bulk", cat +
            reactionText("  locus bulk;\n", "reactorVolume", "", kVol), "dead input", p);
    std::printf("RESULT fail=%d\n", fails);
    return fails == 0 ? 0 : 1;
}
catch (const std::exception& e)
{
    std::printf("FAIL exception: %s\n", e.what());
    return 1;
}
