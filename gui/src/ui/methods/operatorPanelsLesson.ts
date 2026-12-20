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
  The operator-panels chapter (C535: a handbook chapter with a live engine),
  as DATA.

  The subject: a process publishes dozens of variables; which of them are put
  in front of the operator, in what form, and with which alarms.  The worked
  case is the batch electrodialysis rig the engine already runs
  (edbatch01_constant_current) and the panel it already carries; the engine
  reads the panel after the run and reports FACTS about it
  (src/postProcessing/panel/PanelPass.cpp).  What makes a panel good is not
  a fact and no engine grades it: the rules of this chapter are good practice
  written from reasoning.  Section 6 of docs/design/operator-panels-good-practice.md
  records, rule by rule, which of them were read in NUREG-0700 Revision 3
  (US NRC) or in the UK HSE sheet "Better alarm handling" (CHIS6), with the
  guideline numbers, and which stay unchecked because their source is a paid
  standard that was not read.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's first paragraph: its summary. */
export const PANEL_OPENING = "An operator panel is the part of what a unit publishes that is drawn for the "
  + "operator, each quantity in a form that answers one task, together with alarms on the quantities whose "
  + "abnormal values call for an action.  A panel is derived from the operator's tasks (is the process "
  + "normal, where is it heading, which action is due) and not from the list of published quantities.  A "
  + "value is drawn against its range and its limit, and the distance a run keeps from a limit is stated as "
  + "a fraction of the scale.  An alarm asks for an action, one cause raises one alarm, and the rate of "
  + "alarm onsets is held against the rate at which one person can act.  Displays are arranged in overview, "
  + "unit and detail levels, and a panel grows from the simplest one that works.  The worked system is a "
  + "batch electrodialysis rig run by the engine, which reports facts about a declared panel (limits "
  + "crossed, elements that never move, alarms that watch one column) and grades none of it.";

