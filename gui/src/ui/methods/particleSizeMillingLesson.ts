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
  particleSizeMillingLesson -- the text of the chapter `particle-size-milling`
  (BACKLOG C1033, part 3): steps, limits, problems and quiz.

  EVERY NUMBER is read through particleSizeMillingFacts.ts from native runs of
  the solids cases (engine) or is arithmetic on them (page).
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import {
  BOND, CIRCUIT, CIRCUIT_CASE, CUT, DECLARED, DECLARED_SCREEN_CASE, ENERGY_CASE, IMPACT_CASE, MILL, MILL_CASE, OPEN, PAN, POWDERS, PSD_CASE,
  SCREEN, SCREEN_CASE, SHARES, SWEEP, TOP, blendMeanArithmetic, blendMeanFromSurface, blendSurface, circuitPower, circulatingLoad, extentMixed,
  extentPlug, finesInOversize, g2, g3, g4, impactThreshold, leftMixed, leftPlug, loadFromSieves, longBlock, passes, passingAt, pct, perTonne,
  powerRatio, rate, shareA, surfaceGrowth, tph,
} from "./particleSizeMillingFacts.js";

const BLOCK = longBlock(), BLEND = POWDERS.blend, S = CIRCUIT.streams, FINES = finesInOversize(), SIEVES = loadFromSieves();
const PLUG = BOND.millPlugFlow.kpis, MIXED = BOND.millMixed.kpis;
const FIRST = SWEEP[0]!, LAST = SWEEP[SWEEP.length - 1]!;
const minutes = MILL.kpis.residenceTime_s / 60;
const thousands = (v: number): string => Math.round(v).toString().replace(/\B(?=(\d{3})+$)/g, " ");

export const MILLING_OPENING = "Solids are ground to react, dissolve or separate faster, and screened to keep only the wanted sizes. "
  + "Both operations are read on the distribution of particle sizes: how much of the mass lies in each size range. "
  + "This chapter defines the sizes and the averages used in practice, writes grinding as a balance over the size ranges, "
  + "describes a screen by the curve that says where each size goes, and joins the two in a closed circuit.";

