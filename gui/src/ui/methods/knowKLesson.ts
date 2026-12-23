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
  The text of the chapter "Measurement of rate constants" (tool
  how-do-we-know-k; C535, docs/design/c535-handbook-chapter.md): the opening
  paragraph, one step per quantity or method, the problems and the limits.

  Each relation is written as the engine evaluates it, read in
  src/thermo/reaction/Reaction.cpp (modifiedArrheniusRate, falloffRate,
  thirdBodyConcentration) and src/unitOperations/batch/BatchReactor.cpp
  (the CHEMKIN unit conversions on load and the rate of a reaction); where the
  textbook form differs, both are given and named.  The figure and the worked
  examples are in KnowKTool.tsx and their arithmetic in src/case/knowK.ts.

  No engine number is typed here: each number of the chapter is an engine run
  or the record's own law evaluated from the run's log, and the gate
  check_lesson_typed_numbers holds that line.  gui/tests/knowK.test.ts holds
  every citation of a source file to the text it claims.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const KNOW_K_OPENING = "A rate constant of an elementary reaction is determined from a transient "
  + "experiment in which that reaction governs the observable.  A radical is produced in a closed, "
  + "isothermal cell at \\(t = 0\\) and its concentration is followed by a signal proportional to it.  With "
  + "the reaction partner in large excess, the decay is first order, \\(\\ln c\\) is linear in time and "
  + "minus its slope is the pseudo-first-order constant \\(k'\\); the slope of \\(k'\\) against the "
  + "concentration of the partner is the bimolecular constant \\(k\\).  Repeated at several temperatures, "
  + "\\(\\ln k\\) against \\(1/T\\) gives an apparent activation energy \\(E_a + bRT\\) for the modified "
  + "Arrhenius law.  A unimolecular reaction that needs a third body has a rate constant that depends on "
  + "pressure between a low-pressure limit \\(k_0[\\mathrm{M}]\\) and a high-pressure limit "
  + "\\(k_\\infty\\), with a bend described by Lindemann's blend and Troe's broadening factor.  The figure "
  + "is the engine's batch reactor used as the cell: the hydrogen mechanism of O Conaire et al. (2004), all "
  + "reactions integrated together, a bath of H2 in N2 and a trace of OH at \\(t = 0\\); the amount of OH "
  + "is the signal, and the rate constant recovered from it is compared with the law the engine "
  + "announced when it loaded the reaction.";

