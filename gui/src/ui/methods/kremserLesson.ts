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
  Stagewise absorption and stripping, as DATA: the chapter's opening
  paragraph, its sections (one per quantity or method), its problems and its
  limits.  A handbook chapter (C535, docs/design/c535-handbook-chapter.md):
  the definition, the relation with its units and validity, the physics as
  each quantity appears.

  EVERY RELATION IS STATED AS THE ENGINE'S ABSORBER EVALUATES IT
  (src/unitOperations/separation/Absorber.cpp, read 2026-12-06), and where the
  textbook writes it otherwise both are given and named:

    * the stage balances are written with the TOTAL entering flows L and V,
      constant on every stage (the textbook: solute-free flows and mole
      ratios, or mole fractions in a dilute solution);
    * K on stage j is Henry's constant at the stage temperature over the
      column pressure, at the compositions of the two FEEDS; the K and the A
      the unit publishes are at the gas feed temperature;
    * the recovery published is 1 - y_1/y_{N+1}, whatever the solvent
      carries (the textbook's Kremser fraction is referred to K x_0);
    * the energy balance is a lumped-heat-capacity one, solved with the
      solute balances by successive substitution.

  The worked examples are built by the page (KremserTool.tsx) from the
  engine's run; no number of a run is typed in this file.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The chapter's opening paragraph: its summary. */
export const KREMSER_OPENING = "In a counter-current absorber a liquid solvent removes a solute "
  + "from a gas over \\(N\\) ideal (equilibrium) stages; a stripper is the same cascade run the "
  + "other way, a gas removing a solute from a liquid.  Two lines in the plane of the liquid mole "
  + "fraction \\(x\\) and the gas mole fraction \\(y\\) describe either: the equilibrium line, "
  + "\\(y = K x\\) with \\(K = H(T)/P\\) for a dilute solute (Henry's law), and the operating "
  + "line of slope \\(L/V\\), the solute balance between passing streams.  Their slopes combine "
  + "in the absorption factor \\(A = L/(K V)\\) and its reciprocal, the stripping factor "
  + "\\(S = K V/L\\).  When both lines are straight the stage-to-stage calculation sums to the "
  + "Kremser equation, which gives the fraction absorbed from \\(A\\) and \\(N\\), or \\(N\\) "
  + "from \\(A\\) and the fraction required; at \\(A = 1\\) the fraction is "
  + "\\(N/(N+1)\\), and when \\(A < 1\\) no number of stages absorbs a fraction above "
  + "\\(A\\).  The diagram below is the engine's stage-by-stage solution of the column set "
  + "in the controls, ammonia absorbed from nitrogen by water, with its energy balance: the heat "
  + "of absorption warms the liquid, \\(K\\) rises down the column, and the fraction absorbed "
  + "falls below the Kremser value computed at the feed temperature.";

export const KREMSER_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Counter-current absorber",
    body: "The gas feed enters below the bottom stage and the solvent above the top stage.  "
      + "An {@equilibrium-stage|ideal stage} delivers a gas and a liquid in equilibrium with each other.  Stages "
      + "are numbered from the top, as in the engine's absorber unit "
      + "(src/unitOperations/separation/Absorber.cpp): the lean solvent, of solute mole "
      + "fraction \\(x_0\\), enters stage 1 and the clean gas, \\(y_1\\), leaves it; the gas "
      + "feed, \\(y_{N+1}\\), enters stage \\(N\\) and the rich liquid, \\(x_N\\), leaves it.  "
      + "The performance of the column is the fraction of the entering solute that leaves in "
      + "the liquid.",
    formula: String.raw`\varphi = \frac{V\,y_{N+1} - V\,y_1}{V\,y_{N+1}} = 1 - \frac{y_1}{y_{N+1}}`,
    where: [
      { sym: "\\varphi", means: "fraction of the solute of the gas feed that is absorbed; "
        + "the engine publishes it per species as recovery_<component>" },
      { sym: "V", means: "molar flow of the gas, taken constant and equal to that of the "
        + "gas feed stream (the engine's V_in; the engine works in kmol/s)", unit: "mol/s" },
      { sym: "y_{N+1}", means: "mole fraction of the solute in the gas feed" },
      { sym: "y_1", means: "solute in the gas leaving stage 1, per mole of gas feed (the "
        + "engine's stage variable; see {@operating-line|Operating line})" },
      { sym: "N", means: "number of ideal stages: the engine's `stages`, an input of the unit" },
    ],
    note: "The unit rates a column: \\(N\\) is declared and \\(\\varphi\\) is computed.  The "
      + "number of stages for a required \\(\\varphi\\) is obtained by a design specification "
      + "on `stages`, or from the Kremser equation where it is valid.  The engine sorts the "
      + "components into three classes.  A solute (declared with the role solute and holding "
      + "a {@henry-law|Henry's-law} record against the solvent) transfers between the phases.  The solvent "
      + "stays in the liquid: it is taken as non-volatile, and solvent arriving with the gas "
      + "leaves in the rich liquid.  Every other component stays in the phase it arrived in.  "
      + "The engine's \\(\\varphi\\) is referred to the solute of the gas feed alone; where "
      + "the solvent arrives carrying solute, the textbook's Kremser fraction is a different "
      + "ratio (see Kremser equation: fraction absorbed).",
  },
  {
    n: 2,
    title: "Equilibrium line: Henry's law",
    body: "Over a dilute solution the {@partial-pressure|partial pressure} of the solute is proportional to its "
      + "mole fraction in the liquid, \\(P y = H x\\).  Divided by the total pressure this is "
      + "a straight line through the origin of the \\(x\\)–\\(y\\) plane, whose slope is the "
      + "equilibrium ratio \\(K\\).  The solubility of a gas falls as the temperature rises: "
      + "for an exothermic dissolution \\(H\\), and with it \\(K\\), increases with \\(T\\).",
    formula: String.raw`y = K\,x \qquad K = \frac{H(T)}{P} \qquad H(T) = H_\mathrm{ref}\,\exp\!\left[\frac{\Delta H_\mathrm{diss}}{R}\left(\frac{1}{T} - \frac{1}{T_\mathrm{ref}}\right)\right]`,
    where: [
      { sym: "y", means: "mole fraction of the solute in the gas" },
      { sym: "x", means: "mole fraction of the solute in the liquid" },
      { sym: "K", means: "equilibrium ratio of the solute, the slope of the equilibrium line" },
      { sym: "H", means: "Henry's constant of the solute in the solvent, from the record "
        + "data/standards/parameters/Henry/<solute>-<solvent>.dat", unit: "Pa" },
      { sym: "P", means: "total pressure; the engine takes that of the gas feed for the "
        + "whole column", unit: "Pa" },
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "H_\\mathrm{ref}", means: "Henry's constant at the reference temperature", unit: "Pa" },
      { sym: "T_\\mathrm{ref}", means: "reference temperature of the record", unit: "K" },
      { sym: "\\Delta H_\\mathrm{diss}", means: "molar enthalpy of dissolution, negative for "
        + "an exothermic dissolution; the heat released on absorption is its negative",
        unit: "J/mol" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
    ],
    note: "The engine evaluates \\(K\\) on stage \\(j\\) at the stage temperature "
      + "\\(T_j\\), at the column pressure and at the compositions of the two feeds "
      + "(src/thermo/henrysLaw/HenrysLaw.H gives the temperature law): its \\(K\\) varies "
      + "along the column with temperature and never with the stage composition, so on one "
      + "stage the equilibrium line is straight.  The single value it publishes, "
      + "K_<component>, is taken at the temperature of the gas feed.  The textbook's "
      + "equilibrium line is curved for a concentrated or non-ideal solution and for a "
      + "solute that reacts in the liquid; none of these is represented here.",
  },
  {
    n: 3,
    title: "Operating line of the absorber",
    body: "A solute balance over the top of the column, from above stage 1 to below stage "
      + "\\(j\\), relates the gas rising from stage \\(j+1\\) to the liquid leaving stage "
      + "\\(j\\).  These two streams pass each other between stages, and the line through "
      + "the points \\((x_j, y_{j+1})\\) is the operating line.  For absorption it lies above "
      + "the equilibrium line: the gas holds more solute than the liquid beside it could "
      + "support.",
    formula: String.raw`y_{j+1} = \frac{L}{V}\,x_j + y_1 - \frac{L}{V}\,x_0`,
    derivation: [
      { step: "Solute-free flows and {@mole-ratio|mole ratios} (the textbook's exact form).  The carrier "
        + "gas and the solvent cross the column unchanged, so the balance in mole ratios is "
        + "a straight line at any concentration.",
        eq: String.raw`Y_{j+1} = \frac{L'}{V'}\,X_j + Y_1 - \frac{L'}{V'}\,X_0 \qquad Y = \frac{y}{1-y} \qquad X = \frac{x}{1-x}` },
      { step: "Total flows taken constant (the engine's form, and the textbook's for a "
        + "dilute solution).  The solute balance from the top of the column to below stage "
        + "\\(j\\):",
        eq: String.raw`V\,y_{j+1} + L\,x_0 = V\,y_1 + L\,x_j` },
    ],
    where: [
      { sym: "L", means: "molar flow of the liquid, taken constant and equal to that of the "
        + "entering solvent stream, solute included (the engine's L_in)", unit: "mol/s" },
      { sym: "x_j", means: "solute in the liquid leaving stage j, per mole of entering "
        + "solvent stream" },
      { sym: "y_{j+1}", means: "solute in the gas leaving stage j+1, per mole of gas feed" },
      { sym: "x_0", means: "mole fraction of the solute in the entering solvent" },
      { sym: "Y", means: "mole ratio in the gas", unit: "mol solute / mol carrier gas" },
      { sym: "X", means: "mole ratio in the liquid", unit: "mol solute / mol solvent" },
      { sym: "Y_{j+1},\\ X_j", means: "mole ratios of the gas leaving stage j+1 and of the "
        + "liquid leaving stage j" },
      { sym: "L'", means: "molar flow of solute-free solvent", unit: "mol/s" },
      { sym: "V'", means: "molar flow of solute-free carrier gas", unit: "mol/s" },
    ],
    note: "The engine writes its stage balances with \\(L\\) and \\(V\\) equal to the total "
      + "flows of the two entering streams on every stage, and publishes their ratio as "
      + "L_over_V: on the chapter case as authored that is 150/100, the whole gas stream, "
      + "where the solute-free ratio is 150/90.  Its stage variables are therefore moles of "
      + "solute per mole of entering stream.  After the solution it rebuilds the flows of "
      + "each stage from the component flows, and the profile and the outlet streams it "
      + "publishes carry mole fractions that sum to one and flows that close the solute "
      + "balance.  The two forms coincide as the solution becomes dilute; in a concentrated "
      + "gas the line through the published points is slightly curved.",
  },
  {
    n: 4,
    title: "Minimum liquid-to-gas ratio",
    body: "For a required fraction absorbed, a lower solvent rate lowers the slope of the "
      + "operating line until the line meets the equilibrium line.  At the point of contact "
      + "the {@driving-force|driving force} is zero and the number of stages is infinite: that slope is the "
      + "minimum liquid-to-gas ratio.  With straight lines the contact is at the rich end, "
      + "where the liquid leaving stage \\(N\\) is in equilibrium with the gas feed, "
      + "\\(x_N = y_{N+1}/K\\).",
    formula: String.raw`\left(\frac{L}{V}\right)_{\min} = \frac{y_{N+1} - y_1}{y_{N+1}/K - x_0} \qquad \left(\frac{L}{V}\right)_{\min} = K\,\varphi \quad (x_0 = 0)`,
    where: [
      { sym: "\\min", means: "subscript: the value at which the two lines touch" },
    ],
    note: "In terms of the absorption factor the condition for a solute-free solvent is "
      + "\\(A_{\\min} = \\varphi\\): with \\(A < 1\\) no number of stages absorbs a fraction "
      + "larger than \\(A\\).  The relation holds for straight lines, so for one temperature; "
      + "where the liquid warms, the equilibrium line at the rich end is steeper than at the "
      + "feed temperature and the true minimum is higher.  The engine does not evaluate a "
      + "minimum ratio; the page computes it from the engine's \\(K\\).",
  },
  {
    n: 5,
    title: "Absorption factor and stripping factor",
    defines: [
      { id: "absorption-factor", name: "Absorption factor",
        terms: ["absorption factor", "absorption factors"] },
      { id: "stripping-factor", name: "Stripping factor",
        terms: ["stripping factor", "stripping factors"] },
    ],
    body: "The absorption factor is the ratio of the slope of the operating line to the "
      + "slope of the equilibrium line; the stripping factor is its reciprocal.  With "
      + "\\(A > 1\\) the two lines diverge towards the rich end and each added stage adds to "
      + "the fraction absorbed, which tends to one.  With \\(A < 1\\) they converge towards "
      + "the rich end, the liquid leaving approaches equilibrium with the gas feed, and the "
      + "fraction absorbed tends to \\(A\\): more solvent, a lower temperature or a higher "
      + "pressure raises \\(A\\); more stages do not.",
    formula: String.raw`A = \frac{L}{K\,V} \qquad S = \frac{K\,V}{L} = \frac{1}{A}`,
    where: [
      { sym: "A", means: "absorption factor of a solute" },
      { sym: "S", means: "stripping factor of a solute" },
    ],
    note: "The engine's A_<component> is \\(L_\\mathrm{in}/(K\\,V_\\mathrm{in})\\) with the "
      + "total flows of the two entering streams and \\(K\\) at the temperature of the gas "
      + "feed; it is published for every species present in the gas feed, the carrier gas "
      + "included, and it is a label of the column, not a quantity the stage solution uses.  "
      + "The textbook writes \\(A = L'/(m V')\\) with solute-free flows and the slope "
      + "\\(m\\) of the equilibrium line in mole ratios; the two agree for a dilute solute.  "
      + "A value of \\(A\\) near 1.4 is the classical compromise between solvent rate and "
      + "number of stages.",
  },
  {
    n: 6,
    title: "Kremser equation: fraction absorbed",
    body: "With \\(y = K x\\) on every stage and constant \\(L\\), \\(V\\) and \\(K\\), the "
      + "balance on one stage is a linear difference equation with constant coefficients, "
      + "and the changes of gas composition from stage to stage form a geometric series of "
      + "ratio \\(A\\).  Its sum gives the fraction absorbed in closed form.",
    formula: String.raw`\begin{aligned}
\frac{y_{N+1} - y_1}{y_{N+1} - K\,x_0} &= \frac{A^{N+1} - A}{A^{N+1} - 1} &\quad& A \ne 1\\
\frac{y_{N+1} - y_1}{y_{N+1} - K\,x_0} &= \frac{N}{N+1} &\quad& A = 1
\end{aligned}`,
    derivation: [
      { step: "Solute balance on stage \\(j\\), with \\(x = y/K\\) and \\(y_0 \\equiv K x_0\\), "
        + "the gas that would be in equilibrium with the entering solvent:",
        eq: String.raw`L\,x_{j-1} + V\,y_{j+1} = L\,x_j + V\,y_j \;\Rightarrow\; y_{j+1} - y_j = A\,(y_j - y_{j-1})` },
      { step: "The \\(N+1\\) successive differences are a geometric series; summed from "
        + "stage 0 to stage \\(N\\):",
        eq: String.raw`y_{N+1} - y_0 = (y_1 - y_0)\,\frac{A^{N+1} - 1}{A - 1}` },
    ],
    where: [
      { sym: "y_0", means: "the gas mole fraction in equilibrium with the entering solvent, "
        + "K x_0; zero for a solute-free solvent" },
      { sym: "y_j", means: "solute in the gas leaving stage j, per mole of gas feed" },
      { sym: "x_{j-1},\\ y_{j-1}", means: "the liquid and the gas leaving the stage above, j−1" },
    ],
    note: "The left-hand side is the fraction absorbed relative to the largest amount the "
      + "entering solvent can take; it equals the engine's \\(\\varphi\\) only for a "
      + "solute-free solvent, \\(x_0 = 0\\).  As \\(N\\) grows the right-hand side tends to "
      + "one for \\(A > 1\\) and to \\(A\\) for \\(A < 1\\); at \\(A = 1\\) the two branches "
      + "meet (a removable singularity).  The engine does not evaluate this equation.  The "
      + "page evaluates it at the engine's \\(A\\) and \\(N\\) and draws it beside the "
      + "engine's stage-by-stage result; the comparison is with this absorber model "
      + "(Henry's law, constant total flows, \\(K\\) a function of the stage temperature), "
      + "not with a measured column.",
  },
  {
    n: 7,
    title: "Kremser equation: number of ideal stages",
    body: "Solved for \\(N\\), the same equation gives the number of ideal stages for a "
      + "required separation.  The result is not an integer; the column takes the next "
      + "integer above it.",
    formula: String.raw`N = \frac{\ln\!\left[\dfrac{y_{N+1} - K\,x_0}{y_1 - K\,x_0}\left(1 - \dfrac{1}{A}\right) + \dfrac{1}{A}\right]}{\ln A} \qquad N = \frac{\varphi}{1 - \varphi} \quad (A = 1,\ x_0 = 0)`,
    note: "For a solute-free solvent the ratio of concentrations in the logarithm is "
      + "\\(1/(1 - \\varphi)\\).  The argument of the logarithm must be positive: for "
      + "\\(A < 1\\) that requires \\(\\varphi < A\\), the condition of the minimum "
      + "liquid-to-gas ratio.  The engine does not evaluate this equation either: it is the "
      + "page's arithmetic.  In the engine the number of stages for a required recovery is a "
      + "design specification that varies `stages` on the stage-by-stage solution.",
  },
  {
    n: 8,
    title: "Stripping",
    body: "In a stripper the rich liquid enters stage 1 at the top and the stripping gas "
      + "enters below stage \\(N\\); the solute leaves the liquid.  The cascade and the "
      + "balances are those of the absorber with the two phases exchanged, and the Kremser "
      + "equation takes the same form in the stripping factor.",
    formula: String.raw`\sigma = \frac{x_0 - x_N}{x_0 - y_{N+1}/K} = \frac{S^{N+1} - S}{S^{N+1} - 1} \quad (S \ne 1)`,
    where: [
      { sym: "\\sigma", means: "fraction of the solute of the liquid feed that is stripped, "
        + "relative to the largest amount the entering gas can take" },
      { sym: "x_N", means: "solute in the liquid leaving stage N, the bottom stage" },
    ],
    note: "A solute is absorbed readily when \\(A > 1\\) and stripped readily when "
      + "\\(S > 1\\); stripping is favoured by a high temperature and a low pressure, which "
      + "raise \\(K\\).  The engine's stripper unit "
      + "(src/unitOperations/separation/Stripper.cpp) publishes S_<component> "
      + "\\(= K V/L\\) with \\(K\\) at the temperature of the liquid feed, the ratio "
      + "V_over_L, the fraction stripped as recovery_<component>, and the cooling of the "
      + "liquid as dT_drop.  The diagram of this chapter reads absorber runs only: it "
      + "looks for the A_<component> results, which the stripper does not publish.",
  },
  {
    n: 9,
    title: "Stagewise solution with an energy balance",
    body: "The engine does not use the Kremser equation.  For each solute it solves the "
      + "\\(N\\) stage balances together, as a tridiagonal linear system in the liquid "
      + "compositions, with \\(K\\) evaluated on each stage at that stage's temperature.  "
      + "The temperatures come from an energy balance on each stage, in which the heat of "
      + "absorption released on the stage is carried away by the two streams.",
    formula: String.raw`-L\,x_{j-1} + \left(L + V K_j\right) x_j - V K_{j+1}\,x_{j+1} = 0 \qquad y_j = K_j\,x_j \qquad K_j = \frac{H(T_j)}{P}`,
    derivation: [
      { step: "The ends of the cascade: the solvent enters stage 1 and the gas feed stage "
        + "\\(N\\), so the terms in \\(x_0\\) and \\(y_{N+1}\\) are known and move to the "
        + "right-hand side of the first and the last equation.",
        eq: String.raw`\left(L + V K_1\right) x_1 - V K_2\,x_2 = L\,x_0 \qquad -L\,x_{N-1} + \left(L + V K_N\right) x_N = V\,y_{N+1}` },
      { step: "Energy balance on stage \\(j\\), with constant heat-capacity flows; "
        + "\\(T_0\\) is the temperature of the entering solvent and \\(T_{N+1}\\) that of "
        + "the gas feed.",
        eq: String.raw`-C_L\,T_{j-1} + \left(C_L + C_V\right) T_j - C_V\,T_{j+1} = Q_j \qquad C_L = L\,c_{p,L} \qquad C_V = V\,c_{p,V}` },
      { step: "Heat released on stage \\(j\\): the solute the gas loses in crossing the "
        + "stage, times the heat of absorption, summed over the solutes.",
        eq: String.raw`Q_j = \sum_i V \left(y_{i,j+1} - y_{i,j}\right) \left(-\Delta H_{\mathrm{diss},i}\right)` },
    ],
    where: [
      { sym: "K_j", means: "equilibrium ratio on stage j, at the stage temperature" },
      { sym: "K_{j+1},\\ x_{j+1}", means: "the equilibrium ratio and the liquid composition "
        + "of the stage below, j+1" },
      { sym: "x_{N-1},\\ K_N", means: "the liquid leaving stage N−1 and the equilibrium "
        + "ratio of the bottom stage" },
      { sym: "T_j", means: "temperature of stage j; both streams leave the stage at it", unit: "K" },
      { sym: "T_{j-1},\\ T_{j+1}", means: "temperatures of the stages above and below", unit: "K" },
      { sym: "C_L", means: "heat-capacity flow of the liquid", unit: "W/K" },
      { sym: "C_V", means: "heat-capacity flow of the gas", unit: "W/K" },
      { sym: "c_{p,L}", means: "molar heat capacity of the liquid: that of the pure solvent "
        + "at the mean of the two feed temperatures, held constant", unit: "J/(mol K)" },
      { sym: "c_{p,V}", means: "molar ideal-gas heat capacity of the gas feed mixture at the "
        + "same temperature, held constant", unit: "J/(mol K)" },
      { sym: "Q_j", means: "heat of absorption released on stage j", unit: "W" },
      { sym: "y_{i,j},\\ y_{i,j+1}", means: "solute i in the gas leaving stages j and j+1, "
        + "per mole of gas feed" },
      { sym: "\\Delta H_{\\mathrm{diss},i}", means: "molar enthalpy of dissolution of "
        + "solute i, from its Henry record", unit: "J/mol" },
    ],
    note: "The two systems are solved in turn: \\(K_j\\) at the current temperatures, the "
      + "solute systems, the heats \\(Q_j\\), the temperature system; the new temperatures "
      + "are under-relaxed by one half, and the passes stop when no stage temperature moves "
      + "by more than 0.001 K.  The column is adiabatic, the solvent does not evaporate, and "
      + "the heat capacities are those of the solvent and of the feed gas alone; the engine "
      + "announces this lumped energy model in the run.  The result nonIsothermal is 1 when "
      + "this balance was solved.  Without the solvent's liquid heat capacity, the gas heat "
      + "capacities or a heat of dissolution, the engine solves the solute "
      + "systems once at the mean of the two feed temperatures and reports nonIsothermal 0.  "
      + "With one \\(K\\) on every stage the stage equations above are the difference "
      + "equation of the Kremser derivation, and for a solute-free solvent their solution "
      + "is the Kremser fraction at that \\(K\\).",
  },
  {
    n: 10,
    title: "Validity of the straight-line solution",
    body: "The Kremser equation holds when one absorption factor applies to every stage: "
      + "constant molar flows of gas and liquid, and one equilibrium ratio.  Three effects "
      + "break it.  The heat of absorption warms the liquid, \\(K\\) rises with "
      + "temperature and \\(A\\) falls where the absorption takes place.  In a concentrated "
      + "gas the flow of gas falls and that of liquid rises as the solute transfers, so "
      + "\\(L/V\\) varies along the column.  In a concentrated or non-ideal solution the "
      + "equilibrium line is curved.",
    note: "The engine's absorber carries the first effect and neither of the others: its "
      + "stage balances keep the total flows constant and its \\(K\\) depends on the stage "
      + "temperature alone.  The difference between its fraction absorbed and the Kremser "
      + "value at the feed-temperature \\(A\\) therefore measures the effect of the "
      + "temperature profile within this model.  An absorption with a large heat effect is "
      + "designed with cooling between stages or of the solvent, so that the stages operate "
      + "near the temperature at which \\(A\\) was chosen.",
  },
];

