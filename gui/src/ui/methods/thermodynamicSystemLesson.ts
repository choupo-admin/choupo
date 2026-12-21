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
  + "and to a condenser on engine runs, and ends where the subject divides.  "
  + "The caveat line above this page is the engine's note on the runs behind it: the saturation law of water asked at the turbine inlet temperature, above the critical point of water, where the engine continues the curve from the edge of its window, and the vapour pressure of nitrogen, oxygen and argon evaluated for air above their critical temperatures.  The inlet of the turbine is superheated steam, a single-phase state whose enthalpy and entropy are read from the stream table, and the air of the gas chapters is a single-phase gas.";

export const SYSTEM_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "System and boundary",
    body: "The system is the matter or the region chosen for the calculation, and the boundary is the "
      + "closed surface that separates it from the surroundings.  The boundary is a choice: around one "
      + "machine, around a section of a plant, or around the plant with its utilities.  Three things cross "
      + "it.  Matter crosses as streams, each carrying its own energy and {@entropy|entropy}.  Heat crosses where the "
      + "boundary is at a temperature different from that of the surroundings.  Work crosses at a shaft, "
      + "at a moving wall or as electrical power.  The figure draws the general case.  Three switches "
      + "reduce it to the systems of practice.  A closed system exchanges no matter: a sealed vessel, a batch "
      + "reactor between charging and discharge, the gas in a cylinder under a piston.  A steady system "
      + "has constant inventories: a turbine, compressor, pump, valve, nozzle, heat exchanger, continuous "
      + "reactor or column in continuous operation, and any plant built from them.  An adiabatic system "
      + "exchanges no heat: an insulated machine or vessel.  An isolated system is closed and exchanges "
      + "neither heat nor work.  A tank being filled or emptied is open and unsteady, with all terms "
      + "present.  A power or {@vapour-compression-cycle|refrigeration cycle} is a closed system made of steady flow devices, the "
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
      { sym: "h_j", means: "Specific enthalpy of stream \\(j\\) (section 5).", unit: "kJ/kg" },
      { sym: "S", means: "Entropy inside the boundary.", unit: "kJ/K" },
      { sym: "\\dot Q_k", means: "Heat flow \\(k\\), crossing where the boundary is at \\(T_{b,k}\\).", unit: "kW" },
      { sym: "T_{b,k}", means: "Absolute temperature of the boundary where heat \\(k\\) crosses.", unit: "K" },
      { sym: "s_j", means: "Specific entropy of stream \\(j\\).", unit: "kJ/(kg K)" },
      { sym: "\\dot S_\\mathrm{gen}", means: "{@entropy-generation|Entropy generated} inside the boundary per unit time.", unit: "kW/K" },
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
      { sym: "F", means: "Number of intensive variables that may be set independently (the {@phase-rule|degrees of freedom} of the phase rule).", unit: "-" },
      { sym: "C", means: "Number of components.", unit: "-" },
      { sym: "\\pi", means: "Number of phases in equilibrium.", unit: "-" },
    ],
    note: "The relation as written holds without chemical reaction; each independent reaction at "
      + "equilibrium removes one of the free variables.",
  },
  {
    n: 4,
    title: "State functions and path quantities: d and δ",
    defines: [
      { id: "exact-differential", name: "Exact differential",
        terms: ["exact differential", "state function", "function of state"] },
      { id: "path-quantity", name: "Path quantity",
        terms: ["inexact differential", "path function", "path quantity"] },
    ],
    body: "Two kinds of small change appear in the balances, and the notation keeps them apart.  A "
      + "property of the state (internal energy, enthalpy, entropy, and also temperature, pressure and "
      + "volume) is a state function: it has one value in every state, so its change between two "
      + "states is the difference of the two values, whatever the path between them, and around a "
      + "closed path that returns to the starting state the change is zero.  The small change of a "
      + "state function is an exact differential, written \\(\\mathrm{d}\\).  Heat and work are not "
      + "properties.  They are energy that crosses the boundary during a process, and the amount that "
      + "crosses depends on the path.  Each is a path quantity, and "
      + "its small amount is an inexact differential, written \\(\\delta\\), to say that it is not the "
      + "change of anything: the integral of \\(\\delta Q\\) along a path is the heat \\(Q\\) of that "
      + "path, not a difference \\(Q_2 - Q_1\\), and around a cycle it is the net heat, which equals "
      + "the net work done and is not zero.  The first law is the statement that the combination "
      + "\\(\\delta Q + \\delta W\\) is exact although each term is not.  The second law adds that "
      + "\\(\\delta Q_\\mathrm{rev}/T\\) is exact as well, which is what makes the entropy a property "
      + "of the state.  That is the less obvious claim, because \\(\\delta Q_\\mathrm{rev}\\) alone is "
      + "not, and the derivation gives three arguments for it, in this order: the reversible engines "
      + "of Carnot, the test of exactness on the ideal gas, and the count of arrangements of the "
      + "molecules.  The engine's numbers for two paths of one gas between the same two states, and "
      + "for the closed cycle, are in the example after the derivation.",
    formula: String.raw`\mathrm{d}S = \frac{\delta Q_\mathrm{rev}}{T}, \qquad \mathrm{d}S = \frac{\delta Q}{T_b} + \delta S_\mathrm{gen}, \qquad \delta S_\mathrm{gen} \ge 0`,
    derivation: [
      { step: "The first law, from the experiments of Joule: the sum of the heat and the work received around any closed path is zero, so the energy is a state function, and its small change is the exact combination of two inexact terms.",
        eq: String.raw`\oint \left(\delta Q + \delta W\right) = 0, \qquad \mathrm{d}U = \delta Q + \delta W` },
      { step: "First argument, Carnot.  All reversible engines working between the same two temperatures have the same efficiency, whatever the substance: two engines that differed could be coupled, one run backwards on the work of the other, to move heat from cold to hot with no work, which the second law excludes.  The efficiency is then a function of the two temperatures alone, and so is the ratio of the heats of a Carnot cycle (two isotherms and two adiabats).  Kelvin defined the thermodynamic temperature by that ratio, the heat received over the heat rejected equal to the ratio of the two temperatures; the ideal-gas thermometer reads the same temperature.  With the heats counted positive into the engine, the relation is one sum.",
        eq: String.raw`\frac{Q_h}{T_h} + \frac{Q_c}{T_c} = 0` },
      { step: "Any reversible cycle can be covered by a mesh of small Carnot cycles.  Each interior side is traversed twice, in opposite senses, and cancels; only the outer boundary is left, as a staircase of isotherms and adiabats, and an adiabat carries no heat.  Adding the relation of the previous step over the mesh gives one statement for every reversible cycle.",
        eq: String.raw`\oint \frac{\delta Q_\mathrm{rev}}{T} = 0` },
      { step: "A quantity whose integral vanishes around every closed path has the same integral between two states along every path, as for \\(U\\) in the first step.  The integral from a reference state to a state is therefore a function of that state alone, and it defines the entropy.",
        eq: String.raw`S - S_\mathrm{ref} = \int_\mathrm{ref}^\mathrm{state} \frac{\delta Q_\mathrm{rev}}{T}` },
      { step: "Second argument, the test of exactness.  A differential \\(a\\,\\mathrm{d}x + b\\,\\mathrm{d}y\\) is exact only if the mixed second derivatives of one function agree, \\(\\partial a/\\partial y = \\partial b/\\partial x\\).  For one mole of an ideal gas the energy depends on \\(T\\) alone and the pressure is \\(RT/V\\), so the first law with \\(\\delta W = -P\\,\\mathrm{d}V\\) gives the reversible heat.",
        eq: String.raw`\delta Q_\mathrm{rev} = C_v\,\mathrm{d}T + \frac{RT}{V}\,\mathrm{d}V` },
      { step: "The test fails: the cross derivatives are different, so \\(\\delta Q_\\mathrm{rev}\\) is not the change of any function of \\(T\\) and \\(V\\).",
        eq: String.raw`\frac{\partial C_v}{\partial V} = 0 \;\ne\; \frac{\partial}{\partial T}\!\left(\frac{RT}{V}\right) = \frac{R}{V}` },
      { step: "Divided by \\(T\\), the same differential passes: both cross derivatives are zero.  The factor \\(1/T\\) is an integrating factor of \\(\\delta Q_\\mathrm{rev}\\).  The second law states that such a factor exists for every substance, and it is the reciprocal of the thermodynamic temperature.",
        eq: String.raw`\frac{\delta Q_\mathrm{rev}}{T} = \frac{C_v}{T}\,\mathrm{d}T + \frac{R}{V}\,\mathrm{d}V, \qquad \frac{\partial}{\partial V}\!\left(\frac{C_v}{T}\right) = 0 = \frac{\partial}{\partial T}\!\left(\frac{R}{V}\right)` },
      { step: "Third argument, Boltzmann, counted classically.  The entropy of a state of given energy, volume and number of molecules is proportional to the logarithm of the number \\(\\Omega\\) of arrangements, positions and velocities of the molecules, that are compatible with it.  A state that can be reached in more ways is the more probable one, and the logarithm makes the entropies of two independent systems add, as the counts multiply.",
        eq: String.raw`S = k\,\ln\Omega` },
      { step: "Doubling the volume of an ideal gas at constant temperature gives each of the \\(N\\) molecules twice as many places to be in, and the velocities are unchanged.  The count is multiplied by \\(2\\) once for each molecule.  With \\(R = N_A k\\) and \\(n = N/N_A\\), this is the macroscopic result \\(nR\\ln(V_2/V_1)\\) of the integration of the previous argument, for \\(V_2 = 2V_1\\).",
        eq: String.raw`\Omega_2 = 2^{N}\,\Omega_1, \qquad \Delta S = k\ln\frac{\Omega_2}{\Omega_1} = N k \ln 2 = n R \ln 2` },
      { step: "In a real process the heat is received at the boundary temperature and the entropy changes by more than the heat divided by that temperature.  The excess is generated inside the boundary, it is never negative, and it is again a path quantity: it depends on how the process was run, as the work lost does.  This is the entropy balance of section 2, in differential form.",
        eq: String.raw`\mathrm{d}S = \frac{\delta Q}{T_b} + \delta S_\mathrm{gen}` },
    ],
    where: [
      { sym: "\\mathrm{d}", means: "Small change of a state function (an exact differential).", unit: "-" },
      { sym: "\\delta", means: "Small amount of a path quantity (an inexact differential): heat, work or entropy generated.", unit: "-" },
      { sym: "\\oint", means: "Sum around a closed path that returns to its starting state.", unit: "-" },
      { sym: "Q", means: "Heat crossing the boundary during a process, positive into the system.", unit: "J" },
      { sym: "W", means: "Work crossing the boundary during a process, positive into the system.", unit: "J" },
      { sym: "U", means: "Internal energy of the system.", unit: "J" },
      { sym: "S", means: "Entropy of the system.", unit: "J/K" },
      { sym: "\\Delta S", means: "Change of entropy of the system between two states.", unit: "J/K" },
      { sym: "S_\\mathrm{ref}", means: "Entropy of the reference state of the integral.", unit: "J/K" },
      { sym: "Q_\\mathrm{rev}", means: "Heat received along a reversible path.", unit: "J" },
      { sym: "T", means: "Absolute temperature of the system.", unit: "K" },
      { sym: "T_b", means: "Absolute temperature of the boundary where the heat crosses.", unit: "K" },
      { sym: "S_\\mathrm{gen}", means: "Entropy generated inside the boundary.", unit: "J/K" },
      { sym: "Q_h", means: "Heat received from the hot reservoir in a Carnot cycle.", unit: "J" },
      { sym: "Q_c", means: "Heat received from the cold reservoir in a Carnot cycle, negative: it is rejected.", unit: "J" },
      { sym: "T_h", means: "Temperature of the hot reservoir.", unit: "K" },
      { sym: "T_c", means: "Temperature of the cold reservoir.", unit: "K" },
      { sym: "a", means: "Coefficient of \\(\\mathrm{d}x\\) in a differential of two variables.", unit: "-" },
      { sym: "b", means: "Coefficient of \\(\\mathrm{d}y\\) in a differential of two variables.", unit: "-" },
      { sym: "N", means: "Number of molecules.", unit: "-" },
      { sym: "x", means: "First variable of a differential of two variables.", unit: "-" },
      { sym: "y", means: "Second variable of a differential of two variables.", unit: "-" },
      { sym: "C_v", means: "Molar heat capacity at constant volume of the ideal gas.", unit: "J/(mol K)" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "V", means: "Volume of the system.", unit: "m3" },
      { sym: "P", means: "Pressure.", unit: "Pa" },
      { sym: "V_1", means: "Volume of the first state of an expansion.", unit: "m3" },
      { sym: "V_2", means: "Volume of the second state of an expansion.", unit: "m3" },
      { sym: "k", means: "Boltzmann constant, the gas constant per molecule.", unit: "J/K" },
      { sym: "\\Omega", means: "Number of arrangements of the molecules compatible with the state.", unit: "-" },
      { sym: "\\Omega_1", means: "Number of arrangements in the first state.", unit: "-" },
      { sym: "\\Omega_2", means: "Number of arrangements in the second state.", unit: "-" },
      { sym: "N_A", means: "Avogadro constant.", unit: "1/mol" },
      { sym: "n", means: "Amount of gas.", unit: "mol" },
    ],
    note: "Quantum mechanics enters the count in one place only.  It fixes the size of the cell in which "
      + "positions and velocities are counted, through Planck's constant, and the factor of the "
      + "factorial of the number of molecules for molecules that cannot be told apart, so that the "
      + "count is a pure number and the entropy has an absolute value: the third-law entropies of the "
      + "tables, and for a monatomic gas the Sackur-Tetrode equation.  A change of entropy between two "
      + "states of the same amount of the same gas needs neither, because both factors cancel in the "
      + "ratio of the two counts.",
  },
  {
    n: 5,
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
      { sym: "v", means: "Specific volume.", unit: "m3/kg" },
    ],
    note: "Enthalpy and entropy enter the balances as differences between states of the same matter, so "
      + "their zero does not affect a device without reaction.  The engine prices pure water from the "
      + "IAPWS-IF97 formulation on its {@triple-point|triple-point} reference state, and a mixture on the elements.",
  },
  {
    n: 6,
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
      { sym: "\\eta_s", means: "Isentropic efficiency of a turbine.", unit: "-" },
      { sym: "h_{\\mathrm{out},s}", means: "Specific enthalpy of the isentropic outlet state: the outlet pressure and the inlet entropy.", unit: "kJ/kg" },
      { sym: "T_b", means: "Absolute temperature of the boundary where a heat crosses.", unit: "K" },
    ],
    note: "For a compressor or a pump the efficiency is the inverse ratio, the isentropic work over the "
      + "work supplied.  The entropy generated, multiplied by the temperature of the environment, is the "
      + "work lost; the chapters on entropy and {@exergy|exergy} take the subject from here.",
  },
  {
    n: 7,
    title: "Where the subject divides",
    body: "The balances are complete, and they are not sufficient.  They need the enthalpy and the "
      + "entropy of each stream as functions of temperature, pressure and composition, and they need the "
      + "state the matter settles in: which phases, of what composition, and how far a reaction has "
      + "gone.  Thermodynamics supplies these in four parts, in this order.  For one substance, \\(h\\), "
      + "\\(s\\) and \\(v\\) come from tables or from one {@equation-of-state|equation of state}, and the cycles are built "
      + "from the four devices of section 5.  For several components in more than one phase, the "
      + "question is which phases form and what each contains; the condition is the equality of the "
      + "{@chemical-potential|chemical potential} of each component in all phases.  For species that react, the question is "
      + "how far; the answer is the minimum of the {@gibbs-energy|Gibbs energy} under the balances of the elements.  "
      + "For ions in solution, the same two questions are asked with the charge as one more balance.  "
      + "Each part supplies terms of the balances of section 2 and changes none of them.  In this "
      + "family, the chapter Temperature treats the variable that fixes the direction of heat and its "
      + "measurement, and the chapter Entropy the property of section 6, its datum and its value for a "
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
    body: "The first two examples and the first three problems are steady; Example 3 and problem 4 follow a closed amount of gas along reversible paths.  The unsteady form is the first equation "
      + "with its left sides kept.",
  },
  {
    id: "ideal-gas-paths",
    title: "Reversible paths of an ideal gas",
    body: "The paths of Example 3 are reversible and the gas is the ideal gas of the engine, with the "
      + "enthalpy a function of the temperature alone.  For that reason the two isobaric legs give one "
      + "heat and the two paths differ only in the isothermal leg; for a real gas the isobaric legs differ "
      + "as well.  The state functions are the same in all cases, and so is the conclusion about the heat.",
  },
  {
    id: "equilibrium-states",
    title: "Equilibrium states",
    body: "Each stream is in an equilibrium state.  The wet exhaust of the turbine is equilibrium wet "
      + "steam; the loss of {@stage-efficiency|stage efficiency} with moisture and the supersaturation of a real expansion "
      + "are not in the run.",
  },
  {
    id: "heat-temperature-convention",
    title: "Temperature of a heat",
    body: "The entropy generation of a unit with a duty is the engine's convention of section 6: the "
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
  {
    n: 4, title: "Two paths from another state",
    statement: "The nitrogen of Example 3 is taken from D (300 K, 0.5 bar) to B (600 K, 5 bar) by two reversible "
      + "paths.  Path (i) heats it at 0.5 bar to E (600 K, 0.5 bar) and then compresses it at 600 K.  Path (ii) "
      + "compresses it at 300 K to C2 and then heats it at 5 bar.  Calculate the heat and the change of entropy "
      + "of each path from the enthalpies and entropies of the four states, and say which of the two results "
      + "depends on the path.",
  },
];
