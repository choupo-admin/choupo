// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The numbers the glass boiler and condenser are drawn from (C1005 S3): a PURE
 *  mapping from a row of the recorded table (steamCycleEquipmentTable.json, read
 *  through steamCycleEquipmentFacts.ts) to the state the glass kit tweens.
 *
 *  ENGINE: every thermometer, every duty dial, every tint, every phase word and
 *  every line of a card is a row of one recorded run of a shipped case
 *  (boiler01_three_sections, condenser02_surface_vacuum, condenser03_air_in_steam).
 *  PAGE: the sum of the three water duties, the air mole fraction of a stream
 *  (O2 + N2), a duty in MW (kW / 1000), each marked on the card.
 *  NO PHYSICS HERE: the file clamps to scales and lays things out.
 *  DRAWING: the shape and number of tubes, the sizes, the levels, the bubbles,
 *  the haze, the tint between the two ends of a coil (linear in the column).
 *  THE CROSSED BOILER ROW is an EXHIBIT of what the engine does not yet catch
 *  (stack below the feedwater); it carries a flag, a label and a plate, and is
 *  never drawn as a state of the machine.
 *  The ramp, the clamp, the tint position and the range banner are the shared kit's (../sceneKit.ts, imported, not copied).
 */
import { chooseView } from "../../../glassLab/webglProbe.js";
import { CROSSED_SENTENCE, RESISTANCES, SECTIONS, airMoleFraction, controllingOf, crossedRow, distribution, isBoiler, ventOverSteam, type Section } from "../../steamCycleEquipmentChapterFacts.js";
import {
  airFractionsOffered, boilerRow, condenser02Row, condenser03Row, coolantOffered, deaeratorRow, deaeratorRows, GAS_GRID_PER_WATER,
  type BoilerRow, type Condenser02Row, type Condenser03Row, type DeaeratorRow,
} from "../../steamCycleEquipmentFacts.js";
import { clamp01, rampRgb, rangeBanner, tintPosition } from "../sceneKit.js";

export { chooseView, rampRgb, tintPosition };

export type EquipKind = "boiler" | "condenserA" | "condenserB" | "deaerator";
export type EquipState = Record<string, number>;
export type Origin = "engine" | "page";
export interface CardRow { label: string; value: string; origin: Origin }
/** What an instrument reads: its id, its value in the unit the scale uses, and the row of the table it comes from. */
export interface Instrument { id: string; kind: "thermometer" | "dial" | "bar"; value: number; unit: "K" | "MW" | "kmol/h" | "ug/kg" | "y/x"; from: string; origin: Origin }

/** Drawing scales: thermometers (K) per bench, duty dials (MW). */
export const T_SCALE_BOILER = { lo: 250, hi: 1600 } as const;
export const T_SCALE_COND = { lo: 280, hi: 340 } as const;
export const DUTY_MAX_BOILER_MW = 160;
export const DUTY_MAX_COND_MW = 250;
export const GAUGE_ARC = { from: -0.75 * Math.PI, to: 0.75 * Math.PI } as const;
/** The least vapour (or liquid) fraction that still counts as a phase: a classification threshold, not physics. */
export const PHASE_EPS = 1e-3;

export const BANNER =
  "States computed by the engine (a recorded run of the case): every temperature, duty and phase.  The tubes, their number and shape, the sizes, the levels, the bubbles, the haze and the tint between the two ends of a coil are a drawing, not to scale.  Tint scaled to this run's range.";
export const EXHIBIT_BANNER =
  "EXHIBIT, NOT A STATE OF THE MACHINE: the stack leaves colder than the feedwater enters; the engine exits 0 and its second-law line for the heat wire VIOLATES.  " + CROSSED_SENTENCE + ".";
export const bannerFor = (lo: number, hi: number, exhibit = false): string =>
  rangeBanner(`${exhibit ? EXHIBIT_BANNER + "  " : ""}${BANNER.replace("  Tint scaled to this run's range.", "")}`, lo, hi);

