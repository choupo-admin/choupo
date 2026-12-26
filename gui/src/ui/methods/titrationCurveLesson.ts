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
  titrationCurveLesson -- the text of the chapter `titration-curve` (BACKLOG
  C629): how much reagent takes a water to a pH, read on three acid waters with
  the same equivalents.  The numbers come from titrationCurveFacts.ts (recorded
  runs and the hand routes beside them); tests/titrationCurve.test.ts holds the
  words (what is equal, what is larger, where a curve bends) to the table.
  The species fractions against pH are the chapter `bjerrum` and the plant's
  treatment train is `effluent-treatment`: both are linked, neither is redrawn.
\*---------------------------------------------------------------------------*/

import {
  C, HEAT, NAOH, NH3, PARKER, PUMP, RECORDS, UNIT, dosed, f, landsAt, perMole, rx, sci, solved, solvedAt, stageReach, target, weakAloneByHand,
} from "./titrationCurveFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const TITRATION_TITLE = "Titration and dosing: the reagent that takes a water to a pH";

export const TITRATION_OPENING = "An acid water of 18 t/h leaves a plant with 1 kmol/h of hydrochloric acid in it.  The permit of the site allows a discharge between pH 6 and pH 9.  A pump adds caustic soda of 4 % by mass, about one tonne per hour.  "
  + "How wide is the range of pump flow that keeps the water inside the permit?  And why is the same job easy when the acid is acetic?";

const pK = RECORDS.pKphosphoric, pKc = RECORDS.pKcitric, alone = weakAloneByHand();
const p3 = solvedAt("phosphoric", 3), half = solved("acetic", C / 2);

