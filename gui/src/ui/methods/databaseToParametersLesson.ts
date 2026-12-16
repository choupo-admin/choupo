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
  databaseToParametersLesson -- the text of the chapter "Binary parameters
  from measured data" (a handbook chapter, docs/design/c535-handbook-chapter.md;
  the page of DEV.md 4c C332 item 3, C334).

  The chapter states the regression of an NRTL pair as the ENGINE and the
  curation pipeline carry it out (DEV.md 4c C282-C286, C290, C291, C294, C300;
  docs/design/binary-pairs-from-open-measurements.md sections 8-13): the
  model, the bubble-point relation, the join, the admissible blocks, the
  objective, the grade, the stability check, the record.  One section per
  quantity or method, titled by it.

  EVERY FILE THE CHAPTER NAMES HAS A LINE.  The prose names files only;
  `CITATIONS` gives, for each, a line and a fragment that line must contain,
  and gui/tests/databaseToParametersLesson.test.ts reads every one back.  The
  rule's numbers (grade limits, outlier limit, interior points, pressure
  ceiling, alpha) are read from FIT_RULE, their one home on the page.  The
  catalogue COUNTS are measured at one commit (CATALOGUE_COMMIT) and the test
  recounts them there with git.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import { FIT_RULE } from "./databaseToParametersFit.js";

// ---- the record the page reads line by line ---------------------------------

export const EXAMPLE_RECORD = "data/standards/parameters/NRTL/acetone-methanol.dat";
export const EXAMPLE_CASE = "data/curation/pairs/acetone-methanol/system/propsDict";
export const CAPPED_RECORD = "data/standards/parameters/NRTL/124Trimethylbenzene-2Pentanol.dat";

export interface RecordLine { file: string; line: number; text: string; means: string }

export const RECORD_LINES: readonly RecordLine[] = [
  { file: EXAMPLE_RECORD, line: 49, text: "b_ij        103.58615288;",
    means: "The fitted parameter, in kelvin: tau_ij = b_ij / T." },
  { file: EXAMPLE_RECORD, line: 51, text: "b_ji        112.54970592;",
    means: "The second parameter.  In this record a_ij and a_ji are 0 and alpha is 0.30, the values the regression holds." },
  { file: EXAMPLE_RECORD, line: 61, text: "reviewStatus  autoPromoted;",
    means: "Promoted by a rule declared before the regression." },
  { file: EXAMPLE_RECORD, line: 62, text: "humanReviewed false;",
    means: "No person has read the series back against the articles." },
  { file: EXAMPLE_RECORD, line: 63, text: "fitGrade      clean;   // DEV.md 4c C285 (C286): max |T_model - T| over the kept points, graded 1 / 2 / 4 K",
    means: "The largest residual is under 1 K." },
  { file: EXAMPLE_RECORD, line: 64, text: "fitGradeBasis inSample;   // DEV.md 4c C300 rule 1: the residual of the points it was fitted to",
    means: "The residual of the fitted points; a prediction is a separate test." },
  { file: EXAMPLE_RECORD, line: 65, text: "fitGradeMaxTemperatureError_K 0.6221;",
    means: "The number the grade was taken on." },
  { file: EXAMPLE_RECORD, line: 154, text: "maxAbsCorr    0.99722744;",
    means: "b_ij and b_ji are strongly correlated: a line of pairs reproduces the data almost equally." },
  { file: EXAMPLE_RECORD, line: 168, text: "heldOut     none;   // every declared dataset carried `role fit`",
    means: "Every study was fitted; none tests the pair." },
  { file: EXAMPLE_RECORD, line: 177, text: "evidence        allLaboratories;   // every study fitted, none held out",
    means: "Seven articles, regressed together." },
  { file: EXAMPLE_RECORD, line: 181, text: "pointsKept      156;",
    means: "Every point was within 3 K after the least-squares stage." },
  { file: EXAMPLE_RECORD, line: 188, text: "oneLiquid       true;   // arm (f) over the validity span; a pair that splits ONE liquid is never promoted, whatever its grade",
    means: "The equation predicts one liquid where the data say one." },
];

