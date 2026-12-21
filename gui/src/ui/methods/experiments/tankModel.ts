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
  tankModel -- Experiment 2 of the page `thermo-experiments`: the sealed tank
  of water (docs/design/c679-thermo-virtual-labs.md section 5.3; BACKLOG C679).

  A rigid, sealed tank holds water and its vapour.  Heating moves the state
  along a line of constant mass density rho = m / V, that is of constant
  specific volume v = 1 / rho.

  ENGINE (one run of props/steam/steam05_rigid_tank_isochore, read from its
  CSV files):
    saturation.csv        IAPWS-IF97 saturation line: T, psat, v_f, v_g, h_f, h_g
    fill<rho>_<T>.csv     IAPWS-95 single-phase state (T, rho): p, u
    joinIF97.csv, joinIAPWS95.csv  psat of the two formulations at 640 K

  PAGE (marked `page` on the screen), each line shown there:
    quality              x = (v - v_f) / (v_g - v_f)          lever rule on v
    liquid volume fraction  eps = (1 - x) v_f / v
    internal energy      u = (1 - x) u_f + x u_g,  u_f = h_f - psat v_f,
                         u_g = h_g - psat v_g
    heat added           Q = m (u - u_start)       rigid, closed: w = 0
    the join             the temperature at which x leaves [0, 1], linear
                         between two engine rows
  Between two rows of the saturation scan the page interpolates linearly in T;
  the rows are 2.5 K apart.  A fill whose line never leaves the dome in the
  scan (the critical fill) has no join: it ends in the critical region.
\*---------------------------------------------------------------------------*/

export const TANK_WITNESS = "props/steam/steam05_rigid_tank_isochore";
/** the fills with a single-phase continuation in the case, kg/m3 */
export const TANK_FILLS = [150, 322, 500] as const;
export type TankFill = (typeof TANK_FILLS)[number];
/** the temperatures of the single-phase continuation of those fills, K */
export const TANK_CONTINUATION_T = [650, 700, 750] as const;
/** the liquid-full vessel of problem 1 and its two engine states, kg/m3 and K */
export const TANK_FULL_RHO = 700;
export const TANK_FULL_T = [590, 650] as const;
export const TANK_T_START = 373.15;

export interface SatRow { T: number; psat: number; vf: number; vg: number; hf: number; hg: number }
export interface ContRow { rho: number; T: number; p: number; u: number }
export interface TankData {
  dome: SatRow[];
  continuation: ContRow[];
  joinIF97: { T: number; psat: number } | null;
  joinIAPWS95: { T: number; psat: number } | null;
}

/** A source of the case's CSV text by file name (a RunResult's csvFiles, or a recorded fixture). */
export type CsvSource = (name: string) => string | undefined;

function table(text: string | undefined): Record<string, number>[] {
  if (!text) return [];
  const lines = text.split("\n").map((l) => l.trim()).filter((l) => l !== "");
  const head = (lines[0] ?? "").split(",");
  return lines.slice(1).map((l) => Object.fromEntries(l.split(",").map((c, i) => [head[i] ?? String(i), Number(c)])));
}

/** ENGINE: the numbers of the run, in SI (K, Pa, m3/kg, J/kg). */
export function readTankRun(csv: CsvSource): TankData {
  const dome = table(csv("saturation.csv")).map((r) => ({
    T: r["T"]!, psat: r["psat"]!, vf: r["v_f"]!, vg: r["v_g"]!, hf: r["h_f"]!, hg: r["h_g"]!,
  })).filter((r) => Object.values(r).every(Number.isFinite));
  const continuation: ContRow[] = [];
  for (const rho of [...TANK_FILLS, TANK_FULL_RHO]) {
    for (const T of new Set<number>([...TANK_CONTINUATION_T, ...TANK_FULL_T])) {
      const r = table(csv(`fill${rho}_${T}.csv`))[0];
      if (r && [r["T"], r["rho"], r["p"], r["u"]].every((x) => Number.isFinite(x)))
        continuation.push({ rho: r["rho"]!, T: r["T"]!, p: r["p"]!, u: r["u"]! });
    }
  }
  const one = (name: string): { T: number; psat: number } | null => {
    const r = table(csv(name))[0];
    return r && Number.isFinite(r["T"]) && Number.isFinite(r["psat"]) ? { T: r["T"]!, psat: r["psat"]! } : null;
  };
  return { dome, continuation, joinIF97: one("joinIF97.csv"), joinIAPWS95: one("joinIAPWS95.csv") };
}

export type TankPhase = "two-phase" | "liquid" | "vapour" | "one-phase";

