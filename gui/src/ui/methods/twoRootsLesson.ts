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
  The chapter "Roots of a cubic equation of state", as DATA (C535: a handbook
  chapter with a live engine; docs/design/c535-handbook-chapter.md).

  WHAT THE READER DOES, in one sentence: an engineer opens the chapter to
  learn, or to look up, what the roots of a cubic equation of state are at
  one temperature and pressure, which of them is the fluid, and which the
  engine returns.

  ONE SECTION PER QUANTITY, titled by it.
    1. ISOTHERM OF A CUBIC EQUATION OF STATE.  The equation as the engine
       evaluates it, its constants, the cubic in Z, the count of roots.
    2. SPINODALS.  The two turning points of a subcritical isotherm, found
       through beta = h(u); the critical point of the cubic as the minimum
       of h.
    3. SATURATION PRESSURE OF THE EQUATION OF STATE.  Equal fugacity on the
       two roots; Maxwell's equal areas as the same statement.
    4. METASTABLE STATES.  Between saturation and each spinodal.
    5. ROOT SELECTION IN THE ENGINE.  The root of the named phase; a
       pseudo-root at that phase's spinodal volume where its root is gone.

  NO NUMBER FROM A RUN IS TYPED HERE.  The examples on the page carry the
  values (the page's live algebra, the engine's run in the browser, and the
  recorded engine run of gui/src/case/twoRootsRecorded.json, held together by
  tests/twoRoots.test.ts).  The numbers that are typed are the engine's
  constants, and the test holds each to the source line that carries it.

  ENGINE STATEMENTS name the file they were read in; the test holds each to
  the text of that file.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The chapter's first paragraph: its summary. */
export const TWO_ROOTS_OPENING = "A cubic equation of state gives the pressure \\(P\\) of a fluid "
  + "from its temperature \\(T\\) and molar volume \\(v\\). Below the critical temperature the "
  + "isotherm \\(P(v)\\) has a minimum and a maximum, the liquid and vapour spinodals, and a "
  + "pressure between them is met at three volumes: the smallest is a liquid, the largest a "
  + "vapour, and the middle one lies where \\((\\partial P/\\partial v)_T > 0\\) and is "
  + "mechanically unstable. At one pressure of that interval, the saturation pressure of the "
  + "equation of state, the liquid and vapour roots have the same fugacity; between it and "
  + "each spinodal one of the two is metastable. The engine returns the root of the phase the "
  + "caller names and, past that phase's spinodal, its spinodal volume as an announced "
  + "pseudo-root. The chapter is pure propane on the Peng-Robinson equation.";

