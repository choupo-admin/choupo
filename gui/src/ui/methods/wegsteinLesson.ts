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
  The Wegstein chapter, as DATA (C535, handbook form), so that the arithmetic
  it states can be recomputed against `wegsteinMath` in
  tests/wegsteinLesson.test.ts.

  THE CHAPTER.  Nine sections, each titled by its quantity or method: the
  fixed-point form of a recycle, the tear vector, direct substitution and the
  loop gain, Wegstein's secant construction, the per-variable form and its
  invariance to units, the clamp on q, the coupling that scalar secants
  ignore, the stopping test, and the engine's keys with a measured recycle.
  The central relation is x_next = q x + (1 - q) G(x) with q = s/(s - 1),
  derived in the fourth section as the fixed point of the secant line.

  The figures of the first eight sections run on a TWO-variable linear toy
  declared in wegsteinMath (origin mark "page"); the engine publishes neither
  the secant slope nor the coefficient q.  The last section and its examples
  are the engine solving process03_recycle under `recycleSolver
  directSubstitution;` and `recycleSolver Wegstein;` at three clamps.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's opening paragraph: its summary. */
export const WEGSTEIN_OPENING = "A recycle is a fixed-point problem x = G(x) in the torn stream: the plant G maps an "
  + "assumed tear to the tear it returns.  Direct substitution takes G(x) as the next assumption and "
  + "multiplies the error by the loop gain a at every pass.  Wegstein's method fits a straight line "
  + "through the last two passes of each tear variable separately, with slope s, and takes the point "
  + "where that line meets the diagonal: x_next = q x + (1 - q) G(x) with q = s/(s - 1).  The slope is "
  + "a ratio of two differences of one variable, so q is dimensionless and independent of the unit of "
  + "that variable; the price is that n scalar secants ignore the coupling between variables, and the "
  + "stopping test of the engine, unlike the step, is unscaled.  The figure runs the recursion on a "
  + "two-variable linear loop; the last section is the engine solving a recycle of the tutorial set.";

