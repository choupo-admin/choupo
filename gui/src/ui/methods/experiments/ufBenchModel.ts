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
  The ultrafiltration bench, as a pure model (C702 slice S2).

  ONE HOME FOR EVERY NUMBER (CLAUDE.md section 2).  The fluxes and the NaCl
  rejections of the bench come from ONE run of the engine case
  steady/membranes/membrane29_labstak_m20_peg_nacl, stored in ufBenchRun.json
  (a recorded sweep: the 4 solutions x 3 transmembrane pressures).  This
  file holds NO flux, no k and no c_g: the film coefficient and the gel
  concentration are read from the same file (they are the case's declared
  `k_film` and `c_gel`), and the page's own fit of the three plateau fluxes
  is compared with them in tests/ufBench.test.ts.

  What this file does with those numbers is the page's arithmetic, marked so
  on the page: the reading of the instruments, the checks of the two record
  tables of the protocol, the exact parabola through three points of
  F = C J, and the optimum concentration before diafiltration by the three
  readings the course discusses (the parabola of the protocol, c_g/e, and the
  minimum of the TOTAL time).  c_g/e is not computed here: it is the engine's
  own result (cgOverE, below).
\*---------------------------------------------------------------------------*/

import recorded from "./ufBenchRun.json";
import { ENGINE_PLANT } from "./ufPlantEngine.js";

export interface UfSolution {
  id: string;
  c_PEG_gL: number;
  J_ms: number[];
  R_NaCl: number[] | null;
}
export interface UfGroup { source: string; columns: string[]; rows: (number | null)[][]; }
export interface UfRun {
  case: string; commit: string; recorded: string; command: string;
  area_m2: number; T_K: number; k_film_ms: number; c_gel_gL: number; A_w_ms_per_bar: number;
  sieving: { PEG20000: number; NaCl: number }; c_NaCl_gL: number;
  tmp_bar: number[]; solutions: UfSolution[];
  groups: { A: UfGroup; B: UfGroup };
}

export const RUN = recorded as unknown as UfRun;

/** m/s to L/(m2 h). */
export const LMH_PER_MS = 3.6e6;

export const solutionOf = (id: string, run: UfRun = RUN): UfSolution => {
  const s = run.solutions.find((x) => x.id === id);
  if (!s) throw new Error(`no solution ${id} in the recorded run`);
  return s;
};

const tmpIndex = (tmp: number, run: UfRun): number => {
  const i = run.tmp_bar.findIndex((t) => Math.abs(t - tmp) < 1e-9);
  if (i < 0) throw new Error(`TMP ${tmp} bar is not one of the recorded points`);
  return i;
};

/** Volume flux at a recorded point, L/(m2 h): THE accessor every figure of the page reads. */
export const fluxLMH = (id: string, tmp: number, run: UfRun = RUN): number =>
  solutionOf(id, run).J_ms[tmpIndex(tmp, run)]! * LMH_PER_MS;

/** NaCl rejection at a recorded point, per cent (null for pure water). */
export const rejectionNaClPct = (id: string, tmp: number, run: UfRun = RUN): number | null => {
  const r = solutionOf(id, run).R_NaCl;
  return r ? r[tmpIndex(tmp, run)]! * 100 : null;
};

/** Permeate flow of the module at a point, mL/s. */
export const permeateMLs = (id: string, tmp: number, run: UfRun = RUN): number =>
  solutionOf(id, run).J_ms[tmpIndex(tmp, run)]! * run.area_m2 * 1e6;

/** The declared film coefficient of the case, L/(m2 h), and its gel concentration, g/L. */
export const declaredK = (run: UfRun = RUN): number => run.k_film_ms * LMH_PER_MS;
export const declaredCg = (run: UfRun = RUN): number => run.c_gel_gL;

/** Clean-membrane permeance by the protocol's own line through the origin: sum(P J)/sum(P^2), L/(m2 h bar). */
export function permeanceThroughOrigin(run: UfRun = RUN): { Lp: number; residuals: number[] } {
  const P = run.tmp_bar, J = P.map((t) => fluxLMH("water", t, run));
  const Lp = P.reduce((s, p, i) => s + p * J[i]!, 0) / P.reduce((s, p) => s + p * p, 0);
  return { Lp, residuals: P.map((p, i) => J[i]! - Lp * p) };
}

