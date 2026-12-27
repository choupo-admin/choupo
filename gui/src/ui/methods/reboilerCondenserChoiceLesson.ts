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
  reboilerCondenserChoiceLesson -- the prose of the chapter "Choose the reboiler and the
  condenser" (tool id `reboiler-condenser-choice`; BACKLOG C588, design
  docs/design/c588-reboiler-and-condenser-choice.md with the architect's decisions of
  2026-12-19).  Slices K1 (steps 1 to 7, the reboiler) and K2 (steps 8 and 9, the condenser and the decision).

  NO RESULT NUMBER IS TYPED HERE.  Every number of the page is a golden row of column32 /
  column32b / column17 or a recorded native run, read by reboilerCondenserChoiceFacts.ts;
  the prose says which way and why.  No selection rule of practice is typed: a rule appears
  only with a source that has been read, and the decision table of step 9 carries rows
  the engine computed.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const RC_OPENING = "A column hands over two duties and the designer must choose the exchangers that deliver them.  "
  + "The engine designs a reboiler in two ways, a kettle (a pool around a bundle) and a vertical thermosiphon (a loop driven "
  + "by a density difference), and prints for each the area, the coefficients and the margins to the limits.  The chapter "
  + "puts the two on the same column and the same duty, then moves one thing at a time: the level of the steam, the column "
  + "pressure, the boiling law, the return line.  The condenser of the same column follows: total or partial, the orientation of the tubes, the coolant.  Where the engine does not size an item it prints why, and the sentence is shown as printed.";

