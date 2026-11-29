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
  The McCabe-Thiele lesson, as DATA.

  The tool that renders it is defined inline in MethodsWorkspace.tsx (it takes
  the catalogue, the local UNIFAC map and the case-local component files as
  props, and shares HandOffFooter with its neighbours there).  The prose lives
  here instead so a test can reach it: prose is the part of a tool that rots
  with nothing failing, and an argument held as data can be asserted to still
  run end to end.

  THE ORDER IS THE POINT.  The flash tool teaches ONE step -- a balance line
  meeting an equilibrium curve.  This is that step repeated, so it opens by
  saying so rather than starting from a staircase the reader has no reason to
  expect.  Everything after it is the consequence of a column having TWO
  halves and therefore two balances.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The ten-minute lead (C535).  Every number is the hand arithmetic of the
 *  page's own formulas on a constant relative volatility of 2.5, re-checked
 *  against gui/src/case/mccabeThiele.ts's staircase walk (N = 11, 12, 15 for
 *  R = 2, 1.65, 1.3).  The diagram itself draws the ENGINE's curve, so its
 *  readout differs a little: the lead says so. */
export const MCCABE_LEAD: { question: string; idea: string; number: string } = {
  question: "A column has to split a two-component mixture into a top "
    + "product and a bottom product of stated purity.  How many equilibrium "
    + "stages does it need, and how does that number depend on how much "
    + "liquid you send back down the column?",
  idea: "One stage is the flash you have already drawn.  A column stacks "
    + "them, and because the feed splits it in two halves, each half has "
    + "its own straight material-balance line (an operating line).  The "
    + "reflux ratio R, the liquid sent back per mole of top product, moves "
    + "those lines.  A staircase drawn between them and the equilibrium "
    + "curve (the vapour composition that goes with each liquid "
    + "composition) counts the stages.  Below a smallest R, the minimum "
    + "reflux R_min, the staircase never gets there.",
  number: "Benzene/toluene as a constant relative volatility of 2.5 "
    + "(relative volatility: the ratio of the two components' K-values, so "
    + "y*/(1 − y*) = 2.5 x/(1 − x), with x the benzene fraction in the "
    + "liquid and y* in the vapour in equilibrium with it), feed 50 mol % "
    + "benzene as saturated liquid, products at 95 % and 5 %.  By hand: "
    + "y* at the feed = 0.714.  The operating line that touches the curve "
    + "there gives R_min = (0.95 − 0.714)/(0.714 − 0.5) = 1.10.  Total "
    + "reflux (all the top liquid returned, no product drawn) needs "
    + "ln(19 × 19)/ln 2.5 = 6.4, so 7 stages at least (Fenske, step 4).  "
    + "At R = 2 (1.8 R_min) the staircase has 11 stages, at R = 1.65 "
    + "(1.5 R_min) 12, at R = 1.3 15: the closer to R_min, the more "
    + "stages.  (The diagram draws the engine's own curve, not a constant "
    + "2.5, so its readout differs a little.)",
};

