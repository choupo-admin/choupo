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
  The chapter "Process formulation", as DATA (tool id `process-formulation`,
  the entry chapter of the branch "Process formulation and balances";
  BACKLOG C747, design docs/design/c747-entry-chapters.md section 2, P1).

  THE TASK, in one sentence: before any equation is solved, state what a
  process problem is made of (a boundary, the streams that cross it, a
  basis, the unknowns, the specifications) and count whether it is posed.

  The chapter founds the concepts that every later chapter of the branch
  presupposes: the system boundary, the stream specification, the basis of
  calculation, steady state, the component and element balances, and the
  closure of a balance.  The count of degrees of freedom keeps its home in
  the chapter on the column until its move (design slice M1); this chapter
  marks it.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  The worked example is a live
  run of steady/flowsheets/tank01_two_feeds, read by processFormulationFacts.ts;
  the problems are balances of the page on the numbers of their own
  statements.  The liquid of the case is ideal, so the mixture carries a heat of
  mixing of zero: the page says so (Step 4 and the limits).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const FORMULATION_OPENING = "A process problem begins with a drawing, not with an equation.  A closed line is drawn "
  + "round the part of the plant that is to be studied, and everything that crosses the line is a stream: matter that "
  + "enters, matter that leaves.  Each stream is fixed by the flow of every component it carries and by two further "
  + "variables, its temperature and its pressure.  Some of these numbers are given, the specifications; the others are "
  + "the unknowns, and the problem is posed when the balances written on the line are as many as the unknowns, no more "
  + "and no fewer.  The smallest such problem is one tank with two feeds and one outlet, and it is enough to carry every "
  + "idea of the branch: what the boundary contains, what the basis is, what steady state allows, how a component and "
  + "an element are counted, how the energy of the streams is kept, how many numbers must be supplied, and how a "
  + "solved problem is checked.  The chapters that follow add one thing at a time to this tank: accumulation, "
  + "reaction, recycle and other units.";

