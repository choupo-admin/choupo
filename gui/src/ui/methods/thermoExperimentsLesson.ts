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
  + "the engine on the piston for the number of steps the reader sets.  Experiment 1 is the adiabatic piston; the "
  + "later experiments of the chapter use the same layout.";

export const EXPERIMENTS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The piston and its two balances",
    body: "The system is the gas in the cylinder.  The wall and the piston are insulated, so no heat crosses "
      + "the boundary; the weights on the piston act on the boundary and supply work.  The gas is closed, so "
      + "mass is conserved and the balance is written for one mole.  The energy balance gives the work received "
      + "by the gas from the change of its internal energy.  In the entropy balance the heat term is zero, so the entropy "
      + "generated is the change of the gas's own entropy and cannot be negative.  An adiabatic change of a closed "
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
      { sym: "N", means: "Number of lots of weights.", unit: "–" },
      { sym: "k", means: "Index of the lot, from 1 to \\(N\\).", unit: "–" },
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
      + "three parts in a hundred thousand in the compressibility factor.  The constant-heat-capacity values "
      + "printed beside the engine's differ from it because the heat capacity of nitrogen rises with temperature.",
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
