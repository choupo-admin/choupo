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
/*---------------------------------------------------------------------------*\
  qualityControlLesson -- the text of the chapter `quality-control` (BACKLOG
  C416): lots of a shift reactor, their limits, their capability, the scatter
  of four inputs sent through the engine, charts, a drift and tampering.  The
  steps quote only what the chapter declares (set points, scatters, limits of
  the customer); the examples and the quiz take their numbers from
  qualityControlFacts.ts.  tests/qualityControl.test.ts holds the words (which
  input makes the failures, which remedy removes most of them, what the index
  ranks first) to the recorded lots.
\*---------------------------------------------------------------------------*/

import {
  AS_RUN, FAILED, LIMIT, SETS, TAMPER, above, bissell, correlation, cpkOf, f, inputOf, mean, middle, runLength, samples, sBySlopes, sd,
} from "./qualityControlFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const QUALITY_TITLE = "Quality control";

export const QUALITY_OPENING = "A shift reactor turns carbon monoxide and steam into carbon dioxide and hydrogen.  The customer accepts at most 6.5 % of CO in the dry gas.  The plant makes 6.0 % on average, and still about one lot in eighty fails.  "
  + "Which input makes the failures?  Is the process in control?  And which change removes most of the bad lots: more steam, a steadier temperature, a steadier steam flow, or a wider limit agreed with the customer?";

