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
  electrolytePropertyLedgerLesson -- the text of the chapter
  `electrolyte-property-ledger` (BACKLOG C1050, part 2).  The chain of
  `excess-properties` for one brine on the extended UNIQUAC set of 1996: one
  row of the ledger per section, then the rows that the function does not hold
  and four equipments that read them.  The text quotes no number of a run: the
  examples take theirs from electrolytePropertyLedgerFacts.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";

/** The engine lines this chapter speaks about; tests/electrolytePropertyLedger.test.ts reads each one back. */
export const EPL_ENGINE_SOURCES = [
  { file: "src/thermo/electrolyte/ExtendedUNIQUAC.H", line: 43, contains: "G^E/RT = G^C/RT + G^R/RT + G^DH/RT",
    claim: "one excess Gibbs function, the sum of a size part, a neighbor part and a charge part" },
  { file: "src/thermo/electrolyte/ExtendedUNIQUAC.H", line: 62, contains: "gamma_i(molal) = gamma*_i x_w",
    claim: "the molality coefficient of an ion is the mole-fraction one times the mole fraction of water" },
  { file: "src/thermo/electrolyte/ExtendedUNIQUAC.cpp", line: 185, contains: "interactions.dat does not print the pair",
    claim: "a pair of species that the set leaves out stops the run" },
  { file: "src/thermo/AqueousCaloric.cpp", line: 379, contains: "st.S = (st.H - st.G) / T;",
    claim: "the entropy of the liquid is the difference of its enthalpy and its Gibbs energy" },
  { file: "src/thermo/electrolyte/ReactiveVLE.cpp", line: 548, contains: "[reaction heats] the heat of mixing IS in the liquid",
    claim: "a flowsheet on the set carries the relative enthalpy and says so" },
] as const;

export const EPL_TITLE = "From one function to an equipment: the property ledger of a brine";

export const EPL_OPENING = "A brine holds one mole of table salt per kilogram of water at 25 °C.  It must pass through a heater, an evaporator, a membrane and a crystallizer.  Each of the four asks for a different number: a heat, a boiling point, a "
  + "pressure, a solubility.  The extended {@uniquac|UNIQUAC} model of Thomsen is one formula for the excess Gibbs energy of the brine.  Which of the four numbers does it give, and what must come from somewhere else?  This chapter keeps one brine from "
  + "beginning to end.  Each section takes one number out of the formula and writes it as a new row of the same ledger.  At the end four equipments come to the ledger, and each reads its rows.";

