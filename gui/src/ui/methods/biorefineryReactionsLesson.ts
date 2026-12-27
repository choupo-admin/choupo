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
  biorefineryReactionsLesson -- the text of the chapter `biorefinery-reactions`
  (BACKLOG C215): the key reactions of a biorefinery as ways of taking oxygen out
  of a molecule, tied by one count of electrons.  Heats, yields and equilibrium
  amounts come from biorefineryReactionsFacts.ts; typed numbers are atoms counted
  in a formula.  tests/biorefineryReactions.test.ts holds the words to the rows.
\*---------------------------------------------------------------------------*/

import {
  BAND, CO2_PER_H2, CO2_PER_H2_FIRED, ORGANIC, at, blend, boughtShare, carbonYield, dH, dG, energyYield, f, massYield, pct, perElectron, perKg, route, sp,
} from "./biorefineryReactionsFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

const SUGAR = sp("glucose"), HEXANE = sp("nHexane"), HOT = at(1000, 6, true), COLD = at(400, 6, false), DRY = at(400, 0, true);
const FULL = blend(7), NONE = blend(0);

export const BIOREFINERY_TITLE = "Biorefinery reactions: taking the oxygen out of sugar";

export const BIOREFINERY_OPENING = `A kilogram of dry sugar gives ${f(perKg(SUGAR))} MJ when it burns.  A kilogram of hexane, a light liquid fuel, gives ${f(perKg(HEXANE))} MJ.  The difference is oxygen.  More than half of the mass of sugar is oxygen, and oxygen weighs but does not burn.  `
  + "A biorefinery makes fuels and chemicals from plants, so much of its work is to take oxygen out.  Start from one kilogram of sugar.  How many grams of fuel can it give?  How many of its carbon atoms are still there, how much of its energy, and how much hydrogen has to be bought?";

