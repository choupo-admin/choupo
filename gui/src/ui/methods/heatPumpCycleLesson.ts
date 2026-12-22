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
  How a heat pump works, the chapter, as DATA (tool id `heat-pump-cycle`,
  Thermodynamics family; BACKLOG C776, design
  docs/design/c776-heat-pumps-and-cold-from-steam.md, slice A1: the mechanism,
  the four devices, the first law, the COP and the Carnot bound).

  THE TASK, in one sentence: follow ammonia round the four devices of a
  vapour-compression machine, see why a change of pressure moves heat from cold
  to hot, count what crosses the boundary and ask how much work a reversible
  machine would need.

  THE MECHANISM COMES FIRST (decision 8 of the design): the first step is the one
  idea that answers "how": a liquid boils cold at low pressure and condenses hot
  at high pressure, so the machine's whole job is to change the pressure.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Every value the page shows is a
  row of a live run of steady/power/heatPump01_ammonia_cycle or of the properties
  case props/thermo/refEoS03_ammonia_dome; the COP and the Carnot bound are page
  arithmetic in ONE module (copArithmetic.ts).

  STATUS: live (slices A1-A3).  Steps 1-5 (mechanism, devices, first law, COP,
  Carnot), 6-7 (the T-s and log P-h diagrams), 8 (the exergy ledger), 9 (the cold
  utility), 10 (the working fluid) and 11 (the measured butane splitter), the
  predictions, the quiz and the problems.
\*---------------------------------------------------------------------------*/

