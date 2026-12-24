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
  minlpLesson -- the chapter `minlp`, "Integer decisions (MINLP)" (BACKLOG
  C1059; design docs/design/c1059-minlp-chapter.md).
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import {
  MINLP_TABLE as T, MT1_PAPER, P2_INPUT, enumerationAgainstMads, f3, halfTray, integerCosts, mt1Counts, mt1Facts, mt1Split,
  mt1Start, integerSearchFacts, mt1Visited, optim06BoxValues, problemSplit, stageBlock, thousands,
} from "./optimizersMinlpFacts.js";

const M1 = mt1Facts();
const MC = mt1Counts();
const MV = mt1Visited();
const MS = mt1Split();
const MSTART = mt1Start();
const IS = integerSearchFacts();
const HT = halfTray();
const EM = enumerationAgainstMads();
const BOX6 = optim06BoxValues();
const SB = { lo: stageBlock(Math.trunc(HT.written)), hi: stageBlock(Math.trunc(HT.written) + 1) };
const P2 = problemSplit();
const pct = (x: number, d: number): string => x.toFixed(d);

export const MINLP_TITLE = "Integer decisions (MINLP)";

export const MINLP_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What a mixed-integer nonlinear program is",
    defines: [
      { id: "mixed-integer-program", name: "Mixed-integer nonlinear program",
        terms: ["mixed-integer nonlinear program", "mixed-integer nonlinear program", "mixed-integer program", "MINLP"] },
      { id: "integer-variable", name: "Integer variable",
        terms: ["integer variable", "integer variables", "integer decision", "integer decisions"] },
    ],
    body: "A mixed-integer nonlinear program (MINLP) is an optimization whose decision vector holds two kinds of entries, continuous variables and integer variables, tied by nonlinear equations.  "
      + "A continuous entry, such as the reflux ratio or the distillate rate, moves by any amount, however small.  An integer entry, such as the number of stages or the feed stage, moves by whole units, and each of its values is a different set of equations.  "
      + "Four shipped cases of this chapter are of this class, and the table under this step splits each into its two kinds of decision and names the method the case declares.  "
      + `optim06 and optim07 pose the same problem: one integer, the stage count in a box of ${BOX6} values, beside one continuous variable, the reflux ratio.  `
      + `optim14, the column of 1993, has three integer decisions (the stage count and the stage of each of its two feeds) beside two continuous ones; as posed, its integer space holds ${thousands(MC.columns)} different columns, counted under the table.  `
      + `optim17 has two, the stage count and the feed stage, beside the reflux ratio: ${IS.combinations} combinations.`,
    formula: String.raw`\min_{x,\,y}\; f(x, y)\quad \text{subject to}\quad g(x, y) \le 0,\qquad x_{\mathrm{lo}} \le x \le x_{\mathrm{hi}},\qquad \text{every entry of } y \text{ a whole number}`,
    where: [
      { sym: "x", means: "the continuous decisions (a reflux ratio, a distillate rate)" },
      { sym: "y", means: "the integer decisions (a number of stages, a feed stage)" },
      { sym: "f", means: "the objective, a number the simulation returns" },
      { sym: "g", means: "the limits, written so that satisfied means at most zero" },
      { sym: "x_{\\mathrm{lo}}", means: "the lower edge of the box of the continuous decisions" },
      { sym: "x_{\\mathrm{hi}}", means: "the upper edge of that box" },
    ],
    note: "Theory Guide, 'Integer decisions: the problem class and what a run certifies'.  The class is named mixed because of the two kinds of variable and nonlinear because of the column's equations; with linear equations it would be a mixed-integer linear program.",
  },
  {
    n: 2,
    title: "Why half a tray cannot be simulated",
    body: "The integer of a column is a count of equations, and that is why it cannot be handed to a gradient.  A column of N stages is N copies of the block of one {@equilibrium-stage|equilibrium stage}: "
      + "the material balances, the equilibrium relations, the summations and the enthalpy balance.  "
      + `For the two components of optim06 one stage carries ${SB.lo.perStage} unknowns and as many equations, so ${Math.trunc(HT.written)} stages are a system of ${SB.lo.unknowns} equations and ${Math.trunc(HT.written) + 1} stages a system of ${SB.hi.unknowns}.  `
      + `The two are systems of different size, and ${HT.written} names neither.  A parameter inside the equations, such as the reflux ratio, can be moved by a small amount and the answer followed; the number of equations moves by whole blocks.  `
      + `The recorded run under this step writes nStages ${HT.written} into a copy of optim06: the engine reads the whole part of the count, builds a column of ${HT.nStages} stages and ends with exit code ${HT.exitCode}; ${HT.linesNamingTheCount} lines of its output name the fraction.  `
      + "The enumeration of the engine treats the count in the same spirit: each integer value is a new unit, built again from the case's dictionary, never a sized column altered afterwards.",
    formula: String.raw`n_{\mathrm{eq}}(N) = N\,(2c + 3)`,
    where: [
      { sym: "n_{\\mathrm{eq}}", means: "the number of equations, and of unknowns, of the stage blocks of one column" },
      { sym: "N", means: "the number of stages, a whole number" },
      { sym: "c", means: "the number of components" },
    ],
    derivation: [
      { step: "One stage holds c liquid fractions, c vapor fractions, a temperature, a liquid flow and a vapor flow.",
        eq: String.raw`c + c + 3 = 2c + 3` },
      { step: "It is closed by c material balances, c equilibrium relations, two summations and one enthalpy balance, the same number.",
        eq: String.raw`c + c + 2 + 1 = 2c + 3` },
    ],
    note: "The count per stage is the textbook count of the MESH equations, the page's arithmetic.  Choupo reads only the whole part of a stage count, without saying so: write stage counts as whole numbers.",
  },
  {
    n: 3,
    title: "A continuous stand-in: the relaxation",
    defines: [
      { id: "continuous-relaxation", name: "Continuous relaxation",
        terms: ["continuous relaxation", "relaxed problem"] },
    ],
    body: "A continuous relaxation replaces the integer by continuous variables of a larger, different problem whose integer corners are the real columns.  "
      + "It never simulates a fractional column of the original model: it simulates a superstructure with split streams, each of which could be built.  "
      + "The engine's relaxation is the superstructure of the earlier section on column design by relaxation: the reflux and each feed are spread over candidate stages by shares, and the relaxed stage count is the weighted sum given there.  "
      + `A fractional count can be computed by hand before any optimization.  optim14 starts with equal reflux shares on stages 1 to ${MC.refluxCandidates} of a ${MC.nSuperstructure}-stage superstructure, so its relaxed count at the start is ${pct(MSTART.activeStages, 1)}, `
      + `and with the reflux ratio the run lists as its start, ${MSTART.refluxStart}, the objective is ${pct(MSTART.objective, 1)}.  `
      + `A corner can be trusted because it is an ordinary column: the Theory Guide records that an eight-stage superstructure at an integer vertex equals the ordinary seven-stage column to the printed digits.  `
      + `Two of the shipped relaxations end on such a corner, with integral shares: optim15 on ${T.golden.optim15.nStages} stages with the feed on stage ${T.golden.optim15.feedStage}, and optim13 on ${T.golden.optim13.nStages} stages with the feed on stage ${T.golden.optim13.feedStage}.  `
      + `optim14 ends fractional, at ${M1.relaxed.nActive} active stages, and the next sections follow what the engine does from there.`,
    note: "Kraemer, Kossack and Marquardt (2009), superstructure (a); Theory Guide, 'The relaxed column design problem', paragraph 'Measured', for the corner identity.  The relaxed runs of optim15 and optim13 are executed in the page in the section on the engine's runs.",
  },
  {
    n: 4,
    title: "Searching several integer variables",
    defines: [
      { id: "integer-enumeration", name: "Exhaustive enumeration", terms: ["exhaustive enumeration", "integer enumeration"] },
      { id: "integer-neighbourhood", name: "Integer neighborhood",
        terms: ["integer neighborhood", "integer neighborhoods", "neighborhood of ordinary columns"] },
    ],
    body: "Exhaustive enumeration and the search of an integer neighborhood are the two ends of the choice: the first solves the continuous problem once for every combination of the integers, the second only for the combinations next to a point already in hand.  "
      + "Between them stand a relaxation followed by rounding to neighbors and a surrogate that rounds before each simulation; {@branch-and-bound|branch and bound} and outer approximation are the two families of the literature that carry bounds.  "
      + "The table under this step gives, for each family, what it evaluates, what it costs in simulations, what its end states and where the engine runs it.  "
      + `The cost separates them.  With p integer variables of ${BOX6} values each, the exhaustive product costs ${BOX6} to the power p inner optimizations: ${[1, 2, 3].map((p) => integerCosts(p, BOX6).product).join(", ")} for one, two and three variables.  `
      + `A neighborhood of radius one on the integer lattice has 3 to the power p, less one, neighbors: ${[1, 2, 3].map((p) => integerCosts(p, BOX6).neighbours).join(", ")}.  `
      + "With sqp, interiorPoint or nelderMead the engine makes either search over several integers, and each combination is one whole optimization of the continuous variables.  "
      + "It tries every combination when the case asks for it, or when the box holds at most 50.  Otherwise it moves to the best neighbor in steps that halve down to one, and at a step of one it also changes two integers at a time.  "
      + `optim17 shows both.  Its stage count from ${IS.stages.min} to ${IS.stages.max} and its feed stage from ${IS.feeds.min} to ${IS.feeds.max} make ${IS.combinations} combinations.  `
      + `The neighborhood search tried ${IS.near.subproblems} of them from ${IS.near.starts} starts, with ${thousands(IS.near.simulations)} simulations; the exhaustive search tried all ${IS.all.subproblems}, with ${thousands(IS.all.simulations)}, of which ${IS.all.byStatus.solved} were solved, ${IS.all.byStatus.infeasible} ended infeasible and ${IS.all.unknown} gave no state.  `
      + `Both end on the same design: ${IS.all.best.stages} stages, the feed on stage ${IS.all.best.feed}, R = ${IS.all.best.R.toFixed(4)}.  The agreement was measured on this column and is not a property of the search.  `
      + `On the one-integer problem both ends are in the stored results: one MADS run (optim07) ends on the same ${T.golden.optim07.nStages} stages as the enumeration (optim06), with a boil-up ${pct(EM.percentAbove, 3)} % above it.`,
    formula: String.raw`n_{\mathrm{product}} = v^{\,p},\qquad n_{\mathrm{neighbors}} = 3^{\,p} - 1`,
    where: [
      { sym: "n_{\\mathrm{product}}", means: "the number of inner optimizations of an exhaustive product" },
      { sym: "v", means: "the number of values of each integer variable" },
      { sym: "p", means: "the number of integer variables" },
      { sym: "n_{\\mathrm{neighbors}}", means: "the number of lattice points one unit away in at least one variable" },
    ],
    note: "Theory Guide, 'Several integer decisions', 'Integer decisions: the problem class and what a run certifies', 'The neighborhood of ordinary columns' and 'Bounds, integers, failures'.  The simulation counts of the enumeration and of MADS on this problem are in the recorded comparison cited in the section on the selection of a method.",
  },
  {
    n: 5,
    title: "The column of 1993: how much of the space was visited",
    body: `On MT1 the tight relaxed step converges to ${M1.relaxed.nActive} active stages.  That is no column, so the ordinary columns around it decide.  `
      + `The posed space first.  An ordinary column of N stages inside the ${MC.nSuperstructure}-stage superstructure has N - 2 admissible positions for each feed, for N from ${MC.stageCountMin} to ${MC.stageCountMax}, so the space holds ${thousands(MC.columns)} columns, the sum of the squares from 1 to ${MC.stageCountMax - 2}.  `
      + `The engine's rule around the fractional count gives the counts ${MV.counts.join(", ")}, each with three positions of each feed: ${MV.tuples} columns, two starts each.  `
      + `The run takes them in the order ${T.mt1Neighbourhood.order.join(", ")}.  Every column of ${MV.feasibleCounts.join(" and ")} stages that it ran meets the {@purity|purities}, and none of those of ${MV.infeasibleCounts.join(" and ")} stages does within the reflux limit of ${M1.refluxMax}.  `
      + `The engine then skips the ${MV.skipped} columns of ${MV.skippedCounts.join(" and ")} stages, on the assumption that a shorter column does no better; it prints that this is not a proof.  So ${MV.ran} columns were run, ${pct(MV.percentOfSpace, 2)} % of the space.  `
      + `The best has ${M1.nStages} stages, the least count found to meet the purities, with its feeds on stages ${M1.feedsFromTop.join(" and ")} from the top, which are ${M1.feedsFromBottom.join(" and ")} from the bottom; the paper has ${MT1_PAPER.feedsFromBottom.join(" and ")}.  `
      + `Its objective, the reflux ratio plus the stage count, is ${f3(M1.objectiveEngine)} as the engine counts and ${f3(M1.objectivePaperForm)} in the paper's form, ${pct(M1.percentBelowPaper, 1)} % below the paper's ${MT1_PAPER.objective}.  `
      + `This is an answer to the case's problem and not a better answer to the paper's: the case has one pressure where the paper has four.  The paper's design of ${MT1_PAPER.stages} stages, solved in the case's model, needs R = ${M1.paperDesign.R.toFixed(4)} and costs ${f3(M1.paperDesign.objectiveEngine)} as the engine counts.  Whether fewer than ${MT1_PAPER.stages} trays are feasible in the paper's own model is not determined.  `
      + `The distillate is no evidence either way: the two purities and the feeds fix it, ${f3(MS.byBalance.D)} kmol/h by the balance and ${f3(MS.goldenD)} in the case's stored result, so the whole search is over the stage count, the feed stages and the reflux ratio.`,
    formula: String.raw`D = F\,\frac{z - x_B}{x_D - x_B},\qquad n_{\mathrm{columns}} = \sum_{m=1}^{N_{\max} - 2} m^{2}`,
    where: [
      { sym: "D", means: "the distillate rate", unit: "kmol/h" },
      { sym: "F", means: "the sum of the feeds", unit: "kmol/h" },
      { sym: "z", means: "the mole fraction of the light component in the summed feeds" },
      { sym: "x_B", means: "the mole fraction of the light component in the bottoms, at its limit" },
      { sym: "x_D", means: "the mole fraction of the light component in the distillate, at its limit" },
      { sym: "n_{\\mathrm{columns}}", means: "the number of ordinary columns of the posed problem" },
      { sym: "N_{\\max}", means: "the number of stages of the superstructure" },
      { sym: "m", means: "the number of admissible positions of one feed, N - 2 for a column of N stages" },
    ],
    note: "The stored results are those of the earlier section on optim14.  Viswanathan and Grossmann (1993), Tables XV and XVI, for the paper's column.  The assumption behind the skipped counts is stated in Theory Guide, 'The neighborhood of ordinary columns'.",
  },
  {
    n: 6,
    title: "What the end of a run certifies",
    body: "A {@global-optimum|global optimum} and a {@local-optimum|local optimum} are different statements, and the end of a run makes one of three, in order of strength.  "
      + "The first, a global optimum, needs the whole integer space exhausted with each continuous subproblem solved to its own global optimum, or a bounding method on a convex problem.  A column's equations are nonconvex, "
      + "so the enumeration of optim06 states this much: the best of the local optima that the SQP found, one for each stage count, all of them on the table.  "
      + `The exhaustive search of optim17 states the same for the ${IS.combinations - IS.all.unknown} of its ${IS.combinations} combinations that gave a state.  `
      + "The second is a local optimum inside a declared integer neighborhood.  The neighborhood search states that no combination that differs by one in one or two integers is better.  MADS on an all-integer problem stops when a poll at its mesh floor of one fails, and one unit along each integer fails too; the column relaxation prints the best row of the columns that it ran.  "
      + "The integer search prints which of the two it proved, every combination or only the neighbors.  "
      + "The third is a feasible design with its balances closed and its replay identical to its table row, which every run of the engine checks, pass or fail.  "
      + `The relaxed value is a lower bound only when the relaxed problem was solved to its global optimum.  On MT1 the relaxed objective, ${f3(M1.relaxed.objective)}, lies below the ${f3(M1.objectiveEngine)} of the best column found, as a lower bound must.  `
      + "The run shows that the relaxed point is a local optimum and no more, so the gap between the two is printed and proves nothing; the engine prints that sentence itself.",
    note: "Theory Guide, 'Integer decisions: the problem class and what a run certifies'.  The {@kkt-conditions|KKT conditions} that each inner optimization reports, and the {@lagrange-multiplier|Lagrange multiplier} it prints, hold for the continuous variables at one integer value; they say nothing across integer values.",
  },
  {
    n: 7,
    title: "Recall, and what the integer answers are worth",
    body: "Four questions close the group, to be answered from memory before the answers are opened; two open problems follow, with worked solutions.  "
      + "The limits at the foot of the chapter state what every integer answer of the engine is: the best of what was visited, and the run says whether that was everything.",
  },
];

