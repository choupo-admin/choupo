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
    body: "A claim about a model is a row of six cells.  What it ASKS: the {@model-parameter|parameters} it needs (counted), the "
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
    body: "A model that asks for a {@pair-parameter|pair parameter} needs a measurement for each pair of components; a "
      + "{@predictive-model|predictive model} asks for parameters of the molecule or of its groups and no measurement of the pair.  "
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
      + "the {@unifac|group} information takes the deviation of the bubble temperature down by more than an order of magnitude; "
      + "going from the groups to a fitted pair of the {@nrtl|NRTL} or the Wilson equation takes it down by a smaller factor again.  "
      + "The surface-charge model {@cosmo-sac|COSMO-SAC} asks for no pair parameter either; it is scored on its own eleven points of "
      + "the same pair, a different data set, and the row says so.  The neighbouring chapter on that model weighs its accuracy "
      + "against a fitted one.",
    leadsTo: {
      tool: "cosmo-sac-theory",
      toolLabel: "COSMO-SAC theory",
      stepTitle: "Accuracy relative to a fitted model",
      body: "That chapter scores the surface-charge model against a fitted one on the same pair and lists what its accuracy depends on.",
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
      + "parameter held at zero already lands close in bubble pressure, and a parameter fitted to the pressure moves the held-out "
      + "deviation by a hundredth of a point.  The decision of a splitter, however, is the {@relative-volatility|relative volatility}, "
      + "and there the same parameter fitted to that quantity shrinks the held-out deviation by a large factor.  The two scores "
      + "stand on the same held-out points, so the comparison is like with like.  A parameter is worth fitting to the quantity "
      + "that the decision reads.  Whether the data can fix a parameter is its {@identifiability|identifiability}: two parameters "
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
      + "one law with no fitted parameter, is read beside the Pitzer-HMW model on the same sodium chloride solutions: the two agree "
      + "at low molality and part at high molality.  This is one MODEL against another, and Pitzer-HMW stands in for a measurement "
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
    body: "A correlation for the effective area of a packing, a shortcut for a column, a tray efficiency: each asks for data and gives a "
      + "deviation, and the same scale weighs them.  Two numbers are read from the neighbouring chapters through their own readers.  "
      + "A packing correlation for the area lands far below the measured area in one laboratory while another lands near it, and a "
      + "film coefficient that looks wrong by a hundred per cent can hide behind a product that looks wrong by half.  A column "
      + "solved stage by stage lands within a per cent of the plant's key purity, and the shortcut that precedes it stops on the "
      + "full feed with its own sentence.  The hierarchy of shortcut, equilibrium stage and rate-based model is the same scale: the "
      + "shortcut survives because it starts the next model.",
    leadsTo: {
      tool: "packing-correlations",
      toolLabel: "Packings against what was measured",
      stepTitle: "Effective interfacial area",
      body: "That chapter scores the correlations for the packing area and the films against two laboratories.",
    },
  },
  {
    n: 12,
    title: "Before choosing: seven questions",
    body: "The questions below are asked in this order, and the exhibits stay hidden until each is answered.  Which decision does the "
      + "model serve, and how sensitive is that decision to the model (step ten)?  Which parameters does it ask, and which of them "
      + "exist (step two)?  What does the measurement of each cost, and can the data fix it (steps three and four)?  Is the "
      + "state inside the {@validity-range|validity range} of the data (step eight)?  Does the model keep the limits that are "
      + "certain: the ideal gas as the pressure falls to zero, and the Gibbs-Duhem relation between the activity coefficients "
      + "of a binary?  Where is it importantly wrong (steps five and six)?  What does it cost inside the loop (step seven)?  The "
      + "chapter on the trust of a record holds the Gibbs-Duhem check.",
    leadsTo: {
      tool: "property-trust",
      toolLabel: "Property trust",
      stepTitle: "Gibbs-Duhem equation",
      body: "That chapter tests a set of measured points against the Gibbs-Duhem relation, a limit that a model must keep.",
    },
  },
];

export const CHOOSING_PROBLEMS: readonly { n: number; title: string; statement: string }[] = [];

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
];