export const EPL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "One function and its slopes",
    body: "Choose the brine first, because every number that follows belongs to it: one kilogram of water, one mole of NaCl, 25 °C, 1 bar.  In water the salt falls apart.  The liquid holds three kinds of particles: water, sodium ions and chloride ions.\n\n"
      + "The enthalpy, the {@entropy|entropy} and the volume of this liquid all follow from its {@gibbs-energy|Gibbs energy}.  Most of that Gibbs energy would be there even if the ions never felt one another.  The part that comes from their company is the excess Gibbs energy, \\(G^\\mathrm{E}\\).  "
      + "The model is a formula for this part, written in temperature and in the amounts of water and of each ion.\n\n"
      + "A formula can be differentiated.  Its slope with the amount of each particle gives the activities.  Its slope with temperature gives a heat, and the slope of that heat a heat capacity.  Its slope with pressure would give a volume.  "
      + "The drawing shows the whole chapter: one box, and one arrow for each slope.",
    formula: String.raw`G = \underbrace{G_\text{ideal}}_{\text{ions that ignore each other}} + \underbrace{G^\mathrm{E}(T, n_\mathrm{w}, n_+, n_-)}_{\text{the model}}`,
    where: [
      { sym: "G", means: "Gibbs energy of the brine that holds 1 kg of water.", unit: "J" },
      { sym: "G_\\text{ideal}", means: "The same for an ideal dilute solution: each ion meets only water, at any concentration.", unit: "J" },
      { sym: "G^\\mathrm{E}", means: "Excess Gibbs energy of the brine.", unit: "J" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "n_\\mathrm{w}", means: "Amount of water.", unit: "mol" },
      { sym: "n_+", means: "Amount of sodium ions.", unit: "mol" },
      { sym: "n_-", means: "Amount of chloride ions.", unit: "mol" },
    ],
    leadsTo: { tool: "excess-properties", toolLabel: "Excess properties", stepTitle: "The slope with temperature gives the heat of mixing",
      body: "That chapter takes the same slopes one by one on a mixture of ethanol and water, with a drawing for each." },
  },
  {
    n: 2,
    title: "The slopes with the amounts, on the rulers of a brine",
    body: "The slope of \\(G^\\mathrm{E}/RT\\) with the amount of one particle is the logarithm of its {@activity-coefficient|activity coefficient}.  For ethanol and water the story ended there.  A brine reports the same slopes on three other rulers.  Nothing physical changes; only the way of counting does.\n\n"
      + "The first ruler is the zero.  For ethanol the ideal case was pure ethanol.  A liquid of pure sodium ions does not exist, so an ion is compared with itself alone in much water.  There its coefficient is one.  To get this, the {@uniquac|UNIQUAC} value of the ion is divided by its value in pure water.\n\n"
      + "The second ruler is the unit.  Brines are weighed, so composition is written as {@molality|molality}: moles of salt per kilogram of water.  On this ruler the coefficient of an ion is the mole-fraction one times the mole fraction of water.\n\n"
      + "The third ruler is the pair.  Positive and negative ions always come together, and only their mean can be measured: the {@mean-ionic-activity-coefficient|mean ionic activity coefficient}, \\(\\gamma_\\pm\\).\n\n"
      + "The water has a slope too.  It gives the water activity, \\(a_\\mathrm{w}\\): the {@vapour-pressure|vapor pressure} over the brine divided by that over pure water.  It stays so close to one that the effect of the ions on each other hides in its third digit.  The {@osmotic-coefficient|osmotic coefficient}, \\(\\phi\\), brings "
      + "it out.  It is the lowering of \\(\\ln a_\\mathrm{w}\\) divided by the lowering that ideal ions would cause.",
    formula: String.raw`\begin{aligned} \ln\gamma_\pm &= \tfrac{1}{2}\left(\ln\gamma_+ + \ln\gamma_-\right) \\[4pt] \ln a_\mathrm{w} &= -\,\phi\,\nu\,m\,M_\mathrm{w} \end{aligned}`,
    where: [
      { sym: "\\gamma_\\pm", means: "Mean ionic activity coefficient of the salt, molality scale." },
      { sym: "\\gamma_+", means: "Activity coefficient of the sodium ion, molality scale." },
      { sym: "\\gamma_-", means: "Activity coefficient of the chloride ion, molality scale." },
      { sym: "a_\\mathrm{w}", means: "Water activity." },
      { sym: "\\phi", means: "Osmotic coefficient; one in an ideal dilute solution." },
      { sym: "\\nu", means: "Number of ions from one unit of salt, 2 for NaCl." },
      { sym: "m", means: "Molality of the salt.", unit: "mol/kg" },
      { sym: "M_\\mathrm{w}", means: "Molar mass of water.", unit: "kg/mol" },
      { sym: "\\gamma_+^{*}", means: "Coefficient of the sodium ion on the mole-fraction scale, in the derivation." },
      { sym: "\\gamma_+^\\mathrm{sym}", means: "The value that the UNIQUAC formula gives for the ion before its zero is moved." },
      { sym: "x_\\mathrm{w}", means: "Mole fraction of water, with every ion counted." },
      { sym: "\\gamma_\\mathrm{w}", means: "Activity coefficient of water, mole-fraction scale." },
    ],
    derivation: [
      { step: "Move the zero: divide the value of the ion by its value in pure water.", eq: String.raw`\gamma_+^{*} = \frac{\gamma_+^\mathrm{sym}}{\gamma_+^\mathrm{sym}(x_\mathrm{w} \to 1)}` },
      { step: "Change the unit from mole fraction to molality.", eq: String.raw`\gamma_+ = \gamma_+^{*}\,x_\mathrm{w}` },
      { step: "The water needs neither step, since pure water exists.  Its activity is its mole fraction times its own coefficient.", eq: String.raw`a_\mathrm{w} = x_\mathrm{w}\,\gamma_\mathrm{w}` },
    ],
    leadsTo: { tool: "isopiestic-method", toolLabel: "The isopiestic method", stepTitle: "From the water to the salt",
      body: "That section measures the water and obtains the coefficient of the salt from it." },
  },
  {
    n: 3,
    title: "What stands inside the function",
    body: "Two kinds of force act in a brine, and they reach differently far.\n\n"
      + "Charges act at long range.  Around each sodium ion there is on average a little more chloride than sodium, and this cloud holds the ion in the liquid.  The {@debye-huckel-limiting-law|Debye-Hückel} term counts this.  It pulls the coefficient below one, and in a very dilute brine it is the only thing that matters.\n\n"
      + "Size and neighbors act at short range.  Ions differ from water in size, and each ion prefers some neighbors to others: water around it, or the opposite ion.  The UNIQUAC terms count this.  In a dilute brine an ion has only water beside it, just as in the ideal case, and these terms vanish.  In a "
      + "concentrated brine much of the water is held by the ions, the rest becomes scarce, and the terms push the coefficient up.\n\n"
      + "The function is the sum.  That is why the coefficient first falls and then rises again as salt is added.  Move the control in Example 3 and watch which of the two parts wins.\n\n"
      + "With the coefficients known, the value of \\(G^\\mathrm{E}\\) itself follows, as in every mixture, by adding the logarithm of each coefficient times the amount.  The ions bring \\(\\ln\\gamma_\\pm\\) and the water brings \\(1 - \\phi\\).",
    formula: String.raw`\begin{aligned} \ln\gamma_\pm &= \underbrace{-\frac{A\sqrt{m}}{1+b\sqrt{m}}}_{\text{charges}} + \underbrace{\left(\ln\gamma_\pm\right)_\text{rest}}_{\text{size and neighbors}} \\[6pt] G^\mathrm{E} &= RT\,\nu\,m\left[\ln\gamma_\pm + 1 - \phi\right] \end{aligned}`,
    where: [
      { sym: "\\gamma_\\pm", means: "Mean ionic activity coefficient of the salt, molality scale." },
      { sym: "A", means: "Debye-Hückel constant of water; it depends on temperature alone.", unit: "kg0.5/mol0.5" },
      { sym: "b", means: "A constant of the model, 1.5.", unit: "kg0.5/mol0.5" },
      { sym: "m", means: "Molality; for a salt of two single charges it equals the {@ionic-strength|ionic strength}.", unit: "mol/kg" },
      { sym: "\\left(\\ln\\gamma_\\pm\\right)_\\text{rest}", means: "The UNIQUAC terms, together with the small change of ruler from mole fraction to molality." },
      { sym: "G^\\mathrm{E}", means: "Excess Gibbs energy, per kg of water.", unit: "J/kg" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "\\nu", means: "Number of ions from one unit of salt, 2 for NaCl." },
      { sym: "\\phi", means: "Osmotic coefficient." },
    ],
  },
  {
    n: 4,
    title: "The slope with temperature gives the heat",
    defines: [{ id: "relative-enthalpy", name: "Relative enthalpy", terms: ["relative enthalpy"] }],
    body: "Divide \\(G^\\mathrm{E}\\) by \\(T\\) and plot it against \\(1/T\\).  The slope is a heat, exactly as for ethanol and water.  In a brine this {@excess-enthalpy|excess enthalpy} has a name of its own, the relative enthalpy, \\(L\\).  It is the enthalpy of the brine less the enthalpy that the same water and ions would have if the "
      + "ions were far apart.\n\n"
      + "The sign can be felt by hand.  Pour the brine into a very large amount of water.  The ions move apart and \\(L\\) goes to zero.  If \\(L\\) was negative, the enthalpy has to rise, and the liquid takes heat in.  If \\(L\\) was positive, heat comes out.\n\n"
      + "Divided by the moles of salt, \\(L\\) becomes \\(L_\\phi\\), the form in which calorimeters report it.  Example 4 draws it for three temperatures.  The curves lie apart, and the gap between them has a meaning: it is how much \\(L\\) gains on heating.  Divided by the kelvins between the curves, the gap is the "
      + "{@excess-heat-capacity|excess heat capacity}.\n\n"
      + "The model prints no heat capacity.  A heater does not need one.  It asks for the enthalpy at the outlet less the enthalpy at the inlet, and the change of \\(L\\) between the two temperatures is inside that difference.",
    formula: String.raw`\begin{aligned} L &= \left[\frac{\partial\,(G^\mathrm{E}/T)}{\partial\,(1/T)}\right]_{P,m} = m\,L_\phi \\[6pt] C_P^\mathrm{E} &\approx \frac{L(T_b) - L(T_a)}{T_b - T_a} \end{aligned}`,
    where: [
      { sym: "L", means: "Relative enthalpy, per kg of water.", unit: "J/kg" },
      { sym: "G^\\mathrm{E}", means: "Excess Gibbs energy, per kg of water.", unit: "J/kg" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "P", means: "Pressure, held constant.", unit: "Pa" },
      { sym: "m", means: "Molality, held constant.", unit: "mol/kg" },
      { sym: "L_\\phi", means: "Relative enthalpy per mole of salt.", unit: "J/mol" },
      { sym: "C_P^\\mathrm{E}", means: "Excess heat capacity, mean over the interval, per kg of water.", unit: "J/(kg K)" },
      { sym: "T_a", means: "Lower temperature of the interval.", unit: "K" },
      { sym: "T_b", means: "Upper temperature of the interval.", unit: "K" },
    ],
    leadsTo: { tool: "electrolyte-temperature", toolLabel: "Temperature dependence of electrolyte models", stepTitle: "Temperature from an excess enthalpy",
      body: "That section runs the same relation backward: from a measured heat to the activity coefficient at another temperature." },
  },
  {
    n: 5,
    title: "What is left after the heat",
    body: "Every Gibbs energy is an enthalpy less \\(T\\) times an entropy.  Two of the three are now known, so the {@excess-entropy|excess entropy} follows by subtraction.\n\n"
      + "For this brine the heat is small and \\(G^\\mathrm{E}\\) is ten times larger.  Nearly all the difference between the brine and its ideal is therefore entropy.  This often surprises, since the charges attract each other strongly.  The explanation lies in the water.  Its power to weaken electric forces falls as it warms, and so "
      + "the attraction between ions in water is itself mostly an effect on the order of the water.\n\n"
      + "The engine computes the entropy of a stream by the same subtraction, from the enthalpy and the Gibbs energy of the whole brine.  The Gibbs energy is built from the same coefficients that decide the equilibrium.  A balance of entropy and a boiling point can therefore never contradict each other.",
    formula: String.raw`S^\mathrm{E} = \frac{L - G^\mathrm{E}}{T}`,
    where: [
      { sym: "S^\\mathrm{E}", means: "Excess entropy, per kg of water.", unit: "J/(kg K)" },
      { sym: "L", means: "Relative enthalpy, per kg of water.", unit: "J/kg" },
      { sym: "G^\\mathrm{E}", means: "Excess Gibbs energy, per kg of water.", unit: "J/kg" },
      { sym: "T", means: "Temperature.", unit: "K" },
    ],
  },
  {
    n: 6,
    title: "What the function does not contain",
    body: "The last slope is the one with pressure, and it is zero.  Pressure appears nowhere in the formula.  The model is silent on the volume of the brine, just as {@nrtl|NRTL} was for ethanol and water.  With this row the ledger of the model is complete.\n\n"
      + "It is a short ledger.  An equipment works with the whole enthalpy, the whole entropy and the whole volume, and the model gives only the part that comes from the company of the ions.  The rest stands in a second ledger.  The properties of the water come from its {@equation-of-state|equation of state}.  Each ion alone in water has an enthalpy, an "
      + "entropy, a heat capacity and a volume, measured once and kept in the record of the ion.  The entropy of ideal dilution needs only the composition.\n\n"
      + "The equations below put the two ledgers together.  In each of them the row of the model is the last term, and it is the smallest.  Small does not mean negligible.  A heater never sees the enthalpy itself, only its change, and in a change the large constant parts cancel.  Example 6 cuts the duty of a heater into its three rows.",
    formula: String.raw`\begin{aligned} H &= n_\mathrm{w} h_\mathrm{w} + \textstyle\sum_j n_j h_j^{\circ} + L \\ S &= n_\mathrm{w} s_\mathrm{w} + \textstyle\sum_j n_j s_j^{\circ} \\ &\quad + R \textstyle\sum_j n_j \left(1 - \ln m_j\right) + S^\mathrm{E} \\ V &= n_\mathrm{w} v_\mathrm{w} + \textstyle\sum_j n_j v_j^{\circ} + V^\mathrm{E} \end{aligned}`,
    where: [
      { sym: "H", means: "Enthalpy of the brine.", unit: "J" },
      { sym: "S", means: "Entropy of the brine.", unit: "J/K" },
      { sym: "V", means: "Volume of the brine.", unit: "m3" },
      { sym: "n_\\mathrm{w}", means: "Amount of water.", unit: "mol" },
      { sym: "h_\\mathrm{w}", means: "Molar enthalpy of pure water.", unit: "J/mol" },
      { sym: "s_\\mathrm{w}", means: "Molar entropy of pure water.", unit: "J/(mol K)" },
      { sym: "v_\\mathrm{w}", means: "Molar volume of pure water.", unit: "m3/mol" },
      { sym: "j", means: "Index over the ions, here sodium and chloride." },
      { sym: "n_j", means: "Amount of the ion j.", unit: "mol" },
      { sym: "h_j^{\\circ}", means: "Molar enthalpy of the ion j alone in water.", unit: "J/mol" },
      { sym: "s_j^{\\circ}", means: "Molar entropy of the ion j alone in water, counted at 1 mol/kg.", unit: "J/(mol K)" },
      { sym: "v_j^{\\circ}", means: "Molar volume of the ion j alone in water.", unit: "m3/mol" },
      { sym: "m_j", means: "Molality of the ion j, divided by 1 mol/kg." },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "L", means: "Relative enthalpy, from the model.", unit: "J" },
      { sym: "S^\\mathrm{E}", means: "Excess entropy, from the model.", unit: "J/K" },
      { sym: "V^\\mathrm{E}", means: "{@excess-volume|Excess volume}; zero here, since the model is silent on it.", unit: "m3" },
    ],
  },
  {
    n: 7,
    title: "Four equipments come to the ledger",
    body: "Each equipment asks one question.  The question decides which rows it reads.\n\n"
      + "A heater asks how much heat.  It reads the enthalpy at the outlet and at the inlet: the heat capacities of the water and of the ions, and the change of \\(L\\).\n\n"
      + "An evaporator asks first at what temperature the brine boils.  It reads the water activity beside the vapor pressure of pure water.  The brine boils when their product reaches the pressure of the vessel, and that happens above the boiling point of water.  Then it asks how much heat, and reads the enthalpies like a heater, with that of the steam.\n\n"
      + "A membrane asks what pressure holds the water back.  It reads the water activity again, now beside the volume of water.  The answer is the osmotic pressure.\n\n"
      + "A crystallizer asks when the salt comes out.  It reads the mean coefficient of the salt beside the {@solubility-product|solubility product}, a property of the solid.  The model of the liquid cannot know the solid.\n\n"
      + "In each case one row comes from the model and at least one from elsewhere.  A number for an equipment is never the work of the model alone.",
    formula: String.raw`\begin{aligned} Q &= H(T_2) - H(T_1) \\ P &= a_\mathrm{w}\,P^\mathrm{sat}(T) \\ \Pi &= -\frac{RT}{v_\mathrm{w}}\,\ln a_\mathrm{w} \\ K_\mathrm{sp} &= \left(m\,\gamma_\pm\right)^2 \end{aligned}`,
    where: [
      { sym: "Q", means: "Heat to the brine.", unit: "J" },
      { sym: "H", means: "Enthalpy of the brine.", unit: "J" },
      { sym: "T_1", means: "Temperature at the inlet of the heater.", unit: "K" },
      { sym: "T_2", means: "Temperature at the outlet of the heater.", unit: "K" },
      { sym: "P", means: "Pressure of the evaporator.", unit: "Pa" },
      { sym: "a_\\mathrm{w}", means: "Water activity of the brine." },
      { sym: "P^\\mathrm{sat}", means: "Vapor pressure of pure water at the temperature of the brine.", unit: "Pa" },
      { sym: "T", means: "Temperature of the brine.", unit: "K" },
      { sym: "\\Pi", means: "Osmotic pressure.", unit: "Pa" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "v_\\mathrm{w}", means: "Molar volume of water.", unit: "m3/mol" },
      { sym: "K_\\mathrm{sp}", means: "Solubility product of solid NaCl.", unit: "mol2/kg2" },
      { sym: "m", means: "Molality of the salt.", unit: "mol/kg" },
      { sym: "\\gamma_\\pm", means: "Mean ionic activity coefficient." },
    ],
    leadsTo: { tool: "electrolyte-models", toolLabel: "Equations and the 25 °C tables", stepTitle: "Osmotic pressure",
      body: "That section derives the osmotic pressure from the balance of the water on the two sides of a membrane." },
  },
  {
    n: 8,
    title: "Where the numbers of the model come from",
    body: "The whole ledger rests on a small set of parameters.  Each ion has two, a volume number \\(r\\) and a surface number \\(q\\).  Each pair of species has an energy, \\(u\\), with a value at 25 °C and a slope with temperature.\n\n"
      + "The slope is what makes the heats possible.  A set fitted at 25 °C alone would give the activities there and leave \\(L\\) undetermined, for the reason seen with ethanol and water: a good value can have a wrong slope.  So a set is fitted to several {@family-of-measurements|families of measurements} together, activities and heats among them.\n\n"
      + "The energies belong to pairs.  The pair of sodium and chloride was fitted to data on solutions of NaCl.  So the parameters of a new salt cannot be assembled from those of its two ions; they need measurements on that salt.  A pair that the set leaves out stops the run.",
    formula: String.raw`u_{kl}(T) = u_{kl}^0 + u_{kl}^t\,(T - 298.15)`,
    where: [
      { sym: "u_{kl}", means: "Interaction energy of the species k and l, divided by the gas constant.", unit: "K" },
      { sym: "u_{kl}^0", means: "Its value at 25 °C.", unit: "K" },
      { sym: "u_{kl}^t", means: "Its slope with temperature.", unit: "K/K" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "k", means: "First species of the pair." },
      { sym: "l", means: "Second species of the pair." },
    ],
    leadsTo: { tool: "two-electrolyte-rulers", toolLabel: "Which model to choose", stepTitle: "What numbers does each ruler hold?",
      body: "That chapter draws every pair of the set, sets this model beside the others of the engine, and asks which one a task needs." },
  },
];