/** Step 23: the families of search, as the table draws them.  `cites` are ids of CITATIONS; the last two rows are literature. */
export interface IntegerFamily {
  id: string; family: string; evaluates: string; cost: string; certifies: string; engine: string;
  origin: "engine" | "reference"; cites: readonly string[];
}
export const INTEGER_FAMILIES: readonly IntegerFamily[] = [
  { id: "enumeration", family: "exhaustive enumeration", origin: "engine", cites: ["integer", "enumeration", "severalIntegers", "searchUpTo", "searchEvery"],
    evaluates: "every combination of the integers; the continuous variables optimized inside each",
    cost: "one whole inner optimization per combination: the product of the numbers of values",
    certifies: "the best of the inner optima found, with every row on the table",
    engine: "`integer;` on one variable with method sqp, interiorPoint or nelderMead: a new inner driver per value, the full table printed (optim06).  On several: integerSearch exhaustive, or auto up to enumerateUpTo combinations" },
  { id: "subproblems", family: "neighborhood search with the continuous problem solved at each point", origin: "engine", cites: ["severalIntegers", "searchNeighbours", "searchUnknown", "optim17"],
    evaluates: "the combinations around the best one in hand, in steps that halve down to one, then two integers at a time; several starts",
    cost: "one whole inner optimization per combination visited, within maxSubproblems",
    certifies: "no combination that differs by one in one or two integers is better: local",
    engine: "`integer;` on two or more variables with method sqp, interiorPoint or nelderMead: integerSearch neighborhood (optim17)" },
  { id: "neighbourhood", family: "direct search on the integer lattice", origin: "engine", cites: ["madsFloor", "madsAxial", "madsIntStop", "optim07"],
    evaluates: "poll points around the best point in hand, on a mesh whose floor is one for an integer",
    cost: "a few simulations per poll, whatever the size of the box",
    certifies: "a point whose last poll at the mesh floor failed, one unit along each integer included: local",
    engine: "method mads: any number of integer variables, mixed with continuous ones (optim07)" },
  { id: "relaxation", family: "relaxation, then rounding to neighbors", origin: "engine", cites: ["relaxLoose", "relaxTight", "relaxCounts", "relaxInadm", "relaxSkip"],
    evaluates: "one smooth relaxed problem, then the ordinary columns next to its answer",
    cost: "two relaxed solves and two starts for each neighboring column",
    certifies: "the best of the neighboring columns that ran; the relaxed optimum is local",
    engine: "method columnRelaxation: three or four stage counts around the relaxed count, each moving feed one stage either side (optim13, optim14, optim15)" },
  { id: "surrogate", family: "rounding inside a surrogate", origin: "engine", cites: ["bayesRound"],
    evaluates: "points proposed by a statistical model of the objective, the integer rounded before each simulation",
    cost: "a declared budget of simulations",
    certifies: "the best point simulated within the budget",
    engine: "method bayesian: an integer variable is rounded before every simulation" },
  { id: "bounding", family: "branch and bound; outer approximation", origin: "reference", cites: [],
    evaluates: "a tree of relaxed subproblems cut by bounds; or continuous subproblems alternated with a linear master problem",
    cost: "set by how soon the bounds close",
    certifies: "the global optimum on a convex problem, between a lower and an upper bound",
    engine: "reference: Viswanathan and Grossmann solved MT1 with outer approximation" },
];

