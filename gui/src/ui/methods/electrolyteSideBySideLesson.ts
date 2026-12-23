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
  Two electrolyte models side by side, as a handbook chapter (C704, chapter 5
  of "Electrolyte activity models"): the disagreement of two models built
  from different data, read as the range of two predictions on a result and never as
  the error itself.  Every number is an engine run of the page, a row of a
  published `expected` file or a count made on a grid; none is written here.

  Sources read for this chapter: the Theory Guide section
  sec:electrolyte-side-by-side, src/thermo/electrolyte/SideBySide.cpp, the
  case tutorials/props/electrolyte/pitzer_vs_bromley_side_by_side and its
  `expected`, and the twins tutorials/steady/membranes/
  membrane30_ro_ion_basis_{pitzer,bromley} with their READMEs.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";

/** The source lines this lesson cites, each with a fragment it must contain
 *  (held by tests/electrolyteSideBySide.test.ts). */
export const SBS_CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "src/thermo/electrolyte/SideBySide.cpp", line: 25, contains: "kMajor" },
  { file: "src/thermo/electrolyte/SideBySide.cpp", line: 26, contains: "kBand" },
  { file: "src/thermo/electrolyte/SideBySide.cpp", line: 118, contains: "T < sp.lo - 0.01" },
  { file: "src/propertyOps/Speciate.cpp", line: 438, contains: 'dict->found("compareWith")' },
  { file: "src/propertyOps/AqueousIonActivity.H", line: 48, contains: "validation { dataset" },
];

export const SBS_OPENING =
  "When no measurement exists at the state of interest, two activity models built from different "
  + "data can still be run on that state, and their difference is read as the range of the two predictions. For "
  + "two predictions a and b and any true value t, at least one of them is off by |a - b| / 2 or more; the "
  + "spread gives neither the error of the midpoint nor a coverage probability, and it can be small "
  + "beside a common systematic error: both models can share a source, and both can leave the range of their data together. This "
  + "chapter reads the table the engine prints for a state priced by Pitzer-HMW beside Bromley, "
  + "maps the disagreement over molality and temperature, follows it into a reverse-osmosis "
  + "vessel where it moves the recovery by a few hundredths of a point, shows a state where "
  + "three families answer and none can be right, and closes with the selection table: how far "
  + "in molality the two stay within 5 % and within 25 % of each other.";

