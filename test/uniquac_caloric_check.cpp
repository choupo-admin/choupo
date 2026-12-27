// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
// uniquac_caloric_check -- the heat of mixing of a UNIQUAC liquid enters the
// liquid enthalpy exactly as NRTL's does (lote 56), driven by
// bin/curate/check_uniquac_caloric.py.
//
//   * the switch: calorimetricFit() true only when EVERY pair carries
//     `calorimetricFit true;` (binary marked / unmarked, ternary with one pair
//     unmarked / all marked), for UNIQUAC and for the NRTL control;
//   * the NRTL route's own test pattern (check_henry_mixed_package, C729 S3):
//     G = H - T S of the liquid, H = -T^2 d(G/T)/dT and S = -dG/dT by central
//     difference (Richardson, 0.2 / 0.1 K) to 1e-7, for the marked package;
//     for the unmarked one the gap is exactly the unfitted h^E;
//   * h^E served by the package, H(x) - sum x_i H(pure i), equals the model's
//     excessEnthalpy, i.e. -R T^2 d(sum x ln gamma)/dT of the same function;
//   * MEASURED: argv lists `dict component file` triples (the catalogue
//     record by name and a series of measured heats, columns T x h^E): the
//     mean |h^E(package) - h^E(measured)| over the points is printed for the
//     gate to hold against the record's own curation numbers.
#include "core/Constants.H"
#include "core/Dictionary.H"
#include "materials/MaterialRegistry.H"
#include "thermo/Database.H"
#include "thermo/SurfaceTensionModel.H"
#include "thermo/ThermoAnnounce.H"
#include "thermo/ThermoPackage.H"
#include "thermo/ThermoPackageBuilder.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/electrochem/EDStackRegistry.H"
#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/AqueousVolumetric.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include "thermo/henrysLaw/HenrysLawRegistry.H"
#include "thermo/liquidProperty/DensityMethod.H"
#include "thermo/membrane/MembraneRegistry.H"
#include "thermo/phase/Phase.H"
#include "thermo/pureFluid/PureFluidModel.H"
#include "thermo/solution/SolutionRegistry.H"
#include "thermo/transport/DiffusivityModel.H"
#include "thermo/transport/LiquidConductivityModel.H"
#include "thermo/transport/LiquidDiffusivityModel.H"
#include "thermo/transport/LiquidViscosityModel.H"
#include "thermo/transport/ThermalConductivityModel.H"
#include "thermo/transport/TransportModel.H"
#include "thermo/utility/UtilityCatalogue.H"
#include "thermo/vaporPressure/VaporPressureModel.H"

#include <cmath>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <memory>
#include <sstream>
#include <string>
#include <vector>

using namespace Choupo;
namespace fs = std::filesystem;

namespace {

int nPass = 0, nFail = 0;
std::unique_ptr<Database> db;

void row(const std::string& name, bool ok, const std::string& detail)
{
    std::printf("%s %s %s\n", ok ? "PASS" : "FAIL", name.c_str(), detail.c_str());
    (ok ? nPass : nFail)++;
}

std::string num(scalar v)
{
    char b[64];
    std::snprintf(b, sizeof(b), "%.6e", static_cast<double>(v));
    return b;
}

ThermoPackage build(const std::string& file)
{
    return ThermoPackageBuilder::build(Dictionary::fromFile("constant/" + file), *db, nullptr);
}

//  h^E the PACKAGE serves: H(x) - sum x_i H(pure i).
scalar servedHE(const ThermoPackage& p, scalar T, const sVector& x)
{
    scalar h = p.H_liquid_formation(T, x);
    for (std::size_t i = 0; i < x.size(); ++i)
    {
        sVector e(x.size(), 0.0);
        e[i] = 1.0;
        h -= x[i] * p.H_liquid_formation(T, e);
    }
    return h;
}

} // namespace

