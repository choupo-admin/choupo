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
  waterNetworkLesson -- the chapter `water-network` (tool id of the same name;
  BACKLOG C1012, slice S6; design section 3.4).

  THE TASK, in one sentence: see how much fresh water three operations with a
  fixed contaminant load need, what the least possible is, and the network the
  engine finds that reaches it.

  EVERY NUMBER is read through waterNetworkFacts.ts: golden rows of
  optim20_water_network_reuse (origin: engine) and the ARITHMETIC OF THE
  TARGET of the same declared numbers (origin: page).  Status
  `live` since 2026-12-21.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import { CASE, TARGET, engineFresh, engineVersusTarget, g4, g6, networkBalance, pinchInterval, savedAgainstNoReuse } from "./waterNetworkFacts.js";

const PINCH = pinchInterval();

export const WATER_OPENING = "A plant uses water in several operations. Each operation picks up a fixed amount of one "
  + "contaminant, and tolerates only a limited concentration going in and coming out. Fresh water is "
  + "costly, so the outlet of one operation can feed another that accepts a dirtier inlet. This chapter "
  + "asks how little fresh water three such operations need. First the minimum is worked out on this "
  + "page from the data of the case. Then Choupo optimises a network and the two are compared.";

export const WATER_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A water-using operation with a fixed load",
    defines: [
      { id: "fixed-load-operation", name: "Fixed-load operation",
        terms: ["fixed-load operation", "fixed-load operations", "fixed contaminant load"] },
    ],
    body: "A fixed-load operation takes water in, adds a fixed mass flow of contaminant and sends the water "
      + `out. In the case ${CASE} each of the three operations mixes its inlet water with a stream of pure `
      + "phenol. That stream carries the contaminant picked up, so the mass balance of the network closes. "
      + "With limits on the contaminant at the inlet and at the outlet, the operation needs at least its "
      + "load divided by the difference between the limits. This is its limiting water flow. The three "
      + `limiting flows are ${TARGET.operations.map((o) => `${o.name} ${g4(o.limitingFlow)}`).join(", ")} kmol/h, ${g4(TARGET.noReuseFresh)} kmol/h of fresh water in total when no outlet is reused.`,
    formula: String.raw`F_j^{\min} = \frac{m_j}{C_j^{\mathrm{out}} - C_j^{\mathrm{in}}}`,
    where: [
      { sym: "F_j^{\\min}", means: "limiting water flow of the operation j", unit: "kmol/h" },
      { sym: "m_j", means: "contaminant load of the operation j, a stream of the case", unit: "kmol/h" },
      { sym: "C_j^{\\mathrm{in}}, C_j^{\\mathrm{out}}", means: "limits on the mole fraction of the contaminant at the inlet and at the outlet, in parts per million" },
    ],
    note: "Concentrations are mole fractions, so no molar mass is needed. Choupo's mole fraction is the load "
      + "over the whole stream (water plus load). The minimum worked out on this page uses the load over the "
      + "water alone.",
  },
  {
    n: 2,
    title: "The least fresh water: concentration intervals and the pinch",
    defines: [
      { id: "water-pinch", name: "Water pinch",
        terms: ["water pinch", "freshwater target", "fresh-water target", "limiting composite"] },
    ],
    body: "Cut the concentration axis at every limit. In each interval, the operations that span it share "
      + "their load in proportion to the width of the interval. This gives the limiting composite curve. The "
      + "load picked up below a concentration C must be carried away by fresh water by the time it reaches "
      + "C. Fresh water enters clean, so a flow F can carry at most F times C by then. F must therefore be "
      + "at least the load below C divided by C, at every limit. The minimum fresh water is the largest of "
      + `these ratios. Here the largest ratio is at ${PINCH.hiPpm} ppm, the pinch. The minimum is ${g6(TARGET.targetFresh)} kmol/h against `
      + `${g4(TARGET.noReuseFresh)} kmol/h without reuse, a saving of ${g4(savedAgainstNoReuse())} kmol/h (${g4(TARGET.saving * 100)} %).`,
    formula: String.raw`F_{\min} = \max_k \frac{M(C_k)}{C_k}`,
    where: [
      { sym: "F_{\\min}", means: "least fresh water at zero concentration", unit: "kmol/h" },
      { sym: "M(C_k)", means: "running contaminant load of all operations below the boundary C_k", unit: "kmol/h" },
      { sym: "C_k", means: "an interval boundary, a mole fraction in parts per million" },
    ],
    note: "This target is worked out on this page from the data of the case. Choupo does not compute it.",
  },
  {
    n: 3,
    title: "A network that reaches the target",
    body: `Choupo optimises the two fresh water flows of the network of ${CASE} by sequential quadratic `
      + "programming. The constraints are the outlet limits and the inlet limit of operation B. It converges "
      + `and reports that the {@kkt-conditions|optimality (KKT) conditions} hold. The fresh water found is ${g6(engineFresh())} kmol/h, ${g4(Math.abs(engineVersusTarget()) * 100)} % `
      + `${engineVersusTarget() < 0 ? "below" : "above"} the target. The difference arises because Choupo's mole fraction counts the load in the stream. `
      + "The outlet of A is split between B and C. The outlet limits of A, B and C are the "
      + "{@active-constraint|active constraints}, and the inlet limit of B is not reached. The mole balance "
      + `closes: ${g6(networkBalance().inflow)} kmol/h in, ${g6(networkBalance().outflow)} kmol/h out.`,
    note: "At a mixer where both the flow and the concentration of the feeds are unknown, the balance is "
      + "bilinear. It is the same {@bilinear-term|bilinear term} as in the {@pooling-problem|pooling "
      + "problem}, so the optimum found is only local.",
  },
  {
    n: 4,
    title: "What is proved and what is left out",
    body: "Choupo certifies its answer as a {@local-optimum|local optimum} (the KKT conditions). The target is worked out on "
      + "this page and is the minimum for these operations with clean fresh water and no regeneration. The "
      + "network meets the target to within the small difference explained above. Regeneration, a unit that "
      + "removes part of the contaminant so that the water can be reused, is not included. Only direct reuse "
      + "is treated.",
  },
];

