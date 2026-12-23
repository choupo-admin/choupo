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
  The chapter "Phases in contact", as DATA (tool id `phases-in-contact`, the
  entry chapter of the sub-branch "Phase equilibrium" of Thermodynamics;
  BACKLOG C747, design docs/design/c747-entry-chapters.md P4, with the move M4).

  THE TASK, in one sentence: say what two phases that touch share, how many
  variables are then free, and read on the first bubble and the last drop of an
  ideal binary the partial pressure, the K-value, the bubble point, the dew
  point and the tie line that follow.

  The chapter FOUNDS six concepts: the phase rule, the partial pressure, the
  K-value, the bubble point, the dew point and the tie line.  The last three
  moved here from the flash chapter of Distillation (M4).  It LINKS, and does
  not redo, the criterion of equilibrium of a liquid and its vapour (the step
  "The system and the criterion of equilibrium" of the chapter on liquid
  mixtures), the chemical potential and the fugacity.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Two live runs stand under
  it, read by phasesInContactFacts.ts: water at 450 K (the runs of the Gibbs
  chapter), the first bubble and the last drop of a 50/50 benzene/toluene
  liquid (props/thermo/flashSpec04_benzene_toluene_bubble_dew), which is
  the feed and the pressure of the first distillation tutorial (column01).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const PHASES_OPENING = "Where a liquid and its vapour touch, molecules cross the surface both ways, and at equilibrium "
  + "the crossings balance: nothing observable changes with time.  What the two phases then share is a short list: the "
  + "temperature, the pressure and, component by component, the chemical potential.  Three things follow from that list "
  + "alone, with no model of the liquid: the number of variables that can still be chosen, the way a component's share "
  + "of the pressure is read, and the ratio in which each component divides between the phases.  The chapter reads them "
  + "on one liquid of benzene and toluene, the feed of the first distillation tutorial: the temperature at which the "
  + "first bubble of vapour appears, the temperature at which the last drop of liquid disappears, and the state between.";