/** Step 26: recall, answers on demand. */
export const MINLP_RECALL: readonly { q: string; a: string }[] = [
  { q: `What changes between a column of ${Math.trunc(HT.written)} stages and one of ${Math.trunc(HT.written) + 1}?`,
    a: `The number of equations: one more block of material balances, equilibrium relations, summations and enthalpy balance, ${SB.lo.unknowns} against ${SB.hi.unknowns} for two components.` },
  { q: "What is a relaxed reflux share of 0.5 on stages 1 and 2?",
    a: "A real column with split reflux: half the reflux enters at each of the two stages of a superstructure.  It is a different column from the original model, and no stage is halved." },
  { q: "Why is a best row on the edge of a neighborhood a warning?",
    a: "Nothing beyond the edge was tried, so the trend that led to the edge may continue past it.  The search has stopped where its list ended." },
  { q: "Which of the three statements does an `integer;` enumeration give?",
    a: "The first in form and the second in substance: every integer value was tried, and each inner optimum is the local one that the SQP found from its start." },
];

/** Step 26: two open problems, each with its worked solution (numbers by optimizersMinlpFacts). */
export const MINLP_PROBLEMS: readonly { id: string; title: string; statement: string; solution: readonly string[] }[] = [
  { id: "p1", title: "Cost of certainty on MT1",
    statement: `The posed integer space of MT1 holds ${thousands(MC.columns)} ordinary columns and the run solved ${MV.ran} of them.  Taking the cost of one continuous optimization as equal for every column (an assumption), `
      + "how many times more work is the exhaustive enumeration than that run?  Which three reductions would a designer try first?",
    solution: [
      `Two starts for each column in both, so the ratio of the work is the ratio of the counts: ${thousands(MC.columns)} / ${MV.ran} = ${Math.round(MV.timesTheNeighbourhood)}.`,
      `The assumption is a rough one.  In the recorded run the infeasible columns took ${thousands(MV.infeasibleSolves)} of the ${thousands(MV.columnSolves)} column solves.`,
      "First, bound the stage count from a shortcut estimate of the minimum number of stages, which removes most of the low counts.",
      "Second, move the two feeds together, which turns the square of the feed positions into a line.",
      "Third, stop going down at the first stage count that is infeasible at every feed position, as the engine does.  That is an assumption and is to be stated with the answer.",
    ] },
  { id: "p2", title: "Read the split before the search",
    statement: `A two-feed column takes ${P2_INPUT.feeds[0].F} and ${P2_INPUT.feeds[1].F} kmol/h with light-component fractions ${P2_INPUT.feeds[0].z.toFixed(2)} and ${P2_INPUT.feeds[1].z.toFixed(2)}; `
      + `the light component is to be at least ${P2_INPUT.xD} in the distillate and at most ${P2_INPUT.xB} in the bottoms.  What is the distillate rate, and which decisions remain for the optimizer?`,
    solution: [
      `Light component fed: ${P2_INPUT.feeds[0].F} x ${P2_INPUT.feeds[0].z.toFixed(2)} + ${P2_INPUT.feeds[1].F} x ${P2_INPUT.feeds[1].z.toFixed(2)} = ${P2.lightFed.toFixed(0)} kmol/h of ${P2.F}, so z = ${P2.z.toFixed(2)}.`,
      `With both limits active, D = ${P2.F} x (${P2.z.toFixed(2)} - ${P2_INPUT.xB}) / (${P2_INPUT.xD} - ${P2_INPUT.xB}) = ${P2.D.toFixed(2)} kmol/h and B = ${P2.B.toFixed(2)} kmol/h.`,
      "The split is fixed by the balance.  What remains is the stage count and the two feed stages, which are integer, and the reflux ratio, which is continuous.",
    ] },
];

