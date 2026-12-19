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
  The text of the chapter "Enthalpy, the standard state and equilibrium"
  (tool standard-state; C535, docs/design/c535-handbook-chapter.md; the topic
  was commissioned 2026-10-03, DEV.md 4c C32): the opening paragraph, one step
  per quantity or relation, the problems and the limits.

  The relations are written as the engine evaluates them, read in
  src/thermo/Component.cpp (h_pure_ig, gasLegH_), src/thermo/ThermoPackage.cpp
  (H_real) and src/propertyOps/PropertyPoint.cpp (the operation of the
  witness, which publishes H_ig, H_R and H_real).  The numbers of the chapter
  are not typed here: the figure and the worked examples in
  StandardStateTool.tsx carry them, from the live run of the witness
  tutorials/props/thermo/standardState01_hydrogen_enthalpy_TP (42
  `propertyPoint` operations on SRK) and from its shipped reference table
  (Leachman et al. 2009, evaluated with CoolProp 8.0.0 by
  bin/curate/reference_h2_enthalpy.py).
\*---------------------------------------------------------------------------*/

import type { LessonStep, LessonLimit } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, LessonLimit };

/** The opening paragraph: the chapter's summary. */
export const STANDARD_STATE_OPENING = "The molar enthalpy \\(h\\) of a real gas depends on temperature and, less strongly, "
  + "on pressure.  The degree sign names a standard state, which fixes a pressure and a reference phase and leaves "
  + "the temperature free, so a standard property is a function of temperature.  The enthalpy of a stream is the "
  + "standard (ideal-gas) enthalpy at the stream's temperature plus a residual that the equation of state computes "
  + "at the stream's temperature and pressure.  The zero of enthalpy is a separate convention, and only differences "
  + "between states are measurable.  Equilibrium at fixed \\(T\\) and \\(P\\) is the minimum of the Gibbs energy, "
  + "and the standard Gibbs energy of reaction fixes the equilibrium constant \\(K(T)\\).  The figure is the "
  + "engine's enthalpy of hydrogen (SRK) from 300 K to 1000 K and from 1 bar to 1000 bar, against a reference "
  + "equation of state, both measured from the state 300 K and 1 bar.";

