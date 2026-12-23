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
  solidLiquidSeparationQuiz -- the quiz of the chapter
  `solid-liquid-separation` (BACKLOG C1033, part 4).  Every numeric key is
  found by its value, computed from the stored runs, and never typed.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import {
  BOWL, CYCLONE, DISC, FLOWS, MEASURED, SPEEDS, THICK, UNDERFLOWS, areaRatio, cutAt, duration, fallSpeed, g3, g4, m3h, pct, stokesLimit, TANK,
} from "./solidLiquidSeparationFacts.js";

function keyed(options: readonly string[], right: string): { options: readonly string[]; correct: number } {
  return { options, correct: options.indexOf(right) };
}
const TK = THICK.kpis, BK = BOWL.kpis, DK = DISC.kpis, HK = CYCLONE.kpis;
const at = (c: number): (typeof UNDERFLOWS)[number] => UNDERFLOWS.find((r) => r.underflowConcentration_kg_m3 === c)!;
const D800 = at(800), FAST = SPEEDS[1]!, TEN = FLOWS.discStack[2]!;
const um = (v: number): string => `${g3(v)} µm`;

export const SEPARATION_QUIZ: readonly QuizQuestion[] = [
  {
    id: "q-sls-size", q: `A calcite particle of 10 µm sinks one meter in water in ${duration(1 / fallSpeed(10))}. How long does a particle of 5 µm take?`,
    ...keyed([0.5, 1, 2, 4].map((f) => duration(f / fallSpeed(10))), duration(1 / fallSpeed(5))),
    feedback: "The settling velocity grows with the square of the diameter, so half the size sinks four times more slowly.",
    steps: [1], origins: ["engine", "page"],
  },
  {
    id: "q-sls-layer", q: `A slurry of ${g3(TK.testC0_kg_m3)} kg/m³ is thickened to ${g3(TK.underflowConcentration_kg_m3)} kg/m³. Which layer sets the area by Coe and Clevenger?`,
    ...keyed([`The feed, at ${g3(TK.testC0_kg_m3)} kg/m³`, `An intermediate layer, at ${g3(TK.coeClevenger_C_kg_m3)} kg/m³`, `The underflow, at ${g3(TK.underflowConcentration_kg_m3)} kg/m³`],
      TK.coeClevenger_C_kg_m3 > TK.testC0_kg_m3 * 1.01 && TK.coeClevenger_C_kg_m3 < TK.underflowConcentration_kg_m3 * 0.99 ? `An intermediate layer, at ${g3(TK.coeClevenger_C_kg_m3)} kg/m³` : ""),
    feedback: "The feed settles fast, and close to the underflow concentration little liquid is left to remove. In between, a layer settles slowly and still has liquid to lose.",
    steps: [3], origins: ["engine"],
  },
  {
    id: "q-sls-underflow", q: `The target of the underflow is raised from ${g3(TK.underflowConcentration_kg_m3)} to ${g3(D800.underflowConcentration_kg_m3)} kg/m³. How does the area by Coe and Clevenger change?`,
    ...keyed([`It grows ${g3(D800.areaTalmageFitch_m2 / TK.areaTalmageFitch_m2)} times`, `It grows ${g3(D800.areaCoeClevenger_m2 / TK.areaCoeClevenger_m2)} times`, `It falls to ${g3(TK.underflowConcentration_kg_m3 / D800.underflowConcentration_kg_m3)} of its value`, "It stays the same"],
      `It grows ${g3(D800.areaCoeClevenger_m2 / TK.areaCoeClevenger_m2)} times`),
    feedback: `Denser and slower layers now count, and the last points of concentration are the expensive ones. By Talmage and Fitch the area grows only ${g3(D800.areaTalmageFitch_m2 / TK.areaTalmageFitch_m2)} times, and the ratio of the two methods reaches ${g3(areaRatio(D800))}.`,
    steps: [3], origins: ["engine", "page"],
  },
  {
    id: "q-sls-speed", q: `The tubular bowl cuts at ${um(BK.cutSize_d50_um)} and ${g4(BOWL.geometry.speed)} rpm. What is the cut size at twice that speed?`,
    ...keyed([FAST.cutSize_d50_um / 2, FAST.cutSize_d50_um, BK.cutSize_d50_um / Math.SQRT2, BK.cutSize_d50_um * 2].map(um), um(FAST.cutSize_d50_um)),
    feedback: "The acceleration grows four times, and the settling velocity grows with the square of the size. A particle of half the size then has the same velocity.",
    steps: [4], origins: ["engine", "page"],
  },
  {
    id: "q-sls-sigma", q: `The disc stack turns with ${g3(DK.gForce_wall)} times gravity at its edge and the tubular bowl with ${g3(BK.gForce_wall)}. Why is the Sigma factor of the disc stack ${g3(DK.sigma_m2 / BK.sigma_m2)} times larger?`,
    options: ["Its many spaces add their areas, and in each one the particle crosses only a narrow gap", "Its liquid is less viscous", "Its particles are larger", "Its residence time is longer"],
    correct: 0,
    feedback: "Sigma belongs to the machine alone: speed, radii and number of spaces. The particle and the liquid enter through the settling velocity.",
    steps: [5], origins: ["engine", "page"],
  },
  {
    id: "q-sls-flow", q: `The flow through the disc stack rises from ${g3(m3h(DK.feed_m3_s))} to ${g3(m3h(TEN.feed_m3_s))} m³/h. What happens to the cut size of ${um(DK.cutSize_d50_um)}?`,
    ...keyed([um(DK.cutSize_d50_um), um(TEN.cutSize_d50_um), um(DK.cutSize_d50_um * 10), um(DK.cutSize_d50_um / 10)], um(TEN.cutSize_d50_um)),
    feedback: `It grows with the square root of the flow. At the first flow a gravity tank of ${TANK} m² cuts at ${um(cutAt(TANK, DK.feed_m3_s))}, and it follows the same rule up to about ${um(stokesLimit())}, where Stokes' law ends.`,
    steps: [5, 7], origins: ["engine", "page"],
  },
  {
    id: "q-sls-water", q: `In the hydrocyclone test ${pct(HK.fluidTo_underflow)} % of the water leaves in the underflow. About what fraction of the finest particles goes with it?`,
    ...keyed(["Almost none", `About ${pct(HK.fluidTo_underflow)} %`, `About ${pct(HK.solidsTo_underflow)} %, like the solids as a whole`, "Almost all"],
      Math.abs(MEASURED[0]!.y - HK.fluidTo_underflow) < 0.05 ? `About ${pct(HK.fluidTo_underflow)} %` : ""),
    feedback: `The finest particles follow the water. The test measured ${pct(MEASURED[0]!.y)} % for them.`,
    steps: [6], origins: ["engine", "reference"],
  },
];
