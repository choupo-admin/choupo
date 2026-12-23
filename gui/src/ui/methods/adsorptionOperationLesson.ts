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
  Adsorption as an operation, the chapter, as DATA (tool id
  `adsorption-operation`, the FIRST chapter of the Adsorption family;
  BACKLOG C674, the review finding of 2026-12-12).

  WHY THIS IS THE DOOR.  The family opened on the isotherm of one solute in
  a liquid and on a regression: a piece of one method.  This chapter starts
  at the SYSTEM -- a fluid with a solute, a porous solid, a boundary -- and
  names what every later chapter takes for granted: capacity (the isotherm,
  and the kinds of it), several solutes, the two ways of making the contact
  (a stirred tank and a fixed bed), the rate, gas against liquid, and why a
  bed works in cycles with a regeneration.

  THE FORM IS A HANDBOOK CHAPTER (lessonDocument.tsx, `form: "handbook"`).
  No result number of the engine is typed here: the two worked examples are
  engine runs (adsorptionOperationFacts.ts).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const ADSOP_OPENING = "Adsorption is an operation in which a solute leaves a fluid, a gas or a liquid, and "
  + "stays on the surface of a porous solid.  The system is three things: the fluid with its solute at a "
  + "concentration \\(c\\), the solid with the amount \\(q\\) it holds per unit mass, and the boundary that "
  + "encloses both.  The solute lost by the fluid is the solute gained by the solid, and that balance holds for "
  + "every equipment.  Three things then decide what the equipment can do.  The capacity is the isotherm, "
  + "\\(q^{*}(c)\\), the loading the solid reaches in equilibrium with the fluid.  The selectivity is how the "
  + "capacity for one solute compares with that for another.  The rate is how quickly the loading approaches "
  + "the isotherm.  In a stirred tank the fluid and the solid come to equilibrium together and the balance is a "
  + "straight line that meets the isotherm.  In a fixed bed the fluid passes the solid once and the solute "
  + "advances as a front; the bed holds until the front reaches its end.  Because the solid fills, the "
  + "operation is never at steady state: the bed is loaded, then regenerated, and the process is the cycle.";

