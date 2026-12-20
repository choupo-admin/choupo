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
  The column-network chapter, as DATA (prose is the part of a tool that rots
  with nothing failing; an argument held as data can be asserted to still run).

  FORM.  A handbook chapter (docs/design/c535-handbook-chapter.md): one
  section per quantity or method, titled by it, and the sections are

    1. the number of sequences of simple columns for N products;
    2. the sequencing heuristics (rules and a reference; no engine number);
    3. the measure of a sequence: vapour load (the textbook's) and reboiler
       duty (the engine's);
    4. the network material balance (every recycle an unknown of it);
    5. azeotropes and distillation boundaries;
    6. shortcut sizing, as ShortcutColumn.cpp evaluates it;
    7. the feed stage, by sweep;
    8. the solvent circulation and the reflux of an extractive column;
    9. the pressure of a pressure-swing pair;
   10. recycle convergence (tear, Wegstein, the optimiser's integer branch);
   11. the two shipped designs against the procedure.

  WHERE THE ENGINE IS NOT THE TEXTBOOK (each stated in its section):
    * a sequence is compared in the textbook by Underwood's minimum vapour;
      the engine publishes each column's reboiler duty as the column's
      overall first law, and beside it the reboiler's own envelope on the
      stage traffic (DistillationColumn.cpp);
    * the shortcut column evaluates every relative volatility once, at the
      feed's bubble point, uses Molokanov's closed form of Gilliland's
      correlation, and floors the minimum reflux at zero (ShortcutColumn.cpp);
    * the solvent circulation of the extractive plant is the tear's seed: the
      iteration leaves it where it was typed.

  NO NUMBER FROM THE RUNS IS QUOTED HERE.  The marks, plots and tables carry
  the recorded engine runs' own values
  (gui/src/case/columnNetworkRecorded.json, held by
  tests/columnNetwork.test.ts); a number copied into prose is a second home
  for a derived fact, and it drifts.

  ENGINE CLAIMS name the file they were read at, and
  tests/columnNetwork.test.ts holds each to the text it claims: the tear is
  declared in a case's `solverDict` (`tearStreams`), the optimiser enumerates
  an integer variable, the shortcut column's relations and the column's
  reboiler duty are the ones written in sections 6 and 3.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const COLUMN_NETWORK_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Number of sequences",
    body: "A simple column has one feed and two products, a distillate and a bottoms, with "
      + "its own condenser and reboiler. A feed of N products ordered by volatility, each "
      + "split made sharply between two products adjacent in that order, takes N - 1 simple "
      + "columns. The first column can cut the ordered list at any of its N - 1 gaps; the "
      + "j products above the cut and the N - j below it are then two smaller problems of "
      + "the same kind, independent of each other. The number of sequences therefore "
      + "follows the recursion below, and its closed form is the second line. For three "
      + "products A, B, C the two sequences have names. The direct sequence takes the "
      + "lightest product overhead in every column: A from BC, then B from C. The indirect "
      + "sequence takes the heaviest product as bottoms in every column: AB from C, then A "
      + "from B. For more products the two names keep their meaning (lightest overhead "
      + "first throughout, heaviest as bottoms first throughout) and the other sequences "
      + "are mixed. The count holds for sharp splits of a mixture with one volatility "
      + "order and simple columns; it leaves out columns with side draws, thermally "
      + "coupled arrangements, and any mixture whose {@azeotrope|azeotrope} makes a product "
      + "unreachable by one column. The two plants of this chapter are of that last kind: "
      + "each makes two products from a binary feed, which the count would give one "
      + "column, and each needs two columns and a recycle.",
    formula: String.raw`\begin{aligned}
S_1 &= 1, \qquad S_N = \sum_{j=1}^{N-1} S_j\,S_{N-j}\\[6pt]
S_N &= \frac{[2(N-1)]!}{N!\,(N-1)!}
\end{aligned}`,
    where: [
      { sym: "N", means: "Number of products, ordered by volatility.", unit: "-" },
      { sym: "S_N", means: "Number of sequences of N - 1 simple columns that make the N "
          + "products by sharp splits.", unit: "-" },
      { sym: "j", means: "Number of products above the first column's cut.", unit: "-" },
      { sym: "S_1", means: "The count for one product, which takes no column: one.",
        unit: "-" },
      { sym: "S_j", means: "Number of sequences for the j products above the first cut.",
        unit: "-" },
      { sym: "S_{N-j}", means: "Number of sequences for the N - j products below the first cut.",
        unit: "-" },
    ],
    note: "The page evaluates the recursion and lists the sequences it generates; the closed "
      + "form is held equal to the recursion by the page's test.",
  },
  {
    n: 2,
    title: "Sequencing heuristics",
    body: "Before any column is computed, sequences are ranked by rules. Remove a hazardous "
      + "or corrosive component first, so that the rest of the train is built of ordinary "
      + "materials. Remove the most plentiful component first (largest flow first), so "
      + "that later columns carry less. Make the difficult separation last, the one whose "
      + "{@relative-volatility|relative volatility} is nearest to one or whose product {@purity|purity} is highest, so that "
      + "its many stages and its high reflux act on the smallest flow. Favour splits that "
      + "divide the feed into two nearly equimolar parts, so that neither section of the "
      + "column is oversized for its traffic. With nothing else to choose between them, "
      + "take the products overhead one by one in order of volatility (the direct "
      + "sequence). Each rule can be defeated by another and by the mixture, and an "
      + "azeotrope voids the ordering altogether, since a distillation boundary fixes "
      + "what a split can make. The rules are a ranking made before computing; the "
      + "measure they stand in for is that of the next section. This section is rules "
      + "and a reference, with no engine number: the tree holds no study of alternative "
      + "sequences, and the two plants of this chapter were not chosen from one.",
    note: "The Design Guide's section on the sequencing of multicomponent splits lists the "
      + "same {@design-heuristic|heuristics} with their sources; the reference list below gives the textbook "
      + "behind them.",
  },
  {
    n: 3,
    title: "Vapour load and reboiler duty",
    body: "The textbook measure of a sequence is the vapour its columns must generate. In a "
      + "column with constant molar overflow and a {@total-condenser|total condenser} the vapour that leaves "
      + "the top stage is V = (R + 1) D, and its least value is fixed by the minimum "
      + "reflux, which Underwood's equations give for constant relative volatilities. The "
      + "sequences are compared by the sum of V_min over their columns: the vapour sets "
      + "the reboiler and condenser duties and the column diameter. The measure is a "
      + "flow, in kmol/h, and it treats a kilomole of vapour as equally costly in every "
      + "column. The engine's measure is the duty itself, in kW. A rigorous column "
      + "(DistillationColumn.cpp) computes the condenser duty on the top envelope, with a "
      + "top vapour of (R + 1) D under constant molar overflow and the solver's own "
      + "traffic under the full MESH model, and then closes the column's first law: the "
      + "reboiler duty is the enthalpy of the products minus that of the feeds, minus the "
      + "condenser duty. Beside it the engine publishes the reboiler's own envelope, the "
      + "balance of the bottom stage on the stage traffic (Q_reboiler_ownEnvelope_kW). "
      + "Under the full MESH model the two agree; under constant molar overflow they "
      + "differ, because the traffic assumed constant is not the traffic the enthalpies "
      + "ask for. The two measures separate where the columns of a sequence boil "
      + "different mixtures or carry a large sensible load: the reboiler of an "
      + "extractive column also heats the circulating solvent to the base temperature, "
      + "and the base of a recovery column boils the solvent itself. The example prints "
      + "both measures for the extractive plant, with the duty per unit of top vapour. "
      + "Both recorded plants run the full MESH model, so the example's reboiler duty and "
      + "the reboiler's own envelope are one number: the check that the stage energy "
      + "balances of the run close.",
    formula: String.raw`\begin{aligned}
V &= (R + 1)\,D, \qquad V_\mathrm{min} = (R_\mathrm{min} + 1)\,D\\[6pt]
Q_\mathrm{reb} &= \Delta H - Q_\mathrm{cond}, \qquad
\Delta H = \sum_\mathrm{products} F\,h \; - \sum_\mathrm{feeds} F\,h
\end{aligned}`,
    where: [
      { sym: "V", means: "Vapour leaving the top stage of a column with a total condenser, "
          + "under constant molar overflow.", unit: "kmol/h" },
      { sym: "R", means: "Reflux ratio, liquid returned to the top divided by distillate.",
        unit: "-" },
      { sym: "D", means: "Distillate rate.", unit: "kmol/h" },
      { sym: "V_\\mathrm{min}", means: "The same vapour at the minimum reflux.", unit: "kmol/h" },
      { sym: "R_\\mathrm{min}", means: "Minimum reflux ratio (Underwood, constant relative "
          + "volatilities).", unit: "-" },
      { sym: "Q_\\mathrm{reb}", means: "Reboiler duty as the engine publishes it: the "
          + "column's overall first law.", unit: "kW" },
      { sym: "Q_\\mathrm{cond}", means: "Condenser duty, negative when heat is removed.",
        unit: "kW" },
      { sym: "\\Delta H", means: "Enthalpy flow of the column's products (distillate, "
          + "bottoms, side draws) minus that of its feeds.", unit: "kW" },
      { sym: "F", means: "Molar flow of a product or feed stream.", unit: "kmol/h" },
      { sym: "h", means: "Molar enthalpy of that stream at its own state.", unit: "J/mol" },
    ],
    note: "The engine publishes a duty per column and the page adds them; the sum over a "
      + "sequence is the page's arithmetic.",
  },
  {
    n: 4,
    title: "Network material balance",
    body: "A single column is designed from its own two product specifications. In a plant "
      + "with several columns and a recycle the rate of a column's distillate is a result "
      + "of the balance written around the whole network, so the design starts outside "
      + "and works inwards: the product specifications of the plant, then the material "
      + "balance of the network with every recycle as an unknown, then the count of "
      + "{@degrees-of-freedom|degrees of freedom}, and only then the columns. The two plants show the two ways "
      + "the count can end. In the pressure-swing pair (acetone and methanol, two "
      + "azeotropes at two pressures) the balance around the high-pressure column is a "
      + "{@lever-rule|lever rule} between three compositions, the low-pressure distillate, the "
      + "high-pressure distillate and the high-pressure bottoms, and it fixes the recycle "
      + "once those are chosen. In the extractive plant (ethanol and water with a glycol "
      + "solvent that circulates between two columns) the balance is satisfied by any "
      + "solvent inventory: with both distillate rates declared and their sum equal to "
      + "the fresh feed plus the make-up, the solvent stream that comes back equals the "
      + "one that went out, whatever its size. The loop has one degree of freedom that "
      + "the flowsheet's equations leave open, and the designer fixes it. In the shipped "
      + "case that choice is the value typed in the tear's seed file, and the iteration "
      + "leaves it there (the solvent sweep prints the seed and the converged rate side "
      + "by side). The chapter therefore treats the solvent rate as a design "
      + "specification and sweeps it. The tear is declared in the case's "
      + "system/solverDict (tearStreams, the Wegstein recycle solver).",
    formula: String.raw`\begin{aligned}
S^{+} &= S + (F + M) - (D_\mathrm{E} + D_\mathrm{R})\\[6pt]
D_\mathrm{HP} &= B_\mathrm{HP}\,\frac{x_\mathrm{B} - x_\mathrm{LP}}{x_\mathrm{LP} - x_\mathrm{HP}}
\end{aligned}`,
    where: [
      { sym: "S", means: "Circulating solvent flow entering the extractive column's mixer "
          + "(the {@tear-stream|tear stream}'s flow).", unit: "kmol/h" },
      { sym: "S^{+}", means: "The same flow one pass of the loop later, the tear's new value; "
          + "a {@steady-state|steady state} is a flow with S^{+} = S.", unit: "kmol/h" },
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
        unit: "-" },
      { sym: "x_\\mathrm{LP}", means: "Mole fraction of acetone in the low-pressure column's "
          + "distillate, the high-pressure column's feed.", unit: "-" },
      { sym: "x_\\mathrm{HP}", means: "Mole fraction of acetone in the high-pressure column's "
          + "distillate, the recycle.", unit: "-" },
    ],
    note: "When the two distillate rates sum to the fresh feed plus the make-up the first "
      + "line gives S+ = S for every S. The second line is the acetone balance of the "
      + "high-pressure column, D_LP x_LP = D_HP x_HP + B_HP x_B with D_LP = D_HP + B_HP, "
      + "rearranged; the page applies it to the compositions each run printed.",
  },
  {
    n: 5,
    title: "Azeotropes and distillation boundaries",
    body: "Which split each column of the network can make is settled before any stage is "
      + "counted. A column at a given pressure stays on its side of a distillation "
      + "boundary or an azeotrope, so the boundary decides where the product of that "
      + "column can lie. A pressure-swing pair uses exactly this: the azeotrope moves "
      + "with pressure, so the distillate of the low-pressure column, held just short of "
      + "its azeotrope, lies on the far side of the high-pressure azeotrope. Each column "
      + "crosses the other's azeotrope, and the two distillate compositions are the two "
      + "ends of the lever of the network balance. An extractive column works the other "
      + "way: a heavy solvent fed above the mixture changes the relative volatility of "
      + "the pair on every stage below it, so the distillate can pass the composition "
      + "where the plain mixture's azeotrope would stop it. Which of the two a mixture "
      + "needs is read on a residue curve map, computed by the engine in the chapter on "
      + "residue curves.",
    note: "The unsolvented extractive column is not among the recorded runs: an azeotropic "
      + "distillate for the plain mixture is a statement of the case's own README and is "
      + "left there.",
    leadsTo: {
      tool: "residue-curves",
      toolLabel: "Residue curve maps",
      stepTitle: "Lever rule and limiting splits",
      body: "The map of what boiling does to a ternary mixture shows which products a "
        + "simple column can reach and where a distillation boundary stops it; that "
        + "chapter computes it with the engine.",
    },
  },
  {
    n: 6,
    title: "Shortcut sizing",
    body: "With each column's job fixed by the balance, the column is sized. Where the "
      + "mixture is nearly ideal the classical shortcut is the first tool: {@fenske-equation|Fenske}'s "
      + "equation gives the minimum stages at total reflux, Underwood's the minimum "
      + "reflux, the reflux is chosen as a multiple f of that minimum (capital against "
      + "energy), and Gilliland's correlation gives the stage count for it. The engine's "
      + "shortcut column (ShortcutColumn.cpp) evaluates the relations below. Every "
      + "relative volatility is K_i over K_HK at one state, the feed's {@bubble-point|bubble point} at "
      + "the column pressure, and is held constant; the textbook's usual choice is a "
      + "geometric mean of the top and bottom values. Underwood's root is searched "
      + "between the volatilities of the two keys, and a negative minimum reflux is "
      + "published as zero. Gilliland's graph is evaluated in Molokanov's closed form. "
      + "Kirkbride's relation places the feed, counted from the top. The recovery column "
      + "of the extractive plant, which splits water from a glycol that boils far above "
      + "it, is a place where this holds: the shortcut column, run on that column's own "
      + "converged feed, gives its minimum reflux, and the shipped design runs at "
      + "several times that. Where the mixture has an azeotrope the same arithmetic is "
      + "invalid: the relative volatility frozen at the feed's bubble point falls to one "
      + "at the azeotrope, so the three columns that sit on an azeotrope here (the "
      + "extractive column and both columns of the pressure-swing pair) are sized by the "
      + "rigorous curve of reflux against stages.",
    formula: String.raw`\begin{aligned}
N_\mathrm{min} &= \frac{\ln\!\left[\dfrac{r_\mathrm{LK}}{1 - r_\mathrm{LK}}\,
  \dfrac{1 - r_\mathrm{HK}}{r_\mathrm{HK}}\right]}{\ln \alpha_\mathrm{LK}}\\[6pt]
\sum_i \frac{\alpha_i\,z_i}{\alpha_i - \theta} &= 1 - q, \qquad
R_\mathrm{min} = \sum_i \frac{\alpha_i\,x_{D,i}}{\alpha_i - \theta} - 1, \qquad
R = f\,R_\mathrm{min}\\[6pt]
X &= \frac{R - R_\mathrm{min}}{R + 1}, \qquad
Y = 1 - \exp\!\left[\frac{1 + 54.4\,X}{11 + 117.2\,X}\,\frac{X - 1}{\sqrt{X}}\right], \qquad
N = \frac{Y + N_\mathrm{min}}{1 - Y}\\[6pt]
\frac{N_\mathrm{R}}{N_\mathrm{S}} &= \left[\frac{z_\mathrm{HK}}{z_\mathrm{LK}}
  \left(\frac{x_{B,\mathrm{LK}}}{x_{D,\mathrm{HK}}}\right)^{2}\frac{B}{D}\right]^{0.206}
\end{aligned}`,
    where: [
      { sym: "N_\\mathrm{min}", means: "Minimum number of {@equilibrium-stage|equilibrium stages}, at total reflux "
          + "(Fenske).", unit: "-" },
      { sym: "r_\\mathrm{LK}", means: "Declared fraction of the feed's light key recovered in "
          + "the distillate.", unit: "-" },
      { sym: "r_\\mathrm{HK}", means: "Declared fraction of the feed's heavy key recovered in "
          + "the distillate.", unit: "-" },
      { sym: "\\alpha_i", means: "Relative volatility of component i to the heavy key, K_i "
          + "over K_HK at the feed's bubble point.", unit: "-" },
      { sym: "\\alpha_\\mathrm{LK}", means: "Relative volatility of the light key to the heavy "
          + "key at the same state.", unit: "-" },
      { sym: "z_i", means: "Mole fraction of component i in the feed.", unit: "-" },
      { sym: "\\theta", means: "Underwood's root, between one and the light key's "
          + "volatility.", unit: "-" },
      { sym: "q", means: "Liquid fraction of the feed, one minus its vapour fraction.",
        unit: "-" },
      { sym: "R_\\mathrm{min}", means: "Minimum reflux ratio; published as zero when the sum "
          + "gives a negative value.", unit: "-" },
      { sym: "x_{D,i}", means: "Mole fraction of component i in the distillate, from Fenske's "
          + "distribution of the components.", unit: "-" },
      { sym: "R", means: "Reflux ratio of the column, liquid returned to the top divided by "
          + "distillate drawn off.", unit: "-" },
      { sym: "f", means: "The multiple of the minimum reflux the design chooses "
          + "(refluxFactor in the case).", unit: "-" },
      { sym: "X", means: "Gilliland's abscissa.", unit: "-" },
      { sym: "Y", means: "Gilliland's ordinate, (N - N_min)/(N + 1), in Molokanov's closed "
          + "form.", unit: "-" },
      { sym: "N", means: "Number of equilibrium stages at the reflux R.", unit: "-" },
      { sym: "N_\\mathrm{R}", means: "Stages above the feed (rectifying section).",
        unit: "-" },
      { sym: "N_\\mathrm{S}", means: "Stages below the feed (stripping section); the engine "
          + "publishes the feed stage N - N_S, counted from the top.", unit: "-" },
      { sym: "z_\\mathrm{HK}", means: "Mole fraction of the heavy key in the feed.",
        unit: "-" },
      { sym: "z_\\mathrm{LK}", means: "Mole fraction of the light key in the feed.",
        unit: "-" },
      { sym: "x_{B,\\mathrm{LK}}", means: "Mole fraction of the light key in the bottoms.",
        unit: "-" },
      { sym: "x_{D,\\mathrm{HK}}", means: "Mole fraction of the heavy key in the distillate.",
        unit: "-" },
      { sym: "B", means: "Bottoms rate.", unit: "kmol/h" },
      { sym: "D", means: "Distillate rate.", unit: "kmol/h" },
    ],
    note: "In an extractive column more reflux can give a worse product, because reflux "
      + "dilutes the solvent on the stages; a multiple of R_min carries no meaning there. "
      + "The reflux sweep shows the maximum.",
    leadsTo: {
      tool: "fug",
      toolLabel: "Shortcut column design (FUG)",
      stepTitle: "Minimum number of stages: the Fenske equation",
      body: "The shortcut chapter derives Fenske, Underwood and Gilliland and runs them "
        + "on a binary; this chapter applies the same engine column to a plant's recovery "
        + "column.",
    },
  },
  {
    n: 7,
    title: "Feed stage",
    body: "A feed stage is a design variable with a minimum cost: a stage too high or too "
      + "low forces more reflux, or costs product. A column with two feeds has two such "
      + "variables with different duties. In the extractive column the solvent enters "
      + "near the top, and the stages above it serve only to wash the solvent out of the "
      + "distillate; the mixture enters far below it and the stages between the two "
      + "feeds carry the extraction. In the recovery column the feed stage decides how "
      + "much water is left in the glycol that returns, and that water costs the whole "
      + "plant purity, so the feed stage of one column is specified by the column that "
      + "depends on it. Kirkbride's estimate of the previous section can publish a value "
      + "outside the column when the split is extreme; the rigorous column, swept over "
      + "stages, stays inside it. The example is the three sweeps, each a whole-plant "
      + "run per stage.",
    note: "The chapter on the feed stage does the single-column version of this sweep: a "
      + "minimum-duty curve and the pinched profiles that explain it.",
    leadsTo: {
      tool: "feed-stage",
      toolLabel: "Feed-stage location",
      stepTitle: "Misplaced feed at fixed product purities",
      body: "That chapter sweeps the feed stage of one column at fixed purities and shows "
        + "the minimum-duty stage and why it sits where it does.",
    },
  },
  {
    n: 8,
    title: "Solvent circulation and reflux of an extractive column",
    body: "Some design variables belong to no single column. In the extractive plant it is "
      + "the solvent circulation: it buys purity steeply at first and almost nothing past "
      + "a point, while every additional unit of it costs reboiler duty in the extractive "
      + "column (the glycol must be heated to the base temperature) and cooler duty on "
      + "the way back. The converged circulating rate exceeds the seed by one constant "
      + "in every run, the make-up and the seed's own water: the iteration did not move "
      + "the solvent, so the seed is a specification. The reflux of the extractive "
      + "column is the second variable of this kind. In an ordinary column more reflux "
      + "gives a purer distillate; here reflux also dilutes the solvent on the stages, "
      + "so the purity passes through a maximum while the reboiler duty rises throughout.",
    note: "A point that did not converge is listed under its sweep with the engine's "
      + "message.",
  },
  {
    n: 9,
    title: "Pressure of a pressure-swing pair",
    body: "In the pressure-swing pair the network variable is the pressure of the "
      + "high-pressure column. The pressure acts on the network and not on one column: "
      + "it moves an azeotrope, that moves the lever arm of the network balance, so it "
      + "changes the recycle, and the recycle changes both columns' duties. The price is "
      + "the temperature of the high-pressure reboiler (a dearer steam level) and a "
      + "thicker shell. Keeping the shipped recycle while the pressure changes puts the "
      + "products off specification, because the recycle was a result of the balance and "
      + "not a constant. The example therefore carries two rows per pressure: the "
      + "shipped recycle kept, and the recycle the lever rule asks for at the "
      + "high-pressure distillate that run printed.",
    note: "Every point is an engine run, and one variable moves at a time.",
  },
  {
    n: 10,
    title: "Recycle convergence",
    body: "A recycle is closed by tearing it: the stream is guessed, the units are run once "
      + "round the loop, the stream that comes back is compared with the guess, and the "
      + "guess is updated. Wegstein's method accelerates the substitution with a secant "
      + "slope per component; Newton on the tear streams uses the loop's {@jacobian|Jacobian}. Both "
      + "plants here are closed by Wegstein, and the example prints the recorded history "
      + "of each tear (the change of the tear stream per iteration, and the tear flow). "
      + "Convergence in a few iterations proves that the loop's map is contracting from "
      + "the seed; it proves nothing about the seed as a design, and the extractive "
      + "plant shows it: the solvent flow comes out where it went in. The other way to "
      + "choose the stage counts, the feed stages, the reflux ratios and the recycle "
      + "together is an optimiser, and the literature poses this as a {@mixed-integer-program|mixed-integer nonlinear programme} "
      + "in which the number of trays and the feed tray are binary "
      + "variables (the references below, cited by title: none of them was read for "
      + "this page). Choupo's optimiser searches a continuous variable, and an {@integer-variable|integer variable} "
      + "such as a stage count is enumerated, one run per value, or handled "
      + "natively by its mesh-adaptive method (OptimizationDriver.cpp, the integer "
      + "branch).",
    note: "The chapter sweeps one variable at a time; an optimisation over all of them at "
      + "once needs a cost model, which is outside it.",
  },
  {
    n: 11,
    title: "Shipped designs and the procedure",
    body: "The two shipped cases were fixed by scaling a published design, and so they "
      + "test the procedure of the preceding sections. The extractive plant's stage "
      + "counts and reflux ratios were scaled from a textbook example of another system, "
      + "its solvent ratio swept for purity (not for cost), and its feed stages declared "
      + "without a sweep. The procedure's design for its recovery column is a reflux at a "
      + "low multiple of the shortcut's minimum, with the feed stage found by sweep, and "
      + "the rigorous plant is its judge. At the procedure's own point the run stops "
      + "without converging and is listed with the engine's message. Every converged "
      + "neighbour at that reflux (the feed a few stages up or down, a shorter column, a "
      + "slightly lower reflux) cuts the recovery reboiler and leaves water in the glycol "
      + "that returns, and the extractive column pays for that water in product purity. "
      + "A reflux between the shortcut's and the shipped one keeps part of the saving "
      + "with the recycle nearly as dry as shipped. The shortcut sizes one column to its "
      + "own key recoveries; a recycle carries whatever that column lets through to the "
      + "column that depends on it, so the shortcut's design is a starting point and the "
      + "rigorous run of the whole plant decides. The "
      + "pressure-swing pair is a published design that is already the product of an "
      + "optimisation, and the procedure leaves it as it is; the pressure row shows how "
      + "its duties move with the one variable the design left at a round value. The "
      + "example sets the shipped design against the changed one, row by row, with the "
      + "measured consequence.",
    note: "The row at the intermediate reflux betters the shipped design on the column it "
      + "touched; with one variable moved at a time and no annual cost it is short of an "
      + "optimum.",
  },
];

