// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// Probe for bin/curate/check_package_inputs.py: one question per invocation.
//   probe <data dir> shortcut
//   probe <data dir> transport <package text> <y...>       viscosity, conductivity at 300 K
//   probe <data dir> build <package text>                  builds, or refuses
//   probe <data dir> pairs <package text> <T>              gamma at x = 0.5 and the resolved pairs

#include "core/Dictionary.H"
#include "thermo/Database.H"
#include "thermo/ThermoPackageBuilder.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include "thermo/phase/Phase.H"
#include "thermo/transport/ThermalConductivityModel.H"
#include "thermo/transport/TransportModel.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "unitOperations/distillation/ShortcutColumn.H"
#include "unitOperations/flash/StreamEquilibrium.H"

#include <iomanip>
#include <iostream>

using namespace Choupo;

namespace
{

//  Propane / n-butane at 5 bar: the duties published against the products and the
//  feed at its own equilibrium, priced here at the phase compositions by hand.
void shortcut(const ThermoPackage& p)
{
    const sVector z{0.5, 0.5};
    const double P = 5e5;
    for (double T : {285., 295., 300., 305., 310., 330.})
    {
        auto feed = Dictionary::fromString(
            "feed { F 1 kmol/s; P 500000 Pa; T " + std::to_string(T) + " K; }"
            "composition { propane 0.5; nButane 0.5; }"
            "operation { lightKey propane; heavyKey nButane;"
            " recoveryLK 0.95; recoveryHK 0.05; refluxFactor 1.3; }");
        auto s = IsothermalFlash::solveCore({1., T, P, z}, p, FlashOptions{});
        ShortcutColumn u;
        const int rc = u.solve(feed, p, 0);
        const double b = s.V_over_F;
        const double hF =
              (b < 1.0 ? (1.0 - b) * p.H_stream_formation(T, P, 0.0, b > 0.0 ? s.x : z) : 0.0)
            + (b > 0.0 ? b * p.H_stream_formation(T, P, 1.0, b < 1.0 ? s.y : z) : 0.0);
        double out = 0.0;
        for (const auto& a : u.producedStreams())
            out += a.F * p.H_stream_formation(a.T, a.P, a.vf, a.z);
        const auto k = u.kpis();
        std::cerr << "column " << T << " " << b << " " << k.at("Q_reboiler_kW") << " "
                  << (s.converged && rc == 0
                        ? out - hF - k.at("Q_condenser_kW") - k.at("Q_reboiler_kW") : 1e9)
                  << "\n";
    }
}

} // namespace

int main(int argc, char** argv)
{
    if (argc < 3) return 2;
    const std::string mode = argv[2];
    std::cerr << std::setprecision(12);
    try
    {
        VaporPressureModel::registerBuiltins();
        HeatCapacityModel::registerBuiltins();
        ActivityModel::registerBuiltins();
        EquationOfState::registerBuiltins();
        Phase::registerBuiltins();
        TransportModel::registerBuiltins();
        ThermalConductivityModel::registerBuiltins();
        Database db(argv[1]);
        const std::string text = mode == "shortcut"
            ? "components ( propane nButane ); equilibrium { formulation phiPhi;"
              " equationOfState { model PengRobinson; } }"
            : argv[3];
        auto p = ThermoPackageBuilder::build(Dictionary::fromString(
            "recordType thermophysicalPropertySystem; schemaVersion 1; " + text), db);
        if (mode == "shortcut") shortcut(p);
        else if (mode == "transport")
        {
            sVector y;
            for (int k = 4; k < argc; ++k) y.push_back(std::stod(argv[k]));
            const scalar mu = p.viscosityGas(300.0, y), lambda = p.thermalConductivityGas(300.0, y);
            std::cerr << "mu " << mu << "\nlambda " << lambda << "\n";
        }
        else if (mode == "pairs")
        {
            const auto g = p.activity().gamma(std::stod(argv[4]), {0.5, 0.5});
            std::cerr << "gamma " << g[0] << " " << g[1] << "\n";
            for (const auto& r : p.activity().resolvedPairs())
                std::cerr << "pair " << originToWord(r.origin) << " "
                          << (r.validity.temperature ? r.validity.temperature->lo : -1.0) << " "
                          << (r.validity.temperature ? r.validity.temperature->hi : -1.0) << "\n";
        }
        else std::cerr << "built 1\n";
    }
    catch (const std::exception& e)
    {
        std::string s = e.what();
        for (char& c : s) if (c == '\n') c = ' ';
        std::cerr << "refused " << s << "\n";
    }
    return 0;
}
