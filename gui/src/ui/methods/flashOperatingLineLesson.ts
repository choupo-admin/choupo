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
  The chapter "Equilibrium flash", as DATA: the opening paragraph, the six
  sections, the limits and the problems of FlashOperatingLineTool (a handbook
  chapter, docs/design/c535-handbook-chapter.md).  Held as data so a test can
  read it and the LaTeX and symbol gates can parse its equations.

  The relations are stated as the engine evaluates them:
    K-values            src/thermo/ThermoPackage.cpp (K, Kvec, liquidReferenceFugacity)
    Rachford-Rice       src/unitOperations/flash/IsothermalFlash.cpp (RR, dRR_dV,
                        the phase test, the bracketed Newton, the bisection)
    bubble temperature  src/unitOperations/saturation/BubblePoint.H, reached by
                        the T_bubble property of src/propertyOps/PropertyEvaluator.cpp
  The numbers of the chapter are drawn by the page from the engine's run of
    props/molecular/flash01_operating_line   (propertyScan1D, 51 rows)
  and one recorded flash, steady/flash/flash01_benzene_toluene.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const FLASH_OPENING = "An equilibrium flash brings a feed of composition \\(z\\) to a temperature and "
  + "pressure at which it divides into a liquid of composition \\(x\\) and a vapour of composition \\(y\\) in "
  + "equilibrium, and withdraws the two phases separately.  It is one equilibrium stage.  Two relations fix "
  + "it: phase equilibrium, \\(y_i = K_i x_i\\) for each component \\(i\\), and the material balance, "
  + "\\(z_i = (1-\\psi)\\,x_i + \\psi\\,y_i\\), with \\(\\psi = V/F\\) the fraction of the feed leaving as "
  + "vapour (mol/mol).  For a binary mixture at fixed pressure the first relation is a curve on the x-y "
  + "diagram and the second a straight line of slope \\(-L/V\\) through the point \\((z, z)\\); their "
  + "intersection is the flash.  The diagram below is drawn on an equilibrium curve computed by the engine "
  + "for benzene and toluene; mole fractions are those of benzene, the more volatile component.";

