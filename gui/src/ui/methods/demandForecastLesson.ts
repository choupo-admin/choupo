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
  Demand forecast for a drug product -- the chapter (commission C210,
  synthesis item E8; a handbook chapter with a live engine since C535,
  docs/design/c535-handbook-chapter.md), as DATA.  Pinned by
  tests/demandForecast.test.ts.

  FORM.  `form: "handbook"`: the opening paragraph is the summary; the figure
  (the three forecasts against the design production) and its controls come
  first; one section per quantity or method; worked examples where their
  quantity is defined; problems last.

  WHAT IS THE ENGINE'S.  The engine forecasts no demand.  It reads two
  declarations that a forecast produces: the list `rampUp` (the production
  fraction of each of the first operating years, src/postProcessing/
  EconomicsPass.cpp) and the design production `perYear` of a `batchPlan`
  (src/postProcessing/BatchPlanPass.cpp).  The chapter runs one case for each
  (choupoSolve in the browser): the ammonia plant economics03_startup_years
  at its declared rampUp, and the donepezil tablet plant with `perYear` set
  from the chapter's design production.  Everything about the market is the
  chapter's arithmetic on declared inputs, marked so.  No engine figure is
  typed in this file.

  SOURCES.  The least-squares and prediction-interval relations and the
  logistic share are derived in the chapter; the defined daily dose is the WHO
  Collaborating Centre's (lessonReferences.json, verified).  No book chapter or
  equation number is cited.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export const DEMAND_OPENING =
  "A plant is sized for a yearly volume that has not been sold yet. The history of a market is a measurement; the volume of the years the plant will "
  + "operate is a forecast, and every forecast rests on an assumption that the history cannot test. The chapter sets three methods beside each other on one "
  + "history: a linear trend, \\(y=a+b\\,t\\), with the prediction interval of a new year; a count of doses from the patients, "
  + "\\(P=N\\,p\\,q\\,m\\,c\\,u\\cdot 365/D_{\\mathrm{pack}}\\); and a logistic share of the market, \\(S(j)=S_{\\max}/(1+e^{-k(j-j_{1/2})})\\). What the plant "
  + "sells is the market volume times the share the plant holds times a capacity factor \\(\\varphi\\), a number that a report either states or leaves "
  + "implicit. The result reaches the economics as two declarations: the production fraction \\(u_j\\) of each of the first operating years and the design "
  + "production in kilograms. The engine forecasts no demand; it reads those two declarations, and the chapter runs one case for each to show what the engine "
  + "does with them. The history, the population, the shares and the factors of the controls are round numbers that illustrate the arithmetic, marked as such, "
  + "and no forecast is a measurement.";

