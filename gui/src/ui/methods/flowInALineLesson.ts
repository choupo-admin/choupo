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
  Flow of a fluid in a line, the chapter, as DATA (tool id `flow-in-a-line`,
  the FIRST chapter of the family Pressure and flow; BACKLOG C674).

  THE TASK, in one sentence: write the mechanical-energy balance of a fluid
  between two points of a line, evaluate its friction term, and find either
  the pressure difference a flow takes or the flow a pressure difference
  gives -- before any machine.

  WHY THIS IS THE DOOR.  The family opened on the centrifugal pump in its
  system: a machine and a graphical intersection, with the balance of the
  line as a sub-case of its second section.  This chapter starts at the line
  itself.  Its first equation holds for a liquid or a gas, with or without a
  machine; the pump, the gas line, the valve and the nozzle are then
  particular cases of it, each with its own chapter.

  THE FORM IS A HANDBOOK CHAPTER (lessonDocument.tsx, `form: "handbook"`).
  The problems are open problems on new states with the worked solution
  apart from the statement; the chapter carries no multiple-choice quiz.

  WHAT IS THE ENGINE'S.  The worked example is a live run of
  steady/hydraulics/pipe01_water_line as shipped (flowInALineFacts.ts).  The
  engine lines the prose cites are CLAIMS keys of tests/flowInALine.test.ts.
  The gravity flow between two reservoirs and the three problems are the
  page's arithmetic on declared numbers, with the friction factor evaluated
  by the expression the engine's pipe uses (gasLine.churchill).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

/** The opening paragraph: the chapter's summary. */
export const LINE_OPENING = "A fluid flows steadily from one point of a line to another.  Per unit mass it "
  + "carries three forms of mechanical energy: that of its pressure, that of its elevation and that of its "
  + "velocity.  Between the two points friction converts part of this energy to heat, and a machine in the "
  + "line, where there is one, adds or removes shaft work.  The mechanical-energy balance states that the "
  + "change of the three forms equals the shaft work less the friction loss.  It holds for a liquid and for "
  + "a gas, in a pipe, a fitting, a valve or a nozzle.  The friction loss of a straight pipe follows from "
  + "the Darcy-Weisbach equation and a friction factor that depends on the Reynolds number and on the "
  + "relative roughness of the wall; fittings and valves add losses proportional to the velocity head.  "
  + "With these the balance gives the pressure difference that a stated flow takes, or the flow that a "
  + "stated difference of level or pressure produces.";

