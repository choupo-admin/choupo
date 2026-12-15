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
  The chapter "Compressible flow of a gas in a pipe" (C535, handbook form;
  page C506): the isothermal gas line of the engine's `pipe` unit, with the
  adiabatic line of the textbook beside it.

  One step per quantity or method, titled by it: the isothermal equation, the
  friction factor, the mean-density (incompressible) formula, the Mach number
  and choked flow, adiabatic flow, the validity checks of the engine's unit.
  Each relation is stated as the engine evaluates it (Pipe::solveGasLine in
  src/unitOperations/hydraulics/Pipe.cpp, the Churchill correlation in
  src/unitOperations/hydraulics/friction/FrictionFactorCorrelation.cpp); where
  the textbook relation differs, both are given and named.  The engine
  statements the text relies on are GAS_CITES: a file and a fragment of it,
  never a line number, held to the source by tests/gasLine.test.ts.

  Prose here quotes no number of a run; the numbers on the page are the
  arithmetic of gasLine.ts at the inputs of the case
  steady/hydraulics/pipe09_isothermal_gas_line, held by the test to that
  case's golden.  The adiabatic relations are the page's arithmetic on a
  perfect gas; the engine evaluates none of them.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** One citation of the engine: the file must hold the fragment. */
export interface GasCite { readonly file: string; readonly contains: string }

const PIPE = "src/unitOperations/hydraulics/Pipe.cpp";
const FRIC = "src/unitOperations/hydraulics/friction/FrictionFactorCorrelation.cpp";

/** The engine statements the sections rely on (a fragment, never a line number). */
export const GAS_CITES: Readonly<Record<string, GasCite>> = {
  density: { file: PIPE, contains: "const scalar rho1 = thermo.density(T, Pin, z, DensityPhase::Vapour);" },
  viscosity: { file: PIPE, contains: "const scalar mu = thermo.viscosityGas(T, Pin, z);" },
  ratio: { file: PIPE, contains: "const scalar c    = Pin / rho1;" },
  reynolds: { file: PIPE, contains: "const scalar Re   = G * D / mu;" },
  frictionDefault: { file: PIPE, contains: 'operDict->lookupWordOrDefault("model", "Churchill")' },
  transitionBand: { file: PIPE, contains: "is an interpolation, not a prediction" },
  laminarBound: { file: PIPE, contains: "constexpr scalar Re_laminar = 2300.0;" },
  turbulentBound: { file: PIPE, contains: "constexpr scalar Re_turb    = 4000.0;" },
  churchillInner: { file: FRIC, contains: "const scalar a_inner = std::pow(7.0 / c.Re, 0.9) + 0.27 * c.relRough;" },
  churchillA: { file: FRIC, contains: "A = std::pow(-2.457 * std::log(a_inner), 16.0);" },
  churchillB: { file: FRIC, contains: "B = std::pow(37530.0 / c.Re, 16.0);" },
  churchillF: { file: FRIC, contains: "r.f = 8.0 * std::pow(term, 1.0 / 12.0);" },
  resistance: { file: PIPE, contains: "const scalar Kfric = f * L / D + sumK;" },
  exactResidual: { file: PIPE, contains: "return Pin * Pin - P2 * P2 - cG2 * (Kfric + 2.0 * std::log(Pin / P2));" },
  newton: { file: PIPE, contains: "scalar Pn = P2 - gv / dg(P2);" },
  bisection: { file: PIPE, contains: "if (!(Pn > lo && Pn < hi)) Pn = 0.5 * (lo + hi);" },
  meanDensity: { file: PIPE, contains: "const scalar P2mean = std::sqrt(Pin * Pin - cG2 * Kfric);" },
  meanError: { file: PIPE, contains: "const scalar meanErr = (P2mean - P2) / P2;" },
  flagComment: { file: PIPE, contains: "A flag level, not a derived bound" },
  flagLevel: { file: PIPE, contains: "if (dropFrac > 0.4)" },
  chokePressure: { file: PIPE, contains: "const scalar Pch   = G * std::sqrt(c);" },
  machInlet: { file: PIPE, contains: "const scalar M1    = Pch / Pin;" },
  inletStopped: { file: PIPE, contains: "the inlet is at or beyond the isothermal sonic limit: P_in = " },
  maxResistance: { file: PIPE, contains: "const scalar KfricMax = (Pin * Pin - Pch * Pch) / cG2 - 2.0 * std::log(Pin / Pch);" },
  maxLength: { file: PIPE, contains: "const scalar Lmax = (KfricMax - sumK) * D / f;" },
  lineStopped: { file: PIPE, contains: "the line is choked.  f L/D + SUM K = " },
  lineAdvice: { file: PIPE, contains: "shorten the line, enlarge D or lower the flow." },
  slopeStopped: { file: PIPE, contains: "The gas line is horizontal: the elevation" },
  transportNeeded: { file: PIPE, contains: "if (!thermo.hasTransport())" },
  isothermalOnly: { file: PIPE, contains: "adiabatic and Joule-Thomson effects are not modelled; Z held at its inlet value" },
};