export const KNOW_K_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Transient experiment and signal",
    body: "A radical cannot be stored and fed to a reactor, because it reacts within microseconds to "
      + "milliseconds.  It is produced inside the cell in an instant and followed while it disappears.  In "
      + "flash photolysis a light pulse splits a precursor and leaves a trace of the radical in the gas; "
      + "in a shock tube a shock wave heats the gas almost at once and the radical forms from a precursor "
      + "behind it.  A second beam, tuned to an absorption or a fluorescence of the radical, reports a "
      + "signal proportional to its concentration.  The engine needs no instrument model: its batch reactor "
      + "(BatchReactor.cpp) is the cell, a closed vessel of declared volume at constant temperature "
      + "(mode isothermal, energy gasConstantV) and ideal-gas behaviour, charged with H2 in N2 and, at "
      + "\\(t = 0\\), a trace of OH.  All the reactions of the mechanism are integrated at once, not only "
      + "the one under study, and the amount of every species is written against time; the amount of OH "
      + "is the signal.  The mole fractions written into the case are converted to concentrations by "
      + "the ideal-gas relation, in mol/cm3, the unit in which the literature quotes bimolecular rate "
      + "constants.  The signal is the engine's answer to a measurement, so the comparison of a "
      + "recovered \\(k\\) with the engine's own \\(k\\) tests the method of reading a decay, not the "
      + "record against a real gas.",
    formula: String.raw`C_i = \frac{x_i\,P}{R\,T}`,
    where: [
      { sym: "C_i", means: "concentration of species i, in mol/cm3, the unit of the kinetic tables read here", unit: "mol/cm3" },
      { sym: "x_i", means: "mole fraction of species i in the cell", unit: "mol/mol" },
      { sym: "P", means: "pressure of the cell", unit: "Pa" },
      { sym: "R", means: "universal gas constant, 8.314462618", unit: "J/(mol K)" },
      { sym: "T", means: "temperature of the cell", unit: "K" },
    ],
    note: "The mechanism is that of the shipped ignition cases (O Conaire et al. 2004, Table I), read from "
      + "the case's own constant/reactions.  The cell is tutorials/batch/combustion/kinetics01_oh_decay; "
      + "its fall-off companion is kinetics02_h2o2_falloff.  The factor 1e-6 from c = xP/(RT) in "
      + "mol/m3 to mol/cm3 is the one the arithmetic of the chapter applies.",
  },
  {
    n: 2,
    title: "Pseudo-first-order decay",
    body: "The reaction under study is OH + H2 = H2O + H, declared reversible in the record.  Its forward "
      + "rate in the engine is the rate constant times the concentration of each reactant raised to its "
      + "declared order (BatchReactor.cpp, the loop over the reaction's components), here \\(k\\,C_\\mathrm{OH}"
      + "\\,C_{\\mathrm{H}_2}\\).  Two concentrations change at once.  When H2 is in large excess and "
      + "OH is a trace, the H2 consumed is at most the OH produced, a negligible fraction of the H2 present, "
      + "so \\(C_{\\mathrm{H}_2}\\) remains at its initial value, the rate law has one changing "
      + "concentration, the decay is exponential and \\(\\ln C_\\mathrm{OH}\\) is a straight line in time "
      + "with slope \\(-k'\\).  The fit is a least-squares line through the logarithm of the signal over "
      + "the first three lifetimes of the decay, \\(t \\le 3/k'\\), a window found by pilot runs of the "
      + "engine that lengthen or shorten the observation until it contains the fall.  The straightness "
      + "of the line measures the adequacy of the excess (section on the validity of the method).  A signal with noise has its logarithm "
      + "weighted equally at every point; the optional noise of the figure is multiplicative, "
      + "seeded and synthetic, and is applied to the engine's amounts after the run.",
    derivation: [
      { step: "The forward rate of the reaction, with H2 and OH the reactants of order one:",
        eq: String.raw`-\frac{\mathrm{d}C_\mathrm{OH}}{\mathrm{d}t} = k\,C_\mathrm{OH}\,C_{\mathrm{H}_2}` },
      { step: "The H2 consumed is at most the OH produced; for a trace of OH the H2 concentration is its initial value:",
        eq: String.raw`C_{\mathrm{H}_2} = C_{\mathrm{H}_2,0} - \left(C_{\mathrm{OH},0} - C_\mathrm{OH}\right) \approx C_{\mathrm{H}_2,0} \quad (C_{\mathrm{OH},0} \ll C_{\mathrm{H}_2,0})` },
      { step: "With the excess constant the rate law is first order in OH; integration gives the line:",
        eq: String.raw`\ln C_\mathrm{OH} = \ln C_{\mathrm{OH},0} - k'\,t \qquad k' = k\,C_{\mathrm{H}_2,0}` },
    ],
    formula: String.raw`\ln C_\mathrm{OH} = \ln C_{\mathrm{OH},0} - k'\,t, \qquad k' = k\,C_{\mathrm{H}_2,0}`,
    where: [
      { sym: "C_\\mathrm{OH}", means: "concentration of the radical, to which the signal is proportional", unit: "mol/cm3" },
      { sym: "C_{\\mathrm{OH},0}", means: "its concentration at t = 0, produced by the flash", unit: "mol/cm3" },
      { sym: "C_{\\mathrm{H}_2}", means: "concentration of the partner, in excess", unit: "mol/cm3" },
      { sym: "C_{\\mathrm{H}_2,0}", means: "its concentration at t = 0", unit: "mol/cm3" },
      { sym: "k", means: "rate constant of OH + H2 = H2O + H", unit: "cm3/(mol s)" },
      { sym: "k'", means: "pseudo-first-order constant, minus the slope of ln C_OH against time", unit: "1/s" },
      { sym: "t", means: "time after the flash", unit: "s" },
      { sym: "\\mathrm{d}C_\\mathrm{OH}", means: "differential of the OH concentration", unit: "mol/cm3" },
      { sym: "\\mathrm{d}t", means: "differential of time", unit: "s" },
      { sym: "\\ln", means: "the natural logarithm" },
    ],
  },
  {
    n: 3,
    title: "Bimolecular rate constant from the excess series",
    body: "One decay gives one \\(k'\\).  The decay is repeated at several concentrations of H2, and \\(k'\\) "
      + "is plotted against \\(C_{\\mathrm{H}_2,0}\\): the points lie on a line whose slope is \\(k\\).  The "
      + "slope is used, not a single ratio \\(k'/C_{\\mathrm{H}_2,0}\\), because the intercept \\(k'_0\\) "
      + "is the first-order loss of the radical that does not involve H2: in a laboratory, diffusion out of "
      + "the observed volume and reaction with the precursor; in the engine's cell, the other reactions of "
      + "the mechanism that remove OH.  A line with a free intercept gives \\(k\\) and displays this "
      + "loss in the same plot.  The standard error of the slope is that of ordinary least squares on "
      + "the \\(k'\\) values.  The recovered slope is compared with \\(k\\) evaluated from the law the "
      + "engine announced when it loaded the reaction (section on the temperature dependence).",
    formula: String.raw`k' = k\,C_{\mathrm{H}_2,0} + k'_0`,
    where: [
      { sym: "k'", means: "pseudo-first-order constant of one decay", unit: "1/s" },
      { sym: "k", means: "slope of the line: the bimolecular rate constant", unit: "cm3/(mol s)" },
      { sym: "C_{\\mathrm{H}_2,0}", means: "initial concentration of the partner, the quantity varied", unit: "mol/cm3" },
      { sym: "k'_0", means: "intercept: first-order loss of OH independent of H2", unit: "1/s" },
    ],
  },
  {
    n: 4,
    title: "Temperature dependence: the modified Arrhenius law",
    defines: [
      { id: "arrhenius-law", name: "Arrhenius law",
        terms: ["Arrhenius"] },
    ],
    body: "The engine evaluates a rate constant as \\(A\\,T^b\\exp(-E_a/RT)\\) "
      + "(Reaction.cpp, modifiedArrheniusRate); for \\(b = 0\\) it returns the plain Arrhenius expression "
      + "without a power, so a plain-Arrhenius reaction is unchanged to the last bit.  The record of a "
      + "CHEMKIN-style mechanism states \\(A\\) in cm3, mol and s and \\(E_a\\) in kcal/mol; on loading, the "
      + "engine multiplies \\(A\\) by \\(10^{-3}\\) raised to the molecularity minus one, to reach its own "
      + "kmol, m3, s units, and \\(E_a\\) by 4184 to reach J/mol (BatchReactor.cpp, ckA_ and ckEa_), and "
      + "announces both conversions in the run's log; the rate of each reaction uses the converted law "
      + "(BatchReactor.cpp, the ModArrhenius case of the rate).  The textbook Arrhenius law is the case "
      + "\\(b = 0\\); its plot of \\(\\ln k\\) against \\(1/T\\) is a straight line of slope "
      + "\\(-E_a/R\\).  With \\(b\\) nonzero the plot is a curve, because \\(T\\) enters twice, and a "
      + "straight line fitted through it reads the local slope, the apparent activation energy "
      + "\\(E_a + bRT\\) at the temperatures measured.  The experiment of the previous section, repeated at several "
      + "temperatures, gives \\(k\\) at each; the engine's law, evaluated from the log's announced "
      + "\\(A\\) and \\(E_a\\) and from \\(b\\) as written in the record, is the check drawn beside the "
      + "recovered values.",
    derivation: [
      { step: "The law the engine evaluates, as a logarithm:",
        eq: String.raw`\ln k = \ln A + b \ln T - \frac{E_a}{R\,T}` },
      { step: "The slope of ln k against 1/T, which a straight line through the plot reads:",
        eq: String.raw`-R\,\frac{\mathrm{d}\ln k}{\mathrm{d}(1/T)} = E_a + b\,R\,T` },
    ],
    formula: String.raw`k = A\,T^{b}\,\exp\!\left(-\frac{E_a}{R\,T}\right), \qquad E_\mathrm{app} = E_a + b\,R\,T`,
    where: [
      { sym: "k", means: "rate constant at T", unit: "cm3/(mol s)" },
      { sym: "A", means: "pre-exponential factor of the record", unit: "cm3/(mol s Kb)" },
      { sym: "T", means: "temperature of the cell", unit: "K" },
      { sym: "b", means: "temperature exponent of the record (dimensionless)" },
      { sym: "E_a", means: "activation energy of the record", unit: "J/mol" },
      { sym: "R", means: "universal gas constant", unit: "J/(mol K)" },
      { sym: "E_\\mathrm{app}", means: "apparent activation energy read by a straight-line Arrhenius plot at T", unit: "J/mol" },
      { sym: "\\exp", means: "the exponential function" },
      { sym: "\\ln", means: "the natural logarithm" },
      { sym: "\\mathrm{d}\\ln k", means: "differential of ln k" },
      { sym: "\\mathrm{d}(1/T)", means: "differential of the reciprocal temperature", unit: "1/K" },
    ],
  },
  {
    n: 5,
    title: "Pressure dependence: Lindemann and Troe fall-off",
    defines: [
      { id: "fall-off", name: "Fall-off of a rate constant", terms: ["fall-off", "Lindemann", "Troe"] },
    ],
    body: "The decomposition H2O2 + M = 2 OH + M needs a third body M to energise the molecule, so its "
      + "first-order constant depends on pressure.  In Lindemann's picture a collision with M energises "
      + "the molecule at a rate proportional to \\([\\mathrm{M}]\\), and the energised molecule is either "
      + "de-energised by a further collision or reacts.  At low pressure every energised molecule reacts "
      + "and \\(k\\) is proportional to \\([\\mathrm{M}]\\), \\(k_0[\\mathrm{M}]\\); at high pressure "
      + "energisation is fast, the reaction of the energised molecule limits and \\(k\\) tends to "
      + "\\(k_\\infty\\).  The engine writes the blend with the reduced pressure \\(P_r = k_0[\\mathrm{M}]"
      + "/k_\\infty\\) (Reaction.cpp, falloffRate).  Lindemann's blend is sharper than measured fall-off "
      + "curves, so the engine multiplies it by Troe's broadening factor \\(F\\) built from \\(F_\\mathrm{cent}\\) "
      + "and \\(P_r\\), as Gilbert, Luther and Troe (1983) give in their Eqs. (6.3) to (6.7).  The engine's "
      + "\\(F_\\mathrm{cent}\\) is \\((1-\\alpha)\\exp(-T/T^{***}) + \\alpha\\exp(-T/T^{*})\\), with the term "
      + "\\(\\exp(-T^{**}/T)\\) added when the record gives a fourth number; the record of this reaction "
      + "gives three, and an \\(F_\\mathrm{cent}\\) that is not positive returns the Lindemann blend.  "
      + "\\([\\mathrm{M}]\\) is the sum of the concentrations of all species weighted by the record's "
      + "third-body efficiencies (Reaction.cpp, thirdBodyConcentration); the examples use an all-N2 bath, "
      + "efficiency one, and a trace of H2O2.  The experiment is the first-order decay of H2O2 in N2 at "
      + "a series of pressures: no excess is needed, the decay of the parent is the signal and \\(k\\) is "
      + "read at each pressure.  The parent is seeded as a trace because the OH it forms attacks H2O2 "
      + "(OH + H2O2 = H2O + HO2), a chain loss that raises the apparent \\(k\\) when the seed is "
      + "increased.",
    derivation: [
      { step: "The reduced pressure compares the low-pressure rate with the high-pressure limit; Lindemann's blend is a hyperbola in it:",
        eq: String.raw`P_r = \frac{k_0\,[\mathrm{M}]}{k_\infty}, \qquad k_\mathrm{L} = k_\infty\,\frac{P_r}{1 + P_r}` },
      { step: "Troe's factor multiplies the blend; its centre is set by Fcent:",
        eq: String.raw`k = k_\mathrm{L}\,F, \qquad \log F = \frac{\log F_\mathrm{cent}}{1 + \left[\dfrac{\log P_r + c}{n - d\,(\log P_r + c)}\right]^2}` },
      { step: "with c, n and d as the engine codes them from Fcent:",
        eq: String.raw`c = -0.4 - 0.67\,\log F_\mathrm{cent}, \quad n = 0.75 - 1.27\,\log F_\mathrm{cent}, \quad d = 0.14` },
    ],
    formula: String.raw`k = k_\infty\,\frac{P_r}{1 + P_r}\,F, \qquad P_r = \frac{k_0\,[\mathrm{M}]}{k_\infty}`,
    where: [
      { sym: "k", means: "first-order rate constant of the decomposition at the pressure of the cell", unit: "1/s" },
      { sym: "k_\\infty", means: "high-pressure limit of k", unit: "1/s" },
      { sym: "k_0", means: "low-pressure limit of k per unit of M", unit: "cm3/(mol s)" },
      { sym: "[\\mathrm{M}]", means: "concentration of the third body, efficiency-weighted sum over the species", unit: "mol/cm3" },
      { sym: "P_r", means: "reduced pressure: low-pressure rate over the high-pressure limit (dimensionless)" },
      { sym: "k_\\mathrm{L}", means: "Lindemann's blend, k with no broadening", unit: "1/s" },
      { sym: "F", means: "Troe's broadening factor, at most 1, smallest near P_r of order one (dimensionless)" },
      { sym: "F_\\mathrm{cent}", means: "value of F at the centre of the fall-off, set by the record's Troe numbers and T (dimensionless)" },
      { sym: "c", means: "shift of the curve's centre along log P_r (dimensionless)" },
      { sym: "n", means: "width of the curve (dimensionless)" },
      { sym: "d", means: "constant asymmetry term, 0.14 (dimensionless)" },
      { sym: "\\alpha", means: "first Troe number of the record, weight of the T* term (dimensionless)" },
      { sym: "\\log", means: "the base-10 logarithm" },
    ],
    note: "Equation numbers are those of Gilbert, Luther and Troe, Ber. Bunsenges. Phys. Chem. 87 (1983) "
      + "169.  Fcent is their Eq. (6.7).  The record's law, "
      + "evaluated by the chapter's arithmetic from the log's announced numbers, is drawn beside the "
      + "measured points as the check; the measurement is the engine's run.",
  },
  {
    n: 6,
    title: "Validity of the pseudo-first-order method",
    body: "Two effects bend the line of the pseudo-first-order decay.  The first is a small excess: the H2 consumed is no longer "
      + "negligible, \\(C_{\\mathrm{H}_2}\\) falls during the decay, the logarithmic plot bends and a "
      + "straight line fitted to it still returns a number, wrong by an amount that grows with \\(\\delta\\), "
      + "the ratio of OH to H2 at \\(t = 0\\).  The second is secondary reactions: OH is removed by "
      + "reactions other than the one under study and is also formed.  The products of OH + H2 are H "
      + "and water; OH + OH forms an O atom, which converts an H2 to OH and H, so OH is formed while it "
      + "is measured.  The engine prints this for every species at chosen instants as the rates of "
      + "production of the case's rateOfProduction block, and the table of example 5 is that print read "
      + "from the run.  A laboratory lacks such a print: it reduces the radical concentration until "
      + "the second-order channels are negligible, increases the excess, and checks that \\(k'\\) is "
      + "proportional to the concentration of the partner (the intercept of the excess series).",
    formula: String.raw`\delta = \frac{C_{\mathrm{OH},0}}{C_{\mathrm{H}_2,0}}`,
    where: [
      { sym: "\\delta", means: "ratio of the radical to the partner at t = 0: the fraction of the H2 that all the OH could consume (dimensionless)" },
      { sym: "C_{\\mathrm{OH},0}", means: "OH concentration produced by the flash", unit: "mol/cm3" },
      { sym: "C_{\\mathrm{H}_2,0}", means: "initial H2 concentration", unit: "mol/cm3" },
    ],
  },
];

