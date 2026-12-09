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
aqueous_caloric_check -- C661 A1: the aqueous caloric door, its refusals and
the identities it owns (docs/design/c661-a1-theory.tex, sec:aqueous-caloric).

Build against libchoupo and run FROM THE REPOSITORY ROOT:
    g++ -std=c++17 -O1 -pthread -I src -I . test/aqueous_caloric_check.cpp \
        -L build/linux64Gcc -lchoupo -Wl,-rpath,build/linux64Gcc -o /tmp/acc
    /tmp/acc                 # every named test; exit 1 on any FAIL

Named tests (one line each, PASS/FAIL):
  R1_cosolute_sucrose, R1_cosolute_ethanol   molecular co-solute refused
  R1_salt_free_is_molecular                  a salt-free liquid takes the molecular loop
  R2_lumped_nacl                             molecular gammaPhi + lumped NaCl
  R3_davies_reactive                         Davies reactive package
  R4_below_solvent_bound                     x_water < 0.5 on the reactive pitzerHMW package
  R5_charged_basis / R5_neutral_not_R5       ion components, net charge / neutral (then R3)
  R6_olsson_naoh                             OlssonNaOH (architect: refused, no accessor)
  PRICED_<case>_T<K>_m<molal>                S = (H - G)/T finite and the terms add up
  I1_gibbs_duhem_<case>_...                  n_w dln a_w + sum n_j dln(m_j g_j) = 0 (FD)
  I1_gibbs_duhem_pitzerHMW_seawater          the same for the multi-ion HMW accessor
  I2_affinity_pitzerHMW_seawater_T<K>        A/RT = 0 per network reaction at the solved state
  I4_convention_shift                        g°_j += c z_j leaves G of a neutral set unchanged
  I5_standard_gibbs_helmholtz_<case>_T<K>    -T^2 d(g°/T)/dT = h° on the single-salt standard part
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
namespace ac = aqueousCaloric;

