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
  The chapter "Ponchon-Savarit method", as DATA (a handbook chapter,
  docs/design/c535-handbook-chapter.md): the opening paragraph, nine sections,
  the limits and the problems of PonchonSavaritTool.

  It is a file of its own because the page imports the plot, and the plot
  imports plotly, which does not load in node: held here, a test can read the
  chapter and lessonTex.test.ts can parse its LaTeX.

  The enthalpies and the tie lines are the engine's
  (src/propertyOps/EnthalpyConcentration.cpp, operation enthalpyConcentration;
  ThermoPackage::H_liquid_formation and H_stream_formation;
  BubblePoint::compute); the construction on them is the page's geometry
  (gui/src/case/ponchonSavarit.ts).
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const PONCHON_OPENING = "The enthalpy-concentration diagram of a binary mixture at one pressure plots "
  + "the molar enthalpy of the saturated liquid, \\(h_L(x)\\), and of the saturated vapour, \\(h_V(y)\\), against "
  + "the mole fraction of the more volatile component; a tie line joins each liquid to the vapour in "
  + "equilibrium with it.  The Ponchon-Savarit method solves a binary distillation column on this diagram "
  + "with the material and the energy balance together.  Each section of the column has a difference "
  + "point, the net flow of enthalpy per mole of product, and the streams passing between two stages lie "
  + "on a straight line through it; for a total condenser at reflux ratio \\(R\\), "
  + "\\(\\Delta_D = h_D + (R+1)(h_{V,1} - h_D)\\) at \\(x_D\\).  Stages are stepped off by alternating tie "
  + "lines and such lines.  The McCabe-Thiele method replaces the energy balance by constant molar "
  + "overflow; the two are compared here on the same equilibrium data.  The diagram below is drawn on "
  + "curves computed by the engine for ethanol and water at 101 325 Pa.";