export const FLASH_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "x-y diagram of a binary flash",
    body: "The x-y diagram of a binary mixture at one pressure plots the vapour mole fraction \\(y\\) of the "
      + "more volatile component against its liquid mole fraction \\(x\\); a mole fraction is the amount of "
      + "one component divided by the total amount of the phase (mol/mol).  The equilibrium curve "
      + "\\(y^*(x)\\) joins the pairs \\((x, y)\\) that coexist at the {@bubble-point|bubble temperature} of the liquid; it "
      + "depends on the pressure and on the mixture, and is independent of the feed.  The diagonal "
      + "\\(y = x\\) is the locus of equal compositions.  A curve above the diagonal means a vapour richer "
      + "in the more volatile component than its liquid, and the {@relative-volatility|relative volatility} \\(\\alpha\\) measures "
      + "the distance; at \\(\\alpha = 1\\) the curve lies on the diagonal and a flash leaves the "
      + "composition unchanged.  The engine computes the curve as a scan of the bubble temperature and the "
      + "equilibrium vapour over 51 liquid compositions (operation propertyScan1D, properties T_bubble and "
      + "y_eq); the page draws the {@operating-line|operating line} on it.  A binary flash at fixed pressure has one {@degrees-of-freedom|degree "
      + "of freedom} left once the feed is given: the temperature or the vapour fraction.  The page takes "
      + "the vapour fraction and reads the temperature; the engine's isothermal flash takes the "
      + "temperature and solves for the vapour fraction.  The pressure control re-runs the engine, since "
      + "it moves the curve; the feed and vapour-fraction controls redraw the line on the curve in hand.",
    formula: String.raw`\alpha = \frac{y/x}{(1-y)/(1-x)}`,
    where: [
      { sym: "\\alpha", means: "relative volatility of the more volatile component to the other" },
      { sym: "x", means: "mole fraction of the more volatile component in the liquid", unit: "mol/mol" },
      { sym: "y", means: "mole fraction of the more volatile component in the vapour", unit: "mol/mol" },
    ],
  },
  {
    n: 2,
    title: "Flash balance and operating line",
    defines: [
      { id: "flash-line", name: "Operating line of a flash", terms: ["operating line of the flash"] },
    ],
    body: "At {@steady-state|steady state} the feed equals the sum of the two products, in total and for each component.  "
      + "Divided by the feed flow, the {@component-balance|component balance} is linear in \\(x\\) and \\(y\\): on the x-y "
      + "diagram it is a straight line, the operating line of the flash.  It passes through \\((z, z)\\) "
      + "for every vapour fraction, so it turns about the feed point on the diagonal, and its slope is "
      + "\\(-L/V = -(1-\\psi)/\\psi\\).  At \\(\\psi = 0\\) the line is vertical through \\(x = z\\); at "
      + "\\(\\psi = 1\\) it is horizontal through \\(y = z\\).  The balance holds for any two product "
      + "streams; only its intersection with the equilibrium curve is a flash.",
    derivation: [
      { step: "Total balance, divided by F.", eq: String.raw`F = L + V \;\Rightarrow\; 1 = (1-\psi) + \psi` },
      { step: "Balance on the more volatile component, divided by F.", eq: String.raw`F\,z = L\,x + V\,y \;\Rightarrow\; z = (1-\psi)\,x + \psi\,y` },
      { step: "Solved for y.", eq: String.raw`y = -\frac{1-\psi}{\psi}\,x + \frac{z}{\psi}` },
    ],
    formula: String.raw`y = -\frac{1-\psi}{\psi}\,x + \frac{z}{\psi} \qquad \text{through } (z,\,z),\ \text{slope } -L/V`,
    where: [
      { sym: "F", means: "molar flow of feed", unit: "mol/s" },
      { sym: "L", means: "molar flow of liquid product", unit: "mol/s" },
      { sym: "V", means: "molar flow of vapour product", unit: "mol/s" },
      { sym: "z", means: "mole fraction of the more volatile component in the feed", unit: "mol/mol" },
      { sym: "x", means: "mole fraction of the more volatile component in the liquid", unit: "mol/mol" },
      { sym: "y", means: "mole fraction of the more volatile component in the vapour", unit: "mol/mol" },
      { sym: "\\psi", means: "vapour fraction V/F", unit: "mol/mol" },
    ],
    note: "The page evaluates the line in case/binaryFlash.ts (operatingLine); the vertical line at ψ = 0 "
      + "is a separate branch there, since its slope is unbounded.",
  },
  {
    n: 3,
    title: "Vapour fraction",
    body: "The vapour fraction \\(\\psi = V/F\\) lies between 0, the feed at its bubble point, and 1, the "
      + "feed at its {@dew-point|dew point}.  Solving the component balance for \\(\\psi\\) gives the {@lever-rule|lever rule}: the "
      + "feed point divides the segment between the liquid and vapour compositions in the ratio of the two "
      + "products.  On the diagram the two arms are \\(z - x\\) and \\(y - z\\), read on either axis.  The "
      + "relation is the material balance alone and holds for any model of the equilibrium.  The engine "
      + "publishes the vapour fraction of a flash as the key V_over_F.",
    formula: String.raw`\psi = \frac{V}{F} = \frac{z - x}{y - x} \qquad \frac{L}{V} = \frac{y - z}{z - x}`,
    where: [
      { sym: "\\psi", means: "vapour fraction", unit: "mol/mol" },
      { sym: "V", means: "molar flow of vapour product", unit: "mol/s" },
      { sym: "F", means: "molar flow of feed", unit: "mol/s" },
      { sym: "L", means: "molar flow of liquid product", unit: "mol/s" },
      { sym: "z", means: "feed mole fraction", unit: "mol/mol" },
      { sym: "x", means: "liquid mole fraction at the intersection", unit: "mol/mol" },
      { sym: "y", means: "vapour mole fraction at the intersection", unit: "mol/mol" },
    ],
  },
  {
    n: 4,
    title: "K-values of the flash",
    body: "The {@k-value|K-value} of a component is the ratio of its vapour and liquid mole fractions at equilibrium, "
      + "\\(K_i = y_i/x_i\\).  It follows from the equality of the component's {@fugacity|fugacity} in the two phases.  "
      + "In the engine's gamma-phi formulation (ThermoPackage::K in src/thermo/ThermoPackage.cpp) the "
      + "liquid fugacity is the {@activity-coefficient|activity coefficient} \\(\\gamma_i\\) times a pure-liquid reference "
      + "fugacity \\(f_i^{0}\\), and the vapour fugacity is \\(\\phi_i\\,y_i\\,P\\).  The reference "
      + "fugacity is the {@vapour-pressure|vapour pressure} \\(P_i^{sat}(T)\\); with a real-gas {@equation-of-state|equation of state} for the "
      + "vapour the engine multiplies it by a reference factor (liquidReferenceFugacity).  In the phi-phi "
      + "formulation both phases come from one equation of state and "
      + "\\(K_i = \\phi_i^{L}(x)/\\phi_i^{V}(y)\\).  The textbook form for an ideal solution and an ideal "
      + "gas is {@raoult-law|Raoult's law}, \\(K_i = P_i^{sat}(T)/P\\); it is the engine's relation with "
      + "\\(\\gamma_i = 1\\) and \\(\\phi_i = 1\\), and it is the one this chapter's case declares "
      + "(activity model ideal, fugacity model idealGas).  A Raoult K-value depends on temperature and "
      + "pressure only; in general \\(K_i\\) depends on both compositions, and a flash must iterate on it.  "
      + "For a binary the relative volatility is the ratio of the two K-values.",
    formula: String.raw`K_i = \frac{y_i}{x_i} = \frac{\gamma_i\,f_i^{0}}{\phi_i\,P} \qquad \text{Raoult: } K_i = \frac{P_i^{sat}(T)}{P} \qquad \alpha = \frac{K_1}{K_2}`,
    where: [
      { sym: "K_i", means: "K-value of component i" },
      { sym: "y_i", means: "mole fraction of component i in the vapour", unit: "mol/mol" },
      { sym: "x_i", means: "mole fraction of component i in the liquid", unit: "mol/mol" },
      { sym: "\\gamma_i", means: "activity coefficient of component i in the liquid, at T and x" },
      { sym: "f_i^{0}", means: "reference fugacity of pure liquid i at T and P", unit: "Pa" },
      { sym: "\\phi_i", means: "fugacity coefficient of component i in the vapour, at T, P and y" },
      { sym: "P", means: "pressure", unit: "Pa" },
      { sym: "P_i^{sat}", means: "vapour pressure of pure component i", unit: "Pa" },
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "\\alpha", means: "relative volatility of component 1 to component 2" },
      { sym: "K_1", means: "K-value of the more volatile component" },
      { sym: "K_2", means: "K-value of the other component" },
    ],
  },
  {
    n: 5,
    title: "Rachford-Rice equation",
    defines: [
      { id: "rachford-rice-equation", name: "Rachford-Rice equation",
        terms: ["Rachford-Rice", "Rachford and Rice"] },
    ],
    body: "Substituting \\(y_i = K_i x_i\\) in the component balance gives "
      + "\\(x_i = z_i/(1 + \\psi\\,(K_i - 1))\\).  The condition \\(\\sum_i (y_i - x_i) = 0\\) is then one "
      + "equation in \\(\\psi\\), due to Rachford and Rice (1952).  At fixed K-values \\(g\\) decreases "
      + "monotonically in \\(\\psi\\), so a root in \\([0, 1]\\) is unique.  The engine's isothermal flash "
      + "(src/unitOperations/flash/IsothermalFlash.cpp) evaluates it in this order.  It computes the "
      + "K-values at the current compositions.  It tests the phase: \\(g(0) = \\sum_i z_i (K_i - 1) \\le 0\\) "
      + "is a liquid at or below its bubble point (regime {@subcooling|subcooled} liquid, \\(\\psi = 0\\)); otherwise "
      + "\\(g(1) = \\sum_i z_i (K_i - 1)/K_i \\ge 0\\) is a vapour at or above its dew point (regime "
      + "{@superheat|superheated} vapor, \\(\\psi = 1\\)).  Between the two it solves \\(g(\\psi) = 0\\) by {@newton-method|Newton's "
      + "method} bracketed in \\([0, 1]\\), starting at 0.5, to \\(|g| < 10^{-8}\\) in at most 50 "
      + "iterations.  Where the Newton step \\(|g/g'|\\) at the accepted root exceeds \\(10^{-10}\\), the "
      + "function is nearly flat and the {@residual|residual} alone leaves \\(\\psi\\) loose; the engine then locates "
      + "the root by bisection of \\(g\\) on \\([0, 1]\\).  It forms \\(x_i\\) and \\(y_i = K_i x_i\\), "
      + "re-evaluates the K-values at those compositions, and repeats; the outer iteration is accelerated "
      + "by Wegstein's method except for an ideal package.  With a composition-dependent model a "
      + "single-phase verdict of the first pass is confirmed against a trial phase iterated to its own "
      + "composition.  The textbook statement is the single equation at given K-values; the phase test, "
      + "the convergence on \\(\\psi\\) and the outer iteration are the engine's.  For a binary the "
      + "equation is linear in \\(\\psi\\) and has the closed form given second, which is the lever rule "
      + "written in K-values.",
    formula: String.raw`g(\psi) = \sum_i \frac{z_i\,(K_i - 1)}{1 + \psi\,(K_i - 1)} = 0 \qquad \text{binary: } \psi = -\frac{z_1\,(K_1 - 1) + z_2\,(K_2 - 1)}{(K_1 - 1)\,(K_2 - 1)}`,
    where: [
      { sym: "g", means: "Rachford-Rice function, the sum of y_i − x_i" },
      { sym: "\\psi", means: "vapour fraction V/F", unit: "mol/mol" },
      { sym: "i", means: "component index" },
      { sym: "z_i", means: "mole fraction of component i in the feed", unit: "mol/mol" },
      { sym: "K_i", means: "K-value of component i" },
      { sym: "z_1", means: "feed mole fraction of the more volatile component", unit: "mol/mol" },
      { sym: "z_2", means: "feed mole fraction of the other component", unit: "mol/mol" },
      { sym: "K_1", means: "K-value of the more volatile component" },
      { sym: "K_2", means: "K-value of the other component" },
    ],
    note: "On the x-y diagram the root is the intersection of the operating line with the equilibrium "
      + "curve.  The engine sums over the components present: a component with z = 0 is left out of g.",
  },
  {
    n: 6,
    title: "Bubble point and dew point",
    body: "The {@bubble-point|bubble point} of a liquid of composition \\(x\\) at pressure \\(P\\) is the temperature at "
      + "which the first vapour forms: the vapour mole fractions \\(K_i x_i\\) sum to one.  The {@dew-point|dew point} "
      + "of a vapour of composition \\(y\\) is the temperature at which the first liquid forms: the liquid "
      + "mole fractions \\(y_i/K_i\\) sum to one.  A feed of composition \\(z\\) is two-phase between its "
      + "bubble and dew temperatures, and the two conditions are the limits \\(g(0) = 0\\) and "
      + "\\(g(1) = 0\\) of the Rachford-Rice function.  The engine solves the bubble temperature as one "
      + "equation in \\(T\\) (BubblePoint::compute, src/unitOperations/saturation/BubblePoint.H): Newton's "
      + "method in one variable with a bisection fall-back, the activity coefficients evaluated at the "
      + "given liquid; the equilibrium vapour \\(y_i = K_i x_i\\) is returned with it.  The equilibrium "
      + "curve of this chapter is that calculation at 51 liquid compositions.  The page obtains the dew "
      + "temperature of the feed from the same rows, as the bubble temperature of the liquid whose "
      + "equilibrium vapour has the feed composition; it solves no separate dew equation.  On the diagram "
      + "the bubble point is the operating line at \\(\\psi = 0\\) and the dew point the line at "
      + "\\(\\psi = 1\\).",
    formula: String.raw`\text{bubble: } \sum_i K_i(T, P)\,x_i = 1 \qquad \text{dew: } \sum_i \frac{y_i}{K_i(T, P)} = 1`,
    where: [
      { sym: "i", means: "component index" },
      { sym: "K_i", means: "K-value of component i" },
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "P", means: "pressure", unit: "Pa" },
      { sym: "x_i", means: "mole fraction of component i in the liquid", unit: "mol/mol" },
      { sym: "y_i", means: "mole fraction of component i in the vapour", unit: "mol/mol" },
    ],
  },
];