import type { LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import {
  COMPARED_IDS, best, compared, copHeating, cycleRow, heatPerKg, suctionPerMW, transcriticalRows, valveShare,
} from "./refrigerantCyclesFacts.js";
import { LAW_READ_ON, dateWords, gwpOf, passesRow, plusDays, prohibitionsFor, quotaKgPerTonne, row } from "./refrigerantLawFacts.js";
export type { LessonStep };

export const HEATPUMP_OPENING = "A heat pump or a refrigerator moves heat from a cold place to a hot one, against the "
  + "direction heat flows by itself, and does it with a fluid that never leaves the machine.  The fluid boils in the cold "
  + "place, is compressed, condenses in the hot place and is let down again.  The chapter follows the fluid round its "
  + "four devices, counts the energy that crosses the boundary of the loop, divides what is moved by what is paid for, "
  + "and compares that ratio with the best any machine could reach between the same two temperatures.  Every number is "
  + "a row of one engine run.";

export const HEATPUMP_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Why the fluid boils cold and condenses hot",
    defines: [
      { id: "vapour-compression-cycle", name: "Vapour-compression cycle",
        terms: ["vapour-compression cycle", "vapour compression cycle", "refrigeration cycle"] },
    ],
    body: "The vapour-compression cycle rests on one fact about every pure fluid.  A liquid boils at the temperature where its {@vapour-pressure|vapour pressure} equals the pressure above it, and "
      + "a vapour condenses at the same temperature when the pressure is the same.  The {@saturation|saturation} line of the "
      + "working fluid therefore ties a temperature to every pressure: low pressure, low boiling temperature; high pressure, "
      + "high condensing temperature.  A machine that holds the fluid at a low pressure in one exchanger and at a high pressure "
      + "in the other makes the fluid boil colder than the place it takes heat from and condense hotter than the place it "
      + "gives heat to.  Heat then flows INTO the boiling fluid from the cold place and OUT of the condensing fluid to the hot "
      + "place, each down its own temperature difference; the fluid carries it uphill between the two.  The boiling takes the "
      + "{@latent-heat|latent heat} of the fluid and the condensing gives it back.  What the machine must do is "
      + "change the pressure: a compressor raises it and a valve lowers it.  The table reads the two pressures of the run "
      + "from the properties case, at the two saturation temperatures the cycle declares, and sets them beside the pressures "
      + "the cycle's streams carry.",
    note: "The properties case and the cycle case are two engine runs of the same fluid on the same reference equation; their "
      + "pressures are the same number, read twice.",
  },
  {
    n: 2,
    title: "The four devices",
    defines: [
      { id: "throttling", name: "Throttling",
        terms: ["throttling", "expansion valve"] },
    ],
    body: "Four devices close the loop.  The EVAPORATOR takes heat from the cold place and boils the fluid at the low "
      + "pressure.  The COMPRESSOR raises the vapour to the high pressure and, because the work it absorbs ends in the fluid, "
      + "leaves it hotter than the condensing temperature.  The CONDENSER gives the heat to the hot place, first cooling the hot "
      + "vapour to its condensing temperature and then condensing it.  The EXPANSION VALVE lets the liquid down to the low "
      + "pressure: it exchanges neither work nor heat with its surroundings, so the enthalpy of the fluid is the same "
      + "before and after, and this expansion is called throttling.  The temperature falls on the way because part of the liquid "
      + "flashes into vapour and takes its latent heat from the rest.  The fraction that flashes is the {@vapour-quality|vapour "
      + "quality} of the stream leaving the valve, and the {@lever-rule|lever rule} on enthalpy between the saturated liquid "
      + "and the saturated vapour of the low pressure gives it a second time: the table sets the engine's vapour fraction beside "
      + "that route.  The evaporator and the condenser keep their pressure; the compressor and the valve change it.",
    formula: String.raw`h_\mathrm{valve,in} = h_\mathrm{valve,out}, \qquad x = \frac{h - h_\mathrm{L}}{h_\mathrm{V} - h_\mathrm{L}}`,
    where: [
      { sym: "h_\\mathrm{valve,in}", means: "Specific enthalpy of the liquid entering the valve (state 1).", unit: "kJ/kg" },
      { sym: "h_\\mathrm{valve,out}", means: "Specific enthalpy of the wet vapour leaving the valve (state 2).", unit: "kJ/kg" },
      { sym: "x", means: "Vapour fraction of the stream leaving the valve, by the lever rule.", unit: "-" },
      { sym: "h", means: "Specific enthalpy of the stream leaving the valve.", unit: "kJ/kg" },
      { sym: "h_\\mathrm{L}", means: "Specific enthalpy of the saturated liquid at the low pressure.", unit: "kJ/kg" },
      { sym: "h_\\mathrm{V}", means: "Specific enthalpy of the saturated vapour at the low pressure.", unit: "kJ/kg" },
    ],
    note: "The specific enthalpy of a state is the page's division of the engine's enthalpy flow by its mass flow; the "
      + "vapour fraction of the valve is the engine's own, and the lever rule is the page's second route to it.",
  },
  {
    n: 3,
    title: "Energy in, energy out",
    body: "Draw the boundary round the four devices.  Three energy flows cross it in {@steady-state|steady state}: the compressor's "
      + "shaft work enters, the evaporator's duty enters as heat from the cold place, and the condenser's duty leaves as heat to the "
      + "hot place.  The engine prints each with the sign of a flow INTO the fluid, so the condenser's is negative.  The fluid "
      + "returns to its starting state after each turn, so nothing accumulates inside the {@system-boundary|boundary} and the "
      + "three flows add to zero: the heat delivered at the hot end is the work paid for PLUS the heat picked up at the cold "
      + "end.  Nothing is created; the machine moves heat, and the work only pays for the move.  The engine writes the same "
      + "sum on the plant boundary, and what is left over is the {@balance-closure|closure} of the loop; the table shows both.",
    formula: String.raw`\dot W + \dot Q_\mathrm{e} + \dot Q_\mathrm{c} = 0`,
    where: [
      { sym: "\\dot W", means: "Shaft power of the compressor, into the fluid.", unit: "kW" },
      { sym: "\\dot Q_\\mathrm{e}", means: "Heat picked up in the evaporator, into the fluid.", unit: "kW" },
      { sym: "\\dot Q_\\mathrm{c}", means: "Heat given up in the condenser (negative: out of the fluid).", unit: "kW" },
    ],
    note: "The valve exchanges nothing, so it adds no term; the compressor is adiabatic by the model, so its heat is zero.",
  },
  {
    n: 4,
    title: "What the work buys: the coefficient of performance",
    defines: [
      { id: "coefficient-of-performance", name: "Coefficient of performance",
        terms: ["coefficient of performance", "COP"] },
      { id: "heat-pump", name: "Heat pump", terms: ["heat pump"] },
    ],
    body: "The same machine serves two purposes and each has its own measure of success.  Used as a refrigerator it sells the "
      + "heat picked up at the cold end; used as a heat pump it sells the heat delivered at the hot end.  In both the price is "
      + "the compressor's work.  The coefficient of performance of each use is the heat sold divided by the work paid for.  "
      + "Because the heat delivered is the work plus the heat picked up, the two coefficients differ by exactly one: the "
      + "heat pump's is the refrigerator's plus one.  The engine prints no coefficient; the page divides two engine numbers by "
      + "one function, so a coefficient shown twice has one value.  A value above one is not a violation of anything: the "
      + "machine moves heat, it does not make it, and an electric resistor, which turns all its work into heat and moves none, "
      + "has the value one.",
    formula: String.raw`\mathrm{COP}_\mathrm{c} = \frac{\dot Q_\mathrm{e}}{\dot W}, \qquad \mathrm{COP}_\mathrm{h} = \frac{-\dot Q_\mathrm{c}}{\dot W} = \mathrm{COP}_\mathrm{c} + 1`,
    where: [
      { sym: "\\mathrm{COP}_\\mathrm{c}", means: "Coefficient of performance of cooling: heat picked up per unit of work.", unit: "-" },
      { sym: "\\mathrm{COP}_\\mathrm{h}", means: "Coefficient of performance of heating: heat delivered per unit of work.", unit: "-" },
      { sym: "\\dot Q_\\mathrm{e}", means: "Heat picked up in the evaporator.", unit: "kW" },
      { sym: "\\dot Q_\\mathrm{c}", means: "Heat given up in the condenser (negative: out of the fluid).", unit: "kW" },
      { sym: "\\dot W", means: "Shaft power of the compressor.", unit: "kW" },
    ],
    note: "The identity of the last equality is the first law of the previous step divided by the work; the table checks it on the run.",
  },
  {
    n: 5,
    title: "The best a machine could do: the Carnot bound",
    defines: [
      { id: "temperature-lift", name: "Temperature lift", terms: ["temperature lift"] },
    ],
    body: "No machine that moves heat between a cold place and a hot one can have a better coefficient than a reversible one "
      + "working between the same two temperatures.  Taking the heat at the evaporating temperature and giving it at the "
      + "condensing temperature, the reversible machine's coefficients depend on those two temperatures alone: the cold one "
      + "over the difference, and the hot one over the difference.  The difference of the two, the temperature lift, is the "
      + "price of the move: the larger it is, the lower the bound and the lower the coefficient of any real machine, and a "
      + "small lift gives a large coefficient.  The run's coefficient is a fraction of its own bound; what is lost is "
      + "the compressor's irreversibility, which the isentropic efficiency states, the valve's throttling and the cooling "
      + "of the hot vapour to the condensing temperature.  The table gives the bound of cooling and of heating between the "
      + "two saturation temperatures the engine printed, the fraction the run reaches and a check that the run stays below.",
    formula: String.raw`\mathrm{COP}_\mathrm{c,rev} = \frac{T_\mathrm{e}}{T_\mathrm{c} - T_\mathrm{e}}, \qquad \mathrm{COP}_\mathrm{h,rev} = \frac{T_\mathrm{c}}{T_\mathrm{c} - T_\mathrm{e}}, \qquad \Delta T_\mathrm{lift} = T_\mathrm{c} - T_\mathrm{e}`,
    where: [
      { sym: "\\mathrm{COP}_\\mathrm{c,rev}", means: "Coefficient of performance of cooling of a reversible machine.", unit: "-" },
      { sym: "\\mathrm{COP}_\\mathrm{h,rev}", means: "Coefficient of performance of heating of a reversible machine.", unit: "-" },
      { sym: "T_\\mathrm{e}", means: "Evaporating temperature, absolute.", unit: "K" },
      { sym: "T_\\mathrm{c}", means: "Condensing temperature, absolute.", unit: "K" },
      { sym: "\\Delta T_\\mathrm{lift}", means: "Temperature lift between the condensing and the evaporating temperature.", unit: "K" },
    ],
    note: "The bound is taken between the temperatures of the fluid; a machine whose exchangers need a temperature difference "
      + "to move heat has a larger lift between the places it serves and a lower coefficient.",
  },
  {
    n: 6,
    title: "The cycle on the T-s diagram",
    body: "A cycle drawn with temperature upward and specific {@entropy|entropy} across shows where the heat moves and where entropy is "
      + "made.  The dome is the saturation line of ammonia from the properties case; the four states take their entropy from "
      + "the engine's entropy ledger, each divided by the mass flow.  The evaporator is a horizontal line at the low "
      + "temperature, and the heat picked up per kilogram is the area under it, the temperature times the entropy gained.  "
      + "The compressor moves the state to the right and up: the work it absorbs raises the temperature, and its "
      + "irreversibility adds entropy beyond the isentropic line.  The condenser first cools the hot vapour down to the "
      + "condensing temperature and then condenses it along a horizontal line.  The valve moves the state right at constant "
      + "enthalpy and drops the temperature: the entropy made there is the loss the valve costs.  With {@superheat|superheat} "
      + "the evaporator line continues beyond the dome, and with {@subcooling|subcooling} the liquid leaves the condenser below "
      + "its saturation temperature.  The paths of the compressor and of the valve are drawn dashed: the engine prints their "
      + "end states, and the line between is the page's straight segment.",
    note: "The condensing line and the evaporating line are the engine's saturation rows of the properties case; the dashed "
      + "segments join end states the engine printed.",
  },
  {
    n: 7,
    title: "The cycle on the log P-h diagram",
    body: "Refrigeration engineers draw the cycle with the logarithm of the pressure upward and the specific enthalpy across.  "
      + "The two exchangers are horizontal lines, because each holds its pressure; the valve is a vertical line, because it "
      + "keeps the enthalpy; the compressor is a slanted line.  The three lengths are the three energies per kilogram of "
      + "fluid: the evaporator's line is the heat picked up, the compressor's horizontal extent is the work, and the "
      + "condenser's line is the heat delivered, equal to the sum of the other two.  The table gives each length as the "
      + "engine's duty divided by the circulating mass flow, and the check that the lengths add.  A longer evaporator line "
      + "and a shorter compressor line mean a better coefficient of performance.",
    formula: String.raw`q_\mathrm{e} = h_3 - h_2, \qquad w = h_4 - h_3, \qquad q_\mathrm{c} = h_4 - h_1 = q_\mathrm{e} + w`,
    where: [
      { sym: "q_\\mathrm{e}", means: "Heat picked up per kilogram of fluid in the evaporator.", unit: "kJ/kg" },
      { sym: "w", means: "Compressor work per kilogram of fluid.", unit: "kJ/kg" },
      { sym: "q_\\mathrm{c}", means: "Heat delivered per kilogram of fluid in the condenser.", unit: "kJ/kg" },
      { sym: "h_1", means: "Specific enthalpy of the liquid leaving the condenser (state 1).", unit: "kJ/kg" },
      { sym: "h_2", means: "Specific enthalpy of the wet vapour leaving the valve (state 2).", unit: "kJ/kg" },
      { sym: "h_3", means: "Specific enthalpy of the vapour leaving the evaporator (state 3).", unit: "kJ/kg" },
      { sym: "h_4", means: "Specific enthalpy of the vapour leaving the compressor (state 4).", unit: "kJ/kg" },
    ],
    note: "The valve keeps the enthalpy, so the heat per kilogram picked up equals the difference between the enthalpy of the vapour and of the liquid before the valve.",
  },
  {
    n: 8,
    title: "Where the work goes: the exergy ledger",
    body: "The first law counts energy and loses no kilojoule.  The second law counts what the energy could still do.  The "
      + "engine's {@exergy|exergy} ledger prices every heat at the temperature of the unit that exchanges it against the temperature of the "
      + "surroundings and lists, per unit, the {@exergy-destruction|exergy destroyed} by irreversibility.  The work paid for ends in three places: "
      + "the exergy of the cold that was delivered, the exergy of the heat rejected, and the sum of what the four devices "
      + "destroyed.  The sum of the three equals the work.  Which of the first two is the product depends on the use: a "
      + "refrigerator sells the first and a heat pump the second, and the ledger's plant line, which counts both, is not the "
      + "efficiency of either.  The compressor and the valve destroy exergy by irreversibility; the evaporator and the condenser by "
      + "their temperature difference, which the model sets to zero for the evaporator.  The fraction of the Carnot value in step "
      + "five and the exergy fractions here differ because the Carnot value is taken between the fluid's own temperatures and the "
      + "exergy against the surroundings.  The ledger takes the heat at the temperature of the stream, which is below the room "
      + "that gives it, so the exergy of the cold is a lower bound.",
    formula: String.raw`\dot W = \dot E_\mathrm{cold} + \dot E_\mathrm{rej} + \sum_i \dot E_{\mathrm{d},i}`,
    where: [
      { sym: "\\dot W", means: "Shaft power of the compressor.", unit: "kW" },
      { sym: "\\dot E_\\mathrm{cold}", means: "Exergy of the heat picked up in the evaporator, delivered to the cold place.", unit: "kW" },
      { sym: "\\dot E_\\mathrm{rej}", means: "Exergy of the heat given up in the condenser.", unit: "kW" },
      { sym: "\\dot E_{\\mathrm{d},i}", means: "Exergy destroyed in device i: valve, evaporator, compressor or condenser.", unit: "kW" },
    ],
    note: "A device whose destruction rounds to zero is one whose only irreversibility is a temperature difference the case sets to zero.",
  },
  {
    n: 9,
    title: "The price of the cold utility, measured",
    body: "The catalogue's cold utility, evaporating ammonia, prices its cold by a Carnot coefficient of performance between its "
      + "own temperature and the cooling-water return, multiplied by a second-law fraction the record declares.  The number "
      + "behind the multiplication is an assumption of the record.  The cycle of this chapter, run at the lowest evaporating "
      + "temperature of the knobs, which sits at the boiling point of ammonia at atmospheric pressure to the knob's step, and at "
      + "the cooling-water return, gives that fraction as a result.  The table sets the declared fraction beside the run's.  "
      + "The run leaves out the approach in the exchangers, the pressure drops and the motor, and it ends hot: a single stage "
      + "delivers the vapour at a temperature that real machines avoid by compressing in two stages with cooling between, "
      + "and the table gives the temperature the run reached.  The record is quoted for comparison; the page changes nothing "
      + "in it.",
    formula: String.raw`\varphi = \frac{\mathrm{COP}_\mathrm{c}}{\mathrm{COP}_\mathrm{c,rev}}, \qquad \mathrm{COP}_\mathrm{c,rev} = \frac{T_\mathrm{e}}{T_\mathrm{c} - T_\mathrm{e}}`,
    where: [
      { sym: "\\varphi", means: "Fraction of the Carnot value the machine reaches.", unit: "-" },
      { sym: "\\mathrm{COP}_\\mathrm{c}", means: "Coefficient of performance of cooling of the run.", unit: "-" },
      { sym: "\\mathrm{COP}_\\mathrm{c,rev}", means: "Carnot coefficient of performance of cooling between the two saturation temperatures of the run.", unit: "-" },
      { sym: "T_\\mathrm{e}", means: "Evaporating temperature printed by the evaporator.", unit: "K" },
      { sym: "T_\\mathrm{c}", means: "Condensing temperature printed by the condenser.", unit: "K" },
    ],
    note: "The record's own Carnot value is the same ratio taken at its declared temperatures.",
  },
  {
    n: 10,
    title: "The working fluid",
    body: "A working fluid for a vapour-compression machine is judged on a few properties that the same engine runs make "
      + "visible.  At the cold end its saturation pressure should be near or above atmospheric, so that air cannot leak "
      + "into the circuit; at the hot end its pressure should stay far below the critical pressure, so that the machine "
      + "stays light and the latent heat stays large; the latent heat should be large, so that little fluid circulates; and its "
      + "vapour at the compressor inlet should be dense, so that the compressor is small.  The last is measured by the heat "
      + "picked up per cubic metre of suction vapour, the volumetric cooling capacity.  The table gives, for each of the "
      + "chapter's measured runs, the evaporating temperature, the saturation pressure, the vapour density, the capacity per cubic "
      + "metre of suction vapour and the temperature at the compressor outlet.  The live runs of this chapter use ammonia, whose record is the reference equation of the catalogue; the group "
      + "of steps after the next one runs other fluids through the same four devices.",
    formula: String.raw`q_\mathrm{vol} = \rho_\mathrm{V}\,(h_\mathrm{V} - h_\mathrm{L})`,
    where: [
      { sym: "q_\\mathrm{vol}", means: "Volumetric cooling capacity: heat picked up per cubic metre of suction vapour.", unit: "kJ/m3" },
      { sym: "\\rho_\\mathrm{V}", means: "Density of the saturated vapour at the evaporating temperature.", unit: "kg/m3" },
      { sym: "h_\\mathrm{V}", means: "Specific enthalpy of the saturated vapour at the evaporating temperature.", unit: "kJ/kg" },
      { sym: "h_\\mathrm{L}", means: "Specific enthalpy of the saturated liquid at the condensing temperature, the state before the valve.", unit: "kJ/kg" },
    ],
    note: "The latent heat of the fluid is the difference of the two saturated enthalpies at one temperature; the capacity here uses the heat picked up by the cycle, which starts from the liquid at the condensing temperature.",
  },
  {
    n: 11,
    title: "Which fluid may be used: three questions",
    defines: [
      { id: "refrigerant", name: "Refrigerant", terms: ["refrigerant", "working fluid of a heat pump"] },
      { id: "natural-refrigerant", name: "Natural refrigerant", terms: ["natural refrigerant", "natural alternative"] },
    ],
    body: "A {@vapour-compression-cycle|vapour-compression} machine runs on a refrigerant, and choosing one asks three "
      + "questions: does the fluid move heat well on the declared cycle, may it be sold and used where the machine stands, and "
      + "is it safe in the place where it can leak.  The law answers the second through the molecule's effect on the climate, "
      + "and the safety standards answer the third through flammability and toxicity.  The group of steps that follows reads "
      + "the second and the third from the texts, with the article or annex point of every row and the date of the reading on "
      + "the screen.  The energy comparison of the fluids, the first question, comes first: one run of the cycle per fluid, "
      + "recorded from the engine.  The regulation names the natural alternatives to fluorinated gases itself: air, carbon "
      + "dioxide, ammonia, hydrocarbons and water.",
    note: "The recital that names the natural alternatives is a row of the reading, quoted in the next steps' source list.",
  },
  {
    n: 12,
    title: "The same machine, other fluids",
    body: "The first question is answered by running the machine again with another fluid in it.  Each run keeps the four "
      + "devices, the circulating mass flow, the temperature of evaporation, the temperature at which the heat is delivered and the "
      + "compressor's declared isentropic efficiency; only the fluid and its {@equation-of-state|equation of state} change.  The two "
      + "pressures are then whatever the fluid's saturation line puts at those two temperatures.  The coefficient of performance of "
      + "heating is the heat delivered over the shaft work, and its share of the reversible value between the same two "
      + "temperatures measures how close the run comes to the bound.  Ammonia appears twice, on its reference equation and on the "
      + "cubic equation used for every other fluid: the difference of those two rows is the measured size of the bias of the cubic, "
      + "and a difference between fluids smaller than that bias is read as equal.",
    formula: String.raw`\mathrm{COP}_\mathrm{h} = \frac{\dot Q_\mathrm{h}}{\dot W}, \qquad \phi = \frac{\mathrm{COP}_\mathrm{h}}{T_\mathrm{h}/(T_\mathrm{h}-T_\mathrm{c})}`,
    where: [
      { sym: "\\mathrm{COP}_\\mathrm{h}", means: "Coefficient of performance of heating.", unit: "-" },
      { sym: "\\dot Q_\\mathrm{h}", means: "Heat delivered by the fluid at the hot end.", unit: "kW" },
      { sym: "\\dot W", means: "Shaft work of the compressor.", unit: "kW" },
      { sym: "\\phi", means: "Share of the Carnot value reached.", unit: "-" },
      { sym: "T_\\mathrm{h}", means: "Temperature at which the heat is delivered.", unit: "K" },
      { sym: "T_\\mathrm{c}", means: "Temperature of evaporation.", unit: "K" },
    ],
    note: "The efficiency of a real compressor depends on the fluid and on the pressure ratio; the runs declare one value for all, so the table compares the fluids' thermodynamics and nothing about real machines.  Each record's review state is shown: a fluid marked interim has property constants that are not yet checked against primary sources.",
  },
  {
    n: 13,
    title: "Size: heat per cubic metre of suction vapour",
    defines: [
      { id: "volumetric-heating-capacity", name: "Volumetric heating capacity",
        terms: ["volumetric heating capacity"] },
    ],
    body: "A compressor swallows a volume of vapour, and its size follows that volume.  The volumetric heating "
      + "capacity is the heat delivered per cubic metre of vapour drawn at the compressor inlet: heat per kilogram times the "
      + "density of the suction vapour.  A fluid of light molecules carries much heat per kilogram and little mass per cubic "
      + "metre, so the two partly cancel; counted per kilomole, the fluids are far closer to each other than counted per kilogram.  "
      + "The last column gives the suction volume flow that one megawatt of heat asks, which is what the size and cost of the "
      + "compressor follow.",
    formula: String.raw`q_\mathrm{v} = q_\mathrm{h}\,\rho_\mathrm{V}, \qquad \dot V = \frac{\dot Q_\mathrm{h}}{q_\mathrm{v}}`,
    where: [
      { sym: "q_\\mathrm{v}", means: "Volumetric heating capacity.", unit: "kJ/m3" },
      { sym: "q_\\mathrm{h}", means: "Heat delivered per kilogram of fluid.", unit: "kJ/kg" },
      { sym: "\\rho_\\mathrm{V}", means: "Density of the saturated vapour at the compressor inlet.", unit: "kg/m3" },
      { sym: "\\dot V", means: "Volume flow of vapour at the compressor inlet.", unit: "m3/s" },
      { sym: "\\dot Q_\\mathrm{h}", means: "Heat delivered per unit time.", unit: "kW" },
    ],
    note: "The suction vapour is saturated in these runs; a superheated suction changes its density and the capacity with it.",
  },
  {
    n: 14,
    title: "The valve's toll",
    body: "The valve drops the pressure and part of the liquid flashes.  The vapour made there has not evaporated in the cold "
      + "place, so it carries no heat, and the {@entropy|entropy} made by the throttle is work lost.  The nearer the rejection "
      + "temperature stands to the {@critical-point|critical temperature} of the fluid, the smaller the latent heat of the liquid before "
      + "the valve and the larger the flash.  The table gives the critical temperature of each record, the ratio of the rejection "
      + "temperature to it, the vapour fraction after the valve and the {@exergy|exergy} the valve destroys, as a share of the shaft work; "
      + "the chart sets the last against the ratio.",
    formula: String.raw`\delta_\mathrm{v} = \frac{\dot E_\mathrm{d,valve}}{W}, \qquad \theta = \frac{T_\mathrm{h}}{T_\mathrm{crit}}`,
    where: [
      { sym: "\\delta_\\mathrm{v}", means: "Share of the shaft work destroyed in the valve.", unit: "-" },
      { sym: "\\dot E_\\mathrm{d,valve}", means: "Exergy destroyed in the valve, from the run's exergy ledger.", unit: "kW" },
      { sym: "W", means: "Shaft work of the compressor.", unit: "kW" },
      { sym: "\\theta", means: "Rejection temperature over the critical temperature.", unit: "-" },
      { sym: "T_\\mathrm{h}", means: "Temperature at which the heat is delivered.", unit: "K" },
      { sym: "T_\\mathrm{crit}", means: "Critical temperature of the fluid, a constant of its record.", unit: "K" },
    ],
    note: "The order of the points is close to the order of the coefficients; a fluid with a hot outlet loses work in the condenser too.",
  },
  {
    n: 15,
    title: "Hot discharges and wet isentropes",
    body: "The shape of the saturated vapour line decides where the compressor ends.  A fluid whose isentrope from the "
      + "saturated vapour climbs steeply above the condensing temperature leaves very hot: the oil and the materials limit it, "
      + "and the condenser must first cool the gas.  A fluid whose isentrope stays near the saturation line, or enters the "
      + "two-phase region, would compress wet, and such machines run with a {@superheat|superheat} at the suction.  The table sets "
      + "the isentropic outlet beside the real outlet and marks the rows whose isentropic end lies below the condensing "
      + "temperature.",
    note: "A marked row is a reading to keep with care: the isentropic end is inside the dome and the run prices it on the vapour branch.",
  },
  {
    n: 16,
    title: "Carbon dioxide does not condense above its critical temperature",
    defines: [
      { id: "transcritical-cycle", name: "Transcritical cycle", terms: ["transcritical cycle"] },
    ],
    body: "Carbon dioxide has a critical temperature below the sink of the other runs, so at that sink no condensing pressure "
      + "exists, and the engine answers a request for one with the sentence shown with the table.  Below the critical temperature the fluid condenses as any other "
      + "does.  Above it the machine works as a transcritical cycle: evaporation below, and above a "
      + "gas cooler that cools a dense fluid through a glide of temperature, with no latent heat.  The high "
      + "pressure is then a free choice, not fixed by the sink, and the coefficient of performance has a best value among the "
      + "recorded pressures: too low a pressure leaves little enthalpy difference in the cooler, too high a pressure costs work.",
    note: "The engine also announces that its saturation-curve helper is continued numerically above the critical temperature while the transcritical runs are solved; the rows shown are solved on the reference equation itself.  The share of Carnot is formed only where the heat leaves at one temperature.",
  },
  {
    n: 17,
    title: "Why the law looks at the molecule: global warming potential",
    defines: [
      { id: "global-warming-potential", name: "Global warming potential", terms: ["global warming potential", "GWP"] },
      { id: "co2-equivalent", name: "CO2 equivalent", terms: ["CO2 equivalent", "tonnes of CO2 equivalent"] },
      { id: "fluorinated-greenhouse-gas", name: "Fluorinated greenhouse gas", terms: ["fluorinated greenhouse gas", "F-gas", "hydrofluorocarbon"] },
      { id: "hfc-phase-down", name: "Hydrofluorocarbon phase-down", terms: ["phase-down", "HFC quota"] },
    ],
    body: "The regulation on fluorinated greenhouse gases regulates the molecule through one number, its global "       + "warming potential over 100 years: the warming of one kilogram of the gas relative to one kilogram of carbon dioxide.  "
      + "A mass of gas times its potential is a mass of CO2 equivalent, the unit in which the European quota "
      + "for hydrofluorocarbons is counted, so one tonne of quota buys fewer kilograms of a gas the higher its potential.  The annexes "
      + "print the potentials of the fluorinated gases and of the non-fluorinated substances that enter a mixture; the "
      + "hydrofluorocarbons of Annex I use the Fourth Assessment Report of the IPCC for the 100-year value, and the other "
      + "fluorinated gases and the non-fluorinated substances use the Sixth, with the exceptions the annexes mark in their "
      + "footnotes.  The potential of a mixture is the mass-weighted mean of its components, with the annex's own worked "
      + "example.  The table reads every value from the dated reading of the annexes; the columns that follow compare each "
      + "fluid with the thresholds of the prohibitions of the next step, and the last states what a tonne of quota buys.  "
      + "The phase-down of the hydrofluorocarbons in the Union is a ceiling in tonnes of CO2 equivalent that falls "
      + "by period; the second table reads it from Annex VII and divides each period by the base value of 2015.  The Commission "
      + "may amend the potentials by delegated act when a new assessment report appears, so the values are dated too.",
    formula: String.raw`m_\mathrm{fluid} = \frac{m_{\mathrm{CO_2e}}}{\mathrm{GWP}}, \qquad \mathrm{GWP}_\mathrm{mix} = \sum_i w_i\,\mathrm{GWP}_i`,
    where: [
      { sym: "m_\\mathrm{fluid}", means: "Mass of the fluid that a quota expressed in CO2 equivalent buys.", unit: "kg" },
      { sym: "m_{\\mathrm{CO_2e}}", means: "Quota expressed in mass of CO2 equivalent (the table uses one tonne).", unit: "kg" },
      { sym: "\\mathrm{GWP}", means: "Global warming potential of the fluid over 100 years, relative to carbon dioxide.", unit: "-" },
      { sym: "\\mathrm{GWP}_\\mathrm{mix}", means: "Potential of a mixture by Annex VI.", unit: "-" },
      { sym: "w_i", means: "Mass fraction of component i in the mixture.", unit: "-" },
      { sym: "\\mathrm{GWP}_i", means: "Potential of component i, from its annex row.", unit: "-" },
    ],
    note: "Water is not a row of any annex; Annex VI gives a default value for a substance it does not list, and carbon dioxide is the reference of the definition.",
  },
  {
    n: 18,
    title: "What may be placed on the market, and from when",
    body: "Annex IV lists, by type of equipment and by rated capacity, the date from which a product with a fluorinated gas above a "
      + "threshold of potential may not be placed on the market, and Article 11 makes the prohibition the law.  Heat pumps and "
      + "air conditioners sit in points 8 and 9 (self-contained and split), chillers in point 7.  Most rows end with an exception "
      + "for the case where safety requirements at the site of operation call for a fluorinated gas; the equipment is then labelled "
      + "for that use, and the putting into operation after the date needs the operator's evidence of the safety requirement or of "
      + "the earlier placing on the market.  The finder takes the type of equipment, the rated capacity and a date of placing on the "
      + "market and lists the rows that name the equipment, each with its date, its state on the date of the reading, its locator, "
      + "the quoted words and a verdict for the fluid chosen from the table.  Three more rules complete the picture: the "
      + "repair of existing equipment, the one-year rule on the subsequent supply of equipment placed before a date, and the "
      + "prohibition of high-potential gas for the servicing of air-conditioning equipment and heat pumps.",
    note: "A row's verdict is the page's arithmetic on the annex values: a fluid passes a row when its potential is below the row's threshold; a non-fluorinated fluid is outside every row.",
  },
  {
    n: 19,
    title: "Flammable and toxic fluids",
    body: "The fluids that pass the thresholds of the previous step include the natural refrigerants, and several of them are "
      + "flammable or toxic: the regulation says so in its own words when it asks Member States to train and certify the "
      + "people who install and service machines based on such technology.  What the regulation does is bound to its scope: its "
      + "prohibitions are written for the fluorinated gases of its Annexes I to III, and the exception for safety requirements at "
      + "the site refers to requirements set in Union or national law or in a technical standard that has to be applied at the "
      + "location.  The product safety standard for heat pumps and air conditioners is where the charge of a flammable refrigerant "
      + "is limited: its seventh edition added coverage of the refrigerant groups A2 and A3 and new charge limits, and the "
      + "regulation asks Member States to bring national safety standards and building codes in line with it.  The eighth edition, "
      + "the current one, states its own scope.  The charge limits themselves are in an annex of the standard, outside the public "
      + "preview that this reading used, so the page quotes no figure for them.",
    note: "The classes of the refrigerant designation standard are outside this reading; the quoted sentences are the whole of what the law and the product standard are read to say here.",
  },
  {
    n: 20,
    title: "Energy beside the law",
    body: "The two readings meet in one table.  Each fluid carries its coefficient of performance, its volumetric capacity, its "
      + "high pressure and its outlet temperature from the recorded runs, and beside them the global warming potential of the "
      + "dated reading and whether it stands under the two limits that the heat pump's point of Annex IV prints.  The table is read "
      + "across, without a ranking column, on purpose: a fluid that leads in one column trails in another.",
    note: "Flammability and toxicity are read in the step on flammable and toxic fluids; the safety classes of the designation standard are outside this reading.",
  },
  {
    n: 21,
    title: "What is still moving",
    body: "A reading of the law is a photograph.  The Official Journal act is the text that binds, the consolidated text is a reading aid "
      + "that says so of itself, and corrigenda correct the act after publication: the list below is every corrigendum the "
      + "Publications Office listed on the date of the reading, and the one that changed a row of Annex IV is read in full and "
      + "applied.  Three provisions of the regulation itself keep the table open: the Commission's report on the effects of the "
      + "regulation, which evaluates whether alternatives exist for the prohibitions not yet applicable, the delegated power to "
      + "amend the potentials of the annexes, and the Commission's power to authorise an exemption for a limited time on a Member "
      + "State's request.  The product standard has had editions of its own.  A student who needs a date for a real machine checks "
      + "the consolidated text on the day.",
    note: "The nightly check of the project asks the Publications Office for acts that correct or amend the regulation after the date of the reading and warns when it finds one.",
  },
  {
    n: 22,
    title: "A real heat pump: the butane splitter",
    body: "Compressing the vapour that a column already has is the heat pump of distillation: the working fluid is the process "
      + "fluid itself, the lift is the small temperature difference between the top and the bottom of the column plus an "
      + "approach, and the coefficient of performance is high because the lift is small.  The measured butane splitter of the "
      + "tree runs this loop; its compressor work and the duty of its reboiler coil are two rows of its case.  The table "
      + "reads them and divides them with the same function as the ammonia machine above, so a coefficient of performance "
      + "shown in two chapters has one value.  The comparison with the cooling cycle of this chapter is the lift: the splitter "
      + "moves heat across a few kelvin, the ammonia machine across tens.  The exergy and the primary energy of the splitter "
      + "belong to the chapter on the column, which this step does not repeat.",
    leadsTo: { tool: "column-exergy-heat-pump", toolLabel: "Heat pump on a column", stepTitle: "The heat pump: what the loop moves",
      body: "That chapter gives the duty, the work, the exergy and the primary energy of the loop on the butane splitter." },
    note: "The coil duty and the compressor work are golden rows of the case; the coefficient of performance is the page's ratio.",
  },
];

