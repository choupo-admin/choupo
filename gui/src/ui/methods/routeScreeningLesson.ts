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
  routeScreeningLesson -- the text of the route-screening chapter
  (commission C24; handbook form, C535).

  The chapter screens three routes to methanol, cheapest test first.  Its
  origins: the engine (the witness
  steady/reactors/screen01_methanol_routes, run in the browser: K, the
  equilibrium conversion, the heat of reaction, the Gibbs outlet), the
  chapter's own arithmetic (margin, atom economy, the extent by bisection, the
  hand estimate of K) on catalogue data, and prices set by the reader.

  The numbers of RECORD are the witness's golden rows at 525 K and 50 bar;
  check_lesson_typed_numbers holds each literal to its row.  The prose types
  no other number of the golden.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The stored run of the witness at its own controls (525 K, 50 bar), set
 *  beside the live one.  The literals are the golden rows `kpi equilA
 *  Kp_routeA`, `kpi equilB Kp_routeB`, `kpi equilA conversion_routeA`,
 *  `kpi equilB conversion_routeB`, `kpi gibbsC y_CH4` and `kpi gibbsC y_water`
 *  of the case's `expected` (the last two as the stream compositions the
 *  golden of the run prints, to four digits). */
export const RECORD = {
  case: "steady/reactors/screen01_methanol_routes",
  engineCommit: "2b86fb1a20",
  T_K: 525, P_bar: 50,
  KpA: "1.9134e-3", KpB: "2.2039e-5",
  XA: "0.529340322518", XB: "0.21185113285",
  yCH4: "0.4991", yWater: "0.3321",
} as const;

export const RS_OPENING =
  "A route to a product is screened on paper by tests ordered by their cost, and a route that fails one is not carried to the next. "
  + "This chapter applies the sequence to three routes to methanol, each fed at its own stoichiometric ratio: synthesis gas (A), "
  + "carbon dioxide with hydrogen (B) and methane with oxygen (C). The first two tests, the stoichiometric gross margin \\(GM\\) "
  + "and the atom economy \\(AE\\), are arithmetic on molar masses and prices. The third, the equilibrium conversion \\(X_\\mathrm{eq}\\) at the "
  + "temperature and pressure of the reactor, is computed by the engine's equilibrium reactor; the fourth, the heat of reaction, by its conversion "
  + "reactor; the fifth, the composition at the minimum of the Gibbs energy over every species of the case, by its Gibbs reactor. "
  + "At the placeholder prices of the table below, route C has the largest margin, reaches complete conversion at equilibrium and removes the most "
  + "heat per mole of methanol, and its composition at the Gibbs minimum contains almost no methanol. "
  + "Every number is the engine's run, the chapter's arithmetic on catalogue data, or a value set by the reader, and is marked as such.";

