// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The numbers the glass heat pump is drawn from (C1010): a PURE mapping from a
 *  run of heatPump01_ammonia_cycle (and the saturation row of its properties
 *  run) to the state the kit tweens.  Every dial, thermometer, tint, phase
 *  fraction, zone length and arrow width is a row of that run read through the
 *  functions of heatPumpCycleFacts.ts; this module adds scales, layout and
 *  clamps only.
 *
 *  ENGINE: stream T, P, vapour fraction of the four states; the isentropic
 *  outlet temperature; the duties and the shaft work; the latent and sensible
 *  duty of each exchanger; the valve's volumes; the exergy ledger.
 *  PAGE (marked): the zone split of the condenser's sensible duty, the liquid's
 *  share of the volume after the valve, both coefficients of performance.
 *  DRAWING: the size and shape of every organ, the pipes, the compressor's
 *  mechanism, the beads, the speed of the flow, the level of liquid drawn in an
 *  exchanger slice (1 - vapour fraction), the tint between two engine
 *  temperatures inside a zone.
 */
import type { RunResult } from "../../../../adapters/SolverAdapter.js";
import {
  COMPRESSOR, CONDENSER, EVAPORATOR, STATES, VALVE, carnot, carnotFraction, condenserZones, cops, energy, evaporatorSuperheatShare,
  exergyLedger, g3, g4, g5, kpi, liquidVolumeShare, state, type StateRow,
  KNOBS,
} from "../../heatPumpCycleFacts.js";
import type { GripSpec } from "../../../glassLab/grips.js";
import { clamp01, temperatureScale, tintPosition, type TintScale } from "../sceneKit.js";

/** Drawing scales: the thermometers (K, the hottest corner prints 688.9 K) and the two dials (bar, from the measured box). */
export const HP_SCALES = { T: { lo: 230, hi: 700 }, pLow: 8, pHigh: 40 } as const;
/** The dials of a cycle: the unit they are read in, its size in Pa, the full scale and the ticks of each.  The thermometers are common. */
export interface HpDials { unit: "bar" | "kPa"; Pa: number; low: { max: number; minor: number; major: number }; high: { max: number; minor: number; major: number } }
export const HP_DIALS: Record<"ammonia" | "water", HpDials> = {
  ammonia: { unit: "bar", Pa: 1e5, low: { max: HP_SCALES.pLow, minor: 1, major: 2 }, high: { max: HP_SCALES.pHigh, minor: 5, major: 10 } },
  //  water under vacuum (cold-from-heat): 0.87 to 2.3 kPa in the evaporator, 4.2 to 9.6 kPa in the condenser
  water: { unit: "kPa", Pa: 1e3, low: { max: 4, minor: 0.5, major: 1 }, high: { max: 12, minor: 1, major: 2 } },
};
export const GAUGE_ARC = { from: -0.75 * Math.PI, to: 0.75 * Math.PI } as const;
export const gaugeAngle = (bar_: number, max: number): number => GAUGE_ARC.from + (GAUGE_ARC.to - GAUGE_ARC.from) * clamp01(bar_ / max);
export const thermoFraction = (T: number): number => clamp01((T - HP_SCALES.T.lo) / (HP_SCALES.T.hi - HP_SCALES.T.lo));

/** Geometry, metres, bench at y = 0, the loop in the plane z = 0 (the schematic's arrangement: valve top left, condenser top right is
 *  mirrored here to a rectangle with the condenser on top). */
export const HP_DRAW = {
  evap: { x: 0, y: 0.22, len: 0.8, r: 0.07 },
  cond: { x: 0, y: 0.7, len: 0.8, r: 0.07 },
  valve: { x: -0.62, y: 0.46 },
  comp: { x: 0.62, y: 0.46, r: 0.085, len: 0.2 },
  pipeR: 0.012, slices: 8, beadMax: 14, mistMax: 24, arrowMax: 0.05, thermoLen: 0.16, dialR: 0.05,
} as const;
type P3 = readonly [number, number];
/** The four pipes, along the flow: state 1 leaves the condenser (liquid), 2 leaves the valve, 3 leaves the evaporator, 4 leaves the compressor. */
export const HP_PIPES: Record<1 | 2 | 3 | 4, readonly P3[]> = {
  1: [[-0.4, 0.7], [-0.62, 0.7], [-0.62, 0.51]],
  2: [[-0.62, 0.41], [-0.62, 0.22], [-0.4, 0.22]],
  3: [[0.4, 0.22], [0.62, 0.22], [0.62, 0.375]],
  4: [[0.62, 0.545], [0.62, 0.7], [0.4, 0.7]],
};
/** The point at arc length fraction u of a polyline. */
export function pathPoint(path: readonly P3[], u: number): P3 {
  const seg = path.slice(1).map((b, i) => Math.hypot(b[0] - path[i]![0], b[1] - path[i]![1]));
  let d = clamp01(u) * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i]! || i === seg.length - 1) {
      const f = seg[i]! > 0 ? Math.min(1, d / seg[i]!) : 0, a = path[i]!, b = path[i + 1]!;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    d -= seg[i]!;
  }
  return path[path.length - 1]!;
}

