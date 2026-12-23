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
  The `sle-pair` chapter, as DATA (DEV.md 4c C316; handbook form, C535): a
  binary activity-model pair obtained INDIRECTLY, from the solubility of a
  solid.  Prose rots with nothing failing and data can be asserted.

  Every number written into the prose below is recomputed by
  tests/slePair.test.ts from slePairData.ts and slePairMath.ts and held to
  the printed digits; a number that moves fails that test, not a reader.
  Every claim about the ENGINE carries the file and line it was read at, and
  the same test reads each line back (SLE_ENGINE_SOURCES); the chapter's
  prose names the file, never the line.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import { formatSig } from "../../state/displayUnits.js";
import { CP_CRYSTAL, CP_LIQUID, FUSION_WANG, FUSION_YANG, SOLVENTS } from "./slePairData.js";
import {
  deltaCpAt, dCpTerm, gammaFromSolubility, lnIdealSolubility, measuredSaturationTemperature,
  saturationTemperature, R_GAS,
} from "./slePairMath.js";
export type { LessonStep, SymbolGloss };

/** One engine claim and the line it was read at; the test reads it back. */
export interface EngineSource { file: string; line: number; contains: string; claim: string }

export const SLE_ENGINE_SOURCES: readonly EngineSource[] = [
  { file: "src/thermo/activityCoefficient/NRTL.cpp", line: 410,
    contains: "scalar t = a(i,j) + b(i,j) / T;",
    claim: "the engine's NRTL builds tau_ij = a_ij + b_ij/T; this chapter's fit uses a_ij = 0" },
  { file: "src/thermo/activityCoefficient/NRTL.cpp", line: 449,
    contains: "lnGamma[i] = termA + termB;",
    claim: "ln gamma_i is the sum of the two NRTL terms; slePairMath.ts transcribes the "
      + "loop and a test holds it to the engine's printed gamma to 1e-10" },
  { file: "src/thermo/phase/SolidPhase.H", line: 46,
    contains: "f_solid(T) = Psat(T) * exp(-dG_fus(T) / (R T))",
    claim: "the engine's crystallising solid is the same condition, written as a fugacity" },
  { file: "src/thermo/phase/SolidPhase.H", line: 132,
    contains: "THE NEGLECTED HEAT-CAPACITY TERM",
    claim: "a crystal on the dHfus law drops the dCp term and announces it" },
  { file: "src/thermo/phase/SolidPhase.H", line: 113,
    contains: "Murphy & Koop 2005 eqs. (7) and (10)",
    claim: "water's fusion Gibbs energy is Murphy & Koop, heat-capacity term included" },
  { file: "src/unitOperations/flash/IsothermalFlash.cpp", line: 197,
    contains: "FlashSolution solveSLE(",
    claim: "the flash has a liquid + crystallising-solid branch (used today for ice)" },
  { file: "src/propertyOps/FitParameters.cpp", line: 422,
    contains: "kind != \"T_bubble\" && kind != \"P_bubble\"",
    claim: "the engine's pair fitter reads bubble-point and liquid-liquid evidence only: "
      + "the solubility of a solid is outside its residual kinds" },
];

const sig3 = (v: number) => formatSig(v, 3);
const W = { Tfus: FUSION_WANG.Tfus, dHfus: FUSION_WANG.dHfus };
const Y = { Tfus: FUSION_YANG.Tfus, dHfus: FUSION_YANG.dHfus };
const xidW = Math.exp(lnIdealSolubility(298.15, W));
const xidY = Math.exp(lnIdealSolubility(298.15, Y));
const dcp = deltaCpAt(FUSION_WANG.Tfus, CP_CRYSTAL, CP_LIQUID).dCp;
const cpW = { ...W, dCp: dcp };
const ACETONE = SOLVENTS.find((s) => s.id === "acetone")!;
const CYCLO = SOLVENTS.find((s) => s.id === "cyclohexane")!;
const xAcetone298 = ACETONE.points.find((p) => p.T === 298.15)!.x1;
const gammaAcetone298 = xidW / xAcetone298;
const TsatIdeal = saturationTemperature(0.1, null, W);
const TsatMeasured = measuredSaturationTemperature(CYCLO.points, 0.1);

