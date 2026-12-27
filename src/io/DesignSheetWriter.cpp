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

#include "io/DesignSheetWriter.H"

#include "core/PortRoles.H"
#include "streams/StreamMass.H"

//  INCLUDE WHAT THIS FILE USES, not what its own header happens to pull in.
//  `std::map`, `std::string` and `std::size_t` reached here through
//  `DesignSheetWriter.H`, which g++ is happy to lend and emscripten's libc++
//  is not obliged to -- the failure mode that killed `make wasm` on
//  2026-08-27 while the native build and the whole suite stayed green, and
//  which `check_std_includes` caught here on the first full run.
#include <cstddef>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <map>
#include <set>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

namespace fs = std::filesystem;

namespace Choupo
{
namespace DesignSheetWriter
{

namespace
{

//  A number as a reader wants it on a sheet: significant digits, not a fixed
//  number of decimals.  A sizing corpus spans a bench flash's 5e-3 m3 and a
//  plant's tens of thousands of kilograms; a fixed precision reproduces one
//  and gives two significant figures on the other.
std::string num(scalar v)
{
    std::ostringstream o;
    o << std::defaultfloat << std::setprecision(8) << v;
    return o.str();
}

//  `keyword  value unit;` -- the dict grammar's NAMED-UNIT form, the one the
//  parser reads back and the one `docs/ai/dict-syntax.md` recommends, so a
//  sheet is a dictionary and not merely a file that looks like one.
//
//  A DIMENSIONLESS VALUE DECLARES THE NULL DIMENSION VECTOR, `[0 0 0 0 0]`,
//  and does not simply omit the unit.  Omitting it writes `L_over_D 2.5;`,
//  which is the grammar's raw-SI form and means "the caller asserts the
//  dimensions" -- indistinguishable, to a reader AND to a gate, from a value
//  whose unit somebody forgot to declare.  That ambiguity is the exact defect
//  this whole slice exists to end, and it was found by the gate reporting
//  `L_over_D carries NO UNIT` about a ratio that declares `-` correctly.
//  The bracket form is the same grammar's other legal spelling and it is what
//  that spelling is FOR: a dimension with no name.
std::string entry(const std::string& key, scalar v, const std::string& unit,
                  std::size_t pad = 22)
{
    std::ostringstream o;
    o << "    " << std::left << std::setw(int(pad)) << key;
    //  A KEY AS LONG AS THE PAD STILL GETS ITS SPACE (2026-10-11, C62).
    //  `setw` is a minimum: a key of 22 characters or more ran straight into
    //  its value (`blocked_LetdownGas_P1_abs25.21325 bar;`), which no
    //  dictionary parser reads as two tokens.  Every key shorter than the pad
    //  -- every key any sizer wrote before the relief valve -- is unchanged.
    if (key.size() >= pad) o << ' ';
    if (unit == "-")
        o << "[0 0 0 0 0] " << num(v);
    else if (unit.empty())
        o << num(v);
    else
        o << num(v) << " " << unit;
    o << ";\n";
    return o.str();
}

//  One port block.  The state is the CONVERGED state of the stream at that
//  port; a port whose stream is not in the registry is written with its key
//  and role and NO state, rather than with zeros -- a zero temperature is a
//  claim, an absent one is not.
std::string portBlock(std::size_t                              i,
                      const std::string&                       global,
                      PortRoles::Role                          role,
                      const SimulationResult&                  result,
                      const ThermoPackage&                     thermo)
{
    std::ostringstream o;
    o << "    port" << i << "\n    {\n";
    o << "        global      \"" << global << "\";\n";
    o << "        bc          " << PortRoles::word(role) << ";\n";

    auto it = result.streams.find(global);
    if (it == result.streams.end())
    {
        o << "        //  no state: this stream is not in the solved"
             " registry (a boundary alias, or an\n"
             "        //  edge this domain does not carry).  Written without"
             " numbers rather than\n"
             "        //  with zeros -- a zero temperature is a claim.\n";
        o << "    }\n";
        return o.str();
    }

    const ProcessStream& s = it->second;
    o << "        T           " << num(s.T)  << " K;\n";
    o << "        P           " << num(s.P)  << " Pa;\n";
    //  THE WHOLE MOLAR FLOW -- fluid PLUS solids -- the convention of the
    //  result's `streams` block and of the Streams table (ResultEmitter:
    //  "F = the OVERALL stream material incl. solids").  Until 2026-11-09
    //  (DEV.md 4c C269, the walk's S5) this wrote the engine's internal
    //  fluid-only `s.F` beside a `mdot` that carried the solids, so a sheet
    //  showed driedGranules at 0.073 kmol/h while the Streams table showed
    //  0.83: two molar flows for one stream on one page.
    scalar F_overall = s.F;
    for (std::size_t i = 0; i < s.s.size() && i < thermo.n(); ++i)
        if (s.s[i] > 0.0) F_overall += s.s[i];
    o << "        F           " << num(F_overall) << " kmol/s;"
      << (F_overall != s.F ? "   // fluid + solids, as the Streams table" : "")
      << "\n";

    //  THE WHOLE MASS -- fluid PLUS crystals.  `F_massTotal` (StreamMass.H) is
    //  the one home for this question, and its header says why: `F` and `z`
    //  describe the fluid phases, the solid rides in `s.s[]`, and a surface
    //  that multiplies `F` by the mixture molar mass silently drops the
    //  crystals.  A specification sheet whose mass flows do not add up is
    //  worse than one with none.
    o << "        mdot        " << num(F_massTotal(s, thermo))
      << " kg/s;\n";

    o << "        vapourFraction " << num(s.vf) << ";\n";
    o << "    }\n";
    return o.str();
}

} // namespace

std::size_t write(const std::string&                       caseRoot,
                  const SimulationResult&                  result,
                  const ThermoPackage&                     thermo,
                  int                                      verbosity)
{
    const fs::path root = fs::path(caseRoot) / "design";

    //  STALE SHEETS MUST NEVER LINGER.  A previous run's topology may have
    //  had units this one does not; leaving their sheets beside fresh ones
    //  would put equipment in the tree that this answer never sized.  Same
    //  posture, and the same call, as `converged/`.
    std::error_code ec;
    fs::remove_all(root, ec);

    //  NO SIZING PASS, NO DIRECTORY.  An empty `design/` reads as "sized,
    //  and everything came out empty"; an absent one reads as what it is.
    if (result.sizings.empty()) return 0;

    //  The port roles, from the ONE home.  The tear set is the resolved,
    //  qualified list the result carries -- never recovered by matching a
    //  bare authored word against a qualified name.
    std::set<std::string> tearSet(result.tearStreams.begin(),
                                  result.tearStreams.end());
    std::set<std::string> streamNames;
    for (const auto& [nm, s] : result.streams) { (void)s; streamNames.insert(nm); }
    const auto roles = PortRoles::classify(result.topology, tearSet, streamNames);

    //  The unit's ports, from the flattened topology.  A sized unit with no
    //  entry there keeps its sheet and gets no port blocks: the sizing is
    //  still a fact about it.
    std::map<std::string, const FlatUnit*> unitOf;
    for (const auto& u : result.topology) unitOf[u.name] = &u;

    std::size_t written = 0;
    std::vector<std::string> refusals;

    for (const auto& [itemKey, sz] : result.sizings)
    {
        //  THE OWNING UNIT, FROM THE RECORD.  The map key is the ITEM's id
        //  since a column realises five of them; the unit is a field, never
        //  the key with its tail cut off.
        const std::string& uname = sz.unitName;
        //  THE DIRECTORY.  `design/<SECTOR>/<unit>/` where a sector exists,
        //  `design/<unit>/` where none does.  The sector is the one the
        //  flatten seam STAMPED on the sizing; it is never recovered by
        //  splitting the dotted unit name.
        fs::path dir = root;
        std::string leaf = uname;
        if (!sz.sector.empty())
        {
            dir /= sz.sector;
            //  THE LEAF NAME, and this is NOT the banned name-identity
            //  crossing.  The sector is not being INFERRED from the name --
            //  it is already known, stamped as data at the flatten seam and
            //  carried on the sizing.  The stamped sector is used only to
            //  find where its own prefix ends, and only when it really is
            //  the prefix; a name that does not begin with its sector keeps
            //  its whole self.  Without this, the tree reads
            //  `CONCENTRATION/CONCENTRATION.Evap2` -- the sector twice, once
            //  as a directory and once inside the name it already contains.
            const std::string prefix = sz.sector + ".";
            if (leaf.rfind(prefix, 0) == 0) leaf = leaf.substr(prefix.size());
        }
        //  AN ITEM THE SECTOR ITSELF REALISES (C69: a converter's one
        //  pressure shell, named by the sector) lives at the sector's own
        //  level, `design/<SECTOR>/<tag>`, beside its members' directories --
        //  never `design/<SECTOR>/<SECTOR>/`.
        if (sz.sector.empty() || uname != sz.sector) dir /= leaf;
        fs::create_directories(dir, ec);

        //  THE SHEET'S NAME is the item's TAG where the unit realises more
        //  than one -- `shell`, `trays`, `condenser`, `reboiler`,
        //  `refluxDrum` -- and the equipment TYPE where it realises one.  The
        //  1:N shape this writer was built on has its first N > 1 (a
        //  distillation column, 2026-09-07), and it took exactly this line:
        //  the directory gains siblings and nothing above it changed.
        //
        //  Two of a column's five items are `shellTubeHX` and two are
        //  `vessel`, so naming the file by the TYPE would put two pairs of
        //  sheets at one path and lose one of each.
        const std::string tag =
            !sz.equipmentTag.empty() ? sz.equipmentTag
          : sz.equipmentType.empty() ? std::string("equipment")
                                     : sz.equipmentType;

        std::ostringstream o;
        o << "/*--------------------------------*- Choupo -*-----------------"
             "---------------*\\\n"
             "  EQUIPMENT SPECIFICATION SHEET -- WRITTEN BY THE RUN.\n"
             "\n"
             "  This file is REGENERATED WHOLE on every run: the `design/`\n"
             "  tree is removed and rebuilt, exactly as `converged/` is.  Do\n"
             "  not edit it -- an edit is destroyed by the next run without a\n"
             "  word.  The inputs that produced it are `system/postDict`'s\n"
             "  `sizing {}` block and the case's converged state.\n"
             "\n"
             "  It is a Choupo dictionary: every value carries the unit it is\n"
             "  in, named as the dict grammar names it.  The units are the\n"
             "  ones the SIZER declared where it computed the value; they are\n"
             "  not all canonical SI, which is why each one is written down.\n"
             "\\*-----------------------------------------------------------"
             "----------------*/\n\n";

        o << "recordType  designSheet;\n\n";
        o << "unit        \"" << uname << "\";\n";
        if (!sz.sector.empty())
            o << "sector      " << sz.sector << ";\n";
        //  THE PLANT TAG, the name this item answers to on every surface
        //  (EquipmentTag.H).  `tagBy` says whether the rule or the case chose.
        if (!sz.tagNo.empty())
            o << "tag         " << sz.tagNo << ";\n";
        o << "equipment   " << (sz.equipmentType.empty()
                                    ? std::string("(not stated)")
                                    : sz.equipmentType) << ";\n";
        //  THE ITEM, when the unit realises more than one.  Written only then,
        //  so a one-item sheet is character-for-character what it was.
        if (!sz.equipmentTag.empty())
            o << "item        " << sz.equipmentTag << ";\n";
        o << "material    " << (sz.material.empty() ? std::string("(not stated)")
                                                    : sz.material) << ";\n";

        //  THE DESIGN ARGUMENT.  A volume is the same number whether a
        //  residence time, a space velocity or the author produced it, and
        //  those are three different design arguments.  A sheet without it
        //  can be reported and not defended.
        o << "basis       \"" << (sz.basis.empty() ? std::string("(not stated)")
                                                   : sz.basis) << "\";\n\n";

        //  ---- the ports ------------------------------------------------
        auto uit = unitOf.find(uname);
        //  A STORAGE ITEM IS ATTACHED TO A STREAM, NOT A UNIT (2026-10-07,
        //  DEV.md 4c C44 slice 2): no flowsheet unit is a tank, so its sheet
        //  names the stream it stores and draws that stream as its one inlet
        //  -- the state the tank was sized from.  Written only for such an
        //  item, so every other sheet is character-for-character what it was.
        if (!sz.stream.empty())
        {
            o << "//  AN ITEM ATTACHED TO A STREAM (a storage tank, a header"
                 " pipe): it is sized from\n//  the stream below, its own flow"
                 " and state, not from the unit's ports.\n";
            o << "inlets\n{\n";
            o << portBlock(0, sz.stream, PortRoles::of(roles, sz.stream),
                           result, thermo);
            o << "}\n\n";
        }
        else if (uit == unitOf.end())
        {
            o << "//  This unit is not in the flattened topology, so its\n"
                 "//  inlets and outlets are unknown here.  Stated rather\n"
                 "//  than written as two empty blocks.\n\n";
        }
        else
        {
            const FlatUnit& fu = *uit->second;
            //  WHOSE PORTS THESE ARE, WHEN ONE UNIT REALISES SEVERAL ITEMS.
            //  The ports below are the UNIT's boundary streams -- the ones the
            //  flowsheet wires -- and they are the same on all five sheets of
            //  a distillation column.  A condenser's own inlet is the overhead
            //  vapour, which is INTERNAL to the unit and is not a stream this
            //  flowsheet carries: the engine has no model of the connections
            //  inside a unit, so claiming these are the item's own ports would
            //  be inventing a topology.  Said, rather than left for a reader
            //  to work out from five identical port blocks.
            if (!sz.equipmentTag.empty())
                o << "//  THE PORTS BELOW ARE THE UNIT'S, NOT THIS ITEM'S."
                     "  `" << uname << "` realises several\n"
                     "//  physical items and the flowsheet wires only the"
                     " unit; the streams between the\n"
                     "//  items are internal to it and this engine does not"
                     " model them.\n";
            o << "inlets\n{\n";
            for (std::size_t i = 0; i < fu.ins.size(); ++i)
                o << portBlock(i, fu.ins[i], PortRoles::of(roles, fu.ins[i]),
                               result, thermo);
            o << "}\n\n";
            o << "outlets\n{\n";
            for (std::size_t i = 0; i < fu.outs.size(); ++i)
                o << portBlock(i, fu.outs[i], PortRoles::of(roles, fu.outs[i]),
                               result, thermo);
            o << "}\n\n";
        }

        //  ---- the size -------------------------------------------------
        //  ONE REFUSAL MUST NOT COST THE OTHER SHEETS.  The first draft threw
        //  from here, which aborted the whole loop: on a two-unit case the
        //  first unit's sheet was written, the second refused, and the tree
        //  was left PARTIAL with only a line on stderr -- a directory lying by
        //  omission, which is exactly the failure the report chain was fixed
        //  for on 2026-08-27 (one failing report used to kill every report
        //  after it).  So a refused unit is skipped BY NAME, its sheet is not
        //  written at all -- a sheet missing a value it should carry is worse
        //  than an absent one, because a reader cannot tell -- and every other
        //  unit still gets its page.
        std::string refusal;
        std::ostringstream sizingBlock;
        sizingBlock << "sizing\n{\n";
        for (const auto& [key, val] : sz.values)
        {
            const std::string u = sz.unitOf(key);
            if (u.empty())
            {
                refusal =
                    "equipment item '" + itemKey + "' declares a sizing"
                      " value '" + key
                    + "' with NO UNIT.\n"
                      "  Every sizing value must name the unit it is in, at the"
                      " point where it is computed:\n"
                      "      d.set(\"" + key + "\", value, \"m3\");   // or"
                      " kW, bar, kg, -\n"
                      "  Writing `d.values[\"" + key + "\"]` directly bypasses"
                      " the one door that records it.\n"
                      "  A default would be a hand-written unit table, which is"
                      " what this replaced.";
                break;
            }
            sizingBlock << entry(key, val, u);
        }
        sizingBlock << "}\n";
        if (!refusal.empty())
        {
            refusals.push_back(refusal);
            continue;
        }
        o << sizingBlock.str();

        //  ---- WHICH OF THOSE INPUTS THE ENGINE SUPPLIED ----------------
        //  A sheet is what somebody AUDITS the project from, and until now it
        //  could not tell a value the author DECLARED from one the sizer
        //  assumed: `L_over_D 2.5;` read identically whether the case said so
        //  or `StirredTank` did.  The list is written ONLY when a default was
        //  actually taken, so its ABSENCE is the positive statement "this
        //  sizer assumed nothing" -- the same reading `(not stated)` gives a
        //  missing basis, and the reason the block is not printed empty.
        //
        //  A LIST OF KEYS, NOT A SECOND COPY OF THEIR VALUES.  A key that is
        //  published (`L_over_D`) has its value in `sizing {}` five lines up
        //  and writing it again would put one number in one file twice; a key
        //  the sizer consumes without publishing (`corrosionAllow`,
        //  `jointEfficiency`) is named here and VALUED in the advisory that
        //  announced it and in the end-of-run caveat block.
        if (!sz.assumed.empty())
        {
            o << "\n//  Inputs this sizer was not given and supplied itself."
                 "  Each was announced at\n//  its site and appears in the"
                 " run's ASSUMPTIONS AND CAVEATS block with the\n//  value"
                 " used.  Declare it in the case's `designRules {}` to make it"
                 " yours.\nassumed          (";
            for (const auto& k : sz.assumed) o << " " << k;
            o << " );\n";
        }

        //  ---- WHAT FLOWS WHERE, for a DESIGNED exchanger (2026-10-07,
        //  DEV.md 4c C51) -------------------------------------------------
        //  The decisions the Kern route took about each side -- which fluid,
        //  which role, whether it condenses, whether its film was computed or
        //  declared -- and which `sizing {}` keys the case declared or were
        //  read from the unit or a record.  KEYS, never second values: every
        //  number stays in `sizing {}` and the ports.  Written only for such
        //  an item, so every other sheet is character-for-character what it
        //  was.
        if (sz.exchanger.present())
        {
            const auto& x = sz.exchanger;
            auto side = [&](const char* name, const ExchangerSide& s)
            {
                o << "    " << name << "\n    {\n";
                o << "        role        " << s.role << ";\n";
                if (!s.inlet.empty())
                    o << "        inlet       \"" << s.inlet << "\";\n";
                if (!s.outlet.empty())
                    o << "        outlet      \"" << s.outlet << "\";\n";
                if (!s.utility.empty())
                    o << "        utility     " << s.utility << ";\n";
                o << "        regime      " << s.regime << ";\n";
                o << "        film        " << s.film << ";\n";
                if (!s.correlation.empty())
                    o << "        correlation " << s.correlation << ";\n";
                if (s.Tin >= 0.0)
                    o << "        Tin         " << num(s.Tin) << " K;\n";
                if (s.Tout >= 0.0)
                    o << "        Tout        " << num(s.Tout) << " K;\n";
                o << "    }\n";
            };
            auto keys = [&](const char* name, const std::vector<std::string>& v)
            {
                if (v.empty()) return;
                o << "    " << std::left << std::setw(12) << name << "(";
                for (const auto& k : v) o << " " << k;
                o << " );\n";
            };
            o << "\n//  What flows on each side, as the design route decided it;"
                 " the temperatures of a\n//  process side are on its ports"
                 " above.  The key lists say which `sizing {}`\n//  values the"
                 " CASE declared and which were read from the rating unit or a"
                 " data\n//  record; every other value is the sizer's own"
                 " result.\nexchanger\n{\n";
            o << "    tubePattern " << x.tubePattern << ";\n";
            if (!x.controlling.empty())
                o << "    controlling " << x.controlling << ";\n";
            side("tubeSide", x.tube);
            side("shellSide", x.shell);
            keys("declared", x.declared);
            keys("fromUnit", x.fromUnit);
            keys("fromRecord", x.fromRecord);
            o << "}\n";
        }

        //  ---- WHAT A RELIEF VALVE WAS SIZED FOR (2026-10-11, DEV.md 4c C62)
        //  The WORDS of each scenario -- which stream, which phase, which flow
        //  regime -- and which one governs; every NUMBER is in `sizing {}`
        //  under the scenario's prefix.  Written only for a relief device, so
        //  every other sheet is character-for-character what it was.
        if (sz.relief.present())
        {
            const auto& r = sz.relief;
            o << "\n//  What the valve was sized for.  Each scenario's numbers"
                 " are the `sizing {}`\n//  keys that begin with its prefix;"
                 " the governing scenario needs the largest\n//  area and sets"
                 " `A_relief`.  NOT COSTED: no cost correlation for a relief"
                 "\n//  device exists in this engine, and none is invented.\n"
                 "relief\n{\n";
            o << "    protects    \"" << r.protects << "\";\n";
            o << "    governing   " << r.governing << ";\n";
            if (!r.caveat.empty())
                o << "    caveat      \"" << r.caveat << "\";\n";
            o << "    //  the lettered orifice is NOT selected: the letter areas"
                 " are in API 526,\n    //  a no-grant source, and are not"
                 " reproduced here -- `A_relief` is the\n    //  REQUIRED"
                 " effective area\n";
            o << "    scenarios\n    (\n";
            for (const auto& s : r.scenarios)
            {
                o << "        {\n";
                o << "            prefix      " << s.prefix << ";\n";
                o << "            scenario    " << s.scenario << ";\n";
                o << "            status      " << s.status << ";\n";
                if (!s.bound.empty())
                    o << "            bound       " << s.bound << ";\n";
                o << "            stream      \"" << s.stream << "\";\n";
                o << "            phase       " << s.phase << ";\n";
                o << "            regime      " << s.regime << ";\n";
                if (!s.note.empty())
                    o << "            note        \"" << s.note << "\";\n";
                o << "        }\n";
            }
            o << "    );\n";
            o << "    //  The other causes of the family: ruled out by the case,"
                 " declared by nobody,\n    //  or without a load equation for"
                 " this unit.\n    notComputed\n    (\n";
            for (const auto& a : r.absent)
                o << "        { scenario " << a.scenario << "; status \""
                  << a.status << "\"; reason \"" << a.reason << "\"; }\n";
            o << "    );\n}\n";
        }

        //  ---- THE NOZZLE SCHEDULE (2026-11-19, DEV.md 4c C444) ---------------
        //  Where the item's lines end on it, and the openings people need.
        //  Written only for an item the layout's `nozzleDesign {}` scheduled,
        //  so every other sheet is character-for-character what it was.  Every
        //  row carries the sentence it was decided by, and what it could not
        //  decide, said and never defaulted.
        for (const NozzleSchedule& ns : result.layout.nozzles)
        {
            if (ns.item != itemKey) continue;
            o << "\n//  THE NOZZLE SCHEDULE.  A process nozzle is the end of a line (its size is the"
                 " line's,\n//  or the item's own criterion where that asks more, and a difference is"
                 " a reducer);\n//  the flange class is read from the case's pressure-temperature"
                 " table; manways and\n//  inspection openings follow the case's rule for this kind of"
                 " equipment.\nnozzles\n{\n";
            o << "    basis       \"" << result.layout.nozzleBasis << "\";\n";
            o << "    schedule\n    (\n";
            for (const NozzleRow& r : ns.rows)
            {
                o << "        {\n";
                o << "            mark                " << r.mark << ";\n";
                o << "            kind                " << r.kind << ";\n";
                o << "            service             " << r.service << ";\n";
                o << "            direction           " << r.direction << ";\n";
                if (!r.stream.empty())
                    o << "            stream              \"" << r.stream << "\";\n";
                if (!r.line.empty())
                    o << "            line                \"" << r.line << "\";\n";
                o << "            orientation         " << r.orientation << ";\n";
                o << "            sizeFrom            " << r.sizeFrom << ";\n";
                if (!r.nominalSize.empty())
                    o << "            nominalSize         " << r.nominalSize << " in;\n";
                if (!r.lineSize.empty())
                    o << "            lineSize            " << r.lineSize << " in;\n";
                if (!r.equipmentSize.empty())
                    o << "            equipmentSize       " << r.equipmentSize << " in;\n";
                if (!r.reducer.empty())
                    o << "            reducer             \"" << r.reducer << "\";\n";
                if (!r.flangeClass.empty())
                {
                    o << "            flangeClass         " << r.flangeClass << ";\n";
                    o << "            facing              " << r.facing << ";\n";
                }
                if (r.designT > 0)
                {
                    o << "            designPressureGauge " << num(r.designP / 1.0e5) << " bar;\n";
                    o << "            designTemperature   " << num(r.designT) << " K;\n";
                }
                o << "            basis               \"" << r.basis << "\";\n";
                if (!r.why.empty())
                    o << "            notDecided          \"" << r.why << "\";\n";
                o << "        }\n";
            }
            o << "    );\n";
            for (const auto& n : ns.notes)
                o << "    //  " << n << "\n";
            o << "}\n";
        }

        //  ---- WHAT A COMPRESSOR WAS DESIGNED AS (2026-11-18, DEV.md 4c C440
        //  gap 4).  The WORDS: the machine, how it was chosen, what set the
        //  stage count, which defaulted input came from which page, and the
        //  limits of the method.  Every NUMBER is in `sizing {}` under
        //  `stageN_` / `intercoolerN_` and the totals.  Written only for a
        //  compressor with a `design {}` block, so every other sheet is
        //  character-for-character what it was.
        if (sz.compressor.present())
        {
            const auto& cp = sz.compressor;
            o << "\n//  What the compressor was designed as.  Numbers per stage are the `sizing {}`"
                 "\n//  keys `stageN_*` and `intercoolerN_*`; the words are here.\n"
                 "compressor\n{\n";
            o << "    machine         " << cp.machine << ";\n";
            o << "    machineBy       " << cp.machineBy << ";\n";
            o << "    selection       \"" << cp.selection << "\";\n";
            o << "    driver          " << cp.driver << ";\n";
            o << "    stages          " << cp.stages << ";\n";
            o << "    intercoolers    " << cp.intercoolers << ";\n";
            o << "    stagesBy        " << cp.stagesBy << ";\n";
            o << "    limiting        \"" << cp.limiting << "\";\n";
            if (!cp.declared.empty())
            {
                o << "    declared        (";
                for (const auto& k : cp.declared) o << " " << k;
                o << " );\n";
            }
            if (!cp.sources.empty())
            {
                o << "    //  inputs the case did not declare, and the page each was read at\n";
                o << "    sources\n    (\n";
                for (const auto& sr : cp.sources)
                {
                    o << "        {\n            key         " << sr.key << ";\n"
                      << "            source      \"" << sr.text << "\";\n        }\n";
                }
                o << "    );\n";
            }
            if (!cp.chart.empty())
            {
                o << "    //  the machine chart the selection read (Brown 2005, Fig 1-2, p.3)\n";
                o << "    inletFlow_cfm   " << num(cp.inletCfm) << ";\n";
                o << "    overallRatio    " << num(cp.overallRatio) << ";\n";
                o << "    chart\n    (\n";
                for (const auto& r : cp.chart)
                {
                    o << "        {\n            machine     " << r.name << ";\n"
                      << "            cell        \"" << r.cell << "\";\n"
                      << "            Qmin_cfm    " << num(r.Qmin) << ";\n"
                      << "            Qmax_cfm    " << num(r.Qmax) << ";\n"
                      << "            rMin        " << num(r.rMin) << ";\n"
                      << "            rMaxAtQmin  " << num(r.rMaxLeft) << ";\n"
                      << "            rMaxAtQmax  " << num(r.rMaxRight) << ";\n        }\n";
                }
                o << "    );\n";
            }
            if (!cp.notes.empty())
            {
                o << "    notes\n    (\n";
                for (const auto& n : cp.notes) o << "        \"" << n << "\"\n";
                o << "    );\n";
            }
            o << "}\n";
        }

        //  ---- WHAT THE ITEM HOLDS (2026-10-07, DEV.md 4c C44 slice 3) --
        //  Written only for an item that declared an inventory, so every
        //  other sheet is character-for-character what it was.  `held` is a
        //  LIST, one entry per phase, because two phases of one item are two
        //  states and a name-keyed block could hold only one per stream.
        if (sz.inventory.present())
        {
            const auto& inv = sz.inventory;
            o << "\ninventory\n{\n";
            o << "    basis           \"" << inv.basis << "\";\n";
            o << "    volumeFrom      " << inv.volumeFrom << ";\n";
            o << entry("volume", inv.volume, "m3", 16);
            o << "    held\n    (\n";
            for (const auto& h : inv.phases)
            {
                o << "        {\n";
                o << "            stream      \"" << h.stream << "\";\n";
                o << "            phase       " << h.phase << ";\n";
                o << "            fraction    [0 0 0 0 0] " << num(h.fraction) << ";\n";
                o << "            volume      " << num(h.volume) << " m3;\n";
                o << "            T           " << num(h.T) << " K;\n";
                o << "            P           " << num(h.P) << " Pa;\n";
                o << "            rho         " << num(h.rho) << " kg/m3;\n";
                o << "            mass        " << num(h.mass) << " kg;\n";
                o << "        }\n";
            }
            o << "    );\n";
            o << "    mass\n    {\n";
            for (const auto& [c, kg] : inv.massOf())
                o << "        " << std::left << std::setw(12) << c
                  << num(kg) << " kg;\n";
            o << "        " << std::left << std::setw(12) << "total"
              << num(inv.total()) << " kg;\n";
            o << "    }\n";
            o << "}\n";
        }

        //  ---- the cost, when a costing pass ran ------------------------
        //  THE COST OF THIS EQUIPMENT belongs on this equipment's sheet: an
        //  auditor who has just read what was sized should not have to open
        //  another file to learn what it costs.  `economics/` answers a
        //  different question -- capital by sector, cash flow, IRR -- and
        //  none of that fits on one item's page.
        auto cit = result.costs.find(itemKey);
        if (cit != result.costs.end())
        {
            const CostBreakdown& cb = cit->second;
            o << "\ncost\n{\n";
            o << "    currency        " << cb.currency << ";\n";
            if (!cb.sizeKey.empty())
                o << "    sizeKey         " << cb.sizeKey << ";\n";
            if (!cb.correlation.empty())
                o << "    correlation     " << cb.correlation << ";\n";
            //  THE MATERIAL THE COST WAS PRICED IN, when it is not the item's
            //  own (2026-10-05).  A tray stack is priced by the material
            //  CLASS its case declared (`trayMaterial`), which may differ from
            //  the column's construction material printed in the header; a
            //  catalyst charge is priced per kilogram and has no construction
            //  material at all.  Written only then, so every other sheet is
            //  character-for-character what it was.
            if (!cb.material.empty() && cb.material != sz.material)
                o << "    pricedAs        \"" << cb.material << "\";\n";
            //  No unit word on the three costs: their unit is the CURRENCY,
            //  stated once by the `currency` key above.  Repeating it on each
            //  line would be three more homes for one fact, and `EUR_2026` is
            //  not a physical dimension the grammar can carry.
            o << entry("purchased",   cb.purchasedCost,   "", 16);
            o << entry("bareModule",  cb.bareModuleCost,  "", 16);
            o << entry("totalModule", cb.totalModuleCost, "", 16);
            if (!cb.factors.empty())
            {
                o << "    factors\n    {\n";
                for (const auto& [fk, fv] : cb.factors)
                {
                    o << "        " << std::left << std::setw(20) << fk;
                    //  The same guard as `entry()` above: `setw` is a
                    //  minimum, and a factor key of 20 characters or more
                    //  (`hvacPricePerSupplyAir`, 21) ran straight into its
                    //  value (`hvacPricePerSupplyAir12;`), one token no
                    //  dictionary parser reads as a key and a value.  Found
                    //  on donepezil01's `design/hvac/gradeD` sheet
                    //  (2026-11-08, PIF readiness review).
                    if (fk.size() >= 20) o << ' ';
                    o << num(fv) << ";\n";
                }
                o << "    }\n";
            }
            o << "}\n";
        }

        std::ofstream f((dir / tag).string(), std::ios::out | std::ios::trunc);
        if (!f.is_open())
            throw std::runtime_error("design sheet: cannot open "
                                     + (dir / tag).string());
        f << o.str();
        f.close();
        ++written;
    }

    //  THE REFUSALS ARE SAID ONCE, TOGETHER, AND ALWAYS -- not only when the
    //  run was asked to speak.  A tree with a unit missing is a tree a reader
    //  will read as complete.
    if (!refusals.empty())
    {
        std::cerr << "\n  [design] " << refusals.size() << " unit"
                  << (refusals.size() == 1 ? "" : "s")
                  << " got NO specification sheet:\n";
        for (const auto& r : refusals)
            std::cerr << "    - " << r << "\n";
    }

    if (verbosity >= 2)
        std::cout << "  [design] wrote " << written << " specification sheet"
                  << (written == 1 ? "" : "s") << " -> design/"
                  << (refusals.empty()
                          ? ""
                          : "  (" + std::to_string(refusals.size())
                                + " refused, above)")
                  << "  (regenerated whole; do not edit)\n";

    return written;
}

//  THE LINE SHEETS (DEV.md 4c C207).  One dictionary per routed pipe,
//  `design/lines/<stream>`, in the same form as an equipment sheet (a header,
//  then blocks of `keyword value unit;`), and the line list
//  `reports/lines/lineList.csv`, one row per line.  Both are REGENERATED
//  WHOLE; `design/lines/` is written after `write()` has rebuilt `design/`.
std::size_t writeLineSheets(const std::string&      caseRoot,
                            const SimulationResult& result,
                            int                     verbosity)
{
    const auto& lines = result.layout.lines;
    std::error_code ec;
    fs::remove_all(fs::path(caseRoot) / "reports" / "lines", ec);
    fs::remove_all(fs::path(caseRoot) / "design" / "lines", ec);
    if (lines.empty()) return 0;

    const fs::path dir = fs::path(caseRoot) / "design" / "lines";
    fs::create_directories(dir, ec);
    fs::create_directories(fs::path(caseRoot) / "reports" / "lines", ec);

    auto csvField = [](const std::string& t) {
        if (t.find_first_of(",\"\n") == std::string::npos) return t;
        std::string o = "\"";
        for (char c : t) { if (c == '"') o += '"'; o += c; }
        return o + "\"";
    };
    std::ofstream csv((fs::path(caseRoot) / "reports" / "lines" / "lineList.csv").string(),
                      std::ios::out | std::ios::trunc);
    csv << "line,from,to,service,state,length_m,bends,flow_kg_s,density_kg_m3,nominalSize_in,schedule,"
           "insideDiameter_m,velocity_m_s,velocityMax_m_s,drop_Pa,dropPerMetre_Pa_m,rhoV2_Pa,"
           "designPressure_Pa,governedBy,cost,flags\n";

    std::size_t written = 0;
    for (const LineSheet& q : lines)
    {
        std::string flagText;
        for (const std::string& t : q.flags) flagText += (flagText.empty() ? "" : "; ") + t;
        csv << csvField(q.stream) << "," << csvField(q.from) << "," << csvField(q.to) << ","
            << q.service << "," << (q.sized ? "sized" : "notSized") << "," << num(q.length) << ","
            << q.bends << ",";
        if (q.sized)
            csv << num(q.massFlow) << "," << num(q.density) << "," << num(q.nps) << "," << q.schedule << ","
                << num(q.insideDiameter) << "," << num(q.velocity) << "," << num(q.velocityMax) << ","
                << num(q.dropTotal) << "," << num(q.dropPerMetre) << "," << num(q.rhoV2) << ","
                << num(q.designPressure) << "," << csvField(q.governedBy) << ","
                << (q.costed ? num(q.cost) : std::string()) << "," << csvField(flagText) << "\n";
        else
            csv << ",,,,,,,,,,," << csvField(q.notSizedBecause) << "\n";

        std::ostringstream o;
        o << "/*--------------------------------*- Choupo -*-----------------"
             "---------------*\\\n"
             "  LINE SPECIFICATION SHEET -- WRITTEN BY THE RUN.\n"
             "\n"
             "  One routed pipe of the plant layout.  REGENERATED WHOLE on\n"
             "  every run; do not edit it.  The rules it was sized by are the\n"
             "  case's `lineDesign {}` in system/layoutDict; the route is the\n"
             "  layout's.\n"
             "\\*-----------------------------------------------------------"
             "----------------*/\n\n";
        o << "recordType  lineSheet;\n\n";
        o << "line        \"" << q.pipeId << "\";\n";
        o << "stream      \"" << q.stream << "\";\n";
        o << "from        \"" << q.from << "\";\n";
        o << "to          \"" << q.to << "\";\n";
        o << "service     " << q.service << ";\n";
        o << "serviceBy   \"" << q.serviceWhy << "\";\n";
        o << "state       " << (q.sized ? "sized" : "notSized") << ";\n";
        if (!q.sized)
        {
            o << "reason      \"" << q.notSizedBecause << "\";\n\n";
            o << "routing\n{\n" << entry("length", q.length, "m") << entry("bends", q.bends, "-")
              << "}\n";
        }
        else
        {
            o << "basis       \"" << q.basis << "\";\n\n";
            o << "routing\n{\n"
              << entry("length", q.length, "m") << entry("bends", q.bends, "-")
              << entry("valves", q.valves, "-") << entry("equivalentLength", q.equivalentLength, "m")
              << entry("elevationRise", q.elevationRise, "m") << "}\n\n";
            o << "fluid\n{\n"
              << entry("T", q.T, "K") << entry("P", q.P, "Pa")
              << entry("mdot", q.massFlow, "kg/s") << entry("density", q.density, "kg/m3")
              << entry("viscosity", q.viscosity, "Pa.s") << entry("volumeFlow", q.volumeFlow, "m3/s")
              << "}\n\n";
            o << "limits\n{\n";
            if (q.velocityMin > 0) o << entry("velocityMin", q.velocityMin, "m/s");
            o << entry("velocityMax", q.velocityMax, "m/s");
            if (q.velocityErosion > 0) o << entry("velocityErosion", q.velocityErosion, "m/s");
            if (q.velocitySonic > 0) o << entry("velocitySonic", q.velocitySonic, "m/s");
            o << "    governedBy            \"" << q.governedBy << "\";\n";
            if (q.rhoV2Limit > 0) o << entry("rhoV2Limit", q.rhoV2Limit, "Pa");
            if (q.dropAllowable > 0) o << entry("allowableDropPerMetre", q.dropAllowable, "Pa/m");
            o << "}\n\n";
            o << "sizing\n{\n"
              << entry("nominalSize", q.nps, "-")
              << entry("schedule", q.schedule, "-")
              << entry("outsideDiameter", q.outsideDiameter, "m")
              << entry("wall", q.wall, "m") << entry("wallRequired", q.wallRequired, "m")
              << entry("insideDiameter", q.insideDiameter, "m")
              << entry("designPressure", q.designPressure, "Pa")
              << entry("scheduleNumber", q.scheduleNumberRequired, "-")
              << "}\n\n";
            o << "hydraulics\n{\n"
              << entry("velocity", q.velocity, "m/s") << entry("reynolds", q.reynolds, "-")
              << entry("frictionFactor", q.frictionFactor, "-")
              << entry("dropFriction", q.dropFriction, "Pa") << entry("dropStatic", q.dropStatic, "Pa")
              << entry("dropTotal", q.dropTotal, "Pa") << entry("dropPerMetre", q.dropPerMetre, "Pa/m")
              << entry("rhoV2", q.rhoV2, "Pa") << "}\n\n";
            o << "flags\n{\n";
            for (std::size_t k = 0; k < q.flags.size(); ++k)
                o << "    flag" << k << "  \"" << q.flags[k] << "\";\n";
            o << "}\n\n";
            o << "cost\n{\n";
            if (q.costed)
                o << "    currency              " << q.currency << ";\n"
                  << entry("pricePerMetre", q.pricePerMetre, "-") << entry("total", q.cost, "-");
            o << "    note                  \"" << q.costNote << "\";\n}\n";
        }
        std::ofstream out((dir / q.stream).string(), std::ios::out | std::ios::trunc);
        if (!out.is_open()) throw std::runtime_error("line sheet: cannot open " + (dir / q.stream).string());
        out << o.str();
        ++written;
    }
    if (verbosity >= 2)
        std::cout << "  [lines] wrote " << written << " line sheets -> design/lines/ and the line list"
                     " -> reports/lines/lineList.csv  (regenerated whole)\n";
    return written;
}

} // namespace DesignSheetWriter
} // namespace Choupo

// ************************************************************************* //
