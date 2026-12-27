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
  reactiveAbsorptionLesson -- the text of the chapter `reactive-absorption`
  (BACKLOG C1065): CO2 absorbed by caustic soda in a packed tower, followed from
  the film to the height of the bed; and (C677) a slower reaction shared between
  the film and the bulk, in another tower with an illustrative constant.  Results quoted in the steps come from
  reactiveAbsorptionFacts.ts; typed numbers are the specification of the case.
  The derivations of E, Ha and E_i live in `one-flux-many-units` and what a film
  thickness is in `diffusion-and-films`: here they are used, never derived again.
  tests/reactiveAbsorption.test.ts holds the words to the recorded runs.
\*---------------------------------------------------------------------------*/

import {
  BASE, C0, GAS_NTU, MIDDLE, RICH, T7_END, T7_TOP, crossingTime, depth, f, factorFor, filmPart, freeAt, g, gasFilmCeiling, haOf, heightFor, kPrime, lessSoluble, liquidRun, paper, recovery, regime, run, solved, thickness, waterCeiling,
} from "./reactiveAbsorptionFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

const um = (v: number, d = 1): string => f(v * 1e6, d);
const WATER = f(recovery("water-3")), CAUSTIC = f(recovery("base"), 0), BULK = f(recovery("bulk-3"));

export const REACTIVE_TITLE = "Reactive absorption: a tower where the gas reacts";

export const REACTIVE_OPENING = `A small tower has to take carbon dioxide out of nitrogen.  Washed with water it catches ${WATER} % of the CO₂.  Washed with the same flow of dilute caustic soda it catches ${CAUSTIC} %.  `
  + `Yet CO₂ dissolves ${f(lessSoluble(), 0)} % worse in that caustic than in water.  What did the hydroxide change?  And how much bed, or how much hydroxide, would catch 90 %?`;

