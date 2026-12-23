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
  cyclonesLesson -- the text of the chapter `cyclones` (BACKLOG C1033,
  part 2): the sections, the limits and the worked problems.  Every number in
  the text is read from cyclonesFacts; the ranges of practice are those
  printed in EPA-452/F-03-005.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import {
  COARSE_DUST, DESIGN, DUST, DUST_CASE, FILTER, FILTER_CASE, FINE, FINE_DUST, FLOW, HEAVY, HOURS, LIGHT, LIMIT_LOADING, LOAD_CASE, SHEET, TEST, TEST_CASE,
  TEST_DECLARED, TRAIN, battery, collected, cutLaw, driftReynolds, driftSpeed, dustPerVolume, escapingBelow, feedBelow, flightTime, g2, g3, g4, grams,
  inletWidth, kPa, lappleGrade, milligrams, modelOf, pct, perYear, power, single, timesGravity, velocityHead,
} from "./cyclonesFacts.js";

const K = DUST.kpis, LL = modelOf("LeithLicht"), IL = modelOf("IoziaLeith"), BA = modelOf("Barth");
const WIDE = single(0.65), WIDEST = single(0.8), ONE = single(0.5), SIXTEEN = battery(0.8, 16), FOUR = battery(0.65, 4);
const P1 = power(ONE.Q_gas, ONE.dP_cyclone);

export const CYCLONES_OPENING = "Dust in a gas can be removed without a filter and without moving parts, by making the gas turn. "
  + "A cyclone does this in a vessel with the shape of a cylinder that ends in a cone. It captures the large particles and lets the small ones escape. "
  + "This chapter calculates where the limit between the two lies, what fraction of a given dust is captured, "
  + "how much fan power the rotation costs, and why several small cyclones do better than a large one.";

