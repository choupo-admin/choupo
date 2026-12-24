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
  minlpLesson -- the chapter `minlp`, "Integer decisions (MINLP)" (BACKLOG
  C1059; design docs/design/c1059-minlp-chapter.md).

  Sections 1 to 6 are worked by the page's own arithmetic (minlpMath.ts) on
  declared teaching inputs.  Sections 7 to 9 read recorded engine runs and one
  paper through optimizersMinlpFacts.ts.  The prose prints their results; the
  literals of the equations are held to them by tests/minlp.test.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import {
  EVAPORATOR as EV, HALL_BOX, REACTORS as RX, RECOVERY as RU, breakEven, evaporatorBest, evaporatorCost, evaporatorRelaxed, fixedCharge, listAll, lp2,
  outerApproximation, reactors, roundings, smallestM, steamAtOne, steamOf, tangentAt, tree, type Listed, type TreeNode,
} from "./minlpMath.js";
import {
  MINLP_TABLE as T, MT1_PAPER, P2_INPUT, enumerationAgainstMads, f3, halfTray, integerCosts, integerSearchFacts, mt1Counts, mt1Facts, mt1Split,
  mt1Visited, optim06BoxValues, problemSplit, stageBlock, thousands,
} from "./optimizersMinlpFacts.js";

// ---- the page's arithmetic, once ------------------------------------------------------------------------------------

const pct = (x: number, d: number): string => x.toFixed(d);
/** At most four significant digits, no trailing zeros. */
export const g4 = (v: number): string => String(Number(v.toPrecision(4)));
/** A whole or fractional pair as the text writes it. */
export const pair = (x: readonly [number, number]): string => `(${g4(x[0])}, ${g4(x[1])})`;
const of = (q: Listed): string => `(${q.x1}, ${q.x2})`;

/** Section 1, 3 and 4: the reactors. */
export const HALL = reactors();
export const HALL_LIST = listAll(HALL);
export const HALL_RELAXED = lp2(HALL)!;
export const HALL_ROUND = roundings(HALL);
export const HALL_TREE = tree(HALL);
export const HALL_BEST = HALL_LIST.feasible[0]!;
/** The rounding that meets both limits, and the one that stands nearest to the relaxed answer. */
export const HALL_STANDS = HALL_ROUND.find((q) => q.ok)!;
export const HALL_NEAREST = HALL_ROUND[0]!;
const NODE = HALL_TREE.nodes;
const N = (n: number): TreeNode => NODE[n - 1]!;
const zOf = (q: TreeNode): string => g4(q.answer!.z);

/** Section 5: the cost of the relaxed problem at the demand of the example. */
export const DEMAND = 30, DEMAND_LOW = 15;
export const M_CHOICES = [30, 40, 100, 400, 1000] as const;
const FC = (D: number, M: number) => fixedCharge(D, M);
const TIGHT = smallestM(DEMAND), LOOSE = M_CHOICES[M_CHOICES.length - 1]!;

/** Section 6: the evaporator. */
export const EFF_BEST = evaporatorBest();
export const EFF_RELAXED = evaporatorRelaxed();
export const EFF_START = 2;
export const EFF_OA = outerApproximation(EFF_START);
const OA = (k: number) => EFF_OA[k - 1]!;
const EFF_LO = evaporatorRelaxed(EV.nMin, Math.floor(EFF_RELAXED.N)), EFF_HI = evaporatorRelaxed(Math.ceil(EFF_RELAXED.N), EV.nMax);

// ---- the recorded runs, once ----------------------------------------------------------------------------------------

const M1 = mt1Facts(), MC = mt1Counts(), MV = mt1Visited(), MS = mt1Split(), IS = integerSearchFacts(), HT = halfTray(), EM = enumerationAgainstMads();
const BOX6 = optim06BoxValues(), P2 = problemSplit();
const SB = { lo: stageBlock(Math.trunc(HT.written)), hi: stageBlock(Math.trunc(HT.written) + 1) };
const WALK = T.integerSearch.neighbourhood.rows as readonly { stages: number; feed: number; status: string; objective: number | null }[];
/** The three marks of the first start of the recorded walk: its first pair, the best after the long steps, the answer. */
const walkAt = (stages: number, feed: number): number => WALK.find((r) => r.stages === stages && r.feed === feed)!.objective!;
const FIRST = WALK[0]!, LEAP = { stages: IS.near.best.stages, feed: FIRST.feed };
const BESIDE = IS.around.length - 1;
const SHARE = 100 * IS.near.subproblems / IS.combinations, SAVED = 100 * IS.near.simulations / IS.all.simulations;

/** The unnumbered last section, for the recall questions and the problems. */
export const PROBLEMS_TITLE = "Recall questions and worked problems";
export const MINLP_TITLE = "Integer decisions (MINLP)";

export const MINLP_OPENING = "How many reactors, how many stages, build the unit or do without it: some design decisions are whole numbers.  An optimizer that moves in small steps cannot take them, and rounding its answer can fail.  "
  + "This chapter first solves three small problems completely by hand: two sizes of reactor, a recovery unit that may or may not be built, and the number of effects of an evaporator.  It then reads the recorded runs of two distillation columns.  "
  + "By the end a reader can compute a bound, work a search tree, write a yes-or-no decision as a limit, and say what the last line of a run proves.";