/** The limits, in one home. */
export const FLASH_LIMITS: readonly LessonLimit[] = [
  {
    id: "binary",
    title: "Binary mixtures",
    body: "The operating line is a line on a plane for two components only.  With three or more "
      + "components the equilibrium and the balance are the same relations, the x-y plane is gone, and "
      + "the Rachford-Rice equation is solved numerically, as the engine does for any number of "
      + "components.",
  },
  {
    id: "ideal",
    title: "Ideal, zeotropic pair",
    body: "Benzene and toluene form no {@azeotrope|azeotrope}: y*(x) stays above the diagonal over the whole range, and "
      + "the case declares an ideal solution and an ideal gas.  With a non-ideal pair the curve may cross "
      + "the diagonal; the construction holds on either side of the crossing and the K-values depend on "
      + "composition.  The corpus carries such a pair at props/compare/acetone01_ipa_water_azeotrope, "
      + "whose azeotrope is a published anchor, and acetone and water, a zeotropic pair, at "
      + "props/compare/acetone04_acetone_water_vle.",
  },
  {
    id: "interp",
    title: "Linear interpolation between the engine's rows",
    body: "The page interpolates linearly between the 51 rows of the engine's scan; a spline could "
      + "overshoot where the curvature is sharp.  The spacing of the rows is the resolution of every "
      + "composition and temperature read on the diagram, and the difference from the engine's own flash "
      + "in the example of the Rachford-Rice section measures it.",
  },
  {
    id: "isothermal",
    title: "Energy balance",
    body: "The flash temperature is read on the bubble-temperature locus at the liquid composition; the "
      + "heat duty is outside this chapter.  An adiabatic flash solves the energy balance together with "
      + "the two relations above and reaches a temperature fixed by the feed enthalpy; the engine has "
      + "that operation (adiabaticFlash).",
  },
];

