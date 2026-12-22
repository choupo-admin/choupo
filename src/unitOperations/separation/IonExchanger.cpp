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
\*---------------------------------------------------------------------------*/

#include "IonExchanger.H"

#include "core/Advisory.H"
#include "thermo/electrolyte/ExchangeInput.H"        // electrolyte::readExchange
#include "thermo/electrolyte/SaltFromCatalogue.H"     // findIon, ionMW
#include "thermo/electrolyte/SpeciationSolver.H"
#include "thermo/Database.H"
#include "thermo/ThermoPackage.H"

#include <cmath>
#include <iomanip>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <variant>

namespace Choupo {

namespace {

// CaCO3-equivalent hardness [mg/L as CaCO3] from Ca + Mg molalities (mol/kg ~
// mol/L at rho ~ 1).  Shared definition with the Exchange beaker op.  The
// reporting basis is CaCO3 by definition ("as CaCO3"); its molar mass
// [g/mol] is the CaCO3 component record's (components/CaCO3.dat, MW),
// never a typed constant.
scalar hardnessAsCaCO3(scalar m_Ca, scalar m_Mg, scalar MW_CaCO3)
{
    return (m_Ca + m_Mg) * MW_CaCO3 * 1000.0;     // mg/L as CaCO3
}

} // anonymous namespace

int IonExchanger::solve(const DictPtr& dict,
                        const ThermoPackage& thermo,
                        int verbosity)
{
    const std::size_t Ncomp = thermo.n();

    // ---- Inlet stream (Flowsheet feed/composition deposit; same as the
    //      spiralWoundModule sibling) -------------------------------------
    auto feedDict = dict->subDict("feed");
    const scalar F_in = feedDict->lookupScalar("F", Dims::molarFlow);   // kmol/s
    const scalar T_in = feedDict->lookupScalar("T", Dims::temperature); // K
    const scalar P_in = feedDict->lookupScalar("P", Dims::pressure);    // Pa
    auto zDict = dict->subDict("composition");
    sVector z_in(Ncomp, 0.0);
    scalar zSum = 0.0;
    for (const auto& key : zDict->keys())
    {
        const std::size_t i = thermo.indexOf(key);
        z_in[i] = zDict->lookupScalar(key);
        zSum   += z_in[i];
    }
    if (std::abs(zSum - 1.0) > 1.0e-6)
        throw std::runtime_error("ionExchanger: feed composition does not sum "
            "to 1 (Sigma z = " + std::to_string(zSum) + ")");

    // ---- WHAT THE SOFTENER ACCEPTS (DEV.md 4c C188 item 5) -----------------
    //  An aqueous water analysis of ions and the case's aqueous activity
    //  model: the unit's DECLARED contract (`acceptance()` below), applied by
    //  the one function that writes such a refusal.  An authored inlet was
    //  already checked before the first unit ran; a produced one is here.
    {
        const std::string locus = type() + " '"
            + (dict->name().empty() ? type() : dict->name()) + "'";
        checkAcceptance(*this, acceptanceInletOf(feedDict, z_in, thermo, locus,
                        acceptance()), thermo, locus);
    }

    // ---- THE RESIN IS TWO NAMED STREAMS (DEV.md 4c C500) --------------------
    //  The cations the water gives up (Ca, Mg, K) and the sodium the resin
    //  gives back are matter that crosses the plant boundary.  A softener
    //  with one outlet shows them as matter lost and created, so the case
    //  must name three streams and declare which one enters the plant:
    //      outputs ( softened resinTaken resinReleased );
    //      supplies ( resinReleased );
    {
        std::vector<std::string> outs, sup;
        if (dict->found("outputs"))  outs = dict->lookupWordList("outputs");
        if (dict->found("supplies")) sup  = dict->lookupWordList("supplies");
        if (outs.size() != 3 || sup.size() != 1 || sup[0] != outs[2])
            throw std::runtime_error("ionExchanger '"
                + (dict->name().empty() ? type() : dict->name()) + "': the resin"
                " must be named.  Ion exchange moves matter between the water"
                " and the resin -- Ca, Mg, K onto it, Na off it -- and one"
                " outlet leaves that matter unaccounted (the plant's element"
                " ledger shows it created and lost).  REMEDY: declare\n"
                "        outputs  ( softened  resinTaken  resinReleased );\n"
                "        supplies ( resinReleased );\n"
                "    outputs[0] is the effluent, outputs[1] the cations the resin"
                " TAKES UP, outputs[2] the sodium it RELEASES (an inlet of the"
                " plant, computed here, hence `supplies`).  Found "
                + std::to_string(outs.size()) + " output(s) and "
                + std::to_string(sup.size()) + " supplied stream(s).");
    }

    //  The aqueous carrier from its ONE home (the contract made sure it is fed).
    const std::size_t iWater = thermo.aqueousSolventIndex();
    const scalar z_water = z_in[iWater];
    //  The solvent's molar mass [kg/mol] for the molality closure, read from
    //  its component record (the unit holds no substance constant).
    const scalar MW_water_kg = thermo.comp(iWater).MW() * 1.0e-3;

    // ---- operation{} : HARDWARE in -------------------------------------
    auto opDict = dict->subDict("operation");
    for (const auto& k : opDict->keys())
    {
        // REFUSE result-named keys: a target hardness / removal / leakage is an
        // OUTPUT, hence an outer-driver (sweep / optimisation) job, not a
        // hardware spec.  Rotating-equipment honesty for the softener.
        if (k == "removal" || k == "fraction" || k == "hardness"
         || k == "targetHardness" || k == "leakage" || k == "removalTarget")
            throw std::runtime_error("ionExchanger operation{}: '" + k + "' is "
                "a RESULT, not a hardware spec -- a softener takes resin + "
                "resinDose (+ optional bedVolume); the effluent hardness / removal is what "
                "it COMPUTES.  To hit a target hardness, vary the hardware with "
                "an outer driver (sweep / optimisation), don't name the output.");
        if (k == "CEC")
            throw std::runtime_error("ionExchanger operation{}: 'CEC' is the "
                "resin's NAMEPLATE capacity -- it lives in the resin .dat "
                "(data/standards/assets/), not in the operation.  The operation "
                "declares the CONTACT: `resinDose <value> <L/kg|kg/kg>;` (resin "
                "per kg of water treated); the solver derives X_total = CEC x "
                "dose and announces the arithmetic.");
        if (k != "resin" && k != "resinDose" && k != "bedVolume" && k != "pH")
            throw std::runtime_error("ionExchanger operation{}: unknown key '" + k
                + "'.  Grammar: resin <name>; (required) resinDose <value> "
                  "<L/kg|kg/kg>; (required -- resin contacted per kg water) "
                  "bedVolume <value> m3; (optional, KPI only) pH <number|solve>;");
    }

    // ---- Build the SpeciationInput from the INLET stream ---------------
    // totals [mol/kg water] from the inlet mole fractions: for component i,
    //   m_i = (z_i / z_water) / MW_water[kg/mol].
    electrolyte::SpeciationInput in;
    const scalar molesWaterPerKg = 1.0 / MW_water_kg;          // mol H2O / kg
    for (std::size_t i = 0; i < Ncomp; ++i)
    {
        if (i == iWater) continue;
        if (z_in[i] <= 0.0) continue;
        // component -> species through the DECLARED bridge, never by name
        // (the contract above refused any component that does not cross it
        // to one catalogued ion, and a feed carrying none).
        const SpeciesId sp = thermo.aqueousChemistry().singleMaster(
            ComponentId(thermo.comp(i).name()));
        in.totals[sp] = (z_in[i] / z_water) * molesWaterPerKg;   // mol/kg water
    }

    // pH: a number (given) or the word `solve` (electroneutrality closure).
    bool solvePH = true;
    {
        const EntryValue& pH = opDict->entryValue("pH");
        if (std::holds_alternative<std::string>(pH))
        {
            const auto& w = std::get<std::string>(pH);
            if (w != "solve")
                throw std::runtime_error("ionExchanger operation{}: pH must be a "
                    "number (given) or the word `solve` -- got '" + w + "'");
            solvePH = true;
        }
        else { solvePH = false; in.pH = opDict->lookupScalar("pH"); }
    }
    in.solvePH = solvePH;
    in.T       = T_in;

    // ---- Exchange spec : reuse the SAME reader as the beaker op ---------
    // readExchange wants an `exchange { resin ...; resinDose ...; }` sub-dict;
    // map the operation{} hardware keys onto it so the resin resolution, the
    // dose->X_total arithmetic, network load and refusals are NOT duplicated here.
    auto exDict = std::make_shared<Dictionary>("exchange");
    if (!opDict->found("resin"))
        throw std::runtime_error("ionExchanger operation{}: needs `resin "
            "<name>;` (resolved by exact name in constant/electrolyte/resins/ "
            "or data/standards/assets/)");
    exDict->insert("resin", opDict->entryValue("resin"));
    if (opDict->found("resinDose"))
    {
        exDict->insert("resinDose", opDict->entryValue("resinDose"));
        // carry the dimension metadata across (it lives per-key on the Dictionary,
        // not on the EntryValue) so readExchange's basis check sees the unit.
        if (opDict->hasDimensions("resinDose"))
            exDict->setDimensions("resinDose", opDict->dimensionsOf("resinDose"));
    }
    auto wrap = std::make_shared<Dictionary>(dict->name());
    wrap->insert("exchange", exDict);

    // THE AQUEOUS ACTIVITY MODEL IS THE CASE'S.  This unit exchanges ions on
    // a resin; it does not get to decide how their activities are evaluated.
    // The old `activityModel` key here, defaulting to Davies, was a hidden
    // default -- refused now, with the block the case must declare instead.
    if (opDict->found("activityModel"))
        throw std::runtime_error("ionExchanger: `activityModel` is no longer a"
            " unit key -- the aqueous activity model belongs to the case, in"
            " constant/thermoPhysPropDict:\n"
            "    equilibrium { aqueous { activityModel { model davies; } } }");
    //  A case that declares no aqueous activity model was refused by the
    //  contract (`needs aqueousActivityModel`).
    // The package owns the engine; this unit borrows it.
    const electrolyte::SpeciationSolver& solver = thermo.speciator();
    electrolyte::readExchange(wrap, in, solver, verbosity);

    // bedVolume : optional HARDWARE, the per-litre CEC nameplate then has a
    // physical resin-in-service.  v1 keeps the CEC eq/kg-water basis (the
    // limiting-effluent equilibrium does not depend on the absolute bed size);
    // we announce the basis so the student sees what is (and is not) used.
    scalar bedVolume = 0.0;
    if (opDict->found("bedVolume"))
    {
        bedVolume = opDict->lookupScalar("bedVolume", Dims::volume);   // m3
        if (verbosity >= 2)
            std::cout << "  [spec] bedVolume " << bedVolume << " m3 of resin in "
                         "service -- the limiting-effluent equilibrium uses the "
                         "CEC per kg water (announced above); the absolute bed "
                         "size sets cycle length / breakthrough, which are "
                         "TRANSIENT and not modelled here\n";
    }

    // ---- The MANDATORY honesty banner (shared with the Exchange beaker op,
    //      so the teaching never diverges) -------------------------------
    const std::string banner =
        "EXCHANGE EQUILIBRIUM -- limiting effluent, not a bed in service.  "
        "Water fully equilibrated with the resin at the stated CEC and "
        "selectivity (the best a fresh / fully-loaded contactor does per pass). "
        " A real fixed bed leaks rising hardness as the exchange front migrates "
        "toward breakthrough, then must be regenerated.  Cycle length, "
        "bed-volumes-to-breakthrough and regeneration are TRANSIENT and not "
        "modelled here.  Safe reading: real leakage >= this equilibrium "
        "leakage; if the equilibrium effluent is already hard, no bed will "
        "soften it.";
    AdvisoryLog::instance().add("exchange", "info", "ionExchanger", banner);
    if (verbosity >= 2)
        std::cout <<
            "\n  +-- EXCHANGE EQUILIBRIUM -- limiting effluent, not a bed in service. --+\n"
            "  | Water fully equilibrated with the resin at the stated CEC and\n"
            "  | selectivity (the best a fresh / fully-loaded contactor does per\n"
            "  | pass).  A real fixed bed leaks rising hardness as the exchange\n"
            "  | front migrates toward breakthrough, then must be regenerated.\n"
            "  | Cycle length, bed-volumes-to-breakthrough and regeneration are\n"
            "  | TRANSIENT and not modelled here.  Safe reading: real leakage >=\n"
            "  | this equilibrium leakage; if the equilibrium effluent is already\n"
            "  | hard, no bed will soften it.\n"
            "  +--------------------------------------------------------------------+\n";

    const auto res = solver.solve(in, verbosity);

    // ---- Build the `softened` effluent ProcessStream -------------------
    // Cations exchange (aqAfter); anions + water are conserved.  Rebuild the
    // per-component molality, then back to mole fractions against the same
    // water basis.  Electroneutral by construction (the kernel enforced it).
    auto aqOut = [&](const std::string& ion) {
        return res.aqAfter.count(ion) ? res.aqAfter.at(ion) : 0.0; };
    auto aqIn  = [&](const std::string& ion) {
        return res.aqBefore.count(ion) ? res.aqBefore.at(ion) : 0.0; };

    out_.clear();
    {
        // moles per kg water for each component (water itself = molesWaterPerKg)
        std::vector<scalar> molesPerKg(Ncomp, 0.0);
        molesPerKg[iWater] = molesWaterPerKg;
        scalar nTot = molesWaterPerKg;
        for (std::size_t i = 0; i < Ncomp; ++i)
        {
            if (i == iWater) continue;
            const std::string nm = thermo.comp(i).name();
            // cations the network touches use the post-exchange total; everything
            // else (anions, non-exchanged cations) keeps its inlet molality.
            scalar m = (z_in[i] / z_water) * molesWaterPerKg;     // inlet molality
            if (res.aqAfter.count(nm)) m = aqOut(nm);             // exchanged cation
            molesPerKg[i] = std::max<scalar>(m, 0.0);
            nTot += molesPerKg[i];
        }

        ProcessStream sft;
        sft.name = "softened";
        sft.T  = T_in;        // thermal-neutral v1: T held (announced below)
        sft.P  = P_in;
        sft.vf = 0.0;         // a softened water is liquid
        sft.z.assign(Ncomp, 0.0);
        for (std::size_t i = 0; i < Ncomp; ++i)
            sft.z[i] = (nTot > 0.0) ? molesPerKg[i] / nTot : 0.0;
        // Total molar flow: the water mole flow is conserved (water does not
        // exchange); F_water = F_in * z_water_in, and F_out = F_water / x_water.
        const scalar F_water = F_in * z_water;
        sft.F = (sft.z[iWater] > 0.0) ? F_water / sft.z[iWater] : F_in;
        out_.push_back(std::move(sft));
    }

    // ---- The resin streams: exactly the matter the water exchanged ----------
    //  Per component the water side changed by (before - after) mol/kg water:
    //  positive = taken up by the resin (resinTaken), negative = released by
    //  it (resinReleased).  Both flows are non-negative by construction.
    //  Equivalent for equivalent: sum z_i n_i is held equal on the two
    //  streams (the charge balance of the exchange), refused above 1e-6.
    {
        const scalar kgWater_s = F_in * z_water * (MW_water_kg * 1.0e3);   // kg/s
        sVector nTaken(Ncomp, 0.0), nReleased(Ncomp, 0.0);
        scalar eqTaken = 0.0, eqReleased = 0.0;
        for (std::size_t i = 0; i < Ncomp; ++i)
        {
            if (i == iWater) continue;
            const std::string nm = thermo.comp(i).name();
            if (!res.aqAfter.count(nm)) continue;
            const scalar d  = aqIn(nm) - aqOut(nm);            // mol/kg water
            const scalar n  = std::abs(d) * kgWater_s * 1.0e-3; // kmol/s
            const scalar zc = std::abs(electrolyte::ionCharge(
                thermo.aqueousChemistry().singleMaster(ComponentId(nm))));
            if (d > 0.0) { nTaken[i] = n;    eqTaken    += zc * n; }
            else         { nReleased[i] = n; eqReleased += zc * n; }
        }
        const scalar eqScale = std::max(eqTaken, eqReleased);
        if (eqScale > 0.0 && std::abs(eqTaken - eqReleased) > 1.0e-6 * eqScale)
            throw std::runtime_error("ionExchanger: the exchange is not "
                "equivalent for equivalent -- the resin takes "
                + std::to_string(eqTaken * 3.6e6) + " eq/h and releases "
                + std::to_string(eqReleased * 3.6e6) + " eq/h (gap above 1e-6 "
                "relative).  The speciation moved a charge the resin did not "
                "carry (a proton, a hydroxide?); the two resin streams cannot "
                "be written as the exchange of cations alone.");
        auto makeResin = [&](const char* nm, const sVector& n) {
            ProcessStream r;
            r.name = nm;  r.T = T_in;  r.P = P_in;  r.vf = 0.0;
            scalar F = 0.0;
            for (scalar v : n) F += v;
            r.F = F;
            r.z.assign(Ncomp, 0.0);
            if (F > 0.0) for (std::size_t i = 0; i < Ncomp; ++i) r.z[i] = n[i] / F;
            return r;
        };
        out_.push_back(makeResin("resinTaken", nTaken));
        out_.push_back(makeResin("resinReleased", nReleased));
        kpis_.clear();
        kpis_["resin_taken_eq_h"]    = eqTaken * 3.6e6;     // eq/h
        kpis_["resin_released_eq_h"] = eqReleased * 3.6e6;
        if (verbosity >= 2)
            std::cout << "  [resin] taken up " << std::setprecision(4)
                      << eqTaken * 3.6e6 << " eq/h (Ca, Mg, K ...), released "
                      << eqReleased * 3.6e6 << " eq/h (Na): equivalent for "
                         "equivalent, both are named streams so the plant's "
                         "mass, element and charge ledgers close\n";
    }

    // ---- KPIs ----------------------------------------------------------
    //  (kpis_ already holds the resin equivalents written above)
    const scalar MW_CaCO3 =                               // g/mol, the record's
        Database(Database::currentRoot()).loadComponent("CaCO3").MW();
    const scalar hIn  = hardnessAsCaCO3(aqIn("Ca"),  aqIn("Mg"),  MW_CaCO3);
    const scalar hOut = hardnessAsCaCO3(aqOut("Ca"), aqOut("Mg"), MW_CaCO3);
    kpis_["hardness_in_mgL_CaCO3"]  = hIn;
    kpis_["hardness_out_mgL_CaCO3"] = hOut;
    kpis_["hardness_removal_pct"]   = hIn > 0.0 ? 100.0 * (hIn - hOut) / hIn : 0.0;

    const scalar mwCa = electrolyte::ionMW("Ca");
    const scalar mwMg = electrolyte::ionMW("Mg");
    const scalar mwNa = electrolyte::ionMW("Na");
    kpis_["Ca_leakage_mgL"] = aqOut("Ca") * mwCa * 1000.0;
    kpis_["Mg_leakage_mgL"] = aqOut("Mg") * mwMg * 1000.0;

    const scalar naAdded = aqOut("Na") - aqIn("Na");      // mol/kg (>0)
    kpis_["Na_added_mgL"]  = naAdded * mwNa * 1000.0;
    kpis_["Na_added_meqL"] = naAdded * 1.0e3;             // Na monovalent: meq = mmol

    auto beta = [&](const std::string& sp) {
        return res.beta.count(sp) ? res.beta.at(sp) : 0.0; };
    kpis_["resin_loading_beta_Ca"] = beta("CaX2");
    kpis_["resin_loading_beta_Mg"] = beta("MgX2");
    kpis_["resin_loading_beta_Na"] = beta("NaX");
    kpis_["CEC_utilised_pct"]      = res.cecUtilisedPct;
    kpis_["I"]  = res.I;
    kpis_["pH"] = res.pH;
    if (bedVolume > 0.0) kpis_["bedVolume_m3"] = bedVolume;

    // Heat of exchange dH : reported but NOT applied to T (thermal-neutral v1).
    // Sum nu * dH over the cations that LOADED onto the resin (eq-for-eq with Na
    // release); a per-pass indicative figure, the T hold is announced.
    scalar dH_total = 0.0;
    for (const auto& r : in.exchange.network)
        if (r.hasDH && res.bound.count(r.species))
            dH_total += r.dH * res.bound.at(r.species);    // J/mol-w * mol/kg ~ J/kg w
    kpis_["dH_exchange_Jkgw"] = dH_total;

    if (verbosity >= 2)
    {
        std::cout << "\n=========================  Ion-exchange softener  ===\n"
                  << "  Resin:           " << in.exchange.resin
                  << "  (Gaines-Thomas, CEC " << std::scientific
                  << std::setprecision(3) << in.exchange.CEC << " eq/kg water)\n"
                  << std::defaultfloat
                  << "  Hardness:        " << std::fixed << std::setprecision(1)
                  << hIn << " -> " << hOut << " mg/L as CaCO3  (removal "
                  << std::setprecision(2) << kpis_["hardness_removal_pct"]
                  << "%)\n"
                  << "  Leakage:         Ca " << std::setprecision(3)
                  << kpis_["Ca_leakage_mgL"] << " mg/L, Mg "
                  << kpis_["Mg_leakage_mgL"] << " mg/L\n"
                  << "  Na added:        " << std::setprecision(2)
                  << kpis_["Na_added_meqL"] << " meq/L (" << kpis_["Na_added_mgL"]
                  << " mg/L) -- the salt penalty\n"
                  << "  Resin loading:   beta(CaX2) " << std::setprecision(4)
                  << kpis_["resin_loading_beta_Ca"] << ", beta(MgX2) "
                  << kpis_["resin_loading_beta_Mg"] << ", beta(NaX) "
                  << kpis_["resin_loading_beta_Na"] << "  (CEC utilised "
                  << std::setprecision(1) << kpis_["CEC_utilised_pct"] << "%)\n"
                  << "  Heat of exch.:   " << std::scientific << std::setprecision(3)
                  << dH_total << " J/kg water -- T HELD at " << std::fixed
                  << std::setprecision(2) << T_in << " K (thermal-neutral v1; "
                  << "the dH is a KPI, not applied to the stream)\n"
                  << std::defaultfloat
                  << "=====================================================\n\n";
    }

    return 0;
}

//  WHAT THE SOFTENER ACCEPTS (DEV.md 4c C188 item 5).  The four refusals its
//  solve wrote until slice B -- a feed with no aqueous carrier, a component
//  the bridge does not take to one catalogued ion, a feed with no ion, a
//  case with no aqueous activity model -- are this declaration; the
//  conditions are the same.  It offers no pass-through: the speciation and
//  the exchange equilibrium are written on the whole water analysis, and a
//  foreign component's effect on them is not something it can set aside.
UnitAcceptance IonExchanger::acceptance() const
{
    UnitAcceptance a;
    a.declared = true;
    a.solvent.aqueousRequired = true;
    a.solvent.why = "a softener exchanges the ions of an AQUEOUS solution: the"
        " speciation and the resin equilibrium are written on molalities in"
        " the aqueous carrier.";
    a.solvent.remedy = "carry the aqueous solvent (water unless the case"
        " declares another) in the feed.";
    a.needs.push_back({ UnitAcceptance::Capability::aqueousActivityModel,
        "The speciation and the exchange equilibrium are written on aqueous"
        " activities, and choosing their model is the case's: no default is"
        " applied.",
        "add to constant/thermoPhysPropDict\n"
        "        equilibrium { aqueous { activityModel { model davies; } } }" });
    a.models.rule = UnitAcceptance::ModelsRule::aqueousSolventAndIons;
    a.models.sentence = "the aqueous solvent and the IONS of a water analysis"
        " (Ca, Mg, Na, K, Cl, SO4, HCO3, ...) -- every other component must"
        " cross its declared component -> species bridge (`aqueousMapping`)"
        " to ONE aqueous species with a record in the species catalogue";
    a.models.why = "the speciation and the resin equilibrium are written ion by"
        " ion; a component that is not one ion has no place in either.";
    a.models.remedy = "feed the master IONS of the water analysis, each with"
        " its `aqueousMapping`, not a salt or a neutral molecule.";
    a.models.atLeastOne = true;
    a.models.noneWhy = "A softener needs a water analysis to soften.  REMEDY:"
        " feed the water's ions.";
    return a;
}

} // namespace Choupo