/** The chapter's opening paragraph: its summary. */
export const GAS_OPENING = "A gas flowing in a pipe of constant area expands as friction lowers its "
  + "pressure \\(P\\): at a constant mass flux \\(G\\) the velocity \\(u = G/\\rho\\) rises as the "
  + "density \\(\\rho\\) falls, so the pressure gradient steepens along the line and the incompressible "
  + "(Darcy) formula no longer applies with a single density.  For isothermal flow of a gas with "
  + "\\(P/\\rho = c\\) constant the momentum balance integrates to "
  + "\\(P_1^2 - P_2^2 = c\\,G^2\\,[f L/D + 2\\ln(P_1/P_2)]\\); the logarithm is the acceleration of the "
  + "gas, and the formula written with the mean density is the same equation without it.  The gradient "
  + "becomes infinite where the velocity reaches \\(\\sqrt{c}\\), the isothermal speed of sound: the "
  + "flow is choked, at a {@mach-number|Mach number} \\(1/\\sqrt{k}\\) on the adiabatic scale (\\(k\\) the "
  + "heat-capacity ratio), and a given inlet state can feed a line only up to a length "
  + "\\(L_\\mathrm{max}\\).  Adiabatic flow obeys a different relation and chokes at Mach 1.  The figure "
  + "is the engine's isothermal gas line for nitrogen at 8 bar and 300 K in a 50 mm steel pipe, "
  + "against the mean-density formula; the two controls set the flow and the length.";

