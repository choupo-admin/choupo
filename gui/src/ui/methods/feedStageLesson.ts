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
  The chapter "Feed-stage location", as DATA (the reason the other lessons are
  data: prose is the part of a tool that rots with nothing failing, and an
  argument held as data can be asserted to still run).

  A HANDBOOK CHAPTER (C535, docs/design/c535-handbook-chapter.md): one section
  per quantity or method, titled by it; the relations as the engine evaluates
  them, with the file they were read in; the textbook form beside the engine's
  where the two differ.

    1. Optimum feed stage on the McCabe-Thiele diagram: the two operating
       lines of constant molar overflow, their intersection, the stage that
       straddles it.
    2. Feed condition and the q-line: the engine's q from the feed STREAM.
    3. Misplaced feed at fixed reflux: separation lost (the live sweep).
    4. Misplaced feed at fixed product purities: reflux and reboiler duty
       (the recorded designSpec sweeps).
    5. Composition matching: the liquid the feed meets.
    6. Kirkbride's estimate, from the engine's shortcut column.
    7. Variation of the optimum with specification, mixture and stage count.

  NO NUMBER OF A RUN IS QUOTED HERE.  The worked examples, plots and tables of
  FeedStageTool.tsx carry the engine's own values (live, or the recorded run
  gui/src/case/feedStageRecorded.json, held by tests/feedStage.test.ts); a
  number copied into prose is a second home for a derived fact, and it drifts.

  ENGINE CLAIMS name the source file, and the test holds each to a text that
  file contains (its CLAIMS table).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The chapter's opening paragraph: its summary. */
export const FEED_STAGE_OPENING = "The feed stage \\(N_F\\) of a distillation column is the "
  + "equilibrium stage, counted from the top, on which the feed enters. For a column of \\(N\\) "
  + "stages it is a design variable with an optimum: on the McCabe-Thiele diagram the optimum is "
  + "the stage whose step crosses the intersection of the rectifying and stripping operating "
  + "lines, a point fixed by the reflux ratio \\(R\\) and by the feed quality \\(q\\) through the "
  + "q-line. A feed placed elsewhere leaves stages working against a pinch; at a fixed reflux the "
  + "column then makes less pure products, and at fixed purities it needs more reflux and reboiler "
  + "duty. The diagram below is the engine's rigorous column (benzene and toluene, constant molar "
  + "overflow) solved once per feed stage for the controls beside it.";

