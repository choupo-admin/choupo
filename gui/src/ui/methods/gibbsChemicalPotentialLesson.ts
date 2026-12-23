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
  The chapter "Gibbs energy and chemical potential", as DATA (tool id
  `gibbs-chemical-potential`, the last chapter of the trunk of the branch
  "Thermodynamics"; BACKLOG C747, design docs/design/c747-entry-chapters.md
  section 2, P2).

  THE TASK, in one sentence: say why the Gibbs energy is the potential of a
  system held at fixed temperature and pressure, what each component
  contributes to it (the chemical potential), and what equal chemical
  potentials mean, before any model of a mixture is written.

  The chapter founds five concepts the later thermodynamic chapters presuppose:
  the Gibbs energy, the chemical potential, the partial molar property, the
  Gibbs-Duhem relation and the criterion of equilibrium.  It does NOT derive
  the common tangent of a binary: that is the chapter "how-many-phases", which
  it links.  Fugacity keeps its home in the chapter on the liquid mixture until
  the move M2; this chapter marks it.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Three live runs stand under
  it, read by gibbsChemicalPotentialFacts.ts: water on the saturation line at
  450 K (two states of IAPWS-95, props/thermo/refEoS02_water_saturation_phases),
  the element potentials of the water-gas shift (steady/gibbs/
  gibbs01_water_gas_shift) and the liquid-liquid pair of water and 1-butanol
  (props/scan/binary04_tangent_plane_water_nbutanol, the case of
  how-many-phases).  The chemical potential of a component of the mixture is
  the page's declared sum over the engine's element potentials; the engine
  does not print the fugacity of a component of a mixture (BACKLOG C748), and
  a limit says so.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const GIBBS_OPENING = "A system held at constant temperature and pressure, as a vessel open to the atmosphere in a "
  + "thermostatic bath is, does not run down to its lowest energy or to its highest entropy: it settles where one "
  + "combination of the two, the Gibbs energy, is lowest.  Everything that follows about phases in contact, "
  + "reactions and ions rests on that statement and on one derived quantity, the chemical potential, the change of "
  + "the Gibbs energy when one mole of a component is added.  Two phases are in equilibrium when each component has "
  + "the same chemical potential in both; a reaction is in equilibrium when the chemical potentials of the "
  + "products, weighted by the stoichiometry, add up to those of the reactants.  This chapter writes these "
  + "statements once, in general, and reads them on three runs of the engine: one pure fluid on the saturation "
  + "line, one reacting gas at equilibrium and one pair of liquid phases.  The models that give the chemical "
  + "potential of a particular mixture belong to the chapters that follow.";

