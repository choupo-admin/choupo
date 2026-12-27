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
  vacuumSystemLesson -- the text of the chapter `vacuum-system` (BACKLOG C777).
  One column head at 0.10 bar is followed from its vapor to the atmosphere.
  Results of runs come from vacuumSystemFacts.ts; the leak, the efficiencies and
  the hours are declared there and named as such here.  Every comparison of
  arrangements is a statement about this balance, never a rule of selection.
  tests/vacuumSystem.test.ts holds the words to the recorded rows.
\*---------------------------------------------------------------------------*/

import {
  AIR, BEST_DEEP, BEST_SPLIT, CASE, COST, EQUAL, EQUAL_DEEP, HAND, LEAK_WARM, PROPS, PUMP, P_COL, STEAM_KW, STREAM, TRAINS, XYLENE,
  carried, deep, f, k, leak, leg, money, perLoad, psat, split, vent, ventCost, waterPressure,
} from "./vacuumSystemFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const VACUUM_TITLE = "The vacuum system of a column";

const bar = (p: number, d = 2): string => f(p / 1e5, d);
const v316 = vent(316), v303 = vent(303), v313 = vent(313), v298 = vent(298), v293 = vent(293), one = TRAINS.one, two = TRAINS.two, half = leak(0.5), base = leak(1), twice = leak(2);
/** The declaration that stands beside every comparison of arrangements. */
export const SAME = "in this balance, with the same three assumed efficiencies in every stage";

export const VACUUM_OPENING = `A distillation column runs at ${bar(P_COL)} bar.  Its condenser turns ${k(STREAM.distillate.kg, 4)} kg/h of vapor into liquid.  Why does the column still need ${f(CASE.steam, 1)} kg/h of steam to stay at that pressure?  `
  + "The answer is a small stream of gas that no condenser can hold.  This chapter finds how large it is, takes it to the atmosphere, and counts what each way of doing so consumes.";

