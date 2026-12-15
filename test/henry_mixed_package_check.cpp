/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
-------------------------------------------------------------------------------
Description
    Probe of check_henry_mixed_package (C729 S2): the mixed-solvent Henry
    group as a PACKAGE serves it.  Fixture: test/fixtures/henry_mixed
    (hydrogen, benzene, water; NRTL benzene-water from the catalogue; the
    H2-benzene record is a fixture, not data).  Every hand value is built
    here from the records and from a SECOND package that holds the solvents
    alone (no group), never from the decorator under test.
\*---------------------------------------------------------------------------*/

#include "core/Constants.H"
#include "thermo/Component.H"
#include "core/Dictionary.H"
#include "materials/MaterialRegistry.H"
#include "solver/StabilityTest.H"
#include "thermo/Database.H"
#include "thermo/SurfaceTensionModel.H"
#include "thermo/ThermoAnnounce.H"
#include "thermo/ThermoPackage.H"
#include "thermo/ThermoPackageBuilder.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/activityCoefficient/HenryMixedSolventActivity.H"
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
#include "thermo/transport/StokesEinstein.H"
#include "thermo/transport/ThermalConductivityModel.H"
#include "thermo/transport/TransportModel.H"
#include "thermo/utility/UtilityCatalogue.H"
#include "thermo/vaporPressure/VaporPressureModel.H"

#include <cmath>
#include <cstdio>
#include <filesystem>
#include <functional>
#include <iostream>
#include <memory>
#include <string>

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

//  A dict that must be REFUSED with a sentence holding `needle`.
void refused(const std::string& name, const std::string& file, const std::string& needle)
{
    std::string msg = "(built without a refusal)";
    bool ok = false;
    try { (void)build(file); }
    catch (const std::exception& e) { msg = e.what(); ok = msg.find(needle) != std::string::npos; }
    row("refusal: " + name, ok, "\"" + msg.substr(0, 150) + "\"");
}

