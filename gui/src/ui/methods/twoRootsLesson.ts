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
  The "Why does a fluid have two roots?" lesson, as DATA.

  THE TASK, in one sentence: at one temperature and one pressure a cubic
  equation of state can give me a liquid volume and a vapour volume; which of
  them is the fluid, what are the others, and which does the engine take?

  THE ARGUMENT, in five steps.
    1. THE LOOP.  Below the critical temperature the isotherm P(v) of a cubic
       is not monotone, so a horizontal line of pressure can cut it three
       times: three volumes, three roots Z.
    2. THE SPINODALS.  The two turning points of the loop bound the states at
       which the fluid would grow more compressed as its pressure FELL:
       mechanically unstable, never observed.  The engine finds them through
       beta = h(u).
    3. EQUAL AREAS.  Of all pressures that cut the loop three times, one makes
       the liquid and vapour roots equal in fugacity; that is the vapour
       pressure of the model, and it is the pressure whose line cuts two
       equal areas off the loop (Maxwell).
    4. METASTABLE.  Between the saturation volume and the spinodal a root is
       locally stable and globally beaten: superheated liquid, subcooled
       vapour.
    5. WHICH ROOT THE ENGINE TAKES.  The one whose phase the caller NAMED, the
       smallest for a liquid and the largest for a vapour; where the named
       phase has no root, a labelled pseudo-root at that phase's spinodal,
       announced.

  NO NUMBER FROM A RUN IS QUOTED HERE.  The chips, plots and tables carry the
  values (the page's live algebra and the recorded engine run of
  gui/src/case/twoRootsRecorded.json, held together by tests/twoRoots.test.ts).

  ENGINE CLAIMS carry the file and line they were read at, and the test holds
  each to the text it claims (its CLAIMS table).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const TWO_ROOTS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "One temperature, one pressure, three volumes",
    body: "An equation of state gives the pressure of a fluid from its temperature and "
      + "its molar volume. The ideal gas law is one, and at a fixed temperature its "
      + "pressure falls steadily as the volume grows: one pressure, one volume. A "
      + "cubic equation of state adds two corrections, a volume b that the molecules "
      + "themselves occupy and an attraction a between them, and below the critical "
      + "temperature the attraction bends the isotherm into a loop: going from small "
      + "volumes to large ones the pressure falls steeply, rises again, and then "
      + "falls for good. A horizontal line of pressure across that loop cuts the "
      + "curve at three volumes. Written for the compressibility factor Z the same "
      + "statement is a cubic polynomial with three real roots, which is where the "
      + "family takes its name; the engine writes that polynomial once for every "
      + "cubic it carries (CubicEoS.cpp:247-252), with the Peng-Robinson constants "
      + "of PR.cpp:45-46. The smallest volume is a dense fluid, a liquid; the largest "
      + "is a vapour; the middle one is taken up in the next step. The card draws "
      + "the isotherm of propane from the page's own algebra and marks the engine's "
      + "recorded vapour root on it; move the pressure and count the crossings.",
    formula: String.raw`\begin{aligned}
P &= \frac{R\,T}{v - b} - \frac{a(T)}{v^{2} + 2\,b\,v - b^{2}}\\[6pt]
Z &= \frac{P\,v}{R\,T},\qquad A = \frac{a\,P}{(R\,T)^{2}},\qquad B = \frac{b\,P}{R\,T}\\[6pt]
0 &= Z^{3} - (1 - B)\,Z^{2} + (A - 2B - 3B^{2})\,Z - (A\,B - B^{2} - B^{3})
\end{aligned}`,
    where: [
      { sym: "P", means: "Pressure.", unit: "Pa" },
      { sym: "R", means: "The gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "v", means: "Molar volume of the fluid.", unit: "m3/mol" },
      { sym: "b", means: "Co-volume: the molar volume the molecules occupy themselves; "
          + "the isotherm exists only for v above b.", unit: "m3/mol" },
      { sym: "a", means: "Attraction parameter of the cubic, a function of temperature "
          + "fixed by the critical temperature, the critical pressure and the acentric "
          + "factor of the fluid.", unit: "Pa m6/mol2" },
      { sym: "Z", means: "Compressibility factor: the molar volume divided by the "
          + "ideal gas volume at the same temperature and pressure.", unit: "dimensionless" },
      { sym: "A", means: "The attraction parameter made dimensionless with the pressure.",
        unit: "dimensionless" },
      { sym: "B", means: "The co-volume made dimensionless with the pressure; a root "
          + "of the cubic is physical only above B.", unit: "dimensionless" },
    ],
    note: "The polynomial shown is the Peng-Robinson one. The isotherm on the page is "
      + "this equation evaluated in the browser with the engine's constants; the "
      + "markers are the engine's own recorded run.",
  },
  {
    n: 2,
    title: "The spinodals: where the loop turns",
    body: "Follow the loop from the liquid side. The pressure falls as the volume "
      + "grows, as it must: squeeze a fluid and its pressure rises. At the bottom of "
      + "the loop the slope changes sign, and from there to the top of the loop the "
      + "pressure RISES as the volume grows. A fluid in such a state would answer a "
      + "small compression by lowering its pressure, so the compression would "
      + "continue by itself: the state is mechanically unstable and breaks up into "
      + "denser and lighter regions at once. The two turning points, where the slope "
      + "of the isotherm is zero, are the spinodals: the liquid spinodal at the "
      + "minimum and the vapour spinodal at the maximum. The middle root of the "
      + "cubic always lies between them, which is why it is discarded. The engine "
      + "locates the spinodals with one function of the reduced volume u: setting "
      + "the slope to zero gives the reduced attraction beta as a function h of u, "
      + "h has one minimum, and that minimum is the critical point of the cubic "
      + "(CubicEoS.cpp:314-318). Above it, a line of constant beta cuts h twice, at "
      + "the two spinodal volumes; at or below it the isotherm is monotone and the "
      + "question of sides does not arise (CubicEoS.cpp:342). The card shades the "
      + "unstable stretch and prints the two spinodal pressures; at the colder "
      + "isotherms the liquid spinodal pressure is negative, a liquid under tension.",
    formula: String.raw`\begin{aligned}
\left(\frac{\partial P}{\partial v}\right)_{T} &= 0
\;\;\Leftrightarrow\;\;
\beta = h(u) = \frac{(u + \varepsilon)^{2}\,(u + \sigma)^{2}}{(2u + \varepsilon + \sigma)\,(u - 1)^{2}}\\[6pt]
u &= \frac{v}{b} = \frac{Z}{B},\qquad \beta = \frac{a}{b\,R\,T} = \frac{A}{B}
\end{aligned}`,
    where: [
      { sym: "u", means: "Reduced volume: the molar volume in units of the co-volume, "
          + "always above one.", unit: "dimensionless" },
      { sym: "\\beta", means: "Reduced attraction: it grows as the temperature falls, "
          + "and the isotherm has a loop only when it exceeds its critical value.",
        unit: "dimensionless" },
      { sym: "h", means: "The function of the reduced volume that the reduced "
          + "attraction must equal at a spinodal.", unit: "dimensionless" },
      { sym: "\\varepsilon", means: "First constant of the generalised cubic; one "
          + "minus the square root of two for Peng-Robinson.", unit: "dimensionless" },
      { sym: "\\sigma", means: "Second constant of the generalised cubic; one plus "
          + "the square root of two for Peng-Robinson.", unit: "dimensionless" },
    ],
    note: "Mechanical stability is a statement about one homogeneous phase. A state "
      + "can pass it and still be beaten by a split into two phases; that is step 4.",
  },
  {
    n: 3,
    title: "Equal fugacities, equal areas: the vapour pressure of the model",
    body: "Every pressure between the two spinodal pressures gives a liquid root "
      + "and a vapour root. They coexist at only one of those pressures, the one at "
      + "which a mole of fluid has the same chemical potential in either phase, "
      + "which for a pure fluid is the same fugacity coefficient on both roots. "
      + "That pressure is the vapour pressure the equation of state itself "
      + "predicts. Maxwell's construction says the same thing as a picture. Along "
      + "an isotherm the chemical potential changes by the volume times the change "
      + "of pressure; carried along the loop from the liquid root to the vapour "
      + "root at one pressure, the total change must be zero, and that integral is "
      + "the difference of two areas: the area between the line and the loop below "
      + "it, and the area between the loop and the line above it. The line of the "
      + "vapour pressure is the one that makes them equal. The card computes both "
      + "areas in closed form at the pressure on the slider and the difference of "
      + "the two logarithms of the fugacity coefficient; they vanish together. The "
      + "engine does not draw areas: under a package in which one equation of state "
      + "prices both phases it solves a bubble point with the fugacity "
      + "coefficients of the two roots, and the pressure it finds for the pure "
      + "fluid is recorded beside the page's. The component record's own "
      + "vapour-pressure correlation is printed next to both, with the window of "
      + "temperature it was fitted on: the distance between them is the "
      + "disagreement of two models of one fluid, and says nothing against the "
      + "construction.",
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
      { sym: "v_{L}", means: "Molar volume of the saturated liquid: the smallest "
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
      { step: "Coexistence needs the same chemical potential on the two roots, so the "
          + "integral along the isotherm between them is zero.",
        eq: String.raw`\mu_{V} - \mu_{L} = \int_{\text{liquid}}^{\text{vapour}} v\,\mathrm{d}P = 0` },
      { step: "Integrate by parts; the two ends are at the same pressure.",
        eq: String.raw`\int_{\text{liquid}}^{\text{vapour}} v\,\mathrm{d}P = P^{\mathrm{sat}}\,(v_{V} - v_{L}) - \int_{v_{L}}^{v_{V}} P\,\mathrm{d}v = 0` },
    ],
    note: "The integral runs through the unstable stretch of the loop, states the "
      + "fluid never visits. The construction is a property of the model's "
      + "equation, used as a calculation device; the fugacity form needs only the "
      + "two end roots.",
  },
  {
    n: 4,
    title: "Between saturation and spinodal: metastable states",
    body: "The saturation pressure and the spinodal pressures do not coincide, so "
      + "each branch has a stretch that is neither stable nor unstable. Take the "
      + "liquid branch at a pressure below the saturation pressure but above the "
      + "liquid spinodal: the slope of the isotherm is still negative, so the "
      + "liquid resists small disturbances, yet its fugacity is higher than that of "
      + "the vapour root at the same pressure, so boiling would lower the Gibbs "
      + "energy. This is a superheated liquid. It survives until something starts "
      + "a bubble: a rough wall, a dust particle, a dissolved gas; in a clean "
      + "vessel it can be carried well past its boiling point and then boil at "
      + "once. The mirror state on the vapour branch, above the saturation "
      + "pressure and below the vapour spinodal, is a subcooled (supersaturated) "
      + "vapour, the state of the steam in the last stages of a turbine before "
      + "droplets form. The card names the state at the volume you pick: stable, "
      + "metastable or unstable, with the fugacity difference that says which root "
      + "wins. Which root wins is decided by the lower fugacity, and at the "
      + "saturation pressure the two are equal.",
    formula: String.raw`\begin{aligned}
\text{stable against small disturbances:}\quad & \left(\frac{\partial P}{\partial v}\right)_{T} < 0\\[6pt]
\text{the lasting phase at } (T, P):\quad & \text{the root with the lower } \ln\varphi
\end{aligned}`,
    where: [],
    note: "How long a metastable state lasts is a question of nucleation, a rate. "
      + "An equation of state is silent about rates: it gives the limits between "
      + "which the question exists.",
  },
  {
    n: 5,
    title: "Which root the engine takes, and why",
    body: "The engine never asks the cubic for the fluid; it asks for the root of "
      + "a NAMED phase. The root picker takes the phase as an argument "
      + "(CubicEoS.cpp:244-245), and with three real roots it returns the smallest "
      + "above the co-volume for a liquid and the largest for a vapour "
      + "(CubicEoS.cpp:292). It does not compare the Gibbs energies of the roots, "
      + "and the reason is the algorithm it serves: a flash or a column searches "
      + "for the pressure and compositions at which two phases are in equilibrium "
      + "by evaluating BOTH phases at trial conditions that are not yet "
      + "equilibrium, so it needs the liquid's fugacity where the liquid is "
      + "metastable and the vapour's where the vapour is. A picker that returned "
      + "the lower-Gibbs root under both names would make the two phases identical "
      + "and every equilibrium ratio one, the trivial solution. The price is that "
      + "the answer for a named phase is a metastable state whenever the name is "
      + "wrong for the conditions, which the recorded scan shows: the vapour "
      + "label keeps the vapour branch above the saturation pressure. With one "
      + "real root, the picker asks on which side of the loop the root lies "
      + "(CubicEoS.cpp:344-345). If it is the named phase's side, that root is "
      + "returned. If it is the other side, the named phase has stopped existing "
      + "on this isotherm, and the picker returns that phase's spinodal volume as "
      + "a pseudo-root (CubicEoS.cpp:363), flagged, and the run announces it once "
      + "(CubicEoS.cpp:388-394). At the spinodal pressure the pseudo-root equals "
      + "the vanishing root, so the compressibility factor is continuous there, "
      + "and beyond it the density is held: Z then grows in proportion to the "
      + "pressure, the straight stretch at the end of the recorded scan.",
    formula: String.raw`\begin{aligned}
\text{three roots:}\quad & Z_{L} = \min\{Z_k > B\},\qquad Z_{V} = \max\{Z_k\}\\[6pt]
\text{named phase without a root:}\quad & Z_{\mathrm{pseudo}} = B\,u_{s}
  = \frac{P\,b\,u_{s}}{R\,T},\qquad \beta = h(u_{s})
\end{aligned}`,
    where: [
      { sym: "Z_{L}", means: "The root returned under the liquid label.", unit: "dimensionless" },
      { sym: "Z_{V}", means: "The root returned under the vapour label.", unit: "dimensionless" },
      { sym: "Z_k", means: "One of the real roots of the cubic at the given "
          + "temperature and pressure.", unit: "dimensionless" },
      { sym: "Z_{\\mathrm{pseudo}}", means: "The value returned for a named phase "
          + "whose root does not exist at the given state: an extrapolation, "
          + "flagged, not a state of that phase.", unit: "dimensionless" },
      { sym: "u_{s}", means: "The reduced volume of the named phase's spinodal at "
          + "this temperature: the smaller solution for a liquid, the larger for a "
          + "vapour.", unit: "dimensionless" },
    ],
    note: "Holding the density at the spinodal is the engine's own simplification "
      + "of an idea from the literature (see the sources); the derivative of Z in "
      + "pressure jumps there, which the engine's header states.",
  },
];