export const PONCHON_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Enthalpy-concentration diagram",
    body: "The abscissa is the mole fraction of the more volatile component, \\(x\\) for a liquid and "
      + "\\(y\\) for a vapour (mol/mol); the ordinate is the molar enthalpy (J/mol, drawn in kJ/mol).  The "
      + "lower curve is the {@saturation|saturated liquid}, a liquid at its {@bubble-point|bubble temperature}; the upper curve is the "
      + "saturated vapour, a vapour at its {@dew-point|dew temperature}.  A point between the curves is a two-phase "
      + "mixture, and a mixture of two streams lies on the straight line joining them, divided in the "
      + "inverse ratio of their amounts: the material and the energy balance of an adiabatic mixing are "
      + "both linear in the amounts.  Every construction of the chapter rests on this property.  The engine "
      + "computes the two curves and the {@tie-line|tie lines} (operation enthalpyConcentration, 40 intervals in "
      + "composition); the difference points and the stages are constructed on them.  The column of the "
      + "chapter has a {@total-condenser|total condenser} returning saturated liquid, a saturated-liquid feed and a partial "
      + "reboiler; the distillate composition and the reflux ratio are set by the controls, the feed and "
      + "bottoms compositions are fixed and stated under the diagram.",
    formula: String.raw`\text{saturated liquid: } h_L(x) \qquad \text{saturated vapour: } h_V(y) \qquad \text{tie line: } (x,\,h_L) \text{ to } (y,\,h_V) \text{ at one } T`,
    where: [
      { sym: "x", means: "mole fraction of the more volatile component in the saturated liquid", unit: "mol/mol" },
      { sym: "y", means: "mole fraction of the same component in the saturated vapour", unit: "mol/mol" },
      { sym: "h_L", means: "molar enthalpy of the saturated liquid", unit: "J/mol" },
      { sym: "h_V", means: "molar enthalpy of the saturated vapour", unit: "J/mol" },
      { sym: "T", means: "temperature shared by the two ends of a tie line", unit: "K" },
    ],
  },
  {
    n: 2,
    title: "Saturated-liquid and saturated-vapour enthalpy",
    body: "The engine evaluates both curves on its single enthalpy datum, the elements at 298.15 K, so "
      + "each component carries its enthalpy of formation.  The vapour enthalpy is "
      + "ThermoPackage::H_stream_formation at the saturation temperature, the pressure and a vapour "
      + "fraction of 1; with the ideal-gas vapour this case declares it is the mole-fraction sum of the "
      + "ideal-gas enthalpies.  The liquid enthalpy is ThermoPackage::H_liquid_formation: for each "
      + "component the ideal-gas enthalpy at the saturation temperature less its {@latent-heat|heat of vaporisation} at "
      + "that temperature, summed by mole fraction, plus an excess enthalpy \\(h^E\\) only where the pair "
      + "declares a calorimetric fit.  The pair of this case declares none, and the operation writes "
      + "excess_enthalpy_included 0 in its metadata: the liquid curve is ideal mixing of the pure "
      + "liquids.  The textbook diagram is built from liquid heat capacities above a reference "
      + "temperature and the heat of solution, with the pure liquids at the reference temperature as "
      + "datum.  The datum differs by a constant for each component and cancels in every construction: "
      + "each is a {@component-balance|component balance} and an energy balance written together, and a constant per "
      + "component drops out of the pair.  The heat of solution is a real difference between the two "
      + "diagrams.  The enthalpy difference "
      + "between the two ends of a tie line, \\(\\lambda\\), is the heat of vaporisation of the pure "
      + "component at either end of the diagram; in between, the two ends differ in composition as well.  "
      + "The engine reports its smallest and largest value (lambda_min, lambda_max).",
    formula: String.raw`h_L(x) = \sum_i x_i\,\bigl[h_i^{ig}(T) - \Delta h_i^{vap}(T)\bigr] + h^E \qquad h_V(y) = \sum_i y_i\,h_i^{ig}(T) \qquad \lambda = h_V(y^*) - h_L(x)`,
    where: [
      { sym: "i", means: "component index" },
      { sym: "x_i", means: "mole fraction of component i in the liquid", unit: "mol/mol" },
      { sym: "y_i", means: "mole fraction of component i in the vapour", unit: "mol/mol" },
      { sym: "h_i^{ig}", means: "ideal-gas molar enthalpy of component i on the elements datum", unit: "J/mol" },
      { sym: "\\Delta h_i^{vap}", means: "molar heat of vaporisation of pure component i at T", unit: "J/mol" },
      { sym: "h^E", means: "excess enthalpy (heat of mixing) of the liquid; zero in this case", unit: "J/mol" },
      { sym: "y^*", means: "vapour composition in equilibrium with the liquid x", unit: "mol/mol" },
      { sym: "\\lambda", means: "enthalpy difference between the two ends of a tie line", unit: "J/mol" },
    ],
  },
  {
    n: 3,
    title: "Tie lines",
<<<<<<< HEAD
    body: "A tie line joins a saturated liquid \\((x, h)\\) to the saturated vapour \\((y^*, H)\\) in "
      + "equilibrium with it; the two share one temperature.  An {@equilibrium-stage|equilibrium stage} is one tie line: the "
=======
    body: "A tie line joins a saturated liquid \\((x, h_L)\\) to the saturated vapour \\((y^*, h_V)\\) in "
      + "equilibrium with it; the two share one temperature.  An equilibrium stage is one tie line: the "
>>>>>>> worktree-agent-aabfdb9b5e1c245ce
      + "liquid and the vapour leaving it are its two ends.  The engine publishes each equilibrium as one "
      + "row carrying both ends and the temperature, so that no pairing of separate rows is required.  A row "
      + "is solved from the liquid side (role bubble: the bubble temperature of a grid composition and "
      + "its vapour, BubblePoint::compute) or from the vapour side (role dew: the liquid whose equilibrium "
      + "vapour is a grid composition, found by inverting the same bubble calculation), so every tie line "
      + "ends on the vapour curve.  A node the engine could not solve is published with a status word and "
      + "its reason; the construction breaks the curves there and interpolates nothing across it.  Between rows the "
      + "page interpolates linearly.  At an {@azeotrope|azeotrope} \\(y^* = x\\) and the tie line is vertical; the "
      + "construction of a column is confined to one side of it.",
  },
  {
    n: 4,
    title: "Difference point of the rectifying section",
    body: "An envelope is taken around the condenser and the stages above a section between stages "
      + "\\(n\\) and \\(n+1\\) of the rectifying section.  The vapour \\(V_{n+1}\\) enters it; the liquid "
      + "\\(L_n\\) and the distillate \\(D\\) leave it, and the condenser removes the heat \\(\\lvert Q_C\\rvert\\).  The "
      + "three balances state that \\(V_{n+1}\\) is the sum of \\(L_n\\) and a fictitious stream of flow "
      + "\\(D\\), composition \\(x_D\\) and molar enthalpy \\(\\Delta_D\\).  That stream is the same for "
      + "every section between stages, so the points of \\(L_n\\) and \\(V_{n+1}\\) lie on a straight "
      + "line through the fixed point \\((x_D, \\Delta_D)\\), the difference point.  It is the net flow of "
      + "enthalpy up the section per mole of distillate, and it is not the state of any physical stream.  With a total "
      + "condenser the vapour from the top stage has the distillate composition, \\(y_1 = x_D\\), and the "
      + "reflux \\(L_0 = R\\,D\\) returns at \\(h_D\\); the balance around the condenser places the point.  "
      + "With a {@partial-condenser|partial condenser} the distillate is a vapour and the reflux the liquid in equilibrium "
      + "with it, one tie line away; the point is then placed from that tie line.",
    derivation: [
      { step: "Total, component and energy balances over the envelope; the heat removed in the condenser is positive.",
        eq: String.raw`\begin{aligned}
V_{n+1} &= L_n + D\\
V_{n+1}\,y_{n+1} &= L_n\,x_n + D\,x_D\\
V_{n+1}\,h_{V,n+1} &= L_n\,h_{L,n} + D\,h_D + \lvert Q_C\rvert
\end{aligned}` },
      { step: "The enthalpy leaving with the product and in the condenser, per mole of distillate.",
        eq: String.raw`\Delta_D \equiv h_D + \frac{\lvert Q_C\rvert}{D} \qquad\Rightarrow\qquad V_{n+1}\,h_{V,n+1} = L_n\,h_{L,n} + D\,\Delta_D` },
      { step: "Balance around a total condenser: it condenses R + 1 moles of vapour per mole of distillate.",
        eq: String.raw`\lvert Q_C\rvert = (R+1)\,D\,(h_{V,1} - h_D)` },
    ],
    formula: String.raw`\Delta_D = h_D + (R+1)\,(h_{V,1} - h_D) \qquad (x_n,\,h_{L,n}),\ (y_{n+1},\,h_{V,n+1}),\ (x_D,\,\Delta_D)\ \text{collinear}`,
    where: [
      { sym: "V_{n+1}", means: "vapour rising from stage n + 1", unit: "mol/s" },
      { sym: "L_n", means: "liquid leaving stage n", unit: "mol/s" },
      { sym: "D", means: "distillate flow", unit: "mol/s" },
      { sym: "y_{n+1}", means: "composition of the vapour from stage n + 1", unit: "mol/mol" },
      { sym: "x_n", means: "composition of the liquid from stage n", unit: "mol/mol" },
      { sym: "x_D", means: "distillate composition", unit: "mol/mol" },
      { sym: "h_{V,n+1}", means: "molar enthalpy of the vapour from stage n + 1", unit: "J/mol" },
      { sym: "h_{L,n}", means: "molar enthalpy of the liquid from stage n", unit: "J/mol" },
      { sym: "h_D", means: "molar enthalpy of the distillate, saturated liquid at x_D", unit: "J/mol" },
      { sym: "\\lvert Q_C\\rvert", means: "magnitude of the condenser duty; the engine prints Q_C negative, heat removed", unit: "W" },
      { sym: "\\Delta_D", means: "enthalpy coordinate of the rectifying difference point", unit: "J/mol" },
      { sym: "R", means: "external reflux ratio, reflux returned per mole of distillate", unit: "mol/mol" },
      { sym: "h_{V,1}", means: "molar enthalpy of the vapour from the top stage, saturated vapour at x_D", unit: "J/mol" },
    ],
    note: "The construction reads h_D on the liquid curve and h_{V,1} on the vapour curve, both at x_D "
      + "(deltaD in case/ponchonSavarit.ts).",
  },
  {
    n: 5,
    title: "Difference point of the stripping section",
    body: "The same balances over an envelope around the reboiler and the stages below a section of the "
      + "stripping section give a second fixed point at \\(x_B\\): the liquid \\(L'_m\\) entering the "
      + "envelope is the sum of the vapour \\(V'_{m+1}\\) leaving it and a fictitious stream of flow "
      + "\\(B\\) and molar enthalpy \\(\\Delta_B\\), which lies below the liquid curve by the reboiler "
      + "duty per mole of bottoms.  The balances over the whole column state that the feed is the sum of "
      + "the two fictitious streams, so \\((x_D, \\Delta_D)\\), the feed point \\((z_F, h_F)\\) and "
      + "\\((x_B, \\Delta_B)\\) lie on one straight line: with the products and the reflux set, the feed "
      + "point fixes \\(\\Delta_B\\) and the reboiler duty.  The thermal condition of the feed is its "
      + "position \\(h_F\\) on the diagram; the feed of this chapter is a saturated liquid, on the liquid "
      + "curve at \\(z_F\\).",
    derivation: [
      { step: "Balances over the whole column.",
        eq: String.raw`F = D + B \qquad F\,z_F = D\,x_D + B\,x_B \qquad F\,h_F + Q_R = D\,h_D + B\,h_B + \lvert Q_C\rvert` },
      { step: "With the two difference points the energy balance has the form of the component balance.",
        eq: String.raw`F\,h_F = D\,\Delta_D + B\,\Delta_B` },
    ],
    formula: String.raw`\Delta_B \equiv h_B - \frac{Q_R}{B} \qquad \frac{D}{F} = \frac{z_F - x_B}{x_D - x_B} \qquad (x_D,\,\Delta_D),\ (z_F,\,h_F),\ (x_B,\,\Delta_B)\ \text{collinear}`,
    where: [
      { sym: "F", means: "feed flow", unit: "mol/s" },
      { sym: "B", means: "bottoms flow", unit: "mol/s" },
      { sym: "z_F", means: "feed composition", unit: "mol/mol" },
      { sym: "x_B", means: "bottoms composition", unit: "mol/mol" },
      { sym: "h_F", means: "molar enthalpy of the feed", unit: "J/mol" },
      { sym: "h_B", means: "molar enthalpy of the bottoms, saturated liquid at x_B", unit: "J/mol" },
      { sym: "Q_R", means: "heat added in the reboiler, positive: heat added", unit: "W" },
      { sym: "\\Delta_B", means: "enthalpy coordinate of the stripping difference point", unit: "J/mol" },
    ],
  },
  {
    n: 6,
    title: "Internal flows by the lever rule",
    body: "Since the three points of a section are collinear, the ratio of the liquid to the vapour "
      + "passing between two stages is a ratio of two segments of the line, measured on either axis.  In "
      + "the rectifying section the vapour is the sum of the liquid and the difference stream; in the "
      + "stripping section the liquid is the sum of the vapour and the difference stream.  The ratio is "
      + "evaluated for every pair of passing streams and is free to change from stage to stage: it "
      + "follows the shape of the two enthalpy curves.  At the top of the column the relation returns "
      + "\\(L_0/V_1 = R/(R+1)\\) identically, since \\(\\Delta_D\\) was placed from \\(R\\); below the "
      + "top stage it is a result.",
    formula: String.raw`\frac{L_n}{V_{n+1}} = \frac{x_D - y_{n+1}}{x_D - x_n} = \frac{\Delta_D - h_{V,n+1}}{\Delta_D - h_{L,n}} \qquad \frac{L'_m}{V'_{m+1}} = \frac{y_{m+1} - x_B}{x_m - x_B}`,
    where: [
      { sym: "L'_m", means: "liquid leaving stage m of the stripping section", unit: "mol/s" },
      { sym: "V'_{m+1}", means: "vapour rising from stage m + 1 of the stripping section", unit: "mol/s" },
      { sym: "y_{m+1}", means: "composition of the vapour from stage m + 1", unit: "mol/mol" },
      { sym: "x_m", means: "composition of the liquid from stage m", unit: "mol/mol" },
    ],
  },
  {
    n: 7,
    title: "Stage construction",
    body: "Stages are counted from the top.  The vapour from stage 1 is the point of the vapour curve at "
      + "\\(x_D\\).  A tie line from the vapour \\(y_n\\) gives the liquid \\(x_n\\) leaving the same "
      + "stage.  The straight line from the difference point of the section through \\((x_n, h_{L,n})\\) "
      + "meets the vapour curve at \\((y_{n+1}, h_{V,n+1})\\), the vapour from the stage below.  The two "
      + "steps alternate.  The feed stage is the first whose liquid is at or below the feed composition, "
      + "the choice that gives the fewest stages for a saturated-liquid feed; from it the lines are drawn "
      + "from \\(\\Delta_B\\).  The construction ends at the stage whose liquid reaches \\(x_B\\); that "
      + "stage is the partial reboiler.  The count is a whole number of equilibrium stages, and the last "
      + "stage in general passes the bottoms composition.  The construction is performed in "
      + "case/ponchonSavarit.ts (stepStages) on the engine's rows; it is geometry, and the engine's "
      + "column models are separate calculations.",
  },
  {
    n: 8,
    title: "Minimum reflux and total reflux",
    body: "As the reflux ratio falls, \\(\\Delta_D\\) descends towards the vapour curve and "
      + "\\(\\Delta_B\\) rises towards the liquid curve.  At the minimum reflux ratio a line from a "
      + "difference point coincides with a tie line: the passing streams are then in equilibrium, a {@composition-pinch|pinch}, "
      + "and the number of stages is unbounded.  Four regimes: below the minimum reflux the specified separation is infeasible at that reflux ratio (no column has it, and no stage count exists); at the minimum the construction pinches and the stages tend to infinity; above it the count is a whole number of stages if the construction reaches the requested bottoms; if the construction is interrupted without a conclusive diagnosis, the steps drawn are not a count and the number of stages is undetermined.  The textbook construction extends the tie line through "
      + "the feed point to \\(x_D\\) and reads \\(\\Delta_{D,min}\\) there; it is exact where that tie "
      + "line is the first to be met.  On an equilibrium curve with an inflection, as that of ethanol and "
      + "water, a tie line elsewhere in the column can be met first (a tangent pinch).  The construction "
      + "therefore extends every tie line between \\(x_B\\) and \\(x_D\\), those below the feed through "
      + "\\(\\Delta_B\\) and the overall line, and takes the highest \\(\\Delta_D\\) (minimumReflux in "
      + "case/ponchonSavarit.ts).  At total reflux the difference points are at infinity, the lines are "
      + "vertical, \\(y_{n+1} = x_n\\), and the number of stages is the minimum.",
    formula: String.raw`R_{min} = \frac{\Delta_{D,min} - h_{V,1}}{h_{V,1} - h_D}`,
    where: [
      { sym: "R_{min}", means: "minimum reflux ratio", unit: "mol/mol" },
      { sym: "\\Delta_{D,min}", means: "highest enthalpy at x_D reached by an extended tie line", unit: "J/mol" },
    ],
  },
  {
    n: 9,
    title: "Constant molar overflow",
    body: "The McCabe-Thiele method assumes that the molar flows of liquid and vapour are constant within "
      + "a section.  The operating relation between passing streams is then a straight line on the x-y "
      + "diagram, and the energy balance is left out.  On the enthalpy-concentration diagram the "
      + "assumption has a sufficient condition: two straight, parallel saturation curves.  With "
      + "\\(h_L = a + b\\,x\\) and \\(h_V = a + b\\,y + \\lambda\\), the terms in \\(a\\) and \\(b\\) of a "
      + "stage's energy balance cancel against its total and component balances, leaving "
      + "\\(\\lambda\\,V_{n+1} = \\lambda\\,V_n\\).  Where the curves of a pair depart from straight and "
      + "parallel, the flows vary within a section by the {@lever-rule|lever rule} above.  The effect on the reflux and "
      + "on the number of stages is obtained by solving both methods for the same pressure, feed, "
      + "products and reflux on the same equilibrium data, which the last example does: the Ponchon-"
      + "Savarit stages with the engine's enthalpies, the McCabe-Thiele stages with straight operating "
      + "lines on the engine's tie-line compositions (mccabeStages in case/ponchonSavarit.ts).",
    formula: String.raw`y_{n+1} = \frac{R}{R+1}\,x_n + \frac{x_D}{R+1} \qquad \frac{L_n}{V_{n+1}} = \frac{R}{R+1}\ \text{in the rectifying section}`,
    where: [
      { sym: "y_{n+1}", means: "composition of the vapour from stage n + 1", unit: "mol/mol" },
      { sym: "R", means: "external reflux ratio", unit: "mol/mol" },
      { sym: "x_n", means: "composition of the liquid from stage n", unit: "mol/mol" },
      { sym: "x_D", means: "distillate composition", unit: "mol/mol" },
      { sym: "L_n", means: "liquid leaving stage n", unit: "mol/s" },
      { sym: "V_{n+1}", means: "vapour rising from stage n + 1", unit: "mol/s" },
    ],
  },
] as const;

