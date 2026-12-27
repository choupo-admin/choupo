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
  calorimetryLesson -- the text of the chapter `calorimetry` (BACKLOG C1040).
  It answers one wonder: how a thermometer and a measured amount of energy can
  tell the shape of a molecule, the disorder of a crystal, the strain of a ring
  or the position of an equilibrium.  The text quotes no number of a run: the
  examples take theirs from calorimetryFacts.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";

/** The engine lines this chapter speaks about; tests/calorimetry.test.ts reads each one back. */
export const CAL_ENGINE_SOURCES = [
  { file: "src/thermo/ThermoPackage.cpp", line: 2526, contains: "if (!hasElectrolyte() && activity_ && activity_->calorimetricFit())",
    claim: "the liquid enthalpy of a molecular mixture receives the heat of mixing only when every pair is flagged as fitted to calorimetry" },
] as const;

export const CAL_TITLE = "Calorimetry: what measured heat says about molecules";

export const CAL_OPENING = "A calorimeter measures one thing: how much energy a sample takes in or gives out while its temperature "
  + "or its state changes.  It sees no molecule.  Yet measured heats told chemists that some molecules are straight and others bent, that ice keeps "
  + "a disorder at the lowest temperatures, that a ring of three carbon atoms is under strain, that strong acids are fully split into ions, and "
  + "how far a reaction can go before anyone has run it.  The reason is the same each time.  Energy is stored in the motions of molecules and in the "
  + "forces between their atoms, so a heat is a sum over molecules; and entropy is a heat divided by a temperature.  Each section takes one kind of heat and "
  + "asks what it reveals.";

