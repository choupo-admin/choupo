/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  The text of the chapter "Gibbs equilibrium: the Claus thermal stage" (tool
  claus-gibbs; C535, docs/design/c535-handbook-chapter.md): the opening
  paragraph, one section per quantity or method, the problems and the limits.

  Each relation is written as the engine evaluates it, read in
  src/unitOperations/reactor/GibbsReactor.{H,cpp} and
  src/unitOperations/reactor/gibbsMethod/{GibbsMethod,ElementPotential}.cpp,
  src/thermo/Component.cpp (g_pure_ig) and src/core/Constants.H.  The worked
  examples and the figure are in ClausGibbsTool.tsx; their arithmetic is in
  clausGibbsBench.ts.  The case is tutorials/steady/gibbs/claus01_thermal_stage.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const CLAUS_OPENING = "The thermal stage of a Claus sulfur plant burns one third of the hydrogen sulfide in an acid gas "
  + "to sulfur dioxide with air, and a waste-heat boiler cools the furnace gas.  The sulfur leaves as a vapour "
  + "\\(\\mathrm{S}_x\\) whose molecule size \\(x\\) depends on temperature, so the stream table cannot be written "
  + "from a stoichiometric equation without first assuming \\(x\\).  The Gibbs-energy formulation avoids the "
  + "assumption: the elements of the feed and a list of candidate species are declared, and the composition of "
  + "minimum Gibbs energy at the given temperature and pressure, subject to conservation of every element, is "
  + "the equilibrium.  The engine solves it through one multiplier per element (element potentials) and obtains "
  + "an adiabatic temperature from an outer iteration on the enthalpy balance.  The figure is the engine's "
  + "solution of the case claus01_thermal_stage, with fourteen species over five elements, for the sulfur "
  + "species of the boiler outlet as the boiler temperature is varied at the air rate set.";

