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
  correlationSimplicityLesson -- the text of the handbook chapter "Dimensional
  analysis and the form of engineering correlations" (DEV.md 4c C119; handbook
  form, C535).

  The argument, approved 2026-10-20: the Buckingham Pi theorem only REDUCES the
  number of variables -- f = Phi(Re, eps/D) is still an arbitrary function --
  and the gain that matters, few variables AND a very simple equation that fits
  to a design tolerance, comes from elsewhere: asymptotic regimes in which a
  group drops out or enters as a power, the separation of scales in which fast
  effects follow slow ones, and the narrow range and generous tolerance of the
  correlation itself.  The examples are friction and Nusselt number only, on
  SYNTHETIC data: the engine's own correlations are the truth that is fitted,
  and the chapter says so.

  Every number the chapter shows is read from the witness's sweep CSVs
  (tutorials/props/hydraulics/moody02_correlation_sweeps), or computed in the
  chapter by a formula written in it, or a historical figure of the last
  section, each of which is given from a source in SIMPLICITY_SOURCES with how
  that source was read.  The primary sources are named by TITLE only; no table
  is copied from any of them.

  THE TRANSITION IS NOT A CURVE (DEV.md 4c C155, 2026-10-25): the sections on
  the blend of asymptotes and on the transition band present the band between
  the laminar and turbulent laws as a region of instability in which the regime
  is not determined by Re, and Churchill's blend as an interpolation that keeps
  a solver continuous, never as the physics of the transition.

  The engine's own statements are read in the files the "In the engine" notes
  name, and tests/correlationSimplicityLesson.test.ts holds each to the source
  text.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph of the chapter: its summary. */
export const SIMPLICITY_OPENING =
  "Dimensional analysis fixes the arguments of a correlation and leaves the function "
  + "unspecified: \\(n\\) variables of rank \\(r\\) reduce to \\(n-r\\) groups, and "
  + "\\(f=\\Phi(\\mathrm{Re},\\varepsilon/D)\\) is still an arbitrary function.  The simple "
  + "forms of engineering correlations arise elsewhere: from asymptotic regimes in which a "
  + "group drops out or enters as a power (\\(f=64/\\mathrm{Re}\\) in laminar flow, a "
  + "{@friction-factor|friction factor} independent of \\(\\mathrm{Re}\\) in a fully rough pipe), from the "
  + "separation of time scales in which a fast variable follows a slow one, and from the "
  + "narrow range and the generous tolerance over which a correlation is fitted.  The curves "
  + "below are the friction-factor correlations the engine evaluates for a pipe.  They stand "
  + "in for the data that a power law is fitted to: no measurement enters.";

