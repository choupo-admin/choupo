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
  heatOfReactionLesson -- the text of the chapter `heat-of-reaction` (BACKLOG
  C288).  It answers one question: how well the heat of a reaction is known,
  and what that does to the cooling a reactor needs.  Kirchhoff's relation and
  the energy balance on the elements datum are explained in `reaction-enthalpy`
  and linked here.  The text quotes no number of a run: the examples take
  theirs from heatOfReactionFacts.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";

/** The engine lines this chapter speaks about; tests/heatOfReaction.test.ts reads each one back. */
export const HEAT_ENGINE_SOURCES = [
  { file: "src/unitOperations/reactor/ReactionHeat.cpp", line: 324, contains: "(compared, NOT applied: ",
    claim: "a declared heat is compared with the formation route at its own temperature and phase, and it is not applied" },
  { file: "src/unitOperations/reactor/ReactionHeat.cpp", line: 370, contains: "formation route and would not use the declared value",
    claim: "a steady reactor whose temperature depends on the heat refuses a declared value" },
  { file: "src/unitOperations/reactor/ReactionHeat.cpp", line: 240, contains: "All six of value, T,",
    claim: "value, temperature, phase, method, source and reason are all required" },
  { file: "src/unitOperations/batch/BatchReactor.cpp", line: 520, contains: "temperature from this heat and cannot run without it.",
    claim: "an adiabatic batch refuses to run when the heat of reaction is unknown" },
] as const;

export const HEAT_TITLE = "Heat of reaction: computed, measured, and the cooling it sets";

export const HEAT_OPENING = "Some reactions warm the vessel they run in, and a cold jacket must carry that heat away.  How large the jacket must be depends on one number, the heat of reaction: "
  + "the energy set free when one mole of reaction takes place at constant temperature and pressure.  The number can be computed from tables or measured in a small vessel, and the two do not always agree.  "
  + "For some reactions the difference is one part in a hundred and nobody needs to care.  For others it is as large as the heat itself.  This chapter shows where the number comes from, why it is sometimes known "
  + "badly, how it is measured, and what an error in it does to the cooling and to the temperature of a reactor that loses its cooling.";

