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
  Electricity from heat: the steam cycle, the chapter, as DATA (tool id
  `rankine-cycle`, Thermodynamics family; BACKLOG C675, design
  docs/design/c675-rankine-chapter.md, slice R2: sections 3.1 to 3.6 and the
  problems).

  THE TASK, in one sentence: given a heat source and a cooling water, the
  student follows the working fluid through the four devices of a steam
  power plant, writes the energy balance of each and of the cycle, sees why
  part of the heat must be rejected, and reads the cycle on the T-s and h-s
  diagrams, every number from one engine run.

  THE FORM IS A HANDBOOK CHAPTER (lessonDocument.tsx, `form: "handbook"`).
  The problems are open problems with the worked solution apart from the
  statement; the chapter carries no multiple-choice quiz.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Every value the page shows is
  a row of a live run of steady/power/rankine05_condensing_cycle (and of the
  properties case props/steam/steam04_rankine_dome); the problems re-run the
  same case with their own knob values (rankineCycleFacts.ts).
\*---------------------------------------------------------------------------*/

import type { LessonStep } from "./lessonStep.js";
export type { LessonStep };

/** The opening paragraph: the chapter's summary (its one number is drawn beside it). */
export const RANKINE_OPENING = "A steam power plant turns heat into shaft work, and the shaft turns a generator.  "
  + "Water is the working fluid and it never leaves the plant: it is boiled to high-pressure steam, expanded "
  + "through a turbine, condensed and pumped back to the boiler.  The chapter counts what crosses the "
  + "boundary of each of the four devices, adds the four balances into the balance of the cycle, shows why a "
  + "part of the heat must be handed to the cooling water, and reads the same cycle on two diagrams.  Every "
  + "number is a row of one engine run.";