export const FORMULATION_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Boundary and streams",
    defines: [
      { id: "system-boundary", name: "System boundary",
        terms: ["system boundary", "system boundaries"] },
    ],
    body: "The system boundary is the closed surface drawn round the part of the process under study.  What is "
      + "inside it is the system; what crosses it is a stream of matter, a heat or a shaft work.  The drawing is a "
      + "choice and the balances depend on it: a boundary round one tank gives the balances of the tank, a boundary "
      + "round the whole plant gives the balances of the plant, and a stream that is internal to the larger boundary "
      + "is a boundary stream of the smaller one.  A boundary should be drawn so that every stream that crosses it is "
      + "known or asked for, and so that nothing crosses it without being named.  In the example the boundary is "
      + "drawn round one tank; feed A and feed B enter, the outlet leaves, and no heat and no work cross.",
    note: "The drawing also fixes the sign convention of the balances: what enters is counted in, what leaves is "
      + "counted out, and the difference is what accumulates inside.  Section 3 sets the accumulation to zero.",
  },
  {
    n: 2,
    title: "Stream variables and the basis",
    defines: [
      { id: "stream-specification", name: "Stream specification",
        terms: ["stream specification", "stream specifications"] },
      { id: "basis-of-calculation", name: "Basis of calculation",
        terms: ["basis of calculation", "calculation basis"] },
    ],
    body: "A stream specification fixes the state of one stream: the molar flow of each of the \\(N_c\\) components "
      + "and two intensive variables, here the temperature \\(T\\) and the pressure \\(P\\).  That is \\(N_c + 2\\) "
      + "numbers, and a stream described by fewer is not defined: the engine stops on a feed whose temperature is "
      + "absent, as the live example below shows.  The flows may be given as component flows, or as a total flow "
      + "and a composition, which carry the same information; the conversion between them is arithmetic.  A basis of "
      + "calculation is the quantity on which the numbers are expressed: an hour of operation, a mole of feed, "
      + "a kilogram of product.  A balance written per hour on a flow of 2 kmol/h and the same balance written per "
      + "kmol of outlet are the same balance on two bases; the basis is chosen to make the arithmetic short and is "
      + "changed by multiplying every flow by one factor.",
    formula: String.raw`\dot n_s = \sum_{i=1}^{N_c} \dot n_{i,s}, \qquad x_{i,s} = \frac{\dot n_{i,s}}{\dot n_s}, \qquad \dot m_s = \sum_{i=1}^{N_c} M_i\,\dot n_{i,s}`,
    where: [
      { sym: "N_c", means: "Number of components of the mixture.", unit: "-" },
      { sym: "\\dot n_{i,s}", means: "Molar flow of component \\(i\\) in stream \\(s\\).", unit: "kmol/h" },
      { sym: "\\dot n_s", means: "Total molar flow of stream \\(s\\).", unit: "kmol/h" },
      { sym: "x_{i,s}", means: "Mole fraction of component \\(i\\) in stream \\(s\\).", unit: "-" },
      { sym: "M_i", means: "Molar mass of component \\(i\\).", unit: "kg/kmol" },
      { sym: "\\dot m_s", means: "Mass flow of stream \\(s\\).", unit: "kg/h" },
    ],
    note: "Mole and mass fractions describe one composition and are not interchangeable in a balance: the mole "
      + "fractions of a mixture sum to one, and so do the mass fractions, but \\(x_i\\) is not \\(w_i\\) unless "
      + "every molar mass is the same.",
  },
  {
    n: 3,
    title: "Balances at steady state",
    defines: [
      { id: "steady-state", name: "Steady state",
        terms: ["steady state", "steady-state", "steady operation"],
        not: ["quasi-steady-state", "quasi-steady state", "cyclic steady state"] },
      { id: "component-balance", name: "Component balance",
        terms: ["component balance", "component balances", "species balance", "species balances"] },
      { id: "element-balance", name: "Element balance",
        terms: ["element balance", "element balances", "atom balance", "atom balances"] },
    ],
    body: "A process is at steady state when no quantity inside the boundary changes with time; nothing accumulates, "
      + "so what enters in an hour leaves in that hour.  Written for the whole stream, the total balance is "
      + "\\(\\sum \\dot n_\\mathrm{in} = \\sum \\dot n_\\mathrm{out}\\) when no reaction changes the number of moles.  "
      + "A component balance states, for one component \\(i\\), that the moles of \\(i\\) that enter "
      + "equal the moles of \\(i\\) that leave, plus what a reaction forms and less what it consumes.  A tank with "
      + "no reaction has the reaction term zero, so each of the \\(N_c\\) components gives one equation and the "
      + "total balance is their sum, not a further independent equation.  An element balance counts the atoms "
      + "of each chemical element instead of the molecules: with \\(a_{ie}\\) atoms of element \\(e\\) in one "
      + "molecule of \\(i\\), the atoms of \\(e\\) in equal the atoms of \\(e\\) out.  It holds with or without a "
      + "reaction, because a reaction rearranges atoms and does not create them; the component balance holds "
      + "without a reaction only.  An inert component, one that enters and leaves unchanged, has a balance of its "
      + "own that is satisfied by the other balances only if its flows agree; it adds one equation and one "
      + "unknown, so it changes nothing in the count of Step 5.",
    formula: String.raw`\sum_{s\in\mathrm{in}} \dot n_{i,s} = \sum_{s\in\mathrm{out}} \dot n_{i,s}, \qquad \sum_{s\in\mathrm{in}} \sum_i a_{ie}\,\dot n_{i,s} = \sum_{s\in\mathrm{out}} \sum_i a_{ie}\,\dot n_{i,s}`,
    derivation: [
      { step: "The balance of any extensive quantity on the boundary: in, less out, plus generation, equals accumulation.",
        eq: String.raw`\text{in} - \text{out} + \text{generation} = \text{accumulation}` },
      { step: "At steady state the accumulation is zero; for a component that no reaction touches the generation is zero too.",
        eq: String.raw`\sum_{s\in\mathrm{in}} \dot n_{i,s} - \sum_{s\in\mathrm{out}} \dot n_{i,s} = 0` },
      { step: "The same statement for the atoms of an element, which holds whether the molecules react or not.",
        eq: String.raw`\sum_{s\in\mathrm{in}} \sum_i a_{ie}\,\dot n_{i,s} - \sum_{s\in\mathrm{out}} \sum_i a_{ie}\,\dot n_{i,s} = 0` },
    ],
    where: [
      { sym: "a_{ie}", means: "Number of atoms of element \\(e\\) in one molecule of component \\(i\\).", unit: "-" },
    ],
    note: "The balances in kg/h close in every case, reaction or not, because mass is conserved.  The balances in "
      + "kmol/h close only without a reaction; with one, the element balance is the check that survives.",
    leadsTo: {
      tool: "tank-response",
      toolLabel: "The tank in time",
      stepTitle: "Accumulation: the outlet flow is imposed",
      body: "Keep the accumulation term that steady state sets to zero and the same tank has a history: a ramp, a lag and a Bode point.",
    },
  },
  {
    n: 4,
    title: "The energy balance of the same boundary",
    body: "Energy crosses the same boundary with the streams and, where there are any, as heat and shaft work.  At "
      + "steady state the first law is the balance of the enthalpy flows: the enthalpy that enters with the feeds, "
      + "plus the heat supplied, equals the enthalpy that leaves with the outlet.  The tank of the example has "
      + "no heat and no work, so the enthalpy flow of the outlet equals the sum of those of the feeds, and "
      + "the outlet temperature is the one that makes it so; it is a result of the balance, not a number to be "
      + "guessed or averaged.  The enthalpy of each stream is the engine's, on the datum of the elements, so it "
      + "is negative; only differences have a meaning.  The liquid of this case is an ideal mixture, which "
      + "carries a heat of mixing of zero: water and ethanol do release heat on mixing in reality, and this run leaves it out, so the outlet it reports is a little cooler than the real one.",
    formula: String.raw`\sum_{s\in\mathrm{in}} \dot H_s + \dot Q = \sum_{s\in\mathrm{out}} \dot H_s`,
    where: [
      { sym: "\\dot H_s", means: "Enthalpy flow of stream \\(s\\).", unit: "kW" },
      { sym: "\\dot Q", means: "Heat supplied across the boundary, positive into the system; zero for an adiabatic tank.", unit: "kW" },
    ],
    leadsTo: {
      tool: "thermodynamic-system",
      toolLabel: "The thermodynamic system",
      stepTitle: "Energy balance of a steady flow device: enthalpy",
      body: "The chapter on the thermodynamic system derives the first law of a steady flow device and the "
        + "enthalpy of a stream; this chapter uses it on the tank and does not repeat it.",
    },
  },
  {
    n: 5,
    title: "Unknowns, equations and specifications",
    defines: [
      { id: "degrees-of-freedom", name: "Degrees of freedom",
        terms: ["degrees of freedom", "degree of freedom"] },
    ],
    body: "A problem is posed when the number of independent equations equals the number of unknowns.  The "
      + "count has three parts.  The variables are the \\(N_c + 2\\) numbers of every stream that crosses the "
      + "boundary.  The equations are the balances of Step 3 and Step 4, one for each component and one for the "
      + "energy, together with the rules of the unit itself: here the outlet pressure is the lowest inlet "
      + "pressure.  The specifications are the variables that must be given so that the rest follow: the number "
      + "of degrees of freedom of the problem is the number of variables less the number of "
      + "independent equations.  This count of specifications is not the count of the {@phase-rule|phase rule}, which gives "
      + "the number of intensive variables that can be changed independently while the phases of one "
      + "equilibrium state coexist; the two answer different questions and are never added.  For a "
      + "tank with \\(S\\) feeds the outlet adds \\(N_c + 2\\) unknowns and \\(N_c + 2\\) equations, so the "
      + "specifications are exactly the \\(S\\) feeds, \\(S\\,(N_c + 2)\\) numbers.  Fewer is an under-posed "
      + "problem, which the engine rejects by name; more is over-posed, and the extra numbers are either redundant "
      + "or in contradiction with the balances.  Counting is the first check of a problem statement, before any "
      + "number is computed.",
    formula: String.raw`N_\mathrm{spec} = N_\mathrm{var} - N_\mathrm{eq}, \qquad N_\mathrm{var} = (S + 1)(N_c + 2), \quad N_\mathrm{eq} = N_c + 2`,
    where: [
      { sym: "N_\\mathrm{spec}", means: "Number of specifications that must be given: the degrees of freedom of the problem.", unit: "-" },
      { sym: "N_\\mathrm{var}", means: "Number of variables of the streams that cross the boundary.", unit: "-" },
      { sym: "N_\\mathrm{eq}", means: "Number of independent equations: the component balances, the energy balance and the pressure rule.", unit: "-" },
      { sym: "S", means: "Number of feeds of the tank.", unit: "-" },
    ],
    note: "The count is for a tank without a reaction, a split or a heat duty.  A heat duty adds one variable and "
      + "no equation, a split adds one fraction as a specification, a reaction adds extents.  Whether the numbers "
      + "chosen are independent is a separate question: three flows that are tied by a balance count as two.",
  },
  {
    n: 6,
    title: "Closure of a solved problem",
    defines: [
      { id: "balance-closure", name: "Balance closure",
        terms: ["balance closure", "closure of the balance", "closure of the balances", "closure of a balance"] },
    ],
    body: "A solved problem is checked by its balance closure: the quantity that leaves, as a percentage of the "
      + "quantity that enters, for the total mass, for each component, for each element and for the energy.  A "
      + "closure of 100 % to the precision of the arithmetic is the check that the unknowns satisfy the "
      + "equations they were solved from.  It does not prove that the equations are the right ones: a model "
      + "with a wrong property closes as well.  The total can close while one component does not, because "
      + "an error in a composition leaves the total flow unchanged; every component and every element is therefore "
      + "checked on its own, and the check of the total alone is not enough.  The engine writes three reports for "
      + "every steady run, the mass balance, the element balance and the energy balance, and reads the closure of "
      + "each; a run whose closure is outside the {@convergence-criterion|tolerance} is not reported as converged.",
    formula: String.raw`\text{closure} = 100\,\frac{\text{out}}{\text{in}}\;\%`,
    note: "A closure far from 100 % is a defect of the data or of the model, never of the arithmetic: the "
      + "composition of a stream was mistyped, a stream was left out of the boundary, or a unit created or "
      + "removed matter.  A named stream carries any assumption that does so deliberately.",
  },
  {
    n: 7,
    title: "Where the subject divides",
    body: "The tank of this chapter contains no accumulation, no reaction and no recycle.  Each of these adds one term "
      + "or one stream to the balances of Step 3, and each has its own chapter of the branch.  The table "
      + "names what each changes and where it is treated; a variant that no chapter treats yet is named as such.",
  },
];

