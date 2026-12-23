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
  The text of the chapter "Cake filtration: the filter-press cycle" (tool
  `filter-press-cycle`; C511, C535 handbook form), as DATA: the opening
  paragraph, one step per section, the limits and the problems.  A section is
  named by its quantity; FilterPressTool.tsx draws the figure and puts the
  worked examples where their quantity is defined.

  EVERY RELATION IS STATED AS THE ENGINE EVALUATES IT, in
  src/unitOperations/solids/CakeFilter.cpp (CakeFilter::solve, model
  batchPress); FILTER_CITES names each statement by a fragment of its source
  (never a line number) and tests/filterPressCycle.test.ts reads every
  fragment back out of the file.  Where the textbook relation differs, both
  are named:

    * the textbook writes Ruth's law per unit area; the engine folds the area
      into K_p (1/A^2) and B (1/A), so V is the filtrate of the whole press;
    * the wash volume of a cycle is the cycle-average wash flow over one
      cycle, so it grows in proportion to V, and the wash is pushed at the
      final filtration rate times a path factor f (1/4 for through-washing in
      a plate-and-frame press); the textbook example fixes the wash volume;
    * the dead time is one declared number of the case (`cleaningTime`);
    * the engine evaluates the cycle at a declared V.  The optimum over V is
      algebra on the engine's K_p and B (filterCycle.ts), not an engine run.

  The prose quotes no number of a run: the examples take theirs from the
  engine (FilterPressTool.tsx).  The book's values of Geankoplis Examples
  24.2-1 to 24.2-3 are typed once, in filterCycle.ts (BOOK), and are held to
  the golden anchor rows of filter02_caco3_pressWashing.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** One citation of the engine: the symbol's definition must hold the fragment. */
export interface FilterCite { readonly file: string; readonly symbol: string; readonly contains: string }

const UNIT = "src/unitOperations/solids/CakeFilter.cpp";

/** The engine statements the sections rely on (a symbol and a fragment, never a line number). */
export const FILTER_CITES: Readonly<Record<string, FilterCite>> = {
  cakeConstant: { file: UNIT, symbol: "CakeFilter::solve", contains: "mu * alpha * cS / (A * A * dp)" },
  clothConstant: { file: UNIT, symbol: "CakeFilter::solve", contains: "mu * Rm / (A * dp)" },
  ruth: { file: UNIT, symbol: "CakeFilter::solve", contains: "0.5 * Kp * Vcyc * Vcyc + B * Vcyc" },
  throughWashing: { file: UNIT, symbol: "CakeFilter::solve", contains: "throughWashing\") washFactor = 0.25" },
  washRate: { file: UNIT, symbol: "CakeFilter::solve", contains: "washFactor / (Kp * Vcyc + B)" },
  washVolume: { file: UNIT, symbol: "CakeFilter::solve", contains: "VwCyc = QwVol * Vcyc / Qf" },
  washTime: { file: UNIT, symbol: "CakeFilter::solve", contains: "tWash = VwCyc / rateW" },
  cycle: { file: UNIT, symbol: "CakeFilter::solve", contains: "tc      = tFilt + tWash + tClean" },
  presses: { file: UNIT, symbol: "CakeFilter::solve", contains: "presses = Qf * tc / Vcyc" },
};

export const FILTER_OPENING = "In cake filtration at constant pressure drop the solids of a slurry collect on "
  + "a filter cloth as a cake of growing thickness, and the filtrate crosses the cake and the cloth in "
  + "series.  The filtrate volume \\(V\\) collected in the time \\(t_f\\) follows Ruth's law, "
  + "\\(t_f = K_p V^2/2 + B V\\), with \\(K_p\\) the cake constant and \\(B\\) the cloth constant.  A "
  + "plate-and-frame press repeats a cycle of filtration, washing and a dead time \\(t_d\\) for discharge "
  + "and cleaning, so the quantity that sets its capacity is the average rate over the whole cycle, "
  + "\\(R = V/t_c\\).  It has a maximum at the volume \\(V_*\\) for which the part of the cycle time that "
  + "grows as \\(V^2\\) equals the dead time, and the maximum is flat.  The figure below is the press of "
  + "the tutorial case filter02_caco3_pressWashing, run by the engine, with the closed form of this "
  + "chapter drawn on the engine's \\(K_p\\) and \\(B\\).";

