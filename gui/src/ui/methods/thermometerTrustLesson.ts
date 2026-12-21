/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  The text of the chapter "Thermometer validation and the temperature scale"
  (tool `thermometer-trust`), as handbook sections of one subject: the
  constant-volume gas thermometer and its departure from the ideal gas, the
  extrapolation to zero pressure, the realisation of ITS-90, the range of the
  platinum resistance thermometer, quantities above the highest fixed point,
  comparability, and the circularity of validating a measurement (Chang).

  Where the engine's treatment is not the textbook's, the section says which
  is which:
    * the engine's Z is the vapour root of the Soave-Redlich-Kwong cubic for
      pure nitrogen (src/thermo/equationOfState/SRK.cpp, SRK.H), whose slope
      at zero pressure is the model's second virial coefficient b - a/(RT);
      a real gas thermometer works from measured pressures and a measured
      virial coefficient, and the engine evaluates no thermometer;
    * the fixed points of ITS-90 are declared in the chapter and are not read
      by the engine, which holds one temperature, thermodynamic, in kelvin
      (src/core/Units.H).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The chapter's first paragraph: its summary. */
export const THERMOMETER_OPENING = "A thermometer is validated against a temperature that is itself known only "
  + "through thermometers.  Thermodynamic temperature \\(T\\) is defined without an instrument, by the "
  + "dependence of entropy on internal energy, and is realised on the International Temperature Scale "
  + "of 1990 (ITS-90) by fixed points and by defining instruments whose ranges overlap.  The "
  + "constant-volume gas thermometer reads \\(P v/R\\), which equals \\(T\\) only in the limit of zero "
  + "pressure, so a reading at finite pressure carries the factor \\(Z\\), and the reading is "
  + "extrapolated to zero pressure.  What validates an instrument is agreement: comparability, in "
  + "which instruments of one kind agree with one another; convergence, in which independent methods "
  + "agree in a new domain; and iteration on an admitted starting assumption.  Agreement establishes "
  + "consistency, and an error that every compared instrument shares remains.  The figure below is the "
  + "compressibility factor of nitrogen at 500.012 K, solved by the engine for the pressure range set "
  + "by the control.";

