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
  fourWaysMixtureLesson -- the text of the chapter "Liquid-mixture models and
  the information each requires" (tool `four-ways-mixture`; a handbook chapter
  since C535, docs/design/c535-handbook-chapter.md).

  One step per quantity or method, each stating the relation AS THE ENGINE
  EVALUATES IT, with the file it lives in:
    bubble temperature     src/unitOperations/saturation/BubblePoint.cpp over
                           the package's K-values (src/thermo/ThermoPackage.cpp)
    consistency            src/propertyOps/VleConsistency.cpp
    Wilson, NRTL, UNIFAC   src/thermo/activityCoefficient/
    deviation              src/applications/choupoProps/AadCompare.cpp
  Nothing here computes a number.  The figures a problem quotes from the two
  recorded cases are held to their goldens by tests/fourWaysMixtureTool.test.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's opening paragraph: its summary. */
export const FOUR_WAYS_OPENING =
  "A liquid-mixture model supplies the activity coefficients γ_i that enter "
  + "the phase-equilibrium relation.  The models differ first in the "
  + "information each requires about the pair before it is evaluated: the "
  + "pure-component vapour pressures alone (ideal solution), constants "
  + "regressed on measurements of the pair (Wilson, NRTL), the functional "
  + "groups of the molecules (UNIFAC), the surface-charge distribution of "
  + "each molecule (COSMO-SAC), or molecular constants of each pure "
  + "component with an association scheme (PC-SAFT, an equation of state).  "
  + "This order is one of required information, and it fixes where a model "
  + "can be used; accuracy on a given system is a separate, measured "
  + "quantity.  The chapter evaluates four of the models on ethanol and "
  + "water at 101.325 kPa with the engine, against twelve measured points, "
  + "and reports for each the average absolute deviation in bubble "
  + "temperature (K) and in vapour mole fraction.";

