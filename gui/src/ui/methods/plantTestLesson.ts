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
  plantTestLesson -- the text of the chapter `plant-test` (BACKLOG C1062): a
  step test on a jacketed reactor, the three numbers read from it, three tuning
  rules, the loop closed with each, the same through an analyzer line, a test
  made of small pulses, spoiled tests, and other operating points.  The steps
  quote what the chapter declares (step, limits, line, pulses); the examples and
  the quiz take the results from plantTestFacts.ts.  tests/plantTest.test.ts
  holds the words (which rule is fast, what the line adds, which way a spoiled
  test errs) to the recorded runs.
\*---------------------------------------------------------------------------*/

import { ANALYZER, BASE, FIT, HOT, PULSES, RISE, SETTINGS, SIZES, f, span, spoiled, statsOf } from "./plantTestFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const PLANT_TEST_TITLE = "Test and tune";

export const PLANT_TEST_OPENING = "Tomorrow a controller will hold the composition of a reactor by moving the temperature of its jacket.  Somebody has to type its settings tonight, and nobody knows them.  The shift leader allows one test on the running plant.  "
  + "What should be done to the jacket?  What should be read from the record?  And how far can the numbers be trusted when the loop is closed, perhaps through an analyzer that was not there during the test?";

export const PLANT_TEST_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "One step, and a ruler",
    defines: [{ id: "process-reaction-curve", name: "Process reaction curve", terms: ["reaction curve", "reaction curves"] }],
    body: "A new shower in a hotel gives its secrets to a simple test.  Turn the tap a little, keep the hand still, and feel how long the water takes to change, how fast it changes, and how much.\n\n"
      + "The reactor is treated the same way.  It is a stirred vessel of 1 L in which A turns into B, with a jacket at 320 K.  The controller is off, and everything stands still.  Then the jacket is set 5 K hotter in one move, and nobody touches it again for 3000 s.  "
      + "The record of the answer is called the process reaction curve.\n\nWhy must the controller be off?  A controller that is awake answers the test.  The record would then show the reactor and the controller together, and a ruler could not tell them apart.\n\n"
      + "The figure is such a record.  Take a ruler to the lower plot before reading on.  How much does the composition climb in the end?  How long does it hesitate before it starts?  How long does the climb itself take?  Nothing else is needed to tune the loop.  The curve starts smoothly, so several answers to the second question are equally good.  Example 1 gives one person's answers, and section 2 does better.",
    note: "In the engine: the record is the first step of tutorials/ctrl/ctrl17_step_reaction_curve, a dynamic run with the loop open.  The two substances are synthetic, made for exercises.",
    leadsTo: { tool: "tank-response", toolLabel: "The tank in time", stepTitle: "A tracer at constant volume: the first-order lag",
      body: "That section explains why a stirred tank climbs along an exponential, and why 63 % of the way marks its time." },
  },
  {
    n: 2,
    title: "Two crossings instead of a guess",
    defines: [{ id: "apparent-dead-time", name: "Apparent dead time", terms: ["apparent dead time"] }],
    body: "The three readings have names.  The gain K says how far the composition moves for each kelvin of the jacket.  The {@time-constant|time constant} τ says how long the climb takes.  The apparent dead time θ is the wait before the climb seems to begin.\n\n"
      + "The gain is easy, because both ends of the curve are flat.  The other two depend on where the climb begins, and there the curve is as smooth as a beach.  Ten people with ten rulers will point at ten places.\n\n"
      + "The remedy is to read the curve where it is steep.  Mark the levels of 35.3 % and 85.3 % of the climb.  The curve crosses each of them at one sharp instant.  The two times then give τ and θ with the formula below.  It is exact for a curve that waits and then climbs along one exponential.\n\n"
      + "A computer does it another way.  It draws the model with trial values of the three numbers, and changes them until the distance to all the points of the record is smallest.  In the figure the points are the record, the line is that fit, and the two circles are the crossings.  "
      + "Look at the start.  The model stands still and then leaves with a sharp corner, while the reactor starts gently.  Further up they cannot be told apart.  A model that is wrong only in its first minute is good enough for many controllers.",
    derivation: [
      { step: "The model stays at its first value until t = θ and then climbs along an exponential.", eq: String.raw`\frac{y - y_0}{\Delta y} = 1 - \exp\left(-\frac{t - \theta}{\tau}\right)` },
      { step: "Solved for the time of a level.  At 35.3 % the logarithm is 0.4354 and at 85.3 % it is 1.9173.", eq: String.raw`t_{35} = \theta + 0.4354\,\tau \qquad t_{85} = \theta + 1.9173\,\tau` },
      { step: "The difference holds no θ, so it gives τ.  Put back into the first line, τ gives θ.", eq: String.raw`\tau = \frac{t_{85} - t_{35}}{1.4819} \qquad \theta = t_{35} - 0.4354\,\tau` },
    ],
    formula: String.raw`\begin{array}{l} K = \dfrac{\Delta y}{\Delta u} \\[2ex] \tau = \dfrac{t_{85} - t_{35}}{1.4819} \\[2ex] \theta = t_{35} - 0.4354\,\tau \end{array}`,
    where: [
      { sym: "K", means: "Gain of the process.", unit: "mol % B per K" },
      { sym: "y", means: "Measured variable, here the mole percentage of B in the reactor.", unit: "mol %" },
      { sym: "y_0", means: "Its value before the step.", unit: "mol %" },
      { sym: "\\Delta y", means: "Its change from one flat end to the other.", unit: "mol %" },
      { sym: "\\Delta u", means: "Size of the step, here of the jacket temperature.", unit: "K" },
      { sym: "\\tau", means: "Time constant of the climb.", unit: "s" },
      { sym: "\\theta", means: "Apparent dead time.", unit: "s" },
      { sym: "t", means: "Time since the step.", unit: "s" },
      { sym: "t_{35}, t_{85}", means: "Times at which 35.3 % and 85.3 % of the change are done.", unit: "s" },
    ],
  },
  {
    n: 3,
    title: "Where the wait comes from",
    body: "A wait suggests a pipe: the change has left and has not arrived yet.  Nothing of the kind lies between the jacket and the liquid here.  What makes the reactor wait?\n\n"
      + "Heat a pan of soup on an electric stove.  The plate has to get hot first, and only then does the soup begin to warm.  Seen from the soup, nothing happens for a while.  Two slow things in a row look like a delay.\n\n"
      + "In the reactor the jacket first warms the liquid.  That takes about half a minute.  Only the warmer liquid reacts faster, and the B it makes needs minutes to build up in the vessel.  The figure shows the two answers to the same step, each from 0 to 1.  "
      + "The temperature leaves at once, at full slope.  The composition leaves with no slope at all, and starts to climb when the temperature has already done much of its way.\n\n"
      + "Both lags can be computed from the size of the vessel, without any test.  Example 3 does it.  The model of section 2 has room for one lag only.  It calls the long one τ, and hides the short one in θ.\n\n"
      + "This matters twice.  First, a loop on the temperature has almost no θ, and two of the three rules of the next section then have nothing to divide by.  Second, a real pipe and a hidden lag look alike on the record, but they do not behave alike in a closed loop, as sections 5 and 6 show.",
    formula: String.raw`\tau_T = \frac{n\,c_p}{U\!A + F\,c_p} \qquad \tau_x = \frac{n}{F}`,
    where: [
      { sym: "\\tau_T", means: "Lag of the temperature: heat held per kelvin over heat exchanged per kelvin.", unit: "s" },
      { sym: "\\tau_x", means: "Lag of the composition: the residence time, the pace at which the contents are renewed.", unit: "s" },
      { sym: "n", means: "Moles held by the reactor.", unit: "mol" },
      { sym: "c_p", means: "Molar heat capacity of the liquid.", unit: "J/(mol K)" },
      { sym: "U\\!A", means: "Heat transferred by the jacket per kelvin of difference.", unit: "W/K" },
      { sym: "F", means: "Molar flow of the feed.", unit: "mol/s" },
    ],
    leadsTo: { tool: "bode", toolLabel: "Frequency response", stepTitle: "Gain, integrator and dead time",
      body: "That section draws a lag and a true delay as blocks and shows what sets them apart." },
  },
  {
    n: 4,
    title: "Three rules, three controllers",
    body: "The controller looks at the error, the distance between the setpoint and the measurement.  It moves the jacket in proportion to the error, and it goes on moving it as long as any error remains.  Two numbers have to be typed: the gain Kc, in kelvin of jacket for each mol % of error, and the integral time \\(\\tau_I\\).  "
      + "After a time \\(\\tau_I\\) with a constant error the second action has moved the jacket as much as the first one did at once.  A short \\(\\tau_I\\) means an impatient controller.\n\n"
      + "Many recipes turn K, τ and θ into Kc and \\(\\tau_I\\).  The table of Example 4 has three famous ones: Ziegler and Nichols of 1942, Cohen and Coon of 1953, and internal model control (IMC) of 1986.  All three start from the same three numbers.  The first two divide by θ, so a plant with a short wait gets a strong controller.  "
      + "The third one needs a fourth number that no test can give: λ, the response time that the engineer wants for the closed loop.  Here λ is set equal to τ, which asks the loop to be no faster than the reactor by itself.\n\n"
      + "The settings do not agree.  The first two are close to each other, and about eight times as strong as the third.  This is not a contradiction.  The rules were written for different wishes, and the table names them.",
    formula: String.raw`\begin{array}{l} u = u_0 + K_c\left(e + \dfrac{1}{\tau_I}\displaystyle\int_0^t e\,\mathrm{d}t\right) \\[3ex] \text{Ziegler and Nichols:} \\ K_c = \dfrac{0.9\,\tau}{K\,\theta} \quad \tau_I = 3.33\,\theta \\[3ex] \text{Cohen and Coon:} \\ K_c = \dfrac{\tau}{K\,\theta}\left(0.9 + \dfrac{\theta}{12\,\tau}\right) \quad \tau_I = \theta\,\dfrac{30 + 3\,\theta/\tau}{9 + 20\,\theta/\tau} \\[3ex] \text{IMC:} \\ K_c = \dfrac{\tau + \theta/2}{K\left(\lambda + \theta/2\right)} \quad \tau_I = \tau + \dfrac{\theta}{2} \end{array}`,
    where: [
      { sym: "u", means: "Output of the controller, the jacket temperature.", unit: "K" },
      { sym: "u_0", means: "Its value when the loop is closed.", unit: "K" },
      { sym: "e", means: "Error: setpoint minus measurement.", unit: "mol %" },
      { sym: "t", means: "Time.", unit: "s" },
      { sym: "K_c", means: "Gain of the controller.", unit: "K per mol %" },
      { sym: "\\tau_I", means: "Integral time.", unit: "s" },
      { sym: "K", means: "Gain of the process, from the test.", unit: "mol % per K" },
      { sym: "\\tau", means: "Time constant, from the test.", unit: "s" },
      { sym: "\\theta", means: "Apparent dead time, from the test.", unit: "s" },
      { sym: "\\lambda", means: "Response time wanted for the closed loop, chosen by the engineer.", unit: "s" },
    ],
  },
  {
    n: 5,
    title: "The closed loop answers",
    defines: [{ id: "quarter-decay", name: "Quarter decay", terms: ["quarter decay"] }],
    body: "The table of Example 4 says what each one was made for.  The first two rules accept some swinging and aim at quarter decay: each swing has a quarter of the height of the one before.\n\n"
      + "The figure closes the loop with each.  In the first pair of plots, at time 0, the setpoint moves to the composition that the test reached, so the jacket has to end 5 K hotter.  In the second pair, at 1500 s, the feed becomes 5 K colder, and the controller has to repair it.  The control chooses which run is drawn strongly.\n\n"
      + "Look at the jacket first.  The two fast rules throw it far beyond its final value, and pull it back below its first one.  The reactor gets to its new composition in about 4 min and overshoots.  IMC moves the jacket once, by little more than the final 5 K, and takes about 12 min.\n\n"
      + "Then look at the colder feed.  This is the test that Ziegler and Nichols had in mind, and their loop repairs it almost at once.  With IMC the composition sags about four times as far and needs many minutes to come back.  Mind the scale: all of this happens within a few hundredths of a mol %.\n\n"
      + "So none of the rules is the right one.  If the jacket may swing and the feed is restless, the fast settings serve.  If the jacket shares its steam with others, or the product must not overshoot, the slow ones do.\n\n"
      + "One thing does not fit the aim.  The second swing is far smaller than a quarter of the first.  The rule counted on a real delay, and this reactor has a hidden lag in its place, which is easier to control.",
    leadsTo: { tool: "loop-placement", toolLabel: "Where to put a control loop", stepTitle: "Relative gain array",
      body: "With two loops on one reactor, the settings of one change what the other sees; that section measures it." },
  },
  {
    n: 6,
    title: "The test must include the analyzer",
    body: "During the test the composition was known at once, at the reactor.  Weeks later an analyzer is installed at the end of a sample line.  The chemistry has not changed, and the old settings stay in the controller.\n\n"
      + "The line is modeled as five small stirred vessels in a row, 12 s each, 60 s together.  This is an approximation of a delay.  In a real pipe everything would arrive after 60 s.  Here a part arrives earlier and a part later.\n\n"
      + "The first plot shows what happens to the old Ziegler and Nichols settings after a tiny change of the setpoint, 0.01 mol %.  The composition overshoots, comes back, overshoots further.  Every swing is five to six times as large as the one before.  The curve ends where the reactor falls below 300 K, because the data of its substances end there.\n\n"
      + "Why?  Each correction is based on news that is a minute old.  When the controller still heats, the reactor is already too hot.  At one frequency the late correction arrives exactly upside down and pushes the swing instead of stopping it.  If it also comes back larger than it left, the swing grows.  Example 6 computes both by hand.\n\n"
      + "The cure is simple.  Repeat the test and read the analyzer, not the reactor.  The gain K stays, because a line only delays.  The time constant hardly moves.  The line goes into θ, almost to the second.  The two rules that divide by θ then give a much calmer controller, IMC hardly changes, and the second plot shows that all three loops settle.",
    leadsTo: { tool: "bode", toolLabel: "Frequency response", stepTitle: "The open loop, and the two crossover frequencies",
      body: "That section turns \"upside down\" and \"larger than it left\" into two margins that can be read from a diagram." },
  },
  {
    n: 7,
    title: "Many small pulses instead of one step",
    defines: [{ id: "pseudorandom-binary-sequence", name: "Pseudorandom binary sequence", terms: ["pseudorandom binary sequence", "pseudorandom sequence"] }],
    body: "The step moved the product by almost a third of its value and kept it there for most of an hour.  A plant that sells its product will not like that.  Is there a test that stays close to the normal state?\n\n"
      + "Tap a wall in many places and listen: each tap is weak, and together they tell where the beam is.  The jacket is moved up and down by 2.5 K in a fixed, irregular pattern called a pseudorandom binary sequence.  It looks like the toss of a coin every 30 s.  In fact it is a list of 127 moves that repeats, with as many ups as downs, except for one.\n\n"
      + "The record in the first plot looks like noise.  The answer of the plant is found by a question asked many times: how high was the composition, on average, one move after an up, compared with one move after a down?  And two moves after?  And three?  The ups and downs of all the other moves cancel in the average.  The list was built for this: shifted by any number of moves, it agrees with itself in half of the places and disagrees in the other half, but for one.  "
      + "What is left is the effect of a single pulse, seen with a growing delay.  Added up, these effects give the answer to a step.\n\nThis average is statistics computed for this chapter from the engine's record.  It is not a function of the engine.  The example does it by hand with a list of only seven moves.\n\n"
      + "In the second plot the points come from the pulses and the lines from two steps.  The points lie almost on the line of a very small step, 1 K.  The step of 5 K lies higher.  The pulses read the plant where it normally works, and the large step reads it on the way to a hotter place.  Section 9 returns to that.",
    formula: String.raw`\begin{array}{l} c_k = \dfrac{1}{N}\displaystyle\sum_{i=1}^{N} s_i\, y_{i+k} \\[3ex] h_k = \dfrac{N}{N+1}\,\dfrac{c_k - \bar c}{a} \\[3ex] K = \displaystyle\sum_k h_k \end{array}`,
    where: [
      { sym: "c_k", means: "Mean of the product of sign and composition, the composition read k moves later.", unit: "mol %" },
      { sym: "N", means: "Number of moves in the list, 127." },
      { sym: "s_i", means: "Sign of move number i, +1 for up and −1 for down." },
      { sym: "y_{i+k}", means: "Composition at the end of move i + k; the list repeats, so after the last move comes the first.", unit: "mol %" },
      { sym: "h_k", means: "Rise of the composition k moves after a pulse of 1 K that lasted one move.", unit: "mol % per K" },
      { sym: "\\bar c", means: "Mean of c over the second half of the list, k from 63 to 126: the answer to the pulse has died there, and the list has not begun again.", unit: "mol %" },
      { sym: "a", means: "Height of a move above or below 320 K, the middle value.", unit: "K" },
      { sym: "K", means: "Gain of the process, summed over the first half, k from 0 to 62.", unit: "mol % per K" },
    ],
  },
  {
    n: 8,
    title: "A spoiled test",
    body: "A test assumes that only one thing moves.  Plants do not hold still.  Suppose the feed comes from another unit, and its temperature jumps up and down while the step test runs.  Nobody has noticed.\n\n"
      + "The control sets the size of these jumps.  The first plot shows the record of one such test with the fit through it.  With 1 K the eye sees nothing wrong.  With 10 K the climb has bumps, and a smooth model is still drawn through them.\n\n"
      + "The second plot is the more useful one.  The same test is made on 31 different days.  The jumps are the same, but on each day the step falls on another moment of them.  Every point is one day: its θ and its τ.  The cross is the test with a quiet feed.  The cloud grows with the jumps, and the days do not agree even on the direction of the error.  "
      + "One test gives one point of the cloud, and no way of knowing which.\n\nWhat protects against this?  The engine asks for rest before it answers.  By default it refuses a record in which the output, before the step or at its end, still moves by more than 0.5 % of the change.  It refused every one of the disturbed tests, even those with 1 K.  "
      + "To draw the figure this limit had to be opened on purpose.  The numbers then came out as clean as ever, with nothing in them that says they are poor.\n\nOn a real plant the same protection is cheap.  Look at the record before the step for as long as the test will last.  If it moves, wait, or make a larger step, or repeat the test and compare.",
    note: "In the engine: `reactionCurve` stops with \"was stepped while the plant was still moving\" or \"NEVER SETTLED\", and names the measured value.  The same check stops a test that ends too early.",
  },
  {
    n: 9,
    title: "How long the model holds",
    body: "The three numbers were read between 320 and 325 K.  Do they hold elsewhere?\n\nThe first plot shows the composition at which the reactor comes to rest for several jacket temperatures.  The gain is the slope of the straight line from the starting point to the end of the step.  The curve bends upward, because a rate grows faster and faster with temperature, after {@arrhenius-law|Arrhenius}.  "
      + "A larger step therefore reads a larger gain.  A test is never about a plant.  It is about a plant between two states.\n\nNow the reactor is moved for good to a jacket of 340 K, and the controller keeps the settings that Ziegler and Nichols gave for 320 K.  The second plot shows the same small change of the setpoint, 0.2 mol %, at both states.  At the hotter one a kelvin of jacket "
      + "does more than twice as much, so the same controller acts more than twice as strongly.  The overshoot grows and one more swing can be seen.  It still settles, because the only delay of this reactor is a hidden lag.  With the analyzer line of section 6 there would be almost nothing to spare, as Example 9 shows.\n\n"
      + "The habit to take away: write the state and the step beside the three numbers, and test again when the plant moves to another state.  If one set of settings must serve several states, work out the settings for each of them, take the gentlest, and check the loop at every state.  A larger K asks for a gentler controller, and so does a longer θ.",
  },
];

