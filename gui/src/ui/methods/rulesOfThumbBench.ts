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
  The arithmetic of the worked examples of the chapter "Design heuristics"
  (RulesOfThumbTool.tsx; text in rulesOfThumbLesson.ts).  Counts and cost
  ratios only: the engine computes nothing of this subject and the chapter
  quotes no rule of the guide.
\*---------------------------------------------------------------------------*/

/** N = product of k_j over the decisions. */
export function designCount(options: readonly number[]): number {
  return options.reduce((n, k) => n * k, 1);
}

export interface ScreenCosts {
  /** C0 = N c: every design simulated. */
  full: number;
  /** C1 = N s + n c: the screen, then simulation of the n designs passed. */
  screened: number;
  /** 1 - n/N: the largest s/c for which C1 < C0. */
  breakEven: number;
}

export function screenCosts(N: number, n: number, c: number, s: number): ScreenCosts {
  return { full: N * c, screened: N * s + n * c, breakEven: 1 - n / N };
}

/** delta = (Qs - Qh)/Qs, relative to the simulated value. */
export function deviation(qSim: number, qHeuristic: number): number {
  return (qSim - qHeuristic) / qSim;
}

/** True when the simulated value lies inside the heuristic's stated range. */
export function insideRange(qSim: number, qa: number, qb: number): boolean {
  return qSim >= qa && qSim <= qb;
}
