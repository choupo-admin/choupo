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
  globalOptimisationLesson -- the chapter `global-optimisation` (tool id of the
  same name; BACKLOG C1012, slice S4; design
  docs/design/c1012-optimisation-kkt-global-networks.md section 2 and the
  architect's decisions R1-R11 of its section 10).

  THE TASK, in one sentence: see why a blend with a quality limit has several
  local optima, what the engine certifies on each, and how a bound computed on
  the page closes the gap to the better one.

  EVERY NUMBER is read through globalOptimisationFacts.ts: native SQP runs of
  optim18 and optim19 (origin: engine), and the ARITHMETIC OF THE RELAXATION of
  the same instance (origin: page, a generated table).  The engine certifies
  each run it converges as a KKT point and prints no bound.  The chapter
  never lets the word of an engine row carry a claim about the whole problem.
  Live since 2026-12-21.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import {
  CARRIER_SIZES, CASE_ONE, CASE_TWO, DECL, FLOW_CASE, FLOW_HAND, FLOW_STARTS, RELAX, SHIPPED_CARRIER, closedNodes, convergedStarts,
  envelopeAt, envelopeRows, flowCount, g3, g4, g6, incumbent, intervalText, mccormick, nodeBound, nodes, poolQuality, profitByBalance, rootGap, rootNode,
  startRun, stoppedRuns, unitPerKmolh,
  type Box,
} from "./globalOptimisationFacts.js";

const ONE = startRun("start1");
const TWO = startRun("start2");
const INC = incumbent();
const ROOT = rootNode();
const ROOT_GAP = rootGap(INC);
const STOP = stoppedRuns()[0]!;
const Y_LIMIT = DECL.limits["Y.x_toluene"];
/** The box of the case's pool quality against the largest flow a product can take from the pool (declared demand less the carrier). */
export const POOL_BOX: Box = { qLo: RELAX.qRange[0]!, qHi: RELAX.qRange[1]!, uLo: 0, uHi: RELAX.uMax.Y };
const CENTRE = { q: (POOL_BOX.qLo + POOL_BOX.qHi) / 2, u: POOL_BOX.uHi / 2 };
const AT_CENTRE = envelopeAt(POOL_BOX, CENTRE.q, CENTRE.u);
const ENV = envelopeRows();
const SPLIT = ROOT.split as number;
const LEFT = nodes()[(ROOT.children as number[])[0]!]!, RIGHT = nodes()[(ROOT.children as number[])[1]!]!;
const numberWord = (n: number): string => ["None", "One", "Two", "Three", "Four", "Five", "Six"][n] ?? String(n);
const pc = (x: number): string => `${g4(x * 100)} %`;

export const GLOBAL_OPENING = "A refinery blends several feeds in a pool and sends the pool on to products that have a limit on "
  + "one quality. The quality of the pool depends on the feeds. The amount of the limited component that "
  + "reaches a product is therefore the product of two unknowns: the quality of the pool and the flow "
  + "sent on. Such a problem is not convex, and a local optimizer can stop at different answers from "
  + "different starting points. This chapter takes a small example through two Choupo runs, each of "
  + "which reaches a local optimum. It then builds a bound, worked out on this page, that tells how much "
  + "better any feasible blend could be.";

export const GLOBAL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Why a blend has several local optima",
    defines: [
      { id: "pooling-problem", name: "Pooling problem",
        terms: ["pooling problem", "pooling problems"], not: ["pooling of samples"] },
      { id: "bilinear-term", name: "Bilinear term",
        terms: ["bilinear term", "bilinear terms", "bilinear constraint", "bilinear constraints"] },
      { id: "global-optimum", name: "Global optimum", terms: ["global optimum", "global minimum", "globally optimal"] },
      { id: "local-optimum", name: "Local optimum", terms: ["local optimum", "local minimum", "local optima"] },
    ],
    body: "In a pooling problem (a class of problems described by Haverly in 1978), feeds are blended in a "
      + "pool, the pool outflow is split among products, and each product has a limit on the mole fraction "
      + `of one component. The example ${CASE_ONE} has three feeds, a pool of the first two, a bypass of the third, `
      + `two products and a carrier stream on each blender. The feeds A, B and C hold ${pc(DECL.feedQuality.A)}, ${pc(DECL.feedQuality.B)} and ${pc(DECL.feedQuality.C)} of `
      + `toluene, and the products X and Y may hold at most ${pc(DECL.limits["X.x_toluene"])} and ${pc(Y_LIMIT)}. Toluene is the limited quality. The `
      + "toluene that reaches a product from the pool is the pool quality q times the flow u sent on: a "
      + "bilinear term. Two blends can then be optimal, each in its own neighborhood. A local optimum is a point "
      + "that no nearby point improves; a global optimum is the best of all the points that the limits allow. One blend sends a pool rich "
      + "in the cheap, dirty feed to the product with the loose limit. The other sends a clean pool to the "
      + "product with the tight limit and fills the other product from the bypass. With q fixed, every "
      + "balance is linear in the flows and the problem is a linear program, whose local answer is its "
      + "best. The difficulty is the single unknown q.",
    formula: String.raw`\begin{aligned}
q\,(u_X + u_Y) &= z_A\,a + z_B\,b\\
q\,u_X + z_C\,c_X &\le \ell_X\,(u_X + c_X + k)
\end{aligned}`,
    where: [
      { sym: "q", means: "mole fraction of the limited component in the pool, an unknown" },
      { sym: "u_X, u_Y", means: "flows from the pool to the products X and Y", unit: "kmol/h" },
      { sym: "z_A, z_B, z_C", means: "mole fraction of the limited component in the feeds A, B and C, declared by the case" },
      { sym: "a, b", means: "flows of the two pool feeds", unit: "kmol/h" },
      { sym: "c_X", means: "flow of the bypass feed sent to the product X", unit: "kmol/h" },
      { sym: "\\ell_X", means: "limit on the mole fraction of the limited component in the product X" },
      { sym: "k", means: "flow of the named carrier stream of one blender", unit: "kmol/h" },
    ],
    note: "The product q u appears in both lines: a pool balance and a product limit. Haverly's 1978 paper is "
      + "cited for the type of problem only; the feeds, prices and limits are made up for this chapter.",
  },
  {
    n: 2,
    title: "Two starts, two certified answers",
    body: "Choupo solves the problem by sequential quadratic programming from two starting points. Both runs "
      + `converge and report that the {@kkt-conditions|optimality conditions} (KKT) hold. From ${CASE_ONE} (every `
      + `feed at 50 kmol/h, every split at one half) the run reaches ${g6(ONE.objective)} money per hour. The pool is made of `
      + `B alone, with a quality of ${pc(poolQuality(ONE))}, and all of it goes to Y. From ${CASE_TWO} (the pool made of A, with the `
      + `bypass sent to X) it reaches ${g6(TWO.objective)}, with a pool quality of ${pc(poolQuality(TWO))}, and X receives all it can take. The `
      + "profit of each is price times flow, summed over the five priced streams. Adding it up on this page "
      + `gives the objective of each run (${g6(profitByBalance(ONE))} and ${g6(profitByBalance(TWO))}). Each certificate is local: the multipliers have the `
      + "right sign, the {@active-constraint|active constraints} are complementary and the gradient of the Lagrangian is zero at "
      + "that point. Neither run says anything about the other, and one answer is several times better. The "
      + `multipliers of the first answer are prices that can be checked by hand: ${g4(unitPerKmolh(ONE.multipliers.find((m) => m.path === "Y.F")!.lambda))} money per kmol/h of the `
      + "demand of Y, which is the price of Y less the mean cost of its two feeds.",
    note: "The objective, the multipliers and the five optimality measures are those Choupo reports at the end "
      + "of each run.",
  },
  {
    n: 3,
    title: "Starts that stop, and the best of the runs that converge",
    defines: [
      { id: "multi-start", name: "Multi-start",
        terms: ["multi-start", "multi start", "multiple starts"] },
    ],
    body: "Running the same optimizer from several starting points is called multi-start. Two further starts "
      + `of ${CASE_ONE}, toward the X side with a little sent to Y, stop without converging, with this message: `
      + `"${STOP.reason}" After ${STOP.iterations} iteration and ${STOP.simulatorRuns} simulations the point is ${STOP.returnedPoint}. No objective is shown for a stopped `
      + "run, because the value reached violates a constraint. The best answer is taken over the runs that "
      + `converged: ${convergedStarts().length} of them here, the best with ${g6(INC.objective)}. No run says anything about points it did not visit.`,
    note: "Choupo reports the message of the stopped run, but not the sequence of steps that led to it.",
  },
  {
    n: 4,
    title: "The carrier stream and its measured effect",
    body: "A product that receives nothing is an empty stream, whose composition is undefined. Each "
      + `blender therefore receives a carrier stream of pure benzene, ${SHIPPED_CARRIER} kmol/h, so that every product is `
      + "defined at every step. The carrier is sold as part of the product it leaves in. Both starts were "
      + `run again with the carrier at ${CARRIER_SIZES.map((c) => g3(c)).join(", ")} kmol/h, and all ${CARRIER_SIZES.length * 2} runs converged. The objective changes only by `
      + "the revenue of the carrier (see the table). The bound of the later steps includes the same carrier.",
    note: "Without a carrier the profits are 800/3 and 40, by hand, and the next section runs that problem. The values in the table differ from these "
      + "by the revenue of the carrier.",
  },
  {
    n: 5,
    title: "The limits written in flows, and the answer that makes nothing",
    body: "There is another way out of the empty product. A limit on a mole fraction can be written as a balance: the toluene that enters "
      + "the product is at most the limit times the flow of the product. The two say the same for every real product, and an empty one "
      + `satisfies the balance, zero against zero. The case ${FLOW_CASE} is written that way, without a carrier. `
      + `It was run from ${FLOW_STARTS.length} starts. ${numberWord(flowCount("Y"))} end with the blend for Y, at ${g4(FLOW_HAND.Y.profit)} money per hour, and ${numberWord(flowCount("X")).toLowerCase()} with the blend for X, at `
      + `${g4(FLOW_HAND.X.profit)}. Both are the values worked out by hand. ${numberWord(flowCount("nothing"))} converge to a third answer: make nothing, earn nothing. `
      + "Choupo reports the optimality conditions there as well, and they do hold. In those starts each feed is shared in two halves, so both products "
      + `get the same blend, and it must meet the limit of Y. The cheapest such blend costs ${g4(FLOW_HAND.halvesCost)} per kmol and sells for ${g4(FLOW_HAND.halvesCost + FLOW_HAND.halvesMargin)} on average. `
      + "Every kmol loses money, so the best flow is zero. At zero flow the shares stop mattering, and nothing pushes them away from one half. "
      + "Only a move of the flows and the shares together finds the profit.",
    formula: String.raw`x_X \le \ell_X \quad\Longleftrightarrow\quad n_X - \ell_X\,F_X \le 0 \qquad (F_X > 0)`,
    where: [
      { sym: "x_X", means: "mole fraction of toluene in the product X, undefined when the product is empty" },
      { sym: "n_X", means: "flow of toluene in the product X", unit: "kmol/h" },
      { sym: "F_X", means: "flow of the product X", unit: "kmol/h" },
    ],
    note: `The first start of this chapter, every feed at 50 kmol/h and every split at one half, is among the ones that end at nothing. With limits on mole fractions it reached ${g6(ONE.objective)}. `
      + "The way a limit is written changes the path of the optimizer, not the best answer.",
  },
  {
    n: 6,
    title: "The envelope of one product",
    defines: [
      { id: "mccormick-envelope", name: "McCormick envelope",
        terms: ["McCormick envelope", "McCormick envelopes", "McCormick relaxation", "McCormick inequalities"] },
      { id: "convex-relaxation", name: "Convex relaxation",
        terms: ["convex relaxation", "convex relaxations"], not: ["continuous relaxation"] },
    ],
    body: "A McCormick envelope is a set of four linear inequalities that encloses a product of two variables "
      + "over a box. To bound a problem with a product w = q u, replace the product by the four inequalities "
      + "of McCormick (1976). They hold on a box with q between qL and qU and u between uL and uU. Each "
      + "comes from multiplying two non-negative distances to the box, for example (q - qL) and (u - uL). "
      + "Together the four planes enclose the surface w = q u from below and above. This is a convex "
      + "relaxation: every point with w = q u inside the box satisfies them, and so do some points where w "
      + `differs from q u. The pool quality ranges from ${pc(POOL_BOX.qLo)} to ${pc(POOL_BOX.qHi)} and the flow from 0 to ${g6(POOL_BOX.uHi)} kmol/h. At the `
      + `center of this box the envelope runs from ${g6(AT_CENTRE.lower)} to ${g6(AT_CENTRE.upper)}, while the product is ${g6(CENTRE.q * CENTRE.u)}. The envelope is `
      + "exact on the faces of the box and widest at its center. Halving the interval of q halves the width "
      + `at the center (${g4(ENV[0]!.width)}, ${g4(ENV[1]!.width)}, ${g4(ENV[2]!.width)}, down to ${g4(ENV[ENV.length - 1]!.width)} in the table), so a smaller box gives a tighter bound.`,
    formula: String.raw`\begin{aligned}
w &\ge q_L\,u + u_L\,q - q_L\,u_L & w &\ge q_U\,u + u_U\,q - q_U\,u_U\\
w &\le q_U\,u + u_L\,q - q_U\,u_L & w &\le q_L\,u + u_U\,q - q_L\,u_U
\end{aligned}`,
    where: [
      { sym: "w", means: "the new variable that stands for the product of q and u" },
      { sym: "q, u", means: "the two factors; q is the pool quality and u a flow from the pool" },
      { sym: "q_L, q_U", means: "lower and upper bound of q on the box" },
      { sym: "u_L, u_U", means: "lower and upper bound of u on the box", unit: "kmol/h" },
    ],
    derivation: [
      { step: "The product of two non-negative distances is non-negative: (q - qL)(u - uL) >= 0, and expanding gives the first lower inequality.", eq: String.raw`(q-q_L)(u-u_L)\ge 0\;\Rightarrow\; q\,u \ge q_L\,u + u_L\,q - q_L\,u_L` },
      { step: "The same for the two upper distances gives the second lower inequality.", eq: String.raw`(q_U-q)(u_U-u)\ge 0\;\Rightarrow\; q\,u \ge q_U\,u + u_U\,q - q_U\,u_U` },
      { step: "One lower and one upper distance, with the sign reversed, give the two upper inequalities.", eq: String.raw`(q_U-q)(u-u_L)\ge 0\;\Rightarrow\; q\,u \le q_U\,u + u_L\,q - q_U\,u_L` },
    ],
    note: "McCormick (1976) for the inequalities. The table is worked out on this page; it is not a simulation.",
  },
  {
    n: 7,
    title: "The relaxation of the whole instance bounds the profit from above",
    defines: [
      { id: "optimality-gap", name: "Optimality gap",
        terms: ["optimality gap", "gap between the bounds", "upper bound and lower bound"] },
    ],
    body: "Replace the two bilinear terms of the problem by their envelopes and keep every other balance, "
      + "limit and bound. The result is a linear program. The problem maximizes profit, and every feasible "
      + "blend also satisfies the relaxation. The optimum of the relaxation is therefore an upper bound on "
      + "the profit. Each converged Choupo run is a feasible blend, so it gives a lower bound. The "
      + "optimality gap is the upper bound less the lower bound. Over the whole range of pool quality the "
      + `relaxation gives ${g6(nodeBound(ROOT))} money per hour, against ${g6(INC.objective)} for the best run: a gap of ${g6(ROOT_GAP.absolute)}, or ${g4(ROOT_GAP.relative * 100)} % of the `
      + `run. The relaxed optimum is not a real blend. At its pool quality of ${pc(ROOT.qAtBound as number)}, the two products are `
      + `credited with toluene that no pool quality can deliver, by ${g4(ROOT.gapX as number)} and ${g4(ROOT.gapY as number)} kmol/h (w less q u). The `
      + "linear program is solved exactly, on this page, from the data of the case.",
    formula: String.raw`\bar\pi \;\ge\; \pi^{*} \;\ge\; \underline\pi\qquad\text{gap}=\bar\pi-\underline\pi`,
    where: [
      { sym: "\\bar\\pi", means: "the optimum of the relaxation, an upper bound of the profit", unit: "money/h" },
      { sym: "\\pi^{*}", means: "the best profit of the blend the case allows, unknown", unit: "money/h" },
      { sym: "\\underline\\pi", means: "the profit of the best converged engine run, a feasible blend", unit: "money/h" },
    ],
    note: "The relaxation rewrites the balances of the flowsheet as a linear program. Its two {@incumbent|incumbents} are "
      + "checked against the streams of the Choupo runs.",
  },
  {
    n: 8,
    title: "Branch and bound on the pool quality",
    defines: [
      { id: "branch-and-bound", name: "Branch and bound",
        terms: ["branch and bound", "branch-and-bound"] },
    ],
    body: "Branch and bound splits a range into parts, bounds the objective on each part and discards the "
      + `parts that cannot hold a better point. Split the range of q at its midpoint, ${pc(SPLIT)}, and relax each `
      + "half on its own box. A smaller box gives a tighter envelope, so the bound of a half can only fall. "
      + `The half ${intervalText(LEFT)} has the bound ${g6(nodeBound(LEFT))}, equal to the best run (${g6(INC.objective)}) within the `
      + `{@convergence-criterion|tolerance} of ${g3(RELAX.tolerance.relative * 100)} %. The half ${intervalText(RIGHT)} has the bound ${g6(nodeBound(RIGHT))}, the value of the `
      + `second run (${g6(TWO.objective)}), far below the best. A part whose bound is at most the best value plus the `
      + "tolerance cannot hold a better blend and is discarded; otherwise it is split again. Here both "
      + `halves are discarded after one split. The final upper bound is ${g6(RELAX.final.upperBound)} and the gap to the best run is `
      + `${g6(RELAX.final.gapAbsolute)}. The second answer lies in a discarded half: no blend there can reach the best run. The cost of `
      + "the method grows with the number of bilinear terms that are split, and the number of boxes can "
      + "double with each one.",
    formula: String.raw`\bar\pi_n \;\le\; \underline\pi + \varepsilon\,\underline\pi\quad\Rightarrow\quad\text{the node is closed}`,
    where: [
      { sym: "\\bar\\pi_n", means: "the optimum of the relaxation on the box of node n, a node being one box of the tree", unit: "money/h" },
      { sym: "n", means: "the index of a node of the tree" },
      { sym: "\\underline\\pi", means: "the profit of the best converged engine run", unit: "money/h" },
      { sym: "\\varepsilon", means: "the relative tolerance of the stopping rule" },
    ],
    note: "The tree is searched best bound first, splitting the interval in half, with one linear program "
      + "for each box. The calculation is done on this page.",
  },
  {
    n: 9,
    title: "What is certified, and by whom",
    body: "Three statements are made in this chapter, and each has its own source. Choupo states that each "
      + "converged run satisfies the KKT conditions: it is a {@local-optimum|local optimum} candidate. The "
      + `calculation on this page states that, in the relaxation, no blend with q from ${pc(POOL_BOX.qLo)} to ${pc(POOL_BOX.qHi)} `
      + `exceeds ${g6(RELAX.final.upperBound)} money per hour by more than the tolerance. Together they show that the better run is `
      + "the best blend, to within that gap. Choupo itself computes no bound and says nothing about points "
      + "it did not visit. A global optimizer is a method that computes such a bound until its stopping rule "
      + "is met; here that is done by hand on one example. The method is exact for this type of problem. Its "
      + "limit is the cost: each extra bilinear term doubles the boxes that may have to be examined.",
    note: "See the section 'What the end of a run certifies' of the chapter on {@integer-variable|integer decisions} for what the last line of a run claims.",
  },
];

