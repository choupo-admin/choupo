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
  The "Where to feed" lesson, as DATA (the reason the column-design, McCabe and
  FUG lessons are data: prose is the part of a tool that rots with nothing
  failing, and an argument held as data can be asserted to still run).

  THE TASK, in one sentence: my column has N stages and must meet two
  purities; on which stage do I put the feed, and what does the wrong stage
  cost me in steam?

  THE ARGUMENT, in four cards.
    1. THE U.  At fixed stages and fixed purities the feed stage sets the
       reflux, and so the reboiler duty: a curve with one minimum and a flat
       floor, steep walls at the ends of the column.  The ENGINE's rigorous
       column answers, once per feed stage.
    2. WHY.  A feed stage too high or too low meets a liquid of another
       composition (separation already made is mixed away), and leaves a
       block of stages pinched against the feed.  Read on the engine's own
       stage profile.
    3. KIRKBRIDE.  The classical estimate of the feed stage, from the engine's
       shortcut column, set against the rigorous optimum: right to within a
       stage or two and a fraction of a percent of duty on a nearly ideal
       mixture, and far off on a mixture whose volatility collapses.
    4. THE OPTIMUM MOVES with the specification, the mixture and N: what to do
       in practice.

  NO NUMBER FROM THESE RUNS IS QUOTED HERE.  The badges, plots and tables carry
  the recorded engine run's own values (gui/src/case/feedStageRecorded.json,
  held by tests/feedStage.test.ts); a number copied into prose is a second
  home for a derived fact, and it drifts.

  ENGINE CLAIMS carry the file and line they were read at, and the test holds
  each to the text it claims (its CLAIMS table).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const FEED_STAGE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "At fixed stages and fixed purities, the feed stage sets the reflux",
    body: "A column has N equilibrium stages, counted from the top, and must make a "
      + "distillate and a bottoms of given purity. The feed enters on one of them, "
      + "the feed stage N_F, and that choice looks like a detail until it is varied. "
      + "Hold the specification fixed, both key purities, and ask for each feed "
      + "stage the reflux ratio R at which the column meets it. Two things are "
      + "unknown (the reflux R and the distillate rate D) and two are specified "
      + "(x_D and x_B), so the engine's designSpec, its outer driver that adjusts "
      + "named unknowns until named results hit their targets, solves two equations "
      + "in two unknowns with a Newton iteration on the whole column, once per feed "
      + "stage (DesignSpec.cpp:375). The purities it matches are the column's own "
      + "published x_D_LK and x_B_HK (DistillationColumn.cpp:726-727), so every "
      + "point is on specification and the points differ in one thing only, where "
      + "the feed enters. The reboiler duty follows from the reflux: it is the "
      + "column's overall first law closed on the reboiler "
      + "(DistillationColumn.cpp:7544). The page draws that duty against the feed "
      + "stage, and the shape is a U with a flat floor: a stage or two off the best "
      + "costs very little steam, while a feed near either end of the column "
      + "costs several times as much, because the column then has almost no "
      + "stages on one side of the feed. Drag the marker to read the reflux, the "
      + "duty and the percentage above the least duty of the sweep for any feed "
      + "stage.",
    formula: String.raw`\begin{aligned}
g(R, D;\, N, N_F) &= \begin{pmatrix} x_D(R, D;\, N, N_F) - x_D^{*} \\ x_B(R, D;\, N, N_F) - x_B^{*} \end{pmatrix} = 0\\[8pt]
\varepsilon(N_F) &= \frac{Q_\mathrm{reb}(N_F)}{Q_\mathrm{reb}^{*}} - 1
\end{aligned}`,
    where: [
      { sym: "g", means: "The pair of specification residuals (a vector of two numbers); the "
          + "designSpec drives both to zero.", unit: "dimensionless" },
      { sym: "R", means: "Reflux ratio: liquid returned to the top divided by distillate "
          + "taken off, L/D.", unit: "dimensionless" },
      { sym: "D", means: "Molar flow of the distillate.", unit: "kmol/h" },
      { sym: "N", means: "The number of equilibrium stages of the rigorous column "
          + "(the reboiler is the last stage, the total condenser is not a stage).",
        unit: "stages" },
      { sym: "N_F", means: "The feed stage, counted from the top; the page's one "
          + "independent variable.", unit: "stage number" },
      { sym: "x_D", means: "Mole fraction of the light key in the distillate the column "
          + "reaches.", unit: "dimensionless" },
      { sym: "x_D^{*}", means: "The specified light-key mole fraction of the distillate.",
        unit: "dimensionless" },
      { sym: "x_B", means: "Mole fraction of the heavy key in the bottoms the column "
          + "reaches.", unit: "dimensionless" },
      { sym: "x_B^{*}", means: "The specified heavy-key mole fraction of the bottoms.",
        unit: "dimensionless" },
      { sym: "\\varepsilon", means: "How far the reboiler duty at feed stage N_F lies above "
          + "the least duty of the sweep, as a fraction (the page prints it in percent).",
        unit: "dimensionless" },
      { sym: "Q_\\mathrm{reb}", means: "Reboiler duty the engine computed at that feed stage.",
        unit: "kW" },
      { sym: "Q_\\mathrm{reb}^{*}", means: "The least reboiler duty over the recorded feed stages: "
          + "the optimum of the sweep.", unit: "kW" },
    ],
    note: "The optimum is searched on the integer feed stages the engine was run at, "
      + "a grid and not a root. Every duty is that of the column's constant molar "
      + "overflow model, with the first law closed on the reboiler.",
  },
  {
    n: 2,
    title: "Why: the feed should meet a liquid of its own composition",
    body: "The feed is a mixture of a given composition z, and the stage it enters "
      + "carries a liquid of some composition x_f. If the two differ, the feed is "
      + "mixed into a liquid unlike itself, and separation the stages above or "
      + "below had already made is undone: the column pays for it with reflux. The "
      + "feed stage's own balance shows the mixing, the feed joining the liquid "
      + "from above and the vapour from below. Where the feed goes in too high, "
      + "the stages below it have nothing left to do: the liquid there changes "
      + "hardly at all from one stage to the next, a pinch in which a block of "
      + "stages works on nothing, and the same happens above the feed when it "
      + "goes in too low. The page reads this off the engine's own stage profile "
      + "(the liquid composition of every stage the rigorous column "
      + "published): the gap between the feed's composition and the liquid it "
      + "meets, and the length of the pinched block next to it. The block is "
      + "counted by a tolerance the page states, so it is the page's definition "
      + "of a plateau and not a property of the column. At the best feed stage the "
      + "profile bends smoothly through the feed and the gap is small. In the "
      + "McCabe-Thiele picture the best feed stage is the step that crosses the "
      + "intersection of the two operating lines, the point where the staircase "
      + "should change from one line to the other.",
    formula: String.raw`L_{f-1}\,x_{f-1} + V_{f+1}\,y_{f+1} + F\,z = L_f\,x_f + V_f\,y_f`,
    where: [
      { sym: "L_{f-1}", means: "Molar flow of liquid leaving the stage above the feed stage.",
        unit: "kmol/h" },
      { sym: "x_{f-1}", means: "Light-key mole fraction of that liquid.", unit: "dimensionless" },
      { sym: "V_{f+1}", means: "Molar flow of vapour arriving from the stage below the feed stage.",
        unit: "kmol/h" },
      { sym: "y_{f+1}", means: "Light-key mole fraction of that vapour.", unit: "dimensionless" },
      { sym: "F", means: "Molar flow of the feed.", unit: "kmol/h" },
      { sym: "z", means: "Light-key mole fraction of the feed.", unit: "dimensionless" },
      { sym: "L_f", means: "Molar flow of liquid leaving the feed stage.", unit: "kmol/h" },
      { sym: "x_f", means: "Light-key mole fraction of the liquid on the feed stage, the "
          + "liquid the feed meets.", unit: "dimensionless" },
      { sym: "V_f", means: "Molar flow of vapour leaving the feed stage.", unit: "kmol/h" },
      { sym: "y_f", means: "Light-key mole fraction of that vapour.", unit: "dimensionless" },
    ],
    note: "A profile is recorded for every feed stage of the first sweep only; the "
      + "other sweeps record the duty and the reflux.",
    leadsTo: {
      tool: "mccabe",
      toolLabel: "McCabe-Thiele",
      stepTitle: "The q-line: what the feed's condition does to the column",
      body: "The staircase of that page changes from one operating line to the other at "
        + "a step, and the feed stage is that step. Moving the feed there is moving "
        + "where the staircase switches lines.",
    },
  },
  {
    n: 3,
    title: "Kirkbride's estimate, and where it holds",
    body: "Before a rigorous column exists, the shortcut method places the feed with "
      + "Kirkbride's empirical equation: the ratio of the stages above the feed to "
      + "the stages below it follows the feed composition, the split of the two "
      + "keys between the products and the ratio of the product flows "
      + "(ShortcutColumn.cpp:313). The engine's shortcut column evaluates it "
      + "with an exponent fitted to data (ShortcutColumn.cpp:328) on the stage "
      + "count Gilliland's correlation gave (ShortcutColumn.cpp:306), and publishes "
      + "the stage counted from the top. The page ran that shortcut at the reflux "
      + "of each sweep's rigorous optimum, took the fraction of the column it "
      + "assigns above the feed, and carried the fraction onto the column of N "
      + "stages, rounded to a stage. Compared with the optimum found by the "
      + "sweep, on a nearly ideal mixture the estimate lands within a stage or two "
      + "and the duty of feeding there is a small fraction above the minimum. On "
      + "ethanol and water, whose relative volatility collapses towards the "
      + "azeotrope, the estimate puts the feed in the upper third of the column "
      + "while the rigorous optimum lies near the reboiler, and the duty of "
      + "feeding at the estimate is a multiple of the best. Both lines mark the "
      + "same lesson as the column design page: the shortcut is a first guess, "
      + "and a mixture far from ideal asks for the rigorous column to decide.",
    formula: String.raw`\frac{N_R}{N_S} = \left[\frac{z_{HK}}{z_{LK}}\left(\frac{x_{LK,B}}{x_{HK,D}}\right)^{2}\frac{B}{D}\right]^{0.206},
\qquad N_F^{\mathrm{K}} = \operatorname{round}\!\left(\frac{N_R}{N_R + N_S}\,N\right)`,
    where: [
      { sym: "N_R", means: "Stages of the rectifying section, above the feed.", unit: "stages" },
      { sym: "N_S", means: "Stages of the stripping section, below the feed.", unit: "stages" },
      { sym: "z_{HK}", means: "Mole fraction of the heavy key in the feed.", unit: "dimensionless" },
      { sym: "z_{LK}", means: "Mole fraction of the light key in the feed.", unit: "dimensionless" },
      { sym: "x_{LK,B}", means: "Mole fraction of the light key in the bottoms.", unit: "dimensionless" },
      { sym: "x_{HK,D}", means: "Mole fraction of the heavy key in the distillate.", unit: "dimensionless" },
      { sym: "B", means: "Molar flow of the bottoms.", unit: "kmol/h" },
      { sym: "D", means: "Molar flow of the distillate.", unit: "kmol/h" },
      { sym: "N_F^{\\mathrm{K}}", means: "Kirkbride's feed stage on the page's column of N stages, "
          + "the fraction N_R over (N_R plus N_S) times N, rounded.", unit: "stage number" },
      { sym: "N", means: "The stage count of the column the estimate is carried onto.",
        unit: "stages" },
    ],
    note: "The exponent in the equation is Kirkbride's fit, and it is an empirical "
      + "one; the page quotes the form the engine implements and nothing of "
      + "its derivation, because it has none.",
    leadsTo: {
      tool: "fug",
      toolLabel: "Shortcut distillation (FUG)",
      stepTitle: "What the shortcut buys, and what it cannot tell you",
      body: "That page runs the Fenske, Underwood, Gilliland and Kirkbride chain on a "
        + "mixture of your choosing and states the limit of the feed-stage "
        + "estimate in its own words.",
    },
  },
  {
    n: 4,
    title: "The optimum moves: with the specification, the mixture and the stage count",
    body: "The best feed stage is not a fixed fraction of the column. The page "
      + "normalises each sweep, the duty over its least duty against the feed "
      + "stage over the stage count, and lays the four on one plot: the minima do "
      + "not fall at the same place, and the walls differ in height. A sharper "
      + "specification flattens the floor in stages and raises the walls, "
      + "unsymmetrical products shift the optimum away from the middle, and the "
      + "non-ideal mixture puts it near the bottom of the column. In practice the "
      + "stage count is chosen first, from the shortcut or the cost, and then the "
      + "feed stage is swept on the rigorous column: a few runs around "
      + "Kirkbride's stage on a nearly ideal mixture, a full sweep on a non-ideal "
      + "one. The same search over an integer decision is what an optimiser does "
      + "when the feed stage is one variable among several, and the cost of a "
      + "misplaced feed read here tells how much that variable is worth: for a "
      + "good design, a stage or two of error is cheap, and five or more is not.",
    formula: String.raw`\left(\frac{N_F}{N},\ \frac{Q_\mathrm{reb}(N_F)}{Q_\mathrm{reb}^{*}}\right)`,
    where: [
      { sym: "N_F", means: "The feed stage, counted from the top.", unit: "stage number" },
      { sym: "N", means: "Stages of the column of that sweep.", unit: "stages" },
      { sym: "Q_\\mathrm{reb}", means: "Reboiler duty the engine computed at that feed stage.",
        unit: "kW" },
      { sym: "Q_\\mathrm{reb}^{*}", means: "The least reboiler duty of that sweep.", unit: "kW" },
    ],
    note: "The four curves are four recorded sweeps, not a family; between them the "
      + "page does not interpolate.",
  },
];

