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
  The text of the chapter "Catalyst pellet: diffusion and reaction" (tool
  thiele; C535 handbook form, docs/design/c535-handbook-chapter.md): the
  opening paragraph, one step per quantity, the problems and the limits.

  Each relation is written as the engine evaluates it, read in
  src/unitOperations/reactor/pellet/PelletDiffusion.cpp (the boundary-value
  problem, the closed forms, the two routes to the effectiveness factor),
  src/unitOperations/reactor/pellet/EffectiveDiffusivity.H (the two routes to
  D_eff) and src/propertyOps/ThielePellet.cpp (the moduli, the Prater
  temperature field, the published diagnostics).  The figure and the worked
  examples are in ThielePelletTool.tsx; the readings of the engine's CSV and
  diagnostics are in case/thielePellet.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonLimit, LessonStep };

/** The opening paragraph: the chapter's summary. */
export const THIELE_OPENING = "A porous catalyst pellet converts a reactant that first has to diffuse through its pores. "
  + "For a first-order reaction with rate constant \\(k\\) per unit pellet volume and effective diffusivity "
  + "\\(D_\\mathrm{eff}\\), the steady concentration inside the pellet depends on one dimensionless group, the "
  + "Thiele modulus \\(\\phi = \\Lambda\\sqrt{k/D_\\mathrm{eff}}\\), with \\(\\Lambda = V_p/S_p\\) the volume of "
  + "the pellet divided by its external surface.  The effectiveness factor \\(\\eta\\), the rate the pellet delivers "
  + "divided by the rate it would deliver with the surface concentration throughout, follows from that profile: "
  + "\\(\\eta \\to 1\\) for \\(\\phi \\ll 1\\) and \\(\\eta \\to 1/\\phi\\) for \\(\\phi \\gg 1\\), nearly alike "
  + "for the slab, the cylinder and the sphere.  The figure is the engine's solution of one pellet in the three "
  + "shapes at one characteristic dimension, with the closed form drawn over the numerical profile.";