export const ADSOP_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The system and the solute balance",
    body: "A fluid carries a solute at the concentration \\(c\\), in mol/m\\(^3\\) or kg/m\\(^3\\).  A solid "
      + "of mass \\(m\\), a porous material with an internal surface of hundreds of square metres per gram, "
      + "holds the solute at the loading \\(q\\), in mol/kg or kg/kg of adsorbent.  The boundary encloses the "
      + "fluid and the solid.  The solute is neither made nor destroyed, so what the fluid loses the solid "
      + "gains.  For a closed vessel, the first form below, the fluid volume is \\(V\\), the initial state has "
      + "the subscript 0 and the final one carries no subscript.  For a stream passing through a bed the same "
      + "statement is written per unit time, with the flow of fluid in place of the volume, and the "
      + "accumulation in the solid is the rate of change of its loading.  The balance carries no property of "
      + "the substances; the property that closes it is the isotherm of the next section.",
    formula: String.raw`m\,(q - q_{0}) = V\,(c_{0} - c)`,
    where: [
      { sym: "m", means: "Mass of adsorbent.", unit: "kg" },
      { sym: "q", means: "Loading of the adsorbent at the end: solute held per mass of adsorbent.", unit: "mol/kg" },
      { sym: "q_{0}", means: "Loading of the adsorbent at the start.", unit: "mol/kg" },
      { sym: "V", means: "Volume of the fluid in the vessel.", unit: "m3" },
      { sym: "c_{0}", means: "Concentration of the solute in the fluid at the start.", unit: "mol/m3" },
      { sym: "c", means: "Concentration of the solute in the fluid at the end.", unit: "mol/m3" },
    ],
    note: "Where the fluid is a gas and the vessel holds a given amount of gas, the same balance is written on "
      + "the amount of solute in the gas, \\(n_{0} - n\\), in place of \\(V (c_{0} - c)\\).",
  },
  {
    n: 2,
    title: "Capacity: the isotherm",
    defines: [
      { id: "adsorption-isotherm", name: "Adsorption isotherm", terms: ["adsorption isotherm", "adsorption isotherms"] },
    ],
    body: "At a given temperature the loading that the solid reaches when the fluid beside it has the "
      + "concentration \\(c\\) is a property of the pair of solute and solid, the adsorption isotherm "
      + "\\(q^{*}(c)\\).  It is measured, not derived: the same solid has a different isotherm for each solute and "
      + "each temperature, and a gas is described in {@partial-pressure|partial pressure} \\(p\\) where a liquid is described in "
      + "concentration.  The slope of the isotherm at low concentration says how strongly the solute is held, and "
      + "its height at high concentration is the saturation capacity of the solid.  The isotherm is the "
      + "equilibrium line of this operation: it plays the role that the equilibrium line plays in "
      + "absorption.  What the equipment can do is read from where its balance meets the isotherm.",
    formula: String.raw`q^{*} = f(c,\,T)`,
    where: [
      { sym: "q^{*}", means: "Loading in equilibrium with the fluid.", unit: "mol/kg" },
      { sym: "f", means: "The isotherm: a function of the pair of solute and solid, measured.", unit: "mol/kg" },
      { sym: "c", means: "Concentration of the solute in the fluid.", unit: "mol/m3" },
      { sym: "T", means: "Temperature.", unit: "K" },
    ],
    note: "The loading falls with temperature for physical adsorption, which is why heating regenerates a bed; "
      + "the section on regeneration returns to it.",
  },
  {
    n: 3,
    title: "The kinds of isotherm",
    body: "Seven forms cover most of the data a design meets, and they differ in what they do at the two ends of "
      + "the range.  The linear form, Henry's law, is the low-concentration limit of the Langmuir, the BET and the Toth forms.  "
      + "{@langmuir-isotherm|Langmuir}'s form saturates at a capacity \\(q_\\mathrm{max}\\) and applies to a uniform surface with one "
      + "layer.  Freundlich's form is a power law with no saturation, used over a middle range of "
      + "concentration, and especially for liquids.  The BET form describes several layers on a surface and is "
      + "the basis of the measurement of surface area from nitrogen.  The Sips form joins "
      + "Langmuir's and Freundlich's, and the Toth form modifies Langmuir's; both saturate and describe "
      + "a surface that is not uniform.  The Dubinin forms (the "
      + "Radushkevich and the Astakhov) describe the filling of micropores by a volume rather than by layers "
      + "and apply to activated carbons and to some zeolites.  The figure lists each with its form and when "
      + "it is used.  Only Henry's and Langmuir's forms are read by the engine's adsorbent records; the others "
      + "belong to the regression and to the design that takes its isotherm from a paper.",
    formula: String.raw`q^{*} = \frac{q_\mathrm{max}\,K\,c}{1 + K\,c}`,
    where: [
      { sym: "q^{*}", means: "Loading in equilibrium with the fluid (Langmuir).", unit: "mol/kg" },
      { sym: "q_\\mathrm{max}", means: "Saturation loading of the solid.", unit: "mol/kg" },
      { sym: "K", means: "Affinity of the solute for the solid; it falls as the temperature rises.", unit: "m3/mol" },
      { sym: "c", means: "Concentration of the solute in the fluid.", unit: "mol/m3" },
    ],
    note: "For a gas the concentration is replaced by the partial pressure and \\(K\\) is in the inverse of "
      + "the pressure unit.  At \\(K c \\ll 1\\) the Langmuir form is the linear one, \\(q^{*} = q_\\mathrm{max} K c\\).",
  },
  {
    n: 4,
    title: "Several solutes: competition and selectivity",
    body: "When two or more solutes share the surface they compete for it, and the loading of each is less than "
      + "it would be alone.  The extended Langmuir form is the simplest statement of the competition: every "
      + "solute shares one denominator, so a strongly held solute lowers the loading of the others.  The "
      + "selectivity of the solid for one solute against another is the ratio of their loadings over the ratio "
      + "of their concentrations; in the extended Langmuir form with one saturation loading it is the ratio of "
      + "their affinities.  The competition is also the cause of displacement.  A bed loaded with a weakly "
      + "held solute, when it meets a fluid that carries a strongly held one, gives up the first as the second "
      + "takes its place, and the weak solute leaves the bed at a concentration above that of the feed for a "
      + "time (the roll-up).  Displacement is how a heavier species is used to remove a lighter one, and "
      + "elution uses the same effect with a weakly held species.",
    formula: String.raw`q_{i}^{*} = \frac{q_{\mathrm{max},i}\,K_{i}\,c_{i}}{1 + \sum_{j} K_{j}\,c_{j}}, \qquad \alpha_{ij} = \frac{q_{i}/c_{i}}{q_{j}/c_{j}}`,
    where: [
      { sym: "q_{i}^{*}", means: "Loading of solute i in equilibrium with the mixture.", unit: "mol/kg" },
      { sym: "q_{\\mathrm{max},i}", means: "Saturation loading of solute i.", unit: "mol/kg" },
      { sym: "K_{i}", means: "Affinity of solute i.", unit: "m3/mol" },
      { sym: "c_{i}", means: "Concentration of solute i in the fluid.", unit: "mol/m3" },
      { sym: "K_{j}", means: "Affinity of solute j, of every solute of the mixture in the sum.", unit: "m3/mol" },
      { sym: "c_{j}", means: "Concentration of solute j in the fluid.", unit: "mol/m3" },
      { sym: "q_{j}", means: "Loading of solute j in equilibrium with the mixture.", unit: "mol/kg" },
      { sym: "\\alpha_{ij}", means: "Selectivity of the solid for solute i against solute j.", unit: "-" },
    ],
    note: "The extended Langmuir form requires each solute to follow Langmuir's law alone and the saturation "
      + "loadings to be near one another; where they are not, the form is not thermodynamically "
      + "consistent and the adsorbed-solution theory is used instead.",
  },
  {
    n: 5,
    title: "The stirred tank: the operating line and the isotherm",
    body: "A stirred tank, or any closed contact of a fluid with a solid, is the system of the first section "
      + "with the loading as the unknown.  Solved for the loading of the solid, the balance is a straight line "
      + "in the plane of \\(c\\) and \\(q\\), of slope \\(-V/m\\) and passing through the initial state.  It is "
      + "the {@operating-line|operating line} of the contact.  The isotherm is the second line.  The contact ends where they "
      + "cross: the fluid left over and the solid left with it are in equilibrium and the balance holds.  More "
      + "solid, a larger \\(m\\), lowers the slope of the line and the fluid ends at a lower concentration; "
      + "the dose that brings a fluid to a given concentration is read at the point of the isotherm that "
      + "has that concentration.  Where the contact is repeated with fresh solid, in stages, or in "
      + "counter-current, the lines are drawn for each stage.  The example below is an engine run of the "
      + "closed vessel: a gas of one solute over a bed of solid, the line and the isotherm and where they "
      + "meet.",
    formula: String.raw`q = q_{0} + \frac{V}{m}\,(c_{0} - c), \qquad q = q^{*}(c)`,
    where: [
      { sym: "q", means: "Loading of the adsorbent.", unit: "mol/kg" },
      { sym: "q_{0}", means: "Loading of the adsorbent at the start.", unit: "mol/kg" },
      { sym: "V", means: "Volume of the fluid.", unit: "m3" },
      { sym: "m", means: "Mass of adsorbent.", unit: "kg" },
      { sym: "c_{0}", means: "Initial concentration in the fluid.", unit: "mol/m3" },
      { sym: "c", means: "Concentration in the fluid.", unit: "mol/m3" },
    ],
    note: "The line is the balance of the first section, and the intersection gives the end of the contact, "
      + "the equilibrium, and not the time it takes to reach it: the time depends on the rate of the section "
      + "Rates.",
    leadsTo: {
      tool: "batch-adsorption",
      toolLabel: "Batch",
      stepTitle: "Adsorbent dose for a specified removal",
      body: "The chapter Batch takes the line and the isotherm of the stirred tank to the dose, the number of "
        + "stages and the time of uptake.",
    },
  },
  {
    n: 6,
    title: "The fixed bed: the front and the stoichiometric time",
    defines: [
      { id: "stoichiometric-time", name: "Stoichiometric time", terms: ["stoichiometric time"] },
    ],
    body: "In a bed the fluid passes through the solid and meets, at each height, solid that it has not yet "
      + "reached.  The solute leaves the fluid in the first part of the bed, the first layers fill up, and the "
      + "zone in which the solid takes up the solute moves along the bed as a front.  The fluid leaving the "
      + "bed is free of the solute until the front arrives at the outlet, the breakthrough, and after "
      + "it the concentration at the outlet rises to that of the feed.  A sharp front, with no resistance to "
      + "mass transfer and no dispersion, reaches the outlet at the stoichiometric time, at which the bed is "
      + "filled to the isotherm at the feed concentration.  The time follows from the balance of the first "
      + "section on the whole bed: what enters in the time \\(t_\\mathrm{st}\\) equals what the solid holds at "
      + "the end plus what the voids hold.  A real front has a width, and the concentration at the outlet "
      + "reaches a small value at a time \\(t_\\mathrm{b}\\) before \\(t_\\mathrm{st}\\); the ratio "
      + "\\(t_\\mathrm{b}/t_\\mathrm{st}\\) is the fraction of the bed used at breakthrough, and the rest, "
      + "the length of unused bed, is what the width of the front costs.",
    formula: String.raw`t_\mathrm{st} = \frac{L}{u}\left(\varepsilon + \frac{\rho_\mathrm{b}\,q^{*}}{c_\mathrm{f}}\right), \qquad L_\mathrm{UB} = L\,\bigl(1 - t_\mathrm{b}/t_\mathrm{st}\bigr)`,
    derivation: [
      { step: "A feed of concentration \\(c_\\mathrm{f}\\) enters at the superficial velocity \\(u\\) through the "
        + "area \\(A\\).  In the time \\(t_\\mathrm{st}\\) it brings this amount of solute.",
        eq: String.raw`n_\mathrm{in} = u\,A\,c_\mathrm{f}\,t_\mathrm{st}` },
      { step: "At the end of that time the whole bed, of volume \\(A L\\), is at the feed concentration: the solid "
        + "holds \\(q^{*}\\) per kg of its bulk density \\(\\rho_\\mathrm{b}\\), and the interparticle voids, of "
        + "fraction \\(\\varepsilon\\), hold the fluid.",
        eq: String.raw`n_\mathrm{bed} = A\,L\,\bigl(\rho_\mathrm{b}\,q^{*} + \varepsilon\,c_\mathrm{f}\bigr)` },
      { step: "Setting the two equal and solving for the time gives the stoichiometric time.",
        eq: String.raw`t_\mathrm{st} = \frac{L}{u}\left(\varepsilon + \frac{\rho_\mathrm{b}\,q^{*}}{c_\mathrm{f}}\right)` },
    ],
    where: [
      { sym: "t_\\mathrm{st}", means: "Stoichiometric time: arrival of an ideally sharp front at the outlet.", unit: "s" },
      { sym: "L", means: "Length of the bed.", unit: "m" },
      { sym: "u", means: "Superficial velocity of the fluid in the empty bed.", unit: "m/s" },
      { sym: "\\varepsilon", means: "Interparticle void fraction of the bed.", unit: "-" },
      { sym: "\\rho_\\mathrm{b}", means: "Bulk density of the packed bed, mass of adsorbent per bed volume.", unit: "kg/m3" },
      { sym: "q^{*}", means: "Loading in equilibrium with the feed.", unit: "mol/kg" },
      { sym: "c_\\mathrm{f}", means: "Concentration of the solute in the feed.", unit: "mol/m3" },
      { sym: "L_\\mathrm{UB}", means: "Length of unused bed at breakthrough.", unit: "m" },
      { sym: "t_\\mathrm{b}", means: "Breakthrough time, at which the outlet reaches a stated fraction of the feed.", unit: "s" },
      { sym: "n_{\\mathrm{in}}", means: "Solute brought by the feed in the time t_st.", unit: "mol" },
      { sym: "A", means: "Cross-section of the bed.", unit: "m2" },
      { sym: "n_{\\mathrm{bed}}", means: "Solute held by the solid and by the fluid of the voids at the end of that time.", unit: "mol" },
    ],
    note: "The bracket is the retention factor of the solute in the bed: the superficial velocity of the fluid "
      + "divided by the velocity of the front.  A solute held weakly has a small retention factor and "
      + "leaves early.  The shape of the front, and the scale-up of a laboratory bed to the plant, are the "
      + "subject of the chapters Bed and Scale-up.",
    leadsTo: {
      tool: "breakthrough",
      toolLabel: "Bed",
      stepTitle: "Breakthrough curve",
      body: "The chapter Bed draws the curve of the outlet against time and the mass-transfer zone, "
        + "and the chapter Scale-up takes the length of unused bed to the plant.",
    },
  },
  {
    n: 7,
    title: "Rates: resistances in series",
    body: "The loading does not reach the isotherm at once.  The solute crosses, in series, the film of fluid "
      + "around the particle, the macropores of the particle, and, in a zeolite or a carbon, the micropores of "
      + "the crystal.  The resistances add.  The linear {@driving-force|driving-force} model collects them in one rate "
      + "coefficient, \\(k_\\mathrm{LDF}\\), with which the loading follows the isotherm; each resistance has a "
      + "share of the total and the largest decides the width of the front.  A small particle shortens the "
      + "path in the macropores and the film, so a bed of large particles has a wider front than a bed "
      + "of fine ones; the price of the fine ones is a larger pressure drop.  The numbers below are the "
      + "engine's, and say which resistance holds the front of the example.",
    formula: String.raw`\frac{\partial q}{\partial t} = k_\mathrm{LDF}\,(q^{*} - q), \qquad \frac{1}{k_\mathrm{LDF}} = \frac{1}{k_\mathrm{film}} + \frac{1}{k_\mathrm{macro}} + \frac{1}{k_\mathrm{micro}}`,
    where: [
      { sym: "q", means: "Mean loading of the particle.", unit: "mol/kg" },
      { sym: "t", means: "Time.", unit: "s" },
      { sym: "k_\\mathrm{LDF}", means: "{@linear-driving-force|Linear driving-force} coefficient.", unit: "1/s" },
      { sym: "q^{*}", means: "Loading in equilibrium with the fluid at the particle.", unit: "mol/kg" },
      { sym: "k_\\mathrm{film}", means: "Coefficient of the film resistance, expressed as a rate of loading.", unit: "1/s" },
      { sym: "k_\\mathrm{macro}", means: "Coefficient of the macropore resistance.", unit: "1/s" },
      { sym: "k_\\mathrm{micro}", means: "Coefficient of the micropore (crystal) resistance.", unit: "1/s" },
    ],
    note: "The sum of resistances is the series estimate of Glueckauf and Ruthven for a spherical particle; "
      + "the coefficients of the engine's series estimate are computed from the particle's properties and "
      + "the page reads only the totals and the shares.",
  },
  {
    n: 8,
    title: "Gas and liquid side by side",
    body: "The balances of the sections above hold for a gas and for a liquid.  What changes is the way the "
      + "fluid is described and what the fluid does to the equipment.  A gas has its solute in a partial "
      + "pressure, or in a concentration that follows from it and from the temperature; the concentration "
      + "changes with the pressure along the bed, and with the temperature of the bed.  A gas is "
      + "light, so the fluid in the voids is a small part of the balance, and the pressure drop across the bed "
      + "limits the velocity.  A liquid has its solute in a concentration, is dense and nearly "
      + "incompressible, and its voids hold a large part of the solute in the balance; its flow is slow, "
      + "the pores fill with liquid and the diffusion in the pores is slower than in a gas.  The heat of "
      + "adsorption warms a bed in which the fluid is a gas and the bed leaves its isothermal state; in a liquid "
      + "the liquid's heat capacity absorbs it.  The figure sets the two side by side.",
  },
  {
    n: 9,
    title: "Regeneration and the cycle",
    defines: [
      { id: "working-capacity", name: "Working capacity", terms: ["working capacity"] },
    ],
    body: "A solid that has taken up solute up to its capacity takes up no more: a bed is not an equipment "
      + "at {@steady-state|steady state} but one that fills.  To go on, the solid is given its capacity back, the "
      + "regeneration, which is done by lowering the loading in equilibrium: by raising the temperature "
      + "(temperature swing), by lowering the pressure (pressure swing), by passing a fluid in which the "
      + "solute is more soluble (elution), or by passing a species held more strongly (displacement).  The "
      + "capacity that a cycle uses is not the saturation capacity but the working capacity, the difference "
      + "between the loading at the end of the adsorption step and at the end of the regeneration.  The bed "
      + "works in a cycle of adsorption and regeneration, and in a plant two or more beds are in different "
      + "steps, so that the feed meets a bed that is adsorbing at all times.  The time on the feed is "
      + "limited by the working capacity and the flow of solute, to a {@initial-estimate|first estimate} the product below, "
      + "with the voids neglected.",
    formula: String.raw`\Delta q = q^{*}_\mathrm{ads} - q^{*}_\mathrm{reg}, \qquad t_\mathrm{feed} \approx \frac{L\,\rho_\mathrm{b}\,\Delta q}{u\,c_\mathrm{f}}`,
    where: [
      { sym: "\\Delta q", means: "Working capacity of the cycle.", unit: "mol/kg" },
      { sym: "q^{*}_\\mathrm{ads}", means: "Loading in equilibrium with the feed at the conditions of adsorption.", unit: "mol/kg" },
      { sym: "q^{*}_\\mathrm{reg}", means: "Loading in equilibrium with the regeneration fluid at the conditions of regeneration.", unit: "mol/kg" },
      { sym: "t_\\mathrm{feed}", means: "Time on the feed before the front reaches the outlet.", unit: "s" },
      { sym: "L", means: "Length of the bed.", unit: "m" },
      { sym: "\\rho_\\mathrm{b}", means: "Bulk density of the bed.", unit: "kg/m3" },
      { sym: "u", means: "Superficial velocity of the feed.", unit: "m/s" },
      { sym: "c_\\mathrm{f}", means: "Concentration of the solute in the feed.", unit: "mol/m3" },
    ],
    note: "The solid does not return to zero loading, and the bed does not start each cycle where the first "
      + "one started; the engine's cycle cases run to the cyclic steady state and report it.",
  },
  {
    n: 10,
    title: "The map of the family",
    body: "The chapters of the family take the sections above one at a time, each with its own tool.  The "
      + "figure lists the question each answers.  The isotherm chapter fits a curve to laboratory points; "
      + "the Batch chapter sizes a stirred tank; the Bed chapter draws the front; the Scale-up chapter takes "
      + "a laboratory bed to the plant by the length of unused bed; the chromatography chapter treats the "
      + "bed that is fed in pulses; and the Selection chapter compares the classes of adsorbent.",
  },
];

