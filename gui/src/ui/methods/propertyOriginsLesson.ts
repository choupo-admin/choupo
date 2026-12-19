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
  propertyOriginsLesson -- the words of the chapter "Origin of property data:
  measurement, correlation, estimation".

  A handbook chapter (form "handbook"): a definition, the relation with its
  validity, the quantity as it appears, a worked example where it is defined
  (the examples are drawn by PropertyOriginsTool.tsx, from the engine's run of
  tutorials/props/estimate/ and from the arithmetic of
  propertyOriginsJoback.ts), and problems last.

  Every file the prose names has a line in CITATIONS, and
  gui/tests/propertyOriginsLesson.test.ts reads each line back.  The numbers
  of the problems are computed from the pinned table of propertyOriginsJoback.ts
  when the module loads: none is typed here.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import { COMPOUNDS, jobackEstimate, jobackSums, JOBACK_CONSTANTS, pctError } from "./propertyOriginsJoback.js";

// ---- the opening paragraph ------------------------------------------------------

/** The chapter's summary: the classification, the method, the rule of use. */
export const ORIGINS_OPENING = "Each constant of a component record is of one of three origins.  A measured value is "
  + "read from an instrument: a boiling point, a calorimetric heat, a critical point.  A correlated value is a "
  + "parameter of a model regressed to measurements, such as the three coefficients of the Antoine equation, and it "
  + "holds inside the window of the data.  An estimated value is computed from the structure of the molecule "
  + "when nothing was measured.  The first-order group-contribution method of Joback and Reid sums one increment "
  + "per structural group, \\(P = P_0 + \\sum_k n_k \\Delta_k\\), and converts the sums into the boiling point, the "
  + "critical constants, the formation properties and the heat capacity; the acentric factor then follows from "
  + "those constants.  The figure below is the engine's Joback estimate of a compound set beside the values that "
  + "its case cites; the record of the catalogue gives the measured and correlated values of the same compound.";

// ---- the sections -----------------------------------------------------------------

const C = JOBACK_CONSTANTS;
const f = (x: number, dp: number): string => x.toFixed(dp);

