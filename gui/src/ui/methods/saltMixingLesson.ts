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
  Salt mixtures, as a handbook chapter (C535 rollout, step 6): the solubility
  product, the common-ion effect, the Pitzer mixing terms theta and psi and
  their estimation from a measured ternary solubility curve, the in-sample
  and held-out error of that estimate, the eutonic point, other salts and a
  cooling crystallisation.

  Sources read for this chapter: Farelo, von Brachel & Offermann (1993) and
  Farelo, Fernandes & Avelino (2005) (the measured rows, in the tables the
  chapter names), Pitzer & Kim (1974) Table I.  The engine's Pitzer sums are
  src/thermo/electrolyte/PitzerHMW.cpp; the engine's fit of theta and psi is
  the operation electrolyteMixingFit of src/propertyOps/.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonLimit, LessonStep, SymbolGloss };

/** The opening paragraph of the chapter: its summary. */
export const SALT_MIXING_OPENING =
  "Two salts that share an ion dissolve less together than apart, and the "
  + "single-salt Pitzer parameters predict most of that effect. What they "
  + "leave over is carried by two mixing parameters, \\(\\theta\\) for the "
  + "meeting of two unlike cations and \\(\\psi\\) for two cations near an "
  + "anion, which no measurement of one salt contains. At a measured "
  + "saturated composition they enter the activity residual linearly, so "
  + "a measured solubility curve fixes them by least squares. This chapter "
  + "treats NaCl + KCl + water (293 to 345 K, Farelo et al. 1993): the "
  + "solubility product, the common-ion effect, the Pitzer mixing terms, "
  + "their estimation, the error of a value fitted at one temperature "
  + "when applied at another, the eutonic point and a cooling "
  + "crystallization.";

