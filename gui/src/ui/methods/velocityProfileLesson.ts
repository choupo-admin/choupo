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
  velocityProfileLesson -- the text of the chapter `velocity-profile` (BACKLOG
  C1062): one tube, three liquids; the stress line, the flow curve, the profile
  they make, the plug, the effective viscosity and the turbulent wall.  The
  steps quote only what the chapter declares (the tube, the velocity asked, the
  yield stress of the record); the quiz takes its numbers from
  velocityProfileFacts.ts.  tests/velocityProfile.test.ts holds the words to
  the recorded runs.
\*---------------------------------------------------------------------------*/

import { FLUIDS, apparent, at, bar, effective, f, laminarDrop, row, sig } from "./velocityProfileFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const PROFILE_TITLE = "Velocity profiles";

const drop = (l: "glycol" | "polymer" | "clay", v?: string): number => bar(row(l, v).dP);

export const PROFILE_OPENING = `A tube of 40 mm bore and 500 m length must carry 0.5 m/s.  With ethylene glycol the pump has to give ${f(drop("glycol"), 2)} bar.  With a clay slurry it has to give ${f(drop("clay"), 1)} bar, and at 8 bar the slurry does not move at all.  `
  + `With a polymer solution it has to give ${f(drop("polymer"), 1)} bar, but twice the flow costs only ${f(100 * (drop("polymer", "1") / drop("polymer") - 1), 0)} % more.  What happens inside the tube to make three liquids answer so differently?  And how fast does each one move, from the wall to the middle?`;