export const PHASES_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Two phases in one closed vessel",
    body: "Put a liquid and a vapour of the same components in a closed vessel held at one temperature and one pressure, "
      + "and wait.  What can be measured settles: the amounts of each phase, and the composition of each.  The state is "
      + "called equilibrium when it no longer changes by itself and nothing is being supplied from outside.  Each phase is "
      + "a system of its own with its own amounts of each component, so the vessel holds as many compositions as it holds "
      + "phases; what the two compositions have to do with each other is the question of the chapter.  The answer comes "
      + "from one statement: at fixed temperature and pressure the closed vessel settles where its {@gibbs-energy|Gibbs energy} is smallest, "
      + "and moving a small amount of one component from one phase to the other cannot lower it.  That statement is the "
      + "condition of equilibrium of the next section; it is written with the {@chemical-potential|chemical potential} of "
      + "each component, the change of the Gibbs energy per mole of that component added to a phase.",
    note: "A vapour and a liquid of one component are the simplest case, read on water in the next section; "
      + "the same statements hold for a mixture of any number of components and for any pair of phases, solid or liquid or vapour.",
  },
  {
    n: 2,
    title: "What the two phases share",
    body: "Three quantities are equal in the two phases at equilibrium.  The temperature, because heat would flow "
      + "otherwise; the pressure, because the interface would move otherwise; and the chemical potential of every "
      + "component, because that component would cross otherwise from the phase where it is higher.  Written for a "
      + "liquid \\(\\mathrm{L}\\) and a vapour \\(\\mathrm{V}\\), the third is one equation for each component.  The "
      + "chemical potential is not measured; the {@fugacity|fugacity}, a pressure with the same information, is, and the "
      + "{@equilibrium-criterion|equality of the chemical potentials} is the equality of the fugacities.  For a pure fluid the page reads the "
      + "equality on the engine's own numbers: the two states of water at 450 K on its {@saturation|saturation line}, as the chapter "
      + "on the Gibbs energy computes them, have the same Gibbs energy and the same fugacity coefficient.  For a mixture "
      + "the two sides of the equality are not printed by the engine, and the rest of the chapter reads their "
      + "consequence instead: a vapour composition that goes with each liquid composition.  The derivation of the "
      + "criterion for a liquid mixture, and the models that evaluate its two sides, are the chapter on liquid mixtures.",
    formula: String.raw`T^{\mathrm{L}} = T^{\mathrm{V}}, \qquad P^{\mathrm{L}} = P^{\mathrm{V}}, \qquad \mu_i^{\mathrm{L}} = \mu_i^{\mathrm{V}} \quad (i = 1, \dots, C)`,
    where: [
      { sym: "T^{\\mathrm{L}}", means: "Temperature of the liquid phase.", unit: "K" },
      { sym: "T^{\\mathrm{V}}", means: "Temperature of the vapour phase.", unit: "K" },
      { sym: "P^{\\mathrm{L}}", means: "Pressure of the liquid phase.", unit: "Pa" },
      { sym: "P^{\\mathrm{V}}", means: "Pressure of the vapour phase.", unit: "Pa" },
      { sym: "\\mu_i^{\\mathrm{L}}", means: "Chemical potential of component i in the liquid.", unit: "J/mol" },
      { sym: "\\mu_i^{\\mathrm{V}}", means: "Chemical potential of component i in the vapour.", unit: "J/mol" },
      { sym: "i", means: "Index of a component.", unit: "-" },
      { sym: "C", means: "Number of components.", unit: "-" },
    ],
    leadsTo: {
      tool: "mixture-equilibrium",
      toolLabel: "Liquid mixtures",
      stepTitle: "The system and the criterion of equilibrium",
      body: "That chapter states the criterion for a liquid and its vapour, in terms of the fugacity of each component in each phase, and builds the models of the liquid on it.",
    },
  },
  {
    n: 3,
    title: "How many variables are free: the phase rule",
    defines: [
      { id: "phase-rule", name: "Phase rule",
        terms: ["phase rule", "Gibbs phase rule", "Gibbs' phase rule"] },
    ],
    body: "The phase rule counts how many of the intensive variables of a system at equilibrium can be chosen "
      + "freely before the others are fixed.  Count the unknowns: the temperature, the pressure, and for each of the "
      + "\\(\\Pi\\) phases the mole fractions of the \\(C\\) components, of which \\(C-1\\) are independent.  Count the "
      + "equations: for each component the chemical potential is equal in all the phases, which is \\(\\Pi-1\\) equations "
      + "per component.  The free variables are the unknowns less the equations.  Water with a liquid and a vapour present "
      + "has one free variable: choose the temperature and the pressure is the saturation pressure of the page on pure "
      + "fluids.  Benzene and toluene with a liquid and a vapour have two: with the pressure chosen, one more number "
      + "(the temperature, or the composition of either phase) fixes the rest.  The rule counts "
      + "intensive variables only, those that do not depend on how much of the system there is; the vapour fraction and "
      + "the flows of a problem are not among them (for a feed of known composition the vapour fraction can stand in "
      + "for the temperature, as the section on the first bubble and the last drop does), and the count of the specifications of a problem statement, taken "
      + "in the chapter on process formulation, is a different count of the same kind of thing: "
      + "the {@degrees-of-freedom|degrees of freedom} of a problem that has flows as well as intensive variables.",
    formula: String.raw`F = C - \Pi + 2`,
    derivation: [
      { step: "The unknowns of a system of \\(\\Pi\\) phases and \\(C\\) components: one temperature, one pressure, and in each phase \\(C-1\\) independent mole fractions.",
        eq: String.raw`N_\mathrm{unknowns} = 2 + \Pi\,(C-1)` },
      { step: "The equations of equilibrium: for each component the chemical potential in the first phase equals that in each of the other \\(\\Pi-1\\) phases.",
        eq: String.raw`N_\mathrm{equations} = C\,(\Pi-1)` },
      { step: "The difference is the number of intensive variables that remain free.",
        eq: String.raw`F = 2 + \Pi\,(C-1) - C\,(\Pi-1) = C - \Pi + 2` },
    ],
    where: [
      { sym: "F", means: "Number of intensive variables that remain free at equilibrium.", unit: "-" },
      { sym: "C", means: "Number of components.", unit: "-" },
      { sym: "\\Pi", means: "Number of phases present.", unit: "-" },
      { sym: "N_\\mathrm{unknowns}", means: "Number of intensive unknowns: temperature, pressure and the independent mole fractions of every phase.", unit: "-" },
      { sym: "N_\\mathrm{equations}", means: "Number of equalities of the chemical potentials.", unit: "-" },
    ],
    note: "The rule assumes that every component is present in every phase and that no reaction or other restriction relates "
      + "the compositions; each reaction at equilibrium or each stoichiometric restriction removes one more free variable.  "
      + "The entry for the table is the number of components and of phases, and nothing else: the rule says how many "
      + "variables are free, not which ones.",
  },
  {
    n: 4,
    title: "Partial pressure and the K-value",
    defines: [
      { id: "partial-pressure", name: "Partial pressure",
        terms: ["partial pressure", "partial pressures"] },
      { id: "k-value", name: "K-value",
        terms: ["K-value", "K-values"] },
    ],
    body: "The partial pressure of a component in a vapour is the share of the pressure that the component carries, its "
      + "mole fraction in the vapour times the total pressure.  The partial pressures of the components add up to the "
      + "total, which is Dalton's way of saying that the mole fractions add up to one.  At equilibrium with a liquid, "
      + "the partial pressure of a component is what the liquid fixes: for an ideal liquid and an ideal-gas vapour it is "
      + "{@raoult-law|Raoult's law}, the mole fraction of the component in the liquid times the {@vapour-pressure|vapour pressure} of the "
      + "pure component at the temperature.  The K-value is the same fact written as a ratio: the mole fraction of a component in "
      + "the vapour divided by its mole fraction in the liquid, the factor by which the vapour is richer in it than "
      + "the liquid.  A K-value above one means the component concentrates in the vapour, one below one that it stays "
      + "in the liquid.  For an ideal pair the K-value depends on the temperature and the pressure only, and is the "
      + "vapour pressure divided by the total pressure; for a real pair it depends on the compositions too, and the "
      + "chapters on the models of the liquid and on the flash write how.  The page forms the K-value of each component "
      + "at the three states of the next section, from the compositions the engine returns, and shows that the vapour "
      + "is richer in benzene than the liquid at every one of them while the K-value of toluene stays below one.",
    formula: String.raw`p_i = y_i\,P \qquad \sum_i p_i = P \qquad K_i = \frac{y_i}{x_i}`,
    where: [
      { sym: "p_i", means: "Partial pressure of component i in the vapour.", unit: "Pa" },
      { sym: "y_i", means: "Mole fraction of component i in the vapour.", unit: "mol/mol" },
      { sym: "x_i", means: "Mole fraction of component i in the liquid.", unit: "mol/mol" },
      { sym: "P", means: "Total pressure.", unit: "Pa" },
      { sym: "K_i", means: "K-value of component i.", unit: "-" },
      { sym: "i", means: "Index of a component.", unit: "-" },
    ],
    note: "The page forms the partial pressures as the product of the engine's vapour mole fraction and the pressure, "
      + "and the K-values as the ratio of the engine's two mole fractions.  It does not evaluate the vapour pressure "
      + "of either component or multiply it by a liquid composition: that is a law of the liquid, evaluated by the engine.",
  },
  {
    n: 5,
    title: "The first bubble and the last drop",
    defines: [
      { id: "bubble-point", name: "Bubble point",
        terms: ["bubble point", "bubble temperature"] },
      { id: "dew-point", name: "Dew point",
        terms: ["dew point", "dew temperature"] },
      { id: "tie-line", name: "Tie line",
        terms: ["tie line", "tie lines"] },
    ],
    body: "A liquid of fixed composition, heated at constant pressure, stays liquid up to one temperature and then forms its "
      + "first bubble of vapour.  That temperature is the bubble point, and the bubble has a composition of its own: it is "
      + "richer in the more volatile component than the liquid it comes from.  Heated further the liquid and the vapour "
      + "both change composition, and at a second temperature the last drop of liquid disappears: the dew point, "
      + "the temperature at which a vapour of that composition forms its first drop on cooling, and the drop is richer "
      + "in the less volatile component.  Between the two temperatures the feed is two phases, and with the pressure chosen "
      + "one of the two free variables of the phase rule is left: the page chooses the vapour fraction, and the engine "
      + "returns the temperature and the two compositions.  At each temperature of the window the two compositions are the ends of a "
      + "tie line, the horizontal segment of the temperature-composition diagram that joins the liquid and the vapour "
      + "that coexist.  The fraction of the feed that is vapour is the share of the tie line on the liquid side, "
      + "the {@lever-rule|lever rule} written on the composition axis.  The engine is asked for three states of one feed at "
      + "one pressure, with the vapour fraction at 0, 1 and one half; the figure draws them.  The feed of the first "
      + "distillation tutorial, the same liquid at 370 K, lies between the two temperatures: it enters that column as two phases.",
    formula: String.raw`\text{bubble: } \sum_i K_i\,x_i = 1 \qquad \text{dew: } \sum_i \frac{y_i}{K_i} = 1 \qquad \psi = \frac{z - x}{y - x}`,
    where: [
      { sym: "K_i", means: "K-value of component i at the temperature and pressure of the state.", unit: "-" },
      { sym: "x_i", means: "Mole fraction of component i in the liquid.", unit: "mol/mol" },
      { sym: "y_i", means: "Mole fraction of component i in the vapour.", unit: "mol/mol" },
      { sym: "\\psi", means: "Vapour fraction of the feed, moles of vapour per mole of feed.", unit: "mol/mol" },
      { sym: "z", means: "Mole fraction of the first component in the feed.", unit: "mol/mol" },
      { sym: "x", means: "Mole fraction of the first component in the liquid at the end of the tie line.", unit: "mol/mol" },
      { sym: "y", means: "Mole fraction of the first component in the vapour at the end of the tie line.", unit: "mol/mol" },
    ],
    note: "For a binary at fixed pressure the temperature fixes both compositions inside the window; the "
      + "phase rule counted two free variables, the pressure and one more.  The solution of the bubble point of a general mixture, "
      + "and the construction that draws the equilibrium curve from it, are in the chapter on the flash of Distillation.",
  },
  {
    n: 6,
    title: "Where the subject divides",
    body: "Two phases in contact share three equalities, the phase rule counts what is left, and the K-value and the "
      + "bubble and dew points are what the equalities give when a model of the liquid is supplied.  The table "
      + "names where each next question is treated.",
  },
];

