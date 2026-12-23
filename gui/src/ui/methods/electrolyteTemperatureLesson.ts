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
  Where the temperature dependence of an electrolyte model comes from, as a
  handbook chapter (C704, chapter 4 of "Electrolyte activity models"): the
  Gibbs-Helmholtz route for an activity coefficient and for a solubility
  constant, what the catalogue carries, one measured anchor (KCl at 40, 60 and
  80 C against Snipes, Manly and Ensor), a pair outside its window, and the
  solid whose standard state carries the rest.  Every number is an engine run
  of the page or a count of the files of the tree; none is written here.

  Sources read for this chapter: the Theory Guide sections
  sec:pitzer-temperature-forms and sec:ksp-two-layer, the record headers of
  data/standards/parameters/Pitzer/pairs, the rows of the tree's Snipes tables
  and the engine files named in each "In the engine" note.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";

/** The source lines this lesson cites, each with a fragment it must contain
 *  (held by tests/electrolyteTemperature.test.ts). */
export const ET_CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "src/thermo/electrolyte/PitzerSingleSalt.H", line: 72, contains: "tCorrelationForm linearSlopes" },
  { file: "src/thermo/PairAudit.H", line: 362, contains: '(above ? "ABOVE" : "BELOW")' },
  { file: "src/thermo/electrolyte/SpeciationSolver.cpp", line: 1586, contains: "log10 K(T) = log10 K(25C) + dH/(R ln10)" },
  { file: "src/thermo/electrolyte/SpeciationSolver.cpp", line: 1608, contains: "logK25 + (analyticLogK(kt.a, T) - analyticLogK(kt.a, 298.15))" },
  { file: "src/propertyOps/AqueousIonActivity.H", line: 48, contains: "validation { dataset" },
];

export const ET_OPENING =
  "A model of an electrolyte solution is fitted at one temperature, almost always 25 °C, and "
  + "its reach in temperature is whatever someone measured besides. The activity coefficient reaches "
  + "a temperature through an integral of an excess enthalpy; a solubility constant through an "
  + "integral of a heat of solution. This chapter follows both routes in the engine: what the "
  + "catalogue of Pitzer records carries, how three models compare with measured activity coefficients of "
  + "KCl at 40, 60 and 80 °C, what the engine says when a pair of ions is used outside the window "
  + "of its record, and how gypsum and anhydrite change places while the Ca-SO4 coefficients "
  + "stay at their 25 °C values.";

