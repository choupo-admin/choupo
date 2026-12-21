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
  The column-control chapter, as DATA, for the same reason the McCabe, Kremser
  and Hunter-Nash ones are: prose is the part of a tool that rots with nothing
  failing, and an argument held as data can be asserted to still run end to
  end.

  FORM.  A handbook chapter (C535): the opening paragraph, the figure with its
  controls, then one section per quantity or method, worked examples drawn by
  ColumnControlTool.tsx from the engine's run, problems, limits.

  THE ONE THING THAT MAKES THIS CHAPTER DIFFERENT FROM ITS SIBLINGS.  The
  others construct an answer (a staircase, a triangle, a recovery).  This one
  is of the SELECTION kind: the structures it lists are all in use, and the
  chapter states what each one frees and what the choice depends on, without
  ranking them.

  WHAT THIS FILE MAY AND MAY NOT SAY.  It may state the DEGREES-OF-FREEDOM
  arithmetic and the NAMING CONVENTION that follows from it, because those are
  a count and a definition -- the same count the Theory Guide's
  `sec:column-control` derives.  It may NOT state a rule of thumb, a
  threshold, a ranking or a preference: those live as cited records under
  data/standards/heuristics/ and reach the screen through
  columnControlRecords.ts, each with its author, its validity domain and what
  it does not cover.  A preference typed here would be a claim with no author.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The opening paragraph: the chapter's summary.  Its symbols are set as math. */
export const COLUMN_CONTROL_OPENING =
  "A two-product distillation column with a total condenser has five manipulable flows "
  + "(condenser duty, distillate \\(D\\), reflux \\(L\\), boilup \\(V\\), bottoms \\(B\\)); "
  + "pressure and the two liquid levels take three of them, and the two that remain serve "
  + "composition control.  The control structure is named after that pair (LV, DV, LB, DB, "
  + "(L/D)(V/B)).  A composition loop commonly measures a tray temperature, and the sensing "
  + "tray is selected by the slope of the temperature profile or by the response of each "
  + "tray temperature to the manipulated variable.  The chapter draws each structure over a "
  + "solved column, computes both tray criteria from the engine's stage temperatures, and "
  + "quotes the published heuristics with the conditions under which each was asserted.";

