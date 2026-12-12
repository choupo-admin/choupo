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
  membraneSeparationFacts -- what the chapter "The membrane as a separator"
  (tool id `membrane-separation`, Membranes family; BACKLOG C674) reads from
  its engine run, and the balances the page computes itself, as pure
  functions so a test holds them without a browser.

  TWO POPULATIONS, kept apart and marked apart on the page.

  (1) ENGINE.  The worked example is a run of the bundled case
      steady/membranes/membrane01_RO_NaCl_seawater as shipped.  The molar
      flows and compositions of the three streams, the kpis (recovery,
      observed rejection, the mean flux, the mean polarisation index, the
      feed density) and the profile along the channel (flux, bulk
      concentration, polarisation index, bulk pressure) are the run's.  The
      page's arithmetic on them is limited to: mass flows of water and salt
      from the molar flows, the mole fractions and the molar masses below;
      the sums of the balances; the molar stage cut and the water recovery;
      the intrinsic rejection from the observed one and the mean index; the
      wall concentration c_b (1 + Gamma); the van 't Hoff osmotic pressure
      of the wall and of the bulk; the net driving force; and the
      permeability A the flux and the net force imply.
  (2) PAGE.  The four problems are balances this file computes on the
      numbers of each statement (SEPARATION_PROBLEM).  The engine has no
      gas-separation unit, and Problem 3 is the page's.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { SEPARATION_PROBLEM } from "./membraneSeparationLesson.js";

/** The bundled witness of the worked example. */
export const SEPARATION_WITNESS = "steady/membranes/membrane01_RO_NaCl_seawater";
/** The unit's name in the witness's flowsheetDict (its kpi and profile key). */
export const SEPARATION_UNIT = "ROunit";
/** The three streams of the witness, by the names its flowsheetDict gives them. */
export const SEPARATION_STREAMS = { feed: "feed", permeate: "permeate", retentate: "retentate" } as const;
/** The solute of the witness. */
export const SOLUTE = "NaCl";

/** Molar masses, kg/kmol: the values of the witness's own component records.  PAGE constants. */
export const MOLAR_MASS: Readonly<Record<string, number>> = { water: 18.015, NaCl: 58.44 };

/** Constants of the page's own arithmetic, each shown where it is used. */
export const DECLARED = {
  /** universal gas constant, J/(mol K) */
  R: 8.314462618,
  /** ions per formula unit of the solute, van 't Hoff */
  nu: 2,
  /** the water permeability of the membrane record SW30HR, m/(s bar): an INPUT of the case, not a result */
  A_record: 1.0e-6,
  /** Faraday constant, C/mol */
  Faraday: 96485,
} as const;

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export interface StreamMass {
  name: string;
  /** engine: overall mass flow, kg/s */
  total: number | null;
  /** engine: molar flow, kmol/s */
  molar: number | null;
  /** page arithmetic on the engine's molar flow and mole fractions, kg/s */
  water: number | null; salt: number | null;
  /** page: salt mass fraction of the stream (salt over water plus salt) */
  wSalt: number | null;
  /** engine: pressure, Pa */
  P: number | null;
}

/** One stream as masses of water and salt, from its molar flow and mole fractions. */
export function streamMass(r: RunResult | null | undefined, name: string): StreamMass {
  const s = r?.streams.find((x) => x.name === name);
  if (!s) return { name, total: null, molar: null, water: null, salt: null, wSalt: null, P: null };
  const x = s.composition ?? {};
  const water = fin(s.F * (x["water"] ?? 0) * MOLAR_MASS["water"]!);
  const salt = fin(s.F * (x[SOLUTE] ?? 0) * MOLAR_MASS[SOLUTE]!);
  const sum = water !== null && salt !== null ? water + salt : null;
  return { name, total: fin(s.F_mass), molar: fin(s.F), water, salt,
    wSalt: salt !== null && sum !== null && sum > 0 ? salt / sum : null, P: fin(s.P) };
}

