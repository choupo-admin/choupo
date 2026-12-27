/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  Dimensionless groups: ratios of mechanisms, the chapter, as DATA (tool id
  `dimensionless-groups`, family Dimensional analysis and scales; BACKLOG
  C721, design docs/design/c721-dimensionless-groups.md, slice G1a: the nine
  steps, the homes of thirteen concepts, no number).

  THE TASK, in one sentence: read a balance as a sum of mechanisms, divide two
  of them, and know which group of transport that quotient is, what it
  compares and which property or scale it is built from.

  THE FORM IS A HANDBOOK CHAPTER (lessonDocument.tsx, `form: "handbook"`).

  NO NUMBER IS TYPED HERE.  The values stand in the cards beside each step
  (DimensionlessGroupsCards.tsx), read from recorded runs of the witness case
  groups01_water_air_oil and from rows of shipped units (slices G4 and G5).  Each step is the HOME of the concepts
  it declares (`defines`); the characteristic length, the velocity and the
  correlation of each piece of equipment stay in the chapter of that
  equipment, which links here.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonStep } from "./lessonStep.js";
export type { LessonStep };

/** The opening paragraph: what the chapter does and what it leaves to others. */
export const DIMENSIONLESS_OPENING = "A balance is a sum of terms, and each term is a mechanism: convection carries a quantity "
  + "past a point, molecular motion spreads it, a reaction makes or consumes it, a film passes it across a "
  + "surface.  Dividing one term by another leaves a number without a unit, and that number says which "
  + "mechanism wins.  The chapter names the groups that recur in the transport of momentum, heat and mass, "
  + "derives each one from the two terms it compares, and says which property of the fluid or which scale of "
  + "the equipment goes into it.  It does not count the groups of a problem (that is the content of the Pi "
  + "theorem, in the chapter on dimensional analysis) and it gives no correlation for any equipment: the "
  + "chapter of each equipment fixes its own characteristic length and velocity and links back here for the "
  + "meaning of the group.";

