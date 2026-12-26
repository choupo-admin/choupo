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
  chemicalNetworkLesson -- the text of the chapter `chemical-network` (BACKLOG
  C139): recipes measured on shipped plants, a price that walks down a chain, the
  spread of a link, two products from one current, a site shared by several
  plants, what travels, and where to build.  Numbers that a run, a record or
  Eurostat gives come from chemicalNetworkFacts.ts; tests/chemicalNetwork.test.ts
  holds the words of the text to them.
\*---------------------------------------------------------------------------*/

import {
  ANILINE, CELL_POWER, CELL_VOLTAGE, FREIGHT_LIMIT, GAS_NH3, H2_NH3, INSIDE, NH3_UREA, R_CAUSTIC, REVERSIBLE, SAVING, YEAR,
  f, g, powerBill, soldShare, spread, tradeShare, uv,
} from "./chemicalNetworkFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const NETWORK_TITLE = "Chemical network: recipes, shared products and what travels";

export const NETWORK_OPENING = "A plant that makes PVC needs 100 000 t of chlorine a year.  Hardly any chlorine is shipped over long distances, so a cell room is built beside the plant, where an electric current splits salt water.  With every tonne of chlorine come 1.13 t of caustic soda and 28 kg of hydrogen, "
  + "wanted or not.  What must the caustic soda sell for?  What happens in the year its buyer leaves?  And where should the cell room stand: beside the PVC plant, or beside cheap electricity, with the chlorine traveling as something else?";

