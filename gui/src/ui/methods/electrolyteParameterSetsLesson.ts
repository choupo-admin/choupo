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
  Parameter sets and solubility, as a handbook chapter (C704, chapter 3 of
  "Electrolyte activity models"): an attraction between two ions can be
  written as an ion pair with a constant or as a virial coefficient; a
  parameter set declares which, and its solubility constants were fitted with
  that choice.  Every number on the page is an engine run or a line of a
  catalogue record read as text; none is written here.

  Sources read for this chapter: the Theory Guide section
  sec:pitzer-set-complexes (Harvie, Moller and Weare 1984, Table 4 for the
  complexes of their system; Appelo 2015 for the Ca-SO4 coefficients and the
  gypsum constant), the catalogue records named in each "In the engine" note,
  Zen (1965), Table 8 and its discussion, on the page images.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import {
  BRINE_END, COEFFICIENT_RATIO, CONSTANT_RATIO, CROSSED, SALTY_COUNT, SALT_FROM, WATER_25, deviation, off, saltMean, saltSpread,
} from "./electrolyteSolubilityFacts.js";

/** The source lines this lesson cites, each with a fragment it must contain
 *  (held by tests/electrolyteParameterSets.test.ts). */
export const EP_CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "src/thermo/electrolyte/SpeciationSolver.cpp", line: 1091, contains: "legacy = true;" },
  { file: "data/standards/parameters/Pitzer/pairs/Ca-SO4.dat", line: 25, contains: "complexes ( );" },
  { file: "data/standards/parameters/Pitzer/pairs/Ca-SO4.dat", line: 32, contains: "solidPhases ( gypsumAppelo2015 anhydriteAppelo2015 );" },
  { file: "data/standards/components/gypsum.dat", line: 28, contains: "sameSolidAs gypsum;" },
];

export const EP_OPENING =
  "An attraction between Ca2+ and SO4 2- can be written in two ways. The ion-pair way adds a "
  + "species, CaSO4(aq), with a formation constant, and gives the free ions a simple activity "
  + "coefficient. The virial way keeps the salt fully dissociated and lets a second virial "
  + "coefficient carry the attraction. A parameter set chooses one of the two, and the solubility "
  + "constant of the solid was fitted with that choice. This chapter runs gypsum at 25 °C on four "
  + "parameter sets, from pure water to 6 mol/kg of NaCl: the two ways counted together, the "
  + "coefficients alone with the constant of another set, the set as shipped, and Davies. The "
  + "four sets give solubilities that differ by a large factor, and the page shows the lines "
  + "the engine prints to say why. The last section puts the curves beside measurements, in water and in salt.";

const n0 = (v: number): string => Math.abs(v).toFixed(0);