export const RANKINE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The plant in four devices",
    body: "A heat source (a flame, a reactor, a field of mirrors) lies outside the boundary of the cycle.  "
      + "In the BOILER the water receives that heat at high pressure until it is {@superheat|superheated} steam.  The "
      + "steam expands in the TURBINE: it pushes the blades, its pressure and enthalpy fall, and the shaft "
      + "turns a GENERATOR.  The exhausted steam enters the CONDENSER, where cooling water from a river or a "
      + "cooling tower takes the heat that is left and turns the steam back to {@saturation|saturated liquid}.  The PUMP "
      + "raises that liquid to the boiler pressure and the cycle closes.  The liquid is pumped and not the "
      + "vapor compressed because the work of raising the pressure of a flowing liquid is its specific "
      + "volume times the pressure rise, and a liquid has a small specific volume; the compression of a "
      + "gas is treated in the chapter on compression.  Four states number the loop: 1 at the condenser "
      + "outlet, 2 at the pump outlet, 3 at the turbine inlet and 4 at the turbine outlet.  The generator "
      + "is named here and not computed: the engine has a unit for it (an efficiency on the shaft work), "
      + "and the case of this chapter stops at the shaft.",
    note: "The loop is closed, so nothing feeds it: the flow that circulates is fixed by the {@initial-estimate|starting "
      + "value} of the condensate stream and by nothing else.  The page therefore shows the engine's powers "
      + "in kW and, beside them, the same quantities per kg of steam; every kW scales with the circulating "
      + "flow and every kJ/kg does not.",
  },
  {
    n: 2,
    title: "The energy balance of each device",
    body: "Each device is a steady flow system with one stream in and one stream out.  The energy balance of "
      + "the chapter on balances applies to each: heat and work are positive when they enter the device, "
      + "and the enthalpy flow that enters, less the one that leaves, makes up what heat and work do not.  "
      + "The boiler exchanges heat and no work.  The turbine and the pump exchange work and no heat: both "
      + "are adiabatic by the model.  The condenser exchanges heat and no work, and its heat is negative "
      + "because it leaves.  The table sums the four terms of each device from the engine's own rows; the "
      + "last column is the {@residual|residual}, and it is zero to the digits the engine prints.",
    formula: String.raw`\dot Q + \dot W + \dot m\,h_\mathrm{in} - \dot m\,h_\mathrm{out} = 0`,
    where: [
      { sym: "\\dot Q", means: "Heat flow into the device (zero for the turbine and the pump).", unit: "kW" },
      { sym: "\\dot W", means: "Shaft power into the device (negative for the turbine; zero for the boiler and the condenser).", unit: "kW" },
      { sym: "\\dot m", means: "Mass flow of the working fluid, the same in every device of the loop.", unit: "kg/s" },
      { sym: "h_\\mathrm{in}", means: "Specific enthalpy at the device inlet.", unit: "kJ/kg" },
      { sym: "h_\\mathrm{out}", means: "Specific enthalpy at the device outlet.", unit: "kJ/kg" },
    ],
    note: "The sign convention is that of the chapter on balances and of the engine: a duty added to a unit "
      + "is printed positive and a duty removed negative, and the shaft work of a turbine is printed "
      + "negative, as work extracted.",
  },
  {
    n: 3,
    title: "The balance of the cycle",
    body: "The outlet of each device is the inlet of the next, so the four enthalpy terms cancel when the "
      + "four balances are added.  What is left is the balance of the whole cycle: the heat of the boiler "
      + "and of the condenser and the two shaft works add up to zero.  The working fluid returns to its "
      + "starting state, so nothing accumulates, and the net work delivered equals the net heat received.  "
      + "The engine writes the same fact on the plant boundary (heat, shaft work and residual), shown "
      + "beside the sum.  The thermal efficiency is the net work delivered per unit of heat paid for at the "
      + "boiler; what remains is the heat handed to the cooling water.  The pump's work is a small "
      + "fraction of the turbine's, which the back-work ratio states.",
    formula: String.raw`\dot Q_\mathrm{b} + \dot Q_\mathrm{c} + \dot W_\mathrm{t} + \dot W_\mathrm{p} = 0, \qquad \eta_\mathrm{th} = \frac{-\dot W_\mathrm{t} - \dot W_\mathrm{p}}{\dot Q_\mathrm{b}}`,
    where: [
      { sym: "\\dot Q_\\mathrm{b}", means: "Heat received in the boiler.", unit: "kW" },
      { sym: "\\dot Q_\\mathrm{c}", means: "Heat in the condenser (negative: rejected).", unit: "kW" },
      { sym: "\\dot W_\\mathrm{t}", means: "Shaft power of the turbine (negative: delivered).", unit: "kW" },
      { sym: "\\dot W_\\mathrm{p}", means: "Shaft power of the pump (positive: absorbed).", unit: "kW" },
      { sym: "\\eta_\\mathrm{th}", means: "Thermal efficiency of the cycle.", unit: "-" },
    ],
    note: "One definition serves the opening paragraph, the bar of the figure and the comparison of the next "
      + "section: the thermal efficiency is computed once by the page and quoted wherever it appears.",
  },
  {
    n: 4,
    title: "Why heat must be rejected",
    body: "The first law allows the whole of the heat to become work.  The second law does not.  The working "
      + "fluid returns to state 1 after each turn, so in {@steady-state|steady state} the {@entropy|entropy} it receives with the heat "
      + "and the {@entropy-generation|entropy generated} inside the devices must all leave, and the only exit is the heat at the "
      + "cold end.  The engine's ledger prices each duty at a temperature of the unit's own streams, the "
      + "hottest for a heat received and the coldest for a heat rejected: the boiler heat at the steam "
      + "temperature and the condenser heat at the condensate temperature.  With no generation and the "
      + "heat taken at one temperature \\(T_\\mathrm{h}\\) and rejected at another \\(T_\\mathrm{c}\\), "
      + "the balance gives the Carnot efficiency, and no cycle between those two temperatures does "
      + "better.  The table compares three efficiencies.  The first uses the hottest and the coldest "
      + "temperature of the working fluid.  The second uses the mean temperature at which the boiler heat "
      + "is received, the heat divided by the entropy the water gains in the boiler: it is the one that "
      + "explains superheat, pressure and every other design choice, because the heat that warms the "
      + "liquid is received at a lower temperature than the steam.  The engine's cycle lies below both.  "
      + "The last row draws the boundary at a furnace and a river, outside the engine's boundary: the "
      + "efficiency allowed there is the same arithmetic on two assumed temperatures.",
    formula: String.raw`\frac{\dot Q_\mathrm{b}}{T_\mathrm{b}} + \frac{\dot Q_\mathrm{c}}{T_\mathrm{c}} + \dot S_\mathrm{gen} = 0, \qquad \eta_\mathrm{C} = 1 - \frac{T_\mathrm{c}}{T_\mathrm{h}}, \qquad T_\mathrm{m} = \frac{\dot Q_\mathrm{b}}{\dot S_3 - \dot S_2}`,
    where: [
      { sym: "T_\\mathrm{b}", means: "Temperature at which the ledger prices the boiler heat.", unit: "K" },
      { sym: "T_\\mathrm{c}", means: "Temperature at which the ledger prices the condenser heat.", unit: "K" },
      { sym: "\\dot S_\\mathrm{gen}", means: "Entropy generated in all the devices of the cycle.", unit: "kW/K" },
      { sym: "\\eta_\\mathrm{C}", means: "Carnot efficiency of the two temperatures.", unit: "-" },
      { sym: "T_\\mathrm{h}", means: "Temperature of the hot end, where the heat is received.", unit: "K" },
      { sym: "T_\\mathrm{m}", means: "Mean temperature of heat addition in the boiler.", unit: "K" },
      { sym: "\\dot S_3", means: "Entropy flow of the steam leaving the boiler (state 3).", unit: "kW/K" },
      { sym: "\\dot S_2", means: "Entropy flow of the water entering the boiler (state 2).", unit: "kW/K" },
    ],
    note: "The ledger's generation is a lower bound: a furnace hotter than the steam and a river colder than "
      + "the condensate each add generation outside the boundary the engine draws.",
  },
  {
    n: 5,
    title: "The cycle on the temperature-entropy diagram",
    body: "The diagram plots temperature against specific entropy.  The bell is the {@saturation|saturation dome}, with "
      + "saturated liquid on its left edge and saturated vapor on its right edge; inside it water is wet "
      + "steam.  The heat received at constant pressure, 2 to 3, rises along the left of the dome, runs "
      + "flat across it while the water boils, and rises again as the steam superheats.  The area under that "
      + "path is the heat received per kg and the area under the condenser line 4 to 1 is the heat "
      + "rejected, so the area between them is the work, to the extent that the processes are reversible: "
      + "the reading is exact for the two constant-pressure legs and not for the irreversible expansion.  "
      + "The expansion 3 to 4 leans to the right of the vertical line 3 to 4s, the isentropic expansion; "
      + "the distance between them is the entropy the turbine generates.  The horizontal line at the mean "
      + "temperature of heat addition has the same area under it as the heat path, and the long climb "
      + "of the liquid is why it lies below the steam temperature.  The pump leg 1 to 2 is almost "
      + "vertical and too short to see at this scale.",
    note: "The bell is the saturation curve of the properties case, run with the same IAPWS-IF97 surface "
      + "as the cycle; the points are the engine's states with their entropy from the second-law ledger.",
  },
  {
    n: 6,
    title: "The same cycle on the enthalpy-entropy diagram",
    body: "The enthalpy-entropy diagram, the Mollier diagram, plots specific enthalpy against specific "
      + "entropy.  Its vertical distances are the energies of the steady flow balance read directly in kJ "
      + "per kg: the boiler heat is the rise from 2 to 3 and the turbine work is the drop from 3 to 4.  "
      + "The isentropic drop from 3 to 4s is the most work the steam could give between those two "
      + "pressures, and the ratio of the real drop to it is the isentropic efficiency of the turbine.  "
      + "Turbine engineers work on this diagram for that reason.",
    formula: String.raw`\eta_\mathrm{s} = \frac{h_3 - h_4}{h_3 - h_{4\mathrm{s}}}`,
    where: [
      { sym: "\\eta_\\mathrm{s}", means: "Isentropic efficiency of the turbine, a declared input of the case.", unit: "-" },
      { sym: "h_3", means: "Specific enthalpy at the turbine inlet.", unit: "kJ/kg" },
      { sym: "h_4", means: "Specific enthalpy of the real exhaust.", unit: "kJ/kg" },
      { sym: "h_{4\\mathrm{s}}", means: "Specific enthalpy of the isentropic exhaust at the same pressure, state 4s.", unit: "kJ/kg" },
    ],
    note: "The enthalpy of state 4s is the page's arithmetic on the engine's work and efficiency; the "
      + "temperature of state 4s is a kpi of the turbine.",
  },
  {
    n: 7,
    title: "Three choices of the designer",
    body: "Five numbers set the cycle: the boiler pressure, the steam temperature, the condenser pressure and the two "
      + "isentropic efficiencies.  The panel moves each between the bounds of its slider and the engine solves the cycle again "
      + "at every change.  VACUUM: the condenser pressure is the saturation pressure at the temperature the cooling water allows, "
      + "far below the atmosphere; a lower pressure means a lower condensing temperature, more work per kg and a wetter exhaust "
      + "(the air ejectors that remove leaks lie outside the case).  A condenser pressure near the atmosphere is the back-pressure "
      + "turbine of a factory that wants the steam.  SUPERHEAT: a hotter steam raises the mean temperature of heat addition "
      + "and dries the exhaust; the tube metal limits it, and the upper end of the slider is an assumption of the page, not a "
      + "property of water.  BOILER PRESSURE: a higher pressure raises the boiling temperature and with it the mean "
      + "temperature of heat addition; at a fixed steam temperature state 3 moves to the left on the T-s diagram and the "
      + "exhaust grows wetter.  The engine's steam equations end at the critical pressure, which bounds the slider.  THE TWO "
      + "EFFICIENCIES: the turbine's moves the cycle almost one for one, the pump's hardly at all, because the pump handles "
      + "a small fraction of the work.  With both at 1 and a wet exhaust the cycle equals the Carnot efficiency of its mean "
      + "temperature of heat addition.",
    note: "A change the engine cannot solve, a steam temperature below saturation after a pressure rise for instance, "
      + "shows the engine's own sentence under the panel; the figures keep the last solved cycle, grayed, until a run answers.",
  },
  {
    n: 8,
    title: "The exhaust: quality and moisture",
    body: "The {@vapour-quality|quality} x of the exhaust is the vapor fraction of the turbine's outlet stream; for a pure fluid the mole "
      + "fraction of vapor is the mass fraction.  The rest, 1 - x, is liquid: droplets that strike the last rows of "
      + "blades at tip speed and erode them.  Designs therefore keep the moisture of the exhaust low, and the "
      + "engine raises an advisory when the moisture exceeds the limit declared for the turbine (the case can set it; "
      + "the engine's default is read in Turbine.cpp).  The page quotes no number of its own for that practice: "
      + "the value of a usual limit differs by author and by blade, and none has been verified here against a primary source.  "
      + "The engine's expansion is the equilibrium one, and the turbine efficiency is not degraded by moisture.",
    note: "The advisory changes no number: the exhaust state, the work and the efficiency are those of the run.",
  },
  {
    n: 9,
    title: "Other heat sources",
    body: "The cycle does not care where the heat comes from: the boiler is a duty, and what changes with the source is the "
      + "steam it can make.  A boiler fired with fossil fuel or biomass is the base case.  A field of mirrors heats a "
      + "transfer fluid that raises steam of conditions close to the base case, and the plant stops with the sun.  A "
      + "pressurized-water reactor makes steam at a moderate pressure, most designs delivering it saturated (a few, with once-through generators, slightly superheated), so the expansion "
      + "ends very wet, and real turbines separate the liquid and reheat the steam between sections.  A geothermal well "
      + "gives saturated steam at a low pressure, with the same wet exhaust and a low efficiency.  A low-temperature "
      + "source of heat is the field of the organic Rankine cycle, whose working fluid is not water but one whose "
      + "saturation curve suits the source and whose exhaust stays dry.  The table below sets the knobs of the case to "
      + "illustrative steam conditions of each source where the engine can follow; each button writes the five knobs "
      + "and the whole chapter above follows.",
    note: "The steam conditions of the buttons are assumptions of the page, not data of any plant.  A source the engine "
      + "cannot follow is named in the table with its reason.  No run was made on an organic fluid, so the page claims "
      + "nothing about the organic Rankine cycle beyond its definition.",
  },
];

