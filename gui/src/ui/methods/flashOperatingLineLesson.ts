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
  The flash lesson, as DATA: the ten-minute lead, the four steps, the limits
  and the quiz of FlashOperatingLineTool.  Prose is the part of a tool that
  rots with nothing failing; held as data it can be asserted to still run
  end to end, and its equations are read by the LaTeX and symbol gates.

  Every number was read from the witness before it was written:
    equilibrium table   tutorials/props/molecular/flash01_operating_line
                        (propertyScan1D, 51 rows, Raoult, 1 bar)
    the engine's flash  tutorials/steady/flash/flash01_benzene_toluene
                        (370 K, 1 bar, z = 0.40, V/F = 0.304)
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The ten-minute lead: the question, the one idea, one number this page
 *  produces (z = 0.40 at 1 bar, V/F = 0.304: the construction lands at
 *  x = 0.334, y = 0.551, T = 370.0 K, between a bubble point of 367.8 K and a
 *  dew point of 374.2 K; measured on this witness's own 51-row table). */
export const FLASH_LEAD: { question: string; idea: string; number: string } = {
  question: "A liquid that is 40 mol % benzene and 60 mol % toluene is heated "
    + "until part of it boils in a drum.  What do the vapour and the liquid "
    + "leaving it contain, and how much of each is there?",
  idea: "Two facts hold at once and each is a curve on one diagram.  "
    + "Equilibrium says what vapour a given liquid makes (the equilibrium "
    + "curve).  The material balance says the feed is shared out between "
    + "the two products (a straight line, the operating line).  Where the "
    + "two cross is the flash.",
  number: "The drum is at 1 bar and the feed is z = 0.40, its benzene mole "
    + "fraction.  Let the fraction of the feed that leaves as vapour be "
    + "V/F = 0.304 (the value the engine's own flash returns at 370 K).\n\n"
    + "The crossing is then at x = 0.334 in the liquid and y = 0.551 in the "
    + "vapour (the benzene mole fractions of the two products), at 370.0 K, "
    + "inside the band between this feed's bubble point (367.8 K) and its "
    + "dew point (374.2 K), both defined in step 2.",
};

/** The lesson, as data, so a test can assert the argument still runs end to
 *  end.  Prose is the part of a tool that rots with nothing failing. */
export const FLASH_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "One stage, and everything else is this repeated",
    body: "Heat a liquid mixture until part of it boils, let the two phases "
      + "come to equilibrium (they stop exchanging material and heat, so "
      + "each has a fixed composition), and take them away separately.  That "
      + "is a flash: the simplest separation there is, and one drum on a "
      + "P&ID.\n\nEverything harder — a column, an absorber, an extraction "
      + "cascade — is this same step performed again and again, so it is "
      + "worth being able to draw it first.\n\nTwo words "
      + "first.  A mole fraction is the moles of one component divided by "
      + "the moles of everything in that stream; this page follows the "
      + "more volatile component of a pair, the one that boils at the lower "
      + "temperature when pure (benzene, about 353 K at 1 bar, against about "
      + "383 K for toluene).\n\nAnd the vapour fraction ψ is the moles of "
      + "vapour made per mole of feed: 0 means nothing has boiled, 1 means "
      + "everything has.  Two facts fix the drum: what the phases can be at "
      + "equilibrium, taken first, and how the feed is shared.",
  },
  {
    n: 2,
    title: "The equilibrium curve, on an x–y diagram",
    body: "An x–y diagram has the liquid mole fraction x of the more "
      + "volatile component along the horizontal axis and the vapour mole "
      + "fraction y it makes in equilibrium along the vertical.  For each x "
      + "the engine computes the equilibrium y, and the line through "
      + "those points is the equilibrium curve y*(x).  It "
      + "depends on the pressure and the mixture, and knows nothing about how "
      + "much feed you have.\n\nThe dashed diagonal y = x is the reference: a "
      + "curve above it means the vapour is richer in the volatile component "
      + "than the liquid it came from, which is what lets a flash separate "
      + "anything.  The relative volatility α measures how far above: it is "
      + "the ratio of the two components' K-values, where a K-value is "
      + "y divided by x for that component.\n\nIf α were 1 the curve would lie "
      + "on the diagonal and no boiling could separate the pair.  Two "
      + "temperatures belong to a feed of composition z: the bubble point, where a liquid "
      + "of that composition first makes a bubble of vapour, and the dew "
      + "point, where a vapour of that composition first makes a drop of "
      + "liquid.  Only between them is the feed part liquid and part vapour, "
      + "so only there is there a flash to draw.",
    formula: String.raw`\alpha = \frac{y/x}{(1-y)/(1-x)}`,
    where: [
      { sym: "\\alpha", means: "relative volatility of the more volatile component over the other" },
      { sym: "x", means: "mole fraction of the more volatile component in the liquid" },
      { sym: "y", means: "mole fraction of the more volatile component in the vapour" },
    ],
  },
  {
    n: 3,
    title: "The balance is a straight line, and it pivots on the feed",
    body: "Equilibrium alone does not fix the answer: the feed must also "
      + "be shared out.  Whatever leaves as liquid plus whatever leaves as "
      + "vapour is what came in, in total and for each component.  Here, for "
      + "a binary at a fixed pressure and a vapour fraction you will set "
      + "below, the balance and the curve together give one answer (Limits says when that holds).\n\nDivide the component balance by F "
      + "and the result is a straight line on the x–y diagram, called the "
      + "operating line.  Two properties matter.  It "
      + "passes through (z, z), a point on the diagonal, no matter what ψ "
      + "is: the line pivots about the feed.  And its slope is −L/V, the "
      + "ratio of liquid to vapour.",
    derivation: [
      { step: "Total balance: feed equals liquid plus vapour, then divide by F.", eq: String.raw`F = L + V \;\Rightarrow\; 1 = (1-\psi) + \psi` },
      { step: "Balance on the more volatile component, divided by F.", eq: String.raw`F\,z = L\,x + V\,y \;\Rightarrow\; z = (1-\psi)\,x + \psi\,y` },
      { step: "Solve for y: the line.", eq: String.raw`y = -\frac{1-\psi}{\psi}\,x + \frac{z}{\psi}` },
    ],
    formula: String.raw`y = -\frac{1-\psi}{\psi}\,x + \frac{z}{\psi} \qquad \text{through } (z,\,z),\ \text{slope } -L/V`,
    where: [
      { sym: "F", means: "molar flow of feed", unit: "mol/s" },
      { sym: "L", means: "molar flow of liquid leaving", unit: "mol/s" },
      { sym: "V", means: "molar flow of vapour leaving", unit: "mol/s" },
      { sym: "z", means: "mole fraction of the more volatile component in the feed" },
      { sym: "x", means: "mole fraction of the more volatile component in the liquid" },
      { sym: "y", means: "mole fraction of the more volatile component in the vapour" },
      { sym: "\\psi", means: "vapour fraction V/F" },
    ],
    note: "ψ → 0 turns it vertical (nothing has boiled: the liquid is the "
      + "feed — the bubble point).  ψ → 1 turns it horizontal (everything has "
      + "boiled: the vapour is the feed — the dew point).  Between those two "
      + "the line sweeps out every split the drum can produce.  The line and the "
      + "curve now share one diagram, so the answer is where they meet.",
  },
  {
    n: 4,
    title: "Where they cross is the answer",
    body: "The intersection of the operating line with the equilibrium curve "
      + "is, on this monotone curve, the only state that satisfies both, so "
      + "it is the flash: read x "
      + "off the horizontal axis for the liquid, y off the vertical for the "
      + "vapour.\n\nAnd the feed pivot splits the segment between them in the "
      + "ratio of the two products — the lever rule, which is the material "
      + "balance read as a length.  That answers the question: the crossing "
      + "gives each product's composition, the lever rule how much of each.  "
      + "What follows checks it and says where it stops.",
    formula: String.raw`\frac{V}{F} = \frac{z - x}{y - x}`,
    where: [
      { sym: "V", means: "molar flow of vapour leaving", unit: "mol/s" },
      { sym: "F", means: "molar flow of feed", unit: "mol/s" },
      { sym: "z", means: "mole fraction of the more volatile component in the feed" },
      { sym: "x", means: "mole fraction of the more volatile component in the liquid" },
      { sym: "y", means: "mole fraction of the more volatile component in the vapour" },
    ],
    note: "This is the Rachford-Rice solution the engine finds numerically, "
      + "read with a ruler; the check below compares the two.",
  },
];