export const DEMAND_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Units of a series",
    body: "A series of sales is written in packs, in thousands of packs, in millions of packs or in defined daily doses. The defined daily dose (DDD) is, in the "
      + "wording of the WHO Collaborating Centre for Drug Statistics Methodology, the assumed average maintenance dose per day for a drug used for its main "
      + "indication in adults; a pack holds a stated number of them. The arithmetic of the chapter is done in plain units, and the scale of the series enters once, "
      + "as a factor. A slip of one scale multiplies every later number by 1000 and gives a plant a thousand times too large or too small, with an economics that "
      + "stays internally consistent. Two checks follow. A series whose adjacent years differ by a factor of ten or more has the pattern of a thousands value "
      + "among millions, and the computation waits until the series is corrected or the jump is confirmed as real. A design production that differs from the "
      + "mean forecast by two {@order-of-magnitude|orders of magnitude} draws a warning.",
    formula: String.raw`x_{\mathrm{units}}=x\,f_{\mathrm{scale}}\qquad f_{\mathrm{scale}}\in\{1,\;10^{3},\;10^{6}\}\qquad x_{\mathrm{packs}}=\frac{x_{\mathrm{DDD}}}{D_{\mathrm{pack}}}`,
    where: [
      { sym: "x_{\\mathrm{units}}", means: "the quantity in plain units (packs or doses)", unit: "packs or doses per year" },
      { sym: "x", means: "the quantity as written in the series" },
      { sym: "f_{\\mathrm{scale}}", means: "the scale of the series: 1 for units, 1000 for thousands, 1 000 000 for millions" },
      { sym: "x_{\\mathrm{packs}}", means: "the quantity of a series written in doses, expressed in packs", unit: "packs per year" },
      { sym: "x_{\\mathrm{DDD}}", means: "the quantity of a series written in doses", unit: "DDD per year" },
      { sym: "D_{\\mathrm{pack}}", means: "defined daily doses in one pack", unit: "DDD per pack" },
    ],
    note: "In the engine: `perYear` of a `batchPlan` is a mass with its unit (system/postDict); the engine reads no pack count and no scale word, so the conversion of this section precedes the entry.",
  },
  {
    n: 2,
    title: "Method A: linear trend",
    body: "A straight line is fitted to the observed years by least squares. The slope \\(b\\) is the average yearly change; \\(R^{2}\\) is the share of the variance of "
      + "the history that the line explains; \\(s\\), the standard error of the regression, is the root of the {@residual|residual} sum of squares over \\(n-2\\) degrees of "
      + "freedom. The t statistic of the slope, \\(b\\) over its standard error \\(s/\\sqrt{S_{tt}}\\), and its p value measure whether the history can be told from a "
      + "flat one; with eight or ten years the answer is often that it cannot. The band around a future year is the prediction interval of a new observation. It "
      + "is wider than the uncertainty of the line itself because it includes the scatter of a single year, and it widens with the distance of the year from the "
      + "mean year of the history. What the method assumes, and no statistic tests, is that the cause of the trend persists: no new competitor, no guideline change, "
      + "no price cut. A line that falls below zero within the horizon is set to zero there and announced.",
    formula: String.raw`y=a+b\,t\qquad b=\frac{S_{ty}}{S_{tt}}\qquad R^{2}=1-\frac{\mathrm{SSE}}{S_{yy}}\qquad \hat y_0\pm t_{\nu}\,s\sqrt{1+\frac{1}{n}+\frac{(t_0-\bar t)^{2}}{S_{tt}}}`,
    where: [
      { sym: "y", means: "market volume of the molecule in a year", unit: "packs per year" },
      { sym: "t", means: "calendar year" },
      { sym: "a", means: "intercept of the fitted line" },
      { sym: "b", means: "slope: the average yearly change", unit: "packs per year per year" },
      { sym: "S_{ty}", means: "sum over the years of (year - mean year)(volume - mean volume)" },
      { sym: "S_{tt}", means: "sum over the years of (year - mean year) squared" },
      { sym: "S_{yy}", means: "sum over the years of (volume - mean volume) squared" },
      { sym: "R^{2}", means: "share of the variance of the history that the line explains" },
      { sym: "\\mathrm{SSE}", means: "sum of the squared residuals of the fit" },
      { sym: "\\hat y_0", means: "the fitted value in the forecast year", unit: "packs per year" },
      { sym: "t_{\\nu}", means: "Student's t quantile for the chosen level with n - 2 degrees of freedom" },
      { sym: "s", means: "standard error of the regression: the square root of SSE over n - 2", unit: "packs per year" },
      { sym: "n", means: "number of years in the history" },
      { sym: "t_0", means: "the forecast year" },
      { sym: "\\bar t", means: "the mean of the years in the history" },
      { sym: "t_k", means: "the k-th year of the history" },
      { sym: "y_k", means: "the volume observed in the k-th year", unit: "packs per year" },
      { sym: "\\bar y", means: "the mean of the volumes of the history", unit: "packs per year" },
      { sym: "y_0", means: "the volume that will be observed in the forecast year", unit: "packs per year" },
      { sym: "\\varepsilon_0", means: "the random scatter of the forecast year about the true line", unit: "packs per year" },
      { sym: "\\sigma", means: "standard deviation of the scatter of one year about the true line, estimated by s", unit: "packs per year" },
      { sym: "\\mathrm{Var}", means: "variance of the quantity in the brackets" },
    ],
    derivation: [
      { step: "Least squares minimises the sum of the squared residuals. Setting the derivatives with respect to \\(a\\) and \\(b\\) to zero gives the two normal equations.",
        eq: String.raw`\sum_k\,(y_k-a-b\,t_k)=0\qquad \sum_k\,t_k\,(y_k-a-b\,t_k)=0` },
      { step: "The first gives the line through the mean point, and substituting it in the second gives the slope.",
        eq: String.raw`a=\bar y-b\,\bar t\qquad b=\frac{S_{ty}}{S_{tt}}` },
      { step: "The fitted value in a forecast year is \\(\\bar y+b\\,(t_0-\\bar t)\\), the mean and the slope being uncorrelated, so that its variance is the sum of the two.",
        eq: String.raw`\mathrm{Var}(\hat y_0)=\sigma^{2}\left[\frac{1}{n}+\frac{(t_0-\bar t)^{2}}{S_{tt}}\right]` },
      { step: "A new observation \\(y_0=a+b\\,t_0+\\varepsilon_0\\) adds the scatter \\(\\varepsilon_0\\) of its own year, independent of the fit, so that the variances add.",
        eq: String.raw`\mathrm{Var}(y_0-\hat y_0)=\sigma^{2}\left[1+\frac{1}{n}+\frac{(t_0-\bar t)^{2}}{S_{tt}}\right]` },
      { step: "With \\(\\sigma\\) estimated by \\(s\\) on \\(n-2\\) degrees of freedom the error divided by its estimated standard deviation follows Student's t distribution, which gives the interval of the formula above." },
    ],
    note: "In the engine: no regression, no forecast and no band; the sold quantity enters the engine only through the two declarations of the last section.",
  },
  {
    n: 3,
    title: "Method B: count of doses from the patients",
    body: "Instead of extending the sales, the doses are counted: the population, times the fraction that has the condition, times the fraction under drug treatment, "
      + "times the fraction of the treated that are on this molecule (the treatment share), times the fraction of days on which the dose is taken (adherence). "
      + "Each patient-day taken is one DDD, or a stated multiple of it, and a pack holds a number of them. The treated population grows at a declared yearly rate. "
      + "The method needs no history, which is its strength in a new market, and every factor in it is a figure from a prevalence study or an estimate, which is "
      + "its weakness: five uncertain factors multiplied. The one available check compares its base year with the last observed year of the history; the ratio "
      + "of the two is the reconciliation, and a ratio far from 1 shows a factor or the series to be wrong.",
    formula: String.raw`P=\frac{N\,p\,q\,m\,c\,u\,365}{D_{\mathrm{pack}}}\qquad P_j=P_0\,(1+g)^{j}`,
    where: [
      { sym: "P", means: "packs of the molecule consumed in a year", unit: "packs per year" },
      { sym: "N", means: "population of the market", unit: "persons" },
      { sym: "p", means: "prevalence of the condition: the fraction of the population that has it" },
      { sym: "q", means: "fraction of patients under drug treatment" },
      { sym: "m", means: "treatment share: the fraction of the treated patients on this molecule" },
      { sym: "c", means: "adherence: the fraction of days the dose is taken" },
      { sym: "u", means: "defined daily doses taken per patient per day when the dose is taken", unit: "DDD per day" },
      { sym: "D_{\\mathrm{pack}}", means: "defined daily doses in one pack", unit: "DDD per pack" },
      { sym: "P_j", means: "packs consumed in year j after the base year", unit: "packs per year" },
      { sym: "P_0", means: "packs consumed in the base year", unit: "packs per year" },
      { sym: "g", means: "yearly growth of the treated population", unit: "fraction per year" },
      { sym: "j", means: "years after the base year, 0 for the base year itself" },
      { sym: "n_{\\mathrm{pat}}", means: "patients on the molecule", unit: "persons" },
      { sym: "n_{\\mathrm{DDD}}", means: "defined daily doses taken in a year", unit: "DDD per year" },
    ],
    derivation: [
      { step: "The patients on the molecule are the population times the three fractions.",
        eq: String.raw`n_{\mathrm{pat}}=N\,p\,q\,m` },
      { step: "Each patient takes \\(u\\) doses on the fraction \\(c\\) of the 365 days of the year.",
        eq: String.raw`n_{\mathrm{DDD}}=n_{\mathrm{pat}}\,c\,u\,365` },
      { step: "Dividing by the doses in a pack gives the packs.",
        eq: String.raw`P=\frac{n_{\mathrm{DDD}}}{D_{\mathrm{pack}}}` },
    ],
    note: "In the engine: no patient count and no dose count; a declared production in kilograms is the only form in which the engine reads a volume.",
  },
  {
    n: 4,
    title: "Method C: logistic share of the market",
    body: "A new product does not take its final share on the first day. The share held \\(j\\) years after launch is often described by a logistic curve: slow at first, "
      + "fastest at a midpoint, then flattening toward a ceiling. Three numbers define it: the ceiling, the number of years to half of it and a steepness. None of "
      + "the three can be estimated from the history of the market; each is an assumption about the competitive position of the product. The share rises from 10 % to "
      + "90 % of the ceiling in \\(2\\ln 9/k\\) years, about \\(4.4/k\\). The curve does not start at zero: in the first operating year the share is already "
      + "positive, and the ceiling is approached but not reached. The volume is the market volume, held at the last observation or taken from the trend, times this share.",
    formula: String.raw`S(j)=\frac{S_{\max}}{1+e^{-k\,(j-j_{1/2})}}`,
    where: [
      { sym: "S(j)", means: "share of the market volume the product holds in operating year j" },
      { sym: "S_{\\max}", means: "the share the product tends to: the ceiling of the curve" },
      { sym: "j", means: "operating year, 1 for the first year the plant sells" },
      { sym: "e", means: "Euler's number, the base of the natural exponential" },
      { sym: "k", means: "steepness of the curve", unit: "per year" },
      { sym: "j_{1/2}", means: "the operating year in which the share is half the ceiling", unit: "year" },
      { sym: "w", means: "the share as a fraction of its ceiling, S over S_max" },
    ],
    derivation: [
      { step: "The share grows at a rate proportional to the share already held and to the share still available, measured as a fraction \\(w\\) of the ceiling.",
        eq: String.raw`\frac{\mathrm{d}w}{\mathrm{d}j}=k\,w\,(1-w)` },
      { step: "Separating the variables and integrating, with the constant of integration fixed by \\(w=1/2\\) at \\(j=j_{1/2}\\).",
        eq: String.raw`\ln\frac{w}{1-w}=k\,(j-j_{1/2})` },
      { step: "Solving for \\(w\\) and multiplying by the ceiling gives the share.",
        eq: String.raw`S=S_{\max}\,w=\frac{S_{\max}}{1+e^{-k\,(j-j_{1/2})}}` },
    ],
    note: "In the engine: no market share and no logistic curve; the share enters the engine only inside the production fractions of the last section.",
  },
  {
    n: 5,
    title: "Capacity factor and the sold quantity",
    body: "Whatever the method, what the plant sells is the market volume, times the share of it the plant holds, times a capacity factor. In a sound forecast the "
      + "factor is 1. A factor above 1 means that the plant sells more than the share of the market that was forecast for it, and the only way that is true is that "
      + "something else provides the volume: another country, another indication, a contract. That is a claim about the world and not a property of the plant, and "
      + "it is argued where it is used. The chapter therefore tabulates the factor as a line, the factor that would fill the plant exactly, and the sold quantity as "
      + "a fraction of the whole market. Because the plant cannot sell more than the market, the product of the share and the factor is at most 1 in every year, and "
      + "a year in which it exceeds 1 is marked.",
    formula: String.raw`N_j=M_j\,s_j\,\varphi\qquad \varphi_{\mathrm{fill}}=\frac{Q}{\overline{M s}}\qquad \frac{N_j}{M_j}=s_j\,\varphi\le 1`,
    where: [
      { sym: "N_j", means: "packs the plant sells in operating year j", unit: "packs per year" },
      { sym: "M_j", means: "market volume of the molecule in operating year j, from the method", unit: "packs per year" },
      { sym: "s_j", means: "share of the market the plant holds in year j" },
      { sym: "\\varphi", means: "capacity factor: an assumption, 1 when the forecast share is all the plant sells" },
      { sym: "\\varphi_{\\mathrm{fill}}", means: "the factor that would make the mean forecast fill the plant exactly" },
      { sym: "Q", means: "design production of the plant", unit: "packs per year" },
      { sym: "\\overline{M s}", means: "the mean over the horizon of market volume times share", unit: "packs per year" },
      { sym: "\\overline{N}", means: "the mean over the horizon of the packs the plant sells", unit: "packs per year" },
    ],
    derivation: [
      { step: "The mean sold quantity over the horizon is the factor times the mean of market times share.",
        eq: String.raw`\overline{N}=\varphi\,\overline{M s}` },
      { step: "Setting it equal to the design production gives the factor that fills the plant.",
        eq: String.raw`\overline{N}=Q\;\Rightarrow\;\varphi_{\mathrm{fill}}=\frac{Q}{\overline{M s}}` },
    ],
    note: "In the engine: no capacity factor; `streamFactor fromBatchPlan;` is the engine's own, and it is the ratio of equivalent hours to the hours of a year, not a market quantity.",
  },
  {
    n: 6,
    title: "Production fraction and design production",
    body: "The economics of a case reads two declarations. The list `rampUp` gives the fraction of the design production reached in each of the first operating years, "
      + "each between 0 and 1, and the year after the list is at full production. The design production of the batch plan is a mass a year, which the sold packs "
      + "give through the tablets in a pack and the mass of a packaged tablet. The chapter turns a forecast into the list by dividing the sold quantity of each year "
      + "by the design production and capping at 1; a year capped at 1 is one in which the forecast market would take more than the plant can make, so that the plant "
      + "and not the market limits the revenue. The engine then evaluates the year's revenue as the production fraction times the full-production revenue, and the "
      + "variable part of the {@operating-cost|cost of manufacture} likewise; the fixed part of the cost does not follow the production (Example 7). The batch plan covers a declared "
      + "production with a whole number of lots (Example 8).",
    formula: String.raw`u_j=\min\!\left(1,\;\frac{N_j}{Q}\right)\qquad G=Q\,n_{\mathrm{t}}\,w_{\mathrm{t}}\qquad R_j=u_j\,R\qquad N_{\mathrm{lot}}=\left\lceil\frac{G}{B}\right\rceil`,
    where: [
      { sym: "u_j", means: "the rampUp entry of operating year j: the fraction of the design production sold, between 0 and 1" },
      { sym: "N_j", means: "packs the plant sells in operating year j", unit: "packs per year" },
      { sym: "Q", means: "design production of the plant", unit: "packs per year" },
      { sym: "G", means: "design production in mass", unit: "kg per year" },
      { sym: "n_{\\mathrm{t}}", means: "tablets in one pack" },
      { sym: "w_{\\mathrm{t}}", means: "mass of one packaged tablet", unit: "kg" },
      { sym: "R_j", means: "revenue of operating year j", unit: "currency per year" },
      { sym: "R", means: "revenue of a year at full production", unit: "currency per year" },
      { sym: "N_{\\mathrm{lot}}", means: "whole lots a year that the batch plan makes" },
      { sym: "B", means: "product mass of one lot", unit: "kg" },
      { sym: "C_j", means: "cost of manufacture of operating year j", unit: "currency per year" },
      { sym: "C_{\\mathrm{fix}}", means: "the part of the cost of manufacture that does not follow the production", unit: "currency per year" },
      { sym: "C_{\\mathrm{var}}", means: "the part of the cost of manufacture that is proportional to the production, at full production", unit: "currency per year" },
    ],
    derivation: [
      { step: "The revenue of a year is proportional to the quantity sold, so that the full-production revenue is multiplied by the fraction of the design production that is sold.",
        eq: String.raw`R_j=u_j\,R` },
      { step: "The cost of manufacture of the engine is linear in the fraction, with a part that follows the production and a part that does not; two years at different fractions fix both (Example 7).",
        eq: String.raw`C_j=C_{\mathrm{fix}}+u_j\,C_{\mathrm{var}}` },
    ],
    note: "In the engine: `rampUp` and `startupCostFraction` are read in the `economics` block, each entry checked to lie in [0, 1] (src/postProcessing/EconomicsPass.cpp); the lots are N = ceil(G / B) and the plan stops, naming the stage, when a train needs more hours than it may run (src/postProcessing/BatchPlanPass.cpp).",
  },
];

