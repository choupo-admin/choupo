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

/*---------------------------------------------------------------------------*\
  The chapter "Choosing a model, and choosing which model to develop", as DATA
  (tool id `choosing-a-model`; BACKLOG C666, design
  docs/design/c666-which-models-are-worth-it.md and the architect's decisions on
  its review; slice K1: steps 1-4, 7-9, 12; slice K2: steps 5, 6, 10, 11, quiz, problems).

  THE TASK, in one sentence: weigh a model by what it ASKS (parameters, data, run
  time) against what it GIVES (a deviation from a measured or reference value) for
  one decision, with the engine's number in every pan.

  NO RESULT NUMBER IS TYPED HERE: every number on the page is read by
  choosingAModelFacts.ts from the generated files (the table of golden rows, the
  appetite counts, the cost ratios) and drawn in a card.  What the neighbouring
  chapters hold (local composition, PC-SAFT, COSMO-SAC, trust of a record, the
  limits of a fitted model) is LINKED, never restated.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const CHOOSING_OPENING = "Every model is wrong in some state, and some are useful for a decision (Box, 1976).  The more rigorous a model, the "
  + "more it asks: parameters of the molecule, parameters of the pair, a measurement for each, and run time in every iteration of a "
  + "recycle.  The chapter weighs a model on two pans, what it asks and what it gives, for the decision at hand, and every weight is "
  + "an engine run or a count of the catalogue: which parameters exist, how far each model lands from measured points, what one "
  + "parameter buys, how far a law stretches beyond its data, what a calculation costs, and where a better model would change the "
  + "answer of the engineer.  A model that the decision cannot feel is not worth a week of laboratory work.";

export const CHOOSING_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Two pans: what a model asks and what it gives",
    defines: [
      { id: "model-parameter", name: "Model parameter",
        terms: ["model parameter", "model parameters"] },
    ],
    body: "A model parameter is a number that a model needs and that is not a state variable, and a claim about a model is a row of six cells.  What it ASKS: the parameters it needs (counted), the "
      + "measurement that produces them, and how many of them the catalogue holds.  What it COSTS: the work of one evaluation, as "
      + "a ratio to a named reference.  What it GIVES: a deviation from a measured or reference value, with the data set, the "
      + "property and the statistic named.  Where it BREAKS: a state in which it is importantly wrong, with the engine's number.  A "
      + "cell that cannot be filled says which run would fill it.  The words rigorous and simple are on neither pan: the scale "
      + "weighs one model for one decision, and the complexity of a model is chosen for the decision it serves.  The chapter ends "
      + "in questions to ask before choosing, and nothing on it calls a model best.",
    leadsTo: {
      tool: "four-ways-mixture",
      toolLabel: "One binary, four ways",
      stepTitle: "Selection of a model",
      body: "That chapter ends in five items for choosing among the models of one binary; this chapter widens the scale to the families the engine runs and to the data each asks for.",
    },
  },
  {
    n: 2,
    title: "What each family asks, and what the catalogue holds",
    defines: [
      { id: "pair-parameter", name: "Pair parameter",
        terms: ["pair parameter", "pair parameters", "binary interaction parameter"] },
      { id: "predictive-model", name: "Predictive model",
        terms: ["predictive model", "predictive models"] },
    ],
    body: "A model that asks for a pair parameter needs a measurement for each pair of components; a "
      + "predictive model asks for parameters of the molecule or of its groups and no measurement of the pair.  "
      + "The card counts both from the catalogue.  The rigorous families sit at the bottom of the left column: only a handful of "
      + "the component records carry the segment parameters of PC-SAFT, and the pair records of the fitted activity "
      + "models, the largest set the catalogue holds, are a small fraction of the pairs that the components could form.  The "
      + "engine's own sentence makes the starvation concrete: one loaded component whose segment parameters are not in its record stops the whole "
      + "package, even at zero mole fraction, and a {@wilson-equation|Wilson} pair that no level of the cascade holds stops the "
      + "run by name.  The local-composition chapter explains what the cascade does for a pair without parameters.",
    leadsTo: {
      tool: "local-composition",
      toolLabel: "Local composition",
      stepTitle: "Pair without parameters",
      body: "That chapter follows a pair through the cascade of records and says what a pair without a record does to each model.",
    },
  },
  {
    n: 3,
    title: "Parameters of the system against parameters of the molecule",
    body: "The useful axis is not rigorous against simple but parameters per system against parameters per molecule.  The card scores "
      + "four models of the liquid on one pair, ethanol and water at one pressure, against twelve measured points, in two properties.  "
      + "The {@average-absolute-deviation|average absolute deviation} is quoted with its data set and its property, and the models "
      + "are not ranked by a single column: the order of the last three changes with the property.  Going from no information to "
      + "the {@unifac|group} information takes the deviation of the {@bubble-point|bubble temperature} down by more than an {@order-of-magnitude|order of magnitude}; "
      + "going from the groups to a fitted pair of the {@nrtl|NRTL} or the Wilson equation takes it down by a smaller factor again.  "
      + "The surface-charge model {@cosmo-sac|COSMO-SAC} asks for no pair parameter either; it is scored on its own eleven points of "
      + "the same pair, a different data set, and the row says so.  The neighbouring chapter on that model weighs its accuracy "
      + "against a fitted one.",
    leadsTo: {
      tool: "cosmo-sac-theory",
      toolLabel: "COSMO-SAC theory",
      stepTitle: "Activity coefficient from surface contacts",
      body: "That chapter derives the surface-charge model, and its last limit weighs its accuracy against a fitted one on the same pair.",
    },
  },
  {
    n: 4,
    title: "What one parameter buys, and whether the data can fix it",
    defines: [
      { id: "identifiability", name: "Identifiability",
        terms: ["identifiability", "identifiable"] },
    ],
    body: "Propene and propane, measured at seven temperatures: the {@equation-of-state|equation of state} with its binary "
      + "parameter held at zero already lands close in bubble pressure, and a parameter fitted to the pressure moves the {@held-out-deviation|held-out "
      + "deviation} by a hundredth of a point.  The decision of a splitter, however, is the {@relative-volatility|relative volatility}, "
      + "and there the same parameter fitted to that quantity shrinks the held-out deviation by a large factor.  The two scores "
      + "stand on the same held-out points, so the comparison is like with like.  A parameter is worth fitting to the quantity "
      + "that the decision reads.  Whether the data can fix a parameter is its identifiability: two parameters "
      + "that trade against each other along a valley of the objective, as a pre-exponential factor and an activation energy "
      + "fitted over a narrow range of temperature do, cannot be told apart, and a parameter held at a conventional value, as the "
      + "non-randomness of the NRTL equation is, leaves the data to fix the rest.  The diagnostics of the fit say whether each case "
      + "was identifiable.",
    formula: String.raw`\alpha_{12} = \frac{y_1 / x_1}{y_2 / x_2}`,
    where: [
      { sym: "\\alpha_{12}", means: "Relative volatility of component 1 over component 2.", unit: "-" },
      { sym: "y_1", means: "Mole fraction of component 1 in the vapour.", unit: "mol/mol" },
      { sym: "x_1", means: "Mole fraction of component 1 in the liquid.", unit: "mol/mol" },
      { sym: "y_2", means: "Mole fraction of component 2 in the vapour.", unit: "mol/mol" },
      { sym: "x_2", means: "Mole fraction of component 2 in the liquid.", unit: "mol/mol" },
    ],
    leadsTo: {
      tool: "least-squares",
      toolLabel: "Least squares",
      stepTitle: "Identifiability of the parameters",
      body: "That chapter derives the covariance of a fit and the conditions under which a parameter cannot be told from another.",
    },
  },
  {
    n: 5,
    title: "Importantly wrong: the half of the sentence that is forgotten",
    body: "Three equations of state meet the reference equation of the same fluid at seven states of methane and water.  All three keep "
      + "the limit that every one was built to keep: at low pressure the {@compressibility-factor|compressibility factor} lies within one per cent of one, the "
      + "ideal gas.  They part in the liquid.  The card gives the molar volume of the liquid root (the key `v_molar_liq`; the key "
      + "`v_molar` is the vapour root, even at a liquid state) beside the reference density in its own unit, and forms no percentage "
      + "between the two bases; the ratios of one equation to another at one state need no molar mass.  At the states shown, the "
      + "second cubic does not fix the liquid of methane the way it fixes that of carbon dioxide, and the liquid volume of water on "
      + "the equation with association is the smallest of the three.  A unit of the flowsheet takes its liquid density from the kernel that "
      + "reads the reference equation or the correlation of the catalogue, never from a cubic.  "
      + "The card below also shows two forms of {@unifac|UNIFAC} on four isomers, a statement of logic that claims no accuracy.",
    leadsTo: {
      tool: "pcsaft-theory",
      toolLabel: "PC-SAFT",
      stepTitle: "Pressure, density roots and fugacity coefficient",
      body: "That chapter shows how the roots of the equation are found and which one the engine takes.",
    },
  },
  {
    n: 6,
    title: "The more physical model is not always the nearer",
    body: "Water above the critical temperature of its record and above its critical pressure is one fluid in one phase, and the "
      + "reference equation answers with one root.  The two cubics answer with one root as well.  The equation with the most physics "
      + "in it, the chain and association terms of PC-SAFT, answers with TWO: a vapour-like volume and a liquid-like volume, in a "
      + "state where the fluid has one phase.  The card gives the roots counted and the ratio of the two volumes.  A model is judged "
      + "where it will be used: near the {@critical-point|critical point} a cubic with two parameters per fluid can place the "
      + "single phase correctly where a model of many parameters returns a pair of roots, and the equilibrium routines then have to "
      + "decide between them.",
    leadsTo: {
      tool: "pure-fluid-states",
      toolLabel: "States of a pure fluid",
      stepTitle: "The saturation line: vapour pressure against temperature",
      body: "That chapter follows water along the line of its boiling states up to its critical point, the state this step sits beside.",
    },
  },
  {
    n: 7,
    title: "The cost of calculation, as a ratio",
    body: "A recycle evaluates the equilibrium many thousands of times, so the work of one evaluation matters.  Time is not a "
      + "property of a model: it moves with the machine and its load.  The card therefore shows instruction counts of one native run "
      + "of each model, taken under a counting profiler, as a ratio to the NRTL equation.  The four classical models lie within a "
      + "factor of about two of each other; the surface-charge model lies several powers of ten above them.  The associating "
      + "PC-SAFT mixture could not be counted: one bubble point takes more than a minute natively, and the count is left unrecorded "
      + "with its reason on the card, as a statement of what was not measured.  The ratio is on a {@logarithmic-scale|logarithmic "
      + "scale}, since the models differ by factors and not by differences.",
  },
  {
    n: 8,
    title: "The range of the data against the range of use",
    body: "A parameter-free law is exact where it was derived and is applied beyond it.  The Davies equation of ionic solutions, "
      + "one law with no fitted parameter, is read beside the {@pitzer-equations|Pitzer-HMW} model on the same sodium chloride solutions: the two agree "
      + "at low {@molality|molality} and part at high molality.  This is one MODEL against another, and Pitzer-HMW stands in for a measurement "
      + "that the neighbouring chapter holds; the measured score of the Davies equation against tabulated coefficients is that "
      + "chapter's, and the page does not restate it.  What carries over is the {@validity-range|validity range}: a model is "
      + "worth what it gives inside the range of the data or the derivation that supports it, and a state outside that range needs "
      + "its own evidence.  The same holds for a fitted pair outside its window of temperature and composition.",
    leadsTo: {
      tool: "fitted-model-limits",
      toolLabel: "Limits of a fitted model",
      stepTitle: "Extrapolation in composition",
      body: "That chapter shows a fitted pair leaving the range of its data in composition, in temperature and in the kind of equilibrium.",
    },
  },
  {
    n: 9,
    title: "Equipment correlations are models too",
    body: "A correlation for the {@effective-interfacial-area|effective area of a packing}, a shortcut for a column, a tray efficiency: each asks for data and gives a "
      + "deviation, and the same scale weighs them.  Two numbers are read from the neighbouring chapters through their own readers.  "
      + "A packing correlation for the area lands far below the measured area in one laboratory while another lands near it, and a "
      + "{@mass-transfer-coefficient|film coefficient} that looks wrong by a hundred per cent can hide behind a product that looks wrong by half.  A column "
      + "solved stage by stage lands within a per cent of the plant's key {@purity|purity}, and the shortcut that precedes it stops on the "
      + "full feed with its own sentence.  The hierarchy of shortcut, {@equilibrium-stage|equilibrium stage} and rate-based model is the same scale: the "
      + "shortcut survives because it starts the next model.",
    leadsTo: {
      tool: "packing-correlations",
      toolLabel: "Packings against what was measured",
      stepTitle: "Effective area against two laboratories",
      body: "That chapter scores the correlations for the packing area and the films against two laboratories.",
    },
  },
  {
    n: 10,
    title: "The decision sets the complexity",
    body: "Two pairs of runs with opposite outcomes are read from the cases of the neighbouring chapter on what a run proves.  In the "
      + "first the tube side of one exchanger is priced by two correlations for the {@nusselt-number|Nusselt number}, and the two numbers differ by a "
      + "large relative amount while the duty, the quantity the decision reads, differs by a few per cent: the decision does not feel "
      + "the model.  In the second a decanter splits water and butanol with one {@pair-parameter|pair parameter} record, and the same "
      + "record scaled down in four steps moves the butanol-rich stream from its full flow to zero, the second liquid gone: the decision "
      + "is the model.  The question of the chapter is which of the two would be worth a week of laboratory work, and it is asked "
      + "before the numbers are read.",
  },
  {
    n: 11,
    title: "Where development pays",
    body: "Each line below is tied to an exhibit of the chapter.  {@predictive-model|Predictive models} need parameters for more families: the records that carry the "
      + "segment parameters and the pair records of the cubic equations are the shortest columns of the appetite table (step two).  "
      + "Predictive models with an error bar: the deviations of a model without pair parameters stand beside those of a fitted pair "
      + "(step three) and carry no uncertainty of their own.  Cheaper evaluation of the models of the profile family, where the ratio of "
      + "instruction counts spans several powers of ten (step seven).  Solvents mixed with electrolytes, solids, the fouling of "
      + "membranes and the kinetics of bioprocesses are the families whose chapters in the tree name the gap.  Hybrids in which the balances "
      + "are imposed and only the closure is fitted keep the closures that a run proves whatever the closure is.  The lineage of the models "
      + "named here, from van der Waals to PC-SAFT, is in the references of the chapters that run them.",
  },
  {
    n: 12,
    title: "Before choosing: seven questions",
    body: "The questions below are asked in this order, and the exhibits stay hidden until each is answered.  Which decision does the "
      + "model serve, and how sensitive is that decision to the model (step ten)?  Which parameters does it ask, and which of them "
      + "exist (step two)?  What does the measurement of each cost, and can the data fix it (steps three and four)?  Is the "
      + "state inside the {@validity-range|validity range} of the data (step eight)?  Does the model keep the limits that are "
      + "certain: the ideal gas as the pressure falls to zero, and the {@gibbs-duhem|Gibbs-Duhem} relation between the activity coefficients "
      + "of a binary?  Where is it importantly wrong (steps five and six)?  What does it cost inside the loop (step seven)?  The "
      + "chapter on the trust of a record holds the Gibbs-Duhem check.",
    leadsTo: {
      tool: "property-trust",
      toolLabel: "Property trust",
      stepTitle: "Gibbs-Duhem constraint on measured activity coefficients",
      body: "That chapter tests a set of measured points against the Gibbs-Duhem relation, a limit that a model must keep.",
    },
  },
];

export const CHOOSING_PROBLEMS: readonly { n: number; title: string; statement: string }[] = [
  { n: 1, title: "A pair outside the catalogue",
    statement: "A distillation of ethanol and water is to be designed for a tolerance of 0.5 K on the bubble temperature of a stage.  The catalogue holds nothing for the pair.  Using the table of step three, say whether the group-contribution model is enough for a first design or whether a measurement of the pair is worth its cost, and what the answer depends on." },
  { n: 2, title: "A splitter and its relative volatility",
    statement: "A propene and propane splitter has a relative volatility of 1.12 and the minimum number of stages goes as the reciprocal of its logarithm.  Calculate by how much the minimum number of stages is wrong when the relative volatility carries the held-out deviation of the cubic with the binary parameter held at zero, and when it carries the deviation after the parameter is fitted to that quantity (both from step four)." },
  { n: 3, title: "A brine at four mol/kg",
    statement: "A brine at 4 mol/kg of sodium chloride is handed to the parameter-free law of step eight.  Calculate the ratio of its coefficient to that of the reference model at that molality and say what to run instead." },
];

export const CHOOSING_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "runs",
    title: "Runs of the chapter",
    body: "Every number is read from the golden rows of sixteen cases, from the counts of the catalogue and from the instruction "
      + "counts of one profiled run; the page runs nothing, and a test holds each table equal to the files it was written from.  "
      + "The two stop sentences are those of the source, with the name of the component or the pair filled in.",
  },
  {
    id: "two-data-sets",
    title: "Two data sets in one table",
    body: "The four classical models are scored on twelve measured points and the surface-charge model on eleven of the same pair "
      + "at the same pressure.  The rows say which; the numbers are not one ranking.",
  },
  {
    id: "stand-in",
    title: "A model stands in for a measurement",
    body: "The comparison of the Davies equation with Pitzer-HMW is one model against another.  Pitzer-HMW is itself held to "
      + "measured tables by the chapter on the electrolyte models, and the page does not restate that score.",
  },
  {
    id: "cost",
    title: "Cost is a ratio of instruction counts",
    body: "The counts are of one native run per model on one pair; they move with the compiler and with the state of the mixture, "
      + "and the associating PC-SAFT mixture could not be counted.  The ratio orders the families; it is not a forecast of a flowsheet.",
  },
  {
    id: "no-density-percent",
    title: "Densities stay on their own bases",
    body: "The engine prints molar volumes in cubic metres per mole and the reference equation prints densities in kilograms per "
      + "cubic metre; a molar mass joins them, and the engine prints it as no result key.  The page therefore gives the ratios among "
      + "the three equations at one state and the reference density beside them, and forms no percentage between the two bases.  A "
      + "question that needs one (the sign of a deviation of a liquid density, the error of a pump head from it) waits until the "
      + "molar mass is printed.",
  },
  {
    id: "no-wall-time",
    title: "Instruction counts, never seconds",
    body: "Time is not a property of a model; the page shows ratios of instruction counts, which do not move with the load of the "
      + "machine.  The count of evaluations of a bubble point is not printed by the engine, so the ratio is per evaluation and not per "
      + "run.",
  },
  {
    id: "charts",
    title: "Two charts of five",
    body: "The appetite counts and the cost ratios are drawn on logarithmic axes; the deviation of the four models against the number of "
      + "pair parameters, the densities by state and the Davies coefficients against molality are tables.",
  },
];
