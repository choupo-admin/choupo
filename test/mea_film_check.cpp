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
mea_film_check -- C715 E4a: the electrolyte reactive film on CO2 - MEA -
water, Austgen 1989 eNRTL set, holding CO2aq (CO2aq + 2 MEA -> MEACOO- +
MEAH+, termolecular law of Aboudheir et al. 2003, record
data/standards/assets/Aboudheir2003-CO2-MEA.dat) and MEACOO- (the carbamate
reversion, frozen inside the film: kf 0) kinetic.

Build against libchoupo and run FROM THE REPOSITORY ROOT:
    g++ -std=c++17 -O2 -pthread -I src -I . test/mea_film_check.cpp \
        -L build/linux64Gcc -lchoupo -Wl,-rpath,build/linux64Gcc -o mfc
    CHOUPO_HOME=$PWD ./mfc       # every named test; exit 1 on any FAIL

The package: tutorials/props/electrolyte/mea01_austgen1989 (30 wt % MEA,
7.016 mol MEA per kg water), loading 0.3 (2.105 mol CO2 per kg water),
313.15 K.

BENCH VALUES, DECLARED (not records, not the liquid door):
    kL = 1e-4 m/s; D_CO2aq = 1.4e-9 m2/s; D of MEA, MEAH+, MEACOO- 1.0e-9
    m2/s; other ions the species records' D0, unscaled (1e-9 without one);
    solution density 1060 kg/m3 (kg water per m3 = 1060 / (1 + sum m M));
    interface CO2aq activity 300 x the bulk's (kG = infinity).
Hand estimate (state file of the slice): k' ~ 2.4e4 1/s, Ha ~ 55, E ~ Ha
(pseudo-first order; E_inf ~ 1 + D_MEA c_MEA / (2 D_CO2 c_I) >> Ha).

Named tests:
  R_identity            the record's Table 5 rows (298 K: 1713.2, 73.7)
                        reproduced within half a unit of the last digit
  T_twin_plain          the film's twin (nothing held) solves the bulk's
                        totals to the plain package speciation (round-off)
  T_split_solveNode     split + solveNode of the bulk returns the bulk
  T_charge_step<k>      the source of each step carries charge 0
  T_rate_bulk           r of the carbamate step at the bulk / forward = 0;
                        Omega of the reversion at the bulk = 1
  F_film_N<n>           E, Ha, k', the hand estimate; N = 80 and 160
  F_grid                E(80) vs E(160)
  F_balances_N<n>       transported closure, charge flux per face, amine
                        nitrogen flux = 0 at every face
  F_cost                wall and speciations per film
*/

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
#include "thermo/electrolyte/IonTransport.H"
#include "thermo/electrolyte/ReactiveVLE.H"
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
#include "unitOperations/separation/packed/ElectrolyteFilm.H"
#include "unitOperations/separation/packed/FilmSpeciation.H"
#include "unitOperations/separation/packed/ReactiveFilmInterface.H"
#include <chrono>

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <map>
#include <memory>
#include <string>
#include <vector>


using namespace Choupo;
namespace fs = std::filesystem;
using electrolyte::SpeciationResult;

namespace {

int nFail = 0, nPass = 0;
void verdict(const std::string& name, bool ok, const std::string& detail)
{
    (ok ? nPass : nFail)++;
    std::cout << (ok ? "PASS " : "FAIL ") << name << "  " << detail << "\n";
}

std::string fmt(double v)
{
    char b[32];
    std::snprintf(b, sizeof b, "%.4e", v);
    return b;
}

fs::path repo;
std::unique_ptr<Database> db;
const double T = 313.15;
const double kgwMol = 18.01528e-3;
const double kL = 1e-4;
const double mMEA = 7.016, loading = 0.3;
const double rhoBench = 1060.0;

ThermoPackage buildAt(const fs::path& dir)
{
    fs::current_path(dir);
    ThermoPackage p = ThermoPackageBuilder::build(
        Dictionary::fromFile("constant/thermoPhysPropDict"), *db, nullptr);
    fs::current_path(repo);
    return p;
}

std::size_t idx(const ThermoPackage& p, const std::string& name)
{
    const auto& c = p.components();
    for (std::size_t i = 0; i < c.size(); ++i) if (c[i].name() == name) return i;
    throw std::runtime_error("no component " + name);
}

double rowM(const SpeciationResult& s, const std::string& n)
{
    for (const auto& r : s.rows) if (r.name == n) return r.molality;
    return 0.0;
}

bool isAmine(const std::string& n) { return n.find("MEA") != std::string::npos; }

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


    const ThermoPackage pkg = buildAt(repo / "tutorials/props/electrolyte/mea01_austgen1989");

