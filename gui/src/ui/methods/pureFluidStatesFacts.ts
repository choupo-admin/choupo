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

/*---------------------------------------------------------------------------*\
  pureFluidStatesFacts -- what the chapter "States of a pure fluid" reads from
  five engine runs of water, and the arithmetic of its problems.

  THE WITNESSES
    water   props/thermo/refEoS02_water_saturation_phases (choupoProps): the
            liquid and the vapour of IAPWS-95 at 450 K on the saturation line;
            read through the SAME function as the chapter on the Gibbs energy
            (waterFacts), so the numbers are one set.
    dome    props/steam/steam04_rankine_dome (choupoProps, IAPWS-IF97): the
            saturation line from the triple point to just under the critical
            point (saturation.csv), and the 80 bar plateau (plateau.csv); read
            through the SAME readers as the chapter on the steam cycle
            (rankineCycleFacts.ts), so the dome is one set.
    domeAt  the same case with its plateau moved to the temperature of the
            expansion's exhaust (the page's override, as the steam-cycle page
            moves it to its own boiler): the saturated legs at that state.
    flash   props/thermo/flashSpec01_wet_steam_expansion (choupoProps): four
            states fixed by a pair of variables, the vapour fraction the
            engine publishes for each.
    phase   props/scan/phase01_water_full (choupoProps): the pressure-
            temperature diagram of water with the fusion and sublimation
            curves, the triple point and the critical point.

  NO PROPERTY OF WATER IS EVALUATED HERE.  The quality from an entropy or an
  enthalpy, the slope of the saturation line by a central difference, the
  latent heat as T times the entropy difference, the superheat and the
  subcooling are the page's declared arithmetic on the engine's numbers.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import type { ScalarOverride } from "../../case/methodRun.js";
import { PURE_PROBLEM_DATA } from "./pureFluidStatesLesson.js";
import { csvOf, parseCsv, PROPS_FILE } from "./rankineCycleFacts.js";

export const PURE_DOME_CASE = "props/steam/steam04_rankine_dome";
export const PURE_FLASH_CASE = "props/thermo/flashSpec01_wet_steam_expansion";
export const PURE_PHASE_CASE = "props/scan/phase01_water_full";
export { GIBBS_WATER_CASE as PURE_WATER_CASE } from "./gibbsChemicalPotentialFacts.js";

const num = (v: string | undefined): number => (v === undefined || v.trim() === "" ? NaN : Number(v));
const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

// ---- the saturation line of the dome run, all columns ---------------------------------

/** ENGINE: one row of saturation.csv in SI (K, Pa, m3/kg, J/kg, J/(kg K)). */
export interface SatRow { T: number; psat: number; v_f: number; v_g: number; h_f: number; h_g: number; s_f: number; s_g: number; h_fg: number }

export function satRows(r: RunResult | null | undefined, file = "saturation.csv"): SatRow[] {
  const f = r?.csvFiles;
  const key = f && Object.keys(f).find((k) => k === file || k.endsWith("/" + file));
  if (key === undefined || !f) return [];
  const t = parseCsv(f[key]!);
  return t.rows.map((x) => ({
    T: num(x["T"]), psat: num(x["psat"]), v_f: num(x["v_f"]), v_g: num(x["v_g"]), h_f: num(x["h_f"]),
    h_g: num(x["h_g"]), s_f: num(x["s_f"]), s_g: num(x["s_g"]), h_fg: num(x["h_fg"]),
  })).filter((p) => Object.values(p).every(Number.isFinite));
}

/** The temperatures the vapour-pressure table is read at: the row of the run nearest each one is shown, with its own T. */
export const TABLE_TARGETS_K = [273.16, 373.15, 450, 550, 600, 640] as const;

export interface TableRow { index: number; row: SatRow }
/** PAGE: the rows of the engine's table nearest the targets, then the last row; no value is interpolated. */
export function tableRows(rows: readonly SatRow[]): TableRow[] {
  if (rows.length < 3) return [];
  const idx = new Set<number>();
  for (const t of TABLE_TARGETS_K) {
    let best = 0;
    rows.forEach((r, i) => { if (Math.abs(r.T - t) < Math.abs(rows[best]!.T - t)) best = i; });
    idx.add(best);
  }
  idx.add(rows.length - 1);
  return [...idx].sort((a, b) => a - b).map((i) => ({ index: i, row: rows[i]! }));
}

export interface Clapeyron {
  T: number;
  /** PAGE: central difference of the engine's psat on the two neighbouring rows, Pa/K */
  slope: number;
  /** PAGE: h_fg / (T (v_g - v_f)) of the same row, Pa/K */
  rhs: number;
  /** PAGE: slope / rhs */
  ratio: number;
  h_fg: number; dv: number;
  psat: number;
}
/** PAGE: the Clapeyron check at the interior row nearest `targetK`. */
export function clapeyronAt(rows: readonly SatRow[], targetK = 373.15): Clapeyron | null {
  if (rows.length < 3) return null;
  let best = 1;
  for (let i = 1; i < rows.length - 1; i++) if (Math.abs(rows[i]!.T - targetK) < Math.abs(rows[best]!.T - targetK)) best = i;
  const a = rows[best - 1]!, b = rows[best]!, c = rows[best + 1]!;
  const slope = (c.psat - a.psat) / (c.T - a.T);
  const dv = b.v_g - b.v_f;
  const rhs = b.h_fg / (b.T * dv);
  return { T: b.T, slope, rhs, ratio: slope / rhs, h_fg: b.h_fg, dv, psat: b.psat };
}

// ---- the pressure-temperature diagram ------------------------------------------------

