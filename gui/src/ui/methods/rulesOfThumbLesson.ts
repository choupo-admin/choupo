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
  The text of the chapter "Design heuristics" (tool rules-of-thumb; C535,
  docs/design/c535-handbook-chapter.md): the opening paragraph, one step per
  quantity or method, the problems and the limits.

  THE CHAPTER STATES THE METHOD OF USING A HEURISTIC, NOT ANY HEURISTIC.  The
  rules live in docs/designGuide.tex and nowhere else (bin/curate/
  check_rules_of_thumb.py holds the page to that); the arithmetic below uses
  dimensionless counts and cost ratios only, so nothing here is a rule that a
  reader could act on.  The engine computes nothing of this subject: the
  numbers of the examples are inputs of the example, marked as assumptions,
  and their arithmetic is marked as the chapter's own.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const RT_OPENING = "A design heuristic maps a stated class of problem to a choice of equipment, "
  + "configuration or size, on the strength of experience or of a simplified analysis, and states the range in "
  + "which it holds.  It replaces a search of the \\(N\\) alternatives of a design problem by a decision taken "
  + "before any simulation, and is a hypothesis about the answer: a simulation of the chosen case confirms or "
  + "refutes it.  This chapter treats the use of heuristics: how many alternatives a design problem carries, "
  + "when a screen by heuristic repays its cost, how a heuristic is compared with a run, and which decisions "
  + "belong to a standard instead.  The rules themselves are the chapters of the Process Design Heuristics "
  + "guide, which this chapter indexes; the figure is that index, with a filter, and every row opens the guide "
  + "at the chapter or section that states the rule.";

