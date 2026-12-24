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

/*---------------------------------------------------------------------------*\
  Temperature, the chapter, as DATA (C535, docs/design/c535-handbook-chapter.md).

  THE FORM IS A HANDBOOK CHAPTER of the subject: the definition, the relation
  with its units and validity, the physics as each quantity appears, a worked
  example where the quantity is defined, the problems last.  The page
  (WhatIsTemperatureTool.tsx) draws the thermal-contact figure first, then the
  sections in this order.

  THE ENGINE IS NOT A THERMOMETER.  No unit operation or property operation
  evaluates a temperature measurement, a Pt100 or a radiation thermometer, so
  every worked example here is the chapter's own closed-form arithmetic, drawn
  with its constants and marked as the page's.  What the engine does with a
  temperature is stated in the section "Temperature in the engine", read in
  src/core/Units.H and src/unitOperations/flash/StreamEquilibrium.H, and
  TEMPERATURE_CITES holds the fragments (tests/whatIsTemperatureTool.test.ts
  resolves every one).  Where the engine's treatment is not the textbook's the
  section says which is which:
    * the engine holds ONE temperature, thermodynamic, in kelvin, and applies
      no correction between T and the practical scale T90;
    * a pure stream declared wet at 373.15 K and 101 325 Pa is refused
      against the package's own saturation curve, whose message states that
      100 C is not the boiling point of water at 1 atm on ITS-90 (99.97 C).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** One citation of the engine: the file must hold the fragment. */
export interface TemperatureCite { readonly file: string; readonly contains: string }

/** The engine statements the section "Temperature in the engine" relies on. */
export const TEMPERATURE_CITES: Readonly<Record<string, TemperatureCite>> = {
  celsiusToK: { file: "src/core/Units.H", contains: "inline scalar celsius_to_K(scalar t_C)    { return t_C + 273.15; }" },
  kToCelsius: { file: "src/core/Units.H", contains: "inline scalar K_to_celsius(scalar T_K)    { return T_K - 273.15; }" },
  fahrenheitToK: { file: "src/core/Units.H", contains: "return (t_F - 32.0) * 5.0 / 9.0 + 273.15; }" },
  its90Message: { file: "src/unitOperations/flash/StreamEquilibrium.H", contains: "1 atm on ITS-90: it is 99.97 C." },
  saturationBand: { file: "src/unitOperations/flash/StreamEquilibrium.H", contains: "if (!sp || std::fabs(sp->lnK) <= sp->band) return vf;" },
};

/** The chapter's first paragraph: its summary. */
export const TEMPERATURE_OPENING = "Temperature is the property of a system that fixes the direction of heat "
  + "exchange with another system and that is equal in two systems in thermal equilibrium.  It is "
  + "intensive.  It is defined thermodynamically by the dependence of entropy \\(S\\) on internal "
  + "energy \\(U\\), \\(1/T = (\\partial S/\\partial U)_{V,N}\\), expressed in kelvin, and realized in "
  + "practice on the International Temperature Scale of 1990, ITS-90.  A thermometer does not "
  + "observe \\(T\\): it observes a signal, a resistance, a voltage or a radiance, and a calibration "
  + "with its assumptions converts the signal into a number, so a reported temperature is a result "
  + "only with its scale and its uncertainty.  The figure below follows two bodies of water brought "
  + "into thermal contact; its default is a small cup and a large tank.";