export const HEATPUMP_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "no-losses-outside",
    title: "Pressure held, no approach",
    body: "Each exchanger holds the pressure of its inlet, and the fluid leaves the evaporator and the condenser at exactly "
      + "their saturation temperatures plus the superheat or minus the subcooling of the knobs: the heat moves with zero "
      + "temperature difference across the exchangers, so the coefficients are those of the cycle alone.",
  },
  {
    id: "one-compressor-efficiency",
    title: "One adiabatic compressor",
    body: "The compressor is adiabatic with one isentropic efficiency.  A motor loss, a machine map, a second stage with "
      + "cooling between, an economiser, defrost and part load lie outside the case.",
  },
  {
    id: "one-fluid",
    title: "Live knobs on ammonia, a range cut to its validity",
    body: "The chapter runs ammonia on its reference equation, whose validity ends at a stated temperature.  The knobs cover "
      + "the largest box whose corners all solve and whose compressor outlet stays inside that validity: every corner of it "
      + "is a recorded run whose log carries no extrapolation line, and a point outside the box is outside the equation.  "
      + "Evaporating starts at the boiling point of the fluid at atmospheric pressure, rounded up, so the evaporator is never "
      + "under vacuum.  The comparison of fluids runs other fluids as recorded runs of a cubic equation of state, some of whose records are still interim.",
  },
  {
    id: "saturated-exits",
    title: "Saturated exits unless a knob says otherwise",
    body: "Both exchangers deliver saturated fluid at their exits in the base run; {@superheat|superheat} and "
      + "{@subcooling|subcooling} are knobs.  The page reads the unit rows of the engine's run and never its utility table: "
      + "the auto-allocated utility line of the evaporator belongs to the default allocation, not to the cycle.",
  },
  {
    id: "ledger-lower-bound",
    title: "The exergy of the cold is a lower bound",
    body: "The ledger prices the heat of the evaporator at the temperature of the stream, the coldest of the exchange; a room "
      + "warmer than the refrigerant would give the cold a larger exergy.  The product of a heat pump and the product of a "
      + "refrigerator are declared by the page, and the ledger's plant line counts both.",
  },
  {
    id: "plain-lines",
    title: "Dashed lines are the page's segments",
    body: "The paths of the compressor and of the valve on the diagrams are straight segments between two states the engine "
      + "printed; the condenser's cooling of the hot vapour is a segment between the compressor outlet and the saturated "
      + "vapour of the condensing temperature.  The engine computes the states and not the path between them.",
  },
];

