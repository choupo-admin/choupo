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
File
    src/core/ResultRecords.H

Description
    The plain records a Choupo run PRODUCES: sizing, energy wires, costs,
    utility allocations, component coverage, model-boundary findings, cash
    flows, economics.  Every one is scalars, ints, bools, strings and maps --
    no stream, no thermo package, no unit operation.

    WHY THEY ARE IN `core` AND NOT BESIDE `SimulationResult` (debt D7, 2026-08-05).

    A finding record has TWO natural homes and that is exactly the problem:
    the engine PRODUCES it and the result CARRIES it.  Filed only with the
    result, it sits in band 2, and then nothing below band 2 can name it --
    so a diagnostic the solver computes cannot be typed by the layer that
    computes it.  That is what blocked `ModelBoundaryAudit` from moving out of
    `reporting`, and it is the same shape `FlatUnit` had: a header declaring
    two unlike things, one of which dragged the other's dependencies along.

    THE ANSWER WAS CHECKED AGAINST A LARGE OPEN-SOURCE PROCESS SIMULATOR
    RATHER THAN ARGUED FROM TASTE, and that codebase supplies both halves of
    it.  (This project names no other simulator in its tree -- see
    `docs/design/no-competitor-is-named-here.md` -- so what follows is the
    architecture fact and not the product.)

    The pattern: its CONTRACTS assembly has **zero** project references.  It
    is a pure contracts layer at the bottom that everything depends on and
    that depends on nothing.  `core` is Choupo's equivalent, and these records
    belong in it for the same reason.

    The warning, which is the more useful half: its FLOWSHEET SOLVER assembly
    references its DIAGNOSTICS assembly and calls it from inside the solve
    entry point.  The same assembly that holds the collector also holds a
    window class -- importing a desktop GUI framework -- and references a
    docking-panel control library.  So that solver has a compile-time path to
    a GUI toolkit.  Nobody decided that; the diagnostics subsystem was allowed
    to own its own PRESENTATION, and the solver had to reach it to record
    anything.

    That is the mature form of the defect Choupo had: `Flowsheet.cpp` reaching
    into `reporting/`.  The remedy is this file (the record is neutral and sits
    at the bottom) plus keeping the AUDIT with the engine and the DRAWING with
    reporting -- never the collector and the window in one place.

    Full record: `docs/design/where-a-finding-record-lives.md`.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {

// ONE PHASE AN ITEM HOLDS, AND HOW MUCH OF EACH COMPONENT IS IN IT
// (2026-10-07, DEV.md 4c C44 slice 3).  A piece of equipment is not only a
// capital cost: while the plant runs it is FULL of material, and that
// material is money tied up for as long as the plant operates -- the
// in-process inventory of the working capital.  The quantity is computed
// from four DECLARED or PUBLISHED facts and nothing else:
//
//     m_i = V x fraction x rho(T, P, z) x w_i
//
// V the item's own sized volume (or, for an item whose sizer publishes no
// volume, a holdup volume the case declares); `fraction` the share of V the
// case says this phase occupies; rho the density of the phase at the state
// of the stream the case names as carrying it, priced on the case's own
// package; w_i that stream's mass fractions.  Each term is carried so a
// reader -- and the gate -- can redo the product.
struct HeldPhase
{
    std::string                   phase;      // "liquid" | "vapour"
    std::string                   stream;     // the stream whose state it has
    scalar                        fraction = 0.0;  // of V          [-]
    scalar                        volume   = 0.0;  // V x fraction   [m3]
    scalar                        T        = 0.0;  // [K]
    scalar                        P        = 0.0;  // [Pa]
    scalar                        rho      = 0.0;  // [kg/m3]
    scalar                        mass     = 0.0;  // [kg]
    std::map<std::string, scalar> massOf;          // per component  [kg]
};

struct ItemInventory
{
    //  EMPTY MEANS "NO INVENTORY WAS DECLARED FOR THIS ITEM", and every
    //  surface draws it that way -- never as zero kilograms, which would be
    //  a claim that the item is empty.
    std::vector<HeldPhase>        phases;
    scalar                        volume  = 0.0;   // the V the fractions apply to [m3]
    std::string                   volumeFrom;      // "sized" | "declared"
    std::string                   basis;           // one sentence: the rule

    bool   present() const { return !phases.empty(); }
    scalar total() const
    {
        scalar s = 0.0;
        for (const auto& p : phases) s += p.mass;
        return s;
    }
    std::map<std::string, scalar> massOf() const
    {
        std::map<std::string, scalar> m;
        for (const auto& p : phases)
            for (const auto& [c, kg] : p.massOf) m[c] += kg;
        return m;
    }
};

//  WHAT FLOWS WHERE IN A DESIGNED SHELL-AND-TUBE EXCHANGER (2026-10-07,
//  DEV.md 4c C51).  The Kern design route (`ShellTubeHX`, `design {}`)
//  decides which fluid is in the tubes and which in the shell, which side is
//  a utility and which a process stream, whether a side condenses, and
//  whether a film was COMPUTED or DECLARED -- and until this record it said
//  so only inside the prose of its `basis`, so a datasheet that wanted to
//  draw the tube side had either to parse a sentence or to re-derive the
//  decision from the case.  Both would be a second home.  The sizer fills
//  this, the sheet writer prints it as an `exchanger {}` block, and nothing
//  else reads it: it is NOT emitted in the result JSON (the golden
//  `equipment` kind pins sizes and the basis, and none of those moved).
//  EMPTY (`present()` false) on every item but a Kern design, so every other
//  sheet is character-for-character what it was.
struct ExchangerSide
{
    std::string role;          // process | utility | hot | cold
    std::string inlet;         // the flowsheet stream entering this side
    std::string outlet;        //   ... and leaving it (empty for a utility)
    std::string utility;       // the utility record (empty for a process side)
    std::string regime;        // gas | liquid | condensing | boils | condenses
                               // | filmCondensation | nucleateBoiling | flowBoiling (a
                               // column's condenser / reboiler, C124)
    std::string film;          // computed | declared
    std::string correlation;   // the film correlation's word, empty if declared
    scalar      Tin  = -1.0;   // [K] a UTILITY side's supply, from its record;
    scalar      Tout = -1.0;   //     its return.  < 0: not written (a process
                               //     side's temperatures are on its ports)
};

struct ExchangerService
{
    ExchangerSide            tube;
    ExchangerSide            shell;
    std::string              tubePattern;   // square | triangular
    std::string              controlling;   // tube-side | shell-side | wall:
                                            // the largest CLEAN resistance
    //  PROVENANCE OF THE SIZING KEYS, as keys and never as second values (the
    //  `assumed` rule): what the CASE declared, what was read from the rating
    //  UNIT, what was read from a data RECORD.  Every other key of the item's
    //  `sizing {}` is the sizer's own result.
    std::vector<std::string> declared;
    std::vector<std::string> fromUnit;
    std::vector<std::string> fromRecord;

    bool present() const { return !tube.role.empty(); }
};

//  WHAT A RELIEF DEVICE WAS SIZED FOR (2026-10-11, DEV.md 4c C62).  The
//  `reliefValve` sizer evaluates every DECLARED credible scenario and sizes
//  the device on the one needing the largest area.  Every NUMBER of every
//  scenario is a `values` entry under the scenario's key prefix (so the golden
//  `equipment` kind pins it); what is here are the WORDS a number cannot
//  carry -- which scenario, which stream, which phase, which flow regime, which
//  one governs -- and the sheet writer prints them as a
//  `relief {}` block.  Sheet-only, like `ExchangerService`: not emitted in the
//  result JSON.  EMPTY (`present()` false) on every item but a relief device.
struct ReliefScenario
{
    std::string prefix;      // the `values` key prefix: `blocked_<stream>`, `fire`
    std::string scenario;    // blockedOutlet | fire
    std::string stream;      // the relieved stream, or the liquid that boils
    std::string phase;       // vapour | liquid  (what passes the device)
    std::string regime;      // critical | subcritical | liquid
    //  GOVERNS | sized | notCause (computed: it cannot reach the set pressure)
    //  | opens (it opens the valve and cannot accumulate) | notSized (a cause
    //  this sizer has no method for, said with its reason).
    std::string status;
    //  One sentence a number cannot carry: the hypothesis of the row, or what
    //  its number is not.  Empty when there is nothing to add.
    std::string note;
    //  What the row's area is when it is not THE area (C645): `lower` -- the
    //  liquid equation on a liquid that flashes in the valve; `upper` -- a load
    //  whose credits are printed and not taken; empty otherwise.
    std::string bound;
    //  The row's four numbers, as `values` publishes them under `prefix`.
    scalar      W_kg_h = 0.0, P1_Pa = 0.0, T1_K = 0.0, A_mm2 = 0.0;
};

//  A cause of the family that has NO row of its own on this valve (C645): the
//  designer ruled it out (`notCredible`, with a reason), nobody declared it
//  (`NOT DECLARED`), or its load equation cannot be written for this item
//  (`does not apply`).  Listed so that a cause left off is visible.
struct ReliefAbsence
{
    std::string scenario;
    std::string status;
    std::string reason;
};

struct ReliefService
{
    std::string                 protects;    // the protected item's id
    std::string                 side;        // tube | shell, on an exchanger with two design pressures
    scalar                      Pset_g = 0.0;// [Pa] gauge
    std::vector<ReliefScenario> scenarios;
    std::vector<ReliefAbsence>  absent;
    std::string                 governing;   // the governing scenario's prefix
    std::string                 caveat;      // what the governing claim leaves open; empty when nothing

    bool present() const { return !protects.empty(); }
};

//  WHAT A COMPRESSOR WAS DESIGNED AS (2026-11-18, DEV.md 4c C440 gap 4).  The
//  `compressor` sizer's detailed route (a `design {}` block in the entry's
//  designRules) selects a machine, splits the duty into stages with
//  intercooling and sizes the driver.  Every NUMBER is a `values` entry under
//  the prefixes below (so the golden `equipment` kind pins it); what is here
//  are the WORDS a number cannot carry -- which machine, chosen how, by which
//  chart cell, and which defaulted input came from which page.  Sheet-only,
//  like `ReliefService`: not emitted in the result JSON.  EMPTY (`present()`
//  false) on every compressor sized by the power-only route, which is every
//  compressor that existed before this record.
struct CompressorService
{
    std::string              machine;        // centrifugal | axial | reciprocating | screw
    std::string              machineBy;      // selected | declared
    std::string              selection;      // the chart cell, or the declaration, in words
    std::string              driver;         // electricMotor
    int                      stages = 0;     // compression stages (sections between intercoolers)
    int                      intercoolers = 0;
    std::string              stagesBy;       // limit | declared
    std::string              limiting;       // what set the stage count
    //  A defaulted input and the page it was read at, one per input the case
    //  did not declare.
    struct Source { std::string key; std::string text; };
    std::vector<Source>      sources;
    //  Declared inputs, as KEYS (the `declared` rule of ExchangerService).
    std::vector<std::string> declared;
    //  Limits of the method that apply to THIS design, said once.
    std::vector<std::string> notes;
    //  THE MACHINE CHART THE SELECTION READ (C510): the region rectangles of
    //  Brown 2005 Fig 1-2 (p.3) and the duty point they were asked about, so a
    //  reader of the sheet draws the SAME chart without a second copy of the
    //  corners.  Words and numbers of the `compressor {}` block only: no
    //  `sizing {}` value is added, so no golden row moves.
    struct ChartRegion
    {
        std::string name, cell;          // machine, the figure's own label
        scalar Qmin = 0, Qmax = 0;       // inlet actual flow [cfm]
        scalar rMin = 0;                 // lower ratio edge
        scalar rMaxLeft = 0, rMaxRight = 0;   // upper ratio edge at Qmin and Qmax
    };
    std::vector<ChartRegion> chart;
    scalar                   inletCfm = 0;       // the duty's actual inlet flow [cfm]
    scalar                   overallRatio = 0;   // P_out / P_in

    bool present() const { return !machine.empty(); }
};

// Geometric / mechanical sizing of a single piece of equipment, as
// produced by the SizingPass (vessel diameter, height, wall thickness,
// heat exchanger area, etc.).  Named `EquipmentSizing` rather than
// `Dimensions` because the latter is a physical-dimensions tag in
// Choupo (mass / length / time / temperature / amount exponents).
struct EquipmentSizing
{
    std::string                                  unitName;
    std::string                                  equipmentType;
    std::string                                  material;

    //  WHICH PHYSICAL ITEM OF THAT UNIT THIS IS (2026-09-07).  The
    //  constitution is explicit that a flowsheet unit is a MATHEMATICAL
    //  operation while design equipment is a PHYSICAL object, and that one
    //  unit may realise MANY items: a distillation column is a shell, a tray
    //  stack, a condenser, a reboiler and a reflux drum.  Until the column
    //  gained a sizer every implemented unit realised exactly one, so the
    //  unit's name identified the item and nothing needed this field.
    //
    //  EMPTY MEANS "THIS UNIT REALISES ONE ITEM", and that is not a
    //  placeholder: it is what every sizer but `ColumnSize` reports, and it
    //  keeps `itemId()` equal to the unit name, so every surface a one-item
    //  unit reaches is character-for-character what it was before this field
    //  existed.  A tag is written only where there is genuinely a choice to
    //  record.
    std::string                                  equipmentTag;

    //  THE IDENTITY OF THE ITEM, and the ONE home for how it is formed.
    //  `result.sizings` and `result.costs` are keyed on it, the result JSON
    //  publishes it, and the golden `equipment` kind names it -- so the day a
    //  unit yields five items, five rows can be told apart without any reader
    //  inventing a rule of its own.
    //
    //  NOBODY SPLITS IT.  A reader that wants the owning unit reads
    //  `unitName`, and a reader that wants the item reads `equipmentTag`;
    //  both travel as data on this record.  Recovering either by cutting this
    //  string at the separator would be the name identity this project bans
    //  for the sector and bans here for the same reason.
    std::string itemId() const
    {
        return equipmentTag.empty() ? unitName : unitName + "/" + equipmentTag;
    }

    //  WOULD `unit` HAVE MINTED `id`?  The inverse of `itemId()`, kept beside
    //  it so the id's shape has one home: a reader holding only an id and the
    //  name of a unit whose sizer REFUSED (so no record exists to ask) can
    //  tell whether the id was one of that unit's items -- the unit's own
    //  name, or `unit/<tag>` (C79, the plot plan).
    static bool isItemOf(const std::string& id, const std::string& unit)
    {
        return id == unit
            || (id.size() > unit.size() && id.compare(0, unit.size(), unit) == 0
                && id[unit.size()] == '/');
    }

    //  THE SIZE, AND THE UNIT IT IS IN.  Write through `set()`; never touch
    //  the two maps directly.
    //
    //  WHY THE UNIT IS CARRIED AND NOT REMEMBERED.  This was a bare
    //  `map<std::string, scalar>` whose comment listed the keys and whose
    //  units lived in TWO places, neither of them readable by a machine: a
    //  `//` comment beside each sizer's local variable, and a hand-written
    //  table four call-frames away inside the pass that PRINTS the table
    //  (`V_R [m3]`, `A [m2]`, `t_wall * 1000` for mm, `weight` in kg).  A
    //  sizer that invents a key the printing table does not know emits it
    //  with no unit at all, and nothing notices.
    //
    //  Worse than a missing unit: the values are NOT all canonical SI, and
    //  nothing said so.  `power` and `Q_kW` are kW, `pressureDesign` is bar,
    //  `design_targetSize_um` is micrometres, `design_wheelSpeed_rpm` is rpm
    //  -- and six keys carry their unit inside the KEY NAME, which is the
    //  name identity this project bans for the sector and bans here for the
    //  same reason.  A student reading `power 145.2` off a specification
    //  sheet takes it for watts.
    //
    //  So the unit is DECLARED WHERE THE VALUE IS COMPUTED -- the one place
    //  that knows it -- and travels with it.  This is OpenFOAM's rule for a
    //  field file, which carries its own `dimensions` entry so that adding a
    //  field touches no reader: an object that describes itself needs no
    //  external table, and an external table is a second home.
    //
    //  The unit is a NAMED UNIT (`m3`, `kW`, `bar`), the form Choupo's dict
    //  grammar recommends and a reader wants, not the `[M L T Theta N]`
    //  exponent vector -- which the grammar also accepts, in a DIFFERENT
    //  slot (before the value), and which would read as noise on a sheet a
    //  student hands in.  A dimensionless value declares `-`.
    //
    //  NOTHING IS CONVERTED.  Each value declares the unit it is ACTUALLY
    //  in.  Rebasing the map on SI would move numbers in every golden that
    //  pins them, which is a scientific change riding on a formatting one.
    std::map<std::string, scalar>                values;
    std::map<std::string, std::string>           units;

    //  The ONE door.  Two maps that must agree can only stay in agreement if
    //  a single call writes both; a caller that reaches past this into
    //  `values` leaves a value the sheet writer will refuse by name.
    void set(const std::string& key, scalar value, const std::string& unit)
    {
        values[key] = value;
        units[key]  = unit;
    }

    //  The declared unit, or the empty string when the key carries none.
    //  Readers that must not invent one ask HERE and refuse on empty; a
    //  reader that returned a plausible default would be the printing table
    //  again, one indirection further away.
    std::string unitOf(const std::string& key) const
    {
        auto it = units.find(key);
        return it == units.end() ? std::string() : it->second;
    }

    //  A DECLARED PRICE THE COSTING MODEL READS (2026-09-26).  A catalyst
    //  charge is priced from a unit price the CASE declares (`designRules {
    //  catalystPrice ...; }`), and that number belongs to neither map above:
    //  it is not a SIZE -- `values` carry a physical dimension the dict
    //  grammar can spell, and money is not one (there is no `EUR/kg` in
    //  `core/Units.cpp`, and inventing a currency dimension to fit a table is
    //  the wrong end of the problem) -- and it is not a `CostBreakdown::
    //  factors` entry, because a factor is what the MODEL computed and this
    //  is what the AUTHOR declared.  It is carried here, keyed by the
    //  designRules word it came from, in the costing currency the run
    //  totals in, and the costing model that consumes it publishes it under
    //  the same word in its `factors` so the provenance line and the sheet's
    //  cost block show the number that priced the item.  It is NOT emitted
    //  under the result JSON's `equipment.values` (which the golden
    //  `equipment` kind pins as sizes) -- a declaration reaching the output
    //  is pinned, if at all, through the cost total it produces.
    std::map<std::string, scalar>                costInputs;

    //  A DECLARED WORD THE COSTING MODEL READS (2026-10-05, DEV.md 4c C38
    //  item 1).  The tray stack is priced by its material CLASS (Turton's
    //  F_BM: carbon steel, stainless steel, nickel alloy), and the class is a
    //  word the case declares (`trayMaterial` in the column's designRules) --
    //  neither a size nor a number, so it fits neither map above.  Keyed by
    //  the designRules word it came from, exactly as `costInputs` is; the
    //  model that consumes it publishes it as the cost's `material`, so the
    //  costing table and costs.csv show the class that priced the item.  Not
    //  emitted under `equipment.values`.
    std::map<std::string, std::string>           costWords;

    //  WHICH RULE PRODUCED THE SIZE.  `VesselSize` computed exactly this
    //  string in three careful branches ("drum V = Q*tau", "catalyst V =
    //  Q/SV", "volume (author-set)") and then discarded it with `(void)basis`
    //  to silence an unused-variable warning.  The decision that determines
    //  the vessel volume was known to the engine and said nowhere -- and a
    //  volume whose rule is invisible cannot be defended, only reported.
    std::string                                  basis;

    //  THE OWNING SECTOR (empty for a flat case).  Copied from the flattened
    //  topology, which is where the hierarchy is known; the sizing pass does
    //  not parse it out of `unitName`.  The design report groups on it and
    //  the economics report subtotals capital on it, so a plant's cost is
    //  read the way the plant is built.
    std::string                                  sector;

    //  WHICH OF THIS SIZE'S INPUTS THE ENGINE SUPPLIED (2026-09-06).  A
    //  student defending a wall thickness must be able to tell what they
    //  DECLARED from what the sizer assumed, and until now nothing anywhere
    //  said which: `L_over_D`, `corrosionAllow` and `jointEfficiency` were
    //  read with `lookupScalarOrDefault` and the default was indistinguishable
    //  from a declaration on every surface at once.
    //
    //  KEYS, NOT VALUES, and that is deliberate.  A key that IS published
    //  (`L_over_D`) already carries its value in `values` two lines up;
    //  repeating it here would put one number in one file twice, which is the
    //  arity sin this whole slice is about.  A key the sizer CONSUMES without
    //  publishing (`corrosionAllow`, `jointEfficiency`) is named here and
    //  valued in the advisory that announced it -- publishing it as a sizing
    //  value would be new sizing content, which the 2026-09-06 slice excludes.
    //
    //  EMPTY MEANS NOTHING WAS ASSUMED, never "nobody looked": every default
    //  a sizer takes goes through `designDefault::valueOr`, which is the one
    //  call that records it.
    std::vector<std::string>                     assumed;

    //  THE BOUNDARY STREAM A STORAGE ITEM IS ATTACHED TO (2026-10-07, DEV.md
    //  4c C44 slice 2).  A storage tank is not a flowsheet unit -- nothing in
    //  the topology solves it -- yet it is equipment the plant buys, sized
    //  from a stream the flowsheet does carry.  Vitor ruled it a postDict
    //  item attached to that stream.  EMPTY for every item a unit realises,
    //  so no existing surface changes.
    std::string                                  stream;

    //  WHAT THE ITEM HOLDS while the plant runs (2026-10-07, DEV.md 4c C44
    //  slice 3).  Empty when the case declared no inventory for it, and
    //  every surface then says "not declared" -- never zero kilograms.
    ItemInventory                                inventory;

    //  WHAT FLOWS ON EACH SIDE, for a DESIGNED exchanger only (2026-10-07,
    //  DEV.md 4c C51; see `ExchangerService` above).  Sheet-only.
    ExchangerService                             exchanger;

    //  WHAT A RELIEF DEVICE WAS SIZED FOR (2026-10-11, DEV.md 4c C62; see
    //  `ReliefService` above).  Sheet-only.
    ReliefService                                relief;

    //  WHAT A COMPRESSOR WAS DESIGNED AS (2026-11-18, DEV.md 4c C440 gap 4;
    //  see `CompressorService` above).  Sheet-only.
    CompressorService                            compressor;

    //  AN ITEM OUTSIDE THE COSTING SCOPE, AND WHY (2026-10-11, DEV.md 4c C62).
    //  EMPTY on every item the costing pass prices -- which is every item
    //  that existed before this field -- so nothing they reach changes.
    //  NON-EMPTY means the item is sized and is deliberately NOT priced, and
    //  the sentence says why: the costing pass lists it under its own heading
    //  and does NOT count it as a failure, so a total that never claimed to
    //  include it does not read INCOMPLETE because of it.  This is not the
    //  tray stack's refusal: an item the costing model COULD price but lacks
    //  a declared input for is refused and makes the total INCOMPLETE; an
    //  item no cost correlation in this engine covers at all (a relief valve)
    //  is said to be outside the scope, once, by the sizer that knows it.
    std::string                                  notCostedBecause;

    //  AN ITEM THE PLOT PLAN DOES NOT PLACE, AND WHY (2026-11-02, DEV.md 4c
    //  C195).  A process machine of a solid-dose suite (a mill, a tablet
    //  press) STANDS IN A ROOM of the building; the room is what the plot
    //  plan places, and the machine is neither an unplaced item nor an
    //  internal one of another.  NON-EMPTY means the layout skips the item
    //  everywhere (placeable list, unplaced count, pipe endpoints) and its
    //  unit keeps the role it had without the sizing -- a `mixer` that is
    //  a junction on the pipe rack stays one.  EMPTY on every other item, so
    //  nothing that existed before this field changes.
    std::string                                  notPlacedBecause;

    //  THE ITEMS WHOSE PRESSURE SHELL THIS ITEM IS (2026-10-12, DEV.md 4c
    //  C69).  A multibed converter is ONE pressure vessel holding the beds
    //  and the interbed exchangers; its `converterShell` item lists here the
    //  members' own shells it takes over, and the sizing pass then marks each
    //  of them NOT costed (`notCostedBecause`, naming this item) -- a member
    //  shell inside a pressure vessel is an internal basket, not a second
    //  pressure vessel.  EMPTY on every other item, so nothing they reach
    //  changes.
    std::vector<std::string>                     encloses;

    //  THE PLANT TAG (2026-11-03, DEV.md 4c C203/C210, slice S1 of
    //  `docs/design/the-plant-document-set.md`): `P-101A`, the name a student
    //  calls this item in the PFD, the equipment list, the cost table and the
    //  P&ID.  NOT `equipmentTag`, which is the legacy word for WHICH ITEM OF A
    //  UNIT this is (`shell`, `train1`) and is part of `itemId()`; the two
    //  coexist and are never mixed -- hence `tagNo` in code, `tag` on every
    //  surface a reader opens.
    //
    //  Stamped ONCE by `equipmentTags::assign` (sizing/EquipmentTag.H), the
    //  ONE home of the rule and of the kind-letter table.  Empty only before
    //  that call.  `tagBy` says whether the rule generated it or the CASE
    //  declared it (`declaredTag`, read from the postDict entry's `tag` /
    //  `itemTags`); a declared tag wins and is announced.
    std::string                                  tagNo;
    std::string                                  tagBy;          // generated | declared
    std::string                                  declaredTag;    // the entry's own word, pre-assignment

    //  WHAT THE TAG RULE NEEDS AND NO OTHER FACT SUPPLIES.  `machineKind` is
    //  the `kind` of a `ratedMachine` (volumeRate is a pump, the others are
    //  process machines): the sizer's equipmentType is `ratedMachine` for
    //  both, and a letter chosen from the unit's NAME would be name identity.
    //  `installed` is how many machines this item stands for in parallel
    //  (running + the declared spares), 1 where the sizer says nothing.
    //  `ordinal` is the order the item entered `result.sizings`, so the tag
    //  numbers by declaration order and not by the map's alphabetical one.
    std::string                                  machineKind;
    std::string                                  sizerType;      // the postDict entry's `type` word (the sizer that made it)
    int                                          installed = 1;
    int                                          ordinal   = 0;

    //  ONE OF N IDENTICAL PARALLEL ITEMS (a train of a trained plant, one of
    //  a tank bank): `parallelOf` > 1 and `parallelIndex` 1..N.  The tag rule
    //  gives the N items ONE number and the letters A, B, ... (Turton's
    //  "parallel units"); 0 on every item that stands alone.
    int                                          parallelIndex = 0;
    int                                          parallelOf    = 0;
    std::string                                  parallelGroup;  // which family of parallel items (a header role); empty where one family

    void assume(const std::string& key)
    {
        for (const auto& k : assumed) if (k == key) return;
        assumed.push_back(key);
    }
};

//  THE INSTALLED SIZE OF A BATCH MACHINE (2026-11-13, DEV.md 4c C389 (4),
//  PH-06): ONE reader for every consumer.  A `ratedMachine` of kind
//  `batchVolume` publishes the size bought (`V_installed`, the declared
//  `nominalVolume`) beside the batch plan's requirement; a scaled quote and
//  the plan's JSON stage record read it here, never from the rating block
//  and never from a copy.  Null where the unit has no such machine.
inline const EquipmentSizing* installedBatchMachine(
    const std::map<std::string, EquipmentSizing>& sizings, const std::string& unit)
{
    const auto it = sizings.find(unit);
    if (it == sizings.end()) return nullptr;
    const EquipmentSizing& s = it->second;
    return (s.equipmentType == "ratedMachine" && s.machineKind == "batchVolume"
            && s.values.count("V_installed")) ? &s : nullptr;
}

// Energy wire.  A direct scalar coupling from one unit's
// `energyOutputs` declaration to another's `energyInputs`: shaft power
// from a turbine to a compressor, heat from a furnace to a heater, etc.
// Just-wiring (Option C of the energy-streams design discussion): no new
// stream type, no new solver, no polymorphism on ProcessStream.  Before
// the consumer's solve(), Flowsheet evaluates the producer's `expression`
// against the producer's operation + KPIs and writes the resulting scalar
// into the consumer's operation block at the `target` key.  The kind
// (work / heat) is validated to match on both ends.
struct EnergyWire
{
    std::string fromUnit;     // producer unit name
    std::string fromPort;     // matches a producer's energyOutputs.name
    std::string toUnit;       // consumer unit name
    std::string toTarget;     // operation-block key receiving the value
    std::string kind;         // "work" or "heat"
    scalar      value = 0.0;  // resolved scalar [W] (canonical SI)
    std::string arrangement;  // heat only: counterCurrent | coCurrent; empty: not declared
};

struct CostBreakdown
{
    std::string                                  unitName;

    //  THE ITEM THIS PRICES, copied from the sizing that was priced -- never
    //  re-derived here.  Empty for a unit that realises one item, exactly as
    //  on `EquipmentSizing`, so a one-item unit's cost record is unchanged.
    std::string                                  equipmentTag;
    scalar                                       purchasedCost   = 0.0;  // C_p   [€]
    scalar                                       bareModuleCost  = 0.0;  // C_BM  [€]
    scalar                                       totalModuleCost = 0.0;  // C_TM  [€]
    std::map<std::string, scalar>                factors;                 // F_M, F_P,...
    std::string                                  currency = "EUR_2026";

    //  THE PROVENANCE OF THIS NUMBER, so the table can be defended from
    //  itself.  A costing line printing `F_M 3.05` and `C_TM 166653` gives a
    //  student two numbers and no way to answer "where did that come from?":
    //  the correlation, its size driver, the price index, the currency rate
    //  and the module factors are five decisions hiding behind one total.
    //  They are all already computed here; these three fields are what was
    //  missing to SAY them.
    std::string                                  sizeKey;      // "V_R", "A", ...
    std::string                                  correlation;  // "log-quadratic" | "power-law"
    std::string                                  material;     // the record F_M came from

    //  THE OWNING SECTOR, COPIED FROM THE SIZING (empty for a flat case).
    //  Capital is what a sector IS, to anyone deciding where a plant's money
    //  goes, so the cost record carries the same hierarchy the sizing does --
    //  from the same single origin, never re-derived from the unit's name.
    std::string                                  sector;

    //  A DECLARED QUOTE'S WORDS (DEV.md 4c C98, `costing/DeclaredQuote`).
    //  Empty on every record a correlation priced, so nothing that predates
    //  the quotes reads, prints or emits them.  The numbers of a quote ride
    //  in `factors` like every other row's; these are the declaration's
    //  WORDS, which a reader defends the number with and which fit no map of
    //  scalars: where the number comes from, why it is this plant's, whether
    //  it is an installed or a purchased price, whether it is a machine or a
    //  facility, and (purchased only) where its installation factor comes
    //  from.
    std::string                                  quoteSource;
    std::string                                  quoteReason;
    std::string                                  quoteBasis;         // installed | purchased
    std::string                                  quoteKind;          // equipment | facility
    std::string                                  quoteFactorSource;  // purchased only
    //  A quote SCALED with its stage's size from the batch plan (DEV.md 4c
    //  C99): the stage it read and the exponent's source.  Empty on every
    //  quote that does not scale.
    std::string                                  quoteScaleStage;
    std::string                                  quoteExponentSource;
    //  Non-empty when the size scaled on is the INSTALLED one of this unit's
    //  `ratedMachine` (C389 (4), PH-06), not the stage's planned size.
    std::string                                  quoteScaleInstalledBy;
};

// One row of the utility-allocation summary: a unit's heat duty (or a
// column reboiler / condenser port) sized to a plant utility by temperature
// level, OR flagged carried (a physical utility stream / a heat-link).
// Computed once by allocateUtilities() and surfaced BOTH in the
// utilityAllocation report AND the result JSON, so the GUI can show "which
// utility, how much, how much €" right next to the duty.
struct UtilityAllocation
{
    std::string unit;
    std::string port;        // "reboiler" / "condenser" / "" (generic duty)
    std::string zone;        // a zoned condenser's zone name (C539); else ""
    std::string tier;        // "heating" / "cooling"
    std::string utility;     // catalogue name, or "(carried: ...)" / "(none adequate)"
    scalar      duty_kW = 0.0;
    scalar      T       = 0.0;   // process temperature [K] (-1 if unknown)
    scalar      kg_s    = 0.0;
    scalar      MW      = 0.0;
    scalar      eur_h   = 0.0;
    bool        allocated = false;
    //  A duty that is NOT allocated is one of TWO things, and until 2026-09-03
    //  the record could not say which: CARRIED (met by the unit's own process
    //  streams, a utility stream on its topology, or a heat-link -- nothing to
    //  buy) or UNSERVED (no catalogue utility can meet it).  The `utility`
    //  prose said so ("(carried: ...)" vs "(none adequate)"), but prose is not
    //  a field a reader may test, so the golden format pinned both as
    //  `unserved` and heatExchanger01 stood for a month as 93.79 kW of
    //  UNSERVED HEATING.  `carried` is the typed fact; `allocated` stays.
    bool        carried   = false;
    bool        declared  = false;   // the FLOWSHEET named the utility (not the temperature pick)
};

//  A ZONED CONDENSER'S ROWS IN PLACE OF THE COLUMN'S ONE (C539).  `zoneRows`
//  carry (unit, port, zone); each (unit, port) group replaces the row of that
//  unit and port, where it stood.  A CARRIED row (a heat-link) is left: the
//  heat is not bought, whatever the sizing declares.
inline void applyZoneAllocation(std::vector<UtilityAllocation>& rows,
                         const std::vector<UtilityAllocation>& zoneRows)
{
    if (zoneRows.empty()) return;
    std::vector<UtilityAllocation> out;
    for (const auto& r : rows)
    {
        bool zoned = false;
        if (r.zone.empty() && !r.carried)
            for (const auto& z : zoneRows)
                if (z.unit == r.unit && z.port == r.port)
                {
                    out.push_back(z);
                    zoned = true;
                }
        if (!zoned) out.push_back(r);
    }
    rows = std::move(out);
}

// Per-component thermo COVERAGE: which capabilities the loaded component data
// actually provides, so the GUI can show whether each component is
// flowsheet-ready or a gap (e.g. a Joback estimate with no Antoine cannot do
// VLE).  `nonvolatile` solutes legitimately have no Psat (treated as K=0).
struct ComponentCoverage
{
    std::string name;
    bool criticals   = false;   // Tc, Pc (EoS / corresponding states)
    bool psat        = false;   // vapour pressure (Antoine) -> VLE / flash
    bool vliq        = false;   // liquid molar volume -> pump / density
    bool cpIdealGas  = false;   // ideal-gas Cp -> energy balances
    bool gibbs       = false;   // formation data -> Gibbs reactor
    bool nonvolatile = false;   // a dissolved solute (no Psat by design)
};

// Model-boundary audit finding: one internal stream whose producer and
// consumer use different thermo models.  `H` is the conserved truth, `T` the
// model-dependent readout; this carries the enthalpy the two models disagree
// about at the stream's (T,P,z), so the GUI can show it next to the boundary.
// `refused` = a speciation change (electrolyte <-> molecular) where a single
// dH would lie (no common composition basis), so no number is computed.
struct ModelBoundaryFinding
{
    std::string stream;
    std::string producer;
    std::string consumer;
    scalar      dH_kJ_per_mol = 0.0;
    scalar      dH_kW         = 0.0;
    scalar      implied_dT_K  = 0.0;
    bool        refused       = false;
    std::string reason;          // populated when refused
};

// THE PER-UNIT ENERGY CLOSURE, with the model-boundary step kept SEPARATE
// from the imbalance it explains (ruling 2026-08-09).
//
// Three quantities, never collapsed into one:
//   (a) `raw_kW`        the physical imbalance BEFORE any model-boundary
//                       accounting -- dH over the unit's process streams,
//                       priced in the REPORT's package, minus the unit's
//                       declared energy items;
//   (b) `step_kW`       the enthalpy STEP attributed to an identified
//                       model/basis transition, computed INDEPENDENTLY of
//                       the unit that provoked it;
//   (c) `remaining_kW`  what is still unexplained once (b) is credited.
//
// `status` says what happened to the boundary, in one word a reader can
// sort on: `none` (no declared per-unit world -- (b) is 0 and (c) == (a)),
// `accounted` (a declared world whose step reproduced (a) within the
// declared criteria), `unconfirmed` (a declared world whose step did NOT
// reproduce (a) -- NOT credited), `refused` (a transition the doctrine
// forbids pricing: a speciation or datum flip), `ambiguous` (more than one
// declaration answers to the unit's name), `unavailable` (the auditor could
// not reach the case's declared thermo at all).  Only `accounted` credits
// the step; every other value leaves (c) == (a) and the RED alarm standing.
struct EnergyClosureRecord
{
    std::string unit;
    std::string status = "none";
    std::string reason;              // populated unless status == accounted

    // Both sides of the boundary, BY THEIR DECLARED MODEL NAMES, plus the
    // rule that authorises the transition and the step's sign / units /
    // magnitude.  An entry that cannot name all of these is not an entry.
    std::string upstreamWorld;
    std::string downstreamWorld;
    std::string rule;
    std::string sign;                // "+" | "-" | "0"
    std::string units = "kW";
    scalar      magnitude = 0.0;     // |step_kW|

    scalar raw_kW       = 0.0;       // (a)
    scalar step_kW      = 0.0;       // (b)
    scalar remaining_kW = 0.0;       // (c)

    // The verdict machinery: solver/Convergence.H's ONE normalization.
    scalar      normResidual = 0.0;
    std::string criterion;
    std::string detail;              // per-stream steps, ';' separated

    //  CLOSURE BY CONSTRUCTION (DEV.md 4c C174).  Set when the unit computed
    //  one of its own energy terms AS THE REMAINDER of this very balance
    //  (result/ClosureVariable.H): its `remaining_kW` is then zero for any
    //  value of its other terms, and the row is NOT evidence.  Empty = no
    //  closure variable.  `constructionStatus` is the second route's word:
    //  `verified` (the unit's other equation agrees) or `notVerified`.
    std::string closureVariable;
    std::string constructionStatus;
};

// One row of the discounted-cash-flow (DCF) appraisal table -- the classic
// year-by-year income / cash-flow statement (Perry / Turton §10).  Year 0 is
// construction (the investment outflow); years 1..N are operating years.  All
// monetary fields in the report currency (EUR); discount factor dimensionless,
// discounted cash flow in EUR.  Published by EconomicsPass so the GUI / an
// outer driver can read the FULL table, not just the headline scalars.
//  Years run t = 1-Nc .. N: t <= 0 are the Nc construction years (t = 0 is
//  the END of construction, the start-up instant), t = 1..N the operating
//  years (DEV.md 4c C63).  With a one-year construction the rows are
//  t = 0..N, as they always were.
struct CashFlowYear
{
    int    year             = 0;    // t = 1-Nc .. N
    scalar investment       = 0.0;  // capital outflow (construction years: FCI
                                    // fraction; t = 0 also WC), <0
    scalar productionFraction = 1.0; // p_t of the ramp-up (0 in construction)
    scalar revenue          = 0.0;  // R_t = p_t R
    scalar operatingCost    = 0.0;  // COM_d_t (depreciation NOT included)
    scalar startupCost      = 0.0;  // start-up cost, expensed in year 1 only
    scalar depreciation     = 0.0;  // d_t (straight line)
    scalar taxableIncome    = 0.0;  // R_t - COM_d_t - startup_t - d
    scalar tax              = 0.0;  // tau * taxableIncome
    scalar afterTaxProfit   = 0.0;  // (R - COM_d - d)(1-tau)
    scalar cashFlow         = 0.0;  // CF_t (after-tax profit + d, + WC/salvage at N)
    scalar land             = 0.0;  // the land (C82): -cost at the start of
                                    // construction, +cost (recovered) at N;
                                    // written only when a land price is declared
    scalar royalty          = 0.0;  // the royalty (E5b): a cost of the year,
                                    // inside the declared patent window only;
                                    // written only when a royalty is declared
    scalar discountFactor   = 0.0;  // 1/(1+i)^t
    scalar discountedCF     = 0.0;  // CF_t * discountFactor
    scalar cumulativeDCF    = 0.0;  // running sum of discountedCF
};

// THE WORKING CAPITAL BUILT UP FROM WHAT THE PLANT HOLDS AND OWES (2026-10-07,
// DEV.md 4c C44 slice 4).  Present only when the case declares the
// componentised model (`workingCapital { ... }` in the economics block);
// absent, the working capital stays the one fraction of FCI it always was.
//
//   gross (current assets)  = raw-material stock + process inventory
//                           + product stock + receivables + minimum cash
//   net                     = gross - payables (current liabilities)
//
// Every term is a declared number of DAYS times a flow the run computed, or
// a held mass the sizing pass computed times a unit cost the run computed.
struct WorkingCapitalLine
{
    std::string key;           // stable word: rawMaterialStock, receivables, ...
    std::string label;         // what a reader is told
    scalar      value = 0.0;   // EUR
    std::string rule;          // the arithmetic, in one line
};

struct WorkingCapitalBuildUp
{
    bool                            present = false;
    std::vector<WorkingCapitalLine> assets;        // the current assets
    std::vector<WorkingCapitalLine> liabilities;   // the current liabilities
    scalar                          gross = 0.0;   // sum of assets
    scalar                          net   = 0.0;   // gross - liabilities
    scalar                          fractionRule = 0.0;     // the old figure
    scalar                          fractionUsed = 0.0;     // its fraction
    scalar                          productionCostPerKg = 0.0;   // EUR/kg product
};

// ONE ROW OF THE ONE-AT-A-TIME ECONOMIC SENSITIVITY (2026-10-12, DEV.md 4c
// C68; published on the result 2026-10-17 so the GUI's tornado DRAWS the
// engine's rows instead of parsing a console table or a CSV).  Exactly the
// columns of reports/economics/sensitivity.csv, in the same (tornado) order.
// The two NPVs are also `kpis.economics.sens_<kpiKey>_NPV_low/_high` and the
// two input values `..._value_low/_high`, which the golden `kpi` kind pins;
// this record carries the WORDS (input, mode, unit, sign flip) a reader draws.
struct EconomicSensitivityRow
{
    std::string input;              // as declared: FCI, price.H2Feed, ...
    std::string kpiKey;             // the `sens_<kpiKey>_...` KPI stem
    std::string mode;               // "relative" | "absolute"
    bool        fromBand = false;   // FCI { relative accuracyBand; }
    scalar      declaredLow = 0.0, declaredHigh = 0.0;   // as declared
    std::string unit;               // of the input's VALUE
    scalar      baseValue = 0.0, valueLow = 0.0, valueHigh = 0.0;
    scalar      NPV_low = 0.0, NPV_high = 0.0;
    scalar      NPVswing = 0.0;     // |NPV_high - NPV_low|, the sort key
    std::string NPVsignFlip;        // "" | "low" | "high" | "both"
    //  THE EQUITY NPV at each end (G4), carried only when the case declares
    //  `financing {}`; the sort key stays the PROJECT NPV's swing.
    scalar      equityNPV_low = 0.0, equityNPV_high = 0.0;
};

// ONE PRICE BREAK-EVEN (2026-11-13): the price of one priced stream at which
// the base appraisal's NPV is zero, every other price held (`breakEven {
// price ( <stream> ); }` of the economics block).  Present only when the
// case declares the key; the engine's numbers, the GUI draws them.
struct EconomicBreakEvenPrice
{
    std::string stream;             // a stream constant/economics prices
    std::string role;               // "product" | "rawMaterial"
    scalar      declared  = 0.0;    // the case's price, currency per kg
    scalar      breakEven = 0.0;    // currency per kg at which NPV = 0
};

// WHERE ONE PRICE CAME FROM (C389, PR-07, 2026-11-18): every price the
// economics pass reads from constant/economics, beside its origin -- the
// citation the case's `provenance { origin; }` carries, the year it is
// priced in, and the KIND of number it is (`published`: a price a source
// publishes; `quote`: a quotation the case declares; `assumption`: a figure
// the case states without a source for the number).  Published beside the
// price in the console, reports/economics/prices.csv and the result.
struct EconomicPriceOrigin
{
    std::string name;               // a stream, or "labourRate"
    std::string role;               // "product" | "rawMaterial" | "labour"
    scalar      price = 0.0;        // the value the pass used
    std::string unit;               // EUR/kg | EUR/h
    std::string costYear;           // the year the price is stated for ("" if none)
    std::string kind;               // published | quote | assumption | undeclared
    std::string origin;             // the case's citation, verbatim
};

// THE LOAN AND THE EQUITY CASH FLOW, YEAR BY YEAR (2026-10-20, DEV.md 4c C110
// G4), present only when the case declares `financing {}` in the economics
// block.  One row per year of the PROJECT timeline (t = first..N); the
// project rows (`CashFlowYear`) are untouched -- this is a second view of the
// same plant, never a replacement for the first.
//
//   construction years (t <= 0): the loan DRAWS its share of the capital
//     spent that year; the interest on the balance already drawn is
//     CAPITALISED (added to the balance, no cash moves);
//   operating years (t >= 1): the interest on the balance is PAID and is
//     deductible, the capitalised interest is depreciated with the plant,
//     the principal is repaid (none during the grace years).
struct LoanYear
{
    int    year             = 0;
    scalar draw             = 0.0;  // loan drawn this year (>= 0, cash in)
    scalar interestCapitalised = 0.0; // interest during construction, added to the balance
    scalar interestPaid     = 0.0;  // interest paid (operating years)
    scalar principal        = 0.0;  // principal repaid
    scalar balance          = 0.0;  // loan balance at the END of the year
    scalar idcDepreciation  = 0.0;  // the capitalised interest, depreciated
    scalar taxableIncome    = 0.0;  // the project's, less interest and idcDepreciation
    scalar tax              = 0.0;  // tau x taxableIncome
    scalar cashFlow         = 0.0;  // the EQUITY cash flow of the year
    scalar discountFactor   = 0.0;  // 1/(1+i_e)^t
    scalar discountedCF     = 0.0;
    scalar cumulativeDCF    = 0.0;
};

// THE PLANT'S BOOKS (2026-11-25, DEV.md 4c C524): the same appraisal read as
// the three yearly statements an accountant keeps -- income statement,
// balance sheet, cash-flow statement -- tied together.  Built by
// postProcessing/PlantBooks.cpp from the appraisal's own yearly rows; it adds
// no number to the appraisal and moves none.  Present only with an economics
// pass.  Money in the report currency; years t = first..N as the cash flow.
//  ONE ACCOUNT, ALL YEARS: the unit of every table the books publish (CSV,
//  .ods, JSON, GUI).  `help` is the one-line plain-language definition.
struct BooksRow
{
    std::string         key, label, help;
    std::vector<scalar> values;          // one per year of `PlantBooks::years`
    bool                subtotal = false; // a sum of the rows above it
};
struct PlantBooks
{
    bool   present = false;
    std::string basis;            // project | equity (the appraisal flow the cash ties to)
    std::vector<int>      years;          // t = first..N
    std::vector<BooksRow> income;         // the income statement, accounts down
    std::vector<BooksRow> balance;        // the balance sheet (end of each year)
    std::vector<BooksRow> cash;           // the cash-flow statement
    std::vector<scalar>   totalAssets, totalLiabilities, totalEquity;
    //  THE IDENTITIES, each as the worst relative error over the years.
    scalar balanceError = 0;      // |assets - (liabilities + equity)|
    scalar cashTieError = 0;      // statement flows vs the appraisal's cash flow
    scalar incomeTieError = 0;    // EBIT vs the appraisal's taxable income
    scalar retainedError = 0;     // RE(t) = RE(t-1) + profit - dividends
    scalar ownersError = 0;       // sum of owners' flows = closing cash - paid in + dividends
    scalar worstError = 0;
    int    worstYear = 0;
    std::string worstIdentity;
    scalar closingCash = 0, paidIn = 0, netProfitTotal = 0;
    bool   cashOverdrawn = false; // some year closes with negative cash
};

// Headline economic appraisal scalars + the year-by-year DCF table.  Populated
// by EconomicsPass; mirrors result.kpis["economics"] but typed and complete
// (the table the .ods / .csv DCF spreadsheet is built from).
struct EconomicsSummary
{
    bool                      present       = false;
    scalar                    FCI           = 0.0;   // fixed capital investment
    scalar                    WC            = 0.0;   // working capital
    scalar                    TCI           = 0.0;   // total capital investment
    scalar                    COM_d         = 0.0;   // cost of manufacture (no depr.)
    scalar                    revenue       = 0.0;   // R (annual)
    scalar                    depreciation  = 0.0;   // d_annual (straight line)
    scalar                    NPV           = 0.0;
    scalar                    IRR           = 0.0;   // fraction (NaN if none)
    bool                      haveIRR       = false;
    bool                      irrAmbiguous  = false;
    scalar                    discPayback   = 0.0;   // yr (NaN if never)
    scalar                    simplePayback = 0.0;   // yr (NaN if never)
    scalar                    discountRate  = 0.0;
    scalar                    taxRate       = 0.0;
    //  TAX ON A LOSS (C269): the declared word (`credit` | `none`), the
    //  operating years with a negative taxable income and the credit those
    //  years earned under `credit` (0 under `none`), undiscounted.
    std::string               taxOnLoss     = "credit";
    int                       lossYears     = 0;
    scalar                    taxCreditOnLoss = 0.0;
    int                       projectLife   = 0;
    int                       estimateClass = 4;
    scalar                    accLo         = -30.0; // AACE band low  (%)
    scalar                    accHi         = +50.0; // AACE band high (%)
    std::string               currency      = "EUR";
    std::vector<CashFlowYear> cashFlow;              // rows t = 1-Nc..N
    //  THE START-UP YEARS (C63).  `timelineExtended` is true when the case
    //  declared anything beyond the one-year, full-production timeline; the
    //  writers add the production-fraction and start-up columns ONLY then,
    //  so every other case writes byte-for-byte what it did.
    bool                      timelineExtended    = false;
    int                       constructionPeriod  = 1;
    std::vector<scalar>       capitalSchedule;               // sums to 1
    std::vector<scalar>       rampUp;                        // first op. years
    scalar                    startupCostFraction = 0.0;     // x FCI
    scalar                    startupCost         = 0.0;     // money, year 1
    scalar                    NPV_projectStart    = 0.0;     // NPV/(1+i)^Nc
    //  THE ANNUAL BASIS (2026-11-09, DEV.md 4c C264): the hours every annual
    //  FLOW (raw materials, utilities, revenue) is multiplied by -- H =
    //  streamFactor x 8760 -- and where they came from (`batchPlan`: the
    //  plan's H_eq, `streamFactor fromBatchPlan;`; `declared`: a number in
    //  constant/economics; `default`: the stated 0.90).  Beside them the
    //  utility bill C_UT (also `kpis.economics.C_UT`), so a view that shows a
    //  year's utilities draws the engine's figure instead of multiplying an
    //  hourly one by an hour count of its own.  An ECHO: H is
    //  batchPlan.equivalentHours or the declared factor x 8760, C_UT is pinned.
    scalar                    operatingHours      = 0.0;     // h/yr
    std::string               operatingHoursFrom;            // batchPlan | declared | default
    scalar                    utilityBill         = 0.0;     // C_UT, EUR/yr
    WorkingCapitalBuildUp     workingCapital;        // present only when declared
    //  THE LAND (C82), present only when the case declares a land price.  A
    //  non-depreciable capital outlay of price x area, made at the START of
    //  construction (year `landInvestedAtYear` = -constructionPeriod, CAPCOST's
    //  year 0) and recovered at its purchase value, untaxed, at the end of the
    //  last operating year.  NOT part of TCI (TCI = FCI + WC, as before).
    bool                      landPresent   = false;
    scalar                    landPrice     = 0.0;   // currency per m2
    scalar                    landArea      = 0.0;   // m2
    std::string               landAreaFrom;          // layoutPlot | declared
    scalar                    landCost      = 0.0;   // price x area
    int                       landInvestedAtYear  = 0;
    int                       landRecoveredAtYear = 0;
    std::string               landSource;
    std::string               landReason;
    //  THE ROYALTY (E5b): a column of the year-by-year table, only when
    //  declared.  `extensions` is the footer of reports/economics: the
    //  building cost, the break-even and the working-capital methods write
    //  `key,value` lines there when the case declares them (E4/E5).
    bool                      royaltyPresent = false;
    std::vector<std::pair<std::string, std::string>> extensions;
    //  THE SENSITIVITY (C68), empty unless the case declared the block; in
    //  tornado order (largest NPV swing first, a tie in declared order).
    std::vector<EconomicSensitivityRow> sensitivity;
    std::string                         sensitivityCaveat;
    //  THE PRICE BREAK-EVENS (2026-11-13), empty unless `breakEven { price
    //  ( ... ); }` is declared.
    std::vector<EconomicBreakEvenPrice> breakEvenPrices;
    //  WHERE EACH PRICE CAME FROM (C389, PR-07): every price read from
    //  constant/economics with its origin; empty when no price file.
    std::vector<EconomicPriceOrigin>    priceOrigins;
    //  THE FINANCING (G4), present only when the case declares
    //  `financing {}`.  Every number above stays the PROJECT's (unlevered);
    //  these are the loan and the EQUITY (levered) view beside it.
    bool                      financingPresent = false;
    scalar                    debtFraction     = 0.0;
    std::string               debtBasis;             // fixedCapital | totalCapital
    scalar                    debtRate         = 0.0;
    int                       graceYears       = 0;
    int                       termYears        = 0;
    std::string               repayment;             // annuity | linear
    scalar                    equityDiscountRate = 0.0;
    bool                      equityDiscountRateDeclared = false;
    std::string               financingSource, financingReason;
    scalar                    loanDrawn        = 0.0; // sum of the draws
    scalar                    interestDuringConstruction = 0.0;
    scalar                    loanAtStartup    = 0.0; // drawn + IDC
    scalar                    interestPaidTotal = 0.0;
    scalar                    equityInvested   = 0.0; // the owners' capital (> 0)
    scalar                    equityNPV        = 0.0;
    scalar                    equityIRR        = 0.0; // NaN if none
    bool                      haveEquityIRR    = false;
    bool                      equityIrrAmbiguous = false;
    scalar                    equityDiscPayback = 0.0; // NaN if never
    std::vector<LoanYear>     loanSchedule;
    //  THE BOOKS (C524) and the two numbers they need beside the rows.
    scalar                    fixedOperatingCost = 0.0;   // 0.180 FCI + 2.73 C_OL, per year
    scalar                    salvage            = 0.0;   // sale value of the plant at N
    PlantBooks                books;
};

//  THE PLANT LAYOUT (2026-10-17, DEV.md 4c C75).  What the layout check
//  concluded from `system/layoutDict` over the SIZED items of the run: where
//  each placed item stands, the box it occupies (taken from the item's OWN
//  published dimensions, or from a footprint the case declared where the
//  item publishes none), and every finding the declared rules raised.  The
//  GUI draws this block and computes nothing; `postProcessing/layout/
//  PlantLayout.H` is the one home of the footprint rule and the geometry.
//  EMPTY (`present()` false) unless the case declares a layoutDict, so every
//  other result is unchanged.
//
//  LENGTHS IN METRES; the wind angles in DEGREES (the unit the case declares
//  them in, published back in it so a reader compares like with like).
//  `dx`/`dy`/`dz` are the item's extents along the plan's x, y and the
//  vertical; `z` is its BASE elevation; (x, y) its plan centre.
struct LayoutZone
{
    int    zone   = 2;       // 0 | 1 | 2  (the IEC 60079-10-1 vocabulary)
    scalar radius = 0.0;     // [m] about the item's plan centre
    scalar height = 0.0;     // [m] above the item's base elevation
};

struct LayoutItem
{
    std::string id;            // EquipmentSizing::itemId(), or a non-process name
    bool        nonProcess = false;
    std::string kind;          // the sheet's `equipment` word, or the declared kind
    std::string sector;        // the item's stamp; empty on a flat case / non-process
    std::string shape;         // cylinder | box
    std::string orientation;   // vertical | alongX | alongY
    std::string footprintFrom; // published | declared
    scalar x = 0, y = 0, z = 0;
    scalar dx = 0, dy = 0, dz = 0;
    //  WHAT THE CASE DECLARED ABOUT ITS HAZARDS.  A release source carries
    //  its zones (possibly none: it still counts for the wind); an ignition
    //  source carries the case's reason.
    bool                    release = false;
    std::string             releaseSource;
    std::string             releaseReason;
    std::vector<LayoutZone> zones;
    std::string             ignition;    // the declared reason; empty = not one
    //  A non-process item's own `source` and `reason` (C90: a site building
    //  says why it is there and where its size came from); both or neither.
    std::string             source;
    std::string             reason;
    //  THE ROOM IT STANDS IN (2026-10-19, DEV.md 4c C100): the room of the
    //  declared `building {}` whose `equipment ( ... )` lists the item, or
    //  empty for an item in the open.  An item indoors takes its base `z`
    //  from that room's floor (BuildingLayout.H `indoorPlaces`, one home),
    //  and the building, not the item, faces the site.
    std::string             room;
    //  A TYPICAL TRAIN (DEV.md 4c C272): the group this item belongs to, its
    //  train number (1 = the typical, drawn in full), and `typicalCopy` for
    //  the items the engine repeated from train 1 (checked and piped like any
    //  item, published as an outline, never as an item).  Empty / 0 / false
    //  on every item of a case with no `typicals`.
    std::string             typical;
    int                     trainIndex = 0;
    bool                    typicalCopy = false;
    std::string             repeatOf;     // train 1's id, on a repeat
};

//  One declared group of repeated trains (DEV.md 4c C272), as published.
struct LayoutTypical
{
    std::string              name;
    std::string              index;
    int                      count = 0;
    scalar                   pitchX = 0, pitchY = 0;
    std::vector<std::string> members;   // train 1's item ids
    int                      repeated = 0;   // items the engine repeated
    std::string              source, reason;
};

struct LayoutArea
{
    std::string sector;
    scalar xMin = 0, xMax = 0, yMin = 0, yMax = 0;
};

struct LayoutSeparationRule
{
    std::string a, b;          // two equipment kinds (unordered)
    scalar      distance = 0;  // [m]
};

struct LayoutSeparationTable
{
    std::string                       source;
    std::string                       reason;
    std::string                       measure;   // edgeToEdge | centreToCentre
    std::vector<LayoutSeparationRule> rules;
};

struct LayoutWind
{
    bool        present      = false;
    scalar      fromDeg      = 0;   // the TRUE bearing the wind blows FROM
    scalar      planNorthDeg = 0;   // the TRUE bearing of the plan's +y axis
    scalar      halfAngleDeg = 0;   // the declared downwind sector, +/-
    scalar      reach        = 0;   // [m] centre to centre
    std::string source;
    std::string reason;
};

//  One finding.  `kind` is separation | outsideArea | ignitionInZone |
//  ignitionDownwind | deadRule | sizingRefused; `a`/`b` the items (b empty
//  where one item or one rule is concerned; for sizingRefused, b is the
//  sizing entry whose sizer refused, and value/limit carry nothing); `value`
//  the measured distance and `limit` the declared one, both in metres.  `id` is the finding's stable identity,
//  `<kind>:<a>:<b>`, which the golden `layout` kind names.
struct LayoutFinding
{
    std::string id;
    std::string kind;
    std::string a, b;
    scalar      value = 0;
    scalar      limit = 0;
    std::string message;
};

//  THE PIPES (2026-10-17, DEV.md 4c C80).  Every stream whose two ends the
//  layout can reach -- a placed item, a JUNCTION (an unsized mixer, splitter
//  or valve, drawn as a node on the rack), or a BATTERY LIMIT (a plant inlet
//  or outlet, at an end of the rack) -- routed ONCE by the rule in
//  `postProcessing/layout/PlantLayout.H`, its polyline and its LENGTH
//  published; every other stream listed with the reason it is not routed.
//  No pressure drop and no cost: those are the next slice.
struct LayoutPipeRack
{
    bool        declared     = false;   // false: the stated default, announced
    scalar      y            = 0;       // [m] plan y of the rack's centre line
    scalar      elevation    = 0;       // [m] height of its lowest tier
    scalar      laneSpacing  = 0;       // [m] across the rack, lane to lane
    int         lanesPerTier = 0;
    scalar      tierSpacing  = 0;       // [m] tier to tier, upward
    scalar      xStart       = 0;       // [m] the inlet battery limit (or, with
                                        //     a fence, where inlets join the rack)
    scalar      xEnd         = 0;       // [m] the outlet battery limit (idem)
    std::string reason;
};

struct LayoutJunction
{
    std::string unit;          // the flowsheet unit (qualified name)
    std::string type;          // mixer | splitter | valve
    scalar x = 0, y = 0, z = 0;
};

//  WHERE ONE END OF A PIPE LANDS ON AN ITEM (DEV.md 4c C229).  A CONVENTION
//  derived from the item's kind, its sized dimensions and the stream's role in
//  its unit -- not a vendor's nozzle schedule.  `origin` says which rule put
//  it there: convention | declared | default (the top centre, no rule).
struct LayoutPort
{
    std::string item;          // the placed item's id
    std::string port;          // feed | distillate | bottoms | sideDraw | ...
    std::string role;          // the sentence: what decided it
    std::string origin;        // convention | declared | default
    std::vector<scalar> point; // the nozzle on the item's surface {x, y, z}
    std::vector<scalar> leaves; // where the one-metre stub ends: a declared route starts here {x, y, z}
};

struct LayoutPipe
{
    LayoutPort  fromPort, toPort;   // empty `item`: the end is no item

    std::string stream;        // the stream IDENTITY (one row per physical stream)
    std::string label;         // the plant's boundary name for it, if any
    //  Each end: `kind` item | junction | batteryLimit; `at` the item id, the
    //  junction's unit, or `inlet` / `outlet`; `unit` the flowsheet unit.
    std::string fromKind, from, fromUnit;
    std::string toKind,   to,   toUnit;
    std::string routedBy;      // rack | waypoints | header (a branch)
    int         lane = -1;     // -1 on a declared-waypoint route and on a branch
    //  The route, IN THE DIRECTION OF FLOW (the producer's end first), plan
    //  x, plan y and elevation z in metres; every segment along one axis.
    std::vector<std::vector<scalar>> route;
    scalar      length = 0;    // [m] the polyline's own length
    //  A HEADER (2026-11-09, DEV.md 4c C268).  A unit realised by N identical
    //  parallel items (`EquipmentSizing::parallelOf` > 1: a bank of store
    //  vessels, a tank farm, the trains of a trained plant), or a store
    //  ATTACHED to a boundary stream (`EquipmentSizing::stream`, no unit of
    //  the flowsheet), is piped by a MAIN along the row of its items and a
    //  BRANCH from the main to each item's port.  The main is part of the
    //  stream's own pipe (its route runs along the row: at a unit end the
    //  route ends in the main; on a stream a store is attached to, it passes
    //  THROUGH the main); each branch is a pipe of its own with the same
    //  `stream`, its id `pipe:<stream>@<item>`.  `header` names the unit or
    //  store the main serves (on the main and on each of its branches);
    //  `branches` counts them on the main; `branch` is the item a branch
    //  serves (empty on every pipe that is not one).  A branch's flow is NOT
    //  the stream's (a store fills and empties by it), so no mass flow is
    //  published for it.  Empty / 0 on every pipe that carries no header, so
    //  no earlier surface moves.
    std::string header;
    int         branches = 0;
    std::string branch;
    //  THE PIPE'S IDENTITY in the published block: `pipe:<stream>`, or
    //  `pipe:<stream>@<item>` for a branch.  One home for the shape.
    std::string id() const
    {
        return "pipe:" + stream + (branch.empty() ? "" : "@" + branch);
    }
};

//  A UTILITY LINE (2026-11-13, DEV.md 4c C268 slice 2).  A utility is not a
//  flowsheet stream, so the engine routes nothing for one by itself: the case
//  DECLARES the line (`utilityLines` in system/layoutDict) -- from an item to
//  an item, with a SERVICE word -- and the engine routes it on the pipe rack's
//  tiers above the process pipes' (a family -- cooling water, refrigerant,
//  flare header -- shares its own tier) and checks it like a process pipe.
//  NO SIZE: no pipe-sizing rule exists for a process pipe either (the layout
//  carries no diameter, no pressure drop), so every line is `unsized` and says
//  so; the flow a line CARRIES is published where a design sheet publishes it.
struct LayoutUtilityLine
{
    std::string name;          // the case's name for the line (unique)
    std::string service;       // coolingWaterSupply | coolingWaterReturn | ...
    std::string family;        // coolingWater | refrigerant | flare
    std::string from, to;      // placed item ids; the flow runs from -> to
    LayoutPort  fromPort, toPort;
    int         lane = -1;     // the rack lane (numbered on after the process pipes')
    int         tier = -1;
    std::vector<std::vector<scalar>> route;   // flow direction, {x, y, z} metres
    scalar      length = 0;    // [m]
    std::string sizeState;     // "unsized"
    std::string sizeNote;      // why
    //  What it carries, where a sheet publishes it: the unit whose design
    //  sheet is read, the sheet's key, the number [kg/s] and its words.
    std::string carries;       // "" when nothing is declared
    bool        hasFlow = false;
    scalar      flow = 0;      // [kg/s]
    std::string flowSource;    // the sentence: which sheet, which key
    std::string reason;
};

//  A stream whose two ends are units inside the SAME placed shell (a
//  converter's beds and inter-bed exchange): no pipe, listed by name.
struct LayoutInsideShell
{
    std::string stream, item, fromUnit, toUnit;
};

struct LayoutNotRouted
{
    std::string stream;
    std::string reason;
    //  The flowsheet units at its two ends ("" at a battery limit), and where
    //  its one REACHABLE end is on the plot plan -- an item's nozzle or a
    //  junction's node -- so a surface can mark the missing pipe there rather
    //  than draw a plant that looks finished (DEV.md 4c C93).  Empty when
    //  neither end is reachable.
    std::string fromUnit, toUnit;
    std::vector<scalar> anchor;
    //  Not a missing pipe: the stream carries only solids, which are moved
    //  in containers or by conveyor (DEV.md 4c C97).  No anchor is set.
    bool solids = false;
    //  An end of it stands INSIDE the declared building (DEV.md 4c C100):
    //  indoor piping is not routed.  With the other end in the open the
    //  anchor marks that end, whose outdoor leg the case may declare up to
    //  the building's wall (PlantLayout.H, THE PIPES).
    bool indoor = false;
};

//  THE PLOT (2026-10-17, DEV.md 4c C82).  The ground the layout occupies, by
//  ONE rule (`postProcessing/layout/PlantLayout.cpp`, `plotOf`): the
//  axis-aligned ENVELOPE of every declared sector area, every placed
//  footprint (process and non-process), every routed pipe's polyline and
//  every room of a declared `building {}` (DEV.md 4c C97), grown on every side by the case's declared `plot { margin; }` -- or by
//  0 m, ANNOUNCED, so the area is then a lower bound.  Beside it, the plan
//  area the footprints themselves cover (each item counted once, so items
//  standing one above another are counted twice -- `stackedPairs` says how
//  many such pairs there are) and, where the case declares sector areas,
//  their UNION and the ground two of them claim at once.  Per sector: the
//  declared area where there is one, else the envelope of that sector's
//  footprints (no margin), and the sector's own footprint area.
struct LayoutPlotSector
{
    std::string sector;
    std::string from;               // declaredArea | footprintEnvelope
    scalar      plotArea      = 0;  // [m2]
    scalar      footprintArea = 0;  // [m2]
};

struct LayoutPlot
{
    bool        present        = false;
    scalar      margin         = 0;     // [m]
    bool        marginDeclared = false;
    std::string marginReason;
    scalar xMin = 0, xMax = 0, yMin = 0, yMax = 0;   // the plot, margin included
    scalar      plotArea       = 0;     // [m2]
    scalar      footprintArea  = 0;     // [m2]
    scalar      footprintShare = 0;     // footprintArea / plotArea
    int         stackedPairs   = 0;
    scalar      declaredAreasUnion   = 0;   // [m2]; 0 when no area is declared
    scalar      declaredAreasOverlap = 0;   // [m2]  sum of the areas - their union
    std::string rule;                       // the engine's sentence for the rule
    std::vector<LayoutPlotSector> sectors;
};

//  THE ROADS (2026-10-18, DEV.md 4c C90).  A road network the case DECLARES
//  in `roads {}` -- each road a centre line of plan waypoints (every segment
//  along one plan axis) and a width -- checked by ONE set of rules in
//  `postProcessing/layout/PlantLayout.cpp` (`checkRoads`): a road through a
//  footprint, under a rack lower than the declared headroom or under a pipe
//  lower than it is REFUSED; a road through a zone the case closes to traffic,
//  a road no gate reaches, a site building no road serves, a weighbridge no
//  road drives over, and a process item farther than the declared access
//  distance from every road are ANNOUNCED.  Published: each road's centre
//  line and length, the network's length and PAVED AREA (the union of the
//  paved rectangles, counted once where roads meet), each rack crossing, and
//  per placed item the nearest road a gate reaches.
struct LayoutRoad
{
    std::string id;                                // the declared name
    scalar      width  = 0;                        // [m]
    std::string reason;
    std::vector<std::vector<scalar>> centreline;   // plan (x, y) [m]
    scalar      length = 0;                        // [m] along the centre line
    int         component = 0;                     // connected component
    bool        fromEntrance = false;              // a gate reaches it
    //  C96: the centre-line radius of the road's corners and of every
    //  junction a truck route turns at (0: none declared -- a square corner),
    //  and whether traffic runs only in the order of its waypoints.
    scalar      cornerRadius = 0;                  // [m]
    bool        cornerRadiusDeclared = false;
    bool        oneWay = false;
};

//  THE TRUCKS (2026-10-18, DEV.md 4c C96).  A declared DESIGN VEHICLE (its
//  kerb-to-kerb turning circle, with the case's source), optional TURNING
//  AREAS (a paved disc where a vehicle may turn round), and the TRUCK ROUTES
//  the case declares -- an ordered list of roads from a gate back to a gate --
//  walked by ONE rule (`postProcessing/layout/PlantLayout.cpp`,
//  `checkTruckRoutes`): the path is published with its length, every corner
//  with the radius the case declared and the outer radius the vehicle needs,
//  and every verdict the walk reached is ANNOUNCED (a reversal with no
//  turning area big enough, a corner sharper than the vehicle turns, two
//  corners too close to make both, a one-way road driven backwards, a
//  weighbridge the route misses, a stop it does not pass, a route that leaves
//  by no gate).
struct LayoutDesignVehicle
{
    bool        present = false;
    scalar      turningDiameter = 0;   // [m] kerb to kerb, outer
    std::string routeRule;             // the engine's sentence for the walk
    std::string source, reason;
};

struct LayoutTurningArea
{
    std::string id;
    scalar      x = 0, y = 0;          // [m] centre
    scalar      diameter = 0;          // [m]
    std::string reason;
};

struct LayoutRouteCorner
{
    scalar      x = 0, y = 0;          // [m] the corner on the centre lines
    std::string turn;                  // left | right | reverse
    std::string inRoad, outRoad;
    scalar      radius      = 0;       // [m] the declared centre-line radius
    scalar      outerRadius = 0;       // [m] radius + half the narrower road
    scalar      required    = 0;       // [m] half the design turning diameter
    std::string turningArea;           // a reversal: the area it turns in
    bool        ok = true;
};

struct LayoutTruckRoute
{
    std::string id, from, to, reason;
    std::vector<std::string> roads;    // in the order driven
    std::vector<std::string> serves;   // the stops it must pass
    std::vector<std::vector<scalar>> path;   // plan (x, y) [m], in travel order
    scalar      length = 0;            // [m] along the path
    std::vector<LayoutRouteCorner> corners;
    int         reversals = 0;
    std::string weighbridge;           // the deck it drives over ("" none)
    std::string verdict;               // clear | announced
};

//  THE CAR PARKS (2026-10-18, DEV.md 4c C96).  A non-process item of kind
//  `carPark` declares its bays in `parking {}`; the engine lays the rows out
//  along the item's length by ONE rule (`checkParking`), REFUSES a declared
//  count the footprint cannot hold, publishes the capacity, the area and
//  every bay (its plan centre and the direction a car LEAVES it by), and
//  ANNOUNCES bays that make a car reverse out.
struct LayoutCarPark
{
    std::string item;
    int         bays = 0;              // declared
    int         capacity = 0;          // what the footprint holds by the rule
    int         rows = 0, perRow = 0;
    scalar      bayWidth = 0, bayLength = 0, aisle = 0;   // [m]
    scalar      angleDeg = 90;         // the bay to its aisle
    std::string arrangement;           // doubleLoaded | driveThrough
    std::string entry;                 // reverse | forward
    bool        exitsForward = false;
    scalar      depth = 0;             // [m] a row across its aisle
    scalar      pitch = 0;             // [m] bay to bay along the aisle
    scalar      usableLength = 0;      // [m] the length less the end aisles
    scalar      area = 0;              // [m2] the footprint's plan area
    std::string source, reason;
    //  Every bay: plan centre (x, y) and the unit vector (ux, uy) a car
    //  leaves the bay by, nose first when `exitsForward`.
    std::vector<std::vector<scalar>> stalls;
};

//  A road under the pipe rack: the plan rectangle where its paved surface
//  meets the rack's band, and the rack's lowest tier above it.
struct LayoutRackCrossing
{
    std::string road;
    scalar xMin = 0, xMax = 0, yMin = 0, yMax = 0;
    scalar clearance = 0;    // [m] the rack's published elevation
};

//  The nearest road a gate reaches, per placed item.  `road` empty: none.
struct LayoutAccess
{
    std::string item;
    std::string road;
    scalar      distance = 0;   // [m] footprint edge to paved edge
    scalar      x = 0, y = 0;   // the nearest point on that road's centre line
    bool        onDeck = false; // a weighbridge whose deck the road crosses
};

struct LayoutRoads
{
    bool        present = false;
    std::string source, reason;
    scalar      headroom = 0;          // [m] the vehicle clearance declared
    scalar      accessDistance = 0;    // [m]
    std::string accessSource, accessReason;
    std::vector<int> noTraffic;        // zones closed to vehicles
    std::vector<LayoutRoad>         roads;
    std::vector<LayoutRackCrossing> rackCrossings;
    std::vector<LayoutAccess>       access;
    std::vector<std::string>        entrances;   // the placed gates
    int    components = 0;
    scalar length     = 0;             // [m] the centre lines summed
    scalar pavedArea  = 0;             // [m2] the paved rectangles' union
                                       //      (C96: with the gate approaches
                                       //      and the turning areas)
    LayoutDesignVehicle             designVehicle;   // C96
    std::vector<LayoutTurningArea>  turningAreas;    // C96
    std::vector<LayoutTruckRoute>   truckRoutes;     // C96
};

//  THE FENCE (2026-10-18, DEV.md 4c C93).  The perimeter a case DECLARES
//  (`fence { source; reason; [inset <m>;] [crossings ( ... );] }`), drawn by
//  ONE rule (`postProcessing/layout/PlantLayout.cpp`, `fenceOf`): the
//  published PLOT's boundary moved `inset` inward -- never typed a second
//  time.  An OPENING at each placed gate, on the side nearest it, as wide as
//  the road that serves it; a road whose paved surface meets the fence
//  anywhere else is REFUSED.  Every pipe that ends at a battery limit is
//  carried on to the fence and CROSSES it at a published point, labelled with
//  where it comes from or goes to; a crossing with no declared label is
//  ANNOUNCED by name.
struct LayoutFenceOpening
{
    std::string gate;          // the gate item that opens it
    std::string side;          // north | south | east | west
    scalar      x = 0, y = 0;  // [m] its centre, on the fence line
    scalar      width = 0;     // [m] along the fence
    std::string road;          // the road that serves the gate ("" if none)
    scalar      gateDistance = 0;   // [m] the gate's footprint to the fence
    //  C96: the paved APPROACH that carries the road on to the opening -- from
    //  the road's centre-line point nearest the fence (approachX, approachY)
    //  to (x, y) -- so a road the plot's margin stops short still reaches its
    //  gate.  `approach` 0 with no road.
    scalar      approachX = 0, approachY = 0;
    scalar      approach  = 0;      // [m]
};

struct LayoutFenceCrossing
{
    std::string stream;
    std::string direction;     // in | out
    std::string side;          // north | south | east | west
    scalar      x = 0, y = 0, z = 0;   // [m] where the pipe meets the fence
    std::string label;         // the declared origin (in) or destination (out)
    bool        labelDeclared = false;
    std::string positionFrom;  // declared | statedDefault | waypoints
};

struct LayoutFence
{
    bool        present = false;
    std::string source, reason;
    scalar      inset = 0;               // [m] inward of the plot boundary
    bool        insetDeclared = false;
    scalar xMin = 0, xMax = 0, yMin = 0, yMax = 0;
    scalar      length = 0;              // [m] the perimeter
    std::string rule;                    // the engine's sentence
    std::vector<LayoutFenceOpening>  openings;
    std::vector<LayoutFenceCrossing> crossings;
};

//  SECONDARY CONTAINMENT (2026-10-21, DEV.md 4c C134).  A bund (a walled
//  basin round the items it encloses) or an impounding area (a kerbed catch
//  area under them, sloped to a REMOTE pit) is a DECLARED REGION, not a placed
//  item: it encloses items, so the overlap rule does not apply to it.  Checked
//  by ONE rule (`postProcessing/layout/PlantLayout.cpp`, `checkBunds`): every
//  listed item stands inside the region, every placed item inside it is
//  listed, no wall runs through a footprint; the NET volume -- for a bund, its
//  area x its wall height less what the enclosed footprints displace below
//  the wall's top; for an impounding area, its pit's volume -- is held against
//  the case's own declared capacity rule (the largest of its terms, plus its
//  allowances), and the verdict is published.  Every number in the rule is
//  the case's, with its source: no standard's table is shipped.
struct LayoutBundTerm
{
    scalar      fraction = 0;          // of the basis volume [-]
    std::string of;                    // largest | total
    scalar      volume   = 0;          // [m3] fraction x that basis volume
};

struct LayoutBundAllowance
{
    std::string name;
    std::string from;                  // volume | depth
    scalar      depth  = 0;            // [m] a depth over the catch area (rain)
    scalar      volume = 0;            // [m3]
    std::string reason;
};

struct LayoutBundHeld
{
    std::string item;
    scalar      volume = 0;            // [m3] the basis volume this item counts
    scalar      displaced = 0;         // [m3] below the wall's top (a bund)
};

struct LayoutBund
{
    std::string id;                    // the declared name
    std::string kind;                  // bund | impounding
    std::vector<std::string> items;    // as declared
    std::vector<std::vector<scalar>> outline;   // plan (x, y) [m], closed
    std::string regionFrom;            // rectangle | polygon
    scalar      area       = 0;        // [m2] inside the wall (the catch area)
    scalar      wallHeight = 0;        // [m] the bund wall, or the catch area's kerb
    //  An impounding area's remote pit (open, below grade): its plan centre
    //  and box, its depth and volume.  Zero for a bund.
    bool        hasPit = false;
    scalar      pitX = 0, pitY = 0, pitLength = 0, pitWidth = 0, pitDepth = 0;
    scalar      grossVolume     = 0;   // [m3] area x wall height, or the pit's
    scalar      displacedVolume = 0;   // [m3] the enclosed footprints below the
                                       //      wall's top (0 for an impounding area)
    scalar      netVolume       = 0;   // [m3] what the containment holds
    //  THE RULE, the case's own.
    std::string basis;                 // vesselVolume | heldLiquid
    std::vector<LayoutBundTerm>      terms;
    std::vector<LayoutBundAllowance> allowances;
    std::vector<LayoutBundHeld>      held;     // the enclosed items that hold liquid
    scalar      largestHeld = 0, totalHeld = 0;   // [m3] on the declared basis
    std::string governing;             // the term that governs ("largest" | "total")
    scalar      requiredVolume  = 0;   // [m3] the largest term + the allowances
    std::string verdict;               // adequate | inadequate | holdsNothing | notChecked
    std::string drain;                 // closedValve | sumpPump | openToSewer
    std::string ruleSource, ruleReason;
    std::string source, reason;
};

//  ONE LINE OF THE LINE LIST (DEV.md 4c C207): the sized specification of one
//  ROUTED pipe -- its service, the nominal size and schedule chosen, the
//  velocity, the pressure drop, the erosion check and, where the case quotes
//  one, the cost.  Built from the routed pipe (length, bends, elevation) and
//  the stream it carries; published beside `pipes` and only when the case
//  declares `lineDesign {}`, so every other case's result is unchanged.
struct LineSheet
{
    std::string pipeId;         // LayoutPipe::id()
    std::string stream;
    std::string from, to;       // the two ends, as the pipe publishes them
    std::string service;        // liquidDischarge | liquidSuction | gas | steam | twoPhase
    std::string serviceWhy;     // how the service was read
    bool        sized = false;
    std::string notSizedBecause;
    //  routing facts
    scalar length = 0;          // [m] the polyline's own
    int    bends = 0;           // direction changes of the route
    int    valves = 0;          // declared isolation valves
    scalar equivalentLength = 0;// [m] fittings + valves
    scalar elevationRise = 0;   // [m] z(end) - z(start)
    //  the fluid
    scalar massFlow = 0;        // [kg/s]
    scalar T = 0, P = 0;        // [K], [Pa]
    scalar density = 0;         // [kg/m3]
    scalar viscosity = 0;       // [Pa.s]
    scalar volumeFlow = 0;      // [m3/s]
    //  the limits applied
    scalar velocityMin = 0, velocityMax = 0;   // [m/s]
    scalar velocityErosion = 0;                // [m/s] from the rho v^2 limit (0 = none)
    scalar velocitySonic = 0;                  // [m/s] the sonic limit applied (0 = none)
    std::string governedBy;     // which limit set the bore
    //  the pipe
    std::string nominalSize;    // as the case names it (inch)
    scalar nps = 0;
    int    schedule = 0;
    scalar outsideDiameter = 0; // [m]
    scalar wall = 0;            // [m] the schedule's
    scalar wallRequired = 0;    // [m] t_m of Eq 5.8
    scalar insideDiameter = 0;  // [m]
    scalar designPressure = 0;  // [Pa gauge]
    scalar scheduleNumberRequired = 0;   // Eq 5.9
    //  the hydraulics
    scalar velocity = 0;        // [m/s]
    scalar reynolds = 0;
    scalar frictionFactor = 0;
    scalar dropFriction = 0;    // [Pa] straight run + fittings (Darcy)
    scalar dropStatic = 0;      // [Pa]
    scalar dropTotal = 0;       // [Pa]
    scalar dropPerMetre = 0;    // [Pa/m] of the straight run
    scalar dropAllowable = 0;   // [Pa/m] the book's guide (0 = none)
    scalar rhoV2 = 0;           // [kg/m/s2]
    scalar rhoV2Limit = 0;      // [kg/m/s2] the case's (0 = none declared)
    std::vector<std::string> flags;
    //  cost
    bool        costed = false;
    scalar      pricePerMetre = 0;
    scalar      cost = 0;
    std::string currency;
    std::string costNote;
    std::string basis;          // the sentence a reader checks the sheet by
    //  "pipe:<stream>" -> "line:<stream>"
    std::string id() const { return "line:" + pipeId.substr(5); }
};

//  ONE ROW OF AN ITEM'S NOZZLE SCHEDULE (DEV.md 4c C444).  A nozzle is the
//  end of a line on an item (a process connection) or an opening the item
//  needs for people (`manway`, `inspection`).  Every number carries the rule
//  it came from in `basis`; a value the case's declarations could not give is
//  left empty / zero and `why` says so, never a default.
struct NozzleRow
{
    std::string mark;          // N1.. process, M1.. manway, H1.. inspection opening
    std::string kind;          // process | manway | inspection
    std::string service;       // the port word (feed, vapour, liquid, suction ...) or manway / inspection
    std::string direction;     // in | out | -
    std::string stream, line;  // the stream; the line sheet's id ("" = none)
    std::string orientation;   // top | bottom | side | -
    std::string sizeFrom;      // line | equipment | line+equipment | declared | none
    std::string nominalSize;   // inch, as the case's table names it ("" = not sized)
    scalar      nps = 0;
    std::string lineSize;      // the line's nominal size ("" = no line sheet)
    std::string equipmentSize; // the item's own criterion, as a nominal size ("" = none)
    std::string reducer;       // "" or the sentence, e.g. "reducer 4 in line to 6 in nozzle"
    std::string flangeClass;   // "150" ... or "" (not rated)
    std::string facing;        // RF | RTJ | ""
    scalar      designP = 0;   // [Pa gauge]
    scalar      designT = 0;   // [K]
    std::string basis;         // the sentence a reader checks the row by
    std::string why;           // what could not be decided, if anything
};

struct NozzleSchedule
{
    std::string item;                  // LayoutItem::id / EquipmentSizing::itemId()
    std::vector<NozzleRow> rows;
    std::vector<std::string> notes;
};

struct PlantLayoutRecord
{
    std::vector<LayoutItem>            items;
    //  C272: the repeated trains' OUTLINES (one box per train 2..N and room),
    //  published beside `items` and kept out of every check, which read the
    //  repeated items themselves.
    std::vector<LayoutItem>            outlines;
    std::vector<LayoutTypical>         typicals;
    std::vector<LayoutArea>            areas;
    std::vector<LayoutSeparationTable> separation;
    LayoutWind                         wind;
    std::vector<LayoutFinding>         findings;
    LayoutPipeRack                     pipeRack;
    std::vector<LayoutJunction>        junctions;
    std::vector<LayoutPipe>            pipes;
    std::vector<LayoutNotRouted>       notRouted;
    std::vector<LayoutInsideShell>     insideShell;
    //  C207: the line list (empty unless the case declares `lineDesign {}`).
    std::vector<LineSheet>             lines;
    std::string                        lineBasis;   // the declared rules, in words
    //  C444: the nozzle schedules (empty unless the case declares
    //  `nozzleDesign {}` beside `lineDesign {}`).
    std::vector<NozzleSchedule>        nozzles;
    std::string                        nozzleBasis;
    //  C268 slice 2: the declared utility lines (empty when the case declares
    //  none, and then nothing is published).  `lanesUsed` is how many rack
    //  lanes the process pipes took: the utility lines number on from it.
    std::vector<LayoutUtilityLine>     utilityLines;
    int                                lanesUsed = 0;
    //  Sized items the layout does not place.  `unplaced` are placeable items
    //  the case left out (announced); `internal` are items that live inside
    //  or on another one (a tray stack, a catalyst charge, a relief valve) and
    //  are never placed on their own.
    std::vector<std::string>           unplaced;
    std::vector<std::string>           internal;
    LayoutPlot                         plot;     // C82
    LayoutRoads                        roads;    // C90
    LayoutFence                        fence;    // C93
    std::vector<LayoutCarPark>         carParks; // C96
    std::vector<LayoutBund>            bunds;    // C134
    std::string                        bundRule; // C134: the engine's sentence
    //  The non-process item that is the declared building's shell (its
    //  `envelope`), empty when none is declared (C100: an item a room lists
    //  stands inside it).  Read by the checks; published by the building.
    std::string                        shell;
    //  C229: the sentence that says the ports are a convention (once per run).
    std::string                        portConvention;

    bool present() const { return !items.empty(); }
};

} // namespace Choupo
