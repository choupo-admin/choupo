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
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  Cold from heat, the chapter, as DATA (tool id `cold-from-heat`, Thermodynamics
  family; BACKLOG C776, design docs/design/c776-heat-pumps-and-cold-from-steam.md,
  chapter B in its REDUCED form, slice B1).

  THE TASK, in one sentence: answer "can steam make cold?" with a yes and the two
  ways, price what the engine can price (the compressor against the pump on water
  at vacuum, the steam of a jet through the Laval chapter's ejector function) and
  draw, without a number, the absorption machine, which the chapter
  `absorption-chiller` (C1061) closes state by state.

  THE ANSWER COMES FIRST (decision 8 of the design): step 1 says yes and names the
  two ways before any device is drawn.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Every value the page shows is a
  row of one live run of steady/power/heatPump02_water_vacuum_cycle, a row of a
  utility record, a stored result of the engine's ejector unit (ejectorUnit.ts), or
  the return of the Laval chapter's own ejector function; the
  heat ratio of the jet and the reversible bound are page arithmetic in
  coldFromHeatFacts.ts.  The heat ratio of an absorption machine is a QUOTATION
  (ABSORPTION_QUOTE there): the machine itself is run in `absorption-chiller`, where
  step 3 and the box under its figure lead (the box names the records of the two pairs).

  STATUS: live.  The absorption half has its own chapter since C1061.  The steam jet
  is worked by hand on a perfect gas and stands beside the engine's ejector unit
  since C777, which showed that the hand model UNDERSTATES the jet: until then the
  chapter said the opposite.
\*---------------------------------------------------------------------------*/

import { coldJetRow } from "./ejectorUnit.js";
import type { LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep };

const n3 = (v: number): string => (v >= 100 ? v.toFixed(0) : String(Number(v.toPrecision(3))));
/** The energy and the velocity of the jet by the two models: the one home of the sentence and of its numbers. */
export const JET_NUMBERS = `the perfect gas gives the motive steam an enthalpy drop of ${n3(coldJetRow("drop").page)} kJ/kg and the jet ${n3(coldJetRow("jet").page)} m/s; `
  + `the engine's ejector unit, on real steam, ${n3(coldJetRow("drop").unit)} kJ/kg and ${n3(coldJetRow("jet").unit)} m/s`;

export const COLD_OPENING = "A plant with low-pressure steam to spare in summer needs chilled water.  The question is whether "
  + "heat can make cold.  It can, in two ways, and both are the vapor-compression machine of the heat-pump chapter with the "
  + "compressor, the expensive device, replaced by something that runs on heat.  The chapter says what the best such machine "
  + "could reach between three temperatures, runs the water half of the machine on the engine to show why the compressor is "
  + "the expensive part and a pump is not, draws the absorption machine, which the next chapter closes state by state, and prices the steam "
  + "jet twice, by hand with the ejector model of the chapter on the Laval nozzle and with the ejector unit of the engine.";

export const COLD_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Yes: heat can drive a refrigerator, in two ways",
    body: "Steam can generate cold.  The figure of the three machines draws the same condenser, valve and evaporator three times; only the "
      + "right-hand side changes.  The vapor-compression machine of the chapter on the {@heat-pump|heat pump} takes its work as "
      + "shaft power at the compressor.  Two machines take the same step with heat instead.  The ABSORPTION machine dissolves the "
      + "cold vapor in a liquid, lifts the solution to the high pressure with a pump, which costs little, and boils the vapor "
      + "out again with steam in a generator.  The STEAM JET machine lets a jet of motive steam entrain the cold vapor and "
      + "compress it in a diffuser, with no moving part.  In each drawing the device to look at is the one that stands across the "
      + "dashed line between the two pressures, because it does the lifting.  The best either could do is bounded by the second law with no "
      + "knowledge of the working fluid: a reversible heat engine between the heat source and the surroundings drives a "
      + "reversible refrigerator between the cold level and the surroundings.  Each of the two factors is one the earlier "
      + "chapters founded, the Carnot factor of heat and the Carnot {@coefficient-of-performance|coefficient of performance} of cooling, so the bound is "
      + "their product, and it needs three temperatures only: the steam, the surroundings and the cold level.  The next figure draws the two "
      + "machines with their arrows to scale, so that the work shows as the narrow passage between the heat and the cold; the plot after the table "
      + "moves the three temperatures.  The table "
      + "takes the steam temperature and the cooling-water return from the utility records and the cold level from the "
      + "evaporator of the run.",
    derivation: [
      { step: "A reversible heat engine takes heat from the source at the steam temperature, rejects heat at the surroundings' "
          + "temperature and delivers work, per unit of heat taken, equal to the Carnot factor of that heat.",
        eq: String.raw`\frac{W}{\dot Q_\mathrm{g}} = 1 - \frac{T_0}{T_\mathrm{g}}` },
      { step: "A reversible refrigerator between the cold level and the surroundings needs that work for each unit of cold it "
          + "moves; its coefficient of performance of cooling is the Carnot value.",
        eq: String.raw`\frac{\dot Q_\mathrm{e}}{W} = \frac{T_\mathrm{e}}{T_0 - T_\mathrm{e}}` },
      { step: "The cold per unit of heat taken from the source is the product of the two ratios.",
        eq: String.raw`\zeta_\mathrm{rev} = \frac{\dot Q_\mathrm{e}}{\dot Q_\mathrm{g}} = \left(1 - \frac{T_0}{T_\mathrm{g}}\right)\frac{T_\mathrm{e}}{T_0 - T_\mathrm{e}}` },
    ],
    formula: String.raw`\zeta_\mathrm{rev} = \left(1 - \frac{T_0}{T_\mathrm{g}}\right)\frac{T_\mathrm{e}}{T_0 - T_\mathrm{e}}`,
    where: [
      { sym: "\\zeta_\\mathrm{rev}", means: "Heat ratio of the reversible heat-driven refrigerator: cold picked up per unit of heat taken from the source.", unit: "-" },
      { sym: "W", means: "Work the reversible heat engine delivers to the reversible refrigerator.", unit: "kW" },
      { sym: "\\dot Q_\\mathrm{g}", means: "Heat taken from the heat source.", unit: "kW" },
      { sym: "\\dot Q_\\mathrm{e}", means: "Cold picked up by the refrigerator at the cold level.", unit: "kW" },
      { sym: "T_\\mathrm{g}", means: "Temperature of the heat source: the supply temperature of the low-pressure steam record.", unit: "K" },
      { sym: "T_0", means: "Temperature of the surroundings, where heat is rejected: the return temperature of the cooling-water record.", unit: "K" },
      { sym: "T_\\mathrm{e}", means: "Temperature of the cold level: the evaporating temperature the evaporator of the run prints.", unit: "K" },
    ],
    leadsTo: { tool: "utilities-heat-quality", toolLabel: "Heating and cooling utilities", stepTitle: "Carnot factor of heat",
      body: "That chapter founds the Carnot factor of heat used here as the work a unit of heat at the steam's temperature is worth, and the work of cold." },
    note: "The bound belongs to no fluid and no device.  A real machine reaches a fraction of it, and the page quotes no value of that fraction.",
  },
  {
    n: 2,
    title: "The compressor is the expensive part: a liquid is cheap to pump",
    body: "The water half of the machine runs on the engine on the IAPWS industrial formulation of water and steam.  Water evaporating at a cold level held under vacuum "
      + "gives the cold; the vapor has to be lifted to the pressure at which it condenses against cooling water.  The "
      + "compressor that does it works on a very large volume of a very thin vapor, and the run prints what that costs in "
      + "kilowatts against the kilowatts of cold.  The glass machine under this text is that loop, with two temperatures to move: its dials "
      + "stand in kilopascals, and everything inside is under vacuum.  Before the picture after it, a guess: how much more vapor does it take in than a machine on ammonia, "
      + "for the same cold?  The answer is a matter of size, since the two compressors ask for nearly the same power.  The same mass of water as LIQUID, lifted across the same two pressures "
      + "by an open pump, costs watts, because a liquid is nearly incompressible and its molar volume is small by a factor "
      + "of the density ratio.  The figure sets the two volumes side by side, each kilogram on the same scale, and the two works under one axis: the "
      + "pump's bar has to be magnified to be seen.  That is the whole idea of absorption: if the vapor can be turned into a liquid at the LOW "
      + "pressure, the lift is nearly free, and what remains is to get the vapor back out of that liquid at the high "
      + "pressure, which takes heat.  The comparison is of equal masses; a real absorption machine pumps a solution of "
      + "several times the mass of the refrigerant, so the saving the table shows is the upper end of what the idea offers.  "
      + "The run's {@vapour-compression-cycle|vapor-compression} loop is that of the heat-pump chapter, on water, and "
      + "its first law closes in the same way.  Water is the {@refrigerant|refrigerant} of this machine, a "
      + "{@natural-refrigerant|natural refrigerant} that is not a fluorinated gas, so the European rules on the "
      + "{@global-warming-potential|global warming potential} of fluorinated gases do not restrict it; the absorption pairs of the next step "
      + "use fluids of the same kind.  The dated reading of those rules is in the section \"Which fluid may be used\" of the heat-pump chapter.",
    formula: String.raw`\dot W_\mathrm{pump} = \dot V\,\Delta P / \eta, \qquad \dot W_\mathrm{comp} = \dot m\,(h_\mathrm{out} - h_\mathrm{in})`,
    where: [
      { sym: "\\dot W_\\mathrm{pump}", means: "Shaft power of the liquid pump (engine kpi of the pump).", unit: "W" },
      { sym: "\\dot V", means: "Volume flow of the liquid water.", unit: "m3/s" },
      { sym: "\\Delta P", means: "Pressure rise from the evaporating pressure to the condensing pressure.", unit: "Pa" },
      { sym: "\\eta", means: "Isentropic efficiency of the pump.", unit: "-" },
      { sym: "\\dot W_\\mathrm{comp}", means: "Shaft power of the compressor (engine kpi of the compressor).", unit: "kW" },
      { sym: "\\dot m", means: "Mass flow of the refrigerant.", unit: "kg/s" },
      { sym: "h_\\mathrm{in}, h_\\mathrm{out}", means: "Specific enthalpy of the vapor entering and leaving the compressor.", unit: "kJ/kg" },
    ],
    leadsTo: { tool: "heat-pump-cycle", toolLabel: "How a heat pump works", stepTitle: "Why the law looks at the molecule: global warming potential",
      body: "That chapter reads the law on working fluids as a dated reading: the potentials, the quota, the prohibitions by type of equipment, flammable fluids and what is still moving." },
    note: "The two rows come from one run: the loop and the open pump line share the case, the mass flow and the two pressures.",
  },
  {
    n: 3,
    title: "Absorption: dissolve, pump, boil out",
    defines: [
      { id: "absorption-refrigeration", name: "Absorption refrigeration",
        terms: ["absorption refrigeration", "absorption chiller", "absorption machine"] },
    ],
    body: "An absorption machine keeps the condenser, the {@throttling|expansion valve} and the evaporator of the vapor-compression loop and "
      + "replaces the compressor with three devices.  The ABSORBER takes the cold vapor into a liquid that is hungry for it, "
      + "and the heat of absorption goes to cooling water.  The SOLUTION PUMP lifts the solution to the high pressure.  The "
      + "GENERATOR, heated by steam, boils the refrigerant out of the solution at the high pressure, and a solution heat "
      + "exchanger returns the heat of the strong solution to the weak one on its way.  Two working pairs are common: water "
      + "as the refrigerant with a lithium bromide solution as the absorbent, which chills water and cannot go below the "
      + "freezing point of water; and ammonia as the refrigerant with water as the absorbent, which reaches below freezing "
      + "and needs a rectifier because water also evaporates in the generator.  The half of the machine with the "
      + "condenser, the valve and the evaporator is the loop of the run above, live.  The figure draws the solution half beside it.  "
      + "Followed upwards from the absorber, the solution crosses the line between the pressures as a liquid, so its pump takes little work; it "
      + "crosses back through a valve after giving its vapor to the condenser.  The two green lines meet in the heat exchanger because one leaves the "
      + "generator hot and the other has to arrive there hot.  The box under the figure says what the engine can calculate of this half.",
    note: "The next section quotes the heat ratio of a typical machine; the limits say why the page quotes it.",
    leadsTo: { tool: "absorption-chiller", toolLabel: "Absorption chiller", stepTitle: "Once around the loop",
      body: "That chapter runs one machine on water and lithium bromide: every temperature, flow and heat, and what limits the generator." },
  },
  {
    n: 4,
    title: "What the heat costs: the heat ratio",
    defines: [
      { id: "heat-ratio", name: "Heat ratio",
        terms: ["heat ratio", "thermal coefficient of performance"], not: ["specific heat ratio"] },
    ],
    body: "A heat-driven machine is paid in heat, so its measure of success is the heat ratio: the cold picked "
      + "up per unit of heat taken from the source.  It is the counterpart of the {@coefficient-of-performance|coefficient "
      + "of performance} of the compressor machine, and the two must not be compared as they stand: one is paid in heat at "
      + "the steam's temperature and the other in shaft work.  The fair comparisons are in {@exergy|exergy}, where each unit of heat is "
      + "weighed by its Carnot factor, or in primary energy, where each unit of work is weighed by the plant that made it.  "
      + "The page shows the reversible bound of the first step, which no machine passes, and the compressor machine's coefficient of "
      + "performance of the run beside it, each marked with its origin.  The heat ratio of a real absorption machine stands "
      + "in the table as a quotation of a verified reference, with the hot water that drives it, at the conditions of that reference; those "
      + "are not the three temperatures of the bound, so the two rows are read as sizes and not divided one by the other.",
    formula: String.raw`\zeta = \frac{\dot Q_\mathrm{e}}{\dot Q_\mathrm{g}}, \qquad \zeta \le \zeta_\mathrm{rev}`,
    where: [
      { sym: "\\zeta", means: "Heat ratio of a heat-driven refrigerator.", unit: "-" },
      { sym: "\\dot Q_\\mathrm{e}", means: "Cold picked up in the evaporator.", unit: "kW" },
      { sym: "\\dot Q_\\mathrm{g}", means: "Heat taken from the heat source (the generator of an absorption machine, the boiler of a jet).", unit: "kW" },
      { sym: "\\zeta_\\mathrm{rev}", means: "The reversible bound of the first step.", unit: "-" },
    ],
    note: "The heat the machine rejects to the cooling tower is the cold plus the heat paid, by the first law.",
  },
  {
    n: 5,
    title: "The steam jet: an ejector for a compressor",
    defines: [
      { id: "steam-jet-refrigeration", name: "Steam-jet refrigeration",
        terms: ["steam-jet refrigeration", "steam jet refrigeration", "steam jet machine"] },
    ],
    body: "The steam jet machine keeps the water half of the loop and replaces the compressor with an ejector: motive steam "
      + "expands through a Laval nozzle, entrains the cold vapor from the evaporator, the two mix and a diffuser lifts the "
      + "mixture to the condenser pressure.  The figure reads from left to right: the motive steam loses pressure and gains velocity, shares that "
      + "velocity with the cold vapor, and the mixture gives the velocity back as pressure.  Where the pressure is lowest the evaporator is "
      + "connected, and that is the whole suction of the machine.  The chapter on the Laval nozzle builds that ejector on a one-dimensional model "
      + "with assumed efficiencies, and this step calls its own function, never a second copy, at the pressure ratio of the "
      + "run and at that chapter's motive steam.  The function returns the entrainment ratio, the mass of cold vapor lifted "
      + "per unit mass of motive steam.  The heat ratio is then the cold per kilogram of cold vapor, which the engine "
      + "prints, times that entrainment ratio, over the heat the boiler spends per kilogram of motive steam, which the "
      + "engine prints for a boiler line of the same case.  The product mixes an engine number with a model number and is "
      + "marked so.  The model treats steam as a dry perfect gas.  Real steam condenses in part inside the nozzle, and what "
      + "condenses gives its {@latent-heat|latent heat} to the jet.  The model leaves that heat out, so it understates the energy of the jet and the "
      + "vapor the jet entrains.  The table sets beside it the ejector unit of the engine, which takes the states of real steam with the "
      + "same three efficiencies: its jet is faster and entrains nearly twice as much cold vapor.  The unit assumes that steam condenses the "
      + "moment it can, and no measured ejector is behind either number, so the heat ratio is an {@order-of-magnitude|order of magnitude} and "
      + "not a design value.",
    formula: String.raw`\zeta_\mathrm{jet} = \omega\,\frac{q_\mathrm{e}}{q_\mathrm{b}}`,
    where: [
      { sym: "\\zeta_\\mathrm{jet}", means: "Heat ratio of the steam jet machine, on the model or on the unit according to the entrainment ratio.", unit: "-" },
      { sym: "\\omega", means: "Entrainment ratio, from the Laval chapter's ejector function or from the engine's ejector unit: kg of cold vapor per kg of motive steam.", unit: "-" },
      { sym: "q_\\mathrm{e}", means: "Cold picked up per kg of cold vapor, from the run: evaporator duty over mass flow.", unit: "kJ/kg" },
      { sym: "q_\\mathrm{b}", means: "Heat the boiler spends per kg of motive steam, from the run: boiler duty over mass flow.", unit: "kJ/kg" },
    ],
    leadsTo: { tool: "laval-nozzle", toolLabel: "Laval nozzle", stepTitle: "The steam ejector",
      body: "That chapter holds the ejector model, its efficiencies and its limits; this step reads its function and its motive steam." },
    note: "Condensing the motive steam as well as the cold vapor adds to what the cooling tower rejects: the jet's condenser takes both.",
  },
  {
    n: 6,
    title: "Which one, when",
    body: "The three machines answer three different situations.  The compressor machine suits a site with cheap electricity and "
      + "no spare heat; its price is shaft work and its ratio is the coefficient of performance of the heat-pump chapter.  The "
      + "absorption machine suits a site with waste heat or spare steam, and the heat need not be steam: hot water below its "
      + "normal boiling point drives a single-stage machine on water and lithium bromide, and a two-stage machine needs a hotter "
      + "source.  Its price is heat and its pump takes watts.  The steam jet machine suits steam, no moving parts and vacuum "
      + "service on water; its price is the motive steam and its limit is the lowest temperature at which water is a "
      + "refrigerant.  Each machine rejects to the cooling tower the cold it moved plus what it was paid, by the first law, and "
      + "the machines paid in heat reject more per unit of cold because the heat paid is larger than the work of a "
      + "compressor.  The figure draws that balance for one unit of cold: the length of each bar is the duty of the cooling tower, and the bar of the "
      + "steam jet is the longest.  The table sets, for each machine, what drives it and what the engine can show.",
    note: "Each cell of the table is an engine row, a page ratio or a quotation of a reference, marked as such.",
  },
];

