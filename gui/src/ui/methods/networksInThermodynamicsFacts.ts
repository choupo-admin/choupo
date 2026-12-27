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
  networksInThermodynamicsFacts -- what the chapter `networks-in-thermodynamics`
  (BACKLOG C1075) says and draws.

  THE ENGINE'S: networksInThermodynamicsTable.json, native runs recorded by
  bin/curate/c1075_network_rows.py (ethyl acetate + water on a typed pair,
  without a pair with predictions refused, without a pair as written by
  default (the catalogue's predicted pair), ideal, and on the two group
  methods; four pairs of
  1-butanol + water on the measured files of curate14).
  THE LITERATURE'S: the recommended solubilities typed in that recorder with
  their pages, and the figures of three papers typed here with their pages.
  THE PAGE'S: mass fractions from mole fractions, errors, means and maxima,
  the conversions of the declared tolerance, and THE MINIATURE NETWORK:
  hinges, the form gE = x1 x2 N, the direct form with its area, one step of
  training and one round on the graph of a molecule.  That miniature is
  mathematics on numbers chosen for the page; no property of a real substance
  is computed here.  Every function of the page is marked `page`.
\*---------------------------------------------------------------------------*/

import table from "./networksInThermodynamicsTable.json";
import type { PanelKnob } from "./knobPanel.js";

export const KELVIN = 273.15;
export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
/** A signed number with its sign always written. */
export const sg = (v: number, d = 0): string => (Math.abs(v) < 0.5 * 10 ** -d ? "" : v > 0 ? "+" : "−") + Math.abs(v).toFixed(d);
/** A measured value with as many decimals as its stated uncertainty. */
export const withUncertainty = (v: number, u: number): string => { const d = (String(u).split(".")[1] ?? "").length; return `${v.toFixed(d)} ± ${u.toFixed(d)}`; };

// ---- the engine's rows: ethyl acetate + water ----------------------------------------------------------

export const M = table.molarMass;
export const ESTER = table.ester;
/** One temperature: mole fraction of the first component in the water layer and in the other layer. */
export interface Layers { T: number; xAq: number; xOrg: number }
export interface Measured { T: number; w: number; u: number; status: string; page: number }

/** page: mass fraction of a component of molar mass `m` at mole fraction x in water. */
export const massFraction = (x: number, m: number): number => x * m / (x * m + (1 - x) * M.water);

/** One row of a comparison: what the run gives, what is recommended, and the relative error in per cent. */
export interface Row { T: number; run: number; measured: number; u: number; status: string; page: number; error: number }
/** page: mass per cent of ester in the water layer and of water in the ester layer, beside the measured rows of the same rounded temperature. */
export function esterRows(layers: readonly Layers[]): { water: Row[]; ester: Row[] } {
  const row = (l: Layers, m: Measured, run: number): Row => ({ T: l.T, run, measured: m.w, u: m.u, status: m.status, page: m.page, error: 100 * (run / m.w - 1) });
  const at = (list: readonly Measured[], t: number): Measured => list.find((m) => m.T === Math.round(t))!;
  return {
    water: layers.map((l) => row(l, at(ESTER.measured.esterInWater, l.T), 100 * massFraction(l.xAq, M.ethylAcetate))),
    ester: layers.map((l) => row(l, at(ESTER.measured.waterInEster, l.T), 100 * (1 - massFraction(l.xOrg, M.ethylAcetate)))),
  };
}
/** page: mole fraction of a component of molar mass `m` at mass fraction w in water. */
export const moleFraction = (w: number, m: number): number => (w / m) / (w / m + (1 - w) / M.water);
export const PAIR_ROWS = esterRows(ESTER.layers), UNIFAC_ROWS = esterRows(ESTER.unifac.layers), DORTMUND_ROWS = esterRows(ESTER.dortmund.layers);
/** The run without a pair, as a case is written by default: the pair served by the catalogue's table of predictions, and what the run prints about it. */
export const PREDICTED = ESTER.predicted, PREDICTED_ROWS = esterRows(ESTER.predicted.layers);
/** The row of a list at the temperature of the decanter. */
export const at298 = (rows: readonly Row[]): Row => rows.find((r) => Math.abs(r.T - 298.15) < 0.01)!;

/** page: the recommended ester content of the water layer at 298 K as a mole fraction, and the distance of the run to it. */
export const X_MEASURED_298 = moleFraction(at298(PAIR_ROWS.water).measured / 100, M.ethylAcetate);
export const X_RUN_298 = ESTER.layers.find((l) => Math.abs(l.T - 298.15) < 0.01)!.xAq;

export interface Score { mean: number; max: number; lowest: number; highest: number }
/** page: mean and largest absolute relative error of a list, and its two signed ends. */
export function score(rows: readonly { error: number }[]): Score {
  const e = rows.map((r) => r.error), a = e.map(Math.abs);
  return { mean: a.reduce((s, v) => s + v, 0) / a.length, max: Math.max(...a), lowest: Math.min(...e), highest: Math.max(...e) };
}

/** THE DECLARED TOLERANCE of this project for a mixture with no dedicated formulation: a mean of 2 K in a boiling temperature and of 15 %
 *  relative in each mass fraction, and no single point beyond twice that.  It is a choice, stated; it is no standard of the literature. */
export const RULER = { kelvin: 2, percent: 15, factor: 2 } as const;
/** page: is a list of relative errors inside the tolerance? */
export const meets = (s: Score): boolean => s.mean <= RULER.percent && s.max <= RULER.factor * RULER.percent;
/** page: is a list of temperature errors (K) inside the tolerance? */
export const meetsKelvin = (mean: number, max: number): boolean => mean <= RULER.kelvin && max <= RULER.factor * RULER.kelvin;

export const P_ATM = 101325;
/** Measured boiling temperatures of the two layers, K, as the volume of solubilities compiles them. */
export const BOIL_MEASURED = ESTER.measured.boiling.map((b) => ({ ...b, T: b.tC + KELVIN }));
/** page: the two distances (K) of a run's boiling temperature of the two layers to the two measured ones, smallest first. */
export const boilErrors = (tThree: number): [number, number] => {
  const d = BOIL_MEASURED.map((b) => tThree - b.T).sort((a, b) => Math.abs(a) - Math.abs(b));
  return [d[0]!, d[1]!];
};
/** page: relative distance of the run's boiling pressure at 343.55 K to one atmosphere. */
export const pressureError = (p: number): number => p / P_ATM - 1;
/** page: slope of ln P with T (1/K) of the boiling two layers, from the runs 2 K below and above. */
export const SLOPE = Math.log(ESTER.slope[2]!.p / ESTER.slope[0]!.p) / (ESTER.slope[2]!.T - ESTER.slope[0]!.T);
/** page: the hand sum x gamma Psat over the two components, for the ester layer at 343.55 K: a second route to the run's pressure. */
export const HAND_PRESSURE = (() => {
  const b = ESTER.boil, ester = b.xOrg * b.gammaEsterOrg * b.psatEster, water = (1 - b.xOrg) * b.gammaWaterOrg * b.psatWater;
  return { ester, water, sum: ester + water };
})();
/** page: the tolerance in other units.  2 K move a boiling pressure by exp(2 slope) - 1; a pressure is x gamma Psat, so the same step is
 *  2 slope in ln gamma.  A small solubility is close to 1/gamma at infinite dilution, so 15 % of it is ln 1.15 in ln gamma. */
export const RULER_AS = {
  pressure: Math.exp(RULER.kelvin * SLOPE) - 1,
  lnGammaFromKelvin: RULER.kelvin * SLOPE,
  lnGammaFromPercent: Math.log(1 + RULER.percent / 100),
};

// ---- the engine's rows: 1-butanol + water -----------------------------------------------------------------

export const BUTANOL = table.butanol;
export type PairId = "A" | "B" | "C" | "record";
export type ButanolPair = (typeof BUTANOL.pairs)[number];
export const butanolPair = (id: string): ButanolPair => BUTANOL.pairs.find((p) => p.id === id)!;
export const PAIR_NAME: Record<PairId, string> = { A: "pair A", B: "pair B", C: "pair C", record: "the record" };
/** page: mass per cent of butanol in the water layer and of water in the butanol layer. */
export const butanolInWater = (xAq: number): number => 100 * massFraction(xAq, M.nButanol);
export const waterInButanol = (xOrg: number): number => 100 * (1 - massFraction(xOrg, M.nButanol));
/** The measured tie lines as mass per cent. */
export const TIE_LINES = BUTANOL.tieLines.map((r) => ({ T: r.T, file: r.file, aq: butanolInWater(r.xAq), org: waterInButanol(r.xOrg) }));
/** page: the layers of a pair at a measured temperature, mass per cent. */
export function pairLayers(p: ButanolPair): { T: number; aq: number; org: number }[] {
  return p.layers.map((l) => ({ T: l.T, aq: butanolInWater(l.xAq!), org: waterInButanol(l.xOrg!) }));
}
export interface PairScore { seriesMean: number; seriesMax: number; three: [number, number]; aq: Score; org: Score; lines: number }
/** page: the score of a pair, recomputed from its rows: boiling series (K), boiling of the two layers (K, against the two measured values), and each layer (%). */
export function pairScore(p: ButanolPair): PairScore {
  const layers = pairLayers(p), ds = p.tSeries.map((t, i) => Math.abs(t - BUTANOL.series[i]!.T));
  const lines = TIE_LINES.map((m) => { const l = layers.find((q) => q.T === m.T)!; return { aq: 100 * (l.aq / m.aq - 1), org: 100 * (l.org / m.org - 1) }; });
  const three = [...new Set(BUTANOL.hetero.map((h) => h.T))].map((t) => p.tThree - t).sort((a, b) => Math.abs(a) - Math.abs(b)) as [number, number];
  return { seriesMean: ds.reduce((s, v) => s + v, 0) / ds.length, seriesMax: Math.max(...ds), three, aq: score(lines.map((l) => ({ error: l.aq }))), org: score(lines.map((l) => ({ error: l.org }))), lines: lines.length };
}
/** page: mean of the measured butanol in the water layer at each temperature (tenths of a kelvin merged), for the band of the figure. */
export const MEASURED_MEAN: { T: number; aq: number }[] = (() => {
  const by = new Map<number, number[]>();
  for (const m of TIE_LINES) { const k = Math.round(m.T * 2) / 2; by.set(k, [...(by.get(k) ?? []), m.aq]); }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([T, v]) => ({ T, aq: v.reduce((s, x) => s + x, 0) / v.length }));
})();
/** The measured lines at 298.15 and 298.2 K, the temperature of a decanter. */
export const TIE_298 = TIE_LINES.filter((m) => Math.abs(m.T - 298.15) < 0.1);
export const layersAt = (p: ButanolPair, t: number): { T: number; aq: number; org: number } => pairLayers(p).find((l) => Math.abs(l.T - t) < 0.01)!;