export const COLUMN_NETWORK_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "recorded-run",
    title: "Recorded runs.",
    body: "Every plant number is a recorded run of a scratch copy of one of the two shipped "
      + "cases (bin/curate/c560_column_network_table.py moves one dict scalar at a time "
      + "and copies the KPIs the engine printed), at the engine commit each example "
      + "names. The cases reproduce each point: the same scalar changed in a copy, and "
      + "the copy run.",
  },
  {
    id: "simple-columns",
    title: "Simple columns and sharp splits.",
    body: "The count of sequences and the heuristics are for simple columns, each with its "
      + "own condenser and reboiler, making sharp splits. Thermally coupled arrangements "
      + "(a side rectifier, a side stripper, the fully coupled pair and its single-shell "
      + "form, the divided-wall column) lie outside the count and outside this chapter; "
      + "every column of the two recorded plants is a simple column.",
  },
  {
    id: "not-an-optimum",
    title: "One variable at a time.",
    body: "The page moves one variable and holds the others, and it carries no annual "
      + "cost. The changed designs that converge trade reboiler duty against product "
      + "purity, and the cheapest plant is outside what these rows decide.",
  },
  {
    id: "thermo-quality",
    title: "Thermodynamic records outside their data.",
    body: "Both glycol pairs of the extractive plant are regressions promoted to the "
      + "catalogue automatically, the water and glycol pair graded severe; the "
      + "acetone and methanol record is fitted near atmospheric pressure and used at "
      + "ten times that with an ideal vapour. The shapes of the curves are the result, "
      + "not their third figure; each case's README says the same.",
  },
  {
    id: "solver-model",
    title: "Solver model of the two records.",
    body: "Both plants' runs were recorded with the full MESH model, which solves the "
      + "stage energy balances with the material balances and the equilibrium: a "
      + "reboiler duty is the column's overall first law, and the reboiler's own "
      + "envelope on the stage traffic, printed beside it, equals it. An earlier record "
      + "of the extractive plant was made at constant molar overflow; every number of "
      + "that plant on this page is of the full MESH record.",
  },
  {
    id: "sequencing-not-computed",
    title: "Sequencing by rules and a reference.",
    body: "The heuristics are rules and their source, and the count of sequences is the "
      + "page's arithmetic. The tree holds no study of alternative column sequences, so "
      + "the page prints no engine number for the order of splits, and the vapour loads "
      + "it prints are those of the two recorded plants.",
  },
  {
    id: "no-heat-integration",
    title: "Heat integration of the pressure-swing pair.",
    body: "The obvious match, the high-pressure column's condenser against the "
      + "low-pressure column's reboiler (the condenser is the hotter of the two), is "
      + "a design step the cases do not take, so the duties shown are the two "
      + "columns' own and no credit is taken for that match.",
  },
  {
    id: "tear-seed-is-a-specification",
    title: "Solvent rate as the tear's seed.",
    body: "The circulating solvent is the value typed in the case's tear seed file; the "
      + "iteration leaves it where it was put. The page says so and sweeps it as a "
      + "design specification. A case in which the solvent rate is a result would state "
      + "it as a specification and not as an estimate.",
  },
  {
    id: "convergence",
    title: "Swept points without convergence.",
    body: "A point whose recycle or column did not converge is recorded as failed with "
      + "the engine's message and listed under its sweep; it is absent from the curves. "
      + "A failed point is a limit of the engine's robustness on that change, from the "
      + "case's own starting profile, and it leaves open whether a steady state exists "
      + "there: the recovery column's point at the shortcut's reflux is one of them, "
      + "with converged runs on both sides of its feed stage.",
  },
];