export const KREMSER_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "straight-equilibrium",
    title: "Straight equilibrium line",
    body: "The Kremser equation sums a geometric series, and that series exists only "
      + "because each step scales by the same factor A.  A curved equilibrium line (a "
      + "concentrated solute, a solute that reacts in the liquid) breaks the series and "
      + "the equation is no longer exact.  The engine's absorber does not represent a "
      + "curved line either: it accepts a property package that names a solvent and holds "
      + "a Henry's-law record for each solute, and refuses by name a package without them; it evaluates "
      + "K at the compositions of the feeds, so its K varies with the stage temperature and "
      + "never with the stage composition.  What the stage-by-stage solution adds to the "
      + "equation is the temperature profile.",
  },
  {
    id: "isothermal",
    title: "One temperature",
    body: "The heat of solution warms the liquid as it descends, K rises, and A falls "
      + "where the equation takes it as constant.  The page shows the temperature rise of "
      + "the run when it has one, and the difference beside the plot is its consequence.  "
      + "The engine's energy balance is itself a simplification: constant heat capacities "
      + "of the solvent and of the feed gas, an adiabatic column, a solvent that does not "
      + "evaporate.  Evaporation of the solvent into a dry gas cools a real column and is "
      + "outside this model, as is cooling between stages.",
  },
  {
    id: "dilute",
    title: "Dilute solution and constant flows",
    body: "The mole-ratio construction is exact only when the equilibrium is also linear "
      + "in ratios (Y = m·X); with y = K·x that holds only for a dilute solute.  The "
      + "carrier gas is taken as insoluble and the solvent as non-volatile, both crossing "
      + "the column unchanged; a solvent that evaporates into the gas, or a carrier that "
      + "dissolves, is not covered.  The engine keeps the total flows of the two entering "
      + "streams on every stage, an approximation of the same order.",
  },
  {
    id: "ideal-stages",
    title: "Stages assumed ideal",
    body: "N is a count of ideal equilibrium stages.  A real tray column needs an "
      + "efficiency; a packed column needs the count converted to a height through an HTU "
      + "or an {@hetp|HETP}, which depends on the packing, the flows and the system.  That "
      + "conversion is the subject of the chapter on {@transfer-unit|transfer units}.",
  },
];