export const GLOBAL_LIMITS: readonly LessonLimit[] = [
  { id: "relaxation-is-page-arithmetic", title: "The bounds are worked out on this page",
    body: "The relaxation table is worked out on this page from the prices, limits, feed qualities and "
      + "carriers of the case. Choupo computes no bound; its runs give the lower bounds only." },
  { id: "relaxation-restates-the-case", title: "The relaxation restates the balances",
    body: "The linear program is written from the inlets of the pool, the prices, the limits and the "
      + "carriers of the case. A change to the flowsheet elsewhere is not reflected in it." },
  { id: "one-instance", title: "A made-up example",
    body: "The numbers are made up for this chapter and are not those of a published example. Haverly (1978) "
      + "is cited for the type of problem only." },
  { id: "analogy", title: "Toluene stands for the limited quality",
    body: "A limit in mole per cent of toluene plays the part of a sulfur limit in a refinery blend. No "
      + "species here contains sulfur; the example only illustrates the method." },
  { id: "two-starts", title: "The bound is closed on the problem with the carrier",
    body: "The search is closed using the better of two converged runs of the problem with a carrier. The problem without it has the same "
      + "best blend, and a bound lower by the revenue of the carriers. A run that stopped is shown by its message and its starting point." },
  { id: "bisection", title: "Bisection at the midpoint",
    body: "The splitting rule is the simplest one, and a single split is enough for this example. Another "
      + "problem may need many levels, and the cost grows with the number of products of unknowns." },
];