export const PROFILE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Three liquids, one tube",
    body: "Squeeze honey out of a bottle, then ketchup, then tomato juice.  The honey comes slowly and steadily.  The juice runs.  The ketchup does nothing at all, and then too much comes at once.  One number called viscosity cannot describe all three.\n\n"
      + "This chapter sends three liquids through the same tube.  Ethylene glycol is a simple liquid, thicker than water.  The polymer solution gets thinner the faster it is sheared.  The clay slurry stands still until it is pushed hard enough.  Water runs beside them for comparison.  The polymer and the clay are model liquids of a textbook, each defined there by a formula and a density.  No measurement of them was made for this chapter.\n\n"
      + "The figure shows the pressure drop along the tube against the mean velocity.  Both scales are logarithmic, so equal steps are equal factors, and the slope of a line is the power of the velocity.  Look at the slopes first.  The glycol rises with slope 1 up to 0.5 m/s: twice the velocity, twice the pressure.  The polymer rises with half that slope.  The clay is almost flat.  The water starts with slope 1 and turns upward soon after, as the glycol does at the end.\n\n"
      + "The figure does not say why.  The next sections look inside the tube.",
    formula: String.raw`v = \frac{4\,Q}{\pi D^2}`,
    where: [
      { sym: "v", means: "Mean velocity: volume flow over the cross-section of the tube.", unit: "m/s" },
      { sym: "Q", means: "Volume flow.", unit: "m3/s" },
      { sym: "D", means: "Inner diameter of the tube.", unit: "m" },
      { sym: "\\pi", means: "Ratio of the circumference to the diameter of a circle, 3.1416." },
    ],
    note: "In the engine: each point is one run of the pipe unit, horizontal and without fittings.  The four liquids are compared at equal volume flow.  Their densities differ, and in a horizontal tube with laminar flow the density does not enter the pressure drop.",
  },
  {
    n: 2,
    title: "The stress is a straight line, whatever the fluid",
    defines: [{ id: "shear-stress", name: "Shear stress", terms: ["shear stress", "shear stresses"] }],
    body: "Imagine a rod of liquid in the middle of the tube, like the lead in a pencil.  The pressure on its left end pushes it forward.  The pressure on its right end pushes back a little less.  What holds the rod in balance?  Only the liquid around it, which drags on its side.\n\n"
      + "This drag per area of the side is the shear stress.  In steady flow the push on the two ends equals the drag on the side.  A rod of twice the radius has four times the area at the ends and only twice the area at the side, so each square meter of its side must hold twice as much.  The stress therefore grows in a straight line, from zero on the axis to its largest value at the wall.\n\n"
      + "Nothing in this argument asks which liquid it is.  Read the plot from the axis to the wall: there is one line, and it serves for glycol, polymer and clay.  The liquids differ in how large the stress at the wall is, and that number comes from the pressure drop.  The mark on the line is the stress at which the clay begins to yield, for the flow of the question.  Section 7 returns to it.",
    derivation: [
      { step: "Push on the two ends of a rod of radius \\(r\\) and length \\(L\\), and drag on its side:", eq: String.raw`\pi r^2\, \Delta P = 2 \pi r L\, \tau` },
      { step: "Divide by \\(2 \\pi r L\\).  The stress is proportional to the radius.", eq: String.raw`\tau = \frac{\Delta P}{L}\,\frac{r}{2}` },
      { step: "At the wall \\(r = R = D/2\\).", eq: String.raw`\tau_w = \frac{\Delta P\, D}{4 L}` },
    ],
    formula: String.raw`\tau = \tau_w\,\frac{r}{R} \qquad \tau_w = \frac{\Delta P\, D}{4 L}`,
    where: [
      { sym: "\\tau", means: "Shear stress at the distance r from the axis.", unit: "Pa" },
      { sym: "\\tau_w", means: "Shear stress at the wall.", unit: "Pa" },
      { sym: "r", means: "Distance from the axis.", unit: "m" },
      { sym: "R", means: "Radius of the tube, D/2.", unit: "m" },
      { sym: "\\Delta P", means: "Pressure drop by friction.", unit: "Pa" },
      { sym: "D", means: "Inner diameter.", unit: "m" },
      { sym: "L", means: "Length of the tube.", unit: "m" },
    ],
    note: "In the engine: for a liquid with a flow curve the pipe unit finds the wall stress first and forms the pressure drop from it with this equation.",
    leadsTo: { tool: "flow-in-a-line", toolLabel: "Flow of a fluid in a line", stepTitle: "Friction loss in a straight pipe",
      body: "That section writes the same friction as an energy lost per kilogram." },
  },
  {
    n: 3,
    title: "The flow curve: each fluid's own law",
    defines: [
      { id: "shear-rate", name: "Shear rate", terms: ["shear rate", "shear rates"] },
      { id: "flow-curve", name: "Flow curve", terms: ["flow curve", "flow curves"] },
      { id: "apparent-viscosity", name: "Apparent viscosity", terms: ["apparent viscosity", "apparent viscosities"] },
    ],
    body: "Push a deck of cards sideways from the top.  Each card slides a little over the one below.  In a tube the layers of liquid slide over each other in the same way.  The shear rate says how fast: the difference in velocity between two layers, divided by the distance between them.  Its unit is 1/s.\n\n"
      + "Push harder and the layers slide faster.  How much faster is the liquid's own affair, and the table or curve that tells it is the flow curve.  {@newtons-law-of-viscosity|Newton's law of viscosity} is the simplest one: the stress is the viscosity times the shear rate.  Glycol and water obey it.\n\n"
      + "The figure shows the three flow curves on logarithmic scales.  The thick part of each curve is the part in use at the chosen velocity, and the circle at its end is the wall.  Glycol has slope 1.  The polymer has slope one half, so four times the shear rate needs only twice the stress.  The clay bends down to a floor at 17 Pa and never goes below.\n\n"
      + "Stress over shear rate is the apparent viscosity.  For glycol it is the same everywhere.  For the other two it depends on where in the tube and how fast the flow is.  A single viscosity for ketchup means nothing without its shear rate.",
    formula: String.raw`\dot\gamma = -\frac{\mathrm{d}u}{\mathrm{d}r} \qquad \tau = \mu\,\dot\gamma\ \text{(Newton)} \qquad \tau = m\,\dot\gamma^{\,n}\ \text{(polymer)} \qquad \tau = \tau_y + m\,\dot\gamma^{\,n}\ \text{(clay)} \qquad \mu_\mathrm{app} = \frac{\tau}{\dot\gamma}`,
    where: [
      { sym: "\\dot\\gamma", means: "Shear rate.", unit: "1/s" },
      { sym: "u", means: "Velocity of the liquid at the distance r from the axis.", unit: "m/s" },
      { sym: "r", means: "Distance from the axis.", unit: "m" },
      { sym: "\\tau", means: "Shear stress.", unit: "Pa" },
      { sym: "\\mu", means: "Viscosity of a Newtonian liquid.", unit: "Pa s" },
      { sym: "m", means: "Consistency, the size of the stress in a power law.", unit: "Pa sⁿ" },
      { sym: "n", means: "Flow index: 1 for Newton, below 1 for a liquid that thins." },
      { sym: "\\tau_y", means: "Yield stress of the clay.", unit: "Pa" },
      { sym: "\\mu_\\mathrm{app}", means: "Apparent viscosity.", unit: "Pa s" },
    ],
    note: "In the engine: a flow curve is a record of rows (shear rate and stress) with their origin and the instrument.  The rows of these two liquids are the textbook's formulas evaluated.  Readings of a capillary rheometer are accepted only after their corrections are declared, the pressure lost at the ends of the capillary among them.",
    leadsTo: { tool: "local-balance", toolLabel: "Local balances and fluxes", stepTitle: "Three flux laws with one form",
      body: "That section sets Newton's law beside the laws for heat and for a species." },
  },
  {
    n: 4,
    title: "The velocity by hand, with three rings",
    body: "The layer at the wall sticks to it and stands still.  The next layer slides over it, the third slides over the second, and so on to the middle.  Every layer rides on the one outside it, like people on a set of moving walkways laid side by side.  That is why the middle goes fastest.\n\n"
      + "Everything needed to compute it is known.  Section 2 gives the stress at every radius.  The flow curve turns the stress into a shear rate.  The shear rate times the width of a ring is the velocity gained across that ring.  Add the gains from the wall inward.\n\n"
      + "The figure does this with three rings, first for the glycol and then for the polymer.  In each plot the line is the true shear rate across the tube, and each block uses one value, taken in the middle of its ring.  The area of a block is the velocity gained.  Compare the blocks with the line.  For the glycol the part that a block misses on one side it adds on the other.  For the polymer it does not quite.",
    formula: String.raw`\Delta u = \dot\gamma\, \Delta r`,
    where: [
      { sym: "\\Delta u", means: "Velocity gained from the outer to the inner edge of a ring.", unit: "m/s" },
      { sym: "\\dot\\gamma", means: "Shear rate in the middle of the ring.", unit: "1/s" },
      { sym: "\\Delta r", means: "Width of the ring.", unit: "m" },
    ],
  },
  {
    n: 5,
    title: "From rings to the velocity profile",
    defines: [{ id: "velocity-profile", name: "Velocity profile", terms: ["velocity profile", "velocity profiles"] }],
    body: "Three rings were exact for the glycol and fell a little short for the polymer.  With ever more and ever thinner rings the shortfall goes to zero, and the sum becomes an integral.  It gives the velocity at every radius.  This curve is the velocity profile.\n\n"
      + "The figure shows it for the three liquids, each divided by its mean velocity.  The glycol makes a parabola.  The polymer is flatter in the middle, because it is thin near the wall and slides there.  The clay moves as a block with a sheared layer around it.\n\n"
      + "The control changes the mean velocity.  The shapes of glycol and polymer stay as they are, as long as the flow is laminar.  The middle of the parabola always moves at twice the mean.  The shape of the clay changes.",
    derivation: [
      { step: "The liquid at the wall is at rest.  Add the shear rates from the wall inward.", eq: String.raw`u(r) = \int_r^R \dot\gamma\, \mathrm{d}r'` },
      { step: "For a Newtonian liquid the shear rate is \\(\\tau/\\mu = \\tau_w r'/(\\mu R)\\).", eq: String.raw`u(r) = \frac{\tau_w}{2 \mu R}\left(R^2 - r^2\right)` },
      { step: "Average it over the cross-section.  The middle moves at twice the mean.", eq: String.raw`v = \frac{2}{R^2}\int_0^R u\, r\, \mathrm{d}r = \frac{\tau_w R}{4 \mu} = \frac{u(0)}{2}` },
    ],
    formula: String.raw`u(r) = \int_r^R \dot\gamma\!\left(\tau_w \frac{r'}{R}\right) \mathrm{d}r' \qquad v = \frac{2}{R^2}\int_0^R u(r)\, r\, \mathrm{d}r`,
    where: [
      { sym: "u", means: "Velocity at the distance r from the axis.", unit: "m/s" },
      { sym: "r, r'", means: "Distance from the axis; the second runs from r to the wall.", unit: "m" },
      { sym: "R", means: "Radius of the tube.", unit: "m" },
      { sym: "\\dot\\gamma", means: "Shear rate, read from the flow curve at the stress in the bracket.", unit: "1/s" },
      { sym: "\\tau_w", means: "Shear stress at the wall.", unit: "Pa" },
      { sym: "\\mu", means: "Viscosity of a Newtonian liquid.", unit: "Pa s" },
      { sym: "v", means: "Mean velocity.", unit: "m/s" },
    ],
    note: "The simulator gives the wall stress, the mean velocity and the velocity of the clay's core.  The profile between wall and axis is computed for this chapter from the wall stress and the flow curve, and Example 5 checks it against the simulator.",
    leadsTo: { tool: "correlation-simplicity", toolLabel: "Dimensional analysis", stepTitle: "Laminar flow: a group drops out, the other enters as a power",
      body: "That section carries the parabola on to the friction of laminar flow." },
  },
  {
    n: 6,
    title: "A liquid that gets thinner",
    defines: [{ id: "shear-thinning", name: "Shear-thinning fluid", terms: ["shear-thinning"] }],
    body: "Long molecules at rest are tangled like cooked spaghetti.  Shear pulls them into line, and they slide past each other more easily.  Paint uses this.  It is thin under the brush and thick on the wall, so it spreads well and does not run.  Such a liquid is called shear-thinning.\n\n"
      + "In a tube the polymer is thinnest where the stress is highest, at the wall.  The figure shows how much of the middle's velocity is already reached at each distance from the wall.  Start at the left, at the wall, and stop at the dashed line, one fifth of the radius away.  The glycol has made about a third of its climb there and the polymer about half.  The clay has made most of it.\n\n"
      + "The pressure drop follows the same law.  Twice the flow raises the shear rates twofold, and the stress only by the power \\(n\\) of that.  A wider pipe helps too, but less than for a Newtonian liquid.  In a wide pipe the shear rate is low, and there the polymer is thicker.  A design with one fixed viscosity misses both.",
    formula: String.raw`\frac{u}{v} = \frac{3n+1}{n+1}\left[1 - \left(\frac{r}{R}\right)^{1 + 1/n}\right] \qquad \Delta P = \frac{4 L}{D}\, m \left(\frac{3n+1}{4n}\,\frac{8 v}{D}\right)^{n} \propto \frac{Q^{\,n}}{D^{\,3n+1}}`,
    where: [
      { sym: "u", means: "Velocity at the distance r from the axis.", unit: "m/s" },
      { sym: "v", means: "Mean velocity.", unit: "m/s" },
      { sym: "n", means: "Flow index, 0.5 for the polymer." },
      { sym: "m", means: "Consistency.", unit: "Pa sⁿ" },
      { sym: "r, R", means: "Distance from the axis, and radius of the tube.", unit: "m" },
      { sym: "D, L", means: "Inner diameter and length.", unit: "m" },
      { sym: "\\Delta P", means: "Pressure drop.", unit: "Pa" },
      { sym: "Q", means: "Volume flow.", unit: "m3/s" },
    ],
  },
  {
    n: 7,
    title: "A liquid that waits for a push",
    defines: [{ id: "yield-stress", name: "Yield stress", terms: ["yield stress", "yield stresses"] }],
    body: "Turn a jar of thick yogurt upside down and nothing falls out.  Its particles hold on to each other and form a weak solid.  Only a stress above a certain value breaks it, and then it flows.  This value is the yield stress.  For the clay slurry it is 17 Pa.\n\n"
      + "Bring it together with the straight line of section 2.  Near the wall the stress is above 17 Pa and the slurry flows.  Near the axis it is below, and the slurry stays solid.  So there is a core that does not shear at all.  It slides through the tube as a plug, like toothpaste, at one velocity.\n\n"
      + "The radius of the plug is where the line crosses the yield stress.  Push harder: the wall stress rises, the line gets steeper, and the crossing moves toward the axis.  Use the control and watch the gray plug shrink in the figure.  It never vanishes, because on the axis the stress is always zero.\n\n"
      + "And if the push is too weak?  When even the wall stays below 17 Pa, the plug fills the tube and nothing moves.  This gives the smallest pressure drop at which the line starts.  A pump that does not reach it moves no slurry, however long it runs.",
    formula: String.raw`R_p = R\,\frac{\tau_y}{\tau_w} \qquad \Delta P_\mathrm{start} = \frac{4\,\tau_y L}{D}`,
    where: [
      { sym: "R_p", means: "Radius of the plug.", unit: "m" },
      { sym: "R", means: "Radius of the tube.", unit: "m" },
      { sym: "\\tau_y", means: "Yield stress.", unit: "Pa" },
      { sym: "\\tau_w", means: "Shear stress at the wall.", unit: "Pa" },
      { sym: "\\Delta P_\\mathrm{start}", means: "Pressure drop below which nothing moves.", unit: "Pa" },
      { sym: "D, L", means: "Inner diameter and length of the tube.", unit: "m" },
    ],
    note: "In the engine: the yield stress is an entry of its own in the record, with the way it was found.  It is never read off a curve fitted to the rows.",
  },
  {
    n: 8,
    title: "Which viscosity goes in the Reynolds number?",
    defines: [{ id: "effective-viscosity", name: "Effective viscosity", terms: ["effective viscosity"] }],
    body: "The {@reynolds-number|Reynolds number} needs a viscosity, and the polymer has a different one at every radius.  Which one is right?  The one at the wall?  The one at rest?\n\n"
      + "The way out is to ask for a result instead.  Take the Newtonian liquid that would need the same pressure drop at the same flow, and use its viscosity.  This is the effective viscosity.  It follows from the wall stress and the mean velocity alone, so it exists for every liquid.  It is not the apparent viscosity at the wall.\n\n"
      + "With it the laminar law keeps its form for all: \\(f = 64/\\mathrm{Re}\\), where \\(f\\) is the {@friction-factor|friction factor} of Darcy.  Look at the figure.  The laminar runs of four liquids, across more than four decades of the Reynolds number, lie on one line.  That is no discovery about liquids.  The effective viscosity was defined to make it so.  What the figure adds is where the line ends: the open marks are runs beyond the laminar limit, and they leave it.\n\n"
      + "The number still earns its place.  It goes back to Metzner and Reed, in 1955, and it is also used to tell when the flow of such a liquid stops being laminar, near 2100.  Beyond that point several methods are published for non-Newtonian liquids, and they differ by up to half.",
    derivation: [
      { step: "Friction written with a friction factor, and with the wall stress of section 2.  Compare the two.", eq: String.raw`f\,\frac{L}{D}\,\frac{\rho v^2}{2} = \frac{4\,\tau_w L}{D} \quad\Rightarrow\quad f = \frac{8\,\tau_w}{\rho v^2}` },
      { step: "Put in the wall stress of a Newtonian liquid, \\(\\tau_w = 8 \\mu v/D\\), with the effective viscosity.", eq: String.raw`f = \frac{64\,\mu_\mathrm{eff}}{\rho v D} = \frac{64}{\mathrm{Re}}` },
    ],
    formula: String.raw`\mu_\mathrm{eff} = \frac{\tau_w D}{8 v} \qquad \mathrm{Re} = \frac{\rho\, v\, D}{\mu_\mathrm{eff}} \qquad f = \frac{64}{\mathrm{Re}}\ \text{(laminar)}`,
    where: [
      { sym: "\\mu_\\mathrm{eff}", means: "Effective viscosity.", unit: "Pa s" },
      { sym: "\\tau_w", means: "Shear stress at the wall.", unit: "Pa" },
      { sym: "D", means: "Inner diameter.", unit: "m" },
      { sym: "L", means: "Length of the tube.", unit: "m" },
      { sym: "v", means: "Mean velocity.", unit: "m/s" },
      { sym: "\\mathrm{Re}", means: "Reynolds number; with the effective viscosity, that of Metzner and Reed." },
      { sym: "\\rho", means: "Density.", unit: "kg/m3" },
      { sym: "f", means: "Friction factor of Darcy." },
    ],
    note: "In the engine: a liquid with a flow curve is laminar below 2100 and a Newtonian liquid below 2300.  Beyond 2100 the pipe unit stops, unless the case declares the method of Dodge and Metzner.",
    leadsTo: { tool: "dimensionless-groups", toolLabel: "Dimensionless groups", stepTitle: "Reynolds number: inertia against viscous diffusion",
      body: "That section says what the Reynolds number compares." },
  },
  {
    n: 9,
    title: "When the flow turns turbulent",
    defines: [{ id: "viscous-sublayer", name: "Viscous sublayer", terms: ["viscous sublayer"] }],
    body: "Up to here the layers slid over each other in good order.  In turbulent flow they do not.  Eddies carry fast liquid from the middle to the wall and slow liquid from the wall to the middle.\n\n"
      + "The straight line of section 2 still holds for the mean flow, because it is only a balance of forces.  What changes is who carries the stress.  In the core it is the eddies, and they do it so well that the velocities there become much more equal.  At the wall itself no eddy can pass, and only viscosity is left.  A large part of the sliding that was spread over the radius is squeezed into a thin layer there.  The velocity climbs steeply in it.  So the shear rate at the wall is high, and with it the stress and the pressure drop.\n\n"
      + "The layer where viscosity rules is the viscous sublayer.  Measurements of its extent give about five times the length \\(\\nu/u_*\\), in which \\(u_*\\) is a velocity made from the wall stress.  Inside it the velocity grows in proportion to the distance from the wall.\n\n"
      + "The first plot shows the pressure drop of water, and the dashed line is what the laminar law would ask.  They part near 0.05 m/s.  The second plot shows the thickness of the layer, estimated from the wall stress of each run.  It shrinks as the flow grows.  The horizontal line is the height of the bumps on the steel wall.  Where the layer becomes thinner than the bumps, they reach into the eddies, and the roughness of the pipe begins to count.\n\n"
      + "Heat that enters or leaves through the wall has to cross the same thin layer.",
    formula: String.raw`u_* = \sqrt{\frac{\tau_w}{\rho}} \qquad \nu = \frac{\mu}{\rho} \qquad \delta \approx \frac{5\,\nu}{u_*} \qquad u(\delta) \approx 5\,u_*`,
    where: [
      { sym: "u_*", means: "Friction velocity: the wall stress written as a velocity.", unit: "m/s" },
      { sym: "\\tau_w", means: "Shear stress at the wall.", unit: "Pa" },
      { sym: "\\rho", means: "Density.", unit: "kg/m3" },
      { sym: "\\nu", means: "{@kinematic-viscosity|Kinematic viscosity}.", unit: "m2/s" },
      { sym: "\\mu", means: "Viscosity.", unit: "Pa s" },
      { sym: "\\delta", means: "Thickness of the viscous sublayer.", unit: "m" },
      { sym: "u(\\delta)", means: "Mean velocity at its edge.", unit: "m/s" },
    ],
    note: "In the engine: the pressure drop of the turbulent runs comes from a friction factor, the formula of Churchill.  The thickness of the layer is a hand estimate made from that pressure drop, good to an {@order-of-magnitude|order of magnitude}.",
    leadsTo: { tool: "correlation-simplicity", toolLabel: "Dimensional analysis", stepTitle: "Smooth turbulent flow: incomplete similarity",
      body: "That section follows the friction factor when the wall layer covers the roughness." },
  },
  {
    n: 10,
    title: "What to carry away",
    body: "The pressure drop sets the stress, in one straight line for every liquid.  The flow curve turns the stress into sliding.  The sum of the sliding, from the wall inward, is the velocity.\n\n"
      + "That answers the opening question.  The glycol slides in proportion to the stress, so its pressure drop is proportional to the flow.  The polymer thins where it is pushed, so more flow costs little.  The clay slides only where the stress passes its yield value, so most of the pressure is spent before anything moves.\n\n"
      + "A real line also has bends, valves, a height to climb and a pump.  The wall stress of this chapter is the friction term of that larger balance.",
    leadsTo: { tool: "flow-in-a-line", toolLabel: "Flow of a fluid in a line", stepTitle: "Mechanical-energy balance between two points of a line",
      body: "The friction of this chapter enters there, beside height, velocity and pump work." },
  },
];

