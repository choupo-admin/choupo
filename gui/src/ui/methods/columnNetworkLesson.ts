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
  The column-network lesson, as DATA (the reason the column-design lesson is
  data: prose is the part of a tool that rots with nothing failing, and an
  argument held as data can be asserted to still run).

  THE ARGUMENT.  A plant with several columns and a recycle is designed from
  the products INWARDS, and the order of the questions is the procedure:

    1. the network material balance fixes every column's job (and every
       recycle is an unknown of that balance);
    2. feasibility per column: azeotropes and boundaries decide which split a
       column can make;
    3. per column, the shortcut where it holds and the rigorous curve where it
       does not;
    4. the feed stage, by sweep;
    5. the variables only the network has (the solvent circulation, the
       pressure of a pressure-swing pair);
    6. the order of the splits (rules and a reference; the page computes none);
    7. closing the recycle: iterate, or hand the variables to an optimiser;
    8. the two shipped plants as shipped, and as the procedure would have
       fixed them.

  THE HONEST FRAMING.  In the extractive plant the solvent circulation is the
  tear SEED: the iteration never moves it, so the page treats the solvent rate
  as a design specification and says why (step 1 and step 5).  The textbook
  heuristics are shown where they apply and where the azeotropes void them
  (step 3, step 5).

  NO NUMBER FROM THESE RUNS IS QUOTED HERE.  The badges, plots and tables
  carry the recorded engine runs' own values
  (gui/src/case/columnNetworkRecorded.json, held by
  tests/columnNetwork.test.ts); a number copied into prose is a second home
  for a derived fact, and it drifts.

  ENGINE CLAIMS name the file they were read at.  Only two are made, and
  tests/columnNetwork.test.ts holds each to the text it claims (its CLAIMS
  table): the tear is declared in a case's `solverDict` (`tearStreams`), and
  the optimiser enumerates an integer variable.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const COLUMN_NETWORK_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Start from the products: the network balance",
    body: "A single column is designed from its own two product specifications. A plant "
      + "with several columns and a recycle is not: the rate of a column's distillate is "
      + "not a free choice of that column, it is a result of the balance written around "
      + "the whole network. The procedure therefore starts outside and works in. First "
      + "write the product specifications of the plant. Then write the material balance "
      + "of the network with every recycle as an unknown: a recycle is a stream no "
      + "column fixes by itself, and the balance (not any one column) says how much of "
      + "each product leaves and how much returns. Count the degrees of freedom before "
      + "touching a column. The two plants on this page show the two ways the count "
      + "can end. In the pressure-swing pair (acetone and methanol, two azeotropes at "
      + "two pressures) the balance around the high-pressure column is a lever rule "
      + "between three compositions, the low-pressure distillate, the high-pressure "
      + "distillate and the high-pressure bottoms, and it fixes the recycle once those "
      + "are chosen. In the extractive plant (ethanol and water with a glycol solvent "
      + "that circulates between two columns) the balance is satisfied by ANY solvent "
      + "inventory: with both distillate rates declared and their sum equal to the "
      + "fresh feed plus the make-up, the solvent stream that comes back equals the one "
      + "that went out, whatever its size. The loop has one degree of freedom that no "
      + "equation of the flowsheet fixes, and the designer fixes it. In the shipped "
      + "case that choice is the value typed in the tear's seed file, and the "
      + "iteration never moves it (the table under card 5 shows the seed and the "
      + "converged rate side by side). This page therefore treats the solvent rate as "
      + "what it is, a design specification, and sweeps it. The tear itself is declared "
      + "in the case's system/solverDict (tearStreams, the Wegstein recycle solver).",
    formula: String.raw`\begin{aligned}
S^{+} &= S + (F + M) - (D_\mathrm{E} + D_\mathrm{R})\\[6pt]
D_\mathrm{HP} &= B_\mathrm{HP}\,\frac{x_\mathrm{B} - x_\mathrm{LP}}{x_\mathrm{LP} - x_\mathrm{HP}}
\end{aligned}`,
    where: [
      { sym: "S", means: "Circulating solvent flow entering the extractive column's mixer "
          + "(the tear stream's flow).", unit: "kmol/h" },
      { sym: "S^{+}", means: "The same flow one pass of the loop later, the tear's new value; "
          + "a steady state is a flow with S^{+} = S.", unit: "kmol/h" },
      { sym: "F", means: "Fresh ethanol-water feed to the extractive plant.", unit: "kmol/h" },
      { sym: "M", means: "Solvent make-up stream joining the recycle.", unit: "kmol/h" },
      { sym: "D_\\mathrm{E}", means: "Distillate rate of the extractive column (the ethanol "
          + "product), declared in the case.", unit: "kmol/h" },
      { sym: "D_\\mathrm{R}", means: "Distillate rate of the recovery column (the water "
          + "product), declared in the case.", unit: "kmol/h" },
      { sym: "D_\\mathrm{HP}", means: "Distillate rate of the high-pressure column of the "
          + "pressure-swing pair: the recycle back to the low-pressure column.", unit: "kmol/h" },
      { sym: "B_\\mathrm{HP}", means: "Bottoms rate of the high-pressure column (the acetone "
          + "product).", unit: "kmol/h" },
      { sym: "x_\\mathrm{B}", means: "Mole fraction of acetone in the high-pressure bottoms.",
        unit: "dimensionless" },
      { sym: "x_\\mathrm{LP}", means: "Mole fraction of acetone in the low-pressure column's "
          + "distillate, the high-pressure column's feed.", unit: "dimensionless" },
      { sym: "x_\\mathrm{HP}", means: "Mole fraction of acetone in the high-pressure column's "
          + "distillate, the recycle.", unit: "dimensionless" },
    ],
    note: "When the two distillate rates sum to the fresh feed plus the make-up the first "
      + "line gives S+ = S for every S. The second line is the acetone balance of the "
      + "high-pressure column, D_LP x_LP = D_HP x_HP + B_HP x_B with D_LP = D_HP + B_HP, "
      + "rearranged; the page applies it to the compositions each run printed.",
  },
  {
    n: 2,
    title: "What each column can do: boundaries",
    body: "Before any stage is counted ask which split each column of the network can "
      + "make. A distillation boundary or an azeotrope cannot be crossed by a column at "
      + "its pressure, so it decides where the product of that column can lie. A "
      + "pressure-swing pair uses exactly this: the azeotrope moves with pressure, so "
      + "the distillate of the low-pressure column, held just short of its azeotrope, "
      + "lies on the far side of the high-pressure azeotrope. Each column crosses the "
      + "other's azeotrope. The recorded distillate compositions in the table under "
      + "card 5 are the two ends of the lever. An extractive column works the other "
      + "way: a heavy solvent fed above the mixture changes the relative volatility of "
      + "the pair on every stage below it, so the distillate can pass the composition "
      + "where the plain mixture's azeotrope would stop it. Which of the two a plant "
      + "needs is a question about the mixture, answered on a residue curve map, and "
      + "the residue-curve page draws it for ternaries; the column-design page's first "
      + "step does the same for one column.",
    note: "The page does not rerun the unsolvented extractive column: an azeotropic "
      + "distillate for that plain mixture is a statement in the case's own README, "
      + "not a number of this record, and so it is not printed here.",
    leadsTo: {
      tool: "residue-curves",
      toolLabel: "Residue curve maps",
      stepTitle: "What a simple column can make from a feed: the lever rule",
      body: "The map of what boiling does to a ternary mixture shows which products a "
        + "simple column can reach and where a distillation boundary stops it; that "
        + "page computes it with the engine.",
    },
  },
  {
    n: 3,
    title: "Size each column: the shortcut where it holds, the rigorous curve where it does not",
    body: "With each column's job fixed by the balance, size it. Where the mixture is "
      + "nearly ideal the classical shortcut is the right first tool: Fenske's equation "
      + "gives the minimum stages at total reflux, Underwood's the minimum reflux, and "
      + "the reflux is then chosen as a multiple f of that minimum (the trade of capital "
      + "against energy), with Gilliland's correlation giving the stage count for it. "
      + "The recovery column of the extractive plant, which only has to split water from "
      + "a glycol that boils far above it, is such a place: the engine's shortcut column, "
      + "run on that column's own converged feed, gives its minimum reflux, and the "
      + "shipped design runs well above the multiple the rule of thumb would use. Where "
      + "the mixture has an azeotrope the same arithmetic cannot be used: the relative "
      + "volatility it freezes at the feed's bubble point falls to one at the azeotrope, "
      + "so the three columns that sit on an azeotrope on this page (the extractive "
      + "column and both columns of the pressure-swing pair) are sized by the rigorous "
      + "curve of reflux against stages, as the column-design page draws it. Heuristics "
      + "are shown here where they apply and where the azeotropes void them, and the "
      + "tables under card 3 are the recorded evidence for both halves.",
    formula: String.raw`R = f\,R_\mathrm{min}`,
    where: [
      { sym: "R", means: "Reflux ratio of the column, liquid returned to the top divided by "
          + "distillate drawn off.", unit: "dimensionless" },
      { sym: "f", means: "The multiple of the minimum reflux the design chooses; the "
          + "textbook range is quoted on the column-design page's limits.", unit: "dimensionless" },
      { sym: "R_\\mathrm{min}", means: "Underwood's minimum reflux from the shortcut column on "
          + "the same feed and the same products.", unit: "dimensionless" },
    ],
    note: "In an extractive column more reflux can give a worse product, because reflux "
      + "dilutes the solvent on the stages; a multiple of R_min means nothing there. "
      + "The sweep under card 5 shows the maximum.",
    leadsTo: {
      tool: "fug",
      toolLabel: "Distillation shortcut (FUG)",
      stepTitle: "Fenske: the fewest stages the separation can ever take",
      body: "The shortcut page derives Fenske, Underwood and Gilliland and runs them "
        + "on a binary; this page applies the same engine column to a plant's recovery "
        + "column.",
    },
  },
  {
    n: 4,
    title: "Feed stages by sweep",
    body: "A feed stage is a design variable with a minimum cost: too high or too low a "
      + "stage forces more reflux, or costs product. A column with two feeds has two "
      + "such variables and they do different jobs. In the extractive column the "
      + "solvent enters near the top, and the stages ABOVE it exist only to wash the "
      + "solvent out of the distillate; the mixture enters far below it and the stages "
      + "between the two feeds carry the extraction. In the recovery column the "
      + "feed stage decides how much water is left in the glycol that returns, and that "
      + "water costs the whole plant purity, so the feed stage of one column is "
      + "specified by the column that depends on it. A shortcut estimate of the feed "
      + "stage (Kirkbride) exists, but it can publish a value outside the column when "
      + "the split is extreme; the rigorous column, swept over stages, does not. The "
      + "tables under card 4 are the sweeps.",
    note: "The feed-stage chapter of this family does the single-column version of "
      + "this sweep: a minimum-duty curve and the pinched profiles that explain it.",
    leadsTo: {
      tool: "feed-stage",
      toolLabel: "Where to feed",
      stepTitle: "At fixed stages and fixed purities, the feed stage sets the reflux",
      body: "That page sweeps the feed stage of one column at fixed purities and shows "
        + "the minimum-duty stage and why it sits where it does.",
    },
  },
  {
    n: 5,
    title: "The variables only the network has",
    body: "Some design variables belong to no column. In the extractive plant it is the "
      + "solvent circulation: it buys purity steeply at first and almost nothing past a "
      + "point, while every additional unit of it costs reboiler duty in the extractive "
      + "column (the glycol must be heated to the base temperature) and cooler duty on "
      + "the way back. In the pressure-swing pair it is the pressure of the high-pressure "
      + "column: the pressure does not act on one column, it moves an azeotrope, and "
      + "that moves the lever arm of the balance of step 1, so it changes the recycle, "
      + "and the recycle changes both columns' duties. The price is the temperature of "
      + "the high-pressure reboiler (a dearer steam level) and a thicker shell. Keeping "
      + "the shipped recycle while the pressure changes is the trap: the products go "
      + "off specification, because the recycle was a result of the balance and not a "
      + "constant. The two panels of card 5 are sliders over recorded runs; every "
      + "point is an engine run, and one variable moves at a time.",
    note: "A point that did not converge is listed under the panel, never dropped.",
  },
  {
    n: 6,
    title: "Sequence: which split first",
    body: "For a multicomponent feed the first question is which of its splits to make "
      + "first. The textbook answers are rules: remove a hazardous or corrosive "
      + "component first, the most plentiful component first, make the difficult "
      + "separation last, and favour splits that divide the feed into two nearly equal "
      + "parts. Each rule can be defeated by the others and by the mixture, and an "
      + "azeotrope can void the whole ordering, since a boundary fixes what a split can "
      + "make. The quantitative comparison is the minimum vapour flow of each candidate "
      + "sequence, from Underwood's equations, which is also what drives the "
      + "reboiler duty. This card is rules and a reference, with no engine number: the "
      + "page does not run a study of alternative sequences, and the two plants here "
      + "were not chosen from one.",
    note: "The Design Guide's section on the sequencing of multicomponent splits lists the "
      + "same heuristics with their sources; the reference below is the textbook behind them.",
  },
  {
    n: 7,
    title: "Close the recycle: iterate, or optimise",
    body: "A recycle is closed by tearing it: guess the stream, run the units once round "
      + "the loop, compare the stream that comes back with the guess, and update. "
      + "Wegstein's method accelerates the substitution with a secant slope per "
      + "component; Newton on the tear streams uses the loop's Jacobian. Both plants "
      + "here are closed by Wegstein, and the table under card 7 prints the recorded "
      + "history of each tear (the change of the tear stream per iteration, and the "
      + "tear flow). \"Converged in a few iterations\" proves that the loop's map is "
      + "contracting from the seed; it does not prove that the seed was a good design, "
      + "and the extractive plant is the proof: the solvent flow comes out where it "
      + "went in. The other way to choose the stage counts, the feed stages, the "
      + "reflux ratios and the recycle together is to hand them to an optimiser, and "
      + "the literature does this as a mixed-integer nonlinear programme in which the "
      + "number of trays and the feed tray are binary variables (the references below, "
      + "cited by title: none of them was read for this page). Choupo's optimiser does "
      + "the cheaper thing: a continuous variable is searched, and an integer variable "
      + "such as a stage count is enumerated, one run per value, or handled natively by "
      + "its mesh-adaptive method (OptimizationDriver.cpp, the integer branch).",
    note: "This page sweeps one variable at a time and says so; an optimisation over all "
      + "of them at once is the next level, and it needs a cost model the page does not own.",
  },
  {
    n: 8,
    title: "The same two plants, as a student would have fixed them",
    body: "The two shipped cases are fixed by scaling a published design, not by the "
      + "procedure above, and that is why they are a good test of it. The extractive "
      + "plant's stage counts and reflux ratios were scaled from a textbook example of "
      + "another system, its solvent ratio swept for purity (not for cost), and its "
      + "feed stages declared and not swept. Applying the procedure to its recovery "
      + "column (a reflux from the shortcut's minimum, the feed stage by sweep) cuts "
      + "that column's reboiler duty with the plant's product purity unchanged to the "
      + "precision of the table, and the same table shows what a wrong feed stage costs "
      + "the whole plant. The pressure-swing pair is a published design that is "
      + "already the product of an optimisation, so the procedure does not beat it; "
      + "what the page adds is the pressure panel, which shows how its duties move with "
      + "the one variable the design left at a round value. The table of card 8 sets "
      + "the shipped design against the procedure's, row by row, with the measured "
      + "consequence.",
    note: "The \"by the procedure\" column is better than the shipped one, not optimal: "
      + "one variable moved at a time, no annual cost.",
  },
];

