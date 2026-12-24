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
  The text of the chapter "Equilibrium over declared reactions" (tool
  declared-pathways; C11, rewritten as a handbook chapter under C535,
  docs/design/c535-handbook-chapter.md): the opening paragraph, one step per
  quantity or method, the problems and the limits.

  Each relation is written as the engine evaluates it, read in
  src/unitOperations/reactor/EquilibriumReactor.cpp, GibbsReactor.cpp,
  PureSolidPhase.cpp and TemperatureApproach.H.  The worked examples and the
  figure are in DeclaredPathwaysTool.tsx; every number of them is the
  engine's, read from the run of the witness
  tutorials/steady/reactors/equil02_methanol_declared_pathways.

  THE PREMISE OF A DECLARED LIST IS THE AUTHOR'S.  Which reaction a catalyst
  makes fast and which it leaves frozen is kinetic knowledge the engine
  cannot check.  Nothing in this tree cites a source for the selectivity of
  any methanol catalyst, so the chapter states the exclusion as a premise and
  cites nothing for it: an invented citation turns an unsourced claim into a
  falsely sourced one.

  The numbers quoted in prose were measured on the witnesses
  `equil02_methanol_declared_pathways`,
  `equil03_ammonia_oxidation_declared_pathways` and
  `equil04_reforming_carbon_declared_pathways` with the native build on
  2026-09-27.  The figure runs equil02; equil03 and equil04 are further
  examples, run as cases.
\*---------------------------------------------------------------------------*/

import type { LessonStep, LessonLimit } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, LessonLimit };

/** The opening paragraph: the chapter's summary. */
export const PATHWAYS_OPENING = "A Gibbs reactor is specified by species and an equilibrium reactor by "
  + "reactions; both compute equilibrium from the same formation data, and they answer different questions. "
  + "The Gibbs reactor returns the composition of least Gibbs energy that conserves every atom of the feed, "
  + "with every transformation the species list permits open.  The equilibrium reactor moves along the "
  + "declared reactions only, \\(n = n_0 + \\nu^{\\top}\\xi\\), and drives each to its equilibrium constant "
  + "\\(K_j(T)\\).  A declared list that contains every independent reaction of the species set reproduces the "
  + "Gibbs reactor; a list from which one reaction is omitted gives a constrained minimum of the same Gibbs "
  + "energy, which cannot lie below the Gibbs result.  Omitting a reaction is a statement about the catalyst, "
  + "supplied by the author of the case and not checked by the engine.  An approach temperature "
  + "\\(\\lvert\\Delta T\\rvert\\) displaces each \\(K_j\\) from the reactor temperature; the engine assigns its "
  + "sign reaction by reaction from the way each reaction runs.  The figure is the engine's run of one "
  + "synthesis gas (70 H2 : 25 CO : 5 CO2, 50 bar) through three reactors: every pathway open, all three "
  + "independent reactions declared, and methanation omitted.";