export const gaugeAngle = (v: number, max: number): number => GAUGE_ARC.from + (GAUGE_ARC.to - GAUGE_ARC.from) * clamp01(v / max);
export const thermoFraction = (T: number, s: { lo: number; hi: number }): number => clamp01((T - s.lo) / (s.hi - s.lo));
/** `page`: a duty in MW from kW. */
export const mw = (kW: number): number => Math.abs(kW) / 1000;

/** The phase word of a stream from its vapour fraction (the engine's `vf`). */
export type Phase = "liquid" | "two-phase" | "vapour";
export function phaseOf(vf: number): Phase {
  return vf <= PHASE_EPS ? "liquid" : vf >= 1 - PHASE_EPS ? "vapour" : "two-phase";
}
const fmt = (n: number, d = 4): string => (Number.isFinite(n) ? String(Number(n.toPrecision(d))) : "—");
const row = (label: string, value: string, origin: Origin = "engine"): CardRow => ({ label, value, origin });

/** The largest air mole fraction the offered rows hold (the haze's scale, so the densest row is the fullest haze). */
export const AIR_X_MAX: number = Math.max(...airFractionsOffered().map((a) => airMoleFraction(condenser03Row(a)!, "airVent")));

// ---- boiler --------------------------------------------------------------------------------------------------

export interface BoilerView { row: BoilerRow; exhibit: boolean }
/** The row the knob selects, or the labelled crossed exhibit. */
export function boilerView(gas: number, exhibit: boolean): BoilerView | null {
  if (exhibit) return { row: crossedRow(), exhibit: true };
  const r = boilerRow(gas);
  return r ? { row: r, exhibit: false } : null;
}
export const gasKey = (s: Section, end: "in" | "out"): string => `g_${s}_${end}`;
export const waterKey = (s: Section, end: "in" | "out"): string => `w_${s}_${end}`;
export const dutyKey = (s: Section): string => `q_${s}`;

/** The range of every temperature the picture shows (the tint's range). */
export function boilerRange(r: BoilerRow): { lo: number; hi: number } {
  const T: number[] = [r.feedwater_T_K, r.stack_T_K];
  for (const s of SECTIONS) T.push(r.sections[s].T_in, r.sections[s].T_out, r.gas[s].T_in, r.gas[s].T_out);
  return { lo: Math.min(...T), hi: Math.max(...T) };
}
export function boilerState(v: BoilerView): EquipState {
  const r = v.row, rg = boilerRange(r);
  const s: EquipState = { kind: 0, exhibit: v.exhibit ? 1 : 0, tLo: rg.lo, tHi: rg.hi, tsat: r.sections.evaporator.Tsat, stack: r.stack_T_K, feed: r.feedwater_T_K,
    latent: r.sections.evaporator.Q_latent_kW / r.sections.evaporator.Q_kW };
  for (const sec of SECTIONS) {
    s[gasKey(sec, "in")] = r.gas[sec].T_in; s[gasKey(sec, "out")] = r.gas[sec].T_out;
    s[waterKey(sec, "in")] = r.sections[sec].T_in; s[waterKey(sec, "out")] = r.sections[sec].T_out;
    s[dutyKey(sec)] = r.sections[sec].Q_kW;
  }
  return s;
}
export function boilerInstruments(v: BoilerView): Instrument[] {
  const r = v.row;
  const out: Instrument[] = [
    { id: "thermometer-feed", kind: "thermometer", value: r.feedwater_T_K, unit: "K", from: "feedwater_T_K", origin: "engine" },
    { id: "thermometer-drum", kind: "thermometer", value: r.sections.evaporator.Tsat, unit: "K", from: "sections.evaporator.Tsat", origin: "engine" },
    { id: "thermometer-steam", kind: "thermometer", value: r.sections.superheater.T_out, unit: "K", from: "sections.superheater.T_out", origin: "engine" },
    { id: "thermometer-stack", kind: "thermometer", value: r.stack_T_K, unit: "K", from: "stack_T_K", origin: "engine" },
  ];
  for (const sec of SECTIONS) out.push({ id: `dial-${sec}`, kind: "dial", value: mw(r.sections[sec].Q_kW), unit: "MW", from: `sections.${sec}.Q_kW`, origin: "page" });
  return out;
}
export function boilerCard(v: BoilerView): CardRow[] {
  const r = v.row, rows: CardRow[] = [];
  if (v.exhibit) rows.push(row("EXHIBIT", `${CROSSED_SENTENCE}; the engine's second-law line of the heat wire VIOLATES`));
  rows.push(row("gas per water", fmt(r.gas_per_water)));
  rows.push(row("laws", Object.entries(r.laws).map(([k, x]) => `${k} ${x}`).join(", ")));
  rows.push(row("stack, feedwater", `${fmt(r.stack_T_K, 5)} K, ${fmt(r.feedwater_T_K, 5)} K${isBoiler(r) ? "" : " (stack below the feedwater)"}`));
  for (const sec of SECTIONS) {
    const x = r.sections[sec];
    rows.push(row(`${sec}: duty (latent, sensible)`, `${fmt(x.Q_kW / 1000)} MW (${fmt(x.Q_latent_kW / 1000)}, ${fmt(x.Q_sensible_kW / 1000)})`));
    rows.push(row(`${sec}: water in, out`, `${fmt(x.T_in, 5)} K, ${fmt(x.T_out, 5)} K${sec === "evaporator" ? ", boiling at Tsat" : ""}`));
    rows.push(row(`${sec}: gas in, out`, `${fmt(r.gas[sec].T_in, 5)} K, ${fmt(r.gas[sec].T_out, 5)} K`));
  }
  rows.push(row("circulation in the drum", "not solved by the engine: drawn as a schematic", "page"));
  return rows;
}