export const FEED_STAGE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Optimum feed stage on the McCabe-Thiele diagram",
    body: "Stages are counted from the top. With a {@total-condenser|total condenser} the vapour leaving stage 1 "
      + "has the distillate composition, and the reboiler is stage \\(N\\), whose liquid is the "
      + "bottoms. Under constant molar overflow the liquid and vapour flows are constant within "
      + "each section, so the compositions of the streams passing between two stages, the liquid "
      + "\\(x_j\\) leaving stage \\(j\\) and the vapour \\(y_{j+1}\\) rising to it, lie on a "
      + "straight {@operating-line|operating line}: the rectifying line above the feed and the stripping line below "
      + "it. The streams leaving one stage, \\(x_j\\) and \\(y_j\\), lie on the equilibrium curve. "
      + "A column is the staircase between the curve and the lines. The two lines meet at one "
      + "point, of abscissa \\(x_I\\). A step taken on the rectifying line past that point, or on "
      + "the stripping line before it, is shorter than the step the other line allows, so the "
      + "largest separation for a given number of stages is obtained when the staircase changes "
      + "line at the step that crosses the intersection. The engine's simultaneous column "
      + "(DistillationColumn.cpp, model simultaneous) solves the {@component-balance|component balances} and the "
      + "equilibrium relations of every stage with these constant flows. It adds the liquid part "
      + "of the feed, \\(qF\\), to the liquid of stage \\(N_F\\), so the liquid leaving the feed "
      + "stage is already on the stripping line: in the engine's count the optimum feed stage is "
      + "the first stage whose liquid composition is at or below \\(x_I\\). The textbook "
      + "construction states the same rule on the drawing; numbering conventions that count "
      + "the condenser, or that place the feed between two trays, differ from the engine's by "
      + "one. The figure draws the engine's stage compositions, and over them the two lines "
      + "computed from the engine's own flows and product compositions.",
    formula: String.raw`\begin{aligned}
y_{j+1} &= \frac{R}{R+1}\,x_j + \frac{x_D}{R+1} && (j < N_F)\\[6pt]
y_{j+1} &= \frac{L'}{V'}\,x_j - \frac{B}{V'}\,x_B && (j \ge N_F)\\[6pt]
L' &= R\,D + q\,F, \qquad V' = L' - B\\[6pt]
x_{N_F} &\le x_I < x_{N_F - 1}
\end{aligned}`,
    where: [
      { sym: "y_{j+1}", means: "Light-key mole fraction of the vapour rising from stage j+1 to stage j.",
        unit: "dimensionless" },
      { sym: "x_j", means: "Light-key mole fraction of the liquid leaving stage j.", unit: "dimensionless" },
      { sym: "j", means: "Stage number, counted from the top; the reboiler is stage N.", unit: "stage number" },
      { sym: "R", means: "Reflux ratio: liquid returned to the top divided by distillate taken off, L/D.",
        unit: "dimensionless" },
      { sym: "x_D", means: "Light-key mole fraction of the distillate.", unit: "dimensionless" },
      { sym: "N_F", means: "The feed stage, counted from the top.", unit: "stage number" },
      { sym: "L'", means: "Molar flow of liquid below the feed.", unit: "kmol/h" },
      { sym: "V'", means: "Molar flow of vapour below the feed, the boil-up.", unit: "kmol/h" },
      { sym: "B", means: "Molar flow of the bottoms.", unit: "kmol/h" },
      { sym: "x_B", means: "Light-key mole fraction of the bottoms.", unit: "dimensionless" },
      { sym: "D", means: "Molar flow of the distillate.", unit: "kmol/h" },
      { sym: "q", means: "Feed quality: the moles of liquid the feed adds to the feed stage per mole of feed.",
        unit: "dimensionless" },
      { sym: "F", means: "Molar flow of the feed.", unit: "kmol/h" },
      { sym: "x_I", means: "Abscissa of the intersection of the two operating lines.", unit: "dimensionless" },
      { sym: "x_{N_F}", means: "Light-key mole fraction of the liquid leaving the feed stage.",
        unit: "dimensionless" },
      { sym: "x_{N_F - 1}", means: "Light-key mole fraction of the liquid leaving the stage above the feed stage.",
        unit: "dimensionless" },
    ],
    note: "Validity: constant molar overflow, which holds when the molar latent heats of the "
      + "components are close and heat effects are small. The engine's model with stage energy "
      + "balances is model fullMESH; its passing streams leave the straight lines.",
    leadsTo: {
      tool: "mccabe",
      toolLabel: "McCabe-Thiele",
      stepTitle: "q-line and feed condition",
      body: "The McCabe-Thiele chapter draws the same construction from an equilibrium curve "
        + "and a chosen reflux, with the staircase changing line at the intersection.",
    },
  },
  {
    n: 2,
    title: "Feed condition and the q-line",
    body: "The feed quality \\(q\\) is the fraction of a mole of feed that joins the liquid on "
      + "the feed stage. A {@saturation|saturated liquid} has \\(q = 1\\), a saturated vapour \\(q = 0\\); a "
      + "{@subcooling|subcooled} liquid has \\(q > 1\\), because it condenses vapour on the feed stage, and a "
      + "{@superheat|superheated} vapour has \\(q < 0\\). The locus of the intersections of the two operating "
      + "lines, as the reflux varies, is the q-line: it passes through the point \\((z, z)\\) on "
      + "the diagonal with slope \\(q/(q-1)\\), vertical for a saturated liquid and horizontal for "
      + "a saturated vapour. The feed condition therefore moves the intersection, and with it the "
      + "optimum feed stage: a colder feed moves it up the column, a more vaporised feed down. "
      + "The engine takes \\(q\\) from the feed stream and from no declared number "
      + "(DistillationColumn.cpp). For a single-phase feed it evaluates the enthalpic definition "
      + "below, with the saturated liquid at the {@bubble-point|bubble point} and the saturated vapour at the dew "
      + "point of the feed composition, both at the column pressure, and the feed enthalpy at the "
      + "feed's own pressure. For a feed that arrives in two phases it uses the molar liquid "
      + "fraction of the feed's flash, \\(q = 1 - \\psi\\). The textbook applies the enthalpic "
      + "definition in the two-phase region as well; for a mixture the two values differ slightly, "
      + "because the two phases of a partly vaporised feed have other compositions than the "
      + "saturated feed. A feedQuality declared in the column that contradicts the stream "
      + "stops the run with a message naming both values. The page reads \\(q\\) from the column's own traffic, as the "
      + "balance around the feed stage gives it.",
    formula: String.raw`\begin{aligned}
q &= \frac{H_{V} - H_F}{H_{V} - H_{L}}\\[6pt]
y &= \frac{q}{q-1}\,x - \frac{z}{q-1}\\[6pt]
q &= \frac{V' + B - R\,D}{F}
\end{aligned}`,
    where: [
      { sym: "H_{V}", means: "Molar enthalpy of the feed composition as saturated vapour at its {@dew-point|dew point}, at the column pressure.",
        unit: "J/mol" },
      { sym: "H_F", means: "Molar enthalpy of the feed as it arrives.", unit: "J/mol" },
      { sym: "H_{L}", means: "Molar enthalpy of the feed composition as saturated liquid at its bubble point, at the column pressure.",
        unit: "J/mol" },
      { sym: "y", means: "Ordinate of the q-line: vapour mole fraction of the light key.", unit: "dimensionless" },
      { sym: "x", means: "Abscissa of the q-line: liquid mole fraction of the light key.", unit: "dimensionless" },
      { sym: "z", means: "Light-key mole fraction of the feed.", unit: "dimensionless" },
      { sym: "\\psi", means: "Molar vapour fraction of a two-phase feed, from its flash.", unit: "dimensionless" },
    ],
    note: "The third relation is the page's: the total balance below the feed, with the engine's "
      + "published boil-up. Where the run publishes its enthalpic q the example prints both.",
  },
  {
    n: 3,
    title: "Misplaced feed at fixed reflux",
    body: "A column in operation has its stage count and, at a given reflux ratio and distillate "
      + "rate, its internal flows fixed. Both operating lines are then fixed in slope, and the "
      + "feed stage decides only where the staircase changes line. With the feed above the "
      + "optimum the staircase leaves the rectifying line early and continues on the stripping "
      + "line where that line lies close to the equilibrium curve: the steps shorten, and the "
      + "stages just below the feed change the composition very little. With the feed below the "
      + "optimum the staircase stays on the rectifying line past the intersection and the short "
      + "steps are above the feed. In both cases fewer stages do useful work and both products "
      + "are less pure. At a fixed distillate rate the light-key balance ties the two {@purity|purities}, "
      + "so one number measures the loss; the page uses the distillate purity. The textbook "
      + "states the same penalty at fixed purities and reflux as extra stages. The engine's "
      + "column is a rating model, with \\(N\\) and \\(N_F\\) as inputs, so the penalty appears "
      + "in the products. The reboiler duty changes little along this sweep, because the boil-up "
      + "is fixed by \\(R\\), \\(D\\) and \\(q\\). Each point of the sweep is one solution of the "
      + "column by {@newton-method|Newton's method} on all stages, run in the browser.",
    formula: String.raw`\Delta x_D(N_F) = x_D^{\max} - x_D(N_F), \qquad D\,x_D + B\,x_B = F\,z`,
    where: [
      { sym: "\\Delta x_D", means: "Loss of distillate purity at feed stage N_F against the best feed stage of the sweep.",
        unit: "dimensionless" },
      { sym: "x_D^{\\max}", means: "The highest distillate purity over the feed stages of the sweep.",
        unit: "dimensionless" },
      { sym: "N", means: "The number of {@equilibrium-stage|equilibrium stages} of the column, the reboiler included; "
          + "the total condenser is outside the count.", unit: "stages" },
    ],
    note: "The best feed stage of the sweep is found on integer stages; when two neighbouring "
      + "stages straddle the intersection almost evenly, their purities are nearly equal.",
  },
  {
    n: 4,
    title: "Misplaced feed at fixed product purities",
    body: "In design the two product purities are specified and the feed stage is chosen for a "
      + "column of \\(N\\) stages. For each feed stage the reflux ratio \\(R\\) and the "
      + "distillate rate \\(D\\) at which the column meets both purities are then unknown. The "
      + "engine's designSpec, the outer driver that adjusts named unknowns until named results "
      + "reach their targets, solves these two equations in two unknowns by a Newton iteration "
      + "around the whole column (DesignSpec.cpp), once per feed stage. The purities it matches "
      + "are the column's published light-key fraction of the distillate and heavy-key fraction "
      + "of the bottoms (DistillationColumn.cpp), so every point is on specification and the "
      + "points differ only in the feed stage. The reboiler duty follows from the reflux: the "
      + "engine closes the column's overall energy balance on the reboiler. Plotted against the "
      + "feed stage, the duty has one minimum. Near the minimum the curve is flat, and a stage "
      + "or two of error costs little; towards either end of the column it rises steeply, "
      + "because one section is left with very few stages and the reflux must supply the "
      + "separation. The sweeps shown are recorded runs.",
    formula: String.raw`\begin{aligned}
g(R, D;\, N, N_F) &= \begin{pmatrix} x_D(R, D;\, N, N_F) - x_D^{*} \\ x_{B,HK}(R, D;\, N, N_F) - x_{B,HK}^{*} \end{pmatrix} = 0\\[8pt]
\varepsilon(N_F) &= \frac{Q_\mathrm{reb}(N_F)}{Q_\mathrm{reb}^{*}} - 1
\end{aligned}`,
    where: [
      { sym: "g", means: "The pair of specification {@residual|residuals}; the designSpec drives both to zero.",
        unit: "dimensionless" },
      { sym: "x_D^{*}", means: "The specified light-key mole fraction of the distillate.",
        unit: "dimensionless" },
      { sym: "x_{B,HK}", means: "Mole fraction of the heavy key in the bottoms the column reaches.",
        unit: "dimensionless" },
      { sym: "x_{B,HK}^{*}", means: "The specified heavy-key mole fraction of the bottoms.",
        unit: "dimensionless" },
      { sym: "\\varepsilon", means: "Excess of the reboiler duty at feed stage N_F over the least duty of the sweep, "
          + "as a fraction (the page prints it in per cent).", unit: "dimensionless" },
      { sym: "Q_\\mathrm{reb}", means: "Reboiler duty the engine computed at that feed stage.",
        unit: "kW" },
      { sym: "Q_\\mathrm{reb}^{*}", means: "The least reboiler duty over the recorded feed stages.", unit: "kW" },
    ],
    note: "The optimum is searched on the integer feed stages the engine was run at, a grid. "
      + "Every duty is that of the constant molar overflow model, with the column's energy "
      + "balance closed on the reboiler.",
  },
  {
    n: 5,
    title: "Composition matching",
    body: "The intersection rule has an equivalent statement in terms of the stage profile: the "
      + "feed should enter where the liquid on the stage has nearly the composition of the "
      + "liquid part of the feed, for a saturated liquid the feed composition \\(z\\) itself. "
      + "The balance of the feed stage shows why. The feed joins the liquid from the stage above "
      + "and the vapour from the stage below; when its composition differs from theirs, it is "
      + "mixed with streams the stages above or below had already separated, and that separation "
      + "is made again at the cost of reflux. The profile also shows the {@composition-pinch|pinch}. With the feed "
      + "too high, the liquid on the stages below it changes very little from one stage to the "
      + "next, and with the feed too low the same block appears above it. The page reads both "
      + "quantities from the engine's stage profile of each recorded column: the gap between the "
      + "feed composition and the liquid on the feed stage, and the length of the block of "
      + "nearly constant composition next to it. The block is counted with a {@convergence-criterion|tolerance} stated "
      + "under the table, so its length is a definition of the page. For a binary mixture, "
      + "matching the composition and crossing the intersection select the same stage or its "
      + "neighbour. For a multicomponent mixture the liquid on a stage cannot equal the feed in "
      + "every component, and the rule is applied to the ratio of the two key components.",
    formula: String.raw`L_{f-1}\,x_{f-1} + V_{f+1}\,y_{f+1} + F\,z = L_f\,x_f + V_f\,y_f`,
    where: [
      { sym: "L_{f-1}", means: "Molar flow of liquid leaving the stage above the feed stage.",
        unit: "kmol/h" },
      { sym: "x_{f-1}", means: "Light-key mole fraction of that liquid.", unit: "dimensionless" },
      { sym: "V_{f+1}", means: "Molar flow of vapour arriving from the stage below the feed stage.",
        unit: "kmol/h" },
      { sym: "y_{f+1}", means: "Light-key mole fraction of that vapour.", unit: "dimensionless" },
      { sym: "L_f", means: "Molar flow of liquid leaving the feed stage.", unit: "kmol/h" },
      { sym: "x_f", means: "Light-key mole fraction of the liquid on the feed stage.", unit: "dimensionless" },
      { sym: "V_f", means: "Molar flow of vapour leaving the feed stage.", unit: "kmol/h" },
      { sym: "y_f", means: "Light-key mole fraction of that vapour.", unit: "dimensionless" },
    ],
    note: "A profile is recorded for every feed stage of the first sweep; the other sweeps record "
      + "the duty and the reflux.",
  },
  {
    n: 6,
    title: "Kirkbride's estimate",
    body: "Before a rigorous column exists, the shortcut method places the feed with Kirkbride's "
      + "empirical equation: the ratio of the stages above the feed to the stages below it is a "
      + "function of the feed composition, of the split of the two keys between the products and "
      + "of the ratio of the product flows. The engine's shortcut column (ShortcutColumn.cpp) "
      + "evaluates it with the exponent of the original fit, on the stage count \\(N_G\\) that "
      + "Gilliland's correlation gives in Molokanov's form, and publishes as its feed stage the "
      + "number of stages above the feed, \\(N_R = N_G - N_S\\), a real number on a real stage "
      + "count. Textbooks that place the feed on the tray below the rectifying section read one "
      + "stage more. To compare with the rigorous column the page ran the shortcut at the reflux "
      + "of each sweep's rigorous optimum, took the fraction of the column it assigns above the "
      + "feed, and carried that fraction onto the column of \\(N\\) stages, rounded to a stage. "
      + "On a nearly ideal mixture the estimate falls within a stage or two of the optimum of the "
      + "sweep, and the duty of feeding there is a small fraction above the minimum. On ethanol "
      + "and water, whose {@relative-volatility|relative volatility} falls towards the {@azeotrope|azeotrope}, the estimate puts the "
      + "feed in the upper part of the column while the rigorous optimum lies near the reboiler, "
      + "and the duty of feeding at the estimate is a multiple of the least duty.",
    formula: String.raw`\frac{N_R}{N_S} = \left[\frac{z_{HK}}{z_{LK}}\left(\frac{x_{LK,B}}{x_{HK,D}}\right)^{2}\frac{B}{D}\right]^{0.206},
\qquad N_R + N_S = N_G,
\qquad N_F^{\mathrm{K}} = \operatorname{round}\!\left(\frac{N_R}{N_G}\,N\right)`,
    where: [
      { sym: "N_R", means: "Stages of the rectifying section, above the feed.", unit: "stages" },
      { sym: "N_S", means: "Stages of the stripping section, below the feed.", unit: "stages" },
      { sym: "z_{HK}", means: "Mole fraction of the heavy key in the feed.", unit: "dimensionless" },
      { sym: "z_{LK}", means: "Mole fraction of the light key in the feed.", unit: "dimensionless" },
      { sym: "x_{LK,B}", means: "Mole fraction of the light key in the bottoms.", unit: "dimensionless" },
      { sym: "x_{HK,D}", means: "Mole fraction of the heavy key in the distillate.", unit: "dimensionless" },
      { sym: "N_G", means: "Stage count of the shortcut column, from Gilliland's correlation.", unit: "stages" },
      { sym: "N_F^{\\mathrm{K}}", means: "Kirkbride's feed stage carried onto the column of N stages.",
        unit: "stage number" },
    ],
    note: "The exponent is an empirical fit. Validity: one feed, two products, a relative "
      + "volatility that varies little along the column.",
    leadsTo: {
      tool: "fug",
      toolLabel: "Shortcut column design (FUG)",
      stepTitle: "Feed stage: the Kirkbride equation",
      body: "The shortcut chapter runs the {@fenske-equation|Fenske}, Underwood, Gilliland and Kirkbride chain "
        + "on an equimolar benzene and toluene feed and states the range of the feed-stage estimate.",
    },
  },
  {
    n: 7,
    title: "Variation of the optimum feed stage",
    body: "The optimum feed stage is a property of the whole specification, and its position as a "
      + "fraction of the column varies. The page normalises each recorded sweep, the duty over "
      + "its least duty against the feed stage over the stage count, and plots the four "
      + "together. A sharper specification widens the flat region in stages and raises the ends; "
      + "unsymmetrical product purities move the optimum away from the middle; the non-ideal "
      + "mixture puts it near the bottom of the column. The design procedure that follows is to "
      + "choose the stage count first, from the shortcut or from cost, and then to sweep the feed "
      + "stage on the rigorous column: a few runs around Kirkbride's stage for a nearly ideal "
      + "mixture, the full range for a non-ideal one. When an optimiser varies the feed stage "
      + "with other variables it performs the same search over an integer, and the table of the "
      + "cost of one, two and five stages of error gives the sensitivity of the duty to that "
      + "variable.",
    formula: String.raw`\left(\frac{N_F}{N},\ \frac{Q_\mathrm{reb}(N_F)}{Q_\mathrm{reb}^{*}}\right)`,
    where: [],
    note: "The four curves are four recorded sweeps; the page draws each through its own points "
      + "and interpolates nothing between sweeps.",
  },
];