export const ORIGINS_SECTIONS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Measured, correlated and estimated values",
    body: "A measured value comes from an instrument and carries the uncertainty of the instrument and of the "
      + "sample: the normal boiling point, the critical temperature and pressure, the {@latent-heat|latent heat} at the boiling "
      + "point, the enthalpy of formation (from calorimetry) and the third-law entropy (from heat capacities and "
      + "transition enthalpies integrated from low temperature).  The molar mass is a different case: it is the "
      + "sum of the standard atomic masses over the formula, with no model of the substance behind it.  A "
      + "correlated value is a parameter of an equation fitted to measurements; it describes the equation and "
      + "the window of the data and is not a property of the substance.  The Antoine coefficients of the vapour "
      + "pressure and the polynomial of the ideal-gas heat capacity are of this kind, and the acentric factor "
      + "belongs here too, since it is defined by a vapour pressure (next section).  An estimated value was "
      + "never measured: the molecule is priced by its parts.  All three origins stand in one record, which is "
      + "why a value is judged by its origin and then by its number.  The table lists the fields of a record, "
      + "the origin the catalogue's record declares for each in the case of acetone, and the calculation that "
      + "stands on it.",
    note: "In the engine: the record is read by src/thermo/Component.cpp, where the formation enthalpy and the "
      + "entropy fix the datum of h_pure_ig and s_pure_ig; the vapour pressure model is chosen by the record "
      + "(src/thermo/vaporPressure/Antoine.cpp).",
  },
  {
    n: 2,
    title: "Correlated values: vapour pressure and the acentric factor",
    defines: [
      { id: "vapour-pressure", name: "Vapour pressure",
        terms: ["vapour pressure", "vapor pressure"] },
      { id: "antoine-equation", name: "Antoine equation",
        terms: ["Antoine equation", "Antoine"] },
    ],
    body: "The Antoine equation expresses the vapour pressure through three fitted coefficients, valid over the "
      + "temperature range of the data; the engine announces an evaluation outside that range.  The acentric "
      + "factor is defined from the vapour pressure of the fluid at a reduced temperature of 0.7, relative to the "
      + "value of a simple fluid (argon, krypton, xenon) for which \\(\\log_{10} P_r^{\\mathrm{sat}}\\) at "
      + "\\(T_r = 0.7\\) is close to -1.  It is therefore a parameter of a corresponding-states model that is "
      + "read from vapour-pressure data or from a correlation, and no instrument reads it.  Setting the "
      + "definition against the Antoine fit of the same record is a check of the record on itself: the two "
      + "numbers rest on the same vapour-pressure measurements.  Example 1 evaluates it for acetone.",
    formula: String.raw`\omega = -\log_{10}\!\left.\frac{P^{\mathrm{sat}}}{P_c}\right|_{T_r = 0.7} - 1, \qquad \log_{10}\frac{P^{\mathrm{sat}}}{\text{bar}} = A - \frac{B}{T/\text{K} + C}`,
    where: [
      { sym: "\\omega", means: "the acentric factor, equal to 0 for a simple fluid" },
      { sym: "P^{\\mathrm{sat}}", means: "the vapour pressure at the stated temperature", unit: "bar" },
      { sym: "P_c", means: "the critical pressure", unit: "bar" },
      { sym: "T_r", means: "the reduced temperature, T divided by the critical temperature" },
      { sym: "A", means: "the first Antoine coefficient, fitted" },
      { sym: "B", means: "the second Antoine coefficient, fitted", unit: "K" },
      { sym: "C", means: "the third Antoine coefficient, fitted", unit: "K" },
      { sym: "T", means: "the temperature", unit: "K" },
    ],
    note: "In the engine: the Antoine form with the coefficients in bar is src/thermo/vaporPressure/Antoine.cpp. "
      + "The definition of the acentric factor is the one used by the cubic {@equation-of-state|equations of state} that read it "
      + "(Pitzer and co-workers, 1955).",
  },
  {
    n: 3,
    title: "Group contribution",
    body: "A group-contribution method postulates that a property of a molecule is a constant plus the sum of an "
      + "increment for every structural group present, each group counted as often as it occurs.  The increments "
      + "are obtained once, by regression over a training set of molecules whose property was measured: with the "
      + "counts collected in a matrix, the sum of squared residuals is minimised by the normal equations of the "
      + "derivation.  The postulate is first-order: the increment of a group does not depend on its neighbours, "
      + "so isomers with the same groups receive the same estimate, and a strong interaction between groups "
      + "(hydrogen bonding, conjugation) is outside it.  The method needs the structure and nothing else, "
      + "which is its use and its limit.",
    formula: String.raw`P_m = P_0 + \sum_k n_{mk}\,\Delta_k, \qquad N' N\,\Delta = N' y`,
    derivation: [
      { step: "The postulate for molecule m of the training set: the property equals a constant plus one increment per group k, counted n_mk times.",
        eq: String.raw`P_m = P_0 + \sum_k n_{mk}\,\Delta_k` },
      { step: "With y the measured properties less the constant, and N the matrix of the counts n_mk, the M equations read y = N Δ, with more molecules than groups.",
        eq: String.raw`y_m = P_m^{\mathrm{exp}} - P_0, \qquad y \approx N\,\Delta` },
      { step: "The increments minimise the sum of squared residuals; the gradient with respect to Δ vanishes.",
        eq: String.raw`\min_{\Delta}\ \lVert y - N\,\Delta \rVert^{2} \;\Rightarrow\; -2\,N'\,(y - N\,\Delta) = 0` },
      { step: "The normal equations follow, solvable when the columns of N are independent: every group must occur in structurally different combinations.",
        eq: String.raw`N' N\,\Delta = N' y` },
    ],
    where: [
      { sym: "P_m", means: "the property of molecule m, as the model gives it" },
      { sym: "P_0", means: "the constant of the method for this property" },
      { sym: "n_{mk}", means: "the number of times group k occurs in molecule m" },
      { sym: "\\Delta_k", means: "the increment of group k for this property, the regressed quantity" },
      { sym: "N", means: "the matrix of the counts n_mk, one row per molecule and one column per group; a prime, as in N', marks the transpose" },
      { sym: "y", means: "the vector of the measured properties less the constant" },
      { sym: "\\Delta", means: "the vector of the increments of all the groups" },
      { sym: "m", means: "the index of a molecule of the training set" },
      { sym: "k", means: "the index of a group" },
      { sym: "y_m", means: "the entry of y for molecule m" },
      { sym: "P_m^{\\mathrm{exp}}", means: "the measured property of molecule m" },
    ],
    note: "In the engine: the increments are the curated table data/standards/parameters/Joback.dat, read once "
      + "by src/propertyOps/Joback.cpp; the regression that produced them is the source's, not the engine's.",
  },
  {
    n: 4,
    title: "Joback relations",
    body: "The sums over the groups of the molecule, \\(S_{T_b}\\), \\(S_{T_c}\\), \\(S_{P_c}\\), with the number "
      + "of atoms \\(n_A\\) of the molecule, give the normal boiling point, the critical temperature and the "
      + `critical pressure.  The constant of the boiling point is ${C.Tb0} K.  The critical temperature is `
      + "a quadratic function of the sum \\(S_{T_c}\\) fitted by the authors, and it takes the estimated boiling "
      + "point as its input, so an error of \\(T_b\\) carries into \\(T_c\\) (Example 3 of the next section).  "
      + "The same sums give the critical volume, the formation enthalpy and {@gibbs-energy|Gibbs energy}, the heat of "
      + "vaporisation at \\(T_b\\), and the four coefficients of the ideal-gas heat capacity polynomial.  The "
      + "acentric factor is not a group sum: the engine takes it from the estimated \\(T_b\\), \\(T_c\\) and "
      + "\\(P_c\\) by the Lee-Kesler relation, with \\(P_c\\) in atm.  Example 2 evaluates the relations for "
      + "acetone and sets the result beside the engine's.",
    formula: String.raw`T_b = 198.2 + S_{T_b}, \qquad T_c = \frac{T_b}{0.584 + 0.965\,S_{T_c} - S_{T_c}^{2}}, \qquad P_c = \frac{1}{\left(0.113 + 0.0032\,n_A - S_{P_c}\right)^{2}}`,
    where: [
      { sym: "T_b", means: "the estimated normal boiling point", unit: "K" },
      { sym: "S_{T_b}", means: "the sum of the boiling-point increments over the groups of the molecule", unit: "K" },
      { sym: "T_c", means: "the estimated critical temperature", unit: "K" },
      { sym: "S_{T_c}", means: "the sum of the critical-temperature increments over the groups" },
      { sym: "P_c", means: "the estimated critical pressure", unit: "bar" },
      { sym: "n_A", means: "the number of atoms of the molecule, the sum of the atom counts of its groups" },
      { sym: "S_{P_c}", means: "the sum of the critical-pressure increments over the groups" },
    ],
    note: "In the engine: src/propertyOps/Joback.cpp evaluates these relations with the constants shown; the "
      + "Lee-Kesler acentric factor is src/thermo/DerivedClosures.H.  The method is selected by the "
      + "estimateComponent operation of a propsDict (src/propertyOps/EstimateComponent.cpp).",
  },
  {
    n: 5,
    title: "Error of an estimate",
    body: "An estimate is judged by applying the method to a substance whose values are known and forming the "
      + "relative error of each property.  The figure does this for three compounds, with the reference values "
      + "that their case files cite.  The error is a property of the method and of the class of molecule: a "
      + "hydrocarbon ring is estimated closely, a molecule with a strong hydrogen bond is not (Example 4).  A "
      + "relative error of \\(T_b\\) enters \\(T_c\\) with the same size and sign through the relation of the "
      + "previous section, because \\(T_c\\) is proportional to \\(T_b\\) at fixed \\(S_{T_c}\\) (Example 3).  "
      + "A value with no cited reference cannot be judged: its error is unknown, and the table marks it as such.",
    formula: String.raw`\varepsilon = 100\,\frac{x_{\mathrm{est}} - x_{\mathrm{ref}}}{x_{\mathrm{ref}}}, \qquad \frac{\mathrm{d}T_c}{T_c}\Big|_{S_{T_c}} = \frac{\mathrm{d}T_b}{T_b}`,
    where: [
      { sym: "\\varepsilon", means: "the signed relative error of an estimate", unit: "%" },
      { sym: "x_{\\mathrm{est}}", means: "the estimated value of a property" },
      { sym: "x_{\\mathrm{ref}}", means: "the reference value of the same property, as cited" },
      { sym: "\\mathrm{d}T_c", means: "the change of the estimated critical temperature", unit: "K" },
      { sym: "\\mathrm{d}T_b", means: "the change of the estimated boiling point", unit: "K" },
    ],
    note: "In the engine: the reference block of an estimateComponent operation holds the cited values and "
      + "their source; the engine prints the estimate and the case's table of views sets them side by side "
      + "(tutorials/props/estimate/).",
  },
  {
    n: 6,
    title: "Estimates in the catalogue: proposal and review",
    body: "An estimate enters the data by curation, never at run time.  The estimateComponent operation writes "
      + "a proposal file for the component, with the values the method fills as active entries and every gap "
      + "left as a visible TODO, and the proposal enters the catalogue only after a person has read and "
      + "promoted it.  The simulation itself reads curated records only.  The rule keeps an unsourced value "
      + "from becoming a falsely sourced one: a number computed silently during a run could not be defended "
      + "afterwards.  The entropy at 298.15 K remains a gap of the Joback proposal, since the method gives the "
      + "Gibbs energy of formation and no entropy.  The review questions that follow from the three origins "
      + "are: who measured the value, or over what window was it fitted, or from which groups was it "
      + "estimated and with what typical error; whether the value is a property of the substance or a "
      + "parameter of a model; and on which reference state (ideal gas, pure liquid, pure solid) the record "
      + "declares it.  The consistency of two sources that disagree is a separate chapter.",
    note: "In the engine: the proposal is written by src/propertyOps/EstimateComponent.cpp to "
      + "constant/components/ in the case, and the engine writes a proposal only beside the case, outside the frozen "
      + "standards tree; the rule is stated in docs/architecture/project-philosophy.md.",
  },
];

