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
  The chapter "How a column is designed: from ideal stages to hardware", as
  DATA (tool id `stages-to-hardware`; BACKLOG C755, design
  docs/design/c733-c755-column-design-chapters.md sections 4 and 10).

  THIS FILE HOLDS SLICES A1, A2a, A2b and A3: steps 1-12, the quiz (stagesToHardwareQuiz.ts) and the problems (StagesToHardwareTool.tsx).  Steps 11 and 12 (the
  catalogue height of a stage, the controlling film) carry NAMED SLOTS for what
  engine request R9 asks (absorption factor, equivalent height, liquid-film
  share: not in src); the two heuristic tables of the design note are in
  stagesToHardwareHeuristics.ts, from the pages read in
  docs/reviews/2026-12-21-c755-s0-sources.md; the tool is `live` since
  2026-12-21.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Prose carries no figure of
  a run: the tables of the tool read gui/src/case/stagesToHardwareTable.json
  (written from the goldens by bin/curate/c755_stages_table.py) and three
  live runs.  `design-and-rating` is homed in Step 4 of this chapter and
  `physical-and-chemical-absorption` in Step 10.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const STAGES_OPENING = "A column is not designed in one calculation.  It is designed in a sequence of decisions, "
  + "each of which asks for numbers the earlier one did not need, and each of which can be taken by the engine in "
  + "its own right.  The sequence starts with the stage model, which needs a count of stages, a feed stage, a "
  + "pressure and two specifications and nothing about iron; it goes on to a first estimate of the count, to a "
  + "diameter, to an efficiency that turns ideal stages into real trays, to packing in place of trays, and to the "
  + "request that the engine vary one declared number until a target is met.  One column, the cyclohexane and "
  + "n-heptane splitter at low pressure, is followed through the whole sequence, and every number on this page is "
  + "a number the engine printed for it.";