export const TWO_ROOTS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Isotherm of a cubic equation of state",
    defines: [
      { id: "equation-of-state", name: "Equation of state",
        terms: ["equation of state", "equations of state"] },
    ],
    body: "A two-parameter cubic equation of state writes the pressure as a repulsive term "
      + "that diverges at the co-volume \\(b\\) and an attractive term in \\(a(T)\\). The engine "
      + "carries one generic form for Soave-Redlich-Kwong and Peng-Robinson "
      + "(src/thermo/equationOfState/CubicEoS.H), which differ by the two constants "
      + "\\(\\varepsilon\\) and \\(\\sigma\\) of the attractive denominator; the first line "
      + "below is the Peng-Robinson case. The parameters follow from the critical "
      + "temperature, the critical pressure and the acentric factor of the component record, "
      + "with the numerical constants 0.45724 and 0.07780 as written in the engine (PR.cpp). "
      + "The slope \\(\\kappa\\) of the temperature function is where the engine and the "
      + "equation of 1976 differ, as the engine's source records (PR.cpp): the 1976 form is "
      + "one quadratic in the acentric factor, and the engine uses the two-branch form of "
      + "1978, which keeps that quadratic up to an acentric factor of 0.491 and takes a "
      + "cubic polynomial above it. Propane lies on the common branch, and the page's "
      + "algebra carries that branch alone. At fixed "
      + "\\(T\\) and \\(P\\) the equation is a cubic polynomial in the compressibility factor "
      + "\\(Z\\), with one or three real roots; only a root above \\(B\\), a molar volume above "
      + "the co-volume, is a state of the fluid. Above the critical temperature the isotherm "
      + "falls monotonically and every pressure gives one root. Below it the isotherm has a "
      + "minimum and a maximum, and a pressure between the two gives three roots. The engine "
      + "solves the polynomial in closed form (Cardano's formula, or the trigonometric form "
      + "when the three roots are real) and refines the chosen root by at most two Newton "
      + "steps, each kept only when the {@residual|residual} falls (CubicEoS.cpp, pickRoot).",
    formula: String.raw`\begin{aligned}
P &= \frac{R\,T}{v - b} - \frac{a(T)}{v^{2} + 2\,b\,v - b^{2}}\\[6pt]
a &= 0.45724\,\frac{R^{2}\,T_{c}^{2}}{P_{c}}\,\alpha,\qquad
b = 0.07780\,\frac{R\,T_{c}}{P_{c}},\qquad
\alpha = \left[1 + \kappa\left(1 - \sqrt{T/T_{c}}\right)\right]^{2}\\[6pt]
\kappa &= 0.37464 + 1.54226\,\omega - 0.26992\,\omega^{2}\qquad (\omega \le 0.491)\\[6pt]
Z &= \frac{P\,v}{R\,T},\qquad A = \frac{a\,P}{(R\,T)^{2}},\qquad B = \frac{b\,P}{R\,T}\\[6pt]
0 &= Z^{3} - (1 - B)\,Z^{2} + (A - 2B - 3B^{2})\,Z - (A\,B - B^{2} - B^{3})
\end{aligned}`,
    where: [
      { sym: "P", means: "Pressure.", unit: "Pa" },
      { sym: "R", means: "The gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "v", means: "Molar volume of the fluid.", unit: "m3/mol" },
      { sym: "b", means: "Co-volume: the limit of the molar volume at infinite pressure; "
          + "the isotherm exists only for v above b.", unit: "m3/mol" },
      { sym: "a", means: "Attraction parameter of the cubic, a function of temperature.",
        unit: "Pa m6/mol2" },
      { sym: "T_{c}", means: "Critical temperature of the component record.", unit: "K" },
      { sym: "P_{c}", means: "Critical pressure of the component record.", unit: "Pa" },
      { sym: "\\alpha", means: "Temperature function of the attraction parameter; one at "
          + "the critical temperature.", unit: "dimensionless" },
      { sym: "\\kappa", means: "Slope of the temperature function, a polynomial in the "
          + "acentric factor.", unit: "dimensionless" },
      { sym: "\\omega", means: "Acentric factor of the component record.",
        unit: "dimensionless" },
      { sym: "Z", means: "Compressibility factor: the molar volume divided by the "
          + "ideal gas volume at the same temperature and pressure.", unit: "dimensionless" },
      { sym: "A", means: "The attraction parameter made dimensionless with the pressure.",
        unit: "dimensionless" },
      { sym: "B", means: "The co-volume made dimensionless with the pressure; a root "
          + "of the cubic is a state of the fluid only above B.", unit: "dimensionless" },
    ],
    note: "The isotherm, the roots and every quantity derived from them on this page are "
      + "these relations evaluated in the browser with the engine's constants "
      + "(gui/src/case/twoRoots.ts). The engine's own points on the figure are its "
      + "compressibility factor under the vapour label; the two agree to seven figures on "
      + "every recorded point.",
  },
  {
    n: 2,
    title: "Spinodals",
    body: "A homogeneous phase is mechanically stable when its pressure falls as its volume "
      + "grows, \\((\\partial P/\\partial v)_T < 0\\). On a subcritical isotherm of a cubic the "
      + "condition fails between the minimum and the maximum of the loop: there a compression "
      + "lowers the pressure, a density fluctuation grows, and the phase separates. The two "
      + "points of zero slope are the spinodals, the liquid spinodal at the minimum and the "
      + "vapour spinodal at the maximum; they are the limits of existence of each phase on "
      + "the isotherm. The middle root of the cubic always lies between them and is never a "
      + "state of the fluid. The engine locates the spinodals in reduced variables "
      + "(CubicEoS.cpp, pickRoot): with the reduced volume \\(u = v/b\\) and the reduced "
      + "attraction \\(\\beta = a/(bRT)\\), zero slope reads \\(\\beta = h(u)\\). The function "
      + "\\(h\\) has one minimum on \\(u > 1\\), at \\((u_{c}, \\beta_{c})\\), which is the "
      + "{@critical-point|critical point} of the cubic. For \\(\\beta \\le \\beta_{c}\\) the isotherm is "
      + "monotone. For \\(\\beta > \\beta_{c}\\) the line of constant \\(\\beta\\) cuts \\(h\\) "
      + "at two reduced volumes \\(u_{L} < u_{c} < u_{V}\\), the liquid and vapour spinodals; "
      + "the engine finds the minimum by a golden-section search and each spinodal by "
      + "bisection. Well below the critical temperature the liquid spinodal pressure is "
      + "negative: the liquid branch of the model extends to a liquid under tension.",
    formula: String.raw`\begin{aligned}
\left(\frac{\partial P}{\partial v}\right)_{T} &= 0
\;\;\Leftrightarrow\;\;
\beta = h(u) = \frac{(u + \varepsilon)^{2}\,(u + \sigma)^{2}}{(2u + \varepsilon + \sigma)\,(u - 1)^{2}}\\[6pt]
u &= \frac{v}{b} = \frac{Z}{B},\qquad \beta = \frac{a}{b\,R\,T} = \frac{A}{B},\qquad
\beta_{c} = \min_{u > 1} h(u) = h(u_{c})
\end{aligned}`,
    where: [
      { sym: "u", means: "Reduced volume: the molar volume in units of the co-volume, "
          + "always above one.", unit: "dimensionless" },
      { sym: "\\beta", means: "Reduced attraction: it grows as the temperature falls.",
        unit: "dimensionless" },
      { sym: "h", means: "The function of the reduced volume that the reduced "
          + "attraction equals at a spinodal.", unit: "dimensionless" },
      { sym: "\\varepsilon", means: "First constant of the generalised cubic; one "
          + "minus the square root of two for Peng-Robinson.", unit: "dimensionless" },
      { sym: "\\sigma", means: "Second constant of the generalised cubic; one plus "
          + "the square root of two for Peng-Robinson.", unit: "dimensionless" },
      { sym: "u_{c}", means: "Reduced volume at the critical point of the cubic: where h "
          + "is least.", unit: "dimensionless" },
      { sym: "\\beta_{c}", means: "Reduced attraction at the critical point of the cubic: "
          + "the least value of h.", unit: "dimensionless" },
    ],
    note: "Mechanical stability is a condition on one homogeneous phase. A state that "
      + "meets it can still have a higher {@gibbs-energy|Gibbs energy} than a second phase at the same "
      + "temperature and pressure; such states are treated under Metastable states.",
  },
  {
    n: 3,
    title: "Saturation pressure of the equation of state",
    body: "Every pressure between the two spinodal pressures gives a liquid root and a "
      + "vapour root. The two phases coexist at the one pressure at which the {@chemical-potential|chemical "
      + "potential} is the same on both, which for a pure fluid is the same {@fugacity|fugacity} "
      + "coefficient on the two roots. That pressure is the {@vapour-pressure|vapour pressure} the equation of "
      + "state itself predicts, \\(P^{\\mathrm{sat}}\\). The fugacity coefficient is the "
      + "generalised-cubic form of the engine's header (CubicEoS.H), here for one component. "
      + "Maxwell's construction is the same condition written as areas: along an isotherm "
      + "\\(\\mathrm{d}\\mu = v\\,\\mathrm{d}P\\), the integral from the liquid root to the "
      + "vapour root at one pressure is zero at coexistence, and after integration by parts "
      + "it is the difference of the two areas enclosed between the isotherm and the line "
      + "of constant pressure. At any pressure with three roots, the area above the line "
      + "less the area below it equals \\(RT(\\ln\\varphi_{L} - \\ln\\varphi_{V})\\). The "
      + "engine evaluates the fugacity form: under a package in which one equation of state "
      + "prices both phases (formulation phiPhi) the bubble pressure of the pure fluid is "
      + "the pressure of equal fugacity coefficients on the two roots. Under a package "
      + "whose liquid is priced by an activity model and a vapour-pressure correlation "
      + "(formulation gammaPhi) the bubble pressure of a pure fluid is the correlation's "
      + "value, and the cubic prices the vapour phase alone. The two are different models "
      + "of one fluid; the correlation is fitted on a stated window of temperature.",
    formula: String.raw`\begin{aligned}
\ln\varphi &= Z - 1 - \ln(Z - B) - \frac{A}{(\sigma - \varepsilon)\,B}\,
  \ln\frac{Z + \sigma B}{Z + \varepsilon B}\\[6pt]
\ln\varphi_{L}(P^{\mathrm{sat}}) &= \ln\varphi_{V}(P^{\mathrm{sat}})
\;\;\Leftrightarrow\;\;
P^{\mathrm{sat}}\,(v_{V} - v_{L}) = \int_{v_{L}}^{v_{V}} P\,\mathrm{d}v
\end{aligned}`,
    where: [
      { sym: "\\varphi", means: "Fugacity coefficient of the pure fluid on a root: "
          + "its fugacity divided by the pressure.", unit: "dimensionless" },
      { sym: "\\varphi_{L}", means: "The fugacity coefficient on the liquid root.",
        unit: "dimensionless" },
      { sym: "\\varphi_{V}", means: "The fugacity coefficient on the vapour root.",
        unit: "dimensionless" },
      { sym: "P^{\\mathrm{sat}}", means: "The saturation (vapour) pressure the "
          + "equation of state predicts at this temperature.", unit: "Pa" },
      { sym: "v_{L}", means: "Molar volume of the {@saturation|saturated liquid}: the smallest "
          + "root at the saturation pressure.", unit: "m3/mol" },
      { sym: "v_{V}", means: "Molar volume of the saturated vapour: the largest "
          + "root at the saturation pressure.", unit: "m3/mol" },
      { sym: "\\mu", means: "Chemical potential of the pure fluid: its molar Gibbs "
          + "energy.", unit: "J/mol" },
      { sym: "\\mu_{L}", means: "The chemical potential on the liquid root.", unit: "J/mol" },
      { sym: "\\mu_{V}", means: "The chemical potential on the vapour root.", unit: "J/mol" },
    ],
    derivation: [
      { step: "At constant temperature the chemical potential of a pure fluid changes "
          + "with pressure by its molar volume.",
        eq: String.raw`\mathrm{d}\mu = v\,\mathrm{d}P \quad (T\ \text{constant})` },
      { step: "Coexistence requires the same chemical potential on the two roots, so the "
          + "integral along the isotherm between them is zero.",
        eq: String.raw`\mu_{V} - \mu_{L} = \int_{\text{liquid}}^{\text{vapour}} v\,\mathrm{d}P = 0` },
      { step: "Integrate by parts; the two ends are at the same pressure.",
        eq: String.raw`\int_{\text{liquid}}^{\text{vapour}} v\,\mathrm{d}P = P^{\mathrm{sat}}\,(v_{V} - v_{L}) - \int_{v_{L}}^{v_{V}} P\,\mathrm{d}v = 0` },
    ],
    note: "The integral runs through the unstable part of the loop, which the fluid never "
      + "occupies. The construction is a property of the equation, used as a device of "
      + "calculation; the fugacity form needs the two end roots alone.",
  },
  {
    n: 4,
    title: "Metastable states",
    body: "The saturation pressure lies strictly between the two spinodal pressures, so "
      + "each branch of the isotherm has a part that is mechanically stable and "
      + "thermodynamically unfavoured. On the liquid branch, between the liquid spinodal "
      + "pressure and the saturation pressure, the slope of the isotherm is negative and the "
      + "fugacity of the liquid root exceeds that of the vapour root at the same pressure: a "
      + "superheated liquid. It persists until a vapour nucleus forms, at a wall, on a "
      + "particle or from dissolved gas. On the vapour branch, between the saturation "
      + "pressure and the vapour spinodal pressure, the state is a subcooled "
      + "(supersaturated) vapour, as in the last stages of a steam turbine before droplets "
      + "form. At given \\(T\\) and \\(P\\) the lasting phase is the root with the lower "
      + "fugacity coefficient, and at the saturation pressure the two are equal. A state on "
      + "the isotherm is therefore classified by its volume: stable liquid up to "
      + "\\(v_{L}\\), superheated liquid from \\(v_{L}\\) to the liquid spinodal volume, "
      + "unstable between the spinodal volumes, subcooled vapour from the vapour spinodal "
      + "volume to \\(v_{V}\\), stable vapour beyond.",
    formula: String.raw`\begin{aligned}
\text{mechanically stable:}\quad & \left(\frac{\partial P}{\partial v}\right)_{T} < 0\\[6pt]
\text{the lasting phase at } (T, P):\quad & \text{the root with the lower } \ln\varphi
\end{aligned}`,
    where: [],
    note: "The lifetime of a metastable state is set by nucleation, a rate. An equation of "
      + "state gives the limits between which a metastable state exists and is silent on "
      + "how long it lasts.",
  },
  {
    n: 5,
    title: "Root selection in the engine",
    body: "A common textbook rule for a pure fluid at given \\(T\\) and \\(P\\) is to take, "
      + "of the liquid and vapour roots, the one with the lower fugacity: the stable phase. "
      + "The engine applies a different rule, and names it: its root picker takes the phase "
      + "as an argument (CubicEoS.cpp, pickRoot) and, with three real roots, returns the "
      + "smallest root above \\(B\\) under the liquid label and the largest under the vapour "
      + "label, without comparing their Gibbs energies. The reason is the calculation it "
      + "serves. A flash or a column stage evaluates both phases at trial conditions that "
      + "are away from equilibrium, and needs the liquid's fugacity where the liquid is "
      + "metastable and the vapour's where the vapour is; a picker that returned the stable "
      + "root under both labels would make the two phases identical and every equilibrium "
      + "ratio one, the trivial solution. The consequence is that the value returned under "
      + "a label is a metastable state wherever that phase is the unfavoured one: under the "
      + "vapour label the engine stays on the vapour branch between the saturation pressure "
      + "and the vapour spinodal pressure. With one real root, the picker reads from the "
      + "isotherm on which side of the loop the root lies: for \\(\\beta \\le \\beta_{c}\\) "
      + "the one root serves both labels; otherwise the root is liquid-like when "
      + "\\(Z/B < u_{c}\\) and vapour-like when it is larger. A root on the named phase's "
      + "side is returned. A root on the other side means the named phase has ceased to "
      + "exist on this isotherm, and the picker returns that phase's spinodal volume as a "
      + "pseudo-root, flagged, which the run announces once. At the spinodal pressure the "
      + "pseudo-root equals the vanishing root, so \\(Z\\) is continuous there; beyond it "
      + "the molar volume is held, so \\(Z\\) is proportional to the pressure. The labelled "
      + "pseudo-root is credited in the engine's header to Poling, Grens and Prausnitz "
      + "(1981); Mathias, Boston and Watanasiri (1984) extrapolate the density past the "
      + "spinodal, where the engine holds it at the spinodal value, and the derivative of "
      + "\\(Z\\) in pressure is discontinuous at the spinodal as a result (CubicEoS.H).",
    formula: String.raw`\begin{aligned}
\text{three roots:}\quad & Z_{L} = \min\{Z_k > B\},\qquad Z_{V} = \max\{Z_k\}\\[6pt]
\text{named phase past its spinodal:}\quad & Z_{\mathrm{pseudo}} = B\,u_{s}
  = \frac{P\,b\,u_{s}}{R\,T},\qquad \beta = h(u_{s})
\end{aligned}`,
    where: [
      { sym: "Z_{L}", means: "The root returned under the liquid label.", unit: "dimensionless" },
      { sym: "Z_{V}", means: "The root returned under the vapour label.", unit: "dimensionless" },
      { sym: "Z_k", means: "One of the real roots of the cubic at the given "
          + "temperature and pressure.", unit: "dimensionless" },
      { sym: "Z_{\\mathrm{pseudo}}", means: "The value returned for a named phase "
          + "past its spinodal: an extrapolation, flagged, and a state of neither phase.",
        unit: "dimensionless" },
      { sym: "u_{s}", means: "The reduced volume of the named phase's spinodal at "
          + "this temperature: the smaller solution for a liquid, the larger for a "
          + "vapour.", unit: "dimensionless" },
    ],
    note: "Which phase is present at given conditions is decided by the caller of the "
      + "equation of state (a flash, a stability test), never by the root picker.",
  },
];

