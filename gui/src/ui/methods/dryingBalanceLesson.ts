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
  Moisture and heat balances of a dryer, the chapter, as DATA (tool id
  `drying-balance`, the FIRST chapter of the Drying family; BACKLOG C674
  point 3, the owner's correction of 2026-12-10).

  THE TASK, in one sentence: given a wet solid and the dryness wanted, state
  the water to remove and the heat it takes, then choose how the heat reaches
  the solid and where the vapour goes -- before any chart.

  WHY THIS IS THE DOOR.  The family opened on Psychrometrics, a gas-side
  chart: no solid, no balance, and of use only where the vapour leaves in a
  carrier gas.  A dryer under vacuum needs no such chart.  This chapter
  starts at the solid and classifies a dryer by two independent choices (the
  heat supply and the vapour destination); the chart becomes the branch of
  one of the three destinations.

  THE FORM IS A HANDBOOK CHAPTER (lessonDocument.tsx, `form: "handbook"`):
  each step is one section, titled by its quantity.  The problems are open
  problems on new states with the worked solution apart from the statement
  (the owner's criterion); the chapter carries no multiple-choice quiz.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  The convective route of the
  worked example is a live run of steady/drying/solidDryer01_sugar, read by
  dryingBalanceFacts.ts; the contact route under vacuum is the page's own
  balance on declared constants, and the page says that the engine has
  neither unit (C664 registers the request).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

/** The opening paragraph: the chapter's summary. */
export const BALANCE_OPENING = "Drying removes a liquid, usually water, from a wet solid by evaporating it.  "
  + "Two numbers describe the duty before any equipment is chosen: the water to remove, which follows from "
  + "the flow of dry solid and its moisture content on the dry basis \\(X\\) at the inlet and at the outlet, "
  + "and the heat the evaporation takes, which is close to the latent heat of that water at the temperature "
  + "at which it evaporates.  A dryer is then fixed by two independent choices.  The first is how the heat "
  + "reaches the solid: from a hot gas, through a heated wall, or by radiation.  The second is where the "
  + "vapour goes: into a carrier gas, into a condenser under vacuum, or into superheated steam.  The mass "
  + "balance of the vapour is written differently for each destination, and only the first of the three "
  + "uses the humidity of a gas and its chart.  "
  + "The caveat line above this page is the engine's note on the run of the sugar dryer: the vapour pressure of nitrogen, oxygen and argon evaluated above their critical temperatures, a value the engine calls a numerical surface and a different thing from a vapour pressure, and heat-capacity integrals of water and sucrose that run a little past their declared temperature ranges.  The quantities of this page are moisture contents, flows and the humidity ratio, each formed from the declared flows and the stream compositions, and a sum of enthalpy flows that is a closure with both sides evaluated by the same enthalpy function.";

export const BALANCE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Moisture content and the water to remove",
    defines: [
      { id: "moisture-content", name: "Moisture content", terms: ["moisture content", "moisture contents"] },
      { id: "dry-basis", name: "Dry basis", terms: ["dry basis", "dry-basis"] },
    ],
    body: "The moisture of a solid is quoted on two bases.  The wet basis \\(w\\) is the mass of water per "
      + "unit mass of wet solid, the number a moisture analyser prints as a percentage.  The dry basis "
      + "\\(X\\) is the mass of water per unit mass of dry solid.  The dry solid passes through the dryer "
      + "unchanged, so its flow \\(m_s\\) is the same at the inlet and at the outlet; the wet flow is not.  "
      + "A balance on the water is therefore written on the dry basis, in which both moisture contents "
      + "refer to the same flow.  Two wet-basis fractions refer to two different totals and are not "
      + "subtracted from one another.  The dry-solid flow follows from the wet feed \\(F\\) and its "
      + "wet-basis moisture.",
    formula: String.raw`m_w = m_s\,(X_\mathrm{in} - X_\mathrm{out})`,
    derivation: [
      { step: "The two bases describe the same solid, and each follows from the other.",
        eq: String.raw`X = \frac{w}{1-w}, \qquad w = \frac{X}{1+X}` },
      { step: "The dry solid in the wet feed is conserved through the dryer.",
        eq: String.raw`m_s = F\,(1 - w_\mathrm{in})` },
      { step: "Water enters with the solid at the inlet moisture and leaves with it at the outlet moisture; "
        + "the difference is evaporated.",
        eq: String.raw`m_w = m_s\,X_\mathrm{in} - m_s\,X_\mathrm{out}` },
    ],
    where: [
      { sym: "m_w", means: "Water evaporated.", unit: "kg/s" },
      { sym: "m_s", means: "Flow of dry solid, the same at the inlet and at the outlet.", unit: "kg dry solid/s" },
      { sym: "X_\\mathrm{in}", means: "Moisture content of the feed, dry basis.", unit: "kg water / kg dry solid" },
      { sym: "X_\\mathrm{out}", means: "Moisture content of the product, dry basis.", unit: "kg water / kg dry solid" },
      { sym: "X", means: "Moisture content on the dry basis.", unit: "kg water / kg dry solid" },
      { sym: "w", means: "Moisture content on the wet basis; \\(w_\\mathrm{in}\\) is that of the feed.",
        unit: "kg water / kg wet solid" },
      { sym: "w_\\mathrm{in}", means: "Wet-basis moisture of the feed.", unit: "kg water / kg wet solid" },
      { sym: "F", means: "Flow of wet feed.", unit: "kg wet solid/s" },
    ],
    note: "For a batch the same relation holds with masses in place of flows: \\(m_s\\) in kg of dry solid "
      + "and \\(m_w\\) in kg of water.  The lowest \\(X_\\mathrm{out}\\) that a gas of given state allows is "
      + "the equilibrium moisture content, the subject of the chapter Equilibrium.",
  },
  {
    n: 2,
    title: "Heat requirement",
    body: "Evaporating the water takes its {@latent-heat|latent heat} at the temperature \\(T_e\\) at which it evaporates.  "
      + "Before that, the wet solid is brought from its feed temperature \\(T_f\\) to \\(T_e\\).  The sum is "
      + "the least heat that any dryer delivers to the solid for this duty, whatever its type: the energy "
      + "floor.  The latent term dominates; for water it is 2 257 kJ/kg at 100 °C and rises as the "
      + "evaporation temperature falls.  The temperature \\(T_e\\) is set by the vapour destination, treated "
      + "in the sections below: the {@wet-bulb-temperature|wet-bulb temperature} of the gas, the {@saturation|saturation temperature} at the "
      + "chamber pressure, or the saturation temperature at the steam pressure.  A real dryer supplies more "
      + "than the floor: the product leaves hotter than \\(T_e\\), the vapour leaves {@superheat|superheated}, a carrier "
      + "gas leaves warm, and the casing loses heat.  The ratio of the floor to the heat supplied is the "
      + "thermal efficiency of the dryer.",
    formula: String.raw`Q_\mathrm{min} = m_w\,\lambda(T_e) + m_s\,(c_s + X_\mathrm{in}\,c_w)\,(T_e - T_f)`,
    where: [
      { sym: "Q_\\mathrm{min}", means: "Least heat delivered to the solid: the energy floor.", unit: "kW" },
      { sym: "\\lambda", means: "Latent heat of vaporisation of water at \\(T_e\\).", unit: "kJ/kg" },
      { sym: "T_e", means: "Temperature at which the water evaporates.", unit: "K" },
      { sym: "T_f", means: "Temperature of the wet feed.", unit: "K" },
      { sym: "c_s", means: "Specific heat capacity of the dry solid.", unit: "kJ/(kg K)" },
      { sym: "c_w", means: "Specific heat capacity of liquid water, 4.18 kJ/(kg K).", unit: "kJ/(kg K)" },
    ],
    note: "Bound moisture adds a heat of sorption to \\(\\lambda\\) near the end of drying; the relation "
      + "above takes the moisture as free water.  The specific heat consumption of a dryer is the heat "
      + "supplied per kg of water evaporated, in kJ/kg, and is compared with \\(\\lambda\\).",
  },
  {
    n: 3,
    title: "Heat supply and vapour destination",
    body: "The handbooks classify dryers first by the way the heat reaches the solid.  In a direct "
      + "(convective) dryer a hot gas flows over or through the solid and gives up its sensible heat to "
      + "it.  In an indirect (contact) dryer the heat is conducted through a wall heated by steam, hot "
      + "water or thermal oil, and the heating medium does not touch the solid.  Radiant and dielectric "
      + "dryers deliver energy by infrared radiation or by a microwave or radio-frequency field.  The "
      + "second choice is independent of the first: the destination of the vapour.  It leaves in a carrier "
      + "gas, at a total pressure near atmospheric; or it flows as vapour alone to a condenser, with the "
      + "chamber held under vacuum; or it joins a stream of superheated steam.  The figure sets the two "
      + "choices against one another, with the dryer types of industry in the cells.  The vapour "
      + "destination fixes the temperature of the wet solid and the form of the water balance; the heat "
      + "supply fixes the heat-transfer area and the temperature the solid sees at the surface.  A direct "
      + "dryer couples the two choices, because the gas that brings the heat is also the gas that carries "
      + "the vapour; an indirect dryer separates them.",
    note: "A heat-sensitive solid is dried at a low \\(T_e\\): under vacuum, or in a gas whose wet-bulb "
      + "temperature is low.  A solvent other than water is recovered in a condenser, and a flammable one "
      + "is kept out of air: both point to the vacuum column of the figure, or to nitrogen as the carrier.",
  },
  {
    n: 4,
    title: "Vapour into a carrier gas",
    body: "The gas enters with the humidity ratio \\(Y_\\mathrm{in}\\) and leaves with \\(Y_\\mathrm{out}\\), "
      + "in kg of vapour per kg of dry gas.  The dry gas, like the dry solid, is conserved, and the water "
      + "the solid loses is the water the gas gains.  This balance gives the gas flow \\(G\\) for a duty, "
      + "or the outlet humidity for a gas flow.  \\(Y_\\mathrm{out}\\) has a ceiling: the saturation "
      + "humidity at the outlet temperature, and below it the humidity in equilibrium with the product.  "
      + "While its surface is wet the solid stays at the wet-bulb temperature of the gas, which is "
      + "\\(T_e\\) for this destination.  In a direct dryer the heat comes from the same gas, heated from "
      + "the ambient temperature \\(T_0\\) to \\(T_\\mathrm{in}\\) before it meets the solid; the heater duty "
      + "is the heat supplied, and the part of it that leaves in the warm exhaust is the main loss.  The "
      + "humidity ratio, the saturation humidity, the wet-bulb temperature and the enthalpy of humid gas "
      + "are the quantities of the psychrometric chart.",
    formula: String.raw`m_s\,(X_\mathrm{in} - X_\mathrm{out}) = G\,(Y_\mathrm{out} - Y_\mathrm{in})`,
    derivation: [
      { step: "The heater raises the humid gas from the ambient temperature to the inlet temperature; the "
        + "humid heat is the heat capacity of the gas with its vapour, per kg of dry gas.",
        eq: String.raw`Q_h = G\,c_H\,(T_\mathrm{in} - T_0), \qquad c_H = c_g + Y_\mathrm{in}\,c_v` },
      { step: "With no heat exchanged through the casing, the enthalpy the gas loses is the enthalpy the "
        + "solid and its moisture gain; \\(h\\) is per kg of dry gas and \\(i\\) per kg of dry solid.",
        eq: String.raw`G\,(h_\mathrm{in} - h_\mathrm{out}) = m_s\,(i_\mathrm{out} - i_\mathrm{in})` },
    ],
    where: [
      { sym: "G", means: "Flow of dry carrier gas.", unit: "kg dry gas/s" },
      { sym: "Y_\\mathrm{in}", means: "Humidity ratio of the gas entering the dryer.", unit: "kg vapour / kg dry gas" },
      { sym: "Y_\\mathrm{out}", means: "Humidity ratio of the gas leaving the dryer.", unit: "kg vapour / kg dry gas" },
      { sym: "Q_h", means: "Duty of the gas heater, positive: heat added.", unit: "kW" },
      { sym: "c_H", means: "Humid heat of the gas.", unit: "kJ/(kg dry gas K)" },
      { sym: "c_g", means: "Specific heat capacity of the dry gas; 1.005 kJ/(kg K) for air.", unit: "kJ/(kg K)" },
      { sym: "c_v", means: "Specific heat capacity of water vapour; 1.88 kJ/(kg K) near ambient temperature.",
        unit: "kJ/(kg K)" },
      { sym: "T_\\mathrm{in}", means: "Temperature of the gas entering the dryer.", unit: "K" },
      { sym: "T_0", means: "Ambient temperature, at which the gas reaches the heater.", unit: "K" },
      { sym: "h_\\mathrm{in}", means: "Specific enthalpy of the humid gas entering, per kilogram of dry gas.", unit: "kJ/kg dry gas" },
      { sym: "h_\\mathrm{out}", means: "Specific enthalpy of the humid gas leaving, per kilogram of dry gas.", unit: "kJ/kg dry gas" },
      { sym: "i_\\mathrm{in}", means: "Enthalpy of the wet solid entering.", unit: "kJ/kg dry solid" },
      { sym: "i_\\mathrm{out}", means: "Enthalpy of the wet solid leaving.", unit: "kJ/kg dry solid" },
    ],
    leadsTo: {
      tool: "psychro",
      toolLabel: "Psychrometrics",
      stepTitle: "Humidity ratio",
      body: "The chapter Gas-side chart defines the humidity ratio, the saturation humidity, the wet-bulb "
        + "temperature and the enthalpy of humid gas, and draws them on the chart of any carrier gas at a "
        + "set total pressure.  It serves this destination of the vapour and no other.  The chart of a "
        + "dryer's own air at another pressure is drawn there: the link \"See on the psychrometric chart\" "
        + "of an air stream in the Streams panel, and the air-path link of a dryer's Plots row, open it at "
        + "that stream's pressure with its state marked.",
    },
  },
  {
    n: 5,
    title: "Vapour into a condenser under vacuum",
    body: "A vacuum dryer carries the vapour away as vapour alone.  The chamber is evacuated, the solid is "
      + "heated through a wall or a shelf, and the vapour flows to a condenser held at a lower "
      + "temperature.  Humidity plays no part.  The chamber pressure \\(P\\) fixes the temperature of the "
      + "wet solid: free water evaporates at its saturation temperature at \\(P\\), 60 °C at 20 kPa and "
      + "46 °C at 10 kPa, so the pressure is chosen from the temperature the product tolerates.  The "
      + "balance closes on the condenser: at {@steady-state|steady state} the condensate is the water removed, and the "
      + "condenser duty is its latent heat, with a small sensible term where the condensate is {@subcooling|subcooled}.  "
      + "The heat through the wall is the energy floor of the section Heat requirement, with \\(T_e\\) the "
      + "saturation temperature at \\(P\\), plus the losses of the casing.  The vacuum pump removes only "
      + "the gas that does not condense: the air that leaks in and the vapour that saturates it at the "
      + "condenser temperature.  Below the {@triple-point|triple-point} pressure of water, 0.61 kPa, the moisture is ice "
      + "and sublimes: the freeze dryer, with the heat of sublimation in place of \\(\\lambda\\).",
    formula: String.raw`m_c = m_s\,(X_\mathrm{in} - X_\mathrm{out}), \qquad \lvert Q_c\rvert = m_c\,\lambda(T_e), \qquad T_e = T_\mathrm{sat}(P)`,
    where: [
      { sym: "m_c", means: "Condensate leaving the condenser.", unit: "kg/s" },
      { sym: "\\lvert Q_c\\rvert", means: "Magnitude of the condenser duty, heat removed (the engine prints a duty negative when heat is removed), for saturated vapour condensed to saturated liquid.", unit: "kW" },
      { sym: "T_\\mathrm{sat}", means: "Saturation temperature of water at the chamber pressure.", unit: "K" },
      { sym: "P", means: "Absolute pressure of the chamber.", unit: "kPa" },
    ],
    note: "The heat enters at the wall and leaves at the condenser, at a temperature too low to reuse.  "
      + "The specific heat consumption stays close to \\(\\lambda\\) because no gas is heated and "
      + "discarded.  The rate is limited by heat transfer from the wall to the solid, so the batch times "
      + "are long and the solid is agitated or spread thin.",
  },
  {
    n: 6,
    title: "Vapour into superheated steam",
    body: "In a superheated-steam dryer the drying medium is the vapour of the liquid being removed.  "
      + "Steam above its saturation temperature flows over the solid, gives up sensible heat and leaves "
      + "cooler but still superheated; the water evaporated joins it.  The steam is recirculated through "
      + "a reheater, and the loop is kept at constant inventory by purging the excess.  At steady state "
      + "the steam purged is the water removed.  The purge is steam at the loop pressure, and its latent "
      + "heat is recovered by condensing it against another duty: the energy advantage of this "
      + "destination, since the latent heat of a carrier-gas exhaust is diluted in gas and seldom "
      + "recovered.  The wet solid is at the saturation temperature at the loop pressure, 100 °C at "
      + "101.3 kPa, so the route suits solids that tolerate that temperature.  The absence of oxygen "
      + "removes the risk of fire and of oxidation.  The heat balance of the steam gives its "
      + "circulation rate \\(S\\).",
    formula: String.raw`m_p = m_s\,(X_\mathrm{in} - X_\mathrm{out}), \qquad S\,c_v\,(T_{S,\mathrm{in}} - T_{S,\mathrm{out}}) = Q_\mathrm{min} + m_w\,c_v\,(T_{S,\mathrm{out}} - T_e)`,
    where: [
      { sym: "m_p", means: "Steam purged from the loop.", unit: "kg/s" },
      { sym: "S", means: "Steam circulated over the solid.", unit: "kg/s" },
      { sym: "T_{S,\\mathrm{in}}", means: "Temperature of the steam entering the dryer.", unit: "K" },
      { sym: "T_{S,\\mathrm{out}}", means: "Temperature of the steam leaving the dryer.", unit: "K" },
    ],
    note: "The last term heats the evaporated water from \\(T_e\\) to the temperature of the leaving steam.  "
      + "With \\(c_v\\) near 2.0 kJ/(kg K) for steam at these temperatures, the circulation is tens of kg "
      + "of steam per kg of water evaporated.",
  },
  {
    n: 7,
    title: "Example: one solid by two routes",
    body: "The same duty is carried through two columns of the figure.  The solid, its flow and its two "
      + "moisture contents are those of an engine case: a continuous dryer in which wet sucrose meets a "
      + "stream of hot air and the outlet temperature is a result of the enthalpy balance.  The first "
      + "table is that run: the engine reports the moisture contents, the water removed and the outlet "
      + "temperature, and the page reads the humidity ratios from the compositions of the two gas "
      + "streams and checks the water balance on both sides.  The second table takes the same water "
      + "through a contact dryer under vacuum.  Choupo has no contact dryer and no vacuum dryer among its "
      + "units, so that route is a balance computed by the page from the relations of the sections above, "
      + "on constants the page declares, and each number of it is marked as the page's own.",
  },
];

