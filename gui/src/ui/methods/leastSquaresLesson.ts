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
  leastSquaresLesson -- the text of the chapter "Least squares: what a fitted
  parameter is worth" (a handbook chapter, docs/design/c535-handbook-chapter.md).

  The chapter states the estimation of the adjustable coefficients of a model
  from measurements as the ENGINE's `fitParameters` operation carries it out
  (src/propertyOps/FitParameters.cpp): the sum of squares, its weighting, the
  normal equations, the Levenberg-Marquardt damping and its update, the
  finite-difference Jacobian, the in-sample statistics, the covariance and the
  interval of each parameter, the identifiability rule, the held-out deviation
  against a band declared before the fit, and the verdict.  One section per
  quantity or method, titled by it.

  EVERY ENGINE FILE THE CHAPTER NAMES HAS A LINE.  The prose names files only;
  `LS_CITATIONS` gives, for each, a line and a fragment that line must contain,
  and tests/leastSquaresRun.test.ts reads every one back (these were the
  `ANCHORS` of tests/numericsLessons.test.ts before the chapter was rewritten).
  No engine number is typed here: the examples are read from the run of the
  witness case, which leastSquaresRun.ts names.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

// ---- the opening paragraph --------------------------------------------------

/** The chapter's summary: the definition, the relations, the acceptance rule. */
export const LS_OPENING = "Parameter estimation by least squares fixes the adjustable coefficients "
  + "\\(p\\) of a model from measurements: the estimate \\(\\hat p\\) minimizes the sum of squared "
  + "residuals \\(\\chi^2(p) = \\sum_i r_i(p)^2\\), \\(r_i\\) being the value the model gives minus the "
  + "value measured at point \\(i\\).  The search is the Levenberg-Marquardt iteration, a damped "
  + "Gauss-Newton step.  A fitted parameter is worth quoting with the evidence it rests on: its "
  + "covariance \\(C = s^2 (J'J)^{-1}\\) and the interval \\(\\hat p_j \\pm t_{95}(\\nu)\\sqrt{C_{jj}}\\); "
  + "whether the coefficients are separately determined (the condition and the correlation of "
  + "\\(J'J\\)); and the deviation on measurements withheld from the fit, judged against an "
  + "acceptance band declared before the fit.  The figure below is the search of the engine's "
  + "fitParameters operation on one case: ten measured bubble temperatures of ethanol and water at "
  + "atmospheric pressure, two coefficients of the NRTL equation, and four further measurements "
  + "withheld.  Every number of the chapter is read from that run.";

// ---- the sections -----------------------------------------------------------