export const COLUMN_NETWORK_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "recorded-run",
    title: "A recorded run, not a live one.",
    body: "Every number is a recorded run of a scratch copy of one of the two shipped "
      + "cases (bin/curate/c560_column_network_table.py moves one dict scalar at a time "
      + "and copies the KPIs the engine printed). The cases reproduce each point: "
      + "change the same scalar in a copy and run it.",
  },
  {
    id: "not-an-optimum",
    title: "One variable at a time; the procedure's design is better, not optimal.",
    body: "The page moves one variable and holds the others, and it carries no annual "
      + "cost. A design chosen by the procedure beats the shipped one on the column it "
      + "touched, and it is not the cheapest plant.",
  },
  {
    id: "thermo-quality",
    title: "The thermodynamics is a fit used outside its data.",
    body: "Both glycol pairs of the extractive plant are regressions promoted to the "
      + "catalogue automatically, the water and glycol pair graded severe; the "
      + "acetone and methanol record is fitted near atmospheric pressure and used at "
      + "ten times that with an ideal vapour. Read the shapes of the curves, not their "
      + "third figure; each case's README says the same.",
  },
  {
    id: "cmo-duty",
    title: "The extractive plant runs constant molar overflow.",
    body: "Its columns use the simultaneous model with constant molar overflow, so a "
      + "duty is the overall first law and the stage traffic is not rigorous; the "
      + "run prints its own stage envelope, which differs from the duty. The "
      + "pressure-swing pair runs the full MESH model.",
  },
  {
    id: "sequencing-not-computed",
    title: "Sequencing is rules and a reference.",
    body: "The sequencing card is the heuristics and their source. The tree holds no "
      + "study of alternative column sequences, so the page prints no engine number "
      + "for the order of splits.",
  },
  {
    id: "no-heat-integration",
    title: "The pressure-swing pair is not heat-integrated.",
    body: "The obvious match, the high-pressure column's condenser against the "
      + "low-pressure column's reboiler (the condenser is the hotter of the two), is "
      + "a design step the cases do not take, so the duties shown are the two "
      + "columns' own and no credit is taken for that match.",
  },
  {
    id: "tear-seed-is-a-specification",
    title: "In the extractive plant the solvent rate is the tear's seed.",
    body: "The circulating solvent is the value typed in the case's tear seed file; the "
      + "iteration leaves it where it was put. The page says so and sweeps it as a "
      + "design specification. A case that wanted the solvent rate to be a result "
      + "would have to state it as a specification and not as an estimate.",
  },
  {
    id: "convergence",
    title: "Some swept points did not converge.",
    body: "A point whose recycle or column did not converge is recorded as failed with "
      + "the engine's message and listed under its panel; it is absent from the curves. "
      + "A failed point is a limit of the engine's robustness on that change, not a "
      + "statement about the plant.",
  },
];

