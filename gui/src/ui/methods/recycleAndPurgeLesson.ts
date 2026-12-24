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
  The chapter "Recycle and purge", as DATA (tool id `recycle-and-purge`, the
  first chapter of the node `recycle-purge-bypass` of the branch "Process
  formulation and balances"; BACKLOG C747,
  docs/reviews/2026-12-20-c747-empty-subnodes.md).

  THE TASK, in one sentence: draw two boundaries on a flowsheet with a stream
  that returns, read on the golden rows of two shipped cases what each
  boundary says (the reactor sees more than the plant is fed; the conversion
  per pass is lower than the overall one; an inert leaves only where a purge
  lets it), and state the bypass as the same splitter joined downstream.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  The facts module reads the
  golden rows and the feed files; the page's own arithmetic is marked.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const RECYCLE_OPENING = "A reactor seldom converts all of its feed in one pass, and a separator seldom "
  + "returns a pure stream.  What is left is sent back: a splitter takes part of a stream and a mixer joins it to "
  + "the fresh feed.  The flowsheet then has a loop, and one balance is replaced by two.  The balance around the "
  + "whole plant sees only the fresh feed and the products; the balance around the mixer sees the stream that "
  + "returns as well.  Three questions are answered by choosing between the two boundaries: how much the reactor "
  + "is really fed, how much of the fresh reactant the plant converts, and where a species that reacts with "
  + "nothing leaves.  Two shipped cases carry the numbers: an esterification loop with a liquid recycle, and an "
  + "ammonia synthesis loop with argon in its make-up and a purge.";

