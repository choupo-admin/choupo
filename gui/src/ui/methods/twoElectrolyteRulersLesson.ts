/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  twoElectrolyteRulersLesson -- the text of the chapter
  `two-electrolyte-rulers` (BACKLOG C1049; design
  docs/design/c1049-two-rulers.md).  Eight sections, one question each.  The
  text quotes no number of a run: the examples take theirs from
  twoElectrolyteRulersFacts.ts, and the reach of each model has its one home
  in electrolyteChoiceFacts.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";

/** The engine lines this chapter speaks about; tests/twoElectrolyteRulers.test.ts reads each one back. */
export const TER_ENGINE_SOURCES = [
  { file: "src/thermo/electrolyte/ExtendedUNIQUAC.cpp", line: 186, contains: "a missing interaction is refused, never",
    claim: "a set is read only if every pair of its species is printed" },
  { file: "src/thermo/electrolyte/ExtendedUNIQUAC.cpp", line: 244, contains: "Refused -- no zero interaction is",
    claim: "an ion outside the set stops the run, and the line lists the ions of the set" },
  { file: "src/thermo/electrolyte/ExtendedUNIQUAC.cpp", line: 260, contains: "return v.u0 + v.ut * (T - Tref_);",
    claim: "each pair carries two numbers, a value at 25 °C and a slope in temperature" },
  { file: "src/thermo/electrolyte/ExtendedUNIQUAC.cpp", line: 467, contains: "outside the set's window",
    claim: "a temperature outside the window of the set is announced and the model still answers" },
  { file: "src/thermo/electrolyte/ExtendedUNIQUAC.cpp", line: 433, contains: "double ExtendedUNIQUAC::relativeEnthalpy(",
    claim: "the heat of mixing is the temperature derivative of the same function" },
  { file: "src/thermo/ThermoPackageBuilder.cpp", line: 1204, contains: "prices water and the ions",
    claim: "a package on a set takes no second solvent, no second liquid and no solid" },
  { file: "src/thermo/electrolyte/PitzerHMW.cpp", line: 151, contains: "if (!d && (!set || !set->closed)) d = findPitzerPair(cation, anion);",
    claim: "the multi-ion Pitzer model looks for a pair record, and a pair without one keeps zero coefficients" },
  { file: "src/thermo/electrolyte/SaltFromCatalogue.H", line: 675, contains: "electrolyte: no Pitzer pair (",
    claim: "a single salt without a Pitzer record stops the run by name" },
  { file: "src/thermo/electrolyte/SaltFromCatalogue.H", line: 999, contains: "eNRTL: no parameters for (",
    claim: "a salt without an eNRTL record stops the run by name" },
  { file: "src/unitOperations/crystallisation/CrystallisationSaturation.cpp", line: 472, contains: "[drowningOut] m_sat is UNCHANGED from the aqueous datum:",
    claim: "Pitzer with an alcohol keeps the solubility of pure water, and the run says so" },
  { file: "src/thermo/AqueousCaloric.cpp", line: 431, contains: "dilution in it (printed as omittedL, not added)",
    claim: "the speciated enthalpy on Pitzer leaves the heat of dilution out and prints it" },
] as const;

export const TER_TITLE = "Choosing an electrolyte model: the two rulers";

export const TER_OPENING = "A membrane concentrate, a brine preheater, a caustic evaporator and an amine absorber all hold ions in a liquid.  A flowsheet needs the activity of those ions and of the water around them, and the engine offers several "
  + "models that give it.  Why is one model not used for all four, and by what questions is one chosen?";