export const MINLP_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A whole number of reactors: where rounding fails",
    body: `A batch plant must make at least ${RX.demand} t/day.  Reactors come in two sizes, and the hall has ${RX.bays} bays.  A large reactor makes ${RX.large.capacity} t/day, costs ${RX.large.price} M EUR and takes ${RX.large.bays} bays.  `
      + `A small one makes ${RX.small.capacity} t/day, costs ${RX.small.price} M EUR and takes ${RX.small.bays} bay.  How many of each, at the least price?\n\n`
      + `Leave out, for a moment, that reactors come whole.  The cheapest mix then stands where the two limits cross: ${g4(HALL_RELAXED.x[0])} large and ${g4(HALL_RELAXED.x[1])} small, for ${g4(HALL_RELAXED.z)} M EUR.  The natural next move is to round.  `
      + `The nearest whole mix, ${HALL_NEAREST.x1} large and ${HALL_NEAREST.x2} small, makes only ${HALL_NEAREST.capacity} t/day.  Four whole mixes stand around the fractional answer, and one alone meets both limits: ${HALL_STANDS.x1} large and ${HALL_STANDS.x2} small, for ${HALL_STANDS.z} M EUR.\n\n`
      + `Now list every mix.  The hall allows 0 to ${HALL_BOX.x1} large and 0 to ${HALL_BOX.x2} small reactors, which is ${HALL_LIST.points.length} mixes, and ${HALL_LIST.feasible.length} of them meet both limits.  The least price is ${HALL_BEST.z} M EUR, at three large and three small.  `
      + "Rounding never looks there: that mix stands one step outside the four neighbors.\n\n"
      + `A list works for ${HALL_LIST.points.length} mixes.  Ten decisions of ten values each make ${thousands(integerCosts(10, 10).product)} combinations, and the next three sections find the best one without visiting them all.`,
    formula: String.raw`\begin{gathered}\min\; z = 5\,x_1 + 4\,x_2 \\ 4\,x_1 + 3\,x_2 \ge 21,\qquad 3\,x_1 + x_2 \le 14,\qquad x_1,\,x_2 = 0, 1, 2, \dots\end{gathered}`,
    where: [
      { sym: "z", means: "the price of the reactors", unit: "M EUR" },
      { sym: "x_1", means: "the number of large reactors, a whole number" },
      { sym: "x_2", means: "the number of small reactors, a whole number" },
    ],
    derivation: [
      { step: "The fractional answer: write both limits as equalities, and take three times the hall limit from the capacity limit.",
        eq: String.raw`(4 - 9)\,x_1 = 21 - 42 \;\Rightarrow\; x_1 = 4.2,\quad x_2 = 14 - 3\,(4.2) = 1.4` },
    ],
    note: "The capacities, prices and bays are inputs declared for this example.  The first limit is the capacity, the second the hall.",
  },
  {
    n: 2,
    title: "Mixed-integer nonlinear program: the kinds of decision",
    defines: [
      { id: "mixed-integer-program", name: "Mixed-integer nonlinear program",
        terms: ["mixed-integer nonlinear program", "mixed-integer nonlinear program", "mixed-integer program", "MINLP"] },
      { id: "integer-variable", name: "Integer variable",
        terms: ["integer variable", "integer variables", "integer decision", "integer decisions"] },
    ],
    body: "A mixed-integer nonlinear program (MINLP) is an optimization that holds two kinds of decision, tied by equations that may be curved.  A continuous decision, such as a reflux ratio or a flow, moves by any amount, however small.  "
      + "An integer variable moves by whole units.  When every equation is a straight line, as with the two reactors, the problem is a mixed-integer linear program.\n\n"
      + "Integer decisions come in three kinds.  A count: reactors, effects of an evaporator, stages of a column.  A position: the stage where the feed enters.  A yes or no: a unit is built or it is not.\n\n"
      + "Why can a column not have 12.5 stages, if a reflux ratio can be 2.5?  Because each value of the count is a different set of equations.  A column of N stages is N copies of the equations of one {@equilibrium-stage|equilibrium stage}.  "
      + `For two components one stage brings ${SB.lo.perStage} unknowns and ${SB.lo.perStage} equations, so ${Math.trunc(HT.written)} stages are a system of ${SB.lo.unknowns} equations and ${Math.trunc(HT.written) + 1} stages one of ${SB.hi.unknowns}.  Between ${SB.lo.unknowns} and ${SB.hi.unknowns} there is nothing to solve.\n\n`
      + `What happens if a case asks for it anyway?  A copy of optim06 was written with ${HT.written} stages and run.  Choupo read the whole part of the number, simulated ${HT.nStages} stages and ended normally, and no line of its output mentions the fraction.  A stage count is to be written as a whole number.`,
    formula: String.raw`\min_{x,\,y}\; f(x, y)\quad \text{subject to}\quad g(x, y) \le 0,\qquad x \text{ continuous},\quad y \text{ whole numbers}`,
    where: [
      { sym: "x", means: "the continuous decisions (a reflux ratio, a flow)" },
      { sym: "y", means: "the integer decisions (a number of stages, a feed stage, build or not)" },
      { sym: "f", means: "the cost, or any number to be made as small as possible" },
      { sym: "g", means: "the limits, written so that satisfied means at most zero" },
      { sym: "c", means: "the number of components" },
      { sym: "N", means: "the number of stages of a column" },
      { sym: "n_{\\mathrm{eq}}", means: "the number of equations of a column, and of its unknowns" },
    ],
    derivation: [
      { step: "The unknowns of one stage: c liquid fractions, c vapor fractions, a temperature, a liquid flow and a vapor flow.",
        eq: String.raw`c + c + 3 = 2c + 3` },
      { step: "Its equations: c material balances, c equilibrium relations, two summations and one enthalpy balance, the same number.",
        eq: String.raw`c + c + 2 + 1 = 2c + 3` },
      { step: "A column repeats them once per stage.", eq: String.raw`n_{\mathrm{eq}} = N\,(2c + 3)` },
    ],
    note: "Theory Guide, 'Integer decisions: the problem class and what a run certifies'.",
  },
  {
    n: 3,
    title: "The relaxed problem gives a bound",
    defines: [
      { id: "continuous-relaxation", name: "Continuous relaxation", terms: ["continuous relaxation", "relaxed problem"] },
    ],
    body: "A continuous relaxation is the same problem with the word whole taken away.  Every whole-number design is still allowed, and many fractional ones are allowed with it.  The least cost over a larger set cannot be higher.  "
      + "So the cost of the relaxed problem is a floor: no whole-number design that meets the limits costs less.  From the other side, any whole-number design that meets the limits is a ceiling: the best one costs that much or less.\n\n"
      + `For the reactors the floor is ${g4(HALL_RELAXED.z)} and the ceiling is ${HALL_STANDS.z}, the rounding ${of(HALL_STANDS)}.  Every price here is a whole number of M EUR, so the best design costs ${HALL_BEST.z} or ${HALL_STANDS.z}.  One small calculation and one rounding have left two possible prices.  `
      + `The distance between floor and ceiling, ${g4(HALL_STANDS.z - HALL_RELAXED.z)} M EUR here, is the {@optimality-gap|optimality gap}.\n\n`
      + `The floor also judges a design that looks too good.  The mix ${of(HALL_NEAREST)} costs ${HALL_NEAREST.z}, below the floor.  It must break a limit, and that is known before its capacity is counted.\n\n`
      + "The floor holds on one condition: the relaxed problem must be solved to its {@global-optimum|global minimum}.  With straight lines this is certain.  It is also certain for a convex problem, which has a single valley.  For a distillation column it is not known, and the section on what a run certifies comes back to it.",
    formula: String.raw`z_R \;\le\; z^{*} \;\le\; z_F`,
    where: [
      { sym: "z_R", means: "the least cost of the relaxed problem, the lower bound (the floor)" },
      { sym: "z^{*}", means: "the least cost over the whole-number designs, the number sought" },
      { sym: "z_F", means: "the cost of any whole-number design that meets the limits, the upper bound (the ceiling)" },
    ],
    note: "For a maximum the two sides change places: the relaxed value is a ceiling.  The chapter on {@local-optimum|local optima} bounds a profit that way, with a {@convex-relaxation|convex relaxation} of a curved limit.",
  },
  {
    n: 4,
    title: "Branch and bound by hand",
    defines: [
      { id: "incumbent", name: "Incumbent", terms: ["incumbent design", "best design in hand"] },
    ],
    body: `{@branch-and-bound|Branch and bound} finds the best whole design and proves it, without a list.  It starts from the relaxed answer, ${pair(HALL_RELAXED.x)}.  A whole number of small reactors is at most 1 or at least 2.  So the problem is split in two, one half with each limit.  `
      + "The strip between 1 and 2 disappears, and nothing is lost, because no whole design stands in it.  Each half, called a node, is again a relaxed problem with its own floor.\n\n"
      + "A node is closed, and never opened again, in three cases.  First, it is empty: no point meets its limits.  Second, its relaxed answer is whole: nothing in that half is cheaper.  Third, its floor is not below the cost of the incumbent.  "
      + "The incumbent is the best design in hand: the cheapest whole design found so far.  A node whose floor is as high cannot hold a cheaper one.\n\n"
      + "Two rules fix the order here.  The open node with the lowest floor goes first.  The split is made on the count whose fraction is nearest one half.\n\n"
      + `Five nodes solve the reactors.  The answer is ${HALL_BEST.x1} large and ${HALL_BEST.x2} small for ${HALL_BEST.z} M EUR, and it is proved: every other part of the region is empty or costs at least ${zOf(N(5))}.  On the way down the floor only rises, ${zOf(N(1))}, ${zOf(N(3))}, ${zOf(N(4))}, since one more limit can never lower a minimum.`,
    formula: String.raw`\text{close the node when}\quad z_R(\text{node}) \;\ge\; z_{\mathrm{inc}}`,
    where: [
      { sym: "z_{\\mathrm{inc}}", means: "the cost of the incumbent, the cheapest whole design found so far" },
    ],
    derivation: [
      { step: `Node 2, with at most 1 small reactor, is empty.  Three times the capacity limit less four times the hall limit removes the large reactors, and leaves more than 1 small one in every relaxed design.`,
        eq: String.raw`3\,(4x_1 + 3x_2) - 4\,(3x_1 + x_2) \ge 63 - 56 \;\Rightarrow\; 5\,x_2 \ge 7 \;\Rightarrow\; x_2 \ge 1.4` },
      { step: "Node 3, with at least 2 small reactors: the capacity limit gives the large ones.",
        eq: String.raw`x_2 = 2:\quad x_1 = \frac{21 - 6}{4} = 3.75,\qquad z = 5\,(3.75) + 8 = 26.75` },
      { step: "Node 4 adds at most 3 large reactors, and the answer is whole.",
        eq: String.raw`x_1 = 3:\quad x_2 = \frac{21 - 12}{3} = 3,\qquad z = 15 + 12 = 27` },
      { step: "Node 5 adds at least 4 large reactors.  With 2 small ones the capacity is already 22 t/day.",
        eq: String.raw`x_1 = 4,\; x_2 = 2:\quad z = 20 + 8 = 28 \ge 27` },
    ],
    note: "Land and Doig (1960) and Dakin (1965) gave the method for linear programs.  In the chapter on local optima the split falls on a continuous variable, where both halves keep the dividing point; here a whole strip is dropped.  Bound and close are the same.",
  },
  {
    n: 5,
    title: "Yes-or-no decisions: the binary variable and the big-M limit",
    defines: [
      { id: "binary-variable", name: "Binary variable", terms: ["binary variable", "binary variables", "0-1 variable"] },
      { id: "fixed-charge", name: "Fixed charge", terms: ["fixed charge", "fixed charges"] },
      { id: "big-m-constraint", name: "Big-M limit", terms: ["big-M limit", "big-M constraint", "big-M"] },
    ],
    body: "Build the unit, or do without it?  A binary variable y writes the choice as a number: 1 for yes, 0 for no.\n\n"
      + `A plant needs D kmol/h of solvent.  Fresh solvent costs ${RU.fresh} EUR/kmol.  A recovery unit returns used solvent for ${RU.recovered} EUR/kmol and can treat ${RU.capacity} kmol/h.  It also costs ${RU.fixed} EUR/h as soon as it is there, whatever it treats.  That part is a fixed charge, and in the cost it stands as ${RU.fixed} times y.  `
      + "One more line must tie the flow to the choice: without the unit, zero.  The big-M limit does it: \\(x \\le M\\,y\\).  With y = 0 the flow x is forced to zero.  With y = 1 the flow is free up to M.\n\n"
      + `The decision itself is short.  Without the unit the cost is ${RU.fresh} D; with it, ${RU.fixed} + ${RU.recovered} D.  They are equal at ${breakEven()} kmol/h.  At ${DEMAND} kmol/h the unit pays: ${FC(DEMAND, TIGHT).install} against ${FC(DEMAND, TIGHT).buy} EUR/h.  At ${DEMAND_LOW} it does not: ${FC(DEMAND_LOW, TIGHT).install} against ${FC(DEMAND_LOW, TIGHT).buy}.\n\n`
      + "Now the bound.  In the relaxed problem y may be any number from 0 to 1, and the cheapest y that lets the flow x pass is x/M.  The relaxed unit pays only that part of its fixed charge.  "
      + `At ${DEMAND} kmol/h and M = ${LOOSE} it pays ${pct(100 * FC(DEMAND, LOOSE).relaxedY, 0)} %, and the floor is ${g4(FC(DEMAND, LOOSE).relaxed)} EUR/h, about half the true ${FC(DEMAND, LOOSE).best}.  At M = ${RU.capacity} the floor is ${g4(FC(DEMAND, RU.capacity).relaxed)}.  `
      + `At M = ${TIGHT} it is ${g4(FC(DEMAND, TIGHT).relaxed)}: the relaxed answer is whole, y = ${g4(FC(DEMAND, TIGHT).relaxedY)}, and there is nothing left to search.  `
      + "The flow can exceed neither the demand nor the capacity, so the smaller of the two is the smallest M that is valid.  A limit read from the problem has made the relaxed answer whole.\n\n"
      + `A large M is never wrong, only weak.  A weak floor closes few nodes, and thirty yes-or-no decisions make ${thousands(integerCosts(30, 2).product)} combinations.\n\n`
      + "Yes-or-no decisions also write logic.  At most one of two units: \\(y_1 + y_2 \\le 1\\).  Unit B only if unit A: \\(y_B \\le y_A\\).  Exactly one of three routes: \\(y_1 + y_2 + y_3 = 1\\).  The choice of the units of a whole flowsheet is written with limits like these.",
    formula: String.raw`\min\; z = 5\,(D - x) + 2\,x + 60\,y \qquad 0 \le x \le M\,y,\quad x \le D,\quad y = 0 \text{ or } 1`,
    where: [
      { sym: "z", means: "the cost of the solvent", unit: "EUR/h" },
      { sym: "D", means: "the demand of solvent", unit: "kmol/h" },
      { sym: "x", means: "the solvent recovered", unit: "kmol/h" },
      { sym: "y", means: "1 if the unit is built, 0 if it is not" },
      { sym: "M", means: "a number no smaller than the largest flow the unit can be given", unit: "kmol/h" },
      { sym: "y_1", means: "1 if the first unit, or route, is chosen" },
      { sym: "y_2", means: "1 if the second one is chosen" },
      { sym: "y_3", means: "1 if the third one is chosen" },
      { sym: "y_A", means: "1 if unit A is built" },
      { sym: "y_B", means: "1 if unit B is built" },
    ],
    derivation: [
      { step: "In the relaxed problem y costs money, so it is as small as the big-M line allows, and each kmol recovered carries its part of the 60 EUR/h.",
        eq: String.raw`y = \frac{x}{M}\;\Rightarrow\; 2\,x + 60\,\frac{x}{M} = \Big(2 + \frac{60}{M}\Big)\,x` },
    ],
    note: "The prices, the fixed charge and the capacity are inputs declared for this example.",
  },
  {
    n: 6,
    title: "A nonlinear case: evaporator effects, by a tree and by outer approximation",
    defines: [
      { id: "outer-approximation", name: "Outer approximation", terms: ["outer approximation", "outer-approximation"] },
    ],
    body: `An evaporator removes ${EV.water} t/h of water.  Steam used once, twice or N times over removes about ${EV.perSteam} N tonnes of water per tonne, so N effects need ${steamAtOne()}/N t/h of steam.  More effects save steam and cost equipment: steam is ${EV.steamPrice} EUR/t, and each effect costs ${EV.effectPrice} EUR/h.  `
      + `How many effects, from ${EV.nMin} to ${EV.nMax}?  The number is whole and the steam limit is a curve, so this is a small MINLP.\n\n`
      + "The region above this curve is convex: a straight line between any two of its points stays inside.  The relaxed problem then has a single valley, and its cost is a true floor.  "
      + `The floor is ${g4(EFF_RELAXED.z)} EUR/h, at ${g4(EFF_RELAXED.N)} effects.  One split finishes the tree.  With at most ${EFF_LO.N} effects the least cost is ${g4(EFF_LO.z)}, at ${EFF_LO.N}.  With at least ${EFF_HI.N} it is ${g4(EFF_HI.z)}, at ${EFF_HI.N}.  Both are whole, and four effects win.  `
      + "For one whole number in a convex problem, the two values around the relaxed answer are always enough.\n\n"
      + "Outer approximation reaches the same answer with straight lines only.  It takes a design and draws the tangent to the curve there.  The tangent lies below the curve everywhere, so the region above it holds every real design, and some that are not real.  "
      + "With tangents in place of the curve the problem is linear, and its least cost is a floor.  Its answer is the next design to try, which brings the next tangent.\n\n"
      + `Start from the plant in service, with ${EFF_START} effects and a cost of ${g4(OA(1).design.z)} EUR/h.  After one tangent the linear problem answers four effects and no steam at all, for ${g4(OA(1).bound)} EUR/h: the line has fallen to zero there.  Four effects really cost ${g4(OA(2).design.z)}.  `
      + `Their tangent cuts the false corner away, and the floor climbs to ${g4(OA(2).bound)}, at ${OA(2).master.N} effects.  Three effects cost ${g4(OA(3).design.z)}, and with their tangent the floor reaches ${g4(OA(3).bound)}, the best cost in hand.  The two have met, and the search ends after ${EFF_OA.length} designs out of ${EV.nMax}.  `
      + "The saving is small with one whole number.  With many, one tangent limits all of them at once, and there the method earns its keep.",
    formula: String.raw`\min\; z = 18\,N + 20\,S \qquad S \ge \frac{12.5}{N},\qquad N = 1, 2, \dots, 8`,
    where: [
      { sym: "z", means: "the cost of effects and steam", unit: "EUR/h" },
      { sym: "N", means: "the number of effects, a whole number" },
      { sym: "S", means: "the steam used, a continuous decision", unit: "t/h" },
      { sym: "N_k", means: "the number of effects of the design tried in step k" },
      { sym: "k", means: "the number of the step" },
    ],
    derivation: [
      { step: "The relaxed answer: the slope of the cost along the curve is zero.",
        eq: String.raw`18 - \frac{20\,(12.5)}{N^{2}} = 0 \;\Rightarrow\; N = \sqrt{\frac{250}{18}} = 3.727` },
      { step: "The tangent at a design takes the height and the slope of the curve there.",
        eq: String.raw`S \ge \frac{12.5}{N_k} - \frac{12.5}{N_k^{2}}\,(N - N_k) = \frac{25}{N_k} - \frac{12.5}{N_k^{2}}\,N` },
    ],
    note: "The water, the prices and the steam rule are inputs declared for this example; 0.8 t of water per tonne of steam and effect is a teaching rule.  Duran and Grossmann (1986) gave the method.  Here the linear problem is solved by trying its eight values; in general a search tree solves it.",
  },
  {
    n: 7,
    title: "The integer space of a column: every pair, and a walk over the pairs",
    defines: [
      { id: "integer-enumeration", name: "Exhaustive enumeration", terms: ["exhaustive enumeration", "integer enumeration"] },
      { id: "integer-neighbourhood", name: "Integer neighborhood",
        terms: ["integer neighborhood", "integer neighborhoods", "neighborhood of ordinary columns"] },
    ],
    body: "A search tree lives on fractional answers, and between two stage counts there is nothing to solve.  So Choupo keeps the whole numbers of a column whole.  At each whole point it optimizes the continuous decisions and notes the best cost found there.  One question is left: which points to visit?\n\n"
      + `Exhaustive enumeration visits them all.  The column of optim17 may have ${IS.stages.min} to ${IS.stages.max} stages, with the feed on stage ${IS.feeds.min} to ${IS.feeds.max}: ${IS.combinations} pairs.  Its cost to minimize is the number of stages plus ${IS.weightVstrip} times the vapor flow in kmol/s, a trade of equipment against heat.  `
      + `The full search took ${thousands(IS.all.simulations)} simulations.  Of the ${IS.combinations} pairs, ${IS.all.byStatus.solved} gave a column that meets the {@purity|purity} limit, ${IS.all.byStatus.infeasible} did not meet it, and ${IS.all.unknown} gave no state.\n\n`
      + "The other way is a walk.  From one pair it tries the pairs of an integer neighborhood, those a few stages away, moves to the best and shortens its step.  It stops when a step of one, in either number or in both, finds nothing better.  "
      + `The first start of the recorded walk goes from ${FIRST.stages} stages with the feed on stage ${FIRST.feed}, a cost of ${pct(FIRST.objective!, 2)}, to ${LEAP.stages} stages, ${pct(walkAt(LEAP.stages, LEAP.feed), 2)}, and then moves the feed to stage ${IS.near.best.feed}, ${pct(IS.near.best.objective, 2)}.  The ${BESIDE} pairs one step away all cost more, from ${pct(IS.secondBest.objective!, 2)} up.\n\n`
      + `From ${IS.near.starts} starts the walk visited ${IS.near.subproblems} pairs, ${pct(SHARE, 1)} % of the ${IS.combinations}, with ${IS.near.simulations} simulations.  Both searches end on the same design: ${IS.all.best.stages} stages, the feed on stage ${IS.all.best.feed}, a reflux ratio of ${IS.all.best.R.toFixed(3)}.  `
      + "The agreement was measured on this column.  It is not a property of the walk, which speaks only for the pairs around its answer.",
    formula: String.raw`v(y) = \min_{x}\; f(x, y)\quad \text{subject to}\quad g(x, y) \le 0`,
    where: [
      { sym: "v", means: "the best cost at one whole point, a number the engine returns" },
      { sym: "y", means: "the whole point: the number of stages and the feed stage" },
      { sym: "x", means: "the continuous decision, here the reflux ratio" },
      { sym: "f", means: "the cost: the stages plus the weighted vapor flow" },
      { sym: "g", means: "the limits, here the purity of the distillate" },
    ],
    leadsTo: { tool: "optimizers", toolLabel: "Optimizers", stepTitle: "Integer variables: the enumeration of optim06",
      body: `One integer alone, the stage count, is worked there on ${BOX6} values.  A direct search on the same column ends on the same count, at a vapor flow ${pct(EM.percentAbove, 3)} % higher.` },
    note: "Theory Guide, 'Several integer decisions'.  A pair with no state has an unknown cost, not a high one.",
  },
  {
    n: 8,
    title: "The column of 1993: a superstructure and its relaxation",
    defines: [
      { id: "superstructure", name: "Superstructure", terms: ["superstructure", "superstructures"] },
    ],
    body: "A column can be given a relaxed form after all, if its model is changed first.  A superstructure is one larger model that contains every design under consideration.  For a column it is a tall column whose reflux may enter at many candidate stages, and each feed likewise, in shares that add to 1.  "
      + "The shares are continuous.  When one share is 1 and the others are 0, the model is an ordinary column, and the stages above its reflux carry no liquid.\n\n"
      + `Problem MT1, published in 1993 by Viswanathan and Grossmann, is a column with two feeds and two tight purities, and optim14 solves it this way.  A superstructure of ${MC.nSuperstructure} stages has ${MC.refluxCandidates} candidate stages for the reflux and ${MC.feedCandidates[0]} for each feed.  With the reflux ratio and the distillate rate that makes ${MC.relaxationVariables} continuous variables.  The ordinary columns inside it number ${thousands(MC.columns)}.\n\n`
      + `The relaxed answer has ${pct(M1.relaxed.nActive, 2)} working stages and a cost of ${f3(M1.relaxed.objective)}, the reflux ratio plus the stages.  It is no column, but it points at a region.  The engine then takes the ordinary columns of ${MV.lowest} to ${MV.highest} stages, with each feed at three positions: ${MV.tuples} columns.  `
      + `It ran ${MV.ran} of them, ${pct(MV.percentOfSpace, 2)} % of the space.  No column of ${MV.infeasibleCounts.join(", ")} stages met the purities, so those of ${MV.skippedCounts.join(", ")} were skipped, an assumption that the run announces.\n\n`
      + `The best column found has ${M1.nStages} stages and a reflux ratio of ${f3(M1.R)}, for a cost of ${f3(M1.objectiveEngine)}.  The paper's design has ${MT1_PAPER.stages} stages and a cost of ${MT1_PAPER.objective}.  Choupo counts the reboiler in the cost and the paper leaves it out, so in the paper's form the engine's cost is ${f3(M1.objectivePaperForm)}.  `
      + `This does not beat the paper.  The case has one pressure where the paper has four, and whether fewer than ${MT1_PAPER.stages} trays are feasible in the paper's own model is not determined.`,
    formula: String.raw`N_{\mathrm{relaxed}} = \sum_{k} r_k\,(N_s - k + 1),\qquad \sum_{k} r_k = 1,\qquad r_k \ge 0`,
    where: [
      { sym: "N_{\\mathrm{relaxed}}", means: "the relaxed stage count: the stages that carry liquid, weighted by the shares" },
      { sym: "r_k", means: "the share of the reflux that enters at candidate stage k" },
      { sym: "N_s", means: "the number of stages of the superstructure" },
      { sym: "k", means: "the candidate stage, counted from the top" },
    ],
    leadsTo: { tool: "optimizers", toolLabel: "Optimizers", stepTitle: "Column design by relaxation: stages as a continuous variable",
      body: "The method step by step: how the reflux is spread, how a share becomes a stage, and three more columns designed that way." },
    note: `The distillate rate was never in question.  The feeds and the two purities fix it by balance, ${pct(MS.byBalance.D, 2)} kmol/h, so the search is over the stages, the two feed positions and the reflux ratio.  Kraemer, Kossack and Marquardt (2009) describe the superstructure.`,
  },
  {
    n: 9,
    title: "What the end of a run certifies",
    body: "A run over whole numbers ends in one of three sentences, and they are not equally strong.  The strongest: no other point of the box is better.  It needs every point tried, as in the enumeration of optim06 and the exhaustive search of optim17.  "
      + "The next: no neighbor is better.  That is what the walk says.  The last: this is the best of the points visited.  That is what a relaxed column followed by its neighbors can say (optim13, optim14, optim15), and a direct search too (optim07).\n\n"
      + "All three carry the same condition.  At each whole point the continuous problem was solved to a {@local-optimum|local optimum}, and a point that gave no state is unknown, not worse.\n\n"
      + "A floor can say more, because it speaks for points that nobody visited.  For the reactors, the recovery unit and the evaporator the relaxed problems were linear or convex, so the floors were true and the answers are proved.  "
      + `The column of 1993 has two such numbers, ${f3(M1.relaxed.objective)} relaxed and ${f3(M1.objectiveEngine)} for the best column.  They look like a floor and a ceiling, but the relaxed column was solved to a local optimum, and a lower one may exist.  The engine prints this itself: the relaxed value bounds nothing unless the relaxation found its global minimum.\n\n`
      + "Choupo searches whole numbers in five ways: all values of one, all points or a walk for several, a direct search on whole steps, a relaxed column followed by its neighbors, and rounding inside a fitted model.  The search tree and the tangents of the hand problems are worked by this page's own arithmetic.",
    formula: String.raw`z_R \le z^{*}\qquad \text{is guaranteed when } z_R \text{ is the global minimum of the relaxed problem}`,
    where: [
      { sym: "z_R", means: "the cost of the relaxed answer" },
      { sym: "z^{*}", means: "the least cost over the whole-number designs" },
    ],
    note: "Theory Guide, 'Integer decisions: the problem class and what a run certifies'.  The {@kkt-conditions|KKT conditions} and the {@lagrange-multiplier|Lagrange multipliers} that a run prints hold for the continuous decisions at one whole point.  They say nothing about the next whole point.",
  },
];

