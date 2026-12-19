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

  STATUS: steps 1 to 5 of the design's twelve.  The T-s and log P-h diagrams, the
  exergy ledger, the cold utility, the working fluid and the butane splitter are
  slices A2 and A3; the tool stays `planned` until then, so its homes
  (`defines`) are not yet in the concept index.
\*---------------------------------------------------------------------------*/

import type { LessonStep } from "./lessonStep.js";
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
      + "sum on the plant boundary, and its residual is the {@balance-closure|closure} of the loop; the table shows both.",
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
];

export const HEATPUMP_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "no-losses-outside",
    title: "Pressure held, no approach",
    body: "Each exchanger holds the pressure of its inlet, and the fluid leaves the evaporator and the condenser at exactly "
      + "their saturation temperatures: the heat moves with zero temperature difference across the exchangers, so the "
      + "coefficients are those of the cycle alone.",
  },
  {
    id: "one-compressor-efficiency",
    title: "One adiabatic compressor",
    body: "The compressor is adiabatic with one isentropic efficiency.  A motor loss, a machine map, a second stage, an "
      + "economiser, defrost and part load lie outside the case.",
  },
  {
    id: "one-fluid",
    title: "One fluid, one reference equation",
    body: "The chapter runs ammonia on its reference equation, whose validity ends at a stated temperature; the range of the "
      + "live knobs of a later slice is cut to stay inside it.  Other refrigerants wait for reviewed records and are not "
      + "run here.",
  },
  {
    id: "recorded-states",
    title: "Saturated exits unless a knob says otherwise",
    body: "Both exchangers deliver saturated fluid at their exits in the base run; {@superheat|superheat} and {@subcooling|subcooling} are knobs of a "
      + "later slice.  The page reads the unit rows of the engine's run and never its utility table: the auto-allocated "
      + "utility line of the evaporator belongs to the default allocation, not to the cycle.",
  },
];
