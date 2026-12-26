/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE


/*---------------------------------------------------------------------------*\
  The chapter "Orders of magnitude: the numbers an engineer carries", as DATA
  (tool id `orders-of-magnitude`; BACKLOG C665, design
  docs/design/c665-numbers-in-the-head.md, slice K1: steps 1-6, charts C1 and
  C2; slice K2 adds steps 7-11, the recall step, charts C3-C4, quiz, problems).

  NO RESULT NUMBER IS TYPED HERE (rule H-1): every value on the page is a
  golden row read by ordersOfMagnitudeFacts.ts and drawn in a card; the head
  number is the engine value rounded to two significant figures by one rule.
  The prose gives the reason a number has its size and the case where the
  reason stops holding; the numbers stand beside it.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const ORDERS_OPENING = "An engineer is rarely asked for a number to six figures; the usual question is whether a result is "
  + "plausible, and that is answered by a few numbers carried in the head and the reasons for their size.  The chapter takes "
  + "the numbers one at a time: water against a gas, the three transports on one ruler, the fluids on a map, the volume of a "
  + "gas, the pressure under a column of water, and the heat that warms a liter against the heat that boils it.  Each is the "
  + "engine's value of a named state, rounded by one rule, with the reason for its size and the case where that reason fails.  "
  + "Where the page asks for an estimate first, the reader types it before the engine's value appears.";

/** Reason and failure of each of the six ratios of step 2 (prose only; the numbers are drawn from the table). */
export const RATIO_TEXT: Readonly<Record<string, { reason: string; fails: string }>> = {
  density: {
    reason: "A liquid's molecules touch; a gas at atmospheric pressure keeps about ten diameters between them, and ten cubed is a thousand.",
    fails: "The gas density follows the pressure, so the ratio shrinks in proportion: at ten bar it is about a tenth of its atmospheric value (the second row of the pressure card).",
  },
  viscosity: {
    reason: "Momentum crosses a liquid through molecular contact and a gas by flights between collisions, which carry little.",
    fails: "The gas viscosity hardly depends on pressure but rises with temperature, while a liquid's falls steeply: the ratio is for this temperature only.",
  },
  kinematic: {
    reason: "The gas is far less viscous but far lighter, and momentum diffuses as viscosity over density: the gas diffuses it faster.",
    fails: "At a higher gas pressure the density grows and the ratio falls toward one (the pressure card).",
  },
  conductivity: {
    reason: "Heat is carried by the same collisions as momentum, so the ratio resembles the viscosity's; the hydrogen bonds of water raise its conductivity.",
    fails: "A liquid metal conducts by electrons, and the ratio grows by another factor of about a hundred: the collision picture no longer applies.",
  },
  "heat-capacity": {
    reason: "Per mole the two heat capacities are of one size; water's small molar mass makes it large per kilogram.",
    fails: "Per unit volume the ratio is multiplied by the density ratio, and the liquid's lead grows to several thousand.",
  },
  diffusivity: {
    reason: "A molecule crosses a gas by free flights and a liquid by jumping from one cage to the next, which is several decades slower.",
    fails: "The liquid value is for infinite dilution of the solute named, at this temperature; a concentrated or viscous liquid is slower.",
  },
};

