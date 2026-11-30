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
  The "What a fitted model knows, and where it stops" lesson, as DATA.

  THE TASK, in one sentence: I have an activity model whose parameters were
  fitted to measurements; for which questions may I trust its answer, and
  how do I tell before the plant does?

  THE ARGUMENT, in five steps.
    1. A fitted model is a summary of the data it was fitted to.  It answers
       well INSIDE those data and less well the further the question is from
       them; the distance has four rungs.
    2. THE DATA FIRST.  The Gibbs-Duhem equation ties the two activity
       coefficients of a binary, so a measured set can be tested against it
       before anything is fitted.  The ENGINE runs that test on the measured
       ethanol / water set a shipped case carries.
    3. THE LADDER: inside the data, then in composition, then in temperature
       (the excess enthalpy is the slope), then from binaries to a ternary.
       The catalogue's three pairs for the worked example, each with the
       window its record declares.
    4. A CHANGE OF KIND: parameters fitted to vapour-liquid data asked for a
       liquid-liquid split.  The dilute partition of ethanol between water and
       benzene is a ratio of two trace activity coefficients, each a property
       of ONE binary; the engine evaluates both.
    5. THE WORKED EXAMPLE: a ternary fit of ethanol / water / benzene made
       outside the engine by the architect.  Pairs alone, then ternary terms,
       against two measured sets, one fitted and one held out.

  NO NUMBER IS TYPED HERE.  The cards read
  gui/src/case/fittedModelLimitsRecorded.json: its `engine` block is written
  by bin/curate/c551_fitted_model_limits_table.py, its `measurement` block is
  the architect's fit transcribed with its sources.

  ENGINE CLAIMS carry the file and line they were read at, and
  tests/fittedModelLimits.test.ts holds each to the text it claims.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const FITTED_LIMITS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A fitted model is a summary of its data",
    body: "An activity model such as NRTL has a few parameters per pair of "
      + "components, and they are chosen so that the model reproduces a set of "
      + "measurements: bubble temperatures, vapour compositions, the two liquids "
      + "of a split. In the engine the pair enters as tau = a + b / T "
      + "(NRTL.cpp:114), so a binary carries four numbers and a non-randomness "
      + "factor. Once fitted, the model answers any question put to it, at any "
      + "composition and any temperature, with the same confidence in its "
      + "printout. The confidence the answer deserves is another matter, and it "
      + "depends on one thing: how far the question is from the measurements the "
      + "parameters were fitted to. Inside them the model interpolates, and its "
      + "error is close to the residual of the fit. Outside them it extrapolates, "
      + "and nothing in the fit says how well. This page orders the ways of "
      + "leaving the data from the safest to the riskiest, shows what the engine "
      + "can say about each, and ends with one mixture, ethanol, water and "
      + "benzene, where every rung is climbed and the cost of each is a number.",
    note: "The page is about models with fitted parameters. A predictive model "
      + "(group contributions, a surface-charge model) has the same ladder, with "
      + "the database it was built on in the place of the fitted set.",
  },
  {
    n: 2,
    title: "First test the data: the Gibbs-Duhem equation",
    body: "Before asking how far a model reaches, ask whether the data deserve a "
      + "model at all. In a binary liquid at fixed temperature and pressure the "
      + "two activity coefficients are not independent: the Gibbs-Duhem equation "
      + "ties the slope of one to the slope of the other, so when one rises the "
      + "other must fall in a fixed proportion. A measured vapour-liquid set "
      + "that gives the liquid composition, the temperature and the vapour "
      + "composition is therefore over-determined, and the surplus is a test. "
      + "The engine's vleConsistency operation makes it without any model: it "
      + "computes each activity coefficient straight from a measured point, "
      + "gamma = y P / (x Psat), with the vapour pressure of the pure component "
      + "(VleConsistency.cpp:134-135), then evaluates the left-hand side of the "
      + "equation at each interior point from the neighbours on either side "
      + "(VleConsistency.cpp:177) and integrates ln(gamma_1 / gamma_2) over "
      + "composition, the area test: the net area as a percentage D of the total "
      + "(VleConsistency.cpp:154), set against an allowance J for the "
      + "temperature range of an isobaric set (VleConsistency.cpp:155), and "
      + "passed when the two differ by less than ten (VleConsistency.cpp:156). "
      + "The card below is that operation run on the measured ethanol / water "
      + "set of a shipped case. A set that fails is not repaired by a fit: the "
      + "fit averages the inconsistency into its parameters, and every later "
      + "use inherits it. A fitted model, by contrast, satisfies the equation by "
      + "construction, because its activity coefficients are derivatives of one "
      + "excess Gibbs energy; testing a model curve this way proves nothing.",
    formula: String.raw`x_1\,\frac{d\ln\gamma_1}{dx_1} + x_2\,\frac{d\ln\gamma_2}{dx_1} = 0
\qquad
D = 100\,\frac{\left|\int_0^1 \ln(\gamma_1/\gamma_2)\,dx_1\right|}{\int_0^1 \left|\ln(\gamma_1/\gamma_2)\right|dx_1}
\qquad
J = 150\,\frac{T_{\max}-T_{\min}}{T_{\min}}`,
    where: [
      { sym: "x_1", means: "liquid mole fraction of component 1" },
      { sym: "d", means: "an infinitesimal change (the differential), at constant temperature and pressure" },
      { sym: "x_2", means: "liquid mole fraction of component 2, 1 - x_1" },
      { sym: "\\gamma_1", means: "activity coefficient of component 1, computed from the measured point" },
      { sym: "\\gamma_2", means: "activity coefficient of component 2, computed from the measured point" },
      { sym: "D", means: "net area of ln(gamma_1 / gamma_2) over composition, as a percentage of the total area", unit: "%" },
      { sym: "J", means: "allowance for the temperature range of a constant-pressure set", unit: "%" },
      { sym: "T_{\\max}", means: "highest temperature in the measured set", unit: "K" },
      { sym: "T_{\\min}", means: "lowest temperature in the measured set", unit: "K" },
    ],
    note: "The point form the engine evaluates is the constant-temperature one. "
      + "A constant-pressure set adds a term in the heat of mixing and the slope "
      + "of temperature with composition, which the operation's header names as "
      + "a caveat (VleConsistency.H:48-51); the allowance J of the area test "
      + "exists for the same reason.",
    leadsTo: {
      tool: "database-to-parameters",
      toolLabel: "From a database to binary parameters",
      stepTitle: "the fit and its grade",
      body: "Once the data are trusted, that page fits the pair and grades it.",
    },
  },
  {
    n: 3,
    title: "The ladder: four ways of leaving the data, safest first",
    body: "Rung 0, inside the data: the same pair, the same kind of measurement, "
      + "a composition and a temperature between fitted points. The model "
      + "interpolates and the fit's own residual is a fair guide. Rung 1, in "
      + "composition: the same temperature, a composition the data did not "
      + "cover. Dilute ends are the usual case, and they matter most, because "
      + "the activity coefficient of a trace component is the number a "
      + "separation of the last percent depends on, and a fit to mid-range "
      + "points constrains it least. Rung 2, in temperature: the fit window is "
      + "left. How an activity coefficient moves with temperature is fixed by "
      + "the partial excess enthalpy, the heat of mixing; that is the "
      + "Gibbs-Helmholtz equation below. A pair fitted to one isobar of bubble "
      + "points saw a narrow temperature span and no heat of mixing, so its "
      + "b / T term carries a slope the data never measured. Rung 3, from "
      + "binaries to a ternary: the model for three components is assembled "
      + "from three pairs and assumes that nothing happens among three "
      + "molecules that the pairs do not already contain. For vapour-liquid "
      + "equilibrium that assumption usually holds well; for a liquid-liquid "
      + "split it often does not. The card lists the three catalogue pairs of "
      + "the worked example with the window each record declares, and where "
      + "the temperature of the example falls against it.",
    formula: String.raw`\left(\frac{\partial \ln\gamma_i}{\partial T}\right)_{P,x} = -\,\frac{\bar h_i^{E}}{R\,T^{2}}`,
    where: [
      { sym: "\\gamma_i", means: "activity coefficient of component i" },
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "P", means: "pressure, held constant", unit: "Pa" },
      { sym: "x", means: "liquid composition, held constant" },
      { sym: "\\bar h_i^{E}", means: "partial molar excess enthalpy of component i (its share of the heat of mixing)", unit: "J/mol" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
    ],
    note: "The order is a rule of thumb, and a rung can be made safe by data of "
      + "the right kind: a measured heat of mixing fitted together with the "
      + "bubble points pins the temperature slope; a measured trace activity "
      + "coefficient pins the dilute end.",
  },
  {
    n: 4,
    title: "A change of kind: vapour-liquid parameters asked for a liquid split",
    body: "A liquid-liquid split is a harder question than a bubble point, for a "
      + "reason that can be written in one line. Ethanol spread in trace amount "
      + "between a water-rich and a benzene-rich liquid has the same activity in "
      + "both, so its partition D, the ratio of its mole fractions in the two "
      + "liquids, is the inverse ratio of its two activity coefficients. Water "
      + "and benzene hardly mix, so at the dilute end each liquid is almost one "
      + "pure solvent, and D becomes the trace activity coefficient of ethanol "
      + "in water over that in benzene: two numbers, each a property of ONE "
      + "binary at its dilute end. A bubble-point fit determines a vapour "
      + "composition to a few percent with activity coefficients that may be "
      + "off by far more at the dilute end, where the trace component hardly "
      + "weighs in the total pressure; a partition is that dilute-end ratio and "
      + "nothing else, so the same error arrives whole. The card evaluates both "
      + "trace activity coefficients with the engine on the catalogue pairs, "
      + "takes their ratio, and sets it against the engine's own liquid-liquid "
      + "scan of the ternary and against two measured values.",
    formula: String.raw`D = \frac{x^{\mathrm{org}}}{x^{\mathrm{aq}}} = \frac{\gamma^{\mathrm{aq}}}{\gamma^{\mathrm{org}}}
\;\xrightarrow{\;x \to 0\;}\;
\frac{\gamma^{\infty}_{\mathrm{in\ water}}}{\gamma^{\infty}_{\mathrm{in\ benzene}}}`,
    where: [
      { sym: "D", means: "partition of ethanol: its mole fraction in the benzene-rich liquid over that in the water-rich liquid" },
      { sym: "x^{\\mathrm{org}}", means: "mole fraction of ethanol in the benzene-rich liquid" },
      { sym: "x^{\\mathrm{aq}}", means: "mole fraction of ethanol in the water-rich liquid" },
      { sym: "\\gamma^{\\mathrm{aq}}", means: "activity coefficient of ethanol in the water-rich liquid" },
      { sym: "\\gamma^{\\mathrm{org}}", means: "activity coefficient of ethanol in the benzene-rich liquid" },
      { sym: "\\gamma^{\\infty}_{\\mathrm{in\\ water}}", means: "activity coefficient of a trace of ethanol in water" },
      { sym: "\\gamma^{\\infty}_{\\mathrm{in\\ benzene}}", means: "activity coefficient of a trace of ethanol in benzene" },
      { sym: "x", means: "mole fraction of ethanol, going to zero in both liquids" },
    ],
    derivation: [
      { step: "Equilibrium of ethanol between the two liquids: equal activities.",
        eq: String.raw`x^{\mathrm{aq}}\gamma^{\mathrm{aq}} = x^{\mathrm{org}}\gamma^{\mathrm{org}}` },
      { step: "Divide: the partition is the inverse ratio of the activity coefficients.",
        eq: String.raw`D = x^{\mathrm{org}}/x^{\mathrm{aq}} = \gamma^{\mathrm{aq}}/\gamma^{\mathrm{org}}` },
      { step: "Dilute end: each liquid is almost one pure solvent, so each coefficient is the trace value in that solvent, a property of the ethanol-solvent binary alone." },
    ],
    note: "The trace values on the card are read at a mole fraction of one in a "
      + "thousand, not at zero; the scan's grid sets that.",
  },
  {
    n: 5,
    title: "The worked example: ethanol, water and benzene",
    body: "The last card is a fit made by the architect outside the engine and "
      + "recorded with its sources; it is not a shipped case and the page runs "
      + "nothing for it. The ethanol-water pair was held at the catalogue "
      + "record. The ethanol-benzene and benzene-water pairs were refitted, "
      + "four tau coefficients each, to measured tie lines of the ternary, to "
      + "the mutual solubility of benzene and water and to bubble points, "
      + "first with pairs alone and then with ternary "
      + "correction terms added. Two measured sets of tie lines exist: one was "
      + "fitted, the other held out. Read the card in this order. Pairs alone: "
      + "the error band of the ethanol partition. With ternary terms: the band "
      + "on the fitted set and on the held-out set, for each value of the "
      + "ethanol-benzene non-randomness factor that was tried; the bubble "
      + "points worsen as the liquid split improves, and below a certain value "
      + "the model predicts a third liquid that nobody has measured. Then the "
      + "floor: the two measured sets disagree with each other at the dilute "
      + "end, and no model can be held to better than the data's own spread. "
      + "The lesson of the fit is in what the ternary terms do not touch. They "
      + "vanish where one component is a trace, so the dilute tie lines are set "
      + "by the ethanol-benzene binary alone, as step 4 says; what the ternary "
      + "terms buy is that this pair no longer has to bend to serve the "
      + "concentrated tie lines too.",
    note: "A ternary term is a parameter fitted to ternary data. It moves the "
      + "question from rung 3 back to rung 0 for this ternary, and says nothing "
      + "about a fourth component.",
  },
];

