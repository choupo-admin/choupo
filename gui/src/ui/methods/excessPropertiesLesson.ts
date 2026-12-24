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
  excessPropertiesLesson -- the text of the chapter `excess-properties`
  (BACKLOG C1050, part 1).  One Gibbs function, one state, one slope per
  section, one row of the ledger per slope.  The text quotes no number of a
  run: the examples take theirs from excessPropertiesFacts.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";

/** The engine lines this chapter speaks about; tests/excessProperties.test.ts reads each one back. */
export const EXC_ENGINE_SOURCES = [
  { file: "src/thermo/activityCoefficient/NRTL.cpp", line: 172, contains: 'if (p->lookupWordOrDefault("calorimetricFit", "false") != "true")',
    claim: "one pair without the flag turns the heat of mixing of the whole model off" },
  { file: "src/thermo/ThermoPackage.cpp", line: 2526, contains: "if (!hasElectrolyte() && activity_ && activity_->calorimetricFit())",
    claim: "the liquid enthalpy of a flowsheet receives the excess enthalpy only when every pair carries the flag" },
  { file: "src/thermo/ThermoPackage.cpp", line: 3208, contains: "s += hE / T - constant::R * gE_RT;",
    claim: "the liquid entropy keeps the excess Gibbs energy, with a zero in place of a heat that was left out" },
  { file: "src/thermo/ResolvedView.cpp", line: 690, contains: "H^E: omitted, 0 -- not every pair of the activity model carries",
    claim: "the run prints the omission" },
  { file: "src/thermo/ResolvedView.cpp", line: 591, contains: "otherwise ideal mixing of molar volumes",
    claim: "the volume of a liquid mixture is the sum of the volumes of its components" },
] as const;

export const EXC_TITLE = "Excess properties: what one Gibbs function gives an energy balance";

export const EXC_OPENING = "Pour ethanol into water at 25 °C and the tank warms, as if the two kinds of molecules attracted each other.  Heat the same liquid and it "
  + "boils at a lower temperature than an ideal solution would, as if they pushed each other out.  Both observations are right.  A mixer needs the number behind the first and a column the number behind the second, and both numbers "
  + "come from one function: the excess Gibbs energy, which an activity model such as {@nrtl|NRTL} provides.  This chapter follows one liquid, equal moles of ethanol and water at 25 °C and 1 atm, and takes the slopes of that "
  + "function one at a time.  Each section finds one number and writes it as a new row of the same ledger.  At the end the ledger is full, and beside each row stands the equipment that reads it.";

