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
  The chapter "Validity of fitted activity-coefficient models" (tool
  fitted-model-limits, C535 handbook form), as DATA.

  WHAT THE READER DOES, in one sentence: an engineer holding an activity model
  with regressed parameters looks up which uses its data support, and by which
  test or relation each use is judged.

  ONE SECTION PER QUANTITY OR METHOD, each with the relation as the engine
  evaluates it and a worked example beside it (the examples are drawn by
  FittedModelLimitsTool.tsx):
    1. Fitted parameters and their data: NRTL as src/thermo/activityCoefficient/
       NRTL.cpp evaluates it, and the window a pair record declares.
    2. Thermodynamic consistency of measured data: the Gibbs-Duhem equation as
       src/propertyOps/VleConsistency.cpp applies it to a measured set.
    3. Extrapolation in composition: the infinite-dilution limit.
    4. Extrapolation in temperature: the Gibbs-Helmholtz relation.
    5. From binary pairs to a ternary: pair additivity and the ternary term of
       the extended NRTL.
    6. Liquid-liquid partition from vapour-liquid parameters.
    7. Ternary terms and the spread of the measurements: the shipped set of
       ethanol / water / benzene and the fit behind it.

  NO NUMBER IS TYPED HERE.  The examples read
  gui/src/case/fittedModelLimitsRecorded.json (its `engine` block written by
  bin/curate/c551_fitted_model_limits_table.py with the case and the engine
  commit of each run; its `measurement` block the architect's note on the fit)
  and two live runs of shipped cases.

  ENGINE CLAIMS name the file; tests/fittedModelLimits.test.ts holds each to
  the text of that file.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The chapter's opening paragraph: its summary. */
export const FITTED_LIMITS_OPENING =
  "The parameters of an activity-coefficient model are regressed to a set of measurements. Inside "
  + "that set (the same components, the same kind of equilibrium, compositions and temperatures between "
  + "the fitted points) the model interpolates and its error is close to the residual of the regression; "
  + "outside it the regression gives no bound. This chapter gives the test and the relations by which a "
  + "use is judged: the Gibbs-Duhem test of the measured data, the validity window a pair record "
  + "declares, the infinite-dilution limit \\(\\gamma_i^{\\infty}\\), the Gibbs-Helmholtz relation "
  + "\\(\\partial\\ln\\gamma_i/\\partial T = -\\bar h_i^{E}/(R\\,T^{2})\\) for a change of temperature, "
  + "pair additivity in a ternary, and the liquid-liquid partition "
  + "\\(D = \\gamma^{\\mathrm{aq}}/\\gamma^{\\mathrm{org}}\\), the use most sensitive to all of them. The "
  + "worked system is ethanol, water and benzene at 298.15 K; compositions are mole fractions. The figure "
  + "compares the partition of ethanol between the two liquids as measured, as the engine computes it "
  + "from three pairs each regressed to its own binary, and as it computes it from the shipped set that "
  + "adds ternary terms regressed to the tie lines.";

export const FITTED_LIMITS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Fitted parameters and their data",
    body: "The {@nrtl|NRTL} model gives the molar excess Gibbs energy of a liquid from one pair of interaction "
      + "terms per pair of components. The engine evaluates it in "
      + "src/thermo/activityCoefficient/NRTL.cpp in the form below: \\(\\tau_{ij}\\) is linear in "
      + "\\(1/T\\), so a pair carries \\(a_{ij}\\), \\(a_{ji}\\) (pure numbers), \\(b_{ij}\\), "
      + "\\(b_{ji}\\) (K) and one non-randomness factor \\(\\alpha_{ij} = \\alpha_{ji}\\), and the "
      + "{@activity-coefficient|activity coefficient} is the mole-number derivative of the excess Gibbs energy. The five numbers "
      + "are regressed to measurements: bubble temperatures, vapour compositions, excess enthalpies, the "
      + "two liquids of a split. The relation is defined at every composition and temperature and "
      + "returns a value at each; what the regression supports is narrower, and a pair record states it "
      + "in two places: the `method` line of its provenance (the kind of measurement regressed) and "
      + "its `validity` block (the temperature and pressure span of the fitted points). A use is "
      + "inside the data when the pair, the kind of equilibrium, the composition range and the "
      + "temperature all fall within what was regressed. It leaves the data in one of four ways, "
      + "treated in the sections that follow in order of increasing risk: another composition, another "
      + "temperature, a third component, another kind of equilibrium.",
    formula: String.raw`\tau_{ij} = a_{ij} + \frac{b_{ij}}{T}
\qquad
G_{ij} = \exp\!\left(-\alpha_{ij}\,\tau_{ij}\right)
\qquad
\frac{g^{E}}{R\,T} = \sum_i x_i\,\frac{\sum_j \tau_{ji}\,G_{ji}\,x_j}{\sum_k G_{ki}\,x_k}
\qquad
\ln\gamma_i = \frac{\partial\,(n\,g^{E}/R\,T)}{\partial n_i}`,
    where: [
      { sym: "\\tau_{ij}", means: "dimensionless interaction term of the ordered pair i, j" },
      { sym: "a_{ij}", means: "temperature-independent part of the interaction term" },
      { sym: "b_{ij}", means: "coefficient of the 1/T part of the interaction term", unit: "K" },
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "G_{ij}", means: "local-composition weight of the ordered pair i, j" },
      { sym: "\\alpha_{ij}", means: "non-randomness factor of the pair, the same for i, j and j, i" },
      { sym: "g^{E}", means: "molar excess Gibbs energy of the liquid", unit: "J/mol" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
      { sym: "x_i", means: "liquid mole fraction of component i" },
      { sym: "\\tau_{ji}", means: "interaction term of the ordered pair j, i" },
      { sym: "G_{ji}", means: "local-composition weight of the ordered pair j, i" },
      { sym: "x_{j}", means: "liquid mole fraction of component j, the index of the inner sum" },
      { sym: "G_{ki}", means: "local-composition weight of the ordered pair k, i" },
      { sym: "x_{k}", means: "liquid mole fraction of component k, the index of the normalising sum" },
      { sym: "\\gamma_i", means: "activity coefficient of component i" },
      { sym: "n", means: "total amount of liquid", unit: "mol" },
      { sym: "n_i", means: "amount of component i in the liquid", unit: "mol" },
    ],
    note: "A predictive model (group contributions, a surface-charge model) is bounded in the same way, "
      + "with the database it was built on in the place of the fitted set.",
  },
  {
    n: 2,
    title: "Thermodynamic consistency of measured data",
    body: "In a binary liquid at constant temperature and pressure the two activity coefficients are "
      + "tied by the Gibbs-Duhem equation. A vapour-liquid set that reports the liquid composition, the "
      + "temperature and the vapour composition at a known pressure is therefore over-determined, and "
      + "the surplus is a test of the measurements that uses no model. The engine's vleConsistency "
      + "operation (src/propertyOps/VleConsistency.cpp) applies it as follows. Each measured point "
      + "gives the two activity coefficients by modified {@raoult-law|Raoult's law}, with the {@vapour-pressure|vapour pressure} of each "
      + "pure component from the thermodynamic package; the pure ends are skipped. The area test "
      + "integrates \\(\\ln(\\gamma_1/\\gamma_2)\\) over composition by the trapezoidal rule between "
      + "the first and the last measured interior point, and reports the net area as a percentage D of "
      + "the total. For a set at constant pressure it computes the allowance J from the lowest and the "
      + "highest temperature of the set, and the set passes when \\(|D - J| < 10\\). The point test "
      + "evaluates the left-hand side of the Gibbs-Duhem equation at each interior point with central "
      + "differences over its two neighbours. The activity coefficients the operation reports as "
      + "infinite-dilution values are those of the most dilute measured point at each end. The textbook "
      + "forms differ in three places. The area integral of Redlich and Kister, and of Herington, runs "
      + "from \\(x_1 = 0\\) to 1, which requires extrapolating the measured curve to both pure ends; "
      + "the engine integrates the measured span only. The rigorous activity coefficient carries the "
      + "vapour-phase {@fugacity|fugacity} coefficients and the {@poynting-factor|Poynting factor}, which modified Raoult's law sets "
      + "to one. And the Gibbs-Duhem equation at constant pressure has a term in the heat of mixing and "
      + "the slope of temperature with composition, which the isothermal point form omits (the header "
      + "VleConsistency.H states this); the allowance J of the area test stands for that term. A set "
      + "that fails is not corrected by a regression: the parameters absorb the inconsistency and "
      + "every later use carries it. A curve computed from a model satisfies the equation identically, "
      + "because both activity coefficients are derivatives of one excess Gibbs energy; the test has "
      + "content for measured points only.",
    formula: String.raw`\gamma_i = \frac{y_i\,P}{x_i\,P_i^{\mathrm{sat}}(T)}
\qquad
x_1\,\frac{d\ln\gamma_1}{dx_1} + x_2\,\frac{d\ln\gamma_2}{dx_1} = 0
\qquad
D = 100\,\frac{\left|\int \ln(\gamma_1/\gamma_2)\,dx_1\right|}{\int \left|\ln(\gamma_1/\gamma_2)\right|dx_1}
\qquad
J = 150\,\frac{T_{\max}-T_{\min}}{T_{\min}}`,
    where: [
      { sym: "y_i", means: "measured vapour mole fraction of component i" },
      { sym: "P", means: "pressure of the measured set", unit: "Pa" },
      { sym: "P_i^{\\mathrm{sat}}", means: "vapour pressure of pure component i at the temperature of the point", unit: "Pa" },
      { sym: "x_1", means: "liquid mole fraction of component 1" },
      { sym: "d", means: "an infinitesimal change (the differential), at constant temperature and pressure" },
      { sym: "x_2", means: "liquid mole fraction of component 2, 1 - x_1" },
      { sym: "\\gamma_1", means: "activity coefficient of component 1, computed from the measured point" },
      { sym: "\\gamma_2", means: "activity coefficient of component 2, computed from the measured point" },
      { sym: "D", means: "net area of ln(gamma_1 / gamma_2) over the measured span of composition, as a percentage of the total area", unit: "%" },
      { sym: "J", means: "allowance for the temperature range of a constant-pressure set", unit: "%" },
      { sym: "T_{\\max}", means: "highest temperature in the measured set", unit: "K" },
      { sym: "T_{\\min}", means: "lowest temperature in the measured set", unit: "K" },
    ],
    note: "A stricter test regresses the liquid model to the pressures, predicts the vapour composition "
      + "and judges the residual of y; it is described by Van Ness, Byer and Gibbs.",
    leadsTo: {
      tool: "database-to-parameters",
      toolLabel: "Binary parameters from measured data",
      stepTitle: "Grade of a regression",
      body: "The regression of a pair to a consistent set, and its grade.",
    },
  },
  {
    n: 3,
    title: "Extrapolation in composition",
    body: "At a temperature inside the window, a composition outside the fitted range is the mildest "
      + "extrapolation, and the dilute ends are the usual case. The infinite-dilution activity "
      + "coefficient \\(\\gamma_i^{\\infty}\\) is the limit of \\(\\gamma_i\\) as \\(x_i\\) goes to "
      + "zero; for a binary the NRTL relation of the first section gives it in closed form, below. It "
      + "is the quantity that sets the {@relative-volatility|relative volatility} in the last percent of a separation and the "
      + "partition of a solute between two liquids. A regression to bubble points determines it "
      + "weakly: in the bubble pressure of a binary, written below with an ideal vapour as the pair "
      + "records of the catalogue are regressed, the term of component 1 is "
      + "\\(x_1\\gamma_1 P_1^{\\mathrm{sat}}\\), which goes to zero with \\(x_1\\) whatever the value "
      + "of \\(\\gamma_1\\). A relative error in \\(\\gamma_1^{\\infty}\\) therefore enters the bubble "
      + "pressure multiplied by the small fraction of the pressure that component 1 carries. A "
      + "measurement of the dilute end itself (an ebulliometric or gas-stripping value of "
      + "\\(\\gamma^{\\infty}\\), a partition coefficient) regressed together with the bubble points "
      + "determines it directly.",
    formula: String.raw`\gamma_i^{\infty} = \lim_{x_i \to 0}\gamma_i
\qquad
\ln\gamma_1^{\infty} = \tau_{21} + \tau_{12}\,G_{12}
\qquad
P = x_1\,\gamma_1\,P_1^{\mathrm{sat}} + x_2\,\gamma_2\,P_2^{\mathrm{sat}}`,
    where: [
      { sym: "\\gamma_i^{\\infty}", means: "activity coefficient of component i at infinite dilution" },
      { sym: "\\gamma_1^{\\infty}", means: "activity coefficient of component 1 at infinite dilution in component 2" },
      { sym: "\\tau_{21}", means: "interaction term of the ordered pair 2, 1" },
      { sym: "\\tau_{12}", means: "interaction term of the ordered pair 1, 2" },
      { sym: "G_{12}", means: "local-composition weight of the ordered pair 1, 2" },
      { sym: "P_1^{\\mathrm{sat}}", means: "vapour pressure of pure component 1", unit: "Pa" },
      { sym: "P_2^{\\mathrm{sat}}", means: "vapour pressure of pure component 2", unit: "Pa" },
    ],
  },
  {
    n: 4,
    title: "Extrapolation in temperature",
    body: "The change of an activity coefficient with temperature at constant pressure and composition "
      + "is fixed by the partial molar excess enthalpy, the component's share of the heat of mixing: "
      + "the Gibbs-Helmholtz relation below. Integrated between two temperatures with the excess "
      + "enthalpy taken constant it gives the second form, which the example uses. In the engine's "
      + "NRTL the whole temperature dependence of a pair is the \\(b_{ij}/T\\) part of \\(\\tau_{ij}\\), "
      + "so the regression assigns a heat of mixing whether or not one was measured. A pair regressed "
      + "to one isobar of bubble points saw the temperature span of that isobar and no calorimetric "
      + "data: its \\(b_{ij}\\) reproduce the magnitude of \\(\\tau_{ij}\\) inside the span, and the "
      + "slope they imply outside it is an assumption of the model form. A pair regressed to bubble "
      + "points together with measured excess enthalpies has that slope determined by data, within the "
      + "temperature range of the calorimetry.",
    formula: String.raw`\left(\frac{\partial \ln\gamma_i}{\partial T}\right)_{P,x} = -\,\frac{\bar h_i^{E}}{R\,T^{2}}
\qquad
\bar h_i^{E} \approx R\,\frac{\ln\!\left[\gamma_i(T_1)/\gamma_i(T_2)\right]}{1/T_1 - 1/T_2}`,
    where: [
      { sym: "P", means: "pressure, held constant", unit: "Pa" },
      { sym: "x", means: "liquid composition, held constant" },
      { sym: "\\bar h_i^{E}", means: "partial molar excess enthalpy of component i", unit: "J/mol" },
      { sym: "T_1", means: "lower of the two temperatures", unit: "K" },
      { sym: "T_2", means: "higher of the two temperatures", unit: "K" },
    ],
  },
  {
    n: 5,
    title: "From binary pairs to a ternary",
    body: "The excess Gibbs energy of the first section, written for three components, contains only "
      + "pair terms: a ternary is assembled from its three binaries on the assumption that the "
      + "interaction of two components is the same whatever the third. For vapour-liquid equilibrium "
      + "of mixtures of moderate non-ideality this assumption is usually adequate; for a liquid-liquid "
      + "region of a ternary it often is not, and the plait point and the slopes of the tie lines are "
      + "the first to show it. The engine also evaluates an extended form (NRTL.cpp, when a case "
      + "carries a `ternaryTerms` list): each interaction term gains a part linear in the mole "
      + "fraction of the third component, with one energy \\(\\Delta g_{ijk}\\) per ordered triple, "
      + "below. On a binary edge the third mole fraction is zero and the pair is evaluated unchanged; "
      + "in the excess Gibbs energy the added part carries the product of the three mole fractions, so "
      + "its effect on the activity coefficient of a trace solute in a nearly pure solvent is of the "
      + "order of the mole fraction of the remaining component. A ternary term is regressed to "
      + "ternary data and belongs to that ternary: it is carried by the case, outside the catalogue "
      + "of pair records, and it gives no information on a fourth component. With ternary terms present the "
      + "engine takes the composition and temperature derivatives of \\(\\ln\\gamma\\) by finite "
      + "differences; the analytic derivatives in NRTL.cpp are those of the pair form.",
    formula: String.raw`\tau_{ij}^{\mathrm{ext}} = a_{ij} + \frac{b_{ij}}{T} + \frac{1}{R\,T}\sum_{k} x_k\,\Delta g_{ijk}`,
    where: [
      { sym: "\\tau_{ij}^{\\mathrm{ext}}", means: "interaction term of the extended NRTL, used in the place of tau_ij in the relations of the first section" },
      { sym: "\\Delta g_{ijk}", means: "ternary energy of the ordered pair i, j with third component k", unit: "J/mol" },
    ],
  },
  {
    n: 6,
    title: "Liquid-liquid partition from vapour-liquid parameters",
    body: "A solute distributed between two liquids at equilibrium has the same activity in both, so "
      + "its partition D, the ratio of its mole fractions in the two liquids, is the inverse ratio of "
      + "its activity coefficients. Where the two solvents are nearly immiscible and the solute is "
      + "dilute, each liquid is nearly one pure solvent and D tends to the ratio of two "
      + "infinite-dilution activity coefficients, each a property of one solute-solvent binary. The "
      + "partition is therefore the quantity of the composition section taken twice and divided: the "
      + "relative errors of the two \\(\\gamma^{\\infty}\\) enter D in full, where in a bubble "
      + "pressure they enter multiplied by a vanishing mole fraction. Parameters regressed to "
      + "vapour-liquid data may reproduce their bubble points within a few tenths of a kelvin and give "
      + "a partition in error by tens of percent; both results follow from the same parameters. For "
      + "ethanol between water and benzene D is taken as the mole fraction of ethanol in the "
      + "benzene-rich liquid over that in the water-rich liquid.",
    formula: String.raw`D = \frac{x^{\mathrm{org}}}{x^{\mathrm{aq}}} = \frac{\gamma^{\mathrm{aq}}}{\gamma^{\mathrm{org}}}
\;\xrightarrow{\;x \to 0\;}\;
\frac{\gamma^{\infty}_{\mathrm{in\ water}}}{\gamma^{\infty}_{\mathrm{in\ benzene}}}`,
    where: [
      { sym: "D", means: "partition of ethanol: its mole fraction in the benzene-rich liquid over that in the water-rich liquid" },
      { sym: "x^{\\mathrm{org}}", means: "mole fraction of ethanol in the benzene-rich liquid" },
      { sym: "x^{\\mathrm{aq}}", means: "mole fraction of ethanol in the water-rich liquid" },
      { sym: "\\gamma^{\\mathrm{aq}}", means: "activity coefficient of ethanol in the water-rich liquid" },
      { sym: "\\gamma^{\\mathrm{org}}", means: "activity coefficient of ethanol in the benzene-rich liquid" },
      { sym: "\\gamma^{\\infty}_{\\mathrm{in\\ water}}", means: "activity coefficient of ethanol at infinite dilution in water" },
      { sym: "\\gamma^{\\infty}_{\\mathrm{in\\ benzene}}", means: "activity coefficient of ethanol at infinite dilution in benzene" },
      { sym: "x", means: "mole fraction of ethanol, going to zero in both liquids" },
    ],
    derivation: [
      { step: "Equilibrium of ethanol between the two liquids: equal activities.",
        eq: String.raw`x^{\mathrm{aq}}\gamma^{\mathrm{aq}} = x^{\mathrm{org}}\gamma^{\mathrm{org}}` },
      { step: "Divide: the partition is the inverse ratio of the activity coefficients.",
        eq: String.raw`D = x^{\mathrm{org}}/x^{\mathrm{aq}} = \gamma^{\mathrm{aq}}/\gamma^{\mathrm{org}}` },
      { step: "Dilute end: each liquid is nearly one pure solvent, so each coefficient is the infinite-dilution value in that solvent, a property of the ethanol-solvent binary alone." },
    ],
  },
  {
    n: 7,
    title: "Ternary terms and the spread of the measurements",
    body: "The shipped set of ethanol, water and benzene is the extended NRTL of the ternary section: "
      + "the ethanol-water pair as the catalogue holds it, a second parameter set of the "
      + "ethanol-benzene and benzene-water records named `ternaryEWB`, and six ternary energies "
      + "carried by the case props/scan/nrtl_ternary_ethanol_water_benzene. Its header and the two "
      + "pair records give its origin: a least-squares regression made outside the engine to the tie "
      + "lines at 298.15 K of Bancroft and Hubard, to the mutual solubility of benzene and water and "
      + "to bubble temperatures of ethanol and benzene, with the tie lines of Varteressian and {@fenske-equation|Fenske} "
      + "held out to judge it. The engine evaluates the set; it did not regress it. Three results "
      + "bound what the added parameters achieve. On the fitted tie lines the error band of the "
      + "partition of ethanol narrows severalfold against pairs alone; the examples give both bands. "
      + "The bubble "
      + "temperatures of ethanol and benzene worsen, because the ethanol-benzene set now serves the "
      + "liquid split as well; the non-randomness factor of that pair trades one against the other, "
      + "and its lower values produce a third liquid that no measurement shows. And on the held-out "
      + "tie lines the error at the dilute end stays near the difference between the two laboratories "
      + "themselves: two independent measurements of the same partition that differ by a fifth to a "
      + "quarter bound the accuracy that can be claimed for any model of the system, whichever set it "
      + "was regressed to.",
    note: "The ternary terms return the tie lines of this ternary at 298.15 K to the fitted data. The "
      + "width of the two-liquid region at another temperature remains an extrapolation of the set.",
  },
];

