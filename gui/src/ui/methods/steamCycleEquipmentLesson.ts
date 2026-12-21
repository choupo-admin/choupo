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

export const STEAM_EQUIPMENT_OPENING = "Water goes round a steam plant through a few machines that each do one job.  The deaerator "
  + "takes dissolved oxygen out of the feedwater, the boiler heats it to steam, the turbine takes work from the steam, and the "
  + "surface condenser turns the exhaust back to water and lets air in at the same time.  Each machine is a short flowsheet of units the engine already solves, and the chapter reads the flowsheet "
  + "from four shipped cases: the heat-recovery boiler as three sections against a hot gas, the surface condenser with its three "
  + "resistances, the same condenser with air in the steam and an air-cooling zone, and the deaerator as one equilibrium contact "
  + "of feedwater with steam.  Every number is a row of a recorded run, the drawings are the page's, and where the engine "
  + "cannot yet judge a case the page says so in the words of the engine's own rows.";

export const STEAM_EQUIPMENT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The water's round trip and the four machines",
    body: "Feedwater leaves the deaerator, is heated and boiled in the boiler, expands in the turbine (the chapter on stages of a "
      + "turbine reads it in detail), condenses in the surface condenser and returns to the deaerator.  The three machines of this "
      + "chapter are three cases of their own, so the temperature at which one hands the water on is not the temperature at which "
      + "the next receives it unless the knobs are set so: the deaerated water, the boiler's feedwater and the condensate are "
      + "three rows of three runs, drawn side by side with the case each comes from.  The drawing is a schematic; the "
      + "numbers on it are the engine's.",
    note: "The boiler, the condenser and the deaerator are cases of different scale and pressure: the round trip is a reading "
      + "order, not one closed loop in one run.",
  },
  {
    n: 2,
    title: "The three sections of a boiler",
    defines: [
      { id: "economiser", name: "Economiser", terms: ["economiser", "economizer"] },
      { id: "evaporator-section", name: "Evaporator section", terms: ["evaporator section", "boiling section"] },
      { id: "superheater", name: "Superheater", terms: ["superheater"] },
    ],
    body: "A steam generator heats water in three stages.  The economiser warms the feedwater up to a few kelvin below boiling, "
      + "the evaporator section boils it at the pressure of the drum, and the superheater heats the dry steam above its "
      + "{@saturation|saturation temperature}.  Each is one phaseChanger unit of the engine with one outlet condition (an approach to "
      + "saturation, the saturated vapour, a steam temperature), and its duty is a RESULT, split by the engine into a latent "
      + "and a sensible part.  The gas gives the heat through three heater units on heat wires, in the order superheater, "
      + "evaporator, economiser.  The duty of the evaporator section is larger than its {@latent-heat|latent heat} by the few kelvin of "
      + "sensible heating the economiser's approach leaves to it: the latent heat is the row Q_latent_kW, not the row Q_kW.",
    formula: String.raw`\dot Q_k = \dot n\,(h_{k,\mathrm{out}} - h_{k,\mathrm{in}}), \qquad \dot Q_\mathrm{ev} = \dot Q_\mathrm{lat} + \dot Q_\mathrm{sens}`,
    where: [
      { sym: "\\dot Q_k", means: "Duty of water section k (economiser, evaporator, superheater).", unit: "kW" },
      { sym: "\\dot n", means: "Molar flow of the water through the sections, the same in all three.", unit: "kmol/s" },
      { sym: "h_{k,\\mathrm{out}}, h_{k,\\mathrm{in}}", means: "Molar enthalpy of the water leaving and entering section k, on the steam tables' own datum.", unit: "J/mol" },
      { sym: "\\dot Q_\\mathrm{ev}", means: "Duty of the evaporator section.", unit: "kW" },
      { sym: "\\dot Q_\\mathrm{lat}, \\dot Q_\\mathrm{sens}", means: "Latent and sensible parts of the evaporator's duty, two rows the engine prints.", unit: "kW" },
    ],
    note: "The gas flow is the knob: the water side is fixed by the case (its pressure, its feedwater temperature and its steam "
      + "temperature), so the three water duties do not move when the gas flow does; the gas temperatures do.",
  },
  {
    n: 3,
    title: "Gas temperatures, shares and the gap at the start of boiling",
    body: "Along the gas path the temperature falls from the furnace-side inlet to the stack, and the engine prints it at "
      + "every station.  On the diagram of temperature against cumulative duty the water line has a flat step where it boils "
      + "and the gas line lies above it everywhere.  The page reads three things from the rows: the share of each section in "
      + "the total, the gap between the gas leaving the evaporator section and the saturation temperature of the drum, and the "
      + "stack temperature.  The shares do not depend on the gas flow, because the water side is fixed.  The gap and the stack "
      + "temperature rise with the gas flow: more gas carries more heat than the water takes, and leaves hotter.",
    formula: String.raw`s_k = \frac{\dot Q_k}{\sum_j \dot Q_j}, \qquad \Delta T_\mathrm{b} = T_\mathrm{gas,ev} - T_\mathrm{sat}`,
    where: [
      { sym: "s_k", means: "Share of water section k in the total duty of the three.", unit: "-" },
      { sym: "\\dot Q_k, \\dot Q_j", means: "Duty of a water section, a unit row of the run.", unit: "kW" },
      { sym: "\\Delta T_\\mathrm{b}", means: "Gap at the start of boiling: the gas leaving the evaporator section against the saturation temperature of the drum.", unit: "K" },
      { sym: "T_\\mathrm{gas,ev}", means: "Temperature of the gas leaving the evaporator section.", unit: "K" },
      { sym: "T_\\mathrm{sat}", means: "Saturation temperature of the water at the drum pressure.", unit: "K" },
    ],
    note: "The textbook name of this gap and the design rule that goes with it wait for a source read in hand; the page calls it "
      + "what it is, a difference of two rows.",
  },
  {
    n: 4,
    title: "A diagram the engine calls wrong",
    body: "Lower the gas flow far enough and the gas leaves the economiser colder than the water that the economiser heats "
      + "enters.  The heat has then crossed from a cold gas to a warmer water.  Mass, elements and energy hold and the run "
      + "exits with code zero, but the engine's second-law line for the heat wire reads VIOLATES: it judges the wire at the temperatures of its "
      + "two ends and, inside, at the point where the water starts to boil, and it violates when the gas is colder than the water in "
      + "any arrangement.  (Before the engine had that line, every law held and the run said nothing; the recorded row was then "
      + "the page's exhibit of what the checks missed.)  The page keeps the row as an exhibit, labelled, and makes the same "
      + "test on two engine temperatures: a stack below the feedwater is not a boiler, and the knob stops at the "
      + "lowest recorded gas flow that keeps the stack at or above the feedwater.  The same page also holds the chain to a "
      + "published single-boiler case: at the feedwater temperature of the steam-cycle case the three water duties add up to that "
      + "case's own boiler duty.",
    formula: String.raw`T_\mathrm{stack} \ge T_\mathrm{fw}`,
    where: [
      { sym: "T_\\mathrm{stack}", means: "Temperature of the gas leaving the economiser, a first-law result of the run.", unit: "K" },
      { sym: "T_\\mathrm{fw}", means: "Temperature of the feedwater entering the economiser, the case's input.", unit: "K" },
    ],
    note: "The condition is the page's comparison of two rows, a necessary condition for a boiler and not a rating; the engine's "
      + "second-law line of a heat wire (once the open engine request E2) reports the same crossing.",
  },
  {
    n: 5,
    title: "The surface condenser and its three resistances",
    defines: [
      { id: "surface-condenser", name: "Surface condenser", terms: ["surface condenser"] },
    ],
    body: "A surface condenser passes the exhaust steam over a bank of tubes with cooling water inside.  The engine's "
      + "phaseChanger in model geometry; solves the film of condensate on the outside of a horizontal tube (a Nusselt "
      + "laminar film), the wall of the tube and the film of the cooling water as three resistances in series, and the duty "
      + "is a result.  The wall temperature settles where the heat the film passes equals the heat the rest of the path "
      + "carries.  The three bars show which resistance is the largest, and the engine prints its own code for the controlling "
      + "one: at the shipped coolant coefficient the coolant side controls, the condensing film is the second and the wall the "
      + "third, the opposite of what a lesson on condensation usually dwells on.",
    formula: String.raw`U = \frac{1}{R_\mathrm{film} + R_\mathrm{wall} + R_\mathrm{cool}}, \qquad \dot Q = U\,A\,(T_\mathrm{sat} - T_\mathrm{c})`,
    where: [
      { sym: "U", means: "{@overall-heat-transfer-coefficient|Overall heat-transfer coefficient}, referred to the outside area of the tubes.", unit: "W/(m2 K)" },
      { sym: "R_\\mathrm{film}", means: "Resistance of the condensing film, the reciprocal of the film coefficient.", unit: "m2 K/W" },
      { sym: "R_\\mathrm{wall}", means: "Resistance of the tube wall.", unit: "m2 K/W" },
      { sym: "R_\\mathrm{cool}", means: "Resistance of the cooling-water film.", unit: "m2 K/W" },
      { sym: "\\dot Q", means: "Duty of the condenser, the engine's cross-check row computed from the product.", unit: "W" },
      { sym: "A", means: "Outside area of the bundle, the engine's row.", unit: "m2" },
      { sym: "T_\\mathrm{sat}", means: "Saturation temperature of the steam at the condenser pressure.", unit: "K" },
      { sym: "T_\\mathrm{c}", means: "Inlet temperature of the cooling water, the case's input.", unit: "K" },
    ],
    note: "The bundle is sized to the largest whole number of tubes below the area at which the engine says the steam is exhausted, so "
      + "almost all of the steam condenses.",
  },
  {
    n: 6,
    title: "Warmer cooling water and the engine's own stop",
    body: "The coolant temperature sweeps over recorded runs.  With warmer water the temperature difference shrinks, the duty "
      + "falls and part of the steam leaves the bundle uncondensed; the table shows the share of the feed condensed, the "
      + "vapour fraction left and which resistance controls at each point.  In a plant the pressure of the condenser would rise "
      + "when the water warms, but here the pressure is an input and the coolant is one temperature with no flow, so that "
      + "feedback is outside the chapter.  Colder water than the shipped one is a stop: the geometry would then demand more "
      + "heat than the feed holds, and the engine says so in a sentence that names the area that already exhausts the steam.  "
      + "The page prints the sentence as the engine wrote it.",
    formula: String.raw`\varphi = \frac{|\dot Q|}{\dot Q_\mathrm{cap}}`,
    where: [
      { sym: "\\varphi", means: "Share of the feed's latent capacity that the bundle removes; one means all of the feed condensed.", unit: "-" },
      { sym: "\\dot Q", means: "Duty of the condenser, a unit row of the run.", unit: "kW" },
      { sym: "\\dot Q_\\mathrm{cap}", means: "Duty that condensing the whole feed to saturated liquid would take, the engine's capacity row.", unit: "kW" },
    ],
  },
  {
    n: 7,
    title: "Air in the steam and the air-cooling zone",
    defines: [
      { id: "air-blanketing", name: "Air blanketing", terms: ["air blanketing"] },
    ],
    body: "Air that leaks into the vacuum does not condense.  Air blanketing is the covering of the condenser tubes by that air, which stands between the steam and the cold surface.  It collects in front of the tubes, where it dilutes the steam and "
      + "blankets the surface, and it can leave only with steam.  The engine's flowsheet of the case has two zones: a main "
      + "zone on an outlet temperature and a flash that makes the hotwell and the vent, then a colder air-cooling zone that only the "
      + "vent crosses, with its own flash that makes the drain and the vent that leaves.  The vent carries all of the air.  What "
      + "it carries of steam depends on the temperature of the zone it leaves from, and the table shows it: cooling the vent "
      + "below the steam temperature returns most of the steam as drain.  The steam lost per mole of air is a quotient of two "
      + "rows of one stream, and it is quoted with the temperature beside it because it moves fast with the kelvin below "
      + "saturation.",
    formula: String.raw`\frac{n_\mathrm{steam}}{n_\mathrm{air}} = \frac{y_\mathrm{w}}{1 - y_\mathrm{w}}`,
    where: [
      { sym: "n_\\mathrm{steam}, n_\\mathrm{air}", means: "Molar flow of steam and of air in the vent.", unit: "kmol/s" },
      { sym: "y_\\mathrm{w}", means: "Mole fraction of water in the vent, a composition row of the run (the vent holds water and air only).", unit: "-" },
    ],
    note: "One per cent of air is exaggerated on purpose, to make the vent visible: a tight condenser leaks far less, and no "
      + "leak figure is claimed.",
  },
  {
    n: 8,
    title: "The oxygen the condensate takes with it",
    defines: [
      { id: "hotwell", name: "Hotwell", terms: ["hotwell"] },
    ],
    body: "The condensate collects in the hotwell, and the colder the water the more oxygen it holds at equilibrium with the "
      + "gas above it.  The table gives the dissolved oxygen of the main zone's hotwell and of the cold zone's drain, in "
      + "micrograms per kilogram: the page divides the stream rows by the molar masses of the records in the generator, one "
      + "division for every number on the page.  The cold drain is richer per kilogram, and it is a small stream.  The "
      + "dissolved oxygen of a zone is set by the temperature and the pressure of the zone, not by the size of the leak: "
      + "doubling the air doubles the vent and leaves the oxygen per kilogram where it was.  What the condensate carries on "
      + "is the deaerator's work.",
    formula: String.raw`x_i = \frac{y_i\,P}{H_i(T)}`,
    where: [
      { sym: "x_i", means: "Mole fraction of gas i dissolved in the water, a composition row of the run.", unit: "-" },
      { sym: "y_i", means: "Mole fraction of gas i in the gas phase of the same flash, a composition row of the run.", unit: "-" },
      { sym: "P", means: "Pressure of the flash.", unit: "Pa" },
      { sym: "H_i(T)", means: "{@henry-law|Henry constant} of gas i in water at the temperature of the flash, the catalogue record's {@vant-hoff-equation|van 't Hoff} law.", unit: "Pa" },
    ],
    note: "A flow of dissolved oxygen is a stream row; the micrograms per kilogram are the generator's division and appear "
      + "on recorded rows only.",
  },
  {
    n: 9,
    title: "Why oxygen must leave, and Henry's law on the deaerator's own rows",
    defines: [
      { id: "deaerator", name: "Deaerator", terms: ["deaerator", "deaeration"] },
    ],
    body: "Oxygen dissolved in feedwater attacks the steel of the boiler and the pipes once the water is hot; that is the one "
      + "sentence of general knowledge the chapter needs, with no corrosion figure.  A deaerator removes it by raising "
      + "the water to its saturation temperature at the operating pressure, where the water's own vapour crowds the gases out "
      + "of the gas phase.  The engine's case is one contact: feedwater and saturated steam meet in a mixer, and an "
      + "adiabaticFlash at the same pressure splits the mixture into the deaerated water and a named vent.  The gases are "
      + "dilute solutes on Henry's law in water, so the quotient of a gas's fractions in the vent and in the water is a row "
      + "quotient the page prints for oxygen, nitrogen and carbon dioxide.  Heating alone starts the degassing: water saturated "
      + "with air at room temperature is already supersaturated when it is warmed.",
    formula: String.raw`K_i = \frac{y_i}{x_i} = \frac{H_i(T)}{P}`,
    where: [
      { sym: "K_i", means: "Distribution ratio of gas i between the vent and the deaerated water, the quotient of two composition rows.", unit: "-" },
      { sym: "y_i, x_i", means: "Mole fraction of gas i in the vent and in the deaerated water.", unit: "-" },
      { sym: "H_i(T)", means: "Henry constant of gas i in water at the temperature of the flash.", unit: "Pa" },
      { sym: "P", means: "Operating pressure of the flash.", unit: "Pa" },
    ],
    note: "Carbon dioxide is a molecular Henry solute in this case; in real feedwater most of it is bicarbonate, which a deaerator does not strip.",
  },
  {
    n: 10,
    title: "The flash and the vent: what the vent buys",
    defines: [
      { id: "deaerator-vent", name: "Deaerator vent", terms: ["deaerator vent"] },
    ],
    body: "The deaerator vent is the gas that leaves the flash with the steam that did not condense.  More steam into the mixer means a "
      + "larger vent, and the gases leave in proportion to it, so the residual oxygen of the water falls as the vent grows.  "
      + "The recorded steam flows show the lesson the engine proves: the product of the residual and the vent flow is the "
      + "same along the rows to a fraction of a per cent, so halving the residual costs about twice the vent.  The residual is "
      + "what one equilibrium contact leaves at that vent; a real unit is limited by the transfer of oxygen into falling water, "
      + "and the page claims no guarantee figure.",
    formula: String.raw`x_\mathrm{res}\,\dot n_\mathrm{vent} \approx \text{const}`,
    where: [
      { sym: "x_\\mathrm{res}", means: "Residual mole fraction of the gas in the deaerated water, a composition row of the run.", unit: "-" },
      { sym: "\\dot n_\\mathrm{vent}", means: "Molar flow of the vent stream.", unit: "kmol/h" },
    ],
    note: "The product is the page's quotient of rows on a recorded sweep of the steam flow; it is nearly constant because the "
      + "vent is almost all steam and the distribution ratio hardly moves.",
  },
  {
    n: 11,
    title: "What the engine held on each of the four cases",
    body: "Each case is a flowsheet whose closures the engine reports: mass, elements, energy, the second law and the {@exergy|exergy} "
      + "ledger.  The table lists the verdict of each law on each case from the recorded run.  Three cases hold every "
      + "law.  The deaerator's energy verdict is NOT_JUDGED by construction: neither the mixer nor the adiabatic flash declares "
      + "a duty, so the engine forms its energy verdict from the global energy boundary alone and prints NOT_JUDGED for the units.  "
      + "The crossed boiler row holds mass, elements, energy and exergy but its second-law line reads VIOLATES, which is the "
      + "line of the heat wire the engine gained after this chapter was designed (step four).",
    note: "NOT_JUDGED is the engine's word for a verdict it cannot form; it is not a pass.",
  },
];

