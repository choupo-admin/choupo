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
  effluentTreatmentLesson -- the text of the chapter `effluent-treatment`
  (BACKLOG C206).  One water, the aniline plant's, is followed through every
  step: each section ends with what that step does to it.  The steps quote
  specifications, limits and read values; results of runs come from
  effluentTreatmentFacts.ts.  tests/effluentTreatment.test.ts holds the words to
  the recorded rows.
\*---------------------------------------------------------------------------*/

import {
  COLD_GAS, CULTURE, DECK, DILUTION, FEED, HEAT, PATH, PRODUCT, SALT, WARMING, W_ANILINE, basin, doseGap, doubling, f, factor, g, halving, k, needed, removed, sci, strip,
} from "./effluentTreatmentFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const EFFLUENT_TITLE = "Liquid effluents: which steps, in which order";

export const EFFLUENT_OPENING = "A plant that makes aniline also sends out water: five tonnes an hour, with four percent of aniline in it.  A river can take far less than that.  Which treatment steps bring this water to the limit, in which order, "
  + "what does each kilogram removed cost, and where does the aniline end up?  This chapter follows that one water through the usual steps.  Some of them solve a part of its problem.  Others belong to different waters, and it is as useful to see why.";

export const EFFLUENT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What a plant sends out",
    body: "Before any treatment comes a list.  Go around the flowsheet and write down every stream that crosses the {@system-boundary|boundary} on its way out and is not sold.  Most lists hold the same families: waters with an organic substance, brines, slurries and gases.\n\n"
      + "Why are there any?  Three causes return again and again.  A reaction makes water, and the water leaves with whatever dissolves in it.  A loop needs a purge, or an inert would build up.  A separation is never complete, because the last percent costs more than it is worth.\n\n"
      + "The figure lists eleven outgoing streams of the plants among the tutorials, with a bar on a {@logarithmic-scale|logarithmic scale} for the mass per hour of the unwanted substances.  Look first at the colors: more than half of the streams are gases.  Then look at the three waters.  They carry percent of an organic, where a town's sewage carries a few hundred "
      + "milligrams per liter.  The bars give mass only.  They say nothing about how poisonous each substance is, and a real list would add wash water, rain from dirty ground and spills.\n\n"
      + "And the aniline water?  Hydrogen and nitrobenzene react to aniline and water.  The two liquids part in a vessel at 40 °C, and the water layer keeps as much aniline as it can dissolve.  Its composition is a matter of solubility, and a better vessel would not improve it.",
    leadsTo: { tool: "recycle-and-purge", toolLabel: "Recycle and purge", stepTitle: "An inert leaves only by the purge",
      body: "That section shows why a loop must lose a part of its content, and so why a plant has purges at all." },
  },
  {
    n: 2,
    title: "A limit counts milligrams, a river counts kilograms",
    defines: [
      { id: "chemical-oxygen-demand", name: "Chemical oxygen demand", terms: ["chemical oxygen demand"] },
      { id: "abatement-efficiency", name: "Abatement efficiency", terms: ["abatement efficiency"] },
    ],
    body: "A river lives on dissolved oxygen, and only about ten milligrams fit in each liter.  Bacteria that feed on a waste use that oxygen up.  So the harm of an organic waste is first measured by the oxygen that would burn it.  The mass of oxygen per liter of water is its chemical oxygen demand, written COD.  "
      + "One number then covers ethanol, aniline or a mixture nobody has analyzed.  For a known substance it follows from a balanced equation.\n\n"
      + "A permit usually limits a concentration.  The abatement efficiency is the part of the load that has to be removed to reach it.  In the figure, follow one curve from left to right: the stronger the water, the closer the efficiency comes to one.  A town's sewage asks for "
      + `80 % at a limit of 100 mg/L.  The waters of the two plants ask for "three nines".\n\n`
      + "There is an easy way to cheat a concentration: add water.  The milligrams per liter fall and the kilograms per hour stay the same.  That is why serious permits count loads as well, and why a waste water is described by two numbers, mg/L and kg/h.\n\n"
      + `And the aniline water?  It holds about ${k(W_ANILINE.cod, 2)} mg/L of oxygen demand and sends ${f(W_ANILINE.load, 0)} kg of it out per hour.  To reach 100 mg/L, ${f(100 * needed(W_ANILINE.cod, 100), 1)} % has to go.  With water alone it would take about ${k(DILUTION, 2)} volumes for one.`,
    formula: String.raw`\eta = 1 - \frac{c_\mathrm{limit}}{c_\mathrm{in}} \qquad \dot m = \dot V\, c`,
    where: [
      { sym: "\\eta", means: "Abatement efficiency: the part of the load that is removed.", unit: "-" },
      { sym: "c_\\mathrm{limit}", means: "Concentration allowed at the discharge.", unit: "mg/L" },
      { sym: "c_\\mathrm{in}", means: "Concentration before treatment.", unit: "mg/L" },
      { sym: "\\dot m", means: "Load: mass of oxygen demand per hour.", unit: "kg/h" },
      { sym: "\\dot V", means: "Volume flow of the water.", unit: "m3/h" },
      { sym: "c", means: "Concentration of oxygen demand in that water.", unit: "kg/m3" },
    ],
    note: "The limits in this chapter are those of one decision of the European Commission for the chemical sector, for direct discharge as a yearly average.  A real permit is written for one plant and one river.",
  },
  {
    n: 3,
    title: "The first step is not a treatment",
    body: "Imagine a baker who drops one loaf in sixty on the floor every day and buys a better broom.  A water with percent of a product is in the same place.  The first question is how to take the product back.  Only what is left after that is a waste.\n\n"
      + "What follows the {@recovery|recovery} is an order that most plants share.  It goes from strong to weak and from coarse to fine.  Recover what has value.  Collect the streams in a tank that evens out their swings, and bring the acid or base to neutral.  Take out what is solid or can be made solid.  Let living organisms eat the dissolved organics.  Polish what is left on carbon, "
      + "through a filter or a membrane.\n\nThe drawing shows that train.  Look at the arrows that point down.  Every step but one has a second outlet: a product, a mud, a sludge, a spent carbon.  The exception is neutralization, whose salt stays in the water.  A treatment moves a substance or changes it into another.  It never makes it vanish, so each arrow down needs an owner.\n\n"
      + "The rule has an exception.  A substance that poisons the organisms has to leave before they meet it, even when there is so little of it that nobody would recover it for its price.\n\n"
      + `And the aniline water?  It carries ${f(W_ANILINE.organic, 0)} kg of aniline per hour, ${f(100 * W_ANILINE.organic / PRODUCT.kg, 1)} % of what the plant makes.  It is a product stream with a lot of water in it, and it goes to recovery first.`,
    leadsTo: { tool: "water-network", toolLabel: "Fresh water and reuse", stepTitle: "The least fresh water: concentration intervals and the pinch",
      body: "Water that is never taken in never has to be cleaned.  That section finds the least fresh water a set of operations can live on." },
  },
  {
    n: 4,
    title: "Neutralization: one mole for each mole",
    body: "An acid water is made neutral with a base, mole for mole.  Each pair of ions makes one molecule of water and gives off heat, about 56 kJ per mole.  In a dilute waste that warms the liquid by a fraction of a degree.  The heat is no trouble here.\n\nThe trouble is precision.  The {@ph|pH} is a logarithm.  To move a strong acid from pH 2 to pH 3 takes "
      + "nine tenths of the base.  To move it from 3 to 4 takes nine tenths of what is left, and so on.  Near the end almost nothing separates a water that is too acid from one that is too basic.\n\nThe figure shows it.  Follow the curve of the hydrochloric acid: it stays low for a long time and then jumps through the whole discharge window at once.  "
      + "The second curve has the same amount of acid, half of it acetic.  It climbs in the middle, because a weak acid gives up its protons little by little and holds the pH while it does.  Such a water is called buffered.  Both curves cross the window near a full dose.\n\n"
      + "So the amount follows from a mole balance, and the control is the hard part.  Plants use two or three tanks in a row, a coarse dose first and a fine one last, or tanks large enough to average the swings.  The chapter on titration and dosing follows the {@titration-curve|titration curve} of three acids, the stages and the choice of the reagent.\n\n"
      + "And the aniline water?  It brings no strong acid and needs no neutralization.  Aniline itself is a weak base.  In an acid water a part of it would become an ion, and an ion does not evaporate.  An acid stream of the same site should therefore not be mixed in before the aniline is out.",
    formula: String.raw`\dot n_\mathrm{base} = \dot n_\mathrm{acid} \qquad \frac{\Delta n}{n} = \frac{10^{-\mathrm{pH}}}{c_\mathrm{salt}}`,
    where: [
      { sym: "\\dot n_\\mathrm{base}", means: "Base added.", unit: "kmol/h" },
      { sym: "\\dot n_\\mathrm{acid}", means: "Acid that arrives, dissociated or not.", unit: "kmol/h" },
      { sym: "\\Delta n / n", means: "Part of the dose still to be added when a strong acid stands at that pH.", unit: "-" },
      { sym: "\\mathrm{pH}", means: "pH of the mixed water, below 7.", unit: "-" },
      { sym: "c_\\mathrm{salt}", means: "Salt formed at the full dose, in the mixed water.", unit: "mol/L" },
    ],
    leadsTo: { tool: "loop-instruments", toolLabel: "What the panel shows", stepTitle: "A line is worse than a tank",
      body: "That section shows how a late reading spoils a loop.  A pH loop suffers from the same delay, with a process that is far steeper." },
  },
  {
    n: 5,
    title: "Stripping: out of the water, into a gas",
    body: "Leave a glass of sparkling water open and the gas goes.  Stripping does the same with purpose.  Water runs down a tower, a clean gas rises, and a volatile substance moves from one to the other.\n\n"
      + "One number decides whether it works: the {@stripping-factor|stripping factor}, which compares what the gas can carry with what the liquid brings.  Above one, more {@equilibrium-stage|ideal stages} take out more, without end.  Below one the gas is too little, and the best possible removal is the stripping factor itself, however tall the tower is.\n\n"
      + "The figure shows ammonia driven from water by nitrogen.  The curve is Kremser's equation with the equilibrium of the hot feed, and the dots are runs that also keep the heat balance.  The dots lie lower.  Ammonia that leaves the water takes heat with it, the water cools, and cold water holds ammonia better.  "
      + "The {@design-heuristic|rule of thumb} is a stripping factor between 1.5 and 3, and it should be read at the temperature of the cold end.\n\nA real tower on air cools even more, because water evaporates as well.  The unit behind these runs keeps the water in the liquid.  Example 5 estimates by hand what that leaves out.\n\n"
      + "And the ammonia?  It is now in the gas.  Stripping has moved it, and the gas needs its own treatment.  Two conditions apply: the substance must be volatile, and it must be a molecule.  Ammonia held as an ion in an acid water stays.\n\n"
      + `And the aniline water?  With gas at 40 °C it would take about ${f(COLD_GAS, 1)} moles of gas for each mole of water, and all the aniline would then be in that gas.  At the boiling point its {@vapour-pressure|vapor pressure} is much higher, aniline is ten times more volatile, and the gas can be steam.  The steam is condensed again, and aniline separates from the condensate as a layer.  That is recovery, and it is the first step for this water.`,
    formula: String.raw`S = \frac{K\,\dot G}{\dot L} \qquad \frac{x_\mathrm{out}}{x_\mathrm{in}} = \frac{S - 1}{S^{N+1} - 1}`,
    where: [
      { sym: "S", means: "Stripping factor.", unit: "-" },
      { sym: "K", means: "Mole fraction in the gas over mole fraction in the liquid, at equilibrium.", unit: "-" },
      { sym: "\\dot G", means: "Molar flow of the gas or the steam.", unit: "kmol/h" },
      { sym: "\\dot L", means: "Molar flow of the liquid.", unit: "kmol/h" },
      { sym: "x_\\mathrm{in}, x_\\mathrm{out}", means: "Mole fraction of the substance in the water that enters and leaves.", unit: "-" },
      { sym: "N", means: "Number of ideal stages.", unit: "-" },
    ],
    leadsTo: { tool: "gas-emissions", toolLabel: "Gas emissions", stepTitle: "Wash it: every meter leaves an eighth",
      body: "The gas that leaves this stripper goes into that tower.  Water takes the ammonia out again, and the question of its use comes back." },
  },
  {
    n: 6,
    title: "Turn it into a solid, then let it settle",
    body: "A kettle fills with stone because warm water cannot keep its lime.  The same can be done on purpose with a dissolved metal or with calcium.  The water is brought to a state in which the substance is less soluble, and it falls out as a solid.\n\nTwo things remain.  The first is the solubility.  Precipitation never reaches zero: "
      + "the water keeps what is soluble under the new conditions.  The second is the solid itself.  It must leave the water, usually by settling, and it takes water along.  What arrives at the bottom of a {@thickener|thickener} is a mud, with more water than solid by volume.\n\nIn the drawing calcium enters on the left and leaves by two ways.  Read the two numbers at the exits: "
      + "their sum is the number at the entrance.  The solid is calcium carbonate.  It forms because the water loses its dissolved carbon dioxide to the gas, and carbon dioxide was what kept the calcium in solution.\n\n"
      + "The usual rule for metals is to raise the pH, because many hydroxides are hardly soluble.  Some dissolve again when the pH goes too high, so each metal has its own window.\n\nAnd the aniline water?  It holds nothing that would precipitate, and this step is skipped.  The settler will return in the next section, for a solid that grows in the tank.",
    formula: String.raw`\dot n_\mathrm{in} = \dot n_\mathrm{dissolved} + \dot n_\mathrm{solid}`,
    where: [
      { sym: "\\dot n_\\mathrm{in}", means: "Calcium that arrives with the water.", unit: "kmol/h" },
      { sym: "\\dot n_\\mathrm{dissolved}", means: "Calcium still dissolved in the water that leaves.", unit: "kmol/h" },
      { sym: "\\dot n_\\mathrm{solid}", means: "Calcium in the solid.", unit: "kmol/h" },
    ],
    leadsTo: { tool: "solid-liquid-separation", toolLabel: "Settling, thickening and centrifuging", stepTitle: "Area of a thickener",
      body: "That section turns a test in a glass cylinder into the area of the tank." },
  },
  {
    n: 7,
    title: "A tank that grows its own catalyst",
    defines: [
      { id: "washout", name: "Washout of organisms", terms: ["washout of the organisms", "washout of organisms"] },
      { id: "sludge-age", name: "Sludge age", terms: ["sludge age"] },
      { id: "monod-equation", name: "Monod equation", terms: ["Monod equation", "Monod's equation"] },
    ],
    body: "Take a stirred tank of water with a few bacteria, feed waste water in and let the same volume run out.  The bacteria eat and divide.  At the same time the outflow carries some of them away.  Now make the flow so fast that the tank empties half of its content before the bacteria have doubled.  Every hour there are fewer.  In the end the tank is clear, "
      + `the waste passes untouched, and the reactor has lost its catalyst.  This is the washout of the organisms.\n\nWith the numbers of this chapter: at the full strength of the feed the organisms double in ${f(doubling(FEED), 1)} hours.  A tank that holds the water for 0.2 days loses half of them in ${f(halving(0.2), 1)} hours, and they vanish.  `
      + `With 0.3 days the half takes ${f(halving(0.3), 1)} hours, and they stay.\n\nThe time an organism spends in the tank is the sludge age.  In a tank without a settler it equals the time the water spends there.  In {@steady-state|steady operation} the organisms must grow exactly as fast as they are lost, and their growth depends on how much food they find.  The Monod equation writes this with two numbers: the growth rate with food in excess, and the concentration at which half of that rate is left.  `
      + "So the sludge age fixes the food that is left, and the strength of the feed drops out.  That surprises most people.  A stronger waste grows more organisms, and the water leaves with the same concentration.\n\n"
      + "The figure gives the substance left in the water against the sludge age.  At the left stands the wall of washout.  Just to its right the curve falls steeply, and after a few days little more is gained.\n\nA real plant puts a settler behind the tank and pumps the organisms back.  They stay for days and the water for hours.  The runs here leave the settler out, so their tanks are far too large.  "
      + "What the settler saves is worked out by hand in Example 9.\n\n"
      + `And the aniline water?  Bacteria can live on aniline.  A culture selected for it, from the sludge of a chemical plant, degraded up to ${CULTURE} mg/L.  As it leaves the plant this water holds about ${k(1e6 * W_ANILINE.organic / W_ANILINE.m3 / 1000, 1)} mg/L.  It cannot go to the organisms like that.  A steam stripper that leaves one percent of that brings it to about ${g(PATH.aniline, 2)} mg/L.  Then an adapted sludge is a candidate.`,
    derivation: [
      { step: "The growth rate follows the food: the Monod equation, with decay taken off.", eq: String.raw`\mu = \mu_\mathrm{max} \frac{s}{K_s + s} - k_d` },
      { step: "In steady operation the organisms grow as fast as they leave.", eq: String.raw`\mu = \frac{1}{\theta}` },
      { step: "The two together give the substance that is left.  The feed does not appear.", eq: String.raw`s = \frac{K_s \left(1 + k_d \theta\right)}{\theta \left(\mu_\mathrm{max} - k_d\right) - 1}` },
    ],
    formula: String.raw`\frac{1}{\theta_\mathrm{min}} = \mu_\mathrm{max} \frac{s_0}{K_s + s_0} - k_d`,
    where: [
      { sym: "\\mu", means: "Net growth rate of the organisms.", unit: "1/d" },
      { sym: "\\mu_\\mathrm{max}", means: "Growth rate with food in excess.", unit: "1/d" },
      { sym: "s", means: "Oxygen demand left in the water of the tank.", unit: "mg/L" },
      { sym: "K_s", means: "Concentration at which growth runs at half its maximum.", unit: "mg/L" },
      { sym: "k_d", means: "Decay: the part of the organisms that burns itself per day.", unit: "1/d" },
      { sym: "\\theta", means: "Sludge age: mean time an organism spends in the tank.", unit: "d" },
      { sym: "\\theta_\\mathrm{min}", means: "Sludge age below which the organisms are washed out.", unit: "d" },
      { sym: "s_0", means: "Oxygen demand of the feed.", unit: "mg/L" },
    ],
    leadsTo: { tool: "levenspiel", toolLabel: "Tank or tube", stepTitle: "Rate that rises with conversion: autocatalysis",
      body: "A reaction that makes its own catalyst runs best in a stirred tank at first.  That section shows why, with a rate that rises before it falls." },
    note: "In the engine: growth and decay are two rate laws of `type expression` in a tank of constant volume (`dynamicCSTR`), run in time until nothing changes.  The organisms, the food and the oxygen are counted in grams of oxygen, so the balance closes by itself.",
  },
  {
    n: 8,
    title: "Oxygen or sludge: the load goes somewhere",
    defines: [{ id: "activated-sludge", name: "Activated sludge", terms: ["activated sludge"] }],
    body: "What happens to the food?  A person who eats a kilogram of bread neither keeps it all nor burns it all.  Bacteria are the same.  A part of the food becomes new cells, and the other part is burned to pay for the building.  The burned part needs oxygen, which has to be blown in as air.  The new cells leave as sludge.  A tank of such organisms, aerated and kept in suspension, is called activated sludge.\n\n"
      + "Counted as oxygen demand, nothing is lost.  In the figure all the bars have the same height.  With a short sludge age most of the load leaves as sludge.  Old organisms burn more and more of themselves, so the oxygen grows and the sludge shrinks.\n\n"
      + "Which is better?  Sludge is a waste of its own: a thin mud that has to be thickened, dried and burned or buried.  Oxygen costs the power of the blowers.  Short ages choose the first bill and long ages the second.\n\nThere is a third part, and it is easily forgotten.  A settler is never perfect.  Each gram of organisms that escapes over its edge "
      + "carries 1.42 g of oxygen demand.  The solids that a permit allows can then weigh more in the final oxygen demand than everything still dissolved.\n\n"
      + `And the aniline water?  After recovery it brings ${f(PATH.load, 1)} kg of oxygen demand per hour.  With the shares of sewage at an age of 5 days it would need ${f(PATH.oxygen, 1)} kg of oxygen and make ${f(PATH.vss, 1)} kg of dry organisms per hour.  Without recovery both would be about ${g(W_ANILINE.load / PATH.load, 1)} times larger.`,
    formula: String.raw`\dot m_\mathrm{in} = \dot m_\mathrm{out} + \dot m_\mathrm{oxygen} + \dot m_\mathrm{sludge}`,
    where: [
      { sym: "\\dot m_\\mathrm{in}", means: "Oxygen demand that arrives.", unit: "kg/h" },
      { sym: "\\dot m_\\mathrm{out}", means: "Oxygen demand still dissolved in the water that leaves.", unit: "kg/h" },
      { sym: "\\dot m_\\mathrm{oxygen}", means: "Oxygen used by the organisms.", unit: "kg/h" },
      { sym: "\\dot m_\\mathrm{sludge}", means: "Oxygen demand of the organisms that leave as sludge.", unit: "kg/h" },
    ],
  },
  {
    n: 9,
    title: "The decision for the aniline water",
    body: "Put the steps in a row and the answer has two parts.  Steam takes the aniline out and gives it back as product.  What the steam leaves behind goes to a small basin with an adapted sludge.  Neutralization and precipitation are for other waters.\n\nCould one step do it alone?  The basin could not: the water is far stronger than the culture was shown to bear, and the plant would "
      + "burn its own product with bought air.  The stripper almost could.  A taller tower reaches the limit on paper, with the same steam.  But three nines leave no room for a bad day.  A flooded tray or a cold start sends aniline to the river.  With two steps in a row each one needs only two nines, and the second forgives the first.\n\n"
      + "The figure follows the oxygen demand along that route on a logarithmic scale.  Each step down is one treatment.  The last bar shows what the solids from the settler may add, and it stands higher than what is dissolved.\n\nTwo questions stay open for an engineer with this plant.  How volatile is aniline in boiling water, measured?  "
      + "And does a sludge fed with this water, week after week, really take it down?  The first is a laboratory day and the second a pilot basin.  Neither should be answered by a calculation alone.",
    leadsTo: { tool: "steam-distillation", toolLabel: "Steam distillation", stepTitle: "The vapor and the steam it costs",
      body: "Steam that drives a second liquid over is an old trick of the distiller.  That section counts the steam for each kilogram." },
  },
];

