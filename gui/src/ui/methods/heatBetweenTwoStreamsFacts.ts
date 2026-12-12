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
  heatBetweenTwoStreamsFacts -- what the chapter "Heat transfer between two
  streams" (tool id `heat-between-two-streams`, Heat family; BACKLOG C674)
  reads from its engine run, and the arithmetic the page does itself, as pure
  functions so a test holds them without a browser.

  TWO POPULATIONS, kept apart and marked apart on the page.

  (1) ENGINE.  The worked example is a run of the bundled case
      steady/heat/heatExchanger02_geometry_U as shipped.  The duty, U, the
      area, the film coefficients, the three resistances, the terminal
      temperatures, the heat capacity rates, the log-mean difference and the
      unit's own enthalpy gap are kpis of that run (HeatExchanger.cpp
      publishes them); the enthalpy flows are its four stream rows.

  (2) PAGE.  The enthalpy change of each stream (a difference of two engine
      rows), the product C (T_in - T_out) of each stream, the sum of the
      resistances with its reciprocal and shares, the ratio Q / (U A LMTD),
      and the four problems, which are computed on the numbers of
      heatBetweenTwoStreamsLesson.TWO_STREAMS_PROBLEM.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { TWO_STREAMS_PROBLEM } from "./heatBetweenTwoStreamsLesson.js";

/** The bundled witness of the worked example. */
export const TWO_STREAMS_WITNESS = "steady/heat/heatExchanger02_geometry_U";
/** The unit's name in the witness's flowsheetDict (its kpi block's key). */
export const TWO_STREAMS_UNIT = "hx";
/** The four streams of the witness, by the names its flowsheetDict gives them. */
export const TWO_STREAMS_STREAMS = { hotIn: "hotShell", hotOut: "hotOut", coldIn: "coldTube", coldOut: "coldOut" } as const;
/** The kpis the page reads, by the names HeatExchanger.cpp publishes. */
export const TWO_STREAMS_KPIS = [
  "Q_kW", "U", "area", "LMTD", "T_hot_in", "T_hot_out", "T_cold_in", "T_cold_out", "C_hot", "C_cold",
  "h_inner", "h_outer", "R_inner", "R_wall", "R_outer", "controllingResistanceCode", "H_closure_gap_kW",
  "effectiveness", "NTU", "C_r",
] as const;

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export interface ExchangerFacts {
  /** engine kpis */
  Q_kW: number | null; U: number | null; area: number | null; LMTD: number | null;
  Th_in: number | null; Th_out: number | null; Tc_in: number | null; Tc_out: number | null;
  C_hot: number | null; C_cold: number | null;           // W/K
  h_inner: number | null; h_outer: number | null;         // W/(m2 K)
  R_inner: number | null; R_wall: number | null; R_outer: number | null; // m2 K/W, on the outer surface
  /** 0 tube side, 1 shell side, 2 wall (HeatExchanger.cpp) */
  controlling: number | null;
  gap_kW: number | null; effectiveness: number | null; NTU: number | null; C_r: number | null;
  /** engine stream rows, kW */
  H_hotIn: number | null; H_hotOut: number | null; H_coldIn: number | null; H_coldOut: number | null;
  /** PAGE arithmetic on the above */
  hotSide: number | null;      // H_hotIn - H_hotOut, kW
  coldSide: number | null;     // H_coldOut - H_coldIn, kW
  hotCdT: number | null;       // C_hot (Th_in - Th_out), kW
  coldCdT: number | null;      // C_cold (Tc_out - Tc_in), kW
  R_sum: number | null;        // R_outer + R_wall + R_inner, m2 K/W
  U_fromR: number | null;      // 1 / R_sum, W/(m2 K)
  share: { outer: number; wall: number; inner: number } | null;
  dT1: number | null;          // Th_in - Tc_out, K (counter-current terminal difference, hot inlet end)
  dT2: number | null;          // Th_out - Tc_in, K
  lmtdPage: number | null;     // (dT1 - dT2) / ln(dT1 / dT2), K
  F: number | null;            // Q / (U A LMTD)
}

