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
  The chapter "One column, every decision: an industrial butane splitter", as
  DATA (tool id `column-case-study`; BACKLOG C754, design
  docs/design/c754-holistic-distillation.md, section 8, slice K1: steps 1-6; slice K2: steps 7-12, problems, quiz).

  THE TASK, in one sentence: take one measured plant column from the feed to the
  money, in the order an engineer decides, and at each decision say what the
  engine gives for this column, what the plant did, and which chapter teaches
  the method.

  THE CHAPTER DEFINES NOTHING (rule K-1): no step carries `defines`.  It marks
  the concepts that have a home and hands each step to the chapter that derives
  the method.  NO RESULT NUMBER IS TYPED HERE: every number on the page is read
  from the generated table (columnCaseStudyTable.ts, written from the tracked
  files of the cases) by columnCaseStudyFacts.ts and drawn in a card.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const CASE_STUDY_OPENING = "An industrial splitter takes a feed of nine components and delivers i-butane overhead and n-butane "
  + "from the bottom, in a column of seventy-four trays that a published study measured.  The chapter makes the decisions "
  + "that built it, in the order an engineer takes them: what the separation asks, which model prices the equilibrium, "
  + "what is left to choose, a first estimate by shortcut, the stage-by-stage answer, what the reflux costs, how real a tray "
  + "is, whether the shell carries the flows, what the two duties are, how the products are held, what happens when the "
  + "cooling fails, and what a column that does not converge says.  Each section shows the numbers the engine gives for this "
  + "column, the number the plant gave, and hands on to the chapter that teaches the method.";