export const MCCABE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "You have already drawn one of these",
    body: "Here x is the mole fraction of the more volatile component in "
      + "the liquid and y the same in the vapour.  The equilibrium curve "
      + "y*(x) gives the vapour composition in equilibrium with a liquid of "
      + "composition x.  A flash is one equilibrium stage: a balance line "
      + "meeting that curve, and the intersection is the answer.  A column is "
      + "a stack of those stages, each taking liquid from the one above and "
      + "vapour from the one below.  The staircase in the diagram that "
      + "follows is not a new idea: it is the flash construction walked "
      + "repeatedly.  Every corner of it is one of two things you already "
      + "know.  A horizontal move to the curve is the equilibrium relation of "
      + "one ideal stage: the vapour and liquid leaving it are in equilibrium.  "
      + "A vertical move to a line is the material balance carrying you to "
      + "the next stage.  What we still need is the balance line itself, and "
      + "a column has more than one.",
  },
  {
    n: 2,
    title: "Two operating lines, because the column has two halves",
    body: "The balance line changes where the feed enters.  The condenser at "
      + "the top turns the rising vapour into liquid; "
      + "part is drawn off as the distillate D (the top product) and the rest "
      + "is returned as reflux L.  The reboiler at the bottom boils part of "
      + "the bottom liquid back as vapour and draws off the rest as the "
      + "bottoms B.  Above the feed, the liquid running down is the reflux.  "
      + "Below it, the liquid is that reflux plus the liquid the feed brings "
      + "(how much, step 3 says).  "
      + "The two halves therefore obey different material balances, and each "
      + "gets its own line.  The reflux ratio R = L/D is what sets the slope "
      + "of the upper one, which is why turning R moves the staircase.  "
      + "The two lines meet on a line that the feed fixes.",
    derivation: [
      { step: "Cut the column anywhere above the feed and write a balance on "
          + "the more volatile component over the envelope containing the "
          + "cut, the condenser and the top product.  Vapour V rises past "
          + "the cut carrying y; liquid L falls past it carrying x; D leaves "
          + "at x_D.",
        eq: String.raw`V\, y_{n+1} = L\, x_n + D\, x_D`},
      { step: "Divide by V to get y on its own.  Nothing has been assumed "
          + "yet — this is exact for any column.",
        eq: String.raw`y_{n+1} = \frac{L}{V}\,x_n + \frac{D}{V}\,x_D`},
      { step: "Spend the assumption.  Constant molar overflow says L and V "
          + "do not change from tray to tray within a section, so L/V is one "
          + "number and the relation is a straight line.  This is the whole "
          + "reason the method can be drawn rather than solved.", eq: "" },
      { step: "Now write both in terms of R = L/D, which is the knob an "
          + "operator actually turns.  A total balance on the same envelope "
          + "gives V = L + D, so",
        eq: String.raw`\frac{L}{V} = \frac{L}{L+D} = \frac{R}{R+1} \qquad \text{and} \qquad \frac{D}{V} = \frac{1}{R+1}`},
      { step: "Substitute.  The rectifying operating line falls out, and "
          + "notice it passes through (x_D, x_D) for every R — which is why "
          + "turning the reflux pivots it about that point on the diagonal.",
        eq: String.raw`y = \frac{R}{R+1}\,x + \frac{x_D}{R+1}`},
      { step: "Below the feed the same cut is made downward, over the "
          + "envelope containing the reboiler and the bottoms.  The bar "
          + "marks the section, not an average: the feed has changed both "
          + "flows.",
        eq: String.raw`\begin{aligned}
\bar V\, y_{m+1} &= \bar L\, x_m - B\, x_B\\[4pt]
y &= \frac{\bar L}{\bar V}\,x - \frac{B}{\bar V}\,x_B
\end{aligned}`},
      { step: "In the engine the stripping line is not asked for as an "
          + "input at all.  It is determined: the line through (x_B, x_B) "
          + "and the point where the rectifying line meets the q-line, so it "
          + "pivots about the bottoms as R and q move.  For given feed and "
          + "products, two lines with one degree of freedom: R." },
    ],
    formula: String.raw`\begin{aligned}
\text{rectifying:}\quad y &= \frac{R}{R+1}\,x + \frac{x_D}{R+1}\\[4pt]
\text{stripping:}\quad y &= \frac{\bar L}{\bar V}\,x - \frac{B}{\bar V}\,x_B
\end{aligned}`,
    where: [
      { sym: "x", means: "mole fraction of the more volatile component in the "
        + "liquid on a tray" },
      { sym: "y", means: "mole fraction of the same component in the vapour "
        + "leaving that tray" },
      { sym: "R", means: "the reflux ratio L/D — liquid returned to the "
        + "column per mole of distillate taken off" },
      { sym: "x_D", means: "composition of the distillate, the product leaving "
        + "the top" },
      { sym: "x_B", means: "composition of the bottoms, the product leaving "
        + "the reboiler" },
      { sym: "B", means: "molar flow of bottoms", unit: "mol/s" },
      { sym: "L", means: "liquid molar flow in the rectifying section, above "
        + "the feed", unit: "mol/s" },
      { sym: "V", means: "vapour molar flow in the rectifying section",
        unit: "mol/s" },
      { sym: "F", means: "molar flow of feed entering the column",
        unit: "mol/s" },
      { sym: "D", means: "molar flow of distillate leaving the top",
        unit: "mol/s" },
      { sym: "x_n", means: "liquid leaving tray n in the rectifying section, "
        + "trays counted down from the top" },
      { sym: "y_{n+1}", means: "vapour rising to tray n from the tray below "
        + "it.  The offset is the whole point of the balance: the vapour "
        + "arriving at a tray came from the one beneath, and it is that pair "
        + "-- not two streams on one tray -- that the operating line relates" },
      { sym: "x_m", means: "the same as x_n, in the stripping section below "
        + "the feed" },
      { sym: "y_{m+1}", means: "the stripping section's counterpart to "
        + "y_{n+1}" },
      { sym: "\\bar L,\\ \\bar V",
        means: "the same two flows below the feed.  The bar "
        + "marks a section, not an average — the feed changes both, which is "
        + "why the column needs two operating lines and not one" },
    ],
    note: "Both lines are straight, and that is an assumption, not a fact "
      + "(see the limits at the foot of this page).",
  },
  {
    n: 3,
    title: "The q-line: what the feed's condition does to the column",
    body: "The two operating lines meet on a third, fixed by the feed alone: "
      + "how much of it arrives as liquid.  q is the heat needed to bring one "
      + "mole of feed to saturated vapour, over the molar latent heat, so "
      + "q = 1 is a saturated liquid and q = 0 a saturated vapour.  Its slope "
      + "is q/(q−1), which is why a saturated-liquid feed gives a vertical "
      + "q-line and a saturated vapour a horizontal one.  Feed condition is "
      + "a design variable, not a given: it moves the intersection, and "
      + "with it the stage count.  Next: how R trades against stages.",
    derivation: [
      { step: "q is defined as the heat needed to bring one mole of feed to "
          + "saturated vapour, divided by the molar latent heat.  Read off "
          + "the consequences: a saturated liquid feed needs a full latent "
          + "heat, so q = 1; a saturated vapour needs none, so q = 0; a "
          + "sub-cooled liquid needs more than one, so q > 1.", eq: "" },
      { step: "What the feed does to the internal flows follows directly "
          + "from that definition — the liquid gains qF and the vapour "
          + "(1 − q)F.  Between 0 and 1, q is the liquid fraction of the "
          + "feed; outside that range it is not a fraction at all — a "
          + "sub-cooled feed (q > 1) also condenses vapour on the feed "
          + "stage, and a superheated one (q < 0) evaporates liquid.",
        eq: String.raw`\bar L = L + q\, F \qquad V = \bar V + (1 - q)\, F`},
      { step: "Subtract the two operating-line balances, one from the "
          + "other, and use the overall balance F·z_F = D·x_D + B·x_B.  "
          + "Every term in x_D and x_B cancels.",
        eq: String.raw`(V - \bar V)\, y = (L - \bar L)\, x + F\, z_F`},
      { step: "Substitute the two flow relations above.  This is the q-line: "
          + "the locus of every point where the two operating lines can "
          + "meet, fixed by the feed alone and by neither product.",
        eq: String.raw`y = \frac{q}{q-1}\,x - \frac{z_F}{q-1}`},
      { step: "Two readings worth having.  It passes through (z_F, z_F) for "
          + "every q, so changing the feed's thermal state rotates it about "
          + "that point on the diagonal; and at q = 1 the slope is "
          + "infinite, which is why a saturated-liquid feed gives a vertical "
          + "q-line — the engine tests for it and handles it apart rather "
          + "than dividing by zero." },
    ],
    formula: String.raw`\text{q-line:}\quad y = \frac{q}{q-1}\,x - \frac{z_F}{q-1}`,
    where: [
      { sym: "q", means: "the feed thermal condition — moles of liquid added "
        + "to the stripping section per mole of feed.  1 for a saturated "
        + "liquid, 0 for a saturated vapour, above 1 for a sub-cooled "
        + "liquid.  Not the adsorbed loading that adsorption calls q: same "
        + "letter, no relation" },
      { sym: "z_F", means: "composition of the feed" },
    ],
    note: "q > 1 subcooled liquid, q = 1 saturated liquid, 0 < q < 1 partly "
      + "vaporised, q = 0 saturated vapour, q < 0 superheated vapour.",
  },
  {
    n: 4,
    title: "Two limits bracket every real column",
    body: "Total reflux (R → ∞) collapses both operating lines onto the "
      + "diagonal.  The staircase is then as wide as it can be and you get "
      + "the minimum number of stages, with zero net product: R = L/D "
      + "diverges because D → 0.  For a constant relative "
      + "volatility α that minimum is Fenske's N_min, the formula below.  "
      + "Minimum reflux (R → R_min) is the opposite: the operating "
      + "line touches the equilibrium curve, usually where the q-line meets "
      + "it, or at a tangent on a curve that bulges, as ethanol/water does.  "
      + "For a saturated-liquid feed that point is at the feed, and "
      + "R_min = (x_D − y*_F)/(y*_F − z_F), with y*_F the equilibrium vapour "
      + "at the feed composition z_F.  "
      + "At that pinch the steps become infinitely small, so you need "
      + "infinitely many.  "
      + "That answers the question: N runs from N_min at total reflux to "
      + "infinity at R_min, and designs usually sit at R ≈ 1.1 to 1.5 × "
      + "R_min, trading tray cost against reboiler duty.  Step 5 adds what "
      + "can stop the construction altogether.",
    formula: String.raw`\begin{aligned}
N_\mathrm{min} \text{ at } R \to \infty \qquad &\cdot \qquad N \to \infty \text{ at } R \to R_\mathrm{min}\\[4pt]
N_\mathrm{min} &= \frac{\ln\!\left[\dfrac{x_D}{1-x_D}\,\dfrac{1-x_B}{x_B}\right]}{\ln\alpha}
\end{aligned}`,
    where: [
      { sym: "N", means: "number of equilibrium stages — ideal ones; a real "
        + "column needs more" },
      { sym: "\\alpha", means: "relative volatility, the ratio of the two "
        + "components' K-values; Fenske's formula takes it as constant over "
        + "the column" },
      { sym: "N_\\mathrm{min}",
        means: "the fewest stages that can make the separation, "
        + "reached at total reflux (Fenske)" },
      { sym: "R_\\mathrm{min}",
        means: "the smallest reflux ratio that can make it, "
        + "needing infinitely many stages" },
    ],
    note: "Neither is buildable, and that is what makes them useful: every "
      + "real design sits between them.",
  },
  {
    n: 5,
    title: "And what stops it working",
    body: "Raising R buys stages only while the staircase can still step.  "
      + "Where the equilibrium curve crosses the diagonal, y* = x: a "
      + "vapour with the same composition as its liquid.  No staircase can "
      + "step past that point, because a step needs the curve and the "
      + "diagonal to be apart.  That is an azeotrope, and the construction "
      + "failing there is not a numerical problem: it is the physics saying "
      + "this separation cannot be done by ordinary distillation at this "
      + "pressure.  The usual answers are to change the pressure (which "
      + "moves the azeotrope, and sometimes removes it), add an entrainer, "
      + "or use something other than distillation.  Try ethanol/water in "
      + "the pair selectors above and watch the staircase run into the wall.",
  },
];

