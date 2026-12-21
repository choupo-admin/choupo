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
  batchAdsorptionLesson — the text of the `batch-adsorption` EduTool, written
  as a handbook chapter (C535, docs/design/c535-handbook-chapter.md): batch
  (contact) adsorption of a solute from a liquid in a stirred tank, in one
  stage, in cross-current stages and in countercurrent stages, and the rate
  of approach to equilibrium.

  Every number the page shows is its own arithmetic
  (gui/src/case/batchAdsorption.ts, on the isotherm functions of
  gui/src/case/adsorptionIsotherms.ts): the engine's batch adsorber
  (src/unitOperations/batch/BatchAdsorber.H) contacts a gas, not a liquid, and
  the last section states its relations beside the page's.  The design record
  says what was measured and what is proposed:
  docs/design/batch-adsorption-in-a-stirred-tank.md.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's first paragraph: its summary. */
export const BATCH_OPENING = "In batch (contact) adsorption a volume \\(V\\) of solution at "
  + "concentration \\(c_0\\) is stirred with a mass \\(M\\) of adsorbent until the liquid "
  + "concentration \\(c\\) and the loading \\(q\\) (mass of solute per mass of adsorbent) no "
  + "longer change; the solid is then filtered off.  The solute balance, "
  + "\\(q = q_0 + (V/M)(c_0 - c)\\), is a straight operating line of slope \\(-V/M\\) in the "
  + "plane of \\(c\\) and \\(q\\), and the final state is its intersection with the isotherm "
  + "\\(q^{*}(c)\\).  The same balance gives the adsorbent dose for a specified removal, "
  + "\\(M = V(c_0 - c)/(q^{*}(c) - q_0)\\), which rises steeply as the removal approaches "
  + "100 % because the whole charge ends in equilibrium with the final, dilute liquid.  "
  + "Dividing the adsorbent among cross-current stages, or passing it countercurrent to the "
  + "liquid, lowers the dose for the same removal.  The time needed to approach equilibrium is "
  + "set by the liquid film around the particles and by diffusion inside them.  Every number "
  + "in this chapter is computed by the page from the relations written in it, for a linear, "
  + "a Langmuir or a Freundlich isotherm, in the units mg/L, mg/g, L and g.  Choupo's engine "
  + "has a batch adsorber for a gas, not for a liquid; its relations are stated in the last "
  + "section.  The figure below is the single-stage solution for the isotherm and the tank "
  + "set in the controls.";