export const COLUMN_CONTROL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Degrees of freedom of a two-product column",
    body: "Around a two-product column with a {@total-condenser|total condenser} there are five "
      + "manipulable flows, and in that configuration no more (a feed preheater, a side draw "
      + "or a vapour distillate each adds one): the condenser duty (the coolant valve), the "
      + "distillate D, the reflux L, the boilup V (the reboiler heat valve) and the bottoms B.  "
      + "Three quantities are held in every structure.  Pressure is controlled, because every "
      + "temperature on the column is read against it.  The reflux-drum level and the sump "
      + "level are controlled, because an inventory without a loop on it empties or floods the "
      + "vessel.  Three valves are spent before composition is considered, and two remain.",
    formula: String.raw`\begin{array}{lrl}
\text{valves around the column} & 5 & \text{condenser duty} \cdot D \cdot L \cdot V \cdot B\\
\text{inventories, held in every structure} & -3 & \text{pressure} \cdot \text{drum level} \cdot \text{sump level}\\
\hline
\text{left for composition} & 2 & \longrightarrow \text{ a } 2 \times 2 \text{ problem}
\end{array}`,
    where: [
      { sym: "D", means: "The distillate: the top product drawn off the "
        + "reflux drum.  One of the five manipulable flows around a "
        + "two-product column.", unit: "kmol/s" },
      { sym: "L", means: "The reflux: liquid returned from the drum to the "
        + "top of the column (here a column reflux, not the water flow of the "
        + "cooling-tower chapter or the solvent flow of the absorber chapter).",
        unit: "kmol/s" },
      { sym: "V", means: "The boilup: vapour generated by the reboiler, "
        + "manipulated through the reboiler heat valve.", unit: "kmol/s" },
      { sym: "B", means: "The bottoms product leaving the sump.",
        unit: "kmol/s" },
    ],
    note: "Each level is held by a stream leaving its vessel, so the two level loops "
      + "use product or internal-flow valves.  Two handles and two compositions form a "
      + "problem small enough to enumerate completely; the enumeration is the next section.",
  },
  {
    n: 2,
    title: "Control structures and their names",
    body: "A structure is fixed by the valve that holds the drum level and the valve that "
      + "holds the sump level; the remaining pair is available to composition control, "
      + "and the structure is named after that pair.  LV holds the levels with the two "
      + "products, leaving reflux and boilup for composition, and is the conventional "
      + "arrangement.  DV holds the drum level with the reflux, which frees D for the top "
      + "composition.  LB holds the sump level with the boilup, which frees B.  DB holds "
      + "both levels with the internal flows and frees both products.  (L/D)(V/B) keeps the "
      + "levels of LV and drives each composition loop through a ratio station, so a change "
      + "of throughput moves both members of a pair together.  Single-ended LV closes one "
      + "composition loop only.",
    formula: String.raw`\begin{array}{llll}
\text{name} & \text{free for composition} & \text{drum level on} & \text{sump level on}\\
\hline
\text{LV} & L,\ V & D & B\\
\text{LB} & L,\ B & D & V\\
\text{DV} & D,\ V & L & B\\
\text{DB} & D,\ B & L & V\\
(L/D)(V/B) & L,\ V \text{ as ratios} & D & B
\end{array}`,
    where: [
      { sym: "L/D", means: "The reflux ratio used as a handle in its own "
        + "right, in place of the reflux flow.  A ratio structure moves both flows "
        + "together, which makes the last row of the table a different arrangement "
        + "from the first.", unit: "-" },
      { sym: "V/B", means: "The boilup ratio, the sump-end counterpart of "
        + "L/D.", unit: "-" },
    ],
    note: "The cross-section of the chart draws these arrangements; changing the "
      + "structure moves the signal lines and changes no equation.  Each structure and "
      + "each wiring is read from the catalogue records, not from this text.",
  },
  {
    n: 3,
    title: "Interaction of the composition loops",
    body: "The two handles are not independent inputs to independent halves of the "
      + "equipment.  An increase of reflux purifies the top and changes the bottom; an "
      + "increase of boilup acts from the other end.  Each loop is therefore a disturbance "
      + "on the other, and a pairing that is acceptable on a {@steady-state|steady-state balance} can be "
      + "hard to tune once both loops are closed.  The structures differ in the kind of "
      + "handle each loop uses: in LV both composition loops drive internal flows, in DV "
      + "the top loop drives a material-balance stream directly.  Whether that helps a given "
      + "column is a quantitative question, normally settled by a {@relative-gain-array|relative-gain} analysis.",
    formula: String.raw`\begin{array}{llll}
\text{LV} & T_\mathrm{top} \leftarrow L & T_\mathrm{bot} \leftarrow V & \text{both handles are internal flows}\\
\text{DV} & T_\mathrm{top} \leftarrow D & T_\mathrm{bot} \leftarrow V & \text{the top loop is on a product}\\
\text{LB} & T_\mathrm{top} \leftarrow L & T_\mathrm{bot} \leftarrow B & \text{the bottom loop is on a product}\\
\text{DB} & T_\mathrm{top} \leftarrow D & T_\mathrm{bot} \leftarrow B & \text{both loops are on products}
\end{array}`,
    where: [
      { sym: "T_\\mathrm{top}",
        means: "The controlled temperature standing in for the top composition: a tray "
        + "temperature in the rectifying section.  It is a proxy, exact only for a binary "
        + "at fixed pressure.  The engine publishes a KPI `T_top` that is specifically "
        + "stage 1 (the top tray under the default total condenser; the condenser itself "
        + "when the case declares `condenser { type partial; }`); the temperature of this "
        + "section is that of whichever rectifying tray carries the sensor, usually not "
        + "the top one, where the profile is flattest.",
        unit: "K" },
      { sym: "T_\\mathrm{bot}",
        means: "The controlled temperature standing in for the bottom composition: a tray "
        + "temperature in the stripping section, under the same proxy conditions.  The "
        + "engine's KPI is spelt `T_bottom` and is stage N, the partial reboiler, which is "
        + "an {@equilibrium-stage|equilibrium stage} and not a tray.",
        unit: "K" },
      { sym: "\\leftarrow",
        means: "'Is controlled by': the quantity on the left is measured, and the flow on "
        + "the right is the valve the controller moves to hold it.", unit: "-" },
    ],
    note: "Choupo computes no gain matrix, at any frequency, so the chapter does not score "
      + "the structures.  The Cited {@design-heuristic|heuristics} view of the chart prints what published "
      + "authorities assert, including where two of them disagree, with the conditions of "
      + "each assertion beside the claim; the disagreements concern the question each "
      + "authority was answering.",
  },
  {
    n: 4,
    title: "Choice of the temperature-sensing tray",
    body: "A composition analyser is slow and expensive, so a composition loop commonly "
      + "measures a tray temperature, and the tray must be chosen.  The slope criterion "
      + "selects the tray where the converged profile is steepest: one solve.  The "
      + "sensitivity criterion perturbs the manipulated variable, solves again and "
      + "selects the tray whose temperature responded most: two solves, with a result "
      + "that belongs to the column, its settings and the handle.  The two criteria can "
      + "select different trays.  The engine numbers its equilibrium stages from the top "
      + "and the condenser type decides what stage 1 is: the default total condenser is "
      + "not a stage, so stage 1 is the top tray; with a {@partial-condenser|partial condenser} stage 1 is the "
      + "condenser.  The last stage is the reboiler in both cases.  The candidates are "
      + "therefore stages 1 to N-1 under a total condenser and 2 to N-1 under a partial "
      + "one.  The engine's column is specified by the reflux ratio R = L/D and the "
      + "distillate rate D, so the two handles it exposes are moves in that pair.  Raising "
      + "R with D held raises L and the vapour to the condenser together and leaves D and "
      + "B unchanged.  Raising D with L = R D held raises the vapour to the condenser "
      + "with D and lowers B.  Neither is the textbook open-loop move of L or D stepped at "
      + "constant V, which changes a second stream at the same time.",
    formula: String.raw`\begin{array}{lll}
\text{slope} & n^* = \operatorname*{arg\,max}_n \left| T(n+1) - T(n) \right| & \text{one solve}\\[4pt]
\text{sensitivity} & n^* = \operatorname*{arg\,max}_n \left| \dfrac{\Delta T(n)}{\Delta u} \right| & \text{two solves}\\[10pt]
\text{and } u \text{ must be named:} & \text{a different handle gives a different response.}
\end{array}`,
    where: [
      { sym: "n", means: "The stage index, counted down the column.  The candidates are "
        + "the trays only: stages 1 to N-1 under the default total condenser, stages 2 "
        + "to N-1 under a partial condenser; the last stage is the reboiler.",
        unit: "- (a stage number)" },
      { sym: "n^*", means: "The stage the criterion selects: the tray that carries the "
        + "thermocouple.", unit: "stage number" },
      { sym: "\\mathrm{argmax}_n",
        means: "The value of n that maximises the expression that follows.  Which "
        + "criterion stands inside it decides the selected tray.",
        unit: "-" },
      { sym: "T", means: "A stage temperature, T(n): the converged temperature on stage n "
        + "of the published profile.  Both criteria read it as the substitute for "
        + "composition.",
        unit: "K" },
      { sym: "\\Delta T", means: "The temperature response of a stage: the difference "
        + "between the perturbed run and the base run at that stage.  It is signed: for a "
        + "handle that moves L and V together the response changes sign between the two "
        + "ends of the column, and a sensor at the crossing responds little to the handle "
        + "whatever the slope of the profile there.",
        unit: "K" },
      { sym: "u", means: "The manipulated variable whose step the sensitivity criterion "
        + "measures the response to.  The criterion is defined only for a named u, and the "
        + "selected tray depends on it.", unit: "the handle's own" },
      { sym: "\\Delta u",
        means: "The size of the step applied to u in the finite difference.  The ratio "
        + "ΔT(n)/Δu is an estimate of the steady-state gain of tray n to the "
        + "handle; the same step serves every tray, so the argmax ranks the trays by "
        + "that gain.", unit: "u's own" },
    ],
    note: "For a handle that moves L and V together (the reflux handle of the chart) the "
      + "temperature response changes sign somewhere along the column.  A sensor at that "
      + "crossing has almost no gain to the handle, a fact the slope criterion cannot show, "
      + "because it never perturbs the handle.  A handle that shifts the whole profile "
      + "(the distillate handle of the chart) need not change sign, and the run reports "
      + "where the sign changes, if it does.  Temperature stands for composition exactly "
      + "only for a zeotropic binary at fixed pressure; an {@azeotrope|azeotropic} binary gives two "
      + "compositions one {@bubble-point|bubble point}.",
  },
  {
    n: 5,
    title: "Dependences of the choice and single-ended control",
    body: "The published structures are in use side by side, and the literature gives no "
      + "single structure that applies to every column.  The choice depends on which end "
      + "carries the tight specification, on whether both ends need one, on the size of the "
      + "reflux relative to the distillate leaving the same drum, on whether a fast inner "
      + "temperature loop is closed beneath the composition layer, and on whether the "
      + "throughput will move.  One option belongs on that list more often than courses "
      + "state: single-ended LV, which holds one composition and leaves the other to float "
      + "on a fixed flow.  It removes the interaction of the previous section, because one "
      + "quality loop remains.  It costs energy, since the floating end is over-purified "
      + "most of the time, and Choupo's Design Guide record treats it as the arrangement "
      + "to start from; the Cited heuristics view prints that record with its limits.",
    note: "Dual-composition control is the case the textbooks analyse and the one that "
      + "makes the problem two by two.  Single-ended control declines half of it.  The "
      + "record that carries the single-ended claim states in its own `does not cover` line "
      + "that it does not say which end to hold or what the floating end costs.",
  },
];