export const CLAUS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Sulfur recovery: the Claus reactions",
    body: "An amine unit strips hydrogen sulfide from a sour gas and delivers an acid gas.  The thermal stage "
      + "of a Claus plant converts it to elemental sulfur by two reactions that are not independent: a burner "
      + "reaction, in which one third of the \\(\\mathrm{H_2S}\\) is oxidised to \\(\\mathrm{SO_2}\\), and the "
      + "Claus reaction, in which that \\(\\mathrm{SO_2}\\) oxidises the remaining two thirds.  The sum of the two "
      + "in the ratio one to one consumes oxygen in the proportion one half of a mole per mole of "
      + "\\(\\mathrm{H_2S}\\) fed, so the air rate is the single manipulated variable of the furnace.  The sulfur "
      + "vapour is a mixture of molecules \\(\\mathrm{S}_x\\) from \\(\\mathrm{S}_2\\) to \\(\\mathrm{S}_8\\) "
      + "whose proportions depend on temperature.  The {@element-balance|atom balance} closes for any \\(x\\), since \\(3/x\\) "
      + "moles of \\(\\mathrm{S}_x\\) carry three moles of sulfur atoms, but the mole count does not: it changes "
      + "the flow of every stream downstream.  A hand calculation therefore fixes \\(x\\) by assumption and "
      + "fixes it again at each temperature of the plant.  In the case the acid gas is 90 mol % hydrogen "
      + "sulfide and 10 mol % carbon dioxide at 320 K and 1.5 bar; the furnace operates at 1.5 bar and the "
      + "boiler at 1.4 bar and 600 K.",
    formula: String.raw`\ce{H2S} + \tfrac{3}{2}\,\ce{O2} \rightarrow \ce{SO2} + \ce{H2O} \qquad 2\,\ce{H2S} + \ce{SO2} \rightarrow \tfrac{3}{x}\,\ce{S}_x + 2\,\ce{H2O}`,
    where: [
      { sym: "x", means: "number of sulfur atoms in the molecule of sulfur vapour that forms" },
    ],
    note: "The case declares no conversion, no furnace temperature and no sulfur species as a product; the "
      + "air stream is the only specification that sets the stoichiometry of the burner.",
  },
  {
    n: 2,
    title: "Gibbs-energy minimisation with element balances",
    body: "At fixed temperature and pressure a closed system is at equilibrium when its {@gibbs-energy|Gibbs energy} is a "
      + "minimum over the compositions that conserve every element.  The elements are declared in the case "
      + "(C, H, N, O and S, in that order) and each candidate species carries its atoms per molecule in an "
      + "atom matrix \\(A\\); the feed fixes the element totals \\(b_j\\).  No reaction, {@stoichiometric-coefficient|stoichiometric "
      + "coefficient} or conversion appears.  The gas is ideal in this case ({@fugacity|fugacity} coefficients equal to 1), "
      + "so the {@chemical-potential|chemical potential} of species \\(i\\) is its standard-state Gibbs energy at \\(T\\) plus "
      + "\\(RT\\ln(y_iP/P^\\circ)\\) with \\(P^\\circ = 10^5\\) Pa.  The engine (GibbsReactor.cpp, "
      + "GibbsMethod.cpp) takes \\(\\ln(P/P^\\circ)\\) with the standard pressure of 1 bar, not the pressure "
      + "in pascal.  The result depends on the list of species: a species left out cannot form, however "
      + "favourable its Gibbs energy, and every species on the list needs a standard-state Gibbs energy "
      + "(section 4).  The engine also tests the gas for supersaturation with a pure liquid for species that "
      + "have a {@vapour-pressure|vapour pressure}; the sulfur species of this case are declared nonvolatile, so the gas is the "
      + "only phase.",
    formula: String.raw`\min_{n}\; G = \sum_i n_i\,\mu_i \quad \text{subject to} \quad \sum_i A_{ji}\,n_i = b_j,\; n_i \ge 0 \qquad \mu_i = g^{\circ}_i(T) + RT\ln\frac{y_i\,P}{P^{\circ}}`,
    where: [
      { sym: "G", means: "Gibbs energy of the gas mixture: the sum of the amounts times their {@partial-molar-property|partial molar} Gibbs energies", unit: "J" },
      { sym: "n_i", means: "amount of species i at equilibrium (the unknowns)", unit: "mol" },
      { sym: "\\mu_i", means: "chemical potential of species i", unit: "J/mol" },
      { sym: "A_{ji}", means: "atoms of element j in one molecule of species i" },
      { sym: "b_j", means: "amount of element j in the feed", unit: "mol" },
      { sym: "g^{\\circ}_i", means: "standard-state molar Gibbs energy of species i, ideal gas at 1 bar", unit: "J/mol" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "y_i", means: "mole fraction of species i in the gas", unit: "mol/mol" },
      { sym: "P", means: "pressure", unit: "Pa" },
      { sym: "P^{\\circ}", means: "standard-state pressure, 1 bar", unit: "Pa" },
    ],
  },
  {
    n: 3,
    title: "Element potentials",
    body: "A constrained minimum is a stationary point of the Lagrangian.  With one multiplier \\(\\lambda_j\\) "
      + "per element balance, written in units of \\(RT\\) as \\(\\pi_j = \\lambda_j/RT\\), the {@stationarity-condition|stationarity "
      + "condition} gives every amount in closed form from the potentials and the total \\(n_t\\).  The "
      + "\\(N\\) unknown amounts reduce to \\(M + 1\\) unknowns, the \\(M\\) potentials and \\(\\ln n_t\\), "
      + "where \\(M\\) is the number of elements.  Substitution into the \\(M\\) element balances and into "
      + "\\(\\sum_i n_i = n_t\\) leaves \\(M + 1\\) equations.  The engine (GibbsMethod.cpp) solves them by a "
      + "{@newton-method|Newton iteration} with a {@finite-difference-jacobian|finite-difference} {@jacobian|Jacobian}, seeded by a least-squares fit of the potentials "
      + "to the feed composition, with a {@residual|residual} {@convergence-criterion|tolerance} of \\(10^{-8}\\) of the feed's moles; the "
      + "exponent of every amount is limited to \\(\\pm 50\\) inside the residual so that a trial point "
      + "cannot overflow.  The reactor publishes \\(\\lambda_j = \\pi_j RT\\) among its "
      + "results, in J/mol.  At the solution every species present satisfies "
      + "\\(\\mu_i = \\sum_j \\lambda_j A_{ji}\\): the chemical potential of a species is the sum of the "
      + "potentials of its atoms, which is the condition of reaction equilibrium for every reaction that can "
      + "be written among the species.",
    derivation: [
      { step: "Lagrangian of the minimisation, with one multiplier per element balance.",
        eq: String.raw`L = \sum_i n_i\,\mu_i - \sum_j \lambda_j\left(\sum_i A_{ji}\,n_i - b_j\right)` },
      { step: "Stationarity in n_i, with the ideal-gas chemical potential of section 2.",
        eq: String.raw`g^{\circ}_i + RT\ln\frac{n_i\,P}{n_t\,P^{\circ}} = \sum_j \lambda_j\,A_{ji}` },
    ],
    formula: String.raw`n_i = \exp\!\left(\ln n_t - \ln\frac{P}{P^{\circ}} - \frac{g^{\circ}_i}{RT} + \sum_j \pi_j\,A_{ji}\right) \qquad \pi_j = \frac{\lambda_j}{RT}`,
    where: [
      { sym: "L", means: "Lagrangian of the constrained minimisation", unit: "J" },
      { sym: "\\lambda_j", means: "{@lagrange-multiplier|Lagrange multiplier} of the balance of element j (element potential)", unit: "J/mol" },
      { sym: "\\pi_j", means: "element potential in units of RT, dimensionless" },
      { sym: "n_t", means: "total amount of gas at equilibrium", unit: "mol" },
    ],
  },
  {
    n: 4,
    title: "Standard-state Gibbs energy of a species",
    body: "The minimisation rests on one function per species, \\(g^\\circ_i(T)\\).  The engine "
      + "(Component.cpp, g_pure_ig) evaluates it from the component's own record as \\(h_i - T s_i\\), with "
      + "the enthalpy of formation at 298.15 K and the absolute {@entropy|entropy} at 298.15 K from the record's "
      + "standardThermochemistry block, both integrated to \\(T\\) with the record's ideal-gas heat capacity.  "
      + "A species enters the minimisation only when its record carries such a block; the engine stops on a species without one and names it.  The heat "
      + "capacity of a record is a polynomial or a NASA nine-coefficient law, each with a declared validity "
      + "window; a soft window is left by extrapolation, which the engine announces.  For two species that differ by "
      + "a reaction among the same atoms the potentials drop out of the equilibrium condition: the "
      + "dimerisation \\(4\\,\\mathrm{S_2} \\rightleftharpoons \\mathrm{S_8}\\) conserves sulfur atoms, so "
      + "its equilibrium relates the two mole fractions to \\(\\Delta g^\\circ = g^\\circ_8 - 4\\,g^\\circ_2\\) "
      + "alone.  The relation shows that the larger molecule is favoured by high pressure, through the cube "
      + "of \\(P/P^\\circ\\), and by low temperature, through \\(\\Delta g^\\circ\\).  The textbook form "
      + "uses tabulated {@equilibrium-constant|equilibrium constants} of chosen reactions; the engine obtains the same "
      + "\\(\\Delta g^\\circ\\) from the two records and does not need the reaction to be chosen.",
    derivation: [
      { step: "Enthalpy and entropy of species i at T from its record.",
        eq: String.raw`h_i(T) = h^{f}_i + \int_{298.15}^{T} c_{p,i}\,\mathrm{d}\theta \qquad s_i(T) = s^{0}_i + \int_{298.15}^{T} \frac{c_{p,i}}{\theta}\,\mathrm{d}\theta` },
      { step: "Equating the chemical potential of S8 to four times that of S2, since both are fixed by the potential of sulfur.",
        eq: String.raw`\frac{y_8}{y_2^{4}} = \left(\frac{P}{P^{\circ}}\right)^{3}\exp\!\left(-\frac{\Delta g^{\circ}}{RT}\right)` },
    ],
    formula: String.raw`g^{\circ}_i(T) = h_i(T) - T\,s_i(T) \qquad \Delta g^{\circ} = g^{\circ}_8 - 4\,g^{\circ}_2`,
    where: [
      { sym: "h_i", means: "molar enthalpy of species i as an ideal gas at T, elements datum", unit: "J/mol" },
      { sym: "s_i", means: "molar entropy of species i as an ideal gas at T and 1 bar", unit: "J/(mol K)" },
      { sym: "h^{f}_i", means: "molar enthalpy of formation of species i at 298.15 K", unit: "J/mol" },
      { sym: "s^{0}_i", means: "molar absolute entropy of species i at 298.15 K and 1 bar", unit: "J/(mol K)" },
      { sym: "c_{p,i}", means: "ideal-gas molar heat capacity of species i", unit: "J/(mol K)" },
      { sym: "\\theta", means: "integration variable, temperature", unit: "K" },
      { sym: "g^{\\circ}_8", means: "molar standard-state Gibbs energy of S8", unit: "J/mol" },
      { sym: "g^{\\circ}_2", means: "molar standard-state Gibbs energy of S2", unit: "J/mol" },
      { sym: "\\Delta g^{\\circ}", means: "molar standard Gibbs energy change of 4 S2 giving S8", unit: "J/mol" },
      { sym: "y_8", means: "mole fraction of S8 in the gas", unit: "mol/mol" },
      { sym: "y_2", means: "mole fraction of S2 in the gas", unit: "mol/mol" },
    ],
  },
  {
    n: 5,
    title: "Adiabatic furnace temperature",
    body: "The furnace is adiabatic and its temperature is not specified.  The outlet is the equilibrium "
      + "composition at the unknown \\(T\\), and \\(T\\) is the value at which the enthalpy flow of the outlet "
      + "equals that of the feed plus the heat added \\(\\dot Q\\), which is zero here.  The engine "
      + "(GibbsReactor.cpp) iterates on \\(T\\) with a safeguarded one-dimensional Newton method, bounded to "
      + "250 K to 5000 K with a step limited to 200 K; each trial temperature is one complete minimisation of "
      + "section 3, and a trial at which the minimisation does not converge is treated as infeasible and "
      + "backtracked.  The outlet enthalpy is priced as the published stream is, on the elements datum "
      + "(enthalpy of formation plus the sensible part), and the inlet at the feed's own temperature and "
      + "pressure.  The seed in the case (operation T) only starts the iteration.  The textbook adiabatic "
      + "flame temperature uses the same balance with the equilibrium composition replaced by an assumed "
      + "one.  With the whole of the equilibrium included, endothermic dissociation reactions such as the "
      + "cracking of hydrogen sulfide lower the temperature relative to complete combustion.",
    formula: String.raw`f(T) = \dot H_{\mathrm{out}}(T) - \dot H_{\mathrm{in}} - \dot Q = 0`,
    where: [
      { sym: "f", means: "energy residual driven to zero by the outer iteration", unit: "W" },
      { sym: "\\dot H_{\\mathrm{out}}", means: "enthalpy flow of the equilibrium outlet at T, elements datum", unit: "W" },
      { sym: "\\dot H_{\\mathrm{in}}", means: "enthalpy flow of the feed, elements datum", unit: "W" },
      { sym: "\\dot Q", means: "heat added to the reactor", unit: "W" },
    ],
  },
  {
    n: 6,
    title: "Sulfur allotropes in the furnace and the boiler",
    body: "The boiler is a second gibbsReactor with the same species list and the same elements as the "
      + "furnace, isothermal at the set temperature and pressure.  Its feed is the furnace outlet, so its "
      + "element totals are those of the furnace outlet.  Only the temperature differs between the two "
      + "minimisations, and the sulfur vapour changes from mostly \\(\\mathrm{S_2}\\) to mostly "
      + "\\(\\mathrm{S_8}\\): both were offered and the minimum of Gibbs energy selects the proportions at "
      + "each temperature, which determines \\(x\\) of section 1.  The mean molecule size of the elemental "
      + "sulfur, \\(\\bar{x}\\), measures it.  The boiler's duty is the enthalpy change of the gas between "
      + "the two temperatures, \\(\\dot H_{\\mathrm{out}} - \\dot H_{\\mathrm{in}}\\), negative for cooling.  The gas "
      + "phase is the only phase of the model, so the composition is that of the vapour; the condensation "
      + "of sulfur that follows in a plant is outside it (Limits and sources).",
    formula: String.raw`\bar{x} = \frac{y_1 + 2\,y_2 + 8\,y_8}{y_1 + y_2 + y_8}`,
    where: [
      { sym: "\\bar{x}", means: "mean number of sulfur atoms per molecule of elemental sulfur vapour" },
      { sym: "y_1", means: "mole fraction of atomic sulfur S in the gas", unit: "mol/mol" },
    ],
  },
  {
    n: 7,
    title: "Hydrogen sulfide to sulfur dioxide ratio",
    body: "The catalytic stages that follow a thermal stage require the acid gas ahead of them to carry "
      + "hydrogen sulfide and sulfur dioxide in the proportion two to one, the stoichiometry of the Claus "
      + "reaction, and the air rate of the furnace is the variable that sets it.  The ratio is not an input "
      + "of the case.  When the air supplied burns exactly one third of the hydrogen sulfide, the element "
      + "balances of oxygen and hydrogen require \\(y_{\\mathrm{H_2S}} = 2\\,y_{\\mathrm{SO_2}}\\) at an "
      + "equilibrium in which the hydrogen is present only as \\(\\mathrm{H_2S}\\) and \\(\\mathrm{H_2O}\\), "
      + "the carbon only as \\(\\mathrm{CO_2}\\), the oxygen only in these and \\(\\mathrm{SO_2}\\), and the sulfur "
      + "in these and elemental vapour.  At the furnace temperature this is not the case: "
      + "hydrogen sulfide cracks to hydrogen and sulfur vapour, and carbon monoxide and carbonyl sulfide "
      + "form, so the furnace ratio departs from two, and it is the equilibrium of the cooled gas, in "
      + "which hydrogen and carbon monoxide are negligible, that returns to two.  Excess air "
      + "lowers the ratio below two and raises the flame temperature; deficiency raises the ratio above two.  "
      + "Equilibrium fixes the composition at the boiler temperature; it does not state how far the gas "
      + "reacts in the catalytic stages (Limits and sources).",
    formula: String.raw`r = \frac{y_{\mathrm{H_2S}}}{y_{\mathrm{SO_2}}}`,
    where: [
      { sym: "r", means: "mole ratio of hydrogen sulfide to sulfur dioxide in the gas" },
      { sym: "y_{\\mathrm{H_2S}}", means: "mole fraction of hydrogen sulfide in the gas", unit: "mol/mol" },
      { sym: "y_{\\mathrm{SO_2}}", means: "mole fraction of sulfur dioxide in the gas", unit: "mol/mol" },
    ],
  },
  {
    n: 8,
    title: "Species absent from the catalogue",
    body: "A species enters the minimisation only with a record that carries formation data.  Two of the "
      + "fourteen species of the case are incomplete in the catalogue, in different ways.  The record of "
      + "\\(\\mathrm{S_8}\\) is absent, and the case carries one of its own in constant/components.  The "
      + "catalogue record of carbonyl sulfide has molecular weight, critical constants, a vapour-pressure "
      + "fit and an ideal-gas heat capacity but no formation block, so the case carries an overlay that adds "
      + "the formation block and nothing else; the catalogue continues to supply the remaining fields.  Both "
      + "case records were written by the import script from the NASA TM-4513 polynomials (McBride, Gordon "
      + "and Reno, 1993), a public-domain source, and the record of \\(\\mathrm{S_8}\\) is tagged "
      + "nonvolatile.  Precedence in the engine is case, then catalogue, then local data.  Promoting a record to the catalogue is a curation "
      + "step with a review; a case-local record travels with its case.",
  },
];