// ---- the catalogue, counted -------------------------------------------------

/** The commit the counts were measured at, and the day. */
export const CATALOGUE_COMMIT = "42c1dcbde";
export const CATALOGUE_DATE = "2026-11-12";

/** The counts the page quotes, over data/standards/parameters/NRTL/*.dat at
 *  CATALOGUE_COMMIT.  The test recounts them there with the rules written
 *  beside each (comments stripped, then the field read). */
export const COUNTS = {
  nrtl: 558,
  /** evidence cites exactly one distinct DOI */
  oneArticle: 490,
  /** `heldOut none;` in the validation block */
  heldOutNone: 546,
  /** `fitGrade severe;` */
  severe: 17,
  /** `fitGradeCap ( ... );` present */
  capped: 395,
  /** `humanReviewed true;` or `review { by human; ... }` */
  reviewedByPerson: 0,
  uniquac: 220,
  wilson: 524,
} as const;

// ---- the map: which measurement constrains which parameter ------------------

export interface MapRow { id: string; measurement: string; constrains: string; where: string; tool?: string; toolName?: string; live: boolean }

export const MAP: readonly MapRow[] = [
  { id: "tx", measurement: "Bubble temperatures at fixed pressure (T-x)",
    constrains: "Both b's through the activity coefficients along x; the vapour pressures enter too, so their error is absorbed by the pair.",
    where: "fitParameters, kind T_bubble", live: true },
  { id: "px", measurement: "Bubble pressures at fixed temperature (P-x)",
    constrains: "The activity coefficients at one temperature.  The temperature dependence b/T is left untested by a single isotherm.",
    where: "fitParameters, kind P_bubble", live: true },
  { id: "lle", measurement: "Liquid-liquid tie lines",
    constrains: "The compositions of the two liquids fix both interaction terms; bubble points alone carry no information on a second liquid.",
    where: "fitParameters, kind T_bubble+LLE; the record nButanol-water.dat",
    tool: "hunter-nash", toolName: "Liquid-liquid extraction (Hunter-Nash)", live: true },
  { id: "sle", measurement: "Solubility of a solid",
    constrains: "The solute's activity in the saturated liquid, one point per temperature.",
    where: "regressed in its own chapter",
    tool: "sle-pair", toolName: "Pair parameters from the solubility of a solid", live: true },
  { id: "henry", measurement: "Henry's constant, activity coefficient at infinite dilution",
    constrains: "The dilute end only: one limit of the composition range.",
    where: "data/standards/parameters/Henry/", live: false },
  { id: "salt", measurement: "Mixed-salt solutions",
    constrains: "Ion-pair and mixing parameters, a different model family.",
    where: "regressed in its own chapter",
    tool: "salt-mixing", toolName: "Salt mixtures: Pitzer mixing parameters from ternary solubility", live: true },
];

// ---- the opening paragraph ----------------------------------------------------

const [G_CLEAN, G_WARN, G_SEVERE] = FIT_RULE.gradeK;
const [P_CLEAN, P_WARN, P_SEVERE] = FIT_RULE.gradePct;
const ALPHA = FIT_RULE.alpha.toFixed(2);