/** Is the point on the gel plateau?  Its flux lies below the clean-membrane line (water never is). */
export const isOnPlateau = (id: string, tmp: number, run: UfRun = RUN): boolean =>
  solutionOf(id, run).c_PEG_gL > 0 && fluxLMH(id, tmp, run) < permeanceThroughOrigin(run).Lp * tmp * 0.999;

/** The plateau flux of each PEG solution: the point at the highest recorded TMP, L/(m2 h). */
export function plateauPoints(run: UfRun = RUN): { C: number; J: number }[] {
  const top = Math.max(...run.tmp_bar);
  return run.solutions.filter((s) => s.c_PEG_gL > 0).map((s) => ({ C: s.c_PEG_gL, J: fluxLMH(s.id, top, run) }));
}

/** Least-squares line J = k ln(c_g) - k ln C through points: returns k and c_g. */
export function fitGel(pts: readonly { C: number; J: number }[]): { k: number; cg: number } {
  const n = pts.length;
  const x = pts.map((p) => Math.log(p.C)), y = pts.map((p) => p.J);
  const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
  const sxy = x.reduce((s, xi, i) => s + (xi - mx) * (y[i]! - my), 0);
  const sxx = x.reduce((s, xi) => s + (xi - mx) * (xi - mx), 0);
  const slope = sxy / sxx;
  const k = -slope, intercept = my - slope * mx;
  return { k, cg: Math.exp(intercept / k) };
}

/** The gel law at a bulk concentration, L/(m2 h). */
export const gelFlux = (C: number, k: number, cg: number): number => k * Math.log(cg / C);

/** Exact parabola F = a C^2 + b C + c through three points (C, F). */
export function parabolaThrough(p: readonly { C: number; F: number }[]): { a: number; b: number; c: number; Cstar: number; Fstar: number } {
  if (p.length !== 3) throw new Error("the exact parabola needs three points");
  const [p1, p2, p3] = p as [{ C: number; F: number }, { C: number; F: number }, { C: number; F: number }];
  const d = (p1.C - p2.C) * (p1.C - p3.C) * (p2.C - p3.C);
  const a = (p3.C * (p2.F - p1.F) + p2.C * (p1.F - p3.F) + p1.C * (p3.F - p2.F)) / d;
  const b = (p3.C * p3.C * (p1.F - p2.F) + p2.C * p2.C * (p3.F - p1.F) + p1.C * p1.C * (p2.F - p3.F)) / d;
  const c = (p2.C * p3.C * (p2.C - p3.C) * p1.F + p3.C * p1.C * (p3.C - p1.C) * p2.F + p1.C * p2.C * (p1.C - p2.C) * p3.F) / d;
  const Cstar = -b / (2 * a);
  return { a, b, c, Cstar, Fstar: a * Cstar * Cstar + b * Cstar + c };
}

/** The protocol's route: the parabola through F = C J at three concentrations, J from a list of points. */
export const parabolaOptimum = (pts: readonly { C: number; J: number }[]): number =>
  parabolaThrough(pts.map((p) => ({ C: p.C, F: p.C * p.J }))).Cstar;

/** c_g/e, the maximum of F = C k ln(c_g/C) under the gel law: the KPI `c_gelOverE_PEG20000` that the batch unit prints for
 *  the case's own gel (diafilter05, the same declared c_gel as the bench).  The page does not divide; it refuses another c_g. */
export function cgOverE(cg: number): number {
  if (Math.abs(cg / ENGINE_PLANT.c_gel_gL - 1) > 1e-9) throw new Error(`c_g/e is recorded for c_g = ${ENGINE_PLANT.c_gel_gL} g/L, not for ${cg}`);
  return ENGINE_PLANT.c_gelOverE_gL;
}

/** Diavolumes to bring a salt from c0 to cf at constant observed rejection Rs (fraction). */
export const diavolumes = (c0: number, cf: number, Rs: number): number => Math.log(c0 / cf) / (1 - Rs);

/** The concentration that minimises the TOTAL time (concentration + diafiltration at constant volume):
 *  C* = c_g exp(-N/(N-1)) when C0 < C*, otherwise no concentration step (C* = C0).  NaN for N <= 1. */
