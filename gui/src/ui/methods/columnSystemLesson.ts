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
  The chapter "The column as a system", as DATA (tool id `column-system`, the
  FIRST chapter of the Distillation family; BACKLOG C674, the owner's
  criterion of 2026-12-10, design docs/design/c672-glass-column.md section 4).

  THE TASK, in one sentence: given a column, state what crosses its boundary
  (feed, two products, two duties) and what the balances then fix, before any
  stage is solved and before any chart is drawn.

  WHY THIS IS THE DOOR.  The family opened on the equilibrium flash, one stage,
  a part of the column.  This chapter starts at the column as a whole, with the
  balances that hold for every variant (trays or packing, continuous or batch,
  reactive, azeotropic, under vacuum), and says which later chapter treats
  which variant.  The flash becomes the stage that repeats inside the boundary.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  The worked example is a live
  run of steady/distillation/column36_glass_pilot, read by
  columnSystemFacts.ts; the problems are balances of the page on the numbers
  of their own statements.  There is no multiple-choice quiz: the problems are
  open, on new states, the worked solution apart from the statement.
\*---------------------------------------------------------------------------*/

import type { MethodToolId } from "./registry.js";
import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const SYSTEM_OPENING = "A distillation column is a vertical vessel in which a vapour rising through the vessel "
  + "meets a liquid falling through it, and the two exchange heat and matter at every level.  Heat is supplied "
  + "to the liquid collected at the foot, in the reboiler, and removed from the vapour leaving at the head, in "
  + "the condenser.  One feed enters at an intermediate level; two products leave, the distillate from the "
  + "condenser and the bottoms from the reboiler.  Drawn round the whole of it, the system receives a feed and "
  + "the reboiler duty and returns two products and the condenser duty.  At steady state nothing accumulates "
  + "inside the boundary, so the balances of mass, of each component and of energy written on it close "
  + "whatever lies within: trays or packing, any number of stages, a pure separation or a reaction, "
  + "atmospheric pressure or vacuum.  They fix the flows of the two products from their compositions, tie the "
  + "two duties to each other through the state of the feed, and give the flows of liquid and vapour at every "
  + "level once a reflux is chosen.  What they do not fix is how many stages the separation takes: that is the "
  + "business of the chapters that follow.";

