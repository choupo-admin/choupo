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
    reagentDoser: see ReagentDoser.H.  Policy only -- the dose is
    ThermoPackage::doseReactiveToPH, the state flashState::specifiedFlash.

\*---------------------------------------------------------------------------*/

#include "ReagentDoser.H"
#include "streams/Composition.H"
#include "streams/SpeciationBlock.H"
#include "thermo/electrolyte/DoseToPH.H"
#include "thermo/electrolyte/ReactiveVLE.H"
#include "unitOperations/flash/SpecifiedFlash.H"
#include "unitOperations/flash/StreamEquilibrium.H"

#include <cmath>
#include <iomanip>
#include <iostream>
#include <memory>
#include <sstream>
#include <stdexcept>
#include <variant>

namespace Choupo {

namespace
{
    //  The temperature the law was evaluated at and the temperature the
    //  (P, H) state of its answer returns agree within this [K].
    constexpr scalar lawTemperatureTolerance = 1.0e-3;
    constexpr int    maxLawPasses            = 8;
    //  "All liquid", the threshold the post-solve speciation pass uses.
    constexpr scalar liquidVfThreshold       = 1.0e-6;

    std::string fmt(scalar v, int prec = 6)
    {
        std::ostringstream o;
        o << std::setprecision(prec) << v;
        return o.str();
    }
}

int ReagentDoser::solve(const DictPtr& dict,
                        const ThermoPackage& thermo,
                        int verbosity)
{
    const std::size_t n = thermo.n();
    const std::string unitName = dict->name().empty() ? type() : dict->name();
    const std::string who = "reagentDoser '" + unitName + "'";

    // ---- (7) the titrant is a NAMED stream that enters the plant ----------
    std::vector<std::string> outs, sup;
    if (dict->found("outputs"))  outs = dict->lookupWordList("outputs");
    if (dict->found("supplies")) sup  = dict->lookupWordList("supplies");
    if (outs.size() != 2 || sup.size() != 1 || sup[0] != outs[1])
        throw std::runtime_error(who + ": the dose must be a named stream."
            "  The titrant this unit adds is matter that crosses the plant"
            " boundary, and its flow is computed here; with one outlet the"
            " plant's mass and element ledgers show it created.  REMEDY:"
            " declare\n"
            "        outputs  ( adjusted  dose );\n"
            "        supplies ( dose );\n"
            "    outputs[0] is the stream brought to the target pH,"
            " outputs[1] the titrant stream (an inlet of the plant, computed"
            " here, hence `supplies`).  Found "
            + std::to_string(outs.size()) + " output(s) and "
            + std::to_string(sup.size()) + " supplied stream(s)"
            + ((outs.size() == 2 && sup.size() == 1)
                 ? ", and `supplies` names '" + sup[0] + "', not outputs[1] '"
                   + outs[1] + "'." : "."));

    // ---- the inlet ---------------------------------------------------------
    if (!dict->found("feed"))
        throw std::runtime_error(who + ": no inlet.  REMEDY: `in <stream>;`"
            " (one liquid stream; a second process stream is a mixer's job).");
    auto feedDict = dict->subDict("feed");
    const scalar F_in = feedDict->lookupScalar("F");      // kmol/s
    const scalar T_in = feedDict->lookupScalar("T");      // K
    const scalar P_in = feedDict->lookupScalar("P");      // Pa
    const std::string inName = feedDict->lookupWordOrDefault("streamName", "?");
    sVector z_in(n, 0.0);
    {
        auto cd = dict->subDict("composition");
        scalar zs = 0.0;
        for (const auto& key : cd->keys())
        {
            z_in[thermo.indexOf(key)] = cd->lookupScalar(key);
            zs += cd->lookupScalar(key);
        }
        if (zs > 0.0) for (auto& v : z_in) v /= zs;
    }

    // ---- operation {} ------------------------------------------------------
    if (!dict->found("operation"))
        throw std::runtime_error(who + ": no `operation {}` block.  REMEDY:\n"
            "        operation\n        {\n"
            "            pH           <target>;\n"
            "            titrant      { massComposition { <component> <w>; water <w>; }  T <K>; }\n"
            "            maximumDose  <kg of titrant per kg of inlet>;\n"
            "        }");
    auto op = dict->subDict("operation");

    // (6) `pH solve;` is the mixer's question, not this unit's.
    if (!op->found("pH"))
        throw std::runtime_error(who + ": `operation { pH <target>; }` is"
            " missing -- the target pH of '" + outs[0] + "' is what this unit"
            " is for.");
    {
        const EntryValue& v = op->entryValue("pH");
        if (std::holds_alternative<std::string>(v))
            throw std::runtime_error(who + ": `pH " + std::get<std::string>(v)
                + ";` -- this unit needs a TARGET, a number in [0, 14].  A"
                " mixer already reports the solved pH of what it mixes: to"
                " read the pH a given dose produces, feed the titrant to a"
                " `mixer` as an authored stream and read `<outlet>.pH`.");
    }
    const scalar pHtarget = op->lookupScalar("pH");

    if (!op->found("maximumDose"))
        throw std::runtime_error(who + ": `maximumDose` is mandatory -- the"
            " largest dose the unit may answer with, in kg of titrant"
            " solution per kg of inlet.  REMEDY: `maximumDose 0.05 kg/kg;`"
            " in operation {}.");
    const scalar maxDose = op->lookupScalar("maximumDose");
    if (!(maxDose > 0.0) || !std::isfinite(maxDose))
        throw std::runtime_error(who + ": `maximumDose " + fmt(maxDose)
            + "` must be a positive number (kg of titrant per kg of inlet).");

    // (3) the titrant: components of the package, each with a bridge.
    if (!op->found("titrant"))
        throw std::runtime_error(who + ": no `titrant {}` block.  REMEDY:\n"
            "        titrant { massComposition { <component> <w>; water <w>; }  T <K>; }");
    auto tit = op->subDict("titrant");
    for (const char* blk : { "massComposition", "molarComposition" })
        if (tit->found(blk))
            for (const auto& key : tit->subDict(blk)->keys())
            {
                bool known = true;
                try { (void)thermo.indexOf(key); }
                catch (const std::exception&) { known = false; }
                if (!known)
                    throw std::runtime_error(who + ": titrant component '"
                        + key + "' is not a component of this case's package."
                        "  REMEDY: add it to `components ( ... )` in"
                        " constant/thermoPhysPropDict (its record must carry"
                        " the bridge to the aqueous masters, `aqueousMapping`"
                        " or `dissociatesTo`).");
            }
    if (!tit->found("T"))
        throw std::runtime_error(who + ": `titrant { T <K>; }` is missing --"
            " the titrant's temperature enters the energy balance (it is"
            " delivered at the process pressure).");
    const scalar  T_tit = tit->lookupScalar("T");
    const sVector x_tit = readComposition(tit, thermo, who + " titrant");

    const auto* cfg = thermo.reactiveConfig();
    if (cfg)
        for (std::size_t i = 0; i < n; ++i)
        {
            if (x_tit[i] <= 0.0 || i == cfg->solventIdx) continue;
            bool bridged = false;
            for (const auto& fam : cfg->families)
                if (fam.apparentIdx == i && !fam.mapping.empty())
                { bridged = true; break; }
            if (!bridged)
                throw std::runtime_error(who + ": titrant component '"
                    + thermo.comp(i).name() + "' has no bridge to the aqueous"
                    " masters, so the pH network cannot see it and it would"
                    " be dosed as an inert.  REMEDY: declare on its component"
                    " record the line that maps it to its masters --"
                    " `aqueousMapping { <master> <nu>; }` (or the legacy"
                    " `dissociatesTo { ... }`) -- or take it out of the"
                    " titrant.");
        }

    // ---- (8) this unit doses a LIQUID --------------------------------------
    const std::size_t iW = cfg ? cfg->solventIdx : thermo.aqueousSolventIndex();
    if (dict->found("solids"))
        throw std::runtime_error(who + ": inlet '" + inName + "' carries"
            " solids -- this unit doses a liquid (the dose law speciates one"
            " aqueous phase).  REMEDY: separate the solids upstream.");
    if (!(z_in[iW] > 0.0))
        throw std::runtime_error(who + ": inlet '" + inName + "' carries no"
            " solvent water -- this unit doses a liquid, and there is no"
            " aqueous phase to bring to a pH.  REMEDY: feed an aqueous"
            " stream.");
    const scalar vf_in = flashState::resolvedInletVaporFraction(
        feedDict, T_in, P_in, z_in, thermo, who + " inlet '" + inName + "'");
    if (vf_in >= liquidVfThreshold)
        throw std::runtime_error(who + ": inlet '" + inName + "' is not all"
            " liquid (vapour fraction " + fmt(vf_in) + " at " + fmt(T_in)
            + " K, " + fmt(P_in) + " Pa) -- this unit doses a liquid.  REMEDY:"
            " condense or separate it upstream (a flash), or raise the"
            " pressure.");

    // ---- amounts ------------------------------------------------------------
    sVector nIn(n, 0.0);
    scalar  kgIn = 0.0, mwTit = 0.0, xReagent = 0.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        nIn[i]  = F_in * z_in[i];                       // kmol/s
        kgIn   += nIn[i] * thermo.comp(i).MW();         // kg/s
        mwTit  += x_tit[i] * thermo.comp(i).MW();       // kg/kmol of solution
        if (i != iW) xReagent += x_tit[i];
    }
    //  The law's unit of titrant is 1 kmol/s of the titrant SOLUTION, so its
    //  dose is the titrant's molar flow and its bound is maximumDose in kmol/s.
    const scalar maxFlow = maxDose * kgIn / mwTit;      // kmol/s