    // ---- the record ------------------------------------------------------
    const auto kd = Dictionary::fromString("record Aboudheir2003-CO2-MEA;\n");
    const packed::FilmKinetics kin = packed::FilmKinetics::read(*kd, "mea_film_check: ");
    double worst = 0.0;
    std::cout << kin.amineCheckReport(&worst);
    verdict("R_identity", kin.termolecular() && worst <= 1.0,
            "worst identity deviation " + fmt(worst) + " of half a last digit; k_RNH2(313.15) "
            + fmt(kin.kAmine(T)) + ", k_H2O " + fmt(kin.kWater(T)) + " m6/(mol2 s)");

    // ---- the bulk --------------------------------------------------------
    sVector n(pkg.components().size(), 0.0);
    n[idx(pkg, "water")] = 1.0;
    n[idx(pkg, "monoethanolamine")] = mMEA * kgwMol;
    n[idx(pkg, "CO2")] = loading * mMEA * kgwMol;
    const SpeciationResult eq = pkg.speciateReactivePlain(T, n);
    std::cout << "  bulk (mol/kg water):";
    for (const auto& r : eq.rows) std::cout << " " << r.name << " " << fmt(r.molality);
    std::cout << "\n";
    const auto& master = pkg.reactiveEngine()->speciation();

    // ---- the twin, nothing held ---------------------------------------
    {
        packed::FilmSpeciation f0(master, {}, pkg.comp(idx(pkg, "water")).MW() * 1.0e-3);
        const SpeciationResult tw = f0.solveTwin(f0.collapse(eq), T, nullptr, f0.apparentOxygen(eq));
        double dev = 0.0;
        for (const auto& r : eq.rows)
            if (r.molality > 1e-12)
                dev = std::max(dev, std::fabs(rowM(tw, r.name) / r.molality - 1.0));
        verdict("T_twin_plain", dev < 1e-8, "max relative molality difference " + fmt(dev)
                + " (twin model " + f0.twin().activity().modelName() + ")");
    }

    // ---- the film's speciation ------------------------------------------
    packed::FilmSpeciation film(master, { packed::KineticStep::co2Carbamate(),
                                          packed::KineticStep::carbamateReversion() },
                                pkg.comp(idx(pkg, "water")).MW() * 1.0e-3);
    film.restrictOn(eq);
    const auto& tb = film.tableau();
    std::cout << "  transported:";
    for (const auto& t : tb.transported) std::cout << " " << t;
    std::cout << "\n";
    const auto bulk = film.split(eq);
    const SpeciationResult node = film.solveNode(bulk, T);
    {
        double dev = 0.0;
        for (const auto& r : eq.rows)
            if (r.molality > 1e-12)
                dev = std::max(dev, std::fabs(rowM(node, r.name) / r.molality - 1.0));
        verdict("T_split_solveNode", dev < 1e-8, "max relative molality difference " + fmt(dev));
    }
    for (std::size_t k = 0; k < tb.nHeld; ++k)
        verdict("T_charge_step" + std::to_string(k), std::fabs(tb.chargeOfSource(k)) < 1e-14,
                "charge of the source " + fmt(tb.chargeOfSource(k)));

    double mtot = 0.0;   // kg solution per kg water
    mtot = 1.0 + mMEA * 61.08e-3 + loading * mMEA * 44.01e-3;
    const double kgw = rhoBench / mtot;
    const double cMEA = rowM(eq, "MEA") * kgw, cC = rowM(eq, "CO2aq") * kgw;
    const double cW = kgw / kgwMol;
    {
        const double fwd = (kin.kAmine(T) * cMEA + kin.kWater(T) * cW) * cMEA * cC;
        const double r0 = film.rate(0, node, T, kin.kAmine(T), kgw, { kin.kWater(T) });
        const double om1 = film.omega(1, node, T);
        verdict("T_rate_bulk", std::fabs(r0 / fwd) < 1e-8 && std::fabs(om1 - 1.0) < 1e-8,
                "r/forward = " + fmt(r0 / fwd) + "; Omega(reversion) - 1 = " + fmt(om1 - 1.0));
    }