export const FITTED_LIMITS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "test-data-not-model", steps: [2],
    q: "The Gibbs-Duhem area test is applied to a T-x-y curve generated by a fitted NRTL pair, and it passes. What has been shown?",
    options: [
      "That the measured data are consistent",
      "Nothing about the data: a model's activity coefficients come from one excess Gibbs energy and satisfy the equation identically",
      "That the NRTL parameters are the best possible",
      "That the vapour phase is ideal",
    ],
    correct: 1,
    feedback: "The test has content only for measured points, where the two activity coefficients "
      + "were obtained independently. A model curve passes whatever its parameters.",
  },
  {
    id: "temperature-slope", steps: [4],
    q: "A pair was fitted to bubble points on one isobar spanning nine kelvin and is used forty kelvin colder. Which measurement, fitted with the bubble points, would have determined the extrapolation?",
    options: [
      "More bubble points on the same isobar",
      "The heat of mixing, because the partial excess enthalpy is the temperature slope of ln gamma",
      "The liquid density",
      "The vapour pressure of each pure component at the lower temperature",
    ],
    correct: 1,
    feedback: "The Gibbs-Helmholtz relation makes the temperature slope of ln gamma the partial excess "
      + "enthalpy over R T squared. Fitted to bubble points alone, the b / T term carries a slope "
      + "that no measurement determined.",
  },
  {
    id: "dilute-partition", steps: [6],
    q: "Ethanol is dilute in both a water-rich and a benzene-rich liquid. Which parameters set its partition between them?",
    options: [
      "The benzene-water pair, because those two form the split",
      "The ethanol-water and ethanol-benzene pairs, each through its infinite-dilution activity coefficient of ethanol",
      "The ternary terms",
      "The vapour pressures of the three components",
    ],
    correct: 1,
    feedback: "D tends to the infinite-dilution activity coefficient of ethanol in water over that in "
      + "benzene: one number from each ethanol binary. The benzene-water pair sets how little the "
      + "solvents mix, and the effect of a ternary term on a trace solute is of the order of the "
      + "mole fraction of the remaining component.",
  },
  {
    id: "data-floor", steps: [7],
    q: "Tie lines from two laboratories give partitions of the same solute that differ by about a quarter at the dilute end. A model reproduces one set within a tenth. What may be claimed?",
    options: [
      "The model is accurate to a tenth",
      "The model agrees with that set to a tenth; for the system, the accuracy claimed is bounded by the spread of the data",
      "The second laboratory is wrong",
      "The model needs more parameters",
    ],
    correct: 1,
    feedback: "The disagreement of independent measurements bounds what can be claimed. A regression "
      + "tighter than that spread reproduces one laboratory.",
  },
  {
    id: "ladder-order", steps: [3, 4, 5, 6],
    q: "Which use is furthest from the data of a pair fitted to vapour-liquid equilibrium of a binary at one atmosphere?",
    options: [
      "A bubble point of that binary between two fitted compositions",
      "A bubble point of that binary ten kelvin above the fitted span",
      "A liquid-liquid tie line of a ternary that contains the pair, forty kelvin colder",
      "A vapour composition of that binary at a fitted point",
    ],
    correct: 2,
    feedback: "It leaves the data in every way at once: another temperature, a third component, and "
      + "another kind of equilibrium, which depends on the dilute ends that the regression determined "
      + "least.",
  },
];

