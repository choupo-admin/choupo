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
  calculatedToBoughtLesson -- the chapter "From the calculated to the bought:
  margin, stock and rating" as DATA (C503; a handbook chapter since C535,
  docs/design/c535-handbook-chapter.md).  Pinned by tests/calculatedToBought.test.ts.

  One step per quantity or method: the three areas of an exchanger, the stock
  lengths and shells, the margin against a named uncertainty and its cost, the
  next nominal size of a pipe, the driver's rating and frame.  The relations are
  derived in the steps (a few lines each); the numbers are the engine's runs
  and no engine number is typed in this file.

  SOURCES.  The algebra is elementary and derived in the steps.  The engine's
  shell-and-tube design is src/postProcessing/sizing/ShellTubeHX.cpp (the
  design-sheet basis names Kern, the Sinnott bundle diameter and the
  Bowman-Mueller-Nagle correction F).  The velocity window of a liquid
  discharge line is the case's declared one, which the case attributes to
  Towler and Sinnott 2008, section 5.6, p. 265.  The driver margin of 1.10 is
  the engine's declared assumption, which its source note attributes to API
  practice as read in Brown 2005, p. 307; the chapter quotes that note from
  the run's log.  No entry of lessonReferences.json exists for this chapter.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's first paragraph: its summary. */
export const CB_OPENING = "A calculation of equipment ends on a minimum: the heat-transfer area of the smallest bundle "
  + "that delivers the duty, the smallest bore that keeps a velocity under its ceiling, the power the machine "
  + "needs at its shaft.  A purchase ends on a size that exists.  Between the two stand a margin, a fraction "
  + "added on purpose for an uncertainty that can be named, and the stock, the discrete list of tube lengths, "
  + "shell diameters, nominal pipe sizes and motor frames from which an item is bought.  The bought size is the "
  + "next one in the stock at or above the required one, so the surplus over the calculated size is the margin "
  + "plus the rounding.  The condenser of a distillation column is designed by the engine with a stated margin "
  + "and a stock list and the three areas, calculated, required and bought, are printed side by side; the "
  + "cost follows the bought area.  A line list and a compressor sizing give the same step for a pipe and a driver.";