export const RC_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What the column hands over",
    body: "A column does not take a duty or a temperature as an input to its exchangers: both are results of its own solution.  "
      + "The condenser takes the overhead vapor from its {@dew-point|dew point} to its {@bubble-point|bubble point}, and the "
      + "reboiler evaporates the bottoms pool at its bubble point.  The reboiler duty the column publishes is the remainder of "
      + "the column's whole energy balance, closed by the reboiler; the engine says so, and the card shows the duty on the "
      + "column's own envelope beside it.  Both exchangers of the chapter are designed for the published duty, so the "
      + "comparison between routes is fair even where the absolute area carries that approximation.",
    leadsTo: {
      tool: "column-design",
      toolLabel: "Column design",
      stepTitle: "Equipment sizing and installed cost",
      body: "That chapter ends at the two duties and an area on a declared overall coefficient; this one designs the exchangers.",
    },
  },
  {
    n: 2,
    title: "The level of the utility and the temperature difference",
    body: "The area of an exchanger is the duty divided by what each square meter can move, and what it can move is the product "
      + "of the {@overall-heat-transfer-coefficient|overall coefficient} and the {@log-mean-difference|log-mean temperature difference}.  "
      + "The heating steam condenses at one temperature and the bottoms pool boils at another; their gap is the {@driving-force|driving force} of the reboiler.  "
      + "The cooling water warms along the condenser while the overhead condenses, and the same product sets that area.  "
      + "The card lists the two temperature differences of the shipped case; the levels of steam are the subject of the utilities chapter.",
    formula: String.raw`A = \frac{|Q|}{U\,F\,\Delta T_\mathrm{lm}}`,
    where: [
      { sym: "A", means: "Heat-transfer area of the exchanger.", unit: "m2" },
      { sym: "Q", means: "Duty of the exchanger.", unit: "W" },
      { sym: "U", means: "Overall heat-transfer coefficient, referred to the outside area.", unit: "W/(m2 K)" },
      { sym: "F", means: "Correction of the log-mean difference for the flow arrangement (one for an isothermal side).", unit: "-" },
      { sym: "\\Delta T_\\mathrm{lm}", means: "Log-mean temperature difference between the two sides.", unit: "K" },
    ],
    leadsTo: {
      tool: "utilities-heat-quality",
      toolLabel: "Utilities and the quality of heat",
      stepTitle: "Utility levels and the choice by temperature",
      body: "That chapter explains why a duty is bought at the lowest level that still drives it.",
    },
  },
  {
    n: 3,
    title: "The kettle: a pool around a bundle",
    defines: [
      { id: "nucleate-boiling", name: "Nucleate boiling",
        terms: ["nucleate boiling", "pool boiling"] },
      { id: "critical-heat-flux", name: "Critical heat flux",
        terms: ["critical heat flux"] },
    ],
    body: "In a kettle the bottoms pool boils on the outside of a tube bundle that steam heats.  Definition. "
      + "Nucleate boiling is boiling in which vapor forms at nucleation sites on the hot wall; its heat-transfer coefficient rises steeply with the heat {@flux|flux}.  "
      + "The engine computes it for one plain tube from the reduced pressure alone (Mostinski's law, with Palen's pressure function chosen for design), "
      + "then corrects it for the bundle, whose rising vapor stirs the pool, and for the mixture, which boils worse than its components; "
      + "a {@free-convection|natural-convection} term is added, and the case declares it.  Definition. The critical heat flux is the flux above which a vapor blanket "
      + "replaces the liquid at the wall and the coefficient collapses; the design is held under it, and a bundle's ceiling is lower than a single tube's.  "
      + "The shell of the kettle is wider than the bundle because the vapor must leave the pool surface without carrying liquid: the engine sizes that shell for "
      + "disengagement and prints which diameter is which.  A second law, Rohsenow's, needs a surface constant taken from another fluid on another metal, and the "
      + "pool's design depends on which law is used; Cooper's law needs two companion words changed with it, and the engine stops the run until they are, "
      + "in these sentences:",
    formula: String.raw`h_\mathrm{b} = h_\mathrm{nb}\,F_\mathrm{c}\,F_\mathrm{b} + h_\mathrm{nc}, \qquad \frac{q}{q_\mathrm{CHF}} < 1`,
    where: [
      { sym: "h_\\mathrm{b}", means: "Boiling coefficient of the bundle.", unit: "W/(m2 K)" },
      { sym: "h_\\mathrm{nb}", means: "Nucleate-boiling coefficient of one plain tube.", unit: "W/(m2 K)" },
      { sym: "F_\\mathrm{c}", means: "Mixture factor: a mixture boils worse than its components.", unit: "-" },
      { sym: "F_\\mathrm{b}", means: "Bundle factor: the circulation of the pool through the bundle.", unit: "-" },
      { sym: "h_\\mathrm{nc}", means: "Natural-convection term, declared by the case.", unit: "W/(m2 K)" },
      { sym: "q", means: "Heat flux at the tube wall.", unit: "W/m2" },
      { sym: "q_\\mathrm{CHF}", means: "Critical heat flux of the bundle.", unit: "W/m2" },
    ],
    leadsTo: {
      tool: "heat-between-two-streams",
      toolLabel: "Heat between two streams",
      stepTitle: "Overall coefficient: resistances in series",
      body: "That chapter builds the overall coefficient from the films and the fouling that the boiling coefficient enters.",
    },
  },
  {
    n: 4,
    title: "The thermosiphon: a loop driven by a density difference",
    defines: [
      { id: "thermosiphon-circulation", name: "Thermosiphon circulation",
        terms: ["thermosiphon", "circulation rate"] },
    ],
    body: "A vertical thermosiphon needs no pump.  Definition. Thermosiphon circulation is the flow a loop sustains by itself: the liquid column in the "
      + "feed line outweighs the two-phase column in the tubes, and the difference pushes the fluid round.  The circulation rate is not a design input; the engine "
      + "finds the flow at which the liquid leg balances the sum of the two-phase static head, the acceleration, the friction in the boiling and heating zones and the two lines.  "
      + "The page sums the six terms from the engine's rows and compares the sum with the liquid leg.  Only part of the circulating liquid boils, so the exit {@vapour-quality|vapor fraction} is a result, "
      + "and the lower part of the tube only heats the liquid, because the liquid arrives {@subcooling|subcooled} by the head above the {@saturation|saturation} line.  "
      + "Two limits are checked: the mass flux against the mist bound and the flux against the critical heat flux of a vertical thermosiphon.  "
      + "A line that is too narrow slows the loop until the all-liquid {@reynolds-number|Reynolds number} in the tubes is below the engine's turbulent threshold, "
      + "and the engine then stops by name.",
    formula: String.raw`\Delta P_\mathrm{leg} = \sum_k \Delta P_k`,
    where: [
      { sym: "\\Delta P_\\mathrm{leg}", means: "Pressure the liquid leg of the feed line delivers.", unit: "kPa" },
      { sym: "\\Delta P_k", means: "Each pressure loss or gain of the loop: two-phase static head, acceleration, friction in the boiling and heating zones, inlet line, return line.", unit: "kPa" },
    ],
    leadsTo: {
      tool: "flow-in-a-line",
      toolLabel: "Flow in a line",
      stepTitle: "Friction factor",
      body: "That chapter explains the friction loss of the lines and tubes that make up the loop's terms.",
    },
  },
  {
    n: 5,
    title: "Side by side, same duty",
    body: "The two flowsheets are equal key for key except the reboiler's design block, so the same column delivers the same duty to each route.  "
      + "The thermosiphon has the higher boiling coefficient and the higher overall coefficient and still needs more area: the lower part of its tube only heats the liquid, "
      + "at a much smaller coefficient, and the average falls.  The kettle needs a shell much wider than its bundle.  The cost of the two is the engine's cost of the "
      + "area: one purchase curve prices every shell-and-tube exchanger on the area alone, so the wider shell of the kettle is sized and printed but is not what is costed.  "
      + "The engine's own sentence says so, and the card quotes it.  Which is larger, and by how much, is the first question to answer before reading the table.",
  },
  {
    n: 6,
    title: "Less temperature difference, more",
    body: "The area varies inversely with the temperature difference.  Four recorded runs change one thing at a time on the same duty: a hotter steam, the shipped steam, "
      + "and the column at two higher pressures, which raise the pool's temperature and shrink the gap to the steam.  Every pressure also changes the column, so each row states "
      + "its own duty and the number of trays that weep.  With medium-pressure steam the kettle shrinks to a small bundle at a fraction of its critical flux and its cost is an "
      + "extrapolation of the cost curve, a warning the engine prints; the thermosiphon is stopped on its critical flux and the engine names a colder utility.  "
      + "Where the gap closes, the kettle grows steeply and the thermosiphon is stopped where the balance of its loop returns no root.  The two knobs of the live card move one at a time: the heating utility, and the column pressure inside the range in which no tray weeps.",
    leadsTo: {
      tool: "column-design",
      toolLabel: "Column design",
      stepTitle: "Column pressure and the condenser coolant",
      body: "That chapter weighs the pressure of the column against the temperature of the coolant.",
    },
  },
  {
    n: 7,
    title: "Under vacuum",
    body: "At low pressure the saturation line is steeper in kelvin per pascal, so the pressure of the liquid head moves the boiling temperature more, "
      + "and both reboilers are sized with different margins.  A recorded run at reduced pressure gives the kettle a larger shell against its bundle, and the "
      + "thermosiphon a higher exit vapor fraction, a higher fraction of its critical flux and of its mist bound.  Both are sized; what moved is the margin, and "
      + "the card lists the margins at the two pressures.",
    leadsTo: {
      tool: "vacuum-system",
      toolLabel: "The vacuum system of a column",
      stepTitle: "What is left to pump",
      body: "Air leaks into such a column and no condenser can hold it.  That chapter shows what takes it out.",
    },
  },
  {
    n: 8,
    title: "The condenser: where the vapor condenses and how much of it",
    defines: [
      { id: "film-condensation", name: "Film condensation",
        terms: ["film condensation", "condensate film"] },
    ],
    body: "Definition. Film condensation is condensation in which the condensate wets the surface and runs down it as a liquid film; the film is the resistance on the vapor side, and it thickens as it runs.  "
      + "The engine takes Nusselt's laminar film, on the outside of horizontal tubes in the shipped case, and ties its coefficient to the temperature drop across the film.  A {@total-condenser|total condenser} delivers all the distillate as a liquid; "
      + "a {@partial-condenser|partial condenser} leaves it as vapor and condenses only the reflux, so its duty and its area are smaller by about the {@latent-heat|latent heat} of the distillate; at the same reflux and distillate the reboiler duty is nearly unchanged, and the difference leaves the column with the vapor product.  The orientation of the tubes changes the film: "
      + "vertical tubes give a longer path for the condensate and a lower coefficient, and the film Reynolds number there rises above the bound at which the laminar film holds, a warning the engine prints with the result.  "
      + "Condensation inside horizontal tubes is a two-phase flow of another kind and the engine stops by name.  A colder coolant widens the temperature difference and shrinks the area; the coolant flow, the tube pressure drop and the bill rise.  A colder coolant is dearer for each unit of heat, and here the bill rises ten times for a smaller exchanger.  "
      + "The overhead is a mixture, and the engine says that its vapor-side resistance is not credited, so the design is not on the safe side.  The decanter is a third condenser type of the column, a split of the condensate into two liquids, taught with the {@azeotrope|azeotropic} chapters.  "
      + "It needs a cold liquid, and the last card shows what that asks of the condenser: a second exchanger, the subcooler, on a colder coolant.",
    leadsTo: {
      tool: "heat-between-two-streams",
      toolLabel: "Heat between two streams",
      stepTitle: "Industrial variants and the ones this family treats",
      body: "That chapter lists the film correlations by geometry, the condensing film among them.",
    },
  },
  {
    n: 9,
    title: "The decision, and what the engine leaves to the designer",
    body: "The tables of the card put the two reboilers and the condenser variants side by side with the engine's numbers, each row with the run it comes from.  A row of the table is an engine number; "
      + "a rule of practice appears only with a source that was read, and none is typed here.  Three types or duties are outside the engine's design route: a horizontal thermosiphon, a pumped loop and "
      + "a condensing film above the bound of the laminar film.  The Theory Guide lists the first two among the cases outside the engine's models and the engine's warning marks the last.  The choice for a given plant also rests on what the tables cannot hold: "
      + "the fouling of the stream, the height available, the control of the duty.  The page shows what the engine computes and leaves those to the designer.",
  },
];