/** The limits, all of them, in one home. */
export const FLASH_LIMITS: readonly LessonLimit[] = [
  {
    id: "binary",
    title: "Binary only. The operating line is a line only for two components.",
    body: "With three or more there is no x–y plane to draw it in, the "
      + "intersection stops being a picture, and Rachford-Rice has to be "
      + "solved as an equation rather than read off a page. Everything about "
      + "the idea survives — equilibrium and the balance, both at once — but "
      + "the construction does not. Do not leave this page thinking a "
      + "multicomponent flash is a drawing.",
  },
  {
    id: "unique",
    title: "One answer is a property of this configuration, not of every flash.",
    body: "A binary at fixed pressure and vapour fraction, with an "
      + "equilibrium curve that rises monotonically, has exactly one state "
      + "satisfying both the balance and the curve.  A non-ideal or "
      + "multiphase mixture can have several, which is why an engine also "
      + "tests the stability of the phases it finds.",
  },
  {
    id: "ideal",
    title: "This pair is ideal and monotone, chosen so the curve does not fight the lesson.",
    body: "Benzene/toluene has no azeotrope: y*(x) stays above the diagonal "
      + "the whole way (the engine's table gives α from about 2.4 to 2.6 at "
      + "1 bar), so the only thing moving is the operating line. A "
      + "real non-ideal pair can cross the diagonal, and there the "
      + "construction still works but the reading changes completely — the "
      + "corpus carries one at props/compare/acetone01_ipa_water_azeotrope, "
      + "whose azeotrope is a published anchor.\n\n(Its sibling "
      + "acetone04_acetone_water_vle is the opposite lesson: acetone/water "
      + "has no azeotrope, and the case exists so a model that invents one "
      + "is caught.)  "
      + "An azeotropic curve is a better second case and a worse first one.",
  },
  {
    id: "interp",
    title: "The construction interpolates LINEARLY between the engine's rows.",
    body: "51 points, straight segments between them, no spline — a spline "
      + "would overshoot near a sharp curvature and invent equilibrium the "
      + "engine never computed. So the sampling is the resolution of every "
      + "number read off this diagram, and the deviation against the engine's "
      + "own flash below is the honest measure of it.",
  },
  {
    id: "isothermal",
    title: "Nothing here is an energy balance.",
    body: "The flash temperature is read off the boiling locus at the "
      + "converged liquid composition; it is not obtained from a duty. A real "
      + "adiabatic flash solves the energy balance simultaneously and lands "
      + "at a different temperature — Choupo has that operation "
      + "(adiabaticFlash), and it is a different question from this one.",
  },
];

