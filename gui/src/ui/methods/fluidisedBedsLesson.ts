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
  fluidisedBedsLesson -- the text of the `fluidised-beds` chapter, in the
  handbook form (C535): minimum fluidisation, Geldart's groups, the regime
  boundaries, bubbles and gas bypass, elutriation.

  Every number the chapter shows is its own arithmetic
  (gui/src/case/fluidisedBeds.ts): the engine lacks a fluidised-bed unit.
  The design record says what was measured, what is proposed for the engine
  and which published constants are still to be checked against their
  sources: docs/design/fluidised-bed-hydrodynamics.md.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's first paragraph: its summary. */
export const FLUID_OPENING = "A bed of particles resting on a gas distributor is fluidised when the "
  + "superficial gas velocity \\(u\\) makes the pressure drop across the bed equal to the bed's weight "
  + "per unit of cross-section, less buoyancy.  The velocity at which this happens, \\(u_\\mathrm{mf}\\), "
  + "follows from Ergun's equation and the bed's voidage.  The regime above it (bubbling, turbulent, "
  + "transport) is fixed by \\(u/u_\\mathrm{mf}\\), by the Archimedes number \\(\\mathrm{Ar}\\) and by "
  + "the terminal velocity \\(u_t\\) of one particle; the powder's behaviour at \\(u_\\mathrm{mf}\\) is "
  + "classed by Geldart's groups.  In the bubbling regime the bubbles set the expansion of the bed "
  + "and the share of the gas that crosses it without contacting the solid.  The engine's units lack a "
  + "fluidised bed; the numbers of this chapter are the arithmetic of the chapter, written in the "
  + "same form as the engine's Ergun pressure drop and Schiller-Naumann terminal velocity where the "
  + "engine has them.";

