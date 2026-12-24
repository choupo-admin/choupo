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
  The steam cycle's equipment as DATA (tool id `steam-cycle-equipment`; BACKLOG
  C1005, slice S2; design docs/design/c1005-steam-cycle-equipment-3d.md, decisions
  R1-R14 and the S1a/S1b findings).

  THE TASK, in one sentence: read the boiler, the surface condenser (with and
  without air in the steam) and the deaerator as small FLOWSHEETS of units the
  engine already solves, and see what the duties, the temperatures, the three
  resistances, the vent and the residual oxygen say about each machine.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Every value the page shows is
  a row of steamCycleEquipmentTable.json (read through steamCycleEquipmentFacts.ts
  and steamCycleEquipmentChapterFacts.ts); sums and quotients are page arithmetic.
  Live since 2026-12-21.  Quiz:
  steamCycleEquipmentQuiz.ts; problems and cards: SteamCycleEquipmentTool.tsx.
\*---------------------------------------------------------------------------*/

import type { LessonStep } from "./lessonStep.js";
export type { LessonStep };

export const STEAM_EQUIPMENT_OPENING = "In a steam plant water goes round a loop of machines, and each does one job. The deaerator takes "
  + "dissolved oxygen out of the feedwater. The boiler heats the water into steam. The turbine takes "
  + "work from the steam. The surface condenser turns the exhaust back into water, and air leaks in "
  + "there too. This chapter takes four of them one at a time: a heat-recovery boiler in three sections, "
  + "heated by a hot gas; a surface condenser and its three thermal resistances; the same condenser with "
  + "air in the steam and an air-cooling zone; and the deaerator as one equilibrium contact between "
  + "feedwater and steam. The numbers are computed by Choupo and the drawings are sketches.";