export const MCCABE_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "where-in-code",
    title: "Where the lines are computed.",
    body: "The stripping line is strippingLine and the q-line, with its "
      + "vertical case at q = 1, is qLine, both in gui/src/case/mccabeThiele.ts; "
      + "the equilibrium curve itself is a choupoProps run, and the page only "
      + "does the geometry on it.  The diagram's controls call the bottoms "
      + "composition x_W where this text calls it x_B.",
  },
  {
    id: "cmo",
    title: "The operating lines are straight only because of an assumption.",
    body: "Constant molar overflow: every mole of vapour that condenses "
      + "boils a mole of liquid, so the molar flows are constant in each "
      + "section. It holds when the two components have similar molar latent "
      + "heats and the column is near-adiabatic. Where it does not, the "
      + "balances still hold but the lines curve, and this construction "
      + "quietly stops being exact.",
  },
  {
    id: "ideal-stages",
    title: "The steps are ideal stages, not trays you can buy.",
    body: "Each step assumes the vapour leaving is in equilibrium with the "
      + "liquid leaving. A real tray is not, and the gap is the tray "
      + "efficiency — commonly 60-80 %, so the tray count is larger than the "
      + "step count, often by half again.  This diagram does carry it: the "
      + "E_MV knob pulls a pseudo-equilibrium curve down towards the "
      + "operating line and the tray steps go to it, so the staircase then "
      + "counts actual trays; the partial reboiler (and a partial "
      + "condenser) is an equilibrium stage, not a tray, and still steps "
      + "to the true curve.  What it "
      + "cannot do is tell you the number — E_MV is a value you supply (or "
      + "estimate, e.g. by O'Connell), never one the thermodynamics hands "
      + "you.",
  },
  {
    id: "binary",
    title: "Binary only, like the flash before it.",
    body: "The whole construction lives in an x-y plane, which exists "
      + "because there are two components and the second composition is one "
      + "minus the first. With three there is no such plane, and a "
      + "multicomponent column is solved as equations — Choupo's own "
      + "distillationColumn does exactly that, stage by stage.",
  },
  {
    id: "one-pressure",
    title: "One equilibrium curve, at one pressure.",
    body: "The engine computes y*(x) at the pressure you set, and the whole "
      + "staircase is drawn on it. A real column has a pressure profile — "
      + "the reboiler sits above the condenser by the pressure drop of every "
      + "tray between them — so its equilibrium curve is different at every "
      + "stage.",
  },
  {
    id: "total-reflux",
    title: "Total reflux is a limit of the ratio, not of the duty.",
    body: "R = L/D diverges at total reflux because D goes to zero: with no "
      + "feed and no draw, the reboiler and the condenser still run at a "
      + "finite duty.",
  },
  {
    id: "stage-count",
    title: "Which stages N counts, and where the construction stops.",
    body: "With the default total condenser, the staircase walks from the "
      + "distillate to the bottoms and every step is an equilibrium stage, "
      + "the last one being the partial reboiler; the total condenser is "
      + "not a stage.  Switch to a partial condenser and the staircase does "
      + "not change: its first step, from the distillate, is the condenser, "
      + "so N stays and one fewer of the steps is a tray.  Check that "
      + "convention before comparing N with "
      + "another count digit by digit.  The construction also has edges "
      + "where it gives no finite N at all: at or below the minimum reflux "
      + "the staircase pinches, and across an azeotrope between the two "
      + "products it cannot step — the diagram then shows infinity rather "
      + "than a number.",
  },
];