export const RT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Design heuristic",
    defines: [
      { id: "design-heuristic", name: "Design heuristic",
        terms: ["design heuristic", "design heuristics", "heuristic", "heuristics", "rule of thumb", "rules of thumb"] },
    ],
    body: "A heuristic has three parts: the class of problem to which it applies, the choice or range it "
      + "returns, and the reason for it.  The guide states each rule as a range with its reason, and "
      + "describes a rule as a starting bet that supplies most of an answer at a small part of the effort of a "
      + "full evaluation (the guide's own figure is 80 % of the answer for 20 % of the effort).  The figure "
      + "above lists the guide's chapters and sections; the rules stay in the guide, where each is "
      + "stated once.  The alternatives of a design problem multiply: if the design is a sequence of \\(m\\) "
      + "independent decisions and decision \\(j\\) offers \\(k_j\\) options, the number of complete designs "
      + "is their product.  Dependence between decisions removes some combinations and leaves the product as "
      + "an upper bound.",
    formula: String.raw`N = \prod_{j=1}^{m} k_j`,
    where: [
      { sym: "N", means: "number of complete designs (upper bound when decisions depend on one another)" },
      { sym: "m", means: "number of independent decisions in the design" },
      { sym: "j", means: "index of a decision, 1 to m" },
      { sym: "k_j", means: "number of options offered by decision j" },
    ],
    derivation: [
      { step: "Decision 1 offers its own number of options; each is combined with every option of decision 2, giving the product of the two numbers." },
      { step: "Each further decision multiplies the count by its own number of options, which gives the product over all m decisions.", eq: String.raw`N = \prod_{j=1}^{m} k_j` },
    ],
  },
  {
    n: 2,
    title: "Cost of screening by heuristic",
    body: "Evaluating every one of the \\(N\\) designs by simulation costs \\(c\\) each.  A heuristic screen "
      + "assigns each design a cost \\(s\\) (reading the rule and applying it to the design) and passes \\(n\\) "
      + "of the \\(N\\) designs to simulation.  The screen repays its cost when the total is smaller, which "
      + "requires \\(s/c\\) below \\(1 - n/N\\).  Because a rule costs minutes where a converged case costs "
      + "hours, the condition holds with wide margin for any screen that passes a small fraction of the designs; "
      + "the risk of a screen is that the best design is among the \\(N - n\\) discarded, a risk that the "
      + "cost relation leaves out of its accounting.  That risk is the reason the guide states ranges and reasons: the reason "
      + "lets a design that violates the rule's premise be recognized and passed to simulation.",
    formula: String.raw`C_0 = N\,c \qquad C_1 = N\,s + n\,c \qquad \frac{s}{c} < 1 - \frac{n}{N}`,
    where: [
      { sym: "C_0", means: "cost of simulating every design", unit: "cost units" },
      { sym: "C_1", means: "cost of the screen followed by simulation of the designs it passes", unit: "cost units" },
      { sym: "N", means: "number of designs, as in the preceding section" },
      { sym: "n", means: "number of designs the screen passes to simulation" },
      { sym: "c", means: "cost of one simulation", unit: "cost units" },
      { sym: "s", means: "cost of screening one design by the heuristic", unit: "cost units" },
    ],
    derivation: [
      { step: "The screen repays its cost when the second total is the smaller.", eq: String.raw`C_1 < C_0` },
      { step: "Substituting both totals.", eq: String.raw`N\,s + n\,c < N\,c` },
      { step: "Dividing by N c, which is positive, gives the condition on the cost ratio.", eq: String.raw`\frac{s}{c} < 1 - \frac{n}{N}` },
    ],
  },
  {
    n: 3,
    title: "Deviation of a heuristic from a run",
    body: "A heuristic returns a quantity \\(Q_h\\) (a ratio, a count of stages, a selection index) or a range "
      + "\\([Q_a, Q_b]\\).  A simulation of the chosen case returns \\(Q_s\\) for the same quantity under the "
      + "case's own thermodynamics, feed and pressure level.  The deviation \\(\\delta\\) is taken relative to the "
      + "simulated value, and the rule holds for the case when \\(Q_s\\) lies inside the stated range.  A "
      + "deviation is judged against the uncertainty of the quantity: a difference inside the spread that the guide itself states for the rule "
      + "confirms the rule, and a difference outside it names the premise to examine, usually a property of "
      + "the feed that the rule's reason depends on.  A shipped tutorial case supplies \\(Q_s\\); the guide "
      + "points each rule that maps onto one to its case.",
    formula: String.raw`\delta = \frac{Q_s - Q_h}{Q_s} \qquad Q_a \le Q_s \le Q_b`,
    where: [
      { sym: "\\delta", means: "relative deviation of the heuristic from the run", unit: "-" },
      { sym: "Q_s", means: "quantity returned by the simulation of the chosen case" },
      { sym: "Q_h", means: "quantity returned by the heuristic (center of its range)" },
      { sym: "Q_a", means: "lower end of the range the heuristic states" },
      { sym: "Q_b", means: "upper end of the range the heuristic states" },
    ],
  },
  {
    n: 4,
    title: "Decisions governed by a standard",
    body: "Pressure relief, fired equipment, toxic or flammable inventories, electrical area classification "
      + "and effluent limits are decided by the applicable code or standard and by review by a qualified "
      + "engineer.  A heuristic of the guide for these items fixes an {@order-of-magnitude|order of magnitude} for a conceptual "
      + "estimate (a first line of the cost, a first space allowance) and names the controlling standard; "
      + "a simulation that confirms the order of magnitude leaves the decision with the standard.  The "
      + "guide's opening disclaimer states the same division, and the chapters on relief, layout and effluent "
      + "repeat it where a number could touch safety or the environment.",
  },
  {
    n: 5,
    title: "Index of the guide",
    body: "The guide is one document, ordered from the inside of the process "
      + "outwards: process structure, the reactor, the separation train, heat exchange and integration, "
      + "machinery, fluid transport, storage and control, and the surroundings of the plant (relief, layout, "
      + "effluent, cost and materials of construction).  The figure draws that structure from a generated "
      + "index of the guide's chapter and section titles, with the label of each, so that every row "
      + "points to a destination the guide defines; the filter selects the rows whose title contains "
      + "the text entered.  The index lists titles and links only: each rule is stated once, in the guide, "
      + "because a second copy of a number that a student applies would drift from the original.  The guide "
      + "cites Turton, Seider and Sinnott and Towler as the rule-of-thumb appendices that it extends.",
  },
];