export const WEGSTEIN_QUIZ: readonly QuizQuestion[] = [
  {
    id: "slow-loop", steps: [3],
    q: "A recycle returns almost everything it makes, with loop gain a = 0.95.  How many passes of direct "
      + "substitution reduce the error by a factor 1e-6?",
    options: ["14", "68", "270", "27"],
    correct: 2,
    feedback: "The error after k passes is a^k times the initial error, so k = ln(1e-6)/ln(0.95) = "
      + "-13.82/-0.0513 = 269.4, which rounds up to 270 passes.  Every pass re-solves every unit of "
      + "the plant, which is the economic case for an accelerator.",
  },
  {
    id: "secant-slope", steps: [4],
    q: "On the previous pass one tear variable was x = 1.0 and the plant returned G = 1.0; on the current "
      + "pass x = 2.0 and G = 1.5.  Where does Wegstein's unclamped step place the next assumption, "
      + "and where does direct substitution?",
    options: ["Wegstein 0.5, direct 1.5", "Wegstein 1.0, direct 1.5", "Wegstein 1.5, direct 1.0",
      "Wegstein 2.0, direct 1.5"],
    correct: 1,
    feedback: "s = (1.5 - 1.0)/(2.0 - 1.0) = 0.5 and q = s/(s - 1) = -1, so x_next = q x + (1 - q) G = "
      + "-2.0 + 2 (1.5) = 1.0.  The two points lie on G(x) = 0.5 x + 0.5, whose fixed point is x = 1: the "
      + "linear fixed point is solved exactly.  Direct substitution takes G = 1.5.",
  },
  {
    id: "clamp-binding", steps: [6],
    q: "A secant slope s = 0.98 is measured on a variable with x = 1.0 and G(x) = 0.9, and the engine's "
      + "recycle clamp q in [-1, 0] applies.  What is the next assumption?",
    options: ["-4.0", "0.9", "0.8", "1.1"],
    correct: 2,
    feedback: "The unclamped coefficient is s/(s - 1) = 0.98/(-0.02) = -49, which would give x_next = "
      + "-49 (1.0) + 50 (0.9) = -4.0.  The clamp holds q at -1, so x_next = -1.0 + 2 (0.9) = 0.8: a step "
      + "twice as long as direct substitution (0.9), and the longest the clamp allows.",
  },
  {
    id: "positive-q", steps: [4, 6],
    q: "The linear loop G(x) = 2x - 2 is started at x = 5.  The first pass is direct substitution; the "
      + "second is an unclamped Wegstein step.  What is the second iterate, and what would direct "
      + "substitution have given?",
    options: ["Wegstein 14, direct 8", "Wegstein 8, direct 14", "Wegstein 5, direct 14",
      "Wegstein 2, direct 14"],
    correct: 3,
    feedback: "The first pass gives x = G(5) = 8 and G(8) = 14.  The secant slope is (14 - 8)/(8 - 5) = 2, "
      + "so q = 2/(2 - 1) = 2 and x_next = 2 (8) + (1 - 2)(14) = 2, the fixed point.  Direct substitution "
      + "gives G(8) = 14 and diverges.  The engine's clamp q_max = 0 replaces the positive q by 0 and "
      + "takes direct substitution here.",
  },
  {
    id: "units-and-coupling", steps: [5, 7],
    q: "On a tear holding a temperature the secant slope in kelvin is s = 0.6 and q = -1.5.  The same "
      + "iteration is run with the temperature expressed in degrees Celsius.  What are s and q?",
    options: ["s = 0.0022, q = -0.0033", "s = 0.6, q = -1.5, both unchanged",
      "s = 0.6, q = -1.5 + 273.15", "s = 0.6, q = 0 because the unit is not kelvin"],
    correct: 1,
    feedback: "The change of unit x -> x - 273.15 subtracts the same constant from the numerator and the "
      + "denominator of the secant, which are both differences, so s is unchanged and so is q = s/(s - 1) "
      + "= 0.6/(-0.4) = -1.5.  The scalar secants are blind to the coupling between variables; the unit "
      + "is not a coupling.",
  },
  {
    id: "stopping-test", steps: [8],
    q: "A Wegstein run changes the tear by 2e-5 kmol/s in the flow (flow near 1e-4 kmol/s) and 3e-3 K in "
      + "the temperature in the last pass.  With recycleTol = 5e-3, is the unscaled test satisfied, and "
      + "by what fraction did the flow change?",
    options: ["Satisfied; the flow changed by 20 %", "Satisfied; the flow changed by 0.002 %",
      "Not satisfied; the flow changed by 20 %", "Not satisfied; the flow changed by 0.002 %"],
    correct: 0,
    feedback: "The unscaled norm is sqrt((2e-5)^2 + (3e-3)^2) = 3.0e-3, below 5e-3, so the test passes "
      + "although the flow moved by 2e-5/1e-4 = 20 %: the temperature entry dominates the sum.  The "
      + "Newton branch divides each residual by a characteristic scale and would reject this step.",
  },
  {
    id: "clamp-estimate", steps: [4, 6, 9],
    q: "The change of the tear per pass under direct substitution decays with ratio 0.60.  Treating that "
      + "ratio as the loop gain, what coefficient q does the secant ask for, and what does the "
      + "engine's default clamp do to it?",
    options: ["q = -0.6, not clamped", "q = -2.5, clamped to -1", "q = -1.5, not clamped",
      "q = -1.5, clamped to -1"],
    correct: 3,
    feedback: "q = a/(a - 1) = 0.6/(-0.4) = -1.5, below the lower bound of the engine's recycle clamp, so "
      + "q = -1 is used: w = 1 - q = 2, a step twice the direct one, where the linear loop would "
      + "land exactly with w = 1/(1 - a) = 2.5.",
  },
];