/** Section 9: the families of search, as the table draws them.  `cites` are ids of CITATIONS; the last two rows are literature. */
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

/** Recall: answers on demand. */
export const MINLP_RECALL: readonly { q: string; a: string }[] = [
  { q: `What changes between a column of ${Math.trunc(HT.written)} stages and one of ${Math.trunc(HT.written) + 1}?`,
    a: `The number of equations: one more block of material balances, equilibrium relations, summations and enthalpy balance, ${SB.lo.unknowns} against ${SB.hi.unknowns} for two components.` },
  { q: "What is a relaxed reflux share of 0.5 on stages 1 and 2?",
    a: "A column with split reflux: half enters at each of the two stages of a superstructure.  It could be built, and no stage is halved.  It is a different column from any ordinary one." },
  { q: "Why is a best row on the edge of a neighborhood a warning?",
    a: "Nothing beyond the edge was tried, so the trend that led to the edge may continue past it.  The search has stopped where its list ended." },
  { q: "What does the enumeration of a whole number prove, and on what condition?",
    a: "That no other value is better, since every value was tried.  The condition is that each continuous problem was solved well: the SQP finds a local optimum from its start." },
  { q: `A column may have ${T.declared.optim06.nStagesMin} to ${T.declared.optim06.nStagesMax} stages and its feed may stand at ${BOX6} positions.  How many optimizations does trying every pair cost?`,
    a: `${BOX6} x ${BOX6} = ${integerCosts(2, BOX6).product}.  A third whole number of ${BOX6} values makes it ${integerCosts(3, BOX6).product}: the numbers of values multiply.` },
  { q: `The run of the 1993 column ends with ${M1.nStages} stages.  What does it show about shorter columns?`,
    a: `The columns tried with ${MV.infeasibleCounts.join(", ")} stages miss the purities at a reflux ratio of ${M1.refluxMax} or less.  That ${MV.skippedCounts.join(", ")} stages fail too is an assumption: those columns were skipped.` },
  { q: `The engine's ${M1.nStages}-stage column and the paper's ${MT1_PAPER.stages}-stage column have the same distillate rate.  Why?`,
    a: `The balance fixes it.  ${pct(MS.byBalance.lightFed, 0)} of the ${pct(MS.byBalance.F, 0)} kmol/h fed are benzene, and with both purities at their limits the distillate is ${pct(MS.byBalance.D, 2)} kmol/h whatever the stage count.` },
  { q: `A column takes ${P2_INPUT.feeds[0].F} and ${P2_INPUT.feeds[1].F} kmol/h with light fractions ${P2_INPUT.feeds[0].z.toFixed(2)} and ${P2_INPUT.feeds[1].z.toFixed(2)}, and must reach ${P2_INPUT.xD} at the top and ${P2_INPUT.xB} at the bottom.  Which decisions are left to an optimizer?`,
    a: `The balance fixes the distillate: ${P2.F} x (${P2.z.toFixed(2)} - ${P2_INPUT.xB}) / (${P2_INPUT.xD} - ${P2_INPUT.xB}) = ${P2.D.toFixed(2)} kmol/h.  The stage count, the two feed stages and the reflux ratio are left.` },
];

