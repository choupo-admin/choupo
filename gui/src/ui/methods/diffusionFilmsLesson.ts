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
  diffusionFilmsLesson -- the text of the chapter `diffusion-and-films`
  (BACKLOG C1062; design docs/design/c1062-mass-transfer.md).  How far a
  molecule gets by diffusion, why D has the size it has, what its estimates are
  worth, and what a film thickness is.  The numbers of the cards come from
  diffusionFilmsTable.json; tests/diffusionFilms.test.ts holds the words of the
  sections (which deviation is large, which exponent a law carries, which film
  is the thinnest) to the recorded rows.
\*---------------------------------------------------------------------------*/

import {
  FILMS, MEASURED, STOPS, cellFilm, deviation, e, exponentOf, f, film, filmLength, g, liqD, muWater,
} from "./diffusionFilmsFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const DIFFUSION_TITLE = "Diffusion and films";

export const DIFFUSION_OPENING = "A drop of dye in still water is still a drop an hour later.  Yet a packed column washes a gas in a few seconds, and every molecule makes the last part of the way by diffusion.  "
  + "How far does a molecule get in a second, in a gas and in a liquid?  And how thin is the layer that a flow leaves at a surface?";

export const DIFFUSION_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "How far in a second",
    defines: [{ id: "random-walk", name: "Random walk", terms: ["random walk", "random walks"] }],
    body: "Let a drop of dye fall into a glass of water that nobody stirs.  After an hour the edge is blurred, and it is still a drop.  Now think of a stadium after the match.  The crowd is out in no time, because everybody knows the way.\n\n"
      + "A molecule knows no way.  It takes a step, hits a neighbor and forgets where it came from.  The next step goes anywhere, often straight back.  This is a random walk.\n\n"
      + "A small example shows what comes of it.  A walker on a line goes one step to the left or to the right, as a coin decides.  After one step the distance from the start is 1, and so is its square.  After two steps there are four possible walks.  They end at −2, 0, 0 and 2, so the mean of the squares is (4 + 0 + 0 + 4)/4 = 2.  After three steps the mean is 3, and after four steps it is 4.  "
      + "The mean square grows by one with every step.  The distance itself grows with the square root: a hundred steps lead about ten steps away.  The first figure shows it for a whole cloud of walkers.  Its middle stays where it was, and the cloud grows wider.\n\n"
      + "Steps take time, so the square of the distance grows in proportion to time.  What sets the pace is the diffusivity \\(D\\), the same \\(D\\) that stands in {@ficks-law|Fick's law}.  Its unit, m²/s, says it already: an area per time.  Ten times farther takes a hundred times longer.  This {@diffusion-time|diffusion time}, the square of the length over the diffusivity, is the one number to compute before any other.\n\n"
      + "The second figure draws the distance against time for a vapor in air, for a solute in water, and for the same solute in the pores of a solid.  Follow the level of 1 mm to the right.  The vapor is there in a small part of a second, the solute after some twelve minutes, and in the pores it takes three times as long, because the pores wind.  Nothing in the figure flows.  A smell crosses a room in minutes because the air of a room is never still.",
    derivation: [
      { step: "One more step of length \\(\\ell\\) leads from \\(x\\) to \\(x + \\ell\\) or \\(x - \\ell\\).  The mean of the two squares is", eq: String.raw`\tfrac{1}{2}(x + \ell)^2 + \tfrac{1}{2}(x - \ell)^2 = x^2 + \ell^2` },
      { step: "Every step therefore adds \\(\\ell^2\\), wherever the walker stands.  After \\(n\\) steps", eq: String.raw`\overline{x^2} = n\,\ell^2` },
      { step: "The number of steps is proportional to the time.  Fick's law gives the same growth and names its constant \\(2D\\) for one direction.  The chapter drops the factor \\(\\sqrt{2}\\) and calls \\(\\sqrt{D t}\\) the distance.", eq: String.raw`\overline{x^2} = 2 D t` },
    ],
    formula: String.raw`\overline{x^2} = n\,\ell^2 \qquad L = \sqrt{D\,t} \qquad t = \frac{L^2}{D}`,
    where: [
      { sym: "\\overline{x^2}", means: "Mean of the squared distances of many walkers.", unit: "m2" },
      { sym: "x", means: "Distance of one walker from the start, with its sign.", unit: "m" },
      { sym: "n", means: "Number of steps." },
      { sym: "\\ell", means: "Length of one step.", unit: "m" },
      { sym: "L", means: "Distance that diffusion covers in the time t.", unit: "m" },
      { sym: "D", means: "Diffusivity of the species in the medium.", unit: "m2/s" },
      { sym: "t", means: "Time.", unit: "s" },
    ],
    leadsTo: { tool: "thiele", toolLabel: "The catalyst pellet", stepTitle: "Effective diffusivity",
      body: "That chapter puts porosity and winding pores into one diffusivity and lets the molecule react on the way." },
  },
  {
    n: 2,
    title: "Why 10⁻⁵ in a gas",
    body: "A molecule of air flies at some hundreds of meters per second.  Then it hits another one and turns.  The diffusivity of a gas is made of these two numbers: roughly a third of the speed times the {@mean-free-path|free path}.  A diffusivity of 10⁻⁵ m²/s asks for flights of about a ten-thousandth of a millimeter.  The path worked out from the size of the molecules is about half of that, and the chapter on the kinetic theory of gases says why.  In one second the molecule travels a path as long as several football fields, and it ends a few millimeters from where it began.\n\n"
      + "The picture says what moves \\(D\\), before any correlation does.  A light molecule is fast, so hydrogen leads.  A large molecule is hit more often, so toluene comes last.  In a hotter gas the molecules are faster, and at the same pressure they are also farther apart.  Speed gives half a power of the temperature and distance gives one, and measured gases add a little more.  Pressure crowds the molecules and shortens the path, so \\(D\\) falls as \\(1/P\\).\n\n"
      + "The correlation of Fuller, Schettler and Giddings writes the same four effects with a number for the size of each molecule, its diffusion volume.  Its exponent of the temperature, 1.75, is one compromise for all gases.\n\n"
      + "The figure shows twelve pairs between 0 and 200 °C.  Two things are worth reading.  The curves are parallel, because the exponent is the same for all.  And they all fit in little more than one decade: from the slowest to the fastest pair is a factor of eleven, while the molar masses differ by a factor of forty-six.  Without any table, 10⁻⁵ m²/s is a fair first guess for a gas at 1 atm.",
    formula: String.raw`\begin{gathered} D \approx \tfrac{1}{3}\,v\,\lambda \\ D_\mathrm{AB} = \frac{1.43\times 10^{-7}\,T^{1.75}}{P\,M_\mathrm{AB}^{1/2}\,\left(V_\mathrm{A}^{1/3} + V_\mathrm{B}^{1/3}\right)^2} \\ M_\mathrm{AB} = \frac{2}{1/M_\mathrm{A} + 1/M_\mathrm{B}} \end{gathered}`,
    where: [
      { sym: "D", means: "Diffusivity of the gas.", unit: "m2/s" },
      { sym: "v", means: "Mean speed of the molecules.", unit: "m/s" },
      { sym: "\\lambda", means: "Mean free path: the flight between two collisions.", unit: "m" },
      { sym: "D_\\mathrm{AB}", means: "Diffusivity of A in B, and equally of B in A.", unit: "m2/s" },
      { sym: "T", means: "Absolute temperature.", unit: "K" },
      { sym: "P", means: "Pressure, in bar in this formula.", unit: "bar" },
      { sym: "M_\\mathrm{AB}", means: "Mean molar mass of the pair.", unit: "g/mol" },
      { sym: "M_\\mathrm{A}, M_\\mathrm{B}", means: "Molar masses of the two gases.", unit: "g/mol" },
      { sym: "V_\\mathrm{A}, V_\\mathrm{B}", means: "Diffusion volumes of the two molecules, tabulated with the correlation." },
    ],
    leadsTo: { tool: "kinetic-theory", toolLabel: "Kinetic theory of gases", stepTitle: "One picture, three fluxes",
      body: "The same product of speed and path gives the viscosity and the conductivity of the gas too, with a moving drawing of each." },
    note: "In the engine: each pair is one run of an ideal gas with the model Fuller for the diffusivity, on copies of tutorials/props/heat/psychro02_air_water with the two components replaced.",
  },
  {
    n: 3,
    title: "Pressure changes D and not the flux",
    body: "Take a vessel to a tenth of an atmosphere and the diffusivity becomes ten times larger.  Does ten times more vapor get through a layer of gas?\n\n"
      + "No.  Each molecule crosses ten times more easily, and there are ten times fewer of them in every liter.  The {@flux|flux} contains the two as a product, \\(c\\,D\\), and in the product the pressure cancels.\n\n"
      + "The figure sets the three quantities side by side, each divided by its value at 1 bar.  The concentration climbs, the diffusivity falls, and the product stays on the line at 1 over the whole range.\n\n"
      + "The statement needs its conditions.  The layer keeps its thickness, and the mole fractions at its two sides stay the same.  If it is the {@partial-pressure|partial pressures} that stay the same, a tenth of the total pressure makes the mole fractions ten times larger and the flux with them.  That is why a vacuum helps a wet solid to dry.  "
      + "And the point at 100 bar, drawn hollow, is only the formula.  The correlation was made for gases at low pressure, and the engine extends the 1/P without a warning for the state.",
    formula: String.raw`\begin{gathered} N_\mathrm{A} = \frac{c\,D_\mathrm{AB}}{\delta}\,(y_{\mathrm{A}1} - y_{\mathrm{A}2}) \\ c = \frac{P}{R\,T} \end{gathered}`,
    where: [
      { sym: "N_\\mathrm{A}", means: "Molar flux of a dilute species A through the layer.", unit: "mol/(m2 s)" },
      { sym: "c", means: "Moles of gas in a cubic meter.", unit: "mol/m3" },
      { sym: "D_\\mathrm{AB}", means: "Diffusivity of the pair.", unit: "m2/s" },
      { sym: "\\delta", means: "Thickness of the layer.", unit: "m" },
      { sym: "y_{\\mathrm{A}1}, y_{\\mathrm{A}2}", means: "Mole fractions of A at the two sides of the layer." },
      { sym: "P", means: "Total pressure.", unit: "Pa" },
      { sym: "R", means: "Gas constant, 8.314 J/(mol K).", unit: "J/(mol K)" },
      { sym: "T", means: "Absolute temperature.", unit: "K" },
    ],
    leadsTo: { tool: "one-flux-many-units", toolLabel: "Mass-transfer coefficients", stepTitle: "Diffusion through a stagnant component",
      body: "Where the species is not dilute and the gas beside it stands still, a logarithm takes the place of the difference; that section derives it." },
  },
  {
    n: 4,
    title: "Why 10⁻⁹ in a liquid",
    defines: [{ id: "stokes-einstein-relation", name: "Stokes-Einstein relation", terms: ["Stokes-Einstein relation"] }],
    body: "In a liquid nothing flies freely.  The molecules touch, and each one sits in a cage of its neighbors and gets out by pushing.  Think of a spoon in honey and of the same spoon in water.  What slows the spoon is the viscosity.\n\n"
      + "Take the solute for a small sphere pulled through a viscous fluid.  Heat shakes it, friction holds it back, and the diffusivity is the ratio of the two.  This is the Stokes-Einstein relation.  It leaves two levers only: the size of the solute, and the temperature over the viscosity, \\(T/\\mu\\).\n\n"
      + "The correlation of Wilke and Chang keeps the \\(T/\\mu\\) and replaces the sphere by the molar volume of the solute as a liquid at its boiling point.  A number for the solvent corrects for molecules that hold on to each other, as water does.\n\n"
      + "In the figure \\(T/\\mu\\) is the horizontal axis, and each solute gives a straight line through the origin.  The five solutes differ by less than a factor of two.  Heating water from 5 to 80 °C multiplies \\(D\\) by more than five, and most of that is the viscosity.\n\n"
      + "The simulator refuses two questions here.  Water as the solute: the handbook that reprints the method says that it should not be used for it.  And carbon dioxide in water: the method asks for the volume of the liquid at its boiling point, and carbon dioxide at 1 atm goes from solid to gas, at " + f(STOPS.CO2boils, 0) + " K, and has none.  Such a stop is an answer.  It says that a measured value is needed.",
    formula: String.raw`\begin{gathered} D^{0}_\mathrm{AB} = \frac{k_\mathrm{B} T}{6 \pi \mu\, r} \\ D^{0}_\mathrm{AB} = \frac{7.4\times 10^{-12}\,(\varphi M_\mathrm{B})^{1/2}\,T}{\mu\,V_\mathrm{A}^{0.6}} \end{gathered}`,
    where: [
      { sym: "D^{0}_\\mathrm{AB}", means: "Diffusivity of a trace of solute A in the solvent B.", unit: "m2/s" },
      { sym: "k_\\mathrm{B}", means: "Boltzmann constant, 1.381 × 10⁻²³ J/K.", unit: "J/K" },
      { sym: "T", means: "Absolute temperature.", unit: "K" },
      { sym: "\\mu", means: "Viscosity of the solvent: in Pa s in the first formula, in mPa s in the second.", unit: "Pa s, mPa s" },
      { sym: "r", means: "Radius of the solute as a sphere.", unit: "m" },
      { sym: "\\pi", means: "Ratio of a circle's circumference to its diameter, 3.142." },
      { sym: "\\varphi", means: "Association factor of the solvent; 2.6 for water, 1 for a liquid whose molecules do not hold on to each other." },
      { sym: "M_\\mathrm{B}", means: "Molar mass of the solvent.", unit: "g/mol" },
      { sym: "V_\\mathrm{A}", means: "Molar volume of the liquid solute at its normal boiling point.", unit: "cm3/mol" },
    ],
    note: "In the engine: the model WilkeChang with each record's own law for the viscosity, on a copy of tutorials/props/transport/headNumbers01_water_nitrogen_20C with other solutes.",
  },
  {
    n: 5,
    title: "Estimate against measurement",
    body: "A correlation gives a number wherever its inputs are known, also where nobody has tested it.  How good is the number?  Only a measurement can tell.\n\n"
      + "A gas pair is measured, for example, with two bulbs joined by a narrow tube.  Each bulb starts with its own gas, and the diffusivity follows from how fast the two compositions approach each other.  Or a liquid evaporates at the bottom of a narrow tube, and its vapor has to diffuse up through a gas that stands still.  "
      + "Marrero and Mason collected the measurements published before 1970, judged them and recommended a value for each pair, with its uncertainty.  They warn that a value picked at random from the literature can easily be wrong by 5 %, although its authors promise less.\n\n"
      + "The figure shows how far each estimate lies from the measured value.  For the gases the short gray bar is the uncertainty of the recommendation.  At 25 °C all nine pairs lie within 6 %, and four of them inside the bar.  At 175 °C the pairs with carbon dioxide and with water have dropped to 7 to 12 % below.  "
      + "The reason is the exponent.  The recommended value for water in air grows with the power 2.07 of the temperature between 282 and 450 K, and the correlation keeps its 1.75.  An estimate is best close to the temperature of the data behind it.  The correlation was itself fitted to measured gases, so its success near room temperature is no blind test.\n\n"
      + "For liquids there are only three points.  Methanol in water comes out 6 % and 21 % too high.  Water in methanol comes out 161 % too high, far outside the figure.  That is the very case the handbook warns of, forced here to show the size of the mistake.  What the figure does not show is any dissolved gas.",
    note: "The liquid measurements are read from tutorials/props/transport/liquidDiffusivity01_pelkonen_ternary, which cites its handbook page by page; the gas values are those of Tables 12 and 13 of Marrero and Mason, computed with their Equations 4.3-1 and 4.3-2.",
  },
  {
    n: 6,
    title: "A mixture has more than one D",
    body: "Methanol in water and water in methanol are two different numbers, because the solvent is another one.  Between the two ends a rule interpolates, and the figure shows what four published rules make of the same ends: three curves, since two of the rules agree here, at most 11 % apart.  "
      + "The choice of the rule matters less than the ends, and one of these ends is the estimate that section 5 found far too high.  With three components a second surprise comes.  The flux of one species also answers to the gradient of another, so \\(D\\) becomes a small table of four numbers, and some of them can be negative.  The fluxes of a mixture are then solved for all species at once.",
    formula: String.raw`D = \left(D^{0}_\mathrm{AB}\right)^{x_\mathrm{B}} \left(D^{0}_\mathrm{BA}\right)^{x_\mathrm{A}}`,
    where: [
      { sym: "D", means: "Diffusivity in the mixture by the rule of Vignes, one of the four.", unit: "m2/s" },
      { sym: "D^{0}_\\mathrm{AB}", means: "Diffusivity of a trace of A in B.", unit: "m2/s" },
      { sym: "D^{0}_\\mathrm{BA}", means: "Diffusivity of a trace of B in A.", unit: "m2/s" },
      { sym: "x_\\mathrm{A}, x_\\mathrm{B}", means: "Mole fractions of the two components." },
    ],
    leadsTo: { tool: "equilibrium-or-rate-based", toolLabel: "Equilibrium or rate-based stages", stepTitle: "Rate-based model of a packed segment",
      body: "That model solves the fluxes of all components of a distillation together." },
  },
  {
    n: 7,
    title: "How thin is the layer a flow leaves?",
    defines: [{ id: "film-thickness", name: "Film thickness", terms: ["film thickness", "film thicknesses"] }],
    body: "The blades of a fan collect dust.  They cut through the air all day, and yet the air that touches them travels with them and sweeps nothing off.  Close to a solid wall a flow is always slow, seen from the wall.  Where a gas meets a liquid the surface itself may move, but no eddy carries a molecule across it.  In both cases the last part of the way is made by diffusion.\n\n"
      + "Nobody measures this layer.  What is measured is a flux and a difference of concentration, and their ratio is the {@mass-transfer-coefficient|mass-transfer coefficient} \\(k\\).  Its unit is that of a speed, m/s.  Divide \\(D\\) by \\(k\\) and a length comes out: the thickness that a still layer would need to let the same flux through.  This is the film thickness.\n\n"
      + "The figure places seven of them on one scale.  In the liquid that runs down a packing the film is about ten micrometers thick, much thinner than a hair.  On the gas side it is a fraction of a millimeter.  Section 1 now explains why an absorber works.  Diffusion crosses either film in less than a tenth of a second.  A flow does not make the molecules faster.  It makes the way short.\n\n"
      + "Now read the three bars of the stirred cell.  One vessel, one liquid, one speed of the stirrer, and three solutes.  Each has its own film, and the slowest solute has the thinnest.  A real layer of still water would have one thickness for all three.  So the film is not a thing in the vessel that could be photographed.  It is a way of writing \\(k\\).",
    formula: String.raw`k = \frac{N}{\Delta c} \qquad \delta = \frac{D}{k}`,
    where: [
      { sym: "k", means: "Mass-transfer coefficient; with the index L in a liquid and G in a gas.", unit: "m/s" },
      { sym: "N", means: "Molar flux of the solute.", unit: "mol/(m2 s)" },
      { sym: "\\Delta c", means: "Difference of concentration between the surface and the bulk.", unit: "mol/m3" },
      { sym: "\\delta", means: "Film thickness.", unit: "m" },
      { sym: "D", means: "Diffusivity of the solute.", unit: "m2/s" },
    ],
    leadsTo: { tool: "packing-correlations", toolLabel: "Packing correlations", stepTitle: "The liquid-film coefficient: two errors that canceled",
      body: "That chapter holds the coefficients of packings to measurements; here they are taken as the laws give them." },
  },
  {
    n: 8,
    title: "Three pictures, one exponent each",
    defines: [{ id: "penetration-model", name: "Penetration model", terms: ["penetration model", "penetration picture"] }],
    body: "How does \\(k\\) change with \\(D\\)?  The question is practical.  A coefficient is measured with one solute, often oxygen, and needed for another.  The answer depends on the picture behind the law.\n\n"
      + "First picture: a still film of fixed thickness.  Twice the \\(D\\) gives twice the \\(k\\).  Section 7 has just taken this picture apart.\n\n"
      + "Second picture, the penetration model: fresh liquid comes to the surface, stays for a short time and is mixed back into the bulk.  Think of pancakes that are turned before the heat is through.  In that time the solute penetrates a depth of about \\(\\sqrt{D t}\\).  A faster solute finds a thicker layer, so \\(k\\) grows only with the square root of \\(D\\).\n\n"
      + "Third picture: a {@boundary-layer|boundary layer} on a solid wall.  The liquid at the wall cannot be renewed, and it is slow close to it and faster farther out.  A fast solute reaches out into the moving liquid.  The exponent lies between the other two, at 2/3.\n\n"
      + "The figure plots how \\(k\\) grows in three laws of the engine when only \\(D\\) changes.  The selector draws the line of one picture.  The liquid side of the packing follows the 1/2.  The gas side and the stirred cell follow the 2/3.  Nothing has been measured here.  The points show what the authors of each law assumed when they chose its form.",
    derivation: [
      { step: "In the penetration picture the profile is as deep as \\(\\sqrt{D t'}\\) after the time \\(t'\\).  The exact solution for a deep liquid gives the flux at the surface:", eq: String.raw`N(t') = \Delta c\,\sqrt{\frac{D}{\pi\,t'}}` },
      { step: "Its mean over the time \\(t\\) that the liquid stays at the surface is twice the last value.", eq: String.raw`k = \frac{1}{t}\int_0^t \sqrt{\frac{D}{\pi\,t'}}\;\mathrm{d}t' = 2\,\sqrt{\frac{D}{\pi\,t}}` },
    ],
    formula: String.raw`\begin{gathered} k = \frac{D}{\delta} \\ k = 2\,\sqrt{\frac{D}{\pi\,t}} \\ \frac{k\,L}{D} \propto \mathrm{Re}^{a}\,\mathrm{Sc}^{1/3}\ \Rightarrow\ k \propto D^{2/3} \end{gathered}`,
    where: [
      { sym: "k", means: "Mass-transfer coefficient.", unit: "m/s" },
      { sym: "D", means: "Diffusivity of the solute.", unit: "m2/s" },
      { sym: "\\delta", means: "Thickness of a film that does not depend on the solute.", unit: "m" },
      { sym: "t", means: "Contact time of the liquid at the surface.", unit: "s" },
      { sym: "\\pi", means: "Ratio of a circle's circumference to its diameter, 3.142." },
      { sym: "t'", means: "Time since the liquid arrived at the surface.", unit: "s" },
      { sym: "N", means: "Molar flux of the solute at the surface.", unit: "mol/(m2 s)" },
      { sym: "\\Delta c", means: "Difference of concentration between the surface and the bulk.", unit: "mol/m3" },
      { sym: "L", means: "Length that characterizes the flow.", unit: "m" },
      { sym: "\\mathrm{Re}", means: "{@reynolds-number|Reynolds number} of the flow." },
      { sym: "a", means: "Exponent of the Reynolds number in the law." },
      { sym: "\\mathrm{Sc}", means: "{@schmidt-number|Schmidt number}, the {@kinematic-viscosity|kinematic viscosity} over the diffusivity." },
    ],
    leadsTo: { tool: "dimensionless-groups", toolLabel: "Dimensionless groups", stepTitle: "Nusselt, Sherwood and Stanton numbers: a coefficient made dimensionless",
      body: "The third law is written there with the Sherwood and Schmidt numbers, beside its twin for heat." },
  },
  {
    n: 9,
    title: "When the fluid itself moves to the wall",
    body: "So far the solute crossed a layer at rest.  Sometimes the fluid itself moves toward the wall and leaves the solute behind.  Water goes through a membrane and salt stays.  Leaves pile up at a grating in the same way.  The solute can only go back by diffusion, against the flow, and its concentration at the wall rises above that of the bulk.  "
      + "The ratio of the two speeds decides: the flow toward the wall over \\(k\\).  What grows by the factor \\(e^{J_v/k}\\) is the excess over the liquid that passes.  If the solute is held back completely, nothing passes, \\(c_\\mathrm{p} = 0\\), and the wall holds \\(e^{J_v/k}\\) times the bulk.  This is {@concentration-polarisation|concentration polarization}, and its derivation stands in the chapter on membranes.",
    formula: String.raw`\frac{c_\mathrm{m} - c_\mathrm{p}}{c_\mathrm{b} - c_\mathrm{p}} = \exp\!\left(\frac{J_v}{k}\right)`,
    where: [
      { sym: "c_\\mathrm{m}", means: "Concentration of the solute at the wall.", unit: "mol/m3" },
      { sym: "c_\\mathrm{b}", means: "Concentration of the solute in the bulk.", unit: "mol/m3" },
      { sym: "c_\\mathrm{p}", means: "Concentration of the solute in the liquid that passes.", unit: "mol/m3" },
      { sym: "J_v", means: "Volume of liquid that crosses a square meter of the wall in a second.", unit: "m/s" },
      { sym: "k", means: "Mass-transfer coefficient of the solute.", unit: "m/s" },
    ],
    leadsTo: { tool: "membrane-separation", toolLabel: "Membrane separations", stepTitle: "Concentration polarization: the wall is not the bulk",
      body: "That section derives the exponential and says what a polarized wall costs." },
  },
];

