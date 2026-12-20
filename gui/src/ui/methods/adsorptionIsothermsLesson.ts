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
  adsorptionIsothermsLesson — the text of the `adsorption-isotherms` chapter
  (handbook form, C535: docs/design/c535-handbook-chapter.md): adsorption
  equilibrium of one solute, its isotherms, and their regression on
  laboratory (c, q) points.

  Every number the chapter shows is the page's own arithmetic
  (gui/src/case/adsorptionIsotherms.ts).  The engine's isotherms
  (src/thermo/adsorbent/IsothermModel.cpp: henry and langmuir) are written
  for a gas, in partial pressure, and its isotherm regression
  (src/propertyOps/FitParameters.cpp) reads (T, p, q); the chapter states
  both forms and says where the page's arithmetic stands in.  The
  measurement behind that: docs/design/adsorption-isotherms-from-laboratory-data.md.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's opening paragraph: its summary. */
export const ISO_OPENING = "Adsorption equilibrium of a single solute is described, at one "
  + "temperature, by the isotherm \\(q = q^{*}(c)\\): the loading \\(q\\) of the adsorbent "
  + "(amount of solute per mass of solid, mol/kg or kg/kg) in equilibrium with the fluid "
  + "concentration \\(c\\) (mol/m³ or kg/m³).  Three relations cover most laboratory data: the "
  + "linear isotherm \\(q = K c\\), the Langmuir isotherm \\(q = q_\\mathrm{max}\\, c/(K_L + c)\\), "
  + "which saturates at \\(q_\\mathrm{max}\\), and the Freundlich isotherm \\(q = K_F\\, c^{n}\\), a "
  + "power law without saturation.  Their parameters are regressed on measured \\((c, q)\\) points, "
  + "by the classical straight lines in transformed variables or by least squares on \\(q\\) "
  + "itself; the standard errors of the parameters and the range of the measurements say "
  + "whether the data fix the parameters and whether they separate one model from another.  "
  + "The figure below is the regression of the data set selected in its controls, three "
  + "generated sets with stated parameters and noise, or points pasted by the reader.  It is "
  + "computed by this page: the engine evaluates the linear and Langmuir isotherms for a gas, in "
  + "partial pressure, and the sections on those isotherms give its form beside the page's.";

