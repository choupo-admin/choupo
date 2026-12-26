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
  Two phases in counter-current contact, the chapter, as DATA (tool id
  `phase-contact`, the FIRST chapter of the Absorption and extraction
  family; BACKLOG C674, the owner's criterion of 2026-12-10).

  WHY THIS IS THE DOOR.  The family opened on a calculation, the absorption
  factor and the Kremser equation, or on the transfer unit: a method for one
  variant (a gas and a liquid, ideal stages, a straight equilibrium line).
  This chapter starts at the SYSTEM: two phases that do not mix, flowing in
  opposite directions, one solute passing from one to the other.  The
  balances written here hold for absorption, stripping and liquid-liquid
  extraction, in trays or in packing, and the later chapters of the family
  are the methods that apply them.

  THE FORM IS A HANDBOOK CHAPTER (lessonDocument.tsx, `form: "handbook"`):
  one section per quantity, titled by it.  The problems are open problems on
  new states with the worked solution apart from the statement; the chapter
  carries no multiple-choice quiz.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  The worked example is a
  live run of steady/absorption/absorber01_NH3_water, read by
  phaseContactFacts.ts.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

/** The opening paragraph: the chapter's summary. */
export const CONTACT_OPENING = "Absorption, stripping and liquid-liquid extraction are one operation: two phases "
  + "that do not mix flow in opposite directions through the same equipment, and a solute passes from one phase "
  + "to the other.  The solute and the solute-free flow of each phase are conserved, so the solute taken from "
  + "the feed phase appears in the solvent phase, and the compositions of the two streams that meet at any "
  + "plane of the equipment lie on a straight line, the operating line.  The equilibrium between the phases is "
  + "a second line, and the distance between the two is the driving force of the transfer.  The solvent flow "
  + "has a lower limit, reached when the two lines touch.  Gas and liquid, trays and packing, physical "
  + "dissolution and chemical reaction in the liquid change the equilibrium line and the way the height or "
  + "the number of stages is found; they leave these balances as they are.";

export const CONTACT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The system and the solute balance",
    defines: [
      { id: "mole-ratio", name: "Mole ratio", terms: ["mole ratios", "solute mole ratio"] },
    ],
    body: "Two phases enter the equipment at opposite ends.  The feed phase carries the solute to be removed; "
      + "the solvent phase takes it up.  In absorption the feed phase is a gas and the solvent a liquid; in "
      + "stripping, or desorption, the feed phase is a liquid and the solvent a gas; in liquid-liquid "
      + "extraction both are liquids, the feed and the extraction solvent.  The phases are taken to be "
      + "immiscible: the carrier of the feed phase does not enter the solvent phase, and the solvent does not "
      + "enter the feed phase.  The flow of each phase freed of solute is then the same at both ends, and the "
      + "solute is the only quantity that changes.  Composition is therefore written as a solute mole ratio, moles of "
      + "solute per mole of solute-free phase, \\(Y\\) in the feed phase and \\(X\\) in the solvent phase; a "
      + "mole fraction would refer to a total flow that changes along the equipment.  The balance on the "
      + "whole equipment, between its two ends, states that the solute lost by the feed phase is the solute "
      + "gained by the solvent phase.  It holds for every variant of the operation, because it uses only "
      + "conservation of the solute and of the two carriers.",
    formula: String.raw`F_\mathrm{s}\,(Y_\mathrm{in} - Y_\mathrm{out}) = S_\mathrm{s}\,(X_\mathrm{out} - X_\mathrm{in})`,
    derivation: [
      { step: "A ratio relates to a mole fraction by the following relations, the mole fraction \\(y\\) or "
        + "\\(x\\) being that of the solute in the phase.",
        eq: String.raw`Y = \frac{y}{1-y}, \qquad X = \frac{x}{1-x}` },
      { step: "The solute enters with the feed phase and with the solvent phase, and leaves with both.",
        eq: String.raw`F_\mathrm{s}\,Y_\mathrm{in} + S_\mathrm{s}\,X_\mathrm{in} = F_\mathrm{s}\,Y_\mathrm{out} + S_\mathrm{s}\,X_\mathrm{out}` },
    ],
    where: [
      { sym: "F_\\mathrm{s}", means: "Flow of the feed phase freed of solute: dry gas in absorption, solute-free liquid in stripping and extraction.", unit: "kmol/h" },
      { sym: "S_\\mathrm{s}", means: "Flow of the solvent phase freed of solute.", unit: "kmol/h" },
      { sym: "Y", means: "Solute ratio in the feed phase.", unit: "kmol solute / kmol solute-free phase" },
      { sym: "X", means: "Solute ratio in the solvent phase.", unit: "kmol solute / kmol solute-free phase" },
      { sym: "y", means: "Mole fraction of the solute in the feed phase.", unit: "-" },
      { sym: "x", means: "Mole fraction of the solute in the solvent phase.", unit: "-" },
      { sym: "Y_\\mathrm{in}", means: "Solute ratio of the feed phase entering the equipment.", unit: "kmol/kmol" },
      { sym: "Y_\\mathrm{out}", means: "Solute ratio of the feed phase leaving.", unit: "kmol/kmol" },
      { sym: "X_\\mathrm{in}", means: "Solute ratio of the solvent phase entering.", unit: "kmol/kmol" },
      { sym: "X_\\mathrm{out}", means: "Solute ratio of the solvent phase leaving.", unit: "kmol/kmol" },
    ],
    note: "The {@recovery|recovery} of the solute is \\(1 - Y_\\mathrm{out}/Y_\\mathrm{in}\\).  Mass ratios serve in place of "
      + "mole ratios where the flows are in mass, as in extraction; the relations are unchanged.  Where the "
      + "carrier dissolves appreciably in the solvent, or the solvent evaporates into the gas, the "
      + "solute-free flows are not constant along the equipment and the ratios no longer give a straight "
      + "operating line; the section Variants gives the treatment.",
  },
  {
    n: 2,
    title: "Operating line",
    defines: [
      { id: "operating-line", name: "Operating line",
        terms: ["operating line"] },
    ],
    body: "The balance of the first section can be written for any part of the equipment, taken from one end "
      + "to a plane between two stages or two heights.  At that plane the feed phase carries the ratio "
      + "\\(Y\\) and the solvent phase the ratio \\(X\\), and the part chosen contains the end at which the "
      + "solvent enters and the feed phase leaves.  The solute balance on that part ties \\(Y\\) to \\(X\\) "
      + "by a straight line of slope \\(S_\\mathrm{s}/F_\\mathrm{s}\\), through the two end points "
      + "\\((X_\\mathrm{in}, Y_\\mathrm{out})\\) and \\((X_\\mathrm{out}, Y_\\mathrm{in})\\).  This is the "
      + "operating line.  It is a balance and carries no property of the substances: it is the same for "
      + "every system run at those flows.  When the solute goes from the feed phase to the solvent phase, "
      + "the operating line lies on the side of the equilibrium line where the feed phase is richer than "
      + "the equilibrium requires, and the whole operation depends on keeping it there.  In stripping the "
      + "solute goes the other way and the operating line lies on the opposite side.",
    formula: String.raw`F_\mathrm{s}\,(Y - Y_\mathrm{out}) = S_\mathrm{s}\,(X - X_\mathrm{in})`,
    note: "A balance on the other part of the equipment, the one holding the other end, gives the same line, "
      + "because the two parts together are the whole equipment of the first section.",
  },
  {
    n: 3,
    title: "Equilibrium line",
    body: "At a stage where the two phases have been in contact long enough to reach equilibrium, the two "
      + "compositions are related by a property of the system, not by a balance.  The relation is written "
      + "\\(Y^{*} = f(X)\\).  For a dilute solute it is a straight line in mole fractions, \\(y = Kx\\): "
      + "for a gas and a liquid \\(K\\) follows from {@henry-law|Henry's constant} divided by the total pressure, and for "
      + "two liquids \\(K\\) is the distribution coefficient.  The same line in the ratios is a curve.  "
      + "\\(K\\) depends on temperature, and the heat of dissolution of the solute makes the temperature "
      + "change along the equipment, so that in an absorber of a strongly soluble gas there is a different "
      + "equilibrium line at each stage.  Every variant of the operation has its own equilibrium line and "
      + "the same operating line.",
    formula: String.raw`y = K\,x, \qquad Y^{*} = \frac{K\,X}{1 + (1-K)\,X}`,
    where: [
      { sym: "K", means: "Equilibrium ratio of the solute between the feed phase and the solvent phase, in mole fractions.", unit: "-" },
      { sym: "Y^{*}", means: "Solute ratio of the feed phase in equilibrium with a solvent phase of ratio \\(X\\).", unit: "kmol/kmol" },
    ],
    note: "The second form follows from the first by substituting the mole fractions by their ratios.  "
      + "For \\(K\\) = 1 it is \\(Y^{*} = X\\).",
  },
  {
    n: 4,
    title: "Minimum solvent ratio",
    body: "For given feed-phase flow, inlet composition and recovery, the solvent flow sets the slope of the "
      + "operating line.  A smaller flow gives a smaller slope and a richer solvent leaving; the line cannot "
      + "go beyond the point at which the solvent leaving is in equilibrium with the feed entering, "
      + "\\(X^{*}_\\mathrm{out}\\).  At that flow the operating line touches the equilibrium line, the "
      + "{@driving-force|driving force} vanishes there and the equipment would have to be of infinite height or have an "
      + "infinite number of stages.  This flow is the minimum.  Where the equilibrium line is straight, or "
      + "bends away from the operating line, the contact is at the end where the feed phase enters; where it "
      + "bends toward the operating line, the line touches it at an interior point, and the minimum is found "
      + "from the tangent.  The solvent flow of a real design is a multiple of the minimum, chosen by the "
      + "balance between the cost of solvent and its recovery and the cost of the equipment.",
    formula: String.raw`\left(\frac{S_\mathrm{s}}{F_\mathrm{s}}\right)_{\min} = \frac{Y_\mathrm{in} - Y_\mathrm{out}}{X^{*}_\mathrm{out} - X_\mathrm{in}}, \qquad Y^{*}(X^{*}_\mathrm{out}) = Y_\mathrm{in}`,
    where: [
      { sym: "X^{*}_\\mathrm{out}", means: "Solute ratio of the solvent phase in equilibrium with the feed phase entering.", unit: "kmol/kmol" },
    ],
    note: "For a straight equilibrium line \\(y = Kx\\) with the compositions in mole fractions, "
      + "\\(X^{*}_\\mathrm{out} = Y_\\mathrm{in}/\\bigl(K - (1-K)\\,Y_\\mathrm{in}\\bigr)\\).",
  },
  {
    n: 5,
    title: "Driving force",
    body: "The solute passes from one phase to the other at a rate proportional to the distance of the "
      + "feed phase from equilibrium with the solvent phase beside it.  At a plane of the equipment that "
      + "distance is the vertical separation of the operating line from the equilibrium line, "
      + "\\(Y - Y^{*}(X)\\).  The transfer area or the height needed for a given recovery is large where the "
      + "driving force is small and small where it is large.  Two values describe the equipment as a "
      + "whole: the driving force at the end where the solvent enters, and at the end where the feed enters.  "
      + "A solute whose heat of dissolution warms the solvent phase raises \\(Y^{*}\\) and shrinks the "
      + "driving force at the end where the solvent leaves.  The height of the equipment follows "
      + "from integrating the reciprocal of this driving force, which is the subject of the chapters "
      + "Stages and Height of this family.",
    formula: String.raw`\Delta_\mathrm{in} = Y_\mathrm{out} - Y^{*}(X_\mathrm{in}), \qquad \Delta_\mathrm{out} = Y_\mathrm{in} - Y^{*}(X_\mathrm{out})`,
    where: [
      { sym: "\\Delta_\\mathrm{in}", means: "Driving force at the end where the solvent enters, in feed-phase ratio.", unit: "kmol/kmol" },
      { sym: "\\Delta_\\mathrm{out}", means: "Driving force at the end where the solvent leaves.", unit: "kmol/kmol" },
    ],
    note: "The forms above are written for the transfer of solute from the feed phase to the solvent phase; "
      + "for a transfer the other way round the sign of each is reversed.",
  },
  {
    n: 6,
    title: "Variants and the chapters that treat them",
    body: "The balances of the sections above do not depend on the variant.  What changes is the equilibrium "
      + "line, the way the contact is made and the computation that turns the lines into a size.  In "
      + "{@physical-and-chemical-absorption|physical absorption} the solute dissolves and the equilibrium is Henry's law.  In chemical absorption "
      + "the solute reacts in the liquid, the dissolved solute is held as a product, the equilibrium line "
      + "lies far below that of physical dissolution, and the rate is raised by an {@enhancement-factor|enhancement factor}.  "
      + "Stripping is the same system with the transfer reversed.  Liquid-liquid extraction replaces the "
      + "gas by a second liquid; the two liquids are partly miscible in general and the equilibrium is read "
      + "from a ternary diagram, with the straight lines of this chapter holding for the dilute solute and "
      + "immiscible solvents only.  The contact is made on plates, where each plate is one stage and the "
      + "design counts stages, or in packing, where the contact is continuous and the design gives a height; "
      + "extraction also runs in {@mixer-settler|mixer-settlers}, a stage being a mixer followed by a decanter.  The table sets "
      + "the variants against what each changes and the chapter of the family that applies it.",
    note: "Concentrated solutions, a carrier that dissolves in the solvent, and operation with a large "
      + "temperature change require the stage-by-stage balances of the engine's absorber, which the next "
      + "chapter compares with the Kremser equation.",
    leadsTo: {
      tool: "kremser",
      toolLabel: "Stages",
      stepTitle: "Absorption factor and stripping factor",
      body: "The chapter Stages takes the lines of this chapter for a straight equilibrium line and "
        + "counts the {@equilibrium-stage|ideal stages} of the absorber and stripper with the Kremser equation.",
    },
  },
  {
    n: 7,
    title: "Example: scrubbing ammonia out of nitrogen",
    body: "The system of the chapter is an engine case: a gas of ammonia and nitrogen enters the bottom of a "
      + "counter-current column and water enters the top.  The engine solves six ideal stages with the energy "
      + "balance coupled.  The first table is that run: the streams, the two solute-free flows and the ratios "
      + "that follow from them, and the balance of the first section, closed on the engine's own numbers.  "
      + "The second table takes the engine's stage-by-stage compositions and checks, plane by plane, the "
      + "operating line of the second section.  The third gives the equilibrium relation stage by stage, the "
      + "driving force at the two ends and the minimum solvent flow computed from the engine's equilibrium "
      + "ratio at the feed temperature.",
  },
];

