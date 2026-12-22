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
  mccabeLesson -- the chapter "Binary distillation: the McCabe-Thiele method"
  as DATA (handbook form, C535, docs/design/c535-handbook-chapter.md).

  One section per quantity or method of the construction, each stating the
  relation as the page or the engine evaluates it:

    * the equilibrium curve is a choupoProps run (property y_eq, a bubble
      point per composition, src/propertyOps/PropertyEvaluator.cpp), read by
      linear interpolation (yStar, xForY in gui/src/case/mccabeThiele.ts);
    * the operating lines, the q-line, the staircase, the feed stage, the
      minimum number of stages and the minimum reflux are the page's geometry
      on that curve (rectifyingLine, qLine, feedIntersection, strippingLine,
      buildMccabe, minimumStages, minimumReflux in the same file);
    * the engine's column (src/unitOperations/distillation/
      DistillationColumn.cpp) is a rating calculation; its Wang-Henke and
      `simultaneous` models assume constant molar overflow and its `fullMESH`
      model solves the stage energy balances; its feed quality is the
      enthalpic q (cmoFeedQuality).

  The worked examples are built by the page (McCabeTool.tsx) from the engine's
  runs; no number of a run is typed in this file.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The chapter's opening paragraph: its summary. */
export const MCCABE_OPENING = "The McCabe-Thiele method gives the number of equilibrium stages "
  + "of a column that separates a binary mixture, as a construction in the plane of the liquid "
  + "mole fraction \\(x\\) and the vapour mole fraction \\(y\\) of the more volatile component.  "
  + "Three elements enter it: the equilibrium curve \\(y^*(x)\\) at the column pressure; two "
  + "straight operating lines, the material balances above and below the feed, straight because "
  + "the molar flows are taken as constant in each section (constant molar overflow); and the "
  + "q-line, the locus of their intersection, fixed by the thermal condition \\(q\\) of the feed.  "
  + "Stages are counted by stepping between the curve and the operating lines from the distillate "
  + "composition \\(x_D\\) to the bottoms composition \\(x_B\\).  The reflux ratio "
  + "\\(R = L/D\\) lies between two limits: total reflux, where the lines fall on the diagonal "
  + "and the count is the minimum \\(N_\\mathrm{min}\\), and the minimum reflux "
  + "\\(R_\\mathrm{min}\\), where an operating line touches the curve at a pinch and the count "
  + "is infinite.  In the diagram below the equilibrium curve is the engine's bubble-point "
  + "calculation for the pair, the models and the pressure set in the controls; the lines and "
  + "the staircase are constructed geometrically on that curve.";

/** Headings of the page before it took the handbook form, each with the
 *  heading that now treats its subject: the source of the page's rows in
 *  CHAPTER_ALIASES, and the titles other pages' links were written to. */
export const MCCABE_RENAMED: Readonly<Record<string, string>> = {
  "You have already drawn one of these": "Stepping off stages",
  "Two operating lines, because the column has two halves": "Rectifying and stripping operating lines",
  "The q-line: what the feed's condition does to the column": "q-line and feed condition",
  "Two limits bracket every real column": "Total reflux and the minimum number of stages",
  "And what stops it working": "Azeotrope on the x-y diagram",
  "Now walk it": "Equilibrium curve",
  "The question": "Equilibrium curve",
  "Try it with the engine": "Equilibrium curve",
  "What you see": "Rectifying and stripping operating lines",
  "Why it goes wrong": "Azeotrope on the x-y diagram",
  "Check yourself": "Problems",
};