/** The chapter's sections, one step each, in the order the page draws them. */
export const WHAT_IS_TEMPERATURE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Thermal contact and equilibrium",
    body: "Two bodies separated by a wall that passes heat exchange energy as heat until the exchange "
      + "stops.  The direction of the exchange is fixed by temperature: heat passes from the body of "
      + "higher temperature to the body of lower temperature, whatever the amounts of internal energy "
      + "the two hold.  Temperature is therefore not an amount of energy.  When heat no longer passes "
      + "the bodies are in thermal equilibrium, and their temperatures are equal; equality of "
      + "temperature is what thermal equilibrium means, and it is transitive (the zeroth law of "
      + "thermodynamics), which allows a third body, a thermometer, to compare two others.  "
      + "Temperature is intensive, a property of the state independent of the amount of substance, "
      + "while the internal energy is extensive: a second kilogram of water in the same state has the "
      + "same temperature and twice the internal energy.  The conclusion requires a wall that passes "
      + "heat.  Across an adiabatic wall no heat flows at any pair of temperatures, so the absence of "
      + "heat flow alone does not establish equal temperatures.  For two bodies isolated from "
      + "everything else the energy given up by one is the energy gained by the other.  With constant "
      + "heat capacities that balance fixes the common final temperature, and a heat flow "
      + "proportional to the temperature difference gives the approach to it, both in the formula "
      + "below.  Validity: each body uniform in temperature, constant heat capacities, constant "
      + "conductance of the contact.",
    formula: String.raw`\begin{aligned}
T_\mathrm{f} &= \frac{C_1 T_{1,0} + C_2 T_{2,0}}{C_1 + C_2}\\[4pt]
\dot Q &= G\,(T_1 - T_2), \qquad \tau = \frac{C_1 C_2}{(C_1 + C_2)\,G}, \qquad \theta = \frac{t}{\tau}\\[4pt]
T_1(\theta) &= T_\mathrm{f} + \frac{C_2}{C_1 + C_2}\,(T_{1,0} - T_{2,0})\,\mathrm{e}^{-\theta}, \qquad
T_2(\theta) = T_\mathrm{f} - \frac{C_1}{C_1 + C_2}\,(T_{1,0} - T_{2,0})\,\mathrm{e}^{-\theta}
\end{aligned}`,
    where: [
      { sym: "T_\\mathrm{f}", means: "Common final temperature of the two bodies in thermal equilibrium.", unit: "°C or K" },
      { sym: "C_1", means: "Heat capacity of body 1: its mass times its specific heat capacity.", unit: "J/K" },
      { sym: "C_2", means: "Heat capacity of body 2.", unit: "J/K" },
      { sym: "T_{1,0}", means: "Initial temperature of body 1.", unit: "°C or K" },
      { sym: "T_{2,0}", means: "Initial temperature of body 2.", unit: "°C or K" },
      { sym: "\\dot Q", means: "Heat flow from body 1 to body 2.", unit: "W" },
      { sym: "G", means: "Conductance of the thermal contact, the product of the {@overall-heat-transfer-coefficient|overall heat-transfer "
        + "coefficient} and the contact area.", unit: "W/K" },
      { sym: "T_1", means: "Temperature of body 1 at the time considered.", unit: "°C or K" },
      { sym: "T_2", means: "Temperature of body 2 at the time considered.", unit: "°C or K" },
      { sym: "\\tau", means: "{@time-constant|Time constant} of the approach to equilibrium.", unit: "s" },
      { sym: "\\theta", means: "Time in units of the time constant.", unit: "-" },
      { sym: "t", means: "Time since the contact was made.", unit: "s" },
      { sym: "\\mathrm{e}", means: "Base of the natural logarithm.", unit: "-" },
    ],
    note: "The temperature difference decays as e^(−θ) whatever the capacities; when one heat capacity "
      + "is much larger than the other, only the temperature of the smaller body moves appreciably: each body moves "
      + "by its share \\(C_\\mathrm{other}/(C_1+C_2)\\) of the initial difference.",
  },
  {
    n: 2,
    title: "Thermodynamic definition",
    body: "For a simple system in equilibrium, one substance at fixed volume \\(V\\) and amount "
      + "\\(N\\) with no other way of doing work, the temperature \\(T\\) is defined by the rate at "
      + "which the {@entropy|entropy} \\(S\\) rises with the internal energy \\(U\\), as in the first relation below.  "
      + "Two such systems in contact, isolated from everything else, share a fixed total energy.  The "
      + "entropy of the pair is the sum of the two, and a small transfer of energy \\(\\mathrm{d}U_1\\) "
      + "into system 1 changes it as in the second relation.  The second law requires the entropy of "
      + "an isolated pair not to fall, so energy enters system 1 only while \\(1/T_1 > 1/T_2\\), that is "
      + "while \\(T_1 < T_2\\): heat passes from the higher temperature to the lower, and the exchange "
      + "stops when \\(T_1 = T_2\\), the maximum of the entropy.  The definition requires neither a "
      + "substance nor an instrument.  At a high temperature the same added energy produces a "
      + "smaller entropy increase.",
    formula: String.raw`\frac{1}{T} = \left(\frac{\partial S}{\partial U}\right)_{V,N}, \qquad
\mathrm{d}S = \left(\frac{1}{T_1} - \frac{1}{T_2}\right)\mathrm{d}U_1 \ge 0`,
    where: [
      { sym: "T", means: "Thermodynamic temperature of the system.", unit: "K" },
      { sym: "S", means: "Entropy of the system.", unit: "J/K" },
      { sym: "U", means: "Internal energy of the system.", unit: "J" },
      { sym: "V", means: "Volume, held fixed.", unit: "m3" },
      { sym: "N", means: "Amount of substance, held fixed.", unit: "mol" },
      { sym: "U_1", means: "Internal energy of system 1; the energy of system 2 changes by the opposite amount.", unit: "J" },
      { sym: "T_1", means: "Temperature of system 1 (of body 1 in the previous section).", unit: "K" },
      { sym: "T_2", means: "Temperature of system 2.", unit: "K" },
    ],
    derivation: [
      { step: "Entropy is additive and the total energy is fixed, so the energy gained by system 1 is lost by system 2.",
        eq: String.raw`S = S_1(U_1) + S_2(U_2), \qquad \mathrm{d}U_2 = -\mathrm{d}U_1` },
      { step: "Applying the definition to each system gives the entropy change of the pair for a transfer.",
        eq: String.raw`\mathrm{d}S = \frac{\mathrm{d}U_1}{T_1} + \frac{\mathrm{d}U_2}{T_2} = \left(\frac{1}{T_1} - \frac{1}{T_2}\right)\mathrm{d}U_1` },
    ],
    note: "The definition holds for systems in equilibrium.  The temperature of a system far from "
      + "equilibrium needs a further statement of which property is meant.",
  },
  {
    n: 3,
    title: "Units and scales",
    body: "Three things share the word temperature: the quantity \\(T\\), its unit, and a practical "
      + "scale on which it is realized.  Since 2019 the kelvin is defined by fixing the Boltzmann "
      + "constant at exactly \\(k_\\mathrm{B} = 1.380649\\times10^{-23}\\ \\mathrm{J/K}\\).  What is "
      + "defined is the unit, not the quantity, and the definition of a unit is not by itself a "
      + "measurement procedure.  Measurement is disseminated through the practical scale ITS-90: "
      + "a set of reproducible fixed points, with declared instruments interpolating between them "
      + "and a standard platinum resistance thermometer as the defining instrument up to the "
      + "freezing point of silver, 1234.93 K.  The value \\(T_{90}\\) of the practical scale and the "
      + "thermodynamic \\(T\\) are different numbers: near 500 K they differ by an amount of the order "
      + "of ten millikelvin, a magnitude stated here without a value read from the scale's own "
      + "tables.  The Celsius scale is an offset of the kelvin scale, and the Fahrenheit scale has another "
      + "offset and degrees of 5/9 K; a temperature difference of 1 K equals 1 °C and 9/5 °F.",
    formula: String.raw`t = T - T_0, \qquad t_\mathrm{F} = \tfrac{9}{5}\,t + 32, \qquad T_0 = 273.15\ \text{K}`,
    where: [
      { sym: "t", means: "Celsius temperature.", unit: "°C" },
      { sym: "T", means: "Thermodynamic temperature in kelvin.", unit: "K" },
      { sym: "T_0", means: "Offset of the Celsius scale, exact.", unit: "K" },
      { sym: "t_\\mathrm{F}", means: "Fahrenheit temperature.", unit: "°F" },
    ],
  },
  {
    n: 4,
    title: "Temperature in the engine",
    body: "Every temperature held by the engine, in a stream, in a unit operation and in a property "
      + "operation, is a thermodynamic temperature in kelvin.  A dictionary scalar written in °C or "
      + "°F is converted on reading with the relations of the previous section, the conversions of "
      + "src/core/Units.H; the graphical interface converts for display alone.  The engine carries "
      + "one temperature: it applies no correction between \\(T\\) and \\(T_{90}\\).  The one place the engine names "
      + "ITS-90 is the diagnostic of an over-specified stream.  A pure stream declared wet, with a "
      + "vapor fraction between zero and one, is checked against the {@saturation|saturation curve} of the "
      + "package in use, and the engine stops on a temperature outside the {@convergence-criterion|tolerance} of that curve and "
      + "states both temperatures.  For water at 101 325 Pa the message adds that 100 °C, 373.15 K, is "
      + "not the boiling point of water at 1 atm on ITS-90, which is 99.97 °C.  The value "
      + "100 °C is the round number of the former definition of the Celsius scale; the engine's "
      + "boiling point is the one the package's saturation-pressure model gives, and a wet pure "
      + "stream is fixed by two variables, so a stream that declares a temperature, a pressure "
      + "and a vapor fraction is an error where the temperature departs from that curve.",
  },
  {
    n: 5,
    title: "Measurand and signal",
    body: "A thermometer does measure temperature, but not directly.  The measurand is the quantity "
      + "to be determined, here the temperature; the signal is what the instrument observes: a "
      + "resistance, a voltage, a radiance.  A bridge of physics, calibration and assumptions turns "
      + "the signal into a temperature, and the assumptions are not visible in the signal.  The "
      + "table lists the three instruments of a plant.  For a platinum resistance thermometer the "
      + "bridge is the Callendar-Van Dusen relation of IEC 60751, in its form for 0 °C to 850 °C, "
      + "with its inverse below; a further term is added below 0 °C.  The temperature obtained is the "
      + "temperature of the sensing element, equal to that of the fluid only if the sensor follows "
      + "the standard curve, has not drifted, is immersed deeply enough, loses no heat along the "
      + "thermowell stem and has had time to reach the fluid.  A sensor lagging behind a fluid "
      + "whose temperature is changing reports its own state.",
    formula: String.raw`R(t) = R_0\,(1 + A t + B t^2), \qquad
t = \frac{-A + \sqrt{A^2 - 4B\,(1 - R/R_0)}}{2B}`,
    where: [
      { sym: "R", means: "Electrical resistance of the sensing element.", unit: "Ω" },
      { sym: "R_0", means: "Resistance at 0 °C; 100 Ω for a Pt100.", unit: "Ω" },
      { sym: "A", means: "Linear coefficient of IEC 60751, 3.9083e−3.", unit: "1/°C" },
      { sym: "B", means: "Quadratic coefficient of IEC 60751, −5.775e−7.", unit: "1/°C2" },
      { sym: "t", means: "Celsius temperature of the sensing element.", unit: "°C" },
    ],
  },
  {
    n: 6,
    title: "Reading and uncertainty",
    body: "The digits of a display state how finely the number was written; the uncertainty states "
      + "how well the temperature is known, and the two are different quantities.  A number such as "
      + "500.012 K, with three digits after the point, is not yet a measurement result: it names no "
      + "scale, no instrument and no traceability.  A result is stated as a value on a named scale "
      + "with an expanded uncertainty \\(U = k\\,u_\\mathrm{c}\\) and its coverage factor \\(k\\); "
      + "\\(k = 2\\) corresponds to about 95 % coverage for a distribution close to normal.  The form "
      + "is \\(T_{90} = 500.012\\ \\mathrm{K}\\), \\(U = 0.015\\ \\mathrm{K}\\) \\((k = 2)\\), in which the "
      + "value of \\(U\\) is assumed, for the shape of the statement only, because no budget for this "
      + "number has been read from any source.  The value and its uncertainty are rounded "
      + "consistently.  The contribution of one term of the bridge follows from the slope of the "
      + "calibration: a standard uncertainty \\(u_R\\) of the resistance measurement gives the "
      + "temperature uncertainty \\(u_T\\) below.  The contributions of self-heating, immersion and "
      + "calibration are further terms of the budget, combined in quadrature when independent.",
    formula: String.raw`u_T = \frac{u_R}{\mathrm{d}R/\mathrm{d}t}, \qquad \frac{\mathrm{d}R}{\mathrm{d}t} = R_0\,(A + 2B\,t)`,
    where: [
      { sym: "u_T", means: "Standard uncertainty of the temperature from the resistance term.", unit: "K" },
      { sym: "u_R", means: "Standard uncertainty of the resistance measurement.", unit: "Ω" },
      { sym: "\\mathrm{d}R/\\mathrm{d}t", means: "Sensitivity of the sensor: the slope of the calibration curve.", unit: "Ω/K" },
    ],
  },
  {
    n: 7,
    title: "The measurement chain",
    body: "A reported temperature is the end of a chain that starts at the physical state: the "
      + "thermodynamic temperature, the practical scale and calibration, the sensor, the observed "
      + "quantity, the model or correlation that converts it, the displayed number, and the reported "
      + "value with its uncertainty.  The model and the calibration stand immediately behind the "
      + "displayed number, and everything between the temperature and the number is machinery with "
      + "its own assumptions.  A reported temperature is complete when it states the seven items "
      + "listed below the figure: what was measured, the instrument, the scale, the calibration, the "
      + "model, the uncertainty, and the assumption of largest influence on the result.",
  },
  {
    n: 8,
    title: "Radiation thermometry",
    body: "A radiation thermometer observes the radiance of a surface, which depends on the "
      + "temperature and on the {@emissivity|emissivity} \\(\\varepsilon\\) of the surface, and the instrument "
      + "must assume an emissivity to convert the radiance into a temperature.  In Wien's "
      + "approximation to Planck's law, valid where \\(c_2/(\\lambda T) \\gg 1\\), the radiance at "
      + "wavelength \\(\\lambda\\) varies as \\(\\varepsilon\\,\\exp(-c_2/(\\lambda T))\\).  At a fixed "
      + "observed radiance a relative error in the assumed emissivity then produces the relative "
      + "temperature error of the relation below, whose sign is that a larger assumed emissivity "
      + "yields a lower inferred temperature.  The relation gives the magnitude.  The sensitivity "
      + "\\(\\lambda T/c_2\\) grows with wavelength and with temperature.  In a laboratory the "
      + "assumption can be made very good, with a blackbody cavity or a characterized surface; "
      + "pointed at an oxidized furnace tube the assumed emissivity usually dominates the "
      + "uncertainty.  Above the silver point, 1234.93 K, ITS-90 itself is defined by Planck's law "
      + "referred to a fixed point, so the radiation bridge is there the way the scale is carried.",
    formula: String.raw`\frac{|\Delta T|}{T} \approx \frac{\lambda T}{c_2}\,\frac{|\Delta\varepsilon|}{\varepsilon}`,
    where: [
      { sym: "\\Delta T", means: "Error of the inferred temperature.", unit: "K" },
      { sym: "T", means: "Temperature of the surface.", unit: "K" },
      { sym: "\\lambda", means: "Effective wavelength of the narrow-band thermometer.", unit: "µm" },
      { sym: "c_2", means: "Second radiation constant, taken as 14388 µm·K.", unit: "µm K" },
      { sym: "\\Delta\\varepsilon", means: "Error of the assumed emissivity.", unit: "-" },
      { sym: "L", means: "Spectral radiance observed by the thermometer at wavelength λ.", unit: "W/(m2 sr µm)" },
      { sym: "\\varepsilon", means: "Assumed emissivity of the surface.", unit: "-" },
    ],
    derivation: [
      { step: "In Wien's approximation the observed radiance, at fixed wavelength, varies as follows.",
        eq: String.raw`L \propto \varepsilon\,\exp\!\left(-\frac{c_2}{\lambda T}\right)` },
      { step: "At fixed radiance the logarithmic differential vanishes, which relates the two errors.",
        eq: String.raw`\frac{\mathrm{d}\varepsilon}{\varepsilon} + \frac{c_2}{\lambda T^2}\,\mathrm{d}T = 0 \quad\Rightarrow\quad \frac{\mathrm{d}T}{T} = -\frac{\lambda T}{c_2}\,\frac{\mathrm{d}\varepsilon}{\varepsilon}` },
    ],
  },
  {
    n: 9,
    title: "Traceability",
    body: "The calibration of the bridge has a pedigree, drawn below: the national standard, a "
      + "reference standard, a calibration laboratory, the plant instrument, its thermowell and "
      + "installation, the transmitter, and the displayed value.  Uncertainty accumulates along "
      + "the chain.  Its amount is a matter for each installation and not a universal constant: "
      + "sensor type, calibration, immersion depth, the thermowell, gradients along it, drift and "
      + "the transmitter all contribute.  A well-installed loop can be very good; a badly installed "
      + "one can be tens of kelvin from the true value and agree with its neighbors on the "
      + "control-room display.",
  },
];

