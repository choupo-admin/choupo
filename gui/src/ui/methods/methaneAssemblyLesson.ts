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
  methaneAssemblyLesson -- the text of the chapter "Assembly of a methane
  combustion mechanism" (tool methane-assembly; C458, C535,
  docs/design/c535-handbook-chapter.md): the opening paragraph, one step per
  quantity or method, the problems and the limits.

  Each relation is written as the engine evaluates it, read in
  src/thermo/reaction/Reaction.cpp (modifiedArrheniusRate, falloffRate,
  thirdBodyConcentration, equilibriumKc), src/unitOperations/batch/
  BatchReactor.cpp (the CHEMKIN unit conversions on load, the sensitivity) and
  src/applications/choupoBatch/main.cpp (the ignition delay); where the
  textbook form differs, both are given and named.  The figure and the worked
  examples are in MethaneAssemblyTool.tsx and their arithmetic in
  src/case/methaneAssembly.ts.

  No engine number is typed here: each number of the chapter is an engine run
  (the seven shipped cases) or a row of the recorded comparison, which
  gui/tests/methaneAssembly.test.ts holds to its source, and the gate
  check_lesson_typed_numbers holds that line.  Every file:line below is held
  to its text by the same test.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const METHANE_OPENING = "The ignition delay \\(\\tau\\) of a methane, oxygen and nitrogen mixture "
  + "heated at once to a known temperature and pressure is the time at which the temperature runs away; "
  + "a shock tube measures it behind a reflected shock.  A mechanism predicts it from the rate "
  + "constants \\(k = A\\,T^{b}\\exp(-E_a/RT)\\) of its elementary reactions, and the rate constants "
  + "are taken from a published mechanism, one record per reaction.  A mechanism assembled from the "
  + "records in stages shows what each class of reactions decides: the hydrogen and oxygen core "
  + "alone leaves methane unchanged; the abstraction of hydrogen from methane forms the methyl "
  + "radical \\(\\mathrm{CH_3}\\); the branching \\(\\mathrm{CH_3 + O_2 = CH_3O + O}\\) starts the "
  + "runaway; the oxidation of \\(\\mathrm{CH_2O}\\) to \\(\\mathrm{CO}\\) and \\(\\mathrm{CO_2}\\) "
  + "sets the final temperature; and the pressure-dependent recombination of two methyl radicals "
  + "into ethane delays the ignition by an {@order-of-magnitude|order of magnitude} at the pressure of the measurement.  "
  + "The figure is the engine's batch reactor run on the six stages in turn, a closed adiabatic "
  + "vessel of constant volume started at the temperature and pressure of one shock-tube point; "
  + "the sensitivity coefficients of the delay to every rate constant and a recorded comparison "
  + "with the measured delays of the whole paper follow.";

