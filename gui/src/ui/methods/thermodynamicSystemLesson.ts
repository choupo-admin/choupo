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
  System, state and balances, the chapter, as DATA (tool id
  `thermodynamic-system`, the FIRST chapter of the Thermodynamics family;
  BACKLOG C674 point 4, design docs/design/c674-thermodynamics-family.md as
  amended by its section "Independent review and the architect's decisions").

  THE TASK, in one sentence: given a physical system, the student draws its
  boundary, writes its mass, energy and entropy balances, fixes the state of
  each stream with two variables, computes the answer on paper and checks
  every line against an engine run of the same state.

  WHY THIS IS THE DOOR.  The first figure is one control volume with no fluid
  named and the first equation is the balance of an extensive quantity,
  written for mass in kg, for energy and for entropy.  Both hold for a closed
  vessel, a flowing device, a cycle and a plant; the turbine and the
  condenser of the worked examples are that figure with switches thrown.

  THE FORM IS A HANDBOOK CHAPTER (lessonDocument.tsx, `form: "handbook"`):
  each step is one section, titled by its quantity.  The problems are open
  problems on new states with the worked solution apart from the statement;
  the chapter carries no multiple-choice quiz.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  The worked examples are live
  runs of steady/power/rankine03_wet_exhaust and rankine04_wet_condenser; the
  problems run the flashSpec operation on the states below and the case
  steady/thermo/air01_heater_expand (thermodynamicSystemFacts.ts).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

/** The opening paragraph: the chapter's summary. */
export const SYSTEM_OPENING = "A thermodynamic calculation begins with a boundary.  What is inside is the "
  + "system; mass, heat and work cross the boundary and nothing else does.  Three balances hold for every "
  + "system: mass is conserved, energy is conserved, and entropy is generated and never destroyed.  The "
  + "state of what is inside, or of what flows, is fixed by a small number of variables, and every other "
  + "property follows from them.  The chapter writes the three balances once, applies them to a turbine "
  + "and to a condenser on engine runs, and ends where the subject divides.";