export interface PhasesVariant { id: string; question: string; answer: string; chapters: readonly import("./registry.js").MethodToolId[]; where: string }

export const PHASES_VARIANTS: readonly PhasesVariant[] = [
  { id: "mixtures", question: "A liquid that is not ideal",
    answer: "The K-value then carries an activity coefficient that depends on the composition, and an azeotrope can appear.  The chapter on liquid mixtures gives the criterion and the family of models; its last step draws the map of what lies outside it.",
    chapters: ["mixture-equilibrium"], where: "" },
  { id: "two-liquids", question: "Two liquid phases instead of a liquid and a vapour",
    answer: "The same equalities hold between the two liquids; the question is whether a mixture splits, which the Gibbs energy of mixing answers.",
    chapters: ["how-many-phases"], where: "" },
  { id: "flash", question: "Solving the flash and drawing the equilibrium curve",
    answer: "The vapour fraction of a feed at a given temperature and pressure, the operating line and the equilibrium curve of a binary.",
    chapters: ["flash-operating-line"], where: "" },
  { id: "pure", question: "One component instead of two",
    answer: "The bubble and dew points coincide, and the saturation line replaces the window.",
    chapters: ["pure-fluid-states"], where: "" },
  { id: "reaction", question: "A reaction between the components",
    answer: "The equalities are joined by the condition of chemical equilibrium and the count of free variables loses one per reaction.",
    chapters: ["reaction-equilibrium"], where: "" },
];