/** A limit: something the page cannot show, named rather than implied. */
export const TWO_ROOTS_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "one-fluid-one-cubic",
    title: "One pure fluid on one cubic.",
    body: "The page is propane on Peng-Robinson. Another cubic moves the numbers and "
      + "keeps the picture; a mixture adds composition, and the question of which "
      + "phases exist then needs the Gibbs energy of the mixture, the subject of "
      + "the next chapter of this family.",
  },
  {
    id: "cubic-is-not-the-fluid",
    title: "The loop is the model's, not a measurement.",
    body: "A cubic is fixed by the critical temperature, the critical pressure and "
      + "the acentric factor; its spinodals are an extrapolation of that fit "
      + "into states that are hard to measure at all, and its liquid volumes "
      + "are its weakest prediction. The page prints the cubic's vapour pressure "
      + "beside the record's correlation, which is another model; a measured "
      + "vapour pressure is not on the page.",
  },
  {
    id: "no-nucleation",
    title: "Limits of metastability, not lifetimes.",
    body: "The page shows where a superheated liquid or a subcooled vapour can "
      + "exist. How far a real one gets before the new phase appears depends on "
      + "nucleation, surfaces and impurities, none of which an equation of state "
      + "describes.",
  },
  {
    id: "engine-vapour-label-only",
    title: "The recorded engine scan is the vapour label.",
    body: "The property scan publishes the compressibility factor under the vapour "
      + "label and the equation's saturation pressure. The liquid branch, the "
      + "middle root and the areas on the page are the page's algebra on the same "
      + "cubic; the saturation pressure, which needs both roots, is the check "
      + "that the two agree.",
  },
];

