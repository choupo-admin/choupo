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
  columnConvergenceLesson -- the text of the chapter `column-convergence`
  (BACKLOG C546): how the solver of a rigorous column converges, why it can
  stall, and what to declare.  Results of runs come from
  columnConvergenceFacts.ts; the numbers typed here are specifications of the
  cases or settings of the engine.  tests/columnConvergence.test.ts holds the
  words (what converges, what stalls, what is flat) to the recorded runs.
\*---------------------------------------------------------------------------*/

import {
  ANSWER, ATTEMPTS25, BETWEEN, CONDITION25, CRAWL, LARGEST_CONVERGED, LAST, LIQUIDS, LONG_RATIO, MODELS, MOVES, NEAR, SMALL, SMALLEST_STALLED, SMALL_RATIO, STALL, e, f, g, shorterAt, startAt,
} from "./columnConvergenceFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const CONVERGENCE_TITLE = "Column convergence: watching the solver work";

export const CONVERGENCE_OPENING = "A column of 20 stages separates toluene from n-hexadecane.  With 49 kmol/h of distillate the solver finishes at once.  With 50 kmol/h it needs a second start, and with 51 kmol/h it works through four.  "
  + "The equations are the same and the change is 2 % of the feed.  What does a solver do inside a column, why does it get stuck, and what is the smallest thing to declare so that it does not?";

const s50 = STALL, near48 = startAt(49, 48), near49 = startAt(49.9, 49), from52 = startAt(51, 52);
const fastest = Math.min(...BETWEEN.map((s) => s.iterations)), slowest = Math.max(...BETWEEN.filter((s) => s.converged).map((s) => s.iterations));