export const ORIGINS_LIMITS: readonly LessonLimit[] = [
  {
    id: "first-order",
    title: "First-order groups",
    body: "The increments do not depend on the neighbours of a group.  Isomers with the same groups receive "
      + "the same estimate, and interactions between groups, hydrogen bonding above all, are outside the method.",
  },
  {
    id: "reference-values",
    title: "Reference values of the comparison",
    body: "The references of the figure are those the case files cite (NIST, Poling et al.); the "
      + "enthalpy of formation, the heat of vaporisation and the heat capacity are compared with the values "
      + "of the catalogue's record, which the record describes as individual literature values with the "
      + "primary citation pending.  The error column is the comparison with those values and is no more "
      + "certain than they are.",
  },
  {
    id: "compounds",
    title: "Three compounds",
    body: "Acetone, ethanol and benzene are three points.  They show the size of the error for a ketone, "
      + "an alcohol and an aromatic ring, and they do not give a distribution of errors for the method.  The "
      + "average errors of the method over its own training set are reported by its source.",
  },
  {
    id: "properties",
    title: "Properties of the method",
    body: "The method gives constants.  The temperature dependence of the vapour pressure and of the liquid "
      + "volume of an estimated component comes from further correlations of the engine (Ambrose-Walton, "
      + "Rackett), applied to the estimated constants and inheriting their error.",
  },
];