export const THIELE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Thiele modulus",
    defines: [
      { id: "thiele-modulus", name: "Thiele modulus",
        terms: ["Thiele modulus", "Thiele moduli"], not: ["McCabe-Thiele"] },
    ],
    body: "The reaction proceeds on the pore walls throughout the pellet, and the reactant reaches them by "
      + "diffusion in the pores.  The two processes have the characteristic rates \\(k\\) and "
      + "\\(D_\\mathrm{eff}/L^2\\), and the Thiele modulus is the square root of their ratio, so the pellet depends on "
      + "\\(k\\) and \\(D_\\mathrm{eff}\\) only through that ratio: doubling both leaves the profile unchanged.  "
      + "Two moduli are in use and the engine publishes both.  \\(\\phi_c\\) is built on the characteristic "
      + "dimension \\(L_c\\) of the pellet, the half-thickness of the slab or the radius of the cylinder or sphere, "
      + "and is the modulus in which the differential equation of the next section is written.  The "
      + "generalized modulus \\(\\phi\\) is built on \\(\\Lambda = V_p/S_p\\), which equals \\(L_c\\), "
      + "\\(L_c/2\\) and \\(L_c/3\\) for the slab, the cylinder and the sphere (the factor is "
      + "generalisedModulusFactor in PelletDiffusion.cpp).  The relation \\(\\phi = \\phi_c\\,\\Lambda/L_c\\) is "
      + "evaluated in the one place that holds the factor, so the two cannot drift apart.  The textbook modulus of "
      + "a sphere is usually quoted on the radius, \\(\\phi_c\\); a threshold quoted for one convention and "
      + "applied to the other is wrong by a factor of 1 to 3 in the modulus and up to 9 in any quantity built on "
      + "\\(\\phi^2\\).  The engine answers for \\(\\phi_c\\) up to 500; beyond it the closed forms overflow double "
      + "precision and \\(\\eta = 1/\\phi\\) holds to every digit that matters.",
    formula: String.raw`\phi_c = L_c\sqrt{\frac{k}{D_\mathrm{eff}}} \qquad \phi = \Lambda\sqrt{\frac{k}{D_\mathrm{eff}}} = \phi_c\,\frac{\Lambda}{L_c} \qquad \Lambda = \frac{V_p}{S_p}`,
    where: [
      { sym: "\\phi_c", means: "Thiele modulus on the characteristic dimension of the pellet", unit: "-" },
      { sym: "\\phi", means: "generalized Thiele modulus, on the volume-to-surface length", unit: "-" },
      { sym: "L_c", means: "characteristic dimension: half-thickness of the slab, radius of the cylinder or sphere", unit: "m" },
      { sym: "\\Lambda", means: "volume-to-surface length of the pellet", unit: "m" },
      { sym: "V_p", means: "volume of the pellet", unit: "m3" },
      { sym: "S_p", means: "external surface of the pellet through which the reactant enters", unit: "m2" },
      { sym: "k", means: "first-order rate constant per unit pellet volume, a number declared by the case", unit: "1/s" },
      { sym: "D_\\mathrm{eff}", means: "effective diffusivity of the reactant in the pore network", unit: "m2/s" },
    ],
    note: "Small \\(\\phi\\): diffusion is fast, and the whole pellet sees the surface concentration.  Large "
      + "\\(\\phi\\): reaction consumes the reactant near the surface and the interior is supplied at a much "
      + "lower concentration.  On the generalized modulus the three shapes follow nearly one curve of "
      + "\\(\\eta\\), which the \\(\\eta(\\phi)\\) view of the figure shows; the three shapes of the figure "
      + "share one \\(L_c\\), a choice of comparison and not a law.",
  },
  {
    n: 2,
    title: "Effective diffusivity",
    body: "The pellet's diffusivity is not stored anywhere.  The engine resolves it by one of two routes "
      + "and announces which (EffectiveDiffusivity.H).  A measured value filed for the catalyst and the species "
      + "stands when it exists, and the derived value becomes a cross-check that is reported when the two differ.  "
      + "Otherwise the derived route applies: the diffusivity in the pores is the molecular diffusivity of the "
      + "fluid reduced by the void fraction and by the tortuosity of the pore network.  The molecular value "
      + "\\(D_\\mathrm{mol}\\) comes from the diffusivity model the case declares for the species and its "
      + "counter-diffusing partner at the pellet's surface temperature, here the Fuller correlation for CO in "
      + "N\\(_2\\).  The derivation is the bulk-diffusion route; Knudsen diffusion in pores comparable to the "
      + "{@mean-free-path|mean free path} is outside it, and a case in that regime declares a measured \\(D_\\mathrm{eff}\\).  "
      + "Because \\(D_\\mathrm{eff} \\propto 1/\\tau\\), the modulus scales as \\(\\sqrt{\\tau}\\), and a "
      + "tortuosity between 2 and 7, the range reported in the literature, moves the modulus by the factor "
      + "\\(\\sqrt{7/2} = 1.87\\); at large \\(\\phi\\) the effectiveness factor changes by the same factor "
      + "at most, and by less elsewhere.  No default tortuosity exists: a case declares it.",
    formula: String.raw`D_\mathrm{eff} = \frac{\varepsilon_p}{\tau}\,D_\mathrm{mol}`,
    where: [
      { sym: "\\varepsilon_p", means: "void fraction (porosity) of the pellet", unit: "-" },
      { sym: "\\tau", means: "tortuosity of the pore network", unit: "-" },
      { sym: "D_\\mathrm{mol}", means: "molecular diffusivity of the reactant in the carrier fluid", unit: "m2/s" },
    ],
    leadsTo: { tool: "kinetic-theory", toolLabel: "Kinetic theory of gases", stepTitle: "When the path is no longer short: the Knudsen number",
      body: "How to tell whether a pore is too narrow for the ordinary diffusivity of a gas." },
  },
  {
    n: 3,
    title: "Concentration profile",
    body: "A steady balance on a shell of the pellet equates diffusion, \\(D_\\mathrm{eff}\\) times the "
      + "divergence of the gradient, to first-order consumption, \\(k\\,c\\).  With \\(\\xi\\) the coordinate "
      + "measured from the center of the pellet (\\(\\xi = r/L_c\\)), \\(u = C/C_s\\) the concentration on the "
      + "external surface value, and primes denoting derivatives with respect to \\(\\xi\\), the balance is the "
      + "equation below.  The shape factor \\(s\\) is 0 for the slab, 1 for the cylinder and 2 for the sphere.  "
      + "The surface concentration is the {@boundary-condition|boundary condition} (the external film is neglected), and the center "
      + "carries the symmetry condition.  For a first-order rate the profile is positive everywhere: the interior "
      + "is starved of reactant and keeps reacting, and a finite region with \\(C = 0\\) requires an order below "
      + "one.  The engine solves the problem numerically and also evaluates the closed form at the same nodes, so "
      + "the deviation of one from the other is published.  The numerical scheme is second-order central "
      + "differences on a uniform grid of an odd number of nodes; at the center the singular term is removed by "
      + "L'Hôpital's rule and the symmetry condition, which gives \\((1+s)\\,u'' = \\phi_c^2\\,u\\); the {@residual|residual} "
      + "is multiplied by \\(h^2\\) so that its entries are of order one, and {@newton-method|Newton's method} with a "
      + "{@finite-difference-jacobian|finite-difference} {@jacobian|Jacobian} converges in one step because the discretized problem is linear.  The "
      + "truncation error scales as \\((\\phi_c h)^2\\), and the engine announces when \\(\\phi_c h\\) exceeds "
      + "0.25, the {@boundary-layer|boundary layer} of thickness \\(1/\\phi_c\\) then spanning a few cells.  The closed forms "
      + "below are evaluated with rescaled exponentials and, for \\(I_0\\) and \\(I_1\\), with the ascending "
      + "power series, whose terms are all positive.  The center value of the sphere is \\(\\phi_c/\\sinh\\phi_c\\).",
    formula: String.raw`u'' + \frac{s}{\xi}\,u' = \phi_c^2\,u \qquad u'(0) = 0 \qquad u(1) = 1`,
    where: [
      { sym: "u", means: "concentration of the reactant divided by its value on the external surface", unit: "-" },
      { sym: "\\xi", means: "coordinate from the center of the pellet, divided by the characteristic dimension", unit: "-" },
      { sym: "s", means: "shape factor: 0 for the slab, 1 for the cylinder, 2 for the sphere", unit: "-" },
      { sym: "C_s", means: "reactant concentration on the external surface of the pellet, in kmol/m3 as the engine prints it", unit: "kmol/m3" },
      { sym: "I_0", means: "modified Bessel function of the first kind, order 0", unit: "-" },
    ],
    derivation: [
      { step: "Closed form for the slab", eq: String.raw`u = \frac{\cosh(\phi_c\,\xi)}{\cosh\phi_c}` },
      { step: "Closed form for the cylinder", eq: String.raw`u = \frac{I_0(\phi_c\,\xi)}{I_0(\phi_c)}` },
      { step: "Closed form for the sphere", eq: String.raw`u = \frac{\sinh(\phi_c\,\xi)}{\xi\,\sinh\phi_c}` },
    ],
  },
  {
    n: 4,
    title: "Effectiveness factor",
    body: "The effectiveness factor is the ratio of the rate the pellet delivers, the volume integral of the rate "
      + "over the pellet, to the rate it would deliver with the surface concentration everywhere.  For a "
      + "first-order rate it is the volume average of \\(u\\).  The engine computes it by two independent "
      + "routes from the same numerical field and publishes both: the volume integral by the composite "
      + "Simpson rule (the reason the number of grid points is odd), and the surface {@flux|flux}, with \\(u'(1)\\) from "
      + "a second-order one-sided difference, since the whole rate must enter through the surface.  A third "
      + "value is the closed form below.  For the sphere, with \\(\\phi = \\phi_c/3\\), the closed form reads "
      + "\\(\\eta = (1/\\phi)\\,[1/\\tanh(3\\phi) - 1/(3\\phi)]\\), the expression the reactor models of the "
      + "engine cite.  At small modulus the engine switches to the series \\(1 - \\phi_c^2/3\\), "
      + "\\(1 - \\phi_c^2/8\\) and \\(1 - \\phi_c^2/15 + \\dots\\), where the closed forms lose digits by "
      + "cancellation.  \\(\\eta\\) is a ratio of rates and not a fraction of the catalyst: at first order every "
      + "part of the pellet reacts, the interior at a lower concentration.  Along a bed the surface "
      + "concentration and the temperature change, so for any law but isothermal first order \\(\\eta\\) at one "
      + "state is an estimate for the bed and not a fixed multiplier.",
    formula: String.raw`\eta = (s+1)\int_0^1 \xi^{s}\,u\,\mathrm{d}\xi = \frac{(s+1)\,u'(1)}{\phi_c^2}`,
    where: [
      { sym: "\\eta", means: "effectiveness factor: delivered rate divided by the rate at surface concentration", unit: "-" },
      { sym: "I_1", means: "modified Bessel function of the first kind, order 1", unit: "-" },
    ],
    derivation: [
      { step: "Closed form for the slab", eq: String.raw`\eta = \frac{\tanh\phi_c}{\phi_c}` },
      { step: "Closed form for the cylinder", eq: String.raw`\eta = \frac{2\,I_1(\phi_c)}{\phi_c\,I_0(\phi_c)}` },
      { step: "Closed form for the sphere", eq: String.raw`\eta = \frac{3}{\phi_c}\left(\frac{1}{\tanh\phi_c} - \frac{1}{\phi_c}\right)` },
    ],
  },
  {
    n: 5,
    title: "Limiting regimes",
    body: "At small modulus the effectiveness factor is \\(1 - \\phi_c^2/[(s+1)(s+3)]\\) and the pellet is "
      + "kinetically controlled: the observed rate is the intrinsic rate, and conversion rises with catalyst "
      + "activity or temperature.  At large modulus \\(\\eta \\to (s+1)/\\phi_c = 1/\\phi\\) for every shape, "
      + "which is why the generalized modulus brings the three shapes together, and the pellet is diffusion "
      + "controlled.  The observed rate per unit pellet volume, \\(\\eta k C_s\\), then tends to "
      + "\\(\\sqrt{k\\,D_\\mathrm{eff}}\\,C_s/\\Lambda\\): it grows as the square root of \\(k\\), so doubling the "
      + "intrinsic activity raises the observed rate by the factor \\(\\sqrt{2} = 1.41\\), while halving "
      + "\\(\\Lambda\\) doubles it.  In the same regime the apparent activation energy falls toward half of the "
      + "intrinsic one when the temperature dependence of \\(D_\\mathrm{eff}\\) is negligible (a textbook "
      + "consequence; the engine's rate constant is a declared number, and the Fuller diffusivity rises with "
      + "temperature).  An {@arrhenius-law|Arrhenius} slope far below the chemistry's value is the experimental sign of this "
      + "regime.",
    formula: String.raw`\eta \to 1 - \frac{\phi_c^2}{(s+1)(s+3)} \;\;(\phi_c \ll 1) \qquad \eta \to \frac{s+1}{\phi_c} = \frac{1}{\phi} \;\;(\phi \gg 1) \qquad \eta\,k \to \frac{\sqrt{k\,D_\mathrm{eff}}}{\Lambda}`,
  },
  {
    n: 6,
    title: "Weisz modulus",
    defines: [
      { id: "weisz-modulus", name: "Weisz modulus",
        terms: ["Weisz modulus", "Weisz-Prater"] },
    ],
    body: "The Thiele modulus contains \\(k\\), the quantity an experiment sets out to establish.  The "
      + "Weisz-Prater criterion replaces \\(k\\) by the observed rate: \\(\\eta\\,\\phi^2\\) equals the observed "
      + "rate per unit pellet volume multiplied by \\(\\Lambda^2\\) and divided by \\(D_\\mathrm{eff}\\,C_s\\), "
      + "all measurable except \\(D_\\mathrm{eff}\\), which is an estimate from the porosity and tortuosity, so "
      + "the criterion is a judgment under the uncertainty of that estimate.  A value well below 1 indicates "
      + "kinetic control and a value well above 1 internal diffusion limitation; 1 is a screening value, since "
      + "the limitation grows smoothly through it.  The engine publishes \\(M_W = \\eta\\,\\phi^2\\) on "
      + "\\(\\Lambda\\), the generalized convention.  The conventional Weisz-Prater number is built on the "
      + "radius, \\(C_\\mathrm{WP} = r_\\mathrm{obs}R^2/(D_\\mathrm{eff}C_s)\\), and for the sphere equals "
      + "\\(9\\,M_W\\) because \\(\\Lambda = R/3\\).  Both conventions appear in the literature, and a "
      + "threshold taken from one and compared with a number of the other is off by an {@order-of-magnitude|order of magnitude}.",
    formula: String.raw`M_W = \eta\,\phi^2 = \frac{r_\mathrm{obs}\,\Lambda^2}{D_\mathrm{eff}\,C_s}`,
    where: [
      { sym: "M_W", means: "generalized Weisz modulus, on the volume-to-surface length", unit: "-" },
      { sym: "r_\\mathrm{obs}", means: "observed reaction rate per unit pellet volume", unit: "kmol/(m3 s)" },
    ],
  },
  {
    n: 7,
    title: "Temperature in the pellet",
    body: "For an exothermic reaction the heat is released where the reaction occurs and leaves by conduction.  "
      + "Heat and mass obey the same equation inside the pellet when the diffusivity, the conductivity and the "
      + "rate constant are independent of temperature, so the temperature is locked to the concentration "
      + "(Prater's relation) and no second differential equation is solved.  The engine evaluates it when "
      + "the case declares a thermal block: \\(\\beta\\) is formed from the declared heat of reaction, the "
      + "effective conductivity and the surface concentration, with \\(D_\\mathrm{eff}\\) from the section on the effective diffusivity, and the "
      + "temperature field is \\(T_s\\,[1 + \\beta(1 - u)]\\), with its maximum at the center.  The relation is "
      + "exact within this model.  Its assumptions are a diffusivity evaluated once at \\(T_s\\) by the Fuller "
      + "correlation and held across the pellet, a constant conductivity, and a rate constant that does not rise "
      + "where the pellet is hotter.  The surface temperature \\(T_s\\) is prescribed: the engine evaluates no "
      + "heat-transfer coefficient between pellet and gas, so the external temperature drop, often larger than the "
      + "internal one for a strongly exothermic reaction, is outside every number of this chapter.  The coupled "
      + "problem with an Arrhenius rate constant can have three steady states at one modulus and \\(\\eta > 1\\); "
      + "its answer is a set and a single curve cannot stand for it.  \\(\\beta\\) is the size of the "
      + "excursion that an Arrhenius factor would act on.",
    formula: String.raw`T - T_s = \beta\,T_s\,(1 - u) \qquad \beta = \frac{(-\Delta H_\mathrm{rxn})\,D_\mathrm{eff}\,C_s}{k_\mathrm{eff}\,T_s}`,
    where: [
      { sym: "T", means: "local temperature in the pellet", unit: "K" },
      { sym: "T_s", means: "temperature on the external surface, prescribed by the case", unit: "K" },
      { sym: "\\beta", means: "Prater number: relative temperature excursion between surface and center at \\(u = 0\\)", unit: "-" },
      { sym: "\\Delta H_\\mathrm{rxn}", means: "heat of reaction per mole of reactant, negative for an exothermic reaction.  The case's key "
        + "heatOfReaction holds it per kilomole, in J/kmol, which is a million times the value in "
        + "kJ/mol.  With \\(C_s\\) in kmol/m3 the product of the two in \\(\\beta\\) is in MJ/m3",
        unit: "kJ/mol" },
      { sym: "k_\\mathrm{eff}", means: "effective thermal conductivity of the pellet", unit: "W/(m K)" },
    ],
  },
];

