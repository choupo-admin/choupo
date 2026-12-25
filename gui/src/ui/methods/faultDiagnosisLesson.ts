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
  faultDiagnosisLesson -- the lesson of the `fault-diagnosis` EduTool
  ("How a plant tells you something is wrong"; DEV.md 4c C464): fault
  detection and diagnosis, in plain language, from a story that happened in
  the author's own house to the methods an engineer reaches for.

  NO ENGINE IS RUN.  Every number the page prints is computed in
  faultDiagnosisMath.ts / faultSignals.ts / faultChallenge.ts from the
  assumptions the page declares, and tests/faultDiagnosis.test.ts pins each
  one.  The plants are toys; the page says so at the top and in its limits.

  SOURCES, read at the page (the PDFs are in the author's library):
    Seborg, Edgar, Mellichamp and Doyle, Process Dynamics and Control, 4th ed.,
    Wiley, 2017 -- section 10.1.2 (process alarms, p. 163) and Chapter 21
    (limit checking and performance calculations, pp. 397-398; quality
    control charts, pp. 398-403; multivariate monitoring, pp. 407-408; control
    performance monitoring, p. 408).
    Montgomery, Introduction to Statistical Quality Control, 6th ed., Wiley,
    2009 -- chance and assignable causes (section 5.2), the statistical basis
    of the control chart and the average run length (section 5.3, p. 191,
    Eq. 5.2), the cusum chart (section 9.1, pp. 400-401).
  Page numbers are the PRINTED ones.  The literature on fault diagnosis
  proper (Venkatasubramanian et al., Comput. Chem. Eng. 2003; Chiang, Russell
  and Braatz, Fault Detection and Diagnosis in Industrial Systems; Isermann,
  Fault-Diagnosis Systems; the Tennessee Eastman challenge problem) is named
  as further reading by title ONLY: it was not read for this page and no
  number is taken from it.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph of the chapter: its summary. */
export const FD_OPENING = "Fault detection establishes that a plant departs from its normal behavior; fault diagnosis "
  + "names the departure. Both rest on a comparison: a measurement against a limit, against a model (the residual "
  + "\\(r = y_{\\mathrm{meas}} - y_{\\mathrm{model}}\\)), against a redundant measurement of the same quantity, or "
  + "against its own history (a control chart). A comparison accuses the set of quantities that enter it, so naming a "
  + "single fault requires an observation on which the rival explanations predict different values. The chapter treats "
  + "limits and alarms, balance residuals, redundant sensors, data reconciliation, the conductance of a heat exchanger, "
  + "a pump against its catalogue curve, time signatures and control charts, and a case history of a dehumidifier whose "
  + "periodic stops were explained by a full water tank. Every plant is a small model with declared numbers.";

export const FAULT_DIAGNOSIS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Case history: a periodic stop of a dehumidifier",
    body: "A household dehumidifier showed a dip of 0.5 to 0.7 K in the room temperature about every 4.5 h, and the humidity rose at each dip. The first hypothesis was the automatic defrost of the unit. The cause was a full water tank: the unit stopped for about 20 min while a slow pump emptied the tank. A running dehumidifier warms the room with its own motor, so a stop cools the room within minutes, and the building, which stores a large amount of heat, returns the temperature slowly. The figure moves the stop and the period and draws the dip that follows. The numbers of the history are the author's; the room of the figure is a toy with two heat stores whose sizes were chosen to reproduce the history, not measured.",
    note: "The history contains each ingredient of the chapter: a symptom (a dip, a jump), a first hypothesis that was wrong, a measurement that separated the hypotheses, a biased sensor, and a controller that regulated the wrong quantity.",
  },
  {
    n: 2,
    title: "Discriminating observation between rival explanations",
    body: "Two explanations fitted the same dips. A defrost cycle is set by a timer or by frost on the coil and is independent of the water collected. A full tank stops the unit sooner when more water arrives, and the stop lasts as long as the pump needs to empty the tank. Two observations therefore separate them: the change of the period when the moisture load changes, and the length of a stop. The period alone is predicted by both explanations (the figure sets the defrost timer equal to the observed period for that reason). The stop length and the response to the load differ. A diagnosis begins with the measurement on which the rival explanations predict different values.",
    formula: String.raw`t_{\mathrm{period}} = \frac{V}{\dot m}, \qquad t_{\mathrm{stop}} = \frac{V}{\dot q}`,
    where: [
      { sym: "t_{\\mathrm{period}}", means: "time between two stops of the unit", unit: "h" },
      { sym: "t_{\\mathrm{stop}}", means: "length of one stop: the time the pump needs to empty the tank", unit: "h" },
      { sym: "V", means: "volume of the water tank", unit: "L" },
      { sym: "\\dot m", means: "the water the unit collects, which equals the room's moisture load once the humidity is steady", unit: "L/h" },
      { sym: "\\dot q", means: "the pump's emptying rate", unit: "L/h" },
    ],
    note: "The tank of 3 L, the load of 16 L per day and the pump of 9 L/h in the "
      + "figure are assumptions chosen so that the two divisions give the 4.5 h and "
      + "the 20 minutes of the story.",
  },
  {
    n: 3,
    title: "Controller sensing its own effect",
    body: "The unit switched on above 55 % relative humidity and off below 50 %. The band is narrow and the sensor sat in the unit's own warm air. The saturation pressure of water rises with temperature, so the same vapor reads as a lower percentage: a running unit lowers its own reading by about the width of the band. The controller then regulates its own heating more than the moisture of the room. In the figure the self-heating is a control: with none the unit switches a few times an hour, with a kelvin or two it switches many times. The band of an on/off controller must be wide compared with the error its sensor can make by sensing the controller's own effect.",
    formula: String.raw`\Delta\varphi \approx \varphi\left(1 - \frac{p_{\mathrm{sat}}(T)}{p_{\mathrm{sat}}(T+\Delta T)}\right)`,
    where: [
      { sym: "\\Delta\\varphi", means: "how much lower the sensor reads than the room, in points of relative humidity" },
      { sym: "\\varphi", means: "the room's relative humidity, as a fraction" },
      { sym: "p_{\\mathrm{sat}}", means: "{@saturation|saturation pressure} of water at the given temperature, read from the engine's recorded saturation line (steam tables)", unit: "Pa" },
      { sym: "T", means: "the room's temperature", unit: "C" },
      { sym: "\\Delta T", means: "how much the unit warms the air at its sensor", unit: "K" },
    ],
  },
  {
    n: 4,
    title: "Comparison on a common basis: humidity ratio and absolute humidity",
    body: "Relative humidity is a ratio against a saturation value that rises with temperature, so two correct sensors in two places at different temperatures can differ by tens of points. Each reading converts to the mass of water per volume of air, the absolute humidity, and the conversions are compared. (The mass of water is conserved when a parcel of air is heated at constant pressure, but the mass per volume is not: the volume grows and the density of the vapor falls by the ratio of the absolute temperatures. Heating from 18.4 to 22.3 C explains about 0.14 of the 0.43 g/m3 difference; a comparison of the mixing ratio, kg of water per kg of dry air, or of both densities reduced to one state, removes it.) In the history, one sensor read 18.4 C and 68 %, another 22.3 C and 52 %: sixteen points apart, yet within half a gram per cubic meter of each other, which is compatible with the same air (about 0.14 of that difference is the heating itself; the rest needs the sensors' uncertainties, the pressure and a check that both see the same air). The unit's own sensor, compared on this basis with an independent one, read about 15 points high. A second sensor of the same quantity, compared on a common basis, is the cheapest fault detector.",
    formula: String.raw`\rho_{\mathrm{v}} = \frac{\varphi\,p_{\mathrm{sat}}(T)}{R_s\,(T + 273.15)}`,
    where: [
      { sym: "\\rho_{\\mathrm{v}}", means: "absolute humidity: mass of water vapor per volume of air (the figure prints it in g/m3)", unit: "kg/m3" },
      { sym: "R_s", means: "specific gas constant of water vapor: the gas constant R over the molar mass of water", unit: "J/(kg K)" },
    ],
    note: "The chapter's arithmetic gives 10.70 and 10.27 g/m3 for the two sensors; the history rounded them to about 10.7 and 10.2.",
  },
  {
    n: 5,
    title: "Principles of diagnosis",
    body: "Four rules of practice follow from the case history. First, the observation chosen is the one on which the hypotheses differ: the length of a stop and the response to a change of load. Second, a quantity that does not move with the state of the measurement (the mass of water per mass of dry air, a balance) is compared in preference to one that depends on it (a relative humidity that moves with temperature). Third, two independent measurements of the same quantity, reduced to a common basis, cannot both be right if they disagree: redundancy exposes a biased sensor. Fourth, a controller whose measured quantity is dominated by its own effect regulates itself and not the process. The preceding sections treat these rules as methods: limits, {@residual|residuals}, redundancy, reconciliation, time signatures and control charts. Exercises with a hidden fault close the chapter.",
  },
  {
    n: 6,
    title: "Limits and alarms",
    body: "The simplest detector is a limit on a measurement: a high limit, a low limit, a limit on the rate of change, and a lower bound on the variation (a dead sensor varies too little). Seborg gives the usual arrangement of two pairs of limits, warning limits for small excursions and alarm limits for serious ones (a storage tank with low and low-low levels of 15 % and 5 % and high and high-high levels of 85 % and 95 %). The choice of the limit is a trade: a limit close to the normal value is crossed by noise (a false alarm); a distant limit notices a real fault late. The figure counts both for a ramp fault added to a noisy level. A limit acts on one variable and ignores the others, so a reading that is wrong but within its range passes.",
    note: "Sources: Seborg, Edgar, Mellichamp and Doyle, 4th ed., p. 163 (warning and alarm limits; an alarm with its own sensor catches drifts and failures) and pp. 397 to 398 (limit checking, rate-of-change and low-variance checks).",
  },
  {
    n: 7,
    title: "Balance residuals",
    body: "A fault that stays inside every limit is detected by comparison with a model of the plant. The difference between the measured and the predicted value is the residual: zero, apart from noise, when the plant behaves as modeled, non-zero otherwise. The simplest model is the balance of a tank: the inflow less the outflow equals the rate at which the level accounts for the volume. In the example of the figure the inlet meter reads 10 m3/h, the outlet meter 9 m3/h and the level is constant. The balance fails and so signals a fault, but the residual accuses the whole set of quantities in the balance (the two meters, the level reading and any stream nobody measures, such as a leak) and not one of them. A third independent piece of information, such as the pump curve or another meter, is needed to name the culprit.",
    formula: String.raw`r = \dot V_{\mathrm{in}} - \dot V_{\mathrm{out}} - A\,\frac{\mathrm{d}h}{\mathrm{d}t}`,
    where: [
      { sym: "r", means: "the balance residual: zero when the meters and the level agree", unit: "m3/h" },
      { sym: "\\dot V_{\\mathrm{in}} \\,/\\, \\dot V_{\\mathrm{out}}", means: "the volumetric flow read on the inlet meter, and on the outlet meter", unit: "m3/h" },
      { sym: "A", means: "cross-section of the tank", unit: "m2" },
      { sym: "h", means: "the level read by the level transmitter", unit: "m" },
      { sym: "t", means: "time", unit: "h" },
    ],
  },
  {
    n: 8,
    title: "Heat exchanger: fouling and thermometer shift",
    body: "The overall conductance UA of an exchanger is estimated from the measured temperatures and flows. Fouling builds up slowly and its rate falls as the deposit grows: the estimated UA drifts. A thermometer that shifts does so at one moment: the estimated UA steps. A further check separates the two: the heat lost by the hot side equals the heat gained by the cold side. With fouling both duties still agree and only UA falls; with a shifted thermometer the two duties disagree from the day of the shift. The figure draws the estimated UA and the difference of the duties for either fault or none.",
    formula: String.raw`UA = \frac{\dot Q}{\Delta T_{\mathrm{lm}}}, \qquad \Delta T_{\mathrm{lm}} = \frac{\Delta T_1 - \Delta T_2}{\ln\left(\Delta T_1 / \Delta T_2\right)}`,
    where: [
      { sym: "U", means: "{@overall-heat-transfer-coefficient|overall heat-transfer coefficient}", unit: "kW/(m2 K)" },
      { sym: "A", means: "heat-transfer area (U times A is the conductance that the figure calls UA)", unit: "m2" },
      { sym: "\\dot Q", means: "heat duty, taken here from the cold stream", unit: "kW" },
      { sym: "\\Delta T_{\\mathrm{lm}}", means: "{@log-mean-difference|log-mean temperature difference} of a counter-current exchanger", unit: "K" },
      { sym: "\\Delta T_1 \\,/\\, \\Delta T_2", means: "the temperature differences between the streams at the two ends of the exchanger", unit: "K" },
    ],
    leadsTo: { tool: "plant-historian", toolLabel: "Plant historian", stepTitle: "A slow change that no alarm saw",
      body: "That chapter reads two weeks of a tank under a controller, where the temperature itself shows nothing, and lets the reader find what happened." },
  },
  {
    n: 9,
    title: "Pump head against the catalogue curve",
    body: "A worn pump delivers less flow than a healthy one, and so does a partly closed valve. The flow alone does not distinguish them: the figure finds the valve setting that gives a healthy pump the flow of the worn pump. The catalogue curve distinguishes them. A closed valve moves the operating point along the curve; wear places it below the curve. The head residual is the head measured minus the head the curve gives at the measured flow: zero for a healthy pump on any piping, negative for a worn pump. The diagnosis is again a comparison with a model, here a datasheet.",
    formula: String.raw`H_{\mathrm{cat}}(Q) = H_{0} - k_{\mathrm{p}}\,Q^{2}, \qquad r_{H} = H_{\mathrm{meas}} - H_{\mathrm{cat}}(Q_{\mathrm{meas}})`,
    where: [
      { sym: "H_{\\mathrm{cat}}", means: "the pump head the catalogue curve gives at flow Q", unit: "m" },
      { sym: "Q", means: "the pump flow", unit: "m3/h" },
      { sym: "H_{0}", means: "shut-off head of the healthy pump (the head at zero flow)", unit: "m" },
      { sym: "k_{\\mathrm{p}}", means: "how fast the catalogue head falls with the square of the flow", unit: "m/(m3/h)2" },
      { sym: "r_{H}", means: "the head residual: zero for a healthy pump", unit: "m" },
      { sym: "H_{\\mathrm{meas}}", means: "the head measured across the pump", unit: "m" },
      { sym: "Q_{\\mathrm{meas}}", means: "the flow measured at the same time", unit: "m3/h" },
    ],
  },
  {
    n: 10,
    title: "Redundant sensors and voting",
    body: "If two independent sensors measure one quantity, their difference is noise. A difference larger than the noise allows indicates that one sensor is wrong, but two sensors cannot say which: the disagreement accuses the pair. A third sensor decides by majority and the odd one is the suspect. A sensor and a balance work the same way: in the two-unit example of Seborg the overall mass balance closes to 4 %, each unit alone to 25 % and minus 34 %, and the conclusion is that one of the two flow meters between the units is faulty. The balance is the second sensor. The figure sets a bias on sensors B and C and tabulates the three pairwise scores.",
    formula: String.raw`z_{\mathrm{AB}} = \frac{\left| y_{\mathrm{A}} - y_{\mathrm{B}} \right|}{\sqrt{\sigma_{\mathrm{A}}^{2} + \sigma_{\mathrm{B}}^{2}}}`,
    where: [
      { sym: "z_{\\mathrm{AB}}", means: "the difference of the two readings in units of its own noise; above about 3 it is not noise" },
      { sym: "y_{\\mathrm{A}} \\,/\\, y_{\\mathrm{B}}", means: "the readings of sensor A and of sensor B" },
      { sym: "\\sigma_{\\mathrm{A}} \\,/\\, \\sigma_{\\mathrm{B}}", means: "the standard deviation of the noise of each sensor" },
    ],
    note: "Source: Seborg, Edgar, Mellichamp and Doyle, 4th ed., p. 398, Fig. 21.2 and the text around it (errors of closure of 25 %, -34 % and 4 %).",
  },
  {
    n: 11,
    title: "Data reconciliation",
    body: "Several balances together carry more information than one. Reconciliation finds the smallest adjustments of the measurements, each weighted by the noise of its meter, that make every balance close exactly. Two tests follow. The global test compares the total adjustment with what noise allows; a rejection means that a measurement is wrong. The measurement test divides each adjustment by its own standard deviation and points at the largest. On a splitter with a single balance every meter has the same score and the test cannot choose. With a mixer downstream the middle stream appears in two balances and the culprit stands out; two meters that always appear together in the same balances remain indistinguishable.",
    derivation: [
      { step: "Measurements y carry noise of standard deviation sigma. The reconciled values x are those closest to y, in units of that noise, that satisfy every balance A x = 0. For the splitter F1 = F2 + F3 the single row is (1, -1, -1).",
        eq: String.raw`\min_{x} \sum_{i} \left(\frac{y_{i} - x_{i}}{\sigma_{i}}\right)^{2} \quad \text{subject to} \quad A\,x = 0` },
      { step: "The solution (a {@lagrange-multiplier|Lagrange multiplier} per balance) gives the adjustment: the balance residual, spread over the meters in proportion to their variance. V is the diagonal matrix of the variances.",
        eq: String.raw`x = y - V A^{\mathsf{T}} \left(A V A^{\mathsf{T}}\right)^{-1} A\,y` },
      { step: "On the splitter there is one balance: r = y1 - y2 - y3 and the variance of r is the sum of the three variances. Each meter is moved by its share of r.",
        eq: String.raw`r = y_{1} - y_{2} - y_{3}, \qquad \sigma_{r}^{2} = \sigma_{1}^{2} + \sigma_{2}^{2} + \sigma_{3}^{2}, \qquad x_{i} = y_{i} - \frac{a_{i}\,\sigma_{i}^{2}}{\sigma_{r}^{2}}\,r` },
      { step: "If every meter is right, r is noise with variance sigma_r squared, so its square over that variance follows a chi-square law with as many degrees of freedom as there are balances. The global test rejects when it is too large.",
        eq: String.raw`\chi^{2} = \frac{r^{2}}{\sigma_{r}^{2}}, \qquad \chi^{2} > \chi^{2}_{1-\alpha,\,m} \;\Rightarrow\; \text{a measurement is wrong}` },
      { step: "The measurement test divides each adjustment by its own standard deviation. With one balance this ratio is the same for every meter, so it cannot choose.",
        eq: String.raw`z_{i} = \frac{\left| y_{i} - x_{i} \right|}{\sqrt{\left(V A^{\mathsf{T}} (A V A^{\mathsf{T}})^{-1} A V\right)_{ii}}}` },
    ],
    formula: String.raw`\chi^{2} = r^{\mathsf{T}} \left(A V A^{\mathsf{T}}\right)^{-1} r`,
    where: [
      { sym: "x_{i} \\,/\\, y_{i}", means: "the reconciled value of stream i, and its measured value", unit: "t/h" },
      { sym: "x \\,/\\, y", means: "the vector of reconciled values and the vector of measured values, one entry per stream", unit: "t/h" },
      { sym: "y_{1} \\,/\\, y_{2} \\,/\\, y_{3}", means: "the three measured flows of the splitter: the feed and the two products", unit: "t/h" },
      { sym: "\\sigma_{1} \\,/\\, \\sigma_{2} \\,/\\, \\sigma_{3}", means: "the noise standard deviations of those three meters", unit: "t/h" },
      { sym: "\\chi^{2}_{1-\\alpha,\\,m}", means: "the value that a chi-square variable with m degrees of freedom stays below with probability 1 minus alpha: the limit of the global test" },
      { sym: "\\sigma_{i}", means: "the standard deviation of the noise of meter i", unit: "t/h" },
      { sym: "A", means: "the balance matrix: one row per balance, one column per stream, +1 for a stream entering and -1 for one leaving" },
      { sym: "V", means: "the diagonal matrix of the variances of the meters" },
      { sym: "r", means: "the vector of balance residuals, A times y", unit: "t/h" },
      { sym: "\\sigma_{r}", means: "the standard deviation of the single balance residual on the splitter", unit: "t/h" },
      { sym: "a_{i}", means: "the coefficient of stream i in the balance (+1 or -1)" },
      { sym: "\\chi^{2}", means: "the global statistic; it follows a chi-square law with m degrees of freedom when every meter is right" },
      { sym: "\\alpha", means: "the accepted chance of a false alarm, here 5 %" },
      { sym: "m", means: "the number of independent balances: the degrees of freedom" },
      { sym: "z_{i}", means: "the measurement-test score of meter i: its adjustment over its own standard deviation" },
    ],
    note: "The engine's own reconciliation is treated in the chapter on data reconciliation; the computation here is a small second implementation in the chapter's code. Its tests compare it with exact results (two degrees of freedom is an exponential law) and with the normal probabilities Seborg prints. Sources: Seborg, Edgar, Mellichamp and Doyle, 4th ed., pp. 397 to 398 (closure errors, reconciliation).",
    leadsTo: {
      tool: "data-reconciliation",
      toolLabel: "Data reconciliation",
      stepTitle: "Measurement model",
      body: "The same idea on a recycle plant, solved by the engine, with a gross error planted on a chosen meter.",
    },
  },
  {
    n: 12,
    title: "Time signatures",
    body: "Faults leave shapes in time. A step is a jump that persists: a shifted sensor, a valve moved to a new position. A drift is a steady slope: fouling, a sensor losing calibration, an aging catalyst. An oscillation repeats: a hunting loop, a stick-slip valve, a tank that fills and empties on a cycle, a controller band that is too narrow. The period is a fingerprint: in the dehumidifier it was that of the tank and not of the weather. The figure builds each shape with noise and applies a small classifier with three measures: the share of the variance a straight line explains, the share a single step explains, and the autocorrelation of the remainder. A signal smaller than the noise is classified as noise: no classifier finds a shape that the data do not carry.",
    formula: String.raw`R^{2} = 1 - \frac{\mathrm{SSE}}{\mathrm{SST}}`,
    where: [
      { sym: "R^{2}", means: "the share of the signal's variance that a model (a line, or a step) explains" },
      { sym: "\\mathrm{SSE}", means: "sum of the squared differences between the signal and the model" },
      { sym: "\\mathrm{SST}", means: "sum of the squared differences between the signal and its own mean" },
    ],
  },
  {
    n: 13,
    title: "Control charts and average run length",
    body: "A plant has hundreds of measurements and the limits of each cannot be watched individually. Statistical process control places each variable on a chart whose limits follow from its own normal scatter: the mean plus and minus three standard deviations. Seborg prints the three probabilities behind the usual choice: 0.6827, 0.9545 and 0.9973 of normal data lie within one, two and three standard deviations. A point beyond the limits signals a special cause. The waiting time for a signal is the average run length, the inverse of the probability that one point falls outside: with three-sigma limits and no fault about 370 points pass between false alarms (Montgomery); after a real shift of the mean it is much shorter, as the figure shows. A cumulative-sum chart detects small shifts better. For many correlated variables the multivariate methods act on all of them at once: Hotelling's T squared, and principal component analysis and partial least squares (the squared-prediction-error statistic that accompanies them is in the literature named under Limits, and is outside the computation of this chapter). They are the subject of whole books and are only named here. The chapter on quality control goes on from here: whether a process in control is good enough for its customer, and where the factors of the charts for averages and ranges come from.",
    formula: String.raw`\mathrm{ARL} = \frac{1}{p}`,
    where: [
      { sym: "\\mathrm{ARL}", means: "average run length: the mean number of points plotted before one falls outside the limits" },
      { sym: "p", means: "the probability that a single point falls outside the limits" },
    ],
    note: "Sources: Seborg, Edgar, Mellichamp and Doyle, 4th ed., Eq. 21-6 on p. 398 and pp. 407 to 408 (multivariate monitoring, PCA and PLS); Montgomery, 6th ed., section 5.3 and Eq. 5.2 on p. 191 (ARL0 = 370), pp. 400 to 401 (a Shewhart chart is insensitive to small shifts; the cusum chart).",
  },
];