export const ORDERS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Estimate, then compute",
    defines: [
      { id: "order-of-magnitude", name: "Order of magnitude",
        terms: ["order of magnitude", "orders of magnitude"] },
    ],
    body: "The order of magnitude of a quantity is its power of ten.  A quantity is first placed there from two or three "
      + "carried numbers, then computed, then the two are compared; a disagreement of a whole power of ten is information about "
      + "the model or about the input, not noise.  The page asks for the estimate first: the reader types a number, and only "
      + "then does the card show the engine's value, the ratio of the two and the distance between them in powers of ten.  "
      + "The number that is carried afterwards is not the engine's value to six figures but the same value rounded to two "
      + "significant figures, by one rule for every row, so that it cannot be tuned to the number remembered.  The engine "
      + "supplies the value; the chapter supplies the reason for its size and the case where the reason stops holding.",
    leadsTo: {
      tool: "rules-of-thumb",
      toolLabel: "Design heuristics",
      stepTitle: "Deviation of a heuristic from a run",
      body: "That chapter sets a {@design-heuristic|rule of thumb} beside a run of the engine and measures how far the rule is from it.",
    },
  },
  {
    n: 2,
    title: "Water and a gas at ambient conditions",
    body: "Water and nitrogen (four fifths of air) at the same temperature and pressure give six ratios, each with its "
      + "reason in the table.  The case reads water from the reference equation of Wagner and Pruss and nitrogen from the one "
      + "of Span and co-workers, so the densities and heat capacities are those of the publications; the viscosities, "
      + "conductivities and diffusivities come from the package's transport block.  The {@kinematic-viscosity|kinematic "
      + "viscosity} is the quotient the page forms, and it is the one that reverses the order of the first two rows: the gas "
      + "carries momentum faster than water although it is much less viscous.  The pressure card changes only the gas pressure "
      + "and says which ratios move, under the declared hypothesis that the gas is ideal, as the case's own compressibility "
      + "row states.  Air is a mixture, and its density is set by the mean molar mass of its molecules: the line under the "
      + "table gives it, a few per cent above nitrogen.  For the states of a real gas see the {@equation-of-state|equation of state}.",
    leadsTo: {
      tool: "dimensionless-groups",
      toolLabel: "Dimensionless groups",
      stepTitle: "Three diffusivities with one unit",
      body: "That chapter defines the two quantities of this unit that the next step puts on one ruler.",
    },
  },
  {
    n: 3,
    title: "One ruler for three transports",
    defines: [
      { id: "diffusion-time", name: "Diffusion time",
        terms: ["diffusion time", "time of diffusion"] },
    ],
    body: "The kinematic viscosity, the {@thermal-diffusivity|thermal diffusivity} and the diffusivity of a solute all carry "
      + "the unit of an area per time, so six numbers from step 2 stand on one logarithmic axis.  The distance between two "
      + "marks is the logarithm of a dimensionless group: viscosity over thermal diffusivity is the {@prandtl-number|Prandtl "
      + "number}, viscosity over diffusivity the {@schmidt-number|Schmidt number}, thermal diffusivity over diffusivity "
      + "the {@lewis-number|Lewis number}.  In a gas the three transports are of one size and the groups are near one; in "
      + "a liquid they are several decades apart.  The diffusion time to cross a length is the page's definition, the "
      + "square of the length over the diffusivity, with no numerical factor; the card gives it for a length the reader "
      + "chooses, and an estimate is asked first.  The picture is a {@random-walk|random walk}, and it fails as soon as the fluid "
      + "moves: the {@peclet-number|Péclet number} then decides, which is why a liquid is stirred.",
    formula: String.raw`t = \frac{L^{2}}{D}`,
    where: [
      { sym: "t", means: "The diffusion time: the page's definition for the time to cross the length, with no numerical factor.", unit: "s" },
      { sym: "L", means: "The length to cross, chosen by the reader.", unit: "m" },
      { sym: "D", means: "The diffusivity of the species, from the case's row.", unit: "m2/s" },
    ],
    leadsTo: {
      tool: "dimensionless-groups",
      toolLabel: "Dimensionless groups",
      stepTitle: "Prandtl, Schmidt and Lewis numbers: ratios of properties",
      body: "That chapter derives the groups whose logarithms are the distances on the ruler.",
    },
  },
  {
    n: 4,
    title: "Fluids on a map",
    body: "Twelve fluids at the same temperature and pressure stand on a map of viscosity against density, both axes "
      + "logarithmic, with the lines of constant kinematic viscosity drawn as diagonals.  Eight liquids come from the "
      + "property kernel and each record's own viscosity law; four gases have the package's viscosity and the density of a "
      + "reference equation, or of the ideal gas for hydrogen.  What the map shows is the spans of the table below: the liquids differ little in density and "
      + "much in viscosity, the gases differ by their molar mass in density and little in viscosity, and the two clouds "
      + "are several powers of ten apart on one axis and fewer on the other.  Hydrogen, the lightest, stands alone "
      + "on the left and hardly lower than the others.  The "
      + "statement fails outside the window of a record's law; every liquid here is inside its own.",
    formula: String.raw`\mu = \nu\,\rho`,
    where: [
      { sym: "\\mu", means: "Dynamic viscosity: the ordinate of the map.", unit: "Pa s" },
      { sym: "\\nu", means: "Kinematic viscosity: constant along each diagonal.", unit: "m2/s" },
      { sym: "\\rho", means: "Mass density: the abscissa of the map.", unit: "kg/m3" },
    ],
    leadsTo: {
      tool: "dimensionless-groups",
      toolLabel: "Dimensionless groups",
      stepTitle: "Reynolds number: inertia against viscous diffusion",
      body: "That chapter uses the kinematic viscosity of this map in its first group.",
    },
  },
  {
    n: 5,
    title: "The volume of a gas, a head of water, the unit of energy",
    body: "The molar volume of an ideal gas at atmospheric pressure is one number at two temperatures: the case reads it "
      + "at the freezing point and at room temperature, and the density of any gas near ambient is its molar mass over "
      + "that volume.  The row holds under the case's own hypothesis that the {@compressibility-factor|compressibility factor} is one; for a state where it is "
      + "not, see the chapter on the {@equation-of-state|equation of state}.  The pressure under a head of water is read "
      + "from the elevation row of a shipped line: the engine's pressure change over the rise it declares, per meter, "
      + "then the page's head, at the density of that line's water at its own temperature.  The kilowatt-hour is the "
      + "definition of a unit and is shown as one: it is exact and no run is behind it.  The card asks for the pressure "
      + "under the head first.",
    leadsTo: {
      tool: "flow-in-a-line",
      toolLabel: "A line of pipe",
      stepTitle: "Mechanical-energy balance between two points of a line",
      body: "That chapter writes the elevation term beside friction and fittings.",
    },
  },
  {
    n: 6,
    title: "Heating water and boiling it",
    body: "A liter of water from room temperature to its boiling point at atmospheric pressure takes a sensible heat, and "
      + "its evaporation takes a {@latent-heat|latent heat} several times larger; on a heater of declared power the "
      + "card gives the two times.  Every water number of the page is read from the one reference equation, at the "
      + "boiling temperature the package finds (one state, one temperature).  The reason is that the heat capacity of "
      + "water times the temperature rise is a small fraction of its latent heat.  The reason fails with pressure: at a "
      + "reduced pressure the boiling point falls, the sensible part shrinks and the latent part grows, and the second "
      + "card shows the saturation rows at a lower temperature; with a solute the boiling point rises, a case the "
      + "page names and does not run.  A shower is the same arithmetic with a declared flow and two declared "
      + "temperatures, the duty being the difference of two enthalpies of one case.  The boiling state is on the "
      + "{@saturation|saturation} line.",
    leadsTo: {
      tool: "pure-fluid-states",
      toolLabel: "States of a pure fluid",
      stepTitle: "Latent heat and the slope of the saturation line",
      body: "That chapter reads the dome of water and the latent heat as the {@entropy|entropy} difference times the temperature.",
    },
  },
  {
    n: 7,
    title: "Latent heat, boiling point and vapor pressure",
    defines: [
      { id: "trouton-rule", name: "Trouton's rule",
        terms: ["Trouton's rule", "entropy of vaporization"] },
    ],
    body: "At the boiling point the molar latent heat divided by the boiling temperature is the entropy of vaporization, and "
      + "Trouton's rule says that it is nearly one number for liquids whose molecules do not associate.  The "
      + "card reads the latent heat and the boiling temperature the package itself finds for toluene, water and ethanol, forms "
      + "the quotient, and shows how far the two liquids with hydrogen bonds lie above the rule: the rule is a statement about "
      + "the order of the liquid, and it fails where the liquid is more ordered than a simple one.  Per kilogram the picture changes: the table divides each molar latent heat by the "
      + "molar mass, and the organic liquids need far less heat than water, because a kilogram of them holds fewer molecules.  The chart then draws "
      + "the {@vapour-pressure|vapor pressure} of the three on a logarithmic axis, against the reciprocal of the "
      + "temperature, where each curve is nearly straight with the slope of the latent heat "
      + "({@clapeyron-equation|Clapeyron equation}), and against the boiling temperature over the temperature, where the "
      + "rule says the three curves nearly coincide.  Each curve is drawn only inside the window of its record's law "
      + "({@antoine-equation|Antoine equation} or its successor), so no point is an extrapolation.  The numbers are the "
      + "page's quotients of engine rows; the curves are a recorded run of the case, which the case's expected file counts "
      + "and does not store.",
    formula: String.raw`\Delta s_{vap} = \frac{\Delta h_{vap}}{T_b}`,
    where: [
      { sym: "\\Delta s_{vap}", means: "The molar entropy of vaporization at the boiling point: the page's quotient.", unit: "J/(mol K)" },
      { sym: "\\Delta h_{vap}", means: "The molar latent heat at the boiling point the package finds.", unit: "J/mol" },
      { sym: "T_b", means: "The boiling temperature at atmospheric pressure, from the boiling temperature the package finds.", unit: "K" },
    ],
    leadsTo: {
      tool: "pure-fluid-states",
      toolLabel: "States of a pure fluid",
      stepTitle: "Latent heat and the slope of the saturation line",
      body: "That chapter derives the latent heat as the temperature times the entropy difference.",
    },
  },
  {
    n: 8,
    title: "Rate and temperature",
    body: "The statement that a rate doubles for every ten kelvin is one point of a surface.  The case writes a first-order "
      + "{@arrhenius-law|Arrhenius law} with one activation energy and evaluates it at four temperatures, two near room "
      + "temperature and two where a plant runs; the preexponential factor is the author's and cancels in every ratio.  "
      + "The ratio of the rate constants for ten kelvin is the page's quotient of two engine rows.  The reason is that the "
      + "logarithm of the rate constant is a straight line in the reciprocal of the temperature, so ten kelvin is a "
      + "smaller step in that variable the hotter the fluid is.  The statement fails with the temperature and with the "
      + "activation energy, and for a mechanism with competing steps, which follows no single line.  The card asks for the "
      + "ratio first.",
    leadsTo: {
      tool: "how-do-we-know-k",
      toolLabel: "Rate constants from experiments",
      stepTitle: "Temperature dependence: the modified Arrhenius law",
      body: "That chapter fits the activation energy that this step takes as given.",
    },
  },
  {
    n: 9,
    title: "Film coefficients and the resistance that governs",
    body: "The {@film-coefficient|film coefficient} of a fluid against a wall is the product of a Nusselt number and the conductivity of the "
      + "fluid over a length ({@nusselt-number|Nusselt number}).  At a {@reynolds-number|Reynolds number} of the same order the Nusselt number "
      + "is of one size for a gas and for a liquid, so the coefficients differ as the conductivities do, as step 2 showed.  "
      + "The chart puts five film coefficients of three shipped exchangers on one logarithmic bar: a gas and water in the "
      + "same tubes, water across a bundle, and steam condensing.  The overall coefficient of "
      + "an exchanger is the reciprocal of the sum of its resistances ({@overall-heat-transfer-coefficient|overall "
      + "coefficient}), because the same heat crosses each layer in turn; the resistance that is largest governs, and the "
      + "card names it from the case's own rows.  The page's sum of the three resistances is compared with the engine's "
      + "overall coefficient, so one quantity is shown with one value.  The picture of resistances in series fails with "
      + "radiation, a parallel path that is not linear in the temperature difference, and with a fin, whose area is not "
      + "common to the two sides.  The {@mass-transfer-coefficient|mass-transfer coefficient} follows from the heat-transfer one by the "
      + "{@chilton-colburn-analogy|Chilton-Colburn analogy}, which fails where form drag adds to skin friction.",
    leadsTo: {
      tool: "heat-between-two-streams",
      toolLabel: "Heat between two streams",
      stepTitle: "Overall coefficient: resistances in series",
      body: "That chapter writes the sum of resistances with the wall and the fouling.",
    },
  },
  {
    n: 10,
    title: "Lines, tanks and the size of a plant",
    body: "Two shipped lines carry fluids whose densities differ by a large factor, a liquid and a gas at pressure, and "
      + "both have nearly the same {@friction-factor|friction factor}, because both flows are turbulent in a commercial "
      + "pipe, where the factor depends weakly on the {@reynolds-number|Reynolds number}.  The card reads the two factors "
      + "and the two densities from the stored results of the two cases.  The first chart draws the curve of the factor "
      + "against the Reynolds number that the pipe unit gives when the flow is multiplied (a recorded run of each line, "
      + "the stored point of each lying on its curve): the factor falls slowly where the flow is turbulent, and the page's quotient "
      + "states by how much over the recorded span.  A well-mixed tank is a "
      + "{@time-constant|time constant}, its volume over its throughput, and the chapter on the tank in time holds its "
      + "run.  The cost of equipment rises with its size less than proportionally; the second chart draws the purchased cost of a stirred tank "
      + "against its volume as the costing pass of a shipped case prints it, with the cost year and the index the engine prints, and beside it the "
      + "line of the plant-cost chapter at the exponent this page declares; the local exponents of the engine's rows are "
      + "page quotients and are not all equal to it.  "
      + "Velocities and pressure drops of practice are in the guide of the reference ranges, not here.",
    leadsTo: {
      tool: "plant-cost",
      toolLabel: "From purchased cost to fixed capital",
      stepTitle: "Purchased cost as a function of size",
      body: "That chapter holds the correlation with its local exponent and its {@validity-range|validity range}.",
    },
  },
  {
    n: 11,
    title: "What a logarithmic scale hides, and what a balance does not prove",
    defines: [
      { id: "logarithmic-scale", name: "Logarithmic scale",
        terms: ["logarithmic scale", "logarithmic axis"] },
    ],
    body: "On a logarithmic scale equal distances are equal ratios.  Three facts follow, each shown by the "
      + "card.  The point halfway between two marks is their geometric mean, not their arithmetic mean.  A ratio that looks "
      + "small on the axis is still a ratio: a factor of two is a third of a power of ten.  And a line that looks straight "
      + "over a few powers of ten proves no power law: the latent heat of water, read from the same reference equation at "
      + "three states, falls with temperature while the vapor-pressure chart of step 7 looks like three straight lines.  "
      + "A last caution is of another kind.  The closure of a balance ({@balance-closure|balance closure}) is not the "
      + "accuracy of a number: the gas cooler of step 9 closes its energy balance to the last digit while its film "
      + "coefficient rests on one correlation, so a number that closes is consistent, not right.",
    leadsTo: {
      tool: "rules-of-thumb",
      toolLabel: "Design heuristics",
      stepTitle: "Deviation of a heuristic from a run",
      body: "That chapter measures how far a rule of thumb lies from a run.",
    },
  },
  {
    n: 12,
    title: "Recall",
    body: "The numbers of the chapter are kept by repeating them.  The card lists nine of them and hides the engine's "
      + "value; the reader types each from memory, and only then does the card show the engine's value, the head number "
      + "(the same value rounded to two significant figures) and the distance in powers of ten.  A recalled number "
      + "that is within a factor of three is useful for a first judgment of a result; one that is further away says "
      + "which step to read again.  Nothing is stored: the page keeps no score.",
  },
];