export const RECYCLE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Two boundaries around one loop",
    defines: [
      { id: "recycle-ratio", name: "Recycle ratio", terms: ["recycle ratio", "recycle ratios"] },
    ],
    body: "Draw the outer boundary around the whole flowsheet: the recycle stream lies inside it and crosses "
      + "it nowhere, so the overall balance holds between the fresh feed and the products alone.  Draw the "
      + "inner boundary around the mixer: the recycle crosses it, and the stream that reaches the reactor is "
      + "the sum of the two.  The figure draws both boundaries, and the bands that a boundary cuts are the terms of its balance.  The recycle ratio is the flow of the recycle stream over the flow of the fresh "
      + "feed; it says how much larger than the plant's feed the equipment inside the loop must be.  In the "
      + "esterification case the reaction keeps the number of moles, so both balances can be read in moles.",
    formula: String.raw`F_\mathrm{mix} = F_\mathrm{fresh} + F_R, \qquad R = \frac{F_R}{F_\mathrm{fresh}}`,
    where: [
      { sym: "F_\\mathrm{fresh}", means: "Molar flow of the fresh feed, the only inlet of the outer boundary.", unit: "kmol/h" },
      { sym: "F_R", means: "Molar flow of the recycle stream.", unit: "kmol/h" },
      { sym: "F_\\mathrm{mix}", means: "Molar flow that leaves the mixer and enters the reactor.", unit: "kmol/h" },
      { sym: "R", means: "Recycle ratio.", unit: "-" },
    ],
    leadsTo: {
      tool: "process-formulation",
      toolLabel: "Process formulation",
      stepTitle: "Boundary and streams",
      body: "The chapter on process formulation draws one {@system-boundary|boundary} around one tank; this one draws two around a loop.",
    },
  },
  {
    n: 2,
    title: "Conversion per pass and overall conversion",
    defines: [
      { id: "single-pass-conversion", name: "Single-pass conversion",
        terms: ["single-pass conversion", "conversion per pass", "per-pass conversion"] },
      { id: "overall-conversion", name: "Overall conversion", terms: ["overall conversion", "overall conversions"] },
    ],
    body: "The same {@extent-of-reaction|extent of reaction} is divided by two different feeds.  The single-pass "
      + "conversion, or conversion per pass, divides the {@limiting-reactant|limiting reactant} consumed by the reactant that enters the "
      + "reactor, fresh and recycled together: it is what the reactor does.  The overall conversion divides "
      + "the same consumption by the reactant of the fresh feed only: it is what the plant does.  The reactor "
      + "is fed more than the plant, so the overall conversion is the larger of the two, and the gap is the "
      + "reactant that the loop brings back.  In the figure the same reacted length is set against the two feeds.  A separation that returned every mole of unconverted reactant "
      + "would bring the overall conversion to one at any conversion per pass.  The chapter on {@operating-window|operating windows} shows why some routes keep the conversion per pass low.",
    formula: String.raw`X_\mathrm{pass} = \frac{\xi}{n_{A,\mathrm{fresh}} + n_{A,R}}, \qquad X_\mathrm{overall} = \frac{\xi}{n_{A,\mathrm{fresh}}}`,
    where: [
      { sym: "\\xi", means: "Extent of reaction, counted on a reactant consumed mole for mole.", unit: "kmol/h" },
      { sym: "n_{A,\\mathrm{fresh}}", means: "Flow of the limiting reactant in the fresh feed.", unit: "kmol/h" },
      { sym: "n_{A,R}", means: "Flow of the limiting reactant in the recycle stream.", unit: "kmol/h" },
      { sym: "X_\\mathrm{pass}", means: "Single-pass conversion of the limiting reactant.", unit: "-" },
      { sym: "X_\\mathrm{overall}", means: "Overall conversion of the limiting reactant.", unit: "-" },
    ],
    leadsTo: {
      tool: "reactor-balances",
      toolLabel: "Reactor balances",
      stepTitle: "Stoichiometry, extent of reaction and conversion",
      body: "The chapter on reactor balances defines the extent and the {@conversion|fractional conversion} on one reactor; this one reads them on two boundaries.",
    },
  },
  {
    n: 3,
    title: "An inert leaves only by the purge",
    defines: [
      { id: "purge-fraction", name: "Purge fraction", terms: ["purge fraction", "purge fractions"] },
    ],
    body: "A species that reacts with nothing and stays in the recycled phase has one balance at {@steady-state|steady state}: "
      + "what enters with the make-up leaves the plant, or its amount in the loop grows without limit.  A "
      + "purge is a splitter on the recycled gas whose smaller outlet leaves the plant; the purge fraction is "
      + "the share of the split stream that goes to it.  The inert rises in the loop until the purge, small "
      + "as it is, carries out what the make-up brings in, so the loop runs at an inert fraction many times "
      + "that of the make-up.  The bound below is the balance with the purge as the only exit; the product "
      + "and the let-down gas carry a little argon too, so the fraction in the plant sits under it.  A larger "
      + "purge fraction lowers the inert level and throws away more reactant with it; the figure runs the same "
      + "loop at three fractions, with the argon drawn apart.",
    formula: String.raw`n_{I,\mathrm{in}} = \sum_{\mathrm{exits}} n_{I,k}, \qquad y_{I,P} \le \frac{n_{I,\mathrm{in}}}{F_P}`,
    where: [
      { sym: "n_{I,\\mathrm{in}}", means: "Flow of the inert in the make-up.", unit: "kmol/h" },
      { sym: "n_{I,k}", means: "Flow of the inert in exit stream k of the outer boundary.", unit: "kmol/h" },
      { sym: "F_P", means: "Molar flow of the purge.", unit: "kmol/h" },
      { sym: "y_{I,P}", means: "Mole fraction of the inert in the purge, equal to that of the recycled gas.", unit: "mol/mol" },
    ],
    leadsTo: {
      tool: "limiting-reactant",
      toolLabel: "Limiting reactant",
      stepTitle: "Reactor-inlet ratio of a loop with a purge",
      body: "The chapter on the limiting reactant reads the same purge as the exit of a reactant fed in excess.",
    },
  },
  {
    n: 4,
    title: "Moles are counted where they are conserved",
    body: "The ammonia reaction makes two moles from four.  Around the outer boundary the moles that leave are "
      + "fewer than the moles of make-up, and the difference is exactly the contraction inside the converter: "
      + "a balance in total moles carries a generation term whenever a reaction changes the number of moles.  "
      + "Mass and every element close with no such term, which is why the engine reports those closures for "
      + "every run and why a loop balance done by hand is written per element or per component with the "
      + "extent.  The table sets the two differences side by side.",
    formula: String.raw`F_\mathrm{makeup} - \sum_{\mathrm{exits}} F_k = N_\mathrm{in} - N_\mathrm{out}`,
    where: [
      { sym: "F_\\mathrm{makeup}", means: "Molar flow of the make-up.", unit: "kmol/h" },
      { sym: "F_k", means: "Molar flow of exit stream k: product, purge and let-down gas.", unit: "kmol/h" },
      { sym: "N_\\mathrm{in}", means: "Molar flow into the converter.", unit: "kmol/h" },
      { sym: "N_\\mathrm{out}", means: "Molar flow out of the converter.", unit: "kmol/h" },
    ],
  },
  {
    n: 5,
    title: "Bypass: the same splitter, joined downstream",
    body: "A bypass uses the two units of a recycle in the other order.  The splitter comes first and sends "
      + "part of a stream around a unit; the mixer joins it to the treated stream after the unit.  The loop "
      + "is open: every unit has its inlet known when its turn comes, and the flowsheet is solved in one pass.  "
      + "The balance of the final mixer fixes the share that goes around, from the composition wanted in the "
      + "mixture.  A bypass is how a unit that treats more deeply than the product needs is made smaller.  "
      + "The relation below is the page's statement of that mixer balance; both shipped cases of this "
      + "chapter are loops, and their numbers belong to Steps 1 to 4.",
    formula: String.raw`b = \frac{x_\mathrm{target} - x_\mathrm{treated}}{x_\mathrm{feed} - x_\mathrm{treated}}`,
    where: [
      { sym: "b", means: "Share of the feed that goes around the unit.", unit: "-" },
      { sym: "x_\\mathrm{feed}", means: "Mole fraction of the key component in the feed and in the bypass.", unit: "mol/mol" },
      { sym: "x_\\mathrm{treated}", means: "Mole fraction of the key component leaving the unit.", unit: "mol/mol" },
      { sym: "x_\\mathrm{target}", means: "Mole fraction wanted after the final mixer.", unit: "mol/mol" },
    ],
    leadsTo: {
      tool: "tear-streams",
      toolLabel: "Tear streams",
      stepTitle: "Tear stream and the fixed-point problem",
      body: "A recycle closes a cycle that the solver must cut and iterate; the chapter on {@tear-stream|tear streams} shows how the cut is chosen.",
    },
  },
];