export const PATHWAYS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Species list and reaction list",
    body: "A Gibbs reactor is specified by the candidate species with their atom counts, a temperature and a "
      + "pressure.  It returns the composition of least {@gibbs-energy|Gibbs energy} that conserves every atom of the feed, "
      + "and every transformation the species list permits is open to it (the atom inventory is built from "
      + "the feed in GibbsReactor.cpp).  An equilibrium reactor is specified by a list of reaction names from "
      + "constant/reactions, each a stoichiometry.  The outlet moves only along those reactions, "
      + "\\(n = n_0 + \\nu^{\\top}\\xi\\); the engine imposes this as the conservation laws that the declared "
      + "set leaves intact, and drives each declared reaction to its own {@equilibrium-constant|equilibrium constant} through the "
      + "{@residual|residual} \\(\\ln Q_j - \\ln K_j\\) (EquilibriumReactor.cpp).  Every \\(K_j\\) comes from the same "
      + "formation data the Gibbs reactor minimizes over (pureSolidPhase::reactionEquilibrium, which is "
      + "Reaction::equilibrium itself for a reaction with no pure solid).  The engine evaluates \\(K_j\\) on "
      + "the ideal-gas rung and forms \\(Q_j\\) from mole fractions and the pressure ratio \\(P/P^\\circ\\); "
      + "with the declared {@fugacity|fugacity} model idealGas the textbook relation and the engine's coincide.  The "
      + "engine solves for the logarithms of the outlet amounts and recovers \\(\\xi\\) from them, which "
      + "changes the route to the solution and leaves the equilibrium unchanged; a species at "
      + "\\(10^{-14}\\) of the feed is resolved and not lost to a subtraction.",
    formula: String.raw`\min_{n \ge 0}\; \dot G(T,P,n) \quad \text{subject to} \quad A\,n = b
\qquad\text{versus}\qquad
n = n_0 + \nu^{\top}\xi, \quad \sum_i \nu_{ji}\,\ln\frac{y_i\,P}{P^{\circ}} = \ln K_j(T)`,
    where: [
      { sym: "\\dot G", means: "the total Gibbs energy flow of the outlet mixture, the function the Gibbs reactor "
        + "minimizes", unit: "J/s" },
      { sym: "T", means: "the temperature of the reactor and of the stream that leaves it", unit: "K" },
      { sym: "P", means: "the reactor pressure", unit: "Pa" },
      { sym: "n", means: "the vector of outlet molar flows, one entry per species", unit: "mol/s" },
      { sym: "A", means: "the atom matrix: one row per element, one column per species, each entry the "
        + "count of that element in that species (the `atoms ( ... )` list of the case)",
        unit: "atoms per molecule" },
      { sym: "b", means: "the atom inventory of the feed, element by element", unit: "mol/s of atoms" },
      { sym: "n_0", means: "the feed's molar flows, species by species", unit: "mol/s" },
      { sym: "\\nu", means: "the stoichiometric matrix of the declared reactions: one row per reaction, "
        + "one column per species, negative for a reactant and positive for a product" },
      { sym: "\\xi", means: "the vector of reaction extents, one per declared reaction; negative for a "
        + "reaction that runs backward from the feed", unit: "mol/s" },
      { sym: "\\nu_{ji}", means: "the {@stoichiometric-coefficient|stoichiometric coefficient} of species i in reaction j" },
      { sym: "i", means: "the species index" },
      { sym: "j", means: "the reaction index, over the declared reactions only" },
      { sym: "y_i", means: "the outlet mole fraction of species i" },
      { sym: "P^{\\circ}", means: "the standard pressure of the formation data, 1 bar", unit: "Pa" },
      { sym: "K_j", means: "the equilibrium constant of reaction j at T, exp(−ΔG°_j / RT), from the "
        + "species' formation data on the ideal-gas rung" },
    ],
    note: "The species list and the reaction list are statements about kinetics at two resolutions.  A "
      + "species left off the Gibbs list cannot form however favorable its formation is.  A reaction left "
      + "off the equilibrium reactor's list cannot run however favorable it is, even when every species it "
      + "involves is present: the second statement can retain methane in the problem and close the pathway "
      + "that produces it.",
  },
  {
    n: 2,
    title: "Independent reactions and the complete set",
    body: "A set of \\(N\\) species over elements whose balances have rank \\(\\mathrm{rank}(A)\\) admits "
      + "\\(R = N - \\mathrm{rank}(A)\\) independent reactions.  The witness carries six species (CO, H2, "
      + "methanol, water, CO2, CH4) over three elements, hence three independent reactions: methanol "
      + "synthesis, the water-gas shift and methanation.  Its `complete` reactor declares all three, and its "
      + "outlet is the outlet of the Gibbs reactor: the same methanol mole fraction, 1.76 × 10⁻¹⁰, and every "
      + "species in agreement to ten significant figures (Example 1).  A further reaction declared on the "
      + "same species is a linear combination of the three and is refused as linearly dependent.  The "
      + "equality of the two outlets verifies the equilibrium reactor against the Gibbs reactor; a "
      + "difference found when a reaction is omitted is therefore due to the omission and not to two "
      + "solvers.",
    formula: String.raw`R = N - \mathrm{rank}(A) = 6 - 3 = 3`,
    where: [
      { sym: "R", means: "the number of independent reactions a species set admits" },
      { sym: "N", means: "the number of species in the list" },
      { sym: "\\mathrm{rank}", means: "the rank of a matrix: here, the number of independent {@element-balance|element "
        + "balances}" },
    ],
  },
  {
    n: 3,
    title: "A declared list as a constrained minimum",
    body: "The `declared` reactor keeps methanol synthesis and the shift and omits methanation.  The "
      + "omission is a statement that, at these conditions and over this bed, the pathway that makes methane "
      + "is too slow to matter.  The statement is the author's; the engine does not check it and computes "
      + "its consequence, equilibrium along the declared pathways only.  At 525 K and 50 bar the difference "
      + "is a different product and not a correction.  With every pathway open the equilibrium is methane "
      + "and water, \\(y_{\\mathrm{CH_4}} = 0.451\\) and methanol \\(1.8 \\times 10^{-10}\\).  With "
      + "methanation omitted the reactor converts 61 % of the carbon monoxide fed to methanol and forms no "
      + "methane (Example 2).  Every outlet the declared list reaches conserves every atom, so it is an "
      + "outlet the Gibbs reactor can also reach; the reverse does not hold once a reaction is omitted.  The "
      + "minimum of \\(\\dot G\\) over a subset cannot lie below the minimum over the whole set, so the declared "
      + "equilibrium is a constrained minimum of the same \\(\\dot G\\) and the Gibbs result is its lower bound.",
    formula: String.raw`\xi_\mathrm{methanation} \equiv 0
\qquad\implies\qquad
\min_{\xi}\; \dot G\!\left(T,P,\,n_0 + \nu^{\top}\xi\right) \;\ge\; \min_{n \ge 0,\; A n = b} \dot G(T,P,n)`,
    where: [
      { sym: "\\xi_\\mathrm{methanation}", means: "the extent of the methanation reaction, fixed at zero by "
        + "leaving the reaction off the list", unit: "mol/s" },
    ],
    note: "The division of labor is fixed: experience decides which pathways exist and thermodynamics "
      + "decides where each of them stops.  Equilibrium arithmetic cannot show that a catalyst is "
      + "selective, and plant experience cannot show where a reaction's equilibrium lies.",
  },
  {
    n: 4,
    title: "Approach temperature of a declared reaction",
    body: "A bed that falls short of the equilibrium of its own pathways is described by "
      + "`temperatureApproach`, a magnitude \\(\\lvert\\Delta T\\rvert\\); a negative value is refused by "
      + "name (EquilibriumReactor.cpp).  The engine assigns the direction to each declared reaction "
      + "separately.  It first solves the true equilibrium at the physical \\(T\\), reads from the sign of "
      + "\\(\\xi_j^{0}\\) which way each reaction runs from this feed, and takes the enthalpy of reaction as "
      + "it runs: a reaction exothermic as it runs has its \\(K\\) evaluated at \\(T + \\lvert\\Delta T"
      + "\\rvert\\), one endothermic as it runs at \\(T - \\lvert\\Delta T\\rvert\\).  The rule has one "
      + "home, shared with the Gibbs reactor (TemperatureApproach.H, fromThermicity).  A reaction whose "
      + "direction cannot be established takes the positive sign, and the run announces it.  On the witness "
      + "the shift runs backward, since the feed carries CO2 and no water, so as it runs it is endothermic "
      + "and its \\(K\\) is evaluated below \\(T\\); methanol synthesis, exothermic and running forward, has "
      + "its \\(K\\) evaluated above \\(T\\) (Example 3).  The reactor stays at \\(T\\); only each \\(K\\) "
      + "moves, and the temperature at which each \\(K\\) was taken is published as `T_Kp_<name>`.  With "
      + "20 K the conversion of methanol synthesis falls from 0.610 to 0.442.  The Gibbs reactor's "
      + "approach applies one sign to the whole transformation; the equilibrium reactor evaluates the "
      + "sign per reaction.",
    formula: String.raw`K_j \;\to\; K_j\!\left(T + s_j\,\lvert\Delta T\rvert\right),
\qquad
s_j = \begin{cases} +1 & \xi_j^{\,0}\,\Delta H_j < 0 \\ -1 & \xi_j^{\,0}\,\Delta H_j > 0 \end{cases}`,
    where: [
      { sym: "\\Delta T", means: "the declared approach, a magnitude: global on the unit or per reaction in "
        + "constant/reactions (0 exempts a reaction)", unit: "K" },
      { sym: "s_j", means: "the sign the engine assigns reaction j; it is never declared by the author" },
      { sym: "\\xi_j^{\\,0}", means: "the extent reaction j reaches at the true equilibrium at the "
        + "physical T (the probe solve); its sign is the direction the reaction runs from this feed",
        unit: "mol/s" },
      { sym: "\\Delta H_j", means: "the enthalpy of reaction j as written, at the physical T, on the "
        + "ideal-gas rung on which its K is priced; by {@vant-hoff-equation|van 't Hoff} its sign is the sign of d ln K_j / dT",
        unit: "J/mol" },
    ],
    note: "The sign is read per reaction and not jointly.  In a coupled set a shift of one K moves the "
      + "extents of the others as well, and the engine says so in its announcement.  The Gibbs reactor, "
      + "which has no reaction list, reads one thermicity for the whole transformation and applies one "
      + "sign to all of it.",
  },
  {
    n: 5,
    title: "Declared lists and the Gibbs bound",
    body: "A declared list gives the consequence of a premise exactly and does not establish the premise.  "
      + "Where methanation runs on the bed, whether through another catalyst, a hotter spot or a poisoned "
      + "promoter, the declared equilibrium is not a conservative estimate; it answers a question the plant "
      + "is not asking.  The Gibbs result on the same feed is the bound that gives the thermodynamic "
      + "outcome when the kinetics no longer protect the declared {@selectivity|selectivity}, and the distance between "
      + "the two columns of the figure measures the premise the declared list makes.",
    note: "The single-reaction equilibrium across temperature and pressure is the subject of the chapter on "
      + "equilibrium landscapes; the present chapter is the level above it, where the choice of which "
      + "reactions equilibrate is made by the author of the case.",
  },
];

