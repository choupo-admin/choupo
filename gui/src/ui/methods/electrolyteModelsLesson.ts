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
  Activity models for aqueous electrolytes, as a handbook chapter (C535
  rollout, step 6): the Debye-Hueckel limiting law every model contains, and
  what Davies, Pitzer and eNRTL add to it, each as the engine evaluates it;
  the same salt under each model against a critically evaluated table; the
  difference as an osmotic pressure; the choice of a model
  (C1047); the catalogue's pair records.

  Sources read for this chapter: the engine's own kernels (the files named in
  each "In the engine" note), and the printed forms the earlier version of
  this lesson cited: Pitzer and Mayorga (1973), Pitzer and Kim (1974),
  Plummer and Busenberg (1982), Chen and Evans (1986).  Every number about a
  model's accuracy comes from the engine run the chapter makes; none is
  written in this file.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import { pitzerPairCounts } from "./electrolyteTemperatureData.js";

/** The counts of the catalogue's Pitzer pair records, from their one home (read from the files, typed nowhere). */
const PAIRS = pitzerPairCounts();

/** The source lines this lesson cites, with a fragment each must contain.
 *  The test reads every file and holds the line to its fragment, so a
 *  citation cannot outlive the line it names. */
export const EM_CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "src/thermo/electrolyte/PitzerForm.H", line: 106, contains: "aPhiRef25 = 0.3915" },
  { file: "src/thermo/electrolyte/PitzerForm.H", line: 105, contains: "bDH       = 1.2" },
  { file: "src/thermo/electrolyte/AqueousActivity.cpp", line: 168, contains: "0.51 * SolventProperties::debyeHuckelFactor(T)" },
  { file: "src/thermo/electrolyte/AqueousActivity.cpp", line: 179, contains: "-A * z * z * (s / (1.0 + s) - 0.3 * I)" },
  { file: "src/thermo/electrolyte/SpeciationSolver.cpp", line: 2610, contains: "phi = 1" },
  { file: "src/thermo/electrolyte/PitzerForm.H", line: 131, contains: "(2.0 / bDH) * std::log(1.0 + bDH * sI)" },
  { file: "src/thermo/electrolyte/PitzerForm.H", line: 422, contains: "inline double bGammaSingleSalt(double alpha, double beta, double I)" },
  { file: "src/thermo/electrolyte/PitzerSingleSalt.H", line: 284, contains: "Cg = 1.5 * CphiT(T)" },
  { file: "src/thermo/electrolyte/PitzerSingleSalt.H", line: 276, contains: "fGamma(I, aPhi(T))" },
  { file: "src/thermo/electrolyte/PitzerSingleSalt.H", line: 286, contains: "return std::fabs(z_c * z_a) * fg" },
  { file: "src/thermo/electrolyte/PitzerSingleSalt.H", line: 329, contains: "osmoticCoefficient(m, T) * nu * m * Mw_solvent / 1000.0" },
  { file: "src/thermo/electrolyte/ENRTLSingleSalt.H", line: 94, contains: "tau_m_ca * (298.15 / T)" },
  { file: "src/thermo/electrolyte/ENRTLSingleSalt.H", line: 100, contains: "(1.0 + 0.001 * Mw * (nu_c + nu_a) * m)" },
  { file: "src/thermo/electrolyte/ENRTLSingleSalt.H", line: 164, contains: "(nu_c*(pdh(z_c)+lcC) + nu_a*(pdh(z_a)+lcA)) / nu" },
  { file: "src/thermo/electrolyte/SolventProperties.H", line: 83, contains: "1.807e-5" },
  { file: "src/propertyOps/ElectrolyteFit.H", line: 70, contains: "heldOut { every N; offset k; }" },
];

/** The opening paragraph of the chapter: its summary. */
export const EM_OPENING =
  "The activity coefficient of an ion in dilute water is below one, because "
  + "the Coulomb field of the ion orders its surroundings; at higher molality "
  + "short-range terms raise it again, above one for several salts; the Debye-Hückel limiting law gives that effect exactly "
  + "as the solution becomes infinitely dilute, and every model for "
  + "electrolytes contains it as its first term. Davies adds a correction "
  + "that depends on the charges alone, Pitzer adds a virial expansion "
  + "whose coefficients are fitted to each salt, and eNRTL adds a local "
  + "composition term fitted to each salt and solvent. This chapter sets "
  + "the three beside critically evaluated activity and osmotic "
  + "coefficients of NaCl, KCl, CaCl\\(_2\\) and Na\\(_2\\)SO\\(_4\\) at 25 °C, "
  + "converts the difference into an osmotic pressure, and states which "
  + "model a solution calls for, by what the solution is for.";