// ---- citations, read back by the test -------------------------------------------------

/** Every file the chapter names, with a line of it that says what it is named for. */
export const CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "src/propertyOps/Joback.cpp", line: 148, contains: "r.Tb     = 198.2 + sTb;" },
  { file: "src/propertyOps/Joback.cpp", line: 149, contains: "r.Tc     = r.Tb / (0.584 + 0.965 * sTc - sTc * sTc);" },
  { file: "src/propertyOps/Joback.cpp", line: 150, contains: "r.Pc_bar = 1.0 / std::pow(0.113 + 0.0032 * nA - sPc, 2);" },
  { file: "src/propertyOps/Joback.cpp", line: 157, contains: "r.omega  = closures::leeKeslerOmega(r.Tb, r.Tc, r.Pc_bar / 1.01325);" },
  { file: "src/thermo/DerivedClosures.H", line: 55, contains: "inline double leeKeslerOmega(double Tb, double Tc, double Pc_atm)" },
  { file: "src/thermo/vaporPressure/Antoine.cpp", line: 59, contains: "log10(Psat[bar]) = A" },
  { file: "src/thermo/Component.cpp", line: 1841, contains: "scalar Component::h_pure_ig(scalar T) const" },
  { file: "data/standards/parameters/Joback.dat", line: 18, contains: "groups" },
  { file: "src/propertyOps/EstimateComponent.cpp", line: 308, contains: "diagnostics (JSON, like KPIs)" },
  { file: "src/propertyOps/EstimateComponent.cpp", line: 332, contains: "GAPS Joback cannot fill" },
  { file: "docs/architecture/project-philosophy.md", line: 225, contains: "Property estimation is a CURATION-time resolution problem" },
];