// ---- the problems ---------------------------------------------------------------------------------------------------

export const P1_TREE = tree(HALL, "x1-first");
export const P2_CASES = [22, 24].map((demand) => ({ demand, tree: tree(reactors(demand)), list: listAll(reactors(demand)) }));
export const P3 = { D: 25, M: [25, 40, 400] } as const;

const V = ["x1", "x2"] as const, NAMES = ["large", "small"] as const;
/** The limit a node adds, in words. */
export const limitWords = (q: TreeNode): string => {
  const a = q.added[q.added.length - 1];
  return a === undefined ? "no added limit" : `${a.sense === "le" ? "at most" : "at least"} ${a.at} ${NAMES[a.v - 1]}`;
};
export const limitSign = (q: TreeNode): string => {
  const a = q.added[q.added.length - 1];
  return a === undefined ? "" : `${V[a.v - 1]} ${a.sense === "le" ? "\u2264" : "\u2265"} ${a.at}`;
};
/** What happens to a node, in words. */
export function verdictWords(q: TreeNode, best: number): string {
  if (q.verdict === "empty") return "empty, closed";
  if (q.verdict === "whole") return `whole, closed: the incumbent costs ${g4(q.answer!.z)}`;
  if (q.verdict === "bound") return `closed: ${g4(q.answer!.z)} is not below ${best}`;
  return `split on the ${NAMES[q.split!.v - 1]} reactors`;
}
const nodeLine = (q: TreeNode, best: number): string =>
  `Node ${q.n}, ${limitWords(q)}: ${q.answer === null ? "no point meets the limits" : `${pair(q.answer.x)} at ${g4(q.answer.z)}`}; ${verdictWords(q, best)}.`;

