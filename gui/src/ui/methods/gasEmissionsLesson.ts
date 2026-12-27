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
  gasEmissionsLesson -- the text of the chapter `gas-emissions` (BACKLOG C206).
  Two gases, the purge of the benzene plant and the solvent gas of the acetone
  plant, are followed to the levels of one EU decision.  Results of runs come
  from gasEmissionsFacts.ts; levels and read values are quoted there.
  tests/gasEmissions.test.ts holds the words to the recorded rows.
\*---------------------------------------------------------------------------*/

import {
  AIR_PER_KG, BEST, BOTH, CO2_PER_KG, DUST, EPA, FREEZE, FUEL, HYDROGEN_MW, LEAN, LEL, LEL_G, LEVELS, LINE, NH3_MOL, NH3_WT, PURGE_BENZENE, QUARTER_G, RICH_KW, RICH_WARM, RISE, TSA, V_REF, WATER_PER_KG,
  burn, clock, cold, f, heat, k, kelvin, left, mustDestroy, perFifty, reaches, recovered, sci, selfSustaining, together, unburned, vessel, wash,
} from "./gasEmissionsFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const GAS_TITLE = "Gas emissions: recover, burn, wash or filter";

const two = burn(2.5), need = f(100 * mustDestroy(two.dry), 3), needFurnace = f(100 * mustDestroy(V_REF), 3), at253 = cold(253), at193 = cold(193);

export const GAS_OPENING = "A plant that makes benzene lets a gas out all day long: methane, with ninety kilograms of benzene in it every hour.  A plant that makes acetone sends out hydrogen that carries four hundred and sixty kilograms of acetone.  "
  + "The gas in the stack may hold about one milligram of benzene in each cubic meter of dry, cold gas.  Which step takes each gas there, what does each kilogram cost, and what new stream does the step leave behind?";

