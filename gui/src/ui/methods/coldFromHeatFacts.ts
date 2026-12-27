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
/*---------------------------------------------------------------------------*\
  coldFromHeatFacts -- what the chapter "Cold from heat" (tool id `cold-from-heat`;
  BACKLOG C776, slice B1; design docs/design/c776-heat-pumps-and-cold-from-steam.md,
  chapter B) reads from its one engine run, and the arithmetic the page does on it,
  as pure functions.

  ENGINE.  One run: steady/power/heatPump02_water_vacuum_cycle, water on IAPWS-IF97
  between 5 and 40 degC round expansionValve -> evaporator -> compressor ->
  condenser, with two separate lines beside the loop: liquidPump (the SAME mass of
  liquid lifted across the same two pressures) and motiveBoiler (liquid at the
  condensing temperature raised to the motive steam of the Laval chapter's ejector).
  From it: the unit kpis (W_shaft_kW, W_shaft, Q_kW, Tsat) and the stream rows
  (T, P, F_mass, H_kW).

  REFERENCE.  The Laval chapter's ejector function `ejectorEntrainment` and its
  recorded steam heat capacity are IMPORTED, never copied; the motive state is that
  chapter's own (JET_MOTIVE_P, MOTIVE_T_K).  That function is a dry perfect-gas
  model with assumed efficiencies: a number it returns is a number of THAT model,
  a hand estimate.  It leaves out the latent heat of the steam that condenses in
  the nozzle, so its jet is too slow and its entrainment ratio too low for steam
  at equilibrium.  The engine's ejector unit on the same duty and efficiencies
  is read from its stored results (ejectorUnit.ts, C777) and set beside it.

  PAGE.  Specific energies (a kW over a kg/s), the ratio of the compressor's work to
  the pump's, the reversible bound of a heat-driven refrigerator (the two Carnot
  factors the earlier chapters founded), the heat ratio of the steam jet (the
  evaporator's kJ/kg times the model's entrainment ratio over the boiler's kJ/kg:
  a mixed-origin number, said so), specific volumes (one over an engine density).  No
  physics is computed here.  The one heat ratio of an absorption machine in this module
  is ABSORPTION_QUOTE, a quotation of a verified reference (C1030).
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { COMPRESSOR, CONDENSER, EVAPORATOR, VALVE, boundaryResidual, energy, kpi, loopSum, state } from "./heatPumpCycleFacts.js";
import { JET_MOTIVE_P, MOTIVE_T_K } from "./LavalNozzleTool.js";
import { coldJetRow } from "./ejectorUnit.js";
import {
  EJECTOR_ETA, ENGINE_GAS, cpAt, ejectorEntrainment, gammaOfCp, recordedCp, type EjectorInput,
} from "./lavalNozzle.js";
import { carnotFactor, UTILITY_LEVELS } from "./utilitiesHeatMath.js";

export const COLD_WITNESS = "steady/power/heatPump02_water_vacuum_cycle";
export { COMPRESSOR, CONDENSER, EVAPORATOR, VALVE, boundaryResidual, energy, kpi, loopSum, state };

/** The two lines beside the loop, as the case's flowsheetDict names them. */
export const PUMP = { unit: "liquidPump", inlet: "coldLiquid", outlet: "pumpedLiquid" } as const;
export const BOILER = { unit: "motiveBoiler", inlet: "boilerFeed", outlet: "motiveSteam" } as const;

/** The page's one formatter: `sig(n)` prints n significant figures, so a figure and a table print one quantity alike. */
export const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
/** Zero of the Celsius scale, K. */
export const KELVIN = 273.15;

/** REFERENCE: a typical single-stage machine on water and lithium bromide, system 1 of the table named: its hot water
 *  enters at 190 degF and its cooling coefficient of performance (cold over heat taken) is 0.70.  gui/tests/coldFromHeat.test.ts
 *  holds both numbers to the evidence of the record in lessonReferences.json. */
export const ABSORPTION_QUOTE = {
  reference: "DOE/EE-1608", table: "Table 2", hotWater_F: 190, hotWater_C: (190 - 32) / 1.8, heatRatio: 0.70,
} as const;

const all = (...v: (number | null)[]): boolean => v.every((x) => x !== null);