/** The sections, one step each, in the order the chapter draws them. */
export const THERMOMETER_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Gas thermometer and compressibility factor",
    defines: [
      { id: "compressibility-factor", name: "Compressibility factor",
        terms: ["compressibility factor", "compressibility factors"] },
    ],
    body: "A constant-volume gas thermometer determines temperature from the pressure of a fixed "
      + "amount of gas.  Its simplest, idealised form reads the temperature from the gas law, "
      + "\\(T = P v/R\\), which is exact only in the limit \\(P \\to 0\\).  At a finite pressure "
      + "\\(P v = Z R T\\), with \\(Z\\) the compressibility factor, so an idealised thermometer that evaluated \\(P v/R\\) directly would read "
      + "\\(Z T\\) and err by \\((Z - 1)\\,T\\).  The error is signed: it is positive where \\(Z > 1\\) and "
      + "negative where \\(Z < 1\\).  A real gas thermometer is not this idealised one; it works from "
      + "pressure ratios against a reference state, with corrections for the dead volume, the thermal "
      + "expansion of the bulb and the pressure head in the connecting tube, and it extrapolates to "
      + "zero pressure.  The ideal gas is a limit and not a substance.  A real gas can show "
      + "\\(Z = 1\\) at one finite pressure where its deviations compensate, which does not make it "
      + "ideal at that state.  In the engine \\(Z\\) is the vapour root of the Soave-Redlich-Kwong "
      + "cubic for pure nitrogen at the case's temperature, with the slope parameter of Graboski and "
      + "Daubert (src/thermo/equationOfState/SRK.cpp).  Expanding that cubic to first order in "
      + "pressure gives the last relation of the formula: the slope of \\(Z\\) at zero pressure is "
      + "the model's second virial coefficient divided by \\(R T\\).  A measured second virial "
      + "coefficient belongs to the real gas thermometer; the engine's is a model value, not a "
      + "measurement, and fixes the size of the departure rather than its third decimal.  Validity: "
      + "a single gas phase of nitrogen, the vapour root of a cubic {@equation-of-state|equation of state}.",
    formula: String.raw`\begin{aligned}
T &= \frac{P\,v}{R} \quad (P \to 0), \qquad P\,v = Z\,R\,T\\[4pt]
T_{\mathrm{reading}} &= \frac{P\,v}{R} = Z\,T, \qquad \Delta T = T_{\mathrm{reading}} - T = (Z - 1)\,T\\[4pt]
Z - 1 &= \left(b - \frac{a}{R\,T}\right)\frac{P}{R\,T} \quad (P \to 0)
\end{aligned}`,
    where: [
      { sym: "T", means: "Thermodynamic temperature of the gas.", unit: "K" },
      { sym: "P", means: "Pressure of the gas at which the reading is taken.", unit: "Pa" },
      { sym: "v", means: "Molar volume of the gas.", unit: "m3/mol" },
      { sym: "R", means: "Universal gas constant, 8.314462618 J/(mol·K) in src/core/Constants.H.", unit: "J/(mol K)" },
      { sym: "Z", means: "Compressibility factor, \\(P v/(R T)\\); equal to 1 for the ideal gas.", unit: "-" },
      { sym: "T_{\\mathrm{reading}}", means: "Temperature read by the idealised gas thermometer from \\(P v/R\\).", unit: "K" },
      { sym: "\\Delta T", means: "Error of the idealised reading.", unit: "K" },
      { sym: "a", means: "Attraction parameter of the Soave-Redlich-Kwong equation at the temperature \\(T\\).", unit: "Pa m6/mol2" },
      { sym: "b", means: "Covolume of the Soave-Redlich-Kwong equation.", unit: "m3/mol" },
      { sym: "A", means: "Dimensionless attraction group of the cubic, \\(a P/(R T)^2\\).", unit: "-" },
      { sym: "B", means: "Dimensionless covolume group of the cubic, \\(b P/(R T)\\).", unit: "-" },
    ],
    derivation: [
      { step: "The Soave-Redlich-Kwong equation for a pure gas, written in \\(Z\\) with the engine's dimensionless groups.",
        eq: String.raw`Z^3 - Z^2 + (A - B - B^2)\,Z - A\,B = 0, \qquad A = \frac{a\,P}{(R\,T)^2}, \qquad B = \frac{b\,P}{R\,T}` },
      { step: "At low pressure \\(A\\) and \\(B\\) are of first order in \\(P\\); with \\(Z = 1 + \\delta\\) every other term is of second order, which leaves \\(\\delta + A - B = 0\\).",
        eq: String.raw`Z - 1 = B - A = \left(b - \frac{a}{R\,T}\right)\frac{P}{R\,T}` },
    ],
    note: "The sign of \\(Z - 1\\) at low pressure is the sign of \\(b - a/(R T)\\): repulsion "
      + "(covolume) dominates at high temperature and attraction at low temperature.",
  },
  {
    n: 2,
    title: "Extrapolation to zero pressure",
    body: "Since \\(Z\\) tends to 1 as \\(P \\to 0\\), the reading \\(T_\\mathrm{reading}\\) of the idealised "
      + "thermometer tends to \\(T\\), and the practical procedure is to take readings at several "
      + "pressures and extrapolate to \\(P = 0\\).  Near zero pressure the reading is a straight line "
      + "in \\(P\\), \\(T_\\mathrm{reading} \\approx T\\,(1 + \\beta P)\\), whose intercept is \\(T\\) and "
      + "whose slope is \\(T\\beta\\), with \\(\\beta\\) the slope of \\(Z\\) of the previous section.  "
      + "The chapter fits that line by least squares to the rows of the engine's scan, \\(y_i = Z_i T\\) "
      + "at the pressures \\(P_i\\), and reports the intercept \\(T_\\mathrm{fit}\\).  The scan spans "
      + "pressures at which \\(Z\\) is curved, so the intercept differs from \\(T\\) by an amount that "
      + "grows with the upper end of the pressure range.  Validity: a range over which \\(Z\\) is "
      + "close to linear in \\(P\\).",
    formula: String.raw`\begin{aligned}
y_i &= Z_i\,T, \qquad m = \frac{\sum_i (P_i - \bar P)(y_i - \bar y)}{\sum_i (P_i - \bar P)^2}\\[4pt]
T_{\mathrm{fit}} &= \bar y - m\,\bar P
\end{aligned}`,
    where: [
      { sym: "y_i", means: "Idealised reading at the pressure \\(P_i\\): the compressibility factor of the scan row times \\(T\\).", unit: "K" },
      { sym: "Z_i", means: "Compressibility factor of row \\(i\\) of the engine's scan.", unit: "-" },
      { sym: "P_i", means: "Pressure of row \\(i\\).", unit: "Pa" },
      { sym: "m", means: "Slope of the fitted line of the reading against pressure.", unit: "K/Pa" },
      { sym: "\\bar P", means: "Mean of the pressures of the scan.", unit: "Pa" },
      { sym: "\\bar y", means: "Mean of the readings of the scan.", unit: "K" },
      { sym: "T_{\\mathrm{fit}}", means: "Intercept of the fitted line at \\(P = 0\\): the extrapolated reading.", unit: "K" },
    ],
  },
  {
    n: 3,
    title: "Realisation of ITS-90",
    body: "The practical scale ITS-90 covers essentially all of practical thermometry from 0.65 K "
      + "upwards, and is not defined by one instrument.  Four instruments define it, each "
      + "interpolating between fixed points, and their ranges overlap: helium {@vapour-pressure|vapour pressure}, "
      + "0.65 K to 5 K; an interpolating constant-volume gas thermometer, 3 K to 24.5561 K, the "
      + "same physics as the previous sections used as a defining interpolating instrument over a "
      + "narrow cryogenic band; the platinum resistance thermometer, from 13.8033 K (the triple "
      + "point of equilibrium hydrogen) to 1234.93 K (the freezing point of silver); and Planck's "
      + "radiation law above the silver point.  These are the instruments that define the scale, "
      + "and other instruments measure on it: platinum-rhodium thermocouples, for one, are used "
      + "well above the silver point, calibrated on the radiation-defined scale.  The overlaps "
      + "allow two instruments to be compared where both apply, and a scale that handed over at "
      + "single points would offer no check at the joins.  Above the {@triple-point|triple point} of water the "
      + "defining fixed points are the melting and freezing points of metals, phase transitions of "
      + "pure substances that a laboratory in another country can realise.  The table lists them "
      + "and stops at copper, 1357.77 K: ITS-90 defines no fixed point above it.  The values are "
      + "declared in the chapter as they are universally quoted and have not been read back here "
      + "against the BIPM text.",
  },
  {
    n: 4,
    title: "Range of the platinum resistance thermometer",
    body: "The platinum resistance thermometer defines the scale from 13.8033 K to 1234.93 K, and "
      + "most chemical processing lies inside that interval.  The cold end essentially stays "
      + "inside it: liquid hydrogen at 20.39 K lies above 13.8033 K, so a hydrogen liquefier is "
      + "interpolated by the same instrument as a distillation column.  Helium refrigeration lies "
      + "below the interval, and little else in chemical processing does.  The hot end leaves it: "
      + "above 1234.93 K the platinum resistance thermometer no longer defines the scale, "
      + "radiation thermometry does, referred back to the silver, gold or copper point.  Sensors "
      + "exist above that point; what changes is what their calibrations are traced to.  A "
      + "temperature is complete when it states on which side of the silver point it was obtained "
      + "and by which calibration chain.",
  },
  {
    n: 5,
    title: "Quantities above the highest fixed point",
    body: "A quantity measured above the copper point, 1357.77 K, is realised by radiation "
      + "thermometry referred to the silver, gold or copper point.  The melting point of platinum, "
      + "quoted as 1768.3 °C, lies in that region.  It is not an ITS-90 fixed point: it is a "
      + "measurement made on the scale, in the extrapolated radiation region, and that status "
      + "states nothing, by itself, about how good the measurement is.  Its uncertainty is "
      + "what the measurement earned: the realisation of the scale at that temperature, the "
      + "assumed emissivity or the calibration of the sensor, and the sample, since a melting point "
      + "is sensitive to impurity and parts per million move it measurably.  A reading of radiance "
      + "carries Planck's law, an assumed emissivity, the transmission of any window and the "
      + "geometry of the sight path together, and a result in error does not show which of them "
      + "failed; only a comparison that does not share those assumptions separates them.  "
      + "(Duhem's thesis of 1906: a hypothesis is tested only as one of a group.)  No uncertainty "
      + "is quoted for platinum in this chapter, since none has been read from a primary source; "
      + "careful work at these temperatures exists, and its digits may be earned.  The quoted "
      + "figure alone does not show this, so the source and the uncertainty budget are the "
      + "quantities to ask for.",
  },
  {
    n: 6,
    title: "Comparability and a shared error",
    body: "Regnault's comparability rests on the principle of single value: a physical property "
      + "has one value in a given situation, so an instrument that disagrees with itself, or with "
      + "others of its own kind, is in error, and this is known without knowing which instrument "
      + "is right.  The test is the spread of the readings.  Instruments calibrated against the "
      + "same reference inherit its error \\(e\\) in common, and the model of the formula "
      + "describes them: each reads the temperature plus the common error plus an error of its "
      + "own.  The spread of the readings measures only the own errors; the common error moves "
      + "every reading equally and does not appear in it.  Agreement is therefore evidence of "
      + "consistency, and the shared error remains.  A comparison that does not share the "
      + "history, such as a fixed point or a reference calibrated along a different chain, "
      + "exposes it.  Validity: errors independent between instruments and an error of the "
      + "reference common to all.",
    formula: String.raw`T_i = T + e + \varepsilon_i, \qquad s = \max_i T_i - \min_i T_i, \qquad \bar T - T \approx e`,
    where: [
      { sym: "T_i", means: "Reading of instrument \\(i\\).", unit: "K" },
      { sym: "T", means: "Thermodynamic temperature of the measured state.", unit: "K" },
      { sym: "e", means: "Error of the common calibration reference, shared by all instruments.", unit: "K" },
      { sym: "\\varepsilon_i", means: "Error particular to instrument \\(i\\).", unit: "K" },
      { sym: "s", means: "Spread of the readings: the largest minus the smallest.", unit: "K" },
      { sym: "\\bar T", means: "Mean of the readings of the instruments.", unit: "K" },
    ],
  },
  {
    n: 7,
    title: "Circularity of validation",
    body: "The history of the thermometer, as Hasok Chang reads it (Inventing Temperature, 2004), "
      + "is four circles, each a point where what would justify a measurement is what the "
      + "measurement was for, and four escapes that were found in practice.  The table gives "
      + "them.  Convergence, the third escape, is the construction of a standard out of the "
      + "agreement of independent methods in a domain where none existed; it is the way the "
      + "overlapping instruments of the previous sections hold the scale together.  The synthesis "
      + "is Chang's reading in the philosophy of science and not a settled fact of metrology: "
      + "measurement is where foundationalism, the view that knowledge rests on self-justifying "
      + "bedrock, fails most visibly, because empirical science needs observations that depend on "
      + "theories while theories are to be justified by observations.  The answer is coherentist "
      + "justification and progress by epistemic iteration: the existing system is adopted with "
      + "respect and without assurance, used, and allowed to correct itself.  The system is "
      + "constrained by comparability, by convergence and by every instrument agreeing with every "
      + "other, and not from underneath.  Two of the circles appear in the property data of the "
      + "engine: in the chapter on consistency of property data, a water record whose boiling "
      + "point departs from the value its own file declares is the first circle, and a glycerol "
      + "record found inconsistent by comparison with itself, without any reference value, is the "
      + "second.",
  },
];