export const PRESS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Constant-pressure cake filtration",
    defines: [
      { id: "ruth-law", name: "Ruth's law",
        terms: ["Ruth's law", "Ruth law"] },
    ],
    body: "The filtrate crosses two resistances in series: the cloth, of resistance \\(R_m\\), which does "
      + "not change, and the cake, whose resistance grows in proportion to the mass of solids deposited, "
      + "\\(c_S V\\).  Darcy's law for the two in series, at the constant pressure drop \\(\\Delta p\\) and "
      + "over the area \\(A\\), gives the instantaneous rate; its inverse is linear in \\(V\\) and "
      + "integrates to Ruth's law (Ruth 1935).  The time per unit volume, \\(t_f/V\\), is a straight line "
      + "in \\(V\\), with slope \\(K_p/2\\) and intercept \\(B\\); a laboratory test at constant pressure "
      + "yields both from that line.  The filtrate flows fastest at the start and slows as the cake "
      + "thickens.  Here \\(V\\) is the filtrate of the whole press, so \\(K_p\\) carries \\(1/A^2\\) and "
      + "\\(B\\) carries \\(1/A\\); the textbook form per unit area is the same law written in "
      + "\\(V/A\\).  The finer the crystals of a cake, by their {@mean-crystal-size|surface mean size}, the larger its "
      + "specific resistance.  Validity: a cake of constant specific resistance, a cloth of constant resistance and "
      + "a constant pressure drop.",
    formula: String.raw`K_p = \frac{\mu\,\alpha\,c_S}{A^2\,\Delta p} \qquad B = \frac{\mu\,R_m}{A\,\Delta p} \qquad \frac{t_f}{V} = \frac{K_p}{2}\,V + B \qquad t_f = \frac{K_p}{2}\,V^2 + B\,V`,
    where: [
      { sym: "K_p", means: "Cake constant of the press.", unit: "s/m6" },
      { sym: "\\mu", means: "Dynamic viscosity of the filtrate.", unit: "Pa s" },
      { sym: "\\alpha", means: "Specific resistance of the cake, a property of the solid and the pressure.",
        unit: "m/kg" },
      { sym: "c_S", means: "Mass of cake solids deposited per volume of filtrate.", unit: "kg/m3" },
      { sym: "A", means: "Filtering area of the press.", unit: "m2" },
      { sym: "\\Delta p", means: "Pressure drop across cake and cloth, constant in the cycle.", unit: "Pa" },
      { sym: "B", means: "Cloth constant of the press.", unit: "s/m3" },
      { sym: "R_m", means: "Resistance of the filter medium.", unit: "1/m" },
      { sym: "t_f", means: "Filtration time that delivers the volume V, from the start of the flow.",
        unit: "s" },
      { sym: "V", means: "Filtrate collected so far, for the whole press (not per unit area).", unit: "m3" },
      { sym: "t", means: "Time from the start of the flow.", unit: "s" },
      { sym: "\\mathrm{d}V/\\mathrm{d}t", means: "Instantaneous filtrate rate of the press.", unit: "m3/s" },
      { sym: "\\mathrm{d}t/\\mathrm{d}V", means: "Time per unit filtrate volume at the volume V.", unit: "s/m3" },
    ],
    derivation: [
      { step: "Darcy's law with the cloth and the cake in series: the cake's resistance is its specific "
        + "resistance times the solids per unit area.",
        eq: String.raw`\frac{\mathrm{d}V}{\mathrm{d}t} = \frac{A\,\Delta p}{\mu\left(\alpha\,c_S\,V/A + R_m\right)}` },
      { step: "Invert: the time per unit volume rises linearly with the volume collected.",
        eq: String.raw`\frac{\mathrm{d}t}{\mathrm{d}V} = K_p\,V + B` },
      { step: "Integrate from V = 0 at t = 0 (K_p and B are constants at constant pressure).",
        eq: String.raw`t_f = \frac{K_p}{2}\,V^2 + B\,V` },
    ],
    note: "In the engine: CakeFilter::solve evaluates K_p, B and t_f with the three relations above, "
      + "and publishes K_p, B and the times as KPIs (the chapter's figure reads them).  Source: "
      + "Geankoplis, Hersel and Lepek, 5th ed., eqs. 24.2-14, 24.2-15 and 24.2-17 as numbered in the "
      + "engine's source.",
  },
  {
    n: 2,
    title: "The press cycle: filtration, washing and dead time",
    body: "After the cake is formed it is washed, then the press is opened, the cake discharged, the "
      + "cloths cleaned and the frames closed.  The wash water of a cycle is the same fraction \\(w\\) of "
      + "that cycle's filtrate as the wash flow is of the filtrate flow, so it grows in proportion to "
      + "\\(V\\).  The wash is pushed at the final filtration rate, \\(1/(K_p V + B)\\), times a path "
      + "factor \\(f\\): 1 where the wash follows the path of the filtrate (a leaf filter), and 1/4 for "
      + "through-washing in a plate-and-frame press, in which the wash crosses twice the cake thickness "
      + "over half the area, so the rate falls by the factor \\(2 \\times 2 = 4\\).  Hence "
      + "\\(t_w = (w/f)\\,V\\,(K_p V + B)\\), a term in \\(V^2\\) and a term in \\(V\\) like the "
      + "filtration time.  The remainder of the cycle, discharge and cleaning, is the dead time "
      + "\\(t_d\\), a number the case declares that does not depend on the size of the cake.  The "
      + "capacity of a press is the volume per whole cycle, \\(R = V/t_c\\), not the rate while "
      + "filtering, which is highest at the start of every cycle and falls as the cake grows.",
    formula: String.raw`t_c = t_f + t_w + t_d \qquad t_w = \frac{V_w}{(\mathrm{d}V/\mathrm{d}t)_w} = \frac{w}{f}\,V\,(K_p V + B) \qquad R = \frac{V}{t_c}`,
    where: [
      { sym: "t_c", means: "Whole cycle, from one closing of the press to the next.", unit: "s" },
      { sym: "t_f", means: "Filtration time, from Ruth's law.", unit: "s" },
      { sym: "t_w", means: "Washing time.", unit: "s" },
      { sym: "t_d", means: "Dead time: discharge and cleaning, the case's cleaningTime.", unit: "s" },
      { sym: "V_w", means: "Wash volume of one cycle, w V.", unit: "m3" },
      { sym: "\\mathrm{d}V/\\mathrm{d}t", means: "Rate of the wash, f/(K_p V + B).", unit: "m3/s" },
      { sym: "w", means: "Wash flow as a fraction of the filtrate flow, equal to the wash volume of a cycle "
        + "as a fraction of its filtrate.", unit: "-" },
      { sym: "f", means: "Path factor of the wash: its rate as a fraction of the final filtration rate, "
        + "1 for a leaf filter and 1/4 for through-washing in a plate-and-frame press.", unit: "-" },
      { sym: "K_p", means: "Cake constant of the press.", unit: "s/m6" },
      { sym: "B", means: "Cloth constant of the press.", unit: "s/m3" },
      { sym: "V", means: "Filtrate per cycle.", unit: "m3" },
      { sym: "R", means: "Average filtrate rate over the whole cycle.", unit: "m3/s" },
    ],
    note: "In the engine: the wash volume, its rate and its time are VwCyc, rateW and tWash of "
      + "CakeFilter::solve, the cycle is tFilt + tWash + tClean, and the path factor is read from the "
      + "case's washFlowPath (throughWashing: 0.25; sameAsFiltrate: 1).  Geankoplis, Hersel and Lepek, "
      + "5th ed., eqs. 24.2-19 and 24.2-20 as numbered in the engine's source; the textbook example "
      + "fixes the wash volume at a stated share of the filtrate volume, which the engine's cycle "
      + "average reproduces.",
  },
  {
    n: 3,
    title: "Average rate and the best volume per cycle",
    body: "Collecting the terms in \\(V\\), the cycle is a quadratic in \\(V\\) with the dead time as its "
      + "constant.  The average rate \\(V/t_c\\) is zero at \\(V = 0\\), rises while the dead time is "
      + "spread over more filtrate and falls once the growing cake dominates.  Its maximum is where the "
      + "time that grows as the square of the volume equals the dead time.  With no wash and a cloth of "
      + "negligible resistance this reads: the filtration time equals the dead time; with a cloth, the "
      + "filtration time at the best cycle is the dead time plus the cloth's share \\(B V_*\\).  The wash "
      + "adds to the square term, so a press that washes is opened at a smaller volume.  The best "
      + "volume varies as the square root of the dead time: a dead time four times as long asks for a "
      + "volume twice as large.",
    formula: String.raw`t_c = a\,V^2 + b\,V + t_d \qquad a\,V_*^2 = t_d \qquad R_* = \frac{1}{2\,a\,V_* + b} \qquad a = \left(\frac12 + \frac{w}{f}\right)K_p \qquad b = \left(1 + \frac{w}{f}\right)B`,
    where: [
      { sym: "t_c", means: "Whole cycle, from one closing of the press to the next.", unit: "s" },
      { sym: "a", means: "Coefficient of V squared in the cycle: filtration and wash together.", unit: "s/m6" },
      { sym: "V", means: "Filtrate per cycle.", unit: "m3" },
      { sym: "b", means: "Coefficient of V in the cycle: filtration and wash together.", unit: "s/m3" },
      { sym: "t_d", means: "Dead time.", unit: "s" },
      { sym: "V_*", means: "Filtrate per cycle at which the average rate is largest.", unit: "m3" },
      { sym: "R_*", means: "Largest average rate.", unit: "m3/s" },
      { sym: "w", means: "Wash flow as a fraction of the filtrate flow.", unit: "-" },
      { sym: "f", means: "Path factor of the wash.", unit: "-" },
      { sym: "K_p", means: "Cake constant.", unit: "s/m6" },
      { sym: "B", means: "Cloth constant.", unit: "s/m3" },
    ],
    derivation: [
      { step: "Add the filtration time, the wash time and the dead time, and collect the powers of V.",
        eq: String.raw`t_c = a\,V^2 + b\,V + t_d` },
      { step: "The rate R = V/t_c is stationary where its derivative vanishes, that is where t_c equals V times its own slope.",
        eq: String.raw`\frac{\mathrm{d}R}{\mathrm{d}V} = 0 \;\Rightarrow\; t_c = V\,\frac{\mathrm{d}t_c}{\mathrm{d}V} = 2\,a\,V^2 + b\,V` },
      { step: "The terms in V cancel on both sides, which leaves the condition of the best volume.",
        eq: String.raw`a\,V_*^2 = t_d` },
      { step: "Substituting \\(V_*\\) in \\(R = V/t_c\\) gives the largest rate.",
        eq: String.raw`R_* = \frac{V_*}{2\,t_d + b\,V_*} = \frac{1}{2\,a\,V_* + b}` },
    ],
    note: "In the engine: the engine evaluates the cycle at the declared volume and publishes no "
      + "optimum.  \\(V_*\\) and \\(R_*\\) are the chapter's closed form on the engine's K_p, B and wash time, "
      + "checked against engine runs at other volumes and at \\(V_*\\) itself.",
  },
  {
    n: 4,
    title: "Sensitivity of the rate to the volume per cycle",
    body: "The practical question is the loss of rate at a volume other than the best.  With the volume measured as a "
      + "multiple \\(x\\) of the best one, the rate relative to its maximum depends on \\(x\\) and on "
      + "one number, \\(\\beta\\), the linear (cloth and wash) term of the cycle measured against the "
      + "square term at the best volume.  The ratio is unchanged by \\(x \\to 1/x\\): a volume half the "
      + "best and a volume twice the best lose the same share of the rate.  Near \\(x = 1\\) the loss "
      + "is of second order in \\(x - 1\\), so a cycle that opens a little early or late loses little; "
      + "far from the best the loss is large, and the table of Example 6 gives it.  A larger "
      + "cloth resistance or a wash raises \\(\\beta\\) and flattens the maximum; a longer or shorter "
      + "dead time moves \\(V_*\\) and leaves the shape unchanged.",
    formula: String.raw`\frac{R}{R_*} = \frac{(2+\beta)\,x}{x^2 + 1 + \beta\,x} \qquad x = \frac{V}{V_*} \qquad \beta = \frac{b}{a\,V_*}`,
    where: [
      { sym: "R", means: "Average rate at the volume V.", unit: "m3/s" },
      { sym: "R_*", means: "Largest average rate.", unit: "m3/s" },
      { sym: "\\beta", means: "Linear term of the cycle against the square term at the best volume; "
        + "a larger value flattens the maximum.", unit: "-" },
      { sym: "x", means: "Volume per cycle as a multiple of the best one (1 is the best).", unit: "-" },
      { sym: "V", means: "Filtrate per cycle.", unit: "m3" },
      { sym: "V_*", means: "Best volume per cycle.", unit: "m3" },
      { sym: "b", means: "Coefficient of V in the cycle: filtration and wash together.", unit: "s/m3" },
      { sym: "a", means: "Coefficient of V squared in the cycle: filtration and wash together.", unit: "s/m6" },
    ],
    derivation: [
      { step: "Using \\(a V_*^2 = t_d\\), write the cycle and the rate in units of \\(V_*\\).",
        eq: String.raw`R = \frac{x\,V_*}{a\,V_*^2\,(x^2+1) + b\,x\,V_*}` },
      { step: "Divide by \\(R_* = 1/(a V_* (2 + \\beta))\\).",
        eq: String.raw`\frac{R}{R_*} = \frac{(2+\beta)\,x}{x^2 + 1 + \beta\,x}` },
      { step: "Replacing x by 1/x divides the numerator and the denominator each by x, so the ratio is unchanged.",
        eq: String.raw`\frac{R(1/x)}{R_*} = \frac{R(x)}{R_*}` },
    ],
    note: "In the engine: the table of Example 6 evaluates this closed form; the engine's own cycle "
      + "times at six volumes sit on the curve of the figure.",
  },
  {
    n: 5,
    title: "Number of presses",
    body: "A plant passes a filtrate flow \\(Q_f\\) fixed by its feed.  One press passes \\(R\\) over its "
      + "whole cycle, so the number of presses is the ratio \\(Q_f/R\\), the same as the filtrate flow "
      + "times the cycle over the volume of one cycle.  The engine reports it as a real number; "
      + "rounding up to whole presses is a design choice.  A cycle at the best volume raises \\(R\\) "
      + "and lowers the number of presses for the same feed.  The thickness of the cake grows in "
      + "proportion to \\(V\\) at a given cake porosity and loading, and a frame holds a finite "
      + "thickness: a best volume that asks for a cake thicker than the frame cannot be run.",
    formula: String.raw`n_\mathrm{press} = \frac{Q_f\,t_c}{V} = \frac{Q_f}{R}`,
    where: [
      { sym: "n_\\mathrm{press}", means: "Number of presses that pass the plant's filtrate flow on this cycle.",
        unit: "-" },
      { sym: "Q_f", means: "Filtrate flow the plant must pass, set by the feed.", unit: "m3/s" },
      { sym: "t_c", means: "Cycle time of one press.", unit: "s" },
      { sym: "V", means: "Filtrate per cycle.", unit: "m3" },
      { sym: "R", means: "Average rate of one press.", unit: "m3/s" },
    ],
    note: "In the engine: pressesRequired is Qf * tc / Vcyc in CakeFilter::solve, published as a KPI "
      + "(a real number).  The cake thickness is a KPI of the case's own cycle; the engine does not "
      + "compare it with a frame depth.",
  },
];