export const LINE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Mechanical-energy balance between two points of a line",
    body: "The system is the fluid between two sections of a line, section 1 upstream and section 2 "
      + "downstream, in steady flow.  The mass flow is the same at both sections.  Each term of the "
      + "balance is an energy per unit mass of fluid, in J/kg.  The first term is the work of the "
      + "pressure, the second the change of potential energy, the third the change of kinetic energy.  "
      + "The friction loss \\(e_f\\) is the mechanical energy converted to heat between the two sections "
      + "and is never negative.  The shaft work \\(w_s\\) is the work a machine does on the fluid: "
      + "positive for a pump, a fan or a compressor, negative for a turbine, zero in a line without a "
      + "machine.  Where the density is constant the integral is the pressure difference divided by the "
      + "density, and the balance is the Bernoulli equation with a friction term and a work term.  The "
      + "balance is written for liquids and gases in pipes and ducts, through fittings, valves, orifices "
      + "and nozzles, through packed and fluidized beds, for non-Newtonian liquids, for gas-liquid "
      + "mixtures and for suspensions of solids; what changes from one case to another is the relation "
      + "that gives \\(e_f\\) and the relation between density and pressure.  The chapters of this family "
      + "treat the Newtonian liquid with a pump, the gas in a pipe, the gas in a nozzle, the control "
      + "valve, the letdown of a large pressure and the compression of a gas.",
    formula: String.raw`\int_{1}^{2}\frac{\mathrm{d}P}{\rho} + g\,(z_2 - z_1) + \frac{v_2^2 - v_1^2}{2} + e_f = w_s`,
    derivation: [
      { step: "The mass flow is conserved along the line; it fixes the mean velocity at a section of area "
        + "\\(A\\), and for a circular pipe of internal diameter \\(D\\) the area is \\(\\pi D^2/4\\).",
        eq: String.raw`\dot m = \rho_1\,v_1\,A_1 = \rho_2\,v_2\,A_2` },
      { step: "For a liquid the density is constant and leaves the integral.",
        eq: String.raw`\frac{P_2 - P_1}{\rho} + g\,(z_2 - z_1) + \frac{v_2^2 - v_1^2}{2} + e_f = w_s` },
      { step: "Solved for the pressure difference, each term is a pressure in Pa.",
        eq: String.raw`P_1 - P_2 = \rho\,g\,(z_2 - z_1) + \rho\,\frac{v_2^2 - v_1^2}{2} + \rho\,e_f - \rho\,w_s` },
      { step: "Divided by \\(g\\), each term is a height of the flowing fluid in m, a head.",
        eq: String.raw`\frac{P_1 - P_2}{\rho\,g} = (z_2 - z_1) + \frac{v_2^2 - v_1^2}{2\,g} + \frac{e_f}{g} - \frac{w_s}{g}` },
    ],
    where: [
      { sym: "P", means: "Absolute pressure; \\(P_1\\) and \\(P_2\\) at the two sections.", unit: "Pa" },
      { sym: "\\rho", means: "Density of the fluid; \\(\\rho_1\\) and \\(\\rho_2\\) at the two sections.", unit: "kg/m3" },
      { sym: "g", means: "Acceleration of gravity, 9.80665 m/s².", unit: "m/s2" },
      { sym: "z_1", means: "Elevation of section 1 above a datum.", unit: "m" },
      { sym: "z_2", means: "Elevation of section 2 above the same datum.", unit: "m" },
      { sym: "v_1", means: "Mean velocity at section 1.", unit: "m/s" },
      { sym: "v_2", means: "Mean velocity at section 2.", unit: "m/s" },
      { sym: "e_f", means: "Friction loss between the two sections.", unit: "J/kg" },
      { sym: "w_s", means: "Shaft work done on the fluid between the two sections.", unit: "J/kg" },
      { sym: "\\dot m", means: "Mass flow.", unit: "kg/s" },
      { sym: "A", means: "Flow area of a section; \\(A_1\\) and \\(A_2\\) at the two sections.", unit: "m2" },
      { sym: "D", means: "Internal diameter of the pipe.", unit: "m" },
    ],
    note: "The kinetic-energy term written with the mean velocity is exact for a flat {@velocity-profile|velocity profile} and "
      + "close for turbulent flow.  In laminar flow in a circular pipe the kinetic energy per unit mass is "
      + "\\(v^2\\) and not \\(v^2/2\\).  In a pipe of constant diameter carrying a liquid the velocity is the "
      + "same at both sections and the term vanishes.",
  },
  {
    n: 2,
    title: "Friction loss in a straight pipe",
    body: "The friction loss of a straight pipe of constant diameter is proportional to its length, "
      + "measured in diameters, and to the kinetic energy of the fluid.  The factor of proportionality is "
      + "the Darcy friction factor \\(f\\).  It depends on two dimensionless groups: the {@reynolds-number|Reynolds number} "
      + "\\(\\mathrm{Re}\\), the ratio of inertial to viscous forces, and the relative roughness of the wall, "
      + "\\(\\varepsilon/D\\).  The quantity \\(\\rho v^2/2\\) is the velocity head expressed as a pressure; "
      + "the pipe unit of the engine forms it once and multiplies it by \\(fL/D\\) at Pipe.cpp:588.",
    formula: String.raw`e_f = f\,\frac{L}{D}\,\frac{v^2}{2}`,
    derivation: [
      { step: "The Reynolds number of the flow, from the mean velocity and the properties of the fluid.",
        eq: String.raw`\mathrm{Re} = \frac{\rho\,v\,D}{\mu}` },
      { step: "As a pressure drop of a liquid in a horizontal pipe of constant diameter.",
        eq: String.raw`\Delta P_f = \rho\,e_f = f\,\frac{L}{D}\,\frac{\rho\,v^2}{2}` },
    ],
    where: [
      { sym: "f", means: "Darcy friction factor.", unit: "-" },
      { sym: "L", means: "Length of the straight pipe.", unit: "m" },
      { sym: "v", means: "Mean velocity in the pipe.", unit: "m/s" },
      { sym: "\\mathrm{Re}", means: "Reynolds number.", unit: "-" },
      { sym: "\\mu", means: "Dynamic viscosity of the fluid.", unit: "Pa s" },
      { sym: "\\varepsilon", means: "Absolute roughness of the pipe wall.", unit: "m" },
      { sym: "\\Delta P_f", means: "Pressure drop by friction in the straight pipe.", unit: "Pa" },
    ],
    note: "Two friction factors are in use.  The Fanning factor is one quarter of the Darcy factor and is "
      + "used with \\(4L/D\\) in place of \\(L/D\\).  A chart or a correlation is identified by its laminar "
      + "line: \\(64/\\mathrm{Re}\\) for the Darcy factor, \\(16/\\mathrm{Re}\\) for the Fanning factor.  This "
      + "chapter and the engine use the Darcy factor.",
  },
  {
    n: 3,
    title: "Friction factor",
    defines: [
      { id: "friction-factor", name: "Friction factor",
        terms: ["friction factor", "friction factors"] },
    ],
    body: "In laminar flow the velocity profile is a parabola and the friction factor follows from the "
      + "equation of motion without any measurement: \\(f = 64/\\mathrm{Re}\\), independent of the "
      + "roughness.  In turbulent flow the factor is correlated from measurements; it falls slowly with "
      + "the Reynolds number and, at high Reynolds number in a rough pipe, becomes a function of "
      + "\\(\\varepsilon/D\\) alone.  The Colebrook-White equation represents commercial pipes in turbulent "
      + "flow and is implicit in \\(f\\).  The pipe unit of the engine takes the flow as laminar below a "
      + "Reynolds number of 2300 and as turbulent above 4000 (Pipe.cpp:59-60).  Between the two the "
      + "regime depends on the disturbances the flow meets and not on the Reynolds number alone, and the "
      + "unit announces a pipe that falls there.  Its default friction factor (Pipe.cpp:512) is the "
      + "expression of Churchill, one explicit formula for every Reynolds number, evaluated at "
      + "FrictionFactorCorrelation.cpp:315-317 with the groups \\(A\\) and \\(B\\) of "
      + "FrictionFactorCorrelation.cpp:288-290.  Its first term is the laminar law and its second a "
      + "turbulent fit; the twelfth powers make the larger of the two prevail.",
    formula: String.raw`f = 8\left[\left(\frac{8}{\mathrm{Re}}\right)^{12} + \frac{1}{(A + B)^{3/2}}\right]^{1/12}`,
    derivation: [
      { step: "The two groups of the turbulent and transition term.",
        eq: String.raw`A = \left[-2.457\,\ln\!\left(\left(\frac{7}{\mathrm{Re}}\right)^{0.9} + 0.27\,\frac{\varepsilon}{D}\right)\right]^{16}, \qquad B = \left(\frac{37530}{\mathrm{Re}}\right)^{16}` },
      { step: "Laminar flow: the Hagen-Poiseuille relation between pressure drop and mean velocity, "
        + "compared with the Darcy-Weisbach equation, gives the laminar friction factor.",
        eq: String.raw`\Delta P_f = \frac{32\,\mu\,L\,v}{D^2}, \qquad f = \frac{64}{\mathrm{Re}}` },
      { step: "Turbulent flow in commercial pipe: the Colebrook-White equation, solved for \\(f\\) by iteration.",
        eq: String.raw`\frac{1}{\sqrt{f}} = -2\,\log_{10}\!\left(\frac{\varepsilon/D}{3.7} + \frac{2.51}{\mathrm{Re}\,\sqrt{f}}\right)` },
    ],
    where: [
      { sym: "A", means: "Group of the Churchill expression that carries the roughness.", unit: "-" },
      { sym: "B", means: "Group of the Churchill expression that acts in the transition range.", unit: "-" },
    ],
    leadsTo: { tool: "velocity-profile", toolLabel: "Velocity profiles", stepTitle: "From rings to the velocity profile",
      body: "That section builds the parabola from the stress in the tube, and the profiles of liquids whose viscosity changes with the flow." },
    note: "The pipe unit accepts the Colebrook-White equation, the explicit formula of Haaland and the "
      + "smooth-pipe formula of Blasius in place of the default, by the word `model` of the unit.",
  },
  {
    n: 4,
    title: "Fittings and valves",
    body: "A bend, a tee, a valve, an entrance or an exit disturbs the flow over a short distance and "
      + "dissipates mechanical energy there.  The loss of each is expressed as a number \\(K\\) of velocity "
      + "heads, and the losses of a line of one diameter add to the friction of its straight pipe.  The "
      + "pipe unit of the engine reads the list of fittings of the line, sums \\(K\\) and multiplies the sum "
      + "by the velocity head at Pipe.cpp:589.  The coefficient of a fitting is a property of its shape, "
      + "measured in turbulent flow and tabulated in the handbooks.  At the exit of a pipe into a large "
      + "vessel the whole kinetic energy of the jet is dissipated, so that \\(K = 1\\) exactly.  A partly "
      + "closed valve is a fitting whose \\(K\\) is set by its opening; this is the means by which a valve "
      + "controls a flow.",
    formula: String.raw`e_f = \left(f\,\frac{L}{D} + \sum K\right)\frac{v^2}{2}`,
    derivation: [
      { step: "A fitting is sometimes quoted as the length of straight pipe with the same loss, the "
        + "equivalent length.",
        eq: String.raw`L_e = \frac{K\,D}{f}` },
    ],
    where: [
      { sym: "K", means: "Loss coefficient of a fitting, in velocity heads.", unit: "-" },
      { sym: "L_e", means: "Equivalent length of a fitting.", unit: "m" },
    ],
    note: "Where the diameter changes along the line, each length of pipe and each fitting is taken with "
      + "the velocity of its own diameter.",
  },
  {
    n: 5,
    title: "Gravity flow between two reservoirs",
    body: "Two reservoirs open to the atmosphere are joined by a pipe; the surface of the first is a "
      + "height \\(H\\) above the surface of the second.  Section 1 is taken at the upper surface and "
      + "section 2 at the lower.  Both pressures are atmospheric, both surfaces move at a negligible "
      + "velocity and the shaft work is zero.  The balance reduces to one statement: the potential "
      + "energy the fluid gives up, \\(gH\\), is dissipated by friction in the pipe, in its fittings, at "
      + "its entrance and at its exit.  The flow is the one for which the two are equal.  The relation "
      + "is implicit in the velocity, because the friction factor depends on the Reynolds number: a "
      + "value of \\(f\\) is assumed, the velocity is computed, the Reynolds number and \\(f\\) are "
      + "evaluated again, and the cycle is repeated until the velocity no longer changes.  In turbulent "
      + "flow two or three cycles suffice.  The flow increases with the difference of level and with the "
      + "diameter, and no flow is possible from the lower reservoir to the upper one.",
    formula: String.raw`v = \sqrt{\frac{2\,g\,H}{f\,L/D + \sum K}}`,
    derivation: [
      { step: "The balance with \\(P_1 = P_2\\), \\(v_1 = v_2 = 0\\) and \\(w_s = 0\\).",
        eq: String.raw`g\,(z_1 - z_2) = e_f` },
      { step: "The friction loss of the pipe and its fittings, the entrance and the exit included in the sum of \\(K\\).",
        eq: String.raw`g\,H = \left(f\,\frac{L}{D} + \sum K\right)\frac{v^2}{2}` },
      { step: "In laminar flow \\(f = 64/\\mathrm{Re}\\) and, where the fittings are negligible, the velocity follows without iteration.",
        eq: String.raw`v = \frac{\rho\,g\,H\,D^2}{32\,\mu\,L}` },
    ],
    where: [
      { sym: "H", means: "Height of the upper surface above the lower surface, \\(z_1 - z_2\\).", unit: "m" },
    ],
    note: "The same balance, with a pressure difference between two vessels in place of or added to the "
      + "difference of level, gives the flow of a line between two pressure vessels.",
  },
  {
    n: 6,
    title: "Particular cases treated in this family",
    body: "Each later chapter of the family keeps the balance of the first section and changes one of its "
      + "terms.  A pump adds shaft work to a liquid: the work the line requires at each flow, "
      + "\\(w_s = g(z_2 - z_1) + (P_2 - P_1)/\\rho + e_f\\), is the system curve, and the pump operates "
      + "where its own characteristic meets it (chapter Pump).  In a gas the density falls as the "
      + "pressure falls along the pipe, the velocity rises, and the integral of \\(\\mathrm{d}P/\\rho\\) and "
      + "the kinetic-energy term no longer simplify; the flow reaches a limit when the velocity reaches "
      + "that of sound (chapter Gas line).  In a nozzle the area changes over a short length, friction "
      + "is small, and the pressure term is exchanged almost entirely for kinetic energy (chapter Nozzle "
      + "and ejector).  A control valve is a local loss whose coefficient is varied to set the flow, and "
      + "it shares the pressure difference available with the rest of the line (chapter Valve).  A "
      + "letdown valve dissipates a large pressure difference in one step, with flashing of a liquid or "
      + "cooling of a gas (chapter Letdown).  A compressor adds shaft work to a gas, whose density "
      + "changes inside the machine (chapters Compression and Selection).",
    leadsTo: {
      tool: "pump-system",
      toolLabel: "Centrifugal pump in its system",
      stepTitle: "System curve",
      body: "The line of this chapter with a pump in it: the shaft work the line requires as a function "
        + "of the flow, and the flow at which a centrifugal pump supplies it.",
    },
  },
  {
    n: 7,
    title: "Example: a water line read from the engine",
    body: "Water at 300 K enters a line of commercial steel pipe at 5 bar.  The line is 50 m long, of "
      + "0.1 m internal diameter, with two elbows and one globe valve, and its outlet is 2 m above its "
      + "inlet.  The engine's pipe unit evaluates the density and the viscosity of the water, the "
      + "velocity, the Reynolds number and the friction factor, and reports the pressure drop as three "
      + "terms.  The tables below read those numbers from a run of the case as shipped and set beside "
      + "them the terms of the balance evaluated by the page from the same density, viscosity and "
      + "velocity.  The diameter is constant and the fluid a liquid, so the kinetic-energy term is zero; "
      + "the line is without a machine, so the shaft work is zero.",
  },
];