export const FITTED_LIMITS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "test-data-not-model", steps: [2],
    q: "A student runs the Gibbs-Duhem area test on a T-x-y curve generated by a fitted NRTL pair and reports that it passes. What has been shown?",
    options: [
      "That the measured data are consistent",
      "Nothing about the data: a model's activity coefficients come from one excess Gibbs energy and satisfy the equation by construction",
      "That the NRTL parameters are the best possible",
      "That the vapour phase is ideal",
    ],
    correct: 1,
    feedback: "The test has content only for MEASURED points, where the two "
      + "activity coefficients were obtained independently. A model curve "
      + "passes whatever its parameters (step 2).",
  },
  {
    id: "temperature-slope", steps: [3],
    q: "A pair was fitted to bubble points on one isobar spanning nine kelvin and is used forty kelvin colder. Which measurement, fitted with the bubble points, would have pinned the extrapolation?",
    options: [
      "More bubble points on the same isobar",
      "The heat of mixing, because the partial excess enthalpy is the temperature slope of ln gamma",
      "The liquid density",
      "The vapour pressure of each pure component at the lower temperature",
    ],
    correct: 1,
    feedback: "The Gibbs-Helmholtz equation makes the temperature slope of ln "
      + "gamma the partial excess enthalpy over R T squared. Without a heat of "
      + "mixing the b / T term carries a slope the data never saw (step 3).",
  },
  {
    id: "dilute-partition", steps: [4],
    q: "Ethanol is a trace in both a water-rich and a benzene-rich liquid. Which parameters set its partition between them?",
    options: [
      "The benzene-water pair, because those two form the split",
      "The ethanol-water and ethanol-benzene pairs, each through its trace activity coefficient of ethanol",
      "The ternary terms",
      "The vapour pressures of the three components",
    ],
    correct: 1,
    feedback: "D is the trace activity coefficient of ethanol in water over that "
      + "in benzene: one number from each ethanol binary. The benzene-water pair "
      + "sets how little the solvents mix, and a ternary term vanishes where one "
      + "component is a trace (steps 4 and 5).",
  },
  {
    id: "data-floor", steps: [5],
    q: "Two laboratories' tie lines give partitions of the same solute that differ by about a quarter at the dilute end. A model reproduces one set within a tenth. What may be claimed?",
    options: [
      "The model is accurate to a tenth",
      "The model agrees with that set to a tenth; against the system it cannot be claimed better than the spread of the data",
      "The second laboratory is wrong",
      "The model needs more parameters",
    ],
    correct: 1,
    feedback: "The disagreement of independent measurements is the floor. A fit "
      + "tighter than that floor has learned one laboratory, not the mixture "
      + "(step 5).",
  },
  {
    id: "ladder-order", steps: [3, 4],
    q: "Which question is furthest from the data of a pair fitted to vapour-liquid equilibrium of a binary at one atmosphere?",
    options: [
      "A bubble point of that binary between two fitted compositions",
      "A bubble point of that binary ten kelvin above the fitted span",
      "A liquid-liquid tie line of a ternary that contains the pair, forty kelvin colder",
      "A vapour composition of that binary at a fitted point",
    ],
    correct: 2,
    feedback: "It leaves the data in every way at once: another temperature, a "
      + "third component, and another kind of equilibrium that reads the dilute "
      + "ends the fit constrained least (steps 3 and 4).",
  },
];

