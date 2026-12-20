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
  The relaxation chapter, as DATA (C535, handbook form), so that the
  arithmetic it states can be recomputed against `relaxationMath` in
  tests/relaxation.test.ts.

  THE CHAPTER.  Nine sections, each titled by its quantity or method: the
  loop gain of direct substitution, relaxation, the range of convergent
  factors, the optimal factor, Wegstein's method as relaxation, Newton's
  method with a line search, segregated solvers, inexact inner solves, and
  the engine's keys with a measured recycle.  The recycle is the fixed point
  problem x = G(x); the central relation is the effective slope
  1 - w + w a, derived in the second section.

  The first eight sections work on a ONE-variable linear loop declared in
  relaxationMath; it is not a Choupo model.  The last section and its
  examples are the engine solving process03_recycle under
  `recycleSolver directSubstitution; recycleRelaxation w;`.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's opening paragraph: its summary. */
export const RELAXATION_OPENING = "A recycle is a fixed-point problem x = G(x): the plant G maps a guessed "
  + "tear stream to the stream it returns, and the answer is the guess that returns itself.  Direct "
  + "substitution multiplies the error by the loop gain a at every pass and converges only for |a| < 1.  "
  + "Relaxation takes a fraction w of each step, which replaces a by the effective slope 1 - w + w a: a "
  + "factor below 1 brings a gain below -1 inside the convergent range, and no positive factor helps a "
  + "gain of 1 or more.  The optimal factor of a linear loop is 1/(1 - a); Wegstein's method estimates "
  + "it from the last two passes, and Newton's method uses the whole slope with a line search.  The "
  + "figures work on a one-variable linear loop; the last section is the engine solving a recycle of "
  + "the tutorial set at three factors.";