void throws(const std::string& name, const std::function<void()>& f, const std::string& needle)
{
    std::string msg = "(no refusal)";
    bool ok = false;
    try { f(); }
    catch (const std::exception& e) { msg = e.what(); ok = msg.find(needle) != std::string::npos; }
    row("refusal: " + name, ok, "\"" + msg.substr(0, 150) + "\"");
}

} // namespace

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
    fs::current_path(repo / "test" / "fixtures" / "henry_mixed");
    MaterialRegistry::loadFrom(dataRoot);
    MembraneRegistry::loadFrom(dataRoot);
    EDStackRegistry::loadFrom(dataRoot);
    HenrysLawRegistry::loadFrom(dataRoot);
    SolutionRegistry::loadFrom(dataRoot);
    UtilityCatalogue::loadFrom(dataRoot);
    thermoAnnounceLevel() = 0;

    const scalar T = 313.15, P = 2.0e6;
    const ThermoPackage vl   = build("dict.gammaPhi");
    const ThermoPackage bare = build("dict.noGroup");          // (benzene water)
    const ThermoPackage ll   = build("thermoPhysPropDict");    // gammaGamma
    const std::size_t iH = vl.indexOf("H2"), iB = vl.indexOf("benzene"), iW = vl.indexOf("water");

    //  ---- the two populations are disjoint ---------------------------------
    {
        const bool ok = !vl.isHenrySolute(iH) && vl.isMixedHenrySolute(iH)
            && !vl.isMixedHenrySolute(iB) && !vl.isMixedHenrySolute(iW)
            && vl.solventName().empty() && vl.henrySolvents().size() == 2
            && !bare.hasMixedHenryGroup() && ll.isMixedHenrySolute(ll.indexOf("H2"))
            && ll.solventName().empty();
        row("predicates: isHenrySolute false, isMixedHenrySolute true, solventName empty", ok, "");
    }

    //  ---- hand value of H_mix, K and the partner at one liquid -------------
    const HenrysLaw hB = HenrysLawRegistry::byPair("H2", "benzene");
    const HenrysLaw hW = HenrysLawRegistry::byPair("H2", "water");
    struct Hand { scalar lnHmix, KH, partnerB, partnerW, gE; };
    auto hand = [&](const sVector& x) -> Hand
    {
        const scalar xS = x[iB] + x[iW];
        sVector xr(2);
        xr[bare.indexOf("benzene")] = x[iB] / xS;
        xr[bare.indexOf("water")]   = x[iW] / xS;
        const sVector g = bare.activity().gamma(T, xr);
        const scalar lgB = std::log(g[bare.indexOf("benzene")]);
        const scalar lgW = std::log(g[bare.indexOf("water")]);
        Hand h;
        h.gE = x[iB] / xS * lgB + x[iW] / xS * lgW;
        h.lnHmix = x[iB] / xS * hB.lnH(T) + x[iW] / xS * hW.lnH(T) - h.gE;
        h.KH = std::exp(h.lnHmix) / P;                         // ideal-gas vapour
        h.partnerB = x[iH] / xS * (hB.lnH(T) - h.lnHmix - lgB);
        h.partnerW = x[iH] / xS * (hW.lnH(T) - h.lnHmix - lgW);
        return h;
    };
    auto liquid = [&](scalar xH, scalar xB)
    { sVector x(3, 0.0); x[iH] = xH; x[iB] = xB; x[iW] = 1.0 - xH - xB; return x; };
    const sVector xOrg = liquid(2.0e-3, 0.995);      // benzene-rich
    const sVector xAq  = liquid(2.0e-5, 4.0e-4);     // water-rich
    const sVector yV   = liquid(0.9, 0.07);
    scalar HmixOrg = 0.0, HmixAq = 0.0;
    for (const auto* which : { &xOrg, &xAq })
    {
        const sVector& x = *which;
        const bool org = (which == &xOrg);
        const Hand h = hand(x);
        const sVector K = vl.Kvec(T, P, x, yV);
        (org ? HmixOrg : HmixAq) = std::exp(h.lnHmix);
        const scalar e = std::abs(K[iH] / h.KH - 1.0);
        row(std::string("K of H2 = H_mix/(phi P), ") + (org ? "benzene-rich" : "water-rich"),
            e < 1.0e-12, num(e) + " K=" + num(K[iH]) + " hand=" + num(h.KH)
            + " H_mix=" + num(std::exp(h.lnHmix)) + "Pa gE/RT=" + num(h.gE));
        //  the solvents' K against the SAME solvents with no group: the ratio
        //  is exp(partner), nothing else (same Psat, ideal vapour).
        sVector xr(2), yr(2, 0.5);
        xr[bare.indexOf("benzene")] = x[iB] / (x[iB] + x[iW]);
        xr[bare.indexOf("water")]   = x[iW] / (x[iB] + x[iW]);
        const sVector K0 = bare.Kvec(T, P, xr, yr);
        const scalar pB = std::log(K[iB] / K0[bare.indexOf("benzene")]);
        const scalar pW = std::log(K[iW] / K0[bare.indexOf("water")]);
        const scalar ep = std::max(std::abs(pB - h.partnerB), std::abs(pW - h.partnerW));
        row(std::string("partner term of the solvents' K, ") + (org ? "benzene-rich" : "water-rich"),
            ep < 1.0e-12, num(ep) + " benzene=" + num(pB) + " water=" + num(pW));
        //  K(i) and Kvec are ONE answer for the solute
        const scalar e1 = std::abs(vl.K(iH, T, P, x, yV) / K[iH] - 1.0);
        row(std::string("K(i) equals Kvec for H2, ") + (org ? "benzene-rich" : "water-rich"),
            e1 < 1.0e-14, num(e1));
        //  Euler: sum x ln gamma = x_H ln(H_mix/H_r) + x_S g^E
        const sVector g = vl.activity().gamma(T, x);
        scalar lhs = 0.0;
        for (std::size_t i = 0; i < 3; ++i) lhs += x[i] * std::log(g[i]);
        const scalar rhs = x[iH] * (h.lnHmix - hB.lnH(T)) + (x[iB] + x[iW]) * h.gE;
        row(std::string("sum x ln gamma identity, ") + (org ? "benzene-rich" : "water-rich"),
            std::abs(lhs - rhs) < 1.0e-13, num(std::abs(lhs - rhs)));
    }

    //  ---- the named liquid phases stand on the same fugacity ---------------
    {
        const std::size_t jH = ll.indexOf("H2");
        const auto liq = ll.phasesOfType("liquid");
        const sVector fO = ll.phase(liq[0]).fEffective(T, P, xOrg);
        const sVector fA = ll.phase(liq[1]).fEffective(T, P, xAq);
        const scalar e = std::max(std::abs(fO[jH] / HmixOrg - 1.0), std::abs(fA[jH] / HmixAq - 1.0));
        row("named phases: f_H2/x = H_mix in each liquid", e < 1.0e-12,
            num(e) + " organic=" + num(fO[jH]) + " aqueous=" + num(fA[jH]));
        const sVector Kab = ll.Kvec_phases(liq[0], liq[1], T, P, xOrg, xAq);
        const scalar e2 = std::abs(Kab[jH] / (HmixOrg / HmixAq) - 1.0);
        row("LL partition of H2 = H_mix(organic)/H_mix(aqueous) (x_aq/x_org)", e2 < 1.0e-12,
            num(e2) + " K=" + num(Kab[jH]));
        const scalar e3 = std::abs(ll.liquidReferenceFugacity(jH, T, P) / hB.H(T) - 1.0);
        row("liquid reference fugacity of H2 = H in the first declared solvent", e3 < 1.0e-14, num(e3));
        //  stability with H2 present: finite, and the benzene/water gap found
        sVector z(3, 0.0); z[iH] = 1.0e-3; z[iB] = 0.5; z[iW] = 0.499;
        const auto r = Choupo::solver::michelsenTPD(ll.phase(liq[0]), T, P, z);
        row("LL stability with H2 present: finite tm, the benzene-water gap found",
            std::isfinite(r.tmMin) && r.tmMin < -1.0e-3, num(r.tmMin));
    }

    //  ---- one declared solvent (benzene a spectator) -----------------------
    {
        const ThermoPackage one = build("dict.oneSolvent");
        const Hand h = hand(xAq);
        const scalar lnH = hW.lnH(T) - h.gE;        // weights {water}, g^E at x''
        const scalar K = one.Kvec(T, P, xAq, yV)[iH];
        const scalar e = std::abs(K / (std::exp(lnH) / P) - 1.0);
        row("one declared solvent + a spectator: K of H2", e < 1.0e-12, num(e) + " K=" + num(K));
    }

    //  ---- an ideal inner model is still not 'ideal' ------------------------
    {
        const ThermoPackage id = build("dict.idealInner");
        const scalar g1 = id.activity().gamma(T, xOrg)[iH], g2 = id.activity().gamma(T, xAq)[iH];
        const bool ok = id.activity().modelName() == "henryMixedSolvent(ideal)"
            && vl.activity().modelName() != "ideal" && std::abs(g1 / g2 - 1.0) > 0.1;
        row("ideal inner model: modelName is never 'ideal' and gamma of H2 varies with x'", ok,
            id.activity().modelName() + " gamma=" + num(g1) + " / " + num(g2));
    }

    //  ---- the domain: finite over the simplex, a converged liquid refused --
    {
        bool finite = true;
        for (scalar xH : { 0.0, 1.0e-6, 0.3, 0.7, 1.0 })
            for (const scalar v : vl.activity().gamma(T, liquid(xH, 0.5 * (1.0 - xH))))
                finite = finite && std::isfinite(v) && v > 0.0;
        row("domain: gamma finite on x_H in [0, 1]", finite, "");
        throws("a converged liquid with x_H > 0.5",
            [&] { vl.mixedHenry()->requireInDomain(T, liquid(0.7, 0.2), "witness"); },
            "outsideDiluteConvention");
    }

    //  ---- refusals by name --------------------------------------------------
    refused("the group under phiPhi", "dict.refuse.phiPhi", "carries its own solute reference");
    refused("a missing (solute, solvent) record", "dict.refuse.missingRecord", "H2-methanol");
    refused("a record with v_inf / margulesA", "dict.refuse.vinf", "no mixing rule");
    refused("a solute that is also a solvent", "dict.refuse.soluteIsSolvent", "both a solute and");
    refused("a key outside the grammar", "dict.refuse.unknownKey", "not part of the grammar");
    refused("a solvents list under diluteSolution", "dict.refuse.diluteSolvents", "mixed-solvent Henry group");

    //  ---- C729 S3: the caloric side, served ---------------------------------
    //  Hand values from the records and the solvents-alone package:
    //    H(x) - x_S H_bare(x'') = x_H (h_ig + dH_r) + hHenry
    //    S(x) - x_S S_bare(x'') = x_H (s_ig + dH_r/T - R ln(H_r/P0))
    //        - R (x_H ln x_H + x_S ln x_S) - R x_H ln(H_mix/H_r) + hHenry/T
    //  (NRTL of the fixture is not calorimetric, so no h^E on either side.)
    {
        const Component& cH = vl.components()[iH];
        for (const auto* which : { &xOrg, &xAq })
        {
            const sVector& x = *which;
            const bool org = (which == &xOrg);
            const scalar xS = x[iB] + x[iW];
            sVector xr(2);
            xr[bare.indexOf("benzene")] = x[iB] / xS;
            xr[bare.indexOf("water")]   = x[iW] / xS;
            const Hand h = hand(x);
            const scalar dHr = hB.dissolutionEnthalpy(T), dHw = hW.dissolutionEnthalpy(T);
            const scalar hHenry = x[iH] * ((x[iB] / xS) * dHr + (x[iW] / xS) * dHw - dHr);
            const scalar Hh = xS * bare.H_stream_formation(T, P, 0.0, xr)
                            + x[iH] * (cH.h_pure_ig(T) + dHr) + hHenry;
            const scalar Sh = xS * bare.S_stream_formation(T, P, 0.0, xr)
                            + x[iH] * (cH.s_pure_ig(T) + dHr / T
                                       - constant::R * (hB.lnH(T) - std::log(constant::Pref)))
                            - constant::R * (x[iH] * std::log(x[iH]) + xS * std::log(xS))
                            - constant::R * x[iH] * (h.lnHmix - hB.lnH(T)) + hHenry / T;
            const scalar Hv = vl.H_stream_formation(T, P, 0.0, x);
            const scalar Sv = vl.S_stream_formation(T, P, 0.0, x);
            const std::string tag = org ? "benzene-rich" : "water-rich";
            row("liquid enthalpy of a group solute: served (r-leg + hHenry), " + tag,
                std::abs(Hv - Hh) < 1.0e-9 * std::abs(Hh),
                num(std::abs(Hv - Hh)) + " J/mol H=" + num(Hv) + " hHenry=" + num(hHenry));
            row("liquid entropy of a group solute: served (r-leg + hHenry/T), " + tag,
                std::abs(Sv - Sh) < 1.0e-9 * std::abs(Sh),
                num(std::abs(Sv - Sh)) + " J/mol/K S=" + num(Sv));
        }
    }

    //  ---- C729 S3: PACKAGE-LEVEL Gibbs-Helmholtz ---------------------------
    //  H = -T^2 d(G/T)/dT and S = -dG/dT of the mixed liquid, G = H - T S at
    //  fixed x, by central difference (Richardson, dT = 0.2 and 0.1 K).  Two
    //  solvents of OPPOSITE dissolution enthalpy (benzene +6000, water -4659
    //  J/mol) at x_H = 0.02.  It is the gate that SEES a wrong H/S split (a
    //  dG/dn gate cannot): with hHenry dropped from H and S, H misses by
    //  hHenry and the row fails.  The non-calorimetric NRTL liquid misses by
    //  exactly the UNFITTED (x_S+ - x_H) h^E -- the announced omission of
    //  every molecular liquid -- and that gap is asserted, not hidden.
    {
        const ThermoPackage cal = build("dict.calorimetric");
        const ThermoPackage idp = build("dict.idealInner");
        const sVector x = liquid(0.02, 0.49);
        const scalar xS = x[iB] + x[iW];
        auto gh = [&](const ThermoPackage& p, scalar& Hfd, scalar& Sfd)
        {
            auto G = [&](scalar t) { return p.H_liquid_formation(t, x) - t * p.S_liquid_formation(t, x); };
            auto dGT = [&](scalar d) { return (G(T + d) / (T + d) - G(T - d) / (T - d)) / (2.0 * d); };
            auto dG  = [&](scalar d) { return (G(T + d) - G(T - d)) / (2.0 * d); };
            Hfd = -T * T * (4.0 * dGT(0.1) - dGT(0.2)) / 3.0;
            Sfd = -(4.0 * dG(0.1) - dG(0.2)) / 3.0;
        };
        struct Case { const char* name; const ThermoPackage* p; bool gapIsHE; };
        for (const Case& c : { Case{ "ideal inner", &idp, false },
                               Case{ "calorimetric NRTL inner", &cal, false },
                               Case{ "uncalorimetric NRTL inner", &vl, true } })
        {
            scalar Hfd, Sfd;
            gh(*c.p, Hfd, Sfd);
            const scalar H = c.p->H_liquid_formation(T, x), S = c.p->S_liquid_formation(T, x);
            scalar gap = 0.0;
            if (c.gapIsHE)
            {
                sVector xr(2);
                xr[bare.indexOf("benzene")] = x[iB] / xS;
                xr[bare.indexOf("water")]   = x[iW] / xS;
                gap = (xS - x[iH]) * bare.activity().excessEnthalpy(T, xr);
            }
            const scalar eH = std::abs(Hfd - H - gap) / std::abs(H);
            const scalar eS = std::abs(Sfd - S - gap / T) / std::abs(S);
            row(std::string("Gibbs-Helmholtz H = -T^2 d(G/T)/dT, ") + c.name, eH < 1.0e-7,
                num(eH) + " rel  H=" + num(H) + " (gap " + num(gap) + " J/mol)");
            row(std::string("Gibbs-Helmholtz S = -dG/dT, ") + c.name, eS < 1.0e-7,
                num(eS) + " rel  S=" + num(S));
        }
        //  G = sum x mu, the mu K was built from (identity (3) of the design):
        //  solute mu_ig + RT ln(x H_mix/P0), solvent g_pure + RT ln(x gamma^eff).
        const Component& cH = vl.components()[iH];
        const scalar RT = constant::R * T;
        const sVector g = cal.activity().gamma(T, x);
        scalar mu = x[iH] * (cH.h_pure_ig(T) - T * cH.s_pure_ig(T)
                             + RT * std::log(x[iH] * std::exp(std::log(g[iH]) + hB.lnH(T)) / constant::Pref));
        for (std::size_t k : { iB, iW })
        {
            sVector e(2, 0.0);
            e[bare.indexOf(vl.components()[k].name())] = 1.0;
            const scalar gPure = bare.H_liquid_formation(T, e) - T * bare.S_liquid_formation(T, e);
            mu += x[k] * (gPure + RT * std::log(x[k] * g[k]));
        }
        const scalar Gv = cal.H_liquid_formation(T, x) - T * cal.S_liquid_formation(T, x);
        row("h - T s = sum x mu (the mu K was built from), calorimetric NRTL inner",
            std::abs(Gv - mu) < 1.0e-9 * std::abs(Gv), num(std::abs(Gv - mu)) + " J/mol");
    }

    throws("a one-solvent unit (Kremser absorber / stripper sentence)",
        [&] { vl.refuseMixedHenryGroup("Absorber", "the Kremser cascade assumes ONE Henry solvent"); },
        "assumes ONE Henry solvent");
    throws("ion diffusivity factor with no composition",
        [&] { (void)stokesEinstein::factor(vl, T); }, "mixed-solvent Henry group");

    fs::current_path(repo);
    std::printf("RESULT pass=%d fail=%d\n", nPass, nFail);
    if (nFail == 0) std::printf("HENRY_MIXED_PACKAGE_OK\n");
    return nFail == 0 ? 0 : 1;
}
catch (const std::exception& e)
{
    std::printf("FAIL exception %s\n", e.what());
    return 2;
}