    // ---- energy: the two inlets on the report's surface ---------------------
    std::vector<std::string> notes;
    const scalar H_inlet = flashState::priceState(T_in, P_in, z_in, F_in,
        false, vf_in, thermo, who + " inlet '" + inName + "'", &notes);
    auto titDict = std::make_shared<Dictionary>("titrant");
    titDict->insert("vf", 0.0);
    const scalar vf_tit = flashState::resolvedInletVaporFraction(
        titDict, T_tit, P_in, x_tit, thermo, who + " titrant");
    const scalar h_tit = flashState::priceState(T_tit, P_in, x_tit, 1.0,
        false, vf_tit, thermo, who + " titrant", &notes);   // kW per kmol/s

    // ---- the law at T, the (P, H) state of its answer, again if T moved -----
    electrolyte::DoseToPHResult res;
    scalar  T_law = T_in, T_out = T_in, vf_out = 0.0, F_tit = 0.0, F_out = F_in;
    scalar  pH_in = 0.0;
    sVector z_out = z_in, nOut = nIn;
    int     passes = 0, speciations = 0;
    bool    settled = false;
    std::vector<std::string> flashNotes;
    for (int pass = 0; pass < maxLawPasses && !settled; ++pass)
    {
        res = thermo.doseReactiveToPH(T_law, nIn, x_tit, pHtarget, maxFlow,
                                      who, 0);
        ++passes;
        speciations += res.givenPHSolves;
        if (pass == 0) pH_in = res.pHbefore;     // the inlet at its own T
        F_tit = res.dose;
        F_out = F_in + F_tit;
        for (std::size_t i = 0; i < n; ++i)
        {
            nOut[i]  = nIn[i] + F_tit * x_tit[i];
            z_out[i] = nOut[i] / F_out;
        }

        flashState::FlashSpecification spec;
        spec.pair   = flashState::SpecPair::PH;
        spec.P      = P_in;
        spec.target = (H_inlet + F_tit * h_tit) / F_out;    // J/mol
        spec.seed   = (F_in * T_in + F_tit * T_tit) / F_out;
        spec.flash.tolerance = 1.0e-9;
        spec.flash.maxIter   = 60;
        spec.flash.verbosity = (verbosity >= 4) ? 3 : 0;
        spec.controls = flashState::FlashSpecification::defaultControls(
                            flashState::SpecPair::PH);
        spec.controls.tolerance = 1.0e-6;                   // J/mol, absolute
        spec.controlsDeclared   = true;
        const flashState::SpecifiedState st =
            flashState::specifiedFlash(thermo, z_out, spec, verbosity, false);
        T_out  = st.T;
        vf_out = st.onSaturationPlateau ? st.vaporFraction : st.phases.V_over_F;
        flashNotes = st.notes;                  // said once, at the answer

        settled = std::abs(T_out - T_law) <= lawTemperatureTolerance;
        if (!settled) T_law = T_out;
    }

