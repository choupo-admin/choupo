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
  operatingWindowLesson -- the text of the chapter `operating-window` (BACKLOG
  C417 with C218): the temperature and pressure of a route as what four
  readings leave open.  The sections are READINGS over several routes; a route
  stands whole only on its card (section 8, operatingWindowCards.ts).  Every
  number of a run or of a source comes from operatingWindowFacts.ts, and
  tests/operatingWindow.test.ts holds the words to the recorded rows.
\*---------------------------------------------------------------------------*/

import {
  BEDS, EO, GAUZE, GAUZE_ZERO, HEAT_RATIO, HILLS, KELVIN, LOOP, NH3_COLD, PUBLISHED, RECYCLE_PER_MAKEUP, c, crossing, dialkyl, f, g, kept, locus, nh3, pct, rateAt, stairAt,
} from "./operatingWindowFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const WINDOW_TITLE = "Operating windows: why each route runs where it runs";

const N = PUBLISHED.nitric, A = PUBLISHED.ammonia, E = PUBLISHED.ethyleneOxide;

export const WINDOW_OPENING = `Three plants make three bulk chemicals from gases over a solid catalyst.  One burns ammonia on a hot metal gauze, at ${N.t[0]} to ${N.tMax} °C, and then cools the gas almost to room temperature.  One works at ${A.bar[0]} to ${A.bar[1]} bar and `
  + `sends most of its gas round and round.  One lets the gas leave the reactor with only ${E.y[0]} to ${E.y[1]} % of product, on purpose.  Why so different?  None of these choices is a tradition.  Each follows from four questions that can be asked of any reaction.`;