// ---- condenser, bench A (pure steam: geometry, U and the film) --------------------------------------------------------

export function condenserARow(coolantK: number): Condenser02Row | null {
  const r = condenser02Row(coolantK);
  return r && r.rc === 0 ? r : null;
}
export function condenserAState(r: Condenser02Row): EquipState {
  return { kind: 1, exhibit: 0, tLo: r.coolant_T_K, tHi: r.Tsat, tsat: r.Tsat, twall: r.T_wall, tcool: r.coolant_T_K, q: -r.Q_kW, vfOut: r.vf_out, vfIn: r.vf_in,
    shFilm: r.resistance_shares.R_film, shWall: r.resistance_shares.R_wall, shCool: r.resistance_shares.R_coolant, ctrl: r.controllingResistanceCode };
}
export function condenserAInstruments(r: Condenser02Row): Instrument[] {
  return [
    { id: "thermometer-coolant", kind: "thermometer", value: r.coolant_T_K, unit: "K", from: "coolant_T_K", origin: "engine" },
    { id: "thermometer-wall", kind: "thermometer", value: r.T_wall, unit: "K", from: "T_wall", origin: "engine" },
    { id: "thermometer-sat", kind: "thermometer", value: r.Tsat, unit: "K", from: "Tsat", origin: "engine" },
    { id: "dial-duty", kind: "dial", value: mw(r.Q_kW), unit: "MW", from: "Q_kW", origin: "page" },
  ];
}
export function condenserACard(r: Condenser02Row): CardRow[] {
  return [
    row("duty", `${fmt(mw(r.Q_kW))} MW (capacity ${fmt(r.Q_capacity_kW / 1000)} MW)`),
    row("steam in, out", `${phaseOf(r.vf_in)} (vf ${fmt(r.vf_in)}), ${phaseOf(r.vf_out)} (vf ${fmt(r.vf_out)})`),
    row("Tsat, T wall, coolant", `${fmt(r.Tsat, 5)} K, ${fmt(r.T_wall, 5)} K, ${fmt(r.coolant_T_K, 5)} K`),
    row("h condensation, dT film", `${fmt(r.h_condensation)} W/(m2 K), ${fmt(r.dT_film)} K`),
    row("U overall", `${fmt(r.U_overall)} W/(m2 K)`),
    row("share of R: film, wall, coolant", `${fmt(r.resistance_shares.R_film, 3)}, ${fmt(r.resistance_shares.R_wall, 3)}, ${fmt(r.resistance_shares.R_coolant, 3)}`),
    row("controlling resistance (code)", String(r.controllingResistanceCode)),
    row("coolant", "the engine holds the coolant at one temperature; the film's thickness is a drawing", "page"),
  ];
}