export const EFFLUENT_LIMITS: readonly LessonLimit[] = [
  { id: "kinetics", title: "Growth values of sewage",
    body: `The four growth values are the typical ones of a training course of the Oak Ridge National Laboratory for sewage at 20 °C, and it gives a range for each: ${f(DECK.muMax, 0)} 1/d stands for anything from 2 to 10.  They describe one mixed substance that is fully degradable.  They are used for the aniline water only to show sizes; its own values have to be measured.` },
  { id: "one-substrate", title: "What the basin leaves out",
    body: "The oxygen is always enough, the pH never moves and nothing is poisonous.  The nitrogen of the aniline, which leaves as ammonia, would need a longer sludge age and more oxygen to become nitrate.  The oxygen is counted in kilograms: turning it into power needs a transfer rate, which these runs do not give." },
  { id: "no-settler", title: "A settler by arithmetic",
    body: "The runs hold a tank without a settler.  The return of the sludge is page arithmetic: the organisms stay in the tank at a chosen concentration, and the settler is taken as perfect except for the solids that the decision allows." },
  { id: "volatility", title: "The volatility of aniline",
    body: "The equilibrium of aniline in water rests on its measured solubility in water and on a vapor-pressure line fitted above 147 °C and extended downward.  No measured vapor stands behind it here.  The heat that brings the water to its boiling point comes on top of the stripping steam." },
  { id: "stripper", title: "The stripper of ammonia",
    body: "The runs keep all the water in the liquid.  With evaporation a real tower on air ends colder and removes less than the dots show.  The stages are ideal." },
  { id: "one-decision", title: "One text of limits",
    body: "The limits quoted are the ranges of one European decision with its own conditions and exceptions.  Oil, metals, nitrogen, phosphorus and tests on fish or algae have their own limits and are left aside." },
];