export const MILLING_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Size of an irregular particle",
    defines: [{ id: "equivalent-diameter", name: "Equivalent diameter of a particle", terms: ["equivalent diameter of a particle", "equivalent diameter of the particle", "volume-equivalent diameter"] }],
    body: "The equivalent diameter of a particle is the diameter of the sphere that shares one measured property with it. "
      + "An irregular particle therefore has one size for each property measured, and a size is complete only when its method is named. "
      + "A sieve gives the side of the square opening that the particle just passes, which is close to its second largest dimension. "
      + "Laser diffraction compares the light scattered by a cloud of particles with that of spheres. "
      + "Sedimentation gives the sphere of the same density that settles at the same speed. "
      + "Two more sizes come from geometry: the sphere of the same volume, and the sphere with the same surface per volume. "
      + `A block of 1 × 1 × 3 mm measures ${g3(BLOCK.sieve)} mm on a sieve, ${g3(BLOCK.volume)} mm by its volume and ${g3(BLOCK.surfaceVolume)} mm by its surface per volume.`,
    formula: String.raw`d_V = \left(\frac{6V}{\pi}\right)^{1/3},\qquad d_{SV} = \frac{6V}{A}`,
    where: [
      { sym: "d_V", means: "diameter of the sphere of the same volume", unit: "m" },
      { sym: "d_{SV}", means: "diameter of the sphere with the same surface per volume", unit: "m" },
      { sym: "V", means: "volume of the particle", unit: "m3" },
      { sym: "A", means: "outer area of the particle", unit: "m2" },
      { sym: "\\pi", means: "ratio of the circumference of a circle to its diameter" },
    ],
    note: "The sizes in the rest of the chapter are sieve sizes. Results from two methods are compared only after a conversion measured on the same powder.",
  },
  {
    n: 2,
    title: "Size distribution, by class and cumulative",
    defines: [{ id: "particle-size-distribution", name: "Particle-size distribution", terms: ["particle-size distribution", "particle-size distributions", "particle size distribution"] }],
    body: "A particle-size distribution states what fraction of the mass lies in each range of size. "
      + "A stack of sieves cuts the size axis into classes. Each sieve usually has openings √2 times those of the next one below, so the classes "
      + "have equal widths on a {@logarithmic-scale|logarithmic axis}. What passes the finest sieve collects in the pan, the last class. "
      + "The same data are drawn in two ways. By class, the mass of each class is a bar. "
      + "As a cumulative curve, each point is the fraction finer than a sieve, which is the sum of all the bars to its left. "
      + "The height of a bar depends on how wide its class is, so bars from two sets of sieves cannot be compared. The cumulative curve can.",
    formula: String.raw`P(x_{k+1}) = \sum_{j \le k} w_j,\qquad \sum_k w_k = 1`,
    where: [
      { sym: "P(x_{k+1})", means: "mass fraction finer than the upper sieve of class k", unit: "-" },
      { sym: "w_j, w_k", means: "mass fraction in a class, the pan being the first", unit: "-" },
    ],
    note: `The figure shows the blend of the case ${PSD_CASE}: powder A follows a fitted law, powder B is a sieve analysis, and Choupo puts both on one set of classes before mixing them.`,
  },
  {
    n: 3,
    title: "Characteristic sizes d10, d50 and d80, and the mean surface size d32",
    defines: [
      { id: "passing-size", name: "Passing size (d10, d50, d80)", terms: ["passing size", "passing sizes"] },
      { id: "mean-surface-size", name: "Mean surface size d32 (Sauter mean diameter)", terms: ["mean surface size", "mean surface sizes"] },
    ],
    body: "A passing size is the size below which a stated percentage of the mass lies: d50 is the median and d80 is the size that lets 80 % through. "
      + "Grinding is specified by d80, because the few coarse particles left are what the next step cannot accept. "
      + "The mean surface size d32 is the diameter of the spheres that, all equal, would have the same surface per volume as the powder. "
      + "It is also called the Sauter mean diameter, and it is a ratio of two {@distribution-moments|moments of the distribution}. The moment of order n is the sum, over all particles, of the size raised to the power n. "
      + "Order 0 counts the particles, order 1 adds their sizes, order 2 is proportional to their area and order 3 to their mass. "
      + "Dividing order 3 by order 2 gives d32, and written with mass fractions it is a harmonic mean. "
      + `Fine particles weigh heavily in it: the blend has d50 = ${g3(BLEND.d50_um)} µm and d32 = ${g3(BLEND.d32_um)} µm.`,
    formula: String.raw`d_{32} = \frac{M_3}{M_2},\qquad \frac{1}{d_{32}} = \sum_k \frac{w_k}{\bar x_k}`,
    where: [
      { sym: "d_{32}", means: "mean surface size", unit: "m" },
      { sym: "M_3, M_2", means: "moments of order 3 and 2 of the number distribution: the sums of the cubes and of the squares of the sizes", unit: "m3, m2" },
      { sym: "w_k", means: "mass fraction in class k", unit: "-" },
      { sym: "\\bar x_k", means: "representative size of class k, the geometric mean of its two sieves", unit: "m" },
    ],
  },
  {
    n: 4,
    title: "Specific surface",
    defines: [{ id: "powder-specific-surface", name: "Specific surface of a powder", terms: ["specific surface of a powder", "specific surface of the powder", "surface per volume"] }],
    body: "The specific surface of a powder is the area of its particles divided by their volume. "
      + "Dissolution, drying and reaction at a surface are proportional to it, and creating it is the purpose of most fine grinding. "
      + `For spheres it is six over the mean surface size. The blend has ${thousands(BLEND.Sv_m2_m3)} m² per m³ of solid. `
      + "When powders are mixed their areas add, so the specific surface of the blend is the average of the two weighted by mass (for one solid density). "
      + `The mean surface sizes average as reciprocals: the plain average of the two powders is ${g3(blendMeanArithmetic())} µm, and the blend has ${g3(blendMeanFromSurface())} µm.`,
    formula: String.raw`S_v = \frac{6}{d_{32}}`,
    where: [
      { sym: "S_v", means: "surface per volume of solid", unit: "m2/m3" },
      { sym: "d_{32}", means: "mean surface size", unit: "m" },
      { sym: "d", means: "diameter of one sphere", unit: "m" },
    ],
    derivation: [
      { step: "The area of a sphere over its volume", eq: String.raw`\frac{\pi d^2}{\pi d^3/6} = \frac{6}{d}` },
      { step: "The areas of all the classes, per volume of solid, each class carrying the volume fraction \\(w_k\\)", eq: String.raw`S_v = \sum_k w_k\,\frac{6}{\bar x_k} = \frac{6}{d_{32}}` },
    ],
    note: "Computed from sieve sizes, this is the area of spheres of those sizes. It ranks powders of the same material; the area seen by gas adsorption also counts pores and roughness.",
  },
  {
    n: 5,
    title: "Breakage as a balance over the size classes",
    defines: [
      { id: "selection-function", name: "Selection function", terms: ["selection function", "selection functions"] },
      { id: "breakage-function", name: "Breakage function", terms: ["breakage function", "breakage functions"] },
    ],
    body: "Inside a mill each size class loses mass when its particles break and gains the fragments of the coarser classes. In words, for one class: "
      + "the rate of change of its mass is what arrives as fragments from above, less what breaks out of it. Two functions fill this balance. "
      + "The selection function is the specific rate at which a class breaks, the fraction of its mass broken per minute. "
      + "The breakage function is the share of the fragments of one broken class that lands in each finer class; the shares add up to one, so mass is conserved. "
      + `In the ball mill of ${MILL_CASE} the coarsest class breaks at ${g3(rate(TOP))} per minute and the finest sieve class at ${g2(rate(1))}. `
      + `Of what breaks in the coarsest class, ${g2(SHARES[TOP - 1]! * 100)} % stops in the next class and ${g2(SHARES[0]! * 100)} % goes straight to the pan. `
      + `The coarsest class receives nothing, so it decays exponentially: after ${g2(minutes)} minutes ${g3(MILL.kpis.topClassRemaining)} of it is left.`,
    formula: String.raw`\frac{\mathrm{d}w_i}{\mathrm{d}t} = \sum_{j>i} b_{ij}\,S_j\,w_j - S_i\,w_i`,
    where: [
      { sym: "w_i, w_j", means: "mass fraction in classes i and j, numbered from the finest", unit: "-" },
      { sym: "t", means: "grinding time", unit: "min" },
      { sym: "b_{ij}", means: "breakage function: share of the fragments of class j that lands in class i", unit: "-" },
      { sym: "S_i, S_j", means: "selection function: specific rate at which a class breaks", unit: "1/min" },
      { sym: "w_n", means: "mass fraction of the coarsest class", unit: "-" },
      { sym: "S_n", means: "specific rate at which the coarsest class breaks", unit: "1/min" },
      { sym: "e", means: "base of the natural logarithm" },
    ],
    derivation: [
      { step: "The coarsest class, numbered \\(n\\), only loses", eq: String.raw`\frac{\mathrm{d}w_n}{\mathrm{d}t} = -S_n w_n` },
      { step: "Its mass after the time \\(t\\)", eq: String.raw`w_n(t) = w_n(0)\,e^{-S_n t}` },
    ],
    note: `An impact mill adds a threshold: a hit breaks a particle only above a minimum energy, which grows as the size falls. In ${IMPACT_CASE} the rate is zero below ${g3(impactThreshold())} µm, and grinding longer leaves those sizes as they are.`,
  },
  {
    n: 6,
    title: "Product of a mill: grinding extent and mixing",
    defines: [{ id: "grinding-extent", name: "Grinding extent", terms: ["grinding extent", "grinding extents"] }],
    body: "The grinding extent of a class is its rate of breakage times the time spent in the mill. "
      + "In a ball mill the rate is proportional to the power per tonne of solids inside, so the extent is also a constant of the class times the specific energy, "
      + "the shaft work per tonne of feed. Two mills of different size give the same product at the same specific energy. "
      + "The product also depends on how evenly the time is shared. When every particle stays the same time, the coarsest class falls exponentially. "
      + "In a perfectly mixed mill some particles leave almost at once, and more of the feed survives. "
      + `At ${g3(PLUG.specificEnergy_kWh_t)} kWh/t the two limits leave ${g3(PLUG.topClassRemaining)} and ${g3(MIXED.topClassRemaining)} of the coarsest class, `
      + `with d80 of ${g4(PLUG.product_d80_um)} and ${g4(MIXED.product_d80_um)} µm.`,
    formula: String.raw`\kappa_i = S_i\,\tau = S_i^{E}\,E,\qquad \left.\frac{w_n}{w_n^{0}}\right|_{\text{same time}} = e^{-\kappa_n},\qquad \left.\frac{w_n}{w_n^{0}}\right|_{\text{mixed}} = \frac{1}{1+\kappa_n}`,
    where: [
      { sym: "\\kappa_i, \\kappa_n", means: "grinding extent of class i, and of the coarsest class n", unit: "-" },
      { sym: "S_i", means: "specific rate at which class i breaks", unit: "1/min" },
      { sym: "\\tau", means: "mean time in the mill", unit: "min" },
      { sym: "S_i^{E}", means: "rate per unit of specific energy", unit: "t/kWh" },
      { sym: "E", means: "specific energy, shaft work per tonne of solids", unit: "kWh/t" },
      { sym: "w_n, w_n^{0}", means: "mass fraction of the coarsest class in the product and in the feed", unit: "-" },
    ],
  },
  {
    n: 7,
    title: "Specific energy and Bond's law",
    defines: [{ id: "bond-work-index", name: "Bond work index", terms: ["Bond work index", "Bond's work index", "work index"] }],
    body: "Bond's law estimates the specific energy from two sizes only, the d80 of the feed and the d80 of the product. "
      + "The Bond work index is the energy that brings a solid from a very large size to a d80 of 100 µm; it is measured in a standard test and tabulated for each material. "
      + `The case ${ENERGY_CASE} spends ${g3(PLUG.specificEnergy_kWh_t)} kWh/t on limestone, whose index is ${g3(PLUG.bond_workIndex_kWh_t)} kWh/t. `
      + `Between the same two d80, Bond's law asks for ${g3(PLUG.bond_specificEnergy_kWh_t)} kWh/t, so the mill of the case uses ${g3(PLUG.bond_ratio)} times as much. `
      + `The reason is in the distribution. The feed is a single class, and its d80 stays inside that class until four fifths of it have broken. The d80 falls only ${g3(PLUG.reductionRatio80)} times, `
      + `while the specific surface grows ${g3(surfaceGrowth())} times. `
      + `With more energy the ratio falls, from ${g3(FIRST.plug.bond_ratio)} at ${g2(FIRST.E_kWh_t)} kWh/t to ${g3(LAST.plug.bond_ratio)} at ${g2(LAST.E_kWh_t)} kWh/t. `
      + "Bond's law compares mills that reduce the size many times; the balance over the classes is needed to know the product.",
    formula: String.raw`E_B = W_i\left(\frac{10}{\sqrt{P_{80}}} - \frac{10}{\sqrt{F_{80}}}\right)`,
    where: [
      { sym: "E_B", means: "specific energy by Bond's law", unit: "kWh/t" },
      { sym: "W_i", means: "Bond work index of the solid", unit: "kWh/t" },
      { sym: "P_{80}", means: "d80 of the product; the 10 is the square root of 100 µm", unit: "µm" },
      { sym: "F_{80}", means: "d80 of the feed", unit: "µm" },
    ],
    note: "The index was calibrated on a wet ball mill of 2.44 m in a closed circuit. A single dry pass on a narrow feed is far from that condition. "
      + `Almost all the shaft work ends as heat: at ${g3(PLUG.specificEnergy_kWh_t)} kWh/t the solid leaves ${g3(PLUG.dT_K)} K warmer.`,
  },
  {
    n: 8,
    title: "Screening: partition curve, cut size and bypass",
    defines: [
      { id: "partition-curve", name: "Partition curve", terms: ["partition curve", "partition curves"] },
      { id: "screen-cut-size", name: "Cut size of a screen or classifier", terms: ["cut size of a screen", "cut size of the screen", "cut size of the classifier"] },
    ],
    body: "The partition curve of a screen gives, for each size, the fraction that leaves with the oversize. "
      + "The cut size of a screen is the size at which this fraction is one half. A perfect screen would jump from zero to one at the cut size. "
      + "A real one has a slope, because a particle slightly smaller than the opening needs several attempts to find it. "
      + "Part of the feed may also reach the oversize untouched by the screening: this is the bypass, the same fraction of every size. "
      + `The screen of ${DECLARED_SCREEN_CASE} has a bypass of ${pct(DECLARED.kpis.bypass)} % and a cut size of ${g3(DECLARED.kpis.d50_um / 1000)} mm, or ${g3(DECLARED.kpis.d50c_um / 1000)} mm once the bypass is taken out. `
      + "The efficiency of a screen is the fraction of the undersize in the feed that really passes. "
      + `In ${SCREEN_CASE}, which predicts a tested screen from its cloth and its load, the efficiency is ${g3(SCREEN.kpis.screeningEfficiency)}; `
      + `the oversize is ${g3(SCREEN.kpis.solidsTo_oversize)} of the feed, against ${g3(SCREEN.measuredOversize)} measured.`,
    formula: String.raw`a_k = R + (1-R)\,c_k,\qquad c(x) = 1 - \exp\!\left[-0.693\left(\frac{x}{x_{50}}\right)^{m}\right]`,
    where: [
      { sym: "a_k", means: "fraction of class k that leaves with the oversize", unit: "-" },
      { sym: "R", means: "bypass", unit: "-" },
      { sym: "c_k, c(x)", means: "the same fraction with the bypass taken out", unit: "-" },
      { sym: "x", means: "size of the particle", unit: "m" },
      { sym: "x_{50}", means: "cut size, bypass taken out", unit: "m" },
      { sym: "m", means: "sharpness: the larger, the steeper the curve", unit: "-" },
    ],
    note: `The capacity of the cloth is a limit too. The tested screen transmits ${g3(SCREEN.kpis.undersizeTransmitted_t_h)} t/h of undersize against a capacity of ${g3(SCREEN.kpis.theoreticalUndersize_t_h)} t/h: it is overloaded, and the cut size of the model falls as the load grows.`,
  },
  {
    n: 9,
    title: "Closed circuit and circulating load",
    defines: [{ id: "circulating-load", name: "Circulating load", terms: ["circulating load", "circulating loads"] }],
    body: "A mill in open circuit grinds everything until the last coarse particles are fine enough, and in the meantime grinds the fine ones again. "
      + "In a closed circuit a screen or a classifier takes the finished sizes out after a short pass and sends the rest back. "
      + "The circulating load is the flow returned to the mill divided by the fresh feed. "
      + `In ${CIRCUIT_CASE} it is ${g3(circulatingLoad())}, so the mill receives ${g3(passes())} tonnes for each tonne of fresh feed. `
      + `The same fresh feed was also run once through the same mill, with the power raised until the product had the same d80 of ${g3(S.product.d80_um)} µm. `
      + `The single pass needs ${g4(OPEN.sameD80.W_kW)} kW against ${g3(circuitPower())} kW, ${g3(powerRatio())} times as much, and it overgrinds: `
      + `${pct(passingAt(OPEN.sameD80.product, PAN))} % of its product is finer than ${g3(PAN)} µm, against ${pct(passingAt(S.product, PAN))} % in the closed circuit. `
      + `It also leaves ${pct(1 - passingAt(OPEN.sameD80.product, CUT))} % above ${g3(CUT)} µm, the size that the classifier lets nothing exceed.`,
    formula: String.raw`C = \frac{\dot m_{R}}{\dot m_{F}},\qquad \frac{\dot m_{M}}{\dot m_{F}} = 1 + C`,
    where: [
      { sym: "C", means: "circulating load", unit: "-" },
      { sym: "\\dot m_{R}", means: "oversize returned to the mill", unit: "t/h" },
      { sym: "\\dot m_{F}", means: "fresh feed", unit: "t/h" },
      { sym: "\\dot m_{M}", means: "feed of the mill", unit: "t/h" },
    ],
    note: `The gain depends on the classifier. Here it returns ${pct(CIRCUIT.kpis.classifier.bypass)} % of the finished sizes to the mill, where they are ground again; a sharper separation would save more.`,
  },
];