export const PANEL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Published quantities and the panel",
    body: "The worked system is a batch electrodialysis rig: a diluate tank and a concentrate tank "
      + "recirculated through a seven-pair stack at a constant current (case "
      + "batch/electrodialysis/edbatch01_constant_current, solved by choupoBatch).  The run publishes every "
      + "quantity the unit computes at every written instant: a table of N series at M instants.  The "
      + "figure draws this table beside the six elements of the panel the case declares in system/panelDict.  "
      + "Both show the same run at the same instant.  The difficulty of the table is saturation: the number "
      + "of values to read exceeds the number of decisions to take, and a panel is the reduction of the "
      + "table to the values that decide.  A disturbance is a second run of the case with one declared "
      + "value changed and the chapter's panelDict in place of the shipped one: the rectifier current, the "
      + "current efficiency or the initial diluate.  The time cursor selects the written instant drawn.",
    note: "The run is the engine's: choupoBatch on the witness case, with at most one declared value "
      + "changed for the disturbance.  The unit accepts no change in the middle of a run, so each "
      + "disturbance is a second run.  The drawings of the panel are this chapter's, local to it; they "
      + "colour an element only where the engine's alarm interval says it is in alarm.",
  },
  {
    n: 2,
    title: "Operator tasks and the information they need",
    body: "An operator at the rig asks three things, in this order: whether the process is normal, where it "
      + "is heading, and which action is due.  A panel is derived backwards from those questions: for each "
      + "task the operator performs, the least information that answers it, and the element that shows that "
      + "information.  A series that answers none of the tasks is left off, not because it is wrong but "
      + "because it informs no decision at the rig.  The table maps the worked panel; the list under it "
      + "gives each published series the panel does not show, with the reason.",
    note: "The mapping is this chapter's design reasoning for this rig.  What an open review guide states "
      + "is the general principle: a display carries the simplest information its function needs and "
      + "nothing irrelevant to the task (NUREG-0700 Rev. 3, guideline 1.5-6), and the format follows the "
      + "task (1.1-1).  A different operator (a maintenance technician, a process engineer reviewing a "
      + "campaign) has different questions and receives a different panel from the same run.",
  },
  {
    n: 3,
    title: "Display of a value against its limit",
    body: "A bare number states the value and leaves the reader to remember the limit.  The same number "
      + "drawn on its scale with the limit marked states how close the value is to it.  A trend states the "
      + "direction.  A lamp states, in a word, whether the value is normal.  Colour is reserved for the "
      + "abnormal: a panel that is grey while all is normal makes the one coloured element prominent.  "
      + "Colour is accompanied by another cue (here a word and a shape), because some operators do not "
      + "distinguish red from green and a printed panel may be monochrome.  The engine reports the "
      + "distance of a run from a limit as the closest approach d, in the unit of the series and as a "
      + "fraction of the declared scale; it is negative when the limit is crossed.  When no written value "
      + "violates the limit and d exceeds half the scale, the engine reports the limit as never "
      + "approached: the run did not exercise it.",
    formula: String.raw`d \;=\; \frac{x_{\text{high}} - \max_k x_k}{x_{\max} - x_{\min}}`,
    where: [
      { sym: "d", means: "the closest approach of a run to a high limit, as a "
        + "fraction of the element's scale; the engine publishes it as "
        + "closestApproachFraction (negative when the limit is crossed)" },
      { sym: "x_{\\text{high}}", means: "the high limit the panel declares for "
        + "the element" },
      { sym: "x_k", means: "the value of the element's published series at the "
        + "k-th written instant" },
      { sym: "x_{\\max}", means: "the top of the element's declared scale "
        + "(range max)" },
      { sym: "x_{\\min}", means: "the bottom of the element's declared scale "
        + "(range min)" },
    ],
    note: "The engine evaluates d over the written instants only and, for a low limit, as the smallest "
      + "value less the limit; the fraction divides by the declared scale, so a scale declared too wide "
      + "shrinks d.  The threshold 0.5 of the never-approached fact is a default of the design record, not "
      + "a value taken from a standard.  Two statements of this section are read in NUREG-0700 Rev. 3: "
      + "colour coding is redundant with another display feature, so that the information survives a "
      + "monochrome display, a printout or a colour vision impairment (1.3.8-10), and colour is used "
      + "conservatively and consistently (1.3.8-1).  Grey while normal is this chapter's design choice, "
      + "not a rule of that guide: its dark-board guideline (4.1.1-4) concerns which conditions may be in "
      + "the alarm state, not colour.  Whether the value is abnormal at the cursor is read from the alarm "
      + "intervals the engine published for that element.",
  },
  {
    n: 4,
    title: "Overview, unit and detail displays",
    body: "A single screen cannot answer every question, and panels are arranged in levels.  The overview "
      + "answers whether the plant is normal: one line per unit, a word, and the count of active alarms.  "
      + "The unit level is the panel of this chapter: the few elements that state how the unit is doing "
      + "and where it is heading.  The detail level holds everything the unit publishes, for the engineer "
      + "who diagnoses; the table of step 1 belongs there.  Moving down a level is the operator's choice; "
      + "the state of the plant is known from the overview without reading the detail.",
    note: "The three levels are this chapter's arrangement.  NUREG-0700 Rev. 3 states that an overview "
      + "display shows the overall status at a glance, including the presence of alarm conditions "
      + "(6.1.2-2, 6.1.2-5), and points to the detail (6.1.3-1); it also states that one is not provided "
      + "where it would distract from the tasks (6.1.2-1), and prescribes neither a unit level nor a "
      + "number of levels.",
  },
  {
    n: 5,
    title: "Alarm limits and the alarm state",
    body: "An alarm interrupts a person, and it asks for an action the person can take.  A quantity that "
      + "is only watched is a trend, and an event that someone should know about is a message; a normal end "
      + "of batch is a message.  One cause raises one alarm: two alarms that always sound together teach "
      + "the operator to acknowledge both without reading either.  Alarms carry priorities, so that the "
      + "order of action is known.  The engine resolves the alarm state of an element on the written "
      + "instants: an instant is in alarm when the value is beyond the declared limit and the unbroken "
      + "run of such instants has lasted at least the declared delay.  The maximal runs of instants in "
      + "alarm are the element's alarm intervals, which the figures of this chapter read.  The limit of "
      + "the limiting-current lamp is moved in the example; the engine re-runs the case and reports, for "
      + "the new limit, the number of violated instants and the facts violated, alwaysViolated, "
      + "neverApproached and limitOutsideRange.",
    formula: String.raw`A_k(t_i) = 1 \;\Leftrightarrow\; x_k(t_i) > x_{\mathrm{high},k}\ \text{and}\ t_i - t_{\mathrm{run}} \ge \tau_k`,
    where: [
      { sym: "A_k(t_i)", means: "the alarm state of element k at the written instant t_i: 1 in alarm, 0 normal" },
      { sym: "x_k(t_i)", means: "the value of the element's published series at t_i" },
      { sym: "x_{\\mathrm{high},k}", means: "the high limit declared for element k" },
      { sym: "t_i", means: "the i-th written instant, in seconds" },
      { sym: "t_{\\mathrm{run}}", means: "the first instant of the unbroken run of instants beyond the limit that contains t_i" },
      { sym: "\\tau_k", means: "the delay declared for the alarm of element k, in seconds (zero when none)" },
    ],
    note: "The facts are the engine's, from a re-run of the case with the changed panel.  Read in "
      + "NUREG-0700 Rev. 3: alarm conditions are those that need operator attention or action (4.1.1-4); "
      + "status messages that ask for no action generally stay out of the alarm display (4.1.2-5); "
      + "alarms are prioritised (4.1.3-1).  For alarms that always follow one event the guide states "
      + "that the consequence alarm is suppressed so that it stays retrievable, not removed (4.1.2-9, "
      + "4.1.3-2, 4.1.3-3).  The engine's delay runs on the write grid and the alarm-on-the-same-quantity "
      + "fact compares published columns only; two series that are functions of each other are not "
      + "detected.",
  },
  {
    n: 6,
    title: "Alarm rate",
    defines: [
      { id: "alarm-flood", name: "Alarm flood",
        terms: ["alarm flood", "alarm floods"] },
    ],
    body: "A person acts on a limited number of alarms in a given time.  When one upset sets off many "
      + "alarms at once, an alarm flood, the alarm that matters is one of many.  The rate is counted from "
      + "the alarm onsets, the first instants of the engine's alarm intervals over all elements, and the "
      + "worst window of 600 s is held against an assumed handling rate.  The example runs a naive "
      + "panel, an alarm on every element that moves, against the worked panel on the selected "
      + "disturbance.",
    formula: String.raw`N_w = \max_{j}\ \#\{\, m : t_j \le t_m < t_j + w \,\}`,
    where: [
      { sym: "N_w", means: "the largest number of alarm onsets inside any window of length w" },
      { sym: "t_j", means: "the j-th alarm onset in time order, the start of one alarm interval of one element" },
      { sym: "t_m", means: "the m-th alarm onset in the same list, counted when it falls inside the window that starts at t_j" },
      { sym: "w", means: "the window length, 600 s" },
      { sym: "m", means: "the index of an alarm onset counted in the window" },
    ],
    note: "Targets from the UK HSE sheet CHIS6, which quotes the EEMUA guide: a long-term average of at "
      + "most one alarm in ten minutes in normal operation, at most ten displayed in the first ten "
      + "minutes after a major upset, and about three priorities.  NUREG-0700 Rev. 3 gives no figure "
      + "for the number of alarms a person can handle (4.1.2-1, 4.1.2-2).  The handling rate of the "
      + "control below, 2 in ten minutes by default, is taken from neither: it is an adjustable "
      + "assumption of this chapter.  The count is over onsets, with no filter for chattering and "
      + "no distinction between operators.",
  },
  {
    n: 7,
    title: "Growth of a panel",
    body: "A complex system that works is found to have grown from a simple system that worked; one "
      + "designed complex from the start rarely works.  A panel therefore starts with the simplest "
      + "element that works, here one trend of the product, and gains an element when a run shows "
      + "something the previous panel missed.  Each of the three stages below was added because a run "
      + "of the rectifier-set-too-high disturbance showed what the previous one could not.  The count "
      + "of elements and alarms is the cost of each addition, paid in the operator's attention.",
    note: "The life cycle the design record gives a panel kept in the case is draft (the engine proposes "
      + "one from what the case declares), tune (the student changes it) and lock (frozen with a "
      + "reason).  The engine reads a declared panel, including its draft and lock blocks, reports "
      + "facts about it, and a read-only workspace draws it.  The drafter and the tuning workspace "
      + "remain to be built.  The principle is Gall's, Systemantics (1977).",
  },
  {
    n: 8,
    title: "Audit of a panel",
    body: "The panel of the exercise has five planted defects.  Run on the engine, it reports facts "
      + "about some of them: a limit the run never approaches, a quantity nobody publishes, two "
      + "alarms on one column.  The others concern what a sentence means or what two quantities "
      + "have in common physically, and only a person can judge them: an alarm whose action only "
      + "describes the alarm, and two alarms on two series that are the same quantity divided by a "
      + "constant.  The table lists each defect, the fact that reveals it where one exists, and "
      + "whether the engine reported it in the run.",
  },
];