// ---- condenser, bench B (steam with air: main zone, air-cooling zone, hotwell) ---------------------------------------------

export function condenserBRow(air: number): Condenser03Row | null {
  const r = condenser03Row(air);
  return r && r.rc === 0 ? r : null;
}
export function condenserBState(r: Condenser03Row): EquipState {
  const T = [r.streams.exhaust.T, r.streams.hotwell.T, r.streams.airVent.T, r.streams.ventCold.T, r.streams.drain.T, r.streams.ventOut.T];
  const xAir = airMoleFraction(r, "airVent");
  return {
    kind: 2, exhibit: 0, tLo: Math.min(...T), tHi: Math.max(...T), tExh: r.streams.exhaust.T, tHot: r.streams.hotwell.T, tVent: r.streams.airVent.T, tCold: r.streams.ventCold.T,
    tDrain: r.streams.drain.T, tOut: r.streams.ventOut.T, vfCold: r.streams.ventCold.vf, vfHot: r.streams.hotwell.vf, vfVent: r.streams.airVent.vf,
    phCold: phaseCode(r.streams.ventCold.vf), qMain: -r.Q_kW.condenser, qAir: -r.Q_kW.airCooler, xAir, haze: clamp01(xAir / AIR_X_MAX),
  };
}
export function condenserBInstruments(r: Condenser03Row): Instrument[] {
  return [
    { id: "thermometer-exhaust", kind: "thermometer", value: r.streams.exhaust.T, unit: "K", from: "streams.exhaust.T", origin: "engine" },
    { id: "thermometer-vent", kind: "thermometer", value: r.streams.airVent.T, unit: "K", from: "streams.airVent.T", origin: "engine" },
    { id: "thermometer-cold", kind: "thermometer", value: r.streams.ventCold.T, unit: "K", from: "streams.ventCold.T", origin: "engine" },
    { id: "thermometer-hotwell", kind: "thermometer", value: r.streams.hotwell.T, unit: "K", from: "streams.hotwell.T", origin: "engine" },
    { id: "dial-main", kind: "dial", value: mw(r.Q_kW.condenser), unit: "MW", from: "Q_kW.condenser", origin: "page" },
    { id: "dial-air", kind: "dial", value: mw(r.Q_kW.airCooler), unit: "MW", from: "Q_kW.airCooler", origin: "page" },
  ];
}
export function condenserBCard(r: Condenser03Row): CardRow[] {
  const s = r.streams;
  return [
    row("air in the steam", `${fmt(r.air_fraction)} (mole fraction)`),
    row("exhaust", `${phaseOf(s.exhaust.vf)}, ${fmt(s.exhaust.T, 5)} K, ${fmt(s.exhaust.F_kmol_s)} kmol/s`),
    row("main zone: hotwell", `${phaseOf(s.hotwell.vf)}, ${fmt(s.hotwell.T, 5)} K, O2 ${fmt(r.O2_ug_per_kg.hotwell)} ug/kg`),
    row("main zone: vent", `${phaseOf(s.airVent.vf)}, ${fmt(s.airVent.T, 5)} K, ${fmt(s.airVent.F_kmol_s)} kmol/s`),
    row("air-cooling zone: out", `${phaseOf(s.ventCold.vf)} (vf ${fmt(s.ventCold.vf, 3)}), ${fmt(s.ventCold.T, 5)} K`),
    row("air-cooling zone: drain", `${phaseOf(s.drain.vf)}, ${fmt(s.drain.T, 5)} K, O2 ${fmt(r.O2_ug_per_kg.drain)} ug/kg`),
    row("vent to the vacuum system", `${phaseOf(s.ventOut.vf)}, ${fmt(s.ventOut.T, 5)} K, ${fmt(s.ventOut.F_kmol_s)} kmol/s`),
    row("duty: main zone, air zone", `${fmt(mw(r.Q_kW.condenser))} MW, ${fmt(mw(r.Q_kW.airCooler))} MW`, "page"),
    row("air mole fraction of the main-zone vent (haze)", fmt(airMoleFraction(r, "airVent")), "page"),
    row("steam per mole of air, main zone, vent", `${fmt(r.steam_per_mole_air.airVent ?? NaN)}, ${fmt(r.steam_per_mole_air.ventOut ?? NaN)}`),
    row("air exaggerated", "1 % of air is chosen to be visible; a tight condenser leaks far less", "page"),
  ];
}