export const SIMPLICITY_STEPS: readonly LessonStep[] = [
  // ---- Dimensional analysis ---------------------------------------------------
  {
    n: 1,
    title: "Number of dimensionless groups: the Pi theorem",
    defines: [
      { id: "pi-theorem", name: "Pi theorem", terms: ["Pi theorem", "Buckingham"] },
    ],
    body: "A problem depends on a list of variables: for the pressure drop in a "
      + "straight pipe, the pressure gradient, the density, the viscosity, the mean "
      + "velocity, the diameter and the wall roughness.  The dimensions of each are "
      + "written as a column of exponents of mass, length, time and temperature; the "
      + "table is the dimensional matrix, and its rank \\(r\\) is the number of "
      + "independent dimensions the variables carry.  The Pi theorem states that any "
      + "physically meaningful relation among \\(n\\) variables can be rewritten as a "
      + "relation among \\(n-r\\) dimensionless groups.  For the pipe, six variables "
      + "span three dimensions (temperature does not appear), so three groups remain.  "
      + "Adding the gravitational acceleration adds a group (a Froude number) that a "
      + "full horizontal pipe does not need; adding a temperature adds a dimension and "
      + "therefore no group.  The theorem is due to Buckingham (On physically similar "
      + "systems; illustrations of the use of dimensional equations).",
    formula: String.raw`N_\Pi = n - r`,
    where: [
      { sym: "N_\\Pi", means: "the number of independent dimensionless groups", unit: "-" },
      { sym: "n", means: "the number of variables chosen", unit: "-" },
      { sym: "r", means: "the rank of the dimensional matrix", unit: "-" },
      { sym: "F", means: "the relation among the variables, in any units", unit: "-" },
      { sym: "x_1", means: "the first of the n variables", unit: "its own" },
      { sym: "x_n", means: "the last of the n variables", unit: "its own" },
      { sym: "\\Phi", means: "the same relation, rewritten among the groups", unit: "-" },
      { sym: "\\Pi_1", means: "the first dimensionless group", unit: "-" },
      { sym: "\\Pi_{n-r}", means: "the last of the n - r groups", unit: "-" },
    ],
    derivation: [
      { step: "A relation among the variables holds whatever units are used.  A change "
          + "of the unit of each base dimension rescales every variable by a power of "
          + "the same factors, and the relation must keep its form:",
        eq: String.raw`F(x_1, \dots, x_n) = 0` },
      { step: "The units are chosen so that r core variables, whose columns are "
          + "independent, all equal one.  The other variables, expressed in these "
          + "units, are the dimensionless groups, and only they remain as arguments:",
        eq: String.raw`\Phi(\Pi_1, \dots, \Pi_{n-r}) = 0` },
    ],
    note: "The count is as good as the list.  A variable left out is not detected by "
      + "the method; a variable included that does not matter adds a group that the "
      + "data show to be irrelevant.",
  },
  {
    n: 2,
    title: "Dimensionless groups from the null space of the dimensional matrix",
    body: "A product of powers of the variables is dimensionless exactly when its "
      + "exponents, multiplied by the dimensional matrix, give zero in every row: the "
      + "exponent vectors of the groups are the null space of the matrix.  The matrix "
      + "method arranges this so that it can be done by hand (the arrangement is that "
      + "of Zlokarnik, Scale-up in Chemical Engineering): \\(r\\) variables, the core or "
      + "repeating variables, are put in the first columns, those columns are reduced "
      + "to the identity by row operations, and each remaining variable's group is read "
      + "off its own column of the reduced matrix.  Example 1 does this in exact "
      + "rational arithmetic, so an exponent is 2 and never 1.9999999999999998; the "
      + "denominators are cleared so that no group has a fractional power, and the "
      + "dimensions of every group are checked to sum to zero.  With density, velocity "
      + "and diameter as the core, the pipe gives the {@friction-factor|friction factor}'s group (without "
      + "its conventional 2), the inverse of the {@reynolds-number|Reynolds number} and the relative "
      + "roughness.  For convection in a pipe, the core of conductivity, density, "
      + "viscosity and diameter gives the Nusselt, Reynolds and Prandtl numbers.",
    formula: String.raw`A\,k = 0, \qquad \Pi = \prod_j x_j^{\,k_j}`,
    where: [
      { sym: "A", means: "the dimensional matrix: one row per base dimension "
        + "(M, L, T, Theta), one column per variable, holding exponents", unit: "-" },
      { sym: "k", means: "an exponent vector in the null space of A", unit: "-" },
      { sym: "\\Pi", means: "the dimensionless group that vector defines", unit: "-" },
      { sym: "x_j", means: "the j-th chosen variable", unit: "its own" },
      { sym: "k_j", means: "the exponent of the j-th variable in the group", unit: "-" },
    ],
    note: "In the engine: no unit operation evaluates a dimensional matrix.  The "
      + "groups that appear in the engine's correlations (Re, Pr, Nu, f) are computed "
      + "in src/thermo/Dimensionless.H (dimensionless::prandtl and the dimensionless numbers of each unit).",
  },
  {
    n: 3,
    title: "Non-uniqueness of the groups",
    body: "The null space is a space and not a list: any product of powers of groups "
      + "is again a group, and a different core reduces the same matrix to a different, "
      + "equally valid basis.  Viscosity, velocity and diameter as the core turn the "
      + "pressure-drop group into the friction factor times the Reynolds number, the "
      + "Poiseuille number, which is the constant 64 in laminar flow; density, "
      + "viscosity and diameter turn it into \\(f\\,\\mathrm{Re}^2\\), a group in which "
      + "the velocity has canceled, the natural group when the pressure drop is given "
      + "and the flow is the unknown.  The method does not prefer one basis; "
      + "convenience, tradition and the question being asked do.  Nor does it supply "
      + "the numbers that conventionally accompany a group: the 2 in the definition of "
      + "the Darcy friction factor is a convention that makes \\(f\\) a pressure drop per "
      + "dynamic head per diameter of pipe, and a group multiplied by a constant is "
      + "still a group.  For convection, exchanging viscosity for velocity in the core "
      + "gives the {@peclet-number|Peclet number} \\(\\mathrm{Re}\\,\\mathrm{Pr}\\) in place of Pr; "
      + "density, heat capacity, velocity and conductivity give the {@stanton-number|Stanton number} "
      + "\\(\\mathrm{Nu}/(\\mathrm{Re}\\,\\mathrm{Pr})\\) in place of Nu; and the core of "
      + "conductivity, viscosity, heat capacity and diameter is refused, because the "
      + "{@prandtl-number|Prandtl number} can be built from those four alone, so their columns are "
      + "dependent.",
    formula: String.raw`\Pi_1' = \Pi_1\,\Pi_2^{\,m}, \qquad f = \frac{(\Delta p/L)\,D}{\rho u^2/2}, \qquad \mathrm{Re} = \frac{\rho u D}{\mu}`,
    where: [
      { sym: "\\Pi_1", means: "a group of the basis (here the pressure-drop group)", unit: "-" },
      { sym: "\\Pi_2", means: "another group of the basis (here Re)", unit: "-" },
      { sym: "\\Pi_1'", means: "the replacement group, as valid as the one it replaces", unit: "-" },
      { sym: "m", means: "any exponent, positive or negative", unit: "-" },
      { sym: "f", means: "the Darcy friction factor", unit: "-" },
      { sym: "\\Delta p/L", means: "the pressure drop per unit length of pipe", unit: "Pa/m" },
      { sym: "\\Delta p", means: "the pressure drop over the length L", unit: "Pa" },
      { sym: "L", means: "the length of pipe", unit: "m" },
      { sym: "D", means: "the pipe diameter", unit: "m" },
      { sym: "\\rho", means: "the fluid density", unit: "kg/m3" },
      { sym: "u", means: "the mean velocity", unit: "m/s" },
      { sym: "\\mathrm{Re}", means: "the Reynolds number", unit: "-" },
      { sym: "\\mu", means: "the dynamic viscosity", unit: "Pa s" },
    ],
  },

  // ---- What Pi gives, and what it does not ---------------------------------------
  {
    n: 4,
    title: "Reduction in the number of variables",
    body: "Six variables have become three groups, and the friction factor is a "
      + "function of two.  The gain is that of an experimenter: with ten levels per "
      + "variable, the five independent dimensional inputs need ten to the fifth runs "
      + "to map, and the two groups need ten squared.  It is also why one Moody chart "
      + "serves water, oil and air in pipes of every size: two pipes at the same Re and "
      + "the same relative roughness have the same \\(f\\), which is what physical "
      + "similarity means.",
    formula: String.raw`f = \Phi\!\left(\mathrm{Re}, \frac{\varepsilon}{D}\right)`,
    where: [
      { sym: "\\Phi", means: "the function the groups are related by, unspecified by the theorem", unit: "-" },
      { sym: "\\varepsilon", means: "the wall roughness height", unit: "m" },
    ],
  },
  {
    n: 5,
    title: "The unspecified function",
    body: "The theorem states which arguments \\(\\Phi\\) has and nothing about "
      + "\\(\\Phi\\) itself.  The curve drawn in Example 2 beside the engine's "
      + "Colebrook curve is invented: the engine's friction factor multiplied by a "
      + "ripple of chosen amplitude and frequency.  It is exactly as admissible to "
      + "dimensional analysis as the real one, since it depends on Re and on "
      + "\\(\\varepsilon/D\\) and on nothing else.  So is a curve with a thousand "
      + "ripples per decade, or with an infinity of frequencies superposed.  Reducing "
      + "six variables to three groups could in principle have done nothing but move "
      + "an arbitrary function from one set of arguments to another.  That real "
      + "correlations are smooth, and over long stretches nearly straight on "
      + "logarithmic axes, is a fact about the physics and not about the dimensions; "
      + "the sections that follow trace its origin.",
    formula: String.raw`\Phi_\mathrm{w}(\mathrm{Re}) = \Phi(\mathrm{Re})\left[1 + a\,\sin\!\left(2\pi k\,\frac{\ln \mathrm{Re}}{\ln 10}\right)\right]`,
    where: [
      { sym: "\\Phi_\\mathrm{w}", means: "an invented friction law, the engine's curve with a ripple laid on it", unit: "-" },
      { sym: "a", means: "the ripple's relative amplitude, set with the control of Example 2", unit: "-" },
      { sym: "\\pi", means: "the number pi", unit: "-" },
      { sym: "k", means: "the ripple's frequency, in oscillations per decade of Re, set with the control of Example 2", unit: "1/decade" },
    ],
    note: "The curve under the ripple is Colebrook at the selected roughness, read "
      + "from the case's sweep; only the ripple is computed in the chapter.",
  },

  // ---- Asymptotic regimes and similarity ---------------------------------------------
  {
    n: 6,
    title: "Laminar flow: a group drops out, the other enters as a power",
    body: "Below Re of about 2300, a convention whose history is the last section, "
      + "the flow is laminar and the momentum equation can be solved exactly for a "
      + "straight pipe (the Hagen-Poiseuille profile).  The result is "
      + "the {@friction-factor|friction factor} \\(f=64/\\mathrm{Re}\\): the roughness has vanished from the problem, and the "
      + "Reynolds number enters as a single power, minus one.  On the logarithmic "
      + "plane this is a straight line of slope \\(-1\\), and the local slope in "
      + "Example 5 is \\(-1\\) to the last digit on every laminar point, because the "
      + "engine evaluates the exact law there.  The simplicity is the solution and is "
      + "not a fit.",
    formula: String.raw`f = \frac{64}{\mathrm{Re}}`,
    derivation: [
      { step: "Axial momentum balance in a fully developed laminar flow, with the "
          + "pressure gradient G constant over the cross-section:",
        eq: String.raw`0 = G + \frac{\mu}{s}\,\frac{\mathrm{d}}{\mathrm{d}s}\!\left(s\,\frac{\mathrm{d}u}{\mathrm{d}s}\right), \qquad G = -\frac{\mathrm{d}p}{\mathrm{d}z}` },
      { step: "Integrated twice, with a finite velocity on the axis and zero velocity "
          + "at the wall:",
        eq: String.raw`u(s) = \frac{G}{4\mu}\left(R_0^2 - s^2\right)` },
      { step: "The mean velocity is the integral over the cross-section divided by "
          + "its area, and the friction factor of the section on the non-uniqueness of the groups follows:",
        eq: String.raw`u_\mathrm{m} = \frac{G R_0^2}{8\mu}, \qquad f = \frac{G D}{\rho u_\mathrm{m}^2/2} = \frac{64}{\mathrm{Re}}` },
    ],
    where: [
      { sym: "G", means: "the axial pressure gradient, -dp/dz, constant over the cross-section", unit: "Pa/m" },
      { sym: "p", means: "the pressure", unit: "Pa" },
      { sym: "z", means: "the axial coordinate", unit: "m" },
      { sym: "s", means: "the radial coordinate", unit: "m" },
      { sym: "R_0", means: "the pipe radius, D/2", unit: "m" },
      { sym: "u_\\mathrm{m}", means: "the mean velocity over the cross-section (u in the section on the non-uniqueness of the groups)", unit: "m/s" },
    ],
    note: "In the engine: FrictionFactorCorrelation.cpp holds the laminar law once, "
      + "as the function laminar, and the three turbulent correlations that need it "
      + "below Re = 2300 delegate to it and flag the point as a substitution.",
  },
  {
    n: 7,
    title: "Fully rough flow: complete similarity in Re",
    body: "At high Re in a rough pipe the friction factor stops depending on Re and "
      + "depends on \\(\\varepsilon/D\\) alone: the curves of the Moody plane are flat, "
      + "and the local slope tends to zero (Example 4).  The {@viscous-sublayer|viscous sublayer} has "
      + "become thinner than the roughness elements, the drag is the form drag of "
      + "the roughness, and viscosity, the only place Re came from, no longer "
      + "matters.  In Barenblatt's terms (Scaling, Self-Similarity, and Intermediate "
      + "Asymptotics) the group has dropped out of the function: complete similarity.  "
      + "Colebrook's equation carries this limit inside it.  As Re grows the "
      + "\\(2.51/(\\mathrm{Re}\\sqrt{f})\\) term vanishes and what remains is the "
      + "closed form of the rough-wall law.",
    formula: String.raw`\frac{1}{\sqrt{f}} = -\frac{2}{\ln 10}\,\ln\!\left(\frac{\varepsilon/D}{3.7} + \frac{2.51}{\mathrm{Re}\sqrt{f}}\right) \;\longrightarrow\; -\frac{2}{\ln 10}\,\ln\frac{\varepsilon/D}{3.7}`,
    where: [
      { sym: "\\varepsilon/D", means: "the relative roughness", unit: "-" },
    ],
    note: "In the engine: the Colebrook correlation of FrictionFactorCorrelation.cpp "
      + "iterates the implicit equation from the Haaland value as seed, to a change "
      + "of 1e-10 in 1/sqrt(f).  Its verification anchor is the closed form above at "
      + "eps/D = 0.01 and Re = 1e8, which checks the iteration against the limit it "
      + "must reach.",
  },
  {
    n: 8,
    title: "Smooth turbulent flow: incomplete similarity",
    body: "In a smooth pipe the roughness has dropped out but Re has not, and "
      + "\\(f\\) is not a pure power of Re either.  Blasius' "
      + "\\(f=0.316\\,\\mathrm{Re}^{-1/4}\\) describes it from about 4000 to 1e5, and "
      + "the local slope of Colebrook's smooth curve in Example 5 shows why it stops "
      + "there: the slope is close to \\(-1/4\\) near Re = 1e4 and drifts steadily "
      + "toward zero as Re grows.  A group whose influence neither vanishes nor "
      + "settles on one fixed power is what Barenblatt calls incomplete similarity: "
      + "over a limited range the curve can be written as a power law, but the "
      + "exponent is not fixed by dimensional analysis and differs on the next range.  "
      + "The local slopes, roughness by roughness, are \\(-1\\) in laminar flow, a "
      + "drifting value on the smooth curve and a value falling to zero on every rough "
      + "curve as it goes flat.",
    formula: String.raw`n_\mathrm{loc} = \frac{\mathrm{d}\ln f}{\mathrm{d}\ln \mathrm{Re}}`,
    where: [
      { sym: "n_\\mathrm{loc}", means: "the local logarithmic slope: the exponent "
        + "a power law would need to match the curve at that point", unit: "-" },
    ],
    note: "The slope is a central difference on the engine's grid of 20 points per "
      + "decade, taken only between points of the same regime: across Re = 2300 the "
      + "correlation switches law, and a difference across the switch would measure "
      + "the switch.  In the engine: the Blasius law is in FrictionFactorCorrelation.cpp "
      + "and flags every point with a relative roughness above 1e-6, because it "
      + "carries no roughness term.",
  },

  // ---- Master and slave ----------------------------------------------------------------
  {
    n: 9,
    title: "Two time scales: the slaving principle",
    body: "Haken's two-variable model introduces the slaving principle (Synergetics), "
      + "here with unit coupling coefficients.  The variable \\(x\\) grows slowly at the "
      + "rate \\(\\varepsilon\\); the variable \\(y\\) is damped quickly at the rate "
      + "\\(\\gamma\\) and is driven by \\(x\\).  When \\(\\gamma\\) is much larger than "
      + "\\(\\varepsilon\\), \\(y\\) relaxes long before \\(x\\) has changed, so at every "
      + "moment \\(y\\) takes the value its own equation gives for the current \\(x\\): "
      + "it is slaved to \\(x\\).  Setting \\(\\mathrm{d}y/\\mathrm{d}t\\) to zero gives "
      + "\\(y\\) as a function of \\(x\\), and substituting it leaves one equation in "
      + "the master variable alone.  Two variables become one, not by dimensional "
      + "analysis but by the separation of their time scales.  The reduced equation is "
      + "a Bernoulli equation with a closed form, which Example 6 draws beside the "
      + "full system integrated numerically.",
    formula: String.raw`\frac{\mathrm{d}x}{\mathrm{d}t} = \varepsilon x - x y, \qquad \frac{\mathrm{d}y}{\mathrm{d}t} = -\gamma y + x^2`,
    where: [
      { sym: "x", means: "the master variable: slow, unstable at the origin", unit: "-" },
      { sym: "\\varepsilon", means: "the growth rate of the master (in this section, not the "
        + "wall roughness)", unit: "1/time" },
      { sym: "y", means: "the slave variable: fast, damped", unit: "-" },
      { sym: "t", means: "time, in units of 1/eps", unit: "-" },
      { sym: "\\gamma", means: "the damping rate of the slave", unit: "1/time" },
    ],
    derivation: [
      { step: "The slave relaxes on the time scale 1/gamma; if gamma >> eps it "
          + "follows x, so its time derivative is negligible:",
        eq: String.raw`\frac{\mathrm{d}y}{\mathrm{d}t} \approx 0 \;\Rightarrow\; y \approx \frac{x^2}{\gamma}` },
      { step: "Substitution into the master equation:",
        eq: String.raw`\frac{\mathrm{d}x}{\mathrm{d}t} = \varepsilon x - \frac{x^3}{\gamma}` },
      { step: "Both systems share the fixed point: dx/dt = 0 with x nonzero "
          + "gives y = eps, and dy/dt = 0 then gives x squared = eps gamma:",
        eq: String.raw`x^* = \sqrt{\varepsilon\gamma}, \qquad y^* = \varepsilon` },
      { step: "The reduced equation is linear in x squared, and its solution is:",
        eq: String.raw`x(t)^2 = \frac{\varepsilon\gamma\,x_0^2\,\exp(2\varepsilon t)}{\varepsilon\gamma + x_0^2\left[\exp(2\varepsilon t) - 1\right]}` },
    ],
    note: "Both equations of the full system are integrated by classical fourth-order "
      + "Runge-Kutta in the chapter, with a step that resolves 1/gamma; the reduced "
      + "curve is the closed form above, evaluated.  The engine computes nothing of "
      + "this section; the unit operations of the engine that rely on the same "
      + "reduction, such as the quasi-steady module, are described in the chapter on "
      + "fast and slow processes.",
  },
  {
    n: 10,
    title: "Loss of scale separation",
    body: "Linearization of the full system about its fixed point gives the two rates "
      + "of return as the roots of a quadratic.  When \\(\\gamma\\) is much larger than "
      + "\\(\\varepsilon\\) one root is close to \\(-2\\varepsilon\\), the master's own "
      + "rate, which is exactly what the reduced equation gives (its slope at "
      + "\\(x^*\\) is \\(\\varepsilon-3\\varepsilon\\)); the other is close to "
      + "\\(-\\gamma\\), the slave's, which the reduction discards.  At small "
      + "\\(\\gamma/\\varepsilon\\) the error of the reduced trajectory grows, and below "
      + "\\(\\gamma=8\\varepsilon\\) the roots are complex and the full system "
      + "overshoots and oscillates on its way to \\(x^*\\), a motion that a single "
      + "first-order equation cannot make.  The reduction is not exact; its accuracy "
      + "is proportional to the separation of scales.",
    formula: String.raw`\lambda^2 + \gamma\,\lambda + 2\varepsilon\gamma = 0 \;\Rightarrow\; \lambda_{1,2} = \frac{-\gamma \pm \sqrt{\gamma^2 - 8\varepsilon\gamma}}{2} \approx -2\varepsilon,\; -\gamma \quad (\gamma \gg \varepsilon)`,
    where: [
      { sym: "\\lambda", means: "a rate of return to the fixed point (an eigenvalue of the linearized system)", unit: "1/time" },
      { sym: "\\lambda_{1,2}", means: "the two eigenvalues", unit: "1/time" },
    ],
  },
  {
    n: 11,
    title: "The boundary layer slaved to the outer flow",
    body: "Prandtl's {@boundary-layer|boundary layer} (On fluid motion with very small friction) is the "
      + "same idea in a flow.  Along a flat plate at zero pressure gradient the thin "
      + "layer next to the wall has no freedom of its own: its thickness and profile "
      + "are set, point by point, by the slow outer flow.  Balancing inertia against "
      + "viscosity across the layer gives its thickness; balancing convection against "
      + "conduction in the thinner thermal layer inside it, for Prandtl numbers of "
      + "order one and above, gives \\(\\mathrm{Pr}^{1/3}\\); and the {@nusselt-number|Nusselt number} is "
      + "the length over the thermal-layer thickness.  The exponent 1/2 is exact.  The "
      + "1/3 is the exponent of the large-Pr limit, the regime this scaling argument "
      + "describes; at Pr of order one the similarity solution of the layer equations "
      + "has no exact power in Pr, and \\(0.332\\,\\mathrm{Pr}^{1/3}\\) is the classical "
      + "fit to it, exact at Pr = 1, where 0.332 is the wall-shear constant of the "
      + "{@velocity-profile|velocity profile}, and 2 % low in the large-Pr limit, whose coefficient is "
      + "0.339 (Blasius, Boundary layers in fluids with little friction; Pohlhausen, "
      + "Heat exchange between solid bodies and fluids with small friction and small "
      + "heat conduction).  The relation holds for the laminar, external, flat-plate "
      + "regime with uniform wall temperature, Pr above about 0.6, below transition.  "
      + "The turbulent pipe differs: Dittus and Boelter's "
      + "\\(\\mathrm{Nu}=0.023\\,\\mathrm{Re}^{0.8}\\mathrm{Pr}^{0.4}\\) is a fitted law.  "
      + "Turbulence spreads energy over a continuum of scales with no clean gap "
      + "between master and slave, so no such argument fixes 0.8, and the section on "
      + "the power-law fit shows that 0.8 is itself only a local slope.",
    formula: String.raw`\mathrm{Nu}_x = \frac{h x}{k} = 0.332\,\mathrm{Re}_x^{1/2}\,\mathrm{Pr}^{1/3} \qquad\text{vs}\qquad \mathrm{Nu} = 0.023\,\mathrm{Re}^{0.8}\,\mathrm{Pr}^{0.4}`,
    where: [
      { sym: "\\mathrm{Nu}_x", means: "the local Nusselt number at distance x from the leading edge", unit: "-" },
      { sym: "x", means: "here, the distance from the plate's leading edge", unit: "m" },
      { sym: "h", means: "the local film heat-transfer coefficient", unit: "W/(m2 K)" },
      { sym: "k", means: "the fluid thermal conductivity", unit: "W/(m K)" },
      { sym: "\\mathrm{Re}_x", means: "the Reynolds number on the distance from the leading edge, U x/nu", unit: "-" },
      { sym: "\\mathrm{Pr}", means: "the Prandtl number, c_p mu/k", unit: "-" },
      { sym: "\\mathrm{Nu}", means: "the Nusselt number of a pipe, h D/k", unit: "-" },
      { sym: "U", means: "the outer-flow velocity", unit: "m/s" },
      { sym: "\\nu", means: "the {@kinematic-viscosity|kinematic viscosity}, mu/rho", unit: "m2/s" },
      { sym: "\\delta", means: "the velocity boundary-layer thickness", unit: "m" },
      { sym: "\\delta_T", means: "the thermal boundary-layer thickness", unit: "m" },
      { sym: "\\alpha", means: "the {@thermal-diffusivity|thermal diffusivity}, k/(rho c_p)", unit: "m2/s" },
    ],
    derivation: [
      { step: "Inertia against viscosity across a layer of thickness delta:",
        eq: String.raw`\frac{U^2}{x} \sim \nu\,\frac{U}{\delta^2} \;\Rightarrow\; \frac{\delta}{x} \sim \mathrm{Re}_x^{-1/2}` },
      { step: "For Pr of order one or more the thermal layer lies inside the "
          + "velocity layer, where the velocity is about U delta_T/delta; "
          + "convection against conduction there:",
        eq: String.raw`\frac{U\,\delta_T/\delta}{x} \sim \frac{\alpha}{\delta_T^2} \;\Rightarrow\; \left(\frac{\delta_T}{\delta}\right)^3 \sim \frac{\alpha}{\nu}\,\frac{\nu x}{U\delta^2} \sim \mathrm{Pr}^{-1}` },
      { step: "The wall {@flux|flux} is k Delta T/delta_T, so:",
        eq: String.raw`\mathrm{Nu}_x \sim \frac{x}{\delta_T} \sim \mathrm{Re}_x^{1/2}\,\mathrm{Pr}^{1/3}` },
    ],
    note: "In the engine: the tube-side Nusselt correlations are DittusBoelter.H "
      + "and Gnielinski.H under src/unitOperations/heatTransfer/htc.  The engine "
      + "carries no flat-plate correlation, so the laminar law of this section is a "
      + "formula with its scaling derivation; Example 7 evaluates it as arithmetic.",
  },

  // ---- Correlations in practice ------------------------------------------------------------
  {
    n: 12,
    title: "Power-law fit over one decade",
    body: "A straight line fitted to \\(\\ln y\\) against \\(\\ln \\mathrm{Re}\\) over one "
      + "decade of the engine's own curve, Colebrook for a smooth pipe or Gnielinski's "
      + "Nusselt number, fits to about one percent from Re = 1e4 upward, and better "
      + "higher up; the fit is worse, several percent for Gnielinski, in the decade "
      + "just above the transition, where the local slope still changes fast.  The "
      + "exponent drifts from decade to decade (Example 8).  A smooth function whose "
      + "local slope changes slowly is, over a short enough range, a power law "
      + "whatever its physics; the error grows with the square of the range and with "
      + "the rate at which the slope drifts.  With the tolerance a design accepts, "
      + "plus or minus 20 to 30 percent being ordinary for a heat-transfer "
      + "coefficient, one power law covers several decades.  Part of a correlation's "
      + "simplicity is the narrowness of the range it was fitted over and the width of "
      + "the tolerance it is used with, and an honest correlation states both.",
    formula: String.raw`y \approx C\,\mathrm{Re}^{m}, \qquad \frac{\left|\Delta y\right|}{y} \approx \frac{1}{2}\left|\frac{\mathrm{d}n_\mathrm{loc}}{\mathrm{d}\ln \mathrm{Re}}\right|\left(\Delta \ln \mathrm{Re}\right)^2`,
    where: [
      { sym: "y", means: "the quantity correlated (f or Nu): here the engine's curve", unit: "-" },
      { sym: "C", means: "the fitted coefficient", unit: "-" },
      { sym: "m", means: "the fitted exponent", unit: "-" },
      { sym: "\\Delta y", means: "the error of the power law at a distance Delta ln Re from the point it is tangent to", unit: "-" },
      { sym: "\\Delta \\ln \\mathrm{Re}", means: "that distance, in natural-log units (one decade is ln 10, about 2.3)", unit: "-" },
    ],
    derivation: [
      { step: "Expansion of ln y about a point ln Re_0 in a Taylor series; the first "
          + "two terms are a power law with exponent n_loc:",
        eq: String.raw`\ln y = \ln y_0 + n_\mathrm{loc}\,\Delta \ln \mathrm{Re} + \frac{1}{2}\,\frac{\mathrm{d}n_\mathrm{loc}}{\mathrm{d}\ln \mathrm{Re}}\left(\Delta \ln \mathrm{Re}\right)^2 + \dots` },
      { step: "The third term is the power law's error, in logarithmic units, "
          + "which for small values is the relative error." },
    ],
    note: "The fit is ordinary least squares on (ln Re, ln y) over the 21 grid points of "
      + "the decade, which starts on a grid point and ends ten times further on, "
      + "computed in the chapter and only on points inside the correlation's own "
      + "window.  The curve fitted is the engine's, read from the case's sweep.",
  },
  {
    n: 13,
    title: "Blending the asymptotes: Churchill and Usagi",
    body: "If the simple laws live in the asymptotic regimes, one expression that runs "
      + "from one to the other can be built by joining them.  Churchill and Usagi "
      + "(A general expression for the correlation of rates of transfer and other "
      + "phenomena) proposed one form for the join: each asymptote is raised to a "
      + "power \\(n\\), the powers are added, and the \\(n\\)-th root is taken.  The "
      + "larger asymptote prevails far from the crossover, both count near it, and "
      + "the exponent \\(n\\) sets how sharp the corner is.  The join is an "
      + "interpolation.  It makes the answer continuous in Re, which a solver needs "
      + "when the Reynolds number of a line moves from one iteration to the next, and "
      + "it says nothing about the physics between the asymptotes; the next section "
      + "is about why no single curve exists there for it to describe.  The engine's "
      + "Churchill friction factor is this form with \\(n=12\\), joining the laminar "
      + "law to a turbulent branch, and the turbulent branch is itself a blend, with "
      + "exponent 16 on \\(\\sqrt{8/f}\\), of a turbulent term and a second term that "
      + "only shapes the join.  The case publishes both pieces, and Example 9 "
      + "recomputes the blend from them: at \\(n=12\\) it reproduces the engine's "
      + "\\(f\\) to round-off, which checks the reading of the equation.  Every "
      + "exponent \\(n\\) gives a smooth curve in the band, and nothing in the physics "
      + "prefers one of them.",
    formula: String.raw`y = \left(y_1^{\,n} + y_2^{\,n}\right)^{1/n}, \qquad f = \left[\left(\frac{64}{\mathrm{Re}}\right)^{12} + f_\mathrm{t}^{\,12}\right]^{1/12}, \qquad \sqrt{\frac{8}{f_\mathrm{t}}} = \left(a^{16} + b^{16}\right)^{1/16}`,
    where: [
      { sym: "y_1", means: "one asymptote (here the laminar law)", unit: "-" },
      { sym: "y_2", means: "the other asymptote (here the turbulent branch)", unit: "-" },
      { sym: "f_\\mathrm{t}", means: "Churchill's turbulent branch, 8 (A+B)^(-1/8) in the engine's own symbols", unit: "-" },
      { sym: "a", means: "the turbulent term, -2.457 ln[(7/Re)^0.9 + 0.27 eps/D]; the engine's A is a^16 "
        + "(in this section, not the ripple amplitude)", unit: "-" },
      { sym: "b", means: "the term that shapes the join, 37530/Re; the engine's source calls it "
        + "the transition term, and it is a fitted shape and not a model of the transition; "
        + "the engine's B is b^16", unit: "-" },
      { sym: "n", means: "the blending exponent: large n, a sharp corner", unit: "-" },
    ],
    derivation: [
      { step: "At the crossover of the two asymptotes, y_1 = y_2, the blend exceeds "
          + "each by a factor that depends on n alone:",
        eq: String.raw`y\Big|_{y_1 = y_2} = \left(2\,y_1^{\,n}\right)^{1/n} = 2^{1/n}\,y_1` },
      { step: "For n = 12 the factor is 2 to the power 1/12, a deviation of 5.9 % at "
          + "the corner; for n = 1 it is 2, a deviation of 100 %.  Far from the "
          + "crossover the blend tends to the larger asymptote." },
    ],
    note: "In the engine: FrictionFactorCorrelation.cpp computes A and B in one "
      + "function (churchillAB) used both by the Churchill f and by the published "
      + "asymptotes, so that the two cannot drift apart; the turbulent branch is "
      + "8 (A+B)^(-1/8), and the Churchill f is 8 [(8/Re)^12 + (A+B)^(-3/2)]^(1/12).",
  },
  {
    n: 14,
    title: "The transition band: a region of instability",
    body: "Between Re of about 2300 and 4000, the band the engine names, neither "
      + "asymptote holds, and what is missing is not a better correlation.  Laminar "
      + "flow in a straight pipe is, as far as is known, linearly stable at every Re: "
      + "a small enough disturbance dies away.  Above a Reynolds number of about 2000 "
      + "a large enough disturbance makes the flow turbulent instead, so whether a "
      + "given pipe runs laminar or turbulent depends on the disturbances it meets "
      + "(how the fluid entered, how still the supply is, vibration reaching the line, "
      + "the imperfections of the wall) and is not determined by Re alone.  What "
      + "appears is intermittent: turbulent puffs traveling through laminar flow, "
      + "each of which may decay or split.  The state reached depends on the path, a "
      + "hysteresis: a flow brought up gently from rest can stay laminar far above the "
      + "Re at which an already turbulent flow, slowed down, becomes laminar again.  "
      + "In the transition band there is therefore no unique, universal friction "
      + "factor determined by Re alone.  At one Re the same pipe can carry laminar "
      + "flow at 64/Re, turbulent flow at roughly twice that, or a mixture of the two "
      + "that changes in time; no correlation predicts f there, because there is no "
      + "single f to predict.  The correlations show it by disagreeing: below 2300 "
      + "three of them substitute the laminar law; between the two limits Colebrook "
      + "and Haaland are evaluated outside the band they were fitted to and the "
      + "engine flags their points (Blasius's are not flagged there, although the "
      + "window it declares starts at 4000, and Example 10 shows the flag exactly as "
      + "the engine publishes it); and Churchill's blend draws one smooth line through "
      + "the band.  That line is an interpolation that keeps a solver continuous, not "
      + "a prediction, and a pipe that the engine finds in the band says so in the "
      + "run's caveat block.  The Nusselt correlations behave alike: Dittus-Boelter "
      + "below 1e4 is outside its window, and there its gap to Gnielinski opens "
      + "fastest, from a few percent near Re = 1e4 to tens of percent at 2000, in "
      + "less than a decade.  At high Re they part again, more slowly, when Pr is "
      + "well above one: at Pr = 7 Gnielinski's exponent there is about 0.87 to 0.89, "
      + "not 0.8, and its Pr dependence is not a power 0.4, so a law fixed at "
      + "\\(\\mathrm{Re}^{0.8}\\mathrm{Pr}^{0.4}\\) falls steadily behind it, by 20 % at "
      + "Re = 1e5 and 72 % at 1e7, as the spread in Example 10 reads it against the "
      + "smaller correlation; at Pr = 0.7 the two stay within about 12 % of each "
      + "other.  A design in the transition band is moved out of it by changing the "
      + "diameter or the flow until the line is clearly laminar or clearly turbulent.",
    formula: String.raw`s = \frac{y_\mathrm{max} - y_\mathrm{min}}{y_\mathrm{min}}`,
    where: [
      { sym: "s", means: "the spread of the correlations at one Re", unit: "-" },
      { sym: "y_\\mathrm{max}", means: "the largest of the correlations' answers there", unit: "-" },
      { sym: "y_\\mathrm{min}", means: "the smallest", unit: "-" },
    ],
    note: "The spread measures how much the correlations disagree, not how uncertain "
      + "the friction factor is.  In the band the uncertainty is the regime itself, "
      + "which no spread of correlations can show.  In the engine: the band limits "
      + "2300 and 4000 are pipeLaminarBelowRe and pipeTurbulentAboveRe in FrictionFactorCorrelation.H, and "
      + "Pipe.cpp announces a pipe in the band once, as a validity caveat.",
  },
  {
    n: 15,
    title: "Critical Reynolds numbers: Reynolds' experiments and later measurements",
    body: "Reynolds' 1883 paper (An experimental investigation of the circumstances "
      + "which determine whether the motion of water shall be direct or sinuous, and "
      + "of the law of resistance in parallel channels) found the transition twice.  "
      + "Water from a large tank, with a filament of dye, was drawn into glass tubes "
      + "through a bell-mouth, the tank being kept as still and as uniform in "
      + "temperature as possible.  The steady motion held up to a critical velocity "
      + "and then broke down suddenly, the eddies first appearing as intermittent "
      + "flashes, the puffs of the previous section.  With the greatest care the "
      + "breakdown was postponed to a Reynolds number of about 13 000; a considerable "
      + "disturbance in the tank brought it much earlier, and a coil of wire placed in "
      + "the tube brought eddies in at less than half the previous critical velocity.  "
      + "Reynolds read this as a flow unstable to a disturbance of a certain size and "
      + "stable to smaller ones.  By a second method, with water admitted already "
      + "disturbed and the law of resistance measured far down the tube, he found a "
      + "second critical velocity, below which existing eddies die out, lower in the "
      + "ratio 43.7 to 278: a Reynolds number close to 2000.  One critical value for "
      + "steady motion turning into eddies and one for eddies turning back into steady "
      + "motion is the hysteresis of the previous section, measured in 1883.  The upper "
      + "value is not a property of water.  His apparatus survives at the University "
      + "of Manchester, and when N. H. Johannesen and C. Lowe used it about a century "
      + "later to photograph the experiment, the caption printed with their "
      + "photographs by Van Dyke (An Album of Fluid Motion) reports a critical number "
      + "lower than Reynolds' 13 000 and attributes it to modern traffic in the "
      + "streets of Manchester; it states no value.  The lower value is the physics.  "
      + "Following turbulent puffs for very long times, Avila and co-authors (The "
      + "onset of turbulence in pipe flow) found that puff decay and puff splitting "
      + "balance near Re = 2040, and Mukund and Hof (The {@critical-point|critical point} of the "
      + "transition to turbulence in pipe flow) that at 2020 every flow they followed "
      + "eventually returned to laminar while at 2060 and above turbulence persisted.  "
      + "The 2300 of the textbooks, and of the engine's band, is a convention and not "
      + "that critical point; among the earlier proposals Mukund and Hof list "
      + "Schiller's, who in 1921 reported a discontinuous change in the friction "
      + "factor at 2320 and took it as the critical point.",
    note: "Every figure in this section is taken from a source in the list at its "
      + "end, read as that list says; the chapter computes none of them.  Example 11 "
      + "sets the figures beside the engine's band.",
  },
];