export const FAULT_DIAGNOSIS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "separate",
    q: "Two explanations give the same period between the dips. Which measurement is taken next?",
    options: [
      "How long each dip lasts and how the period changes when the moisture load changes",
      "The same period again, over a longer record",
      "The room temperature to one more decimal",
      "Nothing: pick the simpler explanation",
    ],
    correct: 0,
    feedback: "When rival explanations agree on one observation, pick one on which they "
      + "differ. A timer's period does not follow the moisture load and its stop does "
      + "not follow the pump; a full tank does both.",
    steps: [2, 5],
  },
  {
    id: "absolute",
    q: "One sensor reads 68 % at 18.4 degrees C and another 52 % at 22.3 degrees C. Do they disagree about the air?",
    options: [
      "Yes, by 16 points, so one is badly wrong",
      "No: in absolute humidity they are within about half a gram per cubic meter, which is compatible with the same air",
      "Yes, because the warmer air must be the drier",
      "It cannot be told without a third sensor",
    ],
    correct: 1,
    feedback: "Relative humidity is a ratio against a ceiling that rises with "
      + "temperature. In grams of water per cubic meter the two readings are 10.7 and "
      + "10.3, a difference that heating alone explains in part (the density of the vapor falls as the air warms): compatible with the same air.",
    steps: [4],
    origins: ["page"],
  },
  {
    id: "tank",
    q: "The inlet meter reads more than the outlet meter but the level stays flat. What does the balance establish?",
    options: [
      "The inlet meter is wrong",
      "The outlet meter is wrong",
      "The balance alone cannot say which quantity is wrong: a meter, the level reading or an unmeasured stream",
      "The tank is leaking",
    ],
    correct: 2,
    feedback: "A residual accuses the set of quantities in the balance, not one of "
      + "them. A third, independent piece of information (a pump curve, another meter) "
      + "is needed to choose. A flat level does not exclude a leak: with an inflow of 10, a "
      + "measured outflow of 9 and a leak of 1 m3/h the accumulation is 10 - 9 - 1 = 0 and both meters are right.",
    steps: [7, 10],
  },
  {
    id: "foulingStep",
    q: "An exchanger's estimated U has fallen, and the heat lost by the hot side still equals the heat gained by the cold side. What is the likely cause?",
    options: [
      "A thermometer has shifted",
      "Fouling is compatible: the exchanger itself changed",
      "A flowmeter has stopped",
      "Nothing: the estimate is noise",
    ],
    correct: 1,
    feedback: "A shifted thermometer breaks the energy balance from the day it shifts. "
      + "Fouling changes the exchanger but both sides still see the same heat. This is "
      + "compatible with fouling, not proof of it: a change of a film coefficient also lowers U with "
      + "the energy balance closed, so compare at the same duty and the same hydraulic conditions.",
    steps: [8],
  },
  {
    id: "oneBalance",
    q: "A splitter has one balance and the global test rejects. Why can the measurement test not point at one meter?",
    options: [
      "The meters are too accurate",
      "With one balance every meter's adjustment gives the same score",
      "The chi-square law does not apply",
      "It can: the largest flow is the culprit",
    ],
    correct: 1,
    feedback: "All three meters appear in the one balance, so the residual cannot say "
      + "which was wrong. Another balance in which a stream appears alone is what "
      + "separates them.",
    steps: [11],
  },
  {
    id: "arl",
    q: "A chart with three-sigma limits and nothing wrong has an average run length of about 370. What does that mean?",
    options: [
      "A false alarm about once in 370 points, on average",
      "A real fault is found after 370 points",
      "The chart is wrong 370 times a year",
      "370 points are needed to set the limits",
    ],
    correct: 0,
    feedback: "ARL is the inverse of the chance that one point falls outside the limits: "
      + "about 0.27 % for three sigma, so a false alarm every 370 points on average. "
      + "After a real shift the run length is much shorter.",
    steps: [13],
    origins: ["reference", "page"],
  },
];