export const GIBBS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A potential at fixed temperature and pressure",
    defines: [
      { id: "gibbs-energy", name: "Gibbs energy",
        terms: ["Gibbs energy", "Gibbs free energy", "Gibbs function"],
        not: ["excess Gibbs energy", "Gibbs energy of mixing", "mixing Gibbs energy", "standard Gibbs energy",
          "Gibbs energy of formation", "Gibbs energy of reaction", "Gibbs energy of activation"] },
    ],
    body: "The second law says that an isolated system never loses {@entropy|entropy}, and that a system that exchanges heat "
      + "with its surroundings produces entropy whenever it changes spontaneously.  A change at the temperature "
      + "\\(T\\) of a bath and the pressure \\(P\\) of the atmosphere is the common case in a laboratory and in "
      + "a tank, and for it the second law can be written on the system alone.  The Gibbs energy of the system "
      + "is its enthalpy less the product of the temperature and the entropy.  At constant \\(T\\) and "
      + "\\(P\\), with no work other than the work of expansion, the change of the Gibbs energy equals "
      + "\\(-T\\) times the {@entropy-generation|entropy generated}, and the entropy generated cannot be negative; so the Gibbs energy "
      + "of a system under these constraints can only decrease, and it stops decreasing when no spontaneous "
      + "change is left.  That state is the equilibrium state of the system at that \\(T\\) and \\(P\\).",
    formula: String.raw`G = H - T S, \qquad (\mathrm{d}G)_{T,P} = -T\,\delta S_\mathrm{gen} \le 0`,
    derivation: [
      { step: "The entropy balance of the closed system exchanging {@path-quantity|heat} \\(\\delta Q\\) with the bath at \\(T\\): the entropy change is the heat over \\(T\\) plus the entropy generated.",
        eq: String.raw`\mathrm{d}S = \frac{\delta Q}{T} + \delta S_\mathrm{gen}` },
      { step: "The first law at constant pressure with expansion work only: the heat is the change of enthalpy.",
        eq: String.raw`\delta Q = \mathrm{d}H` },
      { step: "Eliminate the heat and form \\(G = H - TS\\) at constant \\(T\\).",
        eq: String.raw`(\mathrm{d}G)_{T,P} = \mathrm{d}H - T\,\mathrm{d}S = -T\,\delta S_\mathrm{gen}` },
    ],
    where: [
      { sym: "G", means: "Gibbs energy of the system.", unit: "J" },
      { sym: "T", means: "Temperature of the bath and of the system.", unit: "K" },
      { sym: "\\delta Q", means: "Heat received by the system from the bath.", unit: "J" },
      { sym: "H", means: "Enthalpy of the system.", unit: "J" },
      { sym: "S", means: "Entropy of the system.", unit: "J/K" },
      { sym: "\\delta S_\\mathrm{gen}", means: "Entropy generated inside the system by a spontaneous change (a path quantity, hence delta).", unit: "J/K" },
    ],
    note: "The entropy generated is the quantity of the entropy balance of the system and its boundary; the "
      + "balance itself is written in the chapter on the thermodynamic system.  The Gibbs energy is the "
      + "potential of the constraint of constant \\(T\\) and \\(P\\) only; at constant volume and temperature the "
      + "corresponding potential is the Helmholtz energy.",
    leadsTo: {
      tool: "thermodynamic-system",
      toolLabel: "The thermodynamic system",
      stepTitle: "Entropy balance of a steady flow device: entropy generation",
      body: "The entropy balance, the entropy generated and the second-law ledger of a unit are written in the "
        + "chapter on the thermodynamic system; this chapter uses the result and does not repeat it.",
    },
  },
  {
    n: 2,
    title: "Open systems: what a mole of a component adds",
    defines: [
      { id: "chemical-potential", name: "Chemical potential",
        terms: ["chemical potential", "chemical potentials"] },
    ],
    body: "The Gibbs energy of a mixture depends on the amount of each component as well as on \\(T\\) and "
      + "\\(P\\).  The chemical potential \\(\\mu_i\\) of component \\(i\\) is the change of the Gibbs "
      + "energy when a small amount of \\(i\\) is added at constant temperature, pressure and amounts of "
      + "the other components, per mole added.  With it the total differential of \\(G\\) has a "
      + "term for every component, and at constant \\(T\\) and \\(P\\) the change of \\(G\\) is the sum of the "
      + "chemical potentials weighted by the amounts that move.  A chemical potential is an intensive quantity "
      + "like a temperature: a component tends to move from where its chemical potential is higher to where it is "
      + "lower, as heat moves from higher to lower temperature, and the movement stops when the two are equal.  "
      + "The engine's Gibbs reactor, which is read in Example 3, finds the composition of a reacting gas that minimises "
      + "\\(G\\) and publishes one potential \\(\\lambda_e\\) for each chemical element \\(e\\); the chemical "
      + "potential of each species is then the sum over its atoms, the page's declared arithmetic on the "
      + "engine's numbers.  The datum of these numbers is the engine's element datum, so the potentials are "
      + "large negative values and only their differences and weighted sums have a meaning.",
    formula: String.raw`\mathrm{d}G = -S\,\mathrm{d}T + V\,\mathrm{d}P + \sum_{i} \mu_i\,\mathrm{d}n_i, \qquad \mu_i = \Bigl(\frac{\partial G}{\partial n_i}\Bigr)_{T,P,n_{j\neq i}}`,
    derivation: [
      { step: "The Gibbs energy is a {@exact-differential|function of state}, of the state variables and of the amounts, \\(G(T,P,n_1,\\ldots,n_{N_c})\\); its total differential at fixed composition is the one of a closed system, \\(-S\\,\\mathrm{d}T + V\\,\\mathrm{d}P\\).",
        eq: String.raw`\mathrm{d}G = \Bigl(\frac{\partial G}{\partial T}\Bigr)_{P,n}\mathrm{d}T + \Bigl(\frac{\partial G}{\partial P}\Bigr)_{T,n}\mathrm{d}P + \sum_i \Bigl(\frac{\partial G}{\partial n_i}\Bigr)_{T,P,n_{j\neq i}}\mathrm{d}n_i` },
      { step: "At the minimum of \\(G\\) under the {@element-balance|element balances} the Gibbs reactor of the engine has one potential \\(\\lambda_e\\) per element, and the species' potential is the sum over the \\(a_{ie}\\) atoms of element \\(e\\) in one molecule of \\(i\\).",
        eq: String.raw`\mu_i = \sum_{e} a_{ie}\,\lambda_e` },
    ],
    where: [
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "P", means: "Pressure.", unit: "Pa" },
      { sym: "V", means: "Volume of the system.", unit: "m3" },
      { sym: "n_1", means: "Amount of component 1, the first of the list.", unit: "mol" },
      { sym: "n", means: "The set of all the amounts, held fixed in a derivative at constant composition.", unit: "mol" },
      { sym: "\\mu_i", means: "Chemical potential of component \\(i\\).", unit: "J/mol" },
      { sym: "n_i", means: "Amount of component \\(i\\).", unit: "mol" },
      { sym: "\\lambda_e", means: "Element potential of element \\(e\\), the engine's result of the Gibbs minimisation.", unit: "J/mol" },
      { sym: "a_{ie}", means: "Number of atoms of element \\(e\\) in one molecule of \\(i\\).", unit: "-" },
    ],
    note: "The chemical potential of a component depends on the temperature, the pressure and the composition of "
      + "the whole mixture, not on the amount of the component alone.",
  },
  {
    n: 3,
    title: "Partial molar properties and the sum over components",
    defines: [
      { id: "partial-molar-property", name: "Partial molar property",
        terms: ["partial molar property", "partial molar properties", "partial molar volume", "partial molar enthalpy",
          "partial molar quantity", "partial molar quantities"] },
    ],
    body: "A partial molar property of component \\(i\\) is the change of an extensive property of the mixture when "
      + "one mole of \\(i\\) is added at constant temperature, pressure and amounts of the others; the "
      + "partial molar volume and the partial molar enthalpy are the common ones.  The chemical potential is "
      + "the partial molar Gibbs energy, the partial molar property that decides the direction of mass transfer.  An extensive "
      + "property is homogeneous of degree one in the amounts: doubling every amount doubles it.  Euler's "
      + "theorem for such a function then gives the sum rule, the Gibbs energy of a mixture as the sum of "
      + "its chemical potentials, each weighted by its amount.  For a pure fluid the sum has one term and the "
      + "chemical potential is the molar Gibbs energy; the Gibbs energy per unit mass of water, which the engine "
      + "prints for a state, is its chemical potential per unit mass.",
    formula: String.raw`G = \sum_{i} n_i\,\mu_i, \qquad \bar{M}_i = \Bigl(\frac{\partial M}{\partial n_i}\Bigr)_{T,P,n_{j\neq i}}`,
    derivation: [
      { step: "At fixed \\(T\\) and \\(P\\) scaling every amount by \\(\\lambda\\) scales \\(G\\) by \\(\\lambda\\); differentiating at \\(\\lambda = 1\\) gives Euler's theorem.",
        eq: String.raw`G(T,P,\lambda n_1,\ldots) = \lambda\,G(T,P,n_1,\ldots) \;\Rightarrow\; G = \sum_i n_i \Bigl(\frac{\partial G}{\partial n_i}\Bigr)_{T,P,n_{j\neq i}}` },
    ],
    where: [
      { sym: "n_1", means: "Amount of component 1, the first of the list.", unit: "mol" },
      { sym: "\\lambda", means: "Factor by which every amount is scaled in the derivation of the sum rule.", unit: "-" },
      { sym: "n_i", means: "Amount of component \\(i\\).", unit: "mol" },
      { sym: "M", means: "Any extensive property of the mixture: volume, enthalpy, entropy, Gibbs energy.", unit: "m3, J or J/K" },
      { sym: "\\bar{M}_i", means: "Partial molar value of \\(M\\) for component \\(i\\); for \\(G\\) it is \\(\\mu_i\\).", unit: "m3/mol, J/mol or J/(mol K)" },
    ],
    note: "A partial molar property of a component is not the property of the pure component: the volume of a "
      + "mole of ethanol dissolved in water is not the molar volume of the pure liquid.  The two coincide for the "
      + "pure fluid; in an ideal mixture the partial molar volume and enthalpy equal the pure-component values "
      + "whatever the molecular size, while the partial molar entropy and Gibbs energy differ from them by "
      + "\\(-R\\ln x_i\\) and \\(RT\\ln x_i\\).",
  },
  {
    n: 4,
    title: "What cannot vary independently",
    defines: [
      { id: "gibbs-duhem", name: "Gibbs-Duhem relation",
        terms: ["Gibbs-Duhem"] },
    ],
    body: "The Gibbs-Duhem relation states that at constant temperature "
      + "and pressure the changes of the chemical potentials of the components of one phase are tied by one "
      + "equation, weighted by the mole fractions.  It is the difference between the sum rule of the previous "
      + "section, differentiated by the product rule, and the total differential of the section on open systems.  A binary has two chemical potentials and one relation, so "
      + "only one of them can be chosen; given the chemical potential of one component as a function of the "
      + "composition, the other follows by integration.  The relation is the test of a set of data or of a model "
      + "of a mixture: an activity of one component that is not matched by the activity of the other fails it.  "
      + "On the engine's activities of the pair water and 1-butanol it holds to the order of the finite "
      + "difference with which the page reads the table, as the example below shows.",
    formula: String.raw`\sum_{i} x_i\,\mathrm{d}\mu_i = 0 \quad (T,P \text{ constant}), \qquad x_1\,\mathrm{d}\ln a_1 + x_2\,\mathrm{d}\ln a_2 = 0`,
    derivation: [
      { step: "Differentiate the sum rule \\(G = \\sum n_i\\mu_i\\) by the product rule.",
        eq: String.raw`\mathrm{d}G = \sum_i \mu_i\,\mathrm{d}n_i + \sum_i n_i\,\mathrm{d}\mu_i` },
      { step: "Compare with the total differential of the section on open systems at fixed \\(T\\) and \\(P\\); the first sums are the same, and the second must vanish.",
        eq: String.raw`\sum_i n_i\,\mathrm{d}\mu_i = 0 \;\Rightarrow\; \sum_i x_i\,\mathrm{d}\mu_i = 0` },
      { step: "For a liquid the chemical potential less its pure-liquid value is \\(RT \\ln a_i\\); in a binary the relation reads as follows.",
        eq: String.raw`x_1\,\mathrm{d}\ln a_1 + x_2\,\mathrm{d}\ln a_2 = 0` },
    ],
    where: [
      { sym: "x_i", means: "Mole fraction of component \\(i\\) in the phase.", unit: "-" },
      { sym: "x_1", means: "Mole fraction of component 1 (a binary).", unit: "-" },
      { sym: "x_2", means: "Mole fraction of component 2 (a binary).", unit: "-" },
      { sym: "a_1", means: "Activity of component 1.", unit: "-" },
      { sym: "a_2", means: "Activity of component 2.", unit: "-" },
      { sym: "n_i", means: "Amount of component \\(i\\).", unit: "mol" },
      { sym: "a_i", means: "Activity of component \\(i\\): \\(\\mu_i\\) less its pure-liquid value is \\(RT\\ln a_i\\).", unit: "-" },
    ],
    note: "The relation holds for the changes of one phase at constant \\(T\\) and \\(P\\); across two phases there "
      + "is no such tie, and the next section is about what ties them.",
  },
  {
    n: 5,
    title: "Equilibrium as the minimum of the Gibbs energy",
    defines: [
      { id: "equilibrium-criterion", name: "Equilibrium criterion",
        terms: ["equilibrium criterion", "criterion of equilibrium", "equilibrium criteria", "criterion for equilibrium",
          "equal chemical potentials", "equality of the chemical potentials"] },
    ],
    body: "At fixed \\(T\\) and \\(P\\) the equilibrium state is the one of lowest Gibbs energy that the "
      + "constraints allow, and at the minimum the change of \\(G\\) for every permitted change is zero.  Two "
      + "permitted changes cover the cases of the later chapters.  In the first, an amount \\(\\mathrm{d}n\\) of "
      + "component \\(i\\) passes from phase \\(\\alpha\\) to phase \\(\\beta\\): the change of \\(G\\) is "
      + "\\((\\mu_i^\\beta - \\mu_i^\\alpha)\\,\\mathrm{d}n\\), which is zero for every sign of \\(\\mathrm{d}n\\) "
      + "only if the two chemical potentials are equal.  The criterion of equilibrium of phases is therefore "
      + "that every component has the same chemical potential in every phase that contains it.  In the second, a "
      + "reaction advances by an amount \\(\\mathrm{d}\\xi\\): the change of \\(G\\) is the sum of the "
      + "chemical potentials weighted by the {@stoichiometric-coefficient|stoichiometric numbers} \\(\\nu_i\\) (negative for a reactant), "
      + "and its vanishing is the criterion of chemical equilibrium.  The examples below read both on the "
      + "engine, in the order of this paragraph.  Water on its {@saturation|saturation line} has two states at the same \\(T\\) and \\(P\\), a liquid and a "
      + "vapour, and their Gibbs energies per unit mass are equal.  The reacting gas of the water-gas shift "
      + "has its species' potentials from the element potentials, and the products' sum equals the "
      + "reactants'.  For a liquid pair the equality is the equality of activities that "
      + "the chapter on the number of phases reads on the common tangent of the Gibbs energy "
      + "of mixing; this chapter does not repeat it.",
    formula: String.raw`\mu_i^{\alpha} = \mu_i^{\beta} \quad (\text{phases}), \qquad \sum_i \nu_i\,\mu_i = 0 \quad (\text{reaction})`,
    derivation: [
      { step: "Transfer \\(\\mathrm{d}n\\) of component \\(i\\) from phase \\(\\alpha\\) to phase \\(\\beta\\) at fixed \\(T\\), \\(P\\) and total amounts of the other components.",
        eq: String.raw`\mathrm{d}G = \mu_i^{\beta}\,\mathrm{d}n - \mu_i^{\alpha}\,\mathrm{d}n` },
      { step: "At the minimum \\(\\mathrm{d}G = 0\\) for either sign of \\(\\mathrm{d}n\\).",
        eq: String.raw`\mu_i^{\alpha} = \mu_i^{\beta}` },
      { step: "A reaction of extent \\(\\xi\\) changes each amount by \\(\\nu_i\\,\\mathrm{d}\\xi\\).",
        eq: String.raw`\mathrm{d}G = \Bigl(\sum_i \nu_i\,\mu_i\Bigr)\mathrm{d}\xi = 0 \;\Rightarrow\; \sum_i \nu_i\,\mu_i = 0` },
    ],
    where: [
      { sym: "\\mu_i^{\\alpha}", means: "Chemical potential of component \\(i\\) in phase \\(\\alpha\\).", unit: "J/mol" },
      { sym: "\\nu_i", means: "Stoichiometric number of species \\(i\\) in the reaction, negative for a reactant.", unit: "-" },
      { sym: "\\xi", means: "Extent of the reaction.", unit: "mol" },
    ],
    note: "A zero change of \\(G\\) is necessary and not sufficient: a stationary point of \\(G\\) can be a maximum or "
      + "a saddle, and a state can be a minimum that is not the lowest one.  Whether a split into phases lowers "
      + "\\(G\\) is the subject of the chapter on the number of phases.",
    leadsTo: {
      tool: "how-many-phases",
      toolLabel: "Phase stability and the tangent plane",
      stepTitle: "Common tangent and the lever rule",
      body: "The common tangent of the Gibbs energy of mixing of a binary liquid is the equality of the chemical "
        + "potentials of both components in two liquids; the chapter on the number of phases draws it on the "
        + "engine's table and tests whether a feed splits.",
    },
  },
  {
    n: 6,
    title: "The chemical potential on a pressure scale and on a composition scale",
    defines: [
      { id: "fugacity", name: "Fugacity",
        terms: ["fugacity", "fugacities"] },
    ],
    body: "The chemical potential is fixed only up to a datum, and a number of the engine is always a "
      + "difference from one.  Two scales make the difference a ratio that can be tabulated.  For a gas "
      + "the fugacity \\(f_i\\) is the pressure of the ideal gas that would have the same "
      + "chemical potential, so that the difference from the ideal-gas state at the same \\(T\\) is \\(RT\\) "
      + "times a logarithm of a ratio of fugacities; the fugacity coefficient \\(\\varphi_i = f_i/(x_i P)\\) is "
      + "its deviation from the ideal gas and is one for an ideal gas.  For a liquid the corresponding ratio is "
      + "the activity, the mole fraction times the {@activity-coefficient|activity coefficient}.  Both scales "
      + "turn the criterion of the previous section into an equation between ratios: equal chemical potentials at the same "
      + "\\(T\\) and the same standard state are equal fugacities, or equal activities.  The example "
      + "below shows the fugacity coefficient of water in the two phases of the saturation line and the "
      + "fugacity, the page's product of the engine's \\(\\varphi\\) and \\(P\\).",
    formula: String.raw`\mu_i - \mu_i^{\circ} = RT \ln \frac{f_i}{f_i^{\circ}}, \qquad f_i = \varphi_i\,x_i\,P, \qquad a_i = x_i\,\gamma_i`,
    where: [
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "P", means: "Pressure.", unit: "Pa" },
      { sym: "x_i", means: "Mole fraction of component \\(i\\) in the phase.", unit: "-" },
      { sym: "f_i", means: "Fugacity of component \\(i\\).", unit: "Pa" },
      { sym: "\\varphi_i", means: "Fugacity coefficient of component \\(i\\) in the phase.", unit: "-" },
      { sym: "\\gamma_i", means: "Activity coefficient of component \\(i\\) in the liquid.", unit: "-" },
      { sym: "a_i", means: "Activity of component \\(i\\).", unit: "-" },
      { sym: "\\mu_i^{\\circ}", means: "Chemical potential of component \\(i\\) in its standard state.", unit: "J/mol" },
    ],
    note: "The definition of the fugacity coefficient is the only equation of this section that the page evaluates, "
      + "once, for a pure fluid where the mole fraction is one; the models of \\(\\varphi_i\\) and \\(\\gamma_i\\) "
      + "of a mixture are the subject of the chapters that follow.",
  },
  {
    n: 7,
    title: "Where the subject divides",
    body: "The criterion of equilibrium is written for phases in contact and for a reaction, and a third case, the "
      + "charged species of a solution, adds the electric potential to the chemical potential.  The table "
      + "names where each case is treated.",
  },
];

