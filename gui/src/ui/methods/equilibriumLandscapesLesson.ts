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
  The text of the chapter "Equilibrium composition maps and the temperature
  approach" (tool equilibrium-landscapes; C535, docs/design/
  c535-handbook-chapter.md): the opening paragraph, one step per quantity or
  method, the problems and the limits.

  Each relation is written as the engine evaluates it, read in
  src/propertyOps/GibbsMapOp.cpp (the sweep, the metrics, the tally),
  src/unitOperations/reactor/gibbsMethod/ElementPotential.cpp (the standard-
  state term at T + dT, the one-condensable branch),
  src/unitOperations/reactor/GibbsReactor.cpp (approachDirection) and
  src/propertyOps/ReactionGibbs.cpp (the standard Gibbs energy of a declared
  reaction).  The figure, the worked examples and the route table are in
  EquilibriumLandscapesTool.tsx; no number of this text was typed from a
  run: every value shown is read from a witness run in the browser.
\*---------------------------------------------------------------------------*/

import type { LessonStep, LessonLimit } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, LessonLimit };

/** The opening paragraph: the chapter's summary. */
export const LANDSCAPE_OPENING = "The equilibrium composition of a reacting mixture at a given temperature "
  + "\\(T\\) and pressure \\(P\\) is the composition of minimum Gibbs energy under the element balances.  "
  + "Mapped over a grid of \\(T\\) and \\(P\\), it gives a landscape: one curve of a chosen metric, a mole "
  + "fraction or an element yield, for each pressure.  Two signs fix the shape of an ideal-gas landscape, "
  + "that of the reaction enthalpy \\(\\Delta_r H\\) and that of the change in the number of gas "
  + "moles \\(\\Delta\\nu\\).  A temperature approach \\(|\\Delta T|\\) moves the chemistry to a shifted "
  + "temperature while the physical state stays at \\(T\\), so that the model reports a composition short of "
  + "equilibrium; its effect is, to first order, the local slope of the curve multiplied by \\(|\\Delta T|\\), and the "
  + "engine assigns its sign at every cell from the thermicity of the overall transformation.  The figure is "
  + "the engine's evaluation of five reaction systems, each a Gibbs minimization at every cell of its grid.  "
  + "The chapter closes with the standard Gibbs energy of three overall routes to ammonia.";

