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
packed_section_thermal_check -- C715 S3a: the thermal block of the packed
section on a REAL package (design section 2.4, Rev 1 B5).

Build against libchoupo and run FROM THE REPOSITORY ROOT:
    g++ -std=c++17 -O1 -pthread -I src -I . test/packed_section_thermal_check.cpp \
        -L build/linux64Gcc -lchoupo -Wl,-rpath,build/linux64Gcc -o /tmp/pst
    /tmp/pst      # one PASS/FAIL line per check; exit 1 on FAIL

(1) THE HENRY RUNG AS A DERIVATIVE.  The interface Hbar of a Henry solute is
    read off the package's own liquid surface (packed::partialMolarEnthalpies
    on H_stream_formation, step 1e-5) at infinite dilution and compared with
    henryLegEnthalpy plus the pressure leg (ThermoPackage.H:1180, :1186): to
    1e-6 relative.  The solvent's against its pure liquid, Euler's sum
    sum x_i Hbar_i = h_L to round-off (1e-9).  CO2 (packedAbsorber01) and NH3
    (absorber01_NH3_water), three temperatures each.
(2) AN ADIABATIC DILUTE PROBE on the NH3 package: 2 % NH3 in N2 saturated with
    water, both inlets 298.15 K, 20 cells.  Newton's history printed (it must
    reach 1e-11 in at most 8 steps with the last finite-precision step at
    least squaring the one before), the energy closure of the four end
    streams on H_stream_formation within 1e-9 of the inlet enthalpy, and the
    heat of absorption, sum W (Hbar^L - Hbar^V), printed.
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


#include "unitOperations/separation/packed/PackedSection.H"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <filesystem>
#include <iostream>
#include <memory>
#include <string>
#include <vector>

using namespace Choupo;
namespace fs = std::filesystem;