export const EMISSION_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Product, fuel or waste?",
    body: "Milk that boils over is a loss, a mess and a smell, in that order.  A gas that leaves a plant deserves the same three questions.  Is it a product that got away?  Is it a fuel?  Only what is neither is a waste.\n\n"
      + "The European decision for the chemical sector ranks the answers in this order.  First recover what can be used again.  If that is not possible and the gas burns well, burn it where its heat is wanted.  Then clean what is left, down to a level in milligrams.\n\n"
      + "The figure shows three gases of the plants among the tutorials, each as a bar of one kilogram.  Look at the largest piece of each bar.  "
      + `The first gas is ${f(100 * NH3_MOL, 0)} mole percent ammonia.  It is the product, and it goes back through a compressor.  The second is hydrogen with a solvent, and the solvent is most of its mass.  It can be condensed.  The third is methane with a little benzene.  Taking those ${f(PURGE_BENZENE, 0)} kg/h out would need a plant of its own, and together the two burn well.\n\n`
      + "None of the three begins with a scrubber or a filter.  The bars show the steady streams only.  A real list also counts leaks at flanges, tanks that breathe when the sun warms them, and the hours of start-up.",
    leadsTo: { tool: "effluent-treatment", toolLabel: "Liquid effluents", stepTitle: "The first step is not a treatment",
      body: "The same order, for a water with four percent of product in it.  That chapter follows it from the plant to the river." },
  },
  {
    n: 2,
    title: "A milligram in which cubic meter?",
    defines: [
      { id: "normal-cubic-meter", name: "Normal cubic meter", terms: ["normal cubic meter", "normal cubic meters"] },
      { id: "reference-oxygen", name: "Reference oxygen level", terms: ["reference oxygen level", "reference oxygen"] },
      { id: "air-ratio", name: "Air ratio", terms: ["air ratio"] },
    ],
    body: "Stir a spoon of salt into one glass of water, and another spoon into three.  The taste is different and the salt is the same.  A chimney can play the same trick with air.\n\n"
      + "A gas adds two tricks of its own.  It swells when it is hot, and it carries water that condenses in the instrument.  So its concentration is counted in the normal cubic meter: the gas brought to 0 °C and one atmosphere, with the water vapor taken out.  One kilomole of any such gas fills 22.414 of them.\n\n"
      + "Air is caught by its oxygen.  Take 100 moles of dry flue gas with no oxygen left and add 100 moles of air.  The mixture holds 21 moles of oxygen in 200, or 10.5 %.  The pollutant is now half as concentrated.  The oxygen reading tells how much air came in, and the dilution can be undone.  "
      + "The level to which it is undone is the reference oxygen level: 3 % for a process furnace in the European decision.\n\n"
      + "The figure does this with the purge of the benzene plant, burned with more and more air.  The amount of air is given as the air ratio, the air supplied over the air that is just enough.  Follow the first curve.  It falls, and nothing has been removed: the same "
      + `${f(1000 * left(2.5).benzene, 0)} grams of benzene leave every hour.  Then follow the second.  Corrected to 3 % of oxygen, all the runs give one number.\n\n`
      + "The rule: correct before comparing.  The rule has an exception, and it matters here.  The decision corrects process furnaces and heaters, in which the flame heats something through a wall.  For every other source, a thermal oxidizer included, the reading counts as it stands.  What holds dilution back there is the count of kilograms: the same decision asks that vents are not diluted when they are joined, and it frees only very small flows from the levels.",
    derivation: [
      { step: "Dry flue gas from just enough air has the volume \\(V_0\\) and no oxygen.  Extra air \\(A\\) adds its whole volume, and 21 % of it is oxygen.", eq: String.raw`O = 21\, \frac{A}{V_0 + A}` },
      { step: "Solve for the volume.", eq: String.raw`V_0 + A = V_0\, \frac{21}{21 - O}` },
      { step: "The mass of pollutant stays, so its concentration goes as one over the volume.  Write that for the measured gas and for the reference, and divide.", eq: String.raw`\frac{c_\mathrm{ref}}{c} = \frac{21 - O_\mathrm{ref}}{21 - O}` },
    ],
    formula: String.raw`c_\mathrm{ref} = c\, \frac{21 - O_\mathrm{ref}}{21 - O}`,
    where: [
      { sym: "c", means: "Concentration in the dry gas as measured.", unit: "mg/Nm3" },
      { sym: "c_\\mathrm{ref}", means: "Concentration the same gas would have at the reference oxygen level.", unit: "mg/Nm3" },
      { sym: "O", means: "Oxygen measured in the dry gas.", unit: "vol %" },
      { sym: "O_\\mathrm{ref}", means: "Reference oxygen level.", unit: "vol %" },
      { sym: "V_0", means: "Dry flue gas made with just enough air.", unit: "Nm3/h" },
      { sym: "A", means: "Air beyond what is just enough.", unit: "Nm3/h" },
    ],
    leadsTo: { tool: "effluent-treatment", toolLabel: "Liquid effluents", stepTitle: "A limit counts milligrams, a river counts kilograms",
      body: "How a level becomes an efficiency, and why dilution leaves the load as it was." },
    note: "The formula fails when the oxygen comes close to 21 %, because its denominator goes to zero, and when the burner is fed with enriched air.  The decision names both cases.",
  },
  {
    n: 3,
    title: "How much must the flame destroy?",
    body: "Begin with the question that a permit asks.  Suppose that everything burns except the benzene.  How much of it would the stack hold, and what part must the flame destroy?  The answer depends on where the purge is burned.\n\n"
      + `In an oxidizer of its own, the reading counts as it stands.  With 2.5 times the air the gas would hold about ${k(unburned(two.dry), 3)} mg in each {@normal-cubic-meter|normal cubic meter}.  The upper level is ${LEVELS.benzene[1]}.  So the flame must destroy ${need} % of the benzene.  Out of eighteen hundred molecules, one may escape.\n\n`
      + `In a furnace, as fuel, the reading is corrected to 3 % of oxygen.  Extra air no longer counts, and the same benzene stands at ${k(unburned(V_REF), 3)} mg.  Now the flame must destroy ${needFurnace} %, and one molecule in four thousand may escape.  It is the same gas and the same level, with two demands.\n\n`
      + "Can a flame do that?  Destruction is a reaction and needs its three things: a high temperature, enough time, and every molecule mixed with oxygen.  A manual of the US Environmental Protection Agency quotes a calculated temperature for this case: "
      + `99.99 % of benzene in one second at ${k(kelvin(EPA.benzeneF), 4)} K.  From tests in the field it promises less: ${EPA.fieldPercent} % at ${k(kelvin(EPA.fieldF), 4)} K and ${EPA.fieldS} s, because mixing is never perfect.  The answer for one oxidizer comes from a measurement in its own stack.\n\n`
      + "What a balance does give is everything around the flame.  In the figure, look first at the temperature.  More air makes the flame colder, because the same heat warms more gas.  Then look at the flow of gas.  It climbs without end, and every cubic meter has to be moved, heated and measured.  "
      + "A chemical equilibrium supplies these two curves.  It also says that no benzene is left, and that must not be believed: equilibrium knows where a reaction ends and nothing about how long it takes.\n\n"
      + `Each kilogram of purge takes ${f(AIR_PER_KG, 0)} kg of air and makes ${f(CO2_PER_KG, 2)} kg of carbon dioxide.  In return it gives heat.  A furnace at 3 % oxygen, with its gas cooled to 150 °C, takes ${f(heat(1.15, 423.15) / 1000, 1)} MW from the purge.  With 2.5 times the air it is ${f(heat(2.5, 423.15) / 1000, 1)} MW.\n\n`
      + "The rule: a gas that burns is a fuel, so burn it where its heat is wanted.  The exception is what the fuel carries.  Chlorine leaves the flame as hydrogen chloride and sulfur as sulfur dioxide, and either one asks for a wash behind the fire.",
    formula: String.raw`\begin{gathered} c_0 = \frac{\dot m}{\dot V} \\[2ex] \eta = 1 - \frac{c_\mathrm{level}}{c_0} \end{gathered}`,
    where: [
      { sym: "c_0", means: "Concentration in the stack if none of the benzene were destroyed.", unit: "mg/Nm3" },
      { sym: "\\dot m", means: "Benzene that enters the flame.", unit: "mg/h" },
      { sym: "\\dot V", means: "Dry gas in which the level is read: as it leaves for an oxidizer, at 3 % of oxygen for a furnace.", unit: "Nm3/h" },
      { sym: "\\eta", means: "Part of the benzene that has to be destroyed.", unit: "-" },
      { sym: "c_\\mathrm{level}", means: "Concentration allowed in the stack.", unit: "mg/Nm3" },
    ],
    leadsTo: { tool: "utilities-heat-quality", toolLabel: "Heating and cooling utilities", stepTitle: "Carnot factor of heat",
      body: "Twenty megawatts at 1300 K are worth more than twenty at 450 K.  That section says how much more." },
    note: "In the engine: the temperature and the gas come from a `gibbsReactor` with `mode adiabatic`.  The benzene of the previous figure comes from a `conversionReactor`, in which 99.99 % is a number typed into the case.  That much would pass in both.",
  },
  {
    n: 4,
    title: "A weak gas burns bought fuel",
    body: "A damp log does not burn by itself.  It has to be kept in someone else's fire.  Most vents are like that: a lot of air with a gram of solvent in each cubic meter.\n\n"
      + `Air with acetone warms by about ${f(RISE, 0)} K for each gram per cubic meter that burns in it.  An oxidizer works near ${k(1073.15, 3)} K, some 775 K above the room.  One gram gives a small part of that, and bought gas gives the rest.  At 1 g/Nm³, every kilogram of acetone destroyed takes ${f(FUEL.perKg, 0)} kg of methane and sends about ${f(FUEL.co2PerKg, 0)} kg of carbon dioxide up the stack.\n\n`
      + "The figure gives the heat that has to be bought.  Follow the upper line to the right.  It falls, because the solvent pays more and more of the bill, and it reaches zero at "
      + `${f(selfSustaining(), 0)} g/Nm³.  The other two lines belong to an oxidizer with an exchanger, in which the hot gas warms the cold.  When 95 % of the heat comes back, ${f(selfSustaining(0.95), 0)} g/Nm³ are enough.\n\n`
      + "So there are two ways out: return the heat, or make the gas stronger.  A bed of adsorbent does the second.  It fills up from a large weak gas and is emptied into a small one, and what it takes each time is its {@working-capacity|working capacity}.  In a recorded run a bed takes a gas with "
      + `${f(100 * TSA.feed.co2, 0)} % of carbon dioxide and gives it back with ${f(100 * TSA.rich.co2, 1)} %, in a ninth of the volume.  Nothing has been destroyed, and the air that has to be warmed is nine times less.  A bed for a solvent has a factor of its own, and emptying it takes heat.  The decision names this step for gases below about ${LEVELS.preconcentrate} g/Nm³.\n\n`
      + `Can it be made as strong as one likes?  No.  Acetone in air burns from ${LEL} % by volume, which is ${f(LEL_G, 0)} g/Nm³.  A gas as strong as that can explode in its duct.  The same manual says that vents are generally kept below a quarter of that limit, here ${f(QUARTER_G, 0)} g/Nm³.  In the figure this is the shaded side.  The upper line reaches zero inside it.  So a vent of acetone in air that stays below that quarter always needs an exchanger or bought fuel.`,
    derivation: [
      { step: "The bought heat is what the gas needs, less what the exchanger returns, less what the solvent gives.", eq: String.raw`Q = Q_\mathrm{gas} \left(1 - r\right) - b\, c` },
      { step: "The vent keeps itself hot when nothing has to be bought.  Set \\(Q\\) to zero and solve for the strength." },
    ],
    formula: String.raw`c_\mathrm{self} = \frac{Q_\mathrm{gas}}{b} \left(1 - r\right)`,
    where: [
      { sym: "Q", means: "Heat that has to be bought.", unit: "kW" },
      { sym: "Q_\\mathrm{gas}", means: "Heat that warms the clean gas to the temperature of the oxidizer.", unit: "kW" },
      { sym: "r", means: "Part of that heat returned by an exchanger.", unit: "-" },
      { sym: "b", means: "Heat from the solvent for each gram per cubic meter.", unit: "kW per g/Nm3" },
      { sym: "c", means: "Solvent in the vent.", unit: "g/Nm3" },
      { sym: "c_\\mathrm{self}", means: "Strength at which the vent keeps itself hot.", unit: "g/Nm3" },
    ],
    leadsTo: { tool: "process-safety", toolLabel: "Inherent safety", stepTitle: "The inherently safer principles",
      body: "A weaker gas makes a fire in the duct less likely.  It does not replace the alarm: an average of one gram per cubic meter can hide a short burst above the limit.  That section gives the principles behind this kind of choice." },
  },
  {
    n: 5,
    title: "Nitrogen oxides: a ceiling and a clock",
    defines: [{ id: "thermal-nox", name: "Thermal nitrogen oxide", terms: ["thermal nitrogen oxide", "thermal nitrogen oxides"] }],
    body: "The air that burns the purge is four fifths nitrogen.  In a very hot gas a little of it joins with oxygen.  This is the thermal nitrogen oxide, and it is made by the treatment itself: the purge had none.\n\n"
      + "Two different questions hide here.  How much would there be, if the gas stayed at one temperature for ever?  And how much does form in the second it spends in the oxidizer?  Think of a tank under a dripping tap.  The rim is the most it can hold, and the drip decides what is in it when somebody looks.\n\n"
      + "The figure draws both.  The upper curve is the ceiling at each temperature, from an {@equilibrium-constant|equilibrium constant}.  The points below are what a hot gas has made after one second and after ten, from a mechanism of elementary reactions.  Look at the left side, near the temperature of an oxidizer.  "
      + `At ${clock(1300).t} K the ceiling stands at ${k(clock(1300).top, 3)} ppm and one second makes almost nothing.  Now look at the right.  At ${k(clock(2125).t, 4)} K one second is enough for ${f(100 * clock(2125).s1 / clock(2125).top, 0)} % of the ceiling.  Every 50 K more makes the drip faster, ${f(perFifty(1300, 1400), 1)} times at the cold end and ${f(perFifty(1950, 2125), 0)} times at the hot end.\n\n`
      + `The ceiling holds for one temperature only.  A gas that is cooled in an instant keeps the oxide it made while it was hot.  One second at ${k(clock(2125).t, 4)} K makes ${k(clock(2125).s1, 2)} ppm.  Cooled at once to ${k(clock(1300).t, 4)} K it still holds them, ${f(clock(2125).s1 / clock(1300).top, 0)} times the ceiling there.\n\n`
      + "So the rule is short: keep the gas from getting very hot, and keep the hot time short.  The rule has two exceptions.  A flame has a hot front, whatever the average of the gas behind it.  And nitrogen that arrives inside the fuel, as in ammonia or aniline, burns to nitrogen oxide without great heat.\n\n"
      + `What does the oxidizer of this purge send out?  This page cannot say.  Equilibrium at the temperature of its burned gas, ${k(two.t, 4)} K, is ${k(two.nox, 3)} mg/Nm³ at 2.5 times the air, and the decision allows up to ${LEVELS.noxOxidizer[1]}.  But the front of the flame is hotter than that gas, so ${k(two.nox, 3)} is no upper limit for a burner.  The burner decides, and the stack is measured.`,
    formula: String.raw`\begin{gathered} K = \exp\!\left(-\frac{\Delta G^\circ}{R T}\right) \\[1ex] y_\mathrm{NO} = K \sqrt{y_\mathrm{N_2}\, y_\mathrm{O_2}} \end{gathered}`,
    where: [
      { sym: "K", means: "Equilibrium constant of ½ N₂ + ½ O₂ ⇌ NO.", unit: "-" },
      { sym: "\\Delta G^\\circ", means: "Standard Gibbs energy of that reaction.", unit: "J/mol" },
      { sym: "R", means: "Gas constant, 8.314.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature of the gas.", unit: "K" },
      { sym: "y_\\mathrm{NO}, y_\\mathrm{N_2}, y_\\mathrm{O_2}", means: "Mole fractions in the wet gas.", unit: "-" },
    ],
    leadsTo: { tool: "stiff-chemistry", toolLabel: "Stiff chemical kinetics", stepTitle: "Stiffness and the stability function",
      body: "Reactions that take a microsecond beside others that take an hour.  That section shows how a solver lives with both." },
  },
  {
    n: 6,
    title: "Ammonia takes the oxide out, in a narrow window",
    defines: [{ id: "ammonia-slip", name: "Ammonia slip", terms: ["ammonia slip"] }],
    body: "Bread bakes at 200 °C.  At 100 it stays dough and at 400 it is coal.  Some reactions are as picky.  Ammonia sprayed into a hot flue gas turns nitrogen oxide into nitrogen and water, without a catalyst, and it does so in a small range of temperatures.\n\n"
      + "The figure shows fourteen vessels that hold the same gas for a tenth of a second, each at its own temperature.  Three colder ones are not drawn, because nothing happened in them.  Follow the oxides first.  They fall steeply, reach a minimum and climb again, past the value they started from.  "
      + "Up there the ammonia itself burns, and it burns to nitrogen oxide.\n\n"
      + `Now follow the ammonia.  At ${BEST.t} K, where the oxides are lowest, a large part of it is still there.  It would leave through the stack, and it is called ammonia slip.  The best removal is not the best stack.  Fifty kelvin hotter the oxides are higher, and the ammonia is gone.\n\n`
      + `The decision puts its window between ${LEVELS.windowC[0]} and ${k(LEVELS.windowC[1], 4)} °C, which is 1073 to 1273 K.  It allows ${LEVELS.slip[1]} mg/Nm³ of slip, and ${LEVELS.noxOxidizer[1]} of oxides behind a thermal oxidizer.  The figure draws both limits.  Only two of the fourteen vessels meet both, at ${BOTH[0]!.t} and ${BOTH[1]!.t} K, just past the hot end.\n\n`
      + `The rule: meet both limits first, and then choose the least oxide or the least cost.  Adding the two gases would mislead.  At 1250 K they make ${f(together(1250), 1)} mg/Nm³ together and at 1275 K ${f(together(1275), 1)}, yet the smaller sum breaks the limit for ammonia.\n\n`
      + "Both sides of the window cost.  On a cold day the ammonia leaves unused.  On a hot one it makes what it was bought to remove.  With a catalyst the window lies far lower, between 200 and 450 °C in the same decision.",
    leadsTo: { tool: "methane-assembly", toolLabel: "Assembly of a methane mechanism", stepTitle: "Rate constant of an elementary reaction",
      body: "These vessels run on a list of elementary reactions.  That section shows what one line of such a list means." },
  },
  {
    n: 7,
    title: "Condense the solvent: the last percent is the coldest",
    body: "Warm breath fogs a cold window.  The colder the glass, the more water stays on it, and some always leaves with the breath.  A condenser does the same with acetone.  The gas leaves saturated at its coldest wall, and the {@vapour-pressure|vapor pressure} there is what remains.\n\n"
      + `The gas of the acetone plant is cooled at its own pressure of 2.63 bar.  At 293 K, with cooling a little below room temperature, ${f(100 * cold(293).back, 0)} % of the acetone is liquid.  At 253 K it is ${f(100 * at253.back, 1)} %.  At 193 K it is ${f(100 * at193.back, 2)} %, and the gas still carries ${f(at193.carbon, 0)} mg of carbon in each normal cubic meter.  The level is ${LEVELS.tvoc[1]}.\n\n`
      + "In the figure the axis goes up by factors of ten.  Look at the slope: every ten kelvin remove about half of what is left.  Then compare the three lines.  Pressure divides what is left by the same factor by which it grows.  Last, carry the middle line on until it meets the level.  "
      + `It does so near ${f(reaches(LEVELS.tvoc[1]), 0)} K, and acetone itself freezes at ${f(FREEZE, 0)} K.\n\n`
      + "The shaded side, below 273 K, carries a warning.  The gas brings water, and water freezes there.  The runs say nothing about ice: they keep the water liquid, dissolved in seven times as much acetone.  Example 8 finds that this is just possible.  A wall on which more water than acetone condenses can grow ice.  The ice holds back the heat and closes the passage, so the gas is dried first, or two condensers take turns.\n\n"
      + `The rule for this gas and this level: condense to recover, and let another step finish.  A level of a few thousand milligrams would be met by cold alone.  The first cold wall gives back ${f(recovered(cold(293)), 0)} kg/h for ${f(cold(293).kW, 0)} kW.  What leaves the last one is hydrogen with a little acetone.  That is a fuel again, worth about ${f(HYDROGEN_MW, 1)} MW.`,
    formula: String.raw`W_\mathrm{min} = Q_\mathrm{c} \left(\frac{T_0}{T} - 1\right)`,
    where: [
      { sym: "W_\\mathrm{min}", means: "Least work of a refrigerator that takes all the heat away at the one temperature \\(T\\).", unit: "kW" },
      { sym: "Q_\\mathrm{c}", means: "Heat taken from the gas.", unit: "kW" },
      { sym: "T_0", means: "Temperature of the surroundings, 298 K.", unit: "K" },
      { sym: "T", means: "Temperature of the condenser.", unit: "K" },
    ],
    note: "Cooling in steps needs less work, because part of the heat then leaves at a warmer wall.",
    leadsTo: { tool: "condensing-through-air", toolLabel: "Condensing through air", stepTitle: "What one per cent of air costs",
      body: "Here four fifths of the gas is hydrogen that never condenses.  That section shows what such a gas does to the size of a condenser." },
  },
  {
    n: 8,
    title: "Wash it: every meter leaves an eighth",
    body: "Rain cleans the air of ammonia because water likes it so much.  A tower full of metal rings does the same: water runs down over them, the gas climbs through, and each meter of height takes out the same share of what arrives.\n\n"
      + `That is why the figure is a straight line on an axis of factors.  Each meter leaves between a seventh and an eighth.  The gas arrives with ${k(wash(4).in, 3)} mg/Nm³, much like the air that leaves the ammonia stripper of the sister chapter.  Four meters bring it to ${f(wash(4).mg, 0)}.  The level lies between ${LEVELS.nh3[0]} and ${LEVELS.nh3[1]}.  `
      + `So ${f(100 * (1 - wash(4).mg / wash(4).in), 2)} % removed is not enough, and a fifth meter is.  Look at the single point under the line: more water does the work of more height.\n\n`
      + "The slope belongs to the {@transfer-unit|transfer unit}.  The water that comes down already holds some ammonia, and that makes each meter a little weaker than the unit alone would say.\n\n"
      + `The rule: a very soluble gas, water and enough height.  The exception is what the water becomes.  Every kilogram of ammonia now sits in ${f(WATER_PER_KG, 0)} kg of water, at ${f(100 * NH3_WT, 1)} %.  That is a liquid effluent.  Strip it with air and the ammonia is back in the gas.  The two towers together make a circle.  It opens only if the ammonia is used somewhere, or if an acid turns it into a salt that can be sold.`,
    formula: String.raw`c = c_1\, s^{-(z - z_1)/\ell}`,
    where: [
      { sym: "c", means: "Ammonia in the gas that leaves.", unit: "mg/Nm3" },
      { sym: "c_1", means: "The same for a bed of height \\(z_1\\).", unit: "mg/Nm3" },
      { sym: "s", means: "Factor by which each meter of bed divides what is left.", unit: "-" },
      { sym: "z", means: "Height of the packed bed.", unit: "m" },
      { sym: "z_1", means: "Height of a bed whose outlet is known.", unit: "m" },
      { sym: "\\ell", means: "Height for which \\(s\\) is counted, 1 m.", unit: "m" },
    ],
    leadsTo: { tool: "reactive-absorption", toolLabel: "Reactive absorption", stepTitle: "One tower, two liquids",
      body: "A gas that water hardly takes needs a liquid that reacts with it.  That section puts the two in the same tower." },
  },
  {
    n: 9,
    title: "Dust, and the decision for each gas",
    body: `Dust comes last, with one lesson.  A {@bag-filter|bag filter} takes ${f(100 * DUST.baghouse.efficiency, 2)} % of a dusty gas, and that sounds perfect.  The gas brought ${k(DUST.baghouse.in, 4)} mg/Nm³, so about ${f(DUST.baghouse.out, 0)} are left.  The level is ${LEVELS.dust[1]}.  A {@gas-cyclone|cyclone} in front takes the coarse part and leaves ${k(DUST.cyclone.out, 3)}.  A percentage means nothing until the inlet is known.\n\n`
      + `Now the decisions.  The purge of the benzene plant goes to a furnace as fuel, and there ${needFurnace} % of its benzene must be destroyed.  The acetone gas goes to a condenser at 253 K, and the hydrogen that remains goes to the same furnace.  Air with ammonia is washed with water, and the water goes back to where ammonia is wanted.\n\n`
      + "The drawing shows the first two trains.  Look at the arrows that point down.  Each step leaves something behind: carbon dioxide and oxides of nitrogen, a cold liquid to be separated, water.  No step makes a substance vanish.  Fire comes nearest, and it pays with carbon dioxide.\n\n"
      + "One number of the table stays open on purpose.  Neither curve of the section on nitrogen oxides is the emission of a burner, and a table that printed a value would be guessing.  The destruction of benzene is open as well: the balance says what is needed, and a measurement says whether it is reached.\n\n"
      + "What still leaves, leaves through the stack.  From there the wind takes over.",
    leadsTo: { tool: "stack-dispersion", toolLabel: "Stack height", stepTitle: "Least stack height for a limit value",
      body: "The levels here are for the gas inside the stack.  That section finds what a person at the ground breathes." },
  },
];