export const DIMENSIONLESS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Three diffusivities with one unit",
    body: "Momentum, energy and a dissolved species are spread through a fluid by molecular motion, and the three "
      + "laws of that spreading share one shape: a {@flux|flux} equals a diffusivity times the gradient of the quantity "
      + "per unit volume.  {@newtons-law-of-viscosity|Newton's law of viscosity}, {@fouriers-law|Fourier's law of conduction} and {@ficks-law|Fick's law of diffusion} "
      + "are the three cases; they are stated here and not derived, because the derivation belongs with the local "
      + "balance and the molecular fluxes.  "
      + "The kinematic viscosity is the dynamic viscosity divided by the mass density, and it is the diffusivity "
      + "of momentum: it has the unit of an area per time, and it is also called the momentum diffusivity.  "
      + "The thermal diffusivity is the thermal conductivity divided by the product of the mass density and the "
      + "specific heat capacity at constant pressure, and it is the diffusivity of energy, again in an area per "
      + "time.  "
      + "The third diffusivity is the diffusion coefficient of a species in a mixture, a property of the pair and "
      + "read from Fick's law.  Because the three share a unit, any two of them form a ratio without a unit, and "
      + "each such ratio compares how fast two things spread by molecular motion alone.  The {@pi-theorem|Pi theorem} "
      + "counts how many groups a problem has; this chapter says what the common ones mean.",
    formula: String.raw`\nu = \frac{\mu}{\rho}, \qquad \alpha = \frac{k}{\rho\,c_p}`,
    where: [
      { sym: "\\nu", means: "kinematic viscosity, the diffusivity of momentum", unit: "m2/s" },
      { sym: "\\mu", means: "dynamic viscosity of the fluid", unit: "Pa s" },
      { sym: "\\rho", means: "mass density of the fluid", unit: "kg/m3" },
      { sym: "\\alpha", means: "thermal diffusivity, the diffusivity of energy", unit: "m2/s" },
      { sym: "k", means: "thermal conductivity of the fluid", unit: "W/(m K)" },
      { sym: "c_p", means: "specific heat capacity at constant pressure, per unit mass", unit: "J/(kg K)" },
    ],
    defines: [
      { id: "kinematic-viscosity", name: "Kinematic viscosity",
        terms: ["kinematic viscosity", "momentum diffusivity"] },
      { id: "thermal-diffusivity", name: "Thermal diffusivity",
        terms: ["thermal diffusivity"] },
    ],
    note: "The heat capacity in the thermal diffusivity is per unit mass, because the density multiplying it is per "
      + "unit volume of mass.  A molar heat capacity in the same quotient changes the group by the molar mass.",
  },
  {
    n: 2,
    title: "Reynolds number: inertia against viscous diffusion",
    body: "The Reynolds number compares the convection of momentum with its diffusion by viscosity.  Scaling the "
      + "momentum balance of a fluid with a velocity \\(U\\) and a length \\(L\\) makes the inertial term of "
      + "order \\(U^2/L\\) and the viscous term of order \\(\\nu U/L^2\\); their quotient is the group.  Read as "
      + "a ratio of times, it is the time for viscosity to spread momentum across the length, \\(L^2/\\nu\\), "
      + "divided by the time for the flow to carry fluid past it, \\(L/U\\).  A large value means that "
      + "convection outruns viscous spreading, and the flow is dominated by inertia; a small value means that "
      + "viscosity smooths the flow before it can be carried anywhere.  The group contains the kinematic "
      + "viscosity, not the dynamic one, so two fluids with very different viscosities can have the same "
      + "group at different velocities.  The velocity and the length are the choice of the equipment: the "
      + "diameter of a pipe, the diameter of a particle, the length of a plate.  The chapter of each "
      + "equipment states its own choice and the value of the group at which its flow changes character; "
      + "the group itself is defined here once.",
    formula: String.raw`\mathrm{Re} = \frac{U\,L}{\nu} = \frac{\rho\,U\,L}{\mu}`,
    where: [
      { sym: "\\mathrm{Re}", means: "Reynolds number", unit: "-" },
      { sym: "U", means: "characteristic velocity of the flow, chosen by the equipment", unit: "m/s" },
      { sym: "L", means: "characteristic length, chosen by the equipment", unit: "m" },
      { sym: "\\nu", means: "kinematic viscosity of the fluid", unit: "m2/s" },
      { sym: "\\rho", means: "mass density of the fluid", unit: "kg/m3" },
      { sym: "\\mu", means: "dynamic viscosity of the fluid", unit: "Pa s" },
    ],
    defines: [
      { id: "reynolds-number", name: "Reynolds number",
        terms: ["Reynolds number", "Reynolds numbers"] },
    ],
    note: "The word Reynolds alone often means the person and his experiment; the group is always written with "
      + "its word number.  The characteristic length is the choice that changes the value of the group "
      + "without changing the flow, which is why a value is quoted with its length.",
  },
  {
    n: 3,
    title: "Prandtl, Schmidt and Lewis numbers: ratios of properties",
    body: "Three groups contain no velocity and no length: they compare two diffusivities and so belong to the "
      + "fluid and its state alone.  The Prandtl number is the kinematic viscosity divided by the thermal "
      + "diffusivity, the ratio of the speed at which momentum spreads to the speed at which heat spreads.  "
      + "The Schmidt number is the kinematic viscosity divided by the diffusion coefficient of the species, "
      + "the same comparison for mass.  The Lewis number is the thermal diffusivity divided by the diffusion "
      + "coefficient, the ratio of the speed of heat to the speed of mass, and it equals the Schmidt number "
      + "over the Prandtl number.  "
      + "In a gas the three diffusivities come from the same molecular motion, so the three groups are "
      + "of order one.  In a common liquid heat spreads more slowly than momentum, a little in warm water and a hundred times in a cold thick "
      + "liquid, and a dissolved species moves more slowly still, so the Schmidt number is large and the layer in which concentration changes "
      + "is the thinnest of the three layers at a wall.  "
      + "The Lewis number defined here is a ratio of diffusivities; the {@lewis-factor|Lewis factor} of a cooling "
      + "tower is another quantity, a ratio of coefficients, and it keeps its own derivation in the chapter of the "
      + "tower.",
    formula: String.raw`\mathrm{Pr} = \frac{\nu}{\alpha}, \qquad \mathrm{Sc} = \frac{\nu}{D}, \qquad \mathrm{Le} = \frac{\alpha}{D} = \frac{\mathrm{Sc}}{\mathrm{Pr}}`,
    where: [
      { sym: "\\mathrm{Pr}", means: "Prandtl number", unit: "-" },
      { sym: "\\mathrm{Sc}", means: "Schmidt number", unit: "-" },
      { sym: "\\mathrm{Le}", means: "Lewis number", unit: "-" },
      { sym: "\\nu", means: "kinematic viscosity of the fluid", unit: "m2/s" },
      { sym: "\\alpha", means: "thermal diffusivity of the fluid", unit: "m2/s" },
      { sym: "D", means: "diffusion coefficient of the species in the fluid", unit: "m2/s" },
    ],
    defines: [
      { id: "prandtl-number", name: "Prandtl number", terms: ["Prandtl number"] },
      { id: "schmidt-number", name: "Schmidt number", terms: ["Schmidt number"] },
      { id: "lewis-number", name: "Lewis number", terms: ["Lewis number"] },
    ],
    leadsTo: { tool: "kinetic-theory", toolLabel: "Kinetic theory of gases", stepTitle: "Heat inside the molecule, and the diffusivity of a pair",
      body: "Why the Prandtl number of a gas is near 0.7: one kind of flight carries momentum, heat and molecules." },
    note: "A group of properties changes with the state: the Prandtl number of a liquid follows the viscosity, "
      + "which falls steeply on heating, so one value describes one temperature.  The symbol Pr is also used "
      + "for a reduced pressure in boiling correlations; in this chapter it is always the Prandtl number.",
  },
  {
    n: 4,
    title: "Péclet number: convection against diffusion",
    body: "The Péclet number compares the transport of a quantity by the flow with its transport by molecular "
      + "diffusion over the same length.  For heat it is the velocity times the length divided by the thermal "
      + "diffusivity; for mass it is the same with the diffusion coefficient.  Each is the product of the "
      + "Reynolds number with the property group of the same kind: the heat form is the Reynolds number "
      + "times the Prandtl number, and the mass form is the Reynolds number times the Schmidt number.  "
      + "A large value means that the quantity is carried before it can spread, so a front stays sharp and a "
      + "profile follows the flow; a small value means that diffusion levels the profile within the length.  "
      + "The forms that recur in the tree are the axial dispersion of a packed bed or a chromatographic "
      + "column and the mixing of the liquid on a tray, each with its own length.  The cell Péclet number of "
      + "a numerical scheme is another quantity: its length is the size of a mesh cell and it judges the scheme, "
      + "not the physics.",
    formula: String.raw`\mathrm{Pe}_h = \frac{U\,L}{\alpha} = \mathrm{Re}\,\mathrm{Pr}, \qquad \mathrm{Pe}_m = \frac{U\,L}{D} = \mathrm{Re}\,\mathrm{Sc}`,
    where: [
      { sym: "\\mathrm{Pe}_h", means: "Péclet number for heat", unit: "-" },
      { sym: "\\mathrm{Pe}_m", means: "Péclet number for mass", unit: "-" },
      { sym: "U", means: "characteristic velocity of the flow", unit: "m/s" },
      { sym: "L", means: "characteristic length, chosen by the equipment", unit: "m" },
      { sym: "\\alpha", means: "thermal diffusivity of the fluid", unit: "m2/s" },
      { sym: "D", means: "diffusion coefficient of the species in the fluid", unit: "m2/s" },
      { sym: "\\mathrm{Re}", means: "Reynolds number built on the same velocity and length", unit: "-" },
      { sym: "\\mathrm{Pr}", means: "Prandtl number", unit: "-" },
      { sym: "\\mathrm{Sc}", means: "Schmidt number", unit: "-" },
    ],
    defines: [
      { id: "peclet-number", name: "Péclet number",
        terms: ["Péclet number", "Peclet number"] },
    ],
    note: "The Péclet number is built on the same length as the Reynolds number beside it; a pair of values "
      + "with two different lengths compares nothing.",
  },
  {
    n: 5,
    title: "Nusselt, Sherwood and Stanton numbers: a coefficient made dimensionless",
    body: "A film coefficient of heat or mass has a unit, and a correlation needs a number without one.  The "
      + "Nusselt number is the heat-transfer coefficient times a length divided by the thermal conductivity of "
      + "the fluid: it compares the heat that convection moves through the film with the heat that conduction "
      + "alone would move through a layer of thickness L, so a value of order one means conduction alone across "
      + "that length; the exact conduction value depends on the geometry and on the length chosen (\\(2\\) for a sphere on its diameter).  The Sherwood number does the same for mass: the {@mass-transfer-coefficient|mass-transfer "
      + "coefficient} times a length divided by the diffusion coefficient.  Both use the property of the "
      + "fluid and not of the wall, which separates them from the Biot number of a later section.  "
      + "The Stanton number is the Nusselt number divided by the product of the Reynolds and Prandtl "
      + "numbers; it is the heat transferred at the wall divided by the heat the stream carries past, a "
      + "ratio of a rate across the film to a rate along it.  The mass form follows with the Sherwood number "
      + "and the Schmidt number.  Correlations give the Nusselt or the Sherwood number as a function of the "
      + "Reynolds number and a property group; the chapter of each equipment holds the correlation it uses and "
      + "its range.",
    formula: String.raw`\mathrm{Nu} = \frac{h\,L}{k}, \qquad \mathrm{Sh} = \frac{k_c\,L}{D}, \qquad \mathrm{St} = \frac{\mathrm{Nu}}{\mathrm{Re}\,\mathrm{Pr}}`,
    where: [
      { sym: "\\mathrm{Nu}", means: "Nusselt number", unit: "-" },
      { sym: "\\mathrm{Sh}", means: "Sherwood number", unit: "-" },
      { sym: "\\mathrm{St}", means: "Stanton number", unit: "-" },
      { sym: "h", means: "heat-transfer coefficient of the film", unit: "W/(m2 K)" },
      { sym: "k_c", means: "mass-transfer coefficient of the film", unit: "m/s" },
      { sym: "L", means: "characteristic length, chosen by the equipment", unit: "m" },
      { sym: "k", means: "thermal conductivity of the fluid", unit: "W/(m K)" },
      { sym: "D", means: "diffusion coefficient of the species in the fluid", unit: "m2/s" },
      { sym: "\\mathrm{Re}", means: "Reynolds number", unit: "-" },
      { sym: "\\mathrm{Pr}", means: "Prandtl number", unit: "-" },
    ],
    defines: [
      { id: "nusselt-number", name: "Nusselt number",
        terms: ["Nusselt number", "Nusselt numbers"] },
      { id: "sherwood-number", name: "Sherwood number",
        terms: ["Sherwood number"] },
      { id: "stanton-number", name: "Stanton number",
        terms: ["Stanton number"] },
    ],
    note: "The characteristic length of the Nusselt number is the one the correlation states, a diameter for a "
      + "tube and a length for a plate; a coefficient read with another length gives another number.",
  },
  {
    n: 6,
    title: "The analogy between heat and mass transfer",
    body: "The scaled equation of energy and the scaled equation of a dilute species have the same form: where "
      + "one carries the Prandtl number, the other carries the Schmidt number.  The Chilton-Colburn analogy "
      + "turns that identity into a working rule: the group of heat transfer and the group of mass transfer, each "
      + "divided by the Reynolds number and by the property group raised to one third, are equal, and each is "
      + "called a j-factor.  A correlation fitted for heat can then be turned into a correlation for mass by "
      + "replacing the Prandtl number with the Schmidt number, within the range in which the analogy holds.  "
      + "The analogy fails where the two transports stop sharing a mechanism: form drag, which carries "
      + "momentum without carrying heat or mass, a large flux through the film, and property groups far from "
      + "the range in which the correlation was fitted.  "
      + "In the engine a shared helper forms the Reynolds, Prandtl and Schmidt numbers, and the Nusselt and "
      + "Sherwood correlations of a few units call it; other units write the same quotients inline, with the "
      + "same definitions.  The page states the analogy and computes nothing from it.",
    formula: String.raw`j_H = \frac{\mathrm{Nu}}{\mathrm{Re}\,\mathrm{Pr}^{1/3}}, \qquad j_M = \frac{\mathrm{Sh}}{\mathrm{Re}\,\mathrm{Sc}^{1/3}}, \qquad j_H \approx j_M`,
    where: [
      { sym: "j_H", means: "j-factor of heat transfer", unit: "-" },
      { sym: "j_M", means: "j-factor of mass transfer", unit: "-" },
      { sym: "\\mathrm{Nu}", means: "Nusselt number", unit: "-" },
      { sym: "\\mathrm{Sh}", means: "Sherwood number", unit: "-" },
      { sym: "\\mathrm{Re}", means: "Reynolds number", unit: "-" },
      { sym: "\\mathrm{Pr}", means: "Prandtl number", unit: "-" },
      { sym: "\\mathrm{Sc}", means: "Schmidt number", unit: "-" },
    ],
    defines: [
      { id: "chilton-colburn-analogy", name: "Chilton-Colburn analogy",
        terms: ["Chilton-Colburn analogy", "Chilton-Colburn", "j-factor", "j factor"],
        not: ["Colburn's equation", "Colburn's closed form"] },
    ],
    note: "The exponent one third is the one of the laminar {@boundary-layer|boundary layer}; the chapter on dimensional analysis "
      + "shows where it comes from and how far it can be trusted.",
  },
  {
    n: 7,
    title: "Biot number: resistance inside against resistance outside",
    body: "The Biot number has the same letters as the Nusselt number and the opposite question.  For heat it is "
      + "the coefficient of the film times a length divided by the thermal conductivity of the SOLID; for mass "
      + "it is the mass-transfer coefficient times a length divided by the effective diffusion coefficient "
      + "inside the particle.  It compares the resistance to transport inside a body with the resistance of "
      + "the film outside it.  A small value means that the inside is nearly uniform and the film controls, so "
      + "a single temperature or concentration describes the body; a large value means that gradients build "
      + "up inside and the film hardly matters.  The characteristic length is the ratio of the volume of the "
      + "body to its surface, or the radius, as the chapter that uses it states.  The particle of an adsorbent "
      + "and the solid of a dryer are the places where the tree uses the group, and each says which resistance "
      + "it assumes.",
    formula: String.raw`\mathrm{Bi}_h = \frac{h\,L}{k_s}, \qquad \mathrm{Bi}_m = \frac{k_c\,L}{D_\mathrm{eff}}`,
    where: [
      { sym: "\\mathrm{Bi}_h", means: "Biot number for heat", unit: "-" },
      { sym: "\\mathrm{Bi}_m", means: "Biot number for mass", unit: "-" },
      { sym: "h", means: "heat-transfer coefficient of the film outside the body", unit: "W/(m2 K)" },
      { sym: "k_c", means: "mass-transfer coefficient of the film outside the body", unit: "m/s" },
      { sym: "L", means: "characteristic length of the body, volume over surface or radius", unit: "m" },
      { sym: "k_s", means: "thermal conductivity of the solid", unit: "W/(m K)" },
      { sym: "D_\\mathrm{eff}", means: "effective diffusion coefficient inside the body", unit: "m2/s" },
    ],
    defines: [
      { id: "biot-number", name: "Biot number", terms: ["Biot number"] },
    ],
    note: "The question is which side controls: the Nusselt number asks how much the film helps the fluid, the "
      + "Biot number asks how much the film matters to the body.",
  },
  {
    n: 8,
    title: "Damköhler number: reaction against transport",
    body: "The Damköhler number compares the time a fluid element spends in a vessel, or the time transport "
      + "takes, with the time a reaction needs.  For a first-order reaction it is the rate constant times the "
      + "residence time: a value much below one means that the fluid leaves before it has reacted, and a value "
      + "much above one means that the reaction is complete long before it leaves.  The group needs a time "
      + "for the transport and a time for the reaction, and the choice of the first changes the meaning: with "
      + "the residence time of a reactor it fixes the conversion, and with a {@diffusion-time|time of diffusion} across a film or a "
      + "pellet it compares reaction with transport inside the equipment.  The {@hatta-number|Hatta number} of a "
      + "gas absorbed into a reacting liquid and the modulus of a catalyst pellet are this idea with diffusion "
      + "as the transport, and each has its derivation in the chapter of its equipment.",
    formula: String.raw`\mathrm{Da} = \frac{t_\mathrm{transport}}{t_\mathrm{reaction}}, \qquad \mathrm{Da} = k\,\tau \ \text{(first order)}`,
    where: [
      { sym: "\\mathrm{Da}", means: "Damköhler number", unit: "-" },
      { sym: "t_\\mathrm{transport}", means: "time of the transport it is compared with, a residence time or a time of diffusion", unit: "s" },
      { sym: "t_\\mathrm{reaction}", means: "time the reaction needs, the inverse of its rate constant for a first-order law", unit: "s" },
      { sym: "k", means: "first-order rate constant", unit: "1/s" },
      { sym: "\\tau", means: "residence time of the fluid in the equipment", unit: "s" },
    ],
    defines: [
      { id: "damkohler-number", name: "Damköhler number",
        terms: ["Damköhler number", "Damkohler number"] },
    ],
    note: "A reaction of another order has a Damköhler number with the concentration in it; the first-order form "
      + "is the one that needs no concentration.",
  },
  {
    n: 9,
    title: "The family on one page",
    body: "Each group of the chapter is a ratio of two mechanisms, and what changes from one to the next is the "
      + "pair compared.  The {@reynolds-number|Reynolds number} compares inertia with viscous diffusion of momentum.  The "
      + "{@prandtl-number|Prandtl number}, the {@schmidt-number|Schmidt number} and the {@lewis-number|Lewis number} compare two "
      + "diffusivities.  The {@peclet-number|Péclet number} compares convection with diffusion of heat or mass.  The "
      + "{@nusselt-number|Nusselt number}, the {@sherwood-number|Sherwood number} and the {@stanton-number|Stanton number} "
      + "make a film coefficient dimensionless, the {@chilton-colburn-analogy|Chilton-Colburn analogy} ties the "
      + "heat form to the mass form, and the {@biot-number|Biot number} turns the same letters into the "
      + "question of which resistance controls.  The {@damkohler-number|Damköhler number} compares a reaction "
      + "with transport.  The diffusivities behind them are the {@kinematic-viscosity|kinematic viscosity} and "
      + "the {@thermal-diffusivity|thermal diffusivity} of the first section.  "
      + "A few groups keep their home in the chapter of the equipment that uses them, because the definition "
      + "there is the local derivation: the {@thiele-modulus|Thiele modulus} and the {@weisz-modulus|Weisz modulus} of a catalyst pellet, the "
      + "{@mach-number|Mach number} of a nozzle, the {@archimedes-number|Archimedes number} of a fluidized bed and the {@friction-factor|friction factor} of a line.  "
      + "The groups of {@free-convection|natural convection}, of transient conduction and of two-phase flow are outside this chapter.",
    note: "A group of order one decides nothing: each group is a ratio of estimates of the terms, and the "
      + "boundary between two regimes is a range and not a line.",
  },
];

