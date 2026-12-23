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
  The chapter "Packings: what the correlations say against what was measured", as
  DATA (tool id `packing-correlations`; BACKLOG C733, design
  docs/design/c733-c755-column-design-chapters.md, section 3 as revised by section 10).

  NO RESULT NUMBER IS TYPED HERE.  Every deviation, height and fraction on the page is
  read by packingCorrelationsFacts.ts from a golden row of a case (the five packing
  cases of tutorials/props/transport and six steady cases) or from a recorded run
  (packingCorrelationsRuns.json); the prose only says which way and why.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const PACKING_OPENING = "A packed bed is sized by the coefficients of a few correlations, and the correlations were fitted "
  + "on other beds and other liquids.  The chapter asks what a bed needs from them, how a packing is written down for the "
  + "engine, and then puts each law beside the points that were measured: the effective area against two laboratories, the "
  + "liquid film, the gas film, and the pressure drop, the holdup and the flood point.  The deviations are printed with their "
  + "signs and some are large.  The last two steps read what the choice of law does to the height of one bed and which law is "
  + "valid for which service.";

export const PACKING_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What a packed bed asks of a correlation",
    defines: [
      { id: "effective-interfacial-area", name: "Effective interfacial area of a packing",
        terms: ["effective interfacial area", "effective area of a packing"] },
    ],
    body: "A packed absorber is a stack of cells, and each cell needs five numbers before its balance can be written: "
      + "the area the liquid really exposes to the gas, the two film coefficients of the {@two-film-model|two-film model}, "
      + "the liquid held on the packing and the pressure drop of the gas.  Definition. The effective interfacial area per "
      + "volume of bed, \\(a_e\\), is the part of the packing's surface on which gas and liquid are in contact; it is usually "
      + "smaller than the packing's geometric area \\(a_p\\), when the liquid does not wet all of it, and can exceed it at high "
      + "liquid loads, where drops and ripples add surface; it depends on the liquid "
      + "flow, the surface tension and the packing.  It multiplies every {@mass-transfer-coefficient|film coefficient} in "
      + "the {@flux|flux}, so an error in \\(a_e\\) is an error in the height of the bed.  The card reads one live-case bed: its "
      + "packing, its height and cell count, the height and number of {@transfer-unit|transfer units} it returns and the pressure drop and "
      + "flood fraction of the same run.",
    leadsTo: {
      tool: "one-flux-many-units",
      toolLabel: "One flux, many units",
      stepTitle: "Film coefficients and their driving forces",
      body: "That chapter derives the flux the cell uses and the film coefficients that multiply the area.",
    },
    formula: String.raw`Z = H_{OG}\,N_{OG}, \qquad \frac{1}{K_G a_e} = \frac{1}{k_G a_e} + \frac{m}{k_L a_e}`,
    where: [
      { sym: "Z", means: "Height of packing.", unit: "m" },
      { sym: "H_{OG}", means: "Height of an overall gas-phase transfer unit.", unit: "m" },
      { sym: "N_{OG}", means: "Number of overall gas-phase transfer units.", unit: "-" },
      { sym: "a_e", means: "Effective interfacial area per volume of bed.", unit: "m2/m3" },
      { sym: "K_G", means: "Overall gas-phase mass-transfer coefficient.", unit: "m/s" },
      { sym: "m", means: "Slope of the equilibrium line in the units of the two coefficients.", unit: "-" },
      { sym: "k_G, k_L", means: "Gas-film and liquid-film mass-transfer coefficients.", unit: "m/s" },
    ],
  },
  {
    n: 2,
    title: "A packing as a record, and the stop the engine prints without its constants",
    body: "For each packing the engine keeps a record of what a source printed: the "
      + "geometric area, the void fraction, the corrugation angle and, for each model, the constants that model needs.  "
      + "A model that needs a constant the record lacks stops by name and does not default it.  The card shows what the "
      + "record of the structured packing gives the bed of the first step, and the engine's stop for a bed that declares only the "
      + "packing's area and void fraction under a model that needs more.  The sentence is the engine's own.",
    leadsTo: {
      tool: "transfer-unit",
      toolLabel: "The transfer unit",
      stepTitle: "Differential balance and the transfer unit",
      body: "That chapter writes the balance each cell closes once the coefficients are in hand.",
    },
  },
  {
    n: 3,
    title: "Two models on one bed",
    body: "The same random packing, the same column and the same feed, run under two models of the area and the films, "
      + "give two different heights for the same separation (the HETP, {@hetp|height equivalent to a theoretical plate}, is the larger under Billet and Schultes).  The difference is the effective area: it enters the film "
      + "coefficients' product, and the holdup and the pressure drop do not move, because both runs use the same "
      + "hydraulics by construction.  The page forms the ratio of the two areas and of the two heights.  A second pair, on a "
      + "structured packing, differs in its hydraulics as well, and the card says so.",
    leadsTo: {
      tool: "equilibrium-or-rate-based",
      toolLabel: "Equilibrium or rate-based",
      stepTitle: "HETP of a packed bed",
      body: "That chapter turns the height of a transfer unit into a HETP and carries the {@stripping-factor|stripping-factor} slider that reads the HETP, the height of an overall transfer unit and the liquid-film share from the engine.",
    },
  },
  {
    n: 4,
    title: "Effective area against two laboratories",
    body: "The area was measured by {@physical-and-chemical-absorption|chemical absorption} of CO\\(_2\\) in a caustic liquid.  Two laboratories measured it on "
      + "the same structured packing, and the engine's law is evaluated at each measured point with the liquid's own "
      + "properties.  The law of Rocha, Bravo and Fair is low at every point of both sets; the law of Tsai and co-workers "
      + "is within a few per cent of both.  Billet and Schultes's law, on the two ring packings of the second laboratory, is low "
      + "too.  The deviation is the engine's value minus the measured, over the measured, with its sign; the table lists "
      + "the points of the first laboratory one by one, the {@average-absolute-deviation|average absolute deviation} (AAD) of each set, and the mean "
      + "signed deviation.  Where the sign never changes the model is biased, not noisy.",
    leadsTo: {
      tool: "one-flux-many-units",
      toolLabel: "One flux, many units",
      stepTitle: "Overall coefficients",
      body: "That chapter adds the film resistances into the overall coefficient the area multiplies.",
    },
  },
  {
    n: 5,
    title: "The liquid-film coefficient: two errors that cancelled",
    body: "The first laboratory did not measure the film coefficient alone; it measured the product \\(k_L a\\), and the "
      + "engine's value of that product was low by about half when the low area of the previous step was used.  The "
      + "film coefficient of the same law is high against the second laboratory's measured \\(k_L\\), by more than a "
      + "hundred per cent, so the product looked closer than either factor.  When the area was corrected the product "
      + "went from low to high.  The table reads the deviations of the area, of \\(k_L\\) and of \\(k_L a\\) and forms, as the page's "
      + "arithmetic, the ratio of \\((1 + \\text{dev}(k_L a))\\) to \\((1 + \\text{dev}(a))\\), which indicates the "
      + "film error the product hides.  The areas and the product were measured at different points, so the ratio is a "
      + "comparison of means, not a point value.  A fitted film law, evaluated on the points it was fitted on, is close; "
      + "evaluated on the first laboratory's points, which it never saw, it is further and at the lowest liquid load it is "
      + "low by more than half.",
    leadsTo: {
      tool: "one-flux-many-units",
      toolLabel: "One flux, many units",
      stepTitle: "Overall coefficients",
      body: "That chapter shows how a film coefficient in error moves the overall coefficient and the height of the bed.",
    },
  },
  {
    n: 6,
    title: "The gas-film coefficient",
    body: "The gas film was measured by absorbing SO\\(_2\\) from air into caustic.  The law of Rocha, Bravo and Fair is "
      + "low on the structured packing, the law of Billet and Schultes is high on the ring packing, and the fitted film law of "
      + "the second laboratory is close on its own points, which is not an independent check.  The rows say, for each, "
      + "the number of points, the average absolute deviation and the signed mean.  The gas film is usually the smaller "
      + "resistance for a gas that dissolves slowly and the larger for one that dissolves readily, so which error matters "
      + "depends on the service.",
    leadsTo: {
      tool: "one-flux-many-units",
      toolLabel: "One flux, many units",
      stepTitle: "Overall coefficients",
      body: "That chapter says which film controls for which gas and liquid.",
    },
  },
  {
    n: 7,
    title: "Pressure drop, holdup and the flood point",
    defines: [
      { id: "loading-and-flooding", name: "Loading point and flood point of a packing",
        terms: ["loading point", "flood point of a packing"] },
      { id: "packing-factor", name: "Packing factor",
        terms: ["packing factor"] },
    ],
    body: "Definition. As the gas rate rises at a fixed liquid rate the gas holds up more liquid, first slowly (up to the "
      + "loading point) and then fast; at the flood point the liquid can no longer flow down and the pressure drop rises "
      + "without bound.  The packing factor of the generalised pressure-drop chart is the one number that places a packing on it.  "
      + "The engine evaluates the pressure drop and the holdup per cell and reports the largest fraction of the flood "
      + "point; it stops, by name, a bed that floods (the sentence of a bed whose diameter is too small is on the card).  The card reads the deviation of the pressure drop (dry, below the loading "
      + "point and above it) and of the holdup against a laboratory's points, for two packings and the two hydraulic "
      + "models, and a bed run near the flood point under the chart.  The bed of the first step is far from its flood "
      + "point; the bed near flood runs a thirty times larger gas flow, as well as the other hydraulic model, and the "
      + "page says so.",
    leadsTo: {
      tool: "column-design",
      toolLabel: "Column design",
      stepTitle: "Column diameter from flooding",
      body: "That chapter chooses the diameter of a column from the flood point.",
    },
  },
  {
    n: 8,
    title: "What the choice of law costs in bed height",
    body: "The bed of the first step is run four times, under the two area laws and the two film laws, with nothing else "
      + "changed.  Each run reports the height of a transfer unit, the number of units and the {@recovery|recovery} of the solute.  "
      + "The page divides each height by the shipped run's.  The number of units is the separation the bed does; the "
      + "height of a unit is what the coefficients cost.  A law that overstates the area, or the films, builds a "
      + "shorter bed that then misses its recovery; a law that understates builds a taller one.",
    leadsTo: {
      tool: "transfer-unit",
      toolLabel: "The transfer unit",
      stepTitle: "Differential balance and the transfer unit",
      body: "That chapter relates the height of the bed to the unit and the number of units.",
    },
    formula: String.raw`\frac{H_{OG}}{H_{OG}^{\text{shipped}}}`,
    where: [
      { sym: "H_{OG}", means: "Height of an overall gas-phase transfer unit of one run, from the engine.", unit: "m" },
      { sym: "H_{OG}^{\\text{shipped}}", means: "The same height for the case as shipped (Tsai area, fitted films).", unit: "m" },
    ],
  },
  {
    n: 9,
    title: "Which law for which service",
    body: "Each law carries the window of the data it was fitted on, and the engine prints the window in the Theory Guide: "
      + "the Tsai area law is for packing areas and liquid loads in a stated range and for liquids with a stated surface "
      + "tension; the fitted film laws are for aqueous liquids on structured packings of a stated angle; the chart is for a stated "
      + "range of its flow parameter.  The card prints the windows as the guide gives them, each beside the case that tests it.  Outside its window a law is a guess, and the first question about a number from a correlation is which window "
      + "it was read in.",
    leadsTo: {
      tool: "column-design",
      toolLabel: "Column design",
      stepTitle: "Column diameter from flooding",
      body: "That chapter uses the flood point with the diameter; the sizing of a column follows from the window the correlation is valid in.",
    },
  },
];

