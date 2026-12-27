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
  loopInstrumentsLesson -- the text of the chapter `loop-instruments` (BACKLOG
  C1062): one temperature loop, first perfect, then with a pocket, a line, a
  heat loss, noise, a filter, a slow card and a jacket at its limit between the
  reactor and its controller.  The steps quote what the chapter declares; the
  examples and the quiz take the results from loopInstrumentsFacts.ts.
  tests/loopInstruments.test.ts holds the words (which change the panel hides,
  which remedy pays where, what the filter does to the reactor) to the runs.
\*---------------------------------------------------------------------------*/

import { FILTERS, LINE, NOISE, SLOW_GENTLE, limitedAt, comesBack, BASE, f, halfTurn, pocket, samplingAt, wrongAt } from "./loopInstrumentsFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const LOOP_INSTRUMENTS_TITLE = "Loop instruments";

export const LOOP_INSTRUMENTS_OPENING = "A temperature loop was tuned on the reactor itself, and it is perfect.  Then ordinary life arrives.  The thermometer goes into a pocket.  The pocket loses a little heat to the room.  The signal trembles, so somebody adds a filter.  The controller moves to a slower card.  "
  + "The trend on the panel still looks acceptable.  What is the reactor really doing?  And which of these changes can nobody see on the panel?";