export const ISO_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Concentration and loading",
    body: "Adsorption is the accumulation of a species from a fluid on the surface of a solid; "
      + "the species is the adsorbate and the solid the adsorbent, a porous material with an "
      + "internal surface of hundreds of square metres per gram.  Two quantities locate the "
      + "solute.  The concentration c is the amount of solute per volume of fluid: mol/m³ "
      + "(numerically mmol/L) or kg/m³ (numerically g/L; 1 mg/L is 0.001 kg/m³).  The loading q "
      + "is the amount of solute per mass of adsorbent: mol/kg (numerically mmol/g) or kg/kg "
      + "(1 mg/g is 0.001 kg/kg).  The page accepts c in mg/L, g/L or mmol/L and q in mg/g, kg/kg "
      + "or mmol/g, and prints every parameter in the units of the points.  The loading is not "
      + "measured directly.  A known mass of adsorbent is contacted with a known volume of "
      + "solution until the concentration no longer changes, and the solute lost by the liquid "
      + "is assigned to the solid by the {@batch-solute-balance|batch solute balance}.  One flask gives one equilibrium point (c, q).",
    derivation: [
      { step: "Solute balance on one flask, between the start (concentration c_0, adsorbent "
          + "loading q_0) and equilibrium (concentration c, loading q):",
        eq: String.raw`V c_0 + M q_0 = V c + M q` },
      { step: "With fresh adsorbent, q_0 = 0:",
        eq: String.raw`q = \frac{V\,(c_0 - c)}{M}` },
    ],
    formula: String.raw`q = q_0 + \frac{V\,(c_0 - c)}{M}`,
    where: [
      { sym: "V", means: "volume of solution in the flask", unit: "L" },
      { sym: "c_0", means: "concentration of the solute before the adsorbent is added",
        unit: "mg/L, g/L or mmol/L" },
      { sym: "M", means: "mass of adsorbent in the flask", unit: "g" },
      { sym: "q_0", means: "loading of the adsorbent as added (zero when fresh); divided by the molar mass it is the loading in mol/kg, the engine's unit",
        unit: "mg/g, kg/kg or mmol/g" },
      { sym: "c", means: "concentration of the liquid at equilibrium",
        unit: "mg/L, g/L or mmol/L" },
      { sym: "q", means: "loading: amount of solute per mass of adsorbent, in equilibrium "
        + "with c", unit: "mg/g, kg/kg or mmol/g" },
    ],
    note: "The balance holds when c and q are on one basis, both mass or both molar.  It "
      + "assigns to the solid every loss of the liquid, so losses to the glass or by "
      + "evaporation are measured in a flask without adsorbent (Limits: equilibrium and blanks).",
  },
  {
    n: 2,
    title: "Isotherm and its shape",
    body: "At a fixed temperature each concentration has one equilibrium loading, and the curve "
      + "of q against c is the {@adsorption-isotherm|isotherm}.  A series of flasks at one temperature, with different "
      + "initial concentrations or different doses of adsorbent, gives its points.  The "
      + "curvature classifies it.  A favourable isotherm is concave to the concentration axis "
      + "(the second derivative of q is negative): the loading rises steeply at low "
      + "concentration and then more slowly.  A linear isotherm is a straight line through the "
      + "origin.  An unfavourable isotherm is convex: the loading stays low until the "
      + "concentration is high.  The Langmuir isotherm is favourable at every concentration; "
      + "the Freundlich isotherm is favourable for an exponent below 1 and unfavourable above 1.",
    formula: String.raw`q = q^{*}(c) \qquad \text{at fixed } T`,
    where: [
      { sym: "q^{*}", means: "the isotherm: the equilibrium loading as a function of the "
        + "concentration; the star marks equilibrium" },
      { sym: "T", means: "temperature, fixed along one isotherm", unit: "K" },
    ],
    note: "The shape governs a fixed bed.  On a favourable isotherm the high concentrations "
      + "of a front travel faster than the low ones and the front sharpens as it moves; on an "
      + "unfavourable isotherm it spreads.",
    leadsTo: {
      tool: "breakthrough", toolLabel: "Fixed-bed adsorption: the breakthrough curve",
      stepTitle: "Breakthrough curve",
      body: "The front of a favourable isotherm in a packed bed, and the state of the bed "
        + "when the solute first appears at its outlet.",
    },
  },
  {
    n: 3,
    title: "Linear isotherm",
    body: "The linear isotherm takes the loading proportional to the concentration.  It is "
      + "the limit of an isotherm with a finite slope at the origin, Langmuir's among them, at "
      + "low enough concentration, and the adsorbed-phase counterpart of Henry's law.  Its one "
      + "parameter K has the units of q divided by those of c.  The page evaluates q = K c in "
      + "the units of the points, at the temperature of the measurements, and K carries no "
      + "temperature dependence.  The engine's linear isotherm, model henry in "
      + "src/thermo/adsorbent/IsothermModel.cpp, is written for a gas: the loading in mol/kg is "
      + "proportional to the {@partial-pressure|partial pressure} of the adsorbate, with a Henry coefficient that "
      + "follows the {@vant-hoff-equation|van 't Hoff} relation from its value at a reference temperature declared "
      + "in the record.  At one temperature the two forms are the same relation, with the "
      + "partial pressure in the place of the concentration.",
    derivation: [
      { step: "The engine's form (gas phase), with the heat of adsorption negative for an "
          + "exothermic adsorption, so that the coefficient falls as the temperature rises:",
        eq: String.raw`\begin{aligned} q &= H(T)\, p \\ H(T) &= H_\mathrm{ref} \exp\!\left[ -\frac{\Delta H_\mathrm{ads}}{R} \left( \frac{1}{T} - \frac{1}{T_\mathrm{ref}} \right) \right] \end{aligned}` },
    ],
    formula: String.raw`q = K c`,
    where: [
      { sym: "K", means: "the linear (Henry) constant: loading per unit concentration",
        unit: "(units of q)/(units of c), e.g. L/g" },
      { sym: "H", means: "the engine's Henry coefficient at temperature T",
        unit: "mol/kg per unit of the record's pressure basis" },
      { sym: "p", means: "partial pressure of the adsorbate in the gas",
        unit: "the record's pressure basis, e.g. bar" },
      { sym: "H_\\mathrm{ref}", means: "Henry coefficient at the reference temperature" },
      { sym: "\\Delta H_\\mathrm{ads}", means: "heat of adsorption, negative when exothermic",
        unit: "J/mol" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
      { sym: "T_\\mathrm{ref}", means: "reference temperature of the record", unit: "K" },
    ],
  },
  {
    n: 4,
    title: "Langmuir isotherm",
    defines: [
      { id: "langmuir-isotherm", name: "Langmuir isotherm",
        terms: ["Langmuir"] },
    ],
    body: "The Langmuir isotherm follows from a fixed number of identical, independent sites, "
      + "each holding one molecule.  The loading saturates at the capacity q_max, the loading "
      + "of a full monolayer, and reaches half of it at the concentration K_L.  At "
      + "concentrations far below K_L the isotherm is linear with slope q_max/K_L, so data "
      + "confined to that region fix the ratio of the two parameters and not each of them.  "
      + "The page evaluates the form with K_L, in the units of the points.  The engine's "
      + "Langmuir isotherm, model langmuir in src/thermo/adsorbent/IsothermModel.cpp, is the "
      + "same site balance for a gas, written with the affinity b in the place of 1/K_L and the "
      + "partial pressure in the place of the concentration; b follows the van 't Hoff relation "
      + "from its value at the record's reference temperature, and q_max is constant.",
    derivation: [
      { step: "Let θ be the fraction of sites occupied.  Adsorption on empty sites proceeds "
          + "at a rate proportional to c and to (1 − θ), desorption from occupied sites at a "
          + "rate proportional to θ.  At equilibrium the rates are equal:",
        eq: String.raw`k_a\, c\,(1 - \theta) = k_d\, \theta` },
      { step: "Solve for θ, write K_L = k_d/k_a, and multiply by the loading of a full "
          + "surface, q = q_max θ:",
        eq: String.raw`\theta = \frac{c}{K_L + c} \;\Rightarrow\; q = \frac{q_\mathrm{max}\, c}{K_L + c}` },
      { step: "The same relation with the affinity b = 1/K_L:",
        eq: String.raw`q = \frac{q_\mathrm{max}\, b\, c}{1 + b\, c}, \quad b = \frac{1}{K_L}` },
      { step: "Limit of low concentration:",
        eq: String.raw`q \to \frac{q_\mathrm{max}}{K_L}\, c = K c \quad (c \ll K_L)` },
      { step: "The engine's form (gas phase), with b in the reciprocal of the record's "
          + "pressure basis:",
        eq: String.raw`\begin{aligned} q &= \frac{q_\mathrm{max}\, b(T)\, p}{1 + b(T)\, p} \\ b(T) &= b_\mathrm{ref} \exp\!\left[ -\frac{\Delta H_\mathrm{ads}}{R} \left( \frac{1}{T} - \frac{1}{T_\mathrm{ref}} \right) \right] \end{aligned}` },
    ],
    formula: String.raw`q = \frac{q_\mathrm{max}\, c}{K_L + c}`,
    where: [
      { sym: "q_\\mathrm{max}", means: "the Langmuir capacity: the loading when every site is "
        + "occupied", unit: "units of q" },
      { sym: "K_L", means: "the Langmuir half-saturation concentration: the c at which half "
        + "the sites are occupied", unit: "units of c" },
      { sym: "\\theta", means: "fraction of the sites occupied, between 0 and 1" },
      { sym: "k_a", means: "rate constant of adsorption onto an empty site" },
      { sym: "k_d", means: "rate constant of desorption from an occupied site" },
      { sym: "b", means: "the Langmuir affinity, 1/K_L", unit: "1/(units of c); in the engine, "
        + "1/(pressure basis)" },
      { sym: "b_\\mathrm{ref}", means: "affinity at the reference temperature" },
    ],
    note: "Agreement of the Langmuir relation with a set of points does not establish the "
      + "site model (Limits: Langmuir's assumptions).",
  },
  {
    n: 5,
    title: "Freundlich isotherm",
    body: "The Freundlich isotherm is a power law.  It describes a surface whose sites differ "
      + "in energy, the strongest filling first, and was proposed as an empirical relation for "
      + "adsorption from solution.  Its exponent n is dimensionless: below 1 the isotherm is "
      + "favourable, at 1 linear, above 1 unfavourable.  The factor K_F is the loading at "
      + "c = 1 in the units chosen, so its value changes with those units.  The relation has "
      + "neither limit of the Langmuir isotherm: for n below 1 its slope grows without bound "
      + "as c falls to zero, so it does not reduce to a linear isotherm at low concentration, "
      + "and q grows without bound as c rises, so it predicts no capacity.  It is an "
      + "interpolation formula for the measured range.  The Freundlich isotherm on this page "
      + "is the page's arithmetic only; the engine's isotherm models are the linear and the "
      + "Langmuir ones.",
    derivation: [
      { step: "Slope of the isotherm:",
        eq: String.raw`\frac{\mathrm{d}q}{\mathrm{d}c} = n\, K_F\, c^{n - 1}` },
    ],
    formula: String.raw`q = K_F\, c^{n}`,
    where: [
      { sym: "K_F", means: "the Freundlich factor: the loading at c = 1 in the units chosen",
        unit: "(units of q) (units of c)-n" },
      { sym: "n", means: "the Freundlich exponent, written n here (some texts write it 1/n; "
        + "Limits: conventions)" },
      { sym: "\\mathrm{d}q/\\mathrm{d}c", means: "the slope of the isotherm",
        unit: "(units of q)/(units of c)" },
    ],
  },
  {
    n: 6,
    title: "Fitting by linearised plots",
    body: "The classical regression transforms the isotherm into a straight line and fits "
      + "that line by ordinary least squares.  The Langmuir isotherm is a straight line in 1/q "
      + "against 1/c, with intercept 1/q_max and slope K_L/q_max; the Freundlich isotherm is a "
      + "straight line in log q against log c, with intercept log K_F and slope n.  The line "
      + "minimises the squared deviations of the transformed variable, not of q.  The "
      + "reciprocal turns the smallest loadings into the largest ordinates, so on the "
      + "double-reciprocal plot the points of lowest concentration, usually the least precise, "
      + "control the line; the logarithm weights the points by their relative error.  The "
      + "coefficient of determination of such a line measures the scatter of the transformed "
      + "points about it, not the agreement of the isotherm with q.  The page fits both lines, "
      + "reports the parameters they imply, and gives no Langmuir parameters when the "
      + "intercept or the slope of the double-reciprocal line is not positive.",
    derivation: [
      { step: "Langmuir, inverted term by term (the double-reciprocal form):",
        eq: String.raw`\frac{1}{q} = \frac{1}{q_\mathrm{max}} + \frac{K_L}{q_\mathrm{max}}\,\frac{1}{c}` },
      { step: "Freundlich, in logarithms:",
        eq: String.raw`\log_{10} q = \log_{10} K_F + n\,\log_{10} c` },
    ],
    formula: String.raw`\begin{aligned} y &= a + m\, x \\ m &= \frac{\sum_i (x_i - \bar{x})(y_i - \bar{y})}{\sum_i (x_i - \bar{x})^2}, \quad a = \bar{y} - m\, \bar{x} \end{aligned}`,
    where: [
      { sym: "\\log_{10}", means: "logarithm to base 10" },
      { sym: "x", means: "the transformed abscissa: 1/c (Langmuir) or log c (Freundlich)" },
      { sym: "y", means: "the transformed ordinate: 1/q (Langmuir) or log q (Freundlich)" },
      { sym: "a", means: "intercept of the fitted line" },
      { sym: "m", means: "slope of the fitted line" },
      { sym: "i", means: "index of a measured point" },
      { sym: "x_i", means: "transformed abscissa of point i" },
      { sym: "y_i", means: "transformed ordinate of point i" },
      { sym: "\\bar{x}", means: "mean of the x_i" },
      { sym: "\\bar{y}", means: "mean of the y_i" },
    ],
    note: "Each linearised form weights the points differently and returns different "
      + "parameters from the same data, so the form used belongs to the reported result "
      + "(Limits: conventions).",
  },
  {
    n: 7,
    title: "Fitting by direct least squares",
    body: "The direct fit minimises the weighted sum of squared {@residual|residuals} in q, the quantity "
      + "measured.  With unit weights the residuals are absolute, which assumes every loading "
      + "carries the same error in the units of q; with weights 1/q_i they are relative, which "
      + "assumes the same percentage error.  The linear isotherm is linear in K and has a "
      + "closed form.  The Langmuir and Freundlich isotherms are not linear in their "
      + "parameters, and the page minimises S by the Levenberg-Marquardt iteration in "
      + "gui/src/case/adsorptionIsotherms.ts: it starts from the linearised fit, iterates on "
      + "the logarithm of q_max, K_L and K_F (which keeps them positive) and on n itself, "
      + "starts the damping at 0.001, divides it by ten after a step that lowers S and "
      + "multiplies it by ten after one that does not, and stops when the step or the relative "
      + "decrease of S is negligible.  The engine's isotherm regression (property operation "
      + "fitParameters with residual kind isotherm, src/propertyOps/FitParameters.cpp) treats "
      + "the gas-phase Langmuir isotherm: it reads rows of T, p and q in K, Pa and mol/kg, fits "
      + "q_max, the reference affinity and the heat of adsorption, the positive ones in "
      + "logarithm, and weights the residuals in q as absolute, as relative to q with a "
      + "declared lower bound on the divisor, or by a column of standard deviations in the "
      + "data.  It takes no concentration, so a liquid-phase point is regressed by the page.",
    derivation: [
      { step: "Linear isotherm, from dS/dK = 0:",
        eq: String.raw`K = \frac{\sum_i w_i^2\, c_i\, q_i}{\sum_i w_i^2\, c_i^2}` },
      { step: "Levenberg-Marquardt: linearise the model about the current β and solve the "
          + "damped normal equations for the step δ:",
        eq: String.raw`\begin{aligned} &\left( J^\mathrm{T} W J + \lambda\, \mathrm{diag}(J^\mathrm{T} W J) \right) \delta \\ &\qquad = -J^\mathrm{T} W r \end{aligned}` },
      { step: "with the {@jacobian|Jacobian} and the residuals",
        eq: String.raw`\begin{aligned} J_{ik} &= \frac{\partial q^{*}(c_i;\beta)}{\partial \beta_k} \\ r_i &= q^{*}(c_i;\beta) - q_i \end{aligned}` },
    ],
    formula: String.raw`S(\beta) = \sum_{i=1}^{N} w_i^2 \left[ q^{*}(c_i;\beta) - q_i \right]^2`,
    where: [
      { sym: "S", means: "the weighted sum of squared residuals" },
      { sym: "\\beta", means: "the parameter vector of the model: (K), (q_max, K_L) or "
        + "(K_F, n)" },
      { sym: "N", means: "number of measured points" },
      { sym: "w_i", means: "weight of point i: 1 (absolute residuals) or 1/q_i (relative)" },
      { sym: "c_i", means: "measured concentration of point i", unit: "units of c" },
      { sym: "q_i", means: "measured loading of point i", unit: "units of q" },
      { sym: "J", means: "the Jacobian: derivative of each model loading with respect to "
        + "each parameter" },
      { sym: "J_{ik}", means: "one element of J" },
      { sym: "k", means: "index of a parameter" },
      { sym: "\\beta_k", means: "the k-th parameter" },
      { sym: "W", means: "the diagonal matrix of the squared weights" },
      { sym: "\\lambda", means: "the damping: large, a short step along the gradient; small, "
        + "a Gauss-{@newton-method|Newton step}" },
      { sym: "\\delta", means: "the step in the parameters" },
      { sym: "r", means: "the vector of residuals r_i" },
      { sym: "r_i", means: "residual of point i: model minus measurement", unit: "units of q" },
      { sym: "\\mathrm{T}", means: "the transpose" },
      { sym: "\\mathrm{diag}", means: "the diagonal of a matrix, as a diagonal matrix" },
    ],
    note: "The two weightings give different parameters from data that span several decades "
      + "of concentration; the weighting is part of the reported result (Limits: error model).",
  },
  {
    n: 8,
    title: "Residuals and standard errors",
    body: "A regression is judged by its residuals.  Those of a relation with the right shape "
      + "scatter about zero without pattern; a wrong shape leaves a run of one sign followed "
      + "by a run of the other, whatever the size of the residuals.  The root-mean-square "
      + "residual is the mean distance of the curve from the points, in the units of q; the "
      + "largest relative error is the miss at the worst point.  Neither measures how well the "
      + "parameters are determined: two parameters that compensate each other can both be "
      + "uncertain while the curve passes through the points.  The standard error of a "
      + "parameter is the change of that parameter the scatter of the points allows.  It is "
      + "computed from the variance of the weighted residuals, with one degree of freedom "
      + "spent per parameter, and the Jacobian at the solution.  A standard error comparable "
      + "to its parameter means the data do not determine that parameter.  The page prints "
      + "the standard error as infinite when the matrix of the normal equations is singular.",
    derivation: [
      { step: "Variance of one weighted measurement, estimated from the residuals:",
        eq: String.raw`s^2 = \frac{S(\hat\beta)}{N - p_\beta}` },
      { step: "Covariance of the parameters near the minimum, and the standard error of "
          + "each:",
        eq: String.raw`\begin{aligned} \mathrm{Cov}(\hat\beta) &\approx s^2 \left( J^\mathrm{T} W J \right)^{-1} \\ \mathrm{se}(\hat\beta_k) &= \sqrt{\mathrm{Cov}_{kk}} \end{aligned}` },
    ],
    formula: String.raw`\begin{aligned} \mathrm{RMS} &= \sqrt{\frac{1}{N}\sum_{i=1}^{N} r_i^2} \\ e_\mathrm{max} &= \max_i \left| \frac{r_i}{q_i} \right| \end{aligned}`,
    where: [
      { sym: "\\mathrm{RMS}", means: "root-mean-square residual on q", unit: "units of q" },
      { sym: "e_\\mathrm{max}", means: "largest relative error over the points" },
      { sym: "s^2", means: "the estimated variance of one weighted measurement" },
      { sym: "\\hat\\beta", means: "the fitted parameters, at the minimum of S" },
      { sym: "p_\\beta", means: "number of parameters of the model (1 or 2)" },
      { sym: "\\mathrm{Cov}", means: "covariance matrix of the fitted parameters" },
      { sym: "\\hat\\beta_k", means: "the k-th fitted parameter" },
      { sym: "\\mathrm{Cov}_{kk}", means: "the k-th diagonal element of the covariance matrix" },
      { sym: "\\mathrm{se}", means: "standard error" },
    ],
    note: "The standard errors rest on a linear approximation of the model about the "
      + "solution (Limits: assumptions of the standard errors).",
  },
  {
    n: 9,
    title: "Discrimination between models",
    body: "Whether a set of points separates the three relations depends on the range it "
      + "covers.  Below about a tenth of the Langmuir plateau the Langmuir curve is nearly "
      + "straight, the three relations agree within the scatter, and only the initial slope "
      + "q_max/K_L is determined.  The capacity is determined by points near the plateau; "
      + "the initial slope by points in the proportional region; the Freundlich exponent by "
      + "the span of the concentrations, since a power law and a gently curved isotherm "
      + "coincide over a short range.  The page computes four indicators from the measured "
      + "range and the direct Langmuir and Freundlich fits and reports what the points leave "
      + "undetermined, with these thresholds: the highest point below 10 % of the fitted "
      + "plateau (models not separable), below 50 % (capacity read from curvature only); "
      + "the lowest point above 50 % (initial slope extrapolated); a span under one decade "
      + "(exponent loosely determined); an exponent within two standard errors of 1 (no "
      + "curvature beyond the scatter).  The thresholds are conventions of this page.  The "
      + "plateau they refer to is the fitted one, so where the Langmuir relation itself "
      + "represents the points poorly they describe that fit.",
    formula: String.raw`\begin{aligned} D &= \log_{10} \frac{c_\mathrm{max}}{c_\mathrm{min}} \\ \theta_\mathrm{max} &= \frac{c_\mathrm{max}}{K_L + c_\mathrm{max}}, \quad \theta_\mathrm{min} = \frac{c_\mathrm{min}}{K_L + c_\mathrm{min}} \\ z_n &= \frac{\left| n - 1 \right|}{\mathrm{se}(n)} \end{aligned}`,
    where: [
      { sym: "D", means: "decades of concentration spanned by the points (a decade is a "
        + "factor of ten)" },
      { sym: "c_\\mathrm{max}", means: "highest measured concentration", unit: "units of c" },
      { sym: "c_\\mathrm{min}", means: "lowest measured concentration", unit: "units of c" },
      { sym: "\\theta_\\mathrm{max}", means: "fraction of the fitted Langmuir plateau reached "
        + "at the highest point" },
      { sym: "\\theta_\\mathrm{min}", means: "the same at the lowest point" },
      { sym: "z_n", means: "distance of the Freundlich exponent from 1, in its standard errors" },
    ],
  },
  {
    n: 10,
    title: "Single-stage batch dose",
    body: "The flask balance is also a design equation.  A volume of solution contacted with "
      + "a dose of adsorbent until equilibrium ends at a state that satisfies the isotherm "
      + "and the balance.  In the plane of q against c the balance is a straight line, the "
      + "{@operating-line|operating line}, from the initial state (c_0, q_0) with slope −V/M; its intersection "
      + "with the isotherm is the final state.  For a specified final concentration the "
      + "isotherm gives the loading there and the balance gives the dose.  The page computes "
      + "the dose on the fitted isotherm selected, after converting c and q to one basis, and "
      + "gives no dose when the bases differ or when the adsorbent as added already holds "
      + "more than the isotherm allows at the final concentration.",
    formula: String.raw`\begin{aligned} q &= q_0 + \frac{V}{M}\,(c_0 - c) \\ M &= \frac{V\,(c_0 - c)}{q^{*}(c) - q_0} \end{aligned}`,
    where: [
      { sym: "q^{*}(c)", means: "the fitted isotherm's loading at the final concentration",
        unit: "units of q" },
    ],
    note: "The isotherm is read at the final concentration, which should lie inside the "
      + "measured range; the page marks a target outside it.  The balance is for one stage: "
      + "on a favourable isotherm the same removal in two stages, or in a column, takes less "
      + "adsorbent, which this page does not compute.",
    leadsTo: {
      tool: "batch-adsorption", toolLabel: "Batch adsorption in a stirred tank",
      stepTitle: "Cross-current stages",
      body: "The same balance on several stages, crossflow and countercurrent, the dose "
        + "against the removal, and the contact time.",
    },
  },
];