/** The variants, as data: the table of step 7 and a test read the cells. */
export interface FormulationVariant {
  id: string;
  variant: string;
  changes: string;
  /** Chapters that treat it; empty where none does. */
  chapters: readonly import("./registry.js").MethodToolId[];
  where: string;
}

export const FORMULATION_VARIANTS: readonly FormulationVariant[] = [
  { id: "accumulation", variant: "Accumulation: a tank that fills, empties or changes with time",
    changes: "The accumulation of Step 3 is not zero; each balance becomes a differential equation in time.",
    chapters: [], where: "Not yet written: the chapter on the response of a tank." },
  { id: "reaction", variant: "Reaction",
    changes: "A generation term, the stoichiometric coefficient times an extent, enters each component balance; "
      + "the element balance is unchanged.",
    chapters: ["reactor-balances"], where: "" },
  { id: "recycle", variant: "Recycle, purge and bypass",
    changes: "A stream leaves a unit and returns to an earlier one; the balances of the units are coupled and "
      + "are solved together or by cutting the loop at a tear stream.",
    chapters: ["tear-streams"], where: "" },
  { id: "units", variant: "Several units in series",
    changes: "The boundary of the plant contains the boundaries of its units; the streams between them cancel "
      + "in the plant balance and appear in each unit's.",
    chapters: ["case-assembly"], where: "" },
  { id: "separation", variant: "A separation: two products from one feed",
    changes: "The outlet is two streams and the split between them is a specification or a result of the "
      + "equilibrium of the unit.",
    chapters: ["column-system"], where: "" },
];