export const COLD_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "absorption-drawn",
    title: "Absorption is drawn and quoted on this page",
    body: "The heat ratio of the absorption machine is a typical value from a reference, at the conditions of that reference.  The engine holds a "
      + "formulation of lithium bromide in water over the working range of a chiller, and the next chapter closes a machine on it; this page runs the refrigerant "
      + "half only.  Ammonia in water stands in the catalogue as a dilute {@henry-law|Henry constant}, far from the conditions of a generator.",
  },
  {
    id: "jet-model",
    title: "The jet rests on assumed efficiencies, and by hand on a dry perfect gas",
    body: "The entrainment ratio is that of the Laval chapter's one-dimensional model: steam as a dry perfect gas, three assumed "
      + "efficiencies, constant-pressure mixing.  It leaves out the latent heat that condensing steam releases in the nozzle, so it "
      + `understates the energy of the jet: ${JET_NUMBERS}.  The unit removes that error and keeps the rest: the same three assumed efficiencies, `
      + "steam at equilibrium at every point, no geometry.  Neither is held to a measured ejector.",
  },
  {
    id: "water-floor",
    title: "Water as the refrigerant stops at its freezing point",
    body: "The run evaporates water at five degrees Celsius.  Below the freezing point water is ice and the cycle ends; a "
      + "machine for lower temperatures uses ammonia as the refrigerant.  Water at vacuum also needs a very large volume of "
      + "vapor per unit of cold, which is why its compressor is large and its jet is a vacuum device.",
  },
  {
    id: "condenser-load",
    title: "The loop is run, the jet's condenser is not",
    body: "The run closes the loop of a compressor machine on water.  The boiler of the jet is a separate line of the same "
      + "case that heats liquid to the motive state; the case does not condense the motive steam together with the cold "
      + "vapor, so the heat the cooling tower receives from a jet machine is stated by the first law and not run.",
  },
  {
    id: "no-pressure-drop",
    title: "Ideal exchangers",
    body: "Each exchanger holds its pressure and the fluid leaves the evaporator and the condenser at {@saturation|saturation}: no approach "
      + "temperature, no pressure drop, no heat loss, as in the heat-pump chapter.",
  },
];