/** The divisions, as data: the table of step 7 and a test read the cells. */
export interface GibbsVariant {
  id: string;
  variant: string;
  changes: string;
  /** Chapters that treat it; empty where none does. */
  chapters: readonly import("./registry.js").MethodToolId[];
  /** Chapters named by tool id that may not be live yet: a link once the registry says live (C774). */
  pending?: readonly { id: string; title: string }[];
  where: string;
}

export const GIBBS_VARIANTS: readonly GibbsVariant[] = [
  { id: "liquid-pair", variant: "Two liquids of one binary",
    changes: "The criterion is the equality of the activities of each component in the two liquids: the common "
      + "tangent of the Gibbs energy of mixing.",
    chapters: ["how-many-phases"], where: "" },
  { id: "vapour-liquid", variant: "A liquid mixture and its vapour",
    changes: "The criterion is the equality of the fugacity of each component in the two phases, with the "
      + "activity coefficient of the liquid and the fugacity coefficient of the vapour.",
    chapters: ["mixture-equilibrium"], where: "" },
  { id: "reaction", variant: "A reacting mixture",
    changes: "The criterion is the vanishing of the stoichiometric sum of the chemical potentials, read by the "
      + "engine through the element potentials of the Gibbs minimisation.",
    chapters: ["approach-to-equilibrium", "element-potential"], where: "" },
  { id: "phases-contact", variant: "Phases in contact: the phase rule, bubble and dew points",
    changes: "The same criterion applied to a vapour and a liquid, with the count of intensive variables that "
      + "remain free.",
    chapters: [], pending: [{ id: "phases-in-contact", title: "the entry chapter on phases in contact" }],
    where: "" },
  { id: "ions", variant: "Charged species in solution",
    changes: "The electric potential adds to the chemical potential of an ion; the neutral combinations of "
      + "ions have a chemical potential of their own.",
    chapters: [], pending: [{ id: "ionic-solutions", title: "the entry chapter on ionic solutions" }],
    where: "" },
];