export const FEED_STAGE_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "recorded-run",
    title: "A recorded run, not a live one.",
    body: "Each point of a sweep is a designSpec of about twenty rigorous solves, so "
      + "the page reads a table the engine wrote once "
      + "(bin/curate/c560_feed_stage_table.py). Change the specification and the "
      + "table does not change; a scratch copy of the case "
      + "column21_design_curve_ethanol_water reproduces any point by editing "
      + "nStages and feedStage.",
  },
  {
    id: "constant-overflow",
    title: "Constant molar overflow, ideal vapour.",
    body: "The simultaneous column the recorded points come from solves the material "
      + "and equilibrium rows with constant molar overflow and an ideal-gas vapour, "
      + "and closes the first law on the reboiler (DistillationColumn.cpp:7544). "
      + "Its duties are those of that approximation; the run prints the "
      + "reboiler duty of its own envelope beside it, and the two differ.",
  },
  {
    id: "saturated-liquid-feed",
    title: "The feed is a saturated liquid throughout.",
    body: "All four sweeps feed a saturated liquid. A subcooled or partly vaporised "
      + "feed moves the optimum, because the feed's condition moves the "
      + "intersection of the operating lines, and no sweep here varies it.",
  },
  {
    id: "single-feed",
    title: "One feed and no side draw.",
    body: "The column has one feed and two products. Two feeds, a solvent and a "
      + "mixture, or a side draw, are different problems with a feed stage each, "
      + "and this page does not sweep them.",
  },
  {
    id: "equilibrium-stages",
    title: "The stages are ideal.",
    body: "Each stage is an equilibrium stage. With a Murphree efficiency below one "
      + "the number of trays scales, and the argument about the feed meeting its "
      + "own composition does not change; the recorded duties do not carry "
      + "an efficiency.",
  },
  {
    id: "kirkbride-range",
    title: "Kirkbride is an empirical fit with no guarantee of range.",
    body: "The equation was fitted to columns of its day and is run here at the "
      + "reflux of the rigorous optimum, which is a favourable use. For a very sharp "
      + "split it can fall outside the column; a feed stage outside the range from "
      + "the second stage to the last but one is the formula failing, not advice.",
  },
  {
    id: "duty-not-cost",
    title: "The criterion is reboiler duty at a fixed stage count.",
    body: "The optimum here is the feed stage of least steam for a column that "
      + "already has N stages. With the stage count free the criterion is the "
      + "annual cost of the column design page, and both the duty and the "
      + "capital move; the feed stage of least duty is then the right one for "
      + "whichever N is chosen.",
  },
];

