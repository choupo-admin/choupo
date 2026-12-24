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
  isopiesticLesson -- the text of the chapter `isopiestic-method` (BACKLOG
  C1046): where a measured activity coefficient of a salt comes from.  The text
  quotes no number of a run: the examples take theirs from isopiesticFacts.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";

/** The engine lines this chapter speaks about; tests/isopiesticMethod.test.ts reads each one back. */
export const ISOP_ENGINE_SOURCES = [
  { file: "src/propertyOps/AqueousIonActivity.cpp", line: 103, contains: "p.aw  = std::exp(-18.015e-3 * p.phi * nu * m);",
    claim: "the water activity of one salt follows from its osmotic coefficient, the number of ions and the molality" },
] as const;

export const ISOP_TITLE = "The isopiestic method: where the activity data of electrolytes come from";

export const ISOP_OPENING = "Every model of a salt solution is fitted to measured activity coefficients.  Who measured them, and how?  The salt itself gives little help: "
  + "it stays in the water, and its ions always come in pairs.  The answer is to leave the salt alone and to ask the water.  Several salt solutions are "
  + "closed in one vessel at one temperature.  Water moves through the vapor from dish to dish until all the solutions hold it equally firmly.  Then the dishes are weighed.  Those "
  + "weighings, one trusted reference salt and one thermodynamic relation give the osmotic coefficient, the activity coefficient and, in the end, the parameters of the models.";