export const FORMULATION_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "ideal-liquid",
    title: "The liquid of the example is ideal",
    body: "The case declares an ideal liquid mixture.  Water and ethanol release heat on mixing in reality, and "
      + "this run leaves that heat out: the enthalpy flow in equals the enthalpy flow out with a heat of "
      + "mixing of zero, so the real outlet is warmer than the one reported.  The engine adds the heat of mixing "
      + "only when every pair of the activity model carries a calorimetric fit, and the log of the run announces "
      + "the omission.",
  },
  {
    id: "mixer-rules",
    title: "The rules of the mixer",
    body: "The pressure of the outlet and the adiabatic energy balance are rules of the unit, not laws of "
      + "nature: another unit gives the outlet another pressure or a declared duty.  The count of Step 5 is for "
      + "this unit; it is the page's, written for a tank with no reaction, no split and no duty.",
  },
  {
    id: "outlet-file",
    title: "The outlet file is a starting value",
    body: "The case carries a state file for the outlet, which the engine requires to exist and then overwrites "
      + "with the solution.  A number written there is not a specification and does not over-specify the "
      + "problem; the engine does not read it as one.",
  },
  {
    id: "closure-is-not-validity",
    title: "Closure is not validity",
    body: "A closure of 100 % shows that the balances hold on the numbers the model produced.  It does not show "
      + "that the model of the mixture is right; the validity of the properties is the subject of the "
      + "thermodynamic chapters.",
  },
  {
    id: "one-case",
    title: "One case, two components",
    body: "The example is one run of one case with two components and two feeds.  The statements of the "
      + "chapter hold for any number of components and feeds; the numbers belong to the run.",
  },
];

