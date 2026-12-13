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
  adsorptionOperationFacts -- what the chapter "Adsorption as an operation"
  (tool id `adsorption-operation`, Adsorption family; BACKLOG C674) reads from
  its two engine runs, and the arithmetic of its own problems, as pure
  functions so a test holds them without a browser.

  TWO RUNS, both of choupoBatch, both bundled cases:
    the FIXED BED   batch/adsorber/batch31_glass_bed_packings (13X beads,
                    CO2 15 % in N2, 0.5 m): read through gui/src/case/glassBed.ts
                    (readGlassBed), which already reads this run -- not
                    duplicated here;
    the CLOSED VESSEL batch/adsorber/batch11_adsorber_henry (1 mol of CO2 over
                    1 kg of a Henry-limit sorbent in a 0.01 m3 headspace).

  ZERO PHYSICS IN TYPESCRIPT.  Every physical result is the engine's.  The
  page's own arithmetic, each under a "page" mark: the line q = (n0 - n)/m
  checked on every engine row, the line meeting the isotherm, the
  stoichiometric time t = L (eps + rho_b q / c) / u evaluated on engine
  numbers, the capacity used and the length of unused bed, and the four
  problems.  Case INPUTS (length, velocity, voidage, bulk density, the
  closed vessel's amount, volume and mass, the Henry coefficient) are
  declared as inputs and held to the dictionaries by the test.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { GLASS_BED_UNIT, GLASS_BED_WITNESS, GLASS_BED_LENGTH_M, readGlassBed, type GlassBedRun } from "../../case/glassBed.js";
import { ADSOP_PROBLEM } from "./adsorptionOperationLesson.js";

export const BED_WITNESS = GLASS_BED_WITNESS;
export const BED_UNIT = GLASS_BED_UNIT;
/** The packing of the case as shipped (no override). */
export const BED_PACKING = "beads13X_2mm" as const;
export const TANK_WITNESS = "batch/adsorber/batch11_adsorber_henry";
export const TANK_UNIT = "adsorber";

/** Inputs of the two cases, held to their dictionaries by the test (never results). */
export const BED_INPUTS = { L: GLASS_BED_LENGTH_M, u: 0.05, eps: 0.4, rhoB: 640 } as const;
/** n0 [mol] (0/internalStates/adsorber totalMoles), V [m3] (holdup V), m [kg] (flowsheetDict m_ads),
 *  H [mol/(kg bar)] (the isotherm record, parameters H_298). */
export const TANK_INPUTS = { n0: 1, V: 0.01, m: 1, H: 0.4 } as const;

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

// ---- the closed vessel ------------------------------------------------------------

export interface TankRow {
  t: number;
  /** engine: partial pressure of the solute, bar, and loading, mol/kg */
  p: number; q: number;
  /** page: the loading the operating line gives at this pressure */
  qLine: number;
}

export interface TankFacts {
  /** engine, mol (kmol x 1000) and mol/kg */
  nFinal: number; qFinal: number; pFinal: number; tEnd: number;
  /** engine: the first row of the trajectory: the pressure of the initial state, bar */
  p0: number;
  rows: TankRow[];
  /** page: amount of solute in the headspace per bar of its pressure, mol/bar, from the engine's first row */
  molPerBar: number;
  /** page: the end of the contact, where the line meets the isotherm */
  pInf: number; qInf: number;
  /** page: the fraction of the way to the end that the run reached, q_final / q_inf */
  approach: number;
  /** page: the largest relative departure of an engine row from the line */
  worstLineResidual: number;
  /** page: n0 - n_final over m, against the engine's loading */
  qFromBalance: number;
}

export function tankFacts(r: RunResult | null | undefined): TankFacts | null {
  if (!r) return null;
  const k = r.kpis?.[TANK_UNIT];
  const tr = r.trajectory;
  if (!k || !tr || tr.t.length < 2) return null;
  const col = (n: string): number[] | null => {
    const v = tr.vars[`${TANK_UNIT}.${n}`];
    return v && v.length === tr.t.length ? v : null;
  };
  const p = col("p_CO2_bar"), q = col("q_CO2");
  const nF = fin(k["n_CO2_final"]), qF = fin(k["q_CO2_final"]), PF = fin(k["P_final"]), tE = fin(k["t_end"]);
  if (!p || !q || nF === null || qF === null || PF === null || tE === null) return null;
  const { n0, m, H } = TANK_INPUTS;
  const p0 = p[0]!;
  const molPerBar = n0 / p0;
  const rows: TankRow[] = tr.t.map((t, i) => ({ t, p: p[i]!, q: q[i]!, qLine: (n0 - molPerBar * p[i]!) / m }));
  const pInf = n0 / (m * H + molPerBar);
  const qInf = H * pInf;
  let worst = 0;
  for (const w of rows.slice(1)) worst = Math.max(worst, Math.abs(w.q / w.qLine - 1));
  return {
    nFinal: nF * 1000, qFinal: qF, pFinal: PF / 1e5, tEnd: tE, p0, rows, molPerBar, pInf, qInf,
    approach: qF / qInf, worstLineResidual: worst, qFromBalance: (n0 - nF * 1000) / m,
  };
}

// ---- the fixed bed ----------------------------------------------------------------

export interface BedFacts {
  run: GlassBedRun;
  /** engine, KPIs */
  tB: number; tSt: number; R: number; dP: number; kLDF: number;
  shareFilm: number; shareMacro: number; shareMicro: number; qEnd: number; cOverCinEnd: number;
  /** engine: the feed concentration of the solute, mol/m3 (outlet plateau over its ratio to the feed's) */
  cFeed: number;
  /** page: the retention factor from the numbers above, and the stoichiometric time from it */
  RPage: number; tStPage: number; tStRelDiff: number;
  /** page: the engine's own t_st over L/u, against its retention factor (same law, one line) */
  tStFromR: number;
  capacityUsed: number; lub: number;
  /** page: the share of the retention factor that the voids carry */
  voidShare: number;
  /** engine, trajectory: the outlet over the feed against time */
  curve: { t: number[]; r: number[] };
}

export function bedFacts(r: RunResult | null | undefined): BedFacts | null {
  if (!r) return null;
  let run: GlassBedRun;
  try { run = readGlassBed(r, BED_PACKING); } catch { return null; }
  const k = r.kpis![BED_UNIT]!;
  const need = (n: string): number | null => fin(k[n]);
  const R = need("retention_factor_CO2"), qEnd = need("qbar_CO2_final"), fin_ = need("c_out_over_cin_final_CO2");
  const s1 = need("corr_kLDF_share_film_CO2"), s2 = need("corr_kLDF_share_macropore_CO2"), s3 = need("corr_kLDF_share_micropore_CO2");
  if (R === null || qEnd === null || fin_ === null || s1 === null || s2 === null || s3 === null) return null;
  const ro = run.readout;
  const { L, u, eps, rhoB } = BED_INPUTS;
  const cFeed = ro.cIn_mol_m3;
  const RPage = eps + rhoB * qEnd / cFeed;
  const tStPage = (L / u) * RPage;
  return {
    run, tB: ro.tBreakthrough_s, tSt: ro.tStoichiometric_s, R, dP: ro.pressureDrop_Pa, kLDF: ro.kLDF_1_s,
    shareFilm: s1, shareMacro: s2, shareMicro: s3, qEnd, cOverCinEnd: fin_, cFeed,
    RPage, tStPage, tStRelDiff: tStPage / ro.tStoichiometric_s - 1, tStFromR: (L / u) * R,
    capacityUsed: ro.capacityUsed, lub: ro.lub_m, voidShare: eps / RPage,
    curve: { t: run.instants.map((i) => i.t_s), r: run.instants.map((i) => i.cOverCin) },
  };
}

// ---- the problems (page arithmetic on the numbers of the statements) --------------

export function solveDose(): { m: number; q: number; wrongM: number } {
  const B = ADSOP_PROBLEM;
  const q = B.K * B.cEnd;
  const m = B.V * (B.c0 - B.cEnd) / q;
  // the usual slip: the whole of c0 in the numerator
  return { m, q, wrongM: B.V * B.c0 / q };
}

export function solveBed(): { R: number; tSt: number; voidShare: number; solidTerm: number; wrongT: number } {
  const B = ADSOP_PROBLEM;
  const solidTerm = B.rhoB * B.qStar / B.cFeed;
  const R = B.eps + solidTerm;
  const tSt = (B.L / B.u) * R;
  // the usual slip: the voids left out, or the solid term in mol/m3 against kg
  return { R, tSt, voidShare: B.eps / R, solidTerm, wrongT: (B.L / B.u) * solidTerm };
}

export function solveUnused(): { used: number; lub: number; Lneeded: number; wrongLub: number } {
  const B = ADSOP_PROBLEM;
  const lub = B.L * (1 - B.tbOverTst);
  return { used: B.tbOverTst, lub, Lneeded: B.L + lub, wrongLub: B.L * B.tbOverTst };
}

export function solveSwing(): { dq: number; tFeed: number; tClean: number; ratio: number; wrongT: number } {
  const B = ADSOP_PROBLEM;
  const dq = B.qAds - B.qReg;
  const tFeed = B.L * B.rhoB * dq / (B.u * B.cFeed);
  const tClean = B.L * B.rhoB * B.qAds / (B.u * B.cFeed);
  return { dq, tFeed, tClean, ratio: tFeed / tClean, wrongT: tClean };
}