/** The problems at the foot of the chapter, each naming the section it rests on. */
export const COLUMN_NETWORK_QUIZ: readonly QuizQuestion[] = [
  {
    id: "sequence-count", steps: [1],
    q: "How many sequences of simple columns make four products by sharp splits?",
    options: ["Three", "Four", "Five", "Six"],
    correct: 2,
    feedback: "The first cut leaves one and three, two and two, or three and one products: "
      + "two, one and two sequences, five in all (Number of sequences).",
  },
  {
    id: "who-fixes-d", steps: [4],
    q: "In a plant with several columns and a recycle, what fixes a column's distillate rate?",
    options: [
      "The balance written around the whole network, with every recycle as an unknown",
      "The column's own reflux ratio",
      "The number of stages of the column",
      "The feed stage",
    ],
    correct: 0,
    feedback: "A column's distillate rate is a result of the network's material balance; "
      + "the column only delivers the split it is given (Network material balance).",
  },
  {
    id: "solvent-design-variable", steps: [4, 8],
    q: "Why is the circulating solvent rate of the extractive plant a design variable and not a result?",
    options: [
      "Because the solvent is expensive",
      "Because the balance is satisfied by any solvent inventory when the two distillate rates sum to the fresh feed plus the make-up, so no equation fixes it",
      "Because the recovery column cannot remove glycol",
      "Because Wegstein's method cannot converge",
    ],
    correct: 1,
    feedback: "The tear's flow map is the identity: the recycle that returns equals the one "
      + "that left, so the loop has a free direction that the designer must fix.",
  },
  {
    id: "extractive-reflux", steps: [6, 8],
    q: "In an extractive column, what does more reflux do once it is above its optimum?",
    options: [
      "Gives a purer distillate",
      "Gives a worse distillate, because reflux dilutes the solvent on the stages",
      "Makes the column need fewer stages with no other effect",
      "Moves the azeotrope",
    ],
    correct: 1,
    feedback: "The solvent does its work by being concentrated on the stages; reflux "
      + "dilutes it, so purity has a maximum in the reflux ratio and a multiple of the "
      + "minimum reflux carries no meaning here.",
  },
  {
    id: "pressure-recycle", steps: [9],
    q: "Why does the recycle of a pressure-swing pair fall as the high-pressure column's pressure rises?",
    options: [
      "The pump uses less energy",
      "The azeotrope moves with pressure, the lever arm of the balance opens, and a smaller recycle closes it",
      "The reflux ratio rises",
      "The low-pressure column is bigger",
    ],
    correct: 1,
    feedback: "The pressure moves the azeotrope, so the compositions that the lever rule "
      + "uses move apart and the recycle that balances the network falls.",
  },
  {
    id: "shortcut-where", steps: [6],
    q: "Where may the Fenske-Underwood-Gilliland shortcut be used to size a column of the network?",
    options: [
      "On any column, with the relative volatility taken at the feed",
      "Where the mixture is nearly ideal, such as the recovery column that separates water from glycol; not on a column that sits on an azeotrope",
      "Only on the first column of a sequence",
      "Nowhere, because the shortcut is always wrong",
    ],
    correct: 1,
    feedback: "The shortcut freezes one relative volatility; where a split is easy and the "
      + "volatility is large it is a sound starting point, which the rigorous run of the "
      + "whole plant then judges (in the recorded plant a reflux near the shortcut's "
      + "minimum leaves water in the recycled glycol); at an azeotrope the volatility "
      + "falls to one and the rigorous curve replaces it.",
  },
  {
    id: "converged-in-three", steps: [10],
    q: "A recycle loop converged in three Wegstein iterations. What does that prove?",
    options: [
      "That the flowsheet design is optimal",
      "That the recycle flow is a result of the balance",
      "That the columns are on specification",
      "That the accelerated iteration met the convergence test from this seed; it does not prove contraction, nor that the seed was a good design",
    ],
    correct: 3,
    feedback: "The accelerated recycle iteration met the specified convergence test from this initial guess. "
      + "One trajectory reaching a fixed point does not certify the behaviour of neighbouring trajectories (and the "
      + "acceleration changes the iteration observed): check the original balance residuals, the product specifications and the sensitivity to the initial guess separately. "
      + "In the extractive plant the fixed point is the seed itself, so convergence says "
      + "nothing about whether that solvent rate is the right one.",
  },
];
