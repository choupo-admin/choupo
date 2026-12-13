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
  phaseContactFacts -- what the chapter "Two phases in counter-current
  contact" (tool id `phase-contact`, Absorption and extraction family;
  BACKLOG C674) reads from its engine run, and the balances the page
  computes itself, as pure functions so a test holds them without a browser.

  TWO POPULATIONS, kept apart and marked apart on the page.

  (1) ENGINE.  The worked example is a run of the bundled case
      steady/absorption/absorber01_NH3_water as shipped.  The stream flows
      and compositions, the unit's recovery and its equilibrium ratio at the
      feed temperature, and the stage profile (temperature and the two mole
      fractions of each stage) are published by the run.

  (2) PAGE.  The solute-free flows and the ratios, the two sides of the
      solute balance, the operating line checked plane by plane against the
      engine's stages, the driving forces, the minimum solvent flow and the
      four problems are arithmetic of this file on engine numbers or on the
      constants of a problem statement.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { CONTACT_PROBLEM } from "./phaseContactLesson.js";

/** The bundled witness of the worked example. */
export const CONTACT_WITNESS = "steady/absorption/absorber01_NH3_water";
export const CONTACT_UNIT = "scrubber";
export const CONTACT_STREAMS = { gasFeed: "gasFeed", solvent: "solvent", cleanGas: "cleanGas", richLiquid: "richLiquid" } as const;
/** The solute, the carrier of the feed phase and the carrier of the solvent phase, by the component names of the case. */
export const CONTACT_SPECIES = { solute: "NH3", carrier: "N2", solvent: "water" } as const;

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const PER_HOUR = 3600;

/** Ratio from a mole fraction, and back. */
export const ratioOf = (frac: number): number => frac / (1 - frac);
export const fractionOf = (ratio: number): number => ratio / (1 + ratio);
/** Equilibrium ratio of the feed phase against the ratio of the solvent phase, for a straight line in mole fractions. */
export const equilibriumY = (K: number, X: number): number => (K * X) / (1 + (1 - K) * X);
/** The solvent-phase ratio in equilibrium with a feed-phase ratio, the inverse of equilibriumY. */
export const equilibriumX = (K: number, Y: number): number => Y / (K - (1 - K) * Y);

export interface StageRow {
  stage: number; T: number | null;
  /** engine: mole fractions leaving the stage (liquid x, gas y of the solute) */
  x: number; y: number;
  /** page: ratios of the two */
  X: number; Y: number;
  /** page: y / x, the equilibrium ratio the stage works at */
  K: number | null;
  /** engine: the gas ratio arriving at the stage from below (the next stage's, or the feed's at the bottom) */
  Yarriving: number | null;
  /** page: the gas ratio the operating line gives at this plane */
  YonLine: number | null;
}

export interface ContactFacts {
  /** engine, kmol/h */
  gasFeed: number | null; solventFlow: number | null; cleanGasFlow: number | null; richLiquidFlow: number | null;
  recoveryEngine: number | null; K_feed: number | null; T_top: number | null; T_bottom: number | null; T_solvent: number | null;
  /** page: the solute-free flows, kmol/h (nitrogen of the gas, water of the liquid) */
  Fs: number | null; FsOut: number | null; Ss: number | null; SsOut: number | null;
  /** page: the four ratios */
  Y_in: number | null; Y_out: number | null; X_in: number | null; X_out: number | null;
  /** page: the two sides of the solute balance, kmol/h, and the recovery from the ratios */
  feedSide: number | null; solventSide: number | null; recoveryPage: number | null;
  rows: StageRow[];
}

const EMPTY: ContactFacts = {
  gasFeed: null, solventFlow: null, cleanGasFlow: null, richLiquidFlow: null,
  recoveryEngine: null, K_feed: null, T_top: null, T_bottom: null, T_solvent: null,
  Fs: null, FsOut: null, Ss: null, SsOut: null, Y_in: null, Y_out: null, X_in: null, X_out: null,
  feedSide: null, solventSide: null, recoveryPage: null, rows: [],
};

/** The component flow of a named stream, kmol/h (null when the stream or the figure is absent). */
function flowOf(r: RunResult, name: string, comp: string): number | null {
  const s = r.streams.find((x) => x.name === name);
  if (!s) return null;
  const z = fin(s.composition?.[comp]) ?? 0;
  return fin(s.F) === null ? null : s.F * z * PER_HOUR;
}