export const EM_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Debye-Hückel limiting law",
    defines: [
      { id: "debye-huckel-limiting-law", name: "Debye-Hückel limiting law",
        terms: ["Debye-Hückel", "Debye-Hueckel", "Debye and Hückel"] },
    ],
    body: "A charged ion orders the solution around it: ions of the opposite "
      + "sign gather closer, ions of the same sign are displaced. This ionic "
      + "atmosphere lowers the energy of the ion, so its activity is lower "
      + "than its {@molality|molality}. A Coulomb field is long-ranged, and the effect "
      + "persists at dilutions where a neutral solute is already ideal. "
      + "Debye and Hückel (1923) derived the limit for infinite dilution; "
      + "the derivation follows, in the forms of Pitzer's notation.",
    derivation: [
      { step: "The {@ionic-strength|ionic strength} weights each ion by the square of its "
          + "charge:",
        eq: String.raw`I = \tfrac{1}{2}\sum_i m_i z_i^2` },
      { step: "Around a central ion of charge z_i e_0, the Poisson "
          + "equation for the mean potential, with the other ions "
          + "Boltzmann-distributed and the exponential linearized, gives a "
          + "screened potential. The inverse Debye length is proportional "
          + "to the square root of the ionic strength:",
        eq: String.raw`\psi_i(r) = \frac{z_i e_0}{4\pi\varepsilon\, r}\exp(-\kappa r), \qquad \kappa^2 = \frac{2 N_A \rho_w e_0^2}{\varepsilon\, k_B T}\, I` },
      { step: "The potential at the ion's own position that the atmosphere "
          + "produces is -z_i e_0 kappa/(4 pi epsilon). Charging "
          + "the ion from zero against this potential costs the work "
          + "-(z_i e_0)^2 kappa/(8 pi epsilon), and the activity "
          + "coefficient is that work in units of k_B T:",
        eq: String.raw`\ln\gamma_i = -\frac{z_i^2 e_0^2\,\kappa}{8\pi\varepsilon\, k_B T}` },
      { step: "Substituting kappa and collecting the constants in "
          + "Pitzer's A_phi gives the dependence on charge squared "
          + "and on the square root of I:",
        eq: String.raw`\ln\gamma_i = -3A_\phi\, z_i^2 \sqrt{I}, \qquad A_\phi = \frac{1}{3}\left(2\pi N_A \rho_w\right)^{1/2}\left(\frac{e_0^2}{4\pi\varepsilon\, k_B T}\right)^{3/2}` },
      { step: "A single ion's coefficient cannot be measured, because a "
          + "solution is electrically neutral. The measured quantity is the "
          + "mean over the ions of one salt; {@electroneutrality|electroneutrality} turns the "
          + "sum of squared charges into the product of the two charges:",
        eq: String.raw`\ln\gamma_\pm = \frac{\nu_+\ln\gamma_+ + \nu_-\ln\gamma_-}{\nu}, \qquad \nu_+ z_+ = \nu_- \lvert z_- \rvert` },
      { step: "The osmotic coefficient follows from the {@gibbs-duhem|Gibbs-Duhem} "
          + "equation of a single salt. With ln gamma_pm "
          + "proportional to the square root of m, the integral evaluates to a "
          + "third of the coefficient of that square root:",
        eq: String.raw`\phi - 1 = \frac{1}{m}\int_0^m m'\,\mathrm{d}\ln\gamma_\pm(m') = -A_\phi\,\lvert z_+ z_-\rvert\sqrt{I}` },
    ],
    formula: String.raw`\ln\gamma_\pm = -3A_\phi\,\lvert z_+ z_-\rvert\sqrt{I}, \qquad \phi = 1 - A_\phi\,\lvert z_+ z_-\rvert\sqrt{I}`,
    where: [
      { sym: "I", means: "ionic strength", unit: "mol/kg" },
      { sym: "m_i", means: "molality of ion i: moles per kilogram of water", unit: "mol/kg" },
      { sym: "z_i", means: "charge number of ion i (+1 for Na+, -2 for SO4 2-)" },
      { sym: "i", means: "which ion" },
      { sym: "\\psi_i", means: "mean electric potential at distance r from the central ion i", unit: "V" },
      { sym: "r", means: "distance from the center of the central ion", unit: "m" },
      { sym: "e_0", means: "elementary charge, 1.602177e-19 C", unit: "C" },
      { sym: "\\varepsilon", means: "permittivity of water, relative permittivity times the vacuum permittivity", unit: "F/m" },
      { sym: "\\kappa", means: "inverse Debye length: the reciprocal of the thickness of the ionic atmosphere", unit: "1/m" },
      { sym: "\\pi", means: "ratio of the circumference of a circle to its diameter" },
      { sym: "N_A", means: "Avogadro constant, 6.022141e23", unit: "1/mol" },
      { sym: "\\rho_w", means: "density of the solvent, water", unit: "kg/m3" },
      { sym: "k_B", means: "Boltzmann constant, 1.380649e-23", unit: "J/K" },
      { sym: "T", means: "temperature, 298.15 K in this chapter", unit: "K" },
      { sym: "\\gamma_i", means: "activity coefficient of ion i on the molality scale: activity divided by molality" },
      { sym: "A_\\phi", means: "Debye-Hückel osmotic slope of water, 0.3915 (kg/mol)^1/2 at 25 °C in the engine; "
        + "3 A_phi / ln 10 = 0.510 is the log10 slope", unit: "kg0.5/mol0.5" },
      { sym: "\\gamma_\\pm", means: "{@mean-ionic-activity-coefficient|mean ionic activity coefficient} of the salt: the quantity measured tables report" },
      { sym: "\\nu_+", means: "cations one formula unit of the salt releases (2 for Na2SO4)" },
      { sym: "\\nu_-", means: "anions one formula unit releases (2 for CaCl2)" },
      { sym: "\\gamma_+", means: "activity coefficient of the cation" },
      { sym: "\\gamma_-", means: "activity coefficient of the anion" },
      { sym: "\\nu", means: "ions per formula unit, nu+ + nu-" },
      { sym: "z_+", means: "charge number of the cation" },
      { sym: "z_-", means: "charge number of the anion" },
      { sym: "\\phi", means: "molal osmotic coefficient: how far the water's activity is from the value the number of ions alone would give (1 for an ideal solution)" },
      { sym: "m", means: "molality of the salt", unit: "mol/kg" },
      { sym: "m'", means: "integration variable running over molalities from zero to m", unit: "mol/kg" },
    ],
    note: "In the engine: A_phi is aPhiRef25 in src/thermo/electrolyte/PitzerForm.H, "
      + "scaled with temperature by SolventProperties::debyeHuckelFactor. The limit is "
      + "exact as the solution becomes infinitely dilute; the measured tables of this "
      + "chapter begin at 0.1 mol/kg, where the line, which keeps falling as the square "
      + "root of I, is already far from the data, because the measured coefficient turns "
      + "and for most salts rises again. What each model adds bends the line back.",
  },
  {
    n: 2,
    title: "Davies equation",
    body: "Davies adds to the limit a closest-approach factor in the "
      + "denominator and a linear term in the ionic strength with the same "
      + "coefficient 0.3 for every salt. The equation holds charges and "
      + "ionic strength only: every ion of one charge has the same "
      + "coefficient, whichever ion it is, and there is nothing to fit. The "
      + "form is the one printed as eq 17 by Plummer and Busenberg (1982), "
      + "who attribute it to Davies (1962); the engine uses 0.3. The engine "
      + "declares its band as I of about 0.5 mol/kg, with Davies (1962) as "
      + "the source. Davies gives no expression for the water: the "
      + "{@speciation|speciation} solver takes the water activity at \\(\\phi = 1\\) on "
      + "the species it carries, so an osmotic coefficient computed from it "
      + "describes ion pairing, not the water.",
    formula: String.raw`\ln\gamma_i = -\ln(10)\,A\,z_i^2\left(\frac{\sqrt{I}}{1+\sqrt{I}} - 0.3\,I\right), \qquad \log_{10}\gamma_\pm = -A\,\lvert z_+ z_-\rvert\left(\frac{\sqrt{I}}{1+\sqrt{I}} - 0.3\,I\right)`,
    where: [
      { sym: "A", means: "Davies' slope on the log10 scale, 0.51 at 25 °C in the engine, 3 A_phi / ln 10 rounded", unit: "kg0.5/mol0.5" },
    ],
    note: "In the engine: the Davies kernel of src/thermo/electrolyte/AqueousActivity.cpp "
      + "(A = 0.51 times debyeHuckelFactor(T)), reached through the speciation solver "
      + "(activityModel davies) in src/thermo/electrolyte/SpeciationSolver.cpp. The "
      + "catalogue's ion pairs enter only through that solver's equilibria.",
  },
  {
    n: 3,
    title: "Pitzer equations",
    defines: [
      { id: "pitzer-equations", name: "Pitzer equations",
        terms: ["Pitzer"] },
    ],
    body: "Pitzer writes the excess Gibbs energy as the Debye-Hückel term in an "
      + "extended form plus a virial expansion in the molality. For one salt "
      + "the activity coefficient contains the extended limit \\(f^\\gamma\\), a "
      + "second virial coefficient \\(B^\\gamma\\) that depends on the ionic "
      + "strength through \\(\\beta^{(0)}\\) and \\(\\beta^{(1)}\\), and a "
      + "third virial coefficient from \\(C^\\phi\\). For 2-2 salts the equation "
      + "has a further term in \\(\\beta^{(2)}\\) (Pitzer and Kim 1974); the "
      + "catalogue's CaCl\\(_2\\) and MgSO\\(_4\\) records carry one. The "
      + "form is that of Pitzer and Mayorga (1973), eqs 3 and 6-11. The "
      + "parameters are three numbers per salt, four where a record carries "
      + "\\(\\beta^{(2)}\\), read from the record of the catalogue at 25 °C.",
    derivation: [
      { step: "The mean activity coefficient of a single salt in the "
          + "extended form:",
        eq: String.raw`\ln\gamma_\pm = \lvert z_+ z_-\rvert f^\gamma + m\,\frac{2\nu_+\nu_-}{\nu}\,B^\gamma + m^2\,\frac{2(\nu_+\nu_-)^{3/2}}{\nu}\,C^\gamma` },
      { step: "with the extended limit, the second virial coefficient and "
          + "the third virial coefficient:",
        eq: String.raw`\begin{aligned}
f^\gamma &= -A_\phi\left[\frac{\sqrt{I}}{1+b\sqrt{I}} + \frac{2}{b}\ln\left(1+b\sqrt{I}\right)\right] \\
B^\gamma &= 2\beta^{(0)} + \frac{2\beta^{(1)}}{\alpha_1^2 I}\left[1-\left(1+\alpha_1\sqrt{I}-\frac{\alpha_1^2 I}{2}\right)e^{-\alpha_1\sqrt{I}}\right] \\
&\quad + \frac{2\beta^{(2)}}{\alpha_2^2 I}\left[1-\left(1+\alpha_2\sqrt{I}-\frac{\alpha_2^2 I}{2}\right)e^{-\alpha_2\sqrt{I}}\right] \\
C^\gamma &= \tfrac{3}{2}C^\phi
\end{aligned}` },
    ],
    where: [
      { sym: "f^\\gamma", means: "Pitzer's extended Debye-Hückel term" },
      { sym: "b", means: "Pitzer's closest-approach constant, 1.2 for every salt", unit: "kg0.5/mol0.5" },
      { sym: "B^\\gamma", means: "second virial coefficient of the salt as it enters the activity coefficient", unit: "kg/mol" },
      { sym: "C^\\gamma", means: "third virial coefficient of the salt as it enters the activity coefficient", unit: "kg2/mol2" },
      { sym: "\\beta^{(0)}", means: "first Pitzer parameter of the salt, from its catalogue record", unit: "kg/mol" },
      { sym: "\\beta^{(1)}", means: "second Pitzer parameter of the salt, from its catalogue record", unit: "kg/mol" },
      { sym: "C^\\phi", means: "third Pitzer parameter of the salt, from its catalogue record", unit: "kg2/mol2" },
      { sym: "\\beta^{(2)}", means: "optional fourth parameter, zero unless the record carries one", unit: "kg/mol" },
      { sym: "\\alpha_1", means: "ionic-strength scale of beta(1): 2.0 for salts with a univalent ion "
        + "(Pitzer and Mayorga 1973, p. 2301), 1.4 for 2-2 salts (Pitzer and Kim 1974, p. 5702)", unit: "kg0.5/mol0.5" },
      { sym: "\\alpha_2", means: "ionic-strength scale of beta(2), 12.0 (Pitzer and Kim 1974, p. 5702)", unit: "kg0.5/mol0.5" },
      { sym: "e", means: "base of the natural logarithm" },
    ],
    note: "In the engine: lnGammaPM of src/thermo/electrolyte/PitzerSingleSalt.H, built "
      + "from fGamma and bGammaSingleSalt of src/thermo/electrolyte/PitzerForm.H; the "
      + "parameters are read from data/standards/parameters/Pitzer/pairs/<cation>-<anion>.dat. "
      + `Of the catalogue's ${PAIRS.total} Pitzer pair records, ${PAIRS.withT} carry a temperature dependence; `
      + `the other ${PAIRS.total - PAIRS.withT} hold parameters at 25 °C only (the chapter "Temperature" of this section).`,
  },
  {
    n: 4,
    title: "eNRTL",
    body: "eNRTL treats the water and the ion pair as species with interaction "
      + "energies between them: a Pitzer-Debye-Hückel long-range term plus an "
      + "{@nrtl|NRTL} local-composition term for each ion, averaged like the "
      + "limiting law, on the mole-fraction scale. The local term holds two "
      + "interaction parameters between water and the salt, "
      + "\\(\\tau_{m,ca}\\) and \\(\\tau_{ca,m}\\), at a non-randomness of "
      + "0.2, and the last factor converts to the molality scale. Another "
      + "solvent is another set of pairs, not another model.",
    formula: String.raw`\ln\gamma_\pm^{x} = \frac{\nu_+\left(\ln\gamma_+^{\mathrm{PDH}}+\ln\gamma_+^{\mathrm{lc}}\right) + \nu_-\left(\ln\gamma_-^{\mathrm{PDH}}+\ln\gamma_-^{\mathrm{lc}}\right)}{\nu}, \qquad \gamma_\pm = \frac{\gamma_\pm^{x}}{1+\nu\, m\, M_w}`,
    where: [
      { sym: "\\gamma_\\pm^{x}", means: "eNRTL's mean coefficient on the mole-fraction scale, before conversion" },
      { sym: "\\gamma_+^{\\mathrm{PDH}}", means: "the cation's long-range (Pitzer-Debye-Hückel) factor" },
      { sym: "\\gamma_-^{\\mathrm{PDH}}", means: "the anion's long-range factor" },
      { sym: "\\gamma_+^{\\mathrm{lc}}", means: "the cation's local-composition (NRTL) factor, from the two water-salt parameters" },
      { sym: "\\gamma_-^{\\mathrm{lc}}", means: "the anion's local-composition factor" },
      { sym: "M_w", means: "molar mass of water, 0.018015 kg/mol", unit: "kg/mol" },
    ],
    note: "In the engine: src/thermo/electrolyte/ENRTLSingleSalt.H (the average of the "
      + "ion terms and the molality conversion). The two energies scale as tau(T) = "
      + "tau(25 °C) x 298.15/T, the engine's own simplification; Chen and Evans (1986, "
      + "eq 45) give tau = a + b(1/T - 1/298.15) + c(...) with fitted b and c. Records "
      + "fitted in temperature are to replace that scaling; those of today hold at 298.15 K. The "
      + "records are data/standards/parameters/eNRTL/<cation>-<anion>.dat.",
  },
  {
    n: 5,
    title: "Comparison with measured tables",
    defines: [
      { id: "osmotic-coefficient", name: "Osmotic coefficient",
        terms: ["osmotic coefficient", "osmotic coefficients"] },
    ],
    body: "The critically evaluated tables of Hamer and Wu (1972), Goldberg and "
      + "Nuttall (1978) and Goldberg (1981) give \\(\\gamma_\\pm\\) and "
      + "\\(\\phi\\) of each salt from 0.1 mol/kg. The deviation of a model is "
      + "taken at each measured molality, every model having been "
      + "evaluated at exactly those molalities. The osmotic coefficient is "
      + "the water's side of the same solution, tied to \\(\\gamma_\\pm\\) by "
      + "the Gibbs-Duhem equation, and gives the water activity. Agreement "
      + "within a small error carries information only when the model "
      + "was not fitted to that table: an error on the fitted points shows "
      + "that the fit worked, and the record of each model states which "
      + "comparisons are in-sample.",
    formula: String.raw`\delta = 100\,\frac{\gamma_\pm^{\mathrm{model}} - \gamma_\pm^{\mathrm{meas}}}{\gamma_\pm^{\mathrm{meas}}}, \qquad \ln a_w = -\nu\, m\, M_w\, \phi`,
    where: [
      { sym: "\\delta", means: "deviation of a model from a measured value, in per cent of the measured value" },
      { sym: "\\gamma_\\pm^{\\mathrm{model}}", means: "mean ionic activity coefficient the engine computed with one model" },
      { sym: "\\gamma_\\pm^{\\mathrm{meas}}", means: "evaluated (measured) value of the table at the same molality" },
      { sym: "a_w", means: "activity of the water" },
    ],
    note: "In the engine: Pitzer and eNRTL are run through the package a process unit "
      + "declares (formulation electrolyteGammaPhi, the property operation "
      + "electrolyteActivity of src/propertyOps/); the water activity of Pitzer is "
      + "osmoticCoefficient(m, T) nu m Mw/1000 in src/thermo/electrolyte/PitzerSingleSalt.H. "
      + "The catalogue's eNRTL records of KCl, CaCl2 and Na2SO4 were regressed to these "
      + "tables by src/propertyOps/ElectrolyteFit.H with every fourth row held out.",
  },
  {
    n: 6,
    title: "Osmotic pressure",
    body: "A reverse-osmosis membrane passes water and holds the salt back. "
      + "Water flows to the salty side until the pressure there has risen by "
      + "the osmotic pressure, which is therefore the least pressure a pump "
      + "must add to push water the other way. It depends on the activity "
      + "of the water and so on the model. An ideal solution "
      + "(\\(\\phi = 1\\)) gives van 't Hoff's law in its molality form, "
      + "with the molar volume of pure water in place of the solution's "
      + "molarity. A measured \\(\\phi\\) below 1 lowers the pressure; where "
      + "\\(\\phi\\) passes 1, as for NaCl between 2 and 2.5 mol/kg in the "
      + "table, the pressure exceeds the ideal one.",
    derivation: [
      { step: "At equilibrium across the membrane the {@chemical-potential|chemical potential} of "
          + "water is equal on both sides: pure water at P on one, the "
          + "solution at P + Pi on the other.",
        eq: String.raw`\mu_w^{\circ}(T,P) = \mu_w^{\circ}(T,P+\Pi) + RT\ln a_w` },
      { step: "With the molar volume of water constant over the pressure "
          + "step, the pure-water potential at the raised pressure exceeds "
          + "that at P by V_w Pi, and the equation solves for "
          + "the pressure:",
        eq: String.raw`\mu_w^{\circ}(T,P+\Pi) = \mu_w^{\circ}(T,P) + \bar V_w \Pi \quad\Rightarrow\quad \Pi = -\frac{RT}{\bar V_w}\ln a_w = \frac{RT}{\bar V_w}\,\nu\, m\, M_w\, \phi` },
    ],
    formula: String.raw`\Pi = -\frac{RT}{\bar V_w}\ln a_w`,
    where: [
      { sym: "\\mu_w^{\\circ}", means: "chemical potential of pure water", unit: "J/mol" },
      { sym: "P", means: "pressure on the pure-water side", unit: "Pa" },
      { sym: "\\bar V_w", means: "molar volume of water; the engine's 1.807e-5 m3/mol at 25 °C", unit: "m3/mol" },
      { sym: "\\Pi", means: "osmotic pressure", unit: "Pa (shown in bar)" },
      { sym: "R", means: "gas constant, 8.314462618", unit: "J/(mol K)" },
    ],
    note: "In the engine: the water activity of each model comes from the run; the line "
      + "from a_w to Pi is this chapter's arithmetic. The molar volume of water is vWater "
      + "in src/thermo/electrolyte/SolventProperties.H.",
  },
  {
    n: 7,
    title: "Choice of a model by what the solution is for",
    body: "For the salts that have tables the measurements decide. For any other solution the use of the solution decides.\n\n"
      + "Natural and process waters near 25 °C ask for the osmotic pressure, the solids that can form and the {@ph|pH}, with several "
      + "salts at once. The model is Pitzer with mixing terms (pitzerHMW), the most precise of the engine where it has data: water only, near 25 °C and up "
      + "to about 6 mol/kg. Its ion coefficients and solubility constants form one set, and that set is kept as it is. Its dilute end is "
      + "Davies, which serves while the ionic strength stays below about 0.1 mol/kg. "
      + "The threshold is the deviation of Davies on the measured tables, shown beside the selection.\n\n"
      + "A second solvent and the amine solutions of gas treating call for eNRTL. For an amine the case names a set of parameters fitted "
      + "together. Dissolved NH\\(_3\\), CO\\(_2\\) and H\\(_2\\)S without an amine call for the Edwards-Pitzer model, because a neutral "
      + "solute is salted out by the ions and Davies gives it a coefficient of exactly 1.\n\n"
      + "Two very concentrated mixtures have a formulation of their own. For LiBr-water the engine finds it from the set of components "
      + "and refuses a state outside its window. For NaOH-water the case names it, as OlssonNaOH.\n\n"
      + "What remains is a salt in water at another temperature or at high concentration. There the record decides. A Pitzer pair serves when it "
      + "carries temperature terms, inside the window they were fitted in. An eNRTL record of a single salt serves at 25 °C, where one exists. The run "
      + "announces a temperature outside the span of a record. The standards give starting values, and a case refits the parameters to its own data.\n\n"
      + "How far the two models stand from measurement and from each other on one salt is the next chapter of this section, \"Pitzer and eNRTL on one solution\".",
    note: "In the engine: the declarations are activityModel pitzerHMW, davies or edwardsPitzer on a speciated solution, and "
      + "Pitzer, eNRTL or OlssonNaOH in the aqueous block of a package; the formulation of LiBr-water is looked up in "
      + "src/thermo/DedicatedFormulation.cpp. The salt mixture is treated in the chapter "
      + "\"Salt mixtures\", the acid gases in the sour-water chapter, a refit in the operation electrolyteFit.",
  },
  {
    n: 8,
    title: "Pair records",
    body: "Pitzer and eNRTL are as wide as their records: one file per "
      + "cation-anion pair. When a case asks for a pair that no record "
      + "holds, the engine stops and names the files it searched; it "
      + "substitutes no neighbor and falls back to no other model. MgSO\\(_4\\) "
      + "shows both answers. Under Pitzer the engine finds the record and returns a coefficient. Under eNRTL "
      + "it stops, and its own line names the pair and the file it searched for. The line is the state of the "
      + "catalogue on the day of the run: a record added there, or in the case, turns it into an answer. The record files are "
      + "data/standards/parameters/eNRTL/<cation>-<anion>.dat for eNRTL and "
      + "data/standards/parameters/Pitzer/pairs/<cation>-<anion>.dat for "
      + "Pitzer; for eNRTL a case may carry its own pair in "
      + "constant/electrolyte/enrtl.dat, the first place the engine searches.",
  },
];

