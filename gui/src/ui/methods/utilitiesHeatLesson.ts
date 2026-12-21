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
  Heating and cooling utilities, the chapter, as DATA (C535,
  docs/design/c535-handbook-chapter.md).

  THE FORM IS A HANDBOOK CHAPTER.  Each step is one SECTION, titled by the
  quantity or the medium it treats: the definition, the relation with its
  units, how the engine or the page evaluates it, its validity.  The page
  (UtilitiesHeatQualityTool.tsx) draws the catalogue's levels first, then the
  sections in this order, worked examples where their quantity is defined,
  the problems last.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The page reads recorded
  engine rows and runs nothing live.
  Its numbers are (1) the page's closed forms (utilitiesHeatMath.ts), (2) the
  saturation temperature of water at a pressure set by a control, read from
  the engine's recorded saturation line (gui/src/case/waterSaturation.ts:
  rows of the steam tables, the value between two adjacent rows the page's
  one declared step), and (3) values
  transcribed from tracked records, each with its file: the nine heating and
  cooling records of data/standards/utilities/ and the Tb and Tc of seven
  component records.  The engine's selection rule was read in
  src/thermo/utility/UtilityCatalogue.cpp (canServe, pickForDuty) before this
  prose was written; UTILITIES_CITES holds the fragments the sections rely on
  and gui/tests/utilitiesHeatQuality.test.ts resolves every one.  Where the
  engine is not the textbook the section says which is which:
    * the engine assigns the level CLOSEST in temperature that passes the
      dTmin test, comparing no price; the design rule takes the cheapest;
    * the test reads the SUPPLY temperature only (T_out is read by nothing
      in the allocation) and the duty has ONE temperature;
    * the steam records' temperatures are typed values, not recomputed from
      the pressure;
    * the ammonia record's COP is Carnot between its T_in and the
      cooling-water return, with no exchanger difference, times 0.50.
  No price is shown anywhere: the catalogue's costs are declared assumptions.
\*---------------------------------------------------------------------------*/

import type { LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep };

/** One citation of a tracked file: the file must hold the fragment. */
export interface UtilitiesCite { readonly file: string; readonly contains: string }

const CAT = "src/thermo/utility/UtilityCatalogue.cpp";

/** The statements of the engine and of its records the sections rely on (a fragment, never a line number). */
export const UTILITIES_CITES: Readonly<Record<string, UtilitiesCite>> = {
  heatingTest: { file: CAT, contains: "if (heating && u.T_in < T + dTmin)" },
  coolingTest: { file: CAT, contains: "if (!heating && u.T_in > T - dTmin)" },
  closest: { file: CAT, contains: "const scalar margin = heating ? u.T_in - T : T - u.T_in;" },
  smallestMargin: { file: CAT, contains: "if (margin < bestMargin) { bestMargin = margin; best = &u; }" },
  credit: { file: CAT, contains: "if (u.cost < 0.0) continue;" },
  dTminDefault: { file: "src/reporting/UtilityAllocationReport.cpp", contains: 'lookupTemperatureDifferenceOrDefault("dTmin", 10.0)' },
  tOutUnread: { file: "data/standards/utilities/refrigerationNH3.dat", contains: "`Utility::T_out` is parsed and read by" },
  nh3Cop: { file: "data/standards/utilities/refrigerationNH3.dat", contains: "COP_real   = 3.5097 x 0.50 = 1.7549" },
  nh3Work: { file: "data/standards/utilities/refrigerationNH3.dat", contains: "electricity per GJ of cooling = 1/1.7549 = 0.5698 GJ" },
  nh3LowerBound: { file: "data/standards/utilities/refrigerationNH3.dat", contains: "The value is a LOWER BOUND" },
  chilledCop: { file: "data/standards/utilities/chilledWater.dat", contains: "COP ≈ 4-5" },
  brineLimit: { file: "data/standards/utilities/refrigerationPG.dat", contains: "below -25 C" },
  oilCeiling: { file: "data/standards/utilities/dowthermA.dat", contains: "HP steam (~250 C) up to ~370 C" },
  saltCeiling: { file: "data/standards/utilities/hitecSalt.dat", contains: "(~370 C) up to ~530 C" },
  saltFreezes: { file: "data/standards/utilities/hitecSalt.dat", contains: "no cold legs below 200 C — the salt freezes at 142 C" },
  wagnerRange: { file: "data/standards/components/water.dat", contains: "Valid 273.16-647.096 K" },
};

/** The opening paragraph: the chapter's summary. */
export const UTILITIES_OPENING = "A utility is a stream generated on the site or bought to add heat to a "
  + "process or to remove heat from it: steam at several pressures, hot oil or molten salt, fired heat, "
  + "cooling water or air, chilled water, brine and evaporating refrigerants.  Each is characterised by "
  + "the temperature at which it supplies or receives heat, and a duty at the temperature \\(T\\) can be "
  + "served only by a level at least \\(\\Delta T_\\mathrm{min}\\) hotter (heating) or colder (cooling).  "
  + "The thermodynamic worth of heat at \\(T\\) against surroundings at \\(T_0\\) is the Carnot factor "
  + "\\(1 - T_0/T\\); cold produced by a machine that evaporates at \\(T_\\mathrm{evap}\\) and condenses at "
  + "\\(T_\\mathrm{cond}\\) costs at least \\((T_\\mathrm{cond} - T_\\mathrm{evap})/T_\\mathrm{evap}\\) of "
  + "work per unit of heat removed.  The chapter gives the levels of the engine's utility catalogue and "
  + "the rule by which the engine assigns one to a duty, the saturation temperature of steam, the work "
  + "of refrigeration and of a heat pump, the working range of seven refrigerants, and the trade-off "
  + "between exchanger area and utility in heat recovery.  No price is shown: worth is stated as work per "
  + "unit of heat.";