export const VACUUM_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What is left to pump",
    defines: [{ id: "suction-load", name: "Suction load", terms: ["suction load", "suction loads"] }],
    body: "A vacuum system removes what does not condense, and nothing else.  The gas that reaches its inlet is the suction load.\n\n"
      + "The vacuum itself is made by the condenser.  A kilogram of vapor that becomes liquid leaves almost no volume behind, so the pressure stays low without any pump.  Air is different.  It enters through small leaks and never becomes liquid.  If nobody took it out, it would collect in the condenser and the pressure would rise hour after hour.\n\n"
      + `The figure follows one column whose overhead is water vapor with a little air.  Read it from left to right.  ${k(STREAM.overhead.kg, 4)} kg/h leave the top of the column.  The main condenser takes out almost all of it.  A second, smaller condenser cools what is left.  Only ${f(STREAM.load.kg, 1)} kg/h go on, ${f(100 * STREAM.load.kg / STREAM.overhead.kg, 2)} % of the vapor.  From there two steam ejectors lift the gas to the atmosphere, with a condenser after each.\n\n`
      + "Follow the pressure too.  It is the same up to the first ejector, and it climbs only in the ejectors.  The flow falls in the condensers.  These two facts are the plan of the whole chapter: condense what can condense, and compress what is left.\n\n"
      + "The overhead is water because the engine can price steam, air and water together in one set of data.  With an organic overhead the plan is the same.  The amounts change, and section 3 shows how.",
    leadsTo: { tool: "column-design", toolLabel: "Column design", stepTitle: "Column pressure and the condenser coolant",
      body: "Why run a column under vacuum at all?  That section shows how the pressure sets the temperatures of the column." },
  },
  {
    n: 2,
    title: "How much air gets in",
    defines: [{ id: "air-leakage", name: "Air leakage", terms: ["air leakage"] }],
    body: "Nobody can calculate a leak from a drawing.  A designer declares one, and a test measures it before start-up.  Air leakage is the air that enters a vessel under vacuum through flanges, seals and welds.\n\n"
      + `This chapter declares ${f(AIR.kg, 2)} kg/h.  How certain is such a number?  Published estimates for the same vessel differ by about a factor of ten.  A declared leak is therefore a choice, and it needs a check.\n\n`
      + `What can be calculated is the flow through a known hole.  The figure shows it.  In the first plot the flow grows in proportion to the area: ${f(HAND.kghPerMm2, 2)} kg/h for each square millimeter of an ideal hole.  The declared leak is a hole of ${f(HAND.holeMm2, 1)} mm².  In the second plot the area is fixed and the pressure in the column changes.  Start at the right, at atmospheric pressure, and go left.  The flow grows at first.  Below ${bar(HAND.criticalPa)} bar it stops growing.  The air passes the hole at the speed of sound, and it cannot know how low the pressure is on the other side.\n\n`
      + "So a deeper vacuum does not leak more.  This is the rule for every column below about half an atmosphere.  The air inside is still a fluid like any other: its {@mean-free-path|free path} at 0.1 bar is under a thousandth of a millimeter, and the {@knudsen-number|Knudsen number} of a pipe is tiny.\n\n"
      + `The test uses the same fact.  Take the column down to its pressure, close it, and watch the gauge.  The leak is constant, so the pressure rises along a straight line.  For ${f(AIR.kg, 2)} kg/h and a volume of ${HAND.volume} m³ the rise is ${f(HAND.risePaPerS * 0.6, 1)} mbar each minute.\n\n`
      + "The leak is not always the only gas.  Air dissolved in the feed and light products of decomposition arrive with it.  They do not show in a test of a cold, empty column.  They are not in the numbers of this chapter.",
    formula: String.raw`\dot m = A\, P_0 \sqrt{\frac{\gamma M}{R T_0}} \left(\frac{2}{\gamma + 1}\right)^{\frac{\gamma + 1}{2(\gamma - 1)}} \qquad \frac{\mathrm{d}P}{\mathrm{d}t} = \frac{\dot m}{M}\, \frac{R T}{V}`,
    where: [
      { sym: "\\dot m", means: "Air that enters.", unit: "kg/s" },
      { sym: "A", means: "Area of an ideal hole; a real hole is larger for the same flow.", unit: "m2" },
      { sym: "P_0", means: "Pressure of the air outside.", unit: "Pa" },
      { sym: "T_0", means: "Temperature of the air outside, 293.15 K.", unit: "K" },
      { sym: "\\gamma", means: "Ratio of the heat capacities of air, 1.4.", unit: "-" },
      { sym: "M", means: "Molar mass of the air.", unit: "kg/mol" },
      { sym: "R", means: "Gas constant, 8.314.", unit: "J/(mol K)" },
      { sym: "P", means: "Pressure in the closed column.", unit: "Pa" },
      { sym: "t", means: "Time since the column was closed.", unit: "s" },
      { sym: "T", means: "Temperature of the gas in the column.", unit: "K" },
      { sym: "V", means: "Volume of the column with its pipes and vessels.", unit: "m3" },
    ],
    leadsTo: { tool: "laval-nozzle", toolLabel: "The Laval nozzle", stepTitle: "Isentropic flow and the choked throat",
      body: "The first formula comes from there, with the reason why the flow stops growing." },
  },
  {
    n: 3,
    title: "The air never travels alone",
    body: "Air leaves a condenser saturated with vapor, and the temperature decides how much vapor that is.\n\n"
      + "The gas and the liquid part in equilibrium.  The vapor in the gas has the {@vapour-pressure|vapor pressure} of the liquid at that temperature.  The air has the rest of the pressure.  Moles go as {@partial-pressure|partial pressures}, so their ratio gives the vapor that each mole of air takes with it.\n\n"
      + `At ${bar(P_COL)} bar and 303 K this ratio is ${f(carried(psat(303)), 2)}.  At 316 K it is ${f(v316.water / (1 - v316.water), 1)}.  The air is the same in both cases.  The suction load is ${f(v303.load, 1)} kg/h in the first and ${f(v316.load, 1)} in the second.\n\n`
      + "The figure shows the load against the temperature of the gas.  The gray band is the air, and it is flat.  The blue part is water.  Go to the right.  The curve bends upward and becomes a wall.  At the wall the vapor pressure of the water equals the pressure of the column.  Nothing is left for the air, and no amount of gas could carry it out.\n\n"
      + `An organic liquid follows the same formula.  Take p-xylene at 303 K.  Its vapor pressure is ${f(PROPS.psatXylene303 / psat(303), 2)} times that of water, so each mole of air carries fewer moles: ${f(XYLENE.n, 2)}.  But a mole of it weighs ${f(PROPS.xyleneMolarMass, 0)} g.  The air would take ${f(XYLENE.kg, 1)} kg/h of xylene, against ${f(STREAM.load.kmol * STREAM.load.water * AIR.waterMolarMass, 1)} kg/h of water.  The liquid that condenses after the ejectors would then hold an organic, and it would have to be treated.`,
    formula: String.raw`\begin{gathered}\frac{n_\mathrm{v}}{n_\mathrm{a}} = \frac{p_\mathrm{sat}(T)}{P - p_\mathrm{sat}(T)} \\[4pt] \dot m_\mathrm{load} = \dot m_\mathrm{a} \left(1 + \frac{n_\mathrm{v}}{n_\mathrm{a}}\, \frac{M_\mathrm{v}}{M_\mathrm{a}}\right)\end{gathered}`,
    where: [
      { sym: "n_\\mathrm{v}, n_\\mathrm{a}", means: "Moles of vapor and of air in the gas that leaves the condenser.", unit: "mol/s" },
      { sym: "p_\\mathrm{sat}(T)", means: "Vapor pressure of the liquid at the temperature T of the gas.", unit: "Pa" },
      { sym: "P", means: "Pressure of the column.", unit: "Pa" },
      { sym: "\\dot m_\\mathrm{load}", means: "Suction load.", unit: "kg/h" },
      { sym: "\\dot m_\\mathrm{a}", means: "Air in it.", unit: "kg/h" },
      { sym: "M_\\mathrm{v}, M_\\mathrm{a}", means: "Molar masses of the vapor and of the air.", unit: "g/mol" },
    ],
    leadsTo: { tool: "condensing-through-air", toolLabel: "Condensing through air", stepTitle: "The vent, the cold corner and the ejector",
      body: "The same ratio on the condenser of a turbine.  That chapter also shows how the air slows the condensation, which is left out here." },
  },
  {
    n: 4,
    title: "Condense before compressing",
    defines: [{ id: "vent-condenser", name: "Vent condenser", terms: ["vent condenser", "vent condensers"] }],
    body: "Vapor that is condensed at the column needs no compression.  A vent condenser is a small condenser that cools the gas once more before the ejectors.\n\n"
      + `In the figure each bar is one run with the vent gas at another temperature.  The upper part of a bar is the steam of the second stage.  It never changes, because the condenser between the stages gives it the same gas every time.  The lower part is the steam of the first stage.  It falls with the load: from ${f(v316.steam1, 0)} kg/h with no vent condenser to ${f(v303.steam1, 0)} at 303 K.\n\n`
      + `What does the cooling cost?  Cooling water enters at ${f(COST.coolingInK, 0)} K, and the engine allows it to bring a gas to within ten degrees of that, 308.15 K.  Colder gas needs chilled water, whose energy costs ten times as much.  Even so, the total falls all the way: ${f(ventCost(v316), 2)} EUR/h at 316 K, ${f(ventCost(v313), 2)} at 313 and ${f(ventCost(v303), 2)} at 303.\n\n`
      + `Now look at the last step.  From 298 to 293 K the total falls by only ${f(ventCost(v298) - ventCost(v293), 2)} EUR/h, about ${k((ventCost(v298) - ventCost(v293)) * COST.hours, 2)} EUR in a year.  That does not buy much of a condenser.  The rule: the first degrees below the main condenser pay the most.  The case stops at 303 K.\n\n`
      + "The rule has an exception.  A vapor that turns solid on a cold wall closes the passage.  Then the temperature is set by the freezing point, whatever the steam costs.",
    leadsTo: { tool: "utilities-heat-quality", toolLabel: "Heating and cooling utilities", stepTitle: "Cooling water and air",
      body: "Where the temperature of the cooling water comes from, and what lies below it." },
    note: "In the engine: the vent condenser is a `condenser` with `outletT`, followed by an `isothermalFlash` that parts gas and liquid.  The prices are the `utilities` records of the catalogue, and each of them calls itself an assumption.",
  },
  {
    n: 5,
    title: "One ejector stage",
    body: "An ejector buys pressure with steam, and the price rises steeply near the limit of a stage.\n\n"
      + "Steam at 8 bar leaves a nozzle at very high speed.  It drags the gas along, and the mixture slows down in a widening tube, where its speed turns into pressure.  Nothing moves but the fluids.  Two numbers describe a stage.  The entrainment ratio is the load divided by the steam.  The compression ratio is the outlet pressure divided by the inlet pressure.\n\n"
      + `Can one stage take the load from ${bar(P_COL)} bar to the atmosphere?  In this balance, yes, with ${f(one.total, 1)} kg/h of steam.  That is ${f(perLoad(one.total), 1)} kg for each kilogram of load.\n\n`
      + `The figure shows the steam against the pressure at the outlet.  It starts gently.  Then it turns upward, and it never crosses the dashed line at ${bar(one.pZero[0]!)} bar.  That is the pressure the stage would reach with steam alone and no load at all.  At the atmosphere the stage works at ${f(100 * one.share[0]!, 0)} % of it.\n\n`
      + "The curve belongs to a balance with three assumed efficiencies, and it is not the curve of a machine.  A handbook gives a sense of the distance.  It treats a similar calculation, with mixing in a tube of constant area.  Measured ratios are about 90 percent of the calculated ones, and that method is useful up to a compression ratio of about 10.  This single stage is at that limit.  The handbook leaves the final choice to the manufacturer.",
    formula: String.raw`\omega = \frac{\dot m_\mathrm{load}}{\dot m_\mathrm{s}} \qquad r = \frac{P_\mathrm{out}}{P_\mathrm{in}}`,
    where: [
      { sym: "\\omega", means: "Entrainment ratio.", unit: "-" },
      { sym: "\\dot m_\\mathrm{load}", means: "Suction load.", unit: "kg/h" },
      { sym: "\\dot m_\\mathrm{s}", means: "Steam to the nozzle, called motive steam.", unit: "kg/h" },
      { sym: "r", means: "Compression ratio.", unit: "-" },
      { sym: "P_\\mathrm{in}, P_\\mathrm{out}", means: "Pressures at the inlet of the load and at the outlet of the stage.", unit: "Pa" },
    ],
    leadsTo: { tool: "laval-nozzle", toolLabel: "The Laval nozzle", stepTitle: "The steam ejector",
      body: "What happens inside: the nozzle, the mixing and the widening tube, each with its efficiency." },
  },
  {
    n: 6,
    title: "Two stages and the condenser between them",
    defines: [{ id: "intercondenser", name: "Intercondenser", terms: ["intercondenser", "intercondensers"] }],
    body: "The saving comes from the condenser between the stages.  Two stages alone save nothing here.\n\n"
      + `Look at the first two bars of the figure.  One stage takes ${f(one.total, 0)} kg/h of steam.  Two stages without a condenser take ${f(TRAINS.twoBare.total, 0)}.  Why more?  The second stage has to lift the load and also the ${f(TRAINS.twoBare.steam[0]!, 0)} kg/h of steam that the first stage added.\n\n`
      + `An intercondenser is a condenser between two ejector stages.  The steam of the first stage is water, and at ${bar(37000)} bar cooling water can condense it.  In the third bar ${f(two.condensed[0]!, 1)} kg/h leave as liquid, and the second stage takes ${f(two.steam[1]!, 0)} kg/h instead of ${f(TRAINS.twoBare.steam[1]!, 0)}.  The whole set uses ${f(two.total, 1)} kg/h.\n\n`
      + `The last two bars repeat the lesson with three stages.  Without condensers the steam grows again.  With two of them it falls to ${f(TRAINS.three.total, 0)} kg/h, a small gain over two stages.\n\n`
      + `These are results ${SAME}.  They compare arrangements in one calculation.  They do not select a machine.\n\n`
      + `The liquid of the intercondenser needs a way out.  It stands at ${bar(37000)} bar, and the drain at 1.01.  A plain pipe does it, if it is tall enough for the weight of the water in it to make up the difference: ${f(leg(37000), 1)} m.  It is called a barometric leg.  This water has touched the vapor of the column.  With an organic overhead it is a waste water.`,
    formula: String.raw`z = \frac{P_\mathrm{atm} - P_\mathrm{c}}{\rho\, g}`,
    where: [
      { sym: "z", means: "Least height of the pipe that drains the condenser.", unit: "m" },
      { sym: "P_\\mathrm{atm}", means: "Pressure of the atmosphere.", unit: "Pa" },
      { sym: "P_\\mathrm{c}", means: "Pressure in the condenser.", unit: "Pa" },
      { sym: "\\rho", means: "Density of the water at 313 K.", unit: "kg/m3" },
      { sym: "g", means: "Acceleration of gravity, 9.81.", unit: "m/s2" },
    ],
    leadsTo: { tool: "effluent-treatment", toolLabel: "Liquid effluents", stepTitle: "The first step is not a treatment",
      body: "What to do with a water that holds some of the product." },
  },
  {
    n: 7,
    title: "Where to put the pressure between the stages",
    body: "The pressure between the stages has a lower limit and a flat best value.\n\n"
      + `In the figure the two thin lines are the steam of each stage, and the thick one is their sum.  Start at the left, at ${bar(12000)} bar.  The first stage has little to do and uses ${f(split(12000).steam1, 0)} kg/h.  The second uses ${f(split(12000).steam2, 0)}.  The condenser between them condenses nothing.  Why?  The water in the gas has a partial pressure of ${bar(waterPressure(split(12000).steam1, 12000), 3)} bar, and water at 313 K has a vapor pressure of ${bar(psat(313), 3)}.  The gas is still above its {@dew-point|dew point}.\n\n`
      + `That is the lower limit: the partial pressure of the steam must exceed the vapor pressure at the temperature of the condenser.  A little further right the condenser wakes up, and the total falls fast.  At ${bar(20000)} bar it is ${f(split(20000).total, 0)} kg/h, half of what it was.\n\n`
      + `Then the curve becomes flat.  Between ${bar(35000)} and ${bar(40000)} bar the total stays within ${f(Math.max(split(35000).total, split(40000).total) - BEST_SPLIT.total, 1)} kg/h of the least of these runs, ${f(BEST_SPLIT.total, 1)}.  A designer has freedom there and can give it to something else, such as a warmer cooling water in summer.\n\n`
      + `Two equal ratios would put the pressure at ${bar(EQUAL)} bar.  The best is higher.  The condenser takes out the steam of the first stage, so a little more of it is no burden for the second.  The first stage can do more of the work: a ratio of ${f(CASE.stage1.ratio, 1)} against ${f(CASE.stage2.ratio, 1)}.  A higher pressure also leaves less water in the gas that goes on.`,
    formula: String.raw`y_\mathrm{w}\, P_\mathrm{m} > p_\mathrm{sat}(T_\mathrm{c})`,
    where: [
      { sym: "y_\\mathrm{w}", means: "Mole fraction of water in the gas that leaves the first stage.", unit: "-" },
      { sym: "P_\\mathrm{m}", means: "Pressure between the stages.", unit: "Pa" },
      { sym: "p_\\mathrm{sat}(T_\\mathrm{c})", means: "Vapor pressure of water at the temperature of the intercondenser.", unit: "Pa" },
    ],
    leadsTo: { tool: "compression", toolLabel: "Gas compression", stepTitle: "Staging with intercooling and the optimum ratio per section",
      body: "In a compressor equal ratios are the best.  That section shows why, and the difference is that a cooler there removes heat and here it removes mass." },
  },
  {
    n: 8,
    title: "Deeper vacuum: a condenser that has nothing to do",
    body: `At 20 mbar the pressure that an equal split asks for is too low for the first condenser.\n\n`
      + `One stage no longer reaches the atmosphere.  From 20 mbar its outlet pressure stops at ${bar(deep(20000).pZero[0]!, 3)} bar, however much steam it gets.  Two stages can do it, with ${f(deep(20000).total, 0)} kg/h of steam.  This time the load is dry air, the same ${f(AIR.kg, 2)} kg/h.\n\n`
      + `Now try three stages with equal ratios.  The first would deliver at ${bar(EQUAL_DEEP, 3)} bar.  Water at 313 K has a vapor pressure of ${bar(psat(313), 3)} bar.  Even a gas of pure steam would hardly condense there.\n\n`
      + `The figure shows seven sets of three stages as ladders.  Each step is one stage.  A filled dot is a condenser that condenses something, and an open one only cools.  With the first condenser at ${bar(10000)} bar the set uses ${f(deep(10000, 32000).total, 0)} kg/h, more than two stages.  Raise that pressure and the total falls.  The least of these runs is ${f(BEST_DEEP.total, 1)} kg/h, with the first condenser at ${bar(BEST_DEEP.pressures[0]!)} bar.  Beyond it the first stage works too hard and the total rises again.\n\n`
      + "The rule: in a deep vacuum let the first stage deliver where a condenser can work.  If it cannot get that far, it delivers straight into the next stage, with no condenser between.\n\n"
      + "There is a floor to these calculations.  Below 6.1 mbar water at equilibrium is ice, and the expanding steam would freeze.  The engine's ejector refuses to go there.",
    leadsTo: { tool: "laval-nozzle", toolLabel: "The Laval nozzle", stepTitle: "Practical notes",
      body: "How real sets behave at a deep vacuum, and what wet steam does to a nozzle." },
    note: "The three steam flows are found together by a `designSpec` with three targets.  It needs a fair start: from a poor one a flow runs to its bound, and the run ends with an error.",
  },
  {
    n: 9,
    title: "Off design: the pressure is what gives",
    body: "A warning first.  The numbers of this section are the same balance with the same efficiencies and the steam of each stage held at its design flow.  A real ejector has a fixed throat and its own tested curve.  It can lose its jet at once when the pressure behind it grows too high.  These numbers show a direction, and no more.\n\n"
      + "Nobody turns the steam of an ejector up and down.  Its nozzle passes the same flow whatever the load.  So when the leak changes, something else must give, and that is the pressure of the column.\n\n"
      + `The figure shows it.  With the declared leak the column stands at ${bar(base.p)} bar.  With twice the leak it rises to ${bar(twice.p)} bar.  Water boils there at ${f(twice.boils, 0)} K instead of ${f(base.boils, 0)}.  For a product that breaks down when it is hot, those ${f(twice.boils - base.boils, 0)} degrees at the top, and more at the bottom, are the damage that a bad gasket does.\n\n`
      + `Half the leak gives ${bar(half.p, 3)} bar, a deeper vacuum than was asked for.  Look at the suction load in the table of the example.  With half the air it is ${f(half.load, 1)} kg/h, about the same as before.  At the lower pressure each mole of air carries more water, and the ejector takes its fill.  A plant that needs a steady pressure lets a little gas into the suction to hold it.\n\n`
      + `Warm cooling water does the same as a leak.  With the vent gas at 308 K instead of 303 the pressure rises to ${bar(LEAK_WARM.p, 3)} bar.  So the pressure of a vacuum column follows the cooling water through the summer.`,
    leadsTo: { tool: "plant-historian", toolLabel: "The plant historian", stepTitle: "A slow change that no alarm saw",
      body: "A leak that grows by a little each week looks like that.  That section shows how a record gives it away." },
  },
  {
    n: 10,
    title: "Ejector or pump",
    defines: [{ id: "liquid-ring-pump", name: "Liquid ring pump", terms: ["liquid ring pump", "liquid ring pumps"] }],
    body: "A pump moves the same gas for much less energy.  The ejector is kept for other reasons.\n\n"
      + `The least work that takes the load of the case to the atmosphere is ${f(HAND.isothermalKW, 2)} kW.  The two ejectors use steam that carries ${f(STEAM_KW, 0)} kW of heat.  Two kinds of pump are common.  A liquid ring pump turns a wheel inside a ring of water, which seals and cools the gas.  A dry pump compresses the gas between rotors without any liquid.\n\n`
      + `The figure gives the energy of a year for the same load.  The two-stage set costs ${k(money("two").eury, 3)} EUR.  The liquid ring pump costs ${k(money("ring").eury, 3)} and the dry pump ${k(money("dry").eury, 3)}.  The pumps rest on two declared numbers: 40 % of the isothermal work for the liquid ring, and an efficiency of 0.70 for the dry pump.  Only energy is counted.  No machine is paid for in these bars.\n\n`
      + `Each pump has its own limit.  The liquid ring cannot pull below the vapor pressure of its own water, ${bar(psat(303), 3)} bar at 303 K.  At 20 mbar it needs an ejector in front of it.  The dry pump gets hot: ${f(PUMP.one.tOut, 0)} K at the outlet in one stage.  Cooled between two stages it stays below 480 K, but then water condenses inside.\n\n`
      + "So why do ejectors survive?  They work without a moving part or a seal.  They take wet, dirty or corrosive vapor, and very large volumes.  Many plants also have low-pressure steam to spare.  None of this is in the table.  Neither is the price of the machine, which can decide the matter.",
    formula: String.raw`W_\mathrm{min} = \dot n\, R\, T \ln \frac{P_\mathrm{atm}}{P}`,
    where: [
      { sym: "W_\\mathrm{min}", means: "Least work, at constant temperature.", unit: "W" },
      { sym: "\\dot n", means: "Suction load.", unit: "mol/s" },
      { sym: "R", means: "Gas constant, 8.314.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature of the load.", unit: "K" },
      { sym: "P_\\mathrm{atm}", means: "Pressure of the atmosphere.", unit: "Pa" },
      { sym: "P", means: "Pressure of the column.", unit: "Pa" },
    ],
    leadsTo: { tool: "compression", toolLabel: "Gas compression", stepTitle: "Discharge temperature and the ratio limit of a section",
      body: "Why a compressor that does a ratio of ten in one section gets so hot." },
  },
];