export interface ProfileNode {
  /** engine: position along the channel, m; flux, m/s; bulk concentration, kmol/m3; index; bulk pressure, Pa */
  z: number; J: number; c_b: number; Gamma: number; P_b: number;
  /** page: wall concentration c_b (1 + Gamma), kmol/m3 */
  c_m: number;
  /** page: van 't Hoff osmotic pressure of the wall and of the bulk, Pa */
  pi_m: number; pi_b: number;
  /** page: net driving force on the wall value and on the bulk value, Pa */
  net_m: number; net_b: number;
  /** page: the water permeability the flux and the net force imply, in 1e-6 m/(s bar) (1e5 Pa per bar), on the wall and on the bulk */
  A_m: number; A_b: number;
}

export interface SeparationFacts {
  /** engine kpis */
  recovery: number | null; R_obs: number | null; J_avg: number | null; Gamma_avg: number | null;
  rho_feed: number | null;
  /** engine streams, the masses by page arithmetic */
  feed: StreamMass; permeate: StreamMass; retentate: StreamMass;
  /** PAGE arithmetic on the above */
  closure: { total: number | null; water: number | null; salt: number | null };
  molarCut: number | null;      // permeate molar flow over feed molar flow
  waterRecovery: number | null; // water in the permeate over water in the feed, by mass
  R_obs_page: number | null;    // 1 - w_P / w_F on mass fractions
  R_int: number | null;         // 1 - (1 - R_obs) / (1 + Gamma_avg)
  area: number | null;          // permeate mass flow / (J_avg rho_feed), m2: the area the engine's flux implies
  fluxLMH: number | null;       // J_avg in L/(m2 h)
  nodes: ProfileNode[];
}

/** Three points along the channel: the feed end, the middle, the retentate end. */
function profileNodes(r: RunResult | null | undefined, dpPerm: number | null): ProfileNode[] {
  const p = r?.profiles?.find((u) => u.unit === SEPARATION_UNIT);
  const col = p?.columns;
  if (!col || dpPerm === null) return [];
  const z = col["z"], J = col["J_w"], cb = col["c_b_NaCl"], G = col["Gamma_NaCl"], Pb = col["P_b"];
  if (!z || !J || !cb || !G || !Pb || z.length < 3) return [];
  const n = z.length;
  const T = r?.streams.find((s) => s.name === SEPARATION_STREAMS.feed)?.T;
  if (typeof T !== "number") return [];
  return [0, Math.floor((n - 1) / 2), n - 1].map((i) => {
    const c_m = cb[i]! * (1 + G[i]!);
    const pi_m = DECLARED.nu * c_m * 1000 * DECLARED.R * T;
    const pi_b = DECLARED.nu * cb[i]! * 1000 * DECLARED.R * T;
    const dp = Pb[i]! - dpPerm;
    return { z: z[i]!, J: J[i]!, c_b: cb[i]!, Gamma: G[i]!, P_b: Pb[i]!, c_m, pi_m, pi_b,
      net_m: dp - pi_m, net_b: dp - pi_b,
      A_m: J[i]! / (dp - pi_m) * 1e11, A_b: J[i]! / (dp - pi_b) * 1e11 };
  });
}

/** The worked example out of its run (all null for a run that has not arrived). */
export function separationFacts(r: RunResult | null | undefined): SeparationFacts {
  const k = r?.kpis?.[SEPARATION_UNIT];
  const feed = streamMass(r, SEPARATION_STREAMS.feed);
  const permeate = streamMass(r, SEPARATION_STREAMS.permeate);
  const retentate = streamMass(r, SEPARATION_STREAMS.retentate);
  const Gamma_avg = fin(k?.["Gamma_NaCl_avg"]), R_obs = fin(k?.["R_obs_NaCl"]);
  const rho_feed = fin(k?.["rho_feed"]), J_avg = fin(k?.["J_w_avg"]);
  const diff = (a: number | null, b: number | null, c: number | null): number | null =>
    a !== null && b !== null && c !== null ? a - b - c : null;
  return {
    recovery: fin(k?.["water_recovery"]), R_obs, J_avg, Gamma_avg, rho_feed,
    feed, permeate, retentate,
    closure: {
      total: diff(feed.total, permeate.total, retentate.total),
      water: diff(feed.water, permeate.water, retentate.water),
      salt: diff(feed.salt, permeate.salt, retentate.salt),
    },
    molarCut: feed.molar !== null && permeate.molar !== null && feed.molar > 0 ? permeate.molar / feed.molar : null,
    waterRecovery: feed.water !== null && permeate.water !== null && feed.water > 0 ? permeate.water / feed.water : null,
    R_obs_page: feed.wSalt !== null && permeate.wSalt !== null && feed.wSalt > 0 ? 1 - permeate.wSalt / feed.wSalt : null,
    R_int: R_obs !== null && Gamma_avg !== null ? 1 - (1 - R_obs) / (1 + Gamma_avg) : null,
    area: permeate.total !== null && J_avg !== null && rho_feed !== null && J_avg > 0
      ? permeate.total / (J_avg * rho_feed) : null,
    fluxLMH: J_avg !== null ? J_avg * 3.6e6 : null,
    nodes: profileNodes(r, permeate.P),
  };
}