export const SCREEN_SECTIONS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Order of the filters",
    body: "A candidate route is passed through filters in order of cost. Arithmetic on a reaction equation and a table of prices costs "
      + "nothing. A thermodynamic calculation costs the data of the catalogue and a few seconds of computation. A laboratory screen of "
      + "catalysts costs months, the measurement of a rate law more, and a pilot plant years. A route removed by an early filter has "
      + "spent none of the later cost; the order is therefore the order of increasing cost, and the rate of reaction, the dearest "
      + "fact, is measured last and for one route only (Douglas, Conceptual Design of Chemical Processes, 1988, on the hierarchy of "
      + "design decisions). The filters of this chapter, in order: the stoichiometric gross margin, the atom economy, the equilibrium "
      + "conversion at the temperature of the catalyst, the heat of reaction, the composition when every species is allowed, and "
      + "the criteria that need no rate constant (safety, environment, legal position, economics, control, throughput). "
      + "Each is defined where it is first used, and the table above carries the first five for the three routes.",
    note: "Validity. A filter is a necessary condition. A route that passes all of them is not shown to work; a route that fails one "
      + "within the boundary the filter draws is shown not to. A filter whose boundary is moved (a co-product sold, a feed that "
      + "earns a disposal fee) is applied again on the new boundary.",
  },
  {
    n: 2,
    title: "Stoichiometric gross margin",
    defines: [
      { id: "gross-margin", name: "Stoichiometric gross margin",
        terms: ["gross margin", "gross margins"] },
    ],
    body: "The reaction equation fixes the mass of each raw material that accompanies one kilogram of product: "
      + "\\(\\nu_P\\) kilomoles of product, of mass \\(\\nu_P M_P\\), are formed from \\(|\\nu_r|\\) kilomoles of raw material \\(r\\), of mass "
      + "\\(|\\nu_r| M_r\\). Multiplied by the prices and subtracted from the price of the product, the masses give the stoichiometric "
      + "gross margin, the first economic test of Douglas's hierarchy. It assumes complete conversion and complete selectivity, "
      + "pays for no energy, equipment or labour, and values every by-product at zero, so it is an upper bound on the margin of "
      + "a real plant: within the boundary it draws (the one product, the named raw materials, no credit for a co-product, no fee "
      + "for taking a feed) a route with a negative margin is not rescued by anything downstream, which only adds cost. "
      + "The prices of the table are placeholders: round numbers chosen to make the arithmetic visible, not market data, and "
      + "the ranking of the routes follows them.",
    derivation: [
      { step: "The mass of raw material r per kilogram of product follows from the reaction as written.",
        eq: String.raw`m_r=\frac{|\nu_r|\,M_r}{\nu_P\,M_P}` },
      { step: "The margin is the price of the product less the cost of the raw materials it consumes.",
        eq: String.raw`GM=p_P-\sum_r m_r\,p_r` },
      { step: "The price of one raw material k at which the margin vanishes, the other prices held, follows by setting GM to zero.",
        eq: String.raw`p_k^{\mathrm{be}}=\frac{GM+m_k\,p_k}{m_k}` },
    ],
    formula: String.raw`GM=p_P-\sum_r \frac{|\nu_r|\,M_r}{\nu_P\,M_P}\,p_r`,
    where: [
      { sym: "GM", means: "the stoichiometric gross margin per kilogram of product", unit: "€/kg" },
      { sym: "p_P", means: "the price of the product, methanol", unit: "€/kg" },
      { sym: "m_r", means: "the mass of raw material r consumed per kilogram of product", unit: "kg/kg" },
      { sym: "\\nu_r", means: "the {@stoichiometric-coefficient|stoichiometric coefficient} of raw material r (negative; its magnitude is used)", unit: "-" },
      { sym: "M_r", means: "the molar mass of raw material r", unit: "kg/kmol" },
      { sym: "\\nu_P", means: "the stoichiometric coefficient of the product", unit: "-" },
      { sym: "M_P", means: "the molar mass of the product", unit: "kg/kmol" },
      { sym: "p_r", means: "the price of raw material r", unit: "€/kg" },
      { sym: "p_k^{\\mathrm{be}}", means: "the price of raw material k at which GM is zero, the other prices held", unit: "€/kg" },
      { sym: "m_k", means: "the mass of raw material k consumed per kilogram of product", unit: "kg/kg" },
      { sym: "p_k", means: "the price of raw material k set in the table", unit: "€/kg" },
    ],
    note: "Validity. The relation is arithmetic on the coefficients of the reaction as written and on prices; the engine evaluates none "
      + "of it. The molar masses are the catalogue's, and the coefficients the witness's (constant/reactions).",
  },
  {
    n: 3,
    title: "Atom economy",
    defines: [
      { id: "atom-economy", name: "Atom economy",
        terms: ["atom economy"] },
    ],
    body: "Atom economy is the fraction of the mass fed that appears in the product when the reaction proceeds exactly as written "
      + "(Trost, Science 254 (1991) 1471). It is the margin's physical counterpart: where the margin counts euros, the atom economy "
      + "counts kilograms. A route whose equation carries every atom of the feed into the product has \\(AE=1\\). Where a co-product "
      + "forms, its mass per kilogram of product is \\((1-AE)/AE\\). Route B forms one kilomole of water for each of methanol, because the "
      + "second oxygen atom of \\(\\mathrm{CO_2}\\) has to leave and takes two hydrogen atoms with it; that is hydrogen bought and "
      + "discharged as water, the same fact the margin sees in euros.",
    formula: String.raw`AE=\frac{\nu_P\,M_P}{\sum_r |\nu_r|\,M_r},\qquad \frac{m_\mathrm{co}}{m_P}=\frac{1-AE}{AE}`,
    where: [
      { sym: "AE", means: "the atom economy", unit: "-" },
      { sym: "\\nu_P", means: "the stoichiometric coefficient of the product", unit: "-" },
      { sym: "M_P", means: "the molar mass of the product", unit: "kg/kmol" },
      { sym: "\\nu_r", means: "the stoichiometric coefficient of reactant r", unit: "-" },
      { sym: "M_r", means: "the molar mass of reactant r", unit: "kg/kmol" },
      { sym: "m_\\mathrm{co}", means: "the mass of co-products formed", unit: "kg" },
      { sym: "m_P", means: "the mass of product formed", unit: "kg" },
    ],
    note: "Validity. Complete conversion, exactly the stoichiometric feed, solvents, separation agents and energy excluded. "
      + "Mass metrics measured on a running process go further and need the process.",
  },
  {
    n: 4,
    title: "Equilibrium conversion",
    body: "A route that makes money on paper can still be forbidden by thermodynamics at the temperature a catalyst works at. "
      + "For a single reaction in an ideal-gas mixture, equilibrium at temperature \\(T\\) and pressure \\(P\\) fixes the composition through the "
      + "{@equilibrium-constant|equilibrium constant} \\(K(T)\\), a function of temperature alone, defined from the standard {@reaction-gibbs-energy|Gibbs energy of reaction} at the "
      + "standard pressure of 1 bar (Smith, Van Ness and Abbott, Introduction to Chemical Engineering Thermodynamics, chapter 13). "
      + "The conversion follows from the {@extent-of-reaction|extent} \\(\\xi\\) that satisfies \\(Q(\\xi)=K\\). Two consequences hold for the three routes. "
      + "The coefficients sum to a negative number in each (\\(-2\\), \\(-2\\) and \\(-1\\) for A, B and C), so the factor \\((P/P^\\circ)^{\\sum\\nu}\\) "
      + "falls as the pressure rises and the extent at which \\(Q=K\\) rises with it. Each reaction is exothermic, so by the {@vant-hoff-equation|van 't Hoff} "
      + "relation \\(K\\) falls as the temperature rises, and the conversion with it. A conversion below one is not a verdict on the route: "
      + "unreacted feed is separated and recycled at a cost in flow, compression and separation, which the next level of design prices, "
      + "and with recycle the consumption of raw material is set by the selectivity and the losses, not by the {@single-pass-conversion|conversion per pass}. "
      + "A conversion of \\(10^{-6}\\) would end the route; a conversion of one half does not.",
    derivation: [
      { step: "The equilibrium constant is the exponential of the standard Gibbs energy of reaction, the sum of the standard Gibbs energies of the species over the coefficients (ideal gas, 1 bar).",
        eq: String.raw`K(T)=\exp\!\left(-\frac{\Delta G^\circ(T)}{R\,T}\right),\qquad \Delta G^\circ=\sum_i \nu_i\,g_i^\circ(T)` },
      { step: "For an ideal-gas mixture the condition of equilibrium of the reaction is a product over the species, each raised to its coefficient.",
        eq: String.raw`K=\prod_i\left(\frac{y_i\,P}{P^\circ}\right)^{\nu_i}` },
      { step: "The amounts follow from the extent, with the feed at the stoichiometric ratio so that the extent equals the conversion of every reactant.",
        eq: String.raw`n_i=n_{i,0}+\nu_i\,\xi,\qquad y_i=\frac{n_i}{\sum_j n_j}` },
      { step: "For route A, fed with 1 kmol of CO and 2 kmol of H2, the product over the species reduces to one equation in the extent.",
        eq: String.raw`K\left(\frac{P}{P^\circ}\right)^{2}=\frac{\xi\,(3-2\xi)^{2}}{4\,(1-\xi)^{3}}` },
      { step: "The temperature enters through the van 't Hoff relation; with the enthalpy and {@entropy|entropy} of reaction held at their values at 298.15 K, integration gives a hand estimate of K.",
        eq: String.raw`\frac{\mathrm{d}\ln K}{\mathrm{d}T}=\frac{\Delta H^\circ}{R\,T^{2}},\qquad \ln K\approx-\frac{\Delta H^\circ_{298}}{R\,T}+\frac{\Delta S^\circ_{298}}{R}` },
    ],
    formula: String.raw`K(T)=\exp\!\left(-\frac{\Delta G^\circ(T)}{R\,T}\right)=\prod_i\left(\frac{y_i\,P}{P^\circ}\right)^{\nu_i}`,
    where: [
      { sym: "K", means: "the equilibrium constant of the route's reaction", unit: "-" },
      { sym: "T", means: "the reactor temperature", unit: "K" },
      { sym: "\\Delta G^\\circ", means: "the standard Gibbs energy of reaction", unit: "J/mol" },
      { sym: "R", means: "the gas constant", unit: "J/(mol K)" },
      { sym: "g_i^\\circ", means: "the standard molar {@gibbs-energy|Gibbs energy} of species i, ideal gas at 1 bar, on the datum of the elements", unit: "J/mol" },
      { sym: "\\nu_i", means: "the stoichiometric coefficient of species i", unit: "-" },
      { sym: "y_i", means: "the mole fraction of species i at equilibrium", unit: "-" },
      { sym: "P", means: "the reactor pressure", unit: "bar" },
      { sym: "P^\\circ", means: "the standard pressure, 1 bar", unit: "bar" },
      { sym: "n_i", means: "the amount of species i at the extent \\xi", unit: "kmol" },
      { sym: "n_{i,0}", means: "the amount of species i in the feed", unit: "kmol" },
      { sym: "\\xi", means: "the extent of the reaction, equal to the conversion of every reactant for a stoichiometric feed", unit: "-" },
      { sym: "n_j", means: "the amount of species j at the extent \\xi (the sum runs over all species)", unit: "kmol" },
      { sym: "\\Delta H^\\circ", means: "the standard enthalpy of reaction", unit: "J/mol" },
      { sym: "\\Delta H^\\circ_{298}", means: "the standard enthalpy of reaction at 298.15 K", unit: "J/mol" },
      { sym: "\\Delta S^\\circ_{298}", means: "the standard entropy of reaction at 298.15 K", unit: "J/(mol K)" },
    ],
    note: "In the engine. equilibriumReactor (src/unitOperations/reactor/EquilibriumReactor.cpp) solves \\(\\ln Q=\\ln K\\) for the "
      + "logarithms of the amounts by a damped {@newton-method|Newton iteration}; \\(K\\) comes from Reaction::equilibrium (src/thermo/reaction/Reaction.cpp), "
      + "\\(\\exp(-\\Delta G^\\circ/RT)\\) with \\(g_i^\\circ\\) the ideal-gas Gibbs energy at 1 bar from the species' formation data and "
      + "heat capacity. Under an {@equation-of-state|equation of state} the engine multiplies each \\(y_i\\) by its {@fugacity|fugacity} coefficient (the real-gas condition "
      + "of Smith, Van Ness and Abbott); the witness declares an ideal gas, so the relation above is the one evaluated. "
      + "Where the textbook differs: the hand estimate in the last derivation step holds \\(\\Delta H^\\circ\\) and \\(\\Delta S^\\circ\\) at 298.15 K and so omits "
      + "the heat-capacity term the engine carries. Validity. Single reaction, ideal gas, stoichiometric feed.",
  },
  {
    n: 5,
    title: "Heat of reaction",
    body: "The heat that a reactor must remove or supply is the enthalpy of reaction, the sum of the molar enthalpies of the species over "
      + "the coefficients, each enthalpy including the enthalpy of formation. It is stated per mole of the reaction as written, "
      + "and the heat per mole of product follows by dividing by \\(\\nu_P\\); route C is written for two moles of methanol, so its figure "
      + "per mole is half the reaction's. The heat per kilogram of product, the figure that sizes a cooler, is \\(q\\). "
      + "Heat is also a hazard: an exothermic reaction whose rate rises with temperature can run away, and route C is an oxidation "
      + "carried out beside the combustion of the same methane, which releases several times more heat per mole of methane. "
      + "The filter on heat is where the safety assessment begins.",
    formula: String.raw`\Delta H_\mathrm{rxn}(T)=\sum_i \nu_i\,h_i(T),\qquad q=\frac{-\Delta H_\mathrm{rxn}}{\nu_P\,M_P}`,
    where: [
      { sym: "\\Delta H_\\mathrm{rxn}", means: "the enthalpy of reaction as written, on the datum of the elements", unit: "kJ/mol" },
      { sym: "T", means: "the reactor temperature", unit: "K" },
      { sym: "\\nu_i", means: "the stoichiometric coefficient of species i", unit: "-" },
      { sym: "h_i", means: "the molar enthalpy of species i, enthalpy of formation included", unit: "kJ/mol" },
      { sym: "q", means: "the heat released per kilogram of product (kJ/mol over kg/kmol gives MJ/kg)", unit: "MJ/kg" },
      { sym: "\\nu_P", means: "the stoichiometric coefficient of the product", unit: "-" },
      { sym: "M_P", means: "the molar mass of the product", unit: "kg/kmol" },
    ],
    note: "In the engine. conversionReactor at a conversion of one (src/unitOperations/reactor/ConversionReactor.cpp) publishes "
      + "dHrxn_kJ_per_mol as \\(\\sum\\nu_i h_i(T)\\) with \\(h_i\\) the ideal-gas enthalpy of the species at the reactor temperature "
      + "(shared resolver src/unitOperations/reactor/ReactionHeat.H), per mole of extent as written; the chapter divides by \\(\\nu_P\\). "
      + "Validity. Ideal gas; the heat of a reaction in the liquid phase differs by the heats of vaporisation of the participants.",
  },
  {
    n: 6,
    title: "Composition at the minimum of Gibbs energy",
    body: "The equilibrium conversion of the third filter answers one question: how far the route's own reaction can go. It does not "
      + "say whether the atoms stop at the product when nothing else is excluded. That is the composition at the minimum of the Gibbs "
      + "energy of the mixture over every species of the case, subject to the balance of each element. For route C the "
      + "equilibrium reactor reports the largest constant of the three, and the Gibbs reactor, given the same methane and oxygen and "
      + "every species of the case, puts almost no methanol in the outlet. The oxygen is consumed by the combustion "
      + "\\(\\mathrm{CH_4}+2\\,\\mathrm{O_2}\\rightarrow\\mathrm{CO_2}+2\\,\\mathrm{H_2O}\\), which is favoured far more than the formation of methanol, and "
      + "oxygen limits it: the feed carries one mole of oxygen for two of methane, so at most a quarter of the methane burns. The outlet "
      + "mole fraction of methane is a different quantity from that conversion, because the methane was fed in excess and the unburned "
      + "part is diluted only by the water and the carbon dioxide formed. "
      + "The conclusion for the route: the product is not where the Gibbs energy is lowest, so the route stands or falls on a catalyst "
      + "that stops the reaction at methanol, a question of rates that no thermodynamic screen answers. Direct oxidation of methane "
      + "to methanol has been pursued for decades and is not the route by which methanol is made at scale. Routes A and B carry the same "
      + "dependence on selectivity at a milder scale: with methanation allowed, the equilibrium of synthesis gas is methane.",
    derivation: [
      { step: "The Gibbs energy of the mixture is the sum of the amounts times the {@chemical-potential|chemical potentials}, minimised subject to the amount of each element being fixed.",
        eq: String.raw`G=\sum_i n_i\,\mu_i,\qquad \sum_i a_{ki}\,n_i=b_k` },
      { step: "The condition of the minimum is that each chemical potential equals a combination of multipliers, one per element; for an ideal gas the potential is written with the mole fraction.",
        eq: String.raw`\mu_i^\circ+R\,T\ln\frac{y_i\,P}{P^\circ}=\sum_k \lambda_k\,a_{ki}` },
      { step: "Where the combustion is the only sink of oxygen and consumes two moles of oxygen per mole of methane, the oxygen sets an upper bound on the conversion of methane.",
        eq: String.raw`X_\mathrm{max}=\frac{n_{\mathrm{O_2}}}{2\,n_{\mathrm{CH_4}}}` },
    ],
    formula: String.raw`\mu_i^\circ+R\,T\ln\frac{y_i\,P}{P^\circ}=\sum_k \lambda_k\,a_{ki}`,
    where: [
      { sym: "G", means: "the Gibbs energy of the mixture: the sum of the amounts times their {@partial-molar-property|partial molar} Gibbs energies", unit: "J" },
      { sym: "n_i", means: "the amount of species i", unit: "mol" },
      { sym: "\\mu_i", means: "the chemical potential of species i", unit: "J/mol" },
      { sym: "a_{ki}", means: "the number of atoms of element k in a molecule of species i", unit: "-" },
      { sym: "b_k", means: "the amount of element k fed", unit: "mol" },
      { sym: "\\mu_i^\\circ", means: "the standard chemical potential of species i, ideal gas at 1 bar", unit: "J/mol" },
      { sym: "R", means: "the gas constant", unit: "J/(mol K)" },
      { sym: "T", means: "the reactor temperature", unit: "K" },
      { sym: "y_i", means: "the mole fraction of species i in the outlet", unit: "-" },
      { sym: "P", means: "the reactor pressure", unit: "bar" },
      { sym: "P^\\circ", means: "the standard pressure, 1 bar", unit: "bar" },
      { sym: "\\lambda_k", means: "the multiplier of the balance of element k", unit: "J/mol" },
      { sym: "X_\\mathrm{max}", means: "the largest conversion of methane the oxygen of the feed allows through the combustion", unit: "-" },
      { sym: "n_{\\mathrm{O_2}}", means: "the amount of oxygen fed", unit: "mol" },
      { sym: "n_{\\mathrm{CH_4}}", means: "the amount of methane fed", unit: "mol" },
    ],
    note: "In the engine. gibbsReactor (src/unitOperations/reactor/GibbsReactor.cpp) minimises \\(G\\) over the species the case lists, with the "
      + "{@element-balance|element balances} C, H and O, and prints the multipliers \\(\\lambda_k\\) (KPI lambda_C, lambda_H, lambda_O). The package is the ideal gas of "
      + "the witness. Validity. The result is the thermodynamic limit of the listed species; a species the case does not list (carbon, ethane, formaldehyde) is not offered to the minimum.",
  },
  {
    n: 7,
    title: "Safety, environment, legal position, economics, control and throughput",
    body: "The remaining criteria need no rate constant and any one of them can end a route. Pharmaceutical process chemists listed them "
      + "as SELECT (Butters et al., Chem. Rev. 106 (2006) 3002): safety, environmental, legal, economics, control, throughput. "
      + "Safety: route C mixes methane with pure oxygen at 50 bar, and the position of that mixture relative to its flammable envelope at the "
      + "operating temperature and pressure is the first measurement. Environment: route B consumes carbon dioxide only if its hydrogen is made "
      + "without emitting more. Legal: whether the route is free to operate under the patents. Economics: whether the route pays once "
      + "the plant is costed, a test the gross margin only begins. Control: whether the product can be made to specification reliably. "
      + "Throughput: whether it can be made in the quantity and the time required from raw materials that are available.",
  },
  {
    n: 8,
    title: "Kinetics",
    body: "The route that survives goes to the laboratory, where catalysts are screened first for selectivity and then for activity. "
      + "A rate law is measured only for the route that is left, and only then can a reactor be sized. The rate is the most expensive "
      + "fact of the funnel and is obtained last; the next level of treatment, from the equilibrium limit to the kinetic reactor, is the chapter on the "
      + "ladder of reactor models.",
  },
];

