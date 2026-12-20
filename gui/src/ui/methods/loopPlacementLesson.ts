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
  loopPlacementLesson -- the prose of the loop-placement chapter, as DATA
  (DEV.md 4c C204; a handbook chapter since C535,
  docs/design/c535-handbook-chapter.md).  Pinned by tests/loopPlacement.test.ts.

  One step per quantity or method, titled by it: the control degrees of
  freedom, the level as an integrating variable, the steady-state gain
  matrix, the relative gain array, the outcome of the two pairings, the order
  in which the valves are allocated.  Each relation is stated as the engine or
  the chapter evaluates it.  The engine statements the text relies on are
  LP_CITES (a file and a fragment of it, never a line number), held to the
  source by the test.

  WHERE THE NUMBERS COME FROM.  Every gain, relative gain and closed-loop
  outcome drawn by the chapter is a run of the shipped two-loop reactor
  (tutorials/ctrl/ctrl22) re-wired by loopPlacementCase.ts and run by
  choupoCtrl.  tests/loopPlacement.test.ts re-runs the same wirings natively
  and holds the prose to them.

  SOURCES, read (lessonReferences.json, entry "loop-placement"): Seborg,
  Edgar, Mellichamp and Doyle, Process Dynamics and Control, 4th ed. (2017):
  Section 13.1 (degrees of freedom), Section 13.2.1 Guidelines 1 and 3,
  Section 18.2 (Bristol's relative gain array, Eqs. 18-24 to 18-38 and the
  recommendation).  Bristol's paper is cited by that book and is not in the
  library, so it is named only as the book names it.  The order "inventory,
  then throughput, then quality" is Choupo's own design judgement: the Design
  Guide's paragraph on inventory carries the first move; the middle move is
  the chapter's reading and is labelled an assumption.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import {
  BASE_F_KMOL_S, BASE_TJ_K, LOOP_GAIN, STEP_F_KMOL_S, STEP_TJ_K, TAU_I_S,
} from "./loopPlacementMath.js";

/** One citation of the engine: the file must hold the fragment. */
export interface LpCite { readonly file: string; readonly contains: string }

export const LP_CITES: readonly LpCite[] = [
  { file: "src/unitOperations/dynamic/DynamicCSTR.cpp",
    contains: "std::vector<std::string> v = { \"T_jacket\", \"T_in\", \"F_in\" };" },
  { file: "src/unitOperations/dynamic/DynamicCSTR.cpp",
    contains: "the level INTEGRATES -- no self-regulation." },
  { file: "src/unitOperations/dynamic/DynamicCSTR.cpp",
    contains: "if (key.rfind(\"x_\", 0) == 0)" },
  { file: "src/unitOperations/dynamic/DynamicCSTR.cpp",
    contains: "if (key == \"F_in\")" },
  { file: "src/unitOperations/dynamic/VariableVolumeHoldup.cpp",
    contains: "the vessel OVERFLOWED at t = " },
  { file: "src/control/PIDController.cpp", contains: "+ Kp_ * e" },
  { file: "src/control/PIDController.cpp", contains: "Conditional integration (anti-windup)" },
];

