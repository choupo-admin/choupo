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
  extractorHardwareLesson -- the text of the chapter `extractor-hardware`
  (BACKLOG C218, C219; design docs/design/c218-extractor-hardware.md).  From
  ideal extraction stages to a vessel: which liquid becomes drops, one drop,
  many drops, flooding, diameter, area, height, settlers, and the choice.
  The numbers of the cards come from extractorHardwareTable.json;
  tests/extractorHardware.test.ts holds the words of the sections to its rows.
\*---------------------------------------------------------------------------*/

import {
  DESIGN, HETS_HIGH, HETS_LOW, cascade, drop, f, g, pct, phiFlood, run,
} from "./extractorHardwareFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const EXTRACTOR_TITLE = "Extractor hardware";

export const EXTRACTOR_OPENING = "Every hour 10 tonnes of water with 20 % of acetic acid have to be cleaned.  A calculation says that 20 tonnes of solvent and five ideal stages take out 99.5 % of the acid.  Nobody can order five ideal stages.  "
  + "How wide must the column be, so that drops of solvent still rise against the water?  How tall must it be?  And when is a row of stirred boxes the better machine?";

export const EXTRACTOR_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What the stage model never asks",
    body: "An {@equilibrium-stage|ideal stage} is a box with two streams in and two streams out.  Inside, the two liquids are stirred until as much acid moves one way as the other.  Then they are left to part.  The two liquids that leave are in equilibrium.  The drawing above shows such a box as a stirred part with a quiet part behind it.\n\n"
      + "One box is not enough here.  So five stand in a row, and the liquids go through them in opposite directions, in {@countercurrent-contact|countercurrent contact}.  The example is acetic acid in water.  The solvent is methyl isobutyl ketone, MIBK, a light liquid that hardly mixes with water.  The solvent that leaves with the acid is the extract, and the water that leaves is the raffinate.\n\n"
      + "The figure shows the {@recovery|recovery} of the acid against the number of ideal stages.  From two to four stages the curve climbs fast.  The fifth stage adds 0.4 points, the sixth 0.1, and after seven the curve is flat below 99.8 %.  The solvent is used again and again, and it comes back with 0.1 % of acid in it.  Water cannot get cleaner than such a solvent allows.  There is a gap at eight stages: that calculation did not converge, so no result was accepted for 8.\n\n"
      + "Five stages are a number and not a machine.  A column is not made of boxes.  There the question is how many meters of it do the work of one ideal stage.  This length is called the HETS, and the number of stages times the HETS is the height.  The diameter comes from another question: how fast can drops rise before the column chokes?  The chapter first finds the diameter, in sections 2 to 6, and then the height.  A small drawing of the column fills up on the way.",
    note: "In the engine: unit extractor, case extract03_acetic_acid_mibk_perry with every flow a hundred times larger, at 25 °C.",
    leadsTo: { tool: "hunter-nash", toolLabel: "Liquid-liquid extraction (Hunter-Nash)", stepTitle: "Cascade of extraction stages",
      body: "That chapter teaches the triangular diagram of water, acid and solvent, and draws the stages of a cascade on it one by one." },
  },
  {
    n: 2,
    title: "Which liquid becomes drops",
    defines: [{ id: "dispersed-phase", name: "Dispersed phase and continuous phase", terms: ["dispersed phase", "continuous phase"] }],
    body: "Shake oil and water in a bottle.  One of the two breaks into drops, and the other one stays in one piece around them.  The liquid of the drops is the dispersed phase, the other one is the continuous phase.  Drops are wanted, because the acid can cross only where the two liquids touch.\n\n"
      + "One word is needed for the size of the crowd.  Think of 100 liters taken out of the working column.  The liters of drops among them are the {@drop-holdup|holdup}, written as a share: 12 liters are a holdup of 0.12.\n\n"
      + "In a column the engineer can choose.  The figure shows both choices.  On the left the light solvent enters at the bottom as drops, rises through the water, and the drops join at the top.  On the right the water enters at the top as drops and falls through the solvent.  Look at the flat line, the interface.  It lies at the end where the drops arrive and join.\n\n"
      + "The first rule is to disperse the larger flow.  Here the solvent phase is 28.6 m³/h at the feed end and the water 9.9 m³/h.  More drops in the same column mean more surface.  At half of what the column can pass, the holdup is 11.5 % with solvent drops and 6 % with water drops.  For drops of 2 mm this is 345 m² or 181 m² of surface in each cubic meter.\n\n"
      + "The second rule can overrule the first: the continuous phase should be the liquid that wets the plates and the walls.  A liquid that wets a metal spreads on it.  Its drops touch a plate, run together into a film and flow off as one sheet, and their surface is lost.  If the other liquid wets the plate, it already covers it, and the drops slide past and stay drops.  In one study of pulsed columns quoted by Burkhart, the usual relation between holdup and velocity failed exactly when the drops wetted the plates.",
    formula: String.raw`a = \frac{6\,\varphi}{d}`,
    where: [
      { sym: "a", means: "Surface of the drops in a cubic meter of column.", unit: "m2/m3" },
      { sym: "\\varphi", means: "Share of the column filled by drops, the holdup.", unit: "m3/m3" },
      { sym: "d", means: "Diameter of the drops.", unit: "m" },
    ],
  },
  {
    n: 3,
    title: "One drop: buoyancy against drag",
    body: "A drop of solvent in water is a balloon in air.  It is lighter than the liquid it pushes aside, so it rises.  It speeds up until the drag of the water balances the push.  From then on its speed is constant, the {@terminal-velocity|terminal velocity}.\n\n"
      + "For a very small drop the balance has a short answer, {@stokes-law|Stokes' law}: the speed grows with the square of the diameter.  A drop of 0.1 mm rises 1 mm in a second.  A drop twice as large rises four times as fast.\n\n"
      + "This cannot go on.  A larger drop is faster, throws the water aside and leaves a wake, and the wake costs extra drag.  The {@reynolds-number|Reynolds number} says when that begins.  At 2 mm Stokes' law promises 410 mm/s, and the full drag law gives 70 mm/s.  The short formula is wrong by a factor of 5.8, for drops of an everyday size.\n\n"
      + "Both axes of the figure are {@logarithmic-scale|logarithmic}.  The straight line is Stokes' law, the curve is the full law.  They lie together up to 0.2 mm and then part.  The curve is drawn for hard spheres.  A clean drop is a little faster, because the liquid inside it turns.  A trace of soap stops that motion, and a large drop flattens and wobbles.\n\n"
      + "The engine gives the flows, the densities and the viscosities of the two liquids.  It sizes no extractor.  From here on the velocities, diameters and volumes are arithmetic of this page on those values.",
    derivation: [
      { step: "The push is the weight of the water displaced less the weight of the drop.  The drag is a coefficient times the front area times the pressure of the flow:", eq: String.raw`\frac{\pi}{6}\,d^3\,\Delta\rho\,g = C_\mathrm{D}\,\frac{\pi}{4}\,d^2\,\frac{\rho_\mathrm{c}\,u^2}{2}` },
      { step: "Very small drops have \\(C_\\mathrm{D} = 24/\\mathrm{Re}\\).  Put it in, and one velocity cancels:", eq: String.raw`u_\mathrm{Stokes} = \frac{\Delta\rho\,g\,d^2}{18\,\mu_\mathrm{c}}` },
    ],
    formula: String.raw`\begin{gathered}u = \sqrt{\frac{4\,g\,d\,\Delta\rho}{3\,C_\mathrm{D}\,\rho_\mathrm{c}}} \\[4pt] C_\mathrm{D} = \frac{24}{\mathrm{Re}}\left(1 + 0.15\,\mathrm{Re}^{0.687}\right) \\[4pt] \mathrm{Re} = \frac{\rho_\mathrm{c}\,u\,d}{\mu_\mathrm{c}}\end{gathered}`,
    where: [
      { sym: "u", means: "Terminal velocity of one drop.", unit: "m/s" },
      { sym: "u_\\mathrm{Stokes}", means: "The same from Stokes' law.", unit: "m/s" },
      { sym: "g", means: "Acceleration of gravity, 9.81.", unit: "m/s2" },
      { sym: "d", means: "Diameter of the drop.", unit: "m" },
      { sym: "\\pi", means: "Circumference of a circle over its diameter, 3.14." },
      { sym: "\\Delta\\rho", means: "Difference of the two densities.", unit: "kg/m3" },
      { sym: "C_\\mathrm{D}", means: "Drag coefficient of a sphere, for Re below 1000." },
      { sym: "\\rho_\\mathrm{c}", means: "Density of the continuous phase.", unit: "kg/m3" },
      { sym: "\\mu_\\mathrm{c}", means: "Viscosity of the continuous phase.", unit: "Pa s" },
      { sym: "\\mathrm{Re}", means: "Reynolds number of the drop." },
    ],
    leadsTo: { tool: "fluidised-beds", toolLabel: "Fluidized beds", stepTitle: "Terminal velocity and the regime boundaries",
      body: "That section works the same balance for solid particles in a gas." },
  },
  {
    n: 4,
    title: "Many drops: holdup and slip",
    defines: [
      { id: "drop-holdup", name: "Holdup of the drops", terms: ["holdup of the drops"] },
      { id: "slip-velocity", name: "Slip velocity", terms: ["slip velocity", "slip velocities"] },
      { id: "characteristic-velocity", name: "Characteristic velocity of the drops", terms: ["characteristic velocity of the drops"] },
    ],
    body: "On a crowded stair everybody walks more slowly.  Drops in a column do too.  The holdup says how dense the crowd is.  Two velocities say how fast it moves.\n\n"
      + "The superficial velocity is the volume flow divided by the whole cross-section, as if that liquid were alone.  The holdup of the drops is \\(\\varphi\\).  They have only that share of the cross-section, so they really move at \\(V_\\mathrm{d}/\\varphi\\).  The water moves the other way at \\(V_\\mathrm{c}/(1 - \\varphi)\\).  The two pass each other at the sum, the slip velocity.\n\n"
      + "The more drops, the smaller the slip.  The simplest relation goes back to Gayler, Roberts and Pratt and is given by Burkhart: the slip is proportional to the free share \\(1 - \\varphi\\).  Its constant is the characteristic velocity of the drops, \\(V_\\mathrm{K}\\).  This is their speed when they are few and the water stands still.\n\n"
      + "Does this hold in a real column?  The left panel sets it beside seven measured runs with one rotor speed and different flows.  One value, 18 mm/s, gives back all seven holdups within 10 %.  A point on the diagonal would be exact.  The right panel shows what one value cannot do.  From 140 to 200 turns per minute the characteristic velocity falls from 26 to 15 mm/s.  It belongs to one pair of liquids in one machine at one speed.",
    formula: String.raw`\frac{V_\mathrm{d}}{\varphi} + \frac{V_\mathrm{c}}{1 - \varphi} = V_\mathrm{K}\,(1 - \varphi)`,
    where: [
      { sym: "V_\\mathrm{d}", means: "Superficial velocity of the drops: their volume flow over the cross-section.", unit: "m/s" },
      { sym: "V_\\mathrm{c}", means: "Superficial velocity of the continuous phase.", unit: "m/s" },
      { sym: "\\varphi", means: "Holdup: the share of the volume filled by drops." },
      { sym: "V_\\mathrm{K}", means: "Characteristic velocity of the drops.", unit: "m/s" },
    ],
    note: "Measured values: Table 1 of Torkaman and co-workers (2024), a stirred column 113 mm wide with drops of kerosene in a nitrate solution, another pair than that of this chapter.  The slip is recomputed from the printed flows and holdups.",
  },
  {
    n: 5,
    title: "Flooding is the top of a curve",
    defines: [{ id: "extractor-flooding", name: "Flooding of an extractor", terms: ["flooding of an extractor"] }],
    body: "Send more solvent into the column.  The drops crowd, and with more drops on the way, more of them arrive at the top each second.  But crowded drops are slow drops.  At some holdup the second effect wins, and a denser crowd carries less.\n\n"
      + "The figure shows this for a characteristic velocity of 50 mm/s.  The horizontal axis is the holdup, the vertical one the flow of drops that the column passes.  The flow of the other liquid is kept constant along each curve.  The dot is the top.  A column works on the left of it.\n\n"
      + "Ask for more than the top, and no holdup can carry it.  Drops enter faster than they leave.  They pile up, fill the column and go out at the wrong end with the other liquid.  This is the flooding of an extractor.\n\n"
      + "Move the control.  The more liquid runs against the drops, the lower the top and the further to the left.  Its place on the horizontal axis follows from one number only, the ratio of the two flows.  The densities, the drop size and the rotor act through \\(V_\\mathrm{K}\\), which stretches the curve upward and does not move the top sideways.\n\n"
      + "The top is derived from the relation of section 4.  It was not measured here.  Burkhart also names authors for whom \\(V_\\mathrm{K}\\) did not stay constant when the drops crowd.  A design therefore stays well below the top.",
    derivation: [
      { step: "Solve the relation of section 4 for the flow of drops:", eq: String.raw`V_\mathrm{d} = V_\mathrm{K}\,\varphi\,(1 - \varphi) - \frac{\varphi}{1 - \varphi}\,V_\mathrm{c}` },
      { step: "At the top the derivative with respect to \\(\\varphi\\) is zero:", eq: String.raw`V_\mathrm{K}\,(1 - 2\,\varphi_\mathrm{f}) = \frac{V_\mathrm{cf}}{(1 - \varphi_\mathrm{f})^2}` },
      { step: "Put \\(V_\\mathrm{cf}\\) back into the first line to get \\(V_\\mathrm{df}\\).  Divide the two velocities, \\(R = V_\\mathrm{cf}/V_\\mathrm{df}\\).  A quadratic equation for the holdup is left, and \\(V_\\mathrm{K}\\) has gone:", eq: String.raw`(1 - 2\,\varphi_\mathrm{f})(1 - \varphi_\mathrm{f}) = 2\,R\,\varphi_\mathrm{f}^2` },
    ],
    formula: String.raw`\begin{gathered}\varphi_\mathrm{f} = \frac{2}{3 + \sqrt{1 + 8\,R}} \\[4pt] V_\mathrm{df} = 2\,V_\mathrm{K}\,\varphi_\mathrm{f}^2\,(1 - \varphi_\mathrm{f}) \\[4pt] V_\mathrm{cf} = V_\mathrm{K}\,(1 - 2\,\varphi_\mathrm{f})(1 - \varphi_\mathrm{f})^2\end{gathered}`,
    where: [
      { sym: "\\varphi_\\mathrm{f}", means: "Holdup at flooding." },
      { sym: "R", means: "Ratio of the flows, continuous phase over drops." },
      { sym: "V_\\mathrm{df}", means: "Superficial velocity of the drops at flooding.", unit: "m/s" },
      { sym: "V_\\mathrm{cf}", means: "Superficial velocity of the continuous phase at flooding.", unit: "m/s" },
      { sym: "V_\\mathrm{K}", means: "Characteristic velocity of the drops.", unit: "m/s" },
    ],
    leadsTo: { tool: "packing-correlations", toolLabel: "Packings", stepTitle: "Pressure drop, holdup and the flood point",
      body: "A packed column with gas and liquid floods as well.  There the falling liquid is held up by the gas." },
  },
  {
    n: 6,
    title: "A diameter that is a range",
    body: "A column gets a margin below flooding.  The usual step is to declare a part of the flooding flow, here one half.  One report in the review of Geier and Browne asks for the same half of the capacity for pulsed columns in a plant.\n\n"
      + "Then the diameter follows from a division.  The flow of drops, over the velocity allowed, is the cross-section.\n\n"
      + "The weak link is the characteristic velocity.  No measured value for acetic acid, water and MIBK was found, so the page declares three.  100 mm/s is the speed of a single drop of 3 mm, as in an empty column.  20 mm/s is the order of size of the stirred column of section 4.  50 mm/s lies between.  At half of flooding these give 1.0, 1.4 and 2.3 m.\n\n"
      + "The answer is this range, 1.0 to 2.3 m.  Picking one diameter from it would claim a knowledge that is not there.\n\n"
      + "A second route checks the range.  Geier and Browne list small test columns run with these very liquids.  In their best runs they passed 10 to 40 tonnes in an hour through each square meter.  At those loads the 30 tonnes of this example would need 1.0 to 1.9 m.  The bar beside the figure shows it, and it lies inside the range.\n\n"
      + "In the figure itself the diameter falls as the characteristic velocity grows, with its square root.  Drops five times slower need a column 2.2 times wider.  The dashed curve is for water as drops.  That column is narrower, but it holds about half the surface in each cubic meter.  The control changes the part of flooding.  It moves the curves far less than the characteristic velocity does.  The machine decides how fast the drops are, and with that the diameter.",
    formula: String.raw`\begin{gathered}S = \frac{Q_\mathrm{d}}{\beta\,V_\mathrm{df}} \\[4pt] D = \sqrt{\frac{4\,S}{\pi}}\end{gathered}`,
    where: [
      { sym: "S", means: "Cross-section of the column.", unit: "m2" },
      { sym: "\\pi", means: "Circumference of a circle over its diameter, 3.14." },
      { sym: "Q_\\mathrm{d}", means: "Volume flow of the liquid that forms the drops.", unit: "m3/s" },
      { sym: "\\beta", means: "Declared part of the flooding flow." },
      { sym: "V_\\mathrm{df}", means: "Superficial velocity of the drops at flooding.", unit: "m/s" },
      { sym: "D", means: "Diameter of the column.", unit: "m" },
    ],
  },
  {
    n: 7,
    title: "Stirring: more surface, less capacity",
    body: "Free drops are fast, and fast drops make a narrow column.  Why stir at all?  Because the acid crosses a surface.  Cut every drop into eight of half the diameter, and the same solvent has twice the surface.\n\n"
      + "The four runs with the same flows and four rotor speeds show what stirring does.  From 140 to 200 turns per minute the drops shrink from 2.4 to 1.9 mm.  They also stay longer, so the holdup nearly doubles.  Together the surface grows 2.3 times, and the metal extracted rises from 72 to 95 %.\n\n"
      + "The price stands in the other panel.  The characteristic velocity falls by 41 %.  The same column now floods at 41 % less flow, or it must be 30 % wider for the same flow.  Follow the two lines from left to right: one climbs, the other falls.\n\n"
      + "This is the trade in every stirred extractor.  Stirring buys height and pays with diameter.  The figure does not show the best speed, because that depends on what height and diameter cost.  It shows that no speed is good for both.",
    leadsTo: { tool: "one-flux-many-units", toolLabel: "Mass-transfer coefficients", stepTitle: "Two-film model of the interfacial flux",
      body: "Surface is one factor of the acid that crosses.  That section builds the other one, the coefficient." },
  },
  {
    n: 8,
    title: "Height: how much machine is one stage?",
    defines: [
      { id: "hets", name: "HETS (height equivalent to a theoretical stage)", terms: ["HETS", "height equivalent to a theoretical stage"] },
      { id: "interfacial-tension", name: "Interfacial tension", terms: ["interfacial tension", "interfacial tensions"] },
    ],
    body: "An ideal stage is a promise, and each machine keeps a part of it.  A mixer with its settler comes close: the review of Geier and Browne quotes one test with 75 % of a stage and another one with up to 99 %.  Five ideal stages are then six or seven real ones.  A plain plate with holes, without a pulse or a stirrer, gave 2 to 15 %.  With such plates five stages need 34 to 250 of them.\n\n"
      + "A stirred or pulsed column is not made of boxes, and its measure is the HETS of section 1.  The height is the number of stages times the HETS.  The engine does this product when a case declares the value, and it asks where the value comes from.\n\n"
      + "That question matters.  The figure shows values from the same review for test columns with the liquids of this chapter, 0.06 to 0.25 m.  Two of them are one type of column: a stage takes 0.06 m in the one 25 mm wide and 0.23 m in the one 305 mm wide.  With other liquids, in the fold below the figure, a stage takes up to 3.8 m.  A HETS belongs to one pair of liquids in one machine of one size.\n\n"
      + "At their best these small columns would hold five stages in 0.3 to 1.3 m.  A column 1 or 2 m wide needs more, because the liquids also mix along the height.  The page declares 0.5 m for a stage, about twice the value of the widest test column.\n\n"
      + "One property tells much about a pair: the interfacial tension, the work that a square meter of new surface between the two liquids costs.  Toluene and water have 35.4 mN/m, butyl acetate and water 13.5.  Where the tension is low, stirring makes small drops and much surface.  The same small drops settle slowly.\n\n"
      + "The value has to be measured.  It is tempting to subtract the surface tensions that the two liquids have against their vapor.  For water and toluene that gives about 44 mN/m, and the measured value is 35.4.",
    formula: String.raw`\begin{gathered}H = N\,\mathrm{HETS} \\[4pt] L = \sqrt{\frac{\sigma}{\Delta\rho\,g}}\end{gathered}`,
    where: [
      { sym: "H", means: "Height of the column between the two ends.", unit: "m" },
      { sym: "N", means: "Number of ideal stages." },
      { sym: "\\mathrm{HETS}", means: "Height that does the work of one ideal stage.", unit: "m" },
      { sym: "L", means: "Length at which buoyancy and interfacial tension are of the same size: a scale for the largest drop.", unit: "m" },
      { sym: "\\sigma", means: "Interfacial tension.", unit: "N/m" },
      { sym: "\\Delta\\rho", means: "Difference of the two densities.", unit: "kg/m3" },
      { sym: "g", means: "Acceleration of gravity.", unit: "m/s2" },
    ],
    note: "In the engine: the keys hets and hetsSource of the unit extractor.  The height is their product with the number of stages.",
    leadsTo: { tool: "equilibrium-or-rate-based", toolLabel: "Equilibrium-stage and rate-based column models", stepTitle: "HETP of a packed bed",
      body: "The same measure for a packed distillation column, and why it is no constant there either." },
  },
  {
    n: 9,
    title: "Settling, and the choice of the machine",
    defines: [{ id: "mixer-settler", name: "Mixer-settler", terms: ["mixer-settler", "mixer-settlers"] }],
    body: "In a salad dressing left to stand the large drops clear in seconds and the haze stays.  A mixer-settler is that experiment made into a machine: a stirred box makes drops, and a quiet box behind it waits until they have joined.\n\n"
      + "The figure shows the time that a drop needs to rise half a meter.  A drop of 0.5 mm needs half a minute, one of 0.05 mm more than half an hour.  Hard stirring is paid twice, in the mixer and again in the settler.\n\n"
      + "Now compare.  Settlers that wait for drops of 0.1 mm hold 5.4 m³ each, and seven of them 38 m³.  A stirred column of 2.3 m with a declared HETS of 0.5 m holds 10 m³.  The row of boxes is larger and full of solvent.  In exchange it is low, and its stages are nearly ideal.\n\n"
      + "The first table gives the usual rules with their exceptions.  Two more warnings belong to every machine.  With less solvent the two liquids become more alike: their densities differ by 168 kg/m³ here, and by 152 with half the solvent.  The difference vanishes where the {@tie-line|tie lines} end, at the plait point.  And the direction of the transfer counts.  In one system quoted by Burkhart the drops were 2.6 times faster when the solute left the solvent, because then the drops joined more easily.\n\n"
      + "So the answer to the opening is a range and a list.  A column with solvent as drops would be 1.0 to 2.3 m wide.  Its height is five times a HETS, which was at most 0.25 m in small columns and will be larger in a wide one.  The second table is the list to take to a pilot plant.",
  },
];