export const VACUUM_LIMITS: readonly LessonLimit[] = [
  { id: "overhead", title: "A water overhead and dry air",
    body: "The property package of these runs holds air and water only, so no run condenses steam beside an organic.  The xylene of section 3 is one line of arithmetic.  The deep-vacuum runs take dry air: they stand for a heavy overhead whose vapor in the vent is neglected." },
  { id: "leak", title: "The leak is declared",
    body: `The ${f(AIR.kg, 2)} kg/h are a choice of this chapter, made for the example.  No correlation stands behind them.  The published estimates mentioned in section 2 were read in one secondary source, not in their originals.` },
  { id: "efficiencies", title: "Three assumed efficiencies",
    body: "Every stage has 0.95 for its nozzle, 0.85 for the mixing and 0.75 for the widening tube.  They are equal in all stages and held to no measured ejector.  With other values the totals move, and so may the best pressure between the stages." },
  { id: "geometry", title: "No geometry",
    body: "The ejector of the engine is a balance.  The size of its throat, the curve of a tested machine and the pressure at which the jet fails are outside it.  The single stage with a ratio of ten and the states of section 9 have to be read with that in mind." },
  { id: "condensers", title: "Condensers without a size",
    body: "A condenser here is an outlet temperature and a duty.  Its area, its pressure drop and the slow condensation of vapor through air are left out." },
  { id: "pumps", title: "Pumps by declared efficiency",
    body: "The dry pump is a compressor of the engine with an efficiency of 0.70.  The liquid ring pump is hand arithmetic with 0.40 of the isothermal work, and its seal water is not counted.  Both numbers are assumptions." },
  { id: "money", title: "Energy costs only",
    body: `Steam is priced as heat of the ${f(COST.steamHeaderBar, 0)} bar header, although the ejectors take it at 8 bar.  All prices are assumptions of the catalogue, and a year has ${COST.hours} hours by declaration.  Capital, maintenance and the treatment of the condensate are not included.` },
];