export const LS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Sum of squared residuals",
    body: "A model gives, for each measured point \\(i\\), a value of the measured quantity from "
      + "the coordinates of the point and the coefficients \\(p\\).  The {@residual|residual} \\(r_i\\) is that "
      + "value minus the measured one.  For the case of this chapter the quantity is the bubble "
      + "temperature at the measured liquid composition and pressure, each value being the root of "
      + "a {@bubble-point|bubble-point} calculation over the thermodynamic package built for the current "
      + "coefficients.  The estimate is the \\(p\\) that makes the sum of the squared residuals "
      + "smallest.  The measurements outnumber the coefficients, so no \\(p\\) reduces every "
      + "residual to zero, and the minimum is a property of one model, one dataset and one range of "
      + "conditions.  A point whose bubble temperature fails to converge enters with a residual of "
      + "1000 K and is counted as penalized.",
    derivation: [
      { step: "The residual of point i at coefficients p, in the unit of the measured quantity.",
        eq: String.raw`r_i(p) = T_i^{\mathrm{model}}(p) - T_i^{\mathrm{exp}}` },
      { step: "The objective, the sum over the N points handed to the fit.",
        eq: String.raw`\chi^2(p) = \sum_{i=1}^{N} r_i(p)^2` },
    ],
    formula: String.raw`\chi^2(p) = \sum_{i=1}^{N} r_i(p)^2
\qquad r_i(p) = T_i^{\mathrm{model}}(p) - T_i^{\mathrm{exp}}`,
    where: [
      { sym: "p", means: "the parameter vector: the adjustable coefficients of the model.  Here the two {@nrtl|NRTL} coefficients b_ij and b_ji of one binary pair" },
      { sym: "r_i", means: "the residual at measurement i: the model's value minus the measured one", unit: "K here" },
      { sym: "T_i", means: "the bubble temperature at measurement i, as the model computes it or as the laboratory reported it", unit: "K" },
      { sym: "i", means: "the index over the measurements handed to the fit, from 1 to N" },
      { sym: "N", means: "the number of measurements handed to the fit; the withheld ones are not counted" },
      { sym: "\\chi", means: "the sum of squared residuals, the single number the search minimizes", unit: "K2 here" },
    ],
    note: "The engine prints this sum as chi2 without a factor.  The Theory Guide writes the "
      + "objective with a factor of one half; the minimizer is the same and the printed number "
      + "differs by 2.  The name is that of the statistic only in form: with equal weights the sum "
      + "carries the unit K², and only the weighted sum of the next section is dimensionless.  "
      + "In the engine: src/propertyOps/FitParameters.cpp (the residual routine).",
  },
  {
    n: 2,
    title: "Weighting and the error model",
    body: "The sum of squares is the maximum-likelihood estimate when the errors of the measurements "
      + "are independent, normally distributed, of zero mean and of known standard deviation "
      + "\\(\\sigma_i\\).  The likelihood of the data is then proportional to "
      + "\\(\\exp(-\\tfrac12 \\sum_i (r_i/\\sigma_i)^2)\\), so that \\(-2\\ln L\\) equals the weighted sum "
      + "below plus a constant, and maximizing \\(L\\) is minimizing that sum.  Equal variances reduce "
      + "it to the plain sum of the preceding section; unequal ones weight each point by its own "
      + "\\(1/\\sigma_i\\).  These are statements about the laboratory, and a fit does not test them.  "
      + "A single bad point costs the squared size of its deviation, which is why an outlier moves a "
      + "least-squares answer far.  The engine's bubble-temperature residual takes either form: "
      + "`weighting equal` gives every point the weight 1, and `weighting uncertainty` multiplies "
      + "each residual by \\(1/U_k\\), the expanded uncertainty stated for point k.  The textbook "
      + "weight is \\(1/\\sigma\\) with \\(\\sigma\\) the standard uncertainty; an expanded "
      + "uncertainty at the 95 % level is \\(U = k\\sigma\\) with \\(k\\) near 2, so the two minimizers "
      + "coincide and the printed sums differ by \\(k^2\\).  The case of this chapter declares `weighting equal`.",
    derivation: [
      { step: "The weighted objective, with the standard uncertainty of each point.",
        eq: String.raw`\chi^2_w(p) = \sum_{i=1}^{N} \left(\frac{r_i(p)}{\sigma_i}\right)^2` },
      { step: "The relation to the likelihood of independent normal errors.",
        eq: String.raw`-2\ln L = \chi^2_w(p) + \text{constant}` },
    ],
    formula: String.raw`\chi^2_w(p) = \sum_{i=1}^{N} \left(\frac{r_i(p)}{\sigma_i}\right)^2`,
    where: [
      { sym: "\\chi_{w}", means: "the weighted sum of squares, each residual measured in units of its own point's standard uncertainty", unit: "-" },
      { sym: "\\sigma_i", means: "the standard uncertainty of measurement i.  The engine reads the stated expanded uncertainty instead, under `weighting uncertainty`", unit: "K" },
      { sym: "L", means: "the likelihood of the measurements for the coefficients p" },
    ],
    note: "In the engine: src/propertyOps/FitWeighting.H (the weights) and "
      + "src/propertyOps/FitParameters.cpp (the residual routine).",
    leadsTo: { tool: "model-fitting", toolLabel: "One table, many measurements", stepTitle: "Unlike things in one sum: a scale and a balance",
      body: "When activities, heats and solubilities enter one sum and their scatter is not known, a scale for each kind and a balance between the kinds take the place of this weight." },
  },
  {
    n: 3,
    title: "Normal equations of the Gauss-Newton step",
    body: "The residuals depend on the coefficients through a bubble-point calculation, so "
      + "\\(\\chi^2\\) is not quadratic in \\(p\\) and lacks a closed-form minimum.  About the current "
      + "coefficients each residual is replaced by its linearization, with the {@jacobian|Jacobian} \\(J\\) of "
      + "first derivatives; the sum of squares of the linearized residuals is quadratic in the step "
      + "\\(\\delta\\), has one minimum when \\(J\\) has full column rank, and that minimum is the "
      + "solution of one linear system.  The matrix \\(J'J\\) is the Hessian of \\(\\tfrac12\\chi^2\\) "
      + "with its second term dropped; the term is a sum of residuals times second derivatives and is "
      + "small when the fit is good or the model is nearly linear in \\(p\\).  Far from the minimum "
      + "or on a badly fitting model the approximation fails, which the next section addresses.",
    derivation: [
      { step: "Linearize each residual about p, to first order in the step.",
        eq: String.raw`r(p + \delta) \approx r(p) + J\,\delta
\qquad J_{ij} = \frac{\partial r_i}{\partial p_j}` },
      { step: "The gradient of one half the sum of squares, exact.",
        eq: String.raw`\nabla \left( \tfrac{1}{2}\chi^2 \right) = J' r` },
      { step: "The Hessian has two terms; the second carries the residuals and is the one Gauss-Newton drops.",
        eq: String.raw`\nabla^2 \left( \tfrac{1}{2}\chi^2 \right)
= J' J + \sum_{i=1}^{N} r_i \nabla^2 r_i \ \approx \ J' J` },
      { step: "Setting to zero the gradient of the linearized objective gives the normal equations.",
        eq: String.raw`J' J \,\delta = -J' r` },
    ],
    formula: String.raw`J' J \,\delta = -J' r`,
    where: [
      { sym: "J", means: "the Jacobian: one row per measurement, one column per parameter, the derivative of each residual with respect to each parameter" },
      { sym: "J_{ij}", means: "the entry of J in row i, column j: the sensitivity of residual i to parameter j" },
      { sym: "p_j", means: "the j-th entry of the parameter vector" },
      { sym: "\\delta", means: "the step: the change of the parameters this solve proposes" },
      { sym: "r", means: "the column of residuals at the current parameters" },
      { sym: "\\nabla", means: "the gradient with respect to the parameters; written twice, the matrix of second derivatives" },
    ],
  },
  {
    n: 4,
    title: "Levenberg-Marquardt damping",
    body: "Gauss-Newton converges fast near the minimum and can diverge far from it: the "
      + "linearization is local, a full step may land where \\(\\chi^2\\) is larger, and if two "
      + "coefficients trade off almost exactly, \\(J'J\\) is nearly singular and the step is very long.  "
      + "Levenberg added a positive multiple of the identity to \\(J'J\\).  A damping \\(\\lambda\\) "
      + "tending to zero gives Gauss-Newton; a large one makes the matrix diagonal, shortens the step "
      + "and turns it to the direction of steepest descent.  Marquardt scaled the addition by the "
      + "diagonal of \\(J'J\\) itself, so that each coefficient is damped in proportion to its own "
      + "curvature and the same \\(\\lambda\\) means the same for coefficients of different unit and "
      + "magnitude, as when a b_ij in kelvin (bounded by plus and minus 3000 K in the case) and a "
      + "dimensionless a_ij are fitted together.  The engine solves Marquardt's form, by "
      + "Gauss-Jordan elimination, and the damped system is the same as multiplying each diagonal "
      + "entry of \\(J'J\\) by \\(1 + \\lambda\\).",
    derivation: [
      { step: "Levenberg's damped normal equations: the identity added, the system nonsingular for any positive damping.",
        eq: String.raw`\left( J' J + \lambda I \right) \delta = -J' r` },
      { step: "Marquardt's scaling, which the engine solves.",
        eq: String.raw`\left( J' J + \lambda\,\operatorname{diag}(J' J) \right) \delta = -J' r` },
      { step: "Equivalent form: each diagonal entry multiplied by one plus the damping.",
        eq: String.raw`\left( J' J \right)_{jj} \ \leftarrow \ \left( 1 + \lambda \right) \left( J' J \right)_{jj}` },
    ],
    formula: String.raw`\left( J' J + \lambda\,\operatorname{diag}(J' J) \right) \delta = -J' r`,
    where: [
      { sym: "\\lambda", means: "the damping: zero is Gauss-Newton, large is a short step down the gradient.  The case declares its {@initial-estimate|starting value} as lambda0, and the engine moves it at every iteration" },
      { sym: "I", means: "the identity matrix, Levenberg's unscaled damping, shown for comparison" },
      { sym: "j", means: "an index over the parameters, so that the last line is one diagonal entry at a time" },
    ],
    note: "In the engine: src/propertyOps/FitParameters.cpp (solveDamped; lambda0 is read from the operation's options).",
  },
  {
    n: 5,
    title: "Update of the damping parameter",
    body: "The algebra does not say what \\(\\lambda\\) should be, and the engine treats it as a "
      + "trust setting.  A step is taken and \\(\\chi^2\\) evaluated.  If it fell, the step is "
      + "accepted and \\(\\lambda\\) is multiplied by 0.7; if it did not, the step is discarded, the "
      + "coefficients stay where they were, and \\(\\lambda\\) is multiplied by 2.5.  A singular damped "
      + "matrix multiplies \\(\\lambda\\) by 10 and the step is repeated.  The factors are fixed and "
      + "asymmetric: the damping relaxes slowly and tightens quickly.  Beyond \\(10^{12}\\) the engine "
      + "stops with the message that the starting guess is poor or the parameters are not "
      + "{@identifiability|identifiable}, and returns no values.  The textbook rule of Marquardt and of trust-region "
      + "methods compares the actual fall of \\(\\chi^2\\) with the fall the linear model predicts "
      + "and sets the damping by that ratio; the engine uses the sign of the fall alone and the "
      + "fixed factors.  Each trial step is clamped to the bounds declared for the coefficients, "
      + "and the run reports parameters left at a bound.  Convergence is declared on the relative "
      + "fall of \\(\\chi^2\\) on an accepted step, against the declared {@convergence-criterion|tolerance}, or when a rejected "
      + "step is already below a thousandth of the finite-difference step, below which the Jacobian "
      + "cannot resolve it; the size of the residual itself is not a criterion.",
    derivation: [
      { step: "Accepted step: the sum of squares fell.",
        eq: String.raw`\chi^2(p + \delta) < \chi^2(p) \ \Rightarrow \ \lambda \leftarrow 0.7\,\lambda` },
      { step: "Rejected step: the coefficients are unchanged and only the damping moves.",
        eq: String.raw`\chi^2(p + \delta) \ge \chi^2(p) \ \Rightarrow \ \lambda \leftarrow 2.5\,\lambda` },
      { step: "Singular damped matrix: one decade, then the step is repeated.",
        eq: String.raw`\lambda \leftarrow 10\,\lambda` },
      { step: "Convergence on an accepted step, with the declared tolerance.",
        eq: String.raw`\frac{\chi^2_{\mathrm{old}} - \chi^2_{\mathrm{new}}}{\chi^2_{\mathrm{old}}} < \mathrm{tol}` },
    ],
    formula: String.raw`\text{accept} \Rightarrow \lambda \leftarrow 0.7\,\lambda
\qquad \text{reject} \Rightarrow \lambda \leftarrow 2.5\,\lambda
\qquad \lambda > 10^{12} \Rightarrow \text{stop}`,
    where: [
      { sym: "\\lambda", means: "the damping, carried from one iteration to the next; the declared lambda0 is its starting value" },
      { sym: "\\chi_{\\mathrm{old}}", means: "the sum of squares before the accepted step", unit: "K2 here" },
      { sym: "\\chi_{\\mathrm{new}}", means: "the sum of squares after the accepted step", unit: "K2 here" },
      { sym: "\\mathrm{tol}", means: "the tolerance the operation declares on the relative fall of the sum of squares" },
    ],
    note: "In the engine: src/propertyOps/FitParameters.cpp (the iteration loop).",
  },
  {
    n: 6,
    title: "Finite-difference Jacobian",
    defines: [
      { id: "finite-difference-jacobian", name: "Finite-difference Jacobian", terms: ["finite-difference Jacobian", "finite-difference step", "forward difference"] },
    ],
    body: "In a finite-difference Jacobian each column of \\(J\\) is built by moving one coefficient and recomputing every "
      + "residual: one iteration costs one sweep of the residuals per coefficient, plus one for the "
      + "trial step, each sweep being a bubble-point calculation at every measured composition over a "
      + "package rebuilt for the perturbed coefficients.  An analytic Jacobian would require the "
      + "activity model, the {@vapour-pressure|vapor pressure} and the bubble-point iteration to be differentiated "
      + "with respect to every fitted coefficient, a second implementation of the thermodynamics to "
      + "keep consistent with the first.  The engine takes the forward difference below, with a step "
      + "relative to the coefficient where it is large and absolute where it is small, so that one "
      + "declared setting serves coefficients of different magnitude.  A central difference is "
      + "second-order accurate and costs twice the evaluations.  The error of a forward difference "
      + "has a truncation part that grows with the step and a round-off part that grows as the step "
      + "falls, so that there is a best step.",
    derivation: [
      { step: "The forward difference, one coefficient at a time.",
        eq: String.raw`J_{ij} \approx \frac{r_i(p + h\,e_j) - r_i(p)}{h}` },
      { step: "The step the engine takes, relative above one and absolute below.",
        eq: String.raw`h = \mathrm{fdStep} \cdot \max\left( \lvert p_j \rvert, 1 \right)` },
      { step: "The error bound: truncation from the second derivative, round-off from the two evaluations, each uncertain by epsilon.",
        eq: String.raw`E(h) \approx \frac{h}{2}\,\lvert r'' \rvert + \frac{2\epsilon}{h}` },
      { step: "Setting the derivative of the bound to zero gives the best step.",
        eq: String.raw`h_{\mathrm{best}} = 2\sqrt{\frac{\epsilon}{\lvert r'' \rvert}}` },
      { step: "When round-off is the only uncertainty, \\(\\epsilon = \\varepsilon_{\\mathrm{mach}}\\lvert r \\rvert\\); with \\(\\lvert r \\rvert / \\lvert r'' \\rvert\\) of the order of \\(p_j^2\\) the best step is proportional to the size of the unknown.  Counting the round-off of one evaluation instead of two, as an order estimate, gives \\(\\sqrt{2}\\) in place of 2 in front of the root: the two forms agree well inside the uncertainty of \\(\\lvert r'' \\rvert\\).",
        eq: String.raw`h_{\mathrm{best}} = 2\sqrt{\frac{\varepsilon_{\mathrm{mach}}\,\lvert r \rvert}{\lvert r'' \rvert}} \sim \sqrt{\varepsilon_{\mathrm{mach}}}\,\lvert p_j \rvert` },
    ],
    formula: String.raw`J_{ij} \approx \frac{r_i(p + h\,e_j) - r_i(p)}{h}
\qquad h = \mathrm{fdStep} \cdot \max\left( \lvert p_j \rvert, 1 \right)`,
    where: [
      { sym: "h", means: "the finite-difference step taken for parameter j", unit: "unit of p_j" },
      { sym: "\\mathrm{fdStep}", means: "the relative step the operation's options declare" },
      { sym: "e_j", means: "the unit vector that moves parameter j and leaves the others" },
      { sym: "E", means: "the bound on the error of one entry of the Jacobian" },
      { sym: "r''", means: "the second derivative of the residual with respect to the parameter" },
      { sym: "\\epsilon", means: "the repeatability of the forward model: here the convergence tolerance of the bubble-point solver, not machine precision" },
      { sym: "h_{\\mathrm{best}}", means: "the step that minimizes the bound E" },
      { sym: "\\varepsilon_{\\mathrm{mach}}", means: "double-precision machine epsilon, 2.2e-16" },
    ],
    note: "In the engine: src/propertyOps/FitParameters.cpp (the Jacobian of the iteration loop).",
  },
  {
    n: 7,
    title: "In-sample statistics and degrees of freedom",
    body: "When the search ends, the engine reports the statistics of the fit on the points it was "
      + "handed: the sum of squares, the root-mean-square residual, and the reduced sum per degree of "
      + "freedom.  They measure agreement of the model with those points, a statement about its "
      + "flexibility as much as about its truth, and validate nothing: a "
      + "model with enough adjustable coefficients passes through any points, noise included, and a "
      + "fit with as many coefficients as points leaves no degree of freedom and reproduces the data "
      + "exactly.  The engine therefore labels the statistic in-sample.  The statistics are taken over "
      + "the rows whose bubble point converged; a penalized row is excluded, so that its 1000 K "
      + "residual does not enter the variance estimate.  A measure that says something about the "
      + "model is computed on measurements the fit was not handed (the section on the held-out deviation).",
    derivation: [
      { step: "The in-sample sum of squares and the root-mean-square residual over the fitted points.",
        eq: String.raw`\chi^2_{\mathrm{in}} = \sum_{i \in \mathrm{fitted}} r_i^2
\qquad \mathrm{rms} = \sqrt{\chi^2_{\mathrm{in}} / N}` },
      { step: "The degrees of freedom left after m coefficients are spent, and the sum per degree of freedom.",
        eq: String.raw`\nu = N - m
\qquad s^2 = \chi^2_{\mathrm{in}} / \nu` },
    ],
    formula: String.raw`s^2 = \frac{\chi^2_{\mathrm{in}}}{N - m}`,
    where: [
      { sym: "\\chi_{\\mathrm{in}}", means: "the in-sample sum of squares, over the fitted points only", unit: "K2 here" },
      { sym: "\\mathrm{rms}", means: "the root-mean-square residual over the fitted points", unit: "K" },
      { sym: "\\nu", means: "the degrees of freedom left after the fit" },
      { sym: "m", means: "the number of fitted parameters" },
      { sym: "s", means: "the in-sample estimate of the variance of one measurement, the engine's chi2_reduced", unit: "K2 here" },
    ],
    note: "In the engine: src/propertyOps/FitParameters.cpp (the statistics after the search).",
  },
  {
    n: 8,
    title: "Covariance and confidence interval of a parameter",
    body: "Near the estimate the residuals are linear in the coefficients, "
      + "\\(r(p) \\approx r(\\hat p) + J(p - \\hat p)\\).  A measurement vector disturbed by errors "
      + "\\(\\varepsilon\\) of zero mean and covariance \\(\\sigma^2 I\\) moves the estimate by "
      + "\\(-(J'J)^{-1}J'\\varepsilon\\) to first order, whose covariance is "
      + "\\(\\sigma^2 (J'J)^{-1} J'J (J'J)^{-1} = \\sigma^2 (J'J)^{-1}\\).  The variance \\(\\sigma^2\\) is "
      + "unknown and is replaced by its in-sample estimate \\(s^2\\) of the preceding section, whence the "
      + "covariance \\(C\\) below.  The variable \\((\\hat p_j - p_j)/\\sqrt{C_{jj}}\\) then follows "
      + "Student's distribution with \\(\\nu\\) degrees of freedom, so that the two-sided interval of 95 % "
      + "confidence uses \\(t_{95}(\\nu)\\) and not the normal value 1.96.  The result is the linearized "
      + "(asymptotic) interval, and its coverage is exact only for a model linear in \\(p\\) and errors "
      + "as assumed.  The engine takes \\(t_{95}\\) from a table up to 30 degrees of freedom and uses "
      + "1.960 above, so that between 30 and about 100 degrees of freedom its interval is narrower "
      + "than the exact one by up to about 4 %.  The correlation \\(\\rho_{jk}\\) depends on the shape of "
      + "\\((J'J)^{-1}\\) alone and is computed whenever \\(J'J\\) inverts; the standard errors need "
      + "\\(\\nu > 0\\).",
    derivation: [
      { step: "The first-order error of the estimate caused by errors in the data.",
        eq: String.raw`\hat p - p^{*} \approx -(J'J)^{-1} J' \varepsilon` },
      { step: "Its covariance for errors of covariance sigma squared times the identity; the estimated variance is substituted.",
        eq: String.raw`C = \sigma^2 (J'J)^{-1} \ \to \ s^2 (J'J)^{-1}` },
      { step: "The interval of 95 % confidence of parameter j.",
        eq: String.raw`\hat p_j \pm t_{95}(\nu)\,\sqrt{C_{jj}}` },
      { step: "The correlation of two parameters, which exposes the trade-off that an interval alone can hide.",
        eq: String.raw`\rho_{jk} = \frac{C_{jk}}{\sqrt{C_{jj}\,C_{kk}}}` },
    ],
    formula: String.raw`C = s^2 (J'J)^{-1}
\qquad \hat p_j \pm t_{95}(\nu)\sqrt{C_{jj}}
\qquad \rho_{jk} = \frac{C_{jk}}{\sqrt{C_{jj}\,C_{kk}}}`,
    where: [
      { sym: "C", means: "the covariance matrix of the parameters, from the inverse of the normal matrix at the estimate", unit: "unit of p squared" },
      { sym: "C_{jj}", means: "the variance of parameter j; its square root is the standard error", unit: "unit of p_j squared" },
      { sym: "C_{kk}", means: "the variance of parameter k, the other of the pair" },
      { sym: "C_{jk}", means: "the covariance of parameters j and k" },
      { sym: "\\hat p", means: "the estimate: the coefficients at the end of the search" },
      { sym: "\\hat p_j", means: "the estimate of parameter j" },
      { sym: "p^{*}", means: "the true coefficients, for which the model reproduces the error-free data" },
      { sym: "\\varepsilon", means: "the errors of the measurements, of zero mean", unit: "K" },
      { sym: "\\sigma", means: "the standard deviation of one measurement, taken equal for all points", unit: "K" },
      { sym: "t_{95}", means: "Student's two-sided 95 % critical value at nu degrees of freedom; 1.96 only in the limit of many points" },
      { sym: "\\rho_{jk}", means: "the correlation of parameters j and k; near plus or minus one, the two trade off and the fit determines only a combination" },
      { sym: "k", means: "a second index over the parameters" },
    ],
    note: "In the engine: src/propertyOps/FitParameters.cpp (tCrit95 and the statistics after the search).",
  },
  {
    n: 9,
    title: "Identifiability of the parameters",
    body: "A model can predict well while its coefficients are not separately determined, and the "
      + "two claims are tested separately.  The engine rebuilds the Jacobian at the estimate, inverts "
      + "the normal matrix by Gauss-Jordan elimination, and calls the fit identifiable only when the "
      + "matrix inverted, degrees of freedom remain, the condition estimate is below \\(10^{8}\\), and "
      + "no pair of parameters has a correlation of modulus 0.999 or more.  The condition estimate is "
      + "the ratio of the largest to the smallest pivot of that elimination, not the 2-norm "
      + "condition number, and it depends on the units of the coefficients, which is why the "
      + "correlation, free of scale, is tested beside it.  The test of inversion alone is not "
      + "sufficient: it passed on an earlier version of this case, whose four coefficients were "
      + "strongly correlated.  The cause is physical.  The NRTL interaction term is "
      + "\\(\\tau = a + b/T\\), so that the columns of \\(J\\) for \\(a\\) and \\(b\\) are a function \\(g\\) "
      + "of the composition and \\(g/T\\).  Over a bubble-point isobar the temperature varies by a few "
      + "per cent, \\(1/T\\) is nearly constant, the two columns are nearly proportional, and "
      + "\\(a + b/\\bar T\\) is determined while \\(a\\) and \\(b\\) separately are not.  Holding \\(a = 0\\) "
      + "makes the fit of this chapter well posed.",
    derivation: [
      { step: "The sensitivities of the interaction term to its two parts.",
        eq: String.raw`\frac{\partial \tau}{\partial a} = 1 \qquad \frac{\partial \tau}{\partial b} = \frac{1}{T}` },
      { step: "The relative variation of 1/T over a range of temperature, which bounds how far the two columns of J are from proportional.",
        eq: String.raw`\frac{\Delta(1/T)}{1/\bar T} = \frac{T_{\max} - T_{\min}}{\bar T}` },
      { step: "The engine's rule.",
        eq: String.raw`\text{identifiable} \iff \text{inverted} \ \text{and}\ \nu > 0 \ \text{and}\ \mathrm{cond} < 10^{8} \ \text{and}\ \max_{j<k} \lvert \rho_{jk} \rvert < 0.999` },
    ],
    formula: String.raw`\frac{\Delta(1/T)}{1/\bar T} = \frac{T_{\max} - T_{\min}}{\bar T}`,
    where: [
      { sym: "\\tau", means: "the NRTL interaction term of one ordered pair of components" },
      { sym: "a", means: "the constant part of the interaction term", unit: "-" },
      { sym: "b", means: "the temperature part of the interaction term", unit: "K" },
      { sym: "T", means: "the temperature", unit: "K" },
      { sym: "\\bar T", means: "the mean temperature of the data", unit: "K" },
      { sym: "T_{\\max}", means: "the highest temperature of the data", unit: "K" },
      { sym: "T_{\\min}", means: "the lowest temperature of the data", unit: "K" },
      { sym: "\\mathrm{cond}", means: "the condition estimate of the normal matrix: largest over smallest pivot of the elimination" },
    ],
    note: "In the engine: src/propertyOps/FitParameters.cpp (invertGaussJordan, and the rule after the search).",
  },
  {
    n: 10,
    title: "Held-out deviation and acceptance band",
    defines: [
      { id: "held-out-deviation", name: "Held-out deviation",
        terms: ["held-out deviation", "held-out deviations"] },
    ],
    body: "A deviation computed on the points the fit used cannot show that the model "
      + "predicts.  The case therefore declares, before the fit, which dataset has the role fit and "
      + "which the role validation, and an acceptance band with the reason it was set where it was; "
      + "the engine reads and freezes that declaration before any fitting code runs, and prints a "
      + "fingerprint of it.  The fit is handed the fit container only, and the held-out evidence "
      + "lives in another, so that the separation is a property of the program and a rule that "
      + "nobody can edit away.  After the search the same residual routine is run on the held-out "
      + "points, so a difference between the two sets cannot come from two evaluators.  The "
      + "held-out deviation is the {@average-absolute-deviation|average absolute deviation} of the model's temperature on those points, as a percentage of each measured "
      + "temperature.  A band declared after the residual was seen can be chosen to be met; a band "
      + "with no stated origin cannot be told apart from one, and the engine requires the origin "
      + "wherever a band exists.  Holding out points of the same experiment tests interpolation "
      + "within it, not agreement with another laboratory.",
    derivation: [
      { step: "The held-out deviation over the M withheld points, with the residuals of the finished coefficients.",
        eq: String.raw`\mathrm{AAD} = \frac{100}{M} \sum_{k=1}^{M}
\frac{\lvert r_k \rvert}{T_k^{\mathrm{exp}}}` },
      { step: "The mean of the same residuals without the division by the temperature, in kelvin.",
        eq: String.raw`\mathrm{AAD}_K = \frac{1}{M} \sum_{k=1}^{M} \lvert r_k \rvert` },
    ],
    formula: String.raw`\mathrm{AAD} = \frac{100}{M} \sum_{k=1}^{M}
\frac{\lvert r_k \rvert}{T_k^{\mathrm{exp}}}
\qquad \left[ \% \right]`,
    where: [
      { sym: "\\mathrm{AAD}", means: "the average absolute deviation over the held-out points, as a percentage of each measured temperature: the unit of the acceptance band", unit: "%" },
      { sym: "M", means: "the number of held-out measurements" },
      { sym: "r_k", means: "the residual at held-out point k, computed with the finished coefficients", unit: "K" },
      { sym: "T_k", means: "the measured bubble temperature at held-out point k", unit: "K" },
      { sym: "k", means: "the index over the held-out measurements, from 1 to M" },
      { sym: "\\mathrm{AAD}_K", means: "the average absolute residual over the held-out points, in kelvin", unit: "K" },
    ],
    note: "In the engine: src/propertyOps/FitParameters.cpp (the partition is read first) and "
      + "src/propertyOps/EvidencePartition.H (the fit and validation containers and the fingerprint).",
  },
  {
    n: 11,
    title: "Verdict of the validation",
    body: "The engine compares the held-out deviation with the declared band and publishes a "
      + "word, from one function, which the console, the curation dossier, the promotable record and "
      + "the result read by the browser all take, so that none decides for itself.  There are five.  "
      + "notClaimed: no partition was declared, the legacy single-dataset form, which claims nothing.  "
      + "validationRefused: a partition was declared and nothing was held out; the statistic is "
      + "then labeled in-sample and cannot be presented as validation.  heldOutPerformed: evidence "
      + "was held out and no band was declared, a completed test with no criterion; the engine does "
      + "not choose a threshold, because deciding that a residual is small enough is a judgment and "
      + "not a measurement.  notValidated and validated: a band was declared before the fit and the "
      + "deviation exceeded it or met it.  A negative outcome is a result.  The word changes with the "
      + "band while the residual does not move, which is the reason the band is declared first.  "
      + "The verdict is scoped to the property and pair judged, here the bubble temperature of one "
      + "binary at one pressure.",
    derivation: [
      { step: "The two outcomes when a band is declared.",
        eq: String.raw`\mathrm{AAD} \le \mathrm{maxAAD} \ \Rightarrow \ \text{validated}
\qquad \mathrm{AAD} > \mathrm{maxAAD} \ \Rightarrow \ \text{notValidated}` },
    ],
    formula: String.raw`\mathrm{AAD} \le \mathrm{maxAAD} \ \Rightarrow \ \text{validated}`,
    where: [
      { sym: "\\mathrm{maxAAD}", means: "the acceptance band the case declared before the fit, with its origin stated beside it", unit: "%" },
    ],
    note: "In the engine: src/propertyOps/CurationDossier.cpp (verdictOf, the one home of the rule), "
      + "src/propertyOps/FitParameters.cpp (the verdict is taken once) and "
      + "src/propertyOps/PropertyOperation.H (the channel that carries it to every sink).",
  },
  {
    n: 12,
    title: "Record of a fitted parameter",
    body: "A parameter record promoted to a catalogue is used later by a person who never saw the "
      + "run, so the engine writes into it the qualification and not the two numbers alone: the "
      + "origin and the method that produced the values, both datasets with the role each was frozen "
      + "in, the fingerprint of that declaration, the held-out deviation, the band with the reason it "
      + "was set, the verdict, and, in the header, the identifiability finding with a warning "
      + "whenever the coefficients are not separately determined.  The record is written after the "
      + "held-out pass, since before it the verdict does not exist.  A fitted parameter is thus "
      + "a number together with the evidence it rests on, the range it was established over, and "
      + "the test it survived.",
    note: "In the engine: src/propertyOps/FitParameters.cpp (the proposal file).",
  },
];

