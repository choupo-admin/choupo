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
  catalogue height of a stage, the controlling film) read the absorption factor,
  the equivalent height and the liquid film's share from the goldens; the two heuristic tables of the design note are in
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

export const STAGES_OPENING = "A column is not designed in one calculation. It is designed by a sequence of decisions, and each "
  + "one needs numbers that the earlier ones did not. First comes the stage model, which needs the "
  + "number of stages, the feed stage, the pressure and two specifications, and nothing about hardware. "
  + "Then come a first estimate of the number of stages, a diameter, a tray efficiency that turns ideal "
  + "stages into real trays, and packing in place of trays. Last, one input is varied until a target is "
  + "met. This chapter follows one column through the whole sequence: a splitter of cyclohexane and "
  + "n-heptane at low pressure. Its numbers are computed by Choupo.";

export const STAGES_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Unit by unit, and all stages at once",
    body: "A flowsheet is solved one unit at a time. Each unit takes the streams that arrive and computes "
      + "those that leave, and the next unit reads them. A recycle stream returns to an earlier unit and "
      + "closes a loop. The loop is cut at a {@tear-stream|tear stream}. Choupo guesses that stream, runs "
      + "the units round the loop, compares what came back with the guess and corrects it by "
      + "{@newton-method|Newton's method}, with a {@jacobian|Jacobian} from finite differences. Inside one "
      + "of these units the column is solved in another way. All its stages are solved together, as one set "
      + "of equations for the temperature, compositions and flows of every stage. The example is a reactor, "
      + "a column and a recycle. The log of the run shows the units in order, the number of times the loop "
      + "was evaluated and the iterations of each column solution.",
    note: "The two iterations are different. The outer one is over the streams of the flowsheet. The inner one "
      + "is over the stages of the column. A column that does not converge inside the loop stops the loop, "
      + "and the log says which of the two failed.",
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
    body: "The stage model of a column needs only a few numbers: the number of stages, the feed stage, the "
      + "pressure, the type of condenser and two specifications. The number of free specifications is the "
      + "{@degrees-of-freedom|degrees of freedom} of the column, and the feed is fixed by its own "
      + "{@stream-specification|stream specification}. The column block of the case file is shown below. It "
      + "names no diameter, tray, weir or packing, and the column runs without them. The stage model uses "
      + "only equilibrium and balances; the hardware is a second model that reads its results. The second "
      + "table shows the same column without the two hardware blocks. It is solved with "
      + "{@equilibrium-stage|ideal stages}, an efficiency of one, and no diameter is computed because none "
      + "was asked for.",
    note: "What the model does not ask for matters too. The designer can find the duties and the profiles "
      + "before choosing any tray. The hardware adds the next four steps.",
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
    body: "Before solving stage by stage, a column can be estimated from the properties of the pair alone. The "
      + "{@fenske-equation|Fenske equation} gives the minimum number of stages, at total reflux. The "
      + "Underwood equations give the minimum reflux, with a {@composition-pinch|pinch} at the feed. A "
      + "correlation combines the two into a number of stages at the operating reflux. Choupo's shortcut "
      + "column does this for the same products as the stage-by-stage column. The table puts these three "
      + "numbers beside the stages and reflux of the rigorous column. The rigorous solution with "
      + "{@equilibrium-stage|ideal stages} adds the actual {@purity|purity} of the product and the duties. "
      + "The estimate sizes the problem but does not replace the solution. Where they differ, the solution "
      + "is the answer.",
    note: "The estimate uses two key components. A feed with more than two important components needs the "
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
    body: "Design mode and rating mode are the two directions of one hardware calculation. In design mode a "
      + "fraction of flooding is given, and the answer is the diameter that keeps the busiest stage at that "
      + "fraction. In rating mode the designer gives the diameter, and the answer is how close to flooding "
      + "the column runs. The diameter is the next hardware decision. It comes before the efficiency, "
      + "because the efficiency of a tray depends on the vapor and liquid velocities, which depend on the "
      + "area. Both modes appear here. The cyclohexane splitter is rated at its built diameter, and the "
      + "diameter its busiest section would need is shown beside it. The ethanol column of the design "
      + "chapter is designed, and its busiest stage runs at the fraction asked. The two modes are the same "
      + "calculation read in two directions.",
    note: "The diameter a rated column needs is the one a design would give. When the built diameter is "
      + "larger, the column runs below the design fraction of flooding, and the difference is a margin.",
    leadsTo: {
      tool: "column-design",
      toolLabel: "Design of a distillation column",
      stepTitle: "Column diameter from flooding",
      body: "The chapter on column design derives the flooding velocity and the diameter for the ethanol and "
        + "water column. This chapter shows the order of the decisions.",
    },
  },
  {
    n: 5,
    title: "From ideal stages to real trays",
    body: "A real tray does not reach equilibrium. The stage model allows for this with a Murphree efficiency. "
      + "The efficiency can be given in one of two ways, never both. It can be declared, as one value for "
      + "the whole column. The table shows the cyclohexane splitter with one efficiency equal to the mean of "
      + "the computed values. Or it can be computed for every tray from the tray geometry, the vapor and "
      + "liquid flows and the properties of the phases. The flows depend on the profile and the profile "
      + "depends on the efficiencies, so the column is solved again until the efficiencies stop changing. "
      + "The number of passes is shown. The computed efficiencies differ from tray to tray. Using one value "
      + "instead changes the product by a small amount, and the table shows how much. A design that must be "
      + "right to the second decimal computes them. Giving both is rejected, and the message is shown.",
    note: "The chapter on stage models explains the three models of the point efficiency and how they treat a "
      + "binary or a pair of key components. Here only the effect of the computed efficiency on a column is "
      + "shown, and why it needs the diameter of Step 4.",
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
    body: "A packed bed needs different numbers. Instead of a tray count and a tray spacing, it has a height, a "
      + "diameter, a packing and a number of segments over which the rate of mass transfer is integrated. "
      + "The result is not a number of trays but a height. The table shows a packed column computed with a "
      + "rate-based model, and a packed absorber. It gives the {@hetp|HETP} (the height that does the work "
      + "of one theoretical stage) and the number of theoretical stages the bed provides. For the absorber "
      + "it gives the {@transfer-unit|transfer units} and their height. The column bed runs at total reflux, "
      + "so its stages are not those of the splitter in Step 2, and the two are not compared.",
    note: "A packed bed is rated like a tray column: the diameter and height are given, and the answer is the "
      + "approach to flooding and the pressure drop. Choupo does not yet size the diameter of a bed from a "
      + "pressure drop or a flooding fraction.",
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
    body: "A purity is a result of a calculation, and a specification is a number the designer fixes. To get a "
      + "chosen purity the column must be solved again for the reflux that gives it. Choupo does this with a "
      + "design specification. The case names the inputs that may be varied, each within bounds, and the "
      + "targets to be met, each with a {@convergence-criterion|tolerance}. Choupo then finds the inputs "
      + "that meet the targets. The table shows this for the ethanol and water column of the design chapter. "
      + "The answer is the reflux ratio and distillate rate that put both products on specification, with "
      + "the number of stages of the case. Varying a declared number is the last step of the sequence, and "
      + "the numbers varied are those of earlier steps: the reflux of Step 3 and the number of stages.",
    note: "Each varied input needs one target, and two inputs need two. If a target cannot be met within the "
      + "bounds, Choupo says so and stops; it does not return the nearest value.",
    leadsTo: {
      tool: "column-design",
      toolLabel: "Design of a distillation column",
      stepTitle: "Reflux ratio and number of stages",
      body: "The chapter on column design draws the curve of reflux against number of stages that this method "
        + "gives, one point at a time.",
    },
  },
  {
    n: 8,
    title: "Trays, random packing or structured packing",
    body: "What pressure drop does one theoretical stage cost? Three devices give three answers, each from one "
      + "calculation at total reflux. A sieve-tray column gives its pressure drop and the number of "
      + "theoretical stages of its trays. A packed bed gives the pressure drop per meter and the height of "
      + "one stage. The table forms the pressure drop per theoretical stage for each. It also shows how "
      + "loaded each device is: the approach to flooding of the trays, the approach of the structured bed to "
      + "its flooding pressure drop, and the liquid load and holdup of the two beds. The three devices "
      + "separate different mixtures at different pressures, so compare how each behaves, not which is best.",
    note: "The next table gives, for each service, what the reference books say, with section and page, and "
      + "the computed number where one exists. Where the books disagree, the table says so and takes no "
      + "side.",
    leadsTo: {
      tool: "packing-correlations",
      toolLabel: "Packings",
      stepTitle: "What a packed bed asks of a correlation",
      body: "That chapter compares the hydraulic and mass-transfer correlations for packings with measured beds.",
    },
  },
  {
    n: 9,
    title: "Fast reaction or slow: area or liquid volume",
    body: "When a gas reacts with the liquid inside the film around it, the {@hatta-number|Hatta number} tells "
      + "whether the reaction is fast enough to finish in the film. The table shows the absorption of carbon "
      + "dioxide in sodium hydroxide. It gives the smallest and largest Hatta number along the bed, the "
      + "{@enhancement-factor|enhancement factor} at the same places, and their ratio. When the ratio is "
      + "near one, the enhancement is that of a reaction finished in the film, and the device must provide "
      + "interfacial area. The case beside it asks for the slow regime, where the bulk liquid reacts and the "
      + "liquid volume matters. That case does not run, and its description is quoted. "
      + "The chapter on {@reactive-absorption|reactive absorption} works out both numbers by hand.",
    note: "The slow regime needs a device with a large liquid volume. A packed bed holds little liquid. The "
      + "engine's packed absorber can follow a slow reaction in that liquid, film and bulk together, and the chapter on "
      + "reactive absorption shows one with an illustrative constant.",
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
    body: "In physical absorption the solvent only dissolves the gas, so the {@recovery|recovery} follows the solubility at the gas pressure. In chemical absorption the solvent reacts with the gas, and the "
      + "reaction in the film speeds up the transfer. Three absorbers show what the solvent and the device "
      + "change. Carbon dioxide in water under pressure in a structured bed recovers what physical "
      + "solubility allows at that pressure. Carbon dioxide in caustic solution at atmospheric pressure "
      + "recovers through the reaction in the film, in a shorter bed. Ammonia in water in a stage absorber "
      + "needs only the stage model. The table gives the recovery, the height or number of stages and the "
      + "gas pressure or pressure drop of each. The next table compares packed, tray, spray, bubble-column "
      + "and venturi devices, and water, caustic and amine solvents, with a book and page for every rule. "
      + "The computed numbers cover packed and tray devices only; the rows for spray, bubble-column and venturi contactors rest on the books.",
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
    body: "A packing is sold with a height that does the work of one theoretical stage. It is tempting to "
      + "multiply the number of stages by it and call the bed designed. The height of a transfer unit "
      + "depends on the packing, the flows and the solute. The height of a stage is that height times a "
      + "factor that depends on how the equilibrium line compares with the {@operating-line|operating line}. "
      + "The two are equal only when the two lines have the same slope. The table shows two beds of the same "
      + "packing, carbon dioxide and ammonia in water at two liquid loads. It gives the height of a transfer "
      + "unit, the number of transfer units and the liquid-to-gas ratio. Their product is the bed height. "
      + "The {@absorption-factor|absorption factor} of both beds is above one: a stage is then taller than a "
      + "transfer unit, and the more so for ammonia, whose two lines are further from parallel. The caustic absorber of Step 9 shows the other limit: with reaction in the film, ideal "
      + "stages cannot describe the bed.",
    note: "The two lines are not straight in these beds. The stages are counted slice by slice along the bed, "
      + "and the absorption factor in the table is a mean.",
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
    body: "In the {@two-film-model|two-film model} the resistance to mass transfer is that of the gas film "
      + "plus that of the liquid film, each weighted by the slope of the equilibrium line. When one film "
      + "dominates, the contactor is chosen to renew that film. A very soluble gas is controlled by the gas "
      + "film and needs much turbulence on the gas side. A sparingly soluble gas is controlled by the liquid "
      + "film and needs liquid surface and holdup. The table compares the two beds of the previous step. The "
      + "same packing gives different heights of a transfer unit for the two solutes, a sign of the "
      + "controlling film. The last two rows give the share of the liquid film itself: most of the "
      + "resistance for carbon dioxide, a small part of it for ammonia. It cannot be found from the two "
      + "heights, because the height of a transfer unit also changes with the flows.",
    note: "The ratio of the two heights is not the share of the liquid film. Each share is that of one bed.",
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
    title: "The example column is an illustration, not a validation",
    body: "The tray geometry and liquid viscosity of the splitter come from a laboratory paper at total "
      + "reflux. The feed, reflux and distillate rate are assumed, and chosen to give a vapor flow close to "
      + "that of the paper. No measurements at finite reflux with these trays are available, so the computed "
      + "efficiencies are predictions that have not been checked against experiment.",
  },
  {
    id: "sieve-trays",
    title: "Sieve trays, one pass",
    body: "Only sieve trays with one pass are rated. The efficiency model reads valve trays and two-pass "
      + "trays, but the hydraulic calculation rejects them, so they get no diameter.",
  },
  {
    id: "bed-at-total-reflux",
    title: "The packed bed of the column is at total reflux",
    body: "The rate-based bed of Step 6 runs at total reflux. The engine also solves such a bed with a feed and a finite reflux, for a binary (tutorial ratebased07_feed_products_benzene_toluene); this chapter does not use it. The stages of Step 6 are therefore not compared with those of the splitter.",
  },
  {
    id: "spec-on-trays",
    title: "The design specification is shown on a tray column",
    body: "Step 7 shows this on the ethanol and water column. The same method can vary any declared number of "
      + "a case, such as a bed height.",
  },
  {
    id: "copies-without-hardware",
    title: "The live copies lack a hardware block",
    body: "The copies run in Steps 2 and 5 drop the tray hydraulics as well as the efficiency, so only the "
      + "efficiency differs from the original column. Their duties and purities do not include the pressure "
      + "drop.",
  },
  {
    id: "table-sources",
    title: "What the two tables of rules rest on",
    body: "The rules of Steps 8 and 10 are paraphrased from the books named beside them, read on 2026-12-21. "
      + "The pages of Kister come from a scanned copy, the edition of Perry's section on gas absorption is "
      + "inferred, and the pages of Levenspiel are those of a later reprint. These are "
      + "{@design-heuristic|rules of thumb} from those books, not computed results.",
  },
  {
    id: "page-arithmetic",
    title: "Calculations made on this page",
    body: "Only differences and ratios of two computed numbers are worked out on this page, such as a margin "
      + "of diameter or a change of purity. Each is marked where it appears.",
  },
];