export const GAS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Isothermal flow",
    body: "Assumptions: steady flow of a single gas phase in a horizontal pipe of constant "
      + "cross-section; the temperature \\(T\\) constant along the line (the wall exchanges whatever "
      + "heat that requires); the ratio \\(c = P/\\rho\\) constant.  Continuity fixes the mass flux "
      + "\\(G\\) at every section, so the velocity is \\(u = G c/P\\) and rises as the pressure falls.  "
      + "The mechanical-energy balance with Darcy friction then integrates in closed form to the "
      + "relation below, implicit in the outlet pressure \\(P_2\\).  The term \\(f L/D\\) is the "
      + "friction of the wall; the term \\(2\\ln(P_1/P_2)\\) is the kinetic energy the gas gains.  "
      + "As the engine evaluates it (Pipe::solveGasLine, src/unitOperations/hydraulics/Pipe.cpp): "
      + "\\(c\\) is the inlet pressure divided by the vapour density that the case's property "
      + "package returns at the inlet, so the compressibility factor \\(Z\\) is that of the package's "
      + "{@equation-of-state|equation of state} at the inlet and is held there; the loss coefficients of the fittings "
      + "\\(\\sum K\\) are added to \\(f L/D\\) inside the bracket; the equation is solved for "
      + "\\(P_2\\) by {@newton-method|Newton's method} started from the mean-density value and kept between the "
      + "choking pressure and \\(P_1\\), with a bisection step whenever an iterate leaves that "
      + "interval.  The textbook form usually writes \\(c = R T/M\\) for an ideal gas and carries no "
      + "fittings; with \\(Z = 1\\) and \\(\\sum K = 0\\), as on this page, the two coincide.",
    formula: String.raw`P_1^2 - P_2^2 = c\,G^2\left[\frac{f\,L}{D} + \sum K + 2\ln\frac{P_1}{P_2}\right] \qquad c = \frac{P_1}{\rho_1} = \frac{Z\,R\,T}{M} \qquad G = \frac{\dot m}{S}`,
    where: [
      { sym: "P_1", means: "Pressure at the inlet of the line.", unit: "Pa" },
      { sym: "P_2", means: "Pressure at the outlet of the line (the unknown).", unit: "Pa" },
      { sym: "c", means: "Ratio of pressure to density, constant along an isothermal line; "
        + "its square root is the isothermal speed of sound.", unit: "m2/s2" },
      { sym: "G", means: "Mass flux, the mass flow over the cross-section; constant along a "
        + "pipe of constant area.", unit: "kg/(m2 s)" },
      { sym: "f", means: "Darcy {@friction-factor|friction factor}, one value for the whole line.", unit: "-" },
      { sym: "L", means: "Length of the line.", unit: "m" },
      { sym: "D", means: "Internal diameter of the pipe.", unit: "m" },
      { sym: "K", means: "Loss coefficient of a fitting, in velocity heads; zero on this page.",
        unit: "-" },
      { sym: "\\rho_1", means: "Gas density at the inlet, from the property package.", unit: "kg/m3" },
      { sym: "Z", means: "Compressibility factor at the inlet, held along the line; 1 for the "
        + "ideal gas.", unit: "-" },
      { sym: "R", means: "Universal gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature, held constant along the line.", unit: "K" },
      { sym: "M", means: "Molar mass of the gas.", unit: "kg/mol" },
      { sym: "\\dot m", means: "Mass flow.", unit: "kg/s" },
      { sym: "S", means: "Cross-section of the pipe, pi D squared over 4.", unit: "m2" },
      { sym: "P", means: "Pressure at a section of the line.", unit: "Pa" },
      { sym: "\\rho", means: "Gas density at a section, P/c.", unit: "kg/m3" },
      { sym: "u", means: "Velocity of the gas at a section, G c / P.", unit: "m/s" },
      { sym: "x", means: "Distance from the inlet along the line.", unit: "m" },
    ],
    derivation: [
      { step: "Mechanical-energy balance on a slice of pipe, per unit mass, with Darcy friction.",
        eq: String.raw`\frac{\mathrm{d}P}{\rho} + u\,\mathrm{d}u + \frac{f}{2D}\,u^2\,\mathrm{d}x = 0` },
      { step: "Isothermal gas: density P/c, velocity u = G c / P; multiply by P squared over c squared.",
        eq: String.raw`\frac{P}{c}\,\mathrm{d}P - \frac{G^2}{P}\,\mathrm{d}P + \frac{f\,G^2}{2D}\,\mathrm{d}x = 0` },
      { step: "Integrate from the inlet to a position x.",
        eq: String.raw`P_1^2 - P^2 = c\,G^2\left[\frac{f\,x}{D} + 2\ln\frac{P_1}{P}\right]` },
    ],
    note: "The profile of the figure is the last line of the derivation solved for P at each x.  "
      + "The pipe of the page carries no fittings.",
  },
  {
    n: 2,
    title: "Friction factor",
    body: "\\(f\\) is the Darcy (Moody) friction factor, defined by the wall loss "
      + "\\(f\\,(L/D)\\,\\rho u^2/2\\); the Fanning factor of many texts is one quarter of it, and "
      + "the friction term then reads \\(4 f_F L/D\\).  The {@reynolds-number|Reynolds number} of a gas line is "
      + "\\(\\mathrm{Re} = G D/\\mu\\).  \\(G\\) and \\(D\\) are constant, and the viscosity of a gas "
      + "at moderate pressure depends on temperature only, so in isothermal flow Re is the same at "
      + "every section although the velocity changes, and one friction factor serves the whole "
      + "line.  The engine evaluates the gas viscosity once, at the inlet state, from the case's "
      + "transport model, and \\(f\\) from the correlation the case names; the default is "
      + "Churchill's, a single explicit expression for every Re and relative roughness that "
      + "contains the laminar law \\(64/\\mathrm{Re}\\) as its limit.  Between Re = 2300 and 4000 "
      + "the engine announces that the value is an interpolation.  The textbook route is the "
      + "Moody chart or the implicit Colebrook equation in the turbulent range; Churchill's "
      + "expression is explicit and is a correlation of its own, not that equation.  In adiabatic flow the "
      + "temperature falls along the line, the viscosity with it, and Re rises slightly; the usual "
      + "practice, followed in the adiabatic section of this chapter, takes \\(f\\) constant.",
    formula: String.raw`f = 8\left[\left(\frac{8}{\mathrm{Re}}\right)^{12} + \frac{1}{(A+B)^{3/2}}\right]^{1/12} \qquad A = \left[-2.457\,\ln\!\left(\left(\frac{7}{\mathrm{Re}}\right)^{0.9} + 0.27\,\frac{\epsilon}{D}\right)\right]^{16} \qquad B = \left(\frac{37530}{\mathrm{Re}}\right)^{16}`,
    where: [
      { sym: "\\mathrm{Re}", means: "Reynolds number, G D / mu.", unit: "-" },
      { sym: "\\mu", means: "Viscosity of the gas at the temperature of the line.", unit: "Pa s" },
      { sym: "f_F", means: "Fanning friction factor, f/4.", unit: "-" },
      { sym: "A", means: "Turbulent term of Churchill's expression (smooth and rough wall).",
        unit: "-" },
      { sym: "B", means: "Transition term of Churchill's expression.", unit: "-" },
      { sym: "\\epsilon", means: "Absolute roughness of the wall.", unit: "m" },
    ],
    note: "Because Re is proportional to the flow, the flow control of the figure changes f; the "
      + "length control leaves it unchanged.",
  },
  {
    n: 3,
    title: "Mean-density formula",
    body: "The incompressible formula \\(\\Delta P = (f L/D)\\,G^2/(2\\rho_m)\\) applied with the "
      + "arithmetic mean of the inlet and outlet densities, \\(\\rho_m = (P_1 + P_2)/(2c)\\), gives "
      + "\\((P_1 - P_2)(P_1 + P_2) = c\\,G^2 f L/D\\): the isothermal equation with the logarithm "
      + "left out.  It is explicit in \\(P_2\\).  Its error is that of neglecting "
      + "\\(2\\ln(P_1/P_2)\\) beside \\(f L/D\\): negligible while the pressure ratio is near 1 or "
      + "the line is long in diameters, and growing without bound as the outlet approaches the "
      + "choking pressure, where the exact gradient is infinite and the formula's is finite.  The "
      + "formula always returns an outlet pressure above the exact one, so it understates the "
      + "pressure drop.  The engine reports both outlet pressures and the relative error "
      + "\\(\\varepsilon_P\\) of the formula.  It also issues an advisory when the exact drop "
      + "exceeds 40 % of the inlet pressure; the source states that this level is a convention "
      + "marking where the isothermal assumption weakens, not a bound derived from the equations.",
    formula: String.raw`P_{2,m}^2 = P_1^2 - c\,G^2\left[\frac{f\,L}{D} + \sum K\right] \qquad \varepsilon_P = \frac{P_{2,m} - P_2}{P_2}`,
    where: [
      { sym: "P_{2,m}", means: "Outlet pressure by the mean-density formula.", unit: "Pa" },
      { sym: "\\rho_m", means: "Arithmetic mean of the inlet and outlet densities.", unit: "kg/m3" },
      { sym: "\\Delta P", means: "Pressure drop of the line, P_1 - P_2.", unit: "Pa" },
      { sym: "\\varepsilon_P", means: "Relative error of the formula's outlet pressure against "
        + "the exact one; positive.", unit: "-" },
    ],
    note: "The error of the pressure drop and the error of the outlet pressure are different "
      + "numbers: where a line has lost most of its pressure, a small error in the drop is a large "
      + "error in the outlet pressure.  The table gives both.",
  },
  {
    n: 4,
    title: "Mach number and choked flow",
    body: "Solved for the gradient, the differential balance reads "
      + "\\(\\mathrm{d}P/\\mathrm{d}x = -(f G^2/2D)/(P/c - G^2/P)\\).  The denominator vanishes at "
      + "\\(P_\\mathrm{ch} = G\\sqrt{c}\\), where the velocity equals \\(\\sqrt{c}\\).  The isothermal "
      + "{@mach-number|Mach number} \\(\\mathrm{Ma}_T = u/\\sqrt{c}\\) is 1 there; along the line it equals "
      + "\\(P_\\mathrm{ch}/P\\).  A subsonic isothermal flow cannot pass below that pressure inside "
      + "the pipe, so the outlet pressure is bounded below by \\(P_\\mathrm{ch}\\) and the "
      + "resistance of the line by the value that brings the outlet to it.  That bound depends on "
      + "the inlet Mach number only; for a small \\(\\mathrm{Ma}_{T,1}\\) it is close to "
      + "\\(1/\\mathrm{Ma}_{T,1}^2\\).  The engine computes \\(P_\\mathrm{ch}\\), the inlet Mach "
      + "number and the longest line \\(L_\\mathrm{max}\\) (the bound less \\(\\sum K\\), times "
      + "\\(D/f\\)) before it solves for the outlet.  An inlet with \\(\\mathrm{Ma}_{T,1} \\ge 1\\) "
      + "or a line at or beyond the bound stops the run with a message that names the limit and "
      + "advises a shorter line, a larger diameter or a lower flow.  A real line longer than "
      + "\\(L_\\mathrm{max}\\) chokes at its exit and passes a smaller flow, set by the exit; the "
      + "engine's unit takes the flow as given and leaves that calculation to the user.",
    formula: String.raw`P_\mathrm{ch} = G\sqrt{c} \qquad \mathrm{Ma}_T = \frac{u}{\sqrt{c}} = \frac{P_\mathrm{ch}}{P} \qquad \left(\frac{f\,L}{D} + \sum K\right)_\mathrm{max} = \frac{P_1^2 - P_\mathrm{ch}^2}{c\,G^2} - 2\ln\frac{P_1}{P_\mathrm{ch}} = \frac{1 - \mathrm{Ma}_{T,1}^2}{\mathrm{Ma}_{T,1}^2} + \ln \mathrm{Ma}_{T,1}^2`,
    where: [
      { sym: "P_\\mathrm{ch}", means: "Choking pressure: the pressure at which the isothermal "
        + "Mach number is 1.", unit: "Pa" },
      { sym: "\\mathrm{Ma}_T", means: "Isothermal Mach number, the velocity over the square root "
        + "of c.", unit: "-" },
      { sym: "\\mathrm{Ma}_{T,1}", means: "Isothermal Mach number at the inlet, P_ch / P_1.",
        unit: "-" },
      { sym: "L_\\mathrm{max}", means: "Longest line the inlet state can feed at the given flow.",
        unit: "m" },
    ],
  },
  {
    n: 5,
    title: "Adiabatic flow",
    body: "With an insulated wall the stagnation enthalpy is constant instead of the temperature.  "
      + "For a perfect gas of heat-capacity ratio \\(k\\) the speed of sound is \\(\\sqrt{k c}\\), "
      + "so at a given state the Mach number is \\(\\mathrm{Ma} = \\mathrm{Ma}_T/\\sqrt{k}\\); the "
      + "temperature follows from \\(T\\,[1 + (k-1)\\mathrm{Ma}^2/2]\\) constant and falls as the gas "
      + "accelerates.  Momentum, continuity and energy integrate to the adiabatic friction "
      + "relation below (Fanno flow): \\(f L^*/D\\) is the resistance that takes the flow from Mach "
      + "number Ma to 1, and the resistance between two sections is the difference of its values.  "
      + "Adiabatic flow chokes at \\(\\mathrm{Ma} = 1\\).  Isothermal flow chokes at "
      + "\\(\\mathrm{Ma}_T = 1\\), that is at \\(\\mathrm{Ma} = 1/\\sqrt{k}\\) (0.845 for "
      + "\\(k = 1.4\\)): holding the temperature near the limit takes a heat flux that grows without "
      + "bound, which is why the isothermal limit is reached first and is rarely attained in "
      + "practice.  For an ideal gas the heat the wall supplies in isothermal flow is the gain of "
      + "kinetic energy, \\(q = (u_2^2 - u_1^2)/2\\) per unit mass, because the enthalpy depends "
      + "on temperature only.  At low Mach number that heat is small, the adiabatic temperature "
      + "drop is small, and the two models give nearly the same pressure: a long line at low Mach "
      + "number is computed as isothermal with little error whatever the wall does, and the two "
      + "separate only as the outlet approaches choking.  The engine evaluates the isothermal line "
      + "only; the adiabatic numbers of this chapter are the page's arithmetic with \\(k = 1.4\\) "
      + "(a diatomic gas near ambient temperature) and the inlet friction factor.",
    formula: String.raw`\frac{f\,L^*}{D} = \frac{1 - \mathrm{Ma}^2}{k\,\mathrm{Ma}^2} + \frac{k+1}{2k}\,\ln\frac{(k+1)\,\mathrm{Ma}^2}{2 + (k-1)\,\mathrm{Ma}^2} \qquad \frac{T_2}{T_1} = \frac{2 + (k-1)\,\mathrm{Ma}_1^2}{2 + (k-1)\,\mathrm{Ma}_2^2} \qquad \frac{P_2}{P_1} = \frac{\mathrm{Ma}_1}{\mathrm{Ma}_2}\sqrt{\frac{T_2}{T_1}}`,
    where: [
      { sym: "k", means: "Ratio of the heat capacities at constant pressure and constant volume.",
        unit: "-" },
      { sym: "\\mathrm{Ma}", means: "Mach number on the adiabatic speed of sound, the square "
        + "root of k c at the local temperature.", unit: "-" },
      { sym: "L^*", means: "Length of adiabatic pipe that brings the flow from Ma to 1.", unit: "m" },
      { sym: "\\mathrm{Ma}_1", means: "Mach number at the inlet.", unit: "-" },
      { sym: "\\mathrm{Ma}_2", means: "Mach number at the outlet.", unit: "-" },
      { sym: "T_1", means: "Temperature at the inlet.", unit: "K" },
      { sym: "T_2", means: "Temperature at the outlet of the adiabatic line.", unit: "K" },
      { sym: "q", means: "Heat supplied by the wall per unit mass in isothermal flow.",
        unit: "J/kg" },
      { sym: "u_1", means: "Velocity at the inlet.", unit: "m/s" },
      { sym: "u_2", means: "Velocity at the outlet.", unit: "m/s" },
    ],
    derivation: [
      { step: "Energy balance of adiabatic flow of a perfect gas, in the Mach number.",
        eq: String.raw`T\left[1 + \frac{k-1}{2}\,\mathrm{Ma}^2\right] = \text{constant}` },
      { step: "Momentum balance with Darcy friction, continuity and the energy balance, combined into one equation for the square of the Mach number.",
        eq: String.raw`\frac{\mathrm{d}\,\mathrm{Ma}^2}{\mathrm{d}x} = \frac{f}{D}\;\frac{k\,\mathrm{Ma}^4\left[1 + \frac{k-1}{2}\,\mathrm{Ma}^2\right]}{1 - \mathrm{Ma}^2}` },
      { step: "Integrate from Ma to 1; the same integration at constant temperature, written in the same Mach number, gives the isothermal bound of the previous section.",
        eq: String.raw`\left(\frac{f\,L}{D}\right)_\mathrm{max} = \frac{1 - k\,\mathrm{Ma}^2}{k\,\mathrm{Ma}^2} + \ln\left(k\,\mathrm{Ma}^2\right)` },
    ],
  },
  {
    n: 6,
    title: "Validity of the engine's gas line",
    body: "The pipe unit takes the isothermal gas line whenever its inlet is all vapour.  It checks "
      + "its own assumptions before and after the solution and reports each failure by name; the "
      + "table lists what the model leaves out and what the unit does about it, with the fragment "
      + "of the source that does it.",
  },
];