// ---- the figures of the papers, each with its page ---------------------------------------------------------

/** Literature rows, typed from the open preprints of the three papers (page = page of the preprint named in the references). */
export const PAPERS = {
  first: { points: 317421, systems: 35012, components: 2677, testSystems: 3502, groupReach: 1658, inputNumbers: 384, hingesPerRow: 96, strings: 77e6,
    pages: { data: 17, split: 9, test: 10, form: 8, size: 19, input: 17 } },
  general: { points: 824481, systems: 46543, components: 4114, lleMean: 0.05, lleMedian: 0.04, lleGroupMean: 0.08, lleGroupMedian: 0.06, dilutionMean: 0.21, dilutionMedian: 0.11,
    low_K: 273, high_K: 428, pages: { data: 4, scores: 7, scope: 12 } },
  vapor: { points: 227062, components: 24753, perAtom: 24, perBond: 9, boilingError_K: 4.76, groupError_K: 7.88, low_K: 250, high_K: 600, lowPressure_kPa: 1,
    pages: { data: 8, numbers: 9, boiling: 20, limits: 7, low: 22 } },
} as const;

// ---- THE MINIATURE NETWORK: page arithmetic, declared ----------------------------------------------------

/** page: a hinge: zero up to c, then a ramp of slope one. */
export const hinge = (x: number, c: number): number => Math.max(0, x - c);
/** The two hinges of Example 5: f(x) = bias + w1 hinge(x, c1) + w2 hinge(x, c2). */
export const TWO_HINGES = { bias: 0.5, w: [1.0, -1.5], c: [0.2, 0.6] } as const;
/** page: the function of Example 5. */
export const twoHinges = (x: number): number => TWO_HINGES.bias + TWO_HINGES.w[0] * hinge(x, TWO_HINGES.c[0]) + TWO_HINGES.w[1] * hinge(x, TWO_HINGES.c[1]);
export const HINGE_POINTS = [0, 0.2, 0.4, 0.6, 0.8, 1].map((x) => ({ x, h1: hinge(x, TWO_HINGES.c[0]), h2: hinge(x, TWO_HINGES.c[1]), y: twoHinges(x) }));
/** page: the smooth bend that the published networks use in place of the sharp hinge, z / (1 + exp(-z)). */
export const smoothBend = (z: number): number => z / (1 + Math.exp(-z));

