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
film_speciation_check -- C715 E1a-1: the film-owned speciation twin, its
restricted instance and the reaction tableau
(src/unitOperations/separation/packed/FilmSpeciation.H; design 7.1 seam 4,
7.3.2, 7.3.3).

Build against libchoupo and run FROM THE REPOSITORY ROOT:
    g++ -std=c++17 -O2 -pthread -I src -I . test/film_speciation_check.cpp \
        -L build/linux64Gcc -lchoupo -Wl,-rpath,build/linux64Gcc -o fsc
    CHOUPO_HOME=$PWD ./fsc       # every named test; exit 1 on any FAIL

Named tests (one line each, PASS/FAIL):
  TWIN_<pkg>_<state>       nothing held: the twin on the collapsed totals equals
                           the package's speciateReactivePlain (rows, pH, I, a_w)
  TABLEAU_charge_<pkg>     source . charge = 0 exactly, per step
  TABLEAU_basis_<pkg>      CO2aq -1, HCO3 +1, H +1, Na 0 (engine basis, review B3)
  OMEGA_full_<pkg>_<state> Omega = Q_a/K = 1 on the twin's equilibrium state
  SPLIT_<pkg>_<state>      the restricted node at the split of an equilibrium
                           state reproduces it; r = 0 there
  RATE_sign_<pkg>          CO2aq above equilibrium: r > 0; below: r < 0
  HELD_list_refusal        a held stem the network lacks is refused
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
#include "unitOperations/separation/packed/FilmSpeciation.H"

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
    std::snprintf(b, sizeof b, "%.3e", v);
    return b;
}

fs::path repo;
std::unique_ptr<Database> db;

ThermoPackage buildAt(const fs::path& dir)
{
    fs::current_path(dir);
    return ThermoPackageBuilder::build(
        Dictionary::fromFile("constant/thermoPhysPropDict"), *db, nullptr);
}

//  CO2 - NaOH - water on pitzerHMW, read from the standards (a scratch case
//  with no constant/ overlay: the closure is the curated tree's).
fs::path co2NaohCase()
{
    const fs::path d = fs::temp_directory_path() / "choupo_fsc_co2_naoh";
    fs::create_directories(d / "constant");
    std::ofstream f(d / "constant" / "thermoPhysPropDict");
    f << "recordType thermophysicalPropertySystem;\nschemaVersion 1;\n"
         "components ( CO2 NaOH water );\n"
         "equilibrium\n{\n    formulation electrolyteGammaPhi;\n"
         "    aqueous { activityModel { ionic pitzerHMW; } }\n"
         "    vapour { fugacityModel idealGas; }\n"
         "    volatiles ( CO2 water );\n}\n";
    return d;
}

std::size_t idx(const ThermoPackage& p, const std::string& name)
{
    const auto& c = p.components();
    for (std::size_t i = 0; i < c.size(); ++i) if (c[i].name() == name) return i;
    throw std::runtime_error("no component " + name);
}

const electrolyte::SpeciesRow* rowOf(const SpeciationResult& s,
                                     const std::string& n)
{
    for (const auto& r : s.rows) if (r.name == n) return &r;
    return nullptr;
}

//  Largest relative difference over every row of `a` (molality floor 1e-30),
//  plus pH, I and a_w.
double maxRel(const SpeciationResult& a, const SpeciationResult& b,
              std::string& where)
{
    double worst = 0.0;
    auto take = [&](double x, double y, const std::string& w)
    {
        const double d = std::fabs(x - y) / std::max(std::fabs(y), 1e-30);
        if (d > worst) { worst = d; where = w; }
    };
    for (const auto& r : a.rows)
    {
        const auto* q = rowOf(b, r.name);
        if (!q) { where = "missing " + r.name; return 1.0; }
        if (std::max(r.molality, q->molality) < 1e-30) continue;
        take(r.molality, q->molality, r.name);
    }
    take(a.pH, b.pH, "pH");
    take(a.I, b.I, "I");
    take(a.aw, b.aw, "aw");
    return worst;
}