export const PLANT_TEST_LIMITS: readonly LessonLimit[] = [
  { id: "surrogate", title: "Three numbers in place of a plant",
    body: "Gain, time constant and dead time describe one answer to one step at one state.  They hold no second lag, no curvature and no limit of the jacket.  A vessel whose level keeps rising after a step cannot be described this way at all, because its record never becomes flat." },
  { id: "synthetic", title: "A synthetic reactor",
    body: "The two substances were made for exercises, and their data cover 300 to 400 K.  Nothing in the chapter is compared with a measured plant.  The order of the rules on this reactor is a property of a plant whose lag is long and whose dead time is short." },
  { id: "delay", title: "The delay is an approximation",
    body: "The sample line is five small stirred vessels in a row.  A true delay is harder to control than a row of vessels with the same total time, so a real line would ask for more caution." },
  { id: "noise", title: "No noise of the instrument",
    body: "The records are exact to the last digit.  The disturbance of section 8 acts on the reactor.  An instrument adds its own scatter, its own {@measurement-lag|lag} and its own errors; the chapter Loop instruments puts them into a loop." },
  { id: "statistics", title: "What is computed outside the engine",
    body: "The engine integrates the reactor, fits the model and writes the settings.  Overshoot, settling time, decay and areas are read from the records by this chapter, and so is the average over the pulses." },
];