    for (const auto& nt : flashNotes) notes.push_back(nt);

    // (13) the ANSWER must be a liquid: the law speciated one.
    if (vf_out >= liquidVfThreshold)
        throw std::runtime_error(who + ": the dosed stream flashes (vapour"
            " fraction " + fmt(vf_out) + " at " + fmt(T_out) + " K, "
            + fmt(P_in) + " Pa, dose " + fmt(F_tit * 3600.0) + " kmol/h); this"
            " unit speciates a liquid, so its pH would describe a material"
            " the stream is not.  REMEDY: dose the titrant as an aqueous"
            " solution instead of a neat volatile, raise the pressure, or"
            " use a `mixer` followed by a flash and read the liquid's pH.");

    // ---- the second route: ONE `pH solve` speciation at (T_out, mixed) ------
    const electrolyte::SpeciationResult conf =
        thermo.speciateReactiveAsLiquid(T_out, nOut);
    const scalar pH_out      = conf.pH;
    const scalar pH_residual = std::abs(pH_out - pHtarget);

    const scalar doseKg_h   = F_tit * mwTit * 3600.0;
    const scalar doseEq_h   = res.eqPerUnit * F_tit * 3.6e6;
    const scalar eqPerMol   = (xReagent > 0.0) ? res.eqPerUnit / xReagent : 0.0;
    const scalar dosePerKg  = (kgIn > 0.0) ? F_tit * mwTit / kgIn : 0.0;