const P2A = P2_CASES[0]!, P2B = P2_CASES[1]!, FC3 = P3.M.map((M) => FC(P3.D, M));

export const MINLP_PROBLEMS: readonly { id: string; title: string; statement: string; solution: readonly string[] }[] = [
  { id: "p1", title: "The other branching order",
    statement: "Solve the problem of the two reactors again.  This time split first on the number of large reactors whenever it is fractional.  How many nodes does the tree have, and does the answer change?",
    solution: [
      ...P1_TREE.nodes.map((q) => nodeLine(q, HALL_BEST.z)),
      `${P1_TREE.nodes.length} nodes in place of ${NODE.length}, and the same answer: ${pair(P1_TREE.best!.x)} for ${P1_TREE.best!.z} M EUR.  The order of the splits changes the work, never the result.`,
    ] },
  { id: "p2", title: "The demand moves",
    statement: `Solve the reactors for a demand of (a) ${P2A.demand} t/day and (b) ${P2B.demand} t/day.`,
    solution: [
      `(a) Three times the hall limit less the capacity limit: 5 x1 = ${3 * RX.bays - P2A.demand} at the crossing, so the relaxed answer is ${pair(P2A.tree.best!.x)} at ${P2A.tree.best!.z} M EUR.  It is whole, so it is the best design.  One relaxed problem was enough.`,
      `(b) At the crossing 5 x1 = ${3 * RX.bays - P2B.demand}, so the relaxed answer is ${pair(P2B.tree.nodes[0]!.answer!.x)} at ${g4(P2B.tree.nodes[0]!.answer!.z)}.  The split is on the large reactors.`,
      `At least 4 large: three times the capacity limit less four times the hall limit gives 5 x2 of at least ${3 * P2B.demand - 4 * RX.bays}, so x2 is at least ${g4((3 * P2B.demand - 4 * RX.bays) / 5)}, and the hall then allows at most ${g4(P2B.tree.nodes[0]!.answer!.x[0])} large.  This half is empty.`,
      `At most 3 large: ${pair(P2B.tree.best!.x)} at ${P2B.tree.best!.z}, whole.  Three nodes: ${P2B.tree.best!.x[0]} large and ${P2B.tree.best!.x[1]} small for ${P2B.tree.best!.z} M EUR.`,
      `The lists agree: ${P2A.list.feasible.length} mixes meet the limits in (a) and ${P2B.list.feasible.length} in (b), and the cheapest cost ${P2A.list.feasible[0]!.z} and ${P2B.list.feasible[0]!.z}.`,
    ] },
  { id: "p3", title: `The recovery unit at ${P3.D} kmol/h`,
    statement: `The demand of solvent is now ${P3.D} kmol/h.  Is the recovery unit built?  What floor does the relaxed problem give with M = ${P3.M[1]}, with M = ${P3.M[2]}, and with M = ${P3.M[0]}?`,
    solution: [
      `Without the unit: ${RU.fresh} x ${P3.D} = ${FC3[0]!.buy} EUR/h.  With it: ${RU.fixed} + ${RU.recovered} x ${P3.D} = ${FC3[0]!.install} EUR/h.  Build it.`,
      ...[1, 2, 0].map((i) => { const q = FC3[i]!, M = P3.M[i as 0 | 1 | 2];
        return `M = ${M}: (${RU.recovered} + ${RU.fixed}/${M}) x ${P3.D} = ${g4(q.relaxed)} EUR/h, with y = ${g4(q.relaxedY)}.  ${q.best - q.relaxed < 1e-9 ? "No gap: the relaxed answer is the true one." : `The gap to ${q.best} is ${g4(q.best - q.relaxed)} EUR/h.`}`; }),
      `The unit can never treat more than the demand, so M = ${P3.M[0]} is valid, and it is the smallest that is.`,
    ] },
  { id: "p4", title: "Reading the walk",
    statement: "From the recorded runs of optim17: what share of the pairs did the walk visit, what share of the simulations did it need, and what does its last line not cover?",
    solution: [
      `Pairs: ${IS.near.subproblems} of ${IS.combinations}, ${pct(SHARE, 1)} %.`,
      `Simulations: ${IS.near.simulations} against ${thousands(IS.all.simulations)}, ${pct(SAVED, 1)} %.`,
      `The last line speaks for the ${BESIDE} pairs around ${IS.near.best.stages} stages and feed stage ${IS.near.best.feed}.  The other ${IS.combinations - IS.near.subproblems} pairs were never visited by the walk.  Only the exhaustive run covers them, and it ends on the same design.`,
    ] },
  { id: "p5", title: "Cost of certainty on MT1",
    statement: `The posed integer space of MT1 holds ${thousands(MC.columns)} ordinary columns and the run solved ${MV.ran} of them.  Taking the cost of one continuous optimization as equal for every column (an assumption), `
      + "how many times more work is the exhaustive enumeration than that run?  Which three reductions would a designer try first?",
    solution: [
      `Two starts for each column in both, so the ratio of the work is the ratio of the counts: ${thousands(MC.columns)} / ${MV.ran} = ${Math.round(MV.timesTheNeighbourhood)}.`,
      `The assumption is a rough one.  In the recorded run the infeasible columns took ${thousands(MV.infeasibleSolves)} of the ${thousands(MV.columnSolves)} column solves.`,
      "First, bound the stage count from a shortcut estimate of the minimum number of stages, which removes most of the low counts.",
      "Second, move the two feeds together, which turns the square of the feed positions into a line.",
      "Third, stop going down at the first stage count that is infeasible at every feed position, as the engine does.  That is an assumption and is to be stated with the answer.",
    ] },
];

