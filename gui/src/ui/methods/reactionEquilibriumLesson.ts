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
  The chapter "Reaction equilibrium", as DATA (tool id `reaction-equilibrium`, the
  entry chapter of the node "Chemical equilibrium" of Thermodynamics; BACKLOG
  C747, design docs/design/c747-entry-chapters.md P5).

  THE TASK, in one sentence: say how far a reaction goes at fixed temperature
  and pressure: the extent that replaces the amounts, the slope of the Gibbs
  energy along it, the equilibrium constant that makes the slope zero, the
  quotient that says which way a mixture moves, and the element balances that
  count the independent reactions; read on the water-gas shift reaction.

  The chapter FOUNDS four concepts (stoichiometric coefficient, reaction Gibbs
  energy, reaction quotient, Le Chatelier's principle).  The extent of reaction
  keeps its home in the reactor-balances chapter and is linked; the equilibrium
  constant is homed here (moved from the standard-state chapter by C747 M5).  The curve of G against the extent is drawn from a recorded run
  (figureRowsRecorded.json, H and S of the mixtures along the reaction).

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Two runs stand under it, read by
  reactionEquilibriumFacts.ts: steady/gibbs/gibbs01_water_gas_shift (the Gibbs
  reactor: composition and element potentials) and
  props/gibbs/reactionEquilibrium01_water_gas_shift_K (reactionGibbs: dH, dS, dG
  and ln K at seven temperatures).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const REACTION_OPENING = "A feed of carbon monoxide and water, held at one temperature and one pressure, "
  + "turns partly into carbon dioxide and hydrogen and then stops changing.  The composition it stops at is not "
  + "chosen by the reactor; it is the one for which the Gibbs energy of the contents is smallest.  Four quantities "
  + "describe the question for every reaction of every later chapter: one number, the extent, that replaces the "
  + "amounts of all the species; the slope of the Gibbs energy along it; the equilibrium constant, the one number "
  + "of the reaction that depends on temperature alone; and the quotient, which compares a given mixture with the "
  + "constant and says which way the mixture moves.  The chapter reads them on one reaction, solved by two "
  + "independent routes of the engine that meet at one number.";

export const REACTION_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Species, stoichiometry and the extent",
    defines: [
      { id: "stoichiometric-coefficient", name: "Stoichiometric coefficient",
        terms: ["stoichiometric coefficient", "stoichiometric coefficients", "stoichiometric number", "stoichiometric numbers"] },
    ],
    body: "The system is the contents of a closed vessel at fixed temperature and pressure: four gases, carbon monoxide, "
      + "water, carbon dioxide and hydrogen, and nothing crosses the boundary while the reaction runs.  The reaction "
      + "is written once, with a stoichiometric coefficient for each species, negative for a reactant and positive for "
      + "a product.  The amounts of the four species then change together: each moves from its initial amount by its "
      + "coefficient times one number, the {@extent-of-reaction|extent of reaction}.  Four amounts are replaced by one "
      + "unknown.  The page reads the equilibrium amounts of the Gibbs reactor, takes the initial amounts from the "
      + "feed of the case, forms the extent of each species by one division, and shows that the four divisions give "
      + "the same number: the coefficients are consistent with the amounts the engine found.",
    formula: String.raw`n_i = n_i^{0} + \nu_i\, \xi \qquad \xi = \frac{n_i - n_i^{0}}{\nu_i}`,
    where: [
      { sym: "n_i", means: "Amount of species i in the vessel.", unit: "kmol/h" },
      { sym: "n_i^{0}", means: "Initial amount of species i, the feed of the case.", unit: "kmol/h" },
      { sym: "\\nu_i", means: "Stoichiometric coefficient of species i: negative for a reactant, positive for a product.", unit: "-" },
      { sym: "\\xi", means: "Extent of reaction.", unit: "kmol/h" },
    ],
    note: "The coefficients and the feed are the page's declaration, held to the case's reaction record and feed file by a test; "
      + "the amounts are the Gibbs reactor's own, a mole fraction times the outlet flow.",
  },
  {
    n: 2,
    title: "The Gibbs energy along the extent",
    defines: [
      { id: "reaction-gibbs-energy", name: "Reaction Gibbs energy",
        terms: ["reaction Gibbs energy", "Gibbs energy of reaction"] },
    ],
    body: "At fixed temperature and pressure the {@gibbs-energy|Gibbs energy} of the contents is a function of the extent "
      + "alone.  Its slope along the extent is the reaction Gibbs energy: the sum of the stoichiometric coefficient "
      + "times the {@chemical-potential|chemical potential} of each species.  A positive slope means that G falls as the extent "
      + "decreases, a negative one that it falls as the extent grows; the vessel settles where the slope is zero.  The figure "
      + "draws the curve, its slope at three points and the reason its lowest point lies between the two ends: the "
      + "products mix with what is left of the reactants.  The "
      + "Gibbs reactor of the engine finds that point through its element potentials: the chemical potential of "
      + "each species is the sum over its atoms of the number of atoms times the potential of the element.  "
      + "The page forms the four chemical potentials from the element potentials of the run, "
      + "multiplies each by its coefficient and adds: the sum is zero, and it must be, because the reaction is the "
      + "balanced combination of the elements, shown beside it as a sum over the atoms of each element.",
    formula: String.raw`\Delta_r G \equiv \left(\frac{\partial G}{\partial \xi}\right)_{T,P} = \sum_i \nu_i\, \mu_i \qquad \mu_i = \sum_e a_{ie}\,\lambda_e`,
    where: [
      { sym: "\\Delta_r G", means: "Reaction Gibbs energy: the slope of the Gibbs energy along the extent.", unit: "J/mol" },
      { sym: "G", means: "Gibbs energy of the contents.", unit: "J" },
      { sym: "\\mu_i", means: "Chemical potential of species i.", unit: "J/mol" },
      { sym: "a_{ie}", means: "Number of atoms of element e in a molecule of species i.", unit: "-" },
      { sym: "\\lambda_e", means: "Element potential of element e, the engine's.", unit: "J/mol" },
    ],
    note: "The element potentials are the engine's numbers; every chemical potential on the page is a declared sum over atoms, "
      + "marked page.  The same four numbers are read in the chapter on the Gibbs energy and the chemical potential.",
  },
  {
    n: 3,
    title: "The equilibrium constant from the chemical potentials",
    defines: [
      { id: "equilibrium-constant", name: "Equilibrium constant",
        terms: ["equilibrium constant", "equilibrium constants"] },
    ],
    body: "Each chemical potential is its value in the standard state plus R T times the logarithm of the activity.  "
      + "Substituted into the slope, the standard parts collect into the standard reaction Gibbs energy and the "
      + "logarithms into the logarithm of the quotient of the activities.  At equilibrium the slope is zero, so the "
      + "quotient takes one value that depends on temperature alone: the equilibrium constant.  "
      + "Two routes of the engine reach it independently.  The reaction-pricing operation forms the standard reaction "
      + "enthalpy and {@entropy|entropy} from the formation data of the four species and gives the standard Gibbs energy and "
      + "the logarithm of K at seven temperatures; the Gibbs reactor never forms K, it minimizes G.  At 800 K the "
      + "quotient of the reactor's equilibrium mole fractions equals the exponential of the logarithm of K from "
      + "the other route.  For an ideal gas the activity of a species is its {@partial-pressure|partial pressure} over the standard "
      + "pressure, and for a reaction that leaves the number of moles unchanged the pressure drops out of the quotient.  "
      + "The {@vant-hoff-equation|van 't Hoff equation} gives the slope of ln K against the reciprocal temperature: the page forms "
      + "that slope between two temperatures of the table and sets it beside the standard enthalpy of the run.",
    formula: String.raw`\Delta_r G = \Delta_r G^{\circ} + R\,T \ln Q \qquad \Delta_r G^{\circ} = -R\,T \ln K \qquad \Delta_r G^{\circ} = \Delta_r H^{\circ} - T\,\Delta_r S^{\circ}`,
    where: [
      { sym: "\\Delta_r G^{\\circ}", means: "Standard reaction Gibbs energy, at the standard pressure and the temperature of the reaction.", unit: "J/mol" },
      { sym: "\\Delta_r H^{\\circ}", means: "Standard reaction enthalpy.", unit: "J/mol" },
      { sym: "\\Delta_r S^{\\circ}", means: "Standard reaction entropy.", unit: "J/(mol K)" },
      { sym: "Q", means: "Quotient of the activities, each raised to its stoichiometric coefficient.", unit: "-" },
      { sym: "K", means: "Value of the quotient at equilibrium.", unit: "-" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature.", unit: "K" },
    ],
    note: "The seven values of the table are the engine's; K, the check of the standard Gibbs energy against H minus T S, the "
      + "quotient of the reactor's composition and the slope of ln K are the page's arithmetic.  The standard state is the ideal gas at one bar.",
  },
  {
    n: 4,
    title: "The quotient and the direction of change",
    defines: [
      { id: "reaction-quotient", name: "Reaction quotient",
        terms: ["reaction quotient", "quotient of the activities"] },
      { id: "le-chatelier", name: "Le Chatelier's principle",
        terms: ["Le Chatelier's principle", "Le Chatelier"] },
    ],
    body: "The reaction quotient is the product of the activities of the species, each raised to its stoichiometric "
      + "coefficient, evaluated on the mixture in hand.  Substituting the constant into the slope gives the slope as "
      + "R T times the logarithm of the quotient over the constant: the sign says which way the mixture moves.  A quotient "
      + "below the constant gives a negative slope and the extent grows; above it, the extent falls; equal to it, the "
      + "mixture rests, at the crossing of the two lines of the figure.  Le Chatelier's principle is the same statement read for a disturbance of a mixture at rest: "
      + "adding a product raises the quotient above the constant and the reaction turns back; adding a reactant "
      + "lowers it and the reaction goes forward.  A rise of temperature moves the constant instead, in the direction "
      + "the standard enthalpy gives: K falls on heating for an exothermic reaction, so a mixture at rest "
      + "finds a quotient above the new constant and turns back; cooling does the reverse.  A change of pressure moves the quotient only through "
      + "the sum of the coefficients, which is zero here.  The page takes the equilibrium amounts of the reactor, adds a "
      + "declared amount of one species and evaluates the quotient and the slope: the sign comes out as the principle states.",
    formula: String.raw`Q = \prod_i a_i^{\nu_i} \qquad \Delta_r G = R\,T \ln\frac{Q}{K}`,
    where: [
      { sym: "Q", means: "Reaction quotient of the mixture in hand.", unit: "-" },
      { sym: "K", means: "Equilibrium constant at the temperature of the mixture.", unit: "-" },
      { sym: "a_i", means: "Activity of species i; for an ideal gas, the partial pressure over the standard pressure.", unit: "-" },
      { sym: "\\nu_i", means: "Stoichiometric coefficient of species i.", unit: "-" },
    ],
    note: "The mixtures of the table are the page's declarations: the engine's equilibrium composition and the same plus one "
      + "declared addition.  They are not states of the engine, and the page forms the slope on them by the formula above.",
  },
  {
    n: 5,
    title: "Several reactions and the element balances",
    body: "A reaction must conserve every element: the stoichiometric coefficients, weighted by the atoms of each species, "
      + "add to zero for each element.  Written for all the elements at once, the balances are a matrix of atoms "
      + "multiplying the vector of coefficients and giving zero.  The number of independent reactions among S species "
      + "is S minus the rank of the matrix of atoms: each independent reaction is a vector of coefficients that the "
      + "{@element-balance|element balances} leave free.  Four species made of three elements give one reaction, the one of the chapter, "
      + "and the extent is then one number.  A larger set of species gives more, and the equilibrium amounts do not "
      + "depend on which independent set of reactions is written; the element potentials of the second step are the "
      + "form that never writes one.  The page forms the three sums of the balance for the reaction of the chapter and the rank of "
      + "the matrix from the declared atoms.",
    formula: String.raw`\sum_i a_{ie}\,\nu_i = 0 \quad (e = 1,\dots,E) \qquad R = S - \operatorname{rank}(\mathrm{A})`,
    where: [
      { sym: "a_{ie}", means: "Number of atoms of element e in a molecule of species i.", unit: "-" },
      { sym: "\\nu_i", means: "Stoichiometric coefficient of species i.", unit: "-" },
      { sym: "e", means: "Index of an element.", unit: "-" },
      { sym: "E", means: "Number of elements.", unit: "-" },
      { sym: "S", means: "Number of species.", unit: "-" },
      { sym: "R", means: "Number of independent reactions.", unit: "-" },
      { sym: "\\mathrm{A}", means: "Matrix of atoms, one row per element and one column per species.", unit: "-" },
    ],
    note: "The atoms are the case's own declaration (the reactor's species block), held to it by a test; the sums and the rank are the page's.",
  },
  {
    n: 6,
    title: "Where the subject divides",
    body: "The reaction of the chapter is an ideal gas at one temperature and its answer is one number, the constant, and one "
      + "composition.  The next questions are the heat the reaction releases and how it changes with temperature, the "
      + "equilibrium composition over a grid of temperature and pressure, the choice among the reactions the species permit, "
      + "the solution of the minimization, a reaction that is far from equilibrium because it is slow, and a reaction "
      + "among ions.  The table names where each is treated.",
  },
];