export const WINDOW_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Four questions for any reaction",
    defines: [{ id: "operating-window", name: "Operating window", terms: ["operating window", "operating windows"] }],
    body: "Think of a cook with one pan.  A cold pan never finishes the dish, and a very hot one burns it.  Between the two there is a range that works, and the range depends on the dish.\n\n"
      + "A reactor has the same kind of range, in temperature and in pressure.  It is called the operating window of the route.  Four questions draw its sides.  How far does equilibrium let the reaction go?  How fast does it get there?  What else can the same feed become?  "
      + "How much heat does it make, and where does that heat go?\n\nThe example starts with the first two questions and small numbers.  A substance A turns into B and back.  The reaction gives off heat, so its {@equilibrium-constant|equilibrium constant} is smaller when it is hot.  "
      + "The formula gives the {@conversion|conversion} at equilibrium, and the example adds a rate that doubles every 20 K.",
    derivation: [
      { step: "At equilibrium the ratio of the amounts of B and A is the equilibrium constant.", eq: String.raw`K = \frac{n_\mathrm{B}}{n_\mathrm{A}}` },
      { step: "Starting from pure A, a fraction X has become B.", eq: String.raw`K = \frac{X}{1 - X}` },
    ],
    formula: String.raw`X = \frac{K}{1 + K}`,
    where: [
      { sym: "K", means: "Equilibrium constant of A = B.", unit: "-" },
      { sym: "n_\\mathrm{A}, n_\\mathrm{B}", means: "Amounts of A and of B at equilibrium.", unit: "mol" },
      { sym: "X", means: "Conversion of A at equilibrium.", unit: "-" },
    ],
  },
  {
    n: 2,
    title: "How far: the main reactions on one sheet",
    body: "The first question has an answer before any reactor is built.  The equilibrium constant follows from tabulated enthalpies and entropies through the {@reaction-gibbs-energy|reaction Gibbs energy}.  The figure draws its logarithm for seven reactions of the six routes.\n\n"
      + "Two things can be read from each line.  The first is the slope.  Six lines fall as the gas gets hotter, because these reactions release heat.  The seventh rises: nitrogen and oxygen take in heat when they form NO.  It returns in the section on the race of two times.\n\n"
      + "The second is the place where a line crosses zero.  There the constant is one, and neither side wins clearly at 1 bar.  Methanol and ammonia cross first, below 200 °C.  Sulfur trioxide holds out until about 1050 K.  Ethylene oxide does not cross within the frame.\n\n"
      + "The reactions that burn ammonia or ethylene completely are not drawn.  Their constants are so large that the lines lie far above the frame at every temperature.  For them equilibrium is no limit at all, and that will matter.",
    formula: String.raw`\ln K = -\frac{\Delta G^\circ}{R\,T} \qquad \frac{\mathrm{d} \ln K}{\mathrm{d}(1/T)} = -\frac{\Delta H^\circ}{R}`,
    where: [
      { sym: "K", means: "Equilibrium constant for ideal gases, with pressures in bar.", unit: "-" },
      { sym: "\\Delta G^\\circ", means: "Standard Gibbs energy of the reaction.", unit: "J/mol" },
      { sym: "\\Delta H^\\circ", means: "Standard enthalpy of the reaction, negative when it releases heat.", unit: "J/mol" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature.", unit: "K" },
    ],
    leadsTo: { tool: "reaction-equilibrium", toolLabel: "Reaction equilibrium", stepTitle: "The equilibrium constant from the chemical potentials", body: "That section derives the constant that this one only reads." },
  },
  {
    n: 3,
    title: "Pressure and feed pay for what temperature costs",
    body: "Four of the reactions make fewer molecules than they use.  Ammonia goes from four to two, methanol from three to one, cumene from two to one, and sulfur trioxide from one and a half to one.  Squeeze such a gas and it yields toward the side that takes less room.  Pressure can therefore buy back what a hot reactor loses.\n\n"
      + "The size of the purchase depends on the reaction.  Ammonia needs it badly.  At 450 °C the equilibrium gas holds very little ammonia at 10 bar and more than a quarter at 200 bar.  Sulfur trioxide hardly needs it: near 700 K the conversion is almost complete at 1 bar.  That is why one plant is built of thick steel and the other works near atmospheric pressure.\n\n"
      + "In the first figure each color is a pressure.  The solid line counts the attraction and the size of the molecules, through the {@fugacity|fugacity}, and the dashed one treats the gas as ideal.  The gap opens as the pressure rises.  In the second figure the solid lines stop at the cold end of 80 and 100 bar.  There the product condenses, so the gas is no longer alone in the reactor.",
    formula: String.raw`K_y = K \left(\frac{P}{P^\circ}\right)^{-\Delta \nu}`,
    where: [
      { sym: "K_y", means: "Equilibrium constant written with mole fractions, ideal gas.", unit: "-" },
      { sym: "K", means: "Equilibrium constant, with pressures in bar.", unit: "-" },
      { sym: "P", means: "Pressure.", unit: "bar" },
      { sym: "P^\\circ", means: "Standard pressure, 1 bar.", unit: "bar" },
      { sym: "\\Delta \\nu", means: "Change in the number of molecules, negative when the reaction makes fewer.", unit: "-" },
    ],
    leadsTo: { tool: "equilibrium-landscapes", toolLabel: "Equilibrium composition maps", stepTitle: "Effect of temperature and pressure on the equilibrium", body: "That section holds the ammonia map at 1, 10 and 100 bar and the maps of four other systems." },
  },
  {
    n: 4,
    title: "How fast: the hill",
    body: "Equilibrium says how far a reaction can go and nothing about the time it takes.  At 25 °C and 1 atm the equilibrium gas would be almost all ammonia, and yet nitrogen and hydrogen can stand together for years.\n\n"
      + "Heat makes every step faster.  But a reversible reaction also runs backward, and the net rate is the difference.  Close to equilibrium the two directions cancel.  For a reaction that releases heat, equilibrium comes closer as the gas gets hotter.  So the net rate climbs with temperature, reaches a top and falls to zero.  It has the shape of a hill.  The formula says the same: the {@reaction-quotient|reaction quotient} approaches the equilibrium constant, and the bracket goes to zero.\n\n"
      + "The first figure is that hill for ammonia on an iron catalyst.  The left flank belongs to the rate constant.  The right flank is equilibrium arriving.  Compare the two curves: when more nitrogen has reacted the hill is lower and its top lies at a lower temperature.  To stay on top, the gas should be cooled as it reacts.\n\n"
      + "The second figure follows the top as the conversion grows.  Choose a pressure and see how the whole line moves.  Ammonia is the only one of the six routes with a rate law in the catalogue of this simulator.  For the other five the cold side of the window belongs to the catalyst and is quoted, not computed.",
    formula: String.raw`r = r_\mathrm{f} \left(1 - \frac{Q}{K}\right)`,
    where: [
      { sym: "r", means: "Net rate per volume of catalyst.", unit: "kmol/(m3 h)" },
      { sym: "r_\\mathrm{f}", means: "Rate of the forward reaction alone.", unit: "kmol/(m3 h)" },
      { sym: "Q", means: "Reaction quotient: the expression of K written with the actual gas.", unit: "-" },
      { sym: "K", means: "Equilibrium constant at the temperature of the gas.", unit: "-" },
    ],
    note: "In the engine: the law is that of Dyson and Simon (1968), written in the case props/kinetics/ammoniaRate01_dyson_simon and evaluated by the operation rateLawBench.  The rate shown is the intrinsic one, without diffusion inside the pellet.",
    leadsTo: { tool: "thiele", toolLabel: "Diffusion in a catalyst pellet", stepTitle: "Effectiveness factor", body: "That section shows how much of the intrinsic rate a pellet delivers." },
  },
  {
    n: 5,
    title: "What else the feed can become",
    body: "Sometimes equilibrium allows the wanted product almost completely, and still allows something else far more.  Burning is the usual rival.  A mixture of ethylene and oxygen can give ethylene oxide.  It can also give carbon dioxide and water, and that is where equilibrium wants to go.\n\n"
      + "The figure shows three such pairs.  The upper bar is the equilibrium when only the wanted reaction may run.  The lower bar is the equilibrium when every reaction may run.  In each pair the product all but vanishes.\n\n"
      + "These products exist only because a catalyst opens one door and leaves the other nearly shut.  A hotter catalyst pushes harder on both doors.  For ethylene oxide the rival gains, and the {@selectivity|selectivity} falls.  On the platinum gauze it is the other way round, and the hotter gauze favors NO.  So the window is set by a race between reactions.  "
      + "The bars show what equilibrium would do and do not show how selective a real catalyst is.\n\nThe feed offers a gentler tool.  In cumene the rival is the product itself, which can react with propylene once more.  Extra benzene keeps the propylene busy.  The price is a larger recycle of benzene.",
    formula: String.raw`S = \frac{n_\mathrm{product}}{n_\mathrm{reacted}}`,
    where: [
      { sym: "S", means: "Selectivity: share of the reactant consumed that became the wanted product.", unit: "mol/mol" },
      { sym: "n_\\mathrm{product}", means: "Reactant that ended in the wanted product.", unit: "mol" },
      { sym: "n_\\mathrm{reacted}", means: "Reactant consumed by all the reactions.", unit: "mol" },
    ],
    leadsTo: { tool: "declared-pathways", toolLabel: "Declared pathways", stepTitle: "Species list and reaction list", body: "That section explains how a list of allowed reactions states what a catalyst does." },
  },
  {
    n: 6,
    title: "How much heat: beds, tubes and gauze",
    body: "Every route here releases heat while it makes its product.  Without cooling, that heat stays in the gas.  Divide the heat of reaction by the heat capacity of the gas, and the result is a number of degrees for each unit of conversion.  It is a straight line on a plane of conversion against temperature.\n\n"
      + "The figure shows that plane for sulfur dioxide.  The curve is equilibrium.  A bed starts at the bottom of a slanted line and climbs until it meets the curve.  There it stops, hot and incomplete.  The gas is cooled along a level line, which costs no conversion, and enters the next bed.  The result is a staircase.\n\n"
      + "The last steps are small, as the second plot shows.  Then comes a clever move.  The sulfur trioxide already made is washed out between two beds.  The bed stays the same and the curve moves, because the product is gone.\n\n"
      + "Other routes handle their heat in other ways.  The ammonia gauze cools only by the gas that passes: its temperature is the one at which the feed carries away the heat.  Ethylene oxide has a violent rival, so the catalyst sits in tubes bathed in a coolant and little reacts on each pass.  An ammonia converter climbs the same kind of staircase, often cooled by cold gas between the beds.",
    formula: String.raw`\Delta T = \frac{n_0\, X\, (-\Delta H)}{\sum_i n_i\, c_{p,i}}`,
    where: [
      { sym: "\\Delta T", means: "Temperature rise of a bed without cooling.", unit: "K" },
      { sym: "n_0", means: "Reactant fed.", unit: "mol" },
      { sym: "X", means: "Conversion reached in the bed.", unit: "-" },
      { sym: "\\Delta H", means: "Enthalpy of reaction per mole of that reactant.", unit: "J/mol" },
      { sym: "n_i", means: "Amount of species i in the gas.", unit: "mol" },
      { sym: "c_{p,i}", means: "Molar heat capacity of species i.", unit: "J/(mol K)" },
    ],
    note: "In the engine: each bed is a gibbsReactor with mode adiabatic, which searches for the temperature at which the equilibrium gas has the enthalpy of its feed.  The inlet temperatures were chosen for this chapter.",
    leadsTo: { tool: "vanheerden", toolLabel: "Thermal stability of a reactor", stepTitle: "Ignition, extinction and hysteresis", body: "That section shows how a reaction that heats its own feed lights up and goes out." },
  },
  {
    n: 7,
    title: "The race of two times",
    body: "One line in the figure of the constants rose with temperature: nitrogen and oxygen form NO when they are hot.  Cooled slowly, the gas gives the NO back.  Then why does a hot flame leave NO in cold smoke?\n\n"
      + "Cooling and reacting are two clocks.  One counts the time spent at each temperature.  The other counts the time that NO needs to decompose.  The second clock slows down enormously as the gas cools.  At some temperature it falls behind, and from there on the composition is frozen.  Chemists call this a quench.\n\n"
      + "The first figure shows the chemical clock.  Five gases start with too much NO and are held at constant temperature.  All of them fall toward their equilibrium, and the colder ones need far more time.\n\nThe second figure is the race.  A gas at 2500 K, at equilibrium, is cooled in steps of 100 K.  The control sets the cooling rate.  "
      + "Fast cooling keeps nearly all the NO, and slow cooling loses more than half.  Read the figure from left to right, as time runs.  Below about 1800 K every curve is level.\n\n"
      + "The same clocks run in a nitric acid plant.  The NO made on the gauze is not at equilibrium with nitrogen, but at that temperature it decomposes too slowly to matter.  The next step, from NO to NO₂, comes only after cooling.  Its equilibrium wants the gas cold, and so does its rate, which is a rare thing.",
    formula: String.raw`t_\mathrm{cool} = \frac{\Delta T}{\beta}`,
    where: [
      { sym: "t_\\mathrm{cool}", means: "Time spent in a step of the staircase, to be compared with the time the reaction needs there.", unit: "s" },
      { sym: "\\Delta T", means: "Height of the step, 100 K.", unit: "K" },
      { sym: "\\beta", means: "Cooling rate.", unit: "K/s" },
    ],
    note: "In the engine: each hold is an isothermal run of batchReactor on the mechanism of the case batch/combustion/nox01_zeldovich_postflame, and starts from the end of the hold above it.  The share is counted per atom of nitrogen.",
    leadsTo: { tool: "fast-and-slow", toolLabel: "Fast and slow variables", stepTitle: "Fast equilibrium feeding a slow step", body: "That section treats two clocks that run at very different speeds." },
  },
  {
    n: 8,
    title: "Six cards",
    body: "Each card puts the four questions to one route and sets the published window under the answers.  Read a card from the top and ask at each line which side of the window it draws.\n\n"
      + "Two patterns stand out.  In ammonia, methanol and sulfur trioxide the limit is equilibrium.  The plant answers with pressure, with a loop, or with cooling between beds.  In nitric acid, ethylene oxide and cumene equilibrium is generous and the rival is the problem.  The plant answers with a catalyst, a careful temperature, a low conversion or an excess of one reactant.\n\n"
      + "Methanol belongs to both groups: methane would win if the catalyst allowed it.",
    leadsTo: { tool: "tree-of-chemistry", toolLabel: "Tree of chemistry", stepTitle: "Roots and routes", body: "The equations on the cards are those of the routes in that graph, where each route also has its family, its yield and its neighbors." },
  },
  {
    n: 9,
    title: "What the four questions do not price",
    body: "A window says where a route can run.  It does not say where it earns most.\n\nPressure costs compression work and thick steel.  A catalyst ages, and poisons in the feed shorten its life, so a plant may have to raise the temperature over the years to keep its rate.  Mixtures of ethylene and oxygen can explode, and that limits the oxygen in the feed.  "
      + "The absorbers that turn NO₂ and SO₃ into acids have windows of their own.\n\nThe window can also move.  A new catalyst that works at a lower temperature needs less pressure for the same conversion.  Methanol went that way: the first process ran at 300 bar, and a copper catalyst brought the pressure below 100.",
    leadsTo: { tool: "process-safety", toolLabel: "Process safety", stepTitle: "The inherently safer principles", body: "That section treats the lower pressure of a loop as a way to remove a hazard." },
  },
];

