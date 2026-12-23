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
  recycleAndPurgeFacts -- what the chapter "Recycle and purge" reads from the
  golden masters of two shipped cases, and the arithmetic the page does on
  them (tool id `recycle-and-purge`; BACKLOG C747, the sub-node
  `recycle-purge-bypass`; docs/reviews/2026-12-20-c747-empty-subnodes.md).

  THE WITNESSES (both choupoSolve, read as their `expected` files)
    loop   tutorials/steady/flowsheets/process03_recycle        -- mixer, stirred reactor, flash,
                                                                   splitter; 60 % of the flash liquid back
    purge  tutorials/steady/flowsheets/ammonia01_synthesis_loop -- mixer, Gibbs converter, separator,
                                                                   let-down drum, splitter with a purge

  NO PHYSICS HERE.  Every engine number is a golden row; the feed compositions
  are the cases' own `0/` stream files (inputs).  Flows per hour, ratios, sums
  and differences are the page's arithmetic, each in ONE function below, and
  the tool marks them `page`.
\*---------------------------------------------------------------------------*/

import LOOP_GOLDEN from "../../../../tutorials/steady/flowsheets/process03_recycle/expected?raw";
import LOOP_FEED from "../../../../tutorials/steady/flowsheets/process03_recycle/0/freshFeed?raw";
import PURGE_GOLDEN from "../../../../tutorials/steady/flowsheets/ammonia01_synthesis_loop/expected?raw";
import FIGURE_ROWS from "./figureRowsRecorded.json";
import PURGE_FEED from "../../../../tutorials/steady/flowsheets/ammonia01_synthesis_loop/0/makeup?raw";

export const LOOP_CASE = "steady/flowsheets/process03_recycle";
export const PURGE_CASE = "steady/flowsheets/ammonia01_synthesis_loop";

const PER_H = 3600;

/** One row of an `expected` file, by kind, name and key; throws on an absent row. */
export function goldenRow(text: string, kind: string, name: string, key: string): number {
  for (const line of text.split("\n")) {
    const f = line.trim().split(/\s+/);
    if (f[0] === kind && f[1] === name && f[2] === key) return Number(f[3]);
  }
  throw new Error(`recycleAndPurge: no golden row ${kind} ${name} ${key}`);
}