export const BIOREFINERY_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Oxygen weighs and does not burn",
    defines: [{ id: "higher-heating-value", name: "Higher heating value", terms: ["higher heating value", "higher heating values"] }],
    body: "Put a bag of sugar beside a can of hexane, one kilogram each, and burn both.  The hexane gives three times the heat.  Why?\n\nBurning joins atoms to oxygen.  The carbon and the hydrogen of hexane have all their oxygen still to take.  In sugar each carbon atom already carries one oxygen atom, so a part of the fire is over before the match is lit.  "
      + "That oxygen adds to the mass and gives no heat.\n\nThe higher heating value is the heat released when a substance burns completely at 25 °C, with the CO₂ as a gas and the water as a liquid.  It is the enthalpy of combustion with the sign changed.\n\n"
      + "In the figure each point is one substance.  Go from the lower right to the upper left: with less oxygen there is more heat in a kilogram.  The points form a band and not a line, so oxygen is not the whole story.  Furfural and ethanol hold almost the same share of oxygen, yet ethanol gives more, because it holds more hydrogen.  "
      + "The figure does not say which reaction leads from one point to another.  That needs a different map.",
    formula: String.raw`\mathrm{HHV} = -\Delta H_\mathrm{c} \qquad \nu_{\ce{O2}} = n_\mathrm{C} + \frac{n_\mathrm{H}}{4} - \frac{n_\mathrm{O}}{2}`,
    where: [
      { sym: "\\mathrm{HHV}", means: "Higher heating value of one mole.", unit: "kJ/mol" },
      { sym: "\\Delta H_\\mathrm{c}", means: "Enthalpy of combustion to CO₂ gas and liquid water, pure species at 25 °C.", unit: "kJ/mol" },
      { sym: "\\nu_{\\ce{O2}}", means: "Moles of O₂ that one mole takes to burn.", unit: "-" },
      { sym: "n_\\mathrm{C}, n_\\mathrm{H}, n_\\mathrm{O}", means: "Atoms of carbon, hydrogen and oxygen in the formula.", unit: "-" },
    ],
    leadsTo: { tool: "reaction-enthalpy", toolLabel: "Reaction enthalpy", stepTitle: "Standard reaction enthalpy",
      body: "That section builds an enthalpy of reaction from enthalpies of formation.  Every heat of this chapter is such a sum." },
  },
  {
    n: 2,
    title: "Three exits on one map",
    defines: [{ id: "van-krevelen-diagram", name: "Van Krevelen diagram", terms: ["van Krevelen diagram", "van Krevelen plot"] }],
    body: "Divide a formula by its number of carbon atoms.  Glucose, C₆H₁₂O₆, becomes CH₂O: two hydrogen atoms and one oxygen atom for each carbon.  Every substance is now a point, with oxygen per carbon across and hydrogen per carbon upward.  Fuel chemists call this map the van Krevelen diagram.  The hydrocarbons stand on the left edge, where the oxygen is gone.\n\n"
      + "Oxygen can leave the sugar in three ways, and each has its own direction.\n\nIt can leave as water.  Each oxygen atom then takes two hydrogen atoms along, so the point moves one step to the left and two steps down.  This is dehydration.  Hydrolysis, which splits cellulose into sugar with water, walks the same line the other way.\n\n"
      + "It can leave as water made with hydrogen from outside.  Added hydrogen moves the point straight up.  When the oxygen then leaves with that hydrogen, the two steps together lead straight to the left.\n\n"
      + "It can leave as CO₂.  Now carbon leaves as well.  The sugar splits in two parts, and its point lies on the straight line between them, as on a balance.  CO₂ sits far to the right, at two oxygen atoms per carbon, so the product is pushed away from it, to the upper left.\n\n"
      + "Not every step of a biorefinery moves the point.  Transesterification, which turns fat into biodiesel, cuts a large molecule into smaller ones.  Fat and biodiesel stand almost on the same spot, and all the oxygen is still there.\n\n"
      + "Choose an exit above the figure and follow its arrow from glucose.  A label marks the substances that the arrow meets.  The hollow rings are substances known here by their formula only.  The map shows directions.  It says nothing about speed, or about what a catalyst can do.",
    derivation: [
      { step: "One water taken out of a molecule with \\(n_\\mathrm{C}\\) carbon atoms removes one oxygen and two hydrogen atoms, so the point moves along a line of slope two.", eq: String.raw`\frac{\Delta r_\mathrm{H}}{\Delta r_\mathrm{O}} = \frac{-2/n_\mathrm{C}}{-1/n_\mathrm{C}} = 2` },
      { step: "When the feed splits into a product and CO₂, its oxygen is shared out with the carbon.", eq: String.raw`r_\mathrm{O,F} = Y_\mathrm{C}\, r_\mathrm{O,P} + \left(1 - Y_\mathrm{C}\right) \cdot 2` },
      { step: "The share of the carbon that stays in the product follows.", eq: String.raw`Y_\mathrm{C} = \frac{2 - r_\mathrm{O,F}}{2 - r_\mathrm{O,P}}` },
    ],
    formula: String.raw`r_\mathrm{O} = \frac{n_\mathrm{O}}{n_\mathrm{C}} \quad\; r_\mathrm{H} = \frac{n_\mathrm{H}}{n_\mathrm{C}} \quad\; Y_\mathrm{C} = \frac{2 - r_\mathrm{O,F}}{2 - r_\mathrm{O,P}}`,
    where: [
      { sym: "r_\\mathrm{O}", means: "Oxygen atoms per carbon atom.", unit: "-" },
      { sym: "r_\\mathrm{H}", means: "Hydrogen atoms per carbon atom.", unit: "-" },
      { sym: "\\Delta r_\\mathrm{O}, \\Delta r_\\mathrm{H}", means: "Changes of the two ratios when one water leaves.", unit: "-" },
      { sym: "n_\\mathrm{C}, n_\\mathrm{H}, n_\\mathrm{O}", means: "Atoms of carbon, hydrogen and oxygen in the formula.", unit: "-" },
      { sym: "Y_\\mathrm{C}", means: "Carbon yield: share of the carbon of the feed that ends in the product, here when the rest leaves as CO₂.", unit: "-" },
      { sym: "r_\\mathrm{O,F}, r_\\mathrm{O,P}", means: "Oxygen per carbon in the feed and in the product.", unit: "-" },
    ],
    leadsTo: { tool: "tree-of-chemistry", toolLabel: "Tree of chemistry", stepTitle: "Atom balance of a route",
      body: "That section balances the atoms of whole routes, several of them from biomass." },
  },
  {
    n: 3,
    title: "Count the electrons",
    defines: [{ id: "degree-of-reduction", name: "Degree of reduction", terms: ["degree of reduction", "degrees of reduction"] }],
    body: "Give every molecule a purse.  In it are the electrons that the molecule can still hand to oxygen, until only CO₂ and water are left.  A carbon atom brings four and a hydrogen atom one.  An oxygen atom that is already on board has taken two out.  Glucose has 24, ethanol 12, methane 8.  CO₂ and water have an empty purse.\n\n"
      + "Atoms are conserved, so this count is conserved too: the 24 of a glucose are found again in two ethanols or in three methanes.  When oxygen leaves as water or as CO₂, it leaves with nothing.  All the electrons stay in the product.\n\n"
      + "The degree of reduction is the count divided by the carbon atoms.  Glucose has four.  On the map of the last section the lines of equal degree have slope two, which is the direction of the water arrow.  Taking out water therefore never changes it.  Furfural, acetic acid and even pure carbon have the same four as sugar.  Only the loss of CO₂, or hydrogen from outside, raises it.\n\n"
      + "The second half of the story is measured, not proved.  The heat of combustion follows the electrons.  In the first plot the points stand along one straight line from the origin.  The second plot divides one axis by the other and looks closer.  "
      + `The ${ORGANIC.length} compounds of carbon and hydrogen, with or without oxygen, lie between ${f(BAND.low, 0)} and ${f(BAND.high, 0)} kJ for each mole of electrons.  Hydrogen and CO stand well above, and graphite below.  This band describes the measured values of these substances.  It is no law.  It is narrow enough to foresee an energy yield within about 10 %.`,
    derivation: [
      { step: "One molecule of O₂ takes four electrons, so the count is four times the oxygen needed to burn.", eq: String.raw`\begin{aligned} N_\mathrm{e} &= 4\left(n_\mathrm{C} + \frac{n_\mathrm{H}}{4} - \frac{n_\mathrm{O}}{2}\right) \\ &= 4 n_\mathrm{C} + n_\mathrm{H} - 2 n_\mathrm{O} \end{aligned}` },
      { step: "Divided by the carbon atoms, it is written with the two ratios of the map.", eq: String.raw`\gamma = \frac{N_\mathrm{e}}{n_\mathrm{C}} = 4 + r_\mathrm{H} - 2\, r_\mathrm{O}` },
    ],
    formula: String.raw`\begin{gathered} N_\mathrm{e} = 4 n_\mathrm{C} + n_\mathrm{H} - 2 n_\mathrm{O} \\ \gamma = 4 + r_\mathrm{H} - 2\, r_\mathrm{O} \end{gathered}`,
    where: [
      { sym: "N_\\mathrm{e}", means: "Electrons that one molecule can give to oxygen.", unit: "-" },
      { sym: "\\gamma", means: "Degree of reduction: those electrons per carbon atom.", unit: "-" },
      { sym: "n_\\mathrm{C}, n_\\mathrm{H}, n_\\mathrm{O}", means: "Atoms of carbon, hydrogen and oxygen in the formula.", unit: "-" },
      { sym: "r_\\mathrm{H}, r_\\mathrm{O}", means: "Hydrogen and oxygen atoms per carbon atom.", unit: "-" },
    ],
    leadsTo: { tool: "process-formulation", toolLabel: "Process formulation", stepTitle: "Balances at steady state",
      body: "That section writes the balance of each element.  The electron count is one combination of them." },
  },
  {
    n: 4,
    title: "The energy stays, the mass leaves",
    body: `Yeast turns sugar into ethanol and CO₂.  By mass, about half of the sugar is lost with the CO₂.  Of the heating value, only ${f(100 * (1 - energyYield(route("ethanol"))))} % is lost.  How can that be?\n\n`
      + "The CO₂ carries mass and no electrons.  The ethanol holds all the electrons of the sugar, and each of them is worth nearly as much heat as before.  So the energy yield is simply the ratio of the two values per electron.  It is close to one for almost every route that buys no hydrogen.\n\n"
      + "The small part that leaves is the heat of the reaction.  That the two are equal is Hess's law, an identity that holds for any set of numbers, so the equality tests nothing.\n\n"
      + "The figure compares three yields for each route.  Look at the last bar of each group: it hardly moves, except for pure carbon, whose electrons are worth less.  The other two change a great deal.  The carbon bar is the lever arm of the map.  The mass bar is harder to read, because it also counts the oxygen.\n\n"
      + "Lactic acid is a warning.  Its molecule is half a glucose, so all the mass and all the carbon stay.  But the oxygen is all still there, and a kilogram of the acid holds slightly less energy than a kilogram of sugar.  A perfect {@yield|yield} does not make a fuel.",
    formula: String.raw`Y_\mathrm{E} = \frac{n_\mathrm{P}\, \mathrm{HHV}_\mathrm{P}}{\mathrm{HHV}_\mathrm{F}} = 1 + \frac{\Delta H_\mathrm{r}}{\mathrm{HHV}_\mathrm{F}}`,
    where: [
      { sym: "Y_\\mathrm{E}", means: "Energy yield of a route that buys no hydrogen: heating value of the products over that of the feed.", unit: "-" },
      { sym: "n_\\mathrm{P}", means: "Moles of product per mole of feed.", unit: "-" },
      { sym: "\\mathrm{HHV}_\\mathrm{P}, \\mathrm{HHV}_\\mathrm{F}", means: "Higher heating values of one mole of product and of feed.", unit: "kJ/mol" },
      { sym: "\\Delta H_\\mathrm{r}", means: "Enthalpy of the reaction per mole of feed, pure species at 25 °C; negative when heat leaves.", unit: "kJ/mol" },
    ],
    leadsTo: { tool: "route-screening", toolLabel: "Route screening", stepTitle: "Atom economy",
      body: "That section uses the mass yield at full conversion under its usual name." },
  },
  {
    n: 5,
    title: "How much carbon can stay",
    body: "Hexane needs more electrons per carbon than sugar has.  If none are bought, some carbon has to give up its electrons and leave as CO₂.  How much?\n\nThe count answers without any chemistry.  The product cannot hold more electrons than the feed.  So the largest share of carbon it can keep is the degree of reduction of the feed divided by that of the product.  "
      + "No catalyst and no organism gets past this ceiling, because it follows from the atoms alone.\n\nThe figure draws the ceiling for three feeds.  Find a product by its degree of reduction, go up to the curve of the feed, and read the carbon yield.  The more a product resembles methane, the more carbon it costs.  A fat starts higher than a sugar, so its curve lies higher.\n\n"
      + "To the left of the feed the curve passes 100 %.  This is no mistake.  Succinic acid has fewer electrons per carbon than sugar.  An organism that makes it has electrons to spare, and they can pull in CO₂ from outside.  The acid then holds more carbon than the sugar did.  It is a chemical and a poor fuel.",
    formula: String.raw`Y_\mathrm{C} \le \frac{\gamma_\mathrm{F}}{\gamma_\mathrm{P}}`,
    where: [
      { sym: "Y_\\mathrm{C}", means: "Carbon yield: carbon in the product over carbon in the feed, with no hydrogen from outside.", unit: "-" },
      { sym: "\\gamma_\\mathrm{F}", means: "Degree of reduction of the feed.", unit: "-" },
      { sym: "\\gamma_\\mathrm{P}", means: "Degree of reduction of the product.", unit: "-" },
    ],
  },
  {
    n: 6,
    title: "Buying hydrogen",
    body: "Each molecule of hydrogen brings two electrons.  With enough of them all the carbon can stay, and all the oxygen leaves as water.  This is hydrodeoxygenation.\n\nThe control starts at the right end, with seven molecules of hydrogen for each glucose.  Move it to the left.  In the first plot the carbon yield goes down along a straight line, to the ceiling of the last section.  The second plot shows where the heating value of the hexane comes from.  "
      + `At the right end ${pct(boughtShare(route("hexaneBought")), 0)} % of it was bought as hydrogen.  Part of what was bought turns into heat: an electron enters with ${f(perElectron(sp("H2")), 0)} kJ per mole and is worth ${f(perElectron(HEXANE), 0)} in hexane.  The reactor has to get rid of the difference.\n\n`
      + "A fat is a different customer.  Methyl oleate, the main ingredient of many biodiesels, holds little oxygen.  It needs about a third of the hydrogen of a sugar per kilogram.  If one carbon is allowed to leave as CO₂, half of that is enough.\n\n"
      + `Where does the hydrogen come from?  Most often from methane and steam.  By {@stoichiometric-coefficient|stoichiometry} alone that makes ${f(CO2_PER_H2)} kg of CO₂ for each kilogram of hydrogen.  The hydrogen of one kilogram of sugar then comes with ${f(FULL.h2Grams * CO2_PER_H2, 0)} g of CO₂, and it saves the ${f(NONE.co2, 0)} g that would have left the sugar.  `
      + `The reaction also takes heat.  If methane is burned for it, without any loss, the ${f(CO2_PER_H2)} becomes ${f(CO2_PER_H2_FIRED)} and the ${f(FULL.h2Grams * CO2_PER_H2, 0)} g become ${f(FULL.h2Grams * CO2_PER_H2_FIRED, 0)} g.  Nothing is saved.  And the two are not alike: the plant had taken the first carbon from the air, while the second comes out of the ground.  `
      + "\"More hydrogen, more carbon\" is a good rule only when the hydrogen is not made from a fossil fuel.",
    formula: String.raw`Y_\mathrm{C} = \frac{24 + 2\, n_{\ce{H2}}}{38}`,
    where: [
      { sym: "Y_\\mathrm{C}", means: "Carbon yield from glucose (24 electrons) to hexane (38 electrons); both have six carbon atoms.", unit: "-" },
      { sym: "n_{\\ce{H2}}", means: "Moles of hydrogen bought per mole of glucose, from 0 to 7.", unit: "-" },
    ],
    leadsTo: { tool: "operating-window", toolLabel: "Operating window", stepTitle: "How much heat: beds, tubes and gauze",
      body: "That section shows what a strong release of heat does to the choice of a reactor." },
  },
  {
    n: 7,
    title: "What equilibrium would do",
    body: `The fermentations in the table of Example 7 all run downhill in {@gibbs-energy|Gibbs energy}.  Yeast could go further.  At 25 °C, ethanol and CO₂ give ${f(-dG("ethanolFermentation"), 0)} kJ per mole of glucose, methane and CO₂ ${f(-dG("methaneFermentation"), 0)}, carbon and water ${f(-dG("glucoseChar"), 0)}.  The deepest point is a heap of charcoal in water.\n\n`
      + "Equilibrium forgets the molecule.  It knows only how many atoms of carbon, hydrogen and oxygen there are, and the temperature and pressure.  So the figure starts from the atoms of one glucose and some water.  Wood, straw and sugar with the same atoms would give the same picture.\n\n"
      + `Set the water to 0 with solid carbon allowed and look at the cold side: ${pct(DRY.C / 6, 0)} % of the carbon is solid.  That is charcoal making.  Add water and go to the hot side: hydrogen and CO rule.  That is gasification.  At high pressure methane comes back.\n\n`
      + "Now forbid the solid carbon.  No organism makes graphite, so this is the fair picture of a living tank.  At the cold end the equilibrium is methane and CO₂ in equal parts, the amounts of Buswell's equation for sugar.  The gas of a digester is close to it, because its community of microbes has found the last step that carries free energy.  The community lacks other steps, and the one to charcoal is among them.\n\n"
      + "Yeast stops at ethanol because its enzymes stop there.  The product of a fermentation is decided by the list of steps an organism has, and not by the depth of the valley.",
    formula: String.raw`\begin{gathered} \ce{C6H12O6} \rightarrow 3\,\ce{CH4} + 3\,\ce{CO2} \\ n_{\ce{H2}}^\mathrm{max} = \frac{N_\mathrm{e}}{2} = 12 \end{gathered}`,
    where: [
      { sym: "n_{\\ce{H2}}^\\mathrm{max}", means: "Largest number of moles of hydrogen from one mole of glucose, when every electron ends in hydrogen.", unit: "-" },
      { sym: "N_\\mathrm{e}", means: "Electrons that one glucose can give to oxygen.", unit: "-" },
    ],
    note: "In the engine: the map minimizes the Gibbs energy over water, CO₂, CO, H₂, CH₄ and, when it is allowed, graphite as a separate solid.  The feed is written as 6 CO + 6 H₂ + water, which holds the atoms of one glucose.  Each amount is held to the balances of carbon and hydrogen.",
    leadsTo: { tool: "declared-pathways", toolLabel: "Declared reactions", stepTitle: "Species list and reaction list",
      body: "That section compares a list of species, free to react in every way, with a list of allowed reactions." },
  },
  {
    n: 8,
    title: "Where the numbers come from",
    body: "A heat of reaction is only as good as the heats of formation behind it.  They are of unequal quality, and for some of the most talked-about molecules of the biorefinery there is none here.\n\n"
      + "The figure is the map once more, now with a mark for the quality of the data.  Full circles have a measured or tabulated heat of formation.  The square, methyl oleate, has an estimate built from the groups of its molecule.  The rings have a formula and no more.  "
      + "Look at where the rings are: along the water line, from cellulose to HMF.  The sugar platform that dehydration opens is the part without heats.\n\nThe formula still gives a great deal.  The place on the map, the electron count, the carbon ceiling and the hydrogen bill need no measurement.  "
      + "Only the heat does, and the band of the electrons gives a first guess of it.  Example 8 tries that guess on two acids.",
    note: "In the engine: lactic and succinic acid have a measured heat of formation for the crystal and no {@entropy|entropy}, so the engine gives no Gibbs energy for them, and the reaction runs behind this page need one.  Their heating values are sums by hand, with the CO₂ and the water of the engine.",
  },
  {
    n: 9,
    title: "Four numbers for a decision",
    body: "The four questions of the opening now have an answer for every route: grams of product, share of the carbon, share of the energy, grams of hydrogen.\n\nNo route wins on all four.  Ethanol and methane buy nothing, keep the energy and give the carbon away as a clean stream of CO₂.  Hexane with bought hydrogen keeps the carbon and needs a hydrogen plant.  Hexane without it gives fewer grams, and about the same energy as ethanol.  "
      + "Methane has the lowest mass and nearly the same energy, and it leaves the water by itself.\n\nThe table of the example puts them side by side.  Read it by asking what is scarce.  Where carbon from plants is scarce, hydrogen is worth buying, if it is clean.  Where capital is scarce, a fermenter is hard to beat.\n\n"
      + "These numbers are bounds.  Real wood is not pure sugar: a part of it is lignin.  An organism spends some sugar on itself.  Ethanol comes out in a dilute broth and must be distilled.  And no step converts everything.  A route that fails on the bounds can be dropped at once, and a route that passes has earned a closer look.",
  },
];