export const DIFFUSION_LIMITS: readonly LessonLimit[] = [
  { id: "dilute", title: "Dilute species, two at a time",
    body: "Except in section 6 every solute is a trace in one other substance.  The diffusivity of a gas pair is taken as independent of the composition." },
  { id: "thin-data", title: "Few measured liquids",
    body: "The gas estimates stand against nine pairs from one critical compilation.  The liquid estimates stand against three points, all of methanol and water, and no dissolved gas is among them.  Hydrogen with water vapor, acetone in air and toluene in air are estimates without a measured partner here." },
  { id: "assumed-exponents", title: "Exponents are assumed",
    body: "The exponents of section 8 come from the form of the correlations.  A measurement would vary the solute in one apparatus and find the exponent from the data." },
  { id: "film-by-k", title: "The film follows from k",
    body: "No {@velocity-profile|velocity profile} and no turbulence is computed.  Each film thickness is the diffusivity over a coefficient that a correlation gave, at one flow." },
  { id: "low-pressure", title: "Gases at low pressure",
    body: "The gas is ideal, and the correlation for its diffusivity was made for low pressure.  At 100 bar both statements fail." },
  { id: "solids", title: "Pores filled with liquid",
    body: "The solid of section 1 is a network of pores with a declared tortuosity of 3.  Dense solids such as polymers and metals follow other laws, and so do pores narrower than the free path of a gas." },
];