export const BALANCE_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "engine-dryers-are-convective",
    title: "Engine units",
    body: "The dryers of the engine all dry into hot air: the continuous solid dryer of the example, "
      + "the evaporative, convective and spray dryers, and the batch tray dryer.  The contact route under "
      + "vacuum and the superheated-steam route are balances of this page; no engine run stands behind "
      + "their numbers.",
  },
  {
    id: "declared-constants",
    title: "Declared constants of the page's balances",
    body: "The saturation temperatures and latent heats of water, the heat capacities of liquid water, "
      + "water vapour, dry air and the dry solid, and the ambient temperature of the heater are round "
      + "values typed by the page and shown with each table.  They are not read from the engine.  The "
      + "humid heat is taken constant between the ambient and the inlet temperature.",
  },
  {
    id: "free-water",
    title: "Free water and a product at the evaporation temperature",
    body: "The energy floor treats the moisture as free water and lets the product leave at the "
      + "evaporation temperature.  Bound moisture raises the temperature of the solid above the "
      + "saturation temperature near the end of drying and adds a heat of sorption; both raise the heat "
      + "above the floor.",
  },
  {
    id: "balances-not-rates",
    title: "Balances, not rates",
    body: "The chapter states what a dryer must remove and supply.  It does not give the size of the "
      + "dryer: the drying time of a batch is the subject of the chapter Curve, and the heat-transfer "
      + "area of a contact dryer follows from a wall coefficient measured on the material.",
  },
  {
    id: "figure-classification",
    title: "The cells of the figure",
    body: "The rows follow the handbooks' division into direct, indirect and radiant or dielectric "
      + "dryers, and the remarks on vacuum operation follow the same sources.  The assignment of dryer "
      + "types to the superheated-steam column is the page's, with no source verified for it in the "
      + "list below.",
  },
];