/** The numbers of Example 6: N(x1) = a + b x1. */
export const MINI = { a: 1.2, b: 0.8, x1: 0.3 } as const;
/** page: gE/RT = x1 x2 N(x1) with N = a + b x1. */
export const gEform = (x1: number, a: number, b: number): number => x1 * (1 - x1) * (a + b * x1);
/** page: the two ln gamma that the tangent rule gives for gE/RT = x1 x2 (a + b x1), and their slopes with x1. */
export function fromGE(x1: number, a: number, b: number): { N: number; dN: number; ln1: number; ln2: number; slope1: number; slope2: number; duhem: number } {
  const x2 = 1 - x1, N = a + b * x1, dN = b;
  const ln1 = x2 * x2 * (N + x1 * dN), ln2 = x1 * x1 * (N - x2 * dN);
  const slope1 = -2 * x2 * (N + x1 * dN) + x2 * x2 * 2 * dN, slope2 = 2 * x1 * (N - x2 * dN) + x1 * x1 * 2 * dN;
  return { N, dN, ln1, ln2, slope1, slope2, duhem: x1 * slope1 + x2 * slope2 };
}
export const EX6 = fromGE(MINI.x1, MINI.a, MINI.b);

/** The direct form: two separate functions, ln gamma1 = x2^2 (p + q x1) and ln gamma2 = x1^2 (r + s x1), four free numbers. */
export interface Direct { p: number; q: number; r: number; s: number }
/** page: the direct form that the gE form of Example 6 implies: p = a, q = 2b, r = a - b, s = 2b. */
export const directOf = (a: number, b: number): Direct => ({ p: a, q: 2 * b, r: a - b, s: 2 * b });
export const directLn1 = (x1: number, d: Direct): number => (1 - x1) ** 2 * (d.p + d.q * x1);
export const directLn2 = (x1: number, d: Direct): number => x1 ** 2 * (d.r + d.s * x1);
/** page: the area test in closed form: the integral of ln(gamma1/gamma2) from 0 to 1, which the Gibbs-Duhem relation sets to zero. */
export const area = (d: Direct): number => d.p / 3 + d.q / 12 - d.r / 3 - d.s / 4;
/** page: the same integral by the trapezoid rule on 2000 strips, a second route to the closed form. */
export const areaBySum = (d: Direct, n = 2000): number => {
  let s = 0;
  for (let i = 0; i <= n; i++) { const x = i / n, v = directLn1(x, d) - directLn2(x, d); s += (i === 0 || i === n ? 0.5 : 1) * v; }
  return s / n;
};
/** page: gE/RT that the direct form implies, x1 ln gamma1 + x2 ln gamma2, and the ln gamma1 that the tangent rule gives back from it. */
export const directGE = (x1: number, d: Direct): number => x1 * directLn1(x1, d) + (1 - x1) * directLn2(x1, d);
export function ln1Back(x1: number, d: Direct, h = 1e-5): number {
  const slope = (directGE(x1 + h, d) - directGE(x1 - h, d)) / (2 * h);
  return directGE(x1, d) + (1 - x1) * slope;
}
/** The slider of Figure 4: the number s of the direct form.  On the left the same value sets b = s/2, so that both forms start equal at 1.6. */
export const S_KNOB: PanelKnob & { def: number } = {
  id: "directS", label: "the number s", min: 1.0, max: 2.2, step: 0.2, def: 1.6,
  why: "page arithmetic on the miniature model: at 1.6 the two forms are the same model",
};
export const DIRECT_BASE = directOf(MINI.a, MINI.b);
/** page: the two models of Figure 4 for one position of the slider. */
export const sliderModels = (s: number): { inside: Direct; direct: Direct } => ({ inside: directOf(MINI.a, s / 2), direct: { ...DIRECT_BASE, s } });