/** The chapter's limits, each titled by the quantity or assumption it concerns. */
export const THERMOMETER_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "idealised-thermometer",
    title: "Idealised gas thermometer",
    body: "The reading \\(Z T\\) is the idealised thermometer's.  A real constant-volume gas "
      + "thermometer works from pressure ratios, with corrections for dead volume, bulb expansion "
      + "and the pressure head of the connecting tube, and extrapolates to zero pressure.",
  },
  {
    id: "srk-z",
    title: "Soave-Redlich-Kwong compressibility factor",
    body: "The engine's \\(Z\\) of nitrogen is a cubic-equation value; it fixes the size of the "
      + "departure from 1 and not its third decimal.  The corpus holds no measured \\(Z\\) of "
      + "nitrogen, so the figure is a structural witness and is compared with no measurement.",
  },
  {
    id: "declared-fixed-points",
    title: "Declared fixed points",
    body: "The fixed points of ITS-90 and the ranges of its instruments are quoted as the scale's "
      + "text is universally cited (Preston-Thomas 1990) and have not been read back against the "
      + "BIPM text in this repository.",
  },
  {
    id: "platinum-melting-point",
    title: "Melting point of platinum",
    body: "The value 1768.3 °C is quoted as it is usually printed.  No uncertainty is stated, "
      + "since none has been read from a primary source.",
  },
  {
    id: "shared-error-model",
    title: "Additive error model",
    body: "The comparability example is arithmetic on assumed errors: one common error and "
      + "independent individual errors.  It describes the logic of the test and no particular "
      + "instrument.",
  },
  {
    id: "chang-account",
    title: "Chang's account",
    body: "The circles and escapes are a compression of four chapters and a synthesis of Chang's "
      + "book into one section; the history in it (Cavendish on boiling, Regnault on "
      + "comparability, Wedgwood's clay, Peirce on self-correcting reasoning) is his.",
  },
  {
    id: "engine-scope",
    title: "Engine scope",
    body: "The engine holds one temperature, thermodynamic, in kelvin, and evaluates no "
      + "thermometer model.  Only the compressibility factors are the engine's results; the "
      + "fixed-point table, the extrapolation and the examples of comparability are the "
      + "chapter's arithmetic.",
  },
];

