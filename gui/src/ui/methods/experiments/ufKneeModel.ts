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
  The bench at seven pressures, from below the knee to the plateau (C1092).

  THE ENGINE'S: the flux of the module and the polymer at the wall, recorded
  runs of steady/membranes/membrane31_labstak_below_the_knee written by
  bin/curate/c1092_uf_knee_rows.py into ufKneeTable.json.

  THE PAGE'S, declared arithmetic on the three constants of the same case: the
  curve of the gel law drawn over the points, the profile across the film
  C(x) = C (C_w/C)^x between the bulk and the engine's wall, and the pressure
  that is left over the gel, p - J/L_p.
\*---------------------------------------------------------------------------*/

import recorded from "./ufKneeTable.json";
import { LMH_PER_MS, gelFlux } from "./ufBenchModel.js";

export interface KneeSolution { id: string; c_PEG_gL: number; J_LMH: number[]; wall_gL: number[] | null }
export interface KneeTable {
  case: string; tmp_bar: number[]; k_film_ms: number; c_gel_gL: number; A_w_ms_per_bar: number; solutions: KneeSolution[];
}
export const KNEE = recorded as unknown as KneeTable;

export const kneeK = (t: KneeTable = KNEE): number => t.k_film_ms * LMH_PER_MS;
export const kneeLp = (t: KneeTable = KNEE): number => t.A_w_ms_per_bar * LMH_PER_MS;

const at = (id: string, tmp: number, t: KneeTable): { s: KneeSolution; i: number } => {
  const s = t.solutions.find((x) => x.id === id), i = t.tmp_bar.indexOf(tmp);
  if (!s || i < 0) throw new Error(`no recorded point for ${id} at ${tmp} bar`);
  return { s, i };
};

/** Flux of the module at a recorded point, L/(m2 h), and the polymer at the wall where the solution enters it, g/L (NaN for water). */
export const kneeFlux = (id: string, tmp: number, t: KneeTable = KNEE): number => { const { s, i } = at(id, tmp, t); return s.J_LMH[i]!; };
export const kneeWall = (id: string, tmp: number, t: KneeTable = KNEE): number => { const { s, i } = at(id, tmp, t); return s.wall_gL ? s.wall_gL[i]! : NaN; };

/** The model's curve for a solution: the membrane's line up to the corner, then the plateau.  Three points draw it. */
export function modelCurve(C: number, upTo: number, t: KneeTable = KNEE): { x: number; y: number }[] {
  const Lp = kneeLp(t);
  if (!(C > 0)) return [{ x: 0, y: 0 }, { x: upTo, y: Lp * upTo }];
  const J = gelFlux(C, kneeK(t), t.c_gel_gL);
  return [{ x: 0, y: 0 }, { x: J / Lp, y: J }, { x: upTo, y: J }];
}

/** Pressure lost across the membrane at a recorded point, bar; what is left of the pressure stands over the gel. */
export const membraneShare = (id: string, tmp: number, t: KneeTable = KNEE): number => kneeFlux(id, tmp, t) / kneeLp(t);

/** The film's profile from the bulk (x = 0) to the wall (x = 1): exponential in the distance, as in the film model. */
export const filmProfile = (C: number, wall: number, n = 24): { x: number; c: number }[] =>
  Array.from({ length: n + 1 }, (_, i) => ({ x: i / n, c: C * (wall / C) ** (i / n) }));