export const TITRATION_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Three waters, one dose",
    defines: [{ id: "titration-curve", name: "Titration curve", terms: ["titration curve", "titration curves"] }],
    body: "Three glasses hold the same number of acid protons.  The first holds hydrochloric acid, the second acetic acid, the third phosphoric acid.  The same number of spoonfuls of caustic soda empties all three.  A {@ph|pH} meter in each glass tells three different stories on the way.\n\n"
      + "The amount of base for full neutralization is a count of moles.  It does not ask how strong the acid is, because every proton is taken in the end.  The road of the pH toward that end is another matter: it is a property of the acid.  The plot of the pH against the reagent added is the titration curve of the water.\n\n"
      + "The three waters of this chapter hold 0.10 equivalents of acid in each kilogram of water.  An equivalent is one mole of protons that a base can take.  Hydrochloric and acetic acid give one for each mole, so their {@molality|molality} is 0.10 mol/kg.  Phosphoric acid gives three, so a third of that is enough.\n\n"
      + "The figure shows the three curves.  Look first at the right side.  Past 0.10 mol/kg the hydrochloric and the acetic curve are one line, the line of the caustic in excess.  The phosphoric curve is already up there, a little above, and the three run together toward the right edge.  Then look at the shaded band, the permit from pH 6 to pH 9.  The hydrochloric curve crosses it "
      + "almost vertically.  The acetic curve reaches it late and crosses it steeply.  The phosphoric curve enters it early and stays inside for a long stretch of dose.  The figure says nothing about time, mixing or the meter: each point is a water at rest, at equilibrium.",
    formula: String.raw`x_\mathrm{eq} = \nu\, C`,
    where: [
      { sym: "x_\\mathrm{eq}", means: "Caustic soda that neutralizes every proton of the acid.", unit: "mol/kg" },
      { sym: "\\nu", means: "Protons that one mole of the acid can give: 1 for hydrochloric and acetic acid, 3 for phosphoric acid.", unit: "-" },
      { sym: "C", means: "Molality of the acid: moles for each kilogram of water.", unit: "mol/kg" },
    ],
    leadsTo: { tool: "ionic-solutions", toolLabel: "Ionic solutions", stepTitle: "pH as an activity",
      body: "That section says what the pH on the vertical axis measures: an activity of the hydrogen ion, not its amount." },
  },
  {
    n: 2,
    title: "A strong acid: every tenfold costs one pH unit",
    defines: [{ id: "equivalence-point", name: "Equivalence point", terms: ["equivalence point", "equivalence points"] }],
    body: `Hydrochloric acid in water is all ions.  Each mole of caustic soda removes one mole of its protons and leaves a mole of salt: ${rx("molecules")}, or with the ions alone, ${rx("ions")}.  The pH therefore follows the acid that is left, and it follows its logarithm.\n\n`
      + "Here is the consequence.  Removing nine tenths of the acid raises the pH by one unit.  The next unit takes nine tenths of what is left, which is 9 % of the dose.  The third takes 0.9 %.  Each unit costs ten times less reagent than the one before.\n\n"
      + "The equivalence point is the dose at which the base added equals the acid that was present.  For a strong acid with a strong base the water is then a solution of salt, close to neutral.  One step further the same law runs on the base in excess.\n\n"
      + "The figure plots the pH against the acid left, on a {@logarithmic-scale|logarithmic axis}.  The points of the engine lie on a straight line: one unit of pH for each factor of ten.  The dashed line beside them is the ideal estimate, the logarithm of the molality alone.  The two lines keep a constant distance.  Most of it is the "
      + "{@activity-coefficient|activity coefficient} of the hydrogen ion in a salt solution of this strength.  A small part is an ion pair that the record of the bench keeps for hydrochloric acid.  Example 2 rebuilds both by hand.\n\n"
      + "One caution.  The pH at the equivalence point is 7 only for a strong acid with a strong base, and only at 25 °C.  In warmer water it is lower.",
    formula: String.raw`\mathrm{pH} = -\log_{10}\left[\gamma\,\left(C - x\right)\right] \qquad x < C`,
    where: [
      { sym: "\\mathrm{pH}", means: "Negative decimal logarithm of the activity of the hydrogen ion.", unit: "-" },
      { sym: "\\gamma", means: "Activity coefficient of an ion of charge one in the water.", unit: "-" },
      { sym: "C", means: "Molality of the acid before any base.", unit: "mol/kg" },
      { sym: "x", means: "Caustic soda added, for each kilogram of water.", unit: "mol/kg" },
    ],
  },
  {
    n: 3,
    title: "A weak acid holds the pH",
    body: `Acetic acid in water is mostly molecules.  In the water of this chapter only ${f(100 * alone.m / C, 1)} % of it is ionized before any base arrives.  The caustic soda then takes protons, and the acid hands them over as they are asked for: ${rx("acetic")}.  Each proton removed is replaced from the stock of molecules.  `
      + "While both forms are present, the molecule and the ion, the pH hardly moves.  Such a water is called buffered.\n\n"
      + "The law is short.  The pH sits above or below a fixed value according to the ratio of the two forms.  That value is the pK of the acid, shifted a little by the salt that is already in the water.  Half-way to the equivalence point the two forms are equal, and the pH is that shifted pK.\n\n"
      + "The figure marks three points on the acetic curve: the start, the half-way point and the equivalence point.  Under the curve a strip shows the molecules and the ions of the same runs.  One falls along a straight line while the other rises.  Between one tenth and nine tenths of the dose the pH moves less than two units.\n\n"
      + `The end is the surprise.  At the equivalence point the water is basic, not neutral.  All the acid is acetate now, and acetate takes a few protons back from water: ${rx("acetate")}.  So neutral and equivalent are two different points, and the pH passes 7 a little before the full dose.`,
    derivation: [
      { step: "Molecules and ions of the acid are at equilibrium.  The activity of the molecule is taken as its molality.", eq: String.raw`K = \frac{a_\mathrm{H}\; \gamma\, m_\mathrm{A}}{m_\mathrm{HA}}` },
      { step: "The decimal logarithm of both sides, with the pH as the logarithm of the hydrogen-ion activity.", eq: String.raw`\mathrm{pH} = \mathrm{p}K + \log_{10}\gamma + \log_{10}\frac{m_\mathrm{A}}{m_\mathrm{HA}}` },
    ],
    formula: String.raw`\begin{aligned} \mathrm{pH} &= \mathrm{p}K' + \log_{10}\frac{m_\mathrm{A}}{m_\mathrm{HA}} \\ \mathrm{p}K' &= \mathrm{p}K + \log_{10}\gamma \end{aligned}`,
    where: [
      { sym: "K", means: "Ionization constant of the acid.", unit: "mol/kg" },
      { sym: "a_\\mathrm{H}", means: "Activity of the hydrogen ion.", unit: "-" },
      { sym: "m_\\mathrm{A}", means: "Molality of the ion of the acid, here acetate.", unit: "mol/kg" },
      { sym: "m_\\mathrm{HA}", means: "Molality of the molecules of the acid.", unit: "mol/kg" },
      { sym: "\\mathrm{p}K", means: "Negative decimal logarithm of the ionization constant, from the record of the acid.", unit: "-" },
      { sym: "\\mathrm{p}K'", means: "The pK that the acid shows in the salt solution it stands in.", unit: "-" },
    ],
    leadsTo: { tool: "bjerrum", toolLabel: "Carbonate speciation against pH (Bjerrum)", stepTitle: "Distribution fractions and the crossings",
      body: "That section draws the fractions of the forms of an acid against the pH, and shows that two forms are equal where the pH meets the shifted pK." },
  },
  {
    n: 4,
    title: "Several protons: steps or a ramp",
    body: `Phosphoric acid holds three protons, and they are not equal.  The first leaves easily, the second is weak, and the third is so weak that it competes with water itself.  Each has its own pK: ${f(pK[0]!, 2)}, ${f(pK[1]!, 2)} and ${f(pK[2]!, 2)}.  The three steps are ${rx("phosphoric1")}, then ${rx("phosphoric2")}, then ${rx("phosphoric3")}.\n\n`
      + `Protons whose pK lie five units apart leave one at a time.  The curve is then a staircase, with a flat tread around each pK and a jump at each whole mole of base for a mole of acid.  Protons whose pK lie close together leave together, and the stairs melt into a ramp.  Citric acid is the example: its three pK are ${f(pKc[0]!, 2)}, ${f(pKc[1]!, 2)} and ${f(pKc[2]!, 2)}.\n\n`
      + `The figure draws both acids against the moles of caustic soda for each mole of acid.  Phosphoric acid shows two jumps, at one and at two, and the tread between them lies at pH 7.  Where is the third jump?  At three moles for a mole the pH is already ${f(p3.pH, 1)}.  Up there the water itself holds the pH, and the last proton leaves without a mark.  `
      + "Citric acid climbs along one ramp and jumps once, at three.\n\n"
      + "A rule follows, with its condition: one jump for each proton, when the pK are well apart and lie between about 3 and 11.",
    formula: String.raw`r = \frac{x}{C} \qquad \mathrm{pH}\left(r = n - \tfrac{1}{2}\right) \approx \mathrm{p}K_n'`,
    where: [
      { sym: "r", means: "Caustic soda added for each mole of acid.", unit: "mol/mol" },
      { sym: "n", means: "Number of the proton: 1, 2 or 3.", unit: "-" },
      { sym: "\\mathrm{p}K_n'", means: "The pK of proton n as it shows in the salt solution.", unit: "-" },
    ],
  },
  {
    n: 5,
    title: "The slope: reagent for one tenth of a pH unit",
    defines: [{ id: "buffer-capacity", name: "Buffer capacity", terms: ["buffer capacity", "buffer capacities"] }],
    body: "How hard is a target to hit?  One number answers: the reagent that one unit of pH costs at that point.  It is the slope of the titration curve read sideways, and it is called the buffer capacity of the water.  A large buffer capacity means a patient water, in which an error of dose moves the pH little.  A small one means a nervous water.\n\n"
      + "Water alone has a buffer capacity.  At low pH it holds free hydrogen ions and at high pH free hydroxide ions, and both must be met before the pH moves.  These are the two wings of the figure.  At pH 7 both are at their lowest.  A weak acid adds a hill centered on its pK, a little higher than half the molality of the acid.\n\n"
      + "The figure plots the buffer capacity of the three waters on a logarithmic axis.  The hydrochloric water has the wings and nothing between them: a valley five powers of ten deep, with its floor at pH 7.  The acetic water adds a hill near pH 4.7, far below the permit.  The phosphoric water adds a hill near pH 6.9, inside the permit.  "
      + "The control moves a target over the recorded values and gives, for each water, the dose, the cost of the last tenth of a unit and the buffer capacity.\n\n"
      + "The rule is to aim where the buffer capacity is large.  Its price follows at once: a buffer is paid in reagent, every hour.",
    formula: String.raw`\begin{aligned} \beta &= \frac{\mathrm{d}x}{\mathrm{d}\,\mathrm{pH}} \\ &\approx 2.303\left[m_\mathrm{H} + m_\mathrm{OH} + \sum_i C_i\,\alpha_i\left(1 - \alpha_i\right)\right] \end{aligned}`,
    where: [
      { sym: "\\beta", means: "Buffer capacity: caustic soda that raises the pH by one unit, counted on the slope at that point.", unit: "mol/kg" },
      { sym: "m_\\mathrm{H}", means: "Molality of the free hydrogen ion.", unit: "mol/kg" },
      { sym: "m_\\mathrm{OH}", means: "Molality of the free hydroxide ion.", unit: "mol/kg" },
      { sym: "C_i", means: "Molality of the weak acid i, both forms together.", unit: "mol/kg" },
      { sym: "\\alpha_i", means: "Part of the weak acid i that is ionized at that pH.", unit: "-" },
    ],
    note: "In the engine: no buffer capacity is printed.  Each value drawn is the difference of two solved doses whose targets lie 0.2 pH units apart, and the cost of a tenth is the difference of two neighbors.",
  },
  {
    n: 6,
    title: "What the slope does to a dose",
    body: `A pump never delivers exactly what is asked.  Suppose it repeats within ${f(100 * PUMP, 0)} %.  What happens to the pH?  For a small error the answer is a division: the error of dose over the buffer capacity.  On the hydrochloric water the division gives an absurd number, because a tenth of a pH unit at pH 7 holds less than a millionth of the dose.  `
      + "The water does not stop at the edge of the valley.  It falls or climbs until the wings have taken up the error.\n\n"
      + "The first figure shows where each water lands when the dose for pH 7 is wrong by a known part, from one tenth too little to one tenth too much.  The phosphoric curve is nearly flat.  The acetic curve is flat on the low side and steep on the high side, because its hill lies below 7.  The hydrochloric curve is a step: a dose one part in ten thousand too small "
      + "already leaves the permit, and one part in a thousand leaves it on either side.  The control picks a water and an error, and the landing point is marked on the titration curve beside it.\n\n"
      + `The cure is old: split the job into stages.  A stage whose dose is known within ${f(100 * PUMP, 0)} % can remove at most ${f(100 * (1 - PUMP), 0)} % of the acid it receives, which is ${f(stageReach(PUMP), 0)} units of pH.  So a water near pH 1 goes to 3, then to 5, then to 7, in three tanks.  The first tank takes almost all the reagent.  The last one takes almost none, through a small pump.  The second figure draws the three tanks with the band in which each lands.\n\n`
      + `Two things are assumed, and both matter.  The ${f(100 * PUMP, 0)} % of the pump is a declared figure, not a measured one.  And each stage is assumed to know what it receives.  A feed whose acid swings by 1 % does the same harm as a pump that is 1 % off, so the first tank must also be large enough to average the feed.  Nothing here moves in time: both figures are static sensitivities.`,
    formula: String.raw`\Delta\mathrm{pH} \approx \frac{\Delta x}{\beta} \qquad \Delta\mathrm{pH}_\mathrm{stage} \le \log_{10}\frac{1}{p}`,
    where: [
      { sym: "\\Delta\\mathrm{pH}", means: "Distance of the pH reached from the target.", unit: "-" },
      { sym: "\\Delta x", means: "Error of the dose.", unit: "mol/kg" },
      { sym: "\\Delta\\mathrm{pH}_\\mathrm{stage}", means: "Units of pH that one stage may cross on a water with no buffer.", unit: "-" },
      { sym: "p", means: "Part by which the dose of a stage may be wrong: 0.01 for 1 %.", unit: "-" },
    ],
    leadsTo: { tool: "loop-instruments", toolLabel: "Loop instruments", stepTitle: "A line is worse than a tank",
      body: "That section shows what the delay of a pipe does to a control loop: the half of the difficulty that moves in time." },
  },
  {
    n: 7,
    title: "The inverse problem: the pH is given, the dose is asked",
    body: "So far the dose was given and the pH followed.  A designer asks the opposite: the pH is given, how much reagent?  One way is to search the titration curve for the dose.  Near the target that curve is a cliff, and a search on a cliff is slow and fragile.\n\n"
      + "The engine asks another question.  Fix the pH at the target.  Every equilibrium is then settled, and each species has its molality: this is a {@speciation|speciation} at a given pH.  Now add up the charges.  A real water carries no net charge ({@electroneutrality|electroneutrality}), but this imagined one does.  It lacks exactly the charge that the reagent must bring.  "
      + "Add sodium on paper: each mole brings one positive charge, so the charge still lacking falls along a straight line.  Where the line crosses zero, the water is neutral at the target pH.  That crossing is the dose.\n\n"
      + "The figure puts the two pictures one above the other for the acetic water.  Above is the pH against the dose: a slope, then a cliff.  Below is the charge against the dose at three targets: three parallel straight lines.  The line for pH 8 is as straight as the line for the half-way point, although the curve above it is nearly vertical there.\n\n"
      + "The slope of the line is the number of equivalents that one mole of reagent supplies.  For caustic soda it is almost exactly one.  For a weak reagent it is the part of each mole that ionizes at the target, and it can be far below one.  The run prints that slope.",
    formula: String.raw`\begin{aligned} Q(x) &= \sum_i z_i\, m_i\left(\mathrm{pH}^*, x\right) \\ Q\left(x^*\right) &= 0 \qquad x^* = -\frac{Q(0)}{e} \end{aligned}`,
    where: [
      { sym: "Q", means: "Net charge of the species at the target pH, for each kilogram of water.", unit: "eq/kg" },
      { sym: "z_i", means: "Charge number of species i.", unit: "-" },
      { sym: "m_i", means: "Molality of species i when the pH is held at the target and x of reagent is present.", unit: "mol/kg" },
      { sym: "\\mathrm{pH}^*", means: "Target pH.", unit: "-" },
      { sym: "x^*", means: "The dose: reagent at which the net charge is zero.", unit: "mol/kg" },
      { sym: "e", means: "Equivalents of charge that one mole of reagent supplies at the target, averaged over the dose.", unit: "eq/mol" },
    ],
    note: "In the engine: the bench operation is `speciate` with a target `pH` and a block `titrant { Na 1; }`.  It finds the root of the charge, then solves the pH of the dosed water once more and prints the {@residual|residual}, the distance to the target, as `pH_residual`.  The key `chargeNet_before` is the charge at zero dose and `eq_per_mol` is the slope.",
  },
  {
    n: 8,
    title: "The heat",
    body: `Neutralization warms the water.  By how much?  With a strong acid and a strong base only one thing happens: a hydrogen ion and a hydroxide ion make a molecule of water.  The heat belongs to that reaction alone, about ${f(HEAT.listed.water, 0)} kJ for each mole of water formed, whoever brought the ions.\n\n`
      + "A weak partner adds a step.  Its molecule must first let go of its proton, or take one, and that step has its own heat.  The heats of the steps add up to the heat of the whole, because enthalpy does not depend on the path.  For acetic acid the step is small and gives a little heat away.  Acetic acid with caustic soda therefore releases slightly more than the strong pair, not less.\n\n"
      + `The partner that releases clearly less is the weak base.  With ammonia the proton goes to the ammonia molecule and no water is formed: ${rx("ammonia")}.  Ammonia binds the proton less firmly than hydroxide does, by about ${f(HEAT.listed.water - HEAT.listed.ammonium, 0)} kJ/mol.\n\n`
      + "The first panel of the figure shows a bar for each of three pairs, with the sum of the steps marked on it and a line at the calorimetric value for the strong pair.  The second panel shows the warming of an insulated mixer against the salt made.  It is a straight line.  A waste water with a few hundredths of a mole of salt in each kilogram warms by a fraction of a kelvin, "
      + "and a concentrated dose by several kelvin.",
    formula: String.raw`q = -\left(\Delta H_\mathrm{a} + \Delta H_\mathrm{b}\right) \qquad \Delta T = \frac{q\; m_\mathrm{s}}{c_p}`,
    where: [
      { sym: "q", means: "Heat released for each mole of acid neutralized.", unit: "kJ/mol" },
      { sym: "\\Delta H_\\mathrm{a}", means: "Enthalpy change when the acid gives up its proton; zero for a strong acid, which is ions already.", unit: "kJ/mol" },
      { sym: "\\Delta H_\\mathrm{b}", means: "Enthalpy change when the base takes the proton.", unit: "kJ/mol" },
      { sym: "\\Delta T", means: "Warming of an insulated mixer.", unit: "K" },
      { sym: "m_\\mathrm{s}", means: "Salt made, for each kilogram of water in the mixture.", unit: "mol/kg" },
      { sym: "c_p", means: "Heat capacity of the mixture, for each kilogram of its water.", unit: "kJ/(kg K)" },
    ],
    note: "In the engine: the heat of each reaction in the water is the derivative with temperature of the {@equilibrium-constant|equilibrium constant} that the run solves with, and the run lists these heats.  The enthalpy of the liquid carries their sum, so a mixer returns the heat of neutralization with no term added by hand.",
  },
  {
    n: 9,
    title: "A real doser: the reagent is a stream, and it may be weak",
    body: "On a plant the answer is not a number of moles.  It is a flow of solution with its own water and its own temperature, a limit of the pump, and balances that must close.  The dosing unit of the engine takes the inlet stream, the composition of the reagent solution and the target pH.  It returns the flow, the outlet stream and its temperature.\n\n"
      + "Does a dilute reagent need more moles, because it brings water?  Hardly.  The moles are set by the acid.  The strength of the solution sets the flow of the pump, in inverse proportion.\n\n"
      + "The choice of the reagent matters far more.  The first panel follows the pH of one acid water against the moles of reagent for each mole of acid, for caustic soda and for ammonia.  Up to pH 7 the two curves are one.  Then the caustic curve shoots up, while the ammonia curve bends over and creeps toward the pK of ammonium.  A weak base cannot overshoot far: "
      + "past the equivalence point each new mole stays mostly a molecule.  The second panel shows the reason for three weak reagents: the equivalents that one mole supplies at each target.\n\n"
      + `The same idea works from the other side.  A caustic water is brought down with carbon dioxide in place of a strong acid.  The gas first makes bicarbonate, ${rx("gas1")}, which sits inside the permit, and more of it makes only a weak acid.  Sodium carbonate against an acid water is the mirror image.  One mole takes two protons at low pH, ${rx("carbonate2")}, and one near pH 8, ${rx("carbonate1")}.\n\n`
      + "A weak reagent is limited by its own pK.  Ammonia reaches pH 9 at a price and pH 11 only in absurd amounts.  And a real tank is open: carbon dioxide leaves as gas, which the closed liquid of these runs keeps dissolved.",
    formula: String.raw`\dot m = \frac{\dot n\, M}{w} \qquad \dot n = -\frac{\dot Q(0)}{e}`,
    where: [
      { sym: "\\dot m", means: "Flow of reagent solution.", unit: "kg/h" },
      { sym: "\\dot n", means: "Flow of the reagent itself.", unit: "kmol/h" },
      { sym: "M", means: "Molar mass of the reagent.", unit: "kg/kmol" },
      { sym: "w", means: "Mass fraction of the reagent in its solution.", unit: "kg/kg" },
      { sym: "\\dot Q(0)", means: "Charge that the inlet stream lacks at the target pH, before any reagent.", unit: "keq/h" },
    ],
    note: "In the engine: the unit is `reagentDoser`.  It needs a declared limit, `maximumDose`, and stops with a message when the target lies on the wrong side of the inlet or beyond that limit; the message names the pH that was reached.  The pH is the activity of the free hydrogen ion.  A glass electrode reads on a slightly different scale, and the report of the unit says so.",
    leadsTo: { tool: "effluent-treatment", toolLabel: "Liquid effluents", stepTitle: "Neutralization: one mole for each mole",
      body: "That section places the neutralization among the steps that take a waste water to its limit." },
  },
];