/** The opening paragraph: the chapter's summary. */
export const SLE_OPENING =
  "The solubility of a crystalline solid in a liquid measures the activity coefficient of the "
  + "solid in that liquid.  At saturation the solid's chemical potential is the same in the crystal "
  + "and in the solution; referred to the pure subcooled liquid, the condition is "
  + "x₁γ₁ = exp(−ΔG_fus/RT), and its right-hand side depends on the solid alone.  A measured "
  + "solubility therefore gives γ₁ at one temperature and one composition, and a series of them "
  + "gives two NRTL parameters by least squares.  This chapter derives the relation, evaluates it "
  + "for benzoic acid in four solvents, sets it beside the engine's own crystallizing-solid "
  + "condition for ice, and states what a pair obtained in this way fixes and what it leaves open.";

export const SLE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Saturation condition of a solid in a liquid",
    body: "A crystal in contact with a solution is at equilibrium when the {@chemical-potential|chemical potential} of the "
      + "solute is the same in the two phases.  The liquid-phase potential is written from a "
      + "reference that is convenient to reason about: the pure solute as a liquid at the same "
      + "temperature and pressure, even below its melting point, where this liquid is "
      + "hypothetical (subcooled).  The pressure dependence of the crystal is neglected.  The "
      + "difference of the two pure potentials is the {@gibbs-energy|Gibbs energy} of fusion, and the condition "
      + "becomes one line: the activity of the solute equals the ratio of the crystal's {@fugacity|fugacity} "
      + "to that of the pure liquid.  The solvent does not appear on the right-hand side; "
      + "whatever it does to the solubility passes through \\(\\gamma_1\\), which is why a "
      + "solubility measures an {@activity-coefficient|activity coefficient}.  A solution that holds more solute than this "
      + "condition allows is {@supersaturation|supersaturated}, and crystals can form.  The treatment is that of the solubility of "
      + "solids in liquids in Prausnitz, Lichtenthaler and Gomes de Azevedo, Molecular "
      + "Thermodynamics of Fluid-Phase Equilibria (3rd ed.).",
    formula: String.raw`x_1\,\gamma_1 \;=\; \frac{f_1^\mathrm{S}(T)}{f_1^\mathrm{L}(T)} \;=\; \exp\!\left(-\frac{\Delta G_\mathrm{fus}(T)}{R\,T}\right)`,
    where: [
      { sym: "x_1", means: "The mole fraction of the dissolved solid (component 1) in the saturated liquid: the solubility." },
      { sym: "\\gamma_1", means: "The activity coefficient of the solid in the solution, referred to the pure subcooled liquid: 1 for an ideal solution." },
      { sym: "f_1^\\mathrm{S}", means: "The fugacity of the pure crystal at T.", unit: "Pa" },
      { sym: "f_1^\\mathrm{L}", means: "The fugacity of the pure solute as a liquid at the same T (hypothetical below the melting point).", unit: "Pa" },
      { sym: "\\Delta G_\\mathrm{fus}", means: "The Gibbs energy of melting one mole of the crystal at T: positive below the melting point, zero at it.", unit: "J/mol" },
      { sym: "R", means: "The gas constant, 8.314462618 J/(mol·K).", unit: "J/(mol K)" },
      { sym: "T", means: "The temperature of the saturated solution.", unit: "K" },
      { sym: "\\mu_1^\\mathrm{S}", means: "The chemical potential of the pure crystal.", unit: "J/mol" },
      { sym: "\\mu_1^\\mathrm{L}", means: "The chemical potential of the pure solute as a subcooled liquid.", unit: "J/mol" },
    ],
    derivation: [
      { step: "Equality of the solute's chemical potential in the crystal and in the solution, the latter written from the pure liquid:",
        eq: String.raw`\mu_1^\mathrm{S}(T) = \mu_1^\mathrm{L}(T) + R\,T\ln(x_1\gamma_1)` },
      { step: "With the Gibbs energy of fusion defined as the difference of the pure potentials:",
        eq: String.raw`\Delta G_\mathrm{fus}(T) = \mu_1^\mathrm{L}(T) - \mu_1^\mathrm{S}(T) \quad\Rightarrow\quad \ln(x_1\gamma_1) = -\frac{\Delta G_\mathrm{fus}(T)}{R\,T}` },
    ],
    note: "In the engine: the crystallizing solid of src/thermo/phase/SolidPhase.H is this condition written "
      + "as a fugacity, f = Psat exp(−ΔG_fus/RT).  Psat cancels between the two phases, so the flash "
      + "solves x₁γ₁ = exp(−ΔG_fus/RT) directly; today the record that declares such a solid is ice.",
  },
  {
    n: 2,
    title: "Gibbs energy of fusion",
    body: "\\(\\Delta G_\\mathrm{fus}\\) at T is not measured directly.  It is built from what is "
      + "measured at the melting point, the temperature \\(T_\\mathrm{fus}\\) and the enthalpy "
      + "\\(\\Delta H_\\mathrm{fus}\\) (both read by differential scanning calorimetry), carried "
      + "to T along a path through the melting point.  The heat capacities of the liquid and of "
      + "the crystal differ by \\(\\Delta C_p\\), taken constant below the melting point, and "
      + "that difference adds the second term.",
    formula: String.raw`-\frac{\Delta G_\mathrm{fus}(T)}{R\,T} = -\frac{\Delta H_\mathrm{fus}}{R}\left(\frac{1}{T}-\frac{1}{T_\mathrm{fus}}\right) + \frac{\Delta C_p}{R}\left(\frac{T_\mathrm{fus}}{T}-1+\ln\frac{T}{T_\mathrm{fus}}\right)`,
    where: [
      { sym: "\\Delta H_\\mathrm{fus}", means: "The molar enthalpy of fusion of the crystal, measured at its melting point.", unit: "J/mol" },
      { sym: "T_\\mathrm{fus}", means: "The melting temperature of the crystal (taken equal to its {@triple-point|triple point}; the difference is a few millikelvin).", unit: "K" },
      { sym: "\\Delta C_p", means: "The molar heat capacity of the liquid minus that of the crystal, at the melting point, taken constant below it.", unit: "J/(mol K)" },
      { sym: "\\Delta H", means: "The enthalpy of melting at T (liquid minus crystal), along the path of the derivation.", unit: "J/mol" },
      { sym: "\\Delta S", means: "The {@entropy|entropy} of melting at T, along the same path.", unit: "J/(mol K)" },
    ],
    derivation: [
      { step: "Along the path crystal at T, crystal at the melting point, liquid there, liquid back at T, with the heat capacities constant:",
        eq: String.raw`\Delta H(T) = \Delta H_\mathrm{fus} + \Delta C_p\,(T - T_\mathrm{fus}), \qquad \Delta S(T) = \frac{\Delta H_\mathrm{fus}}{T_\mathrm{fus}} + \Delta C_p \ln\frac{T}{T_\mathrm{fus}}` },
      { step: "Then \\(\\Delta G = \\Delta H - T\\,\\Delta S\\), divided by \\(-R\\,T\\):",
        eq: String.raw`-\frac{\Delta G_\mathrm{fus}(T)}{R\,T} = -\frac{\Delta H_\mathrm{fus}}{R}\left(\frac{1}{T}-\frac{1}{T_\mathrm{fus}}\right) + \frac{\Delta C_p}{R}\left(\frac{T_\mathrm{fus}}{T}-1+\ln\frac{T}{T_\mathrm{fus}}\right)` },
    ],
  },
  {
    n: 3,
    title: "Ideal solubility",
    body: "With \\(\\gamma_1 = 1\\) and the heat-capacity term dropped, what remains is the ideal "
      + "solubility.  It depends on the two measured numbers of the solid and on T, and on "
      + "nothing else: it is the same in every solvent.  On a plot of \\(\\ln x\\) against "
      + "\\(1/T\\) it is a straight line of slope \\(-\\Delta H_\\mathrm{fus}/R\\) that reaches "
      + "\\(x = 1\\) at the melting point.  For benzoic acid (Wang, Lai & Chen 2010: 396.08 K, "
      + "18.05 kJ/mol) it is " + sig3(xidW) + " at 298.15 K.  A second laboratory (Yang, Thati & Rasmuson "
      + "2012: 394.95 K, 16.82 kJ/mol) gives " + sig3(xidY) + ": the two measured fusion enthalpies "
      + "differ by " + Math.round(100 * (FUSION_WANG.dHfus / FUSION_YANG.dHfus - 1)) + " %, and the ideal solubility by "
      + Math.round(100 * (xidY / xidW - 1)) + " %.  Every activity coefficient extracted from a "
      + "solubility carries that spread.",
    formula: String.raw`\ln x_1^\mathrm{id} = -\frac{\Delta H_\mathrm{fus}}{R}\left(\frac{1}{T}-\frac{1}{T_\mathrm{fus}}\right)`,
    where: [
      { sym: "x_1^\\mathrm{id}", means: "The ideal solubility: the mole fraction a saturated ideal solution would hold (γ = 1, ΔCp term dropped)." },
    ],
  },
  {
    n: 4,
    title: "Heat-capacity term",
    body: "Yang, Thati & Rasmuson (2012) measured the heat capacity of crystalline benzoic acid "
      + "up to 369 K and of the liquid from 407 K.  A straight line through each, extrapolated "
      + "to the melting point, gives \\(\\Delta C_p\\) = " + sig3(dcp) + " J/(mol·K).  The term it adds to "
      + "\\(\\ln x_1^\\mathrm{id}\\) is " + sig3(dCpTerm(298.15, cpW)) + " at 298.15 K, a factor "
      + sig3(Math.exp(dCpTerm(298.15, cpW))) + " on the solubility, and "
      + sig3(dCpTerm(Math.max(...CYCLO.points.map((p) => p.T)), cpW)) + " at "
      + Math.max(...CYCLO.points.map((p) => p.T)) + " K, the warmest measurement.  The relations of this chapter "
      + "neglect it; the engine's crystallizing solid does too for any crystal but ice, whose law "
      + "(Murphy and Koop 2005) carries it, so for water the relation without the term differs from the engine's saturation value, "
      + "by the difference that Example 1 gives at each temperature.  The consequence is exact: every "
      + "\\(\\gamma_1\\) extracted without the term is the true one divided by the exponential of "
      + "the term, and a fitted pair absorbs that.  Such a pair is correct when used again with "
      + "the same neglect, inside a model that omits \\(\\Delta C_p\\), and is wrong by up to that "
      + "factor in one that includes it.",
    formula: String.raw`\ln\gamma_1^\mathrm{extracted} = \ln\gamma_1 - \frac{\Delta C_p}{R}\left(\frac{T_\mathrm{fus}}{T}-1+\ln\frac{T}{T_\mathrm{fus}}\right)`,
    where: [
      { sym: "\\gamma_1^\\mathrm{extracted}", means: "The activity coefficient a measurement yields when the ΔCp term is left out of the ideal solubility." },
    ],
    note: "In the engine: a crystal on the dHfus law announces the neglect with its size as |T − T_fus| "
      + "(src/thermo/phase/SolidPhase.H, the neglected heat-capacity term); ice does not, its law carries the term.",
  },
  {
    n: 5,
    title: "Activity coefficient from a measured solubility",
    body: "At saturation \\(x_1\\gamma_1 = x_1^\\mathrm{id}\\), so each measured point gives one "
      + "activity coefficient: the ideal solubility at the temperature of the measurement divided "
      + "by the measured solubility.  A value above 1 means that the solvent holds the solid less "
      + "strongly than an ideal solution would (the solid dissolves less than ideally); below 1, "
      + "more strongly.  Benzoic acid in acetone gives \\(\\gamma_1\\) from "
      + sig3(Math.min(...gammaFromSolubility(ACETONE.points, W).map((p) => p.gamma1))) + " to "
      + sig3(Math.max(...gammaFromSolubility(ACETONE.points, W).map((p) => p.gamma1)))
      + " over the eleven points of Long et al. (2010): acetone accepts the acid's hydrogen bond.  "
      + "In cyclohexane it gives " + sig3(gammaFromSolubility(CYCLO.points, W)[0]!.gamma1) + " at 283 K: the acid "
      + "lacks a hydrogen-bond partner there and stays as its own dimer.",
    formula: String.raw`\gamma_1 = \frac{x_1^\mathrm{id}(T)}{x_1^\mathrm{meas}}`,
    where: [
      { sym: "x_1^\\mathrm{meas}", means: "The measured solubility at T." },
    ],
  },
  {
    n: 6,
    title: "Two NRTL parameters from the activity coefficients",
    body: "The {@nrtl|NRTL} model (Renon & Prausnitz 1968) writes \\(\\ln\\gamma_1\\) of a binary as a "
      + "function of composition and temperature through two interaction energies.  Here the "
      + "non-randomness \\(\\alpha\\) is held at 0.3 and \\(b_{12}\\) and \\(b_{21}\\) are fitted, "
      + "in the form the engine evaluates with \\(a_{ij}\\) set to zero, by least squares on "
      + "\\(\\ln\\gamma_1\\).  The minimization is Levenberg-Marquardt with a central-difference "
      + "{@jacobian|Jacobian}, started from a grid of 49 pairs of b between −600 and 1800 K; the lowest sum "
      + "of squares is kept.  Every fourth measurement is held out of the fit and only predicted "
      + "afterwards.  The {@residual|residual} on the points the fit saw is in-sample; the residual on the "
      + "points it did not see is held-out, and only the second could contradict the pair.",
    formula: String.raw`\begin{aligned}
\ln\gamma_1 &= x_2^2\left[\tau_{21}\left(\frac{G_{21}}{x_1+x_2G_{21}}\right)^2 + \frac{\tau_{12}\,G_{12}}{(x_2+x_1G_{12})^2}\right]\\
\tau_{12} &= \frac{b_{12}}{T},\quad \tau_{21} = \frac{b_{21}}{T},\quad G_{ij} = \exp(-\alpha\,\tau_{ij})\\
\min_{b_{12},\,b_{21}} &\sum_k \left(\ln\gamma_{1,k}^\mathrm{NRTL} - \ln\gamma_{1,k}\right)^2
\end{aligned}`,
    where: [
      { sym: "x_2", means: "The mole fraction of the solvent, 1 − x₁." },
      { sym: "\\tau_{12}", means: "The dimensionless interaction parameter of the pair, indices in the engine's order (τ_ij = a_ij + b_ij/T, here a_ij = 0)." },
      { sym: "\\tau_{21}", means: "As τ₁₂, with the indices swapped." },
      { sym: "G_{12}", means: "exp(−α τ₁₂): the local-composition weight." },
      { sym: "G_{21}", means: "exp(−α τ₂₁)." },
      { sym: "G_{ij}", means: "Either of the two weights." },
      { sym: "\\tau_{ij}", means: "Either of the two interaction parameters." },
      { sym: "b_{12}", means: "The fitted interaction energy over R, solute around solvent.", unit: "K" },
      { sym: "b_{21}", means: "The fitted interaction energy over R, solvent around solute.", unit: "K" },
      { sym: "\\alpha", means: "The NRTL non-randomness, held at 0.3 unless the control is changed." },
      { sym: "\\gamma_{1,k}", means: "The activity coefficient extracted from measurement k (the previous section)." },
      { sym: "\\gamma_{1,k}^\\mathrm{NRTL}", means: "The model's value at the same T and x₁." },
      { sym: "k", means: "The index of a fitted measurement." },
    ],
    note: "In the engine: the NRTL loop is the one of src/thermo/activityCoefficient/NRTL.cpp, "
      + "transcribed and held to the engine's printed γ.  The pair fitter of src/propertyOps/FitParameters.cpp "
      + "reads {@bubble-point|bubble-point} and liquid-liquid evidence, so this regression is evaluated in this chapter's arithmetic.",
  },
  {
    n: 7,
    title: "Solubility predicted from a pair",
    body: "A fitted pair returns a solubility by solving the saturation condition for \\(x_1\\) at "
      + "the temperature of interest, since \\(\\gamma_1\\) itself depends on \\(x_1\\).  The "
      + "left-hand side is evaluated on a logarithmic grid of \\(x_1\\) from 1e-8 to 1, and the "
      + "first sign change met from the dilute side, the branch the measurements sampled, is "
      + "refined by bisection.  More than one sign change means that the pair predicts two "
      + "saturated liquids at that temperature (a liquid-liquid split).  The temperature of "
      + "saturation of a given composition is found in the same way, solving in T.  The "
      + "melting point enters only through the ideal solubility: a solid that melts higher, with the same "
      + "enthalpy of fusion, is less soluble in the same solvent with the same pair.",
    formula: String.raw`\ln x_1 + \ln\gamma_1(x_1,T) = \ln x_1^\mathrm{id}(T)`,
    where: [],
  },
  {
    n: 8,
    title: "Composition range fixed by the measurements",
    body: "Every point lies on the saturation line, so it reports \\(\\gamma_1\\) only where the "
      + "solution is saturated: in acetone between \\(x_1\\) = "
      + sig3(Math.min(...ACETONE.points.map((p) => p.x1))) + " and "
      + sig3(Math.max(...ACETONE.points.map((p) => p.x1))) + ", over "
      + Math.round(Math.max(...ACETONE.points.map((p) => p.T)) - Math.min(...ACETONE.points.map((p) => p.T)))
      + " K.  No point measures \\(\\gamma_2\\), the solvent's coefficient, or the acid-rich end.  Two pairs "
      + "that agree on every measurement can differ there by {@order-of-magnitude|orders of magnitude}: the pair fitted to "
      + "the cold half of the acetone data reproduces that half, and predicts \\(\\gamma_2^\\infty\\) at "
      + "320 K far larger than the pair fitted to the training points, which span the whole range (the table of this section gives both).  A pair obtained from solubility alone describes the solvent-rich side it was "
      + "measured on and extrapolates to the other end.",
    formula: String.raw`\gamma_2^\infty = \lim_{x_1 \to 1} \gamma_2`,
    where: [
      { sym: "\\gamma_2", means: "The activity coefficient of the solvent in the solution." },
      { sym: "\\gamma_2^\\infty", means: "The solvent's {@infinite-dilution-activity-coefficient|activity coefficient at infinite dilution} in the molten solid: the acid-rich end." },
    ],
  },
];

