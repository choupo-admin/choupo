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
  The text of the chapter "Reaction enthalpy and temperature" (tool
  reaction-enthalpy; C535, docs/design/c535-handbook-chapter.md; the topic was
  commissioned 2026-10-02, DEV.md 4c C31): the opening paragraph, one step per
  quantity or relation, the problems and the limits.

  The relations are written as the engine evaluates them, read in
  src/propertyOps/ReactionGibbs.cpp (the operation of the witness),
  src/thermo/Component.cpp (h_formation, gasLegH_) and
  src/unitOperations/reactor/ReactionHeat.cpp (reactionHeat, the reactors'
  door to the same sum).  The numbers of the chapter are not typed here: the
  figure and the worked examples in ReactionEnthalpyTool.tsx carry them, from
  the witness run (tutorials/props/gibbs/reactionEnthalpy01_haber_kirchhoff)
  and from the catalogue records it reads; their arithmetic is in
  reactionEnthalpyBench.ts.
\*---------------------------------------------------------------------------*/

import type { LessonStep, LessonLimit } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, LessonLimit };

/** The opening paragraph: the chapter's summary. */
export const ENTHALPY_OPENING = "The standard reaction enthalpy \\(\\Delta_r H^\\circ\\) is the enthalpy change "
  + "when the reactants, each pure in its standard state, become the products in theirs.  The degree sign fixes "
  + "the standard state (1 bar, each species in its reference phase) and leaves the temperature free: "
  + "\\(\\Delta_r H^\\circ\\) is a function of temperature, and a table prints its value at 298.15 K only.  "
  + "Kirchhoff's relation moves the value to another temperature by the integral of the reaction heat capacity "
  + "\\(\\Delta_r c_p^\\circ\\).  The engine evaluates the sum of the species' enthalpies directly, each as its "
  + "formation enthalpy at 298.15 K plus the integral of its own heat-capacity polynomial.  The figure is the "
  + "engine's value for N\\(_2\\) + 3 H\\(_2\\) \\(\\to\\) 2 NH\\(_3\\), every species an ideal gas at 1 bar, "
  + "at seven temperatures from 298.15 K to 800 K, per mole of ammonia.";