/** A critical or limiting Reynolds number, with who reported it and the source's id. */
export interface CriticalRe { value: number; what: string; who: string; source: string }

/** The figures of the last section, in the order of the text.  The first is the
 *  engine's own band edge, the others are historical; each historical value is
 *  given by the source that SIMPLICITY_SOURCES says how it was read. */
export const CRITICAL_RE: readonly CriticalRe[] = [
  { value: 13000, what: "breakdown of steady motion, with the greatest care",
    who: "Reynolds 1883, as Mukund and Hof state it", source: "mukund-hof-2018" },
  { value: 2000, what: "eddies introduced into the tube die out below this",
    who: "Reynolds 1883, as Mukund and Hof state it", source: "mukund-hof-2018" },
  { value: 2040, what: "puff decay and puff splitting balance",
    who: "Avila and co-authors, as Mukund and Hof report it", source: "mukund-hof-2018" },
  { value: 2020, what: "every flow followed returned to laminar",
    who: "Mukund and Hof 2018", source: "mukund-hof-2018" },
  { value: 2060, what: "turbulence persisted from this value upward",
    who: "Mukund and Hof 2018", source: "mukund-hof-2018" },
  { value: 2320, what: "discontinuous change of the friction factor, taken as critical",
    who: "Schiller 1921, as Mukund and Hof list it", source: "mukund-hof-2018" },
];

