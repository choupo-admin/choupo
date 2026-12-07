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
  The arithmetic and the readers of the chapter "Consistency of property data"
  (tool property-trust; C535, docs/design/c535-handbook-chapter.md).  Only
  PropertyTrustTool.tsx and propertyTrustLesson.ts import this file.

  What the ENGINE computes (every vapour pressure of the ladder, every
  activity coefficient and test statistic of the binary data set) is read from
  a run of a bundled case by choupoProps.  What is computed HERE, marked
  `page` in the chapter, is closed-form arithmetic a reader can redo: the
  departure from one atmosphere, the Clausius-Clapeyron slope, the inversion of
  the retired water Antoine set, and a re-integration of the engine's own
  ln(gamma1/gamma2) column with the engine's own trapezoid rule.
\*---------------------------------------------------------------------------*/

import { tutorialByName, filesToCaseFiles } from "../../cases/tutorials.js";
import type { CaseFiles } from "../../case/types.js";

/** The gas constant of the engine, J/(mol K). */
export const R_GAS = 8.314462618;
/** One standard atmosphere, Pa: the pressure at which a normal boiling point is defined. */
export const P_ATM = 101325;

// ---- the ladder of normal boiling points --------------------------------------

/** The witness: thirteen propertyPoint operations, one per record. */
export const LADDER_WITNESS = "props/thermo/temperature02_engineers_ladder";

/** One rung: the operation, the component, the temperature the case declares
 *  (the record's own Tb) and what the substance is used for. */
export const LADDER: readonly { op: string; comp: string; T: number; what: string }[] = [
  { op: "rung_H2", comp: "H2", T: 20.39, what: "hydrogen" },
  { op: "rung_neon", comp: "neon", T: 27.10, what: "neon" },
  { op: "rung_N2", comp: "N2", T: 77.35, what: "nitrogen" },
  { op: "rung_Ar", comp: "Ar", T: 87.30, what: "argon" },
  { op: "rung_O2", comp: "O2", T: 90.17, what: "oxygen" },
  { op: "rung_CH4", comp: "CH4", T: 111.66, what: "methane" },
  { op: "rung_C2H4", comp: "C2H4", T: 169.42, what: "ethylene" },
  { op: "rung_benzene", comp: "benzene", T: 353.24, what: "benzene" },
  { op: "rung_water", comp: "water", T: 373.15, what: "water" },
  { op: "rung_ethyleneGlycol", comp: "ethyleneGlycol", T: 470.45, what: "ethylene glycol" },
  { op: "rung_naphthalene", comp: "naphthalene", T: 491.16, what: "naphthalene" },
  { op: "rung_biphenyl", comp: "biphenyl", T: 528.15, what: "biphenyl" },
  { op: "rung_glycerol", comp: "glycerol", T: 563.15, what: "glycerol" },
];

/** The departure of a computed vapour pressure from one atmosphere: r = P/P_atm - 1. */
export function rungResidual(psat: number): number {
  return psat / P_ATM - 1;
}

/** The same, in per cent (the earlier name, kept). */
export function rungDeparturePct(psat: number): number {
  return 100 * rungResidual(psat);
}

/** Each rung's computed vapour pressure, read out of the run's operation
 *  diagnostics.  A rung the run did not produce is left OUT, never defaulted
 *  to one atmosphere: that would paint a missing answer as a perfect one. */
export function readLadder(
  ops: readonly { name?: string; diagnostics?: Record<string, number> }[] | undefined,
): { op: string; comp: string; T: number; what: string; psat: number }[] {
  const out: { op: string; comp: string; T: number; what: string; psat: number }[] = [];
  for (const r of LADDER) {
    const v = ops?.find((x) => x.name === r.op)?.diagnostics?.["Psat_" + r.comp];
    if (typeof v === "number" && Number.isFinite(v)) out.push({ ...r, psat: v });
  }
  return out;
}

/** The engine's one-line advisory about an estimated vapour pressure, from the run's log. */
export function estimateAdvisory(log: string | null | undefined, comp: string): string | null {
  for (const line of (log ?? "").split("\n")) {
    const t = line.trim();
    if (t.startsWith("[psat-estimate] " + comp + ":")) return t.slice("[psat-estimate] ".length);
  }
  return null;
}

// ---- sensitivity of the vapour pressure to the boiling point --------------------

/** d ln P_sat / dT = DeltaH_vap / (R T^2): Clausius-Clapeyron for an ideal-gas
 *  vapour and a liquid volume neglected beside the vapour's, 1/K. */
export function clausiusSlope(hvap: number, T: number): number {
  return hvap / (R_GAS * T * T);
}

/** The water record's declared values (data/standards/components/water.dat). */
export const WATER_RECORD = { Tb: 373.15, HvapTb: 40660, TbIapws: 373.1243 } as const;