/** The five knobs of the chapter as parts of the plant (C1022).  The range, step and unit are the knob's own; the place is a drawing:
 *  the valve's handwheel sets the superheat (what a thermostatic valve holds), the handle at the condenser's liquid end the subcooling,
 *  the handles on the two exchangers their saturation temperatures, the one on the compressor its efficiency. */
const GRIP_PLACES: Record<string, Pick<GripSpec, "part" | "labelAt"> & { label: string }> = {
  evapT: { label: "evaporating at", part: { kind: "slide", from: [0.06, 0.12, 0.09], to: [0.38, 0.12, 0.09] }, labelAt: "below" },
  condT: { label: "condensing at", part: { kind: "slide", from: [-0.36, 0.6, 0.09], to: [-0.04, 0.6, 0.09] }, labelAt: "below" },
  eta: { label: "isentropic efficiency", part: { kind: "slide", from: [0.5, 0.575, 0.12], to: [0.74, 0.575, 0.12] }, labelAt: "above" },
  superheat: { label: "superheat", part: { kind: "wheel", at: [-0.62, 0.46, 0.05], r: 0.045, turns: 1.5 }, labelAt: "above" },
  subcool: { label: "subcooling", part: { kind: "slide", from: [-0.7, 0.62, 0.05], to: [-0.7, 0.8, 0.05] }, labelAt: "above" },
};
export const HP_GRIPS: readonly GripSpec[] = KNOBS.map((k) => ({ id: k.id, unit: k.unit, min: k.min, max: k.max, step: k.step, ...GRIP_PLACES[k.id]! }));

export type HpSceneState = Record<string, number>;
export type Organ = "evaporator" | "compressor" | "condenser" | "valve";
export const ORGANS: readonly Organ[] = ["valve", "evaporator", "compressor", "condenser"];
export type Phase = "liquid" | "two-phase" | "vapor";
/** The phase of a state, from the engine's vapour fraction. */
export const phaseOf = (vf: number): Phase => (vf <= 1e-9 ? "liquid" : vf >= 1 - 1e-9 ? "vapor" : "two-phase");

export const HP_BANNER =
  "States, duties and work are computed by the engine (a run of the cycle case at 1 kg/s): the tint is temperature, the phase follows its vapor fraction, the condenser zones its duties.  The devices, pipes, compressor's mechanism, beads, speed and liquid level are a drawing, not to scale.";

/** The scene state of a cycle run (null while a run is missing). */
export function sceneState(cycle: RunResult | null | undefined, dome: RunResult | null | undefined): HpSceneState | null {
  const st: StateRow[] = STATES.map((s) => state(cycle, s.stream));
  const zones = condenserZones(cycle, dome), sup = evaporatorSuperheatShare(cycle), e = energy(cycle);
  const Tis = kpi(cycle, COMPRESSOR.unit, "T_out_isen"), Tsc = kpi(cycle, CONDENSER.unit, "Tsat"), Tse = kpi(cycle, EVAPORATOR.unit, "Tsat");
  const vfIn = kpi(cycle, EVAPORATOR.unit, "vf_in"), vol = liquidVolumeShare(cycle);
  if (st.some((x) => x.T === null || x.P === null || x.vf === null) || !zones || sup === null || Tis === null || Tsc === null || Tse === null
    || vfIn === null || vol === null || e.W === null || e.Qe === null || e.Qc === null) return null;
  const Ts = st.map((x) => x.T!);
  const s: HpSceneState = {
    tLo: Math.min(...Ts), tHi: Math.max(...Ts, Tis), Tis, Tsc, Tse,
    Plow: st[2]!.P!, Phigh: st[3]!.P!, vfIn, eSup: sup, liqVol: vol,
    zDry: zones.desup / zones.total, zLat: zones.latent / zones.total, zSub: zones.sub / zones.total,
    W: e.W, Qe: e.Qe, Qc: -e.Qc,
  };
  st.forEach((x, i) => { s[`T${i + 1}`] = x.T!; s[`P${i + 1}`] = x.P!; s[`vf${i + 1}`] = x.vf!; });
  const big = Math.max(s.W!, s.Qe!, s.Qc!);
  s.aW = s.W! / big; s.aQe = s.Qe! / big; s.aQc = s.Qc! / big;
  return s;
}