export const ENTHALPY_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Standard reaction enthalpy",
    body: "A table gives the standard reaction enthalpy of ammonia synthesis as a single number per mole of "
      + "ammonia, and the degree sign invites the reading \"at 25 °C\".  The degree sign fixes the standard "
      + "state: the standard pressure, 1 bar, and each species in its reference phase (here the ideal gas).  "
      + "It fixes nothing about temperature.  The IUPAC recommendations of 1982 leave temperature out of the "
      + "definition of a standard state (Pure Appl. Chem. 54 (1982) 1239).  Tables are "
      + "printed at 298.15 K because a table is printed at one temperature.  A standard reaction enthalpy "
      + "exists at every temperature, and the tabulated one is the value at 298.15 K.  The coefficient "
      + "\\(\\nu_i\\) refers to the reaction as written: N\\(_2\\) + 3 H\\(_2\\) \\(\\to\\) 2 NH\\(_3\\) has "
      + "\\(\\nu = -1, -3, +2\\), and the enthalpy is then per mole of reaction; dividing by the 2 moles of "
      + "ammonia made gives the figure's unit, kJ per mole of NH\\(_3\\).",
    formula: String.raw`\Delta_r H^\circ(T) = \sum_i \nu_i\, h_i^\circ(T)`,
    where: [
      { sym: "\\Delta_r H^\\circ", means: "the standard reaction enthalpy: the "
        + "enthalpy change when the reactants, each pure in its standard "
        + "state, become the products in theirs, at the temperature T",
        unit: "J per mole of reaction" },
      { sym: "T", means: "the temperature it is evaluated at, any "
        + "temperature and not only 298.15 K", unit: "K" },
      { sym: "\\nu_i", means: "the {@stoichiometric-coefficient|stoichiometric coefficient} of species i, "
        + "negative for a reactant and positive for a product", unit: "-" },
      { sym: "h_i^\\circ", means: "the molar enthalpy of species i in its "
        + "standard state, on the elements datum: its formation enthalpy at "
        + "298.15 K plus the heat needed to bring it from 298.15 K to T",
        unit: "J/mol" },
      { sym: "i", means: "the species index", unit: "-" },
    ],
    leadsTo: { tool: "heat-of-reaction", toolLabel: "Heat of reaction", stepTitle: "A small difference between large numbers",
      body: "This chapter prices gases, whose reaction enthalpies are often large.  That one takes the same sum to reactions in a liquid and asks how well the result is known." },
  },
  {
    n: 2,
    title: "Kirchhoff's relation",
    defines: [
      { id: "kirchhoff-relation", name: "Kirchhoff's relation",
        terms: ["Kirchhoff's relation", "Kirchhoff relation"] },
    ],
    body: "Kirchhoff's relation gives the change of the standard reaction enthalpy.  Each species' standard enthalpy changes with temperature by its own heat capacity.  Summed with the "
      + "stoichiometric coefficients, the reaction enthalpy changes by the heat capacity of the products minus "
      + "that of the reactants.  Products that store more heat than the reactants make the reaction more "
      + "endothermic as the temperature rises; products that store less make it more exothermic.  Integrated "
      + "from the table temperature, the relation gives \\(\\Delta_r H^\\circ(T)\\) from the tabulated "
      + "\\(\\Delta_r H^\\circ(T_0)\\) and the reaction heat capacity.  Holding \\(\\Delta_r c_p^\\circ\\) "
      + "constant gives a straight line in T; the heat capacities themselves depend on temperature, so the line "
      + "is an approximation whose error grows with the distance from \\(T_0\\).  The relation holds along one "
      + "phase of every species.  A species that changes phase between \\(T_0\\) and T adds its {@latent-heat|latent heat} "
      + "at the transition, which the integral does not contain.",
    formula: String.raw`\frac{\mathrm{d}\,\Delta_r H^\circ}{\mathrm{d}T} = \Delta_r c_p^\circ
\qquad
\Delta_r H^\circ(T) = \Delta_r H^\circ(T_0) + \int_{T_0}^{T} \Delta_r c_p^\circ\,\mathrm{d}T`,
    where: [
      { sym: "\\Delta_r c_p^\\circ", means: "the reaction heat capacity: the sum "
        + "of the species' standard molar heat capacities weighted by their "
        + "stoichiometric coefficients", unit: "J/(K mol of reaction)" },
      { sym: "T_0", means: "the temperature of the table, 298.15 K", unit: "K" },
      { sym: "\\Delta_f H_i^\\circ", means: "the standard formation enthalpy of "
        + "species i at the table temperature: the number the table prints",
        unit: "J/mol" },
      { sym: "c_{p,i}^\\circ", means: "the standard molar heat capacity of "
        + "species i", unit: "J/(mol K)" },
    ],
    derivation: [
      { step: "Each species' standard enthalpy is its formation enthalpy at "
          + "the table temperature plus its sensible heat.",
        eq: String.raw`h_i^\circ(T) = \Delta_f H_i^\circ(T_0) + \int_{T_0}^{T} c_{p,i}^\circ\,\mathrm{d}T` },
      { step: "Multiplication by the stoichiometric coefficients and summation give the reaction enthalpy.",
        eq: String.raw`\Delta_r H^\circ(T) = \sum_i \nu_i\,\Delta_f H_i^\circ(T_0)
  + \int_{T_0}^{T} \sum_i \nu_i\, c_{p,i}^\circ\,\mathrm{d}T` },
      { step: "The first sum is the tabulated reaction enthalpy, and the sum "
          + "under the integral is the reaction heat capacity." },
    ],
    //  DEV.md 4c C43 (Vítor, 2026-10-07): a pointer to where the chain
    //  continues, never a copy of Standard State's own derivation.
    leadsTo: {
      tool: "standard-state",
      toolLabel: "Standard State",
      stepTitle: "Temperature dependence of the equilibrium constant",
      body: "Kirchhoff's relation gives the change of the reaction enthalpy with "
        + "temperature.  The Gibbs–Helmholtz relation connects the reaction enthalpy "
        + "to the change of the reaction {@gibbs-energy|Gibbs energy} over T with temperature, "
        + "and \\(\\Delta G^\\circ = -RT\\ln K\\) turns that into {@vant-hoff-equation|van 't Hoff}'s relation for the {@equilibrium-constant|equilibrium "
        + "constant}.  The chain has three links:",
      chain: String.raw`\Delta_r c_p^\circ
\xrightarrow{\ \text{Kirchhoff}\ }
\Delta_r H^\circ(T)
\xrightarrow{\ \text{Gibbs--Helmholtz}\ }
\frac{\Delta_r G^\circ(T)}{T}
\xrightarrow{\ \Delta_r G^\circ = -RT\ln K\ }
K(T)`,
    },
  },
  {
    n: 3,
    title: "Evaluation in the engine",
    body: "The engine does not integrate a constant \\(\\Delta_r c_p^\\circ\\).  For each species it holds the "
      + "formation enthalpy at 298.15 K and an ideal-gas heat-capacity polynomial of its catalogue record, and "
      + "forms \\(h_i^\\circ(T)\\) by integrating that polynomial term by term from 298.15 K "
      + "(Component.cpp, h_formation, gas leg).  The operation reactionGibbs sums "
      + "\\(\\nu_i h_i^\\circ\\) over the reaction (ReactionGibbs.cpp); at exactly 298.15 K it takes the "
      + "record's formation enthalpy itself and integrates nothing.  The reactors take the same sum through "
      + "reactionHeat (ReactionHeat.cpp), at the temperature the caller passes, with each species on the "
      + "standard-state phase leg at 1 bar.  The textbook form with a constant \\(\\Delta_r c_p^\\circ\\) is "
      + "the first-order truncation of this sum: the engine's \\(\\Delta_r c_p^\\circ(T)\\) is a cubic "
      + "polynomial in T, and its integral is the exact Kirchhoff integral of the records.  Pressure does not "
      + "enter: the value is the standard one, whatever pressure a stream carries.  The witness reports the "
      + "enthalpy per mole of reaction at each declared temperature; the chapter divides by the two moles of "
      + "ammonia.  A record states the temperature span of its polynomial, and the chapter's temperatures lie "
      + "inside the span of all three records.",
    formula: String.raw`c_{p,i}^\circ(T) = a_i + b_i T + c_i T^2 + d_i T^3 \qquad
\Delta_r H^\circ(T) = \sum_i \nu_i\,\Delta_f H_i^\circ(T_0) + \sum_i \nu_i \int_{T_0}^{T} c_{p,i}^\circ\,\mathrm{d}T`,
    where: [
      { sym: "a_i", means: "the constant coefficient of the heat-capacity polynomial of species i, from its "
        + "catalogue record (the idealGasHeatCapacity block)", unit: "J/(mol K)" },
      { sym: "b_i", means: "the coefficient of T in that polynomial", unit: "J/(mol K2)" },
      { sym: "c_i", means: "the coefficient of T² in that polynomial", unit: "J/(mol K3)" },
      { sym: "d_i", means: "the coefficient of T³ in that polynomial", unit: "J/(mol K4)" },
    ],
    note: "The witness is tutorials/props/gibbs/reactionEnthalpy01_haber_kirchhoff, operation haberT; its "
      + "diagnostics are named haberBosch_T<temperature, integer kelvin>K_dH_kJ_mol, so that 773.15 K is read "
      + "as the key of 773 K.  Its 298.15 K row reproduces the Haber-Bosch row of the case "
      + "landscape06_nitrogen_fixation_routes, because the two cases price on one formation surface.",
  },
  {
    n: 4,
    title: "Heat released in an isothermal reactor balance",
    body: "A reactor with feed and product both at the reactor temperature T has a heat duty that can be "
      + "written along two paths.  Path 1 uses the 298.15 K datum: the reactants are cooled from T to 298.15 K "
      + "(the heat they give back is the sensible heat of the reactants), the reaction proceeds at 298.15 K "
      + "with \\(\\Delta_r H^\\circ(T_0)\\), and the product is heated to T.  Path 2 reacts at the reactor "
      + "temperature with \\(\\Delta_r H^\\circ(T)\\).  Both give the same duty, because Kirchhoff's relation "
      + "is the statement that the sensible terms of path 1 add up to "
      + "\\(\\Delta_r H^\\circ(T) - \\Delta_r H^\\circ(T_0)\\).  The value at 298.15 K is therefore correct "
      + "when its sensible terms accompany it and, used alone as the heat released at T in a balance whose feed "
      + "and product are both at T, under-states the heat removal of ammonia synthesis, whose "
      + "\\(\\Delta_r c_p^\\circ\\) is negative; for a reaction with a positive \\(\\Delta_r c_p^\\circ\\) it over-states it.  That error belongs to this "
      + "balance; a balance with a different feed temperature or with steam raising has its own.",
    formula: String.raw`q = \Delta_r H^\circ(T_0) - q_\mathrm{R} + q_\mathrm{P} = \Delta_r H^\circ(T)`,
    where: [
      { sym: "q", means: "the heat of the isothermal balance per mole of ammonia made, negative when released",
        unit: "J/mol" },
      { sym: "q_\\mathrm{R}", means: "the sensible heat taking the reactants from 298.15 K to T, per mole of "
        + "ammonia made", unit: "J/mol" },
      { sym: "q_\\mathrm{P}", means: "the sensible heat taking the product from 298.15 K to T, per mole of "
        + "ammonia made", unit: "J/mol" },
    ],
  },
  {
    n: 5,
    title: "Adiabatic temperature rise",
    body: "For a bed without heat exchange the balance is \\(H_\\mathrm{in}(T_\\mathrm{in}) = "
      + "H_\\mathrm{out}(T_\\mathrm{out})\\), which fixes the outlet temperature.  Written as a rise it takes "
      + "the reaction enthalpy at the inlet temperature (react first at \\(T_\\mathrm{in}\\), then heat the "
      + "outlet mixture to \\(T_\\mathrm{out}\\)) and the mean heat capacity of the outlet mixture.  The "
      + "298.15 K value in its place is wrong by the relative difference between \\(\\Delta_r H^\\circ\\) at "
      + "298.15 K and at \\(T_\\mathrm{in}\\); this is zero at 298.15 K and grows with the inlet temperature.  "
      + "The formula is an estimate of {@order-of-magnitude|order of magnitude}: the heat capacity of the gas also changes along "
      + "the bed, and the composition changes as it reacts.",
    formula: String.raw`\Delta T_\mathrm{ad} \approx
\frac{\left(-\Delta_r H^\circ(T_\mathrm{in})\right)\,\dot{\xi}}{\dot{F}\,\bar{c}_p}`,
    where: [
      { sym: "\\Delta T_\\mathrm{ad}", means: "the adiabatic temperature rise "
        + "of a catalyst bed, T_out − T_in", unit: "K" },
      { sym: "T_\\mathrm{in}", means: "the temperature of the feed entering "
        + "the bed, where the reaction enthalpy is evaluated", unit: "K" },
      { sym: "\\dot{\\xi}", means: "the {@extent-of-reaction|extent of reaction} per second in the "
        + "bed", unit: "mol of reaction/s" },
      { sym: "\\dot{F}", means: "the total molar flow leaving the bed", unit:
        "mol/s" },
      { sym: "\\bar{c}_p", means: "the mean molar heat capacity of the "
        + "outlet mixture between T_in and T_out", unit: "J/(mol K)" },
    ],
  },
  {
    n: 6,
    title: "Energy balance on the elements datum",
    body: "The energy balance of a reactor can be written without a reaction enthalpy: every stream is priced "
      + "on the elements datum, each species' enthalpy including its formation enthalpy, and the outlet is "
      + "balanced against the inlet, each at its own temperature.  The heat of reaction at the reactor's "
      + "temperature is then contained in the difference, the Hess cycle is carried out by the bookkeeping, "
      + "and no temperature has to be chosen for it.  This is how the steady reactors close their energy "
      + "balance.  Where a reactor announces a reaction enthalpy it evaluates the sum of the engine evaluation above at "
      + "its own temperature through reactionHeat (called in PFR.cpp, BatchReactor.cpp and DynamicCSTR.cpp), "
      + "and never at 298.15 K; the adiabatic liquid mode of BatchReactor.cpp re-evaluates the heat at the "
      + "running temperature (liquidHeatAt_).  When a species carries no formation datum, reactionHeat uses a "
      + "declared dictionary value and announces it; with neither, the heat is unknown, and a balance that needs it is refused.",
    formula: String.raw`\dot{Q} = \sum_i \dot{n}_i^\mathrm{out}\, h_i(T_\mathrm{out})
- \sum_i \dot{n}_i^\mathrm{in}\, h_i(T_\mathrm{in})`,
    where: [
      { sym: "\\dot{Q}", means: "the heat the reactor exchanges with its "
        + "surroundings, positive into the reactor", unit: "W" },
      { sym: "\\dot{n}_i^\\mathrm{out}", means: "the outlet molar flow of "
        + "species i", unit: "mol/s" },
      { sym: "\\dot{n}_i^\\mathrm{in}", means: "the inlet molar flow of "
        + "species i", unit: "mol/s" },
      { sym: "h_i", means: "the molar enthalpy of species i on the elements "
        + "datum, at the stream's own temperature and pressure", unit:
        "J/mol" },
      { sym: "T_\\mathrm{out}", means: "the outlet temperature", unit: "K" },
    ],
  },
  {
    n: 7,
    title: "Range of the tabulated value",
    body: "The tabulated value serves when the correction of Kirchhoff's relation is small against it: a reactor "
      + "close to 298.15 K, or a reaction whose products and reactants have nearly the same heat capacity.  "
      + "A one-line check multiplies a rough reaction heat capacity, for example its value at 298.15 K, by "
      + "the distance from 298.15 K and compares the product with the tabulated value.  A reaction heat "
      + "capacity held constant over a wide range is itself an approximation, and its error is visible in "
      + "the engine's values.",
    formula: String.raw`\left|\Delta_r c_p^\circ\right|\,\left|T - T_0\right| \ll \left|\Delta_r H^\circ(T_0)\right|`,
    where: [],
  },
];