export const REACTIVE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "One tower, two liquids",
    defines: [{ id: "reactive-absorption", name: "Reactive absorption", terms: ["reactive absorption"] }],
    body: "Hold a soaked sponge under a tap.  The water runs off, however long one waits.  The sponge is not slow.  It is full.\n\nThe water in the tower is in that state.  It enters at the top, meets the gas, and soon holds all the CO₂ that this gas can keep in it.  "
      + "The rest of the bed does nothing.  {@henry-law|Henry's law} fixes the ceiling, and a bed four times as high gives the same result.\n\nHydroxide ions turn dissolved CO₂ into carbonate.  The sponge now wrings itself out: the free CO₂ is gone from the liquid as soon as it arrives, and there is always room for more.  "
      + `This is the first gift of the reaction, and its name is capacity.  No real liquid brings it alone, so one of the runs is a thought experiment: the reaction works in the bulk and is switched off in the thin layer at the surface.  There the {@recovery|recovery} goes from ${WATER} to only ${BULK} %.\n\n`
      + "The second gift is of another kind.  A crowd leaves a hall through a long corridor.  Somebody opens a side door after the first few steps, and the hall empties much faster, although neither the hall nor the corridor has changed.  "
      + "Close to the surface of the liquid the hydroxide is such a side door.  The CO₂ no longer has to cross the whole layer of still liquid.  This is rate, and it takes the recovery "
      + `from ${BULK} to ${CAUSTIC} %.\n\nAbsorption that uses both gifts is called reactive absorption.  In the figure, read the gaps between the bars.  The first gap is capacity and the second is rate.  The last bar shows what the gas side alone would allow.  The scale grows by a factor of ten from line to line.`,
    formula: String.raw`\varphi_\mathrm{max} = \min\!\left(1,\ \frac{L}{m\,V}\right)`,
    where: [
      { sym: "\\varphi_\\mathrm{max}", means: "Largest share of the CO₂ that a liquid without reaction can take when it enters free of CO₂.  The flows hardly change along the bed, and the liquid leaves in equilibrium with the entering gas.  With more liquid than m V the ceiling is all of it.", unit: "-" },
      { sym: "L", means: "Molar flow of the liquid.", unit: "kmol/s" },
      { sym: "m", means: "Equilibrium ratio y/x from Henry's law: mole fraction in the gas over that in the liquid.", unit: "-" },
      { sym: "V", means: "Molar flow of the gas.", unit: "kmol/s" },
    ],
    leadsTo: { tool: "phase-contact", toolLabel: "Contact of two phases", stepTitle: "Minimum solvent ratio",
      body: "That section finds the smallest solvent flow that can do a given job.  The water of this tower is far below it." },
  },
  {
    n: 2,
    title: "Where the resistance sits",
    body: "A visitor has to pass two turnstiles, one behind the other.  The first turns easily and the second is stiff.  Oiling the first one changes nothing.\n\nA molecule of CO₂ passes two films: one of gas and one of liquid.  This is the {@two-film-model|two-film model}, and the {@driving-force|driving force} divides itself between them as the difficulty does.  "
      + "CO₂ dissolves badly, so in a tower without reaction in the film almost all the difficulty is in the liquid.\n\nThe reaction oils the stiff turnstile.  The {@enhancement-factor|enhancement factor} \\(E\\) says how many times more CO₂ enters the liquid than the same film would let through without the reaction.  "
      + "The resistance of the liquid film is divided by \\(E\\).  The gas film does not notice.\n\nThe figure shows how the difficulty is shared in four places.  Go down the bars: the stronger the hydroxide, the larger the part of the gas.  In the shipped tower the liquid still holds nearly everything, so there is still something to gain there.  "
      + "At the top of the last tower, a laboratory column with 2 mol of hydroxide per liter, the two films are almost equal partners.  More hydroxide would help much less there.",
    formula: String.raw`\frac{1}{K_\mathrm{G}} = \frac{1}{k_\mathrm{G}} + \frac{H}{E\,k_\mathrm{L}} \qquad s_\mathrm{G} = \frac{y - y_\mathrm{I}}{y}`,
    where: [
      { sym: "K_\\mathrm{G}", means: "Overall coefficient, on concentrations in the gas.", unit: "m/s" },
      { sym: "k_\\mathrm{G}", means: "Coefficient of the gas film.", unit: "m/s" },
      { sym: "H", means: "Concentration in the gas over that in the liquid at equilibrium.", unit: "-" },
      { sym: "E", means: "Enhancement factor.", unit: "-" },
      { sym: "k_\\mathrm{L}", means: "Coefficient of the liquid film without reaction.", unit: "m/s" },
      { sym: "s_\\mathrm{G}", means: "Share of the gas film in the whole resistance, when the bulk liquid holds no free CO₂.", unit: "-" },
      { sym: "y, y_\\mathrm{I}", means: "Mole fraction of CO₂ in the gas and at the surface.", unit: "-" },
    ],
    leadsTo: { tool: "one-flux-many-units", toolLabel: "Mass-transfer coefficients", stepTitle: "Overall coefficients",
      body: "That section adds two films into one coefficient." },
  },
  {
    n: 3,
    title: `Inside ${um(thickness(C0), 0)} micrometers`,
    defines: [{ id: "reaction-depth", name: "Reaction depth", terms: ["reaction depth"] }],
    body: `How long is the corridor?  The {@mass-transfer-coefficient|coefficient} of the liquid film gives a {@film-thickness|film thickness} of ${um(thickness(C0))} µm, about a tenth of a hair.  By diffusion alone a molecule needs about ${f(1000 * crossingTime(C0), 0)} ms to cross it.\n\n`
      + `In the caustic its time is much shorter.  A dissolved molecule of CO₂ meets a hydroxide ion after ${f(1000 / kPrime(C0), 1)} ms on average.  In that time it gets ${um(depth(C0), 2)} µm far.  This is the reaction depth.  Most of the CO₂ is caught in the first tenth of the film and nearly all of it in the first third.  The rest of the film carries hydroxide in and carbonate out.\n\n`
      + "Look at the figure.  The horizontal axis is the film, drawn to scale, with the gas on the left.  The solid curve is the free CO₂ that the simulator finds inside the film.  It starts at the dot, the concentration at the surface, and reaches the bulk at zero.  Two straight lines start at the same dot.  They are slopes.  The diffusivity times the slope at the surface is the {@flux|flux}, so a line that is twelve times steeper means twelve times the flux.  The flat one belongs to a film without reaction, the steep one to this tower.  "
      + `The steep line meets the axis at the reaction depth.\n\nThe steep line is a tangent and not the path of the CO₂.  The curve leaves the surface along it and then bends away, because fewer molecules are left to react.  At the reaction depth ${f(100 * freeAt(1 / C0.Ha) / freeAt(0), 0)} % of the CO₂ is still free.  At a third of the film it is ${f(100 * freeAt(1 / 3) / freeAt(0), 0)} %.\n\nThe last figure of this section puts three liquids side by side: the water, the thought experiment of section 1 and the real caustic.`,
    formula: String.raw`\delta = \frac{D}{k_\mathrm{L}} \qquad k' = k_\mathrm{f}\, c_\mathrm{OH} \qquad \ell = \sqrt{\frac{D}{k'}}`,
    where: [
      { sym: "\\delta", means: "Film thickness.", unit: "m" },
      { sym: "D", means: "Diffusivity of CO₂ in the liquid.", unit: "m2/s" },
      { sym: "k_\\mathrm{L}", means: "Coefficient of the liquid film without reaction.", unit: "m/s" },
      { sym: "k'", means: "Rate constant for one molecule of CO₂ among plenty of hydroxide; 1/k' is its mean life.", unit: "1/s" },
      { sym: "k_\\mathrm{f}", means: "Rate constant of CO₂ with hydroxide.", unit: "m3/(mol s)" },
      { sym: "c_\\mathrm{OH}", means: "Concentration of hydroxide.", unit: "mol/m3" },
      { sym: "\\ell", means: "Reaction depth: how far CO₂ diffuses before it reacts.", unit: "m" },
    ],
    leadsTo: { tool: "diffusion-and-films", toolLabel: "Diffusion and films", stepTitle: "How thin is the layer a flow leaves?",
      body: "That section says what a film thickness is, and why it is a way of writing a coefficient." },
  },
  {
    n: 4,
    title: "One number for the race",
    body: "Two clocks run in the film, that of diffusion and that of the reaction.  The {@hatta-number|Hatta number} Ha compares them.  It is the film thickness divided by the reaction depth, so Ha = 12 means that the CO₂ gets through a twelfth of the film before it reacts.\n\n"
      + "As long as hydroxide is plentiful, the enhancement factor is practically equal to the Hatta number once Ha is above about 3.  The picture shows why: a way that is twelve times shorter lets twelve times more through.\n\n"
      + "The figure plots \\(E\\) against Ha for every recorded cell, from almost pure water to strong caustic.  Most dots lie on the diagonal.  At the lower left they bend toward \\(E = 1\\), because a slow reaction adds little.  And some fall below the line at high Ha.  The next section is about those.\n\n"
      + "Now multiply \\(E\\) by \\(k_\\mathrm{L}\\).  On the diagonal the film coefficient cancels, and what is left holds only the rate constant, the hydroxide and the diffusivity.  The liquid may run faster or slower over the rings, and a square meter of surface still takes up the same CO₂, for the same concentration at the surface.  "
      + "A larger flow of liquid does help the tower, but through another door: it wets more of the packing, and the {@effective-interfacial-area|effective area} grows.",
    formula: String.raw`\mathrm{Ha} = \frac{\delta}{\ell} = \frac{\sqrt{k'\,D}}{k_\mathrm{L}} \qquad E\,k_\mathrm{L} \approx \sqrt{k'\,D}`,
    where: [
      { sym: "\\mathrm{Ha}", means: "Hatta number.", unit: "-" },
      { sym: "\\delta", means: "Film thickness.", unit: "m" },
      { sym: "\\ell", means: "Reaction depth.", unit: "m" },
      { sym: "k'", means: "Rate constant for CO₂ among plenty of hydroxide.", unit: "1/s" },
      { sym: "D", means: "Diffusivity of CO₂ in the liquid.", unit: "m2/s" },
      { sym: "k_\\mathrm{L}", means: "Coefficient of the liquid film without reaction.", unit: "m/s" },
      { sym: "E", means: "Enhancement factor.", unit: "-" },
    ],
    note: "In the engine: each cell of the bed solves the film with its ions, their diffusion and their charges, on forty intervals (interface reactiveFilm).  E is a result of that solution.  Ha is computed beside it and does not enter.",
    leadsTo: { tool: "one-flux-many-units", toolLabel: "Mass-transfer coefficients", stepTitle: "Reaction in the liquid film",
      body: "That section derives the enhancement factor, the Hatta number and the limit of the next section, and draws the concentration in a simple film." },
  },
  {
    n: 5,
    title: "When the hydroxide cannot follow",
    body: "A row of people passes buckets to a fire.  However fast the fire burns, it gets no more water than the row can hand on.\n\nEach molecule of CO₂ uses up two hydroxide ions, and they come from the bulk through the same film.  When the liquid is rich in hydroxide this supply is no concern.  Near the bottom of a tower that has worked hard it is.  There the gas brings the most CO₂, and the liquid has the least hydroxide left.\n\n"
      + "Then a second limit appears.  However fast the reaction, the enhancement cannot pass the value at which hydroxide arrives as fast as it can diffuse.  Its symbol is \\(E_\\mathrm{i}\\), with i for an instantaneous reaction.  It grows with the hydroxide in the bulk and falls with the CO₂ at the surface.\n\n"
      + "The figure follows one of the measured laboratory columns from top to bottom.  Look at the four lines.  The hydroxide falls, slowly at first and then steeply.  Ha falls with its square root.  \\(E\\) follows Ha down to about 3.5 m and then leaves it, "
      + "because \\(E_\\mathrm{i}\\) has come down from far above and now lies close by.  In the last cell the reaction is still fast enough for more, and the hydroxide is not.",
    formula: String.raw`E_\mathrm{i} \approx 1 + \frac{D_\mathrm{OH}\, c_\mathrm{OH}}{2\, D\, c_\mathrm{I}}`,
    where: [
      { sym: "E_\\mathrm{i}", means: "Largest enhancement that the supply of hydroxide allows, estimated with simple diffusion.", unit: "-" },
      { sym: "D_\\mathrm{OH}", means: "Diffusivity of the hydroxide ion.", unit: "m2/s" },
      { sym: "c_\\mathrm{OH}", means: "Concentration of hydroxide in the bulk liquid.", unit: "mol/m3" },
      { sym: "D", means: "Diffusivity of CO₂ in the liquid.", unit: "m2/s" },
      { sym: "c_\\mathrm{I}", means: "Concentration of CO₂ in the liquid at the surface.", unit: "mol/m3" },
    ],
    note: "In the engine: the limit is not used.  It is worked out here from the printed values with the formula of film theory, as an estimate beside the solved film.",
  },
  {
    n: 6,
    title: "The column in space",
    body: "The film decides what one square meter does.  The tower adds up the square meters, and every meter of bed meets another gas and another liquid.\n\nThe gas enters at the bottom and loses CO₂ on its way up.  The liquid enters at the top and loses hydroxide on its way down.  What one loses the other must show: every mole of CO₂ that leaves the gas is found in the liquid, almost all of it as carbonate.  Carbonate costs two hydroxide ions and bicarbonate one, so here almost twice that amount of hydroxide is gone.  Example 6 closes this account.\n\n"
      + "The drawing stands like the tower, with the top at the top.  The first plot shows what is left: the moles of CO₂ still in the gas over those that entered, and the hydroxide in the liquid over that at the top.  The second plot shows the enhancement factor.  With the control the liquid can be made weaker or stronger.\n\n"
      + "Begin with 0.5 mol/kg.  The gas line bends a little, the hydroxide line is almost upright and the enhancement hardly moves.  There is plenty of hydroxide, and the whole bed works alike.  Go down to 0.01.  Now the hydroxide line crosses the panel.  Most of the ions are used up before the liquid reaches the bottom, and the enhancement falls almost to 1.  "
      + "With the three weakest liquids the run stops, and section 10 says why.",
    formula: String.raw`\ce{CO2 + 2 OH- -> CO3^2- + H2O}`,
    leadsTo: { tool: "equilibrium-or-rate-based", toolLabel: "Equilibrium or rate-based", stepTitle: "Rate-based model of a packed segment",
      body: "That section writes the balances of one slice of a packed bed." },
  },
  {
    n: 7,
    title: "What 90 % costs",
    body: "Two remedies are on the table: more bed or more hydroxide.  Both work, and both pay less and less.\n\nThe height of a bed is the height of a {@transfer-unit|transfer unit} times the number of them.  The number follows from the task: 90 % needs about 2.3 units.  The height of one unit follows from the resistances and the area.  Without reaction in the film it is "
      + `${f(run("bulk-3").Hog!, 0)} m.  With 0.5 mol/kg of hydroxide it is ${f(BASE.Hog)} m, and with 2 mol/kg ${f(solved("m-2").Hog)} m.\n\nWhy does four times the hydroxide not divide the height by four?  Example 7 takes the answer apart.\n\n`
      + "The figure gives the recovery against the height.  Choose the level of 90 % and read where each curve crosses it.  The curve without reaction in the film is far away, and the water never leaves the floor.  The dashed curve is the gas film alone.  No liquid can do better in this tower.",
    formula: String.raw`Z = H_\mathrm{OG}\, N_\mathrm{OG} \qquad N_\mathrm{OG} = \ln\frac{y_\mathrm{in}}{y_\mathrm{out}}`,
    where: [
      { sym: "Z", means: "Height of the bed.", unit: "m" },
      { sym: "H_\\mathrm{OG}", means: "Height of a transfer unit, on the gas side.", unit: "m" },
      { sym: "N_\\mathrm{OG}", means: "Number of transfer units.  The logarithm holds for a dilute gas and a liquid that gives no CO₂ back.", unit: "-" },
      { sym: "y_\\mathrm{in}, y_\\mathrm{out}", means: "Mole fraction of CO₂ in the entering and leaving gas.", unit: "-" },
    ],
    leadsTo: { tool: "packing-correlations", toolLabel: "Packing correlations", stepTitle: "What the choice of law costs in bed height",
      body: "That section shows how far the height moves when another law for the packing is chosen." },
  },
  {
    n: 8,
    title: "Beside twelve measured runs",
    body: "How does the model stand beside a real tower?  Twelve laboratory runs with CO₂ and caustic soda were published in 1992, in a column 0.1 m wide filled with ceramic saddles.  Each of them is a shipped case.  The measured values used here come through those cases.  The paper itself was not read for this chapter.\n\n"
      + `In the figure each dot is one run, measured below and calculated at the side.  On the diagonal the two agree.  Eight runs give a number.  Two of them caught all the CO₂ that could be measured, and the model leaves less than 0.1 % of it.  In the other six the model catches more than the column did, by 4 to 14 points.  Four runs end without a number.  They stand as marks on the lower axis, and their messages are listed under the figure.\n\n`
      + `What can be learned from such a comparison?  Only the two ends of the tower are compared, and many things act on them together.  Two bounds can be drawn for run T1, which is the farthest off.  If the rate constant is moved by the largest scatter of its own measurements, the result moves along the gray bar, and the bar does not reach the diagonal.  For four of the runs a second bound was sought: one factor on the flux of the whole bed that would bring the model to the measured value.  The four factors lie close together, between ${f(factorFor("T10"), 2)} and ${f(factorFor("T09"), 2)}.\n\n`
      + "Such a factor names no cause.  The wetted area, the gas film, the temperature along the bed and the strength of the entering liquid would all show up in it, and the end values cannot tell them apart.  This comparison does not validate the model.  It says how large the open question is.",
    formula: String.raw`\Delta = \varphi_\mathrm{model} - \varphi_\mathrm{measured}`,
    where: [
      { sym: "\\Delta", means: "Deviation of the model.", unit: "points of recovery" },
      { sym: "\\varphi_\\mathrm{model}", means: "Recovery of CO₂ calculated.", unit: "%" },
      { sym: "\\varphi_\\mathrm{measured}", means: "Recovery of CO₂ measured, as stated in the shipped case.", unit: "%" },
    ],
  },
  {
    n: 9,
    title: "Between the film and the bulk",
    body: "A shop has a small counter at the door and a large store room behind it.  When the clerks are quick, every customer is served at the counter.  When they are slow, people walk past them and are served inside.  In between, both places work.\n\n"
      + `The liquid on a packing is such a shop.  The film is the counter: thin, and next to the gas.  The bulk is the store.  In the caustic tower Ha is about ${f(C0.Ha, 0)}, and the CO₂ is served at the counter.  What if the reaction is much slower, so that the reaction depth is as long as the film is thick?  Then Ha is 1.  Part of the gas reacts on its way through the film, and the rest comes out at the other side and reacts in the bulk.\n\n`
      + `The example is another tower with another gas, 4 m high, washed with water.  Its rate constant is illustrative.  It was chosen to put Ha at 1, and no measurement stands behind it.  The gas is absorbed to ${f(MIDDLE.recovery)} %.  Of what reacts, ${f(filmPart(MIDDLE), 0)} % reacts in the film and ${f(100 - filmPart(MIDDLE), 0)} % in the bulk.  Yet the film is only ${f(100 * MIDDLE.filmVolume, 0)} % of the liquid.  It does so much because the dissolved gas is most concentrated next to the surface.\n\n`
      + "The first plot stands like the tower.  It shows how much reacts in each meter of bed, in the film and in the bulk.  The control changes the rate constant.  The second plot puts all the recorded towers side by side, from a reaction so slow that it hardly matters to one that ends within a thirtieth of the film.\n\n"
      + "Read the second plot from left to right.  A very slow reaction leaves the dissolved gas spread over the whole liquid, and the film does no more than its small share of the volume.  Then the bulk becomes fast enough to stay almost empty.  That is capacity, the first gift of section 1.  "
      + `The dashed line is the same tower with the reaction kept out of the film, and it flattens near ${f(regime("bulk-6000").recovery, 0)} %: an empty bulk cannot be emptier.  The solid line goes on rising, because the reaction has moved into the film.  That gap is rate, the second gift.  It opens where Ha passes from a few tenths to 1.`,
    formula: String.raw`s_\mathrm{f} = \frac{N_0 - N_\delta}{N_0} \approx 1 - \frac{1}{\cosh \mathrm{Ha}}`,
    where: [
      { sym: "s_\\mathrm{f}", means: "Share of the film in what reacts.  The last form holds when the bulk liquid holds none of the gas.", unit: "-" },
      { sym: "N_0", means: "{@flux|Flux} of the gas into the film at the surface.", unit: "mol/(m2 s)" },
      { sym: "N_\\delta", means: "Flux out of the film into the bulk.", unit: "mol/(m2 s)" },
      { sym: "\\cosh", means: "Hyperbolic cosine, \\(\\cosh z = (e^{z} + e^{-z})/2\\).", unit: "-" },
      { sym: "\\mathrm{Ha}", means: "Hatta number.", unit: "-" },
    ],
    note: "In the engine: `locus liquid;` gives one rate law to the whole liquid.  The film is solved in closed form and the bulk is the liquid that the bed holds, less the film.  This works for one dissolved substance that reacts by a first-order law.  The bed keeps its own heat, and the liquid warms by a few kelvin.",
    leadsTo: { tool: "one-flux-many-units", toolLabel: "Mass-transfer coefficients", stepTitle: "The reacting film with a finite bulk concentration",
      body: "That section derives the two fluxes at the ends of the film." },
  },
  {
    n: 10,
    title: "When the reaction does not help",
    body: `Hydroxide is no cure for every tower.  Three situations end the story, and each has its own sign.\n\nThe gas film can hold the resistance.  Then the liquid is no longer the stiff turnstile, and stronger caustic is money spent on the wrong one.  In the tower of this chapter the gas film alone would let ${f(GAS_NTU, 0)} transfer units through, so this end is far away.  In the laboratory column it is near.\n\n`
      + "The reaction can be too slow for the film.  With very little hydroxide the CO₂ crosses the film unharmed and reacts, if at all, in the bulk.  The bulk then holds free CO₂, and how much depends on how long the liquid stays in the bed.\n\n"
      + "The hydroxide can run out inside the bed.  From that point down the liquid is little better than water, and the lower part of the tower is wasted.  This is a matter of the balance.  Count the moles before anything else: two of hydroxide for each CO₂ that ends as carbonate.\n\n"
      + "In the last two situations the simulator stops with a message.  Its model of the film takes the bulk liquid to be at equilibrium, and it checks in every cell whether the reaction is fast enough for that.  The check needs only one of two things: a fast film, measured by Ha, or enough time in the bulk, measured by the {@damkohler-number|Damköhler number} Da.  When both fail, the run ends without a result.  The bed of section 9 needs no such check, because it follows one dissolved substance in the film and in the bulk together.",
    formula: String.raw`\mathrm{Ha} \ge 3 \quad\text{or}\quad \mathrm{Da} = \frac{k'\, h_\mathrm{L}}{k_\mathrm{L}\, a_\mathrm{e}} \ge 10`,
    where: [
      { sym: "\\mathrm{Ha}", means: "Hatta number of the cell.", unit: "-" },
      { sym: "\\mathrm{Da}", means: "Damköhler number: reaction in the liquid held by the bed over transfer through the film.", unit: "-" },
      { sym: "k'", means: "Rate constant for CO₂ among plenty of hydroxide.", unit: "1/s" },
      { sym: "h_\\mathrm{L}", means: "Liquid held by the bed, per volume of bed.", unit: "m3/m3" },
      { sym: "k_\\mathrm{L}", means: "Coefficient of the liquid film without reaction.", unit: "m/s" },
      { sym: "a_\\mathrm{e}", means: "Effective area per volume of bed.", unit: "m2/m3" },
    ],
    note: "In the engine: the bounds 3 and 10 are declared limits of the model and no measured borders.  The bed is solved first on half the cells, so the cell named in a message belongs to that coarse grid.",
  },
];