export const EP_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Two ways to write one attraction",
    body: "With the ion pair, the association equilibrium has a constant and the activity "
      + "coefficients of the free ions only carry the long-range part. With complete "
      + "dissociation, the same attraction is a large negative second virial coefficient "
      + "\\(\\beta^{(2)}\\) in the {@pitzer-equations|Pitzer} term \\(B_{ca}\\) of the pair. A fit of either "
      + "form reproduces the measured activity of the salt; the two forms cannot be added, "
      + "because each one already accounts for the whole attraction. Harvie, Møller and Weare "
      + "(1984) chose the virial way for every pair of their system except for a few "
      + "pairs the data required, so their coefficients for the sulfates are those of a model without the "
      + "ion pairs, and the {@speciation|speciation} network of the engine, which comes from an ion-pairing "
      + "database, holds those pairs.",
    formula: String.raw`K_{\mathrm{A}} = \frac{a_{\mathrm{CaSO_4(aq)}}}{a_{\mathrm{Ca}^{2+}}\,a_{\mathrm{SO_4^{2-}}}}
      \qquad\text{or}\qquad
      B_{ca} = \beta^{(0)} + \beta^{(1)}\,g(\alpha_1\sqrt{I}) + \beta^{(2)}\,g(\alpha_2\sqrt{I}),
      \quad g(x) = \frac{2\left[1-(1+x)e^{-x}\right]}{x^{2}}`,
    where: [
      { sym: "K_{\\mathrm{A}}", means: "association constant of the neutral ion pair, a function of temperature only" },
      { sym: "a_{\\mathrm{CaSO_4(aq)}}", means: "activity of the neutral ion pair" },
      { sym: "a_{\\mathrm{Ca}^{2+}}", means: "activity of the free calcium ion" },
      { sym: "a_{\\mathrm{SO_4^{2-}}}", means: "activity of the free sulfate ion" },
      { sym: "B_{ca}", means: "second virial coefficient of the cation-anion pair in the Pitzer expansion", unit: "kg/mol" },
      { sym: "\\beta^{(0)}, \\beta^{(1)}, \\beta^{(2)}", means: "the three fitted coefficients of the pair; \\(\\beta^{(2)}\\) is nonzero only for strongly associating pairs", unit: "kg/mol" },
      { sym: "\\alpha_1, \\alpha_2", means: "ranges of the two terms", unit: "kg0.5/mol0.5" },
      { sym: "e", means: "the base of the natural logarithm" },
      { sym: "g(x)", means: "the function of the Pitzer expansion that decays from 1 at x = 0 to 0 for large x" },
      { sym: "I", means: "{@ionic-strength|ionic strength}", unit: "mol/kg" },
    ],
    note: "In the engine: a Pitzer pair record declares the complexes its fit was made with, and on pitzerHMW "
      + "a complex made of exactly the two members of a pair that has a record is activated only if the record names it "
      + "(a record without the key is announced as legacy and every complex stays active: SpeciationSolver.cpp line 1091).",
  },
  {
    n: 2,
    title: "Gypsum in water: three states",
    body: "Solubility is the amount of gypsum that goes into solution when the solid is in "
      + "equilibrium with water, here the total calcium offered less the amount the engine "
      + "leaves precipitated. The same equilibrium is run on three states of the same "
      + "catalogue. State A takes out the declaration of the sulfate records, so the engine "
      + "reads them as written before the key existed and activates the ion pairs beside the "
      + "coefficients: the attraction is counted twice. State B declares the set (no ion pair), "
      + "which counts the attraction once, but leaves the gypsum constant of the ion-pairing "
      + "database. State C is the catalogue as shipped: the coefficients and the constant that was "
      + "fitted with them. Each step takes the solubility down; the third is the change of one "
      + "constant.",
    note: "In the engine: the three states differ only in the records of the case. A and B are copies of the catalogue "
      + "records declared with variationOf, generated from the catalogue's own text with the declaration lines taken "
      + "out, so no coefficient is typed on this page. The engine prints, on state C, the two sentences shown under the bars.",
  },
  {
    n: 3,
    title: "Gypsum in NaCl",
    body: "Gypsum dissolves more in a salt solution than in water, because the ionic strength "
      + "lowers the {@activity-coefficient|activity coefficients} of Ca and SO4, and there is a maximum at a few mol/kg "
      + "after which the water activity falls and the solubility with it. A model that counts the "
      + "association twice puts the whole curve at a much higher level and almost flat over the upper "
      + "half of the range, with its maximum far from where the single count puts it. Davies, a "
      + "single-parameter extension of the {@debye-huckel-limiting-law|Debye-Hückel} limit with no {@pair-parameter|pair parameters}, agrees "
      + "with the coefficients in pure water because the ionic strength there is so low, and "
      + "parts from them as soon as salt is added: the engine says so in a note, because Davies "
      + "is trusted only to a fraction of a mol/kg.",
    note: "In the engine: a speciate operation with equilibrate { minerals ( gypsum ); }, one per NaCl {@molality|molality}, "
      + "per parameter set; the page subtracts the precipitated amount from the total. The measurements "
      + "that judge the curves stand in the section on measured solubility.",
  },
  {
    n: 4,
    title: "What a record declares",
    body: "The set is not in the code. Each Pitzer pair record carries two lists: the complexes "
      + "the fit was made with, and the solid phases whose solubility constant was fitted with the "
      + "coefficients. An empty list is itself a declaration (the fit assumed complete "
      + "dissociation); a record without the key is read as a legacy record. The table below reads those two lines from the catalogue files themselves.\n\n"
      + "The Pitzer records and their solubility constants are the set for waters near 25 °C, and it is closed: it is kept as "
      + "it is and not extended pair by pair. The standards aim at breadth, with reasonable starting values, and a case that needs more refits "
      + "the parameters to its own data and carries the result, as states A and B carry their own records here. A "
      + "validation case carries sealed copies of its records, so a change of the catalogue leaves it as it was.",
    note: "In the engine: complexes and solidPhases are keys of the record (the lines are in data/standards/parameters/Pitzer/pairs/Ca-SO4.dat, "
      + "lines 25 and 32), read by the speciation network when it assembles the complexes of a pitzerHMW run.",
  },
  {
    n: 5,
    title: "One solid, one saturation index",
    body: "A solubility constant is valid only with the activity coefficients it was fitted "
      + "with, so the catalogue can hold two constants of one solid. A run must not print both. "
      + "The second constant is a phase that declares which solid it is (sameSolidAs), and the "
      + "pair record of the set names the phases fitted with it; on pitzerHMW the solid takes "
      + "the named constant, on Davies it keeps the catalogue's. The engine prints one row of "
      + "saturation index and one line that says which constant it is on.",
    formula: String.raw`\mathrm{SI} = \log_{10}\frac{a_{\mathrm{Ca}^{2+}}\,a_{\mathrm{SO_4^{2-}}}\,a_{\mathrm{H_2O}}^{2}}{K_{\mathrm{sp}}}`,
    where: [
      { sym: "\\mathrm{SI}", means: "saturation index of gypsum: zero at equilibrium, positive when the solid precipitates" },
      { sym: "a_{\\mathrm{H_2O}}", means: "activity of water" },
      { sym: "K_{\\mathrm{sp}}", means: "solubility constant of the solid, the one fitted with the set of activity coefficients in use" },
    ],
    note: "In the engine: a phase with sameSolidAs gypsum; is never a row of its own (data/standards/components/gypsum.dat, line 28), "
      + "and the pair record of the set names it in solidPhases.",
  },
  {
    n: 6,
    title: "Measured solubility",
    body: "Start in pure water at 25 °C, where a handbook gives the solubility of gypsum. The table sets the states of this chapter beside "
      + "it. State A is far off: one measurement finds the double count. State C and Davies are both within about 1 %, so the same "
      + "measurement cannot choose between them.\n\n"
      + `A fifth model joins here, the extended {@uniquac|UNIQUAC} set Leal2025. Its record brings the pairs of the ions and the constants of its solids from one paper. In water it is `
      + `${Math.abs(deviation(WATER_25, "set")).toFixed(1)} % from the handbook, as good as state C. Yet its constant for gypsum is ${CONSTANT_RATIO.toFixed(2)} times the one of state C. Neither is wrong. `
      + `The activity coefficient of the set is larger too, ${COEFFICIENT_RATIO.toFixed(2)} times the other, and in the solubility the two nearly cancel. Exchange the constants between the two models and the answer is `
      + `${n0(off(CROSSED.setConstant, WATER_25.measured))} % too high on one and ${n0(off(CROSSED.pitzerConstant, WATER_25.measured))} % too low on the other. A constant and its coefficients are one piece.\n\n`
      + `Now add salt. Zen (1965) measured gypsum in sodium chloride at 35 °C, from water to the saturation of the salt. In the dilute part the points scatter too much to judge a model. Above ${SALT_FROM} mol/kg they decide. `
      + `The Pitzer set stays within ${n0(saltSpread("pitzer"))} % on average, above and below the ${SALTY_COUNT} points. Leal2025 is above every one of them, by ${n0(saltMean("set"))} % on average. `
      + `Davies has fallen to ${BRINE_END.davies.toFixed(3)} mol/kg at the end of the curve, where Pitzer gives ${BRINE_END.pitzer.toFixed(3)}.\n\n`
      + "Three models agreed in water. Only one of them holds in brine. A measurement judges a model where it was made, and a scaling study must look for one in the water of the plant.",
    formula: String.raw`S = \frac{\sqrt{K_{\mathrm{sp}}}}{\gamma_\pm\,a_{\mathrm{H_2O}}}`,
    where: [
      { sym: "S", means: "solubility of gypsum in pure water, the molality of the dissolved calcium sulfate", unit: "mol/kg" },
      { sym: "K_{\\mathrm{sp}}", means: "{@solubility-product|solubility constant} of gypsum in the set in use" },
      { sym: "\\gamma_\\pm", means: "{@mean-ionic-activity-coefficient|mean ionic activity coefficient} of calcium sulfate in the same set" },
      { sym: "a_{\\mathrm{H_2O}}", means: "activity of water, within 0.1 % of 1 in this solution" },
    ],
    note: "In the engine: activityModel extendedUNIQUAC/Leal2025 in a speciate operation takes the constants from the file solids.dat of the set "
      + "and says so. Theory Guide, 'The solids of a parameter set'. The tutorial euniquac05_halite_gypsum_leal2025 runs the solids in water.",
    leadsTo: { tool: "electrolyte-temperature", toolLabel: "Temperature dependence", stepTitle: "Two solids against measurement, from 0 to 100 °C",
      body: "That section heats the same solution and finds which half of the quotient, the constant or the coefficient, goes wrong." },
  },
];