export const CONVERGENCE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Six numbers and six conditions",
    body: "A column can be pictured as a stack of boxes.  Each box, a stage, holds a liquid with a composition and a temperature that nobody knows yet.  With two components that makes two unknowns per stage, and six for a column of three stages.\n\n"
      + "Each stage also has two conditions.  First, the benzene that leaves it must equal the benzene that enters it.  Second, the vapor above the liquid must add up: the fraction of each component in the vapor follows from its {@k-value|K-value}, and the fractions must sum to one.  "
      + "When they sum to more than one, the liquid is hotter than its {@bubble-point|bubble point}.\n\nEach condition is written so that it gives zero when it holds.  What it gives before that is its {@residual|residual}.  The solver starts from an {@initial-estimate|initial guess} and changes the "
      + "unknowns until every residual is almost zero.  One number follows the progress: the norm, the square root of the sum of the squares.\n\nThe figure shows a guess with its six residuals.  The longest bars belong to the reboiler.  At 380 K a liquid that is half benzene would boil hard, "
      + "so its vapor fractions add up to far more than one, and too much benzene leaves the stage.  The bars say how wrong the guess is and where.  They do not say what the answer is.",
    formula: String.raw`\begin{gathered} b_j = \frac{V_j y_j + L_j x_j - V_{j+1} y_{j+1} - L_{j-1} x_{j-1} - F_j z}{F} \\ s_j = \sum_i K_i(T_j)\, x_{i,j} - 1 \qquad \|r\| = \sqrt{\sum_j \left(b_j^2 + s_j^2\right)} \end{gathered}`,
    where: [
      { sym: "b_j", means: "Residual of the benzene balance of stage \\(j\\), counted from the top.", unit: "-" },
      { sym: "V_j", means: "Vapor that leaves stage \\(j\\).", unit: "kmol/h" },
      { sym: "V_{j+1}", means: "Vapor that comes from the stage below.", unit: "kmol/h" },
      { sym: "y_j", means: "Mole fraction of benzene in the vapor that leaves stage \\(j\\).", unit: "-" },
      { sym: "y_{j+1}", means: "Mole fraction of benzene in the vapor from below.", unit: "-" },
      { sym: "L_j", means: "Liquid that leaves stage \\(j\\).", unit: "kmol/h" },
      { sym: "L_{j-1}", means: "Liquid that comes from the stage above.", unit: "kmol/h" },
      { sym: "x_j", means: "Mole fraction of benzene in the liquid that leaves stage \\(j\\).", unit: "-" },
      { sym: "x_{j-1}", means: "Mole fraction of benzene in the liquid from above.", unit: "-" },
      { sym: "F_j", means: "Feed that enters stage \\(j\\); zero on all stages but one.", unit: "kmol/h" },
      { sym: "z", means: "Mole fraction of benzene in the feed.", unit: "-" },
      { sym: "F", means: "Total feed of the column.", unit: "kmol/h" },
      { sym: "s_j", means: "Residual of the vapor sum of stage \\(j\\).", unit: "-" },
      { sym: "K_i", means: "K-value of component \\(i\\), its vapor fraction over its liquid fraction at equilibrium.", unit: "-" },
      { sym: "T_j", means: "Temperature of stage \\(j\\).", unit: "K" },
      { sym: "x_{i,j}", means: "Mole fraction of component \\(i\\) in the liquid of stage \\(j\\).", unit: "-" },
      { sym: "\\|r\\|", means: "Norm of all the residuals together.", unit: "-" },
    ],
    note: "The top stage receives the reflux in place of the liquid from a stage above.  In the engine: each material balance is divided by the total feed (src/unitOperations/distillation/DistillationColumn.cpp), so a residual of 1e-9 is a billionth of the feed.",
    leadsTo: { tool: "column-system", toolLabel: "Column balances", stepTitle: "Balance on a section: the operating line",
      body: "That chapter derives the balances of a column that the rows of this section repeat stage by stage." },
  },
  {
    n: 2,
    title: "In sweeps, or all at once",
    body: "There are two ways to drive the rows to zero.\n\nThe first takes turns.  It holds all temperatures and solves the balances for the compositions.  Then it holds the compositions and moves every stage to the bubble point of its liquid.  That is one sweep, and the sweeps repeat.  "
      + "Each half of a sweep spoils a part of what the other half has repaired.  A share of the error therefore survives every sweep.\n\nThe second is {@newton-method|Newton's method}.  It asks how each row answers to each unknown, collects the slopes in the {@jacobian|Jacobian}, and moves all unknowns at the same time.  "
      + "If the rows were straight lines, one step would end the work.\n\nLook at the shape of the curves.  The ordinate counts powers of ten, so a fixed share per sweep draws a straight line.  The Newton curve bends downward, because near the answer each iteration about doubles the number of correct digits.  Between 3 and 15 stages the sweeps become ten times as many.  "
      + "Newton needs one iteration more.",
    formula: String.raw`\rho = \frac{\|r_{k+1}\|}{\|r_k\|} \qquad J\,\delta = -r \qquad u_{k+1} = u_k + \alpha\,\delta`,
    where: [
      { sym: "\\rho", means: "Share of the residual that survives one sweep.", unit: "-" },
      { sym: "\\|r_k\\|", means: "Norm of the residuals at iteration \\(k\\).", unit: "-" },
      { sym: "\\|r_{k+1}\\|", means: "Norm one iteration later.", unit: "-" },
      { sym: "J", means: "Jacobian: the slope of each row against each unknown.", unit: "depends on the unknown" },
      { sym: "\\delta", means: "Newton step: the change of all unknowns that would make straight rows zero.", unit: "that of the unknown" },
      { sym: "r", means: "All the residuals of the column in one list.", unit: "-" },
      { sym: "u_k", means: "All the unknowns of the column at iteration \\(k\\).", unit: "mole fraction or K" },
      { sym: "u_{k+1}", means: "The unknowns one iteration later.", unit: "mole fraction or K" },
      { sym: "\\alpha", means: "Part of the step that is taken: one for the full step, less when the solver shortens it.", unit: "-" },
    ],
    note: "In the engine: `model WangHenke;` sweeps and `model simultaneous;` is the Newton (src/unitOperations/distillation/ColumnWangHenke.cpp and DistillationColumn.cpp).",
    leadsTo: { tool: "linear-algebra-without-pain", toolLabel: "Linear algebra without pain", stepTitle: "Block-tridiagonal structure",
      body: "That section shows why the Newton step of a column is cheap: a stage touches only its two neighbors." },
  },
  {
    n: 3,
    title: "When the flows join in",
    body: "In the two sections above the flows of vapor and liquid were fixed before the start.  That is a fair picture when a mole of each component needs about the same heat to boil.  Then each mole of vapor that condenses on a stage boils one mole of liquid.\n\n"
      + "The full model drops this assumption.  The vapor and the liquid that leave each stage become unknowns, and each stage gains a total balance and an energy balance.  A column of 15 stages now has 60 unknowns in place of 30.  The engine solves the simple model first and starts the full one from its answer.\n\n"
      + `In the figure the norm falls to the bottom, and then it jumps back up to ${g(MODELS.fullLast[0]!, 2)}.  Nothing broke.  The energy balances are read there for the first time, and the first answer was never asked to satisfy them.  Four iterations close them.  The {@purity|purity} of the distillate moves from ${f(MODELS.xD.newton, 3)} to ${f(MODELS.xD.full, 3)}.`,
    formula: String.raw`L_{j-1} h_{j-1} + V_{j+1} H_{j+1} + F_j h_F - L_j h_j - V_j H_j = 0`,
    where: [
      { sym: "L_{j-1}, L_j", means: "Liquid that comes from the stage above, and liquid that leaves stage \\(j\\).", unit: "kmol/h" },
      { sym: "V_{j+1}, V_j", means: "Vapor that comes from the stage below, and vapor that leaves stage \\(j\\).", unit: "kmol/h" },
      { sym: "h_{j-1}, h_j", means: "Molar enthalpies of those two liquids.", unit: "kJ/mol" },
      { sym: "H_{j+1}, H_j", means: "Molar enthalpies of those two vapors.", unit: "kJ/mol" },
      { sym: "F_j", means: "Feed that enters stage \\(j\\).", unit: "kmol/h" },
      { sym: "h_F", means: "Molar enthalpy of the feed.", unit: "kJ/mol" },
    ],
    note: "In the engine: `model fullMESH;`.",
    leadsTo: { tool: "equilibrium-or-rate-based", toolLabel: "Equilibrium-stage and rate-based models", stepTitle: "Choice of model",
      body: "That section is about which stage model describes a column.  This chapter is about what the solver does once the model is chosen." },
  },
  {
    n: 4,
    title: "A front that stands somewhere",
    defines: [{ id: "temperature-front", name: "Temperature front of a column", terms: ["temperature front"] }],
    body: "At one atmosphere toluene boils at 384 K and n-hexadecane at 560 K.  A column that separates them has a cool part full of toluene and a hot part full of hexadecane.  Between the two lies a short zone in which the temperature jumps by more than 100 K.  That zone is the temperature front.\n\n"
      + "Where does it stand?  Count the toluene.  The feed brings 50 kmol/h of it.  If 49 kmol/h leave at the top, 1 kmol/h has to leave at the bottom.  Toluene then fills the column down to the last stages, and the front is squeezed against the reboiler.  If 51 kmol/h leave at the top, 1 kmol/h of hexadecane has to go up with them.  "
      + "Now the hot part fills the column, and the front stands at the top.\n\nAt exactly 50 kmol/h the count is silent.  Both products can be pure wherever the front stands.  Traces decide, and the run places the front near stage 11.\n\nIn the figure, move the control and watch the bold curve.  It stays near the bottom, stands alone once in the middle, "
      + "and then stays near the top.  Two kmol/h of distillate carry the front through 18 stages.",
    formula: String.raw`F z = D\, x_D + B\, x_B`,
    where: [
      { sym: "F", means: "Feed.", unit: "kmol/h" },
      { sym: "z", means: "Mole fraction of toluene in the feed.", unit: "-" },
      { sym: "D", means: "Distillate rate.", unit: "kmol/h" },
      { sym: "x_D", means: "Mole fraction of toluene in the distillate.", unit: "-" },
      { sym: "B", means: "Bottoms rate, the feed less the distillate.", unit: "kmol/h" },
      { sym: "x_B", means: "Mole fraction of toluene in the bottoms.", unit: "-" },
    ],
  },
  {
    n: 5,
    title: "A small residual and a long way to go",
    body: `Here is the first attempt at 50 kmol/h, one iteration at a time.  It starts from the temperature of the cold feed, between 295 and 315 K.  After five iterations almost the whole column is between ${f(s50.T[5]![0]!, 0)} and ${f(s50.T[5]![18]!, 0)} K, close to where toluene boils, and only the reboiler is hotter.  From then on the picture hardly moves.\n\n`
      + `Follow the front.  It has formed at the reboiler and climbs from there.  At iteration 20 it stands at stage ${f(CRAWL.a)}, and at iteration ${LAST} at stage ${f(CRAWL.b)}.  In the answer it stands at stage ${f(ANSWER.front!)}.  The norm falls all the while, almost a hundredfold.  It gives the impression of an attempt that is nearly done.  Yet the front has covered a small part of its way.\n\n`
      + `Why so slowly?  A Newton step is exact for rows that are straight lines.  Where the front stands the rows bend sharply.  The solver finds that the full step does not lower the norm, and shortens it.  The rows far from the front show by how much.  A full step would bring them to zero.  At iteration 40 a typical one loses only about ${f(100 * s50.cut[40]!, 0)} %, so about a twentieth of the step is taken.\n\n`
      + "The right plot holds a second attempt.  The equations and the method are the same.  Its start has the front in the right place already, and the curve drops at once.",
    formula: String.raw`\|r(u + \alpha\,\delta)\| \approx (1 - \alpha)\,\|r(u)\| \quad (\alpha \text{ small})`,
    where: [
      { sym: "u", means: "All the unknowns of the column.", unit: "mole fraction or K" },
      { sym: "\\delta", means: "Newton step.", unit: "that of the unknown" },
      { sym: "\\alpha", means: "Part of the step that is taken.", unit: "-" },
      { sym: "\\|r(u)\\|", means: "Norm of the residuals at \\(u\\).", unit: "-" },
    ],
    leadsTo: { tool: "relaxation", toolLabel: "Relaxation", stepTitle: "Newton's method and the line search",
      body: "That section shows how a line search decides the length of a step." },
  },
  {
    n: 6,
    title: "The four attempts",
    defines: [{ id: "pseudo-transient-march", name: "Pseudo-transient march", terms: ["pseudo-transient march", "pseudo-transient continuation"] }],
    body: "An attempt that reaches 80 iterations is given up.  The engine then tries another start, always in the same order.\n\nThe default start gives every stage the composition of the feed, and a temperature that rises from 5 K below that of the feed to 15 K above it.  The thermodynamic profile is an estimate of the answer.  It takes the bubble and "
      + "{@dew-point|dew points} of the feed and the {@relative-volatility|relative volatility}, guesses a split that respects the distillate rate, and puts each stage at the bubble point of its own liquid.\n\nThe third start lets the column run like a real one after a change.  Each stage is given some liquid, and an invented time passes in steps, small at first and then larger.  "
      + "This is the pseudo-transient march.  When the norm is under 0.1, Newton takes over.  The fourth start is the same march, handed over ten thousand times later, at 0.00001.  In all four the equations stay the same; the starts differ.\n\nIn the figure read the colors first.  Below 50 kmol/h there is one color, and the bars grow toward 50: "
      + "in the answer the front stands higher and higher above the reboiler, where Newton first forms it.  Above 50 kmol/h every run needs all four.  The last block is thin, because the march has done the work before it.",
    formula: String.raw`\frac{x^{\,n+1} - x^{\,n}}{\Delta \tau} + r\!\left(x^{\,n+1}, T^{\,n+1}\right) = 0`,
    where: [
      { sym: "x^{\\,n}, x^{\\,n+1}", means: "Liquid compositions before and after one step of the march.", unit: "-" },
      { sym: "\\Delta \\tau", means: "Step of the invented time.  When it is very large the first term vanishes and the balances of the column remain.", unit: "-" },
      { sym: "r", means: "Residuals of the material balances.", unit: "-" },
      { sym: "T^{\\,n+1}", means: "Stage temperatures after the step, at which the vapor fractions of each stage sum to one.", unit: "K" },
    ],
    note: "In the engine: each new start is announced in the log, as `retry rung 2` for the march and `retry rung 3` for the tight hand-off, and the model asked for never changes.",
  },
  {
    n: 7,
    title: "Give the solver the front",
    body: "A stalled column tempts one to allow more iterations.  It is better to give a start whose front is in the right place.  There are two easy ways.  One is a word, `seed thermodynamic;`, that begins with the thermodynamic profile.  The other is a neighbor: the converged answer of the same column at another distillate rate, copied into the starting state of the case.\n\n"
      + `The figure collects ${MOVES.length} such starts.  The abscissa is the distance, in stages, between the front of the start and the front of the answer.  To the left, under 0.15 stages, every start ends in success, within ${Math.max(...NEAR.map((s) => s.iterations))} iterations.  Beyond half a stage every one is a cross.  In between the solver takes ${fastest} to ${slowest} iterations, and one start is given up.\n\n`
      + `Two tempting guides fail.  The norm of the start is one: the start with ${e(SMALLEST_STALLED.first)} stalls, and one with ${g(LARGEST_CONVERGED.first, 2)} ends in ${LARGEST_CONVERGED.iterations} iterations.  The distance in distillate rate is the other.  From 48 to 49 kmol/h the front moves ${f(Math.abs(near48.front0! - near48.front1!))} stages and the neighbor works.  From 49 to 49.9 it moves ${f(Math.abs(near49.front0! - near49.front1!))}, and the neighbor stalls.\n\n`
      + `Up to 50 kmol/h the one word is enough.  Above 50 the thermodynamic profile puts the front about two stages too low, and there a neighbor from further away from 50 is the better start.  From 52 to 51 kmol/h Newton needs ${from52.iterations} iterations.  That neighbor has to be solved once, by the march.  When a specification is moved in steps, the steps should be measured on the temperature profile.`,
    note: "In the engine: each run writes the interior of a converged column to `converged/internalStates/`; the same file under `0/internalStates/` starts the next run.",
  },
  {
    n: 8,
    title: "Reading a run that failed",
    body: "A run that fails leaves clues: the value at which the norm ended, and its trend.  The column of this section separates the same mixture on 12 stages, again with 50 kmol/h of distillate, and all four attempts fail.\n\nLook at the upper curves first.  They are still falling when they are given up.  A slow fall is the sign of a front on its way, and the cure is another start.  "
      + `Now look at the lowest curve.  It begins far down and then runs flat, at ${e(ATTEMPTS25[3]![LAST]!)}, for more than sixty iterations.  More iterations would change nothing there.  A flat curve is a floor, and it asks for a look at the specification.\n\n`
      + "The diagnosis printed by the run points there as well.  The distillate rate equals the toluene fed.  If both products are meant to be pure, only traces fix the place of the front.  The engine calls this specification near-singular, and it proposes a rate a few percent away.  "
      + `Is the matrix of the Newton step singular?  The diagnosis answers no.  Its condition number, which would grow without limit for a singular matrix, is ${e(CONDITION25)}, and the engine calls the direction of a step lost only above ${e(1e9, 1)}.\n\n`
      + `The column of 20 stages stands on the same specification.  It ended at ${e(ANSWER.attempts[1]!.last)}, just under the {@convergence-criterion|tolerance} of ${e(1e-9, 1)}.  It passed by a hair.`,
    leadsTo: { tool: "equations-to-result", toolLabel: "From equations to a result", stepTitle: "When to stop: tolerance and what \"converged\" says",
      body: "That section explains where a tolerance comes from and what a residual under it guarantees." },
  },
  {
    n: 9,
    title: "Zero residual, wrong column",
    body: `The last column separates water from 1-butanol.  Newton needs ${LIQUIDS.norm.length - 1} iterations and ends far below the tolerance.  It is as clean a finish as that of section 2.  The engine rejects it all the same.\n\nA small norm says that the equations hold.  It does not say that they are the right equations.  These allow one liquid on each stage, and water and butanol do not mix in all proportions.  `
      + "After convergence the engine therefore asks of the liquid of each stage whether it would rather split in two.  The answer is a number, the {@tangent-plane-distance|tangent-plane distance}.  Below zero, a second liquid lowers the {@gibbs-energy|Gibbs energy}.\n\nIn the figure the left curve is the clean finish.  The right bars are the test, and all twelve point below zero.  "
      + "The column that was solved so well consists of liquids that cannot exist.\n\nThe cure is again a declaration, this time of the physics: two liquids are allowed on a stage.  The solver starts from the one-liquid answer, and the rejected column becomes one that stands.",
    note: "In the engine: `liquidPhases two;`.",
    leadsTo: { tool: "how-many-phases", toolLabel: "How many phases?", stepTitle: "Tangent-plane distance",
      body: "That section derives the number and shows what its sign proves." },
  },
];