export const COLUMN_CONTROL_LIMITS: readonly {
  id: string; title: string; body: string;
}[] = [
  {
    id: "no-dynamics",
    title: "No dynamics: the column is held at steady state",
    body: "A level that moves is an accumulation term and needs a dynamic column; Choupo's "
      + "dynamic tier is stirred vessels (the reactor, a tank with a level loop, a "
      + "quasi-steady wrapper) and a few reference plants, and no column of the corpus is "
      + "under control.  The chapter therefore draws no response curve, no settling time "
      + "and no tuning; a computed animation would persuade more than a still drawing and "
      + "would state a transient the engine did not solve.",
  },
  {
    id: "no-relative-gain",
    title: "Gains quoted, not computed",
    body: "The published arguments about these structures are largely arguments about "
      + "relative gains, and the engine publishes no gain matrix.  The heuristic cards "
      + "quote those numbers as their authors' numbers, none of them checked by this "
      + "simulator; a gain read from the chapter is a citation and not a computation.",
  },
  {
    id: "no-recommendation",
    title: "Ranking of structures",
    body: "The chapter assigns no score, weighting or verdict, because a ranking needs a "
      + "weighting nobody has published.  It shows what each authority asserted, under which "
      + "conditions, and where two of them disagree.",
  },
  {
    id: "temperature-for-composition",
    title: "Temperature as a proxy for composition",
    body: "For a zeotropic binary at fixed pressure, bubble-point temperature and liquid "
      + "composition are in one-to-one correspondence and the substitution is exact. An "
      + "azeotropic binary has a temperature extremum, and compositions on either side of "
      + "it share a bubble point. With more than two components many compositions share a "
      + "bubble point; and if the column pressure moves, the temperature moves with no "
      + "composition change at all. These are limits of the substitution and not of the "
      + "thermocouple.",
  },
  {
    id: "two-product-column",
    title: "Two-product column with a total condenser",
    body: "Five valves and three inventories is the count of that column. A partial "
      + "condenser with a vapour product, a side draw, a decanter on the overhead, a "
      + "thermally coupled or divided-wall arrangement each changes the count and the list "
      + "of structures; the count of this chapter does not extend to them.",
  },
  {
    id: "structures-from-the-catalogue",
    title: "Structures of the catalogue",
    body: "Every structure of the selector, and every claim of the Cited heuristics view, "
      + "is read from a record under data/standards/heuristics/; the chapter states the "
      + "{@degrees-of-freedom|degrees-of-freedom} count and the naming convention, and no rule of thumb of its "
      + "own.  A record the catalogue reader rejects is named on screen, so an absent structure is "
      + "visibly absent.",
  },
  {
    id: "handles-of-the-engine",
    title: "Handles of the engine's column",
    body: "The engine specifies the column by the reflux ratio and the distillate rate, so "
      + "the sensitivity criterion perturbs R at constant D, or D at constant L = R D.  "
      + "The textbook move of L or D stepped at constant V is not run.",
  },
];