export const BATCH_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Material balance and operating line",
    defines: [
      { id: "batch-solute-balance", name: "Solute balance of a batch contact", terms: ["batch solute balance"] },
    ],
    body: "The loading \\(q\\) is the mass of solute held per unit mass of adsorbent (mg/g).  "
      + "The isotherm \\(q^{*}(c)\\) is the loading in equilibrium with a liquid of "
      + "concentration \\(c\\) at one temperature; this chapter takes it as known, in one of "
      + "three forms: linear, \\(q^{*} = K c\\); {@langmuir-isotherm|Langmuir}, \\(q^{*} = q_\\mathrm{max} c/(K_L + c)\\); "
      + "Freundlich, \\(q^{*} = K_F c^{n}\\).  A tank holds a volume \\(V\\) of solution at "
      + "\\(c_0\\); a mass \\(M\\) of adsorbent carrying the loading \\(q_0\\) (zero when "
      + "fresh) is added and the tank is stirred to equilibrium.  The solute lost by the liquid "
      + "is gained by the solid: the batch solute balance.  In the plane of \\(c\\) and \\(q\\) this balance is a straight "
      + "line, the {@operating-line|operating line}, through the initial state \\((c_0, q_0)\\) with slope "
      + "\\(-V/M\\).  The final state lies on the operating line and on the isotherm, at their "
      + "intersection.  The intersection has a closed form for the linear isotherm and for the "
      + "Langmuir isotherm (a quadratic with one positive root); the Freundlich isotherm has "
      + "none.  The page finds it in the same way for all three, by bisection on the {@residual|residual} "
      + "\\(f(c)\\) of the balance (gui/src/case/batchAdsorption.ts): \\(f\\) falls monotonically "
      + "with \\(c\\) on a rising isotherm, is positive at \\(c = 0\\) and negative at "
      + "\\(c = c_0 + M q_0/V\\), so the root is bracketed; the bracket is halved until its width "
      + "is below \\(10^{-15}\\) of its upper end, and the loading is then taken from the balance, "
      + "not from the isotherm, so that the balance of the stage closes to round-off.  The closed "
      + "forms are evaluated beside the root and the difference is printed.  Validity: constant "
      + "liquid volume (a dilute solution), one solute, one temperature, a perfectly mixed tank "
      + "left long enough to reach equilibrium.",
    derivation: [
      { step: "The solute balance on the tank, between the start and equilibrium:",
        eq: String.raw`V c_0 + M q_0 = V c + M q` },
      { step: "Solved for q, it is a straight line in the (c, q) plane of slope −V/M "
          + "through (c_0, q_0):",
        eq: String.raw`q = q_0 - \frac{V}{M}\,(c - c_0)` },
      { step: "At equilibrium q = q*(c).  For a linear isotherm q* = K c, and with fresh "
          + "adsorbent (q_0 = 0):",
        eq: String.raw`c = \frac{c_0\, V}{V + M K}` },
      { step: "For a Langmuir isotherm q* = q_max c/(K_L + c); multiplying out gives a "
          + "quadratic in c, of which one root is positive:",
        eq: String.raw`V c^2 + \left(V K_L + M q_\mathrm{max} - V c_0 - M q_0\right) c - \left(V c_0 + M q_0\right) K_L = 0` },
    ],
    formula: String.raw`\begin{aligned} f(c) &= V\,(c_0 - c) + M\,\left(q_0 - q^{*}(c)\right) = 0 \\ R &= 100\,\frac{c_0 - c}{c_0} \end{aligned}`,
    where: [
      { sym: "V", means: "volume of solution in the tank", unit: "L" },
      { sym: "c_0", means: "mass concentration before the adsorbent is added", unit: "mg/L" },
      { sym: "M", means: "mass of adsorbent added", unit: "g" },
      { sym: "q_0", means: "loading the adsorbent carries when it is added (zero when fresh); divided by the molar mass in g/mol it is the loading in mol/kg, the engine's unit",
        unit: "mg/g" },
      { sym: "c", means: "mass concentration in the liquid at equilibrium", unit: "mg/L" },
      { sym: "q", means: "loading on the adsorbent at equilibrium", unit: "mg/g" },
      { sym: "q^{*}", means: "the isotherm: the loading in equilibrium with a concentration",
        unit: "mg/g" },
      { sym: "q^{*}(c)", means: "the isotherm read at the concentration c", unit: "mg/g" },
      { sym: "K", means: "linear isotherm constant", unit: "L/g" },
      { sym: "q_\\mathrm{max}", means: "Langmuir capacity", unit: "mg/g" },
      { sym: "K_L", means: "Langmuir half-saturation concentration", unit: "mg/L" },
      { sym: "f", means: "residual of the balance: solute lost by the liquid less solute gained "
        + "by the solid; zero at the solution", unit: "mg" },
      { sym: "f(c)", means: "that residual at the trial concentration c", unit: "mg" },
      { sym: "R", means: "percentage of the solute removed from the liquid", unit: "%" },
    ],
    note: "The units need no conversion: c in mg/L times V in L is milligrams, and q in mg/g "
      + "times M in g is milligrams.  An isotherm in other units is converted before it is "
      + "entered.  The Freundlich constant K_F carries the units (mg/g)(mg/L)^(−n).",
    leadsTo: {
      tool: "adsorption-isotherms", toolLabel: "Adsorption isotherms from laboratory data",
      stepTitle: "Isotherm and its shape",
      body: "The origin of the isotherm: fitted to laboratory points, with its parameters "
        + "and the range over which it holds.",
    },
  },
  {
    n: 2,
    title: "Adsorbent dose for a specified removal",
    body: "The dose is the mass \\(M\\) of adsorbent added.  The balance solved for \\(M\\) gives "
      + "the dose for a specified end: the removal \\(R\\) fixes the final concentration "
      + "\\(c\\), the isotherm is read there, and the balance gives \\(M\\).  As \\(R\\) "
      + "approaches 100 % the solute to be removed approaches \\(V c_0\\), a finite amount, "
      + "while the loading the adsorbent reaches, \\(q^{*}\\) at the final concentration, "
      + "falls towards zero; the dose therefore rises without bound.  For a linear isotherm "
      + "and fresh adsorbent \\(M\\) is proportional to \\(R/(100 - R)\\): each further tenfold "
      + "reduction of the residual concentration takes about ten times the adsorbent.  A "
      + "Freundlich isotherm with \\(n < 1\\) remains curved at low concentration and its dose "
      + "rises more slowly, by a factor near \\(10^{n}\\) per decade; a Langmuir isotherm is "
      + "linear at \\(c \\ll K_L\\) and approaches the linear behaviour there.  An adsorbent "
      + "added with a loading \\(q_0 > 0\\) is already in equilibrium with the concentration "
      + "\\(c^{*}(q_0)\\), the isotherm inverted at its loading.  No dose brings the liquid "
      + "below that concentration, the equilibrium limit.  "
      + "A target at or below it, or a removal of 100 % (an infinite dose), lies outside the dose relation; the page then prints the reason in place of a dose.  "
      + "The dose is evaluated by the function `batchDose` of "
      + "gui/src/case/adsorptionIsotherms.ts, the one the isotherm chapter uses.",
    derivation: [
      { step: "The balance with c fixed by the target:",
        eq: String.raw`M = \frac{V\,(c_0 - c)}{q^{*}(c) - q_0}, \qquad c = c_0\left(1 - \frac{R}{100}\right)` },
      { step: "For a linear isotherm and fresh adsorbent:",
        eq: String.raw`M = \frac{V}{K}\,\frac{c_0 - c}{c} = \frac{V}{K}\,\frac{R}{100 - R}` },
    ],
    formula: String.raw`c_\mathrm{lim} = c^{*}(q_0)`,
    where: [
      { sym: "M", means: "adsorbent mass needed", unit: "g" },
      { sym: "V", means: "volume of solution", unit: "L" },
      { sym: "c_0", means: "initial concentration", unit: "mg/L" },
      { sym: "c", means: "target concentration", unit: "mg/L" },
      { sym: "q^{*}(c)", means: "the isotherm's loading at the target", unit: "mg/g" },
      { sym: "q_0", means: "loading of the adsorbent as added", unit: "mg/g" },
      { sym: "R", means: "target removal", unit: "%" },
      { sym: "K", means: "linear isotherm constant", unit: "L/g" },
      { sym: "c_\\mathrm{lim}", means: "equilibrium limit: the lowest concentration any dose "
        + "of that adsorbent approaches", unit: "mg/L" },
      { sym: "c^{*}", means: "the inverse isotherm: the concentration in equilibrium with a "
        + "loading", unit: "mg/L" },
      { sym: "c^{*}(q_0)", means: "the inverse isotherm at the loading q_0", unit: "mg/L" },
    ],
  },
  {
    n: 3,
    title: "Cross-current stages",
    body: "In cross-current (crossflow) operation the liquid passes through \\(N\\) tanks in "
      + "turn and each tank receives fresh adsorbent, a share \\(M_k\\) of the total \\(M\\); "
      + "the solid of every stage leaves the system.  Each stage is the single-stage problem "
      + "with the concentration leaving the stage before it as its feed, and the page solves "
      + "the stages in sequence by the same bisection.  Staging lowers the dose because, in "
      + "one stage, the whole charge ends in equilibrium with the final concentration and is "
      + "loaded only to \\(q^{*}\\) at that concentration, whereas in stages the adsorbent of "
      + "the earlier stages ends at a higher concentration and carries more.  The division of "
      + "the total between the stages matters.  For a linear isotherm and two stages, with "
      + "\\(a = M K/V\\) and a share \\(\\phi\\) in the first stage, "
      + "\\(c_2/c_0 = 1/[(1 + a\\phi)(1 + a(1 - \\phi))]\\), least at \\(\\phi = 1/2\\): equal "
      + "shares.  For a favourable (concave) Langmuir or Freundlich isotherm the optimum puts "
      + "more than half in the first stage.  The page finds the best share of two stages by a "
      + "golden-section search on \\(\\phi\\) in the interval 0 to 1, to \\(10^{-10}\\).  For "
      + "the Freundlich isotherm Treybal gives the condition of least total adsorbent in two "
      + "stages in closed form (his Eq. 11.13); the page's search satisfies it (held by "
      + "gui/tests/batchAdsorption.test.ts).  The stages here use fresh adsorbent.",
    derivation: [
      { step: "Stage k receives the liquid from stage k − 1 and its own fresh mass M_k; each "
          + "stage is the single-stage problem:",
        eq: String.raw`V\,(c_{k-1} - c_k) = M_k\, q^{*}(c_k), \qquad \sum_k M_k = M` },
      { step: "For a linear isotherm and two equal stages, with a = M K/V:",
        eq: String.raw`\frac{c_2}{c_0} = \frac{1}{(1 + a/2)^2}` },
    ],
    formula: String.raw`V c_0 = V c_N + \sum_{k=1}^{N} M_k\, q_k`,
    where: [
      { sym: "V", means: "volume of solution", unit: "L" },
      { sym: "c_0", means: "concentration of the feed", unit: "mg/L" },
      { sym: "c_k", means: "concentration leaving stage k", unit: "mg/L" },
      { sym: "c_{k-1}", means: "concentration entering stage k", unit: "mg/L" },
      { sym: "c_N", means: "concentration leaving the last stage", unit: "mg/L" },
      { sym: "c_2", means: "concentration leaving the second of two stages", unit: "mg/L" },
      { sym: "k", means: "index of the stage, counted in the direction the liquid moves" },
      { sym: "N", means: "number of stages" },
      { sym: "M", means: "total adsorbent mass", unit: "g" },
      { sym: "M_k", means: "adsorbent mass charged to stage k", unit: "g" },
      { sym: "q^{*}(c_k)", means: "the isotherm at the concentration leaving stage k", unit: "mg/g" },
      { sym: "q_k", means: "loading on the adsorbent leaving stage k", unit: "mg/g" },
      { sym: "a", means: "the adsorption factor M K/V of the whole charge" },
      { sym: "K", means: "linear isotherm constant", unit: "L/g" },
    ],
    note: "The balance error printed with each arrangement is "
      + "|V c_0 − (V c_N + solute on the solid)|/(V c_0), over the whole arrangement and over "
      + "each stage, recomputed from the stage states.",
  },
  {
    n: 4,
    title: "Countercurrent stages",
    body: "In countercurrent operation one solid stream of mass \\(M\\) passes through all "
      + "\\(N\\) stages against the liquid: fresh adsorbent meets the liquid of lowest "
      + "concentration in stage \\(N\\), and the adsorbent leaving stage 1 has last been in "
      + "contact with the feed.  Only the solid leaving stage 1 leaves the system, so the "
      + "overall balance has the single term \\(M q_1\\).  With \\(q_{N+1} = 0\\) and "
      + "\\(q_k = q^{*}(c_k)\\), the stage balances give \\(c_{N-1}, \\ldots, c_0\\) one after "
      + "another from a trial \\(c_N\\); the page bisects on \\(c_N\\) in the interval 0 to "
      + "\\(c_0\\) until the inlet concentration returned is the declared \\(c_0\\), and "
      + "prints the reason in place of a result if the march fails to bracket it.  For the same total mass "
      + "countercurrent removes more than cross-current, and both more than one stage.  The "
      + "most the solid can carry is \\(q^{*}(c_0)\\), equilibrium with the feed, reached only "
      + "with an unlimited number of stages at the least dose; with a larger dose the balance, "
      + "not the isotherm, sets \\(q_1\\).  In a laboratory or a small plant {@countercurrent-contact|countercurrent "
      + "contact} of batches is a sequence of tanks in which the solid is carried back one tank "
      + "after each contact.  The stages here use fresh adsorbent.",
    derivation: [
      { step: "A balance on stage k, with one solid stream of mass M entering fresh at stage N "
          + "(q_{N+1} = 0):",
        eq: String.raw`V\,(c_{k-1} - c_k) = M\,\left(q_k - q_{k+1}\right), \qquad q_k = q^{*}(c_k)` },
      { step: "For a linear isotherm and two stages, with a = M K/V, against the two equal "
          + "cross-current stages:",
        eq: String.raw`\frac{c_2}{c_0}\Big|_\mathrm{counter} = \frac{1}{1 + a + a^2}, \qquad \frac{c_2}{c_0}\Big|_\mathrm{cross} = \frac{1}{(1 + a/2)^2}` },
    ],
    formula: String.raw`V c_0 = V c_N + M\, q_1`,
    where: [
      { sym: "V", means: "volume of solution", unit: "L" },
      { sym: "c_0", means: "concentration of the feed", unit: "mg/L" },
      { sym: "c_k", means: "concentration leaving stage k", unit: "mg/L" },
      { sym: "c_{k-1}", means: "concentration entering stage k", unit: "mg/L" },
      { sym: "c_N", means: "concentration leaving the last stage", unit: "mg/L" },
      { sym: "c_2", means: "concentration leaving the second of two stages", unit: "mg/L" },
      { sym: "M", means: "mass of the one solid stream, the same in every stage", unit: "g" },
      { sym: "q_1", means: "loading on the adsorbent leaving stage 1, the only solid that "
        + "leaves the system", unit: "mg/g" },
      { sym: "q_k", means: "loading on the adsorbent leaving stage k", unit: "mg/g" },
      { sym: "q_{k+1}", means: "loading on the adsorbent entering stage k from stage k + 1",
        unit: "mg/g" },
      { sym: "q^{*}(c_k)", means: "the isotherm at the concentration leaving stage k", unit: "mg/g" },
      { sym: "a", means: "the adsorption factor M K/V" },
    ],
  },
  {
    n: 5,
    title: "Uptake rate with external film resistance",
    body: "Equilibrium fixes the final state of the tank and not the time to reach it.  The "
      + "simplest rate model places the whole resistance in the liquid film around each "
      + "particle: the solute crosses it at a rate proportional to the {@mass-transfer-coefficient|film coefficient} "
      + "\\(k_L\\), to the external area of the particles and to the difference between the "
      + "bulk concentration \\(c\\) and the concentration \\(c^{*}\\) in equilibrium with the "
      + "loading of the particle.  The particle is taken as uniformly loaded, with no gradient "
      + "inside it.  The loading follows from the balance at every instant, so the model is one "
      + "ordinary differential equation in \\(c\\).  The film coefficient is entered through "
      + "the {@sherwood-number|Sherwood number} \\(\\mathrm{Sh} = k_L d/D_{AB}\\), and the area follows from the "
      + "mass, the particle density and the diameter of spheres.  As the page evaluates it "
      + "(gui/src/case/batchAdsorption.ts): for a linear isotherm the equation is integrated "
      + "in closed form, which is Treybal's Eq. 11.40; for the Langmuir and the Freundlich "
      + "isotherm it is integrated by fourth-order Runge-Kutta with step doubling (a step is "
      + "accepted when one step and two half steps agree to \\(10^{-9} c_0\\) for the curve and "
      + "\\(10^{-10} c_0\\) for the time to a target), and the time to "
      + "a target is found by bisecting the step in which the target is crossed.  A target at "
      + "or below the equilibrium concentration lies outside the range of the model: the uptake "
      + "approaches equilibrium asymptotically, at no finite time, and the page prints that reason in "
      + "place of a time.  The default \\(\\mathrm{Sh} = 2\\) is a "
      + "sphere in a stagnant liquid, the lower bound of the film coefficient: the times "
      + "computed with it are upper bounds for a stirred tank, in which Sh is of the order of "
      + "tens to a hundred for particles of a fraction of a millimetre (Limits and sources).  "
      + "The rate model uses fresh adsorbent.",
    derivation: [
      { step: "The rate across the film, for the whole tank:",
        eq: String.raw`-V\,\frac{\mathrm{d}c}{\mathrm{d}t} = V\, k_L\, a\, (c - c^{*}), \qquad c^{*} = \frac{q}{K}` },
      { step: "The balance with fresh adsorbent gives q at every instant, so c* is a function "
          + "of c alone (written here for the linear isotherm):",
        eq: String.raw`q = \frac{V\,(c_0 - c)}{M} \;\Rightarrow\; c^{*} = \alpha\,(c_0 - c), \quad \alpha = \frac{V}{M K}` },
      { step: "Substituting, with β = 1 + α, the equation is linear in c:",
        eq: String.raw`\frac{\mathrm{d}c}{\mathrm{d}t} = -k_L a\,\left(\beta c - \alpha c_0\right)` },
      { step: "Separate and integrate from c(0) = c_0; as t grows, c tends to α c_0/β, "
          + "which is the single-stage equilibrium c_0 V/(V + M K):",
        eq: String.raw`c(t) = \frac{c_0}{\beta}\left[ e^{-k_L a \beta t} + \alpha \right]` },
      { step: "The film coefficient from a Sherwood number, and the external area per "
          + "volume of liquid of M grams of spheres of diameter d and particle density ρ_p:",
        eq: String.raw`k_L = \frac{\mathrm{Sh}\, D_{AB}}{d}, \qquad a = \frac{6 M}{\rho_p\, d\, V}` },
    ],
    formula: String.raw`\begin{aligned} t &= -\frac{1}{k_L a \beta}\,\ln\!\left(\frac{\beta\, c}{c_0} - \alpha\right) \\ k_L a &= \frac{6\,\mathrm{Sh}\, D_{AB}\, M}{\rho_p\, d^2\, V} \end{aligned}`,
    where: [
      { sym: "V", means: "volume of solution (litres: α = V/(M K) takes K in L/g; only the "
        + "area a = 6M/(ρ_p d V) needs m³)", unit: "L" },
      { sym: "c", means: "concentration in the bulk liquid at time t", unit: "mg/L" },
      { sym: "\\mathrm{d}c/\\mathrm{d}t", means: "rate of change of the bulk concentration",
        unit: "mg/(L s)" },
      { sym: "\\mathrm{d}c", means: "change of the bulk concentration", unit: "mg/L" },
      { sym: "\\mathrm{d}t", means: "the time interval in which it occurs", unit: "s" },
      { sym: "t", means: "time since the adsorbent was added", unit: "s" },
      { sym: "k_L", means: "film mass-transfer coefficient", unit: "m/s" },
      { sym: "a", means: "external area of the particles per volume of liquid", unit: "1/m" },
      { sym: "k_L a", means: "their product, the film rate constant", unit: "1/s" },
      { sym: "c^{*}", means: "concentration in equilibrium with the particle's present "
        + "loading (the liquid at the particle surface)", unit: "mg/L" },
      { sym: "q", means: "loading of the adsorbent at time t", unit: "mg/g" },
      { sym: "K", means: "linear isotherm constant", unit: "L/g" },
      { sym: "c_0", means: "initial concentration", unit: "mg/L" },
      { sym: "M", means: "adsorbent mass", unit: "g, or kg in k_L a" },
      { sym: "\\alpha", means: "V/(M K): the solute capacity of the liquid over that of the "
        + "solid, at one concentration" },
      { sym: "\\beta", means: "1 + α" },
      { sym: "e", means: "the base of natural logarithms" },
      { sym: "\\ln", means: "natural logarithm" },
      { sym: "\\mathrm{Sh}", means: "Sherwood number k_L d/D_AB; 2 for a sphere in a "
        + "stagnant liquid, which is a lower bound for a stirred tank" },
      { sym: "D_{AB}", means: "molecular diffusivity of the solute in the liquid", unit: "m2/s" },
      { sym: "d", means: "particle diameter", unit: "m" },
      { sym: "\\rho_p", means: "particle density: the mass of a particle over its own volume, "
        + "pores included; not the density of the solid skeleton and not the bulk "
        + "density of a packed bed", unit: "kg/m3" },
      { sym: "d^2", means: "the square of the diameter", unit: "m2" },
    ],
    note: "With Sh fixed, k_L a is proportional to 1/d², so every time computed here scales "
      + "as d² for all three isotherms: the diameter enters only through k_L a.  This is the "
      + "stagnant-liquid result.  In a stirred tank Sh itself rises with d and the time rises "
      + "nearer d^1.2 (Limits and sources).",
  },
  {
    n: 6,
    title: "Intraparticle resistance and the Biot number",
    body: "An adsorbent particle is porous, and the solute diffuses through its pores to reach "
      + "most of its surface.  This is a second resistance, in series with the film, which the "
      + "film model sets to zero.  The mass-transfer {@biot-number|Biot number} "
      + "\\(\\mathrm{Bi} = k_L R_p/D_e\\) compares the two, with \\(R_p\\) the particle radius "
      + "and \\(D_e\\) the effective diffusivity of the solute in the pores, on the whole "
      + "cross-section of the particle.  Glueckauf's linear-{@driving-force|driving-force} approximation "
      + "replaces the diffusion in a sphere by a second film of coefficient \\(5 D_e/R_p\\), so "
      + "the ratio of the internal resistance to the film's is \\(\\mathrm{Bi}/5\\).  The page "
      + "evaluates Bi and Bi/5 and marks the film model as unreliable when Bi/5 exceeds 0.1, "
      + "the internal resistance then adding more than 10 % to the film's; the film-only times "
      + "are then too short.  The page does not integrate the diffusion equation inside the "
      + "particle.  \\(D_e\\) is an input and is marked as an assumption.  With the film "
      + "coefficient from the Sherwood number the diameter cancels, "
      + "\\(\\mathrm{Bi} = (\\mathrm{Sh}/2) D_{AB}/D_e\\): at fixed Sh the Biot number is "
      + "independent of the particle size, and at \\(\\mathrm{Sh} = 2\\) it equals "
      + "\\(D_{AB}/D_e\\), which exceeds 1 for a porous particle because diffusion in the pores "
      + "is slower than in the free liquid.  At \\(\\mathrm{Sh} = 2\\) the internal resistance "
      + "is therefore never negligible.  The two approximations of the film model act in "
      + "opposite senses: \\(\\mathrm{Sh} = 2\\) understates the film coefficient of a stirred "
      + "tank, and the omission of the pores overstates the rate inside the particle.",
    derivation: [
      { step: "The two resistances in series, per unit of external area (Glueckauf):",
        eq: String.raw`\frac{1}{k_\mathrm{ov}} = \frac{1}{k_L} + \frac{R_p}{5\, D_e}` },
      { step: "Their ratio is the Biot number over five:",
        eq: String.raw`\frac{R_p/(5 D_e)}{1/k_L} = \frac{\mathrm{Bi}}{5}` },
      { step: "With k_L = Sh D_AB/d and R_p = d/2, the diameter cancels:",
        eq: String.raw`\mathrm{Bi} = \frac{\mathrm{Sh}}{2}\,\frac{D_{AB}}{D_e}` },
    ],
    formula: String.raw`\mathrm{Bi} = \frac{k_L\, R_p}{D_e}`,
    where: [
      { sym: "\\mathrm{Bi}", means: "mass-transfer Biot number of the particle" },
      { sym: "k_L", means: "film mass-transfer coefficient", unit: "m/s" },
      { sym: "R_p", means: "particle radius, d/2", unit: "m" },
      { sym: "D_e", means: "effective diffusivity in the pores, on the whole particle "
        + "cross-section (a {@model-assumption|declared assumption})", unit: "m2/s" },
      { sym: "k_\\mathrm{ov}", means: "overall coefficient of film and particle in series",
        unit: "m/s" },
      { sym: "\\mathrm{Sh}", means: "Sherwood number" },
      { sym: "D_{AB}", means: "molecular diffusivity of the solute in the liquid", unit: "m2/s" },
    ],
    note: "In a stirred tank Sh rises with the particle diameter, and Bi with it: larger "
      + "particles are further under internal control.",
  },
  {
    n: 7,
    title: "Solid-phase linear driving force: the engine's batch adsorber",
    defines: [
      { id: "linear-driving-force", name: "Linear driving force", terms: ["linear driving force"] },
    ],
    body: "Choupo's engine has a batch adsorber, the unit `batchAdsorber` "
      + "(src/unitOperations/batch/BatchAdsorber.H), and it differs from the tank of this "
      + "chapter in phase, in isotherm and in rate law.  It is a closed, isothermal vessel in "
      + "which an ideal-gas headspace of fixed volume stands over a mass of adsorbent.  The "
      + "{@partial-pressure|partial pressure} of each species follows from the ideal-gas law; the equilibrium "
      + "loading \\(q_i^{*}(T, p)\\) is read from the adsorbent's isotherm records, of the "
      + "types `henry` and `langmuir` (src/thermo/adsorbent/IsothermModel.cpp), competitive "
      + "between species; and the rate is a linear {@driving-force|driving force} written in the solid, "
      + "\\(\\mathrm{d}q_i/\\mathrm{d}t = k_{\\mathrm{LDF},i} (q_i^{*} - q_i)\\).  The state integrated is the "
      + "loading; the gas inventory is reconstructed at every evaluation from the constant "
      + "total of each species, so the {@component-balance|species balance} closes by construction.  The rate "
      + "constant \\(k_{\\mathrm{LDF},i}\\) is not computed from a diffusivity or a film coefficient: it is "
      + "declared in the case (`operation.kLDF`) with its basis, scope and source, and a "
      + "species with an isotherm must carry a declared rate constant for the run to start.  The "
      + "engine's adsorption is gas-phase only, with Henry and Langmuir isotherms, which is why this "
      + "chapter's numbers are the page's.  The page's film model writes the driving force in the "
      + "fluid, \\(c - c^{*}(q)\\), integrates the concentration and takes the loading from "
      + "the balance.  For a linear isotherm the two rate laws are the same equation: the "
      + "film model is a linear driving force in the solid with \\(k_\\mathrm{LDF} = \\alpha\\, k_L a\\).  For a "
      + "curved isotherm they differ, because \\(c - c^{*}(q)\\) and \\(q^{*}(c) - q\\) are no "
      + "longer proportional.",
    derivation: [
      { step: "The engine's vessel: partial pressure, rate and closure for species i:",
        eq: String.raw`p_i = \frac{n_i R_\mathrm{g} T}{V_g}, \qquad \frac{\mathrm{d}q_i}{\mathrm{d}t} = k_{\mathrm{LDF},i}\,\left(q_i^{*} - q_i\right), \qquad n_i + m\, q_i = n_{\mathrm{tot},i}` },
      { step: "The page's film model, with the balance −V dc = M dq and a linear isotherm "
          + "c* = q/K:",
        eq: String.raw`M\,\frac{\mathrm{d}q}{\mathrm{d}t} = V\, k_L a\left(c - \frac{q}{K}\right) = \frac{V\, k_L a}{K}\,\left(K c - q\right)` },
    ],
    formula: String.raw`\frac{\mathrm{d}q}{\mathrm{d}t} = k_\mathrm{LDF}\,\left(q^{*} - q\right), \qquad k_\mathrm{LDF} = \alpha\, k_L a = \frac{V}{M K}\, k_L a`,
    where: [
      { sym: "p_i", means: "partial pressure of species i in the headspace", unit: "Pa" },
      { sym: "n_i", means: "amount of species i in the gas", unit: "mol" },
      { sym: "R_\\mathrm{g}", means: "gas constant", unit: "J/(mol K)" },
      { sym: "T", means: "temperature of the vessel, held by the jacket", unit: "K" },
      { sym: "V_g", means: "volume of the gas headspace", unit: "m3" },
      { sym: "q_i", means: "loading of species i on the adsorbent", unit: "mol/kg" },
      { sym: "q_i^{*}", means: "equilibrium loading of species i at T and the partial "
        + "pressures", unit: "mol/kg" },
      { sym: "\\mathrm{d}q_i/\\mathrm{d}t", means: "rate of change of that loading",
        unit: "mol/(kg s)" },
      { sym: "\\mathrm{d}q_i", means: "change of the loading of species i", unit: "mol/kg" },
      { sym: "k_{\\mathrm{LDF},i}", means: "linear-driving-force rate constant of species i, declared in the "
        + "case", unit: "1/s" },
      { sym: "m", means: "mass of adsorbent in the vessel", unit: "kg" },
      { sym: "n_{\\mathrm{tot},i}", means: "total amount of species i, gas and adsorbed, "
        + "constant in the closed vessel", unit: "mol" },
      { sym: "\\mathrm{d}q/\\mathrm{d}t", means: "rate of change of the loading in the liquid "
        + "tank of this chapter", unit: "mg/(g s)" },
      { sym: "\\mathrm{d}q", means: "change of the loading", unit: "mg/g" },
      { sym: "k_\\mathrm{LDF}", means: "solid-phase rate constant equivalent to the film model, linear "
        + "isotherm only", unit: "1/s" },
      { sym: "q^{*}", means: "the isotherm at the bulk concentration, K c", unit: "mg/g" },
    ],
    leadsTo: {
      tool: "breakthrough", toolLabel: "Fixed-bed adsorption: the breakthrough curve",
      stepTitle: "Breakthrough curve",
      body: "The fixed bed, the continuous alternative to the stirred tank: the adsorbent is "
        + "held in a column and a concentration front moves through it.",
    },
  },
];

