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
  reactorBalancesFacts -- what the chapter "Mole and energy balances of a
  chemical reactor" (tool id `reactor-balances`, Reactors family; BACKLOG
  C674) reads from its engine runs, and the arithmetic the page does itself,
  as pure functions so a test holds them without a browser.

  TWO POPULATIONS, kept apart and marked apart on the page.

  (1) ENGINE.  Three bundled cases run as shipped, all on one reaction
      (acetic acid + ethanol -> ethyl acetate + water, pseudo-first order in
      ethanol, constant/reactions of each case):
        steady/reactors/cstr01_first_order   isothermal stirred tank
        steady/reactors/pfr01_first_order    isothermal tube, same volume
        steady/reactors/pfr04_adiabatic      the same tube, adiabatic
      The conversion, the extent (tank), the rate (tank), the rate constant,
      the space time, the Damkohler number, the duty, the heat of reaction
      (tube) and the temperature rise (adiabatic tube) are kpis; the molar
      flow of each species in and out is a stream row (total flow times mole
      fraction).

  (2) PAGE.  The species balance F_j0 - F_j + nu_j xi and its residual, the
      conversion recomputed from the streams, the closed forms Da/(1 + Da)
      and 1 - exp(-Da), the batch time ln(1/(1-X))/k, the product xi dH_r,
      the rise per unit conversion and the heat capacity it implies; and the
      four problems, on the numbers of reactorBalancesLesson.REACTOR_PROBLEM.
      The stoichiometric coefficients are typed here (STOICHIOMETRY) and held
      to the case's constant/reactions by tests/reactorBalances.test.ts.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { REACTOR_PROBLEM } from "./reactorBalancesLesson.js";

/** The bundled witnesses. */
export const CSTR_WITNESS = "steady/reactors/cstr01_first_order";
export const PFR_WITNESS = "steady/reactors/pfr01_first_order";
export const ADIABATIC_WITNESS = "steady/reactors/pfr04_adiabatic";
/** The unit's name in each witness's flowsheetDict, and its two streams. */
export const REACTOR_UNIT = "reactor";
export const REACTOR_STREAMS = { feed: "feed", out: "reactorOut" } as const;
/** The limiting reactant the cases declare. */
export const LIMITING = "ethanol";

/** The reaction of the three cases, as their constant/reactions declares it. */
export const STOICHIOMETRY: Readonly<Record<string, number>> = {
  aceticAcid: -1, ethanol: -1, ethylAcetate: 1, water: 1,
};
export const SPECIES_LABEL: Readonly<Record<string, string>> = {
  aceticAcid: "acetic acid", ethanol: "ethanol (A)", ethylAcetate: "ethyl acetate", water: "water",
};

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export interface SpeciesRow {
  species: string; nu: number;
  /** engine stream rows, mol/s: total flow (kmol/s) x mole fraction x 1000 */
  Fin: number; Fout: number;
  /** PAGE: nu_j xi and the residual F_j0 - F_j + nu_j xi, mol/s */
  generation: number | null; residual: number | null;
}

export interface ReactorFacts {
  /** engine kpis (null where the unit does not publish the key) */
  X_kpi: number | null; xi_kpi: number | null; rate_kpi: number | null;
  V: number | null; tau: number | null; k: number | null; Da: number | null;
  Q_kW: number | null; dHrxn_kJmol: number | null; dT_rise: number | null;
  T_in: number | null; T_out: number | null;
  /** engine stream rows */
  FA0: number | null; FA: number | null; yA0: number | null;
  /** PAGE arithmetic */
  X_streams: number | null;      // (F_A0 - F_A) / F_A0
  xi: number | null;             // the extent the balance uses: the kpi if published, else F_A0 - F_A
  xiFrom: "engine" | "page" | null;
  rows: SpeciesRow[];
  worstResidual: number | null;  // max |residual| over the species, mol/s
  rateTimesV: number | null;     // (-r_A) V, mol/s (tank only)
  Q_fromExtent: number | null;   // xi dH_r, kW (needs a heat of reaction)
}