export interface ReactionVariant { id: string; question: string; answer: string; chapters: readonly import("./registry.js").MethodToolId[]; where: string }

export const REACTION_VARIANTS: readonly ReactionVariant[] = [
  { id: "heat", question: "The heat of the reaction at another temperature",
    answer: "The standard enthalpy follows the heat capacities of the species; the constant of this chapter moves with it by the van 't Hoff relation.",
    chapters: ["reaction-enthalpy", "standard-state"], where: "" },
  { id: "maps", question: "The composition over a grid of temperature and pressure",
    answer: "The same minimization is repeated on a grid and the equilibrium composition is drawn against both variables.",
    chapters: ["equilibrium-landscapes"], where: "" },
  { id: "pathways", question: "Which reactions to write among the species permitted",
    answer: "Equilibrium over the declared reactions is set against every pathway the species allow.",
    chapters: ["declared-pathways"], where: "" },
  { id: "potentials", question: "How the minimization is solved",
    answer: "Newton's method on the element potentials, with the iterations of a live run.",
    chapters: ["element-potential"], where: "" },
  { id: "approach", question: "A reactor that does not reach equilibrium",
    answer: "The approach temperature and its sign turn the equilibrium composition into a stated distance from it.",
    chapters: ["approach-to-equilibrium"], where: "" },
  { id: "rate", question: "A reaction that is far from equilibrium",
    answer: "The rate, not the constant, then sets the composition; the reactor chapters compare conversion, equilibrium and kinetic models.",
    chapters: ["reactor-ladder"], where: "" },
  { id: "ions", question: "A reaction among ions in water",
    answer: "The activities are on the molality scale and the charge balance joins the element balances.",
    chapters: ["ionic-solutions"], where: "" },
];