/** What the chapter does not show. */
export const LINE_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "engine-temperature-held",
    title: "The engine's pipe holds the temperature",
    body: "Friction converts mechanical energy to internal energy, and the temperature of a liquid in an "
      + "insulated line rises by \\(e_f/c_p\\), a few thousandths of a kelvin in the example.  The pipe "
      + "unit sets the outlet temperature equal to the inlet temperature; the difference between the "
      + "enthalpy flows of its two streams, shown in the example, is the consequence of that choice and "
      + "of the lower outlet pressure.",
  },
  {
    id: "transition-band",
    title: "Reynolds numbers between 2300 and 4000",
    body: "In this band the friction factor is not a function of the Reynolds number, and no correlation "
      + "predicts it.  The Churchill expression returns a smooth interpolation there, and the engine "
      + "announces a pipe that falls in the band.  A design is moved out of it by the choice of diameter.",
  },
  {
    id: "declared-numbers",
    title: "Declared numbers of the page's balances",
    body: "The densities and viscosities of the gravity-flow calculation and of the problems, the loss "
      + "coefficients of entrances, elbows and valves, the pump efficiency of Problem 3 and the heat "
      + "capacity used for the temperature rise are round values typed by the page and shown where they "
      + "are used.  They are not read from the engine.  The loss coefficients of the example are those "
      + "the shipped case declares.",
  },
  {
    id: "newtonian-single-phase",
    title: "Newtonian fluid, one phase, constant density",
    body: "From the second section onward the relations are those of a Newtonian liquid of constant "
      + "density in a full circular pipe.  The first section's balance is general; the friction relations "
      + "of non-Newtonian liquids, of gas-liquid mixtures and of beds of particles are different ones.",
  },
  {
    id: "loss-coefficients",
    title: "Loss coefficients",
    body: "The coefficient of a fitting varies with its size and make, and in laminar flow it rises as the "
      + "Reynolds number falls.  The values of this chapter are of the size found in the handbooks' "
      + "tables for turbulent flow; no table of coefficients was verified for the list of sources below.",
  },
];

