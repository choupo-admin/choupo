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
  Experiments in thermodynamics, the chapter, as DATA (tool id
  `thermo-experiments`, the last chapter of the Thermodynamics family; BACKLOG
  C679, design docs/design/c679-thermo-virtual-labs.md).  Slice L1 builds the
  shared pieces and Experiment 1, the adiabatic piston; later slices add the
  other experiments of the design to the same page.

  THE TASK, in one sentence: before computing anything, the student states
  what a simple apparatus will do (one number, typed), moves one variable,
  reads what the engine computes for that state, and finds the line of the
  balance that explains the difference between the prediction and the reading.

  THE IDEA OF EXPERIMENT 1.  An adiabatic process is isentropic only when it
  is reversible.  Between the same two pressures the final temperature, the
  work and the entropy generated depend on how the pressure is applied.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Every temperature, work and
  entropy of the page is a live run of
  props/thermo/piston01_adiabatic_n2 (pistonModel.ts); the numbers below are
  the inputs of the statements.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const EXPERIMENTS_OPENING = "A closed volume of gas under a piston exchanges energy with its surroundings "
  + "in one way only when the wall is insulated: as work.  The first law then fixes the work by the change of "
  + "internal energy, and the second law adds that the entropy of the gas can rise by generation and never fall. "
  + "Two ways of changing the pressure on the gas, many small steps or one large one, therefore end at the same "
  + "pressure with different temperatures, different work and different entropy.  The chapter states the two "
  + "balances for the piston once, derives the enthalpy of a gas pushed by a constant external pressure, and runs "
  + "the engine on the piston for the number of steps the reader sets.  Experiment 1 is the adiabatic piston; "
  + "Experiment 2 is a sealed tank of water, which keeps its volume and takes heat instead of work; Experiment 3 is "
  + "a valve beside the piston, which keeps the enthalpy; Experiment 4 is a mixture of two liquids boiled under a "
  + "piston, which boils over a range of temperature.  All use the same layout.";