/** The questions at the foot of the page, each testing a step and naming it. */
export const FEED_STAGE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "why-a-u", steps: [1],
    q: "The column has a fixed number of stages and a fixed specification. Why does the reboiler duty, plotted against the feed stage, have a minimum with steep walls at the two ends?",
    options: [
      "The engine adds a penalty when the feed is near the top or the bottom",
      "A feed near either end leaves almost no stages on one side of the feed, so the reflux needed to meet the same purities rises steeply",
      "The reboiler is smaller when the feed is near the top",
      "The distillate rate changes with the feed stage",
    ],
    correct: 1,
    feedback: "With the feed near an end, one section has almost no stages, so the "
      + "other must be driven with a large reflux to meet the same specification; "
      + "in the middle the two sections share the work and the duty is least "
      + "(step 1).",
  },
  {
    id: "plateau", steps: [2],
    q: "On the recorded liquid profile a run of stages next to the feed shows almost the same composition from one stage to the next. What does that mean?",
    options: [
      "The column is at total reflux",
      "Those stages are doing almost no separation: a pinch, which a misplaced feed leaves against itself",
      "The feed is a vapour",
      "The distillate is at its purity limit",
    ],
    correct: 1,
    feedback: "A block of stages whose liquid hardly changes works on nothing; it "
      + "is what a feed in the wrong place leaves on the other side of it, and "
      + "the reflux pays for the stages that cannot help (step 2).",
  },
  {
    id: "which-side", steps: [2],
    q: "The feed enters too high in the column, on a stage whose liquid is richer in the light key than the feed. Where does the pinched block sit?",
    options: [
      "Above the feed stage",
      "Below the feed stage, between the feed and the reboiler",
      "At the condenser",
      "A mixing loss only, and a smooth profile",
    ],
    correct: 1,
    feedback: "With the feed too high, the stages below it are the surplus ones: "
      + "the liquid there stays near the feed stage's composition, and the "
      + "recorded profile shows the plateau between the feed and the bottom "
      + "(step 2).",
  },
  {
    id: "kirkbride-trust", steps: [3],
    q: "When can Kirkbride's feed stage be trusted, and when must the rigorous column decide?",
    options: [
      "Always, since it is an exact equation",
      "On a nearly ideal mixture it lands within a stage or two of the rigorous optimum; on a strongly non-ideal mixture it can be far off, and a sweep on the rigorous column is needed",
      "Only for columns with more than fifty stages",
      "Only when the feed is a vapour",
    ],
    correct: 1,
    feedback: "The equation is an empirical fit built on a nearly constant "
      + "relative volatility; where that volatility collapses its basis "
      + "is gone, and the recorded ethanol and water sweep shows the miss "
      + "(step 3).",
  },
  {
    id: "one-stage-off", steps: [1, 4],
    q: "Near the best feed stage, what does feeding one stage away cost in steam, and what does feeding five away cost?",
    options: [
      "About the same: a few percent for both",
      "Under one percent for one stage, but the order of ten percent or more for five (read the page's table)",
      "Nothing for either, since the specification is met",
      "Double for one stage and ten times for five",
    ],
    correct: 1,
    feedback: "The floor of the U is flat, so a stage of error is cheap, and the "
      + "walls rise steeply: read the cost of one, two and five stages off the "
      + "table of the page (steps 1 and 4).",
  },
];