/** The questions at the foot of the page (DEV.md 4c C158): drafts for
 *  Vitor's review, each testing a step above and naming it. */
export const MCCABE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "horizontal-step", steps: [1],
    q: "In the staircase, what does one horizontal move from the operating "
      + "line to the equilibrium curve stand for?",
    options: [
      "The material balance carrying you to the next stage",
      "The equilibrium relation on one ideal stage: the leaving vapour and "
        + "liquid are in equilibrium",
      "One real tray, with its efficiency already in it",
      "The pressure drop across one tray",
    ],
    correct: 1,
    feedback: "Horizontal is the equilibrium relation: on an ideal stage "
      + "the vapour and the liquid that leave it are in equilibrium.  "
      + "Vertical is the operating-line relation — the material balance "
      + "between passing streams, linear because of constant molar "
      + "overflow.  A full graphical step is one horizontal plus one "
      + "vertical move — the flash construction, walked (step 1).  The "
      + "stage is ideal: a real tray falls short of equilibrium, and the "
      + "E_MV knob is how this diagram counts real trays instead.",
  },
  {
    id: "why-straight", steps: [2],
    q: "Why are the two operating lines straight?",
    options: [
      "Because a material balance is linear, so it is a straight line for any column",
      "Because the equilibrium curve is nearly straight in each section",
      "Because constant molar overflow keeps L/V the same on every stage of a section",
      "Because the reflux ratio is held constant by the operator",
    ],
    correct: 2,
    feedback: "The balance V y = L x + D x_D is exact for any column, and it "
      + "relates y to x through L/V.  It becomes a straight line only when L/V "
      + "is one number in each section, which is the constant-molar-overflow "
      + "assumption the derivation spends in step 2.  Where the two latent "
      + "heats differ the balances still hold and the lines curve.",
  },
  {
    id: "q-line", steps: [3],
    q: "The feed arrives as a saturated liquid.  What does its q-line look like?",
    options: [
      "Vertical, through (z_F, z_F)",
      "Horizontal, through (z_F, z_F)",
      "The diagonal y = x itself",
      "A line through the distillate point (x_D, x_D)",
    ],
    correct: 0,
    feedback: "A saturated liquid needs a full latent heat to vaporise, so "
      + "q = 1 and the slope q/(q − 1) is infinite: the q-line is vertical.  "
      + "A saturated vapour (q = 0) gives a horizontal one, and every q-line "
      + "passes through (z_F, z_F), so changing the feed's condition rotates "
      + "it about that point (step 3).  It is fixed by the feed alone, by "
      + "neither product.",
  },
  {
    id: "reflux-limits", steps: [4],
    q: "What do the two limits, total reflux and minimum reflux, give you?",
    options: [
      "Total reflux the most stages, minimum reflux the fewest",
      "Total reflux the cheapest column to build and run",
      "Minimum reflux the operating point a good design aims at",
      "Total reflux the fewest stages (and no product); minimum reflux "
        + "infinitely many (and the least energy)",
    ],
    correct: 3,
    feedback: "At total reflux both operating lines fall on the diagonal and "
      + "the staircase is as wide as it can be: the minimum number of stages, "
      + "with zero net product.  R = L/D diverges because D → 0, not "
      + "because the duties do — the reboiler and the condenser can run at "
      + "finite duty with nothing drawn off.  Equivalently, for a fixed "
      + "production the limiting design needs unbounded reflux and boil-up "
      + "per unit of product.  At minimum reflux the "
      + "operating line touches the curve and the steps shrink to nothing at "
      + "the pinch.  Neither is buildable; every real design sits between "
      + "them (step 4).",
  },
  {
    id: "azeotrope", steps: [5],
    q: "On ethanol/water the staircase stops where the equilibrium curve "
      + "crosses the diagonal.  What has it met?",
    options: [
      "A numerical failure that more points on the curve would cure",
      "An azeotrope: ordinary distillation cannot pass it at this pressure",
      "The minimum-reflux pinch, cured by raising the reflux ratio",
      "The feed stage",
    ],
    correct: 1,
    feedback: "There y* = x — a vapour of the same composition as its "
      + "liquid — and a step needs the curve and the diagonal apart.  The "
      + "construction failing there is the physics, not the numerics, and "
      + "more reflux does not help: it is not a pinch of the operating line.  "
      + "The usual answers are another pressure, an entrainer, or another "
      + "separation (step 5).",
  },
];