export const PANEL_LIMITS: readonly LessonLimit[] = [
  {
    id: "no-grade",
    title: "Facts and grades",
    body: "The engine reports facts about a panel (which limit was crossed and when, which element "
      + "never moved) and never whether the panel is good.  A panel with two constant elements is "
      + "acceptable: it shows a mode of operation in which two quantities stay constant.",
  },
  {
    id: "s1-only",
    title: "Scope of the engine's panel pass",
    body: "The engine reads a declared system/panelDict, with its `draft` and `lock` blocks, in a "
      + "choupoBatch run and reports facts about it; the app's Panel workspace draws a case's panel "
      + "from those facts.  The drawings of this chapter are its own illustrations, separate from "
      + "that workspace, and cover six elements.  The drafter that proposes a panel and the tuning "
      + "workspace in which the student edits one remain to be built.",
  },
  {
    id: "no-mid-run",
    title: "Disturbance as a second run",
    body: "The batch electrodialysis unit takes no change of its operation in the middle of a run, "
      + "so each disturbance is the same case run again with one declared value changed.",
  },
  {
    id: "write-grid",
    title: "Write grid",
    body: "The engine evaluates the panel at the 41 written instants (every 50 s), not at every "
      + "integration step: a crossing between two writes is seen at the next one and an excursion "
      + "shorter than 50 s can be missed, depending on its timing (one between two writes is invisible, one that straddles a write is seen even if it lasts 10 s).  The unit's own step-resolved crossing in the base run is "
      + "1593 s; the panel sees it at 1600 s.",
  },
  {
    id: "unchecked-practice",
    title: "Sources of the good-practice rules",
    body: "Two open documents were read for these rules: the US NRC review guide NUREG-0700 "
      + "(Revision 3, 2020) and the UK HSE sheet \"Better alarm handling\" (CHIS6, 2000); the "
      + "design note gives the guideline or page of each rule they support and where they differ "
      + "from the chapter.  The paid standards on alarm management and operator displays "
      + "(ISA-18.2, IEC 62682, ISA-101.01) and the EEMUA guide were not read, and a rule only they "
      + "could support stays unchecked.  No table or figure of a standard is reproduced.  The "
      + "never-approached threshold of 0.5 is a default of the design record, and the "
      + "alarm-handling rate is an assumption of this chapter.",
  },
  {
    id: "dimension",
    title: "Units of limits",
    body: "A raw number in a range or limit is in the unit the column is published in; no published "
      + "column declares its dimension, so the engine cannot check it.",
  },
];