export const NETWORK_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A plant is a recipe",
    body: "A kitchen card says what goes into one cake and what comes out besides the cake.  A chemical plant has such a card too.  For one tonne of aniline: 1.35 t of nitrobenzene and 69 kg of hydrogen go in, and water and heat come out with the product.\n\n"
      + "The reaction equation gives the least that must go in, and {@stoichiometric-coefficient|its coefficients} are enough to find it.  The recipe of a plant is always larger.  Part of the product leaves with the waste water, part of the feed leaves in a purge, and a little becomes something else.  The recipe is therefore read from the closed balance of the "
      + "whole plant: what enters at the fence, divided by the product that leaves at the fence.\n\nThe figure shows four recipes on one scale.  Each upper bar is what enters and each lower bar what leaves, and the two have the same length because mass is conserved.  Look at how much of the lower bar is not the product.  In the cell room it is more than half.  "
      + "The bars show no equipment and no money.\n\nNow put the recipes together.  The product of one card is an ingredient of the next.  All the cards of an industry, joined in this way, are its chemical network.",
    defines: [{ id: "chemical-network", name: "Chemical network", terms: ["chemical network", "chemical networks"] }],
    formula: String.raw`a_{ij} = \frac{\dot m_{i,\mathrm{in}}}{\dot m_{j,\mathrm{out}}} \;\ge\; \frac{\nu_i M_i}{\nu_j M_j}`,
    where: [
      { sym: "a_{ij}", means: "Recipe: feed i that enters for each tonne of product j that leaves.", unit: "t/t" },
      { sym: "\\dot m_{i,\\mathrm{in}}", means: "Mass flow of feed i at the fence.", unit: "t/h" },
      { sym: "\\dot m_{j,\\mathrm{out}}", means: "Mass flow of product j in the product stream.", unit: "t/h" },
      { sym: "\\nu_i, \\nu_j", means: "Moles of feed and of product in the reaction equation, both positive.", unit: "-" },
      { sym: "M_i, M_j", means: "Molar masses of feed and product.", unit: "kg/kmol" },
    ],
    leadsTo: { tool: "tree-of-chemistry", toolLabel: "The tree of chemistry", stepTitle: "Mass of each input per kilogram of product",
      body: "That section derives the least mass of feed from the equation and multiplies it along a chain of reactions." },
  },
  {
    n: 2,
    title: "A price walks down a chain",
    body: `Suppose that hydrogen becomes 1 EUR/kg dearer.  A kilogram of ammonia needs ${g(H2_NH3)} kg of it, so ammonia costs ${f(H2_NH3, 2)} EUR/kg more to make.  A kilogram of urea needs ${g(NH3_UREA)} kg of ammonia, so its cost rises by ${f(H2_NH3 * NH3_UREA, 2)} EUR/kg.  The factors of the recipes multiply, and a shock fades as it walks down the chain.\n\n`
      + "In a network a product has several feeds, and each feed has a cost of its own.  The equation says it for one product: every feed times its price, plus everything that does not come from the network.  Solved in order, from the first feed to the last product, it gives the cost of them all.\n\n"
      + "To see whether prices follow costs, some price is needed.  Contracts are secret.  Eurostat publishes something else: what the producers of the EU sold in a year, in euros and in tonnes.  The quotient is the sold unit value.  It is what was sold divided by how much, a mean over good and bad contracts, and not the price of any of them.  "
      + "Some totals are rounded to protect a single firm, and those keep two digits here.\n\nIn the two plots the line is the gas inside one tonne of product, and each point is a year.  Move the control along the line.  The points of a year with dear gas lie high, as the line says.  They also lie well above it, and the distance grows when gas is dear.  "
      + "The line is the part of the price that the feed explains.  The rest is fuel, capital and margin, and in a tight year mostly margin, because the {@marginal-producer|marginal producer} sets the price for all.",
    defines: [{ id: "unit-value", name: "Sold unit value", terms: ["sold unit value", "sold unit values"] }],
    formula: String.raw`c_j = \sum_i a_{ij}\, p_i + v_j`,
    where: [
      { sym: "c_j", means: "Cost of making product j.", unit: "EUR/t" },
      { sym: "a_{ij}", means: "Recipe: feed i for each tonne of product j.", unit: "t/t" },
      { sym: "p_i", means: "Price of feed i, or its cost when the same owner makes it.", unit: "EUR/t" },
      { sym: "v_j", means: "Everything else for one tonne of product j: energy, labor, capital.", unit: "EUR/t" },
    ],
    note: `The line counts the gas that becomes hydrogen, ${f(GAS_NH3, 2)} MWh for each tonne of ammonia.  The reaction with steam also takes in heat, so a real plant burns more gas than that.`,
  },
  {
    n: 3,
    title: "The spread: what a link keeps",
    body: "A trader looks at two prices at once: the product and what goes into it.  The difference is the spread.  Out of it the link has to pay its energy, its labor and its capital.  A large spread is no profit yet.  A negative one is a clear message: the product sells for less than its feed alone.\n\n"
      + "The figure gives the spread of four links, year by year, at sold unit values.  Three are positive in every year, and the two that end in aniline and ammonia jumped in 2022, when energy was dear.  The fourth is below zero in every year for which the figures are good enough.  Toluene can be turned into benzene, and the plant for it is one of the recipes above.  At sold unit values the toluene for one tonne costs more than the tonne of "
      + "benzene.\n\nThis does not mean that the numbers are wrong or that somebody loses that money.  It means that the unit stands still at such values.  A link that is switched off still has work to do in the network: it puts a ceiling on a price.  If benzene rises far enough above toluene, the units start, benzene becomes plentiful and the price stops rising.  The network holds many such routes in reserve.",
    formula: String.raw`s_j = p_j - \sum_i a_{ij}\, p_i`,
    where: [
      { sym: "s_j", means: "Spread of the link that makes product j.", unit: "EUR/t" },
      { sym: "p_j", means: "Price of product j, here its sold unit value.", unit: "EUR/t" },
      { sym: "a_{ij}", means: "Recipe: feed i for each tonne of product j.", unit: "t/t" },
      { sym: "p_i", means: "Price of feed i, here its sold unit value.", unit: "EUR/t" },
    ],
    leadsTo: { tool: "plant-running-cost", toolLabel: "Operating cost and cash flow", stepTitle: "Cost of manufacture: the itemized sum and the three-term form",
      body: "That section adds the energy, the labor and the {@fixed-charge|fixed charges} that a spread has to cover." },
  },
  {
    n: 4,
    title: "Two products from one current",
    body: "In a chlor-alkali cell two electrons free one molecule of chlorine.  The same two electrons make one molecule of hydrogen and leave two of caustic soda.  No setting of the cell changes these numbers.  More voltage only costs more electricity.  Chlorine and caustic soda are coupled products: one tonne comes with 1.13 t of the other, always.\n\n"
      + "What does chlorine cost, then?  Every accountant has a different answer.  The electricity was spent once, for both.  Splitting the bill by mass, by moles or by sales is a convention of the accountant.  Only the pair has a cost, and only the sum of what the two bring has to cover it.\n\n"
      + `The figure shows this.  Each point is a year: the caustic soda across, the chlorine up.  The slanted line of the same color holds all the pairs of prices that just pay the electricity of that year.  Cost fixes the line, and the two markets choose the point.  Every point lies above its line, by the money left for salt, steam, labor and capital.  `
      + "A story often told is that chlorine and caustic soda move against each other, one up and one down.  These four yearly points do not show it.  In 2022 both rose with the electricity.",
    defines: [{ id: "coupled-products", name: "Coupled products", terms: ["coupled products", "coupled product"] }],
    formula: String.raw`p_1 + r\, p_2 \;\ge\; w\, p_\mathrm{el} + v, \quad w = \frac{2 F U}{3600\, M_1}`,
    where: [
      { sym: "p_1", means: "Price of chlorine.", unit: "EUR/t" },
      { sym: "p_2", means: "Price of caustic soda, counted as pure NaOH.", unit: "EUR/t" },
      { sym: "r", means: `Caustic soda made with one tonne of chlorine: ${f(R_CAUSTIC, 3)}.`, unit: "t/t" },
      { sym: "w", means: "Electricity for one tonne of chlorine and its caustic soda.", unit: "MWh/t" },
      { sym: "p_\\mathrm{el}", means: "Price of electricity.", unit: "EUR/MWh" },
      { sym: "v", means: "Salt, steam, labor and capital for the same pair.", unit: "EUR/t" },
      { sym: "F", means: "Charge of one mole of electrons, 96 485.", unit: "C/mol" },
      { sym: "U", means: "Voltage of the cell.", unit: "V" },
      { sym: "M_1", means: "Molar mass of chlorine; the 3600 turns kJ/kg into MWh/t.", unit: "g/mol" },
    ],
    note: `The lowest possible voltage, ${f(CELL_VOLTAGE, 2)} V, gives ${f(REVERSIBLE, 2)} MWh for one tonne of chlorine.  The middle plant of a survey of membrane cells in the EU uses ${f(CELL_POWER.median, 1)} MWh.  In the engine: the balance of the cell is a run of a conversion reactor, which closes the mass; the electricity comes from the survey.`,
  },
  {
    n: 5,
    title: "Take the buyer away",
    body: `Now let the customer for caustic soda close.  The cell still makes 1.13 t of it for each tonne of chlorine.  Let the price slide to zero with the control.  In ${YEAR} the chlorine alone does not pay the electricity: ${f(uv("chlorine", YEAR), 0)} EUR against ${f(powerBill(YEAR), 0)} EUR a tonne.  The cell room loses money before it has bought any salt.  The electricity stands here at the mean price of one group, the largest industrial users in the EU; a plant with a long contract pays another price.\n\n`
      + `Each line of the figure is one year.  The lines are parallel, because one euro more for caustic soda is worth 1.13 EUR for each tonne of chlorine in every year.  They cross zero at different places.  In 2019, with cheap electricity, chlorine could still have paid the current alone.  In 2022 the caustic soda had to bring about 130 EUR a tonne.  The figure leaves out what the PVC plant earns behind the chlorine.  That margin is the reason why an owner may keep a cell room running at a loss.\n\n`
      + "Lose the other customer and the case is simpler still.  Chlorine cannot wait in a large tank and hardly ever goes on a ship, so the cells stop, and the caustic customer loses the supply for a reason that has nothing to do with caustic soda.  Hydrogen is the third product.  With a neighbor it is a fuel or a feed.  Without one it goes up a stack.\n\n"
      + "The same bond holds in a steam cracker.  Naphtha gives propylene beside its ethylene, and ethane gives almost none.  When a region changes its crackers to ethane, its propylene customers have to find another source.",
    formula: String.raw`m = p_1 + r\, p_2 + h\, p_\mathrm{h} - w\, p_\mathrm{el}`,
    where: [
      { sym: "m", means: "Money left after the electricity for one tonne of chlorine and what comes with it.", unit: "EUR/t" },
      { sym: "p_1", means: "Price of chlorine.", unit: "EUR/t" },
      { sym: "p_2", means: "Price of caustic soda.", unit: "EUR/t" },
      { sym: "r", means: "Caustic soda made with one tonne of chlorine.", unit: "t/t" },
      { sym: "h", means: "Hydrogen made with one tonne of chlorine.", unit: "kg/t" },
      { sym: "p_\\mathrm{h}", means: "Value of the hydrogen: zero in the stack, or that of the gas it replaces in a boiler.", unit: "EUR/kg" },
      { sym: "w", means: "Electricity for one tonne of chlorine.", unit: "MWh/t" },
      { sym: "p_\\mathrm{el}", means: "Price of electricity.", unit: "EUR/MWh" },
    ],
    leadsTo: { tool: "tree-of-chemistry", toolLabel: "The tree of chemistry", stepTitle: "Forced co-products",
      body: "That section shows which reactions and which feeds force a second product." },
  },
  {
    n: 6,
    title: "First inside the fence, then across it",
    body: "Put three plants side by side: aniline, benzene and acetone.  One makes hydrogen and two need it.  One raises steam and another needs heat.  Pipes across the fences look like money for nothing.\n\nLook inside first.  The aniline flowsheet raises 37 MW of steam from the hot gas that leaves its reactor.  In the same flowsheet hot oil heats the cold gas "
      + "on its way in, with 38 MW.  Nobody has put the two streams through one exchanger.  The hot gas could heat the cold gas.  Then nothing of those 37 MW would be left, neither for the plant's own columns nor for a neighbor.  The surplus belongs to the drawing and not to the chemistry.\n\n"
      + "The reaction does release heat, and that heat has to leave.  How much of it can leave as steam depends on temperatures.  Only gas hotter than the boiling water can make steam, and the feed above that temperature has the first claim on it.  "
      + "{@heat-pinch|Pinch analysis} does this count for a whole plant.  The left side of the figure does it for one level of steam.  About a fifth of the drawn steam is left, at most.\n\nThe hydrogen is a different matter.  The acetone reaction makes it whether anyone wants it or not.  The right side of the figure shows how little it is beside what the two neighbors need.  "
      + "Plants that merely stand side by side do not fit each other.  A site is designed as a set, and every pipe across a fence also carries the neighbor's shutdowns.",
    formula: String.raw`\begin{aligned} Q_\mathrm{s} \;\le\;{}& C_\mathrm{h}\left(T_\mathrm{h} - T_\mathrm{b} - \Delta T\right) \\ &- C_\mathrm{f}\left(T_\mathrm{f} - T_\mathrm{b}\right) - Q_\mathrm{c} \end{aligned}`,
    where: [
      { sym: "Q_\\mathrm{s}", means: "Heat that can cross the fence as steam.", unit: "MW" },
      { sym: "C_\\mathrm{h}, C_\\mathrm{f}", means: "Heat capacity flows of the reactor effluent and of the feed, each taken constant.", unit: "MW/K" },
      { sym: "T_\\mathrm{h}", means: "Temperature of the effluent at the reactor exit.", unit: "K" },
      { sym: "T_\\mathrm{f}", means: "Temperature of the feed at the reactor inlet.", unit: "K" },
      { sym: "T_\\mathrm{b}", means: "Temperature at which the water boils in the steam header.", unit: "K" },
      { sym: "\\Delta T", means: "Least temperature difference in the steam boiler, taken as 10 K.", unit: "K" },
      { sym: "Q_\\mathrm{c}", means: "Heat that the plant's own columns and heaters need.", unit: "MW" },
    ],
    leadsTo: { tool: "pinch-composite", toolLabel: "Composite curves and the pinch", stepTitle: "Minimum utility targets",
      body: "That section finds the least heating and cooling of a set of streams, which is what a plant should know before it sells steam." },
  },
  {
    n: 7,
    title: "What travels",
    body: "Three things decide whether a chemical goes to sea: what a tonne is worth, in what state it travels, and whether its maker can do without the buyer.\n\nThe first is a ratio.  A freight of 40 EUR a tonne (synthetic, a round number for the arithmetic) is a few per cent of the value of aniline and half of that of sulfuric acid.\n\n"
      + "The second is in the figure.  Each point is a product: across, the temperature at which it boils under one atmosphere; up, the share of EU production that crosses the border of the EU.  The scale is logarithmic, so each line up is ten times the one below.  To the left are gases that need cold or pressure to become a cargo.  To the right are liquids that travel in a plain tank.  "
      + "Every liquid trades at least twenty times more than hydrogen or chlorine.  Now find the pair near 240 K.  Ammonia and chlorine boil at the same temperature, and ammonia trades some forty times more.  The boiling point is no law.  Ammonia is the form in which cheap gas travels.  Chlorine has a better traveler: its liquid child dichloroethane.\n\n"
      + `The third explains the surprise.  By its value sulfuric acid should stay at home, yet ${f(tradeShare("sulfuricAcid"), 0)} % of it crosses the border.  Part of it is made in metal smelters, which must catch their sulfur dioxide whatever the acid sells for.  It is a coupled product again, and it takes the price it gets.\n\n`
      + `Much of the network never meets a buyer at all.  Of the vinyl chloride made in the EU in ${YEAR}, only ${f(soldShare("vinylChloride"), 0)} % was sold.  The makers used the rest themselves, most of it for PVC.`,
    formula: String.raw`\varphi = \frac{\tau}{p_j}`,
    where: [
      { sym: "\\varphi", means: "Share of the value of a cargo that its freight takes.", unit: "-" },
      { sym: "\\tau", means: "Freight.", unit: "EUR/t" },
      { sym: "p_j", means: "Price of the cargo.", unit: "EUR/t" },
    ],
    leadsTo: { tool: "chemical-competition", toolLabel: "Competition", stepTitle: "Which market a plant serves",
      body: "That section turns freight and duty into the {@delivered-cost|delivered cost} and the {@netback|netback} of each producer." },
  },
  {
    n: 8,
    title: "Where to build",
    body: "Back to the cell room.  Beside the PVC plant the chlorine goes through a short pipe.  Beside cheap electricity it first reacts with ethylene to dichloroethane, which is a liquid, and goes to the PVC plant by ship.\n\n"
      + `Take electricity that is ${SAVING} EUR/MWh cheaper (an assumption).  With ${f(CELL_POWER.median, 1)} MWh for each tonne of chlorine that saves ${f(CELL_POWER.median * SAVING, 0)} EUR.  One tonne of chlorine becomes 1.4 t of dichloroethane, so the move pays while the freight stays below ${f(FREIGHT_LIMIT, 0)} EUR a tonne, and the ethylene has to be there.\n\n`
      + "Then ask the question of section 5 at both places: who buys the caustic soda?  The figure has the answer in two pairs of bars.  Cheap electricity, with the freight paid, moves the result by some seventy euros.  The caustic buyer moves it by about five hundred.  A cell room belongs where both its products have customers.  Cheap electricity comes after that.\n\n"
      + "The trade table shows the same logic at the scale of continents.  Methanol and urea carry gas inside them and travel well, so they are made where gas is cheap and Europe imports them.  Chlorine and hydrogen are made where they are used.  In between lie the links that decide where a plant stands: the coupled product that must be sold, and the cargo that can be moved.",
    leadsTo: { tool: "chemical-competition", toolLabel: "Competition", stepTitle: "Integration",
      body: "That section asks when the owner of one link should also own the link before it." },
  },
];