export const UTILITIES_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Utility levels and the choice by temperature",
    body: "For the purpose of assigning it to a duty, a heating or cooling utility is defined by its "
      + "tier (heating or cooling), its mechanism (condensation, evaporation, or the sensible heat of a "
      + "circulating liquid) and its supply temperature \\(T_\\mathrm{in}\\).  The engine's catalogue, "
      + "data/standards/utilities/, holds nine such records; the figure draws each from its supply to "
      + "its return temperature, a single point for a condensing or evaporating medium.  For a duty at "
      + "the process temperature \\(T\\) the engine accepts a heating utility whose supply is at least "
      + "\\(\\Delta T_\\mathrm{min}\\) above \\(T\\) and a cooling utility whose supply is at least "
      + "\\(\\Delta T_\\mathrm{min}\\) below it (UtilityCatalogue::canServe, "
      + "src/thermo/utility/UtilityCatalogue.cpp), and of the records accepted it takes the one whose "
      + "supply temperature is closest to the duty (UtilityCatalogue::pickForDuty).  "
      + "\\(\\Delta T_\\mathrm{min}\\) is the key dTmin of the allocation report, 10 K when the case "
      + "does not give it (src/reporting/UtilityAllocationReport.cpp).  When none of the records passes, the "
      + "engine reports that none is adequate and the duty stays unassigned.  The rule differs in three "
      + "respects from the design rule of the textbooks, which takes the cheapest utility, or mix of "
      + "utilities, that keeps the temperature difference along the whole duty, read on the grand "
      + "composite curve.  (a) The engine compares no price: the closest level is taken, on the premise "
      + "that a level nearer to ambient temperature is the cheaper one; a record with a negative cost (a "
      + "credit) is never taken.  (b) Only the supply temperature is tested.  The return temperature of "
      + "a sensible medium (hot oil returning 80 K colder, cooling water 10 K warmer) is read by nothing "
      + "in the allocation, so a duty the medium could not serve at its return end still passes.  (c) "
      + "The duty has one temperature, the one its unit publishes, not an interval.  The figure and the "
      + "table under it apply the same two tests to the nine records in the page's arithmetic; they are "
      + "not a run of the engine.",
    formula: String.raw`T_\mathrm{in} \ge T + \Delta T_\mathrm{min}\ \ \text{(heating)}, \qquad T_\mathrm{in} \le T - \Delta T_\mathrm{min}\ \ \text{(cooling)}, \qquad m = \lvert T_\mathrm{in} - T \rvert\ \ \text{smallest}`,
    where: [
      { sym: "T_\\mathrm{in}", means: "The supply temperature of the utility: the key T_in of its record.", unit: "K" },
      { sym: "T", means: "The process temperature of the duty, as its unit publishes it.", unit: "K" },
      { sym: "\\Delta T_\\mathrm{min}", means: "The smallest temperature difference accepted between utility and process: the key dTmin, 10 K by default in the engine.", unit: "K" },
      { sym: "m", means: "The margin: the distance of the supply temperature from the duty.  Of the records that pass, the engine takes the one with the smallest margin.", unit: "K" },
    ],
  },
  {
    n: 2,
    title: "Carnot factor of heat",
    leadsTo: { tool: "what-is-exergy", toolLabel: "Exergy", stepTitle: "Exergy destruction",
      body: "That chapter defines the exergy of a heat against a dead state, the quantity the Carnot factor weighs, and what an irreversibility destroys of it." },
    body: "Heat \\(Q\\) available at the absolute temperature \\(T\\), with surroundings at \\(T_0\\), "
      + "yields in a reversible engine at most the work \\(Q\\,(1 - T_0/T)\\).  The factor "
      + "\\(1 - T_0/T\\) is the Carnot factor, the {@exergy|exergy} of the heat per unit of heat.  It is zero at "
      + "\\(T = T_0\\) and tends to 1 as \\(T\\) grows: equal quantities of heat at different "
      + "temperatures are equal in the first law and unequal in the second.  The factor ranks the "
      + "heating levels.  A level at a higher temperature carries more work-equivalent per unit of "
      + "heat, and serving with it a duty that a lower level could serve destroys the difference.  "
      + "Temperatures are absolute; \\(T_0\\) is a declared choice, 25 °C by default in the examples.  "
      + "For heat given up by a stream over a temperature interval the factor is integrated along the "
      + "interval, which the chapter on exergy does for whole streams.",
    formula: String.raw`\eta_\mathrm{C} = 1 - \frac{T_0}{T}, \qquad W_\mathrm{max} = Q\,\eta_\mathrm{C}`,
    where: [
      { sym: "\\eta_\\mathrm{C}", means: "The Carnot factor: the fraction of the heat that a reversible engine turns into work.  Between 0 and 1 for a source hotter than the surroundings.", unit: "-" },
      { sym: "T_0", means: "The absolute temperature of the surroundings to which the engine rejects heat.  A declared choice.", unit: "K" },
      { sym: "W_\\mathrm{max}", means: "The largest work a reversible engine delivers from the heat Q.", unit: "kW" },
      { sym: "Q", means: "The heat taken at T, as a rate.", unit: "kW" },
    ],
    note: "A bound for a reversible engine; no real engine reaches it.",
  },
  {
    n: 3,
    title: "Steam",
    body: "Steam is the usual heating medium from about 100 °C to about 250 °C because it condenses at "
      + "one temperature and gives up a large {@latent-heat|latent heat}.  The temperature of a steam level is the "
      + "{@saturation|saturation temperature} of water at the header pressure.  At a pressure set with a control the page reads it from the "
      + "engine's recorded saturation line: rows of the steam tables written by a recorded run of "
      + "tutorials/props/steam/steam05_rigid_tank_isochore, with the value between two adjacent rows taken linear in the "
      + "logarithm of the {@vapour-pressure|vapour pressure} against the reciprocal temperature.  The engine's water record "
      + "(data/standards/components/water.dat: the Wagner form of IAPWS SR1-86, reduced by 647.096 K "
      + "and 22.064 MPa) is valid from the {@triple-point|triple point}, 273.16 K, to the {@critical-point|critical point}.  The "
      + "catalogue's three steam records carry their temperatures as typed values: steamLP 2.5 bar and "
      + "400.3 K, steamMP 11 bar and 457.2 K, steamHP 41 bar and 525 K.  The engine's allocation reads "
      + "those values and does not recompute them from the pressure; Example 3 sets beside them the "
      + "saturation temperature the engine computes at each record's pressure (its steam tables, a recorded run).  The heat delivered per kilogram of steam condensed is the record's "
      + "dutyPerKg, the latent heat at the header pressure, typed in each record with a comment that "
      + "names steam tables and no table or page, the records' source lines citing Sinnott and Towler (2022) and "
      + "Ulrich and Vasudevan (2004) for the utility data as a whole: "
      + "2186 kJ/kg at 2.5 bar, 1991 kJ/kg at 11 bar, 1714 kJ/kg at 41 bar.  The latent heat falls as "
      + "the pressure rises and vanishes at the critical point.  The record headers give the working "
      + "ranges: low pressure for duties below about 120 °C, medium pressure for 130 to 175 °C, high "
      + "pressure above about 180 °C, and hot oil above about 250 °C.  Example 10 sets the engine's own "
      + "saturation states of water at the three supply temperatures beside the typed pressures and latent heats.",
    formula: String.raw`\ln\frac{p}{P_\mathrm{crit}} = \frac{T_\mathrm{crit}}{T_\mathrm{sat}}\sum_{i=1}^{6} a_i\,u^{e_i}, \qquad u = 1 - \frac{T_\mathrm{sat}}{T_\mathrm{crit}}`,
    where: [
      { sym: "p", means: "The saturation pressure of water at T_sat; the page solves the equation for the T_sat that gives the header pressure.", unit: "Pa" },
      { sym: "P_\\mathrm{crit}", means: "The critical pressure of water that reduces the equation, 22.064 MPa.", unit: "Pa" },
      { sym: "T_\\mathrm{crit}", means: "The critical temperature of water that reduces the equation, 647.096 K.", unit: "K" },
      { sym: "T_\\mathrm{sat}", means: "The saturation temperature: the temperature at which steam of the pressure p condenses.", unit: "K" },
      { sym: "a_i", means: "The six coefficients of the equation, as printed in the engine's water record.", unit: "-" },
      { sym: "u", means: "The reduced distance below the critical temperature.", unit: "-" },
      { sym: "e_i", means: "The six exponents of the equation: 1, 1.5, 3, 3.5, 4, 7.5.", unit: "-" },
    ],
  },
  {
    n: 4,
    title: "Hot oil, molten salt and fired heat",
    body: "Above the temperature of high-pressure steam, heat is carried as sensible heat by a liquid "
      + "circulated in a closed loop between a fired heater and the consumers.  The catalogue holds two "
      + "such records.  dowthermA: supply 623.15 K (350 °C), return 543.15 K (270 °C), loop pressure "
      + "5 bar.  hitecSalt: supply 773.15 K (500 °C), return 673.15 K (400 °C), 1.5 bar under a "
      + "nitrogen blanket; its record states that the salt freezes at 142 °C and that no part of the "
      + "loop may fall below 200 °C.  A sensible medium delivers per kilogram the product of its "
      + "specific heat and its temperature drop, the record's dutyPerKg: 196 kJ/kg for the oil over "
      + "80 K, 176 kJ/kg for the salt over 100 K, about a tenth of the latent heat of steam, and the "
      + "circulation is larger in that proportion.  The heat is delivered over the interval from supply "
      + "to return, not at one temperature: the mean temperature difference of the exchanger is set by "
      + "both ends, while the engine's test reads the supply end only.  By that test, at the default "
      + "\\(\\Delta T_\\mathrm{min}\\) of 10 K, the oil serves duties up to 340 °C and the salt up to "
      + "490 °C.  Above the salt the catalogue holds nothing: the heat is supplied directly in a fired "
      + "heater, whose temperature is an input in the examples of this chapter.",
    formula: String.raw`q = c_p\,(T_\mathrm{in} - T_\mathrm{out}), \qquad \dot m = \frac{Q}{q}`,
    where: [
      { sym: "q", means: "The heat a kilogram of the medium delivers between supply and return: the key dutyPerKg of its record.", unit: "J/kg" },
      { sym: "c_p", means: "The specific heat of the circulating liquid.", unit: "J/(kg K)" },
      { sym: "T_\\mathrm{out}", means: "The return temperature of the utility: the key T_out of its record.", unit: "K" },
      { sym: "\\dot m", means: "The mass flow of the medium that carries the duty Q.", unit: "kg/s" },
    ],
  },
  {
    n: 5,
    title: "Cooling water and air",
    body: "Heat above ambient temperature that no process stream can take is rejected to cooling water "
      + "or to air.  The catalogue's coolingWater record is a tower loop: supply 298.15 K (25 °C), "
      + "return 308.15 K (35 °C), 41.8 kJ/kg over the 10 K rise.  By the engine's test at the default "
      + "\\(\\Delta T_\\mathrm{min}\\) of 10 K it serves duties at 35 °C and above; the record's header "
      + "recommends it for process temperatures above about 40 °C.  Below that the catalogue offers "
      + "chilledWater (supply 280.15 K, 7 °C; return 12 °C), then the propylene-glycol brine "
      + "refrigerationPG (supply 273.15 K, 0 °C; return 5 °C), then evaporating ammonia.  The supply "
      + "temperature of a tower loop is not a constant of the plant: it follows the {@wet-bulb-temperature|wet-bulb "
      + "temperature} of the ambient air, which the chapter on cooling towers treats; an air cooler "
      + "rejects against the dry-bulb temperature.  Rejection near ambient temperature has a Carnot "
      + "factor near zero and needs no work beyond pumps and fans.  Every level below it is produced by "
      + "a refrigerating machine and is paid for in work.",
  },
  {
    n: 6,
    title: "Refrigeration: work per unit of cold",
    body: "A vapour-compression refrigerator evaporates its fluid at \\(T_\\mathrm{evap}\\), a few "
      + "kelvin below the cold it serves, and condenses it at \\(T_\\mathrm{cond}\\), above the "
      + "temperature of its heat sink, cooling water or air.  A reversible machine between those two "
      + "temperatures removes \\(T_\\mathrm{evap}/(T_\\mathrm{cond} - T_\\mathrm{evap})\\) units of heat "
      + "per unit of work: the Carnot {@coefficient-of-performance|coefficient of performance}.  The work per unit of cold is its "
      + "inverse.  It is zero when the evaporator reaches the condenser temperature (no machine is then "
      + "needed, and the example prints no number) and grows without bound as \\(T_\\mathrm{evap}\\) "
      + "falls.  A real machine reaches a fraction \\(\\varphi\\) of the Carnot value, the rest being "
      + "lost in the compressor and in the {@throttling|throttling} expansion; \\(\\varphi\\) belongs to the machine, "
      + "is measured or taken from its supplier, and is an input here.  The catalogue's ammonia record "
      + "(data/standards/utilities/refrigerationNH3.dat) derives its cost in this way and prints the "
      + "arithmetic: evaporation at 239.82 K, condensation taken at 308.15 K (the return temperature of "
      + "the cooling-water record, with no temperature difference in either exchanger), Carnot COP "
      + "3.5097, a declared fraction of 0.50, real COP 1.7549, hence 0.5698 units of electricity per "
      + "unit of cold.  The record calls its result a lower bound, since a real condenser condenses "
      + "above the cooling-water return.  The chilled-water record quotes a COP of about 4 to 5 for "
      + "cold at 7 to 12 °C.  Example 5 evaluates the same relations with a temperature difference at "
      + "the evaporator.",
    formula: String.raw`\mathrm{COP}_\mathrm{Carnot} = \frac{T_\mathrm{evap}}{T_\mathrm{cond} - T_\mathrm{evap}}, \qquad w = \frac{1}{\varphi\,\mathrm{COP}_\mathrm{Carnot}}`,
    where: [
      { sym: "\\mathrm{COP}_\\mathrm{Carnot}", means: "The coefficient of performance of a reversible refrigerator between the evaporating and the condensing temperature: heat removed per unit of work.", unit: "-" },
      { sym: "T_\\mathrm{evap}", means: "The absolute temperature at which the refrigerant evaporates: the temperature of the cold served minus the evaporator difference.", unit: "K" },
      { sym: "T_\\mathrm{cond}", means: "The absolute temperature at which the refrigerant condenses and the heat is rejected.", unit: "K" },
      { sym: "w", means: "The work per unit of cold of a machine that reaches the fraction φ of the Carnot COP.", unit: "kW per kW of cold" },
      { sym: "\\varphi", means: "The fraction of the Carnot COP the machine reaches.  An input; the value of a real machine is a measurement.", unit: "-" },
    ],
  },
  {
    n: 7,
    title: "Refrigerants and their temperature ranges",
    body: "The working range of a {@refrigerant|refrigerant} in a {@vapour-compression-cycle|vapour-compression cycle} is bounded by two of its "
      + "constants.  (a) Lower bound.  An evaporator kept at or above atmospheric pressure, so that air "
      + "cannot leak into the circuit, is no colder than the normal boiling point \\(T_\\mathrm{b}\\); "
      + "evaporation under vacuum goes lower at the price of that risk and of a larger suction volume.  "
      + "(b) Upper bound.  A fluid condenses only below its critical temperature \\(T_\\mathrm{c}\\), so "
      + "a fluid whose \\(T_\\mathrm{c}\\) lies below the temperature of the available heat sink cannot "
      + "reject its heat there.  It is condensed instead by a second refrigerant that evaporates below "
      + "that \\(T_\\mathrm{c}\\): the two circuits form a cascade.  The catalogue's component records "
      + "(data/standards/components/) give \\(T_\\mathrm{b}\\) and \\(T_\\mathrm{c}\\): ammonia 239.82 K "
      + "and 405.40 K; propane 231.02 K and 369.83 K; propylene 225.46 K and 365.57 K; ethane 184.55 K "
      + "and 305.32 K; ethylene 169.42 K and 282.34 K; methane 111.66 K and 190.56 K; nitrogen 77.35 K "
      + "and 126.20 K.  Ammonia, propane and propylene evaporate at atmospheric pressure down to -33, "
      + "-42 and -48 °C and condense against cooling water.  Ethane (to -89 °C) is critical at 32 °C, "
      + "below a cooling-water return of 35 °C, and ethylene (to -104 °C) at 9 °C: both are condensed "
      + "by a propane or propylene stage.  By the same two rules methane (to -161 °C, critical at "
      + "-83 °C) can be condensed by evaporating ethylene, 169.42 K against 190.56 K, and nitrogen (to "
      + "-196 °C, critical at -147 °C) by evaporating methane, 111.66 K against 126.20 K.  Between "
      + "cooling water and the direct refrigerants stand the secondary coolants of the catalogue, "
      + "chilled water and the propylene-glycol brine; the brine's record states that below -25 °C a "
      + "direct refrigerant is to be preferred.  Of the seven fluids the catalogue carries one as a "
      + "utility, refrigerationNH3.  The others are components without a utility record, so the "
      + "engine's allocation finds no level for a duty colder than 239.82 K less "
      + "\\(\\Delta T_\\mathrm{min}\\) and reports that none is adequate.",
    formula: String.raw`T_\mathrm{evap} \ge T_\mathrm{b}\ \ \text{(evaporator at or above 1 atm)}, \qquad T_\mathrm{cond} < T_\mathrm{c}`,
    where: [
      { sym: "T_\\mathrm{b}", means: "The normal boiling point of the refrigerant: its saturation temperature at 1 atm.  The key Tb of its component record.", unit: "K" },
      { sym: "T_\\mathrm{c}", means: "The critical temperature of the refrigerant, above which it does not condense.  The key Tc of its component record.", unit: "K" },
    ],
  },
  {
    n: 8,
    title: "Heat pumps",
    leadsTo: { tool: "heat-pump-cycle", toolLabel: "Heat pump", stepTitle: "The best a machine could do: the Carnot bound",
      body: "That chapter runs the cycle on the engine, defines the coefficient of performance and its Carnot bound, and shows where the work goes; this section uses the bound only to price the lift." },
    body: "A {@heat-pump|heat pump} serves a duty by raising heat from a source below it, and the price it asks per unit of heat "
      + "is set by the {@temperature-lift|temperature lift}: the condensing temperature minus the evaporating one, to which the "
      + "temperature difference of each of the two exchangers adds.  The {@coefficient-of-performance|coefficient of performance} "
      + "and its Carnot bound are founded in the chapter linked below; this section takes the bound, "
      + "\\(T_\\mathrm{cond}/(T_\\mathrm{cond} - T_\\mathrm{evap})\\), at a fraction \\(\\varphi\\) of its value as the "
      + "real machine and sets the result beside the other utilities of the ladder.  The heat delivered per unit of work "
      + "falls as the lift grows, so a heat pump serves where heat at low temperature is to be raised by some tens of "
      + "kelvin.  Example 7 raises heat from a source at 20 °C to 80 °C.",
    formula: String.raw`\mathrm{COP}_\mathrm{h} = \frac{T_\mathrm{cond}}{T_\mathrm{cond} - T_\mathrm{evap}}, \qquad T_\mathrm{evap} = T_\mathrm{src} - \Delta T_\mathrm{x}, \qquad T_\mathrm{cond} = T_\mathrm{del} + \Delta T_\mathrm{x}, \qquad \frac{Q_\mathrm{del}}{W} = \varphi\,\mathrm{COP}_\mathrm{h}`,
    where: [
      { sym: "\\mathrm{COP}_\\mathrm{h}", means: "The heating coefficient of performance of a reversible heat pump: heat delivered per unit of work.", unit: "-" },
      { sym: "T_\\mathrm{src}", means: "The absolute temperature of the heat source.", unit: "K" },
      { sym: "T_\\mathrm{del}", means: "The absolute temperature at which the heat is delivered.", unit: "K" },
      { sym: "\\Delta T_\\mathrm{x}", means: "The temperature difference in the evaporator and in the condenser, taken equal in the example.", unit: "K" },
      { sym: "Q_\\mathrm{del}", means: "The heat delivered at the condenser.", unit: "kW" },
      { sym: "W", means: "The work supplied to the compressor.", unit: "kW" },
    ],
  },
  {
    n: 9,
    title: "Heat recovery before the cold utility",
    leadsTo: { tool: "pinch-composite", toolLabel: "Pinch", stepTitle: "Minimum utility targets",
      body: "That chapter finds, for a whole set of streams, the least hot and cold utility any recovery network can reach and where the pinch lies: the trade-off of this section without the single-exchanger restriction." },
    body: "A hot stream that must be cooled and a colder process stream that must be heated exchange "
      + "heat before either meets a utility; each kilowatt exchanged saves one of hot utility and one "
      + "of cold.  The exchanger needs the area \\(A = Q/(U\\,\\Delta T_\\mathrm{lm})\\).  With "
      + "\\(\\Delta T_\\mathrm{min}\\) the smallest temperature difference accepted between the two "
      + "streams, a counter-current exchanger recovers at most "
      + "\\(\\mathrm{CP}_\\mathrm{min}\\,(T_\\mathrm{h,in} - T_\\mathrm{c,in} - \\Delta T_\\mathrm{min})\\), "
      + "and the area grows without bound as \\(\\Delta T_\\mathrm{min}\\) tends to zero, because the "
      + "{@log-mean-difference|log-mean difference} falls with it.  A small \\(\\Delta T_\\mathrm{min}\\) requires more area and saves "
      + "utility, a large one the reverse; {@heat-pinch|pinch analysis} sets this trade-off for a whole process.  "
      + "The engine's exchanger works the other way round: the area is the hardware, declared, and the outlet "
      + "temperatures and the duty are results.  Example 8 therefore reads the engine's RATING of one exchanger at eight "
      + "declared areas, and shows the smallest temperature difference falling as the area rises while the duty "
      + "flattens at the limit set by the smaller heat-capacity flow.  Heat that leaves a recovery exchanger below about the "
      + "cooling-water temperature plus \\(\\Delta T_\\mathrm{min}\\) can be given only to cooling water "
      + "or air.  For such low-grade heat the alternatives are the heat pump, computed above, and the "
      + "{@absorption-refrigeration|absorption chiller} and the organic Rankine cycle, which this chapter names and does not "
      + "compute.  \\(U\\) and the streams are the case's inputs: the example is a rating, not a design.",
    formula: String.raw`Q = U A\,\Delta T_\mathrm{lm}, \quad \Delta T_\mathrm{lm} = \frac{\Delta T_1 - \Delta T_2}{\ln(\Delta T_1/\Delta T_2)}, \quad Q_\mathrm{rec} = \mathrm{CP}_\mathrm{min}\,(T_\mathrm{h,in} - T_\mathrm{c,in} - \Delta T_\mathrm{min})`,
    where: [
      { sym: "U", means: "The {@overall-heat-transfer-coefficient|overall heat-transfer coefficient}.  An input; real values depend on the fluids and the exchanger.", unit: "kW/(m2 K)" },
      { sym: "A", means: "The heat-transfer area the duty needs.", unit: "m2" },
      { sym: "\\Delta T_\\mathrm{lm}", means: "The log-mean temperature difference of the counter-current exchanger.", unit: "K" },
      { sym: "\\Delta T_1", means: "The temperature difference between the streams at one end of the exchanger.", unit: "K" },
      { sym: "\\Delta T_2", means: "The temperature difference between the streams at the other end.", unit: "K" },
      { sym: "Q_\\mathrm{rec}", means: "The heat recovered between the two streams when the closer end reaches the minimum difference.", unit: "kW" },
      { sym: "\\mathrm{CP}_\\mathrm{min}", means: "The smaller of the two streams' heat-capacity flows (mass flow times specific heat).", unit: "kW/K" },
      { sym: "T_\\mathrm{h,in}", means: "The inlet temperature of the hot stream.", unit: "K" },
      { sym: "T_\\mathrm{c,in}", means: "The inlet temperature of the cold stream.", unit: "K" },
    ],
  },
  {
    n: 10,
    title: "Steam generation: critical pressure and feedwater",
    body: "In a steam power cycle the fraction of the heat added that becomes work is bounded by "
      + "\\(1 - T_\\mathrm{sink}/T_\\mathrm{steam}\\), and real cycles stay well below the bound.  The "
      + "bound rises with the temperature at which heat is added, and raising that temperature means "
      + "raising the pressure.  Water has a critical point, 647.096 K and 22.064 MPa (IAPWS), above "
      + "which liquid and vapour are not distinct.  A boiler above that pressure is supercritical: the "
      + "water does not boil, and the drum in which dissolved solids concentrate and from which a "
      + "blowdown removes them is absent, so the {@purity|purity} must be reached before the water enters.  In any "
      + "boiler the feedwater is demineralised, deaerated and chemically conditioned, because "
      + "dissolved solids deposit on the heated tubes, which then overheat; silica and salts are "
      + "carried over with the steam to the turbine; and dissolved oxygen and carbon dioxide corrode "
      + "the metal.  A subcritical drum boiler removes the concentrated water by a small continuous "
      + "blowdown.  The statements on water chemistry are text: the page computes none of them and "
      + "gives no limit value.  The next two sections read the engine on water at the boiler's states and on the "
      + "{@ph|pH} of pure water.",
    formula: String.raw`\eta_\mathrm{max} = 1 - \frac{T_\mathrm{sink}}{T_\mathrm{steam}}`,
    where: [
      { sym: "\\eta_\\mathrm{max}", means: "The Carnot bound on the fraction of the heat added to the steam that becomes work.  A real cycle is lower.", unit: "-" },
      { sym: "T_\\mathrm{sink}", means: "The absolute temperature at which the cycle rejects heat (the condenser).  An input.", unit: "K" },
      { sym: "T_\\mathrm{steam}", means: "The absolute temperature at which heat is added to the steam.  An input.", unit: "K" },
    ],
  },
  {
    n: 11,
    title: "Boiling and its absence: water below and above the critical pressure",
    body: "The engine's reference equation of water (IAPWS-95) prices the states a boiler passes through.  At the supply "
      + "temperature of a steam record it gives the saturation pressure and the enthalpies of the saturated liquid and "
      + "vapour, so the {@latent-heat|latent heat} is their difference.  Along the {@saturation|saturation} line toward "
      + "the {@critical-point|critical point} the latent heat shrinks and the densities of the two phases approach each "
      + "other, until the two are one.  On a subcritical isobar the heated water boils: the density drops between the "
      + "liquid state and the vapour state by a large factor at one temperature.  On a supercritical isobar the density "
      + "and the heat capacity vary continuously with the temperature, the heat capacity passes through a maximum near "
      + "the temperature at which the water crosses from liquid-like to vapour-like, and no state is two-phase.  The "
      + "supercritical boiler passes the water through as one phase, which is why the purity of the "
      + "feedwater matters before the water enters.  Example 11 prints the rows.",
    formula: String.raw`\Delta h_\mathrm{vap} = h_\mathrm{V} - h_\mathrm{L}, \qquad \Delta h_\mathrm{vap} \to 0 \ \text{and}\ \rho_\mathrm{L} - \rho_\mathrm{V} \to 0 \ \text{as}\ T \to T_\mathrm{crit}`,
    where: [
      { sym: "\\Delta h_\\mathrm{vap}", means: "The specific latent heat of vaporisation at the saturation temperature, from the engine's two enthalpies.", unit: "J/kg" },
      { sym: "h_\\mathrm{V}", means: "The specific enthalpy of the saturated vapour, from the engine's run.", unit: "J/kg" },
      { sym: "h_\\mathrm{L}", means: "The specific enthalpy of the saturated liquid, from the engine's run.", unit: "J/kg" },
      { sym: "\\rho_\\mathrm{L}", means: "The density of the saturated liquid.", unit: "kg/m3" },
      { sym: "\\rho_\\mathrm{V}", means: "The density of the saturated vapour.", unit: "kg/m3" },
      { sym: "T_\\mathrm{crit}", means: "The critical temperature of water, where the two phases become one.", unit: "K" },
    ],
  },
  {
    n: 12,
    title: "The pH of pure water",
    body: "Ultrapure water is water with almost nothing dissolved, and its {@ph|pH} is set by the ionisation of water itself.  "
      + "The engine solves the pH of pure water from {@electroneutrality|electroneutrality}: the hydrogen-ion and "
      + "hydroxide-ion {@molality|molalities} are equal, and the ionisation constant of water at the temperature fixes their "
      + "product.  The neutral pH is therefore half of pK_w, and pK_w falls as the temperature rises, so the pH of "
      + "pure water is 7 at 25 °C only.  Water open to air takes up carbon dioxide and oxygen, and the engine's "
      + "{@speciation|speciation} of air-saturated water at 25 °C gives the pH that carbonic acid alone sets and the dissolved-oxygen "
      + "molality that a {@deaerator|deaerator} removes.  Example 12 prints the rows.  The values are the engine's own and claim "
      + "no measured anchor; limits on cation conductivity, oxygen and silica in boiler water belong to a boiler-water "
      + "standard and are not given here.",
    formula: String.raw`\mathrm{pH}_\mathrm{neutral} = \tfrac{1}{2}\,\mathrm{p}K_\mathrm{w}`,
    where: [
      { sym: "\\mathrm{pH}_\\mathrm{neutral}", means: "The pH of pure water, at which the H+ and OH- activities are equal.", unit: "-" },
      { sym: "\\mathrm{p}K_\\mathrm{w}", means: "Minus the base-10 logarithm of the ionisation constant of water at the temperature.", unit: "-" },
    ],
  },
];

