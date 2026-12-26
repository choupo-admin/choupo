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
  modelFittingLesson -- the text of the chapter `model-fitting` (BACKLOG
  C1081): how one table of numbers is fitted to every kind of measurement.

  THE READER is an engineer who knows what an activity coefficient is and has
  never fitted a model of this size.  Each section holds one idea and says it
  in its first sentence in everyday words; the example by hand comes before
  the figure; the word backpropagation comes after the reader has done it.

  Numbers come from modelFittingFacts.ts (recorded runs, measured rows and the
  recorder's declared arithmetic).  tests/modelFitting.test.ts holds the words
  to the table.  The results of a real fit have places kept (SLOTS in the
  facts) and nothing is said of them here.
\*---------------------------------------------------------------------------*/

import {
  BASE, BOXES, CLIMB, DIP, FOUR, HAND, LIQUID, MIXED_ERRORS, PATHS, POINTS, SALTS, SCAN, SECOND_IN_SCATTER, SECOND_WORST, SLOPE_DOWN, SOLID, SOLID_STEP, TEN_UP, TURN, WATER_DENSITY,
  bestOf, f, fallTo60, fitAt, freedom, mixedAt, saltOf, sg, square, stepOf,
} from "./modelFittingFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const FITTING_TITLE = "One table, many measurements";

const K0 = freedom("K0"), K1 = freedom("K1"), K2 = freedom("K2"), K3 = freedom("K3"), ONE = freedom("one");
const ION = SALTS.ion.errors, FIRST = stepOf(PATHS.balanced.rows, 1);
const KBr = square("KBr"), KI = square("KI"), RbBr = square("RbBr"), CsI = square("CsI"), CsAc = square("Cs acetate"), KAc = square("K acetate");
const MANY = fitAt(6000, false), EVEN = fitAt(6000, true);
const G = WATER_DENSITY.general.map((v) => f(v!, 0));
/** Celsius of a recorded temperature, for the text. */
const C = (T: number): string => f(T - 273.15, 0);

export const FITTING_OPENING = "A crystallizer throws salt out of water by adding alcohol.  The model that sizes it is a formula with a table of numbers.  Nobody measured those numbers.  They were chosen so that the formula agrees with measurements.  "
  + "Chosen how, from which measurements, and how far can each be trusted where nothing was measured?";

export const FITTING_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A formula with a table of numbers",
    body: "A physical model is a recipe with the amounts left blank.  The laws of physics give the recipe: which ingredients, in which order.  The amounts are {@model-parameter|parameters}, numbers that no law gives.  They stand in a table beside the formula, and they are found from measurements.\n\n"
      + "The smallest example has two liquids and two numbers.  How the two kinds of molecule get on with each other is written as one energy.  That energy changes a little with temperature, so it takes two numbers: \\(u_0\\), its value at 300 K, and \\(u_t\\), what it gains for each kelvin of warming.\n\n"
      + "The energy goes into one function, the excess Gibbs energy, an {@excess-property|excess property}.  Everything else is read from that function.  Its slope with composition is the {@activity-coefficient|activity coefficient}, \\(\\gamma_1\\): how strongly a molecule wants to leave the liquid.  Its slope with temperature is the heat of mixing, \\(h^\\mathrm{E}\\): "
      + "the heat to supply when the two liquids are poured together and kept at one temperature.  From the activity coefficient follow the pressure at which the liquid boils and the amount of a solid that it dissolves.\n\n"
      + `Example 1 does this with a pencil.  One value of the energy gives four answers for four instruments: an activity coefficient of ${f(FOUR[0]!.gamma, 3)}, a heat of ${f(FOUR[0]!.heat, 0)} J/mol, a boiling pressure of ${f(FOUR[0]!.P, 1)} kPa and a solubility of ${f(FOUR[0]!.x, 3)}.  The figure shows it as a drawing: one box in the middle, and four instruments that all ask the same box.\n\n`
      + `Real models are the same thing with more blanks.  For table salt in water, the engine holds a published set for the {@uniquac|extended UNIQUAC} formula.  Its table has ${BOXES.count} numbers for this salt: two sizes for each ion, and four energies with a slope each.\n\n`
      + "No instrument shows an energy between two molecules.  Instruments show a pressure, a heat, a mass of crystals.  The numbers of the table are found backward, from what the instruments show.  The rest of the chapter is about that way back.",
    formula: String.raw`\begin{aligned} A &= \frac{u_0 + u_t\,(T - T_0)}{T} & \frac{g^\mathrm{E}}{RT} &= A\,x_1 x_2 \\[4pt] \ln\gamma_1 &= A\,x_2^2 & h^\mathrm{E} &= R\,(u_0 - u_t T_0)\,x_1 x_2 \end{aligned}`,
    where: [
      { sym: "A", means: "Strength of the interaction at the temperature of interest; zero for an ideal liquid.", unit: "-" },
      { sym: "u_0", means: "First number of the table: the energy at 300 K, divided by the gas constant.", unit: "K" },
      { sym: "u_t", means: "Second number of the table: what the energy gains per kelvin.", unit: "K/K" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "T_0", means: "Reference temperature of the table, 300 K.", unit: "K" },
      { sym: "g^\\mathrm{E}", means: "Excess Gibbs energy of the liquid mixture.", unit: "J/mol" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "x_1, x_2", means: "Mole fractions of the two liquids; they add up to one.", unit: "-" },
      { sym: "\\gamma_1", means: "Activity coefficient of the first liquid.", unit: "-" },
      { sym: "h^\\mathrm{E}", means: "Heat of mixing at constant temperature; positive when heat has to be supplied.", unit: "J/mol" },
    ],
    derivation: [
      { step: "Write the function with the energy spelled out.  Only the first term changes with temperature.", eq: String.raw`\frac{g^\mathrm{E}}{RT} = \left(\frac{u_0 - u_t T_0}{T} + u_t\right) x_1 x_2` },
      { step: "The heat is the slope with temperature, times \\(-RT^2\\).", eq: String.raw`h^\mathrm{E} = -RT^2\,\frac{\partial\,(g^\mathrm{E}/RT)}{\partial T}` },
      { step: "The two powers of \\(T\\) cancel, and the heat does not depend on temperature.", eq: String.raw`h^\mathrm{E} = R\,(u_0 - u_t T_0)\,x_1 x_2` },
    ],
    leadsTo: { tool: "excess-properties", toolLabel: "Excess properties", stepTitle: "The slope with temperature gives the heat of mixing",
      body: "That chapter takes the slopes one by one on a real mixture and says why each of them is what it is." },
  },
  {
    n: 2,
    title: "One table must serve every measurement",
    defines: [{ id: "family-of-measurements", name: "Family of measurements", terms: ["family of measurements", "families of measurements"] }],
    body: "Turn one screw of a machine and every part fixed to it moves.  A number of the table is such a screw.  It sits inside one function, and everything read from that function moves with it.\n\n"
      + "The engine can show this on a real brine.  Take table salt in water, on the published set.  The run compares the set with measured values of five kinds: the activity coefficient of the salt and the {@osmotic-coefficient|osmotic coefficient} at 25 °C, the same two at 100 °C, and the heat of dilution at 25 °C.  "
      + "The osmotic coefficient tells how far the salt lowers the {@vapour-pressure|vapor pressure} of the water.  The heat of dilution is what a calorimeter shows when more water is poured in.  In this chapter all the measurements of one kind at one temperature are called a family of measurements.\n\n"
      + "Now one number of the set is changed by hand: the energy between a sodium ion and a chloride ion.  The other eleven stay as they are.  Nothing is fitted here.  A person picks a value and the engine evaluates the formula.\n\n"
      + `Raise the energy by 10 K, from ${f(SCAN.base.u0, 1)} to ${f(TEN_UP.u0, 1)}.  That is less than one per cent.  Every family moves.  At 25 °C the mean error of the activity coefficient goes from ${f(BASE.gamma25, 2)} to ${f(TEN_UP.gamma25, 2)} %, and that of the heat from ${f(BASE.heat25, 0)} to ${f(TEN_UP.heat25, 0)} J/mol.  `
      + `The solid moves too.  In the engine's set for salt and its crystals, the same 10 K change the amount of salt that water can hold at ${C(SOLID.Tcold)} °C from ${f(SOLID.rows[1]!.cold, 2)} to ${f(SOLID.rows[2]!.cold, 2)} mol per kilogram of water, ${f(Math.abs(SOLID_STEP.up), 1)} % less.  The number that sets a vapor pressure also sets the yield of a crystallizer.\n\n`
      + `Then turn the other screw, the slope with temperature.  At 25 °C the activity coefficient and the osmotic coefficient do not move at all.  The slope is multiplied by the distance to 25 °C, and that distance is zero.  But the heat at 25 °C goes from ${f(BASE.heat25, 0)} to ${f(SLOPE_DOWN.heat25, 0)} J/mol for one unit of slope, and the activity coefficient at 100 °C from ${f(BASE.gamma100, 1)} to ${f(SLOPE_DOWN.gamma100, 1)} %.  `
      + "Measurements at one temperature, however many and however good, cannot find the slope.  A heat can.\n\n"
      + `Move the control and look for the lowest point of each curve.  They do not lie at the same place.  Of the recorded values, the activity coefficient at 25 °C is served best by ${f(bestOf("u0", "gamma25"), 0)}, the osmotic coefficient at 25 °C by ${f(bestOf("u0", "phi25"), 0)}, and the osmotic coefficient at 100 °C by ${f(bestOf("u0", "phi100"), 0)}.  A table that serves all of them is a compromise.`,
    note: "In the engine: each run is a copy of a shipped case in which the set declares itself a variation of the published one.  Without that declaration the run stops.  Whether the measured values were used to make the published set is not known here, and the run says so.",
    leadsTo: { tool: "two-electrolyte-rulers", toolLabel: "Which model to choose", stepTitle: "Why is a set never mixed with another?",
      body: "The numbers of one set were chosen together, each to suit the others.  That section shows what goes wrong when one is replaced by a number from another set." },
  },
  {
    n: 3,
    title: "Sending each error back to the table",
    body: "When the formula misses a measurement, the miss must be shared out among the numbers that caused it.\n\n"
      + `Go back to the liquid of two numbers.  It now has ${HAND.length} measurements: three activity coefficients at ${LIQUID.T0} K, three at ${LIQUID.T1} K, and two heats of mixing.  They are synthetic, made for this page from a liquid whose energy bends a little with temperature.  The search starts from an empty table, both numbers zero, which is the ideal liquid.  Every measurement is missed.\n\n`
      + "To keep the arithmetic short, two new letters stand for the two numbers: \\(p = u_0/T_0\\) and \\(q = u_t\\).  Then \\(A\\) is \\(p\\) at 300 K.  At 330 K it is \\((p + 0.1\\,q)/1.1\\).  The heat goes with \\(p - q\\).\n\n"
      + "Now ask each measurement two questions.  If \\(p\\) rises a little, how much does the value of the formula change for you?  And if \\(q\\) rises?\n\n"
      + `A cold activity coefficient, at 300 K and \\(x_1 = 0.2\\), answers ${f(HAND[0]!.dp, 2)} for \\(p\\) and zero for \\(q\\).  A warm one answers ${f(HAND[3]!.dp, 2)} and ${f(HAND[3]!.dq, 3)}: it feels \\(q\\) ten times less than \\(p\\).  A heat answers ${f(HAND[6]!.dp, 0)} K and ${f(HAND[6]!.dq, 0)} K: it feels both equally, with opposite signs.\n\n`
      + "These answers are the routes back.  The error of a measurement, times its answer for \\(p\\), times how much the measurement counts, is the message that it sends to \\(p\\).  The same with the other answer is its message to \\(q\\).  Add up the messages that reach each number and move the number a small step against the sum.  Then start again.  Example 5 does all eight rows.\n\n"
      + "You have just used the chain rule: error to property, property to \\(A\\), \\(A\\) to the table.  Followed backward through a formula like this, from the errors to the numbers, it is called {@backpropagation|backpropagation}.  That is all it is.  With a million numbers in the table the rule is the same.\n\n"
      + `One thing in the example is worth a second look.  At the end \\(q\\) will be ${f(EVEN.q, 2)}, yet the first step sends it to ${f(FIRST.q, 3)}, the wrong way.  The first steps serve the largest errors, and \\(q\\) turns back only after step ${TURN.step}.  A number in the middle of a fit means nothing yet.`,
    formula: String.raw`\frac{\partial L}{\partial p} = \sum_k 2\,w_k\,e_k\,\frac{\partial y_k}{\partial p} \qquad p_\mathrm{new} = p - \eta\,\frac{\partial L}{\partial p}`,
    where: [
      { sym: "L", means: "The loss: the sum of the squared errors, each times its weight.", unit: "-" },
      { sym: "p", means: "First number of the table in short form, \\(u_0/T_0\\).", unit: "-" },
      { sym: "k", means: "Counts the measurements." },
      { sym: "w_k", means: "Weight: how much measurement k counts.  Section 4 says how it is chosen.", unit: "1 over the square of the unit of y" },
      { sym: "e_k", means: "Error: the value of the formula minus the measured value.", unit: "that of y" },
      { sym: "y_k", means: "Value of the formula for measurement k: a logarithm of an activity coefficient, or a heat divided by the gas constant.", unit: "- or K" },
      { sym: "p_\\mathrm{new}", means: "The number after the step.", unit: "-" },
      { sym: "\\eta", means: "Learning rate: the number that sets the length of the step.", unit: "-" },
      { sym: "q", means: "Second number of the table, \\(u_t\\); its two equations read the same with q in place of p.", unit: "K/K" },
    ],
    note: "In the engine: the fitters find each of these slopes by trial.  They move one number a little, evaluate the model again and divide the change by the move.  They fit pairs of molecules, and salts one at a time.  The engine has no fitter for extended UNIQUAC, so the runs of section 2 are evaluations and nothing else.",
    leadsTo: { tool: "networks-in-thermodynamics", toolLabel: "Networks inside thermodynamics", stepTitle: "One step of training, by hand",
      body: "That section does the same step with one number and one measurement, and draws the bowl that the search walks down." },
  },
  {
    n: 4,
    title: "Unlike things in one sum: a scale and a balance",
    defines: [{ id: "family-balance", name: "Balance between families", terms: ["balance between the families", "balance between families"] }],
    body: "You cannot add three meters to five kilograms, and you cannot add an error in joules to an error in a logarithm.  Two things must be settled before the errors go into one sum.\n\n"
      + `The first is a scale.  For each {@family-of-measurements|family} say what counts as one unit wrong.  Here it is ${LIQUID.scaleLn} in the logarithm of an activity coefficient, about one per cent, and ${LIQUID.scaleHeat} J/mol in a heat.  Divide each error by the scale of its family.  What is left is a pure number, and one means the same everywhere: wrong by one scale.\n\n`
      + "The second is a balance.  Suppose thousands of laboratories measured the activity coefficient and one measured the heat.  In a plain sum the crowd decides, and the lone heat is not heard.  So the sum of each family is divided by its number of points.  This is the balance between the families: every family then speaks with one voice.\n\n"
      + "The first drawing shows what is at stake.  Every point of the plane is a table, a pair of values \\(p\\) and \\(q\\).  Each family draws a line of the tables that satisfy it: the cold activities one, the warm activities another, the heats a third.  The three lines do not meet in one point.  The small triangle between them is the disagreement.  The fit can only choose where in it to stand.\n\n"
      + `Use the control.  Without the balance, raise the activity points from 6 to 6000.  The fitted table walks away from the line of the heats until they are ${f(MANY.heat, 0)} J/mol wrong, ${f(MANY.heat / LIQUID.scaleHeat, 0)} times their scale.  And the activities look better than ever.  Anyone who reads only their error would call this the best fit of all.  `
      + `With the balance the table stays where it is, whatever the count: the heats are within ${f(EVEN.heat, 1)} J/mol and the activities within ${f(EVEN.act, 3)}, both inside their scales.\n\n`
      + `The second drawing follows the search step by step, with 600 activity points and no balance.  The error of the heats falls to ${f(DIP.heat, 0)} scales in ${DIP.step} steps, then climbs back to ${f(CLIMB.heat, 0)}, while the total goes on falling.  A total that falls can hide a family that is being ruined.  Watch every family, not the sum.\n\n`
      + `Even with the balance, the activities stay ${f(EVEN.act, 3)} off and no longer search removes it.  The liquid bends and the formula is a straight line.  No choice of weights repairs a formula that is too stiff.\n\n`
      + "The balance is a choice, not a law.  Another choice gives another table, so it has to be written down with the result.",
    formula: String.raw`L = \sum_f \frac{1}{N_f} \sum_{k \in f} \left(\frac{e_k}{s_f}\right)^2`,
    where: [
      { sym: "L", means: "The loss that the search makes small.", unit: "-" },
      { sym: "f", means: "Counts the families: here activity coefficients and heats." },
      { sym: "N_f", means: "Number of measurements in the family.", unit: "-" },
      { sym: "k", means: "Counts the measurements inside a family." },
      { sym: "e_k", means: "Error of measurement k, formula minus measured.", unit: "that of the family" },
      { sym: "s_f", means: "Scale of the family: what counts as one unit wrong.", unit: "that of the family" },
    ],
    leadsTo: { tool: "least-squares", toolLabel: "Least squares", stepTitle: "Weighting and the error model",
      body: "That section gives a weight its exact meaning, for the case in which the scatter of each measurement is known." },
  },
  {
    n: 5,
    title: "A number for each pair, or a short list for each species",
    defines: [{ id: "species-list", name: "List of numbers of a species", terms: ["list of numbers for each species", "vector of a species"] }],
    body: "A table with one number for each pair has an empty box wherever nobody made the measurement.\n\n"
      + "There is another way to fill a table.  Give each species a short list of numbers of its own, and a rule that makes the pair from the two lists.  A list of numbers for each species is called a vector in mathematics.  Five positive ions and five negative ions make 25 pairs, but only ten lists.  And a pair that nobody measured gets a value, because both its ions have a list from their other pairs.\n\n"
      + "Try it with measured values.  The table of Example 7 holds the {@mean-ionic-activity-coefficient|mean ionic activity coefficients} of 25 salts at 25 °C, all at a {@molality|molality} of 1, that is, 1 mol per kilogram of water.  To keep it simple, the box here holds the measured activity coefficient itself and not an energy of a model.  What carries over to a real model is only the form: a pair built from two lists.\n\n"
      + "Start with the shortest list, one number per ion.  The pair is the product of the two.  Then any corner of a square follows from the other three corners: multiply the two neighbors and divide by the far corner.  "
      + `Potassium bromide from sodium chloride, potassium chloride and sodium bromide comes out ${sg(KBr.error, 1)} % off.  Potassium iodide: ${sg(KI.error, 1)} %.  Rubidium bromide: ${sg(RbBr.error, 1)} %.  For a value that nobody would have to measure, that is good.\n\n`
      + `Now ask for salts further away.  Cesium iodide from the lithium corner is ${sg(CsI.error, 0)} % off, potassium acetate ${sg(KAc.error, 0)} %, cesium acetate ${sg(CsAc.error, 0)} %.\n\n`
      + "The second drawing shows why.  From lithium to cesium the values fall for chloride, bromide, iodide and nitrate.  For acetate they rise.  With one number per ion, lithium is either high or low for every partner.  It cannot be high for one and low for another.\n\n"
      + "A second number for each ion can do it.  The two second numbers are multiplied and added to the logarithm.  The product is positive for one partner and negative for the other, and the order turns round.  More products can be added in the same way.  Each one costs numbers, and section 7 asks what they are worth.",
    formula: String.raw`\ln\gamma_\mathrm{MX} = \mu + a_\mathrm{M} + b_\mathrm{X} + \sum_k c_{\mathrm{M}k}\, d_{\mathrm{X}k}`,
    where: [
      { sym: "\\gamma_\\mathrm{MX}", means: "Mean ionic activity coefficient of the salt of cation M and anion X, molality scale.", unit: "-" },
      { sym: "\\gamma_\\mathrm{KBr}, \\gamma_\\mathrm{KCl}, \\gamma_\\mathrm{NaBr}, \\gamma_\\mathrm{NaCl}", means: "The same for the four salts of one square, in the derivation.", unit: "-" },
      { sym: "\\mu", means: "One number common to all salts.", unit: "-" },
      { sym: "a_\\mathrm{M}", means: "First number of the cation.", unit: "-" },
      { sym: "b_\\mathrm{X}", means: "First number of the anion.", unit: "-" },
      { sym: "k", means: "Counts the products: none, one, two or three." },
      { sym: "c_{\\mathrm{M}k}", means: "Further numbers of the cation.", unit: "-" },
      { sym: "d_{\\mathrm{X}k}", means: "Further numbers of the anion.", unit: "-" },
    ],
    derivation: [
      { step: "Without products, write the logarithm for the three known corners and the unknown one.  Everything cancels but the unknown one.", eq: String.raw`\ln\gamma_\mathrm{KBr} = \ln\gamma_\mathrm{KCl} + \ln\gamma_\mathrm{NaBr} - \ln\gamma_\mathrm{NaCl}` },
      { step: "A sum of logarithms is a product.", eq: String.raw`\gamma_\mathrm{KBr} = \frac{\gamma_\mathrm{KCl}\,\gamma_\mathrm{NaBr}}{\gamma_\mathrm{NaCl}}` },
    ],
    leadsTo: { tool: "electrolyte-property-ledger", toolLabel: "Property ledger of a brine", stepTitle: "Where the numbers of the model come from",
      body: "In the published sets each energy belongs to a pair, and a new salt cannot be put together from its ions.  That section says so for the set of section 2." },
  },
  {
    n: 6,
    title: "The third step: a small network, and when it is needed",
    body: "A list of numbers exists only for a species that somebody measured.\n\n"
      + `Take all five acetates out of the table before the fit.  The five positive ions still have their lists, from the other salts.  Acetate has none.  The best that can be done is to treat it as an average negative ion, and the errors run from ${sg(ION[0]!, 0)} % for lithium acetate to ${sg(ION[4]!, 0)} % for cesium acetate.  Lists fill a hole in a table.  They do not make a column that was never there.\n\n`
      + "For a species never seen, the list has to be worked out from what is known about it anyway: its charge, its size, the atoms it is made of.  Something must turn those facts into the numbers of the list, and nobody knows the formula.  This is the place for a small {@neural-network|neural network}: facts about the species go in, its list comes out.  The pair is still built from two lists, and the physics stays as it was.\n\n"
      + "There is a second place.  Section 4 left an error that no table could remove, because the energy was a straight line in temperature and the liquid bends.  A small network can bend.  It will also bend where there are no measurements, so it has to be watched there.\n\n"
      + "So there are three steps of freedom.  First, a number for each pair.  Second, a list for each species.  Third, a network that makes the list.  Each step can do more than the one before, and each has more ways to go wrong.\n\n"
      + "The rule for climbing is short.  A step is kept only if it makes the error smaller on measurements that the fit has never seen.  Section 7 shows how that is asked.  The third step is described here and not run.",
    leadsTo: { tool: "networks-in-thermodynamics", toolLabel: "Networks inside thermodynamics", stepTitle: "A molecule as numbers",
      body: "That section shows how a molecule is turned into numbers that a network can take in." },
  },
  {
    n: 7,
    title: "The honest test, written before the fit",
    defines: [{ id: "sealed-test", name: "Sealed test", terms: ["sealed test"] }],
    body: "A good mark proves nothing if the student had seen the questions.  A fit has seen its own measurements.  Only its error on others counts, and there are degrees of never having seen.\n\n"
      + `The first degree is a point of the same table.  The engine fits ${POINTS.numbers} numbers to table salt in water at 25 °C and leaves out ${POINTS.nHeld} of ${POINTS.nSeen + POINTS.nHeld} points.  The error is ${f(POINTS.seenGamma, 2)} % on the points it saw and ${f(POINTS.heldGamma, 2)} % on the ones left out.  It looks perfect and shows little.  Each point left out lies between two that were seen, from the same source.  The run itself says that this is no validation.\n\n`
      + `The second degree is another source.  The same fit against a second evaluation of the same salt agrees to about 0.1 % or better at four of five concentrations.  At ${f(SECOND_WORST.m, 0)} mol/kg it is ${f(Math.abs(SECOND_WORST.error), 1)} % off.  The two sources differ there by about ${f(SECOND_IN_SCATTER, 0)} times the scatter that the first one states for itself, and no point left out of the first could have shown it.\n\n`
      + `The third degree is a whole salt.  Hide one of the 25, fit the other 24, ask for the hidden one, and repeat for each.  With one product term, half the salts come out within ${f(K1.heldMedian, 1)} % and the worst, ${saltOf(K1.worst)}, is ${f(K1.heldMax, 0)} % off.\n\n`
      + `The fourth degree is a whole ion.  It is the acetate column of section 6: up to ${f(Math.abs(ION[4]!), 0)} %.  Say which degree was used, or the error means nothing.\n\n`
      + `The third degree also tells how many numbers to use.  When the fit sees all 25 salts, its error always falls with more numbers: ${f(ONE.seenMean, 0)}, ${f(K0.seenMean, 1)}, ${f(K1.seenMean, 1)}, ${f(K2.seenMean, 1)}, ${f(K3.seenMean, 1)} %.  The error on the hidden salt falls and then rises: in the middle of the list, ${f(ONE.heldMedian, 0)}, ${f(K0.heldMedian, 1)}, ${f(K1.heldMedian, 1)}, ${f(K2.heldMedian, 1)}, ${f(K3.heldMedian, 1)} %.  `
      + "The two part company after 16 numbers.  From there on the new numbers learn the seen salts by heart.  This is {@overfitting|overfitting}.\n\n"
      + `It gets worse than a large error.  With 21 numbers, ${K2.loose} of the 25 hidden salts are left without a stable value, and with 24 numbers all of them are.  The rule used on this page: a value is not stable when it can be doubled or halved and the other 24 salts are still matched within ${f(100 * SALTS.stable, 0)} %.  The fit can then say anything there, and it will not warn you.\n\n`
      + "A sealed test is one that is written before the fit and opened once.  The last box of this section gives it in five lines.\n\n"
      + "Why only once?  Every look at the hidden answers while choosing the model turns them, a little, into answers that were seen.  It has happened on this page: the 25 salts were used to choose 16 numbers.  An honest error for that choice needs salts outside the 25, and Problem 5 has four of them.",
    formula: String.raw`\varepsilon_\mathrm{MX} = \frac{\hat\gamma_\mathrm{MX}}{\gamma_\mathrm{MX}} - 1`,
    where: [
      { sym: "\\varepsilon_\\mathrm{MX}", means: "Error on the hidden salt, printed in per cent.", unit: "-" },
      { sym: "\\hat\\gamma_\\mathrm{MX}", means: "Its activity coefficient from the fit of the 24 other salts.", unit: "-" },
      { sym: "\\gamma_\\mathrm{MX}", means: "Its measured activity coefficient.", unit: "-" },
    ],
    leadsTo: { tool: "sentence-to-decision", toolLabel: "From a sentence to a decision", stepTitle: "Held-out error",
      body: "That section judges one fitted pair of molecules on data it never saw, and turns the result into a decision." },
  },
  {
    n: 8,
    title: "The hardest target: salt, water, alcohol, a crystal and temperature",
    body: "An {@antisolvent|antisolvent} crystallizer asks one table for everything at once.  Alcohol is poured into a brine, and salt falls out.  To size the vessel, the model must know the ions in water, the ions in the mixture, the water with the alcohol, the crystal, and how all of it moves with temperature.\n\n"
      + `Begin with what the alcohol does to the ions.  At about 0.2 mol/kg the measured activity coefficient of table salt is ${f(mixedAt(0).gamma, 3)} in water and ${f(mixedAt(60).gamma, 3)} in a liquid with 60 % of ethanol by mass, ${f(fallTo60("gamma"), 0)} % lower.  Alcohol weakens the electric force between charges less than water does.  So the ions hold each other more tightly, and they are ready to leave as a crystal at a lower concentration.\n\n`
      + `How much of this is electricity?  The {@debye-huckel-limiting-law|Debye-Hückel} term counts the long-range pull between charges, with one coefficient that belongs to the solvent.  With the coefficient of each mixture the term falls by ${f(fallTo60("own"), 0)} %, close to the measured fall.  With the coefficient of water it does not fall at all.  `
      + "A model whose electric term is blind to the alcohol would push all of this into its table.  The numbers for the short-range forces would be asked to imitate electricity, and they would fail at the next concentration.\n\n"
      + `The engine has a model for salt in a mixed solvent, another one than extended UNIQUAC.  Against these measurements its mean error is between ${f(Math.min(...MIXED_ERRORS), 1)} and ${f(Math.max(...MIXED_ERRORS), 1)} %, depending on the alcohol, and it is largest from 80 % of ethanol up.  The published sets of extended UNIQUAC in the engine know water and ions only.  With a second solvent the run stops and says so.\n\n`
      + "The last figure is a map for whoever plans the measurements.  Each row is a part of the table and each column a kind of measurement.  A dot means that the measurement moves that part.  No column fills all rows, and no row hangs on one column alone.  Leave columns out, and sooner or later a number of the table is fixed by nothing.  That is why the measurements are fitted together, with a scale and a {@family-balance|balance between the families}, and judged by a {@sealed-test|sealed test}.\n\n"
      + `Some fluids should stay outside such a table.  Water and steam are metered by the ton, and they have an equation of their own that follows its measurements far more closely.  At 25 °C it gives liquid water ${f(WATER_DENSITY.reference, 0)} kg/m³, where three general {@equation-of-state|equations of state} give ${G[0]}, ${G[1]} and ${G[2]}.  The refrigerants and the working pairs of absorption machines are in the same position.  `
      + "The general table begins where these equations end, and a case should say which of the two it used.",
    formula: String.raw`\ln\gamma^\mathrm{el} = -A_\phi\left[\frac{\sqrt{m}}{1 + b\sqrt{m}} + \frac{2}{b}\ln\left(1 + b\sqrt{m}\right)\right]`,
    where: [
      { sym: "\\gamma^\\mathrm{el}", means: "Part of the mean ionic activity coefficient that comes from the electric term, for a salt of two single charges.", unit: "-" },
      { sym: "A_\\phi", means: "Debye-Hückel coefficient of the solvent; larger when the solvent weakens electric forces less.", unit: "kg0.5/mol0.5" },
      { sym: "m", means: "Molality of the salt, per kilogram of the mixed solvent.", unit: "mol/kg" },
      { sym: "b", means: "A constant of the model, 1.2.", unit: "kg0.5/mol0.5" },
    ],
    leadsTo: { tool: "crystallization", toolLabel: "Crystallization", stepTitle: "Yield and mass balance: cooling, evaporation, antisolvent",
      body: "That section takes the solubility in the mixture as given and works out how many kilograms of crystals the alcohol brings down." },
  },
];

