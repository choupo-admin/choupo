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
      + "metre of suction vapour and the temperature at the compressor outlet.  Other fluids run on the same cycle when their "
      + "records are reviewed; this chapter runs ammonia, whose record is the reference equation of the catalogue.",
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
    title: "One fluid, one reference equation, a range cut to its validity",
    body: "The chapter runs ammonia on its reference equation, whose validity ends at a stated temperature.  The knobs cover "
      + "the largest box whose corners all solve and whose compressor outlet stays inside that validity: every corner of it "
      + "is a recorded run whose log carries no extrapolation line, and a point outside the box is outside the equation.  "
      + "Evaporating starts at the boiling point of the fluid at atmospheric pressure, rounded up, so the evaporator is never "
      + "under vacuum.  Other refrigerants wait for reviewed records.",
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

export const HEATPUMP_QUIZ: readonly QuizQuestion[] = [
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
  {
    id: "hp-condenser-sign",
    q: "The engine prints the duty of the condenser as a negative number.  What does the sign say?",
    options: ["Heat leaves the fluid", "The condenser is broken", "Heat enters the fluid", "The condenser makes work"],
    correct: 0,
    feedback: "The engine prints every duty as a flow into the fluid, so a heat given to the hot place is negative.  The three flows of "
      + "the loop, the work and the two duties, add to zero with the signs the engine prints.",
    steps: [3],
  },
  {
    id: "hp-resistor",
    q: "An electric resistor turns all its electric work into heat.  What is its coefficient of performance of heating?",
    options: ["One", "Larger than the heat pump's", "Zero", "The Carnot value"],
    correct: 0,
    feedback: "A resistor moves no heat from a cold place: the heat delivered is the work paid for, so the ratio is one.  A heat pump "
      + "delivers the work plus the heat it picked up, so its coefficient exceeds one.",
    steps: [4],
  },
];
