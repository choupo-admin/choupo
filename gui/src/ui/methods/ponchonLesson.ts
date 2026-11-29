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
  THE PONCHON-SAVARIT LESSON, as data.

  WHY IT IS A FILE OF ITS OWN (2026-09-22).  It used to live inside
  PonchonSavaritTool.tsx, whose own header said the steps were held as data
  "because a test can then check that the argument still runs end to end".
  They could not be: reaching them from a test meant importing the page, and
  the page imports the plot, and the plot imports plotly, which does not load
  in node ("self is not defined").  So the one lesson whose equations no test
  could read was the one that claimed the shape that makes them readable.

  Every other lesson in this directory is a `*Lesson.ts` data module beside
  the `*Tool.tsx` that draws it.  This is now one too, and lessonTex.test.ts
  parses its LaTeX with the other twenty-two.
\*---------------------------------------------------------------------------*/

import type { LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export const PONCHON_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Put enthalpy on the vertical axis instead of vapour composition",
    body: "McCabe-Thiele plots y against x and writes no energy balance "
      + "(constant molar overflow replaces it, step 4).  Ponchon-Savarit adds "
      + "the energy balance, so it needs the molar enthalpy — the heat content "
      + "of one mole of a stream, measured from a fixed datum (which cancels "
      + "in every construction below, since only differences are used).\n\nIt "
      + "plots that against composition, and two curves appear: the saturated "
      + "liquid (a liquid at its bubble point, the first vapour about to form) "
      + "below, and the saturated vapour (a vapour at its dew point, the "
      + "first liquid about to form) above.  An equilibrium pair is a tie "
      + "line joining a point on one curve to a point on the other, at the "
      + "temperature they share.  Everything that follows is geometry on "
      + "that diagram, starting at the top of the column.",
    formula: String.raw`\begin{aligned}
&\text{saturated liquid:}\ h(x) \qquad \text{saturated vapour:}\ H(y)\\
&\text{one tie line: } (x, h) \,\text{---}\, (y, H) \text{ at the temperature they share}
\end{aligned}`,
    where: [
      { sym: "x", means: "mole fraction of the more volatile component in the "
        + "saturated liquid" },
      { sym: "y", means: "mole fraction of the same component in the vapour "
        + "in equilibrium with that liquid" },
      { sym: "h", means: "molar enthalpy of the saturated liquid",
        unit: "J/mol" },
      { sym: "H", means: "molar enthalpy of the saturated vapour",
        unit: "J/mol" },
    ],
  },
  {
    n: 2,
    title: "Two balances at once, and why that forces a straight line",
    body: "Take any envelope around the top of the column — the condenser, "
      + "the trays (the equilibrium stages) above the cut, and the distillate "
      + "leaving.  Write both balances over it: material, and energy.  The "
      + "condenser here is a "
      + "total one: it condenses the top "
      + "vapour entirely, so the distillate is a liquid at h_D and the "
      + "vapour leaving the top tray carries the same composition as it, "
      + "y₁ = x_D.\n\nA partial condenser is a different diagram (its "
      + "distillate is a vapour, and the reflux is the liquid in "
      + "equilibrium with it, one tie line away); confusing the two moves "
      + "the difference point.",
    derivation: [
      { step: "Total, component and energy balances over the top envelope.  "
          + "Q_C is the condenser duty, negative because heat leaves.",
        eq: String.raw`\begin{aligned}
V &= L + D\\
V y &= L x + D\, x_D\\
V H &= L h + D\, h_D - Q_C
\end{aligned}`},
      { step: "Divide the energy balance by D and group everything that "
          + "belongs to the product.  Define one quantity for it — the net "
          + "enthalpy leaving the top per mole of distillate.",
        eq: String.raw`\Delta_D \equiv h_D - \frac{Q_C}{D}`},
      { step: "The condenser duty is therefore a length on the diagram.  Cut "
          + "just below the condenser, where the vapour is y₁ = x_D with "
          + "enthalpy H₁ and the liquid returned is the reflux, L₀ = R·D "
          + "at enthalpy h_D.  The energy balance gives the duty, and the "
          + "difference point follows from it.",
        eq: String.raw`|Q_C| = (R+1)\,D\,(H_1 - h_D) \qquad\text{so}\qquad \Delta_D = h_D + (R+1)\,(H_1 - h_D)`},
      { step: "Eliminate V and L between the three balances.  What survives "
          + "is a statement that three points are collinear: the liquid "
          + "(x, h), the vapour (y, H), and a single point Δ at "
          + "(x_D, Δ_D) that does not move as you go from tray to tray.",
        eq: String.raw`(y, H),\ (x, h) \text{ and } (x_D, \Delta_D) \text{ lie on one straight line}`},
      { step: "That fixed point is the difference point.  It is not a state "
          + "of any stream — its enthalpy is a net flow divided by a flow, "
          + "and it usually sits far off the diagram.  It is the whole "
          + "construction: every operating line in the rectifying section "
          + "is a ray drawn from it.", eq: "" },
      { step: "Repeat the argument on a bottom envelope and a second "
          + "difference point appears, carrying the reboiler duty.  The feed "
          + "ties the two: Δ_D, the feed point and Δ_B are themselves "
          + "collinear, which is the overall balance drawn rather than "
          + "written.",
        eq: String.raw`\Delta_B \equiv h_B - \frac{Q_R}{B} \qquad \text{and} \qquad \Delta_D,\ (z_F, h_F),\ \Delta_B \text{ collinear}`},
    ],
    formula: String.raw`\text{rectifying ray:}\quad \Delta_D \,\text{---}\, (x_n, h_n) \,\text{---}\, (y_{n+1}, H_{n+1})`,
    where: [
      { sym: "V", means: "vapour molar flow rising past the cut",
        unit: "mol/s" },
      { sym: "L", means: "liquid molar flow falling past the cut",
        unit: "mol/s" },
      { sym: "D", means: "distillate molar flow", unit: "mol/s" },
      { sym: "R", means: "external reflux ratio: the liquid returned to the "
        + "top tray per mole of distillate, L₀/D" },
      { sym: "H_1", means: "molar enthalpy of the vapour leaving the top "
        + "tray, at composition x_D", unit: "J/mol" },
      { sym: "B", means: "bottoms molar flow", unit: "mol/s" },
      { sym: "x_D", means: "distillate composition" },
      { sym: "h_D", means: "molar enthalpy of the distillate", unit: "J/mol" },
      { sym: "h_B", means: "molar enthalpy of the bottoms", unit: "J/mol" },
      { sym: "h_F", means: "molar enthalpy of the feed, which is what makes "
        + "its thermal condition a position on this diagram rather than a "
        + "separate parameter q", unit: "J/mol" },
      { sym: "z_F", means: "feed composition" },
      { sym: "Q_C", means: "condenser duty, removed from the top (negative in "
        + "the balances above, because heat leaves)", unit: "W" },
      { sym: "Q_R", means: "reboiler duty, added at the bottom", unit: "W" },
      { sym: "\\Delta_D",
        means: "the difference point's enthalpy coordinate at the "
        + "top: net enthalpy leaving per mole of distillate.  Not a stream "
        + "enthalpy — no stream in the column has it", unit: "J/mol" },
      { sym: "\\Delta_B", means: "the same at the bottom", unit: "J/mol" },
      { sym: "x_n", means: "liquid leaving tray n" },
      { sym: "h_n", means: "its molar enthalpy", unit: "J/mol" },
      { sym: "y_{n+1}", means: "vapour rising to tray n from below" },
      { sym: "H_{n+1}", means: "its molar enthalpy", unit: "J/mol" },
    ],
  },
  {
    n: 3,
    title: "The lever rule: flows read off the diagram with a ruler",
    body: "Because the three points are collinear, the ratio of the flows is "
      + "the ratio of the segments — the ordinary lever rule of any "
      + "two-phase mixture, now doing the work a numerical balance does in "
      + "McCabe-Thiele.  Stepping off stages would be the same alternation "
      + "as McCabe's, a tie line from a liquid to its equilibrium vapour, "
      + "then a ray from the difference point to the next tray; this page "
      + "draws only the first ray.",
    derivation: [
      { step: "The internal reflux ratio at the top is a ratio of two "
          + "lengths measured on the vertical axis, between the difference "
          + "point, the vapour and the liquid.",
        eq: String.raw`\frac{L}{V} = \frac{\Delta_D - H}{\Delta_D - h}`},
      { step: "So the reflux is not a number you carry alongside the "
          + "diagram — it is the position of Δ_D.  Pull the difference "
          + "point further from the curves and the reflux rises (L/V → 1); push it "
          + "away to infinity and the rays become vertical, which is total "
          + "reflux and the minimum stage count.", eq: "" },
      { step: "And minimum reflux is where a ray coincides with a tie line "
          + "(for a well-behaved equilibrium curve, the tie line through the "
          + "feed point): the two ends of the step meet and no separation "
          + "is bought, which is the pinch.  It is a geometric coincidence "
          + "you can point at, not a root-finding problem.", eq: "" },
    ],
    formula: String.raw`\frac{L}{V} = \frac{\Delta_D - H}{\Delta_D - h}`,
    where: [],
  },
  {
    n: 4,
    title: "What Ponchon-Savarit adds, and it is the point of the whole page",
    body: "With the energy balance drawn, we can ask what McCabe-Thiele's "
      + "assumption costs.  Its operating lines are straight because of "
      + "constant molar overflow: the assumption that one mole condensing "
      + "releases exactly the heat one mole needs to vaporise, so the liquid "
      + "and vapour flows L and V never change within a section.\n\nPonchon-Savarit draws "
      + "the energy balance instead: the flows L and V may change from tray "
      + "to tray, the feed's thermal condition is a position (its enthalpy "
      + "h_F) rather than a separate number q, and both duties are lengths.",
    derivation: [
      { step: "Here nothing was assumed about the latent heats.  L and V "
          + "can vary from tray to tray, and that variation is carried by the "
          + "shape of the two enthalpy curves — which the engine computes "
          + "from the same thermophysical system the rest of the case "
          + "declares.", eq: "" },
      { step: "Constant molar overflow is exactly the case of a liquid "
          + "curve and a vapour curve that are parallel straight lines, a "
          + "constant gap apart (the short proof is in the limits below).\n\n"
          + "That is a sufficient condition, not a measure of error: where "
          + "h(x) and H(y) depart from parallel and straight, the internal "
          + "flows can vary within a section.  How much that changes the "
          + "reflux or the stage count is a different number, which this "
          + "page does not compute (the limits say what it would take).",
        eq: "" },
      { step: "Read it on the witness.  For ethanol/water at 1 atm the gap "
          + "between the vapour curve (at y = x) and the liquid curve runs "
          + "from 40.7 to 42.3 kJ/mol over the whole composition range, "
          + "about 4 %, and each curve stays within 1 kJ/mol of a straight "
          + "chord (the liquid within 0.9, the vapour within 0.2, over a "
          + "rise of about 8).\n\nSo the curves are nearly parallel and "
          + "nearly straight here, and this pair is close to constant molar "
          + "overflow: the diagram is how you see that, rather than a place "
          + "where the assumption fails.  The liquid curve also carries no "
          + "heat of mixing (see the limits below).", eq: "" },
      { step: "That answers the page's question: with the energy balance "
          + "drawn, constant molar overflow can be looked at instead of "
          + "assumed, and for ethanol/water it holds closely.  The two "
          + "constructions are not rivals: one is the other with an "
          + "assumption spent, and here the assumption becomes visible.", eq: "" },
    ],
  },
] as const;

