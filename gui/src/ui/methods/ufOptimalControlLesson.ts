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
  ufOptimalControlLesson -- the text of the chapter `uf-optimal-control`
  (BACKLOG C1009): measure, fit, optimize, validate.  The numbers come from
  ufOptimalControlFacts.ts; tests/ufOptimalControl.test.ts holds the words (what
  is least, what is flat, which design is worse) to the table.  The gel law and
  the derivation of the best switch for a wash that comes last are in the chapter
  `uf-virtual-lab`: linked, with their results used here and not derived again.
\*---------------------------------------------------------------------------*/

import {
  AFTERNOON, AREA_RUN, CG, FIRST, FITS, GEL_OVER_E, GRID, K, LAST_BY_HAND, MASS, MODELS, RIG, TASK, areaFor, f, front, k, law, least, minutes, recipe, regret, within,
} from "./ufOptimalControlFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const UFOC_TITLE = "When to turn the wash water on: an ultrafiltration from the bench to the plant";

export const UFOC_OPENING = `A vessel holds ${k(TASK.V0)} L of water with ${f(TASK.C0, 0)} g/L of a polymer and ${f(TASK.salt0 / 1000, 0)} g/L of common salt.  A membrane lets the water and the salt through and keeps the polymer.  The customer wants the polymer in ${f(MASS / TASK.final, 0)} L, with almost no salt.  `
  + "At some moment the valve of the wash water must be opened.  Open it at once, half-way or at the end?  There is a small bench, one afternoon, and a plant that waits for the answer.";

const A = FITS.A, B = FITS.B, low = least("thenConc"), lowLast = least("last"), atE = recipe("thenConc", GEL_OVER_E), weak = law(0.4), nine = within(9);
const pct = (v: number, d = 0): string => f(100 * v, d);

