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
  solidLiquidSeparationLesson -- the text of the chapter
  `solid-liquid-separation` (BACKLOG C1033, part 4): steps, limits and
  problems.  The quiz is in solidLiquidSeparationQuiz.ts.

  EVERY NUMBER is read through solidLiquidSeparationFacts.ts from native runs
  of the solids cases (engine) or is arithmetic on them (page).
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import {
  BOWL, BOWL_CASE, CYCLONE, CYCLONE_CASE, DISC, DISC_CASE, LAYERS, MEASURED, SPEEDS, TANK, THICK, THICK_CASE, UNDERFLOWS, areaRatio,
  bowlParticleFall, cutAt, cycloneFlow, diameter, duration, fallReynolds, fallSpeed, g2, g3, g4, governing, gravityArea, layerArea, litres,
  m3h, pct, perHour, splitFromDilutions, stokesLimit, tph, underflowSolids, whole,
} from "./solidLiquidSeparationFacts.js";

const TK = THICK.kpis, BK = BOWL.kpis, DK = DISC.kpis, HK = CYCLONE.kpis;
const FIRST = LAYERS[0]!, SLOW = governing();
const THIN = UNDERFLOWS[0]!, THICKEST = UNDERFLOWS[UNDERFLOWS.length - 1]!;
const FAST = SPEEDS[1]!;

export const SEPARATION_OPENING = "A slurry is a liquid that carries suspended solids. When the solids are denser than the liquid they can be separated by letting them sink, "
  + "under gravity or in a liquid made to rotate. The whole subject rests on one number, the speed at which a particle sinks. "
  + "This chapter calculates it, uses it to size a thickener, replaces gravity by rotation in centrifuges and hydrocyclones, "
  + "and compares the machines by the size they can still catch at a given flow.";