export const FEED_STAGE_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "recorded-run",
    title: "Recorded sweeps at fixed purities",
    body: "Each point of a sweep at fixed purities is a designSpec of about twenty rigorous "
      + "solves, so the page reads a table the engine wrote once "
      + "(bin/curate/c560_feed_stage_table.py). The controls of the live column leave that "
      + "table unchanged; a scratch copy of the case column21_design_curve_ethanol_water "
      + "reproduces any point by editing nStages and feedStage.",
  },
  {
    id: "constant-overflow",
    title: "Constant molar overflow and ideal-gas vapour",
    body: "The simultaneous column behind every run of this chapter solves the material and "
      + "equilibrium equations with constant molar overflow and an ideal-gas vapour, and closes "
      + "the column's energy balance on the reboiler (DistillationColumn.cpp). Its duties are "
      + "those of that approximation; the run prints the reboiler duty of the reboiler's own "
      + "envelope beside it, and the two differ.",
  },
  {
    id: "saturated-liquid-feed",
    title: "Feed condition of the recorded sweeps",
    body: "All four recorded sweeps feed a saturated liquid. The live column varies the feed "
      + "temperature, and with it the feed quality, for benzene and toluene only.",
  },
  {
    id: "single-feed",
    title: "One feed and two products",
    body: "The column has one feed and two products. Two feeds, a solvent and a mixture, or a "
      + "side draw are other problems with a feed stage each, outside this chapter.",
  },
  {
    id: "equilibrium-stages",
    title: "Stages assumed ideal",
    body: "Each stage is an equilibrium stage. With a Murphree efficiency below one the number "
      + "of trays scales and the intersection rule is unchanged; the duties shown carry an "
      + "efficiency of one.",
  },
  {
    id: "kirkbride-range",
    title: "Range of Kirkbride's equation",
    body: "The equation is an empirical fit, run here at the reflux of the rigorous optimum, a "
      + "favourable use. For a very sharp split it can give a stage outside the column; a feed "
      + "stage outside the range from the second stage to the last but one is the equation "
      + "outside its range.",
  },
  {
    id: "duty-not-cost",
    title: "Reboiler duty as the criterion",
    body: "The optimum of the recorded sweeps is the feed stage of least reboiler duty for a "
      + "column that already has N stages. With the stage count free the criterion is the "
      + "annual cost, in which both the duty and the capital move; the feed stage of least duty "
      + "is then the one to use for whichever N is chosen.",
  },
];