export const ISOP_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What can be measured: the activity of the water",
    body: "A solution always holds positive and negative ions together, so no experiment sees the activity of one kind of ion alone.  Even the pair is hard to reach.  A salt such as sodium chloride stays in the liquid and "
      + "leaves nothing in the vapor to be measured.\n\nThe water does pass to the vapor.  Dissolved ions hold it back, and its {@vapour-pressure|vapor pressure} falls.  The water activity is the ratio of the vapor pressure over the solution to the "
      + "vapor pressure of pure water at the same temperature.  It is one for pure water and falls as salt is added.\n\nThe water and the salt share one solution, and the {@gibbs-duhem|Gibbs-Duhem relation} ties them together: when the "
      + "activity of the water changes by a known amount, that of the salt changes by an amount that can be calculated.  So the water can speak for the salt, provided that it is measured very well.  "
      + "Example 1 shows why this is difficult.  In a dilute solution the vapor pressure falls by a few pascal in some three thousand, and a hundredth of a degree does as much.",
    formula: String.raw`a_\mathrm{w} = \frac{P}{P^{\mathrm{sat}}}`,
    where: [
      { sym: "a_\\mathrm{w}", means: "Activity of the water in the solution." },
      { sym: "P", means: "Pressure of the water vapor in equilibrium with the solution.", unit: "Pa" },
      { sym: "P^{\\mathrm{sat}}", means: "Vapor pressure of pure water at the same temperature.", unit: "Pa" },
    ],
  },
  {
    n: 2,
    title: "The isopiestic chamber",
    defines: [{ id: "isopiestic-equilibrium", name: "Isopiestic equilibrium", terms: ["isopiestic equilibrium"] }],
    body: "Small open dishes stand on a thick block of metal inside a closed vessel.  Each holds a known mass of dry salt and some water.  One of the salts is the reference.  The air is pumped out, so that water vapor moves freely, and the "
      + "vessel is kept at constant temperature and gently rocked.\n\nWater leaves the solutions that hold it loosely and condenses into those that hold it firmly.  The first become more concentrated, the second more dilute, and the "
      + "difference that drives the transfer dies out.  Isopiestic equilibrium is the state in which all the dishes have the same vapor pressure; the word means equal pressure.  The vessel is opened and each dish is weighed.  The mass of dry salt is known, so the weight gives the "
      + "water, and the two give the {@molality|molality}.\n\nThe strength of the method is that no pressure is read.  Two solutions are compared until their difference is zero, and what remains is weighing, which is one of the most accurate operations of a "
      + "laboratory.  The metal block matters for the same reason: it keeps the dishes at one temperature, because a warmer dish would lose water to a cooler one whatever the salts are.\n\nThe price is time.  Near the end the driving difference is tiny.  At 100 °C one laboratory waited "
      + "about two days for concentrated solutions and more than ten for dilute ones.",
  },
  {
    n: 3,
    title: "From two molalities to an osmotic coefficient",
    body: "The water activity is close to one, and its small departure is awkward to compare.  The {@osmotic-coefficient|osmotic coefficient} removes the trivial part.  In an ideal dilute solution the logarithm of the water activity is proportional to the number of dissolved ions, "
      + "and the osmotic coefficient is the factor that corrects this law.  It is one at infinite dilution.  Below one, the ions lower the vapor pressure less than their number suggests; above one, more.\n\nTwo dishes in isopiestic equilibrium have the same water activity.  "
      + "The products ν m φ of the two solutions are then equal, and the molar mass of water cancels.  If the osmotic coefficient of the reference is known at its molality, the ratio of the two molalities gives that of the other salt.  "
      + "The water activity itself is known as well, from the reference.\n\nExample 3 follows one level of water activity across three salts.  Example 4 uses real weighings.",
    formula: String.raw`\ln a_\mathrm{w} = -\nu\, m\, M_\mathrm{w}\, \phi \qquad \phi = \frac{\nu_\mathrm{r}\, m_\mathrm{r}}{\nu\, m}\, \phi_\mathrm{r}`,
    where: [
      { sym: "a_\\mathrm{w}", means: "Activity of the water, the same in both dishes." },
      { sym: "\\nu", means: "Number of ions that one formula of the salt gives: 2 for NaCl, 3 for CaCl₂." },
      { sym: "m", means: "Molality of the salt under study at equilibrium.", unit: "mol/kg" },
      { sym: "M_\\mathrm{w}", means: "Molar mass of water.", unit: "kg/mol" },
      { sym: "\\phi", means: "Osmotic coefficient of the salt under study." },
      { sym: "\\nu_\\mathrm{r}", means: "Number of ions of the reference salt." },
      { sym: "m_\\mathrm{r}", means: "Molality of the reference salt at equilibrium.", unit: "mol/kg" },
      { sym: "\\phi_\\mathrm{r}", means: "Osmotic coefficient of the reference salt at that molality." },
    ],
  },
  {
    n: 4,
    title: "From the water to the salt",
    body: "Now the salt.  Written with the osmotic coefficient, the Gibbs-Duhem relation becomes an integral over the molality, from pure water up to the solution of interest.  The result is the {@mean-ionic-activity-coefficient|mean ionic activity coefficient}.  "
      + "One point is not enough: the osmotic coefficient must be known at every molality below.\n\nThe lower end is the delicate part.  Near zero the osmotic coefficient leaves one along the square root of the molality, as the {@debye-huckel-limiting-law|Debye-Hückel limiting law} demands, "
      + "and (φ − 1)/m grows without limit.  With the square root of the molality as the variable the same area is drawn under a curve that starts at a finite value, fixed by the limiting law, and can be read without trouble.\n\nThis start matters.  In Example 5 "
      + "about half of the integral at 1 mol/kg is gathered below 0.1 mol/kg, where isopiestic data end.  Theory, or another experiment, must supply that part.",
    formula: String.raw`\begin{aligned} \ln \gamma_\pm &= \phi - 1 + \int_0^{m} \frac{\phi - 1}{m'}\,\mathrm{d}m' \\ &= \phi - 1 + \int_0^{\sqrt{m}} \frac{2(\phi - 1)}{x}\,\mathrm{d}x \end{aligned}`,
    where: [
      { sym: "\\gamma_\\pm", means: "Mean ionic activity coefficient of the salt at the molality m." },
      { sym: "\\phi", means: "Osmotic coefficient, at m outside the integral and at the running molality inside it." },
      { sym: "m", means: "Molality of the solution.", unit: "mol/kg" },
      { sym: "m'", means: "Running molality, the variable of the integral.", unit: "mol/kg" },
      { sym: "x", means: "Square root of the running molality.", unit: "mol0.5/kg0.5" },
    ],
    leadsTo: { tool: "ionic-solutions", toolLabel: "Ionic solutions", stepTitle: "Ionic strength and the mean activity coefficient",
      body: "That section defines the mean coefficient that this integral delivers, and forms it from the coefficients of the two ions." },
  },
  {
    n: 5,
    title: "The reference salts and what they rest on",
    body: "The method compares.  An error of one percent in the osmotic coefficient of the reference passes whole to every salt measured against it.  The reference must therefore be measured in some absolute way, with water alone as the standard.\n\nFour salts and acids "
      + "carry most of the work at 25 °C: sodium chloride, potassium chloride, calcium chloride and sulfuric acid.  Sodium chloride serves up to its saturation.  Calcium chloride and sulfuric acid hold water more firmly and serve at lower water activities.  "
      + "Sodium chloride is the best known.  Its water activity rests on direct vapor pressures and on freezing points, and its activity coefficient on the voltages of cells, so that its coefficients can be fixed without any isopiestic comparison.\n\n"
      + "The links are also tested against each other.  Below 0.1 mol/kg cells give the activity coefficients of sodium chloride and of potassium chloride separately.  Above it the isopiestic ratio connects the two salts.  The two "
      + "kinds of measurement must meet, and the tables of Hamer and Wu were adjusted until they did.",
  },
  {
    n: 6,
    title: "Other routes and the range of each",
    body: "Three other experiments stand beside this one.\n\nVapor pressure can be read directly, against pure water.  The result is absolute.  In dilute solutions the lowering is too small to be read precisely.\n\n"
      + "The freezing point of the solution can be read.  Ice forms where its vapor pressure equals that of the solution, so the depression is again a measure of the water activity.  A thermometer reads small depressions well, which "
      + "suits dilute solutions.  The value belongs to the freezing temperature, and heats of dilution are needed to carry it to 25 °C.\n\nA galvanic cell asks the salt instead of the water.  One electrode exchanges the cation and the other the anion, and the voltage gives the product m γ± "
      + "directly, with no integral.  The voltage changes with the logarithm of the molality, so its signal stays large in the most dilute solutions.  It "
      + "needs a pair of electrodes that respond to the two ions, which exist for some salts only.\n\nThe methods complete each other: cells, and freezing points with them, in dilute solutions; isopiestic comparison from about 0.1 mol/kg upward.",
    formula: String.raw`E = E^\circ - \frac{2\,R\,T}{F}\,\ln\!\left(m\,\gamma_\pm\right)`,
    where: [
      { sym: "E", means: "Voltage of a cell whose electrodes respond to the cation and to the anion of a salt with ions of charge one.", unit: "V" },
      { sym: "E^\\circ", means: "Standard voltage of the cell, found by extrapolation to zero molality.", unit: "V" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "F", means: "Faraday constant, the charge of one mole of electrons.", unit: "C/mol" },
      { sym: "m", means: "Molality of the salt, divided by 1 mol/kg.", unit: "mol/kg" },
      { sym: "\\gamma_\\pm", means: "Mean ionic activity coefficient of the salt." },
    ],
  },
  {
    n: 7,
    title: "From the tables to the parameters of a model",
    body: "A table of osmotic and activity coefficients covers one salt at one temperature.  A process needs values between the rows and in mixtures, and a model supplies them.  Its parameters are chosen so that the calculated coefficients pass as close as possible to the measured ones.  "
      + "In the {@pitzer-equations|Pitzer equations} two or three numbers per salt hold the whole table.  The same tables fit the two interaction parameters of eNRTL, so either model starts from these weighings.\n\nA parameter therefore inherits the history of its data: the reference salt, the range of molality, the temperature.  Several pair records of the engine state it.  Those of the borates "
      + "with sodium and potassium, for example, were fitted by their authors to isopiestic measurements, cell voltages and solubilities at 25 °C.  Beyond the last measured molality the equation still returns a number, and nothing measured stands behind it.",
    leadsTo: { tool: "electrolyte-parameter-sets", toolLabel: "Parameter sets and solubility", stepTitle: "What a record declares",
      body: "That section shows why parameters fitted together must be used together." },
  },
];