export const SYSTEM_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "System and boundary",
    body: "The system is the matter or the region chosen for the calculation, and the boundary is the "
      + "closed surface that separates it from the surroundings.  The boundary is a choice: around one "
      + "machine, around a section of a plant, or around the plant with its utilities.  Three things cross "
      + "it.  Matter crosses as streams, each carrying its own energy and entropy.  Heat crosses where the "
      + "boundary is at a temperature different from that of the surroundings.  Work crosses at a shaft, "
      + "at a moving wall or as electrical power.  The figure draws the general case.  Three switches "
      + "reduce it to the systems of practice.  A closed system exchanges no matter: a sealed vessel, a batch "
      + "reactor between charging and discharge, the gas in a cylinder under a piston.  A steady system "
      + "has constant inventories: a turbine, compressor, pump, valve, nozzle, heat exchanger, continuous "
      + "reactor or column in continuous operation, and any plant built from them.  An adiabatic system "
      + "exchanges no heat: an insulated machine or vessel.  An isolated system is closed and exchanges "
      + "neither heat nor work.  A tank being filled or emptied is open and unsteady, with all terms "
      + "present.  A power or refrigeration cycle is a closed system made of steady flow devices, the "
      + "outlet of each being the inlet of the next.",
    note: "Heat and work are positive when they enter the system.  The engine reports with the same "
      + "signs: a duty added to a unit is printed positive and a duty removed negative, and the shaft "
      + "work of a turbine is printed negative, as work extracted.",
  },
  {
    n: 2,
    title: "Mass, energy and entropy balances",
    body: "An extensive quantity inside the boundary changes for two reasons only: it crosses the "
      + "boundary, or it is generated inside.  The accumulation is therefore what enters, less what "
      + "leaves, plus what is generated.  For mass the generation is zero.  For energy the generation is "
      + "zero, and energy enters with the streams, as heat and as work.  For entropy the generation "
      + "\\(\\dot S_\\mathrm{gen}\\) is zero in a reversible process and positive in every real one; "
      + "entropy enters with the streams and with heat, each heat divided by the absolute temperature of "
      + "the boundary where it crosses, and work carries none.  The mass balance is written in kg.  A "
      + "chemical reaction changes the number of moles, so a balance in moles of a species has a "
      + "generation term; the total mass and the mass of each element have none.  The three lines hold "
      + "for every system of the figure.  A closed system drops the stream sums, a steady system sets "
      + "the left sides to zero, and an adiabatic system drops the heat terms.",
    formula: String.raw`\begin{aligned}
\frac{\mathrm{d}m}{\mathrm{d}t} &= \sum_\mathrm{in} \dot m_j - \sum_\mathrm{out} \dot m_j \\
\frac{\mathrm{d}U}{\mathrm{d}t} &= \dot Q + \dot W + \sum_\mathrm{in} \dot m_j\,h_j - \sum_\mathrm{out} \dot m_j\,h_j \\
\frac{\mathrm{d}S}{\mathrm{d}t} &= \sum_k \frac{\dot Q_k}{T_{b,k}} + \sum_\mathrm{in} \dot m_j\,s_j - \sum_\mathrm{out} \dot m_j\,s_j + \dot S_\mathrm{gen}, \qquad \dot S_\mathrm{gen} \ge 0
\end{aligned}`,
    derivation: [
      { step: "The balance of any extensive quantity over a boundary, per unit time.",
        eq: String.raw`\text{accumulation} = \text{in} - \text{out} + \text{generation}` },
    ],
    where: [
      { sym: "m", means: "Mass inside the boundary.", unit: "kg" },
      { sym: "t", means: "Time.", unit: "s" },
      { sym: "\\dot m_j", means: "Mass flow of stream \\(j\\).", unit: "kg/s" },
      { sym: "U", means: "Internal energy inside the boundary.", unit: "kJ" },
      { sym: "\\dot Q", means: "Heat flow across the boundary, positive into the system; the sum of the \\(\\dot Q_k\\).", unit: "kW" },
      { sym: "\\dot W", means: "Work flow across the boundary, positive into the system.", unit: "kW" },
      { sym: "h_j", means: "Specific enthalpy of stream \\(j\\) (section 4).", unit: "kJ/kg" },
      { sym: "S", means: "Entropy inside the boundary.", unit: "kJ/K" },
      { sym: "\\dot Q_k", means: "Heat flow \\(k\\), crossing where the boundary is at \\(T_{b,k}\\).", unit: "kW" },
      { sym: "T_{b,k}", means: "Absolute temperature of the boundary where heat \\(k\\) crosses.", unit: "K" },
      { sym: "s_j", means: "Specific entropy of stream \\(j\\).", unit: "kJ/(kg K)" },
      { sym: "\\dot S_\\mathrm{gen}", means: "Entropy generated inside the boundary per unit time.", unit: "kW/K" },
    ],
    note: "The energy of a stream is taken as its enthalpy.  Its kinetic and potential energy are left "
      + "out, here and in the energy balance the engine reports for a steady run, which is written on "
      + "the enthalpy flows of the streams, the duties and the shaft work.  The section Limits gives the "
      + "size of the kinetic term.",
  },
  {
    n: 3,
    title: "State and its variables",
    body: "The balances need \\(h\\) and \\(s\\) of each stream, and these are properties of its state.  "
      + "A property is intensive when it does not depend on the amount (temperature, pressure, specific "
      + "enthalpy, composition) and extensive when it is proportional to it (mass, internal energy, "
      + "entropy).  The phase rule counts the intensive variables that may be set independently in a "
      + "system of several phases in equilibrium.  One phase of one component has two: temperature and "
      + "pressure fix its state.  Two phases of one component have one: on the {@saturation|saturation line} the "
      + "temperature follows from the pressure, and the pair temperature and pressure no longer says how "
      + "much of the stream is vapour.  When the amount of each component is known, two independent "
      + "variables fix the whole state, the split between the phases included, but they must be a pair "
      + "that distinguishes the states on the saturation line: pressure with enthalpy, pressure with "
      + "entropy, or pressure or temperature with the vapour fraction.  The engine holds a stream in the "
      + "same way, as its component flows and two variables, and its flashSpec operation returns the "
      + "state for the pairs named PH, PS, TVF and PVF.",
    formula: String.raw`F = C - \pi + 2`,
    where: [
      { sym: "F", means: "Number of intensive variables that may be set independently (degrees of freedom).", unit: "–" },
      { sym: "C", means: "Number of components.", unit: "–" },
      { sym: "\\pi", means: "Number of phases in equilibrium.", unit: "–" },
    ],
    note: "The relation as written holds without chemical reaction; each independent reaction at "
      + "equilibrium removes one degree of freedom.",
  },
  {
    n: 4,
    title: "Energy balance of a steady flow device: enthalpy",
    body: "To push a stream across the boundary, the surroundings do work on it: a mass \\(\\dot m\\) of "
      + "specific volume \\(v\\) entering against the pressure \\(P\\) receives the flow work "
      + "\\(\\dot m\\,P\\,v\\).  The stream therefore brings its internal energy and this work, and the "
      + "sum is its enthalpy.  The work term \\(\\dot W\\) of the balance is what is left: the work at a "
      + "shaft or at a moving wall.  For a steady device with one inlet and one outlet the mass balance "
      + "gives one flow \\(\\dot m\\), and the energy balance is the first relation below.  It contains "
      + "the four devices of a cycle.  A turbine or a compressor is adiabatic to a good approximation, "
      + "and its work is the enthalpy change of the stream.  A heater, a cooler, a boiler or a condenser "
      + "works without a shaft, and its duty is the enthalpy change.  A valve has neither, and the enthalpy of "
      + "the stream is unchanged across it.  The first example below is a turbine.",
    formula: String.raw`0 = \dot Q + \dot W + \dot m\,(h_\mathrm{in} - h_\mathrm{out}), \qquad h = u + P\,v`,
    where: [
      { sym: "\\dot m", means: "Mass flow through the device.", unit: "kg/s" },
      { sym: "h_\\mathrm{in}", means: "Specific enthalpy of the inlet stream.", unit: "kJ/kg" },
      { sym: "h_\\mathrm{out}", means: "Specific enthalpy of the outlet stream.", unit: "kJ/kg" },
      { sym: "h", means: "Specific enthalpy.", unit: "kJ/kg" },
      { sym: "u", means: "Specific internal energy.", unit: "kJ/kg" },
      { sym: "P", means: "Pressure.", unit: "kPa" },
      { sym: "v", means: "Specific volume.", unit: "m³/kg" },
    ],
    note: "Enthalpy and entropy enter the balances as differences between states of the same matter, so "
      + "their zero does not affect a device without reaction.  The engine prices pure water from the "
      + "IAPWS-IF97 formulation on its {@triple-point|triple-point} reference state, and a mixture on the elements.",
  },
  {
    n: 5,
    title: "Entropy balance of a steady flow device: entropy generation",
    body: "For the same device the entropy balance gives the entropy generated, once the two states "
      + "and the heats are known.  In an adiabatic machine it is the entropy rise of the stream.  The "
      + "outlet state of zero generation at the same outlet pressure is the isentropic state, found "
      + "from the pair pressure and entropy.  It is the reference of the isentropic efficiency: for a "
      + "turbine, the ratio of the work delivered to the work of the isentropic expansion to the same "
      + "pressure.  In a device with heat the result depends on where the boundary is drawn, because "
      + "\\(T_b\\) is the temperature of the boundary where the heat crosses.  A case declares a duty "
      + "and not the temperature of its source or sink.  The engine therefore applies a convention, "
      + "printed with every row of its entropy balance: a heat received is priced at the hottest stream "
      + "of the unit and a heat rejected at the coldest.  This is the boundary drawn at the stream, and "
      + "the generation it gives is the least that the duty allows.  A boundary drawn further out, at "
      + "the furnace or at the cooling water, includes the heat transfer across the temperature "
      + "difference and gives a larger number for the same streams.  The second example shows both.",
    formula: String.raw`\dot S_\mathrm{gen} = \dot m\,(s_\mathrm{out} - s_\mathrm{in}) - \sum_k \frac{\dot Q_k}{T_{b,k}} \ge 0, \qquad \eta_s = \frac{h_\mathrm{in} - h_\mathrm{out}}{h_\mathrm{in} - h_{\mathrm{out},s}}`,
    where: [
      { sym: "s_\\mathrm{in}", means: "Specific entropy of the inlet stream.", unit: "kJ/(kg K)" },
      { sym: "s_\\mathrm{out}", means: "Specific entropy of the outlet stream.", unit: "kJ/(kg K)" },
      { sym: "\\eta_s", means: "Isentropic efficiency of a turbine.", unit: "–" },
      { sym: "h_{\\mathrm{out},s}", means: "Specific enthalpy of the isentropic outlet state: the outlet pressure and the inlet entropy.", unit: "kJ/kg" },
      { sym: "T_b", means: "Absolute temperature of the boundary where a heat crosses.", unit: "K" },
    ],
    note: "For a compressor or a pump the efficiency is the inverse ratio, the isentropic work over the "
      + "work supplied.  The entropy generated, multiplied by the temperature of the environment, is the "
      + "work lost; the chapters Entropy and Exergy take the subject from here.",
  },
  {
    n: 6,
    title: "Where the subject divides",
    body: "The balances are complete, and they are not sufficient.  They need the enthalpy and the "
      + "entropy of each stream as functions of temperature, pressure and composition, and they need the "
      + "state the matter settles in: which phases, of what composition, and how far a reaction has "
      + "gone.  Thermodynamics supplies these in four parts, in this order.  For one substance, \\(h\\), "
      + "\\(s\\) and \\(v\\) come from tables or from one {@equation-of-state|equation of state}, and the cycles are built "
      + "from the four devices of section 4.  For several components in more than one phase, the "
      + "question is which phases form and what each contains; the condition is the equality of the "
      + "{@chemical-potential|chemical potential} of each component in all phases.  For species that react, the question is "
      + "how far; the answer is the minimum of the {@gibbs-energy|Gibbs energy} under the balances of the elements.  "
      + "For ions in solution, the same two questions are asked with the charge as one more balance.  "
      + "Each part supplies terms of the balances of section 2 and changes none of them.  In this "
      + "family, the chapter Temperature treats the variable that fixes the direction of heat and its "
      + "measurement, and the chapter Entropy the property of section 5, its datum and its value for a "
      + "gas.  Phase equilibrium and the models of liquid mixtures are families of their own.",
  },
];

