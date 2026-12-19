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
  ionicSolutionsFacts -- what the chapter "Ionic solutions" reads from one
  engine run, and the arithmetic of its problems.

  THE WITNESS
    nacl    props/electrolyte/composition02_nacl_dilute (choupoProps): a dilute
            NaCl solution, composition { NaCl 0.05 mol/kg; } with the pH
            SOLVED, five species published through `diagSpecies` (their
            molalities and activity coefficients), the ionic strength, the
            water activity, the solved pH and the engine's own residual of the
            charge balance; and the run's log, three sentences of which the
            chapter quotes.

  NO PROPERTY AND NO EQUILIBRIUM IS EVALUATED HERE.  The charge numbers, the
  content of each master total in each species and the standard molality are
  the page's declarations (held to the species records and to the case's
  dictionary by a test).  The totals, the two charge sums, the ionic strength,
  the activities, the mean coefficient and the pH formed from the activity are
  the page's declared arithmetic on the engine's numbers.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { IONIC_PROBLEM_DATA } from "./ionicSolutionsLesson.js";

export const IONIC_CASE = "props/electrolyte/composition02_nacl_dilute";
export const IONIC_OP = "naclDilute";

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The species the case publishes (system/propsDict `diagSpecies`) and the charge number of each (constant/species/<id>.dat; the neutral pair has none). */
export const SPECIES = [
  { id: "Na", label: "Na+", z: 1 },
  { id: "Cl", label: "Cl-", z: -1 },
  { id: "H", label: "H+", z: 1 },
  { id: "OH", label: "OH-", z: -1 },
  { id: "HClaq", label: "HCl(aq)", z: 0 },
] as const;
export type SpeciesId = (typeof SPECIES)[number]["id"];

/** The declared analysis of the case (system/propsDict `composition { NaCl 0.05 mol/kg; }`), mol/kg of each master total. */
export const ANALYSIS_NACL = 0.05;
/** What each master total is made of: the number of its units that each species holds (the page's declaration). */
export const MASTERS: readonly { id: string; label: string; content: Readonly<Partial<Record<SpeciesId, number>>> }[] = [
  { id: "Na", label: "sodium", content: { Na: 1 } },
  { id: "Cl", label: "chloride", content: { Cl: 1, HClaq: 1 } },
];
/** Standard molality, mol/kg. */
export const STANDARD_MOLALITY = 1;

/** ENGINE: one speciation of the run. */
export interface Solution {
  T: number; I: number; aw: number; pH: number; chargeResidual: number;
  m: Record<SpeciesId, number>; gamma: Record<SpeciesId, number>;
}

export function solution(r: RunResult | null | undefined): Solution | null {
  const d = r?.operationResults?.find((o) => o.name === IONIC_OP)?.diagnostics;
  if (!d) return null;
  const head = [fin(d["T_K"]), fin(d["I"]), fin(d["aw"]), fin(d["pH"]), fin(d["chargeResidual"])];
  if (head.some((x) => x === null)) return null;
  const m = {} as Record<SpeciesId, number>, gamma = {} as Record<SpeciesId, number>;
  for (const s of SPECIES) {
    const a = fin(d[`m_${s.id}`]), b = fin(d[`gamma_${s.id}`]);
    if (a === null || b === null) return null;
    m[s.id] = a; gamma[s.id] = b;
  }
  return { T: head[0]!, I: head[1]!, aw: head[2]!, pH: head[3]!, chargeResidual: head[4]!, m, gamma };
}

/** ENGINE: the three sentences of the log the chapter quotes, verbatim; null where the log does not carry one. */
export interface LogSentences { system: string | null; species: string | null; charge: string | null; masters: number | null; speciesCount: number | null }