export const TER_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "How fine is a ruler, and for how many salts?",
    body: "A jeweler's ruler shows tenths of a millimeter and is as long as a finger.  A tape is coarser and reaches across a room.  Nobody asks which is right; the task chooses.  An activity model is a ruler in this sense: it puts a number on a solution, and two things matter about it.\n\n"
      + "The first is how fine it is.  That is measured on one salt, as the distance between the model and the salt's own measured table.  The equation below gives the distance at one {@molality|molality}, for the {@mean-ionic-activity-coefficient|mean ionic activity coefficient}.\n\n"
      + "The second is how far it reaches: how many salts, mixtures and temperatures one collection of numbers serves.  A small distance on one salt says nothing about this.\n\n"
      + "Two models of the engine stand at the two ends.  The {@pitzer-equations|Pitzer equations} were fitted salt by salt.  Extended {@uniquac|UNIQUAC} was fitted to a whole family of salts at once, over a wide range of temperature.  On sodium chloride at 25 °C, row by row against the same table, "
      + "Pitzer is much the finer.  The second model wanders to both sides of the measured line by a few per cent.  That is the price of serving the whole family, and the rest of the chapter asks what the price buys.",
    formula: String.raw`\delta = 100\left(\frac{\gamma_\pm}{\gamma_\pm^{\mathrm{meas}}}-1\right)`,
    where: [
      { sym: "\\delta", means: "Deviation of a model from the measured value at one molality.", unit: "%" },
      { sym: "\\gamma_\\pm", means: "Mean ionic activity coefficient calculated by the model." },
      { sym: "\\gamma_\\pm^{\\mathrm{meas}}", means: "Value of the measured table at the same molality." },
    ],
  },
  {
    n: 2,
    title: "What numbers does each ruler hold?",
    body: "What did each model take from the data to be so different?\n\nPitzer keeps its numbers by salt.  A record holds a few coefficients for one cation with one anion, and further records hold the mixtures.  A salt is added by adding its record, and no other salt feels it.\n\n"
      + "Extended UNIQUAC keeps its numbers in two layers.  Each ion has a size and a surface.  Each pair of species has an interaction energy, and the pairs are of three kinds: an ion with water, a cation with an anion, and two ions of the same sign.  The energy of a pair is a value at 25 °C and a slope with temperature.\n\n"
      + "So can a new salt be built from two ions that are already known?  Only if their pair is known.  The number for sodium with chloride came from data on sodium chloride.  An ion added to the set needs a number with water and with every ion already there.\n\n"
      + "What comes free is different, and it is large.  The authors printed every pair of the set, so any solution of those ions can be calculated, in any proportion, without one more number.  That makes it a closed parameter set.  The drawing below shows it as a triangle of cells.  A salt lights a few cells; a mixture lights a few more; an ion from outside finds an empty row, "
      + "and there the engine stops and names the ion.",
    formula: String.raw`u_{ij}(T) = u^{0}_{ij} + u^{t}_{ij}\,(T - T_0)`,
    where: [
      { sym: "u_{ij}", means: "Interaction energy of the species i and j, divided by the gas constant.", unit: "K" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "u^{0}_{ij}", means: "Its value at 25 °C, one printed number for each pair.", unit: "K" },
      { sym: "u^{t}_{ij}", means: "Its slope with temperature, the second printed number of the pair." },
      { sym: "T_0", means: "Reference temperature, 298.15 K.", unit: "K" },
      { sym: "i,\\ j", means: "Two species of the set: water or an ion." },
    ],
    defines: [{ id: "closed-parameter-set", name: "Closed parameter set", terms: ["closed parameter set", "closed set of parameters"] }],
    note: "In the engine: a set is a folder of data/standards/parameters/ExtendedUNIQUAC with its species and its interactions, and it is read only when every pair is there (src/thermo/electrolyte/ExtendedUNIQUAC.cpp).  Pitzer records are files, one for each cation and anion.",
  },
  {
    n: 3,
    title: "Why is a set never mixed with another?",
    body: "If a set lacks an ion, why not borrow its row from another paper?\n\nBecause the numbers of a set were found together.  An error left by one pair was taken up by the others until the whole family fitted.  Take one number out, and its partners compensate for something that has gone.\n\nThe published sets show this.  The set of 1999 "
      + "added ammonia, ammonium and the ions of carbon dioxide to that of 1996 and kept the older pairs as they were; on sodium chloride the two give the same numbers.  The set of 2025 was made for minerals and for carbon dioxide.  It kept the fitted pairs of the older ions and fitted dissolved carbon dioxide again, almost pair by pair.\n\nThe two rows for carbon dioxide are far apart, and each was right among its own partners.  "
      + "A mixture of the two describes nothing that anyone fitted.\n\nFor this reason a set has a name, a case declares it by that name, and it is used whole.  The rule is the same for Pitzer parameters and the solubility constants that go with them.",
    leadsTo: { tool: "electrolyte-parameter-sets", toolLabel: "Parameter sets and solubility", stepTitle: "Gypsum in water: three states",
      body: "That chapter shows, on gypsum, what happens when one piece of a set is replaced." },
  },
  {
    n: 4,
    title: "What happens away from 25 °C?",
    body: "Much of a plant is warmer than 25 °C.  Which ruler still holds there?\n\nThe answer depends on what was measured, so two cases must be kept apart.\n\nWhere there are data, the set moves as one body.  Every fitted pair has its slope, and the slopes were fitted to measurements up to 110 °C.  A Pitzer salt moves only as well as its own record.  The record of "
      + "sodium chloride was fitted over the whole range, and there Pitzer stays the finer ruler from 0 to 100 °C.  The record of potassium chloride took its slopes from heats measured at 25 °C.  A slope at one point is a good guide nearby and a poor one far away: as the solution warms, the deviation of Pitzer grows, passes that of the set, and goes on growing.  The set stays where it was.\n\n"
      + "So neither \"Pitzer is a 25 °C model\" nor \"Pitzer is always finer\" is true.  The window belongs to the record of each salt, and the record must be read.\n\nWhere there are no data, both models still answer.  The set announces that its window was left.  A Pitzer record announces it if it declares a window, and otherwise says nothing.  An announcement is honest, "
      + "but it measures nothing.",
    leadsTo: { tool: "electrolyte-temperature", toolLabel: "Temperature dependence of electrolyte models", stepTitle: "KCl at 40, 60 and 80 °C against measurement",
      body: "The terms that carry a Pitzer record away from 25 °C, how many records have them, and the same potassium chloride row by row." },
  },
  {
    n: 5,
    title: "Where does each stop in concentration?",
    body: "A set that holds to 110 °C sounds safe for a hot evaporator.  Is it?\n\nTemperature and concentration are two directions, and a model can reach far in one and not in the other.  In the set of 1996 the authors treat hydroxide as fully dissociated up to 6 mol/kg.  Beyond that molality some ions stay together, and the equation counts them all as free.\n\n"
      + "Caustic soda shows the effect.  Drawn against concentration, the heat released on dilution has an odd shape: it rises, falls below zero, and climbs again.  Up to the limit the set draws that shape from the pairs of its ions.  Beyond the limit the measured heat climbs steeply and the set stays far below.\n\n"
      + "Why not stretch the model?  Because a caustic evaporator needs one mixture only, over its whole range.  For such a mixture people have written a formulation of its own, with many coefficients fitted to that liquid alone.  The engine holds one for sodium hydroxide in water and one for lithium bromide in water, the liquid of an "
      + "{@absorption-refrigeration|absorption chiller}.  It is the finest ruler of all and the shortest: a third component makes another liquid, and the formulation no longer applies.",
    note: "In the engine: OlssonNaOH is named by the case; the formulation of LiBr-water is found from the list of components, and it ends the run at a state outside its window.  On the operation `ionActivity` the set runs past 6 mol/kg of hydroxide without a word, so the limit is read in the record, set.dat.",
  },
  {
    n: 6,
    title: "Another solvent, or a salt with no data?",
    body: "Two questions remain that no temperature or concentration covers.\n\nThe first is a second solvent.  Alcohol screens the charges less than water does, the ions pull each other harder, and salt comes out of solution.  Pitzer records and the three sets of extended UNIQUAC were fitted in water.  A set stops when a second solvent is declared.  Pitzer goes on and keeps the "
      + "solubility of pure water, and the run says that it did.  The model for this work is eNRTL.  Its long-range term reads the permittivity of the mixed solvent, and with a named set it also serves the amine solutions that absorb carbon dioxide.\n\n"
      + "The second is a salt that nobody measured.  No model invents it.  Extended UNIQUAC stops and lists its ions, and eNRTL stops and names the file it looked for.  Pitzer stops as well when the salt is alone.  In a water of many ions it does something more dangerous: the pair without a record counts as zero, and the run goes on in silence.  "
      + "The remedy is the same everywhere: a measurement of the salt, by weighing or by cell, and a fit inside the case.  What such a fit is worth for a salt that was not in it, only a {@sealed-test|sealed test} can say.\n\nThe map below puts the tasks of these sections beside the models.",
    leadsTo: { tool: "isopiestic-method", toolLabel: "The isopiestic method", stepTitle: "From the tables to the parameters of a model",
      body: "How a salt is measured and how its parameters come out of the weighings." },
  },
  {
    n: 7,
    title: "What does one function buy?",
    body: "A heater asks for an enthalpy, a crystallizer for an activity.  Must they come from the same model?\n\nIn extended UNIQUAC they do.  The model is one formula for the {@excess-property|excess} part of the {@gibbs-energy|Gibbs energy}.  Its slope with the amount of an ion gives the activity coefficient.  Its slope with temperature gives the heat of mixing.  "
      + "An energy balance and a phase equilibrium built on it cannot contradict each other.\n\nThe price is that the heat inherits the coarseness.  Against calorimetric data for sodium chloride the curve has the right shape and stands low in the dilute half.  In a heater this matters little, because the heat of mixing is a small part of the duty.  Leaving it out matters more than its error.\n\n"
      + "Pitzer includes the heat for one salt with a calorimetric fit.  For a water with many ions the engine leaves it out and prints what it left out, because many pairs hold no slope to calculate it from.",
    formula: String.raw`L_\phi = -\frac{R T^2}{n_s} \sum_i n_i \left(\frac{\partial \ln \gamma_i}{\partial T}\right)_{P,n}`,
    where: [
      { sym: "L_\\phi", means: "Heat of dilution of the salt: the enthalpy of the solution above that of the same salt at infinite dilution, for one mole of salt.", unit: "J/mol" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "n_s", means: "Moles of salt.", unit: "mol" },
      { sym: "n_i", means: "Moles of the species i; the sum runs over water and the ions.", unit: "mol" },
      { sym: "\\gamma_i", means: "Activity coefficient of the species i." },
      { sym: "P", means: "Pressure, held constant.", unit: "Pa" },
      { sym: "n", means: "All amounts, held constant.", unit: "mol" },
    ],
    leadsTo: { tool: "electrolyte-property-ledger", toolLabel: "Properties for a unit", stepTitle: "Four equipments come to the ledger",
      body: "That chapter takes one brine and draws every property out of the one function, down to a heater, an evaporator, a membrane and a crystallizer." },
    note: "In the engine: a package that declares ionic extendedUNIQUAC prints that the heat of mixing is included in the enthalpy of the liquid, as in the case euniquac03_nacl_kcl_heater.",
  },
  {
    n: 8,
    title: "How is the choice made?",
    body: "The sections above turn into a few questions, asked in this order.\n\nFirst, what is in the liquid besides water and ions?  An amine or a second solvent calls for eNRTL.  Dissolved ammonia, carbon dioxide or hydrogen sulfide call for the Edwards form of the Pitzer equations, which has terms for neutral molecules.\n\n"
      + "Second, is it one of the mixtures with a formulation of its own, and nothing else?  Then that formulation.\n\nThird, does the task leave 25 °C or ask for heats?  If every ion is inside one closed set, extended UNIQUAC serves, mixtures included.  For one salt, compare with its Pitzer record first; it may have been fitted over the same temperatures.\n\n"
      + "What remains is a water near 25 °C with many ions, solids that may form and perhaps a membrane.  That is the ground of Pitzer, and of Davies in the most dilute waters.\n\nAnd if no question is answered with yes, or the record of the salt ends before the task does?  Then the choice is no longer among models.  The next step is a measurement and a fit.",
  },
];

export const TER_LIMITS: readonly LessonLimit[] = [
  { id: "named-rows", title: "The rows that were compared",
    body: "Every deviation belongs to the salts, temperatures and molalities named beside it: sodium chloride, potassium chloride and sodium hydroxide.  Another salt of the same set may stand closer or farther." },
  { id: "tables", title: "Smoothed tables and earlier fits",
    body: "At 25 °C the measured values are tables that their authors drew through many series, and the parameters of both models come from data of the same kind.  The comparison shows how well each equation bends to one salt.  It is no test on data that the models never saw." },
  { id: "mixtures", title: "Mixtures are served, and not judged here",
    body: "A closed set calculates any mixture of its ions.  The comparisons with measurement on this page hold one salt each, so the quality of the set on a mixture is still an open question for the user." },
  { id: "own-formulations", title: "The formulations of one mixture",
    body: "That of sodium hydroxide is compared here on its heat of dilution at 25 °C.  Its boiling points and that of lithium bromide are treated in their own cases." },
  { id: "silence", title: "What the run leaves unsaid",
    body: "Three things pass in silence: a molality beyond the data of a record, a Pitzer temperature where the record declares no window, and a pair of ions without a record in the multi-ion Pitzer model.  The user must look for each one before trusting the number." },
];