export const RC_PROBLEMS: readonly { n: number; title: string; statement: string }[] = [
  { n: 1, title: "Why the thermosiphon's area is not the duty over one U",
    statement: "From the duty, the overall coefficient, the correction F and the log-mean difference of each reboiler's row, recover the engine's required area of the kettle.  Do the same for the thermosiphon with its boiling-zone coefficient and compare with the engine's required area.  What mean coefficient does the engine's area imply?" },
  { n: 2, title: "A narrower return line",
    statement: "Sum the six pressure terms of the shipped thermosiphon and compare with its liquid leg.  In the recorded run with the narrower return line, which of the six terms rose most?" },
  { n: 3, title: "Raise the pressure until the loop stops",
    statement: "On the recorded pressure scan, find the highest pressure at which the thermosiphon is still sized, and read the engine's sentence at the highest pressure of the chapter: which of its two possible reasons does the sentence name?" },
];

export const RC_QUIZ: readonly QuizQuestion[] = [
  { id: "u-vs-area", q: "On the same duty the thermosiphon has the higher overall coefficient and the larger area.  Why?", steps: [4, 5],
    options: ["Part of its tube only heats the liquid at a much smaller coefficient", "Its tubes are shorter so the area is counted twice", "The kettle's area is not printed", "The steam is colder"],
    correct: 0,
    feedback: "The average over the tube falls below the boiling zone's coefficient because the sensible zone is part of the same tube." },
  { id: "exit-fraction", q: "Is the exit vapor fraction of a thermosiphon declared by the designer or computed?", steps: [4],
    options: ["Computed: it follows from the circulation the loop sustains", "Declared in the design block", "Equal to the column's vapor fraction", "Always one"],
    correct: 0,
    feedback: "The engine finds the circulation from the pressure balance of the loop and the boiled flow follows from the duty." },
  { id: "mp-steam", q: "Which limit stops the thermosiphon when the heating steam is one level hotter?", steps: [3, 6],
    options: ["The critical heat flux of a vertical thermosiphon", "The mist bound", "The Reynolds number of the lines", "The weeping of the trays"],
    correct: 0,
    feedback: "The design flux exceeds the critical flux of the tube; the engine's sentence names a colder utility." },
  { id: "two-diameters", q: "What is the kettle's second shell diameter for?", steps: [3],
    options: ["For the vapor to leave the pool without carrying liquid", "To hold more tubes", "To raise the steam pressure", "To lower the cost"],
    correct: 0,
    feedback: "The kettle shell is sized for disengagement; the cost is the bundle's." },
  { id: "inside-tubes", q: "Which condensation does the engine stop by name?", steps: [8],
    options: ["Condensation inside horizontal tubes, a stratified or annular two-phase flow", "Condensation on the outside of horizontal tubes", "Condensation in vertical tubes", "A total condenser"],
    correct: 0,
    feedback: "Nusselt's film does not describe a two-phase flow inside a horizontal tube; the engine names the two arrangements it sizes." },
];