/** The questions at the foot of the page (DEV.md 4c C158): drafts for
 *  Vitor's review, each testing a step and naming it. */
export const FLASH_QUIZ: readonly QuizQuestion[] = [
  {
    id: "one-stage", steps: [1],
    q: "Why is the flash worth drawing before a column or an absorber?",
    options: [
      "Everything harder is the same step performed again and again",
      "It is the only separation with equilibrium",
      "It needs no thermodynamics",
      "It is always isothermal",
    ],
    correct: 0,
    feedback: "A flash is one drum on a P&ID: heat part of a liquid to "
      + "boiling, equilibrate and separate the phases (step 1).",
  },
  {
    id: "two-curves", steps: [2],
    q: "Which two statements together fix the flash answer?",
    options: [
      "The equilibrium curve y*(x) and the material balance, neither alone being enough",
      "The energy balance and the momentum balance",
      "The feed temperature and the pressure only",
      "The vapour fraction alone",
    ],
    correct: 0,
    feedback: "Equilibrium knows nothing about how much feed there is, and the "
      + "balance knows nothing about the thermodynamics; together they give "
      + "one answer on a monotone curve (step 2).",
  },
  {
    id: "alpha-one", steps: [2],
    q: "Suppose a mixture's relative volatility were 1 at every composition. What would the equilibrium curve and a flash do?",
    options: [
      "The curve would lie on the diagonal y = x, and boiling would not separate the pair at all",
      "The curve would be vertical and the vapour would be pure",
      "The curve would lie on the x axis and the liquid would be pure",
      "Nothing changes; the relative volatility does not affect the curve",
    ],
    correct: 0,
    feedback: "With alpha = 1 the K-values of the two components are equal, so "
      + "y = x everywhere: the vapour has the liquid's composition (step 2).",
  },
  {
    id: "pivot", steps: [3],
    q: "What happens to the balance line as the vapour fraction changes?",
    options: [
      "It pivots about the feed point (z, z) on the diagonal, with slope -L/V",
      "It moves parallel to itself",
      "It stays fixed",
      "It becomes the equilibrium curve",
    ],
    correct: 0,
    feedback: "As the vapour fraction goes to 0 the line turns vertical (the "
      + "bubble point), and to 1 it turns horizontal (the dew point) "
      + "(step 3).",
  },
  {
    id: "crossing", steps: [4],
    q: "What is read at the crossing of the operating line and the equilibrium curve?",
    options: [
      "The liquid composition x on the horizontal axis and the vapour composition y on the vertical, the same answer as Rachford-Rice",
      "The temperature of the drum",
      "The feed composition",
      "The pressure of the drum",
    ],
    correct: 0,
    feedback: "That intersection is Rachford-Rice solved with a ruler, and the "
      + "feed pivot splits the segment in the ratio of the products, the "
      + "lever rule (step 4).",
  },
];