export const STEAM_EQUIPMENT_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "schematic",
    title: "The drawings are schematics",
    body: "The drawings show machines and flows, not tube layouts or vessel sizes.  The states, duties and flows are the engine's; "
      + "the shapes, the number of tubes drawn and the levels are the page's.",
  },
  {
    id: "recorded-runs",
    title: "The knobs choose recorded runs",
    body: "Gas flow, coolant temperature, air fraction and steam flow select rows of a table recorded by native runs of the four "
      + "cases; a position between two recorded values is not drawn, and a live run waits for the three-dimensional scenes.",
  },
  {
    id: "heat-recovery",
    title: "A heat-recovery boiler on a declared dry gas",
    body: "The boiler is a heat-recovery steam generator on a declared gas of nitrogen, carbon dioxide and oxygen: the gas enters hot, "
      + "so the page draws no furnace, no fuel and no efficiency of a fired boiler.  A flue gas of a fired boiler holds water, and "
      + "the engine's energy balance stops when a pure-water stream on the steam tables sits beside a mixture holding water (engine "
      + "request E3).",
  },
  {
    id: "drum-workaround",
    title: "The economiser's approach stands in for a drum",
    body: "A phase changer fed by the saturated liquid of another one is priced on the vapour branch (open engine request E1), so the "
      + "economiser stops a few kelvin below saturation and the evaporator section carries that sensible heat in its duty.  "
      + "The approach is a real design variable, but nothing on the page reads it as physics.  A drum with blowdown waits for "
      + "the same request.",
  },
  {
    id: "duties-not-areas",
    title: "The sections carry duties, not areas",
    body: "The three sections are wired duties: area, overall coefficient and a rated pinch of each section wait for a two-stream "
      + "exchanger that rates a side changing phase (engine request E4).  Circulation in the drum, level and dynamics are "
      + "outside the chapter.",
  },
  {
    id: "crossing",
    title: "A crossed heat wire: the engine and the page agree",
    body: "The engine's second-law ledger has a line for each heat wire, judged at the temperatures of its ends and where the water "
      + "starts to boil, so a gas that leaves colder than the water it heats is reported VIOLATES (once an open engine request, E2).  Still open: "
      + "two consumers on one output each receive the whole duty.  The page's sentence still comes from a comparison of "
      + "two engine temperatures, the knob stops at the lowest recorded gas flow that keeps the stack at or above the feedwater, "
      + "and the one crossed row is an exhibit.",
  },
  {
    id: "condenser-pressure",
    title: "The condenser pressure is set, not found",
    body: "The coolant of the geometry mode is one temperature with no flow, so the pressure a cooling-water flow would hold and "
      + "the cooling-water rise belong to a later request (engine request E4).  Warmer water shows as less steam condensed at "
      + "the same pressure, and the page says what a plant does then, a rise of the pressure, without showing it.",
  },
  {
    id: "air-film",
    title: "The film coefficient with air waits for a source and a request",
    body: "The geometry mode stops when the feed holds a non-condensable, so the two zones of the air case are set by outlet "
      + "temperatures, not by area, and the duty is a result of the temperature.  A film coefficient with a non-condensable and "
      + "the ejector of the air-removal line belong to engine request E8; the chapter draws no air-film number.",
  },
  {
    id: "air-exaggerated",
    title: "One per cent of air is a teaching exaggeration",
    body: "The leak is set large to make the vent visible; a tight condenser leaks far less, and the chapter quotes no leak figure.",
  },
  {
    id: "one-contact",
    title: "One equilibrium contact, not trays or a spray",
    body: "The deaerator is the thermodynamic limit of one contact at the vent: a real unit is limited by mass transfer into falling "
      + "water, the page draws one contact zone and no guarantee figure is claimed.  A counter-current chain of two stages "
      + "waits for engine request E5.",
  },
  {
    id: "henry-window",
    title: "The Henry law is held to its window",
    body: "The shipped deaerator converges inside the temperature window of the oxygen record, so every constant comes from the "
      + "fitted law.  The log still prints an advisory that names a temperature of a solver iterate above the window, not the "
      + "answer; engine request E7 judges the advisory at the converged state.  A deaerator at a higher pressure is outside the record.",
  },
  {
    id: "energy-not-judged",
    title: "The deaerator's energy verdict is NOT_JUDGED",
    body: "No unit of the case declares a duty, so the engine forms no per-unit energy verdict; the first law of the case is held "
      + "by the global energy boundary, and the closures table says so beside the verdict.",
  },
  {
    id: "mass-basis",
    title: "Micrograms per kilogram on recorded rows",
    body: "A mass fraction of a dissolved gas is the generator's division of stream rows by the molar masses of the records, once, "
      + "in the table; a live run shows mole fractions until the engine prints a mass basis (engine request E9).",
  },
  {
    id: "plant-scale",
    title: "Plant scale",
    body: "The boiler carries one hundred kilograms of steam per second and the condenser the exhaust of the same plant; "
      + "every temperature, share and resistance equals that of the bench-size case and every duty is larger by the ratio of "
      + "the flows.  The deaerator is the case's own scale.",
  },
  {
    id: "pinch-name",
    title: "The names of the gap and of the approach wait for a source read in hand",
    body: "The textbook name of the gap at the start of boiling and the design rule of the economiser's approach wait for a "
      + "primary text read in hand; the page calls each what it is, a difference of two rows.",
  },
];