export const MCCABE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Equilibrium curve",
    body: "\\(x\\) is the mole fraction of the more volatile component in the liquid and "
      + "\\(y\\) its mole fraction in the vapour.  The equilibrium curve \\(y^*(x)\\) at a fixed "
      + "pressure \\(P\\) is the composition of the vapour in equilibrium with a liquid of "
      + "composition \\(x\\) at its {@bubble-point|bubble point}; the temperature varies along the curve, from "
      + "the boiling point of the less volatile component at \\(x = 0\\) to that of the more "
      + "volatile at \\(x = 1\\).  The curve is computed by the engine: one choupoProps run "
      + "sweeps \\(x\\) from 0 to 1 in the set number of points and solves a bubble point at "
      + "each (property y_eq, BubblePoint::compute called from "
      + "src/propertyOps/PropertyEvaluator.cpp), with the activity model and the vapour "
      + "{@equation-of-state|equation of state} of the controls.  Across a liquid-liquid gap the engine returns the "
      + "one vapour composition of the heteroazeotrope.  The construction reads the curve by "
      + "linear interpolation between the engine's points (yStar and its inverse xForY in "
      + "gui/src/case/mccabeThiele.ts), so the number of points is the resolution of every "
      + "result below.",
    formula: String.raw`\alpha = \frac{y^*/(1-y^*)}{x/(1-x)} \qquad\qquad y^* = \frac{\alpha\,x}{1+(\alpha-1)\,x} \quad \text{(constant } \alpha \text{ only)}`,
    where: [
      { sym: "x", means: "mole fraction of the more volatile component in the liquid" },
      { sym: "y", means: "mole fraction of the same component in the vapour" },
      { sym: "y^*", means: "vapour mole fraction in equilibrium with a liquid of composition x "
        + "at its bubble point at the pressure of the diagram" },
      { sym: "\\alpha", means: "{@relative-volatility|relative volatility}, the ratio of the {@k-value|K-values} (y/x) of the "
        + "more volatile and the less volatile component" },
    ],
    note: "The textbook curve of constant relative volatility is the second expression.  The "
      + "engine's curve reduces to it only where \\(\\alpha\\) is the same at every composition; "
      + "Example 1 evaluates \\(\\alpha\\) at three compositions of the curve drawn.  Validity: "
      + "two components, one pressure along the whole curve.",
  },
  {
    n: 2,
    title: "Constant molar overflow",
    body: "A column receives a feed \\(F\\) and delivers a distillate \\(D\\) at the top and a "
      + "bottoms \\(B\\) at the bottom.  The condenser returns part of the overhead as the "
      + "reflux \\(L\\); the reboiler returns part of the bottom liquid as vapour.  Constant "
      + "molar overflow is the assumption that the molar flows of liquid and of vapour are the "
      + "same on every stage of a section: \\(L\\) and \\(V\\) above the feed, \\(\\bar L\\) and "
      + "\\(\\bar V\\) below it.  It follows from the energy balance of a stage when the two "
      + "components have equal molar latent heats, the sensible-heat changes and the heat of "
      + "mixing are negligible beside the {@latent-heat|latent heat}, and the column is adiabatic: each mole of "
      + "vapour condensed on a stage then vaporises one mole of liquid.  With it the energy "
      + "balances leave the calculation and each section is described by one material balance, "
      + "a straight line in the \\(x\\)-\\(y\\) plane.",
    note: "The engine's column (unit distillationColumn, "
      + "src/unitOperations/distillation/DistillationColumn.cpp) makes the same assumption in "
      + "its Wang-Henke model, the default, and in its model simultaneous, and prints it in the "
      + "run log (\"constant molar overflow -- no stage energy balance\"); its model fullMESH "
      + "solves an energy balance on every stage with the stage flows as unknowns.  Example 9 "
      + "runs both on one column.",
  },
  {
    n: 3,
    title: "Rectifying and stripping operating lines",
    body: "An {@operating-line|operating line} relates the compositions of the two streams that pass each other "
      + "between adjacent stages: the liquid leaving stage \\(n\\) and the vapour rising to it "
      + "from stage \\(n+1\\), stages counted from the top.  The section above the feed is the "
      + "rectifying section and the section below it the stripping section; the feed changes "
      + "both internal flows, so each section has its own line.  The reflux ratio "
      + "\\(R = L/D\\) fixes the slope of the {@rectifying-line|rectifying line}.  The construction evaluates the "
      + "rectifying line from \\(R\\) and \\(x_D\\) (rectifyingLine) and takes the stripping "
      + "line as the straight line through \\((x_B, x_B)\\) and the point where the rectifying "
      + "line meets the q-line (feedIntersection, strippingLine, in "
      + "gui/src/case/mccabeThiele.ts): for a given feed and given products the stripping line "
      + "is determined by \\(R\\) and \\(q\\) and is never an input.",
    derivation: [
      { step: "Balance on the more volatile component over the envelope that contains the "
          + "condenser, the distillate and the stages above a cut in the rectifying section.",
        eq: String.raw`V\, y_{n+1} = L\, x_n + D\, x_D`},
      { step: "Divided by V.  The relation is exact for any column; it is a straight line "
          + "only when L/V is the same at every cut, which is constant molar overflow.",
        eq: String.raw`y_{n+1} = \frac{L}{V}\,x_n + \frac{D}{V}\,x_D`},
      { step: "The total balance over the same envelope, V = L + D, gives both ratios in "
          + "terms of the reflux ratio.",
        eq: String.raw`\frac{L}{V} = \frac{L}{L+D} = \frac{R}{R+1} \qquad \text{and} \qquad \frac{D}{V} = \frac{1}{R+1}`},
      { step: "The rectifying line.  It passes through (x_D, x_D) for every R: a change of "
          + "reflux rotates it about that point of the diagonal.",
        eq: String.raw`y = \frac{R}{R+1}\,x + \frac{x_D}{R+1}`},
      { step: "The same balance over the envelope that contains the reboiler, the bottoms "
          + "and the stages below a cut in the stripping section.  It passes through "
          + "(x_B, x_B).",
        eq: String.raw`\begin{aligned}
\bar V\, y_{m+1} &= \bar L\, x_m - B\, x_B\\[4pt]
y &= \frac{\bar L}{\bar V}\,x - \frac{B}{\bar V}\,x_B
\end{aligned}`},
    ],
    formula: String.raw`\begin{aligned}
\text{rectifying:}\quad y &= \frac{R}{R+1}\,x + \frac{x_D}{R+1}\\[4pt]
\text{stripping:}\quad y &= \frac{\bar L}{\bar V}\,x - \frac{B}{\bar V}\,x_B
\end{aligned}`,
    where: [
      { sym: "R", means: "reflux ratio L/D, liquid returned to the column per mole of "
        + "distillate withdrawn" },
      { sym: "x_D", means: "mole fraction of the more volatile component in the distillate" },
      { sym: "x_B", means: "mole fraction of the more volatile component in the bottoms; the "
        + "diagram's controls label it x_W" },
      { sym: "B", means: "molar flow of bottoms", unit: "mol/s" },
      { sym: "L", means: "liquid molar flow in the rectifying section", unit: "mol/s" },
      { sym: "V", means: "vapour molar flow in the rectifying section", unit: "mol/s" },
      { sym: "F", means: "molar flow of feed", unit: "mol/s" },
      { sym: "D", means: "molar flow of distillate", unit: "mol/s" },
      { sym: "x_n", means: "liquid leaving stage n of the rectifying section, stages counted "
        + "from the top" },
      { sym: "y_{n+1}", means: "vapour rising to stage n from the stage below it; the "
        + "operating line relates this pair of passing streams" },
      { sym: "x_m", means: "liquid leaving stage m of the stripping section" },
      { sym: "y_{m+1}", means: "vapour rising to stage m from the stage below it" },
      { sym: "\\bar L,\\ \\bar V",
        means: "liquid and vapour molar flows in the stripping section; the bar marks the "
        + "section, and the feed makes both differ from L and V" },
    ],
    note: "Validity: constant molar overflow in each section; one feed, two products, no side "
      + "stream.  The engine's constant-molar-overflow column publishes the four flows as the "
      + "KPIs L_rect, V_rect, L_strip and V_strip.",
  },
  {
    n: 4,
    title: "q-line and feed condition",
    body: "The thermal condition of the feed is the number \\(q\\): the heat required to bring "
      + "one mole of feed to {@saturation|saturated vapour}, divided by the molar heat of vaporisation.  A "
      + "saturated liquid has \\(q = 1\\), a saturated vapour \\(q = 0\\), a partly vaporised "
      + "feed a value between the two equal to its liquid fraction, a {@subcooling|subcooled} liquid "
      + "\\(q > 1\\) and a {@superheat|superheated} vapour \\(q < 0\\).  The feed adds \\(qF\\) to the liquid "
      + "flow and \\((1-q)F\\) to the vapour flow; a subcooled feed also condenses vapour on "
      + "the feed stage and a superheated one evaporates liquid there.  The two operating lines "
      + "intersect on the q-line, which passes through \\((z_F, z_F)\\) with slope "
      + "\\(q/(q-1)\\): vertical for a saturated liquid, horizontal for a saturated vapour.  In "
      + "the diagram \\(q\\) is a set value and the vertical case is handled apart (qLine in "
      + "gui/src/case/mccabeThiele.ts).",
    derivation: [
      { step: "The feed changes the internal flows.",
        eq: String.raw`\bar L = L + q\, F \qquad V = \bar V + (1 - q)\, F`},
      { step: "The two operating-line balances are subtracted and the overall balance "
          + "F z_F = D x_D + B x_B is used; the terms in x_D and x_B cancel.",
        eq: String.raw`(V - \bar V)\, y = (L - \bar L)\, x + F\, z_F`},
      { step: "With the two flow relations this is the q-line: the locus of the "
          + "intersection of the operating lines, fixed by the feed alone.",
        eq: String.raw`y = \frac{q}{q-1}\,x - \frac{z_F}{q-1}`},
      { step: "The engine's column computes q of a single-phase feed from enthalpies "
          + "(cmoFeedQuality in src/unitOperations/distillation/DistillationColumn.cpp): "
          + "the feed's enthalpy at its own pressure, and the enthalpies of the feed "
          + "composition as saturated liquid at its bubble point and as saturated vapour at "
          + "its {@dew-point|dew point}, both at the column pressure.  A two-phase feed keeps its liquid "
          + "fraction.",
        eq: String.raw`q = \frac{h_{V,\mathrm{sat}} - h_F}{h_{V,\mathrm{sat}} - h_{L,\mathrm{sat}}}`},
    ],
    formula: String.raw`\text{q-line:}\quad y = \frac{q}{q-1}\,x - \frac{z_F}{q-1}`,
    where: [
      { sym: "q", means: "thermal condition of the feed: moles of liquid added to the "
        + "stripping section per mole of feed.  The adsorbed loading that adsorption writes q "
        + "is another quantity" },
      { sym: "z_F", means: "mole fraction of the more volatile component in the feed; the "
        + "diagram's controls label it x_F" },
      { sym: "h_F", means: "molar enthalpy of the feed as it arrives", unit: "J/mol" },
      { sym: "h_{L,\\mathrm{sat}}", means: "molar enthalpy of the feed composition as "
        + "saturated liquid at its bubble point at the column pressure", unit: "J/mol" },
      { sym: "h_{V,\\mathrm{sat}}", means: "molar enthalpy of the feed composition as "
        + "saturated vapour at its dew point at the column pressure", unit: "J/mol" },
    ],
    note: "The textbook definition divides by one latent heat.  For a mixture the bubble and "
      + "the dew temperature differ, and the engine's denominator is the enthalpy difference "
      + "between the saturated vapour at the dew point and the saturated liquid at the bubble "
      + "point; the two definitions coincide for a pure component.  The feed condition is a "
      + "design variable: it moves the intersection of the operating lines and with it the "
      + "minimum reflux and the stage count (Example 3).",
  },
  {
    n: 5,
    title: "Stepping off stages",
    body: "An {@equilibrium-stage|equilibrium stage} is a flash: the vapour and the liquid that leave it are in "
      + "equilibrium, so the pair \\((x_n, y_n)\\) is a point of the equilibrium curve.  The "
      + "streams that pass between stages, \\((x_n, y_{n+1})\\), are a point of the operating "
      + "line.  The construction alternates the two relations.  As the diagram evaluates it "
      + "(buildMccabe in gui/src/case/mccabeThiele.ts): the walk starts on the diagonal at "
      + "\\((x_D, x_D)\\); a horizontal move to the curve gives \\(x_n\\) as the liquid "
      + "whose equilibrium vapour is \\(y_n\\); a vertical move to the operating line gives "
      + "\\(y_{n+1}\\); the rectifying line is used while \\(x_n\\) is above the abscissa of "
      + "the intersection of the two lines and the stripping line below it; the walk stops at the first "
      + "\\(x_n \\le x_B\\).  The number of horizontal moves is the number of equilibrium "
      + "stages \\(N\\).  The last step usually passes \\(x_B\\); the diagram also reports the "
      + "fractional count, in which the last step counts for the fraction of its length that "
      + "reaches \\(x_B\\), and \\(N\\) is that count rounded up.",
    note: "Which steps are equipment: with a {@total-condenser|total condenser} the distillate and the reflux "
      + "have the composition of the overhead vapour and the condenser is outside the count; "
      + "the last step is the partial reboiler, so the trays number \\(N - 1\\).  With a "
      + "{@partial-condenser|partial condenser} the first step is the condenser and the trays number \\(N - 2\\); "
      + "the staircase is the same.  The engine's column counts in the same way: its nStages "
      + "are the equilibrium stages, stage 1 the top tray and the last the reboiler, a total "
      + "condenser outside the count.  The walk stops at 400 steps and reports the count as "
      + "infinite.",
    where: [
      { sym: "N", means: "number of equilibrium (ideal) stages, the partial reboiler included" },
      { sym: "y_n", means: "vapour leaving stage n, in equilibrium with the liquid x_n" },
    ],
  },
  {
    n: 6,
    title: "Optimum feed stage",
    body: "The feed stage is the stage on which the construction changes from the rectifying "
      + "line to the stripping line.  The change is free in principle: either line can be "
      + "continued past the intersection, into the region where it approaches the equilibrium "
      + "curve and the steps shorten.  The largest steps on both sides, and therefore the "
      + "smallest \\(N\\) at a given \\(R\\), are obtained by changing lines on the first step "
      + "whose liquid composition is below the abscissa of the intersection.  That is the "
      + "optimum feed stage, and it is the only placement the diagram draws: buildMccabe changes "
      + "lines there and reports the stage as the feed stage.",
    note: "The engine's column takes the feed stage as a declared input (feedStage) together "
      + "with the number of stages, and computes the product compositions.  A feed declared "
      + "away from the optimum therefore appears there as lower product {@purity|purities} at the same "
      + "number of stages, where the construction would show more stages at the same purities.",
  },
  {
    n: 7,
    title: "Total reflux and the minimum number of stages",
    body: "At total reflux all the overhead is returned and no product is withdrawn: "
      + "\\(R = L/D\\) is unbounded because \\(D\\) tends to zero, while the condenser and the "
      + "reboiler run at finite duties.  Both operating lines coincide with the diagonal, the "
      + "steps between the curve and the diagonal are the largest possible, and their number "
      + "from \\(x_D\\) to \\(x_B\\) is the minimum number of stages \\(N_\\mathrm{min}\\).  The "
      + "page obtains it by stepping on the engine's curve (minimumStages in "
      + "gui/src/case/mccabeThiele.ts) and reports the whole number of steps.  Where the "
      + "relative volatility is constant the steps sum to the {@fenske-equation|Fenske} equation below, which "
      + "gives a fractional value.",
    formula: String.raw`N_\mathrm{min} = \frac{\ln\!\left[\dfrac{x_D}{1-x_D}\,\dfrac{1-x_B}{x_B}\right]}{\ln\alpha}`,
    where: [
      { sym: "N_\\mathrm{min}", means: "the smallest number of equilibrium stages that makes "
        + "the separation, reached at total reflux" },
    ],
    note: "Validity of the Fenske equation: constant relative volatility between the two "
      + "product compositions.  On the engine's curve \\(\\alpha\\) varies with composition, "
      + "and the practice is to use the geometric mean of its values at the two products; "
      + "Example 5 gives the stepped count and the Fenske value side by side.  Where the curve "
      + "meets the diagonal between the products a step makes no progress and the diagram reports "
      + "\\(N_\\mathrm{min}\\) as infinite.",
  },
  {
    n: 8,
    title: "Minimum reflux and the pinch",
    body: "As \\(R\\) is reduced the rectifying line rotates about \\((x_D, x_D)\\) towards the "
      + "equilibrium curve.  At the minimum reflux ratio \\(R_\\mathrm{min}\\) an operating "
      + "line touches the curve at a point called the {@composition-pinch|pinch}: the steps shorten without limit "
      + "as they approach it and the number of stages is infinite.  On a curve with no "
      + "inflection the pinch is the point \\((x_p, y_p)\\) where the q-line meets the curve, "
      + "and the slope of the line from \\((x_D, x_D)\\) to it gives the relation below.  On a "
      + "curve with an inflection, as ethanol-water has, the rectifying line can become "
      + "tangent to the curve above the feed before it reaches that point; the tangent pinch "
      + "then sets a larger \\(R_\\mathrm{min}\\).",
    formula: String.raw`\frac{R_\mathrm{min}}{R_\mathrm{min}+1} = \frac{x_D - y_p}{x_D - x_p} \qquad\Rightarrow\qquad R_\mathrm{min} = \frac{x_D - y_p}{y_p - x_p}`,
    where: [
      { sym: "R_\\mathrm{min}", means: "the smallest reflux ratio that makes the separation, "
        + "with an infinite number of stages" },
      { sym: "x_p", means: "liquid mole fraction at the pinch" },
      { sym: "y_p", means: "vapour mole fraction at the pinch, on the equilibrium curve" },
    ],
    note: "As the diagram evaluates it (minimumReflux in gui/src/case/mccabeThiele.ts): the "
      + "intersection of the q-line with the curve is found by the change of sign of their "
      + "difference along the engine's points; the points of the curve between that "
      + "intersection and \\(x_D\\) are then scanned for the line from \\((x_D, x_D)\\) that "
      + "requires the largest reflux; the larger of the two values is \\(R_\\mathrm{min}\\).  "
      + "A tangent pinch is therefore located to the spacing of the curve's points.  At "
      + "\\(R \\le R_\\mathrm{min}\\) the diagram draws no staircase and reports no stage count.  Four regimes: below the minimum reflux the specified separation is infeasible at that reflux ratio (no column has it, and no stage count exists); at the minimum the construction pinches and the stages tend to infinity; above it the count is a whole number of stages if the construction reaches the requested bottoms; if the construction is interrupted without a conclusive diagnosis, the steps drawn are not a count and the number of stages is undetermined.    The textbook's Underwood equations give the same limit for constant "
      + "relative volatility.",
  },
  {
    n: 9,
    title: "Reflux ratio as a multiple of the minimum",
    body: "Between the two limits the number of stages falls steeply as \\(R\\) leaves "
      + "\\(R_\\mathrm{min}\\) and approaches \\(N_\\mathrm{min}\\) slowly at large \\(R\\).  "
      + "The vapour flow of the rectifying section is \\(V = (R+1)\\,D\\), so the condenser "
      + "duty, the reboiler duty and the column cross-section grow with \\(R + 1\\) while the "
      + "height falls with \\(N\\).  The reflux ratio is therefore specified as a multiple of "
      + "the minimum, and the range usually quoted for design is 1.1 to 1.5 times "
      + "\\(R_\\mathrm{min}\\): closer to the minimum where energy is costly, further from it "
      + "where the equilibrium data are uncertain.  The diagram's "
      + "reflux control can be bound to this multiple, and its sensitivity view draws "
      + "\\(N\\) against \\(R\\) between the two limits (sweepReflux in "
      + "gui/src/case/mccabeThiele.ts).",
    formula: String.raw`V = (R+1)\,D \qquad\qquad \frac{V}{V_\mathrm{min}} = \frac{R+1}{R_\mathrm{min}+1}`,
    where: [
      { sym: "V_\\mathrm{min}", means: "vapour flow of the rectifying section at the minimum "
        + "reflux ratio", unit: "mol/s" },
    ],
    note: "The range is a convention of design practice and the optimum itself is an economic "
      + "calculation outside this construction.  Example 7 tabulates \\(N\\) and the vapour "
      + "flow against the multiple on the engine's curve.",
  },
  {
    n: 10,
    title: "Murphree tray efficiency",
    body: "A real tray delivers a vapour short of equilibrium with the liquid leaving it.  The "
      + "Murphree vapour efficiency \\(E_{MV}\\) is the change of vapour composition across "
      + "the tray divided by the change an equilibrium stage would give.  In the construction "
      + "it replaces the equilibrium curve by a pseudo-equilibrium curve drawn between the "
      + "operating line and the curve, at the fraction \\(E_{MV}\\) of the vertical distance; "
      + "steps taken to it count actual trays.  As the diagram evaluates it (pseudoEqCurve and "
      + "buildMccabe in gui/src/case/mccabeThiele.ts): the trays step to the pseudo-curve; a "
      + "partial reboiler and a partial condenser are equilibrium stages and step to the true "
      + "curve; \\(R_\\mathrm{min}\\) and \\(N_\\mathrm{min}\\) stay on the true curve.",
    formula: String.raw`E_{MV} = \frac{y_n - y_{n+1}}{y^*(x_n) - y_{n+1}} \qquad\qquad y_\mathrm{eff}(x) = y_\mathrm{op}(x) + E_{MV}\,\bigl[y^*(x) - y_\mathrm{op}(x)\bigr]`,
    where: [
      { sym: "E_{MV}", means: "Murphree vapour efficiency of a tray, between 0 and 1; 1 is an "
        + "equilibrium stage" },
      { sym: "y_\\mathrm{eff}", means: "the pseudo-equilibrium curve the trays step to" },
      { sym: "y_\\mathrm{op}", means: "the operating line of the section at the same x" },
    ],
    note: "\\(E_{MV}\\) is a set value, the same on every tray; the thermodynamics gives no "
      + "value for it.  It comes from a tray test or from a correlation of the overall "
      + "efficiency such as O'Connell's.  The control accepts values from 0.1 to 1.",
  },
  {
    n: 11,
    title: "Azeotrope on the x-y diagram",
    body: "At an {@azeotrope|azeotrope} the equilibrium curve meets the diagonal: \\(y^* = x\\), a vapour of "
      + "the composition of its liquid.  A step between the curve and an operating line has "
      + "zero length there, at any reflux ratio, so a column fed on one side of the azeotrope "
      + "delivers products on that side only.  This is a property of the equilibrium at the "
      + "pressure of the column and not a numerical problem of the construction.  The diagram "
      + "looks for a crossing of the diagonal strictly between \\(x_B\\) and \\(x_D\\) "
      + "(findAzeotrope in gui/src/case/mccabeThiele.ts); when it finds one it draws the curve "
      + "alone and reports the separation as infeasible (no stage count).  With both products on one side of the "
      + "azeotrope the construction proceeds as usual.",
    note: "The azeotrope appears only if the activity model of the controls represents the "
      + "pair.  {@nrtl|NRTL} and {@wilson-equation|Wilson} need a fitted pair from the catalogue; where the catalogue "
      + "holds none the engine's curve is the ideal one, and the diagram says so above the "
      + "diagram.  {@unifac|UNIFAC} predicts the pair from the groups of the components.  The usual "
      + "process answers are another pressure, which moves the azeotrope, an entrainer, or "
      + "another separation.",
  },
  {
    n: 12,
    title: "Rigorous column of the engine",
    body: "The engine's unit distillationColumn "
      + "(src/unitOperations/distillation/DistillationColumn.cpp) is a rating calculation: the "
      + "number of equilibrium stages, the feed stage, the reflux ratio, the distillate rate "
      + "and the pressure are declared, and the stage temperatures, the compositions and the "
      + "duties are computed.  The construction of this chapter is the design calculation of "
      + "the same column: the product compositions are set and the number of stages is the "
      + "result.  The equilibrium is the same thermodynamic package in both, evaluated by the "
      + "column as a bubble point on every stage.  The models differ in the energy balance.  "
      + "Wang-Henke and simultaneous assume constant molar overflow, so their stage "
      + "compositions lie on the two operating lines of this chapter; fullMESH solves an "
      + "energy balance on every stage, its liquid and vapour flows vary from stage to stage, "
      + "and its passing streams leave the straight line by the variation of \\(L/V\\).",
    note: "Example 9 runs the two models on one column and measures that departure.  The "
      + "difference grows with the difference between the molar latent heats of the two "
      + "components and with the sensible heat of a feed far from saturation.",
  },
];