/** One reactor out of its run.  `dH` is a heat of reaction in kJ/mol taken from
 *  ANOTHER run when this unit does not publish one (the tank; see the page). */
export function reactorFacts(r: RunResult | null | undefined, dH?: number | null): ReactorFacts {
  const kp = r?.kpis?.[REACTOR_UNIT];
  const s = (n: string) => r?.streams.find((x) => x.name === n);
  const feed = s(REACTOR_STREAMS.feed), out = s(REACTOR_STREAMS.out);
  const flow = (st: typeof feed, c: string): number | null => {
    const F = fin(st?.F); if (F === null || !st) return null;
    return F * 1000 * (st.composition?.[c] ?? 0);
  };
  const FA0 = flow(feed, LIMITING), FA = flow(out, LIMITING);
  const X_streams = FA0 !== null && FA !== null && FA0 > 0 ? (FA0 - FA) / FA0 : null;
  const xi_kpi = fin(kp?.["xi_mol_per_s"]);
  const xi = xi_kpi ?? (FA0 !== null && FA !== null ? FA0 - FA : null);
  const rows: SpeciesRow[] = [];
  if (feed && out) for (const [species, nu] of Object.entries(STOICHIOMETRY)) {
    const Fin = flow(feed, species)!, Fout = flow(out, species)!;
    const generation = xi !== null ? nu * xi : null;
    rows.push({ species, nu, Fin, Fout, generation, residual: generation !== null ? Fin - Fout + generation : null });
  }
  const res = rows.map((x) => x.residual).filter((x): x is number => x !== null);
  const V = fin(kp?.["V_R"]), rate_kpi = fin(kp?.[`minus_r_${LIMITING}`]);
  const dHrxn = fin(kp?.["dHrxn_kJ_per_mol"]);
  const dHuse = dHrxn ?? fin(dH);
  return {
    X_kpi: fin(kp?.["X_limiting"]), xi_kpi, rate_kpi, V,
    tau: fin(kp?.["tau_s"]), k: fin(kp?.["k"]) ?? fin(kp?.["k_esterification_etac"]), Da: fin(kp?.["Da_kTau"]),
    Q_kW: fin(kp?.["Q_kW"]), dHrxn_kJmol: dHrxn, dT_rise: fin(kp?.["dT_rise"]),
    T_in: fin(feed?.T), T_out: fin(out?.T),
    FA0, FA, yA0: feed ? feed.composition?.[LIMITING] ?? null : null,
    X_streams, xi, xiFrom: xi_kpi !== null ? "engine" : xi !== null ? "page" : null,
    rows, worstResidual: res.length === rows.length && res.length > 0 ? Math.max(...res.map(Math.abs)) : null,
    rateTimesV: rate_kpi !== null && V !== null ? rate_kpi * V : null,
    Q_fromExtent: xi !== null && dHuse !== null ? xi * dHuse : null,
  };
}

// ---- the closed forms of one irreversible first-order reaction (PAGE) ---------

/** Stirred tank at constant density: X = Da / (1 + Da). */
export const cstrConversion = (Da: number): number => Da / (1 + Da);
/** Plug flow at constant density: X = 1 - exp(-Da). */
export const pfrConversion = (Da: number): number => 1 - Math.exp(-Da);
/** Batch at constant volume: t = ln(1 / (1 - X)) / k. */
export const batchTime = (k: number, X: number): number => Math.log(1 / (1 - X)) / k;

export interface AdiabaticFacts {
  dT: number | null; X: number | null;
  /** PAGE: rise per unit conversion, K; the molar heat capacity it implies with `dH`, J/(mol K) */
  perUnitConversion: number | null; cpImplied: number | null;
}

/** PAGE: the adiabatic tube.  dT is the engine's kpi, X is read from its streams;
 *  dT / X is the adiabatic temperature rise the run implies, and with the heat of
 *  reaction of the isothermal tube (kJ/mol) and the feed's mole fraction of A it
 *  implies a mean molar heat capacity (-dH_r) y_A0 X / dT. */