export const REACTIVE_LIMITS: readonly LessonLimit[] = [
  { id: "not-validated", title: "Compared, not validated",
    body: "The shipped tower is a designed case.  The twelve laboratory runs are compared at their ends only, and no profile along the bed was used.  Their packing takes three of its constants, those of the holdup and the pressure drop, from another packing." },
  { id: "isothermal", title: "One temperature", body: "The bed is held at one temperature, and the heat of the reaction is taken away without being followed.  In a tower with a rich gas the liquid would warm on its way down, and the rate constant and the solubility would both move." },
  { id: "film", title: "A still film", body: "The liquid film is taken as a still layer.  Other pictures of the liquid near a surface give slightly different enhancement factors at the same Hatta number." },
  { id: "dilute", title: "Properties of water", body: "Density and viscosity of the liquid are those of water at every strength.  At 0.5 mol/kg the difference is small.  At 4 mol/kg it is not, and the last point of the control should be read with care." },
  { id: "two-packages", title: "Two sets of properties", body: "The water wash is calculated with another set of properties than the caustic, because the reactive one needs an alkali.  Only recoveries are compared between the two.  The statement about solubility rests on the reactive set alone, with the weakest caustic standing in for water." },
  { id: "derived", title: "Numbers worked out afterwards", body: "The coefficient of the liquid film, the hydroxide and the CO₂ at the surface are worked back, cell by cell, from the numbers that the simulator prints, by the definitions of Ha, Da and E.  In three cells of a bed (top, middle and bottom) it also prints the concentrations inside the film.  The curve of section 3 comes from the first of them, and its two ends agree with the values worked back within 1 %." },
  { id: "illustrative", title: "An invented rate constant", body: "The tower of section 9 is a designed case with a rate constant that was chosen and never measured.  It shows how the work moves from the bulk to the film.  It says nothing about a real gas." },
];