export const MILLING_LIMITS: readonly LessonLimit[] = [
  { id: "one-material", title: "One solid, one distribution",
    body: "Each stream carries one distribution for all its solid. An ore whose minerals break at different rates needs one distribution for each mineral." },
  { id: "first-order", title: "First-order breakage",
    body: "The rate of a class is taken as proportional to its mass, with constant coefficients. This holds for ball mills in their normal range of filling. "
      + "In very fine grinding the fragments cushion the blows and agglomerate, and the rates fall." },
  { id: "breakage-fitted", title: "The breakage function was read from a figure",
    body: "The selection functions are those published for the limestone. The breakage function was fitted to points read from a published figure, each within about 4 %, "
      + "and the circulating load of the circuit moves by a few percent inside that band." },
  { id: "open-pass", title: "The open pass is a calculation",
    body: "The comparison of open and closed circuit uses the same mill model and the same rates at both powers. It isolates the effect of the classifier; it is a result of the model, without a measurement beside it." },
  { id: "screen-correlation", title: "The screen model is a correlation",
    body: `The cut size and the capacity come from Karra's correlation for vibrating screens. Beside one measured test it gives ${g3(SCREEN.kpis.solidsTo_oversize)} of the feed as oversize where ${g3(SCREEN.measuredOversize)} was weighed.` },
];

