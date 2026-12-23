/*---------------------------------------------------------------------------*       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \|//      H eat-transfer | https://choupo.org
     \\|///     O perations    |
      \|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  The engineering family of electrolyte activity models, as a handbook chapter
  (C704, chapter 2 of "Electrolyte activity models"): Bromley with one parameter
  per salt, Meissner with one reduced curve per salt, beside Pitzer and beside
  the evaluated tables of the tree.  Every number about a model's accuracy is
  an engine run of the page; none is written here.

  Sources read for this chapter: the engine's own kernels (the files named in
  each "In the engine" note), Bromley (1973, eq. 4) and Meissner (1980, eq. 4)
  as the Theory Guide sections sec:bromley-engineering and sec:meissner-q
  print them.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";

/** The source lines this lesson cites, each with a fragment it must contain
 *  (held by tests/electrolyteEngineering.test.ts). */
export const EE_CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "src/thermo/electrolyte/Bromley.cpp", line: 55, contains: "A25 = 0.511" },
  { file: "src/thermo/electrolyte/Bromley.cpp", line: 567, contains: "const double eq4 = -A25 * zz * u / (1.0 + u)" },
  { file: "src/thermo/electrolyte/Bromley.cpp", line: 568, contains: "(0.06 + 0.6 * B) * zz * I / std::pow(1.0 + ap * I, 2)" },
  { file: "src/thermo/electrolyte/Meissner.H", line: 43, contains: "Gamma0 = [1 + B (1 + 0.1 I)^q - B] Gamma*" },
  { file: "src/thermo/electrolyte/Meissner.cpp", line: 220, contains: "const double B = 0.75 - 0.065 * q" },
  { file: "src/thermo/electrolyte/Meissner.cpp", line: 221, contains: "1.0 + 0.055 * q * std::exp(-0.023 * I * I * I)" },
  { file: "src/thermo/electrolyte/Bromley.cpp", line: 413, contains: "d.I_max = 6.0" },
  { file: "src/propertyOps/AqueousIonActivity.H", line: 48, contains: "validation { dataset" },
];

export const EE_OPENING =
  "A Pitzer record is three or four fitted numbers per pair of ions and exists for the "
  + "pairs that someone measured. Two older families need less. Bromley's "
  + "equation has one parameter, B, per salt, which can be built from two ion "
  + "values when the salt is absent from the records; Meissner's method has one "
  + "parameter, q, and a family of curves. This chapter runs the three "
  + "families on one salt and one molality grid at 25 °C, draws them beside "
  + "the critically evaluated tables, reads what each one costs "
  + "in accuracy per salt, and shows where the families part: at high "
  + "molality and for salts of higher charge, where the engine reports an "
  + "extrapolation in a note beside the curve.";