export const FAULT_DIAGNOSIS_LIMITS: readonly LessonLimit[] = [
  {
    id: "toys",
    title: "Toy plants",
    body: "The room, the humidistat, the tank, the exchanger, the pump and every plant "
      + "of the exercises are small models with assumed numbers and generated noise. "
      + "Their shapes are the textbook ones; their sizes are assumptions. The "
      + "case history is the author's, told, and was not measured again here. The "
      + "engine is run for none of it: every number is computed in the chapter's "
      + "own code and carries the mark of the chapter's arithmetic.",
  },
  {
    id: "thresholds",
    title: "Teaching thresholds",
    body: "Residuals are flagged at six standard errors, a balance at five percent and a "
      + "switching rate at thirty an hour: values that make these toys decidable. A real "
      + "plant sets them from its own noise and from the costs of a false alarm and of a "
      + "missed fault, and revises them.",
  },
  {
    id: "identifiability",
    title: "What the residuals of a plant can tell apart",
    body: "A balance accuses the quantities in it; a one-balance reconciliation chooses "
      + "none of its meters; two sensors leave open which of them is wrong. Naming the "
      + "fault requires one more independent piece of information, and some faults are "
      + "indistinguishable from the measurements available. The text states each such "
      + "case where it arises.",
  },
  {
    id: "reading",
    title: "Further reading",
    body: "Venkatasubramanian, Rengaswamy, Yin and Kavuri, a three-part review of process "
      + "fault detection and diagnosis in Computers and Chemical Engineering (2003); "
      + "Chiang, Russell and Braatz, Fault Detection and Diagnosis in Industrial "
      + "Systems; Isermann, Fault-Diagnosis Systems; and the Tennessee Eastman problem "
      + "of Downs and Vogel as the standard benchmark. They were not read for this chapter "
      + "and no number in it comes from them.",
  },
];