export const FITTED_LIMITS_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "not-a-shipped-case",
    title: "Ternary regression made outside the engine",
    body: "The shipped set was regressed outside the engine (the case's README names the script) and "
      + "the engine evaluates it: the tie-line example is an engine run of the shipped case. The table "
      + "of the other values of the non-randomness factor, the search for a third liquid and the "
      + "plait point of the fit are the architect's note of 2026-11-30, transcribed with its sources "
      + "into gui/src/case/fittedModelLimitsRecorded.json; the page shows them as a reference and "
      + "runs only the value that was kept.",
  },
  {
    id: "recorded-engine-runs",
    title: "Recorded and live engine runs",
    body: "The consistency test and the five tie-line flashes are run by the engine when the page "
      + "opens, on the shipped cases unchanged; until a run finishes the stored result of the same "
      + "case is shown, and the origin mark says which is on screen. The activity coefficients at a "
      + "mole fraction of 0.001 and the liquid-liquid scan on the catalogue pairs are stored runs of "
      + "scratch copies of shipped cases with the model replaced, written by "
      + "bin/curate/c551_fitted_model_limits_table.py with the engine commit.",
  },
  {
    id: "point-test-form",
    title: "Isothermal point test on isobaric data",
    body: "The slope residual the engine prints omits the heat-of-mixing term of an isobaric set, so "
      + "on such data it is an indication and the area test with its allowance J is the verdict.",
  },
  {
    id: "ideal-vapour",
    title: "Ideal vapour in the consistency test",
    body: "The activity coefficients of the test are computed by modified Raoult's law. At "
      + "atmospheric pressure, for components that do not associate in the vapour, the "
      + "fugacity-coefficient ratio and the Poynting factor are close to one; a set at high pressure, "
      + "or one with a carboxylic acid, needs them.",
  },
  {
    id: "area-between-end-points",
    title: "Area over the measured span",
    body: "The engine integrates between the first and the last measured interior point by the "
      + "trapezoidal rule. A set that stops far from the pure ends leaves part of the integral of the "
      + "textbook test outside the sum, and D is then the net area of the measured span only.",
  },
  {
    id: "one-system",
    title: "One mixture at one temperature",
    body: "The order of the four extrapolations is general; the numbers are those of one ternary at "
      + "298.15 K. The cost of each extrapolation in another system is found by measurement there.",
  },
  {
    id: "bancroft-identity",
    title: "Identity of the 1942 reference",
    body: "The architect's note names the fitted tie lines by their authors "
      + "only. The reference listed below is the paper of those two authors on "
      + "this subject that Crossref holds; the note itself was not read against "
      + "its pages.",
  },
];