export const WEGSTEIN_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Fixed-point form of a recycle",
    body: "A recycle has no first unit.  A sequential simulator cuts one stream, the tear, assumes its "
      + "state x, solves the units once in order and obtains the stream G(x) that returns to the cut.  "
      + "G has no formula: it is a reactor, a flash and a splitter run in order.  The plant is "
      + "consistent when the returned state equals the assumed one, x = G(x), which is the same as a "
      + "zero of the tear residual r(x) = G(x) - x.  The fixed-point form is the one that direct "
      + "substitution and Wegstein's method use; the residual form is the one {@newton-method|Newton's method} uses "
      + "(Westerberg, Hutchison, Motard and Winter 1979, Process Flowsheeting).",
    derivation: [
      { step: "One complete pass through the flowsheet turns the assumed tear into its consequence.",
        eq: String.raw`x_\mathrm{assumed} \;\longrightarrow\; \text{one sweep} \;\longrightarrow\; G(x_\mathrm{assumed})`},
      { step: "The plant is consistent when the consequence agrees with the assumption.",
        eq: String.raw`x = G(x)`},
      { step: "Equivalently, a root of the tear residual.",
        eq: String.raw`r(x) = G(x) - x = 0`},
    ],
    formula: String.raw`x = G(x) \qquad \text{equivalently} \qquad r(x) = G(x) - x = 0`,
    where: [
      { sym: "x", means: "the tear vector: the assumed state of the cut stream, one number per independent coordinate" },
      { sym: "G", means: "one complete pass through the flowsheet in declared order: the map from the assumed tear to the returned tear" },
      { sym: "r", means: "the tear residual: the returned stream minus the assumed one; zero at the answer" },
      { sym: "x_\\mathrm{assumed}", means: "the tear vector as handed to the plant, written where it is an assumption rather than an answer" },
    ],
    note: "In the engine: the flattened units run in declared order and are never sorted "
      + "topologically, so the sweep is the walk of the flowsheetDict.  The choice of the cut "
      + "belongs to the case (see the {@tear-stream|tear-streams} chapter).",
  },
  {
    n: 2,
    title: "The tear vector",
    body: "A process stream carries a total flow, a composition, a temperature, a pressure and a phase "
      + "split.  The phase split follows from a flash and is not torn.  The pressure is torn: a loop "
      + "whose units change the pressure has a steady state only if the pressure that returns equals "
      + "the pressure handed in.  The Wegstein branch of the engine packs, per torn stream, the total "
      + "flow, every mole fraction, the temperature and the pressure in bar.  That is one number more "
      + "than the stream has independent content, because the fractions sum to one; the unpacking step "
      + "renormalises them onto that sum.  The Newton branch avoids the redundancy by tearing on "
      + "component molar flows, followed by the temperature and the pressure in pascals.",
    derivation: [
      { step: "The Wegstein branch packs the total flow, every mole fraction, the temperature and the "
          + "pressure, per torn stream.",
        eq: String.raw`x = ( F,\ z_1,\ z_2,\ \ldots,\ z_{N_c},\ T,\ P )`},
      { step: "The fractions are redundant and are renormalised at each unpacking.",
        eq: String.raw`z_1 + z_2 + \ldots + z_{N_c} = 1`},
      { step: "The Newton branch tears on component molar flows, which are mutually independent; the "
          + "total and the fractions are recovered afterwards.",
        eq: String.raw`x = ( F_1,\ \ldots,\ F_{N_c},\ T,\ P ), \qquad F_i = F z_i`},
    ],
    formula: String.raw`\begin{array}{lll}
\text{Wegstein} & x = ( F,\ z_1,\ \ldots,\ z_{N_c},\ T,\ P ) & N_c + 3 \text{ numbers}\\
\text{Newton} & x = ( F_1,\ \ldots,\ F_{N_c},\ T,\ P ) & N_c + 2 \text{ numbers}
\end{array}`,
    where: [
      { sym: "F", means: "total molar flow of the torn stream", unit: "kmol/s" },
      { sym: "z_i \\,/\\, z_1 \\,/\\, z_2 \\,/\\, z_{N_c}", means: "mole fraction of component i in the torn stream, numbered 1 to Nc; dimensionless, summing to 1" },
      { sym: "F_i \\,/\\, F_1 \\,/\\, F_{N_c}", means: "molar flow of component i alone, numbered 1 to Nc", unit: "kmol/s" },
      { sym: "T", means: "temperature of the torn stream", unit: "K" },
      { sym: "P", means: "pressure of the torn stream (bar in the Wegstein vector; the Newton vector packs it in pascals)", unit: "bar" },
      { sym: "N_c", means: "number of components in the flowsheet" },
    ],
    note: "In the engine: src/unitOperations/flowsheet/Flowsheet.cpp:2007-2040 (the Wegstein packing, "
      + "the pressure in bar at Flowsheet.cpp:2021, the renormalisation at Flowsheet.cpp:2075); Flowsheet.cpp:4055-4064 (the Newton packing, "
      + "the pressure in pascals at Flowsheet.cpp:4062).  A vector mixes a flow of order 1e-4 kmol/s, fractions "
      + "of order 1, a temperature near 360 K and a pressure of a few bar.",
  },
  {
    n: 3,
    title: "Direct substitution and the loop gain",
    body: "Direct substitution accepts the returned stream as the next assumption.  Close to the "
      + "fixed point G is replaced by its tangent, G(x* + u) = x* + a u, where a = G'(x*) is the loop "
      + "gain and u = x - x* the error; the error is multiplied by a at every pass.  The iteration "
      + "converges if and only if |a| < 1, and the number of passes for a given accuracy grows without "
      + "bound as |a| approaches 1: a loop that recycles most of what it makes needs hundreds of "
      + "passes, each of which re-solves every flash, reactor and column of the plant.  The criterion "
      + "is the contraction condition of successive substitution (Burden and Faires, Numerical "
      + "Analysis, section on fixed-point iteration).",
    derivation: [
      { step: "Accept the consequence as the next assumption.",
        eq: String.raw`x_\mathrm{next} = G(x)`},
      { step: "Write the error against the answer and linearise G about it; the next error is the "
          + "current one multiplied by the slope.",
        eq: String.raw`e_\mathrm{next} = a\, e, \qquad a = G'(x^{*})`},
      { step: "The error is geometric.",
        eq: String.raw`e_k = a^k e_0`},
      { step: "The passes needed to reduce the error by a factor epsilon follow by taking "
          + "logarithms.",
        eq: String.raw`k = \frac{\ln \varepsilon}{\ln a}`},
    ],
    formula: String.raw`x_\mathrm{next} = G(x) \qquad e_k = a^k e_0 \qquad k = \frac{\ln \varepsilon}{\ln a}`,
    where: [
      { sym: "e \\,/\\, e_k \\,/\\, e_\\mathrm{next} \\,/\\, e_0", means: "the error: the distance of the assumption from the fixed point, at sweep k, one sweep on, and at the first guess" },
      { sym: "a", means: "the loop gain: the slope of G at the fixed point; the loop contracts for |a| < 1" },
      { sym: "k", means: "the sweep counter: each k is one complete pass through every unit of the plant" },
      { sym: "x_\\mathrm{next}", means: "the assumption handed to the next sweep" },
      { sym: "x^{*}", means: "the fixed point of the plant" },
      { sym: "\\varepsilon", means: "the factor by which the error is to be reduced" },
    ],
    note: "A sweep re-solves every unit of the plant, so the sweep count is the cost of a recycle.",
  },
  {
    n: 4,
    title: "Wegstein: two points make a line",
    body: "After two passes two points of the curve y = G(x) are known.  Wegstein's method (Wegstein 1958, "
      + "Comm. ACM 1(6), 9-13) treats the straight line through them as G.  The fixed-point equation "
      + "of a line is linear and has a closed-form solution, which becomes the next assumption.  The "
      + "slope s of the line is the secant slope; the solution is written with the coefficient q = "
      + "s/(s - 1) as a weighted mean of the assumption and its image.  With q = 0 the step is direct "
      + "substitution; q = -1 gives a step twice as long; q = 1 - w makes the update the relaxation "
      + "of the relaxation chapter with factor w.  For a monotonically contracting direction "
      + "(0 < s < 1) q is negative; an oscillating but contracting one (-1 < s < 0) asks for a small "
      + "positive q between 0 and 1/2; a slope above 1 asks for q above 1.  On a linear loop the line "
      + "is G itself and the step lands on the fixed point; on a real sweep it is an estimate.",
    derivation: [
      { step: "The secant slope through the last two passes.  Numerator and denominator are differences "
          + "of the same quantity, so s is dimensionless.",
        eq: String.raw`s = \frac{G(x_k) - G(x_\mathrm{prev})}{x_k - x_\mathrm{prev}}`},
      { step: "The line through the current point with that slope; its fixed point solves x = line(x).",
        eq: String.raw`x = G(x_k) + s\,( x - x_k ) \quad \Rightarrow \quad x\,(1 - s) = G(x_k) - s\, x_k`},
      { step: "Write the solution as a weighted mean of x_k and G(x_k), which defines q.",
        eq: String.raw`x_\mathrm{next} = \frac{G(x_k) - s\, x_k}{1 - s} = q\, x_k + (1 - q)\, G(x_k), \qquad q = \frac{s}{s - 1}`},
    ],
    formula: String.raw`x_\mathrm{next} = q\, x_k + (1 - q)\, G(x_k) \qquad q = \frac{s}{s - 1}`,
    where: [
      { sym: "s", means: "the secant slope through the last two passes: the estimate of the loop gain, dimensionless" },
      { sym: "q", means: "the Wegstein coefficient: the weight kept on the current assumption; q = 0 is direct substitution, q = -1 a step twice as long" },
      { sym: "x_\\mathrm{prev}", means: "the assumption used on the previous pass: the second point of the secant" },
      { sym: "x_k", means: "the assumption used on the current pass" },
    ],
    note: "In the engine: src/solver/Wegstein.cpp:51-96 (Wegstein::step; the secant at :80, the "
      + "coefficient at :85).  The first call has no history and is direct substitution.  Wegstein "
      + "is the recycle accelerator of the sequential-modular simulators of the 1960s and 1970s; the "
      + "default of Choupo is Newton.",
  },
  {
    n: 5,
    title: "One secant per variable and the invariance to units",
    body: "The tear vector holds a flow, mole fractions, a temperature and a pressure.  Wegstein's "
      + "method does not form a step direction in that vector.  It applies the scalar recursion of the "
      + "previous section separately to every entry: the flow has its own secant and coefficient, "
      + "each mole fraction has its own, the temperature and the pressure have their own.  Entry i "
      + "reads entry i alone.  The secant of a variable is a ratio of two differences of that variable "
      + "and of its image, so a change of its unit, an affine map x -> A x + B, multiplies numerator "
      + "and denominator by A and cancels B: s, q and the whole trajectory are unchanged.  No common "
      + "step length exists, so there is no scale to choose between 1e-4 kmol/s and 360 K.",
    derivation: [
      { step: "One secant per variable, formed from that variable's own history.",
        eq: String.raw`s_i = \frac{g_i(x_k) - g_i(x_\mathrm{prev})}{x_{i,k} - x_{i,\mathrm{prev}}}`},
      { step: "One coefficient and one update per variable.",
        eq: String.raw`x_{i,\mathrm{next}} = q_i\, x_{i,k} + (1 - q_i)\, g_i(x_k)`},
      { step: "A change of unit is an affine map; the image rescales in the same way.",
        eq: String.raw`x_i \to A\, x_i + B \qquad \text{implies} \qquad g_i \to A\, g_i + B`},
      { step: "Numerator and denominator of the secant both pick up the factor A, and B cancels in "
          + "each difference.",
        eq: String.raw`s_i \to \frac{A\, \Delta g_i}{A\, \Delta x_i} = s_i`},
    ],
    formula: String.raw`\begin{aligned}
s_i &= \frac{g_i(x_k) - g_i(x_\mathrm{prev})}{x_{i,k} - x_{i,\mathrm{prev}}}\\[4pt]
x_{i,\mathrm{next}} &= q_i\, x_{i,k} + (1 - q_i)\, g_i(x_k)
\end{aligned}`,
    where: [
      { sym: "x_{i}", means: "the value of tear variable i", unit: "-" },
      { sym: "i", means: "the index of an entry of the tear vector" },
      { sym: "x_{i,k} \\,/\\, x_{i,\\mathrm{prev}} \\,/\\, x_{i,\\mathrm{next}}", means: "entry i of the tear vector at the current step, at the previous one, and in the estimate being built" },
      { sym: "s_i", means: "the secant slope of variable i alone" },
      { sym: "q_i", means: "the Wegstein coefficient of variable i alone" },
      { sym: "g_i", means: "entry i of the sweep's answer G(x): what the plant returns for that one variable" },
      { sym: "A", means: "the multiplier of an affine change of unit (3600 for kmol/s to kmol/h)" },
      { sym: "B", means: "the offset of an affine change of unit (-273.15 for kelvin to degrees Celsius)" },
      { sym: "\\Delta g_i \\,/\\, \\Delta x_i", means: "the differences of the returned and of the assumed value of variable i between the last two passes" },
    ],
    note: "In the engine: src/solver/Wegstein.cpp:71-92 (the loop reads entry i alone); Wegstein.cpp:66 (epsX = 1e-14, "
      + "an absolute threshold in the variable's own unit below which the variable counts as not "
      + "moved and keeps q = 0).  The threshold is the one place where the unit enters: a step of "
      + "5e-15 in one unit system is 1.8e-11 in a unit 3600 times larger, and only the second forms a "
      + "secant.  The engine packs the Wegstein tear always in kmol/s, K and bar "
      + "(Flowsheet.cpp:2017-2022); the unit selector of the figure is a question about the "
      + "method, and the comparison below runs the iteration in the selected units as a separate "
      + "computation.",
  },
  {
    n: 6,
    title: "The clamp on the coefficient",
    body: "The secant is an estimate, and a poor estimate makes a dangerous step.  A slope just below 1 "
      + "gives a very large negative q, which throws the iterate far outside the region where the "
      + "line describes the plant; a slope above 1 gives a q above 1, a reversed step that lands on the "
      + "answer of a linear loop (G(x) = 2x - 2 from x = 5: direct substitution goes to 8, Wegstein "
      + "to 2) but on a non-linear sweep is more often a local accident of the path than a repelling "
      + "loop.  The coefficient is therefore clamped to [q_min, q_max].  Two further cases are handled by "
      + "name: a variable that did not move between passes has no slope and keeps q = 0, and a slope "
      + "within 1e-10 of 1 gives a line parallel to the diagonal, which meets it nowhere, and also "
      + "keeps q = 0.  A third guard withholds a step toward a non-positive value for entries that must "
      + "stay positive, such as the pressure.",
    derivation: [
      { step: "The coefficient is the secant's value restricted to the interval.",
        eq: String.raw`q = \operatorname{clamp}\!\left( \frac{s}{s - 1},\ q_\mathrm{min},\ q_\mathrm{max} \right)`},
      { step: "With q_max = 0 every positive coefficient falls back to direct substitution: the "
          + "reversed step of a slope above 1 and the mild damping (0 < q < 1/2) of a slope between -1 "
          + "and 0 are both replaced by q = 0.  Direct substitution converges only where |G'| < 1.",
        eq: String.raw`q_\mathrm{max} = 0 \;\Rightarrow\; q \le 0`},
      { step: "The lower bound limits the reach: with the update x_next = q x + (1 - q) G the step is "
          + "(1 - q) times the direct one.",
        eq: String.raw`q_\mathrm{min} = -1 \;\Rightarrow\; \text{at most twice the direct step}, \qquad q_\mathrm{min} = -5 \;\Rightarrow\; \text{at most six times}`},
    ],
    formula: String.raw`\begin{aligned}
q &= \operatorname{clamp}\!\left( \frac{s}{s - 1},\ q_\mathrm{min},\ q_\mathrm{max} \right)\\[4pt]
\text{recycle defaults:}\quad & q_\mathrm{min} = -1, \qquad q_\mathrm{max} = 0
\end{aligned}`,
    where: [
      { sym: "q_\\mathrm{min}", means: "the most negative coefficient allowed: the limit on the reach of the extrapolation" },
      { sym: "q_\\mathrm{max}", means: "the largest coefficient allowed; zero refuses every positive coefficient" },
    ],
    note: "In the engine: the Wegstein class defaults to [-5, 0] (src/solver/Wegstein.H:74-75); the "
      + "recycle loop constructs it with [-1, 0] (src/unitOperations/flowsheet/Flowsheet.cpp:3798-3799), "
      + "so a recycle that declares nothing runs at the gentler clamp.  The two guards of the "
      + "degenerate cases are at src/solver/Wegstein.cpp:74-80 and the positivity guard at Wegstein.cpp:88-92.  "
      + "A cut is announced: at verbosity 1 the run prints \"q clamped to [q_min, q_max] in N of M "
      + "updates on tear X\" when the loop closes, and at verbosity 2 a line in every iteration that "
      + "cut one.",
  },
  {
    n: 7,
    title: "Coupling and the cost of Newton's Jacobian",
    body: "Independence of the scalar secants gives the invariance of the previous section and also "
      + "defines what the method ignores.  The secant of variable i measures the response of g_i to a "
      + "change of x_i along the path the iteration took, in which every other variable moved too; it "
      + "equals the partial derivative only if the other variables stood still.  The coupling between "
      + "variables contaminates the slope.  Newton's method forms the whole {@jacobian|Jacobian} of the residual "
      + "and solves for all corrections together, so on a linear map it lands in one step at any "
      + "coupling.  The Jacobian is built by central finite differences, two sweeps per variable, "
      + "against one sweep per step for Wegstein whatever the length of the vector.",
    derivation: [
      { step: "Wegstein has one number per variable: a secant along one path.",
        eq: String.raw`s_i \approx \frac{\partial g_i}{\partial x_i} \quad \text{only if the other entries are constant along the path}`},
      { step: "Newton has every cross-term, so a change of one variable feeding another is accounted for.",
        eq: String.raw`J = \frac{\mathrm{d}G}{\mathrm{d}x} - I, \qquad J\, \mathrm{d}x = -r`},
      { step: "The Jacobian costs two sweeps per tear variable.",
        eq: String.raw`\text{Newton: } 2 (N_c + 2) \text{ sweeps per Jacobian and tear;} \qquad \text{Wegstein: } 1 \text{ sweep per step}`},
    ],
    formula: String.raw`J = \frac{\mathrm{d}G}{\mathrm{d}x} - I \qquad J\, \mathrm{d}x = -r`,
    where: [
      { sym: "J", means: "the Jacobian of the tear residual: how every returned variable responds to every assumed one" },
      { sym: "\\mathrm{d}G/\\mathrm{d}x", means: "the matrix of partial derivatives of the sweep: entry (i, j) is the change of returned variable i per unit change of assumed variable j" },
      { sym: "I", means: "the identity matrix" },
      { sym: "\\mathrm{d}x", means: "the Newton step: the correction added to the tear vector" },
    ],
    note: "In the engine: src/solver/NewtonND.cpp:196-265 (central differences; a variable at a bound is "
      + "differenced on one side only, so 2 (N_c + 2) is the usual count).  The coupling knob of "
      + "the figure sets the off-diagonal entries of the toy map; at zero the loop is two independent "
      + "scalar problems.",
  },
  {
    n: 8,
    title: "The stopping test and its scaling",
    body: "The step is invariant to units; the stopping test is not.  The Wegstein branch stops when the "
      + "Euclidean norm of the change of the packed tear vector falls below recycleTol.  The norm adds "
      + "a flow in kmol/s, mole fractions, a temperature in kelvin and a pressure in bar in quadrature "
      + "with no scaling, so a temperature entry of order 360 outweighs a flow entry of order 1e-4 by "
      + "six orders of magnitude, and a run can satisfy the test with the temperature converged to six "
      + "digits and the recycle flow still several percent from its fixed point.  The pressure is "
      + "carried in bar for the same reason: in pascals it would outweigh every other entry.  The "
      + "Newton branch divides each residual by a characteristic scale of its variable.  The "
      + "convergence curves published by the engine are two physical residuals, the recycle mass "
      + "imbalance and the recycle energy imbalance, each divided by what enters the plant.",
    derivation: [
      { step: "The Wegstein test: one unscaled norm over the mixed vector.",
        eq: String.raw`\lVert G(x) - x \rVert_2 < \mathrm{recycleTol}`},
      { step: "The Newton test divides each residual entry by the characteristic size of its variable "
          + "(the tear's total flow for a flow, the temperature for the temperature, the pressure for "
          + "the pressure).",
        eq: String.raw`r_i = \frac{g_i(x) - x_i}{\mathrm{scale}_i}`},
    ],
    formula: String.raw`\begin{aligned}
\text{Wegstein test}\quad & \lVert G(x) - x \rVert_2 < \mathrm{recycleTol} \qquad \text{(unscaled)}\\
\text{Newton test}\quad & \lVert r \rVert < \mathrm{recycleTol}, \qquad r_i = \frac{g_i(x) - x_i}{\mathrm{scale}_i}
\end{aligned}`,
    where: [
      { sym: "\\mathrm{recycleTol}", means: "the convergence tolerance the case declares for the recycle, in system/solverDict" },
      { sym: "\\mathrm{scale}_i", means: "the characteristic size of variable i, which makes each residual entry dimensionless before the entries are compared" },
      { sym: "r_i", means: "entry i of the tear residual after division by its scale" },
    ],
    note: "In the engine: Flowsheet.cpp:3914 (the Wegstein test), the norm at Flowsheet.cpp:2111-2120, the pressure "
      + "in bar at Flowsheet.cpp:2016-2021; the Newton scales at Flowsheet.cpp:4119-4138, applied at Flowsheet.cpp:4195, with the engine's own "
      + "comment on the latent under-convergence of the unscaled test at Flowsheet.cpp:4121-4122; the physical "
      + "residuals at Flowsheet.cpp:2127-2132.",
  },
  {
    n: 9,
    title: "Wegstein in the engine: keys and a measured recycle",
    body: "In a case's system/solverDict, `recycleSolver Wegstein;` selects the accelerator, "
      + "`recycleWegsteinQmin` and `recycleWegsteinQmax` set the clamp (defaults -1 and 0), and "
      + "`recycleTol` and `recycleMaxIter` set the stop; exceeding the iteration cap is a failed "
      + "solve.  The engine stops on the keys by name when q_min exceeds q_max.  The engine publishes "
      + "neither the secant slope nor the coefficient; it prints the change of the tear vector per pass "
      + "and, per tear, how often the clamp cut a coefficient.  The tutorial recycle process03_recycle "
      + "(a mixer, a CSTR, an isothermal flash and a splitter returning 60 % of the liquid) is solved "
      + "below under direct substitution and under Wegstein at three clamps; the pass counts, the "
      + "decay ratio and the clamp counts are read from the engine's log.",
    note: "The change per pass printed by the engine, |Δtear|_2 = |G(x) - x|_2 over the packed vector, "
      + "equals |a - 1| times the error on a linear one-variable loop, so its ratio from pass to pass "
      + "is the loop gain.  On several coupled variables the slowest mode governs the ratio.",
  },
];