export const ENTHALPY_LIMITS: readonly LessonLimit[] = [
  {
    id: "standard-pressure",
    title: "Standard pressure",
    body: "The chapter treats the standard reaction enthalpy: each gas ideal, at 1 bar.  At a loop pressure of "
      + "150 bar the real gases depart from that, and the enthalpy of the real mixture carries a residual "
      + "term that the standard one lacks.  A Choupo case at that pressure prices its streams with its "
      + "declared {@equation-of-state|equation of state}; the chapter shows the standard part.",
  },
  {
    id: "one-phase-path",
    title: "Single phase along the integration path",
    body: "Between 298.15 K and T every species of the example stays a gas.  A reaction with a species that "
      + "condenses or melts in that range adds the latent heat on its path, and the simple integral "
      + "contains only the sensible heat of one phase.",
  },
  {
    id: "cp-polynomials",
    title: "Heat-capacity polynomials",
    body: "The engine's reaction heat capacity is the sum of three catalogue polynomials, each stated for a "
      + "temperature span.  The chapter's temperatures lie inside the three spans; outside a span the "
      + "polynomial is an extrapolation.",
  },
  {
    id: "base-data",
    title: "Base-data value",
    body: "The value of −46.1 kJ per mole of NH₃ compared with the engine's is that of the PEQ 2026-27 "
      + "project's base data (its section 2.4), a tabulated 298.15 K value.  The chapter reads it from that "
      + "document as given.",
  },
];