/** The worked example out of its run (all null for a run that has not arrived). */
export function exchangerFacts(r: RunResult | null | undefined): ExchangerFacts {
  const k = r?.kpis?.[TWO_STREAMS_UNIT];
  const kp = (n: string): number | null => fin(k?.[n]);
  const H = (n: string): number | null => fin(r?.streams.find((x) => x.name === n)?.H_kW);
  const S = TWO_STREAMS_STREAMS;
  const Q_kW = kp("Q_kW"), U = kp("U"), area = kp("area"), LMTD = kp("LMTD");
  const Th_in = kp("T_hot_in"), Th_out = kp("T_hot_out"), Tc_in = kp("T_cold_in"), Tc_out = kp("T_cold_out");
  const C_hot = kp("C_hot"), C_cold = kp("C_cold");
  const R_inner = kp("R_inner"), R_wall = kp("R_wall"), R_outer = kp("R_outer");
  const H_hotIn = H(S.hotIn), H_hotOut = H(S.hotOut), H_coldIn = H(S.coldIn), H_coldOut = H(S.coldOut);
  const R_sum = R_inner !== null && R_wall !== null && R_outer !== null ? R_inner + R_wall + R_outer : null;
  const dT1 = Th_in !== null && Tc_out !== null ? Th_in - Tc_out : null;
  const dT2 = Th_out !== null && Tc_in !== null ? Th_out - Tc_in : null;
  return {
    Q_kW, U, area, LMTD, Th_in, Th_out, Tc_in, Tc_out, C_hot, C_cold,
    h_inner: kp("h_inner"), h_outer: kp("h_outer"), R_inner, R_wall, R_outer,
    controlling: kp("controllingResistanceCode"), gap_kW: kp("H_closure_gap_kW"),
    effectiveness: kp("effectiveness"), NTU: kp("NTU"), C_r: kp("C_r"),
    H_hotIn, H_hotOut, H_coldIn, H_coldOut,
    hotSide: H_hotIn !== null && H_hotOut !== null ? H_hotIn - H_hotOut : null,
    coldSide: H_coldIn !== null && H_coldOut !== null ? H_coldOut - H_coldIn : null,
    hotCdT: C_hot !== null && Th_in !== null && Th_out !== null ? C_hot * (Th_in - Th_out) / 1000 : null,
    coldCdT: C_cold !== null && Tc_in !== null && Tc_out !== null ? C_cold * (Tc_out - Tc_in) / 1000 : null,
    R_sum,
    U_fromR: R_sum !== null && R_sum > 0 ? 1 / R_sum : null,
    share: R_sum !== null && R_sum > 0
      ? { outer: R_outer! / R_sum, wall: R_wall! / R_sum, inner: R_inner! / R_sum } : null,
    dT1, dT2,
    lmtdPage: dT1 !== null && dT2 !== null ? logMean(dT1, dT2) : null,
    F: Q_kW !== null && U !== null && area !== null && LMTD !== null && U * area * LMTD > 0
      ? Q_kW * 1000 / (U * area * LMTD) : null,
  };
}

/** The side the engine names as controlling, in words. */
export function controllingSide(code: number | null): string {
  return code === 0 ? "tube-side film" : code === 1 ? "shell-side film" : code === 2 ? "wall" : "—";
}

/** Logarithmic mean of two temperature differences of the same sign (their common value when equal). */
export function logMean(a: number, b: number): number | null {
  if (!(a > 0) || !(b > 0)) return null;
  return Math.abs(a - b) < 1e-12 * Math.max(a, b) ? a : (a - b) / Math.log(a / b);
}

// ---- the four problems (heatBetweenTwoStreamsLesson.TWO_STREAMS_PROBLEM), solved ----

const P = TWO_STREAMS_PROBLEM;