export const LS_LIMITS: readonly LessonLimit[] = [
  {
    id: "error-structure",
    title: "Error structure of the measurements",
    body: "The plain sum of squares is the maximum-likelihood estimate for independent, normally "
      + "distributed errors of zero mean and equal size.  The run tests none of these.  The dataset "
      + "states an uncertainty per point and the case declares equal weights, so a point near the "
      + "{@azeotrope|azeotrope} and one in the dilute corner count equally.  The intervals of the chapter inherit "
      + "the assumption and hold to the extent it holds.",
  },
  {
    id: "evidence-quality",
    title: "Independence of the held-out evidence",
    body: "The fourteen points come from one article, at one pressure, read through the NIST/TRC "
      + "ThermoML archive; every third point is held out.  The test shows that the model interpolates "
      + "within one experiment, a weaker statement than agreement with another laboratory.  The engine "
      + "checks the one mechanical fact, whether the same DOI or hash appears in both roles, which "
      + "here it does, since both roles are rows of one file and the case names the rows each role "
      + "sets aside; the rest is announced for a person to judge.  The case curate04 holds out a set "
      + "from another laboratory.",
  },
  {
    id: "extrapolation",
    title: "Range of the evidence",
    body: "A fitted parameter is established over the range of the evidence.  The engine announces "
      + "an evaluation outside the range a component record declares, in the run's own caveats, and "
      + "proceeds, since extrapolation is a legitimate choice.  The held-out points cover the "
      + "composition range between the first and last withheld point of the dataset and say nothing "
      + "about the dilute ends or about other pressures.",
  },
  {
    id: "scope-of-the-verdict",
    title: "Scope of the verdict",
    body: "The word validated means that the NRTL pair reproduced bubble temperatures it had not "
      + "seen, at one pressure, within a band declared in advance.  It carries no statement on a "
      + "vapor composition, an enthalpy of mixing, a liquid-liquid split or another pressure.  The "
      + "curation dossier scopes the verdict to binaryVLE.T_bubble and records the identifiability "
      + "finding beside it.",
  },
  {
    id: "one-optimiser-one-start",
    title: "Local search from one starting guess",
    body: "Levenberg-Marquardt is a local method, and the starting values are declared by the case.  "
      + "A different start may end at other coefficients, the more readily when freed coefficients "
      + "open a valley of nearly equivalent combinations.  The engine runs this operation from one "
      + "start, applies no global search, and reports no basin of attraction.  The damping and the "
      + "iteration ceiling of the figure change the path and the count of iterations; on this "
      + "well-behaved problem they leave the estimate nearly unchanged, which is no guarantee for another.",
  },
  {
    id: "linearised-intervals",
    title: "Linearized intervals",
    body: "The covariance of the section on intervals is that of the linearized model.  For a model "
      + "strongly nonlinear in its coefficients, or a small number of points, the true region of "
      + "confidence is not an ellipsoid and the interval is approximate.  The tabulated Student value "
      + "ends at 30 degrees of freedom in the engine.",
  },
];