export interface TankState {
  T: number;
  /** Pa */
  p: number;
  phase: TankPhase;
  /** vapour quality (mass fraction), two-phase only */
  x: number | null;
  /** liquid volume fraction: the level of the sight glass; null where there is no meniscus */
  level: number | null;
  /** J/kg */
  u: number;
  /** where the numbers come from */
  by: "engine+page" | "engine";
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

/** PAGE: the saturation values at T, linear between the two rows that bracket it. */
export function satAt(dome: readonly SatRow[], T: number): SatRow | null {
  if (dome.length < 2 || T < dome[0]!.T || T > dome[dome.length - 1]!.T) return null;
  let i = dome.findIndex((r) => r.T >= T);
  if (i <= 0) i = 1;
  const a = dome[i - 1]!, b = dome[i]!, k = (T - a.T) / (b.T - a.T);
  return { T, psat: lerp(a.psat, b.psat, k), vf: lerp(a.vf, b.vf, k), vg: lerp(a.vg, b.vg, k), hf: lerp(a.hf, b.hf, k), hg: lerp(a.hg, b.hg, k) };
}

/** PAGE: the quality of the tank at a saturation row; outside [0, 1] the tank is one phase. */
export const qualityAt = (r: SatRow, rho: number): number => (1 / rho - r.vf) / (r.vg - r.vf);

/** PAGE: the state of the two-phase tank at a saturation row (the quality is inside [0, 1]). */
export function twoPhaseAt(r: SatRow, rho: number): TankState {
  const v = 1 / rho, x = qualityAt(r, rho);
  const uf = r.hf - r.psat * r.vf, ug = r.hg - r.psat * r.vg;
  return { T: r.T, p: r.psat, phase: "two-phase", x, level: ((1 - x) * r.vf) / v, u: (1 - x) * uf + x * ug, by: "engine+page" };
}

export interface TankJoin {
  /** K, PAGE: where the last phase is gone */
  T: number;
  /** the phase that remains */
  phase: "liquid" | "vapour";
}

/** PAGE: the join of a fill, or null where the line stays inside the scanned dome (the critical fill). */
export function joinOf(dome: readonly SatRow[], rho: number): TankJoin | null {
  for (let i = 1; i < dome.length; i++) {
    const xa = qualityAt(dome[i - 1]!, rho), xb = qualityAt(dome[i]!, rho);
    for (const edge of [0, 1] as const) {
      if ((xa - edge) * (xb - edge) < 0 || (xb === edge && xa !== edge)) {
        const k = (edge - xa) / (xb - xa);
        return { T: lerp(dome[i - 1]!.T, dome[i]!.T, k), phase: edge === 0 ? "liquid" : "vapour" };
      }
    }
  }
  return null;
}

/** The temperatures a fill can be read at: every dome row with the line inside the dome, then the engine's continuation. */
export function readableT(data: TankData, rho: number): number[] {
  const inside = data.dome.filter((r) => { const x = qualityAt(r, rho); return x >= 0 && x <= 1 && r.T >= TANK_T_START - 1e-6; }).map((r) => r.T);
  const beyond = data.continuation.filter((c) => c.rho === rho && (TANK_CONTINUATION_T as readonly number[]).includes(c.T)).map((c) => c.T);
  return [...inside, ...beyond];
}

/** The state of the tank at one of its readable temperatures. */
export function tankStateAt(data: TankData, rho: number, T: number): TankState | null {
  const row = data.dome.find((r) => Math.abs(r.T - T) < 1e-6);
  if (row) {
    const x = qualityAt(row, rho);
    if (x >= 0 && x <= 1) return twoPhaseAt(row, rho);
  }
  const c = data.continuation.find((r) => r.rho === rho && Math.abs(r.T - T) < 1e-6);
  if (!c) return null;
  const j = joinOf(data.dome, rho);
  //  after the join the tank is full of one phase; the critical fill has no meniscus
  const phase: TankPhase = j ? j.phase : "one-phase";
  return { T: c.T, p: c.p, phase, x: null, level: j ? (j.phase === "liquid" ? 1 : 0) : null, u: c.u, by: "engine" };
}

/** PAGE: heat added to the tank since the start, per kg of water, J/kg (rigid and closed: no work). */
export const heatSince = (start: TankState, s: TankState): number => s.u - start.u;

/** PAGE: the fill, kg/m3, at which the liquid volume fraction at T2 equals that at T1 (equal in both, so the level does not change between them). */
export function fillOfEqualLevel(dome: readonly SatRow[], T1: number, T2: number): number | null {
  const a = satAt(dome, T1), b = satAt(dome, T2);
  if (!a || !b) return null;
  const f = (r: SatRow): { rl: number; rg: number } => ({ rl: 1 / r.vf, rg: 1 / r.vg });
  const A = f(a), B = f(b);
  //  eps = (rho - rg) / (rl - rg) at each temperature; set equal and solve for rho
  const dA = A.rl - A.rg, dB = B.rl - B.rg, den = dB - dA;
  if (Math.abs(den) < 1e-12) return null;
  return (A.rg * dB - B.rg * dA) / den;
}

/** The levels along the heating of a fill, T from the start: for the drawing of the level against temperature. */
export function levelCurve(data: TankData, rho: number): { T: number; level: number }[] {
  const out = readableT(data, rho).map((T) => ({ T, s: tankStateAt(data, rho, T) })).filter((x) => x.s !== null && x.s.level !== null);
  return out.map((x) => ({ T: x.T, level: x.s!.level! }));
}