export const SYSTEM_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "kinetic-potential",
    title: "Kinetic and potential energy",
    body: "The energy of a stream is taken as its enthalpy.  A stream at 100 m/s carries a kinetic "
      + "energy of 5 kJ/kg, and a rise of 100 m a potential energy of 0.98 kJ/kg; the enthalpy drop of "
      + "the turbine of the first example is about a thousand kJ/kg.  The terms matter in nozzles, "
      + "diffusers and long vertical lines.",
  },
  {
    id: "steady-devices",
    title: "Steady devices",
    body: "The two examples and the three problems are steady.  The unsteady form is the first equation "
      + "with its left sides kept.",
  },
  {
    id: "equilibrium-states",
    title: "Equilibrium states",
    body: "Each stream is in an equilibrium state.  The wet exhaust of the turbine is equilibrium wet "
      + "steam; the loss of stage efficiency with moisture and the supersaturation of a real expansion "
      + "are not in the run.",
  },
  {
    id: "heat-temperature-convention",
    title: "Temperature of a heat",
    body: "The entropy generation of a unit with a duty is the engine's convention of section 5: the "
      + "duty priced at the temperature of the unit's own stream.  It is a lower bound for the unit "
      + "with its heat transfer.  The values at another boundary temperature are arithmetic of the "
      + "page on the engine's stream entropies.",
  },
  {
    id: "water-formulation",
    title: "Water properties",
    body: "The steam cases use the IAPWS-IF97 industrial formulation, regions 1 to 4.  Its values "
      + "differ in the fourth digit from printed steam tables based on other formulations.",
  },
];