export const SLE_LIMITS: readonly LessonLimit[] = [
  { id: "pure-crystal", title: "Pure crystal",
    body: "The lattice holds the solute only (no solid solution) and no solvate forms.  A solid "
      + "that crystallizes with solvent has a different \\(\\Delta H_\\mathrm{fus}\\) and "
      + "melting point, and the extracted \\(\\gamma_1\\) would be wrong by the difference." },
  { id: "one-polymorph", title: "One solid form",
    body: "The fusion data and the solubility must belong to the same polymorph.  Benzoic "
      + "acid has one stable form at these temperatures; many pharmaceuticals have several." },
  { id: "no-dcp", title: "Neglected heat-capacity term",
    body: "As the section on the heat-capacity term states, with its size at each measured temperature in Example 4.  "
      + "The pair absorbs the omission and is consistent only with a model that omits it too." },
  { id: "nrtl-form", title: "NRTL form with two parameters",
    body: "τ = b/T with a = 0 and α fixed.  Residuals that form a pattern instead of scattering "
      + "about zero show that the form cannot follow the data: cyclohexane, where the acid "
      + "dimerizes, shows it." },
  { id: "one-lab", title: "One laboratory",
    body: "All four solubility series come from one article.  By the grading rule of the catalogue, a pair "
      + "fitted to one laboratory's evidence is graded no better than a warning whatever its "
      + "residual (singleLaboratory cap): the held-out residual tests the pair against that "
      + "laboratory's other points, and a second laboratory would test it against another." },
  { id: "eutectic", title: "Solvent crystal and eutectic",
    body: "The solvent's own crystal (cyclohexane freezes at about 280 K, acetic acid at "
      + "about 290 K) is outside the model, so the curve is drawn only where the measurements "
      + "lie, and its continuation to the melting point is dashed as an extrapolation of the pair." },
  { id: "transcribed-data", title: "Transcribed data",
    body: "The solubilities and fusion data were transcribed from the NIST/TRC ThermoML Archive "
      + "(doi:10.18434/mds2-2422) and have not been compared with the articles' own tables; the "
      + "DOIs, authors, titles, volumes and pages were checked on Crossref (2026-11-11).  The "
      + "solubility uncertainties are the archive's combined expanded values (95 %): about 2 % of "
      + "x₁ in acetone, 2-propanol and acetic acid, about 5 % in cyclohexane." },
];