export const PATHWAYS_LIMITS: readonly LessonLimit[] = [
  {
    id: "premise-not-cited",
    title: "Source of the exclusion",
    body: "No measured selectivity of a methanol catalyst is used here, and the chapter does "
      + "not claim one.  Methanation is omitted from the list because the chapter needs a pathway to close, "
      + "and the witness says so in its own header.  A design cites the catalyst's measured selectivity at "
      + "the operating point.",
  },
  {
    id: "ammonia-oxidation",
    title: "Ammonia oxidation",
    body: "The witness `equil03_ammonia_oxidation_declared_pathways` poses the same three questions for ten "
      + "per cent ammonia in air at 1100 K and 5 bar.  With every pathway open the Gibbs reactor burns the "
      + "ammonia to nitrogen, y_N₂ = 0.742 with NO at 6.8 × 10⁻⁵, and the complete set (both routes, "
      + "5 − 3 = 2) reproduces it to the last printed digit, the ammonia at 5.7 × 10⁻¹⁸ included.  Declaring "
      + "the NO route alone, 4 NH₃ + 5 O₂ → 4 NO + 6 H₂O, closes the N₂ route and with it every path to "
      + "nitrogen, the decomposition of NO included; the answer is then y_NO = 0.098 with all of the ammonia "
      + "converted.  The exclusion is again a premise, and the chapter cites no catalyst for it.  The engine "
      + "prices the declared route at ln K = 121.5 at 1100 K (Reaction::equilibrium), and the ammonia it "
      + "leaves is 1.7 × 10⁻¹⁴ of the outlet; the value is recomputed by hand from "
      + "4 ln y_NH₃ = 4 ln y_NO + 6 ln y_H₂O − 5 ln y_O₂ + ln(P/P°) − ln K.  The equilibrium reactor "
      + "solves for the logarithms of the amounts "
      + "(EquilibriumReactor.cpp), where 10⁻¹⁴, or 10⁻³⁰⁰, is an ordinary number; a formulation in the "
      + "extents themselves loses such an amount to a subtraction.  The chapter on {@operating-window|operating windows} sets this pair beside those of methanol and ethylene oxide.",
  },
  {
    id: "carbon-formation",
    title: "Carbon formation in steam reforming",
    body: "The witness `equil04_reforming_carbon_declared_pathways` poses the same three questions for "
      + "methane and steam at a steam-to-carbon ratio of 1.0, 900 K and 1 bar.  Graphite is a species with a "
      + "phase of its own: its record states `referenceState pureSolid;`, so it is priced at activity one, "
      + "with no mole fraction and no mixing term, and enters each equilibrium constant only through its "
      + "pure-solid standard Gibbs energy (PureSolidPhase.cpp; the residual of EquilibriumReactor.cpp omits "
      + "it from ln Q).  With every pathway open the Gibbs reactor deposits 0.217 mol of graphite per mol of "
      + "methane fed, 21.7 % of the carbon.  The complete set, reforming, the shift and methane cracking, "
      + "CH₄ → C + 2 H₂ (6 − 3 = 3), reproduces it, gas and graphite, to the printed digits.  The Boudouard "
      + "reaction, 2 CO → C + CO₂, is cracking − reforming + shift; declared as well it is refused as "
      + "linearly dependent, and declared in place of cracking it gives the same outlet.  The engine decides "
      + "whether the solid appears as the Gibbs reactor does: it solves first without the solid, reads the "
      + "carbon activity \\(a_C\\) that the gas leaves, and deposits graphite only if \\(a_C > 1\\) "
      + "(EquilibriumReactor.cpp).  Here \\(a_C = \\exp[(\\mu_C - g_C)/RT]\\), with \\(\\mu_C\\) the "
      + "{@chemical-potential|chemical potential} of carbon implied by the equilibrated gas, \\(g_C\\) the molar Gibbs energy of "
      + "pure graphite, \\(R\\) the gas constant and \\(T\\) the reactor temperature; above one, "
      + "depositing carbon lowers the Gibbs energy.  With Boudouard and cracking left off the list, "
      + "keeping reforming and the shift, no graphite forms and the gas leaves \\(a_C = 1.580\\), published "
      + "as `activity_graphite`.  The value is recomputed by either route the list excludes: "
      + "\\(a_C = K_{crack}\\,p_{CH_4}/p_{H_2}^2\\) or \\(a_C = K_{boud}\\,p_{CO}^2/p_{CO_2}\\), each "
      + "\\(p\\) the outlet mole fraction times \\(P\\)/1 bar and each \\(K\\) that reaction's constant with "
      + "graphite at activity one.  \\(K_{crack}\\) = 3.228 at 900 K is the complete reactor's published "
      + "`Kp_methaneCracking`, and \\(K_{boud}\\) = 5.589 is the `Kp_boudouard` the same reactor publishes "
      + "when Boudouard is declared in place of cracking; both routes give 1.580, since reforming and the "
      + "shift are a complete set for the five gases.  The declared list does not say carbon cannot form: "
      + "the outlet is a gas supersaturated in carbon by a factor of 1.58.  It says the catalyst is "
      + "assumed not to form it, a metastable state the declaration asserts, and \\(a_C\\) measures that "
      + "assumption.  The chapter cites no catalyst for it.  At a steam-to-carbon ratio of 3.0, "
      + "\\(a_C\\) falls to 0.294, no carbon forms in either description and the declared list changes "
      + "nothing.",
  },
  {
    id: "slider-range",
    title: "Temperature range of the figure",
    body: "The figure's temperature is limited to 525-625 K.  Below about 450 K at 50 bar the Gibbs reactor "
      + "condenses water (its gas + liquid method emits a condensate stream) while the equilibrium reactor "
      + "is gas-only, so the columns would answer different questions.",
  },
  {
    id: "ideal-gas-at-fifty-bar",
    title: "Ideal-gas equilibrium constants at 50 bar",
    body: "Every equilibrium constant of the declared reactor is on the ideal-gas rung, so the witness "
      + "declares `fugacityModel idealGas` for both reactors; a real {@equation-of-state|equation of state} in the Gibbs reactor "
      + "alone would make the two columns answer different questions.  At 50 bar the ideal-gas treatment is "
      + "an approximation, and the case states it.",
  },
  {
    id: "no-number-here-is-calibrated",
    title: "Approach values",
    body: "The approach demonstrates the mechanism and is fitted to nothing.  A real approach comes from a "
      + "plant measurement on a specific catalyst at a specific point of its life, and the chapter "
      + "contains no measurement.",
  },
  {
    id: "isothermal-only",
    title: "Isothermal operation",
    body: "The equilibrium reactor holds T and publishes the duty that holds it; it operates isothermally only.  "
      + "The temperature rise of a methanol converter and the equilibrium limit it imposes belong to a "
      + "different chapter.",
  },
];

