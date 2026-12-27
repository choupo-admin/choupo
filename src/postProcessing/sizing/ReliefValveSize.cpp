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
\*---------------------------------------------------------------------------*/

#include "ReliefValveSize.H"

#include "DesignDefaults.H"
#include "ReliefArithmetic.H"
#include "ReliefScenarios.H"
#include "ReliefTable.H"
#include "core/RegistryRefusal.H"
#include "thermo/ThermoPackage.H"

#include <algorithm>
#include <iostream>
#include <map>
#include <memory>
#include <set>
#include <stdexcept>
#include <string>
#include <vector>

namespace Choupo {

using reliefScenario::fmt;

namespace {

//  The scenario words this sizer evaluates, and the ones it NAMES and refuses
//  because a credible design would need what no case declares or no source
//  this project has read.  A word outside both is refused as unknown.
const std::vector<std::string> implemented = { "blockedOutlet", "fire",
                                               "coolingFailure", "tubeRupture",
                                               "thermalExpansion",
                                               "controlValveFailure" };

std::string notImplementedReason(const std::string& w)
{
    if (w == "gasBlowby")
        return "it is a level valve that opens until the vessel upstream has no"
               " liquid left and its gas follows; `controlValveFailure` computes"
               " the fluid the valve passes in the run, not the one behind it";
    if (w == "refluxFailure")
        return "with the reflux lost and the condenser still running, the load"
               " needs the column re-solved without it; `coolingFailure` is the"
               " larger load of the same condenser, and is computed";
    if (w == "runawayReaction")
        return "a runaway vents two-phase; the omega method and the DIERS"
               " methods are named in the EduTool and not built";
    return {};
}

} // anonymous namespace

std::vector<EquipmentSizing> ReliefValveSize::size(const std::string& unitName,
    const SimulationResult& result,
    const Material&         material,
    const DictPtr&          designRules) const
{
    const std::string who = "ReliefValve: unit '" + unitName + "'";

    //  ---- EVERY HARD REQUIREMENT FIRST (the VesselSize rule) --------------
    if (!result.thermoForPost)
        throw std::runtime_error(who + ": this run carries no thermophysical"
            " package for its post-processing passes (only choupoSolve attaches"
            " one), and a relief fluid's Z, k and boiling point come from it.");
    const std::shared_ptr<const ThermoPackage> pkg = result.thermoForPost();
    if (!pkg)
        throw std::runtime_error(who + ": the case's package could not be"
            " built for post-processing.");
    const ThermoPackage& tp = *pkg;

    //  ---- THE PROTECTED ITEM: already sized, by its own entry ------------
    std::vector<const EquipmentSizing*> candidates;
    for (const auto& [id, sz] : result.sizings)
        if (sz.unitName == unitName && !sz.relief.present())
            candidates.push_back(&sz);
    if (candidates.empty())
        throw std::runtime_error(who + ": no item of this unit has been sized"
            " before this entry, so there is nothing whose design pressure the"
            " valve can be set at.  Declare this `reliefValve` entry AFTER the"
            " unit's own sizing entry in `sizing { units ( ... ); }` -- the set"
            " pressure is READ from that item, never typed here.");
    const EquipmentSizing* item = nullptr;
    if (designRules->found("protects"))
    {
        const std::string tag = designRules->lookupWord("protects");
        std::vector<std::string> tags;
        for (const auto* c : candidates)
        {
            tags.push_back(c->equipmentTag.empty() ? std::string("(untagged)")
                                                   : c->equipmentTag);
            if (c->equipmentTag == tag) item = c;
        }
        if (!item)
            throw std::runtime_error(who + ": " + registryRefusal::message(
                "protected item", tag, tags, "Sized items of this unit"));
    }
    else if (candidates.size() == 1)
        item = candidates.front();
    else
    {
        std::string tags;
        for (const auto* c : candidates)
            tags += " " + (c->equipmentTag.empty() ? std::string("(untagged)")
                                                    : c->equipmentTag);
        throw std::runtime_error(who + ": this unit realises "
            + std::to_string(candidates.size()) + " sized items (" + tags
            + " ) -- name the one the valve protects with `protects <tag>;`.");
    }
    //  WHICH SIDE OF AN EXCHANGER.  An item with two design pressures needs
    //  the word, because each side has its own valve; no other item takes it.
    const bool twoSides = item->values.count("pressureDesignTube") > 0;
    std::string side;
    if (designRules->found("side"))
    {
        side = designRules->lookupWord("side");
        if (side != "tube" && side != "shell")
            throw std::runtime_error(who + ": " + registryRefusal::message(
                "side", side, { "tube", "shell" }, "Accepted"));
        if (!twoSides)
            throw std::runtime_error(who + ": `side " + side + ";` on '"
                + item->itemId() + "', which has one design pressure.  Declare"
                  " `pressureDesignTube` and `pressureDesignShell` on its own"
                  " sizing entry, or drop the word.");
    }
    else if (twoSides)
        throw std::runtime_error(who + ": '" + item->itemId() + "' has two"
            " design pressures, `pressureDesignTube` and `pressureDesignShell`:"
            " say which side the valve is on with `side tube;` or `side"
            " shell;`.  Each side has its own valve.");
    const std::string pdKey = side.empty() ? "pressureDesign"
        : side == "tube" ? "pressureDesignTube" : "pressureDesignShell";
    auto pd = item->values.find(pdKey);
    if (pd == item->values.end())
        throw std::runtime_error(who + ": the protected item '" + item->itemId()
            + "' publishes no `pressureDesign`, so there is no design pressure"
              " to set the valve at.  Only a pressure-holding item sized as such"
              " (a vessel, a catalyst-bed shell, a compressor casing) can be"
              " protected.");
    if (item->unitOf(pdKey) != "bar")
        throw std::runtime_error(who + ": the protected item's `pressureDesign`"
            " declares unit '" + item->unitOf(pdKey) + "', not bar --"
            " this sizer reads it as bar GAUGE, as `VesselMechanics` does.");
    const scalar Pset_g = pd->second * 1.0e5;                 // Pa gauge
    if (!(Pset_g > 0.0))
        throw std::runtime_error(who + ": the protected item's design pressure"
            " is not positive (" + fmt(pd->second) + " bar g).");

    if (!designRules->found("scenarios"))
        throw std::runtime_error(who + ": no `scenarios ( ... );` declared.  The"
            " credible causes of overpressure are the designer's judgement and"
            " no converged state can decide them: declare at least one, e.g."
            " `scenarios ( { scenario blockedOutlet; } );`.");
    const std::vector<DictPtr> scen = designRules->lookupDictList("scenarios");
    if (scen.empty())
        throw std::runtime_error(who + ": `scenarios` is empty.");

    const FlatUnit* fu0 = nullptr;
    for (const auto& u : result.topology) if (u.name == unitName) fu0 = &u;
    //  A SECTOR'S OWN ITEM (C69: one converter shell around a sector's beds
    //  and exchangers) is protected at the SECTOR's outlets: the streams its
    //  units produce and none of its units consumes, read from the topology.
    FlatUnit sectorAsUnit;
    if (!fu0)
    {
        std::set<std::string> consumed;
        std::vector<std::string> produced;
        for (const auto& u : result.topology)
            if (u.sector == unitName || u.sector.rfind(unitName + ".", 0) == 0)
            {
                for (const auto& s : u.ins)  consumed.insert(s);
                for (const auto& s : u.outs) produced.push_back(s);
            }
        for (const auto& s : produced)
            if (!consumed.count(s)) sectorAsUnit.outs.push_back(s);
        for (const auto& s : consumed)
            if (std::find(produced.begin(), produced.end(), s) == produced.end())
                sectorAsUnit.ins.push_back(s);
        if (produced.empty())
            throw std::runtime_error(who + ": neither a unit nor a sector of the"
                " solved topology, so its outlets are unknown.");
        sectorAsUnit.name = unitName;
        fu0 = &sectorAsUnit;
    }
    const FlatUnit* fu = fu0;

    //  ONE SIDE OF AN EXCHANGER is protected as a unit of its own: the stream
    //  that enters it and the one that leaves it.
    FlatUnit sideUnit;
    std::string otherInlet;
    if (!side.empty())
    {
        std::size_t iTube = 2;
        const auto k = result.kpis.find(unitName);
        if (k != result.kpis.end() && k->second.count("tubeSideInput"))
            iTube = k->second.at("tubeSideInput") < 1.5 ? 0 : 1;
        else
            for (std::size_t i = 0; i < fu->ins.size(); ++i)
                if (fu->ins[i] == item->exchanger.tube.inlet) iTube = i;
        if (iTube > 1 || fu->ins.size() != 2 || fu->outs.size() != 2)
            throw std::runtime_error(who + ": `side " + side + ";` needs a unit"
                " with two inlets and two outlets that says which of them runs"
                " in the tubes.  A `heatExchanger` rated with `model geometry;`"
                " and `tubeStream`, or designed with `design {}`, does.");
        const std::size_t i = side == "tube" ? iTube : 1 - iTube;
        sideUnit.name = fu->name;  sideUnit.type = fu->type;
        sideUnit.sector = fu->sector;
        sideUnit.ins  = { fu->ins[i] };
        sideUnit.outs = { fu->outs[i] };
        otherInlet = fu->ins[1 - i];
        fu = &sideUnit;
    }

    //  ---- THE VALVE MUST STAY SHUT WHILE THE UNIT RUNS -------------------
    //  Set below the pressure at which the unit delivers a product, the valve
    //  is open in normal operation and every area below is the size of a
    //  device that never closes.  The OUTLETS are read, never the inlets: a
    //  let-down drum takes its feed far above its own design pressure and
    //  drops it at its inlet, which is its job and not a fault.
    for (const auto& o : fu->outs)
    {
        const auto it = result.streams.find(o);
        if (it == result.streams.end()) continue;
        const scalar Pg = it->second.P - reliefMath::pAtmPa;
        if (Pg > Pset_g * (1.0 + 1.0e-9))
            throw std::runtime_error(who + ": the valve would be OPEN IN NORMAL"
                " OPERATION: outlet '" + o + "' leaves at " + fmt(Pg * 1e-5)
                + " bar g (" + fmt(it->second.P * 1e-5) + " bar abs), above the"
                  " set pressure " + fmt(Pset_g * 1e-5) + " bar g, which is the"
                  " design pressure of '" + item->itemId() + "'.  An item must"
                  " be designed above the pressure it runs at: raise"
                  " `" + pdKey + "` on its own sizing entry (it is a GAUGE"
                  " pressure).");
    }

    EquipmentSizing d;
    d.unitName      = unitName;
    //  ONE VALVE PER PROTECTED ITEM.  The bare `psv` is the valve of a unit
    //  with one item to protect; an entry that NAMES its item gets the item's
    //  tag, so a column can carry one on its shell and one on its drum.
    d.equipmentTag  = designRules->found("protects")
        ? "psv_" + item->equipmentTag : std::string("psv");
    if (!side.empty()) d.equipmentTag += "_" + side;
    d.equipmentType = "reliefValve";
    d.material      = material.name;
    d.relief.protects = item->itemId();
    d.relief.Pset_g   = Pset_g;
    d.relief.side     = side;
    d.notCostedBecause = "a pressure-relief valve: this engine carries no cost"
        " correlation for a relief device and none is invented, so the capital"
        " total does not include it";
    if (result.sizings.count(d.itemId()))
        throw std::runtime_error(who + ": item '" + d.itemId() + "' is already"
            " sized -- one relief valve per protected item: put every cause in"
            " the `scenarios` of its one entry.");

    //  ---- the coefficients, read only where a scenario needs them --------
    const scalar Pback_g = designDefault::valueOr(designRules,
        designDefault::reliefBackPressure, "reliefValve", unitName, d);   // Pa g
    const scalar P2 = Pback_g + reliefMath::pAtmPa;                       // Pa abs
    const scalar Kc = designDefault::valueOr(designRules,
        designDefault::reliefKc, "reliefValve", unitName, d);

    d.set("P_set_gauge",  Pset_g * 1.0e-5,  "bar");
    d.set("P_back_gauge", Pback_g * 1.0e-5, "bar");

    reliefScenario::Context c{ result, tp, designRules, *item, *fu, unitName,
                               who, Pset_g, P2, Kc, d, {}, side, otherInlet,
                               side.empty() ? 0.0 : 1.0e5 * item->values.at(
                                   side == "tube" ? "pressureDesignShell"
                                                  : "pressureDesignTube") };
    scalar Agov = 0.0;
    d.relief.governing = "none";        // until a declared cause needs an area
    std::string apart;           // the rows this sizer could not size
    std::string bounds;          // the rows whose area is a lower bound

    for (const auto& sd : scen)
    {
        if (!sd->found("scenario"))
            throw std::runtime_error(who + ": a `scenarios` entry has no"
                " `scenario <word>;`.");
        const std::string w = sd->lookupWord("scenario");
        if (std::find(implemented.begin(), implemented.end(), w)
            == implemented.end())
        {
            std::string msg = registryRefusal::message("relief scenario", w,
                                                       implemented, "Accepted");
            const std::string why = notImplementedReason(w);
            if (!why.empty())
                msg += "\n  '" + w + "' is a credible scenario this sizer NAMES"
                       " and does not compute: " + why + ".";
            throw std::runtime_error(who + ": " + msg);
        }

        //  A key no cause reads is a decision silently lost: refused.
        static const std::map<std::string, std::vector<std::string>> keysOf = {
            { "blockedOutlet",    { "scenario", "outlet" } },
            { "fire",             { "scenario", "environmentFactor", "drainage" } },
            { "coolingFailure",   { "scenario" } },
            { "tubeRupture",      { "scenario", "highPressureStream",
                                    "dischargeCoefficient" } },
            { "thermalExpansion", { "scenario", "blockedStream" } },
            { "controlValveFailure", { "scenario", "valve", "Cv", "xT", "FL" } } };
        const auto& allowed = keysOf.at(w);
        for (const auto& key : sd->keys())
            if (std::find(allowed.begin(), allowed.end(), key) == allowed.end())
                throw std::runtime_error(who + ": scenario " + w + ": "
                    + registryRefusal::message("key", key, allowed,
                                               "Keys of this scenario"));

        ReliefScenario rs;
        rs.scenario = w;
        if (w == "blockedOutlet")       reliefScenario::blockedOutlet(c, sd, rs);
        else if (w == "fire")           reliefScenario::fire(c, sd, rs);
        else if (w == "coolingFailure") reliefScenario::coolingFailure(c, sd, rs);
        else if (w == "tubeRupture")    reliefScenario::tubeRupture(c, sd, rs);
        else if (w == "thermalExpansion") reliefScenario::thermalExpansion(c, sd, rs);
        else                            reliefScenario::controlValveFailure(c, sd, rs);

        if (rs.bound == "lower") bounds += (bounds.empty() ? "" : ", ") + rs.prefix;
        if (rs.status == "notSized") apart += (apart.empty() ? "" : ", ") + rs.prefix;
        if (rs.A_mm2 > Agov) { Agov = rs.A_mm2; d.relief.governing = rs.prefix; }
        d.relief.scenarios.push_back(rs);
    }

    for (auto& rs : d.relief.scenarios)
        if (rs.status.empty())          // else a cause that needs no area here
            rs.status = rs.prefix == d.relief.governing ? "GOVERNS" : "sized";
    //  THE GOVERNING CAUSE IS THE LARGEST AREA COMPUTED, and a lower bound is
    //  not a size: said on the sheet and in the basis, never left bare.
    if (!bounds.empty())
    {
        d.relief.caveat = std::string(reliefScenario::flashingWords) + " ("
            + bounds + "): the liquid leaves the valve as two phases and needs"
              " more area than printed, so the governing cause is the largest"
              " of the areas COMPUTED";
    }
    if (!apart.empty())
        d.relief.caveat += std::string(d.relief.caveat.empty() ? "" : "; ")
            + apart + " was not sized, so the governing cause is the largest"
              " among the sized only";
    reliefTable::complete(c, d.relief);
    reliefTable::print(d, unitName);

    d.set("A_relief", Agov, "mm2");
    d.basis = "ONE relief valve set at the protected item's design pressure"
              " (read from " + item->itemId() + ", gauge"
              + (side.empty() ? std::string() : ", its " + side + " side")
              + "), its MAWP ASSUMED equal to it; each"
              " declared scenario sized by API 520 Part I at its relieving pressure"
              " (set + 10 % or 3 psi; fire + 21 %), the governing one the"
              " largest area (" + d.relief.governing + ")"
              + (bounds.empty() ? std::string()
                 : "; A LOWER BOUND where the liquid flashes in the valve ("
                   + bounds + ")")
              + "; the lettered"
              " orifice is NOT selected -- the letter areas are in API 526, a"
              " no-grant source, not reproduced here; Z the package's EoS vapour root and k = Cp_ig/(Cp_ig - R) at"
              " each relieving state; NOT COSTED";
    return { d };
}

} // namespace Choupo