export const SYSTEM_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Products and the overall balances",
    body: "At {@steady-state|steady state} the moles that enter the boundary of the figure leave it, and so does each "
      + "component.  A column with one feed and two products, without reaction, therefore obeys a total "
      + "balance and one balance per component.  Written on the feed \\(F\\), the distillate \\(D\\) and the "
      + "bottoms \\(B\\), the {@component-balance|component balances} fix the split of the feed between the two products once "
      + "their compositions are known, and they do so before any equation of the stages is considered.  A "
      + "specification on the {@purity|purity} of both products is a specification on the flows: the column cannot "
      + "return a distillate of any flow with the purity chosen for it.  The {@recovery|recovery} of a component in the "
      + "distillate is the fraction of its feed flow that leaves there.",
    formula: String.raw`F = D + B, \qquad F\,z_i = D\,x_{D,i} + B\,x_{B,i}`,
    derivation: [
      { step: "Moles in equal moles out across the boundary; the feed is the only inlet and the two products are the only outlets.",
        eq: String.raw`F = D + B` },
      { step: "The same statement for component \\(i\\), which does not react.",
        eq: String.raw`F\,z_i = D\,x_{D,i} + B\,x_{B,i}` },
      { step: "Eliminating \\(B\\) between the two, for a binary mixture and its light component, gives the split of the feed.",
        eq: String.raw`\frac{D}{F} = \frac{z - x_B}{x_D - x_B}` },
    ],
    where: [
      { sym: "F", means: "Molar flow of the feed.", unit: "kmol/h" },
      { sym: "D", means: "Molar flow of the distillate.", unit: "kmol/h" },
      { sym: "B", means: "Molar flow of the bottoms.", unit: "kmol/h" },
      { sym: "z_i", means: "Mole fraction of component \\(i\\) in the feed.", unit: "-" },
      { sym: "x_{D,i}", means: "Mole fraction of component \\(i\\) in the distillate.", unit: "-" },
      { sym: "x_{B,i}", means: "Mole fraction of component \\(i\\) in the bottoms.", unit: "-" },
      { sym: "z", means: "Mole fraction of the light component in the feed of a binary mixture.", unit: "-" },
      { sym: "x_D", means: "Mole fraction of the light component in the distillate.", unit: "-" },
      { sym: "x_B", means: "Mole fraction of the light component in the bottoms.", unit: "-" },
    ],
    note: "With a second feed, a side draw or a vapour product the same statement holds with one term more for "
      + "each stream that crosses the boundary.  In a column with a chemical reaction a term \\(\\nu_i\\,\\dot\\xi\\) "
      + "is added to the balance of each component, and the total moles are conserved only when the "
      + "{@stoichiometric-coefficient|stoichiometric coefficients} sum to zero; the balance of mass in kg/h always closes.",
  },
  {
    n: 2,
    title: "Reflux and the condenser",
    body: "The vapour that leaves the top stage is condensed in the condenser.  Part of the condensate leaves "
      + "as the distillate; the rest, the reflux \\(L_0\\), returns to the top stage.  The reflux is the "
      + "liquid that the stages above the feed need: below the feed the feed adds its liquid to it, "
      + "above it the only source is condensed overhead.  A total condenser condenses all the vapour that "
      + "leaves the top stage; a partial condenser condenses only the reflux and leaves the distillate as a "
      + "vapour.  The ratio of the reflux to the distillate is the "
      + "reflux ratio \\(R\\).  For a total condenser, in which all the vapour is condensed, the vapour "
      + "leaving the top stage is the sum of the two outflows, and the heat removed is the enthalpy the "
      + "vapour loses in becoming a liquid at the temperature of the condensate.  That temperature is the "
      + "{@bubble-point|bubble point} of the distillate, or lower where the condensate is {@subcooling|subcooled}.",
    formula: String.raw`L_0 = R\,D, \qquad V_1 = (R + 1)\,D, \qquad \lvert Q_C\rvert = V_1\,h_{V,1} - (L_0 + D)\,h_{L,D}`,
    where: [
      { sym: "L_0", means: "Molar flow of reflux returned to the top stage.", unit: "kmol/h" },
      { sym: "R", means: "Reflux ratio, the reflux over the distillate.", unit: "-" },
      { sym: "V_1", means: "Molar flow of vapour leaving the top stage.", unit: "kmol/h" },
      { sym: "\\lvert Q_C\\rvert", means: "Magnitude of the condenser duty; the engine prints Q_C negative, heat removed.", unit: "kW" },
      { sym: "h_{V,1}", means: "Molar enthalpy of the vapour leaving the top stage.", unit: "J/mol" },
      { sym: "h_{L,D}", means: "Molar enthalpy of the condensate, which has the composition of the distillate.", unit: "J/mol" },
    ],
    note: "A partial condenser returns the reflux as a liquid and leaves the distillate as a vapour; then "
      + "\\(V_1 = L_0 + D\\) still holds but \\(x_D\\) is the composition of the vapour product, not of the "
      + "reflux.  The engine reports the duty of the condenser as a negative number, heat leaving the "
      + "system; the formula above is its magnitude, the heat removed, positive.  The engine sizes the condenser on the "
      + "{@film-condensation|condensate film} that forms on its tubes.",
    defines: [
      { id: "total-condenser", name: "Total condenser", terms: ["total condenser", "total condensers"] },
      { id: "partial-condenser", name: "Partial condenser", terms: ["partial condenser", "partial condensers"] },
    ],
  },
  {
    n: 3,
    title: "Boil-up and the reboiler",
    body: "The liquid that leaves the last tray enters the reboiler.  Part of it is vaporised and returns to "
      + "the column as the boil-up \\(V_N\\); the rest leaves as the bottoms.  The reboiler is itself an "
      + "{@equilibrium-stage|equilibrium stage}, the last of the count, and the numbering of the engine puts it at stage "
      + "\\(N\\).  The boil-up ratio is the boil-up divided by the bottoms.  The duty of the reboiler is "
      + "the enthalpy gained by the liquid as it is split into a vapour and a liquid at the temperature of "
      + "the bottom stage.",
    formula: String.raw`L_{N-1} = V_N + B, \qquad Q_R = V_N\,h_{V,N} + B\,h_{L,B} - L_{N-1}\,h_{L,N-1}`,
    where: [
      { sym: "L_{N-1}", means: "Molar flow of liquid from the last tray to the reboiler.", unit: "kmol/h" },
      { sym: "V_N", means: "Molar flow of the boil-up, the vapour leaving the reboiler.", unit: "kmol/h" },
      { sym: "Q_R", means: "Heat supplied in the reboiler, positive: heat added.", unit: "kW" },
      { sym: "h_{V,N}", means: "Molar enthalpy of the boil-up.", unit: "J/mol" },
      { sym: "h_{L,B}", means: "Molar enthalpy of the bottoms.", unit: "J/mol" },
      { sym: "h_{L,N-1}", means: "Molar enthalpy of the liquid from the last tray.", unit: "J/mol" },
    ],
    note: "A {@thermosiphon-circulation|thermosiphon}, a kettle (its pool boils by {@nucleate-boiling|nucleate boiling}) and a forced-circulation reboiler differ in how the boil-up is produced "
      + "and in the equipment, not in this balance.  Where the heat is delivered by direct steam, the "
      + "steam enters as one more feed.",
  },
  {
    n: 4,
    title: "Energy balance of the column",
    defines: [
      { id: "column-energy-balance", name: "Energy balance of a column", terms: ["energy balance of the column"] },
    ],
    body: "Drawn round the whole column, the boundary is crossed by the feed, the two products and the two "
      + "duties, and by nothing else if the shell loses no heat.  The first law at steady state, written as the energy balance of the column, relates "
      + "them.  The two duties are not independent: once the products, their enthalpies and the feed state "
      + "are known, one fixes the other.  The state of the feed decides how they differ.  A feed that "
      + "enters partly vaporised brings part of the boil-up with it, so the reboiler supplies less than the "
      + "condenser removes; a liquid below its bubble point does the opposite.  Where the two components "
      + "have nearly equal molar latent heats, a feed that is a {@saturation|saturated liquid} leaves the two duties "
      + "nearly equal, and a feed that is a saturated vapour lowers the reboiler duty by the feed flow "
      + "times the {@latent-heat|latent heat}.",
    formula: String.raw`F\,h_F + Q_R = D\,h_D + B\,h_B + \lvert Q_C\rvert`,
    derivation: [
      { step: "Energy in with the feed and the reboiler equals energy out with the products and the condenser.",
        eq: String.raw`F\,h_F + Q_R = D\,h_D + B\,h_B + \lvert Q_C\rvert` },
      { step: "Eliminating the products' flows through the mole balances expresses the difference of the "
        + "two duties through the feed and the product enthalpies.",
        eq: String.raw`Q_R - \lvert Q_C\rvert = D\,h_D + B\,h_B - F\,h_F` },
    ],
    where: [
      { sym: "h_F", means: "Molar enthalpy of the feed.", unit: "J/mol" },
      { sym: "h_D", means: "Molar enthalpy of the distillate.", unit: "J/mol" },
      { sym: "h_B", means: "Molar enthalpy of the bottoms.", unit: "J/mol" },
    ],
    note: "Only differences of enthalpy enter the balance, so the datum of the enthalpies cancels.  A "
      + "column that exchanges heat with the surroundings through its shell adds that heat to the right-hand "
      + "side; the engine's column has none.",
  },
  {
    n: 5,
    title: "Balance on a section: the operating line",
    defines: [
      { id: "rectifying-line", name: "Rectifying line",
        terms: ["rectifying line", "rectifying operating line"] },
    ],
    body: "A cut between two stages, closed by the condenser at the top or by the reboiler at the foot, "
      + "isolates a section of the column.  Above the feed the envelope includes the condenser and the "
      + "stages down to stage \\(j\\), and the feed is not inside it: the vapour rising from stage \\(j+1\\) "
      + "is the liquid leaving stage \\(j\\) plus the net flow \\(D\\) that leaves above it, and the component balance gives the "
      + "composition of that vapour from the liquid on stage \\(j\\).  Below the feed the envelope that "
      + "includes the reboiler does the same.  Written for the light component the balance is the equation "
      + "of the {@operating-line|operating line}, which relates the composition of the vapour leaving a stage to that of the "
      + "liquid arriving from above it.  Where the molar flows of a section are constant, because the "
      + "latent heats of the components are equal and the shell is adiabatic, the line is straight with "
      + "slope \\(R/(R+1)\\) above the feed, where it is the rectifying line, and the line below the feed is the stripping line.  The flows of the engine's column are not assumed constant: "
      + "the page applies the same two balances stage by stage to the compositions the engine solved, and "
      + "the table of the worked example is the result.",
    formula: String.raw`V_{j+1}\,y_{j+1} = L_j\,x_j + D\,x_D \;\; (j < N_F), \qquad L_j\,x_j = V_{j+1}\,y_{j+1} + B\,x_B \;\; (j \ge N_F)`,
    derivation: [
      { step: "Total balance on the envelope above the cut, which holds the condenser and stages 1 to \\(j\\).",
        eq: String.raw`V_{j+1} = L_j + D` },
      { step: "Balance of the light component on the same envelope.",
        eq: String.raw`V_{j+1}\,y_{j+1} = L_j\,x_j + D\,x_D` },
      { step: "With constant molar flows the line is straight; its slope and intercept follow from the reflux ratio.",
        eq: String.raw`y_{j+1} = \frac{R}{R+1}\,x_j + \frac{x_D}{R+1}` },
    ],
    where: [
      { sym: "j", means: "Index of the stage above the cut; stage 1 is the top stage and stage \\(N\\) the reboiler.", unit: "-" },
      { sym: "N_F", means: "Stage on which the feed enters.", unit: "-" },
      { sym: "V_{j+1}", means: "Molar flow of vapour rising from stage \\(j+1\\).", unit: "kmol/h" },
      { sym: "L_j", means: "Molar flow of liquid leaving stage \\(j\\).", unit: "kmol/h" },
      { sym: "y_{j+1}", means: "Mole fraction of the light component in the vapour leaving stage \\(j+1\\).", unit: "-" },
      { sym: "x_j", means: "Mole fraction of the light component in the liquid leaving stage \\(j\\).", unit: "-" },
    ],
    note: "The line is a balance and holds for any column.  Its use in a graphical construction, with the "
      + "equilibrium curve, is the subject of the chapter McCabe-Thiele.  Where a cut finds \\(y_{j+1} = x_j\\) "
      + "the passing streams have one composition, on the diagonal, and \\(L_j/D = (x_D - y_{j+1})/(y_{j+1} - x_j)\\) cannot be "
      + "recovered from the balance.  A {@composition-pinch|pinch} is a different condition: two successive stages with the same "
      + "composition, where the operating line meets the equilibrium curve.",
    leadsTo: {
      tool: "mccabe",
      toolLabel: "McCabe-Thiele",
      stepTitle: "Rectifying and stripping operating lines",
      body: "The chapter McCabe-Thiele draws the two operating lines of a binary column with the equilibrium "
        + "curve and steps off the stages between them; the line of this section is its rectifying line.",
    },
  },
  {
    n: 6,
    title: "Degrees of freedom and the specifications",
    body: "The balances of the preceding steps do not determine a column: the number of stages, the stage "
      + "of the feed and the flows of the products remain open, and each stage adds equations that "
      + "couple them.  Counting the independent specifications is the first check of a problem statement.  "
      + "With the feed (flow, composition and thermal state) and the pressure given, a column with a total "
      + "condenser, a reboiler and no side draw leaves two {@degrees-of-freedom|degrees of freedom} once its number of stages and "
      + "its feed stage are chosen.  Any two independent quantities may be specified, for instance the "
      + "distillate flow and the reflux ratio, or the compositions of the two products, or a reboiler "
      + "duty and the recovery of the light key.  Two quantities are not independent when an "
      + "overall balance ties them; three are then too many.  A specification of the distillate flow, its purity and "
      + "the purity of the bottoms is redundant: the component balance already relates the three, and values "
      + "chosen separately will not satisfy it.",
    formula: String.raw`N_\mathrm{free} = 2`,
    where: [
      { sym: "N_\\mathrm{free}", means: "Number of independent specifications left once the feed, the pressure, the number of stages and the feed stage are fixed.", unit: "-" },
    ],
    note: "The count is the page's, for the column drawn in the figure; a column with a second feed, a side "
      + "draw, a condenser that gives both a vapour and a liquid product, or a pump-around has more degrees of freedom, one for each added stream "
      + "or duty.  Whether the two chosen specifications can be met by the stages given is a separate "
      + "question, answered by the chapters that follow.",
  },
  {
    n: 7,
    title: "Variants of the column and the chapters that treat them",
    body: "The balances above are written on the boundary and do not depend on what is inside it, so they "
      + "hold for every variant.  What a variant changes is the term that is added, the stage model inside, "
      + "or the meaning of the products.  The table lists the variants of industry by what each changes "
      + "and by the chapter of this family that treats it; a variant that no chapter treats is named as such.  One "
      + "column of the plain kind, measured at a plant, is taken through every decision in the case study.",
    leadsTo: {
      tool: "column-case-study",
      toolLabel: "One column, every decision",
      stepTitle: "What the separation asks and what must close",
      body: "That chapter takes one industrial butane splitter from the feed to the money, step by step, with the engine's numbers beside the plant's.",
    },
  },
];