export const LANDSCAPE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Equilibrium composition by Gibbs minimization",
    body: "The property operation gibbsMap (GibbsMapOp.cpp) takes a list of species with their atom counts, a "
      + "feed, a temperature grid and a pressure grid, and at every cell of the grid minimizes the {@gibbs-energy|Gibbs "
      + "energy} of the mixture subject to the {@element-balance|element balances}.  The solution is the element-potential "
      + "kernel (ElementPotential.cpp) on an ideal-gas mixture.  One row per cell is written to a CSV file "
      + "with the approach used, a converged flag, the metric and the gas mole fraction of every species.  "
      + "The metric is one of two quantities: the gas-phase mole fraction \\(y_p\\) of a product, or the "
      + "element yield \\(Y_E\\), the fraction of the atoms of one element fed that leave in one product.  A "
      + "species conversion is refused by name where the species is also produced, since water in a reformer "
      + "would convert negatively.  For the water-gas shift the yield of carbon in CO₂ is the conversion of CO, "
      + "because every carbon atom enters as CO; for steam reforming the yield of carbon in CH₄ is the carbon "
      + "left unconverted, one minus the methane conversion.  Five systems are drawn, each a bundled case under "
      + "tutorials/props/gibbs with the species list and the feed of a steady Gibbs-reactor case of the "
      + "corpus: ammonia synthesis, the water-gas shift, methane steam reforming, methane combustion and "
      + "thermal NO.",
    formula: String.raw`Y_E = \frac{a_{E,p}\, n_p}{b_E}
\qquad\qquad y_p = \frac{n_p}{\sum_i n_i^{\mathrm{gas}}}`,
    where: [
      { sym: "Y_E", means: "the element yield: the fraction of the atoms of "
        + "element E that were fed and leave in the chosen product p.  For "
        + "the shift, with E = C and p = CO₂, it is the CO conversion",
        unit: "-" },
      { sym: "a_{E,p}", means: "the atom count of element E in one molecule "
        + "of product p, the entry of the atom matrix the case declares in "
        + "its `atoms ( ... )` list", unit: "atoms per molecule" },
      { sym: "n_p", means: "the equilibrium molar amount of product p in the "
        + "gas phase at that cell (a condensed liquid is not in it), or, for a product whose "
        + "record declares a pure solid, its deposit", unit: "mol" },
      { sym: "b_E", means: "the atoms of element E in the feed, computed from "
        + "the feed and the atom matrix, never declared", unit: "mol of atoms" },
      { sym: "y_p", means: "the other permitted metric: the gas-phase mole "
        + "fraction of product p at the cell", unit: "-" },
      { sym: "n_i^{\\mathrm{gas}}", means: "the equilibrium molar amount of "
        + "species i in the gas phase; the sum runs over every declared "
        + "species", unit: "mol" },
    ],
    note: "The species list is the only kinetic statement of the model.  The combustion landscape has no NO in "
      + "its list and the thermal-NO landscape has the same feed with NO added; the minimization does not "
      + "distinguish which of the two describes a flame.  A species not listed cannot form, however "
      + "favorable; a species listed forms wherever the minimization finds it lower in Gibbs energy.  "
      + "A second level, in which a declared reaction list replaces the species list and each reaction "
      + "carries its own approach, is the equilibriumReactor (EquilibriumReactor.cpp), treated in the "
      + "chapter on declared pathways.",
  },
  {
    n: 2,
    title: "Effect of temperature and pressure on the equilibrium",
    body: "Two derivatives fix the shape of an ideal-gas landscape, and both are signs readable from the "
      + "reaction before any solution.  By {@vant-hoff-equation|van 't Hoff}'s relation the {@equilibrium-constant|equilibrium constant} falls with "
      + "temperature for an exothermic reaction and rises for an endothermic one.  For an ideal gas the "
      + "constant in mole fractions carries the pressure to the power minus \\(\\Delta\\nu\\): a reaction that "
      + "makes fewer moles is favored by pressure, one that makes more is opposed, and one that conserves "
      + "moles is indifferent to it.  The five systems cover the table.  Ammonia synthesis is exothermic and "
      + "mole-reducing: the mole fraction falls with temperature and rises with pressure.  The shift is "
      + "exothermic and mole-conserving: the curves of all pressures coincide.  Steam reforming is "
      + "endothermic and mole-increasing: the methane left rises with pressure and falls with temperature.  "
      + "Methane combustion is complete until the temperature is high enough for CO₂ to dissociate, and the "
      + "dissociation makes moles, so that pressure holds the CO₂ together.  Thermal NO formation is "
      + "endothermic and mole-conserving: a rising curve that pressure hardly moves.  The Gibbs reactor "
      + "never forms \\(K\\); it minimizes \\(G\\).  The relations above are the shortest route to the two "
      + "signs, not the computation.  The chapter on {@operating-window|operating windows} sets these two signs beside the rate, the rival reactions and the heat of six industrial routes.",
    formula: String.raw`\left(\frac{\partial \ln K}{\partial T}\right)_P = \frac{\Delta_r H}{R\,T^{2}}
\qquad\qquad K_y = K \left(\frac{P}{P^\circ}\right)^{-\Delta\nu}`,
    where: [
      { sym: "K", means: "the equilibrium constant of the reaction in "
        + "activities; for the ideal gas of the kernel, in {@partial-pressure|partial "
        + "pressures} over the standard pressure", unit: "-" },
      { sym: "T", means: "the temperature of the cell, the abscissa of every "
        + "curve of the figure", unit: "K" },
      { sym: "P", means: "the pressure of the cell; each curve is one "
        + "pressure of the witness's grid", unit: "Pa" },
      { sym: "\\Delta_r H", means: "the enthalpy change of the "
        + "reaction, negative when it releases heat; its sign decides "
        + "whether the curve falls or rises with T", unit: "J/mol" },
      { sym: "R", means: "the gas constant", unit: "J/(mol K)" },
      { sym: "K_y", means: "the equilibrium constant written in mole "
        + "fractions, the quantity a landscape draws", unit: "-" },
      { sym: "P^\\circ", means: "the standard pressure the constant K refers "
        + "to", unit: "Pa" },
      { sym: "\\Delta\\nu", means: "the change in the number of gas moles "
        + "across the reaction as written: negative for ammonia synthesis, "
        + "zero for the shift and for NO formation, positive for reforming",
        unit: "-" },
    ],
    note: "The engine differs from this textbook picture in one visible respect.  The kernel compares every "
      + "condensable species with its {@vapour-pressure|vapor pressure} at the physical temperature (ElementPotential.cpp) "
      + "and, where one is supersaturated, condenses it and reports the gas that remains.  On the ammonia "
      + "witness this occurs on the highest-pressure curve at its cold end: the mole fraction reported there "
      + "is the vapor pressure of ammonia divided by the pressure, rising with temperature up to the {@dew-point|dew "
      + "point}, and only above it is the curve the chemical equilibrium.  The cold end of that curve is a "
      + "vapor pressure, not a conversion.",
  },
  {
    n: 3,
    title: "Temperature approach",
    body: "A declared magnitude \\(|\\Delta T|\\) makes the map evaluate the chemistry at a shifted "
      + "temperature \\(T' = T + s|\\Delta T|\\), while everything physical stays at \\(T\\): in the "
      + "engine the standard-state term \\(g_i^\\circ/(RT')\\) of each species is taken at \\(T'\\), and the "
      + "vapor pressures and the enthalpy at \\(T\\) (ElementPotential.cpp).  The magnitude is refused "
      + "if negative (GibbsMapOp.cpp).  The sign \\(s\\) is decided at every cell: the op calls "
      + "GibbsReactor::approachDirection, which solves the true equilibrium from the feed at the cell's "
      + "temperature, reads the isothermal enthalpy change of the overall transformation on the package's "
      + "enthalpy surface, and returns \\(+1\\) for an exothermic and \\(-1\\) for an endothermic "
      + "transformation; the rule itself has one home, TemperatureApproach.H.  Where the thermicity is "
      + "undetermined (dH exactly zero, no conversion, or a probe that did not converge) the default "
      + "\\(+1\\) is taken and announced.  The CSV carries the signed value of each cell in its deltaT_K "
      + "column, and the run publishes a tally of the solves taken as exothermic, endothermic and "
      + "undetermined.  A map that crosses a thermicity boundary has solves of both signs, and no single "
      + "signed number describes it; the column does.",
    formula: String.raw`X_\mathrm{reported}(T,P) = X_\mathrm{eq}\!\left(T + s\,|\Delta T|,\; P\right),
\qquad s = -\operatorname{sgn}\!\left(\Delta_r H\right)`,
    where: [
      { sym: "X_\\mathrm{reported}", means: "what the model reports at the "
        + "physical (T, P) once an approach is declared: the metric of the "
        + "equilibrium at the shifted temperature", unit: "-" },
      { sym: "X_\\mathrm{eq}", means: "the true equilibrium metric as a "
        + "function of temperature and pressure, the curve at |ΔT| = 0", unit: "-" },
      { sym: "s", means: "the sign the engine assigns at that cell: +1 when "
        + "the overall transformation from the feed is exothermic, −1 when "
        + "endothermic; never declared", unit: "-" },
      { sym: "|\\Delta T|", means: "the declared magnitude of the approach",
        unit: "K" },
      { sym: "\\operatorname{sgn}", means: "the sign function: +1 for a "
        + "positive argument, −1 for a negative one", unit: "-" },
    ],
    note: "The sign is decided per cell, not per map, because the thermicity read is that of the "
      + "transformation from this feed to the equilibrium at this temperature.  A feed on the reactant side "
      + "of an exothermic equilibrium stays exothermic at every temperature of a map as long as the "
      + "reaction enthalpy keeps its sign, which it does on four of the five witnesses, so their tallies "
      + "are unanimous.  A feed already past the hot equilibrium runs the transformation backward at the "
      + "hot cells, and a map that spans both regimes crosses the boundary.",
  },
  {
    n: 4,
    title: "Local slope of the equilibrium curve",
    body: "A temperature approach is a horizontal displacement along the equilibrium curve.  The change in "
      + "the reported metric is, to first order, the local slope of the curve multiplied by the "
      + "displacement \\(s|\\Delta T|\\); the figure draws the exact difference of the two engine runs.  The "
      + "same magnitude is therefore a large shortfall on a steep part of a curve and a negligible one on a "
      + "flat part.  On the ammonia curve at the lowest pressure the shifted curve departs from the "
      + "equilibrium one over the middle of the grid, where the mole fraction falls fastest, and at the hot "
      + "end both lie on the axis.  On the combustion plateau the two curves coincide because the slope is "
      + "zero: a shortfall from complete conversion that no equilibrium argument produces is a matter of "
      + "kinetics or mixing, which no \\(\\Delta T\\) expresses.  A fractional approach, a vertical "
      + "distance, and a temperature approach, a horizontal one, are related by the local slope, which "
      + "differs at every point of every curve.",
    formula: String.raw`X_\mathrm{eq}(T + s|\Delta T|) - X_\mathrm{eq}(T)
\;\approx\; s\,|\Delta T|\,\frac{\partial X_\mathrm{eq}}{\partial T}`,
    where: [
      { sym: "\\frac{\\partial X_\\mathrm{eq}}{\\partial T}", means: "the "
        + "local slope of the equilibrium curve at constant pressure, a "
        + "property of the curve and not of the approach",
        unit: "1/K" },
    ],
  },
  {
    n: 5,
    title: "Global direction of the approach and a minor product",
    body: "The engine announces, on every run that declares an approach, that the parameter is global "
      + "and does not resolve per-reaction approaches (GibbsReactor.cpp; the map's own line in "
      + "GibbsMapOp.cpp).  The thermal-NO witness shows the consequence.  Formation of NO from N₂ and O₂ "
      + "is endothermic, and its equilibrium mole fraction rises with temperature over several decades, "
      + "which is why the figure draws it on a {@logarithmic-scale|logarithmic axis}.  It occurs inside a feed, methane in air, "
      + "whose overall transformation is exothermic combustion, and the direction is read from the "
      + "overall transformation.  Every cell therefore takes \\(T + |\\Delta T|\\).  For the combustion "
      + "that is the direction that under-predicts conversion.  For the NO, which rises with temperature, "
      + "\\(T + |\\Delta T|\\) is a higher temperature on a rising curve: the model with an approach "
      + "reports more NO than the true equilibrium at the physical temperature, an outlet beyond equilibrium "
      + "for the minor product from a parameter intended to fall short.",
    formula: String.raw`\ce{N2 + O2 <=> 2 NO}\quad (\Delta_r H > 0)
\qquad\text{inside}\qquad
\ce{CH4 + 2 O2 -> CO2 + 2 H2O}\quad (\Delta_r H < 0)`,
    where: [
      { sym: "\\Delta_r H", means: "the enthalpy change of each "
        + "reaction as written; the engine reads only the overall one, from "
        + "the feed to the equilibrium, and it is dominated by the "
        + "combustion", unit: "J/mol" },
    ],
    note: "The effect is a property of a single-number model, not a finding about flames.  Thermal NO in a "
      + "furnace is a kinetic quantity (the corpus carries a Zeldovich post-flame case for that reason), "
      + "and no equilibrium map, with or without an approach, predicts a stack concentration.  What the "
      + "witness establishes is narrower: the parameter has one sign per feed, and a product whose "
      + "thermicity opposes that of the feed is moved in the wrong direction by construction.  The shift "
      + "inside a reformer is the same case with the signs reversed.",
  },
  {
    n: 6,
    title: "Standard Gibbs energy of three routes to ammonia",
    body: "The standard Gibbs energy of an overall reaction, \\(\\Delta G^\\circ\\), fixes its equilibrium "
      + "constant and says whether equilibrium permits the reaction at all; it says nothing about a rate.  "
      + "Three overall routes to fixed nitrogen are priced by the property operation reactionGibbs "
      + "(ReactionGibbs.cpp): industrial synthesis from hydrogen; a heterotrophic route, in which a sugar "
      + "supplies 24 electrons so that one glucose fixes four N₂; and a phototrophic route, in which water "
      + "oxidized to O₂ supplies 6 electrons per N₂.  The two biological routes carry no hydrogen "
      + "feed: the enzyme reduces N₂ with protons and electrons from the organism's substrate, and the "
      + "overall reactions price the minimum of six electrons per N₂, leaving out the H₂ that the "
      + "enzyme evolves as a by-product.  Each species is priced on its declared standard state: the sugar on "
      + "its pure-solid rung, water as a pure liquid reached by the vaporization crossing from its "
      + "ideal-gas datum, the gases on theirs, and the run names the route each potential took.  The "
      + "datum is the elements at 298.15 K, and beyond it \\(h_i(T)\\) and \\(s_i(T)\\) come from "
      + "Component::h_formation and s_formation.  The sugar route is exergonic because respiration pays "
      + "for the fixation inside the same overall reaction; the water route is endergonic, light paying; "
      + "the industrial route changes sign between the datum temperature and the converter temperature, "
      + "which is why a converter needs pressure.  What transfers from the converter to an enzyme is the "
      + "equilibrium limit, the sign and size of \\(\\Delta G^\\circ\\), and the bookkeeping of one extent "
      + "per overall reaction with atoms and electrons conserved.  The temperature approach does not "
      + "transfer: \\(T + \\Delta T\\) describes a catalyst bed whose shortfall can be expressed as a "
      + "temperature.  A bioreactor in the engine is a batchReactor or dynamicCSTR with a declared rate law.",
    formula: String.raw`\begin{aligned}
&\ce{C6H12O6(s) + 4 N2 + 6 H2O(l) -> 6 CO2 + 8 NH3} &&\text{heterotrophic: 24 e}^{-}\text{ from the sugar}\\
&\ce{N2 + 3 H2O(l) -> 2 NH3 + 3/2 O2} &&\text{phototrophic: 6 e}^{-}\text{ from water}\\
&\ce{N2 + 3 H2 -> 2 NH3} &&\text{industrial}\\[4pt]
&\Delta G^\circ(T) = \sum_i \nu_i\, h_i(T) - T \sum_i \nu_i\, s_i(T),
\qquad \ln K = -\frac{\Delta G^\circ(T)}{R\,T}
\end{aligned}`,
    where: [
      { sym: "\\Delta G^\\circ", means: "the standard Gibbs energy change of "
        + "the overall reaction as written, every species on its declared "
        + "standard state; negative is exergonic, the equilibrium permitting "
        + "it", unit: "J/mol" },
      { sym: "\\nu_i", means: "the {@stoichiometric-coefficient|stoichiometric coefficient} of species i in "
        + "the reaction as written, negative for a reactant, from the "
        + "`stoichiometry` block of the witness's constant/reactions",
        unit: "-" },
      { sym: "h_i(T)", means: "the molar standard-state enthalpy of species i on its "
        + "declared phase, referenced to the elements at 298.15 K: the "
        + "record's `dHf_298` at the datum temperature, or "
        + "`Component::h_formation` beyond it", unit: "J/mol" },
      { sym: "s_i(T)", means: "the molar third-law absolute {@entropy|entropy} of species i on "
        + "its declared phase: the record's `s_298` at the datum, or "
        + "`Component::s_formation` beyond it; for liquid water, the "
        + "vaporization crossing from the ideal-gas datum", unit: "J/(mol K)" },
      { sym: "T", means: "the temperature the route is priced at: the datum, "
        + "298.15 K, body temperature, 310.15 K, and for the industrial route "
        + "the converter's 700 K", unit: "K" },
      { sym: "K", means: "the equilibrium constant of the overall reaction, "
        + "on the standard states declared: a pure liquid's activity is 1 "
        + "in it, a gas's is its {@partial-pressure|partial pressure} over 1 bar", unit: "-" },
      { sym: "R", means: "the gas constant", unit: "J/(mol K)" },
    ],
    note: "Pricing every species on the ideal-gas rung, g_pure_ig, refuses a record tabulated on the "
      + "solid standard state by name: a gibbsMap with glucose beside the gases refused with \"reading "
      + "them here would be wrong by a heat of sublimation\".  The Gibbs reactor and the map now take a "
      + "declared pure solid as its own phase, but a map answers where the atoms go with every pathway "
      + "open, not whether one declared route is permitted, and the witness "
      + "landscape07_sugar_nitrogen_all_pathways shows the two answers differ.  reactionGibbs sums a "
      + "declared reaction over the phase-aware h_formation and s_formation surface, at the datum "
      + "temperature from each declared rung's own pair with nothing integrated, announces every "
      + "crossing as an advisory, and solves no equilibrium: it is the price of each route.",
  },
];