/** The vapour-pressure set the water record carried until 2026-11-16, in the
 *  engine's Antoine form log10(P / bar) = A - B / (T + C), and its declared
 *  temperature range, K. */
export const RETIRED_WATER = { A: 5.40221, B: 1838.675, C: -31.737, Tlo: 273, Thi: 373 } as const;

export const antoinePa = (T: number, c: { A: number; B: number; C: number } = RETIRED_WATER): number =>
  1e5 * 10 ** (c.A - c.B / (T + c.C));

/** The temperature at which the Antoine set gives one atmosphere. */
export function antoineTb(c: { A: number; B: number; C: number } = RETIRED_WATER): number {
  return c.B / (c.A - Math.log10(P_ATM / 1e5)) - c.C;
}

/** d ln P / dT of an Antoine set: ln(10) B / (T + C)^2, 1/K. */
export function antoineSlope(T: number, c: { A: number; B: number; C: number } = RETIRED_WATER): number {
  return Math.LN10 * c.B / ((T + c.C) ** 2);
}

/** The residual a boiling-point error dT produces in P_sat(T_b) / P_atm - 1,
 *  exactly, for a constant logarithmic slope s (1/K). */
export const residualFromTbError = (s: number, dT: number): number => Math.expm1(s * dT);

// ---- binary VLE data: the engine's consistency operation ------------------------

export const VLE_WITNESS = "props/compare/compare_vle_etoh_water";
export const CONSISTENCY_OP = "consistency_etoh_water";
export const CONSISTENCY_CSV = "consistency.csv";

/** The witness case with its operations replaced by the one consistency test
 *  (the model scans of the full case are not part of this chapter). */
export function consistencyCase(): CaseFiles {
  const entry = tutorialByName(VLE_WITNESS);
  if (!entry?.files.rawFiles) throw new Error(`method witness '${VLE_WITNESS}' is not in the bundled corpus`);
  const raw: { [rel: string]: string } = { ...entry.files.rawFiles };
  raw["system/propsDict"] = [
    "operations", "(", "    {",
    `        name        ${CONSISTENCY_OP};`,
    "        type        vleConsistency;",
    "        component   ethanol;",
    "        partner     water;",
    "        state       { P 1.01325 bar; }",
    "        dataset     \"constant/experiments/etoh_water_vle_1atm.dat\";",
    `        output      { file ${CONSISTENCY_CSV}; }`,
    "    }", ");", "",
  ].join("\n");
  return filesToCaseFiles(VLE_WITNESS, raw);
}

export interface ConsistencyRow {
  x1: number; lnG1: number; lnG2: number; lnRatio: number; gd: number | null;
}

/** The engine's consistency.csv: x1, ln gamma1, ln gamma2, ln(gamma1/gamma2), Gibbs-Duhem residual. */
export function parseConsistency(csv: string | undefined): ConsistencyRow[] {
  const rows: ConsistencyRow[] = [];
  const lines = (csv ?? "").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  for (const l of lines.slice(1)) {
    const c = l.split(",").map(Number);
    if (c.length < 5 || c.slice(0, 4).some((v) => !Number.isFinite(v))) continue;
    rows.push({ x1: c[0]!, lnG1: c[1]!, lnG2: c[2]!, lnRatio: c[3]!, gd: Number.isFinite(c[4]!) ? c[4]! : null });
  }
  return rows;
}

/** The areas of the engine's Herington test, by the engine's own trapezoid rule
 *  over the points it kept (VleConsistency.cpp): the signed area A, the area of
 *  the absolute value S, and the statistic D = 100 |A| / S, per cent.  The area
 *  above and below zero are the positive and negative parts of A. */
export function areaTest(rows: readonly ConsistencyRow[]): {
  A: number; S: number; D: number; above: number; below: number; x0: number; x1: number;
} {
  let A = 0, S = 0, above = 0, below = 0;
  for (let k = 0; k + 1 < rows.length; k++) {
    const dx = rows[k + 1]!.x1 - rows[k]!.x1;
    const f0 = rows[k]!.lnRatio, f1 = rows[k + 1]!.lnRatio;
    const a = 0.5 * (f0 + f1) * dx;
    A += a; S += 0.5 * (Math.abs(f0) + Math.abs(f1)) * dx;
    if (a >= 0) above += a; else below += a;
  }
  return { A, S, D: S > 0 ? 100 * Math.abs(A) / S : 0, above, below,
    x0: rows[0]?.x1 ?? NaN, x1: rows[rows.length - 1]?.x1 ?? NaN };
}

/** Herington's temperature-range correction, J = 150 (Tmax - Tmin) / Tmin, per cent. */
export const heringtonJ = (Tmin: number, Tmax: number): number => 150 * (Tmax - Tmin) / Tmin;