export const GIBBS_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "no-mixture-fugacity",
    title: "The engine does not print the fugacity of a component of a mixture",
    body: "The fugacity and the fugacity coefficient are printed here for a pure fluid, from the state of the "
      + "{@equation-of-state|equation of state}.  The report of the flash does not publish the fugacity of each component in "
      + "each phase of a mixture, nor does the property point, so the equality of fugacities "
      + "is shown for water on its saturation line and for the equal activities of the liquid pair, "
      + "not for a vapour-liquid mixture.",
  },
  {
    id: "element-datum",
    title: "The chemical potentials of the reacting gas carry the engine's element datum",
    body: "The element potentials of the Gibbs reactor are relative to the datum of the elements in their "
      + "reference state; the chemical potentials the page sums from them are on that datum and are large "
      + "negative numbers.  Only differences and the stoichiometric sum are comparable between species.  The "
      + "engine does not print the chemical potential of a species of a mixture, so the page does not claim "
      + "the value is the engine's.",
  },
  {
    id: "ideal-gas-reactor",
    title: "The reacting gas is ideal",
    body: "The water-gas shift of the example is run at 1 bar with an ideal-gas fugacity model, so the chemical "
      + "potentials are those of an ideal-gas mixture.  A non-ideal gas or liquid would add the fugacity "
      + "coefficient to each potential.",
  },
  {
    id: "stable-not-lowest",
    title: "A vanishing change of G is necessary, not sufficient",
    body: "Equal chemical potentials hold at every stationary point of \\(G\\), including the one a feed "
      + "that does not split sits on, and at saddles.  That the state is the lowest is a separate check, "
      + "made by the chapter on the number of phases and by the engine's stability test.",
  },
  {
    id: "no-measurement",
    title: "No measurement of a chemical potential",
    body: "The examples are the engine's equations and the engine's numbers; no chemical potential of a mixture "
      + "was measured for this chapter.  The pure-water values come from the IAPWS-95 formulation, whose own "
      + "agreement with measurement is the subject of its source.",
  },
];