export const STEAM_EQUIPMENT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The water's round trip and the four machines",
    body: "Feedwater leaves the deaerator, is heated and boiled in the boiler, expands in the turbine, "
      + "condenses in the surface condenser and returns to the deaerator. The turbine is treated in the "
      + "chapter on the stages of a turbine. The three machines here are three separate calculations. The "
      + "temperature of the water leaving one is therefore not exactly the temperature at which the next "
      + "receives it, unless the controls are set that way. The deaerated water, the boiler feedwater and "
      + "the condensate are shown side by side, each with the case it comes from.",
    note: "The boiler, the condenser and the deaerator are at different scales and pressures. The round trip "
      + "shows their order; it is not one closed loop solved at once.",
  },
  {
    n: 2,
    title: "The three sections of a boiler",
    defines: [
      { id: "economiser", name: "Economizer", terms: ["economiser", "economizer"] },
      { id: "evaporator-section", name: "Evaporator section", terms: ["evaporator section", "boiling section"] },
      { id: "superheater", name: "Superheater", terms: ["superheater"] },
    ],
    body: "A steam generator heats water in three steps. The economizer warms the feedwater to a few kelvin "
      + "below boiling. The evaporator section boils it at the drum pressure. The superheater heats the dry "
      + "steam above its {@saturation|saturation temperature}. Each step is computed to one outlet "
      + "condition: an approach to saturation, saturated vapor and a steam temperature. Its duty is the "
      + "result, split into a latent and a sensible part. The gas gives up heat in the order superheater, "
      + "evaporator, economizer. The duty of the evaporator section is larger than its {@latent-heat|latent "
      + "heat}. The economizer stops a few kelvin below boiling, so the evaporator section also heats the "
      + "water over those last kelvin.",
    formula: String.raw`\dot Q_k = \dot n\,(h_{k,\mathrm{out}} - h_{k,\mathrm{in}}), \qquad \dot Q_\mathrm{ev} = \dot Q_\mathrm{lat} + \dot Q_\mathrm{sens}`,
    where: [
      { sym: "\\dot Q_k", means: "Duty of water section k (economizer, evaporator, superheater).", unit: "kW" },
      { sym: "\\dot n", means: "Molar flow of the water through the sections, the same in all three.", unit: "kmol/s" },
      { sym: "h_{k,\\mathrm{out}}, h_{k,\\mathrm{in}}", means: "Molar enthalpy of the water leaving and entering section k, from the steam tables.", unit: "J/mol" },
      { sym: "\\dot Q_\\mathrm{ev}", means: "Duty of the evaporator section.", unit: "kW" },
      { sym: "\\dot Q_\\mathrm{lat}, \\dot Q_\\mathrm{sens}", means: "Latent and sensible parts of the evaporator duty.", unit: "kW" },
    ],
    note: "The gas flow is the only control. The water side is fixed (its pressure, feedwater temperature and "
      + "steam temperature), so the three water duties do not change with the gas flow. The gas temperatures "
      + "do.",
  },
  {
    n: 3,
    title: "Gas temperatures, shares and the gap at the start of boiling",
    body: "Along the gas path the temperature falls from the hot inlet to the stack. On a diagram of "
      + "temperature against cumulative duty, the water line has a flat step where it boils, and the gas "
      + "line lies above it everywhere. Three things are read from the diagram. The first is the share of "
      + "each section in the total duty. The second is the gap between the gas leaving the evaporator "
      + "section and the saturation temperature of the drum, called the pinch point. The third is the stack "
      + "temperature. The shares do not change with the gas flow, because the water side is fixed. The pinch "
      + "point gap and the stack temperature grow with the gas flow: more gas carries more heat than the "
      + "water takes, so it leaves hotter.",
    formula: String.raw`s_k = \frac{\dot Q_k}{\sum_j \dot Q_j}, \qquad \Delta T_\mathrm{b} = T_\mathrm{gas,ev} - T_\mathrm{sat}`,
    where: [
      { sym: "s_k", means: "Share of water section k in the total duty of the three.", unit: "-" },
      { sym: "\\dot Q_k, \\dot Q_j", means: "Duty of a water section.", unit: "kW" },
      { sym: "\\Delta T_\\mathrm{b}", means: "Pinch point gap: the gas leaving the evaporator section minus the saturation temperature of the "
        + "drum.", unit: "K" },
      { sym: "T_\\mathrm{gas,ev}", means: "Temperature of the gas leaving the evaporator section.", unit: "K" },
      { sym: "T_\\mathrm{sat}", means: "Saturation temperature of the water at the drum pressure.", unit: "K" },
    ],
    note: "The smallest gap between the gas and the water, where boiling starts, is called the pinch point of "
      + "a heat-recovery boiler. The gap between the water leaving the economizer and the saturation "
      + "temperature is called the approach.",
  },
  {
    n: 4,
    title: "A diagram the engine calls wrong",
    body: "Lower the gas flow far enough and the gas leaves the economizer colder than the water that enters "
      + "it. Heat would then have to cross from a cold gas to warmer water, which the second law forbids. "
      + "Mass, elements and energy still balance, but the second law is violated at the economizer. This "
      + "result is kept as an example of what the energy balance does not catch. The controls stop at the "
      + "lowest gas flow that keeps the stack at or above the feedwater temperature. A second check: at the "
      + "feedwater temperature of the steam cycle case, the three water duties add up to the duty of that "
      + "case's single boiler.",
    formula: String.raw`T_\mathrm{stack} \ge T_\mathrm{fw}`,
    where: [
      { sym: "T_\\mathrm{stack}", means: "Temperature of the gas leaving the economizer, from the energy balance.", unit: "K" },
      { sym: "T_\\mathrm{fw}", means: "Temperature of the feedwater entering the economizer, an input of the case.", unit: "K" },
    ],
    note: "This is a necessary condition for a boiler, not a rating. Choupo also reports the violation of the "
      + "second law at the gas and water connection.",
  },
  {
    n: 5,
    title: "The surface condenser and its three resistances",
    defines: [
      { id: "surface-condenser", name: "Surface condenser", terms: ["surface condenser"] },
    ],
    body: "A surface condenser passes exhaust steam over tubes with cooling water inside. The film of "
      + "condensate outside each horizontal tube (a laminar Nusselt film), the tube wall and the film of "
      + "cooling water are three resistances in series, and the duty follows. The wall temperature settles "
      + "where the heat through the film equals the heat through the rest of the path. The three bars show "
      + "which resistance is largest. With the coolant coefficient used here, the coolant side controls, the "
      + "condensing film comes second and the wall third. This is the opposite of what a lesson on "
      + "condensation usually stresses.",
    formula: String.raw`U = \frac{1}{R_\mathrm{film} + R_\mathrm{wall} + R_\mathrm{cool}}, \qquad \dot Q = U\,A\,(T_\mathrm{sat} - T_\mathrm{c})`,
    where: [
      { sym: "U", means: "{@overall-heat-transfer-coefficient|Overall heat-transfer coefficient}, referred to the outside area of the tubes.", unit: "W/(m2 K)" },
      { sym: "R_\\mathrm{film}", means: "Resistance of the condensing film, the reciprocal of the film coefficient.", unit: "m2 K/W" },
      { sym: "R_\\mathrm{wall}", means: "Resistance of the tube wall.", unit: "m2 K/W" },
      { sym: "R_\\mathrm{cool}", means: "Resistance of the cooling-water film.", unit: "m2 K/W" },
      { sym: "\\dot Q", means: "Duty of the condenser, also computed from U, A and the temperature difference as a check.", unit: "W" },
      { sym: "A", means: "Outside area of the tube bundle.", unit: "m2" },
      { sym: "T_\\mathrm{sat}", means: "Saturation temperature of the steam at the condenser pressure.", unit: "K" },
      { sym: "T_\\mathrm{c}", means: "Inlet temperature of the cooling water, an input.", unit: "K" },
    ],
    note: "The number of tubes is chosen so that almost all of the steam condenses, just short of the area "
      + "that would exhaust it.",
  },
  {
    n: 6,
    title: "Warmer cooling water",
    body: "The coolant temperature is varied over a set of computed runs. With warmer water the temperature "
      + "difference shrinks, the duty falls and part of the steam leaves uncondensed. The table shows the "
      + "share condensed, the vapor fraction left and the controlling resistance at each temperature. In a "
      + "plant the condenser pressure would rise as the water warmed. Here the pressure is fixed and the "
      + "coolant has one temperature and no flow, so that feedback is left out. With colder water than the "
      + "base case the tubes could remove more heat than the steam holds. The calculation then stops with a "
      + "message giving the area that already condenses all the steam.",
    formula: String.raw`\varphi = \frac{|\dot Q|}{\dot Q_\mathrm{cap}}`,
    where: [
      { sym: "\\varphi", means: "Share of the steam's latent capacity that the tubes remove; one means all of it condensed.", unit: "-" },
      { sym: "\\dot Q", means: "Duty of the condenser.", unit: "kW" },
      { sym: "\\dot Q_\\mathrm{cap}", means: "Duty needed to condense all the steam to saturated liquid.", unit: "kW" },
    ],
  },
  {
    n: 7,
    title: "Air in the steam and the air-cooling zone",
    defines: [
      { id: "air-blanketing", name: "Air blanketing", terms: ["air blanketing"] },
    ],
    body: "Air that leaks into the vacuum does not condense. Air blanketing is the covering of the condenser "
      + "tubes by this air, between the steam and the cold surface. The air collects near the tubes, dilutes "
      + "the steam and can leave only with some steam. This calculation has two zones. A main zone cools the "
      + "steam to a chosen temperature and separates the hotwell liquid from a vent. A colder air-cooling "
      + "zone then cools only the vent and gives a drain and a smaller vent. The vent carries all of the "
      + "air. How much steam leaves with it depends on the temperature of the zone, and cooling the vent "
      + "below the steam temperature returns most of the steam as drain. The steam lost per mole of air is "
      + "quoted with the temperature, because it changes quickly near saturation.",
    formula: String.raw`\frac{n_\mathrm{steam}}{n_\mathrm{air}} = \frac{y_\mathrm{w}}{1 - y_\mathrm{w}}`,
    where: [
      { sym: "n_\\mathrm{steam}, n_\\mathrm{air}", means: "Molar flow of steam and of air in the vent.", unit: "kmol/s" },
      { sym: "y_\\mathrm{w}", means: "Mole fraction of water in the vent (the vent holds only water and air).", unit: "-" },
    ],
    note: "One per cent of air is much more than in a tight condenser. It is exaggerated to make the vent "
      + "visible, and no real leak rate is claimed.",
  },
  {
    n: 8,
    title: "The oxygen the condensate takes with it",
    defines: [
      { id: "hotwell", name: "Hotwell", terms: ["hotwell"] },
    ],
    body: "The condensate collects in the hotwell, and the colder the water the more oxygen it can hold in "
      + "equilibrium with the gas above. The table gives the dissolved oxygen of the hotwell of the main "
      + "zone and of the drain of the cold zone, in micrograms per kilogram. The cold drain holds more per "
      + "kilogram, but it is a small stream. The dissolved oxygen of a zone depends on its temperature and "
      + "pressure, not on the size of the leak: doubling the air doubles the vent and leaves the oxygen per "
      + "kilogram unchanged. Removing what the condensate carries is the job of the deaerator.",
    formula: String.raw`x_i = \frac{y_i\,P}{H_i(T)}`,
    where: [
      { sym: "x_i", means: "Mole fraction of gas i dissolved in the water.", unit: "-" },
      { sym: "y_i", means: "Mole fraction of gas i in the gas above the water.", unit: "-" },
      { sym: "P", means: "Pressure of the flash.", unit: "Pa" },
      { sym: "H_i(T)", means: "{@henry-law|Henry constant} of gas i in water at the temperature of the flash, from the "
        + "{@vant-hoff-equation|van 't Hoff} law.", unit: "Pa" },
    ],
    note: "Micrograms per kilogram are worked out from the computed compositions for the computed cases only.",
  },
  {
    n: 9,
    title: "Why oxygen must leave, and Henry's law in the deaerator",
    defines: [
      { id: "deaerator", name: "Deaerator", terms: ["deaerator", "deaeration"] },
    ],
    body: "Oxygen dissolved in hot feedwater attacks the steel of the boiler and pipes. A deaerator removes it "
      + "by heating the water to its saturation temperature at the operating pressure. The water vapor then "
      + "crowds the gases out of the gas phase. Here the deaerator is one equilibrium contact: feedwater and "
      + "saturated steam are mixed, and a flash at the same pressure and with no heat added splits the "
      + "mixture into deaerated water and a vent. The gases are dilute in water and follow Henry's law, so "
      + "the ratio of a gas's mole fraction in the vent to that in the water can be shown for oxygen, "
      + "nitrogen and carbon dioxide. Heating alone already starts the degassing: water saturated with air "
      + "at room temperature holds more gas than it can when warmed.",
    formula: String.raw`K_i = \frac{y_i}{x_i} = \frac{H_i(T)}{P}`,
    where: [
      { sym: "K_i", means: "Distribution ratio of gas i between the vent and the deaerated water.", unit: "-" },
      { sym: "y_i, x_i", means: "Mole fraction of gas i in the vent and in the deaerated water.", unit: "-" },
      { sym: "H_i(T)", means: "Henry constant of gas i in water at the temperature of the flash.", unit: "Pa" },
      { sym: "P", means: "Operating pressure of the flash.", unit: "Pa" },
    ],
    note: "Carbon dioxide is treated here as a dissolved gas. In real feedwater most of it is present as "
      + "bicarbonate, which a deaerator does not remove.",
  },
  {
    n: 10,
    title: "The flash and the vent: what the vent buys",
    defines: [
      { id: "deaerator-vent", name: "Deaerator vent", terms: ["deaerator vent"] },
    ],
    body: "The deaerator vent is the gas that leaves the flash with the steam that did not condense. More "
      + "steam into the mixer gives a larger vent, and the gases leave in proportion to it, so the oxygen "
      + "left in the water falls as the vent grows. Across the computed steam flows the product of the "
      + "residual oxygen and the vent flow is nearly constant: halving the residual costs about twice the "
      + "vent. This residual is what one equilibrium contact leaves. A real unit is limited by the transfer "
      + "of oxygen into falling water, so no guaranteed value is claimed.",
    formula: String.raw`x_\mathrm{res}\,\dot n_\mathrm{vent} \approx \text{const}`,
    where: [
      { sym: "x_\\mathrm{res}", means: "Mole fraction of the gas left in the deaerated water.", unit: "-" },
      { sym: "\\dot n_\\mathrm{vent}", means: "Molar flow of the vent stream.", unit: "kmol/h" },
    ],
    note: "The product is nearly constant because the vent is almost all steam and the distribution ratio "
      + "hardly changes.",
  },
  {
    n: 11,
    title: "What is checked in each of the four cases",
    body: "Each calculation checks the balances of mass, elements and energy, the second law and the "
      + "{@exergy|exergy} balance. The table gives the result of each check. Three cases pass them all. For "
      + "the deaerator no energy check is made for the individual units, because neither the mixer nor the "
      + "flash has a heat duty; only the energy balance of the whole case is checked. In the boiler example "
      + "with too little gas, mass, elements, energy and exergy balance, but the second law is violated.",
    note: "Where no verdict is given, the law was not checked; this is not the same as passing.",
  },
];