/** The chapter's summary: the definition, the relation, the rule of acceptance. */
export const DP_OPENING = "The binary interaction parameters of an activity-coefficient model are obtained by "
  + "regression of measured phase-equilibrium data.  For the NRTL equation the interaction term is "
  + "\\(\\tau_{ij} = a_{ij} + b_{ij}/T\\); the regression of this chapter holds \\(a_{ij} = 0\\) and "
  + `\\(\\alpha = ${ALPHA}\\) and adjusts \\(b_{12}\\) and \\(b_{21}\\) (K) until the bubble points computed `
  + "from \\(\\sum_i K_i x_i = 1\\), with \\(K_i = \\gamma_i P_i^{\\mathrm{sat}}/P\\), reproduce the measured "
  + "ones.  The result is graded by the largest residual over the points kept: up to "
  + `${G_CLEAN} K of bubble temperature (${P_CLEAN} % of bubble pressure) clean, ${G_WARN} K (${P_WARN} %) `
  + `warning, ${G_SEVERE} K (${P_SEVERE} %) severe, and above that the pair is rejected.  The grade is the `
  + "residual of the fitted points themselves, and it is limited by the evidence: a pair regressed on one "
  + "laboratory or one temperature is carried as warning at best.  The figure below is the regression of the "
  + "chapter's example file by the engine; the file is synthetic, its values invented for ethanol and water "
  + "at one pressure, so the parameters it gives describe the procedure and are of no use as data.";

// ---- the sections -------------------------------------------------------------