/** The worked example out of its run (all null for a run that has not arrived). */
export function contactFacts(r: RunResult | null | undefined): ContactFacts {
  if (!r) return EMPTY;
  const k = r.kpis?.[CONTACT_UNIT];
  const sp = CONTACT_SPECIES, st = CONTACT_STREAMS;
  const stream = (n: string) => r.streams.find((x) => x.name === n);
  const solIn = flowOf(r, st.gasFeed, sp.solute), solOut = flowOf(r, st.cleanGas, sp.solute);
  const Fs = flowOf(r, st.gasFeed, sp.carrier), FsOut = flowOf(r, st.cleanGas, sp.carrier);
  const Ss = flowOf(r, st.solvent, sp.solvent), SsOut = flowOf(r, st.richLiquid, sp.solvent);
  const solLiqIn = flowOf(r, st.solvent, sp.solute) ?? 0, solLiqOut = flowOf(r, st.richLiquid, sp.solute);
  const ok = (v: number | null): v is number => v !== null && Number.isFinite(v);
  const good = ok(solIn) && ok(solOut) && ok(Fs) && Fs > 0 && ok(Ss) && Ss > 0 && ok(solLiqOut);
  const Y_in = good ? solIn / Fs : null, Y_out = good ? solOut / Fs : null;
  const X_in = good ? solLiqIn / Ss : null, X_out = good ? solLiqOut / Ss : null;
  const feedSide = good ? Fs * (Y_in! - Y_out!) : null, solventSide = good ? Ss * (X_out! - X_in!) : null;

  const p = r.profiles?.find((q) => q.unit === CONTACT_UNIT);
  const xs = p?.columns["x_" + sp.solute], ys = p?.columns["y_" + sp.solute], Ts = p?.columns["T_K"];
  const rows: StageRow[] = [];
  if (good && xs && ys && xs.length > 0 && xs.length === ys.length) {
    const N = xs.length;
    for (let j = 0; j < N; ++j) {
      const X = ratioOf(xs[j]!), Y = ratioOf(ys[j]!);
      const arriving = j < N - 1 ? ratioOf(ys[j + 1]!) : Y_in;
      rows.push({
        stage: (p.columns["stage"]?.[j]) ?? j + 1, T: fin(Ts?.[j]), x: xs[j]!, y: ys[j]!, X, Y,
        K: xs[j]! > 0 ? ys[j]! / xs[j]! : null,
        Yarriving: arriving,
        YonLine: Y_out! + (Ss / Fs) * (X - X_in!),
      });
    }
  }
  return {
    gasFeed: fin(stream(st.gasFeed)?.F) === null ? null : stream(st.gasFeed)!.F * PER_HOUR,
    solventFlow: fin(stream(st.solvent)?.F) === null ? null : stream(st.solvent)!.F * PER_HOUR,
    cleanGasFlow: fin(stream(st.cleanGas)?.F) === null ? null : stream(st.cleanGas)!.F * PER_HOUR,
    richLiquidFlow: fin(stream(st.richLiquid)?.F) === null ? null : stream(st.richLiquid)!.F * PER_HOUR,
    recoveryEngine: fin(k?.["recovery_" + sp.solute]), K_feed: fin(k?.["K_" + sp.solute]),
    T_top: fin(k?.["T_top"]), T_bottom: fin(k?.["T_bottom"]), T_solvent: fin(stream(st.solvent)?.T),
    Fs: good ? Fs : null, FsOut: ok(FsOut) ? FsOut : null, Ss: good ? Ss : null, SsOut: ok(SsOut) ? SsOut : null,
    Y_in, Y_out, X_in, X_out, feedSide, solventSide,
    recoveryPage: good ? 1 - Y_out! / Y_in! : null,
    rows,
  };
}

export interface MinimumSolvent {
  /** page: X*_out, (S_s/F_s)_min, S_s,min (kmol/h), and the engine's solvent over that minimum */
  Xstar: number; ratioMin: number; SsMin: number; multiple: number;
}

/** PAGE: the minimum solvent of the example on a straight equilibrium line at the engine's K at the feed temperature. */
export function minimumSolvent(f: ContactFacts): MinimumSolvent | null {
  if (f.K_feed === null || f.Y_in === null || f.Y_out === null || f.X_in === null || f.Fs === null || f.Ss === null) return null;
  const Xstar = equilibriumX(f.K_feed, f.Y_in);
  if (!(Xstar > f.X_in)) return null;
  const ratioMin = (f.Y_in - f.Y_out) / (Xstar - f.X_in);
  return { Xstar, ratioMin, SsMin: ratioMin * f.Fs, multiple: f.Ss / (ratioMin * f.Fs) };
}

export interface DrivingForces {
  /** page: at the end where the solvent enters and at the end where it leaves, on the engine's equilibrium
   *  of the last stage (the liquid leaving at its own temperature), and at the end where it leaves if the
   *  column were isothermal at K at the feed temperature */
  deltaIn: number; deltaOut: number; deltaOutIsothermal: number | null;
}