export const SEPARATION_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Settling velocity of one particle",
    defines: [{ id: "stokes-law", name: "Stokes' law", terms: ["Stokes' law", "Stokes's law"] }],
    body: "A particle released in a liquid at rest speeds up until the drag of the liquid balances its weight less its buoyancy. "
      + "The constant speed that follows is its settling velocity, the {@terminal-velocity|terminal velocity} of a particle that sinks in a liquid. "
      + "Stokes' law gives this velocity for a small sphere: it grows with the square of the diameter and with the difference between the two densities, "
      + "and it is inversely proportional to the viscosity of the liquid. The law holds while the {@reynolds-number|Reynolds number} of the particle is below about 1. "
      + `For calcite in water at 25 °C this limit is reached at a diameter of ${g3(stokesLimit())} µm. `
      + `A particle of 10 µm sinks ${g3(perHour(fallSpeed(10)))} m in one hour, and one of 1 µm takes ${duration(1 / fallSpeed(1))} to sink one meter. `
      + "Particles of a few micrometers therefore need either a very large area or a stronger force than gravity.",
    formula: String.raw`u_s = \frac{g\,d^2\,(\rho_s-\rho_\ell)}{18\,\mu},\qquad \mathrm{Re}_p = \frac{\rho_\ell\,u_s\,d}{\mu} < 1`,
    where: [
      { sym: "u_s", means: "settling velocity", unit: "m/s" },
      { sym: "g", means: "acceleration of gravity", unit: "m/s2" },
      { sym: "d", means: "diameter of the particle", unit: "m" },
      { sym: "\\rho_s, \\rho_\\ell", means: "densities of the solid and of the liquid", unit: "kg/m3" },
      { sym: "\\mu", means: "viscosity of the liquid", unit: "Pa s" },
      { sym: "\\mathrm{Re}_p", means: "Reynolds number of the particle", unit: "-" },
      { sym: "\\pi", means: "ratio of the circumference of a circle to its diameter" },
    ],
    derivation: [
      { step: "Weight less buoyancy equals the drag of a sphere in slow flow", eq: String.raw`\frac{\pi d^3}{6}\,(\rho_s-\rho_\ell)\,g = 3\pi\,\mu\,d\,u_s` },
      { step: "The weight grows with the cube of the diameter and the drag with its first power, so the velocity grows with the square", eq: String.raw`u_s = \frac{g\,d^2\,(\rho_s-\rho_\ell)}{18\,\mu}` },
    ],
    note: "For an irregular particle the diameter is the one that sedimentation itself measures, one of its {@equivalent-diameter|equivalent diameters}. "
      + "Above the limit the drag is larger than in slow flow and the law gives a velocity that is too high; the chapter Fluidized beds carries the drag law for any Reynolds number.",
  },
  {
    n: 2,
    title: "Hindered settling and the batch test",
    defines: [
      { id: "hindered-settling", name: "Hindered settling", terms: ["hindered settling"] },
      { id: "batch-settling-test", name: "Batch settling test", terms: ["batch settling test", "batch settling tests", "settling test"] },
    ],
    body: "Hindered settling is the slower sinking of particles that are close to each other. "
      + "The liquid that each one displaces flows upward between its neighbors and holds them back, so they sink together at a velocity set by the concentration. "
      + "A batch settling test measures this velocity: a cylinder is filled with slurry and the height of the boundary between the clear liquid and the solids is read against time. "
      + "From top to bottom the cylinder shows clear liquid, slurry still at the initial concentration, a zone where the concentration rises with depth, "
      + "and at the bottom a compression zone, where the particles rest on each other and their weight squeezes the liquid out. "
      + `In the test of ${THICK_CASE} the slurry starts at ${g3(TK.testC0_kg_m3)} kg of solids per m³. Its boundary sinks at ${g3(perHour(FIRST.v))} m/h at first `
      + `and at ${g3(perHour(SLOW.v))} m/h after ${g3(SLOW.t / 3600)} h, when the layer at the boundary holds ${g3(SLOW.C)} kg/m³. `
      + "One curve therefore gives the settling velocity at every concentration: the slope is the velocity, and the tangent extended back to time zero gives the concentration.",
    formula: String.raw`v = -\frac{\mathrm{d}H}{\mathrm{d}t},\qquad H_i = H + v\,t,\qquad C = \frac{C_0\,H_0}{H_i}`,
    where: [
      { sym: "v", means: "settling velocity of the layer at the boundary", unit: "m/s" },
      { sym: "H", means: "height of the boundary at the time t", unit: "m" },
      { sym: "t", means: "time since the start of the test", unit: "s" },
      { sym: "H_i", means: "height at which the tangent meets the axis of time zero", unit: "m" },
      { sym: "C", means: "concentration of the layer at the boundary", unit: "kg/m3" },
      { sym: "C_0, H_0", means: "initial concentration and initial height", unit: "kg/m3, m" },
    ],
    note: "The construction assumes that the settling velocity depends on the local concentration alone. Particles that stick together or a narrow cylinder change it, so the test is run on the real slurry, at the concentration of the feed.",
  },
  {
    n: 3,
    title: "Area of a thickener",
    defines: [{ id: "thickener", name: "Thickener", terms: ["thickener", "thickeners"] }],
    body: "A thickener is a tank in which a slurry settles continuously: clear liquid leaves over the rim as the overflow, and concentrated slurry leaves at the bottom as the underflow. "
      + "Its area is what limits it. Every layer between the feed and the bottom must let all the solids pass, and carries them by two movements: "
      + "their own settling, and the slow descent of the whole slurry caused by the withdrawal below. A dilute layer settles fast but holds few solids. A dense one holds many but settles slowly. "
      + "The layer that passes the smallest {@flux|flux} of solids needs the largest area, and it sizes the tank. "
      + "The method of Coe and Clevenger calculates the area for every layer of the test and takes the largest. "
      + `For ${g3(TK.solidsMassFlow_kg_s)} kg/s of solids thickened to ${g3(TK.underflowConcentration_kg_m3)} kg/m³ this is ${whole(TK.areaCoeClevenger_m2)} m², set by the layer at ${g3(TK.coeClevenger_C_kg_m3)} kg/m³. `
      + "The method of Talmage and Fitch uses one layer only, the one where compression begins, read by eye on the curve. "
      + "The tangent there is extended to the height that the solids would have at the underflow concentration, and the time found is the time needed. "
      + `It gives ${whole(TK.areaTalmageFitch_m2)} m², a tank ${g3(diameter(TK.areaTalmageFitch_m2))} m across. `
      + `On the same layer the two methods give the same area. Here the first is ${g3(areaRatio(TK))} times the second, because it also counts layers beyond the compression point. `
      + `The gap depends on the target: at ${g3(THIN.underflowConcentration_kg_m3)} kg/m³ the two agree, and at ${g3(THICKEST.underflowConcentration_kg_m3)} kg/m³ the ratio is ${g3(areaRatio(THICKEST))}.`,
    formula: String.raw`A_{CC} = \max_{C<C_u}\ \frac{W}{v}\left(\frac{1}{C}-\frac{1}{C_u}\right),\qquad A_{TF} = \frac{W\,t_u}{C_0\,H_0},\qquad H_u = \frac{C_0\,H_0}{C_u}`,
    where: [
      { sym: "A_{CC}, A_{TF}", means: "area by Coe and Clevenger, and by Talmage and Fitch", unit: "m2" },
      { sym: "W", means: "flow of solids", unit: "kg/s" },
      { sym: "C, v", means: "concentration and settling velocity of a layer of the test", unit: "kg/m3, m/s" },
      { sym: "C_u", means: "concentration of the underflow", unit: "kg/m3" },
      { sym: "H_u", means: "height of the solids of the test at the underflow concentration", unit: "m" },
      { sym: "t_u", means: "time at which the tangent of the compression point reaches that height", unit: "s" },
      { sym: "C_0, H_0", means: "initial concentration and height of the test", unit: "kg/m3, m" },
      { sym: "u", means: "velocity of descent caused by the withdrawal of the underflow", unit: "m/s" },
      { sym: "A", means: "area of the tank", unit: "m2" },
    ],
    derivation: [
      { step: "All the solids leave with the underflow, which fixes the velocity of descent", eq: String.raw`u = \frac{W}{A\,C_u}` },
      { step: "Each layer passes the solids by its settling and by that descent", eq: String.raw`\frac{W}{A} = C\,(v+u)` },
      { step: "Eliminating the velocity of descent gives the area that the layer needs", eq: String.raw`A = \frac{W}{v}\left(\frac{1}{C}-\frac{1}{C_u}\right)` },
    ],
    note: "Both are areas before a safety factor; Wills and Napier-Munn ask for a factor of at least two. The liquid of the overflow is clear in this calculation, which holds when the finest particles have been bound into larger clusters, called flocs.",
  },
  {
    n: 4,
    title: "Radial acceleration and cut size of a tubular bowl",
    defines: [
      { id: "relative-centrifugal-force", name: "Relative centrifugal force", terms: ["relative centrifugal force"] },
      { id: "centrifuge-cut-size", name: "Cut size of a centrifuge", terms: ["cut size of a centrifuge", "cut size of the centrifuge", "cut size of a tubular bowl"] },
    ],
    body: "A centrifuge makes the slurry turn. At a radius r the acceleration is ω²r, and a denser particle moves outward with the velocity of Stokes' law in which ω²r replaces g. "
      + "The relative centrifugal force is this acceleration divided by that of gravity. "
      + `At the wall of the bowl of ${BOWL_CASE}, ${g3(BOWL.geometry.bowlRadius * 1000)} mm from the axis and turning at ${g4(BOWL.geometry.speed)} rpm, it is ${g3(BK.gForce_wall)}. `
      + "A tubular bowl is a long narrow cylinder. The slurry enters at one end and flows along the wall as a layer, and the clarified liquid leaves at the other end. "
      + "A particle is collected when it reaches the wall before the liquid leaves, so the settling time competes with the residence time, the volume of the layer divided by the flow. "
      + `Here the residence time is ${g3(BK.residenceTime_s)} s. `
      + "The cut size of a centrifuge is the size of which half is collected: a particle of this size that starts at the radius dividing the layer into two equal volumes just reaches the wall. "
      + `In this bowl it is ${g3(BK.cutSize_d50_um)} µm, in a liquid ${g3(BK.mu_liquid_Pa_s / DK.mu_liquid_Pa_s)} times as viscous as water. Under gravity the same particle would take ${duration(bowlParticleFall())} to sink one millimeter.`,
    formula: String.raw`d_{50} = \sqrt{\frac{18\,\mu\,Q\,\ln(r_2/r_e)}{(\rho_s-\rho_\ell)\,\omega^2\,V}},\qquad r_e^2 = \frac{r_1^2+r_2^2}{2}`,
    where: [
      { sym: "d_{50}", means: "cut size: half of the particles of this size are collected", unit: "m" },
      { sym: "\\mu", means: "viscosity of the liquid", unit: "Pa s" },
      { sym: "Q", means: "flow of slurry", unit: "m3/s" },
      { sym: "r_1, r_2", means: "radius of the liquid surface and of the wall", unit: "m" },
      { sym: "r_e", means: "radius that divides the liquid layer into two equal volumes", unit: "m" },
      { sym: "\\rho_s, \\rho_\\ell", means: "densities of the solid and of the liquid", unit: "kg/m3" },
      { sym: "\\omega", means: "angular velocity of the bowl", unit: "rad/s" },
      { sym: "V", means: "volume of the liquid layer", unit: "m3" },
      { sym: "r", means: "radius at which the particle is", unit: "m" },
      { sym: "t", means: "time since it entered", unit: "s" },
      { sym: "d", means: "diameter of the particle", unit: "m" },
    ],
    derivation: [
      { step: "Stokes' law with the radial acceleration", eq: String.raw`\frac{\mathrm{d}r}{\mathrm{d}t} = \frac{d^2\,(\rho_s-\rho_\ell)\,\omega^2 r}{18\,\mu}` },
      { step: "Integrated from the starting radius to the wall: the particle speeds up on its way out, and a logarithm appears", eq: String.raw`\ln\frac{r_2}{r_e} = \frac{d^2\,(\rho_s-\rho_\ell)\,\omega^2}{18\,\mu}\,t` },
      { step: "The time available is the residence time; solving for the diameter gives the cut size", eq: String.raw`t = \frac{V}{Q}` },
    ],
    note: `Some books start the particle halfway through the thickness of the layer. That definition gives ${g3(BK.cutSizeHalfLayer_Dpc_um)} µm for the same bowl, the size of which ${pct(BK.gradeEfficiency_at_Dpc)} % is collected, and it is the one of the printed example that the case repeats.`,
  },
  {
    n: 5,
    title: "Sigma factor and the disc stack",
    defines: [
      { id: "sigma-factor", name: "Sigma factor", terms: ["Sigma factor", "Sigma factors"] },
      { id: "disc-stack", name: "Disc stack", terms: ["disc stack", "disc stacks", "disc-stack centrifuge"] },
    ],
    body: "The Sigma factor of a centrifuge is the area of the gravity tank that would collect the same particles from the same flow. "
      + "It splits the problem into two parts. The settling velocity under gravity belongs to the particle and the liquid; Sigma belongs to the machine, its dimensions and its speed. "
      + `The tubular bowl of the preceding section holds ${g3(litres(BK.bowlVolume_m3))} L and has a Sigma of ${whole(BK.sigma_m2)} m². `
      + "A disc stack adds area inside the bowl. Conical discs divide the liquid into many thin spaces, and the slurry flows through them from the outside toward the axis. "
      + "A particle then crosses only the gap between two discs, instead of the whole layer. It meets the underside of the upper disc and slides outward along it with the others, to the wall. "
      + `The areas of the spaces add up. The stack of ${DISC_CASE} has ${g3(DISC.geometry.discSpaces)} spaces between ${g3(DISC.geometry.innerRadius * 100)} and ${g3(DISC.geometry.outerRadius * 100)} cm of radius and turns at ${g4(DISC.geometry.speed)} rpm. `
      + `Its force at the edge is ${g3(DK.gForce_wall)} times gravity, less than that of the tubular bowl, and its Sigma is ${whole(DK.sigma_m2)} m². `
      + `It treats ${g3(m3h(DK.feed_m3_s))} m³/h with a cut size of ${g3(DK.cutSize_d50_um)} µm.`,
    formula: String.raw`Q = 2\,u_{50}\,\Sigma,\qquad \Sigma_{\text{tube}} = \frac{\omega^2 V}{2\,g\,\ln(r_2/r_e)},\qquad \Sigma_{\text{discs}} = \frac{2\pi\,n\,\omega^2\,(r_2^3-r_1^3)}{3\,g\,\tan\theta}`,
    where: [
      { sym: "Q", means: "flow of slurry", unit: "m3/s" },
      { sym: "u_{50}", means: "settling velocity under gravity of a particle of the cut size", unit: "m/s" },
      { sym: "\\Sigma, \\Sigma_{\\text{tube}}, \\Sigma_{\\text{discs}}", means: "Sigma factor, of a tubular bowl and of a disc stack", unit: "m2" },
      { sym: "\\omega", means: "angular velocity", unit: "rad/s" },
      { sym: "V", means: "volume of the liquid layer of the tubular bowl", unit: "m3" },
      { sym: "g", means: "acceleration of gravity", unit: "m/s2" },
      { sym: "r_1, r_2", means: "inner and outer radius of the liquid layer or of the discs", unit: "m" },
      { sym: "r_e", means: "radius that divides the layer of the tubular bowl into two equal volumes", unit: "m" },
      { sym: "n", means: "number of spaces between discs", unit: "-" },
      { sym: "\\theta", means: "angle between a disc and the axis", unit: "rad" },
      { sym: "\\pi", means: "ratio of the circumference of a circle to its diameter" },
    ],
    note: "The factor two in the first equation comes from the definition of the cut size, which collects half of the particles. A gravity tank follows the same equation with its own area in the place of Sigma.",
  },
  {
    n: 6,
    title: "Cut size and water split of a hydrocyclone",
    defines: [
      { id: "hydrocyclone", name: "Hydrocyclone", terms: ["hydrocyclone", "hydrocyclones"] },
      { id: "water-split", name: "Water split of a hydrocyclone", terms: ["water split", "water split of a hydrocyclone"] },
    ],
    body: "A hydrocyclone is a fixed cylinder ending in a cone, in which the slurry turns because it is pumped in along the wall. "
      + "The coarse and dense particles move to the wall, spiral down and leave at the tip as the underflow. "
      + "Most of the liquid turns back in an inner spiral and leaves at the top as the overflow, with the fine particles. "
      + "The result is read on the {@partition-curve|partition curve}, here the fraction of each size that leaves in the underflow. "
      + `In ${CYCLONE_CASE}, a printed test on quartz run here with ${g3(tph(HK.solidsMassFlow_kg_s))} t/h of solids, the cut size is ${g3(HK.d50_um)} µm. `
      + "The water split is the fraction of the feed water that leaves in the underflow. "
      + `It is ${pct(HK.fluidTo_underflow)} % here, and it explains the bypass: the finest particles follow the water, so about the same fraction of them ends in the coarse product whatever their size. `
      + `With this part taken out, the cut size of the rotation alone is ${g3(HK.d50c_um)} µm. `
      + `The test shows how far the assumption goes: of the finest class ${pct(MEASURED[0]!.y)} % was measured in the underflow, a little less than the water. `
      + `The run gives ${pct(HK.solidsTo_underflow)} % of the solids in the underflow, against ${pct(CYCLONE.printedSolidsToUnderflow)} % printed.`,
    formula: String.raw`a_k = R_f + (1-R_f)\,c_k,\qquad \frac{W_u}{W_f} = \frac{D_o-D_f}{D_o-D_u}`,
    where: [
      { sym: "a_k", means: "fraction of the size class k that leaves in the underflow", unit: "-" },
      { sym: "R_f", means: "water split", unit: "-" },
      { sym: "c_k", means: "the same fraction for the rotation alone", unit: "-" },
      { sym: "W_u, W_f", means: "flows of solids in the underflow and in the feed", unit: "kg/s" },
      { sym: "D_f, D_u, D_o", means: "dilution, water over solids by mass, of the feed, the underflow and the overflow", unit: "-" },
    ],
    note: "The second relation is the balance of water around the hydrocyclone. It gives the split of the solids from three samples, without a flow meter.",
  },
  {
    n: 7,
    title: "Cut size against flow, and the choice of the machine",
    body: "For one slurry the machines are compared by the smallest size they still catch at a given flow. In the gravity tank and in both centrifuges the cut size grows with the square root of the flow, "
      + "so on logarithmic axes each machine is a line of the same slope, and a larger area moves the line down. "
      + `At ${g3(m3h(DK.feed_m3_s))} m³/h of calcite in water the disc stack of the case cuts at ${g3(DK.cutSize_d50_um)} µm and a gravity tank of ${TANK} m² at ${g3(cutAt(TANK, DK.feed_m3_s))} µm. `
      + `To equal the disc stack the tank would need ${whole(DK.sigma_m2)} m², close to one hectare. `
      + `Particles of 10 µm ask for only ${g3(gravityArea(10))} m² at that flow, and gravity is then enough. `
      + `The hydrocyclone of the test cuts far higher, at ${g3(HK.d50_um)} µm, on ${g3(cycloneFlow())} m³/h: it sorts a slurry by size and delivers two slurries. `
      + "The thickener answers another need, to remove water from a large flow of solids, and it is sized by the velocity of hindered settling. "
      + "The cut size also grows as the difference of density shrinks. When solid and liquid have nearly the same density, or when the solid must leave as a cake, the slurry is filtered.",
    formula: String.raw`d_{50} = \sqrt{\frac{9\,\mu\,Q}{(\rho_s-\rho_\ell)\,g\,\Sigma}}`,
    where: [
      { sym: "d_{50}", means: "cut size", unit: "m" },
      { sym: "\\mu", means: "viscosity of the liquid", unit: "Pa s" },
      { sym: "Q", means: "flow of slurry", unit: "m3/s" },
      { sym: "\\rho_s, \\rho_\\ell", means: "densities of the solid and of the liquid", unit: "kg/m3" },
      { sym: "g", means: "acceleration of gravity", unit: "m/s2" },
      { sym: "\\Sigma", means: "Sigma factor of the centrifuge, or the area of the gravity tank", unit: "m2" },
    ],
    leadsTo: {
      tool: "filter-press-cycle", toolLabel: "Cake filtration: the filter-press cycle", stepTitle: "Constant-pressure cake filtration",
      body: `The underflow of the thickener of this chapter is still ${pct(1 - underflowSolids())} % water by mass. A filter holds the solids on a cloth and pushes the liquid through, whatever the density of the solid.`,
    },
  },
];