export const EPL_LIMITS: readonly LessonLimit[] = [
  { id: "one-brine", title: "One salt and one set of parameters",
    body: "The numbers belong to NaCl in water on the set of 1996.  The chain and the two ledgers are the same for every salt of the set.  The signs and the sizes are not: at another molality or temperature \\(L\\) changes its sign." },
  { id: "deviation", title: "Distance from measurement",
    body: "At 1 mol/kg and 25 °C the set gives a mean coefficient about 4 % below the tables, and a relative enthalpy about 100 J per kg of water below the calorimeter.  Examples 2 and 4 show both.  At 3 mol/kg both come closer, but the osmotic coefficient, about 1 % low before, is now about 3 % high.  The table of activities is the one printed by the author of the model, who does not name the measurements behind it." },
  { id: "ion-heat-capacity", title: "Heat capacity of the ions alone in water",
    body: "The record of an ion holds one heat capacity, that at 25 °C, and the engine uses it at every temperature.  The real value moves with temperature, so the ion part of a duty grows less certain as the brine gets hotter.  The excess heat capacity of the ledger is a mean from 25 to 50 °C." },
  { id: "equipments", title: "How the four equipments were run",
    body: "The heater, the boiling points and the mixer held at one temperature are runs of flowsheets on this set.  The evaporator is run as a flash at a fixed pressure.  The osmotic pressure and the saturation of the salt are arithmetic of this page on the activities of the set.  Example 7 quotes what the engine says when the units themselves are tried." },
];
