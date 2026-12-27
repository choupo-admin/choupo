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
  curriculumTree -- THE ONE HOME of how the EduTools chapters are arranged
  (C674, docs/design/c674-edutools-home-tree.md).

  One recursive tree, one mechanism at every depth.  A live tool is a chapter
  (`ChapterRef`) of exactly ONE node; `seeAlso` carries the references.  A node
  is PUBLISHED when at least one descendant is a chapter of a live tool; a node
  with none, and every `ToWrite`, stays in this file and is drawn nowhere.

  The flat views the pages already read are DERIVED here, never written twice:
    familyOf(tool)  the node that holds the tool (or its nearest ancestor read
                    as ONE `sequence`); null for a node with fewer than two
                    published chapters and for a `lookup` node (the reference
                    shelf): no chapter bar there (architect, 2026-12-12, R-B2,
                    R-S2).
    METHOD_FAMILIES every node familyOf can answer, in tree order.
    nodeEntryTool   what `?family=<node id>` and `?node=<node id>` open: the
                    node's `entry`, else its first published chapter.

  Nothing here assumes a number of levels: every reader walks `children`.
  The module imports TYPES from the registry only, so the registry may import
  it without a cycle; liveness is passed in as a predicate.
\*---------------------------------------------------------------------------*/

import type { MethodDiscipline, MethodToolId } from "./registry.js";

export interface ChapterRef { tool: MethodToolId; label: string; why: string }
/** A chapter or a node not written yet: in the file, drawn nowhere. */
export interface ToWrite { toWrite: string; title: string; backlog?: string }
export interface SeeAlso { tool: MethodToolId; why: string }
export interface TreeNode {
  /** Stable key: the URL (`?family=<id>`, `?node=<id>`), never shown. */
  id: string;
  title: string;
  /** One sentence, at most 110 characters, for a card. */
  line?: string;
  /** One or two sentences; REQUIRED on every node shown as a family. */
  intro?: string;
  /** The chapter that opens this node (a descendant). */
  entry?: MethodToolId;
  /** The descendants are read as ONE sequence (one chapter bar). */
  sequence?: true;
  /** Look-up pages only: no chapter bar, no teaching order. */
  lookup?: true;
  /** The colour key (a discipline name) of a branch. */
  accent?: MethodDiscipline;
  /** Ordered: this IS the teaching order. */
  children: (TreeNode | ChapterRef | ToWrite)[];
  /** Chapters whose home is elsewhere. */
  seeAlso?: SeeAlso[];
}

export const isChapterRef = (c: TreeNode | ChapterRef | ToWrite): c is ChapterRef => "tool" in c;
export const isToWrite = (c: TreeNode | ChapterRef | ToWrite): c is ToWrite => "toWrite" in c;
export const isTreeNode = (c: TreeNode | ChapterRef | ToWrite): c is TreeNode => "children" in c;

/** The shape of `MethodPath` (registry.ts), restated so this module needs no value from it. */
export interface TreeFamily {
  id: string;
  title: string;
  intro: string;
  steps: { tool: MethodToolId; label: string; why: string }[];
}