export const LOOP_PLACEMENT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Control degrees of freedom",
    body: "The number of variables that can be held at set values equals the "
      + "number of independent manipulated inputs. A valve counts once per "
      + "line: a second valve in series on the same pipe adds no degree of "
      + "freedom. The reactor of this chapter has three independent lines: "
      + "feed, product and jacket utility.",
    derivation: [
      { step: "A model with N_V variables and N_E independent equations leaves "
          + "this many to specify (Seborg et al., Sec. 13.1, Eq. 13-1).",
        eq: String.raw`N_F = N_V - N_E` },
      { step: "Some of them are disturbances that cannot be moved, such as the "
          + "state of the feed. The remainder can be controlled, and by the "
          + "General Rule it equals the number of independent manipulated "
          + "inputs (Eq. 13-2).",
        eq: String.raw`N_F = N_{FC} + N_D` },
      { step: "The engine's vessel exposes the jacket temperature, the inlet "
          + "temperature and the feed rate, and with a variable volume also "
          + "the outflow (DynamicCSTR.cpp, availableMVs). The feed of this "
          + "reactor arrives without a heater, so the inlet temperature is "
          + "not a valve here: the independent lines are the feed valve, the "
          + "product valve and the jacket's utility valve." },
    ],
    formula: String.raw`N_{FC} = N_F - N_D`,
    where: [
      { sym: "N_V", means: "the number of process variables of the model" },
      { sym: "N_E", means: "the number of independent equations of the model" },
      { sym: "N_F", means: "the model's {@degrees-of-freedom|degrees of freedom}, N_V minus N_E" },
      { sym: "N_D", means: "the number of disturbance variables, inputs that "
          + "cannot be manipulated" },
      { sym: "N_{FC}", means: "the control degrees of freedom: the number of "
          + "variables that can be held independently" },
    ],
    note: "A stream that splits, or two that merge, cannot have all its flows "
      + "set at once (Seborg et al., Fig. 13.1).",
  },
  {
    n: 2,
    title: "Level as an integrating variable",
    body: "A liquid level drifts without bound when the outflow is "
      + "a manipulated flow: the vessel fills until it overflows. Seborg's "
      + "Guideline 1 requires such non-self-regulating variables to be "
      + "controlled. With the level loop removed, the engine stops the run.",
    derivation: [
      { step: "The engine announces it at the start of the run: the outflow "
          + "is a manipulated flow, so the level integrates the imbalance "
          + "(DynamicCSTR.cpp, the start-up line 'no self-regulation').",
        eq: String.raw`A_c\,\frac{\mathrm{d}h}{\mathrm{d}t} = v\,\bigl(F_\mathrm{in} - F_\mathrm{out}\bigr)` },
      { step: "Nothing in this equation returns h to a set value: only a "
          + "controller acting on F_out can. A vessel that fills past its "
          + "declared height stops the run with an error rather than being clamped, because the liquid "
          + "that would spill is in no stream (VariableVolumeHoldup.cpp)." },
    ],
    formula: String.raw`A_c\,\frac{\mathrm{d}h}{\mathrm{d}t} = v\,\bigl(F_\mathrm{in} - F_\mathrm{out}\bigr)`,
    where: [
      { sym: "A_c", means: "the vessel's cross-section", unit: "m2" },
      { sym: "h", means: "the liquid level", unit: "m" },
      { sym: "\\mathrm{d}h/\\mathrm{d}t", means: "the rate of change of the level", unit: "m/s" },
      { sym: "\\mathrm{d}h", means: "a small change of the level", unit: "m" },
      { sym: "\\mathrm{d}t", means: "a small interval of time", unit: "s" },
      { sym: "v", means: "the volume of one kmol of the liquid (a mean for the mixture), because the flows are in kmol/s; per mole it is a thousandth of this number",
        unit: "m3/kmol" },
      { sym: "F_\\mathrm{in}", means: "the molar feed rate", unit: "kmol/s" },
      { sym: "F_\\mathrm{out}", means: "the molar outflow", unit: "kmol/s" },
    ],
    note: "The same holds for a gas pressure with a fixed vent, or a "
      + "temperature with no heat leaving: the integrators are identified "
      + "first.",
  },
  {
    n: 3,
    title: "Steady-state gain matrix",
    body: "The array requires the {@steady-state|steady-state} effect of each valve on each "
      + "controlled variable: one valve is stepped, the others are held, the "
      + "run settles, and the change of the variable is divided by the step "
      + "(Seborg et al., Eq. 18-38). Three runs of the reactor, with the "
      + "level loop closed, give the 2x2 matrix.",
    derivation: [
      { step: `Run 1 is the base: jacket at ${BASE_TJ_K} K, feed at ${BASE_F_KMOL_S} `
          + `kmol/s. Run 2 raises the jacket by ${STEP_TJ_K} K. Run 3 raises the feed by `
          + `${STEP_F_KMOL_S} kmol/s (2 %). Each run is long enough to settle.` },
      { step: "Rows are the controlled variables (the temperature and the "
          + "product's mole fraction), columns the manipulated ones. The "
          + "engine's controlled variable x_2Butanol is that mole fraction "
          + "(DynamicCSTR.cpp, getCV) and the manipulated variable F_in "
          + "scales the feed (DynamicCSTR.cpp, setMV).",
        eq: String.raw`K_{ij} = \frac{\Delta y_i}{\Delta u_j}` },
    ],
    formula: String.raw`\begin{bmatrix}\Delta T\\ \Delta x\end{bmatrix}
      = \begin{bmatrix}K_{11} & K_{12}\\ K_{21} & K_{22}\end{bmatrix}
        \begin{bmatrix}\Delta T_J\\ \Delta F\end{bmatrix}`,
    where: [
      { sym: "K_{ij}", means: "the steady-state gain from valve j to variable i" },
      { sym: "K_{11}", means: "the steady-state gain from the first valve to the first variable" },
      { sym: "K_{12}", means: "the gain from the second valve to the first variable" },
      { sym: "K_{21}", means: "the gain from the first valve to the second variable" },
      { sym: "K_{22}", means: "the gain from the second valve to the second variable" },
      { sym: "\\Delta y_i", means: "the change in controlled variable i between "
          + "a step run and the base run" },
      { sym: "\\Delta u_j", means: "the step made in manipulated variable j" },
      { sym: "\\Delta T", means: "the change in the reactor temperature", unit: "K" },
      { sym: "\\Delta x", means: "the change in the product's mole fraction",
        unit: "-" },
      { sym: "\\Delta T_J", means: "the step in the jacket temperature", unit: "K" },
      { sym: "\\Delta F", means: "the step in the molar feed rate", unit: "kmol/s" },
    ],
    note: "The engine integrates the full dynamics to a fixed end time, so a "
      + "gain is a finite difference of end-of-run values. Gains change "
      + "with operating point and step size: the limits give the spread.",
  },
  {
    n: 4,
    title: "Relative gain array",
    defines: [
      { id: "relative-gain-array", name: "Relative gain array",
        terms: ["relative gain array", "relative gain", "relative gains", "RGA"] },
    ],
    body: "Bristol's array compares each gain with the gain the same pairing "
      + "has once the other loop is closed, and needs only the gain matrix. "
      + "Pairings are chosen with positive relative gains as close to one as "
      + "possible. A negative relative gain means that closing the other "
      + "loop reverses the sign of this one.",
    derivation: [
      { step: "The relative gain is a ratio of two gains: the open-loop one, "
          + "with the other valve fixed, over the closed-loop one, with the "
          + "other variable held at its set point (Seborg et al., Eq. 18-24).",
        eq: String.raw`\lambda_{11} = \frac{(\partial y_1/\partial u_1)_{u_2}}{(\partial y_1/\partial u_1)_{y_2}}` },
      { step: "For a 2x2, eliminating the second valve with the second "
          + "variable held gives the closed form (Eqs. 18-30 to 18-34).",
        eq: String.raw`\lambda_{11} = \frac{1}{1 - \dfrac{K_{12}K_{21}}{K_{11}K_{22}}}` },
      { step: "Each row and each column sums to one (Eq. 18-35), so a single "
          + "number fills the array." },
    ],
    formula: String.raw`\Lambda = \begin{bmatrix}\lambda & 1-\lambda\\ 1-\lambda & \lambda\end{bmatrix}`,
    where: [
      { sym: "\\Lambda", means: "the relative gain array, one row per controlled "
          + "variable and one column per valve" },
      { sym: "y_1", means: "the first controlled variable (the temperature)" },
      { sym: "y_2", means: "the second controlled variable (the product's mole fraction)" },
      { sym: "u_1", means: "the first manipulated variable (the jacket temperature)" },
      { sym: "u_2", means: "the second manipulated variable (the feed rate)" },
      { sym: "\\partial y_1/\\partial u_1", means: "the partial derivative of the first variable "
          + "with respect to the first valve, at the condition stated by its subscript" },
      { sym: "K_{ij}", means: "the steady-state gain from valve j to variable i" },
      { sym: "\\lambda_{11}", means: "the relative gain between y_1 and u_1" },
      { sym: "\\lambda", means: "\\(\\lambda_{11}\\), which also equals \\(\\lambda_{22}\\)" },
    ],
    note: "At 1 the loops do not interact; between 0 and 1 the other loop "
      + "stiffens this one; above 1 it weakens this one; below 0 it changes "
      + "the sign.",
  },
  {
    n: 5,
    title: "Closed-loop outcome of the two pairings",
    body: "The array gives each pairing a relative gain. The temperature on "
      + "the jacket with the composition on the feed rate comes out "
      + "positive; the swapped pairing comes out negative. The engine runs "
      + "both wirings with one recipe and the same set points.",
    derivation: [
      { step: `Both wirings keep the shipped level loop. Each other loop is given the `
          + `same recipe: a loop gain K Kp of ${LOOP_GAIN} and an integral time of ${TAU_I_S} s, `
          + "its sign following its measured gain. The engine's controller "
          + "acts on the error set point minus measurement "
          + "(PIDController.cpp, positional form)." },
      { step: "In the swapped wiring the feed-rate loop is driven to its "
          + "lower limit and remains there: while the output is clamped, the "
          + "integral stops (PIDController.cpp, conditional integration), "
          + "the other loop keeps moving the jacket, and the temperature does "
          + "not reach its set point." },
    ],
    formula: String.raw`u = u_0 + K_p\,e + K_i\int_0^t e\,\mathrm{d}t' - K_d\,\frac{\mathrm{d}y}{\mathrm{d}t},
      \qquad e = y_\mathrm{sp} - y`,
    where: [
      { sym: "u", means: "the controller output, clamped to its declared minimum and maximum" },
      { sym: "u_0", means: "the declared bias of the output" },
      { sym: "K_p", means: "the proportional gain, in output units per unit of error" },
      { sym: "K_i", means: "the integral gain, equal to K_p divided by the integral time" },
      { sym: "K_d", means: "the derivative gain, taken on the measurement (zero here)" },
      { sym: "e", means: "the error, set point minus measurement" },
      { sym: "y", means: "the measured variable" },
      { sym: "y_\\mathrm{sp}", means: "the set point of the measured variable" },
      { sym: "t'", means: "the integration variable of time", unit: "s" },
      { sym: "\\mathrm{d}t'", means: "a small interval of the integration variable", unit: "s" },
      { sym: "\\mathrm{d}y/\\mathrm{d}t", means: "the rate of change of the measurement" },
      { sym: "\\mathrm{d}t", means: "a small interval of time", unit: "s" },
    ],
    note: "The engine's controller is the positional form with K_i entered "
      + "directly (here K_i = K_p / tau_I), not the textbook's K_c(1 + 1/(tau_I s)). "
      + "The closed-loop gain is the open-loop gain divided by the relative gain.",
  },
  {
    n: 6,
    title: "Order of allocation of the valves",
    body: "The valves are allocated in the order inventory, throughput, "
      + "quality. The level takes the outflow valve. If the feed rate is "
      + "then fixed, the last valve holds one quality variable and the other "
      + "floats. The natural wiring made the composition loop set the feed.",
    derivation: [
      { step: "Inventory first is the Design Guide's first move and Seborg's "
          + "Guideline 1. A quality variable comes third (Guideline 3: a "
          + "direct measure of product quality). The middle step, who sets "
          + "the production rate, is the chapter's reading and not a cited "
          + "rule." },
      { step: "The count for this flowsheet is three valves against four "
          + "wishes (level, temperature, composition and a fixed feed). "
          + "Fixing the feed leaves two valves for three variables, so the "
          + "temperature floats while the composition is held; the engine "
          + "reports where it settles." },
    ],
    note: "In a plant, throughput is a business decision before it is a "
      + "loop; the count of valves does not decide it.",
  },
];