export const UFOC_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "One batch, two moves and one choice",
    body: "Think of a pot of soup that is too thin and too salty.  Liquid can be taken out through a cloth that keeps the vegetables.  Clean water can also be poured in while the same amount leaves, and that carries the salt away.  Both moves need the cloth, and the cloth is slow.\n\n"
      + "The batch works in the same way.  In the first move, permeate leaves and nothing comes in.  The volume falls and the polymer gets stronger.  The salt crosses with the water, so its concentration stays where it was.  In the second move, clean water comes in as fast as permeate leaves.  The volume and the polymer stay, and the salt falls.\n\n"
      + "The amount of washing is counted in {@diavolume|diavolumes}: the wash water used, divided by the volume that is washed.  Each diavolume leaves the same fraction of the salt behind, 1/e or 37 %.  The number of diavolumes is fixed by the task.  The liters are not: a small volume needs little water.\n\n"
      + `The figure shows three routes to the same product.  Washing the full vessel first takes ${f(FIRST.t, 0)} hours and nearly ${k(FIRST.water, 1)} L of water.  The two others take less than ten hours and less than ${k(200)} L.  The figure does not yet say why the route in the middle is the fastest.`,
    formula: String.raw`V = \frac{m}{C}, \qquad N = \ln\frac{c_{s,0}}{c_{s,f}}, \qquad W = N\,V`,
    where: [
      { sym: "V", means: "Volume of liquid in the vessel.", unit: "L" },
      { sym: "m", means: "Mass of polymer in the vessel.  It does not change, because the membrane keeps all of it.", unit: "g" },
      { sym: "C", means: "Concentration of the polymer in the vessel.", unit: "g/L" },
      { sym: "N", means: "Number of diavolumes of washing, for a salt that the membrane does not hold back." },
      { sym: "c_{s,0}", means: "Salt concentration before the wash.", unit: "g/L" },
      { sym: "c_{s,f}", means: "Salt concentration after the wash.", unit: "g/L" },
      { sym: "W", means: "Wash water used at constant volume.", unit: "L" },
    ],
    leadsTo: { tool: "batch-membrane", toolLabel: "Batch filtration", stepTitle: "Concentration and constant-volume diafiltration",
      body: "That section writes the balances of the two moves and derives the decay of the salt." },
  },
  {
    n: 2,
    title: "What the bench measures",
    body: "The bench has a small piece of the plant's membrane, a pump and a valve.  The student sets a pressure and weighs the permeate of a few minutes.  The result, divided by the area and the time, is the {@flux|flux}.  The permeate goes back to the tank, so the concentration does not change during the measurement.\n\n"
      + "With pure water the flux doubles when the pressure doubles.  With polymer it does so only at first.  Then it stops growing, however far the valve is opened.  The polymer arrives at the membrane with the water, cannot pass, and piles up in a thin {@boundary-layer|film} at the surface.  More pressure only makes the pile thicker.\n\n"
      + "The simplest model of this pile says that the concentration at the wall cannot rise above one value, the gel concentration.  Polymer diffuses back from the wall into the liquid, at a pace set by the {@mass-transfer-coefficient|mass-transfer coefficient} of the film.  In the {@steady-state|steady state} the two flows of polymer are equal, and the flux depends on the logarithm of the concentration in the tank.\n\n"
      + "The figure shows the four liquids.  Each polymer solution follows the water line and leaves it at its own pressure.  The model turns sharply there.  A real curve bends.",
    formula: String.raw`J_v = \min\!\left(L_p\,\Delta p,\; k\,\ln\frac{c_g}{C}\right)`,
    where: [
      { sym: "J_v", means: "Permeate flux: volume through one square meter of membrane in one hour.", unit: "L/(m2 h)" },
      { sym: "L_p", means: "{@permeance|Permeance} of the membrane for water.", unit: "L/(m2 h bar)" },
      { sym: "\\Delta p", means: "Pressure across the membrane.", unit: "bar" },
      { sym: "k", means: "Mass-transfer coefficient of the film, written as a flux.", unit: "L/(m2 h)" },
      { sym: "c_g", means: "Gel concentration of the polymer at the wall.", unit: "g/L" },
      { sym: "C", means: "Concentration of the polymer in the tank.", unit: "g/L" },
    ],
    leadsTo: { tool: "uf-virtual-lab", toolLabel: "Ultrafiltration bench", stepTitle: "Flux, pressure and the plateau",
      body: "On that page the reader turns the valves of the bench and fills in the table of the session." },
  },
  {
    n: 3,
    title: "Two numbers from the readings, and how far to trust them",
    body: "Plot the plateau flux against the logarithm of the concentration, and the gel law is a straight line.  Its slope gives k.  The point where it meets zero flux gives the gel concentration.  Nobody measures at zero flux.  The line is drawn through the points and extended with a ruler, past the last reading.\n\n"
      + "A long extension magnifies every small error, as a door magnifies a small push at the hinge.  That is the whole story of this section.  A fit returns each number with a confidence interval: a range around the number that reflects the scatter of the readings.  A fair report always gives both.\n\n"
      + "Two sets of readings are compared.  Neither was measured.  They are synthetic: the engine computed the flux of a rig with known k and known gel concentration, and random noise was added.  That is useful here for one reason: we know the right answer.\n\n"
      + `The first set stops at ${f(A.cMax, 0)} g/L and has ${A.n} readings.  The second starts at ${f(B.cMin, 0)} g/L, reaches ${f(B.cMax, 0)} g/L and has ${B.n}.  Both lines pass well through their points.  The first gives a gel concentration of ${f(A.cg, 0)} ± ${f(A.cg_ci, 0)} g/L and the second ${f(B.cg, 0)} ± ${f(B.cg_ci, 0)} g/L.  The rig has ${f(CG, 0)}.  `
      + "In the figure, look at how far the green line runs from the shaded area to the red bar.  A good match with the points says nothing about that distance.",
    formula: String.raw`J_v = k\ln c_g - k\ln C, \qquad k = \frac{J_1 - J_2}{\ln(C_2/C_1)}, \qquad c_g = C_2\,e^{J_2/k}`,
    where: [
      { sym: "J_1", means: "Plateau flux at the lower of two concentrations.", unit: "L/(m2 h)" },
      { sym: "J_2", means: "Plateau flux at the higher one.", unit: "L/(m2 h)" },
      { sym: "C_1", means: "The lower concentration.", unit: "g/L" },
      { sym: "C_2", means: "The higher concentration.", unit: "g/L" },
      { sym: "e", means: "Euler's number, 2.718, the base of the natural logarithm." },
    ],
    leadsTo: { tool: "least-squares", toolLabel: "Least squares", stepTitle: "Covariance and confidence interval of a parameter",
      body: "That section builds the interval of a fitted number from the scatter of the points." },
  },
  {
    n: 4,
    title: "Water costs flux",
    body: "Wash early, and the vessel is still full.  The flux is high, but there are many liters to wash.  Wash late, and there are few liters, but the thick liquid hardly passes the membrane.  Somewhere between the two the wash is fastest.\n\n"
      + "The time of the wash is the water needed divided by the permeate flow.  The water needed falls as 1/C.  The flow is the area times the flux.  Put together, the wash time falls when the product of concentration and flux grows.  That product is a flow of polymer: how many grams of polymer are \"served\" by one square meter in one hour.\n\n"
      + "The gel law gives the summit of the product in one line: it is where the logarithm equals one, at the gel concentration divided by e.  There the flux equals k.  It can be read from the fit without any further calculation.\n\n"
      + `The figure shows the flux and the product along one concentration run.  At 5 bar and at 1 bar the summit is at ${f(law(5).best, 1)} g/L, exactly the gel concentration over e.  Choose 0.4 bar.  The flat stretch at the left is the membrane at its limit: the pressure, not the film, holds the flux.  `
      + `The product then grows until the film takes over, and the summit moves to ${f(weak.best, 1)} g/L.  The rule of the gel law needs a pressure that is high enough.`,
    formula: String.raw`t_\mathrm{DF} = \frac{N\,m}{A\,C\,J_v}, \qquad C_\mathrm{best} = \frac{c_g}{e}`,
    where: [
      { sym: "t_\\mathrm{DF}", means: "Time of the wash at constant volume.", unit: "h" },
      { sym: "A", means: "Membrane area.", unit: "m2" },
      { sym: "C_\\mathrm{best}", means: "Concentration at which one gram of polymer is washed fastest.", unit: "g/L" },
    ],
    note: "Below the knee pressure the summit sits where the two laws meet, at the concentration for which \\(k\\ln(c_g/C)\\) equals the permeance times the pressure.",
    leadsTo: { tool: "uf-virtual-lab", toolLabel: "Ultrafiltration bench", stepTitle: "Throughput and the concentration that minimizes the washing",
      body: "The derivative that places the summit is worked there, beside the parabola of the laboratory protocol." },
  },
  {
    n: 5,
    title: "The best moment to open the valve",
    defines: [{ id: "switch-concentration", name: "Switch concentration", terms: ["switch concentration"] }],
    body: "A batch does more than wash.  It also has to be concentrated, and that takes time too.  Does the best moment move when the whole batch is counted?  The answer depends on what the customer wants.\n\n"
      + `Suppose the product must reach ${f(TASK.final, 0)} g/L.  The batch climbs from ${f(TASK.C0, 0)} to the switch concentration, wash there, and climb the rest.  The climb is the same staircase in every plan: the wash only decides on which step it stops for a rest.  The hours of climbing add to the same sum, and only the wash changes.  So the best switch is the summit of the last section.\n\n`
      + "Suppose instead that the wash is the last step, and the customer takes whatever concentration comes out.  Now every step that is not climbed is time saved.  The best switch moves down.  A formula gives it from the number of diavolumes.\n\n"
      + `The figure shows ${GRID.thenConc.length} runs of each plan.  With the final climb the least time is ${f(low.t, 2)} h, in the row at ${f(low.at, 0)} g/L; the row at ${f(GEL_OVER_E, 1)} g/L needs the same time to less than a second.  With the wash last it is ${f(lowLast.t, 2)} h, in the row at ${f(lowLast.at, 0)} g/L, and the formula says ${f(LAST_BY_HAND, 1)}.  `
      + `The two answers are both right, for two different products.  Look also at how flat the valleys are.  Between ${f(85, 0)} and ${f(130, 0)} g/L the first plan loses less than 1 % of its time.`,
    formula: String.raw`t = \frac{m}{A}\left[\int_{C_0}^{C_F}\frac{dC}{C^2 J_v} + \frac{N}{C_D J_v(C_D)}\right], \qquad C^* = \begin{cases} c_g/e & C_F \text{ fixed} \\ c_g\,e^{-N/(N-1)} & C_F = C_D \end{cases}`,
    where: [
      { sym: "t", means: "Total time of the batch.", unit: "h" },
      { sym: "C_0", means: "Concentration of the polymer in the feed.", unit: "g/L" },
      { sym: "C_D", means: "Switch concentration: the wash begins there and stays there.", unit: "g/L" },
      { sym: "C_F", means: "Concentration of the polymer in the product.", unit: "g/L" },
      { sym: "C^*", means: "Switch concentration of the least total time.", unit: "g/L" },
      { sym: "d", means: "Differential: dC is a small step of concentration." },
    ],
    note: "Both results hold on the plateau of the gel law, for a feed below the switch and a product at or above it, and for N above one in the second case.",
    leadsTo: { tool: "uf-virtual-lab", toolLabel: "Ultrafiltration bench", stepTitle: "The concentration that minimizes the total time",
      body: "The formula for a wash that comes last is derived there line by line." },
  },
  {
    n: 6,
    title: "What a wrong model costs",
    body: "Nobody knows the true k and the true gel concentration of a plant.  What is known is the fit.  The recipe is written with the fit, and then the plant does what it does.  How much is lost?\n\n"
      + `Take the weaker set of synthetic readings, the one up to ${f(A.cMax, 0)} g/L.  Its switch is ${f(MODELS.A.at, 0)} g/L, where the rig wants ${f(GEL_OVER_E, 0)}.  Run on the rig, that recipe loses ${f(3600 * regret(MODELS.A.comes), 0)} seconds in ${f(MODELS.A.comes.t, 1)} hours.  The valley is flat, and a flat valley forgives.\n\n`
      + "The promise is another matter.  The time that the model announces depends on the fluxes themselves, and those are not flat.  Hold the gel concentration at either end of its interval and fit k again: both lines still pass near the points.  "
      + `The weaker set then announces anything from ${f(MODELS.A.promised[2]!.t, 1)} to ${f(MODELS.A.promised[0]!.t, 1)} hours.  The better set announces ${f(MODELS.B.promised[0]!.t, 2)} to ${f(MODELS.B.promised[2]!.t, 2)}.  A buyer of membrane area reads the promise, not the switch.\n\n`
      + `In the figure the two dots lie almost at the same place, both a little late.  A lucky center does not make a good set of readings: the length of the bar is what a report must show.  Notice also that the rig lies just outside the short bar.  The bar moves only the gel concentration; the interval of k would make it longer.\n\n`
      + "One assumption is hidden in every number of this section: the film of the plant is the film of the bench.  The coefficient k depends on how fast the liquid sweeps the membrane and on the shape of the channel.  Another module or another pump gives another k.",
    formula: String.raw`\Delta t = t_\mathrm{rig}(C_D) - \min_{C} t_\mathrm{rig}(C)`,
    where: [
      { sym: "\\Delta t", means: "Time lost on the rig because the switch came from a fitted model.", unit: "h" },
      { sym: "t_\\mathrm{rig}", means: "Total time of the batch on the rig that made the synthetic readings.", unit: "h" },
      { sym: "C_D", means: "Switch concentration taken from the fit.", unit: "g/L" },
      { sym: "C", means: "Any switch concentration of the grid of runs.", unit: "g/L" },
    ],
  },
  {
    n: 7,
    title: "Time is not the only thing to count",
    defines: [{ id: "pareto-front", name: "Pareto front", terms: ["Pareto front", "Pareto fronts"] }],
    body: "Wash water must be made pure, and afterwards it must be treated.  A later switch washes a smaller volume and uses less of it.  The batch then takes longer.  Which plan is better?  The runs cannot say, because the question is about what is worth more.\n\n"
      + "They can remove the bad plans.  If another plan is better in time and better in water, a plan is not worth discussing.  The plans that survive form the Pareto front.  Along the front, a gain in one count is paid by a loss in the other.\n\n"
      + `In the figure every switch below ${f(front("thenConc")[0]!.at, 0)} g/L is beaten.  From there on the choice is open.  With ${f(GEL_OVER_E, 1)} g/L the batch takes ${f(atE.t, 2)} h and ${f(atE.water, 0)} L.  With ${f(nine.at, 0)} g/L it takes ${f(nine.t, 2)} h and ${f(nine.water, 0)} L: ${minutes(nine.t - atE.t)} more, for ${pct(1 - nine.water / atE.water)} % less water.  At ${f(TASK.final, 0)} g/L the last liters are dear.\n\n`
      + `A limit on time turns the question into one of area.  Every flow of the batch is proportional to the area, so half of the time needs twice the membrane.  For ${f(TASK.budget, 0)} hours the best plan needs ${f(areaFor(atE.t, TASK.budget), 2)} m², where the rig has ${f(RIG.area, 2)}.  One more run with that area ends at ${f(AREA_RUN.t, 2)} h.  `
      + "The best switch does not move, because the area multiplies both terms of the total time.",
    formula: String.raw`A' = A\,\frac{t}{t'}`,
    where: [
      { sym: "A'", means: "Membrane area that finishes the batch in the time allowed.", unit: "m2" },
      { sym: "t'", means: "Time allowed.", unit: "h" },
      { sym: "A", means: "Area of the run already made.", unit: "m2" },
      { sym: "t", means: "Time of that run, with the same recipe.", unit: "h" },
    ],
    leadsTo: { tool: "uf-virtual-lab", toolLabel: "Ultrafiltration bench", stepTitle: "The plant: area, time and the washout curve",
      body: "The plant at the end of that chapter runs in the browser.  Its cost sheet takes the reader's own prices." },
  },
  {
    n: 8,
    title: "A day at the bench against the model",
    body: "A model that was fitted to a set of readings has already seen them.  It proves little by returning them.  The test is a run it has not seen: a whole batch, with a recipe written before the pump starts.\n\n"
      + `The bench can do it in an afternoon.  With ${f(AFTERNOON.V0, 0)} L at ${f(AFTERNOON.C0, 0)} g/L the bench membrane of ${AFTERNOON.area} m² reaches the switch in about two hours, and one diavolume of water takes less than one hour more.  The same membrane and the same pump work in the fit and in the test, so the film needs no assumption.\n\n`
      + "Write down what the model expects, then write beside it what is measured.  The numbers of this page belong to the conditions of this page.  With another feed, another pressure or another membrane they are others.  Fit the readings of the session and run its recipe in the engine.  Then judge the difference: is it larger than the scatter of the readings?  If it is, which part of the model is wrong?\n\n"
      + "Each measurement points to its own suspect.  The time to reach the switch tests the fluxes at low and middle concentrations.  The flux during the wash tests the gel law close to its summit.  It should be constant: if it falls while the concentration stays, the membrane is getting dirty, and the membrane of the model stays clean.  The salt after one diavolume tests whether the salt really passes freely.",
    formula: String.raw`\delta = \frac{y_\mathrm{measured} - y_\mathrm{model}}{y_\mathrm{model}}`,
    where: [
      { sym: "\\delta", means: "Relative difference between the measurement and the model." },
      { sym: "y_\\mathrm{measured}", means: "The measured value: a time, a flux, a volume or a salt concentration.", unit: "that of the quantity" },
      { sym: "y_\\mathrm{model}", means: "What the engine gave for the same quantity, with the conditions of the session, before the run.", unit: "that of the quantity" },
    ],
    leadsTo: { tool: "uf-virtual-lab", toolLabel: "Ultrafiltration bench", stepTitle: "The plant: area, time and the washout curve",
      body: "The plant of that page runs the engine for the volume, the concentrations and the area that are set there." },
  },
];