/** The problems at the foot of the chapter (ids kept from the earlier form). */
export const COLUMN_CONTROL_QUIZ: readonly QuizQuestion[] = [
  {
    id: "count-valves", steps: [1],
    q: "Why is column control structure a finite problem rather than an open-ended one?",
    options: [
      "Around a two-product column with a total condenser there are five manipulable flows, and pressure and two levels must be held first",
      "Because every column has exactly one loop",
      "Because composition cannot be controlled",
      "Because the controllers choose their own valves",
    ],
    correct: 0,
    feedback: "Five handles stand against the three quantities held in every "
      + "structure: pressure and the two levels, each held by a stream leaving "
      + "its vessel (section 1).",
  },
  {
    id: "naming", steps: [2],
    q: "In the LV structure, which pair of valves is left for composition control?",
    options: [
      "Distillate and bottoms",
      "Reflux and boilup, because the levels are held on the two products",
      "Coolant and distillate",
      "Boilup and bottoms",
    ],
    correct: 1,
    feedback: "The structure is named after the pair that remains once the "
      + "levels are assigned; in LV the levels ride on the products, leaving "
      + "reflux and boilup (section 2).",
  },
  {
    id: "interaction", steps: [3],
    q: "Why is a pairing that is acceptable on a steady-state balance not necessarily easy to tune?",
    options: [
      "Each loop acts as a disturbance on the other, since the two handles are not independent inputs to independent halves of the column",
      "Steady-state balances are wrong",
      "The analysers are too slow",
      "The valves lack a gain",
    ],
    correct: 0,
    feedback: "Raising the reflux sharpens the top and changes the bottom, and "
      + "the reverse; the loops interact.  The chapter does not score structures "
      + "because Choupo computes no gain matrix (section 3).",
  },
  {
    id: "sensitive-tray", steps: [4],
    q: "A column's composition loop usually measures a tray temperature.  Which criteria select the tray?",
    options: [
      "Always the top tray",
      "The slope criterion (steepest tray of the profile) and the sensitivity criterion (the tray that responds most to the handle)",
      "A random tray",
      "The tray with the highest pressure",
    ],
    correct: 1,
    feedback: "The substitution of temperature for composition creates a "
      + "second choice, computed on the chart's column by two classical "
      + "criteria; the sign of the response can change along the column "
      + "(section 4).",
  },
  {
    id: "no-correct-structure", steps: [5],
    q: "On what does the choice of a control structure depend?",
    options: [
      "On the structure that a tool recommends",
      "On which end carries the tight specification, the reflux against the distillate, an inner temperature loop and the throughput; single-ended control is one of the options",
      "Dual-composition control is always the choice",
      "Temperature loops are never used",
    ],
    correct: 1,
    feedback: "No single structure applies to every column; the choice depends "
      + "on which end carries the tight specification, the reflux against the "
      + "distillate and the other conditions listed, and dual-composition "
      + "control is not the only serious option (section 5).",
  },
];