export const CB_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Calculated, required and bought area",
    body: "The area of a heat exchanger follows from the rate equation of a bundle with a {@log-mean-difference|log-mean temperature difference} \\(\\Delta T_{\\mathrm{lm}}\\) "
      + "corrected by the factor \\(F\\) for the flow arrangement.  The area that just delivers the duty is the calculated area \\(A_{\\mathrm{calc}}\\): "
      + "a minimum specification, since nothing on sale has exactly that area.  A margin \\(m\\), a fraction of the duty or area added for an "
      + "uncertainty, gives the required area \\(A_{\\mathrm{req}}\\).  The bought area \\(A_{\\mathrm{bought}}\\) is that of the smallest bundle that can "
      + "be built from whole tubes of a stock length and delivers the required duty; the cost is priced on it.  The surplus "
      + "\\(A_{\\mathrm{bought}}/A_{\\mathrm{calc}}-1\\) is therefore the margin plus a rounding surplus that nobody chose.",
    formula: String.raw`\begin{gathered}A_{\mathrm{calc}} = \frac{|Q|}{U\,F\,\Delta T_{\mathrm{lm}}}\\ A_{\mathrm{req}} = (1+m)\,A_{\mathrm{calc}}\\ A_{\mathrm{bought}} = \pi\,d_{\mathrm{o}}\,L\,N,\quad U\,F\,\Delta T_{\mathrm{lm}}\,A_{\mathrm{bought}} \ge (1+m)\,|Q|\end{gathered}`,
    where: [
      { sym: "\\pi", means: "the ratio of a circle's circumference to its diameter" },
      { sym: "n", means: "a trial number of tubes, a whole number from 1 upwards" },
      { sym: "D", means: "a shell inside diameter from the stock the case declares", unit: "m" },
      { sym: "A", means: "the outside area of a bundle", unit: "m2" },
      { sym: "A_{\\mathrm{calc}}", means: "the area of the smallest bundle that delivers the duty", unit: "m2" },
      { sym: "Q", means: "the heat duty", unit: "W" },
      { sym: "U", means: "the {@overall-heat-transfer-coefficient|overall heat-transfer coefficient}, from the film coefficients, the wall and the declared fouling", unit: "W/(m2 K)" },
      { sym: "F", means: "the correction of the log-mean temperature difference for the flow arrangement", unit: "-" },
      { sym: "\\Delta T_{\\mathrm{lm}}", means: "the log-mean temperature difference of a counter-current exchanger", unit: "K" },
      { sym: "A_{\\mathrm{req}}", means: "the area required once the margin is added", unit: "m2" },
      { sym: "m", means: "the margin the case declares, as a fraction of the duty", unit: "-" },
      { sym: "A_{\\mathrm{bought}}", means: "the installed area of the bundle that is bought", unit: "m2" },
      { sym: "d_{\\mathrm{o}}", means: "the outside diameter of a tube", unit: "m" },
      { sym: "L", means: "the tube length, one of the stock lengths", unit: "m" },
      { sym: "N", means: "the number of tubes, a whole number", unit: "-" },
    ],
    derivation: [
      { step: "The rate equation of a bundle: the duty is the coefficient times the area times the corrected mean temperature difference.  The calculated area makes it equal to the duty.",
        eq: String.raw`|Q| = U\,F\,\Delta T_{\mathrm{lm}}\,A_{\mathrm{calc}}` },
      { step: "A margin asks the bundle to deliver the duty times one plus the margin.  At the coefficient of the calculated bundle the required area is the calculated area times the same factor.",
        eq: String.raw`U\,F\,\Delta T_{\mathrm{lm}}\,A_{\mathrm{req}} = (1+m)\,|Q| \;\Rightarrow\; A_{\mathrm{req}} = (1+m)\,A_{\mathrm{calc}}` },
      { step: "Tubes are whole and the area of a bundle is the outside surface of its tubes; the smallest whole N that reaches the required duty fixes the bought area, at or above the required one.",
        eq: String.raw`N = \min\left\{n \ge 1 : U(n)\,F\,\Delta T_{\mathrm{lm}}\,\pi d_{\mathrm{o}} L\,n \ge (1+m)\,|Q|\right\}` },
    ],
    note: "In the engine (ShellTubeHX.cpp), the margin is a duty target: the loop finds the smallest tube count whose delivered duty U F ΔT_lm A reaches (1+m)|Q| with the coefficient U "
      + "recomputed for each tube count.  The sheet's A_margined is the product (1+m) A_calc, a nominal figure; A_bought is the area of the bundle the loop built.  The textbook relation holds "
      + "exactly only with U held, so the delivered duty of the bought bundle is read from the sheet's own U, F, ΔT_lm and duty.",
  },
  {
    n: 2,
    title: "Stock tube lengths and shell diameters",
    body: "Tubes are supplied in a few lengths and shells in a few inside diameters.  For each stock length the loop finds the smallest bundle that "
      + "meets the required duty; the bought bundle is the one with the smallest installed area, and the shorter length on a tie.  Because the "
      + "tube count is a whole number, the installed area is a sawtooth function of the stock length and of the margin, and the length of the "
      + "smallest area changes with the margin.  The shell is the smallest listed inside diameter that holds the bundle's calculated diameter; "
      + "the bundle is not enlarged to fill the shell.  Restricting the list to a single length shows what each length would cost.",
    formula: String.raw`A_{\mathrm{bought}} = \min_{L \in S_L}\ \pi\,d_{\mathrm{o}}\,L\,N(L),\qquad D_{\mathrm{bought}} = \min\{D \in S_D : D \ge D_{\mathrm{bundle}}\}`,
    where: [
      { sym: "A_{\\mathrm{bought}}", means: "the installed area of the bought bundle", unit: "m2" },
      { sym: "S_L", means: "the set of stock tube lengths the case declares", unit: "-" },
      { sym: "d_{\\mathrm{o}}", means: "the outside diameter of a tube", unit: "m" },
      { sym: "L", means: "a stock tube length", unit: "m" },
      { sym: "N(L)", means: "the smallest whole tube count that delivers the required duty on the length L", unit: "-" },
      { sym: "D_{\\mathrm{bought}}", means: "the inside diameter of the shell bought", unit: "m" },
      { sym: "S_D", means: "the set of stock shell inside diameters the case declares", unit: "m" },
      { sym: "D_{\\mathrm{bundle}}", means: "the shell inside diameter the bundle needs, from the bundle diameter and the clearance", unit: "m" },
    ],
    derivation: [
      { step: "On a fixed length the delivered duty rises with the tube count, so the smallest count that reaches the target is found once; the area it gives is a multiple of the area of one tube.",
        eq: String.raw`A(L) = \pi\,d_{\mathrm{o}}\,L\,N(L)` },
      { step: "The loop repeats this for every stock length and keeps the smallest installed area; the shell is chosen afterwards from its own list.",
        eq: String.raw`A_{\mathrm{bought}} = \min_{L \in S_L} A(L)` },
    ],
    note: "In the engine (ShellTubeHX.cpp), the tube lengths and the shell diameters are the case's own lists; the lists of the chapter's case are declared as the case's assumption, not a maker's catalogue. "
      + "The cost correlation is evaluated on the bought area and does not see the shell's diameter beyond it.",
  },
  {
    n: 3,
    title: "Margin against a named uncertainty, and its cost",
    body: "A margin pays for an uncertainty: a film coefficient of a condensing vapour is a correlation with a scatter, and a fouling allowance is a typical value, not a measurement.  "
      + "If the overall coefficient may turn out a fraction \\(u\\) below the one used, a bundle delivers only \\(1-u\\) of what was calculated and still serves the duty when its area is at "
      + "least the calculated area divided by \\(1-u\\).  Read the other way, a bought bundle tolerates a fall \\(u_{\\max}\\) of the coefficient, fixed by the duty it delivers "
      + "over the duty required.  A margin is stated by the sentence: this extra area, for this uncertainty in this quantity, at this price.  The cost rises in steps with the bought area, so the cheapest swept margin that covers the "
      + "named uncertainty is read from the engine's runs.",
    formula: String.raw`\begin{gathered}A_{\mathrm{bought}} \ge \frac{A_{\mathrm{calc}}}{1-u}\\ u_{\max} = 1 - \frac{|Q|}{U\,F\,\Delta T_{\mathrm{lm}}\,A_{\mathrm{bought}}}\end{gathered}`,
    where: [
      { sym: "A_{\\mathrm{bought}}", means: "the installed area of the bought bundle", unit: "m2" },
      { sym: "A_{\\mathrm{calc}}", means: "the calculated area of the first section", unit: "m2" },
      { sym: "u", means: "the fraction by which the overall coefficient may fall below the one used", unit: "-" },
      { sym: "Q_{\\mathrm{delivered}}", means: "the heat a bundle of area A delivers when the coefficient has fallen by u", unit: "W" },
      { sym: "A", means: "the area of a candidate bundle", unit: "m2" },
      { sym: "U", means: "the overall heat-transfer coefficient of the bought bundle", unit: "W/(m2 K)" },
      { sym: "F", means: "the correction of the log-mean temperature difference", unit: "-" },
      { sym: "\\Delta T_{\\mathrm{lm}}", means: "the log-mean temperature difference", unit: "K" },
      { sym: "Q", means: "the heat duty", unit: "W" },
      { sym: "u_{\\max}", means: "the largest fall of the coefficient the bought bundle tolerates", unit: "-" },
    ],
    derivation: [
      { step: "If the true coefficient is the calculated one times one minus u, a bundle of area A delivers that fraction of the duty the calculated one would.",
        eq: String.raw`Q_{\mathrm{delivered}} = (1-u)\,U\,F\,\Delta T_{\mathrm{lm}}\,A` },
      { step: "For the duty to hold, the delivered heat must reach the duty, which fixes the smallest area.",
        eq: String.raw`(1-u)\,U\,F\,\Delta T_{\mathrm{lm}}\,A \ge |Q| \;\Rightarrow\; A \ge \frac{A_{\mathrm{calc}}}{1-u}` },
      { step: "Solved for the fall, with the bought bundle's own coefficient, the same inequality gives the fall the bundle tolerates.",
        eq: String.raw`u_{\max} = 1 - \frac{|Q|}{U\,F\,\Delta T_{\mathrm{lm}}\,A_{\mathrm{bought}}}` },
    ],
    note: "The first inequality holds the coefficient of the calculated bundle for the larger ones and treats the whole uncertainty as one fall in U.  The engine's sheet prints the coefficient of the "
      + "bought bundle, which differs because the tube-side velocity changes with the tube count; the second form uses it.  The cost is the engine's purchased cost of the condenser alone and leaves "
      + "out the pressure drop and pumping a larger bundle changes.",
  },
  {
    n: 4,
    title: "Pipe: the next nominal size",
    defines: [
      { id: "nominal-pipe-size", name: "Nominal pipe size",
        terms: ["nominal pipe size", "nominal size", "nominal sizes"] },
    ],
    body: "A line is sized to a velocity window: fast enough to keep the line small and slow enough to avoid erosion and noise.  The window's ceiling \\(v_{\\max}\\) fixes the smallest bore, "
      + "and the line bought is the first nominal size of the list whose bore is at or above it.  Because the velocity at a constant flow falls with the square of the bore, the flow area the "
      + "bought line has over the minimum equals the ceiling over the actual velocity, less one.  The window of the chapter's case for a liquid discharge is declared in the case from "
      + "Towler and Sinnott 2008, section 5.6, p. 265.",
    formula: String.raw`\begin{gathered}d_{\min} = \sqrt{\frac{4\dot V}{\pi\,v_{\max}}} = d\sqrt{\frac{v}{v_{\max}}}\\ \frac{A_{\mathrm{bought}}}{A_{\min}} - 1 = \frac{v_{\max}}{v} - 1\end{gathered}`,
    where: [
      { sym: "d_{\\min}", means: "the smallest inside diameter whose velocity does not pass the ceiling", unit: "m" },
      { sym: "\\dot V", means: "the volumetric flow, fixed by the process", unit: "m3/s" },
      { sym: "\\pi", means: "the ratio of a circle's circumference to its diameter", unit: "-" },
      { sym: "v_{\\max}", means: "the ceiling of the velocity window for the service", unit: "m/s" },
      { sym: "d", means: "the inside diameter of the bought line, from the engine's line list", unit: "m" },
      { sym: "v", means: "the velocity in the bought line, from the engine's line list", unit: "m/s" },
      { sym: "A_{\\mathrm{bought}}", means: "the flow area of the bought line", unit: "m2" },
      { sym: "A_{\\min}", means: "the flow area of the smallest line the ceiling allows", unit: "m2" },
    ],
    derivation: [
      { step: "At a fixed flow the velocity is the flow over the flow area, a quarter of pi times the bore squared.",
        eq: String.raw`v = \frac{4\dot V}{\pi d^{2}}` },
      { step: "The smallest bore is the one whose velocity just reaches the ceiling.  Dividing the two velocities cancels the flow.",
        eq: String.raw`\frac{v}{v_{\max}} = \frac{d_{\min}^{2}}{d^{2}} \;\Rightarrow\; d_{\min} = d\sqrt{v/v_{\max}}` },
      { step: "Flow areas go as bores squared, so the surplus of area is the ceiling over the velocity, less one.",
        eq: String.raw`\frac{A_{\mathrm{bought}}}{A_{\min}} - 1 = \frac{d^{2}}{d_{\min}^{2}} - 1 = \frac{v_{\max}}{v} - 1` },
    ],
    note: "In the engine (PipeHeaderSize.cpp), the required bore is sqrt(4 Q / (pi v_max)) and the nominal size is the first declared bore at or above it, the same relation as the first form.  The line list "
      + "prints the bought bore and velocity, so d_min is computed from them.  The ceiling of the suction line rises with the bore, so its smallest bore does not follow from this relation and is not computed.  The case declares a price for the 4 in line only.",
  },
  {
    n: 5,
    title: "Driver: rating and frame",
    body: "A compressor's driver is not rated at the power the machine needs.  The engine's sizer rates it above the greatest shaft power by a margin it announces with its source, quoted from the run's log below.  "
      + "The rating that results is still not a size that can be bought: motors come in frames.  The engine carries no frame list, so the frames are an assumed ladder of equal steps \\(s\\) and the rating is rounded up "
      + "to the next rung.  The surplus of the frame over the shaft power is the margin plus the rounding, as for the exchanger.",
    formula: String.raw`\begin{gathered}P_{\mathrm{rated}} = m_d\,P_{\mathrm{shaft}}\\ P_{\mathrm{frame}} = s\,\left\lceil P_{\mathrm{rated}}/s \right\rceil\end{gathered}`,
    where: [
      { sym: "P_{\\mathrm{rated}}", means: "the driver rating the sizer asks for", unit: "kW" },
      { sym: "m_d", means: "the driver margin, as a factor on the shaft power", unit: "-" },
      { sym: "P_{\\mathrm{shaft}}", means: "the shaft power the machine needs, from the engine", unit: "kW" },
      { sym: "P_{\\mathrm{frame}}", means: "the frame bought: the rating rounded up to a rung of the ladder", unit: "kW" },
      { sym: "s", means: "the step between rungs of the assumed ladder", unit: "kW" },
    ],
    derivation: [
      { step: "The sizer multiplies the greatest shaft power by the margin it carries.",
        eq: String.raw`P_{\mathrm{rated}} = m_d\,P_{\mathrm{shaft}}` },
      { step: "A ladder of equal steps has rungs at whole multiples of the step; the frame is the first rung at or above the rating.",
        eq: String.raw`P_{\mathrm{frame}} = s\,\left\lceil P_{\mathrm{rated}}/s \right\rceil` },
    ],
    note: "In the engine (CompressorDesign.cpp), driverMargin is a {@model-assumption|declared assumption} of 1.10 with its source note, and the rating is the margin times the greatest shaft power.  At the sizer's own margin "
      + "the rating of this chapter's arithmetic equals the engine's printed rating.  The engine prices no driver, so no cost is shown.  Standard motor frames follow a preferred series, not equal steps.",
  },
];