    // ---- streams -------------------------------------------------------------
    produced_.clear();
    {
        ProcessStream a;
        a.name = outs[0];
        a.F = F_out;  a.T = T_out;  a.P = P_in;  a.z = z_out;  a.vf = 0.0;
        a.speciation = speciationBlock(thermo, conf,
                                       nOut[iW] * thermo.comp(iW).MW(), pH_out);
        produced_.push_back(std::move(a));

        ProcessStream t;
        t.name = outs[1];
        t.F = F_tit;  t.T = T_tit;  t.P = P_in;  t.z = x_tit;  t.vf = vf_tit;
        produced_.push_back(std::move(t));
    }

    kpis_.clear();
    kpis_["dose_kg_h"]         = doseKg_h;
    kpis_["dose_eq_h"]         = doseEq_h;
    kpis_["dose_per_kg_inlet"] = dosePerKg;
    kpis_["eq_per_mol"]        = eqPerMol;
    kpis_["pH_in"]             = pH_in;
    kpis_["pH_out"]            = pH_out;
    kpis_["pH_residual"]       = pH_residual;
    //  C631 S3b-2: the stream enthalpy carries the heat of the aqueous
    //  reactions, so T_out is the temperature of the neutralised stream.
    kpis_["T_out"]             = T_out;
    //  The change of the reaction term of H across the unit [kW]: part of the
    //  enthalpy balance above, shown apart so the reader sees where the
    //  temperature came from.  Negative = heat released into the stream.
    const scalar rx_kW = thermo.reactionEnthalpy(T_out, nOut)
                       - thermo.reactionEnthalpy(T_in, nIn)
                       - F_tit * thermo.reactionEnthalpy(T_tit, x_tit);