export const QUALITY_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Two lots are never equal",
    body: "The recipe is fixed, and no two lots have the same analysis.  The temperature swings by a few kelvin around its set point.  The steam valve never rests at exactly the same opening.  The pressure follows the compressor, and the catalyst is not equally active every day.  Each of these moves a little, on its own, and the product carries all of them.\n\n"
      + "The process of this chapter is a {@plug-flow-reactor|plug-flow reactor}, a tube with no mixing along its length, for the reaction CO + H₂O ⇌ CO₂ + H₂.  A lot is the gas made in one period, and its quality is one number: the percentage of CO in the dry product gas.  Four inputs scatter around their set points.  The temperature is 537 K with a standard deviation of 6 K, the steam flow scatters by 0.5 %, the pressure by 1 % and the activity of the catalyst by 5 %.  "
      + "These four scatters are declared by the chapter.  They were not measured on a plant.\n\nFor every lot four random numbers are drawn, and the simulator computes the reactor with those four inputs.  Two numbers then summarize the lots.  The mean says where the process sits.  The standard deviation says how far from the mean a typical lot lies.\n\n"
      + "The figure shows the first hundred lots in the order in which they were made.  Look for a pattern in time.  The eye soon finds short climbs and falls.  They are chance, because every lot was drawn without regard to the one before.  A few lots stand out at the top and none at the bottom.  Section 5 finds out why.",
    formula: String.raw`\bar y = \frac{1}{n}\sum_{i=1}^{n} y_i \qquad s = \sqrt{\frac{1}{n-1}\sum_{i=1}^{n}\left(y_i - \bar y\right)^2}`,
    where: [
      { sym: "\\bar y", means: "Mean of the lots.", unit: "% CO" },
      { sym: "n", means: "Number of lots." },
      { sym: "y_i", means: "CO in the dry gas of lot number i.", unit: "% CO" },
      { sym: "s", means: "Standard deviation of the lots.", unit: "% CO" },
    ],
    note: "In the engine: each lot is one steady run of a plug-flow reactor (tutorials/steady/reactors/pfr02_reversible_wgs) with 0.5 kmol/h of CO and of steam at 10 bar.  The rate law of that case is illustrative and stands for no commercial catalyst.",
  },
  {
    n: 2,
    title: "What five lots say",
    body: "Pick five stones from a river bed and measure them.  Pick five others, and the average and the spread are different, although the river is the same.  Five lots taken from a process behave like the five stones.\n\n"
      + "The mean and the standard deviation of a sample are therefore uncertain themselves.  Both errors shrink with the square root of the number of lots.  Four times as many lots halve them.\n\nThe control changes the size of the sample.  Each point in the figure is the standard deviation of one sample of consecutive lots, and the line is the value of all the lots together.  The shaded band is where 95 % of the points would lie if the lots followed the bell curve of Gauss.  "
      + "With five lots the points are scattered over the whole band and beyond, from almost nothing to more than twice the line.  With a hundred they stay close to the line.  A single small sample can make a poor process look excellent.",
    formula: String.raw`e_{\bar y} = \frac{s}{\sqrt{n}} \qquad e_s \approx \frac{s}{\sqrt{2\,(n-1)}}`,
    where: [
      { sym: "e_{\\bar y}", means: "Standard error of the mean: the typical distance of a sample's mean from that of the process.", unit: "% CO" },
      { sym: "e_s", means: "Standard error of the standard deviation, for Gaussian lots.", unit: "% CO" },
      { sym: "s", means: "Standard deviation of the lots.", unit: "% CO" },
      { sym: "n", means: "Number of lots in the sample." },
    ],
    leadsTo: { tool: "least-squares", toolLabel: "Least squares", stepTitle: "Covariance and confidence interval of a parameter",
      body: "That section gives a fitted parameter its interval from the same reasoning." },
  },
  {
    n: 3,
    title: "Two kinds of limits",
    defines: [{ id: "specification-limit", name: "Specification limit", terms: ["specification limit", "specification limits"] }],
    body: "A garage door is 2.5 m wide.  That is a limit given from outside, and it does not depend on the driver.  How much the car wanders from side to side is a property of the driver.  The two have nothing to do with each other, until somebody asks whether the car goes in.\n\n"
      + "The customer's 6.5 % is the door.  It is a specification limit, written in a contract.  The other pair of limits comes from the lots themselves: the mean plus and minus three standard deviations.  These are the control limits.  A stable process with Gaussian scatter leaves them about three times in a thousand lots, so a point outside is a reason to ask what has changed.\n\n"
      + "The figure shows a hundred later lots with both kinds of limits.  The two upper lines almost coincide here, by accident.  A lot between them fails the customer and is no signal: nothing has changed in the plant.  The process as it stands makes such lots.  A lot above both fails and also asks for a look at the plant.\n\n"
      + "One warning for later sections.  Control limits can also be drawn for the average of several lots.  Averages scatter less than single lots, so an average is never compared with the customer's limit.",
    formula: String.raw`\mathrm{UCL} = \bar y + 3 s \qquad \mathrm{LCL} = \bar y - 3 s`,
    where: [
      { sym: "\\mathrm{UCL}", means: "Upper control limit.", unit: "% CO" },
      { sym: "\\mathrm{LCL}", means: "Lower control limit.", unit: "% CO" },
      { sym: "\\bar y", means: "Mean of the lots.", unit: "% CO" },
      { sym: "s", means: "Standard deviation of the lots.", unit: "% CO" },
    ],
    leadsTo: { tool: "operator-panels", toolLabel: "Operator panels", stepTitle: "Alarm limits and the alarm state",
      body: "Alarm limits are a third kind: they mark where an operator has to act." },
  },
  {
    n: 4,
    title: "Capability in one number",
    defines: [{ id: "process-capability-index", name: "Process capability index", terms: ["process capability", "capability index", "capability indices"] }],
    body: "Can the process keep the promise?  The capability index answers with a ratio.  Above stands the room between the mean and the nearest limit of the customer.  Below stand three standard deviations of the process.  At 1 the process fills the room exactly.  Above 1 there is some to spare.\n\n"
      + "With two limits there are two indices.  The first one, \\(C_p\\), compares the whole width allowed with the whole width used, six standard deviations.  It ignores where the process sits.  The second, \\(C_{pk}\\), takes the nearer limit, so it also sees a process that is off center.  An impurity has only an upper limit, so for the reactor only the second exists.\n\n"
      + "People like to turn the index into a share of bad lots.  That step assumes the bell curve.  The figure tests it.  The upper plot sets all the lots beside the Gaussian curve with the same mean and standard deviation.  The two look alike, but the lots lean to the left and stretch to the right.  "
      + "The lower plot shows only what matters to the customer: the share of lots above each value of CO, on a scale where each step down is ten times fewer.  Read it at 6.5 %.  The lots lie well above the curve there, and further out the distance grows.",
    formula: String.raw`C_p = \frac{U - L}{6 s} \qquad C_{pk} = \min\left(\frac{U - \bar y}{3 s},\ \frac{\bar y - L}{3 s}\right) \qquad e_C \approx \sqrt{\frac{1}{9 n} + \frac{C_{pk}^2}{2\,(n - 1)}}`,
    where: [
      { sym: "C_p", means: "Capability index of a process with two limits, wherever its mean sits." },
      { sym: "C_{pk}", means: "Capability index toward the nearer limit; with one limit, the term of that limit alone." },
      { sym: "U", means: "Upper specification limit.", unit: "% CO" },
      { sym: "L", means: "Lower specification limit.", unit: "% CO" },
      { sym: "\\bar y", means: "Mean of the lots.", unit: "% CO" },
      { sym: "s", means: "Standard deviation of the lots.", unit: "% CO" },
      { sym: "e_C", means: "Standard error of an index estimated from n lots, after Bissell." },
      { sym: "n", means: "Number of lots." },
    ],
  },
  {
    n: 5,
    title: "Scatter goes through the process",
    defines: [{ id: "monte-carlo-sampling", name: "Monte Carlo sampling", terms: ["Monte Carlo sampling"] }],
    body: "The temperatures follow a bell curve.  Why do the lots not?  Because the reactor stands between them, and a reactor is not a straight line.\n\n"
      + "Start with the curve in the figure: CO against temperature, everything else fixed.  It is a valley.  On the cold side the reaction is slow and the gas leaves before it has finished, so the wall is steep.  On the hot side the reaction reaches its {@equilibrium-constant|equilibrium}, and that equilibrium keeps more CO the hotter it is, because the reaction gives off heat.  The dashed line is a reactor a hundred times longer.  It has only the hot side.\n\n"
      + "Now read the figure from the bottom.  Two bells of the same width sit at two set points, 537 K and 550 K.  Go up from each to the curve, then across to the right, where the lots are counted by their CO.\n\nAt 550 K the curve is almost straight.  The bell comes out as a bell, only stretched by the slope.  "
      + "At 537 K the slope is zero.  A small deviation changes nothing, and a large one raises the CO whether it is hot or cold.  The lots pile up on the floor of the valley and leave a tail on one side only.  That tail is what the customer rejects.\n\n"
      + "The usual rule for the propagation of errors adds the squares of slope times scatter.  It works on the slope.  In the valley it gives the temperature almost no part and misses the tail completely.  Running the process with random inputs, as done here, needs no straight line.  It is called Monte Carlo sampling.\n\n"
      + "The selector shows the lots with the temperature alone, or with all four inputs.  With all four, the valley's lots are blurred by the other three inputs, and the tail on the right remains.  This is the valley of one illustrative rate law and one reactor volume.  Another catalyst has its valley at another temperature.",
    derivation: [
      { step: "Near the set point each input moves the CO along its own slope.  Independent movements add their squares.", eq: String.raw`s^2 \approx \sum_k \left(a_k\, s_k\right)^2` },
      { step: "At the bottom of the valley the slope toward temperature is zero and the bend is left.  With \\(z\\) the deviation of the temperature in standard deviations:", eq: String.raw`y = y_0 + c\, z^2` },
      { step: "For a Gaussian \\(z\\), the square has mean 1 and standard deviation \\(\\sqrt{2}\\).  The mean of the lots moves up by \\(c\\), and they scatter even though the slope is zero.", eq: String.raw`\bar y = y_0 + c \qquad s = \sqrt{2}\, c` },
    ],
    formula: String.raw`s \approx \sqrt{\sum_k \left(a_k\, s_k\right)^2}\ \text{(slope)} \qquad s \approx \sqrt{2}\, c\ \text{(bottom of a valley)}`,
    where: [
      { sym: "s", means: "Standard deviation of the lots.", unit: "% CO" },
      { sym: "a_k", means: "Slope of the CO against input k at the set point.", unit: "% CO per unit of the input" },
      { sym: "s_k", means: "Standard deviation of input k.", unit: "unit of the input" },
      { sym: "y", means: "CO of a lot.", unit: "% CO" },
      { sym: "y_0", means: "CO at the bottom of the valley.", unit: "% CO" },
      { sym: "z", means: "Deviation of the temperature from its set point, in standard deviations." },
      { sym: "c", means: "Rise of the CO for a deviation of one standard deviation, hot or cold.", unit: "% CO" },
      { sym: "\\bar y", means: "Mean of the lots.", unit: "% CO" },
    ],
    leadsTo: { tool: "reactor-ladder", toolLabel: "Reactor models", stepTitle: "Plug-flow reactor with a reversible rate law",
      body: "That section writes the balance and the reversible rate behind the two walls of the valley." },
  },
  {
    n: 6,
    title: "Which input makes the failures?",
    body: "Four suspects, and a simple test: let one move and hold the other three still.  The standard deviation of the lots is then the work of that input alone.  Its square, the variance, is what adds up.\n\n"
      + "By variance, steam and temperature share first place.  By failures they do not.  With steam alone no lot reaches the limit.  With temperature alone some do.  The variance is made by all lots, most of them ordinary.  Failures are made by the few extreme ones, and in the valley only the temperature produces extremes.\n\n"
      + "The figure shows the same lots twice, and the failed ones in red.  Against the steam flow they form a slanted cloud, which any regression would find.  Against the temperature they form a cup.  The two sides of the cup cancel in a correlation coefficient, which only measures how well a straight line fits.  "
      + "It is close to zero, and yet nearly all the red points are at the ends of the cup, most of them on the cold side.  A study that kept the inputs with a high correlation would throw out the culprit.\n\nPlotting comes before calculating.",
    defines: [{ id: "correlation-coefficient", name: "Correlation coefficient", terms: ["correlation coefficient", "correlation coefficients"] }],
    formula: String.raw`\phi_k = \frac{s_{y,k}^2}{s^2} \qquad r = \frac{\sum_i \left(x_i - \bar x\right)\left(y_i - \bar y\right)}{\sqrt{\sum_i \left(x_i - \bar x\right)^2\, \sum_i \left(y_i - \bar y\right)^2}}`,
    where: [
      { sym: "\\phi_k", means: "Share of input k in the variance." },
      { sym: "s_{y,k}", means: "Standard deviation of the lots when only input k moves.", unit: "% CO" },
      { sym: "s", means: "Standard deviation of the lots when all inputs move.", unit: "% CO" },
      { sym: "r", means: "Correlation coefficient: 1 or −1 for points on a straight line, 0 for no straight trend." },
      { sym: "x_i", means: "Value of the input in lot i.", unit: "unit of the input" },
      { sym: "y_i", means: "CO of lot i.", unit: "% CO" },
      { sym: "\\bar x, \\bar y", means: "Means of the input and of the CO." },
    ],
    leadsTo: { tool: "sines-pta", toolLabel: "Appraisal of a commodity plant", stepTitle: "Sensitivity and downside cases",
      body: "The tornado diagram of that section applies the same idea to money: one input at a time." },
  },
  {
    n: 7,
    title: "Which change removes most of the bad lots?",
    body: "Four proposals are on the table.\n\nAdd 1 % more steam.  This moves the whole cloud of lots away from the limit, and it costs steam for as long as the plant runs.\n\nHold the temperature twice as well.  This narrows one input, and it asks for a better control loop, a better sensor or both.\n\nHold the steam flow twice as well.  The same kind of work, on another loop.\n\n"
      + "Agree on 6.6 % with the customer.  Nothing changes in the plant.  The customer receives more CO, and may want something in return.\n\nThe same random numbers serve all the sets, so two sets differ only by the change.  Use the selector and the control of the limit, and watch the red part of the figure.  The counts are lots, not money.  Which change is the cheapest depends on the price of steam, of a control loop and of a rejected lot, and every plant has its own.\n\n"
      + "The capability index puts more steam in first place.  The lots do not: the steadier temperature leaves fewer failures.  The index sees a mean and a standard deviation, and more steam improves the mean most.  It does not see the tail, and the steam leaves the tail as it was.  The steadier temperature cuts it off.\n\n"
      + "This ranking belongs to the declared scatters.  Where the steam flow is the unsteady input, a better steam loop is worth more than a better temperature loop.  Example 7 repeats the comparison with twice the scatter in the steam.",
  },
  {
    n: 8,
    title: "Is the process in control?",
    body: "The customer looks at lots one by one.  The plant wants to know something else: is today's process the same as last month's?  A control chart compares each new point with limits that come from the process itself when it ran well.\n\n"
      + "Lots are taken in small groups, here five in a row.  The average of a group is plotted on one chart and its range, the largest minus the smallest, on another.  The mean range also gives the standard deviation, because in groups of a known size the two stand in a fixed ratio \\(d_2\\).  "
      + "The factors \\(A_2\\), \\(D_3\\) and \\(D_4\\) that books print in a table pack this ratio together with the three standard deviations.  Example 8 computes them.\n\nNo chart is silent.  With Gaussian lots a point falls outside about once in 370 even when nothing is wrong.  When the mean moves by one standard deviation, single lots need some forty points to show it and averages of four only about six.  "
      + "The tail of the reactor costs false alarms on top: its high lots cross the upper limit more often than the rule says.\n\nExample 9 follows a real change.  After lot 25 the catalyst loses 1.5 % of its first activity with every lot.  In the figure the limits come from the first 25 lots.  Points begin to cross the upper limit one by one, and later all of them stay above the center line.  "
      + "The cure for a tired catalyst is not a better loop.  With less activity the floor of the valley lies at a higher temperature, so the set point has to follow, until the charge is replaced.",
    formula: String.raw`\begin{gathered}\hat\sigma = \frac{\bar R}{d_2} \qquad \bar{\bar y} \pm A_2 \bar R \qquad D_3 \bar R \ \text{to}\ D_4 \bar R \\ A_2 = \frac{3}{d_2 \sqrt{m}} \qquad D_3 = \max\left(0,\ 1 - \frac{3 d_3}{d_2}\right) \qquad D_4 = 1 + \frac{3 d_3}{d_2} \qquad \mathrm{ARL} = \frac{1}{p}\end{gathered}`,
    where: [
      { sym: "\\hat\\sigma", means: "Standard deviation of single lots, estimated from the ranges.", unit: "% CO" },
      { sym: "\\bar R", means: "Mean of the ranges of the groups.", unit: "% CO" },
      { sym: "d_2", means: "Mean range of a group of m Gaussian values, in standard deviations." },
      { sym: "d_3", means: "Standard deviation of that range, in the same unit." },
      { sym: "\\bar{\\bar y}", means: "Mean of the averages, the center line.", unit: "% CO" },
      { sym: "A_2", means: "Factor for the limits of the averages." },
      { sym: "D_3, D_4", means: "Factors for the limits of the ranges." },
      { sym: "m", means: "Number of lots in a group." },
      { sym: "\\mathrm{ARL}", means: "Average run length: mean number of points up to a signal." },
      { sym: "p", means: "Probability that one point falls outside the limits." },
    ],
    leadsTo: { tool: "fault-diagnosis", toolLabel: "Fault detection and diagnosis", stepTitle: "Control charts and average run length",
      body: "That section places the chart among the other ways to notice a fault, and names the charts for small shifts and for many variables." },
  },
  {
    n: 9,
    title: "Do not chase the noise",
    body: "An operator sees a lot at 6.3 % and opens the steam a little.  The next lot comes out low, and the steam is closed again.  Every correction is reasonable.  Together they make the process worse.\n\n"
      + "The reason is simple.  The 6.3 % came from a deviation of that one lot, and the next lot has its own.  The correction answers a deviation that is already gone, and adds it once more with the opposite sign.  Each lot then carries two independent deviations in place of one.  Their squares add, so the variance doubles.\n\n"
      + "The figure shows the same random numbers twice, first left alone and then corrected after every lot.  Compare the widths of the two bands.  The mean is the same.\n\nThis is what the control limits are for.  Inside them, the right action is to leave the process alone, or to improve it as in section 7.  Outside them, look for what has changed.",
    derivation: [
      { step: "Left alone, a lot carries only its own deviation.", eq: String.raw`y_i = \bar y + d_i` },
      { step: "Corrected, the set point has moved by minus the deviation of the lot before.", eq: String.raw`y_i = \bar y + d_i - d_{i-1}` },
      { step: "The two deviations are independent and equally large, so their variances add.", eq: String.raw`s_\mathrm{corr}^2 = s^2 + s^2 = 2 s^2` },
    ],
    formula: String.raw`s_\mathrm{corr} = \sqrt{2}\, s`,
    where: [
      { sym: "y_i", means: "CO of lot i.", unit: "% CO" },
      { sym: "\\bar y", means: "Mean of the lots.", unit: "% CO" },
      { sym: "d_i", means: "Deviation of lot i, made by its own random inputs.", unit: "% CO" },
      { sym: "d_{i-1}", means: "Deviation of the lot before.", unit: "% CO" },
      { sym: "s", means: "Standard deviation of the process left alone.", unit: "% CO" },
      { sym: "s_\\mathrm{corr}", means: "Standard deviation of the process corrected after every lot.", unit: "% CO" },
    ],
  },
];