export const NETWORK_LIMITS: readonly LessonLimit[] = [
  { id: "unit-values", title: "Unit values are not prices",
    body: "A unit value is a yearly mean of what was sold, over all grades and contracts.  It does not see what a site uses itself, and that is most of the chlorine, the hydrogen and the vinyl chloride.  Figures that Eurostat rounded lie within the range it states; they keep two digits, and a year whose range is wider than a factor of two is left out." },
  { id: "recipes", title: "Four teaching flowsheets",
    body: "The recipes belong to designed plants of this simulator, not to plants that run.  The recipe of the cell is that of the reaction equation; real cells make 1.07 to 1.13 t of caustic soda for each tonne of chlorine.  The links from benzene to aniline and from ethylene to PVC use the least feed of the equation, with no loss." },
  { id: "spreads", title: "A spread is no profit",
    body: "No spread and no margin of the chapter contains capital, fixed cost or a contract.  The electricity of the cell is the middle value of a survey published in 2014, at the mean price paid by the largest users in the EU.  A plant with a long contract pays another price." },
  { id: "park", title: "Three plants that nobody designed as a site",
    body: "The three plants have the sizes in which they are shipped with the simulator.  The cost of pipes, of cleaning the hydrogen and of an unreliable supply is left out.  The limit on the steam takes constant heat capacities and looks at one steam level only." },
  { id: "freight", title: "Freight and saving are invented",
    body: "The freight of 40 EUR/t is synthetic and the 50 EUR/MWh of section 8 is an assumption.  They show how the comparison works.  The walk of a price is linear: no plant changes its feed when a price moves." },
];