/** The problems of the chapter: the knob values each statement gives are inputs, run live; the numbers of the
 *  worked solutions are rows of those runs (the named runs of heatPumpCycleFacts.NAMED). */
export interface HeatPumpProblem { n: number; title: string; run: string; statement: string }

export const HEATPUMP_PROBLEMS: readonly HeatPumpProblem[] = [
  {
    n: 1, title: "A domestic heat pump", run: "domestic",
    statement: "A house is heated by a heat pump that takes heat from the ground at 5 °C (evaporating at 278.15 K) and delivers it to "
      + "water at 60 °C (condensing at 333.15 K), with the compressor at the efficiency of the base case.  Calculate the "
      + "coefficient of performance of heating, the fraction of the Carnot value it reaches, and the shaft power of the "
      + "compressor for 10 kW of heat delivered (the case circulates 1 kg/s of fluid; the coefficient does not depend on it).",
  },
  {
    n: 2, title: "A freezer cabinet", run: "freezer",
    statement: "A freezer cabinet is held at -30 °C by evaporating the fluid at 243.15 K and rejects to a room at 40 °C "
      + "(condensing at 313.15 K) through a compressor of isentropic efficiency 0.60.  Calculate the coefficient of performance "
      + "of cooling and read the compressor outlet temperature.  Explain why a machine for much colder service is built "
      + "with two stages.",
  },
  {
    n: 3, title: "Subcooling the liquid", run: "subcooled",
    statement: "The liquid leaving the condenser of the base case is cooled a further 5 K before the valve.  Calculate the "
      + "change in the heat picked up in the evaporator, in the work (for the 1 kg/s the case circulates), and in the coefficient of performance of cooling, "
      + "and say why subcooling buys cold for no work.",
  },
  {
    n: 4, title: "A megawatt of cold", run: "base",
    statement: "A cold store needs 1 MW of cold at -10 °C (evaporating at 263.15 K), rejecting at 35 °C (condensing at 308.15 K) "
      + "through the compressor of the base case.  Calculate the shaft power of the compressor (the drive's own loss is not in the case) and the heat rejected "
      + "to the cooling water.",
  },
];