export const EM_LIMITS: readonly LessonLimit[] = [
  {
    id: "25C",
    title: "Temperature",
    body: "The tables, the runs and the comparison on this page are at 298.15 K, "
      + "and nothing here says how a model behaves away from it. Where a "
      + "temperature dependence comes from, which records carry one, and what "
      + "happens outside it, is the question of the chapter \"Temperature\" "
      + "of this section, with the counts of the catalogue and a model held "
      + "to measured KCl at 40, 60 and 80 °C.",
  },
  {
    id: "in-sample",
    title: "In-sample comparisons",
    body: "The catalogue's eNRTL records for KCl, CaCl2 and Na2SO4 were "
      + "regressed to the tables drawn here, so their small errors show that "
      + "the fit worked. For CaCl2 and Na2SO4 the regression held every "
      + "fourth row out; those rows are interleaved points of the same "
      + "source and cannot contradict it. The Pitzer records and the NaCl "
      + "eNRTL record are not regressed here to a table, but their "
      + "sources fitted them to measurements of the same salts at 25 °C "
      + "(each Pitzer record names its source line, Appelo 2015, Appl. "
      + "Geochem. 55; Chen et al. 1982, Table 1, for the eNRTL record of "
      + "NaCl), so at 25 °C their small errors also show the quality of a "
      + "fit and not a prediction. The comparison table states each case.",
  },
  {
    id: "dilute",
    title: "Measured range",
    body: "The measured tables begin at 0.1 mol/kg. Below that molality the "
      + "curves are the model's alone, and the limiting law is compared with "
      + "the tables from 0.1 mol/kg upward.",
  },
  {
    id: "one-salt",
    title: "Single salt in water",
    body: "The comparison is single-salt. Mixtures of salts (pitzerHMW), a "
      + "second solvent (eNRTL, mixed-solvent form), concentrated mixtures with a formulation of their own and dissolved acid gases "
      + "(edwardsPitzer) appear in the selection as stated criteria, not as "
      + "curves checked against measurement in this chapter.",
  },
  {
    id: "davies-range",
    title: "Davies range and water activity",
    body: "The runs of Davies extend to I = 2 mol/kg, four times the band the "
      + "engine declares (about 0.5 mol/kg, Davies 1962), far enough to show "
      + "the equation leave the data. The water activity of Davies is the "
      + "ideal one on the species carried, so its osmotic coefficient "
      + "describes ion pairing and not the water.",
  },
  {
    id: "osmotic",
    title: "Osmotic pressure",
    body: "The pressure computed is the thermodynamic minimum. It takes the "
      + "molar volume of pure water for the {@partial-molar-property|partial molar volume} of water in "
      + "the solution, ignores the compressibility of water, and omits the "
      + "concentration at the membrane wall, which in a module exceeds the "
      + "bulk value.",
  },
  {
    id: "sources",
    title: "Sources of the relations",
    body: "The limiting law and the osmotic pressure are derived in the "
      + "chapter. The Pitzer and eNRTL relations are stated as the engine "
      + "evaluates them, with the printed forms they follow named in each "
      + "section.",
  },
];

