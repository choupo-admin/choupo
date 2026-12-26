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

#include "SizingPass.H"
#include "core/Advisory.H"
#include "materials/MaterialRegistry.H"
#include "sizing/EquipmentSize.H"
#include "sizing/ColumnSize.H"
#include "sizing/EquipmentTag.H"
#include "sizing/MaterialLimits.H"
#include "sizing/Inventory.H"
#include "sizing/StorageTankSize.H"
#include "sizing/GasStoreSize.H"

#include <algorithm>
#include <cmath>
#include <filesystem>
#include <fstream>
#include <set>
#include <iomanip>
#include <iostream>
#include <map>
//  `std::runtime_error` reached here through another header until this pass
//  threw one of its own.  g++ lends it and emscripten's libc++ is not obliged
//  to -- the 2026-08-27 failure mode that killed `make wasm` while the native
//  build and the whole suite stayed green.  Caught by `check_std_includes`.
#include <stdexcept>
#include <string>
#include <vector>

namespace Choupo {

namespace {

//  THE INVENTORY TABLE (2026-10-07, DEV.md 4c C44 slice 3): what each sized
//  item HOLDS, per phase and per component, and the plant's total -- printed,
//  and written to `reports/inventory/inventory.csv`.  Printed ONLY when some
//  item declared an inventory or one was refused, so a case that declares
//  none prints and writes exactly what it did before.
//
//  AN ITEM WITH NO DECLARED INVENTORY IS LISTED BY NAME, never counted as
//  zero kilograms: a compressor or an exchanger holds gas the run did not
//  size a volume for, and "not declared" is the true statement about it.
void reportInventory(const SimulationResult& result,
                     const std::vector<std::string>& refused)
{
    bool any = !refused.empty();
    for (const auto& [id, sz] : result.sizings)
        if (sz.inventory.present()) { any = true; break; }
    if (!any) return;

    std::set<std::string> comps;
    for (const auto& [id, sz] : result.sizings)
        for (const auto& [c, kg] : sz.inventory.massOf()) comps.insert(c);

    std::cout << "\n=====================  Inventory held in equipment  "
                 "=================\n";
    std::cout << "  m = V x fraction x rho x w, each phase at the state of the"
                 " stream named for it\n";
    //  A GAS STORE (C89) holds its stream's gas at the STORE's own state, not
    //  the stream's: said, and only where one is present.
    for (const auto& [id, sz] : result.sizings)
        if (sz.inventory.present() && sz.values.count("P_max"))
        {
            std::cout << "  (a gas store's vessels: their stream's gas at the"
                         " store's maxPressure and temperature)\n";
            break;
        }
    std::cout << "  " << std::left << std::setw(22) << "item"
              << std::setw(8)  << "phase"
              << std::setw(22) << "stream"
              << std::right << std::setw(10) << "fraction"
              << std::setw(13) << "V (m3)"
              << std::setw(12) << "rho (kg/m3)"
              << std::setw(16) << "mass (kg)" << "\n  "
              << std::string(101, '-') << "\n";
    std::map<std::string, scalar> plant;
    scalar plantTotal = 0.0;
    std::vector<std::string> notDeclared;
    for (const auto& [id, sz] : result.sizings)
    {
        //  A relief valve holds nothing worth listing (2026-10-11, C62): it
        //  is left out of the "not declared" list rather than padding it.
        if (!sz.inventory.present())
        {
            if (!sz.relief.present()) notDeclared.push_back(id);
            continue;
        }
        for (const auto& h : sz.inventory.phases)
            std::cout << "  " << std::left << std::setw(22) << id
                      << std::setw(8)  << h.phase
                      << std::setw(22) << h.stream << std::right
                      << std::setw(10) << std::fixed << std::setprecision(3)
                      << h.fraction
                      << std::setw(13) << std::setprecision(3) << h.volume
                      << std::setw(12) << std::setprecision(2) << h.rho
                      << std::setw(16) << std::setprecision(1) << h.mass << "\n";
        for (const auto& [c, kg] : sz.inventory.massOf()) plant[c] += kg;
        plantTotal += sz.inventory.total();
    }
    std::cout << "  " << std::string(101, '-') << "\n  plant total held:";
    for (const auto& c : comps)
        std::cout << "  " << c << " " << std::fixed << std::setprecision(1)
                  << plant[c] << " kg";
    std::cout << "  (total " << std::setprecision(1) << plantTotal << " kg)\n";
    if (!notDeclared.empty())
    {
        std::cout << "  NOT DECLARED (no inventory computed -- not zero):";
        for (const auto& n : notDeclared) std::cout << " " << n;
        std::cout << "\n";
    }
    for (const auto& r : refused)
    {
        std::cout << "  REFUSED: " << r << "\n";
        AdvisoryLog::instance().add("inventory", "warning", "inventory", r);
    }
    std::cout << "=====================================================================\n\n";

    //  The CSV: one row per held phase, its mass split per component.
    namespace fs = std::filesystem;
    const fs::path dir = fs::path("reports") / "inventory";
    std::error_code ec;
    fs::create_directories(dir, ec);
    std::ofstream f(dir / "inventory.csv");
    if (!f.is_open())
    {
        std::cerr << "  [inventory] cannot write "
                  << (dir / "inventory.csv").string() << "\n";
        return;
    }
    f << "item,unit,equipment,volumeFrom,phase,stream,fraction,volume_m3,T_K,"
         "P_Pa,rho_kg_m3,mass_kg";
    for (const auto& c : comps) f << "," << c << "_kg";
    f << "\n";
    f << std::setprecision(10);
    for (const auto& [id, sz] : result.sizings)
        for (const auto& h : sz.inventory.phases)
        {
            f << id << "," << sz.unitName << "," << sz.equipmentType << ","
              << sz.inventory.volumeFrom << "," << h.phase << "," << h.stream
              << "," << h.fraction << "," << h.volume << "," << h.T << ","
              << h.P << "," << h.rho << "," << h.mass;
            for (const auto& c : comps)
            {
                auto it = h.massOf.find(c);
                f << "," << (it == h.massOf.end() ? 0.0 : it->second);
            }
            f << "\n";
        }
    f << "TOTAL,,,,,,,,,,," << plantTotal;
    for (const auto& c : comps) f << "," << plant[c];
    f << "\n";
    std::cout << "  [inventory] table -> " << (dir / "inventory.csv").string()
              << "\n";
}

} // anonymous namespace

SizingPass::SizingPass(const DictPtr& dict)
:   sizingDict_(dict)
{}

int SizingPass::run(SimulationResult& result)
{
    //  Recorded BEFORE anything can fail: the fact being carried is "a sizing
    //  pass ran", not "a sizing pass succeeded".  CostingPass needs the first
    //  to tell an empty `sizings` that means "no pass" from one that means
    //  "every unit failed, and the reasons are printed above".
    result.sizingAttempted = true;


    //  WHICH SECTOR OWNS EACH UNIT.  Read from the flattened TOPOLOGY, which
    //  is where the hierarchy is known, and never recovered by splitting
    //  `unitName` on its last dot -- that would be name identity, and a unit
    //  whose name carries a dot for any other reason would be misfiled by it.
    //  A flat case leaves every entry empty and the reports below fall back
    //  to exactly the table they printed before this field existed.
    std::map<std::string, std::string> sectorOf;
    for (const auto& fu : result.topology)
        if (!fu.sector.empty()) sectorOf[fu.name] = fu.sector;
    //  AN ITEM A SECTOR REALISES (C69: a converter's one pressure shell, and
    //  the relief valve that protects it) names the SECTOR as its unit; it is
    //  filed under that sector, as the stamped sectors are -- the name is
    //  matched against the topology's own sector list, never split.
    {
        std::map<std::string, std::string> own;
        for (const auto& [u, s] : sectorOf) own[s] = s;
        for (const auto& [s, same] : own)
            if (!sectorOf.count(s)) sectorOf[s] = same;
    }

    //  THE TRAINS (DEV.md 4c C199): the plant is simulated at plant flow and
    //  sized per train when its sizing entries say `perTrain yes;`.  ONE
    //  declaration, with its source and reason; no count is a default.
    result.trains = {};
    if (sizingDict_->found("trains"))
    {
        const DictPtr td = sizingDict_->subDict("trains");
        for (const char* k : { "count", "source", "reason" })
            if (!td->found(k))
                throw std::runtime_error(std::string("sizing { trains { ... } }: `")
                    + k + "` is not declared.  A plant of N identical trains"
                    " says N, where N comes from (`source`) and why the trains"
                    " are identical (`reason`).");
        const scalar c = td->lookupScalar("count");
        if (!(c >= 1.0) || std::abs(c - std::round(c)) > 1e-9)
            throw std::runtime_error("sizing { trains { count } } must be a"
                " whole number >= 1; got " + std::to_string(c));
        result.trains.count  = static_cast<int>(std::lround(c));
        result.trains.source = td->lookupWord("source");
        result.trains.reason = td->lookupWord("reason");
    }

    //  TWO LISTS: `units ( ... )`, the items a flowsheet unit realises, and
    //  `storage ( ... )`, the tanks attached to a boundary stream (2026-10-07,
    //  DEV.md 4c C44 slice 2).  A case may declare either or both.
    const std::vector<DictPtr> units = sizingDict_->found("units")
        ? sizingDict_->lookupDictList("units") : std::vector<DictPtr>{};
    const std::vector<DictPtr> stores = sizingDict_->found("storage")
        ? sizingDict_->lookupDictList("storage") : std::vector<DictPtr>{};
    //  A THIRD: `gasStorage ( ... )`, a gas buffer in pressure vessels
    //  attached to a stream (DEV.md 4c C89; `GasStoreSize.H` says why it is
    //  its own list rather than a word inside `storage`).
    const std::vector<DictPtr> gasStores = sizingDict_->found("gasStorage")
        ? sizingDict_->lookupDictList("gasStorage") : std::vector<DictPtr>{};
    //  A FOURTH: `liquefiedGasStorage ( ... )`, a pressurised liquid store
    //  in pressure vessels (DEV.md 4c C92) -- a liquid that must be held
    //  above its bubble pressure, which no atmospheric tank holds.
    const std::vector<DictPtr> liqStores = sizingDict_->found("liquefiedGasStorage")
        ? sizingDict_->lookupDictList("liquefiedGasStorage") : std::vector<DictPtr>{};
    if (units.empty() && stores.empty() && gasStores.empty() && liqStores.empty())
    {
        std::cerr << "SizingPass: 'units (...)' is empty — nothing to size.\n";
        return 0;
    }

    //  THE NAME COLUMN FITS THE NAMES.  A flattened plant's units are
    //  `SECTOR.unit`, and at a fixed 14 the two longest in the corpus printed
    //  as `CONCENTRATION.Crystcrystalliser` -- the name running straight into
    //  the equipment type with no space, on exactly the cases whose hierarchy
    //  this table exists to show.  `std::setw` is a MINIMUM, so it never
    //  truncates; it just stops separating.
    //
    //  Floored at the 14 it has always been, so every case whose names fit
    //  today prints character-for-character what it printed before (measured:
    //  the longest name in every flat corpus case is 11).  A table that
    //  reflows for short names would be a format change claiming to be a fix.
    std::size_t wName = 14;
    for (const auto& u : units)
        wName = std::max(wName, u->lookupWordOrDefault("unitName", "").size() + 2);
    for (const auto& st : stores)
        wName = std::max(wName, (st->found("unit") ? st->lookupWord("unit")
                                 : st->lookupWordOrDefault("name", "")).size() + 2);
    for (const auto* list : { &gasStores, &liqStores })
        for (const auto& st : *list)
            wName = std::max(wName, (st->found("unit") ? st->lookupWord("unit")
                                     : st->lookupWordOrDefault("name", "")).size() + 2);

    std::cout << "\n========================  Equipment Sizing  ==========================\n";
    std::cout << "  " << std::left
              << std::setw(int(wName)) << "unit"
              << std::setw(16) << "equipment"
              << std::setw(12) << "material"
              << std::setw(20) << "size"
              << std::setw(12) << "value"
              << std::setw(10) << "wall (mm)"
              << std::setw(12) << "weight (kg)"
              << "\n  " << std::string(96 + wName - 14, '-') << "\n";

    int failures = 0;

    //  THE ORDER THE TABLE IS PRINTED IN.  A plant is BUILT as sectors of
    //  units, and until now the design table printed a flat list of dotted
    //  names in whatever order the postDict happened to declare them -- so
    //  the one structural fact a reader needs to allocate capital was on the
    //  screen only as a prefix they had to parse by eye.
    //
    //  Grouping is applied ONLY when a hierarchy exists.  A flat case has no
    //  sectors, `sectorOf` is empty, this reorders nothing and prints no
    //  banner, and its table is character-for-character the one it printed
    //  before this existed.  Inventing a "root" section for it would make
    //  every flat case's output differ for a hierarchy it does not have.
    std::vector<DictPtr> ordered(units.begin(), units.end());
    const bool byS = !sectorOf.empty();
    if (byS)
        std::stable_sort(ordered.begin(), ordered.end(),
            [&](const DictPtr& a, const DictPtr& b)
            {
                auto sec = [&](const DictPtr& d) {
                    auto it = sectorOf.find(d->lookupWordOrDefault("unitName", ""));
                    return it == sectorOf.end() ? std::string() : it->second;
                };
                return sec(a) < sec(b);
            });

    //  ONE ITEM'S ROW, its basis and what it records -- the same lines for
    //  an item a UNIT realises and for a STORAGE item attached to a
    //  stream, so the two cannot be printed two ways.
    auto emitItem = [&](const std::string& uname, const std::string& utype,
                        const std::string& matName, EquipmentSizing dims)
    {
        //  Pick a canonical "size" to display, AND NAME ITS UNIT FROM
        //  THE RECORD.  This block used to assert `V_R [m³]` and
        //  `A [m²]` in string literals here, four call-frames from the
        //  sizer that knows them -- a hand-written table for a fact the
        //  engine already had, and the only place any sizing key's unit
        //  was ever stated to a reader.  A sizer inventing a key this
        //  table did not know printed it with no unit at all.
        auto sized = [&](const char* key) -> std::string
        {
            const std::string u = dims.unitOf(key);
            //  A key with no declared unit is NAMED, not silently
            //  printed bare: the sheet writer refuses it and the reader
            //  should see the same gap on the screen.
            return u.empty() ? std::string(key) + " [unit not declared]"
                 : u == "-"  ? std::string(key)
                             : std::string(key) + " [" + u + "]";
        };
        std::string sizeKey;
        scalar      sizeVal = 0.0;
        bool        haveSize = true;
        if      (dims.values.count("V_R")) { sizeKey = sized("V_R"); sizeVal = dims.values.at("V_R"); }
        else if (dims.values.count("A"))   { sizeKey = sized("A");   sizeVal = dims.values.at("A");   }
        //  A CATALYST CHARGE'S SIZE IS ITS MASS (2026-09-26): the
        //  one item in the corpus whose Turton size driver is
        //  neither a volume nor an area.
        else if (dims.values.count("m_catalyst_kg"))
        { sizeKey = sized("m_catalyst_kg"); sizeVal = dims.values.at("m_catalyst_kg"); }
        //  A RELIEF VALVE'S SIZE IS ITS REQUIRED EFFECTIVE AREA (2026-10-11,
        //  DEV.md 4c C62), in mm2 as API 520 states it.
        else if (dims.values.count("A_relief"))
        { sizeKey = sized("A_relief"); sizeVal = dims.values.at("A_relief"); }
        //  A RATED MACHINE'S SIZE IS HOW FULL IT RUNS (2026-11-02, DEV.md 4c
        //  C195): the load over the vendor rating the case declared.
        else if (dims.values.count("utilisation"))
        { sizeKey = sized("utilisation"); sizeVal = dims.values.at("utilisation"); }
        //  NO CANONICAL SIZE IS SAID, NOT PRINTED AS ZERO.  This column
        //  used to fall through to an empty key and `0.0000`, and a zero
        //  volume is a CLAIM -- the same reason a port with no state is
        //  written without numbers rather than with them.
        else                               { sizeKey = "(no V_R or A)"; haveSize = false; }

        //  The wall column is printed in MILLIMETRES and the record
        //  declares metres, so the conversion is stated against the
        //  DECLARED unit rather than assumed.  A sizer that one day
        //  reports `t_wall` already in mm would otherwise be multiplied
        //  by a thousand again, silently.
        scalar t_mm = 0.0;
        if (dims.values.count("t_wall"))
        {
            const std::string tu = dims.unitOf("t_wall");
            if      (tu == "m")  t_mm = dims.values.at("t_wall") * 1000.0;
            else if (tu == "mm") t_mm = dims.values.at("t_wall");
            else
                AdvisoryLog::instance().add("design", "warning",
                    "sizing '" + uname + "'",
                    "wall thickness declares unit '"
                    + (tu.empty() ? std::string("(none)") : tu)
                    + "', which this table cannot convert to mm -- the"
                      " `wall (mm)` column is left at 0 rather than"
                      " printing a number in an unknown unit");
        }
        const scalar w    = dims.values.count("weight") ? dims.values.at("weight") : 0.0;

        std::cout << "  " << std::left
                  << std::setw(int(wName)) << uname
                  //  THE ITEM, where the unit realises more than one --
                  //  a column's five rows are otherwise five identical
                  //  `distillationColumn` cells under one name.  A
                  //  one-item unit prints the declared type, as always.
                  << std::setw(16) << (dims.equipmentTag.empty()
                                          ? utype : dims.equipmentTag)
                  //  THE ITEM'S material, not the postDict word: a
                  //  catalyst charge is built of no construction
                  //  material and its sizer leaves the field empty,
                  //  while the entry's `material` names the SHELL's.
                  << std::setw(12) << (dims.material.empty() ? std::string("-")
                                                             : matName)
                  //  20, not 10: `m_catalyst_kg [kg]` is the widest
                  //  size word and ran into its value (measured).
                  << std::setw(20) << sizeKey
                  << std::setw(12) << std::fixed << std::setprecision(4);
        if (haveSize) std::cout << sizeVal; else std::cout << " ";
        std::cout << std::setw(10) << std::fixed << std::setprecision(2) << t_mm
                  << std::setw(12) << std::fixed << std::setprecision(1) << w
                  << "\n";

        //  WHICH PHYSICAL ITEM THIS ROW IS, and what it is sized and
        //  costed AS.  A unit that realises one item leaves the tag empty
        //  and prints nothing here, so its table is unchanged; a column
        //  prints five rows under one name, two of them `vessel` and two
        //  of them `shellTubeHX`, and without this line a reader could
        //  not tell the condenser from the reboiler.
        if (!dims.equipmentTag.empty())
            std::cout << "        item: " << dims.equipmentTag
                      << (dims.notCostedBecause.empty()
                              ? "   (sized and costed as "
                              : "   (sized as ")
                      << dims.equipmentType
                      << (dims.notCostedBecause.empty() ? "" : ", NOT costed")
                      << "; sheet -> design/.../" << uname << "/"
                      << dims.equipmentTag << ")\n";

        //  THE RULE THAT PRODUCED THE SIZE.  A volume whose rule is
        //  invisible can be reported and not defended: `V_R 7.6882` is
        //  the same table entry whether it came from a residence time, a
        //  space velocity, or the author typing it in, and those are
        //  three different design arguments.  `VesselSize` computed this
        //  string all along and discarded it.
        if (!dims.basis.empty())
        {
            std::cout << "        basis: " << dims.basis;
            //  AND SAY THAT Q IS IDEAL-GAS.  The volumetric flow driving
            //  every residence-time and space-velocity size is
            //  `N R T / P`, computed regardless of the thermo package the
            //  case declared.  At a knockout drum's 1 bar that is exact
            //  enough; at 50 bar a real Z of 0.8 undersizes the vessel by
            //  a fifth, and nothing said so.  Announced, never judged --
            //  the same posture as the extrapolated Antoine: the engine
            //  cannot know whether it matters to this reader, and a
            //  design correlation is entitled to its own approximations
            //  so long as they are not silent.
            if (dims.values.count("Q_gas"))
                //  SIGNIFICANT digits, not decimals.  Q spans orders of
                //  magnitude across the corpus (6e-4 m3/s for a bench
                //  flash, tens for a plant), so a FIXED precision that
                //  reproduces one is two significant figures on the
                //  other -- and a reader multiplying by tau then misses
                //  the printed volume.  Caught by the gate doing exactly
                //  that: the same defect the B1/B2 columns had, one field
                //  over, found because it was printed.
                std::cout << "   (Q = N R T / P, IDEAL GAS, "
                          << std::defaultfloat << std::setprecision(6)
                          << dims.values.at("Q_gas") << " "
                          << dims.unitOf("Q_gas") << " -- not the"
                             " case's thermo package)";
            std::cout << "\n";
        }

        //  AND WHICH INPUTS THE SIZER SUPPLIED ITSELF, beside the basis,
        //  because they are the same question: the basis says what rule
        //  produced the size, this says what the rule was fed that nobody
        //  declared.  Printed only when something WAS assumed, so silence
        //  keeps meaning "nothing was".  The values are in the `[assumed]`
        //  lines above and in the end-of-run caveat block; repeating them
        //  here would be a third printing of one fact.
        if (!dims.assumed.empty())
        {
            std::cout << "        assumed:";
            for (const auto& k : dims.assumed) std::cout << " " << k;
            std::cout << "   (engine defaults -- declare them in"
                         " `designRules {}` to own them)\n";
        }

        // DESIGN INVERSION output (from a `design {}` rule): the geometry the
        // process targets require -- the rating model run BACKWARD.
        bool anyDesign = false;
        for (const auto& [key, val] : dims.values)
            if (key.rfind("design_", 0) == 0)
            {
                if (!anyDesign)
                { std::cout << "      --  design (targets -> geometry)  --\n"; anyDesign = true; }
                std::cout << "        " << std::left << std::setw(26) << key
                          << std::fixed << std::setprecision(3) << val << "\n";
            }

        //  THE RECORD'S TEMPERATURE LIMIT, once per item (DEV.md 4c C85).
        //  `maxT` was read by the loader and compared by nothing, so a
        //  700 K converter in aluminium (record maxT 500 K) sized in
        //  silence.  Compared HERE and not in each sizer because the pass
        //  holds every item's ports; the comparison itself is
        //  `materialLimits::temperature`, beside the maxP one.  Only an item
        //  whose `material` is a construction-material RECORD is compared
        //  (a catalyst charge's or a tray class's word is not one).
        if (!dims.material.empty())
        {
            const auto names = MaterialRegistry::availableNames();
            if (std::find(names.begin(), names.end(), dims.material) != names.end())
            {
                const auto hot = materialLimits::hottestPort(dims, result);
                if (!hot.stream.empty())
                    materialLimits::temperature(
                        (utype.empty() ? std::string("item") : utype)
                            + " '" + dims.itemId() + "'",
                        MaterialRegistry::byName(dims.material), hot.T,
                        "its hottest port, stream '" + hot.stream
                            + "'; Choupo has no design temperature");
            }
        }

        {
            auto sit = sectorOf.find(uname);
            if (sit != sectorOf.end()) dims.sector = sit->second;
        }
        //  KEYED ON THE ITEM, NOT THE UNIT.  `itemId()` is the ONE home
        //  for how that key is formed, and it is the unit's own name
        //  whenever the unit realises a single item -- so every case that
        //  existed before this change keys exactly as it did.
        //  The plant tag's inputs (EquipmentTag.H): the sizer that made the
        //  item and the order it entered, so tags number by declaration.
        dims.sizerType = utype;
        dims.ordinal   = static_cast<int>(result.sizings.size());
        result.sizings[dims.itemId()] = std::move(dims);
    };

    //  A TAG THE CASE DECLARES ON A SIZING ENTRY (`tag <word>;` or, for a
    //  unit that realises several items, `itemTags { <item> <word>; }`).  Its
    //  one home is the postDict entry, which describes the physical object;
    //  the tag itself is stamped later, once, by `equipmentTags::assign`.
    auto declareTags = [&](const DictPtr& entry, const std::string& who,
                           std::vector<EquipmentSizing>& list)
    {
        const bool haveTag  = entry->found("tag");
        const bool haveItem = entry->found("itemTags");
        if (!haveTag && !haveItem) return;
        if (haveTag && haveItem)
            throw std::runtime_error(who + ": declares both `tag` and"
                " `itemTags`.  `tag` names a unit that is one item (or one"
                " family of identical parallel items); `itemTags` names the"
                " items of a unit that realises several.  Keep one.");
        if (haveTag)
        {
            const std::string w = entry->lookupWord("tag");
            bool family = list.size() > 1;
            for (const auto& d : list)
                if (!(d.parallelOf > 1)) family = false;
            if (list.size() > 1 && !family)
                throw std::runtime_error(who + ": declares `tag " + w + ";` but"
                    " the unit realises " + std::to_string(list.size()) + " items;"
                    " one word cannot name them all.  Declare `itemTags { <item>"
                    " <tag>; }` with the items' own words (shell, condenser, ...).");
            for (auto& d : list) d.declaredTag = w;
            return;
        }
        const DictPtr it = entry->subDict("itemTags");
        std::set<std::string> used;
        for (auto& d : list)
        {
            const std::string key = d.equipmentTag.empty() ? std::string("item")
                                                           : d.equipmentTag;
            if (it->found(key)) { d.declaredTag = it->lookupWord(key); used.insert(key); }
        }
        for (const auto& k : it->keys())
            if (!used.count(k))
            {
                std::string have;
                for (const auto& d : list)
                    have += " " + (d.equipmentTag.empty() ? std::string("item")
                                                          : d.equipmentTag);
                throw std::runtime_error(who + ": `itemTags` names '" + k
                    + "', which is not an item of this unit.  Its items:" + have + ".");
            }
    };

    std::string shown;              // the sector heading currently printed
    std::vector<std::string> notSized;
    std::vector<std::string> inventoryRefused;     // C44 slice 3
    for (const auto& u : ordered)
    {
        const std::string uname    = u->lookupWord("unitName");
        if (byS)
        {
            auto sit = sectorOf.find(uname);
            //  A unit with NO sector inside a plant that has them is not an
            //  error and is not hidden: it is filed under its own honest
            //  heading rather than being absorbed into whichever section
            //  happened to be open.
            const std::string here = (sit == sectorOf.end())
                                   ? std::string("(no sector)") : sit->second;
            if (here != shown)
            {
                std::cout << "  -- sector: " << here << "\n";
                shown = here;
            }
        }
        const std::string utype    = u->lookupWord("type");
        const std::string matName  = u->lookupWord("material");
        auto              rulesDict = u->subDict("designRules");

        try {
            const auto& material = MaterialRegistry::byName(matName);
            auto sizer = EquipmentSize::New(utype);
            //  ONE UNIT, N PHYSICAL ITEMS (2026-09-07).  Every sizer but
            //  `ColumnSize` returns exactly one, with an empty tag, so the
            //  loop below runs once and prints what it always printed.
            auto itemList = sizer->size(uname, result, material, rulesDict);
            //  A ZONED CONDENSER BUYS ONE UTILITY PER ZONE (C539): the
            //  column's single `condenser` allocation row -- made before any
            //  postDict was read, on the top temperature alone -- gives way
            //  to one row per zone, on the zone's declared utility.
            if (utype == "distillationColumn")
            {
                try
                {
                    applyZoneAllocation(result.utilityAllocation,
                        ColumnSize::condenserZoneServices(uname, result,
                                                          rulesDict));
                }
                catch (const std::exception&) {}   // said by the sizer above
            }
            if (utype == "distillationColumn")
                ColumnSize::billTheDesignedUtility(result.utilityAllocation,
                                                   uname, itemList, rulesDict);
            if (itemList.empty())
                throw std::runtime_error("sizer '" + utype + "' produced no"
                    " equipment item for unit '" + uname + "'");
            //  WHAT THE ITEM HOLDS (C44 slice 3), when the entry declares an
            //  `inventory {}`.  A refused inventory does NOT cost the item
            //  its size: the size stands, the inventory is named as refused.
            if (u->found("inventory"))
            {
                if (itemList.size() != 1)
                    inventoryRefused.push_back(uname + ": an `inventory {}` on a"
                        " unit that realises " + std::to_string(itemList.size())
                        + " items -- per-item inventories are not supported");
                else
                    try {
                        itemList.front().inventory = inventory::declared(
                            itemList.front(), u->subDict("inventory"), result,
                            "inventory '" + uname + "'");
                    }
                    catch (const std::exception& e)
                    {
                        inventoryRefused.push_back(e.what());
                    }
            }
            declareTags(u, "sizing '" + uname + "'", itemList);
            for (auto& dims : itemList)
            {
                //  ONE SHELL AROUND OTHER ITEMS (C69): the members' own
                //  vessel shells it takes over are inside a pressure vessel
                //  now -- internal baskets, NOT costed, each naming it.
                const std::vector<std::string> enclosed = dims.encloses;
                const std::string shellId = dims.itemId();
                emitItem(uname, utype, matName, std::move(dims));
                for (const auto& id : enclosed)
                {
                    auto it = result.sizings.find(id);
                    if (it == result.sizings.end()) continue;
                    it->second.notCostedBecause = "inside the pressure shell "
                        + shellId + ": an internal basket, not a pressure vessel"
                          " -- its shell is priced as part of " + shellId;
                    std::cout << "        encloses: " << id << "   (its own shell"
                                 " is NOT costed: it is inside " << shellId << ")\n";
                }
            }
        }
        catch (const std::exception& e)
        {
            std::cerr << "  " << uname << "  FAILED: " << e.what() << "\n";
            ++failures;
            notSized.push_back(uname);
            result.sizingRefusals[uname] = e.what();
        }
    }

    //  ---- THE STORES (C44 slice 2) -----------------------------------------
    //  Each entry is sized by `StorageTankSize`, constructed HERE rather than
    //  through the unit-type registry (its header says why), and its tanks
    //  are printed by the same `emitItem` as every other item.  A store that
    //  cannot be sized is listed with the units that could not, so the
    //  incomplete-set line below counts it.
    if (!stores.empty())
        std::cout << "  -- storage (attached to boundary streams)\n";
    for (const auto& st : stores)
    {
        //  An entry LINKED to a flowsheet storageTank unit (`unit <name>;`,
        //  DEV.md 4c C87) is named after that unit, so its items are the
        //  unit's; `name` beside `unit` is refused inside the sizer.
        const std::string sname = st->found("unit")
            ? st->lookupWord("unit") : st->lookupWordOrDefault("name", "");
        try {
            if (sname.empty())
                throw std::runtime_error("a `storage` entry has neither `unit`"
                    " (the flowsheet storageTank unit it sizes) nor `name` (a"
                    " store no unit holds)");
            if (!st->found("material"))
                throw std::runtime_error("storage '" + sname + "': `material`"
                    " is not declared");
            const std::string matName = st->lookupWord("material");
            const auto& material = MaterialRegistry::byName(matName);
            StorageTankSize sizer;
            auto tanks = sizer.size(sname, result, material, st);
            declareTags(st, "storage '" + sname + "'", tanks);
            for (auto& dims : tanks)
            {
                try {
                    dims.inventory = inventory::ofTank(dims, result,
                        "inventory '" + dims.itemId() + "'");
                }
                catch (const std::exception& e)
                {
                    inventoryRefused.push_back(e.what());
                }
                emitItem(sname, sizer.type(), matName, std::move(dims));
            }
        }
        catch (const std::exception& e)
        {
            std::cerr << "  " << (sname.empty() ? std::string("(storage)") : sname)
                      << "  FAILED: " << e.what() << "\n";
            ++failures;
            notSized.push_back(sname.empty() ? std::string("(storage)") : sname);
            result.sizingRefusals[notSized.back()] = e.what();
        }
    }

    //  ---- THE PRESSURE STORES (C89 gas, C92 liquid) ------------------------
    //  The same shape as the tanks: each sizer constructed here, each vessel
    //  printed by `emitItem`; its inventory (the full charge at maxPressure,
    //  or the liquid at its working level) is computed by the sizer, which
    //  alone knows that state.  An entry LINKED to a storageTank unit
    //  (`unit <name>;`) is named after that unit, as a linked tank is.
    struct PressureList
    {
        const std::vector<DictPtr>* entries;
        const char* list;      // the postDict list's word
        const char* heading;
        const char* noun;      // in a refusal
        bool liquid;
    };
    const PressureList pressureLists[] = {
        { &gasStores, "gasStorage",
          "  -- gas storage (pressure vessels attached to streams)\n",
          "gas store", false },
        { &liqStores, "liquefiedGasStorage",
          "  -- liquefied gas storage (pressurised liquid in pressure"
          " vessels)\n", "liquefied gas store", true },
    };
    for (const PressureList& pl : pressureLists)
    {
        if (!pl.entries->empty()) std::cout << pl.heading;
        for (const auto& st : *pl.entries)
        {
            const std::string sname = st->found("unit")
                ? st->lookupWord("unit") : st->lookupWordOrDefault("name", "");
            const std::string label = sname.empty()
                ? "(" + std::string(pl.list) + ")" : sname;
            try {
                if (sname.empty())
                    throw std::runtime_error(std::string("a `") + pl.list
                        + "` entry has neither `unit` (the flowsheet"
                          " storageTank unit it sizes) nor `name` (a store no"
                          " unit holds)");
                if (!st->found("material"))
                    throw std::runtime_error(std::string(pl.noun) + " '" + sname
                        + "': `material` is not declared");
                const std::string matName = st->lookupWord("material");
                const auto& material = MaterialRegistry::byName(matName);
                std::vector<EquipmentSizing> vessels = pl.liquid
                    ? LiquefiedGasStoreSize().size(sname, result, material, st)
                    : GasStoreSize().size(sname, result, material, st);
                declareTags(st, std::string(pl.noun) + " '" + sname + "'", vessels);
                for (auto& dims : vessels)
                {
                    const std::string kind = dims.equipmentType;
                    emitItem(sname, kind, matName, std::move(dims));
                }
            }
            catch (const std::exception& e)
            {
                std::cerr << "  " << label << "  FAILED: " << e.what() << "\n";
                ++failures;
                notSized.push_back(label);
                result.sizingRefusals[notSized.back()] = e.what();
            }
        }
    }

    //  AN INCOMPLETE SIZING SET SAYS SO (AS6), and it matters MORE here than
    //  in costing: `result.sizings` is what the costing pass reads, so a unit
    //  that fails to size cannot be costed either, and the omission
    //  propagates silently into FCI / NPV / IRR.  The returned count was
    //  discarded by both call sites.
    if (!notSized.empty())
    {
        std::cout << "  ^ " << notSized.size()
                  << " unit(s) could not be SIZED and are therefore absent"
                     " from `sizings` (and so from costing):";
        for (const auto& u : notSized) std::cout << " " << u;
        std::cout << "\n";
        AdvisoryLog::instance().add("sizing", "warning", "incomplete-sizing",
                                    "sizing omits " +
                                    std::to_string(notSized.size()) + " unit(s)");
    }
    std::cout << "=====================================================================\n\n";

    reportInventory(result, inventoryRefused);

    //  THE PLANT TAGS, stamped once now that every item of this pass is in
    //  (a later pass that adds items calls it again; the rule is idempotent).
    equipmentTags::assign(result);
    return failures;
}

} // namespace Choupo