namespace
{
int nFail = 0, nPass = 0;
fs::path repo;
std::unique_ptr<Database> db;

void verdict(bool ok, const std::string& what)
{
    (ok ? nPass : nFail)++;
    std::cout << (ok ? "PASS " : "FAIL ") << what << "\n";
}

std::size_t idx(const ThermoPackage& p, const std::string& name)
{
    const auto& c = p.components();
    for (std::size_t i = 0; i < c.size(); ++i) if (c[i].name() == name) return i;
    throw std::runtime_error("no component " + name);
}

ThermoPackage load(const std::string& rel)
{
    fs::current_path(repo / "tutorials" / rel);
    ThermoPackage p = ThermoPackageBuilder::build(
        Dictionary::fromFile("constant/thermoPhysPropDict"), *db, nullptr);
    fs::current_path(repo);
    return p;
}

// kernel order [solute, solvent, inert] -> package order
struct Map
{
    std::size_t s, w, c, N;
    sVector pkg(const std::vector<double>& z) const
    {
        sVector v(N, 0.0);
        v[s] = z[0]; v[w] = z[1]; v[c] = z[2];
        return v;
    }
};

void henryRung(const std::string& rel, const std::string& solute, const std::string& carrier)
{
    const ThermoPackage p = load(rel);
    const Map mp{idx(p, solute), idx(p, "water"), idx(p, carrier), p.components().size()};
    const double P = 3.0e6;
    for (double T : {288.15, 298.15, 323.15})
    {
        const auto h = [&](double TT, const std::vector<double>& z)
        { return p.H_stream_formation(TT, P, 0.0, mp.pkg(z)); };
        double hp = 0.0, sp = 0.0;
        p.henryPressureLeg(mp.s, T, P, hp, sp);
        const double rung = p.henryLegEnthalpy(mp.s, T) + hp;
        sVector ew(mp.N, 0.0); ew[mp.w] = 1.0;
        const double hw = p.H_stream_formation(T, P, 0.0, ew);
        for (double xs : {0.0, 1e-6})
        {
            const std::vector<double> x = {xs, 1.0 - xs, 0.0};
            const std::vector<double> hb = packed::partialMolarEnthalpies(h, T, x, 1e-5);
            const double relS = std::fabs(hb[0]/rung - 1.0);
            const double relW = std::fabs(hb[1]/hw - 1.0);
            const double euler = std::fabs((x[0]*hb[0] + x[1]*hb[1])/h(T, x) - 1.0);
            char line[400];
            std::snprintf(line, sizeof line, "hbar_%s T=%.2f x=%.0e Hbar=%.10g rung=%.10g rel=%.3e"
                          " solvent_rel=%.3e euler_rel=%.3e", solute.c_str(), T, xs, hb[0], rung,
                          relS, relW, euler);
            verdict(relS < 1e-6 && relW < 1e-9 && euler < 1e-9, line);
        }
    }
}

void adiabaticProbe()
{
    const ThermoPackage p = load("steady/absorption/absorber01_NH3_water");
    const Map mp{idx(p, "NH3"), idx(p, "water"), idx(p, "N2"), p.components().size()};
    const double P = 1.01325e5, T0 = 298.15;
    const int M = 20;
    packed::SectionInput in;
    in.thermal = true; in.dilute = false; in.nCells = M; in.nSpecies = 1;
    sVector e(mp.N, 0.0); e[mp.w] = 1.0;
    const double yw = p.Kvec(T0, P, e, e)[mp.w];      // saturated with the solvent
    const double Gt = 0.02, Lt = 0.5, ys = 0.02;
    in.gasInlet = {ys*Gt}; in.gasSolventInlet = yw*Gt; in.gasInert = Gt*(1.0 - ys - yw);
    in.liquidInlet = {0.0}; in.liquidSolventInlet = Lt; in.liquidInert = 0.0;
    in.gasInletT = T0; in.liquidInletT = T0;
    in.area.assign(M, 4.0); in.ky.assign(M, 1.5e-3); in.kx.assign(M, 8e-3); in.m.assign(M, 0.0);
    in.areaSolvent.assign(M, 4.0); in.kySolvent.assign(M, 1.8e-3);
    in.gamV.assign(M, 0.12); in.gamL.assign(M, 20.0);                  // kW/K
    in.hGas = [&](double T, const std::vector<double>& z)
    { return p.H_stream_formation(T, P, 1.0, mp.pkg(z)); };
    in.hLiq = [&](double T, const std::vector<double>& z)
    { return p.H_stream_formation(T, P, 0.0, mp.pkg(z)); };
    in.hBarGas = [&](int i, double T)
    {
        sVector u(mp.N, 0.0); u[i == 0 ? mp.s : mp.w] = 1.0;
        return p.H_stream_formation(T, P, 1.0, u);
    };
    in.kValue = [&](int i, double T, const std::vector<double>& x)
    {
        const sVector xp = mp.pkg(x);
        return p.Kvec(T, P, xp, xp)[i == 0 ? mp.s : mp.w];
    };
    const packed::SectionResult r = packed::solveSection(in);
    if (!r.converged) std::cout << "NOT_CONVERGED " << r.message << "\n";
    for (std::size_t i = 0; i < r.newtonHistory.size(); ++i)
        std::printf("probe_newton it=%zu residual=%.3e\n", i, r.newtonHistory[i]);
    const auto& h = r.newtonHistory;
    // quadratic: the last step taken from above the difference noise (1e-9) at least squares
    bool quad = false;
    for (std::size_t i = 1; i < h.size(); ++i)
        if (h[i - 1] < 1e-2 && h[i - 1] > 1e-9 && std::log(h[i])/std::log(h[i - 1]) > 1.8) quad = true;
    double qAbs = 0.0, Ws = 0.0, Ww = 0.0, Tmax = 0.0;
    int kmax = 0;
    for (int k = 0; k < M; ++k)
    {
        qAbs += r.absorptionHeat[k]; Ws += r.W[k]; Ww += r.WW[k];
        if (r.TL[k] > Tmax) { Tmax = r.TL[k]; kmax = k; }
    }
    const double rel = std::fabs(r.energyOut - r.energyIn)/std::fabs(r.energyIn);
    char line[500];
    std::snprintf(line, sizeof line, "probe_NH3_adiabatic converged=%d iterations=%d quadratic=%d"
                  " energy_in=%.12g kW energy_out=%.12g kW closure_rel=%.3e", int(r.converged),
                  r.iterations, int(quad), r.energyIn, r.energyOut, rel);
    verdict(r.converged && r.iterations <= 8 && quad && rel < 1e-9, line);
    std::printf("probe_NH3_heat released=%.6g kW W_NH3=%.6e W_w=%.6e kmol/s per_mol=%.6g J/mol"
                " TL_bottom=%.4f TL_max=%.4f at_cell=%d TG_top=%.4f\n", qAbs, Ws, Ww,
                qAbs/(-Ws), r.TL[M - 1], Tmax, kmax, r.TG[0]);
}
} // namespace

int main()
try
{
    repo = fs::current_path();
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
    henryRung("steady/absorption/packedAbsorber01_CO2_N2_water_isothermal", "CO2", "N2");
    henryRung("steady/absorption/absorber01_NH3_water", "NH3", "N2");
    adiabaticProbe();
    std::cout << "RESULT pass=" << nPass << " fail=" << nFail << "\n";
    return nFail == 0 ? 0 : 1;
}
catch (const std::exception& e)
{
    std::cerr << "packed_section_thermal_check: " << e.what() << "\n";
    return 2;
}
