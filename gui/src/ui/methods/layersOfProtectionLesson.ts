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
  layersOfProtectionLesson -- the text of the chapter `layers-of-protection`
  (BACKLOG C1062): from a deviation to a clock, the three tests of a layer (in
  time, large enough, independent), the arithmetic of the layers that pass, and
  the trip that sleeps.  The steps quote what the chapter declares and what its
  sources print; the examples and the quiz take the engine's numbers from
  layersOfProtectionFacts.ts.  tests/layersOfProtection.test.ts holds the words
  to the recorded runs.
\*---------------------------------------------------------------------------*/

import { BATCH, BATCH_WINDOW, DECLARED, TRIP_RATE, averagePfd, dosed, f, foot, g, ladder, quenchBoils, quenchEnd, sci } from "./layersOfProtectionFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const LAYERS_TITLE = "Layers of protection";

export const LAYERS_OPENING = "A reactor that gives off heat has a temperature loop, a high-temperature alarm, a trip that shuts the feed and a relief valve.  Four protections.  Is that enough, and how would one know?  "
  + "Counting them does not tell.  Each one has to act in time, be large enough and still work when the others have failed.  The ones that pass can be multiplied, and the product says how often the accident is still expected.";

export const LAYERS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Four protections and ten minutes",
    body: "A reactor turns A and B into a product, and the reaction gives off heat.  Cold water in a jacket takes the heat away.  Four things stand between a failure and an accident.  A control loop opens the water valve when the temperature rises.  An alarm calls the operator, who can stop the feed by hand.  "
      + "A trip shuts the feed without asking anybody.  A relief valve opens when the pressure is too high.\n\nFour sounds better than three.  Is it enough?\n\n"
      + "In 2007 a batch reactor in Florida lost its cooling.  The problem was reported at 1:23 pm, and the reactor burst at 1:33 pm.  Four people were killed and thirty-two injured.  The public investigation found a cooling system without a second source of cooling, and a relief system sized for normal operation and not for a runaway reaction.  Both protections existed.  Neither could do this job.\n\n"
      + "So each protection has to answer three questions.  Does it act in time?  Is it large enough?  Does it still work when something else has failed?  The chapter puts them one after the other to one reactor.  Only a {@protective-layer|protective layer} that passes all three counts.\n\n"
      + "The figure shows the four on the drawing of the reactor.  Follow each dashed line from a thermometer to the valve that it moves.  In this drawing each protection has its own thermometer and its own valve.  Section 6 takes that away.\n\n"
      + "The numbers are for learning.  A study of a real plant is the work of a qualified team with the data of that plant.",
    leadsTo: { tool: "process-safety", toolLabel: "Process safety", stepTitle: "The inherently safer principles",
      body: "One question comes before all layers: can the hazard be removed or made smaller?" },
  },
  {
    n: 2,
    title: "From a line to a deviation",
    defines: [{ id: "hazop-deviation", name: "Deviation and guide word", terms: ["guide word", "guide words", "HAZOP"] }],
    body: "How does a team find what can go wrong before it does?  It takes the drawing of the plant and follows one line at a time.  On each line it asks the same few words.  No flow?  More flow?  Less?  Backwards?  Something else in the pipe?  Such a word is a guide word.  Together with a quantity it gives a deviation, for example \"no flow of cooling water\".  "
      + "For each deviation the team writes down the cause, the consequence and what already stands in the way.  The method is called HAZOP, a hazard and operability study.\n\n"
      + "The reactor has two lines that matter here.  One brings cooling water.  The other brings B.  The vessel starts with all of A and a solvent, and B comes in 16 equal portions.  Each portion enters at once and then reacts away, half of it in about 14 minutes.\n\n"
      + "\"No cooling\" is the obvious danger, and the next sections follow it.  \"More feed\" is the hidden one.  If the next portion comes before the last one has reacted, B piles up in the vessel.  The figure shows it for three dosing rates.  Each jump is a portion and each slope is the reaction.  "
      + "With a portion every 900 s about half of each one is gone before the next arrives.  With a portion every 60 s the vessel comes to hold more than two thirds of all the B at once.\n\n"
      + "Nothing has failed in these runs.  The temperature stays at 330 K.  But the unreacted B is stored heat, like a loaded spring, and the jacket has to work harder to hold the temperature.",
    formula: String.raw`\dot Q = k\, n_\mathrm{B}\, (-\Delta H_\mathrm{r})`,
    where: [
      { sym: "\\dot Q", means: "Heat that the reaction gives off, and that the jacket has to remove.", unit: "W" },
      { sym: "k", means: "Rate constant of the reaction, first order in B.", unit: "1/s" },
      { sym: "n_\\mathrm{B}", means: "Unreacted B in the vessel.", unit: "mol" },
      { sym: "\\Delta H_\\mathrm{r}", means: "Heat of reaction for each mole of B, negative because heat is given off.", unit: "J/mol" },
    ],
    leadsTo: { tool: "process-safety", toolLabel: "Process safety", stepTitle: "Semi-batch dosing and the accumulation",
      body: "That section turns the unreacted B into the temperature that it could reach." },
    note: "In the engine: the reactor is a batch vessel held at 330 K by an ideal jacket, and each portion is a transfer from a dosing tank (tutorials/batch/reactor/batch27_semibatch_dosing).  The four substances are fictitious.",
  },
  {
    n: 3,
    title: "The scenario is a clock",
    body: "A pan of milk on a stove looks calm for a long time.  Then it rises within seconds.  A reactor without cooling does the same.  The reaction makes heat, the heat makes the reaction faster, and the faster reaction makes more heat.\n\n"
      + "Take the simplest way to run the reactor, the batch.  All of A and all of B are in the vessel from the start, at 330 K.  At time zero the cooling is lost.\n\n"
      + "Three temperatures now matter.  At 335 K the alarm sounds.  At 340 K the trip acts.  The third is the boiling point of the liquid.  From there on vapor forms, the pressure climbs in a closed vessel, and everything before the relief valve has come too late.  The first two are choices of this chapter.  "
      + "The third is a property: the {@bubble-point|bubble point} of the mass in the vessel at the instant of the failure.  As the light reactants turn into a heavy product, the boiling point rises, so this fixed value is the cautious choice.  The chapter uses it everywhere.\n\n"
      + "The figure is the clock of the scenario.  Read the time at each crossing.  The curve gets steeper all the way, so the last ten kelvin take much less time than the first ten.  What the operator has is the distance between the alarm and the boiling point.  "
      + "Beyond the boiling point the curve is dashed, because the run treats the content as a liquid that cannot boil.",
    formula: String.raw`\frac{\mathrm{d}T}{\mathrm{d}t} = \frac{k(T)\, n_\mathrm{B}\, (-\Delta H_\mathrm{r})}{C}`,
    where: [
      { sym: "T", means: "Temperature of the reactor.", unit: "K" },
      { sym: "t", means: "Time after the loss of cooling.", unit: "s" },
      { sym: "k", means: "Rate constant, which grows with the temperature.", unit: "1/s" },
      { sym: "n_\\mathrm{B}", means: "Unreacted B in the vessel.", unit: "mol" },
      { sym: "\\Delta H_\\mathrm{r}", means: "Heat of reaction for each mole of B.", unit: "J/mol" },
      { sym: "C", means: "Heat capacity of everything in the vessel.", unit: "J/K" },
    ],
    leadsTo: { tool: "process-safety", toolLabel: "Process safety", stepTitle: "Cooling failure, accumulation and the MTSR",
      body: "That section asks how hot the vessel can get.  This one asks how soon." },
    note: "In the engine: the loss of cooling is an event of the recipe (tutorials/batch/reactor/batch26_cooling_failure).  From that instant the vessel is integrated without heat exchange.",
  },
  {
    n: 4,
    title: "Is the action in time?",
    body: "The alarm sounds.  Somebody has to notice it, understand it, decide and close a valve.  How long does the process wait?\n\n"
      + "Go back to the reactor that gets B in portions.  Here there is something to stop: the portions still to come.  In each run the cooling is lost one second after the third portion, and the feed goes on until somebody or something stops it.  Every portion that still enters adds its heat.  So there is a last useful moment.  "
      + "It comes just before the portion that would carry the mass over its boiling point.  The window of an action is the time from its signal to that moment.\n\n"
      + "The control chooses the time between two portions.  The figure then shows three ends of the same story: nobody stops the feed, the feed stops at the last useful moment, and the trip stops it at 340 K.  Slow dosing gives hours.  Fast dosing gives minutes.\n\n"
      + "How many minutes does an operator need?  The report that the UK safety regulator published after a depot fire quotes a handbook on this subject: with ten minutes an operator fails to respond about once in ten times, and with forty minutes about once in a hundred.  The second figure draws both lines.  Above the first line this chapter counts the operator as one layer that fails once in ten.  Below it the operator does not count.  "
      + "The same person and the same alarm are a layer in one plant and none in another.\n\n"
      + "The trip has a clock too.  It needs no time to think, but its valve needs time to close, and with fast dosing less than a minute is left.\n\n"
      + "And the batch?  All of B is already inside.  Nothing is left to feed, so an alarm or a trip on the feed protects nothing, however fast it is.  A layer that works for one way of running is no layer for the other.  The batch needs another action, and the next section gives it one.",
    formula: String.raw`t_\mathrm{w} = t_\mathrm{last} - t_\mathrm{signal}`,
    where: [
      { sym: "t_\\mathrm{w}", means: "Window: the time that the process leaves for the action.", unit: "s" },
      { sym: "t_\\mathrm{last}", means: "Last instant at which the action still keeps the mass below its boiling point.", unit: "s" },
      { sym: "t_\\mathrm{signal}", means: "Instant of the alarm, or of the trip setting.", unit: "s" },
    ],
    leadsTo: { tool: "operator-panels", toolLabel: "Operator panels", stepTitle: "Alarm rate",
      body: "Ten minutes assume one alarm.  That section shows what happens to the time when many come together." },
    note: "In the engine: an alarm or a trip is made with two runs.  The first gives the instant at which the reactor crosses the setting.  The second stops the feed there.",
  },
  {
    n: 5,
    title: "Is the action large enough?",
    body: "One cup of cold water does not cool a bathtub.  An action can come early and still be too small.\n\n"
      + "The batch gets a tank of cold solvent above the reactor.  When a thermometer of its own reads 340 K, a valve of its own opens and the solvent falls into the hot liquid.  This is a quench.  It cools the mass at once, and it adds a heavy load that the remaining reaction has to heat.\n\n"
      + "How much is enough?  The first law answers without a clock.  Add up the heat that all of B can give, and spread it over the batch and the cold solvent.  The result does not contain the time of the quench.  Early or late, the same amount leads to the same final temperature.  "
      + "The left plot shows this with three quenches.  Their paths differ and their ends do not.  Time still sets a limit: the quench has to come before the mass boils.\n\n"
      + "The right plot changes the amount.  The falling line is the final temperature.  The rising line is the boiling point, which also moves, because the solvent boils higher than the reactants.  Left of the crossing the quench is too small, and the batch boils in spite of it.  The chapter takes 15 mol, well to the right.\n\n"
      + "More is not always better.  A very large quench leaves the mass cold with B still in it.  The reaction then goes on slowly, and the heat is postponed and not removed.\n\nSo this trip passes both tests, time and size.  It earns the credit that the trip on the feed cannot have in a batch.",
    derivation: [
      { step: "Without the quench, all the heat \\(Q_\\mathrm{B}\\) that B can give stays in the batch and takes it from \\(T_0\\) to \\(T_\\mathrm{ad}\\).", eq: String.raw`Q_\mathrm{B} = C\, (T_\mathrm{ad} - T_0)` },
      { step: "With the quench, the same heat also warms the solvent from \\(T_\\mathrm{q}\\).", eq: String.raw`Q_\mathrm{B} = C\, (T_\mathrm{f} - T_0) + n\, c_\mathrm{S}\, (T_\mathrm{f} - T_\mathrm{q})` },
      { step: "Set the two right sides equal and solve for the final temperature.  No time is left in it.", eq: String.raw`T_\mathrm{f} = \frac{C\, T_\mathrm{ad} + n\, c_\mathrm{S}\, T_\mathrm{q}}{C + n\, c_\mathrm{S}}` },
    ],
    formula: String.raw`T_\mathrm{f} = \frac{C\, T_\mathrm{ad} + n\, c_\mathrm{S}\, T_\mathrm{q}}{C + n\, c_\mathrm{S}}`,
    where: [
      { sym: "T_\\mathrm{f}", means: "Final temperature after the quench, with all of B reacted.", unit: "K" },
      { sym: "T_\\mathrm{ad}", means: "Final temperature without any action.", unit: "K" },
      { sym: "T_0", means: "Temperature at the instant of the failure, 330 K.", unit: "K" },
      { sym: "C", means: "Heat capacity of the batch, the same before and after this reaction.", unit: "J/K" },
      { sym: "n", means: "Solvent added.", unit: "mol" },
      { sym: "c_\\mathrm{S}", means: "Molar heat capacity of the solvent.", unit: "J/(mol K)" },
      { sym: "T_\\mathrm{q}", means: "Temperature of the solvent in its tank, 293.15 K.", unit: "K" },
      { sym: "Q_\\mathrm{B}", means: "Heat that all the B in the batch can still give.", unit: "J" },
    ],
  },
  {
    n: 6,
    title: "Is the layer independent?",
    defines: [{ id: "independent-protection-layer", name: "Independent protection layer", terms: ["independent protection layer", "independent protection layers"] }],
    body: "Two alarm clocks on one socket do not make a safer morning when the power goes out.\n\n"
      + "A device or an action counts as an independent protection layer only if it can stop the scenario by itself, whatever started it and whatever the other layers do.  It must also be possible to check both claims.  This is the definition in the regulator's report, in plain words.\n\n"
      + "On this reactor there are three easy ways to lose the independence.  The alarm reads the thermometer of the control loop.  The trip closes the valve that the loop also uses.  Two alarms call the same operator, who has the same two hands.\n\n"
      + "The figure shows the first one.  On the left one thermometer feeds the loop, the alarm and the trip.  It sticks at 330 K.  The loop sees nothing, so it does not open the water.  The alarm stays silent and the trip does not act.  One failure has started the scenario and removed two layers.  Nothing on the panel looks wrong.  On the right each has its own thermometer, and the same failure leaves the other two alive.\n\n"
      + "This has happened.  At a fuel depot in England the level gauge of a tank stood still while about 550 m³ of gasoline per hour went in.  In its worked example the regulator gives two alarms that read one gauge a single credit between them.",
    leadsTo: { tool: "fault-diagnosis", toolLabel: "Fault detection and diagnosis", stepTitle: "Redundant sensors and voting",
      body: "That section compares two and three sensors that measure the same quantity." },
  },
  {
    n: 7,
    title: "The arithmetic of layers",
    defines: [{ id: "probability-of-failure-on-demand", name: "Probability of failure on demand", terms: ["probability of failure on demand", "failure on demand"] }],
    body: "Begin with small numbers.  A pump stops once in ten years.  The guard that should catch this sleeps once in ten times.  Then the two happen together once in a hundred years.  A second guard who sleeps as often, in another room and for other reasons, makes it once in a thousand.\n\n"
      + "That is the whole method.  Its name is layer of protection analysis, or LOPA.  Start with the frequency of the cause.  Multiply it by the chance that each layer fails when it is needed, the probability of failure on demand.  The numbers are rounded to powers of ten, because nobody knows them better.  Then compare the result with a target.\n\n"
      + "The multiplication holds only for layers that passed the three tests.  A layer that comes too late, is too small or shares a part with the cause has a probability of failure of 1.  It changes nothing, however much it cost.\n\n"
      + "The figure is a ladder.  Each step down is one layer, and a layer that does not count is a step without a drop.  The control chooses how the reactor is run and what is wrong with it.  Look at where the ladder ends against the dashed target.  All its numbers are declared for this exercise.  "
      + "The loss of cooling is set at 0.1 per year.  The regulator's page on control systems does not let an ordinary control system claim fewer dangerous failures than \\(10^{-5}\\) per hour, which is about 0.09 per year.  The target is \\(10^{-5}\\) per year.\n\n"
      + "The ladder ends at the frequency of a boiling reactor whose relief has failed.  How many people are near is another question.  And a plant has many scenarios.  Their frequencies add, so one scenario may use only a part of what is tolerable for all.",
    formula: String.raw`f = f_0\, P_1\, P_2\, \cdots\, P_n`,
    where: [
      { sym: "f", means: "Frequency of the consequence.", unit: "1/year" },
      { sym: "f_0", means: "Frequency of the cause.", unit: "1/year" },
      { sym: "P_1, P_2, P_n", means: "Probability of failure on demand of each independent layer." },
    ],
  },
  {
    n: 8,
    title: "A trip sleeps",
    defines: [{ id: "proof-test", name: "Proof test", terms: ["proof test", "proof tests"] }],
    body: "A smoke detector hangs on the ceiling for years and does nothing.  Is it well, or is it dead?  From below both look the same.  Only the test button tells, or the fire.\n\n"
      + "A trip is such a device.  It waits for a day that may never come.  If its valve seizes in March, nobody knows.  A pump that stops is noticed within the hour.  The failure of a sleeping device shows only on the day it is needed, or in a proof test.  That is a test made on purpose, at fixed intervals, to see whether the device still works.\n\n"
      + "Let such failures come at a constant rate.  The chance that the trip is already dead then grows with the time since the last test.  A test that finds it well sets the chance back to zero.  A test that finds it dead leads to a repair, with the same result.  This gives the saw-tooth in the figure.  The demand can come on any day, so what counts is the average height of the teeth, and that is half a tooth.  "
      + "Test twice as often, and the average halves.  Never test, and the curve goes on climbing.\n\n"
      + "Two trips in parallel do much better, as long as nothing kills both.  A small share of common failures, such as the same dirt in both valves, soon decides the result.\n\n"
      + "The probability is often given as a class, the safety integrity level.  Each level is a band of one power of ten.  The table is taken from a report of a US safety board, which prints it for the standard in use there.\n\n"
      + "A test has to wake the whole chain.  Sending a false signal to the logic and watching a lamp tests half a trip.  The regulator's report asks for a test from end to end, with the sensor and the valve in it.",
    derivation: [
      { step: "Failures come at the constant rate \\(\\lambda\\).  The chance of being dead at a time \\(t\\) after a test is", eq: String.raw`p(t) = 1 - \exp(-\lambda t) \approx \lambda t \qquad (\lambda t \ll 1)` },
      { step: "The demand can come at any time between two tests, so take the average over the interval \\(\\tau\\).", eq: String.raw`P = \frac{1}{\tau} \int_0^{\tau} \lambda t\, \mathrm{d}t = \frac{\lambda \tau}{2}` },
      { step: "Two independent trips tested together are both dead with the chance \\((\\lambda t)^2\\).  The average of a square is a third, not a quarter.", eq: String.raw`P_2 = \frac{1}{\tau} \int_0^{\tau} (\lambda t)^2\, \mathrm{d}t = \frac{(\lambda \tau)^2}{3}` },
      { step: "If a share \\(\\beta\\) of the failures takes both trips at once, that share behaves like a single trip and is added.", eq: String.raw`P_2 \approx \frac{(\lambda \tau)^2}{3} + \beta\, \frac{\lambda \tau}{2}` },
    ],
    formula: String.raw`P = \frac{\lambda \tau}{2} \qquad P_2 \approx \frac{(\lambda \tau)^2}{3} + \beta\, \frac{\lambda \tau}{2}`,
    where: [
      { sym: "P", means: "Average probability of failure on demand of one trip." },
      { sym: "P_2", means: "The same for two trips of which one is enough." },
      { sym: "p", means: "Chance that the trip is dead at time t after a test." },
      { sym: "\\lambda", means: "Rate of failures that nobody sees.", unit: "1/year" },
      { sym: "\\tau", means: "Time between two tests.", unit: "year" },
      { sym: "t", means: "Time since the last test.", unit: "year" },
      { sym: "\\beta", means: "Share of the failures that takes both trips at once." },
    ],
  },
  {
    n: 9,
    title: "Why the relief valve is last, and what comes first",
    body: "The loop, the operator, the trip and the quench have one thing in common.  They keep the material in the vessel.  The relief valve does not.  It saves the vessel by letting the content out.  When it opens, the scenario is already on its way to the outside.\n\n"
      + "So it needs a place to send the content to: a catch tank, a scrubber, a flare.  It has to be sized for this scenario.  A runaway reaction makes the liquid swell, and a mixture of liquid and vapor comes out.  That takes a much larger opening than the vapor of a normal day.  And it can fail like any other device.  It is the last layer inside the fence.  After it come the {@protective-layer|layers} that limit the damage, such as the bund around the vessel and the distance to the neighbors.\n\n"
      + "Now the opening question has an answer.  The table collects the ladders of section 7.  The same four protections end at very different places.  What decides is how the reactor is run, what each protection can do for that way of running, and what they share.\n\n"
      + "Look at the first two rows.  Between them lies a factor of ten, and no device was bought for it.  The slow dosing keeps less unreacted B in the vessel, and that gives the operator time.  It has a price: the dosing takes almost four hours in place of a quarter of an hour.  "
      + "This is why the first question is always how much hazard there is, and only then how many layers stand around it.",
    leadsTo: { tool: "overpressure", toolLabel: "Designing for overpressure", stepTitle: "Two-phase venting of a runaway",
      body: "That section sizes the last layer for a reaction that has run away." },
  },
];

