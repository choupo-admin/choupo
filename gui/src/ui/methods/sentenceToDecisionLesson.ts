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
  sentenceToDecisionLesson -- the text of the chapter "Fitting and testing a
  binary pair: from a request to a decision" (a handbook chapter,
  docs/design/c535-handbook-chapter.md; the page of DEV.md 4c C127).

  ONE WORKED CASE, the shipped case tutorials/props/curation/curate04_nrtl_
  methanol_water, its two measured series, its golden and the catalogue record
  its fit became.  The sections state the specification of a request, the
  weighted least-squares fit as the engine evaluates it, the held-out error,
  the independence of the test, the acceptance band and the verdict, the
  coverage of the verdict and the statement of a decision.  No engine number
  is typed here: the numbers a string quotes (the problems) are computed from
  the files by sentenceToDecisionData.ts, and the numbers of the run are the
  engine's own tables.

  EVERY FACT ABOUT CHOUPO HAS A LINE: SD_CITATIONS lists each file:line the
  chapter names with a fragment that line must contain, and
  tests/sentenceToDecision.test.ts reads them back.  The prose names files
  only.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import {
  HELD_SERIES, PROPS_DICT, REQUEST_P_KPA, RECORD_PARSED, golden, parseBand,
} from "./sentenceToDecisionData.js";

const fx = (v: number, d = 2): string => v.toFixed(d);

/** The chapter's summary: the definition, the relation, the rule of acceptance. */
export const SD_OPENING = "A set of activity-coefficient parameters is accepted on the evidence of points it was not "
  + "fitted to.  For the NRTL equation the pair methanol (1) and water (2) is regressed to measured bubble "
  + "temperatures: the engine computes \\(T_{\\mathrm{calc}}\\) from \\(\\sum_i K_i x_i = 1\\) at the measured "
  + "composition and pressure of each point and weights the residual by the reciprocal of the stated "
  + "expanded uncertainty of that point.  The fitted equation is then compared with a second series, from "
  + "another article, that took no part in the fit.  The result is the mean absolute deviation, in kelvin "
  + "and in per cent of the measured temperature, against a band written into the case before the fit.  "
  + "This chapter follows one request, from its specification to the statement of a decision, on a shipped "
  + "case; the figure is the engine's residual of every point of that case.";

