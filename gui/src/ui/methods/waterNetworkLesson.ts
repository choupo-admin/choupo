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
  fixed contaminant load need, what the least possible is, the network the
  engine finds that reaches it, and how much less a cleaning step needs.

  EVERY NUMBER is read through waterNetworkFacts.ts: golden rows of
  optim20_water_network_reuse and recorded runs of
  optim21_water_network_regeneration (origin: engine), and the ARITHMETIC OF
  THE TARGET of the same declared numbers (origin: page).  Status
  `live` since 2026-12-21.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import {
  BESIDE, CASE, COST, HAND, REGEN, REGEN_CASE, REMOVALS, REUSE_ONLY, TARGET, TRAP, TRAP_MOVE,
  breakEven, engineFresh, engineVersusTarget, g4, g6, gs, leastRemoval, networkBalance, pinchInterval, savedAgainstNoReuse, trapFall,
} from "./waterNetworkFacts.js";

const PINCH = pinchInterval();

export const WATER_OPENING = "A plant uses water in several operations. Each operation picks up a fixed amount of one "
  + "contaminant, and tolerates only a limited concentration going in and coming out. Fresh water is "
  + "costly, so the outlet of one operation can feed another that accepts a dirtier inlet. This chapter "
  + "asks how little fresh water three such operations need. First the minimum is worked out on this "
  + "page from the data of the case. Then Choupo optimizes a network and the two are compared. Last, part "
  + "of the used water is cleaned and used again, and the same question is asked once more.";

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
      { sym: "M(C_k)", means: "running contaminant load of all operations below that boundary", unit: "kmol/h" },
      { sym: "C_k", means: "an interval boundary, a mole fraction in parts per million" },
    ],
    note: "This target is worked out on this page from the data of the case. Choupo does not compute it.",
  },
  {
    n: 3,
    title: "A network that reaches the target",
    body: `Choupo optimizes the two fresh water flows of the network of ${CASE} by sequential quadratic `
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
    title: "Cleaning used water and using it again",
    defines: [
      { id: "water-regeneration", name: "Regeneration of water",
        terms: ["regeneration of water", "water regeneration", "regeneration step"] },
    ],
    body: "Reuse stops when the water is too dirty for the next inlet. A regeneration step takes part of the "
      + "contaminant out, and the cleaned water goes round again. The case "
      + `${REGEN_CASE} adds one such step to the same three operations. The step sits on the used water of A `
      + `and removes ${gs(HAND.removal * 100)} % of the phenol. That figure is written in the case. Choupo does the balances with it and says in its report `
      + "that it is declared and not predicted. By hand: A uses "
      + `${gs(HAND.WA)} kmol/h and leaves at ${gs(HAND.limitPpm.oA)} ppm. After the step the water holds ${gs(HAND.limitPpm.oA * (1 - HAND.removal))} ppm, and B can use it until `
      + `it reaches ${gs(HAND.limitPpm.oB)} ppm. In all, ${g6(HAND.fresh)} kmol/h of fresh water are enough. Choupo finds ${g6(REGEN.fresh)} kmol/h, where reuse alone needs ${g6(REUSE_ONLY.fresh)}.`,
    formula: String.raw`F_B = \frac{(1-r)\,m_A + m_B}{C_B^{\mathrm{out}}}`,
    where: [
      { sym: "F_B", means: "water through operation B", unit: "kmol/h" },
      { sym: "r", means: "fraction of the contaminant that the regeneration step removes, between 0 and 1" },
      { sym: "m_A, m_B", means: "contaminant loads of the operations A and B", unit: "kmol/h" },
      { sym: "C_B^{\\mathrm{out}}", means: "limit on the mole fraction of the contaminant at the outlet of B" },
    ],
    note: `The phenol taken out, ${gs(REGEN.flows.removed!)} kmol/h, leaves in a stream of its own. Somebody still has to deal with it. `
      + "A real step would be a stripper, an adsorber or a membrane, and none of them removes the same fraction at every concentration.",
  },
  {
    n: 5,
    title: "When cleaning pays",
    body: "Treating water costs something too. Measure that cost in fresh water: treating one kmol costs as much "
      + `as c kmol of fresh water. One kmol treated carries ${gs(HAND.removal * HAND.limitPpm.oA)} ppm less phenol into B, and B dilutes its water to `
      + `${gs(HAND.limitPpm.oB)} ppm. So it spares ${gs(breakEven(HAND.removal))} kmol of fresh water. Cleaning pays while c is below that number. The case takes c = ${COST}, a figure of its own. `
      + "The runs switch as the hand rule says: at a cost of 0.55 all the used water of A is treated, and at 0.65 none is. "
      + `Read the other way, at a cost of ${COST} the step must remove at least ${gs(leastRemoval(COST) * 100)} % to be worth it. With ${gs(REMOVALS[1]!.removal * 100)} % the optimizer leaves it unused.`,
    formula: String.raw`c < \frac{r\,C_A^{\mathrm{out}}}{C_B^{\mathrm{out}}}`,
    where: [
      { sym: "c", means: "cost of treating one kmol of water, in kmol of fresh water" },
      { sym: "C_A^{\\mathrm{out}}", means: "mole fraction of the contaminant in the water sent to the step" },
    ],
  },
  {
    n: 6,
    title: "Two starts, two answers",
    body: `The network with regeneration was optimized from five starting points. Four of them end at the same bill, ${g6(REGEN.bill)}: `
      + `fresh water plus ${COST} for each kmol treated. The fourth start ends at ${g6(TRAP.bill)}, and Choupo reports the {@kkt-conditions|optimality conditions} there too. `
      + `In that answer all the water of B goes on to C and none is discharged. Is it a minimum? Try a move by hand. `
      + `Discharge a share e of the water of B, and give B d kmol/h less fresh water. Its outlet gets dirtier, so C needs fresh water to dilute it, (1 - e) times d. `
      + `The total falls by e times d. With e = ${TRAP_MOVE.e} and d = ${TRAP_MOVE.d} it falls by ${gs(trapFall(TRAP_MOVE.e, TRAP_MOVE.d))} kmol/h. `
      + "Either change alone gains nothing, so the slopes at that point are all zero and the conditions hold. "
      + `A run started a small step away, with a tenth of the water of B discharged, reaches the lower bill, ${g6(BESIDE.bill)}.`,
    note: "The optimality conditions look only at slopes. They hold at a minimum, and they can also hold at a point that is not "
      + "one. That is why an answer is tried from several starts. The gain e times d is again a "
      + "{@bilinear-term|product of two unknowns}.",
  },
  {
    n: 7,
    title: "What is proved and what is left out",
    body: "Choupo certifies that the slopes vanish at its answer (the KKT conditions). It does not prove that no "
      + "better network exists. For reuse alone the target of this page closes the question: it is the minimum "
      + "for these operations with clean fresh water, and the network meets it to within the small difference "
      + "explained above. For the network with regeneration this page works out no target. The answer is the best "
      + "of five runs of one drawing, in which the step takes water from A only and gives it to B only.",
  },
];