export const CASE_STUDY_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What the separation asks and what must close",
    body: "Two isomers boil close together, so the {@relative-volatility|relative volatility} of the pair is near one and "
      + "a column is the tool, not a flash.  Draw the {@system-boundary|system boundary} around the column and write the "
      + "{@component-balance|component balances}: the products must carry every kmol the feed brings.  The engine "
      + "reports the flows and compositions of the three streams and the {@balance-closure|closure} of mass, element "
      + "and energy; the plant reports its own flows in kg/h, which close, and compositions that do not close on the "
      + "keys.  The card shows both, and the page's own check that the engine's products add up to its feed.",
    leadsTo: {
      tool: "column-system",
      toolLabel: "The column as a system",
      stepTitle: "Products and the overall balances",
      body: "That chapter writes the overall and component balances of a column and names the quantities that the rest of this chapter reads.",
    },
  },
  {
    n: 2,
    title: "Which model prices the equilibrium, and at what pressure",
    body: "The column works only as well as its {@k-value|K-values}.  The case declares the liquid by an "
      + "{@activity-coefficient|activity coefficient} model and the vapor by an {@equation-of-state|equation of state}, "
      + "the pair the source used, so a disagreement with the plant cannot be shifted onto the model.  The pressure is "
      + "the plant's top pressure, one number for every stage.  The reflux leaves the condenser colder than its "
      + "{@bubble-point|bubble point}: the engine splits the condenser duty into the part that condenses and the part "
      + "that {@subcooling|subcools}, and the subcooling needs a coolant colder than the reflux, which the case's "
      + "cooling water is not.  The liquid on every stage is also checked for "
      + "{@tangent-plane-distance|stability}.",
    leadsTo: {
      tool: "mixture-equilibrium",
      toolLabel: "Liquid mixtures",
      stepTitle: "Two ways to write the fugacity of the liquid",
      body: "That chapter builds the two models of the liquid and the vapor that the case declares; the choice of the column pressure against the coolant is the section \"Column pressure and the condenser coolant\" of the column-design chapter.",
    },
  },
  {
    n: 3,
    title: "What the plant fixed and what is left to choose",
    body: "A column has more knobs than equations: the stages, the feed stage, the pressure, the distillate rate, the "
      + "reflux and the reflux temperature are all choices, and the {@purity|purities} and the duties are what follows.  The "
      + "plant's study published the {@stream-specification|specification} it ran at, and the case transcribes it: the "
      + "card lists each declared number and the result that follows from it.  Two of them are the distillate rate "
      + "and the reflux; with those fixed the two purities are answers, which is why they can be compared with the "
      + "plant's.  The count of what may be fixed is the {@degrees-of-freedom|degrees of freedom} of the column.",
    leadsTo: {
      tool: "column-system",
      toolLabel: "The column as a system",
      stepTitle: "Degrees of freedom and the specifications",
      body: "That chapter counts the specifications of a column and shows which pairs are admissible.",
    },
  },
  {
    n: 4,
    title: "A first estimate before any stage is solved",
    body: "Before the rigorous column, a shortcut gives the {@order-of-magnitude|order of magnitude}.  On the full feed the engine's shortcut "
      + "stops, and says why: three butenes boil between the keys.  The sentence is on the card, verbatim.  A second "
      + "case lists the feed without them (a named change) and the shortcut answers: a minimum number of stages, a "
      + "minimum reflux, and the stages at the plant's reflux.  That reflux is only a little above the minimum, where "
      + "Gilliland's correlation is steepest, so the stage count it returns is far from the plant's and from the "
      + "rigorous column's: an estimate, not a design.",
    leadsTo: {
      tool: "fug",
      toolLabel: "Shortcut column design (FUG)",
      stepTitle: "Comparison with a stage-by-stage column",
      body: "That chapter runs the shortcut against a stage-by-stage column on the same separation and says what each assumption costs.",
    },
    formula: String.raw`r = \frac{R}{R_\mathrm{min}}`,
    where: [
      { sym: "r", means: "How far the operating reflux ratio lies above the minimum; the page's ratio of two engine numbers.", unit: "-" },
      { sym: "R", means: "Operating reflux ratio, external, as the plant ran it.", unit: "-" },
      { sym: "R_\\mathrm{min}", means: "Minimum reflux ratio the shortcut returns for the feed without the butenes.", unit: "-" },
    ],
  },
  {
    n: 5,
    title: "Stage by stage: what the estimate could not see",
    body: "The full column solves a material balance, an equilibrium relation and an energy balance on each of the "
      + "seventy-five stages with the butenes present, the reflux subcooled, and a tray efficiency measured at the "
      + "plant.  The card gives the temperatures of the two ends, the reflux inside the column against the pumped one, "
      + "the boil-up, the two purities against the plant's, and the same column with an efficiency of one.  The two key "
      + "purities agree with the plant within one per cent; the plant's duty is only compared, because the study does "
      + "not say how it was obtained and prints no feed temperature.  The difference the card shows is smaller than what "
      + "that temperature can move the duty by, so it neither confirms nor refutes the column's energy balance.",
    leadsTo: {
      tool: "glass-column",
      toolLabel: "Glass column",
      stepTitle: "A steady state, animated",
      body: "That chapter shows a converged column stage by stage, so the numbers of this section can be read inside the column.",
    },
  },
  {
    n: 6,
    title: "Reflux against stages, and where the money is",
    body: "More reflux buys fewer trays and costs steam and cooling water for ever; the plant sits at a reflux a "
      + "little above the shortcut's minimum.  The sibling case rates the built column and prices it: steam and "
      + "cooling water per hour, and the bare-module cost of the shell, the trays, the condenser, the reboiler and the "
      + "drum.  The condenser is larger than the range its cost correlation was fitted on, and the engine says so: that "
      + "cost is extrapolated and is shown as such.  The trays and the shell are the largest items; the utilities are "
      + "an hourly cost.",
    leadsTo: {
      tool: "column-design",
      toolLabel: "Column design",
      stepTitle: "Annual cost and the optimum reflux",
      body: "That chapter puts annual cost against reflux and finds the optimum; here the plant's single point on that curve is priced.",
    },
  },
  {
    n: 7,
    title: "Trays or packing, and how real a stage is",
    body: "The shortcut counts {@equilibrium-stage|equilibrium stages}; a real tray is not one.  The plant measured the "
      + "Murphree efficiency of its trays and the case takes it as an input, above one, as a tray whose "
      + "liquid is not mixed can show; the engine does not compute it.  The card puts the column at the measured "
      + "efficiency beside the same column at an efficiency of one: at this reflux the products and the duty hardly "
      + "move: the plant's reflux is a little above the shortcut's minimum (first row below), with many stages, close to a {@composition-pinch|pinch}, where added or removed stages change the compositions little.  Packing would "
      + "replace the trays by a height from the {@hetp|HETP}.  The full choice between trays and packing is a later "
      + "chapter of this family; this one keeps the plant's trays.",
    leadsTo: {
      tool: "equilibrium-or-rate-based",
      toolLabel: "Equilibrium or rate-based",
      stepTitle: "Murphree vapor efficiency",
      body: "That chapter defines the efficiency the plant measured, relates it to the overall efficiency, and gives the HETP of a packed bed.",
    },
  },
  {
    n: 8,
    title: "Diameter and height: does the shell carry the flows",
    body: "The sibling case rates the plant's own two-pass valve tray at the diameter the plant built and reports how "
      + "close to flooding the busiest stage runs, the largest backup of liquid in a downcomer against the limit the "
      + "engine applies, and the pressure drop of the whole column.  The diameters the two sections ask for are both slightly "
      + "larger than the built one, and no stage has a downcomer beyond its limit.  The case holds one pressure for every stage, so the "
      + "drop is reported and not fed back to the equilibrium.  The plant's height and the shell height the costing "
      + "prices are both on the card.",
    leadsTo: {
      tool: "column-design",
      toolLabel: "Column design",
      stepTitle: "Column diameter from flooding",
      body: "That chapter derives the diameter from the flooding velocity; here the engine rates a tray that already exists.",
    },
  },
  {
    n: 9,
    title: "The two duties, and what could supply them",
    body: "The reboiler takes heat at the bottom temperature and the condenser gives it up near the top temperature; "
      + "the condenser duty is two parts, the heat of condensing the vapor and the heat of "
      + "{@subcooling|subcooling} the reflux below its bubble point.  The two duties and the products' enthalpies "
      + "close the boundary, and the card shows the sum of the duties beside the heat the engine reports crossing it.  "
      + "The area behind each duty's cost follows from the way the reboiler boils the bottoms, by {@nucleate-boiling|nucleate boiling} in a kettle or by "
      + "{@thermosiphon-circulation|thermosiphon} flow, and from the {@film-condensation|condensate film} of the condenser.  "
      + "The steam and the cooling water are the utilities the case names, and the plant's own boiler duty is a "
      + "comparison.  A {@heat-pump|heat pump} that lifts the overhead heat to the reboiler is another way to supply the same "
      + "duties, and it is the subject of its own case, not of this section.",
    leadsTo: {
      tool: "utilities-heat-quality",
      toolLabel: "Heating and cooling utilities",
      stepTitle: "Utility levels and the choice by temperature",
      body: "That chapter says which utility level a duty at a given temperature can take.",
    },
  },
  {
    n: 10,
    title: "Holding the products: where the temperature moves",
    body: "A column is held at its purities by a controller that cannot measure composition on every tray, so it "
      + "reads a temperature.  The engine's profile of the sibling case runs from the top tray to the reboiler, and the "
      + "card gives what a tray choice starts from: the span of temperature, the mean change per tray, and the steepest "
      + "change between two stages.  The steepest change at the very top is where the reflux enters, and is not where a "
      + "sensor is usually put; the card gives the steepest change away from it as well.  The case carries no control "
      + "scheme, so the choice itself is left to the chapter that makes it.",
    leadsTo: {
      tool: "column-control",
      toolLabel: "Distillation column control",
      stepTitle: "Choice of the temperature-sensing tray",
      body: "That chapter chooses the tray whose temperature stands for composition and says what the choice depends on.",
    },
  },
  {
    n: 11,
    title: "When the cooling fails: the relief load",
    body: "If the cooling water stops, the vapor that was condensed has nowhere to go and the pressure rises; the "
      + "relief device is sized for the vapor the overhead line carries.  The card gives that flow as the page's "
      + "arithmetic on the distillate and the reflux ratio, the heat the condenser removes, the top pressure of the "
      + "plant, and the reflux drum with the time it is sized for.  The engine's relief sizing "
      + "computes this cause from the condenser duty and the {@latent-heat|latent heat} at the relieving pressure, which gives a larger "
      + "flow than the card's and is an upper bound.  These cases declare no relief valve, so the chapter sizes no device.",
    leadsTo: {
      tool: "overpressure",
      toolLabel: "Overpressure and relief",
      stepTitle: "Cooling or reflux failure",
      body: "That chapter treats the failure of cooling as a relief scenario and says what its load depends on.",
    },
  },
  {
    n: 12,
    title: "A column that does not converge",
    body: "A column that will not solve is, most often, a column that was told something impossible, and the engine "
      + "checks the {@degrees-of-freedom|specification} before it iterates.  The card runs three damaged copies of the "
      + "measured case live: a feed on a stage beyond the last tray, a feed on the top stage, where the reflux "
      + "returns, and a distillate larger than the feed.  Each stops in a fraction of a second with the sentence on "
      + "the card, printed as the engine wrote it.  A run that passes the check and then fails to converge is a "
      + "different problem, and the chapters named here diagnose it from the {@residual|residuals}.  The variants of the column "
      + "in other plants are in the section \"Variants of the column and the chapters that treat them\" of the system chapter.",
    leadsTo: {
      tool: "fault-diagnosis",
      toolLabel: "Fault diagnosis",
      stepTitle: "Balance residuals",
      body: "That chapter reads balance residuals as evidence of a fault; the data-reconciliation chapter then adjusts the measured flows so that they close.",
    },
  },
];