// ---- citations, read back by the test ------------------------------------------

/** Every engine statement the chapter makes, with a line that carries it.  The
 *  prose names the file only; tests/leastSquaresRun.test.ts reads each line back. */
export const LS_CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "src/propertyOps/FitParameters.cpp", line: 133, contains: "chi2 = " },
  { file: "src/propertyOps/FitParameters.cpp", line: 259, contains: "lambda*diag(J^T J)" },
  { file: "src/propertyOps/FitParameters.cpp", line: 289, contains: "A[i][i] *= (1.0 + lambda)" },
  { file: "src/propertyOps/FitParameters.cpp", line: 1024, contains: "fdStep * std::max" },
  { file: "src/propertyOps/FitParameters.cpp", line: 1030, contains: "(r_h[k] - r_curr[k]) / h" },
  { file: "src/propertyOps/FitParameters.cpp", line: 1037, contains: "lambda *= 10.0" },
  { file: "src/propertyOps/FitParameters.cpp", line: 1042, contains: "std::clamp(trial[j].value" },
  { file: "src/propertyOps/FitParameters.cpp", line: 1060, contains: "lambda *= 0.7" },
  { file: "src/propertyOps/FitParameters.cpp", line: 1062, contains: "if (rel < tol) { converged = true; break; }" },
  { file: "src/propertyOps/FitParameters.cpp", line: 1066, contains: "1.0e-3 * fdStep" },
  { file: "src/propertyOps/FitParameters.cpp", line: 1067, contains: "lambda *= 2.5" },
  { file: "src/propertyOps/FitParameters.cpp", line: 692, contains: "lambda0" },
  { file: "src/propertyOps/FitParameters.cpp", line: 552, contains: "EvidencePartition::read" },
  { file: "src/propertyOps/FitParameters.cpp", line: 245, contains: "tCrit95(int dof)" },
  { file: "src/propertyOps/FitParameters.cpp", line: 1263, contains: "const bool identifiable =" },
  { file: "src/propertyOps/FitParameters.cpp", line: 1599, contains: "curationVerdict" },
  { file: "src/propertyOps/EvidencePartition.H", line: 260, contains: "fit() const" },
  { file: "src/propertyOps/EvidencePartition.H", line: 261, contains: "validation() const" },
  { file: "src/propertyOps/EvidencePartition.H", line: 343, contains: "fingerprint() const" },
  { file: "src/propertyOps/CurationDossier.cpp", line: 61, contains: "notClaimed" },
  { file: "src/propertyOps/CurationDossier.cpp", line: 74, contains: "notValidated" },
  { file: "src/propertyOps/PropertyOperation.H", line: 118, contains: "curation() const" },
];