export const EXC_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What the word excess means",
    defines: [{ id: "excess-property", name: "Excess property", terms: ["excess property", "excess properties"] }],
    body: "Make one mole of mixture from two liquids, at constant temperature and pressure.  Its {@gibbs-energy|Gibbs energy} has three parts.\n\n"
      + "The first is the Gibbs energy that the two liquids had before they met.  The second is what any two liquids gain when their molecules mingle at random.  It is always negative, which is why "
      + "liquids tend to mix, and at a given temperature it depends on the composition alone.  The third part is all the rest, and it is the only one that knows these are ethanol and water.\n\n"
      + "An excess property is a property of the mixture less the value it would have if the same liquids formed an ideal solution at the same temperature, pressure and composition.  "
      + "The third part is therefore the excess Gibbs energy, gᴱ.  An activity model is one formula for gᴱ, written in temperature and composition.\n\n"
      + "The sign has a meaning.  With gᴱ above zero the molecules escape to the vapor more easily than from an ideal solution, and with gᴱ below zero less easily.  Why they do so, the value of gᴱ alone cannot say: its change with temperature, found below, gives the reasons.",
    formula: String.raw`\begin{aligned} g = {} & \underbrace{\textstyle\sum_i x_i\,g_i}_{\text{two liquids apart}} \\ & + \underbrace{\textstyle RT \sum_i x_i \ln x_i}_{\text{ideal mixing}} + \underbrace{g^\mathrm{E}}_{\text{the rest}} \end{aligned}`,
    where: [
      { sym: "g", means: "Molar Gibbs energy of the mixture.", unit: "J/mol" },
      { sym: "x_i", means: "Mole fraction of the component i in the liquid." },
      { sym: "g_i", means: "Molar Gibbs energy of the pure liquid i at the same temperature and pressure.", unit: "J/mol" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "g^\\mathrm{E}", means: "Excess Gibbs energy of one mole of mixture.", unit: "J/mol" },
      { sym: "i", means: "Index over the components, here ethanol and water." },
    ],
  },
  {
    n: 2,
    title: "The slope with composition gives the activity coefficients",
    body: "Take a large tank of the mixture and add a little ethanol.  The excess Gibbs energy of the tank changes.  The change per mole added, in units of RT, is the logarithm of the {@activity-coefficient|activity coefficient} of "
      + "ethanol.  In the language of mixtures ln γ is the {@partial-molar-property|partial molar property} of gᴱ/RT.\n\n"
      + "A drawing gives the same number.  Plot gᴱ/RT against the mole fraction of ethanol and draw the tangent at the composition of the tank.  Follow the tangent to the side of pure ethanol: its height there is ln γ of ethanol.  "
      + "Follow it to the side of pure water: its height there is ln γ of water.  The reason is simple.  A small addition of ethanol moves the liquid along the curve toward pure ethanol, and close to the "
      + "state the curve is its tangent.  The tangent followed to the end is a whole mole added at the rate that holds at the state.\n\n"
      + "A coefficient above one means that the component escapes more easily than from an ideal solution: its {@partial-pressure|partial pressure} is γ times the ideal one.  This is the number that a flash and a column read.",
    formula: String.raw`\begin{aligned} \ln\gamma_1 &= \frac{g^\mathrm{E}}{RT} + (1-x_1)\,\frac{\partial (g^\mathrm{E}/RT)}{\partial x_1} \\[6pt] \ln\gamma_2 &= \frac{g^\mathrm{E}}{RT} - x_1\,\frac{\partial (g^\mathrm{E}/RT)}{\partial x_1} \end{aligned}`,
    where: [
      { sym: "\\gamma_1", means: "Activity coefficient of component 1, ethanol." },
      { sym: "\\gamma_2", means: "Activity coefficient of component 2, water." },
      { sym: "g^\\mathrm{E}", means: "Excess Gibbs energy of one mole of mixture.", unit: "J/mol" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature, held constant.", unit: "K" },
      { sym: "x_1", means: "Mole fraction of ethanol in the liquid." },
      { sym: "n", means: "Amount of liquid in the tank, in the derivation.", unit: "mol" },
      { sym: "n_1", means: "Amount of ethanol in it.", unit: "mol" },
      { sym: "n_2", means: "Amount of water in it.", unit: "mol" },
    ],
    derivation: [
      { step: "A tank with \\(n_1\\) moles of ethanol and \\(n_2\\) of water, \\(n\\) in all, has the excess Gibbs energy \\(n g^\\mathrm{E}\\).  The coefficient is its change per mole of ethanol added.",
        eq: String.raw`\ln\gamma_1 = \left[\frac{\partial\,(n\,g^\mathrm{E}/RT)}{\partial n_1}\right]_{T,P,n_2}` },
      { step: "The addition changes the amount and the composition.",
        eq: String.raw`\ln\gamma_1 = \frac{g^\mathrm{E}}{RT} + n\,\frac{\partial (g^\mathrm{E}/RT)}{\partial x_1}\,\frac{\partial x_1}{\partial n_1}` },
      { step: "Since \\(x_1 = n_1/n\\), one mole added to \\(n\\) moves the mole fraction by \\((1-x_1)/n\\), and the first equation follows.  Water moves it the other way, by \\(-x_1/n\\).",
        eq: String.raw`\frac{\partial x_1}{\partial n_1} = \frac{1-x_1}{n}` },
    ],
    leadsTo: { tool: "local-composition", toolLabel: "Local composition", stepTitle: "NRTL equation",
      body: "That section gives the formula of gᴱ used here and the coefficients that follow from it by the same derivative, done with algebra." },
  },
  {
    n: 3,
    title: "The slope with temperature gives the heat of mixing",
    defines: [{ id: "excess-enthalpy", name: "Excess enthalpy", terms: ["excess enthalpy", "excess enthalpies"] }],
    body: "The excess enthalpy, hᴱ, is the heat that must enter when one mole of mixture is made from its liquids at constant temperature and pressure.  A negative value means that heat leaves.  An insulated tank then warms, and a tank held at 25 °C needs "
      + "cooling.  A positive value means that heat is taken in, and the insulated tank cools.\n\n"
      + "The heat is already inside gᴱ.  Every Gibbs energy is an enthalpy less T times an {@entropy|entropy}, so gᴱ = hᴱ − T sᴱ.  Divide by T:\n\n"
      + "gᴱ/T = hᴱ × (1/T) − sᴱ.\n\n"
      + "Plot gᴱ/T against 1/T and this is the equation of a line.  Its slope is hᴱ.  In truth hᴱ and sᴱ change a little with temperature and the line bends, yet the slope at each point is still exactly the heat at that temperature: the two small changes cancel.  "
      + "This result is the Gibbs-Helmholtz equation.\n\n"
      + "The common mistake is to take the slope of gᴱ itself against T and to call it the heat.  That slope is −sᴱ, the subject of the next section.  The division by T is what brings the heat out.",
    formula: String.raw`\begin{aligned} \left[\frac{\partial\,(g^\mathrm{E}/T)}{\partial\,(1/T)}\right]_{P,x} &= h^\mathrm{E} \\[6pt] \text{while}\quad \left(\frac{\partial g^\mathrm{E}}{\partial T}\right)_{P,x} &= -s^\mathrm{E} \end{aligned}`,
    where: [
      { sym: "g^\\mathrm{E}", means: "Excess Gibbs energy.", unit: "J/mol" },
      { sym: "h^\\mathrm{E}", means: "Excess enthalpy, the heat taken in on mixing.", unit: "J/mol" },
      { sym: "s^\\mathrm{E}", means: "Excess entropy.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "P", means: "Pressure, held constant.", unit: "Pa" },
      { sym: "x", means: "Composition, held constant." },
    ],
    derivation: [
      { step: "Differentiate \\(g^\\mathrm{E}/T = h^\\mathrm{E}\\,(1/T) - s^\\mathrm{E}\\) with respect to \\(1/T\\).",
        eq: String.raw`\begin{aligned} \frac{\partial (g^\mathrm{E}/T)}{\partial (1/T)} = h^\mathrm{E} &+ \frac{1}{T}\,\frac{\partial h^\mathrm{E}}{\partial (1/T)} \\[4pt] &- \frac{\partial s^\mathrm{E}}{\partial (1/T)} \end{aligned}` },
      { step: "At constant pressure and composition a small change of enthalpy is \\(T\\) times the change of entropy, so the last two terms cancel.",
        eq: String.raw`\mathrm{d}h^\mathrm{E} = T\,\mathrm{d}s^\mathrm{E}` },
    ],
    leadsTo: { tool: "calorimetry", toolLabel: "Calorimetry", stepTitle: "Heat of mixing and the activity coefficients",
      body: "That section reads the sign of the same heat in terms of the molecules: water orders itself around ethanol, and the order falls apart on heating." },
  },
  {
    n: 4,
    title: "What is left is the entropy",
    defines: [{ id: "excess-entropy", name: "Excess entropy", terms: ["excess entropy"] }],
    body: "Two of the three terms of gᴱ = hᴱ − T sᴱ are now known, and the third follows by subtraction.  The excess entropy, sᴱ, is the disorder of the mixture less that of a random mixture of the same composition.  A negative value means that the molecules are arranged with more order than "
      + "chance would give.  The same number is a slope: gᴱ itself, drawn against T, climbs at the rate −sᴱ.\n\n"
      + "The question of the opening can now be answered.  Write gᴱ as two contributions, the heat hᴱ and the entropy term −T sᴱ.  At 25 °C the heat is negative: the new contacts hold more firmly than the old ones, and the tank warms.  The entropy term is positive and larger: the attraction is "
      + "paid for with order.  The sum is positive, and what escapes to the vapor follows the sum.  So the molecules attract each other, and still they leave the liquid more easily than from an ideal solution.\n\n"
      + "Heating changes the shares.  The order falls apart, the entropy term shrinks, and the heat rises through zero to positive values.  To say that ethanol and water are non-ideal because of entropy is right at 25 °C.  At 110 °C the heat has the larger part.  The sentence needs its temperature.",
    formula: String.raw`\begin{aligned} T s^\mathrm{E} &= h^\mathrm{E} - g^\mathrm{E} \\ g^\mathrm{E} &= h^\mathrm{E} + \left(-T s^\mathrm{E}\right) \end{aligned}`,
    where: [
      { sym: "s^\\mathrm{E}", means: "Excess entropy of one mole of mixture.", unit: "J/(mol K)" },
      { sym: "h^\\mathrm{E}", means: "Excess enthalpy.", unit: "J/mol" },
      { sym: "g^\\mathrm{E}", means: "Excess Gibbs energy.", unit: "J/mol" },
      { sym: "T", means: "Temperature.", unit: "K" },
    ],
  },
  {
    n: 5,
    title: "The slope of the slope is a heat capacity",
    defines: [{ id: "excess-heat-capacity", name: "Excess heat capacity", terms: ["excess heat capacity"] }],
    body: "The excess heat capacity, cₚᴱ, is the change of the excess enthalpy per kelvin.  It is also the heat capacity of the mixture less that of the two liquids apart.\n\n"
      + "Two heats of mixing measured at two temperatures give it: their difference over the interval.  From the model the route is longer.  The heat is a slope of gᴱ/T, and the heat capacity is the slope of that heat, so it "
      + "lies in the curvature of the first drawing.  Each derivative asks more of the function.  A small error in gᴱ shifts a curve a little, tilts it more, and spoils its curvature most.\n\n"
      + "For ethanol and water it is positive.  The mixture needs more heat than its two liquids to warm by one kelvin, because part of that heat loosens the order that the mixing created.  An energy balance uses it whenever "
      + "the excess enthalpy known at one temperature is needed at another.",
    formula: String.raw`c_P^\mathrm{E} = \left(\frac{\partial h^\mathrm{E}}{\partial T}\right)_{P,x} \approx \frac{h^\mathrm{E}(T_b) - h^\mathrm{E}(T_a)}{T_b - T_a}`,
    where: [
      { sym: "c_P^\\mathrm{E}", means: "Excess heat capacity at constant pressure.", unit: "J/(mol K)" },
      { sym: "h^\\mathrm{E}", means: "Excess enthalpy.", unit: "J/mol" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "T_a", means: "Lower temperature of the interval.", unit: "K" },
      { sym: "T_b", means: "Upper temperature of the interval.", unit: "K" },
      { sym: "P", means: "Pressure, held constant.", unit: "Pa" },
      { sym: "x", means: "Composition, held constant." },
    ],
  },
  {
    n: 6,
    title: "The slope with pressure is a volume, and this model is silent on it",
    defines: [{ id: "excess-volume", name: "Excess volume", terms: ["excess volume"] }],
    body: "The excess volume, vᴱ, is the volume of the mixture less that of its liquids before mixing.  Ethanol and water shrink when they are mixed, and a flask shows it.  In the function it is the slope of gᴱ with pressure.\n\n"
      + "{@nrtl|NRTL}, {@wilson-equation|Wilson} and {@uniquac|UNIQUAC}, as the engine writes them, are formulas in temperature and composition.  Pressure appears nowhere in them, so the slope with pressure is zero for every mixture.  This zero is the silence of the model.  It is no prediction that the "
      + "volumes add up, and the ledger marks it so.\n\n"
      + "The engine takes the volume of a mixed liquid as the sum of the volumes of its components, each by its mole fraction.  For the activity coefficients little is lost, since a liquid is hard to compress and a few bar move gᴱ by less than one joule per mole.  For a meter that sells by the liter the loss counts.",
    formula: String.raw`\begin{aligned} v^\mathrm{E} &= \left(\frac{\partial g^\mathrm{E}}{\partial P}\right)_{T,x} \\ g^\mathrm{E} = g^\mathrm{E}(T,x) \;&\Rightarrow\; v^\mathrm{E} = 0 \end{aligned}`,
    where: [
      { sym: "v^\\mathrm{E}", means: "Excess volume of one mole of mixture.", unit: "m3/mol" },
      { sym: "g^\\mathrm{E}", means: "Excess Gibbs energy.", unit: "J/mol" },
      { sym: "P", means: "Pressure.", unit: "Pa" },
      { sym: "T", means: "Temperature, held constant.", unit: "K" },
      { sym: "x", means: "Composition, held constant." },
    ],
  },
  {
    n: 7,
    title: "A good value can have a wrong slope",
    body: "The parameters of a model come from a fit, and a fit knows only what it was shown.  Boiling points show the value of gᴱ, in the range of temperature where the mixture boils.  They say little about its slope: many curves pass within the scatter of the points, "
      + "each with its own tilt.  Fitted to boiling points alone, this pair gave good boiling points and a heat of mixing of the wrong sign.\n\n"
      + "The pair used in this chapter was fitted to boiling points and to measured heats together.  Its agreement with those heats is therefore no independent test.  And 25 °C lies just below the coldest of the boiling points, so gᴱ itself is an extrapolation there, a short one.\n\n"
      + "Two questions qualify a set of parameters for an energy balance.  Which property was it fitted to?  And in which range of temperature?",
    leadsTo: { tool: "fitted-model-limits", toolLabel: "Validity of a fitted model", stepTitle: "Extrapolation in temperature",
      body: "That section carries the same relation to each component of the mixture and shows how far an activity coefficient drifts outside the temperatures of its fit." },
  },
  {
    n: 8,
    title: "The ledger, and the equation each row enters",
    body: "The ledger of the model is complete, and it is the smaller half of what an equipment needs.  Every excess property is a correction.  It stands beside a property of the pure liquids, which the model knows nothing about and which comes from the record of each component.\n\n"
      + "The equations below show the pairs.  A flash or a column reads γ beside the {@vapour-pressure|vapor pressures}.  A mixer, a heater or an exchanger reads hᴱ beside the enthalpies.  A pump or a flow meter reads vᴱ beside the volumes.  An {@exergy|exergy} audit reads sᴱ beside the entropies and the entropy of ideal mixing.\n\n"
      + "One more thing decides the answer: whether the program puts the row into the equation.  The engine adds hᴱ to the enthalpy of a liquid when every pair of the model is flagged as fitted to calorimetry.  The pair of ethanol and water stands without that flag today, so a mixer on this pair counts the heat of mixing as zero, and the run says so.",
    formula: String.raw`\begin{aligned} y_i P &= x_i\,\gamma_i\,P_i^\mathrm{sat} \\ h &= \textstyle\sum_i x_i h_i + h^\mathrm{E} \\ v &= \textstyle\sum_i x_i v_i + v^\mathrm{E} \\ s &= \textstyle\sum_i x_i s_i - R \sum_i x_i \ln x_i + s^\mathrm{E} \end{aligned}`,
    where: [
      { sym: "y_i", means: "Mole fraction of the component i in the vapor." },
      { sym: "P", means: "Pressure.", unit: "Pa" },
      { sym: "x_i", means: "Mole fraction of the component i in the liquid." },
      { sym: "\\gamma_i", means: "Activity coefficient of the component i." },
      { sym: "P_i^\\mathrm{sat}", means: "Vapor pressure of the pure component i.", unit: "Pa" },
      { sym: "h", means: "Molar enthalpy of the mixture.", unit: "J/mol" },
      { sym: "h_i", means: "Molar enthalpy of the pure liquid i.", unit: "J/mol" },
      { sym: "h^\\mathrm{E}", means: "Excess enthalpy.", unit: "J/mol" },
      { sym: "v", means: "Molar volume of the mixture.", unit: "m3/mol" },
      { sym: "v_i", means: "Molar volume of the pure liquid i.", unit: "m3/mol" },
      { sym: "v^\\mathrm{E}", means: "Excess volume.", unit: "m3/mol" },
      { sym: "s", means: "Molar entropy of the mixture.", unit: "J/(mol K)" },
      { sym: "s_i", means: "Molar entropy of the pure liquid i.", unit: "J/(mol K)" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "s^\\mathrm{E}", means: "Excess entropy.", unit: "J/(mol K)" },
      { sym: "i", means: "Index over the components." },
    ],
    leadsTo: { tool: "electrolyte-property-ledger", toolLabel: "Properties for a unit", stepTitle: "Four equipments come to the ledger",
      body: "That chapter fills the same ledger for a brine on an electrolyte model and hands it to a heater, an evaporator, a membrane and a crystallizer." },
  },
];

export const EXC_LIMITS: readonly LessonLimit[] = [
  { id: "one-pair", title: "One pair and one model",
    body: "The numbers belong to ethanol and water on one set of NRTL parameters.  The chain of slopes is the same for every activity model; the signs and the shares are not.  The set was promoted by its fitting procedure and awaits a reading by a person; the engine says so in each run." },
  { id: "dilute", title: "The two ends of the composition",
    body: "The model misses much of the heat that a little ethanol gives off in much water, and at the other end it turns slightly positive where the measured heat stays negative.  Example 7 gives both gaps.  Far from equal moles the curves of heat and entropy in Example 4 describe the model more than the liquid." },
  { id: "differences", title: "Slopes taken by differences",
    body: "The engine prints activity coefficients.  Their combination into gᴱ and the slopes with temperature are arithmetic on its rows, one kelvin on either side of each state.  Half that step moves no heat by more than a tenth of a joule per mole." },
  { id: "measured-compositions", title: "Compositions of the measured heats",
    body: "The heats were measured at mole fractions of ethanol between 0.48 and 0.55, and the curves at equal moles are drawn beside them.  The table of Example 4 gives each state at its own composition." },
];