int main(int argc, char** argv)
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
    fs::current_path(repo / "test" / "fixtures" / "uniquac_caloric");
    MaterialRegistry::loadFrom(dataRoot);
    MembraneRegistry::loadFrom(dataRoot);
    EDStackRegistry::loadFrom(dataRoot);
    HenrysLawRegistry::loadFrom(dataRoot);
    SolutionRegistry::loadFrom(dataRoot);
    UtilityCatalogue::loadFrom(dataRoot);
    thermoAnnounceLevel() = 0;

    const scalar T = 318.15;

    //  ---- the switch ------------------------------------------------------
    struct Sw { const char* file; bool on; };
    for (const Sw& s : { Sw{ "dict.uniquacCal", true }, Sw{ "dict.uniquacUncal", false },
                         Sw{ "dict.uniquacMixed", false }, Sw{ "dict.uniquacAll3", true },
                         Sw{ "dict.nrtlCal", true }, Sw{ "dict.nrtlUncal", false } })
    {
        const ThermoPackage p = build(s.file);
        const bool got = p.hasActivity() && p.activity().calorimetricFit();
        row(std::string("switch ") + s.file, got == s.on,
            std::string("calorimetricFit ") + (got ? "on" : "off"));
    }

    //  ---- Gibbs-Helmholtz, the NRTL route's own pattern --------------------
    struct Case { const char* name; const char* file; bool gapIsHE; };
    for (const Case& c : { Case{ "calorimetric UNIQUAC", "dict.uniquacCal", false },
                           Case{ "uncalorimetric UNIQUAC", "dict.uniquacUncal", true },
                           Case{ "calorimetric UNIQUAC ternary", "dict.uniquacAll3", false },
                           Case{ "calorimetric NRTL", "dict.nrtlCal", false },
                           Case{ "uncalorimetric NRTL", "dict.nrtlUncal", true } })
    {
        const ThermoPackage p = build(c.file);
        sVector x(p.n(), 0.0);
        if (p.n() == 2) { x[0] = 0.35; x[1] = 0.65; }
        else            { x[0] = 0.30; x[1] = 0.45; x[2] = 0.25; }
        auto G = [&](scalar t) { return p.H_liquid_formation(t, x) - t * p.S_liquid_formation(t, x); };
        auto dGT = [&](scalar d) { return (G(T + d) / (T + d) - G(T - d) / (T - d)) / (2.0 * d); };
        auto dG  = [&](scalar d) { return (G(T + d) - G(T - d)) / (2.0 * d); };
        const scalar Hfd = -T * T * (4.0 * dGT(0.1) - dGT(0.2)) / 3.0;
        const scalar Sfd = -(4.0 * dG(0.1) - dG(0.2)) / 3.0;
        const scalar H = p.H_liquid_formation(T, x), S = p.S_liquid_formation(T, x);
        const scalar hE = p.activity().excessEnthalpy(T, x);
        const scalar gap = c.gapIsHE ? hE : 0.0;
        const scalar eH = std::abs(Hfd - H - gap) / std::abs(H);
        const scalar eS = std::abs(Sfd - S - gap / T) / std::abs(S);
        row(std::string("Gibbs-Helmholtz H = -T^2 d(G/T)/dT, ") + c.name, eH < 1.0e-7,
            num(eH) + " rel  H=" + num(H) + " (gap " + num(gap) + " J/mol, h^E " + num(hE) + ")");
        row(std::string("Gibbs-Helmholtz S = -dG/dT, ") + c.name, eS < 1.0e-7,
            num(eS) + " rel  S=" + num(S));
        const scalar served = servedHE(p, T, x);
        const scalar want = c.gapIsHE ? 0.0 : hE;
        row(std::string("served h^E = model h^E, ") + c.name,
            std::abs(served - want) < 1.0e-6 * std::max(1.0, std::abs(hE)),
            "served " + num(served) + " J/mol, model " + num(hE) + " J/mol");
    }

    //  ---- measured heats of mixing against the catalogue's UNIQUAC ---------
    for (int a = 1; a + 2 < argc; a += 3)
    {
        const std::string dict = argv[a], comp = argv[a + 1], file = argv[a + 2];
        const ThermoPackage p = build(dict);
        const std::size_t ic = p.indexOf(comp);
        std::ifstream in(file);
        std::string ln;
        scalar sum = 0.0, sum0 = 0.0;
        int n = 0;
        while (std::getline(in, ln))
        {
            std::istringstream ss(ln);
            scalar t, xc, he;
            if (!(ss >> t >> xc >> he)) continue;
            sVector x(2, 0.0);
            x[ic] = xc;
            x[1 - ic] = 1.0 - xc;
            sum += std::abs(servedHE(p, t, x) - he);
            sum0 += std::abs(he);
            ++n;
        }
        const bool on = p.activity().calorimetricFit();
        row("measured heats, " + dict, on && n > 0,
            "points " + std::to_string(n) + " meanAbs " + num(n ? sum / n : -1.0)
            + " J/mol (h^E omitted: " + num(n ? sum0 / n : -1.0) + " J/mol), switch "
            + (on ? "on" : "off"));
    }

    std::printf("%s pass %d fail %d\n", nFail ? "UNIQUAC_CALORIC_FAILED" : "UNIQUAC_CALORIC_OK",
                nPass, nFail);
    return nFail ? 1 : 0;
}
catch (const std::exception& e)
{
    std::printf("FAIL exception %s\n", e.what());
    return 2;
}
