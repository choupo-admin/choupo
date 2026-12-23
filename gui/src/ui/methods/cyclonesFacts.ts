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
  cyclonesFacts -- the numbers of the chapter `cyclones` (BACKLOG C1033,
  part 2).

  Every engine number comes from cycloneTable.json, written by
  bin/curate/c1033_cyclone_runs.py from native runs of cyclone01 to cyclone06
  and bagFilter01 and of copies of three of them; the live figure reads the run
  of cyclone01.  SHEET holds the printed ranges of EPA-452/F-03-005.  The
  functions marked `page` are ratios, sums and scalings of those numbers.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import type { CaseFiles } from "../../case/types.js";
import { filesToCaseFiles, tutorialByName } from "../../cases/tutorials.js";
import table from "../../case/cycloneTable.json";
import { g3 } from "./solidLiquidSeparationFacts.js";

export { g2, g3, g4, pct, small } from "./solidLiquidSeparationFacts.js";

export const DUST_CASE = "cyclone01_dust_removal";
export const LOAD_CASE = "cyclone04_high_loading";
export const TEST_CASE = "cyclone05_dirgo_leith_validation";
export const FILTER_CASE = "bagFilter01_dust";

export const DUST = table.cyclone01, MODELS = table.models, DIAMETERS = table.diameters, PARALLEL = table.parallel;
export const LOADS = table.loadings, FINE = table.fineDust, FLOW = table.moreFlow, DESIGN = table.standardDesign;
export const FILTER = table.bagFilter01, TRAIN = table.train, FILTER_CURVE = table.filterCurve;
export const TEST = table.shipped[TEST_CASE], TEST_DECLARED = table.testGeometry;
export const HEAVY = LOADS[LOADS.length - 1]!, LIGHT = LOADS[0]!;
/** The limit loading of the Muschelknautz model as the case writes it (`cLimit`), kg of dust per kg of gas. */
export const LIMIT_LOADING = 0.05;

/** Printed in EPA-452/F-03-005 (Cyclones), read for this page: pages 1 to 4. */
export const SHEET = {
  velocity: 18.3,                                   // m/s, "considered the best operating velocity"
  pressure: { throughput: [500, 1000], conventional: [1000, 1500], efficient: [2000, 2500] },   // Pa
  temperature: 540,                                 // C, the highest inlet temperature it reports
  flow: [0.5, 12],                                  // m3/s, usual for a single cyclone
  ranges: [
    { kind: "high throughput", all: "80 to 99", pm10: "10 to 40", pm25: "0 to 10" },
    { kind: "conventional", all: "70 to 90", pm10: "30 to 90", pm25: "0 to 40" },
    { kind: "high efficiency", all: "80 to 99", pm10: "60 to 95", pm25: "20 to 70" },
  ],
} as const;

export const MODEL_NAME: Record<string, string> = {
  Lapple: "Lapple", LeithLicht: "Leith and Licht", IoziaLeith: "Iozia and Leith", Barth: "Barth", Muschelknautz: "Muschelknautz",
};
export const modelOf = (name: string): (typeof MODELS)[number] => MODELS.find((m) => m.model === name)!;

// ---- the flight of one particle: the terms of Lapple's cut size, on the run of cyclone01 ----

const K = DUST.kpis, G0 = 9.80665;
/** `page`: the width of the inlet of the standard design, m. */
export const inletWidth = (): number => DESIGN.inletWidth * K.bodyDiameter;
/** `page`: v^2/r at the wall, m/s2, and in units of gravity. */
export const acceleration = (v = K.inletVelocity, D = K.bodyDiameter): number => (v * v) / (D / 2);
export const timesGravity = (v = K.inletVelocity, D = K.bodyDiameter): number => acceleration(v, D) / G0;
/** `page`: the outward velocity, m/s, of a particle of `d` um by Stokes' law with that acceleration. */
export const driftSpeed = (d: number): number => ((d * 1e-6) ** 2 * (K.rho_particle - K.rho_gas) * acceleration()) / (18 * K.mu_gas);
/** `page`: the time, s, the gas takes for its turns. */
export const flightTime = (): number => (K.numberOfTurns * Math.PI * K.bodyDiameter) / K.inletVelocity;
/** `page`: the Reynolds number of the particle at that velocity. */
export const driftReynolds = (d: number): number => (K.rho_gas * driftSpeed(d) * d * 1e-6) / K.mu_gas;
/** `page`: Lapple's cut size, um, from the terms of the run. */
export const cutLaw = (b = inletWidth(), v = K.inletVelocity): number =>
  1e6 * Math.sqrt((9 * K.mu_gas * b) / (2 * Math.PI * K.numberOfTurns * v * (K.rho_particle - K.rho_gas)));
/** `page`: the part of the layer, 0 to 1, crossed after `turns` by a particle of `x` times the cut size that starts in its middle. */
export const crossed = (x: number, turns: number): number => Math.min(1, 0.5 + 0.5 * x * x * (turns / K.numberOfTurns));
/** `page`: Lapple's grade efficiency of a particle of `x` times the cut size. */
export const lappleGrade = (x: number): number => 1 / (1 + 1 / (x * x));