/** The problems at the foot of the chapter; ids as before C535. */
export const FLASH_QUIZ: readonly QuizQuestion[] = [
  {
    id: "one-stage", steps: [1],
    q: "Which statement defines an equilibrium flash?",
    options: [
      "A feed divided into a liquid and a vapour in equilibrium, withdrawn separately: one equilibrium stage",
      "A feed divided into two streams of the feed composition",
      "A vaporisation carried to completion at constant pressure",
      "A cascade of stages with reflux",
    ],
    correct: 0,
    feedback: "The two products of a flash are in equilibrium with each other, which makes the drum one "
      + "equilibrium stage; a divider leaves the composition unchanged.",
  },
  {
    id: "two-curves", steps: [1, 2],
    q: "Which two relations together fix a binary flash at a given pressure and vapour fraction?",
    options: [
      "The equilibrium curve y*(x) and the material balance",
      "The energy balance and the momentum balance",
      "The feed temperature and the pressure",
      "The vapour fraction and the feed composition",
    ],
    correct: 0,
    feedback: "The equilibrium curve is independent of the feed, and the balance is independent of the "
      + "thermodynamics; on a monotonic curve their intersection is a single point.",
  },
  {
    id: "alpha-one", steps: [1, 4],
    q: "A mixture has a relative volatility of 1 at every composition. Where is its equilibrium curve, and what does a flash produce?",
    options: [
      "On the diagonal y = x; the vapour and the liquid have the feed composition",
      "On the vertical axis; the vapour is pure",
      "On the horizontal axis; the liquid is pure",
      "Where it was; the relative volatility has no effect on the curve",
    ],
    correct: 0,
    feedback: "With a relative volatility of 1 the two K-values are equal, so y = x at every composition "
      + "and the two products of a flash have the composition of the feed.",
  },
  {
    id: "pivot", steps: [2],
    q: "How does the operating line of a flash move as the vapour fraction changes at fixed feed composition?",
    options: [
      "It turns about the point (z, z) on the diagonal, with slope -L/V",
      "It moves parallel to itself",
      "It stays fixed",
      "It follows the equilibrium curve",
    ],
    correct: 0,
    feedback: "The line passes through (z, z) for every vapour fraction; it is vertical at a vapour "
      + "fraction of 0, the bubble point, and horizontal at 1, the dew point.",
  },
  {
    id: "crossing", steps: [3, 5],
    q: "What is read at the intersection of the operating line with the equilibrium curve?",
    options: [
      "The liquid composition x on the horizontal axis and the vapour composition y on the vertical: the root of the Rachford-Rice equation",
      "The heat duty of the drum",
      "The feed composition",
      "The pressure of the drum",
    ],
    correct: 0,
    feedback: "The intersection satisfies the balance and the equilibrium together, which is the root of "
      + "the Rachford-Rice equation; the feed point divides the segment between x and y in the ratio of "
      + "the products, the lever rule.",
  },
];
