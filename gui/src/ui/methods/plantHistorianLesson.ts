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
  plantHistorianLesson -- the text of the chapter `plant-historian` (BACKLOG
  C132): fourteen days of the record of a steam-jacketed tank, read with three
  balances, and five questions that the reader answers before the page does.

  THE RULE OF THIS FILE: a section's body and a question never name what
  happened on a day that is still to be asked about.  The solutions stand in
  PlantHistorianTool.tsx, folded away until the reader has answered or has
  asked for them, and tests/plantHistorian.test.ts holds the order.
\*---------------------------------------------------------------------------*/

import { ALARMS, ENDS, PLANT, RIVALS, WINDOWS, f, type EventId } from "./plantHistorianFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const PLANT_HISTORIAN_TITLE = "Plant historian";

export const PLANT_HISTORIAN_OPENING = "A tank heats water with steam, day and night.  For fourteen days its temperature stays within 1 K of the setpoint almost all the time, and its alarm rings eight times.  "
  + "In the same fourteen days five things happen that nobody announced.  Four of them are faults, and two of the four make no noise at all.  Which ones did the alarm see?  When did each begin, what was it, and how much time was left to act?  Everything that is needed to answer stands in the record.";

export const PLANT_HISTORIAN_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A record is not a snapshot",
    defines: [{ id: "process-historian", name: "Process historian", terms: ["process historian", "plant historian"] }],
    body: "A photograph shows a person.  An album shows a life.  A panel in a control room is the photograph: it gives every value at this moment.  The album is kept by a computer called the process historian.  It writes every measurement against one clock, for years.  Each measurement has a short name, its tag.\n\n"
      + "The plant is one tank with 6 m³ of water.  About 1.3 t/h of cold water flows in at 20 °C and leaves at 60 °C, which is 333.15 K.  Steam in a jacket around the tank gives the heat.  One controller reads the temperature of the tank and orders a jacket temperature.  A second one holds the level through the outflow.  The drawing shows where each instrument sits.\n\n"
      + "This is a simulated plant.  The record is a chain of engine runs joined end to end, and the noise, the small errors of three meters and two gaps were added afterwards from random numbers with a fixed seed, so the controllers never saw them.\n\n"
      + "Look at the first day of the big figure.  Nothing happened on it, and still no line is flat.  The record starts at 9 in the morning.  The feed is 3 K warmer in the afternoon and 3 K colder at night, and the plant follows it.  So normal is a band and not a value.  Then go on to the right and count the places where a line leaves its band.  "
      + "The figure shows where something changed.  It does not show why.\n\n"
      + "The logbook of the operators holds three entries.  On day 1.25 the flow was raised by a fifth.  On day 6 it went back.  On day 10.25 it was raised by a tenth.  Two visits of the maintenance team are left out of it, because they would give answers away.",
    note: "In the engine: a `dynamicTank` with a PID on its temperature, a PID on its level and a sine on the feed temperature, stepped every 300 s.  The figure draws means of half an hour.",
    leadsTo: { tool: "tank-response", toolLabel: "The tank in time", stepTitle: "Accumulation: the outlet flow is imposed",
      body: "That section writes the balance of a tank whose content changes, which every section here uses." },
  },
  {
    n: 2,
    title: "The loop hides the trouble in its own output",
    body: "A driver holds 90 km/h, and the road begins to climb.  The speed shows nothing.  The pedal shows everything.\n\n"
      + "A controller is this driver.  Its whole purpose is to keep the measured temperature where it is.  It succeeds by moving something else, here the jacket.  A disturbance does not vanish in a loop.  It moves from the temperature, where everybody looks, into the order of the controller, where few people look.\n\n"
      + "The first entry of the logbook shows this.  The two plots have the same scale, so equal heights are equal kelvins.  Read the lower one first: the order climbs, and it stays up.  Then try to find the same moment in the upper one.\n\n"
      + "This gives the first rule.  Under a loop that works, the output of the controller is the instrument to read.  The measured temperature tells only whether the controller still wins.",
    leadsTo: { tool: "plant-test", toolLabel: "Test and tune", stepTitle: "The closed loop answers",
      body: "That section shows how fast such a loop answers, and how its settings are found." },
  },
  {
    n: 3,
    title: "Two questions for every change",
    body: "The order of the controller moves for many reasons.  Two questions sort them.\n\n"
      + "The first question is about heat.  Does the steam still give what the feed takes up?  A flow F that has to be warmed from the feed temperature to the tank temperature needs the duty \\( \\dot Q \\) of the first line below.  Flow, temperatures and duty are all measured, so the two sides can be compared.\n\n"
      + "The second question is about the wall.  How hot must the jacket be to push this duty through?  A jacket that is 60 K above the tank and gives 60 kW passes 1 kW for each kelvin.  This is the conductance UA of the wall, the {@overall-heat-transfer-coefficient|overall heat-transfer coefficient} times the area.  It is computed from three tags, and it belongs to the wall alone.  "
      + "More flow or a colder feed raises the duty and the temperature difference together, and their ratio stays.\n\n"
      + "It is best to try a method first on a case whose cause can be seen.  Question A is such a case.",
    formula: String.raw`\dot Q = F c_p\,(T - T_f) \qquad U\!A = \frac{\dot Q}{T_j - T}`,
    where: [
      { sym: "\\dot Q", means: "Heat given by the steam in each second, the duty.", unit: "W" },
      { sym: "F", means: "Molar flow of the feed.", unit: "mol/s" },
      { sym: "c_p", means: "Molar heat capacity of water.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature of the tank, as the thermometer reads it.", unit: "K" },
      { sym: "T_f", means: "Temperature of the feed.", unit: "K" },
      { sym: "U\\!A", means: "Conductance of the wall between jacket and water.", unit: "W/K" },
      { sym: "T_j", means: "Temperature of the jacket.", unit: "K" },
    ],
  },
  {
    n: 4,
    title: "A balance needs a window, and a baseline",
    body: "A bank account cannot be checked in the second in which a payment is under way.  At the end of the month it can.  A heat balance has the same trouble.\n\n"
      + "The tank stores heat.  When its temperature climbs, a part of the steam's heat stays inside, and the balance needs one more term for it.  What is left when all terms are added is the {@residual|residual} of the balance.  With perfect meters it would be zero.\n\n"
      + "Over one scan of 300 s the term of the stored heat is useless.  It divides a difference of two noisy readings by a short time.  Over a day the same noise is divided by a long time and disappears, and the warm afternoon cancels the cold night.  The first plot shows the cloud of single scans and the means of half an hour.  "
      + "The second plot shows windows of 24 h on a scale twenty times finer.\n\n"
      + "The meters are not perfect either.  The mass balance says that more than 1 % of the water leaves without having come in, every day, also on the best day.  That is no leak.  The two flow meters disagree a little, and they always will.  So a residual is not judged against zero.  It is judged against its own ordinary days.  "
      + "Here the first four days give this baseline, one band for each balance.\n\n"
      + "The three balances are now ready for all fourteen days.  The conductance looks back over 6 h and the two residuals over 24 h.  They can be chosen under every question that follows.",
    formula: String.raw`r = F c_p\,(T - T_f) + n c_p\,\frac{T_{\mathrm{end}} - T_{\mathrm{start}}}{\Delta t} - \dot Q`,
    where: [
      { sym: "r", means: "Energy residual of the window.  F, T, the feed temperature and the duty are its means.", unit: "W" },
      { sym: "n", means: "Moles of water in the tank.", unit: "mol" },
      { sym: "T_{\\mathrm{end}}, T_{\\mathrm{start}}", means: "Readings of the tank at the end and at the start of the window.", unit: "K" },
      { sym: "\\Delta t", means: "Length of the window.", unit: "s" },
      { sym: "F, c_p, T, T_f, \\dot Q", means: "Flow, heat capacity, tank temperature, feed temperature and duty, as in section 3." },
    ],
    leadsTo: { tool: "data-reconciliation", toolLabel: "Data reconciliation", stepTitle: "Balance residuals",
      body: "That chapter corrects meters that disagree and finds the one that is far off.  Here their small errors are only watched." },
  },
  {
    n: 5,
    title: "A slow change that no alarm saw",
    body: "Between day 4 and day 9 the temperature of the tank keeps to its setpoint.  The alarm rings once, at the change of flow in the logbook.  Everything looks well.\n\n"
      + "The rule of section 2 says where to look.  Two or three explanations will fit what is found there, and this is normal.  A diagnosis is not the first story that fits.  It is the story that is left when the others have been tested, and a test needs a number on which two stories disagree.\n\n"
      + "Choose the group of tags under Question B, move the cursor, and give an answer before opening the solution.",
    leadsTo: { tool: "fault-diagnosis", toolLabel: "Fault detection and diagnosis", stepTitle: "Discriminating observation between rival explanations",
      body: "That section tells the same rule with a dehumidifier in a house." },
  },
  {
    n: 6,
    title: "The panel shows nothing at all",
    body: "Now the days 9 to 12.  The temperature of the tank stands on its setpoint.  The order of the controller, which gave the last answer away, moves by a kelvin or two, and the logbook explains it: the flow was raised on day 10.25.  The alarm is silent until the very end.\n\n"
      + "And yet something is going wrong, and the product of the plant suffers from it.  Only one kind of instrument can see it, and this instrument is not in the plant.  It is computed.\n\n"
      + "The balances accuse several suspects at the same time.  One balance is seldom enough to choose among them.",
    leadsTo: { tool: "loop-instruments", toolLabel: "Loop instruments", stepTitle: "A reading that is wrong and steady",
      body: "That section shows what a loop does with a reading that it cannot check." },
  },
  {
    n: 7,
    title: "A flat line is a signature",
    body: "A healthy line in this record is never flat, because the feed breathes with the day.  A line that stands perfectly still, or that loses its daily rhythm, says something.\n\n"
      + "Between day 11.5 and day 13.2 one line stands still for 18 h.  It is not the line of the tank.  When one tag stops, the next step is to look at the tag that should be moving it, and at the tag that it should be moving.",
    leadsTo: { tool: "control-valve", toolLabel: "Control valves", stepTitle: "Fail position on loss of actuator air",
      body: "That section shows what a valve does by itself when its signal or its air is lost." },
  },
  {
    n: 8,
    title: "A fault the loop cannot hide",
    body: "On the last day the temperature of the tank falls by almost 10 K.  Now the alarm is right, and it is also late with its message: it says that the tank is cold, which everybody can see.  It does not say why.\n\n"
      + "The order of the controller goes up to its limit and stays there.  The controller has given all that it has.  From this moment on the loop is open, and the temperature is free to show what happens.\n\n"
      + "Several things cool a tank.  Each of them leaves a different mark on the other tags, so the answer takes one minute with the record and many hours without it.",
    leadsTo: { tool: "loop-instruments", toolLabel: "Loop instruments", stepTitle: "When the jacket can give no more",
      body: "That section shows a loop whose output stands at its limit." },
  },
  {
    n: 9,
    title: "What the alarm saw",
    body: "An alarm is a question put to one tag at one moment: is this value too high or too low?  The balances ask several tags about a whole day.  The two do different work, and this record allows a count.\n\n"
      + "The table of signatures fills up as the questions are answered.  Its first two rows are the harmless causes of every day.  Read it by columns.  A column that gives the same entry for two causes cannot separate them.  A column with different entries can, and that is the tag or the balance to look at first.\n\n"
      + "The figure under it opens when all five questions are answered.  It sets the eight rings of the alarm above the five events.",
    leadsTo: { tool: "quality-control", toolLabel: "Quality control", stepTitle: "Is the process in control?",
      body: "That section turns a band like the baseline of this chapter into a chart with a known rate of false alarms." },
  },
];