/** The sources of the last section, each with how it was reached.  A
 *  historical figure is given only from a source that was READ, and what was
 *  not read is said. */
export interface SimplicitySource { id: string; cite: string; used: string }

export const SIMPLICITY_SOURCES_HEADING = "Sources of the critical Reynolds numbers, and how each was read";

export const SIMPLICITY_SOURCES: readonly SimplicitySource[] = [
  { id: "reynolds-1883",
    cite: "O. Reynolds, An experimental investigation of the circumstances "
      + "which determine whether the motion of water shall be direct or "
      + "sinuous, and of the law of resistance in parallel channels, "
      + "Philosophical Transactions of the Royal Society of London 174 (1883) "
      + "935-982",
    used: "read in full, from a scan of the journal pages: the stillness and "
      + "uniform temperature of the tank, the sudden breakdown, the "
      + "intermittent flashes, the coil of wire bringing eddies in at less "
      + "than half the critical velocity, the two critical values and their "
      + "ratio of 43.7 to 278 (articles 16, 23 and 24).  Reynolds states his "
      + "critical velocities as formulas in meters and degrees centigrade, "
      + "not as Reynolds numbers; the two numbers the section gives, about "
      + "13 000 and close to 2000, are as the next source states them." },
  { id: "mukund-hof-2018",
    cite: "V. Mukund and B. Hof, The critical point of the transition to "
      + "turbulence in pipe flow, Journal of Fluid Mechanics 839 (2018) 76-94 "
      + "(preprint arXiv:1709.06372)",
    used: "read, in the preprint: Reynolds' transition postponed from about "
      + "2000 to about 13 000 depending on the care with which the pipe was "
      + "set up, and his real critical value close to 2000; the linear "
      + "stability of laminar pipe flow and the dependence of the natural "
      + "transition point on finite disturbances; puffs; Schiller's "
      + "friction-factor discontinuity at 2320, reported in 1921; the balance "
      + "point 2040 attributed to Avila and co-authors; and their own result, "
      + "every flow eventually laminar at 2020 and sustained turbulence at "
      + "2060 and above." },
  { id: "avila-2011",
    cite: "K. Avila, D. Moxey, A. de Lozar, M. Avila, D. Barkley and B. Hof, "
      + "The onset of turbulence in pipe flow, Science 333 (2011) 192-196",
    used: "the abstract was read: turbulence that is transient at low Re "
      + "becomes sustained at a distinct critical point, decided by the "
      + "spatial proliferation of chaotic domains.  The full text was not "
      + "read; the value 2040 and the balance of decay and splitting are "
      + "given as Mukund and Hof report them." },
  { id: "van-dyke-1982",
    cite: "M. Van Dyke, An Album of Fluid Motion, Parabolic Press (1982): the "
      + "photographs by N. H. Johannesen and C. Lowe of Reynolds' dye "
      + "experiment repeated with his original apparatus",
    used: "the caption was read through an online reproduction, not in the "
      + "printed book.  It says the apparatus survives at the University of "
      + "Manchester, that it was used about a century after Reynolds, and "
      + "that modern traffic in the streets of Manchester made the critical "
      + "number lower than the 13 000 Reynolds found.  It gives neither the "
      + "lower value nor the year, and the section does not supply them." },
];