export const CASE_STUDY_PROBLEMS: readonly { n: number; title: string; statement: string }[] = [
  { n: 1, title: "An efficiency above one",
    statement: "A column of 60 real trays gives the products of 70 ideal stages.  Calculate its overall efficiency, say whether a value above one hundred per cent is possible, and whether it can be carried to a second column." },
  { n: 2, title: "A boundary that does not close",
    statement: "A column report gives the feed enthalpy flow as -12000 kW, the products' as -12350 kW, a reboiler duty of 4000 kW and a condenser duty of -3700 kW.  Calculate the energy residual of the boundary and say what it means." },
  { n: 3, title: "The pressure of the bottom",
    statement: "A column of 40 trays runs at 500 kPa at the top and loses 0.5 kPa on each tray.  Calculate the pressure at the bottom and say what a model with one pressure on every stage does to the bottom temperature." },
  { n: 4, title: "The vapor of a failed condenser",
    statement: "A column delivers 50 kmol/h of distillate at a reflux ratio of 3, and its overhead vapor has a molar mass of 58 kg/kmol.  Calculate the vapor that reaches the condenser, in kmol/h and in kg/h, and say why it is not a sized relief device." },
];

export const CASE_STUDY_QUIZ: readonly QuizQuestion[] = [
  { id: "stop-first", q: "A column is run with its feed on a stage beyond the last tray.  What does the engine do?", steps: [12],
    options: ["It stops at the specification check, before any iteration, and names the stage count", "It iterates until it reaches the maximum number of iterations and reports the best answer", "It moves the feed to the nearest stage and runs", "It runs a shortcut column instead"],
    correct: 0,
    feedback: "The specification is checked before the solve, so an impossible request ends at once with its own sentence; the run ends with that sentence in place of an approximate answer." },
  { id: "efficiency-effect", q: "At the plant's reflux, setting the tray efficiency to one changes the two key purities by a small fraction of a per cent.  What does that say?", steps: [5, 7],
    options: ["The column works close to its minimum reflux with many stages, near a pinch, so the effective number of stages is not what limits the separation", "The efficiency is not used by the engine", "The plant's efficiency measurement is wrong", "The shortcut column is exact for this feed"],
    correct: 0,
    feedback: "Near the minimum reflux the operating line approaches the equilibrium curve and many stages change the compositions little, so a change of the effective number of stages through the efficiency moves the products little; the ratio of reflux to its minimum is the first row of the table \"Efficiency as measured and at one\"." },
  { id: "subcooling-coolant", q: "The reflux leaves the condenser colder than the cooling water that is supplied.  Which statement holds?", steps: [2, 9],
    options: ["The subcooling part of the duty needs a coolant colder than the reflux, and the engine does not yet check it against the utility", "The engine raises the reflux temperature to the water's", "The subcooling duty is zero when the water is warmer", "The condenser duty is then split equally"],
    correct: 0,
    feedback: "Heat cannot flow to a coolant warmer than the stream being cooled; the case declares the water and the reflux and the engine's cross check does not read the subcooled reflux." },
  { id: "relief-load", q: "What is the relief load of a column whose cooling stops, as this chapter gives it?", steps: [11],
    options: ["The vapor the overhead line carries, the distillate and the reflux together, as arithmetic and not as a sized device", "The distillate rate alone", "The feed rate", "The reboiler duty divided by the condenser duty"],
    correct: 0,
    feedback: "All the vapor that was condensed is now to be vented, reflux included; the engine does not size that scenario, so the number is a page figure."},
  { id: "closure-first", q: "What does the energy closure of the boundary compare?", steps: [1, 9],
    options: ["The enthalpy flows of the feed and the products with the two duties", "The reflux with the distillate", "The steam cost with the cooling-water cost", "The stage count with the plant's tray count"],
    correct: 0,
    feedback: "The boundary is drawn around the column; what enters with the feed and the heat must leave with the products and the heat removed." },
];