export const WATER_LIMITS: readonly LessonLimit[] = [
  { id: "target-is-page-arithmetic", title: "The target is worked out on this page",
    body: "The interval table is arithmetic on the data of the case. Choupo does not compute a water target." },
  { id: "declared-removal", title: "The cleaning is declared, not designed",
    body: "The fraction removed is an input of the case. No equipment, no energy and no size follow from it, and the cost of treatment is a figure "
      + "of the case. A real step loses {@recovery|recovery} as the water gets cleaner." },
  { id: "one-contaminant", title: "One contaminant, fixed loads",
    body: "Three operations, one contaminant, loads independent of concentration and clean fresh water. The "
      + "data are made up for teaching; no published example is used." },
  { id: "local-answer", title: "A local answer",
    body: "The certificate of each run is local. The target proves the answer for reuse alone. For the network with regeneration no "
      + "lower bound is computed, and other places for the cleaning step were not tried." },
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
    options: ["So that the mass the operation adds is a stream with a closed balance", "So that the optimizer can choose it", "To lower the fresh water", "To fix the temperature"],
    correct: 0,
    feedback: "The contaminant adds mass to the water, so it enters as a stream of its own and the balance of the "
      + "network closes.",
    steps: [1, 3],
    origins: ["page", "engine"],
  },
  {
    id: "q-water-regeneration",
    q: `A cleaning step removes 60 % of the contaminant from water at ${gs(HAND.limitPpm.oA)} ppm.  The water then goes to an operation that may leave at ${gs(HAND.limitPpm.oB)} ppm.  How much fresh water does each kmol treated spare?`,
    options: ["0.60 kmol", "0.40 kmol", "0.90 kmol", "1.5 kmol"],
    correct: 1,
    feedback: "It carries 0.60 x 100 = 60 ppm less into an operation that dilutes to 150 ppm, so it spares 60 / 150 = 0.40 kmol.",
    steps: [5],
    origins: ["page"],
  },
  {
    id: "q-water-two-answers",
    q: "Two runs of the same problem converge, both with the optimality conditions satisfied, and one bill is higher.  What does that show?",
    options: ["One of the two runs has a wrong balance", "The conditions hold at more than one point, and they do not say which is best", "The bill depends on the starting point even at the minimum", "The tolerance is too loose"],
    correct: 1,
    feedback: "The conditions say that the slopes vanish at the answer.  They compare it with its neighborhood to first order, never with another answer.",
    steps: [6],
    origins: ["engine", "page"],
  },
];