export function drivingForces(f: ContactFacts): DrivingForces | null {
  const last = f.rows[f.rows.length - 1];
  if (!last || f.Y_in === null || f.Y_out === null || f.X_out === null) return null;
  return {
    deltaIn: f.Y_out,                    // Y*(X_in) = 0: the entering solvent is free of solute
    deltaOut: f.Y_in - last.Y,           // the gas in equilibrium with the liquid leaving, at that liquid's temperature
    deltaOutIsothermal: f.K_feed !== null ? f.Y_in - equilibriumY(f.K_feed, f.X_out) : null,
  };
}

// ---- the four problems (phaseContactLesson.CONTACT_PROBLEM), solved -----------

const B = CONTACT_PROBLEM;

/** Problem 1: ratios, flows and the liquid leaving; kmol/h. */
export function solveScrubber(): {
  Fs: number; Yin: number; Yout: number; soluteIn: number; absorbed: number; Xout: number; xout: number;
  gasOut: number; liquidOut: number; yOut: number; wrongY: number; wrongX: number;
} {
  const Fs = B.gas * (1 - B.yIn), Yin = ratioOf(B.yIn), soluteIn = B.gas * B.yIn;
  const absorbed = B.recovery * soluteIn, Yout = (1 - B.recovery) * Yin, Xout = absorbed / B.water;
  const gasOut = Fs + soluteIn - absorbed;
  return {
    Fs, Yin, Yout, soluteIn, absorbed, Xout, xout: fractionOf(Xout), gasOut, liquidOut: B.water + absorbed,
    yOut: (soluteIn - absorbed) / gasOut,
    wrongY: (1 - B.recovery) * B.yIn,  // the mole fraction taken as if the gas flow did not change
    wrongX: absorbed / B.water,        // the ratio read as a mole fraction
  };
}

/** Problem 2: minimum water on the straight line y = K x; kmol/h. */
export function solveMinimum(): {
  Xstar: number; ratioMin: number; SsMin: number; Ss: number; Xout: number; wrongSsMin: number;
} {
  const p = solveScrubber();
  const Xstar = equilibriumX(B.K, p.Yin);
  const ratioMin = (p.Yin - p.Yout) / Xstar;
  const SsMin = ratioMin * p.Fs, Ss = B.multiple * SsMin;
  // the same arithmetic on mole fractions and total flows
  const wrongSsMin = (B.yIn - p.wrongY) / (B.yIn / B.K) * B.gas;
  return { Xstar, ratioMin, SsMin, Ss, Xout: p.absorbed / Ss, wrongSsMin };
}

/** Problem 3: stripping of a liquid with air; kmol/h.  The feed phase is the liquid. */
export function solveStripping(): {
  Ls: number; Yin: number; Yout: number; removed: number; GstarRatio: number; Gmin: number; G: number;
  GoutRatio: number; yOut: number; yEq: number; wrongGmin: number;
} {
  const Ls = B.liquid * (1 - B.xIn), Yin = ratioOf(B.xIn), Yout = ratioOf(B.xOut);
  const removed = Ls * (Yin - Yout);
  const yEq = B.Kstrip * B.xIn;                 // the gas leaving cannot be richer than this
  const GstarRatio = ratioOf(yEq);              // its ratio: the X*_out of this problem
  const Gmin = removed / GstarRatio, G = B.airMultiple * Gmin, GoutRatio = removed / G;
  return {
    Ls, Yin, Yout, removed, GstarRatio, Gmin, G, GoutRatio, yOut: fractionOf(GoutRatio), yEq,
    wrongGmin: removed / (B.Kstrip * Yin),     // y = K x applied to the ratios
  };
}

/** Problem 4: extraction on a mass basis, kg/h. */
export function solveExtraction(): {
  carrier: number; solute: number; Yin: number; removed: number; Yout: number; Xstar: number; SsMin: number;
  Ss: number; Xout: number; extract: number; wExtract: number; raffinate: number; wRaffinate: number; wrongSsMin: number;
} {
  const solute = B.feed * B.wIn, carrier = B.feed - solute, Yin = solute / carrier;
  const removed = B.removal * solute, Yout = (1 - B.removal) * Yin;
  const Xstar = B.m * Yin, SsMin = removed / Xstar, Ss = B.solventMultiple * SsMin, Xout = removed / Ss;
  const extract = Ss + removed, raffinate = carrier + (solute - removed);
  return {
    carrier, solute, Yin, removed, Yout, Xstar, SsMin, Ss, Xout, extract, wExtract: removed / extract,
    raffinate, wRaffinate: (solute - removed) / raffinate,
    wrongSsMin: removed / (Yin / B.m),         // the distribution coefficient read the other way round
  };
}