export const MINLP_LIMITS: readonly LessonLimit[] = [
  { id: "minlp-local", title: "Every integer answer is the best of what was visited",
    body: "An exhaustive search visits every combination of the integers and keeps a local optimum of the continuous variables at each; the neighborhood search, MADS and the neighborhood of the relaxation visit a part of the integer space.  "
      + "A run of the engine states a feasible design, closed and replayed, and which of the two searches it made.  It never states that a better design is excluded in the part that it did not visit." },
  { id: "minlp-truncation", title: "A stage count written with a fraction",
    body: `Choupo reads only the whole part of a stage count: nStages ${HT.written} runs as ${HT.nStages} stages, in silence (the recorded run of the group on integer decisions). A stage count is to be written as a whole number.` },
  { id: "minlp-unknown", title: "A combination with no state",
    body: "A combination of integers whose every simulation failed has an unknown value, and an unknown value is not a bad one.  The integer search counts such combinations beside its claim, "
      + `and the claim covers only the others.  In the exhaustive run of optim17 ${IS.all.unknown} of the ${IS.combinations} combinations gave no state.  Of these, ${IS.feedOutside} put the feed on the last stage or below it, where a column cannot be built; the other ${IS.all.unknown - IS.feedOutside} are columns whose value is not known.` },
];