/** The knob values the glass offers (the chapter's own grids, read from the table). */
export const GAS_OFFERED: readonly number[] = GAS_GRID_PER_WATER;
export const COOLANT_OFFERED: readonly number[] = coolantOffered();

/** The bar (0 film, 1 wall, 2 coolant: the order of the drawing) the engine's controlling-resistance code names. */
export function ctrlBar(code: number): number {
  return RESISTANCES.indexOf(controllingOf({ controllingResistanceCode: code } as Condenser02Row));
}
/** The phase of a stream as a number the kit can tween (0 liquid, 1 two-phase, 2 vapour). */
export const phaseCode = (vf: number): number => (phaseOf(vf) === "liquid" ? 0 : phaseOf(vf) === "two-phase" ? 1 : 2);

// ---- deaerator (C1005 S4): a tank under a spray dome; the vent and the deaerated water of one recorded run ---------------------

export const GASES = ["O2", "N2", "CO2"] as const;
export type Gas = (typeof GASES)[number];
/** The mixed temperature's thermometer (K); a drawing scale, wide enough for every row. */
export const T_SCALE_DEA = { lo: 360, hi: 380 } as const;
const dRows = (): DeaeratorRow[] => deaeratorRows();
/** The vent dial's full scale, kmol/h: the largest recorded vent rounded up to a multiple of 5 (a drawing scale). */
export const VENT_MAX_KMOL_H: number = Math.ceil(Math.max(...dRows().map((r) => r.vent_kmol_h)) / 5) * 5;
/** The range of the residual oxygen over the recorded runs, ug/kg: the log tint of the deaerated water runs from its low end to its high end. */
export const DO_RANGE = { lo: Math.min(...dRows().map((r) => r.residual_ug_per_kg.O2)), hi: Math.max(...dRows().map((r) => r.residual_ug_per_kg.O2)) } as const;
/** The range of the oxygen mole fraction of the vent over the recorded runs: the log tint of the plume. */
export const VENT_O2_RANGE = { lo: Math.min(...dRows().map((r) => r.vent_composition.O2!)), hi: Math.max(...dRows().map((r) => r.vent_composition.O2!)) } as const;
/** The decades the y-over-x bars span (the decade below the smallest and above the largest ratio of any recorded row, any gas). */
export const YX_DECADES = ((): { lo: number; hi: number } => {
  const v = dRows().flatMap((r) => GASES.map((g) => distribution(r, g)));
  return { lo: Math.floor(Math.log10(Math.min(...v))), hi: Math.ceil(Math.log10(Math.max(...v))) };
})();
/** Position of x on a logarithmic scale between lo and hi, in [0, 1] (a drawing: where the tint and the bars sit). */
export const logFraction = (x: number, lo: number, hi: number): number => clamp01((Math.log10(x) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)));
/** The verdict words of the laws as the table prints them, with the number the scene tweens. */
export const LAW_WORDS = ["HOLDS", "NOT_JUDGED", "VIOLATES"] as const;
export const lawCode = (word: string): number => { const i = (LAW_WORDS as readonly string[]).indexOf(word); return i < 0 ? 3 : i; };
export const lawWord = (code: number): string => LAW_WORDS[code] ?? "OTHER";