export const TEMPERATURE_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "lumped-bodies",
    title: "Lumped bodies",
    body: "The thermal-contact figure treats each body as uniform in temperature, with constant "
      + "heat capacity and a constant conductance of the contact, and takes the specific heat "
      + "capacity of liquid water as the constant 4.18 kJ/(kg·K), an approximation declared by the page: the "
      + "true value varies by less than one percent between 10 and 90 °C.  A body with internal gradients approaches "
      + "equilibrium more slowly than the exponential.",
  },
  {
    id: "simple-system",
    title: "Simple system in equilibrium",
    body: "The entropy definition applies to a simple system in equilibrium.  Systems with further "
      + "work modes or far from equilibrium need a statement of which property is called temperature.",
  },
  {
    id: "platinum-relation",
    title: "Callendar-Van Dusen relation",
    body: "The inverse relation used in the examples applies from 0 °C to 850 °C and to a "
      + "sensor at its calibration.  The values A and B are those of IEC 60751, stated in the "
      + "chapter and not checked against the text of the standard.",
  },
  {
    id: "wien-approximation",
    title: "Wien's approximation",
    body: "The emissivity relation applies to a narrow band where the exponential of Planck's law "
      + "is large, and to an emissivity assumed constant over the band.  The chapter evaluates it "
      + "from closed-form arithmetic; the engine offers no radiation-thermometry operation.",
  },
  {
    id: "uncertainty-budget",
    title: "Uncertainty budget",
    body: "Example 3 propagates one term, the resistance measurement.  A complete budget adds "
      + "calibration, self-heating, immersion and drift, and the value of U in the stated form of a "
      + "result is assumed.",
  },
  {
    id: "scale-difference",
    title: "Difference between T and T90",
    body: "The difference between the thermodynamic temperature and ITS-90 near 500 K is given as "
      + "an {@order-of-magnitude|order of magnitude}; the tabulated value is a published number that has not been read "
      + "back against its source here.",
  },
  {
    id: "engine-scope",
    title: "Engine scope",
    body: "The worked examples are the chapter's arithmetic over printed closed forms.  The engine "
      + "evaluates no sensor model; its temperatures are the case's inputs and the solver's results, "
      + "each a thermodynamic temperature.  Two chapters take the subject further: one on the "
      + "foundation of the thermometer, with the gas thermometer solved by the engine, and "
      + "Consistency of property data, on testing a property record before use.",
  },
];