export const COLD_PROBLEMS: readonly { n: number; title: string; statement: string }[] = [
  {
    n: 1, title: "The bound for chilled water",
    statement: "Steam at the supply temperature of the low-pressure steam record drives a refrigerator that rejects to the "
      + "cooling-water return of its record and chills at the evaporating temperature of the run.  Calculate the Carnot "
      + "factor of the steam, the Carnot coefficient of performance of cooling between the cold level and the surroundings, "
      + "and the reversible heat ratio.  Then calculate the steam heat needed for one megawatt of cold at that reversible "
      + "limit.",
  },
  {
    n: 2, title: "A pump against a compressor",
    statement: "The run lifts a refrigerant mass flow across two pressures with a compressor and, as a separate line, lifts the same "
      + "mass flow of liquid with a pump.  Calculate the ratio of the two shaft powers and the ratio of the two pressures, "
      + "and explain in a sentence why the first is so much larger than the second.",
  },
  {
    n: 3, title: "A steam jet for chilled water",
    statement: "The jet of the chapter, at the motive steam of the Laval chapter, entrains the cold vapor of the run.  With the perfect-gas model, calculate "
      + "the entrainment ratio, the motive steam needed for the mass flow of cold vapor of the run, and the heat ratio of the "
      + "jet.  State which of the three numbers is an engine row and which is the model's, and in which direction the model errs when the steam condenses in the nozzle.",
  },
];

