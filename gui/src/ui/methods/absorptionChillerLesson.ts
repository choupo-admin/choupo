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
  absorptionChillerLesson -- the text of the chapter `absorption-chiller`
  (BACKLOG C1061): a single-effect chiller on water and lithium bromide, closed
  state by state.  The steps quote the specification of the case (5, 40 and
  90 degC) and no result of a run; the examples take theirs from
  absorptionChillerFacts.ts.  tests/absorptionChiller.test.ts holds the words
  (which loss is largest, which wall comes first, what does not change) to the
  recorded runs.
\*---------------------------------------------------------------------------*/

import {
  ENTROPY_MADE, REPORT_ABSORBER, RATIO_WITHOUT, BASE, BOIL_UNCERTAINTY, EXCHANGER, GENERATOR, QUOTE, T_FIRST_VAPOR, atEff, atGen, circulation, crystallizesAt, f, g, heatRatio, loss, stream,
} from "./absorptionChillerFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const CHILLER_TITLE = "Absorption chiller: one machine, state by state";

export const CHILLER_OPENING = "A plant throws away hot water at 95 °C, and in the same building a stream has to be cooled to a few degrees above freezing.  An absorption chiller connects the two: "
  + "it takes heat in and gives cold out, and its only moving machine is a small pump.  This chapter closes one such machine and follows it state by state.  Two choices are left to the engineer.  "
  + "How hot should the generator run?  How large should the solution heat exchanger be?";