export const KNOW_K_LIMITS: readonly LessonLimit[] = [
  {
    id: "engine-not-laboratory",
    title: "Engine as the experiment",
    body: "The measurement is an integration of the mechanism, so agreement with the record shows that "
      + "the method recovers a rate constant from a decay, and says nothing on whether the record's "
      + "number describes a real gas.  A real constant is tested by comparing a laboratory measurement "
      + "with a record, and the disagreements are what the evaluators of a mechanism work on.  No such "
      + "comparison enters this chapter.",
  },
  {
    id: "no-instrument",
    title: "Instrument, transport and walls",
    body: "The signal is the amount of the species in an ideal-gas, perfectly mixed vessel held at one "
      + "temperature.  Detector response, diffusion out of the beam, wall reaction, heating by the flash "
      + "and photolysis chemistry are outside the model.  The noise of the control is multiplicative "
      + "and seeded, synthetic, and belongs to the chapter's arithmetic, not to the engine.",
  },
  {
    id: "one-excess-per-temperature",
    title: "One excess per temperature",
    body: "To keep the number of runs small, each temperature of the Arrhenius example is one decay at one "
      + "excess, and \\(k\\) is \\(k'\\) over the H2 concentration.  Example 2 shows that this equals the "
      + "slope of the excess series when the intercept is small.  A laboratory repeats the whole concentration series "
      + "at each temperature.",
  },
  {
    id: "single-reaction",
    title: "Reactions measured",
    body: "OH + H2 and the decomposition of H2O2 are measured; the other reactions of the mechanism are in "
      + "the engine's run and not read here.  Isolating a reaction whose partner is another radical "
      + "(H + O2, which branches) requires conditions chosen so that one reaction governs the "
      + "observable, which a sensitivity analysis establishes and which is outside this chapter.",
  },
  {
    id: "ideal-gas-cell",
    title: "Ideal-gas cell at high pressure",
    body: "The cell is an ideal gas by declaration.  The highest pressures of the fall-off example are "
      + "far above what an ideal gas describes, so that end of the curve is the model's and not a "
      + "real gas's.",
  },
  {
    id: "browser",
    title: "Computation",
    body: "Each curve is an engine run of a bundled tutorial case with declared numbers changed.  The "
      + "excess series, the temperature series, the pressure series and the seed series start on their "
      + "buttons; the decay of the figure runs on opening and on each change of its controls.",
  },
];

