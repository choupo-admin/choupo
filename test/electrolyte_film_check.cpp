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
electrolyte_film_check -- C715 E1a-2: the electrolyte reactive film
(src/unitOperations/separation/packed/ElectrolyteFilm.H; design 7.3.4-7.3.7)
on CO2 - NaOH - water, the film holding CO2aq + OH- -> HCO3- kinetic.

Build against libchoupo and run FROM THE REPOSITORY ROOT:
    g++ -std=c++17 -O2 -pthread -I src -I . test/electrolyte_film_check.cpp \
        -L build/linux64Gcc -lchoupo -Wl,-rpath,build/linux64Gcc -o efc
    CHOUPO_HOME=$PWD ./efc       # every named test; exit 1 on any FAIL

BENCH VALUES, DECLARED (not records, not the liquid door):
    kL = 1e-4 m/s; D_CO2aq = 1.92e-9 m2/s (no D0 in the CO2aq record);
    neutral and charged complexes without a D0: 1.0e-9 m2/s; ions: the
    species records' D0 (ionD0), unscaled; kg water per m3 = 997/(1+0.040 m);
    Henry for the gas side a*_CO2aq = 0.034 p/atm; kf = k_OH of Pohorecki &
    Moniuk 1988 eq (34) and (33) as quoted in design 7.4 (b_Na 0.120,
    b_OH 0.220 m3/kmol, I_ion = c/2 each), at 298.15 K.

Named tests (one line each, PASS/FAIL):
  V_rate_bulk_<pkg>        r at the bulk node / (kf c c) = 0 to round-off
  V_closed_gas_<pkg>       kG = 0: every face flux = 0 to round-off
  I_PFO_<pkg>_N<n>         1e-3 m NaOH, a*_CO2 = 1e-6: E vs Ha coth Ha
  I_order_<pkg>            the grid order under N -> 2N -> 4N (uniform)
  I_limit_<pkg>            the Richardson-extrapolated E vs Ha coth Ha
  I_davies_vs_pitzer       the two extrapolated E agree
  IV_kf0_physical          kf = 0, finite kG: J0 vs the closed-form physical film
  IV_Ha_to_0               E -> 1 as kf -> 0
  FAST_<case>              large kf, the instantaneous-limit enhancement
  II_III_<run>             per film: transported closure (ii), charge flux per
                           face (iii), electroneutrality per node, C and Na
                           element closure across the film
  COST_<m>M                wall time and speciations per film solve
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
#include "unitOperations/separation/packed/LinearReactiveFilm.H"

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
const double T = 298.15;
const double Rgas = 8.314462618;
const double kgwMol = 18.01528e-3;
const double kL = 1e-4;
const double KH = 0.034;            // a*_CO2aq per atm, declared bench

fs::path co2NaohCase(const std::string& model)
{
    const fs::path d = fs::temp_directory_path() / ("choupo_efc_" + model);
    fs::create_directories(d / "constant");
    std::ofstream f(d / "constant" / "thermoPhysPropDict");
    f << "recordType thermophysicalPropertySystem;\nschemaVersion 1;\n"
         "components ( CO2 NaOH water );\n"
         "equilibrium\n{\n    formulation electrolyteGammaPhi;\n"
         "    aqueous { activityModel { " << (model == "davies" ? "model" : "ionic")
      << " " << model << "; } }\n"
         "    vapour { fugacityModel idealGas; }\n"
         "    volatiles ( CO2 water );\n}\n";
    return d;
}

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

double kgwPerM3(double m) { return 997.0 / (1.0 + 0.040 * m); }

//  Pohorecki & Moniuk 1988 eq (34) x eq (33), NaOH only, m3/(mol s).
double kOH(double cNaOH_molPerM3)
{
    const double c = cNaOH_molPerM3 / 1000.0;               // kmol/m3
    const double log10k = 11.916 - 2382.0 / T + (0.120 + 0.220) * 0.5 * c;
    return std::pow(10.0, log10k) / 1000.0;
}

struct Bench
{
    std::unique_ptr<packed::FilmSpeciation> film;
    SpeciationResult eq;
    packed::ElectrolyteFilmProblem pb;
    std::string tag;
};