export const DP_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Regression of one data block",
    body: "The figure is a parity plot.  Each point is one measured liquid composition of the block: the "
      + "abscissa is the measured bubble temperature (K) or bubble pressure (kPa), the ordinate the value the "
      + "model computes at the regressed parameters, and the dashed line is model = measured.  A cross is a "
      + "point discarded after the first stage.  Beside the figure stand the two parameters, the largest "
      + "residual over the kept points, and the grade.  The data are one block of a ThermoML file: the "
      + "example file, or a file loaded from disk, which is read in the browser and transmitted nowhere.  "
      + "The engine's property program runs its fitParameters operation twice on a case the page writes "
      + "from the block: once by least squares over every interior point, and once by the two-stage "
      + "objective over the points kept.",
    note: "A ThermoML file of an article is published by the NIST archive under the article's DOI.  The "
      + "archive is read from a local copy, since it serves its files to a browser page of the same origin only.",
  },
  {
    n: 2,
    title: "NRTL equation",
    body: "The {@nrtl|NRTL} equation gives the {@activity-coefficient|activity coefficient} \\(\\gamma_i\\) of component i in a liquid of mole "
      + "fractions x from two interaction terms per pair, \\(\\tau_{ij}\\) and \\(\\tau_{ji}\\), and one "
      + "non-randomness parameter \\(\\alpha_{ij} = \\alpha_{ji}\\).  The engine evaluates the multicomponent "
      + "sums with \\(\\tau_{ii} = 0\\) and \\(G_{ii} = 1\\) (src/thermo/activityCoefficient/NRTL.cpp); for two "
      + "components they reduce to the binary form below.  "
      + "Renon and Prausnitz write the interaction term as an energy difference, "
      + "\\(\\tau_{ij} = (g_{ij} - g_{jj})/RT\\); the engine's \\(b_{ij}\\) is that difference divided by the "
      + "gas constant, in kelvin, and \\(a_{ij}\\) is a dimensionless constant that gives the term a second "
      + `temperature dependence.  The regression of this chapter holds a at 0 and \\(\\alpha\\) at ${ALPHA} and `
      + "adjusts the two b.  A catalogue record may carry its own a and \\(\\alpha\\).",
    formula: String.raw`\ln\gamma_1 = x_2^{2}\left[\tau_{21}\left(\frac{G_{21}}{x_1 + x_2 G_{21}}\right)^{2} + \frac{\tau_{12}\,G_{12}}{(x_2 + x_1 G_{12})^{2}}\right], \qquad \tau_{12} = a_{12} + \frac{b_{12}}{T}, \qquad G_{12} = \exp(-\alpha\,\tau_{12})`,
    where: [
      { sym: "\\gamma_1", means: "the activity coefficient of component 1 in the liquid; that of component 2 follows by exchanging the indices 1 and 2 throughout" },
      { sym: "x_2", means: "the liquid mole fraction of component 2", unit: "mol/mol" },
      { sym: "\\tau_{21}", means: "the NRTL interaction term of 2 with 1" },
      { sym: "G_{21}", means: "the NRTL weighting factor of 2 with 1" },
      { sym: "x_1", means: "the liquid mole fraction of component 1", unit: "mol/mol" },
      { sym: "\\tau_{12}", means: "the NRTL interaction term of 1 with 2" },
      { sym: "G_{12}", means: "the NRTL weighting factor of 1 with 2" },
      { sym: "a_{12}", means: "the constant part of the interaction term, held at 0 by the regression" },
      { sym: "b_{12}", means: "the temperature part of the interaction term, the regressed parameter", unit: "K" },
      { sym: "T", means: "the temperature", unit: "K" },
      { sym: "\\alpha", means: `the non-randomness parameter of the pair, held at ${ALPHA} by the regression` },
    ],
    note: "Validity: a liquid of non-electrolytes at low to moderate pressure.  With two parameters per pair "
      + "and a fixed \\(\\alpha\\) the form \\(b/T\\) is reliable inside the temperature range of the data.",
  },
  {
    n: 3,
    title: "Bubble-point relation",
    body: "A {@bubble-point|bubble point} is the state at which a liquid of composition x forms its first vapour: "
      + "\\(\\sum_i K_i x_i = 1\\).  At a fixed pressure the unknown is the temperature; at a fixed temperature "
      + "it is the pressure.  The activity coefficients are evaluated at the measured x, which is constant "
      + "during the search, so the bubble temperature is the root of a function of one variable "
      + "(src/unitOperations/saturation/BubblePoint.H).  The general {@k-value|K-value} of the activity-coefficient "
      + "formulation is \\(K_i = \\gamma_i P_i^{\\mathrm{sat}} \\varphi_i^{\\mathrm{sat}} "
      + "\\exp[v_i^{L}(P - P_i^{\\mathrm{sat}})/RT] / (\\varphi_i^{V} P)\\).  The case of this chapter declares an "
      + "ideal-gas vapour, and with that declaration the engine sets the saturation {@fugacity|fugacity} coefficient and "
      + "the {@poynting-factor|Poynting factor} to 1 with the vapour fugacity coefficient (src/thermo/ThermoPackage.cpp), which "
      + "leaves the modified {@raoult-law|Raoult law} below.  The vapour pressures are the catalogue's correlations.",
    formula: String.raw`\sum_i K_i\,x_i = 1, \qquad K_i = \frac{\gamma_i(T, x)\,P_i^{\mathrm{sat}}(T)}{P}`,
    where: [
      { sym: "K_i", means: "the vapour-liquid equilibrium ratio of component i, y over x" },
      { sym: "x_i", means: "the measured liquid mole fraction of component i", unit: "mol/mol" },
      { sym: "\\gamma_i", means: "the NRTL activity coefficient of component i at T and x" },
      { sym: "x", means: "the liquid composition, the set of mole fractions" },
      { sym: "P_i^{\\mathrm{sat}}", means: "the {@vapour-pressure|vapour pressure} of pure component i at T", unit: "Pa" },
      { sym: "P", means: "the total pressure", unit: "Pa" },
    ],
    note: `Validity: the pipeline admits pressures up to ${FIT_RULE.pMaxKPa} kPa, where the two factors set to 1 `
      + "are close to 1 for vapours that stay monomeric.  Any error of a vapour-pressure correlation is "
      + "absorbed by the regressed pair, so the parameters belong to this frame.",
  },
  {
    n: 4,
    title: "Component identification",
    body: "The archive names a compound by its InChIKey and common name and carries no CAS number.  Names "
      + "repeat between sources, and isomers share a molecular formula, so neither identifies a substance.  "
      + "The curation pipeline joins each compound to a catalogue component through a table of InChIKeys "
      + "and sets aside a pair it is unable to join (bin/choupo-thermoml, bin/curate/pairs_c283.py).  For a "
      + "loaded file the join is made by hand on this page: the catalogue components with the file's formula "
      + "are listed first, and the assignment is verified on the InChIKey and the CAS number shown.",
  },
  {
    n: 5,
    title: "Admissible data blocks",
    body: "A block is admissible when it is a binary bubble temperature at a stated pressure of at most "
      + `${FIT_RULE.pMaxKPa} kPa, or a binary bubble pressure at a stated temperature, with an expanded `
      + `uncertainty on every point and at least ${FIT_RULE.minInterior} interior points, 0 < x < 1.  The `
      + "pure-component endpoints are set aside: they measure the vapour pressures, which the regression "
      + "takes from the catalogue.  The reader rejects by name a block that reports a vapour composition "
      + "with no liquid one, a block whose held temperature varies, and a block with a repeated observation "
      + "(bin/choupo-thermoml).  The admission rules are the pipeline's (bin/curate/pairs_c283.py).  A block "
      + "the pipeline would set aside may still be regressed on this page; the table says which rule it fails.",
  },
  {
    n: 6,
    title: "Combination of laboratories",
    body: "The pipeline regresses every admissible study of a pair together and holds none out.  A partition "
      + "by laboratory, one fitted and another predicted, measured the disagreement between laboratories "
      + "and not the model: the studies differ by more than their stated uncertainties "
      + "(docs/design/binary-pairs-from-open-measurements.md).  The consequence for a grade is stated in "
      + "its own section: it is in-sample.  One file on this page is one laboratory.",
  },
  {
    n: 7,
    title: "Objective function",
    body: "The residual of point k is \\(r_k = T_{\\mathrm{calc},k} - T_{\\mathrm{meas},k}\\) in kelvin for a "
      + "bubble temperature, and \\((P_{\\mathrm{calc},k} - P_{\\mathrm{meas},k})/P_{\\mathrm{meas},k}\\) for a "
      + "bubble pressure.  The regression has two stages (src/propertyOps/FitObjective.H).  Stage 1 minimises "
      + "the sum of squares by a Levenberg-Marquardt search from b = 0.  Points whose residual then exceeds "
      + `${FIT_RULE.outlierK} K (${FIT_RULE.outlierPct} % of a pressure) are discarded by row, named in the `
      + "case, and stage 1 is repeated on the rest.  Stage 2 starts from that answer and minimises the "
      + "largest scaled residual by a Nelder-Mead search; its answer is the reported pair.  A temperature "
      + "residual is scaled by the stated expanded uncertainty \\(U_k\\) of its point when every point carries "
      + "one, and by 1 otherwise (src/propertyOps/FitWeighting.H); a pressure residual is relative and takes "
      + "no further weight (src/propertyOps/FitParameters.cpp).  A point whose bubble point fails to converge "
      + "enters with a residual of 1000.  The textbook treatment is a least-squares or maximum-likelihood fit "
      + "of the pressure or of all measured variables, weighted by standard deviations; the engine's differs "
      + "in the minimax stage, in using the expanded uncertainty as stated, and in grading on the unscaled "
      + "residual.",
    formula: String.raw`\min_{b_{12},\,b_{21}} \sum_{k} \left(\frac{r_k}{U_k}\right)^{2} \quad\text{then}\quad \min_{b_{12},\,b_{21}} \max_{k} \frac{\lvert r_k \rvert}{U_k}, \qquad r_k = T_{\mathrm{calc},k} - T_{\mathrm{meas},k}`,
    where: [
      { sym: "b_{12}", means: "the regressed parameter of component 1 with 2", unit: "K" },
      { sym: "b_{21}", means: "the regressed parameter of component 2 with 1", unit: "K" },
      { sym: "k", means: "the index of a kept point" },
      { sym: "r_k", means: "the residual at point k", unit: "K" },
      { sym: "U_k", means: "the stated expanded uncertainty of point k", unit: "K" },
      { sym: "T_{\\mathrm{calc},k}", means: "the bubble temperature the model computes at the measured x and P", unit: "K" },
      { sym: "T_{\\mathrm{meas},k}", means: "the measured bubble temperature", unit: "K" },
    ],
    note: "Least squares is smooth and locates the minimum; the minimax stage then lowers the worst point, "
      + "which governs a prediction at the end of the range.  Its first vertex is the least-squares answer, "
      + "so the largest scaled residual it returns is at most that of stage 1.",
  },
  {
    n: 8,
    title: "Grade of a regression",
    body: "The grade is taken on \\(e = \\max_k \\lvert r_k \\rvert\\) over the kept points, in kelvin for a "
      + `bubble temperature: clean for e up to ${G_CLEAN} K, warning up to ${G_WARN} K, severe up to `
      + `${G_SEVERE} K, rejected above.  For a bubble pressure the limits are ${P_CLEAN}, ${P_WARN} and `
      + `${P_SEVERE} % (bin/curate/property_grades.py).  The grade is in-sample: the residual of the points `
      + "the parameters were fitted to.  A clean grade requires evidence at two temperatures and from two "
      + "laboratories; with fewer it is capped at warning and the record names the cap.  A severe pair is "
      + "promoted to the catalogue and announced as severe wherever it is used; only a rejected pair is "
      + "kept out (bin/curate/pairs_c283.py, docs/design/binary-pairs-from-open-measurements.md).",
  },
  {
    n: 9,
    title: "Liquid-phase stability check",
    body: "A bubble-point regression assumes one liquid at every point, so its residuals carry no "
      + "information on whether the regressed equation predicts two.  The pipeline therefore evaluates the "
      + "Gibbs energy of mixing of the regressed equation across the composition and temperature span of "
      + "the data; a pair that divides a liquid the measurements report as one is kept out of the "
      + "catalogue whatever its grade (bin/curate/check_regressed_pairs.py).  The check is the pipeline's; "
      + "the regression on this page is reported before it.",
  },
  {
    n: 10,
    title: "Content of a curated record",
    body: "A curated pair is a text record that carries, with the parameters, the evidence for them: the "
      + "articles, the number of points kept, the grade with its basis and the residual it was taken on, "
      + "the correlation between the two parameters, whether any study was held out, and the review "
      + "status.  The record establishes what the pair rests on.  It leaves open the prediction of another "
      + "laboratory, another pressure or a third component, and a review, by a person or by a model, is "
      + "distinct from a validation (docs/design/from-a-database-to-binary-parameters.md).  The table "
      + "quotes one record by line; the counts are taken over the catalogue at one commit.",
  },
  {
    n: 11,
    title: "Measurement types and the parameters they constrain",
    body: "Each kind of measurement constrains the pair over its own range of composition and temperature.  "
      + "A bubble-point isobar constrains both parameters along x together with the vapour pressures; an "
      + "isotherm constrains the activity coefficients at one temperature and leaves the temperature "
      + "dependence b/T untested; tie lines fix both interaction terms where the liquid divides; a "
      + "solubility or an infinite-dilution coefficient constrains one end of the composition range.  The "
      + "table lists the kinds and where the engine regresses each (src/propertyOps/FitParameters.cpp, "
      + "src/propertyOps/LleResidual.H).",
  },
];