export const STAGES_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Unit by unit, and all stages at once",
    body: "A flowsheet is solved one unit at a time, in an order the engine works out: each unit takes the streams that "
      + "arrive, computes the streams that leave, and the next unit reads them.  When a stream returns to an earlier "
      + "unit the order has a loop, and the loop is cut at a {@tear-stream|tear stream}: the engine guesses the "
      + "stream, runs the units round, compares what returned with the guess and corrects the guess with "
      + "{@newton-method|Newton's method} on the tear variables, whose Jacobian it builds by finite differences "
      + "(see {@jacobian|Jacobian}).  Inside one of those units the column is solved differently: not stage by stage "
      + "from one end, but all stages together, as one set of equations whose unknowns are the temperature, the "
      + "compositions and the flows of every stage.  The example is a reactor, a column and a recycle: the log of one "
      + "run shows the units in order and the number of times the whole loop was evaluated, and inside each column "
      + "solve the iterations of the column's own method.",
    note: "The two iterations are different in kind.  The outer one is the flowsheet's, over streams; the inner one "
      + "is the column's, over stages.  A column that does not converge inside a loop stops the loop, and the log says "
      + "which of the two failed.",
    leadsTo: {
      tool: "tear-streams",
      toolLabel: "Tear streams",
      stepTitle: "Tear stream and the fixed-point problem",
      body: "The chapter on tear streams explains why a loop has to be cut and which stream to cut; this chapter only "
        + "reads the counts of one run.",
    },
  },
  {
    n: 2,
    title: "What the stage model asks for, and what it never asks",
    body: "The stage model of a column asks for few numbers: the number of stages, the stage that takes the feed, the "
      + "pressure, the type of condenser and two specifications from which the rest follows; the count of such "
      + "specifications is the {@degrees-of-freedom|degrees of freedom} of the column, and the feed is fixed by its own "
      + "{@stream-specification|stream specification}.  The block of the case is shown below as the case file holds it.  "
      + "It names no diameter, no tray, no weir and no packing, and the column runs without any of them: the stage "
      + "model is a model of equilibrium and balances, and the iron is a second model that reads its results.  The "
      + "second table shows the same column with the two blocks that describe hardware removed: it is solved at "
      + "{@equilibrium-stage|ideal stages}, with an efficiency of one, and the engine prints no diameter because none was asked.",
    note: "What the model never asks is as important as what it does.  The designer who is not thinking of a tray can "
      + "still obtain the duties and the profile; what the hardware adds is the next four steps.",
    leadsTo: {
      tool: "column-system",
      toolLabel: "The column as a system",
      stepTitle: "Degrees of freedom and the specifications",
      body: "The chapter on the column as a system counts the specifications and says which pairs are admissible.",
    },
  },
  {
    n: 3,
    title: "A stage count before any stage is solved",
    body: "Before the stage-by-stage solution a column can be estimated from the properties of the pair alone: the "
      + "{@fenske-equation|Fenske equation} gives the fewest stages at total reflux, the Underwood equations the least "
      + "reflux at which the separation is possible at all, with its {@composition-pinch|pinch} at the feed, and "
      + "a correlation of the two gives a count at the operating reflux.  The engine's shortcut column does this on "
      + "the products of the stage-by-stage column.  The table puts its three numbers beside the stages and the reflux "
      + "of the rigorous column, and shows what the rigorous solve at {@equilibrium-stage|ideal stages} adds: the actual {@purity|purity} of the "
      + "product at the stages and the reflux that were declared, and the duties.  The estimate sizes the problem; it "
      + "does not replace the solve, and where the two disagree the solve is the answer.",
    note: "The estimate is made on two key components.  A feed with more than two components that matter needs the "
      + "stage-by-stage column from the start.",
    leadsTo: {
      tool: "fug",
      toolLabel: "Shortcut column (Fenske-Underwood-Gilliland)",
      stepTitle: "Comparison with a stage-by-stage column",
      body: "The shortcut chapter compares its estimate with a stage-by-stage column on the same feed.",
    },
  },
  {
    n: 4,
    title: "A diameter before an efficiency",
    defines: [
      { id: "design-and-rating", name: "Design mode and rating mode", terms: ["design mode", "rating mode"] },
    ],
    body: "Design mode and rating mode are the two directions of one hardware calculation: in design mode the engine is "
      + "given a fraction of flooding and returns the diameter that holds the busiest stage at that fraction; in "
      + "rating mode the diameter is a number the designer declares and the engine returns how close to flooding "
      + "that diameter runs.  The diameter is the next hardware decision, and it comes before the efficiency because "
      + "the efficiency of a tray is computed from the vapour and liquid velocities on it, which need the area they "
      + "flow through.  The same column appears "
      + "in both: the cyclohexane splitter is rated at the diameter built, and the diameter its busiest section would "
      + "need is printed beside it; the ethanol column of the design chapter is designed, and its busiest stage "
      + "runs exactly at the fraction asked.  The two modes are one calculation read in two directions.",
    note: "The diameter printed for a rated column is the one a design would give, not a second opinion: when the "
      + "built diameter is larger than the required one, the flood approach is below the design fraction and the "
      + "difference is margin.",
    leadsTo: {
      tool: "column-design",
      toolLabel: "Design of a distillation column",
      stepTitle: "Column diameter from flooding",
      body: "The chapter on the design of a column derives the flood velocity and the diameter on the ethanol and "
        + "water column; this chapter shows the order of the decisions.",
    },
  },
  {
    n: 5,
    title: "From ideal stages to real trays",
    body: "A real tray does not reach equilibrium, and the stage model carries that as a Murphree efficiency.  It can "
      + "be given in two ways, and never in both.  Declared, it is one number for the whole column: the table shows "
      + "the cyclohexane splitter solved with one efficiency equal to the mean of the computed ones, and the purity it "
      + "gives beside the ideal and the computed ones.  Computed, it is a value for every tray from the tray's "
      + "geometry, its own vapour and liquid traffic and the transport properties of its phases; the traffic depends "
      + "on the profile and the profile on the efficiencies, so the column is solved again until the efficiencies "
      + "stop moving, and the number of passes of that outer loop is printed.  The computed efficiencies differ from "
      + "tray to tray, and one number in their place moves the product by a small amount: the table shows how small, "
      + "and why a design that must be right to the second decimal computes them.  Asking for both is rejected by "
      + "name, and the rejection is shown as the engine printed it.",
    note: "The three models of the point efficiency, and what a binary or a pseudo-binary of two keys means for them, "
      + "are in the chapter on the stage models; this chapter shows only what the computed efficiency adds to a "
      + "column and why it needs the diameter of Step 4.",
    leadsTo: {
      tool: "equilibrium-or-rate-based",
      toolLabel: "Equilibrium stages or rate-based model",
      stepTitle: "Point efficiency of a tray from the two film resistances",
      body: "The chapter on the stage models builds the point efficiency of a tray from the two film resistances.",
    },
  },
  {
    n: 6,
    title: "Packing instead of trays: a height and a diameter",
    formula: String.raw`Z = H_{OG}\,N_{OG}`,
    where: [
      { sym: "Z", means: "Height of the packed bed.", unit: "m" },
      { sym: "H_{OG}", means: "Height of an overall gas-phase transfer unit.", unit: "m" },
      { sym: "N_{OG}", means: "Number of overall gas-phase transfer units.", unit: "-" },
    ],
    body: "A packed bed asks for different numbers.  The tray count and the tray spacing do not exist here; the bed has a height "
      + "and a diameter, a packing record, and a number of segments into which the engine divides the height to "
      + "integrate the rate of transfer.  The result is not a number of trays but a height: the table shows a bed "
      + "of the engine's rate-based model and a packed absorber, with the block of each case as the file holds it, "
      + "the number of {@hetp|HETP} (the height that does the work of one theoretical stage) and the number of "
      + "theoretical stages the bed provides, and for the absorber the {@transfer-unit|transfer units} and their height.  The bed of "
      + "the column is at total reflux, so its stages are not those of the splitter of Step 2, and the page does "
      + "not set the two side by side as one separation.",
    note: "A packed bed is rated like a tray column: the diameter and the height are declared, and the engine "
      + "returns the approach to flooding and the pressure drop.  A design of the diameter of a bed from a pressure "
      + "drop or a flood fraction is not a block of the engine.",
    leadsTo: {
      tool: "equilibrium-or-rate-based",
      toolLabel: "Equilibrium stages or rate-based model",
      stepTitle: "Rate-based model of a packed segment",
      body: "The chapter on the stage models builds the rate-based segment that the bed is made of.",
    },
  },
  {
    n: 7,
    title: "Meeting a target: let the engine vary one number",
    body: "A purity is a result, and a specification is a number the designer fixes; when the designer wants a "
      + "purity the column must be re-solved for the reflux that gives it.  The engine does this with an outer "
      + "driver of the type design specification: the case declares the numbers the engine may vary, each within "
      + "bounds, and the targets it must reach, each with a {@convergence-criterion|tolerance}, and the engine solves for the first so that "
      + "the second hold.  The table shows the driver of the ethanol and water column of the design chapter, as "
      + "its file holds it, and the answer: the reflux ratio and the distillate rate that put both products on "
      + "specification, with the number of stages the case declares.  Releasing a declared number is the last "
      + "step of the sequence, and the numbers it releases are the same ones the earlier steps asked for: the "
      + "reflux of Step 3, the stage count of the case.",
    note: "One target for one released number; two for two.  A target that cannot be met within the bounds is "
      + "reported as such and the engine stops, rather than returning the nearest value.",
    leadsTo: {
      tool: "column-design",
      toolLabel: "Design of a distillation column",
      stepTitle: "Reflux ratio and number of stages",
      body: "The chapter on the design of a column draws the curve of reflux against stages that this driver "
        + "produces one point at a time.",
    },
  },
  {
    n: 8,
    title: "Trays, random packing or structured packing",
    body: "The same question, what must the separation pay in pressure for one theoretical stage, has three answers on three "
      + "devices, each from one run of the engine at total reflux.  A sieve-tray column returns its pressure drop and the "
      + "number of theoretical stages its trays provide; a bed returns the pressure drop per metre and the height that does "
      + "the work of one stage.  The table forms, for each device, the pressure drop per theoretical stage, which is the "
      + "product or the quotient of two numbers of one run, and prints beside it the loading of the device as that run "
      + "reports it: the approach to flooding of the trays, the approach of the structured bed to its flood pressure drop, "
      + "and the liquid load and the holdup of the two beds.  The three columns separate different mixtures at different "
      + "pressures, so the page compares the way each device answers, not one against another as a verdict.",
    note: "The table below the run's numbers sets, for each service, what the books read say, with section and page, "
      + "and the engine's number where one of these runs supplies it.  Where the books differ the table says so and "
      + "chooses no side; what no page read supports is shown struck.",
    leadsTo: {
      tool: "packing-correlations",
      toolLabel: "Packings",
      stepTitle: "What a packed bed asks of a correlation",
      body: "That chapter sets the hydraulic and mass-transfer correlations of the packings beside measured beds.",
    },
  },
  {
    n: 9,
    title: "Fast reaction or slow: area or liquid volume",
    body: "When a gas reacts with the liquid inside the film that carries it, the {@hatta-number|Hatta number} says whether "
      + "the reaction is fast enough to be finished in the film.  The table shows the carbon dioxide and sodium hydroxide "
      + "absorber: the engine reports the smallest and the largest Hatta number along the bed and the {@enhancement-factor|enhancement factor} "
      + "it applies at the same two places, and the page forms their quotient.  When the quotient is near one, the "
      + "enhancement is the film-limited value and what the device must buy is interfacial area.  The case beside it asks "
      + "for the slow regime, where the bulk liquid reacts and the volume of liquid counts; that case ends in the engine's "
      + "stop, and its own description is quoted.",
    note: "The stop is the engine's, not the page's: the slow regime belongs to a device with a large liquid volume.",
    leadsTo: {
      tool: "one-flux-many-units",
      toolLabel: "Mass-transfer coefficients",
      stepTitle: "Reaction in the liquid film",
      body: "That chapter derives the enhancement factor and the Hatta number.",
    },
  },
  {
    n: 10,
    title: "The absorber and its solvent",
    defines: [
      { id: "physical-and-chemical-absorption", name: "Physical and chemical absorption",
        terms: ["physical solvent", "chemical solvent", "physical absorption", "chemical absorption"] },
    ],
    body: "Absorption is physical when the solvent only dissolves the gas, so that the {@recovery|recovery} follows the solubility "
      + "at the pressure of the gas (a physical solvent), and chemical when the solvent reacts with it, so that the "
      + "reaction in the film adds to the rate (a chemical solvent).  Three absorbers of the shipped cases show what the choice of solvent and device changes in the numbers the engine "
      + "returns.  Carbon dioxide in water under pressure in a structured bed gives a recovery that rests on the physical "
      + "solubility at the declared gas pressure; carbon dioxide in a caustic solution at atmospheric pressure gives a "
      + "recovery that rests on the reaction in the film, in a shorter bed, with a pressure drop of the packing alone; "
      + "ammonia in water in a stage absorber gives a recovery that the stage model alone supplies.  The table prints, for "
      + "each, the recovery, the height or stage count the case declares and the gas pressure or the pressure drop the "
      + "case reports.  The table that follows sets out the choice among packed, tray, spray, bubble-column and venturi "
      + "devices, and among water, caustic and amine solvents, with the page of the book for every rule; only some rows "
      + "have an engine number, because spray, bubble-column and venturi contactors are not units of these cases.",
    leadsTo: {
      tool: "kremser",
      toolLabel: "Stagewise absorption and stripping",
      stepTitle: "Absorption factor and stripping factor",
      body: "That chapter gives the stage count of a stage absorber from the {@absorption-factor|absorption factor}.",
    },
  },
  {
    n: 11,
    title: "Why a catalogue height of a stage is not a constant",
    body: "A packing is sold with a height that does the work of one theoretical stage, and the number is tempting: "
      + "multiply the stage count by it and the bed is designed.  The height of a transfer unit is a property of the "
      + "packing, the flows and the solute; the height of a stage is that height times a factor that depends on how "
      + "the equilibrium line lies against the {@operating-line|operating line}, so it is equal to the height of a transfer unit only "
      + "when the two lines have the same slope.  The table shows two shipped beds of the same packing, carbon dioxide "
      + "and ammonia in water at two liquid loads: the engine reports the height of a transfer unit, the number of "
      + "transfer units and the liquid-to-gas ratio, and the page forms their product, which is the bed height.  The "
      + "absorption factor and the equivalent stage height of each bed are not printed by the engine yet; the rows "
      + "stay empty and are named, and the page forms neither.  The caustic absorber of Step 9 shows the other "
      + "limit: with the reaction in the film no count of ideal stages describes the bed.",
    note: "A named slot: the open engine request asks for the absorption factor and the equivalent height beside the "
      + "transfer coefficients.  Until it is built the page shows no number for them.",
    leadsTo: {
      tool: "transfer-unit",
      toolLabel: "Transfer units",
      stepTitle: "HETP and its relation to the height of a transfer unit",
      body: "That chapter derives the relation between the two heights.",
    },
  },
  {
    n: 12,
    title: "Which film holds the resistance",
    body: "In the {@two-film-model|two-film model} the resistance to transfer is the sum of that of the gas film and "
      + "that of the liquid film, each weighted by the slope of the equilibrium line.  When one film holds most of it, "
      + "the contactor is chosen to renew that film: a very soluble gas is controlled by the gas film and asks for a "
      + "device with much gas-side turbulence, a sparingly soluble gas by the liquid film and asks for liquid "
      + "surface and holdup.  The table sets the two beds of the previous step side by side: the same packing gives "
      + "a height of a transfer unit that differs by a factor between the solutes, which is the footprint of the "
      + "controlling film.  The share of the liquid film is not printed by the engine yet and is a named slot; the "
      + "page does not infer it from the heights, because the height of a transfer unit also moves with the flows.",
    note: "A named slot (the open engine request): the liquid-film share of the resistance.  The ratio of the two heights "
      + "is shown as the page's, with the liquid-to-gas ratios beside it, and is not read as a film share.",
    leadsTo: {
      tool: "one-flux-many-units",
      toolLabel: "Mass-transfer coefficients",
      stepTitle: "Overall coefficients",
      body: "That chapter derives the overall coefficient from the two films.",
    },
  },
];