export const EXPERIMENTS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The piston and its two balances",
    body: "The system is the gas in the cylinder.  The wall and the piston are insulated, so no heat crosses "
      + "the boundary; the weights on the piston act on the boundary and supply work.  The gas is closed, so "
      + "mass is conserved and the balance is written for one mole.  The energy balance gives the work received "
      + "by the gas from the change of its internal energy.  In the {@entropy|entropy} balance the heat term is zero, so the {@entropy-generation|entropy "
      + "generated} is the change of the gas's own entropy and cannot be negative.  An adiabatic change of a closed "
      + "gas is therefore isentropic only when \\(s_\\mathrm{gen}\\) is zero, that is, when it is reversible.  The "
      + "gas is in internal equilibrium only at the ends; the path between them is not a sequence of "
      + "equilibrium states when the weights are applied at once.",
    formula: String.raw`\begin{aligned}
u_2 - u_1 &= q + w, \qquad q = 0 \\
s_2 - s_1 &= \int \frac{\delta q}{T_b} + s_\mathrm{gen} = s_\mathrm{gen}, \qquad s_\mathrm{gen} \ge 0
\end{aligned}`,
    where: [
      { sym: "u", means: "Molar internal energy of the gas, \\(u = h - P v\\).", unit: "J/mol" },
      { sym: "q", means: "Heat received by the gas.", unit: "J/mol" },
      { sym: "w", means: "Work received by the gas; positive on compression.", unit: "J/mol" },
      { sym: "s", means: "Molar entropy of the gas.", unit: "J/(mol K)" },
      { sym: "\\delta q", means: "Heat crossing the boundary in one element of the path.", unit: "J/mol" },
      { sym: "T_b", means: "Absolute temperature of the boundary where the heat crosses.", unit: "K" },
      { sym: "s_\\mathrm{gen}", means: "Molar entropy generated inside the gas.", unit: "J/(mol K)" },
    ],
    note: "Subscripts 1 and 2 are the start and the end of the change.  The work received by the gas "
      + "is positive on compression; the engine's work convention for devices is the same (positive into the "
      + "system).",
  },
  {
    n: 2,
    title: "One sudden step against a constant pressure",
    body: "All the weights for the final pressure are put on at once.  The external pressure is \\(P_2\\) "
      + "throughout, the piston moves until the gas settles at \\(P_2\\), and the work received is the external "
      + "pressure times the volume lost, whatever the gas does in between.  The first law then fixes the enthalpy "
      + "at the end, because the pressure-volume work is already inside \\(h\\).  The relation holds for any fluid, "
      + "and it is exactly what the engine's flash by pressure and enthalpy takes: the page forms \\(h_2\\) from "
      + "two numbers of the engine, \\(h_1\\) and \\(v_1\\), and the engine returns the temperature, the entropy "
      + "and the volume at \\((P_2, h_2)\\).",
    formula: String.raw`h_2 = h_1 + (P_2 - P_1)\,v_1`,
    derivation: [
      { step: "Work received against the constant external pressure; no heat.",
        eq: String.raw`u_2 - u_1 = -P_2\,(v_2 - v_1)` },
      { step: "Collect the end state on the left, with \\(h = u + P v\\).",
        eq: String.raw`u_2 + P_2 v_2 = u_1 + P_2 v_1 \;\Rightarrow\; h_2 = u_1 + P_2 v_1` },
      { step: "Write the start with \\(u_1 = h_1 - P_1 v_1\\).",
        eq: String.raw`h_2 = h_1 + (P_2 - P_1)\,v_1` },
    ],
    where: [
      { sym: "h", means: "Molar enthalpy, \\(h = u + P v\\).", unit: "J/mol" },
      { sym: "P", means: "Pressure of the gas at the end of the step (\\(P_2\\) equals the external pressure).", unit: "Pa" },
      { sym: "v", means: "Molar volume of the gas.", unit: "m3/mol" },
    ],
    note: "The molar volume that enters is the START volume.  Using the ideal-gas start volume "
      + "\\(R T_1 / P_1\\) in place of the engine's changes the end temperature by a fraction of a kelvin for nitrogen at "
      + "these pressures; using the END volume is another process altogether and gives a much lower end temperature at the default pressure ratio.",
  },
  {
    n: 3,
    title: "N steps and the reversible limit",
    body: "The weights are put on in \\(N\\) lots of equal pressure ratio.  After each lot the gas settles and "
      + "the next lot is added to the state just reached, so the relation of section 2 is applied \\(N\\) times, "
      + "each time with the enthalpy and the volume of the state before.  Every finite \\(N\\) generates "
      + "entropy; the generation, the end temperature and the work fall as \\(N\\) grows and tend to the "
      + "reversible values, which are those of the flash by pressure and entropy.  Of all adiabatic paths from "
      + "the start state to the end pressure, the reversible one needs the least work, because any generation ends "
      + "the gas at a higher entropy and so at a higher enthalpy at \\(P_2\\); no sudden path can need less.",
    formula: String.raw`P_k = P_1\left(\frac{P_2}{P_1}\right)^{k/N}, \qquad h_k = h_{k-1} + (P_k - P_{k-1})\,v_{k-1}, \qquad k = 1 \ldots N`,
    where: [
      { sym: "N", means: "Number of lots of weights.", unit: "-" },
      { sym: "k", means: "Index of the lot, from 1 to \\(N\\).", unit: "-" },
      { sym: "P_k", means: "External pressure after lot \\(k\\).", unit: "Pa" },
      { sym: "h_k", means: "Molar enthalpy of the gas after lot \\(k\\).", unit: "J/mol" },
      { sym: "P_{k-1}", means: "External pressure before lot \\(k\\); for the first lot, the starting pressure.", unit: "Pa" },
      { sym: "h_{k-1}", means: "Molar enthalpy of the gas before lot \\(k\\), as the engine returned it.", unit: "J/mol" },
      { sym: "v_{k-1}", means: "Molar volume of the gas before lot \\(k\\), as the engine returned it.", unit: "m3/mol" },
    ],
    note: "The same relation applies to a pressure DECREASE: removing the weights in lots is the chain run "
      + "downward, and the gas then cools by less than the reversible expansion cools it.",
  },
  {
    n: 4,
    title: "No weights at all: free expansion",
    body: "At the end of the pressure slider the external pressure is zero: the gas expands into an evacuated "
      + "space to a volume \\(V_2\\) and does no work, and no heat crosses.  Its internal energy is unchanged.  For an "
      + "ideal gas the internal energy depends on temperature alone, so the temperature is unchanged and the "
      + "entropy rises by \\(R \\ln (V_2 / V_1)\\); the engine's gas is real and its temperature changes slightly.  "
      + "The final state is fixed by the volume and the internal energy, a pair the engine's flash does not take; "
      + "the page finds the pressure at which the engine's molar volume equals \\(V_2\\) with \\(h_2 = u_1 + P_2 V_2\\), "
      + "by two passes, and prints the {@residual|residual} of the volume.",
    formula: String.raw`u_2 = u_1, \qquad h_2 = u_1 + P_2 V_2, \qquad s_\mathrm{gen} = R \ln \frac{V_2}{V_1} \;\; \text{(ideal gas)}`,
    where: [
      { sym: "V_1", means: "Initial molar volume of the gas.", unit: "m3/mol" },
      { sym: "V_2", means: "Final molar volume of the gas, the initial volume times the ratio the reader sets.", unit: "m3/mol" },
      { sym: "R", means: "Universal gas constant.", unit: "J/(mol K)" },
    ],
  },
  {
    n: 5,
    title: "The sealed tank: the balances at constant volume",
    body: "The system is the water in a rigid, sealed tank, with no air.  The wall is rigid, so no work crosses "
      + "the boundary; the tank is sealed, so the mass is fixed.  Mass and volume together fix the mean density, and "
      + "heating moves the state along the line of constant specific volume.  The energy balance then gives the "
      + "heat added from the change of internal energy alone, and the mass balance says the specific volume "
      + "does not change, whatever the temperature does.",
    formula: String.raw`v = \frac{V}{m} = \frac{1}{\rho}, \qquad Q = m\,(u_2 - u_1)`,
    where: [
      { sym: "V", means: "Volume of the tank.", unit: "m3" },
      { sym: "m", means: "Mass of water in the tank.", unit: "kg" },
      { sym: "v", means: "Specific volume of the contents, fixed by the fill.", unit: "m3/kg" },
      { sym: "\\rho", means: "Mean density of the contents, \\(m / V\\).", unit: "kg/m3" },
      { sym: "Q", means: "Heat added to the water, with no work.", unit: "J" },
      { sym: "u", means: "Specific internal energy of the contents.", unit: "J/kg" },
    ],
    note: "The mean density is the whole of the fill: a tank that is half full of liquid by volume at one "
      + "temperature has a different fill from one that is half full at another.",
  },
  {
    n: 6,
    title: "Inside the dome: the lever rule at constant volume",
    body: "While two phases remain, the pressure is the {@saturation|saturation} pressure of the temperature, the same for every "
      + "fill, and the contents are a mixture of the saturated liquid and the saturated vapour at that "
      + "temperature.  Their masses follow from the specific volume of the tank by the {@lever-rule|lever rule}: the {@vapour-quality|vapour quality} is the share "
      + "of the vapour in the mass, and the level of the sight glass is the volume fraction of the liquid.  The "
      + "specific volumes of the two saturated legs change with temperature, so the quality and the level change "
      + "although the tank's own specific volume does not.  The internal energy of each leg is its enthalpy less "
      + "\\(P v\\).",
    formula: String.raw`x = \frac{v - v_f}{v_g - v_f}, \qquad \varepsilon = \frac{(1-x)\,v_f}{v}, \qquad u = (1-x)\,u_f + x\,u_g, \quad u = h - P_\mathrm{sat}\,v`,
    where: [
      { sym: "x", means: "Vapour quality, the vapour's share of the mass.", unit: "-" },
      { sym: "v_f", means: "Specific volume of the saturated liquid at the temperature.", unit: "m3/kg" },
      { sym: "v_g", means: "Specific volume of the saturated vapour at the temperature.", unit: "m3/kg" },
      { sym: "\\varepsilon", means: "Liquid volume fraction of the tank: the level in the sight glass.", unit: "-" },
      { sym: "P_\\mathrm{sat}", means: "Saturation pressure at the temperature.", unit: "Pa" },
      { sym: "h", means: "Specific enthalpy of a saturated leg.", unit: "J/kg" },
      { sym: "u_{f}", means: "Specific internal energy of the saturated liquid.", unit: "J/kg" },
      { sym: "u_{g}", means: "Specific internal energy of the saturated vapour.", unit: "J/kg" },
    ],
    note: "A fill below the critical density ends with the last drop of liquid gone; a fill above it ends with "
      + "the last bubble gone, the liquid filling the tank.  Only the critical fill reaches the {@critical-point|critical point}, "
      + "where the two legs have the same volume and the meniscus fades in the middle of the glass.",
  },
  {
    n: 7,
    title: "The valve beside the piston: the enthalpy is kept",
    body: "The system is the gas passing through an insulated valve.  No shaft crosses the boundary and no heat does, "
      + "so the steady energy balance reduces to equal molar enthalpy at the inlet and at the outlet, which is the "
      + "{@throttling|throttling} of the chapter on the {@heat-pump|heat pump}.  The piston of Experiment 1 does work and cools the "
      + "gas, as far as the entropy balance allows; the valve does none, and the pressure it removes is spent as entropy "
      + "generated.  The temperature then follows the gas, not the expansion: an ideal gas has an enthalpy that depends on "
      + "temperature alone and leaves at the temperature it entered, a real gas leaves cooler or warmer according to the sign of "
      + "the coefficient below.  The engine finds the outlet from the flash by pressure and enthalpy, the enthalpy being "
      + "that of the upstream state; the page forms the mean coefficient as a finite "
      + "difference of two engine rows.  The sign changes at the inversion temperature, below which the gas cools.",
    formula: String.raw`h_\mathrm{out} = h_\mathrm{in}, \qquad \mu_\mathrm{JT} = \left(\frac{\partial T}{\partial P}\right)_h \approx \frac{T_\mathrm{out} - T_\mathrm{in}}{P_\mathrm{out} - P_\mathrm{in}}, \qquad s_\mathrm{gen} = s_\mathrm{out} - s_\mathrm{in}`,
    where: [
      { sym: "h_\\mathrm{in}", means: "Molar enthalpy of the gas entering the valve.", unit: "J/mol" },
      { sym: "h_\\mathrm{out}", means: "Molar enthalpy of the gas leaving the valve.", unit: "J/mol" },
      { sym: "\\mu_\\mathrm{JT}", means: "Joule-Thomson coefficient: the change of temperature per unit pressure at constant enthalpy; the page's value is the finite difference over the whole drop.", unit: "K/bar" },
      { sym: "T", means: "Temperature of the gas.", unit: "K" },
      { sym: "P", means: "Pressure of the gas.", unit: "bar" },
      { sym: "h", means: "Molar enthalpy of the gas, held constant in the derivative.", unit: "J/mol" },
      { sym: "T_\\mathrm{in}", means: "Temperature entering the valve.", unit: "K" },
      { sym: "T_\\mathrm{out}", means: "Temperature leaving the valve.", unit: "K" },
      { sym: "P_\\mathrm{in}", means: "Pressure entering the valve.", unit: "bar" },
      { sym: "P_\\mathrm{out}", means: "Pressure leaving the valve.", unit: "bar" },
      { sym: "s_\\mathrm{in}", means: "Molar entropy of the gas entering the valve.", unit: "J/(mol K)" },
      { sym: "s_\\mathrm{out}", means: "Molar entropy of the gas leaving the valve.", unit: "J/(mol K)" },
      { sym: "s_\\mathrm{gen}", means: "Molar entropy generated in the valve.", unit: "J/(mol K)" },
    ],
    note: "The cubic {@equation-of-state|equation of state} of the valve is one model and the reference equations of nitrogen and carbon "
      + "dioxide are another; the page prints the temperature each returns for the same upstream enthalpy.  Liquid "
      + "flashing across a valve is the subject of the letdown chapter.",
  },
  {
    n: 8,
    title: "A mixture boils over a range of temperature",
    body: "The system is a closed charge of two liquids under a piston at constant pressure.  The charge is closed, so "
      + "the overall composition never changes, and the piston's work is inside the enthalpy at constant pressure, so the "
      + "heat added is the change of enthalpy.  A pure liquid boils at one temperature; a mixture boils from the "
      + "{@bubble-point|bubble point}, where the first vapour appears, to the {@dew-point|dew point}, where the last liquid "
      + "disappears, and both phases change composition on the way.  The first bubble is richer in the more volatile "
      + "component than the liquid, and the last drop is poorer than the charge.  At every state in between the "
      + "{@lever-rule|lever rule} on the benzene balance divides the charge between the phases.  Solved for \\(y\\), the same balance is the {@flash-line|operating line of the flash}.",
    formula: String.raw`z = (1 - \psi)\,x + \psi\,y, \qquad Q = n\,(h_2 - h_1)`,
    where: [
      { sym: "z", means: "Overall benzene mole fraction of the charge, fixed.", unit: "-" },
      { sym: "x", means: "Benzene mole fraction of the liquid.", unit: "-" },
      { sym: "y", means: "Benzene mole fraction of the vapour.", unit: "-" },
      { sym: "\\psi", means: "Vapour fraction: moles of vapour per mole of charge.", unit: "-" },
      { sym: "Q", means: "Heat added to the charge at constant pressure.", unit: "J" },
      { sym: "n", means: "Moles in the charge.", unit: "mol" },
      { sym: "h", means: "Molar enthalpy of the whole charge.", unit: "J/mol" },
    ],
    note: "A pair with an {@azeotrope|azeotrope} has a composition at which the range is zero; benzene and toluene are nearly "
      + "ideal and have none.",
  },
];