export const DEMAND_QUIZ: readonly QuizQuestion[] = [
  {
    id: "units-first",
    q: "A series of thousands of packs reads 5200, 5410, 5630 and then 6010000. What is the likely cause and the appropriate action?",
    options: [
      "Growth: the value is used as it stands",
      "A unit slip of 1000 in the last value; the series is corrected, or the jump is confirmed as real",
      "An outlier: the value is deleted and the trend fitted through the other three",
      "A scale error of the answer: every value is converted to millions",
    ],
    correct: 1,
    feedback: "A jump of three orders of magnitude between adjacent years is the pattern of a unit slip (6010000 thousand packs would be 6010 million). "
      + "The computation waits until the series is corrected or the jump is confirmed.",
    steps: [1],
  },
  {
    id: "r2-not-forecast",
    q: "The fitted trend has an R-squared of 0.98. What does that say about next year's volume?",
    options: [
      "That it will be within 2 % of the line",
      "That the slope is exactly right",
      "That the line describes the history well; the band of next year is the prediction interval, and R-squared says nothing of whether the trend continues",
      "That the p value of the slope is 0.98",
    ],
    correct: 2,
    feedback: "R-squared measures the fit to the past. A forecast adds the scatter of a new year (the prediction interval) and the assumption that the cause of the "
      + "trend persists, which no statistic tests.",
    steps: [2],
  },
  {
    id: "prediction-band",
    q: "Why is the prediction interval of a new year wider than the uncertainty of the fitted line at that year?",
    options: [
      "It adds the scatter of a single year, the 1 under the square root, to the uncertainty of the line",
      "The line is fitted with few points",
      "The t quantile is larger than 2",
      "It is not wider",
    ],
    correct: 0,
    feedback: "The variance of the line at the forecast year has the terms 1/n and (t0 - tbar)^2/Stt; a new observation has also the scatter of its own year, which the "
      + "leading 1 adds (derivation, Method A).",
    steps: [2],
  },
  {
    id: "trend-slope",
    q: "A history gives 2, 4, 5, 4 and 5 million packs in the years 2021 to 2025. What are the least-squares slope and the fitted volume of 2026?",
    options: [
      "0.5 million packs per year and 5.5 million packs",
      "0.6 million packs per year and 4.6 million packs",
      "0.6 million packs per year and 5.8 million packs",
      "1.0 million packs per year and 6.0 million packs",
    ],
    correct: 2,
    feedback: "The mean year is 2023 and the mean volume 4. S_tt = 4 + 1 + 0 + 1 + 4 = 10 and S_ty = (-2)(-2) + (-1)(0) + 0 + (1)(0) + (2)(1) = 6, so b = 0.6. "
      + "The fitted volume of 2026 is 4 + 0.6 x 3 = 5.8. The value 4.6 is the fit at 2024, and the end-to-end slope (5 - 2)/4 = 0.75 is not the least-squares slope.",
    steps: [2],
  },
  {
    id: "dose-count",
    q: "A market has 1 000 000 persons, a prevalence of 0.10, 50 % under treatment, a treatment share of 40 % for the molecule, an adherence of 0.80, one DDD per day and 28 DDD in a pack. How many packs a year?",
    options: [
      "5.84 million packs",
      "About 209 000 packs",
      "About 571 packs",
      "About 261 000 packs",
    ],
    correct: 1,
    feedback: "Patients on the molecule: 1 000 000 x 0.10 x 0.50 x 0.40 = 20 000. Doses: 20 000 x 0.80 x 1 x 365 = 5 840 000 DDD. Packs: 5 840 000 / 28 = 208 571. "
      + "The value 5.84 million leaves the pack size out, 571 is the number of packs a day, and 261 000 leaves the adherence out.",
    steps: [3],
  },
  {
    id: "logistic-share",
    q: "A product has a ceiling of 0.30, half of it at operating year 3 and a steepness of 1 per year. What share does it hold in operating year 5?",
    options: [
      "0.150",
      "0.219",
      "0.300",
      "0.264",
    ],
    correct: 3,
    feedback: "S(5) = 0.30 / (1 + e^{-(5-3)}) = 0.30 / (1 + 0.1353) = 0.264. The value 0.150 is the share at the midpoint, 0.219 the share of year 4, and 0.300 the ceiling, "
      + "which the curve approaches and does not reach.",
    steps: [4],
  },
  {
    id: "capacity-factor",
    q: "A report multiplies the forecast sold quantity of a plant by 6 'to fill the plant'. The method gives the plant a share of 25 % of the market. What does the factor assume?",
    options: [
      "A property of the plant, such as its availability",
      "A unit conversion between packs and tablets",
      "A safety factor on the price",
      "The plant sells 1.5 times the whole forecast market, so that volume from outside it (other countries, an indication, a contract) must be argued",
    ],
    correct: 3,
    feedback: "N/M = s x phi = 0.25 x 6 = 1.5: the plant sells one and a half times the whole forecast market. The factor is a claim about volume from somewhere else, "
      + "and the chapter marks every year in which the sold quantity exceeds the market.",
    steps: [5],
  },
  {
    id: "ramp-cap",
    q: "In a year the forecast sold quantity is 3 million packs and the plant makes 2 million. What is the rampUp entry?",
    options: [
      "1: the entry is a fraction of the design production, between 0 and 1, and the plant is the limit",
      "1.5",
      "0.5",
      "0",
    ],
    correct: 0,
    feedback: "The engine stops on a rampUp entry above 1 and names it. The year is capped at 1, and the chapter marks it as limited by the plant.",
    steps: [6],
  },
  {
    id: "lots-covering",
    q: "A declared production is 10 000 kg a year and one lot gives 320 kg of product. How many whole lots does the batch plan make, and how much product do they give?",
    options: [
      "32 lots and 10 240 kg",
      "31 lots and 9 920 kg",
      "31.25 lots and 10 000 kg",
      "33 lots and 10 560 kg",
    ],
    correct: 0,
    feedback: "10 000 / 320 = 31.25, and the plan makes the whole lots that cover the production: ceil(31.25) = 32, which give 32 x 320 = 10 240 kg. 31 lots fall short of the "
      + "declaration, and a fractional lot is not run.",
    steps: [6],
  },
];