export const SD_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Specification of the request",
    body: "A request in plain language is a specification only when each part names a model, a pair, a "
      + "measured property, a criterion and a range.  \"Fit {@nrtl|NRTL} for methanol-water at 1 atm\" names the "
      + "model, the pair and a property that was measured: the temperature at which a liquid of known "
      + "composition boils at a held pressure.  \"Tell me if it can be used\" is a test, and a test needs "
      + "data that took no part in the fit and a criterion written before the fit.  \"For a column at "
      + "0.5-1 atm\" is a range, and the answer concerns that range or concerns something else.  The shipped "
      + "case states each part as a dictionary key: the pair to fit is a path, the property is a {@residual|residual} "
      + "kind, the criterion is an acceptance block and the role of each measured file is declared by the "
      + "operation that uses it.",
    note: "In the engine: the case's system/propsDict, operation fit_nrtl of type fitParameters.  The table "
      + "below finds the line of each key in that file.",
  },
  {
    n: 2,
    title: "Measured data and their uncertainty",
    body: "The evidence is a file per series.  Each names its article and DOI, the archive file and block "
      + "it was transcribed from, the compounds by CAS number and InChIKey, and an expanded uncertainty for "
      + "every point.  An expanded uncertainty \\(U\\) is a standard uncertainty multiplied by a coverage "
      + "factor, and the file states the confidence level it was computed at.  Both files here carry the "
      + "review status transcribedNotCheckedAgainstArticle: the values were taken from the archive and "
      + "have not been read back against the printed article.  The role of a file, fit or held out, is "
      + "not recorded in the file; the operation declares it before any fitting, and the declaration is "
      + "frozen in a fingerprint.",
    note: "In the engine: src/propertyOps/EvidencePartition.cpp (the partition and its fingerprint); the "
      + "uncertainty block of the file is read by src/propertyOps/FitWeighting.H.",
  },
  {
    n: 3,
    title: "Weighted least squares",
    body: "Let the measured bubble temperatures \\(T_{\\mathrm{meas},k}\\) scatter independently about the "
      + "model, each with a normal distribution of standard deviation \\(\\sigma_k\\).  The likelihood of the "
      + "data is the product of N normal densities, and \\(-2\\ln L = \\chi^{2} + \\sum_k \\ln(2\\pi\\sigma_k^{2})\\); "
      + "the second term does not contain the parameters b.  The parameters that maximise the likelihood "
      + "therefore minimise \\(\\chi^{2}\\).  For a model that is exact, \\(\\chi^{2}\\) follows a chi-square "
      + "distribution with \\(\\nu = N - p\\) degrees of freedom, so \\(\\chi^{2}/\\nu\\) is near 1.  The "
      + "engine does not weight by \\(1/\\sigma_k\\); it weights by \\(1/U_k\\), the expanded uncertainty as "
      + "the file states it, with \\(U_k = k_{\\mathrm{c}}\\,\\sigma_k\\).  Its sum of squares is "
      + "\\(\\chi^{2}/k_{\\mathrm{c}}^{2}\\), which has the same minimiser and an expected value "
      + "\\(\\nu/k_{\\mathrm{c}}^{2}\\) for an exact model.  The residual is the {@bubble-point|bubble temperature} at the "
      + "measured composition and pressure, so the composition is treated as exact.  The reported rms residual "
      + "and the largest residual are plain residuals in kelvin, without weights; only the sum of squares carries the weights.  "
      + "A fit adjusts the model to the points it sees, so every number of this section is in-sample.",
    formula: String.raw`\chi^{2}=\sum_{k=1}^{N}\left(\frac{T_{\mathrm{meas},k}-T_{\mathrm{calc},k}}{\sigma_k}\right)^{2},\qquad \chi^{2}_{\mathrm{engine}}=\sum_{k=1}^{N}\left(\frac{r_k}{U_k}\right)^{2}=\frac{\chi^{2}}{k_{\mathrm{c}}^{2}},\qquad r_k=T_{\mathrm{calc},k}-T_{\mathrm{meas},k}`,
    where: [
      { sym: "\\chi^{2}", means: "the sum of squared residuals, each in units of its standard deviation" },
      { sym: "N", means: "the number of fitted points" },
      { sym: "k", means: "the index of a fitted point" },
      { sym: "T_{\\mathrm{meas},k}", means: "the measured bubble temperature of point k", unit: "K" },
      { sym: "T_{\\mathrm{calc},k}", means: "the bubble temperature the model computes at the measured composition and pressure of point k", unit: "K" },
      { sym: "\\sigma_k", means: "the standard deviation of the measured temperature of point k", unit: "K" },
      { sym: "\\chi^{2}_{\\mathrm{engine}}", means: "the weighted sum of squares the engine minimises" },
      { sym: "r_k", means: "the {@fit-residual|residual of point k}, model minus measurement", unit: "K" },
      { sym: "U_k", means: "the expanded uncertainty the file states for point k", unit: "K" },
      { sym: "k_{\\mathrm{c}}", means: "the coverage factor of the {@measurement-uncertainty|stated uncertainty}, \\(U_k = k_{\\mathrm{c}}\\sigma_k\\)" },
      { sym: "L", means: "the likelihood of the measured temperatures given the parameters" },
      { sym: "\\nu", means: "the degrees of freedom, N minus the number of fitted parameters" },
      { sym: "p", means: "the number of fitted parameters" },
      { sym: "b", means: "the fitted temperature parts of the NRTL parameters, \\(\\tau_{ij} = b_{ij}/T\\)", unit: "K" },
      { sym: "T", means: "the temperature", unit: "K" },
      { sym: "\\tau_{ij}", means: "the NRTL interaction term of i with j, its constant part held at zero" },
    ],
    note: "In the engine: src/propertyOps/FitParameters.cpp (the residual and the diagnostics), "
      + "src/propertyOps/FitWeighting.H (the weight 1/U_k) and src/thermo/activityCoefficient/NRTL.cpp "
      + "(the interaction term).",
  },
  {
    n: 4,
    title: "Held-out error",
    body: "The fitted model is evaluated at the points of the held-out series, which entered neither the "
      + "parameters nor the weights, and the residual of each is drawn against its condition, in kelvin: one "
      + "average can hide a region that the model represents badly.  The held-out error is the mean "
      + "absolute deviation, without weights, in kelvin and as a percentage of the measured temperature, the "
      + "unit the acceptance band is written in.  A measurement alone bounds how small the error can be: for "
      + "a normal error of standard deviation \\(\\sigma\\), the mean absolute value is "
      + "\\(\\sigma\\sqrt{2/\\pi}\\), since \\(2\\int_0^\\infty z\\,\\phi(z)\\,\\mathrm{d}z\\) with the normal "
      + "density \\(\\phi\\) equals that.  A held-out error near that floor shows agreement to within the "
      + "measurement; a larger one is model error, laboratory disagreement or both.",
    formula: String.raw`\mathrm{AAD}_{\mathrm{K}}=\frac{1}{M}\sum_{k=1}^{M}\left|T_{\mathrm{calc},k}-T_{\mathrm{meas},k}\right|,\qquad \mathrm{AAD}_{\%}=\frac{100}{M}\sum_{k=1}^{M}\frac{\left|T_{\mathrm{calc},k}-T_{\mathrm{meas},k}\right|}{T_{\mathrm{meas},k}}`,
    where: [
      { sym: "\\mathrm{AAD}_{\\mathrm{K}}", means: "the mean absolute deviation over the held-out points, in kelvin", unit: "K" },
      { sym: "\\mathrm{AAD}_{\\%}", means: "the same deviation as a percentage of the measured temperature", unit: "%" },
      { sym: "M", means: "the number of held-out points" },
      { sym: "k", means: "the index of a held-out point" },
      { sym: "T_{\\mathrm{calc},k}", means: "the bubble temperature the fitted model computes at the composition and pressure of held-out point k", unit: "K" },
      { sym: "T_{\\mathrm{meas},k}", means: "the measured bubble temperature of held-out point k", unit: "K" },
      { sym: "\\sigma", means: "the standard deviation of a normal measurement error", unit: "K" },
      { sym: "z", means: "the error in units of its standard deviation" },
      { sym: "\\phi", means: "the standard normal probability density" },
    ],
    note: "In the engine: src/propertyOps/FitParameters.cpp reports the held-out error in kelvin and in "
      + "per cent; the sign of a residual is model minus measurement.",
  },
  {
    n: 5,
    title: "Independence of the test",
    body: "A held-out series tests the fit only to the extent that its errors are independent of those of "
      + "the fitted series.  Two articles carry the systematic errors of two laboratories; a split of one "
      + "article's points carries those of one, and its held-out error is smaller than a new laboratory "
      + "would give.  The engine decides one part of the question: it stops a run that places the same "
      + "evidence in both roles.  It announces the identity facts it can read, the same file, the same DOI, "
      + "and does not judge whether two studies are scientifically independent; that remains a judgement "
      + "of the reader.",
    note: "In the engine: src/propertyOps/EvidencePartition.cpp (the identity check that stops a run, and the "
      + "announcement of the identity facts).",
  },
  {
    n: 6,
    title: "Acceptance band and verdict",
    body: "The case declares a band, a maximum \\(B_{\\%}\\) of the held-out error, in the acceptance block of "
      + "the same operation, with the rule that produced it.  The band is part of the fingerprint of the "
      + "declaration, so a band chosen after the result would change the fingerprint.  The verdict is "
      + "validated when the held-out error is at or below the band.  The statement concerns that test set, "
      + "that composition range, that pressure and that property.  It does not rank the pair against other "
      + "models and does not state that the transcribed data are correct.  A property that is compared with "
      + "the data and lacks a band, here the vapour composition, is compared and not validated.",
    formula: String.raw`\text{validated if}\quad \mathrm{AAD}_{\%}\le B_{\%}`,
    where: [
      { sym: "\\mathrm{AAD}_{\\%}", means: "the held-out error as a percentage of the measured temperature", unit: "%" },
      { sym: "B_{\\%}", means: "the band declared before the fit, as a percentage of the measured temperature", unit: "%" },
    ],
    note: "In the engine: src/propertyOps/CurationDossier.cpp (the comparison with the declared band) and "
      + "src/propertyOps/EvidencePartition.cpp (a comparison without a band is not a validation).",
  },
  {
    n: 7,
    title: "Coverage of the verdict",
    body: "The verdict holds for the conditions of the test set.  The record that carries the pair restates "
      + "it with the number of held-out points, their composition span and a validity block, which is the "
      + "span of the FIT evidence in temperature and pressure.  Over the part of the requested range that "
      + "the held-out points do not reach, the pair rests on fitted points, whose residuals are in-sample "
      + "and test nothing independent.  The verdict is read against the request: for this property, "
      + "this test set, this composition range and this pressure.",
    note: "In the engine: data/standards/parameters/NRTL/methanol-water.dat, its validation and validity "
      + "blocks.",
  },
  {
    n: 8,
    title: "Statement of the decision",
    body: "A decision is a sentence that a colleague can audit: accept, accept for a stated range, ask for "
      + "more evidence, or reject, with the evidence it rests on.  It names the test set, the property, "
      + "the range the test touches and the range it does not, the criterion and that the criterion preceded "
      + "the fit, the independence of the test, and the region where the model does worst.  Two statements "
      + "can both be defensible: a restricted acceptance for the range the held-out points touch, and an "
      + "acceptance of the whole range on the strength of the fit evidence.  The record fixes which of the "
      + "two claims has a test behind it.  Local acceptance and public promotion are separate acts: the "
      + "review status of the record stays interim until a person reviews it.",
    note: "In the engine: data/standards/parameters/NRTL/methanol-water.dat, reviewStatus.",
  },
];