export function logSentences(r: RunResult | null | undefined): LogSentences {
  const lines = (r?.log ?? "").split("\n").map((l) => l.trim());
  const pick = (rx: RegExp): string | null => lines.find((l) => rx.test(l)) ?? null;
  const system = pick(/^speciation: \d+ master total\(s\)/);
  const species = pick(/^speciation: \d+ species, I = /);
  const charge = pick(/^charge balance on the answer:/);
  const masters = system ? Number(/^speciation: (\d+) master/.exec(system)![1]) : null;
  const speciesCount = species ? Number(/^speciation: (\d+) species/.exec(species)![1]) : null;
  return { system, species, charge, masters, speciesCount };
}

/** PAGE: the total of a master species, the sum of its content over the species, mol/kg. */
export function masterTotal(s: Solution, masterId: string): number {
  const k = MASTERS.find((x) => x.id === masterId)!;
  return SPECIES.reduce((a, sp) => a + (k.content[sp.id] ?? 0) * s.m[sp.id], 0);
}

/** PAGE: the positive charge, the negative charge and their difference, eq/kg. */
export function charges(s: Solution): { positive: number; negative: number; difference: number } {
  let p = 0, n = 0;
  for (const sp of SPECIES) { const c = sp.z * s.m[sp.id]; if (c > 0) p += c; else n -= c; }
  return { positive: p, negative: n, difference: p - n };
}

/** PAGE: I = 1/2 sum z^2 m, mol/kg. */
export function ionicStrength(s: Solution): number {
  return 0.5 * SPECIES.reduce((a, sp) => a + sp.z * sp.z * s.m[sp.id], 0);
}

/** PAGE: a_i = gamma_i m_i / m0. */
export function activity(s: Solution, id: SpeciesId): number { return (s.gamma[id] * s.m[id]) / STANDARD_MOLALITY; }

/** PAGE: the mean ionic activity coefficient of a salt of one cation and one anion, the geometric mean of the two. */
export function meanGamma(gPlus: number, gMinus: number): number { return Math.sqrt(gPlus * gMinus); }

/** PAGE: -log10 of the hydrogen ion activity. */
export function pHFromActivity(s: Solution): number { return -Math.log10(activity(s, "H")); }

/** PAGE: the molality of the hydroxide ion less that of the hydrogen ion, mol/kg (the molality of the neutral pair, by the two balances). */
export function hydroxideExcess(s: Solution): number { return s.m.OH - s.m.H; }

// ---- the problems ----------------------------------------------------------------------

export const IONIC_PROBLEM = IONIC_PROBLEM_DATA;

export function solveStrength(): { ions: { name: string; z: number; m: number }[]; I: number; Ireplaced: number } {
  const ions: { name: string; z: number; m: number }[] = [];
  for (const s of IONIC_PROBLEM.strength.salts) {
    ions.push({ name: `${s.name} cation`, z: s.zc, m: s.m * s.nc });
    ions.push({ name: `${s.name} anion`, z: s.za, m: s.m * s.na });
  }
  const I = 0.5 * ions.reduce((a, i) => a + i.z * i.z * i.m, 0);
  // the calcium chloride replaced by the same molality of sodium chloride
  const Ire = 0.5 * (2 * IONIC_PROBLEM.strength.salts[0]!.m + 2 * IONIC_PROBLEM.strength.salts[1]!.m);
  return { ions, I, Ireplaced: Ire };
}
export function solveNeutral(): { positive: number; negativeKnown: number; missing: number } {
  const n = IONIC_PROBLEM.neutral;
  const positive = n.cations.reduce((a, c) => a + c.z * c.m, 0);
  const negativeKnown = n.anions.reduce((a, c) => a + c.z * c.m, 0);
  return { positive, negativeKnown, missing: (positive - negativeKnown) / n.missing.z };
}
export function solveAcid(): { molality: number; pHActivity: number; pHConcentration: number; mean: number } {
  const a = IONIC_PROBLEM.acid;
  return {
    molality: (a.grams / a.M) / (a.water_g / 1000),
    pHActivity: -Math.log10(a.gamma_H * a.m_H),
    pHConcentration: -Math.log10(a.m_H),
    mean: meanGamma(a.gamma_Na, a.gamma_Cl),
  };
}