export const ISO_LIMITS: readonly LessonLimit[] = [
  {
    id: "one-temperature",
    title: "One temperature",
    body: "Every parameter on the page belongs to the temperature the points were measured "
      + "at.  Adsorption is exothermic, so the loading usually falls as the temperature "
      + "rises; carrying an isotherm to another temperature needs a heat of adsorption, "
      + "which these data do not contain.",
  },
  {
    id: "one-solute",
    title: "Single solute",
    body: "The models describe one solute alone.  In a real water several solutes compete "
      + "for the same sites, and a single-solute isotherm overstates the capacity for each "
      + "of them.",
  },
  {
    id: "range",
    title: "Measured range",
    body: "Outside the concentrations measured, the three models diverge -- Freundlich keeps "
      + "rising where Langmuir levels off -- and nothing in the data says which is right.  "
      + "The page shades that region on every plot and marks a batch target that falls in it.",
  },
  {
    id: "equilibrium",
    title: "Equilibrium and blanks",
    body: "A measured c or q is only as good as the flask it came from: a solute can also be "
      + "lost to the glass or by evaporation, so a flask with no adsorbent (a blank) is "
      + "shaken alongside, and the loading is taken from the difference.  Each point is assumed to be at equilibrium.  A flask taken off the shaker too "
      + "early reports a loading below the isotherm, and no model fitted to it can know.  "
      + "How fast the solid fills is a separate measurement.",
  },
  {
    id: "errors",
    title: "Error model",
    body: "Absolute residuals assume every loading is measured to the same number of mg/g; "
      + "relative residuals assume to the same percentage.  Over several decades of "
      + "concentration the two choices give different parameters, and the page shows both.  "
      + "The standard errors are only as good as the choice.",
  },
  {
    id: "model-assumptions",
    title: "Langmuir's assumptions",
    body: "For a liquid on an activated carbon the Langmuir assumptions (identical, independent "
      + "sites) rarely all hold, and Freundlich's power law was proposed as an empirical "
      + "description.",
  },
  {
    id: "conventions",
    title: "Conventions and sources",
    body: "The Freundlich exponent is written n here, as in the course text this page follows "
      + "(Geankoplis, Hersel and Lepek, 5th ed., ch. 28); other books write the exponent as "
      + "1/n, and then 1/n below 1 is favourable.  The Langmuir straight line drawn here is "
      + "1/q against 1/c, the form of that text; other books plot c/q against c (slope "
      + "1/q_max, intercept K_L/q_max), which distorts the points less.  The batch balance "
      + "reproduces that text's Example 28.2-1 (phenol on carbon).",
  },
  {
    id: "fit-scheme",
    title: "Iteration scheme",
    body: "The page iterates on the logarithm of each positive parameter (q_max, K_L, K_F), "
      + "so they cannot turn negative, and starts from the straight-line fit.  The linear "
      + "model needs no iteration: K = Σ w² c q / Σ w² c².",
  },
  {
    id: "se-assumptions",
    title: "Assumptions of the standard errors",
    body: "The standard errors assume the errors are independent, of equal size after "
      + "weighting, and that the model is close to linear in its parameters over their "
      + "uncertainty.  The last is the weakest: when a standard error is as large as its "
      + "parameter, the linear approximation behind it is no longer good.",
  },
  {
    id: "no-engine",
    title: "Page arithmetic and the engine",
    body: "Choupo's engine carries the Henry and Langmuir isotherms for a gas, in partial "
      + "pressure, and fits them to measured (T, p, q) data; it has no liquid-phase "
      + "isotherm and no Freundlich model.  Every fit and every number here is computed by "
      + "this page, in the browser, from the formulas written on it.",
  },
];