export const METHANE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Ignition delay",
    defines: [
      { id: "ignition-delay", name: "Ignition delay",
        terms: ["ignition delay", "ignition delays"] },
    ],
    body: "In a shock tube a reflected shock heats the test gas almost at once to a known temperature "
      + "and pressure and holds it there; after an induction time the mixture ignites and the "
      + "pressure and the temperature rise abruptly.  That induction time is the ignition delay.  "
      + "Petersen, Davidson and Hanson measured it for methane at pressures from tens to hundreds "
      + "of atmospheres, and the chapter takes one of their points (Table 2, page 86: mixture 2, "
      + "three parts methane, two oxygen, ten nitrogen) as its target.  The engine's batch reactor "
      + "stands for the gas behind the reflected shock: a closed vessel at constant volume, "
      + "adiabatic, started at the measured temperature and pressure, with the reactions of the "
      + "case integrated together.  The experimenters define the delay by the extrapolation of the "
      + "steepest pressure rise to the baseline.  The engine reports the instant of the steepest "
      + "temperature rise, published as the KPI tauIgnition of every adiabatic batchReactor whose "
      + "temperature rose by more than 200 K: sampled on every accepted integrator step and at "
      + "eighths of the step by the dense output, with \\(\\tau\\) the midpoint of the interval of "
      + "largest slope (the IgnitionTracker of src/applications/choupoBatch/main.cpp); where a run "
      + "lacks the dense output the value is read on the write grid, the line "
      + "`if (d > best)` at src/applications/choupoBatch/main.cpp:2509, and it is printed but not "
      + "published.  The log line states which of the two was used.  The sensitivity analysis of "
      + "the last sections uses a third definition, the time at which the temperature first "
      + "exceeds its {@initial-estimate|starting value} by a declared rise (400 K when the case gives none), "
      + "interpolated linearly inside the step (BatchReactor.cpp, sensitivityTau_); the three "
      + "values are close for a runaway as sharp as this one and are not interchangeable.  Every "
      + "stage of the assembly is the same vessel with the same start; only the reactions the case "
      + "lists change.",
    formula: String.raw`\tau = t\Big|_{\max\,\mathrm{d}T/\mathrm{d}t}`,
    where: [
      { sym: "\\tau", means: "the ignition delay: the time at which the temperature rises fastest", unit: "s" },
      { sym: "t", means: "time since the vessel was started", unit: "s" },
      { sym: "T", means: "the temperature of the gas in the vessel", unit: "K" },
      { sym: "\\mathrm{d}T", means: "differential of the temperature", unit: "K" },
      { sym: "\\mathrm{d}t", means: "differential of time", unit: "s" },
      { sym: "\\max", means: "the largest value of the slope over the run" },
    ],
    note: "The six stages are tutorials/batch/combustion/methane01_h2o2_core to methane06_assembled; "
      + "methane07_sensitivity is a seventh case, the sensitivity of the assembled set.  The start "
      + "is the same in all: it is written in the case's 0/internalStates/vessel, with the page of "
      + "the paper it is read from.",
  },
  {
    n: 2,
    title: "Rate constant of an elementary reaction",
    body: "A library record gives one elementary reaction by its equation, with the rate constant "
      + "as printed in the source: the pre-exponential factor \\(A\\) in cm3, mol and s, the "
      + "temperature exponent \\(b\\) and the activation energy \\(E_a\\) in cal/mol, with the "
      + "journal page.  A case asks for records by set name (reactionSets in constant/reactions, "
      + "read at src/thermo/reaction/KineticsLibrary.cpp:461-462) and lists the reactions it "
      + "integrates.  The engine evaluates \\(k = A\\,T^{b}\\exp(-E_a/RT)\\); a record with "
      + "\\(b = 0\\) takes the branch that omits the power, so that plain {@arrhenius-law|Arrhenius} reactions are "
      + "unchanged (Reaction::modifiedArrheniusRate).  On load the engine converts the printed "
      + "units to SI, kmol, m3 and s: \\(A\\) is multiplied by \\((10^{-3})^{m-1}\\) for a "
      + "reaction of molecularity \\(m\\) and \\(E_a\\) by 4.184 into J/mol (BatchReactor.cpp, "
      + "ckA_ and ckEa_).  A record declared reversible takes its reverse rate constant from "
      + "detailed balance, \\(k_r = k_f/K_c\\), with the ideal-gas concentration-basis "
      + "\\(K_c\\) of the thermodynamic package (Reaction::equilibriumKc).  The constants of the "
      + "carbon records are those of one published mechanism, Appendix A of Miller and Bowman "
      + "(1989), as printed; they are not evaluated constants.  The mechanism begins with the "
      + "hydrogen and oxygen core of O Conaire and co-workers (2004), which holds no reaction of a "
      + "carbon species: methane in a mixture of methane, oxygen and nitrogen reacts with a "
      + "radical only, and the mixture holds none, so the temperature stays at its initial value "
      + "and the engine prints no ignition delay, because the temperature did not rise by 200 K.",
    formula: String.raw`k = A\,T^{b}\,\exp\!\Big(\!-\frac{E_a}{R\,T}\Big)`,
    where: [
      { sym: "k", means: "the rate constant of an elementary reaction (the forward rate is k times the concentrations of the reactants)", unit: "cm3, mol, s" },
      { sym: "A", means: "the pre-exponential factor of the record, as printed", unit: "cm3, mol, s" },
      { sym: "T", means: "the temperature of the gas (as in the first section)", unit: "K" },
      { sym: "b", means: "the temperature exponent of the record, as printed" },
      { sym: "E_a", means: "the activation energy of the record, as printed", unit: "cal/mol" },
      { sym: "R", means: "the gas constant", unit: "cal/(mol K)" },
      { sym: "\\exp", means: "the exponential function" },
    ],
    note: "Each record's A, b and Ea are the printed ones, held to the table the review read from the "
      + "page images by bin/curate/check_kinetics_library.py.  The textbook form of an "
      + "elementary rate constant is the same law; the engine adds the unit conversion on load and "
      + "the detailed-balance reverse leg.",
  },
  {
    n: 3,
    title: "Hydrogen abstraction from methane",
    body: "Methane is attacked by oxygen, by hydrogen atoms, by hydroxyl, by oxygen atoms and by "
      + "hydroperoxyl; each attack removes one hydrogen atom and leaves the methyl radical "
      + "\\(\\mathrm{CH_3}\\).  The five records are reactions A3 to A6 of Miller and Bowman, "
      + "Appendix A, each with its page.  Only the reaction with molecular oxygen needs no radical "
      + "to start from, and it is the slow one of the set; the others consume the radicals that "
      + "the hydrogen and oxygen core produces once it has been started.  With these five records "
      + "added to the core, methyl forms in trace amount and the temperature moves little: "
      + "\\(\\mathrm{CH_3}\\) is formed and no listed reaction consumes it, so the products of "
      + "oxidation do not form and the heat release remains small.  A chain that ends in a species "
      + "with no consuming reaction does not ignite.",
    formula: String.raw`\ce{CH4 + X <=> CH3 + HX}, \qquad r = k\,C_{\ce{CH4}}\,C_{\ce{X}}`,
    where: [
      { sym: "r", means: "the forward rate of the attack", unit: "kmol/(m3 s)" },
      { sym: "k", means: "the rate constant of the reaction, as in the previous section", unit: "m3/(kmol s)" },
      { sym: "C_{\\ce{CH4}}", means: "the concentration of methane, in kmol/m3 as the engine prints it", unit: "kmol/m3" },
      { sym: "C_{\\ce{X}}", means: "the concentration of the attacking species X: O2, H, OH, O or HO2, in kmol/m3 as the engine prints it", unit: "kmol/m3" },
    ],
  },
  {
    n: 4,
    title: "Chain branching of the methyl radical",
    defines: [
      { id: "chain-branching", name: "Chain branching",
        terms: ["chain branching"] },
    ],
    body: "The methyl radical reacts with molecular oxygen to give \\(\\mathrm{CH_3O}\\) and an "
      + "oxygen atom: one radical consumed and two produced.  This chain branching multiplies the "
      + "radical pool, which is what makes a hydrocarbon mixture runaway.  The methyl radical "
      + "also reacts with oxygen atoms and with hydroperoxyl, and recombines with hydrogen "
      + "(A2); \\(\\mathrm{CH_3O}\\) loses a hydrogen and becomes formaldehyde, "
      + "\\(\\mathrm{CH_2O}\\).  With these records added the mixture ignites, and the delay "
      + "the engine prints is a small fraction of the measured one.  The carbon stops at "
      + "formaldehyde, since no listed reaction consumes it, but the branching reaction alone "
      + "is sufficient to drive the temperature up.  An ignition delay that is too short is "
      + "evidence that a delaying reaction is yet to be added to the set; the sensitivity analysis of "
      + "the last section identifies the reactions that decide the delay.",
    formula: String.raw`\ce{CH3 + O2 <=> CH3O + O}`,
    note: "The reaction is A8 of Miller and Bowman, Appendix A.",
  },
  {
    n: 5,
    title: "Oxidation of formaldehyde to carbon monoxide and dioxide",
    body: "Formaldehyde is attacked by hydroxyl, hydrogen and oxygen and gives \\(\\mathrm{HCO}\\); "
      + "\\(\\mathrm{HCO}\\) decomposes or reacts with oxygen and gives carbon monoxide; the "
      + "\\(\\mathrm{CH_2}\\) made by the methyl step is oxidised in the same stage.  A further "
      + "stage turns \\(\\mathrm{CO}\\) into \\(\\mathrm{CO_2}\\), the step that releases about a third of the heat of combustion.  The final temperature of the vessel rises from "
      + "stage to stage because the carbon is oxidised further, while the ignition delay "
      + "changes little: it is set by the branching at the beginning of the chain, and the later "
      + "reactions decide how much heat the vessel finally holds.  The adiabatic final "
      + "temperature follows from the energy balance of the closed vessel at constant volume.",
    formula: String.raw`\sum_i n_{i,\mathrm{f}}\,u_i(T_\mathrm{f}) = \sum_i n_{i,0}\,u_i(T_0)`,
    where: [
      { sym: "n_{i,\\mathrm{f}}", means: "the amount of species i in the vessel at the end of the run", unit: "mol" },
      { sym: "n_{i,0}", means: "the amount of species i at the start", unit: "mol" },
      { sym: "u_i", means: "the molar internal energy of species i, from the formation enthalpies and the gas heat capacities of the package", unit: "J/mol" },
      { sym: "T_\\mathrm{f}", means: "the final temperature of the vessel", unit: "K" },
      { sym: "T_0", means: "the initial temperature of the vessel", unit: "K" },
      { sym: "\\sum", means: "the sum over the species of the vessel" },
    ],
    note: "The engine's energy basis is energy gasConstantV: the closed fixed-volume gas-phase "
      + "balance with the species' formation enthalpies and gas heat capacities, the gas being "
      + "ideal (P = nRT/V).  The relation above is that balance between the initial and the final "
      + "composition.",
  },
  {
    n: 6,
    title: "Pressure-dependent recombination of methyl radicals",
    body: "At the pressure of the shock tube two methyl radicals meet often.  They recombine into "
      + "ethane in a reaction that needs a third body to carry away the energy, so its rate "
      + "constant depends on pressure between a low-pressure limit \\(k_0[\\mathrm{M}]\\) and a "
      + "high-pressure limit \\(k_\\infty\\).  The engine evaluates the blend of {@fall-off|Lindemann}, "
      + "\\(k = k_\\infty P_r/(1+P_r)\\), times a broadening factor \\(F\\): Troe's, from the "
      + "three numbers \\(\\alpha\\), \\(T^{***}\\), \\(T^{*}\\) of the record, "
      + "and \\(F = 1\\) when the record gives none "
      + "(Reaction::falloffRate).  The third-body concentration is the efficiency-weighted sum "
      + "\\([\\mathrm{M}] = \\sum_j \\varepsilon_j c_j\\), each unlisted species counting with the "
      + "default efficiency of the record (Reaction::thirdBodyConcentration).  The textbook "
      + "fall-off form is the same blend; the engine reads the source's footnote for "
      + "\\(F_\\mathrm{cent}\\) in the three-number form of the record.  Ethane is then attacked and "
      + "returns its carbon to \\(\\mathrm{CH_3}\\) or passes it on to ethylene.  The effect is "
      + "out of proportion to the seven records of the stage: the recombination removes methyl "
      + "radicals from the branching, the ignition delay grows by about an {@order-of-magnitude|order of magnitude} "
      + "and lies near the measurement.  The assembled set is the hydrogen and oxygen core with "
      + "the carbon chain of the preceding sections and this route.",
    formula: String.raw`k = k_\infty\,\frac{P_r}{1+P_r}\,F, \qquad P_r = \frac{k_0\,[\mathrm{M}]}{k_\infty}`,
    where: [
      { sym: "k", means: "the effective rate constant of the recombination at the temperature and pressure of the vessel", unit: "cm3, mol, s" },
      { sym: "k_\\infty", means: "the high-pressure limit of the rate constant", unit: "cm3, mol, s" },
      { sym: "k_0", means: "the low-pressure limit, to be multiplied by the third-body concentration", unit: "cm6, mol, s" },
      { sym: "[\\mathrm{M}]", means: "the efficiency-weighted third-body concentration, in mol/cm3, the mechanism file's unit", unit: "mol/cm3" },
      { sym: "P_r", means: "the reduced pressure" },
      { sym: "F", means: "Troe's broadening factor, 1 for the Lindemann blend" },
    ],
    note: "The reaction is A1 of Miller and Bowman, 2 CH3 (+M) = C2H6 (+M); the record carries the low-pressure "
      + "limit, the three Troe numbers and the third-body efficiencies of H2, CO, CO2 and water.",
  },
  {
    n: 7,
    title: "Sensitivity of the ignition delay to a rate constant",
    body: "The engine integrates the vessel once for the base case and once per reaction, with the "
      + "net rate of that one reaction multiplied by a factor, forward and reverse legs "
      + "together, so that \\(K_c\\) and the final equilibrium are unchanged.  The sensitivity "
      + "coefficient is the change in the logarithm of the delay per unit change in the "
      + "logarithm of the rate constant, evaluated by the finite difference at "
      + "src/unitOperations/batch/BatchReactor.cpp:927.  A negative coefficient means that a "
      + "faster reaction brings the ignition forward, a positive one that it delays it.  In the "
      + "assembled set two reactions of the methyl radical head the list with opposite signs: "
      + "the branching with oxygen brings the ignition forward and the recombination of two "
      + "methyl radicals delays it, so the delay is, to a first approximation, the outcome of "
      + "that competition.  The remaining reactions follow at a distance.  A few reactions "
      + "carry most of the delay, which is why a small assembled set can reproduce the delay "
      + "of a large mechanism; the other reactions determine the products.  The factor is a "
      + "compromise: a larger one reduces the numerical noise of the difference and leaves the "
      + "range in which the response is linear.",
    formula: String.raw`S_j = \frac{\mathrm{d}\ln\tau}{\mathrm{d}\ln k_j} \approx \frac{\ln\tau_j - \ln\tau_0}{\ln f}`,
    where: [
      { sym: "S_j", means: "the sensitivity coefficient of the ignition delay to reaction j" },
      { sym: "k_j", means: "the rate constant of reaction j", unit: "cm3, mol, s" },
      { sym: "\\tau_0", means: "the ignition delay of the base case", unit: "s" },
      { sym: "\\tau_j", means: "the ignition delay with the rate of reaction j multiplied by f", unit: "s" },
      { sym: "f", means: "the factor by which the rate is multiplied, one reaction at a time (the case declares it)" },
      { sym: "\\mathrm{d}\\ln\\tau", means: "differential of the logarithm of the delay" },
      { sym: "\\mathrm{d}\\ln k_j", means: "differential of the logarithm of the rate constant" },
      { sym: "\\ln", means: "the natural logarithm" },
    ],
    note: "The engine computes and pins the coefficients (the sens_S_ rows of the case's golden); the "
      + "chapter sorts and draws them.  The base delay of the sensitivity is the threshold-crossing "
      + "definition of the first section, which differs slightly from the delay of the ladder.",
  },
  {
    n: 8,
    title: "Comparison with measured delays",
    body: "The recorded comparison runs the assembled set, the C1 chain without the ethane route, "
      + "the whole Appendix A of Miller and Bowman (the case nox03 with the same start) and the "
      + "AramcoMech 1.3 mechanism, all in the same engine, at every point of the two nitrogen "
      + "mixtures of the shock-tube paper, beside the measured delay.  The agreement of a model "
      + "with a quantity that spans decades is quoted as the geometric mean of the ratio of the "
      + "model's delay to the reference delay, with the multiplicative scatter, the exponential "
      + "of the standard deviation of the logarithms.  The C1 chain alone is about a factor of "
      + "ten too fast at every point.  With the ethane route the assembled set follows the whole "
      + "appendix at every point to within a few tens of percent, and it departs from the "
      + "measurement where the appendix departs: at the lowest temperatures and the highest "
      + "pressures, where both are too slow.  The large modern mechanism follows the measurement "
      + "at every point.  An assembled set reproduces the mechanism it was taken from.",
    formula: String.raw`\bar{\rho} = \exp\Big(\frac{1}{N}\sum_{i=1}^{N}\ln\frac{\tau_{\mathrm{model},i}}{\tau_{\mathrm{ref},i}}\Big)`,
    where: [
      { sym: "\\bar{\\rho}", means: "the geometric mean of the ratio of the model's delay to the reference delay over the points" },
      { sym: "N", means: "the number of shock-tube points compared" },
      { sym: "i", means: "the index of a point" },
      { sym: "\\tau_{\\mathrm{model},i}", means: "the ignition delay the model gives at point i", unit: "s" },
      { sym: "\\tau_{\\mathrm{ref},i}", means: "the reference delay at point i: the measured one, or the whole appendix's", unit: "s" },
      { sym: "\\sum", means: "the sum over the points" },
      { sym: "\\exp", means: "the exponential function" },
      { sym: "\\ln", means: "the natural logarithm" },
    ],
    note: "The points, and how each column was made, are in docs/reviews/2026-11-22-methane-lesson/ "
      + "(points.tsv and its scripts).  The measured delays are Table 2 of the paper.",
  },
];

