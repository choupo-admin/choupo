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
  kineticTheoryLesson -- the prose, equations, symbols and limits of the chapter
  `kinetic-theory` (BACKLOG C1088).  Written for a student who has never met
  statistics.  Engine and reference values come from kineticTheoryFacts.ts, and
  so do the hand values, so that no number is typed twice.
\*---------------------------------------------------------------------------*/

import type { LessonStep } from "./lessonStep.js";
import {
  AT25, CHECKS, COLL, FRONT, KB, N2, NOBLE, POLAR, PRESSURE, REC, R, T0, WATER_MU,
  cpR, e, f, g, kEucken, length, mixed, mu, noble, pathN2, prandtl, uPas,
} from "./kineticTheoryFacts.js";

export { KINETIC_ENGINE_SOURCES } from "./kineticTheoryFacts.js";

export const KINETIC_TITLE = "Kinetic theory of gases: why a gas has the viscosity, conductivity and diffusivity it has";
export const KINETIC_OPENING =
  "Air at rest is a crowd of molecules flying at hundreds of meters per second.  From their speed, their size and how far each one flies before it hits another come the pressure, the viscosity, the thermal conductivity and the diffusivity of a gas.  "
  + "Five moving drawings show how, one idea at a time.  Then the engine puts numbers on it, and those numbers are held against reference values.";

const Ts = COLL.gases.N2.Tstar, om = COLL.gases.N2.Omega, sound = Math.sqrt(8 / (Math.PI * 1.4));
const hotAr = noble("Ar", 573.15), hottest = noble("Ar", 973.15), eq = mixed(T0, 0.5);
/** The gases whose critical point does not obey quantum mechanics, and the worst of the estimates made from it. */
const CHUNG_PLAIN = Object.entries(AT25.gases).filter(([q]) => q !== "He" && q !== "H2").map(([, q]) => Math.abs(q.deviation_Chung ?? 0));
const chungWorst = Math.max(...CHUNG_PLAIN);
const twice = mu("N2", 600) / mu("N2", 300);