export const UTILITIES_QUIZ: readonly QuizQuestion[] = [
  {
    id: "carnot-ranks", steps: [2],
    q: "Two streams carry the same heat.  Which can deliver more work in a reversible engine rejecting to the same ambient?",
    options: [
      "The hotter one, because its Carnot factor 1 - T0/T is larger",
      "The colder one, because it has more heat to give",
      "Neither: the first law makes them equal",
      "The one with the larger mass flow",
    ],
    correct: 0,
    feedback: "The first law counts the heat alike; the second law weights it by 1 - T0/T (section Carnot factor of heat).",
  },
  {
    id: "cold-costs-work", steps: [6],
    q: "What happens to the ideal work per kW of cold as the refrigerated temperature falls further below ambient?",
    options: [
      "It rises, and without bound as the temperature approaches absolute zero",
      "It stays constant",
      "It falls, because the heat to remove is smaller",
      "It is zero for any reversible machine",
    ],
    correct: 0,
    feedback: "The ideal work is (T_cond - T_evap)/T_evap per unit of cold, which grows as T_evap falls (section Refrigeration: work per unit of cold).",
  },
  {
    id: "area-vs-utility", steps: [9],
    q: "In the recovery exchanger, what does a smaller minimum approach do?",
    options: [
      "Recovers more heat but needs more area",
      "Recovers more heat with less area",
      "Recovers less heat and needs less area",
      "Changes nothing: the area is fixed by the duty",
    ],
    correct: 0,
    feedback: "Q = CPmin (Th,in - Tc,in - dTmin) grows as dTmin falls, and the log-mean difference shrinks with it, so the area grows; the engine's rating of one exchanger at rising areas shows the same (section Heat recovery before the cold utility, Example 8).",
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
    feedback: "Steam condenses at one temperature for a given pressure, the saturation temperature; the page reads it from the engine's recorded saturation line of the steam tables (section Steam).",
  },
  {
    id: "why-pure-water", steps: [10],
    q: "Why does a supercritical boiler need feedwater at least as pure as a subcritical drum boiler's?",
    options: [
      "The water never boils and the boiler lacks a drum to blow down, so dissolved solids cannot leave by blowdown and can deposit or reach the turbine",
      "Supercritical water dissolves nothing, so impurities are harmless",
      "Because pure water has a higher critical temperature",
      "Because ambient temperature is lower in a supercritical plant",
    ],
    correct: 0,
    feedback: "A drum boiler concentrates solids in the drum and removes them by blowdown; above the critical pressure the water never boils, so the purity must be reached before the water enters (section Steam generation: critical pressure and feedwater).",
  },
  {
    id: "supercritical-isobar", steps: [11],
    q: "Heated at constant pressure above the critical pressure, how does the density of water change with the temperature?",
    options: [
      "Continuously, with no state in which liquid and vapour coexist",
      "By a jump at one temperature, where the water boils",
      "It stays constant",
      "It rises, because the heat capacity falls",
    ],
    correct: 0,
    feedback: "Above the critical pressure the engine's rows change smoothly and none is two-phase, so no boiling occurs and no drum separates a liquid from a vapour (section Boiling and its absence).",
  },
  {
    id: "neutral-ph-moves", steps: [12],
    q: "At 250 °C, what is the neutral pH of pure water as the engine solves it?",
    options: [
      "Below 7, because the ionisation constant of water grows with temperature",
      "Exactly 7, because H+ and OH- are equal",
      "Above 7, because the water is hot",
      "Undefined above 100 °C",
    ],
    correct: 0,
    feedback: "The H+ and OH- molalities stay equal, but their product grows with temperature, so neutrality lies at a lower pH (section The pH of pure water).",
  },
];