export const SALT_MIXING_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Solubility product",
    defines: [
      { id: "solubility-product", name: "Solubility product",
        terms: ["solubility product", "solubility products"] },
    ],
    body: "A crystal of the salt MX in contact with water dissolves until the "
      + "{@chemical-potential|chemical potential} of MX in solution equals that of the solid. On "
      + "the {@molality|molality} scale, with activity coefficients referred to infinite "
      + "dilution in water, that equality is one number per salt and per "
      + "temperature, the solubility product. It carries no information about "
      + "other solutes: a second salt acts only through the molalities it "
      + "adds and through the activity coefficients it changes. "
      + "For a salt alone the product reduces to the measured solubility "
      + "and the {@mean-ionic-activity-coefficient|mean ionic activity coefficient} at that molality.",
    formula: String.raw`\begin{aligned}
K_\mathrm{sp}(T) &= a_M\, a_X = m_M\, \gamma_M \; m_X\, \gamma_X\\
\text{one salt alone:}\quad K_\mathrm{sp}(T) &= \left(m_\mathrm{sat}\, \gamma_\pm\right)^2,
\qquad \gamma_\pm = \sqrt{\gamma_M \gamma_X}
\end{aligned}`,
    where: [
      { sym: "K_\\mathrm{sp}", means: "The solubility product of the salt "
        + "M X (here NaCl or KCl): the ion activity product at which the "
        + "solution is in equilibrium with the anhydrous crystal. It depends "
        + "on temperature only.", unit: "mol2/kg2 on the molality scale" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "a_M", means: "The activity of the cation M (Na⁺ or K⁺), "
        + "m_M γ_M on the molality scale." },
      { sym: "a_X", means: "The activity of the anion X (Cl⁻)." },
      { sym: "m_M", means: "Molality of the cation: moles per kilogram of "
        + "water, not of solution.", unit: "mol/kg water" },
      { sym: "m_X", means: "Molality of the anion. In NaCl + KCl it is the "
        + "sum of both salts' molalities.", unit: "mol/kg water" },
      { sym: "\\gamma_M", means: "Activity coefficient of the cation, "
        + "referred to infinite dilution in water (γ → 1 as m → 0)." },
      { sym: "\\gamma_X", means: "Activity coefficient of the anion, same "
        + "reference." },
      { sym: "m_\\mathrm{sat}", means: "The measured solubility of the salt "
        + "in pure water at T (Farelo et al. 1993, Table 1).",
        unit: "mol/kg water" },
      { sym: "\\gamma_\\pm", means: "The mean ionic activity coefficient: "
        + "the only combination of γ_M and γ_X a measurement can show." },
    ],
    note: "A salt that forms a hydrate (LiCl·H₂O, AlCl₃·6H₂O) has a product "
      + "that also contains the water activity. NaCl and KCl crystallize "
      + "anhydrous between 293 and 363 K, so the water activity does not "
      + "enter their products.",
  },
  {
    n: 2,
    title: "Two salts with one ion in common",
    body: "KCl added to a solution saturated with NaCl acts in two ways at "
      + "once. The chloride molality rises, so that the product stays at "
      + "K_sp the sodium molality must fall: the common-ion effect. The "
      + "{@ionic-strength|ionic strength} rises too, which changes every activity coefficient; "
      + "the sign of that second effect depends on the position of the "
      + "solution on its γ(I) curve, and a saturated brine is far from "
      + "dilute. Freezing the activity coefficients at their values in the "
      + "pure saturated solution isolates the first effect; the difference "
      + "between that result and the full model is the second.",
    formula: String.raw`\begin{aligned}
m_X &= m_M + m_N, \qquad I = \tfrac{1}{2}\sum_i z_i^2 m_i = m_X\\
K_{\mathrm{sp},M} &= m_M\,(m_M + m_N)\;\gamma_M\,\gamma_X
\end{aligned}`,
    derivation: [
      { step: "With the activity coefficients held at their values in the "
          + "pure saturated solution, the product of molalities is "
          + "unchanged from the binary: the product of the two ion "
          + "molalities equals the square of the binary solubility.",
        eq: String.raw`m_M\,(m_M + m_N) = m_\mathrm{sat}^2` },
      { step: "This is a quadratic in m_M; its positive root is the "
          + "solubility of NaCl in the presence of m_N of KCl.",
        eq: String.raw`m_M = \frac{-m_N + \sqrt{m_N^2 + 4\, m_\mathrm{sat}^2}}{2}` },
    ],
    where: [
      { sym: "m_N", means: "Molality of the second cation N (K⁺ when M is "
        + "Na⁺).", unit: "mol/kg water" },
      { sym: "I", means: "Ionic strength. For two 1:1 chlorides it equals "
        + "the chloride molality.", unit: "mol/kg water" },
      { sym: "z_i", means: "The charge number of ion i (+1 for Na⁺ and K⁺, "
        + "−1 for Cl⁻)." },
      { sym: "m_i", means: "Molality of ion i; the sum runs over every ion "
        + "in solution.", unit: "mol/kg water" },
      { sym: "K_{\\mathrm{sp},M}", means: "The solubility product of salt "
        + "M X, the one that is saturated on this branch.",
        unit: "mol2/kg2" },
    ],
    note: "The frozen-activity column of Example 2 evaluates the quadratic; "
      + "the full-model column solves the saturation condition with the "
      + "activity coefficients of the {@pitzer-equations|Pitzer} mixing terms re-evaluated at every composition.",
  },
  {
    n: 3,
    title: "Pitzer mixing terms",
    body: "Pitzer writes the excess Gibbs energy as a {@debye-huckel-limiting-law|Debye-Hückel} term plus "
      + "a virial series in the molalities. For each salt alone, three "
      + "parameters (β⁽⁰⁾, β⁽¹⁾, C^φ) are regressed from that salt's own "
      + "activity and osmotic data and are held in the catalogue. Two new "
      + "terms appear in the mixture, and only there: θ for the meeting of "
      + "Na⁺ and K⁺, ψ for a Na⁺-K⁺-Cl⁻ triplet. No single-salt "
      + "measurement contains them. With θ = ψ = 0 the single-salt "
      + "parameters predict the mixture; a measurement of the mixture "
      + "differs from that prediction by θ and ψ. For two ions of the same "
      + "charge the higher-order electrostatic term vanishes, so θ is the "
      + "whole cation-cation term. The activity coefficients follow by "
      + "differentiating the mixing part of the excess Gibbs energy.\n\n"
      + "The mixing terms of the catalogue belong to its set for waters near "
      + "25 °C, which is closed, so a new mixture is fitted in the case that "
      + "needs it, from its own data.",
    formula: String.raw`\begin{aligned}
\ln\gamma_M ={}& F + m_X\left(2B_{MX} + Z C_{MX}\right) + S_C
 + m_N\left(2\theta_{MN} + m_X\,\psi_{MNX}\right)\\
\ln\gamma_X ={}& F + m_M\left(2B_{MX} + Z C_{MX}\right) + m_N\left(2B_{NX} + Z C_{NX}\right)
 + S_C + m_M m_N\,\psi_{MNX}\\
B_{MX} ={}& \beta^{(0)}_{MX} + \beta^{(1)}_{MX}\, g\!\left(\alpha\sqrt{I}\right),
\qquad C_{MX} = C^{\phi}_{MX}/2,\qquad Z = 2 m_X
\end{aligned}`,
    derivation: [
      { step: "The mixing part of the excess Gibbs energy per kilogram of "
          + "water, in the convention of Pitzer (1973), for two cations of "
          + "equal charge and one anion, with the double sum over ordered "
          + "ion pairs and the triple sum over ordered triplets collected.",
        eq: String.raw`\frac{G^{\mathrm{ex}}_{\mathrm{mix}}}{w R T} = 2\, m_M m_N\,\theta_{MN} + m_M m_N m_X\,\psi_{MNX}` },
      { step: "The activity coefficient of an ion is the derivative of the "
          + "excess Gibbs energy with respect to its amount at fixed "
          + "water mass, that is, with respect to its molality in the "
          + "per-kilogram form.",
        eq: String.raw`\ln\gamma_i = \frac{\partial}{\partial m_i}\!\left(\frac{G^{\mathrm{ex}}}{w R T}\right)` },
      { step: "Differentiating the mixing part with respect to m_M and to m_X "
          + "gives the θ and ψ terms of the two equations above.",
        eq: String.raw`\ln\gamma_M\Big|_{\mathrm{mix}} = m_N\left(2\theta_{MN} + m_X\,\psi_{MNX}\right),
\qquad \ln\gamma_X\Big|_{\mathrm{mix}} = m_M m_N\,\psi_{MNX}` },
    ],
    where: [
      { sym: "F", means: "The long-range Debye-Hückel term, −A_φ[√I/(1 + "
        + "b√I) + (2/b) ln(1 + b√I)], plus the ionic-strength derivatives of "
        + "the B's. The same for every ion of charge ±1." },
      { sym: "B_{MX}", means: "The second virial coefficient of the M-X "
        + "pair; it depends on I through g.", unit: "kg/mol" },
      { sym: "B_{NX}", means: "The same for the N-X pair.", unit: "kg/mol" },
      { sym: "Z", means: "Σ|z_i| m_i, twice the chloride molality here.",
        unit: "mol/kg" },
      { sym: "C_{MX}", means: "The third virial coefficient of M X in the "
        + "activity form.", unit: "kg2/mol2" },
      { sym: "C_{NX}", means: "The same for N X.", unit: "kg2/mol2" },
      { sym: "S_C", means: "m_M m_X C_MX + m_N m_X C_NX, a term every ion "
        + "carries.", unit: "-" },
      { sym: "\\theta_{MN}", means: "The mixing parameter of the two "
        + "cations (like charges, so usually small; negative values mean "
        + "that Na⁺ and K⁺ together are slightly more stable than apart).",
        unit: "kg/mol" },
      { sym: "\\psi_{MNX}", means: "The triplet mixing parameter: Na⁺ and "
        + "K⁺ near a Cl⁻.", unit: "kg2/mol2" },
      { sym: "\\beta^{(0)}_{MX}", means: "The single-salt parameters β⁽⁰⁾ and "
        + "β⁽¹⁾ of M X, from the catalogue record; their temperature form is "
        + "the record's own (Silvester-Pitzer for NaCl, linear slopes for "
        + "KCl).", unit: "kg/mol" },
      { sym: "\\beta^{(1)}_{MX}", means: "See β⁽⁰⁾.", unit: "kg/mol" },
      { sym: "g", means: "Pitzer's function g(x) = 2[1 − (1 + x)e^(−x)]/x²." },
      { sym: "\\alpha", means: "2 kg^½ mol^−½ for a 1:1 salt." },
      { sym: "C^{\\phi}_{MX}", means: "The single-salt third virial "
        + "parameter in the osmotic form.", unit: "kg2/mol2" },
      { sym: "G^{\\mathrm{ex}}_{\\mathrm{mix}}", means: "The mixing part of the "
        + "excess Gibbs energy of the solution: the part that vanishes when "
        + "θ = ψ = 0.", unit: "J" },
      { sym: "G^{\\mathrm{ex}}", means: "The excess Gibbs energy of the "
        + "solution.", unit: "J" },
      { sym: "w", means: "The mass of water in the solution.", unit: "kg" },
      { sym: "R", means: "The gas constant, 8.314 J/(mol K).",
        unit: "J/(mol K)" },
      { sym: "\\ln\\gamma_M\\Big|_{\\mathrm{mix}}", means: "The part of ln γ_M "
        + "that contains θ and ψ." },
      { sym: "\\ln\\gamma_X\\Big|_{\\mathrm{mix}}", means: "The part of ln γ_X "
        + "that contains θ and ψ." },
      { sym: "\\ln\\gamma_i", means: "The natural logarithm of the activity "
        + "coefficient of ion i." },
    ],
    note: "In the engine: the cation and anion loops of evaluate() in "
      + "src/thermo/electrolyte/PitzerHMW.cpp, reduced here to two cations "
      + "and one anion. The recorded pitzerHMW runs of Example 3 hold this "
      + "reduction to the engine's own sums.",
  },
  {
    n: 4,
    title: "Origin of the solubility product",
    body: "Two routes give K_sp(T). A record can carry the mass-action "
      + "constant at 25 °C and a {@vant-hoff-equation|van't Hoff} enthalpy, as the catalogue's "
      + "halite and sylvite records do (the PHREEQC database). Alternatively "
      + "the product is computed from the measured solubility in pure water "
      + "and the single-salt γ± at that molality; the binary solubility is "
      + "then exact by construction, and every error left in the ternary "
      + "belongs to the mixing terms. The ternary estimates of this chapter "
      + "use the second route, as Farelo et al. (1993) did. The first route "
      + "is as good as its enthalpy: Example 4 sets the two side by side.",
    formula: String.raw`\begin{aligned}
\ln K_\mathrm{sp}(T) &= \ln 10\,\log_{10} K_{25} + \frac{\Delta H}{R}\left(\frac{1}{T_\mathrm{ref}} - \frac{1}{T}\right)\\
\ln K_\mathrm{sp}(T) &= 2\ln\!\left[m_\mathrm{sat}(T)\,\gamma_\pm\!\left(m_\mathrm{sat}, T\right)\right]
\end{aligned}`,
    where: [
      { sym: "K_{25}", means: "The record's mass-action constant at 25 °C "
        + "(logK25 in data/standards/components/NaCl.dat and KCl.dat)." },
      { sym: "\\Delta H", means: "The van't Hoff enthalpy the record pairs "
        + "with it (dH).", unit: "J/mol" },
      { sym: "R", means: "The gas constant, 8.314 J/(mol K).",
        unit: "J/(mol K)" },
      { sym: "T_\\mathrm{ref}", means: "298.15 K, where the record's "
        + "constant is stated.", unit: "K" },
    ],
    note: "The sylvite record carries a van't Hoff enthalpy that differs "
      + "from the calorimetric dissolution enthalpy listed in the same "
      + "file; the binary KCl solubility it predicts departs from the "
      + "measurement above 300 K (Example 4).",
  },
  {
    n: 5,
    title: "Estimation of θ and ψ from a measured branch",
    body: "At a measured saturated composition every molality is known, so "
      + "that the only unknowns in ln K_sp = ln(m_s m_X) + ln γ_s + ln γ_X "
      + "are θ and ψ, and they enter linearly. The {@residual|residual} r is the "
      + "difference between ln K_sp and the same expression evaluated with "
      + "θ = ψ = 0. Least squares on r is a pair of normal equations; the "
      + "errors are then reported where the measurement lives, in grams of "
      + "salt per kilogram of water, by solving each branch again with the "
      + "fitted values. At one temperature the two columns of the design "
      + "are nearly proportional (both grow with the molality of the other "
      + "cation), so the two estimates are strongly correlated, and many "
      + "(θ, ψ) pairs fit equally well.",
    formula: String.raw`\begin{aligned}
r_k &= \ln K_\mathrm{sp} - \ln\!\left(m_s m_X \gamma_s \gamma_X\right)\Big|_{\theta=\psi=0}\\
r_k &= a_k\,\theta + b_k\,\psi, \qquad a_k = 2 m_o, \quad b_k = m_o\,(m_X + m_s)
\end{aligned}`,
    derivation: [
      { step: "From Pitzer mixing terms: the mixing terms of ln γ_s + ln γ_X for a row on "
          + "which salt s is saturated and o is the other cation are the "
          + "terms above with M and N exchanged where s = N; the sum of the "
          + "two coefficients is a_k θ + b_k ψ.",
        eq: String.raw`r_k = 2 m_o\,\theta + m_o\,(m_X + m_s)\,\psi` },
      { step: "Minimizing the sum of squares of the residuals over the rows "
          + "of the window gives the normal equations, with the sums taken "
          + "over those rows.",
        eq: String.raw`\begin{aligned}
S_{aa}\,\theta + S_{ab}\,\psi &= S_{ar}\\
S_{ab}\,\theta + S_{bb}\,\psi &= S_{br}
\end{aligned}` },
      { step: "The covariance of the two estimates is proportional to the "
          + "inverse of the normal matrix; their {@correlation-coefficient|correlation coefficient} is "
          + "therefore fixed by the design alone.",
        eq: String.raw`\rho = \frac{-S_{ab}}{\sqrt{S_{aa}\,S_{bb}}}` },
    ],
    where: [
      { sym: "r_k", means: "The activity residual of row k: how far the "
        + "model with θ = ψ = 0 misses ln K_sp at the measured composition." },
      { sym: "m_s", means: "Molality of the saturating cation (the salt "
        + "that is on its solubility branch).", unit: "mol/kg water" },
      { sym: "\\gamma_s", means: "Activity coefficient of the saturating "
        + "cation." },
      { sym: "m_o", means: "Molality of the other cation.",
        unit: "mol/kg water" },
      { sym: "a_k", means: "The coefficient of θ in row k.",
        unit: "mol/kg" },
      { sym: "b_k", means: "The coefficient of ψ in row k.",
        unit: "mol2/kg2" },
      { sym: "S_{aa}", means: "Σ a_k², summed over the rows of the window." },
      { sym: "S_{ab}", means: "Σ a_k b_k, summed over the rows of the "
        + "window." },
      { sym: "S_{bb}", means: "Σ b_k², summed over the rows of the window." },
      { sym: "S_{ar}", means: "Σ a_k r_k, summed over the rows of the "
        + "window." },
      { sym: "S_{br}", means: "Σ b_k r_k, summed over the rows of the "
        + "window." },
      { sym: "\\rho", means: "The correlation coefficient of the estimates "
        + "of θ and ψ." },
      { sym: "\\theta", means: "The mixing parameter of the two cations "
        + "(see Pitzer mixing terms).", unit: "kg/mol" },
      { sym: "\\psi", means: "The triplet mixing parameter (see Pitzer mixing terms).",
        unit: "kg2/mol2" },
    ],
    note: "In the engine: the operation electrolyteMixingFit "
      + "(src/propertyOps/) solves the same linear problem, with the "
      + "catalogue's K(T) of the solids and a weighting of its own; "
      + "Example 5 sets its recorded fit beside the fit of this chapter.",
  },
  {
    n: 6,
    title: "In-sample and held-out error",
    body: "Two parameters fitted to the rows within ±1.5 K of one "
      + "temperature describe those rows; their error there is an "
      + "in-sample error. Only the rows at other temperatures, which the "
      + "fit did not see, can contradict the estimate, and the two errors "
      + "are reported apart. The error of a branch is the root-mean-square "
      + "difference between the solubility solved with a model and the "
      + "measured one, in g salt per kg water; the bias is the mean "
      + "signed difference. Farelo et al. (1993) state an experimental "
      + "reproducibility of ±0.6 g/kg, the scale against which a residual "
      + "is read.",
    formula: String.raw`\begin{aligned}
e_k &= S^{\mathrm{calc}}_k - S^{\mathrm{exp}}_k\\
\mathrm{rms} &= \sqrt{\frac{1}{n}\sum_k e_k^2}, \qquad \mathrm{bias} = \frac{1}{n}\sum_k e_k
\end{aligned}`,
    where: [
      { sym: "e_k", means: "The error of row k, calculated minus measured.",
        unit: "g/kg water" },
      { sym: "S^{\\mathrm{calc}}_k", means: "The solubility of the saturating "
        + "salt solved with the model at the composition of the other salt "
        + "in row k.", unit: "g/kg water" },
      { sym: "S^{\\mathrm{exp}}_k", means: "The measured solubility of row k "
        + "(Farelo et al. 1993, Tables 3 and 4).", unit: "g/kg water" },
      { sym: "\\mathrm{rms}", means: "The root-mean-square error of a set of "
        + "rows.", unit: "g/kg water" },
      { sym: "\\mathrm{bias}", means: "The mean signed error of a set of "
        + "rows.", unit: "g/kg water" },
      { sym: "n", means: "The number of rows in the set." },
    ],
  },
  {
    n: 7,
    title: "Eutonic point",
    body: "At the eutonic point of a temperature both salts are saturated: "
      + "the two saturation conditions hold at one composition, two "
      + "equations in the two molalities. Farelo et al. (1993) did not "
      + "measure it; the comparison is therefore between the prediction "
      + "with θ = ψ = 0 and the model with the fitted θ and ψ. A larger "
      + "total molality at the eutonic point means that the mixing terms "
      + "raise the solubility of the pair.",
    formula: String.raw`\begin{aligned}
K_{\mathrm{sp},M} &= m_M\, m_X\, \gamma_M \gamma_X\\
K_{\mathrm{sp},N} &= m_N\, m_X\, \gamma_N \gamma_X
\end{aligned}`,
    where: [
      { sym: "K_{\\mathrm{sp},N}", means: "The solubility product of the "
        + "second salt N X (KCl).", unit: "mol2/kg2" },
      { sym: "\\gamma_N", means: "Activity coefficient of the second "
        + "cation." },
    ],
  },
  {
    n: 8,
    title: "Other second salts",
    body: "Farelo, Fernandes & Avelino (2005) measured NaCl or KCl in "
      + "solutions of NH₄Cl, LiCl and AlCl₃. For the four 1:1 systems the "
      + "binaries-only prediction follows from the catalogue records and its "
      + "deviation from the measurement is the mixing effect. A 3:1 salt "
      + "such as AlCl₃ contributes three chlorides per mole, a "
      + "common-ion effect three times larger, and an Al³⁺ that meets Na⁺ "
      + "or K⁺ with unequal charge, for which the electrostatic term of "
      + "unlike charges is non-zero. The catalogue lacks an Al-Cl record, "
      + "so those systems are tabulated as measured.",
  },
  {
    n: 9,
    title: "Cooling crystallization of KCl from a NaCl-KCl brine",
    body: "A brine saturated with both salts at a hot temperature, cooled "
      + "with its NaCl held in solution, crystallizes KCl only while NaCl "
      + "remains undersaturated; this is the hot-leach principle of potash "
      + "refining. The KCl that crystallizes per kilogram of water is the "
      + "difference of the KCl molalities of the hot eutonic brine and of "
      + "the cold KCl branch at the NaCl molality of the hot brine; NaCl "
      + "stays dissolved while its saturation ratio at the cold "
      + "temperature is below 1. The balance is a solubility balance "
      + "only: it contains no energy balance, no kinetics, no wash and no "
      + "recycle of the mother liquor.",
    formula: String.raw`\begin{aligned}
\Delta w_\mathrm{KCl} &= M_\mathrm{KCl}\left(m_{N,\mathrm{hot}} - m_{N,\mathrm{cold}}\right)\\
\mathrm{SR}_\mathrm{NaCl} &= \frac{m_{M,\mathrm{hot}}\, m_X\, \gamma_M \gamma_X}{K_{\mathrm{sp},M}(T_\mathrm{cold})} < 1
\end{aligned}`,
    where: [
      { sym: "\\Delta w_\\mathrm{KCl}", means: "The mass of KCl crystallized "
        + "per kilogram of water.", unit: "g/kg water" },
      { sym: "M_\\mathrm{KCl}", means: "The molar mass of KCl.",
        unit: "g/mol" },
      { sym: "m_{N,\\mathrm{hot}}", means: "The KCl molality of the hot "
        + "eutonic brine.", unit: "mol/kg water" },
      { sym: "m_{N,\\mathrm{cold}}", means: "The KCl molality of the "
        + "solution on the KCl branch at the cold temperature and at the "
        + "NaCl molality of the hot brine.", unit: "mol/kg water" },
      { sym: "\\mathrm{SR}_\\mathrm{NaCl}", means: "The saturation ratio of NaCl "
        + "at the cold temperature: the ion activity product over K_sp." },
      { sym: "m_{M,\\mathrm{hot}}", means: "The NaCl molality of the hot "
        + "eutonic brine, which the cold solution keeps.",
        unit: "mol/kg water" },
      { sym: "T_\\mathrm{cold}", means: "The temperature to which the brine "
        + "is cooled.", unit: "K" },
    ],
  },
  {
    n: 10,
    title: "Pure-salt end-points and the case's own K(T)",
    body: "The curation case NaCl + NH₄Cl + water (Farelo, Fernandes & "
      + "Avelino 2005) shows how far an estimate of θ and ψ depends on "
      + "what is held beside it. The same laboratory also measured each "
      + "salt alone. With the catalogue's K(T) of halite and sal-ammoniac "
      + "the engine mispredicts those end-points, at the hot end by several times "
      + "the mixing signal, which is a few percent in "
      + "solubility, so the estimates of θ and ψ absorb the error. With "
      + "K(T) drawn from the laboratory's own pure-salt rows the two "
      + "crystallization fields give the same θ and ψ. Only a combination "
      + "of the two parameters is then identified, because the two "
      + "estimates are correlated: the data fix θ + c ψ, with c the "
      + "weight recorded in the case, and θ alone is known only to its "
      + "standard error.",
    formula: String.raw`r = \ln \mathrm{IAP} - \ln K(T)`,
    where: [
      { sym: "r", means: "The saturation residual of a measured saturated "
        + "composition: the logarithm of the ion activity product over the "
        + "solubility product of the saturating solid; zero when the model "
        + "reproduces the measurement." },
      { sym: "\\mathrm{IAP}", means: "The ion activity product of the "
        + "saturating solid at the measured composition." },
      { sym: "K", means: "The solubility product of the saturating solid at "
        + "the measured temperature.", unit: "mol2/kg2" },
    ],
    note: "In the engine: the operation electrolyteMixingFit of the case "
      + "data/curation/mixing/NH4-Na-Cl; the numbers of the three cards are "
      + "its recorded runs (saltMixingNH4NaRecord.ts).",
  },
];