export const CURRICULUM_TREE: TreeNode =
{
  id: "edutools", title: "EduTools",
  children: [
    {
      id: "how-choupo-works", title: "How Choupo works",
      line: "The case a run reads, the log it writes and what the result is worth: the pages to open first.",
      intro: "The case a student runs is a folder of plain dictionaries; the run log is what the engine says about it.  Four chapters to read before any other: the assembly of a case from its dictionaries, the run log, what makes a model useful to a decision, and what the verdicts of a run prove and what the numbers only assume.",
      entry: "case-assembly",
      accent: "How Choupo works",
      children: [
        { tool: "case-assembly", label: "Case", why: "Folders, grammar, order of reading and record precedence of a case." },
        { tool: "run-log", label: "Run log", why: "Header, unit traces, verdicts and exit codes of an engine run." },
        { tool: "useful-model", label: "Useful models", why: "One decision answered by a law, a correlation and a rule of thumb, and which refinement changes it." },
        { tool: "logic-and-measurement", label: "Proof and assumption", why: "The verdicts of the laws that hold for any input, the assumed numbers that only a measurement gives, and where the band breaks." },
      ],
    },
    {
      id: "balances", title: "1. Process formulation and balances",
      line: "Boundary, streams, basis, unknowns and specifications before any equation is solved.",
      entry: "process-formulation",
      accent: "Modeling & scale-up",
      seeAlso: [
        { tool: "logic-and-measurement", why: "Closure is not validity: a decanter whose every balance closes while the second liquid is lost." },
        { tool: "tank-response", why: "Accumulation: the same tank with the term a steady balance sets to zero, a ramp with a pump and a first-order lag for a tracer." },
        { tool: "reactor-balances", why: "The balance with reaction: in, out, generation and accumulation of a species in a reactor." },
        { tool: "thermodynamic-system", why: "The mass, energy and entropy balances of a system and its boundary." },
      ],
      children: [
        { tool: "process-formulation", label: "Process formulation", why: "Boundary, streams, basis, unknowns, specifications and closure, on a tank with two feeds and one outlet." },
        {
          id: "balance-equations", title: "Mass, species, element and energy balances",
          intro: "The balances of a boundary one at a time: total mass, each component, each element and energy, with and without reaction.  The balances of a boundary without reaction are the entry chapter of this branch; the balance with reaction opens Reaction engineering, and the balance of elements and electrons across a reaction is read here on the biorefinery.",
          children: [
            { tool: "biorefinery-reactions", label: "Biorefinery reactions", why: "Atoms and electrons counted across a reaction: three ways to take oxygen out of a sugar, and what each keeps of its mass, carbon and energy." },
          ],
        },
        {
          id: "accumulation", title: "Accumulation",
          intro: "The term a steady balance sets to zero: a tank that fills, empties or changes composition with time.  Its chapter is the entry of the branch on dynamics, the tank in time.",
          children: [
          ],
        },
        {
          id: "recycle-purge-bypass", title: "Recycle, purge and bypass",
          intro: "A stream that returns gives a flowsheet two boundaries.  What the balance of each says: the feed of the reactor, the conversion per pass and overall, the exit of an inert by a purge, and the bypass as the same splitter joined downstream.",
          children: [
            { tool: "recycle-and-purge", label: "Recycle and purge", why: "Two boundaries around a loop: recycle ratio, conversion per pass and overall, the purge of an inert, the bypass." },
          ],
          seeAlso: [
            { tool: "limiting-reactant", why: "The fresh-feed ratio against the reactor-inlet ratio of a loop with a purge." },
            { tool: "tear-streams", why: "How a loop is solved: the stream that is cut and iterated." },
            { tool: "wegstein", why: "Acceleration of the iteration on a recycle stream." },
          ],
        },
      ],
    },
    {
      id: "thermo", title: "2. Thermodynamics",
      line: "State, laws and properties; the equations of state, phase and chemical equilibrium; electrolytes; exergy.",
      entry: "thermodynamic-system",
      accent: "Thermodynamics",
      children: [
        {
          id: "thermodynamics", title: "State, laws and properties",
          intro: "A system and its boundary, the balances of mass, energy and entropy that hold for every system, and the variables that fix a state; then temperature, the variable that fixes the direction of heat, the validation of a thermometer, entropy, its datum and its value for a gas, and experiments with a prediction typed first.",
          entry: "thermodynamic-system",
          children: [
            { tool: "thermodynamic-system", label: "Balances", why: "A system and its boundary; the mass, energy and entropy balances; the two variables that fix a state; a turbine and a condenser on engine runs." },
            { tool: "what-is-temperature", label: "Temperature", why: "The property that fixes the direction of heat, its scale and its measurement." },
            { tool: "thermometer-trust", label: "Thermometry", why: "Gas thermometer, ITS-90 and the limits of agreement as validation." },
            { tool: "what-is-entropy", label: "Entropy", why: "The entropy balance on two blocks, the third-law datum, and the entropy of a gas line by line." },
            { tool: "thermo-experiments", label: "Experiments", why: "A prediction typed first, then the engine's reading: piston, sealed tank, valve and boiling mixture." },
            { tool: "calorimetry", label: "Calorimetry", why: "Shape, disorder, strain, ions and equilibrium of molecules, each read from one kind of measured heat." },
            { tool: "gibbs-chemical-potential", label: "Gibbs energy", why: "The Gibbs energy as the potential at fixed T and P, the chemical potential, and what equal potentials mean, on water on its saturation line, a reacting gas and a liquid pair." },
          ],
          seeAlso: [
            { tool: "heat-of-reaction", why: "How well the heat of a reaction in the liquid is known, how it is measured, and what an error does to the cooling." },
          ],
        },
        {
          id: "pure-fluids-cycles", title: "Pure substances and cycles",
          intro: "The states of one substance, the saturation line, quality and latent heat, the steam power cycle that crosses the dome and the same cycle run backwards as a heat pump: the entry chapter first, then the two cycles.",
          children: [
            { tool: "pure-fluid-states", label: "Pure fluid states", why: "The pressure-temperature plane of one substance, the saturation line from the triple point to the critical point, quality and the lever rule, latent heat and the Clapeyron slope, and the pairs of variables that fix a state, on water." },
            { tool: "rankine-cycle", label: "Steam cycle", why: "Electricity from heat: the four devices of a steam power plant, the balances of the cycle, why heat is rejected, and the cycle on the T-s and h-s diagrams." },
            { tool: "machine-stages", label: "Stages", why: "A compressor, a gas turbine and a steam turbine split into stages: the pressure and temperature at every station, the efficiency of the machine against the efficiency of its stage, cooling between stages, and the stage where steam starts to condense." },
            { tool: "steam-cycle-equipment", label: "Boiler, condenser, deaerator", why: "Three machines of the steam cycle as flowsheets: the sections of a heat-recovery boiler, the resistances of a surface condenser and the air in it, and the steam that strips oxygen from the feedwater." },
            { tool: "heat-pump-cycle", label: "Heat pump", why: "Heat uphill: why a change of pressure moves heat from cold to hot, the four devices, the coefficient of performance and its Carnot bound, the cycle on the T-s and log P-h diagrams, and where the work goes." },
            { tool: "cold-from-heat", label: "Cold from heat", why: "Can steam make cold: the reversible bound of a heat-driven refrigerator, water at vacuum on the engine with a compressor against a pump, the absorption machine drawn, and the steam jet by a hand estimate beside the engine's ejector unit." },
            { tool: "absorption-chiller", label: "Absorption chiller", why: "One water and lithium bromide machine closed state by state: its four heats, its solution exchanger, and the two temperatures between which the generator can run." },
          ],
        },
        {
          id: "mixtures-phase-equilibrium", title: "Mixtures and phase equilibrium",
          children: [
            {
              id: "equations-of-state", title: "Equations of state",
              intro: "Two equations of state for the Helmholtz or pressure explicit surface of a fluid: the roots of a cubic for one pure fluid, and the association and chain terms of PC-SAFT.",
              children: [
                { tool: "two-roots", label: "Cubic roots", why: "One pure fluid on a cubic: isotherm, spinodals, saturation pressure, metastable states, the root the engine returns." },
                { tool: "pcsaft-theory", label: "PC-SAFT", why: "The chain, dispersion and association terms of the PC-SAFT equation of state, its combining rules and the k_ij of a pair." },
              ],
            },
            {
              id: "phase-equilibrium", title: "Phase equilibrium",
              intro: "Three chapters on the phases a mixture forms: the entry chapter on phases in contact, the stability of a liquid mixture by the tangent plane, and the pair parameters that the solubility of a solid fixes.",
              children: [
                { tool: "phases-in-contact", label: "Phases in contact", why: "What a liquid and a vapor in contact share, the phase rule, partial pressure and the K-value, and the first bubble and the last drop of an ideal binary with the tie line between them." },
                { tool: "how-many-phases", label: "Stability", why: "Gibbs energy of mixing, the tangent-plane distance and the liquid-liquid split of a binary mixture." },
                { tool: "sle-pair", label: "Solid-liquid", why: "Pair parameters regressed from the solubility of a solid, and what a fitted pair can be trusted for." },
              ],
              seeAlso: [
                { tool: "two-roots", why: "Roots of a cubic equation of state: spinodals, saturation, the engine's root." },
                { tool: "flash-operating-line", why: "Flash balance, operating line, K-values, Rachford-Rice, bubble and dew points." },
                { tool: "hunter-nash", why: "Ternary diagram, tie lines and the difference point of an extraction cascade." },
              ],
            },
            {
              id: "mixtures", title: "Liquid-mixture models",
              intro: "Ten chapters in a handbook's order: a liquid mixture and its vapor, liquid-mixture models by the information each requires, the local-composition equations, the excess properties that one Gibbs function gives, UNIFAC, COSMO-SAC, the choice of a solvent, the regression of a pair on measured data, and the validity of a fitted model.",
              entry: "mixture-equilibrium",
              children: [
                { tool: "mixture-equilibrium", label: "System", why: "A liquid mixture in contact with its vapor: equal fugacities, gamma-phi and phi-phi, modified Raoult, the activity coefficient and the map of the models." },
                { tool: "four-ways-mixture", label: "Models", why: "Six liquid-mixture models by the information each requires; four evaluated against measured data." },
                { tool: "local-composition", label: "Local composition", why: "Three excess Gibbs energy models built on one local-composition relation." },
                { tool: "excess-properties", label: "Excess properties", why: "Heat, entropy, heat capacity and volume of mixing as the slopes of one Gibbs function, and the equipment that reads each." },
                { tool: "unifac-theory", label: "UNIFAC", why: "Activity coefficients from the groups of the molecules, with no data of the pair." },
                { tool: "cosmo-sac-theory", label: "COSMO-SAC", why: "Activity coefficients from the screening charge of the molecules alone: sigma profiles and the segment interactions, with no pair data." },
                { tool: "solvent-mixture", label: "Solvent choice", why: "Choosing a solvent, or a blend of two, by the property that matters and the data each model needs." },
                { tool: "solvent-screen", label: "Solvent screen", why: "Every catalogue solvent, and the best blends of two and three, ranked by Hansen distance for one solute." },
                { tool: "database-to-parameters", label: "Regression", why: "An NRTL pair regressed on measured bubble points, with its grade." },
                { tool: "fitted-model-limits", label: "Validity", why: "Consistency of the data, fit windows, extrapolation, and the partition between two liquids." },
              ],
              seeAlso: [
                { tool: "open-molecular-tools", why: "Open programs that compute properties from molecular structure, with licenses." },
                { tool: "networks-in-thermodynamics", why: "A predicted pair where none was fitted to measurements: what a neural network is, and how far one prediction holds." },
                { tool: "model-fitting", why: "How such a set is fitted to activities, heats and solubilities together, and how it is tested on a salt it never saw." },
              ],
            },
          ],
          seeAlso: [
            { tool: "psychro", why: "Humid-gas properties and the psychrometric chart, computed at the pressure set." },
          ],
        },
        {
          id: "chemical-equilibrium", title: "Chemical equilibrium",
          entry: "reaction-equilibrium",
          intro: "The enthalpy and the standard state behind every equilibrium constant, the enthalpy of reaction and its temperature, the maps of equilibrium composition, equilibrium over declared reactions, the element potentials by which a Gibbs reactor solves, and two worked instances: the Claus furnace and synthesis gas.",
          children: [
            { tool: "reaction-equilibrium", label: "Reaction equilibrium", why: "The extent, the slope of the Gibbs energy, the equilibrium constant, the quotient and the element balances of one reaction, read on two runs of the engine." },
            { tool: "standard-state", label: "Standard state", why: "Enthalpy, standard state, zero of enthalpy and equilibrium constant." },
            { tool: "reaction-enthalpy", label: "Reaction enthalpy", why: "Standard reaction enthalpy at any temperature" },
            { tool: "equilibrium-landscapes", label: "Maps", why: "Equilibrium composition against T and P, and the approach temperature." },
            { tool: "declared-pathways", label: "Declared reactions", why: "Equilibrium along the declared reactions against every pathway the species permit." },
            { tool: "element-potential", label: "Element potentials", why: "Newton on element potentials, with live engine logs." },
            { tool: "claus-gibbs", label: "Claus furnace", why: "Gibbs minimization of a Claus furnace and boiler, run live." },
            { tool: "syngas", label: "Synthesis gas", why: "Synthesis gas" },
          ],
          seeAlso: [
            { tool: "heat-of-reaction", why: "How well the heat of a reaction in the liquid is known, how it is measured, and what an error does to the cooling." },
            { tool: "approach-to-equilibrium", why: "The Gibbs reactor, the temperature approach and its sign." },
            { tool: "biorefinery-reactions", why: "The atoms of sugar and water at equilibrium: charcoal, methane or hydrogen, and why yeast stops at ethanol." },
            { tool: "route-screening", why: "Screening routes to a product, cheapest filter first." },
            { tool: "operating-window", why: "What equilibrium, rate, rivals and heat leave open for the temperature and pressure of a route." },
          ],
        },
        {
          id: "electrolyte-solutions", title: "Electrolyte solutions",
          entry: "ionic-solutions",
          intro: "The entry chapter on ionic solutions, then speciation against pH, the dose that reaches a pH, the activity models of aqueous electrolytes, the mixing parameters of a salt mixture from ternary solubility, and the volatile weak electrolytes of a sour-water stripper.",
          children: [
            { tool: "ionic-solutions", label: "Ionic solutions", why: "The charge balance, the molality, the ionic strength, the mean activity coefficient and the pH of one dilute salt, read on a run of the engine." },
            { tool: "bjerrum", label: "Speciation", why: "Carbonate speciation against pH from 44 engine equilibrium calculations." },
            { tool: "titration-curve", label: "Titration and dosing", why: "How much reagent takes a water to a pH: three acids on one dose, the slope that makes the last tenth hard, the heat, and a dosing unit with a strong and a weak reagent." },
            {
              id: "electrolyte-model-choice", title: "Electrolyte activity models",
              intro: "Where the measured activities come from, which model a solution needs, where each one holds, and how wrong it is outside: the experiment, the equations, two models side by side, parameter sets, temperature, what an equipment reads from one model, and last the choice for a given task.",
              entry: "electrolyte-models",
              children: [
                { tool: "isopiestic-method", label: "The isopiestic method", why: "Where a measured activity coefficient comes from: dishes weighed at one vapor pressure." },
                { tool: "electrolyte-models", label: "Equations and the 25 °C tables", why: "Davies, Pitzer and eNRTL against measured activities" },
                { tool: "electrolyte-side-by-side", label: "Pitzer and eNRTL side by side", why: "Both models on four salts at 25 °C: how far each is from measurement, where they part, and what a refit changes." },
                { tool: "electrolyte-parameter-sets", label: "Parameter sets and solubility", why: "Ion pairs, coefficients and solubility constants are one set: gypsum on three states of the records." },
                { tool: "electrolyte-temperature", label: "Temperature", why: "Where the temperature dependence comes from: KCl against measurement at 40, 60 and 80 °C, a pair outside its window, and the solid." },
                { tool: "electrolyte-property-ledger", label: "Properties for a unit", why: "One brine, one function: the rows that a heater, an evaporator, a membrane and a crystallizer read, and the rows that come from elsewhere." },
                { tool: "two-electrolyte-rulers", label: "Which model to choose", why: "Fineness on one salt against reach over many: Pitzer, extended UNIQUAC, eNRTL and the formulations of one mixture, and the questions that choose." },
              ],
            },
            { tool: "salt-mixing", label: "Salt solubility", why: "Pitzer mixing parameters θ and ψ from measured NaCl-KCl solubility." },
            { tool: "sour-water", label: "Volatile weak electrolytes", why: "Speciation of H2S, CO2 and NH3 on each stage of a stripper." },
          ],
        },
        {
          id: "exergy", title: "Exergy",
          entry: "what-is-exergy",
          children: [
            { tool: "what-is-exergy", label: "Exergy", why: "The work a stream or a heat is worth against the environment, and what an irreversibility destroys." },
          ],
        },
      ],
    },
    {
      id: "transport", title: "3. Transport phenomena",
      line: "Local balances and the fluxes of momentum, heat and mass; dimensional analysis carries the lab to the plant.",
      entry: "local-balance",
      intro: "The balance on a small volume and the three flux laws, then the dimensionless groups and time scales that carry a laboratory result to the plant.",
      accent: "Heat transfer & energy",
      children: [
        { tool: "local-balance", label: "Local balances and fluxes", why: "The balance on a small volume, the three flux laws, boundary conditions and the flux at a wall, read on a catalyst pellet the engine solves." },
        { tool: "kinetic-theory", label: "Kinetic theory of gases", why: "Where the coefficients of the three laws come from in a gas: speed, size and free path of its molecules, in five moving drawings." },
        {
          id: "modelling", title: "Dimensional analysis and scales",
          intro: "How a result carries from the laboratory to the plant: the dimensionless groups that fix the form of a correlation, and the separation of the time scales that decides which part of a model matters.",
          entry: "dimensionless-groups",
          children: [
            { tool: "dimensionless-groups", label: "Dimensionless groups", why: "What Reynolds, Prandtl, Schmidt, Nusselt and the other groups compare, and where each is defined." },
            { tool: "correlation-simplicity", label: "Dimensional analysis", why: "Why dimensional analysis leaves correlations arbitrary, and what makes them simple." },
            { tool: "fast-and-slow", label: "Time scales", why: "Reduced models from fast and slow variables, with error and window." },
            { tool: "orders-of-magnitude", label: "Orders of magnitude", why: "The numbers an engineer carries, each with its reason and the case where it fails." },
          ],
          seeAlso: [
            { tool: "thiele", why: "Catalyst pellet: Thiele modulus, concentration profile and effectiveness factor." },
            { tool: "flow-in-a-line", why: "Mechanical-energy balance of a line, friction factor, fittings, gravity flow." },
            { tool: "heat-between-two-streams", why: "Energy balance of each stream, local rate equation, U from series resistances." },
            { tool: "one-flux-many-units", why: "Film coefficients, Henry constants, overall coefficients and reaction in the film." },
            { tool: "psychro", why: "Humid-gas properties and the psychrometric chart: the state of the gas where heat and mass cross one film at once." },
            { tool: "merkel", why: "Heat and mass at once in a cooling tower: the enthalpy driving force." },
            { tool: "kinetic-theory", why: "Why the Prandtl, Schmidt and Lewis numbers of a gas are close to one." },
          ],
        },
        {
          id: "momentum-transport", title: "Momentum",
          intro: "Shear stress and the velocity profile of a fluid in a tube, and the friction factor that follows from them.  The balance of a whole line is in Fluid movement.",
          entry: "velocity-profile",
          children: [
            { tool: "velocity-profile", label: "Velocity profiles", why: "The linear shear stress of any fluid in a tube and the profile each fluid's flow curve makes of it: parabola, flattened profile, plug." },
          ],
          seeAlso: [
            { tool: "flow-in-a-line", why: "Mechanical-energy balance of a line, friction factor, fittings, gravity flow." },
            { tool: "correlation-simplicity", why: "The laminar law, the smooth and the rough wall, and the transition band of the friction factor." },
            { tool: "pump-system", why: "The pump that has to give the pressure drop, on the curve of its line." },
            { tool: "gas-line", why: "A gas whose density changes along the pipe." },
            { tool: "kinetic-theory", why: "Why the viscosity of a gas rises with temperature and ignores the pressure." },
          ],
        },
        {
          id: "heat-transfer", title: "Heat transfer",
          intro: "What the fluid next to a wall does to the heat that crosses it, in forced flow, with a change of phase and in still air with radiation.  The exchanger built on it is in Heating and cooling.",
          entry: "film-coefficient",
          children: [
            { tool: "film-coefficient", label: "Film coefficients", why: "What a film coefficient is, why a gas film is poor and a boiling film good, what raising one costs in pressure drop, and which film is worth changing." },
          ],
          seeAlso: [
            { tool: "heat-between-two-streams", why: "The resistances in series, the temperatures along an exchanger and its size." },
            { tool: "entu", why: "How much of the heat an exchanger of a given size can take." },
            { tool: "reboiler-condenser-choice", why: "Boiling and condensing in the equipment of a column." },
            { tool: "pool-fire", why: "Radiation from a flame to a target at a distance." },
            { tool: "merkel", why: "Heat that leaves through a film together with evaporating water." },
          ],
        },
        {
          id: "mass-transfer", title: "Mass transfer",
          intro: "How far diffusion carries a molecule, and how thin a flow makes the layer that diffusion has to cross.",
          seeAlso: [
            { tool: "one-flux-many-units", why: "The two films of a gas and a liquid, and the overall coefficient between them." },
            { tool: "transfer-unit", why: "The height of a packed column from its coefficients." },
            { tool: "packing-correlations", why: "The laws for the coefficients of packings, held to measurements." },
            { tool: "thiele", why: "Diffusion with reaction in the pores of a catalyst." },
            { tool: "membrane-separation", why: "The layer in front of a membrane and what it costs." },
            { tool: "kinetic-theory", why: "Why the diffusivity of a gas is a speed times a free path, and when a pore is too narrow for it." },
          ],
          children: [
            { tool: "diffusion-and-films", label: "Diffusion and films", why: "How far a molecule gets in a second, what a diffusivity estimate is worth, and what a film thickness is." },
          ],
        },
        {
          id: "simultaneous-transport", title: "Simultaneous transport",
          intro: "Heat and mass crossing one film at once: steam that has to reach a cold tube through the air it brought along, and the wet bulb as the same balance turned round.",
          seeAlso: [
            { tool: "psychro", why: "The wet-bulb temperature on the chart of moist air." },
            { tool: "merkel", why: "A cooling tower, where one driving force stands for heat and mass." },
            { tool: "drying", why: "A wet solid that dries at the wet-bulb temperature." },
            { tool: "freeze-drying", why: "Vapor that leaves ice through a thin gas." },
            { tool: "steam-cycle-equipment", why: "The condenser of a turbine and its air-cooling zone." },
            { tool: "laval-nozzle", why: "The ejector that pumps the air out." },
            { tool: "vacuum-system", why: "How much gas the vent of a condenser gives, and the set that pumps it." },
          ],
          children: [
            { tool: "condensing-through-air", label: "Condensing through air", why: "Why a little air spoils a condenser, how thick the gas film must be for it, and why the wet bulb is the same balance." },
          ],
        },
      ],
    },
    {
      id: "reactors", title: "4. Reaction engineering",
      line: "The mole balance on a reacting volume, rate constants, ideal reactors, catalysts and mechanisms.",
      intro: "The mole balance of a species on a reacting volume and the energy balance beside it; the batch reactor, the stirred tank and the plug-flow tube; then the rate constant, the sizing of a reactor, the reactor models by the data available, the equilibrium limit, the feed ratio of a recycle loop, the thermal stability of a stirred tank, the catalyst pellet and the assembly of a reaction mechanism.",
      entry: "reactor-balances",
      sequence: true,
      accent: "Reaction engineering",
      children: [
        { tool: "reactor-balances", label: "Balances", why: "In, out, generation and accumulation of a species; the design equations of the batch reactor, the stirred tank and the tube; the adiabatic temperature rise." },
        {
          id: "rate-parameters", title: "Measurement of parameters",
          children: [
            { tool: "how-do-we-know-k", label: "Rate constants", why: "The rate constant of the generation term, from a transient decay, an Arrhenius plot and fall-off." },
          ],
        },
        {
          id: "ideal-reactors", title: "Ideal and non-isothermal reactors",
          children: [
            { tool: "levenspiel", label: "Sizing", why: "Reactor volume as an area: the plug-flow integral against the stirred-tank rectangle." },
            { tool: "reactor-ladder", label: "Models", why: "Conversion, equilibrium and kinetic reactor models, ordered by the data each requires." },
            { tool: "approach-to-equilibrium", label: "Equilibrium limit", why: "The composition no reactor exceeds, and the temperature approach of a converter in service." },
            { tool: "optimal-temperature", label: "Temperature program", why: "Hot first, then cool: why the best temperature falls along a tube, and how an optimizer's answer is tested." },
            { tool: "limiting-reactant", label: "Feed ratio", why: "Fresh-feed and reactor-inlet ratios of a recycle loop, and which reactant to limit." },
            { tool: "heat-of-reaction", label: "Heat of reaction", why: "How well the heat of a reaction in the liquid is known, how it is measured, and what an error does to the cooling." },
            { tool: "vanheerden", label: "Stability", why: "Heat generated against heat removed in a stirred tank: steady states, ignition and extinction." },
            { tool: "operating-window", label: "Operating windows", why: "Why six routes run at such different temperatures and pressures: equilibrium, rate, rivals and heat, then a card for each." },
          ],
          seeAlso: [
            { tool: "reaction-enthalpy", why: "Standard reaction enthalpy at any temperature: Kirchhoff and the engine." },
            { tool: "equilibrium-landscapes", why: "Equilibrium composition against T and P, and the approach temperature." },
            { tool: "process-safety", why: "Removal of the hazard before protective layers are added." },
            { tool: "calorimetry", why: "Shape, disorder, strain, ions and equilibrium of molecules, each read from one kind of measured heat." },
          ],
        },
        {
          id: "catalysis", title: "Catalysis",
          children: [
            { tool: "thiele", label: "Pellet", why: "Diffusion and reaction in a catalyst pellet: Thiele modulus and effectiveness factor." },
          ],
          seeAlso: [
            { tool: "fluidised-beds", why: "Minimum fluidization, Geldart groups, regimes, bubbles and gas bypass." },
          ],
        },
        {
          id: "reaction-mechanisms", title: "Mechanisms and networks",
          children: [
            { tool: "methane-assembly", label: "Mechanism", why: "Methane mechanism assembled from library reactions, checked against a shock tube." },
          ],
          seeAlso: [
            { tool: "stiff-chemistry", why: "Stability limits, Jacobians and the cost of stiff integrators in kinetics." },
          ],
        },
      ],
    },
    {
      id: "unit-operations", title: "5. Unit operations",
      line: "Moving fluids, heating and cooling, the separations, and the operations with solids.",
      entry: "unit-operation-principle",
      accent: "Separations & phase equilibria",
      children: [
        {
          id: "unit-operation-principle-entry", title: "The principle of a unit operation",
          children: [
            { tool: "unit-operation-principle", label: "The principle of a unit operation", why: "Purity, recovery, separation factor, separating agent, equilibrium stage and countercurrent contact, on one feed taken to a flash, a shortcut design and a column." },
          ],
        },
        {
          id: "pressure-and-flow", title: "Fluid movement",
          intro: "The mechanical-energy balance of a fluid between two points of a line and its friction loss; then the pump in its system, compressible flow in a gas line, the nozzle and the steam ejector, the control valve in its line, the letdown of a large pressure, the compression of a gas and the selection of a compressor.",
          entry: "flow-in-a-line",
          children: [
            { tool: "flow-in-a-line", label: "Line", why: "Mechanical-energy balance between two points of a line, friction factor, fittings, and gravity flow between two reservoirs." },
            { tool: "pump-system", label: "Pump", why: "System curve, pump characteristic, operating point, NPSH, and control by throttling or speed." },
            { tool: "gas-line", label: "Gas line", why: "Pressure drop of a gas line when the density changes along it, and the choking limit." },
            { tool: "laval-nozzle", label: "Nozzle and ejector", why: "The area-velocity relation, the Laval nozzle at a back pressure, and the steam ejector of a vacuum column." },
            { tool: "control-valve", label: "Valve", why: "The valve shares the pump's pressure rise with the line: authority, installed characteristic, gain, choking." },
            { tool: "letdown", label: "Letdown", why: "Isenthalpic expansion across a valve: flashing, Joule-Thomson cooling, choked flow, cavitation, energy recovery." },
            { tool: "compression", label: "Compression", why: "Work, head and discharge temperature of a gas compressor; sections and intercooling." },
            { tool: "compressor-choice", label: "Selection", why: "The compressor type from inlet volume flow and pressure ratio, its sections, its limits and its datasheet." },
          ],
          seeAlso: [
            { tool: "vacuum-system", why: "Ejectors in series with condensers, or a pump, on the gas of a vacuum column." },
          ],
        },
        {
          id: "heat", title: "Heating and cooling",
          intro: "Heat transfer between two streams through a wall, the rating of a heat exchanger and the cooling tower; the exergy of heat, the utilities and the pinch are chapters of their own subjects, referenced here.",
          entry: "heat-between-two-streams",
          children: [
            { tool: "heat-between-two-streams", label: "Two streams", why: "The energy balance of each stream, the local rate equation, and the overall coefficient as film, fouling and wall resistances in series." },
            { tool: "entu", label: "Rating", why: "Duty and outlet temperatures of one exchanger from its inlets, U and A; effectiveness, NTU and LMTD." },
            { tool: "merkel", label: "Tower", why: "Heat rejected by evaporation: range, approach, the wet-bulb limit and the tower characteristic KaV/L." },
          ],
          seeAlso: [
            { tool: "what-is-exergy", why: "Exergy of heat and of a stream, its destruction, second-law efficiency." },
            { tool: "psychro", why: "Humid-gas properties and the psychrometric chart, computed at the pressure set." },
            { tool: "utilities-heat-quality", why: "Utility levels, the level each duty takes, and the work of cold." },
            { tool: "pinch-composite", why: "Composite curves, the problem table and the minimum hot and cold utility." },
          ],
        },
        {
          id: "separations", title: "Separations",
          children: [
            {
              id: "distillation", title: "Distillation",
              intro: "In a handbook's order: the column as a system, one equilibrium stage, the column seen from inside, the binary column by McCabe-Thiele and by Ponchon-Savarit, the shortcut, the design of a column, the feed stage, batch distillation, steam distillation, the stage models, azeotropic mixtures by residue curves, networks of columns, and one measured industrial column taken through every decision.",
              entry: "column-system",
              children: [
                { tool: "column-system", label: "System", why: "The column as one system: feed, products, reflux, two duties, and the balances that hold for every variant." },
                { tool: "flash-operating-line", label: "Flash", why: "One equilibrium stage: balance line, K-values, Rachford-Rice, bubble and dew points." },
                { tool: "glass-column", label: "Glass column", why: "The column seen from inside: plates, flows and temperatures from the engine's solution, in three modes." },
                { tool: "mccabe", label: "McCabe-Thiele", why: "Stages of a binary column from the equilibrium curve and two operating lines." },
                { tool: "ponchon-savarit", label: "Ponchon-Savarit", why: "The column with its energy balance: difference points, stages, minimum reflux, against constant molar overflow." },
                { tool: "fug", label: "Shortcut", why: "Minimum stages, minimum reflux, stage count and feed stage before a stage-by-stage column." },
                { tool: "column-design", label: "Design", why: "Reflux, stages, diameter, height and cost of one column." },
                { tool: "reboiler-condenser-choice", label: "Reboiler and condenser", why: "A kettle and a vertical thermosiphon on one duty, and the condenser variants, with the engine's numbers." },
                { tool: "vacuum-system", label: "Vacuum system", why: "What a condenser cannot hold: the air that leaks in and its vapor, and the ejectors, condensers or pump that take them to the atmosphere." },
                { tool: "feed-stage", label: "Feed", why: "Optimum feed stage, and the penalty of a misplaced feed." },
                { tool: "rayleigh", label: "Batch", why: "Batch distillation: the still composition against the amount distilled, and the average distillate (Rayleigh equation)." },
                { tool: "steam-distillation", label: "Steam", why: "The batch still with a second liquid: water and an immiscible organic boil where their vapor pressures add up, and the steam that costs." },
                { tool: "equilibrium-or-rate-based", label: "Models", why: "Tray efficiency, HETP and the rate-based model: when each describes a column." },
                { tool: "column-convergence", label: "Convergence", why: "What the solver of a stage model does: residuals, sweeps and Newton, a temperature front that stalls it, and the start or specification to declare." },
                { tool: "stages-to-hardware", label: "Hardware", why: "The decisions between a stage model and a real column: stages, diameter, efficiency, trays or packing, and the solvent of an absorber." },
                { tool: "residue-curves", label: "Azeotropic", why: "Residue curves of a ternary mixture: azeotropes, distillation boundaries and why an entrainer or a second column is needed." },
                { tool: "column-network", label: "Network", why: "Column sequences, and plants of columns with a recycle." },
                { tool: "column-case-study", label: "Case study", why: "One measured industrial butane splitter taken from the feed to the money, every decision with the engine's number and the plant's." },
              ],
              seeAlso: [
                { tool: "packing-correlations", why: "The packing correlations of a packed column against measured points, and what the choice of law costs in bed height." },
                { tool: "extractor-hardware", why: "The same step from stages to hardware for two liquids: drops, flooding, diameter and height of an extractor." },
                { tool: "sour-water", why: "Speciation of H2S, CO2 and NH3 on each stage of a stripper." },
                { tool: "laval-nozzle", why: "Area-velocity relation, the Laval nozzle at a back pressure, the steam ejector." },
                { tool: "column-control", why: "Control structures of a two-product column and its temperature-sensing tray." },
                { tool: "column-exergy-heat-pump", why: "The measured splitter with a heat pump: its exergy before and after, and where the steam's exergy goes." },
              ],
            },
            {
              id: "absorption-extraction", title: "Absorption and extraction",
              intro: "Two phases in counter-current contact and the balances that hold for every variant; then stagewise absorption and stripping, the height of a packed column, mass-transfer coefficients, liquid-liquid extraction on the triangular diagram, and the extractor as a machine.",
              entry: "phase-contact",
              children: [
                { tool: "phase-contact", label: "Contact", why: "The system common to absorption, stripping and extraction: the solute balance, the operating and equilibrium lines, the minimum solvent and the driving force." },
                { tool: "kremser", label: "Stages", why: "Operating and equilibrium lines, the absorption factor and the Kremser equation for ideal stages." },
                { tool: "transfer-unit", label: "Height", why: "Height of a packed column: Z = H_OG N_OG, film heights, HETP." },
                { tool: "one-flux-many-units", label: "Coefficients", why: "Film and overall coefficients, Henry's-law forms and the enhancement factor behind H_OG." },
                { tool: "packing-correlations", label: "Packings", why: "The packing correlations against measured points: effective area, the two films, pressure drop, holdup and flood, and what the choice costs in bed height." },
                { tool: "reactive-absorption", label: "Reactive absorption", why: "A gas that reacts in the liquid film: capacity and rate, the Hatta number of a tower by hand, the bed or the hydroxide that 90 % costs, twelve measured runs beside the model, and a slower reaction shared between film and bulk." },
                { tool: "hunter-nash", label: "Extraction", why: "Three components on a triangular diagram: tie lines, the difference point and the minimum solvent ratio." },
                { tool: "extractor-hardware", label: "Extractor", why: "From ideal extraction stages to a machine: drops, flooding, diameter, height, mixer-settlers." },
              ],
              seeAlso: [
                { tool: "sour-water", why: "Speciation of H2S, CO2 and NH3 on each stage of a stripper." },
              ],
            },
            {
              id: "adsorption", title: "Adsorption",
              intro: "The system of fluid, solid and capacity; adsorption equilibrium, batch contact in a stirred tank, the fixed bed and its breakthrough curve, scale-up by the length of unused bed, elution chromatography and the selection of an adsorbent.",
              entry: "adsorption-operation",
              children: [
                { tool: "adsorption-operation", label: "Operation", why: "The system common to every adsorption equipment: a fluid, a solid and a capacity; the kinds of isotherm, the stirred tank and the fixed bed, the rate, and the cycle of adsorption and regeneration." },
                { tool: "adsorption-isotherms", label: "Isotherm", why: "Equilibrium loading against concentration, and its regression on laboratory points." },
                { tool: "batch-adsorption", label: "Batch", why: "Dose, stages and uptake time of a stirred tank." },
                { tool: "breakthrough", label: "Bed", why: "Breakthrough curve, front and mass-transfer zone of a fixed bed." },
                { tool: "glass-adsorber", label: "Glass column", why: "The bed in a glass column at true scale: seven packings, the pressure drop and the breakthrough read on instruments." },
                { tool: "lub-scaleup", label: "Scale-up", why: "Plant bed length and diameter from a laboratory breakthrough curve." },
                { tool: "chromatography", label: "Chromatography", why: "Retention, plate height and resolution of an elution column." },
                { tool: "adsorbent-selection", label: "Selection", why: "Classes of adsorbent, selectivity, working capacity and regeneration." },
              ],
            },
            {
              id: "drying", title: "Drying",
              intro: "The water a wet solid gives up and the heat that takes; the two choices that fix a dryer, how the heat reaches the solid and where the vapor goes; then, for drying into a gas, the chart of the humid gas, the moisture a solid holds in equilibrium with it, the drying curve of a batch, the selection of a dryer, and the diagnosis of one that underperforms.",
              entry: "drying-balance",
              children: [
                { tool: "drying-balance", label: "Balances", why: "Water to remove, the heat it takes, and the two choices that fix a dryer: heat supply and vapor destination." },
                { tool: "psychro", label: "Gas-side chart", why: "For drying into a carrier gas: humid-gas properties and the psychrometric chart." },
                { tool: "equilibrium-moisture", label: "Equilibrium", why: "The moisture content a solid dries toward in a given gas, and what sets it." },
                { tool: "drying", label: "Curve", why: "The drying curve of a batch: two periods, and the drying time." },
                { tool: "dryer-selection", label: "Selection", why: "Dryer types for a feed, by the handbooks' rules." },
                { tool: "freeze-drying", label: "Freeze drying", why: "Who removes the water of a freeze dryer: ice at two temperatures, a choked duct, and the air in the way." },
                { tool: "dryer-diagnosis", label: "Diagnosis", why: "Which limit holds a dryer above its specification." },
              ],
              seeAlso: [
                { tool: "filter-press-cycle", why: "Best volume per cycle of a filter press and its flat maximum." },
              ],
            },
            {
              id: "membranes", title: "Membranes",
              intro: "The membrane as a separator: the balances every membrane process obeys, recovery and rejection, the driving force and flux law of each variant, and the wall concentration; then the batch filtration of a UF or NF solution by concentration and diafiltration.",
              entry: "membrane-separation",
              children: [
                { tool: "membrane-separation", label: "Separator", why: "One feed split in two by a selective barrier: balances, recovery, rejection, driving force and flux of every variant, and concentration polarization." },
                { tool: "uf-virtual-lab", label: "Ultrafiltration bench", why: "The IST session on a plate-and-frame module: PEG and salt, the protocol's tables and figures, and the concentration to stop at before washing." },
                { tool: "batch-membrane", label: "Batch filtration", why: "Concentration and diafiltration of a UF or NF batch: the solute balance under two volume balances." },
                { tool: "uf-optimal-control", label: "When to wash", why: "Fit the flux of the bench, choose the moment to open the wash water, and compare a run at the bench with the model." },
              ],
              seeAlso: [
                { tool: "one-flux-many-units", why: "Film coefficients, Henry constants, overall coefficients and reaction in the film." },
              ],
            },
          ],
        },
        {
          id: "phase-contacting", title: "Phase contacting",
          children: [
          ],
        },
        {
          id: "solids-operations", title: "Operations with solids",
          children: [
            {
              id: "fluid-particle", title: "Fluid-particle mechanics",
              children: [
                { tool: "fluidised-beds", label: "Fluidized bed", why: "Minimum fluidization, regimes, bubbles and gas bypass of a fluidized bed." },
              ],
            },
            {
              id: "solid-liquid-separation", title: "Solid-liquid separation",
              intro: "Two ways to take a solid out of a liquid: by the difference of density, in thickeners, centrifuges and hydrocyclones, and by a cloth that holds the solid back, in a filter press worked in cycles.",
              children: [
                { tool: "solid-liquid-separation", label: "Settling and centrifuging", why: "Settling velocity, thickener area, cut size and Sigma of a centrifuge, and the hydrocyclone." },
                { tool: "filter-press-cycle", label: "Filter press", why: "Best volume per cycle of a filter press and its flat maximum." },
              ],
            },
            {
              id: "gas-solid-separation", title: "Dust and gas",
              children: [
                { tool: "cyclones", label: "Cyclones", why: "Cut size, grade efficiency, pressure drop and fan power of a cyclone, and when several small ones or a filter do better." },
              ],
            },
            {
              id: "crystals-from-solution", title: "Crystals from solution",
              children: [
                { tool: "crystallization", label: "Crystallization", why: "How much solid forms and how large its crystals are: solubility, population balance and moments." },
              ],
            },
            {
              id: "size-reduction", title: "Particle size and size reduction",
              children: [
                { tool: "particle-size-milling", label: "Milling and screening", why: "Size distributions, breakage in a mill, the partition curve of a screen and the closed grinding circuit." },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "design-economics", title: "6. Synthesis, design and economics of processes",
      line: "From the product and the capacity to the route, the integration and the investment decision.",
      accent: "Process design & economics",
      entry: "product-to-investment",
      children: [
        {
          id: "product-to-investment-entry", title: "From product to investment",
          children: [
            { tool: "product-to-investment", label: "From product to investment", why: "The product and its capacity, the economic potential, the order of the design decisions and the investment decision, read on one appraised plant." },
          ],
        },
        {
          id: "process-synthesis", title: "Synthesis",
          children: [
            { tool: "route-screening", label: "Route", why: "Screening routes to a product, cheapest filter first." },
          ],
          seeAlso: [
            { tool: "biorefinery-reactions", why: "Routes from sugar and fat to a fuel, compared by four numbers before any price." },
            { tool: "tree-of-chemistry", why: "Commodity chemicals as one graph of routes from eleven roots." },
            { tool: "operating-window", why: "Once the route is chosen: at which temperature and pressure it can run." },
          ],
        },
        {
          id: "energy-integration", title: "Energy and water integration",
          intro: "The heating and cooling utilities of a plant and what each costs in work, the pinch that targets the least hot and cold utility, the exchanger network that meets the target, and the same reasoning on fresh water.",
          children: [
            { tool: "utilities-heat-quality", label: "Utilities", why: "The heating and cooling levels, the one a duty takes, and the work each costs." },
            { tool: "pinch-composite", label: "Pinch", why: "Composite curves, the problem table and the least hot and cold utility a network can use." },
            { tool: "heat-exchanger-network", label: "Exchanger network", why: "From the pinch targets to a network of exchangers that meets them, and what one match across the pinch costs." },
            { tool: "water-network", label: "Fresh water and reuse", why: "The least fresh water of operations with a fixed contaminant load, its pinch, and the network that reaches it by reuse." },
            { tool: "column-exergy-heat-pump", label: "Heat pump on a column", why: "The exergy a measured column destroys against what the steam loses before it, and what a mechanical-vapor-recompression heat pump takes out." },
          ],
          seeAlso: [
            { tool: "heat-pump-cycle", why: "The machine behind a heat pump on a column: the cycle, its coefficient of performance and its Carnot bound, on ammonia." },
            { tool: "what-is-exergy", why: "Exergy of heat and of a stream, its destruction, second-law efficiency." },
          ],
        },
        //  C206: two chapters share this node, the liquid effluents and the gas emissions.
        {
          id: "effluents-emissions", title: "Effluents and emissions",
          intro: "What leaves a plant beside its product, how much of it a river or the air may receive, and which treatment steps bring it there, in which order.",
          children: [
            { tool: "effluent-treatment", label: "Liquid effluents", why: "One waste water of an aniline plant from the plant to the limit: recovery, stripping, a biological basin, and the steps it does not need." },
            { tool: "gas-emissions", label: "Gas emissions", why: "Three gases taken to a level in milligrams: recovered, burned, cooled or washed, with what each step costs and leaves." },
          ],
          seeAlso: [
            { tool: "water-network", why: "Water that is never taken in never has to be cleaned." },
            { tool: "titration-curve", why: "The neutralization step in full: the curve, the stages and the reagent." },
            { tool: "sour-water", why: "A stripper in which ammonia and acid gases hold one another as ions." },
            { tool: "solid-liquid-separation", why: "The settler and the thickener behind every step that makes a solid." },
            { tool: "cyclones", why: "Dust taken out of a gas before it leaves." },
            { tool: "reactive-absorption", why: "A gas washed with a liquid that reacts with it." },
            { tool: "stack-dispersion", why: "What arrives at the ground from a stack." },
            { tool: "stiff-chemistry", why: "Fast and slow reactions together, as in the nitrogen oxides of a flame." },
            { tool: "breakthrough", why: "A bed that takes a weak vapor out of a large gas." },
            { tool: "utilities-heat-quality", why: "What the heat of a furnace is worth, and what cold costs." },
            { tool: "overpressure", why: "The relief that sends a gas to a flare." },
          ],
        },
        {
          id: "sizing-selection", title: "Sizing and commercial selection",
          children: [
            { tool: "calculated-to-bought", label: "Bought size", why: "Margin and stock between a calculated size and a bought one." },
          ],
          seeAlso: [
            { tool: "compressor-choice", why: "Type from inlet volume flow and pressure ratio; sections, limits, datasheet." },
            { tool: "column-design", why: "Reflux against stages, diameter, height, installed cost and the optimum reflux." },
            { tool: "adsorbent-selection", why: "Classes, selectivity, working capacity and regeneration of eight industrial adsorbents." },
            { tool: "dryer-selection", why: "Dryer types by feed form, heat sensitivity, scale, mode and heat supply." },
            { tool: "reboiler-condenser-choice", why: "Reboiler routes and condenser variants on one column, by the engine's areas and limits." },
            { tool: "rules-of-thumb", why: "Design heuristics and the index of the Process Design Heuristics guide." },
          ],
        },
        {
          id: "layout-materials", title: "Layout and materials",
          intro: "Where each item of a plant stands and why, the materials, seals and gaskets of its equipment, and the rooms and air of a GMP interior.",
          children: [
            { tool: "materials", label: "Materials", why: "Materials of construction, seals and gaskets" },
            { tool: "plant-layout", label: "Layout", why: "Separation, wind and zone checks and pipe lengths of a plot plan." },
            { tool: "gmp-layout", label: "GMP building", why: "Rooms, cleanliness grades, pressures and routes of a tablet plant building." },
          ],
        },
        {
          id: "batch-plants", title: "Batches",
          children: [
            { tool: "campaign-plan", label: "Batch plant", why: "Lots, limiting cycle time, campaigns and yearly hours of a batch plant." },
          ],
        },
        {
          id: "economics", title: "Costs and risk",
          intro: "Twelve chapters: the books of one plant read from zero, then the stages and estimate classes of a project, its capital and running cost, the errors an estimate hides, the site and price, the demand, the cost curve of an industry and the price it sets, the network of plants that feed each other, the patent life of a drug product, intellectual property, and the appraisal of a built plant.",
          children: [
            { tool: "economics-from-zero", label: "Books from zero", why: "The income statement, cash-flow statement and balance sheet of one plant, one change at a time." },
            { tool: "front-end-loading", label: "Stages and estimate classes", why: "Estimate classes, stage gates and when two cost bands separate options." },
            { tool: "plant-cost", label: "Capital cost", why: "Fixed capital from purchased cost" },
            { tool: "plant-running-cost", label: "Operating cost and cash flow", why: "Cost of manufacture, cash flow, NPV, payback and break-even of a plant." },
            { tool: "economics-errors", label: "Errors", why: "Eight recurring economics errors against the engine's cash flow of a plant." },
            { tool: "site-process-price", label: "Site and price", why: "Site ranking, patent mass basis and the margin chain to shelf price." },
            { tool: "demand-forecast", label: "Demand", why: "Three demand forecasts on one history, set beside two engine runs." },
            { tool: "chemical-competition", label: "Competition", why: "Cost curve, marginal producer and the price it sets, with the capacity cycle." },
            { tool: "chemical-network", label: "Network", why: "Recipes joined into a network, coupled products, shared sites and what travels." },
            { tool: "patent-expiry", label: "Patent expiry", why: "Price erosion, generic volume and the economics of an expiring patent." },
            { tool: "ip-strategy", label: "Intellectual property", why: "Patent, trade secret and filing timing" },
            { tool: "sines-pta", label: "Case study", why: "Appraisal of a commodity plant" },
          ],
          seeAlso: [
            { tool: "campaign-plan", why: "Lots, limiting cycle time, campaigns and yearly hours of a batch plant." },
          ],
        },
      ],
    },
    {
      id: "control", title: "7. Dynamics, instrumentation and control",
      line: "Response to a disturbance, loops and their stability, alarms and the diagnosis of a fault.",
      entry: "tank-response",
      accent: "Hydraulics & control",
      seeAlso: [
        { tool: "thermometer-trust", why: "Instrumentation: what a temperature sensor reports, its scale and the limits of agreement between two instruments." },
      ],
      children: [
        {
          id: "tank-response-entry", title: "Response of a tank to a disturbance",
          children: [
            { tool: "tank-response", label: "The tank in time", why: "The tank of the balances with its accumulation: a ramp with a pump, a first-order lag for a tracer, the same lag as a Bode point, and the valve that makes a level settle." },
          ],
        },
        {
          id: "identification", title: "Identification",
          intro: "A process model read from a test on the plant: the reaction curve of a step, a gain, a time constant and a dead time, and a sequence of pulses when a step is too costly.",
          children: [
            { tool: "plant-test", label: "Test and tune", why: "A step on the jacket of a reactor, the three numbers read from it, three tuning rules, and the loop closed with each." },
          ],
        },
        {
          id: "instrumentation", title: "Instrumentation",
          intro: "What a loop sees and what it moves: the sensor with its range, accuracy and lag, the transmitter and the final control element.",
          children: [
            { tool: "loop-instruments", label: "Loop instruments", why: "One temperature loop with a pocket, a tube, a heat loss, noise, a filter and a slow card between reactor and controller: what the panel shows and what the reactor does." },
          ],
          seeAlso: [
            { tool: "control-valve", why: "The other end of the loop: a valve's characteristic, authority, gain and fail position." },
            { tool: "titration-curve", why: "A process whose gain changes a hundred thousand times along its own curve." },
          ],
        },
        {
          id: "control-loops", title: "Loops",
          intro: "Where to put a control loop in a plant, and the control of a distillation column as the worked case.",
          children: [
            { tool: "loop-placement", label: "Loops", why: "Valve count, inventory first, loop pairing by relative gain." },
            { tool: "column-control", label: "Column", why: "Control structures of a two-product column and its temperature-sensing tray." },
          ],
          seeAlso: [
            { tool: "control-valve", why: "Flow coefficient, authority, installed characteristic, gain and choking of a valve." },
          ],
        },
        {
          id: "interaction-stability", title: "Interaction and stability",
          children: [
            { tool: "bode", label: "Frequency response", why: "Frequency response of loops" },
          ],
          seeAlso: [
            { tool: "fast-and-slow", why: "Reduced models from fast and slow variables, with error and window." },
            { tool: "vanheerden", why: "Heat generated against heat removed: steady states, ignition, extinction." },
          ],
        },
        {
          id: "alarms-diagnosis", title: "Alarms and diagnosis",
          intro: "The operator's panel and its alarms, the detection and diagnosis of a fault from the measurements, the quality of a product lot by lot, and the reconciliation of redundant measurements with the balances.",
          children: [
            { tool: "operator-panels", label: "Panels and alarms", why: "Panel elements, display forms and alarm limits on an engine-run batch rig." },
            { tool: "fault-diagnosis", label: "Faults", why: "Limits, residuals, redundancy, reconciliation and control charts for plant faults." },
            { tool: "plant-historian", label: "Two weeks of record", why: "Fourteen days of a tank under control, with five events to date and explain: what the loop hides, what three balances show, and what the alarm saw." },
            { tool: "quality-control", label: "Capability and charts", why: "Lots of one reactor with scattered inputs: what the customer's limit asks, which input makes the bad lots, and what a chart can see." },
            { tool: "data-reconciliation", label: "Reconciliation", why: "Reconciled plant flows, gross-error tests and priors, from the engine." },
          ],
        },
      ],
    },
    {
      id: "safety", title: "8. Process safety",
      line: "Inherent safety, overpressure, the radiation and dispersion of a release, and containment.",
      entry: "process-safety",
      accent: "Process safety",
      seeAlso: [
        { tool: "operator-panels", why: "The alarm as a layer of protection: limits, priorities and the operator's panel." },
      ],
      children: [
        {
          id: "inherent-safety", title: "Inherent safety",
          entry: "process-safety",
          children: [
            { tool: "process-safety", label: "Inherent safety", why: "Removal of the hazard before protective layers are added." },
          ],
          seeAlso: [
            { tool: "heat-of-reaction", why: "How well the heat of a reaction in the liquid is known, how it is measured, and what an error does to the cooling." },
            { tool: "vanheerden", why: "Heat generated against heat removed: steady states, ignition, extinction." },
          ],
        },
        {
          id: "scenarios-layers", title: "Scenarios and layers of protection",
          intro: "From a deviation to its consequence: the scenarios of a plant section and the independent layers, from the control loop and the alarm to the relief device and the bund, that stand between them.",
          entry: "layers-of-protection",
          children: [
            { tool: "layers-of-protection", label: "Layers of protection", why: "Deviations, the time each layer has, and the arithmetic of independent layers." },
          ],
          seeAlso: [
            { tool: "operator-panels", why: "Panel elements, display forms and alarm limits on an engine-run batch rig." },
            { tool: "fault-diagnosis", why: "Limits, residuals, redundancy, reconciliation and control charts for plant faults." },
          ],
        },
        {
          id: "overpressure-relief", title: "Overpressure",
          children: [
            { tool: "overpressure", label: "Relief", why: "Relief scenarios, pressure levels and sizing of gas, liquid and fire devices." },
          ],
          seeAlso: [
            { tool: "letdown", why: "Pressure letdown across a valve: flashing, choked flow, cavitation, energy recovery." },
          ],
        },
        {
          id: "fire-dispersion", title: "Fire and dispersion",
          intro: "What a release does outside the fence: the heat radiated by a pool fire and the distance it sets, and the height of a stack by Gaussian plume dispersion.",
          children: [
            { tool: "pool-fire", label: "Pool fire", why: "Radiant flux of a pool fire and the distance to each threshold." },
            { tool: "stack-dispersion", label: "Dispersion", why: "Least stack height that keeps the ground concentration under a limit." },
          ],
        },
        {
          id: "containment", title: "Containment",
          children: [
            { tool: "bund", label: "Bund", why: "Geometric, net and useful capacity of a bund, and four failure scenarios." },
          ],
          seeAlso: [
            { tool: "plant-layout", why: "Separation, wind and zone checks and pipe lengths of a plot plan." },
          ],
        },
      ],
    },
    {
      id: "computation-data", title: "9. Computational methods and data",
      line: "From equations and measurements to a verifiable result: property data, regression, solvers and optimization.",
      entry: "equations-to-result",
      intro: "The entry chapter on residuals, iteration and measurement, then property data, regression, solvers and optimization.",
      accent: "Flowsheeting & numerics",
      children: [
        { tool: "equations-to-result", label: "From equations to a result", why: "The residual, the iteration and its order, the tolerance and a measurement's uncertainty, read on the engine's own tables." },
        {
          id: "property-estimation", title: "Properties and estimation",
          intro: "Where a property number comes from, which source to take it from, whether a set of data is consistent, and what a prediction is worth where nothing was measured.",
          children: [
            { tool: "property-origins", label: "Origins", why: "Measured, correlated and estimated property values" },
            { tool: "property-data-sources", label: "Sources", why: "Where property data come from, their licenses, and a held-out fit." },
            { tool: "property-trust", label: "Consistency", why: "Consistency tests of property records and measured equilibrium data." },
            { tool: "networks-in-thermodynamics", label: "Networks", why: "A neural network built by hand and placed inside the Gibbs-Duhem relation, and one predicted pair judged in mass per cent and kelvin." },
            { tool: "model-fitting", label: "Fitting", why: "One table of numbers fitted to every kind of measurement: the way back, the balance, and the honest test." },
          ],
          seeAlso: [
            { tool: "open-molecular-tools", why: "Open programs that compute properties from molecular structure, with licenses." },
            { tool: "kinetic-theory", why: "Transport properties of a gas from the size and the pull of its molecules, held against reference values." },
          ],
        },
        {
          id: "regression-validation", title: "Regression and validation",
          intro: "What a fitted parameter is worth by least squares, the path from a request to a fitted and tested binary pair with its verdict, and the choice between models by what each asks and gives.",
          children: [
            { tool: "least-squares", label: "Least squares", why: "Fitted parameters" },
            { tool: "sentence-to-decision", label: "Fit and verdict", why: "Fit, held-out test and verdict of a binary pair, run live." },
            { tool: "choosing-a-model", label: "Model choice", why: "What a model asks and what it gives, for one decision: counts, deviations, cost and where each is wrong." },
          ],
          seeAlso: [
            { tool: "logic-and-measurement", why: "What a run proves for any input and what only a measurement gives, before any fit is read." },
            { tool: "sle-pair", why: "NRTL pair fitted to the solubility of a solid." },
            { tool: "database-to-parameters", why: "Regress an NRTL pair on measured bubble points, and grade it." },
            { tool: "salt-mixing", why: "Pitzer mixing parameters θ and ψ from measured NaCl-KCl solubility." },
            { tool: "quality-control", why: "What a sample of a few lots says, and random inputs sent through a model against slopes." },
            { tool: "data-reconciliation", why: "Reconciled plant flows, gross-error tests and priors, from the engine." },
          ],
        },
        {
          id: "equations", title: "Algebraic and differential equations",
          intro: "The linear algebra of the Newton step, and why chemical kinetics is stiff and what the integrators do about it.",
          children: [
            { tool: "linear-algebra-without-pain", label: "Linear algebra", why: "LU factorization, pivoting, conditioning, block structure and definiteness." },
            { tool: "stiff-chemistry", label: "Stiff integration", why: "Stability limits, Jacobians and the cost of stiff integrators in kinetics." },
          ],
          seeAlso: [
            { tool: "element-potential", why: "Newton on element potentials, with live engine logs." },
          ],
        },
        {
          id: "flowsheets", title: "Flowsheets",
          intro: "Closing a recycle loop: where to cut it (tear streams), and the first two rungs of the numerics, relaxation and Wegstein acceleration.",
          children: [
            { tool: "relaxation", label: "Relaxation", why: "Relaxation factor and loop gain of a recycle, with measured engine runs." },
            { tool: "wegstein", label: "Wegstein", why: "Wegstein acceleration of a recycle" },
            { tool: "tear-streams", label: "Tears", why: "Where to cut a recycle" },
          ],
          seeAlso: [
            { tool: "column-convergence", why: "Newton and sweeps inside one unit: a distillation column that converges, and one that stalls." },
            { tool: "limiting-reactant", why: "Fresh-feed and reactor-inlet ratios of a recycle loop; the limiting reactant." },
          ],
        },
        {
          id: "optimisation", title: "Optimization",
          intro: "Constrained optimization from the quadratic program and the quasi-Newton step to the interior-point method, and the optimization of a flowsheet.",
          children: [
            { tool: "active-set-qp", label: "Quadratic program", why: "The working set of a constrained quadratic program, and its multipliers." },
            { tool: "quasi-newton", label: "Quasi-Newton", why: "How an optimizer learns curvature from its steps" },
            { tool: "optimizers", label: "Optimizers", why: "Nelder-Mead, SQP, MADS and Bayesian optimization, and shadow prices." },
            { tool: "minlp", label: "Integer decisions (MINLP)", why: "Whole-number and yes-or-no decisions: why rounding fails, bounds, the search tree, binary variables, and what a run proves." },
            { tool: "global-optimisation", label: "Local optima", why: "A blend with several local optima, two certified answers to one problem, and the bound that closes the gap." },
            { tool: "interior-point", label: "Interior point", why: "Interior-point optimizer" },
          ],
          seeAlso: [
            { tool: "optimal-temperature", why: "One reactor problem under three optimizers, and a rule that shows a wrong answer without knowing the right one." },
          ],
        },
      ],
    },
    {
      id: "reference", title: "Reference shelf",
      line: "Look-up pages only: the heuristics index, the tree of chemistry, the open molecular tools.",
      lookup: true,
      accent: "Property data & parameters",
      children: [
        { tool: "rules-of-thumb", label: "Design heuristics", why: "Design heuristics and the index of the Process Design Heuristics guide." },
        { tool: "tree-of-chemistry", label: "Tree of chemistry", why: "Commodity chemicals as one graph of routes from eleven roots." },
        { tool: "open-molecular-tools", label: "Open molecular tools", why: "Open programs that compute properties from molecular structure, with licenses." },
      ],
    },
  ],
};

export interface TreeIndex {
  /** Every node, in depth-first order, with the path from the root. */
  nodes: { node: TreeNode; path: TreeNode[] }[];
  byId: Map<string, { node: TreeNode; path: TreeNode[] }>;
  /** The node that holds each live tool (tools placed twice keep the first, `duplicates` lists them). */
  homeOf: Map<string, TreeNode>;
  duplicates: string[];
  /** Published chapters under a node, tree order. */
  chaptersUnder: (node: TreeNode) => ChapterRef[];
  published: (node: TreeNode) => boolean;
  /** The families (nodes `familyOf` answers), in tree order. */
  families: TreeFamily[];
  familyOf: (tool: string) => TreeFamily | null;
  entryTool: (nodeId: string | null | undefined) => MethodToolId | null;
}

/** Index a tree against the set of live tools.  Pure; the registry calls it once,
 *  and the tests call it on fixtures of any depth. */
export function indexTree(root: TreeNode, isLive: (tool: string) => boolean): TreeIndex
{
  const nodes: TreeIndex["nodes"] = [];
  const byId = new Map<string, { node: TreeNode; path: TreeNode[] }>();
  const homeOf = new Map<string, TreeNode>();
  const duplicates: string[] = [];
  const walk = (node: TreeNode, path: TreeNode[]): void =>
  {
    const here = [...path, node];
    const rec = { node, path: here };
    nodes.push(rec);
    if (!byId.has(node.id)) byId.set(node.id, rec);
    for (const c of node.children)
    {
      if (isChapterRef(c))
      {
        if (!isLive(c.tool)) continue;
        if (homeOf.has(c.tool)) duplicates.push(c.tool); else homeOf.set(c.tool, node);
      }
      else if (isTreeNode(c)) walk(c, here);
    }
  };
  walk(root, []);

  const under = new Map<TreeNode, ChapterRef[]>();
  const chaptersUnder = (node: TreeNode): ChapterRef[] =>
  {
    const hit = under.get(node);
    if (hit) return hit;
    const out: ChapterRef[] = [];
    for (const c of node.children)
    {
      if (isChapterRef(c)) { if (isLive(c.tool) && homeOf.get(c.tool) === node) out.push(c); }
      else if (isTreeNode(c)) out.push(...chaptersUnder(c));
    }
    under.set(node, out);
    return out;
  };
  const published = (node: TreeNode): boolean => chaptersUnder(node).length > 0;

  /** The node that would hold a tool's chapter bar, before the count of chapters is asked. */
  const rawHolder = (tool: string): TreeNode | null =>
  {
    const home = homeOf.get(tool);
    if (!home) return null;
    const path = byId.get(home.id)?.path ?? [home];
    let holder = home;
    for (let i = path.length - 1; i >= 0; i--)
      if (path[i]!.sequence) { holder = path[i]!; break; }
    if (path.some((n) => n.lookup)) return null;
    return holder;
  };

  /** The holder of a tool's chapter bar, or null (fewer than two chapters of its own, or look-up).
   *  A chapter of a nested node with a bar of its own is not counted for the node above it (C747
   *  P11: a node with one chapter and two nested nodes drew a bar of one). */
  const holderOf = (tool: string): TreeNode | null =>
  {
    const holder = rawHolder(tool);
    if (!holder) return null;
    return chaptersUnder(holder).filter((c) => rawHolder(c.tool) === holder).length >= 2 ? holder : null;
  };

  const familyCache = new Map<TreeNode, TreeFamily>();
  const asFamily = (n: TreeNode): TreeFamily =>
  {
    let f = familyCache.get(n);
    if (!f)
    {
      f = {
        id: n.id, title: n.title, intro: n.intro ?? "",
        //  A chapter belongs to the bar of ITS holder only.  A node that has chapters of its
        //  own AND a nested node with two or more (C704: Electrolyte solutions holds three
        //  chapters and the node "Electrolyte activity models") would otherwise list the
        //  nested chapters in two bars, and a tool must be in at most one family.
        steps: chaptersUnder(n).filter((c) => holderOf(c.tool) === n)
          .map((c) => ({ tool: c.tool, label: c.label, why: c.why })),
      };
      familyCache.set(n, f);
    }
    return f;
  };
  const families: TreeFamily[] = [];
  const seen = new Set<TreeNode>();
  for (const { node } of nodes)
    for (const c of node.children)
      if (isChapterRef(c) && isLive(c.tool))
      {
        const h = holderOf(c.tool);
        if (h && !seen.has(h)) { seen.add(h); families.push(asFamily(h)); }
      }

  return {
    nodes, byId, homeOf, duplicates, chaptersUnder, published, families,
    familyOf: (tool) => { const h = holderOf(tool); return h ? asFamily(h) : null; },
    entryTool: (nodeId) =>
    {
      const rec = nodeId ? byId.get(nodeId) : undefined;
      if (!rec) return null;
      const ch = chaptersUnder(rec.node);
      if (ch.length === 0) return null;
      const e = rec.node.entry;
      return e && ch.some((c) => c.tool === e) ? e : ch[0]!.tool;
    },
  };
}