export const PROFILE_LIMITS: readonly LessonLimit[] = [
  { id: "model-liquids", title: "Model liquids of a textbook",
    body: "The polymer solution and the clay slurry are the liquids of two worked examples of Chhabra and Richardson.  Their flow curves are formulas evaluated, not readings of an instrument.  Nothing in the chapter is held to a measurement of its own.  The runs are compared with the printed answers of the book." },
  { id: "profile-origin", title: "The profiles are computed beside the simulator",
    body: "The simulator publishes quantities at the wall, the mean velocity and the velocity of the plug.  The profile is integrated from the wall stress and the flow curve, and it is checked at two numbers: the mean and the plug." },
  { id: "tube-flow", title: "A long, straight, round tube",
    body: "The flow is steady and at one temperature, and the profile no longer changes along the tube.  Near the entrance it is still forming.  The liquid at the wall does not slip, although some slurries do." },
  { id: "memory", title: "Liquids without memory",
    body: "The stress depends on the shear rate of the moment.  Liquids that thin with time, such as many paints and drilling muds, and liquids that spring back need more than one flow curve." },
  { id: "turbulent", title: "Turbulent flow at the wall only",
    body: "For turbulent water the chapter uses the pressure drop and one rule for the thickness of the viscous sublayer.  The rule was found on smooth walls.  The velocity across a turbulent flow is described in words and not drawn." },
  { id: "glycol-data", title: "The viscosity of the glycol",
    body: "It comes from a correlation in the component's record that is marked as interim.  It serves as the property of an example." },
];