export const WATER_LIMITS: readonly LessonLimit[] = [
  { id: "target-is-page-arithmetic", title: "The target is worked out on this page",
    body: "The interval table is arithmetic on the data of the case. Choupo does not compute a water target." },
  { id: "reuse-only", title: "Reuse only",
    body: "Only direct reuse between operations is treated. A regeneration unit with a fixed {@recovery|recovery} on a water stream is outside this chapter." },
  { id: "one-contaminant", title: "One contaminant, fixed loads",
    body: "Three operations, one contaminant, loads independent of concentration and clean fresh water. The "
      + "data are made up for teaching; no published example is used." },
  { id: "local-answer", title: "A local answer",
    body: "From the starting point used, the optimiser reaches the target. Its certificate is local, and no "
      + "lower bound for the whole network problem is computed." },
];

export const WATER_QUIZ: readonly QuizQuestion[] = [
  {
    id: "q-water-limiting",
    q: "An operation adds 0.0030 kmol/h of contaminant and its inlet and outlet limits are 50 and 150 ppm.  What is its limiting water flow?",
    options: ["10 kmol/h", "30 kmol/h", "20 kmol/h", "45 kmol/h"],
    correct: 1,
    feedback: "The load over the span of the limits: 0.0030 / 100e-6 = 30 kmol/h.",
    steps: [1],
    origins: ["page"],
  },
  {
    id: "q-water-noreuse",
    q: "Each operation takes its limiting flow from the fresh-water supply and no outlet is reused.  How much fresh water does the network take?",
    options: [`${g4(TARGET.targetFresh)} kmol/h`, `${g4(savedAgainstNoReuse())} kmol/h`, `${g4(TARGET.noReuseFresh)} kmol/h`, `${g4(TARGET.noReuseFresh + TARGET.targetFresh)} kmol/h`],
    correct: 2,
    feedback: `Without reuse the fresh water is the sum of the limiting flows of the operations, ${g4(TARGET.noReuseFresh)} kmol/h.`,
    steps: [1],
    origins: ["page"],
  },
  {
    id: "q-water-pinch",
    q: `The running load over the boundary concentration is largest at ${PINCH.hiPpm} ppm.  What does that fix?`,
    options: ["The least fresh water of the network", "The price of fresh water", "The number of operations", "The discharge temperature"],
    correct: 0,
    feedback: "Fresh water enters clean, so it must carry away the whole load picked up below that concentration. "
      + `The flow needed, ${g6(PINCH.freshNeeded)} kmol/h, is therefore the minimum.`,
    steps: [2],
    origins: ["page"],
  },
  {
    id: "q-water-named",
    q: "Why is the contaminant load of each operation a named stream of the case?",
    options: ["So that the mass the operation adds is a stream with a closed balance", "So that the optimiser can choose it", "To lower the fresh water", "To fix the temperature"],
    correct: 0,
    feedback: "The contaminant adds mass to the water, so it enters as a stream of its own and the balance of the "
      + "network closes.",
    steps: [1, 3],
    origins: ["page", "engine"],
  },
];