export const CONTACT_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "immiscible-phases",
    title: "Immiscible phases and constant solute-free flows",
    body: "The ratios and the straight operating line assume that the carrier of each phase stays in its "
      + "phase.  Where water evaporates into the gas, or the gas dissolves in a large liquid flow, the "
      + "solute-free flows change along the equipment and the balances are written on the total flows, "
      + "with a curved operating line in the ratios.",
  },
  {
    id: "stage-ideal",
    title: "The equilibrium line is for ideal stages",
    body: "The engine's stage compositions are those of ideal stages, in which the two streams leaving a "
      + "stage are in equilibrium.  A real plate or a height of packing approaches this with an efficiency "
      + "or an {@hetp|HETP}, the subjects of the chapters Stages and Height.",
  },
  {
    id: "engine-energy",
    title: "The energy balance of the engine's absorber",
    body: "The engine solves the temperature of each stage with a lumped heat capacity.  The chapter reads "
      + "the stage temperatures and the ratios they give; the heat balance is the engine's and is not "
      + "restated on the page.",
  },
  {
    id: "minimum-isothermal",
    title: "The minimum solvent flow of the example",
    body: "The minimum of the example uses the equilibrium ratio at the feed temperature and a straight "
      + "equilibrium line.  In the engine's column the heat of dissolution raises the temperature and the "
      + "equilibrium ratio along it, so the column needs more solvent than this minimum to reach the same "
      + "recovery.",
  },
  {
    id: "variant-table",
    title: "The table of variants",
    body: "The division of the variants follows the usual division of the texts in the list below, which "
      + "were verified as editions and sections only; the placing of the engine's units and cases in the "
      + "table is the page's.",
  },
];