export const LOOP_PLACEMENT_LIMITS: readonly LessonLimit[] = [
  {
    id: "steady-state-only",
    title: "Steady-state character of the array",
    body: "The array uses only gains at settled values and carries no "
      + "information on speed. A pairing the array favours can still be slow, "
      + "and one it disfavours can work when one loop is much faster than "
      + "the other (Seborg et al., remark 1, p. 334). The runs of this "
      + "chapter apply equal tuning effort to both loops and show nothing more.",
  },
  {
    id: "one-point",
    title: "Operating point and step size",
    body: "The three runs measure the gains at one base point with small "
      + "steps. Steps five times larger move the relative gain from 1.9 to "
      + "about 2.0; steps of five times the size in the other direction move "
      + "it to about 1.8. The sign of the swapped pairing's gain is the same "
      + "over that range.",
  },
  {
    id: "toy-reactor",
    title: "Reactor model and tuning recipe",
    body: "The reaction is a first-order isomerisation chosen for simplicity "
      + "and not fitted to data. The PI recipe is an assumption, identical "
      + "for every pairing so that the pairing is the only difference. "
      + "Other loop gains did not rescue the swapped wiring in the trials "
      + "run, which are a few trials and not a proof.",
  },
  {
    id: "feed-as-valve",
    title: "Composition controlled by the feed rate",
    body: "The feed rate is used as a valve to form a square two-by-two "
      + "from this one vessel; the feed rate then becomes whatever the "
      + "quality requires. Plants usually fix the feed and hold quality with "
      + "a temperature or a ratio.",
  },
  {
    id: "two-by-two",
    title: "Two-by-two array with the level closed",
    body: "Seborg's treatment extends the array to larger systems, where "
      + "it is harder to read. The level loop is present in every run and "
      + "the gains are measured with it closed, which is itself the "
      + "inventory-first choice; the level is not an element of the array.",
  },
  {
    id: "middle-step-is-judgement",
    title: "Throughput as the middle step",
    body: "The first move has two sources and the last has a textbook "
      + "guideline. The middle move is a reading of how the sources combine "
      + "and is labelled so. The Theory Guide carries no section on pairing "
      + "or the array: the link goes to the dynamic reactor chapter, whose "
      + "control contract the runs use.",
  },
];