export const EXPERIMENTS_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "path-not-states",
    title: "The path between the end states",
    body: "The gas is in internal equilibrium only at the ends.  A sudden step sets up pressure and temperature "
      + "gradients and motion inside the gas, and the page draws that path dashed because it is not a sequence of "
      + "states the engine can compute.  The end states and the balances do not need the path.",
  },
  {
    id: "no-friction",
    title: "What the apparatus leaves out",
    body: "No friction between piston and wall, no mass of the piston beyond the weights, no heat capacity of the "
      + "wall and no heat leak.  A real cylinder loses the heat the compression raises, and its end temperature "
      + "is lower than any adiabatic value.",
  },
  {
    id: "heat-capacity-range",
    title: "Temperature range of the gas data",
    body: "The ideal-gas heat capacity of nitrogen in the catalogue is fitted over 250 K to 1500 K, and its "
      + "behaviour above 1200 K is open (BACKLOG C678).  The pressure slider stops where the sudden path "
      + "from 300 K stays below 1200 K, and the expansion side stops at 0.5 bar so that the reversible end "
      + "stays inside the fitted range.  The reversible search visits lower temperatures on its way, and the run "
      + "announces that as a trial advisory.",
  },
  {
    id: "equation-of-state",
    title: "Gas model of the piston",
    body: "The gas is nitrogen on the cubic {@equation-of-state|equation of state} of Soave, Redlich and Kwong with the ideal-gas heat "
      + "capacity of the catalogue, so the departure from the ideal gas at 1 bar and 300 K is of the order of "
      + "three parts in a hundred thousand in the {@compressibility-factor|compressibility factor}.  The constant-heat-capacity values "
      + "printed beside the engine's differ from it because the heat capacity of nitrogen rises with temperature.",
  },
  {
    id: "tank-two-formulations",
    title: "Two formulations of water in the sealed tank",
    body: "Inside the dome the tank is read from the saturation line of the industrial formulation IAPWS-IF97; "
      + "after the last phase is gone it is read from the reference equation IAPWS-95 at the mean density and the "
      + "temperature.  The page prints the saturation pressure of both at one temperature, and the two agree to a "
      + "few parts in a hundred thousand there.  The tank is uniform in temperature and in equilibrium at every instant, no "
      + "air is present, and within a few kelvin of the critical point the lever rule divides two nearly equal "
      + "volumes, so the level is drawn only where the engine's rows resolve it.",
  },
  {
    id: "valve-gas-model",
    title: "Gas models of the valve",
    body: "The sign and the size of the temperature change are those of the equation of state in use.  The cubic "
      + "equation returns a smaller cooling than the reference equation of nitrogen and of carbon dioxide at the states "
      + "compared, and its hydrogen is not anchored.  The kinetic energy of the jet is neglected.  Carbon dioxide at "
      + "the larger pressures leaves close to its sublimation temperature and the package describes no solid.",
  },
  {
    id: "boil-ideal-pair",
    title: "Equilibrium at every instant",
    body: "Both phases are uniform and in equilibrium at every state of the charge, the liquid is an ideal solution "
      + "({@raoult-law|Raoult's law} declared) and the vapour an ideal gas at 1 atm.  The height of the piston in the drawing follows "
      + "the vapour fraction and is schematic.",
  },
];