export const DIMENSIONLESS_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "estimates",
    title: "Ratios of estimates",
    body: "A group compares the {@order-of-magnitude|order of magnitude} of two terms, scaled with a velocity and a length that the "
      + "author chooses.  A group of order one means that both mechanisms matter and decides nothing else, and "
      + "the value at which a regime changes is a property of the geometry, stated by the chapter of the equipment.",
  },
  {
    id: "one-state",
    title: "Properties at one state",
    body: "A group built on properties belongs to one temperature, pressure and composition.  A film with a large "
      + "temperature difference crosses a range of the Prandtl number, and a correlation takes the properties it "
      + "is handed, so the state at which they are evaluated is part of the correlation.",
  },
  {
    id: "choice-of-scales",
    title: "The scales are a choice",
    body: "The Reynolds, Péclet, Nusselt, Sherwood and Biot numbers depend on a velocity and a length that the "
      + "equipment fixes.  A value is meaningful together with the length it was built on, and two chapters may "
      + "use different lengths for the same fluid.",
  },
  {
    id: "values",
    title: "Values from models, not from measurements",
    body: "The properties come from the laws of each record and from gas models; no measured value stands beside them on this page.  "
      + "The conductivity and the viscosity of air are estimates for a dilute gas, the diffusion coefficients are estimates of "
      + "correlations, and the records of ethylene glycol and n-hexadecane are still to be reviewed.  A Prandtl or a Lewis number of air may "
      + "be a few per cent off; use the values for their size and for their trend, and look up a measured one before a design.",
  },
  {
    id: "correlations",
    title: "Two correlations for one tube",
    body: "The curves of the Nusselt number are fits that others made to their measurements in smooth tubes, evaluated by the engine.  "
      + "Where the two are both allowed they differ, at high Reynolds numbers by tens of per cent, and the page does not say which is nearer to a "
      + "measured tube.",
  },
  {
    id: "no-biot",
    title: "A group without a run",
    body: "No unit of the engine prints a Biot number, so the section on it has a drawing and no recorded value.",
  },
];