/** The variants, as data: the table of step 7 and a test read the cells. */
export interface ColumnVariant {
  id: string;
  variant: string;
  changes: string;
  /** Chapters of the family that treat it; empty where none does. */
  chapters: readonly MethodToolId[];
  /** Said where no chapter of the family treats it. */
  where: string;
}

export const COLUMN_VARIANTS: readonly ColumnVariant[] = [
  { id: "packed", variant: "Packed column, in place of trays",
    changes: "The stage is replaced by a height of packing; the balances of the sections above are unchanged, and the "
      + "count of stages becomes a height through the height equivalent to a theoretical plate.",
    chapters: ["equilibrium-or-rate-based"], where: "" },
  { id: "batch", variant: "Batch distillation",
    changes: "The charge in the still falls in amount and in light component with time; the balances are "
      + "written as differential balances on the still, with no steady feed.",
    chapters: ["rayleigh"], where: "" },
  { id: "steam", variant: "Steam distillation",
    changes: "Water is boiled with an organic liquid it stays apart from; the still holds two liquids, and the "
      + "boiling temperature is set by the sum of the two vapour pressures in place of a bubble point of one liquid.",
    chapters: ["steam-distillation"], where: "" },
  { id: "reactive", variant: "Reactive distillation",
    changes: "A reaction term is added to the component balance of each stage and its heat to the energy "
      + "balance; the total moles are not conserved unless the stoichiometric coefficients sum to zero.",
    chapters: [], where: "The engine runs reactive columns; no chapter of this family treats them." },
  { id: "azeotropic", variant: "Azeotropic and extractive distillation",
    changes: "The balances are the overall ones with a solvent or entrainer as a second feed; the "
      + "composition reachable in either product is limited by an azeotrope or a distillation boundary.",
    chapters: ["residue-curves"], where: "" },
  { id: "vacuum", variant: "Vacuum and pressure columns",
    changes: "The balances are unchanged; the pressure sets the boiling temperatures, hence the coolant "
      + "of the condenser and the heating medium of the reboiler, and it changes the relative volatility.",
    chapters: ["column-design"], where: "" },
  { id: "multi", variant: "Several feeds, side draws, partial condenser, pump-around",
    changes: "One term for each stream or duty that crosses the boundary; the stage flows of Example 5 are "
      + "derived by the page for one feed and two products only.",
    chapters: [], where: "No chapter of this family treats them; the engine runs them." },
  { id: "sequence", variant: "Columns in sequence or with recycle",
    changes: "Each column is a system of this chapter; the product of one is the feed of the next.",
    chapters: ["column-network"], where: "" },
  { id: "absorber", variant: "Absorber and stripper",
    changes: "No condenser and no reboiler: a liquid feeds the head and a gas the foot, or the reverse; the "
      + "overall balance holds with two feeds and two products.",
    chapters: [], where: "Belongs to the family Absorption and extraction." },
];