// ---- problems ------------------------------------------------------------------------------

const LEFT = 0.1;
export interface MillingProblem { n: number; title: string; statement: string; lines: readonly string[]; error: string }
export const MILLING_PROBLEMS: readonly MillingProblem[] = [
  {
    n: 1, title: "Surface of a blend",
    statement: `Powder A (${g3(tph(POWDERS.powderA.kg_s))} t/h, mean surface size ${g4(POWDERS.powderA.d32_um)} µm) is mixed with powder B (${g3(tph(POWDERS.powderB.kg_s))} t/h, ${g4(POWDERS.powderB.d32_um)} µm) of the same solid. `
      + "Calculate the specific surface and the mean surface size of the blend.",
    lines: [
      `Six over the mean surface size gives ${thousands(POWDERS.powderA.Sv_m2_m3)} m²/m³ for A and ${thousands(POWDERS.powderB.Sv_m2_m3)} m²/m³ for B.`,
      `Areas add: ${g3(shareA())} × ${thousands(POWDERS.powderA.Sv_m2_m3)} + ${g3(1 - shareA())} × ${thousands(POWDERS.powderB.Sv_m2_m3)} = ${thousands(blendSurface())} m²/m³.`,
      `The mean surface size is six over that, ${g4(blendMeanFromSurface())} µm. Choupo reports ${g4(BLEND.d32_um)} µm for the mixed stream.`,
    ],
    error: `Averaging the two sizes, which gives ${g4(blendMeanArithmetic())} µm. The finer powder carries more area per tonne than its mass suggests.`,
  },
  {
    n: 2, title: "Time to break the feed class",
    statement: `The coarsest class of the ball mill of Example 4 breaks at ${g3(rate(TOP))} per minute. Calculate the time that leaves ${pct(LEFT)} % of it, first with all particles staying the same time, then in a perfectly mixed mill.`,
    lines: [
      `Same time: the extent is ln(1/${LEFT}) = ${g3(extentPlug(LEFT))}, and the time is ${g3(extentPlug(LEFT))} / ${g3(rate(TOP))} = ${g3(extentPlug(LEFT) / rate(TOP))} min.`,
      `Mixed: the extent is 1/${LEFT} − 1 = ${g3(extentMixed(LEFT))}, and the time is ${g3(extentMixed(LEFT) / rate(TOP))} min.`,
      `The mixed mill needs ${g3(extentMixed(LEFT) / extentPlug(LEFT))} times the time, and the same factor in energy, because of the particles that leave early.`,
    ],
    error: "Using the exponential for the mixed mill. The two laws are close at small extents and move apart as the extent grows.",
  },
  {
    n: 3, title: "Fines lost to the oversize of a screen",
    statement: `The pan class of the feed of ${DECLARED_SCREEN_CASE} holds ${pct(DECLARED.columns.feed_massFrac[0]!)} % of the mass, the screen has a bypass of ${pct(DECLARED.kpis.bypass)} %, and ${pct(DECLARED.kpis.solidsTo_oversize)} % of the feed leaves as oversize. Calculate the fraction of the oversize that is pan material.`,
    lines: [
      `At this size the corrected curve is zero, so the partition equals the bypass: ${pct(DECLARED.columns.partition_actual[0]!)} %.`,
      `Pan material in the oversize: ${g3(DECLARED.columns.feed_massFrac[0]!)} × ${g3(DECLARED.columns.partition_actual[0]!)} = ${g3(FINES.ofFeed)} of the feed.`,
      `Over the oversize: ${g3(FINES.ofFeed)} / ${g3(DECLARED.kpis.solidsTo_oversize)} = ${g3(FINES.ofOversize)}, or ${pct(FINES.ofOversize)} %.`,
    ],
    error: "Looking for these fines on the slope of the curve near the cut size. Far below the cut only the bypass can carry them.",
  },
  {
    n: 4, title: "Circulating load from three sieve analyses",
    statement: `Around the classifier of ${CIRCUIT_CASE} the mass finer than ${g3(CUT)} µm is ${pct(SIEVES.discharge)} % in the mill discharge, ${pct(SIEVES.recycle)} % in the returned oversize and ${pct(SIEVES.product)} % in the product. `
      + "Calculate the circulating load without any flow meter.",
    lines: [
      "Take one tonne of product, equal to the fresh feed at steady state, and a return of C tonnes. The mill discharge is 1 + C.",
      `Balance of the material finer than the sieve: (1 + C) × ${g4(SIEVES.discharge)} = C × ${g4(SIEVES.recycle)} + ${g4(SIEVES.product)}.`,
      `So C = (${g4(SIEVES.product)} − ${g4(SIEVES.discharge)}) / (${g4(SIEVES.discharge)} − ${g4(SIEVES.recycle)}) = ${g3(SIEVES.load)}. The flows of the run give ${g3(circulatingLoad())}.`,
    ],
    error: "Choosing a sieve where the three analyses are nearly equal: the denominator is then small and the error of the analysis is multiplied.",
  },
];