export const SEPARATION_LIMITS: readonly LessonLimit[] = [
  { id: "dilute-spheres", title: "Spheres that settle alone",
    body: `The centrifuge results use Stokes' law for spheres at low concentration: ${pct(DK.solidsVolumeFraction_feed)} % of solids by volume in the disc stack. In a concentrated feed the particles hinder each other and the real cut size is larger. `
      + "For the finest particles the random motion caused by the molecules of the liquid also competes with settling." },
  { id: "area-unverified", title: "Two methods, one test",
    body: "The settling data come from a textbook problem printed without its answer. The two areas are what the constructions give on those data, and they are held to each other on one layer, where they must agree. "
      + "The compression point is a reading by eye, and the area by Talmage and Fitch moves with it." },
  { id: "ideal-sigma", title: "An ideal Sigma",
    body: "Sigma is calculated for smooth, evenly shared flow. Ambler measured 55 % of the calculated value in a disc machine on a clay. Machines of the same kind are compared by the ratio of their Sigma factors, and two different kinds with a measured efficiency for each." },
  { id: "disc-illustration", title: "The disc stack is an illustration",
    body: `The dimensions of the machine of ${DISC_CASE} are plausible values chosen for the case. Its Sigma is checked against the printed formula and not against a machine.` },
  { id: "curve-in-sample", title: "The hydrocyclone curve describes one test",
    body: "The partition curve and the water split of the hydrocyclone were taken from the test they are drawn with. They close its balances. Another geometry, pressure or slurry needs its own test or a correlation." },
];