// ---- the five questions ------------------------------------------------------------------------------------------------

export interface HistorianQuestion {
  /** What is asked. */
  ask: string;
  /** Four causes, and for each what it would have left in the record (shown after a wrong pick). */
  causes: readonly { name: string; but: string }[];
  /** Shown when the day is wrong. */
  day: string;
}

export const PLANT_HISTORIAN_QUESTIONS: Record<EventId, HistorianQuestion> = {
  A: {
    ask: "The logbook is silent between days 2 and 4, and the order of the controller makes a jump in this time that lasts more than a day.  When does it begin, and what is the cause?",
    causes: [
      { name: "The wall of the jacket conducts less.", but: "Then the conductance would fall and the duty would stay as it was.  Look at both." },
      { name: "The thermometer of the tank reads too low.", but: "Then the steam would give more heat than the measured temperatures ask for, and the energy residual would leave its band." },
      { name: "The feed arrives colder.", but: "" },
      { name: "More water is being heated.", but: "Then FI-100 would show it." }],
    day: "Look for the moment at which the order leaves its daily rhythm.  Three lines move at the same time.",
  },
  B: {
    ask: "Something changes slowly between days 3 and 9.  When does it begin, and what is it?",
    causes: [
      { name: "More water is being heated.", but: "FI-100 goes the other way on day 6, and the order still climbs afterwards." },
      { name: "The wall conducts less, a little worse every day.", but: "" },
      { name: "The thermometer of the tank drifts low, and the tank is really hotter.", but: "A good story: it gives the same reading and the same jacket.  But a hotter tank needs more steam.  Look at QI-103, or at the energy residual." },
      { name: "The feed gets colder day by day.", but: "TI-100 shows the same day and night on every date." }],
    day: "The order of the controller is hard to read here, because the flow changes on day 6.  The conductance does not care about the flow.",
  },
  C: {
    ask: "Something changes slowly between days 8.7 and 12.  When does it begin, and what is it?",
    causes: [
      { name: "The wall is getting cleaner by itself.", but: "A better wall needs a cooler jacket for the same duty, and the energy balance closes as before.  Here it does not." },
      { name: "The steam meter reads less and less.", but: "Then the energy residual would rise, as it does.  But the conductance is computed from the same meter, and it would fall.  It rises." },
      { name: "Water is lost between the feed meter and the tank.", but: "A good story: it leaves almost the same energy residual.  But less water would come out than goes in.  Look at the mass residual." },
      { name: "The thermometer of the tank drifts high, and the tank is really colder.", but: "" }],
    day: "The energy residual looks back over 24 h, so it shows a slow change late.  Go back from the place where it leaves its band.",
  },
  D: {
    ask: "One line stands still for 18 h.  When does it stop, and what is the cause?",
    causes: [
      { name: "The steam valve does not follow the order any more.", but: "" },
      { name: "The controller was switched to manual.", but: "On manual the order itself would stand still.  It moves by more than 60 K." },
      { name: "The thermometer of the jacket is stuck, and the jacket is well.", but: "Then the jacket would follow the order down and the duty would collapse.  QI-103 hardly moves, so the jacket really is where TI-102 says." },
      { name: "The thermometer of the tank is stuck.", but: "TT-101 moves with the feed all the time." }],
    day: "Look at the two lines of the second panel.  They normally lie on top of each other.",
  },
  E: {
    ask: "The tank loses almost 10 K on the last day.  When does this begin, and what is the cause?",
    causes: [
      { name: "The steam supply lost its pressure.", but: "Then the jacket would stay below the order.  TI-102 goes with the order up to the limit." },
      { name: "Cold water came with the feed.", but: "TI-100 is on its warm side at that hour." },
      { name: "The water is no longer stirred, and the wall passes less than half of the heat.", but: "" },
      { name: "A layer of scale grew on the wall.", but: "The conductance is the right place to look.  But scale needs days.  Look at how fast this fall is." }],
    day: "Look for the moment at which the order starts for its limit.",
  },
};