export const PRESS_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "constant-resistances",
    title: "Constant cake and cloth resistance",
    body: "K_p uses one specific cake resistance and B one cloth resistance, the values the sample "
      + "record adopts at one pressure drop.  A compressible cake, whose resistance rises with the "
      + "pressure across it, or a cloth that blinds over the cycles, would curve the t/V line and move "
      + "the optimum.",
  },
  {
    id: "constant-pressure",
    title: "Constant pressure drop",
    body: "The chapter treats the constant-pressure press (model batchPress).  A press fed at constant "
      + "rate, or one whose pump curve falls as the cake builds, follows a different law.",
  },
  {
    id: "wash-model",
    title: "Wash volume proportional to the filtrate",
    body: "The wash volume grows in proportion to V and is pushed at a quarter of the final rate for "
      + "through-washing in a plate-and-frame press.  The switch of the figure that removes the wash "
      + "gives the classical textbook case; the engine's own runs always include the wash, so they "
      + "are drawn only while the wash is included.",
  },
  {
    id: "dead-time-constant",
    title: "Dead time as one declared number",
    body: "Discharge, cleaning and re-closing are the case's cleaningTime, the same for every cake.  A "
      + "real press takes longer to discharge a thick cake; the chapter keeps t_d independent of V.",
  },
  {
    id: "frame-capacity",
    title: "Cake thickness against the frame depth",
    body: "The cake thickness of Example 6 is the engine's value at the case's cycle, scaled in "
      + "proportion to V.  The engine compares it with no frame depth, so a best volume that needs a "
      + "cake thicker than the frames hold is a cycle the press cannot run, and the chapter does not "
      + "detect it.",
  },
  {
    id: "optimum-is-algebra",
    title: "The optimum as closed form",
    body: "The engine runs the case at its own cycle, at five other volumes of the figure and at the "
      + "best volume of the closed form; the maximum itself is the closed form on the "
      + "engine's K_p, B and wash time.  The agreement of the engine's runs with the curve is the "
      + "check of that closed form.",
  },
  {
    id: "one-press",
    title: "One press with cycle-averaged streams",
    body: "The steady flowsheet represents the press by cycle averages; the chapter maximises the "
      + "average rate of one press and treats neither the filtrate buffer, the feed pump nor the "
      + "downstream units that a stop-start cycle loads differently.",
  },
  {
    id: "book-values",
    title: "Source of the book values",
    body: "The book values of K_p, B and the times are those of Geankoplis, Hersel and Lepek "
      + "(5th ed., Examples 24.2-1 to 24.2-3, pp. 1083-1088) as recorded in the anchor rows of the "
      + "case's stored results; the equation and example numbers are those of the engine's source.",
  },
];