export const SD_LIMITS: readonly LessonLimit[] = [
  {
    id: "one-system",
    title: "One system",
    body: "Everything in the chapter concerns methanol and water at the pressures of two articles, in the "
      + "frame of the case: ideal-gas vapour and the catalogue's vapour pressures.  Another pair, another "
      + "pressure or another vapour model changes what the same parameters mean.",
  },
  {
    id: "transcribed",
    title: "Transcribed measurements",
    body: "Both series carry the review status transcribedNotCheckedAgainstArticle.  A verdict is as good as "
      + "the correspondence of the files to the printed articles, which has not been checked.  The title "
      + "of the held-out article concerns the effect of a salt on this system, and the file records the "
      + "block it took as methanol and water alone; that this block is the salt-free series is part of "
      + "what has not been read back.",
  },
  {
    id: "engine-arithmetic",
    title: "Engine and chapter arithmetic",
    body: "The fit and every number it produced are the engine's, read from its stored results or from a run in the "
      + "browser.  The chapter adds only arithmetic on the engine's tables, marked as the chapter's: a "
      + "residual divided by the stated uncertainty of its point, the root-mean-square of a group of "
      + "residuals, the measurement floor of the mean absolute deviation and the fractions of the "
      + "requested range.  The expected value of the weighted sum of squares assumes independent normal "
      + "errors and a stated level of 95 % read as a coverage factor of 1.96.",
  },
  {
    id: "explorer-evidence",
    title: "Evidence view of the Explorer",
    body: "The Explorer draws the measured points of a pair against every candidate model.  It does not draw "
      + "which points were fitted and which were held out; this chapter does, for one case.  The "
      + "least-squares derivation of the weighted fit is stated here without a cited text.",
  },
];