/** ENGINE: the pump's shaft work, W (the engine's `W_shaft` kpi is in watts). */
export const pumpWork_W = (r: RunResult | null | undefined): number | null => kpi(r, PUMP.unit, "W_shaft");

/** PAGE: the heat picked up per kg of refrigerant, kJ/kg (the evaporator's duty over the loop's mass flow). */
export function coldPerKg(r: RunResult | null | undefined): number | null {
  const q = energy(r).Qe, m = state(r, EVAPORATOR.outlet).m;
  return all(q, m) && m! > 0 ? q! / m! : null;
}

/** PAGE: the shaft work per kg of refrigerant, kJ/kg, of the compressor. */
export function compressionPerKg(r: RunResult | null | undefined): number | null {
  const w = energy(r).W, m = state(r, COMPRESSOR.outlet).m;
  return all(w, m) && m! > 0 ? w! / m! : null;
}

/** PAGE: the pump's shaft work per kg of liquid, kJ/kg. */
export function pumpPerKg(r: RunResult | null | undefined): number | null {
  const p = pumpWork_W(r), m = state(r, PUMP.outlet).m;
  return all(p, m) && m! > 0 ? p! / 1000 / m! : null;
}

/** PAGE: the volumes of 1 kg of saturated vapor and of 1 kg of saturated liquid at the evaporating pressure, m3/kg:
 *  one over the two densities the valve prints at its outlet (`rho_V_out`, `rho_L_out`). */
export function specificVolumes(r: RunResult | null | undefined): { vapor: number; liquid: number } | null {
  const V = kpi(r, VALVE.unit, "rho_V_out"), L = kpi(r, VALVE.unit, "rho_L_out");
  return all(V, L) && V! > 0 && L! > 0 ? { vapor: 1 / V!, liquid: 1 / L! } : null;
}

/** PAGE: the compressor's shaft work over the pump's, the same mass across the same two pressures (a ratio of two engine powers). */
export function liftCostRatio(r: RunResult | null | undefined): number | null {
  const w = energy(r).W, p = pumpWork_W(r);
  return all(w, p) && p! > 0 ? (w! * 1000) / p! : null;
}

/** PAGE: the pressure ratio the lift spans, high over low, from the two streams the engine printed. */
export function pressureRatio(r: RunResult | null | undefined): number | null {
  const lo = state(r, VALVE.outlet).P, hi = state(r, VALVE.inlet).P;
  return all(lo, hi) && lo! > 0 ? hi! / lo! : null;
}

/** The three temperatures of the reversible bound (K): the heat source, the surroundings (where heat is
 *  rejected) and the cold level.  The first two are rows of the utility records the earlier chapters read
 *  (UTILITY_LEVELS: steamLP supply, coolingWater return); the third is the evaporator's printed saturation temperature. */
export interface BoundTemperatures { Tg: number; T0: number; Te: number }
export function boundTemperatures(r: RunResult | null | undefined): BoundTemperatures | null {
  const steam = UTILITY_LEVELS.find((u) => u.name === "steamLP"), water = UTILITY_LEVELS.find((u) => u.name === "coolingWater");
  const Te = kpi(r, EVAPORATOR.unit, "Tsat");
  return steam && water && Te !== null ? { Tg: steam.tIn, T0: water.tOut, Te } : null;
}

/** PAGE: the heat ratio of a reversible heat-driven refrigerator, (1 - T0/Tg) Te / (T0 - Te): a heat engine between
 *  the source and the surroundings driving a reversible refrigerator between the cold level and the surroundings.
 *  The two factors are those of the earlier chapters; the product is the bound of this chapter. */
export function reversibleHeatRatio(t: BoundTemperatures | null): number | null {
  return t && t.T0 > t.Te && t.Tg > t.T0 ? carnotFactor(t.Tg, t.T0) * (t.Te / (t.T0 - t.Te)) : null;
}

/** PAGE: the two factors of the bound, for the table of the step. */
export function boundFactors(t: BoundTemperatures | null): { engine: number | null; refrigerator: number | null } {
  return t && t.T0 > t.Te && t.Tg > t.T0
    ? { engine: carnotFactor(t.Tg, t.T0), refrigerator: t.Te / (t.T0 - t.Te) }
    : { engine: null, refrigerator: null };
}