// ---- quiz ----------------------------------------------------------------------------------

/** Options with the key found by its text, never typed. */
function keyed(options: readonly string[], right: string): { options: readonly string[]; correct: number } {
  return { options, correct: options.indexOf(right) };
}
const twice = leftPlug(2 * MILL.columns.extent[TOP]!);
const LARGEST = ([["on a sieve", BLOCK.sieve], ["by its volume", BLOCK.volume], ["by its surface per volume", BLOCK.surfaceVolume]] as [string, number][])
  .reduce((a, b) => (b[1] > a[1] ? b : a))[0];
const COARSER = PLUG.product_d80_um < MIXED.product_d80_um ? "The perfectly mixed mill" : "The mill where every particle stays the same time";

export const MILLING_QUIZ: readonly QuizQuestion[] = [
  {
    id: "q-psm-size", q: "A block of 1 × 1 × 3 mm is measured in three ways. Which one gives the largest size?",
    ...keyed(["on a sieve", "by its volume", "by its surface per volume", "All three give the same size"], LARGEST),
    feedback: `The sieve gives ${g3(BLOCK.sieve)} mm, the volume ${g3(BLOCK.volume)} mm and the surface per volume ${g3(BLOCK.surfaceVolume)} mm. The sieve sees only the cross-section; the volume counts the length.`,
    steps: [1], origins: ["page"],
  },
  {
    id: "q-psm-blend", q: `Powders with mean surface sizes of ${g3(POWDERS.powderA.d32_um)} and ${g3(POWDERS.powderB.d32_um)} µm are mixed two to one by mass. What is the mean surface size of the blend?`,
    ...keyed([g3(blendMeanArithmetic()), g3(BLEND.d32_um), g3(POWDERS.powderB.d32_um), g3(BLEND.d50_um)].map((v) => `${v} µm`), `${g3(BLEND.d32_um)} µm`),
    feedback: "Areas add, so the reciprocals of the sizes are averaged by mass. The result lies below the plain average, on the side of the finer powder.",
    steps: [3, 4], origins: ["engine", "page"],
  },
  {
    id: "q-psm-decay", q: `After ${g2(minutes)} minutes ${g3(MILL.kpis.topClassRemaining)} of the coarsest class is left, with every particle staying the same time. How much is left after ${g2(2 * minutes)} minutes?`,
    ...keyed([g3(MILL.kpis.topClassRemaining / 2), g3(twice), g3(leftMixed(2 * MILL.columns.extent[TOP]!)), "0"], g3(twice)),
    feedback: "The coarsest class only loses mass, at a rate proportional to what is left. Each equal period leaves the same fraction, so the fraction is squared when the time doubles.",
    steps: [5, 6], origins: ["engine", "page"],
  },
  {
    id: "q-psm-mixing", q: "Two mills spend the same energy per tonne on the same feed. Which one gives the coarser product?",
    ...keyed(["The perfectly mixed mill", "The mill where every particle stays the same time", "Both give the same product"], COARSER),
    feedback: `In a mixed mill part of the feed leaves almost at once. At ${g3(PLUG.specificEnergy_kWh_t)} kWh/t its d80 is ${g4(MIXED.product_d80_um)} µm against ${g4(PLUG.product_d80_um)} µm.`,
    steps: [6], origins: ["engine"],
  },
  {
    id: "q-psm-bond", q: `The mill uses ${g3(PLUG.bond_ratio)} times the energy of Bond's law. What is the main reason?`,
    options: ["The d80 of a feed of one class hardly moves while fines and surface are already being made", "The limestone is harder than its work index says", "Most of the shaft work turns into new surface", "The mill loses part of the solid"],
    correct: 0,
    feedback: `Bond's law sees only the two d80. Here d80 falls ${g3(PLUG.reductionRatio80)} times and the specific surface grows ${g3(surfaceGrowth())} times. At ${g2(LAST.E_kWh_t)} kWh/t the ratio is down to ${g3(LAST.plug.bond_ratio)}.`,
    steps: [7], origins: ["engine", "page"],
  },
  {
    id: "q-psm-bypass", q: `Far below the cut size, what fraction of the fines leaves with the oversize of a screen whose bypass is ${pct(DECLARED.kpis.bypass)} %?`,
    ...keyed(["0 %", `${pct(DECLARED.columns.partition_actual[0]!)} %`, "50 %", `${pct(DECLARED.kpis.solidsTo_oversize)} %`], `${pct(DECLARED.columns.partition_actual[0]!)} %`),
    feedback: "The corrected curve is zero at fine sizes, so what remains is the bypass, the same fraction for every size.",
    steps: [8], origins: ["engine"],
  },
  {
    id: "q-psm-open", q: `A single pass has to reach the same d80 as the closed circuit. How does its power compare?`,
    ...keyed([`${g3(1 / powerRatio())} times`, "The same power", `${g3(powerRatio())} times`, `${g3(passes())} times`], `${g3(powerRatio())} times`),
    feedback: `${g4(OPEN.sameD80.W_kW)} kW against ${g3(circuitPower())} kW, that is ${g3(perTonne(OPEN.sameD80.W_kW))} against ${g3(perTonne(circuitPower()))} kWh per tonne of fresh feed. The single pass spends the difference on grinding sizes that were already fine.`,
    steps: [9], origins: ["engine", "page"],
  },
];