export const EP_LIMITS: readonly LessonLimit[] = [
  {
    id: "measured-reach",
    title: "What the measurements can decide",
    body: "Zen reached each composition from both sides, by dissolving and by precipitating, and the runs differ: six in pure water at 35 °C spread over a quarter of their value. "
      + "They settle a difference of a half and leave one of a tenth open. The record of the Pitzer constant names measured solubilities among the data of its fit, "
      + "so its agreement in salt is no blind test. For Leal2025 the comparison in salt is one solid at one temperature; it says nothing about the other solids of the set.",
  },
  {
    id: "single-solid",
    title: "One solid",
    body: "Gypsum only, at 25 °C, with the brine of the last section at 35 °C. The Pitzer record of the pair names a constant of its own for anhydrite too. How the constants "
      + "move with temperature is the subject of the next chapter. A case that was sealed before the declarations "
      + "existed keeps its old copies of the records until it is imported again.",
  },
];

/** Open problems at the foot of the chapter; the NaCl molalities of the first two (1.5 and 5 mol/kg) appear nowhere else on the page. */
export interface EpProblem { n: number; title: string; nacl: number }
export const EP_PROBLEMS: readonly EpProblem[] = [
  { n: 1, title: "The cost of the double count", nacl: 1.5 },
  { n: 2, title: "Where the curve has turned", nacl: 5 },
  { n: 3, title: "One solid with two constants", nacl: 0 },
];