export const RELAXATION_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Direct substitution and the loop gain",
    defines: [
      { id: "loop-gain", name: "Loop gain of a recycle",
        terms: ["loop gain of a recycle", "loop gain"],
        not: ["valve gain and loop gain", "the loop gain can be multiplied", "contribution to the loop gain",
          "give the loop gain", "proportionally higher loop gain", "the loop gain may grow",
          "the loop gain should not vary", "a loop gain K Kp", "other loop gains", "closed-loop gain", "open-loop gain"] },
    ],
    body: "A recycle has no first unit, so a sequential simulator cuts one stream (the tear), assigns a "
      + "guess x, solves the units once in order and obtains the stream G(x) that returns to the cut.  "
      + "The converged state x* satisfies x* = G(x*).  {@fixed-point-iteration|Direct substitution} takes G(x) as the next guess.  "
      + "Close to x*, G is replaced by its tangent, G(x* + u) = x* + a u, where the slope a = G'(x*) is "
      + "the loop gain; the error u = x - x* is then multiplied by a at every pass.  The iteration "
      + "converges if and only if |a| < 1.  A positive gain approaches x* from one side, a negative gain "
      + "alternates in sign.  The condition is the contraction condition of successive substitution "
      + "(Burden and Faires, Numerical Analysis, section 2.2 on fixed-point iteration), applied to a torn "
      + "recycle (Westerberg, Hutchison, Motard and Winter 1979, Process Flowsheeting).  The loop is "
      + "drawn on the cobweb figure above: the staircase between the curve y = G(x) and the diagonal "
      + "y = x.",
    derivation: [
      { step: "The converged state is the guess that the plant returns unchanged.",
        eq: String.raw`x^{*} = G\!\left(x^{*}\right)`},
      { step: "Write the guess as x* + u and keep the first-order term of G (exact for a linear loop).",
        eq: String.raw`G(x^{*} + u) \approx x^{*} + a\,u`},
      { step: "Direct substitution hands G back as the next guess, so the error after one pass is the "
          + "gain times the error before it.",
        eq: String.raw`u_{k+1} = a\,u_{k} \quad\Rightarrow\quad u_{k} = a^{k}\,u_{0}`},
    ],
    formula: String.raw`u_{k+1} = a\,u_{k} \qquad \text{converges} \iff |a| < 1`,
    where: [
      { sym: "u_{k+1}", means: "the error after pass k+1", unit: "-" },
      { sym: "x", means: "the guess for the {@tear-stream|tear stream} (one number in the figures)" },
      { sym: "G", means: "one pass through the plant: the map from the guess to the returned stream" },
      { sym: "x^{*}", means: "the converged state: the guess that G returns unchanged" },
      { sym: "u", means: "the error x - x*" },
      { sym: "u_{k}", means: "the error after pass k" },
      { sym: "a", means: "the loop gain, the slope G'(x*): the fraction of an error that survives one trip round the loop", unit: "-" },
      { sym: "k", means: "the pass number" },
    ],
    note: "In the engine: the tear vector, the packing of G(x) and the convergence test "
      + "|G(x) - x|_2 < recycleTol are in src/unitOperations/flowsheet/Flowsheet.cpp:3919 "
      + "(the change of the whole vector, flows and temperature together; see Limits).",
  },
  {
    n: 2,
    title: "Relaxation",
    body: "Relaxation moves a fraction w of the way from the old guess to the returned stream: "
      + "x+ = (1 - w) x + w G(x).  The factor w = 1 is direct substitution; w < 1 is under-relaxation, "
      + "w > 1 over-relaxation.  The relaxed iteration is direct substitution on a different map, "
      + "H(x) = (1 - w) x + w G(x), and its slope, the effective slope, replaces the loop gain in the "
      + "convergence condition.  The same device is the under-relaxation of segregated equation solvers "
      + "(Patankar 1980, Numerical Heat Transfer and Fluid Flow, chapter 6) and of the recycle "
      + "iterations of Westerberg et al. (1979).",
    derivation: [
      { step: "Move a fraction w of the way from the old guess to the returned stream.",
        eq: String.raw`x_{k+1} = (1 - w)\,x_{k} + w\,G(x_{k})`},
      { step: "In terms of the error, G contributes a u.",
        eq: String.raw`u_{k+1} = (1 - w)\,u_{k} + w\,a\,u_{k}`},
      { step: "Collecting terms, each pass multiplies the error by the effective slope, the loop gain "
          + "drawn toward 1 by the weight 1 - w.",
        eq: String.raw`u_{k+1} = a_{\mathrm{eff}}\,u_{k}, \qquad a_{\mathrm{eff}} = 1 - w + w\,a`},
    ],
    formula: String.raw`a_{\mathrm{eff}} = 1 - w + w\,a \qquad \text{converges} \iff \left|a_{\mathrm{eff}}\right| < 1`,
    where: [
      { sym: "x_{k+1}", means: "the tear value after pass k+1", unit: "-" },
      { sym: "x_{k}", means: "the guess on pass k" },
      { sym: "w", means: "the relaxation factor: the fraction of the step to G(x) that is taken", unit: "-" },
      { sym: "a_{\\mathrm{eff}}", means: "the effective slope: the factor by which one relaxed pass multiplies the error", unit: "-" },
    ],
    note: "The number of passes that reduces the error by a factor 1e-6 is ln(1e-6) / ln|a_eff|, "
      + "rounded up; it is drawn in the error plot as the slope of a straight line on the log axis.",
  },
  {
    n: 3,
    title: "Range of convergent relaxation factors",
    body: "The condition |1 - w + w a| < 1 limits w.  For a gain below 1 the effective slope is "
      + "1 - w (1 - a), which stays above -1 exactly when w < 2/(1 - a): a loop that overshoots "
      + "(a < -1) diverges under direct substitution and converges under a factor below that bound.  "
      + "For a gain of 1 or more, w (1 - a) is zero or negative for every positive w, so the effective "
      + "slope is at least 1 and the error does not shrink: a runaway loop lacks a stable fixed point "
      + "reachable by substitution, and a different method or specification is required.  A negative w, "
      + "a reversed step, does contract such a loop: w = 1/(1 - a) gives a_eff = 0, which is the value "
      + "Wegstein's q = 1 - w > 1 would take and which the engine's clamp on q excludes (Wegstein "
      + "section).  At a = 1 no factor contracts.",
    derivation: [
      { step: "For a < 1 write the slope with the factor alone; the lower bound -1 gives the upper bound "
          + "on w.",
        eq: String.raw`a_{\mathrm{eff}} = 1 - w\,(1 - a) \;>\; -1 \iff w < \frac{2}{1 - a}`},
      { step: "For a gain of 1 or more and any positive w the product w (1 - a) is zero or negative.",
        eq: String.raw`a \ge 1,\ w > 0 \;\Rightarrow\; a_{\mathrm{eff}} = 1 + w\,(a - 1) \;\ge\; 1`},
      { step: "A negative factor reverses the step; for a > 1 it zeroes the slope.",
        eq: String.raw`a > 1:\ \ w = \frac{1}{1 - a} < 0 \;\Rightarrow\; a_{\mathrm{eff}} = 0`},
    ],
    formula: String.raw`a < 1:\ \ 0 < w < \frac{2}{1 - a} \qquad\qquad a \ge 1:\ \ \text{no } w > 0 \text{ converges}`,
    where: [],
    note: "The map in the (a, w) plane draws this band, the region a >= 1 shaded, and the optimal "
      + "factor of the next section as a curve.",
  },
  {
    n: 4,
    title: "Optimal relaxation factor",
    body: "The smaller |a_eff|, the faster the error decays; a_eff = 0 removes it in one pass.  Setting "
      + "a_eff = 0 gives w_opt = 1/(1 - a).  For a gain in (0, 1) this is above 1, an over-relaxation: "
      + "a step longer than the plant's own.  It is at most 1 only for a <= 0.  A real loop's gain is "
      + "unknown before the iteration has run, so w_opt can only be estimated, which is what Wegstein's "
      + "method does.",
    derivation: [
      { step: "Require a zero effective slope.", eq: String.raw`1 - w + w\,a = 0`},
      { step: "Solve for the factor.", eq: String.raw`w_{\mathrm{opt}} = \frac{1}{1 - a}`},
    ],
    formula: String.raw`w_{\mathrm{opt}} = \frac{1}{1 - a} \qquad\qquad w_{\mathrm{opt}} \le 1 \iff a \le 0 \ (\text{for } a < 1)`,
    where: [
      { sym: "w_{\\mathrm{opt}}", means: "the optimal relaxation factor of a linear loop: the one that gives a_eff = 0", unit: "-" },
    ],
    note: "A recycle with several tear variables has several eigenvalues of the iteration matrix in place of "
      + "one a; the slowest governs the asymptotic rate, and the engine example below shows two.",
  },
  {
    n: 5,
    title: "Wegstein's method as relaxation",
    body: "Wegstein's update is x+ = q x + (1 - q) G(x) (Wegstein 1958, Comm. ACM 1(6), 9-13), the "
      + "relaxed update with w = 1 - q.  The method measures the loop gain per variable from the last two "
      + "passes, the secant slope s, and chooses q so that the estimated effective slope is zero: "
      + "q = s/(s - 1), that is w = 1/(1 - s).  On the linear loop s = a exactly and the unclamped method "
      + "reproduces w_opt of the previous section after one pass of history.  The engine clamps q to "
      + "[recycleWegsteinQmin, recycleWegsteinQmax], by default -1 to 0, i.e. w between 1 and 2, so that "
      + "the engine's Wegstein reduces to direct substitution on a loop that needs under-relaxation "
      + "unless the case widens the clamp.  Its first pass is direct substitution.",
    derivation: [
      { step: "Wegstein's update in the engine's symbols (src/solver/Wegstein.cpp:51-96).",
        eq: String.raw`x_{k+1} = q\,x_{k} + (1 - q)\,G(x_{k})`},
      { step: "Match the weight on G with w in Relaxation: the weight on the old guess is 1 - w.",
        eq: String.raw`w = 1 - q`},
      { step: "The secant slope from the last two guesses equals a on a linear loop; the choice that "
          + "zeroes the estimated effective slope gives q = s/(s - 1).",
        eq: String.raw`q = \frac{s}{s - 1} \;\Rightarrow\; w = \frac{1}{1 - s}`},
    ],
    formula: String.raw`w = 1 - q \qquad q = \frac{s}{s - 1} \qquad w = \frac{1}{1 - s}`,
    where: [
      { sym: "q", means: "Wegstein's coefficient: the weight kept on the old guess; q = 0 is direct substitution, q = -1 a step twice as long", unit: "-" },
      { sym: "s", means: "the secant slope: the change of G(x) over the change of x between the last two passes, an estimate of a", unit: "-" },
    ],
    note: "The Wegstein chapter treats the coefficient per variable on a tear holding a flow and a "
      + "temperature.",
    leadsTo: {
      tool: "wegstein",
      toolLabel: "Wegstein acceleration (closing a recycle)",
      stepTitle: "Wegstein: two points make a line",
      body: "The coefficient q as a construction: the secant through the last two guesses meets the "
        + "diagonal at the next iterate.",
    },
  },
  {
    n: 6,
    title: "Newton's method and the line search",
    body: "{@newton-method|Newton's method} uses the whole slope of the {@residual|residual} r(x) = G(x) - x, which is a - 1 on the "
      + "linear loop, and lands on x* in one pass for any a other than 1.  On a nonlinear residual the "
      + "slope is a local model and the full step can overshoot.  A fixed factor would shorten every "
      + "step, including those that need no shortening; the line search tries the full step and shortens "
      + "it only when the residual does not fall enough (the sufficient-decrease condition of Armijo, "
      + "Nocedal and Wright, Numerical Optimization, section 3.1).  The engine's tear Newton takes this "
      + "contract (src/solver/NewtonND.cpp:632, enabled at "
      + "src/unitOperations/flowsheet/Flowsheet.cpp:4209).  The adjustable quantity is a cap on the "
      + "step: no tear unknown moves more than a stated multiple of its scale in one step, "
      + "`recycleMaxStep` (src/unitOperations/flowsheet/Flowsheet.cpp:4211-4229).",
    derivation: [
      { step: "Newton's step for the residual r(x) = G(x) - x, whose slope is a - 1.",
        eq: String.raw`u_{k+1} = u_{k} - \frac{r(u_{k})}{a - 1} = 0`},
      { step: "The line search scales the step by a factor chosen at each iterate; a fixed w would apply "
          + "the same factor at every iterate.",
        eq: String.raw`x_{k+1} = x_{k} + \alpha_{k}\,\Delta x_{k}, \qquad 0 < \alpha_{k} \le 1`},
    ],
    formula: String.raw`x_{k+1} = x_{k} + \alpha_{k}\,\Delta x_{k}`,
    where: [
      { sym: "r", means: "the tear residual G(x) - x" },
      { sym: "\\alpha_{k}", means: "the line-search factor of pass k: 1 when the full step is accepted, smaller when it is shortened", unit: "-" },
      { sym: "\\Delta x_{k}", means: "the full Newton step at pass k" },
    ],
    note: "A declared `recycleMaxStep` is announced in the run log.",
  },
  {
    n: 7,
    title: "Segregated solvers and the fixed factor",
    body: "Segregated CFD solvers (the SIMPLE family) solve one field equation at a time with the "
      + "others held fixed and sweep until the held values stop changing.  The sweep is a fixed-point "
      + "iteration like a recycle, its gain often lies outside the convergent range, and a fixed "
      + "under-relaxation factor is the standard remedy: values of 0.3 for pressure and 0.7 for velocity "
      + "appear in the steady incompressible example of the OpenFOAM user guide, section 4.6.6.  A "
      + "sequential-modular tear loop is the same kind of problem, which is why the engine offers "
      + "`recycleRelaxation` on the tear.  A unit's own equations are solved coupled by Newton with a line "
      + "search in the main (a few units use another solver, such as {@rachford-rice-equation|Rachford-Rice} or the Wang-Henke "
      + "column), so a fixed factor on them would only lengthen the iteration.",
    note: "The three rungs of the tear loop: a factor set by the case (relaxation), a factor estimated "
      + "per variable (Wegstein), the whole slope with a line search (Newton).",
  },
  {
    n: 8,
    title: "Inexact inner solves",
    body: "Where one solve sits inside another, the inner solve needs the precision the outer iteration "
      + "can use at that point.  Early in the outer iteration the guess is far from its answer, so full "
      + "inner precision is work the next outer step discards.  The remedy ties the inner {@convergence-criterion|tolerance} to "
      + "the outer residual and solves to full tolerance only on the last pass.  In Newton's method this "
      + "is the inexact-Newton idea: each linear system is solved until its residual is a fraction eta, "
      + "the forcing term, of the outer residual (Dembo, Eisenstat and Steihaug 1982; Eisenstat and "
      + "Walker 1996, who give rules for choosing eta; Nocedal and Wright, section 11.1).  The "
      + "rate-based packed segment applies the scheme to its outer fixed point, which freezes the {@mass-transfer-coefficient|film "
      + "coefficients}, solves the segment rows by Newton and re-evaluates the coefficients.  Its inner "
      + "Newton stops at the larger of the full tolerance 1e-11 and 1e-3 times the last coefficient "
      + "change, never looser than 1e-6, and the outer loop ends only on a pass at the full tolerance.  "
      + "Measured (dated, not live): on commit ad528a8c48 the four cases ratebased01 to ratebased04 went "
      + "from 1632 to 1216 inner Newton iterations (321 to 239, 407 to 309, 378 to 278, 526 to 390); the "
      + "printed sweep tables agreed to six digits and the largest relative change of a printed number "
      + "was 1.0e-10 (recorded in that commit's message).  "
      + "The {@finite-difference-jacobian|finite-difference} {@jacobian|Jacobian} limits the looseness: a difference of two residuals divided by a "
      + "step h turns residual noise epsilon into a slope error of epsilon over h, so the inner tolerance "
      + "must lie well below h on a step that measures a Jacobian.  The engine's tear Newton builds its "
      + "Jacobian this way, with h of order the square root of machine precision times the unknown's "
      + "scale; Wegstein and direct substitution form no Jacobian.  "
      + "The same scheme one level up, in the recycle loops of whole "
      + "plants, is not built in Choupo: those loops evaluate every unit at its own fixed tolerance.  Measured on six "
      + "plants (dated, not live): a tolerance 100 times looser in every unit would shorten the wall "
      + "time by 0.9 % on the two green-ammonia plants and by at most 24 % on the others, and on the "
      + "acetic plant removed one column Newton iteration of six.  A column restarts from a cold seed at "
      + "every recycle iteration and spends its iterations travelling from the seed to the answer, which "
      + "a tolerance does not shorten; the ammonia plants spend 92-93 % of their time in a reactor "
      + "integrated with a fixed number of steps.  Using a quarter of those steps on every pass but the "
      + "last took the reference plant from 20.4 s to 5.2 s with a change of 1e-8 in the result, on one "
      + "plant whose beds lie near equilibrium, and the tears then converge to the coarse model's fixed "
      + "point; the engine runs every pass on the full step count.  An inexact inner solve pays where "
      + "the inner work is converging, and gives little where it is travelling.",
    derivation: [
      { step: "Inexact Newton (Dembo, Eisenstat and Steihaug 1982): the step s_k reduces the linearised "
          + "residual to a fraction eta_k of the nonlinear one.",
        eq: String.raw`\lVert F(x_{k}) + J_{k}\,s_{k} \rVert \le \eta_{k}\,\lVert F(x_{k}) \rVert`},
      { step: "The engine's rule for a nested fixed point, with the previous outer change c as the size "
          + "of the outer residual.",
        eq: String.raw`\tau_{k} = \min\!\bigl(\tau_{\mathrm{cap}},\ \max(\tau_{\mathrm{full}},\ \eta\,c_{k-1})\bigr)`},
      { step: "A finite-difference step h turns residual noise epsilon into a Jacobian error of order "
          + "epsilon over h.",
        eq: String.raw`\delta J \approx \frac{\varepsilon}{h}, \qquad h = \sqrt{\epsilon_{\mathrm{mach}}}\,\max\!\left(\lvert x_{j} \rvert,\ s_{j}\right)`},
    ],
    formula: String.raw`\tau_{k} = \min\!\bigl(\tau_{\mathrm{cap}},\ \max(\tau_{\mathrm{full}},\ \eta\,c_{k-1})\bigr)`,
    where: [
      { sym: "F", means: "the outer residual vector whose root is sought" },
      { sym: "x_{k}", means: "the outer unknowns at pass k" },
      { sym: "J_{k}", means: "the Jacobian of F at x_k" },
      { sym: "s_{k}", means: "the (inexact) Newton step taken at pass k" },
      { sym: "\\eta_{k}", means: "the forcing term: the fraction of the outer residual that the inner solve removes", unit: "-" },
      { sym: "\\tau_{k}", means: "the tolerance at which the inner solve of pass k stops" },
      { sym: "\\tau_{\\mathrm{cap}}", means: "the loosest tolerance used (1e-6 in the rate-based segment)" },
      { sym: "\\tau_{\\mathrm{full}}", means: "the full tolerance, used on the pass that may end the outer loop (1e-11 in the rate-based segment)" },
      { sym: "\\eta", means: "the factor tying the inner tolerance to the outer change (1e-3 in the rate-based segment)", unit: "-" },
      { sym: "c_{k-1}", means: "the relative change of the outer unknowns on the previous pass" },
      { sym: "\\delta J", means: "the error of a finite-difference Jacobian entry" },
      { sym: "\\varepsilon", means: "the noise in the residual, here the inner solve's leftover error" },
      { sym: "h", means: "the finite-difference step" },
      { sym: "\\epsilon_{\\mathrm{mach}}", means: "machine precision, about 2.2e-16 in double precision" },
      { sym: "x_{j}", means: "the unknown being perturbed" },
      { sym: "s_{j}", means: "that unknown's declared scale" },
    ],
    note: "In the engine: RateBasedSegment.cpp:669 (factor 1e-3), RateBasedSegment.cpp:670 (cap 1e-6), "
      + "RateBasedSegment.cpp:744 (the tolerance), RateBasedSegment.cpp:745 (the full-tolerance flag), "
      + "RateBasedSegment.cpp:796 (the loop ends on such a pass); NewtonND.cpp:169 (the step h), "
      + "called at NewtonND.cpp:688, for the tear at Flowsheet.cpp:4601.  The toy of the example "
      + "gains one decade of inner accuracy per inner iteration, an assumption of the toy.",
  },
  {
    n: 9,
    title: "Relaxation in the engine: keys and a measured recycle",
    body: "In a case's system/solverDict, `recycleSolver directSubstitution;` selects plain substitution "
      + "and `recycleRelaxation w;` (0 < w <= 1, default 1) relaxes it; `recycleSolver Wegstein;` with "
      + "`recycleWegsteinQmin/Qmax` clamps the factor Wegstein chooses; the default `recycleSolver "
      + "Newton;` takes an optional `recycleMaxStep`.  A declared value is announced in the run log.  "
      + "The engine stops on the key by name when a value lies outside its range, when "
      + "`recycleWegsteinQmin` exceeds `recycleWegsteinQmax` "
      + "(src/unitOperations/flowsheet/Flowsheet.cpp:3791-3802), or when a relaxation factor is "
      + "declared beside another solver "
      + "(src/unitOperations/flowsheet/Flowsheet.cpp:3631-3649).  The relaxed update is applied to the "
      + "whole tear vector with one factor "
      + "(src/unitOperations/flowsheet/Flowsheet.cpp:3955-3960).  The tutorial recycle "
      + "process03_recycle, run under direct substitution at w = 0.3, 0.6 and 1, gives the same fixed "
      + "point by three paths; the iteration counts and decay ratios below are read from the engine's "
      + "own log.",
    note: "The change per pass printed by the engine, |Δtear|_2 = |G(x) - x|_2, equals |a - 1| times the "
      + "error in a linear loop, so its ratio from pass to pass is a_eff.",
  },
];