/** The problems at the foot of the chapter (DEV.md 4c C158): each tests a step and names it. */
export const KNOW_K_QUIZ: readonly QuizQuestion[] = [
  {
    id: "make-in-cell", steps: [1],
    q: "Why is a radical produced inside the cell at t = 0 and followed while it disappears?",
    options: [
      "A radical reacts too fast to be stored, so it cannot be fed",
      "Radicals are cheap",
      "The detector requires a rising signal",
      "It is easier to heat the cell",
    ],
    correct: 0,
    feedback: "A light pulse or a shock wave produces the radical in an instant and a second beam "
      + "reports how much remains.",
  },
  {
    id: "pseudo-first", steps: [2],
    q: "Why is H2 present in large excess over the OH?",
    options: [
      "So that c(H2) remains at its initial value and the decay is exponential, with one changing concentration",
      "To make the reaction faster than the detector",
      "To dilute the radical",
      "To raise the temperature",
    ],
    correct: 0,
    feedback: "The OH formed is a trace, so the H2 it consumes is negligible; the rate law has one "
      + "changing concentration and the logarithm of the signal is a straight line.",
  },
  {
    id: "slope", steps: [3],
    q: "Why is k read from the slope of k' against the H2 concentration and not from one ratio?",
    options: [
      "The intercept is the loss of the radical that does not involve H2, and the slope excludes it",
      "A single ratio is too accurate",
      "The slope is always zero",
      "k' does not depend on H2",
    ],
    correct: 0,
    feedback: "A line with a free intercept gives k and displays the contamination: diffusion and other "
      + "removal of OH that the slope leaves out.",
  },
  {
    id: "arrhenius", steps: [4],
    q: "What does the experiment at several temperatures give?",
    options: [
      "The temperature dependence of k, from which the parameters of the modified Arrhenius law are read",
      "The pressure of the cell",
      "The mass of the radical",
      "Nothing beyond one temperature",
    ],
    correct: 0,
    feedback: "The engine's law is the modified Arrhenius form; the experiment recovers it from the "
      + "measured k(T).",
  },
  {
    id: "where-breaks", steps: [6],
    q: "What makes the straight line of the pseudo-first-order decay bend?",
    options: [
      "A small excess, so that H2 is no longer constant, and secondary reactions that also remove the radical",
      "A larger pressure only",
      "A lower detector gain",
      "A longer cell",
    ],
    correct: 0,
    feedback: "With a small excess the fit still returns a number, wrong by an amount that grows with "
      + "the ratio of OH to H2 at t = 0.",
  },
];