export const FLUID_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Minimum fluidisation velocity",
    defines: [
      { id: "archimedes-number", name: "Archimedes number",
        terms: ["Archimedes number"], not: ["Archimedes' principle"] },
      { id: "ergun-equation", name: "Ergun equation",
        terms: ["Ergun equation", "Ergun"] },
    ],
    body: "At low superficial velocity the bed rests on the distributor and the gas loses pressure "
      + "in the gaps between the particles.  Ergun's equation gives that pressure gradient as a "
      + "viscous term proportional to \\(u\\) and an inertial term proportional to \\(u^2\\).  The "
      + "bed is held down by its weight less the buoyancy of the gas.  When the pressure drop "
      + "across the bed equals that weight per unit of cross-section the particles lift apart, the "
      + "bed behaves as a liquid, and a further increase of \\(u\\) leaves the pressure drop "
      + "unchanged: the extra gas has no further weight to carry.  The velocity at which this "
      + "occurs is the minimum fluidisation velocity \\(u_\\mathrm{mf}\\).  The chapter finds it as "
      + "the root of the difference between Ergun's gradient and the weight gradient, by bisection "
      + "on a bracket that always holds (the difference is negative at \\(u = 0\\) and grows "
      + "without limit), and prints the root of the quadratic formula beside it.  Wen and Yu's "
      + "correlation replaces the voidage terms by two fitted constants, so that \\(u_\\mathrm{mf}\\) "
      + "can be estimated when the voidage is unknown; it is given beside both.  Written dimensionless, \\(u_\\mathrm{mf}\\) depends on the particle and the fluid through the Archimedes number \\(\\mathrm{Ar}\\), the buoyant weight of a particle against viscous forces, which is independent of \\(u\\).  The engine's "
      + "Ergun equation (src/unitOperations/hydraulics/packedBed/ErgunEquation.H, used by the "
      + "{@plug-flow-reactor|plug-flow reactor} and the fixed-bed adsorber) has the same coefficients 150 and 1.75 and "
      + "takes the equivalent sphere diameter; the chapter's bisection and its Wen-Yu comparison "
      + "belong to the chapter.",
    derivation: [
      { step: "A force balance on the bed at the point of fluidisation, per unit of "
          + "cross-section: the pressure drop carries the particles' weight less their "
          + "buoyancy.  The particles fill a fraction 1 − ε_mf of the bed:",
        eq: String.raw`\frac{\Delta P}{L_\mathrm{mf}} = (1 - \varepsilon_\mathrm{mf})\,(\rho_p - \rho_g)\, g` },
      { step: "Ergun's pressure gradient through a packed bed of spheres of diameter d_p, at "
          + "superficial velocity u:",
        eq: String.raw`\frac{\Delta P}{L} = 150\,\frac{(1-\varepsilon)^2}{\varepsilon^3}\,\frac{\mu\, u}{d_p^2} + 1.75\,\frac{1-\varepsilon}{\varepsilon^3}\,\frac{\rho_g\, u^2}{d_p}` },
      { step: "Equating the two at ε = ε_mf and multiplying by ρ_g d_p³/(μ²(1 − ε_mf)) "
          + "gives one equation between two dimensionless groups:",
        eq: String.raw`\frac{1.75}{\varepsilon_\mathrm{mf}^3}\,\mathrm{Re}_\mathrm{mf}^2 + \frac{150\,(1-\varepsilon_\mathrm{mf})}{\varepsilon_\mathrm{mf}^3}\,\mathrm{Re}_\mathrm{mf} = \mathrm{Ar}` },
      { step: "This is a quadratic in Re_mf.  Wen and Yu's form of its positive root replaces "
          + "the two voidage coefficients by constants fitted to many beds:",
        eq: String.raw`\mathrm{Re}_\mathrm{mf} = \sqrt{C_1^2 + C_2\,\mathrm{Ar}} - C_1, \qquad C_1 = 33.7,\; C_2 = 0.0408` },
    ],
    formula: String.raw`\begin{aligned} \mathrm{Ar} &= \frac{g\, d_p^3\, \rho_g\, (\rho_p - \rho_g)}{\mu^2} \\ \mathrm{Re}_\mathrm{mf} &= \frac{\rho_g\, u_\mathrm{mf}\, d_p}{\mu} \end{aligned}`,
    where: [
      { sym: "\\Delta P", means: "pressure drop across the bed", unit: "Pa" },
      { sym: "L", means: "height of the packed bed", unit: "m" },
      { sym: "L_\\mathrm{mf}", means: "height of the bed at minimum fluidisation", unit: "m" },
      { sym: "\\varepsilon", means: "voidage of the bed: the volume fraction of gas between the particles" },
      { sym: "\\varepsilon_\\mathrm{mf}", means: "voidage at minimum fluidisation" },
      { sym: "\\rho_p", means: "particle density, pores included", unit: "kg/m3" },
      { sym: "\\rho_g", means: "gas density", unit: "kg/m3" },
      { sym: "g", means: "acceleration of gravity, 9.80665", unit: "m/s2" },
      { sym: "\\mu", means: "gas viscosity", unit: "Pa s" },
      { sym: "u", means: "superficial gas velocity: the volumetric flow over the empty cross-section", unit: "m/s" },
      { sym: "u_\\mathrm{mf}", means: "minimum fluidisation velocity", unit: "m/s" },
      { sym: "d_p", means: "particle diameter (a sphere)", unit: "m" },
      { sym: "\\mathrm{Ar}", means: "Archimedes number: buoyant weight against viscous forces, independent of u" },
      { sym: "\\mathrm{Re}_\\mathrm{mf}", means: "particle {@reynolds-number|Reynolds number} at minimum fluidisation" },
      { sym: "C_1", means: "Wen and Yu's first constant" },
      { sym: "C_2", means: "Wen and Yu's second constant" },
    ],
    note: "For a sphere C_2 = ε_mf³/1.75 in the quadratic above, which fixes ε_mf at "
      + "(1.75 × 0.0408)^(1/3) = 0.415: the correlation equals Ergun's equation at that one "
      + "voidage, and its C_1 then matches no sphere, because the fit absorbed a shape factor.  "
      + "The difference between the two values of u_mf therefore depends mainly on the declared "
      + "voidage, since ε³ stands in both of Ergun's terms.  Wen and Yu's own statement of the "
      + "accuracy is not reproduced here: it has not been checked against their paper.",
  },
  {
    n: 2,
    title: "Geldart's powder groups",
    body: "Two numbers sort most powders by their behaviour in a gas: the particle size and the "
      + "density difference between particle and gas.  Geldart plotted them on log axes and named "
      + "four groups.  Fine, light powders (group C) are cohesive: the interparticle forces exceed "
      + "the drag, the gas opens channels and the bed does not fluidise properly.  Slightly larger "
      + "ones (group A) expand smoothly without bubbles above u_mf and bubble only at a higher "
      + "velocity.  Sand-like powders (group B) bubble as soon as they fluidise.  Large or dense "
      + "particles (group D) form large, slow bubbles and can spout.  The boundaries used here are "
      + "straight lines on log axes, an approximation of the published map; the map itself is not "
      + "traced, and the C/A boundary is in reality a band.",
    formula: String.raw`\begin{aligned} \text{C:}&\;\; \Delta\rho\, d^2 < 1600 \\ \text{A:}&\;\; \Delta\rho\, d < 225 \\ \text{B:}&\;\; \Delta\rho\, d^2 < 10^6 \\ \text{D:}&\;\; \text{otherwise} \end{aligned}`,
    where: [
      { sym: "\\Delta\\rho", means: "density difference ρ_p − ρ_g, in g/cm³ for these lines", unit: "g/cm3" },
      { sym: "d", means: "mean particle diameter, in micrometres for these lines", unit: "µm" },
    ],
    note: "The three numbers are the chapter's approximation and have not been checked against "
      + "the paper.  They are tested in order, C first.  A point near a line belongs to a "
      + "powder whose behaviour a laboratory test decides.",
  },
  {
    n: 3,
    title: "Terminal velocity and the regime boundaries",
    defines: [{ id: "terminal-velocity", name: "Terminal velocity of a particle", terms: ["terminal velocity", "terminal velocities"] }],
    body: "With increasing gas velocity the bed passes through a sequence of regimes.  Below "
      + "u_mf it is a fixed bed.  A group A powder then has a window of smooth, bubble-free "
      + "expansion up to the minimum bubbling velocity u_mb, given by Abrahamsen and Geldart's "
      + "empirical correlation (dimensional, SI units only); B and D powders bubble from u_mf.  "
      + "At higher velocity the bubbles break up and the bed becomes turbulent; at a still higher "
      + "one the particles leave the top as fast as they are fed, which is fast fluidisation or "
      + "pneumatic transport according to the rate at which solids are returned, a quantity this "
      + "chapter does not take.  The two onsets are placed by Bi and Grace's correlations in Ar.  "
      + "The laboratory columns at the end of the chapter draw these regimes side by side for "
      + "powders of different groups.  "
      + "The terminal velocity u_t of a single particle is the velocity at which drag equals "
      + "weight less buoyancy; above it a particle is carried up.  It is solved from the drag "
      + "balance by bisection on the Reynolds number, with Schiller and Naumann's drag "
      + "coefficient, which becomes {@stokes-law|Stokes' law} at low Re and a constant 0.44 from Re = 1000.  "
      + "The engine's pneumatic conveyor (src/unitOperations/hydraulics/PneumaticConveyor.cpp) uses "
      + "the same drag law but iterates the balance by substitution from Stokes' velocity, "
      + "stopping at a relative change of 1e-6 within 60 passes, and reports when that is not "
      + "met.",
    derivation: [
      { step: "The forces on one sphere at its terminal velocity: drag equals weight less "
          + "buoyancy:",
        eq: String.raw`\tfrac{1}{2}\, \rho_g\, u_t^2\, C_D\, \frac{\pi d_p^2}{4} = \frac{\pi d_p^3}{6}\,(\rho_p - \rho_g)\, g` },
      { step: "Multiplied by ρ_g d_p²/μ², u_t is absorbed into the Reynolds number and the "
          + "right-hand side becomes the Archimedes number.  C_D Re² increases with Re, so there "
          + "is one root and a bracket always holds it:",
        eq: String.raw`C_D(\mathrm{Re}_t)\, \mathrm{Re}_t^2 = \tfrac{4}{3}\,\mathrm{Ar}, \qquad \mathrm{Re}_t = \frac{\rho_g\, u_t\, d_p}{\mu}` },
      { step: "Schiller and Naumann's drag coefficient; at small Re it tends to 24/Re, which "
          + "is Stokes' law:",
        eq: String.raw`C_D = \frac{24}{\mathrm{Re}}\left(1 + 0.15\,\mathrm{Re}^{0.687}\right) \;\; (\mathrm{Re} < 1000), \qquad C_D = 0.44 \;\; (\mathrm{Re} \ge 1000)` },
      { step: "Stokes' law, the low-Re limit, evaluated beside the terminal velocity:",
        eq: String.raw`u_\mathrm{Stokes} = \frac{g\, d_p^2\,(\rho_p - \rho_g)}{18\,\mu}` },
      { step: "Abrahamsen and Geldart's minimum bubbling velocity for a group A powder with "
          + "a mass fraction F of fines below 45 µm (SI units):",
        eq: String.raw`u_\mathrm{mb} = 2.07\, e^{0.716 F}\, \frac{d_p\, \rho_g^{0.06}}{\mu^{0.347}}` },
      { step: "Bi and Grace's onsets of the turbulent regime and of significant entrainment, "
          + "as Reynolds numbers built on u_c and u_se:",
        eq: String.raw`\mathrm{Re}_c = 1.24\,\mathrm{Ar}^{0.45}, \qquad \mathrm{Re}_\mathrm{se} = 1.53\,\mathrm{Ar}^{0.5}` },
    ],
    formula: String.raw`\frac{u}{u_\mathrm{mf}}`,
    where: [
      { sym: "u_t", means: "terminal velocity of a single particle", unit: "m/s" },
      { sym: "C_D", means: "drag coefficient of a sphere" },
      { sym: "\\pi", means: "the ratio of a circle's circumference to its diameter" },
      { sym: "C_D(\\mathrm{Re}_t)", means: "the drag coefficient at the terminal Reynolds number" },
      { sym: "\\mathrm{Re}_t", means: "particle Reynolds number at the terminal velocity" },
      { sym: "\\mathrm{Re}", means: "particle Reynolds number ρ_g u d_p/μ" },
      { sym: "u_\\mathrm{Stokes}", means: "terminal velocity by Stokes' law", unit: "m/s" },
      { sym: "u_\\mathrm{mb}", means: "minimum bubbling velocity (group A)", unit: "m/s" },
      { sym: "e", means: "the base of natural logarithms" },
      { sym: "F", means: "mass fraction of fines below 45 µm" },
      { sym: "\\mathrm{Re}_c", means: "Reynolds number at the onset of turbulent fluidisation, ρ_g u_c d_p/μ" },
      { sym: "\\mathrm{Re}_\\mathrm{se}", means: "Reynolds number at the onset of significant entrainment, ρ_g u_se d_p/μ" },
      { sym: "u", means: "the operating superficial velocity", unit: "m/s" },
      { sym: "u_\\mathrm{mf}", means: "minimum fluidisation velocity, from the first section", unit: "m/s" },
    ],
    note: "A bed is usually operated at a few times u_mf and well below the u_t of the particles "
      + "it is meant to retain.  Every constant of this section (Schiller-Naumann's, Abrahamsen "
      + "and Geldart's, Bi and Grace's, and the Stokes and Newton limits of the drag regimes) has "
      + "yet to be checked against its paper.  An Ar outside the range taken for Bi and Grace "
      + "is flagged in the chapter and not clipped.  At Re = 1000 the drag coefficient steps by "
      + "about 0.4 % from 0.438 to 0.44, so a particle whose u_t lies at that Reynolds number "
      + "has a discontinuity in the balance; the chapter's bisection closes on it, whereas the "
      + "engine's substitution can alternate between the two branches.",
  },
  {
    n: 4,
    title: "Bubbles, bed expansion and gas bypass",
    body: "Above the minimum bubbling velocity the two-phase picture holds the emulsion of "
      + "particles and gas at minimum fluidisation, and every part of the gas flow beyond u_mf "
      + "rises through the bed as bubbles.  A bubble is nearly free of particles.  Around a "
      + "fast bubble the gas circulates in a thin cloud; behind it a wake carries particles up; "
      + "the rest of the bed is the emulsion.  Gas reaches the particles only by leaving the "
      + "bubble into its cloud, so bubble gas that crosses the bed without exchange has "
      + "bypassed the solid.  Bubbles grow by coalescence as they rise; a larger bubble rises "
      + "faster and has less surface per unit volume, so growth lets more gas through "
      + "unexchanged.  The chapter sizes the bubbles along the height with Mori and Wen's "
      + "correlation, expands the bed by the bubble volume, and integrates Kunii and "
      + "Levenspiel's bubble-to-cloud exchange up the bed, once with growing bubbles and once "
      + "with bubbles frozen at their size at the distributor.  The consequence for a catalytic "
      + "reactor is a conversion lower than that of the same mass of catalyst in a plug-flow "
      + "packed bed, because part of the gas does not meet it.  The reactor model itself is "
      + "outside this chapter.",
    derivation: [
      { step: "Two-phase idea: the excess gas rises as bubbles, each at the rise velocity of "
          + "a single bubble plus the excess flow; the bubbles occupy a fraction δ of the bed:",
        eq: String.raw`u_b = u - u_\mathrm{mf} + 0.711\sqrt{g\, d_b}, \qquad \delta = \frac{u - u_\mathrm{mf}}{u_b}` },
      { step: "The emulsion keeps the voidage of minimum fluidisation, and the bed expands by "
          + "the volume of the bubbles:",
        eq: String.raw`(1 - \varepsilon_\mathrm{mf})\, L_\mathrm{mf} = (1-\bar{\delta})(1-\varepsilon_\mathrm{mf})\, H \;\Rightarrow\; H = \frac{L_\mathrm{mf}}{1-\bar{\delta}}` },
      { step: "Mori and Wen's bubble diameter at a height h above a perforated plate with n_d "
          + "orifices, published in centimetres and seconds (converted in the chapter):",
        eq: String.raw`d_b = d_\mathrm{bm} - (d_\mathrm{bm} - d_\mathrm{b0})\, e^{-0.3 h/D_t}, \quad d_\mathrm{bm} = 0.652\,\left[A_t (u - u_\mathrm{mf})\right]^{0.4}, \quad d_\mathrm{b0} = 0.347\left[\frac{A_t (u - u_\mathrm{mf})}{n_d}\right]^{0.4}` },
      { step: "Kunii and Levenspiel's exchange coefficient between bubble and cloud, per "
          + "unit bubble volume (cgs units); the fraction Y of the bubble gas not yet "
          + "exchanged falls along the rise:",
        eq: String.raw`K_\mathrm{bc} = 4.5\,\frac{u_\mathrm{mf}}{d_b} + 5.85\,\frac{D^{1/2} g^{1/4}}{d_b^{5/4}}, \qquad \frac{\mathrm{d}Y}{\mathrm{d}h} = -\frac{K_\mathrm{bc}}{u_b}\, Y` },
    ],
    formula: String.raw`\psi = \frac{u - u_\mathrm{mf}}{u}\, \exp\!\left(-\int_0^H \frac{K_\mathrm{bc}}{u_b}\,\mathrm{d}h\right)`,
    where: [
      { sym: "u_b", means: "rise velocity of the bubbles in the bed", unit: "m/s" },
      { sym: "u", means: "superficial gas velocity", unit: "m/s" },
      { sym: "u_\\mathrm{mf}", means: "minimum fluidisation velocity", unit: "m/s" },
      { sym: "g", means: "acceleration of gravity", unit: "m/s2" },
      { sym: "d_b", means: "bubble diameter at height h", unit: "m (cm in the correlations)" },
      { sym: "\\delta", means: "volume fraction of the bed occupied by bubbles" },
      { sym: "\\bar{\\delta}", means: "δ averaged over the expanded bed" },
      { sym: "\\varepsilon_\\mathrm{mf}", means: "voidage at minimum fluidisation (of the emulsion)" },
      { sym: "L_\\mathrm{mf}", means: "bed height at minimum fluidisation", unit: "m" },
      { sym: "H", means: "expanded bed height", unit: "m" },
      { sym: "h", means: "height above the distributor", unit: "m" },
      { sym: "D_t", means: "bed diameter", unit: "m" },
      { sym: "d_\\mathrm{bm}", means: "the largest bubble the bed allows (all bubbles coalesced)", unit: "cm" },
      { sym: "d_\\mathrm{b0}", means: "bubble diameter just above the distributor", unit: "cm" },
      { sym: "A_t", means: "cross-section of the bed", unit: "cm2" },
      { sym: "n_d", means: "number of orifices in the distributor plate" },
      { sym: "K_\\mathrm{bc}", means: "bubble-to-cloud gas exchange coefficient, per bubble volume", unit: "1/s" },
      { sym: "D", means: "molecular diffusivity of the gas", unit: "cm2/s in the correlation" },
      { sym: "Y", means: "fraction of the gas that entered a bubble still in it, unexchanged" },
      { sym: "\\mathrm{d}Y/\\mathrm{d}h", means: "rate at which that fraction falls with height", unit: "1/m" },
      { sym: "\\mathrm{d}Y", means: "change of that fraction" },
      { sym: "\\mathrm{d}h", means: "a small rise in height", unit: "m" },
      { sym: "\\psi", means: "fraction of all the gas that crosses the bed without leaving its bubble" },
      { sym: "\\exp", means: "the exponential function" },
    ],
    note: "The exponent is the number of times the bubble gas is renewed on its way up.  "
      + "Small bubbles in a shallow bed of fine powder renew it many times and ψ is "
      + "negligible; large bubbles in a deep bed renew it a few times and a noticeable share "
      + "of the gas does not meet the solid.  Counting the cloud as contact with the emulsion is "
      + "an approximation of the chapter; the constants 0.711, 0.652, 0.347, 0.3, 4.5 and 5.85 "
      + "have not been checked against the papers.",
    leadsTo: {
      tool: "levenspiel", toolLabel: "Reactor sizing: the Levenspiel plot",
      stepTitle: "Reactor volume as an area",
      body: "The plug-flow reactor a fluidised bed falls short of: how its volume follows "
        + "from the rate, and why mixing and bypassing cost conversion.",
    },
  },
  {
    n: 5,
    title: "Elutriation and the cut diameter",
    body: "A real powder is a distribution of sizes.  Every size class has its own terminal "
      + "velocity, and at a given gas velocity the classes whose u_t lies below it can be "
      + "carried out of the top of the bed: they are elutriated.  The chapter tabulates the "
      + "classes of a declared size distribution with the terminal velocity u_t of the drag balance, marks those the gas "
      + "can carry, and finds the cut diameter at which u_t = u.  Material carried out does not "
      + "return unaided; it goes to a cyclone, which returns the particles it catches to the "
      + "bed.  The engine has the cyclone (unit `cyclone`, with several published efficiency "
      + "models, worked in tutorials/steady/gas-solid/cyclone01_dust_removal).  An elutriation "
      + "rate needs the rate constants of an entrainment correlation and the height of the "
      + "freeboard above the bed; neither enters this chapter.",
    formula: String.raw`u_t(d_\mathrm{cut}) = u`,
    where: [
      { sym: "u_t", means: "terminal velocity of a particle of a given size", unit: "m/s" },
      { sym: "u_t(d_\\mathrm{cut})", means: "the terminal velocity of the cut size" },
      { sym: "d_\\mathrm{cut}", means: "the largest particle the gas can carry out", unit: "m" },
      { sym: "u", means: "superficial gas velocity", unit: "m/s" },
    ],
    note: "A particle smaller than the cut size can leave; whether it does depends on the "
      + "freeboard, on how it is thrown up by the bursting bubbles, and on its time in the gas "
      + "above the bed.  The table identifies the classes at risk and gives no rate.",
  },
  {
    n: 6,
    title: "Fixed beds below minimum fluidisation",
    body: "Below u_mf the same particles form a fixed bed, whose pressure drop follows Ergun's "
      + "equation and whose operation is unsteady: an adsorbent bed held still "
      + "saturates progressively from the inlet.  The behaviour of such a bed in time is the "
      + "subject of the breakthrough chapter.",
    leadsTo: {
      tool: "breakthrough", toolLabel: "Fixed-bed adsorption: the breakthrough curve",
      stepTitle: "Breakthrough curve",
      body: "A packed bed of adsorbent, held still below u_mf: the same particles used as a "
        + "fixed contactor, and why it never reaches a {@steady-state|steady state}.",
    },
  },
];