export const REACTION_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "one-reaction",
    title: "One reaction of ideal gases",
    body: "Both runs price the four species as ideal gases at one bar.  A real mixture carries {@fugacity|fugacity} coefficients in the "
      + "quotient, a liquid or a solid carries its own standard state, and the reactions of those are read in the later chapters.",
  },
  {
    id: "recorded-curve",
    title: "The curve of the Gibbs energy is a recorded run",
    body: "The enthalpy and the entropy of the mixtures between the feed and full conversion were computed by the engine at 800 K and "
      + "1 bar on the property package of the shift reaction, and the page forms G = H - T S from them.  The minimum marked on the curve is that of the "
      + "Gibbs reactor, which reaches it by another route.",
  },
  {
    id: "delta-nu",
    title: "The shift reaction leaves the pressure out",
    body: "The sum of the coefficients is zero, so the pressure drops out of the quotient and the example shows no pressure effect.  "
      + "A reaction that changes the number of moles moves with pressure; the maps of the chapter on equilibrium landscapes show it.",
  },
  {
    id: "declared-states",
    title: "The mixtures of the fourth step are declared",
    body: "A mixture with an added amount is not a state the engine computed.  The page evaluates the quotient and the slope on it "
      + "by the formulas of the chapter, and shows the direction that the formulas give.",
  },
  {
    id: "page-arithmetic",
    title: "Sums, ratios and logarithms on the page",
    body: "The extent of each species, the chemical potentials, K, the quotient, the slope of ln K and the rank of the matrix of atoms are "
      + "the page's arithmetic on the engine's numbers, marked so; they test the engine's numbers against the definitions, and nothing more.",
  },
];