export const FITTED_LIMITS_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "not-a-shipped-case",
    title: "The ternary fit is a measurement made outside the engine.",
    body: "The last card is the architect's fit of 2026-11-30, transcribed with "
      + "its sources into gui/src/case/fittedModelLimitsRecorded.json. It is not "
      + "a shipped case, the page cannot re-run it, and its parameters are not "
      + "in the catalogue. The percentages are as the architect's note gives "
      + "them; the measured tie lines themselves are not reproduced here.",
  },
  {
    id: "recorded-engine-runs",
    title: "The engine cards are recorded runs.",
    body: "The consistency test, the two trace activity coefficients and the "
      + "ternary scan were run once by "
      + "bin/curate/c551_fitted_model_limits_table.py in scratch copies of "
      + "shipped cases, and the page reads the table that script wrote.",
  },
  {
    id: "point-test-form",
    title: "The point test is the constant-temperature form on constant-pressure data.",
    body: "The slope residual the engine prints omits the heat-of-mixing term of "
      + "an isobaric set, so on such data it is an indication and the area test "
      + "with its allowance J is the verdict. A stricter test, which fits the "
      + "liquid, predicts the vapour and judges the residual of y, is described "
      + "by Van Ness, Byer and Gibbs.",
  },
  {
    id: "one-system",
    title: "One mixture.",
    body: "The ladder is general; its numbers are from one ternary at one "
      + "temperature. How much each rung costs elsewhere has to be measured "
      + "there.",
  },
  {
    id: "bancroft-identity",
    title: "The 1942 reference is identified by its authors.",
    body: "The architect's note names the fitted tie lines by their authors "
      + "only. The reference listed below is the paper of those two authors on "
      + "this subject that Crossref holds; the note itself was not read against "
      + "its pages.",
  },
];