export const EXTRACTOR_LIMITS: readonly LessonLimit[] = [
  { id: "page-vessel", title: "The vessel is the page's",
    body: "Drop velocities, flooding, diameters and settlers are arithmetic of the page.  The engine computes the cascade, the densities and the viscosities.  Its only step toward a vessel is the product of the stages and a declared HETS." },
  { id: "hard-spheres", title: "Drops as hard spheres",
    body: "The rise of a drop uses the drag law of a rigid sphere.  Motion inside the drop, surface-active traces and the wobble of large drops are left out, and no measurement in this chapter tests the values." },
  { id: "one-column", title: "One measured column, another pair of liquids",
    body: "The relation between slip and holdup is held to seven runs of one stirred column with kerosene drops in a nitrate solution.  The three characteristic velocities for MIBK and water are declared.  The flooding point is derived and was not measured." },
  { id: "predicted-equilibrium", title: "Predicted equilibrium",
    body: "The compositions come from {@unifac|UNIFAC}.  Beside measured tie lines it puts too much acid and too much water into MIBK, 7.4 % of water by mass in this extract.  The real system needs more stages or solvent, and the flow of the solvent phase is a little too large here." },
  { id: "old-review", title: "Heights and loads of small columns",
    body: "The test columns with MIBK, water and acetic acid were 25 to 305 mm wide.  The review of 1977 lists only their best results, and it leaves out the ratio of the flows.  The other heights and the stage efficiencies were measured with other liquids." },
  { id: "one-end", title: "One end, no mixing along the column",
    body: "The column is sized at the feed end, where both flows are largest.  In a wide column the liquids also mix along the height, which makes a real HETS larger than that of a narrow pilot column." },
];

