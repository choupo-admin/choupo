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
  THE UTILITIES-AND-HEAT-QUALITY LESSON, as data (the kremserLesson shape).

  THE LESSON: a kilowatt of heat is not one thing.  Its worth in work is the
  Carnot factor, 1 - T0/T, so hot heat is worth more and heat or cold far from
  ambient costs more to supply; a utility ladder is a ladder of that factor;
  how far to recover heat before the cooling water is a trade of exchanger
  area against utility; and a steam system is that same Carnot argument at the
  top end (supercritical steam) with a chemistry cost (ultra-pure water).

  WHAT THE PAGE COMPUTES AND WHAT IT DOES NOT.  Every number on the page is a
  closed-form formula of utilitiesHeatMath.ts, or a steam saturation
  temperature from the Wagner form of IAPWS SR1-86 (the engine's water record).
  No utility PRICE, no real COP, no U and no thermal-oil or fired-heater
  temperature is stated as a fact: each is a labelled input the student sets.
  The water-chemistry chapter is prose and is said to be prose.
\*---------------------------------------------------------------------------*/

import type { LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep };

export const UTILITIES_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Heat has a quality",
    body: "Two kilowatts of heat are not worth the same.  A reversible engine "
      + "that takes heat Q at the temperature T of a hot source and rejects "
      + "the rest to the surroundings at T_0 delivers at most the work "
      + "Q (1 - T_0/T): the Carnot factor.  At a source close to ambient the "
      + "factor is near zero; as T rises it tends to 1.  That is why a stream "
      + "at 500 degrees C is worth more than the same heat at 50 degrees C, "
      + "although the first law counts them alike.  The factor is the heat's "
      + "exergy per unit of heat; the page What is exergy? prices whole "
      + "streams the same way.  Temperatures are absolute (kelvin) in the "
      + "formula, and T_0 is YOUR choice of ambient: the card sets it.",
    formula: String.raw`\eta_\mathrm{C} = 1 - \frac{T_0}{T}, \qquad W_\mathrm{max} = Q\,\eta_\mathrm{C}`,
    where: [
      { sym: "\\eta_\\mathrm{C}", means: "The Carnot factor: the fraction of the heat that a reversible engine could turn into work.  Dimensionless, between 0 and 1 for a source hotter than the surroundings.", unit: "-" },
      { sym: "T_0", means: "The absolute temperature of the surroundings the engine rejects heat to (the ambient).  A declared choice of the page.", unit: "K" },
      { sym: "T", means: "The absolute temperature at which the heat is available.", unit: "K" },
      { sym: "W_\\mathrm{max}", means: "The largest work a reversible engine could deliver from the heat Q.", unit: "kW" },
      { sym: "Q", means: "The heat taken at T, as a rate.", unit: "kW" },
    ],
    note: "Carnot's bound is a ceiling: no real engine reaches it.",
  },
  {
    n: 2,
    title: "Below ambient, cold is paid for in work",
    body: "How much electricity does one kilowatt of cold cost, and why does it "
      + "climb so fast as the cold gets colder?  A real refrigerator "
      + "EVAPORATES its fluid a few kelvin below the cold it serves (the "
      + "evaporator difference) and CONDENSES it above the temperature of "
      + "its heat sink, cooling water or air.  A reversible machine between "
      + "those two temperatures needs the work Q_c (T_cond - T_evap)/T_evap; "
      + "its coefficient of performance is the inverse of that ratio.  The "
      + "work per kilowatt of cold falls to nothing when the evaporator "
      + "reaches the condenser (then cooling water or air does the job and "
      + "no refrigerator is needed: the card says so and shows no number) "
      + "and climbs steeply as T_evap falls.  A real machine reaches only a "
      + "fraction of the Carnot COP; that fraction depends on the machine, so "
      + "the card takes it as YOUR input.  The catalogue's ammonia "
      + "refrigeration record (data/standards/utilities/refrigerationNH3.dat) "
      + "assumes 0.50 with evaporation at 239.82 K and condensation at "
      + "308.15 K: Carnot COP 3.51, so 1.75.  Its chilled-water record "
      + "(chilledWater.dat) quotes a COP of about 4 to 5, because its cold is "
      + "7 to 12 degrees C, far from the ammonia record's.",
    formula: String.raw`\mathrm{COP}_\mathrm{Carnot} = \frac{T_\mathrm{evap}}{T_\mathrm{cond} - T_\mathrm{evap}}, \qquad w = \frac{1}{\varphi\,\mathrm{COP}_\mathrm{Carnot}}`,
    where: [
      { sym: "\\mathrm{COP}_\\mathrm{Carnot}", means: "The coefficient of performance of a reversible refrigerator working between the evaporating and the condensing temperature: cold removed per unit of work.", unit: "-" },
      { sym: "T_\\mathrm{evap}", means: "The absolute temperature at which the refrigerant evaporates: the cold temperature minus the evaporator difference.", unit: "K" },
      { sym: "T_\\mathrm{cond}", means: "The absolute temperature at which the refrigerant condenses and the heat is rejected, to cooling water or air.  Your input.", unit: "K" },
      { sym: "w", means: "The electricity per unit of cold for a machine reaching the fraction φ of the Carnot COP.", unit: "kW per kW of cold" },
      { sym: "\\varphi", means: "The fraction of the Carnot COP the machine reaches.  Your input; a real machine's value is a measurement.", unit: "-" },
    ],
  },
  {
    n: 3,
    title: "The utility ladder",
    body: "A plant buys heat and cold from a ladder of utilities, each defined "
      + "by a temperature: cooling water or air near ambient, then steam at "
      + "low, medium and high pressure, hot oil and fired heaters at the top; "
      + "refrigeration levels below ambient.  Steam is a good heating medium "
      + "because it condenses at one temperature, and that temperature is the "
      + "saturation temperature of water at the steam's pressure.  The card "
      + "computes it from the Wagner vapour-pressure equation that the "
      + "engine's water record carries (IAPWS SR1-86, printed in Wagner and "
      + "Pruss 2002), inverted for T at the pressure you choose.  The "
      + "temperatures of the other rungs are YOURS to set: the page states no "
      + "price and no catalogue temperature for them.  Each rung is then "
      + "ranked by its Carnot factor against your T_0: its exergy per kW of "
      + "heat (or per kW of cold).  That is a relative worth in work, not "
      + "money.  The choice of rung for a duty is the subject of pinch "
      + "analysis, which the Pinch composite curves page draws.  The cold "
      + "end of the ladder is a ladder of FLUIDS, and two rules you can "
      + "derive set which fluid serves which cold.  (a) An evaporator kept "
      + "above 1 atm, so that air cannot leak in, cannot go below the "
      + "fluid's normal boiling point.  (b) A fluid cannot condense above "
      + "its critical temperature, so a fluid whose critical temperature is "
      + "below the cooling-water temperature cannot reject its heat to "
      + "cooling water and needs a warmer refrigerant to condense it: a "
      + "cascade.  The catalogue's component records give (normal boiling "
      + "point, critical temperature): ammonia (NH3.dat) 239.82 K, 405.40 K; "
      + "propane (propane.dat) 231.02 K, 369.83 K; propylene (propylene.dat) "
      + "225.46 K, 365.57 K; ethane (ethane.dat) 184.55 K, 305.32 K; "
      + "ethylene (ethylene.dat) 169.42 K, 282.34 K; methane (CH4.dat) "
      + "111.66 K, 190.56 K; nitrogen (N2.dat) 77.35 K, 126.20 K.  Ammonia "
      + "and propane reach about -33 and -42 degrees C and condense on "
      + "cooling water; ethane's critical temperature (32 degrees C) is "
      + "below a warm cooling-water return, so it sits in the low stage of a "
      + "cascade under propane or propylene; ethylene, methane and nitrogen "
      + "are critical well below ambient and always need a stage above "
      + "them.  Above the fluids sit the secondary coolants the catalogue "
      + "carries: chilled water (chilledWater.dat, 7 to 12 degrees C) and "
      + "propylene-glycol brine (refrigerationPG.dat, 0 to 5 degrees C; its "
      + "note says that below about -25 degrees C a direct refrigerant is "
      + "better).  Of all these the catalogue prices three as utilities "
      + "today: chilledWater, refrigerationPG and refrigerationNH3; the "
      + "other fluids are not priced utilities.  The refrigerant card computes "
      + "the degrees C from the kelvin the records give.",
    formula: String.raw`\ln\frac{p}{P_\mathrm{crit}} = \frac{T_\mathrm{crit}}{T}\sum_{i=1}^{6} a_i\,u^{e_i}, \qquad u = 1 - \frac{T}{T_\mathrm{crit}}`,
    where: [
      { sym: "p", means: "The saturation pressure of water at T; the card inverts the equation to find the T that gives the pressure you choose.", unit: "Pa" },
      { sym: "P_\\mathrm{crit}", means: "The critical pressure of water used to reduce the equation.", unit: "Pa" },
      { sym: "T_\\mathrm{crit}", means: "The critical temperature of water used to reduce the equation.", unit: "K" },
      { sym: "T", means: "The saturation temperature, found by solving the equation for the pressure you choose.", unit: "K" },
      { sym: "a_i", means: "The six fixed coefficients of the equation, as printed in the engine's water record.", unit: "-" },
      { sym: "u", means: "The reduced distance below the critical temperature, 1 - T/T_crit.", unit: "-" },
      { sym: "e_i", means: "The six fixed exponents of the equation.", unit: "-" },
    ],
  },
  {
    n: 4,
    title: "How far to recover heat before the cooling water",
    body: "Take a hot stream that must be cooled to a target and a colder "
      + "process stream that needs heat.  Exchanging between them saves the "
      + "hot utility and the cold one, but the exchanger needs area: Q = U A "
      + "dT_lm.  The smallest temperature difference you accept between the "
      + "streams, dT_min, sets the heat recovered, Q = CP_min (T_h,in - "
      + "T_c,in - dT_min), and the area grows without bound as dT_min "
      + "shrinks, since the log-mean difference falls with it.  The trade is "
      + "the one the pinch method formalises: a small dT_min recovers more "
      + "heat but buys more area, a large one leaves more load on the "
      + "utility.  Heat that leaves the recovery exchanger below about the "
      + "cooling-water temperature plus dT_min cannot be recovered into "
      + "anything but the cooling water (or air) itself.  For that low-grade "
      + "heat the options are heat pumps, absorption chillers and organic "
      + "Rankine cycles; the page computes the heat pump and only names the "
      + "other two.  A heat pump takes heat from a source, spends electricity "
      + "and delivers heat at a higher temperature: with its evaporator a "
      + "few kelvin below the source and its condenser a few kelvin above "
      + "the delivery, the Carnot heating COP is T_cond/(T_cond - T_evap), "
      + "and the heat delivered equals the cold taken plus the work.  From a "
      + "source at 20 degrees C to heat at 80 degrees C with 5 K at each "
      + "exchanger: 288.15 K and 358.15 K, Carnot 5.12, so 2.56 kW of heat "
      + "per kW of electricity at half of Carnot.  U and every "
      + "stream value are YOUR inputs: this is the arithmetic of the "
      + "trade, not a design.",
    formula: String.raw`Q = U A\,\Delta T_\mathrm{lm}, \quad \Delta T_\mathrm{lm} = \frac{\Delta T_1 - \Delta T_2}{\ln(\Delta T_1/\Delta T_2)}, \quad Q_\mathrm{rec} = \mathrm{CP}_\mathrm{min}\,(T_\mathrm{h,in} - T_\mathrm{c,in} - \Delta T_\mathrm{min})`,
    where: [
      { sym: "Q", means: "The heat exchanged in the recovery exchanger.", unit: "kW" },
      { sym: "U", means: "The overall heat-transfer coefficient.  Your input; real values depend on the fluids and the exchanger.", unit: "kW/(m^2 K)" },
      { sym: "A", means: "The heat-transfer area the duty needs.", unit: "m^2" },
      { sym: "\\Delta T_\\mathrm{lm}", means: "The log-mean temperature difference of the counter-current exchanger.", unit: "K" },
      { sym: "\\Delta T_1", means: "The temperature difference between the streams at one end of the exchanger.", unit: "K" },
      { sym: "\\Delta T_2", means: "The temperature difference between the streams at the other end.", unit: "K" },
      { sym: "Q_\\mathrm{rec}", means: "The heat recovered between the two streams when the closer end reaches the minimum approach.", unit: "kW" },
      { sym: "\\mathrm{CP}_\\mathrm{min}", means: "The smaller of the two streams' heat-capacity flows (flow times specific heat).", unit: "kW/K" },
      { sym: "T_\\mathrm{h,in}", means: "The hot stream's inlet temperature.", unit: "K" },
      { sym: "T_\\mathrm{c,in}", means: "The cold stream's inlet temperature.", unit: "K" },
      { sym: "\\Delta T_\\mathrm{min}", means: "The smallest temperature difference you allow between the streams.", unit: "K" },
    ],
  },
  {
    n: 5,
    title: "Steam systems: higher and hotter, and ultra-pure water",
    body: "A steam power system is Carnot's argument at the top end: the "
      + "hotter the steam on which heat is added, the larger the fraction of "
      + "it that can become work, bounded by 1 - T_sink/T_steam.  Real cycles "
      + "reach well below that bound, which is why the card calls it an upper "
      + "limit.  Raising the steam temperature means raising the pressure; "
      + "water has a critical point (647.096 K and 22.064 MPa, IAPWS) above "
      + "which liquid and vapour are no longer distinct, and a boiler "
      + "operating above that pressure is supercritical: no boiling, so no "
      + "drum in which dissolved solids can be left behind in a blowdown.  "
      + "That is one reason these plants need ultra-pure feedwater.  More "
      + "generally the water must be demineralised, deaerated and kept "
      + "treated because dissolved solids deposit on hot tubes (which can "
      + "then overheat), silica and salts can be carried over with the steam "
      + "to the turbine, and dissolved oxygen and carbon dioxide corrode the "
      + "metal.  In subcritical drum boilers a small continuous blowdown "
      + "takes the concentrated water out.  Those chemistry statements are "
      + "text: the page computes none of them.",
    formula: String.raw`\eta_\mathrm{max} = 1 - \frac{T_\mathrm{sink}}{T_\mathrm{steam}}`,
    where: [
      { sym: "\\eta_\\mathrm{max}", means: "The Carnot upper limit on the fraction of the heat added to the steam that becomes work.  A real cycle is lower.", unit: "-" },
      { sym: "T_\\mathrm{sink}", means: "The absolute temperature at which the cycle rejects heat (the condenser).  Your input.", unit: "K" },
      { sym: "T_\\mathrm{steam}", means: "The absolute temperature at which heat is added to the steam.  Your input.", unit: "K" },
    ],
  },
];