/** Questions on the reading of the groups, answered from the definitions alone: no value is asked. */
export const DIMENSIONLESS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "prandtl-reading", steps: [1, 3],
    q: "A liquid has a Prandtl number much larger than one.  Which statement follows from the "
      + "definition alone?",
    options: [
      "Momentum diffuses faster than heat (the kinematic viscosity far exceeds the thermal "
        + "diffusivity); where heating and the velocity layer start together, the thermal layer is the thinner",
      "Heat diffuses faster than momentum (the thermal diffusivity far exceeds the kinematic viscosity)",
      "The flow is turbulent",
    ],
    correct: 0,
    feedback: "The Prandtl number is the kinematic viscosity over the thermal diffusivity, the ratio "
      + "of two diffusivities with one unit (sections Three diffusivities with one unit and Prandtl, "
      + "Schmidt and Lewis numbers).  It is a property of the fluid at one state and says nothing "
      + "about the flow: the regime is read from the Reynolds number.",
  },
  {
    id: "reynolds-reading", steps: [2],
    q: "Two flows have the same Reynolds number: water in a narrow tube and air in a wide duct.  "
      + "What do they share?",
    options: [
      "The same velocity",
      "The same ratio of inertia to viscous diffusion, and so the same regime of a geometrically "
        + "similar flow with comparable relative roughness and entry conditions",
      "The same pressure drop per unit length",
    ],
    correct: 1,
    feedback: "The Reynolds number is a velocity times a length over the kinematic viscosity: the "
      + "ratio of the transport of momentum by the flow to its viscous diffusion (section Reynolds "
      + "number).  Equal values with similar geometry mean similar flows; the velocity, the size and "
      + "the pressure drop each differ with the fluid.",
  },
  {
    id: "analogy-reading", steps: [6],
    q: "The analogy between heat and mass transfer is used to obtain a mass-transfer coefficient "
      + "from a heat-transfer correlation.  What is exchanged for what?",
    options: [
      "The Nusselt number for the Sherwood number and the Prandtl number for the Schmidt number",
      "The Reynolds number for the Péclet number",
      "The conductivity for the viscosity",
    ],
    correct: 0,
    feedback: "In a correlation of the same form, the Sherwood number takes the place of the Nusselt "
      + "number and the Schmidt number that of the Prandtl number, at the same Reynolds number "
      + "(section The analogy between heat and mass transfer); the analogy holds where the two "
      + "transports share the mechanism and the boundary conditions.",
  },
  {
    id: "nusselt-not-biot", steps: [5, 7],
    q: "The Nusselt and the Biot numbers are both a film coefficient times a length over a "
      + "conductivity.  What tells them apart?",
    options: [
      "Nothing: they are two names of one group",
      "The conductivity: the fluid's in the Nusselt number, the solid's in the Biot number",
      "The length: the Biot number always uses the diameter",
    ],
    correct: 1,
    feedback: "The Nusselt number makes the coefficient dimensionless with the conductivity of the "
      + "fluid that carries the heat; the Biot number compares the resistance inside a solid, with "
      + "the solid's conductivity, to the resistance of the film outside it (sections Nusselt, "
      + "Sherwood and Stanton numbers and Biot number).",
  },
  {
    id: "damkohler-reading", steps: [8],
    q: "In a reactor the Damköhler number is much larger than one.  Which rate sets the conversion?",
    options: [
      "The reaction: the reaction is the slow step",
      "The transport (or the residence time): the reaction is fast against it",
      "Neither: the Damköhler number does not compare rates",
    ],
    correct: 1,
    feedback: "The Damköhler number is the rate of reaction over the rate of transport (section "
      + "Damköhler number); far above one the reaction is fast and the transport, or the time the "
      + "fluid spends in the vessel, is the step that limits.",
  },
];