export const UFOC_LIMITS: readonly LessonLimit[] = [
  { id: "synthetic", title: "No measured run stands behind the page",
    body: `The readings of both sets are synthetic: fluxes of the engine with random noise of ${f(3, 0)} %.  No batch of the page was compared with a measured one.  The page shows how the four steps work and how large each effect is.  It does not show that the gel law describes another polymer.` },
  { id: "film-transfer", title: "The film goes from bench to plant by assumption",
    body: "The plant runs with the k of the bench.  Nothing here tests that.  It needs the same channel and the same speed along the membrane, or a measurement on the plant's module." },
  { id: "intervals", title: "The intervals do not enter the time by themselves",
    body: "The engine runs a batch with one k and one gel concentration and prints one time.  The ranges of section 6 come from extra runs at the two ends of the interval of the gel concentration.  They are not a confidence interval of the time." },
  { id: "low-pressure", title: "The rule needs pressure",
    body: `The gel concentration over e is the best concentration only while the film limits the flux there.  At 0.4 bar the best is ${f(weak.best, 0)} g/L on this rig.  The unit prints the largest product that the run met beside the gel concentration over e.  Compare the two before using the rule.` },
  { id: "gel-law", title: "One flux law",
    body: "The law leaves out fouling, the osmotic pressure and the change of viscosity with concentration.  At 200 g/L a polymer solution is thick, and the last climb of the batch is the part that a real rig may do worst.  The polymer is taken as fully retained and the salt as free to pass." },
  { id: "recipes", title: "Recipes with one wash at constant volume",
    body: "The page compares plans that wash at one concentration, with water in equal to permeate out, and one plan that washes first.  Published work treats recipes with a wash rate that changes in time.  They are outside this page." },
  { id: "cost", title: "No cost for each kilogram",
    body: "A cost needs the price of the membrane, of pure water and of an hour of work.  The records of the engine hold none of them, and the page does not invent them." },
];

