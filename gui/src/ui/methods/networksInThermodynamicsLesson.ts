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
  networksInThermodynamicsLesson -- the text of the chapter
  `networks-in-thermodynamics` (BACKLOG C1075): one predicted pair judged in
  the units of a design, and a neural network built by hand and placed inside
  the laws of thermodynamics.

  THE READER knows the excess Gibbs energy, activity coefficients and phase
  equilibrium, has never seen a neural network and has never programmed.
  Every word of that craft is explained once, in one sentence, with a thing
  the reader knows.  Sections 4 to 7 are the heart and are done by hand.

  Numbers of runs come from networksInThermodynamicsFacts.ts; the numbers of
  the miniature network are the declared page arithmetic of that file.
  tests/networksInThermodynamics.test.ts holds the words to the table.
\*---------------------------------------------------------------------------*/

import {
  BUTANOL, CURVE, DORTMUND_ROWS, ESTER, GRAPH_ONE, GRAPH_START, HINGE_COUNTS, PAIR_ROWS, PAPERS, PREDICTED, PREDICTED_ROWS, RULER, RULER_AS, TIE_298, TIE_LINES, TRAIN_PATH, TRAIN_SLOPE,
  LN_ERROR_298, TWO_HINGES, UNIFAC_ROWS, X_MEASURED_298, X_RUN_298, area, at298, boilErrors, butanolPair, f, g, hingeFit, layersAt, pairLayers, pairScore, score, sg, sliderModels,
} from "./networksInThermodynamicsFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const NETWORKS_TITLE = "Networks inside thermodynamics";

const W = score(PAIR_ROWS.water), E = score(PAIR_ROWS.ester), W298 = at298(PAIR_ROWS.water);
const PW = score(PREDICTED_ROWS.water), PE = score(PREDICTED_ROWS.ester), PW298 = at298(PREDICTED_ROWS.water), PB = boilErrors(PREDICTED.boil.tThree);
const A = butanolPair("A"), B = butanolPair("B");
const SA = pairScore(A), SB = pairScore(B), SC = pairScore(butanolPair("C")), SR = pairScore(butanolPair("record"));
const fall = (rows: readonly { T: number; run: number; measured: number }[], key: "run" | "measured"): number => 100 * (1 - rows.find((r) => Math.round(r.T) === 333)![key] / rows[0]![key]);
const GAPS = HINGE_COUNTS.map((n) => hingeFit(CURVE, n).gap);
const [T0, T1] = TRAIN_PATH;

export const NETWORKS_OPENING = "A decanter must separate ethyl acetate from water at 25 °C, and the still above it boils the two layers at one atmosphere.  The equation that gives the layers needs a pair: two or more numbers that belong to these two liquids together, normally fitted to measurements on them.  The engine holds no fitted pair for ethyl acetate and water.  By default it runs on a predicted pair from a table of its own, and says so; a case that forbids predictions, and offers nothing else, stops.  "
  + "A second prediction, made by a neural network, is offered in its place.  How wrong is it, counted in what the design needs: the boiling temperature and the mass per cent of each layer?  "
  + "And what is a neural network, for a reader who knows activity coefficients well and has never seen one?";