export function adiabaticFacts(f: ReactorFacts, dH_kJmol: number | null): AdiabaticFacts {
  const dT = f.dT_rise, X = f.X_streams;
  const per = dT !== null && X !== null && X > 0 ? dT / X : null;
  const cp = per !== null && per > 0 && dH_kJmol !== null && f.yA0 !== null ? -dH_kJmol * 1000 * f.yA0 / per : null;
  return { dT, X, perUnitConversion: per, cpImplied: cp };
}

// ---- the four problems (reactorBalancesLesson.REACTOR_PROBLEM), solved --------

const B = REACTOR_PROBLEM;

/** Problem 1: batch times, s. */
export function solveBatch(): { t: number; tHigh: number; wrong: number } {
  return { t: batchTime(B.k, B.X), tHigh: batchTime(B.k, B.Xhigh), wrong: B.X / B.k };
}

/** Problem 2: feed of A (mol/s), tank volume (m3), two tanks in series (space time s, each and total m3). */
export function solveTank(): { FA0: number; rateOut: number; V: number; wrong: number; tau2: number; V2each: number; V2: number } {
  const v0 = B.v0 / 1000;                       // m3/s
  const FA0 = v0 * B.CA0 * 1000;                // mol/s
  const rateOut = B.k * B.CA0 * 1000 * (1 - B.X); // mol/(m3 s)
  const V = FA0 * B.X / rateOut;
  const tau2 = (1 / Math.sqrt(1 - B.X) - 1) / B.k;
  return { FA0, rateOut, V, wrong: FA0 * B.X / (B.k * B.CA0 * 1000), tau2, V2each: v0 * tau2, V2: 2 * v0 * tau2 };
}

/** Problem 3: tube volume (m3), ratio to the tank, volume of one tube (m3), number of tubes. */
export function solveTube(): { tau: number; V: number; ratio: number; oneTube: number; tubes: number } {
  const tau = batchTime(B.k, B.X);
  const V = (B.v0 / 1000) * tau;
  const oneTube = Math.PI / 4 * (B.tubeD / 1000) ** 2 * B.tubeL;
  return { tau, V, ratio: solveTank().V / V, oneTube, tubes: Math.ceil(V / oneTube) };
}

/** Problem 4: adiabatic rise (K), rise at X, outlet temperature (degC), isothermal duty (kW, negative = removed). */
export function solveHeat(): { dTad: number; dT: number; Tout: number; Q: number } {
  const dTad = -B.dH * 1000 * B.CA0 / (B.rho * B.cp);  // (kJ/kmol)(kmol/m3) / (kJ/(m3 K))
  const Q = solveTank().FA0 * B.X * B.dH;              // mol/s x kJ/mol = kW
  return { dTad, dT: dTad * B.X, Tout: B.T0 + dTad * B.X, Q };
}

/** Problem 5: the second reactant's need, excess and conversion, and the outlet flows (mol/s). */
export function solveExcess(): { need: number; excessPct: number; XB: number; CO: number; H2: number; MeOH: number } {
  const need = B.exCO * 2;
  const xi = B.exCO * B.exX;
  return { need, excessPct: 100 * (B.exH2 - need) / need, XB: 2 * xi / B.exH2,
    CO: B.exCO - xi, H2: B.exH2 - 2 * xi, MeOH: xi };
}

/** Problem 6: conversion, yield on the feed, selectivity on the reacted A, D per U (nu = 1 for all). */
export function solveYield(): { X: number; Y: number; S: number; ratio: number; closure: number } {
  const X = (B.ylFA0 - B.ylFA) / B.ylFA0, Y = B.ylFD / B.ylFA0;
  return { X, Y, S: B.ylFD / (B.ylFA0 - B.ylFA), ratio: B.ylFD / B.ylFU, closure: B.ylFA0 - B.ylFA - B.ylFD - B.ylFU };
}
