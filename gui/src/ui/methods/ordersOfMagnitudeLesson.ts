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
  + "gas, the pressure under a column of water, and the heat that warms a litre against the heat that boils it.  Each is the "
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
    fails: "At a higher gas pressure the density grows and the ratio falls towards one (the pressure card).",
  },
  conductivity: {
    reason: "Heat is carried by the same collisions as momentum, so the ratio resembles the viscosity's; the hydrogen bonds of water raise its conductivity.",
    fails: "A liquid metal conducts by electrons, and the ratio then reverses.",
  },
  "heat-capacity": {
    reason: "Per mole the two heat capacities are of one size; water's small molar mass makes it large per kilogram.",
    fails: "Per unit volume the ratio is the density ratio times this one, and the order reverses in favour of the liquid by several thousand.",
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
      body: "That chapter sets a rule of thumb beside a run of the engine and measures how far the rule is from it.",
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
      + "row states.  For the states of a real gas see the {@equation-of-state|equation of state}.",
    leadsTo: {
      tool: "dimensionless-groups",
      toolLabel: "Dimensionless groups",
      stepTitle: "Three diffusivities with one unit",
      body: "That chapter defines the kinematic viscosity and the thermal diffusivity that the next step puts on one ruler.",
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
      + "chooses, and an estimate is asked first.  The picture is a random walk, and it fails as soon as the fluid "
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
      + "property kernel and each record's own viscosity law; three gases from the reference equations and the package's "
      + "transport block.  What the map shows is the spans of the table below: the liquids differ little in density and "
      + "much in viscosity, the gases differ by their molar mass in density and little in viscosity, and the two clouds "
      + "are several powers of ten apart on one axis and fewer on the other.  Hydrogen has a viscosity but no density row, "
      + "because the property route prints no molar mass yet, and it is listed beside the map and not drawn on it.  The "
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
      body: "That chapter uses the kinematic viscosity of this map in the Reynolds number.",
    },
  },
  {
    n: 5,
    title: "The volume of a gas, a head of water, the unit of energy",
    body: "The molar volume of an ideal gas at atmospheric pressure is one number at two temperatures: the case reads it "
      + "at the freezing point and at room temperature, and the density of any gas near ambient is its molar mass over "
      + "that volume.  The row holds under the case's own hypothesis that the compressibility factor is one; for a state where it is "
      + "not, see the chapter on the {@equation-of-state|equation of state}.  The pressure under a head of water is read "
      + "from the elevation row of a shipped line: the engine's pressure change over the rise it declares, per metre, "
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
    body: "A litre of water from room temperature to its boiling point at atmospheric pressure takes a sensible heat, and "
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
      body: "That chapter reads the dome of water and the latent heat as the entropy difference times the temperature.",
    },
  },
];

export const ORDERS_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "runs",
    title: "Runs of the chapter",
    body: "Every number is read from a table written from the expected files of four shipped cases (water and nitrogen, "
      + "the map of fluids, the boiling and the vapour pressure of water, and the water line of the hydraulics tutorials). "
      + "Nothing runs on the page; the test of the chapter holds the table equal to the files again.",
  },
  {
    id: "arithmetic",
    title: "Arithmetic of the page",
    body: "The page forms quotients and products of engine rows (the ratios, the kinematic viscosity, the thermal diffusivity, "
      + "the dimensionless groups, the diffusion time, the spans, the heat and time of the kettle) and rounds each engine "
      + "value to two significant figures.  The heater power, the volume, the shower flow, the higher gas pressure and the head "
      + "of water are inputs the page declares, and the kilowatt-hour is a unit's definition.",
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
    body: "Air as a mixture needs a molar mass that the property route does not print; nitrogen, four fifths of air, "
      + "stands for it.  The gas is taken as ideal where the pressure card changes the pressure.",
  },
  {
    id: "unfinished",
    title: "What the chapter does not yet contain",
    body: "The latent heat and the vapour pressure against temperature, the rate of a reaction against temperature, the "
      + "film coefficients, the lines and the size of a plant, the meaning of a logarithmic scale and the recall step "
      + "are the next slice.  The chapter is not yet in the tree.",
  },
];