export const FOUR_WAYS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Bubble temperature and vapour composition at fixed pressure",
    body: "At a set pressure P and liquid composition x, the bubble "
      + "temperature is the temperature at which the {@k-value|K-values} satisfy "
      + "Σ K_i x_i = 1; the engine solves this single equation in T by "
      + "{@newton-method|Newton iteration} with a bisection fall-back, the activity "
      + "coefficients being evaluated at the given x "
      + "(src/unitOperations/saturation/BubblePoint.cpp).  The case declares "
      + "the γ-φ formulation with an ideal-gas vapour and the pure liquid as "
      + "standard state, so the K-value is K_i = γ_i P_i^sat/P and the "
      + "relation below is the one evaluated.  The general textbook form "
      + "carries the vapour {@fugacity|fugacity} coefficient, the saturation fugacity "
      + "coefficient and the {@poynting-factor|Poynting factor}; the engine applies the last "
      + "two only when the case declares a non-ideal {@equation-of-state|equation of state} for "
      + "the vapour (src/thermo/ThermoPackage.cpp), which this case leaves "
      + "ideal.  Each curve of the figure is 51 such solutions, at "
      + "x_ethanol from 0 to 1 in steps of 0.02; all four models share the "
      + "{@vapour-pressure|vapour-pressure} records, so the curves coincide at the two pure "
      + "ends and differ only through γ.",
    formula: String.raw`\sum_i x_i\,\gamma_i\,P_i^{\mathrm{sat}}(T) = P,
      \qquad y_i = \frac{x_i\,\gamma_i\,P_i^{\mathrm{sat}}(T)}{P}`,
    where: [
      { sym: "i", means: "the index of a component" },
      { sym: "x_i", means: "the liquid mole fraction of component i" },
      { sym: "\\gamma_i", means: "the {@activity-coefficient|activity coefficient} of component i in "
        + "the liquid, from the activity model at (T, x)" },
      { sym: "P_i^{\\mathrm{sat}}", means: "the vapour pressure of pure "
        + "component i, from its component record", unit: "Pa" },
      { sym: "T", means: "the {@bubble-point|bubble temperature}", unit: "K" },
      { sym: "P", means: "the total pressure, 101 325 Pa here", unit: "Pa" },
      { sym: "y_i", means: "the mole fraction of component i in the "
        + "equilibrium vapour" },
    ],
  },
  {
    n: 2,
    title: "Thermodynamic consistency of the measured data",
    body: "A measured T-x-y set over-determines the binary: γ_1 and γ_2 "
      + "follow from each point separately, and the {@gibbs-duhem|Gibbs-Duhem} equation "
      + "ties them together.  The engine's vleConsistency operation "
      + "(src/propertyOps/VleConsistency.cpp) takes γ_i = y_i P/(x_i "
      + "P_i^sat(T)) at every measured point with 0 < x_1 < 1 (ideal-gas "
      + "vapour, the vapour pressures of the component records), and "
      + "applies {@herington-area-test|Herington's area test} in the form below.  Three features "
      + "of the evaluation differ from the usual statement of the test.  "
      + "The integrals are trapezoid sums over the interior measured points "
      + "only, so they span the measured composition range and stop short "
      + "of the two pure ends.  The denominator is the trapezoid sum of "
      + "|ln γ_1 − ln γ_2|, which equals the sum of the areas above and "
      + "below the axis except on a segment where the integrand changes "
      + "sign.  T_max and T_min are the highest and lowest temperatures of "
      + "those interior points, where the test as usually stated takes the "
      + "largest boiling-point difference of the system; and the set is "
      + "accepted when |D − J| < 10, where the usual statement is "
      + "D − J < 10; the absolute value also rejects a set with J − D ≥ 10, which "
      + "the usual test accepts, so a failure here is read against D − J "
      + "before the data are called inconsistent.  The operation also reports the pointwise {@residual|residual} "
      + "x_1 dlnγ_1/dx_1 + x_2 dlnγ_2/dx_1 by central differences, in the "
      + "isothermal form of the Gibbs-Duhem equation; on isobaric data the "
      + "heat-of-mixing term it omits makes that residual indicative only.",
    formula: String.raw`D = 100\,\frac{\left|\int \left(\ln\gamma_1 - \ln\gamma_2\right) \mathrm{d}x_1\right|}
      {\int \left|\ln\gamma_1 - \ln\gamma_2\right| \mathrm{d}x_1},
      \qquad J = 150\,\frac{T_{\max} - T_{\min}}{T_{\min}}`,
    where: [
      { sym: "D", means: "the net area of ln(γ_1/γ_2) against x_1 as a "
        + "percentage of the total area", unit: "%" },
      { sym: "\\gamma_1", means: "the activity coefficient of component 1 "
        + "(ethanol), from a measured point" },
      { sym: "\\gamma_2", means: "the activity coefficient of component 2 "
        + "(water), from the same point" },
      { sym: "x_1", means: "the measured liquid mole fraction of "
        + "component 1" },
      { sym: "J", means: "Herington's allowance for the temperature range "
        + "of isobaric data", unit: "%" },
      { sym: "T_{\\max}", means: "the highest temperature of the interior "
        + "measured points", unit: "K" },
      { sym: "T_{\\min}", means: "the lowest temperature of the interior "
        + "measured points", unit: "K" },
    ],
  },
  {
    n: 3,
    title: "Ideal solution",
    body: "With γ_i = 1 the relation of the first section reduces to "
      + "{@raoult-law|Raoult's law}.  The model requires the vapour pressure of each pure "
      + "component and nothing about the pair.  For a binary at fixed "
      + "pressure the ideal bubble curve is monotone between the two pure "
      + "boiling points, so the model yields an {@azeotrope|azeotrope} only where the "
      + "two vapour pressures cross; a minimum-boiling azeotrope between "
      + "components of different volatility, as in ethanol and water, is "
      + "a consequence of γ_i > 1 and lies outside what the model can "
      + "represent.  Its deviation from the measured points is the "
      + "reference against which the information added by every other "
      + "model is measured.",
  },
  {
    n: 4,
    title: "Wilson record of the case",
    body: "{@wilson-equation|Wilson's equation} takes two energy constants per pair, A_ij and A_ji (J/mol), "
      + "and the liquid molar volumes of the pure components "
      + "(src/thermo/activityCoefficient/Wilson.cpp).  The constants this chapter's case reads "
      + "are the case's own record "
      + "(constant/parameters/Wilson/ethanol-water.dat), whose provenance "
      + "is declared as assumed: the case names no source for them, and "
      + "the run reports the record as read from the case.",
    formula: String.raw`\Lambda_{ij} = \frac{V_j}{V_i}\exp\!\left(-\frac{A_{ij}}{R\,T}\right),
      \qquad \ln\gamma_i = 1 - \ln\sum_j x_j\,\Lambda_{ij}
      - \sum_k \frac{x_k\,\Lambda_{ki}}{\sum_j x_j\,\Lambda_{kj}}`,
    where: [
      { sym: "\\Lambda_{ij}", means: "the Wilson parameter of the ordered "
        + "pair (i, j); Λ_ii = 1" },
      { sym: "\\Lambda_{ki}", means: "the Wilson parameter of the ordered "
        + "pair (k, i)" },
      { sym: "\\Lambda_{kj}", means: "the Wilson parameter of the ordered "
        + "pair (k, j)" },
      { sym: "V_j", means: "the liquid molar volume of pure component j at "
        + "25 °C", unit: "m3/mol" },
      { sym: "V_i", means: "the liquid molar volume of pure component i at "
        + "25 °C", unit: "m3/mol" },
      { sym: "A_{ij}", means: "the energy constant of the ordered pair, "
        + "λ_ij − λ_ii", unit: "J/mol" },
      { sym: "R", means: "the gas constant", unit: "J/(mol K)" },
      { sym: "T", means: "the temperature", unit: "K" },
      { sym: "\\gamma_i", means: "the activity coefficient of component i" },
      { sym: "x_j", means: "the liquid mole fraction of component j" },
      { sym: "x_k", means: "the liquid mole fraction of component k" },
      { sym: "i", means: "the component whose coefficient is evaluated" },
      { sym: "j", means: "a summation index over the components" },
      { sym: "k", means: "a summation index over the components" },
    ],
  },
  {
    n: 5,
    title: "NRTL record of the pair",
    body: "The {@nrtl|NRTL} equation takes, per pair, the dimensionless interaction parameters τ_ij and "
      + "τ_ji and one non-randomness constant α "
      + "(src/thermo/activityCoefficient/NRTL.cpp).  The engine writes "
      + "τ_ij = a_ij + b_ij/T, with a_ij a pure number and b_ij in kelvin, "
      + "and takes α symmetric.  The catalogue record read here "
      + "(data/standards/parameters/NRTL/ethanol-water.dat) was regressed "
      + "by the project's curation pipeline on 256 measured bubble "
      + "temperatures of 16 laboratories between 13 and 101 kPa together "
      + "with 83 measured excess enthalpies, with a_ij, b_ij, a_ji and "
      + "b_ji free and α fixed at 0.30, in the same frame as this chapter "
      + "(ideal-gas vapour, Poynting factor omitted).  The twelve points "
      + "of the figure are a different, older set; they did not enter the "
      + "regression.  The constants of a fitted pair record an experiment: "
      + "they hold over the pressures, temperatures and compositions of "
      + "the data they were regressed on.",
    formula: String.raw`\tau_{ij} = a_{ij} + \frac{b_{ij}}{T}, \qquad
      G_{ij} = \exp\!\left(-\alpha_{ij}\,\tau_{ij}\right), \qquad
      \ln\gamma_i = \frac{\sum_j \tau_{ji}\,G_{ji}\,x_j}{\sum_k G_{ki}\,x_k}
      + \sum_j \frac{x_j\,G_{ij}}{\sum_k G_{kj}\,x_k}
      \left(\tau_{ij} - \frac{\sum_k \tau_{kj}\,G_{kj}\,x_k}{\sum_l G_{lj}\,x_l}\right)`,
    where: [
      { sym: "\\tau_{ij}", means: "the dimensionless interaction parameter "
        + "of the ordered pair (i, j); τ_ii = 0" },
      { sym: "\\tau_{ji}", means: "the interaction parameter of the ordered "
        + "pair (j, i)" },
      { sym: "\\tau_{kj}", means: "the interaction parameter of the ordered "
        + "pair (k, j)" },
      { sym: "a_{ij}", means: "the temperature-independent part of τ_ij" },
      { sym: "b_{ij}", means: "the coefficient of 1/T in τ_ij", unit: "K" },
      { sym: "T", means: "the temperature", unit: "K" },
      { sym: "G_{ij}", means: "the local-composition weight of the ordered "
        + "pair; G_ii = 1" },
      { sym: "G_{ji}", means: "the weight of the ordered pair (j, i)" },
      { sym: "G_{ki}", means: "the weight of the ordered pair (k, i)" },
      { sym: "G_{kj}", means: "the weight of the ordered pair (k, j)" },
      { sym: "G_{lj}", means: "the weight of the ordered pair (l, j)" },
      { sym: "\\alpha_{ij}", means: "the non-randomness constant, "
        + "α_ij = α_ji" },
      { sym: "\\gamma_i", means: "the activity coefficient of component i" },
      { sym: "x_j", means: "the liquid mole fraction of component j" },
      { sym: "x_k", means: "the liquid mole fraction of component k" },
      { sym: "x_l", means: "the liquid mole fraction of component l" },
      { sym: "i", means: "the component whose coefficient is evaluated" },
      { sym: "j", means: "a summation index over the components" },
      { sym: "k", means: "a summation index over the components" },
      { sym: "l", means: "a summation index over the components" },
    ],
  },
  {
    n: 6,
    title: "UNIFAC on the pair",
    body: "The original {@unifac|UNIFAC} method "
      + "(src/thermo/activityCoefficient/UNIFAC.cpp): the activity "
      + "coefficient is the product of a combinatorial part, in the "
      + "{@uniquac|Staverman-Guggenheim form}, computed from the volume and surface "
      + "parameters R_k and Q_k of the groups of each molecule, and a "
      + "residual part computed from the interaction parameters a_mn of "
      + "the main groups.  The information required is the group "
      + "decomposition of each component (ethanol as CH3, CH2 and OH; "
      + "water as the group H2O) and the group tables under "
      + "data/standards/parameters/UNIFAC/; no measurement of the pair "
      + "enters.  The method therefore applies to a pair that was never "
      + "measured, with an error that grows as the molecules depart from "
      + "the chemistry the group tables were regressed on.  A component "
      + "for which no group decomposition is declared is evaluated with "
      + "γ = 1, and the run announces it.",
    formula: String.raw`\ln\gamma_i = \ln\gamma_i^{\mathrm{C}} + \ln\gamma_i^{\mathrm{R}}`,
    where: [
      { sym: "\\gamma_i", means: "the activity coefficient of component i" },
      { sym: "\\gamma_i^{\\mathrm{C}}", means: "its combinatorial part, "
        + "from the sizes and surfaces of the molecules" },
      { sym: "\\gamma_i^{\\mathrm{R}}", means: "its residual part, from the "
        + "group interactions" },
    ],
  },
  {
    n: 7,
    title: "COSMO-SAC and the profiles of the public tree",
    body: "The activity coefficient follows from the σ-profile of each "
      + "molecule, the distribution of screening charge density over its "
      + "surface obtained from a quantum-chemical calculation, through the "
      + "{@cosmo-sac|statistics of contacting surface segments} "
      + "(src/thermo/activityCoefficient/CosmoSac.cpp).  Neither pair data "
      + "nor group tables are required; the quality of a prediction "
      + "depends on the profiles and on the universal constants of the "
      + "model covering the chemistry in question.  The public tree "
      + "carries synthetic teaching surrogates in place of the published "
      + "VT-2005 profiles, which cannot be redistributed: the bundled case "
      + "cosmoSAC01 therefore demonstrates the calculation and validates "
      + "nothing, and a deviation computed from those profiles would "
      + "describe the surrogate.  For that reason the model is absent from "
      + "the figure and from the table of deviations.  Profiles from a "
      + "licensed copy are installed with bin/choupo-import-cosmo.",
  },
  {
    n: 8,
    title: "PC-SAFT",
    body: "An equation of state, as distinct from an activity model: one "
      + "Helmholtz-energy function prices the vapour, the liquid and the "
      + "density (src/thermo/equationOfState/PCSAFT.cpp), so the K-value "
      + "is a ratio of fugacity coefficients (φ-φ) and the standard state, "
      + "the vapour-pressure record and the γ-φ split of the first section "
      + "play no part.  The information required is three constants per "
      + "non-associating component (segment number, segment diameter, "
      + "dispersion energy), two more for an associating one, and its "
      + "association scheme; the scheme belongs to the fit of the "
      + "constants (the water record carries a set regressed as scheme "
      + "2B).  A binary interaction constant k_ij may be regressed on the "
      + "pair; with k_ij = 0 the mixture is predicted from the pure "
      + "components alone.  The model is compared with NRTL in a flash at "
      + "one temperature and pressure (Example 5), and is absent from the "
      + "table of deviations, which is computed for activity models on a "
      + "common γ-φ frame.",
  },
  {
    n: 9,
    title: "Azeotrope of the pair seen by four models",
    body: "At an azeotrope the vapour has the composition of the liquid, "
      + "y_i = x_i, and at fixed pressure the bubble temperature is "
      + "stationary in composition.  With the relation of the first "
      + "section the condition for a binary is γ_1 P_1^sat = γ_2 P_2^sat: "
      + "the ratio of the activity coefficients equals the inverse ratio "
      + "of the vapour pressures.  A model locates the azeotrope where its "
      + "γ_1/γ_2 meets that ratio, which makes the azeotropic composition "
      + "a sensitive test of the model near the ethanol-rich end, where "
      + "the bubble curve of this pair is nearly flat.",
  },
  {
    n: 10,
    title: "Average absolute deviation",
    defines: [
      { id: "average-absolute-deviation", name: "Average absolute deviation",
        terms: ["average absolute deviation"] },
    ],
    body: "The average absolute deviation of a model is the mean distance between its curve and the measured points.  "
      + "The engine compares each model curve with the measured points "
      + "(src/applications/choupoProps/AadCompare.cpp).  The model curve is "
      + "interpolated linearly onto the abscissa of each measured point, "
      + "never the reverse; a measured point outside the scanned range of "
      + "the curve is excluded and counted, so the curve is never "
      + "extrapolated.  The kind of deviation follows from the declared "
      + "unit of the measured column: a temperature is compared in kelvin, "
      + "a mole fraction as an absolute difference, any other dimensional "
      + "quantity in per cent.  A value is published only with the status "
      + "ok; every record carries the counts of measured, used and excluded "
      + "points.  The result depends on the "
      + "choices that precede it: one data set (twelve T-x-y points at "
      + "101.325 kPa), two properties (bubble temperature and vapour mole "
      + "fraction of ethanol) and one statistic.  Another data set, "
      + "another property (an excess enthalpy, an "
      + "{@infinite-dilution-activity-coefficient|activity coefficient at infinite dilution}) or another statistic (the maximum deviation) "
      + "can order the models differently.",
    formula: String.raw`\mathrm{AAD} = \frac{1}{N}\sum_{k=1}^{N}
      \left| f^{\mathrm{model}}(x_k) - f^{\mathrm{meas}}_k \right|`,
    where: [
      { sym: "\\mathrm{AAD}", means: "the average absolute deviation of one "
        + "model curve against the measured points", unit: "K or -" },
      { sym: "N", means: "the number of measured points inside the model "
        + "curve’s scanned range" },
      { sym: "k", means: "the index of a measured point" },
      { sym: "x_k", means: "the measured liquid composition of point k" },
      { sym: "f^{\\mathrm{model}}", means: "the model curve (T_bubble or "
        + "y_ethanol), interpolated onto x_k", unit: "K or -" },
      { sym: "f^{\\mathrm{meas}}_k", means: "the measured value at point k",
        unit: "K or -" },
    ],
  },
  {
    n: 11,
    title: "Selection of a model",
    body: "A separation computed with a mixture model is as reliable as "
      + "the model is on that system at those conditions.  The five items "
      + "below establish this for a given result; each is answered from "
      + "the run's own report of the models and pair records it read.",
  },
];