const same = UNIT.sameWater;
export const TITRATION_LIMITS: readonly LessonLimit[] = [
  { id: "no-measurement", title: "Held to no measured titration",
    body: `Every curve is a run of the engine with the Davies activity model.  None is compared with a measured titration.  One number is held to a measurement: the heat of the strong pair, ${f(perMole(HEAT.strong), 2)} kJ/mol in the run against ${f(PARKER, 2)} kJ/mol in the calorimetric tables of Parker (1965), ${f(100 * (perMole(HEAT.strong) / PARKER - 1), 2)} % above.  `
      + "The constants are those of the records, which cite their sources." },
  { id: "static", title: "Nothing moves in time",
    body: `Mixing time, the lag of a probe, a valve and a controller are outside the chapter.  "Hard to control" means a static sensitivity here: the pH reached when a dose is wrong by a known part.  The ${f(100 * PUMP, 0)} % of the pump is a declared figure.  Each stage is assumed to measure what it receives.` },
  { id: "two-homes", title: "Curves from the bench, plant waters from the unit",
    body: `The curves of sections 1 to 7 are runs of the bench operation, and the flows and heats are runs of flowsheet units.  The two do not hold the same records.  The bench keeps an ion pair for hydrochloric acid, ${f(100 * same.paired / same.molality, 1)} % of the acid in the feed of the opening question, and the flowsheet package keeps none.  `
      + `That one water reads pH ${f(same.bench, 3)} on the bench and ${f(same.unit, 3)} in the flowsheet.  The chapter therefore takes each water from one of the two and never from both.` },
  { id: "bench", title: "The bench dose brings no water and no heat",
    body: "On the bench a dose is a number of moles for each kilogram of water at 25 °C.  The reagent brings no water and the water does not warm.  The unit counts both, which is why its doses differ from the bench in the fourth digit." },
  { id: "flowsheet-acids", title: "Which acids reach a flowsheet",
    body: "Phosphoric and citric acid are species of the bench only, and the flowsheet packages of the chapter hold hydrochloric acid with caustic soda or acetic acid with ammonia, never hydrochloric acid with ammonia.  The sections on the unit therefore use hydrochloric and acetic acid." },
  { id: "davies", title: "Dilute waters",
    body: `The Davies formula is trusted to an {@ionic-strength|ionic strength} of about 0.5 mol/kg.  The strongest water of the chapter reaches ${f(Math.max(...[p3.I, solvedAt("phosphoric", 4.5).I]), 2)} mol/kg.  Neat caustic soda of 10 % or more lies far outside it, so the pH that a report prints for the reagent stream itself carries no weight.` },
  { id: "closed", title: "A closed liquid",
    body: "Carbon dioxide stays dissolved in every run with carbonate.  An open tank loses it to the air, which raises the pH again and saves reagent on the acid side." },
];