/** The knobs: the start state, the pressure slider (bar), the step choices and the free-expansion ratios. */
export const PISTON_KNOBS = {
  T1: 300, P1_bar: 1,
  PextMin_bar: 0, PextMax_bar: 10, PextStep_bar: 0.5, PextDefault_bar: 10,
  /** the slowest the slider's low end is allowed to reach before free expansion: 0 means vacuum */
  steps: [1, 2, 4, 8] as const,
  volumeRatios: [2, 5, 10] as const,
} as const;

/** The two open problems, on new states. */
export const PISTON_PROBLEM = {
  /** problem 1: start (K, bar), final pressure (bar), lots; the paper solution's heat capacity, J/(mol K) */
  lots: { T1: 350, P1: 2, P2: 12, N: 2, cp: 29.2 },
  /** problem 2: start (K, bar), high pressure (bar) */
  cycle: { T1: 280, P1: 1.5, Phigh: 9 },
} as const;

export interface PistonProblem { n: number; title: string; statement: string }

const PB = PISTON_PROBLEM;
export const PISTON_PROBLEMS: readonly PistonProblem[] = [
  {
    n: 1, title: "Two lots of weights",
    statement: `One mole of nitrogen at ${PB.lots.T1} K and ${PB.lots.P1} bar is in an insulated cylinder under a `
      + `piston.  The weights for ${PB.lots.P2} bar are put on in two lots of equal pressure ratio, the second `
      + "after the gas has settled under the first.  Calculate the temperature after each lot, the total work "
      + "received and the entropy generated, with a constant molar heat capacity of "
      + `${PB.lots.cp} J/(mol K), and say what changes if all the weights are put on at once.`,
  },
  {
    n: 2, title: "Up suddenly, down suddenly",
    statement: `One mole of nitrogen at ${PB.cycle.T1} K and ${PB.cycle.P1} bar is compressed suddenly to `
      + `${PB.cycle.Phigh} bar and then released suddenly to ${PB.cycle.P1} bar.  Calculate the temperature `
      + "at the end, the net work received over the two strokes, the entropy generated in them, the heat that "
      + `must be removed to bring the gas back to ${PB.cycle.T1} K at ${PB.cycle.P1} bar and the entropy that `
      + `leaves with it to surroundings at ${PB.cycle.T1} K.`,
  },
];