export const PLANT_HISTORIAN_LIMITS: readonly LessonLimit[] = [
  { id: "simulated", title: "A simulated plant",
    body: "Nothing here was measured in a real plant.  One tank of water, one loop that matters and five events that never overlap make a record that is far easier than a real one.  The size of every fault was chosen for teaching." },
  { id: "steam", title: "The steam side is short",
    body: "The controller orders a jacket temperature, and the jacket takes it at once.  Steam pressure, the opening of the valve and the condensate trap are outside the model.  A stuck valve is a jacket temperature that stands still." },
  { id: "mixing", title: "The tank is always mixed",
    body: "The tank of the engine has one temperature everywhere.  When the agitator stops, only half of the truth is shown: the wall passes less heat, by a declared factor of 0.4.  The warm layers and the cold corners of a tank at rest are left out, and a thermometer in one of them would see them." },
  { id: "noise", title: "The noise stayed outside",
    body: "Noise, meter errors and gaps were written on the finished runs.  In a plant the noise of the tank's thermometer goes through the controller into the jacket, as the chapter Loop instruments shows.  The drift of the thermometer is different: it is inside the loop, as a staircase with a step every hour." },
  { id: "band", title: "A band is not a test",
    body: "The baseline is the range of the first days, and a balance counts as changed when it is outside by more than the width of this range.  Such a rule is easy to draw, but its rate of false alarms is unknown.  Another seed of the noise moves the hours of detection a little." },
];

