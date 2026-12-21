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
  CARRIER_SIZES, CASE_ONE, CASE_TWO, DECL, RELAX, RUNS_GENERATOR, RELAX_GENERATOR, SHIPPED_CARRIER, closedNodes, convergedStarts,
  envelopeAt, envelopeRows, g3, g4, g6, incumbent, intervalText, mccormick, nodeBound, nodes, poolQuality, profitByBalance, rootGap, rootNode,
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
const pc = (x: number): string => `${g4(x * 100)} %`;

export const GLOBAL_OPENING = "A refinery blends several feeds in a pool and sends the pool on to products with a limit on one quality.  "
  + "The quality of the pool is itself decided by the feeds, so the amount of the limited component that reaches a product is the product of two unknowns: the quality of the pool and the flow sent on.  "
  + "A problem with such a product is not convex, and a local optimiser can stop at different answers from different starts.  "
  + "The chapter follows one small instance of Choupo's own through two engine runs, each certified as a KKT point, and then builds on the page the bound that tells how far any feasible blend can be from the better one.  "
  + "The engine's runs are local and say so; the bound is the page's arithmetic on the numbers the case declares, labelled as such.";

export const GLOBAL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Why a blend has several local optima",
    defines: [
      { id: "pooling-problem", name: "Pooling problem",
        terms: ["pooling problem", "pooling problems"], not: ["pooling of samples"] },
      { id: "bilinear-term", name: "Bilinear term",
        terms: ["bilinear term", "bilinear terms", "bilinear constraint", "bilinear constraints"] },
    ],
    body: "In a pooling problem (class due to Haverly, 1978) feeds are blended in a pool, the pool's outflow is split among products, and each product carries a limit on the mole fraction of one component.  "
      + `The instance of ${CASE_ONE} has three feeds, one pool of the first two, a bypass of the third, two products and a carrier stream on each blender.  `
      + `The feeds A, B and C hold ${pc(DECL.feedQuality.A)}, ${pc(DECL.feedQuality.B)} and ${pc(DECL.feedQuality.C)} of toluene, the products X and Y may hold ${pc(DECL.limits["X.x_toluene"])} and ${pc(Y_LIMIT)}, and toluene plays the part of the quality that is limited.  `
      + "The toluene that reaches a product from the pool is the quality q of the pool times the flow u sent on: a bilinear term, a product of two unknowns.  "
      + "Two blends can then be optimal in their own neighbourhoods.  One sends a pool rich in the cheap, dirty feed to the product with the loose limit; the other sends a clean pool to the product with the tight limit and fills the loose one from the bypass.  "
      + "With the pool quality fixed, every balance is linear in the flows and the problem is a linear programme, whose local answer is its best; the difficulty is the single unknown q.",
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
    note: "The product q u appears in both lines: a pool balance and a product limit.  Haverly's 1978 paper is cited for the problem class only; the feeds, prices and limits are Choupo's own.",
  },
  {
    n: 2,
    title: "Two starts, two certified answers",
    body: `The engine's sequential quadratic programme, started from two points, ends twice in a converged state and prints for each the KKT certificate of the {@kkt-conditions|optimality conditions}.  `
      + `From ${CASE_ONE} (every feed at 50 kmol/h, every split at one half) the run reaches ${g6(ONE.objective)} money per hour with the pool made of B alone, a pool quality of ${pc(poolQuality(ONE))}, and all of it sent to Y.  `
      + `From ${CASE_TWO} (the pool of A and the bypass sent to X) it reaches ${g6(TWO.objective)}, a pool quality of ${pc(poolQuality(TWO))}, and X filled to its demand.  `
      + `The profit of each is the price times the flow summed over the five priced streams, and the page's sum equals the engine's objective (${g6(profitByBalance(ONE))} and ${g6(profitByBalance(TWO))}).  `
      + "Each certificate is LOCAL: it says that the multipliers have the right sign, that the active rows are complementary and that the gradient of the Lagrangian vanishes at that point.  "
      + "Neither run says anything about the other, and the better answer is better by a factor of several.  "
      + `The multipliers of the first answer are prices that can be checked by hand: ${g4(unitPerKmolh(ONE.multipliers.find((m) => m.path === "Y.F")!.lambda))} money per kmol/h of the demand of Y, the price of Y less the mean cost of the two feeds that make it.`,
    note: "The engine's result file carries no optimisation block, so the objective, the multipliers and the five certificate numbers are the printed lines of the runs, recorded in gui/src/case/poolingRuns.json by " + RUNS_GENERATOR + ".",
  },
  {
    n: 3,
    title: "Starts that stop, and the best of the runs that converge",
    defines: [
      { id: "multi-start", name: "Multi-start",
        terms: ["multi-start", "multi start", "multiple starts"] },
    ],
    body: `Running the same optimiser from several starts is multi-start.  Two further starts of ${CASE_ONE}, toward the X side with a sliver sent to Y, end in the engine's own sentence: "${STOP.reason}"  `
      + `After ${STOP.iterations} iteration and ${STOP.simulatorRuns} simulator runs the point is ${STOP.returnedPoint}.  A stopped run is shown as stopped, with no objective and no point, because the number printed as its best objective belongs to an iterate that violates a constraint.  `
      + `The best of N local runs is taken over the runs that converged: N is ${convergedStarts().length} here, the incumbent is ${g6(INC.objective)} and no run bounds what was not visited.`,
    note: "The sequence of working sets that cycles is not printed by the engine, so the page records the sentence and the start, not the path.",
  },
  {
    n: 4,
    title: "The carrier stream and its measured effect",
    body: `A product that receives nothing is an empty stream: its composition is undefined.  Each blender therefore carries a NAMED carrier of pure benzene, ${SHIPPED_CARRIER} kmol/h, an input of the case that keeps every product defined at every iterate.  `
      + `The carrier is priced as part of the product it leaves in.  Both starts were run again with the carrier at ${CARRIER_SIZES.map((c) => g3(c)).join(", ")} kmol/h, and every one of the ${CARRIER_SIZES.length * 2} runs converged with a certificate; the objective moves by the carrier's revenue and by nothing else (the table).  `
      + "The relaxation of the later steps carries the same carrier as a declared number.",
    note: "The pure problem without a carrier has the profits 800/3 and 40 by hand; the table's rows differ from them by the carrier's revenue.",
  },
  {
    n: 5,
    title: "The envelope of one product",
    defines: [
      { id: "mccormick-envelope", name: "McCormick envelope",
        terms: ["McCormick envelope", "McCormick envelopes", "McCormick relaxation", "McCormick inequalities"] },
      { id: "convex-relaxation", name: "Convex relaxation",
        terms: ["convex relaxation", "convex relaxations"], not: ["continuous relaxation"] },
    ],
    body: "A McCormick envelope is a set of four linear inequalities that encloses a product of two variables over a box.  To bound a problem with a product w = q u, replace the product by the four inequalities of McCormick (1976), valid on a box q between qL and qU, u between uL and uU.  "
      + "Each is the product of two non-negative distances to the box (q - qL, qU - q) and (u - uL, uU - u) written out, and together they enclose the surface w = q u from below and above by planes, a convex relaxation: every point that satisfies w = q u inside the box satisfies them, and some points that do not satisfy w = q u also do.  "
      + `For the pool quality on its declared range, ${pc(POOL_BOX.qLo)} to ${pc(POOL_BOX.qHi)}, and a flow from 0 to ${g6(POOL_BOX.uHi)} kmol/h, the envelope at the centre of the box runs from ${g6(AT_CENTRE.lower)} to ${g6(AT_CENTRE.upper)} where the product is ${g6(CENTRE.q * CENTRE.u)}.  `
      + `The envelope is exact on the faces of the box and widest at its centre; halving the interval of q halves the width at the centre (the table: ${g4(ENV[0]!.width)}, ${g4(ENV[1]!.width)}, ${g4(ENV[2]!.width)}, and on down to ${g4(ENV[ENV.length - 1]!.width)}), so a smaller box is a tighter bound.`,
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
    note: "McCormick (1976) for the inequalities.  The table is " + RELAX_GENERATOR + "'s: ARITHMETIC OF THE RELAXATION, not an engine run.",
  },
  {
    n: 6,
    title: "The relaxation of the whole instance bounds the profit from above",
    defines: [
      { id: "optimality-gap", name: "Optimality gap",
        terms: ["optimality gap", "gap between the bounds", "upper bound and lower bound"] },
    ],
    body: "Replace the two bilinear terms of the instance by their envelopes and keep every balance, limit and bound the case declares: the result is a linear programme.  "
      + "The case MAXIMISES, so every blend the case allows is also feasible for the relaxation, and the relaxation's optimum is an UPPER bound of the profit; each converged engine run is a feasible blend and therefore a LOWER bound.  The optimality gap is the upper bound less the lower bound.  "
      + `Over the whole range of the pool quality the relaxation reaches ${g6(nodeBound(ROOT))} money per hour, against the best engine run's ${g6(INC.objective)}: a gap of ${g6(ROOT_GAP.absolute)}, ${g4(ROOT_GAP.relative * 100)} % of the run.  `
      + `The relaxed optimum is not a blend: at its pool quality of ${pc(ROOT.qAtBound as number)} the two products are credited with toluene that no quality can deliver, by ${g4(ROOT.gapX as number)} and ${g4(ROOT.gapY as number)} kmol/h (w less q u).  `
      + "The linear programme is solved exactly in rational numbers, from the numbers the case declares, and recomputed by a second route in the test of the page.",
    formula: String.raw`\bar\pi \;\ge\; \pi^{*} \;\ge\; \underline\pi\qquad\text{gap}=\bar\pi-\underline\pi`,
    where: [
      { sym: "\\bar\\pi", means: "the optimum of the relaxation, an upper bound of the profit", unit: "money/h" },
      { sym: "\\pi^{*}", means: "the best profit of the blend the case allows, unknown", unit: "money/h" },
      { sym: "\\underline\\pi", means: "the profit of the best converged engine run, a feasible blend", unit: "money/h" },
    ],
    note: "The relaxed model restates the case's balances as a linear programme; its equivalence to the flowsheet is the page's reading of the case's dictionaries, held by the test through the engine's streams (every incumbent is a recorded engine row).",
  },
  {
    n: 7,
    title: "Branch and bound on the pool quality",
    defines: [
      { id: "branch-and-bound", name: "Branch and bound",
        terms: ["branch and bound", "branch-and-bound"] },
    ],
    body: `Branch and bound is a search that splits a range into parts, bounds the objective on each part and closes the parts that cannot hold a better point.  Split the interval of q at its midpoint, ${pc(SPLIT)}, and relax each half on its own box.  A smaller box is a tighter envelope, so the bound of a half can only fall.  `
      + `The half ${intervalText(LEFT)} has the bound ${g6(nodeBound(LEFT))}, equal to the best engine run's ${g6(INC.objective)} within the stopping {@convergence-criterion|tolerance} of ${g3(RELAX.tolerance.relative * 100)} % of the incumbent, and the half ${intervalText(RIGHT)} has ${g6(nodeBound(RIGHT))}, which is the second run's ${g6(TWO.objective)}, far below the incumbent.  `
      + "A node whose bound is at most the incumbent plus the tolerance cannot hold a better blend and is closed; a node whose bound is higher is split again.  "
      + `Here both halves close after one split, so the final upper bound is ${g6(RELAX.final.upperBound)} and the gap to the incumbent is ${g6(RELAX.final.gapAbsolute)}.  `
      + "The second answer is inside a closed node: no feasible blend of its half of the range can reach the incumbent.  The cost of the method grows with the number of bilinear terms that are branched on, up to a number of boxes that doubles with each one.",
    formula: String.raw`\bar\pi_n \;\le\; \underline\pi + \varepsilon\,\underline\pi\quad\Rightarrow\quad\text{the node is closed}`,
    where: [
      { sym: "\\bar\\pi_n", means: "the optimum of the relaxation on the box of node n, a node being one box of the tree", unit: "money/h" },
      { sym: "n", means: "the index of a node of the tree" },
      { sym: "\\underline\\pi", means: "the profit of the best converged engine run", unit: "money/h" },
      { sym: "\\varepsilon", means: "the relative tolerance of the stopping rule, declared by the generator" },
    ],
    note: "The tree is generated by " + RELAX_GENERATOR + ": best bound first, bisection of the interval, one exact linear programme per node.",
  },
  {
    n: 8,
    title: "What is certified, and by whom",
    body: "Three statements are made on this page and each has its own author.  The ENGINE states that each converged run is a KKT point: a {@local-optimum|local optimum} candidate with multipliers of the right sign.  "
      + `The PAGE's arithmetic states that, in the relaxed model of the instance, no blend of the range ${pc(POOL_BOX.qLo)} to ${pc(POOL_BOX.qHi)} exceeds ${g6(RELAX.final.upperBound)} money per hour by more than the tolerance.  `
      + "Taken together they say that the better engine run is the best blend of the instance to within that gap.  The engine itself bounds nothing from below or above and states nothing about points it did not visit; "
      + "a global optimiser is a procedure that carries such a bound to its stopping rule, and this page carries it by hand on one instance.  The method is exact for this problem class, and its cost is the limit: one more bilinear term doubles the boxes that may have to be examined.",
    note: "See the step 'What the end of a run certifies' of the optimisation chapter for what the engine's own status line claims.",
  },
];