export const BIOREFINERY_LIMITS: readonly LessonLimit[] = [
  { id: "pure-species", title: "Pure species at 25 °C",
    body: "Every heat is for pure substances: crystalline sugar, pure liquids, gases at 1 bar.  A fermenter holds a dilute solution, where the heats of dissolving add a few kilojoules per mole.  A calorimeter on a real broth reads another number." },
  { id: "bounds", title: "Bounds, not yields",
    body: "Conversion is complete and there is one product.  Cell mass, by-products, the energy of separation and the rate are left out.  Pure glucose stands for biomass." },
  { id: "estimate", title: "One estimated heat",
    body: "The heat of formation of methyl oleate is a group estimate.  The hydrogen it needs and the carbon it keeps come from formulas and do not depend on it.  Its energy yields do." },
  { id: "band", title: "The band of the electrons",
    body: `The ${f(BAND.low, 0)} to ${f(BAND.high, 0)} kJ per mole of electrons describe the ${ORGANIC.length} compounds drawn here.  Nothing guarantees them for another one, least of all for a small molecule or one with nitrogen or sulfur.` },
  { id: "equilibrium", title: "Ideal gases and graphite",
    body: "The equilibrium maps hold water vapor, H₂, CO, CO₂ and methane as ideal gases, and graphite as the only solid.  Real char is not graphite, and real gasifiers also make tar.  The map at 30 bar shows a direction.  The coldest point is 400 K, above the temperature of any digester." },
  { id: "hydrogen", title: "The CO₂ of hydrogen",
    body: "The count for hydrogen from methane takes the reaction and its heat at 25 °C, with no loss and no steam wasted.  A real plant emits more." },
];