// ---- problems ------------------------------------------------------------------------------

const D1 = 20, DEPTH = 2, TARGET = 0.4;
const ratio = TARGET / BK.cutSize_d50_um;
export interface SeparationProblem { n: number; title: string; statement: string; lines: readonly string[]; error: string }
export const SEPARATION_PROBLEMS: readonly SeparationProblem[] = [
  {
    n: 1, title: "Time to settle in a tank",
    statement: `Calculate the settling velocity of a calcite particle of ${D1} µm in water at 25 °C (densities ${g4(DK.rho_solid)} and ${g3(DK.rho_liquid)} kg/m³, viscosity ${g3(DK.mu_liquid_Pa_s * 1000)} mPa·s), the time to sink ${DEPTH} m, and the Reynolds number.`,
    lines: [
      `Stokes' law: 9.81 × (${D1}×10⁻⁶)² × (${g4(DK.rho_solid)} − ${g3(DK.rho_liquid)}) / (18 × ${g3(DK.mu_liquid_Pa_s * 1000)}×10⁻³) = ${g3(fallSpeed(D1) * 1000)} mm/s.`,
      `Time: ${DEPTH} m over that velocity is ${duration(DEPTH / fallSpeed(D1))}.`,
      `The Reynolds number is ${g2(fallReynolds(D1))}, below 1, so the law holds.`,
      `At half the size the velocity is four times lower and the time is ${duration(DEPTH / fallSpeed(D1 / 2))}.`,
    ],
    error: "Using the density of the solid instead of the difference between the densities. In water that overestimates the velocity of calcite by more than a half.",
  },
  {
    n: 2, title: "Area from one layer of the test",
    statement: `In the test of the chapter the layer of ${g3(SLOW.C)} kg/m³ settles at ${g3(perHour(SLOW.v) * 1000)} mm/h. Calculate the thickener area it asks for with ${g3(TK.solidsMassFlow_kg_s)} kg/s of solids and an underflow of ${g3(TK.underflowConcentration_kg_m3)} kg/m³, and the diameter of the tank with a safety factor of two.`,
    lines: [
      `Liquid to remove per kg of solids: 1/${g3(SLOW.C)} − 1/${g3(TK.underflowConcentration_kg_m3)} = ${g3((1 / SLOW.C - 1 / TK.underflowConcentration_kg_m3) * 1000)} L.`,
      `Times the flow of solids, over the settling velocity: ${whole(layerArea(SLOW.C, SLOW.v, TK.underflowConcentration_kg_m3))} m².`,
      `With the factor of two the tank is ${g3(diameter(2 * layerArea(SLOW.C, SLOW.v, TK.underflowConcentration_kg_m3)))} m across.`,
    ],
    error: `Using the settling velocity of the feed. The layer at ${g3(FIRST.C)} kg/m³ asks for only ${whole(layerArea(FIRST.C, FIRST.v, TK.underflowConcentration_kg_m3))} m², and the solids would pile up on the slower layers below it.`,
  },
  {
    n: 3, title: "A finer cut in the same bowl",
    statement: `The tubular bowl of the chapter cuts at ${g3(BK.cutSize_d50_um)} µm. Calculate the change in flow, or in speed, that brings the cut size to ${TARGET} µm.`,
    lines: [
      "The cut size grows with the square root of the flow and falls in proportion to the speed.",
      `By the flow alone: (${TARGET}/${g3(BK.cutSize_d50_um)})² = ${g3(ratio * ratio)} of the present flow.`,
      `By the speed alone: ${g3(BK.cutSize_d50_um)}/${TARGET} = ${g3(1 / ratio)} times the present speed, ${g3(BOWL.geometry.speed / ratio)} rpm.`,
      `Choupo run at ${g3(FAST.speed_rpm / BOWL.geometry.speed)} times the speed gives ${g3(FAST.cutSize_d50_um)} µm, half of the first cut size, as the rule says.`,
    ],
    error: "Changing the flow in proportion to the cut size. The area asked for grows with the inverse square of the size.",
  },
  {
    n: 4, title: "Split of the solids from three samples",
    statement: `Around a hydrocyclone the ratio of water to solids is ${g3(HK.feed_dilution)} in the feed, ${g3(HK.underflow_dilution)} in the underflow and ${g3(HK.overflow_dilution)} in the overflow. Calculate the fraction of the solids and the fraction of the water that leave in the underflow.`,
    lines: [
      "Take one tonne of solids in the feed and a fraction S in the underflow.",
      `Balance of water: ${g3(HK.feed_dilution)} = ${g3(HK.underflow_dilution)} S + ${g3(HK.overflow_dilution)} (1 − S), so S = ${g3(splitFromDilutions())}.`,
      `Water in the underflow: ${g3(splitFromDilutions())} × ${g3(HK.underflow_dilution)} / ${g3(HK.feed_dilution)} = ${g3((splitFromDilutions() * HK.underflow_dilution) / HK.feed_dilution)} of the feed water.`,
      `The run gives the same two numbers, ${g3(HK.solidsTo_underflow)} and ${g3(HK.fluidTo_underflow)}.`,
    ],
    error: "Averaging the dilutions of the two products. Each one counts with its own tonnes of solids.",
  },
];