export const ET_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Temperature from an excess enthalpy",
    body: "The activity coefficient of a salt is a Gibbs energy of mixing, so its temperature "
      + "derivative at fixed {@molality|molality} is an enthalpy: the relative {@partial-molar-property|partial molar enthalpy} of the "
      + "salt, \\(\\bar L_2 = \\bar H_2 - \\bar H_2^\\infty\\), the enthalpy change when one mole of salt is added to an "
      + "infinite amount of solution of that molality, measured from its value at infinite dilution. Integrated from 25 °C, the relation "
      + "gives the coefficient at T when the enthalpy is known along the path. A {@pitzer-equations|Pitzer} record "
      + "carries that enthalpy in one of two forms: linear slopes of \\(\\beta^{(0)}\\), "
      + "\\(\\beta^{(1)}\\) and \\(C^{\\phi}\\) in T, fitted to calorimetric data around 25 °C, or "
      + "a series in T over a wide range. A record with neither keeps its 25 °C parameters at "
      + "every T; the {@debye-huckel-limiting-law|Debye-Hückel} slope of the solvent follows T for every record. Bromley and "
      + "Meissner carry T through a rule of their own (Bromley's equation (33), Meissner's "
      + "q(T)), fitted to activity data and not to calorimetry.",
    formula: String.raw`\left(\frac{\partial \ln\gamma_\pm}{\partial T}\right)_{P,m} = -\frac{\bar L_2}{\nu R T^{2}}, \qquad \ln\gamma_\pm(T) = \ln\gamma_\pm(T_0) - \int_{T_0}^{T}\frac{\bar L_2}{\nu R T'^{2}}\,\mathrm{d}T'`,
    where: [
      { sym: "\\gamma_\\pm", means: "{@mean-ionic-activity-coefficient|mean ionic activity coefficient} of the salt on the molality scale" },
      { sym: "\\bar L_2", means: "relative partial molar enthalpy of the dissolved salt (its enthalpy of dilution to infinite dilution)", unit: "J/mol" },
      { sym: "\\nu", means: "number of ions per formula unit of the salt (2 for KCl, 3 for CaCl2)" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
      { sym: "T", means: "absolute temperature", unit: "K" },
      { sym: "T_0", means: "reference temperature of the fit, 298.15 K" },
    ],
    note: "In the engine: a Pitzer record says which form it carries in its tCorrelationForm line "
      + "(src/thermo/electrolyte/PitzerSingleSalt.H, line 72); a record with neither keeps beta0, "
      + "beta1 and Cphi at 25 °C. The Theory Guide section sec:pitzer-temperature-forms prints the "
      + "forms and the rule that converts a printed form into the slots of a record.",
  },
  {
    n: 2,
    title: "What the catalogue carries",
    body: "The records of the catalogue are the only source of temperature dependence a Pitzer run "
      + "has. The table counts them from the files themselves: how many records exist, how many "
      + "carry any temperature dependence, in which form, and how many declare the temperature span "
      + "of their data. A record without a span is used at any temperature without a sentence "
      + "from the engine; a record with one makes the engine say so on leaving it. The counts "
      + "change when the catalogue does; the page reads the directory and types none of them.",
    note: "In the engine: the span is announced by the validity note the activity kernels share "
      + "(src/thermo/PairAudit.H, line 362), which names the pair, the temperature "
      + "of the run and the distance to the span.",
  },
  {
    n: 3,
    title: "KCl at 40, 60 and 80 °C against measurement",
    body: "Snipes, Manly and Ensor (1975) derived activity coefficients of KCl from their own measured "
      + "heats of dilution, at 40, 60 and 80 °C. These are the temperature anchor of the section: "
      + "three molalities at each temperature, in the tree as a transcribed table. The three "
      + "families are run at the molalities of the rows and the engine scores each run by the mean "
      + "absolute deviation of the activity coefficient, gamma_AAD_pct. The result separates a "
      + "model's name from its data: the Pitzer-HMW record of KCl, accurate at 25 °C, carries "
      + "linear slopes fitted around 25 °C and no declared span, and its deviation grows with "
      + "temperature until it is the largest of the three at 80 °C, while the engine prints "
      + "no sentence about the pair. Bromley and Meissner carry rules fitted to activity data "
      + "over a temperature range of their own. No temperature range is declared "
      + "for this record; the page shows the state as it is.",
    note: "In the engine: each family is one ionActivity operation with a validation block "
      + "(src/propertyOps/AqueousIonActivity.H, line 48), scored on the rows of the measured table; "
      + "the table is the one of the published case bromley_kcl_temperature_anchor.",
  },
  {
    n: 4,
    title: "A pair outside its window",
    body: "A Pitzer record that declares the span of its data makes the engine announce the "
      + "extrapolation, once per run, with the pair, the temperature and the distance to the span. "
      + "The figure puts Pitzer-HMW beside Bromley for one salt over the temperature range of "
      + "Bromley's rule; the shaded part lies beyond the span the engine states for the Pitzer "
      + "record of the pair. Where the two families part, at least one of them is off by half of "
      + "the difference or more, and the difference says nothing on which: neither is measured here, since the tree holds no "
      + "activity coefficient of these salts away from 25 °C apart from KCl.",
    note: "In the engine: the sentence is the same validity note (src/thermo/PairAudit.H, line 362); "
      + "it is printed the first time the pair is used outside its span in a run, so the page "
      + "starts a run of its own for the temperature chosen.",
  },
  {
    n: 5,
    title: "The solid carries the rest",
    body: "A solubility is an {@equilibrium-constant|equilibrium constant} divided by activity coefficients, and the "
      + "constant belongs to the solid, not to the activity model. The engine moves \\(K_{sp}\\) in "
      + "T from the heat of solution of the solid ({@vant-hoff-equation|van't Hoff}, constant enthalpy) or, where the "
      + "catalogue carries it, from an analytic expression anchored on the 25 °C value. Gypsum "
      + "and anhydrite are the case: the Ca-SO4 record carries no temperature dependence, so its "
      + "coefficients stay at 25 °C, and the whole change of solubility with temperature, "
      + "including the change of the stable solid between the hydrate and the anhydrous salt, "
      + "comes from the two constants K(T) and from the Debye-Hückel slope of the solvent, the only part of the "
      + "activity model that follows T here. The engine prints a sentence saying so for every run.",
    formula: String.raw`\frac{\mathrm{d}\ln K_{sp}}{\mathrm{d}T} = \frac{\Delta H^{\circ}}{R T^{2}}, \qquad \ln K_{sp}(T) = \ln K_{sp}(T_0) - \frac{\Delta H^{\circ}}{R}\left(\frac{1}{T}-\frac{1}{T_0}\right)`,
    where: [
      { sym: "K_{sp}", means: "solubility constant of the solid, on the activity scale" },
      { sym: "\\Delta H^{\\circ}", means: "standard enthalpy of dissolution of the solid, positive when dissolving absorbs heat", unit: "J/mol" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
      { sym: "T", means: "absolute temperature", unit: "K" },
      { sym: "T_0", means: "reference temperature of the constant, 298.15 K" },
    ],
    note: "In the engine: the constant-enthalpy form is SpeciationSolver.cpp line 1586; the analytic form "
      + "anchored on the 25 °C constant is line 1608. The Theory Guide section sec:ksp-two-layer "
      + "carries the Gibbs-Helmholtz argument, and the tutorial ksp_temperature runs the calcite, "
      + "gypsum and halite indices from 10 to 80 °C.",
  },
];