namespace {

int nFail = 0, nPass = 0;
void verdict(const std::string& name, bool ok, const std::string& detail)
{
    (ok ? nPass : nFail)++;
    std::cout << (ok ? "PASS " : "FAIL ") << name << "  " << detail << "\n";
}

fs::path repo;
std::unique_ptr<Database> db;

ThermoPackage buildCase(const std::string& rel)
{
    fs::current_path(repo / "tutorials" / rel);
    ThermoPackage p = ThermoPackageBuilder::build(
        Dictionary::fromFile("constant/thermoPhysPropDict"), *db, nullptr);
    return p;
}

std::size_t idx(const ThermoPackage& p, const std::string& name)
{
    const auto& c = p.components();
    for (std::size_t i = 0; i < c.size(); ++i) if (c[i].name() == name) return i;
    throw std::runtime_error("no component " + name);
}

sVector comp(const ThermoPackage& p, const std::map<std::string, scalar>& m)
{
    sVector x(p.components().size(), 0.0);
    scalar s = 0.0;
    for (const auto& [k, v] : m) { x[idx(p, k)] = v; s += v; }
    for (scalar& v : x) v /= s;
    return x;
}

void expectRefusal(const std::string& name, const ThermoPackage& p, const sVector& x,
                   ac::Refusal want)
{
    std::string why;
    const ac::Refusal got = ac::classify(p, x, &why);
    bool thrownNamed = true;
    std::string thrown;
    if (want != ac::Refusal::notIonPriced)
    {
        //  The refusal must also be what S_liquid_formation throws.
        try { (void)p.S_liquid_formation(320.0, x); thrownNamed = false; thrown = "no throw"; }
        catch (const std::exception& e)
        {
            thrown = e.what();
            thrownNamed = thrown.find(std::string("[") + ac::code(want) + "]") != std::string::npos;
        }
    }
    verdict(name, got == want && thrownNamed,
            std::string("got ") + ac::code(got) + " want " + ac::code(want)
            + (thrownNamed ? "" : "; S_liquid_formation: " + thrown.substr(0, 160))
            + " -- " + why.substr(0, 120));
}

//  The single-salt Solution at (m, T) per kg of water, read from the
//  ElectrolyteModel the door reads (water's g* is irrelevant to I1/I4).
ac::Solution saltSolution(const ElectrolyteModel& el, scalar m, scalar T, scalar MwKg)
{
    scalar nuC, nuA, zC, zA;
    el.saltStoichiometry(nuC, nuA, zC, zA);
    ac::Solution s;
    s.nWater = 1.0 / MwKg;
    s.MwKg = MwKg;
    s.lnAw = std::log(el.waterActivity(m, T));
    const scalar lnG = std::log(el.gammaPM(m, T));
    s.species = { { "cation", nuC * m, zC, lnG }, { "anion", nuA * m, -zA, lnG } };
    return s;
}

void pricedCase(const std::string& rel, const std::string& salt, scalar T, scalar m)
{
    const ThermoPackage p = buildCase(rel);
    const ElectrolyteModel& el = p.electrolyte();
    const scalar Mw = p.components()[idx(p, "water")].MW() * 1.0e-3;
    const sVector x = comp(p, { { "water", 1.0 / Mw }, { salt, m } });
    char tag[96];
    std::snprintf(tag, sizeof tag, "%s_T%.2f_m%.3f", fs::path(rel).filename().c_str(), T, m);
    const ac::AqueousState st = ac::evaluate(p, T, constant::Pref, x, /*gibbsHelmholtz*/ true);
    scalar Sdirect = std::nan("");
    try { Sdirect = p.S_liquid_formation(T, x); } catch (...) {}
    const ac::Terms& t = st.terms;
    const scalar RT = constant::R * T;
    //  G rebuilt from the printed terms: the split must add up to G.
    const scalar Gterms = (t.standardH - T * t.standardS)
        + (st.H - t.relativeH - t.standardH) - T * t.solventS   // n_w g*_w
        - T * t.mixingS + t.excessG;
    char d[400];
    std::snprintf(d, sizeof d, "S=%.6f J/(mol K) H=%.3f G=%.3f relH=%.4f omittedL=%.4f solventGH=%.4f"
                  " (J/mol of liquid) S_liquid_formation=%.6f terms-G=%.2e",
                  st.S, st.H, st.G, t.relativeH, t.omittedL, t.solventGH, Sdirect, Gterms - st.G);
    verdict(std::string("PRICED_") + tag, st.priced && std::isfinite(st.S) && Sdirect == st.S
            && std::abs(Gterms - st.G) <= 1e-9 * std::abs(st.G) + 1e-9, d);

    //  I1 Gibbs-Duhem along the salt amount (n_w held).
    const ac::Solution base = saltSolution(el, m, T, Mw);
    auto at = [&](scalar h) { return saltSolution(el, m * (1.0 + h), T, Mw); };
    const scalar gd = ac::gibbsDuhemResidual(base, at, 1.0e-5);
    std::snprintf(d, sizeof d, "relative residual %.3e (tol 1e-8; central FD h = 1e-5)", gd);
    verdict(std::string("I1_gibbs_duhem_") + tag, std::abs(gd) < 1.0e-8, d);

    //  I4 the convention: g°_j -> g°_j + c z_j (c = 1e4 J/mol) on the neutral
    //  salt leaves G unchanged; on a charged set it moves G by c sum z n.
    ac::Solution sh = base;
    scalar shift = 0.0;
    for (const auto& j : sh.species) shift += 1.0e4 * j.z * j.n;
    sh.standardG += shift;
    const scalar dG = ac::gibbs(sh, T) - ac::gibbs(base, T);
    ac::Solution ch = base;
    ch.species.pop_back();                                  // cations only: charged
    ac::Solution chs = ch;
    scalar shiftc = 0.0;
    for (const auto& j : chs.species) shiftc += 1.0e4 * j.z * j.n;
    chs.standardG += shiftc;
    const scalar dGc = ac::gibbs(chs, T) - ac::gibbs(ch, T);
    std::snprintf(d, sizeof d, "neutral dG = %.3e J (want 0), charged dG = %.3e J (want %.3e),"
                  " relativeCharge %.1e / %.1e", dG, dGc, shiftc,
                  ac::relativeCharge(base.species), ac::relativeCharge(ch.species));
    verdict(std::string("I4_convention_shift_") + tag,
            std::abs(dG) <= 1e-9 * std::abs(ac::gibbs(base, T)) && std::abs(dGc - shiftc) < 1e-6 * std::abs(shiftc)
            && ac::relativeCharge(base.species) < ac::chargeTolerance
            && ac::relativeCharge(ch.species) > ac::chargeTolerance, d);

    //  I5 on the standard part: g°/T = h°/T - s°, -T^2 d(g°/T)/dT = h°.
    const scalar dT = 0.01;
    auto gOverT = [&](scalar TT)
    { return el.aqueousSaltEnthalpy(0.0, TT) / TT - el.standardSaltEntropy(TT); };
    //  One-sided three-point stencils, each inside one Criss-Cobble panel: the
    //  mean Cp is piecewise linear in T, so at a node (373.15 K) a central
    //  difference straddles a kink of d2(g/T)/dT2 and is only first order.
    //  Both sides must hold.
    const scalar dLeft  = (3.0 * gOverT(T) - 4.0 * gOverT(T - dT) + gOverT(T - 2.0 * dT)) / (2.0 * dT);
    const scalar dRight = (-3.0 * gOverT(T) + 4.0 * gOverT(T + dT) - gOverT(T + 2.0 * dT)) / (2.0 * dT);
    const scalar hL = -T * T * dLeft, hR = -T * T * dRight;
    const scalar hGH = std::abs(hL - el.aqueousSaltEnthalpy(0.0, T)) > std::abs(hR - el.aqueousSaltEnthalpy(0.0, T)) ? hL : hR;
    const scalar h0 = el.aqueousSaltEnthalpy(0.0, T);
    std::snprintf(d, sizeof d, "h0 = %.3f, -T^2 d(g0/T)/dT = %.3f J/mol (worse one-sided), relative %.2e (tol 1e-8);"
                  " s0(T) = %.4f, s0(298.15) = %.4f J/(mol K); L the case's H omits: %.4f J/mol liquid",
                  h0, hGH, (hGH - h0) / std::abs(h0), el.standardSaltEntropy(T),
                  el.standardSaltEntropy(298.15), t.omittedL);
    verdict(std::string("I5_standard_gibbs_helmholtz_") + tag,
            std::abs(hGH - h0) <= 1.0e-8 * std::abs(h0), d);
    (void)RT;
}

//  Seawater-like totals [mol/kg] for the multi-ion checks.
electrolyte::SpeciationInput seawater(scalar T)
{
    electrolyte::SpeciationInput in;
    const std::map<std::string, double> tot = {
        { "Na", 0.4690 }, { "Mg", 0.0528 }, { "Ca", 0.0103 }, { "K", 0.0102 },
        { "Cl", 0.5460 }, { "SO4", 0.0282 }, { "HCO3", 0.00206 }, { "H3BO3", 0.000416 } };
    for (const auto& [k, v] : tot) in.totals[SpeciesId(k)] = v;
    in.solvePH = true;
    in.T = T;
    return in;
}

void multiIon()
{
    fs::current_path(repo);
    electrolyte::SpeciationSolver solver("pitzerHMW");
    auto model = electrolyte::AqueousActivity::New("pitzerHMW");
    for (const scalar T : { 298.15, 318.15 })
    {
        const electrolyte::SpeciationResult res = solver.solve(seawater(T), 0);
        const auto aff = ac::reactionAffinities(res, solver.reactions(), *model, T);
        scalar worst = 0.0;
        std::string at;
        for (const auto& [sp, a] : aff) if (std::abs(a) > worst) { worst = std::abs(a); at = sp; }
        char d[300];
        std::snprintf(d, sizeof d, "%zu reactions, max |A/RT| = %.3e at %s (tol 1e-6), pH %.4f, I %.4f,"
                      " charge residual %.1e", aff.size(), worst, at.c_str(), res.pH, res.I,
                      res.chargeResidual);
        char tag[64];
        std::snprintf(tag, sizeof tag, "I2_affinity_pitzerHMW_seawater_T%.2f", T);
        verdict(tag, !aff.empty() && worst < 1.0e-6, d);

        if (T != 298.15) continue;
        //  I1 on the HMW accessor: perturb Na and Cl together (neutral) at the
        //  solved composition.
        electrolyte::IonState st;
        st.I = res.I; st.T = T;
        for (const auto& r : res.rows)
        { st.name.push_back(r.name); st.molality.push_back(r.molality); st.charge.push_back(r.z); }
        auto solAt = [&](scalar h)
        {
            electrolyte::IonState s2 = st;
            scalar I = 0.0;
            for (std::size_t j = 0; j < s2.name.size(); ++j)
            {
                if (s2.name[j] == "Na" || s2.name[j] == "Cl") s2.molality[j] *= (1.0 + h);
                I += 0.5 * s2.molality[j] * s2.charge[j] * s2.charge[j];
            }
            s2.I = I;
            const auto lg = ac::lnGammaAndPhi(*model, s2, T);
            ac::Solution s;
            s.nWater = 1.0 / s.MwKg;
            s.lnAw = lg->lnAw;
            for (std::size_t j = 0; j < s2.name.size(); ++j)
                s.species.push_back({ s2.name[j], s2.molality[j], s2.charge[j], lg->lnGamma[j] });
            return s;
        };
        const ac::Solution base = solAt(0.0);
        const scalar gd = ac::gibbsDuhemResidual(base, solAt, 1.0e-5);
        char d2[200];
        std::snprintf(d2, sizeof d2, "relative residual %.3e (tol 1e-8), phi %.5f",
                      gd, ac::lnGammaAndPhi(*model, st, T)->phi);
        verdict("I1_gibbs_duhem_pitzerHMW_seawater", std::abs(gd) < 1.0e-8, d2);
    }
    //  Davies: the accessor answers nothing (the door's R3).
    auto davies = electrolyte::AqueousActivity::New("davies");
    electrolyte::IonState st;
    st.name = { "Na", "Cl" }; st.molality = { 0.5, 0.5 }; st.charge = { 1, -1 }; st.I = 0.5;
    verdict("R3_davies_accessor_has_no_phi", !ac::lnGammaAndPhi(*davies, st, 298.15).has_value(),
            "lnGammaAndPhi(davies) = nullopt");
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

    {   const ThermoPackage p = buildCase("steady/evaporation/evaporator09_nacl_sucrose_brine");
        expectRefusal("R1_cosolute_sucrose", p,
            comp(p, { { "water", 0.90 }, { "NaCl", 0.05 }, { "sucrose", 0.05 } }), ac::Refusal::notIonPriced); }
    {   const ThermoPackage p = buildCase("steady/crystallisation/crystalliser12_nacl_pitzer_antisolvent");
        expectRefusal("R1_cosolute_ethanol", p,
            comp(p, { { "water", 0.80 }, { "NaCl", 0.05 }, { "ethanol", 0.15 } }), ac::Refusal::notIonPriced);
        const sVector x = comp(p, { { "water", 0.6 }, { "ethanol", 0.4 } });
        const ac::AqueousState st = ac::evaluate(p, 300.0, constant::Pref, x);
        scalar s = std::nan("");
        try { s = p.S_liquid_formation(300.0, x); } catch (...) {}
        verdict("R1_salt_free_is_molecular", st.saltFree && std::isfinite(s),
                "saltFree, S_liquid_formation = " + std::to_string(s) + " J/(mol K)"); }
    {   const ThermoPackage p = buildCase("steady/evaporation/evaporator01_brine");
        expectRefusal("R2_lumped_nacl", p, comp(p, { { "water", 0.95 }, { "NaCl", 0.05 } }),
                      ac::Refusal::lumpedMolecularSalt); }
    {   const ThermoPackage p = buildCase("steady/flowsheets/neutralisation01_hcl_naoh_heat");
        expectRefusal("R3_davies_reactive", p,
            comp(p, { { "water", 0.98 }, { "NaOH", 0.01 }, { "HCl", 0.01 } }), ac::Refusal::davies); }
    {   //  NaCl (nonvolatile) is what makes S refuse here at all; with water and
        //  CO2 alone the liquid is priced today (C631 frame) and stays so.
        const ThermoPackage p = buildCase("steady/flash/flash21_brine_co2_pitzer");
        expectRefusal("R4_below_solvent_bound", p,
            comp(p, { { "water", 0.30 }, { "NaCl", 0.20 }, { "CO2", 0.50 } }),
            ac::Refusal::belowSolventBound); }
    {   //  Ion components (Na, Cl as components, case-local records).
        const ThermoPackage p = buildCase("steady/membranes/membrane07_scaling_si");
        expectRefusal("R5_charged_basis", p, comp(p, { { "water", 0.98 }, { "Na", 0.02 } }),
                      ac::Refusal::chargedBasis);
        expectRefusal("R5_neutral_not_R5", p,
            comp(p, { { "water", 0.98 }, { "Na", 0.01 }, { "Cl", 0.01 } }), ac::Refusal::davies); }
    {   const ThermoPackage p = buildCase("steady/thermo/liquidDensity03_NaOH");
        expectRefusal("R6_olsson_naoh", p, comp(p, { { "water", 0.9 }, { "NaOH", 0.1 } }),
                      ac::Refusal::noLnGammaAccessor); }

    for (const scalar T : { 298.15, 373.15, 401.63 })
        for (const scalar m : { 0.1, 1.0, 5.0 })
            pricedCase("steady/evaporation/evaporator06_nacl_pitzer", "NaCl", T, m);
    for (const scalar T : { 298.15, 373.15 })
        pricedCase("steady/evaporation/evaporator07_nacl_enrtl", "NaCl", T, 1.0);
    for (const scalar T : { 298.15, 380.0 })
        pricedCase("steady/evaporation/evaporator08_naoh_dilution_heat", "NaOH", T, 2.0);

    multiIon();

    fs::current_path(repo);
    std::cout << "RESULT pass=" << nPass << " fail=" << nFail << "\n";
    return nFail == 0 ? 0 : 1;
}
catch (const std::exception& e)
{
    std::cerr << "aqueous_caloric_check: " << e.what() << "\n";
    return 2;
}