// ---- a dust, class by class ----------------------------------------------------------------

export interface Dust { size: readonly number[]; feed: readonly number[]; eta: readonly number[] }
export const COARSE_DUST: Dust = { size: DUST.columns.diameter_micron, feed: DUST.columns.massFrac_in, eta: DUST.columns.grade_efficiency };
export const FINE_DUST: Dust = { size: FINE.columns.diameter_micron, feed: FINE.columns.massFrac_in, eta: FINE.columns.grade_efficiency };
/** `page`: the overall efficiency as the sum over the classes. */
export const collected = (d: Dust): number => d.feed.reduce((s, m, i) => s + m * d.eta[i]!, 0);
/** `page`: the share of the escaping dust that is `max` um or smaller. */
export const escapingBelow = (max: number): number =>
  DUST.columns.massFrac_cleanGas.reduce((s, m, i) => s + (DUST.columns.diameter_micron[i]! <= max ? m : 0), 0);
export const feedBelow = (max: number): number => DUST.columns.massFrac_in.reduce((s, m, i) => s + (DUST.columns.diameter_micron[i]! <= max ? m : 0), 0);

// ---- pressure drop, fan power, diameter and number -----------------------------------------

/** `page`: the power given to the gas, kW: flow times pressure drop. */
export const power = (Q: number, dP: number): number => (Q * dP) / 1000;
/** `page`: kW over a year of `h` hours, as MWh. */
export const HOURS = 8000;
export const perYear = (kW: number): number => (kW * HOURS) / 1000;
/** `page`: rho v^2/2, Pa. */
export const velocityHead = (v = K.inletVelocity): number => 0.5 * K.rho_gas * v * v;
/** `page`: the velocity heads 16ab/De^2 of a design from its ratios. */
export const headsOf = (a: number, b: number, De: number): number => (16 * a * b) / (De * De);
export const kPa = (p: number): string => g3(p / 1000);
export const single = (D: number): (typeof DIAMETERS)[number] => DIAMETERS.find((r) => r.bodyDiameter === D)!;
export const battery = (D: number, n: number): (typeof PARALLEL)[number] => PARALLEL.find((r) => r.single_m === D && r.number === n)!;
/** `page`: g/s and mg/s from kg/s. */
export const grams = (kg_s: number): number => kg_s * 1000;
export const milligrams = (kg_s: number): number => kg_s * 1e6;
/** `page`: the dust that would escape, kg/s, if the efficiency of the light load held at any loading. */
export const escapeAtFixedEfficiency = (loading: number): number => LIGHT.solidsEscaped_mass * (loading / LIGHT.loading);
/** `page`: grams of dust in one cubic meter of the gas. */
export const dustPerVolume = (): number => grams(K.solidsIn_mass) / K.Q_gas;

// ---- the knob ------------------------------------------------------------------------------

export const BODY_KNOB = { id: "bodyDiameter", min: 0.45, max: 0.8, def: 0.5, step: 0.01 } as const;
/** The files of cyclone01 with the body diameter replaced.  The case writes it
 *  inside a block on one line, which the scalar override of methodRun.ts leaves
 *  alone, so this page edits its own copy and refuses any other spelling. */
export function bodyCase(d: number): CaseFiles {
  const raw = tutorialByName(DUST_CASE)?.files.rawFiles, dict = raw?.["system/flowsheetDict"];
  const parts = dict?.split(/(\bbodyDiameter[ \t]+)[-+0-9.eE]+(?=[ \t]+m;)/);
  if (!raw || parts?.length !== 3) throw new Error(`'${DUST_CASE}': one bodyDiameter in m was expected in system/flowsheetDict`);
  return filesToCaseFiles(DUST_CASE, { ...raw, "system/flowsheetDict": `${parts[0]}${parts[1]}${d}${parts[2]}` });
}
export interface BodyView { D: number; v: number; d50: number; eta: number; dP: number; Q: number; dust: Dust }
/** The cyclone of a run; the stored one when `r` is null. */
export function bodyView(r: RunResult | null): BodyView | null {
  const k: { [key: string]: number | undefined } | undefined = r ? r.kpis?.["cyclone"] : K;
  const c: { [key: string]: readonly number[] | undefined } | undefined = r ? r.profiles?.find((p) => p.unit === "cyclone")?.columns : DUST.columns;
  const q = ["bodyDiameter", "inletVelocity", "d50_micron", "efficiency", "dP_cyclone", "Q_gas"].map((n) => k?.[n]);
  const size = c?.["diameter_micron"], feed = c?.["massFrac_in"], eta = c?.["grade_efficiency"];
  if (!size || !feed || !eta || q.some((v) => typeof v !== "number")) return null;
  const [D, v, d50, e, dP, Q] = q as number[];
  return { D: D!, v: v!, d50: d50!, eta: e!, dP: dP!, Q: Q!, dust: { size, feed, eta } };
}