/** The limits of the chapter, each titled by the quantity or assumption. */
export const FOUR_WAYS_LIMITS: readonly LessonLimit[] = [
  {
    id: "one-system",
    title: "One binary at one pressure",
    body: "Every deviation of the chapter is for ethanol and water at "
      + "101.325 kPa.  The order of the models on this pair is a "
      + "measurement on this pair; it carries to another system only as a "
      + "question to be asked there.",
  },
  {
    id: "ideal-vapour",
    title: "Ideal-gas vapour",
    body: "The four curves and the activity coefficients of the "
      + "consistency test are evaluated with an ideal-gas vapour and with "
      + "the Poynting factor omitted.  The frame is common to the models "
      + "and to the regression of the NRTL record, so it cancels in the "
      + "comparison; at higher pressure, or with a vapour that associates, "
      + "it ceases to be adequate.",
  },
  {
    id: "wilson-source",
    title: "Source of the Wilson constants",
    body: "The Wilson record is the case's own, of unstated source.  Its "
      + "deviation shows what the equation does with those two constants; "
      + "it is weaker evidence about the Wilson equation than a regression "
      + "of documented data would be.",
  },
  {
    id: "curve-grid",
    title: "Grid of the model curves",
    body: "Each model curve is 51 points, 0.02 apart in mole fraction, "
      + "interpolated linearly between them.  The azeotrope read from a "
      + "curve in Example 2 is a grid point, resolved to that spacing.",
  },
  {
    id: "recorded-runs",
    title: "Recorded examples",
    body: "Examples 4 and 5 quote two other cases from their recorded "
      + "outputs, each with its case and commit; they stay fixed while the "
      + "figure and the table are computed in the browser.",
  },
  {
    id: "consistency-scope",
    title: "Scope of the area test",
    body: "The area test is a necessary condition.  A set that passes can "
      + "still carry compensating errors in temperature and composition, "
      + "and the constants 150 and 10 are empirical.",
  },
];