/** Problems at the foot of the chapter: each names its section by title
 *  and carries its answer. */
export const EM_QUIZ: readonly QuizQuestion[] = [
  {
    id: "ion-not-ideal", steps: [1],
    q: "Why does the activity coefficient of an ion differ from one in a dilute solution?",
    options: [
      "Ions are ideal when dilute and the difference is experimental error",
      "The Coulomb field is long-ranged: the ionic atmosphere lowers the energy of the ion at dilutions where a neutral solute is already ideal",
      "The solvent is not water",
      "The temperature is too low",
    ],
    correct: 1,
    feedback: "The Debye-Hückel limit is the first term of every model in this "
      + "chapter; it is exact only at infinite dilution (section Debye-Hückel limiting law).",
  },
  {
    id: "dh-limit-value", steps: [1],
    q: "The limiting law with A_phi = 0.3915 is applied to NaCl at 0.01 mol/kg. What is the mean activity coefficient?",
    options: [
      "0.942",
      "0.772",
      "0.889",
      "0.998",
    ],
    correct: 2,
    feedback: "I = 0.01 mol/kg and |z+ z-| = 1, so ln gamma = -3 x 0.3915 x "
      + "sqrt(0.01) = -0.11745 and gamma = exp(-0.11745) = 0.889.",
  },
  {
    id: "what-each-adds", steps: [2, 3, 4],
    q: "What separates Davies from Pitzer and eNRTL?",
    options: [
      "Davies has the most fitted parameters",
      "Davies adds a charge-only correction with nothing to fit; Pitzer and eNRTL add terms fitted to the salt",
      "Pitzer needs no data",
      "eNRTL applies to water only",
    ],
    correct: 1,
    feedback: "Davies works for any ion and is right while the charge "
      + "dominates; the other two are right further, for the salts the "
      + "catalogue holds a record of (sections Davies equation, Pitzer "
      + "equations and eNRTL).",
  },
  {
    id: "davies-cacl2", steps: [2],
    q: "Davies' equation with A = 0.51 is applied to CaCl2 at 0.05 mol/kg. What is the mean activity coefficient?",
    options: [
      "0.577",
      "0.793",
      "0.409",
      "0.866",
    ],
    correct: 0,
    feedback: "I = 0.5 x (0.05 x 4 + 0.10 x 1) = 0.15 mol/kg, sqrt(I) = 0.3873; "
      + "sqrt(I)/(1 + sqrt(I)) - 0.3 I = 0.2792 - 0.045 = 0.2342; log10 gamma = "
      + "-0.51 x 2 x 0.2342 = -0.2389 and gamma = 0.577.",
  },
  {
    id: "fitted-or-not", steps: [5],
    q: "A model agrees with a measured table within a small error. What decides whether the agreement shows predictive power?",
    options: [
      "The color of the curve",
      "Whether the salt is a chloride",
      "Whether the model was fitted to that very table",
      "Nothing: a small error is proof",
    ],
    correct: 2,
    feedback: "Agreement with the fitting data shows that the fit worked, not "
      + "that the model predicts (section Comparison with measured tables).",
  },
  {
    id: "osmotic", steps: [6],
    q: "Why does the choice of activity model change the pressure a reverse-osmosis pump must supply?",
    options: [
      "The pump efficiency depends on the model",
      "The membrane changes with the model",
      "The osmotic pressure depends on the water activity, which differs between models",
      "It does not: osmotic pressure is a constant",
    ],
    correct: 2,
    feedback: "Water flows to the salty side until the pressure there has risen "
      + "by the osmotic pressure, which is set by the water activity, so the "
      + "deviation of a model is a design number (section Osmotic pressure).",
  },
  {
    id: "osmotic-nacl", steps: [6],
    q: "NaCl at 0.5 mol/kg has a molal osmotic coefficient of 0.92 at 298.15 K. With the molar volume of water 1.807e-5 m3/mol and M_w = 0.018015 kg/mol, what osmotic pressure follows?",
    options: [
      "11.4 bar",
      "45.5 bar",
      "24.7 bar",
      "22.7 bar",
    ],
    correct: 3,
    feedback: "ln a_w = -nu m M_w phi = -2 x 0.5 x 0.018015 x 0.92 = -0.016574; "
      + "Pi = (8.314462618 x 298.15 / 1.807e-5) x 0.016574 = 2.274e6 Pa = "
      + "22.7 bar. The ideal solution (phi = 1) gives 24.7 bar.",
  },
  {
    id: "no-pair", steps: [8],
    q: "A case asks for a salt pair for which no Pitzer or eNRTL record exists. What does the engine do?",
    options: [
      "Substitutes a neighboring salt",
      "Falls back to Davies silently",
      "Sets the activity coefficient to one",
      "Stops and names the files it searched",
    ],
    correct: 3,
    feedback: "The engine neither substitutes nor falls back; it stops by "
      + "name, so an absent record is visible (section Pair records).",
  },
];