export const CYCLONES_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Gas flow and dimensions of a cyclone",
    defines: [{ id: "gas-cyclone", name: "Gas cyclone", terms: ["gas cyclone", "gas cyclones"] }],
    body: "A gas cyclone is a fixed vessel in which a dusty gas turns because it enters along the wall, and the particles are thrown outward. "
      + "The gas forms two spirals, one inside the other. The outer one goes down near the wall. Near the bottom of the cone the gas turns back, "
      + "and the inner spiral rises along the axis and leaves through the exit tube. The particles that reach the wall slide down it and fall into a closed hopper. "
      + "The exit tube goes some way into the body, so that the entering gas cannot pass straight to the exit. "
      + "Seven lengths describe the shape, and they are given as fractions of the diameter of the body. A design is a set of these fractions, and a cyclone of any size can be built from it. "
      + `The one drawn here is the standard design of Lapple: an inlet ${g3(DESIGN.inletHeight)} D high and ${g3(DESIGN.inletWidth)} D wide, an exit tube of ${g3(DESIGN.exitDiameter)} D and a total height of ${g3(DESIGN.totalHeight)} D. `
      + `The example of the chapter, ${DUST_CASE}, has a body of ${g3(K.bodyDiameter)} m and treats ${g3(K.Q_gas)} m³/s of nitrogen with ${g3(dustPerVolume())} g/m³ of silica dust. The gas enters at ${g3(K.inletVelocity)} m/s.`,
    formula: String.raw`v = \frac{Q}{a\,b}`,
    where: [
      { sym: "v", means: "velocity of the gas in the inlet", unit: "m/s" },
      { sym: "Q", means: "flow of gas", unit: "m3/s" },
      { sym: "a, b", means: "height and width of the inlet", unit: "m" },
    ],
    note: "The same principle works on a liquid, in a {@hydrocyclone|hydrocyclone}. The dust outlet of a gas cyclone is kept closed against air: air that leaks in there blows dust back into the inner spiral.",
  },
  {
    n: 2,
    title: "Cut size from the flight of a particle",
    defines: [{ id: "cyclone-cut-size", name: "Cut size of a cyclone", terms: ["cut size of a cyclone", "cut size of the cyclone"] }],
    body: "A particle carried around by the gas needs a force toward the axis to stay on its circle. The gas gives only its drag, so the particle drifts outward, "
      + "at the velocity where the drag balances the centrifugal force. This is {@stokes-law|Stokes' law} with v²/r in the place of g. "
      + `In the example this acceleration is ${g3(timesGravity())} times that of gravity at the wall, and a silica particle of ${g3(K.d50_micron)} µm drifts at ${g3(driftSpeed(K.d50_micron))} m/s. `
      + "The gas moves as a layer as wide as the inlet and makes a number of turns, five here, before it turns back. "
      + `That takes ${g3(flightTime())} s. A particle is captured when it crosses the layer to the wall in this time. `
      + "The cut size of a cyclone is the size of which half is captured: a particle of this size that starts in the middle of the layer just reaches the wall. "
      + `In the example it is ${g3(K.d50_micron)} µm. `
      + "The derivation shows an unexpected result, that the radius cancels. A smaller radius raises the acceleration and shortens the path of each turn by the same factor. "
      + "The diameter still matters, through the width of the layer and the velocity.",
    formula: String.raw`d_{50} = \sqrt{\frac{9\,\mu\,b}{2\pi\,N_e\,v\,(\rho_p-\rho_g)}}`,
    where: [
      { sym: "d_{50}", means: "cut size: half of the particles of this size are captured", unit: "m" },
      { sym: "\\mu", means: "viscosity of the gas", unit: "Pa s" },
      { sym: "b", means: "width of the inlet and of the layer of gas", unit: "m" },
      { sym: "N_e", means: "number of turns of the gas in the outer spiral", unit: "-" },
      { sym: "v", means: "velocity of the gas in the inlet and in the layer", unit: "m/s" },
      { sym: "\\rho_p, \\rho_g", means: "densities of the particle and of the gas", unit: "kg/m3" },
      { sym: "u_r", means: "drift velocity of the particle toward the wall", unit: "m/s" },
      { sym: "d", means: "diameter of the particle", unit: "m" },
      { sym: "r", means: "radius of the turn", unit: "m" },
      { sym: "t", means: "time of the gas in the outer spiral", unit: "s" },
      { sym: "\\pi", means: "ratio of the circumference of a circle to its diameter" },
    ],
    derivation: [
      { step: "The centrifugal force on the particle, less that on the gas it displaces, equals the drag of slow flow", eq: String.raw`\frac{\pi d^3}{6}\,(\rho_p-\rho_g)\,\frac{v^2}{r} = 3\pi\,\mu\,d\,u_r` },
      { step: "This gives the drift velocity", eq: String.raw`u_r = \frac{d^2\,(\rho_p-\rho_g)\,v^2}{18\,\mu\,r}` },
      { step: "The time available is the length of the turns over the velocity", eq: String.raw`t = \frac{2\pi\,r\,N_e}{v}` },
      { step: "The particle of the cut size crosses half of the layer in that time, and the radius cancels", eq: String.raw`\frac{b}{2} = u_r\,t = \frac{2\pi\,N_e\,v\,d_{50}^2\,(\rho_p-\rho_g)}{18\,\mu}` },
      { step: "Solved for the diameter", eq: String.raw`d_{50} = \sqrt{\frac{9\,\mu\,b}{2\pi\,N_e\,v\,(\rho_p-\rho_g)}}` },
    ],
    note: `The law of slow flow holds here: the {@reynolds-number|Reynolds number} of the particle of the cut size is ${g2(driftReynolds(K.d50_micron))}. The number of turns is an assumption of the model and the case declares it.`,
  },
  {
    n: 3,
    title: "Grade efficiency by five models",
    defines: [{ id: "grade-efficiency", name: "Grade efficiency", terms: ["grade efficiency", "grade-efficiency curve"] }],
    body: "The grade efficiency is the fraction captured of the particles of one size. Drawn against size it is the {@partition-curve|partition curve} of the cyclone. "
      + "In a real cyclone the curve is smooth, since particles start at every distance from the wall and turbulence mixes them. "
      + "Lapple's model describes it with the cut size alone. "
      + `It gives ${pct(lappleGrade(2))} % at twice the cut size and ${pct(lappleGrade(0.5))} % at half of it. `
      + "Other models keep the same two forces and change the picture of the flow. Leith and Licht let the turbulence mix the dust that is still in the gas at every level. "
      + "Barth, and also Iozia and Leith, look at the edge of the inner spiral, where the gas flows inward: the particle of the cut size stays there on a circular orbit, held between the drag and the centrifugal force. "
      + "Muschelknautz adds the effect of the amount of dust, which the section on dust loading describes. "
      + `For one cyclone, one gas and one solid, the cut sizes go from ${g3(LL.d50_micron)} µm (Leith and Licht) to ${g3(BA.d50_micron)} µm (Barth). `
      + `This is a factor of ${g3(BA.d50_micron / LL.d50_micron)} between accepted models. The slopes differ as well: at 1 µm Leith and Licht give ${pct(LL.eta[10])} % and Barth ${pct(BA.eta[10])} %. `
      + "A calculated cut size is therefore an estimate. The guarantee of a cyclone rests on a measurement made on the same design.",
    formula: String.raw`\eta(d) = \frac{1}{1+(d_{50}/d)^{\beta}}`,
    where: [
      { sym: "\\eta(d)", means: "grade efficiency, the fraction captured of the particles of diameter d", unit: "-" },
      { sym: "d", means: "diameter of the particle", unit: "m" },
      { sym: "d_{50}", means: "cut size", unit: "m" },
      { sym: "\\beta", means: "slope of the curve: 2 for Lapple, 3 for Muschelknautz, 3.5 for Iozia and Leith, 4 for Barth", unit: "-" },
    ],
    note: `The curve of Leith and Licht is an exponential and has another form. In the model of Iozia and Leith the printed coefficient of the velocity law gives speeds above that of sound, and the engine uses one ten times smaller. Its curve, with a cut size of ${g3(IL.d50_micron)} µm, therefore has less support than the others.`,
  },
  {
    n: 4,
    title: "Efficiency on a dust of many sizes",
    body: "The overall efficiency is the captured mass over the mass of dust that enters. It is the sum over the size classes of the mass fraction of the class times its grade efficiency. "
      + "It therefore belongs to the cyclone and the dust together. "
      + `The dust of the example has six classes from ${g3(COARSE_DUST.size[0])} to ${g3(COARSE_DUST.size[5])} µm, and the cyclone captures ${pct(K.efficiency)} % of its mass. `
      + `With a finer dust the same cyclone, at the same cut size of ${g3(FINE.kpis.d50_micron)} µm, captures ${pct(FINE.kpis.efficiency)} %. `
      + "An efficiency quoted without the size distribution of the dust says little. "
      + "The cyclone also changes the dust that remains in the gas. "
      + `Particles of 5 µm or less are ${pct(feedBelow(5))} % of the dust that enters and ${pct(escapingBelow(5))} % of the dust that escapes. `
      + "A second cyclone equal to the first would capture a smaller fraction, since the easy particles are already gone.",
    formula: String.raw`\eta = \sum_k m_k\,\eta(d_k),\qquad m_k' = \frac{m_k\,\left(1-\eta(d_k)\right)}{1-\eta}`,
    where: [
      { sym: "\\eta", means: "overall efficiency", unit: "-" },
      { sym: "m_k", means: "mass fraction of the size class k in the dust that enters", unit: "-" },
      { sym: "\\eta(d_k)", means: "grade efficiency at the size of the class", unit: "-" },
      { sym: "m_k'", means: "mass fraction of the class in the dust that leaves with the gas", unit: "-" },
    ],
    note: "The {@particle-size-distribution|particle-size distribution} is measured on the real dust. The classes below the cut size decide the emission, so they are the ones to measure well.",
  },
  {
    n: 5,
    title: "Dust loading",
    body: "The loading is the mass of dust per mass of gas at the inlet. A turning gas can keep only a certain amount of dust in suspension. "
      + "In the Muschelknautz model the dust above a limit loading is thrown to the wall as soon as it enters, whatever its size, and only the rest is sorted by size. "
      + `With the limit of ${g3(LIMIT_LOADING)} kg/kg used in ${LOAD_CASE}, the efficiency rises from ${pct(LIGHT.efficiency)} % at ${g3(LIGHT.loading)} kg/kg to ${pct(HEAVY.efficiency)} % at ${g3(HEAVY.loading)} kg/kg. `
      + `The amount that escapes tells more than the efficiency. Beyond the limit it stays at ${g3(grams(HEAVY.solidsEscaped_mass))} g/s, however much dust enters. `
      + "More dust gives a better efficiency, and the gas that leaves is as dusty as at the limit loading.",
    formula: String.raw`\eta = \eta_L + (1-\eta_L)\,\eta_i,\qquad \eta_L = 1-\frac{c_L}{c}\ \ (c>c_L)`,
    where: [
      { sym: "\\eta", means: "overall efficiency", unit: "-" },
      { sym: "\\eta_L", means: "fraction thrown to the wall at the inlet, zero below the limit loading", unit: "-" },
      { sym: "\\eta_i", means: "efficiency of the sorting by size on the rest of the dust", unit: "-" },
      { sym: "c", means: "loading at the inlet", unit: "kg/kg" },
      { sym: "c_L", means: "limit loading", unit: "kg/kg" },
    ],
    note: "The limit loading is a value declared for the calculation. It depends on the dust and on the cyclone, and a measurement of the efficiency at two loadings gives it. "
      + "Far above the limit more than half of every size is captured, so the cut size loses its meaning.",
  },
  {
    n: 6,
    title: "Pressure drop and fan power",
    defines: [{ id: "inlet-velocity-heads", name: "Inlet velocity heads", terms: ["inlet velocity heads", "inlet velocity head"] }],
    body: "The gas loses pressure in the cyclone because its energy of rotation is not recovered at the exit, and by friction on the walls. "
      + "The loss is counted in inlet velocity heads, the number of times it contains the kinetic energy of one cubic meter of gas at the inlet, ρv²/2. "
      + "By the correlation of Shepherd and Lapple this number depends only on the shape. "
      + `It is ${g3(K.eulerNumber)} for the standard design. `
      + `In the example one velocity head is ${g3(velocityHead())} Pa and the pressure drop is ${kPa(K.dP_cyclone)} kPa. `
      + `A fan must give this energy to every cubic meter of gas. At ${g3(K.Q_gas)} m³/s that is ${g3(P1)} kW given to the gas, and the motor draws more, according to the efficiency of the fan. `
      + "The velocity therefore has a price. For a given cyclone the pressure drop grows with the square of the flow and the power with its cube, while the cut size falls only with the square root. "
      + `The fact sheet of the U.S. Environmental Protection Agency gives ${g3(SHEET.velocity)} m/s as the best operating velocity and ${g3(SHEET.pressure.efficient[0] / 1000)} to ${g3(SHEET.pressure.efficient[1] / 1000)} kPa as common for high-efficiency cyclones. `
      + `The example works at ${g3(K.inletVelocity)} m/s and about twice that pressure drop: its body is small for the flow.`,
    formula: String.raw`\Delta P = N_H\,\frac{\rho_g\,v^2}{2},\qquad N_H = \frac{16\,a\,b}{D_e^2},\qquad P = Q\,\Delta P`,
    where: [
      { sym: "\\Delta P", means: "pressure drop of the gas", unit: "Pa" },
      { sym: "N_H", means: "number of inlet velocity heads", unit: "-" },
      { sym: "\\rho_g", means: "density of the gas", unit: "kg/m3" },
      { sym: "v", means: "velocity of the gas in the inlet", unit: "m/s" },
      { sym: "a, b", means: "height and width of the inlet", unit: "m" },
      { sym: "D_e", means: "diameter of the exit tube", unit: "m" },
      { sym: "P", means: "power given to the gas", unit: "W" },
      { sym: "Q", means: "flow of gas", unit: "m3/s" },
    ],
    note: "The product of flow and pressure drop is the power for a gas of constant density, a good approximation while the pressure drop is a few percent of the pressure.",
  },
  {
    n: 7,
    title: "Body diameter and cyclones in parallel",
    body: "At a fixed flow a smaller body gives a finer cut and a higher pressure drop. "
      + `Reducing the diameter from ${g3(WIDEST.bodyDiameter)} to ${g3(ONE.bodyDiameter)} m takes the cut size from ${g3(WIDEST.d50_micron)} to ${g3(ONE.d50_micron)} µm and the pressure drop from ${kPa(WIDEST.dP_cyclone)} to ${kPa(ONE.dP_cyclone)} kPa. `
      + "The pressure drop grows with the fourth power of the reduction, because the velocity grows with its square. "
      + "Cyclones in parallel avoid this. The flow is divided among several small cyclones whose inlets have, together, the area of the single one. "
      + "The velocity stays the same and so does the pressure drop, and each layer of gas is narrower, so the particles have a shorter way to the wall. "
      + "The cut size then falls with the square root of the diameter. "
      + `Sixteen cyclones of ${g3(SIXTEEN.bodyDiameter)} m in the place of one of ${g3(WIDEST.bodyDiameter)} m cut at ${g3(SIXTEEN.d50_micron)} µm, almost the cut of the single cyclone of ${g3(ONE.bodyDiameter)} m, `
      + `and the pressure drop is ${kPa(SIXTEEN.dP_cyclone)} kPa in the place of ${kPa(ONE.dP_cyclone)} kPa. The power falls from ${g3(P1)} kW to ${g3(power(ONE.Q_gas, SIXTEEN.dP_cyclone))} kW. `
      + "The price is paid in construction: many bodies, and a common inlet chamber that must share the gas evenly among them. "
      + `A single cyclone is common up to ${g3(SHEET.flow[1])} m³/s, and larger flows go to several in parallel.`,
    formula: String.raw`\Delta P \propto \frac{Q^2}{D^4},\qquad d_{50} \propto \sqrt{\frac{D^3}{Q}},\qquad D_n = \frac{D_1}{\sqrt{n}}\ \Rightarrow\ \frac{d_{50,n}}{d_{50,1}} = n^{-1/4}`,
    where: [
      { sym: "\\Delta P", means: "pressure drop", unit: "Pa" },
      { sym: "Q", means: "flow of gas in one cyclone", unit: "m3/s" },
      { sym: "D", means: "diameter of the body", unit: "m" },
      { sym: "d_{50}", means: "cut size", unit: "m" },
      { sym: "n", means: "number of cyclones in parallel", unit: "-" },
      { sym: "D_1, D_n", means: "diameter of the single cyclone and of each of the n cyclones", unit: "m" },
      { sym: "d_{50,1}, d_{50,n}", means: "cut size of the single cyclone and of each of the n cyclones", unit: "m" },
    ],
    note: `The proportions follow from Lapple's cut size and from the pressure drop, for one design, one gas and one solid. The model continues to improve the cut at any velocity; the fact sheet places the best velocity at ${g3(SHEET.velocity)} m/s.`,
  },
  {
    n: 8,
    title: "Bag filter after the cyclone",
    defines: [{ id: "bag-filter", name: "Bag filter", terms: ["bag filter", "bag filters"] }],
    body: "A bag filter is a set of cloth bags through which the gas passes, and the layer of dust that builds up on the cloth stops the next particles. "
      + `On the dust of the example the filter of ${FILTER_CASE} captures ${g4(FILTER.kpis.efficiency * 100)} % at ${kPa(FILTER.kpis.dP_filter)} kPa, against ${pct(K.efficiency)} % and ${kPa(K.dP_cyclone)} kPa for the cyclone. It captures more and, with the ${g3(FILTER.kpis.arealDustLoad)} kg/m² of dust that the case lets build up on the cloth, at a lower pressure drop. `
      + "The cyclone keeps its place in front of the filter. "
      + `It takes ${g3(grams(K.solidsCaptured_mass))} of the ${g3(grams(K.solidsIn_mass))} g/s of dust, so the filter receives ${g3(K.solidsIn_mass / TRAIN.solidsIn_mass)} times less and the bags are cleaned less often. `
      + `The emission falls only by ${g2((1 - TRAIN.solidsEscaped_mass / FILTER.kpis.solidsEscaped_mass) * 100)} %, from ${g3(milligrams(FILTER.kpis.solidsEscaped_mass))} mg/s for the filter alone to ${g3(milligrams(TRAIN.solidsEscaped_mass))} mg/s for the two in series, because the particles that pass the filter are the small ones, which the cyclone had let through. `
      + `The ranges printed for cyclones say the same. For particles below 2.5 µm a high-efficiency cyclone captures ${SHEET.ranges[2].pm25} %. `
      + "A cyclone is enough when the dust is coarse or the product is to be recovered dry, as after a spray dryer, and it also serves in hot gas: cyclones have worked at "
      + `${g3(SHEET.temperature)} °C. `
      + "When the limit of emission depends on particles of a few micrometers, a bag filter, an electrostatic precipitator or a wet scrubber follows it.",
    formula: String.raw`\eta_{12} = 1-(1-\eta_1)(1-\eta_2)`,
    where: [
      { sym: "\\eta_{12}", means: "overall efficiency of two machines in series", unit: "-" },
      { sym: "\\eta_1", means: "efficiency of the first on the dust that enters", unit: "-" },
      { sym: "\\eta_2", means: "efficiency of the second on the dust that the first lets through", unit: "-" },
    ],
    note: `The second efficiency belongs to the finer dust: the filter captures ${g4(TRAIN.efficiency * 100)} % of the dust that escapes from the cyclone, less than its ${g4(FILTER.kpis.efficiency * 100)} % on the original dust. Sticky dust is unsuited to a cyclone.`,
    leadsTo: {
      tool: "particle-size-milling", toolLabel: "Particle size, milling and screening", stepTitle: "Screening: partition curve, cut size and bypass",
      body: "A screen also sorts a solid by size and is described by the same curve, with openings in the place of the rotation.",
    },
  },
];