export const REACTION_PROBLEM_DATA = {
  extent: { T: 500, dG0_kJ: -5.0, n0: 1.0 },
  direction: { K: 2.0, nA: 3.0, nB: 5.0, nC: 1.0 },
  temperature: { dH_kJ: -41.0, T1: 600, K1: 5.0, T2: 800 },
} as const;

export interface ReactionProblem { n: number; title: string; statement: string }
const R = REACTION_PROBLEM_DATA;
export const REACTION_PROBLEMS: readonly ReactionProblem[] = [
  {
    n: 1, title: "The extent of an isomerization",
    statement: `An ideal gas A turns into its isomer B at ${R.extent.T} K and the standard Gibbs energy of the reaction A to B is ${R.extent.dG0_kJ} kJ/mol.  `
      + `Calculate the equilibrium constant, and the extent and the mole fractions at equilibrium for a vessel that starts with ${R.extent.n0} mol of A and no B.`,
  },
  {
    n: 2, title: "Which way a mixture moves",
    statement: `The reaction A + B to C of ideal gases has a constant of ${R.direction.K} at the standard pressure.  A mixture holds ${R.direction.nA} mol of A, ${R.direction.nB} mol of B and `
      + `${R.direction.nC} mol of C at the standard pressure.  Calculate the quotient, say which way the reaction moves, and say what a rise of the total pressure does to the quotient.`,
  },
  {
    n: 3, title: "A constant at another temperature",
    statement: `An exothermic reaction has a standard enthalpy of ${R.temperature.dH_kJ} kJ/mol, taken constant, and a constant of ${R.temperature.K1} at ${R.temperature.T1} K.  `
      + `Calculate the constant at ${R.temperature.T2} K and say whether the equilibrium composition moves toward the products or the reactants.`,
  },
];