export const LANDSCAPE_LIMITS: readonly LessonLimit[] = [
  {
    id: "ideal-gas-kernel",
    title: "Ideal-gas kernel",
    body: "The map kernel builds its standard-state term from the ideal-gas Gibbs energy alone "
      + "(ElementPotential.cpp) and the five witnesses declare fugacityModel idealGas.  At the lowest "
      + "pressure of a grid that is the physics; at the highest it gives the trend.  The comparison of "
      + "Example 3 sets the {@equation-of-state|equation-of-state} answer of the corpus beside the ideal one at converter "
      + "conditions for one system; for the other four the size of the omitted correction is not computed.",
  },
  {
    id: "gas-phase-metric",
    title: "Gas-phase metric and one condensable species",
    body: "Mole fractions and element yields are formed over the gas amounts.  Where one condensable "
      + "species is supersaturated the kernel condenses it and the reported gas is saturated, as on the "
      + "cold end of the highest-pressure ammonia curve.  Where more than one is supersaturated the kernel "
      + "returns the gas-only solution, which is not the equilibrium (ElementPotential.cpp); the reactor "
      + "refuses such a state, and the map keeps its other cells, writes the cell as computed and counts "
      + "it in the diagnostic n_supersaturated_not_condensed.  The shift and combustion grids are dry at "
      + "every cell, the reforming and NO grids lie above the dew point of every product, and the ammonia "
      + "grid has one condensable.  A grid with two condensables and a cold corner needs the multi-phase "
      + "methods of the reactor, which the map does not call.",
  },
  {
    id: "no-kinetics-anywhere",
    title: "Equilibrium and rate",
    body: "No curve states how fast a bed approaches the value drawn, and the approach is a stand-in for a "
      + "rate law, not one.  The enzyme of the last section has no model in the engine.  The one ammonia "
      + "rate law of the corpus, Dyson and Simon (1968), is written in the cases that use it (type "
      + "expression in constant/reactions), its effectiveness factor is tabulated at three pressures "
      + "only, and the engine refuses a pressure outside the table by name (Formula.cpp).  The kinetic "
      + "side of ammonia is in the benches ammoniaRate01_dyson_simon and ammoniaReactor04_kineticSizing, "
      + "inside that law's window; a bioreactor is a batchReactor or a dynamicCSTR with a declared rate "
      + "law.",
  },
  {
    id: "biological-routes-at-the-datum-only",
    title: "Routes priced at the datum temperature",
    body: "reactionGibbs prices a species at the datum temperature from its declared rung's own pair, so a "
      + "record with a datum and no heat capacity can answer there.  The witness asks the heterotrophic "
      + "route at 298.15 K only.  glucose.dat carries a liquidHeatCapacity (Kishore 1993, 298-327 K) that "
      + "the solid leg uses, announced, so that the engine would answer at 310.15 K too, on an aqueous "
      + "partial-molar Cp standing in for a crystal's; a record with no heat capacity at all still refuses "
      + "by name (Component.cpp: h_formation liquid leg needs liquidHeatCapacity).  Liquid water is "
      + "priced at the datum and at body temperature, and at 700 K only the industrial route is "
      + "listed: a pure-liquid standard state above the critical temperature has no state behind it.  The "
      + "values of the route table are compared with no measurement.",
  },
  {
    id: "species-lists-are-the-corpus-cases",
    title: "Species lists of the corpus cases",
    body: "No radicals, no soot, no ammonia in the flame, no allotropes: the lists are those of gibbs01, "
      + "gibbs02, gibbs03, gibbs06_thermal_nox and gibbs10, so each curve answers the question of those "
      + "cases.  The species list is a modeling decision, and a change of list changes the landscape.",
  },
  {
    id: "not-a-calibration",
    title: "Calibration and measurement",
    body: "The slider demonstrates a mechanism: no |ΔT| of the chapter is fitted to data and no curve is a "
      + "measurement.  The measured values for these chemistries are those of Larson and Dodge "
      + "(1923) in the case nh3_equilibrium_map, at pressures where the ideal-gas kernel is adequate; the "
      + "numbers of this chapter are the engine's own.",
  },
  {
    id: "the-survey-is-five-of-twenty-two",
    title: "Systems surveyed",
    body: "The corpus carries more gibbsReactor units than the chapter draws.  The adiabatic ones, the Claus "
      + "furnace, the flame cases and the power-cycle burners, are left out: their physical temperature is "
      + "the result of an energy balance, so that a landscape at fixed T does not pose their question.  The "
      + "ammonia plants share the chemistry of gibbs10 and are represented by it.",
  },
];

