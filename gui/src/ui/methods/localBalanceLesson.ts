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


/*---------------------------------------------------------------------------*\
  The chapter "Local balances and fluxes", as DATA (tool id `local-balance`,
  the entry chapter of the branch "Transport phenomena";
  BACKLOG C747, design docs/design/c747-entry-chapters.md P7).

  THE TASK, in one sentence: write the balance on a small fixed volume, say
  that the molecular flux of momentum, heat and a species obeys one law with
  three coefficients, and read the balance, its boundary conditions and the
  flux at a wall on one catalyst pellet that the engine solves.

  The chapter FOUNDS seven concepts: flux, Newton's law of viscosity, Fourier's
  law, Fick's law, boundary condition, driving force and boundary layer.  The
  dimensionless groups, nu and alpha stay in the chapter on dimensionless groups;
  the transfer coefficients and the two-film model stay in the chapter on one
  flux and many units.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Three sources stand under it,
  read by localBalanceFacts.ts: the golden rows of headNumbers01 (the three
  coefficients at one state), and two live runs of the catalyst pellet
  (thiele01, thiele02).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const LOCAL_OPENING = "A plant balance treats a vessel as one point: what enters, what leaves, what accumulates.  "
  + "Inside the vessel the quantities differ from place to place, and the same statement of conservation holds for every "
  + "small volume of it.  Written for a volume that shrinks to a point, it becomes a differential equation whose terms are "
  + "the convection by the moving fluid, the molecular transport that the gradients drive, and the source.  Momentum, "
  + "energy and a species are carried across by three laws of one shape, each with its own coefficient.  The chapter reads "
  + "the balance, the three coefficients, the boundary conditions and the flux at a surface on one catalyst pellet "
  + "whose species and heat balances the engine solves.";

export const LOCAL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The balance on a differential volume",
    defines: [
      { id: "flux", name: "Flux",
        terms: ["flux", "fluxes"],
        not: ["buoyancy flux"] },
    ],
    body: "The system is a small volume fixed in space, inside a fluid or a solid, with the same quantity conserved in it as in "
      + "a vessel.  A flux is the amount of a quantity that crosses a unit of area in a unit of time, in a stated "
      + "direction.  Two kinds of flux cross the faces of the volume.  The convective flux is carried by the bulk motion of "
      + "the fluid and is the velocity times the quantity per unit volume.  The molecular flux is carried by the random "
      + "motion of molecules and appears only where the quantity differs from place to place.  What enters less what "
      + "leaves, plus what the volume generates, is what accumulates; letting the volume shrink to a point turns the "
      + "statement into one equation for each quantity.  In a solid pellet the fluid does not move and the convective term "
      + "is absent; in {@steady-state|steady state} the accumulation is absent as well, and what remains is the divergence of the molecular "
      + "flux against the source.  That remainder is the balance solved on the pellet in the section on the sphere with reaction.",
    formula: String.raw`\frac{\partial c}{\partial t} + \nabla\!\cdot(c\,\vec{v}) + \nabla\!\cdot\vec{J} = S`,
    where: [
      { sym: "c", means: "Amount of the conserved quantity per unit volume.", unit: "mol/m3 (or J/m3, kg m/s per m3)" },
      { sym: "t", means: "Time.", unit: "s" },
      { sym: "\\vec{v}", means: "Velocity of the bulk motion.", unit: "m/s" },
      { sym: "\\vec{J}", means: "Molecular flux of the quantity.", unit: "mol/(m2 s) (or W/m2, N/m2)" },
      { sym: "S", means: "Generation of the quantity per unit volume and time, negative for a consumption.", unit: "mol/(m3 s) (or W/m3)" },
    ],
    note: "The equation is the balance of a flowsheet with the volume let to a point: the same terms, with the transport "
      + "across the boundary written as a divergence.  The page states it and does not derive it.",
  },
  {
    n: 2,
    title: "Three flux laws with one form",
    defines: [
      { id: "newtons-law-of-viscosity", name: "Newton's law of viscosity",
        terms: ["Newton's law of viscosity"] },
      { id: "fouriers-law", name: "Fourier's law",
        terms: ["Fourier's law", "Fourier's law of conduction"] },
      { id: "ficks-law", name: "Fick's law",
        terms: ["Fick's law", "Fick's law of diffusion"] },
    ],
    body: "Newton's law of viscosity says that the molecular flux of momentum is proportional to the gradient of the velocity "
      + "across the flow, with the dynamic viscosity as the coefficient.  Fourier's law says that the flux of heat is "
      + "proportional to the gradient of the temperature, with the thermal conductivity as the coefficient.  Fick's law says that "
      + "the flux of a species is proportional to the gradient of its concentration, with the diffusion coefficient of the "
      + "pair as the coefficient.  The minus sign makes each flux run down the gradient, from the high value to the low one.  "
      + "The three have one shape, a flux equal to a coefficient times a gradient, and the coefficient divided by the "
      + "right capacity (the density for momentum, the density times the heat capacity for energy, one for a species) is a "
      + "diffusivity in square meters per second in each case, which is what the chapter on dimensionless groups "
      + "compares.  Each law is a linear approximation, valid for gradients small on the scale of the molecular {@mean-free-path|free path}, "
      + "and for that reason it holds to a good accuracy for gases and for liquids of small molecules; polymer solutions, slurries and pastes are non-Newtonian, and a concentrated non-ideal mixture needs a composition-dependent diffusion coefficient.",
    formula: String.raw`\tau_{yx} = -\mu\,\frac{\mathrm{d}v_x}{\mathrm{d}y} \qquad q_x = -k\,\frac{\mathrm{d}T}{\mathrm{d}x} \qquad J_{A,x} = -D_{AB}\,\frac{\mathrm{d}c_A}{\mathrm{d}x}`,
    where: [
      { sym: "\\tau_{yx}", means: "Molecular flux of x-momentum across a surface normal to y (a {@shear-stress|shear stress}).", unit: "Pa" },
      { sym: "\\mu", means: "Dynamic viscosity of the fluid.", unit: "Pa s" },
      { sym: "v_x", means: "Velocity in the x direction.", unit: "m/s" },
      { sym: "y", means: "Coordinate across the flow.", unit: "m" },
      { sym: "q_x", means: "Flux of heat in the x direction.", unit: "W/m2" },
      { sym: "k", means: "Thermal conductivity of the material.", unit: "W/(m K)" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "x", means: "Coordinate along the flux.", unit: "m" },
      { sym: "J_{A,x}", means: "Molecular flux of species A in the x direction.", unit: "mol/(m2 s)" },
      { sym: "D_{AB}", means: "Diffusion coefficient of A in B.", unit: "m2/s" },
      { sym: "c_A", means: "Concentration of species A.", unit: "mol/m3" },
    ],
    leadsTo: { tool: "kinetic-theory", toolLabel: "Kinetic theory of gases", stepTitle: "One picture, three fluxes",
      body: "Where the three coefficients come from in a gas: molecules that cross a surface and bring what they carry." },
    note: "A mixture with several species, a gradient of temperature that drives a flux of species, or a pressure gradient "
      + "adds cross terms; the three laws are the leading ones, which is the form every later chapter of the branch uses.",
  },
  {
    n: 3,
    title: "The three coefficients and their units",
    body: "The coefficients are properties of the material and of the state, and the engine prints them from the same record "
      + "of the component.  The table reads one state, 20 °C and one atmosphere, for water, for nitrogen and for two "
      + "pairs in which a species diffuses.  The viscosity and the conductivity of a gas are small and move little with "
      + "pressure; those of a liquid are larger, in the case of the conductivity by a factor of twenty, and the diffusion "
      + "coefficient of a liquid pair is four {@order-of-magnitude|orders of magnitude} below that of a gas pair.  The {@kinematic-viscosity|kinematic viscosity} of "
      + "water, the viscosity divided by the density, is in square meters per second and sits beside the diffusion "
      + "coefficients, because it is the diffusivity of momentum.  What this chapter claims about the three numbers is "
      + "only their units and their ranking; the groups that compare them are in the chapter on dimensionless groups.",
    note: "The values are stored results of the case headNumbers01, read through the same table as the chapter on orders of "
      + "magnitude, so one number has one value in both chapters.",
  },
  {
    n: 4,
    title: "A species balance in a sphere with reaction",
    body: "A porous catalyst sphere is the smallest case in which the balance on a differential volume is solved in full.  The reactant "
      + "diffuses inward through the pores and is consumed by a first-order reaction, the pellet does not move, and the "
      + "state is steady, so the divergence of the flux equals the consumption.  With Fick's law written for the "
      + "effective diffusion coefficient of the pores, and the sphere's symmetry, the balance is an ordinary differential "
      + "equation in the radius.  The engine solves it by finite differences on 401 nodes and prints the closed form "
      + "beside it.  The page forms the effective coefficient from the molecular one, the porosity and the tortuosity, the "
      + "modulus from the radius, the rate constant and that coefficient, and the concentration at the center from the "
      + "modulus, and shows that each returns the engine's number.  Integrated over the volume, the balance says that "
      + "what the reaction consumes in the whole pellet is what enters through its surface; the engine reports the "
      + "effectiveness factor twice, from the volume integral of the field and from the flux at the surface, and the "
      + "two agree to the truncation error of the grid.",
    formula: String.raw`\frac{1}{r^{2}}\frac{\mathrm{d}}{\mathrm{d}r}\!\left(r^{2}\,D_{\mathrm{eff}}\,\frac{\mathrm{d}c}{\mathrm{d}r}\right) = k\,c \qquad \frac{c_{\mathrm{center}}}{c_s} = \frac{\phi}{\sinh\phi} \qquad \phi = R\sqrt{k/D_{\mathrm{eff}}}`,
    where: [
      { sym: "r", means: "Radial coordinate from the center of the sphere.", unit: "m" },
      { sym: "D_{\\mathrm{eff}}", means: "Effective diffusion coefficient in the pores, the molecular coefficient times the porosity over the tortuosity.", unit: "m2/s" },
      { sym: "c", means: "Concentration of the reactant in the pores.", unit: "mol/m3" },
      { sym: "k", means: "Rate constant of the first-order reaction, per unit volume of the pellet.", unit: "1/s" },
      { sym: "c_{\\mathrm{center}}", means: "Concentration at the center of the pellet.", unit: "mol/m3" },
      { sym: "c_s", means: "Concentration at the surface of the pellet.", unit: "mol/m3" },
      { sym: "\\phi", means: "{@thiele-modulus|Thiele modulus} on the radius, the square root of the ratio of the reaction rate to the diffusion rate across the pellet.", unit: "-" },
      { sym: "R", means: "Radius of the pellet.", unit: "m" },
    ],
    leadsTo: {
      tool: "thiele",
      toolLabel: "Catalyst pellet (Thiele modulus)",
      stepTitle: "Concentration profile",
      body: "That chapter varies the modulus, the shape and the temperature of the same operation, and draws the effectiveness factor against the modulus.",
    },
    note: "The heat balance of the same volume has the same shape with the conductivity in place of the diffusion coefficient "
      + "and the heat of reaction as the source; the section on the boundary conditions reads it on the second run.",
  },
  {
    n: 5,
    title: "Boundary conditions and the heat balance of the same volume",
    defines: [
      { id: "boundary-condition", name: "Boundary condition",
        terms: ["boundary condition", "boundary conditions"] },
    ],
    body: "A boundary condition is what the solution is made to satisfy on the surface of the region, and a balance of second "
      + "order in the space coordinate needs one at each end.  Three kinds are used.  A condition of symmetry sets the flux to "
      + "zero where the geometry makes the two sides alike, as at the center of the pellet.  A fixed value sets the "
      + "quantity itself, as the concentration at the surface of the pellet.  A condition on the flux sets the gradient or "
      + "relates it to the difference with the surroundings, which is the subject of the next section.  The table shows the "
      + "first two on the field the engine wrote: the value at the surface is the declared one, and the center is where "
      + "the field flattens.  The same volume carries a heat balance with the same boundary conditions, and the engine "
      + "solves it on the second run: the temperature at the center rises above the surface by an amount fixed by the heat of "
      + "reaction, the diffusion coefficient, the conductivity and the surface concentration, gathered into one number that "
      + "the engine prints.  The page forms the temperature rise from that number and the concentration at the center, and "
      + "compares it with the temperatures of the field.",
    formula: String.raw`\left.\frac{\mathrm{d}c}{\mathrm{d}r}\right|_{r=0} = 0 \qquad c(R) = c_s \qquad -D_{\mathrm{eff}}\left.\frac{\mathrm{d}c}{\mathrm{d}r}\right|_{r=R} = h\,(c_s - c_b)`,
    where: [
      { sym: "c", means: "Concentration of the reactant in the pores.", unit: "mol/m3" },
      { sym: "r", means: "Radial coordinate from the center.", unit: "m" },
      { sym: "R", means: "Radius of the pellet.", unit: "m" },
      { sym: "c_s", means: "Concentration at the surface of the pellet.", unit: "mol/m3" },
      { sym: "D_{\\mathrm{eff}}", means: "Effective diffusion coefficient in the pores.", unit: "m2/s" },
      { sym: "h", means: "Coefficient that relates the flux at the surface to a concentration difference.", unit: "m/s" },
      { sym: "c_b", means: "Concentration in the surroundings of the pellet.", unit: "mol/m3" },
    ],
    note: "The run uses the first two conditions.  The third is written to name the kind; the next section forms "
      + "its coefficient from the engine's flux.",
  },
  {
    n: 6,
    title: "From the gradient at a wall to a transfer coefficient",
    defines: [
      { id: "driving-force", name: "Driving force",
        terms: ["driving force", "driving forces"] },
      { id: "boundary-layer", name: "Boundary layer",
        terms: ["boundary layer", "boundary layers"] },
    ],
    body: "The driving force is the difference of a quantity between a wall and the bulk, the difference that drives the "
      + "flux through the wall.  The flux at a wall is the coefficient of the flux law times the gradient there, and the gradient is "
      + "rarely known; a transfer coefficient replaces it with the driving force, which can be measured, so that the flux is a "
      + "coefficient times that difference.  The boundary layer is the thin region next to a wall in which the gradient of the quantity "
      + "is concentrated, and the transfer coefficient is a diffusivity divided by the thickness of that layer.  "
      + "The pellet gives the three ingredients on one "
      + "page.  The flux at the surface follows from the effectiveness factor the engine reports, the rate constant, the "
      + "surface concentration and the ratio of volume to surface; dividing by the concentration at the surface gives "
      + "the conductance of the pellet, and dividing the effective diffusion coefficient by that conductance gives the "
      + "length over which the concentration falls.  The length is a fraction of the radius, and the fraction is the "
      + "mark of a pellet in which the reaction and the diffusion compete.  The {@mass-transfer-coefficient|mass transfer coefficient} "
      + "of a fluid film and the {@two-film-model|two-film model} use the same construction for the film next to an interface.",
    formula: String.raw`J = k_c\,\Delta c \qquad \delta = \frac{D}{k_c}`,
    where: [
      { sym: "J", means: "Flux of the species through the surface.", unit: "mol/(m2 s)" },
      { sym: "k_c", means: "Transfer coefficient, flux per unit driving force.", unit: "m/s" },
      { sym: "\\Delta c", means: "Driving force, the difference of concentration between the wall and the bulk.", unit: "mol/m3" },
      { sym: "\\delta", means: "Thickness of the layer in which the gradient is concentrated.", unit: "m" },
      { sym: "D", means: "Diffusion coefficient in the layer.", unit: "m2/s" },
    ],
    leadsTo: {
      tool: "one-flux-many-units",
      toolLabel: "Mass-transfer coefficients",
      stepTitle: "Film coefficients and their driving forces",
      body: "That chapter builds the film coefficients, the overall coefficient and the reaction in the film from this construction; the heat exchanger chapter does the same for the heat flux.",
    },
    note: "The pellet is held at its surface concentration by the case, so no film outside it is modeled; the layer found here "
      + "belongs to the inside of the pellet.  The numbers are the page's arithmetic on the engine's.",
  },
  {
    n: 7,
    title: "Where the subject divides",
    body: "The balance on a differential volume, the three flux laws and the boundary conditions are what every chapter of the "
      + "branch uses.  The questions that remain are which terms matter and which coefficient is needed for the geometry at "
      + "hand.  The table names where each is treated, and marks the sub-branches of this branch that are in preparation.",
  },
];

export interface LocalVariant { id: string; question: string; answer: string; chapters: readonly import("./registry.js").MethodToolId[]; where: string }

export const LOCAL_VARIANTS: readonly LocalVariant[] = [
  { id: "groups", question: "Which transports compete, and which term of the balance governs",
    answer: "The ratios of the three diffusivities and the groups made of a velocity and a length decide which term of the balance can be dropped.",
    chapters: ["dimensionless-groups"], where: "" },
  { id: "scales", question: "Fast and slow processes in one model",
    answer: "A balance whose terms act on very different time scales is reduced to the slow variables, with a stated error.",
    chapters: ["fast-and-slow"], where: "" },
  { id: "pellet", question: "A reaction inside a porous solid",
    answer: "The pellet of this chapter, with the modulus, the shape and the temperature varied and the effectiveness factor drawn.",
    chapters: ["thiele"], where: "" },
  { id: "momentum", question: "Momentum: flow in a pipe and the pressure drop",
    answer: "The balance of momentum integrated over a line gives the mechanical energy balance with friction and fittings.",
    chapters: ["flow-in-a-line"], where: "" },
  { id: "heat", question: "Heat between two streams across a wall",
    answer: "The flux of heat through a wall and two films, with the overall coefficient from the resistances in series.",
    chapters: ["heat-between-two-streams"], where: "" },
  { id: "mass", question: "Mass transfer across a film",
    answer: "Film coefficients, Henry constants and the overall coefficient, with the reaction in the film.",
    chapters: ["one-flux-many-units"], where: "" },
  { id: "local-momentum", question: "The local balance of momentum in a flow",
    answer: "How stress and velocity change from the wall to the middle of a tube in laminar flow, and the thin layer at the wall of a turbulent one.",
    chapters: ["velocity-profile"], where: "" },
  { id: "local-heat", question: "The local balance of heat in a solid or a fluid",
    answer: "Conduction in a wall, a fin and a sphere; convection to a surface.",
    chapters: [], where: "Heat transfer, a sub-branch of this branch, in preparation" },
  { id: "local-mass", question: "The local balance of a species in a fluid",
    answer: "Diffusion with and without a bulk flow, and the penetration of a species into a layer.",
    chapters: [], where: "Mass transfer, a sub-branch of this branch, in preparation" },
  { id: "simultaneous", question: "Heat and mass transported together",
    answer: "Coupled balances such as the humid-air film and the reacting pellet with its temperature.",
    chapters: [], where: "Simultaneous transport, a sub-branch of this branch, in preparation" },
];

export const LOCAL_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "momentum-not-run",
    title: "Momentum is stated, not run",
    body: "The {@component-balance|species balance} and the heat balance of the pellet are solved by the engine; the balance of momentum is "
      + "written in the first section and its law in the second, and the chapter reads no {@velocity-profile|velocity profile} of the engine.  "
      + "The viscosity enters through the table of coefficients alone.  The chapter on velocity profiles puts this law to work in a tube.",
  },
  {
    id: "surface-flux-only",
    title: "The flux is read at the surface",
    body: "The run publishes the flux at the surface of the pellet, as the effectiveness factor beside the one from the volume "
      + "integral, and the concentration profile.  The page forms the surface flux from them and does not differentiate the "
      + "profile; the flux inside the pellet is outside this chapter.",
  },
  {
    id: "teaching-pellet",
    title: "The pellet is a teaching case",
    body: "The rate constant, the conductivity, the heat of reaction and the surface concentration of the pellet are teaching values "
      + "declared in the case, not measurements; the chapter uses them for the form of the balance and for the "
      + "agreement of the engine with its closed form, and quotes no catalyst.",
  },
  {
    id: "ratios-elsewhere",
    title: "The ratios of the coefficients are in the next chapter",
    body: "The table gives the three coefficients and the diffusivities of momentum and of heat; the Prandtl, Schmidt and Lewis "
      + "numbers are ratios of diffusivities and are defined in the chapter on dimensionless groups.",
  },
  {
    id: "page-arithmetic",
    title: "Sums, products and ratios on the page",
    body: "The effective coefficient, the modulus, the center concentration, the temperature rise, the surface flux, the conductance "
      + "and the layer thickness are the page's arithmetic on the engine's numbers, marked so; they test the engine's "
      + "numbers against the definitions, and nothing more.",
  },
];

export const LOCAL_PROBLEM_DATA = {
  film: { delta_mm: 5.0, c1: 0.80, c2: 0.20, D: 2.2e-5 },
  wall: { L: 0.20, k: 0.80, T1: 20.0, T2: -5.0, x: 0.05 },
  pellet: { R_mm: 2.0, k: 10.0, D: 5.0e-6, Rbig_mm: 4.0 },
} as const;

export interface LocalProblem { n: number; title: string; statement: string }
const P = LOCAL_PROBLEM_DATA;
export const LOCAL_PROBLEMS: readonly LocalProblem[] = [
  {
    n: 1, title: "A flux through a stagnant layer",
    statement: `Water vapor diffuses through a stagnant layer of gas ${P.film.delta_mm} mm thick, with ${P.film.c1} mol/m³ of vapor at one face and ${P.film.c2} mol/m³ at the other, and a diffusion coefficient of ${P.film.D} m²/s.  `
      + "Calculate the molar flux, say which way it runs, and calculate the transfer coefficient and the driving force that express the same flux.",
  },
  {
    n: 2, title: "The temperature inside a wall",
    statement: `A wall ${P.wall.L} m thick, with a thermal conductivity of ${P.wall.k} W/(m K), has its faces at ${P.wall.T1} °C and ${P.wall.T2} °C, and the state is steady with no source.  `
      + `Calculate the heat flux and the temperature ${P.wall.x} m from the warm face, and say why the profile is a straight line.`,
  },
  {
    n: 3, title: "A pellet twice as large",
    statement: `A spherical pellet of radius ${P.pellet.R_mm} mm has a first-order rate constant of ${P.pellet.k} 1/s and an effective diffusion coefficient of ${P.pellet.D} m²/s.  `
      + `Calculate the modulus on the radius and the ratio of the concentration at the center to that at the surface, then the same for a radius of ${P.pellet.Rbig_mm} mm, and say what the change shows about the balance.`,
  },
];