/** The questions at the foot of the page, each testing a step and naming it. */
export const TWO_ROOTS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "three-crossings", steps: [1],
    q: "Below the critical temperature, a line of constant pressure can cut the isotherm of a cubic equation of state three times. What are the three crossings?",
    options: [
      "Three different fluids",
      "A liquid-like volume, a vapour-like volume, and a middle one on the stretch where pressure rises with volume",
      "The solid, the liquid and the vapour",
      "Three numerical errors of the solver",
    ],
    correct: 1,
    feedback: "The attraction bends the isotherm into a loop; the smallest root is "
      + "dense, the largest is light, and the middle one sits where the slope has "
      + "the wrong sign (steps 1 and 2).",
  },
  {
    id: "why-unstable", steps: [2],
    q: "Why is a state between the two spinodals never observed as one homogeneous phase?",
    options: [
      "Its temperature is above the critical temperature",
      "There the pressure rises as the volume grows, so any small compression lowers the pressure and feeds itself",
      "Its compressibility factor is above one",
      "The equation of state cannot be evaluated there",
    ],
    correct: 1,
    feedback: "A positive slope of the isotherm means the fluid does not resist a "
      + "disturbance of its density: it separates at once into denser and lighter "
      + "parts (step 2).",
  },
  {
    id: "maxwell", steps: [3],
    q: "What singles out the saturation pressure among all the pressures that cut the loop three times?",
    options: [
      "It is the average of the two spinodal pressures",
      "It is the pressure at which the liquid root and the vapour root have the same fugacity, and the line cuts two equal areas off the loop",
      "It is the pressure at which the middle root vanishes",
      "It is the pressure at which Z equals one",
    ],
    correct: 1,
    feedback: "Coexistence needs equal chemical potential; the integral of v dP "
      + "along the loop between the two roots is then zero, which is the equality "
      + "of the two areas (step 3).",
  },
  {
    id: "superheated", steps: [4],
    q: "A liquid is held at a pressure below its saturation pressure but above the liquid spinodal pressure. What is it?",
    options: [
      "A stable liquid",
      "A superheated liquid: stable against small disturbances, but with a higher fugacity than the vapour, so it boils once a bubble can start",
      "An unstable state that cannot exist for any time",
      "A supercritical fluid",
    ],
    correct: 1,
    feedback: "Between saturation and spinodal the slope of the isotherm is still "
      + "negative, so the state resists small disturbances; it is beaten only by "
      + "the other phase, which must first nucleate (step 4).",
  },
  {
    id: "engine-root", steps: [5],
    q: "The engine is asked for the vapour compressibility factor at a pressure above the saturation pressure but below the vapour spinodal pressure. What does it return?",
    options: [
      "The liquid root, since the liquid is the stable phase",
      "The largest root: the metastable vapour, since the picker returns the root of the phase it was asked for",
      "An error",
      "The average of the liquid and vapour roots",
    ],
    correct: 1,
    feedback: "The picker takes the phase as an argument and returns the largest "
      + "root for a vapour; an equilibrium calculation needs each phase's own "
      + "root at trial conditions, and deciding which phase is present is the "
      + "caller's job (step 5).",
  },
  {
    id: "pseudo-root", steps: [5],
    q: "Above the vapour spinodal pressure the cubic has one real root, on the liquid side. What does the engine return under the vapour label, and how would you know?",
    options: [
      "The liquid root, silently",
      "A pseudo-root, the vapour spinodal volume held as the pressure rises, flagged and announced once in the run",
      "Zero",
      "The ideal gas value Z = 1",
    ],
    correct: 1,
    feedback: "Handing the vapour label the liquid's root would make the two "
      + "phases identical; the engine returns the vapour spinodal volume, sets "
      + "the pseudo flag and prints an advisory, so the extrapolation is visible "
      + "(step 5).",
  },
];