// ---- Limits -----------------------------------------------------------------

export const SALT_MIXING_LIMITS: readonly LessonLimit[] = [
  { id: "nh4na-one-lab", title: "NaCl + NH₄Cl: one laboratory and case-local K(T)",
    body: "The NaCl + NH4Cl parameters rest on one laboratory's visual polythermal "
      + "rows between 293 and 303 K. They hold only with the case's own K(T) of "
      + "halite and sal-ammoniac, drawn from that laboratory's pure-salt rows; "
      + "with the catalogue's K(T) the two fields disagree and the fit is "
      + "rejected. The catalogue's NH4-Cl pair carries a single 25 C value, so "
      + "these values belong to this case only. The K-NH4, Li, Al and "
      + "ethanol systems are not fitted, and the invariant point (held out) is "
      + "the weakest prediction." },
  { id: "nh4na-no-crystalliser", title: "Crystallizer yield",
    body: "The saturation residual r = ln IAP - ln K is tabulated at mixing zero "
      + "and at the fit, row by row. The unit-level consequence, a crystallizer "
      + "priced three ways (single salt, mixing zero, fitted), needs the "
      + "speciated saturation of the crystallizer, which is not computed here; the "
      + "chapter quotes no yield for NaCl + NH₄Cl." },
  { id: "in-sample", title: "In-sample error at the fitted temperature",
    body: "θ and ψ fitted to the rows within ±1.5 K of one temperature "
      + "describe those rows; their error at that temperature is an "
      + "in-sample error. The rows at the other temperatures, which the fit "
      + "never saw, are the only evidence against it, and the chapter "
      + "reports the two errors apart." },
  { id: "anhydrous", title: "Anhydrous solids, no solid solution",
    body: "The model assumes pure NaCl and pure KCl crystals. Farelo et "
      + "al. (1993) treat the solids that way between 293 and 363 K; NaCl "
      + "forms a dihydrate only below about 0 °C and KCl none. LiCl "
      + "crystallizes as LiCl·H₂O and AlCl₃ as AlCl₃·6H₂O (Farelo et al. "
      + "2005), whose products would carry the water activity; the "
      + "solubility of those two is tabulated as measured." },
  { id: "theta-T", title: "Temperature dependence of θ and ψ",
    body: "The engine's records for θ(K,Na) and ψ(K,Na,Cl) are 25 °C "
      + "constants, and so is every fit here. Holmes, Baes & Mesmer (1979) "
      + "found θ_NaK varying with temperature (Farelo et al. 1993, eq. 10); "
      + "that form is one of the models compared at the held-out "
      + "temperatures." },
  { id: "second-salt-T", title: "NH₄Cl and LiCl at 25 °C",
    body: "The catalogue's NH₄-Cl and Li-Cl records carry no temperature "
      + "form, so the comparison of the other second salts evaluates them "
      + "at their 25 °C values for rows between 296 and 301 K." },
  { id: "aluminium", title: "AlCl₃",
    body: "The catalogue holds no Al-Cl Pitzer record. A 3:1 salt mixed with "
      + "a 1:1 salt also brings the unsymmetric E_θ term (non-zero for ions of "
      + "different charge), and Al³⁺ hydrolyses: Farelo et al. (2005) report "
      + "{@ph|pH} 2.75 and 1.47 at 0.375 and 1.49 mol/kg AlCl₃. Those systems are "
      + "tabulated as measured." },
  { id: "engine-vs-chapter", title: "Chapter arithmetic and engine",
    body: "The chapter's Pitzer sums and its estimate of θ and ψ are written "
      + "for two cations and one anion; they are held to the "
      + "engine by the comparisons of Example 3 (live for the single-salt "
      + "kernel, recorded for the mixture). The engine's own fit uses the "
      + "catalogue's K(T) of the solids and a window of 293.0 to 303.3 K; "
      + "the chapter's fit anchors K_sp(T) on the measured binary and uses "
      + "a window of ±1.5 K, so the two estimates differ by construction "
      + "(Example 5)." },
];