export const FLUID_LIMITS: readonly LessonLimit[] = [
  {
    id: "spheres",
    title: "Smooth spheres",
    body: "Ergun's equation, the drag law and the terminal velocity are written for "
      + "spheres; a real particle needs a shape factor that the chapter does not take.",
  },
  {
    id: "one-gas",
    title: "One gas, isothermal",
    body: "The gas density is the ideal-gas law at the declared T, P and molar mass, and "
      + "its viscosity is a declared input; the bed is at one temperature throughout.",
  },
  {
    id: "narrow-psd",
    title: "Narrow size distribution",
    body: "Every section but the one on elutriation uses one particle diameter.  A wide distribution fluidises "
      + "differently (the fines lubricate, the coarse settle).",
  },
  {
    id: "no-wall",
    title: "Wall and distributor",
    body: "Wall friction, slugging in a narrow column, the distributor's own pressure drop "
      + "and the jets above its orifices are not modelled.",
  },
  {
    id: "empirical",
    title: "Empirical correlations",
    body: "Wen-Yu, Geldart's boundaries, Abrahamsen-Geldart, Bi-Grace, Mori-Wen and the "
      + "bubble-cloud exchange were each fitted to particular beds.  Their published "
      + "accuracies are not quoted here because they have not been checked against the "
      + "papers; an input outside a range known for a correlation is flagged, never clipped.",
  },
  {
    id: "no-engine",
    title: "Arithmetic of the chapter, not of the engine",
    body: "Choupo's engine lacks a fluidised-bed model.  It evaluates Ergun's fixed-bed pressure "
      + "drop (in the plug-flow reactor), a single particle's terminal velocity (in the "
      + "pneumatic conveyor) and the cyclone; the chapter writes the first two in the same "
      + "form and computes everything else in the browser.",
  },
];