export const GLOBAL_LIMITS: readonly LessonLimit[] = [
  { id: "relaxation-is-page-arithmetic", title: "The bounds are the page's arithmetic",
    body: `The relaxation table is mathematics on the numbers the case declares (prices, limits, feed qualities, carriers), computed by ${RELAX_GENERATOR} and recomputed by a second route in the test of the page.  No engine run produces a bound; the engine's rows are the lower bounds only.` },
  { id: "relaxation-restates-the-case", title: "The relaxed model restates the case's balances",
    body: "The linear programme is written from the case's dictionaries (the pool's inlets, the prices, the limits, the carriers).  A change of the flowsheet that the generator does not read would leave the table describing the old instance; the generator asserts the pool's inlets and the feed bounds it relies on." },
  { id: "one-instance", title: "One instance of the page's own",
    body: "The numbers are those of optim18 and optim19, not of a published instance.  Haverly (1978) is cited for the class of problem; the chapter uses none of his numbers." },
  { id: "analogy", title: "Toluene stands for the limited quality",
    body: "A limit in mole per cent of toluene is the part a limit on sulfur plays in a refinery blend.  No species of the case is sulfur, and the instance is a teaching exhibit of the method." },
  { id: "two-starts", title: "Two converged runs and two stopped ones",
    body: "The tree is closed by the better of two converged runs.  The two stopped starts end in the active-set programme's sentence; the page records the sentence and the start, and the path of the working sets is the engine's to print." },
  { id: "bisection", title: "Bisection at the midpoint",
    body: "The branching rule is the simplest one, and the tree of one split is a property of this instance; another instance may need many levels, and the cost grows with the number of products of unknowns that are branched on." },
];