export function titrationQuiz(): QuizQuestion[] {
  const a7 = target("acetic", 7), h = target("hcl", 7), p = target("phosphoric", 7), n8 = dosed(NH3, 8), eqPoint = solved("acetic", C);
  return [
    { id: "titration-same-moles", steps: [1], origins: ["engine"],
      q: "Three waters hold the same equivalents of hydrochloric, acetic and phosphoric acid. Which one needs the most caustic soda for full neutralization?",
      options: ["the phosphoric one, because it has three protons", "the hydrochloric one, because it is the strongest", "none: all three need the same moles", "the acetic one, because it resists longest"], correct: 2,
      feedback: "Every proton is taken in the end, whether the acid gave it easily or not.  The three protons of phosphoric acid are already counted in its equivalents: a third of the moles is enough.",
      hint: "Count protons, not acids.", hintStep: 1 },
    { id: "titration-half-way", steps: [3], origins: ["engine", "page"],
      q: "Half of the acetic acid of a water has been neutralized. What is the pH close to?",
      options: ["7, because the water is half neutral", "half of the pH at the start", "the pK of the acid, a little lowered by the salt", "the pH of the equivalence point less one"], correct: 2,
      feedback: `With equal amounts of molecule and ion the ratio is one and its logarithm zero.  The run gives ${f(half.pH, 2)}, against a pK of ${f(RECORDS.pKacetic, 2)} in the record: the difference is the activity coefficient of the acetate ion.`,
      hint: "Put a ratio of one in the law of the section.", hintStep: 3 },
    { id: "titration-equivalence", steps: [3], origins: ["engine"],
      q: "Acetic acid has received exactly its equivalent of caustic soda. What is the water?",
      options: [`basic, pH ${f(eqPoint.pH, 1)} here`, "neutral, pH 7", "still acid, because the acid is weak", "neutral only if it is stirred"], correct: 0,
      feedback: `The water now holds sodium acetate, and acetate takes protons from water: ${rx("acetate")}.  A neutral equivalence point belongs to a strong acid with a strong base.`,
      hint: "Ask what the acetate ion does in water.", hintStep: 3 },
    { id: "titration-tenth", steps: [5], origins: ["engine"],
      q: `From pH 6.9 to pH 7.0 the hydrochloric water takes ${sci(h.tenth!)} mol/kg of caustic soda and the phosphoric water ${sci(p.tenth!)}. Why so much more?`,
      options: ["phosphoric acid is more concentrated", "phosphoric acid is the stronger acid", "its second proton has a pK near 7", "its salt is less soluble"], correct: 2,
      feedback: `Near a pK both forms are present, and the acid gives protons as fast as the base takes them.  The phosphoric water holds a third of the moles, and its strong first proton is long gone at pH 7.  The acetic water takes ${sci(a7.tenth!)}: its pK lies more than two units below.`,
      hint: "Find the hill of each water in the figure of the slope.", hintStep: 5 },
    { id: "titration-one-step", steps: [6], origins: ["engine", "assumption"],
      q: `A pump that repeats within ${f(100 * PUMP, 0)} % doses the hydrochloric water to pH 7 in one step. Where does the water land?`,
      options: ["within a hundredth of a pH unit of 7", `anywhere between about pH ${f(landsAt("hcl", -PUMP), 0)} and pH ${f(landsAt("hcl", PUMP), 0)}`, "always on the acid side", "between pH 6 and pH 8"], correct: 1,
      feedback: `One percent too little leaves a hundredth of the acid, two units above the start of the logarithm: pH ${f(landsAt("hcl", -PUMP), 2)}.  One percent too much leaves as much free base: pH ${f(landsAt("hcl", PUMP), 2)}.  A hundredth of a unit is what the phosphoric water does.`,
      hint: "The error has two signs.", hintStep: 6 },
    { id: "titration-root", steps: [7], origins: ["engine"],
      q: "On what quantity does the engine search when it finds the dose for a target pH?",
      options: ["the pH itself, against the dose", "a table of pK values", "the temperature of the water", "the charge that the water lacks at the target pH, a straight line in the dose"], correct: 3,
      feedback: "The pH against the dose is a cliff near the target.  The charge at a fixed pH falls along a line whose slope is the equivalents that a mole supplies, and it already contains every equilibrium.",
      hint: "Compare the two pictures of the figure, one above the other.", hintStep: 7 },
    { id: "titration-ammonia", steps: [9], origins: ["engine"],
      q: "Ammonia replaces caustic soda for a target of pH 8 on a dilute acetic water. What changes?",
      options: ["nothing: one mole for each mole of acid", "pH 8 cannot be reached", `about ${f(100 * (n8.perMole / dosed(NAOH, 8).perMole - 1), 0)} % more moles are needed, and an excess overshoots far less`, "half the moles are enough"], correct: 2,
      feedback: `At pH 8 only ${f(100 * n8.eq, 0)} % of each mole of ammonia holds a proton, so ${f(n8.perMole, 2)} moles are needed for each mole of acid.  The target is within reach, because the pK of ammonium is ${f(RECORDS.pKammonium, 2)}.`,
      hint: "Read the equivalents that one mole supplies at pH 8.", hintStep: 9 },
  ];
}
export const TITRATION_QUIZ: readonly QuizQuestion[] = titrationQuiz();