/** Example 7: one adjustable number a in gE/RT = a x1 x2, one synthetic point, one step. */
export const TRAIN = { x1: 0.3, target: 0.6, start: 1.0, step: 2 } as const;
/** page: ln gamma1 of the one-number model, a x2^2, and its slope with a, written as the two links of the chain: x1 x2 + x2 (1 - 2 x1). */
export const trainModel = (a: number): number => a * (1 - TRAIN.x1) ** 2;
export const TRAIN_LINKS = { g: TRAIN.x1 * (1 - TRAIN.x1), tangent: (1 - TRAIN.x1) * (1 - 2 * TRAIN.x1) };
export const TRAIN_SLOPE = TRAIN_LINKS.g + TRAIN_LINKS.tangent;
export const lossOf = (a: number): number => (trainModel(a) - TRAIN.target) ** 2;
export interface TrainState { a: number; model: number; error: number; loss: number; gradient: number }
/** page: where the model stands for a value of a. */
export const trainAt = (a: number): TrainState => {
  const model = trainModel(a), error = model - TRAIN.target;
  return { a, model, error, loss: error * error, gradient: 2 * error * TRAIN_SLOPE };
};
/** page: one step of size `step` against the slope of the loss. */
export const trainStep = (a: number, step: number = TRAIN.step): number => a - step * trainAt(a).gradient;
export const TRAIN_PATH: readonly TrainState[] = [trainAt(TRAIN.start), trainAt(trainStep(TRAIN.start)), trainAt(trainStep(trainStep(TRAIN.start)))];
/** page: the value of a at which the model meets the point. */
export const TRAIN_BEST = TRAIN.target / TRAIN_SLOPE;
/** page: the same first step with a step size of 5. */
export const TRAIN_TOO_FAR = trainAt(trainStep(TRAIN.start, 5));