export function networkQuiz(): QuizQuestion[] {
  const y = YEAR;
  return [
    { id: "network-seesaw", steps: [4], origins: ["page"],
      q: "The cost of running a cell room has not changed, and chlorine now sells for more. What is the lowest caustic soda price the owner can accept?",
      options: ["a higher one than before", "the same one", "a lower one than before", "none: caustic soda always covers its own share of the cost"], correct: 2,
      feedback: "Only the sum of the two has to cover the cost.  What chlorine brings in addition, caustic soda no longer has to.  In 2022 both rose, but the electricity had risen as well.",
      hint: "Move the point up in the figure and look at its distance from the line.", hintStep: 4 },
    { id: "network-ratio", steps: [4], origins: ["engine"],
      q: "What fixes the tonnes of caustic soda made with each tonne of chlorine?",
      options: ["the two electrons that make one molecule of chlorine", "the voltage of the cell", "the current density", "the strength of the brine"], correct: 0,
      feedback: "Two electrons make one molecule of chlorine and two of caustic soda.  Voltage, current density and brine change the electricity.",
      hint: "Ask what changes the electricity and what changes the atoms.", hintStep: 4 },
    { id: "network-walk", steps: [2], origins: ["engine", "page"],
      q: "Hydrogen becomes 1 EUR/kg dearer. By how much does the cost of urea rise?",
      options: [`${f(1, 2)} EUR/kg`, `${f(NH3_UREA, 2)} EUR/kg`, `${f(H2_NH3, 2)} EUR/kg`, `${f(H2_NH3 * NH3_UREA, 2)} EUR/kg`], correct: 3,
      feedback: `The shock passes two recipes: ${f(H2_NH3, 3)} kg of hydrogen for ammonia, then ${f(NH3_UREA, 3)} kg of ammonia for urea.  The other answers forget one of them or both.`,
      hint: "Multiply along the chain.", hintStep: 2 },
    { id: "network-off", steps: [3], origins: ["page"],
      q: "At sold unit values the spread from toluene to benzene was negative in every year shown. What does that say about the route?",
      options: ["the statistics must be wrong", "it stands idle, and it stops benzene from rising far above toluene", "it is paid for by a subsidy", "its recipe must be wrong"], correct: 1,
      feedback: `In ${y} the toluene for one tonne of benzene was worth ${f(-spread("benzene", y), 0)} EUR more than the benzene.  Nobody runs the unit for that.  If benzene rises enough the unit starts, and so it limits the price.`,
      hint: "Think of a unit that can be switched on.", hintStep: 3 },
    { id: "network-travel", steps: [7], origins: ["reference"],
      q: `In ${y}, ${g(tradeShare("chlorine"), 1)} % of the chlorine made in the EU crossed its border and ${f(tradeShare("dichloroethane"), 0)} % of the dichloroethane. What explains the difference best?`,
      options: ["chlorine is too cheap to ship", "nobody abroad needs chlorine", "one is a toxic gas that needs pressure or cold, the other a liquid at room temperature", "dichloroethane pays no duty"], correct: 2,
      feedback: `The value is not the reason: a tonne of chlorine sold for about ${f(uv("chlorine", y), 0)} EUR and a tonne of dichloroethane for about ${f(uv("dichloroethane", y), 0)}.  Dichloroethane is the form in which chlorine travels.`,
      hint: "Find the two points in the figure and read them on the lower axis.", hintStep: 7 },
    { id: "network-park", steps: [6], origins: ["engine", "page"],
      q: `A flowsheet raises ${f(ANILINE.effluent_kW / 1000)} MW of steam and heats its feed with ${f(ANILINE.feed_kW / 1000)} MW of hot oil. A neighbor offers to buy the steam. What comes first?`,
      options: ["a contract for the steam", "to see whether the hot stream can heat the feed", "a larger steam pipe", "to find a second buyer"], correct: 1,
      feedback: `If the reactor effluent heats the feed, the hot oil is no longer needed and little steam is left.  The most this plant could send out as steam is about ${f(INSIDE.most / 1000, 0)} MW.`,
      hint: "Look at the two longest bars of the figure.", hintStep: 6 },
    { id: "network-buyer", steps: [5], origins: ["page"],
      q: "The caustic soda buyer has closed, the tanks are full and no other buyer is near. What has to happen?",
      options: ["the caustic soda is sold at whatever it brings, or the cells and the chlorine slow down", "the chlorine continues as before", "the cells are set to make less caustic soda for each tonne of chlorine", "the caustic soda is vented"], correct: 0,
      feedback: `The ratio cannot be changed.  At a caustic price of zero the chlorine of ${y} brought ${f(uv("chlorine", y), 0)} EUR against ${f(powerBill(y), 0)} EUR of electricity.`,
      hint: "The two electrons again.", hintStep: 5 },
  ];
}
export const NETWORK_QUIZ: readonly QuizQuestion[] = networkQuiz();