export const MINLP_LIMITS: readonly LessonLimit[] = [
  { id: "minlp-local", title: "Every integer answer is the best of what was visited",
    body: "An exhaustive search visits every combination of the integers and keeps a local optimum of the continuous variables at each; the neighborhood search, MADS and the neighborhood of the relaxation visit a part of the integer space.  "
      + "A run of the engine states a feasible design, closed and replayed, and which of the two searches it made.  It never states that a better design is excluded in the part that it did not visit." },
  { id: "minlp-truncation", title: "A stage count written with a fraction",
    body: `Choupo reads only the whole part of a stage count: nStages ${HT.written} runs as ${HT.nStages} stages, in silence (the recorded run of the section on the kinds of decision). A stage count is to be written as a whole number.` },
  { id: "minlp-unknown", title: "A combination with no state",
    body: "A combination of integers whose every simulation failed has an unknown value, and an unknown value is not a bad one.  The integer search counts such combinations beside its claim, "
      + `and the claim covers only the others.  In the exhaustive run of optim17 ${IS.all.unknown} of the ${IS.combinations} combinations gave no state.  Of these, ${IS.feedOutside} put the feed on the last stage or below it, where a column cannot be built; the other ${IS.all.unknown - IS.feedOutside} are columns whose value is not known.` },
  { id: "minlp-teaching-inputs", title: "The three hand problems are made up",
    body: "The reactors, the recovery unit and the evaporator are examples built for this page.  Their prices, capacities and the steam rule of 0.8 N are declared here and describe no plant." },
  { id: "minlp-tree-cost", title: "A tree can grow to every combination",
    body: "How much a tree closes depends on how high its floors stand.  The problems of this chapter were chosen small enough to finish by hand; a problem with weak floors can come close to visiting every combination." },
];