/** The problems at the foot of the chapter (optional; DEV.md 4c C158). */
export const PATHWAYS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "species-vs-reactions", steps: [1],
    q: "What specifies a Gibbs reactor, as opposed to an equilibrium reactor?",
    options: [
      "Reactions, where the equilibrium reactor is specified by species",
      "Species, where the equilibrium reactor is specified by reactions",
      "Both are specified by the same list",
      "Neither is specified by a list",
    ],
    correct: 1,
    feedback: "A Gibbs reactor receives the species, and every transformation they permit is open; an "
      + "equilibrium reactor receives named reactions and moves only along them.  Both lists are "
      + "statements about kinetics.",
  },
  {
    id: "complete-is-gibbs", steps: [2],
    q: "What is the outlet of an equilibrium reactor that declares every independent reaction of the species set?",
    options: [
      "It differs from the Gibbs reactor's outlet",
      "It equals the Gibbs reactor's outlet",
      "The run is rejected",
      "The pressure becomes irrelevant",
    ],
    correct: 1,
    feedback: "The number of independent reactions is the number of species minus the rank of the element "
      + "matrix; with all of them declared (three, on the witness) the outlets agree.",
  },
  {
    id: "who-supplies-premise", steps: [3],
    q: "Closing one pathway, such as methanation, is a statement about the catalyst.  Who supplies the statement and who computes its consequence?",
    options: [
      "The engine supplies it and the author computes the consequence",
      "The author supplies the premise from experience; the engine computes its consequence",
      "The engine supplies both",
      "Neither can be supplied",
    ],
    correct: 1,
    feedback: "Experience decides which pathways exist; thermodynamics decides where each stops.  The engine "
      + "cannot check the premise, and the difference on the witness is a different product.",
  },
  {
    id: "approach-direction", steps: [4],
    q: "How is the sign of the temperature approach decided for a declared reaction?",
    options: [
      "It is entered with a sign",
      "It is declared as a magnitude and the engine assigns the direction for each reaction from the true equilibrium and the reaction's enthalpy",
      "It is always positive",
      "It is the same for all reactions",
    ],
    correct: 1,
    feedback: "A negative value is refused by name; the engine reads which way each reaction runs and "
      + "combines it with the reaction's enthalpy, reaction by reaction and not jointly.",
  },
  {
    id: "declared-vs-gibbs", steps: [5],
    q: "Where methanation does run on the bed, what is the declared equilibrium that omits it?",
    options: [
      "A conservative estimate",
      "The answer to a question the plant is not asking",
      "Exactly the true outlet",
      "A Gibbs reactor",
    ],
    correct: 1,
    feedback: "A declared list gives the consequence of a premise exactly and does not establish the "
      + "premise; the Gibbs result on the same feed is the bound once the kinetics no longer protect the "
      + "selectivity.",
  },
];