export const CLAUS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "unknown-x", steps: [1],
    q: "Why does a hand calculation of the Claus stream table need an assumption before it closes?",
    options: [
      "The atom balance closes for any x, but the mole count does not, and x is the number of sulfur atoms in the allotrope that forms",
      "The burner reaction is unbalanced",
      "Hydrogen sulfide lacks formation data",
      "The air rate is unknown",
    ],
    correct: 0,
    feedback: "Sulfur vapour is mostly S2 when hot and mostly S8 when cool, so a value of x changes the mole count "
      + "of every stream downstream (Sulfur recovery: the Claus reactions).",
  },
  {
    id: "no-reactions", steps: [2],
    q: "What replaces the list of reactions in the Gibbs formulation?",
    options: [
      "The atoms and the candidate species: minimise G subject to element conservation, with no stoichiometric coefficient or conversion",
      "A list of conversions",
      "A kinetic rate for each species",
      "A fixed value of x",
    ],
    correct: 0,
    feedback: "The atom matrix and the species list are the model; a species left off the list cannot appear "
      + "(Gibbs-energy minimisation with element balances).",
  },
  {
    id: "multipliers", steps: [3],
    q: "How many unknowns remain after the {@stationarity-condition|stationarity condition} is written in terms of the element potentials, for five elements and fourteen species?",
    options: [
      "Six: one potential per element and the total amount",
      "Fourteen: one per species",
      "Five: one per element",
      "Nineteen: species and elements together",
    ],
    correct: 0,
    feedback: "The M potentials and ln n_t are the unknowns, whatever the number of species "
      + "(Element potentials).",
  },
  {
    id: "furnace-temperature", steps: [5],
    q: "How is the temperature of the adiabatic Claus furnace obtained?",
    options: [
      "It is the temperature at which the enthalpy of the equilibrium products equals the enthalpy of the feed, found by an outer iteration around the minimisation",
      "It is entered in the case",
      "It is the boiling point of sulfur",
      "It is fixed at the boiler temperature",
    ],
    correct: 0,
    feedback: "Each evaluation of the residual is a complete minimisation at a trial temperature "
      + "(Adiabatic furnace temperature).",
    origins: ["engine"],
  },
  {
    id: "same-species-different-answer", steps: [6],
    q: "The same fourteen species are minimised at the furnace temperature and again in the boiler.  What differs between the two calculations?",
    options: [
      "Only the temperature and pressure, and S2 and S8 exchange places without the engine being told which to prefer",
      "The species list",
      "The atom matrix",
      "The method",
    ],
    correct: 0,
    feedback: "Both allotropes are offered and the minimisation selects the proportions at each temperature "
      + "(Sulfur allotropes in the furnace and the boiler).",
  },
  {
    id: "two-to-one", steps: [7],
    q: "Why is the ratio of H2S to SO2 close to two in the boiler outlet when the air burns one third of the H2S?",
    options: [
      "The oxygen and hydrogen balances require it once the hydrogen is present only as H2S and H2O, so the minimisation decides only how far the ratio departs from two",
      "The engine is given a ratio of two",
      "The catalyst requires it",
      "It is a coincidence",
    ],
    correct: 0,
    feedback: "In the furnace the ratio differs because at the furnace temperature hydrogen sulfide cracks, "
      + "which consumes H2S without consuming SO2 (Hydrogen sulfide to sulfur dioxide ratio).",
  },
];