export const STAGES_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "witness-not-validation",
    title: "The example column is a witness, not a validation",
    body: "The tray geometry and the liquid viscosity of the splitter come from a laboratory paper at total reflux; "
      + "the feed, the reflux and the distillate rate are assumptions of the case, chosen to put the vapour traffic "
      + "near that of the paper's run.  No measured column at finite reflux with these trays is in hand, so the "
      + "computed efficiencies are the engine's prediction and are not held to a measurement here.",
  },
  {
    id: "sieve-trays",
    title: "Sieve trays, one pass",
    body: "The hydraulics of the engine rate sieve trays with one pass.  Valve trays and trays with two passes are "
      + "read by the efficiency model but are rejected by the hydraulics, so a column of them gets no diameter from "
      + "this route.",
  },
  {
    id: "bed-at-total-reflux",
    title: "The packed bed of the column is at total reflux",
    body: "The rate-based bed of Step 6 is a bed at total reflux; a packed section in a column with a feed and a "
      + "finite reflux is not a unit of the engine.  Its stages are therefore not those of the splitter and no "
      + "comparison of the two is drawn.",
  },
  {
    id: "spec-on-trays",
    title: "The design specification is shown on a tray column",
    body: "Step 7 shows the driver on the ethanol and water column.  The same mechanism can release any declared "
      + "number of a case, a bed height among them; the page shows only the column that is shipped as a witness.",
  },
  {
    id: "copies-without-hardware",
    title: "The live copies lack a hardware block",
    body: "The three copies run live in Steps 2 and 5 remove the hydraulics block as well as the efficiency block, "
      + "so that the only difference to the shipped column is the efficiency.  Their duties and purities are "
      + "therefore not those of a column with its pressure drop.",
  },
  {
    id: "waiting",
    title: "What waits for the engine",
    body: "Steps 11 and 12 show an empty, named row for the absorption factor, the equivalent height and the liquid-film "
      + "share: the engine does not print them beside the transfer coefficients (engine request R9).",
  },
  {
    id: "table-sources",
    title: "What the two tables of rules rest on",
    body: "The rules of Steps 8 and 10 are paraphrases of pages read on 2026-12-21.  The pages of Kister are from a scan "
      + "read by character recognition; the edition of the older section on gas absorption of Perry is inferred, "
      + "the copy read being that section alone; the pages of Levenspiel are those of a later reprint; Danckwerts was not obtainable "
      + "and is not cited for any rule.  They are {@design-heuristic|rules of thumb} of those books, not results of the engine.",
  },
  {
    id: "page-arithmetic",
    title: "Arithmetic of the page",
    body: "The page computes only differences and ratios of two numbers the engine printed (a margin of diameter, "
      + "a change of purity); each is marked as the page's wherever it appears.",
  },
];