export const METHANE_LIMITS: readonly LessonLimit[] = [
  {
    id: "one-mechanism",
    title: "Source of the rate constants",
    body: "Every carbon record of the chapter is a row of one published mechanism, Appendix A of "
      + "Miller and Bowman, read from the page images and used as printed.  Evaluated data "
      + "(Baulch and co-workers, Tsang and Hampson) are the better source of each constant and "
      + "are outside the tree at present.  The assembled set is as accurate as that mechanism, "
      + "which was made for nitrogen oxides in flames at about one atmosphere.  The source's "
      + "Troe footnote is read in the three-number form of CHEMKIN-II.",
  },
  {
    id: "no-peroxy",
    title: "Peroxide chemistry",
    body: "At low temperature and high pressure the chemistry of methane passes through "
      + "\\(\\mathrm{CH_3O_2}\\) and hydrogen peroxide, and the assembled set holds those species "
      + "only as far as the hydrogen core includes \\(\\mathrm{H_2O_2}\\).  The points that lie in "
      + "that range are predicted too slow by the set and by the whole appendix.  Peroxide "
      + "chemistry is the usual explanation and was not tested in the chapter.",
  },
  {
    id: "two-nitrogen-mixtures",
    title: "Mixtures compared",
    body: "The paper also measured mixtures diluted in argon and in helium; the vessel of these "
      + "cases carries nitrogen only, so the points of the comparison are those of the two nitrogen "
      + "mixtures.  The delay compared is the engine's instant of steepest temperature rise, "
      + "not the experimenters' extrapolated pressure rise, so a few percent of any difference "
      + "belongs to the definition.",
  },
  {
    id: "no-pressure-wave",
    title: "Idealisation of the shock tube",
    body: "The vessel is closed, adiabatic and at constant volume from the first instant.  A real "
      + "shock tube has a finite test time, a pressure rise before ignition and {@boundary-layer|boundary layers}.  "
      + "The model's start is the reported temperature and pressure of the experiment, and the "
      + "gas is an ideal gas at 114 atm by declaration of the case.",
  },
];

