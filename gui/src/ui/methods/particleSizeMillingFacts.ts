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
  particleSizeMillingFacts -- the numbers of the chapter `particle-size-milling`
  (BACKLOG C1033, part 3).

  Every engine number comes from particleSizeMillingTable.json, written by
  bin/curate/c1033_milling_runs.py from native runs of the solids cases and of
  scratch copies of three of them; the live figure reads the run of
  mill02_bond_crosscheck.  The functions marked `page` are sums, ratios and
  the geometry of a rectangular block.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import type { DictOverride } from "../../case/methodRun.js";
import table from "../../case/particleSizeMillingTable.json";

export const T = table;
export const PSD_CASE = "psd01_grid_and_moments";
export const MILL_CASE = "mill01_limestone_herbstFuerstenau";
export const ENERGY_CASE = "mill02_bond_crosscheck";
export const IMPACT_CASE = "mill03_impact_vogelPeukert";
export const SCREEN_CASE = "screen01_dolomite_karra";
export const DECLARED_SCREEN_CASE = "screen02_declared_rosinRammler";
export const CIRCUIT_CASE = "circuit01_herbstFuerstenau_closedCircuit";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
export const g2 = sig(2), g3 = sig(3), g4 = sig(4);
/** `page`: a fraction as a percentage, three figures. */
export const pct = (v: number | null | undefined): string => (typeof v === "number" ? g3(v * 100) : "—");

export type StreamRow = typeof table.psd01.blend;

// ---- one particle -------------------------------------------------------------------------

/** `page`: the sizes of a block a x a x c (c the longest side): the square opening it passes end on,
 *  the sphere of its volume, the sphere of its surface per volume. */
export function blockSizes(a: number, c: number): { sieve: number; volume: number; surfaceVolume: number } {
  const V = a * a * c, A = 2 * a * a + 4 * a * c;
  return { sieve: a, volume: Math.cbrt((6 * V) / Math.PI), surfaceVolume: (6 * V) / A };
}
export const BLOCKS: readonly { id: string; a: number; c: number; name: string }[] = [
  { id: "cube", a: 1, c: 1, name: "cube, 1 × 1 × 1 mm" },
  { id: "short", a: 1, c: 2, name: "block, 1 × 1 × 2 mm" },
  { id: "long", a: 1, c: 3, name: "block, 1 × 1 × 3 mm" },
];
export const longBlock = (): { sieve: number; volume: number; surfaceVolume: number } => blockSizes(1, 3);

// ---- a distribution -----------------------------------------------------------------------

/** `page`: the running sum of the class fractions, at the upper edge of each class. */
export function passing(massFrac: readonly number[]): number[] {
  let s = 0;
  return massFrac.map((w) => (s += w));
}
/** `page`: the mass fraction below a size that is an edge of the grid. */
export function passingAt(row: Pick<StreamRow, "massFrac" | "edges_um">, edge: number): number {
  const k = row.edges_um.findIndex((e) => Math.abs(e / edge - 1) < 1e-4);
  return k <= 0 ? NaN : passing(row.massFrac)[k - 1]!;
}
export const POWDERS = table.psd01;
/** `page`: the share of powder A in the blend, by mass. */
export const shareA = (): number => POWDERS.powderA.kg_s / (POWDERS.powderA.kg_s + POWDERS.powderB.kg_s);
const mix = (a: number, b: number): number => shareA() * a + (1 - shareA()) * b;
/** `page`: the surface of the blend as the mass-weighted sum of the surfaces of the two powders. */
export const blendSurface = (): number => mix(POWDERS.powderA.Sv_m2_m3, POWDERS.powderB.Sv_m2_m3);
/** `page`: the mean surface size that goes with that surface, µm. */
export const blendMeanFromSurface = (): number => (6 / blendSurface()) * 1e6;
/** `page`: the mass-weighted average of the two mean surface sizes, µm, the frequent error. */
export const blendMeanArithmetic = (): number => mix(POWDERS.powderA.d32_um, POWDERS.powderB.d32_um);

// ---- breakage ------------------------------------------------------------------------------

export const MILL = table.mill01;
export const TOP = MILL.columns.extent.length - 1;
/** `page`: the specific rate of breakage of a class, 1/min: the extent of the run over its residence time. */
export const rate = (k: number): number => MILL.columns.extent[k]! / (MILL.kpis.residenceTime_s / 60);
/** `page`: what is left of the feed class after an extent, with every particle staying the same time, and with a mixed content. */
export const leftPlug = (extent: number): number => Math.exp(-extent);
export const leftMixed = (extent: number): number => 1 / (1 + extent);
/** `page`: the extent that leaves the fraction `left` of the feed class. */
export const extentPlug = (left: number): number => Math.log(1 / left);
export const extentMixed = (left: number): number => 1 / left - 1;
/** The shares of the fragments of the top class, from the finest class up. */
export const SHARES = table.breakage.shares;
/** The largest size, µm, at which the impact mill of mill03 breaks nothing (upper edge of the last class of zero extent). */
export const impactThreshold = (): number => table.mill03.x_um[table.mill03.extent.filter((e) => e === 0).length - 1]!;