export const WINDOW_LIMITS: readonly LessonLimit[] = [
  { id: "one-rate", title: "One rate law for six routes",
    body: "Only ammonia has a measured rate law here.  For the other five routes the chapter gives equilibrium, the rival and the heat.  The lowest useful temperature of their catalysts is quoted from a document or left out." },
  { id: "ideal-maps", title: "Ideal gas and gas phase",
    body: "The equilibrium of sulfur dioxide, NO₂, cumene and ethylene oxide is that of an ideal gas at 1 to 10 bar.  Only the curves of ammonia and methanol count the real gas.  A state in which a liquid forms is marked and not drawn." },
  { id: "chosen", title: "Temperatures chosen for the chapter",
    body: "The inlets of the sulfur dioxide beds and all the temperatures of cumene are choices made here.  The document on cumene prints no temperature and no pressure, so its card has none." },
  { id: "staircase", title: "A staircase in place of a ramp",
    body: "The quench is a series of holds at constant temperature, on one burnt gas at 1 atm with about 1 % of NO.  In the runs at a single temperature the gas starts with the radicals it had at 2125 K, so the very first instants belong to them." },
  { id: "plant", title: "One plant",
    body: `The measured numbers of a plant are those of one ammonia converter, at ${PUBLISHED.ammoniaPlant.atm} atm.  The other windows come from public documents on emissions, written between 1986 and 1998, and from one review.  They describe the processes of their time, and newer plants can differ.` },
];