export function plantHistorianQuiz(): QuizQuestion[] {
  const E = WINDOWS.thermometer, L = RIVALS.thermometer.window, W = WINDOWS.wallLate, V = RIVALS.wall.window;
  return [
    { id: "plant-historian-output", steps: [2], origins: ["engine"],
      q: "A temperature loop works well. A disturbance arrives. Where in the record does it show best?",
      options: ["in the measured temperature, because that is what the loop controls", "in the output of the controller", "in the setpoint", "nowhere, because the loop removes it"], correct: 1,
      feedback: `When the flow rose by a fifth, the order climbed by ${f(WINDOWS.load.Tj - WINDOWS.normal.Tj, 0)} K and the temperature left its setpoint by ${f(PLANT.setpoint - ENDS.load.TT[0]!, 1)} K at most.  The better the loop, the less the measured temperature says.`,
      hint: "Think of the driver on the hill.", hintStep: 2 },
    { id: "plant-historian-separates", steps: [3, 5], origins: ["engine", "page"],
      q: "The jacket gets hotter every day while the tank stands on its setpoint. Scale on the wall, or a thermometer that drifts low? What decides?",
      options: ["the slope of the jacket temperature", "the alarm of the tank temperature", "the duty of the steam", "the level"], correct: 2,
      feedback: `Both stories were run.  They give the same reading and jackets of ${f(W.Tj, 0)} and ${f(V.Tj, 0)} K.  The duty is ${f(W.Q, 0)} kW with scale and ${f(V.Q, 0)} kW with the wrong thermometer, because then the tank really is hotter.`,
      hint: "Which of the two tanks holds hotter water?", hintStep: 5 },
    { id: "plant-historian-window", steps: [4], origins: ["page"],
      q: "Why is the energy balance of a single scan of 300 s worthless?",
      options: ["the meters are too slow", "a small error of the temperature, divided by a short time, looks like a large flow of heat into the tank", "energy is not conserved over short times", "the controller is too slow to act"], correct: 1,
      feedback: `The tank holds ${f(PLANT.holdup * PLANT.cp / 1000, 0)} MJ for each kelvin.  An error of 0.07 K in 300 s is about 6 kW, a tenth of the duty.  In 24 h the same error is 0.02 kW.`,
      hint: "What happens to the stored heat when two readings differ only by noise?", hintStep: 4 },
    { id: "plant-historian-rises", steps: [6], origins: ["engine", "page"],
      q: `The conductance of a wall seems to rise by 4 % in two days, and the energy residual climbs to ${f(E.E, 0)} kW. What should be suspected first?`,
      options: ["the wall has cleaned itself", "the steam got hotter", "the agitator turns faster", "a measurement that enters the balance"], correct: 3,
      feedback: "A real change of the wall leaves the energy balance closed.  When the balance opens, one of its readings is wrong, or some water goes where no meter sees it.",
      hint: "Ask first whether the heat still adds up.", hintStep: 6 },
    { id: "plant-historian-mass", steps: [6], origins: ["engine", "page"],
      q: "Water is lost after the feed meter, or the thermometer of the tank reads too high. Which balance tells the two apart?",
      options: ["the energy balance", "the mass balance", "neither", "the balance of a single scan"], correct: 1,
      feedback: `The energy residuals of the two runs are ${f(L.E, 1)} and ${f(E.E, 1)} kW, too close to choose.  The lost water leaves a gap of ${f(100 * (1 - L.Fout / L.F), 1)} % in the mass balance, and the thermometer leaves none.`,
      hint: "Which balance does not contain any temperature?", hintStep: 6 },
    { id: "plant-historian-flat", steps: [7], origins: ["engine"],
      q: "A tag that moved with every day and night has shown one single value since yesterday. What does it mean?",
      options: ["the plant has become quiet", "the loop is well tuned", "the instrument or the thing that it measures no longer moves", "the setpoint was changed"], correct: 2,
      feedback: "A quiet plant still breathes with its feed.  A line without this rhythm has lost its connection to the plant.",
      hint: "What did the first day look like, when nothing happened?", hintStep: 7 },
    { id: "plant-historian-alarm", steps: [9], origins: ["engine", "page"],
      q: `The alarm of this chapter rang ${ALARMS.length} times. Which events did it never announce?`,
      options: ["the two slow ones", "the two fast ones", "the changes of flow", "the stuck valve"], correct: 0,
      feedback: "The loop had all the time that it needed to correct a slow change, so the measured temperature never left its band.  An alarm on the order of the controller, or on a balance, would have seen both.",
      hint: "Which events leave the loop enough time?", hintStep: 9 },
  ];
}
export const PLANT_HISTORIAN_QUIZ: readonly QuizQuestion[] = plantHistorianQuiz();