export function plantTestQuiz(): QuizQuestion[] {
  const day = spoiled(10).days!, theta = span(day.theta), zn = statsOf("zn"), imc = statsOf("imc");
  return [
    { id: "plant-test-open", steps: [1], origins: ["page"],
      q: "Why is the controller switched off for the step test?",
      options: ["to protect the plant during the test", "because the jacket moves faster without it", "otherwise the record shows the plant and the controller together", "because its settings would be lost"], correct: 2,
      feedback: "A controller answers the test and bends the curve.  Protection argues the other way: without the controller nobody corrects a disturbance.",
      hint: "Ask what else could move the jacket.", hintStep: 1 },
    { id: "plant-test-flat", steps: [3], origins: ["engine", "page"],
      q: "The composition starts flat after the step, and there is not a meter of pipe between jacket and liquid. What makes it wait?",
      options: ["a second lag before it: the liquid has to warm first", "a leak in the jacket", "the reaction needs a minimum temperature to begin", "the record has too few points at the start"], correct: 0,
      feedback: "The liquid warms in about half a minute, and only then does more B build up.  On the record a pipe would look much the same; in a closed loop it would not.",
      hint: "Remember the pan on the electric stove.", hintStep: 3 },
    { id: "plant-test-rules", steps: [4, 5], origins: ["engine", "page"],
      q: `From one test the three rules give gains of ${f(SETTINGS.zn.Kc, 0)}, ${f(SETTINGS.cc.Kc, 0)} and ${f(SETTINGS.imc.Kc, 1)} K per mol %. What does that say?`,
      options: ["two of them must be wrong", "the test was poor", "the average of the three should be used", "they serve different aims, and the engineer has to choose"], correct: 3,
      feedback: `The first two aim at a fast recovery and accept swings.  IMC gives the response time that was asked for.  On this reactor the first one overshoots by ${f(zn.overshoot, 0)} % while IMC leaves ${f(imc.iaeAfter! / zn.iaeAfter!, 0)} times as much error after the disturbance, ${f(imc.iaeAfter!, 2)} against ${f(zn.iaeAfter!, 2)} mol % s.`,
      hint: "Section 5 begins with what each rule was made for.", hintStep: 5 },
    { id: "plant-test-analyzer", steps: [6], origins: ["engine", "page"],
      q: "A loop tuned at the reactor starts to swing when an analyzer with a sample line is installed. Which number of the model has changed?",
      options: ["the gain K, because the line dilutes the sample", `the apparent dead time, from ${f(FIT.theta, 0)} to ${f(ANALYZER.fit.theta, 0)} s`, "none, because the reactor is the same", "the time constant, which has doubled"], correct: 1,
      feedback: `The gain is ${f(FIT.K, 4)} mol % per K with and without the line.  The test did not see the line, so the settings did not either.`,
      hint: "A line only delays what passes through it.", hintStep: 6 },
    { id: "plant-test-pulses", steps: [7], origins: ["engine", "page"],
      q: "What does a test with many small pulses offer, compared with one step?",
      options: ["it is faster", "it gives the gain at every state of the plant", "the product stays close to its normal value, at the price of more time", "it needs no assumption about the plant"], correct: 2,
      feedback: `The composition moved by at most ${f(100 * Math.abs(PULSES.largest) / BASE.x, 0)} % of its value, against ${f(100 * RISE / BASE.x, 0)} % for the step.  The pulses needed two periods of the list, 2.5 times the time of the step.  They say nothing about other states.`,
      hint: "Compare the two rows of the table in Example 7.", hintStep: 7 },
    { id: "plant-test-rest", steps: [8], origins: ["engine", "page"],
      q: "The engine refuses a record because the plant was still moving before the step. A colleague opens the limit and gets three clean numbers. What are they worth?",
      options: ["as much as any other fit, because the fit converged", "the test should be repeated: the numbers may be off in either direction", "only the gain is lost", "they are safe, because a disturbance always makes the controller gentler"], correct: 1,
      feedback: `With jumps of 10 K in the feed the 31 tests gave dead times from ${f(theta[0], 0)} to ${f(theta[1], 0)} s, where a quiet test gives ${f(FIT.theta, 0)} s.  Some of them would make the controller too strong and others too weak.`,
      hint: "Look at the cloud, not at one point.", hintStep: 8 },
    { id: "plant-test-gain", steps: [9], origins: ["engine", "page"],
      q: `A step of 20 K gives a gain ${f(100 * (SIZES[4]!.K / SIZES[2]!.K - 1), 0)} % larger than a step of 5 K from the same state. Why?`,
      options: ["the rate of reaction grows faster and faster with temperature, so the plant is not a straight line", "the fit makes a larger error on a larger step", "the jacket is slower for a large step", "the dead time is shorter"], correct: 0,
      feedback: `The gain belongs to the two states that the step connects.  At a jacket of 340 K a step of 1 K gives ${f(HOT.fit.K, 3)} mol % per K, against ${f(SIZES[0]!.K, 3)} at 320 K.`,
      hint: "The gain is the slope of a line between two points of a curve.", hintStep: 9 },
  ];
}
export const PLANT_TEST_QUIZ: readonly QuizQuestion[] = plantTestQuiz();