export function biorefineryQuiz(): QuizQuestion[] {
  const eth = route("ethanol"), hex = route("hexaneBought");
  return [
    { id: "biorefinery-energy", steps: [4], origins: ["engine", "page"],
      q: `The ethanol from a fermentation weighs ${pct(massYield(eth), 0)} % of the sugar.  How much of the heating value of the sugar does it hold?`,
      options: [`${pct(massYield(eth), 0)} %, like the mass`, `${pct(carbonYield(eth), 0)} %, like the carbon`, `about ${pct(energyYield(eth), 0)} %`, "more than 100 %, because ethanol is the better fuel"], correct: 2,
      feedback: `The CO₂ takes mass and carbon away, but no electrons.  What left is the heat of the fermentation, ${f(-dH("ethanolFermentation"))} kJ per mole of glucose.`,
      hint: "Ask how many electrons left with the CO₂.", hintStep: 4 },
    { id: "biorefinery-dehydration", steps: [3], origins: ["page"],
      q: "Water is taken out of a sugar.  What happens to the electrons per carbon atom?",
      options: ["they stay the same", "they rise, because the product burns better per kilogram", "they fall, because hydrogen has left", "it depends on the number of waters"], correct: 0,
      feedback: "Water carries no electrons and no carbon.  Per kilogram the product does burn better, because it has become lighter.",
      hint: "Compare the slope of the water arrow with the lines of equal degree of reduction.", hintStep: 3 },
    { id: "biorefinery-methane", steps: [2, 5], origins: ["page"],
      q: "What is the largest share of the carbon of glucose that can end in methane, with no hydrogen from outside?",
      options: ["100 %, because all the gas is biogas", `${pct(massYield(route("methane")), 0)} %`, "67 %", "50 %"], correct: 3,
      feedback: `Glucose has four electrons per carbon and methane eight.  The ${pct(massYield(route("methane")), 0)} % is the mass yield.`,
      hint: "Divide the two degrees of reduction.", hintStep: 5 },
    { id: "biorefinery-no-oxygen", steps: [2], origins: ["page"],
      q: "Which of these steps takes no oxygen out of the molecule?",
      options: ["decarboxylation of a fatty acid", "transesterification of a fat into biodiesel", "dehydration of ethanol", "fermentation of sugar to ethanol"], correct: 1,
      feedback: "It cuts a large molecule into smaller ones.  Fat and ester have the same oxygen per carbon and almost the same hydrogen.  That is why diesel fuel made this way still holds oxygen.",
      hint: "Look for two substances that share one place on the map.", hintStep: 2 },
    { id: "biorefinery-hydrogen-share", steps: [6], origins: ["engine", "page"],
      q: "Hexane is made from glucose with seven molecules of hydrogen.  Which share of its heating value came with the hydrogen?",
      options: [`about ${pct(boughtShare(hex), 0)} %`, `about ${f(100 * HEXANE.H * sp("H2").M / 2 / HEXANE.M, 0)} %, the share of hydrogen in its mass`, "none, hydrogen only removes the oxygen", "all of it"], correct: 0,
      feedback: `The hydrogen brings 14 of the 38 electrons, and in hydrogen each is worth more.  Seven moles hold ${f(7 * sp("H2").hhv, 0)} kJ and the hexane ${f(HEXANE.hhv, 0)}.`,
      hint: "Compare seven times the heating value of hydrogen with that of hexane.", hintStep: 6 },
    { id: "biorefinery-equilibrium", steps: [7], origins: ["engine"],
      q: "The atoms of a glucose and some water come to equilibrium at 400 K, and solid carbon is not allowed.  What is there?",
      options: ["ethanol and CO₂", "CO and hydrogen", "methane and CO₂ in equal parts", "unchanged glucose"], correct: 2,
      feedback: `The run gives ${f(COLD.CH4, 2)} mol of CH₄ and ${f(COLD.CO2, 2)} mol of CO₂.  Ethanol is what yeast makes, and it lies higher in Gibbs energy.  CO and hydrogen are the hot answer: ${f(HOT.H2, 1)} mol of hydrogen at 1000 K.`,
      hint: "Look at the cold end of the map without solid carbon.", hintStep: 7 },
    { id: "biorefinery-lactic", steps: [4], origins: ["page", "engine"],
      q: "Lactic acid keeps all the mass and all the carbon of the sugar.  How much energy does a kilogram of it hold?",
      options: ["much more than the sugar, because nothing was lost", "exactly as much as the sugar", "nothing", "slightly less than the sugar"], correct: 3,
      feedback: `It holds ${f(perKg(sp("lacticAcid")))} MJ against ${f(perKg(SUGAR))}.  All the oxygen is still in it, and the fermentation gave off a little heat.`,
      hint: "Same mass, and a reaction that gives off heat.", hintStep: 4 },
  ];
}
export const BIOREFINERY_QUIZ: readonly QuizQuestion[] = biorefineryQuiz();