/** Predictions: the condensing temperature raised, and a perfect compressor. */
export const HEATPUMP_PREDICT = {
  hotter: { run: "hotter", rise_K: 25 },
  perfect: { run: "perfect" },
} as const;

const HEATPUMP_BASE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "hp-cop-difference",
    q: "A vapour-compression machine moves heat between the same two temperatures.  How does its coefficient of performance of heating compare with that of cooling?",
    options: ["It is larger by exactly one", "It is smaller by exactly one", "They are equal", "It is larger by the Carnot factor"],
    correct: 0,
    feedback: "The heat delivered at the hot end is the work plus the heat picked up at the cold end.  Divide the first law by the "
      + "work and the heating coefficient is the cooling coefficient plus one; the table of the coefficient of performance checks it on the run.",
    steps: [3, 4],
  },
  {
    id: "hp-largest-destruction",
    q: "Which device of the base run destroys the most exergy?",
    options: ["The expansion valve", "The evaporator", "The compressor", "The condenser"],
    correct: 2,
    feedback: "The ledger of the run lists the exergy destroyed per device: the compressor leads, ahead of the condenser and the valve, "
      + "and the evaporator, whose temperature difference the case sets to zero, destroys none.  A better compressor is the largest single gain.",
    steps: [8],
    hint: "Read the four destruction rows of the ledger.",
    hintStep: 8,
  },
];