export const STANDARD_STATE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Enthalpy of a real gas against temperature and pressure",
    body: "The molar enthalpy of a pure gas is a function of two variables.  Every curve of the figure is "
      + "measured from one common state, 300 K and 1 bar, so that two curves differ by the amount a change of "
      + "state changes the enthalpy and by nothing else.  Along an isobar the enthalpy rises with temperature at "
      + "the rate of the heat capacity.  Along an isotherm it changes with pressure by a smaller amount, which "
      + "is not zero for a real gas.  The comparison is between two states at the same temperature; it is "
      + "not a compression, in which the gas also changes temperature.  A percentage of the enthalpy itself is "
      + "never quoted, because the value of \\(h\\) depends on where its zero was put (the zero of enthalpy "
      + "below); differences between named states are compared.",
    formula: String.raw`\Delta h = h(T, P) - h(300\,\text{K},\, 1\,\text{bar})`,
    where: [
      { sym: "\\Delta h", means: "the quantity drawn: the enthalpy difference "
        + "between a state and the common zero", unit: "kJ/mol" },
      { sym: "h", means: "molar enthalpy of the pure gas (the total enthalpy of a "
        + "stream is this times its molar flow)", unit: "kJ/mol" },
      { sym: "T", means: "temperature of the state", unit: "K" },
      { sym: "P", means: "pressure of the state", unit: "bar" },
    ],
  },
  {
    n: 2,
    title: "Reference pressure and pressure correction",
    body: "If the enthalpy is known along one pressure, a reference pressure, the enthalpy at any other pressure "
      + "is that curve plus the difference between the two pressures at the same temperature.  The identity is "
      + "trivial.  To approximate is to drop the bracket when it is small against the terms the calculation "
      + "needs; to correct is to evaluate it.  For an ideal gas the bracket is exactly zero and the enthalpy "
      + "depends on temperature alone; for a real gas it depends on both variables.  For liquids and solids "
      + "the pressure effect is small in many applications and is a derivative with a value, not a quantity "
      + "removed by definition.",
    formula: String.raw`h(T, P) = h(T, P_{\mathrm{ref}}) + \left[\, h(T, P) - h(T, P_{\mathrm{ref}}) \,\right]`,
    where: [
      { sym: "P_{\\mathrm{ref}}", means: "the reference pressure along which the "
        + "enthalpy is known (1 bar in the figure)", unit: "bar" },
      { sym: "v", means: "(derivation) molar volume", unit: "m³/mol" },
      { sym: "R", means: "(derivation) gas constant", unit: "J/(mol·K)" },
      { sym: "\\alpha_P", means: "(derivation) thermal expansion coefficient "
        + "of the gas at constant pressure", unit: "1/K" },
    ],
    derivation: [
      { step: "The pressure derivative of the enthalpy at constant temperature is a property of "
          + "the {@equation-of-state|equation of state} alone:",
        eq: String.raw`\left(\frac{\partial h}{\partial P}\right)_T = v - T \left(\frac{\partial v}{\partial T}\right)_P` },
      { step: "For an ideal gas the molar volume is RT/P, the second term equals v, and the two cancel:",
        eq: String.raw`v = \frac{R T}{P} \;\Rightarrow\; v - T\,\frac{R}{P} = 0` },
      { step: "For a real gas the cancellation is not exact.  With the thermal expansion coefficient "
          + "\\(\\alpha_P = (1/v)(\\partial v/\\partial T)_P\\) the derivative is \\(v(1 - T\\alpha_P)\\): positive "
          + "where \\(T\\alpha_P < 1\\), negative where \\(T\\alpha_P > 1\\), and zero on the Joule–Thomson "
          + "inversion curve.  Hydrogen above about 200 K has \\(T\\alpha_P < 1\\) and a positive derivative, "
          + "so each isotherm of the figure rises with pressure.  Integration from the reference pressure "
          + "to P gives the bracket of the identity." },
    ],
  },
  {
    n: 3,
    title: "Standard state",
    body: "The degree sign names a rule of reference, the standard state.  The temperature is not part of the "
      + "rule and is stated separately: the standard enthalpies at 298.15 K, at 700 K and at 1000 K are three "
      + "values of one function of temperature.  The standard pressure in current use is 1 bar; some sources "
      + "still use 1 atm, and the table's convention is identified wherever data from two sources meet.  For a "
      + "gas the standard state is the pure substance as an ideal gas at the standard pressure, a hypothetical "
      + "state that rests on no assumption about the real gas at that pressure.  For a pure liquid or solid it "
      + "is the pure substance in the stated phase at the standard pressure.  Standard states of solutes in "
      + "solution are outside this chapter.  The real gas at 1 bar and the ideal gas at 1 bar are different "
      + "states: the first is a state the gas can be in, the second is the rule the tables are built on.",
    formula: String.raw`h^\circ(298.15\,\text{K}), \quad h^\circ(700\,\text{K}), \quad h^\circ(1000\,\text{K})`,
    where: [
      { sym: "h^\\circ", means: "molar enthalpy in the standard state: the pure "
        + "substance at the standard pressure, as an ideal gas if a gas, in its "
        + "stated phase otherwise, evaluated at the temperature written in the "
        + "argument", unit: "kJ/mol" },
    ],
  },
  {
    n: 4,
    title: "Standard properties as functions of temperature",
    body: "Formation enthalpies are printed at 298.15 K because a table is printed at one temperature.  A "
      + "standard property is needed at every temperature a process runs at, so the symbol names a function "
      + "of temperature, and the tabulated value is one point of it.  Tabulation at 298.15 K, definition at "
      + "every temperature and use at another pressure through the correction of the second section are "
      + "consistent with one another.  The degree sign identifies the standard; the argument states the "
      + "temperature.  A common standard pressure is what allows data from different sources to be combined; "
      + "another convention would serve if every value and every expression were transformed consistently, "
      + "which a table mixing 1 atm and 1 bar fails to do.",
    formula: String.raw`\Delta_f H^\circ(298.15\,\text{K}) \;\text{is one value of the function}\; \Delta_f H^\circ(T)`,
    where: [
      { sym: "\\Delta_f H^\\circ", means: "standard enthalpy of formation: the "
        + "enthalpy of forming one mole of the substance from its elements, each "
        + "in its reference phase, all in their standard states at the temperature "
        + "stated", unit: "kJ/mol" },
    ],
  },
  {
    n: 5,
    title: "Real state: ideal-gas part plus residual",
    body: "Three quantities are kept apart: the real state (temperature, pressure and composition of the "
      + "stream), the standard property at the same temperature, and the correction that takes the standard "
      + "property to the real one.  For the enthalpy of a gas the sum below holds: the ideal-gas enthalpy, "
      + "a function of temperature alone, plus the residual (departure) enthalpy that the equation of state "
      + "evaluates at the real temperature and pressure.  Referring to the ideal-gas standard state does not "
      + "make the real fluid ideal; the non-ideality enters through the residual.  Both terms carry the same "
      + "enthalpy datum, or the sum is meaningless.  For a mixture the residual depends on composition as well "
      + "as on T and P, and a pure-component correction is not carried over to a mixture by assumption.",
    formula: String.raw`h(T, P) = h^{\mathrm{ig}}(T) + h^{\mathrm{R}}(T, P)`,
    where: [
      { sym: "h^{\\mathrm{ig}}", means: "ideal-gas molar enthalpy at T, the "
        + "standard-state enthalpy of a gas, a function of temperature alone", unit: "kJ/mol" },
      { sym: "h^{\\mathrm{R}}", means: "residual (departure) enthalpy: the real "
        + "fluid's enthalpy minus the ideal gas's at the same T and P, evaluated by "
        + "the equation of state", unit: "kJ/mol" },
    ],
  },
  {
    n: 6,
    title: "Zero of enthalpy",
    body: "Only differences of enthalpy are measurable, so the value assigned to any one state is a convention.  "
      + "Moving the zero by a constant moves every curve of the figure by that constant and leaves every "
      + "difference between two states unchanged.  Four quantities share a letter and are kept apart: the molar "
      + "enthalpy of a state, which depends on the zero; a difference between two states, which does not; the "
      + "standard enthalpy of a formation reaction, a difference between a compound and its elements; and the "
      + "standard enthalpy of the reaction as written, a difference between products and reactants.  In a "
      + "reacting system the zeros of the species must be consistent with one another, which the derivation "
      + "makes precise.",
    formula: String.raw`\Delta_r H^\circ = \sum_i \nu_i\, \Delta_f H_i^\circ`,
    where: [
      { sym: "\\Delta_r H^\\circ", means: "standard enthalpy of the reaction as "
        + "written, per mole of reaction", unit: "kJ/mol" },
      { sym: "\\nu_i", means: "{@stoichiometric-coefficient|stoichiometric coefficient} of species i, negative "
        + "for a reactant, positive for a product", unit: "—" },
      { sym: "\\Delta_f H_i^\\circ", means: "standard enthalpy of formation of "
        + "species i", unit: "kJ/mol" },
      { sym: "c_i", means: "(derivation) a hypothetical shift of species i's enthalpy "
        + "zero", unit: "kJ/mol" },
      { sym: "c_e", means: "(derivation) a hypothetical shift of element e's enthalpy "
        + "zero", unit: "kJ/mol" },
      { sym: "n_{e,i}", means: "(derivation) number of atoms of element e in one "
        + "molecule of species i", unit: "—" },
    ],
    derivation: [
      { step: "If each species' enthalpy zero is moved by its own constant, the reaction enthalpy moves by "
          + "the stoichiometric sum of those constants:",
        eq: String.raw`\Delta_r H^\circ \;\to\; \Delta_r H^\circ + \sum_i \nu_i\, c_i` },
      { step: "The sum vanishes when the constants are built from a datum the reaction conserves.  The "
          + "elements are such a datum: with each species' constant written as the sum of its atoms' "
          + "constants, the {@element-balance|atom balance} of the reaction makes the stoichiometric sum zero for every "
          + "reaction at once.",
        eq: String.raw`c_i = \sum_e n_{e,i}\, c_e \;\Rightarrow\; \sum_i \nu_i\, c_i = \sum_e c_e \sum_i \nu_i\, n_{e,i} = 0` },
      { step: "The formation convention is such a choice: every element in its reference phase is set "
          + "to zero at 298.15 K, a choice of zeros that no reaction can detect.  Moving one species alone "
          + "is detected.  Any shift built from quantities every reaction conserves leaves every reaction "
          + "enthalpy unchanged, and a scheme outside that class can be used when its reaction terms are "
          + "carried consistently." },
    ],
  },
  {
    n: 7,
    title: "Enthalpy datum of the engine",
    body: "The engine prices every stream on the elements datum.  For a gas, or a fluid priced through the "
      + "equation of state, the formula below is the whole evaluation: the species' standard formation "
      + "enthalpy at 298.15 K, plus the ideal-gas enthalpy rise from 298.15 K to the stream's temperature, plus "
      + "the equation of state's residual at the stream's temperature and pressure.  The first two terms are "
      + "one function, Component::h_pure_ig in src/thermo/Component.cpp, which delegates to the gas leg that "
      + "h_formation also returns; the residual is added in ThermoPackage::H_real in src/thermo/ThermoPackage.cpp; "
      + "and the propertyPoint operation of src/propertyOps/PropertyPoint.cpp, which the figure runs, publishes "
      + "the two halves and their sum as H_ig, H_R and H_real.  A solid record, a liquid or an electrolyte takes "
      + "another route in ThermoPackage.cpp and is outside this chapter.  The reference phases of the elements "
      + "are those of the tables (graphite for carbon, liquid for bromine), not all ideal gases.  A tabulated "
      + "formation enthalpy is therefore the first of three terms and never by itself the enthalpy of a real "
      + "stream.  Other programs carry the same three terms under their own conventions, some at 1 atm; the "
      + "convention is identified wherever data cross from one program to another.",
    formula: String.raw`h_i(T, P) = \Delta_f H_i^\circ(298.15\,\text{K}) + \left[\, h_i^{\mathrm{ig}}(T) - h_i^{\mathrm{ig}}(298.15\,\text{K}) \,\right] + h_i^{\mathrm{R}}(T, P)`,
    where: [
      { sym: "h_i", means: "molar enthalpy of species i in the stream, on the "
        + "elements datum", unit: "kJ/mol" },
      { sym: "h_i^{\\mathrm{ig}}", means: "ideal-gas molar enthalpy of species i "
        + "(the bracket is its sensible rise from 298.15 K)", unit: "kJ/mol" },
      { sym: "h_i^{\\mathrm{R}}", means: "residual enthalpy of species i at the "
        + "stream's T and P", unit: "kJ/mol" },
    ],
    note: "No residual is subtracted at the reference.  Each gas record's formation enthalpy is the ideal gas's, "
      + "the hypothetical ideal gas at 298.15 K, and h_pure_ig stops on a record whose reference state is not "
      + "the gas.  The residual is measured from that same ideal gas at the same temperature, so it vanishes at "
      + "the reference by construction.  A datum tabulated for the real gas at 1 bar would need its own "
      + "residual, h^R(298.15 K, 1 bar), taken off; for methane on SRK that term is small and not zero, and a "
      + "program that mixes the two conventions is wrong by it.  The ideal-gas term is independent of pressure, "
      + "so whether a table's standard pressure is 1 bar or 1 atm moves an entropy or a {@gibbs-energy|Gibbs energy} and "
      + "leaves an enthalpy unchanged.  With every species on the one datum, a reactor's energy balance on "
      + "these enthalpies requires no reaction enthalpy: the heat of reaction is contained in the formation "
      + "terms, as the chapter on reaction enthalpy shows for the ammonia converter.",
  },
  {
    n: 8,
    title: "Standard reaction enthalpy at 298.15 K and at the process temperature",
    body: "A reactor balance can be organised in two ways, and both are correct when they include the same "
      + "states and corrections.  The first takes the standard reaction enthalpy at 298.15 K and adds the "
      + "sensible terms that bring reactants and products between 298.15 K and their real temperatures.  The "
      + "second evaluates the reaction enthalpy at the reactor temperature by {@kirchhoff-relation|Kirchhoff's relation} and arranges "
      + "the sensible terms accordingly.  The 298.15 {@k-value|K value} is correct with its sensible terms and "
      + "under- or over-states the heat of reaction when used alone as the value at the reactor temperature.  "
      + "The size of that error is specific to the balance (feed and product temperatures, steam raising) and "
      + "is worked on the reaction enthalpy chapter for ammonia synthesis.  The basis is the reaction as "
      + "written: multiplying a chemical equation by a number multiplies its standard reaction enthalpy and "
      + "its standard Gibbs energy by the same number, and a value per mole of reaction differs from a value "
      + "per mole of product.",
    formula: String.raw`\frac{\mathrm{d}\,\Delta_r H^\circ}{\mathrm{d}T} = \Delta_r c_p^\circ, \qquad \Delta_r H^\circ(T) = \Delta_r H^\circ(T_0) + \int_{T_0}^{T} \Delta_r c_p^\circ\, \mathrm{d}T'`,
    where: [
      { sym: "\\Delta_r c_p^\\circ", means: "standard reaction heat capacity: the "
        + "stoichiometric sum of the species' standard heat capacities", unit: "kJ/(mol·K)" },
      { sym: "T_0", means: "the temperature at which the reaction enthalpy is known "
        + "(298.15 K for a table)", unit: "K" },
      { sym: "T'", means: "the integration variable, a temperature", unit: "K" },
    ],
  },
  {
    n: 9,
    title: "Gibbs energy and equilibrium",
    body: "Four energies are in use.  The internal energy U is conserved by the first law.  The enthalpy adds "
      + "the pressure-volume term, so that heat at constant pressure is a difference of H.  The Helmholtz "
      + "energy subtracts T·S from U; the Gibbs energy subtracts T·S from H.  None is minimised because of a "
      + "principle that nature minimises energy.  The second law states that the entropy of a system and its "
      + "surroundings together does not decrease in a spontaneous process.  For a closed system at a "
      + "temperature and a pressure imposed by reservoirs, with expansion work only, the total entropy change "
      + "is minus the system's Gibbs energy change divided by the temperature.  At fixed T and P a spontaneous "
      + "change therefore lowers G, and the stable equilibrium is the minimum of G compatible with the "
      + "constraints.  The value of G at the minimum depends on the datum and is not zero in general.",
    formula: String.raw`H = U + P V, \qquad A = U - T S, \qquad G = H - T S`,
    where: [
      { sym: "U", means: "internal energy", unit: "kJ/mol" },
      { sym: "H", means: "enthalpy (an amount per mole of the system in the "
        + "table; the whole system's total is this times its moles)", unit: "kJ/mol" },
      { sym: "V", means: "volume (per mole in the table)", unit: "m³/mol" },
      { sym: "A", means: "Helmholtz energy", unit: "kJ/mol" },
      { sym: "S", means: "entropy", unit: "kJ/(mol·K)" },
      { sym: "G", means: "Gibbs energy", unit: "kJ/mol" },
      { sym: "\\Delta S_{\\mathrm{total}}", means: "(derivation) entropy change of system "
        + "and surroundings together", unit: "kJ/(mol·K)" },
      { sym: "\\Delta S", means: "(derivation) entropy change of the system", unit: "kJ/(mol·K)" },
      { sym: "\\Delta S_{\\mathrm{surr}}", means: "(derivation) entropy change of the "
        + "surroundings, a reservoir at T", unit: "kJ/(mol·K)" },
      { sym: "\\Delta H", means: "(derivation) enthalpy change of the system, the heat it "
        + "takes in at constant P with expansion work only", unit: "kJ/mol" },
      { sym: "\\Delta G", means: "(derivation) Gibbs energy change of the system", unit: "kJ/mol" },
    ],
    derivation: [
      { step: "Second law for system plus surroundings:",
        eq: String.raw`\Delta S_{\mathrm{total}} = \Delta S + \Delta S_{\mathrm{surr}} \ge 0` },
      { step: "The surroundings are a reservoir at T; the heat they receive is "
          + "minus the heat the system receives, and at constant pressure with "
          + "expansion work only that heat is the system's enthalpy change:",
        eq: String.raw`\Delta S_{\mathrm{surr}} = -\frac{\Delta H}{T}` },
      { step: "Substitution and multiplication by −T (negative, so that the inequality reverses) give:",
        eq: String.raw`\Delta S_{\mathrm{total}} = \Delta S - \frac{\Delta H}{T} = -\frac{\Delta G}{T} \;\Rightarrow\; \Delta G \le 0` },
      { step: "Equality is equilibrium: no further change at fixed T and P lowers G.  What vanishes, "
          + "for a reaction whose species are all present and that can run either way, is the first-order "
          + "change \\(\\Delta_r G = 0\\).  At a boundary, with a species or a phase absent, a displacement can "
          + "go one way only, and the minimum requires only that G not fall along it: "
          + "\\(\\Delta_r G \\ge 0\\) for forming the absent one, with either the amount zero or "
          + "\\(\\Delta_r G = 0\\).  That condition is a stability test and an inequality; solid carbon on the "
          + "Declared pathways page is an instance, with graphite forming only where the gas has a carbon "
          + "activity above one." },
    ],
  },
  {
    n: 10,
    title: "Temperature dependence of the equilibrium constant",
    defines: [
      { id: "vant-hoff-equation", name: "van 't Hoff equation",
        terms: ["van 't Hoff", "van't Hoff"] },
      { id: "equilibrium-constant", name: "Equilibrium constant",
        terms: ["equilibrium constant", "equilibrium constants"] },
    ],
    body: "Three derivatives with respect to temperature belong to three different quantities.  {@kirchhoff-relation|Kirchhoff's "
      + "relation} gives the change of the standard reaction enthalpy.  The Gibbs–Helmholtz relation gives the "
      + "change of the standard {@reaction-gibbs-energy|reaction Gibbs energy} divided by T, which is minus the reaction enthalpy over "
      + "\\(T^2\\).  The van 't Hoff relation gives the change of the thermodynamic equilibrium constant and is "
      + "the Gibbs–Helmholtz relation read through the definition of K; the \\(1/T^2\\) is the same.  K is "
      + "dimensionless and defined through activities.  For a real gas the activity is the {@fugacity|fugacity} over the "
      + "standard pressure, so a K computed from standard properties does not require the real mixture to be "
      + "ideal: the fugacity coefficients carry the non-ideality, as the residual enthalpy does in the "
      + "enthalpy of a stream.",
    formula: String.raw`\frac{\mathrm{d}\,\Delta_r H^\circ}{\mathrm{d}T} = \Delta_r c_p^\circ, \qquad \frac{\mathrm{d}}{\mathrm{d}T}\!\left(\frac{\Delta_r G^\circ}{T}\right) = -\frac{\Delta_r H^\circ}{T^2}, \qquad \frac{\mathrm{d} \ln K}{\mathrm{d}T} = \frac{\Delta_r H^\circ}{R\,T^2}`,
    where: [
      { sym: "\\Delta_r G^\\circ", means: "standard Gibbs energy of the reaction as "
        + "written", unit: "kJ/mol" },
      { sym: "K", means: "thermodynamic equilibrium constant, a product of activities "
        + "raised to the stoichiometric coefficients", unit: "—" },
      { sym: "R", means: "gas constant", unit: "kJ/(mol·K)" },
      { sym: "\\Delta_r G", means: "(derivation) Gibbs energy of reaction at the "
        + "actual composition", unit: "kJ/mol" },
      { sym: "Q", means: "(derivation) {@reaction-quotient|reaction quotient}: the activity product at the "
        + "actual composition", unit: "—" },
      { sym: "a_i", means: "(derivation) activity of species i", unit: "—" },
      { sym: "f_i", means: "(derivation) fugacity of species i in the mixture", unit: "bar" },
      { sym: "p^\\circ", means: "(derivation) the standard pressure, 1 bar", unit: "bar" },
      { sym: "\\varphi_i", means: "(derivation) fugacity coefficient of species i, "
        + "from the equation of state", unit: "—" },
      { sym: "y_i", means: "(derivation) mole fraction of species i in the gas", unit: "—" },
    ],
    derivation: [
      { step: "The equilibrium constant is defined from the standard Gibbs energy of reaction:",
        eq: String.raw`\Delta_r G^\circ = -R T \ln K \;\Rightarrow\; \ln K = -\frac{1}{R}\,\frac{\Delta_r G^\circ}{T}` },
      { step: "Differentiation with respect to T and the Gibbs–Helmholtz relation give the van 't Hoff relation:",
        eq: String.raw`\frac{\mathrm{d} \ln K}{\mathrm{d}T} = -\frac{1}{R}\,\frac{\mathrm{d}}{\mathrm{d}T}\!\left(\frac{\Delta_r G^\circ}{T}\right) = \frac{\Delta_r H^\circ}{R\,T^2}` },
      { step: "Away from equilibrium the reaction Gibbs energy is the standard one "
          + "plus RT times the logarithm of the reaction quotient; at equilibrium "
          + "it is zero and the quotient equals K:",
        eq: String.raw`\Delta_r G = \Delta_r G^\circ + R T \ln Q, \qquad Q = \prod_i a_i^{\nu_i}` },
      { step: "For a gas the activity is the fugacity over the standard pressure, "
          + "and the fugacity is the {@partial-pressure|partial pressure} times the fugacity "
          + "coefficient that the equation of state evaluates:",
        eq: String.raw`a_i = \frac{f_i}{p^\circ} = \frac{\varphi_i\, y_i\, P}{p^\circ}` },
    ],
  },
];