export const RC_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "recorded",
    title: "Recorded runs",
    body: "The shipped values are the stored results of the cases.  The variants (the steam level, the column pressure, the return line, the boiling law and the "
      + "condenser) are recorded native runs of the same two cases with one key changed, held in a table written by a script; the script stops if a run expected "
      + "to be sized is stopped.  The live card of step 6 runs the engine in the browser on the same two cases; its corners were run natively too.",
  },
  {
    id: "two-routes",
    title: "Two routes with numbers",
    body: "The engine designs a kettle and a vertical thermosiphon.  A horizontal thermosiphon, a pumped loop, internal reboilers and a flow instability study are left to the designer; "
      + "the Theory Guide lists them as outside the engine's models.",
  },
  {
    id: "declared",
    title: "Inputs the case declares",
    body: "The natural-convection term and the film of the condensing steam are declared by the case, not computed; the fouling allowances are inputs.  "
      + "The page marks each row that depends on them.",
  },
  {
    id: "cost",
    title: "What the cost reads",
    body: "One purchase curve prices a shell-and-tube exchanger on its area; a larger shell, a different loop or a different circulation does not change it.  "
      + "The cost of an area below the range of the curve is an extrapolation and the engine says so.",
  },
  {
    id: "arithmetic",
    title: "Arithmetic of the page",
    body: "The page forms ratios of two engine rows, the sum of the six pressure terms and a difference of two temperatures.  Nothing else is computed.",
  },
];