const options4 = (key: number, others: readonly number[]): { options: string[]; correct: number } => {
  const all = [...others, key].sort((a, b) => a - b).map(String);
  return { options: all, correct: all.indexOf(String(key)) };
};
const Q1 = options4(integerCosts(2, BOX6).product, [2 * BOX6, integerCosts(3, BOX6).neighbours, integerCosts(3, BOX6).product]);

export const MINLP_QUIZ: readonly QuizQuestion[] = [
  {
    id: "q-minlp-product",
    q: `A column case declares nStages from ${T.declared.optim06.nStagesMin} to ${T.declared.optim06.nStagesMax} and a feed stage over ${BOX6} values, both integer.  How many inner optimizations does an exhaustive product cost?`,
    options: Q1.options,
    correct: Q1.correct,
    feedback: `${BOX6} values of each: ${BOX6} x ${BOX6} = ${integerCosts(2, BOX6).product}.  ${2 * BOX6} is the sum, ${integerCosts(3, BOX6).neighbours} is the number of lattice neighbors of three variables and ${integerCosts(3, BOX6).product} is the product for three.`,
    steps: [4],
    origins: ["page"],
  },
  {
    id: "q-minlp-edge",
    q: `The MT1 run ends with ${M1.nStages} stages.  Of the stage counts ${MV.lowest} to ${MV.highest}, none of the columns run with ${MV.infeasibleCounts.join(", ")} stages met the purities and those of ${MV.skippedCounts.join(", ")} were skipped.  What does the run show about shorter columns?`,
    options: [
      `${M1.nStages} stages is the least possible count, proved by the relaxation`,
      `Nothing, because the best is on the edge of what was run`,
      `The columns tried with one stage less fail within the reflux limit; that ${MV.skippedCounts.join(", ")} stages fail too is an assumption`,
      `A column of ${MV.skippedCounts.join(", ")} stages was run and is infeasible`,
    ],
    correct: 2,
    feedback: `The ${MV.infeasibleCounts.join(", ")}-stage columns were run at nine feed positions and all were infeasible with the reflux ratio held at or below ${M1.refluxMax}.  The engine then skips the shorter ones and prints that this is an assumption, not a proof.`,
    steps: [5],
    origins: ["engine", "page", "reference"],
  },
  {
    id: "q-minlp-bound",
    q: `The relaxed objective of the MT1 run is ${f3(M1.relaxed.objective)} and the best ordinary column found has ${f3(M1.objectiveEngine)}.  What follows?`,
    options: [
      "The best column is within the gap of the global optimum",
      "The relaxed value has the sign of a lower bound, but it is one only if the relaxed problem was solved to its global optimum, which the run does not prove",
      "The best column is infeasible",
      "The relaxation is always above the integer optimum",
    ],
    correct: 1,
    feedback: "A relaxation solved to its global optimum lies at or below every ordinary column.  This one lies below the best column found, which agrees with a bound and does not prove one: the interior-point method found a local optimum of a nonconvex problem, and the engine prints that the relaxed value bounds nothing unless the relaxation found its global minimum.",
    steps: [6],
    origins: ["engine", "page"],
  },
  {
    id: "q-minlp-split",
    q: `The distillate rate of the engine's ${M1.nStages}-stage design and of the paper's ${MT1_PAPER.stages}-stage design agree.  Why?`,
    options: [
      "The two designs are the same column",
      "The optimizer found the paper's reflux ratio",
      "The distillate rate is an integer variable",
      `The two purities and the feeds fix the split, ${MS.byBalance.D.toFixed(2)} kmol/h; it says nothing about the stage count`,
    ],
    correct: 3,
    feedback: `Benzene fed is ${MS.byBalance.lightFed.toFixed(0)} kmol/h of ${MS.byBalance.F.toFixed(0)}; with both purities at their limits D = ${f3(MS.byBalance.D)} kmol/h whatever the stage count (stored result ${f3(MS.goldenD)}, paper ${MT1_PAPER.distillate_kmol_h}).`,
    steps: [5],
    origins: ["engine", "page", "reference"],
  },
  {
    id: "q-minlp-share",
    q: "What is a relaxed reflux share of 0.5 on stages 1 and 2?",
    options: [
      "A column with half a stage",
      "A real column with split reflux: half the reflux enters at each of the two stages of a superstructure",
      "An average of two simulations",
      "A numerical error of the interior-point method",
    ],
    correct: 1,
    feedback: "The relaxed problem is a larger, different column that could be built, with the reflux divided between two stages.  The original model with a fractional stage count is never simulated.",
    steps: [3],
    origins: ["page"],
  },
  {
    id: "q-minlp-whole-box",
    q: "Which run of the chapter can state that its answer is the best over the whole integer box it was given?",
    options: [
      "The enumeration of optim06, for the local optimum that the SQP found at each count",
      "The MADS run of optim07",
      "The relaxation of optim14",
      "All three",
    ],
    correct: 0,
    feedback: `The enumeration tries every count of its box.  MADS (optim07) and the relaxation's neighborhood visit a part: MADS ends at ${EM.vMads.toFixed(7)} kmol/s against the enumeration's ${EM.vEnumeration.toFixed(7)}, ${pct(EM.percentAbove, 3)} % above, on the same stage count.  optim17 as shipped tried ${IS.near.subproblems} of its ${IS.combinations} combinations and says that its answer is local.`,
    steps: [4, 6],
    origins: ["engine", "page"],
  },
];