export const UTILITIES_LEAD: string =
  "The question: why does heat far from ambient cost so much, and how far "
  + "is it worth recovering before the cooling water?  The one idea: heat at "
  + "T is worth the Carnot factor 1 - T_0/T in work, and cold below ambient "
  + "costs (T_0 - T_c)/T_c in work per unit of cold, so utilities are priced "
  + "by their distance from ambient.  The first number comes from the "
  + "first card, at the ambient you set.";

export const UTILITIES_QUIZ: readonly QuizQuestion[] = [
  {
    id: "carnot-ranks", steps: [1],
    q: "Two streams carry the same heat.  Which can deliver more work in a reversible engine rejecting to the same ambient?",
    options: [
      "The hotter one, because its Carnot factor 1 - T0/T is larger",
      "The colder one, because it has more heat to give",
      "Neither: the first law makes them equal",
      "The one with the larger mass flow",
    ],
    correct: 0,
    feedback: "The first law counts the heat alike, the second law weights it by 1 - T0/T (step 1).",
  },
  {
    id: "cold-costs-work", steps: [2],
    q: "What happens to the ideal work per kW of cold as the refrigerated temperature falls further below ambient?",
    options: [
      "It rises, and without bound as the temperature approaches absolute zero",
      "It stays constant",
      "It falls, because the heat to remove is smaller",
      "It is zero for any reversible machine",
    ],
    correct: 0,
    feedback: "The ideal work is (T0 - Tc)/Tc per unit of cold, which grows as Tc falls (step 2).",
  },
  {
    id: "area-vs-utility", steps: [4],
    q: "In the recovery exchanger, what does a smaller minimum approach do?",
    options: [
      "Recovers more heat but needs more area",
      "Recovers more heat with less area",
      "Recovers less heat and needs less area",
      "Changes nothing: the area is fixed by the duty",
    ],
    correct: 0,
    feedback: "Q = CPmin (Th,in - Tc,in - dTmin) grows as dTmin falls, and the log-mean difference shrinks with it, so the area grows (step 4).",
  },
  {
    id: "steam-temperature-from-pressure", steps: [3],
    q: "What fixes the temperature at which steam of a given pressure gives up its latent heat?",
    options: [
      "The saturation temperature of water at that pressure, found from its vapour-pressure equation",
      "The temperature of the cooling water it is condensed against",
      "The ambient temperature T0",
      "The heat-transfer coefficient of the exchanger",
    ],
    correct: 0,
    feedback: "Steam condenses at one temperature for a given pressure, the saturation temperature; the card inverts the engine's Wagner equation for it (step 3).",
  },
  {
    id: "why-pure-water", steps: [5],
    q: "Why does a supercritical boiler need feedwater at least as pure as a subcritical drum boiler's?",
    options: [
      "The water never boils and the boiler lacks a drum to blow down, so dissolved solids cannot leave by blowdown and can deposit or reach the turbine",
      "Supercritical water dissolves nothing, so impurities are harmless",
      "Because pure water has a higher critical temperature",
      "Because ambient temperature is lower in a supercritical plant",
    ],
    correct: 0,
    feedback: "A drum boiler can concentrate solids in the drum and remove them by blowdown; above the critical pressure the water never boils, so purity must be achieved before the water enters (step 5).",
  },
];