export const FITTING_LIMITS: readonly LessonLimit[] = [
  { id: "miniatures", title: "Two miniatures",
    body: "The liquid of sections 1, 3 and 4 has two numbers and synthetic measurements.  The table of sections 5 to 7 has 25 measured salts at one concentration and one temperature.  They show the method.  They say nothing about how accurate a real model is." },
  { id: "one-screw", title: "One number moved, the others kept",
    body: "In section 2 one energy moves and eleven stay.  A fit moves all of them, and the error of one can hide behind the error of another." },
  { id: "disagreement", title: "A disagreement that was built in",
    body: "The synthetic liquid was made to bend, so that a straight line could not follow it.  The disagreement on measured values is the one of section 2." },
  { id: "second-source", title: "Two sources that are not strangers",
    body: "Both sources of section 7 are evaluations, and part of the older literature is behind both.  The values of the second are calculated from its own equation." },
  { id: "map", title: "A map read from equations",
    body: "The dots of the last figure were set from the equations: a dot stands where the property contains that part of the table.  They are not the result of a fit." },
  { id: "network", title: "The third step was not run",
    body: "Section 6 says where a small network enters.  This chapter runs none, and it shows no result of a fit of a whole parameter set." },
];

export function fittingQuiz(): QuizQuestion[] {
  return [
    { id: "fitting-slope", steps: [2], origins: ["engine"],
      q: "The energy between sodium and chloride keeps its value at 25 °C, and only its slope with temperature is changed. What moves at 25 °C?",
      options: ["everything, because all properties come from one function", "nothing, because the slope counts for nothing at 25 °C", "the heat of dilution only", "the activity coefficient only"], correct: 2,
      feedback: `The activity coefficient and the osmotic coefficient stay at ${f(BASE.gamma25, 2)} and ${f(BASE.phi25, 2)} %.  The error of the heat goes from ${f(BASE.heat25, 0)} to ${f(SLOPE_DOWN.heat25, 0)} J/mol.  A heat is itself a slope with temperature, so it feels the slope even where the energy does not change.`,
      hint: "Switch the control to the slope and look for the level lines.", hintStep: 2 },
    { id: "fitting-solubility", steps: [2], origins: ["engine"],
      q: "A plant only needs the solubility of table salt. Why not tune the sodium-chloride energy until the solubility is exact, and stop there?",
      options: ["because the solubility does not depend on that energy", "because the same energy also sets the vapor pressure and the heat, and they would move", "because an energy cannot be negative", "because the engine cannot read a changed number"], correct: 1,
      feedback: `Ten kelvin move the solubility from ${f(SOLID.rows[1]!.cold, 2)} to ${f(SOLID.rows[2]!.cold, 2)} mol/kg.  In the set for brines the same step moves the error of the activity coefficient from ${f(BASE.gamma25, 2)} to ${f(TEN_UP.gamma25, 2)} %.  The crystallizer also has an energy balance and a vapor, and they read the same table.`,
      hint: "Count how many properties are read from one function.", hintStep: 1 },
    { id: "fitting-routes", steps: [3], origins: ["page"],
      q: "In the step done by hand, which measurements send their error to the second number, the slope q?",
      options: ["all eight, in equal parts", "the heats strongly, the warm activities weakly, the cold ones not at all", "only the cold activities, because their errors are largest", "only the warm activities, because the slope acts on temperature"], correct: 1,
      feedback: "At 300 K the energy is its first number alone, so a cold activity knows nothing of q.  At 330 K q enters with one tenth of the weight of p.  A heat feels the two equally, with opposite signs.",
      hint: "Read the column of slopes with q in the table of Example 5.", hintStep: 3 },
    { id: "fitting-crowd", steps: [4], origins: ["page"],
      q: "Six thousand activity coefficients and two heats go into one sum, scaled but not balanced. What happens to the heats?",
      options: ["they are given up: far off, while the activities look better", "they improve, because more data always help", "nothing, because the scales already make them equal", "they decide the fit, because their numbers are larger"], correct: 0,
      feedback: `The heats end ${f(MANY.heat, 0)} J/mol off.  With six activity points the same sum leaves them ${f(fitAt(6, false).heat, 0)} J/mol off.  A scale makes one error comparable with another.  It does not stop thousands of them from outvoting two.`,
      hint: "Set the control to 6000 points and switch the balance off.", hintStep: 4 },
    { id: "fitting-order", steps: [5], origins: ["reference", "page"],
      q: `Cesium acetate, predicted from the chlorides of lithium and cesium and from lithium acetate, comes out ${f(Math.abs(CsAc.error), 0)} % too low. Why?`,
      options: ["the measured values are wrong", "cesium is too heavy for the method", "the product of two numbers can never be larger than one", "with one number per ion, the order of the cations must be the same for every anion"], correct: 3,
      feedback: "From lithium to cesium the chlorides fall and the acetates rise.  A single number per cation carries the falling order over to every anion.  A second number, multiplied by a second number of the anion, can turn the order round.",
      hint: "Follow the two lines, chloride and acetate, from left to right.", hintStep: 5 },
    { id: "fitting-interleaved", steps: [7], origins: ["engine"],
      q: "Every fourth point of a table is left out of a fit, and the error on those points is as small as on the others. What was shown?",
      options: ["that the model can be used for other salts", "that the measurements are right", "that the curve runs smoothly between the points of that table", "that the model can be used at other temperatures"], correct: 2,
      feedback: `Each point left out lies between two that were seen.  Against a second source the same fit was ${f(Math.abs(SECOND_WORST.error), 1)} % off at one concentration, and the points left out had given no sign of it.`,
      hint: "Ask where the points left out come from.", hintStep: 7 },
    { id: "fitting-by-heart", steps: [7], origins: ["reference", "page"],
      q: `A fit with ${K2.numbers} numbers matches 24 salts within ${f(K2.seenMean, 1)} % on average. What can be expected for a 25th?`,
      options: [`about ${f(K2.seenMean, 1)} %, as for the others`, "less, because the 25th salt was not in the way", "exactly zero, because numbers are left over", `worse than with ${K1.numbers} numbers, and for some salts no stable value at all`], correct: 3,
      feedback: `Half the hidden salts are more than ${f(K2.heldMedian, 1)} % off, against ${f(K1.heldMedian, 1)} % with ${K1.numbers} numbers.  For ${K2.loose} of the 25 the value can be doubled or halved without the fit noticing.  A small error on what was seen says nothing about what was not.`,
      hint: "Compare the two curves to the right of 16 numbers.", hintStep: 7 },
  ];
}
export const FITTING_QUIZ: readonly QuizQuestion[] = fittingQuiz();