// ---- the gravity-flow calculation of section 5 (declared numbers) ------------

/** Two open reservoirs joined by a steel pipe; water at about 20 °C. */
export const GRAVITY = {
  /** density, kg/m3, and viscosity, Pa s */
  rho: 998, mu: 1.0e-3,
  /** difference of level, m; pipe length and diameter, m; roughness, m */
  H: 12, L: 180, D: 0.05, eps: 4.6e-5,
  /** loss coefficients: entrance, two elbows, open gate valve, exit */
  K: [
    { what: "sharp-edged entrance", K: 0.5, count: 1 },
    { what: "90° elbow", K: 0.9, count: 2 },
    { what: "gate valve, open", K: 0.2, count: 1 },
    { what: "exit into the lower reservoir", K: 1.0, count: 1 },
  ],
  /** the first guess of the friction factor */
  f0: 0.02,
} as const;

// ---- the problems: new states, the worked solution apart from the statement --

export const LINE_PROBLEM = {
  /** problem 1: an oil in laminar flow; kg/m3, Pa s, m3/h, m, m */
  oil: { rho: 900, mu: 0.12, Q: 1.2, D: 0.04, L: 60 },
  /** problems 2 and 3: water; kg/m3, Pa s, m3/h, m, m, m */
  water: { rho: 998, mu: 1.0e-3, Q: 18, D: 0.05, L: 150, eps: 4.6e-5 },
  /** problem 2: four elbows and a check valve; rise, m; outlet pressure, kPa */
  p2: { Kelbow: 0.9, nElbow: 4, Kcheck: 2.0, dz: 8, Pout: 150 },
  /** problem 3: the same line between two open tanks; lift, m; entrance and exit; pump efficiency */
  p3: { lift: 15, Kentrance: 0.5, Kexit: 1.0, eta: 0.65 },
} as const;