/** The limits of the chapter, each titled by the quantity or assumption it bounds. */
export const TWO_ROOTS_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "one-fluid-one-cubic",
    title: "One pure fluid, one cubic equation",
    body: "The chapter is propane on Peng-Robinson. Another cubic changes the numbers and "
      + "keeps the structure. A mixture adds composition, and the number of phases then "
      + "follows from the Gibbs energy of the mixture (the tangent-plane stability test), "
      + "a separate subject.",
  },
  {
    id: "cubic-is-not-the-fluid",
    title: "The loop as a property of the model",
    body: "A cubic is fixed by the critical temperature, the critical pressure and "
      + "the acentric factor; its spinodals are an extrapolation of that fit "
      + "into states that are difficult to measure, and its liquid volumes "
      + "are its weakest prediction. The chapter sets the cubic's vapour pressure "
      + "beside the record's correlation, which is another model; measured vapour "
      + "pressures are outside it.",
  },
  {
    id: "no-nucleation",
    title: "Limits of metastability and lifetimes",
    body: "The chapter gives the pressures between which a superheated liquid or a "
      + "subcooled vapour can exist. How far a real one is carried before the new phase "
      + "appears depends on nucleation, surfaces and impurities, which lie outside an "
      + "equation of state.",
  },
  {
    id: "engine-vapour-label-only",
    title: "Vapour label in the engine's scan",
    body: "The engine's property scan publishes the compressibility factor and the molar "
      + "volume under the vapour label, run in the browser, and, in the recorded run, the "
      + "saturation pressure of the cubic. The liquid branch, the middle root and the areas "
      + "are the page's algebra on the same cubic; the saturation pressure, which requires "
      + "both roots, is the check that the two agree.",
  },
];