/** Questions that close the lesson (DEV.md 4c C158). */
export const PONCHON_QUIZ: readonly QuizQuestion[] = [
  {
    id: "tie-line", steps: [1],
    q: "On a Ponchon-Savarit diagram, what is an equilibrium pair?",
    options: [
      "A point on the saturated liquid curve and the point directly above it on the vapour curve",
      "A tie line joining the saturated liquid (x, h) to the saturated vapour (y, H) at the temperature they share",
      "A point on the operating line and its image on the diagonal",
      "Two points with the same enthalpy",
    ],
    correct: 1,
    feedback: "The diagram plots enthalpy against composition, with two curves, and an equilibrium pair is a tie line between them.  Everything that follows is geometry on that diagram (step 1).",
  },
  {
    id: "difference-point", steps: [2],
    q: "What is the difference point Delta_D at the top of the column?",
    options: [
      "The enthalpy of the distillate stream",
      "The enthalpy of the vapour leaving the top tray",
      "A fixed point (x_D, Delta_D), with Delta_D = h_D - Q_C/D, that is not the state of any stream and through which every rectifying ray passes",
      "The point where the feed line meets the saturated liquid curve",
    ],
    correct: 2,
    feedback: "Combining the material and energy balances over the top envelope gives three collinear points: the liquid, the vapour and a single fixed point that does not move from tray to tray.  It often lies far off the diagram (step 2).",
  },
  {
    id: "condenser-duty", steps: [2],
    q: "At x_D = 0.80 and R = 2 on the witness the vapour-to-liquid gap H_1 - h_D is 41.0 kJ/mol.  What does a total condenser remove per mole of distillate?",
    options: [
      "41.0 kJ, the gap itself",
      "82.0 kJ, R times the gap",
      "123.1 kJ, (R + 1) times the gap",
      "150.9 kJ, the value of Delta_D",
    ],
    correct: 2,
    feedback: "The vapour condensed is the reflux plus the distillate, R + 1 moles per mole of distillate, and each mole gives up H_1 - h_D: 3 x 41.0 = 123.1 kJ.  Delta_D (-150.9 kJ/mol) is a coordinate on the diagram, not a duty (step 2).",
  },
  {
    id: "reflux-position", steps: [3],
    q: "What sets the internal reflux ratio L/V on the diagram?",
    options: [
      "The position of the difference point: L/V = (Delta_D - H)/(Delta_D - h), read with a ruler",
      "A number carried beside the diagram",
      "The slope of the equilibrium curve",
      "The feed's thermal condition alone",
    ],
    correct: 0,
    feedback: "Collinearity makes the flow ratio a ratio of segment lengths, so the reflux is the position of Delta_D.  Minimum reflux is where a ray coincides with a tie line, a geometric coincidence you can point at (step 3).",
  },
  {
    id: "overflow", steps: [4],
    q: "What can this diagram show that McCabe-Thiele's straight operating lines cannot?",
    options: [
      "The number of trays, which McCabe-Thiele does not give",
      "The effect of the feed's composition",
      "The pinch, which the other method hides",
      "The internal flows varying from tray to tray, because no constant molar overflow is assumed",
    ],
    correct: 3,
    feedback: "No assumption is made about latent heats: L and V vary with the shape of the two enthalpy curves, which the engine computes.  Constant molar overflow is the assumption that is spent here (step 4).",
  },
];