// ---- the quiz: seven questions, keys computed from the rows --------------------------------------------------------------

/** The options with the key put at a position the question's number chooses, so the key is not always first. */
function place(right: string, wrong: readonly string[], at: number): { options: string[]; correct: number } {
  const options = [...wrong];
  options.splice(at % (wrong.length + 1), 0, right);
  return { options, correct: options.indexOf(right) };
}

/** The McCormick question: the upper bound on w at a point inside a box, the right option the smaller of the two upper rows. */
export const MC_QUESTION = (() => {
  const b: Box = { qLo: 0.01, qHi: 0.03, uLo: 0, uHi: 100 };
  const q = 0.02, u = 40;
  const rows = mccormick(b);
  const upper = rows.filter((r) => r.side === "upper").map((r) => r.at(q, u));
  const lower = rows.filter((r) => r.side === "lower").map((r) => r.at(q, u));
  return { b, q, u, upper: Math.min(...upper), otherUpper: Math.max(...upper), lower: Math.max(...lower), product: q * u };
})();

export const GLOBAL_QUIZ: readonly QuizQuestion[] = (() => {
  const mc = MC_QUESTION;
  const q3 = place(g4(mc.upper), [g4(mc.otherUpper), g4(mc.lower), g4(mc.product)], 2);
  const closed = closedNodes().map((n) => n.id);
  const open = nodes().filter((n) => !n.verdict.startsWith("closed") && n.verdict !== "branched").map((n) => n.id);
  const q4opts = nodes().filter((n) => n.depth > 0).map((n) => `Node ${n.id}, the pool quality from ${intervalText(n)}`);
  const lowerNode = nodes().filter((n) => n.depth > 0).reduce((a, b) => (nodeBound(b) < nodeBound(a) ? b : a));
  return [
    {
      id: "q-glob-bilinear",
      q: "Which term of the pooling instance makes the problem non-convex?",
      options: ["The pool quality times the flow sent on to a product", "The price of a product times its flow", "The sum of the three feed flows", "The demand limit on a product"],
      correct: 0,
      feedback: "The toluene that reaches a product from the pool is q times u, a product of two unknowns.  The price terms, the sums and the demand limits are linear in the flows.",
      steps: [1],
      origins: ["page"],
    },
    {
      id: "q-glob-fixed",
      q: "The pool quality is fixed at a value.  What kind of problem are the flows left with?",
      options: ["A linear program, whose local answer is its best", "A problem with several local optima still", "A problem whose bound is the optimality certificate", "An integer program"],
      correct: 0,
      feedback: "With q fixed, q u is a constant times a flow and every balance and limit is linear in the flows.",
      steps: [1, 6],
      origins: ["page"],
    },
    {
      id: "q-glob-mccormick",
      q: `On the box q between ${pc(mc.b.qLo)} and ${pc(mc.b.qHi)}, u between ${mc.b.uLo} and ${mc.b.uHi} kmol/h, what is the tightest upper bound on w = q u that the two upper McCormick inequalities give at q = ${pc(mc.q)}, u = ${mc.u} kmol/h?`,
      options: q3.options,
      correct: q3.correct,
      feedback: `The upper rows give ${g4(mc.upper)} and ${g4(mc.otherUpper)} (qU u + uL q - qU uL and qL u + uU q - qL uU); the tighter is the smaller, ${g4(mc.upper)}.  The product itself is ${g4(mc.product)} and the largest lower row is ${g4(mc.lower)}.`,
      steps: [6],
      origins: ["page"],
    },
    {
      id: "q-glob-nothing",
      q: "A run ends with every flow at zero, and the optimality conditions hold.  A better blend is known from another start.  How can both be true?",
      options: ["The run was stopped before it converged", "The conditions compare the answer with small moves only, and every small move from there loses money or changes nothing",
        "The better blend breaks a limit", "The conditions do not apply at zero flow"],
      correct: 1,
      feedback: "With the shares at one half every blend loses money, and with zero flow the shares do not matter.  Small moves therefore gain nothing, and the conditions look no farther.",
      steps: [5],
      origins: ["engine", "page"],
    },
    {
      id: "q-glob-closed",
      q: `The incumbent is ${g6(INC.objective)} and the tolerance ${g3(RELAX.tolerance.relative * 100)} % of it.  Which half of the root box has the lowest bound, and is therefore closed with the most to spare?`,
      options: [...q4opts, "Neither half: both have the same bound"],
      correct: nodes().filter((n) => n.depth > 0).indexOf(lowerNode),
      feedback: `Node ${lowerNode.id} has the bound ${g6(nodeBound(lowerNode))}, far below the incumbent.  A node whose bound is at most the incumbent plus the tolerance holds no better blend and is closed; the nodes closed here are ${closed.join(" and ")}${open.length ? ", and nodes " + open.join(", ") + " remain open" : ""}.`,
      steps: [8],
      origins: ["page"],
    },
    {
      id: "q-glob-two",
      q: "Two converged runs end at different objectives, each with a KKT certificate.  What do the two certificates prove?",
      options: [
        "Each point is a local optimum candidate; neither run says anything about the other",
        "The better run is the best blend of the instance",
        "The worse run is infeasible",
        "The gap between the two objectives is an upper bound",
      ],
      correct: 0,
      feedback: "A certificate is first order and local.  A bound that covers the whole range, such as the relaxation's, is what turns the better run into the best blend of the instance.",
      steps: [2, 9],
      origins: ["engine", "page"],
    },
    {
      id: "q-glob-cost",
      q: "What limits branch and bound on pool qualities as the instance grows?",
      options: ["The number of boxes grows with the number of bilinear terms that are branched on", "The step size of the optimizer", "The carrier stream's flow", "The price of the products"],
      correct: 0,
      feedback: "Each split of a variable doubles the boxes that may have to be examined, so the work grows with the number of bilinear terms that need branching.  The method stays exact; the cost is the limit.",
      steps: [8, 9],
      origins: ["page"],
    },
  ] as QuizQuestion[];
})();

// ---- the typed claims of the word "global" -------------------------------------------------------------------------------

/**
 * Every place the lesson uses the word "global" for a claim about the instance, typed with the author of the claim.  The test
 * holds that the engine is never the author, that an engine row's text carries no such word, and that a sentence of the lesson that
 * names the engine and the word together is a negation.
 */
export const GLOBAL_CLAIMS: readonly { author: "page" | "definition"; text: string }[] = [
  { author: "definition", text: "a global optimizer is a procedure that carries a bound to its stopping rule" },
  { author: "page", text: "the better engine run is the best blend of the instance to within the gap of the relaxation" },
];
