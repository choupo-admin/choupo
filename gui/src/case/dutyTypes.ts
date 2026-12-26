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

/*---------------------------------------------------------------------------*\
  Single source of truth: which unit-op types carry a duty / shaft work that the
  flowsheet draws as an ENERGY STREAM (a docked utility stub + a dashed wire).

  Imported by BOTH toGraph.ts (which synthesizes the stub node + the energy edge)
  AND UnitNode.tsx (which renders the handle the edge docks to).  They MUST agree
  — a type in one set but not the other yields a stub with no wire, or a handle
  with nothing attached.  Keeping the sets here makes that impossible.

  Heat is a STREAM, never a node label (docs/ai/energy.md; "information follows
  the streams").
\*---------------------------------------------------------------------------*/

import type { JsonDict } from "../dict/index.js";
import { scalarToSI } from "../dict/scalarSI.js";

// Intrinsic reboiler (heating, base) + condenser (cooling, top) duties.
export const COLUMN_TYPES = new Set(["distillationColumn", "shortcutColumn",
  "column", "FUG"]);   // engine aliases (UnitOperation.cpp)

// A single intrinsic heat duty (kpi "Q_kW"): one docked duty stub, like the
// column's reboiler/condenser.  isothermalFlash carries the latent-heat duty at
// constant T when it vaporises part of the feed; a crystalliser removes the
// sensible + crystallisation heat (its cooling duty).
//
// THE REACTORS AND THE PHASE CHANGER JOINED IN C52 (DEV.md 4c, 2026-10-10).
// Each publishes a generic `Q_kW` the engine's utility allocation now serves
// (`reporting::unitHeatDuties`, the engine's ONE home of "this unit has a
// duty"); before C52 the allocation dropped the reactors' duties in silence,
// so a 30 MW converter drew no stub at all.  This set is only the PRE-RUN
// guess -- a type cannot say whether THIS reactor is adiabatic -- so once a
// run exists the stub follows the engine (case/dutyUtility.ts
// `dutyStubFromRun`): hidden when no allocation row exists for it, its sign
// read off the row.  NOT here, by rule: a coolingTower (its duty is carried
// between its own water and air), a tsaTwinBed (two ports, no stub drawn).
export const HEAT_DUTY_TYPES = new Set([
  "heater", "heatExchanger", "cooler", "isothermalFlash", "flash", "crystalliser",
  "phaseChanger", "boiler", "condenser",   // engine aliases of phaseChanger (UnitOperation.cpp)
  "gibbsReactor", "cstr", "conversionReactor", "equilibriumReactor", "pfr",
  "REquil",                                // engine alias of equilibriumReactor
  //  A membrane module holds its outlets at the feed temperature, and publishes
  //  the heat that takes (SpiralWoundModule.cpp, `Q_kW`).
  "spiralWoundModule", "membraneSW",
]);

const word = (op: JsonDict | undefined, key: string): string | undefined => {
  const v = op?.[key];
  return typeof v === "string" ? v : undefined;
};

/** DOES THIS UNIT CARRY ONE GENERIC HEAT DUTY (kpi `Q_kW`)?  By type, or, for
 *  the types whose duty exists only in one declared mode, by the key that
 *  chooses the mode -- the same key and the same default the engine reads:
 *    mixer           `T` declares the outlet temperature (Mixer.cpp); without it
 *                    the mixer is adiabatic and publishes no duty;
 *    agitatedVessel  `thermalMode`, isothermal by default (AgitatedVessel.cpp);
 *    packedAbsorber  `energy`, isothermal by default (PackedAbsorber.cpp).
 *  The stub, its wire, the layout's room for it and the anchor on the card all
 *  ask here (C716). */
export function hasSingleHeatDuty(type: string, op?: JsonDict): boolean {
  if (HEAT_DUTY_TYPES.has(type)) return true;
  if (type === "mixer") return op?.["T"] !== undefined;
  if (type === "agitatedVessel") return word(op, "thermalMode") !== "adiabatic";
  if (type === "packedAbsorber") return word(op, "energy") !== "adiabatic";
  return false;
}

/** A heat duty BESIDE the generic one, on a port of its own. */
export interface NamedDuty {
  /** the engine's port name in `utilityAllocation` */
  port: string;
  /** the unit KPI that carries it */
  kpi: string;
  tier: "heating" | "cooling";
  utility?: string;
}

/** THE NAMED DUTIES a unit publishes, each its own utility stub (C716):
 *  a twin-bed adsorber's regeneration and cooling, a column's `stageHeat`
 *  entries (`Q_<name>_kW`) and the heater on a decanter column's returned
 *  water layer.  The port and KPI names are the engine's
 *  (src/result/EnergyItems.H, `heatDutyPorts` and `namedHeatDuties`). */