/** The ten-minute lead: the question, the one idea, one worked number the page
 *  already prints (witness hxy01, x_D = 0.80, R = 2, the page's own linear
 *  readings of the engine's rows). */
export const PONCHON_LEAD: string =
  "The question: McCabe-Thiele leaves the energy balance out and assumes instead that "
  + "the liquid and vapour flows stay constant in a section; what changes "
  + "if you keep the energy balance?\n\nThe one idea: put the "
  + "molar enthalpy (the heat content of one mole of a stream) on the "
  + "vertical axis, and the energy balance of the top of the column becomes "
  + "one fixed point on the diagram, the difference point, from which the "
  + "reflux ratio R (liquid returned per mole of distillate) and the "
  + "condenser duty are read as lengths.\n\nThe first number: ethanol/water at "
  + "1 atm, distillate 80 mol % ethanol (x_D = 0.80), R = 2.\n\nThe vapour "
  + "leaving the top tray has an enthalpy 41.0 kJ/mol above the "
  + "distillate's, so the condenser, which turns R + 1 = 3 moles of vapour "
  + "into liquid per mole of distillate, removes 3 x 41.0 = 123.1 kJ per "
  + "mole of distillate (from the unrounded gap, 41.02).  The difference "
  + "point sits that far above the distillate's own enthalpy, "
  + "-274.0 kJ/mol: -274.0 + 123.1 = -150.9 kJ/mol.  The page draws one ray, "
  + "not a staircase, so it does not count stages.";