// ---- the problems: new states, the worked solution apart from the statement ----

/** The data of the three problems.  Each solution is computed from engine
 *  numbers by thermodynamicSystemFacts.ts. */
export const SYSTEM_PROBLEM = {
  /** problem 1, a turbine: inlet pressure (bar) and temperature (K), exhaust pressure (bar), efficiency */
  turbine: { Pin: 60, Tin: 723.15, Pout: 0.5, eta: 0.80 },
  /** problem 2, a valve: inlet pressure (bar) and temperature (K), outlet pressure (bar) */
  valve: { Pin: 10, Tin: 450, Pout: 1 },
  /** problem 3, a gas heater: duty (kW), flow (mol/s), inlet state; the constant molar heat
   *  capacity of the paper solution, J/(mol K), 7/2 of the gas constant; a source temperature, K */
  heater: { Q: 5, n: 1, Tin: 298.15, Pin: 1, cp: 29.1, Tsource: 1500 },
} as const;

export interface SystemProblem { n: number; title: string; statement: string }

const P = SYSTEM_PROBLEM;
export const SYSTEM_PROBLEMS: readonly SystemProblem[] = [
  {
    n: 1, title: "Turbine on a new inlet state",
    statement: `Steam at ${P.turbine.Pin} bar and ${P.turbine.Tin} K expands in an adiabatic turbine of `
      + `isentropic efficiency ${P.turbine.eta.toFixed(2)} to ${P.turbine.Pout} bar.  Calculate the `
      + "vapour fraction of the isentropic exhaust, the work per kg of steam, the vapour fraction of the "
      + "real exhaust and the entropy generated per kg of steam.  Use a steam table.",
  },
  {
    n: 2, title: "Throttling valve",
    statement: `Liquid water at ${P.valve.Pin} bar and ${P.valve.Tin} K passes through an insulated valve `
      + `to ${P.valve.Pout} bar.  Throw the switches of the figure for this device, state what is `
      + "conserved, and calculate the outlet temperature, the fraction of the water that leaves as "
      + "vapour and the entropy generated per kg.  Use a steam table.",
  },
  {
    n: 3, title: "Heater on a gas mixture",
    statement: `A heater adds ${P.heater.Q} kW to ${P.heater.n} mol/s of dry air at ${P.heater.Pin} bar and `
      + `${P.heater.Tin} K, at constant pressure.  Calculate the outlet temperature and the entropy rise `
      + `of the stream with a constant molar heat capacity of ${P.heater.cp} J/(mol K).  Then calculate `
      + `the entropy generated for two boundaries: one at the outlet temperature of the air, and one at a `
      + `source at ${P.heater.Tsource} K.`,
  },
];