/** The problems at the foot of the chapter; each names the section it rests on. */
export const ISO_QUIZ: readonly QuizQuestion[] = [
  {
    id: "words", steps: [1],
    q: "A flask holds 1 L of solution and 2 g of fresh adsorbent.  At equilibrium the liquid has lost 3 mmol of solute.  What is the loading q?",
    options: [
      "3 mmol/L",
      "1.5 mmol/g",
      "6 mmol/g",
      "0.67 mmol/g",
    ],
    correct: 1,
    feedback: "The loading is the solute held per mass of adsorbent: 3 mmol on 2 g is "
      + "1.5 mmol/g.  A concentration is per volume of liquid, a loading per mass of "
      + "solid.",
  },
  {
    id: "favourable", steps: [2],
    q: "An isotherm is concave: the loading rises steeply at low concentration, then levels off.  What does that shape imply for a concentration front in a packed bed?",
    options: [
      "The front spreads as it travels",
      "The front sharpens as it travels, so breakthrough is steep",
      "The bed behaves as if the isotherm were linear",
      "The solute never appears at the outlet",
    ],
    correct: 1,
    feedback: "On a favourable (concave) isotherm the high concentrations travel "
      + "faster than the low ones, so the front sharpens.  On an unfavourable (convex) "
      + "one it spreads.",
  },
  {
    id: "langmuir-sites", steps: [4, 5],
    q: "Which assumption does the Langmuir isotherm make that the Freundlich power law does not?",
    options: [
      "The solid is not saturable",
      "The sites are not alike, the strongest filling first",
      "A fixed number of identical, independent sites, so the solid saturates at q_max",
      "The loading is proportional to the concentration",
    ],
    correct: 2,
    feedback: "The Langmuir isotherm counts sites and saturates.  The Freundlich "
      + "isotherm lacks a saturation and describes unlike sites; the linear isotherm is "
      + "a proportionality.  Agreement with the points does not establish a mechanism.",
  },
  {
    id: "linearised-fit", steps: [6, 7],
    q: "Why can a straight-line fit of 1/q against 1/c give different parameters from a direct fit of q?",
    options: [
      "The transformed fit minimises squared errors of the transformed variable, and 1/q lets the least precise low-concentration points control the line",
      "The straight-line fit is always the more accurate",
      "The direct fit ignores the measured points at low concentration",
      "Both fits must give the same parameters if the model is right",
    ],
    correct: 0,
    feedback: "The reciprocal turns the smallest loadings into the largest "
      + "ordinates, so the points that are usually the least precise dominate.  "
      + "The direct fit minimises the errors in q, the quantity measured.",
  },
  {
    id: "good-fit-uncertain", steps: [8],
    q: "A curve passes close to all the points, yet the standard error of one parameter is as large as the parameter.  What do the data establish?",
    options: [
      "The model is wrong and must be replaced",
      "The data do not determine that parameter, however well the curve fits",
      "The standard error is invalid and can be ignored",
      "The residuals must have a pattern",
    ],
    correct: 1,
    feedback: "The RMS residual measures the distance of the curve from the points, "
      + "not how well the parameters are determined; parameters that compensate each "
      + "other can both be uncertain while the curve fits.",
  },
];