export const DEA_BANNER =
  "States computed by the engine (a recorded run of deaerator01_single_stage): the temperature, the vent flow, the mole fractions of the three gases and, by the generator's division, the residual in ug/kg.  The dome, the trays, the droplets, the sizes, the water level and the plume are a drawing, not to scale; the engine solves ONE equilibrium stage.";
export function deaeratorBanner(): string {
  return `${DEA_BANNER}  Tints are logarithmic over the recorded runs: the water, from ${Number(DO_RANGE.lo.toPrecision(3))} to ${Number(DO_RANGE.hi.toPrecision(3))} ug/kg of oxygen; the plume, from ${Number(VENT_O2_RANGE.lo.toPrecision(3))} to ${Number(VENT_O2_RANGE.hi.toPrecision(3))} of oxygen by mole.`;
}

export function deaeratorRowFor(steam: number): DeaeratorRow | null {
  const r = deaeratorRow(steam);
  return r && r.rc === 0 ? r : null;
}
export function deaeratorState(r: DeaeratorRow): EquipState {
  return {
    kind: 3, exhibit: 0, tLo: DO_RANGE.lo, tHi: DO_RANGE.hi, steam: r.steam_kmol_h, tMix: r.T_K, vOverF: r.V_over_F, vent: r.vent_kmol_h,
    doO2: r.residual_ug_per_kg.O2, doN2: r.residual_ug_per_kg.N2, doCO2: r.residual_ug_per_kg.CO2, ventO2: r.vent_composition.O2!,
    yxO2: distribution(r, "O2"), yxN2: distribution(r, "N2"), yxCO2: distribution(r, "CO2"), energy: lawCode(r.laws.energy ?? ""),
  };
}
export function deaeratorInstruments(r: DeaeratorRow): Instrument[] {
  const out: Instrument[] = [
    { id: "thermometer-mix", kind: "thermometer", value: r.T_K, unit: "K", from: "T_K", origin: "engine" },
    { id: "dial-vent", kind: "dial", value: r.vent_kmol_h, unit: "kmol/h", from: "vent_kmol_h", origin: "engine" },
    { id: "bar-residual", kind: "bar", value: r.residual_ug_per_kg.O2, unit: "ug/kg", from: "residual_ug_per_kg.O2", origin: "page" },
  ];
  for (const g of GASES) out.push({ id: `bar-yx-${g}`, kind: "bar", value: distribution(r, g), unit: "y/x", from: `vent_composition.${g}`, origin: "page" });
  return out;
}
export function deaeratorCard(r: DeaeratorRow): CardRow[] {
  const rows: CardRow[] = [
    row("steam fed (the run's input)", `${fmt(r.steam_kmol_h)} kmol/h`),
    row("mixture", `${fmt(r.T_K, 6)} K, vapour fraction ${fmt(r.V_over_F)}`),
    row("vent", `${fmt(r.vent_kmol_h)} kmol/h; ${fmt(ventOverSteam(r), 3)} of the steam fed (page: vent over steam)`),
  ];
  for (const g of GASES) {
    rows.push(row(`${g}: vent, water (mole fraction)`, `${fmt(r.vent_composition[g]!, 4)}, ${fmt(r.deaerated_composition[g]!, 4)}`));
    rows.push(row(`${g}: y over x (page), residual`, `${fmt(distribution(r, g), 4)}, ${fmt(r.residual_ug_per_kg[g], 4)} ug/kg (generator's division)`, "page"));
  }
  rows.push(row("residual x vent, O2, N2, CO2", GASES.map((g) => fmt(r.residual_x_vent[g], 4)).join(", "), "page"));
  rows.push(row("laws", Object.entries(r.laws).map(([k, x]) => `${k} ${x}`).join(", ")));
  if (r.laws.energy === "NOT_JUDGED") rows.push(row("energy", "NOT_JUDGED: the case declares no duty, so the engine does not judge the energy balance", "page"));
  rows.push(row("trays and droplets", "one equilibrium stage in the engine; the trays and the spray are a drawing", "page"));
  rows.push(row("Henry advisory", "the engine's log may print advisories for iterates above the temperature range of the oxygen data; the scene does not show them", "page"));
  return rows;
}