export const KINETIC_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Pressure is impacts, temperature is kinetic energy",
    body: "What does a gas do to the wall of its tank?  It hits it.  Each molecule that arrives turns back and gives the wall a small push.  There are so many pushes that a gauge shows one steady value.  That value is the pressure.\n\n"
      + "The drawing below shows it with a hundred molecules.  With so few, each impact can be seen and the needle still jumps at the start.\n\n"
      + "Two things make the pressure larger.  More molecules in the box mean more impacts.  Faster molecules hit more often and also harder.  That is why the speed enters twice, as a square.\n\n"
      + "The absolute temperature measures the mean kinetic energy of the flight.  Twice the temperature is twice the kinetic energy, so at the same volume it is twice the pressure.  The impacts come \\( \\sqrt{2} \\) times as often and each is \\( \\sqrt{2} \\) times as strong.  Together they give 2.\n\n"
      + "The molecules of the drawings are discs in a plane, not spheres in space, so that all of them can be seen.  The two give the same laws with other numbers in front, as the table shows.",
    formula: String.raw`P = \tfrac{1}{3}\,n\,m\,\langle v^2\rangle, \qquad \tfrac{1}{2}\,m\,\langle v^2\rangle = \tfrac{3}{2}\,k_B\,T, \qquad P = n\,k_B\,T`,
    where: [
      { sym: "P", means: "pressure of the gas", unit: "Pa" },
      { sym: "n", means: "number of molecules in each cubic meter", unit: "1/m3" },
      { sym: "m", means: "mass of one molecule", unit: "kg" },
      { sym: "v^2", means: "the square of the speed of a molecule; the angle brackets are the mean over all molecules", unit: "m2/s2" },
      { sym: "k_B", means: `Boltzmann constant, ${e(KB, 3)}: the gas constant for one molecule in place of one mole`, unit: "J/K" },
      { sym: "T", means: "absolute temperature", unit: "K" },
      { sym: "v_x", means: "part of the velocity that points toward the wall, in the derivation", unit: "m/s" },
      { sym: "L", means: "length of the side of the box, in the derivation", unit: "m" },
    ],
    derivation: [
      { step: "One molecule with velocity \\( v_x \\) toward a wall turns back and leaves the momentum \\( 2\\,m\\,v_x \\).  In a box of length \\( L \\) it returns after the time \\( 2L/v_x \\).", eq: String.raw`\text{force of one molecule} = \frac{2\,m\,v_x}{2L/v_x} = \frac{m\,v_x^2}{L}` },
      { step: "Add the molecules of a box of volume \\( L^3 \\), divide by the area \\( L^2 \\), and note that no direction is special: \\( \\langle v_x^2\\rangle \\) is one third of \\( \\langle v^2\\rangle \\).", eq: String.raw`P = n\,m\,\langle v_x^2\rangle = \tfrac{1}{3}\,n\,m\,\langle v^2\rangle` },
    ],
    note: "In a plane there are two directions, so one third becomes one half.",
    defines: [{ id: "kinetic-temperature", name: "Temperature as kinetic energy", terms: ["mean kinetic energy of the flight"] }],
  },
  {
    n: 2,
    title: "Molecules do not share one speed",
    body: "Do all the molecules of a gas fly at the same speed?  No, and they could not.  Suppose they all started equal.  In the first collision one gains speed and the other loses it.  After a few collisions each, the speeds are spread over a curve that no longer changes.  Its shape was found by Maxwell.\n\n"
      + "The drawing below counts it.  Each bar is the part of the molecules in one range of speed, which is what a histogram is.  At the start there is one bar.\n\n"
      + `The mean molecular speed is the mean of that curve, and it follows from the temperature and the mass alone.  For nitrogen at ${T0} K it is ${f(N2.v, 0)} m/s.  That is about a third faster than sound travels in the same gas, since a sound is carried by these flights.\n\n`
      + "Put two gases in one box and they settle at the same mean kinetic energy, not at the same speed.  The light one is faster by the square root of the ratio of the masses.\n\n"
      + "Two averages are in use.  The pressure needs the mean of the square, because the speed enters twice.  Everything that is carried by a flight needs the plain mean.  They differ by 8 %.",
    formula: String.raw`\bar v = \sqrt{\frac{8\,R\,T}{\pi\,M}}, \qquad v_\mathrm{rms} = \sqrt{\langle v^2\rangle} = \sqrt{\frac{3\,R\,T}{M}}, \qquad \text{impacts on a wall} = \frac{n\,\bar v}{4}`,
    where: [
      { sym: "\\bar v", means: "mean speed of the molecules", unit: "m/s" },
      { sym: "\\pi", means: "the ratio of a circle's circumference to its diameter" },
      { sym: "v_\\mathrm{rms}", means: "root of the mean square speed", unit: "m/s" },
      { sym: "R", means: `gas constant, ${g(R, 4)}`, unit: "J/(mol K)" },
      { sym: "M", means: "molar mass of the gas", unit: "kg/mol" },
      { sym: "v^2", means: "the square of the speed of one molecule", unit: "m2/s2" },
      { sym: "\\frac{n\\,\\bar v}{4}", means: "number of impacts on a square meter of wall in one second", unit: "1/(m2 s)" },
    ],
    note: `The ratio of the mean speed to the speed of sound is \\( \\sqrt{8/(\\pi\\gamma)} \\) = ${f(sound, 2)} for a gas of two-atom molecules, whose ratio of heat capacities \\( \\gamma \\) is 1.4.`,
    defines: [{ id: "molecular-mean-speed", name: "Mean molecular speed", terms: ["mean molecular speed"] }],
  },
  {
    n: 3,
    title: "How far a molecule flies: collision diameter and free path",
    body: `If nitrogen molecules fly at ${f(N2.v, 0)} m/s, why does a smell not cross a room at once?  Because no molecule keeps its direction.  It soon meets another one and turns.  By these flights alone a smell would need days to cross the room; the drafts of the air carry it in minutes.\n\n`
      + "Two equal spheres touch when their centers are one diameter apart.  That distance is the collision diameter.  So a flying molecule sweeps a tube whose radius is a whole diameter, and it hits every molecule whose center lies inside.  The mean flight between two hits is the volume of gas that holds one molecule, divided by the area of the tube.  The other molecules move too, and that shortens the flight by \\( \\sqrt{2} \\).  The result is called the mean free path.\n\n"
      + `For nitrogen at ${T0} K and 1 bar the mean free path is ${length(N2.lambda)}, about ${f(N2.lambda / N2.d, 0)} molecular diameters.  The neighbors are only ${f(N2.spacing * 1e9, 1)} nm away: a molecule flies past many before it meets one.  It has ${e(N2.z, 1)} collisions in a second.\n\n`
      + "Single flights are very unequal.  In each next diameter of flight the chance of a hit is the same, whatever has been flown already.  That rule gives an exponential law: short flights are the most common, and about one in three is longer than the mean.  In the drawing the law is close to exponential, not exact, because a fast molecule flies further than a slow one.\n\n"
      + "Pressure decides the length.  Twice the pressure puts twice as many molecules in the way, and the mean flight is halved.",
    formula: String.raw`\lambda = \frac{1}{\sqrt{2}\,\pi\,d^2\,n} = \frac{k_B\,T}{\sqrt{2}\,\pi\,d^2\,P}, \qquad z = \frac{\bar v}{\lambda}`,
    where: [
      { sym: "\\lambda", means: "mean free path, the mean length of a flight between two collisions", unit: "m" },
      { sym: "d", means: "collision diameter: the distance between two centers at contact", unit: "m" },
      { sym: "z", means: "number of collisions of one molecule in one second", unit: "1/s" },
    ],
    note: `The diameter of nitrogen used here, ${g(REC.N2.sigma_A, 4)} × 10⁻¹⁰ m, was itself fitted to measured viscosities.  Another way of fitting would give a free path a few per cent longer or shorter.`,
    defines: [{ id: "mean-free-path", name: "Mean free path", terms: ["mean free path", "free path"] }, { id: "collision-diameter", name: "Collision diameter", terms: ["collision diameter"] }],
  },
  {
    n: 4,
    title: "One picture, three fluxes",
    body: "Take a flat surface inside a gas, with nothing on it: only an imagined line.  Molecules cross it both ways all the time, equally many up and down.  So nothing flows.  But each molecule brings something with it, from the place of its last collision, about one free path away.\n\n"
      + "If the gas above moves faster than the gas below, the molecules that come down bring more momentum than those that go up.  The number is the same; the load is not.  The slow side is pulled along and the fast side is held back.  That is viscosity.\n\n"
      + "Replace momentum by energy, and hot above cold gives heat conduction.  Replace it by the kind of the molecule, and two gases mix: that is diffusion.  Three laws, one picture.  The drawing below shows them in this order, beginning with the kind, because a filled molecule and a hollow one can be told apart by eye.\n\n"
      + "The picture gives a number for each.  All three have the same product of speed and free path, and the factor one third comes from counting directions.",
    formula: String.raw`\mu = \tfrac{1}{3}\,n\,m\,\bar v\,\lambda, \qquad k = \tfrac{1}{3}\,n\,\bar v\,\lambda\,\frac{C_v}{N_A}, \qquad D = \tfrac{1}{3}\,\bar v\,\lambda`,
    where: [
      { sym: "\\mu", means: "viscosity of the gas", unit: "Pa s" },
      { sym: "k", means: "thermal conductivity of the gas", unit: "W/(m K)" },
      { sym: "D", means: "self-diffusivity: how fast molecules of one gas mix among themselves", unit: "m2/s" },
      { sym: "C_v", means: "molar heat capacity at constant volume", unit: "J/(mol K)" },
      { sym: "N_A", means: "Avogadro constant, the number of molecules in one mole", unit: "1/mol" },
      { sym: "\\lambda", means: "mean free path", unit: "m" },
      { sym: "u", means: "speed of the gas along the surface, in the derivation", unit: "m/s" },
      { sym: "y", means: "distance across the surface, in the derivation", unit: "m" },
    ],
    derivation: [
      { step: "Let one molecule in six fly straight up and one in six straight down.  In a second, \\( n\\,\\bar v/6 \\) cross each square meter each way." },
      { step: "Those from above last collided one free path higher, where the gas is faster by \\( \\lambda\\,\\mathrm{d}u/\\mathrm{d}y \\).  Those from below come from a place slower by the same amount.", eq: String.raw`\text{momentum flux} = \frac{n\,\bar v}{6}\,m\left(2\,\lambda\,\frac{\mathrm{d}u}{\mathrm{d}y}\right) = \tfrac{1}{3}\,n\,m\,\bar v\,\lambda\,\frac{\mathrm{d}u}{\mathrm{d}y}` },
      { step: "The factor in front of the gradient is the viscosity.  With the energy \\( C_v\\,T/N_A \\) of a molecule in place of its momentum the same count gives the conductivity, and with the fraction of filled molecules it gives the diffusivity." },
    ],
    note: `The third is worth a caution.  Counting all directions gives \\( n\\,\\bar v/4 \\) crossings and a mean height of \\( 2\\lambda/3 \\), and the same third.  A complete calculation for hard spheres multiplies it by ${f(FRONT.mu, 2)} for the viscosity, ${f(FRONT.k, 2)} for the conductivity and ${f(FRONT.D, 2)} for the self-diffusivity, because fast molecules carry more and a collision does not erase all that was carried.  The picture gives the right law and the wrong number in front.`,
    leadsTo: { tool: "local-balance", toolLabel: "Local balances and fluxes", stepTitle: "Three flux laws with one form", body: "The same three coefficients in the balances of a small volume." },
  },
  {
    n: 5,
    title: "Two surprises: what pressure and temperature do",
    body: "Is a thin gas less viscous than a dense one?  It seems obvious, and it is wrong.  Half the pressure means half the carriers.  But each one comes from twice as far, so it brings twice the difference.  The two cancel, and the density drops out of the formula.\n\n"
      + `The recorded discs show it: with half the molecules the viscosity is ${f(CHECKS.viscosityTwoDensities.value, 3)} ± ${f(CHECKS.viscosityTwoDensities.se!, 3)} of the first one.  For real nitrogen a measured coefficient says that 1 bar adds 0.07 % to the viscosity of a very thin gas.\n\n`
      + `The second surprise is temperature.  A hot gas is more viscous.  From 300 to 600 K the viscosity of nitrogen grows by a factor of ${f(twice, 2)}.  A liquid does the opposite: water goes from ${f(WATER_MU(293.15) * 1e3, 2)} mPa s at 20 °C to ${f(WATER_MU(353.15) * 1e3, 2)} at 80 °C.  In a liquid the molecules hold each other, and heat loosens the hold.  In a gas they carry, and heat makes them carry faster.\n\n`
      + `With hard spheres the factor would be \\( \\sqrt{2} \\) = ${f(Math.SQRT2, 2)}, from the speed alone.  The rest comes from the pull between molecules, which section 7 explains.\n\n`
      + "The same reasoning says that of two molecules with the same mass, the larger one makes the less viscous gas: it stops the others sooner.",
    formula: String.raw`\mu = \frac{2}{3\,\pi^{3/2}}\,\frac{\sqrt{m\,k_B\,T}}{d^2}`,
    where: [
      { sym: "\\mu", means: "viscosity of a gas of hard spheres in the simple picture", unit: "Pa s" },
      { sym: "m", means: "mass of one molecule", unit: "kg" },
      { sym: "d", means: "collision diameter", unit: "m" },
    ],
    derivation: [
      { step: "Put the free path and the mean speed, written for one molecule, in the viscosity of the last section.", eq: String.raw`\mu = \tfrac{1}{3}\,n\,m\,\sqrt{\frac{8\,k_B\,T}{\pi\,m}}\;\frac{1}{\sqrt{2}\,\pi\,d^2\,n}` },
      { step: "The number of molecules \\( n \\) stands once above and once below, and it cancels." },
    ],
    note: `The engine's viscosity is for a gas at low pressure, and at 100 bar it prints the value of 1 bar, without a warning.  For nitrogen near room temperature the first measured term alone would add 7 %.`,
    leadsTo: { tool: "film-coefficient", toolLabel: "Film coefficients", stepTitle: "Why gas films are poor", body: "What a small conductivity means for an exchanger with a gas on one side." },
  },
  {
    n: 6,
    title: "When the path is no longer short: the Knudsen number",
    body: "The picture asks that a molecule meets others long before it meets a wall.  Is that so in a real channel?  Compare the free path with the width of the channel.  Their ratio is the Knudsen number.\n\n"
      + "When it is small, below about 0.01, the gas is a continuum: viscosity and diffusivity mean what they always mean.  From about 0.01 to 0.1 the gas slips at the wall.  Between about 0.1 and 10 wall and neighbors count alike.  Above about 10 a molecule sees only walls, and the gas has stopped being a fluid in that channel.  The limits are habits, not laws.\n\n"
      + `The free path grows as the pressure falls: for nitrogen at ${T0} K, ${length(pathN2(1e5))} at 1 bar, ${length(pathN2(1e4))} at 0.10 bar, ${length(pathN2(100))} at 1 mbar and ${length(pathN2(0.1))} at a thousandth of that.  So a gas can be far from a continuum in two ways: in a very small pore, or at a very low pressure.\n\n`
      + "The column head of the figure is an ordinary vacuum column.  At 0.10 bar the path is still tens of thousands of times smaller than the pipe.  Ordinary pressure-drop equations hold there.",
    formula: String.raw`\mathrm{Kn} = \frac{\lambda}{L}`,
    where: [
      { sym: "\\mathrm{Kn}", means: "Knudsen number", unit: "-" },
      { sym: "\\lambda", means: "mean free path at the pressure of the channel", unit: "m" },
      { sym: "L", means: "width of the channel: the diameter of a pore or of a pipe", unit: "m" },
    ],
    note: "The engine's pellet model treats ordinary diffusion in the pores.  Where the Knudsen number of the pores is large, the case declares a measured effective diffusivity in its place.",
    defines: [{ id: "knudsen-number", name: "Knudsen number", terms: ["Knudsen number"] }],
    leadsTo: { tool: "thiele", toolLabel: "Catalyst pellet (Thiele modulus)", stepTitle: "Effective diffusivity", body: "How the diffusivity inside a pellet is found, and where a measured one takes its place." },
  },
  {
    n: 7,
    title: "What the simple picture misses: Chapman and Enskog",
    body: "Real molecules are not hard balls.  From a small distance they pull on each other, and only very close do they push.  What does the pull do to a flight?\n\n"
      + "The drawing below sends five molecules past a sixth one, each at another distance from a head-on hit.  In a cold gas even the ones that would have missed are pulled in and turned.  In a hot gas they are too fast to be held, and pass almost straight.  So a molecule looks larger to slow neighbors than to fast ones.\n\n"
      + "Chapman and Enskog, working apart about a century ago, summed the turns of all such paths over all the speeds of a gas.  The sum is a single number, the collision integral.  It is 1 for hard spheres, larger than 1 for a cold gas and smaller for a hot one.  As it falls with temperature, the viscosity rises faster than \\( \\sqrt{T} \\).\n\n"
      + "The temperature that counts is measured against the depth of the pull.  Each gas needs two constants, a size and a depth.  They were fitted to viscosities measured before 1962, so an agreement with a viscosity near room temperature shows a good fit, not a prediction.  For helium the depth was taken from quantum mechanics.\n\n"
      + `Few gases have such a pair of constants in a table.  Where a gas has none, they are estimated from its {@critical-point|critical point}, because the same pull that turns a flight also makes the gas condense: the depth divided by \\( k_B \\) is about the critical temperature divided by 1.26, and the size is about 0.81 times the cube root of the critical volume in cm³/mol.  The engine does this with a small correction for the shape.  At 25 °C it comes within ${f(chungWorst, 1)} % for ${CHUNG_PLAIN.length} of the gases held against reference values in section 9, and misses helium by ${f(Math.abs(AT25.gases.He!.deviation_Chung ?? 0), 0)} % and hydrogen by ${f(Math.abs(AT25.gases.H2!.deviation_Chung ?? 0), 0)} %, whose critical points obey quantum mechanics.\n\n`
      + `The formula is the first approximation of the theory.  For hard spheres the complete solution is only 1.6 % higher.`,
    formula: String.raw`\mu = 2.6693\times 10^{-6}\,\frac{\sqrt{M_g\,T}}{\sigma^2\,\Omega}, \qquad T^* = \frac{k_B\,T}{\varepsilon}`,
    where: [
      { sym: "\\mu", means: "viscosity of a gas at low pressure", unit: "Pa s" },
      { sym: "M_g", means: "molar mass, in grams for this formula", unit: "g/mol" },
      { sym: "\\sigma", means: "size of the molecule: the distance at which pull and push cancel, in units of 10⁻¹⁰ m", unit: "Å" },
      { sym: "\\Omega", means: "collision integral of the viscosity: 1 for hard spheres", unit: "-" },
      { sym: "T^*", means: "temperature measured against the depth of the pull", unit: "-" },
      { sym: "\\varepsilon", means: "depth of the pull between two molecules", unit: "J" },
      { sym: "k_B", means: "Boltzmann constant", unit: "J/K" },
    ],
    derivation: [
      { step: `Nitrogen at ${T0} K by hand.  Divided by Boltzmann's constant, the depth of its pull is ${g(REC.N2.epsOverK, 3)} K.  So the reduced temperature is ${T0}/${REC.N2.epsOverK} = ${f(Ts, 3)}, and the fit of the collision integral gives ${f(om, 4)} there.` },
      { step: `With a molar mass of ${REC.N2.M} g/mol and a size of ${REC.N2.sigma_A}, the formula gives ${e(COLL.gases.N2.ChapmanEnskog, 3)} Pa s.  Example 7 writes out each step.` },
    ],
    defines: [{ id: "collision-integral", name: "Collision integral", terms: ["collision integral"] }, { id: "chapman-enskog", name: "Chapman and Enskog's theory", terms: ["Chapman and Enskog"] }],
    leadsTo: { tool: "dimensionless-groups", toolLabel: "Dimensionless groups", stepTitle: "Prandtl, Schmidt and Lewis numbers: ratios of properties", body: "Viscosity, conductivity and diffusivity share one cause in a gas, so their ratios are close to one." },
  },
  {
    n: 8,
    title: "Heat inside the molecule, and the diffusivity of a pair",
    body: "A helium atom carries one kind of energy: that of its flight.  For such a gas the theory fixes the conductivity once the viscosity is known, with nothing left to fit.\n\n"
      + "Fast molecules carry more energy, and they also fly more often across the surface.  That is why the factor for the conductivity is so much larger than one.\n\n"
      + "A nitrogen molecule also turns, and carbon dioxide turns and vibrates.  That energy travels too, but more slowly, because it is not tied to speed.  The Eucken correction adds it to the energy of the flight, and two recipes for it are in use.  Eucken let the internal energy travel with the flow of momentum.  The modified form lets it travel with diffusion, which is about a third faster.  The engine has both, and they differ by up to 11 % for the gases of the figure.\n\n"
      + "For the diffusivity of a pair of different gases the engine uses a correlation, Fuller's, fitted to measured values of many pairs.  It keeps what the theory teaches, that the diffusivity falls with the pressure and rises with temperature, and takes the exponent 1.75 from the measurements.",
    formula: String.raw`k = \frac{15}{4}\,\frac{R}{M}\,\mu \quad\text{(one atom)}, \qquad k = \frac{\mu\,R}{M}\left[\frac{15}{4} + 1.32\left(\frac{C_p}{R} - \frac{5}{2}\right)\right]`,
    where: [
      { sym: "k", means: "thermal conductivity of the gas", unit: "W/(m K)" },
      { sym: "\\mu", means: "viscosity of the gas at the same temperature", unit: "Pa s" },
      { sym: "C_p", means: "molar heat capacity at constant pressure", unit: "J/(mol K)" },
      { sym: "M", means: "molar mass", unit: "kg/mol" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
    ],
    note: `The first form of Eucken has 1 in place of 1.32.  For a gas of single atoms \\( C_p/R \\) is 5/2, the second term is zero and both forms are the same.  The {@prandtl-number|Prandtl number} of nitrogen comes out as ${f(prandtl("N2", kEucken("N2")), 2)} with the first form and ${f(prandtl("N2", (kEucken("N2") * (3.75 + 1.32 * (cpR("N2") - 2.5))) / (cpR("N2") + 1.25)), 2)} with the second.`,
    defines: [{ id: "eucken-correction", name: "Eucken correction", terms: ["Eucken correction"] }],
    leadsTo: { tool: "diffusion-and-films", toolLabel: "Diffusion and films", stepTitle: "Why 10⁻⁵ in a gas", body: "Fuller's correlation worked by hand, and nine pairs held against measured values." },
  },
  {
    n: 9,
    title: "Held against reference values, alone and in mixtures",
    body: "How good are these numbers?  Eight gases can be held against the best values known.  The viscosity of helium is one of them, and it was not measured: it was calculated from first principles, better than any instrument reads it.  The others were measured against helium in the same apparatus.\n\n"
      + `At 25 °C the engine is within ${f(Math.max(...Object.values(AT25.gases).map((q) => Math.abs(q.deviation_ChapmanEnskog ?? 0))), 1)} % for every gas of the table.  That is a test of the fit, since the constants came from viscosities.\n\n`
      + `Hot gases show the age of the constants.  For argon the engine is ${f(-hotAr.mu.deviation, 1)} % low at ${f(hotAr.T, 0)} K and ${f(-hottest.mu.deviation, 1)} % low at ${f(hottest.T, 0)} K.  The form of the theory is right, and the constants of 1962 are old.\n\n`
      + "Two tests ask for something that was never fitted.  The first is the conductivity of helium and argon: at 300 K it is within 1 %.  The second is a mixture of the two.  A mixture rule of Wilke takes only the pure viscosities, and it finds the strange fact that half helium and half argon is more viscous than either.  A collision with a light atom hardly turns a heavy one, so helium adds carriers of its own while slowing argon's little.\n\n"
      + "So a mixture of gases needs nothing fitted to the pair: two molecules meet in empty space, and their masses and sizes tell what happens.  A liquid is different.  Each molecule is always held by several neighbors, and how strongly water holds an alcohol cannot be read from water alone and alcohol alone.  A rule for the viscosity of a liquid mixture needs one more number for each pair, and that number is measured.\n\n"
      + `For the conductivity of the same mixture the rule is not good: the equal mixture comes out ${f(eq.kappa.deviation, 1)} % too high.  The rule weighs the two gases for heat with the same factors as for momentum, and that is the first suspect.  The question is still open.`,
    formula: String.raw`\mu_\mathrm{mix} = \sum_i \frac{y_i\,\mu_i}{\sum_j y_j\,\phi_{ij}}`,
    where: [
      { sym: "\\mu_\\mathrm{mix}", means: "viscosity of the mixture", unit: "Pa s" },
      { sym: "\\mu_i", means: "viscosity of pure gas i at the same temperature", unit: "Pa s" },
      { sym: "y_i", means: "mole fraction of gas i", unit: "-" },
      { sym: "y_j", means: "mole fraction of gas j", unit: "-" },
      { sym: "\\phi_{ij}", means: "how much gas j gets in the way of gas i, from the two masses and the two viscosities; 1 for two equal gases", unit: "-" },
    ],
    note: `The authors of the reference values state ${NOBLE.accuracy.muPure} % for the viscosity of the pure noble gases, ${NOBLE.accuracy.muMixture} % for that of their mixtures and ${NOBLE.accuracy.kappa} % for the conductivity.`,
    leadsTo: { tool: "property-origins", toolLabel: "Origin of property data", stepTitle: "Measured, correlated and estimated values", body: "What it means for any property to be measured, fitted or estimated." },
  },
  {
    n: 10,
    title: "Where it stops",
    body: "The theory is for a dilute gas: molecules that fly far, meet two at a time and are round.  Six things break it.\n\n"
      + "A dense gas.  Near the {@critical-point|critical point}, or at a hundred bar, molecules are always near each other.  The viscosity then rises with pressure, and the engine's value does not.\n\n"
      + `Molecules with a charge at one end.  Water, ammonia and alcohols pull harder from one side.  For steam at ${POLAR.T} K two methods of the engine give ${uPas(POLAR.ChapmanEnskog)} and ${uPas(POLAR.Chung)} µPa s, far apart.  Neither of them takes that charge into account, so neither is to be trusted there.\n\n`
      + "Molecules that travel in pairs.  Acetic acid vapor at its boiling point is largely made of double molecules held by hydrogen bonds.  The mass, the size and the number of carriers are then all wrong, unless the pairs are counted as a gas of their own.\n\n"
      + "Very light molecules in the cold.  Hydrogen and helium at a few tens of kelvin follow quantum mechanics.\n\n"
      + "A channel as narrow as the path.  That is the Knudsen number of section 6.\n\n"
      + "A hot gas with old constants.  Section 9 shows several per cent above 600 K.\n\n"
      + `What to keep: near room temperature and at low pressure the viscosity of a simple gas is good to about 2 %, and the conductivity of a gas of single atoms to 1 %.  For other gases the conductivity is less sure: two accepted recipes differ by up to 11 %, and this chapter has read no measured value to choose between them.  A measured value, where one exists, is worth more than any of these.`,
  },
];

export const KINETIC_LIMITS = [
  { id: "discs", title: "The moving drawings are not the engine", body: "They are recorded simulations of discs in a plane, of spheres in a box and of two molecules.  They were run once, compared with theory, and are only replayed here.  Their numbers in front differ from those of a real gas." },
  { id: "fitted", title: "Near room temperature the viscosities are a fit", body: "The two constants of each gas were fitted to viscosities measured before 1962.  Only the conductivities of helium and argon and the mixture test the theory with something it had not seen." },
  { id: "reference", title: "No measured conductivity of a many-atom gas", body: "For nitrogen, hydrogen, methane and carbon dioxide the figure compares two recipes with each other.  No reference value was read for them." },
  { id: "low-pressure", title: "Low pressure only", body: `The engine's transport properties of a gas do not change with pressure, except the diffusivity.  A run at ${f(PRESSURE.P[2]! / 1e5, 0)} bar prints the value of 1 bar.` },
] as const;

