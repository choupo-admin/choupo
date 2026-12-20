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

import daviesRecorded from "./bjerrumDaviesRecorded.json";

/*---------------------------------------------------------------------------*\
  The arithmetic of the chapter "Carbonate speciation against pH: the Bjerrum
  diagram" (tool bjerrum; C535).

  Every input of every function is a number the engine published in
  `operationResults[].diagnostics` of a choupoProps run over the witness
  props/electrolyte/bjerrum01_carbonate_pH (molalities, activity coefficients,
  pH, ionic strength, water activity, charge residual).  What is computed here
  is bookkeeping on those numbers, marked as the chapter's own: an apparent
  dissociation exponent, a ratio of activities, an interpolated crossing.  No
  equilibrium constant is held in this file.
\*---------------------------------------------------------------------------*/

/** One speciation operation of the witness: one solution of the titration. */
export interface Beaker {
  name: string;
  pH: number;
  /** molality of CO2(aq), HCO3-, CO3-- [mol/kg] */
  m: readonly [number, number, number];
  /** activity coefficient of CO2(aq), HCO3-, CO3-- */
  g: readonly [number, number, number];
  /** ionic strength [mol/kg] */
  I: number;
  aw: number;
  chargeResidual: number;
  chargeImposed: number;
  /** molality of the ion pair NaHCO3(aq); null where the engine does not report it */
  pair: number | null;
}

export type Ops = readonly { name?: string; diagnostics?: Record<string, number> }[] | undefined;

const KEYS_M = ["m_CO2aq", "m_HCO3", "m_CO3"] as const;
const KEYS_G = ["gamma_CO2aq", "gamma_HCO3", "gamma_CO3"] as const;

const fin = (d: Record<string, number>, k: string): number | null => {
  const v = d[k];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
};

/** The beakers of a run, sorted by the pH that came OUT of each calculation.
 *  An operation that lacks any drawn quantity is skipped, never completed. */
export function readBeakers(ops: Ops): Beaker[] {
  const out: Beaker[] = [];
  for (const o of ops ?? []) {
    const d = o.diagnostics;
    if (!d) continue;
    const pH = fin(d, "pH");
    const m = KEYS_M.map((k) => fin(d, k));
    const g = KEYS_G.map((k) => fin(d, k));
    const I = fin(d, "I"), aw = fin(d, "aw");
    const cr = fin(d, "chargeResidual"), ci = fin(d, "chargeImposed");
    if (pH === null || I === null || aw === null || cr === null || ci === null) continue;
    if (m.some((v) => v === null) || g.some((v) => v === null)) continue;
    if (!(m.reduce((a, b) => a! + b!, 0)! > 0)) continue;
    out.push({
      name: o.name ?? "", pH,
      m: m as unknown as Beaker["m"], g: g as unknown as Beaker["g"],
      I, aw, chargeResidual: cr, chargeImposed: ci, pair: fin(d, "m_NaHCO3aq"),
    });
  }
  out.sort((a, b) => a.pH - b.pH);
  return out;
}

/** log10 of the activity ratio a_{k+1}/a_k of two neighbouring forms. */
export function logActivityRatio(b: Beaker, k: 0 | 1): number {
  return Math.log10((b.g[k + 1]! * b.m[k + 1]!) / (b.g[k]! * b.m[k]!));
}

/** Apparent dissociation exponent of step k (0: CO2(aq) to HCO3-, 1: HCO3- to
 *  CO3--): pK = pH - log10(a_B / a_A), the water-activity factor of the
 *  engine's first formation entry left out (|log10 a_w| is reported beside it). */
export function apparentPK(b: Beaker, k: 0 | 1): number {
  return b.pH - logActivityRatio(b, k);
}

/** The beakers in which both forms of step k stand within one decade of each other. */
export function withinDecade(bs: readonly Beaker[], k: 0 | 1): Beaker[] {
  return bs.filter((b) => {
    const r = b.m[k + 1]! / b.m[k]!;
    return r >= 0.1 && r <= 10;
  });
}

export interface Spread { n: number; lo: number; hi: number; mean: number }

export function pkSpread(bs: readonly Beaker[], k: 0 | 1): Spread | null {
  const sel = withinDecade(bs, k).map((b) => apparentPK(b, k));
  if (sel.length === 0) return null;
  return {
    n: sel.length, lo: Math.min(...sel), hi: Math.max(...sel),
    mean: sel.reduce((a, b) => a + b, 0) / sel.length,
  };
}