export const EE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "One parameter per salt",
    body: "Bromley (1973) writes the mean activity coefficient of a single salt as the "
      + "{@debye-huckel-limiting-law|Debye-Hückel} term in a closest-approach form, plus a term in the {@ionic-strength|ionic strength} "
      + "with a coefficient that depends on the single parameter \\(B\\), plus a term "
      + "linear in \\(I\\). The parameter is fitted to the activity data of the salt "
      + "at 25 °C, so inside the data the equation is a smooth fit with one adjustable "
      + "number. When the salt is absent from the paper's table of salt values, the paper builds \\(B\\) "
      + "from two ion contributions and a product of two correction terms; the engine "
      + "states which of the two it used, in a note under the figure.",
    formula: String.raw`\log_{10}\gamma_\pm = -\frac{A\,\lvert z_+z_-\rvert\sqrt{I}}{1+\sqrt{I}} + \frac{(0.06+0.6B)\,\lvert z_+z_-\rvert\,I}{\left(1+\frac{1.5}{\lvert z_+z_-\rvert}\,I\right)^{2}} + B\,I`,
    where: [
      { sym: "\\gamma_\\pm", means: "{@mean-ionic-activity-coefficient|mean ionic activity coefficient} of the salt on the {@molality|molality} scale" },
      { sym: "A", means: "Debye-Hückel slope of water at 25 °C on the log10 scale, 0.511 in the engine", unit: "kg0.5/mol0.5" },
      { sym: "z_+z_-", means: "product of the magnitudes of the charge numbers of cation and anion (1 for NaCl, 2 for CaCl2 and for Na2SO4)" },
      { sym: "I", means: "ionic strength, half the sum of molality times charge squared over the ions", unit: "mol/kg" },
      { sym: "B", means: "Bromley's parameter of the salt, from its pair record or built from the two ions", unit: "kg/mol" },
    ],
    note: "In the engine: Bromley's equation (4) is evaluated in src/thermo/electrolyte/Bromley.cpp "
      + "(A = 0.511 at line 55, the equation as checked by the self-test at lines 567 and 568), "
      + "through the same per-ion interface the {@speciation|speciation} kernel calls, so the curve here is the "
      + "surface a flowsheet uses. The note of the run under each figure states B for the pair "
      + "and whether it is a fitted salt value or an estimate.",
  },
  {
    n: 2,
    title: "Reduced activity coefficient of Meissner",
    body: "Meissner's method reduces the activity coefficient of a salt to one scale: "
      + "the reduced coefficient \\(\\Gamma\\) is the mean coefficient raised to the "
      + "power one over the product of the charges, so that salts of different valence "
      + "fall on neighbouring curves against the ionic strength. Meissner (1980) prints "
      + "an analytic family of curves in which one number, \\(q\\), selects the "
      + "curve of the salt; for a salt absent from the records the engine estimates q and "
      + "says so.",
    formula: String.raw`\begin{aligned}
\Gamma &= \gamma_\pm^{1/\lvert z_+z_-\rvert} \\
\log_{10}\Gamma &= -\frac{A\sqrt{I}}{1+C\sqrt{I}} + \log_{10}\left[1 + B_q\left((1+0.1\,I)^{q}-1\right)\right] \\
B_q &= 0.75-0.065\,q, \qquad C = 1+0.055\,q\,\exp\left(-0.023\,I^{3}\right)
\end{aligned}`,
    where: [
      { sym: "\\Gamma", means: "reduced activity coefficient of the salt" },
      { sym: "q", means: "Meissner's parameter of the salt: selects the curve, from the pair record or estimated" },
      { sym: "B_q", means: "coefficient fixed by q alone" },
      { sym: "C", means: "closest-approach coefficient, a function of q and I" },
    ],
    note: "In the engine: the curve is Meissner::logGamma0 in src/thermo/electrolyte/Meissner.cpp "
      + "(B_q at line 220, C at line 221; the form is printed at line 43 of Meissner.H). q is "
      + "stated by the engine for each pair in the notes of the run, with the temperature rule "
      + "it chose; the page reads it from there.",
  },
  {
    n: 3,
    title: "Comparison with measured tables at 25 °C",
    body: "Each family is asked for the activity coefficient of the salt at the molalities "
      + "of rows of the evaluated tables (Hamer and Wu 1972 for NaCl and KCl, Goldberg "
      + "and Nuttall 1978 for CaCl2, Goldberg 1981 for Na2SO4; for NaCl, KCl and CaCl2 the rows of "
      + "the published cases bromley_gamma_hamer_wu and meissner_q_curves, so that one deviation has one value), and the engine "
      + "returns the mean absolute deviation, in per cent, as the diagnostic "
      + "gamma_AAD_pct of each run. Bromley's parameter was fitted to activity data of the "
      + "same salts at 25 °C, so for Bromley the table measures how well one number "
      + "fits, and for {@pitzer-equations|Pitzer}, whose records were fitted to the same salts, likewise: neither "
      + "number is a prediction. Meissner's q is one number per salt, and the table shows "
      + "what that single number costs for each salt.",
  },
  {
    n: 4,
    title: "Band of the family",
    body: "Past the molality of the tables the three curves are the models' alone. For "
      + "1-1 chlorides they stay close for a long way. For salts of higher charge they part "
      + "at two to three mol/kg, and at six mol/kg a curve can lie a factor away from "
      + "another. The engine states, in a note, the ionic-strength class above which "
      + "Meissner's curve for a pair is an extrapolation; Bromley states a band of its own "
      + "(6 mol/kg, Bromley.cpp line 413). Both curves go on returning a number past it. A difference between two "
      + "families is an estimate of how uncertain the answer is, and a lower bound on that "
      + "uncertainty: families fitted to overlapping data can agree and both be wrong.",
  },
  {
    n: 5,
    title: "Self-tests of the run",
    body: "Each run of Bromley and Meissner prints deviations that the engine measures on "
      + "itself, always on the same three salts at fixed ionic strengths, whatever salt the run is about: the mean activity coefficient against Bromley's equation (4), the {@osmotic-coefficient|osmotic coefficient} against his equation (5), the "
      + "{@gibbs-duhem|Gibbs-Duhem} relation between activity coefficient and osmotic coefficient by finite "
      + "difference, and for Meissner the split of the per-ion coefficients against the "
      + "reduced curve. They prove that the code evaluates the equations it states and that "
      + "its two outputs are consistent with each other. They do not prove that the equations "
      + "describe the salt: that is the work of the comparison with measurement, "
      + "and it is only as wide as the table.",
  },
];

export const EE_LIMITS: readonly LessonLimit[] = [
  {
    id: "in-sample",
    title: "Fitted to the same salts",
    body: "Bromley's B values were fitted to 25 °C activity data of the salts they are drawn "
      + "for, and the Pitzer records likewise. Agreement with the tables on this page "
      + "measures the quality of a fit and is not a test of prediction. A salt without a "
      + "record is estimated, and the run says so.",
  },
  {
    id: "single-salt",
    title: "Single salt at 25 °C",
    body: "The curves are one salt in water at 25 °C. Mixtures, the temperature dependence "
      + "of each family and the dependence of the answer on the parameter set belong to the "
      + "chapters that follow in this section; Bromley is checked by the engine from 0 to "
      + "100 °C and Meissner states 25 to 120 °C.",
  },
  {
    id: "measured-range",
    title: "Range of the tables",
    body: "The evaluated tables end below the molality at which the curves are drawn for CaCl2, "
      + "Na2SO4 and KCl (the last row of the KCl table is 4.5 mol/kg, the grid reaches 6). Beyond the last row the curves are the models' alone, and the "
      + "shaded part of each figure marks that range.",
  },
  {
    id: "enthalpy",
    title: "No enthalpy from Meissner",
    body: "Meissner supplies the activity coefficients and the osmotic coefficient from two "
      + "separate correlations, so the engine rejects it, by name, as the source of an enthalpy "
      + "or an {@entropy|entropy}.",
  },
];

/** Open problems at the foot of the chapter: statement and a worked solution apart. The
 *  states are CaCl2 at 2.5 mol/kg and Na2SO4 at 1.5 mol/kg; the numbers are read from the run. */
export interface EeProblem { n: number; title: string; salt: "CaCl2" | "Na2SO4"; m: number }
export const EE_PROBLEMS: readonly EeProblem[] = [
  { n: 1, title: "Difference between families", salt: "CaCl2", m: 2.5 },
  { n: 2, title: "Reduced coefficient and the charge product", salt: "Na2SO4", m: 1.5 },
];