export const CONVERGENCE_LIMITS: readonly LessonLimit[] = [
  { id: "one-mixture", title: "One mixture for the stall",
    body: "All the stalled runs belong to toluene and n-hexadecane, an ideal liquid whose components boil 176 K apart.  Strongly non-ideal mixtures, columns with several feeds and reactive columns can stall for other reasons.  The rule of half a stage was read on this column and is not a general one." },
  { id: "counts", title: "Iteration counts",
    body: "The counts are those of the engine on the day of the recording.  Another version of the solver, or another computer, can move them by a few units." },
  { id: "march", title: "The march is counted, not drawn",
    body: "The engine keeps the iterates of each Newton solve, and the figures draw those.  Of the march it keeps the number of steps and the norm at its two ends." },
  { id: "floor", title: "Two columns on one specification",
    body: "The column of 20 stages passes the tolerance at 50 kmol/h and the one of 12 stages does not.  The runs show the difference and do not explain it." },
  { id: "no-measurement", title: "Nothing here is a measurement",
    body: "The chapter is about solving equations.  None of its columns is compared with a real one." },
];

export function convergenceQuiz(): QuizQuestion[] {
  const a = SMALLEST_STALLED, b = LARGEST_CONVERGED, r45 = shorterAt(45);
  return [
    { id: "convergence-norm", steps: [5, 7], origins: ["engine"],
      q: `Two starts of the same column, at two distillate rates, have residual norms of ${e(a.first)} and ${g(b.first, 2)}. Which one will finish first?`,
      options: ["the one with the smaller norm", "the one with the larger norm", "both need the same number of iterations", "the norm alone does not tell"], correct: 3,
      feedback: `The start with ${e(a.first)} was given up after ${a.iterations} iterations, because its front had almost ten stages to travel.  The one with ${g(b.first, 2)} finished in ${b.iterations}.  The norm ends the run, but it does not measure the way.`,
      hint: "Look for the start with the smallest norm among the crosses.", hintStep: 7 },
    { id: "convergence-sweeps", steps: [2], origins: ["engine", "page"],
      q: `The sweeps take ${SMALL.sweeps.length} passes on 3 stages and ${MODELS.sweeps.length} on 15, for the same mixture and tolerance. What changed?`,
      options: ["a larger share of the residual survives each pass", "the K-values became harder to compute", "the tolerance is tighter for a longer column", "the answer of the taller column is not unique"], correct: 0,
      feedback: `The share rises from ${g(SMALL_RATIO)} to ${g(LONG_RATIO)}.  A pass then removes only about a tenth of what is left.`,
      hint: "Compare the slopes of the two straight lines.", hintStep: 2 },
    { id: "convergence-seed", steps: [6, 7], origins: ["engine"],
      q: "What does it change to declare the thermodynamic profile as the start?",
      options: ["the model of the column", "the starting profile and nothing else", "the tolerance", "the number of iterations allowed"], correct: 1,
      feedback: "The equations, the method and the tolerance stay.  Only the point from which Newton starts is another.",
      hint: "Four attempts, one set of equations.", hintStep: 6 },
    { id: "convergence-neighbor", steps: [4, 7], origins: ["engine"],
      q: "A column is wanted at 51 kmol/h. Converged answers exist for 50 and for 52 kmol/h. Which is the better start?",
      options: ["50, because it was the harder one to solve", "either, because both are 1 kmol/h away", "52, because its front stands almost where it is wanted", "neither, because a neighbor never helps"], correct: 2,
      feedback: `The front of 52 has ${f(Math.abs(from52.front0! - from52.front1!))} stages to move, and Newton takes ${from52.iterations} iterations.  The front of 50 has almost ten stages to move, and the attempt is given up.`,
      hint: "Compare the three temperature profiles, not the three rates.", hintStep: 4 },
    { id: "convergence-floor", steps: [8], origins: ["engine"],
      q: `The norm of an attempt stands at ${e(ATTEMPTS25[3]![LAST]!)} for sixty iterations. What should be done first?`,
      options: ["allow more iterations", "loosen the tolerance until the run passes", "look at the specification", "add stages"], correct: 2,
      feedback: `A flat curve gains nothing from more iterations.  Here the distillate rate equaled the toluene fed.  At 45 kmol/h the same column converges in ${r45.iterations} iterations.`,
      hint: "Ask what is still changing.", hintStep: 8 },
    { id: "convergence-jump", steps: [3], origins: ["engine"],
      q: `The first solve ends below the tolerance, and the full model then starts at ${g(MODELS.fullLast[0]!, 2)}. Why?`,
      options: ["the first solve was wrong", "the energy balances are read for the first time", "the full model starts again from the feed temperature", "the tolerance was tightened"], correct: 1,
      feedback: "The first answer satisfies the rows it was asked to satisfy.  The new rows bring their own residuals, and four iterations close them.",
      hint: "Count the rows on each side of the jump.", hintStep: 3 },
    { id: "convergence-rejected", steps: [9], origins: ["engine"],
      q: `A column converges to a norm of ${e(LIQUIDS.norm[LIQUIDS.norm.length - 1]!)}. What is proved?`,
      options: ["the equations that were written hold", "the column would work as computed", "every stage has one liquid", "the model fits measured data"], correct: 0,
      feedback: "The norm speaks about the equations.  This column was rejected, because on all its stages one liquid would split into two.",
      hint: "Think of what the equations took for granted.", hintStep: 9 },
  ];
}
export const CONVERGENCE_QUIZ: readonly QuizQuestion[] = convergenceQuiz();