    // ---- what the run prints (design 4.3) -------------------------------------
    if (verbosity >= 1)
    {
        std::ostringstream o;
        o << "[reagentDoser " << unitName << "]  target pH " << fmt(pHtarget, 10);
        if (!conf.pHScale.empty())
            o << "   (scale: " << conf.pHScale << "; the target is READ on"
                 " this scale, a meter reading is NBS)";
        o << "\n    inlet '" << inName << "'   pH " << fmt(pH_in, 8)
          << "  (solved, at " << fmt(T_in, 7) << " K)\n"
             "    titrant            ";
        for (std::size_t i = 0; i < n; ++i)
            if (x_tit[i] > 0.0)
                o << thermo.comp(i).name() << " " << fmt(x_tit[i]) << "  ";
        o << "(mole fractions), " << fmt(T_tit, 7) << " K, delivered at the"
             " process pressure\n";
        if (res.alreadyAtTarget)
            o << "    the inlet is ALREADY at the target pH: dose 0 (nothing"
                 " is added; '" << outs[1] << "' is published with zero"
                 " flow)\n";
        else
            o << "    at the target pH the inlet lacks "
              << fmt(std::abs(res.Q0) * 3.6e6) << " eq/h of "
              << (res.Q0 < 0.0 ? "positive" : "negative") << " charge\n"
                 "    the titrant supplies " << fmt(eqPerMol)
              << " eq per mol at this pH\n";
        o << "    dose               " << fmt(doseKg_h, 8) << " kg/h solution = "
          << fmt(F_tit * xReagent * 3600.0, 8) << " kmol/h titrant = "
          << fmt(doseEq_h, 8) << " eq/h\n"
             "                       = " << fmt(dosePerKg, 8)
          << " kg per kg inlet  (bound " << fmt(maxDose) << ")\n"
             "    confirmed          outlet '" << outs[0] << "' pH "
          << fmt(pH_out, 10) << ", residual " << fmt(pH_residual, 3) << "\n"
             "    T_out              " << fmt(T_out, 9)
          << " K  (heat of the aqueous reactions " << fmt(rx_kW, 6)
          << " kW, in the stream enthalpy)\n"
             "    work               " << passes << " pass(es) of the law ("
          << speciations << " given-pH speciations), law temperature within "
          << fmt(std::abs(T_out - T_law), 2) << " K of T_out\n";
        if (cfg && !cfg->admittedSolids.empty())
            o << "    NOTE               the package admits solids: the dose"
                 " through a precipitating material is the FIRST dose at"
                 " which the charge closes, and is not yet verified with"
                 " solids\n";
        if (produced_[0].speciation)
        {
            o << "    speciation of '" << outs[0] << "' [mol/h]:";
            for (const auto& [sp, f] : produced_[0].speciation->flows)
                o << "  " << sp << " " << fmt(f * 3.6e6, 5);
            o << "\n";
        }
        for (const auto& nt : notes) o << "    note: " << nt << "\n";
        std::cout << o.str();
    }

    if (!settled)
    {
        std::cout << who << ": the law's temperature and the (P, H) state of"
            " its answer did not agree within " << lawTemperatureTolerance
            << " K after " << maxLawPasses << " passes (last difference "
            << std::abs(T_out - T_law) << " K).\n";
        return 1;
    }
    return 0;
}

UnitAcceptance ReagentDoser::acceptance() const
{
    UnitAcceptance a;
    a.declared = true;
    a.models.sentence =
        "every component of the one liquid, aqueous inlet; the titrant's "
        "components must each carry a bridge to the aqueous masters, and the "
        "outlet is the package's (P, H) state of the dosed material";
    return a;
}

} // namespace Choupo