/** The limits of the chapter, each titled by the quantity or assumption it concerns. */
export const THIELE_LIMITS: readonly LessonLimit[] = [
  {
    id: "isothermal",
    title: "Isothermal first-order rate",
    body: "The concentration field is solved at one temperature with a rate first order in the diffusing species.  "
      + "Where a case declares a thermal block the pellet also carries a temperature, which is Prater's exact "
      + "consequence of the concentration field just solved; the rate constant does not rise where the pellet is "
      + "hotter.  The coupled non-isothermal pellet is outside the operation: with an Arrhenius rate it has up to "
      + "three steady states for one modulus and \\(\\eta\\) may exceed 1, so its answer is a set and a Newton "
      + "iteration would return whichever root the {@initial-estimate|initial guess} was nearest.  First order is chosen because "
      + "it supplies a closed form in all three geometries at once (cosh, \\(I_0\\), sinh), so the numerical "
      + "answer is checked against an oracle; other orders would leave the numerical answer unchecked.",
  },
  {
    id: "film",
    title: "External films",
    body: "Every profile starts at \\(C/C_s = 1\\) on the surface by construction: the external mass-transfer "
      + "film is neglected, and a film resistance would stand in series with everything drawn.  The same holds "
      + "on the thermal side: \\(T_s\\) is prescribed and not computed from a bulk gas temperature, so no "
      + "heat-transfer coefficient, Nusselt correlation or pellet-to-gas energy balance enters, and the "
      + "external temperature drop, which for a strongly exothermic reaction is often larger than the internal "
      + "one, is outside every number of the chapter.",
  },
  {
    id: "surrogate",
    title: "Catalyst record",
    body: "The record of the chapter's case (constant/assets/aluminaSphere3mm.dat) declares "
      + "teachingSurrogate as its origin, and the engine announces it on every run.  Its porosity and "
      + "tortuosity could not be sourced to a primary measurement, and the record says so; no number of the "
      + "chapter is a claim about a real catalyst.  Tortuosity is conventionally reported between 2 and 7; since "
      + "\\(D_\\mathrm{eff} \\propto 1/\\tau\\) and \\(\\phi \\propto \\sqrt{\\tau}\\), that spread moves "
      + "\\(\\eta\\) by at most \\(\\sqrt{7/2} = 1.87\\), however large \\(\\phi\\).  The verification that holds "
      + "independently of those numbers is that the numerical field reproduces the closed form at whatever "
      + "modulus they produce.",
  },
  {
    id: "no-reactor",
    title: "Use of the effectiveness factor in reactors",
    body: "The operation computes \\(\\eta\\) and the four catalytic reactors (cstr, pfr, batchReactor, "
      + "dynamicCSTR) do not apply it.  They read the catalyst loading as a unit conversion and evaluate the "
      + "rate at bulk conditions, which is \\(\\eta = 1\\), announced on every run that declares a loading.  A bed "
      + "sized on the intrinsic rate is undersized by the factor \\(1/\\eta\\); an effectiveness factor of 0.2, "
      + "for example, corresponds to a fivefold undersizing, and none of the four reactors applies the "
      + "value computed here.",
  },
  {
    id: "same-dimension",
    title: "Common characteristic dimension",
    body: "The slab's half-thickness is set equal to the cylinder's and the sphere's radius, so the three share "
      + "one \\(\\phi_c\\) and differ in shape factor only.  That is a choice of comparison.  On the generalized "
      + "modulus, with \\(\\Lambda = V_p/S_p\\) published beside it, the three nearly coincide, as the "
      + "\\(\\eta(\\phi)\\) view of the figure shows.",
  },
  {
    id: "bulk-diffusion",
    title: "Bulk diffusion route",
    body: "The derived \\(D_\\mathrm{eff}\\) is the molecular route of the section on the effective diffusivity, at the surface temperature.  "
      + "Knudsen diffusion, surface diffusion and the dependence of \\(D_\\mathrm{eff}\\) on temperature across "
      + "the pellet are outside it; a case that needs them declares a measured effective diffusivity.",
  },
  {
    id: "grid",
    title: "Resolution at large modulus",
    body: "A run whose numerical answer misses the case's declared verification {@convergence-criterion|tolerance} (field 1e-4 absolute, "
      + "\\(\\eta\\) 1e-4 relative) exits with failure, and the browser then returns no profile.  At a large rate "
      + "constant the cause is the grid: the boundary layer is of thickness \\(1/\\phi_c\\), and the remedy the "
      + "engine names is more grid points, the criterion being \\(\\phi_c h\\), which the engine computes and "
      + "announces.",
  },
];