export const NETWORKS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A decanter without a pair",
    body: "Ethyl acetate and water do not mix fully.  Shaken together and left alone, they settle into two layers: a water layer with a little ester, and an ester layer with a little water.  A decanter needs the composition of each layer.  The still above it needs the temperature at which the two layers boil.\n\n"
      + "Both follow from the {@activity-coefficient|activity coefficients} of the two liquids.  An activity coefficient equation is a formula for the excess {@gibbs-energy|Gibbs energy} of the mixture, and its slopes with composition are the activity coefficients.  "
      + "{@uniquac|UNIQUAC} is such an equation: it takes the size and the surface of each molecule, and an energy for each kind of neighbor.  Those energies are the {@pair-parameter|pair parameters}, also called interaction parameters.  They say how much a molecule prefers its own kind to the other as a neighbor.  "
      + "No instrument reads them.  They are fitted to measurements, or predicted.  The numbers for one couple of liquids are what this chapter calls a pair.\n\n"
      + "For this mixture the catalogue of the engine holds no fitted pair.  It holds a predicted one, made by a group-contribution method, and a run that uses it says so.  Section 9 puts that run beside the others.  For the designer there are three ways out.\n\n"
      + "The first is to pretend that the liquids are ideal.  Then there is one liquid and no decanter at all.  The second is to go to the laboratory or to the library.  For this mixture the measurements exist, and a critical evaluation has sorted them.  "
      + "The third is a prediction.  The one tested here was made by a published {@neural-network|neural network}.  That network answers with the excess Gibbs energy itself, which is route B of the map.  Its answer for this mixture was then rewritten as six numbers of UNIQUAC, a form that the engine has, and those six numbers are typed in the case.\n\n"
      + "The figure puts that prediction beside the measurements.  Each panel is one layer.  The points are the evaluated measurements, each with its own uncertainty as a bar.  The dark band is 15 % on either side of the points and the light band is 30 %.  Section 2 says where these two widths come from.  The red line is the run.\n\n"
      + `In the panel of the ester layer the line stays inside the light band at every temperature, and inside the dark band up to 323 K.  In the panel of the water layer the line is never inside the dark band.  It touches the light band only at the cold end and then leaves it.  `
      + `The measured solubility loses ${f(fall(PAIR_ROWS.water, "measured"), 0)} % of its value between 273 and 333 K.  The predicted one loses ${f(fall(PAIR_ROWS.water, "run"), 0)} %.\n\n`
      + "Three things must be kept in mind for the rest of the chapter.  This is one pair of liquids.  The six numbers are a converted form of the network's answer.  And the network itself was not run here.  "
      + "The figure therefore judges these six numbers on this mixture.  It does not judge the network, and it does not show the vapor.",
    note: "In the engine: the case is a copy of a shipped case of two liquid layers with the two components changed.  The vapor is an ideal gas in every run.",
    leadsTo: { tool: "local-composition", toolLabel: "Local composition", stepTitle: "Pair without parameters",
      body: "That section shows what the engine does when a pair comes without numbers, and what an ideal pair means." },
  },
  {
    n: 2,
    title: "A tolerance, and what it costs",
    body: "How good must a prediction be?  A design needs the answer before the comparison is made, not after.\n\n"
      + `This project declares one for every mixture without an equation of its own.  The boiling temperature must be right within ${RULER.kelvin} K on average.  Each mass fraction must be right within ${RULER.percent} % of its own value on average.  `
      + `No single point may be off by more than twice that: ${RULER.factor * RULER.kelvin} K, or ${RULER.factor * RULER.percent} %.\n\n`
      + "These numbers are a choice of this project.  They are written down so that they can be argued with.  They are no standard of the literature, and the papers of section 8 measure their errors in other units.\n\n"
      + "A tolerance is a price.  Example 2 shows what 2 K cost in a reboiler.  Example 3 shows what 15 % cost in a decanter.\n\n"
      + `The papers of section 8 count in logarithms, and a design counts in per cent.  An error of e in \\(\\ln\\gamma\\) multiplies \\(\\gamma\\) by exp(e).  A small one reads the same in both: ${f(RULER_AS.lnGammaFromKelvin, 2)} is ${f(100 * (Math.exp(RULER_AS.lnGammaFromKelvin) - 1), 0)} %.  A large one does not: the water layer of section 1 is off by ${f(LN_ERROR_298, 2)} in the logarithm, and that is ${sg(W298.error)} %.\n\n`
      + "Why each mass fraction, and why relative?  In a layer the small number is the one that matters.  It is the product lost with the water, or the water that the next column must remove.  One mass per cent is nothing in 97 and a great deal in 3.\n\n"
      + "Why a largest error beside the mean?  A plant runs at one temperature.  A mean over nine temperatures can hide the one that was needed.\n\n"
      + "Water and steam, ammonia with water, lithium bromide with water are bought by the ton and metered closely.  Each deserves an equation of its own, with dozens of fitted numbers, and a much tighter tolerance.  The tolerance of this section is for all the other mixtures.",
    formula: String.raw`\overline{\left|\Delta T_\mathrm{b}\right|} \le 2\ \text{K} \qquad \overline{\left|\frac{\Delta w}{w}\right|} \le 0.15`,
    where: [
      { sym: "\\Delta T_\\mathrm{b}", means: "Boiling temperature of the run minus the measured one; the bar above is the mean over the measured points.", unit: "K" },
      { sym: "\\Delta w", means: "Mass fraction of a component in a layer in the run, minus the measured one.", unit: "kg/kg" },
      { sym: "w", means: "Measured mass fraction of that component in that layer.", unit: "kg/kg" },
    ],
    note: "In the engine: water has a formulation of its own, and so has lithium bromide with water, the pair of the {@absorption-refrigeration|absorption chiller}.",
  },
  {
    n: 3,
    title: "What two fitted numbers can hold",
    body: "Before any network, a simpler question.  When a pair is fitted to measurements, how much can it hold?  The answer sets the level against which a prediction is compared.\n\n"
      + `1-Butanol and water also form two layers, and for this mixture the measurements are in the engine's own files: a series of ${BUTANOL.series.length} boiling points at one atmosphere, the temperature at which the two layers boil together, and ${TIE_LINES.length} {@tie-line|tie lines} from ${BUTANOL.files} sources between 288 and 366 K.  `
      + "A tie line is one measurement of the two layers at one temperature.  The {@nrtl|NRTL} equation is a second activity coefficient equation.  It holds that a molecule gathers more of the neighbors it prefers than the average composition has, and its pair is one energy for each of the two directions.  Here it is fitted to these data four times.\n\n"
      + "Pair A has two adjustable numbers and sees only the boiling series.  Pair B has two numbers and sees 14 of the tie lines, with the boiling temperature of the two layers.  Pair C has two numbers and sees everything that A and B saw.  The fourth is the record of the engine's catalogue.  It has five numbers and saw what B saw.\n\n"
      + `The control chooses the pair.  Start with pair A.  In the left panel its line passes through the boiling points: the mean distance is ${f(SA.seriesMean, 2)} K.  In the right panel the same pair lies far below the points.  `
      + `It puts ${f(layersAt(A, 298.15).aq, 1)} mass % of butanol in the water layer at 298 K, where ${TIE_298.length} measurements put ${f(Math.min(...TIE_298.map((m) => m.aq)), 1)} to ${f(Math.max(...TIE_298.map((m) => m.aq)), 1)}.\n\n`
      + `Now choose pair B.  Its line in the right panel crosses the points near 320 K and climbs away from them, from ${f(pairLayers(B)[0]!.aq, 1)} to ${f(pairLayers(B)[pairLayers(B).length - 1]!.aq, 1)} mass %, while the measured points stay level.  In the left panel its line now runs ${f(SB.seriesMean, 1)} K above the boiling points on average.  `
      + `Pair C is a compromise: ${f(SC.seriesMean, 1)} K on the boiling series, and a water layer as far off as with B.  Only the record, with five numbers, keeps the water layer within ${f(SR.aq.mean, 0)} % on average, and it reads ${f(SR.seriesMean, 1)} K high on the boiling series.\n\n`
      + "Why can two numbers not do both?  With two numbers this model has a single way of changing with temperature.  The measured solubility of butanol in water hardly moves over 80 K.  The two-number model cannot stay level.  It can be right at one temperature and must be wrong at the others.  "
      + "Five numbers give each direction of the pair its own change with temperature.\n\n"
      + "A fitted pair has a ceiling, and its count of numbers sets it.  A pair fitted to boiling points says little about layers.  The figure does not show that five numbers are right elsewhere.",
    note: "In the engine: the three fits of two numbers are made by the run itself, from the measured files of a shipped case, and each pair is then asked for the layers at every measured temperature.",
    leadsTo: { tool: "fitted-model-limits", toolLabel: "Limits of a fitted model", stepTitle: "Liquid-liquid partition from vapor-liquid parameters",
      body: "That section shows the same failure on a mixture of three liquids." },
  },
  {
    n: 4,
    title: "From a straight line to a bent line",
    defines: [{ id: "neural-network", name: "Neural network", terms: ["neural network", "neural networks"] }],
    body: "The six numbers of the decanter did not come from the network built in this section.  They came from a published network, trained on very many measurements.  The one built here has five numbers, chosen for the page, and has never heard of ethyl acetate.  It is here to show what is inside the box.\n\n"
      + "Every engineer has put a straight line through points.  The line has two adjustable numbers, an intercept and a slope.  Least squares chooses them so that the sum of the squared distances to the points is as small as it can be.\n\n"
      + "A straight line cannot follow a curve.  The usual remedy is to choose a shape in advance: a parabola, an exponential, an equation for the excess Gibbs energy.  That works when the right shape is known.\n\n"
      + "A neural network is a correlation with adjustable numbers whose shape is not chosen in advance.  It is built from many copies of one simple bent piece, and the fit decides where each piece bends and how strongly.\n\n"
      + `The simplest bent piece is a hinge.  A hinge is zero up to a chosen point and a straight ramp of slope one after it.  Example 5 adds two of them.  The first starts at ${TWO_HINGES.c[0]} and is multiplied by ${TWO_HINGES.w[0].toFixed(1)}: it lifts the line.  `
      + `The second starts at ${TWO_HINGES.c[1]} and is multiplied by ${f(TWO_HINGES.w[1], 1)}: it pulls the line down.  In the first figure the blue and the violet lines are the two hinges, and the black line is their sum with ${TWO_HINGES.bias} added.  It is a line with two bends.\n\n`
      + "That sum is already a neural network, a very small one.  Four words describe it, and nothing is hidden behind them.  A neuron is one hinge.  A weight is one of the adjustable numbers: where a hinge starts, how much it counts, and the constant that is added.  This network has five weights.  "
      + "A layer is a row of hinges that all read the same input.  A network is called deep when the outputs of one row are the inputs of the next.\n\n"
      + `The second figure shows why the idea works.  The gray curve is a smooth function.  With ${HINGE_COUNTS[0]} hinges the broken line misses it by ${f(GAPS[0]!, 2)} at the worst place.  With ${HINGE_COUNTS[1]} hinges it misses by ${f(GAPS[1]!, 3)}, and with ${HINGE_COUNTS[2]} by ${f(GAPS[2]!, 3)}.  `
      + "Twice the hinges, a quarter of the gap.  With enough hinges the line follows any smooth curve as closely as wanted.\n\n"
      + "Two remarks before going on.  The hinges know no chemistry.  Nothing in them says that the activity coefficient of a pure liquid is one, or that the two activity coefficients of a mixture are tied to each other.  Section 5 deals with that.  "
      + `And the published networks do not use the sharp hinge.  They use a smooth bend, so that the function has a slope at every point, which section 5 needs.  One of the networks of section 8 has ${PAPERS.first.hingesPerRow} such bends in each row (page ${PAPERS.first.pages.size} of its preprint).`,
    formula: String.raw`f(x) = b_0 + \sum_k w_k \max\left(0,\; x - c_k\right)`,
    where: [
      { sym: "f", means: "The fitted function: here a line with bends.", unit: "-" },
      { sym: "x", means: "The input, for instance a mole fraction.", unit: "-" },
      { sym: "b_0", means: "The constant that is added.", unit: "-" },
      { sym: "w_k", means: "How much hinge k counts.", unit: "-" },
      { sym: "c_k", means: "The point at which hinge k starts.", unit: "-" },
    ],
    leadsTo: { tool: "least-squares", toolLabel: "Least squares", stepTitle: "Sum of squared residuals",
      body: "That section defines the sum of squares that a fit makes small, for a straight line and for any other model." },
  },
  {
    n: 5,
    title: "One function, placed where thermodynamics wants it",
    body: "A flexible function could be asked for the two activity coefficients directly: one function for each.  That is the obvious way, and it has a flaw.\n\n"
      + "The two activity coefficients of a binary liquid are not free.  Both are slopes of one function, the excess Gibbs energy.  The {@gibbs-duhem|Gibbs-Duhem relation} ties them: when the logarithm of one climbs with composition, that of the other must fall by an exact amount.  Two functions fitted one by one to scattered points will not respect that tie.\n\n"
      + "The remedy is to ask the network for one function only and to place it where thermodynamics wants it.  Call the output of the network \\(N\\).  It may depend on composition in any way.  The excess Gibbs energy, divided by \\(RT\\), is set equal to \\(x_1 x_2 N\\).\n\n"
      + "The factor \\(x_1 x_2\\) has a purpose.  It makes the excess Gibbs energy vanish for either pure liquid.  So each activity coefficient is exactly one in its own pure liquid, whatever \\(N\\) is.\n\n"
      + "The two activity coefficients then follow by differentiation, as they do for every model of the excess Gibbs energy.  The derivation below carries it out for any \\(N\\).  Its last line is the point of this chapter.  The Gibbs-Duhem sum is zero for any \\(N\\) whatever.  "
      + "The network may be as flexible as it likes.  It cannot return two activity coefficients that contradict each other.\n\n"
      + "Example 6 does it with a pocket calculator, for the simplest \\(N\\) that is not a constant: a straight line.\n\n"
      + "The figure compares the two ways.  On the left both coefficients come from one \\(N\\).  On the right each coefficient has a formula of its own, with four free numbers \\(p\\), \\(q\\), \\(r\\) and \\(s\\).  One slider moves both panels.  On the left it changes the slope of \\(N\\), and both curves move together.  "
      + "On the right it changes \\(s\\) alone, and only the second curve moves.\n\n"
      + "Under each pair of curves stands the {@herington-area-test|area test} that is used on measured data.  It plots the difference of the two logarithms and compares the area above the axis with the area below.  The Gibbs-Duhem relation asks that the two cancel.  "
      + `On the left the sum stays at ${f(area(sliderModels(1.0).inside), 3)} for every position of the slider.  On the right it is zero only at 1.6, where the two models are the same; at 1.0 it is ${sg(area(sliderModels(1.0).direct), 3)}.\n\n`
      + "What does a sum other than zero mean in practice?  The model on the right has two answers for one liquid.  Its own excess Gibbs energy, built from its own two coefficients, gives back a different first coefficient: the dashed line.  "
      + "A calculation that equates activities and a calculation that looks for the lowest Gibbs energy would then find different layers from the same model.  The model on the left cannot do that.\n\n"
      + "One warning.  Every straight line \\(N\\) passes this test, and so does every curve.  Consistent does not mean true.  The test says that the two coefficients agree with each other.  It does not say that they agree with the liquid.",
    derivation: [
      { step: "The rule that gives the two activity coefficients from the excess Gibbs energy of a binary liquid.  The dash on a bracket means its slope with \\(x_1\\).",
        eq: String.raw`\ln\gamma_1 = \frac{g^\mathrm{E}}{RT} + x_2 \left(\frac{g^\mathrm{E}}{RT}\right)' \qquad \ln\gamma_2 = \frac{g^\mathrm{E}}{RT} - x_1 \left(\frac{g^\mathrm{E}}{RT}\right)'` },
      { step: "The slope of the chosen form, with \\(x_2 = 1 - x_1\\).", eq: String.raw`\left(x_1 x_2 N\right)' = \left(x_2 - x_1\right) N + x_1 x_2 N'` },
      { step: "Put into the rule for the first coefficient.", eq: String.raw`\ln\gamma_1 = x_1 x_2 N + x_2\left[\left(x_2 - x_1\right) N + x_1 x_2 N'\right] = x_2^2 \left(N + x_1 N'\right)` },
      { step: "And for the second.", eq: String.raw`\ln\gamma_2 = x_1 x_2 N - x_1\left[\left(x_2 - x_1\right) N + x_1 x_2 N'\right] = x_1^2 \left(N - x_2 N'\right)` },
      { step: "The slopes of the two logarithms with \\(x_1\\).", eq: String.raw`\left(\ln\gamma_1\right)' = -2 x_2 \left(N + x_1 N'\right) + x_2^2 \left(2 N' + x_1 N''\right) \qquad \left(\ln\gamma_2\right)' = 2 x_1 \left(N - x_2 N'\right) + x_1^2 \left(2 N' - x_2 N''\right)` },
      { step: "Multiply the first by \\(x_1\\), the second by \\(x_2\\), and add.  Every term has a partner of the opposite sign.", eq: String.raw`x_1 \left(\ln\gamma_1\right)' + x_2 \left(\ln\gamma_2\right)' = 0 \quad \text{for any } N` },
    ],
    formula: String.raw`\frac{g^\mathrm{E}}{RT} = x_1 x_2\, N(x_1) \qquad \ln\gamma_1 = x_2^2 \left(N + x_1 N'\right) \qquad \ln\gamma_2 = x_1^2 \left(N - x_2 N'\right)`,
    where: [
      { sym: "g^\\mathrm{E}", means: "Excess Gibbs energy of the liquid mixture.", unit: "J/mol" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "x_1, x_2", means: "Mole fractions of the two liquids; they add up to one.", unit: "-" },
      { sym: "N", means: "The output of the network: any function of composition.", unit: "-" },
      { sym: "N'", means: "Slope of that function with the mole fraction of the first liquid.", unit: "-" },
      { sym: "N''", means: "Slope of that slope.", unit: "-" },
      { sym: "\\gamma_1, \\gamma_2", means: "Activity coefficients of the two liquids.", unit: "-" },
    ],
    leadsTo: { tool: "excess-properties", toolLabel: "Excess properties", stepTitle: "The slope with composition gives the activity coefficients",
      body: "That section derives the rule of the first line: each activity coefficient is one end of the tangent to the excess Gibbs energy." },
  },
  {
    n: 6,
    title: "One step of training, by hand",
    defines: [
      { id: "backpropagation", name: "Backpropagation", terms: ["backpropagation"] },
      { id: "overfitting", name: "Overfitting", terms: ["overfitting"] },
    ],
    body: "How are the adjustable numbers of a network found?  By least squares, as for a straight line.  Only the way to the minimum has other names.\n\n"
      + "Three words are needed.  Training is the search for the numbers that make the squared error small.  The loss is that squared error: the sum, over the measured points, of the squared difference between model and measurement.  "
      + "Backpropagation is the chain rule of differentiation, used to find how the loss changes when one adjustable number changes a little.\n\n"
      + "For a straight line the minimum is found in one stroke, by solving two equations.  A network has too many numbers for that.  So the search goes by small steps.  At each step the slope of the loss with every number is computed, and every number is moved a little against its slope: downhill.  That is the whole method.\n\n"
      + "Example 7 does one step for the smallest model there is.  Its excess Gibbs energy is \\(a\\,x_1 x_2\\), with one adjustable number \\(a\\), and there is one measured point.  The point is an activity coefficient.  The model returns an excess Gibbs energy.  "
      + "So the chain rule has to pass through the differentiation of section 5.  The slope of the loss with \\(a\\) is the slope of the loss with \\(\\ln\\gamma_1\\), times the slope of \\(\\ln\\gamma_1\\) with \\(a\\).  The second factor is where the thermodynamics sits.  It takes part in the fit itself, not only in the answer.\n\n"
      + `The figure shows the loss against \\(a\\).  It is a bowl.  The red piece is the slope at the start, and the arrow is the step.  One step takes the loss from ${f(T0!.loss, 4)} to ${f(T1!.loss, 6)}.\n\n`
      + "The length of the step is set by a number chosen by hand, the learning rate.  Too small, and the search needs many steps.  Too large, and a step jumps over the bottom of the bowl and lands higher on the other side.  Problem 3 tries it.\n\n"
      + "The measurement need not be an activity coefficient.  When it is a boiling pressure, a heat of mixing or the composition of a layer, the chain has one more link and nothing else changes.  One of the published networks is trained on all of these at once.\n\n"
      + "Two more words.  A test set is a group of mixtures that are kept aside and never used to move a number.  The error on them is the honest one.  "
      + "Overfitting is what happens when hinges are spent on the scatter of the points and not on their trend: the error is small on the mixtures that were used and large on those kept aside.",
    formula: String.raw`L = \left(\ln\gamma_1^\mathrm{model} - \ln\gamma_1^\mathrm{meas}\right)^2 \qquad \frac{\mathrm{d}L}{\mathrm{d}a} = 2\left(\ln\gamma_1^\mathrm{model} - \ln\gamma_1^\mathrm{meas}\right)\frac{\mathrm{d}\ln\gamma_1^\mathrm{model}}{\mathrm{d}a} \qquad a_\mathrm{new} = a - \eta\,\frac{\mathrm{d}L}{\mathrm{d}a}`,
    where: [
      { sym: "L", means: "The loss: the squared error, here for one point.", unit: "-" },
      { sym: "\\gamma_1^\\mathrm{model}", means: "Activity coefficient of the first liquid that the model gives.", unit: "-" },
      { sym: "\\gamma_1^\\mathrm{meas}", means: "The measured one.", unit: "-" },
      { sym: "a", means: "The adjustable number.", unit: "-" },
      { sym: "a_\\mathrm{new}", means: "Its value after the step.", unit: "-" },
      { sym: "\\eta", means: "The learning rate: the number that sets the length of the step.", unit: "-" },
    ],
    leadsTo: { tool: "sentence-to-decision", toolLabel: "From a sentence to a decision", stepTitle: "Held-out error",
      body: "That section does for a fitted pair what a test set does for a network: it judges the fit on data that the fit never saw." },
  },
  {
    n: 7,
    title: "A molecule as numbers",
    body: "A function reads numbers.  A molecule is a drawing.  Before a network can say anything about ethyl acetate, the drawing has to become a list of numbers.  Two ways are drawn here, and the first is familiar.\n\n"
      + "Groups.  {@unifac|UNIFAC} cuts the molecule into groups and counts them.  Ethyl acetate is one CH₃, one CH₂ and one CH₃COO.  The numbers are the counts.  The method then needs a table with one entry for each pair of groups.  Where an entry of the table is empty, the method gives nothing.\n\n"
      + "A graph.  The atoms are points and the bonds are lines between them.  Each atom starts with a short list of numbers about itself: which element it is, how many hydrogens it carries, whether it sits in a ring.  Then every atom looks at its neighbors and mixes their numbers into its own.  "
      + "After one round an atom knows what sits beside it.  After two rounds it knows what sits two bonds away.\n\n"
      + `Example 8 does one round by hand, with a single number per atom: its count of hydrogens.  Before the round the two CH₃ groups of ethyl acetate carry the same number, ${GRAPH_START[0]}.  After it they carry ${g(GRAPH_ONE[0]!)} and ${g(GRAPH_ONE[5]!)}.  `
      + "One sits beside a CH₂.  The other sits beside a carbon without hydrogen.  The round has told them apart, and nobody had to define a new group for it.\n\n"
      + "In a published method the mixing has adjustable numbers of its own: how much of each neighbor is taken is fitted, like the weights of section 4.  At the end the numbers of all atoms are added up.  The sum is one list for the whole molecule, as long for a small molecule as for a large one, and a function like that of section 4 can read it.\n\n"
      + "The first way fails when the table lacks a group.  The second accepts any structure.  It is only as good as the molecules it was trained on, and it does not say when a new molecule is unlike all of those.  How two published methods write a molecule is under the example, as further reading.",
    formula: String.raw`h_i^\mathrm{new} = h_i + \frac{1}{n_i}\sum_{j} h_j`,
    where: [
      { sym: "h_i", means: "The number carried by atom i before the round; in Example 8, its count of hydrogens.", unit: "-" },
      { sym: "h_i^\\mathrm{new}", means: "The number of atom i after the round.", unit: "-" },
      { sym: "n_i", means: "How many neighbors atom i has.", unit: "-" },
      { sym: "h_j", means: "The number carried by a neighbor j of atom i; the sum runs over its neighbors.", unit: "-" },
    ],
    leadsTo: { tool: "unifac-theory", toolLabel: "UNIFAC", stepTitle: "Activity coefficient by group contributions",
      body: "That section builds an activity coefficient from the groups of the first way." },
  },
  {
    n: 8,
    title: "The published methods, and the first picture judged",
    body: "Sections 4 to 7 hold the whole idea.  The published methods add size: many more bends, and very many measurements.\n\n"
      + `Three papers with authors in common describe the published methods.  The network behind the prediction of section 1 is that of the first two.  The first, of 2024, is a network for the activity coefficients of binary liquids.  It was trained on ${PAPERS.first.points.toLocaleString("en-US")} measured points for ${PAPERS.first.systems.toLocaleString("en-US")} pairs of liquids (page ${PAPERS.first.pages.data} of its preprint), taken from a large collection of published measurements, `
      + `and a tenth of the pairs were kept aside as a test set (page ${PAPERS.first.pages.split}).  Its excess Gibbs energy has the form of section 5 (page ${PAPERS.first.pages.form}): the output of the network, times \\(x_1 (1 - x_1)\\), times one more factor that is zero when the two molecules are the same.  `
      + "The second, of 2026, goes beyond binary liquids and is also trained on heats of mixing and on the compositions of liquid layers.  The third predicts the {@vapour-pressure|vapor pressure} of a pure liquid from the graph of its molecule.  Example 9 lists their figures, each with its page.\n\n"
      + `The papers report their errors in their own units: the mean error of \\(\\ln\\gamma\\), or of a mole fraction.  For binary liquid layers the second paper reports a mean error of ${PAPERS.general.lleMean} in mole fraction and a median of ${PAPERS.general.lleMedian} (page ${PAPERS.general.pages.scores} of its preprint).  That sounds small.  `
      + `The water layer of section 1 holds a mole fraction of ${f(X_MEASURED_298, 3)} of ester by the recommended value.  An error of ${PAPERS.general.lleMedian} is ${f(PAPERS.general.lleMedian / X_MEASURED_298, 1)} times the whole content.\n\n`
      + `And the pair of this chapter?  Its water layer holds ${f(X_RUN_298, 3)}.  The error is ${f(X_RUN_298 - X_MEASURED_298, 3)} in mole fraction, five times smaller than that median.  In the units of a design the same error is ${sg(W298.error)} %.  Both statements are true.  `
      + "The unit decides which one is heard.\n\n"
      + `The figure puts the errors of the pair against the tolerance of section 2.  Four bars end before the dashed mark at 1: the boiling temperature, the boiling pressure, and the mean and the largest error of the ester layer (${f(E.mean, 0)} and ${f(E.max, 0)} %).  The two bars of the water layer pass it (${f(W.mean, 0)} and ${f(W.max, 0)} %).  `
      + `The table of Example 9 adds the two group-contribution methods of the engine, run on the same case.  On this mixture the modified one keeps the water layer within ${f(score(DORTMUND_ROWS.water).max, 0)} % at its worst temperature, and the original one within ${f(score(UNIFAC_ROWS.water).max, 0)} %.\n\n`
      + "What is not known must be said as plainly.  The six numbers are the answer of the network rewritten in another form.  The error of the water layer may be the network's own.  It may also have entered in the rewriting, because an equation with few numbers has a ceiling, as section 3 showed.  "
      + "Only a run of the network itself could tell, and none was made here.  And one pair of liquids ranks no method.  On another mixture the order of the three rows could be different.",
    leadsTo: { tool: "model-fitting", toolLabel: "One table, many measurements", stepTitle: "The honest test, written before the fit",
      body: "These scores were measured on mixtures kept aside.  That section shows how much of the answer depends on what was kept aside: a point, a source, or a substance never seen." },
  },
  {
    n: 9,
    title: "Without a pair: what the engine does today",
    body: "Back to the decanter.  Five runs of the same case show what the engine does.\n\n"
      + "With a record of the pair in its catalogue, fitted to measurements, a run finds the record by name and uses it.  Butanol with water in section 3 is such a pair.\n\n"
      + "Without a record, as a case is written by default, the run goes on with a pair from the engine's own table of predicted pairs, and it says so before anything else: no measured or fitted record exists, so this is a prediction.  "
      + "It names the method, the original group-contribution method of section 7 rewritten as a pair of the same form as the typed one, with the two papers it comes from.  "
      + `And it gives a warning level on a tolerance the engine keeps, in the units of section 2: "${PREDICTED.level}".  No error of this table has yet been counted in those units, so the run has nothing to check it against, and it says that too.\n\n`
      + `How good is that default?  At 298.15 K its water layer holds ${f(PW298.run, 2)} mass % of ester where ${PW298.measured} is recommended: ${sg(PW298.error)} %.  Over the nine temperatures it misses the water layer by ${f(PW.mean, 0)} % on average and ${f(PW.max, 0)} % at worst.  `
      + `The typed pair of section 1 misses the same layer by ${f(W.mean, 0)} and ${f(W.max, 0)} %.  On the water layer the engine's own prediction does better, as both group-contribution rows of section 8 do.  `
      + `On the ester layer it does worse: ${f(PE.mean, 0)} and ${f(PE.max, 0)} %, where the typed pair stays at ${f(E.mean, 0)} and ${f(E.max, 0)} %.  Neither layer of the default is inside the tolerance.  `
      + `Its two layers boil together at ${f(PREDICTED.boil.tThree, 2)} K, ${f(Math.abs(PB[0]), 1)} and ${f(Math.abs(PB[1]), 1)} K above the two measurements.\n\n`
      + `With predictions forbidden by one line of the case, the run stops.  Its message names the pair it could not find and lists ${["no", "one", "two", "three", "four", "five"][ESTER.stopped.paths]} ways out: add a record, fit one to measurements, declare a {@predictive-model|predictive model}, or authorize the ideal pair.\n\n`
      + "With a predictive model declared in the case, or with a pair typed in the case, the run goes on.  A typed pair is announced in the output as typed in the case and not reviewed.\n\n"
      + "With the ideal pair authorized, the run goes on and records that the problem solved is not the problem posed.  The authorization wins over the table: the case's own choice stands.\n\n"
      + "Three things are true today.  The engine takes a prediction by itself only when no record exists, only from its own table, and says so on every run; a case can forbid it.  "
      + "The pairs of that table come from a group-contribution method, not from the network of section 8.  And the typed pair of section 1 is still typed in the case: the engine does not hold it.",
    note: `In the engine: the stopped run reads "${ESTER.stopped.words.split(".")[0]}."  The default run reads "${PREDICTED.says.split(",")[0]}", and its warning "${PREDICTED.warning}"  The typed pair is announced as "${ESTER.announce}".`,
    leadsTo: { tool: "property-origins", toolLabel: "Origins of property values", stepTitle: "Measured, correlated and estimated values",
      body: "That section sorts every property value by where it came from: a measurement, a correlation of measurements, or an estimate." },
  },
];