/** The problems at the end of the chapter, each naming the section it rests on. */
export const TWO_ROOTS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "three-crossings", steps: [1],
    q: "Below the critical temperature, a line of constant pressure can cut the isotherm of a cubic equation of state three times. What are the three crossings?",
    options: [
      "Three different fluids",
      "A liquid-like volume, a vapour-like volume, and a middle one on the part where pressure rises with volume",
      "The solid, the liquid and the vapour",
      "Three numerical errors of the solver",
    ],
    correct: 1,
    feedback: "The attraction term gives the subcritical isotherm a minimum and a maximum; "
      + "the smallest root is dense, the largest is light, and the middle one lies where "
      + "the slope is positive (Isotherm of a cubic equation of state; Spinodals).",
  },
  {
    id: "why-unstable", steps: [2],
    q: "Why is a state between the two spinodals never observed as one homogeneous phase?",
    options: [
      "Its temperature is above the critical temperature",
      "There the pressure rises as the volume grows, so a small compression lowers the pressure and grows",
      "Its compressibility factor is above one",
      "The equation of state is undefined there",
    ],
    correct: 1,
    feedback: "A positive slope of the isotherm means the fluid offers no resistance to a "
      + "disturbance of its density: it separates into a denser and a lighter part "
      + "(Spinodals).",
  },
  {
    id: "maxwell", steps: [3],
    q: "What distinguishes the saturation pressure among all the pressures that cut the loop three times?",
    options: [
      "It is the average of the two spinodal pressures",
      "It is the pressure at which the liquid root and the vapour root have the same fugacity, and the line encloses two equal areas with the loop",
      "It is the pressure at which the middle root vanishes",
      "It is the pressure at which Z equals one",
    ],
    correct: 1,
    feedback: "Coexistence requires equal chemical potential; the integral of v dP "
      + "along the loop between the two roots is then zero, which is the equality "
      + "of the two areas (Saturation pressure of the equation of state).",
  },
  {
    id: "superheated", steps: [4],
    q: "A liquid is held at a pressure below its saturation pressure and above the liquid spinodal pressure. What is its state?",
    options: [
      "A stable liquid",
      "A superheated liquid: mechanically stable, with a higher fugacity than the vapour, so it boils once a vapour nucleus forms",
      "An unstable state of zero lifetime",
      "A supercritical fluid",
    ],
    correct: 1,
    feedback: "Between saturation and spinodal the slope of the isotherm is still "
      + "negative, so the state resists small disturbances; the other phase has the lower "
      + "fugacity and must first nucleate (Metastable states).",
  },
  {
    id: "engine-root", steps: [5],
    q: "The engine is asked for the vapour compressibility factor at a pressure above the saturation pressure and below the vapour spinodal pressure. What does it return?",
    options: [
      "The liquid root, since the liquid is the stable phase",
      "The largest root: the metastable vapour, since the picker returns the root of the phase it was asked for",
      "An error",
      "The average of the liquid and vapour roots",
    ],
    correct: 1,
    feedback: "The picker takes the phase as an argument and returns the largest "
      + "root for a vapour; an equilibrium calculation needs each phase's own "
      + "root at trial conditions, and which phase is present is decided by the caller "
      + "(Root selection in the engine).",
  },
  {
    id: "pseudo-root", steps: [5],
    q: "Above the vapour spinodal pressure the cubic has one real root, on the liquid side. What does the engine return under the vapour label, and how is it reported?",
    options: [
      "The liquid root, silently",
      "A pseudo-root, the vapour spinodal volume held as the pressure rises, flagged and announced once in the run",
      "Zero",
      "The ideal gas value Z = 1",
    ],
    correct: 1,
    feedback: "The liquid's root under the vapour label would make the two "
      + "phases identical; the engine returns the vapour spinodal volume, sets "
      + "the pseudo flag and prints an advisory, so the extrapolation is visible "
      + "(Root selection in the engine).",
  },
];