/** The `componentMolarFlows { name value kmol/h; }` block of a stream file of a case (an INPUT), kmol/h. */
export function feedFlows(text: string): Record<string, number> {
  const block = /componentMolarFlows\s*\{([^}]*)\}/.exec(text.replace(/\/\*[\s\S]*?\*\//g, ""))?.[1] ?? "";
  const out: Record<string, number> = {};
  for (const m of block.matchAll(/(\w+)\s+([-+0-9.eE]+)\s+kmol\/h\s*;/g)) out[m[1]!] = Number(m[2]);
  return out;
}

const flow = (text: string, stream: string): number => goldenRow(text, "stream", stream, "F") * PER_H;

// ---- the loop: process03_recycle ------------------------------------------------------

export interface LoopFacts {
  /** PAGE: golden stream flows (kmol/s) times 3600, kmol/h */
  fresh: number; recycle: number; mixed: number; liqOut: number; liqProd: number; vapProd: number;
  /** ENGINE: the reactor's own feed flow, kmol/h, and its conversion of the limiting reactant per pass */
  reactorIn: number; xPass: number;
  /** ENGINE: extent of reaction, mol/s */
  xi: number;
  /** INPUT: ethanol in the fresh feed, kmol/h */
  ethanolFresh: number;
  /** PAGE: recycle over fresh feed; recycle over the stream that is split */
  recycleRatio: number; splitFraction: number;
  /** PAGE: fresh + recycle - mixed (the mixer), fresh - products (the outer boundary), kmol/h */
  mixerResidual: number; boundaryResidual: number;
  /** PAGE: extent in kmol/h; ethanol into the reactor (extent over conversion per pass); ethanol recycled */
  xiKmolH: number; ethanolReactorIn: number; ethanolRecycled: number;
  /** PAGE: extent over the ethanol of the fresh feed */
  xOverall: number;
}

export function loopFacts(): LoopFacts {
  const g = LOOP_GOLDEN;
  const fresh = flow(g, "freshFeed"), recycle = flow(g, "recycle"), mixed = flow(g, "mixed");
  const liqOut = flow(g, "liqOut"), liqProd = flow(g, "liqProd"), vapProd = flow(g, "vapProd");
  const xPass = goldenRow(g, "kpi", "reactor", "X_limiting"), xi = goldenRow(g, "kpi", "reactor", "xi_mol_per_s");
  const ethanolFresh = feedFlows(LOOP_FEED)["ethanol"] ?? NaN;
  const xiKmolH = xi * PER_H / 1000;
  const ethanolReactorIn = xiKmolH / xPass;
  return {
    fresh, recycle, mixed, liqOut, liqProd, vapProd,
    reactorIn: goldenRow(g, "kpi", "reactor", "F_in_kmol_h"), xPass, xi, ethanolFresh,
    recycleRatio: recycle / fresh, splitFraction: recycle / liqOut,
    mixerResidual: fresh + recycle - mixed, boundaryResidual: fresh - liqProd - vapProd,
    xiKmolH, ethanolReactorIn, ethanolRecycled: ethanolReactorIn - ethanolFresh,
    xOverall: xiKmolH / ethanolFresh,
  };
}

// ---- the purge: ammonia01_synthesis_loop ---------------------------------------------

export interface PurgeFacts {
  /** PAGE: golden stream flows times 3600, kmol/h */
  makeup: number; recycle: number; mixed: number; unreacted: number; purge: number; product: number; letdownGas: number;
  /** ENGINE: mole fractions the converter reports, and its molar flows in and out, mol/s */
  yAr: number; yNH3: number; nIn: number; nOut: number;
  /** INPUT: argon and total of the make-up, kmol/h */
  argonMakeup: number; makeupInput: number;
  /** PAGE: argon fraction of the make-up; the converter's argon fraction over it */
  yArMakeup: number; argonFactor: number;
  /** PAGE: purge over the gas that is split; recycle over make-up */
  purgeFraction: number; recycleRatio: number;
  /** PAGE: the three exits summed, kmol/h; make-up less exits; the converter's in less out, kmol/h */
  exits: number; molesLostBoundary: number; molesLostConverter: number;
  /** PAGE: the argon of the make-up over the purge flow: the argon fraction of the purge if it were the only exit */
  yArPurgeBound: number;
}

export function purgeFacts(): PurgeFacts {
  const g = PURGE_GOLDEN;
  const makeup = flow(g, "makeup"), recycle = flow(g, "recycle"), mixed = flow(g, "mixed");
  const unreacted = flow(g, "unreactedGas"), purge = flow(g, "purge");
  const product = flow(g, "productNH3"), letdownGas = flow(g, "letdownGas");
  const yAr = goldenRow(g, "kpi", "converter", "y_Ar"), yNH3 = goldenRow(g, "kpi", "converter", "y_NH3");
  const nIn = goldenRow(g, "kpi", "converter", "N_in_mol_s"), nOut = goldenRow(g, "kpi", "converter", "N_out_mol_s");
  const feed = feedFlows(PURGE_FEED);
  const argonMakeup = feed["Ar"] ?? NaN;
  const makeupInput = Object.values(feed).reduce((s, v) => s + v, 0);
  const yArMakeup = argonMakeup / makeupInput;
  const exits = product + purge + letdownGas;
  return {
    makeup, recycle, mixed, unreacted, purge, product, letdownGas, yAr, yNH3, nIn, nOut,
    argonMakeup, makeupInput, yArMakeup, argonFactor: yAr / yArMakeup,
    purgeFraction: purge / unreacted, recycleRatio: recycle / makeup,
    exits, molesLostBoundary: makeup - exits, molesLostConverter: (nIn - nOut) * PER_H / 1000,
    yArPurgeBound: argonMakeup / purge,
  };
}

// ---- the same loop at three purge fractions (recorded runs, bin/curate/c1030_figure_rows.py) ----

export interface PurgeRun {
  /** INPUT: the splitter fraction of the run */
  fraction: number;
  /** ENGINE: molar flows of the run, kmol/h */
  makeup: number; recycle: number; mixed: number; reacted: number; unreacted: number; purge: number; product: number; letdownGas: number;
  /** ENGINE: argon in the make-up, in the recycle, through the converter and in the purge, kmol/h */
  arMakeup: number; arRecycle: number; arLoop: number; arPurge: number;
  /** ENGINE: hydrogen in the purge, kmol/h */
  h2Purge: number;
  /** PAGE: argon fraction of the recycled gas (and of the purge); share of the make-up's argon that the purge carries; share of its hydrogen */
  yAr: number; arShare: number; h2Share: number;
}

export function purgeRuns(): PurgeRun[] {
  return FIGURE_ROWS.purge.rows.map(({ fraction, streams: s }) => ({
    fraction, makeup: s.makeup.F, recycle: s.recycle.F, mixed: s.mixed.F, reacted: s.reacted.F, unreacted: s.unreactedGas.F,
    purge: s.purge.F, product: s.productNH3.F, letdownGas: s.letdownGas.F,
    arMakeup: s.makeup.Ar, arRecycle: s.recycle.Ar, arLoop: s.reacted.Ar, arPurge: s.purge.Ar, h2Purge: s.purge.H2,
    yAr: s.purge.Ar / s.purge.F, arShare: s.purge.Ar / s.makeup.Ar, h2Share: s.purge.H2 / s.makeup.H2,
  }));
}
/** The splitter fraction the case itself declares. */
export const CASE_PURGE_FRACTION = FIGURE_ROWS.purge.caseFraction;

// ---- the problems: the page's arithmetic on the statements' numbers -------------------

/** Problem 1: a loop with a perfect separation; conversion per pass X, all unreacted A recycled. */
export function solveRecycle(freshA: number, xPass: number): { reactorA: number; recycleA: number; ratio: number; xOverall: number } {
  const reactorA = freshA / xPass;
  return { reactorA, recycleA: reactorA - freshA, ratio: (reactorA - freshA) / freshA, xOverall: 1 };
}

/** Problem 2: the purge that holds an inert at a set fraction of the purged gas, when the purge is its only exit. */
export function solvePurge(feed: number, yInertFeed: number, yInertLoop: number): { inertIn: number; purge: number; purgeShare: number } {
  const inertIn = feed * yInertFeed;
  const purge = inertIn / yInertLoop;
  return { inertIn, purge, purgeShare: purge / feed };
}

/** Problem 3: the share of a stream that goes around a unit so that the mixture meets a target. */
export function solveBypass(xFeed: number, xTreated: number, xTarget: number): { bypass: number } {
  return { bypass: (xTarget - xTreated) / (xFeed - xTreated) };
}