/** The problems at the foot of the chapter; ids as before C535. */
export const PONCHON_QUIZ: readonly QuizQuestion[] = [
  {
    id: "tie-line", steps: [3],
    q: "Which pair of points of an enthalpy-concentration diagram is an equilibrium pair?",
    options: [
      "A point of the saturated-liquid curve and the point of the vapour curve vertically above it",
      "The two ends of a tie line: the saturated liquid (x, h_L) and the saturated vapour (y, h_V) at one temperature",
      "A point of an operating line and its image on the diagonal",
      "Two points of equal enthalpy",
    ],
    correct: 1,
    feedback: "A tie line joins a saturated liquid to the vapour in equilibrium with it; the two share "
      + "one temperature and, away from an azeotrope, differ in composition.",
  },
  {
    id: "difference-point", steps: [4],
    q: "What is the difference point of the rectifying section?",
    options: [
      "The state of the distillate",
      "The state of the vapour leaving the top stage",
      "The fixed point (x_D, Delta_D), with Delta_D = h_D + |Q_C|/D, through which the line of every pair of passing streams runs",
      "The point where the feed line meets the saturated-liquid curve",
    ],
    correct: 2,
    feedback: "The material and energy balances over the top of the column make the liquid, the vapour "
      + "and one fixed point collinear at every section between stages; the point is a net flow of "
      + "enthalpy per mole of distillate and not the state of any physical stream.",
  },
  {
    id: "condenser-duty", steps: [4],
    q: "At x_D = 0.80 and R = 2 on the ethanol-water curves, h_V,1 - h_D is 41.0 kJ/mol. How much heat does a total condenser remove per mole of distillate?",
    options: [
      "41.0 kJ, the difference itself",
      "82.0 kJ, R times the difference",
      "123.1 kJ, (R + 1) times the difference",
      "150.9 kJ, the magnitude of Delta_D",
    ],
    correct: 2,
    feedback: "The vapour condensed is the reflux plus the distillate, R + 1 moles per mole of distillate, "
      + "and each mole gives up h_V,1 - h_D: 3 x 41.0 = 123.1 kJ.  Delta_D (-150.9 kJ/mol) is a coordinate "
      + "of the diagram on the elements datum.",
  },
  {
    id: "reflux-position", steps: [6, 8],
    q: "Which feature of the diagram fixes the ratio L/V between two stages of the rectifying section?",
    options: [
      "The position of the difference point: L/V = (Delta_D - h_V)/(Delta_D - h_L) on the line through it",
      "A constant carried beside the diagram",
      "The slope of the saturated-liquid curve",
      "The thermal condition of the feed alone",
    ],
    correct: 0,
    feedback: "Collinearity makes the flow ratio a ratio of segments, so the reflux is the position of "
      + "Delta_D.  At minimum reflux a line through the difference point coincides with a tie line.",
  },
  {
    id: "overflow", steps: [9],
    q: "Which result of the Ponchon-Savarit construction is fixed in advance by the McCabe-Thiele method?",
    options: [
      "The number of stages",
      "The feed composition",
      "The position of a pinch",
      "The liquid and vapour flows within a section, which the energy balance lets vary from stage to stage",
    ],
    correct: 3,
    feedback: "Constant molar overflow fixes L and V within a section; with the energy balance kept they "
      + "follow the two enthalpy curves, and they are constant where the curves are straight and parallel.",
  },
];