export const UTILITIES_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "selection-is-page-arithmetic",
    title: "Selection rule evaluated by the page",
    body: "The page applies the two tests of UtilityCatalogue (supply temperature against the duty "
      + "with dTmin; smallest margin) to its transcription of nine records of data/standards/utilities/.  "
      + "The engine applies them to the utilities available to a case and to the temperature each unit "
      + "publishes, and writes the allocation of a flowsheet in the case's utility reports.  No price "
      + "is compared by either.",
  },
  {
    id: "inputs-not-facts",
    title: "Utility levels entered as inputs",
    body: "The temperatures of the thermal oil and of the fired heater in Example 4, the header "
      + "pressures, the fraction of the Carnot COP, the exchanger differences and the heat-transfer "
      + "coefficient are inputs whose defaults are placeholders.  The page states no price: the "
      + "catalogue's costs are declared assumptions of its records, and worth is shown as work per unit "
      + "of heat or of cold.",
  },
  {
    id: "record-headers",
    title: "Record headers and supply temperatures",
    body: "The header of dowthermA.dat names duties up to about 370 °C and that of hitecSalt.dat up to "
      + "about 530 °C, while their supply temperatures are 350 °C and 500 °C.  The engine reads the "
      + "supply temperature, not the header: at the default dTmin the oil serves duties up to 340 °C "
      + "and the salt up to 490 °C.",
  },
  {
    id: "ideal-bounds",
    title: "Carnot bounds",
    body: "Real engines, refrigerators and heat pumps fall below the reversible limit, and the "
      + "efficiency of a real steam cycle is not the Carnot factor of its steam temperature.  The "
      + "chapter shows how the bound moves with temperature, not what a plant achieves.",
  },
  {
    id: "recovery-toy",
    title: "Single-exchanger recovery example",
    body: "It exchanges one hot stream with one cold stream and sends the rest to cooling water.  It "
      + "does not find the pinch of a process, does not cost area, and does not compute absorption "
      + "chillers or organic Rankine cycles, which it only names.",
  },
  {
    id: "chemistry-is-text",
    title: "Feedwater chemistry",
    body: "The values of the last two sections are the engine's runs on water and on pure water.  The statements on deposits, silica carry-over, corrosion by oxygen and carbon dioxide, "
      + "demineralisation, deaeration and blowdown are general engineering knowledge written as text; "
      + "nothing is computed and no limit value is given, since the permitted levels depend on the "
      + "boiler and on its operator's standard.  A boiler-water standard is the place to read them.",
  },
];