export const DEMAND_LIMITS: readonly LessonLimit[] = [
  {
    id: "illustration",
    title: "Illustrative history and factors",
    body: "The history, the population and the shares of the controls are invented round values chosen so that the three methods can be compared; no number comes from "
      + "a market study, and the chapter bundles no measured sales series against which a method could be tested. A report replaces them with a series and with factors "
      + "that it can cite, and writes the source and the year next to each.",
  },
  {
    id: "assumptions",
    title: "Method assumptions",
    body: "The trend assumes that the cause of the past growth persists, and that the scatter about the line is independent and of one variance. The dose count assumes its "
      + "five factors and a treated population growing at one steady rate. The logistic share assumes the ceiling and the speed. Agreement between two methods is "
      + "encouraging and is not evidence; disagreement is the size of the uncertainty, and a report shows the spread rather than the one method preferred.",
  },
  {
    id: "no-price",
    title: "Volume without price",
    body: "Only the volume is forecast. The price a generic receives depends on the number of rivals, which is the subject of the patent-expiry chapter; the volume here "
      + "does not move with it. The methods assume a series of sales of the whole molecule, branded and generic together.",
  },
  {
    id: "least-squares",
    title: "Least squares and the prediction interval",
    body: "The relations of Method A are derived in the chapter from the normal equations and the usual assumptions of the linear model (independent errors of one variance, "
      + "normally distributed); no textbook chapter or equation number is cited for them. The interval holds inside those assumptions, and a structural break in the market "
      + "lies outside them.",
  },
  {
    id: "engine-cases",
    title: "The engine's cases",
    body: "The engine forecasts no demand. The two cases of the live examples declare their own production fractions, production, lot, times and prices as assumptions of "
      + "the case, and the engine computes the revenue, the cost, the batch plan and the {@cash-flow|cash flow} from them. The list `rampUp` of the ammonia case is read as it is declared; "
      + "the design production of the tablet plant is the only quantity set from the controls of the chapter.",
  },
  {
    id: "lot-rounding",
    title: "Lots and train hours",
    body: "The engine covers a declared production with whole lots, so that the production it plans is at least the declared one; a production that needs more hours than a "
      + "train may run stops the plan with a message that names the stage. The chapter reports both as the engine prints them and evaluates neither itself.",
  },
];