/** Problems that close the chapter (DEV.md 4c C158; optional). */
export const PANEL_QUIZ: readonly QuizQuestion[] = [
  {
    id: "operator-questions", steps: [1, 2],
    q: "What decides which elements a panel shows?",
    options: [
      "Everything the unit publishes, so nothing is hidden",
      "The questions the operator has at the rig: is it normal, where is it heading, what to do",
      "Whatever is easiest to draw",
      "The quantities with the largest numerical range",
    ],
    correct: 1,
    feedback: "The difficulty is saturation, not a shortage of data: the same run read as a table of numbers or as a panel answers differently.  A panel is derived from the operator's tasks, and what answers none of them is left off (sections 1 and 2).",
  },
  {
    id: "colour", steps: [3],
    q: "Why is colour reserved for the abnormal and accompanied by another cue such as a word or a shape?",
    options: [
      "Because colour screens cannot draw grey",
      "Because operators prefer fewer words on the screen",
      "So that the one coloured element stands out, and the information survives a printout or a colour-vision impairment",
      "Because red and green are the only colours an alarm may use",
    ],
    correct: 2,
    feedback: "When everything is grey while all is normal, the single coloured element is prominent.  A second cue keeps the meaning when colour is lost to monochrome print or to an operator who cannot tell red from green (section 3).",
  },
  {
    id: "alarm-action", steps: [5, 6],
    q: "What makes something an alarm rather than a message or a trend?",
    options: [
      "It asks for an action the operator can actually take",
      "It is outside its normal range for any length of time",
      "It concerns a quantity the engine publishes",
      "It marks a normal event that someone should know about",
    ],
    correct: 0,
    feedback: "An alarm interrupts a person, so it asks for something the person can do; a quantity that only needs watching is a trend, and a normal end of batch is a message.  Alarms on everything that moves produce a flood in which the one that matters is lost (sections 5 and 6).",
  },
  {
    id: "grow-panel", steps: [7],
    q: "How is a panel built, according to this chapter?",
    options: [
      "Start from every published quantity and remove the ones nobody reads",
      "Copy the panel of a similar unit and adjust the limits",
      "Add an alarm to every quantity first, then relax them one at a time",
      "Start from the simplest element that works and add one only when a run shows something was missed",
    ],
    correct: 3,
    feedback: "A complex system that works has grown from a simple one that worked.  Each element added is paid for in the operator's attention, so each addition needs a run that showed the previous panel missed something (section 7).",
  },
];