// ---- the problems -----------------------------------------------------------

/** The problems at the end of the chapter, optional.  The six first keep the
 *  ids of the earlier page; the six numerical ones carry their answers. */
export const LS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "inverse-question", steps: [1],
    q: "How does parameter estimation differ in form from the solution of a flash or a bubble point?",
    options: [
      "The model is given and the state is unknown",
      "The state is given, as measured, and the unknown is the model's coefficients",
      "The pressure is unknown",
      "It needs no model",
    ],
    correct: 1,
    feedback: "A flash or a bubble point finds a state that satisfies a model; estimation reverses "
      + "the roles, with more measurements than unknowns, so that no residual is driven to zero.",
  },
  {
    id: "why-squares", steps: [2],
    q: "Minimizing the sum of squared residuals gives the maximum-likelihood estimator under which assumption?",
    options: [
      "Errors that are independent, normal, of zero mean and of equal variance",
      "Errors that are always positive",
      "Errors proportional to the measurement",
      "Errors that are all identical",
    ],
    correct: 0,
    feedback: "The estimator is the argument that minimizes the sum of squares (the sum is the criterion); it maximizes the likelihood when the errors are "
      + "independent, normal and of equal variance: a statement about the laboratory.",
  },
  {
    id: "lm", steps: [4],
    q: "What is the effect of the damping added to the diagonal in the Levenberg-Marquardt step?",
    options: [
      "At zero it gives the Gauss-Newton step; at a large value the step shortens and points down the gradient",
      "It fixes the number of iterations",
      "It sets the bounds on the parameters",
      "It doubles the Jacobian",
    ],
    correct: 0,
    feedback: "The damping interpolates between the Gauss-Newton step, fast near the minimum, "
      + "and a short step of steepest descent.",
  },
  {
    id: "in-sample", steps: [7],
    q: "A fit converges and the in-sample residuals are small.  What follows?",
    options: [
      "That the model is true",
      "That the model reproduces the points it was handed, which says as much about its flexibility as about its truth",
      "That the parameters are identifiable",
      "That the acceptance band was met",
    ],
    correct: 1,
    feedback: "With enough adjustable coefficients a model passes through any points, noise "
      + "included, which is why the engine labels the statistic in-sample.",
  },
  {
    id: "order", steps: [10, 11],
    q: "Why are the acceptance band and the held-out set declared before the fit?",
    options: [
      "Otherwise both can be chosen to be met, and the test decides nothing",
      "The solver needs them to start",
      "They set the initial guess",
      "They reduce the number of parameters",
    ],
    correct: 0,
    feedback: "The declaration is frozen before any fitting code runs, and the verdict is one "
      + "word from one function; a band set after the residual is seen is not a band.",
  },
  {
    id: "identifiable", steps: [9],
    q: "A model predicts well.  Does that show that each coefficient is separately determined?",
    options: [
      "Yes, always",
      "No: predicting well and being identifiable are separate claims, read from the standard errors, the correlations and the condition estimate",
      "Yes, if the residuals are small",
      "Only if there are two parameters",
    ],
    correct: 1,
    feedback: "Strongly correlated coefficients can leave a combination determined and each "
      + "of them not; the engine's rule tests inversion, degrees of freedom, condition and correlation.",
  },
  {
    id: "problem-reduced-sum", steps: [7],
    q: "A fit of m = 2 parameters to N = 5 points leaves the residuals +0.10, -0.20, 0.00, +0.10 and -0.10 K.  What is the reduced sum of squares s²?",
    options: [
      "0.0140 K²",
      "0.0233 K²",
      "0.0350 K²",
      "0.0700 K²",
    ],
    correct: 1,
    feedback: "The sum of squares is 0.01 + 0.04 + 0 + 0.01 + 0.01 = 0.07 K², the degrees of "
      + "freedom are 5 - 2 = 3, and s² = 0.07/3 = 0.0233 K².  The value 0.0140 divides by N, "
      + "0.0700 is the sum itself.",
    hint: "The divisor is the degrees of freedom, not the number of points.", hintStep: 7,
  },
  {
    id: "problem-interval", steps: [8],
    q: "A fit with 8 degrees of freedom has s² = 0.0100 K² and the diagonal entry of (J'J)⁻¹ for parameter b equals 400.  Taking t95 = 2.306 for 8 degrees of freedom, what is the half-width of the 95 % interval of b?",
    options: [
      "3.92 K",
      "9.22 K",
      "4.61 K",
      "2.00 K",
    ],
    correct: 2,
    feedback: "C_bb = s² (J'J)⁻¹_bb = 0.0100 × 400 = 4.00 K², the standard error is 2.00 K, and the "
      + "half-width is 2.306 × 2.00 = 4.61 K.  The normal value 1.96 would give 3.92 K, an interval 15 % narrower.",
    hint: "The interval uses the square root of the diagonal entry of C.", hintStep: 8,
  },
  {
    id: "problem-deviation", steps: [10, 11],
    q: "Four held-out points have residuals +0.10, -0.20, +0.15 and -0.05 K at measured temperatures 354, 353, 355 and 352 K.  The band is declared as 0.030 %.  What are the held-out AAD and the verdict?",
    options: [
      "0.141 %, notValidated",
      "0.035 %, validated",
      "0.035 %, notValidated",
      "0.035 %, heldOutPerformed",
    ],
    correct: 2,
    feedback: "The terms |r|/T are 0.0282, 0.0567, 0.0423 and 0.0142 %, whose mean is 0.0353 %.  "
      + "That exceeds the band of 0.030 %, so the verdict is notValidated.  Against a band of "
      + "0.061 % the same deviation would give validated.  The verdict heldOutPerformed requires "
      + "that no band was declared.",
    hint: "The deviation is the mean of |r|/T, as a percentage, over the four points.", hintStep: 10,
  },
  {
    id: "problem-damping", steps: [5],
    q: "A search starts at lambda0 = 1.0e-3 and its five iterations are accepted, accepted, rejected, rejected, accepted.  What is the damping after the fifth?",
    options: [
      "3.06e-3",
      "7.66e-3",
      "2.14e-3",
      "1.00e-3",
    ],
    correct: 2,
    feedback: "The factors are 0.7, 0.7, 2.5, 2.5 and 0.7, whose product is 2.14, so lambda is "
      + "2.14e-3.  The value 3.06e-3 omits the last acceptance; 7.66e-3 exchanges the two factors.",
    hint: "Accepted multiplies by 0.7 and rejected by 2.5.", hintStep: 5,
  },
  {
    id: "problem-fd-step", steps: [6],
    q: "The relative finite-difference step is 1e-4.  What step h does the engine take for a parameter b = 250 K?",
    options: [
      "1.0e-4 K",
      "2.5e-2 K",
      "2.5e-6 K",
      "0.25 K",
    ],
    correct: 1,
    feedback: "h = fdStep × max(|b|, 1) = 1e-4 × 250 = 0.025 K.  The step 1.0e-4 K applies to a "
      + "parameter of modulus below one.",
    hint: "The step is relative to the parameter where its modulus exceeds 1.", hintStep: 6,
  },
  {
    id: "problem-steps", steps: [3, 4],
    q: "The model r_i = p x_i - y_i has x = (1, 2, 3) and y = (1.1, 1.9, 3.2), and the search starts at p = 0.  What is the Marquardt step δ for damping λ = 1?",
    options: [
      "1.036",
      "2.071",
      "0.259",
      "0.518",
    ],
    correct: 3,
    feedback: "J = x, J'J = 14, J'r = -(1.1 + 3.8 + 9.6) = -14.5.  The Gauss-Newton step (λ = 0) is "
      + "14.5/14 = 1.036, which is the exact solution since the model is linear.  With λ = 1 the "
      + "diagonal is multiplied by 2 and δ = 14.5/28 = 0.518.",
    hint: "The damped normal equation is (1 + λ) J'J δ = -J'r for one parameter.", hintStep: 4,
  },
];