/** The problems at the foot of the chapter: optional, each testing a section and naming it. */
export const THIELE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "ratio-only", steps: [1],
    q: "Both the rate constant k and the effective diffusivity D_eff of a pellet are doubled.  How does the "
      + "concentration profile change?",
    options: [
      "The effectiveness factor doubles",
      "The Thiele modulus halves",
      "It is unchanged: the profile depends on the ratio k/D_eff, through the Thiele modulus",
      "The pellet moves into the diffusion-controlled regime",
    ],
    correct: 2,
    feedback: "The modulus depends on k divided by D_eff, so doubling both leaves it, and therefore the "
      + "profile, unchanged (Thiele modulus).",
  },
  {
    id: "tortuosity", steps: [2],
    q: "In a pellet with a large Thiele modulus the tortuosity of the pore network is raised from 2 to 7.  By "
      + "what factor does the effectiveness factor fall?",
    options: [
      "7/2 = 3.5",
      "The square root of 7/2, about 1.87",
      "It does not change, since tortuosity does not enter the modulus",
      "The square of 7/2",
    ],
    correct: 1,
    feedback: "D_eff goes as 1/tau, the modulus as the square root of tau, and at large modulus eta goes as "
      + "1/phi, so eta falls by the square root of 7/2 (Effective diffusivity).",
  },
  {
    id: "eta-meaning", steps: [4],
    q: "A pellet has an effectiveness factor of 0.19.  What does that mean?",
    options: [
      "81 % of the catalyst is idle",
      "The flask rate constant is 19 % too high everywhere in the bed",
      "19 % of the pellet's volume is inert, with no reaction at all",
      "The pellet delivers 19 % of the rate it would with surface concentration everywhere, and every part still "
        + "reacts, at a lower concentration",
    ],
    correct: 3,
    feedback: "Eta is a ratio of rates and not a fraction of mass.  At first order the interior is starved and "
      + "keeps reacting at a lower concentration (Effectiveness factor).",
  },
  {
    id: "which-lever", steps: [5],
    q: "A reaction is strongly diffusion controlled in its pellets.  The intrinsic activity of the catalyst is "
      + "doubled.  By what factor does the observed rate rise?",
    options: [
      "2, the full factor",
      "The square root of 2, about 1.41",
      "4, since the modulus enters squared",
      "1, nothing changes since the interior is already starved",
    ],
    correct: 1,
    feedback: "In the diffusion regime the observed rate goes as the square root of k times D_eff over "
      + "Lambda, so doubling k gives 1.41, while halving the pellet size gives the full factor of two "
      + "(Limiting regimes).",
  },
  {
    id: "circular-phi", steps: [6],
    q: "Why is the Weisz-Prater criterion used to judge internal diffusion limitation instead of the Thiele "
      + "modulus itself?",
    options: [
      "It needs no diffusivity at all",
      "The Thiele modulus contains the intrinsic k, the quantity under investigation; the criterion uses the "
        + "observed rate instead",
      "The Thiele modulus cannot be computed for a sphere",
      "It is always below 1 for a sphere",
    ],
    correct: 1,
    feedback: "The product eta times phi squared follows from the observed rate, the pellet size and the "
      + "surface concentration.  It still needs an estimate of D_eff, so it is a judgment and not a "
      + "measurement (Weisz modulus).",
  },
];