export const MCCABE_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "where-in-code",
    title: "Location of the construction in the code",
    body: "The stripping line is strippingLine and the q-line, with its "
      + "vertical case at q = 1, is qLine, both in gui/src/case/mccabeThiele.ts; "
      + "the equilibrium curve itself is a choupoProps run, and the diagram only "
      + "does the geometry on it.  The diagram's controls call the bottoms "
      + "composition x_W where this text calls it x_B.",
  },
  {
    id: "cmo",
    title: "Constant molar overflow",
    body: "Constant molar overflow: every mole of vapour that condenses "
      + "boils a mole of liquid, so the molar flows are constant in each "
      + "section. It holds when the two components have similar molar latent "
      + "heats and the column is near-adiabatic. Elsewhere the balances still "
      + "hold but the operating lines curve, and the construction is an "
      + "approximation.",
  },
  {
    id: "ideal-stages",
    title: "Ideal stages and tray efficiency",
    body: "Each step assumes the vapour leaving is in equilibrium with the "
      + "liquid leaving. A real tray falls short of it, and the gap is the tray "
      + "efficiency, commonly 60-80 %, so the tray count is larger than the "
      + "step count.  The diagram carries it through the E_MV control: the "
      + "tray steps go to a pseudo-equilibrium curve between the operating "
      + "line and the true curve, so the staircase then "
      + "counts actual trays; the partial reboiler (and a partial "
      + "condenser) is an equilibrium stage and still steps "
      + "to the true curve.  E_MV is a value supplied by the reader, from a "
      + "tray test or a correlation such as O'Connell's; the thermodynamics "
      + "gives none.",
  },
  {
    id: "binary",
    title: "Binary mixtures",
    body: "The construction lives in an x-y plane, which exists "
      + "because there are two components and the second composition is one "
      + "minus the first. With three or more components the column is solved "
      + "as equations, stage by stage, as the engine's distillationColumn does.",
  },
  {
    id: "one-pressure",
    title: "One pressure",
    body: "The engine computes y*(x) at the pressure of the controls, and the whole "
      + "staircase is drawn on it. A real column has a pressure profile, "
      + "the reboiler above the condenser by the pressure drop of every "
      + "tray between them, so its equilibrium curve is different at every "
      + "stage.",
  },
  {
    id: "stage-count",
    title: "Stage count convention",
    body: "With the default total condenser, the staircase walks from the "
      + "distillate to the bottoms and every step is an equilibrium stage, "
      + "the last one being the partial reboiler; the total condenser is "
      + "outside the count.  With a partial condenser the staircase is "
      + "unchanged: its first step, from the distillate, is the condenser, "
      + "so N stays and one fewer of the steps is a tray.  The convention is "
      + "to be checked before N is compared with "
      + "another count.  The construction gives no finite N in two cases: at the "
      + "minimum reflux, where the staircase pinches (below it the separation is infeasible), and across an azeotrope between the two "
      + "products.",
  },
];