// ---- the problems -----------------------------------------------------------

/** Seven problems, each answerable from the chapter.  The run numbers appear
 *  in the examples and a problem quotes none of them; the one size it states
 *  (an order of magnitude) is the chapter's own sixth section and is marked
 *  "engine".  C158. */
export const METHANE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "delay-definition", steps: [1],
    q: "How does the ignition delay of the engine's batch reactor differ from the experimenters' reading?",
    options: [
      "The engine reports the instant of the steepest temperature rise; the experimenters extrapolate the steepest pressure rise, so the two are close but not identical",
      "The engine reports the time at which the last reactant is consumed; the experimenters use the same definition",
      "The engine reports the time the shock takes to cross the tube",
      "The engine reports the time at which the temperature first exceeds 1000 K",
    ],
    correct: 0,
    feedback: "The engine reports the time at which dT/dt is largest.  Petersen, Davidson and Hanson read an extrapolated pressure rise, so a few percent of any difference belongs to the definition and not to the chemistry (Ignition delay, and the limits).",
    origins: ["engine", "reference"],
  },
  {
    id: "core-spectator", steps: [2],
    q: "The hydrogen and oxygen core run on a methane, oxygen and nitrogen mixture gives no ignition delay.  What is the reason?",
    options: [
      "The core is too slow at this temperature",
      "The solver fails on the first step",
      "The core holds no reaction of a carbon species and the mixture holds no hydrogen or radicals, so methane is unchanged and the temperature does not rise enough to define an ignition",
      "Methane is not flammable in nitrogen",
    ],
    correct: 2,
    feedback: "A species in a case reacts only through the reactions that name it.  The mixture contains neither hydrogen nor radicals, so the core has nothing to act on (Rate constant of an elementary reaction).",
    origins: ["engine"],
  },
  {
    id: "open-chain", steps: [3],
    q: "With the abstraction reactions added, methyl appears in trace amount and the temperature moves little.  What does the chain still need?",
    options: [
      "A faster rate constant for the first attack",
      "A reaction that consumes CH3: with no consuming reaction the oxidation products do not form and the heat release remains small",
      "More nitrogen to carry the heat",
      "A higher starting pressure",
    ],
    correct: 1,
    feedback: "Each attack removes one hydrogen and leaves a methyl radical; with no reaction consuming CH3 the products do not form.  A chain that ends in an unconsumed species does not ignite (Hydrogen abstraction from methane).",
    origins: ["engine"],
  },
  {
    id: "wrong-reasons", steps: [4],
    q: "With the methyl reactions added the mixture ignites, far earlier than measured.  What follows?",
    options: [
      "The model is validated, because it ignites",
      "The measurement is in error",
      "The mechanism ignites by branching alone: CH3 + O2 gives one radical in and two out, which drives the temperature up although the carbon stops at formaldehyde, and a delaying reaction is yet to be added",
      "The methyl stage is to be removed from the set",
    ],
    correct: 2,
    feedback: "Ignition is not agreement.  The branching reaction alone starts the thermal runaway, and the delay it gives is a small fraction of the measured one.  The sensitivity analysis identifies the reaction responsible (Chain branching of the methyl radical).",
    origins: ["engine", "reference"],
  },
  {
    id: "start-and-end", steps: [5],
    q: "The stages that oxidise the carbon to CO and CO2 change which column of the table of stages, and leave which nearly unchanged?",
    options: [
      "They raise the final temperature (the heat comes from the end of the chain) and change the delay little (set by the beginning of the chain)",
      "They shorten the delay and leave the final temperature unchanged",
      "They change both by the same factor",
      "They change neither, because CO2 is inert",
    ],
    correct: 0,
    feedback: "The delay was decided earlier, by the branching; the later reactions decide the heat the vessel finally holds, and the step from CO to CO2 releases the largest part of it (Oxidation of formaldehyde to carbon monoxide and dioxide).",
    origins: ["engine"],
  },
  {
    id: "ethane-route", steps: [6, 7],
    q: "The recombination of two CH3 into ethane lengthens the delay by about an order of magnitude.  What sign has its sensitivity coefficient, and why?",
    options: [
      "Negative: a faster recombination brings the ignition forward",
      "Zero: the reaction is outside the C1 chain",
      "Positive: a faster recombination removes methyl radicals from the branching and delays the ignition, opposing the branching CH3 + O2, which is negative",
      "Positive, because ethane is a better fuel than methane",
    ],
    correct: 2,
    feedback: "The coefficient is d ln tau / d ln k, so a positive one means that a faster reaction delays the ignition.  The two reactions of the methyl radical head the list with opposite signs; the delay is, to a first approximation, the outcome of that competition (Pressure-dependent recombination of methyl radicals, and Sensitivity of the ignition delay to a rate constant).",
    origins: ["engine"],
  },
  {
    id: "as-good-as", steps: [8],
    q: "The assembled set follows the whole Appendix A mechanism at every point and departs from the measurement where the appendix does.  What follows?",
    options: [
      "The assembled set is more accurate than the appendix",
      "The assembled set reproduces the mechanism it was taken from, with its errors",
      "Both sets are wrong everywhere",
      "The measurement is to be repeated",
    ],
    correct: 1,
    feedback: "A small set can reproduce a large mechanism for the delay because a few reactions carry most of it, and it inherits the mechanism's errors: both are too slow at the lowest temperatures and the highest pressures.  Peroxide chemistry is the usual explanation and was not tested in the chapter (Comparison with measured delays, and the limits).",
    origins: ["engine", "reference"],
  },
];