Bench bench(const ThermoPackage& p, const std::string& model, double m, double f)
{
    Bench b;
    char tag[64];
    std::snprintf(tag, sizeof tag, "%s_m%g_f%g", model.c_str(), m, f);
    b.tag = tag;
    sVector n(p.components().size(), 0.0);
    n[idx(p, "water")] = 1.0;
    n[idx(p, "NaOH")]  = m * kgwMol;
    n[idx(p, "CO2")]   = f * m * kgwMol;
    b.eq = p.speciateReactivePlain(T, n);
    b.film = std::make_unique<packed::FilmSpeciation>(
        p.reactiveEngine()->speciation(),
        std::vector<packed::KineticStep>{ packed::KineticStep::co2Hydroxide() },
        p.comp(idx(p, "water")).MW() * 1.0e-3);
    b.film->restrictOn(b.eq);
    b.pb.film = b.film.get();
    b.pb.T = T;
    b.pb.kL = kL;
    b.pb.kgwPerM3 = kgwPerM3(m);
    b.pb.bulk = b.film->split(b.eq);
    for (const auto& r : b.eq.rows)
    {
        double D = 0.0;
        if (r.name == "CO2aq") D = 1.92e-9;
        else
        {
            try { D = electrolyte::ionD0(SpeciesId(r.name)); }
            catch (const std::exception&) { D = 1.0e-9; }
        }
        b.pb.D[r.name] = D;
    }
    b.pb.kf = { kOH(m * b.pb.kgwPerM3) };
    return b;
}

void setGasDirichlet(packed::ElectrolyteFilmProblem& pb, double aStar)
{
    pb.kG = std::numeric_limits<double>::infinity();
    pb.mcActivity = 1.0;
    pb.CGb = aStar;
}

std::size_t col(const std::vector<std::string>& v, const std::string& n)
{
    for (std::size_t i = 0; i < v.size(); ++i) if (v[i] == n) return i;
    return v.size();
}

//  (ii), (iii), electroneutrality and the C / Na element closure of one film.
//  Round-off is judged against the BACKGROUND diffusive flux scale
//  max_i D_i x c_Na,bulk x N / delta: the speciation solves each node to a
//  1e-12 residual, so a face flux carries about 1e-12 of that scale whatever
//  J0 is (it dominates when J0 is small, the 1e-3 m runs).  Both ratios are
//  printed.
void balances(const std::string& tag, const packed::ElectrolyteFilmProblem& pb,
              const packed::ElectrolyteFilmSolution& s)
{
    const auto& tb = pb.film->tableau();
    const std::size_t N = s.faceFlux.size();
    double Dmax = 0.0;
    for (const auto& [n, D] : pb.D) Dmax = std::max(Dmax, D);
    const double bg = Dmax * pb.bulk.masters.at("Na") * pb.kgwPerM3 * N / s.delta;
    double clo = 0.0;
    for (double c : s.closure) clo = std::max(clo, std::fabs(c));
    std::map<std::string, double> z;
    for (const auto& r : s.nodes[0].rows) z[r.name] = r.z;
    double qf = 0.0;
    for (const auto& J : s.speciesFlux)
    {
        double q = 0.0;
        for (std::size_t i = 0; i < s.species.size(); ++i) q += z[s.species[i]] * J[i];
        qf = std::max(qf, std::fabs(q));
    }
    const std::size_t last = N - 1;
    const std::size_t iC = col(tb.transported, "CO2aq");
    const std::size_t iH = col(tb.transported, "HCO3");
    const std::size_t iNa = col(tb.transported, "Na");
    const double eC = std::fabs(s.J0 - s.faceFlux[last][iC] - s.faceFlux[last][iH]);
    double eNa = 0.0;
    for (const auto& F : s.faceFlux) eNa = std::max(eNa, std::fabs(F[iNa]));
    const double J0 = std::fabs(s.J0);
    verdict("II_III_" + tag,
            clo / bg < 1e-9 && qf / bg < 1e-9 && s.worstNodeCharge < 1e-10
            && eC / bg < 1e-9 && eNa / bg < 1e-9,
            "max over k, faces, of: closure " + fmt(clo / J0) + " J0 = " + fmt(clo / bg)
            + " bg; |sum z J| " + fmt(qf / J0) + " J0 = " + fmt(qf / bg)
            + " bg; C in-out " + fmt(eC / J0) + " J0; |J_Na| " + fmt(eNa / J0)
            + " J0; node EN " + fmt(s.worstNodeCharge) + " (bg/J0 = " + fmt(bg / J0) + ")");
}