/** The chapter's problems.  Each is answered by the chapter's own text; the
 *  ids are those of the earlier page. */
export const FOUR_WAYS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "one-question", steps: [11],
    q: "By which property does the chapter order the mixture models?",
    options: [
      "The number of adjustable constants",
      "The information each requires about the pair before it is evaluated",
      "The computing time of one evaluation",
      "The year of publication",
    ],
    correct: 1,
    feedback: "The order is one of required information: the pure-component vapour pressures alone, measurements of the pair, the groups of the molecules, the surface-charge distribution, or pure-component molecular constants with an association scheme.  The number of constants, the computing time and the date fix none of these.",
  },
  {
    id: "ideal-floor", steps: [3, 9],
    q: "Which information does the ideal solution (γ = 1) use, and which feature of ethanol and water lies outside it?",
    options: [
      "The vapour pressure of each pure component; the minimum-boiling azeotrope, which requires γ > 1",
      "The measured data of the pair; the vapour phase",
      "The groups of the molecules; the liquid phase",
      "Neither vapour pressures nor pair data; the pure boiling points",
    ],
    correct: 0,
    feedback: "The ideal solution uses the two vapour pressures only.  Its bubble curve at fixed pressure is monotone between the pure boiling points, and the azeotropic condition γ_1 P_1^sat = γ_2 P_2^sat is met with γ = 1 only where the vapour pressures cross.",
    origins: ["engine"],
  },
  {
    id: "fit-scope", steps: [5],
    q: "On measured points at 101 kPa the catalogue NRTL record gives an average absolute deviation of 0.071 K in bubble temperature; constants of the same equation regressed on three isobars under vacuum give 0.390 K on those points.  What follows?",
    options: [
      "The NRTL equation is inferior to UNIFAC",
      "The points at 101 kPa are in error",
      "Fitted constants hold over the conditions of the data they were regressed on; outside them the same equation extrapolates",
      "A regression should use as few points as possible",
    ],
    correct: 2,
    feedback: "The functional form is the same in both evaluations; the data behind the constants differ.  The result concerns the range of the evidence and gives no ranking of NRTL against another model.",
    origins: ["engine"],
  },
  {
    id: "graded-by", steps: [2, 10],
    q: "Against which data are the four activity models compared, and what is established about the data first?",
    options: [
      "Against the mean of the other three models; nothing is established first",
      "Against twelve measured T-x-y points at 101.325 kPa; the Herington area test is applied to them before any model is compared",
      "Against PC-SAFT, taken as the reference",
      "Against the COSMO-SAC surrogate profiles",
    ],
    correct: 1,
    feedback: "The case carries twelve measured T-x-y points at 101.325 kPa.  The area test is applied first, to the interior points, because a deviation from inconsistent data would measure the data as much as the model.",
    origins: ["engine", "reference"],
  },
  {
    id: "rows-left-out", steps: [7, 8],
    q: "Why are PC-SAFT and COSMO-SAC absent from the table of average absolute deviations?",
    options: [
      "Their deviations are too large to print",
      "They are too slow to evaluate in a browser",
      "They are the NRTL equation under other names",
      "PC-SAFT is an equation of state, compared in a flash of its own; the COSMO-SAC profiles in the public tree are synthetic surrogates, so a deviation would describe the surrogate",
    ],
    correct: 3,
    feedback: "The table is computed for activity models on a common γ-φ frame.  PC-SAFT is compared with NRTL in the flash of Example 5; a deviation computed from synthetic σ-profiles would be a number about those profiles.",
  },
  {
    id: "table-choices", steps: [10],
    q: "The table of deviations is the engine's output, with no arithmetic added by the page.  Is the order of the models in it independent of choices?",
    options: [
      "Yes: a table the page did not compute favours no model",
      "Yes: the engine's values are the same whatever is measured",
      "No: the data set, the properties and the statistic are choices, and others can order the models differently",
      "No: the rows are reordered before they are drawn",
    ],
    correct: 2,
    feedback: "One data set (twelve points at 101.325 kPa), two properties (bubble temperature and vapour mole fraction) and one statistic (the average absolute deviation) were chosen.  The section on the deviation names them.",
  },
  {
    id: "pcsaft-vs-nrtl", steps: [8],
    q: "At 358.15 K and 101.325 kPa the same feed is flashed with the fitted NRTL pair (K_ethanol = 3.33) and with PC-SAFT at k_ij = 0 (K_ethanol = 11.5).  How is the difference to be read?",
    options: [
      "PC-SAFT is the later model, so its value stands",
      "As the cost, on a polar azeotropic pair, of predicting the mixture from pure-component constants alone; neither value is a measurement",
      "NRTL is in error because its K-value is the lower",
      "The mean of the two K-values is the best estimate",
    ],
    correct: 1,
    feedback: "The vapour fractions differ accordingly, 0.446 against 0.649.  Both are model values.  The NRTL pair was regressed on measurements of this binary; PC-SAFT with k_ij = 0 predicts it from the pure components.  The equation of state is the tool where one model must supply both phases and the density, at high pressure, or where the pair was never measured.",
    origins: ["engine"],
  },
];