export const RANKINE_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "no-extraction",
    title: "No extraction from the turbine",
    body: "The turbine has one inlet and one outlet stream (Turbine.cpp:186): steam cannot be bled between stages.  "
      + "Regenerative feedwater heating needs that bleed and a solve of its flow, and the engine has neither; "
      + "reheat is run by chaining two turbines and a second boiler, which this chapter does not do.",
  },
  {
    id: "no-moisture-penalty",
    title: "Moisture changes no number",
    body: "The exhaust is the equilibrium wet steam of the pressure and the efficiency.  The engine raises an "
      + "advisory when the moisture is above the limit declared for the turbine and says that the numbers are not "
      + "changed by it (Turbine.cpp:210-235): the efficiency does not fall with moisture, the liquid is not separated "
      + "and the expansion is not stage by stage.",
  },
  {
    id: "wet-inlet",
    title: "A wet turbine inlet",
    body: "The turbine accepts a vapor, and wet steam only where the case states how wet it may be (Turbine.cpp:64); "
      + "the case of this chapter states nothing.  A boiler outlet on the liquid side of "
      + "the saturation line stops the run with the engine's sentence, which is why a source of saturated steam "
      + "sits a tenth of a kelvin above its saturation temperature in the table of sources.  The inlet of a "
      + "wet-steam turbine, as in some nuclear plants, is therefore outside the chapter.  The stage that takes wet "
      + "steam is worked by hand in the Theory Guide, 'A turbine stage fed with wet steam', and the chapter 'Turbine and "
      + "compressor, stage by stage' follows a steam turbine through its wet stages.",
  },
  {
    id: "no-supercritical",
    title: "No supercritical boiler",
    body: "The engine's steam equations end at the critical pressure: the saturation temperature is defined up to "
      + "22.064 MPa only and a boiler pressure above it stops the run (IF97.cpp:388).  The boiler pressure of the "
      + "panel is bounded below that, and a supercritical steam generator is outside the chapter.",
  },
  {
    id: "no-pressure-drop",
    title: "No pressure drop tied to the flow",
    body: "The boiler and the condenser hold the pressure of their inlet unless the case states another "
      + "(PhaseChanger.cpp:224): the tubes lose no pressure, and a pressure drop that grows with the flow is not "
      + "computed.",
  },
  {
    id: "no-source-side",
    title: "No heat-source side, no cooling tower",
    body: "The boiler is a bare duty: the flue gas, the furnace efficiency, the reactor and the mirrors are outside "
      + "the case, and so are the generator and the mechanical losses.  The cooling water is a utility allocation "
      + "and the cooling tower is left out.",
  },
  {
    id: "ledger-temperature",
    title: "Temperature of a heat",
    body: "The efficiencies are computed with the temperatures of the working fluid.  The mean temperature "
      + "of heat addition is the heat divided by the entropy gained, and the ledger prices the heats at the "
      + "stream temperatures of each unit; a furnace and a river are outside the engine's boundary.",
  },
];