// ---- energy --------------------------------------------------------------------------------

export const BOND = table.mill02;
export const SWEEP = table.energySweep;
/** `page`: how many times the surface per volume grows in the plug-flow mill of mill02. */
export const surfaceGrowth = (): number => BOND.millPlugFlow.kpis.product_Sv_m2_m3 / BOND.millPlugFlow.kpis.feed_Sv_m2_m3;

// ---- screening -----------------------------------------------------------------------------

export const SCREEN = table.screen01, DECLARED = table.screen02;
/** `page`: the finest class of the declared screen that leaves with the oversize, over the feed and over the oversize. */
export function finesInOversize(): { ofFeed: number; ofOversize: number } {
  const ofFeed = DECLARED.columns.feed_massFrac[0]! * DECLARED.columns.partition_actual[0]!;
  return { ofFeed, ofOversize: ofFeed / DECLARED.kpis.solidsTo_oversize };
}

// ---- the circuit ---------------------------------------------------------------------------

export const CIRCUIT = table.circuit01, OPEN = table.open;
/** `page`: kg/s as t/h. */
export const tph = (kg_s: number): number => kg_s * 3.6;
/** `page`: the circulating load, oversize returned over fresh feed. */
export const circulatingLoad = (): number => CIRCUIT.streams.recycle.kg_s / CIRCUIT.streams.fresh.kg_s;
/** `page`: the feed of the mill over the fresh feed, the mean number of passes. */
export const passes = (): number => CIRCUIT.streams.millFeed.kg_s / CIRCUIT.streams.fresh.kg_s;
/** `page`: the power of the two halves of the mill together, kW. */
export const circuitPower = (): number => CIRCUIT.kpis.millFirstHalf.W_shaft_kW + CIRCUIT.kpis.millSecondHalf.W_shaft_kW;
/** `page`: a power per tonne of fresh feed, kWh/t. */
export const perTonne = (kW: number): number => kW / tph(CIRCUIT.streams.fresh.kg_s);
/** The cut of the classifier as an edge of the grid, µm, and the upper edge of the pan. */
export const CUT = CIRCUIT.streams.product.edges_um[4]!;
export const PAN = CIRCUIT.streams.product.edges_um[1]!;
/** `page`: the power of a single pass to the same d80, over the power of the circuit. */
export const powerRatio = (): number => OPEN.sameD80.W_kW / circuitPower();
/** `page`: the circulating load from the three sieve analyses around the classifier, all read at the cut. */
export function loadFromSieves(): { discharge: number; recycle: number; product: number; load: number } {
  const at = (n: "millDischarge" | "recycle" | "product"): number => passingAt(CIRCUIT.streams[n], CUT);
  const discharge = at("millDischarge"), recycle = at("recycle"), product = at("product");
  return { discharge, recycle, product, load: (product - discharge) / (discharge - recycle) };
}

// ---- the live run --------------------------------------------------------------------------

/** The specific energy of both mills of mill02, kWh per tonne: the range of the recorded sweep. */
export const ENERGY_KNOB = { id: "specificEnergy", min: 0.5, max: 8, def: 1.82, step: 0.02 } as const;
export const energyOverrides = (e: number): readonly DictOverride[] =>
  [1, 2].map((occurrence) => ({ file: "system/flowsheetDict", key: "specificEnergy", value: e, unit: "kWh/t", occurrence }));

export interface MillRow { x: number[]; feed: number[]; product: number[]; k: { [key: string]: number } }
export interface MillView { plug: MillRow; mixed: MillRow }
/** The two mills of a run; the stored results when `r` is null. */
export function millView(r: RunResult | null): MillView | null {
  const stored = (u: "millPlugFlow" | "millMixed"): MillRow => {
    const m = BOND[u];
    return { x: m.columns.x_um, feed: m.columns.feed_passing, product: m.columns.product_passing, k: m.kpis };
  };
  if (!r) return { plug: stored("millPlugFlow"), mixed: stored("millMixed") };
  const of = (u: string): MillRow | null => {
    const c = r.profiles?.find((p) => p.unit === u)?.columns, k = r.kpis?.[u];
    return c?.["x_um"] && c["feed_passing"] && c["product_passing"] && k
      ? { x: c["x_um"], feed: c["feed_passing"], product: c["product_passing"], k } : null;
  };
  const plug = of("millPlugFlow"), mixed = of("millMixed");
  return plug && mixed ? { plug, mixed } : null;
}