export const GAS_LIMITS: readonly LessonLimit[] = [
  { id: "destruction", title: "The destruction of benzene is declared",
    body: "The 99.99 % of the runs with a residue of benzene is a number typed into them.  The burning of benzene is a race between rates and time, and the runs carry only an end point.  The page gives the destruction that a level asks for.  Whether an oxidizer reaches it is measured." },
  { id: "equilibrium", title: "Flames by equilibrium",
    body: "Temperatures and gas flows come from an adiabatic equilibrium with all feeds at 25 °C.  The heat capacities hold up to 1500 K, so the page starts at twice the air needed.  The furnace at 3 % oxygen is given as heat only, for gas that has already been cooled." },
  { id: "oxides", title: "Two references for the oxides, not two bounds",
    body: "The clock runs on lean burned hydrogen in air at a constant temperature, with no radicals at the start.  The gas of the purge holds carbon dioxide and less water.  The oxide made in the flame front, and that from nitrogen in the fuel, are left out, so a real burner can lie above both curves." },
  { id: "window", title: "The window of one experiment",
    body: "The seventeen vessels have the conditions of a published flow reactor: helium, a tenth of a second, 225 ppm of oxide and twice as much ammonia.  They hold less than one part in a thousand of water, so their wet and dry readings agree.  In a real flue gas the water has to be taken out first, the window moves with time, water and carbon monoxide, and the ammonia is never perfectly mixed." },
  { id: "ice", title: "Cold gas without ice",
    body: "The condenser is a single equilibrium between gas and liquid.  Ice, fog and the wall of a tube are outside it.  Vapor pressures are carried below the range of their fits, so the coldest points show a direction more than a value." },
  { id: "left-out", title: "Steps left aside",
    body: "Catalytic oxidizers, catalysts for ammonia, biofilters, flares, carbon beds for solvents and smells are not treated.  The filter's efficiency rests on typical constants of a cloth.  Costs are given in kilograms and kilowatts, without prices." },
  { id: "one-decision", title: "One text of levels",
    body: "The levels are ranges of one European decision, with more footnotes than are quoted here.  A permit is written for one plant, and it may ask for less." },
];

