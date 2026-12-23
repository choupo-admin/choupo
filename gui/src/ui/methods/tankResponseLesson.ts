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
  The chapter "The tank in time", as DATA (tool id `tank-response`, the entry
  chapter of the branch "Dynamics, instrumentation and control"; BACKLOG C775,
  external review 2026-12-18 section 5).

  THE TASK, in one sentence: take the steady tank of "Process formulation",
  keep its accumulation term, and read what it does when one input steps: a
  ramp of volume when the outlet flow is imposed, a first-order lag of a
  tracer at constant volume, the same lag as a point of the Bode diagram, and
  the difference between a tank that integrates and one that self-regulates.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Four live runs (the facts
  module names them) carry every number; the page's own arithmetic is marked.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const TANK_OPENING = "The tank of \"Process formulation\" has one inlet balance and no accumulation: what enters leaves.  "
  + "Keep the accumulation term and the same tank has a history.  A step in a feed does not appear at the outlet at once; "
  + "what it does depends on one choice, how the outlet flow is set.  If a pump imposes the outlet flow, the volume "
  + "integrates the difference of the flows and rises as a ramp without limit.  If the volume is constant and the tank "
  + "is well mixed, a tracer follows a first-order lag with the residence time \\(\\tau = V/Q\\) as its lag, and the same experiment "
  + "repeated with a sinusoidal feed is one point of a Bode diagram.  If the outflow depends on the level, the tank "
  + "regulates itself and the level settles.  The engine integrates the four experiments; the page reads them.";

export const TANK_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Accumulation: the outlet flow is imposed",
    body: "Keep the term the steady balance threw away.  The moles in the tank change at the rate at which the "
      + "inlet brings them less the rate at which the outlet takes them.  When a pump fixes the outlet flow (the engine's "
      + "`mode flow`), a step in the inlet flow changes the difference once and for all, and the moles held "
      + "grow as a straight line whose slope is that difference; the figure sets the shaded gap of the two flows above the line of the moles it adds.  The volume follows the moles; it is a ramp only "
      + "as long as the molar volume of the contents does not drift, and here it does, because the extra feed is "
      + "richer in ethanol than the tank: the page says so where it shows the level.",
    formula: String.raw`\frac{\mathrm{d}n}{\mathrm{d}t} = F_\mathrm{in} - F_\mathrm{out}`,
    where: [
      { sym: "n", means: "Moles held in the tank.", unit: "kmol" },
      { sym: "t", means: "Time.", unit: "s" },
      { sym: "F_\\mathrm{in}", means: "Molar flow into the tank.", unit: "kmol/s" },
      { sym: "F_\\mathrm{out}", means: "Molar flow out of the tank, set by the pump.", unit: "kmol/s" },
    ],
    leadsTo: {
      tool: "process-formulation",
      toolLabel: "Process formulation",
      stepTitle: "Balances at steady state",
      body: "The chapter on process formulation sets this term to zero and calls the result {@steady-state|steady state}; this one keeps it.",
    },
  },
  {
    n: 2,
    title: "A tracer at constant volume: the first-order lag",
    defines: [
      { id: "time-constant", name: "Time constant",
        terms: ["time constant", "time constants"] },
    ],
    body: "Now hold the volume and the throughput constant and change one thing, the composition of the feed.  "
      + "A well-mixed tank has the composition of its outlet everywhere, so the balance on the tracer has one "
      + "unknown and the answer is a first-order lag.  The tracer fraction in the tank approaches the fraction "
      + "in the feed along an exponential, and the time constant is the residence time \\(\\tau\\), the moles held "
      + "over the molar throughput.  After one \\(\\tau\\) the tank has covered \\(1 - e^{-1}\\) of the way, 63.2 per cent; "
      + "after five, 99.3 per cent.  The two tangents of the figure give \\(\\tau\\) from the curve alone.  The run substitutes the tracer for the carrier so that the throughput never moves.",
    formula: String.raw`\tau\,\frac{\mathrm{d}x}{\mathrm{d}t} = x_\mathrm{in} - x, \qquad \tau = \frac{N}{F}`,
    where: [
      { sym: "x", means: "Tracer mole fraction in the tank, equal to that of the outlet.", unit: "mol/mol" },
      { sym: "x_\\mathrm{in}", means: "Tracer mole fraction of the feed.", unit: "mol/mol" },
      { sym: "\\tau", means: "Residence time, the time constant of the lag.", unit: "s" },
      { sym: "N", means: "Moles held, constant.", unit: "kmol" },
      { sym: "F", means: "Molar throughput, constant.", unit: "kmol/s" },
    ],
  },
  {
    n: 3,
    title: "The same experiment in frequency",
    body: "Drive the tracer feed with a sinusoid instead of a step.  A linear system answers with a sinusoid "
      + "of the same frequency, with a smaller amplitude and a delay.  For the lag of Step 2 the transfer "
      + "function is \\(1/(1+\\tau s)\\), its amplitude ratio at \\(\\omega\\tau = 1\\) is \\(1/\\sqrt{2}\\) and its phase "
      + "is \\(-45^\\circ\\).  The chapter on the Bode diagram derives the {@first-order-frequency-response|frequency response of a first-order lag} and measures exactly this point on the engine: the run "
      + "below is the one that tool draws at \\(\\omega\\tau = 1\\).  Its phase is a little more negative than "
      + "\\(-45^\\circ\\), by \\(0.18^\\circ\\), because the engine holds the drive constant across each step: "
      + "the measurement carries half a step of delay, not the tank.  The step and the sinusoid are two views "
      + "of one {@time-constant|time constant}.",
    formula: String.raw`G(s) = \frac{1}{1+\tau s}, \qquad |G| = \frac{1}{\sqrt{1+(\omega\tau)^2}}, \qquad \varphi = -\arctan(\omega\tau)`,
    where: [
      { sym: "G", means: "Transfer function from the tracer fed to the tracer in the tank.", unit: "-" },
      { sym: "s", means: "Laplace variable.", unit: "1/s" },
      { sym: "\\omega", means: "Angular frequency of the sinusoidal feed.", unit: "rad/s" },
      { sym: "\\varphi", means: "Phase of the outlet against the feed; negative is a lag.", unit: "rad" },
    ],
    leadsTo: {
      tool: "bode",
      toolLabel: "Frequency response",
      stepTitle: "The first-order lag of a stirred tank",
      body: "The Bode chapter measures the same lag at a sweep of frequencies and explains the half-step delay of the zero-order hold; this chapter reads one point.",
    },
  },
  {
    n: 4,
    title: "Integrator or self-regulating: the outlet law decides",
    body: "Run Step 1 again with the outlet through a valve instead of a pump.  The pressure at the valve "
      + "grows with the level, so the outflow grows with the level, and the level rises only until the outflow "
      + "again equals the inflow: the tank settles.  In the figure the gap of the valve closes and the gap of the pump stays open.  Near that point the tank behaves as a first-order lag in "
      + "the level, with a finite gain; with the pump it behaves as an integrator, with no limit and no {@steady-state|steady "
      + "state} after a step.  This is why a level held by a pump needs a controller and why the chapter on loop "
      + "placement treats it first.  In a Bode diagram the two differ by the phase at low frequency: a lag tends to "
      + "zero degrees, an integrator stays at \\(-90^\\circ\\).  The engine measures no integrator's Bode point, so that last "
      + "statement is the page's, not the engine's.",
    formula: String.raw`A\,\frac{\mathrm{d}h}{\mathrm{d}t} = Q_\mathrm{in} - Q_\mathrm{out}(h)`,
    where: [
      { sym: "A", means: "Cross-section of the tank.", unit: "m2" },
      { sym: "h", means: "Liquid level.", unit: "m" },
      { sym: "Q_\\mathrm{in}", means: "Volumetric flow in.", unit: "m3/s" },
      { sym: "Q_\\mathrm{out}(h)", means: "Volumetric flow out: a constant for a pump, increasing with \\(h\\) for a valve.", unit: "m3/s" },
    ],
    leadsTo: {
      tool: "loop-placement",
      toolLabel: "Loop placement",
      stepTitle: "Level as an integrating variable",
      body: "The level of a tank with a pump is the first loop of a plant; the chapter on loop placement shows it closed.",
    },
  },
];