// ---- the problems: new states, the worked solution apart from the statement ----

export const FORMULATION_PROBLEM = {
  /** problem 1: two feeds of a binary mixture, kmol/h and mole fraction of the light component */
  a: { F: 150, x: 0.20 }, b: { F: 50, x: 0.60 },
  /** problem 2: a tank with several feeds */
  tank: { S: 3, Nc: 4 },
  /** problem 3: a solved tank reported with a defect */
  report: { f1: 80, x1: 0.25, f2: 40, x2: 0.70, out: 120, xOut: 0.45 },
} as const;

export interface FormulationProblem { n: number; title: string; statement: string }

const P = FORMULATION_PROBLEM;
export const FORMULATION_PROBLEMS: readonly FormulationProblem[] = [
  {
    n: 1, title: "Two feeds, one outlet",
    statement: `A tank without reaction receives ${P.a.F} kmol/h of a binary mixture with ${P.a.x * 100} mol % of the `
      + `light component and ${P.b.F} kmol/h of the same mixture with ${P.b.x * 100} mol %.  Calculate the flow and the `
      + "composition of the outlet at steady state, then restate the balance on a basis of 100 kmol of outlet.",
  },
  {
    n: 2, title: "Counting the specifications",
    statement: `A tank without reaction, split or duty receives ${P.tank.S} feeds of ${P.tank.Nc} components and has one `
      + "outlet.  Calculate the number of variables, the number of equations and the number of numbers that must be "
      + "given.  A proposal also specifies the total flow of the outlet: state whether the problem is still posed.",
  },
  {
    n: 3, title: "A closure that fails on one component",
    statement: `A report of a two-feed tank gives feed 1 of ${P.report.f1} kmol/h at ${P.report.x1 * 100} mol % of A, feed 2 of `
      + `${P.report.f2} kmol/h at ${P.report.x2 * 100} mol % of A, and an outlet of ${P.report.out} kmol/h at `
      + `${P.report.xOut * 100} mol % of A.  Calculate the closure of the total and of each component.  Assume that the three `
      + "flow rates are exact and that one composition is wrong.  Find every single correction consistent with the "
      + "balances, then say what additional information would identify the faulty analysis.",
  },
];