/** The problems at the foot of the chapter (DEV.md 4c C158). */
export const LANDSCAPE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "kinetic-statement", steps: [1],
    q: "A landscape of equilibrium compositions is computed over a species list.  What is the only kinetic statement it makes?",
    options: [
      "The rate constants entered in the case",
      "The species list: a species left off cannot form, however favorable",
      "The temperature grid",
      "The feed flow",
    ],
    correct: 1,
    feedback: "Every cell is the Gibbs minimization under the element balances, so the combustion "
      + "landscape without NO and the thermal-NO landscape with it differ only by the species list "
      + "(Equilibrium composition by Gibbs minimization).",
  },
  {
    id: "two-signs", steps: [2],
    q: "Which two signs fix the shape of an ideal-gas equilibrium landscape?",
    options: [
      "The sign of the reaction enthalpy (van 't Hoff) and of the mole change",
      "The sign of the entropy and of the volume",
      "The sign of the pressure and of the temperature",
      "The sign of the feed flow only",
    ],
    correct: 0,
    feedback: "An exothermic reaction loses equilibrium conversion as T rises; a reaction that makes "
      + "fewer moles is favored by pressure and one that makes more is opposed "
      + "(Effect of temperature and pressure on the equilibrium).",
  },
  {
    id: "per-cell", steps: [3],
    q: "Why is the approach direction decided at every (T, P) cell instead of once for the whole map?",
    options: [
      "The thermicity is that of the transformation from the feed to the equilibrium at that cell's temperature, and it can change",
      "Because the code is faster that way",
      "Because the sign is entered by hand",
      "Because pressure decides the sign",
    ],
    correct: 0,
    feedback: "A feed on the reactant side of an exothermic equilibrium behaves differently from one on "
      + "the product side, so the engine reads the thermicity cell by cell with the one sign rule "
      + "(Temperature approach).",
  },
  {
    id: "slope", steps: [4],
    q: "The same declared temperature approach is a large shortfall in one place and a negligible one in another.  Why?",
    options: [
      "The change in the answer is the local slope of the equilibrium curve times the distance moved",
      "The approach is random",
      "The engine ignores it above 1 bar",
      "The approach acts only on the first cell",
    ],
    correct: 0,
    feedback: "A temperature approach is a horizontal displacement along the curve, so it matters on a "
      + "steep part and not on a flat one (Local slope of the equilibrium curve).",
  },
  {
    id: "global-caveat", steps: [5],
    q: "Why does a single temperature approach move thermal NO inside a methane flame in the wrong direction?",
    options: [
      "NO formation is endothermic inside a feed whose overall transformation is exothermic combustion, and one global number cannot resolve per-reaction approaches",
      "NO cannot be put in a species list",
      "The flame is isothermal",
      "NO is always at equilibrium",
    ],
    correct: 0,
    feedback: "The single-number model is global; thermal NO in a real furnace is a kinetic quantity, "
      + "which is why the corpus has a Zeldovich post-flame case "
      + "(Global direction of the approach and a minor product).",
  },
];