export const SIMPLICITY_LIMITS: readonly LessonLimit[] = [
  {
    id: "synthetic",
    title: "Source of the curves",
    body: "Every curve is a correlation that the engine evaluates, used as the "
      + "truth a power law is fitted to.  The exercise shows how simple a curve "
      + "looks over a narrow range.  It states nothing about how well any "
      + "correlation matches a laboratory, which needs measured data.",
  },
  {
    id: "variables",
    title: "The list of variables",
    body: "The method finds the groups of the variables it is given.  A "
      + "variable the problem depends on and the list omits is not detected, "
      + "and two variables with the same dimensions (a diameter and a "
      + "roughness) are told apart only by the person who chose them.",
  },
  {
    id: "toy",
    title: "Haken's model",
    body: "A two-variable caricature, it shows the mechanism of slaving with "
      + "nothing else in the way.  A turbulent flow has no clean gap between a "
      + "few slow modes and many fast ones, which is why its exponents are "
      + "fitted and drift.",
  },
  {
    id: "flatplate",
    title: "The flat-plate law",
    body: "The engine carries only internal-flow correlations, so the laminar "
      + "flat-plate Nusselt number is a formula with its derivation by scaling, "
      + "evaluated as arithmetic in Example 7.",
  },
  {
    id: "scope",
    title: "Fully developed, constant-property pipe flow",
    body: "The sweeps are the correlations as functions of Re and Pr (and "
      + "eps/D).  Entrance lengths, the wall-to-bulk viscosity correction "
      + "and non-circular ducts lie outside them.  Kern's correlation in the "
      + "Nusselt sweep is a shell-side law whose Reynolds number is built on "
      + "the crossflow velocity and the equivalent diameter; it is "
      + "left out of the figures.",
  },
  {
    id: "provenance",
    title: "Provenance of the textbook relations",
    body: "The relations of the chapter are stated as the engine's "
      + "sources print them; the derivations of Hagen-Poiseuille and of the "
      + "boundary-layer scaling are the standard ones, with no book chapter or "
      + "equation number cited, since none was consulted for this chapter.",
  },
];