// ---- the law quiz and problem: every number and every key is computed from the dated reading --------------------------

const fix = (v: number): string => String(Number(v.toPrecision(3)));
const R32 = row("gwp-hfc-32"), R134 = row("gwp-hfc-134a"), P8B = row("iv-8b"), P9B = row("iv-9b");

export const HEATPUMP_LAW_QUIZ: readonly QuizQuestion[] = (() => {
  const passes = passesRow("hfc-32", P8B);
  const kg = quotaKgPerTonne("hfc-134a");
  const opts = [fix(kg), fix(gwpOf("hfc-134a")), fix(kg * 2), fix(gwpOf("hfc-134a") / 1000)];
  return [
    {
      id: "hp-law-gwp-threshold",
      q: `R-32 has a 100-year global warming potential of ${R32.gwp100Printed} in Annex I.  Placed on the market after ${dateWords(P8B.date!)} in a self-contained heat pump of 10 kW, `
        + "with no safety requirement at the site, does it pass the limit of Annex IV, point 8(b)?",
      options: ["It does not pass: the potential is at or above the limit of the point", "It passes: the potential is below the limit of the point",
        "It passes: only R-134a and R-125 are listed", "The point does not apply to a heat pump of this size"],
      correct: passes ? 1 : 0,
      feedback: `The limit of point 8(b) is a potential of ${P8B.limit!.gwp} or more; the value of R-32 is ${R32.gwp100Printed}, which is ${passes ? "below" : "at or above"} it.  `
        + `The point's own exception for safety requirements at the site raises the limit to ${P8B.safetyGwp}, and then the fluid passes.`,
      steps: [17, 18],
    },
    {
      id: "hp-law-quota",
      q: "One tonne of CO2-equivalent quota is spent on R-134a.  How many kilograms of the gas does it buy?",
      options: opts, correct: 0,
      feedback: `A tonne is 1000 kg of CO2 equivalent, and one kilogram of R-134a counts as ${R134.gwp100Printed} kg of it: 1000 / ${R134.gwp100Printed} = ${fix(kg)} kg.`,
      steps: [17],
    },
    {
      id: "hp-law-operation",
      q: "Does the date of placing on the market alone decide whether an operator may put a machine under one of the safety-exception points into operation after the prohibition date?",
      options: ["No: the operator also needs evidence of the site's safety requirement or of the earlier placing on the market", "Yes: the date of placing is the only test",
        "Yes: operators are exempt from Annex IV", "No: operation is never allowed"],
      correct: 0,
      feedback: "Article 13(19) prohibits the putting into operation after the date unless the operator can show that the safety requirements at the site "
        + "do not permit the lower potential, or that the equipment was placed on the market before the date; Article 11(1), last subparagraph, asks for the same kind of evidence for the later supply of earlier equipment.",
      steps: [18],
    },
  ];
})();