export function optimumTotalTime(cg: number, N: number, C0: number): number {
  if (!(N > 1)) return NaN;
  const c = cg * Math.exp(-N / (N - 1));
  return C0 < c ? c : C0;
}

const simpson = (f: (x: number) => number, a: number, b: number, n = 2000): number => {
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2);
  return (s * h) / 3;
};

/** Total time of the two stages as t A k/m, in L/g; times m/(A k) it is hours (m: PEG mass per batch, A: area, k: film coefficient):
 *  T = I(C0, CD) + N / (CD ln(cg/CD)), I = integral of dC / (C^2 ln(cg/C)). */
export function totalTimeFactor(cg: number, N: number, C0: number, CD: number): number {
  const conc = CD > C0 ? simpson((C) => 1 / (C * C * Math.log(cg / C)), C0, CD) : 0;
  return conc + N / (CD * Math.log(cg / CD));
}

/** Time of the diafiltration alone, same units: N / (CD ln(cg/CD)); its minimum is c_g/e. */
export const diafiltrationTimeFactor = (cg: number, N: number, CD: number): number => N / (CD * Math.log(cg / CD));

// ---- the instruments ----------------------------------------------------------

/** What the student reads on the bench at one point: the cylinder volume is fixed (10 mL), the time is read. */
export const CYLINDER_ML = 10;
export interface Readings { Pf_bar: number; Pr_bar: number; dV_mL: number; dt_s: number; T_C: number; }
export function readings(id: string, tmp: number, run: UfRun = RUN): Readings {
  const q = permeateMLs(id, tmp, run);
  return {
    // The permeate side is at atmosphere on the bench; the case moves the permeate side instead of the feed,
    // which gives the same TMP.  The channel pressure drop is not modelled: both gauges read the TMP.
    Pf_bar: tmp, Pr_bar: tmp,
    dV_mL: CYLINDER_ML, dt_s: Math.round((CYLINDER_ML / q) * 100) / 100, T_C: run.T_K - 273.15,
  };
}

/** `missing`: how many numbers of the row are not typed yet; a row with any is neither right nor wrong. */
export interface RowVerdict { ok: boolean; messages: string[]; missing: number; }
const missingIn = (row: object): number => Object.values(row).filter((v) => !Number.isFinite(v)).length;

const rel = (a: number, b: number): number => Math.abs(a - b) / Math.abs(b);
const FACTORS: readonly [number, string][] = [
  [3600, "multiplied by 3600: seconds were converted to hours the wrong way round"],
  [1 / 3600, "divided by 3600 once too often: the time is in seconds, the flux per hour"],
  [1000, "a factor 1000: milliliters were not converted to liters"],
  [1e-3, "a factor 1/1000: milliliters were converted to liters twice"],
];

/** Where did a typed flux go wrong?  The messages name the likely slip, never only "wrong". */
export function diagnoseFlux(typed: number, own: { dV_mL: number; dt_s: number }, truth: number, A: number): string[] {
  const m: string[] = [];
  if (!(typed > 0)) return ["No flux typed."];
  const ownJ = (own.dV_mL / 1000) / (A * (own.dt_s / 3600));
  if (rel(typed, truth) <= 0.05) return m;
  if (rel(typed, ownJ) > 0.05) {
    m.push(`The typed J_v does not follow from the typed volume and time: ${own.dV_mL} mL in ${own.dt_s} s on ${A} m2 gives ${ownJ.toPrecision(4)} L/(m2 h).`);
    const ratio = typed / ownJ;
    for (const [f, why] of FACTORS) if (rel(ratio, f) < 0.05) m.push(`The typed number is ${why}.`);
    if (rel(ratio, A) < 0.05) m.push("The area was forgotten: the volume over the time was not divided by it.");
    if (rel(ratio, 1 / A) < 0.05) m.push("The area was divided by twice.");
  } else {
    m.push(`The arithmetic is right but the readings are not those of the bench: the true flux here is ${truth.toPrecision(4)} L/(m2 h) (volume ${CYLINDER_ML} mL, time as displayed).`);
  }
  return m;
}

export interface Table3Row { Pf: number; Pr: number; dV_mL: number; dt_s: number; J: number; }