export const GAS_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "isothermal",
    title: "The engine's line is isothermal.",
    body: "The temperature is held at the inlet value along the whole line.  The engine's result "
      + "block says so in these words: \"" + GAS_CITES.isothermalOnly!.contains + "\".  A gas "
      + "that expands cools, and a wall supplies only part of the heat that would hold the "
      + "temperature; the faster the gas, the weaker the assumption.",
  },
  {
    id: "flag-level",
    title: "The 40 % advisory level is a convention of the engine.",
    body: "The advisory is issued when the pressure falls by more than 0.4 of the inlet "
      + "pressure.  The source comment calls it a flag level and not a derived bound.  The page "
      + "draws it where the engine prints it and claims nothing more for it.",
  },
  {
    id: "compressibility-held",
    title: "Z and the viscosity are held at their inlet values.",
    body: "c is the inlet ratio P/\\(\\rho\\) and is used all along the line.  For a gas near its "
      + "ideal-gas range that is a good model; at high pressure Z varies along the line and "
      + "neither the engine's unit nor the page follows it.  The page holds the gas viscosity at "
      + "the value of the recorded run, which the engine computed for this temperature.",
  },
  {
    id: "horizontal",
    title: "A horizontal line.",
    body: "The elevation head of a gas of varying density is outside the equation; the engine "
      + "stops a line whose two ends differ in height, by name.",
  },
  {
    id: "one-diameter-no-fittings",
    title: "One diameter, no fittings, one gas.",
    body: "The page fixes the case's nitrogen, pressure, temperature, diameter and roughness and "
      + "varies the flow and the length only.  The engine adds the loss coefficients of fittings "
      + "to f L/D; the page carries none.  A change of diameter, a branch or a compressor is "
      + "another unit.",
  },
  {
    id: "beyond-choking",
    title: "Lines longer than L_max.",
    body: "Where the engine stops the run, the chart stops.  A real line longer than L_max "
      + "chokes at its exit and its flow is set there: that is a different calculation from this "
      + "equation at a given flow.",
  },
  {
    id: "adiabatic-page-arithmetic",
    title: "The adiabatic numbers are the page's, for a perfect gas.",
    body: "The adiabatic line is evaluated by the page from the closed relations of a perfect gas "
      + "with k = 1.4 and the inlet friction factor held; it is checked against a numerical "
      + "integration of its own differential equation and against the mass and energy balances, "
      + "and against no engine run and no measurement.  The Joule-Thomson effect of a real gas is "
      + "outside both models.",
  },
];