// ---- the problems: numbers computed from the files, never typed ---------------

const BAND = parseBand(PROPS_DICT);
const meanTheld = HELD_SERIES.T.reduce((a, v) => a + v, 0) / HELD_SERIES.T.length;
const bandK = (BAND.value / 100) * meanTheld;
const kc = golden("fit_nrtl", "t_crit95");
const chi2red = golden("fit_nrtl", "chi2_reduced");
const topFitKPa = RECORD_PARSED.validity.PmaxPa / 1000;
const aboveTop = (100 * (REQUEST_P_KPA[1] - topFitKPa)) / (REQUEST_P_KPA[1] - REQUEST_P_KPA[0]);

/** The problems at the end of the chapter, optional; each names the section it rests on. */
export const SD_QUIZ: readonly QuizQuestion[] = [
  {
    id: "what-validated-says",
    q: "The record states validated, with a held-out error inside the band.  What has been shown?",
    options: [
      "That the pair describes methanol and water correctly at any pressure",
      "That no other model can do better on the same points",
      "That on the held-out points, at their composition span and pressure, the error was inside a band written before the fit",
      "That a person has checked the data against the articles",
    ],
    correct: 2,
    feedback: "validated is a statement about the test set: the held-out points, the property compared and the "
      + "band declared before the fit.  It states nothing about other pressures, it does not rank the pair "
      + "against other models, and the review status of the record states that no person has read the series "
      + "back against the articles.",
    steps: [6],
    origins: ["engine"],
  },
  {
    id: "independence",
    q: "Why is it stated whether the held-out points come from another study or from a split of one?",
    options: [
      "Because a split of one study shares that laboratory's systematic errors, so its held-out error is smaller than a new laboratory would give",
      "Because the engine can prove two studies are scientifically independent",
      "Because a split is not allowed by the engine",
      "Because another study always has more points",
    ],
    correct: 0,
    feedback: "The engine decides one independence question, the identity of the evidence, and stops a run that "
      + "places the same evidence in both roles; it announces the rest and judges nothing.  A split of one "
      + "study removes random scatter from the comparison and keeps that laboratory's own bias, so another "
      + "study is the stronger test.",
    steps: [5],
  },
  {
    id: "range-covered",
    q: "The column runs from half an atmosphere to one atmosphere.  Which part of that range does the held-out set test?",
    options: [
      "The whole range, because the pair was fitted over it",
      "None of it, because the held-out set is at a different pressure from the fit",
      "Only half an atmosphere",
      "Only the one-atmosphere end, where the held-out isobar lies; the rest is covered by fit points, which are in-sample",
    ],
    correct: 3,
    feedback: "The held-out series is at a single pressure, one atmosphere.  The fit points between half an "
      + "atmosphere and the top of the fit span are the points the model was adjusted to, so their small "
      + "residuals are in-sample and test nothing independent.  The verdict supports the one-atmosphere end; "
      + "the lower part rests on the fit evidence.",
    steps: [4, 7],
    origins: ["engine", "page"],
  },
  {
    id: "better-alternative",
    q: "Another model, evaluated on the same held-out points, errs less than the fitted pair.  Does that overturn validated?",
    options: [
      "Yes, validated means no model does better",
      "Yes, the held-out test is then void",
      "No: validated means inside the band declared before the fit; another model may still be closer",
      "No, because the other model was fitted to the held-out points",
    ],
    correct: 2,
    feedback: "The verdict compares the pair with a band written beforehand, not with other models.  The "
      + "case's own comparison shows the predictive UNIFAC model closer than the fitted pair on the same "
      + "held-out points: both statements are true, and a decision states both.",
    steps: [6, 7],
    origins: ["engine"],
  },
  {
    id: "band-in-kelvin",
    q: `The band is ${fx(BAND.value, 2)} % of the measured temperature.  The held-out series has a mean measured temperature of ${fx(meanTheld, 2)} K.  What is the band in kelvin?`,
    options: [
      `${fx(bandK * 10, 2)} K`,
      `${fx(BAND.value, 2)} K`,
      `${fx(bandK / 10, 2)} K`,
      `${fx(bandK, 2)} K`,
    ],
    correct: 3,
    feedback: `B(K) = B(%) × mean T / 100 = ${fx(BAND.value, 2)} × ${fx(meanTheld, 2)} / 100 = ${fx(bandK, 3)} K.  `
      + "A percentage of the measured temperature is a small number of kelvin at 350 K, and a held-out "
      + "error in kelvin is compared with it through the mean temperature of the series.",
    hint: "The band is a percentage of the measured temperature; the mean temperature of the series converts it.",
    hintStep: 6,
    steps: [4, 6],
    origins: ["reference", "page"],
  },
  {
    id: "chi2-excess",
    q: `The series state U at the 95 % level, read as a coverage factor of ${fx(kc, 2)}.  The engine weights each residual by 1/U and prints a weighted sum of squares per degree of freedom of ${fx(chi2red, 2)}.  By what factor does it exceed the value that measurement noise alone gives for an exact model?`,
    options: [
      `${fx(chi2red, 2)}`,
      `${fx(chi2red * kc * kc, 1)}`,
      `${fx(chi2red / (kc * kc), 2)}`,
      `${fx(chi2red * kc, 1)}`,
    ],
    correct: 1,
    feedback: `With U = k_c σ, the expected value of the engine's sum of squares per degree of freedom is 1/k_c² = ${fx(1 / (kc * kc), 3)} for an exact model.  The ratio is ${fx(chi2red, 3)} × ${fx(kc, 2)}² = ${fx(chi2red * kc * kc, 1)}: the misfit of the fitted points is larger than their stated uncertainties allow, which is model error, laboratory disagreement within the series, or both.`,
    hint: "Compare the printed value with its expected value when each residual is divided by U instead of by σ.",
    hintStep: 3,
    steps: [3],
    origins: ["engine", "page"],
  },
  {
    id: "request-above-top",
    q: `The request spans ${fx(REQUEST_P_KPA[0], 1)} to ${fx(REQUEST_P_KPA[1], 1)} kPa.  The highest fitted isobar is at ${fx(topFitKPa, 1)} kPa.  What fraction of the requested pressure span lies above it?`,
    options: [
      `${fx(aboveTop, 1)} %`,
      "50 %",
      `${fx(100 - aboveTop, 1)} %`,
      "0 %",
    ],
    correct: 0,
    feedback: `(${fx(REQUEST_P_KPA[1], 3)} − ${fx(topFitKPa, 1)}) / (${fx(REQUEST_P_KPA[1], 3)} − ${fx(REQUEST_P_KPA[0], 3)}) = ${fx(aboveTop, 1)} %.  `
      + "The held-out isobar lies in that top fraction; the remainder of the request is covered by fitted "
      + "points only.",
    hint: "Divide the part of the span above the highest fitted isobar by the whole span.",
    hintStep: 7,
    steps: [7],
    origins: ["reference", "page"],
  },
];