export function extractorQuiz(): QuizQuestion[] {
  const small = drop(0.1), two = drop(2), r1 = run(1), r4 = run(4);
  return [
    { id: "extractor-flood", steps: [5], origins: ["page"],
      q: "What happens when an extraction column floods?",
      options: ["the column fills with liquid", "drops enter faster than they can leave, and they go out with the other liquid", "all drops join into one layer and the flow stops", "the two liquids dissolve in each other"], correct: 1,
      feedback: "A column is always full of liquid.  At flooding no holdup lets the drops through as fast as they come, so they pile up.",
      hint: "What lies above the top of the curve?", hintStep: 5 },
    { id: "extractor-stokes", steps: [3], origins: ["page"],
      q: "A very small drop is replaced by one of twice the diameter. How much faster does it rise?",
      options: ["twice", "eight times", "at the same speed", "four times"], correct: 3,
      feedback: "The push grows with the cube of the diameter, the drag of a slow flow with the diameter.  Their ratio leaves the square.",
      hint: "How does the diameter enter Stokes' law?", hintStep: 3 },
    { id: "extractor-wrong", steps: [3], origins: ["engine", "page"],
      q: "Stokes' law is used for a drop of 2 mm of the solvent in water. How far off is it?",
      options: [`about ${f(two.stokes / two.u, 0)} times too fast`, "about 10 % too fast", "about 10 % too slow", "it is exact, because the drop is a sphere"], correct: 0,
      feedback: `Stokes' law gives ${f(two.stokes, 0)} mm/s and the full drag law ${f(two.u, 0)}.  At 0.1 mm the two are ${g(small.stokes, 3)} and ${g(small.u, 3)} mm/s.`,
      hint: "Compare the line and the curve at 2 mm.", hintStep: 3 },
    { id: "extractor-stir", steps: [7], origins: ["reference", "page"],
      q: "The rotor of a stirred column is turned faster. What happens?",
      options: ["more surface and more capacity", "less surface and more capacity", "more surface and less capacity", "nothing, the flows decide"], correct: 2,
      feedback: `In the measured column the surface grew from ${f(r1.area, 0)} to ${f(r4.area, 0)} m²/m³ and the characteristic velocity fell from ${f(r1.VK, 0)} to ${f(r4.VK, 0)} mm/s.`,
      hint: "Are smaller drops faster or slower?", hintStep: 7 },
    { id: "extractor-phi", steps: [5], origins: ["page"],
      q: "Two columns run with the same ratio of the flows. In one of them the densities differ twice as much. At which holdup do they flood?",
      options: ["at the same holdup", "the one with the larger difference at twice the holdup", "the one with the larger difference at half the holdup", "a column with a larger difference cannot flood"], correct: 0,
      feedback: `The holdup at flooding follows from the ratio alone, ${f(phiFlood(DESIGN.solvent.R), 2)} for the flows of this chapter.  The density difference changes the characteristic velocity and with it the flow that passes.`,
      hint: "Which quantities stand in the formula of the holdup at flooding?", hintStep: 5 },
    { id: "extractor-stages", steps: [1, 8], origins: ["engine", "reference"],
      q: "The calculation gives five ideal stages. What has to be built?",
      options: ["five mixer-settlers", "five perforated plates", "fewer than five of anything, because the model is careful", "more than five real stages, or a height that a measurement gives"], correct: 3,
      feedback: `Real mixer-settlers reach 75 to 99 % of a stage, so six or seven are needed.  For a column, one stage can take ${g(HETS_LOW, 1)} to ${g(HETS_HIGH, 2)} m.  The calculation, with ${pct(cascade(5).recovery, 1)} % recovered, is the same for every machine.`,
      hint: "How good is one real stage?", hintStep: 8 },
    { id: "extractor-tension", steps: [8, 9], origins: ["reference", "page"],
      q: "Two liquids have a very low interfacial tension. Is that good for an extractor?",
      options: ["yes, always, because the surface is large", "good for the transfer and bad for the settling", "no, because no drops form", "it does not matter, only the densities count"], correct: 1,
      feedback: "Small drops form easily and give much surface.  The same drops rise slowly, so the settler grows and a column floods earlier.",
      hint: "How long does a small drop need to rise half a meter?", hintStep: 9 },
  ];
}
export const EXTRACTOR_QUIZ: readonly QuizQuestion[] = extractorQuiz();