export const RELAXATION_LIMITS: readonly LessonLimit[] = [
  {
    id: "toy",
    title: "One-variable linear loop",
    body: "A real recycle has several tear variables, a nonlinear G and a gain that varies along the "
      + "iteration.  The first eight sections' figures and examples show the mechanism exactly and give "
      + "no prediction of a real plant's iteration count; the engine section is the real solver.",
  },
  {
    id: "gain-unknown",
    title: "Unknown loop gain",
    body: "The optimal factor needs a.  A real loop reveals it through the iteration, and with several "
      + "coupled variables the iteration matrix has several eigenvalues, of which the slowest governs "
      + "the asymptotic rate.",
  },
  {
    id: "engine-w",
    title: "Range of recycleRelaxation",
    body: "The key accepts 0 < w <= 1.  Over-relaxation (w above 1, the strip marked in the map) is "
      + "what an unclamped Wegstein produces by itself.",
  },
  {
    id: "tear-test",
    title: "Convergence test of the tear vector",
    body: "The engine tests |G(x) - x|_2 < recycleTol (default 1e-5) on the packed tear vector, which "
      + "mixes flows, temperature and pressure in their own units after the solver's scaling; the "
      + "textbook analysis above is on the error u of one dimensionless variable.",
  },
];

export const RELAXATION_QUIZ: readonly QuizQuestion[] = [
  {
    id: "mistake-shrinks", steps: [1],
    q: "Direct substitution is applied to a recycle.  Which quantity decides whether the error in the "
      + "guess shrinks from pass to pass?",
    options: [
      "The accuracy of the first guess",
      "The loop gain: the fraction of an error that survives one trip round the loop",
      "The number of units inside the recycle loop",
      "Whether the recycle is solved before or after the flash units",
    ],
    correct: 1,
    feedback: "Each pass multiplies the error by a, so it shrinks when |a| < 1 and grows otherwise, for "
      + "any starting guess.  A better first guess shortens the path only.",
  },
  {
    id: "runaway", steps: [2, 3],
    q: "A loop has a gain above 1, so its error grows at every pass.  Does a relaxation factor between "
      + "0 and 1 make it converge?",
    options: [
      "Yes, a small enough factor damps any loop",
      "Yes, but only for a factor very close to 1",
      "No: the effective slope 1 + w (a - 1) is at least 1 for every positive w",
      "No, because relaxation applies only to a loop that already converges",
    ],
    correct: 2,
    feedback: "Relaxation draws the effective slope toward 1.  It rescues a gain below -1 and cannot "
      + "rescue a gain above 1 (sections on relaxation and on the range of factors).",
  },
  {
    id: "newton-damping", steps: [6, 7],
    q: "Why is a fixed damping factor a poor default for a unit solved by Newton, while a CFD "
      + "pressure-velocity sweep uses one?",
    options: [
      "Newton never overshoots, so damping is never needed",
      "A CFD code is nonlinear and a flowsheet unit is linear",
      "Newton uses the whole slope and a line search shortens only the steps that need it; a segregated sweep keeps the single factor it was given",
      "A fixed factor makes Newton diverge on every problem",
    ],
    correct: 2,
    feedback: "A fixed factor shortens every step, including those that are acceptable; the line "
      + "search shortens a step only when the residual does not fall enough.  Segregated solvers sweep "
      + "with frozen values and rely on a fixed factor for stability.",
  },
  {
    id: "w-bound", steps: [3],
    q: "A loop has gain a = -3.  What is the largest relaxation factor that still contracts it "
      + "(|a_eff| < 1)?",
    options: ["w < 0.25", "w < 0.50", "w < 0.67", "w < 1.00"],
    correct: 1,
    feedback: "a_eff = 1 - w (1 - a) = 1 - 4 w > -1 gives w < 2/(1 - a) = 2/4 = 0.50.  Direct "
      + "substitution (w = 1) has a_eff = -3 and diverges.",
  },
  {
    id: "w-opt", steps: [4],
    q: "A linear loop has gain a = 0.75.  What are the optimal factor and the effective slope at "
      + "w = 1?",
    options: [
      "w_opt = 0.25, a_eff = 0.75",
      "w_opt = 1.33, a_eff = 0.25",
      "w_opt = 4, a_eff = 0.75",
      "w_opt = 0.75, a_eff = 0",
    ],
    correct: 2,
    feedback: "w_opt = 1/(1 - 0.75) = 4, an over-relaxation (the engine's recycleRelaxation stops at "
      + "1).  At w = 1 the effective slope is the gain, 0.75, which needs ln(1e-6)/ln(0.75), 49 passes, "
      + "to gain six digits.",
  },
  {
    id: "passes", steps: [2],
    q: "A loop has gain a = -1.5.  With w = 0.5, what is the effective slope and how many passes "
      + "reduce the error by 1e-6?",
    options: [
      "a_eff = -0.25, 10 passes",
      "a_eff = 0.25, 5 passes",
      "a_eff = -0.25, 5 passes",
      "a_eff = -1.5, the loop diverges",
    ],
    correct: 0,
    feedback: "a_eff = 1 - 0.5 + 0.5 (-1.5) = -0.25.  ln(1e-6)/ln(0.25) = 9.97, so 10 passes.  The "
      + "sign alternates at every pass.",
  },
  {
    id: "engine-ratio", steps: [9],
    q: "In a recycle whose slowest eigenvalue under direct substitution (w = 1) is 0.47, what decay "
      + "ratio of |Δtear|_2 is expected at w = 0.6?",
    options: ["0.28", "0.47", "0.53", "0.68"],
    correct: 3,
    feedback: "a_eff = 1 - 0.6 + 0.6 (0.47) = 0.682.  The slowest eigenvalue governs the asymptotic "
      + "ratio, and relaxation moves it toward 1.",
  },
];