export const DP_LIMITS: readonly LessonLimit[] = [
  {
    id: "one-file",
    title: "Single data file",
    body: "The regression on this page uses the one block chosen.  The pipeline regresses every "
      + "laboratory of the pair together; a clean grade obtained here is therefore always capped at warning.",
  },
  {
    id: "no-second-start",
    title: "Second start, stability check and other models",
    body: "The pipeline repeats the regression from a second starting point, runs the liquid-phase "
      + "stability check, and regresses UNIQUAC and Wilson on the same points.  These three are outside "
      + "this page.",
  },
  {
    id: "frame",
    title: "Vapour-phase and reference-state model",
    body: "Ideal-gas vapour, Poynting factor 1, the catalogue's own vapour pressures: another frame gives "
      + "other values of b for the same data.",
  },
];

// ---- citations, read back by the test -----------------------------------------

/** Every file the chapter names, with a line of it that says what it is named
 *  for.  The prose names the file only; the test reads each line back. */
export const CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "src/thermo/activityCoefficient/NRTL.cpp", line: 116, contains: "tau_ij = a_ij + b_ij / T" },
  { file: "src/thermo/activityCoefficient/NRTL.cpp", line: 406, contains: "scalar t = a(i,j) + b(i,j) / T;" },
  { file: "src/thermo/activityCoefficient/NRTL.cpp", line: 445, contains: "lnGamma[i] = termA + termB;" },
  { file: "src/unitOperations/saturation/BubblePoint.H", line: 33, contains: "find T such that" },
  { file: "src/unitOperations/saturation/BubblePoint.H", line: 37, contains: "the activity coefficients are evaluated at the" },
  { file: "src/thermo/ThermoPackage.cpp", line: 1400, contains: "return eos_ && !eos_->isIdeal()" },
  { file: "src/thermo/ThermoPackage.cpp", line: 1636, contains: "K[i] = gam[i] * (phiSatActive() ? Psat(i, T) * refFactor(i, T, P)" },
  { file: "bin/choupo-thermoml", line: 1057, contains: "NO CAS number" },
  { file: "bin/curate/pairs_c283.py", line: 436, contains: "does not join the archive by InChIKey" },
  { file: "bin/choupo-thermoml", line: 1814, contains: "REPORTS y BUT NO x" },
  { file: "bin/choupo-thermoml", line: 1881, contains: "THE TEMPERATURE VARIES ACROSS" },
  { file: "bin/choupo-thermoml", line: 653, contains: "A REPEATED OBSERVATION IS REFUSED" },
  { file: "bin/curate/pairs_c283.py", line: 469, contains: "uncertaintyDeclared" },
  { file: "docs/design/binary-pairs-from-open-measurements.md", line: 733, contains: "than they claim" },
  { file: "src/propertyOps/FitObjective.H", line: 50, contains: "`twoStage`" },
  { file: "src/propertyOps/FitObjective.H", line: 49, contains: "by a Nelder-Mead search" },
  { file: "src/propertyOps/FitWeighting.H", line: 39, contains: "is weighted by 1/U_k" },
  { file: "src/propertyOps/FitParameters.cpp", line: 177, contains: "res = ok ? (r.T - tData_exp[k]) * (weights ? (*weights)[k] : 1.0) : 1.0e3;" },
  { file: "src/propertyOps/FitParameters.cpp", line: 439, contains: "`weighting` is not" },
  { file: "bin/curate/property_grades.py", line: 26, contains: "CLASS_A_PCT = (5.0, 10.0, 20.0)" },
  { file: "bin/curate/property_grades.py", line: 28, contains: "CLASS_C_K = (1.0, 2.0, 4.0)" },
  { file: "bin/curate/pairs_c283.py", line: 94, contains: "GRADE_K" },
  { file: "bin/curate/pairs_c283.py", line: 155, contains: "def cap_grade" },
  { file: "bin/curate/pairs_c283.py", line: 170, contains: "NOT_PROMOTED_GRADES" },
  { file: "docs/design/binary-pairs-from-open-measurements.md", line: 1335, contains: "Rule 3 (severe records out" },
  { file: "bin/curate/check_regressed_pairs.py", line: 38, contains: "ONE LIQUID WHERE THE EVIDENCE SAYS ONE" },
  { file: "docs/design/from-a-database-to-binary-parameters.md", line: 189, contains: "Review is not validation" },
  { file: "src/propertyOps/FitParameters.cpp", line: 412, contains: "\"P_bubble\"" },
  { file: "src/propertyOps/LleResidual.H", line: 102, contains: "T_bubble+LLE" },
  { file: "data/standards/parameters/NRTL/nButanol-water.dat", line: 26, contains: "tie lines" },
  { file: "src/propertyOps/FitParameters.cpp", line: 3240, contains: "residual_rel" },
];