export const CYCLONES_LIMITS: readonly LessonLimit[] = [
  { id: "five-turns", title: "A declared number of turns",
    body: `Lapple's cut size contains the number of turns of the gas, ${g3(K.numberOfTurns)} in every run of the chapter. It is an effective number that the case declares, and the cut size varies with its inverse square root.` },
  { id: "measured", title: "Agreement with measurements",
    body: `${TEST_CASE} has the size, flow and oil mist of the cyclone tested by Dirgo and Leith (1985). It holds the result of the calculation, ${g3(TEST.d50_micron)} µm by the model of Iozia and Leith; the measured efficiencies stay in the paper. `
      + `As shipped the case takes the inlet area of the standard design, which gives ${g3(TEST.inletVelocity)} m/s and ${g3(TEST.dP_cyclone)} Pa. With the seven lengths of the tested design written in, the run gives ${g3(TEST_DECLARED.inletVelocity)} m/s, ${g2(TEST_DECLARED.eulerNumber)} velocity heads and ${g3(TEST_DECLARED.dP_cyclone)} Pa, with the same cut size.` },
  { id: "return-of-dust", title: "Dust that returns to the gas",
    body: "The models assume that a particle that touches the wall stays captured. In service air that leaks in at the dust outlet carries dust back into the gas, and solid particles can bounce from the wall, which drops of oil do not. Both lower the efficiency." },
  { id: "pressure-in-streams", title: "Pressure of the clean gas",
    body: "The pressure drop is a result of the cyclone, printed beside its efficiency. The stream of clean gas is written at the pressure of the inlet, so the fan is sized from the pressure drop." },
  { id: "aerodynamic", title: "Two definitions of size",
    body: "The runs use the geometric diameter of a sphere with the density of silica. The printed ranges for particles of 10 and 2.5 µm use the aerodynamic diameter, that of a sphere with the density of water that settles at the same speed. A silica particle has an aerodynamic diameter larger than its own." },
];