/** PAGE: the heat the boiler supplies per kg of motive steam, kJ/kg (the boiler's duty over the steam's mass flow). */
export function boilerPerKg(r: RunResult | null | undefined): number | null {
  const q = kpi(r, BOILER.unit, "Q_kW"), m = state(r, BOILER.outlet).m;
  return all(q, m) && m! > 0 ? q! / m! : null;
}

/** The ejector's input as the Laval chapter builds it: ITS motive state and efficiencies, its recorded heat
 *  capacity of steam for k, the suction state from the engine's cold vapour. */
export function jetInput(r: RunResult | null | undefined): EjectorInput | null {
  const motive = state(r, BOILER.outlet), suction = state(r, EVAPORATOR.outlet);
  if (!all(motive.T, motive.P, suction.T, suction.P)) return null;
  const k = gammaOfCp(cpAt(recordedCp("steam"), motive.T!));
  return { k, MW: ENGINE_GAS.steam.MW, Pm: motive.P!, Tm: motive.T!, Ps: suction.P!, Ts: suction.T!, ...EJECTOR_ETA };
}

/** The Laval chapter's own motive state, for the test that holds the run's boiler to it. */
export const LAVAL_MOTIVE = { P: JET_MOTIVE_P, T: MOTIVE_T_K } as const;

/** MODEL (the Laval chapter's function): kg of cold vapour entrained per kg of motive steam at the run's pressure ratio. */
export function jetEntrainment(r: RunResult | null | undefined): number | null {
  const e = jetInput(r), cr = pressureRatio(r);
  return e && cr !== null ? ejectorEntrainment(e, cr) : null;
}

/** PAGE (mixed origin): the heat ratio of the steam jet, w * (kJ of cold per kg of cold vapour) / (kJ of boiler heat per kg of motive steam). */
export const jetHeatRatio = (r: RunResult | null | undefined): number | null => heatRatioAt(jetEntrainment(r), r);

/** The same product for a given entrainment ratio. */
function heatRatioAt(w: number | null, r: RunResult | null | undefined): number | null {
  const c = coldPerKg(r), b = boilerPerKg(r);
  return w !== null && all(c, b) && b! > 0 ? (w * c!) / b! : null;
}

/** ENGINE (recorded): kg of cold vapour per kg of motive steam of the engine's ejector unit on this duty. */
export const unitEntrainment = (): number => coldJetRow("omega").unit;

/** PAGE: the heat ratio of the steam jet with the unit's entrainment ratio, all three factors from the engine. */
export const unitJetHeatRatio = (r: RunResult | null | undefined): number | null => heatRatioAt(unitEntrainment(), r);

/** PAGE: the compressor machine's COP of cooling on the same run (heat picked up over shaft work), by the one function. */
export function compressorCop(r: RunResult | null | undefined): number | null {
  const e = energy(r);
  return all(e.Qe, e.W) ? e.Qe! / e.W! : null;
}

/** The two records the absorption box quotes, with the line each statement stands on.  gui/tests/coldFromHeat.test.ts
 *  reads both files and holds every needle to its line. */
export const ABSORPTION_RECORDS = [
  { id: "libr", file: "data/standards/parameters/PatekLiBr/LiBr-water.dat", line: 164, needle: "validity",
    says: "lithium bromide in water has a formulation of its own, from 273 to 500 K and up to 75 % of lithium bromide by mass; the engine finds it from the list of components" },
  { id: "libr-source", file: "data/standards/parameters/PatekLiBr/LiBr-water.dat", line: 52, needle: "J. Patek and J. Klomfar",
    says: "source of that formulation: Patek and Klomfar (2006)" },
  { id: "nh3-range", file: "data/standards/parameters/Henry/NH3-water.dat", line: 37, needle: "Trange",
    says: "ammonia in water is a Henry constant with a temperature range of 273 to 373 K" },
  { id: "nh3-dilute", file: "data/standards/parameters/Henry/NH3-water.dat", line: 18, needle: "x_NH3 < 0.05",
    says: "the record's own header: the linear form holds at the dilute end only" },
] as const;