// ---- the problems -----------------------------------------------------------

export const STANDARD_STATE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "h0-at-700", steps: [3, 4],
    q: "Can a standard enthalpy be evaluated at 700 K?",
    options: ["Yes", "No"], correct: 0,
    feedback: "The degree sign fixes the standard state, the standard pressure and the reference phase, "
      + "and states nothing about temperature.  A standard property is a function of temperature; the "
      + "table's 298.15 K is one value of it (standard state; standard properties as functions of temperature).",
  },
  {
    id: "standard-at-150bar", steps: [5],
    q: "Does the use of a standard property in a calculation at 150 bar require the gas to be treated as ideal?",
    options: ["Yes", "No"], correct: 1,
    feedback: "The standard property is the reference; the equation of state adds the residual at the real "
      + "temperature and pressure.  Dropping the residual is the approximation, and the example of the "
      + "converter's state gives its size (real state: ideal-gas part plus residual).",
  },
  {
    id: "pressure-affects-h", steps: [1, 2],
    q: "At constant temperature, does pressure leave the enthalpy of a real gas unchanged?",
    options: ["Yes", "No — it can change it"], correct: 1,
    feedback: "The isothermal derivative of h with respect to P is v − T(∂v/∂T) at constant P: identically "
      + "zero for an ideal gas, and zero for a real fluid only at particular states (the Joule–Thomson "
      + "inversion curve).  The examples of the first two sections give the engine's and the reference "
      + "equation's values for hydrogen.",
  },
  {
    id: "zero-shift", steps: [6],
    q: "Does moving the zero of the enthalpy change the energy needed to take a gas from one state to another?",
    options: ["Yes", "No"], correct: 1,
    feedback: "Every value moves by the same constant, so every difference between two states is unchanged "
      + "(zero of enthalpy).  A shift can corrupt a reaction enthalpy when the species' zeros are moved "
      + "inconsistently.",
  },
  {
    id: "g-zero", steps: [9, 10],
    q: "At equilibrium, is G equal to zero?",
    options: ["Yes", "No"], correct: 1,
    feedback: "At fixed T and P the stable equilibrium is the minimum of G compatible with the constraints.  "
      + "Its value is whatever the datum makes it; what vanishes, for a reaction whose species are all "
      + "present and free to move either way, is the change of G, \u0394rG = 0.  For an absent species or "
      + "phase the condition is an inequality (Gibbs energy and equilibrium).",
  },
  {
    id: "298-in-700-balance", steps: [8],
    q: "Is the use of the standard reaction enthalpy at 298.15 K in a balance on a reactor at 700 K "
      + "necessarily wrong?",
    options: ["Yes", "No"], correct: 1,
    feedback: "The 298.15 K value is correct when the sensible terms that take reactants and products between "
      + "298.15 K and their real temperatures are included: that route and the Kirchhoff route give the same "
      + "answer.  The error is to take the 298.15 K value as the value at 700 K (standard reaction enthalpy "
      + "at 298.15 K and at the process temperature).",
  },
];