export const SCREEN_LIMITS: readonly LessonLimit[] = [
  {
    id: "prices",
    title: "Prices",
    body: "The repository curates no prices, and a price with a citation invented for the purpose could not be detected as false. "
      + "The starting values are round numbers chosen to make the arithmetic visible, and the ranking by margin follows whatever "
      + "values are set. Prices that can be cited are required before a ranking is read as a result.",
  },
  {
    id: "boundary",
    title: "System boundary of the margin",
    body: "A comparison of equal standing starts every route from the same raw material: natural gas, reformed to synthesis gas for A, "
      + "and the source of the hydrogen of B. The boundary of this screen is the reactor feed, which favours whichever route has the "
      + "dearest feed preparation hidden in a price.",
  },
  {
    id: "one-reaction",
    title: "One reaction per route, ideal gas",
    body: "A reactor for the hydrogenation of carbon dioxide also carries the reverse water-gas shift, and a synthesis gas contains carbon "
      + "dioxide. The declaration of both reactions is the subject of the chapter on declared pathways. At 50 bar the ideal gas is "
      + "an approximation shared by every reactor of the witness.",
  },
  {
    id: "hand-estimate",
    title: "Constant enthalpy and entropy in the hand estimate of K",
    body: "The estimate holds the enthalpy and entropy of reaction at their values at 298.15 K, so it omits the heat capacity of reaction. "
      + "It is an estimate of the {@order-of-magnitude|order of magnitude} of K, and the distance from the engine's value grows with the distance of the temperature from 298.15 K.",
  },
  {
    id: "mass-metrics",
    title: "Atom economy as a mass metric",
    body: "It assumes complete conversion and excludes solvents, separations and energy. Waste metrics measured on a running process go "
      + "further and need the process.",
  },
  {
    id: "sources",
    title: "Citation of the sources",
    body: "Douglas (1988), Trost (1991) and Butters et al. (2006) are cited by work, without page or equation numbers; Smith, Van Ness and Abbott "
      + "by chapter. The chapter sets no measured equilibrium constant beside the engine's: its comparison is with the engine's own run and with a hand estimate from the catalogue's formation data.",
  },
];