export const LOOP_INSTRUMENTS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A loop that reads the reactor itself",
    body: "In a simulation the controller usually knows the temperature of the reactor exactly and at once.  No plant has such a controller.  It is still the right place to begin, because every later trouble can then be measured against it.\n\n"
      + "The plant is the stirred reactor of the chapter Test and tune, 1 L of liquid with a jacket around it.  This time the controller holds the temperature of the liquid, and it does so by moving the temperature of the jacket.  The step test of that chapter gives the two numbers needed.  "
      + "For each kelvin of jacket the liquid ends 0.94 K hotter, and it gets there along an exponential with a {@time-constant|time constant} of 27 s.  The dead time is zero.\n\n"
      + "Without a dead time the controller may be strong.  How strong decides how fast the loop is.  The rule below sets the integral time equal to the time constant of the liquid.  The liquid then climbs at a rate proportional to the distance that is left, which is again an exponential, but a faster one.  Its response time λ is the wish of the engineer.  Here the loop is asked to be four times as fast as the reactor left alone.\n\n"
      + "The drawing shows the loop.  The reactor sends a sample to a sensor, the sensor sends a reading to the controller, and the controller sends an order to the jacket.  The numbers in circles are the sections of this chapter, each at the place that it disturbs.  "
      + "Everything else stays as it is: the same reactor, the same settings, one change at a time.  Example 1 shows the loop with nothing disturbed.",
    derivation: [
      { step: "The balance of the liquid, written as a lag, and the controller with an integral time equal to τ.", eq: String.raw`\begin{array}{l} \tau\,\dfrac{\mathrm{d}T}{\mathrm{d}t} + (T - T_0) = K\,(u - u_0) \\[2ex] u - u_0 = K_c\left(e + \dfrac{1}{\tau}\displaystyle\int_0^t e\,\mathrm{d}t\right) \end{array}` },
      { step: "Both hold at every instant if the liquid climbs in proportion to the error e, the distance left to the setpoint.", eq: String.raw`\frac{\mathrm{d}T}{\mathrm{d}t} = \frac{K K_c}{\tau}\,e` },
      { step: "This is an exponential with the response time λ.  Solved for the gain, it is the rule.", eq: String.raw`\lambda = \frac{\tau}{K K_c}` },
    ],
    formula: String.raw`K_c = \frac{\tau}{K\,\lambda} \qquad \tau_I = \tau`,
    where: [
      { sym: "K_c", means: "Gain of the controller: kelvin of jacket for each kelvin of error.", unit: "K/K" },
      { sym: "\\tau", means: "Time constant of the liquid's temperature, from the step test.", unit: "s" },
      { sym: "K", means: "Gain of the process: final rise of the liquid for one kelvin of jacket.", unit: "K/K" },
      { sym: "\\lambda", means: "Response time wanted for the closed loop, here a quarter of τ.", unit: "s" },
      { sym: "\\tau_I", means: "Integral time.", unit: "s" },
      { sym: "T, T_0", means: "Temperature of the liquid, and its value before the change.", unit: "K" },
      { sym: "u, u_0", means: "Temperature of the jacket, and its value before the change.", unit: "K" },
      { sym: "e", means: "Error: setpoint minus temperature.", unit: "K" },
      { sym: "t", means: "Time.", unit: "s" },
    ],
    leadsTo: { tool: "plant-test", toolLabel: "Test and tune", stepTitle: "Three rules, three controllers",
      body: "That section explains where the rule comes from and what the integral time does." },
  },
  {
    n: 2,
    title: "A sensor is a small tank",
    defines: [{ id: "measurement-lag", name: "Measurement lag", terms: ["measurement lag"] }],
    body: "Put a cold spoon into hot tea.  The spoon needs a moment to get hot, and during that moment it reports a temperature that is not the tea's.  A thermometer in its pocket is such a spoon.  Its reading runs behind the truth, and this running behind is called measurement lag.\n\n"
      + "In the runs the pocket is a small stirred vessel placed after the reactor.  The stream from the reactor has to replace the liquid in it before the new temperature shows.  The time this takes is the residence time of the vessel.  The control chooses it.\n\n"
      + "Look at the first seconds of the upper plot.  The setpoint moves up and the jacket gets hot.  The reactor passes the setpoint after less than 10 s.  The pocket has noticed only a part of this, so the controller goes on heating.  When the reading at last reaches the setpoint, the reactor is far above it.  On the way down the same thing happens again.\n\n"
      + "Now compare the two peaks.  They do not come together.  The reactor is highest first.  The reading goes on climbing as long as the reactor is hotter than the pocket, so it is highest where the two curves cross.  The panel shows the reading, and the reading is a smoothed copy of the truth.  A slower pocket does two things at once.  It makes the reactor swing more, and it hides a larger part of the swing.  Try the slowest pocket.  The trend on the panel looks poor but bearable, and the reactor has gone almost five times as far.",
    note: "In the engine: the pocket is a `dynamicCSTR` with no reaction, and the PID measures the temperature in it.",
    formula: String.raw`\tau_m\,\frac{\mathrm{d}T_m}{\mathrm{d}t} = T - T_m \qquad \tau_m = \frac{n_m}{F}`,
    where: [
      { sym: "T_m", means: "Temperature in the pocket: the reading.", unit: "K" },
      { sym: "T", means: "Temperature of the reactor.", unit: "K" },
      { sym: "t", means: "Time.", unit: "s" },
      { sym: "\\tau_m", means: "Residence time of the pocket.", unit: "s" },
      { sym: "n_m", means: "Moles of liquid held by the pocket.", unit: "mol" },
      { sym: "F", means: "Molar flow through reactor and pocket.", unit: "mol/s" },
    ],
    leadsTo: { tool: "tank-response", toolLabel: "The tank in time", stepTitle: "A tracer at constant volume: the first-order lag",
      body: "That section derives the same equation for a tracer in a stirred tank." },
  },
  {
    n: 3,
    title: "A line is worse than a tank",
    body: "Suppose the thermometer sits some meters away, at the end of a narrow tube.  The tube holds as much liquid as a pocket of 30 s.  Is that the same thing?\n\n"
      + "It is not.  A pocket mixes.  The first drop of hot liquid already moves the reading a little, and the controller gets some news at once.  In a tube the hot liquid stands in a queue.  In an ideal tube the reading would not move at all for 30 s, and then it would move at once.\n\n"
      + "The tube is modeled as five small stirred vessels in a row, 6 s each.  This is an approximation of a delay: a little of the news arrives early and a part of it late.  A true delay would be harder still.\n\n"
      + "Send a slow wave round the loop to see the difference.  Every part of the loop turns the wave back by an angle.  The controller and the reactor turn it together by a quarter turn, here at every frequency.  One stirred vessel adds less than a second quarter, however fast the wave.  Five vessels can add up to five quarters.  "
      + "At half a turn in all, the correction arrives upside down and pushes the swing instead of stopping it.  If the wave also comes back larger than it left, the swing grows.\n\n"
      + "The first plot draws these angles.  The line of the pocket never reaches half a turn, and the line of the tube goes through it.  The second plot shows the two runs.  With the tube the swings grow, until the jacket goes from one of its limits to the other and back.  Only the limits stop the growth.",
    formula: String.raw`\begin{array}{l} \varphi = -90^\circ - m\,\arctan\!\left(\dfrac{\omega\tau_m}{m}\right) \\[2ex] G = \dfrac{K K_c}{\tau_I\,\omega}\left[1 + \left(\dfrac{\omega\tau_m}{m}\right)^{2}\right]^{-m/2} \end{array}`,
    where: [
      { sym: "\\varphi", means: "Angle by which the wave is turned in one trip round the loop, the arctangent taken in degrees; half a turn is −180°.", unit: "°" },
      { sym: "G", means: "Size of the wave after one trip, over its size at the start." },
      { sym: "m", means: "Number of equal vessels in the row." },
      { sym: "\\omega", means: "Frequency of the wave.", unit: "rad/s" },
      { sym: "\\tau_m", means: "Residence time of all the vessels together.", unit: "s" },
      { sym: "K, K_c, \\tau_I", means: "Gain of the process, gain and integral time of the controller, as in section 1." },
    ],
    leadsTo: { tool: "bode", toolLabel: "Frequency response", stepTitle: "The open loop, and the two crossover frequencies",
      body: "That section explains the angle and the size of a wave, and the two margins read from them." },
  },
  {
    n: 4,
    title: "Slow down, or look ahead",
    body: "The best remedy is a faster pocket: a thin wall, little liquid, and a stream that moves quickly past it.  If the slow pocket has to stay, the controller has to know about it.\n\n"
      + "One way is to push less.  With a quarter of the gain the controller waits for the news to arrive before it has gone too far.  How much gain is allowed can be computed.  A common wish is a {@phase-margin|phase margin} of 45°, and Example 4 finds the gain that gives it.\n\n"
      + "The other way is to look at the slope.  A reading that climbs fast tells that the reactor is already further on.  This is derivative action.  Something neat happens when the derivative time is set equal to the residence time of the pocket.  "
      + "On paper, the reading plus its slope times that time is the temperature of the reactor, as the lines below show.  A real controller takes the slope from two readings, so it comes close and no more.  The proportional part of the controller then acts as if the pocket were not there.  The integral part still adds up the late reading, so some overshoot remains.\n\n"
      + "The first plot shows the setpoint change.  Both remedies cut the swing to about a third or less.  The second plot shows the reactor after the feed has become 10 K colder.  Here they part.  The gentle controller lets the temperature sag further than before, and the one that looks ahead catches it early.  "
      + "Is derivative action then the better remedy?  So far, yes.  Section 6 shows what it costs.",
    derivation: [
      { step: "The balance of the pocket, from section 2.", eq: String.raw`\tau_m\,\frac{\mathrm{d}T_m}{\mathrm{d}t} = T - T_m` },
      { step: "Solved for the temperature of the reactor.", eq: String.raw`T = T_m + \tau_m\,\frac{\mathrm{d}T_m}{\mathrm{d}t}` },
      { step: "Proportional and derivative action together, with a derivative time equal to the residence time of the pocket.", eq: String.raw`\begin{array}{l} K_c\left(T_{\mathrm{sp}} - T_m - \tau_D\,\dfrac{\mathrm{d}T_m}{\mathrm{d}t}\right) \\[2ex] \quad = K_c\left(T_{\mathrm{sp}} - T\right) \quad \text{for } \tau_D = \tau_m \end{array}` },
    ],
    where: [
      { sym: "T_{\\mathrm{sp}}", means: "Setpoint.", unit: "K" },
      { sym: "\\tau_D", means: "Derivative time of the controller.", unit: "s" },
      { sym: "\\tau_m, T, T_m", means: "Residence time of the pocket, temperature of the reactor and reading, as in section 2." },
      { sym: "K_c", means: "Gain of the controller.", unit: "K/K" },
    ],
    leadsTo: { tool: "plant-test", toolLabel: "Test and tune", stepTitle: "The closed loop answers",
      body: "That section compares fast and gentle settings on the composition of the same reactor." },
  },
  {
    n: 5,
    title: "A reading that is wrong and steady",
    body: "A pocket sticks out of the hot reactor into a cooler room, and it loses heat on its way out, like the handle of a pan.  The liquid around the thermometer is then a little colder than the reactor.  The thermometer is in perfect order.  It reports truthfully the temperature of the wrong place.\n\n"
      + "What does the controller make of this?  Integral action is famous for removing every error.  It removes the error that it can see.  It goes on heating until the reading stands on the setpoint, and then it rests.  At that moment the reactor stands above the setpoint by the whole error of the pocket.  "
      + "The loop has not removed the error.  It has moved it out of the instrument and into the product.\n\n"
      + "The figure shows four pockets, from a well insulated one to a bare one.  The blue marks are what the panel shows, and they are all in the same place.  The orange marks are the reactor.  No trend of the reading, no alarm on it and no better tuning can show the difference.\n\n"
      + "Two words help here.  A sensor is repeatable when it gives the same answer to the same question, and accurate when the answer is right.  This pocket is repeatable and not accurate.  Such an error moves the operating point and then stays quiet.  "
      + "An operator may never notice it, or may have learned to write a lower setpoint.  An error that is not repeatable moves the jacket all day, and that is the next section.",
    formula: String.raw`\begin{array}{l} F c_p\,(T - T_m) = U\!A_m\,(T_m - T_a) \\[2ex] T - T_m = \dfrac{U\!A_m\,(T_m - T_a)}{F c_p} \end{array}`,
    where: [
      { sym: "F", means: "Molar flow of the sample.", unit: "mol/s" },
      { sym: "c_p", means: "Molar heat capacity of the liquid.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature of the reactor.", unit: "K" },
      { sym: "T_m", means: "Temperature in the pocket, the reading.", unit: "K" },
      { sym: "U\\!A_m", means: "Heat lost by the pocket for each kelvin above the room.", unit: "W/K" },
      { sym: "T_a", means: "Temperature of the room, 300 K.", unit: "K" },
    ],
    leadsTo: { tool: "fault-diagnosis", toolLabel: "Fault detection and diagnosis", stepTitle: "Redundant sensors and voting",
      body: "One loop cannot find its own wrong sensor; that section shows how other sensors can." },
  },
  {
    n: 6,
    title: "Noise goes through the controller",
    body: "Now nothing at all happens in the reactor.  The feed is quiet and the setpoint stands still.  Only the air around the pocket changes, warm and cold in an irregular order, a {@pseudorandom-binary-sequence|pseudorandom sequence} with a move every 2 s.  The reading trembles by a few tenths of a kelvin.\n\n"
      + "A controller cannot know that a movement is false.  It multiplies the movement by its gain and sends it to the jacket, and the jacket moves the reactor.  The instrument has become a source of real disturbance.\n\n"
      + "The figure has one block for each controller, over the same four minutes.  Compare the readings in the top row first.  They look much alike.  Then compare the jackets.  They do not.  The gentle controller hardly moves it, the strong one shakes it, and derivative action throws it about, because noise is almost nothing but slope.  "
      + "This is the price that section 4 announced.\n\n"
      + "The bottom row is the reactor.  With the controller switched off, this line would be perfectly flat.  All the movement in it was made by the loop.\n\n"
      + "The table of Example 6 also gives the travel of the jacket, all its ups and downs added together, per minute.  Behind the jacket there is a valve, and a valve that travels all day wears out.  How far the valve moves for each kelvin depends on the valve, so the number serves to compare controllers.",
    formula: String.raw`\Delta u = -K_c\left(\Delta T_m + \tau_D\,\frac{\mathrm{d}T_m}{\mathrm{d}t}\right)`,
    where: [
      { sym: "\\Delta u", means: "Quick movement of the jacket temperature.", unit: "K" },
      { sym: "\\Delta T_m", means: "Quick movement of the reading.", unit: "K" },
      { sym: "K_c", means: "Gain of the controller.", unit: "K/K" },
      { sym: "\\tau_D", means: "Derivative time, zero for a controller without derivative action.", unit: "s" },
      { sym: "\\mathrm{d}T_m/\\mathrm{d}t", means: "Slope of the reading; it was zero before the movement.", unit: "K/s" },
    ],
  },
  {
    n: 7,
    title: "The filter and its price",
    body: "The trend is ugly, and a filter is one click away.  A filter replaces the reading by an average of its recent past, in which the newest values count most.  There is a simple machine that does exactly this: a small stirred tank.  So here the filter is a second vessel, placed after the noisy pocket, and the control chooses its residence time.\n\n"
      + "The first plot shows what the controller reads and what the reactor does.  The second one shows how much each of them scatters.  Look at its full lines, which belong to the strong controller.  With the slowest filter the reading is a little calmer than with none.  The reactor scatters twice as much.  The panel improves and the plant gets worse.\n\n"
      + "Why?  The filter stops the quick part of the noise.  The slow part passes, and it finds a loop with one more lag in it, a loop that was tuned without this lag and is now ready to swing.\n\n"
      + "The dashed lines belong to the gentle controller.  With it the same filters do what was hoped.  The reading calms down, and the reactor stays as it was.  Something is still paid: the colder feed pulls the reactor down further, as Example 7 shows.\n\n"
      + "The rule to take away is short.  A filter is a pocket.  It has to be counted when the controller is tuned.",
    leadsTo: { tool: "bode", toolLabel: "Frequency response", stepTitle: "The first-order lag of a stirred tank",
      body: "That section shows which waves a stirred tank lets through and which it stops." },
  },
  {
    n: 8,
    title: "A controller that looks now and then",
    defines: [{ id: "sample-time", name: "Sample time of a controller", terms: ["sample time of a controller", "sample time"] }],
    body: "Imagine steering a car with closed eyes, and opening them for an instant every few seconds.  Each look is perfectly sharp.  The trouble is what happens in between.\n\n"
      + "A digital controller works like this.  It reads, computes, sends an order, and holds that order until its next look.  The time from one look to the next is its sample time.  On a fast card it is a fraction of a second.  An analyzer may need minutes for one result.\n\n"
      + "These runs do without a pocket.  The controller reads the reactor itself, and only the sample time changes.  The lower plot shows the jacket as a staircase.  The first stair is the same in all three runs, and it is a good move for a controller that will soon look again.  With 30 s between looks nobody takes it back in time.  "
      + "The reactor climbs far above the setpoint, and the next stair is as wrong in the other direction.\n\n"
      + "An order that is held for a while is, on average, half a sample time old.  So a long sample time acts like a delay.  It belongs in the same account as the pocket and the filter, and the same remedy helps: less gain.",
    note: "In the engine: the controller is evaluated once every `deltaT` and its output is held in between, while `timeStepping adaptive` integrates the reactor in finer steps.",
    formula: String.raw`T(\Delta t) = T_0 + K\,\Delta u\left[1 - \exp\left(-\frac{\Delta t}{\tau}\right)\right]`,
    where: [
      { sym: "T(\\Delta t)", means: "Temperature of the reactor at the second look.", unit: "K" },
      { sym: "\\Delta t", means: "Sample time.", unit: "s" },
      { sym: "T_0", means: "Temperature at the first look.", unit: "K" },
      { sym: "K", means: "Gain of the process.", unit: "K/K" },
      { sym: "\\Delta u", means: "First move of the jacket.", unit: "K" },
      { sym: "\\tau", means: "Time constant of the reactor.", unit: "s" },
    ],
  },
  {
    n: 9,
    title: "When the jacket can give no more",
    defines: [{ id: "integral-windup", name: "Integral windup", terms: ["integral windup"] }],
    body: "At the other end of the loop there is a valve, and a valve can be fully open.  In the last runs the pocket is gone again, and the jacket is not allowed above a certain temperature, as if the steam were short.\n\n"
      + "The first pair of plots shows the setpoint change.  The strong controller wants a jacket of 340 K at once.  If it may only have 330 or 326 K, the reactor still arrives, later.  Nothing is wrong with that.\n\n"
      + "The second pair shows the colder feed.  Now the reactor needs a jacket of 326.2 K for ever.  With a limit of 326 K it cannot have it.  The jacket lies on its limit, the reactor stays below the setpoint, and the controller can do nothing.  A loop whose valve stands at its end is an open loop.  No setting helps.\n\n"
      + "There is a trap in this state.  The error does not go away, so an integral that keeps adding grows and grows.  When the steam returns, all that sum has to be worked off first, and the reactor overshoots.  This is integral windup.  The cure is to stop adding while the output stands at a limit, and the controller of these runs does so.\n\n"
      + "A valve has more habits than its limits: its gain changes with its opening, it sticks, and it fails to one side.  The chapter Control valves treats them.\n\n"
      + "The table that closes Example 9 returns to the question of the opening.  It sets the panel beside the reactor for each change of this chapter.",
    note: "In the engine: the PID adds to its integral only while the output that it asks for lies inside its limits.",
    leadsTo: { tool: "control-valve", toolLabel: "Control valves", stepTitle: "Valve gain and loop gain",
      body: "That section shows how the gain of the valve, and with it the gain of the loop, changes with the opening." },
  },
];