export const LAYERS_LIMITS: readonly LessonLimit[] = [
  { id: "fictitious", title: "A fictitious reaction",
    body: "The four substances and their rate law are invented, and nothing is compared with a measured reactor.  The times belong to this reaction, this charge and these settings.  Only the way to find them carries over." },
  { id: "closed-liquid", title: "A liquid that cannot boil",
    body: "The runs hold no vapor and no pressure.  Temperatures above the boiling point are hypothetical.  A decomposition at high temperature, which many real mixtures have, is not included." },
  { id: "ideal-actions", title: "Actions without delay",
    body: "The thermometers read the true temperature at once, and the valves close or open in no time.  A real thermometer in a thick pocket lags by many seconds, and that comes off every window." },
  { id: "declared", title: "Declared frequencies and probabilities",
    body: "Every frequency and probability of the reactor is an assumption of the chapter.  Where a public document gives a bound, the example names it.  For the relief valve none was found, and its 0.01 is a plain assumption." },
  { id: "second-hand", title: "Ten and forty minutes, second hand",
    body: "The two response times are read in the 2007 report of the Buncefield Standards Task Group, paragraph 54, which quotes the handbook of the Center for Chemical Process Safety.  The handbook itself was not read." },
  { id: "one-scenario", title: "One scenario",
    body: "One cause and one consequence are followed.  A study of a plant adds the scenarios, and it also counts how often people are near.  The regulator's example in section 7 shows such factors." },
  { id: "simple-test", title: "The simple formula for a tested device",
    body: "Half of rate times interval leaves out the time for the repair, failures that the test does not find, and failures that the test itself makes." },
];