export const BATCH_LIMITS: readonly LessonLimit[] = [
  {
    id: "numerics",
    title: "Numerical methods of the page.",
    body: "The intersection of the operating line and the isotherm is found by bisection, "
      + "the same way for all three isotherms: the residual of the balance is positive at "
      + "c = 0 and negative at the largest concentration the balance allows, so the root is "
      + "bracketed and halving the bracket converges on it.  The film uptake equation for the "
      + "Langmuir and Freundlich isotherms is integrated by fourth-order Runge-Kutta with step "
      + "doubling.  The tests check that every time scales as d² at fixed Sh, for all three "
      + "isotherms, to 1e-6.",
  },
  {
    id: "best-split",
    title: "Division of the adsorbent between two cross-current stages.",
    body: "For a linear isotherm, with f the share of the adsorbent in stage 1, "
      + "c_2/c_0 = 1/[(1 + a f)(1 + a(1 − f))], which is smallest at f = 1/2.  Countercurrent "
      + "in a laboratory or a small plant is a sequence of batches with the solid carried back "
      + "one tank each time.  A target at or below the equilibrium limit of a pre-loaded "
      + "adsorbent is refused with the reason stated rather than replaced by the limit: a "
      + "dose would otherwise be printed for a removal other than the one specified.",
  },
  {
    id: "dose-shapes",
    title: "Shape of the dose curve.",
    body: "Langmuir has a linear limit at low c, so its last decades climb nearly as steeply as "
      + "the linear case; Freundlich with n < 1 stays curved at low c and climbs more gently.",
  },
  {
    id: "countercurrent-limit",
    title: "Maximum loading of a countercurrent solid.",
    body: "With N stages the solid that leaves stage 1 is in equilibrium with the liquid leaving "
      + "stage 1 (q*(c_1)), and the most it can ever carry is q*(c_0), equilibrium with the feed.  "
      + "It reaches that only with an unlimited number of stages and the least possible dose; "
      + "with more adsorbent than that, the balance, not the isotherm, sets q_1.",
  },
  {
    id: "glueckauf",
    title: "Glueckauf's internal film.",
    body: "The linear-driving-force approximation for a sphere treats the inside of the particle "
      + "as a second film of coefficient 5 D_e/R_p, in series with the external one, "
      + "1/k_ov = 1/k_L + R_p/(5 D_e).  In a stirred tank Sh is larger than 2 and grows with the "
      + "particle size, so larger particles fall further under internal control.",
  },
  {
    id: "one-temperature",
    title: "One temperature.",
    body: "The isotherm belongs to the temperature it was measured at, and the tank is "
      + "assumed to stay there.  The heat of adsorption is not accounted.",
  },
  {
    id: "one-solute",
    title: "One solute.",
    body: "A real water carries several solutes that compete for the same sites; a "
      + "single-solute isotherm overstates the capacity for each.",
  },
  {
    id: "mixed",
    title: "Perfect mixing.",
    body: "The bulk liquid has one concentration everywhere; every particle sees it.",
  },
  {
    id: "sherwood",
    title: "Sherwood number of a stirred tank.",
    body: "Sh = 2 is a sphere in a liquid that does not move, and it is the default only "
      + "because it is the one value that needs no impeller.  In a stirred tank the film "
      + "coefficient is far larger -- Sh of tens to about a hundred for particles of a "
      + "fraction of a millimetre -- and depends on the power per volume and the particle "
      + "size; with that dependence the time grows nearer d^1.2 than d² (the stagnant-liquid "
      + "result of the film model).  Sources: Treybal, Eq. 11.29 (particles under 2 mm: Sh − 2 grows as d^0.83, "
      + "so k_L falls as d^−0.17) gives Sh of about 50 for 0.5 mm particles at 1 kW/m³ in "
      + "water (Re_p about 40, Sc 1000, Treybal's vessel-ratio factor about 0.85; his own "
      + "worked agitated-vessel example, 1.4 mm particles at Sc 1586, gives 59.8); Seader's Example 15.10 measured k_L = 5×10⁻⁵ m/s, "
      + "Sh about 75; Harriott 1962 measured it.  The times at Sh = 2 are "
      + "therefore more than ten times too long for a well-stirred tank; the Sherwood number "
      + "is an input of the page, and a stirred tank is described by declaring its value.",
  },
  {
    id: "no-pores",
    title: "Diffusion inside the particle.",
    body: "The page flags, by the Biot number, when the film-only model is unreliable; it "
      + "does not solve the diffusion inside the particle.",
  },
  {
    id: "no-engine",
    title: "The page's arithmetic, not the engine's.",
    body: "Choupo's engine has a batch adsorber and a fixed bed, but both contact a gas with "
      + "the adsorbent, in partial pressure, with Henry or Langmuir isotherms; it has no "
      + "liquid-phase adsorption and no Freundlich model.  Every number here is computed "
      + "by this page, in the browser, from the formulas written on it.",
  },
];