export const WEGSTEIN_LIMITS: readonly LessonLimit[] = [
  {
    id: "no-q-published",
    title: "Secant slope and coefficient of the engine",
    body: "Wegstein::lastQ() exists and its comment marks it for logging (src/solver/Wegstein.H:98-99), "
      + "but the recycle loop prints it nowhere.  The per-variable slopes and coefficients of the "
      + "figure are therefore computed by this chapter's TypeScript transcription of Wegstein::step "
      + "(the same recursion and the same epsilons, except the positivity guard, which the toy "
      + "lacks since it has no pressure) over a two-variable linear map declared in full; the map is "
      + "not a Choupo model.  What the run prints is the count of cuts by the clamp.",
  },
  {
    id: "linear-toy",
    title: "Linear toy map",
    body: "A real sweep is non-linear and its secants vary along the iteration.  On the toy the secant "
      + "equals the slope exactly once there is a history and Newton's Jacobian is exact, so Newton "
      + "lands in one step; the sweep counts measure the price of the missing cross-terms and are "
      + "not predictions for a plant.  The engine section runs a real recycle.",
  },
  {
    id: "clamp-keys",
    title: "Clamp keys of the engine panel",
    body: "recycleWegsteinQmin and recycleWegsteinQmax are engine keys read from the solverDict.  The "
      + "witness case carries them commented out, and the engine runs below append them to the "
      + "solverDict.  Counted on the corpus on 2026-11-19: seven cases select recycleSolver Wegstein "
      + "and four declare the clamp (swro01 -5, evaporator05 -0.7, membrane27 -100, rankine02 0).",
  },
  {
    id: "state-not-torn",
    title: "Quantities carried by the tear",
    body: "The packing carries a flow, a composition, a temperature and a pressure and leaves the phase "
      + "split out (src/unitOperations/flowsheet/Flowsheet.cpp:2007-2040 and src/unitOperations/flowsheet/Flowsheet.cpp:2049-2111).  The pressure "
      + "has been a tear variable since DEV.md 4c C186 (5).  The vapour fraction of a torn stream is "
      + "whatever the previous sweep left on it, which the engine's Newton side calls the phase proxy "
      + "(Flowsheet.cpp:4579-4580); only at convergence is the state one the whole plant agrees on.",
  },
  {
    id: "not-selection",
    title: "Choice of the tear",
    body: "This chapter closes a tear that has been declared.  The engine detects every cycle and "
      + "names an undeclared one; the choice of the cut belongs to the case, and the tear-streams "
      + "chapter treats it.",
  },
  {
    id: "one-tear",
    title: "Several tears in one vector",
    body: "The toy has one cut with two coordinates.  A flowsheet may declare several tears, each "
      + "contributing its flow, mole fractions, temperature and pressure to one vector (the "
      + "evaporator case of the corpus tears two streams).  The recursion remains one scalar problem "
      + "per entry, and the unscaled norm of the stopping test has more entries in which a poorly "
      + "converged variable can hide.",
  },
];