export function layersQuiz(): QuizQuestion[] {
  const slow = dosed(900), fast = dosed(60), late = BATCH.quenchByTime.find((q) => q.at === 240)!, early = BATCH.quenchByTime.find((q) => q.at === 120)!;
  return [
    { id: "layers-alarm", steps: [4], origins: ["engine", "page"],
      q: "An alarm calls the operator to stop the feed. What decides whether this counts as a layer?",
      options: ["the priority of the alarm on the panel", "how close to the process temperature it is set", "the time it leaves against the time the response needs", "that the alarm is written in the procedures"], correct: 2,
      feedback: `With a portion every 900 s the operator has ${f(slow.window / 60, 0)} minutes, and with a portion every 60 s ${f(fast.window / 60, 1)}.  Alarm, setting and operator are the same.`,
      hint: "Compare the ends of the control in section 4.", hintStep: 4 },
    { id: "layers-batch", steps: [4, 5], origins: ["engine", "page"],
      q: "The trip on the feed holds the dosed reactor below its boiling point. How much does it do for the batch?",
      options: ["nothing, because all of B is already in the vessel", "the same, because the reaction is the same", `half, because the window is only ${f(BATCH_WINDOW / 60, 1)} minutes`, "more, because a batch is simpler"], correct: 0,
      feedback: "A closed feed valve removes no heat and no B.  The batch needs an action on what is inside, such as the quench.",
      hint: "Ask what the valve can still keep out.", hintStep: 4 },
    { id: "layers-quench", steps: [5], origins: ["engine", "page"],
      q: "The same 15 mol of cold solvent enter at 240 s and not at 120 s. The mass has not boiled yet. What is the final temperature?",
      options: ["higher, because the mass was already hotter", "lower, because less B is left", "impossible to say without the rate law", "the same"], correct: 3,
      feedback: `Both runs end at ${f(late.end, 1)} K.  The mass is hotter at 240 s (${f(late.before, 1)} against ${f(early.before, 1)} K), and the B that has reacted by then is what made it hotter.`,
      hint: "Add up the heat, not the seconds.", hintStep: 5 },
    { id: "layers-shared", steps: [6, 7], origins: ["page"],
      q: "The loop, the alarm and the trip read one thermometer, and it sticks. How many of the alarm and the trip can be credited against this cause?",
      options: ["two", "none", "one, the trip, because it is automatic", "one, the alarm, because a person thinks"], correct: 1,
      feedback: `Both wait for a reading that never changes.  In the ladder the result rises from ${sci(foot(ladder("slow")))} to ${sci(foot(ladder("shared")))} per year.`,
      hint: "Follow the lines on the left side of the figure.", hintStep: 6 },
    { id: "layers-test", steps: [8], origins: ["page", "assumption"],
      q: "A trip is tested every six months and no longer once a year. What happens to its average probability of failure on demand?",
      options: ["nothing, because the device is the same", "it falls to a quarter", "it halves", "it doubles, because it is used more"], correct: 2,
      feedback: `With ${g(TRIP_RATE)} unseen failures per year it goes from ${g(averagePfd(TRIP_RATE, 1))} to ${g(averagePfd(TRIP_RATE, 0.5))}.  The teeth of the saw are half as high.`,
      hint: "The average is half a tooth.", hintStep: 8 },
    { id: "layers-size", steps: [5], origins: ["engine", "page"],
      q: `A quench of 5 mol opens at 120 s, long before the mass would boil. By the first law it ends at ${f(quenchEnd(5), 1)} K. Is it a layer?`,
      options: ["yes, because it comes in time", `no, because the mass boils at ${f(quenchBoils(5), 1)} K`, "yes, if it is tested every year", "half a layer"], correct: 1,
      feedback: "In time and too small is still no protection.  A layer has to pass all three tests.",
      hint: "Look left of the crossing in the right plot.", hintStep: 5 },
    { id: "layers-target", steps: [7, 9], origins: ["page", "reference"],
      q: "One scenario ends at 10⁻⁶ per year. The regulator calls 10⁻⁶ per year broadly acceptable for the risk of death of one person. Is the plant fine?",
      options: ["yes, the two numbers are equal", "yes, because the numbers are cautious", "no, a frequency can never be compared with a limit", "not by this alone, because the limit covers all the hazards of the site together"], correct: 3,
      feedback: `The scenarios add.  The regulator's report says so in its paragraph 45.  The process temperature of ${f(DECLARED.T0, 0)} K, the feed and the next vessel all have scenarios of their own.`,
      hint: "How many scenarios does a plant have?", hintStep: 7 },
  ];
}
export const LAYERS_QUIZ: readonly QuizQuestion[] = layersQuiz();