export const SYSTEM_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "one-engine-column",
    title: "The engine column of the example",
    body: "The example is one run of one case: two components, a full MESH model of equilibrium stages "
      + "with a total condenser, a feed of one stream, no side draw and no efficiency declared.  A drawn "
      + "stage is an equilibrium stage; a real tray separates less.  The rating of the trays is not "
      + "used by this chapter.",
  },
  {
    id: "stage-flows-are-derived",
    title: "Stage flows derived by the page",
    body: "The engine of this case does not publish the liquid and vapour flows of each stage.  The page "
      + "derives them from the two balances of the section on the operating line applied to the compositions the engine solved, "
      + "marked as the page's.  They are identities of the converged solution, not an assumption of "
      + "constant molar overflow, and they are undefined where the two streams that pass at a cut have one composition.",
  },
  {
    id: "enthalpy-datum",
    title: "Enthalpies and their datum",
    body: "The enthalpy flows of the streams are the engine's, on a datum of the elements; only their "
      + "differences are physical, and the energy balance of the example is a difference.  The enthalpy "
      + "of a stream inside the column, the overhead vapour for instance, is not one of the engine's "
      + "stream rows, so the condenser duty is compared through the balance of the whole column.",
  },
  {
    id: "constant-molar-overflow",
    title: "Constant molar overflow",
    body: "The relations that call for equal molar latent heats, the slope \\(R/(R+1)\\) and the equal "
      + "duties for a saturated liquid feed, hold only to the extent that heat of mixing, sensible heat "
      + "and unequal latent heats are negligible.  The problems state the assumption where it is used.",
  },
  {
    id: "variants-classification",
    title: "The table of variants",
    body: "The division of the variants and the remark on what each changes are the page's, written from "
      + "the balances and not from a cited classification.",
  },
  {
    id: "balances-not-design",
    title: "Balances, not a design",
    body: "The chapter gives what the column must remove and supply, and the flows it must carry.  It does "
      + "not give the number of stages, the diameter or the cost: those follow from the equilibrium of "
      + "the mixture, which the chapters after this one bring in.",
  },
];