export const STANDARD_STATE_LIMITS: readonly LessonLimit[] = [
  {
    id: "one-substance-one-phase",
    title: "One pure gas, one phase",
    body: "Every number of the chapter is hydrogen's, in the gas phase.  A mixture's residual depends on "
      + "composition and a liquid's pressure dependence has a different size; the chapter draws neither, and "
      + "the standard states of solutes in solution are outside it.",
  },
  {
    id: "srk-is-a-model",
    title: "SRK against the reference equation",
    body: "The ideal-gas part of the engine agrees with the reference equation of state to a few joules per "
      + "mole across the range; the residual differs, because SRK is a general cubic equation and the "
      + "reference is fitted to hydrogen's own measurements.  The figure draws both and states the gap, as "
      + "the largest disagreement of the residuals on the grid, without tuning either.  Peng–Robinson, "
      + "measured before SRK was chosen, is further from the reference here and gives the wrong sign of the "
      + "residual at 100 bar and 300 K.",
  },
  {
    id: "reference-is-an-implementation",
    title: "Reference values",
    body: "The reference values were re-computed with CoolProp 8.0.0 (bin/curate/reference_h2_enthalpy.py) "
      + "from the equation of Leachman et al. (2009), not read from the paper's own tables, and they carry "
      + "CoolProp's default reference state for hydrogen.  Both sets are therefore shifted to a common zero "
      + "before they are drawn, and only differences are compared.",
  },
  {
    id: "no-study",
    title: "Scope of the chapter",
    body: "The chapter treats the relations between the standard state, the enthalpy datum and the equilibrium "
      + "constant that arise when a table is used in a process calculation.  It reports no measurement of "
      + "which of them readers find difficult.",
  },
];