export function profileQuiz(): QuizQuestion[] {
  const gly = at("glycol"), pol = at("polymer"), clay = row("clay"), eff = 1000 * effective(pol.tauW, 0.5), app = 1000 * apparent(pol), water = row("water", "1");
  const times = water.dP / laminarDrop(FLUIDS.water.mu!, 1), ratio = (l: typeof gly): number => l.u[0]! / l.mean;
  return [
    { id: "profile-half", steps: [2], origins: ["page"],
      q: "What is the shear stress halfway between the axis and the wall, as a share of the stress at the wall?",
      options: ["a quarter", "three quarters", "a half, for any fluid", "that depends on the fluid"], correct: 2,
      feedback: "The balance of forces on a rod of liquid gives a straight line from the axis, and no property of the fluid enters it.  The square belongs to the velocity of a Newtonian liquid.",
      hint: "Compare the ends and the side of a rod of half the radius.", hintStep: 2 },
    { id: "profile-same-drop", steps: [2, 7], origins: ["page"],
      q: "The same tube is run at the same pressure drop, first with glycol and then with the clay. What happens to the line of shear stress against radius?",
      options: ["it stays the same", "it gets steeper, because the clay is thicker", "it bends at the edge of the plug", "it starts at 17 Pa on the axis"], correct: 0,
      feedback: "Pressure drop, diameter and length fix the line.  The clay changes what the liquid does under that stress, and so the flow.",
      hint: "Look for a property of the liquid in the formula of section 2.", hintStep: 2 },
    { id: "profile-axis", steps: [5], origins: ["page"],
      q: "Laminar flow of a Newtonian liquid in a round tube. How fast is the liquid on the axis?",
      options: ["as fast as the mean", "1.5 times the mean", `${f(ratio(pol), 2)} times the mean`, "2 times the mean"], correct: 3,
      feedback: `The parabola gives 2.  The factor ${f(ratio(pol), 2)} belongs to the polymer with a flow index of 0.5, and 1.5 to a flat channel.`,
      hint: "Read the glycol curve where it meets the axis.", hintStep: 5 },
    { id: "profile-plug", steps: [7], origins: ["engine"],
      q: `The clay flows at 0.5 m/s with a wall stress of ${sig(clay.tauW!, 3)} Pa, and its yield stress is 17 Pa. How much of the radius does the plug fill?`,
      options: ["nothing, once the clay flows the plug is gone", `${f(clay.yieldRatio!, 2)} of it`, `${f(clay.yieldRatio! ** 2, 2)} of it`, "all of it"], correct: 1,
      feedback: `17/${sig(clay.tauW!, 3)} = ${f(clay.yieldRatio!, 2)}.  The square, ${f(clay.yieldRatio! ** 2, 2)}, is the share of the cross-section.`,
      hint: "Find where the straight line crosses 17 Pa.", hintStep: 7 },
    { id: "profile-double", steps: [6], origins: ["engine"],
      q: "The flow of the polymer solution is doubled, from 0.5 to 1 m/s. By how much does the pressure drop rise?",
      options: [`by ${f(100 * (drop("polymer", "1") / drop("polymer") - 1), 0)} %`, "by 100 %", "by 300 %", "not at all"], correct: 0,
      feedback: `It goes from ${f(drop("polymer"), 1)} to ${f(drop("polymer", "1"), 1)} bar, a factor of 2 to the power 0.5.  A Newtonian liquid in laminar flow would give 100 %, and turbulent water in this tube gives ${f(100 * (water.dP / row("water").dP - 1), 0)} %.`,
      hint: "The slope of the polymer's line in the first figure is the exponent.", hintStep: 1 },
    { id: "profile-viscosity", steps: [8], origins: ["engine", "page"],
      q: "Which viscosity makes f = 64/Re hold for the polymer solution?",
      options: ["the apparent viscosity at the wall", "the viscosity of the solution at rest", "the effective viscosity, from the wall stress and the mean velocity", "the viscosity of the solvent"], correct: 2,
      feedback: `At 0.5 m/s the effective viscosity is ${f(eff, 0)} mPa s and the apparent one at the wall ${f(app, 0)} mPa s.  With the second one the Reynolds number would be ${f(100 * (eff / app - 1), 0)} % too high.`,
      hint: "It is defined by the result that it has to give.", hintStep: 8 },
    { id: "profile-turbulent", steps: [9], origins: ["engine", "page"],
      q: `Water at 1 m/s needs ${f(times, 0)} times the pressure drop of the laminar law. Why?`,
      options: ["its viscosity rises in turbulent flow", "the bumps of the wall stop the flow", "the stress is no longer a straight line", "eddies carry fast liquid to the wall, and the velocity climbs within a very thin layer"], correct: 3,
      feedback: "The viscosity is a property of the water and stays.  The steep climb at the wall makes a high shear rate there.  A perfectly smooth tube would also need far more than the laminar law.",
      hint: "Ask what the shear rate at the wall does when the climb is squeezed into a thin layer.", hintStep: 9 },
  ];
}
export const PROFILE_QUIZ: readonly QuizQuestion[] = profileQuiz();