export const WHAT_IS_TEMPERATURE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "heat-direction", steps: [1],
    q: "A small cup of water at 80 °C is placed in thermal contact with a large tank at 30 °C "
      + "that holds far more internal energy.  In which direction does heat flow?",
    options: [
      "From the tank to the cup, because the tank holds more energy",
      "In neither direction, because the energies are unequal",
      "From the cup to the tank, because temperature, not the amount of energy, decides the direction",
      "The direction depends on the masses of water",
    ],
    correct: 2,
    feedback: "Temperature is not an amount of energy; it is the property that decides the direction "
      + "of heat.  The tank receives heat from the cup although it can hold far more energy.",
  },
  {
    id: "bridge", steps: [5],
    q: "A Pt100 reads 119.4 Ω and the calibration gives 50.01 °C.  What does that number describe, "
      + "strictly?",
    options: [
      "The temperature of the fluid, whatever the installation",
      "The temperature of the sensing element, if the sensor follows the standard curve, has not "
        + "drifted, is immersed deeply enough and has had time to reach the fluid",
      "The average temperature of the whole thermowell",
      "The thermodynamic temperature, exactly",
    ],
    correct: 1,
    feedback: "The thermometer observes a signal and a bridge of physics, calibration and "
      + "assumptions turns it into a number.  Each assumption inside the bridge is invisible in the "
      + "signal itself.",
  },
  {
    id: "digits", steps: [6, 7],
    q: "A display shows 50.012 °C.  What does the display state about how well the temperature "
      + "is known?",
    options: [
      "That it is known to a thousandth of a degree",
      "That it is known to a hundredth of a degree",
      "That the sensor is a calibrated reference",
      "Only how finely the number was written; how well it is known is the uncertainty, which "
        + "needs the chain behind it",
    ],
    correct: 3,
    feedback: "Display resolution and measurement uncertainty are different quantities.  A reading "
      + "is the end of a measurement chain, and the number is defended by the chain behind it.",
  },
  {
    id: "emissivity", steps: [8],
    q: "A pyrometer is pointed at an oxidized furnace tube with an emissivity that was only "
      + "assumed.  Which statement is right?",
    options: [
      "The assumed emissivity usually dominates the uncertainty: an error of 10 % in it can move "
        + "the reading by more than ten kelvin",
      "Emissivity does not matter because the instrument measures temperature",
      "A larger assumed emissivity gives a higher inferred temperature",
      "The error is negligible at short wavelengths in every case",
    ],
    correct: 0,
    feedback: "The pyrometer observes radiance and must assume an emissivity.  At a fixed radiance a "
      + "larger assumed emissivity gives a lower inferred temperature, and the error can be far "
      + "larger than the resolution of the display.",
  },
];