export const CASE_STUDY_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "runs",
    title: "Runs of the chapter",
    body: "Every number is read from the stored results of five cases: the measured splitter, its "
      + "rated and costed sibling, the same column with ideal trays, the shortcut that stops, and the shortcut on the "
      + "feed without the butenes.  The splitter takes longer than a page waits, so the page does not run it.  "
      + "The temperature profile is a recorded run of the sibling case.  Only the three damaged copies "
      + "run live.",
  },
  {
    id: "arithmetic",
    title: "Arithmetic of the page",
    body: "The page converts kmol/s to kmol/h, adds the engine's products and subtracts its feed, forms the ratio of the "
      + "reflux to the shortcut's minimum, the relative differences of the engine's numbers from the plant's, the sum of "
      + "the two duties, the vapor D (1 + R), the differences of the profile's neighboring stages, and the arithmetic "
      + "of the four problems.  Nothing else is computed.",
  },
  {
    id: "shortcut-witness",
    title: "The shortcut's witness is a different feed",
    body: "The shortcut answers only after the butenes are removed from the feed list, and its {@recovery|recoveries} are the rigorous "
      + "column's, so it is a consistency check and not an independent design.  Near the minimum reflux the stage count "
      + "of Gilliland's correlation is unreliable, and this reflux is near it.",
  },
  {
    id: "valve-tray",
    title: "Two cases share the column",
    body: "The costs and the hydraulics are read from the sibling case that rates the built column on one pressure for every "
      + "stage; the specification rows it shares with the measured case are equal to it.  The engine does not check valve "
      + "weeping: a valve tray closes at low load, and the case reports only how many stages sit below the closed balance "
      + "point of the valves.",
  },
  {
    id: "minor-keys",
    title: "The plant's own balance on the minor keys",
    body: "The plant's flows close, and its key compositions agree with the engine's within one per cent, "
      + "but the two minor keys miss in opposite senses and the paper's own component balance does not close on them.  "
      + "The chapter compares only the two keys and says so.",
  },
  {
    id: "cost-and-coolant",
    title: "Cost and coolant are declared, not measured",
    body: "The condenser is larger than the range its cost correlation was fitted on, so its bare-module cost is "
      + "extrapolated and the engine says so.  The cross check of the utility allocation does not yet read a subcooled "
      + "reflux, so the subcooling part of the duty is shown apart and the coolant that could take it is not checked.",
  },
];