// ---- the problems: new states, the worked solution apart from the statement ----

/** The data of the four problems.  Each solution is computed from these
 *  numbers by phaseContactFacts.ts. */
export const CONTACT_PROBLEM = {
  /** problem 1: gas scrubbed with water; kmol/h, mole fractions */
  gas: 1000, yIn: 0.05, recovery: 0.95, water: 1200,
  /** problem 2: the equilibrium ratio of the same system, and the operating multiple */
  K: 0.8, multiple: 1.5,
  /** problem 3: stripping of a liquid with air; kmol/h, mole fractions, K, air multiple of the minimum */
  liquid: 200, xIn: 0.005, xOut: 0.0005, Kstrip: 20, airMultiple: 1.5,
  /** problem 4: extraction, mass basis; kg/h, mass fraction, removal, distribution, solvent multiple */
  feed: 1000, wIn: 0.04, removal: 0.90, m: 3.0, solventMultiple: 1.5,
} as const;

export interface ContactProblem { n: number; title: string; statement: string }

const B = CONTACT_PROBLEM;
const pc = (v: number): string => String(Number((v * 100).toPrecision(6)));
export const CONTACT_PROBLEMS: readonly ContactProblem[] = [
  {
    n: 1, title: "Solute balance of a scrubber",
    statement: `A gas of ${B.gas} kmol/h containing ${pc(B.yIn)} % acetone by mole in air is scrubbed in `
      + `counter-current with ${B.water} kmol/h of pure water, so that ${pc(B.recovery)} % of the acetone is `
      + "removed.  Calculate the flow of dry air, the acetone ratio at the two ends of the gas, the acetone "
      + "ratio and the mole fraction of the liquid leaving, and the flows of the gas and the liquid leaving.",
  },
  {
    n: 2, title: "Minimum water flow",
    statement: `The system of Problem 1 has the equilibrium relation y = ${B.K} x in mole fractions at the `
      + "temperature of operation.  Calculate the minimum water flow for the same recovery, the water flow "
      + `at ${B.multiple} times the minimum, and the acetone ratio of the liquid leaving at that flow.`,
  },
  {
    n: 3, title: "Stripping of a liquid",
    statement: `A liquid of ${B.liquid} kmol/h contains ${pc(B.xIn)} % of a volatile solute by mole.  It is `
      + `stripped in counter-current with air free of solute to ${pc(B.xOut)} %.  The equilibrium relation `
      + `is y = ${B.Kstrip} x.  Calculate the solute-free liquid flow, the solute removed, the minimum air `
      + `flow, and, at ${B.airMultiple} times the minimum, the mole fraction of solute in the air leaving.`,
  },
  {
    n: 4, title: "Extraction of a dilute solute",
    statement: `An aqueous feed of ${B.feed} kg/h holds ${pc(B.wIn)} % by mass of a solute.  A solvent that `
      + "does not mix with water extracts it in counter-current, and the solute is distributed at "
      + `equilibrium so that its mass ratio in the solvent phase is ${B.m} times its mass ratio in the water, `
      + `at all concentrations of the problem.  ${pc(B.removal)} % of the solute is to be removed.  `
      + `Calculate the minimum solvent flow, the extract and the raffinate flows at ${B.solventMultiple} times `
      + "the minimum, and the mass fraction of solute in the extract.",
  },
];