export const ADSOP_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "teaching-isotherms",
    title: "The isotherms of the examples are teaching records",
    body: "Both worked examples use isotherm records that are declared as sample data in their cases: the "
      + "closed vessel a linear record for a fictitious sorbent, the bed a Langmuir record of quality "
      + "teaching-only.  They show how the balances behave and are not measurements of a real sample.",
  },
  {
    id: "stoichiometric-check",
    title: "The check of the stoichiometric time",
    body: "The page evaluates the stoichiometric time with the loading the engine reports at the end of the "
      + "run, while the engine takes the loading in equilibrium with the feed at the feed state.  The two "
      + "differ by a small amount that the page does not separate; a bed with a pressure drop holds a "
      + "slightly higher loading at its inlet than at the feed state.",
  },
  {
    id: "isotherm-forms",
    title: "The figure of isotherm forms",
    body: "The figure gives the form of each isotherm and where it is used, as a textbook gives them.  The "
      + "primary papers of Langmuir, Freundlich, Brunauer, Emmett and Teller, and Sips were checked against their records; the forms of Toth and of Dubinin and Radushkevich are cited through Ruthven's book, verified as an edition only.",
  },
  {
    id: "isothermal-single-bed",
    title: "Isothermal bed, one dimension",
    body: "The fixed-bed example is isothermal by declaration and one-dimensional: the heat of adsorption, "
      + "the radial profile and the wall are not in it.  The regeneration cases of the engine "
      + "carry the thermal bed.",
  },
];

