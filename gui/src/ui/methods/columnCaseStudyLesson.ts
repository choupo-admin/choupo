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
  docs/design/c754-holistic-distillation.md, section 8, slice K1: steps 1-6).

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
export type { LessonStep, SymbolGloss };

export const CASE_STUDY_OPENING = "An industrial splitter takes a feed of nine components and delivers i-butane overhead and n-butane "
  + "from the bottom, in a column of seventy-four trays that a published study measured.  The chapter makes the decisions "
  + "that built it, in the order an engineer takes them: what the separation asks, which model prices the equilibrium, "
  + "what is left to choose, a first estimate by shortcut, the stage-by-stage answer, and what the reflux costs.  Each "
  + "step shows the numbers the engine gives for this column, the number the plant gave, and hands on to the chapter "
  + "that teaches the method.";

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
      + "{@activity-coefficient|activity coefficient} model and the vapour by an {@equation-of-state|equation of state}, "
      + "the pair the source used, so a disagreement with the plant cannot be shifted onto the model.  The pressure is "
      + "the plant's top pressure, one number for every stage.  The reflux leaves the condenser colder than its "
      + "{@bubble-point|bubble point}: the engine splits the condenser duty into the part that condenses and the part "
      + "that {@subcooling|subcools}, and the subcooling needs a coolant colder than the reflux, which the case's "
      + "cooling water is not (an engine request is open).  The liquid on every stage is also checked for "
      + "{@tangent-plane-distance|stability}.",
    leadsTo: {
      tool: "mixture-equilibrium",
      toolLabel: "Liquid mixtures",
      stepTitle: "Two ways to write the fugacity of the liquid",
      body: "That chapter builds the two models of the liquid and the vapour that the case declares; the choice of the column pressure against the coolant is the step \"Column pressure and the condenser coolant\" of the column-design chapter.",
    },
  },
  {
    n: 3,
    title: "What the plant fixed and what is left to choose",
    body: "A column has more knobs than equations: the stages, the feed stage, the pressure, the distillate rate, the "
      + "reflux and the reflux temperature are all choices, and the purities and the duties are what follows.  The "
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
    body: "Before the rigorous column, a shortcut gives the order of magnitude.  On the full feed the engine's shortcut "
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
      + "not say how it was obtained.",
    leadsTo: {
      tool: "glass-column",
      toolLabel: "Glass column",
      stepTitle: "A steady state, animated",
      body: "That chapter shows a converged column stage by stage, so the numbers of this step can be read inside the column.",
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
];

export const CASE_STUDY_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "runs",
    title: "Runs of the chapter",
    body: "Every number is read from a table written from the tracked files of five cases: the measured splitter, its "
      + "rated and costed sibling, the same column with ideal trays, the shortcut that stops, and the shortcut on the "
      + "feed without the butenes.  The splitter takes longer than a page waits, so the page does not run it; the test "
      + "of the chapter holds the table equal to the cases' own goldens.",
  },
  {
    id: "arithmetic",
    title: "Arithmetic of the page",
    body: "The page converts kmol/s to kmol/h, adds the engine's products and subtracts its feed, forms the ratio of the "
      + "reflux to the shortcut's minimum, and the relative differences of the engine's numbers from the plant's.  Nothing "
      + "else is computed.",
  },
  {
    id: "shortcut-witness",
    title: "The shortcut's witness is a different feed",
    body: "The shortcut answers only after the butenes are removed from the feed list, and its recoveries are the rigorous "
      + "column's, so it is a consistency check and not an independent design.",
  },
  {
    id: "valve-tray",
    title: "Two cases share the column",
    body: "The costs are read from the sibling case that rates the built column on one pressure for every stage; the "
      + "specification rows it shares with the measured case are equal to it.",
  },
];