export const PONCHON_LIMITS: readonly LessonLimit[] = [
  {
    id: "engine-half",
    title: "Fixed feed and bottoms",
    body: "The curves and the tie lines are the engine's (operation enthalpyConcentration, case "
      + "props/scan/hxy01_ethanol_water_1atm); the difference points, the stages and the minimum reflux "
      + "are constructed geometrically on them.  The feed is a saturated liquid of fixed composition and the "
      + "bottoms composition is fixed; the distillate composition and the reflux ratio are the two "
      + "controls.  A feed of another thermal condition is a feed point off the liquid curve, at its own "
      + "enthalpy.",
  },
  {
    id: "readback-identity",
    title: "Lever rule at the top stage",
    body: "Δ_D is placed from R, so the lever rule at the top returns L/V = R/(R+1) for any h_V,1: it is "
      + "an identity.  The ratios below the top stage depend on the shape of the two curves and are "
      + "results; they are the ones tabulated.",
  },
  {
    id: "no-heat-of-mixing",
    title: "Heat of mixing",
    body: "The ethanol-water pair of the case declares no calorimetric fit, so the operation leaves the "
      + "excess enthalpy out and the liquid curve is ideal mixing of the pure liquids "
      + "(excess_enthalpy_included 0 in the operation's metadata).  A measured liquid curve departs from "
      + "it by the heat of mixing, so the enthalpy differences of Example 1 and the stage flows "
      + "are those of this model.",
  },
  {
    id: "latent-heats",
    title: "Heats of vaporisation of the pure components",
    body: "At the pure ends the gap is 41.5 kJ/mol for water (373.1 K) and "
      + "40.7 kJ/mol for ethanol (351.5 K); commonly tabulated latent heats "
      + "at the normal boiling point are about 40.7 and 38.6 kJ/mol, so the "
      + "engine's are about 2 % and 5 % higher.  The source of the difference "
      + "has not been identified; the construction uses the engine's values as "
      + "published.",
  },
  {
    id: "partial-condenser",
    title: "Condenser assumed total",
    body: "The difference point is placed for a total condenser, y₁ = x_D, with saturated liquid "
      + "reflux.  A partial condenser, whose distillate is a vapour, is one more equilibrium stage and "
      + "places the point from the tie line of that vapour.",
  },
  {
    id: "azeotrope",
    title: "Azeotrope of the pair",
    body: "The engine's curve for ethanol and water has an azeotrope, where the tie line is vertical.  "
      + "The construction is drawn for distillate compositions below it; the construction reports its position "
      + "as interpolated between the engine's rows.",
  },
  {
    id: "ideal-stages",
    title: "Stages assumed at equilibrium",
    body: "Every stage is an equilibrium stage and the column is adiabatic at one pressure.  Stage "
      + "efficiency, pressure drop and heat loss are outside the construction.",
  },
];