export const THERMOMETER_QUIZ: readonly QuizQuestion[] = [
  {
    id: "ideal-limit", steps: [1],
    q: "A real gas thermometer reads thermodynamic temperature exactly only in which situation?",
    options: [
      "At any pressure, because the ideal gas is a real substance",
      "In the limit of zero pressure, where no experiment can be done",
      "Whenever Z happens to equal 1 at some finite pressure",
      "Above the silver point",
    ],
    correct: 1,
    feedback: "The ideal gas is a limit, not a substance, so every real reading is an extrapolation "
      + "towards P = 0.  Z can equal 1 at one finite state by compensation, but that coincidence "
      + "does not make the gas ideal.",
  },
  {
    id: "platinum-melting", steps: [5],
    q: "A table quotes the melting point of platinum as 1768.3 °C.  What follows about that number?",
    options: [
      "It is exact, since platinum is an ITS-90 fixed point",
      "It is a measurement made on the scale, not a definition of it, so its source and its "
        + "uncertainty budget are the quantities to ask for",
      "It is wrong, because nothing above copper can be measured",
      "It is as good as the silver point, since both are metals",
    ],
    correct: 1,
    feedback: "Platinum lies above the highest defining fixed point, in the region the scale defines "
      + "by radiation thermometry.  Being a measurement states nothing, by itself, about how good "
      + "it is; the quoted figure alone does not show it.",
  },
  {
    id: "which-end-leaves", steps: [4],
    q: "Process temperatures run from liquid hydrogen (20.39 K) up to hot furnaces.  Which end of "
      + "the range leaves the platinum resistance thermometer's domain?",
    options: [
      "Both ends, equally",
      "Only the cold end, below liquid nitrogen",
      "Neither: the platinum resistor defines the scale everywhere",
      "Only the hot end, above 1234.93 K; the cold end essentially stays inside",
    ],
    correct: 3,
    feedback: "Liquid hydrogen lies above 13.8033 K, so a hydrogen liquefier is interpolated by the "
      + "same instrument as a distillation column.  Above the silver point radiation thermometry "
      + "takes over and the calibration chain changes.",
  },
  {
    id: "shared-error", steps: [6],
    q: "Two sensors agree to 0.02 K, but both were calibrated against the same reference.  What "
      + "does their agreement establish?",
    options: [
      "That both are accurate, since they cannot agree by accident",
      "That the reference is correct",
      "Only consistency: comparability does not detect an error the instruments share, which a "
        + "fixed point or a different calibration chain would",
      "That the error is below 0.02 K",
    ],
    correct: 2,
    feedback: "Regnault's comparability detects an instrument that disagrees with its peers, and "
      + "an error they all inherit is outside its reach.  A comparison that does not share their "
      + "history exposes it.",
  },
];