export const LOOP_INSTRUMENTS_LIMITS: readonly LessonLimit[] = [
  { id: "vessel", title: "Vessels in place of instruments",
    body: "The engine has no model of a sensor, a transmitter or a filter.  The pocket, the tube and the filter are small stirred vessels after the reactor, and the whole stream passes through them.  Their equation is the one of a first-order lag.  A real pocket is heated through its wall, and its lag depends on wall, filling and flow." },
  { id: "synthetic", title: "A synthetic reactor",
    body: "The two substances were made for exercises, and their data cover 300 to 400 K.  Nothing in the chapter is compared with a measured plant.  The reactor has a single lag and no dead time in this loop, which allows a stronger controller than most plants do." },
  { id: "noise", title: "One kind of noise",
    body: "The noise is a heat loss that changes between two levels every 2 s.  It is not the electronic noise of a transmitter.  The scatters belong to this noise, and they were read over one whole round of its list, 1022 s." },
  { id: "valve", title: "A perfect valve",
    body: "The jacket takes any temperature inside its limits at once.  A steam valve, the pipe and the jacket itself add lags of their own, and a valve that sticks makes a loop swing by itself." },
  { id: "arithmetic", title: "What is computed outside the engine",
    body: "The engine integrates the reactor, the vessels and the controller.  Overshoot, settling time, scatter and travel are read from its records by this chapter.  The angles, the gains by hand and the resolution of a signal are arithmetic of the page." },
];