export const ISOP_LIMITS: readonly LessonLimit[] = [
  { id: "vapor", title: "Vapor as an ideal gas",
    body: "The water activity is a ratio of {@fugacity|fugacities}.  At 3 kPa water vapor is nearly ideal, and the ratio of pressures is used in its place.  In the review of calcium chloride by Staples and Nuttall the correction is about 0.1 % of the osmotic coefficient." },
  { id: "identity", title: "Isopiestic line of the model",
    body: "In Example 3 both the molalities and the osmotic coefficients come from the engine.  The osmotic coefficient obtained from the ratio must then equal the engine's own: it is an identity, and it checks the search for equal water activity.  Example 4 is the comparison with a measurement." },
  { id: "independent", title: "Measured and calculated calcium chloride",
    body: "The parameters of calcium chloride on the engine's record come from a later fit to published data.  The record leaves open whether the weighings of Example 4 were among them, so the agreement shown is no blind test." },
  { id: "evaluated", title: "Evaluated tables",
    body: "The rows of Hamer and Wu are evaluated values: smooth curves drawn through many series obtained by several methods.  They carry fewer digits than the integral of Example 5, and the comparison is as fine as their last digit." },
  { id: "dishes", title: "Water in the vapor space",
    body: "The dishes of Example 2 share the water they had at the start.  The small mass of vapor that fills the vessel is left out." },
];