export function effluentQuiz(): QuizQuestion[] {
  const low = strip(20, 6), tall = strip(20, 20), five = basin(5), old = basin(20);
  return [
    { id: "effluent-dilution", steps: [2], origins: ["page"],
      q: "A waste water is diluted with ten times its volume of clean water. What changes for the river?",
      options: ["the load falls to a tenth", "the oxygen demand of each kilogram of waste falls", "nothing: the same load arrives in more water", "the efficiency of the plant rises"], correct: 2,
      feedback: "The concentration falls and the kilograms per hour stay.  The oxygen demand of a kilogram belongs to the substance.  This is why permits count loads as well as milligrams per liter.",
      hint: "Multiply the new flow by the new concentration.", hintStep: 2 },
    { id: "effluent-first", steps: [3], origins: ["engine", "page"],
      q: "A water leaves a plant with 4 % of the product in it. Which step comes first?",
      options: ["recovery of the product", "the biological basin", "dilution to the strength of sewage", "neutralization"], correct: 0,
      feedback: `At that strength the waste is a product stream.  In the aniline plant it holds ${f(W_ANILINE.organic, 0)} kg/h, and a basin would have to burn all of it.`,
      hint: "Think of the baker.", hintStep: 3 },
    { id: "effluent-window", steps: [4], origins: ["engine", "page"],
      q: "Why is a dilute strong acid hard to neutralize in one tank?",
      options: ["the heat of neutralization boils the water", "sodium hydroxide is a weak base", "the salt precipitates", "less than a thousandth of the dose lies between pH 6 and pH 9"], correct: 3,
      feedback: `With ${f(SALT, 3)} mol/L of salt, a water at pH 6 is short of only ${sci(doseGap(6), 1)} of its dose.  The heat, ${f(HEAT, 0)} kJ per mole, warms this water by ${f(WARMING, 1)} K.`,
      hint: "How much free acid is left at pH 6?", hintStep: 4 },
    { id: "effluent-stages", steps: [5], origins: ["engine", "page"],
      q: `A stripper has a stripping factor of ${f(factor(20), 2)}. The tower is made three times as tall. What is the most it can ever remove?`,
      options: ["100 %, with enough stages", `${f(100 * factor(20), 0)} %, the stripping factor`, "50 %", "nothing, because the factor is below one"], correct: 1,
      feedback: `Below one the gas is saturated before it has taken everything.  The runs give ${f(100 * removed(low), 0)} % with 6 stages and ${f(100 * removed(tall), 0)} % with 20.  They stay under the ceiling because the water also cools.`,
      hint: "What does the gas look like when it leaves an endless tower?", hintStep: 5 },
    { id: "effluent-air", steps: [5, 3], origins: ["engine"],
      q: "Where is the ammonia after an air stripper?",
      options: ["destroyed", "in the sludge", "in the air that leaves the tower", "in the steel of the tower"], correct: 2,
      feedback: "Stripping moves a substance from one stream to another.  The gas now needs a scrubber or a flame.",
      hint: "Follow the arrow that leaves the step.", hintStep: 3 },
    { id: "effluent-strength", steps: [7], origins: ["engine", "page"],
      q: "The feed of a biological basin doubles in strength. The flow and the sludge age stay. What happens to the dissolved oxygen demand at the outlet, once the basin is steady again?",
      options: ["it stays the same", "it doubles", "it falls to half", "it rises until the organisms are washed out"], correct: 0,
      feedback: `The organisms must grow as fast as they leave, and only one concentration of food gives that rate: ${f(five.S, 1)} mg/L at 5 days.  A stronger feed grows more organisms.  In a tank with a fixed catalyst the outlet would double.`,
      hint: "Look for the feed in the formula of the outlet.", hintStep: 7 },
    { id: "effluent-age", steps: [8], origins: ["engine"],
      q: "The sludge age is raised from 5 to 20 days. What happens to the oxygen and to the sludge?",
      options: ["both fall", "less oxygen and more sludge", "both rise", "more oxygen and less sludge"], correct: 3,
      feedback: `The oxygen goes from ${f(five.oxygen, 1)} to ${f(old.oxygen, 1)} kg/h and the sludge from ${f(five.sludge, 1)} to ${f(old.sludge, 1)}.  Their sum hardly moves, because the load has to go somewhere.  There are more organisms in the tank, and fewer leave it each day.`,
      hint: "The bars have one height.", hintStep: 8 },
  ];
}
export const EFFLUENT_QUIZ: readonly QuizQuestion[] = effluentQuiz();