export const CHILLER_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A liquid that is thirsty",
    body: "Put a dish of water and a dish of concentrated lithium bromide solution under one glass cover.  The water slowly leaves the first dish and appears in the second.  The salt holds its water firmly, so the "
      + "{@vapour-pressure|vapor pressure} of the solution is far below that of pure water at the same temperature.\n\nThe effect is so strong that it survives a large difference in temperature.  A solution at 40 °C can have a lower vapor "
      + "pressure than water at 5 °C.  Vapor then flows from the cold water to the warm solution.  To evaporate, the water needs its {@latent-heat|latent heat}, and it takes it from whatever surrounds it.  That is the cold that an "
      + "{@absorption-refrigeration|absorption chiller} sells.\n\nThe figure shows the comparison.  Follow the level line from the water curve at 5 °C to the right: the curve of the solution crosses it only at about 40 °C.  On the solution's curve, every temperature "
      + "below that crossing gives a vapor pressure below the water's, and there the solution can absorb.  The price comes later, because a solution that drinks water becomes dilute and has to be made strong again.",
    formula: String.raw`p\left(T_\mathrm{a},\, w\right) < p^\mathrm{sat}\left(T_\mathrm{e}\right)`,
    where: [
      { sym: "p", means: "Vapor pressure of the solution.", unit: "Pa" },
      { sym: "T_\\mathrm{a}", means: "Temperature of the solution in the absorber.", unit: "K" },
      { sym: "w", means: "Mass fraction of lithium bromide in the solution.", unit: "kg/kg" },
      { sym: "p^\\mathrm{sat}", means: "Vapor pressure of pure water.", unit: "Pa" },
      { sym: "T_\\mathrm{e}", means: "Temperature of the water that evaporates.", unit: "K" },
    ],
    leadsTo: { tool: "isopiestic-method", toolLabel: "The isopiestic method", stepTitle: "What can be measured: the activity of the water",
      body: "That section shows how the pull of a salt on its water is measured, with dishes under one cover." },
  },
  {
    n: 2,
    title: "Once around the loop",
    body: "The machine is two loops that share two vessels.  Water is the {@refrigerant|refrigerant}.  It boils out of the solution in the generator, condenses, passes the {@throttling|expansion valve}, evaporates in the cold and is "
      + "swallowed in the absorber.  The salt never leaves the liquid.  It goes round between absorber and generator and carries the water back.\n\nTwo words need care.  The strong solution is strong in salt; it leaves the generator.  The weak "
      + "solution has just absorbed vapor; it leaves the absorber and is pumped up.\n\nThere are only two pressures, and water fixes both.  The upper one is the vapor pressure of water at 40 °C, where the condenser meets the cooling water.  The lower one is "
      + "the vapor pressure of water at 5 °C, in the evaporator.  Both are a small part of an atmosphere, so the whole machine is a vacuum vessel.\n\nIn the drawing the numbers follow the solution first, from 1 to 6, and then the refrigerant, from 7 to 10.  "
      + "The green lines carry solution and the blue ones water.  Look at the exchanger between the two green lines: the hot strong solution comes down through it and warms the weak solution on its way up.",
    note: "In the engine: the machine is one closed flowsheet of nine units (tutorials/steady/power/libr04_single_effect_chiller).  The exchanger is two units, a mixer at a declared temperature and a heater, joined by the heat that passes between them.",
  },
  {
    n: 3,
    title: "How much solution for a kilogram of vapor?",
    defines: [{ id: "circulation-ratio", name: "Circulation ratio", terms: ["circulation ratio"] }],
    body: "Salt is neither made nor lost, and it stays in the liquid.  That is enough to find every flow.  The weak solution enters the generator with its salt, and the strong solution leaves with the same salt and less water.  The difference went out as vapor.\n\n"
      + "The circulation ratio is the mass of weak solution pumped for each kilogram of vapor.  It depends on the two mass fractions alone, and above all on the gap between them.  A narrow gap means that much liquid travels for little vapor.  "
      + "In the figure the salt block has the same length in the first two bars.  The vapor is the thin slice of water by which they differ.\n\nThis sets the character of the machine: each kilogram of useful vapor has a large mass of "
      + "solution as company, heated in the generator and cooled in the absorber.",
    derivation: [
      { step: "The salt that enters the generator with the weak solution leaves it with the strong one.", eq: String.raw`\dot m_\mathrm{weak}\, w_\mathrm{weak} = \dot m_\mathrm{strong}\, w_\mathrm{strong}` },
      { step: "The rest of the mass leaves as pure water vapor.", eq: String.raw`\dot m_\mathrm{weak} = \dot m_\mathrm{strong} + \dot m_\mathrm{v}` },
      { step: "The strong flow is eliminated between the two balances.", eq: String.raw`\frac{\dot m_\mathrm{v}}{\dot m_\mathrm{weak}} = 1 - \frac{w_\mathrm{weak}}{w_\mathrm{strong}}` },
    ],
    formula: String.raw`\lambda = \frac{\dot m_\mathrm{weak}}{\dot m_\mathrm{v}} = \frac{w_\mathrm{strong}}{w_\mathrm{strong} - w_\mathrm{weak}}`,
    where: [
      { sym: "\\lambda", means: "Circulation ratio: weak solution pumped per kilogram of vapor.", unit: "kg/kg" },
      { sym: "\\dot m_\\mathrm{weak}", means: "Mass flow of the weak solution.", unit: "kg/s" },
      { sym: "\\dot m_\\mathrm{strong}", means: "Mass flow of the strong solution.", unit: "kg/s" },
      { sym: "\\dot m_\\mathrm{v}", means: "Mass flow of the vapor boiled off in the generator.", unit: "kg/s" },
      { sym: "w_\\mathrm{weak}", means: "Mass fraction of lithium bromide in the weak solution.", unit: "kg/kg" },
      { sym: "w_\\mathrm{strong}", means: "Mass fraction of lithium bromide in the strong solution.", unit: "kg/kg" },
    ],
  },
  {
    n: 4,
    title: "Four heats and one ratio",
    body: "The machine meets its surroundings through four heats.  Two go in: the heat of the hot water at the generator and the heat of the chilled stream at the evaporator.  Two come out, both into the cooling water: at the condenser and at the absorber.  The pump adds "
      + "so little work that it cannot be drawn on the same scale.\n\nThe {@heat-ratio|heat ratio} compares what is sold with what is paid.  In a single-effect machine it stays below one, for a simple reason.  One kilogram of vapor is made once in the generator and "
      + "used once in the evaporator.  Making it from the solution costs more than its evaporation gives back, because the salt must let go of the water and the solution must be heated as well.\n\nThe second law sets a higher limit.  A reversible machine between the same three "
      + "temperatures would give more than one unit of cold per unit of heat.  Example 4 puts the two side by side.  The figure shows the balance: the two bars have the same length, and the cooling water receives more than twice the cold.",
    formula: String.raw`\zeta = \frac{\dot Q_\mathrm{e}}{\dot Q_\mathrm{g}} \;\le\; \left(1 - \frac{T_0}{T_\mathrm{g}}\right)\frac{T_\mathrm{e}}{T_0 - T_\mathrm{e}}`,
    where: [
      { sym: "\\zeta", means: "Heat ratio of the machine.", unit: "-" },
      { sym: "\\dot Q_\\mathrm{e}", means: "Cold: heat taken in at the evaporator.", unit: "kW" },
      { sym: "\\dot Q_\\mathrm{g}", means: "Heat taken in at the generator.", unit: "kW" },
      { sym: "T_0", means: "Temperature at which heat is given to the cooling water, here that of the condenser.", unit: "K" },
      { sym: "T_\\mathrm{g}", means: "Temperature of the generator.", unit: "K" },
      { sym: "T_\\mathrm{e}", means: "Temperature of the evaporator.", unit: "K" },
    ],
    leadsTo: { tool: "cold-from-heat", toolLabel: "Cold from heat", stepTitle: "Yes: heat can drive a refrigerator, in two ways",
      body: "That section derives the limit on the right from a heat engine that drives a refrigerator." },
  },
  {
    n: 5,
    title: "The solution exchanger",
    body: "The strong solution leaves the generator hot and is wanted cool in the absorber.  The weak solution leaves the absorber cool and is wanted hot in the generator.  An exchanger lets one serve the other.  With many kilograms of solution for each kilogram of vapor, the heat at stake is large.\n\n"
      + "The cold does not change with the exchanger.  The vapor flow is fixed by the two mass fractions, and these by the temperatures and pressures.  What changes is the bill: the generator has to add less heat, and the absorber has to reject less.  The two savings are equal.\n\n"
      + "The effectiveness used here says how far the weak solution travels from the temperature of the absorber toward that of the generator.  The control moves over the recorded machines.  In the first plot the heat ratio climbs and its slope grows.  In the second the two lines are the temperatures of the "
      + "two solutions along the exchanger, and the gap between them drives the heat.  When the effectiveness rises the gap closes, and the surface needed grows much faster than the heat recovered.  The product of the surface and its {@overall-heat-transfer-coefficient|overall heat-transfer coefficient} measures that growth.",
    formula: String.raw`\varepsilon = \frac{T_\mathrm{w} - T_\mathrm{a}}{T_\mathrm{g} - T_\mathrm{a}} \qquad U A = \frac{\dot Q_\mathrm{x}}{\Delta T_\mathrm{lm}}`,
    where: [
      { sym: "\\varepsilon", means: "Effectiveness of the exchanger, on the side of the weak solution.", unit: "-" },
      { sym: "T_\\mathrm{w}", means: "Temperature of the weak solution at the exit of the exchanger.", unit: "K" },
      { sym: "T_\\mathrm{a}", means: "Temperature of the weak solution that leaves the absorber.", unit: "K" },
      { sym: "T_\\mathrm{g}", means: "Temperature of the generator.", unit: "K" },
      { sym: "U A", means: "Overall heat-transfer coefficient times the surface of the exchanger.", unit: "kW/K" },
      { sym: "\\dot Q_\\mathrm{x}", means: "Heat that passes from the strong to the weak solution.", unit: "kW" },
      { sym: "\\Delta T_\\mathrm{lm}", means: "Logarithmic mean of the temperature differences at the two ends.", unit: "K" },
    ],
    leadsTo: { tool: "heat-between-two-streams", toolLabel: "Heat between two streams", stepTitle: "Integrated forms: log-mean difference and effectiveness",
      body: "That section derives the logarithmic mean and defines the effectiveness from the rate equation." },
  },
  {
    n: 6,
    title: "Two walls",
    body: "Raise the generator temperature and more water boils out.  Lower it and the vapor dwindles.  How far can one go each way?\n\nThe first wall is on the cold side.  Below a certain temperature the weak solution does not boil at the pressure of the condenser.  No vapor leaves, and the machine makes no cold.\n\n"
      + "The second wall is on the hot side.  Hotter solution is stronger solution, and strong lithium bromide is close to the edge of its solubility.  When it cools, crystals appear and can block a pipe.  The generator itself is safe, because it is hot.  "
      + "The danger is where the same strong solution is coldest: at the cold end of the exchanger and behind the valve.  Behind the valve a little water can flash, which cools the liquid and leaves it slightly stronger.\n\nThe first figure draws the loop on a map of temperature against mass fraction.  The "
      + "two slanted lines are the boiling lines at the two pressures.  The shaded area is where crystals form.  Move the control to hotter generators and watch the right side of the loop slide toward the shade.  The second figure gives the cold and the heat ratio for the same machines, with the walls at both ends.\n\n"
      + "A larger exchanger also cools the strong solution.  With the generator at 90 °C it meets another limit first: the strong solution cannot leave colder than the weak solution that cools it.",
    formula: String.raw`\Delta T_\mathrm{cr} = T - T_\mathrm{cr}(w) > 0`,
    where: [
      { sym: "\\Delta T_\\mathrm{cr}", means: "Distance of a solution to the crystallization line.", unit: "K" },
      { sym: "T", means: "Temperature of the solution.", unit: "K" },
      { sym: "T_\\mathrm{cr}", means: "Temperature at which a solution of that strength begins to crystallize, from measured points.", unit: "K" },
      { sym: "w", means: "Mass fraction of lithium bromide in the solution.", unit: "kg/kg" },
    ],
    note: "In the engine: a solution below the crystallization line stops the run, with a message that gives the distance in kelvin.  The line joins the thirty points that Boryta measured.",
  },
  {
    n: 7,
    title: "Where the cold is lost",
    body: "A reversible machine would give more cold for the same heat.  Where does the difference go?  {@entropy-generation|Entropy generation} answers device by device.\n\nEach device receives {@entropy|entropy} with its streams and with its heat, and gives entropy away in the same two "
      + "ways.  What leaves in excess was made inside.  Every unit of entropy made costs cold, and the exchange rate is the same for all devices: it depends only on the temperatures of the condenser and of the evaporator.  The bars can therefore be read in either unit, and with the cold that is delivered they add up to that of the reversible machine.\n\n"
      + "Three devices make almost everything: the absorber, the exchanger and the generator.  They have the same cause.  Heat passes between liquids whose temperatures differ, or a liquid of one strength and temperature is mixed into another.  The solution carries these losses, not the refrigerant.  "
      + "The two valves, the condenser and the evaporator matter little, and the pump not at all.",
    formula: String.raw`\begin{gathered}\dot S_\mathrm{gen} = \dot S_\mathrm{out} - \dot S_\mathrm{in} - \sum \frac{\dot Q}{T} \\ \Delta \dot Q_\mathrm{e} = \frac{T_0\, \dot S_\mathrm{gen}}{T_0/T_\mathrm{e} - 1}\end{gathered}`,
    where: [
      { sym: "\\dot S_\\mathrm{gen}", means: "Entropy made in a device.", unit: "kW/K" },
      { sym: "\\dot S_\\mathrm{in}, \\dot S_\\mathrm{out}", means: "Entropy carried by the streams that enter and leave.", unit: "kW/K" },
      { sym: "\\dot Q", means: "Heat that enters the device, negative when it leaves.", unit: "kW" },
      { sym: "T", means: "Temperature of the fluid of the machine where the heat passes.", unit: "K" },
      { sym: "\\Delta \\dot Q_\\mathrm{e}", means: "Cold lost through that entropy.", unit: "kW" },
      { sym: "T_0", means: "Temperature of the condenser.", unit: "K" },
      { sym: "T_\\mathrm{e}", means: "Temperature of the evaporator.", unit: "K" },
    ],
    note: `In the engine: the entropies of the streams are those of the report of the run.  That report counts the heat of a mixer at the temperature of its coldest stream, for the absorber the vapor at 5 °C, and prints ${g(REPORT_ABSORBER)} W/K for it.  The absorber gives its heat away at 40 °C and above, and the bars count it at 40 °C, where the result is ${g(loss("absorber").made)} W/K.`,
  },
  {
    n: 8,
    title: "What to choose",
    body: "Back to the hot water at 95 °C.  The generator has to stay a few kelvin below it, or no heat would pass.  That alone keeps the machine away from the hot wall.\n\nWithin the room that is left, the cold grows almost along a straight line with the generator temperature, while the heat ratio soon levels off.  "
      + "If the heat is free, the machine is bought for its cold, so the generator should run as hot as the water allows.  The heat ratio still matters, because all the heat that enters goes on to the cooling tower.\n\nThe exchanger follows from the surface.  From 0.6 to 0.7 the heat ratio gains at "
      + "a moderate price.  From 0.7 to 0.8 the surface doubles for a similar gain.  A generator at 90 °C with an exchanger between 0.6 and 0.7 is a sound answer, some ten kelvin away from the first wall and well clear of the crystals.\n\nA real machine adds what the balances leave out.  The surfaces of the absorber "
      + "need their own temperature differences, so the cooling water must be colder than 40 °C.  Air that leaks into the vacuum has to be pumped away.  And when the machine stops everything cools to room temperature.  The strong solution would crystallize in its pipes, so the pump first runs on without heat until the solution has taken back enough water.",
  },
];