// ---- Problems ----------------------------------------------------------------

export const SALT_MIXING_QUIZ: readonly QuizQuestion[] = [
  {
    id: "common-ion", steps: [1, 2],
    q: "KCl is added to a solution saturated with NaCl. What does the "
      + "solubility product say about how the second salt can act?",
    options: [
      "It cannot act at all, since K_sp belongs to NaCl alone and depends on temperature only",
      "It acts only through the molalities it adds and the activity coefficients it changes",
      "It changes K_sp of NaCl directly, by an amount proportional to the KCl added",
      "It acts only by lowering the water activity of the solution",
    ],
    correct: 1,
    feedback: "K_sp(T) is one number per salt and temperature and does not "
      + "depend on other solutes; KCl can act only by raising the "
      + "chloride molality (common-ion effect) and by changing every "
      + "activity coefficient through the ionic strength (Solubility product; Two salts with one ion in common).",
  },
  {
    id: "binaries-fix", steps: [3],
    q: "Which Pitzer parameters cannot be obtained from single-salt "
      + "measurements, and why?",
    options: [
      "beta(0) and beta(1), because they depend on ionic strength",
      "The Debye-Hueckel constant, because it depends on the solvent",
      "C-phi of each salt, because it is a third virial coefficient",
      "theta and psi, because they appear only when Na+ and K+ meet",
    ],
    correct: 3,
    feedback: "beta(0), beta(1) and C-phi of each salt are regressed from "
      + "that salt's own data and are held in the catalogue; theta "
      + "(a Na+-K+ encounter) and psi (a Na+-K+-Cl- triplet) exist only "
      + "in the mixture, so only a mixture measurement contains them "
      + "(Pitzer mixing terms).",
  },
  {
    id: "ksp-route", steps: [4],
    q: "Why is K_sp computed from the measured pure-water "
      + "solubility and the single-salt gamma, instead of from the "
      + "record's 25 C constant and van't Hoff enthalpy?",
    options: [
      "The record's constant is wrong at every temperature",
      "That route makes the binary exact by construction, so any error left in the ternary belongs to the mixing terms",
      "The van't Hoff form cannot be written for a salt",
      "It removes the need for a Pitzer model altogether",
    ],
    correct: 1,
    feedback: "With K_sp tied to the measured binary solubility, the "
      + "single-salt branch is reproduced exactly, so the remaining "
      + "misfit in the ternary is attributable to theta and psi. The "
      + "record route is only as good as its enthalpy (Origin of the solubility product).",
  },
  {
    id: "linear-fit", steps: [5],
    q: "Why is the estimation of theta and psi from a measured saturated "
      + "branch a linear fit, and what is its weakness at one temperature?",
    options: [
      "The two parameters enter the residual linearly, but their columns are nearly proportional, so they are strongly correlated",
      "The parameters enter through an exponential, so a logarithm linearizes them",
      "The fit is linear because the measurement is exact",
      "The weakness is that the fit needs the eutonic point to be measured",
    ],
    correct: 0,
    feedback: "At a measured composition the molalities are known, so "
      + "theta and psi enter ln K_sp linearly and least squares gives "
      + "two normal equations. At one temperature both columns grow with "
      + "the molality of the other cation, so many (theta, psi) pairs fit "
      + "equally well (Estimation of θ and ψ from a measured branch).",
  },
  {
    id: "mixing-term", steps: [3, 5],
    q: "A brine holds 5.12 mol NaCl and 2.08 mol KCl per kg water. With "
      + "theta = -0.012 kg/mol and psi = -0.0015 kg²/mol², what do the "
      + "mixing terms add to ln(gamma_Na gamma_Cl)?",
    options: [
      "-0.0499, the theta term alone",
      "+0.0884, a rise of the product of activity coefficients",
      "-0.0884, a fall of the product of activity coefficients",
      "-0.0384, the psi term alone",
    ],
    correct: 2,
    feedback: "ln gamma_Na gamma_Cl|mix = 2 m_K theta + m_K (m_Cl + m_Na) psi "
      + "with m_Cl = 7.20 mol/kg: 2 (2.08)(-0.012) + (2.08)(7.20 + 5.12)(-0.0015) "
      + "= -0.0499 - 0.0384 = -0.0884. Both terms are negative, so the "
      + "product of activity coefficients falls by 8.5 % (Pitzer mixing terms).",
  },
  {
    id: "frozen-ion", steps: [2],
    q: "NaCl dissolves to 6.15 mol/kg in pure water. With the activity "
      + "coefficients frozen, what is its molality in a solution that also "
      + "holds 1.00 mol/kg KCl?",
    options: [
      "6.15 mol/kg, unchanged",
      "5.15 mol/kg",
      "6.67 mol/kg",
      "5.67 mol/kg",
    ],
    correct: 3,
    feedback: "m_M (m_M + m_N) = m_sat²: m_M (m_M + 1.00) = 37.82, so "
      + "m_M = [-1 + sqrt(1 + 4 (37.82))]/2 = 5.67 mol/kg. Subtracting the "
      + "1.00 mol/kg of KCl (5.15) would ignore that chloride from NaCl "
      + "enters the product too (Two salts with one ion in common).",
  },
  {
    id: "yield", steps: [9],
    q: "A hot brine holds 4.00 mol KCl per kg water at its eutonic point. "
      + "Cooled, the KCl branch at the same NaCl content holds 2.50 mol/kg "
      + "(M = 74.55 g/mol), with NaCl still undersaturated. How much KCl "
      + "crystallizes per kg water?",
    options: [
      "112 g",
      "186 g",
      "298 g",
      "37 g",
    ],
    correct: 0,
    feedback: "Delta w = M (m_hot - m_cold) = 74.55 (4.00 - 2.50) = 112 g per "
      + "kg water (Cooling crystallization of KCl from a NaCl-KCl brine). The 186 g would be the mass held in the cold "
      + "solution, 74.55 x 2.50.",
  },
  {
    id: "significance", steps: [5, 6],
    q: "The engine's fit of theta and psi to 17 rows between 293.7 and 303.3 K "
      + "returns theta = +0.0062 +/- 0.0100 and psi = -0.0067 +/- 0.0020 with "
      + "a correlation of -0.993. Which statement holds?",
    options: [
      "Both parameters differ from zero by more than three standard errors",
      "psi differs from zero by about 3.3 standard errors and theta by 0.6, and the two estimates are not independent",
      "theta is determined better than psi because its value is larger",
      "The correlation of -0.993 shows that the fit is excellent",
    ],
    correct: 1,
    feedback: "|psi|/sigma = 0.0067/0.0020 = 3.3 and theta/sigma = 0.0062/0.0100 "
      + "= 0.6; the correlation of nearly -1 means that the two move together, "
      + "so only a combination is identified and a quoted pair is "
      + "meaningful, not either value alone (Pure-salt end-points and the case's own K(T)).",
  },
];