export const SD_CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "tutorials/props/curation/curate04_nrtl_methanol_water/system/propsDict", line: 82, contains: "name        fit_nrtl;" },
  { file: "tutorials/props/curation/curate04_nrtl_methanol_water/system/propsDict", line: 115, contains: "weighting   uncertainty;" },
  { file: "src/propertyOps/EvidencePartition.cpp", line: 428, contains: "Canonical, order-independent fingerprint" },
  { file: "src/thermo/activityCoefficient/NRTL.cpp", line: 116, contains: "tau_ij = a_ij + b_ij / T" },
  { file: "src/propertyOps/EvidencePartition.cpp", line: 386, contains: "the ONE independence" },
  { file: "src/propertyOps/EvidencePartition.cpp", line: 590, contains: "ANNOUNCED, never adjudicated" },
  { file: "src/propertyOps/FitParameters.cpp", line: 1562, contains: "std::fabs(rV[k]) / tVal[k]" },
  { file: "src/propertyOps/CurationDossier.cpp", line: 74, contains: "aadPct <= part.acceptanceMaxAADPct()" },
  { file: "src/propertyOps/EvidencePartition.cpp", line: 466, contains: "agreement with measured data" },
  { file: "data/standards/parameters/NRTL/methanol-water.dat", line: 100, contains: "validity" },
  { file: "data/standards/parameters/NRTL/methanol-water.dat", line: 62, contains: "reviewStatus  interim;" },
];