export const CHILLER_LIMITS: readonly LessonLimit[] = [
  { id: "not-a-machine", title: "A designed case, with no plant behind it",
    body: `The temperatures, the pressures and the flow are choices of the case.  It is no published machine, and nothing in the chapter is validated against a plant.  The ${QUOTE.heatRatio.toFixed(2)} quoted in Example 4 is a typical value for other conditions: it shows that the size is right and tests nothing.` },
  { id: "equilibrium", title: "Streams that leave at equilibrium",
    body: "The strong solution leaves the generator at equilibrium with the vapor.  In a real generator and a real absorber the solution leaves short of equilibrium, so the gap between the two strengths is narrower and more solution has to circulate." },
  { id: "inside", title: "Temperatures inside the machine",
    body: "The four heats are counted at the temperatures of the fluids of the machine.  The hot water, the cooling water and the chilled water need further differences outside it.  Pressure drops and heat losses are zero." },
  { id: "accuracy", title: "Accuracy of the solution data",
    body: `The authors of the formulation state 2.1 % for the vapor pressure, which moves a boiling temperature by about ${f(BOIL_UNCERTAINTY)} K.  The crystallization line is a set of measured points joined by straight pieces, steep near the hot wall.  A distance of a few kelvin to that line is therefore no safe margin.` },
  { id: "one-weak", title: "One weak solution",
    body: "In all the runs the absorber delivers the same weak solution at 40 °C.  A colder cooling water would allow a weaker solution, which moves both walls." },
];