export function reactiveQuiz(): QuizQuestion[] {
  return [
    { id: "reactive-water", steps: [1], origins: ["engine", "page"],
      q: `Water catches ${WATER} % of the CO₂ in 3 m of bed. What would 12 m of the same bed catch?`,
      options: ["about four times as much", "all of it", `${f(recovery("water-12"))} %, the same`, "about twice as much"], correct: 2,
      feedback: `The water leaves saturated.  Its flow and Henry's law set the ceiling at ${f(waterCeiling(), 2)} %, and the bed of 3 m has reached it.`,
      hint: "Is the sponge slow, or is it full?", hintStep: 1 },
    { id: "reactive-solubility", steps: [1], origins: ["engine"],
      q: "Why does caustic soda catch so much more CO₂ than water?",
      options: ["it removes the dissolved CO₂ by reaction and shortens the way through the film", "CO₂ dissolves better in it", "it makes the gas film thinner", "it is colder"], correct: 0,
      feedback: `CO₂ dissolves ${f(lessSoluble(), 0)} % worse in the caustic of the tower.  The gain comes from the reaction, which works twice: on the capacity and on the rate.`,
      hint: "Compare the two gaps of the first figure.", hintStep: 1 },
    { id: "reactive-where", steps: [3], origins: ["engine", "page"],
      q: `The film is ${um(thickness(C0))} µm thick and Ha is ${f(C0.Ha)}. Where does most of the CO₂ react?`,
      options: ["evenly over the film", "in the bulk liquid", "in the gas", "in the first tenth of the film, next to the surface"], correct: 3,
      feedback: `The reaction depth is ${um(depth(C0), 2)} µm, the film thickness divided by Ha.`,
      hint: "Divide the thickness by the Hatta number.", hintStep: 3 },
    { id: "reactive-kl", steps: [4], origins: ["engine", "page"],
      q: "Ha is 12 and hydroxide is plentiful. A better distributor doubles the coefficient of the liquid film and leaves the area as it is. What happens to the uptake per square meter?",
      options: ["it doubles", "it hardly changes", "it falls to one half", "it grows by the square root of two"], correct: 1,
      feedback: "Ha and with it E are halved while the coefficient doubles, and the product hardly moves.  Only the rate constant, the hydroxide and the diffusivity count.",
      hint: "Write E times the film coefficient on the diagonal of the figure.", hintStep: 4 },
    { id: "reactive-depleted", steps: [5], origins: ["engine", "page"],
      q: `At the bottom of a column Ha is ${f(T7_END.Ha)} and E is ${f(T7_END.E)}. What holds the enhancement down?`,
      options: ["the supply of hydroxide through the film", "a slow reaction", "the gas film", "the pressure drop"], correct: 0,
      feedback: `The hydroxide has fallen from ${g(T7_TOP.cOH, 2)} to ${f(T7_END.cOH)} mol/m³, and the limit of the supply has come down to ${f(T7_END.Ei)}.`,
      hint: "Which line lies just above E in the last cell?", hintStep: 5 },
    { id: "reactive-ceiling", steps: [2, 7], origins: ["engine", "page"],
      q: "Stronger and stronger caustic is fed to a bed whose height is fixed. Where does the recovery end?",
      options: ["at 100 %, for any height", `at the ceiling of the gas film, which a short bed reaches well below 100 %`, "at the value for water", "it falls again to zero"], correct: 1,
      feedback: `The gas film stays when the liquid resistance is gone.  In this tower 3 m would allow ${f(gasFilmCeiling(3), 2)} %, 1 m ${f(gasFilmCeiling(1))} %, and a quarter of a meter only ${f(gasFilmCeiling(0.25), 0)} %.`,
      hint: "Which of the two turnstiles does the hydroxide oil?", hintStep: 2 },
    { id: "reactive-compare", steps: [8], origins: ["engine", "reference"],
      q: `For one laboratory run the model gives ${f(recovery("T01"))} % and the column gave ${f(paper("T01").measured)} %. What does the difference prove?`,
      options: ["that the rate constant is wrong", "that the wetted area is wrong", "that the measurement is wrong", "no single cause; several things act on the end values together"], correct: 3,
      feedback: "One pair of numbers cannot separate the area, the films, the temperature and the strength of the liquid.  It bounds what they can do together.  Profiles along the bed would say more.",
      hint: "Count the things that could move the result.", hintStep: 8 },
    { id: "reactive-slow", steps: [9], origins: ["engine", "page"],
      q: `In the tower of section 9 the film is ${f(100 * MIDDLE.filmVolume, 0)} % of the liquid.  The rate constant is made so small that Ha is ${f(haOf(6), 1)}. Where does the gas react?`,
      options: ["half in the film and half in the bulk", `almost all in the bulk; the film does about ${f(filmPart(liquidRun(6)), 0)} %`, "almost all in the film", "at the surface only"], correct: 1,
      feedback: "A slow reaction lets the gas spread through the liquid before it reacts.  Each part of the liquid then works by its volume, and the film is small.",
      hint: "How far does the gas get before it reacts, compared with the film?", hintStep: 9 },
  ];
}
export const REACTIVE_QUIZ: readonly QuizQuestion[] = reactiveQuiz();
/** Used by the test: the height that the text of section 7 implies. */
export const HEIGHT_90 = heightFor(90, BASE.Hog), RICH_LEFT = RICH.cells[RICH.cells.length - 1]!;