export const QUALITY_LIMITS: readonly LessonLimit[] = [
  { id: "declared", title: "Declared scatters",
    body: "The scatters of the four inputs are assumptions of the chapter, and the ranking of the inputs and of the remedies depends on them.  They are Gaussian and independent.  In a plant inputs move together: a cold day lowers the temperature and the steam pressure at once." },
  { id: "illustrative-rate", title: "An illustrative rate law",
    body: "The equilibrium of the reaction comes from the thermodynamic data of the engine.  The rate constant is illustrative, the reactor is very small and it runs at one temperature.  Where the valley lies and how steep its cold side is are properties of this case, and nothing in the chapter is validated against a plant." },
  { id: "analysis", title: "A perfect analysis",
    body: "The CO of each lot is known without error.  A real analyzer adds its own scatter, and part of what a chart shows is the analyzer." },
  { id: "memory", title: "Lots without memory",
    body: "Each lot is drawn afresh.  Real lots resemble their neighbors, because tanks and catalyst change slowly.  Limits from the ranges of neighbors are then too narrow, and a correction after a lot can sometimes help." },
  { id: "charts", title: "Two charts of many",
    body: "Averages, ranges and single lots are charted.  Cumulative sums find small shifts sooner, and charts for several variables use their correlations; the chapter on fault diagnosis names them." },
];