export const UFOC_QUIZ: readonly QuizQuestion[] = [
  { id: "ufoc-liters", steps: [1], origins: ["page"],
    q: "The same salt target is reached by washing at 1000 L or at 50 L. What is equal in the two washes?",
    options: ["the liters of water", "the number of diavolumes", "the time", "the flux"], correct: 1,
    feedback: "The salt falls by the same factor for each volume of water that passes through the vessel.  The number of volumes is set by the task; the liters are that number times the volume.",
    hint: "Ask what N depends on.", hintStep: 1 },
  { id: "ufoc-valve", steps: [2], origins: ["engine"],
    q: "A 20 g/L solution is on its plateau. The pressure is raised from 3 to 6 bar. What happens to the flux?",
    options: ["it doubles", "it falls by half", "it grows by a third", "it stays the same in this model"], correct: 3,
    feedback: "On the plateau the film limits the flux.  More pressure adds polymer at the wall and no permeate.  A lower concentration or a faster sweep of liquid would help.",
    hint: "Look for the letter Δp in the second law.", hintStep: 2 },
  { id: "ufoc-design", steps: [3], origins: ["engine", "page"],
    q: "Two sets of readings fit the gel law equally well. Why can one give a much wider interval for the gel concentration?",
    options: ["its last concentration is far from the gel concentration", "its pressures were higher", "it was fitted by another person", "a good match always gives a narrow interval"], correct: 0,
    feedback: "The gel concentration is where the line meets zero flux.  From readings at low concentrations the line must be extended a long way, and small errors of the slope grow with the distance.",
    hint: "Follow the green line past the shaded area.", hintStep: 3 },
  { id: "ufoc-flux-is-k", steps: [4], origins: ["page", "engine"],
    q: "On the plateau, what is the flux at the concentration of the fastest wash?",
    options: ["zero", "the flux of pure water", "equal to k", "k times e"], correct: 2,
    feedback: `At the gel concentration over e the logarithm is one, and the flux is k.  On the rig of the page that is ${f(K, 1)} L/(m² h).`,
    hint: "Put the gel concentration over e in the gel law.", hintStep: 4 },
  { id: "ufoc-two-optima", steps: [5], origins: ["engine"],
    q: "Why does the best switch fall when the wash becomes the last step?",
    options: ["the salt is harder to remove", "climbing less now saves time, because no climb remains", "the flux is lower at the end", "the diavolumes are fewer"], correct: 1,
    feedback: "With a fixed final concentration the hours of climbing are the same in every plan.  Without it, each step of concentration has a price that only a faster wash can pay back.",
    hint: "Count the hours of concentration in the two recipes.", hintStep: 5 },
  { id: "ufoc-flat", steps: [6], origins: ["engine"],
    q: "A fit places the switch a few percent away from the best value. What suffers most?",
    options: ["the total time on the plant", "the purity of the product", "the mass of polymer", "the time that the fit promises, not the time that is lost"], correct: 3,
    feedback: `The valley is flat: the recipe of the weaker fit loses ${f(3600 * regret(MODELS.A.comes), 0)} seconds.  But the same fit cannot say whether the batch takes ${f(MODELS.A.promised[2]!.t, 1)} or ${f(MODELS.A.promised[0]!.t, 1)} hours.`,
    hint: "Separate what the plant does from what the model announces.", hintStep: 6 },
  { id: "ufoc-test", steps: [8], origins: ["page"],
    q: "In a test run the flux falls slowly during the wash, at constant concentration. What is the first suspect?",
    options: ["a gel concentration that is too low", "salt that is held back", "fouling of the membrane", "a wrong charge of polymer"], correct: 2,
    feedback: "In the model the flux of the wash depends on the concentration alone and stays constant.  A wrong k or a wrong gel concentration shifts it from the start.  Only something that changes with time makes it drift.",
    hint: "Which of the four changes with time?", hintStep: 8 },
];