export function loopInstrumentsQuiz(): QuizQuestion[] {
  const p30 = pocket(30).stats, w = wrongAt(0.3), tight = NOISE.rows.tight, look = NOISE.rows.derivative, slow = FILTERS[3]!, lim = limitedAt(326), s30 = samplingAt(30).stats!;
  return [
    { id: "loop-instruments-panel", steps: [2], origins: ["engine", "page"],
      q: `A thermometer sits in a pocket with a residence time of 30 s. After a setpoint change the panel shows an overshoot of ${f(p30.seen, 0)} %. What did the reactor do?`,
      options: ["the same, because the thermometer is accurate", "it overshot less, because the sensor exaggerates", "it overshot more", "nothing can be said without a second thermometer"], correct: 2,
      feedback: `The reactor overshot by ${f(p30.overshoot, 0)} %.  A pocket averages the recent past, so it flattens every peak.  An accurate sensor can still be late.`,
      hint: "The spoon is always behind the tea.", hintStep: 2 },
    { id: "loop-instruments-line", steps: [3], origins: ["engine", "page"],
      q: "The pocket of 30 s is replaced by a tube that also holds 30 s of liquid, run as five small vessels in a row. The loop, which swung but settled, no longer settles. Why?",
      options: ["the tube brings hardly any early news, and the correction can arrive upside down", "the tube holds more liquid", "the tube cools the sample", "small vessels are too fast for the controller"], correct: 0,
      feedback: `One stirred vessel turns a wave by less than a quarter turn.  Five in a row turn it further, and at half a turn in all the wave comes back ${f(comesBack(halfTurn(30, LINE.taus.length)!, BASE.tight, 30, LINE.taus.length), 1)} times as large as it left.`,
      hint: "Compare the first drop in a pocket with the first drop in a queue.", hintStep: 3 },
    { id: "loop-instruments-wrong", steps: [5], origins: ["engine", "page"],
      q: `A pocket loses heat and reads ${f(w.T - w.reading, 1)} K too low. The controller has integral action. Where does the reactor end?`,
      options: ["on the setpoint, because integral action removes every error", `${f(w.T - w.reading, 1)} K above the setpoint`, `${f(w.T - w.reading, 1)} K below the setpoint`, "it swings around the setpoint"], correct: 1,
      feedback: "Integral action removes the error that the controller sees.  The reading ends on the setpoint, and the reactor carries the whole error of the pocket.",
      hint: "Which of the two temperatures does the controller hold?", hintStep: 5 },
    { id: "loop-instruments-slope", steps: [4, 6], origins: ["engine", "page"],
      q: "Derivative action calmed a loop with a slow pocket. What does it do to a loop with a noisy sensor?",
      options: ["it calms it too, because it looks ahead", "nothing, because the noise has an average of zero", "it takes the noise out of the reading", "it shakes the jacket much harder"], correct: 3,
      feedback: `The scatter of the jacket went from ${f(tight.u.sd, 1)} to ${f(look.u.sd, 1)} K, and its travel became ${f(look.travel / tight.travel, 0)} times as long.  A slope is useful news when it belongs to the reactor.  Noise is mostly slope and carries no news.`,
      hint: "Look at the middle row of the figure.", hintStep: 6 },
    { id: "loop-instruments-filter", steps: [7], origins: ["engine", "page"],
      q: "A filter of 30 s was added to a strong controller, and the trend on the panel is calmer. What happened to the reactor?",
      options: ["it is calmer too", "it scatters more, because the filter is one more lag in the loop", "nothing, because a filter acts only on the signal", "it now stands above the setpoint"], correct: 1,
      feedback: `The scatter of the reading fell from ${f(FILTERS[0]!.tight.pv.sd, 2)} to ${f(slow.tight.pv.sd, 2)} K, and that of the reactor rose from ${f(FILTERS[0]!.tight.T.sd, 2)} to ${f(slow.tight.T.sd, 2)} K.  A filter acts on the signal, and in a closed loop the signal acts on the plant.`,
      hint: "Ask what a filter and a pocket have in common.", hintStep: 7 },
    { id: "loop-instruments-looks", steps: [8], origins: ["engine", "page"],
      q: `The reactor has a time constant of ${f(BASE.tau, 0)} s. The controller moves to a card that looks every 30 s and keeps its strong settings. What should be expected?`,
      options: ["gentler control, because it acts less often", "no change, because each reading is exact", "a steady error", "large swings, because each order stands for too long"], correct: 3,
      feedback: `The reactor overshot by ${f(s30.overshoot, 0)} %.  With a quarter of the gain and the same card it was ${f(SLOW_GENTLE.stats.overshoot, 0)} %.  Acting less often is gentle only when each action is small.`,
      hint: "Think of the car and the closed eyes.", hintStep: 8 },
    { id: "loop-instruments-limit", steps: [9], origins: ["engine", "page"],
      q: `The reactor has stood ${f(BASE.setpoint - lim.endT, 2)} K below its setpoint for some time, and the jacket lies on its upper limit. What helps?`,
      options: ["a hotter jacket or a warmer feed", "a larger gain", "more integral action", "a faster thermometer"], correct: 0,
      feedback: "The controller already asks for more than the jacket can give.  A stronger controller asks louder, and the jacket gives the same.",
      hint: "Who is holding the loop back?", hintStep: 9 },
  ];
}
export const LOOP_INSTRUMENTS_QUIZ: readonly QuizQuestion[] = loopInstrumentsQuiz();