export const PHASES_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "ideal-pair",
    title: "The pair is ideal by declaration",
    body: "The liquid is declared ideal and the vapour an ideal gas in every run of the chapter.  Benzene and toluene "
      + "are close to that, at atmospheric pressure; the numbers of the chapter are what the declared model gives, and "
      + "no measurement of the pair is set beside them.",
  },
  {
    id: "extrapolated-antoine",
    title: "The vapour pressure of benzene is evaluated outside the range of its record",
    body: "The temperatures of the window lie above the range for which the correlation of the benzene record was "
      + "fitted, and the engine announces the extrapolation in every run.  The temperatures of the bubble and the dew point "
      + "carry that uncertainty; the page does not estimate it.",
  },
  {
    id: "no-mixture-fugacity",
    title: "The equality of fugacities of a mixture is not printed",
    body: "The engine does not publish the fugacity of a component of a mixture in each phase, so the equality of the "
      + "second section is read on pure water, and for the mixture only its consequences are read: the compositions, the "
      + "K-values and the temperatures.",
  },
  {
    id: "one-feed",
    title: "One feed, three states",
    body: "The three states are those of one liquid of 50 mol % benzene at 101 325 Pa, the feed and the pressure of the "
      + "first distillation tutorial.  The shipped isothermal flash of benzene and toluene has another feed and is read "
      + "in the chapter on the flash, not here.",
  },
  {
    id: "page-arithmetic",
    title: "Products and ratios on the page",
    body: "The partial pressures, the K-values formed from the compositions, the lever rule and the closure of the "
      + "partial pressures are the page's arithmetic on the engine's numbers, marked so; they test the engine's "
      + "numbers against the definitions, and nothing more.",
  },
];