export function qualityQuiz(): QuizQuestion[] {
  const s5 = middle(samples(AS_RUN, 5).map((q) => cpkOf(q, LIMIT))), more = SETS.moreSteam, tight = SETS.tightT, n = AS_RUN.length;
  const T = AS_RUN.map((_, i) => inputOf("T", i)), left = AS_RUN.slice(0, TAMPER.co.length);
  return [
    { id: "quality-limits", steps: [3], origins: ["page"],
      q: "Where do the control limits of a chart come from?",
      options: ["from the contract with the customer", "from the scatter of the process itself", "from the design basis of the plant", "from the alarm settings of the control room"], correct: 1,
      feedback: "Control limits are the mean plus and minus three standard deviations of the process when it ran well.  The customer's limit is another line and answers another question.",
      hint: "Think of the garage door and the driver.", hintStep: 3 },
    { id: "quality-tail", steps: [4, 7], origins: ["engine", "page"],
      q: `With 1 % more steam the capability index is ${f(cpkOf(more, LIMIT), 2)}. For Gaussian lots that means fewer than 1 bad lot in 10 000. What did the ${n} lots show?`,
      options: ["the same, because the index fixes the share of bad lots", "no bad lot at all", "nothing, because an index needs two limits", `${above(more, LIMIT)} bad lots, because the tail is not Gaussian`], correct: 3,
      feedback: `${above(more, LIMIT)} of ${n} is ${f(100 * above(more, LIMIT) / n, 2)} %.  The index knows the mean and the standard deviation, and nothing about the shape of the tail.`,
      hint: "Look at the lower plot of the histogram figure.", hintStep: 4 },
    { id: "quality-correlation", steps: [6], origins: ["engine", "page"],
      q: `The correlation coefficient between temperature and CO is ${f(correlation(T, AS_RUN), 2)}. What follows?`,
      options: ["no straight trend; the effect can still be large, as at the bottom of a valley", "the temperature does not matter for the CO", "the thermometer is broken", "the temperature loop is already perfect"], correct: 0,
      feedback: `Cold and hot deviations both raise the CO, so they cancel in a straight line.  With a steadier temperature the bad lots fall from ${FAILED.length} to ${above(tight, LIMIT)}.`,
      hint: "Recall the cup in the second plot.", hintStep: 6 },
    { id: "quality-false-alarm", steps: [8], origins: ["page"],
      q: "Nothing changes in a process, and its chart has limits at three standard deviations. How often does a single lot fall outside?",
      options: ["never", "about once in 20 lots", `about once in ${f(runLength(0), 0)} lots if they are Gaussian, more often with a long tail`, "once in every group of five"], correct: 2,
      feedback: "Limits that never cry wolf would also never see a change.  Three standard deviations is the usual compromise.",
      hint: "The probability of one point outside is about 0.0027.", hintStep: 8 },
    { id: "quality-tamper", steps: [9], origins: ["engine", "page"],
      q: "After every lot an operator corrects the steam by the last deviation. What happens to the scatter of the lots?",
      options: ["it shrinks, because feedback always helps", "it stays, because the corrections cancel", "it grows, and the variance can double", "it vanishes after a few lots"], correct: 2,
      feedback: `In ${left.length} lots the standard deviation grew from ${f(sd(left), 3)} to ${f(sd(TAMPER.co), 3)} % CO.  Each correction answers a deviation that is already gone.`,
      hint: "Count how many independent deviations a corrected lot carries.", hintStep: 9 },
    { id: "quality-five", steps: [2, 4], origins: ["engine", "page"],
      q: "Five lots give a capability index of 1.5. What should the report say?",
      options: ["the process is capable", "too few lots to say", "1.5 ± 0.05", "the process is out of control"], correct: 1,
      feedback: `Samples of five lots of the same reactor gave indices from ${f(s5[0], 2)} to ${f(s5[1], 1)} (the middle 95 %), while its true index is ${f(cpkOf(AS_RUN, LIMIT), 2)}.  With 100 lots the standard error is still ${f(bissell(cpkOf(AS_RUN, LIMIT), 100), 2)}.`,
      hint: "Move the control of section 2 to five lots.", hintStep: 2 },
    { id: "quality-slopes", steps: [5], origins: ["engine", "page"],
      q: "Adding the squares of slope times scatter gives a good standard deviation at 550 K and a poor one at 537 K. Why?",
      options: ["at 537 K there are more inputs", "at 537 K too few lots were computed", "at 550 K the inputs scatter less", "at 537 K the curve bends within the scatter of the temperature"], correct: 3,
      feedback: `At the bottom of the valley the slope is zero, and the rule gives ${f(sBySlopes(537), 3)} against ${f(sd(AS_RUN), 3)} % CO for the lots.  The mean of the lots, ${f(mean(AS_RUN), 2)}, also lies above the CO at the set point.`,
      hint: "A slope describes a straight line.", hintStep: 5 },
  ];
}
export const QUALITY_QUIZ: readonly QuizQuestion[] = qualityQuiz();