// ---- the problems -------------------------------------------------------------------------

const butanone = jobackEstimate([["CH3", 2], ["CH2", 1], ["ketone", 1]]).Tb_K;
const butanoneSums = jobackSums([["CH3", 2], ["CH2", 1], ["ketone", 1]]);
const ethanol = COMPOUNDS.find((c) => c.id === "ethanol")!;
const ethanolSums = jobackSums(ethanol.groups);
const ethanolDenominator = C.Tc0 + C.Tc1 * ethanolSums.Tc - ethanolSums.Tc * ethanolSums.Tc;
const tcAtCitedTb = ethanol.reference.Tb_K / ethanolDenominator;
const tcWithEstimatedTb = jobackEstimate(ethanol.groups).Tc_K;
const hexane = jobackSums([["CH3", 2], ["CH2", 4]]);
const pcHexane = 1 / (C.Pc0 + C.Pc1 * hexane.nA - hexane.Pc) ** 2;
const pcHexaneByGroups = 1 / (C.Pc0 + C.Pc1 * 6 - hexane.Pc) ** 2;
const pcHexaneNoSign = 1 / (C.Pc0 + C.Pc1 * hexane.nA + hexane.Pc) ** 2;

/** The problems at the end of the chapter, optional; each names the section
 *  it rests on and carries a hint that points there. */