// ---- the problems: new states, the worked solution apart from the statement ----

export const GIBBS_PROBLEM = {
  /** problem 1: a binary of known chemical potentials, J/mol and mol */
  mix: { mu1: -1200, mu2: -800, n1: 2, n2: 3, dn: 0.01 },
  /** problem 2: a binary liquid with ln gamma_1 = A x_2^2, at x_1 */
  margules: { A: 1.2, x1: 0.3 },
  /** problem 3: a component in two phases, J/mol, and the amount moved, mol */
  transfer: { muAlpha: -2500, muBeta: -2300, dn: 0.1 },
} as const;

export interface GibbsProblem { n: number; title: string; statement: string }

const P = GIBBS_PROBLEM;
export const GIBBS_PROBLEMS: readonly GibbsProblem[] = [
  {
    n: 1, title: "The Gibbs energy of a binary and what a little more of one component does",
    statement: `A binary mixture at fixed T and P holds ${P.mix.n1} mol of component 1, with a chemical potential of `
      + `${P.mix.mu1} J/mol, and ${P.mix.n2} mol of component 2, with ${P.mix.mu2} J/mol.  Calculate the Gibbs energy of the `
      + `mixture on the datum of these potentials, and the change of the Gibbs energy when ${P.mix.dn} mol of component 2 is `
      + "added (the potentials may be taken as constant for so small an amount).",
  },
  {
    n: 2, title: "The second component from the first",
    statement: `A binary liquid at fixed T and P has ln gamma_1 = ${P.margules.A} x_2^2 over the whole composition range.  `
      + `Use the Gibbs-Duhem relation to find ln gamma_2 at x_1 = ${P.margules.x1}, taking gamma_2 = 1 for pure component 2.`,
  },
  {
    n: 3, title: "Which way a component moves",
    statement: `A component has a chemical potential of ${P.transfer.muAlpha} J/mol in phase alpha and ${P.transfer.muBeta} J/mol in `
      + `phase beta at the same T and P.  State which way it moves and calculate the change of the Gibbs energy when `
      + `${P.transfer.dn} mol has moved, the potentials held constant.`,
  },
];