/** The problems at the end of the chapter.  Optional; the ids are kept from the
 *  page's earlier form. */
export const KREMSER_QUIZ: readonly QuizQuestion[] = [
  {
    id: "ratios", steps: [3],
    q: "In which variables is the operating line of an absorber straight at any concentration, given an insoluble carrier gas and a non-volatile solvent?",
    options: [
      "Mole ratios, per mole of solute-free carrier and of solute-free solvent",
      "Mole fractions, per mole of total stream",
      "Partial pressure against molarity",
      "Mass fractions",
    ],
    correct: 0,
    feedback: "The solute-free flows cross the column unchanged, so the balance in mole "
      + "ratios is linear.  The engine writes its balances with the total entering flows "
      + "held constant, which is the dilute-solution form: its A is a ratio of total flows.",
  },
  {
    id: "absorption-factor", steps: [5],
    q: "A column operates with A = 0.6 for the solute and a solute-free solvent. Which change raises the limiting fraction absorbed, the value approached as the number of stages tends to infinity, above 0.6?",
    options: [
      "A higher solvent rate, a lower temperature or a higher pressure, any of which raises A",
      "More ideal stages at the same flows",
      "A lower solvent rate",
      "A taller packed section at the same flows",
    ],
    correct: 0,
    feedback: "With A below one the fraction absorbed tends to A as the number of stages "
      + "grows: the rich liquid approaches equilibrium with the gas feed.  Only a larger A "
      + "moves that bound, through L/V or through K.  The limit is not the recovery at a fixed number of stages: "
      + "with one ideal stage and a solute-free solvent the fraction absorbed is A/(1 + A), 0.375 at A = 0.6 and 0.412 at A = 0.7, and it exceeds 0.6 only for A > 1.5.",
  },
  {
    id: "closed-form", steps: [6],
    q: "Which condition allows the stage-to-stage calculation of an absorber to be summed into the Kremser equation?",
    options: [
      "One absorption factor on every stage: constant flows and a straight equilibrium line",
      "A solute-free solvent",
      "More than three ideal stages",
      "An absorption factor larger than one",
    ],
    correct: 0,
    feedback: "The stage-to-stage changes of composition then form a geometric series of "
      + "ratio A.  A solvent that carries solute changes the reference of the fraction "
      + "(K x_0), not the validity of the sum.",
  },
  {
    id: "temperature-rise", steps: [9, 10],
    q: "Why does an adiabatic absorber with a large heat of absorption absorb less than the Kremser equation gives at the feed temperature?",
    options: [
      "The liquid warms, K rises with temperature and A falls on the stages where the solute transfers",
      "The equation assumes more stages than the column has",
      "The equation takes the stages as non-ideal",
      "The gas flow rises along the column",
    ],
    correct: 0,
    feedback: "The equation is exact for one absorption factor; the column operates over "
      + "a range of temperatures, each with its own K.  The engine's stage-by-stage "
      + "solution carries that profile, and the difference from the equation is its effect.",
  },
];