export interface RankineProblem { n: number; title: string; statement: string }

/** The knob values of the problems; the runs the page makes for them (rankineCycleFacts.ts `knobOverrides`). */
export const RANKINE_PROBLEM = {
  /** problem 1: the condenser pressure rises from `before` to `after` (bar) */
  summer: { before: 0.05, after: 0.15 },
  /** problem 2: the turbine upgrade (isentropic efficiency) against the pump upgrade */
  upgrade: { turbine: 0.90, pump: 1.00 },
} as const;

const Q = RANKINE_PROBLEM;
export const RANKINE_PROBLEMS: readonly RankineProblem[] = [
  {
    n: 1, title: "A warm summer",
    statement: `The cooling water warms in summer and the condenser pressure of the case rises from ${Q.summer.before} to `
      + `${Q.summer.after} bar, the boiler conditions and both efficiencies unchanged.  Calculate the turbine work lost per kg of `
      + "steam and the new thermal efficiency.  Use a steam table for the isentropic exhausts.",
  },
  {
    n: 2, title: "Two upgrades",
    statement: `Two upgrades are offered at the same cost: the turbine from its isentropic efficiency in the case to `
      + `${Q.upgrade.turbine.toFixed(2)}, or the pump to ${Q.upgrade.pump.toFixed(2)}.  State which gives the larger `
      + "gain in thermal efficiency, and why the answer is obvious from one number of the base case.",
  },
  {
    n: 3, title: "The reversible cycle",
    statement: "Both efficiencies are set to 1.  Show with the engine's ledger that the thermal efficiency "
      + "of the reversible cycle equals one minus the ratio of the condenser temperature to the mean "
      + "temperature of heat addition, and say where the remaining distance to the Carnot efficiency of the "
      + "extreme temperatures is lost.",
  },
  {
    n: 4, title: "Higher pressure, wetter exhaust",
    statement: "A designer raises the boiler pressure at the same steam temperature.  The thermal efficiency "
      + "rises and the exhaust becomes wetter.  State what the designer does next and what the engine can "
      + "and cannot compute of it.",
  },
];

/** The knob values of the predictions B to D (the run of each is the page's, prediction A and E read the base and
 *  the reversible cycle).  The boiler pressure is the case's own doubled (rankineCycleFacts.ts `KNOBS`). */
export const RANKINE_PREDICT = {
  /** B: the condenser pressure is lowered to this value (bar, the problems' lower value) */
  vacuum: RANKINE_PROBLEM.summer.before,
  /** D: a weak pump and a weak turbine (isentropic efficiencies) */
  weakPump: 0.6, weakTurbine: 0.8,
  /** A: the candidate answers, kJ of net work per 100 kJ of boiler heat */
  shares: [90, 60, 33, 10],
} as const;