// ---- the quiz: six questions, keys computed from the rows --------------------------------------------------------------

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
      options: ["A linear programme, whose local answer is its best", "A problem with several local optima still", "A problem whose bound is the engine's certificate", "An integer programme"],
      correct: 0,
      feedback: "With q fixed, q u is a constant times a flow and every balance and limit is linear in the flows.",
      steps: [1, 5],
      origins: ["page"],
    },
    {
      id: "q-glob-mccormick",
      q: `On the box q between ${pc(mc.b.qLo)} and ${pc(mc.b.qHi)}, u between ${mc.b.uLo} and ${mc.b.uHi} kmol/h, what is the tightest upper bound on w = q u that the two upper McCormick inequalities give at q = ${pc(mc.q)}, u = ${mc.u} kmol/h?`,
      options: q3.options,
      correct: q3.correct,
      feedback: `The upper rows give ${g4(mc.upper)} and ${g4(mc.otherUpper)} (qU u + uL q - qU uL and qL u + uU q - qL uU); the tighter is the smaller, ${g4(mc.upper)}.  The product itself is ${g4(mc.product)} and the largest lower row is ${g4(mc.lower)}.`,
      steps: [5],
      origins: ["page"],
    },
    {
      id: "q-glob-closed",
      q: `The incumbent is ${g6(INC.objective)} and the tolerance ${g3(RELAX.tolerance.relative * 100)} % of it.  Which half of the root box has the lowest bound, and is therefore closed with the most to spare?`,
      options: [...q4opts, "Neither half: both have the same bound"],
      correct: nodes().filter((n) => n.depth > 0).indexOf(lowerNode),
      feedback: `Node ${lowerNode.id} has the bound ${g6(nodeBound(lowerNode))}, far below the incumbent.  A node whose bound is at most the incumbent plus the tolerance holds no better blend and is closed; the nodes closed here are ${closed.join(" and ")}${open.length ? ", and nodes " + open.join(", ") + " remain open" : ""}.`,
      steps: [7],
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
      steps: [2, 8],
      origins: ["engine", "page"],
    },
    {
      id: "q-glob-cost",
      q: "What limits branch and bound on pool qualities as the instance grows?",
      options: ["The number of boxes grows with the number of bilinear terms that are branched on", "The engine's step size", "The carrier stream's flow", "The price of the products"],
      correct: 0,
      feedback: "Each split of a variable doubles the boxes that may have to be examined, so the work grows with the number of bilinear terms that need branching.  The method stays exact; the cost is the limit.",
      steps: [7, 8],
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
  { author: "definition", text: "a global optimiser is a procedure that carries a bound to its stopping rule" },
  { author: "page", text: "the better engine run is the best blend of the instance to within the gap of the relaxation" },
];