export interface LineProblem { n: number; title: string; statement: string }

const P = LINE_PROBLEM;
export const LINE_PROBLEMS: readonly LineProblem[] = [
  {
    n: 1, title: "Laminar flow of an oil",
    statement: `A lubricating oil of density ${P.oil.rho} kg/m³ and viscosity ${P.oil.mu} Pa s flows at `
      + `${P.oil.Q} m³/h through ${P.oil.L} m of horizontal pipe of ${P.oil.D * 1000} mm internal diameter.  `
      + "Calculate the mean velocity, the Reynolds number, the friction factor and the pressure drop.  "
      + "State how the pressure drop changes if the flow is doubled.",
  },
  {
    n: 2, title: "Turbulent flow of water in a rising line",
    statement: `Water of density ${P.water.rho} kg/m³ and viscosity ${P.water.mu * 1000} mPa s flows at `
      + `${P.water.Q} m³/h through ${P.water.L} m of commercial steel pipe of ${P.water.D * 1000} mm internal `
      + `diameter and ${P.water.eps * 1000} mm roughness.  The line has ${P.p2.nElbow} elbows `
      + `(K = ${P.p2.Kelbow} each) and one check valve (K = ${P.p2.Kcheck}), and its outlet is ${P.p2.dz} m `
      + `above its inlet.  The pressure at the outlet is ${P.p2.Pout} kPa.  Calculate the Reynolds number, `
      + "the friction factor from the Churchill expression, the three terms of the pressure difference and "
      + "the pressure required at the inlet.",
  },
  {
    n: 3, title: "A line that requires a pump",
    statement: `The line of Problem 2, with the same fittings, joins two tanks open to the atmosphere.  `
      + `The surface of the receiving tank is ${P.p3.lift} m above the surface of the supply tank.  Take `
      + `K = ${P.p3.Kentrance} for the entrance and K = ${P.p3.Kexit} for the exit.  Show that no flow passes `
      + `from the supply tank to the receiving tank without a machine.  Calculate the shaft work per unit `
      + `mass that a pump delivers to the water at ${P.water.Q} m³/h, the corresponding head, the power `
      + `given to the water, and the power at the shaft for a pump efficiency of ${P.p3.eta}.`,
  },
];