// ---- the problems -----------------------------------------------------------

export const ENTHALPY_QUIZ: readonly QuizQuestion[] = [
  {
    id: "degree-sign", steps: [1],
    q: "A table lists a standard reaction enthalpy.  What does the degree sign fix?",
    options: [
      "The temperature, 25 degrees C",
      "The standard state, the pressure and the reference phase of each "
        + "species, and nothing about temperature",
      "That the reaction is carried out at constant volume",
      "That the reaction is exothermic",
    ],
    correct: 1,
    feedback: "Temperature is not part of the definition of a standard "
      + "state, so there is a standard reaction enthalpy at every "
      + "temperature.  Tables print it at 298.15 K because a table is "
      + "printed at one temperature (Standard reaction enthalpy).",
  },
  {
    id: "kirchhoff", steps: [2],
    q: "The products of a reaction can store more heat than the reactants "
      + "(a positive reaction heat capacity).  What does Kirchhoff's relation "
      + "give for heating the system?",
    options: [
      "The reaction enthalpy is unchanged",
      "The reaction becomes more endothermic as the temperature rises",
      "The reaction becomes more exothermic as the temperature rises",
    ],
    correct: 1,
    feedback: "The reaction enthalpy changes with temperature by the "
      + "difference of the heat capacities of products and reactants.  "
      + "Products that store more heat make heating more endothermic, and "
      + "products that store less make it more exothermic (Kirchhoff's relation).",
  },
  {
    id: "ammonia-converter", steps: [3, 4],
    q: "The magnitude of the standard reaction enthalpy of ammonia synthesis is larger at 773.15 K than at "
      + "298.15 K.  What is the reason?",
    options: [
      "The reaction heat capacity 2 Cp(NH3) - Cp(N2) - 3 Cp(H2) is "
        + "negative, so the heat released grows with temperature",
      "The catalyst adds heat of its own",
      "The table value was measured with an error",
      "The pressure at the converter is higher than 1 bar",
    ],
    correct: 0,
    feedback: "The sign is decided by the heat capacities, not by the count of moles: "
      + "delta Cp = 2 Cp(NH3) - Cp(N2) - 3 Cp(H2) is negative here (the three moles of hydrogen and the nitrogen store more heat than the two of ammonia), "
      + "and delta H(T) = delta H(298.15 K) + integral of delta Cp dT, so the "
      + "magnitude grows with temperature (Kirchhoff's relation and its evaluation in the engine).  The 298.15 K "
      + "value used alone for the heat released at a higher temperature "
      + "omits that difference (isothermal reactor balance).",
    origins: ["engine"],
  },
  {
    id: "no-reaction-enthalpy", steps: [6, 7],
    q: "A steady reactor closes its energy balance with every stream "
      + "priced on the elements datum, each at its own temperature.  Which "
      + "temperature is chosen for the reaction enthalpy?",
    options: [
      "298.15 K, as in the table",
      "The inlet temperature",
      "None: the reaction heat at the reactor's temperature is already "
        + "inside the difference of the stream enthalpies",
    ],
    correct: 2,
    feedback: "With formation enthalpies included in every species "
      + "enthalpy the Hess cycle is done by the bookkeeping, so no "
      + "temperature has to be chosen (energy balance on the elements datum).  The 298.15 K value is "
      + "adequate only when the correction of Kirchhoff's relation is small (range of the tabulated value).",
  },
];