// ---- the problems: new states, the worked solution apart from the statement ----

/** The states of the five problems.  One column on a mixture the engine example does not use; each
 *  solution is computed from these numbers by columnSystemFacts.ts. */
export const SYSTEM_PROBLEM = {
  /** problems 1 to 3 and 5: feed, kmol/h; light component of the feed; products' light-component mole fractions */
  F: 200, z: 0.40, xD: 0.95, xB: 0.05,
  /** problem 2: reflux ratio; molar latent heat of both components and of the mixture, MJ/kmol */
  R: 3, lambda: 31.0,
  /** problem 4: a specification proposed for a second column */
  spec: { F: 100, z: 0.50, D: 50, xD: 0.96, xB: 0.10 },
  /** problem 5: liquid compositions at which the lines are read */
  xAbove: 0.80, xBelow: 0.30,
} as const;

export interface SystemProblem { n: number; title: string; statement: string }

const P = SYSTEM_PROBLEM;
export const SYSTEM_PROBLEMS: readonly SystemProblem[] = [
  {
    n: 1, title: "Products from the purities",
    statement: `A column receives ${P.F} kmol/h of a binary mixture with ${P.z * 100} mol % of the light `
      + `component.  The distillate is to contain ${P.xD * 100} mol % of it and the bottoms ${P.xB * 100} mol %.  `
      + "Calculate the flows of distillate and bottoms and the fraction of the light component of the feed "
      + "that leaves in the distillate.",
  },
  {
    n: 2, title: "Reflux, vapour and the condenser duty",
    statement: `The column of Problem 1 runs at a reflux ratio of ${P.R} with a total condenser, and the `
      + `condensate is a saturated liquid.  The molar latent heat of both components is ${P.lambda} MJ/kmol.  `
      + "Calculate the reflux, the vapour leaving the top stage and the heat removed in the condenser in kW.",
  },
  {
    n: 3, title: "Feed state and the reboiler duty",
    statement: "The column of Problem 2 is fed as a saturated liquid; the liquid entering the reboiler "
      + "is saturated, the boil-up leaves as a saturated vapour, the latent heats are equal and the shell "
      + "loses no heat.  Calculate the reboiler duty.  The feed is then changed to a saturated vapour at "
      + "the same flow, "
      + "composition and pressure, with the same distillate flow and reflux ratio: calculate the new "
      + "reboiler duty and the new condenser duty.",
  },
  {
    n: 4, title: "A redundant specification",
    statement: `For a column with ${P.spec.F} kmol/h of feed at ${P.spec.z * 100} mol % of the light component, `
      + `a proposal specifies a distillate flow of ${P.spec.D} kmol/h, a distillate purity of ${P.spec.xD * 100} mol % `
      + `and a bottoms purity of ${P.spec.xB * 100} mol % of the light component.  State whether the three `
      + "specifications are admissible, and which pairs of them would be.",
  },
  {
    n: 5, title: "Operating lines above and below the feed",
    statement: `The column of Problem 2 is fed as a saturated liquid.  Write the operating line above the `
      + "feed, y = f(x), and the line below it.  Calculate the vapour composition y that goes with "
      + `a liquid x of ${P.xAbove * 100} mol % of the light component above the feed, and the one that goes `
      + `with ${P.xBelow * 100} mol % below it.  Show that the two lines meet at the composition of the feed.`,
  },
];