/** Fractions of the three drawn forms. */
export function fractions(b: Beaker): [number, number, number] {
  const s = b.m[0] + b.m[1] + b.m[2];
  return [b.m[0] / s, b.m[1] / s, b.m[2] / s];
}

/** Drawn species over drawn species plus the ion pair (1 where no pair is reported). */
export function closure(b: Beaker): number {
  const s = b.m[0] + b.m[1] + b.m[2];
  return s / (s + (b.pair ?? 0));
}

export interface Titrant { kind: "Na" | "Cl"; mmol: number }

/** The titrant of a beaker as the case NAMES it: `base_1p02` is 1.02 mmol/kg of
 *  sodium, `acid_0p6` is 0.6 mmol/kg of chloride (the names of the witness's
 *  operations; null for a name that follows neither pattern). */
export function titrantOf(name: string): Titrant | null {
  const m = /^(base|acid)_(\d+)p(\d+)$/.exec(name);
  if (!m) return null;
  return { kind: m[1] === "base" ? "Na" : "Cl", mmol: Number(`${m[2]}.${m[3]}`) };
}

/** Equivalents of strong base per carbonate, Na/C_T (negative for the acid side),
 *  from the case's own titrant amount and the total carbonate set. */
export function baseRatio(name: string, CTmmol: number): number | null {
  const t = titrantOf(name);
  if (!t || !(CTmmol > 0)) return null;
  return (t.kind === "Na" ? t.mmol : -t.mmol) / CTmmol;
}

/** The beaker whose Na/C_T is nearest a target, among the sodium-side beakers. */
export function nearestRatio(bs: readonly Beaker[], CTmmol: number, target: number): Beaker | null {
  let best: Beaker | null = null, bd = Infinity;
  for (const b of bs) {
    const r = baseRatio(b.name, CTmmol);
    if (r === null || r < 0) continue;
    const d = Math.abs(r - target);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

/** The crossing of the fractions of two forms (a, b in 0..2): pH by linear
 *  interpolation of the fraction difference between the two beakers that
 *  bracket it, with the interpolation weight t; null where the run holds none. */
export interface Crossing { pH: number; t: number; i: number }

export function crossing(bs: readonly Beaker[], a: 0 | 1, b: 0 | 1 | 2): Crossing | null {
  for (let i = 1; i < bs.length; i++) {
    const p0 = bs[i - 1]!, p1 = bs[i]!;
    const f0 = fractions(p0), f1 = fractions(p1);
    const d0 = f0[a] - f0[b], d1 = f1[a] - f1[b];
    if (d0 === 0) return { pH: p0.pH, t: 0, i: i - 1 };
    if (d0 * d1 < 0) {
      const t = d0 / (d0 - d1);
      return { pH: p0.pH + t * (p1.pH - p0.pH), t, i: i - 1 };
    }
  }
  return null;
}

/** log10 of the activity-coefficient ratio gamma_B/gamma_A at a crossing, the
 *  logarithms interpolated with the crossing's own weight. */
export function logGammaRatioAt(bs: readonly Beaker[], c: Crossing, a: 0 | 1, b: 0 | 1 | 2): number {
  const p0 = bs[c.i]!, p1 = bs[Math.min(c.i + 1, bs.length - 1)]!;
  const lg = (q: Beaker) => Math.log10(q.g[b]! / q.g[a]!);
  return lg(p0) + c.t * (lg(p1) - lg(p0));
}

/** The engine's activity coefficients of a univalent ion (bicarbonate) and a
 *  divalent ion (carbonate) at four ionic strengths: ONE recorded native run
 *  of the witness with the chloride of four acid beakers changed
 *  (bin/curate/c633_davies_rows.py; --check re-runs).  Example 7 reads these
 *  rows; the page evaluates no activity-coefficient law (C633 criterion 6:
 *  it used to type Davies' law with A = 0.51, while the engine's A is a
 *  function of temperature, SpeciationSolver::daviesA). */
export interface DaviesRow { beaker: string; Cl_molkg: number; I: number; gamma_z1: number; gamma_z2: number; pH: number }
export const BJERRUM_DAVIES: { T_K: number; rows: readonly DaviesRow[] } = { T_K: daviesRecorded.T_K, rows: daviesRecorded.rows };
export const BJERRUM_DAVIES_RECORDER = "bin/curate/c633_davies_rows.py";