/** The problems at the foot of the chapter.  Each of the quantitative ones carries
 *  its working in the feedback. */
export const SIMPLICITY_QUIZ: readonly QuizQuestion[] = [
  {
    id: "pi-count", steps: [1, 2],
    q: "Forced convection in a pipe depends on seven variables: the film coefficient, "
      + "the conductivity, the density, the viscosity, the heat capacity, the "
      + "velocity and the diameter.  The dimensional matrix has rank four.  How many "
      + "independent dimensionless groups describe the problem?",
    options: [
      "Seven: every variable brings a group",
      "Four: one group per independent dimension",
      "Three: n - r, which are Nu, Re and Pr in the usual basis",
    ],
    correct: 2,
    feedback: "The count is n - r = 7 - 4 = 3 (section Number of dimensionless groups).  "
      + "The groups of the core of conductivity, density, viscosity and diameter are "
      + "the Nusselt, Reynolds and Prandtl numbers.  A temperature added to the list "
      + "adds a dimension and a variable, and no group.",
  },
  {
    id: "shape-of-phi", steps: [4, 5],
    q: "Dimensional analysis has shown that the friction factor depends only "
      + "on Re and ε/D.  What does it state about the shape of that function?",
    options: [
      "That it is a power law in Re",
      "That it is smooth, though not necessarily a power law",
      "Nothing: a curve with any number of ripples is just as admissible",
      "That it falls monotonically with Re",
    ],
    correct: 2,
    feedback: "The theorem fixes the arguments and says nothing about the "
      + "function: the rippled curve of Example 2 depends on Re and ε/D and on "
      + "nothing else, and passes every dimensional test.  That real "
      + "correlations are smooth and nearly straight on log axes is a fact "
      + "about the physics, traced in the sections that follow.",
  },
  {
    id: "which-exponent", steps: [6, 7, 8],
    q: "In a straight pipe of fixed diameter and fluid, the mean velocity is "
      + "doubled.  By what factor does the pressure drop per unit length rise in "
      + "laminar flow (f = 64/Re), in smooth turbulent flow described by Blasius' "
      + "f = 0.316 Re^(-1/4), and in fully rough flow (f independent of Re)?",
    options: [
      "2, 3.36, 4",
      "2, 2, 4",
      "2, 4, 4",
    ],
    correct: 0,
    feedback: "The gradient is f ρ u²/(2D).  Laminar: f is proportional to 1/u, so the "
      + "gradient to u, a factor 2.  Blasius: f is proportional to u^(-1/4), so the "
      + "gradient to u^1.75, a factor 2^1.75 = 3.36.  Fully rough: f constant, the "
      + "gradient to u², a factor 4.  The exponent 1 is the solution of the "
      + "momentum equation; 1.75 holds only over a range, since the local slope of "
      + "the smooth curve drifts (incomplete similarity).",
    origins: ["engine"],
  },
  {
    id: "laminar-gradient", steps: [3, 6],
    q: "Water (density 1000 kg/m³, viscosity 1.0 mPa·s) flows in a pipe of diameter "
      + "20 mm at Re = 1000.  What is the pressure drop per unit length?",
    options: [
      "0.4 Pa/m",
      "4.0 Pa/m",
      "40 Pa/m",
      "4.0 kPa/m",
    ],
    correct: 1,
    feedback: "u = Re μ/(ρ D) = 1000 × 1.0e-3 / (1000 × 0.020) = 0.050 m/s.  The "
      + "flow is laminar, so f = 64/Re = 0.064 and Δp/L = f ρ u²/(2D) = "
      + "0.064 × 1000 × 0.050² / (2 × 0.020) = 4.0 Pa/m.  The Hagen-Poiseuille "
      + "form 32 μ u / D² gives 32 × 1.0e-3 × 0.050 / 0.020² = 4.0 Pa/m as well.",
  },
  {
    id: "slaving-fails", steps: [9, 10],
    q: "In Haken's model the damping rate of the slave is four times the growth "
      + "rate of the master, γ = 4ε.  What do the eigenvalues of the linearized "
      + "system about the fixed point give?",
    options: [
      "-2ε and -4ε: real, the reduction is accurate",
      "-2ε ± 2ε i: complex, the full system oscillates and the reduction cannot",
      "-ε and -3ε: real, the master relaxes at its own rate",
    ],
    correct: 1,
    feedback: "The quadratic λ² + γλ + 2εγ = 0 with γ = 4ε has the discriminant "
      + "γ² - 8εγ = 16ε² - 32ε² = -16ε², so λ = (-4ε ± 4ε i)/2 = -2ε ± 2ε i.  The "
      + "roots are complex for every γ below 8ε, and the full system overshoots "
      + "and oscillates on its way to the fixed point, a motion that no single "
      + "first-order equation can make.  Setting dy/dt to zero assumed the slave "
      + "relaxes long before the master moves.",
    origins: ["page"],
  },
  {
    id: "one-decade", steps: [12],
    q: "The local exponent of a curve is -0.25 at the center of a decade of Re and "
      + "changes at 0.02 per unit of ln Re.  A power law tangent to the curve at the "
      + "center is used over the decade, half a decade (Δ ln Re = 1.15) on either "
      + "side.  What is its largest relative error, to the order of the Taylor "
      + "expansion?",
    options: [
      "About 1.3 %",
      "About 13 %",
      "About 0.13 %",
    ],
    correct: 0,
    feedback: "The error is (1/2)|dn/dlnRe|(Δ ln Re)² = 0.5 × 0.02 × 1.15² = 0.013, "
      + "about 1.3 %.  The error grows with the square of the range and with the "
      + "rate of drift of the slope; a power law that fits one decade to about a "
      + "percent states little about the physics, since any smooth curve with a "
      + "slowly drifting slope is a power law over a short enough range.",
  },
  {
    id: "transition-band", steps: [13, 14],
    q: "Between Re ≈ 2300 and 4000 Churchill's blend draws one smooth curve.  "
      + "What is that curve?",
    options: [
      "The measured friction factor of the transition",
      "An average of the laminar and turbulent values, weighted by how often "
        + "the flow is turbulent",
      "The curve whose blending exponent the physics selects",
      "An interpolation that keeps a solver continuous: in the transition "
        + "band there is no unique, universal friction factor determined by "
        + "Re alone",
    ],
    correct: 3,
    feedback: "In the band the regime depends on the disturbances the pipe "
      + "meets, on its history and on its inlet geometry, so at one Re the "
      + "same pipe can carry laminar flow, turbulent flow or puffs of both: "
      + "there is no unique, universal f determined by Re alone.  "
      + "Every blending exponent gives a smooth curve "
      + "there and nothing in the physics prefers one.  At the crossover of "
      + "the asymptotes the blend with n = 12 lies 2^(1/12) - 1 = 5.9 % above "
      + "each of them.",
    origins: ["engine"],
  },
];