/** Example 8: ethyl acetate as a graph.  Atoms in the order of the string CCOC(C)=O read along the chain; one number per atom, its count of hydrogens. */
export const GRAPH = {
  atoms: [
    { id: "C1", el: "C", h: 3 }, { id: "C2", el: "C", h: 2 }, { id: "O3", el: "O", h: 0 },
    { id: "C4", el: "C", h: 0 }, { id: "O5", el: "O", h: 0 }, { id: "C6", el: "C", h: 3 },
  ],
  bonds: [[0, 1], [1, 2], [2, 3], [3, 4], [3, 5]] as readonly (readonly [number, number])[],
} as const;
export const neighbors = (i: number): number[] => GRAPH.bonds.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : []));
/** page: one round: each atom adds the mean of its neighbors to its own number. */
export const graphRound = (v: readonly number[]): number[] => v.map((x, i) => { const n = neighbors(i); return x + n.reduce((s, j) => s + v[j]!, 0) / n.length; });
export const GRAPH_START: readonly number[] = GRAPH.atoms.map((a) => a.h);
export const GRAPH_ONE = graphRound(GRAPH_START), GRAPH_TWO = graphRound(GRAPH_ONE);
export const sum = (v: readonly number[]): number => v.reduce((s, x) => s + x, 0);

/** page: n hinges that follow a curve: straight pieces between n + 1 equally spaced points of it.  Returns the knots, the weight of each hinge and the largest gap. */
export function hingeFit(curve: (x: number) => number, n: number): { knots: { x: number; y: number }[]; weights: number[]; gap: number; at: (x: number) => number } {
  const knots = Array.from({ length: n + 1 }, (_, k) => ({ x: k / n, y: curve(k / n) }));
  const slopes = knots.slice(1).map((k, i) => (k.y - knots[i]!.y) * n), weights = slopes.map((s, i) => (i === 0 ? s : s - slopes[i - 1]!));
  const at = (x: number): number => knots[0]!.y + weights.reduce((s, w, i) => s + w * hinge(x, i / n), 0);
  let gap = 0;
  for (let i = 0; i <= 400; i++) gap = Math.max(gap, Math.abs(at(i / 400) - curve(i / 400)));
  return { knots, weights, gap, at };
}
/** The curve of Figure 3: the gE/RT of Example 6. */
export const CURVE = (x: number): number => gEform(x, MINI.a, MINI.b);
export const HINGE_COUNTS = [2, 4, 8] as const;