/** The knobs of Experiment 2, the sealed tank. */
export const TANK_KNOBS = {
  /** mean densities of the fills, kg/m3 (the engine runs the single-phase continuation of each) */
  fills: [150, 322, 500] as const,
  defaultFill: 500,
} as const;

/** The two open problems of Experiment 2, on new states. */
export const TANK_PROBLEM = {
  /** problem 1: a vessel of V litres holding m kg of water, observed at T degC */
  vessel: { V_L: 50, m_kg: 35, T_C: 150 },
  /** problem 2: the level at the first temperature equals the level at the second */
  equalLevel: { T1_C: 100, T2_C: 300 },
} as const;

export interface TankProblem { n: number; title: string; statement: string }
const TP = TANK_PROBLEM;
export const TANK_PROBLEMS: readonly TankProblem[] = [
  {
    n: 1, title: "A liquid-full vessel",
    statement: `A sealed vessel of ${TP.vessel.V_L} L holds ${TP.vessel.m_kg} kg of water at ${TP.vessel.T_C} °C. `
      + "Calculate the level in the sight glass and the pressure at that temperature, the temperature at which "
      + "the vessel is full of liquid, and the pressure a few kelvin above that temperature, and say why a "
      + "vessel that is full of liquid is dangerous when it is heated.",
  },
  {
    n: 2, title: "The fill that keeps its level",
    statement: `A sealed tank is heated from ${TP.equalLevel.T1_C} °C to ${TP.equalLevel.T2_C} °C and the level in `
      + "its sight glass is the same at both temperatures.  Calculate the mean density of the fill, and say what "
      + "the level does in between.",
  },
];