export const SBS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The table the engine prints",
    body: "A state priced by {@pitzer-equations|Pitzer}-HMW can be read through the engineering family without changing "
      + "the run: the operation says compareWith bromley, and the engine prints, for every "
      + "cation-anion pair that carries more than 1 % of the {@ionic-strength|ionic strength}, the activity "
      + "coefficient of each family on the same speciated {@molality|molalities}, the difference of Bromley "
      + "from Pitzer in per cent, and the water activity of each. Two rules are printed and not "
      + "applied: a warning when a major pair differs by more than 25 %, and a sentence when the "
      + "temperature terms of the Pitzer record do not reach the temperature of the run. Pitzer "
      + "stays the reference; the table moves no number of the run. The first table below is the "
      + "three states of a published case, whose recorded rows equal the values shown; the second "
      + "is a state set by the reader.",
    formula: String.raw`\Delta_\gamma = 100\left(\frac{\gamma_\pm^{\mathrm{Bromley}}}{\gamma_\pm^{\mathrm{Pitzer}}}-1\right)`,
    where: [
      { sym: "\\Delta_\\gamma", means: "difference of the Bromley coefficient from the Pitzer-HMW coefficient, the one the engine prints", unit: "%" },
      { sym: "\\gamma_\\pm", means: "{@mean-ionic-activity-coefficient|mean ionic activity coefficient} of the pair on the molality scale, from each family on the same speciated state" },
    ],
    note: "In the engine: a pair is major above 1 % of I (src/thermo/electrolyte/SideBySide.cpp, line 25), the warning "
      + "band is the constant on line 26, the temperature sentence is raised where the run lies outside the span of the "
      + "Pitzer record (line 118), and the comparison is opt-in on speciate (src/propertyOps/Speciate.cpp, line 437). "
      + "The Theory Guide section sec:electrolyte-side-by-side states the rules.",
  },
  {
    n: 2,
    title: "Where the families part",
    body: "The difference is not a constant of a salt: it depends on molality and on temperature. "
      + "The figure draws the difference of Bromley from Pitzer-HMW against molality at three "
      + "temperatures for one salt, each point an engine value of the same ionActivity grid "
      + "that the chapter on temperature draws against temperature. The shape of the difference depends on the salt, the molality and the temperature, and for a "
      + "2-1 chloride it changes sign; beyond about 45 °C the Pitzer record of a 2-1 chloride is itself outside "
      + "the span of its calorimetric slopes. "
      + "A difference between two models there says "
      + "that at least one of the two is off by half of it or more, and says nothing on which of the "
      + "two is closer to the truth: the tree holds no measured activity coefficient of these "
      + "salts away from 25 °C.",
    note: "In the engine: the grid is the one of the chapter on temperature (one ionActivity operation per family and temperature, "
      + "src/propertyOps/AqueousIonActivity.H, line 48 for the operation's validation block); the same case is "
      + "sent here, so a value shown in both chapters has one origin.",
  },
  {
    n: 3,
    title: "What a disagreement costs in a unit",
    body: "A unit does not use the activity coefficient of an ion pair; it uses the quantity its "
      + "model needs. The reverse-osmosis module uses the water activity, through the osmotic "
      + "pressure, and both families fit the water activity of the chlorides closely. The "
      + "published twins of one reverse-osmosis stage on six ions differ in one word of the "
      + "thermodynamic dictionary, the family. The table reads their published recorded "
      + "values, the cumulative {@recovery|recovery} after three of the seven elements: a flowsheet run is "
      + "not repeated by the page. A difference of several per cent in the activity coefficient "
      + "of the dominant pair moves the recovery of the vessel by less than a tenth of a "
      + "percentage point. The disagreement of the models was large in the quantity "
      + "they disagree on and small in the quantity the unit reads.",
    formula: String.raw`\Delta_R = 100\left(R_{\mathrm{B}}-R_{\mathrm{P}}\right)`,
    where: [
      { sym: "\\Delta_R", means: "difference of the recovery of the vessel under Bromley from that under Pitzer-HMW", unit: "percentage points" },
      { sym: "R_{\\mathrm{B}}", means: "cumulative water recovery of the vessel after the element under Bromley, permeate flow over feed flow" },
      { sym: "R_{\\mathrm{P}}", means: "the same recovery under Pitzer-HMW" },
    ],
    note: "In the engine: both recoveries are rows of the published expected files of the two cases "
      + "(kpi RO1 recovery_elem1 to recovery_elem7 and water_recovery); the membrane reads the model "
      + "through the water activity, a_w, of the package.",
  },
  {
    n: 4,
    title: "Agreement is not accuracy",
    body: "Sodium sulfate runs to 6 mol/kg on every family, above the solubility of the salt at both "
      + "temperatures of the figure, and the three families return a number each. At 25 °C they "
      + "stay within tens of per cent of each other; at 100 °C they differ by a factor. "
      + "No family extrapolates in concentration, and nothing in the number says that the state "
      + "cannot exist as a solution: only the engine's notes do. Two models in agreement "
      + "inside the data of both say nothing outside it, and two models in disagreement outside "
      + "it are not ranked by the disagreement.",
    note: "In the engine: each family is one ionActivity operation per temperature; the notes of the run "
      + "(validity of the pair, Meissner's maximum ionic strength) are part of the structured result.",
  },
  {
    n: 5,
    title: "Which family where",
    body: "The table sets, for each salt and temperature, the largest molality of the grid up to which "
      + "the two families stay within 5 % of each other at every molality of the grid below it, "
      + "and the same for 25 %. It is generated from the runs of this page: the grid of "
      + "the chapter on temperature, from 0.5 to 3 mol/kg in steps of 0.5. A dash means that the two already "
      + "differ by more than the band at the first point; a value equal to the end of the "
      + "grid means that no limit was found, not that none exists. The table is where the "
      + "choice of family matters for a result, and where it can be left to convenience.",
    note: "In the engine: the values are the ionActivity runs of Pitzer-HMW and Bromley of the grid; the largest "
      + "molality within a band is the page's declared step, a maximum over the grid.",
  },
];

export const SBS_LIMITS: readonly LessonLimit[] = [
  {
    id: "difference-is-not-error",
    title: "A difference is not an error",
    body: "Both families can share a source: Bromley's parameters and the 25 °C values of the Pitzer records "
      + "were fitted to overlapping tables of activity coefficients. At least one of the two predictions differs from the true value by half the "
      + "spread or more, but the spread is not a bound on the uncertainty of a result (it gives neither the error of "
      + "the midpoint nor a coverage), and an agreement is not a validation of either.",
  },
  {
    id: "only-pitzer",
    title: "Only on Pitzer-HMW, only with Bromley values",
    body: "The comparison is printed only for a state priced by Pitzer-HMW and only when every major pair "
      + "has a Bromley value. Sulfates of calcium are not shown beside Bromley: the association of "
      + "calcium and sulfate is counted twice on that family (a known fault), so the comparison "
      + "there would measure the defect.",
  },
  {
    id: "recorded-unit",
    title: "The unit is a recorded run",
    body: "The reverse-osmosis twins are read from the published expected files, not run by the page: "
      + "a flowsheet of that size does not belong in a browser. One stage at one feed is not "
      + "a statement about every unit: a unit that reads the activity coefficient of a pair, as a "
      + "solubility does, can feel the difference at full size.",
  },
  {
    id: "no-window-kcl",
    title: "Potassium chloride is left out",
    body: "The Pitzer record of K-Cl leaves its temperature span undeclared, so the table could not "
      + "mark where the record ends; the salt is left out of the reader's choice until the record states it.",
  },
];

/** Open problems; the states lie on no table of the page. */
export type SbsProblem =
  | { n: 1; title: string; salt: "NaCl"; tc: number; m: number }
  | { n: 2; title: string; element: number };
export const SBS_PROBLEMS: readonly SbsProblem[] = [
  { n: 1, title: "The range of two models", salt: "NaCl", tc: 70, m: 2.5 },
  { n: 2, title: "The disagreement along the vessel", element: 3 },
];