/** The problems at the foot of the chapter; each names the section it tests. */
export const MCCABE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "horizontal-step", steps: [5],
    q: "In the staircase, what does one horizontal move from the operating "
      + "line to the equilibrium curve represent?",
    options: [
      "The material balance between the streams passing to the next stage",
      "The equilibrium relation on one ideal stage: the leaving vapour and "
        + "liquid are in equilibrium",
      "One real tray, with its efficiency included",
      "The pressure drop across one tray",
    ],
    correct: 1,
    feedback: "The horizontal move is the equilibrium relation: on an ideal stage "
      + "the vapour and the liquid that leave it are in equilibrium.  "
      + "The vertical move is the operating line, the material balance "
      + "between passing streams, linear under constant molar "
      + "overflow.  One stage is one horizontal and one "
      + "vertical move.  The "
      + "stage is ideal: a real tray falls short of equilibrium, and the "
      + "E_MV control makes the diagram count real trays.",
  },
  {
    id: "why-straight", steps: [2, 3],
    q: "Why are the two operating lines straight?",
    options: [
      "Because a material balance is linear, so it is a straight line for any column",
      "Because the equilibrium curve is nearly straight in each section",
      "Because constant molar overflow keeps L/V the same on every stage of a section",
      "Because the reflux ratio is held constant by the operator",
    ],
    correct: 2,
    feedback: "The balance V y = L x + D x_D is exact for any column, and it "
      + "relates y to x through L/V.  It is a straight line only when L/V "
      + "is one number in each section, which is the constant-molar-overflow "
      + "assumption.  Where the two latent "
      + "heats differ the balances still hold and the lines curve.",
  },
  {
    id: "q-line", steps: [4],
    q: "The feed is a saturated liquid.  Which line is its q-line?",
    options: [
      "Vertical, through (z_F, z_F)",
      "Horizontal, through (z_F, z_F)",
      "The diagonal y = x itself",
      "A line through the distillate point (x_D, x_D)",
    ],
    correct: 0,
    feedback: "A saturated liquid requires one latent heat to vaporise, so "
      + "q = 1 and the slope q/(q − 1) is infinite: the q-line is vertical.  "
      + "A saturated vapour (q = 0) gives a horizontal one, and every q-line "
      + "passes through (z_F, z_F), so a change of the feed condition rotates "
      + "it about that point.  It is fixed by the feed alone, by "
      + "neither product.",
  },
  {
    id: "reflux-limits", steps: [7, 8],
    q: "What do the two limits, total reflux and minimum reflux, give?",
    options: [
      "Total reflux the most stages, minimum reflux the fewest",
      "Total reflux the cheapest column to build and run",
      "Minimum reflux the operating point of a good design",
      "Total reflux the fewest stages (and no product); minimum reflux "
        + "infinitely many (and the least energy)",
    ],
    correct: 3,
    feedback: "At total reflux both operating lines fall on the diagonal and "
      + "the steps are the largest possible: the minimum number of stages, "
      + "with zero net product.  R = L/D is unbounded because D tends to zero, "
      + "while the reboiler and the condenser run at "
      + "finite duty.  At minimum reflux an "
      + "operating line touches the curve and the steps shrink to nothing at "
      + "the pinch.  Every design lies between the two.",
  },
  {
    id: "azeotrope", steps: [11],
    q: "On ethanol/water the staircase stops where the equilibrium curve "
      + "crosses the diagonal.  What is that point?",
    options: [
      "A numerical failure that more points on the curve would cure",
      "An azeotrope: ordinary distillation stops at it at this pressure",
      "The minimum-reflux pinch, cured by raising the reflux ratio",
      "The feed stage",
    ],
    correct: 1,
    feedback: "There y* = x, a vapour of the same composition as its "
      + "liquid, and a step needs the curve and the diagonal apart.  "
      + "It is a property of the equilibrium, and "
      + "more reflux leaves it in place: the point belongs to the equilibrium "
      + "curve, and the operating line plays no part in it.  "
      + "The usual answers are another pressure, an entrainer, or another "
      + "separation.",
  },
];