/** The problems at the foot of the chapter: optional, each naming the section
 *  it draws on.  The ids are kept from the earlier page. */
export const BATCH_QUIZ: readonly QuizQuestion[] = [
  {
    id: "operating-line", steps: [1],
    q: "On the plot of loading against concentration for a stirred tank, where does the final state lie?",
    options: [
      "Anywhere on the isotherm, whatever the dose",
      "Where the straight operating line of slope -V/M from the starting state crosses the isotherm",
      "At the highest loading the adsorbent can reach",
      "On the operating line only, because the isotherm applies to flows, not tanks",
    ],
    correct: 1,
    feedback: "The solute lost by the liquid is gained by the solid, which is a straight line "
      + "of slope -V/M from the starting state; the final state must also lie on the "
      + "isotherm, so it is the intersection of the two.",
  },
  {
    id: "last-percent", steps: [2],
    q: "Why does the adsorbent dose rise steeply as the specified removal approaches 100 %?",
    options: [
      "The solute still to be removed grows enormously",
      "The loading reachable at the low final concentration falls towards zero, so each kilogram removes less",
      "The isotherm becomes unfavourable at high removal",
      "Film resistance grows with removal",
    ],
    correct: 1,
    feedback: "The solute to be removed approaches a finite amount, but q* at the final, low "
      + "concentration falls towards zero, so each kilogram of adsorbent removes less and "
      + "the dose rises.",
  },
  {
    id: "staging", steps: [4],
    q: "In countercurrent contacting, which liquid does the fresh adsorbent meet?",
    options: [
      "The feed, where the concentration is highest",
      "The liquid of lowest concentration, in the last stage",
      "Every stage in equal share",
      "It never meets fresh liquid",
    ],
    correct: 1,
    feedback: "Fresh adsorbent meets the liquid of lowest concentration in the last stage, "
      + "and the loaded adsorbent meets the feed in the first stage, where the concentration "
      + "is highest.",
  },
  {
    id: "time-vs-equilibrium", steps: [5, 6],
    q: "The isotherm fixes the final state of the tank.  What does the film-only rate model add, and what does it omit?",
    options: [
      "It gives the time: the liquid film controls the rate, and intraparticle transport is assumed fast enough for uniform loading",
      "It gives the time and the internal concentration profile, but not the final state",
      "It changes the final state with the particle size",
      "It shows that the time does not depend on particle diameter",
    ],
    correct: 0,
    feedback: "Equilibrium fixes the final state, not the time to reach it.  The film-only "
      + "model places the whole resistance in the liquid film around a uniformly loaded "
      + "particle (the resistance to transfer inside is neglected, which is not the same as a zero diffusivity: the internal time scale is of the order R_p^2 / D_eff); the pore diffusion in series with it is what the Biot number compares.",
  },
];