export function diffusionQuiz(): QuizQuestion[] {
  const M = FILMS.Mellapak, kL = M.kL[1]!, kG = M.kG[1]!, dl = film(M.DL[1]!, kL), dg = film(M.DG[1]!, kG);
  const outside = MEASURED.find((m) => !m.inScope)!;
  return [
    { id: "diffusion-square", steps: [1], origins: ["page"],
      q: "Diffusion takes 10 minutes to carry a solute over 1 mm. How long does it take over 2 mm?",
      options: ["20 minutes", "40 minutes", "about 14 minutes", "10 minutes, if the gradient is the same"], correct: 1,
      feedback: "The time grows with the square of the distance.  Twice as long would be right for something that moves at a steady speed, and a random walk has none.",
      hint: "How far does the walker with the coin get in four times as many steps?", hintStep: 1 },
    { id: "diffusion-pressure", steps: [3], origins: ["engine", "page"],
      q: "The pressure of a gas rises tenfold. The gas film keeps its thickness and the mole fractions at its two sides stay the same. What happens to the molar flux?",
      options: ["ten times smaller, because D is", "ten times larger, because the gas is denser", "a hundred times smaller", "nothing"], correct: 3,
      feedback: "D falls tenfold and the moles in a cubic meter rise tenfold.  The flux carries their product.",
      hint: "Look for the quantity that stays on the line at 1.", hintStep: 3 },
    { id: "diffusion-heating", steps: [4], origins: ["engine", "page"],
      q: `Heating water from 5 to 80 °C raises the diffusivity of methanol in it ${f(liqD("methanol", 353.15) / liqD("methanol", 278.15), 1)} times. What makes most of the rise?`,
      options: ["the water becomes less viscous", "the molecules move faster", "the water expands", "the methanol molecules shrink"], correct: 0,
      feedback: `The viscosity falls by a factor of ${f(muWater(278.15) / muWater(353.15), 2)}.  The temperature itself gives only ${f(353.15 / 278.15, 2)}.  The product of the two is the whole rise.`,
      hint: "Divide the two absolute temperatures.", hintStep: 4 },
    { id: "diffusion-water-solute", steps: [4, 5], origins: ["engine", "page"],
      q: "Wilke and Chang's correlation is asked for water as the solute in methanol. What is the right answer?",
      options: ["the usual one, good to about 15 %", "the same number as for methanol in water", "none: the method is not meant for it, and a measured value is needed", "zero, because water does not diffuse in alcohols"], correct: 2,
      feedback: `Where the number was forced and could be checked, it was ${f(deviation(outside.estimate, outside.measured), 0)} % too high.  That is no longer an estimate.`,
      hint: "One point of the figure in section 5 needs an arrow.", hintStep: 5 },
    { id: "diffusion-three-films", steps: [7], origins: ["engine", "page"],
      q: "Three solutes diffuse to the wall of one stirred cell. Which one has the thinnest film?",
      options: ["the slowest solute", "the fastest solute", "none, one stirrer makes one film", "the most concentrated one"], correct: 0,
      feedback: `The dye has ${filmLength(cellFilm("dye"))}, the sodium ion ${filmLength(cellFilm("Na"))} and the chloride ion ${filmLength(cellFilm("Cl"))}.  The film is D/k, and k does not grow as fast as D.`,
      hint: "Compute D/k for the dye and for the chloride ion.", hintStep: 7 },
    { id: "diffusion-exponent", steps: [8], origins: ["engine", "page"],
      q: "A law for k of a liquid contains the square root of D. Which picture did its authors have in mind?",
      options: ["a still film of fixed thickness", "a liquid surface that is renewed again and again", "a boundary layer on a solid wall", "any turbulent flow, because turbulence gives square roots"], correct: 1,
      feedback: `In the time the liquid stays at the surface the solute penetrates a depth that grows with the square root of D.  The liquid side of the packing has the exponent ${f(exponentOf(M.DL, M.kL), 2)}.`,
      hint: "The pancake that is turned in time.", hintStep: 8 },
    { id: "diffusion-two-sides", steps: [2, 4, 7], origins: ["engine", "page"],
      q: `The recorded packing has D = ${e(M.DG[1]!, 0)} m²/s in the gas and ${e(M.DL[1]!, 0)} m²/s in the liquid, a ratio of ten thousand. Yet the two coefficients differ only by a factor of ${g(kG / kL, 3)}. Why?`,
      options: ["the liquid flows faster than the gas", "the gas is at a low pressure", `the gas film is ${g(dg / dl, 2)} times thicker`, "coefficients do not depend on D"], correct: 2,
      feedback: `The gas film is ${filmLength(dg)} thick and the liquid film ${filmLength(dl)}.  A long way takes back much of what a large D gives.  Which side governs an absorber also depends on the solubility.`,
      hint: "Compute D/k on both sides.", hintStep: 7 },
  ];
}
export const DIFFUSION_QUIZ: readonly QuizQuestion[] = diffusionQuiz();