export const RT_QUIZ: readonly QuizQuestion[] = [
  {
    id: "starting-bet", steps: [1],
    q: "How is a rule of thumb of the Design Guide used?",
    options: [
      "As a verdict that replaces the simulation of the case",
      "As a number copied into the case ahead of reading the chapter that states it",
      "As a starting bet that supplies most of the answer cheaply, to be tested by a run",
      "As a rule that applies only to equipment that has been built",
    ],
    correct: 2,
    feedback: "The guide states each rule as a hypothesis, a starting bet that supplies most of an answer at "
      + "a small part of the effort of a full evaluation; a simulation of the chosen case confirms or refutes "
      + "it (Design heuristic).",
  },
  {
    id: "safety", steps: [4],
    q: "A rule of thumb exists for sizing a pressure-relief device.  Is it sufficient to follow it?",
    options: [
      "Yes, when the rule comes from a reputable guide",
      "Yes, if a simulation of the case confirms the result",
      "Only for toxic inventories, and for flammable ones as well when the pressure is low",
      "No: pressure relief is decided by the applicable standard and competent review",
    ],
    correct: 3,
    feedback: "Pressure relief, fired equipment, toxic or flammable inventories, area classification and "
      + "effluent limits belong to the controlling standard and to review by a qualified engineer; a "
      + "heuristic fixes at most an order of magnitude for a conceptual estimate (Decisions governed by a standard).",
  },
  {
    id: "falsify", steps: [3],
    q: "A heuristic returns a range for a quantity.  What confirms the rule for a given case?",
    options: [
      "The range appears in several textbooks",
      "The simulated value of the case lies inside the stated range",
      "The range is stated to many significant figures",
      "The rule has been applied to the case and the result has been left unchecked",
    ],
    correct: 1,
    feedback: "A rule holds for a case when the simulated quantity lies inside the range the rule states; "
      + "a value outside it names the premise to examine (Deviation of a heuristic from a run).",
  },
  {
    id: "single-home", steps: [5],
    q: "Why does the index list chapter titles and open the guide, instead of showing the rules?",
    options: [
      "The rules are too long to fit in the chapter",
      "The filter selects rules by the case that is open",
      "The rules are withheld from the application",
      "A second copy of the numbers could drift from the guide, and a student applies them",
    ],
    correct: 3,
    feedback: "Each rule is stated once, in the guide; the index is generated from the guide's own titles and "
      + "labels, so a row opens a destination that exists and a copy of a number would drift from it "
      + "(Index of the guide).",
  },
  {
    id: "count-designs", steps: [1],
    q: "A design has five independent decisions with 3, 2, 4, 3 and 2 options.  How many complete designs "
      + "does the problem carry?",
    options: ["14", "72", "144", "288"],
    correct: 2,
    feedback: "The count is the product of the options, N = 3 x 2 x 4 x 3 x 2 = 144; the sum, 14, counts "
      + "options, and designs are combinations of them (Design heuristic).",
  },
  {
    id: "break-even", steps: [2],
    q: "A design problem carries 144 designs, and a heuristic screen passes 9 of them to simulation.  What is "
      + "the indifference threshold, the supremum of the ratios s/c of the cost of screening one design to the cost of simulating one for which "
      + "the screen strictly saves cost?",
    options: ["0.0625", "0.9375", "0.1111", "0.8889"],
    correct: 1,
    feedback: "The condition is s/c < 1 - n/N = 1 - 9/144 = 0.9375: a screen saves cost for every "
      + "ratio below 0.9375 (equal costs give no saving), and in practice the ratio is far smaller, so the cost seldom decides the matter "
      + "(Cost of screening by heuristic).",
  },
  {
    id: "deviation", steps: [3],
    q: "A heuristic states the range 1.5 to 3.0 for a dimensionless quantity, centered on 2.25.  A simulation "
      + "of the case returns 2.7.  What is the relative deviation of the center from the run, and does the "
      + "run lie inside the range?",
    options: [
      "0.167, and the run lies inside the range",
      "0.167, and the run lies outside the range",
      "0.200, and the run lies inside the range",
      "0.200, and the run lies outside the range",
    ],
    correct: 0,
    feedback: "The deviation is (2.7 - 2.25)/2.7 = 0.167; 2.7 lies between 1.5 and 3.0, so the rule holds "
      + "for the case, and the deviation of the center is smaller than the half-width of the range, "
      + "0.75/2.7 = 0.28 (Deviation of a heuristic from a run).",
  },
];

export const RT_LIMITS: readonly LessonLimit[] = [
  {
    id: "approximate-rules",
    title: "Approximate character of a heuristic",
    body: "A heuristic is stated as a range for conceptual design and for teaching.  Its validity is the "
      + "premise of its reason; a case outside the premise (a feed with an {@azeotrope|azeotrope}, a pressure level beyond "
      + "the rule's) is passed to simulation.  The guide's opening disclaimer states that values are unvalidated "
      + "for any specific service.",
  },
  {
    id: "standards",
    title: "Standards and review",
    body: "Pressure relief, fired equipment, toxic or flammable inventories, area classification and effluent "
      + "limits follow the applicable standard and competent review.  The guide names the controlling "
      + "standard wherever a number could touch safety.",
  },
  {
    id: "index-coverage",
    title: "Index of titles",
    body: "The index lists the guide's chapter and section titles and links; it carries titles only and "
      + "performs a count and a filter.  The arithmetic of the examples uses counts and cost ratios of the "
      + "examples' own, marked as assumptions, and the engine computes nothing of this subject.  The rows "
      + "load from the index that ships beside the guide; a failed load is reported in the chapter.",
  },
];