export function gasQuiz(): QuizQuestion[] {
  const a = left(2), b = left(4);
  return [
    { id: "gas-dilution", steps: [2], origins: ["engine", "page"],
      q: "The air to an oxidizer is doubled, and the same part of the benzene is destroyed. What happens to the benzene in the stack?",
      options: ["fewer grams per hour leave", "nothing changes at all", "fewer milligrams per cubic meter, and the same grams per hour", "more grams per hour leave"], correct: 2,
      feedback: `From an air ratio of 2 to one of 4 the reading falls from ${f(a.mg, 2)} to ${f(b.mg, 2)} mg/Nm³, with 99.99 % destroyed by declaration in both.  The flow stays at ${f(1000 * a.benzene, 0)} g/h.`,
      hint: "Think of the spoon of salt.", hintStep: 2 },
    { id: "gas-reference", steps: [2], origins: ["page"],
      q: "Why does a level for a furnace name a percentage of oxygen?",
      options: ["to undo the dilution by air", "to count the fuel that did not burn", "to turn a wet gas into a dry one", "to make sure that the flame gets enough air"], correct: 0,
      feedback: "The oxygen shows how much air came in after the fuel had what it needed.  Taking the water out is another step, and it comes before this one.",
      hint: "One hundred moles of flue gas and one hundred of air.", hintStep: 2 },
    { id: "gas-ceiling", steps: [5], origins: ["engine"],
      q: `Equilibrium puts ${k(two.noPpm, 3)} ppm of nitrogen oxide in a gas held at ${k(two.t, 4)} K. How much does the heat of that gas alone make in one second?`,
      options: [`${k(two.noPpm, 3)} ppm`, "more than that", "half of it", "almost none"], correct: 3,
      feedback: `At 1300 K the clock gives ${sci(clock(1300).s1, 1)} ppm in one second.  A ceiling is not a rate.  The front of a flame is hotter and can make much more.`,
      hint: "The rim of the tank and the dripping tap.", hintStep: 5 },
    { id: "gas-hot-ammonia", steps: [6], origins: ["engine"],
      q: "Ammonia is sprayed into a flue gas 200 K hotter than the best temperature. What does it do?",
      options: ["it removes even more oxide, because reactions speed up", "it burns, and part of it becomes nitrogen oxide", "it leaves unused through the stack", "it freezes"], correct: 1,
      feedback: `Above 1400 K the oxides end higher than they began: ${f(vessel(1500).nox, 0)} ppm at 1500 K, from ${f(vessel(1100).nox, 0)}.  Unused ammonia is the trouble of the cold side.`,
      hint: "What is left of the bread at 400 °C?", hintStep: 6 },
    { id: "gas-condenser", steps: [7], origins: ["engine", "page"],
      q: `A condenser at 253 K takes ${f(100 * at253.back, 0)} % of the acetone out of the gas. Does what is left meet the level of ${LEVELS.tvoc[1]} mg of carbon per normal cubic meter?`,
      options: ["yes, 95 % is always enough", "yes, a cold gas is clean", `no, it is about ${k(at253.carbon / LEVELS.tvoc[1], 1)} times too much`, "no, it is just above it"], correct: 2,
      feedback: `${k(at253.carbon, 3)} mg/Nm³ are left.  The decision does mention ${LEVELS.recoveryAbatement} %, as one of two conditions for a level of ${LEVELS.tvocRecovery} when a solvent is recovered.  It never replaces the level.`,
      hint: "A percentage needs its inlet.", hintStep: 7 },
    { id: "gas-scrubber", steps: [8], origins: ["engine"],
      q: "Where is the ammonia after the scrubber?",
      options: ["in about two tonnes of water per hour", "destroyed", "on the metal rings", "in the gas, but harmless"], correct: 0,
      feedback: `It is in ${f(wash(4).liquidKg / 1000, 1)} t/h of water, at ${f(100 * NH3_WT, 1)} % by mass.  Someone has to use it, or it becomes a liquid effluent.`,
      hint: "Follow the arrow that points down.", hintStep: 8 },
    { id: "gas-lean", steps: [4], origins: ["engine", "page"],
      q: `A large vent of air carries ${LEAN[0]!.g} g/Nm³ of acetone. A bed collects all of it and gives it back in a ninth of the air. What changes for the flame behind the bed?`,
      options: ["nothing: the acetone is the same", "less acetone has to be burned", "it needs no bought fuel any more", "far less air has to be warmed"], correct: 3,
      feedback: `Warming the whole vent takes ${k(LINE.a, 4)} kW, and the small stream takes ${k(RICH_WARM, 3)}.  The acetone pays ${f(LINE.b, 0)} kW in both.  So ${k(RICH_KW, 3)} kW are still to be bought, in the place of ${k(LEAN[0]!.kW, 4)}.  The heat that empties the bed comes on top and is not counted here.`,
      hint: "Who pays for warming the air?", hintStep: 4 },
  ];
}
export const EMISSION_QUIZ: readonly QuizQuestion[] = gasQuiz();