void twinCheck(const std::string& tag, const ThermoPackage& p,
               const packed::FilmSpeciation& film, double T, const sVector& n)
{
    const SpeciationResult plain = p.speciateReactivePlain(T, n);
    const SpeciationResult twin  = film.solveTwin(film.collapse(plain), T);
    std::string where;
    const double d = maxRel(twin, plain, where);
    verdict("TWIN_" + tag, d < 1e-9,
            "max rel diff " + fmt(d) + " (" + where + "), pH "
            + std::to_string(plain.pH) + ", rows "
            + std::to_string(plain.rows.size()));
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

    const double T = 298.15;
    const double kgw = 18.01528e-3;     // kg water per mol water

    // ---- NH3 - water, davies (flash09, nothing held) -------------------
    {
        const ThermoPackage p = buildAt(
            repo / "tutorials/steady/flash/flash09_nh3_water_reactive");
        const auto* eng = p.reactiveEngine();
        if (!eng) throw std::runtime_error("flash09: no reactive engine");
        packed::FilmSpeciation film(eng->speciation(), {}, p.comp(idx(p, "water")).MW() * 1.0e-3);
        for (double mNH3 : { 0.01, 0.5, 2.0 })
        {
            sVector n(p.components().size(), 0.0);
            n[idx(p, "water")] = 1.0;
            n[idx(p, "NH3")]   = mNH3 * kgw;
            twinCheck("NH3_davies_m" + std::to_string(mNH3).substr(0, 4),
                      p, film, T, n);
        }
    }

    // ---- CO2 - NaOH - water, pitzerHMW ----------------------------------
    {
        const ThermoPackage p = buildAt(co2NaohCase());
        const auto* eng = p.reactiveEngine();
        if (!eng) throw std::runtime_error("CO2-NaOH: no reactive engine");

        //  nothing held: the twin
        {
            packed::FilmSpeciation film(eng->speciation(), {}, p.comp(idx(p, "water")).MW() * 1.0e-3);
            for (double m : { 0.1, 1.0 })
                for (double f : { 0.05, 0.45 })
                {
                    sVector n(p.components().size(), 0.0);
                    n[idx(p, "water")] = 1.0;
                    n[idx(p, "NaOH")]  = m * kgw;
                    n[idx(p, "CO2")]   = f * m * kgw;
                    char tag[64];
                    std::snprintf(tag, sizeof tag, "CO2NaOH_pitzerHMW_m%.2f_f%.2f",
                                  m, f);
                    twinCheck(tag, p, film, T, n);
                }
        }

        //  CO2aq-formation held
        packed::FilmSpeciation film(eng->speciation(),
                                    { packed::KineticStep::co2Hydroxide() },
                                    p.comp(idx(p, "water")).MW() * 1.0e-3);
        bool tableauDone = false;
        for (double m : { 0.1, 1.0 })
            for (double f : { 0.05, 0.45 })
            {
                char tag[64];
                std::snprintf(tag, sizeof tag, "CO2NaOH_pitzerHMW_m%.2f_f%.2f",
                              m, f);
                sVector n(p.components().size(), 0.0);
                n[idx(p, "water")] = 1.0;
                n[idx(p, "NaOH")]  = m * kgw;
                n[idx(p, "CO2")]   = f * m * kgw;
                const SpeciationResult eq = p.speciateReactivePlain(T, n);
                if (!tableauDone)
                {
                    film.restrictOn(eq);
                    const auto& tb = film.tableau();
                    std::string adm;
                    for (const auto& a : film.admitted()) adm += " " + a;
                    std::cout << "  admitted:" << adm << "\n  tableau:";
                    for (std::size_t k = 0; k < tb.transported.size(); ++k)
                        std::cout << " " << tb.transported[k] << "(z "
                                  << tb.charge[k] << ") " << tb.source[0][k]
                                  << ";";
                    std::cout << " H2O " << tb.sourceWater[0] << "\n";
                    const double q = tb.chargeOfSource(0);
                    verdict("TABLEAU_charge_CO2NaOH", q == 0.0,
                            "source . charge = " + fmt(q));
                    std::map<std::string, double> s;
                    for (std::size_t k = 0; k < tb.transported.size(); ++k)
                        s[tb.transported[k]] = tb.source[0][k];
                    verdict("TABLEAU_basis_CO2NaOH",
                            s["CO2aq"] == -1.0 && s["HCO3"] == 1.0
                            && s["H"] == 1.0 && s["Na"] == 0.0,
                            "CO2aq " + fmt(s["CO2aq"]) + " HCO3 "
                            + fmt(s["HCO3"]) + " H " + fmt(s["H"]) + " Na "
                            + fmt(s["Na"]));
                    tableauDone = true;
                }
                const double om = film.omega(0, eq, T);
                verdict(std::string("OMEGA_full_") + tag,
                        std::fabs(om - 1.0) < 1e-9,
                        "Omega - 1 = " + fmt(om - 1.0)
                        + ", r/(kf c c) = " + fmt(1.0 - om));
                const packed::FilmNodeTotals nt = film.split(eq);
                const SpeciationResult node = film.solveNode(nt, T);
                std::string where;
                const double d = maxRel(node, eq, where);
                const double omN = film.omega(0, node, T);
                const double r = film.rate(0, node, T, 8.0, 1000.0);
                const double c1 = rowOf(node, "CO2aq")->molality * 1000.0;
                const double c2 = rowOf(node, "OH")->molality * 1000.0;
                verdict(std::string("SPLIT_") + tag,
                        d < 1e-8 && std::fabs(omN - 1.0) < 1e-8,
                        "node vs equilibrium max rel " + fmt(d) + " ("
                        + where + "); Omega - 1 = " + fmt(omN - 1.0)
                        + "; r/(kf c c) = " + fmt(r / (8.0 * c1 * c2)));
                //  CO2aq displaced up and down by 10 %: sign of r
                packed::FilmNodeTotals up = nt, dn = nt;
                up.held[0] *= 1.1;
                dn.held[0] *= 0.9;
                const double rUp = film.rate(0, film.solveNode(up, T, &node),
                                             T, 8.0, 1000.0);
                const double rDn = film.rate(0, film.solveNode(dn, T, &node),
                                             T, 8.0, 1000.0);
                verdict(std::string("RATE_sign_") + tag, rUp > 0.0 && rDn < 0.0,
                        "r(+10 %) " + fmt(rUp) + ", r(-10 %) " + fmt(rDn)
                        + " mol/m3/s");
            }

        //  the list form: a held stem the network lacks is refused
        bool refused = false;
        try
        {
            packed::KineticStep bad = packed::KineticStep::co2Hydroxide();
            bad.heldRecord = "MEACOO-formation";
            packed::FilmSpeciation f2(eng->speciation(),
                { packed::KineticStep::co2Hydroxide(), bad },
                p.comp(idx(p, "water")).MW() * 1.0e-3);
        }
        catch (const std::exception& e)
        {
            refused = std::string(e.what()).find("MEACOO-formation")
                   != std::string::npos;
        }
        verdict("HELD_list_refusal", refused,
                "MEACOO-formation absent from a CO2-NaOH network");
    }

    fs::current_path(repo);
    std::cout << nPass << " PASS, " << nFail << " FAIL\n";
    return nFail ? 1 : 0;
}
catch (const std::exception& e)
{
    std::cerr << "film_speciation_check: " << e.what() << "\n";
    return 2;
}