export const PACKING_PROBLEMS: readonly { n: number; title: string; statement: string }[] = [
  { n: 1, title: "A product that hid an error",
    statement: "A law's area is 70 % below the measured and its liquid-film coefficient is 150 % above the measured.  Calculate the deviation of the product of the two, and say whether a measurement of the product alone would have shown either error." },
  { n: 2, title: "A bed that is too short",
    statement: "A bed 4 m high returns a height of transfer unit of 0.5 m and 8 units.  A second law gives a height of 0.4 m for the same duty and the same number of units.  Calculate the bed height it recommends, and the recovery shortfall if the bed is built to it and the real height of a unit is the first law's." },
  { n: 3, title: "A chart that reads high",
    statement: "The generalised chart overstates the irrigated pressure drop by 60 % on average.  A bed's measured drop is 1000 Pa/m and the flood criterion of the laboratory is 1630 Pa/m.  Calculate the drop the chart reports, and the fraction of the criterion the bed appears to be at, against the fraction it is at." },
];

export const PACKING_QUIZ: readonly QuizQuestion[] = [
  { id: "area-sign", q: "A law returns an effective area below the measured one at every point of two data sets.  What does that say?", steps: [4],
    options: ["The law is biased low for this packing and liquid, not noisy", "The measurements are noisy", "The law is correct on average", "The packing is flooded"],
    correct: 0,
    feedback: "A deviation that never changes sign is a bias; a noisy law would scatter on both sides of the measured value." },
  { id: "cancelled-errors", q: "A law's product k_L a is within a factor of two of the measured value, yet its area is far low.  What is the likely reason?", steps: [5],
    options: ["Its film coefficient is high enough to partly cancel the low area", "The product is exact", "The area is measured twice", "The liquid is flooding the bed"],
    correct: 0,
    feedback: "A product can look right when one factor is low and the other high; the check of each factor on its own is what exposes it." },
  { id: "in-sample", q: "A film law is evaluated on the points it was fitted on and is close.  What does that show?", steps: [5, 6],
    options: ["Only that the fit reproduces its own data; an independent set is the test", "That the law is valid everywhere", "That the liquid is aqueous", "That the gas film controls"],
    correct: 0,
    feedback: "Agreement on the fitted points is a property of the fit; the independent laboratory's points are what could have disagreed." },
  { id: "flood-meaning", q: "At the flood point of a packing, what happens?", steps: [7],
    options: ["The liquid can no longer flow down against the gas and the pressure drop rises without bound", "The gas stops flowing", "The area doubles", "The packing factor becomes zero"],
    correct: 0,
    feedback: "The flood point is where the gas holds the liquid up; beyond it the bed cannot be operated and the engine stops it by name." },
  { id: "window", q: "A fitted law of the area is evaluated on a liquid outside the window of its data.  What is the number?", steps: [9],
    options: ["An extrapolation, to be read as a guess until a measurement supports it", "A measured value", "A design value", "Exact"],
    correct: 0,
    feedback: "A correlation is a fit on data; outside the data it is not a law." },
];