export function chillerQuiz(): QuizQuestion[] {
  const b = BASE, hot = atGen(98), e8 = atEff(0.8), names = { ab: "the absorber", c: "the condenser", p: "the solution pump", v: "the refrigerant valve" };
  const first = EXCHANGER[0]!, last = GENERATOR[GENERATOR.length - 1]!;
  return [
    { id: "chiller-thirst", steps: [1], origins: ["engine"],
      q: "Why does vapor flow from water at 5 °C to a lithium bromide solution at 40 °C?",
      options: ["because heat flows from cold to hot in a vacuum", "because the vapor pressure of the solution is the lower one", "because the pump sucks the vapor", "because the solution is colder inside than outside"], correct: 1,
      feedback: "Vapor goes toward the lower vapor pressure.  The salt lowers that of the solution so much that 35 K of extra temperature do not make up for it.",
      hint: "Read the two curves on the level line of the first figure.", hintStep: 1 },
    { id: "chiller-circulation", steps: [3], origins: ["engine", "page"],
      q: `The weak solution holds 0.579 of its mass as salt, the strong one ${f(hot.wStrong, 3)} (generator at 98 °C). How many kilograms of weak solution are pumped for each kilogram of vapor?`,
      options: [g(1 / hot.wStrong), g(hot.wStrong / 0.579), g(circulation(hot)), g(circulation(b))], correct: 2,
      feedback: `The salt balance gives ${f(hot.wStrong, 4)}/(${f(hot.wStrong, 4)} − 0.579) = ${g(circulation(hot))}.  At 90 °C the gap is narrower and the ratio is ${g(circulation(b))}.`,
      hint: "Divide the strong mass fraction by the difference of the two.", hintStep: 3 },
    { id: "chiller-exchanger", steps: [5], origins: ["engine"],
      q: "A larger solution exchanger is installed.  The generator stays at 90 °C and the pump still sends 1 kg/s of weak solution round. What happens to the cold and to the heat paid?",
      options: ["both grow", "the cold grows, the heat paid stays", "both fall", "the cold stays, the heat paid falls"], correct: 3,
      feedback: `The vapor flow is fixed by the two strengths, so the cold stays at ${g(b.Qe)} kW.  From an effectiveness of ${first.eff} to ${e8.eff} the generator heat falls from ${g(first.Qg)} to ${g(e8.Qg)} kW.`,
      hint: "Ask what fixes the vapor flow.", hintStep: 5 },
    { id: "chiller-below-one", steps: [4], origins: ["page"],
      q: "Why does the heat ratio of a single-effect machine stay below one?",
      options: ["one kilogram of vapor costs more heat to boil out of the solution than it takes up when it evaporates", "the second law forbids values above one", "the pump consumes the difference", "part of the vapor is lost to the air"], correct: 0,
      feedback: "Each kilogram of vapor is made once and used once.  The second law would allow more than one for a reversible machine between the same temperatures.",
      hint: "Compare the two heats for one kilogram of vapor.", hintStep: 4 },
    { id: "chiller-cold-wall", steps: [6], origins: ["engine"],
      q: "The hot water of a machine cools down until the generator is at 80 °C. The two pressures have not changed. What does the machine deliver?",
      options: ["half of the cold", "the same cold at a lower heat ratio", "no cold, because the solution no longer boils", "crystals in the generator"], correct: 2,
      feedback: `At the pressure of the condenser the weak solution starts to boil at ${f(T_FIRST_VAPOR)} °C.  Below that temperature no vapor leaves the generator.`,
      hint: "Find the start of the upper boiling line at the weak mass fraction.", hintStep: 6 },
    { id: "chiller-crystals", steps: [6, 8], origins: ["engine", "page"],
      q: "Where in the machine do crystals threaten?",
      options: ["in the generator, where the solution is strongest", "in the strong solution at its coldest, behind the exchanger and the valve", "in the condenser", "in the weak solution at the pump"], correct: 1,
      feedback: `The strong solution of the generator at 90 °C would crystallize at ${f(crystallizesAt(b.wStrong))} °C, far below 90 °C.  Its distance to that line shrinks as it cools, first in the exchanger and then in the valve.  The weak solution would have to reach ${f(crystallizesAt(stream("weakLP").w))} °C.`,
      hint: "Strength alone does not make crystals; look for the lowest temperature on the strong side.", hintStep: 6 },
    { id: "chiller-loss", steps: [7], origins: ["page"],
      q: "Which device costs the machine most of its lost cold?",
      options: [names.c, names.p, names.v, names.ab], correct: 3,
      feedback: `The absorber makes ${g(loss("absorber").made)} of the ${g(ENTROPY_MADE)} W/K.  The exchanger and the generator follow.  All three handle the solution, whose large flow has to be heated, cooled and mixed for each kilogram of vapor.  The heat ratio without any exchanger would be ${f(RATIO_WITHOUT, 3)} in place of ${f(heatRatio(b), 3)}, and at 98 °C it reaches only ${f(heatRatio(last), 3)}.`,
      hint: "Look for the longest bar.", hintStep: 7 },
  ];
}
export const CHILLER_QUIZ: readonly QuizQuestion[] = chillerQuiz();