/** The knobs of Experiment 3, the valve. */
export const THROTTLE_PROBLEM = {
  /** problem 1: both gases from this pressure (bar) */
  inversionBar: 100,
  /** problem 2: carbon dioxide at 300 K */
  gas: "CO2",
} as const;
/** The knobs of Experiment 4, the boiling charge. */
export const BOIL_PROBLEM = {
  /** problem 1: the charge */
  z: 0.3,
  /** problem 2: the charge and the benzene fraction of the vapour asked for */
  z2: 0.5, y2: 0.6,
} as const;

export interface ExperimentProblem { n: number; title: string; statement: string }
export const THROTTLE_PROBLEMS: readonly ExperimentProblem[] = [
  {
    n: 1, title: "Where hydrogen and nitrogen stop cooling",
    statement: `Hydrogen and nitrogen at ${THROTTLE_PROBLEM.inversionBar} bar are throttled to 1 bar from several upstream `
      + "temperatures.  Calculate the change of temperature at each, find the upstream temperature at which the change "
      + "of each gas reverses sign, and say what that means for hydrogen at room temperature.",
  },
  {
    n: 2, title: "Carbon dioxide: the effect per bar",
    statement: "Carbon dioxide at 300 K is throttled to 1 bar from each of the upstream pressures of the experiment.  "
      + "Calculate the mean coefficient for each, say whether the cooling per bar is larger at low or at high upstream "
      + "pressure, and give the value for an ideal gas.",
  },
];
export const BOIL_PROBLEMS: readonly ExperimentProblem[] = [
  {
    n: 1, title: "A charge of 30 % benzene",
    statement: `A closed charge of ${BOIL_PROBLEM.z} benzene and ${Number((1 - BOIL_PROBLEM.z).toFixed(2))} toluene is heated at 1 atm.  `
      + "Calculate the bubble and dew temperatures, the composition of the first bubble, the boiling range, the heat from "
      + "the first bubble to the last drop, and the relative volatility at the first bubble and at the last drop.",
  },
  {
    n: 2, title: "Heating until the vapour is 60 % benzene",
    statement: `A closed charge of ${BOIL_PROBLEM.z2} benzene is heated at 1 atm from its first bubble.  Calculate the heat `
      + `needed to reach a vapour of ${BOIL_PROBLEM.y2} benzene, the moles of liquid left and the composition of that liquid.`,
  },
];