export const PRESS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "ruth-line", steps: [1],
    q: "A constant-pressure test on a press gives the straight line t/V = 16 + 19 V, with t in s and V in m3. "
      + "What is the filtration time for 3.0 m3?",
    options: ["171 s", "219 s", "390 s", "73 s"],
    correct: 1,
    feedback: "The slope is K_p/2 = 19 s/m6 and the intercept B = 16 s/m3, so t_f = 19 × 3.0² + 16 × 3.0 = "
      + "171 + 48 = 219 s.  171 s omits the cloth, 390 s takes the slope as K_p instead of K_p/2, and 73 s is "
      + "t/V, not t (section Constant-pressure cake filtration).",
    hint: "The line times V gives t_f; the slope of t/V against V is half the cake constant.", hintStep: 1,
  },
  {
    id: "dead-time-meaning", steps: [2],
    q: "A press collects 3.0 m3 per cycle with t_f = 300 s of filtration, t_w = 200 s of washing and a dead time "
      + "t_d = 1500 s. What is its average rate over the cycle?",
    options: ["36.0 m3/h", "21.6 m3/h", "5.4 m3/h", "10.8 m3/h"],
    correct: 2,
    feedback: "t_c = 300 + 200 + 1500 = 2000 s, so R = 3.0/2000 = 1.5e-3 m3/s = 5.4 m3/h.  36.0 m3/h is the rate "
      + "while filtering (3.0/300 s) and 21.6 m3/h the rate over filtration and wash only; neither pays for the "
      + "dead time (section The press cycle: filtration, washing and dead time).",
    hint: "The cycle time is the sum of the three times, and the volume is divided by all of it.", hintStep: 2,
  },
  {
    id: "no-wash-optimum", steps: [3],
    q: "A press with K_p = 40 s/m6, B = 0 and no wash has a dead time of 30 min. At what volume per cycle is "
      + "its average rate largest?",
    options: ["9.5 m3", "6.7 m3", "13.4 m3", "19.0 m3"],
    correct: 0,
    feedback: "With w/f = 0 and B = 0, a = K_p/2 = 20 s/m6 and a V*² = t_d = 1800 s give V* = √90 = 9.5 m3; the "
      + "filtration time there is 20 × 90 = 1800 s, equal to the dead time.  6.7 m3 takes a = K_p, 13.4 m3 "
      + "takes a = K_p/4 and 19.0 m3 is twice the answer (section Average rate and the best volume per cycle).",
    hint: "The coefficient a of V² in the cycle, with a V*² = t_d, gives the best volume.", hintStep: 3,
  },
  {
    id: "more-dead-time", steps: [3],
    q: "A press has a best volume of 4.0 m3 per cycle at a dead time of 20 min. What is its best volume at 45 min?",
    options: ["9.0 m3", "4.5 m3", "3.0 m3", "6.0 m3"],
    correct: 3,
    feedback: "V* varies as the square root of t_d: 4.0 × √(45/20) = 4.0 × 1.5 = 6.0 m3.  9.0 m3 takes V* "
      + "proportional to t_d (section Average rate and the best volume per cycle).",
    hint: "From a V*² = t_d the best volume goes as the square root of the dead time.", hintStep: 3,
  },
  {
    id: "wash-opens-earlier", steps: [3],
    q: "Two presses have the same K_p, B and dead time. One washes with w/f = 0.4, the other does not wash. "
      + "What is the ratio of their best volumes, washing to not washing?",
    options: ["1.34", "0.75", "0.56", "0.90"],
    correct: 1,
    feedback: "V* = √(t_d/a) with a = (1/2 + w/f) K_p, so the ratio is √((1/2)/(1/2 + 0.4)) = √0.556 = 0.75, "
      + "whatever K_p, B and t_d are.  1.34 is the inverse and 0.56 the square of the ratio (section "
      + "Average rate and the best volume per cycle).",
    hint: "Only a changes with the wash; K_p and t_d cancel in the ratio.", hintStep: 3,
  },
  {
    id: "symmetry", steps: [4],
    q: "For a press with β = 1.0, what share of its largest average rate does it reach at half the best "
      + "volume per cycle?",
    options: ["80.0 %", "92.3 %", "85.7 %", "75.0 %"],
    correct: 2,
    feedback: "R/R* = (2 + β) x/(x² + 1 + β x) with x = 0.5: 3 × 0.5/(0.25 + 1 + 0.5) = 1.5/1.75 = 0.857.  At "
      + "x = 2 the value is 6/7, the same.  80.0 % is the value for β = 0 (section Sensitivity of the rate "
      + "to the volume per cycle).",
    hint: "The ratio of the section Sensitivity of the rate to the volume per cycle, at x = 0.5 and β = 1.0 gives the share.", hintStep: 4,
  },
  {
    id: "presses", steps: [5],
    q: "A plant passes Q_f = 5.0e-3 m3/s of filtrate. A press collects 6.0 m3 per cycle in a cycle of 2700 s. "
      + "How many presses are installed, rounded up to whole presses?",
    options: ["3", "2", "4", "5"],
    correct: 0,
    feedback: "n = Q_f t_c/V = 5.0e-3 × 2700/6.0 = 2.25, rounded up to 3 presses (section Number of presses).",
    hint: "The number of presses is the filtrate flow times the cycle over the volume of one cycle.", hintStep: 5,
  },
];