export const ORIGINS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "fitted", steps: [1, 2],
    q: "Antoine's three coefficients are stored in a component record.  Which origin do they have?",
    options: [
      "Measured: they are properties of the substance",
      "Correlated: they are the parameters an equation took when regressed to vapour-pressure data, valid inside the declared window",
      "Estimated: nobody measured them",
    ],
    correct: 1,
    feedback: "A correlated value is a parameter of a model regressed to measurements and holds inside the "
      + "window of those measurements.  A measured value comes off an instrument, and an estimated one was "
      + "never measured.",
  },
  {
    id: "estimate-trust", steps: [5],
    q: "How is the accuracy of an estimation method such as Joback's judged for a class of compounds?",
    options: [
      "By accepting it because the engine computed it",
      "By applying it to compounds whose properties are known and forming the relative error against the cited values",
      "By checking that it returns the same value on every run",
      "By comparing it with another estimation method",
    ],
    correct: 1,
    feedback: "The error of a method is found against known values.  A reproducible value says nothing "
      + "about its accuracy, and a second estimate is not a reference.  A property with no cited reference "
      + "cannot be judged at all.",
  },
  {
    id: "curation-time", steps: [6],
    q: "When does an estimated value enter the data, and in what form?",
    options: [
      "At run time, silently, whenever a value cannot be read",
      "At curation time: written as a reviewable proposal, promoted into the catalogue by a person",
      "Never: the ideal-gas default stands in for every unsourced value",
    ],
    correct: 1,
    feedback: "Estimation is a curation-time act.  The simulation reads curated records only, so that an "
      + "unsourced value does not become a falsely sourced one.",
  },
  {
    id: "consumer", steps: [1],
    q: "Why does a review of a record list each field with the calculation that consumes it?",
    options: [
      "Because the consuming calculation fixes the units of the field",
      "Because the calculation that consumes a value is the one that fails when the value is wrong",
      "Because the fields are described nowhere else in the engine",
    ],
    correct: 1,
    feedback: "The consumer determines the consequence of an error: a wrong formation enthalpy moves every "
      + "duty and equilibrium constant, a wrong critical pressure moves only the models that read it.",
  },
  {
    id: "tb-butanone", steps: [4],
    q: "Joback's normal boiling point of 2-butanone (2 CH3, 1 CH2, 1 ketone) is closest to which value?",
    options: [
      `${f(butanone - C.Tb0, 1)} K`,
      `${f(butanone + 23.58, 1)} K`,
      `${f(butanone, 1)} K`,
      `${f(butanone - 23.58, 1)} K`,
    ],
    correct: 2,
    hint: "The sum of the increments is added to the constant 198.2 K of the boiling-point relation.",
    hintStep: 4,
    feedback: `The sum of the increments is ${f(butanoneSums.Tb, 2)} K (2 × 23.58 + 22.88 + 76.75), and `
      + `T_b = ${C.Tb0} + ${f(butanoneSums.Tb, 2)} = ${f(butanone, 2)} K.  The first option omits the `
      + "constant, the second counts a third CH3 and the last only one.",
  },
  {
    id: "tc-cited-tb", steps: [4, 5],
    q: `For ethanol (1 CH3, 1 CH2, 1 OH) the critical-temperature relation is evaluated with the cited boiling point ${ethanol.reference.Tb_K} K in place of the estimated one.  Which value results?`,
    options: [
      `${f(tcAtCitedTb, 1)} K`,
      `${f(tcWithEstimatedTb, 1)} K`,
      `${f(ethanol.reference.Tc_K, 1)} K`,
      `${f(tcAtCitedTb * 1.05, 1)} K`,
    ],
    correct: 0,
    hint: "The group sum S_Tc of ethanol is unchanged; only the numerator of the relation changes.",
    hintStep: 4,
    feedback: `S_Tc = 0.0141 + 0.0189 + 0.0741 = ${f(ethanolSums.Tc, 4)}, and the denominator is `
      + `${f(ethanolDenominator, 4)}, so T_c = ${ethanol.reference.Tb_K} / ${f(ethanolDenominator, 4)} = `
      + `${f(tcAtCitedTb, 1)} K, ${f(pctError(tcAtCitedTb, ethanol.reference.Tc_K), 1)} % against the cited `
      + `${ethanol.reference.Tc_K} K.  The estimated boiling point gives ${f(tcWithEstimatedTb, 1)} K: T_c is `
      + "proportional to T_b, so the relative error of T_b enters T_c unchanged.",
  },
  {
    id: "pc-hexane", steps: [4],
    q: "Joback's critical pressure of n-hexane (2 CH3, 4 CH2) is closest to which value?",
    options: [
      `${f(pcHexaneByGroups, 1)} bar`,
      `${f(pcHexane, 1)} bar`,
      `${f(pcHexaneNoSign, 1)} bar`,
      `${f(pcHexane * 2, 1)} bar`,
    ],
    correct: 1,
    hint: "The atom count n_A is the sum of the atoms of the groups: 4 for a CH3 and 3 for a CH2.",
    hintStep: 4,
    feedback: `n_A = 2 × 4 + 4 × 3 = ${hexane.nA} and S_Pc = 2 × (-0.0012) + 4 × 0 = ${f(hexane.Pc, 4)}.  `
      + `The bracket is 0.113 + 0.0032 × ${hexane.nA} + 0.0024 = ${f(C.Pc0 + C.Pc1 * hexane.nA - hexane.Pc, 4)}, `
      + `and P_c = 1 / bracket² = ${f(pcHexane, 1)} bar.  Counting the 6 groups instead of the ${hexane.nA} atoms, `
      + "or adding the sum instead of subtracting it, gives the other values.",
  },
  {
    id: "omega-definition", steps: [2],
    q: "A fluid has a critical pressure of 40 bar and a vapour pressure of 4.0 bar at 0.7 of its critical temperature.  What is its acentric factor?",
    options: [
      "1.0",
      "0.1",
      "-1.0",
      "0.0",
    ],
    correct: 3,
    hint: "The definition subtracts 1 from the negative common logarithm of the reduced vapour pressure at T_r = 0.7.",
    hintStep: 2,
    feedback: "P_sat / P_c = 4.0 / 40 = 0.1 at T_r = 0.7, so ω = -log10(0.1) - 1 = 1 - 1 = 0: the fluid "
      + "follows the simple-fluid curve.  A positive ω marks a vapour pressure at T_r = 0.7 below the "
      + "simple-fluid value.",
  },
];