/** One slice of an exchanger: the liquid level (0..1, drawn as 1 - vapour fraction) and the temperature of its tint (K). */
export interface Slice { liq: number; T: number }
const lerp = (a: number, b: number, f: number): number => a + (b - a) * f;
/** The evaporator, slices left to right (the fluid enters at the left): the two-phase stretch thins its liquid to the exit, then the vapour superheats. */
export function evaporatorSlices(s: HpSceneState, n: number = HP_DRAW.slices): Slice[] {
  const a = 1 - s.eSup!;
  return Array.from({ length: n }, (_, j) => {
    const u = (j + 0.5) / n;
    if (u < a || a <= 0) { const x = lerp(s.vfIn!, 1, u / a); return { liq: clamp01(1 - x), T: s.Tse! }; }
    return { liq: 0, T: lerp(s.Tse!, s.T3!, (u - a) / (1 - a)) };
  });
}
/** The condenser, slices left to right (the fluid enters at the RIGHT): a dry zone cooling to saturation, a zone where liquid gathers, a flooded zone. */
export function condenserSlices(s: HpSceneState, n: number = HP_DRAW.slices): Slice[] {
  const d = s.zDry!, l = s.zLat!;
  return Array.from({ length: n }, (_, j) => {
    const u = 1 - (j + 0.5) / n;
    if (u < d) return { liq: 0, T: lerp(s.T4!, s.Tsc!, u / d) };
    if (u < d + l) return { liq: clamp01((u - d) / l), T: s.Tsc! };
    return { liq: 1, T: lerp(s.Tsc!, s.T1!, (u - d - l) / Math.max(1e-12, s.zSub!)) };
  });
}

/** Beads along a pipe: the count by the engine's phase (dense where liquid, sparse where vapour), the mist after the valve by its vapour fraction. */
export const beadCount = (vf: number): number => (phaseOf(vf) === "liquid" ? HP_DRAW.beadMax : phaseOf(vf) === "vapor" ? 5 : 8);
export const mistCount = (vf2: number): number => Math.round(clamp01(vf2) * HP_DRAW.mistMax);
/** Illustrative bead speed (pipe lengths per second): slow in liquid, fast in vapour.  A drawing. */
export const beadSpeed = (vf: number): number => (phaseOf(vf) === "liquid" ? 0.08 : phaseOf(vf) === "vapor" ? 0.22 : 0.15);

/** The width of each energy arrow, metres: ONE scale, the widest is `arrowMax`. */
export const arrowWidth = (a: number): number => HP_DRAW.arrowMax * clamp01(a);

/** The instruments: four thermometers (stream T) and two dials (stream P), each with the number it reads. */
export interface Instrument { id: string; kind: "thermometer" | "dial"; value: number; unit: "K" | HpDials["unit"]; fraction: number; label: string }
export function instruments(s: HpSceneState, d: HpDials = HP_DIALS.ammonia): Instrument[] {
  const out: Instrument[] = [];
  for (let n = 1; n <= 4; n++) out.push({ id: `thermometer-${n}`, kind: "thermometer", value: s[`T${n}`]!, unit: "K", fraction: thermoFraction(s[`T${n}`]!), label: `${g5(s[`T${n}`]!)} K` });
  out.push({ id: "dial-low", kind: "dial", value: s.Plow! / d.Pa, unit: d.unit, fraction: clamp01(s.Plow! / d.Pa / d.low.max), label: `${g5(s.Plow! / d.Pa)} ${d.unit}` });
  out.push({ id: "dial-high", kind: "dial", value: s.Phigh! / d.Pa, unit: d.unit, fraction: clamp01(s.Phigh! / d.Pa / d.high.max), label: `${g5(s.Phigh! / d.Pa)} ${d.unit}` });
  return out;
}
/** The isentropic-outlet mark on the discharge thermometer: its fraction on the same scale and its label. */
export const isentropicMark = (s: HpSceneState): { fraction: number; label: string } => ({ fraction: thermoFraction(s.Tis!), label: `isentropic ${g5(s.Tis!)} K` });
/** The label of an energy arrow: its magnitude, kW. */
export const arrowLabel = (kind: "Qe" | "W" | "Qc", s: HpSceneState): string =>
  `${kind === "W" ? "shaft work" : kind === "Qe" ? "heat in" : "heat out"} ${g4(s[kind]!)} kW`;