export const CAL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Heat capacity of a gas and the motions of its molecules",
    defines: [{ id: "equipartition", name: "Equipartition of energy", terms: ["equipartition"] }],
    body: "Heat given to a gas goes into the motions of its molecules.  Every molecule moves along three directions, and each direction holds RT/2 per mole.  "
      + "A gas heated at constant pressure also expands and does work, R per mole and kelvin.  A single atom has these two terms alone, and its heat capacity is 5R/2.\n\n"
      + "A molecule can also turn.  A straight one turns about two axes and gains R; a bent one turns about three and gains 3R/2.  Carbon dioxide and water both have three atoms, and "
      + "their heat capacities near room temperature show which of the two is straight, once the last motion is accounted for.  "
      + "That motion is vibration: the atoms swing about their places like masses on springs.  A molecule of N atoms has 3N − 5 vibrations if it is straight and 3N − 6 if it is bent.  Each "
      + "would hold R if it were fully active, a rule called equipartition of energy.  At room temperature most of them "
      + "are still.  A vibration accepts energy only in steps of a fixed size, set by the stiffness of the bond and the masses of the atoms, and when the step is large against RT few molecules take it.  As the gas gets hotter "
      + "more vibrations wake, and the heat capacity climbs toward the full sum.  The curve therefore tells how stiff the bonds are: the stiff bond of nitrogen wakes late, the bending of carbon dioxide early.",
    formula: String.raw`\frac{C_p}{R} = \frac{3}{2} + 1 + r + \sum_{j=1}^{m} w_j(T)`,
    where: [
      { sym: "C_p", means: "Heat capacity of the gas at constant pressure and low density.", unit: "J/(mol K)" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "r", means: "Rotation: 0 for an atom, 1 for a straight molecule, 3/2 for a bent one." },
      { sym: "m", means: "Number of vibrations: 3N − 5 for a straight molecule of N atoms, 3N − 6 for a bent one." },
      { sym: "w_j", means: "Share of the vibration j that is awake, from 0 when it is still to 1 when it holds all it can." },
      { sym: "j", means: "Index that counts the vibrations." },
      { sym: "T", means: "Temperature of the gas.", unit: "K" },
    ],
  },
  {
    n: 2,
    title: "Entropy from heat capacities down to 0 K",
    body: "{@entropy|Entropy} looks like the least measurable of properties, and a calorimeter measures it.  A sample is cooled close to 0 K.  Small, known amounts of electrical energy "
      + "are given to it, one after another, and the rise of temperature is read each time.  Each step is a heat dQ received at a temperature T, so it adds dQ/T to the entropy: "
      + "the entropy is the area under the curve of C/T.  Under its own vapor alone a crystal melts at its {@triple-point|triple point}.  Where a substance melts or boils the temperature stands still while heat enters, and the entropy "
      + "jumps by the heat of the change divided by its temperature.\n\n"
      + "The sum needs a zero.  The third law gives it: a perfect crystal at 0 K has every molecule in its one lowest state, a single arrangement, and its entropy is zero.  "
      + "The entropy found in this way is an absolute value.  It counts how many states the molecules "
      + "of a mole can occupy at the temperature reached, as the chapter on entropy explains, and it is obtained here from a heater, a thermometer and a sum.",
    formula: String.raw`s(T) = \int_0^{T_\mathrm{t}} \frac{C}{T'}\,\mathrm{d}T' + \frac{\Delta H_\mathrm{fus}}{T_\mathrm{t}} + \int_{T_\mathrm{t}}^{T} \frac{C}{T'}\,\mathrm{d}T'`,
    where: [
      { sym: "s", means: "Molar entropy at the temperature T, above the melting point.", unit: "J/(mol K)" },
      { sym: "C", means: "Measured heat capacity of the solid, then of the liquid, under its own vapor.", unit: "J/(mol K)" },
      { sym: "T'", means: "Temperature along the path, the variable of the integral.", unit: "K" },
      { sym: "T_\\mathrm{t}", means: "Temperature of the triple point, where the crystal melts.", unit: "K" },
      { sym: "\\Delta H_\\mathrm{fus}", means: "Molar heat of fusion.", unit: "J/mol" },
      { sym: "T", means: "Final temperature.", unit: "K" },
    ],
    leadsTo: { tool: "what-is-entropy", toolLabel: "Entropy", stepTitle: "Definition and third-law datum",
      body: "That section gives the definition this one uses, and shows how the engine starts from the value at 298.15 K." },
  },
  {
    n: 3,
    title: "Residual entropy and frozen disorder",
    defines: [{ id: "residual-entropy", name: "Residual entropy of a crystal", terms: ["entropy left in a crystal at 0 K", "frozen disorder"] }],
    body: "For most substances the entropy from heat agrees with the entropy computed from the spectrum of the gas, where the energy levels of the molecule are read one by one.  For a few "
      + "the calorimeter finds less, by a few J/(mol K).  The difference was never given back as heat on cooling: "
      + "it is a disorder that froze into the crystal.  The residual entropy of a crystal is the entropy that this frozen disorder keeps in it at 0 K.\n\nCarbon monoxide is one case.  The molecule is almost the same from both ends, so in the crystal each one lies as CO or as OC at random.  Two "
      + "choices per molecule are worth R ln 2.  Ice is the famous case.  Each oxygen has four neighbors and, between it and each of them, one hydrogen that lies nearer to one of the two.  The molecule stays "
      + "H₂O, so two of the four hydrogens are its own.  They can be chosen in six ways.  Each of the two must find its place free, and each place is free with "
      + "probability one half, so one quarter of the choices fit.  Pauling counted in this way 6/4 = 3/2 arrangements per molecule in 1935; the calorimeter gave the same number a year later.  A heat had counted "
      + "the ways to place the hydrogen atoms of ice.",
    formula: String.raw`s_\mathrm{res} = R \ln W \qquad W_\mathrm{CO} = 2 \qquad W_\mathrm{ice} = 6 \times \left(\tfrac{1}{2}\right)^2 = \tfrac{3}{2}`,
    where: [
      { sym: "s_\\mathrm{res}", means: "Residual entropy, the entropy left in the crystal at 0 K.", unit: "J/(mol K)" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "W", means: "Number of arrangements per molecule that the crystal keeps." },
      { sym: "W_\\mathrm{CO}", means: "Arrangements per molecule of carbon monoxide." },
      { sym: "W_\\mathrm{ice}", means: "Arrangements per molecule of water in ice." },
    ],
  },
  {
    n: 4,
    title: "Heat of combustion and enthalpy of formation",
    body: "Few compounds can be made directly from their elements in a calorimeter.  Nobody has made cyclopropane from graphite and hydrogen there.  Almost every organic compound burns, though, completely and fast, and the "
      + "products are always the same: carbon dioxide and water.  Enthalpy depends on the state alone, so two roads from the elements to the products carry the same change.  "
      + "On one road the elements burn directly.  On the other they first form the compound, which then burns.  The difference between the two is the enthalpy of formation.\n\n"
      + "The price is precision.  The heat of combustion is large and the enthalpy of formation is a small difference between large numbers, so an error of one part in a thousand in the heat becomes a large error in the "
      + "result.  This is why combustion calorimetry became one of the most exact measurements of chemistry, with benzoic acid as the common standard that calibrates the calorimeters.",
    formula: String.raw`\Delta_\mathrm{f}H = n_\mathrm{C}\,\Delta_\mathrm{f}H_{\mathrm{CO_2}} + \frac{n_\mathrm{H}}{2}\,\Delta_\mathrm{f}H_{\mathrm{H_2O}} - \Delta_\mathrm{c}H`,
    where: [
      { sym: "\\Delta_\\mathrm{f}H", means: "Enthalpy of formation of the compound from its elements.", unit: "J/mol" },
      { sym: "n_\\mathrm{C}", means: "Carbon atoms in the molecule." },
      { sym: "n_\\mathrm{H}", means: "Hydrogen atoms in the molecule." },
      { sym: "\\Delta_\\mathrm{f}H_{\\mathrm{CO_2}}", means: "Enthalpy of formation of carbon dioxide gas.", unit: "J/mol" },
      { sym: "\\Delta_\\mathrm{f}H_{\\mathrm{H_2O}}", means: "Enthalpy of formation of liquid water.", unit: "J/mol" },
      { sym: "\\Delta_\\mathrm{c}H", means: "Enthalpy of combustion, negative: minus the heat given off.", unit: "J/mol" },
    ],
    leadsTo: { tool: "heat-of-reaction", toolLabel: "Heat of reaction", stepTitle: "A small difference between large numbers",
      body: "That section subtracts enthalpies of formation once more, to find the heat of a reaction, and shows what is left of their precision." },
  },
  {
    n: 5,
    title: "Ring strain and the stability of benzene",
    defines: [{ id: "ring-strain", name: "Ring strain", terms: ["ring strain", "strain energy"] }],
    body: "Enthalpies of formation become telling when they are compared.  In an open chain each CH₂ group adds almost the same amount, whatever its neighbors.  Suppose a ring were made of such groups.  A "
      + "reaction that opens the ring and hands its CH₂ groups to open chains, turning ethane into propane, would then give no heat: the same kinds of bonds stand on both sides.  The heat that does appear was stored in the ring.  "
      + "The bonds of a triangle meet at 60°, far from the 109.5° that four bonds around a carbon prefer, and the bent bonds hold energy like a bent spring.  This energy is the ring strain.  "
      + "The ring of six can fold so that its angles are at ease, and its strain vanishes.\n\n"
      + "Benzene shows the opposite.  Drawn with three double bonds, it should give off three times the heat of one double bond when hydrogen is added.  It gives off much less, so it "
      + "starts from a lower level: its six electrons are shared by the whole ring, and the sharing lowers the energy.  The heats were measured directly in "
      + "1936, by passing the vapor and hydrogen over a catalyst inside a calorimeter.",
    formula: String.raw`E_\mathrm{strain} = -\Delta H \qquad E_\mathrm{benzene} = 3\,q_\mathrm{ene} - q_\mathrm{benzene}`,
    where: [
      { sym: "E_\\mathrm{strain}", means: "Strain energy of the ring.", unit: "J/mol" },
      { sym: "\\Delta H", means: "Enthalpy of the reaction (CH₂)ₙ + n C₂H₆ → n C₃H₈, for a ring of n carbon atoms.", unit: "J/mol" },
      { sym: "E_\\mathrm{benzene}", means: "Stabilization of benzene against three separate double bonds.", unit: "J/mol" },
      { sym: "q_\\mathrm{ene}", means: "Heat given off when cyclohexene takes one H₂.", unit: "J/mol" },
      { sym: "q_\\mathrm{benzene}", means: "Heat given off when benzene takes three H₂.", unit: "J/mol" },
    ],
  },
  {
    n: 6,
    title: "Heat of fusion and the solubility of a solid",
    body: "To dissolve a crystal is to melt it and then to mix the melt with the solvent.  Below the melting point the melting costs {@gibbs-energy|Gibbs energy}, and the "
      + "mixing pays for it.  In an ideal solution the payment depends on the mole fraction alone.  The mole fraction at which cost and payment balance is the ideal solubility, and the only data it needs are the heat of fusion and the melting temperature: "
      + "two numbers read in a calorimeter with a pure solid, before any solvent is chosen.\n\nThe ideal value is the same in every solvent.  A real solvent departs from it, and the "
      + "departure is the {@activity-coefficient|activity coefficient}.  A solvent whose molecules hold the solute as well as its own "
      + "kind does comes near the ideal line.  A solvent that cannot form the hydrogen bonds of the solute falls far below it.  The heat of fusion thus separates "
      + "what belongs to the crystal from what belongs to the solvent.",
    formula: String.raw`\ln x_\mathrm{id} = -\frac{\Delta H_\mathrm{fus}}{R}\left(\frac{1}{T} - \frac{1}{T_\mathrm{t}}\right) \qquad \gamma = \frac{x_\mathrm{id}}{x}`,
    where: [
      { sym: "x_\\mathrm{id}", means: "Mole fraction of the solid in an ideal saturated solution." },
      { sym: "x", means: "Measured mole fraction of the solid in a saturated solution." },
      { sym: "\\Delta H_\\mathrm{fus}", means: "Molar heat of fusion.", unit: "J/mol" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature of the solution.", unit: "K" },
      { sym: "T_\\mathrm{t}", means: "Melting temperature, taken at the triple point.", unit: "K" },
      { sym: "\\gamma", means: "Activity coefficient of the solid in the saturated solution." },
    ],
    leadsTo: { tool: "sle-pair", toolLabel: "Solid-liquid pair", stepTitle: "Activity coefficient from a measured solubility",
      body: "That chapter fits the activity coefficients of the same four solvents and adds the heat-capacity term neglected here.  It uses two later measurements of the fusion, so its ideal values differ slightly." },
  },
  {
    n: 7,
    title: "Heat of vaporization and association in the liquid",
    body: "Divide the {@latent-heat|heat of vaporization} at the normal boiling point by the boiling temperature.  The result is the entropy gained when a mole of liquid becomes a mole of vapor.  For liquids whose molecules only touch and slide past each "
      + "other it is nearly one number, which is {@trouton-rule|Trouton's rule}: the vapors have about the same free volume, and the liquids are about equally disordered.\n\n"
      + "A liquid that lies above the line had less disorder to begin with.  In water, alcohols and ammonia, hydrogen bonds tie each molecule to its neighbors in preferred directions, and "
      + "boiling must undo that order as well.  A substance that lies far below the line says something else.  Acetic acid leaves "
      + "the liquid largely in pairs held by two hydrogen bonds.  Half as many particles leave, and the bonds of the pair stay unbroken, so both the heat and the entropy are small.  One "
      + "quotient of two measured numbers separates three kinds of liquid.",
    formula: String.raw`\Delta S_\mathrm{vap} = \frac{\Delta H_\mathrm{vap}}{T_\mathrm{b}}`,
    where: [
      { sym: "\\Delta S_\\mathrm{vap}", means: "Molar entropy of vaporization at the normal boiling point.", unit: "J/(mol K)" },
      { sym: "\\Delta H_\\mathrm{vap}", means: "Molar heat of vaporization at the same temperature.", unit: "J/mol" },
      { sym: "T_\\mathrm{b}", means: "Boiling temperature at 1 atm.", unit: "K" },
    ],
  },
  {
    n: 8,
    title: "Heat of mixing and the activity coefficients",
    body: "Mix two liquids at constant temperature.  The heat that leaves or enters is the {@excess-enthalpy|excess enthalpy}, and it compares the new contacts between unlike molecules with the old ones "
      + "between like molecules.  Ethanol and water at room temperature give off heat: a small amount of ethanol makes the water around it bind more firmly.  At higher temperature the ordered water "
      + "falls apart, and the same mixing absorbs heat.  The sign of a heat has shown a change in the structure of the liquid.\n\nThe same heat governs phase equilibrium.  The activity coefficients "
      + "are collected in the excess Gibbs energy, and the Gibbs-Helmholtz relation says that its variation with temperature is the heat of mixing.  Where mixing gives off heat, "
      + "gᴱ/RT grows on heating; where it absorbs heat, gᴱ/RT falls; where the heat is zero, gᴱ/RT passes through a maximum.  Boiling points alone fix gᴱ/RT well at the temperatures of the measurement and its slope poorly.  A fit of the "
      + "four parameters of this pair to boiling points alone gave the wrong sign for the heat of mixing at room temperature; the "
      + "record used here was fitted to measured heats as well.",
    formula: String.raw`h^\mathrm{E} = -R\,T^2\,\frac{\partial\,(g^\mathrm{E}/RT)}{\partial T} \qquad \frac{g^\mathrm{E}}{RT} = \sum_i x_i \ln \gamma_i`,
    where: [
      { sym: "h^\\mathrm{E}", means: "Excess enthalpy, the heat absorbed on mixing one mole of solution at constant T and P.", unit: "J/mol" },
      { sym: "g^\\mathrm{E}", means: "Excess Gibbs energy of one mole of solution.", unit: "J/mol" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature; the derivative is taken at constant pressure and composition.", unit: "K" },
      { sym: "x_i", means: "Mole fraction of the component i." },
      { sym: "\\gamma_i", means: "Activity coefficient of the component i." },
      { sym: "i", means: "Index over the two components." },
    ],
    leadsTo: { tool: "excess-properties", toolLabel: "Excess properties", stepTitle: "The slope with temperature gives the heat of mixing",
      body: "That section shows on a drawing why this slope is a heat, and goes on to the entropy, the heat capacity and the volume that come out of the same function." },
  },
  {
    n: 9,
    title: "Heat of neutralization and complete dissociation",
    body: "Take a dilute strong acid and neutralize it with a dilute strong base.  The heat per mole of water formed is the same for hydrochloric acid with sodium hydroxide, for nitric acid with potassium hydroxide, for any such pair.  "
      + "If the acids were whole molecules in solution, different molecules would have to be broken each time, and the heats would differ.  Equal heats say that nothing is left to break: the acid and the base are already "
      + "ions, the metal and the anion only watch, and one reaction takes place in every beaker, H⁺ + OH⁻ → H₂O.  This was one of the early arguments for the ions in solution.\n\n"
      + "A weak base reveals itself by a different heat.  Ammonia in water is still NH₃, and it must first take the hydrogen ion.  The difference between its heat and that of a strong base is the heat of that step.  The argument has "
      + "one direction only.  Acetic acid is weak, and its heat is close to that of a strong acid, because its dissociation happens to need almost no heat.  A different heat proves incomplete dissociation; an "
      + "equal heat in one case is a coincidence that a series of acids removes.  In the engine complete "
      + "dissociation of the strong acid and base is an assumption, so its equal heats illustrate the argument, and the measurement carries it.",
    formula: String.raw`q_\mathrm{weak} = q_\mathrm{strong} - \Delta H_\mathrm{ion}`,
    where: [
      { sym: "q_\\mathrm{weak}", means: "Heat given off per mole when one partner is weak.", unit: "J/mol" },
      { sym: "q_\\mathrm{strong}", means: "Heat given off per mole of water by a strong acid and a strong base.", unit: "J/mol" },
      { sym: "\\Delta H_\\mathrm{ion}", means: "Enthalpy of the ionization of the weak partner.", unit: "J/mol" },
    ],
  },
  {
    n: 10,
    title: "An equilibrium constant from heat alone",
    body: "All the pieces are now in hand.  Combustion and reaction heats give the enthalpies of formation.  Heat capacities down to 0 K give the entropies.  Together they give the {@gibbs-energy|Gibbs energy} of "
      + "a reaction, and the Gibbs energy gives the {@equilibrium-constant|equilibrium constant}.  A reaction can be judged before it is run, even when it is far too slow to reach equilibrium.  "
      + "For each substance alone the same two measurements, an enthalpy and an entropy, make h − Ts, its {@chemical-potential|chemical potential} in the standard state.  "
      + "The limit that these values set on the conversion is where the design of a reactor starts.\n\n"
      + "The synthesis of ammonia gives off heat and lowers the entropy, since two moles of gas become one.  The heat favors ammonia and the entropy favors the elements.  "
      + "The entropy counts in proportion to T, so the elements win as the temperature rises.  The two lines ΔH and TΔS cross at the temperature where the constant is one.  Below it ammonia is favored, "
      + "and the reaction is slow; above it a catalyst works fast, and high pressure must bring the ammonia back.  Example 10 puts the constants from the thermal data beside those "
      + "that Larson and Dodge measured in 1923 by passing the gases over a catalyst until their composition stopped changing.",
    formula: String.raw`\Delta G = \Delta H - T\,\Delta S \qquad \ln K = -\frac{\Delta G}{R\,T}`,
    where: [
      { sym: "\\Delta G", means: "Standard Gibbs energy of the reaction at T.", unit: "J/mol" },
      { sym: "\\Delta H", means: "Standard enthalpy of the reaction at T.", unit: "J/mol" },
      { sym: "\\Delta S", means: "Standard entropy of the reaction at T.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "K", means: "Equilibrium constant, with pressures in bar." },
    ],
    leadsTo: { tool: "reaction-equilibrium", toolLabel: "Reaction equilibrium", stepTitle: "The equilibrium constant from the chemical potentials",
      body: "That section starts from the chemical potentials found here and follows them to the composition a reactor can reach." },
  },
];

export const CAL_LIMITS: readonly LessonLimit[] = [
  { id: "vibration", title: "What is counted as vibration",
    body: "The figure of Section 1 takes translation and rotation as fully active and calls the rest vibration.  In ethane one of the eighteen is the turning of one end against the other, which "
      + "is a rotation held back by a barrier.  Hydrogen is left out: it is so light that even its rotation is still at low temperature and wakes on the way to room temperature." },
  { id: "spectra", title: "Entropies of simple gases",
    body: "The entropies of nitrogen, hydrogen and ammonia on the records of the engine come from published tables of gas properties, prepared for the most part from molecular spectra.  The constants of Example 10 therefore rest on heats and "
      + "spectra, and on no measured equilibrium.  Benzoic acid, in the same example, rests on heat alone." },
  { id: "same-source", title: "Cyclopropane on both sides",
    body: "The enthalpy of formation of cyclopropane on its record comes from the combustion quoted in Example 4.  The agreement there checks the arithmetic of the cycle and the values of carbon dioxide and water; it is no independent test." },
  { id: "rings", title: "Records of the rings",
    body: "The records of cyclobutane and cyclohexene are imported and await a check against primary sources; the engine says so in the run.  The measured heat of cyclohexene stands beside the computed one in Example 5." },
  { id: "ideal-solubility", title: "Heat-capacity term of the ideal solubility",
    body: "The heat of fusion is taken as constant below the melting point.  The liquid has a larger heat capacity than the crystal, which raises the ideal solubility somewhat at low temperature; the chapter on solid-liquid pairs gives the size of the term." },
  { id: "mixing", title: "Model of the heat of mixing",
    body: "The curve of Example 8 is the slope of a four-parameter model fitted to boiling points and heats together, the heats shown included.  It follows the change of sign near equal amounts and misses much of the heat of dilute ethanol.  "
      + "A mixer in the engine adds the heat of mixing only when the pair is flagged for it; this pair is not, so the page takes the derivative of its activity coefficients." },
  { id: "ammonia", title: "Pressure in the ammonia constants",
    body: "The measured constants were taken at 10 atm and are compared with those of ideal gases.  The gases depart little from ideal behavior at that pressure, and part of the small difference in Example 10 comes from it." },
];