// ---- problems ------------------------------------------------------------------------------

const F5 = FINE_DUST, D2 = FLOW[1]!, D1 = FLOW[0]!, UP = D2.Q_gas / D1.Q_gas;
export interface CycloneProblem { n: number; title: string; statement: string; lines: readonly string[]; error: string }
export const CYCLONES_PROBLEMS: readonly CycloneProblem[] = [
  {
    n: 1, title: "Cut size of a cyclone",
    statement: `Nitrogen at 300 K (viscosity ${g3(K.mu_gas * 1e6)} µPa·s, density ${g3(K.rho_gas)} kg/m³) carries silica of ${g4(K.rho_particle)} kg/m³ into a standard cyclone with a body of ${g3(K.bodyDiameter)} m, at ${g3(K.Q_gas)} m³/s. The gas makes ${g3(K.numberOfTurns)} turns. Calculate the inlet velocity and the cut size.`,
    lines: [
      `Inlet: ${g3(DESIGN.inletHeight * K.bodyDiameter)} m high and ${g3(inletWidth())} m wide, so v = ${g3(K.Q_gas)} / (${g3(DESIGN.inletHeight * K.bodyDiameter)} × ${g3(inletWidth())}) = ${g3(K.inletVelocity)} m/s.`,
      `Cut size: √(9 × ${g3(K.mu_gas * 1e6)}×10⁻⁶ × ${g3(inletWidth())} / (2π × ${g3(K.numberOfTurns)} × ${g3(K.inletVelocity)} × ${g4(K.rho_particle - K.rho_gas)})) = ${g3(cutLaw())} µm.`,
      `The run of ${DUST_CASE} gives ${g3(K.d50_micron)} µm.`,
    ],
    error: `Using the diameter of the body in the place of the width of the inlet. The layer that the particle crosses is ${g3(1 / DESIGN.inletWidth)} times narrower than the body, and the cut size would come out twice too large.`,
  },
  {
    n: 2, title: "Efficiency on a finer dust",
    statement: `The grade efficiency of the cyclone of problem 1 is ${F5.eta.map((e) => g3(e)).slice(0, 5).join(", ")} at ${F5.size.map((s) => g3(s)).slice(0, 5).join(", ")} µm. Calculate the fraction captured of a dust with mass fractions ${F5.feed.map((e) => g3(e)).slice(0, 5).join(", ")} in these classes, and the share of the finest class in the dust that escapes.`,
    lines: [
      `Sum over the classes: ${F5.feed.slice(0, 5).map((m, i) => `${g3(m)} × ${g3(F5.eta[i])}`).join(" + ")} = ${g3(collected(F5))}.`,
      `Escaping fraction: 1 − ${g3(collected(F5))} = ${g3(1 - collected(F5))}.`,
      `Finest class among the dust that escapes: ${g3(F5.feed[0])} × (1 − ${g3(F5.eta[0])}) / ${g3(1 - collected(F5))} = ${g3((F5.feed[0]! * (1 - F5.eta[0]!)) / (1 - collected(F5)))}, against ${g3(F5.feed[0])} in the feed.`,
      `The run with this dust gives ${g3(FINE.kpis.efficiency)} and ${g3(FINE.columns.massFrac_cleanGas[0])}.`,
    ],
    error: "Taking the grade efficiency at the mean size of the dust. The curve is not a straight line, and the fine classes escape whatever the mean is.",
  },
  {
    n: 3, title: "The same cut with less power",
    statement: `A single cyclone of ${g3(WIDE.bodyDiameter)} m cuts at ${g3(WIDE.d50_micron)} µm with ${kPa(WIDE.dP_cyclone)} kPa. Calculate the diameter and the cut size of four cyclones in parallel with the same inlet velocity, and compare the power with that of the single cyclone of ${g3(ONE.bodyDiameter)} m, which cuts at ${g3(ONE.d50_micron)} µm with ${kPa(ONE.dP_cyclone)} kPa. The total flow is ${g3(ONE.Q_gas)} m³/s.`,
    lines: [
      `Same velocity with a quarter of the flow: a quarter of the inlet area and half of the diameter, ${g3(WIDE.bodyDiameter / 2)} m.`,
      `The layer is half as wide, so the cut size is ${g3(WIDE.d50_micron)} / √2 = ${g3(WIDE.d50_micron / Math.SQRT2)} µm. The run gives ${g3(FOUR.d50_micron)} µm.`,
      `Power of the four: ${g3(ONE.Q_gas)} × ${kPa(FOUR.dP_cyclone)} = ${g3(power(ONE.Q_gas, FOUR.dP_cyclone))} kW. Power of the single cyclone of ${g3(ONE.bodyDiameter)} m: ${g3(P1)} kW.`,
      `Over ${g3(HOURS)} hours in a year the difference is ${g3(perYear(P1 - power(ONE.Q_gas, FOUR.dP_cyclone)))} MWh, for cut sizes that differ by ${g2((FOUR.d50_micron / ONE.d50_micron - 1) * 100)} %.`,
    ],
    error: "Adding the pressure drops of the four cyclones. They work side by side, and each part of the gas passes through one of them.",
  },
  {
    n: 4, title: "More gas through the same cyclone",
    statement: `The flow through the cyclone of ${g3(D1.bodyDiameter)} m rises by ${g3((UP - 1) * 100)} %. Before the change it has a cut size of ${g3(D1.d50_micron)} µm and a pressure drop of ${kPa(D1.dP_cyclone)} kPa. Calculate the new values and the change in power.`,
    lines: [
      `The velocity grows ${g3(UP)} times. The cut size falls with its square root: ${g3(D1.d50_micron)} / √${g3(UP)} = ${g3(D1.d50_micron / Math.sqrt(UP))} µm.`,
      `The pressure drop grows with its square: ${kPa(D1.dP_cyclone)} × ${g3(UP * UP)} = ${kPa(D1.dP_cyclone * UP * UP)} kPa.`,
      `The power grows with its cube, ${g3(UP ** 3)} times: from ${g3(power(D1.Q_gas, D1.dP_cyclone))} to ${g3(power(D1.Q_gas, D1.dP_cyclone) * UP ** 3)} kW.`,
      `The run gives ${g3(D2.d50_micron)} µm and ${kPa(D2.dP_cyclone)} kPa, and the efficiency goes from ${pct(D1.efficiency)} to ${pct(D2.efficiency)} %.`,
    ],
    error: "Expecting less efficiency because the gas stays a shorter time. The time falls in proportion to the velocity, and the drift toward the wall grows with its square.",
  },
];