/** The problems at the end of the chapter, optional; each names the section
 *  it rests on and carries a hint that points there. */
export const DP_QUIZ: readonly QuizQuestion[] = [
  {
    id: "identifier", steps: [4],
    q: "By which identifier is a compound of a measurement archive joined to a catalogue component?",
    options: [
      "By its common name",
      "By its InChIKey, since names repeat and the archive carries no CAS number",
      "By its molar mass",
      "By the closest molecular formula",
    ],
    correct: 1,
    hint: "Two isomers share a formula and a molar mass; consider which identifier separates them.",
    hintStep: 4,
    feedback: "Names repeat and isomers share a formula, so the pipeline joins through a table of InChIKeys "
      + "and sets aside a pair it is unable to join.",
  },
  {
    id: "usable-block", steps: [5],
    q: "Which block of measurements is admissible for the regression of a binary pair?",
    options: [
      "A block that reports the vapour composition only",
      "A bubble temperature at a stated pressure, or a bubble pressure at a stated temperature, with an uncertainty on each point and at least five interior points",
      "A block whose held temperature varies from point to point",
      "A block with repeated observations",
    ],
    correct: 1,
    hint: "The regression computes a bubble point at each measured liquid composition; consider what each point has to state.",
    hintStep: 5,
    feedback: "The reader rejects a vapour composition with no liquid one, a varying held temperature and a "
      + "repeated observation; the pipeline adds the uncertainty, the interior points and the pressure ceiling.",
  },
  {
    id: "all-labs", steps: [6],
    q: "Why does the pipeline regress all laboratories together and hold none out?",
    options: [
      "A partition by laboratory measured the disagreement between laboratories, which exceeds their stated uncertainties, and not the model",
      "Each pair has been measured by one laboratory only",
      "A held-out set is excluded by the file format",
      "The search converges only on the complete set",
    ],
    correct: 0,
    hint: "Consider what the residual of a held-out laboratory contains besides the error of the model.",
    hintStep: 6,
    feedback: "A partition by laboratory tested the agreement of the measurements, so every admissible study "
      + "is regressed and the grade is in-sample.",
  },
  {
    id: "largest-error", steps: [7, 8],
    q: "Why is the grade taken on the largest residual over the kept points and not on their average?",
    options: [
      "The worst point governs a prediction at the end of the range, and a small sum of squares may hide it",
      "The average of the residuals is unavailable from the run",
      "The largest residual is always the smallest of the set",
      "Outliers are always kept in the regression",
    ],
    correct: 0,
    hint: "Compare what the first stage minimises with what the second stage minimises.",
    hintStep: 7,
    feedback: "Least squares locates the minimum; the second stage then minimises the largest scaled residual, "
      + "and the acceptance grade is set by the largest residual in kelvin or per cent.",
  },
  {
    id: "record-proves", steps: [10],
    q: "Which statement is outside what a curated binary-pair record establishes?",
    options: [
      "The articles the pair rests on",
      "That the pair predicts another laboratory, another pressure or a third component",
      "The grade of the regression and the residual it was taken on",
      "The review status",
    ],
    correct: 1,
    hint: "The grade is in-sample; consider which of the four statements concerns data outside the regression.",
    hintStep: 10,
    feedback: "The record states its evidence.  Its grade is the residual of the fitted points, and a review "
      + "by a person or a model is distinct from a validation.",
  },
];