export const HEAT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "One reaction, four heats",
    body: "Methanol and acetic acid form methyl acetate and water.  Nothing about it is exotic, and still four honest routes give four values for its heat.\n\n"
      + "The heat of reaction is the enthalpy of the products less that of the reactants, at one temperature and pressure and for one mole of reaction as it is written.  It is negative when the reaction gives heat off.  "
      + "The first route adds up the enthalpies of formation of the four substances as gases.  The second does the same with the four as liquids, which is how they are in the reactor.  The third takes the slope of the "
      + "{@equilibrium-constant|equilibrium constant} with temperature.  The fourth reads it in the rate law: the activation energy of the forward reaction less that of the reverse one.\n\n"
      + "The value for gases answers another question and is set aside in Example 3.  The other three all speak of the liquid and differ by more than half of their mean.  The sections that follow ask why, and which of them a designer should use.",
    formula: String.raw`\Delta H_\mathrm{rate} = E_\mathrm{a} - E_\mathrm{a}'`,
    where: [
      { sym: "\\Delta H_\\mathrm{rate}", means: "Heat of reaction that the rate law implies.", unit: "J/mol" },
      { sym: "E_\\mathrm{a}", means: "Activation energy of the forward reaction.", unit: "J/mol" },
      { sym: "E_\\mathrm{a}'", means: "Activation energy of the reverse reaction.", unit: "J/mol" },
    ],
  },
  {
    n: 2,
    title: "The heat from enthalpies of formation",
    body: "A table cannot hold the heat of every reaction.  It holds one number for each substance, the enthalpy of formation: the heat of making one mole of it from its elements.  Graphite, hydrogen and oxygen are the common floor, "
      + "with enthalpy zero at 298.15 K.  Climb down from the reactants to the elements, then up to the products, and the difference in height is the heat of reaction.  Enthalpy depends on the state alone, "
      + "so the road through the elements gives the same change as the reaction itself.\n\n"
      + "Ethylene oxide and water form ethylene glycol, the liquid of car radiators.  The products lie far below the reactants, because the oxide keeps its three atoms in a tight ring and the ring opens.  The drop is easy to see on the scale of the "
      + "enthalpies of formation, which will matter in Example 5.",
    formula: String.raw`\Delta H = \sum_{\mathrm{prod}} |\nu_i|\,h_{\mathrm{f},i} - \sum_{\mathrm{react}} |\nu_i|\,h_{\mathrm{f},i}`,
    where: [
      { sym: "\\Delta H", means: "Heat of reaction at 298.15 K, per mole of reaction.", unit: "J/mol" },
      { sym: "|\\nu_i|", means: "Moles of the substance i in the reaction as it is written." },
      { sym: "h_{\\mathrm{f},i}", means: "Molar enthalpy of formation of the substance i, in the phase in which it takes part.", unit: "J/mol" },
      { sym: "i", means: "Index over the substances: the first sum runs over the products, the second over the reactants." },
    ],
    leadsTo: { tool: "standard-state", toolLabel: "Enthalpy, standard state and equilibrium", stepTitle: "Zero of enthalpy",
      body: "That section says why the elements may be given the value zero and what the choice leaves unchanged." },
  },
  {
    n: 3,
    title: "Gas or liquid: the heats of vaporization enter",
    body: "Tables of enthalpies of formation are richest for gases, and most reactors of organic chemistry are full of liquid.  A liquid lies below its gas by its {@latent-heat|heat of vaporization}.  Each substance therefore moves down by its own amount, and the heat "
      + "of reaction moves by the difference between products and reactants.\n\n"
      + "When the reaction has as many molecules after as before, and all of them hold to their neighbors about equally, the steps nearly cancel.  They do not here.  Acetic acid is the troublesome one.  Its vapor is made largely of pairs of molecules, and "
      + "the heat measured by boiling the acid counts the step to pairs.  The enthalpy of formation of the gas counts single molecules.  The step that belongs in the sum goes from the liquid all the way to single molecules, and it "
      + "is about twice as high.  A sum that mixes the two is wrong by several times the heat of reaction.",
    formula: String.raw`\Delta H_\mathrm{liq} = \Delta H_\mathrm{gas} - \sum_i \nu_i\,L_i`,
    where: [
      { sym: "\\Delta H_\\mathrm{liq}", means: "Heat of reaction with every substance a liquid.", unit: "J/mol" },
      { sym: "\\Delta H_\\mathrm{gas}", means: "Heat of reaction with every substance an ideal gas.", unit: "J/mol" },
      { sym: "\\nu_i", means: "{@stoichiometric-coefficient|Stoichiometric coefficient} of the substance i, negative for a reactant." },
      { sym: "L_i", means: "Enthalpy of the ideal gas of single molecules less that of the liquid, at the same temperature.", unit: "J/mol" },
      { sym: "i", means: "Index over the substances." },
    ],
  },
  {
    n: 4,
    title: "The temperature of the reactor",
    body: "Tables speak of 298.15 K and reactors run hotter.  The heat of reaction changes with temperature when the products take up heat at another rate than the reactants, which is {@kirchhoff-relation|Kirchhoff's relation}.  The engine follows it by pricing each "
      + "substance at the temperature of the reactor.\n\n"
      + "The question for a designer is whether this correction matters.  For the esterification it is a few tenths of a kilojoule per mole over the range of a real reactor.  That is a visible part of a small heat, and it is still smaller "
      + "than the uncertainty of the level, drawn in the figure as a band.  Moving a value carefully in temperature does not repair a value that was wrong to begin with.\n\n"
      + "The temperature has a second use.  A measured heat belongs to the temperature at which it was measured, and it can be compared with a computed one only there.",
    leadsTo: { tool: "reaction-enthalpy", toolLabel: "Reaction enthalpy and temperature", stepTitle: "Kirchhoff's relation",
      body: "That section derives the slope and evaluates it for the synthesis of ammonia, where the heat is large and the range of temperature wide." },
  },
  {
    n: 5,
    title: "A small difference between large numbers",
    body: "Weigh a ship with its captain on board, then without, and the difference is the weight of the captain, if the scale is good enough.  The heat of the esterification is such a captain.  Each side of the reaction sums to hundreds of kilojoules per mole, "
      + "and the two sides differ by a few.\n\n"
      + "No enthalpy of formation is exact.  Each comes from a heat of combustion or from another measurement, and carries an uncertainty of a fraction of a percent, up to about one percent.  The uncertainties do not cancel when the sums are subtracted.  Taken as independent they add as squares, and "
      + "the result can be as large as the heat that is wanted.  The hydration of ethylene oxide has uncertainties of the same kind, and there they are two parts in a hundred, because the heat is large.\n\n"
      + "The rule is simple.  Compare the uncertainty of the sum with the heat, in kilojoules and never in percent of the enthalpies of formation.  If the two are alike, even the sign of the computed heat is in doubt, and the heat must be measured.",
    formula: String.raw`u(\Delta H) = \sqrt{\textstyle\sum_i \left(\nu_i\,u_i\right)^2}`,
    where: [
      { sym: "u(\\Delta H)", means: "Uncertainty of the heat of reaction.", unit: "J/mol" },
      { sym: "\\nu_i", means: "Stoichiometric coefficient of the substance i." },
      { sym: "u_i", means: "Uncertainty of the enthalpy of formation of the substance i.", unit: "J/mol" },
      { sym: "i", means: "Index over the substances, their errors taken as independent." },
    ],
  },
  {
    n: 6,
    title: "Three ways to measure a heat of reaction",
    defines: [{ id: "reaction-calorimeter", name: "Reaction calorimeter", terms: ["reaction calorimeter", "reaction calorimetry"] }],
    body: "The direct way is to run the reaction and catch the heat.  A reaction calorimeter is a small stirred vessel with a jacket.  The jacket is held just cold enough to keep the liquid at one temperature, so all the heat of the reaction must cross the wall, where it "
      + "is measured.  A sample tells how many moles have reacted.  Divide one by the other.  The measurement needs no table and no pure compound, and it can be made on the real mixture with its solvent and its catalyst.\n\n"
      + "The indirect way uses equilibrium.  The equilibrium constant of a reaction that gives off heat falls as the temperature rises, and the {@vant-hoff-equation|van 't Hoff equation} turns the slope into a heat.  A weak slope means a small heat, and it is hard to read: "
      + "a modest error in the ratio of two constants is a large part of the answer.  A heat from a slope is a measured quantity, but no calorimeter has seen it.\n\n"
      + "The third way burns each substance in a calorimeter to find its enthalpy of formation, and then adds up as in Example 2.  It suits stable, pure compounds and large heats of reaction.",
    formula: String.raw`\Delta H = -\frac{Q}{n}`,
    where: [
      { sym: "\\Delta H", means: "Heat of reaction at the temperature of the vessel.", unit: "J/mol" },
      { sym: "Q", means: "Heat that the jacket removed until the sample was taken.", unit: "J" },
      { sym: "n", means: "Moles of product made in the same time.", unit: "mol" },
    ],
    leadsTo: { tool: "calorimetry", toolLabel: "Calorimetry", stepTitle: "Heat of combustion and enthalpy of formation",
      body: "That section shows how one flame gives an enthalpy of formation, and how small its error must be." },
  },
  {
    n: 7,
    title: "Two reactors: heat removed, or temperature raised",
    body: "The same heat can leave a reactor in two ways.  In a vessel held at one temperature it crosses the wall, and the jacket must carry the heat of reaction times the moles that react each second.  In a vessel with no jacket it stays in the liquid, which gets hotter until "
      + "the heat released equals what the liquid has taken up.\n\n"
      + "A small heat of reaction with a large amount of liquid gives a rise that a hand would not notice.  A large heat in a concentrated mixture can raise the temperature by more than a hundred kelvin, and the reaction grows faster on the way.\n\n"
      + "The engine computes both from the enthalpies of the streams, each measured from the elements, so the heat of reaction is already inside them.  The worked example multiplies by hand and finds the same duty.",
    formula: String.raw`\dot Q = \dot\xi\,\Delta H \qquad\qquad \Delta T = \frac{-n\,\Delta H}{C}`,
    where: [
      { sym: "\\dot Q", means: "Duty of the vessel held at one temperature, negative when heat leaves.", unit: "W" },
      { sym: "\\dot\\xi", means: "{@extent-of-reaction|Extent of reaction} per second.", unit: "mol/s" },
      { sym: "\\Delta H", means: "Heat of reaction.", unit: "J/mol" },
      { sym: "\\Delta T", means: "Rise of temperature of the vessel with no jacket.", unit: "K" },
      { sym: "n", means: "Moles that have reacted.", unit: "mol" },
      { sym: "C", means: "Heat capacity of all the liquid in the vessel, as it is after the reaction.", unit: "J/K" },
    ],
    leadsTo: { tool: "reaction-enthalpy", toolLabel: "Reaction enthalpy and temperature", stepTitle: "Energy balance on the elements datum",
      body: "That section writes the balance that needs no heat of reaction, the one the engine solves." },
  },
  {
    n: 8,
    title: "When a measurement and the tables disagree",
    body: "Suppose a heat has been measured.  In a case of the engine it is written beside the reaction, in a block named heatOfReaction, with its temperature, its phase, the method, the source and the reason for declaring it.  Each of these is required: a "
      + "number without its temperature and phase cannot be compared with anything.\n\n"
      + "The engine then works out the heat from its own enthalpies of formation at the same temperature and in the same phase, and prints the two values and their difference.  It does not apply the declared value.  The duty it reports stays on the enthalpies of "
      + "formation, and the run says so in its result.  In a stirred tank or a tube whose temperature depends on the heat, the engine stops and says why, since the user asked for one heat and the balance would use another.\n\n"
      + "The correction is short enough for a sheet of paper.  Each mole that reacts gives off the declared heat instead of the computed one, so the duty moves by the extent of reaction times the difference.  The page does this for the tank of Example 7.",
    formula: String.raw`\dot Q_\mathrm{corr} = \dot Q + \dot\xi\left(\Delta H_\mathrm{decl} - \Delta H_\mathrm{form}\right)`,
    where: [
      { sym: "\\dot Q_\\mathrm{corr}", means: "Duty with the declared heat, worked out on this page.", unit: "W" },
      { sym: "\\dot Q", means: "Duty that the engine reports.", unit: "W" },
      { sym: "\\dot\\xi", means: "Extent of reaction per second.", unit: "mol/s" },
      { sym: "\\Delta H_\\mathrm{decl}", means: "Declared heat of reaction, at its own temperature and phase.", unit: "J/mol" },
      { sym: "\\Delta H_\\mathrm{form}", means: "Heat of reaction from the enthalpies of formation, at the same temperature and phase.", unit: "J/mol" },
    ],
  },
  {
    n: 9,
    title: "What an error does to the cooling and to the safety",
    body: "An error in the heat matters in proportion to the heat and to the amount that reacts.  One kilojoule per mole, over one kilomole per hour, is a little over a quarter of a kilowatt.  For the esterification, an error of the size of the tables' uncertainty "
      + "changes a small duty by more than its own size, and a jacket with some reserve absorbs it.  For the hydration a similar error is a small part of a large duty.  For some products there is no number at all: the record of 1,2-propanediol lacks the data that would "
      + "carry its enthalpy from gas to liquid, and the engine refuses to invent it.  And a number built from good data can still miss what a measurement on the real mixture finds, as Example 9 shows for the same product.\n\n"
      + "Safety is less forgiving, because it compares a temperature with a limit.  When the cooling of an exothermic batch fails, the reactant still present reacts, and its heat stays in the vessel.  The final temperature rises in proportion to the heat of reaction.  "
      + "If the limit, for instance the {@bubble-point|boiling point} of the liquid, lies a kelvin or two above the computed temperature, an error of a few percent in the heat decides on which side the reactor ends.  This is why the heat of a new exothermic "
      + "reaction is measured before the reactor is built.",
    formula: String.raw`T_\mathrm{f} = T_0 + \frac{-\Delta H\,n_\mathrm{left}}{C}`,
    where: [
      { sym: "T_\\mathrm{f}", means: "Final temperature after the cooling has failed.", unit: "K" },
      { sym: "T_0", means: "Temperature of the vessel when the cooling fails.", unit: "K" },
      { sym: "\\Delta H", means: "Heat of reaction.", unit: "J/mol" },
      { sym: "n_\\mathrm{left}", means: "Moles that have still to react at that moment.", unit: "mol" },
      { sym: "C", means: "Heat capacity of the liquid in the vessel.", unit: "J/K" },
    ],
    leadsTo: { tool: "process-safety", toolLabel: "Inherent safety", stepTitle: "Cooling failure, accumulation and the MTSR",
      body: "That section asks at which moment the failure is worst and how dosing one reactant keeps the unreacted amount small." },
  },
];