const f1 = (v: number) => formatSig(v, 3);
const ratio = xidY / xidW;
const unitSlip = Math.exp(-(FUSION_WANG.dHfus / 1000) / R_GAS * (1 / 298.15 - 1 / FUSION_WANG.Tfus));
const noTfus = Math.exp(-FUSION_WANG.dHfus / (R_GAS * 298.15));
const flipped = Math.exp(+(FUSION_WANG.dHfus / R_GAS) * (1 / 298.15 - 1 / FUSION_WANG.Tfus));
const dHratio = FUSION_WANG.dHfus / FUSION_YANG.dHfus;
const cpFactor = Math.exp(dCpTerm(298.15, cpW));
const cpFactorHot = Math.exp(dCpTerm(342.8, cpW));
const dTsat = TsatMeasured - TsatIdeal;

export const SLE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "solvent-role", steps: [1, 5],
    q: "In the saturation condition x1 gamma1 = exp(-dG_fus / RT), where does the solvent enter?",
    options: [
      "Through the melting point of the crystal on the right-hand side",
      "Only through gamma1, so that a measured solubility is a measurement of an activity coefficient",
      "Through the fusion enthalpy, which differs from solvent to solvent",
      "In no way, so that every solvent gives the same solubility",
    ],
    correct: 1,
    feedback: "The right-hand side belongs to the crystal alone; everything the solvent does goes "
      + "through gamma1, so dividing the ideal solubility by the measured one yields gamma1 "
      + "(steps 1 and 5).",
  },
  {
    id: "ideal-solubility", steps: [2, 3],
    q: "Benzoic acid melts at 396.08 K with an enthalpy of fusion of 18.05 kJ/mol.  With gamma1 = 1 and "
      + "the heat-capacity term neglected, what is its ideal solubility (mole fraction) at 298.15 K?",
    options: [
      "About " + f1(unitSlip) + ", the value obtained when the enthalpy is entered in kJ/mol instead of J/mol",
      "About " + f1(noTfus) + ", the value obtained when the melting-point term is omitted",
      "About " + f1(xidW),
      "About " + f1(flipped) + ", the value obtained with the sign of the exponent reversed",
    ],
    correct: 2,
    feedback: "ln x = -(18 050 / 8.314)(1/298.15 - 1/396.08) = " + f1(lnIdealSolubility(298.15, W))
      + ", so x = " + f1(xidW) + " (ideal solubility).  The other values come from a unit slip, from omitting "
      + "1/T_fus, and from the wrong sign; the last exceeds 1, which no mole fraction does.",
  },
  {
    id: "ideal-solid", steps: [3],
    q: "A second laboratory reports T_fus = 394.95 K and an enthalpy of fusion of 16.82 kJ/mol for the "
      + "same acid, " + Math.round(100 * (dHratio - 1)) + " % lower than the first.  By what factor does the ideal "
      + "solubility at 298.15 K change?",
    options: [
      "None: the ideal solubility is a property of the solvent",
      "A factor " + f1(1 / dHratio) + ", the ratio of the enthalpies",
      "A factor " + f1(1 / ratio) + ", a decrease",
      "A factor " + f1(ratio) + ", an increase, larger than the change in the enthalpy",
    ],
    correct: 3,
    feedback: "The ideal solubility is " + f1(xidY) + " against " + f1(xidW) + ": a factor " + f1(ratio)
      + ", because the enthalpy enters an exponent.  Each activity coefficient extracted from it carries "
      + "the same factor.",
  },
  {
    id: "dcp", steps: [4],
    q: "With Delta Cp = " + sig3(dcp) + " J/(mol K), by what factor does the neglect of the heat-capacity term "
      + "make the ideal solubility of benzoic acid too small at 298.15 K, and what follows for a pair fitted "
      + "to the extracted coefficients?",
    options: [
      "A factor " + f1(cpFactor) + "; the pair is consistent only inside a model that neglects the term too",
      "A factor " + f1(cpFactorHot) + "; the pair is correct in every model",
      "A factor " + f1(1 / cpFactor) + "; the pair is wrong in every model, including those that neglect the term",
      "No change: the term vanishes at 298.15 K",
    ],
    correct: 0,
    feedback: "The term is (dCp/R)(T_fus/T - 1 + ln(T/T_fus)) = " + f1(dCpTerm(298.15, cpW))
      + " in ln x, a factor " + f1(cpFactor) + " (" + f1(cpFactorHot) + " at 342.8 K).  The extracted gamma is "
      + "the true one divided by that factor, so the pair compensates and is right only when used with "
      + "the same neglect.",
  },
  {
    id: "gamma-acetone", steps: [5],
    q: "In acetone at 298.15 K the measured solubility of benzoic acid is " + f1(xAcetone298)
      + " (mole fraction).  With the ideal solubility of " + f1(xidW) + ", what is gamma1, and "
      + "does acetone hold the acid more or less strongly than an ideal solution?",
    options: [
      "gamma1 = " + f1(xidW * xAcetone298) + ", the product of the two",
      "gamma1 = " + f1(xAcetone298 / xidW) + ", less strongly",
      "gamma1 = " + f1(gammaAcetone298) + ", more strongly",
      "gamma1 = 1, because the solution is saturated",
    ],
    correct: 2,
    feedback: "gamma1 = x_ideal / x_measured = " + f1(xidW) + " / " + f1(xAcetone298) + " = "
      + f1(gammaAcetone298) + ", below 1: the solvent holds the acid, which dissolves more than "
      + "ideally.",
  },
  {
    id: "saturation-temperature", steps: [3, 5],
    q: "An ideal solution of benzoic acid with x1 = 0.1 saturates at " + f1(TsatIdeal)
      + " K.  In cyclohexane the measurements (interpolated in ln x against 1/T) place the saturation "
      + "of x1 = 0.1 at a different temperature.  By how much?",
    options: [
      "About " + f1(Math.abs(dTsat) / 3) + " K higher",
      "About " + f1(Math.abs(dTsat) * 2) + " K higher",
      "About " + f1(Math.abs(dTsat)) + " K lower",
      "About " + f1(Math.abs(dTsat)) + " K higher",
    ],
    correct: 3,
    feedback: "In cyclohexane gamma1 > 1: the acid dissolves less than ideally, so the solution must be "
      + "warmer to hold x1 = 0.1.  The measurements give " + f1(TsatMeasured) + " K against "
      + f1(TsatIdeal) + " K, " + f1(dTsat) + " K higher (steps 3 and 5).",
  },
  {
    id: "held-out", steps: [6, 8],
    q: "Two NRTL pairs reproduce every saturation measurement equally well.  Why may they still "
      + "disagree strongly elsewhere?",
    options: [
      "One of them must have been fitted with the wrong alpha",
      "The measurements lie only on the saturation line, so they constrain neither the solvent's coefficient nor the acid-rich end",
      "The in-sample residual of NRTL is always large",
      "Held-out points always contradict a fit to solubility",
    ],
    correct: 1,
    feedback: "Solubility points report gamma1 only where the solution is saturated, over a narrow "
      + "composition range; the pairs differ where nothing was measured, such as gamma2 at infinite "
      + "dilution in the melt.  Only held-out points could contradict a pair, and only inside that "
      + "range (steps 6 and 8).",
  },
];