/** Table 3 of the protocol (pure water): one row per recorded TMP. */
export function checkTable3Row(tmp: number, row: Table3Row, run: UfRun = RUN): RowVerdict {
  const missing = missingIn(row);
  if (missing > 0) return { ok: false, messages: [], missing };
  const r = readings("water", tmp, run);
  const msgs: string[] = [];
  if (Math.abs(row.Pf - r.Pf_bar) > 0.15) msgs.push(`P_f: the inlet gauge reads ${r.Pf_bar} bar.`);
  if (Math.abs(row.Pr - r.Pr_bar) > 0.15) msgs.push(`P_r: the outlet gauge reads ${r.Pr_bar} bar.`);
  if (rel(row.dV_mL, r.dV_mL) > 0.05) msgs.push(`dV_p: the cylinder holds ${r.dV_mL} mL when the stopwatch stops.`);
  if (Math.abs(row.dt_s - r.dt_s) > 0.1 * r.dt_s * 0.5 + 0.2) msgs.push(`dt: the stopwatch shows ${r.dt_s} s.`);
  msgs.push(...diagnoseFlux(row.J, { dV_mL: row.dV_mL, dt_s: row.dt_s }, fluxLMH("water", tmp, run), run.area_m2));
  return { ok: msgs.length === 0, messages: msgs, missing: 0 };
}

export interface Table5Row { Pf: number; Pr: number; rate_mLs: number; cTank: number; cPerm: number; Rs_pct: number; }

/** Table 5 (PEG + NaCl): nine rows (three solutions x three TMP). */
export function checkTable5Row(id: string, tmp: number, row: Table5Row, run: UfRun = RUN): RowVerdict {
  const missing = missingIn(row);
  if (missing > 0) return { ok: false, messages: [], missing };
  const msgs: string[] = [];
  const q = permeateMLs(id, tmp, run), R = rejectionNaClPct(id, tmp, run) ?? 0;
  const cT = run.c_NaCl_gL, cP = cT * (1 - R / 100);
  if (Math.abs(row.Pf - tmp) > 0.15 || Math.abs(row.Pr - tmp) > 0.15) msgs.push(`The gauges read ${tmp} bar at the inlet and at the outlet.`);
  if (rel(row.rate_mLs, q) > 0.05) msgs.push(`dV_p/dt: the cylinder fills at ${q.toPrecision(3)} mL/s.`);
  if (rel(row.cTank, cT) > 0.02) msgs.push(`The tank holds ${cT} g/L of NaCl (the meter shows it).`);
  if (rel(row.cPerm, cP) > 0.02) msgs.push(`The permeate meter shows ${cP.toFixed(4)} g/L.`);
  const own = (1 - row.cPerm / row.cTank) * 100;
  if (Math.abs(row.Rs_pct - own) > 0.1) msgs.push(`R_s does not follow from the two typed readings: 1 - ${row.cPerm}/${row.cTank} = ${own.toFixed(3)} %.`);
  else if (Math.abs(row.Rs_pct - R) > 0.5) msgs.push(`R_s is ${R.toFixed(3)} % at this point (the sieving of NaCl is declared, PEG is retained).`);
  return { ok: msgs.length === 0, messages: msgs, missing: 0 };
}

// ---- the students' measured data ------------------------------------------------

export interface MeasuredPoint { group: "A" | "B"; C: number; TMP: number; J: number; Rpct: number | null; }

/** Both groups' printed fluxes as (C, TMP, J), as printed. */
export function measuredPoints(run: UfRun = RUN): MeasuredPoint[] {
  const out: MeasuredPoint[] = [];
  for (const r of run.groups.A.rows) {
    const [C, Pa, Pb, , , , J, , R] = r as number[];
    // The report prints two pressure sub-columns without saying which is the TMP; the first (1, 3, 5) is drawn,
    // the same set as group B's, and the page says so.  `Pb` stays in the file.
    void Pb;
    out.push({ group: "A", C: C!, TMP: Pa!, J: J!, Rpct: R! });
  }
  for (const r of run.groups.B.rows) {
    const [C, T, J, , , R] = r as (number | null)[];
    out.push({ group: "B", C: C!, TMP: T!, J: J!, Rpct: R ?? null });
  }
  return out;
}