export const PHASES_PROBLEM_DATA = {
  rule: { cases: [{ C: 2, Pi: 3 }, { C: 3, Pi: 2 }, { C: 1, Pi: 3 }] },
  dalton: { P: 200000, y: [0.3, 0.5, 0.2] },
  k: { K: [2.5, 0.4], x: [0.2, 0.8], P: 100000 },
} as const;

export interface PhasesProblem { n: number; title: string; statement: string }
const R = PHASES_PROBLEM_DATA;
export const PHASES_PROBLEMS: readonly PhasesProblem[] = [
  {
    n: 1, title: "The count of free variables",
    statement: `Count the intensive variables that remain free for three systems at equilibrium: (a) ${R.rule.cases[0]!.C} components in ${R.rule.cases[0]!.Pi} phases; `
      + `(b) ${R.rule.cases[1]!.C} components in ${R.rule.cases[1]!.Pi} phases; (c) a pure substance in ${R.rule.cases[2]!.Pi} phases.  Say what (c) means for the state.`,
  },
  {
    n: 2, title: "The share of the pressure",
    statement: `A vapour of three components with mole fractions ${R.dalton.y.join(", ")} is at a total pressure of ${R.dalton.P} Pa.  `
      + "Calculate the partial pressure of each component and check that they add up to the total.",
  },
  {
    n: 3, title: "A vapour from a K-value",
    statement: `A liquid of two components with mole fractions ${R.k.x.join(" and ")} is at ${R.k.P} Pa and at a temperature where the K-values of the two are ${R.k.K.join(" and ")}.  `
      + "Calculate the vapour mole fraction that each K-value asks for and the pressure that goes with it.  Say what the sum of these mole fractions tells about the liquid.",
  },
];