export const PONCHON_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "engine-half",
    title: "The engine half exists; the drawing is one ray.",
    body: "The enthalpyConcentration op publishes both saturation curves and "
      + "the equilibrium ties, one row per equilibrium, carrying both ends "
      + "and the temperature they share, so nothing downstream pairs rows by "
      + "index or interpolates one end of a tie.  Run it: runCase "
      + "tutorials/props/scan/hxy01_ethanol_water_1atm.  The diagram draws the "
      + "curves, the ties, the difference point and the top tray's ray.\n\nIt "
      + "draws only the first ray: the staircase down the column and a second "
      + "difference point for the stripping section are left out, so it shows where Δ_D "
      + "goes as the reflux moves and cannot count stages, nor measure what "
      + "constant molar overflow costs in reflux or stages (that needs both "
      + "models solved for the same specifications).",
  },
  {
    id: "overflow-cost",
    title: "Constant molar overflow, proved, and what its cost would take.",
    body: "Write the liquid line as h = a + b·x and the vapour line as "
      + "H = a + b·y + λ: the same slope and a constant gap λ.  Put both "
      + "into a tray's energy balance: the a and b terms cancel against the "
      + "tray's total and component balances, and what is left is λ times "
      + "the vapour leaving equal to λ times the vapour entering, so V, and "
      + "with it L, does not change from tray to tray.\n\nWhat the departure "
      + "costs in reflux or stages is obtained only by solving both models "
      + "for the same specifications (same thermodynamics, pressure, feed, "
      + "products and condenser and reboiler convention), where a departure "
      + "that is small far from a pinch can matter a great deal near one.  "
      + "This page does not make that comparison.",
  },
  {
    id: "readback-identity",
    title: "The lever readback is an identity, not a check.",
    body: "Δ_D is placed from R, so L/V = R/(R+1) comes out whatever H_1 "
      + "is.  The check that would bite is the next tray's lever, L_1/V_2, "
      + "compared with V_2 = L_1 + D; it needs the staircase.",
  },
  {
    id: "no-heat-of-mixing",
    title: "The liquid curve carries no heat of mixing.",
    body: "No ethanol/water pair of the case declares a calorimetric fit, so "
      + "the op leaves the excess enthalpy out and the liquid line is ideal "
      + "mixing of the pure liquids (excess_enthalpy_included 0 in the op's "
      + "meta).  A real liquid curve would depart from it by the heat of "
      + "mixing, so the 0.9 kJ/mol departure from a chord quoted in step 4 "
      + "is for this model, not a measurement.",
  },
  {
    id: "latent-heats",
    title: "The gaps are the engine's, and are not anchored to a measurement.",
    body: "At the pure ends the gap is 41.5 kJ/mol for water (373.1 K) and "
      + "40.7 kJ/mol for ethanol (351.5 K); commonly tabulated latent heats "
      + "at the normal boiling point are about 40.7 and 38.6 kJ/mol, so the "
      + "engine's are about 2 % and 5 % higher.  The cause has not been "
      + "traced; the construction is geometry on whatever the engine "
      + "publishes.",
  },
  {
    id: "partial-condenser",
    title: "Total condenser only.",
    body: "The difference point is placed for a total condenser, y₁ = x_D.  A "
      + "partial condenser, whose distillate is a vapour, is a different "
      + "diagram.",
  },
];