/** The problems at the foot of the chapter (DEV.md 4c C158): drafts for
 *  Vitor's review, each testing a section and naming it. */
export const FLUID_QUIZ: readonly QuizQuestion[] = [
  {
    id: "onset", steps: [1],
    q: "At what point does a gas flow through a bed of particles begin to fluidise it?",
    options: [
      "When the pressure drop across the bed equals its apparent weight (weight less buoyancy) per unit cross-section, the distributor's loss excluded",
      "When the gas velocity equals the terminal velocity of the particles",
      "When the bubbles first appear",
      "When the particles become spherical",
    ],
    correct: 0,
    feedback: "Up to then the bed is held down by its own weight less "
      + "buoyancy and the gas loses pressure by Ergun's law; when the "
      + "pressure drop equals the weight the particles lift apart "
      + "(Minimum fluidisation velocity).",
  },
  {
    id: "geldart", steps: [2],
    q: "Which two properties sort a powder into Geldart's four groups?",
    options: [
      "Particle size and the density difference between particle and gas",
      "Colour and hardness",
      "Bed height and column diameter",
      "Gas viscosity and temperature",
    ],
    correct: 0,
    feedback: "Fine light powders (C) are cohesive and channel; group A expands "
      + "smoothly before bubbling; sand-like powders (B) bubble at once; "
      + "group D is coarse.  A point near a line needs a laboratory test "
      + "(Geldart's powder groups).",
  },
  {
    id: "regimes", steps: [3],
    q: "Between which gas velocities is a bed usually operated?",
    options: [
      "Below u_mf, so the bed stays fixed",
      "A few times u_mf and well below the terminal velocity u_t of the particles it must retain",
      "Above the terminal velocity, to carry the solid out",
      "Exactly at u_mf",
    ],
    correct: 1,
    feedback: "The sequence runs fixed bed, bubbling, turbulent and finally "
      + "transport as the velocity rises; the working bed operates in the "
      + "bubbling range (Terminal velocity and the regime boundaries).",
  },
  {
    id: "bypass", steps: [4],
    q: "In the two-phase picture, why does bubble gas bypass the solid?",
    options: [
      "Gas reaches the particles only by leaving the bubble into its cloud, so bubble gas that crosses the bed without exchanging has bypassed the solid",
      "The bubbles contain the solid",
      "The emulsion holds no gas",
      "The bubbles are always small",
    ],
    correct: 0,
    feedback: "A bubble is nearly free of particles; large bubbles in a deep "
      + "bed renew their gas only a few times on the way up, so a sizeable "
      + "fraction bypasses (Bubbles, bed expansion and gas bypass).",
  },
  {
    id: "elutriation", steps: [5],
    q: "A particle size class is smaller than the cut diameter.  Which statement follows?",
    options: [
      "It will certainly leave the bed",
      "It can leave, but whether it does depends on the freeboard, the bubble eruption and the time in the gas above the bed",
      "It stays in the bed",
      "It forms a new Geldart group",
    ],
    correct: 1,
    feedback: "The cut diameter is where u_t equals the gas velocity; it identifies "
      + "which classes the gas can carry, not which actually leave "
      + "(Elutriation and the cut diameter).",
  },
];