// ---- the four problems (membraneSeparationLesson.SEPARATION_PROBLEM), solved ----

const B = SEPARATION_PROBLEM;

/** Problem 1: flows in m3/h, concentrations in mg/L, salt flows in kg/h. */
export function solveBrackish(): {
  Qp: number; Qr: number; cP: number; cR: number; sFeed: number; sPerm: number; sRet: number; closure: number; cRwrong: number;
} {
  const Qp = B.recovery * B.feedFlow, Qr = B.feedFlow - Qp;
  const cP = (1 - B.rejection) * B.cF;
  const cR = (B.cF - B.recovery * cP) / (1 - B.recovery);
  const kg = (Q: number, c: number): number => Q * c / 1000; // m3/h x mg/L = g/h; /1000 -> kg/h
  const sFeed = kg(B.feedFlow, B.cF), sPerm = kg(Qp, cP), sRet = kg(Qr, cR);
  return { Qp, Qr, cP, cR, sFeed, sPerm, sRet, closure: sFeed - sPerm - sRet, cRwrong: B.cF / (1 - B.recovery) };
}

/** Problem 2: the flux and wall concentration solved together, and the flux a bulk-based osmotic pressure gives. */
export function solvePolarised(): {
  J: number; cm: number; pim: number; pib: number; Jbulk: number; ratio: number; iterations: number;
} {
  const RT = DECLARED.R * B.T;                       // J/mol
  const pi = (c: number): number => B.nu * c * 1000 * RT / 1e5; // bar, c in kmol/m3
  const A = B.A;                                     // m/(s bar)
  const g = (J: number): number => A * (B.dp - pi(B.cBulk * Math.exp(J / B.k))) - J;
  let lo = 0, hi = A * B.dp, it = 0;
  for (; it < 200 && hi - lo > 1e-16; it++) { const m = 0.5 * (lo + hi); if (g(m) > 0) lo = m; else hi = m; }
  const J = 0.5 * (lo + hi);
  const cm = B.cBulk * Math.exp(J / B.k);
  const Jbulk = A * (B.dp - pi(B.cBulk));
  return { J, cm, pim: pi(cm), pib: pi(B.cBulk), Jbulk, ratio: Jbulk / J, iterations: it };
}

/** Problem 3: balances of the gas module, and the pressure-ratio limit at the feed end. */
export function solveGas(): {
  theta: number; permeate: number; retentate: number; recovery: number; yMax: number; attainable: boolean;
  theta2: number; recovery2: number; permeate2: number;
} {
  const theta = (B.xF - B.xR) / (B.yP - B.xR);
  const yMax = Math.min(1, B.xF * B.pF / B.pP);
  const theta2 = (B.xF - B.xR) / (B.yP2 - B.xR);
  return { theta, permeate: theta * B.gasFeed, retentate: (1 - theta) * B.gasFeed,
    recovery: theta * B.yP / B.xF, yMax, attainable: B.yP <= yMax,
    theta2, recovery2: theta2 * B.yP2 / B.xF, permeate2: theta2 * B.gasFeed };
}

/** Problem 4: salt removed (mol/s), current (A), the least area per membrane (m2), the current density the area implies at a given area. */
export function solveStack(): { nSalt: number; I: number; Amin: number; massKgH: number } {
  const massKgH = B.edFlow * (B.edIn - B.edOut);       // m3/h x g/L = kg/h
  const nSalt = massKgH * 1000 / B.MNaCl / 3600;       // mol/s
  const I = nSalt * 1 * DECLARED.Faraday / (B.xi * B.pairs); // z = 1
  return { nSalt, I, Amin: I / B.iLim, massKgH };
}