/** Problem 1: plane wall.  Resistances in m2 K/W, coefficients in W/(m2 K), flux in W/m2, temperatures in degC. */
export function solvePlane(): {
  rHot: number; rCold: number; rWall: number; rFoul: number; sumClean: number; sumFouled: number;
  Uclean: number; Ufouled: number; shares: { hot: number; cold: number; wall: number; foul: number };
  q: number; Tsurf: number;
} {
  const p = P.p1;
  const rHot = 1 / p.hHot, rCold = 1 / p.hCold, rWall = p.delta / p.k, rFoul = 2 * p.Rf;
  const sumClean = rHot + rWall + rCold, sumFouled = sumClean + rFoul;
  const Ufouled = 1 / sumFouled;
  const q = Ufouled * (p.Th - p.Tc);
  return {
    rHot, rCold, rWall, rFoul, sumClean, sumFouled, Uclean: 1 / sumClean, Ufouled,
    shares: { hot: rHot / sumFouled, cold: rCold / sumFouled, wall: rWall / sumFouled, foul: rFoul / sumFouled },
    q, Tsurf: p.Th - q * rHot,
  };
}

/** U on the outer surface of a clean tube, W/(m2 K). */
export function tubeUo(dO: number, dI: number, k: number, hI: number, hO: number): { rOuter: number; rWall: number; rInner: number; Uo: number } {
  const rOuter = 1 / hO, rWall = (dO / 2) * Math.log(dO / dI) / k, rInner = (dO / dI) / hI;
  return { rOuter, rWall, rInner, Uo: 1 / (rOuter + rWall + rInner) };
}

/** Problem 2: tube wall, and the two doublings. */
export function solveTube(): {
  base: ReturnType<typeof tubeUo>; Ui: number; shareInner: number; steamDoubled: number; airDoubled: number;
} {
  const p = P.p2;
  const base = tubeUo(p.dO, p.dI, p.k, p.hI, p.hO);
  return {
    base, Ui: base.Uo * p.dO / p.dI, shareInner: base.rInner * base.Uo,
    steamDoubled: tubeUo(p.dO, p.dI, p.k, p.hI, 2 * p.hO).Uo,
    airDoubled: tubeUo(p.dO, p.dI, p.k, 2 * p.hI, p.hO).Uo,
  };
}

/** Problem 3: duty (kW), water outlet (degC), log-mean differences (K) and areas (m2). */
export function solveCooler(): {
  Q: number; TcOut: number; counter: { dT1: number; dT2: number; lm: number; A: number };
  co: { dT1: number; dT2: number; lm: number; A: number }; wrongMean: number;
} {
  const p = P.p3;
  const Q = p.mOil * p.cpOil * (p.ThIn - p.ThOut);
  const TcOut = p.TcIn + Q / (p.mWater * p.cpWater);
  const side = (dT1: number, dT2: number) => {
    const lm = logMean(dT1, dT2)!;
    return { dT1, dT2, lm, A: Q * 1000 / (p.U * lm) };
  };
  return {
    Q, TcOut,
    counter: side(p.ThIn - TcOut, p.ThOut - p.TcIn),
    co: side(p.ThIn - p.TcIn, p.ThOut - TcOut),
    wrongMean: (p.ThIn + p.ThOut) / 2 - (p.TcIn + TcOut) / 2,
  };
}

/** Problem 4: duty (kW), steam (kg/s), log-mean difference (K), area (m2), NTU and effectiveness. */
export function solveCondenser(): {
  Q: number; steam: number; dT1: number; dT2: number; lm: number; A: number;
  Cc: number; NTU: number; eps: number; epsFromNtu: number; arithmeticA: number;
} {
  const p = P.p4;
  const Cc = p.mWater * p.cpWater;                       // kW/K
  const Q = Cc * (p.TcOut - p.TcIn);
  const dT1 = p.Tsat - p.TcIn, dT2 = p.Tsat - p.TcOut;
  const lm = logMean(dT1, dT2)!;
  const A = Q * 1000 / (p.U * lm);
  const NTU = p.U * A / (Cc * 1000);
  return {
    Q, steam: Q / p.lambda, dT1, dT2, lm, A, Cc, NTU,
    eps: (p.TcOut - p.TcIn) / (p.Tsat - p.TcIn), epsFromNtu: 1 - Math.exp(-NTU),
    arithmeticA: Q * 1000 / (p.U * (dT1 + dT2) / 2),
  };
}