export const RECYCLE_LIMITS: readonly LessonLimit[] = [
  { id: "golden", title: "Recorded runs", body: "Every engine number of the tables is a stored result of its case, and the figure of Step 3 adds recorded runs of the ammonia loop at two other purge fractions; the page runs neither case.  The cases open in the simulator with every stream's composition." },
  { id: "flows-only", title: "Flows and converter fractions", body: "The stored results carry the flow and the temperature of every stream and the mole fractions at the converter.  The figure of Step 3 takes the argon of the recycle and of the purge from its recorded runs; the table shows the bound that the make-up and the purge flow give, and the Streams tab of the case holds every stream." },
  { id: "fresh-feed-input", title: "The feed compositions are inputs", body: "The ethanol of the fresh feed and the argon of the make-up are read from the stream files of the cases; they are specifications, marked as such." },
  { id: "bypass-page", title: "The bypass is a balance of the page", body: "Step 5 is the mixer balance written out; its relation holds for a component that the bypassed unit only removes or dilutes." },
  { id: "tear-tolerance", title: "A loop closes to the tolerance of its iteration", body: "The recycle stream is the converged guess of an iteration.  The {@residual|residuals} of Example 1 are what the solver left when it stopped, small against the flows and larger than rounding." },
  { id: "steady", title: "Both cases are at the end of their history", body: "An inert builds up in a loop over many residence times before the purge balances it; both cases are the steady state at the end of that history." },
];

export const RECYCLE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "which-boundary", steps: [1],
    q: "Which boundary gives the flow that the reactor of a recycle loop must be sized for?",
    options: ["The boundary around the whole plant", "The boundary around the mixer ahead of the reactor", "The boundary around the splitter", "Either: the two give the same flow"],
    correct: 1,
    feedback: "The recycle stream is inside the overall boundary and crosses the mixer's.  The mixer balance adds it to the fresh feed, and that sum is what the reactor receives.",
  },
  {
    id: "pass-or-overall", steps: [2],
    q: "In a loop that returns unconverted reactant, how does the overall conversion compare with the conversion per pass?",
    options: ["It is lower", "It is equal", "It is higher", "It depends on the reactor volume only"],
    correct: 2,
    feedback: "Both divide the same extent.  The overall conversion divides it by the reactant of the fresh feed, the conversion per pass by the fresh and the recycled reactant together, a larger number.",
  },
  {
    id: "perfect-separation", steps: [2],
    q: "A reactor converts 25 per cent of its limiting reactant per pass, and the separation returns all the unconverted reactant.  How large is the reactant flow into the reactor, relative to the fresh reactant?",
    options: ["1.25 times", "2 times", "4 times", "25 times"],
    correct: 2,
    feedback: "At steady state the reactor must consume exactly the fresh reactant, so 0.25 of its inlet equals the fresh flow: the inlet is 4 times the fresh flow and the recycle ratio of the reactant is 3.",
  },
  {
    id: "inert-level", steps: [3],
    q: "A make-up carries 1 mol per cent of an inert, and the purge is the inert's only exit.  The purge flow is 5 per cent of the make-up flow.  What is the inert fraction of the purged gas at steady state?",
    options: ["1 per cent", "5 per cent", "20 per cent", "95 per cent"],
    correct: 2,
    feedback: "Inert in equals inert out: 0.01 of the make-up equals the purge flow, 0.05 of the make-up, times its inert fraction.  The fraction is 0.01/0.05 = 0.20, twenty times that of the make-up.",
  },
  {
    id: "moles", steps: [4],
    q: "Around a synthesis loop whose reaction makes two moles from four, the total moles leaving are fewer than the moles fed.  What does this say about the run?",
    options: ["The mass balance has failed", "The recycle has not converged", "Nothing is wrong: total moles carry a generation term, mass and elements close", "The purge is too large"],
    correct: 2,
    feedback: "A reaction that changes the number of moles makes total moles a balance with a generation term.  The check of a run is the closure of mass and of each element.",
  },
  {
    id: "bypass-share", steps: [5],
    q: "A unit lowers a contaminant from 100 ppm to 10 ppm, and the product may hold 28 ppm.  What share of the feed can go around the unit?",
    options: ["10 per cent", "20 per cent", "28 per cent", "72 per cent"],
    correct: 1,
    feedback: "The mixer balance gives b = (28 - 10)/(100 - 10) = 0.20: a fifth of the feed bypasses the unit, which is then a fifth smaller.",
  },
];