export const SCREEN_QUIZ: readonly QuizQuestion[] = [
  {
    id: "order", steps: [1],
    q: "Why does a route screen begin with stoichiometry and prices and leave the rate law to the end?",
    options: [
      "Rate laws are not needed to design a reactor",
      "The filters are ordered by cost, and the rate is the dearest fact in the funnel",
      "Stoichiometry is more accurate than a measured rate",
      "A rate law cannot be written for a route that makes money",
    ],
    correct: 1,
    feedback: "The known routes pass through filters in order of cost: arithmetic, then thermodynamics, then laboratory work. "
      + "Most routes are removed early, so the rate is measured last, for the one route left.",
    origins: ["page"],
  },
  {
    id: "margin-bound", steps: [2],
    q: "A route has a negative stoichiometric gross margin within the boundary of the screen. Why does reactor design not rescue it within that boundary?",
    options: [
      "A good catalyst raises the price of the product",
      "The margin is a rough estimate and is often wrong in sign",
      "Conversion above 100 % is possible with recycle",
      "The margin is an upper bound, and everything downstream only adds cost",
    ],
    correct: 3,
    feedback: "The margin assumes complete conversion and selectivity and pays for no energy, equipment or labour. A negative upper bound cannot be improved downstream; "
      + "moving the boundary (a co-product credit) means applying the test again.",
    origins: ["page"],
  },
  {
    id: "hydrogen-break-even", steps: [2],
    q: "Route B at a methanol price of 0.40 €/kg and a carbon dioxide price of 0.05 €/kg. At what hydrogen price is the stoichiometric gross margin zero?",
    options: [
      "0.55 €/kg",
      "1.17 €/kg",
      "2.10 €/kg",
      "1.76 €/kg",
    ],
    correct: 3,
    feedback: "Per kilogram of methanol, route B consumes 3 × 2.016/32.042 = 0.189 kg of hydrogen and 44.01/32.042 = 1.373 kg of carbon dioxide, "
      + "which cost 0.069 €. The margin vanishes at p = (0.40 − 0.069)/0.189 = 1.76 €/kg.",
    origins: ["page"],
  },
  {
    id: "partial-conversion", steps: [4],
    q: "The equilibrium reactor gives a conversion of about one half per pass for a route at the temperature of the catalyst. What follows for the route?",
    options: [
      "The route is removed, since half the feed is wasted",
      "The route needs a recycle, whose cost the next level of design prices; it is not a verdict",
      "The route must run at a lower pressure",
      "Thermodynamics forbids a route only when the conversion is below 90 %",
    ],
    correct: 1,
    feedback: "A partial conversion means unreacted feed is separated and recycled, at a cost in flow, compression and separation. "
      + "With the recycle the overall yield is set by selectivity and losses. A conversion near zero would be a verdict.",
    origins: ["page"],
  },
  {
    id: "hand-estimate-K", steps: [4],
    q: "For route A the standard enthalpy and entropy of reaction at 298.15 K are −90.4 kJ/mol and −219 J/(mol K). With both held constant, what is K at 500 K?",
    options: [
      "1.0 × 10⁻²",
      "1.0 × 10⁻⁴",
      "3.4 × 10⁻³",
      "1.0",
    ],
    correct: 0,
    feedback: "ln K = −ΔH/(RT) + ΔS/R = 90 400/(8.314 × 500) − 219/8.314 = 21.75 − 26.34 = −4.6, so K = 1.0 × 10⁻². "
      + "The constant-enthalpy estimate omits the heat capacity of reaction.",
    origins: ["page"],
  },
  {
    id: "heat-duty", steps: [5],
    q: "Route A releases 98.4 kJ per mole of methanol. What heat must be removed from a reactor that makes 10 kg/s of methanol?",
    options: [
      "3.07 MW",
      "9.84 MW",
      "98.4 MW",
      "30.7 MW",
    ],
    correct: 3,
    feedback: "10 kg/s over 0.032042 kg/mol is 312 mol/s, and 312 × 98.4 kJ/mol = 30.7 MW.",
    origins: ["page"],
  },
  {
    id: "equilibrium-vs-selectivity", steps: [4, 6],
    q: "Route C has the largest equilibrium constant of the three, yet a Gibbs reactor given the same methane and oxygen produces almost no methanol. What does this show?",
    options: [
      "A large K for the route's own reaction does not show that the atoms stop at the product",
      "The Gibbs reactor is wrong whenever it disagrees with the route's K",
      "Methanol is thermodynamically impossible from methane",
      "Oxygen should be fed in excess so that it is not limiting",
    ],
    correct: 0,
    feedback: "The equilibrium reactor asks only the route's own reaction. Left free, the atoms go to the combustion products, which lie far lower in Gibbs energy, "
      + "so the route depends on a catalyst that stops at methanol, a question of rates.",
    origins: ["page"],
  },
];