export const COLD_QUIZ: readonly QuizQuestion[] = [
  {
    id: "cold-yes",
    q: "Can heat, such as spare steam, be used to generate cold?",
    options: ["Yes: an absorption machine or a steam jet takes heat where a compressor takes work", "No: cold needs shaft work in every machine", "Only with a compressor driven by a steam turbine", "Only below the freezing point of water"],
    correct: 0,
    feedback: "The first step of the chapter says yes and names the two ways.  Both keep the condenser, the valve and the evaporator of the compressor machine and replace the compressor by something that runs on heat.",
    steps: [1],
  },
  {
    id: "cold-pump-cheap",
    q: "Why does an absorption machine take so little electricity for its pump compared with a compressor?",
    options: ["The pump lifts a liquid, which is nearly incompressible", "The pump runs at lower speed", "The generator does the lifting", "The pump lifts less mass than the compressor"],
    correct: 0,
    feedback: "A liquid has a small volume per unit mass, so lifting it across a pressure difference takes work in proportion to that small volume; the table of Example 2 puts the pump's watts beside the compressor's kilowatts for the same mass and the same two pressures.",
    steps: [2],
  },
  {
    id: "cold-bound",
    q: "What does the reversible heat ratio of a heat-driven refrigerator depend on?",
    options: ["Three temperatures: the heat source, the surroundings and the cold level", "The refrigerant chosen", "The pressure of the generator", "The efficiency of the pump"],
    correct: 0,
    feedback: "The second law bounds the machine with no knowledge of the fluid or of the devices: a reversible engine driving a reversible refrigerator needs the three temperatures only.",
    steps: [1],
  },
  {
    id: "cold-jet-bias",
    q: "Why is the heat ratio of the steam jet on this page an order of magnitude and not a design value?",
    options: ["The ejector model treats steam as a dry perfect gas with assumed efficiencies", "The engine cannot run water", "The cold vapor is not entrained", "The boiler is not on the engine"],
    correct: 0,
    feedback: "The entrainment ratio comes from the model of the Laval chapter, which assumes a dry perfect gas and three efficiencies; real motive steam condenses in part in the nozzle and its latent heat speeds the jet, so the model understates the jet's energy: " + JET_NUMBERS + ".  The engine's unit removes that error and still assumes the three efficiencies.",
    steps: [5],
  },
];