export const ET_LIMITS: readonly LessonLimit[] = [
  {
    id: "three-points",
    title: "One anchor, three molalities",
    body: "The measured KCl table has three molalities at each temperature. It anchors the "
      + "temperature behaviour of one salt in the 1-1 family and measures it nowhere else: the "
      + "tree holds no measured activity coefficient of a 2-1 salt away from 25 °C, so in the "
      + "window figure neither family is judged right.",
  },
  {
    id: "no-solubility-data",
    title: "No measured solubility in the tree",
    body: "The solubility of gypsum and anhydrite against temperature is the engine's answer and "
      + "is not compared with a measured curve: the tree holds no such data. The page shows "
      + "where the temperature behaviour comes from, not that it is right.",
  },
  {
    id: "above-range",
    title: "Above 100 °C",
    body: "Bromley's rule is checked by the engine from 0 to 100 °C and Meissner's q states 25 to "
      + "120 °C. Above that a third family, Helgeson's extended Debye-Hückel with a standard "
      + "state for ions at high temperature, is the usual choice at moderate molality. The "
      + "page draws the families the engine runs and no curve for that one.",
  },
  {
    id: "equilibrium-ceiling",
    title: "An equilibrium ceiling",
    body: "The gypsum and anhydrite runs allow both solids to precipitate from a solution that "
      + "holds only calcium and sulfate and report what is thermodynamically stable. The engine "
      + "labels the result an equilibrium ceiling and not a deposit prediction; kinetics is not "
      + "in the model.",
  },
];

/** Open problems: statement and worked solution apart; the states lie outside every table and
 *  selector of the page (a molality between the selector's choices; a temperature the gypsum
 *  figure does not draw). */
export type EtProblem =
  | { n: 1; title: string; salt: "CaCl2"; tc: number; m: number }
  | { n: 2; title: string; tc: number };
export const ET_PROBLEMS: readonly EtProblem[] = [
  { n: 1, title: "A pair beyond its span", salt: "CaCl2", tc: 70, m: 2.5 },
  { n: 2, title: "Which solid, and how much dissolves", tc: 120 },
];