export interface PhasePoint { T: number; P: number }
export interface PhaseDiagram {
  saturation: PhasePoint[]; sublimation: PhasePoint[]; fusion: PhasePoint[];
  /** ENGINE: the critical point and the triple point of the diagram's run */
  critical: PhasePoint; triple: PhasePoint;
}
export function phaseDiagram(r: RunResult | null | undefined): PhaseDiagram | null {
  const t = csvOf(r, "phase.csv");
  if (!t) return null;
  const by = (c: string): PhasePoint[] =>
    t.rows.filter((x) => x["curve"] === c).map((x) => ({ T: num(x["T"]), P: num(x["P"]) })).filter((p) => Number.isFinite(p.T) && Number.isFinite(p.P));
  const critical = by("critical")[0], triple = by("triple")[0];
  if (!critical || !triple) return null;
  return { saturation: by("saturation"), sublimation: by("sublimation"), fusion: by("fusion"), critical, triple };
}

// ---- the states fixed by a pair of variables -----------------------------------------

export const FLASH_OPS = ["expand", "throttle", "halfBoil", "dewP"] as const;
/** The pair each operation fixes a state by, as the case declares it (system/propsDict `pair`); held to the dictionary by a test. */
export const FLASH_PAIRS: Readonly<Record<(typeof FLASH_OPS)[number], { pair: string; given: string }>> = {
  expand: { pair: "P, S", given: "0.1 bar and the entropy of the 80 bar, 773.15 K steam" },
  throttle: { pair: "P, H", given: "1 bar and the enthalpy of liquid water at 10 bar, 450 K" },
  halfBoil: { pair: "P, vapour fraction", given: "1 atm and a vapour fraction of 0.5" },
  dewP: { pair: "T, vapour fraction", given: "373.15 K and a vapour fraction of 1" },
};
export interface FlashState {
  T: number; P: number; x: number; h: number; s: number; plateau: boolean;
  /** ENGINE: the state the turbine's inlet is taken from, for `expand`. */
  refT: number | null; refP: number | null;
}
export function flashStates(r: RunResult | null | undefined): Record<string, FlashState> | null {
  if (!r) return null;
  const out: Record<string, FlashState> = {};
  for (const name of FLASH_OPS) {
    const d = r.operationResults?.find((o) => o.name === name)?.diagnostics;
    if (!d) return null;
    const [T, P, x, h, s] = [fin(d["T"]), fin(d["P"]), fin(d["vaporFraction"]), fin(d["H_per_mass"]), fin(d["S_per_mass"])];
    if ([T, P, x, h, s].some((v) => v === null)) return null;
    out[name] = { T: T!, P: P!, x: x!, h: h!, s: s!, plateau: d["onSaturationPlateau"] === 1, refT: fin(d["ref_T"]), refP: fin(d["ref_P"]) };
  }
  return out;
}

/** Overrides of the dome case that move its plateau to the temperature `T` (K): the saturated legs of the exhaust's state. */
export function plateauOverrides(T: number | null): ScalarOverride[] {
  if (T === null) return [];
  return [
    { file: PROPS_FILE, key: "from", value: T, occurrence: 3, unit: "K" },
    { file: PROPS_FILE, key: "to", value: T + 1e-6, occurrence: 3, unit: "K" },
  ];
}

export interface Lever {
  T: number;
  /** ENGINE: saturated legs at the state's temperature (SI) */
  leg: SatRow;
  /** ENGINE: the vapour fraction the flash publishes */
  xEngine: number;
  /** PAGE: the lever rule on the entropy and on the enthalpy of the state */
  xFromS: number; xFromH: number;
  /** PAGE: the specific volume by the lever rule on the legs, m3/kg (the flash does not print it) */
  v: number;
}
export function leverFacts(flash: Record<string, FlashState> | null, at: RunResult | null | undefined): Lever | null {
  const st = flash?.["expand"];
  const leg = satRows(at, "plateau.csv")[0];
  if (!st || !leg) return null;
  const xFromS = (st.s - leg.s_f / 1000) / ((leg.s_g - leg.s_f) / 1000);
  const xFromH = (st.h - leg.h_f / 1000) / ((leg.h_g - leg.h_f) / 1000);
  return { T: st.T, leg, xEngine: st.x, xFromS, xFromH, v: (1 - st.x) * leg.v_f + st.x * leg.v_g };
}

/** PAGE: superheat and subcooling at the boiler pressure of the dome run: T less Tsat, Tsat less T, K. */
export function boilerOffsets(tsat: number | null, steamT: number | null, liquidT: number | null): { superheat: number; subcooling: number } | null {
  if (tsat === null || steamT === null || liquidT === null) return null;
  return { superheat: steamT - tsat, subcooling: tsat - liquidT };
}

// ---- the problems: new states, the worked solution apart from the statement ----------

export const PURE_PROBLEM = PURE_PROBLEM_DATA;

export function solveQuality(): { x: number; vf: number; vg: number } {
  const q = PURE_PROBLEM.quality;
  const x = (q.v - q.v_f) / (q.v_g - q.v_f);
  return { x, vf: (1 - x) * q.v_f, vg: x * q.v_g };
}
export function solveClapeyron(): { dv: number; slope: number } {
  const c = PURE_PROBLEM.clapeyron;
  const dv = c.v_g - c.v_f;
  return { dv, slope: c.h_fg / (c.T * dv) };
}
export function solveOffsets(): { superheat: number; subcooling: number } {
  const o = PURE_PROBLEM.offsets;
  return { superheat: o.Tsteam - o.Tsat, subcooling: o.Tsat - o.Tliquid };
}