/** The problems at the foot of the chapter, each naming the sections it draws on. */
export const FEED_STAGE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "why-a-u", steps: [4],
    q: "A column has a fixed number of stages and fixed product purities. Why does the reboiler duty, plotted against the feed stage, have a minimum and rise steeply towards the two ends?",
    options: [
      "The engine adds a penalty when the feed is near the top or the bottom",
      "A feed near either end leaves almost no stages on one side of the feed, so the reflux needed to meet the same purities rises steeply",
      "The reboiler is smaller when the feed is near the top",
      "The distillate rate changes with the feed stage",
    ],
    correct: 1,
    feedback: "With the feed near an end, one section has almost no stages, so the "
      + "other must be driven with a large reflux to meet the same specification; "
      + "near the middle the two sections share the separation and the duty is least.",
  },
  {
    id: "plateau", steps: [5],
    q: "On the liquid profile of a column, a run of stages next to the feed shows almost the same composition from one stage to the next. What does that indicate?",
    options: [
      "The column is at total reflux",
      "Those stages make almost no separation: a pinch, which a misplaced feed produces next to itself",
      "The feed is a vapour",
      "The distillate is at its purity limit",
    ],
    correct: 1,
    feedback: "A block of stages whose liquid hardly changes separates almost nothing; it "
      + "appears on one side of a misplaced feed, and the reflux makes up for those stages.",
  },
  {
    id: "which-side", steps: [3, 5],
    q: "The feed enters too high in the column, on a stage whose liquid is richer in the light key than the feed. Where is the block of nearly constant composition?",
    options: [
      "Above the feed stage",
      "Below the feed stage, between the feed and the reboiler",
      "At the condenser",
      "Nowhere: the profile stays smooth",
    ],
    correct: 1,
    feedback: "With the feed too high the staircase continues on the stripping line "
      + "close to the equilibrium curve, so the stages below the feed are the short "
      + "steps: the liquid there stays near the feed stage's composition.",
  },
  {
    id: "kirkbride-trust", steps: [6],
    q: "For which mixtures does Kirkbride's feed stage fall close to the rigorous optimum, and for which must the rigorous column decide?",
    options: [
      "For all mixtures, since it is an exact equation",
      "For a nearly ideal mixture it falls within a stage or two of the rigorous optimum; for a strongly non-ideal mixture it can be far off, and a sweep on the rigorous column is needed",
      "Only for columns with more than fifty stages",
      "Only when the feed is a vapour",
    ],
    correct: 1,
    feedback: "The equation is an empirical fit that assumes a nearly constant "
      + "relative volatility; where the volatility falls towards an azeotrope the "
      + "assumption fails, as the recorded ethanol and water sweep shows.",
  },
  {
    id: "one-stage-off", steps: [4, 7],
    q: "Near the optimum feed stage of the recorded sweeps, what does feeding one stage away cost in reboiler duty, and what does feeding five stages away cost?",
    options: [
      "About the same: a few per cent for both",
      "Under one per cent for one stage, of the order of ten per cent or more for five (the table of the last example)",
      "Nothing for either, since the specification is met",
      "Double for one stage and ten times for five",
    ],
    correct: 1,
    feedback: "The duty curve is flat near its minimum, so one stage of error costs "
      + "little, and it rises steeply further out: the table gives the cost of one, two "
      + "and five stages for each sweep.",
  },
];
