// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Prints what a group-contribution model gives, for bin/curate/check_unifac_completed.py
// to difference OUTSIDE the engine.  From the repository root:
//
//     excess_enthalpy_check <model> <component A> <component B>
//
// For each (T, x_A) of a grid, one line: T x h  lnGammaA lnGammaB at
// T-2h, T-h, T+h, T+2h, then gammaA gammaB at T, H^E of excessEnthalpy() and
// H^E of the analytic d ln gamma / dT, J/mol.

#include "core/Dictionary.H"
#include "thermo/Component.H"
#include "thermo/Database.H"
#include "thermo/SurfaceTensionModel.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/activityCoefficient/UNIFAC.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include "thermo/liquidProperty/DensityMethod.H"
#include "thermo/transport/DiffusivityModel.H"
#include "thermo/transport/LiquidConductivityModel.H"
#include "thermo/transport/LiquidDiffusivityModel.H"
#include "thermo/transport/LiquidViscosityModel.H"
#include "thermo/transport/ThermalConductivityModel.H"
#include "thermo/vaporPressure/VaporPressureModel.H"

#include <cmath>
#include <cstdio>
#include <iostream>

using namespace Choupo;

int main(int argc, char** argv)
{
    if (argc != 4) { std::cerr << "usage: model A B\n"; return 2; }
    VaporPressureModel::registerBuiltins();
    HeatCapacityModel::registerBuiltins();
    LiquidViscosityModel::registerBuiltins();
    LiquidConductivityModel::registerBuiltins();
    LiquidDiffusivityModel::registerBuiltins();
    ThermalConductivityModel::registerBuiltins();
    DiffusivityModel::registerBuiltins();
    SurfaceTensionModel::registerBuiltins();
    liquidProperty::DensityMethod::registerBuiltins();
    ActivityModel::registerBuiltins();

    Database db("data");
    Database::setSpeciesTables({ Database::predictedTable });
    const std::vector<std::string> names{ argv[2], argv[3] };
    std::vector<Component> comps;
    for (const auto& nm : names) comps.push_back(db.loadComponent(nm));
    DictPtr dict = Dictionary::fromString("model " + std::string(argv[1]) + ";\n");
    dict = injectUnifacGroups(dict, names, comps);
    const auto model = ActivityModel::New(dict, comps);
    if (model->modelName() != argv[1]) { std::cerr << "another model answered\n"; return 3; }

    const double h = 0.2;
    for (double T : { 280.0, 298.15, 350.0, 400.0 })
        for (double x : { 0.05, 0.35, 0.65, 0.95 })
        {
            const sVector z{ x, 1.0 - x };
            std::printf("ROW %.17g %.17g %.17g", T, x, h);
            for (double d : { -2 * h, -h, h, 2 * h })
            {
                const sVector g = model->gamma(T + d, z);
                std::printf(" %.17g %.17g", std::log(g[0]), std::log(g[1]));
            }
            const sVector g = model->gamma(T, z);
            sVector dn, dT;
            model->lnGammaDerivatives(T, z, dn, dT);
            std::printf(" %.17g %.17g %.17g %.17g\n", g[0], g[1], model->excessEnthalpy(T, z),
                        -8.314462618 * T * T * (x * dT[0] + (1.0 - x) * dT[1]));
        }
    return 0;
}