    // ---- the film -------------------------------------------------------
    packed::ElectrolyteFilmProblem pb;
    pb.film = &film;
    pb.T = T; pb.kL = kL; pb.kgwPerM3 = kgw;
    pb.bulk = bulk;
    for (const auto& r : eq.rows)
    {
        double D = 1.0e-9;
        if (r.name == "CO2aq") D = 1.4e-9;
        else if (isAmine(r.name)) D = 1.0e-9;
        else { try { D = electrolyte::ionD0(SpeciesId(r.name)); } catch (const std::exception&) {} }
        pb.D[r.name] = D;
    }
    pb.kf = { kin.kAmine(T), 0.0 };
    pb.kfExtra = { { kin.kWater(T) }, {} };
    const double aBulk = [&]{ for (const auto& r : eq.rows) if (r.name == "CO2aq") return r.activity; return 0.0; }();
    pb.kG = std::numeric_limits<double>::infinity();
    pb.mcActivity = 1.0;
    pb.CGb = 300.0 * aBulk;
    const double kpHand = film.kprime(0, node, kin.kAmine(T), kgw, { kin.kWater(T) });
    const double HaHand = std::sqrt(kpHand * 1.4e-9) / kL;
    std::cout << "  hand: c_MEA " << fmt(cMEA) << " mol/m3, c_CO2aq " << fmt(cC) << ", k' " << fmt(kpHand)
              << " 1/s, Ha " << fmt(HaHand) << ", kg water/m3 " << fmt(kgw) << "\n";

    double Egrid[2] = { 0, 0 };
    int g = 0;
    for (std::size_t N : { 80, 160 })
    {
        packed::ElectrolyteFilmSettings st;
        st.cells = N;
        st.grading = 6.0;
        const auto s = packed::solveElectrolyteFilm(pb, st);
        Egrid[g++] = s.E;
        const double Einf = 1.0 + 1.0e-9 * cMEA / (2.0 * 1.4e-9 * s.CI);
        verdict("F_film_N" + std::to_string(N), s.converged && s.Ha > 40 && s.Ha < 75 && s.E > 0.8 * s.Ha && s.E < 1.05 * s.Ha,
                "converged " + std::to_string(s.converged) + "; Ha " + fmt(s.Ha) + ", E " + fmt(s.E) + ", E/Ha "
                + fmt(s.E / s.Ha) + ", k' " + fmt(s.kprime) + " 1/s, E_inf (hand) " + fmt(Einf) + ", C_I "
                + fmt(s.CI) + " C_b " + fmt(s.Cb) + " mol/m3, J0 " + fmt(s.J0) + " mol/m2/s");
        double clo = 0.0;
        for (double c : s.closure) clo = std::max(clo, std::fabs(c));
        std::map<std::string, double> z;
        for (const auto& r : s.nodes[0].rows) z[r.name] = r.z;
        double qf = 0.0, nf = 0.0, nScale = 0.0;
        for (const auto& J : s.speciesFlux)
        {
            double q = 0.0, nn = 0.0;
            for (std::size_t i = 0; i < s.species.size(); ++i)
            {
                q += z[s.species[i]] * J[i];
                if (isAmine(s.species[i])) { nn += J[i]; nScale = std::max(nScale, std::fabs(J[i])); }
            }
            qf = std::max(qf, std::fabs(q));
            nf = std::max(nf, std::fabs(nn));
        }
        const double J0 = std::fabs(s.J0);
        verdict("F_balances_N" + std::to_string(N), clo / J0 < 1e-7 && qf / J0 < 1e-7 && nf / J0 < 1e-7,
                "max closure " + fmt(clo / J0) + " J0, |sum z J| " + fmt(qf / J0) + " J0, amine N flux "
                + fmt(nf / J0) + " J0 (largest amine species flux " + fmt(nScale / J0) + " J0), node EN "
                + fmt(s.worstNodeCharge));
        verdict("F_cost_N" + std::to_string(N), true,
                "passes " + std::to_string(s.iterations) + ", speciations " + std::to_string(s.speciations)
                + ", wall " + fmt(s.seconds) + " s");
    }
    verdict("F_grid", std::fabs(Egrid[0] / Egrid[1] - 1.0) < 5e-3,
            "E(80) " + fmt(Egrid[0]) + ", E(160) " + fmt(Egrid[1]) + ", rel " + fmt(Egrid[0] / Egrid[1] - 1.0));

    //  The element closure reads a species' RECORD formula, never its name (MEA is C2H7NO).
    {
        using electrolyte::SpeciationSolver;
        const bool ok = SpeciationSolver::formulaOfSpecies("MEA") == "C2H7NO"
            && SpeciationSolver::formulaOfSpecies("MEACOO") == "C3H6NO3-"
            && SpeciationSolver::formulaOfSpecies("H") == "H+"
            && SpeciationSolver::formulaOfSpecies("NoSuchSpecies").empty();
        verdict("G_species_formula", ok, "MEA " + SpeciationSolver::formulaOfSpecies("MEA")
                + ", MEACOO " + SpeciationSolver::formulaOfSpecies("MEACOO"));
    }

    std::cout << nPass << " PASS, " << nFail << " FAIL\n";
    return nFail ? 1 : 0;
}
catch (const std::exception& e)
{
    std::cerr << "mea_film_check: " << e.what() << "\n";
    return 2;
}