export const HEAT_LIMITS: readonly LessonLimit[] = [
  { id: "no-calorimeter", title: "No calorimeter for the esterification",
    body: "None of the four heats of Example 1 was measured in a calorimeter.  The value from the slope of the equilibrium constant and the two activation energies are quoted as the shipped cases state them, from one paper on the kinetics of this reaction.  "
      + "The page shows that they differ and does not say which is right." },
  { id: "tolerance", title: "What the tolerances are",
    body: "The uncertainties of Example 5 are the tolerances written on the component records, beside a second value of the liquid enthalpy of formation.  For methanol and methyl acetate that value was measured; for ethylene oxide and ethylene glycol it follows from the slope of the {@vapour-pressure|vapor pressure}.  "
      + "The record of acetic acid states none, so the band drawn for the esterification is too narrow rather than too wide." },
  { id: "ideal-liquid", title: "Heats of mixing",
    body: "Every heat of this chapter is that of pure liquids turning into pure liquids.  In a real reactor the substances are mixed, and the heats of mixing of reactants and products add to the heat that a jacket sees.  A reaction calorimeter measures the sum of both, "
      + "which is one more reason why it may disagree with a table." },
  { id: "difference", title: "Carrying a measured heat to another temperature",
    body: "The correction of Example 8 is made at the temperature of the declaration and used at that of the reactor.  This takes the slope with temperature from the engine's heat capacities and corrects the level alone." },
  { id: "fictitious", title: "The batch that loses its cooling",
    body: "The substances of the cooling failure are invented, with a heat of exactly 60 kJ/mol and heat capacities that do not change on reaction.  The case shows the arithmetic of a failure and describes no real chemistry.  Its boiling point is that of the liquid at the "
      + "moment the cooling fails; as the heavy product forms, the boiling point rises." },
];