/** The questions at the foot of the page, each testing a step and naming it. */
export const COLUMN_NETWORK_QUIZ: readonly QuizQuestion[] = [
  {
    id: "who-fixes-d", steps: [1],
    q: "In a plant with several columns and a recycle, what fixes a column's distillate rate?",
    options: [
      "The column's own reflux ratio",
      "The balance written around the whole network, with every recycle as an unknown",
      "The number of stages of the column",
      "The feed stage",
    ],
    correct: 1,
    feedback: "A column's distillate rate is a result of the network's material balance; "
      + "the column only delivers the split it is given (step 1).",
  },
  {
    id: "solvent-design-variable", steps: [1, 5],
    q: "Why is the circulating solvent rate of the extractive plant a design variable and not a result?",
    options: [
      "Because the solvent is expensive",
      "Because the balance is satisfied by any solvent inventory when the two distillate rates sum to the fresh feed plus the make-up, so no equation fixes it",
      "Because the recovery column cannot remove glycol",
      "Because Wegstein's method cannot converge",
    ],
    correct: 1,
    feedback: "The tear's flow map is the identity: the recycle that returns equals the one "
      + "that left, so the loop has a free direction that the designer must fix (steps 1 and 5).",
  },
  {
    id: "extractive-reflux", steps: [3, 5],
    q: "In an extractive column, what does more reflux do once it is above its optimum?",
    options: [
      "Gives a purer distillate",
      "Gives a worse distillate, because reflux dilutes the solvent on the stages",
      "Makes the column need fewer stages with no other effect",
      "Moves the azeotrope",
    ],
    correct: 1,
    feedback: "The solvent does its work by being concentrated on the stages; reflux "
      + "dilutes it, so purity has a maximum in the reflux ratio and 'a multiple of the "
      + "minimum' means nothing here (steps 3 and 5).",
  },
  {
    id: "pressure-recycle", steps: [5],
    q: "Why does the recycle of a pressure-swing pair fall as the high-pressure column's pressure rises?",
    options: [
      "The pump uses less energy",
      "The azeotrope moves with pressure, the lever arm of the balance opens, and a smaller recycle closes it",
      "The reflux ratio rises",
      "The low-pressure column is bigger",
    ],
    correct: 1,
    feedback: "The pressure moves the azeotrope, so the compositions that the lever rule "
      + "uses move apart and the recycle that balances the network falls (steps 1 and 5).",
  },
  {
    id: "shortcut-where", steps: [3],
    q: "Where may the Fenske-Underwood-Gilliland shortcut be used to size a column of the network?",
    options: [
      "On any column, with the relative volatility taken at the feed",
      "Where the mixture is nearly ideal, such as the recovery column that separates water from glycol; not on a column that sits on an azeotrope",
      "Only on the first column of a sequence",
      "Nowhere, because the shortcut is always wrong",
    ],
    correct: 1,
    feedback: "The shortcut freezes one relative volatility; where a split is easy and the "
      + "volatility is large it is a sound first design, and at an azeotrope the volatility "
      + "falls to one and the rigorous curve replaces it (step 3).",
  },
  {
    id: "converged-in-three", steps: [7],
    q: "A recycle loop 'converged in three Wegstein iterations'. What does that prove?",
    options: [
      "That the flowsheet design is optimal",
      "That the loop's map is contracting from the seed; it does not prove the seed was a good design",
      "That the recycle flow is a result of the balance",
      "That the columns are on specification",
    ],
    correct: 1,
    feedback: "Convergence shows that the iteration reached a fixed point from the seed. "
      + "In the extractive plant the fixed point is the seed itself, so convergence says "
      + "nothing about whether that solvent rate is the right one (step 7).",
  },
];