export const tintOf = (s: HpSceneState, T: number): number => tintPosition(T, s.tLo!, s.tHi!);
export const scaleFor = (s: HpSceneState): TintScale => temperatureScale(s.tLo!, s.tHi!);

export interface CardRow { label: string; value: string; origin: "engine" | "page" }
const row = (label: string, value: string, origin: CardRow["origin"] = "engine"): CardRow => ({ label, value, origin });
/** The coefficients of performance and their Carnot bounds, one text for the badge (page arithmetic on engine rows). */
export function badgeRows(cycle: RunResult | null | undefined): CardRow[] {
  const c = cops(energy(cycle)), b = carnot(cycle), f = carnotFraction(cycle);
  return [
    row("COP cooling, Carnot bound, share reached", `${g4(c.cooling)}, ${g4(b.cooling)}, ${g3(f === null ? null : f * 100)} %`, "page"),
    row("COP heating, Carnot bound", `${g4(c.heating)}, ${g4(b.heating)}`, "page"),
  ];
}
/** The card of the picked organ: every line a row of the run (engine) or a marked page quotient. */
export function organCard(cycle: RunResult | null | undefined, dome: RunResult | null | undefined, organ: Organ, d: HpDials = HP_DIALS.ammonia): CardRow[] {
  const k = (u: string, key: string): string => g5(kpi(cycle, u, key));
  const lg = exergyLedger(cycle);
  const destroyed = { valve: lg.valve, evaporator: lg.evaporator, compressor: lg.compressor, condenser: lg.condenser }[organ];
  //  a recorded row keeps no exergy ledger: the line is left out, never drawn as a dash
  const exergy = destroyed === null ? [] : [row("exergy destroyed", `${g4(destroyed)} kW`)];
  const p = (Pa: number | null): string => g5(Pa === null ? null : Pa / d.Pa);
  if (organ === "valve") {
    const a = state(cycle, VALVE.inlet), b = state(cycle, VALVE.outlet);
    return [row("P in, P out", `${p(a.P)} ${d.unit}, ${p(b.P)} ${d.unit}`), row("T in, T out", `${g5(a.T)} K, ${g5(b.T)} K`),
      row("vapor fraction after the valve (mass)", g4(kpi(cycle, VALVE.unit, "vf"))),
      row("liquid share of the volume after the valve", g3(liquidVolumeShare(cycle)), "page"), ...exergy];
  }
  if (organ === "evaporator") {
    return [row("saturation temperature", `${k(EVAPORATOR.unit, "Tsat")} K`), row("duty", `${g4(kpi(cycle, EVAPORATOR.unit, "Q_kW"))} kW`),
      row("latent, sensible", `${g4(kpi(cycle, EVAPORATOR.unit, "Q_latent_kW"))} kW, ${g4(kpi(cycle, EVAPORATOR.unit, "Q_sensible_kW"))} kW`),
      row("vapor fraction in, out", `${g4(kpi(cycle, EVAPORATOR.unit, "vf_in"))}, ${g4(kpi(cycle, EVAPORATOR.unit, "vf_out"))}`), ...exergy];
  }
  if (organ === "compressor") {
    return [row("shaft work", `${g4(kpi(cycle, COMPRESSOR.unit, "W_shaft_kW"))} kW`), row("T in, T out", `${k(COMPRESSOR.unit, "T_in")} K, ${k(COMPRESSOR.unit, "T_out")} K`),
      row("T out, isentropic", `${k(COMPRESSOR.unit, "T_out_isen")} K`), row("pressure ratio, efficiency", `${g4(kpi(cycle, COMPRESSOR.unit, "ratio"))}, ${g4(kpi(cycle, COMPRESSOR.unit, "eta_isen"))}`), ...exergy];
  }
  const z = condenserZones(cycle, dome);
  return [row("duty", `${g4(kpi(cycle, CONDENSER.unit, "Q_kW"))} kW`), row("latent, sensible", `${g4(kpi(cycle, CONDENSER.unit, "Q_latent_kW"))} kW, ${g4(kpi(cycle, CONDENSER.unit, "Q_sensible_kW"))} kW`),
    row("desuperheating, subcooling", `${g4(z?.desup ?? null)} kW, ${g4(z?.sub ?? null)} kW`, "page"),
    row("T in, T out, saturation", `${k(CONDENSER.unit, "T_in")} K, ${k(CONDENSER.unit, "T_out")} K, ${k(CONDENSER.unit, "Tsat")} K`), ...exergy];
}