export const PACKING_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "recorded",
    title: "Recorded evaluation",
    body: "The deviations of every step are golden rows of the cases that evaluate the engine at the measured points; "
      + "the per-point values of step 4, the four runs of step 8 and the stop sentences are recorded runs held in "
      + "a table written by a script.  The page does not run the packing operation in the browser, and the measured points "
      + "are read from the case files, never typed.  The two refusals of step 2 are the sentences the engine printed when the cases were run.",
  },
  {
    id: "independence",
    title: "In-sample and independent comparisons",
    body: "A fitted law evaluated on the points it was fitted on is not tested by them.  The constants of the "
      + "Billet and Schultes records are the authors' fits; the film laws of the second laboratory were fitted on its own "
      + "points; the six constants of the generalised chart were fitted on a published set.  The area of the first "
      + "laboratory and the pressure-drop points are independent of the engine's constants.  The text of each step says "
      + "which is which.",
  },
  {
    id: "substitutions",
    title: "Two declared substitutions",
    body: "The caustic liquid of the area and gas-film measurements is priced as water (its density and viscosity differ by a few "
      + "per cent), and the diffusivity of SO\\(_2\\) in air is computed in the evaluation by the Fuller-Schettler-Giddings "
      + "equation because the engine's record of the gas carries no diffusion volume.",
  },
  {
    id: "not-compared",
    title: "What is not compared",
    body: "The Delft model is not compared with measured points because the record of the packing carries no element height; "
      + "the Billet-Schultes constants of the structured packing are blank in their source.  The holdup of the ring packing "
      + "is compared, the holdup of the structured packing in the second laboratory's flood region is not.  "
      + "The Theory Guide lists the rest.",
  },
  {
    id: "arithmetic",
    title: "Arithmetic of the page",
    body: "The page forms the ratio of two heights, the ratio of two areas, the ratio of the product's deviation to the "
      + "area's, the rounding of a printed number and the arithmetic of the three problems.  Nothing else is computed.",
  },
];