export const LOOP_PLACEMENT_QUIZ: readonly QuizQuestion[] = [
  {
    id: "valves-not-wishes", steps: [1],
    q: "A vessel has a feed valve, a product valve and a jacket valve. The "
      + "variables to hold are the level, the temperature, the composition "
      + "and a fixed product flow. What is the correct reading?",
    options: [
      "Four variables against three valves: one cannot be held independently",
      "Four variables are admissible: a loop requires only a measurement",
      "A second valve on the feed line makes four valves",
    ],
    correct: 0,
    feedback: "The control degrees of freedom are the independent valves. A "
      + "second valve on the same pipe sets nothing new, and a measurement "
      + "moves nothing. One variable has to be given up, and the choice of "
      + "which is the design.",
  },
  {
    id: "why-level-first", steps: [2],
    q: "The level loop is removed and the pairing of the other two is kept. "
      + "What does the engine do?",
    options: [
      "It runs on and the level drifts slightly",
      "It stops the run with an overflow message, because nothing holds the level",
      "It clamps the level at the top and continues",
    ],
    correct: 1,
    feedback: "The level integrates the flow imbalance, so with no loop on it "
      + "any imbalance grows until the vessel is full. The engine stops "
      + "instead of clamping, because spilled liquid would be in no stream. "
      + "The loop that holds the level is allocated first.",
    origins: ["engine"],
  },
  {
    id: "negative-lambda", steps: [4, 5],
    q: "A pairing has a negative relative gain. What is the correct conclusion?",
    options: [
      "The loop is slightly slower than usual",
      "Closing the other loop reverses this loop's gain, so the pairing is excluded",
      "The gains were measured with too large a step",
    ],
    correct: 1,
    feedback: "The closed-loop gain has the opposite sign to the open-loop "
      + "gain, so the two loops oppose each other. In the engine run the "
      + "swapped pairing drives the feed to its lower limit and does not "
      + "reach the temperature set point. The sign is the same at every step "
      + "size tried.",
    origins: ["engine"],
  },
  {
    id: "closed-gain", steps: [4, 5],
    q: "In the natural wiring the relative gain is about 1.9. What does it "
      + "state about the temperature loop once the composition loop is closed?",
    options: [
      "Its effective gain is about half what it was",
      "Its effective gain is about twice what it was",
      "Only the sign is informative",
    ],
    correct: 0,
    feedback: "The closed-loop gain is the open-loop gain divided by "
      + "lambda, so about 1/1.9: the loops interact and each is weaker with "
      + "the other closed. The pairing is admissible and not free, which is "
      + "why the recommendation asks for positive values close to one.",
    origins: ["engine"],
  },
];