export const CLAUS_LIMITS: readonly LessonLimit[] = [
  {
    id: "equilibrium-not-conversion",
    title: "Equilibrium composition",
    body: "The result is the composition at equilibrium at the stated temperature and pressure.  The Claus "
      + "reaction is slow near 500 K and a plant puts two or three catalyst beds after the boiler; the "
      + "composition they reach is set by their kinetics and residence time, which the chapter does not "
      + "model.  No quantity in the chapter is a conversion.",
  },
  {
    id: "no-liquid-sulfur",
    title: "Gas phase only",
    body: "Sulfur condenses near the boiler temperature.  The package carries no liquid sulfur: S2, S8, S "
      + "and SO are declared role nonvolatile, and the run announces that their volatility is unknown "
      + "rather than established.  The boiler outlet is the composition of the gas, and the S8 shown is the "
      + "amount a condenser would receive, not the amount that leaves it.",
  },
  {
    id: "ideal-gas",
    title: "Ideal gas at 1.4 to 1.5 bar",
    body: "The case declares an ideal-gas vapour with fugacity coefficients of 1.  At the pressures of the "
      + "case and at furnace temperatures this is a good approximation; the engine supports an {@equation-of-state|equation of "
      + "state} in the same minimisation, which the case does not use.",
  },
  {
    id: "heat-capacity-windows",
    title: "Heat-capacity validity windows",
    body: "Several records declare a validity window for the ideal-gas heat capacity that ends at 1500 K "
      + "(hydrogen sulfide, sulfur dioxide, water, carbon dioxide, carbon monoxide, nitrogen, oxygen, "
      + "hydrogen and the case's S8; carbonyl sulfide ends at 1000 K), and the furnace temperature lies above them.  The engine evaluates the "
      + "law outside its window and announces the extrapolation in the run's log.  The standard-state "
      + "Gibbs energies at furnace temperature inherit that extrapolation.",
  },
  {
    id: "energy-report",
    title: "Energy report of the boiler",
    body: "The reactor publishes the duty of the boiler from its own enthalpy balance.  The engine's "
      + "plant-level energy report states that it cannot price the boiler outlet, because S2 and S8 are "
      + "nonvolatile and lack a liquid heat capacity, and omits the boiler from the energy balance.",
  },
  {
    id: "listed-species",
    title: "Species list",
    body: "A species not on the list cannot form.  Radicals other than atomic sulfur and SO, sulfur "
      + "species such as S3, S4, S6 and S7, and sulfur trioxide are absent from the case, and their "
      + "effect on the allotrope distribution is not represented.",
  },
];