export const ORDERS_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "runs",
    title: "Runs of the chapter",
    body: "Every number is read from a table written from the expected files of nine shipped cases (water and nitrogen, "
      + "the map of fluids, the boiling and the vapor pressure of water, the rate law at four temperatures, three exchangers, "
      + "and two lines).  The three vapor-pressure curves of step 7 are a recorded run of the case, not stored results: "
      + "the case's expected file holds their point counts.  Nothing runs on the page; the test of the chapter holds the "
      + "table equal to the files again.",
  },
  {
    id: "arithmetic",
    title: "Arithmetic of the page",
    body: "The page forms quotients and products of engine rows (the ratios, the kinematic viscosity, the thermal diffusivity, "
      + "the dimensionless groups, the diffusion time, the spans, the heat and time of the kettle, the entropy of "
      + "vaporization, the ratio of two rate constants, the sum of resistances) and rounds each engine value to two "
      + "significant figures.  The heater power, the volume, the shower flow, the higher gas pressure, the head of water, the "
      + "exponent of the cost rule and the steam of the last problem are inputs the page declares; the kilowatt-hour is a "
      + "unit's definition.  The page runs no physics of its own.",
  },
  {
    id: "water",
    title: "One source for water",
    body: "Water is read from one reference equation throughout the chapter.  The steam tables of other chapters rest on a "
      + "different formulation and differ in the fourth figure; the chapter does not quote them.",
  },
  {
    id: "gas",
    title: "Nitrogen stands for air",
    body: "Nitrogen, four fifths of air, stands for it in the ratios, because one reference equation then gives its density "
      + "and its heat capacity; air's own molar mass and density are given once, as an ideal gas.  The gas is taken as ideal "
      + "where the pressure card changes the pressure.  The latent heats per kilogram of the last table are the records', at "
      + "each boiling point; water's agrees with the reference equation of the kettle to a few parts in ten thousand.",
  },
  {
    id: "drawn",
    title: "What is not drawn",
    body: "The two curves of step ten are recorded runs of shipped cases (the flow of a pipe multiplied; the volume of a stirred tank "
      + "multiplied with its feed), not stored results; the cost curve is one equipment class and one cost year, and the chapters that own the "
      + "live figures keep them.",
  },
];