// ---- the map of the chain, and where each section stands on it ---------------------------------------------

/** Route A: numbers for a known equation.  Route B: the excess Gibbs energy itself. */
export type Route = "A" | "B" | "both";
export type BoxId = "measured" | "molecules" | "network" | "routeA" | "routeB" | "gamma" | "phases" | "decanter";
export const ROUTE_NAME: Record<Route, string> = { A: "route A", B: "route B", both: "both routes" };
/** For each section: its route, the boxes of the map that it opens, and one sentence. */
export const PLACE: Readonly<Record<number, { route: Route; lit: readonly BoxId[]; says: string }>> = {
  1: { route: "both", lit: ["routeB", "routeA", "gamma", "phases", "decanter"], says: "The network answered by route B.  Its answer was rewritten as numbers of route A, and the run starts from those." },
  2: { route: "both", lit: ["measured", "decanter"], says: "How far may the last box be from a measurement?" },
  3: { route: "A", lit: ["measured", "routeA", "gamma", "phases"], says: "Numbers fitted to measurements on the two liquids.  No network takes part." },
  4: { route: "both", lit: ["network"], says: "Inside the box called network, which is the same on both routes." },
  5: { route: "B", lit: ["routeB", "gamma"], says: "The network gives the excess Gibbs energy, and its slopes give the activity coefficients." },
  6: { route: "both", lit: ["measured", "network"], says: "From a measurement back to the numbers inside the network.  The way is the same on both routes; Example 7 takes route B." },
  7: { route: "both", lit: ["molecules"], says: "What goes into the network, on either route." },
  8: { route: "both", lit: ["network", "routeB", "routeA", "decanter"], says: "Published networks of route B, and the answer of one of them rewritten for route A." },
  9: { route: "A", lit: ["routeA", "gamma", "phases", "decanter"], says: "The engine takes the numbers of a known equation, wherever they come from." },
};
/** For each example, its route. */
export const EXAMPLE_ROUTE: Readonly<Record<number, Route>> = { 1: "both", 2: "both", 3: "both", 4: "A", 5: "both", 6: "B", 7: "B", 8: "both", 9: "both", 10: "A" };

/** page: the error of the predicted water layer at 298.15 K as a difference of logarithms. */
export const LN_ERROR_298 = Math.log(at298(PAIR_ROWS.water).run / at298(PAIR_ROWS.water).measured);

// ---- the last problem: gE/RT = x1 x2 N with a constant N ---------------------------------------------------

export const LAST = { N: 2, x1: 0.25 } as const;
/** page: Gibbs energy of mixing over RT for a constant N. */
export const mixing = (x1: number, N: number): number => (x1 <= 0 || x1 >= 1 ? 0 : x1 * Math.log(x1) + (1 - x1) * Math.log(1 - x1) + x1 * (1 - x1) * N);
/** page: its second derivative with x1. */
export const curvature = (x1: number, N: number): number => 1 / (x1 * (1 - x1)) - 2 * N;
/** page: the smaller mole fraction of the two layers for N above 2: ln(x2/x1) = N (1 - 2 x1), by halving between zero and the point of no curvature. */
export function layerOf(N: number): number | null {
  if (N <= 2) return null;
  const h = (x: number): number => Math.log((1 - x) / x) - N * (1 - 2 * x);
  let lo = 1e-12, hi = (1 - Math.sqrt(1 - 2 / N)) / 2;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (h(m) > 0) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
/** page: the range of N that the percentage of the tolerance leaves open, since ln gamma at infinite dilution is N itself. */
export const LAST_RANGE = { low: LAST.N - RULER_AS.lnGammaFromPercent, high: LAST.N + RULER_AS.lnGammaFromPercent };
/** The three values of N that the figure of the last problem draws. */
export const LAST_DRAWN = [1.6, 2, 2.6] as const;