export function namedDuties(type: string, op?: JsonDict): NamedDuty[] {
  if (type === "tsaTwinBed")
    return [
      { port: "regeneration", kpi: "Q_regeneration_kW", tier: "heating" },
      { port: "adsorptionCooling", kpi: "Q_adsorption_cooling_kW", tier: "cooling" },
    ];
  if (!COLUMN_TYPES.has(type)) return [];
  const out: NamedDuty[] = [];
  const list = op?.["stageHeat"];
  if (Array.isArray(list))
    for (const raw of list) {
      const e = raw as JsonDict;
      const name = word(e, "name");
      const q = scalarToSI(e["duty"]);
      if (!name || !Number.isFinite(q) || q === 0) continue;
      const util = word(e, "utility");
      out.push({ port: name, kpi: `Q_${name}_kW`, tier: q > 0 ? "heating" : "cooling",
                 ...(util ? { utility: util } : {}) });
    }
  //  `condenser { organic|aqueous { returnT ...; } }` (ColumnDecanter.cpp)
  const cond = op?.["condenser"] as JsonDict | undefined;
  const heated = ["organic", "aqueous"].some((layer) => {
    const b = cond?.[layer] as JsonDict | undefined;
    return b !== null && typeof b === "object" && b["returnT"] !== undefined;
  });
  if (heated) out.push({ port: "refluxHeater", kpi: "Q_refluxHeater_kW", tier: "heating" });
  return out;
}

// Of HEAT_DUTY_TYPES, the ones whose duty is COOLING by construction (stub docks
// above, cyan ❄; a missing dict Q is read as cooling).  Read by ONE home,
// case/dutySign.ts `preRunDutyTier`, whose answer toGraph.ts hands to the
// stub, its wire and UnitNode.tsx's anchor -- any other type's pre-run sign
// is what its declaration implies, or "unknown", never "heating" by default.
export const COOLING_DUTY_TYPES = new Set(["cooler", "crystalliser"]);

// Rotating equipment that crosses the boundary as ELECTRICITY: a ⚡ power stub.
// A mill and an agitated vessel publish the same `W_shaft_kW` and are billed the
// same way (UtilityAllocationReport.cpp, C716).
export const POWER_DRAW_TYPES = new Set(["pump", "compressor", "mill", "agitatedVessel"]);

// Units that EXPORT shaft work by what they are.  One with no wire and no
// declared `energyOutputs` still makes its work, so it is drawn (C716): a stub
// valued by the kpi `W_shaft_kW`, negative because the fluid gives it up.
export const WORK_EXPORT_TYPES = new Set(["turbine"]);

// Units that DRAW electricity and feed it down an energy wire (they publish the
// KPI `drawsPower` -- ElectrodialysisStack.cpp).  An electricLoad fed by one is
// a RECTIFIER (a consumer), not a generator.  The engine tells the load from
// that KPI (Flowsheet.cpp resolveEnergyInputs); this is the same fact for the
// pre-run stub, and once a run exists the stub reads the run's own row.
export const POWER_DRAWING_FEEDER_TYPES = new Set(["electrodialysisStack"]);

// DYNAMIC continuous holdup units (choupoCtrl).  A dynamicCSTR declares its
// feed in an `inlet{}` block and its jacket in `operation{ UA, T_jacket }`
// instead of the steady `in`/`outputs` keys -- so readFlowsheet sees no
// streams and renders it as a LONE BOX.  toGraph SYNTHESISES a feed terminal,
// a product terminal (`<unit>.out`, matching the engine's stream key) and a
// jacket utility stub from those sub-dicts, so the dynamic unit becomes a
// proper flowsheet.  No new dict syntax -- it reads blocks already on disk.
//   The synthesis is gated on a unit being in THIS set AND carrying an
// `inlet{}` block AND declaring no explicit in/inputs/outputs (so an author
// who wires the unit up by hand keeps full control -- additive, never
// overriding).
export const DYNAMIC_HOLDUP_TYPES = new Set(["dynamicCSTR"]);

// Vapour/liquid SEPARATORS.  The engine fixes their output slots as
// (liquid, vapor) -- AdiabaticFlash.cpp / IsothermalFlash.cpp push liquid
// first, vapor second -- but the PFD convention draws a flash drum with the
// VAPOUR leaving the TOP and the LIQUID the BOTTOM.  So both the unit's
// output handles (UnitNode.tsx) AND the product terminals' vertical order
// (toGraph.ts) place these outputs in REVERSE slot order (last slot = top).
// Shared here so the two files agree -- a flash whose liquid handle is high
// but whose liquid terminal sits low would cross its own wires.
export const PHASE_SPLIT_TYPES = new Set(["isothermalFlash", "flash", "adiabaticFlash"]);