export interface HeatPumpLawProblem { n: number; title: string; statement: string; solution: () => string[]; error: string }

export const HEATPUMP_LAW_PROBLEMS: readonly HeatPumpLawProblem[] = (() => {
  const when = plusDays(P9B.date!, 31);
  const q = { family: "split" as const, circuit: "airToWater" as const, kW: 6 };
  const rows = prohibitionsFor(q).filter((r) => r.date! <= when);
  return [{
    n: 5, title: "A split air-to-water heat pump after the first date",
    statement: `A split air-to-water heat pump of 6 kW is placed on the market on ${dateWords(when)}, filled with R-32.  Which rows of Annex IV apply to it on that date `
      + "and what are the consequences?  Answer for the case with no safety requirement at the site and for the case with one.",
    solution: () => [
      `Rows that name the machine (split, air-to-water, up to and including 12 kW) and whose date has passed on ${dateWords(when)}: ${rows.map((r) => `point ${r.locator.replace("Annex IV, point ", "")} (from ${dateWords(r.date!)})`).join(", ")}.`,
      `R-32 has a potential of ${R32.gwp100Printed}; the limit of point ${P9B.locator.replace("Annex IV, point ", "")} is ${P9B.limit!.gwp} or more, so without a safety requirement at the site the machine is not allowed on the market.`,
      "With a safety requirement at the site the exception applies; the machine is then labelled for that use (Article 12(15)), and its putting into operation after the date needs the operator's evidence (Article 13(19)).",
      `Reading date: ${dateWords(LAW_READ_ON)}; check the consolidated text before relying on a date.`,
    ],
    error: "Reading the exception as a general permission: it applies only where a safety requirement at the site of operation, named on the label, calls for the fluid.",
  }];
})();