// ---- the problems: new states, the worked solution apart from the statement ----

export const ADSOP_PROBLEM = {
  /** problem 1: liquid in a stirred tank, linear isotherm q = K c */
  V: 2.0, c0: 0.50, cEnd: 0.05, K: 30,
  /** problem 2: gas through a fixed bed */
  L: 1.2, u: 0.04, eps: 0.38, rhoB: 700, qStar: 2.0, cFeed: 4.0,
  /** problem 3: the breakthrough fraction of problem 2's bed */
  tbOverTst: 0.85,
  /** problem 4: a swing cycle */
  qAds: 2.0, qReg: 0.5,
} as const;

export interface AdsopProblem { n: number; title: string; statement: string }

const B = ADSOP_PROBLEM;
export const ADSOP_PROBLEMS: readonly AdsopProblem[] = [
  {
    n: 1, title: "Dose of adsorbent for a liquid",
    statement: `A batch of ${B.V} m3 of a liquid holds a solute at ${B.c0} mol/m3.  A powder takes it up with the `
      + `linear isotherm q = K c, K = ${B.K} m3/kg.  The powder is fresh.  Calculate the mass of powder that `
      + `brings the liquid to ${B.cEnd} mol/m3 in one contact, and the loading of the powder at the end.`,
  },
  {
    n: 2, title: "Stoichiometric time of a bed",
    statement: `A gas holding ${B.cFeed} mol/m3 of a solute passes through a bed of ${B.L} m, at the `
      + `superficial velocity ${B.u} m/s.  The void fraction is ${B.eps}, the bulk density ${B.rhoB} kg/m3 and the `
      + `loading in equilibrium with the feed ${B.qStar} mol/kg.  Calculate the retention factor and the `
      + "stoichiometric time, and the fraction of the stoichiometric time that the voids account for.",
  },
  {
    n: 3, title: "Length of unused bed",
    statement: `The bed of Problem 2 breaks through at ${B.tbOverTst} of its stoichiometric time.  Calculate the `
      + "fraction of the bed's capacity used at breakthrough and the length of unused bed, and the length of a "
      + "bed with the same front that would last the stoichiometric time of Problem 2 at breakthrough.",
  },
  {
    n: 4, title: "Working capacity of a swing cycle",
    statement: `The bed of Problem 2 is regenerated so that it returns to ${B.qReg} mol/kg instead of zero, the `
      + `loading at the end of the adsorption step being ${B.qAds} mol/kg.  Calculate the working capacity, `
      + "the time on the feed with the voids neglected, and compare it with the time of Problem 2 in which "
      + "the bed starts clean.",
  },
];