export function windowQuiz(): QuizQuestion[] {
  const cold = rateAt(HILLS.low, 600), top = locus(200, 0.15), top30 = locus(200, 0.3), slow = stairAt(1), last = BEDS.series[4]!, fourth = BEDS.series[3]!;
  return [
    { id: "window-cold-ammonia", steps: [4], origins: ["engine"],
      q: `At 25 °C and 1 atm the equilibrium gas holds ${pct(NH3_COLD)} of ammonia.  Why is ammonia not made there?`,
      options: ["equilibrium is worse in the cold", "the pressure would have to be too high", "no catalyst gives a useful rate at that temperature", "ammonia decomposes at 25 °C"], correct: 2,
      feedback: `Equilibrium is excellent in the cold, and the rate is not.  On the law used here the rate at 600 K is already ${g(top.r / cold, 2)} times below its top, at 200 atm and a conversion of 0.15.  It falls further with every kelvin below.`,
      hint: "Read the left flank of the hill.", hintStep: 4 },
    { id: "window-best-temperature", steps: [4], origins: ["engine"],
      q: "Which temperature is best for making ammonia at 200 atm?",
      options: ["a lower one the further the gas has reacted", "450 °C, always", "the highest that the catalyst survives", "the temperature at which the rate is zero"], correct: 0,
      feedback: `The top of the hill moves from ${top.T} K at a conversion of 0.15 to ${top30.T} K at 0.30.  The value of 450 °C is close to the second point and holds only there.`,
      hint: "Compare the two hills of the first figure.", hintStep: 4 },
    { id: "window-low-conversion", steps: [5, 6], origins: ["engine", "reference"],
      q: "Why does an ethylene oxide reactor let so little react on each pass?",
      options: ["equilibrium stops the reaction early", "the reaction is too slow", "the product would condense in the tubes", "the rival is combustion, which equilibrium favors and which releases far more heat"], correct: 3,
      feedback: `Alone, the wanted reaction would reach ${pct(EO(600).alone, 1)} at 600 K.  Combustion releases ${f(HEAT_RATIO)} times as much heat per mole of ethylene.  Little reaction per pass and cooled tubes keep the temperature in hand.`,
      hint: "Look at the first pair of bars.", hintStep: 5 },
    { id: "window-absorption", steps: [6], origins: ["engine"],
      q: "Why is sulfur trioxide washed out before the last bed?",
      options: ["to cool the gas", "to let equilibrium convert most of the sulfur dioxide that is left", "to protect the catalyst from the acid", "to raise the pressure"], correct: 1,
      feedback: `With the product gone, the conversion at equilibrium rises from ${f(fourth.X, 3)} to ${f(last.X, 4)}, with the same inlet of ${last.tIn} °C.  The bed does not change.  The curve does.`,
      hint: "Compare the two curves of the second plot.", hintStep: 6 },
    { id: "window-nitric", steps: [5, 7], origins: ["engine", "reference"],
      q: "A nitric acid plant oxidizes ammonia hot and at low pressure.  Then it cools and compresses the gas.  Why?",
      options: ["NO is the equilibrium product near 900 °C", "the gauze cannot stand pressure", "the first step is a race that a hot gauze wins, and the later ones make fewer molecules and want cold and pressure", "cold gas is cheaper to compress, and nothing else matters"], correct: 2,
      feedback: `Equilibrium would turn the ammonia into nitrogen: only ${pct(GAUZE.noAll / GAUZE.nh3All, 2)} of it would end as NO at ${f(c(GAUZE.T), 0)} °C.  The gauze wins by speed.  NO₂ forms and dissolves better in cold gas under pressure.`,
      hint: "Treat the steps separately.", hintStep: 5 },
    { id: "window-quench", steps: [7], origins: ["engine"],
      q: "A gas at equilibrium at 2500 K is cooled by 100 K each second.  How much of its NO is left at 1300 K?",
      options: [`about ${pct(kept(slow))}`, "all of it", "what equilibrium allows at 1300 K", "none"], correct: 0,
      feedback: `The gas follows equilibrium only while it is hot.  Below about 1800 K the reaction is slower than the cooling, and ${pct(kept(slow))} stays for good.`,
      hint: "Set the control to the slowest cooling.", hintStep: 7 },
    { id: "window-benzene", steps: [5], origins: ["engine", "reference"],
      q: "Why does a cumene reactor receive several moles of benzene for each mole of propylene?",
      options: ["propylene would not react otherwise", "benzene is the cheaper reactant", "to lower the pressure", "cumene itself reacts with propylene, and extra benzene competes for it"], correct: 3,
      feedback: `At equilibrium at 500 K, ${pct(dialkyl(4).cumene)} of the propylene ends in cumene with four moles of benzene and only ${pct(dialkyl(1).cumene)} with one.`,
      hint: "Ask what the product can still do.", hintStep: 5 },
  ];
}
export const WINDOW_QUIZ: readonly QuizQuestion[] = windowQuiz();

/** Kept for the tests of the words: numbers that the text states in words. */
export const WORDS = { methanolZero: crossing("methanol")!.T, ammoniaZero: crossing("ammonia")!.T, so3Zero: crossing("so3")!.T, quarter: nh3(450, 200).real, recycle: RECYCLE_PER_MAKEUP, gauze: GAUZE_ZERO - KELVIN, loopBar: LOOP.bar };