export function vacuumQuiz(): QuizQuestion[] {
  return [
    { id: "vac-load", steps: [1], origins: ["engine"],
      q: "A vacuum column has a condenser that turns all its vapor into liquid. What does the ejector pump, hour after hour?",
      options: ["the vapor of the distillate", "nothing, once the pressure is steady", "the air that leaked in and the vapor it carries", "the liquid of the condenser"], correct: 2,
      feedback: `In the case ${f(STREAM.load.kg, 1)} kg/h reach the ejector, and ${f(AIR.kg, 1)} of them are air.  Without the ejector that air would stay, and the pressure would rise.`,
      hint: "What cannot become liquid?", hintStep: 1 },
    { id: "vac-leak", steps: [2], origins: ["page"],
      q: "The pressure of a column is lowered from 0.10 to 0.05 bar. What happens to the air that enters through the same hole?",
      options: ["it stays the same", "it doubles, because the pressure is halved", "it grows a little, because the difference of pressure grows", "it falls"], correct: 0,
      feedback: `Below ${bar(HAND.criticalPa)} bar the air passes the hole at the speed of sound.  The flow depends on the pressure outside and on the area.`,
      hint: "Look at the flat part of the second plot.", hintStep: 2 },
    { id: "vac-vent", steps: [3, 4], origins: ["engine", "page"],
      q: `The vent gas is cooled from 316 to 303 K and the suction load falls from ${f(v316.load, 0)} to ${f(v303.load, 1)} kg/h. Why?`,
      options: ["cold gas takes less room", "air dissolves in the cold water", "the leak becomes smaller", "water condenses out of the air"], correct: 3,
      feedback: `The air is the same.  Its water falls from ${f(v316.load - AIR.kg, 0)} to ${f(v303.load - AIR.kg, 1)} kg/h.  The gas shrinks by only ${f(100 * (1 - 303 / 316), 0)} % with the temperature, and shrinking takes away no mass.`,
      hint: "The load is given in kilograms.", hintStep: 3 },
    { id: "vac-stages", steps: [6], origins: ["engine"],
      q: "One ejector is replaced by two in series, with nothing between them. What happens to the steam in this balance?",
      options: ["it falls to about half", "it does not fall", "it falls to the square root", "the second stage needs no steam"], correct: 1,
      feedback: `It goes from ${f(one.total, 0)} to ${f(TRAINS.twoBare.total, 0)} kg/h.  The second stage lifts the steam of the first as well.  The condenser between them is what saves.`,
      hint: "What does the second stage have to lift?", hintStep: 6 },
    { id: "vac-inter", steps: [7, 8], origins: ["engine"],
      q: "An intercondenser cooled to 313 K is placed where the first stage delivers at 0.07 bar. What does it do?",
      options: ["it condenses nothing", "it works best there, because the pressure is low", "it freezes the water", "it condenses half of the steam"], correct: 0,
      feedback: `Water at 313 K has a vapor pressure of ${bar(psat(313), 3)} bar, more than the whole pressure of the gas.  Any liquid in it would boil.`,
      hint: "Compare two pressures.", hintStep: 7 },
    { id: "vac-twice", steps: [9], origins: ["engine"],
      q: "A gasket fails and the leak doubles. The steam valves are not touched. What changes?",
      options: ["the ejectors draw more steam", "nothing, the ejectors have a reserve", "the pressure of the column rises", "the condenser takes the extra air"], correct: 2,
      feedback: `In this balance it goes from ${bar(base.p)} to ${bar(twice.p)} bar.  A nozzle passes the same steam whatever the load.`,
      hint: "The steam is fixed by its nozzle.", hintStep: 9 },
    { id: "vac-ring", steps: [10], origins: ["engine"],
      q: "Which pressure can a liquid ring pump with water at 303 K not hold?",
      options: ["0.50 bar", "0.20 bar", "0.10 bar", "0.02 bar"], correct: 3,
      feedback: `Its own water boils at ${bar(psat(303), 3)} bar.  Below that the pump fills with the vapor of its seal.`,
      hint: "The pump holds a liquid.", hintStep: 10 },
  ];
}
export const VACUUM_QUIZ: readonly QuizQuestion[] = vacuumQuiz();