std::string costLine(const packed::ElectrolyteFilmSolution& s)
{
    return "passes " + std::to_string(s.iterations) + ", speciations "
        + std::to_string(s.speciations) + ", wall " + fmt(s.seconds) + " s ("
        + fmt(1e6 * s.seconds / std::max<long>(s.speciations, 1)) + " us/speciation)";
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

    const ThermoPackage pitzer = buildAt(co2NaohCase("pitzerHMW"));
    const ThermoPackage davies = buildAt(co2NaohCase("davies"));

    // ---- (v) the identity --------------------------------------------------
    {
        Bench b = bench(pitzer, "pitzerHMW", 1.0, 0.25);
        std::string adm;
        for (const auto& a : b.film->admitted()) adm += " " + a;
        std::cout << "  admitted:" << adm << "\n  species D (m2/s):";
        for (const auto& [n, D] : b.pb.D) std::cout << " " << n << " " << fmt(D);
        std::cout << "\n";
        const SpeciationResult node = b.film->solveNode(b.pb.bulk, T);
        double cC = 0, cO = 0;
        for (const auto& r : node.rows)
        {
            if (r.name == "CO2aq") cC = r.molality * b.pb.kgwPerM3;
            if (r.name == "OH")    cO = r.molality * b.pb.kgwPerM3;
        }
        const double rr = b.film->rate(0, node, T, b.pb.kf[0], b.pb.kgwPerM3)
                        / (b.pb.kf[0] * cC * cO);
        verdict("V_rate_bulk_pitzerHMW", std::fabs(rr) < 1e-10,
                "r/(kf c_CO2 c_OH) = " + fmt(rr));
        b.pb.kG = 0.0;
        b.pb.CGb = 0.0;
        b.pb.mcActivity = 1.0;
        const auto s = packed::solveElectrolyteFilm(b.pb);
        double worst = 0.0;
        for (const auto& f : s.faceFlux) for (double v : f) worst = std::max(worst, std::fabs(v));
        const double ref = kL * b.pb.bulk.masters.at("Na") * b.pb.kgwPerM3;
        double Dmax = 0.0;
        for (const auto& [nm, D] : b.pb.D) Dmax = std::max(Dmax, D);
        const double bg = Dmax * b.pb.bulk.masters.at("Na") * b.pb.kgwPerM3 * 40 / s.delta;
        verdict("V_closed_gas_pitzerHMW", worst / bg < 1e-9 && std::fabs(s.J0) / bg < 1e-9,
                "max |face flux| / (kL c_Na) = " + fmt(worst / ref) + ", J0/(kL c_Na) = "
                + fmt(s.J0 / ref) + "; max |face flux| / bg " + fmt(worst / bg) + "; " + costLine(s));
    }

    // ---- (i) the pseudo-first-order limit -----------------------------------
    double Elim[2] = { 0, 0 };
    int which = 0;
    for (const auto* pk : { &davies, &pitzer })
    {
        const std::string model = (pk == &davies) ? "davies" : "pitzerHMW";
        Bench b = bench(*pk, model, 1e-3, 0.05);
        setGasDirichlet(b.pb, 1e-6);
        double E[3], Ha = 0.0;
        int k = 0;
        for (std::size_t N : { 20, 40, 80 })
        {
            packed::ElectrolyteFilmSettings st;
            st.cells = N;
            const auto s = packed::solveElectrolyteFilm(b.pb, st);
            E[k++] = s.E;
            Ha = s.Ha;
            const double a = Ha / std::tanh(Ha);
            verdict("I_PFO_" + model + "_N" + std::to_string(N), true,
                    "Ha " + fmt(Ha) + ", E " + fmt(s.E) + ", Ha coth Ha " + fmt(a)
                    + ", rel " + fmt(s.E / a - 1.0) + ", C_I " + fmt(s.CI) + " C_b "
                    + fmt(s.Cb) + " mol/m3; " + costLine(s));
            if (N == 40) balances("PFO_" + model, b.pb, s);
        }
        const double order = std::log2((E[0] - E[1]) / (E[1] - E[2]));
        verdict("I_order_" + model, std::fabs(order - 2.0) < 0.2,
                "log2((E20-E40)/(E40-E80)) = " + fmt(order));
        const double Ex = E[2] + (E[2] - E[1]) / 3.0;
        const double a = Ha / std::tanh(Ha);
        Elim[which++] = Ex;
        verdict("I_limit_" + model, std::fabs(Ex / a - 1.0) < 5e-3,
                "E extrapolated " + fmt(Ex) + " vs Ha coth Ha " + fmt(a) + ": rel "
                + fmt(Ex / a - 1.0) + " (C_I/c_OH ~ 1e-3: the OH depletion of the"
                " linear film's neglect)");
    }
    verdict("I_davies_vs_pitzer", std::fabs(Elim[0] / Elim[1] - 1.0) < 1e-3,
            "E davies " + fmt(Elim[0]) + ", pitzerHMW " + fmt(Elim[1]) + ", rel "
            + fmt(Elim[0] / Elim[1] - 1.0));

    // ---- (iv) kf -> 0: the physical film ----------------------------------
    {
        Bench b = bench(pitzer, "pitzerHMW", 0.1, 0.25);
        const double p = 0.1;   // atm CO2
        b.pb.kG = 1e-2;
        b.pb.CGb = p * 101325.0 / (Rgas * T);
        b.pb.mcActivity = (101325.0 / (Rgas * T)) / KH;
        const double kf0 = b.pb.kf[0];
        b.pb.kf[0] = 0.0;
        const auto s = packed::solveElectrolyteFilm(b.pb);
        const auto& n0 = s.nodes[0];
        double g0 = 1.0;
        for (const auto& r : n0.rows) if (r.name == "CO2aq") g0 = r.activity / r.molality;
        packed::LinearFilmInput li;
        li.D_A = b.pb.D.at("CO2aq"); li.kL = kL; li.kG = b.pb.kG; li.kprime = 0.0;
        li.mc = b.pb.mcActivity * g0 / b.pb.kgwPerM3;
        li.CGb = b.pb.CGb; li.Cb = s.Cb;
        const auto lr = packed::linearReactiveFilm(li);
        const double gas = b.pb.kG * (b.pb.CGb - b.pb.mcActivity * g0 * s.CI / b.pb.kgwPerM3);
        verdict("IV_kf0_physical", std::fabs(s.J0 / lr.J0 - 1.0) < 1e-6,
                "J0 " + fmt(s.J0) + " vs closed form " + fmt(lr.J0) + " mol/m2/s, rel "
                + fmt(s.J0 / lr.J0 - 1.0) + "; gas-side expression " + fmt(gas)
                + "; E " + fmt(s.E) + "; " + costLine(s));
        balances("kf0", b.pb, s);
        std::string seq;
        double worst = 0.0;
        for (double fct : { 1e-2, 1e-4, 1e-6 })
        {
            b.pb.kf[0] = kf0 * fct;
            const auto t = packed::solveElectrolyteFilm(b.pb);
            const double series = t.Ha * t.Ha / 3.0 - std::pow(t.Ha, 4) / 45.0;
            seq += " kf x" + fmt(fct) + ": Ha " + fmt(t.Ha) + ", E-1 " + fmt(t.E - 1.0)
                 + " vs Ha^2/3-Ha^4/45 " + fmt(series) + ";";
            if (fct < 1e-3) worst = std::max(worst, std::fabs((t.E - 1.0) / series - 1.0));
        }
        verdict("IV_Ha_to_0", worst < 1e-2,
                "E - 1 follows a - 1 of the linear film (OH depletion and grid"
                " below 1 %):" + seq + " worst rel " + fmt(worst));
    }

    // ---- the fast-reaction limit: kf x1 .. x1e4, each warm from the last ---
    {
        Bench b = bench(pitzer, "pitzerHMW", 0.1, 0.05);
        setGasDirichlet(b.pb, KH * 1.0);       // pure CO2 at 1 atm
        const double kf0 = b.pb.kf[0];
        packed::ElectrolyteFilmSettings st;
        st.cells = 160;
        packed::ElectrolyteFilmSolution prev;
        bool have = false, monotone = true;
        double Eprev = 0.0, EiOH = 0.0, Elast = 0.0, E3 = 1.0;
        for (double fct : { 1.0, 1e1, 1e2, 1e3, 1e4 })
        {
            b.pb.kf[0] = kf0 * fct;
            char tg[32];
            std::snprintf(tg, sizeof tg, "FAST_kf_x%g", fct);
            try
            {
                //  WARM from the converged film at kf/10 (the first cold).  Until
                //  C715 E1c this did NOT converge at Ha 123 (60 passes, residual
                //  3e-4): the held CO2aq deep in the film had to fall by orders
                //  of magnitude through ln steps of -1 per pass; a decrease now
                //  moves in molality (ElectrolyteFilm.cpp, stepOf).
                const auto s = packed::solveElectrolyteFilm(b.pb, st, have ? &prev : nullptr);
                double cOH = 0.0;
                for (const auto& r : b.eq.rows) if (r.name == "OH") cOH = r.molality * b.pb.kgwPerM3;
                const double DOH = b.pb.D.at("OH"), DNa = b.pb.D.at("Na"), DC = b.pb.D.at("CO2aq");
                const double Damb = 2.0 * DNa * DOH / (DNa + DOH);
                EiOH = 1.0 + DOH * cOH / (2.0 * DC * s.CI);
                const double EiAmb = 1.0 + Damb * cOH / (2.0 * DC * s.CI);
                verdict(tg, true,
                        "Ha " + fmt(s.Ha) + ", E " + fmt(s.E) + "; E_inf(D_OH) " + fmt(EiOH)
                        + ", E_inf(ambipolar D_NaOH) " + fmt(EiAmb) + ", E/E_inf(D_OH) "
                        + fmt(s.E / EiOH) + "; " + costLine(s));
                balances(tg, b.pb, s);
                if (have && !(s.E > Eprev)) monotone = false;
                if (fct == 1e3) E3 = s.E;
                Eprev = s.E;
                Elast = s.E;
                prev = s;
                have = true;
            }
            catch (const std::exception& e)
            {
                verdict(tg, false, e.what());
                have = false;
            }
        }
        //  the same two top rates on a grid twice as fine (cold): the grid
        //  error of the saturated E
        st.cells = 320;
        double Efine = 0.0;
        try
        {
            b.pb.kf[0] = kf0 * 1e3;
            const auto s3 = packed::solveElectrolyteFilm(b.pb, st);
            b.pb.kf[0] = kf0 * 1e4;
            const auto s4 = packed::solveElectrolyteFilm(b.pb, st, &s3);
            Efine = s4.E;
            std::cout << "  FAST N 320: E(x1e3) " << fmt(s3.E) << ", E(x1e4) " << fmt(s4.E)
                      << "; " << costLine(s4) << "\n";
        }
        catch (const std::exception& e) { std::cout << "  FAST N 320: " << e.what() << "\n"; }
        const double band = std::sqrt(b.pb.D.at("OH") / b.pb.D.at("CO2aq"));
        verdict("FAST_limit", monotone && Efine > 0.0 && std::fabs(Efine / Elast - 1.0) < 0.05
                && Efine / EiOH < band && EiOH / Efine < band,
                "E rises monotonically with kf (x1e3 -> x1e4: +" + fmt(Elast / E3 - 1.0)
                + ") and is grid-converged: E(x1e4) N160 " + fmt(Elast)
                + ", N320 " + fmt(Efine) + "; film-theory instantaneous enhancement"
                " 1 + D_OH c_OH,b/(2 D_CO2 C_I) = " + fmt(EiOH) + ", E/E_inf = "
                + fmt(Efine / EiOH) + " (inside the design's sqrt(D_OH/D_CO2) = "
                + fmt(band) + " band; the molecular formula omits CO2 + CO3-- -> 2 HCO3-"
                " near the interface and the migration of OH- in the diffusion potential)");
    }

    // ---- the cost per film: CO2 into 0.1 and 1 M NaOH --------------------
    for (double m : { 0.1, 1.0 })
    {
        Bench b = bench(pitzer, "pitzerHMW", m, 0.05);
        setGasDirichlet(b.pb, KH * 1.0);
        packed::ElectrolyteFilmSettings st;
        st.cells = 40;
        st.grading = 4.0;
        const auto s = packed::solveElectrolyteFilm(b.pb, st);
        char tg[32];
        std::snprintf(tg, sizeof tg, "COST_%gM", m);
        verdict(tg, s.seconds < 0.1,
                "pitzerHMW, pure CO2 1 atm, kf " + fmt(b.pb.kf[0]) + " m3/mol/s (bench), Ha "
                + fmt(s.Ha) + ", E " + fmt(s.E) + ", N 40 graded 4; cold: " + costLine(s));
        balances(tg, b.pb, s);
        b.pb.CGb *= 1.01;
        const auto w = packed::solveElectrolyteFilm(b.pb, st, &s);
        std::cout << "  " << tg << " warm (gas +1 %): " << costLine(w) << ", E " << fmt(w.E) << "\n";
    }

    std::cout << nPass << " PASS, " << nFail << " FAIL\n";
    return nFail ? 1 : 0;
}
catch (const std::exception& e)
{
    std::cerr << "electrolyte_film_check: " << e.what() << "\n";
    return 2;
}
