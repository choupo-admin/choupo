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
import { CASE, GENERATOR, TARGET, engineFresh, engineVersusTarget, g4, g6, networkBalance, pinchInterval, savedAgainstNoReuse } from "./waterNetworkFacts.js";

const PINCH = pinchInterval();

export const WATER_OPENING = "A plant uses water in several operations, and each operation picks up a fixed amount of one contaminant and tolerates only so much of it going in and coming out.  "
  + "Clean water is the costly input, so the outlet of one operation can be the inlet of another whose limit is higher.  "
  + "The chapter asks how little fresh water three such operations need, computes that least amount from the numbers the case declares, and reads the network that the engine's optimiser finds against it.  "
  + "The target is the page's arithmetic and is labelled so; the network is an engine run whose mass closure is gated.";

export const WATER_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A water-using operation with a fixed load",
    defines: [
      { id: "fixed-load-operation", name: "Fixed-load operation",
        terms: ["fixed-load operation", "fixed-load operations", "fixed contaminant load"] },
    ],
    body: "A fixed-load operation is a water-using operation that picks up a contaminant at a fixed mass flow.  A water-using operation takes water in, adds a contaminant of fixed mass flow and sends the water out.  "
      + `In the case ${CASE} each of the three operations is a mixer of its water inlet with a NAMED load stream of pure phenol, so the contaminant it adds is a stream with a golden flow and the mass balance of the whole network closes without an assumption hidden in a unit.  `
      + "With a limit on the contaminant at the inlet and at the outlet, the operation needs at least its load divided by the span between the two limits: its limiting water flow.  "
      + `The three limiting flows are ${TARGET.operations.map((o) => `${o.name} ${g4(o.limitingFlow)}`).join(", ")} kmol/h, ${g4(TARGET.noReuseFresh)} kmol/h of fresh water in all when no operation reuses another's outlet.`,
    formula: String.raw`F_j^{\min} = \frac{m_j}{C_j^{\mathrm{out}} - C_j^{\mathrm{in}}}`,
    where: [
      { sym: "F_j^{\\min}", means: "limiting water flow of the operation j", unit: "kmol/h" },
      { sym: "m_j", means: "contaminant load of the operation j, a named stream of the case", unit: "kmol/h" },
      { sym: "C_j^{\\mathrm{in}}, C_j^{\\mathrm{out}}", means: "limits on the mole fraction of the contaminant at the inlet and at the outlet, in parts per million" },
    ],
    note: "Concentrations are mole fractions, so no molar mass enters the page's arithmetic.  The engine's mole fraction is the load over the whole stream, flow plus load; the target's is the load over the water flow.",
  },
  {
    n: 2,
    title: "The least fresh water: concentration intervals and the pinch",
    defines: [
      { id: "water-pinch", name: "Water pinch",
        terms: ["water pinch", "freshwater target", "fresh-water target", "limiting composite"] },
    ],
    body: "Cut the concentration axis at every limit.  In each interval the operations that span it share their load in proportion to its width (the limiting composite curve), and the running total of the load below a concentration C is the load that fresh water, entering clean, must have carried away by the time it reaches C.  "
      + "Fresh water F entering at zero can carry F times C by then, so F must be at least the running load over C at every boundary, and the least fresh water is the largest of these ratios.  "
      + `Here the largest ratio is at ${PINCH.hiPpm} ppm, the pinch, and the target is ${g6(TARGET.targetFresh)} kmol/h against ${g4(TARGET.noReuseFresh)} kmol/h without reuse: a saving of ${g4(savedAgainstNoReuse())} kmol/h (${g4(TARGET.saving * 100)} %).`,
    formula: String.raw`F_{\min} = \max_k \frac{M(C_k)}{C_k}`,
    where: [
      { sym: "F_{\\min}", means: "least fresh water at zero concentration", unit: "kmol/h" },
      { sym: "M(C_k)", means: "running contaminant load of all operations below the boundary C_k", unit: "kmol/h" },
      { sym: "C_k", means: "an interval boundary, a mole fraction in parts per million" },
    ],
    note: `ARITHMETIC OF THE TARGET, NOT AN ENGINE RUN: generated by ${GENERATOR} from the case's declared numbers and recomputed by a second route in the test of the page.`,
  },
  {
    n: 3,
    title: "A network that reaches the target",
    body: `The engine's sequential quadratic programme minimises the two fresh flows of the network of ${CASE} with the outlet limits and the inlet limit of B as constraints, and converges with its KKT certificate.  `
      + `The golden fresh water is ${g6(engineFresh())} kmol/h, ${g4(Math.abs(engineVersusTarget()) * 100)} % ${engineVersusTarget() < 0 ? "below" : "above"} the target: the engine's mole fraction is the load over flow plus load, the target's over the flow, and the difference is the load's share of the stream.  `
      + "The outlet of A is split between B and C, the outlet limits of A, B and C are the {@active-constraint|active constraints}, and the inlet limit of B is slack.  "
      + `The mole balance by the golden rows closes: ${g6(networkBalance().inflow)} kmol/h in, ${g6(networkBalance().outflow)} kmol/h out.`,
    note: "The balance at a mixer fed by streams of unknown flow and unknown concentration is bilinear, the same term as in the {@bilinear-term|bilinear term} of the {@pooling-problem|pooling problem}; the engine's answer is a local one.",
  },
  {
    n: 4,
    title: "What the page certifies and what waits",
    body: "The engine certifies its run as a KKT point, locally; the target is the page's arithmetic and is the least amount for the declared operations with fresh water at zero concentration and no regeneration.  "
      + "That the network meets the target to within the load's share of the stream is the relation of the two, read from rows.  "
      + "Regeneration of water, a unit that removes a declared fraction of the contaminant so that cleaned water is reused, is request E10 of C1012; the case carries reuse only.",
  },
];

export const WATER_LIMITS: readonly LessonLimit[] = [
  { id: "target-is-page-arithmetic", title: "The target is the page's arithmetic",
    body: `The interval table is mathematics on the numbers the case declares, computed by ${GENERATOR} and recomputed by a second route in the test.  The engine prints no water target.` },
  { id: "reuse-only", title: "Reuse only",
    body: "The case and the chapter carry reuse between operations; a regeneration unit with a declared {@recovery|recovery} on a liquid stream is request E10 of C1012." },
  { id: "one-contaminant", title: "One contaminant, fixed loads",
    body: "Three operations, one contaminant, loads independent of the concentration, fresh water at zero, one instance of Choupo's own; no published instance is used." },
  { id: "local-answer", title: "A local answer",
    body: "The run converges to the target from its start; the engine's certificate is local and a bound of the network problem is not computed." },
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
    feedback: `Fresh water entering clean must carry the running load by that boundary, so the ratio there, ${g6(PINCH.freshNeeded)} kmol/h, is the target.`,
    steps: [2],
    origins: ["page"],
  },
  {
    id: "q-water-named",
    q: "Why is the contaminant load of each operation a named stream of the case?",
    options: ["So that the mass the operation adds is a stream with a closed balance", "So that the engine can choose it", "To lower the fresh water", "To fix the temperature"],
    correct: 0,
    feedback: "An assumption that adds mass is a named stream; the balance of the network then closes by the golden rows.",
    steps: [1, 3],
    origins: ["page", "engine"],
  },
];