export const TANK_LIMITS: readonly LessonLimit[] = [
  { id: "ideal", title: "The liquid is ideal and isothermal", body: "Ethanol and water mix here with no heat of mixing and the temperature stays at the inlet's; a real tank of this pair warms a little." },
  { id: "perfect-mixing", title: "Perfect mixing", body: "The tracer law assumes the whole tank has the composition of its outlet.  A real tank has a mixing time of its own, added to the lag." },
  { id: "linear", title: "Linear, at one operating point", body: "The {@frequency-response|frequency response} is read on a tank that is linear in its tracer.  The valve of Step 4 is not linear in the level (it follows a square root), so the lag is a local description." },
  { id: "page-integrator", title: "The integrator's Bode point is not measured", body: "The engine measured the lag's point; the \\(-90^\\circ\\) of the integrator is the page's statement about the pump case." },
  { id: "one-inlet", title: "One inlet", body: "The two feeds of the steady tank are summed into one inlet, because the engine's mixer is not a dynamic unit; the step is on the ethanol component." },
];

/** problem data used by the quiz-independent arithmetic of the page */
export const TANK_QUIZ: readonly QuizQuestion[] = [
  {
    id: "imposed-ramp", steps: [1],
    q: "With the outlet flow imposed by a pump and the inlet flow stepped up, how do the moles held in the tank change?",
    options: ["They settle at a new constant value", "They rise as a straight line whose slope is the flow imbalance", "They rise exponentially to a limit", "They do not change until the outlet is adjusted"],
    correct: 1,
    feedback: "With the outlet fixed, the difference F_in minus F_out is constant after the step, so the moles integrate it: a ramp with that slope.  Nothing in the tank brings the difference back to zero.",
  },
  {
    id: "one-tau", steps: [2],
    q: "A well-mixed tank at constant volume has a time constant of 240 s.  How much of a step in its tracer feed has the tank covered after 240 s?",
    options: ["37 per cent", "50 per cent", "63 per cent", "100 per cent"],
    correct: 2,
    feedback: "The lag covers one minus exp(-t/tau) of the step: 1 - e^-1 = 0.632 at t = tau, which is the 63 per cent the run shows.",
  },
  {
    id: "bode-point", steps: [3],
    q: "What are the amplitude ratio and the phase of a first-order lag driven at omega tau = 1?",
    options: ["1 and 0 degrees", "0.707 and -45 degrees", "0.5 and -90 degrees", "0.707 and -90 degrees"],
    correct: 1,
    feedback: "G = 1/(1 + j) has modulus 1/sqrt(2) = 0.707 and phase minus arctan(1) = -45 degrees.  The engine's own measurement differs from -45 by half a step of delay, 0.18 degrees.",
  },
  {
    id: "self-regulation", steps: [4],
    q: "The inlet of a tank steps up.  Which outlet makes the level settle by itself?",
    options: ["A pump holding a fixed flow", "A valve whose flow grows with the level", "Neither: a level always integrates", "Both, but the pump is slower"],
    correct: 1,
    feedback: "A valve passes more as the level rises, so the level climbs only until the outflow equals the inflow.  A pump with a fixed flow lets the difference accumulate for ever.",
  },
];