export const CB_LIMITS: readonly LessonLimit[] = [
  { id: "stock-is-assumed",
    title: "Stock lists",
    body: "The tube lengths and the shell diameters of the witness case are assumptions written for the chapter, with that stated in the case; a manufacturer's list was not consulted.  "
      + "A supplier's list replaces them before a purchase." },
  { id: "one-exchanger",
    title: "Scope of the runs",
    body: "Each part runs a single shipped case: one condenser, one line list, one compressor.  The numbers show how a margin and a stock list turn a calculated size into a bought one; "
      + "other services give other numbers." },
  { id: "cover-test",
    title: "Single-quantity uncertainty",
    body: "The cover test treats the whole of the uncertainty as a fall in the overall coefficient.  A project names several uncertainties, and they do not add that way." },
  { id: "pipe-cost",
    title: "Pipe prices",
    body: "The line list of the witness prices the 4 in line only; every other size is listed as not costed." },
  { id: "driver-ladder",
    title: "Driver frames",
    body: "The engine carries a driver margin and no frame list.  The ladder of equal steps is an assumption of this chapter and prices nothing." },
];

export const CB_QUIZ: readonly QuizQuestion[] = [
  {
    id: "minimum", steps: [1],
    q: "How is the calculated area of an exchanger best read?",
    options: [
      "the area to be installed",
      "a minimum specification: the area of the smallest bundle that delivers the duty",
      "the area with a margin already in it",
      "an upper limit",
    ],
    correct: 1,
    feedback: "It is the smallest bundle that delivers the duty.  Margin and stock sizes come on top (section 1).",
    origins: ["engine"],
  },
  {
    id: "surplus", steps: [1, 2],
    q: "The bought area exceeds the calculated one by more than the declared margin.  What accounts for the difference?",
    options: [
      "A hidden second margin added by the engine",
      "The coefficient U was ignored",
      "The shell stock list was used to enlarge the bundle",
      "Whole tubes and the stock lengths add area beyond the margin",
    ],
    correct: 3,
    feedback: "Tubes are whole and lengths come from a list, so the bundle is the next one that meets the requirement, at or above it (sections 1 and 2).",
    origins: ["engine"],
  },
  {
    id: "name-it", steps: [3],
    q: "What makes a margin defensible?",
    options: [
      "That it is at least ten percent",
      "That it is large",
      "That it covers an uncertainty that can be named, in a quantity that can be named",
      "That the stock offers it",
    ],
    correct: 2,
    feedback: "A margin pays for an uncertainty; only a named uncertainty lets the margin be judged too small or too large (section 3).",
    origins: ["page"],
  },
  {
    id: "cover", steps: [3],
    q: "The overall coefficient may fall by 20 percent below the calculated one.  By what factor must the area exceed the calculated area?",
    options: ["1.25", "1.20", "0.80", "1.00"],
    correct: 0,
    feedback: "The area must be at least the calculated area divided by one minus 0.20, a factor of 1.25 (section 3).",
    origins: ["page"],
  },
  {
    id: "tolerated", steps: [3],
    q: "A bought bundle delivers 1.25 times the duty at its own coefficient.  What fall of the coefficient does it tolerate?",
    options: ["25 percent", "12.5 percent", "20 percent", "80 percent"],
    correct: 2,
    feedback: "u_max = 1 - 1/1.25 = 0.20, a fall of 20 percent (section 3).",
    origins: ["page"],
  },
  {
    id: "pipe-area", steps: [4],
    q: "A line runs at 2 m/s with a window ceiling of 3 m/s.  How much more flow area does it have than the smallest line the ceiling allows?",
    options: ["33 percent", "67 percent", "2 percent", "50 percent"],
    correct: 3,
    feedback: "The area ratio equals the velocity ceiling over the actual velocity, 3 over 2, so 50 percent more (section 4).",
    origins: ["page"],
  },
  {
    id: "driver", steps: [5],
    q: "The sizer rates a driver at 1.1 times the shaft power, and the frames come in steps of 100 kW.  The shaft power is 450 kW.  Which frame is bought?",
    options: ["495 kW", "450 kW", "500 kW", "600 kW"],
    correct: 2,
    feedback: "The rating is 495 kW, and the first rung of a 100 kW ladder at or above it is 500 kW (section 5).",
    origins: ["page"],
  },
];