// ---- the problems: new states, the worked solution apart from the statement ----

/** The data of the four problems.  One wet solid, four questions; each
 *  solution is computed from these numbers by dryingBalanceFacts.ts. */
export const BALANCE_PROBLEM = {
  /** wet feed, kg/h */
  feed: 1200,
  /** moisture of the feed and of the product, wet basis (mass fraction) */
  wIn: 0.35, wOut: 0.04,
  /** feed temperature, °C */
  Tfeed: 20,
  /** specific heat capacity of the dry solid, kJ/(kg K) */
  cs: 1.3,
  /** problem 2: air, kg vapour/kg dry air at the inlet and at the outlet; heater from T0 to Tin, °C */
  Yin: 0.010, Yout: 0.045, T0: 20, Tin: 140,
  /** problem 3: chamber pressure, kPa, with the saturation state of water there */
  P: 10, Tsat: 45.8, lambda: 2392,
  /** problem 4: steam loop at 101.3 kPa: saturation state and the steam temperatures, °C */
  TsatSteam: 100, lambdaSteam: 2257, TsIn: 180, TsOut: 120, cv: 2.0,
} as const;

export interface BalanceProblem { n: number; title: string; statement: string }

const B = BALANCE_PROBLEM;
export const BALANCE_PROBLEMS: readonly BalanceProblem[] = [
  {
    n: 1, title: "Water to remove",
    statement: `A filter delivers ${B.feed} kg/h of wet cake at ${B.wIn * 100} % moisture on the wet basis.  `
      + `The product specification is ${B.wOut * 100} % on the wet basis.  Calculate the dry-basis moisture `
      + "contents of the feed and of the product, the flow of dry solid, the water to remove and the flow of product.",
  },
  {
    n: 2, title: "Air for the convective route",
    statement: `The cake of Problem 1 is dried in air that enters the dryer with ${B.Yin} and leaves with `
      + `${B.Yout} kg of vapour per kg of dry air.  The air is heated from ${B.T0} °C to ${B.Tin} °C.  `
      + "Calculate the flow of dry air, the heater duty and the specific heat consumption.  Take 1.005 and "
      + "1.88 kJ/(kg K) for dry air and water vapour.",
  },
  {
    n: 3, title: "Contact dryer under vacuum",
    statement: `The same cake, fed at ${B.Tfeed} °C, is dried in a contact dryer whose chamber is held at `
      + `${B.P} kPa.  Water at ${B.P} kPa boils at ${B.Tsat} °C with a latent heat of ${B.lambda} kJ/kg.  `
      + `The dry solid has a specific heat capacity of ${B.cs} kJ/(kg K); take 4.18 kJ/(kg K) for liquid water.  `
      + "Calculate the heat through the wall, the condensate flow, the condenser duty and the specific heat "
      + "consumption, and compare the last with that of Problem 2.",
  },
  {
    n: 4, title: "Superheated-steam loop",
    statement: `The same cake is dried in steam at 101.3 kPa, where water boils at ${B.TsatSteam} °C with a `
      + `latent heat of ${B.lambdaSteam} kJ/kg.  The steam enters the dryer at ${B.TsIn} °C and leaves at `
      + `${B.TsOut} °C; take ${B.cv} kJ/(kg K) for steam.  Calculate the steam purged, the steam circulated, `
      + "and the heat released when the purge is condensed at 100 °C.",
  },
];