/** The end of each section that leaves the decanter: what it means for the decanter. */
export const BACK_TO_DECANTER: Readonly<Record<number, string>> = {
  3: "ethyl acetate and water would need measured layers in the fit of their pair.  Their boiling points alone would not fix what leaves with the water.",
  4: "nothing yet.  The hinges only show how a network can take the shape that the excess Gibbs energy of ethyl acetate and water happens to have.",
  5: `the six numbers of section 1 pass the same test, because UNIQUAC too starts from one excess Gibbs energy.  The water layer they give is still ${sg(W298.error)} % off the measured one.`,
  6: "ask which measurements were in the loss.  A network that was never corrected on the composition of a layer was never asked for what a decanter needs.",
  7: "the structures of ethyl acetate and of water, and 298 K, are all that such a network reads.  Nobody has to shake the two liquids together, so the answer arrives without a check.",
};

export const NETWORKS_LIMITS: readonly LessonLimit[] = [
  { id: "one-pair", title: "One pair, in a converted form",
    body: "The comparison of sections 1 and 8 is one mixture and six numbers.  It is a single case and no score of the method.  The network itself was not run." },
  { id: "miniature", title: "A miniature",
    body: "The network of sections 4 to 6 has between one and five adjustable numbers.  It shows how the method works.  It says nothing about how accurate a large one is." },
  { id: "tolerance", title: "A declared tolerance",
    body: "The tolerance of section 2 is a choice of this project.  How many mixtures a method keeps inside it was not counted here." },
  { id: "transcribed", title: "Measurements as they were read",
    body: "The solubilities of ethyl acetate and water are the values of a critical evaluation, read from its pages; four of the water-layer values are called tentative there.  The measurements of butanol and water were transcribed from an archive and not read back against the articles." },
  { id: "frame", title: "Ideal vapor, no effect of pressure",
    body: "In every run the vapor is an ideal gas and the liquid does not feel the pressure.  The boiling temperatures carry that assumption." },
];