// ---- the quiz -------------------------------------------------------------------------------------------------------

/** The options with the key put at a position the question chooses. */
function place(right: string, wrong: readonly string[], at: number): { options: string[]; correct: number } {
  const options = [...wrong];
  options.splice(at % (wrong.length + 1), 0, right);
  return { options, correct: options.indexOf(right) };
}
const WALL = Math.ceil(HALL_RELAXED.z), FLOOR = g4(HALL_RELAXED.z);

export const MINLP_QUIZ: readonly QuizQuestion[] = [
  {
    id: "q-minlp-below-bound",
    q: `The relaxed problem of the reactors costs ${FLOOR} M EUR.  The nearest whole design, four large and one small, costs ${HALL_NEAREST.z}.  What follows from ${HALL_NEAREST.z} being below ${FLOOR}, before anything else is checked?`,
    ...place("The design breaks a limit: none that meets the limits costs less than the relaxed answer", [
      "It is the best design, since it is cheaper", "The relaxed problem was solved wrongly", "Nothing: the relaxed answer speaks for fractional designs only"], 2),
    feedback: `The relaxed problem allows every whole design that meets the limits, and the cheapest point it found costs ${FLOOR}.  A design at ${HALL_NEAREST.z} is therefore outside the limits: this one makes ${HALL_NEAREST.capacity} t/day of the ${RX.demand}.`,
    steps: [3], origins: ["page", "assumption"],
  },
  {
    id: "q-minlp-bracket",
    q: `The floor is ${FLOOR}, and the design ${of(HALL_STANDS)} meets both limits at ${HALL_STANDS.z}.  Prices are whole numbers of M EUR.  Which prices can the best design have?`,
    ...place(`${WALL} or ${HALL_STANDS.z}`, [`Any value from ${FLOOR} to ${HALL_STANDS.z}`, `${HALL_STANDS.z} only`, `${WALL - 1} or ${WALL}`], 3),
    feedback: `Nothing costs less than ${FLOOR}, so ${WALL - 1} is out.  A design at ${HALL_STANDS.z} is in hand, so nothing above it matters.  ${WALL} and ${HALL_STANDS.z} are the whole prices between.`,
    steps: [3], origins: ["page", "assumption"],
  },
  {
    id: "q-minlp-prune",
    q: `The incumbent costs ${HALL_BEST.z}.  An open node has the relaxed answer ${pair(N(5).answer!.x)}, at ${zOf(N(5))}.  What is done with it?`,
    ...place(`It is closed: nothing in it costs less than ${zOf(N(5))}`, [
      "It becomes the incumbent, since its answer is whole", "It is split again", "It is kept as a second answer"], 0),
    feedback: `The floor of the node is ${zOf(N(5))}, and a design at ${HALL_BEST.z} is in hand.  Being whole is not enough to take its place; it would have to be cheaper.`,
    steps: [4], origins: ["page", "assumption"],
  },
  {
    id: "q-minlp-big-m",
    q: `At a demand of ${DEMAND} kmol/h the relaxed cost is ${g4(FC(DEMAND, RU.capacity).relaxed)} with M = ${RU.capacity} and ${g4(FC(DEMAND, LOOSE).relaxed)} with M = ${LOOSE}.  The true least cost is ${FC(DEMAND, LOOSE).best}.  Which statement holds?`,
    ...place("Both are true floors, and the smaller of the two M gives the closer one", [
      `M = ${LOOSE} is the safe choice, and it costs nothing`, `M = ${LOOSE} leads to a wrong design`, `M = ${RU.capacity} is not allowed, because the floor moved`], 1),
    feedback: `Any M that the flow cannot exceed is valid, and the whole-number answer is the same.  What changes is the floor: a large M lets the relaxed unit pay a small part of its fixed charge.  The smallest valid M here is ${TIGHT}, the demand, and it closes the gap.`,
    steps: [5], origins: ["page", "assumption"],
  },
  {
    id: "q-minlp-oa-first",
    q: `After the first tangent the linear problem answers four effects and no steam, for ${g4(OA(1).bound)} EUR/h.  Why is this below every real cost?`,
    ...place("The tangent lies below the curve away from its own design, so less steam is asked for than four effects need", [
      "The tangent was drawn at the wrong design", `${g4(OA(1).bound)} EUR/h is what four effects cost`, "The linear problem failed"], 2),
    feedback: `The tangent at ${EFF_START} effects asks for ${tangentAt(EFF_START).at0} - ${tangentAt(EFF_START).slope} N t/h, which is zero at four.  Four effects need ${steamOf(4)} t/h and cost ${g4(evaporatorCost(4))} EUR/h.  Any design gives a valid tangent; the next one, drawn at four, removes this answer.`,
    steps: [6], origins: ["page", "assumption"],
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
    steps: [7, 9],
    origins: ["engine", "page"],
  },
  {
    id: "q-minlp-bound",
    q: `The relaxed objective of the MT1 run is ${f3(M1.relaxed.objective)} and the best ordinary column found has ${f3(M1.objectiveEngine)}.  What follows?`,
    options: [
      "The best column is within the gap of the global optimum",
      "The relaxed value has the sign of a lower bound, but it is known to be one only if the relaxed problem was solved to its global optimum, which the run does not prove",
      "The best column is infeasible",
      "The relaxation is always above the integer optimum",
    ],
    correct: 1,
    feedback: "A relaxation solved to its global optimum lies at or below every ordinary column.  This one lies below the best column found, which agrees with a bound and does not prove one: the interior-point method found a local optimum of a nonconvex problem, and the engine prints that the relaxed value bounds nothing unless the relaxation found its global minimum.",
    steps: [9],
    origins: ["engine", "page"],
  },
];