// ---- the fluid-comparison quiz and problems: every key is computed from the recorded runs ----------------------

const g3f = (v: number): string => String(Number(v.toPrecision(3)));

export const HEATPUMP_FLUID_QUIZ: readonly QuizQuestion[] = (() => {
  const three = [cycleRow("propane"), cycleRow("isobutane"), cycleRow("r32")];
  const largest = best(three, suctionPerMW);
  const trans = transcriticalRows();
  const bestP = best(trans, copHeating);
  const names = (r: { name: string }): string => r.name;
  return [
    {
      id: "hp-fluid-size", q: "Three fluids deliver the same heat between the same two temperatures.  Which needs the largest swept volume of compressor?",
      options: three.map(names), correct: three.indexOf(largest),
      feedback: "The swept volume follows the heat delivered per cubic metre of suction vapour: the smallest value of that column needs the largest compressor.  "
        + `The suction volume for one megawatt is ${three.map((r) => `${g3f(suctionPerMW(r))} m3/s for ${r.name}`).join(", ")}.`,
      steps: [13],
    },
    {
      id: "hp-fluid-co2", q: "Why does carbon dioxide not condense when it gives its heat at the sink of the other runs?",
      options: ["The sink is above its critical temperature: no condensing pressure exists", "Carbon dioxide cannot be compressed", "The compressor's efficiency is too low", "The pressure would be below atmospheric"],
      correct: 0,
      feedback: `The saturation line ends at the critical temperature, and the sink lies above it.  The high pressure becomes a free choice, and among the recorded pressures the coefficient is highest at ${g3f(bestP.P_high_Pa / 1e5)} bar.`,
      steps: [16],
    },
  ];
})();

/** Problems on the recorded rows: the worked lines are formed from the rows the step tables show. */
export const HEATPUMP_FLUID_PROBLEMS: readonly HeatPumpLawProblem[] = [
  {
    n: 6, title: "The compressor of a 100 kW heat pump",
    statement: "A heat pump must deliver 100 kW of heat between the two temperatures of the comparison.  Calculate the suction volume flow for ammonia, propane and isobutane, "
      + "and say which compressor is the smallest.",
    solution: () => {
      const rows = ["ammonia", "propane", "isobutane"].map(cycleRow);
      return [
        "The suction volume flow is the heat delivered over the volumetric heating capacity of the row.",
        ...rows.map((r) => `${r.name}: 100 kW / ${g3f(r.vhc_kJ_m3)} kJ/m3 = ${g3f(100 / r.vhc_kJ_m3)} m3/s.`),
        `The smallest is ${best(rows, suctionPerMW, false).name}; the mass of fluid circulated is another quantity, ${rows.map((r) => `${g3f(100 / heatPerKg(r))} kg/s of ${r.name}`).join(", ")}.`,
      ];
    },
    error: "Judging the compressor by the heat per kilogram: a compressor swallows volume, and the capacity per cubic metre is the number to read.",
  },
  {
    n: 7, title: "Reading the order of the coefficients",
    statement: "Among the fluids of the comparison, name the one with the highest coefficient of performance of heating and the one with the lowest, and explain the difference from one column of the tables.",
    solution: () => {
      const rows = compared();
      const hi = best(rows, copHeating), lo = best(rows, copHeating, false);
      return [
        `Highest: ${hi.name}, ${g3f(copHeating(hi))}; lowest: ${lo.name}, ${g3f(copHeating(lo))} (${COMPARED_IDS.length} fluids, one declared compressor efficiency).`,
        `The valve column explains much of it: the shares are ${g3f(valveShare(hi))} and ${g3f(valveShare(lo))} of the work.`,
        `The difference between the two ammonia rows, on the reference and on the cubic equation, is ${g3f(Math.abs(copHeating(cycleRow("ammonia")) - copHeating(cycleRow("ammonia-reference"))))}; a difference of that size between fluids is read as equal.`,
      ];
    },
    error: "Ranking real machines from the table: the runs have one declared efficiency, no pressure drop and no approach temperature.",
  },
];

/** The quiz of the chapter: the engine questions, then the questions on the dated reading of the law. */
export const HEATPUMP_QUIZ: readonly QuizQuestion[] = [...HEATPUMP_BASE_QUIZ, ...HEATPUMP_FLUID_QUIZ, ...HEATPUMP_LAW_QUIZ];