export function networksQuiz(): QuizQuestion[] {
  const a = butanolPair("A"), sa = pairScore(a), gap = RULER_AS.lnGammaFromPercent;
  return [
    { id: "networks-ceiling", steps: [3], origins: ["engine", "page"],
      q: `A pair of two numbers reproduces ${BUTANOL.series.length} measured boiling points of butanol and water within ${f(sa.seriesMean, 2)} K on average. What does that say about the layers it gives at 298 K?`,
      options: ["they are right within a few per cent, because the boiling points are", "little: the same pair puts about a quarter of the measured butanol in the water layer", "nothing can be computed, because a fit to boiling points gives a single liquid", "they are right if the vapor is ideal"], correct: 1,
      feedback: `The pair gives ${f(layersAt(a, 298.15).aq, 1)} mass % of butanol in the water layer where the measurements give ${f(Math.min(...TIE_298.map((m) => m.aq)), 1)} to ${f(Math.max(...TIE_298.map((m) => m.aq)), 1)}.  Two numbers that were spent on boiling points cannot be spent again on the layers.`,
      hint: "Choose pair A in the control and read the right panel.", hintStep: 3 },
    { id: "networks-consistent", steps: [5], origins: ["page"],
      q: "A model passes the Gibbs-Duhem test exactly. What has been shown?",
      options: ["that its activity coefficients are accurate", "that it was fitted to good data", "that its two activity coefficients agree with each other", "that it predicts two liquid layers"], correct: 2,
      feedback: "Every function N in the form of section 5 passes the test, the right ones and the wrong ones.  The test rules out a contradiction inside the model.  The sum of section 5 has to vanish at every composition; equal areas over the whole range are not enough.  Only a measurement says whether the model agrees with the liquid.",
      hint: "Ask which values of a and b in Example 6 pass the test.", hintStep: 5 },
    { id: "networks-backprop", steps: [6], origins: ["page"],
      q: "What is backpropagation?",
      options: ["a law of learning found by experiment", "a way to choose the measurements", "a test of thermodynamic consistency", "the chain rule, used to find how the squared error changes with each adjustable number"], correct: 3,
      feedback: `In Example 7 it is two factors multiplied: the slope of the squared error with ln γ₁, and the slope of ln γ₁ with the number a, ${f(TRAIN_SLOPE, 2)}.`,
      hint: "Read the second of the three words of section 6.", hintStep: 6 },
    { id: "networks-more-hinges", steps: [4, 6], origins: ["page"],
      q: "Eight hinges follow a curve more closely than two. Are more hinges always better?",
      options: ["no: with scattered data the extra hinges follow the scatter, and the error on mixtures kept aside grows", "yes: the gap always shrinks", "yes, as long as the hinges are smooth", "no: more than eight cannot be fitted"], correct: 0,
      feedback: "On an exact curve more hinges always help.  Measured points scatter.  Hinges that follow the scatter make the fit look better and the predictions worse, and only mixtures kept aside can show it.",
      hint: "Read the last word explained in section 6.", hintStep: 6 },
    { id: "networks-direct", steps: [5], origins: ["page"],
      q: `Two separate formulas are fitted to the two activity coefficients, and the area test gives ${sg(area(sliderModels(1.0).direct), 2)} where zero is required. What is wrong with using them?`,
      options: ["nothing, if both fit their points", "the liquid would always be ideal", "the model has two answers for one liquid: its own excess Gibbs energy gives back other coefficients", "the vapor pressure cannot be computed"], correct: 2,
      feedback: "A model that breaks the Gibbs-Duhem relation contradicts itself.  Two correct ways of computing an equilibrium then give two results.  With one function for the excess Gibbs energy this cannot happen.",
      hint: "Look at the dashed line in the right panel of the figure.", hintStep: 5 },
    { id: "networks-units", steps: [8], origins: ["reference", "engine", "page"],
      q: `A paper reports a median error of ${PAPERS.general.lleMedian} in the mole fractions of liquid layers. Is that small for a water layer that holds a mole fraction of ${f(X_MEASURED_298, 3)} of ester?`,
      options: ["yes: it is 4 %", "no: it is more than twice the whole content of that layer", "yes: mole fractions are always more exact than mass fractions", "it cannot be said without the temperature"], correct: 1,
      feedback: `The median is on page ${PAPERS.general.pages.scores} of the preprint of the second paper.  ${PAPERS.general.lleMedian} against ${f(X_MEASURED_298, 3)} is ${f(PAPERS.general.lleMedian / X_MEASURED_298, 1)} times the content.  An absolute error in mole fraction says little about a dilute layer.  A relative error in each mass fraction does, and ${RULER.percent} % of a small solubility is about ${f(gap, 2)} in ln γ at infinite dilution.`,
      hint: "Divide one number by the other.", hintStep: 8 },
    { id: "networks-ladder", steps: [9], origins: ["engine"],
      q: "A case names two liquids for which the catalogue holds no fitted pair, and says nothing more. What does the engine do today?",
      options: ["it runs with an ideal pair and says so", "it runs on a pair from its table of predictions, says that it is a prediction, names the method and gives a warning level", "it stops, names the pair and lists the ways out", "it runs on the pair of the network of section 8"], correct: 1,
      feedback: `The default run reads "${PREDICTED.says.split(",")[0]}" and "${PREDICTED.warning}"  It stops, with exit code ${ESTER.stopped.exit}, only when the case forbids predictions; an ideal pair is used only when the case authorizes it by name.`,
      hint: "Read the second of the five runs.", hintStep: 9 },
  ];
}
export const NETWORKS_QUIZ: readonly QuizQuestion[] = networksQuiz();
