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
  cyclonesQuiz -- the quiz of the chapter `cyclones` (BACKLOG C1033, part 2).
  Every numeric key is found by its value, computed from the stored runs, and
  never typed.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import {
  DUST, FINE, FILTER, HEAVY, LOADS, TRAIN, battery, g3, grams, kPa, lappleGrade, milligrams, pct, single,
} from "./cyclonesFacts.js";

function keyed(options: readonly string[], right: string): { options: readonly string[]; correct: number } {
  return { options, correct: options.indexOf(right) };
}
const K = DUST.kpis, BIG = single(0.65), SMALL = single(0.5), ONE = battery(0.8, 1), MANY = battery(0.8, 16);
const HALF = LOADS[LOADS.length - 2]!;
const um = (v: number): string => `${g3(v)} µm`;
const times = (v: number): string => `${g3(v)} times`;

export const CYCLONES_QUIZ: readonly QuizQuestion[] = [
  {
    id: "q-cyc-radius", q: "Two cyclones have the same inlet width, the same inlet velocity and the same number of turns, and different radii. How do their cut sizes compare by the flight of a particle?",
    options: ["The smaller radius gives the smaller cut size", "The larger radius gives the smaller cut size", "They are equal"],
    correct: 2,
    feedback: "A smaller radius raises the acceleration and shortens the turns by the same factor, so the distance drifted is the same.",
    steps: [1, 2], origins: ["page"],
  },
  {
    id: "q-cyc-double", q: `A cyclone cuts at ${um(K.d50_micron)}. By Lapple's curve, what fraction is captured of particles twice as large?`,
    ...keyed([0.5, lappleGrade(Math.SQRT2), lappleGrade(2), 1].map((v) => `${pct(v)} %`), `${pct(lappleGrade(2))} %`),
    feedback: "The ratio of the cut size to the diameter is one half, its square is one quarter, and the fraction is 1/(1 + 1/4).",
    steps: [3], origins: ["engine", "page"],
  },
  {
    id: "q-cyc-dust", q: `The cyclone of the chapter captures ${pct(K.efficiency)} % of its dust. A finer dust goes through it at the same flow. What changes?`,
    ...keyed([`The cut size rises and the efficiency falls to ${pct(FINE.kpis.efficiency)} %`, `The cut size stays and the efficiency falls to ${pct(FINE.kpis.efficiency)} %`, "The cut size falls and the efficiency stays"],
      Math.abs(FINE.kpis.d50_micron - K.d50_micron) < 1e-6 ? `The cut size stays and the efficiency falls to ${pct(FINE.kpis.efficiency)} %` : ""),
    feedback: "The cut size belongs to the cyclone, the gas and the density of the solid. The overall efficiency also depends on how much of the dust lies below that size.",
    steps: [4], origins: ["engine"],
  },
  {
    id: "q-cyc-loading", q: `In the runs with a heavy loading the dust that enters doubles, from ${g3(grams(HALF.solidsIn_mass))} to ${g3(grams(HEAVY.solidsIn_mass))} g/s, and the efficiency rises to ${pct(HEAVY.efficiency)} %. How much dust leaves with the gas?`,
    ...keyed([`Twice as much, ${g3(grams(2 * HALF.solidsEscaped_mass))} g/s`, `The same, ${g3(grams(HEAVY.solidsEscaped_mass))} g/s`, `Half, ${g3(grams(HALF.solidsEscaped_mass / 2))} g/s`],
      Math.abs(HEAVY.solidsEscaped_mass / HALF.solidsEscaped_mass - 1) < 1e-6 ? `The same, ${g3(grams(HEAVY.solidsEscaped_mass))} g/s` : ""),
    feedback: "Above the limit loading the surplus goes to the wall at the inlet. The gas keeps the same amount of dust, and that part is sorted by size as before.",
    steps: [5], origins: ["engine"],
  },
  {
    id: "q-cyc-diameter", q: `At the same flow the body is reduced from ${g3(BIG.bodyDiameter)} to ${g3(SMALL.bodyDiameter)} m. By how much does the pressure drop grow?`,
    ...keyed([times(BIG.bodyDiameter / SMALL.bodyDiameter), times((BIG.bodyDiameter / SMALL.bodyDiameter) ** 2), times(SMALL.dP_cyclone / BIG.dP_cyclone)], times(SMALL.dP_cyclone / BIG.dP_cyclone)),
    feedback: `The inlet area falls with the square of the diameter, so the velocity grows with the square and the pressure drop with the fourth power: from ${kPa(BIG.dP_cyclone)} to ${kPa(SMALL.dP_cyclone)} kPa.`,
    steps: [6, 7], origins: ["engine", "page"],
  },
  {
    id: "q-cyc-parallel", q: `One cyclone of ${g3(ONE.bodyDiameter)} m cuts at ${um(ONE.d50_micron)} with ${kPa(ONE.dP_cyclone)} kPa. What do sixteen of ${g3(MANY.bodyDiameter)} m give with the same total flow?`,
    ...keyed([`${um(MANY.d50_micron)} with ${kPa(MANY.dP_cyclone)} kPa`, `${um(MANY.d50_micron)} with ${kPa(16 * MANY.dP_cyclone)} kPa`, `${um(ONE.d50_micron / 16)} with ${kPa(MANY.dP_cyclone)} kPa`, `${um(ONE.d50_micron)} with ${kPa(MANY.dP_cyclone / 16)} kPa`],
      `${um(MANY.d50_micron)} with ${kPa(MANY.dP_cyclone)} kPa`),
    feedback: "The inlet velocity is the same, so the pressure drop is the same. The layer of gas is four times narrower, and the cut size falls with its square root.",
    steps: [7], origins: ["engine", "page"],
  },
  {
    id: "q-cyc-filter", q: "A cyclone is placed in front of a bag filter. What does it mainly change?",
    options: ["The emission falls about as much as the dust load on the filter", "The dust load on the filter falls several times and the emission falls much less", "The filter captures a larger fraction of what reaches it"],
    correct: FILTER.kpis.solidsIn_mass / TRAIN.solidsIn_mass > 3 && TRAIN.solidsEscaped_mass / FILTER.kpis.solidsEscaped_mass > 0.6 && TRAIN.efficiency < FILTER.kpis.efficiency ? 1 : -1,
    feedback: `The filter receives ${g3(FILTER.kpis.solidsIn_mass / TRAIN.solidsIn_mass)} times less dust. The emission goes from ${g3(milligrams(FILTER.kpis.solidsEscaped_mass))} to ${g3(milligrams(TRAIN.solidsEscaped_mass))} mg/s, because the fine particles that pass the filter had also passed the cyclone.`,
    steps: [8], origins: ["engine", "page"],
  },
];