export const UTILITIES_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "inputs-not-facts",
    title: "Every utility value on the page is yours.",
    body: "The page states no price, no catalogue temperature for oil or fired "
      + "heaters, no real refrigerator COP (the fraction of Carnot is yours) and no heat-transfer coefficient: "
      + "each is an input with a default that is a placeholder.  Only the "
      + "steam saturation temperatures come from a model (the engine's water "
      + "vapour-pressure equation).  The cost shown is relative exergy, not money.",
  },
  {
    id: "ideal-bounds",
    title: "Carnot factors and ideal COPs are ceilings.",
    body: "Real engines and refrigerators fall below the reversible limit, and "
      + "a real steam cycle's efficiency is not the Carnot factor of its steam "
      + "temperature.  The page shows where the ceiling moves, not what a plant achieves.",
  },
  {
    id: "recovery-toy",
    title: "The recovery card is one exchanger, not a network.",
    body: "It exchanges one hot stream with one cold stream and sends the rest "
      + "to cooling water.  It does not find the pinch of a whole process, "
      + "does not cost area, and does not compute absorption chillers or "
      + "organic Rankine cycles, which it only names.",
  },
  {
    id: "chemistry-is-text",
    title: "The water chemistry is prose, with no source behind it here.",
    body: "The statements on deposits, silica carry-over, corrosion by oxygen "
      + "and carbon dioxide, demineralisation, deaeration and blowdown are "
      + "general engineering knowledge written as text; nothing is computed "
      + "and no limit value is given, since the permitted levels depend on "
      + "the boiler and its operator's standard.  Read them in a boiler-water "
      + "standard before relying on them.",
  },
];