export const STEAM_EQUIPMENT_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "schematic",
    title: "The drawings are schematics",
    body: "The drawings show machines and flows, not tube layouts or vessel sizes. States, duties and flows "
      + "are computed; the shapes, the number of tubes drawn and the liquid levels are only a sketch.",
  },
  {
    id: "recorded-runs",
    title: "The controls pick computed cases",
    body: "The gas flow, coolant temperature, air fraction and steam flow pick one of a set of computed cases. "
      + "A value between two of them is not shown.",
  },
  {
    id: "heat-recovery",
    title: "A heat-recovery boiler on a declared dry gas",
    body: "The boiler recovers heat from a hot gas of nitrogen, carbon dioxide and oxygen. No furnace, fuel or "
      + "boiler efficiency is treated. The flue gas of a fuel-fired boiler holds water, which this "
      + "calculation cannot handle next to the pure water of the steam side.",
  },
  {
    id: "drum-workaround",
    title: "The economizer stops short of boiling",
    body: "The economizer stops a few kelvin below saturation, and the evaporator section does that last "
      + "heating. A real design chooses this approach, but here it does not stand for a design choice. A drum with blowdown is outside this chapter.",
  },
  {
    id: "duties-not-areas",
    title: "The sections carry duties, not areas",
    body: "Each section is given only as a heat duty. Its area, heat-transfer coefficient and pinch point are "
      + "not rated, because the exchanger model cannot rate a side that changes phase. Circulation in the "
      + "drum, level control and dynamics are not treated.",
  },
  {
    id: "crossing",
    title: "Too little gas: the second law is violated",
    body: "The second law is checked at each connection that carries heat, at both ends and where the water "
      + "starts to boil. A gas leaving colder than the water it heats is therefore reported as a violation. "
      + "The controls stop at the lowest gas flow that keeps the stack at or above the feedwater "
      + "temperature; the one case below it is kept as an example.",
  },
  {
    id: "condenser-pressure",
    title: "The condenser pressure is set, not found",
    body: "The coolant has one temperature and no flow, so the pressure that a real cooling-water flow would "
      + "hold and the temperature rise of the water are not computed. Warmer water shows as less steam "
      + "condensed at the same pressure. A plant would respond with a higher condenser pressure, which is "
      + "not shown.",
  },
  {
    id: "air-film",
    title: "No film coefficient with air",
    body: "With a {@non-condensable-gas|non-condensable gas} the tube-by-tube calculation cannot be used. The two zones of the air "
      + "case are therefore set by their outlet temperatures, not by their area. The film coefficient with air is the subject of the chapter Condensing through air, and the air-removal ejector that of the chapter on the Laval nozzle.",
  },
  {
    id: "air-exaggerated",
    title: "One per cent of air is a teaching exaggeration",
    body: "The leak is set large to make the vent visible; a tight condenser leaks far less, and no leak rate "
      + "is quoted.",
  },
  {
    id: "one-contact",
    title: "One equilibrium contact, not trays or a spray",
    body: "The deaerator is the best that one equilibrium contact can do with its vent. A real unit is limited "
      + "by mass transfer into falling water, and no guaranteed value is claimed. A counter-current "
      + "arrangement of two stages is not treated.",
  },
  {
    id: "henry-window",
    title: "The Henry law is held to its window",
    body: "The deaerator runs within the temperature range of the oxygen solubility data. A warning in the log "
      + "may name a higher temperature met during the iterations; it does not concern the final answer. A "
      + "deaerator at a higher pressure would fall outside the range.",
  },
  {
    id: "energy-not-judged",
    title: "No energy check for the deaerator units",
    body: "Every unit of the deaerator case is without a heat duty, so the energy check is made for the whole case only, not unit by unit.",
  },
  {
    id: "mass-basis",
    title: "Micrograms per kilogram",
    body: "The micrograms of dissolved gas per kilogram are worked out from the computed cases. A live run "
      + "shows mole fractions only.",
  },
  {
    id: "plant-scale",
    title: "Plant scale",
    body: "The boiler raises 100 kg/s of steam, and the condenser takes the exhaust of the same plant. "
      + "Temperatures, shares and resistances are those of a small-scale case; every duty is larger in "
      + "proportion to the flow. The deaerator is at the scale of its own case.",
  },
  {
    id: "pinch-name",
    title: "Pinch point and approach",
    body: "The pinch point is the smallest gap between the gas and the water, where boiling starts. The "
      + "approach is the gap between the water leaving the economizer and the saturation temperature.",
  },
];