export const GAS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "why-curve", steps: [1],
    q: "A gas flows through a long pipe at a steady mass flow. Why does the pressure fall more steeply near the outlet than near the inlet?",
    options: [
      "The gas expands as the pressure falls, so its velocity rises, and friction grows with the square of the velocity",
      "The pipe is rougher near the outlet",
      "The friction factor grows along the line",
      "The mass flux grows along the line",
    ],
    correct: 0,
    feedback: "The mass flux is the same at every section of a pipe of constant area, and the "
      + "friction factor too, because Re = G D / mu is constant; the density falls with the "
      + "pressure, so the velocity u = G / rho rises and the friction per metre with it.",
  },
  {
    id: "what-the-log-is", steps: [1, 3],
    q: "What does the logarithmic term of the isothermal equation represent, and what does the mean-density formula do with it?",
    options: [
      "The acceleration of the gas; the formula omits it",
      "The friction; the formula keeps it and omits the pressure",
      "The elevation head; the formula keeps it",
      "The heat supplied by the wall; the formula doubles it",
    ],
    correct: 0,
    feedback: "The term comes from the u du part of the balance, the kinetic energy gained as the "
      + "gas accelerates.  The mean-density formula is the isothermal equation without it.",
  },
  {
    id: "shortcut-fails-when", steps: [3],
    q: "When is the mean-density formula accurate for the outlet pressure?",
    options: [
      "When the relative pressure drop is small",
      "When the outlet is near the choking pressure",
      "When the gas is heavier than air",
      "Always, because the density is the mean of the two ends",
    ],
    correct: 0,
    feedback: "The neglected logarithm is small while P_1/P_2 is near 1.  The error grows "
      + "without bound as the outlet approaches the choking pressure.",
  },
  {
    id: "flag-meaning", steps: [3],
    q: "The engine issues an advisory when the pressure falls by more than 40 % of the inlet pressure. What is that level?",
    options: [
      "A convention of the engine, not a bound derived from the equations",
      "The pressure at which the gas chokes",
      "The pressure at which the mean-density formula becomes exact",
      "The limit of the friction-factor correlation",
    ],
    correct: 0,
    feedback: "The source calls it a flag level, not a derived bound: the isothermal assumption "
      + "weakens as the velocities rise, and 40 % is where the engine says so.",
  },
  {
    id: "choking", steps: [4],
    q: "A line of the engine's pipe is lengthened until its outlet pressure reaches G sqrt(c). What happens to the pressure gradient there, and what does the engine do with a longer line?",
    options: [
      "It grows without bound; the engine stops the run and names the longest line",
      "It falls to zero; the engine continues with a lower flow",
      "It stays finite; the engine switches to the mean-density formula",
      "It reverses sign; the engine prints a negative drop",
    ],
    correct: 0,
    feedback: "The denominator P/c - G^2/P of the gradient vanishes at P = G sqrt(c), where the "
      + "isothermal Mach number is 1.  The steady equation cannot be satisfied by a longer line at "
      + "that flow, and the engine says so by name with L_max.",
  },
  {
    id: "mach-adiabatic", steps: [4, 5],
    q: "At the isothermal choking pressure the isothermal Mach number is 1. What is the Mach number on the adiabatic speed of sound there, for a gas of heat-capacity ratio k?",
    options: [
      "1 divided by the square root of k",
      "The square root of k",
      "Exactly 1 as well",
      "k",
    ],
    correct: 0,
    feedback: "The adiabatic speed of sound is sqrt(k c), larger than sqrt(c) by sqrt(k), so "
      + "u / sqrt(k c) = 1 / sqrt(k) when u = sqrt(c): 0.845 for k = 1.4.",
  },
];
