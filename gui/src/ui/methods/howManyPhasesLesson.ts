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
  The text of the chapter "Phase stability and the tangent plane" (a handbook
  chapter, docs/design/c535-handbook-chapter.md; tool how-many-phases).
  The prose quotes no result of the run; the numbers on the page are the tables
  of the engine's run of props/scan/binary04_tangent_plane_water_nbutanol
  (HowManyPhasesTool) and the page's arithmetic on them.  Constants quoted in
  the prose are constants of the engine's source, read there.

  EVERY RELATION WAS READ in the engine, and is stated as the code evaluates it:
    * src/propertyOps/PropertyScanBinary.cpp: g_mix = R T sum x_i (ln x_i +
      ln gamma_i) on the interior nodes; the `stability` block's activity table
      and its tangent-plane distance of the declared feed; the call of
      michelsenTPD on that feed;
    * src/solver/StabilityTest.cpp and StabilityTest.H: the modified distance on
      mole numbers, the successive substitution, its starts, the lowest value
      kept over every iterate, the decision threshold and the marginal band;
    * src/unitOperations/flash/IsothermalFlash.cpp (phase set LL): the test of
      the feed first (second order, since C550), the split from the incipient
      phase the test names (Rachford-Rice, successive substitution, the
      equal-activity Newton), the verification of the published pair, and the
      Nelder-Mead minimisation of G from several starts as the announced
      fall-back (and the whole route under `model gibbsMinimisation;`);
    * src/solver/StabilityCertificate.cpp and .H and src/propertyOps/
      StabilityCertificateOp.cpp (section "One feed judged three ways"): the
      reduction of the modified distance to the tangent-plane distance by the
      best scale, the threshold -ln(1 + eps), the two lower bounds of a box
      (natural interval extension; mean-value form about the centre), the
      order of the boxes, the budget and the three verdicts.  The numbers of
      that section are read by the page from the log of the engine's own run
      of the cases it names, never typed here.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The temperature of the case, K (the test holds it to the case's propsDict). */
export const PHASES_T_K = 298.15;

/** The chapter's opening paragraph: its summary. */
export const PHASES_OPENING = "At fixed temperature \\(T\\) and pressure \\(P\\) a mixture of overall "
  + "composition \\(z\\) is at equilibrium in the state of lowest total Gibbs energy.  One phase of "
  + "composition \\(z\\) is stable if, and only if, the tangent plane to the molar Gibbs energy "
  + "surface at \\(z\\) lies on or below the surface at every composition.  The vertical distance "
  + "from the plane to the surface at a trial composition \\(y\\) is the tangent-plane distance; "
  + "for a liquid described by an activity-coefficient model, in units of \\(RT\\), "
  + "\\(\\mathrm{tm}(y) = \\sum_i y_i[\\ln a_i(y) - \\ln a_i(z)]\\) with \\(a_i = x_i\\gamma_i\\).  "
  + "A negative value at any \\(y\\) proves that the mixture forms a further phase.  Equal activities "
  + "(equal fugacities) of every component in two phases are necessary for equilibrium and are also "
  + "satisfied by states that are not the equilibrium, so the number of phases is decided by the Gibbs "
  + "energy.  The chapter treats one binary liquid, water (1) and 1-butanol (2) at "
  + `${PHASES_T_K} K and 1 bar on the UNIQUAC model: the curves are computed by the engine `
  + "(operation propertyScanBinary with its stability block), and the lever rule, the tangents and "
  + "the distance for the feed set in the control are this chapter's arithmetic on the engine's "
  + "activities.";

export const PHASES_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Gibbs energy of mixing",
    body: "The molar Gibbs energy of mixing \\(g_\\mathrm{mix}\\) is the Gibbs energy of one mole of "
      + "the mixture less that of the pure liquid components at the same \\(T\\) and \\(P\\).  With an "
      + "{@activity-coefficient|activity-coefficient} model it is the sum of an ideal term, \\(RT\\sum x_i\\ln x_i\\), negative "
      + "and convex at every composition, and the excess term \\(g^E = RT\\sum x_i\\ln\\gamma_i\\), "
      + "which is positive for a pair such as water and 1-butanol.  Where the excess term is large "
      + "enough the curve \\(g_\\mathrm{mix}(x_1)\\) has a concave stretch; a binary liquid has a "
      + "miscibility gap exactly when its curve at that \\(T\\) and \\(P\\) is not convex over the "
      + "whole range.  The engine evaluates the relation below at the interior nodes "
      + "\\(x_1 = k/n\\) of a uniform grid (PropertyScanBinary.cpp); the end points are excluded "
      + "because \\(\\ln x_i\\) diverges there.  Validity: a liquid at low pressure, where the {@gibbs-energy|Gibbs "
      + "energy} is independent of \\(P\\) and the standard state of each component is the pure liquid "
      + "at \\(T\\); the activity coefficients are those of the case's model ({@uniquac|UNIQUAC}) and parameter set, and "
      + "the accuracy of the curve is that of the set.",
    formula: String.raw`\frac{g_\mathrm{mix}}{RT} = x_1 \ln a_1 + x_2 \ln a_2 \qquad a_i = x_i\,\gamma_i`,
    where: [
      { sym: "g_\\mathrm{mix}", means: "The molar Gibbs energy of mixing: the Gibbs "
        + "energy of one mole of the mixture less that of the pure components "
        + "at the same temperature and pressure.", unit: "J/mol" },
      { sym: "R", means: "The gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "The temperature, the same in every figure of the chapter.", unit: "K" },
      { sym: "x_1", means: "The mole fraction of water in the liquid.", unit: "-" },
      { sym: "x_2", means: "The mole fraction of 1-butanol, 1 - x_1.", unit: "-" },
      { sym: "a_1", means: "The activity of water: its mole fraction times its "
        + "activity coefficient.", unit: "-" },
      { sym: "a_2", means: "The activity of 1-butanol.", unit: "-" },
      { sym: "a_i", means: "The activity of component i, x_i gamma_i; the engine's "
        + "activity table lists it along the composition.", unit: "-" },
      { sym: "x_i", means: "The mole fraction of component i.", unit: "-" },
      { sym: "\\gamma_i", means: "The activity coefficient of component i from the "
        + "case's activity model (UNIQUAC with the cited parameter set of the case).", unit: "-" },
    ],
    note: "The engine reports g_mix in J/mol (table gmix).  The figures plot g = g_mix/RT, "
      + "dimensionless, so that the curve, its tangents and the tangent-plane distance share one scale.",
  },
  {
    n: 2,
    title: "Common tangent and the lever rule",
    body: "A feed \\(z\\) held as two liquids of compositions \\(x'\\) and \\(x''\\) has the Gibbs "
      + "energy of the chord joining the two points of the curve, read at \\(z\\).  The lowest chord "
      + "available to a feed inside the gap is the common tangent, the straight line that touches "
      + "the curve at two compositions; these are the coexisting liquids (the binodal compositions at "
      + "this \\(T\\)), and they are the same for every feed between them.  The feed sets only the "
      + "amounts, by the material balance \\(z = \\beta' x' + \\beta'' x''\\) (the {@lever-rule|lever rule}).  "
      + "Splitting lowers the Gibbs energy by \\(\\Delta g\\), the height of the curve above the "
      + "common tangent at \\(z\\).  For a feed outside the interval \\([x', x'']\\) the lever rule "
      + "returns a fraction below 0 or above 1: the pair of liquids exists, and that feed is one liquid.",
    formula: String.raw`\beta'' = \frac{z - x'}{x'' - x'} \qquad \beta' = 1 - \beta'' \qquad \Delta g = g(z) - g_\mathrm{line}(z)`,
    where: [
      { sym: "z", means: "The composition of the feed, its mole fraction of water; "
        + "the control of the figure.", unit: "-" },
      { sym: "x'", means: "The water mole fraction of the butanol-rich liquid, the "
        + "left end of the common tangent (the engine's binodal table, lower x_1).", unit: "-" },
      { sym: "x''", means: "The water mole fraction of the water-rich liquid, the "
        + "right end of the common tangent (binodal table, higher x_1).", unit: "-" },
      { sym: "\\beta'", means: "The fraction of the feed, in moles, that forms the "
        + "butanol-rich liquid at x'.", unit: "-" },
      { sym: "\\beta''", means: "The fraction of the feed, in moles, that forms the "
        + "water-rich liquid at x''.", unit: "-" },
      { sym: "g", means: "g_mix / RT, the dimensionless molar Gibbs energy of mixing.", unit: "-" },
      { sym: "g_\\mathrm{line}", means: "The common tangent, evaluated at the "
        + "feed: the Gibbs energy over RT of the two liquids in the lever-rule proportion.", unit: "-" },
      { sym: "\\Delta g", means: "The fall of the mixture's Gibbs energy over RT when the "
        + "feed splits; positive only for a feed between x' and x''.", unit: "-" },
      { sym: "g_z", means: "The tangent to g drawn at the feed z: a straight line in x_1.", unit: "-" },
      { sym: "g_{x'}", means: "The tangent to g drawn at the composition x'.", unit: "-" },
      { sym: "g_{x''}", means: "The tangent to g drawn at the composition x''.", unit: "-" },
    ],
    derivation: [
      { step: "For a binary the {@gibbs-duhem|Gibbs-Duhem} relation x_1 d ln a_1 + x_2 d ln a_2 = 0 makes the slope of g the difference of the two log-activities.",
        eq: String.raw`\frac{\mathrm{d}g}{\mathrm{d}x_1} = \ln a_1 - \ln a_2` },
      { step: "The tangent to g at a composition z therefore cuts the axis x_1 = 0 at ln a_2(z) and the axis x_1 = 1 at ln a_1(z): its intercepts are the {@chemical-potential|chemical potentials} of the two components, over RT, relative to the pure liquids.",
        eq: String.raw`g_z(x_1) = \ln a_2(z) + \bigl[\ln a_1(z) - \ln a_2(z)\bigr]\,x_1` },
      { step: "Two compositions share one tangent when both intercepts agree: the common tangent is the statement of equal activities of each component in the two liquids.",
        eq: String.raw`g_{x'}(x_1) = g_{x''}(x_1)` },
    ],
    note: "The page reads x' and x'' from the engine's liquid-liquid flash (table binodal) and "
      + "draws the line through them; it runs no search of its own.",
  },
  {
    n: 3,
    title: "Equal activities",
    body: "At equilibrium the chemical potential of each component is the same in every phase; for "
      + "two liquids on one activity model this is equality of the activities, two equations in the "
      + "two unknowns \\(x'\\) and \\(x''\\).  The conditions are necessary.  They are satisfied by "
      + "three kinds of pair.  (a) The trivial pair \\(x' = x''\\), at every composition, with "
      + "distribution ratios \\(K_i = x_i''/x_i' = 1\\).  (b) The pair of the common tangent.  "
      + "(c) In mixtures of three or more components, or on a curve with more than one concave "
      + "stretch, pairs that are stationary points of the Gibbs energy above its lowest value.  "
      + "For this binary the curve has one concave stretch and (a) and (b) are the only solutions.  "
      + "The conditions also carry no information on the amounts: pair (b) satisfies them for any "
      + "feed, and it is the equilibrium only of a feed for which both lever-rule fractions lie "
      + "between 0 and 1.  The engine's own source states the numerical consequence "
      + "(IsothermalFlash.cpp): an iteration on these equations can converge to the trivial pair "
      + "with zero {@residual|residual}, a saddle of the Gibbs energy, so its liquid-liquid flash starts "
      + "them far from the feed, from the second liquid that the stability test finds (the section on the liquid-liquid flash).  "
      + "In the figure of this section each activity is plotted against composition: inside the "
      + "gap the curves are not monotonic, so one activity level is met at three compositions.",
    formula: String.raw`a_1(x') = a_1(x'') \qquad a_2(x') = a_2(x'') \qquad x' \neq x''`,
    where: [
      { sym: "a_1(x')", means: "The activity of water in the first liquid.", unit: "-" },
      { sym: "a_1(x'')", means: "The activity of water in the second liquid.", unit: "-" },
      { sym: "a_2(x')", means: "The activity of 1-butanol in the first liquid.", unit: "-" },
      { sym: "a_2(x'')", means: "The activity of 1-butanol in the second liquid.", unit: "-" },
    ],
    note: "With a vapour phase or an {@equation-of-state|equation of state} the same conditions are written with "
      + "{@fugacity|fugacities}; activities are fugacities divided by the common pure-liquid standard-state "
      + "fugacity, which cancels between two liquids.",
  },
  {
    n: 4,
    title: "Local stability and the spinodal",
    body: "A binary liquid is stable against small fluctuations of composition where the curve "
      + "\\(g(x_1)\\) is convex, that is where the difference \\(\\ln a_1 - \\ln a_2\\) increases "
      + "with \\(x_1\\).  The two compositions at which the curvature is zero are the spinodal "
      + "compositions; they lie inside the binodal pair.  A feed between the spinodal compositions "
      + "is unstable and separates spontaneously.  A feed between a binodal and the adjacent "
      + "spinodal composition is metastable: the curve is convex there and small fluctuations "
      + "decay, yet a finite amount of a liquid of distant composition lowers the Gibbs energy.  "
      + "The curvature is a local quantity and identifies only the first class; the metastable "
      + "class is found by a test over all compositions, the tangent-plane distance.  "
      + "The engine computes no curvature: the spinodal compositions of the example are the page's "
      + "second differences of the engine's \\(g\\) on its grid, located to one grid interval.",
    formula: String.raw`\frac{\mathrm{d}}{\mathrm{d}x_1}\bigl(\ln a_1 - \ln a_2\bigr) > 0`,
    note: "At a consolute (critical solution) temperature the binodal and spinodal compositions "
      + "merge into one point; the case is at one temperature, below it.",
  },
  {
    n: 5,
    title: "Tangent-plane distance",
    defines: [
      { id: "tangent-plane-distance", name: "Tangent-plane distance",
        terms: ["tangent-plane distance", "tangent plane distance"] },
    ],
    body: "A small amount of a trial phase of composition \\(y\\) is removed from a large amount of the "
      + "feed.  Per mole of trial phase the Gibbs energy changes by "
      + "\\(RT\\,\\mathrm{tm}(y)\\), where \\(\\mathrm{tm}\\), the tangent-plane distance, is the height of the curve "
      + "\\(g\\) above the tangent drawn at the feed.  The feed is stable as one liquid if, and "
      + "only if, \\(\\mathrm{tm}(y) \\ge 0\\) at every \\(y\\).  One composition with "
      + "\\(\\mathrm{tm} < 0\\) proves instability, and that composition is an estimate of the "
      + "phase that forms.  \\(\\mathrm{tm}(z) = 0\\) for every feed, since the curve touches its "
      + "own tangent, so the value at \\(y = z\\) carries no information.  The stationary points of "
      + "\\(\\mathrm{tm}\\) are the compositions whose tangent is parallel to the feed's, and it is "
      + "sufficient to examine the sign of \\(\\mathrm{tm}\\) at them.  For a feed at a binodal "
      + "composition the distance is zero at the other binodal composition as well: the tangent at "
      + "the feed is then the common tangent.  The engine tabulates \\(\\mathrm{tm}\\) for the one "
      + "feed the case declares, on the grid of the first section (PropertyScanBinary.cpp); for "
      + "any other feed the page evaluates the same expression on the engine's activity table.",
    formula: String.raw`\mathrm{tm}(y) = \sum_i y_i\bigl[\ln a_i(y) - \ln a_i(z)\bigr] = g(y) - g_z(y)`,
    where: [
      { sym: "\\mathrm{tm}", means: "The tangent-plane distance at the trial composition, over RT: "
        + "the vertical distance from the tangent at the feed up to the curve g.", unit: "-" },
      { sym: "y", means: "The trial composition: the mole fraction of water in the "
        + "small amount of a trial phase.", unit: "-" },
      { sym: "y_i", means: "The mole fraction of component i in the trial phase.", unit: "-" },
      { sym: "a_i(y)", means: "The activity of component i at the trial composition.", unit: "-" },
      { sym: "a_i(z)", means: "The activity of component i at the feed.", unit: "-" },
      { sym: "g_z", means: "The tangent to g at the feed (second section).", unit: "-" },
      { sym: "\\mu_i", means: "The chemical potential of component i in the "
        + "liquid at the composition shown in brackets.", unit: "J/mol" },
    ],
    derivation: [
      { step: "The trial phase takes y_i moles of component i from the feed, whose chemical potentials stay at their values at z because the amount removed is small.",
        eq: String.raw`\mathrm{tm}(y) = \sum_i y_i\bigl[\mu_i(y) - \mu_i(z)\bigr]/RT` },
      { step: "For a liquid the chemical potential less its pure-liquid value is RT ln a, and the pure-liquid values cancel.",
        eq: String.raw`\mathrm{tm}(y) = \sum_i y_i\bigl[\ln a_i(y) - \ln a_i(z)\bigr]` },
    ],
    note: "The criterion is Michelsen's (1982); it holds for any number of components, with the "
      + "tangent plane in place of the tangent line, and for fugacities from an equation of state.",
  },
  {
    n: 6,
    title: "Stability test of the engine",
    body: "The engine's test (function michelsenTPD, StabilityTest.cpp) does not scan compositions.  "
      + "It works on mole numbers \\(Y_i\\) of the trial phase that are not normalised, "
      + "\\(y_i = Y_i/S\\), and on the modified distance \\(\\mathrm{tm}_\\mathrm{eng}\\) below.  "
      + "At fixed \\(y\\) the modified distance is lowest at \\(S = \\exp[-\\mathrm{tm}(y)]\\), where "
      + "it equals \\(1 - \\exp[-\\mathrm{tm}(y)]\\); it therefore has the stationary compositions and "
      + "the sign of \\(\\mathrm{tm}\\), and at a stationary point it equals \\(1 - S\\).  The "
      + "iteration is the {@fixed-point-iteration|successive substitution} \\(Y_i \\leftarrow \\exp[h_i - \\ln\\gamma_i(y)]\\), "
      + "at most 100 passes, stopped when \\(\\sum_i|\\Delta Y_i| < 10^{-6}\\) and no component has "
      + "\\(|\\ln Y_i + \\ln\\gamma_i - h_i|\\) above \\(10^{-4}\\).  It is started from "
      + "each nearly pure component (mole fraction 0.99) and from the feed displaced by 0.05 in mole "
      + "fraction; a caller may add starts.  Three points differ from the textbook procedure, which "
      + "converges each start to a stationary point and decides on the sign there.  (1) The engine "
      + "keeps the lowest \\(\\mathrm{tm}_\\mathrm{eng}\\) over every iterate of every start, "
      + "because on one liquid model the substitution can drift to the trivial point \\(Y = z\\) "
      + "after passing near the minimum; a negative value at any iterate is a proof of instability.  "
      + "(2) The feed is declared unstable when the lowest value is below \\(-10^{-3}\\), a threshold "
      + "and not zero.  (3) A value between \\(-10^{-3}\\) and \\(-10^{-8}\\) at a trial composition "
      + "more than \\(10^{-3}\\) in mole fraction from the feed is reported as marginal, the "
      + "neighbourhood of a critical solution point, and the flash then attempts the split and "
      + "publishes two liquids only if one is verified.  A finite set of starts is a search: a "
      + "negative value is a proof, while its absence establishes stability only at the compositions the starts reach.",
    formula: String.raw`\mathrm{tm}_\mathrm{eng} = 1 + \sum_i Y_i\bigl(\ln Y_i + \ln\gamma_i - h_i - 1\bigr) = 1 + S\bigl[\mathrm{tm}(y) + \ln S - 1\bigr] \qquad h_i = \ln\bigl(z_i\gamma_i(z)\bigr) \qquad S = \sum_i Y_i`,
    where: [
      { sym: "\\mathrm{tm}_\\mathrm{eng}", means: "The modified distance the engine's test evaluates "
        + "(StabilityTest.cpp); a negative value proves the feed unstable.", unit: "-" },
      { sym: "Y_i", means: "The mole number of component i of the trial phase, not normalised.", unit: "-" },
      { sym: "S", means: "The sum of the mole numbers Y_i; the trial composition is y_i = Y_i / S.", unit: "-" },
      { sym: "h_i", means: "The log-activity of component i at the feed, "
        + "ln(z_i gamma_i(z)): the intercept of the feed's tangent.", unit: "-" },
      { sym: "z_i", means: "The mole fraction of component i in the feed.", unit: "-" },
      { sym: "\\gamma_i(z)", means: "The activity coefficient of component i at the feed.", unit: "-" },
    ],
    derivation: [
      { step: "With Y_i = S y_i in the engine's sum and the terms in S collected, the bracket holds the tangent-plane distance of the composition y.",
        eq: String.raw`\mathrm{tm}_\mathrm{eng} = 1 + S\bigl[\mathrm{tm}(y) + \ln S - 1\bigr]` },
      { step: "At fixed y the derivative with respect to S is tm(y) + ln S, zero at S = exp(-tm); every iterate therefore lies on or above the value at that S.",
        eq: String.raw`\mathrm{tm}_\mathrm{eng} \ge 1 - \exp\bigl[-\mathrm{tm}(y)\bigr]` },
    ],
    note: "The activity coefficients are those of one liquid phase of the thermodynamic package "
      + "(the flash passes its first liquid); pressure is carried in the call and unused by an "
      + "activity model.",
  },
  {
    n: 7,
    title: "One feed judged three ways",
    body: "The test of the previous section searches: successive substitution from a few starts, "
      + "each finished by {@newton-method|Newton's method} on the tangent-plane distance (the second-order finish), "
      + "returns the lowest value met, and a negative value is a proof of instability.  A value "
      + "that is not negative proves nothing about the compositions the starts did not reach.  The "
      + "props operation stabilityCertificate asks the other question: whether "
      + "\\(\\mathrm{tm}(y) \\ge -\\ln(1+\\varepsilon)\\) at every composition \\(y\\) of the simplex, "
      + "with \\(\\varepsilon\\) a {@convergence-criterion|tolerance} the case declares (the default is \\(10^{-4}\\)).  The "
      + "simplex of \\((y_1, \\dots, y_{n-1})\\) is covered by boxes.  On each box, cut by the "
      + "simplex, interval arithmetic gives a lower bound of \\(\\mathrm{tm}\\): the larger of the "
      + "natural interval extension of its expression and the mean-value form about the centre of "
      + "the box, whose error is of second order in the width where the reduced gradient vanishes, "
      + "as it does at the feed.  A box whose bound reaches \\(-\\ln(1+\\varepsilon)\\) is cleared.  "
      + "A box whose centre shows \\(\\mathrm{tm}\\) below the threshold exhibits an unstable "
      + "composition, and the verdict is UNSTABLE.  Any other box is cut in two along its widest "
      + "edge.  When every box is cleared the verdict is PROVEN STABLE; when the budget of boxes "
      + "ends, or a box narrower than \\(10^{-12}\\) stays undecided, it is UNDECIDED.  Every "
      + "operation is widened one unit in the last place outward, and the logarithm and exponential "
      + "of the C library are assumed accurate to one unit and widened by two; the verdict holds for "
      + "the model and the parameters as stored, at the declared \\(T\\) and \\(P\\), and for no real "
      + "mixture.",
    formula: String.raw`\mathrm{tm}_\mathrm{eng}(Y) \ge -\varepsilon \ \text{ for every } Y > 0 \quad\iff\quad \mathrm{tm}(y) \ge -\ln(1+\varepsilon) \ \text{ for every } y \text{ on the simplex}`,
    where: [
      { sym: "\\mathrm{tm}_\\mathrm{eng}", means: "The modified distance on mole numbers that the "
        + "engine's test evaluates (the previous section).", unit: "-" },
      { sym: "Y", means: "The mole numbers of the trial phase, not normalised; Y = S y.", unit: "-" },
      { sym: "\\varepsilon", means: "The declared tolerance of the certificate, printed with every "
        + "verdict; 1e-4 unless the case sets another.", unit: "-" },
      { sym: "\\mathrm{tm}", means: "The tangent-plane distance of the trial composition y "
        + "(the section on the tangent-plane distance).", unit: "-" },
      { sym: "y", means: "A trial composition: a point of the simplex.", unit: "-" },
      { sym: "S", means: "The sum of the mole numbers Y_i, the scale of the trial phase.", unit: "-" },
      { sym: "g_i", means: "The derivative of tm along y_i on the simplex, "
        + "ln y_i + ln gamma_i(y) - h_i.", unit: "-" },
      { sym: "g_{n}", means: "The same derivative along the last component, y_n = 1 - sum of the others.", unit: "-" },
      { sym: "c", means: "The centre of the box.", unit: "-" },
      { sym: "c_{i}", means: "The i-th coordinate of the centre of the box.", unit: "-" },
      { sym: "h_i", means: "The log-activity of component i at the feed, "
        + "ln(z_i gamma_i(z)) (the previous section).", unit: "-" },
      { sym: "\\gamma_i", means: "The activity coefficient of component i from the case's model.", unit: "-" },
    ],
    derivation: [
      { step: "At fixed y the modified distance of the previous section is lowest at the scale S = exp[-tm(y)], where it equals 1 - exp[-tm(y)].",
        eq: String.raw`\min_{S>0}\,\mathrm{tm}_\mathrm{eng}(S\,y) = 1 - \exp\bigl[-\mathrm{tm}(y)\bigr]` },
      { step: "Requiring that least value to be at least -epsilon turns the condition on every Y into a condition on every y.",
        eq: String.raw`1 - \exp[-\mathrm{tm}] \ge -\varepsilon \iff \mathrm{tm} \ge -\ln(1+\varepsilon)` },
      { step: "On the simplex the derivative of tm along y_i, less that along y_n, is g_i - g_n (the Gibbs-Duhem relation removes the derivative of ln gamma).  The mean-value theorem from the centre c of a box, with [g_i] an enclosure of g_i over the box, then bounds tm from below.",
        eq: String.raw`\mathrm{tm}(y) \ge \mathrm{tm}(c) + \sum_{i<n}\bigl([g_i]-[g_n]\bigr)(y_i-c_i)` },
    ],
    note: "The bound of the second step stays valid while the interval widths shrink with the box; the "
      + "natural extension alone fails to clear boxes near the feed, where tm is zero with a zero "
      + "gradient, until their width is of the order of epsilon.  The Theory Guide (stability "
      + "certificate) gives the derivation of both bounds and the measured box counts.",
  },
  {
    n: 8,
    title: "Liquid-liquid flash from the stability test",
    body: "The textbook isothermal flash solves the equal-activity equations for the distribution "
      + "ratios together with the material balance, by successive substitution or Newton's method.  "
      + "The engine's liquid-liquid flash (IsothermalFlash.cpp, phase set LL) orders the work "
      + "differently.  (1) The stability test of the engine is applied to the feed, with a "
      + "second-order finish of each trial; a stable feed is returned as one liquid and nothing else "
      + "is computed.  (2) For an unstable or marginal feed the test has already found a trial "
      + "composition \\(y\\) at which the tangent-plane distance is negative: the incipient "
      + "liquid, the composition the second phase starts from.  From that phase and the feed the "
      + "engine computes a phase fraction by {@rachford-rice-equation|Rachford-Rice}, improves the two compositions by "
      + "successive substitution of the distribution ratios, and finishes with Newton's method on "
      + "the equal-activity equations.  The start is far from the feed, so the iteration does not "
      + "fall into the trivial pair \\(x' = x'' = z\\), which also satisfies the equations.  "
      + "(3) Only if this route gives no pair below the feed's Gibbs energy does the engine fall "
      + "back, and says so in a NOTE line, to minimising the Gibbs energy of two liquids directly, "
      + "per mole of feed and over \\(RT\\), over one phase fraction and the composition of one "
      + "liquid, by the Nelder-Mead simplex method from several starts (at most 400 iterations "
      + "each, tolerances \\(10^{-5}\\) on the variables and \\(10^{-7}\\) on \\(g_\\mathrm{mix}/RT\\), every "
      + "variable held between \\(10^{-4}\\) and \\(1 - 10^{-4}\\)); a simplex method compares "
      + "values of \\(g_\\mathrm{mix}\\) and solves no equation, so the trivial pair does not attract it either.  "
      + "The same minimisation is the whole route when the case declares "
      + "model gibbsMinimisation;.  (4) The pair is verified before it is published: the largest difference of "
      + "\\(\\ln a_i\\) between the two liquids is at most \\(10^{-6}\\), and each liquid passes the "
      + "stability test.  A pair that fails is recomputed from the trial compositions of the test; "
      + "if no pair is verified the flash reports that it has not converged.  For an unstable feed "
      + "on which the minimiser finds no state below the feed, the engine continues from the trial "
      + "phase of the stability test, and failing that also reports no convergence: an unstable "
      + "feed is never published as one liquid.",
    formula: String.raw`\frac{g_\mathrm{mix}}{RT} = \beta'\,g(x') + \beta''\,g(x'') \qquad z = \beta' x' + \beta'' x''`,
    where: [
      { sym: "g_\\mathrm{mix}", means: "The molar Gibbs energy of mixing of the two liquids together, per mole of feed; "
        + "the engine's log prints G/RT (this over RT) for the feed as one liquid and for the pair found.", unit: "J/mol" },
    ],
    note: "For the binary of this chapter the minimum of g_mix/RT over the pairs is the value of the "
      + "common tangent at the feed, and its difference from g(z) is the fall of the second section.",
  },
];

export const PHASES_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "one-system",
    title: "One binary at one temperature and pressure",
    body: "The chapter's figures are water and 1-butanol at the case's temperature and 1 bar, on one "
      + "activity model with one liquid surface.  A third component, a vapour phase or "
      + "a model of another shape changes the figures; they are outside the chapter.",
  },
  {
    id: "local-split",
    title: "Stationary pairs above the lowest Gibbs energy",
    body: "A general mixture can satisfy equal activities with the trivial pair, with a pair that is "
      + "only a {@local-optimum|local minimum} of G, and with the equilibrium pair.  This binary's curve has one "
      + "concave stretch, so the figures show the trivial pair and the equilibrium pair only.  A "
      + "local minimum needs three components or a second concave stretch.",
  },
  {
    id: "grid",
    title: "Sampling on the engine's grid",
    body: "Every curve is a table of interior nodes; the feed control steps on those "
      + "nodes, so its activities are the engine's own.  A feed closer than one "
      + "node to a binodal composition is decided on the nodes and on the two "
      + "binodal points of the flash, and the spinodal compositions are located to one grid interval.",
  },
  {
    id: "tm-forms",
    title: "Two forms of the tangent-plane distance",
    body: "The figures plot tm(y) = sum y_i [ln a_i(y) - ln a_i(z)]; the engine's test "
      + "returns the modified form on mole numbers (StabilityTest.cpp), which "
      + "has the same sign and a different value.  The two are quoted separately; the "
      + "bound that relates them is evaluated in the example of the engine's test.",
  },
  {
    id: "engine-feed",
    title: "Declared feed of the engine's test",
    body: "The case declares one feed for the test.  For any other position of the "
      + "control the verdict is the page's reading of the engine's activities "
      + "(the lowest tm over the nodes and the two binodal points), and no "
      + "second engine run is made.",
  },
  {
    id: "stability-not-split",
    title: "Stability test and phase compositions",
    body: "A negative distance proves instability and gives a starting composition for the "
      + "phase that forms.  The compositions and amounts of the two liquids come from the liquid-liquid "
      + "flash, and the page reads them from its table.",
  },
  {
    id: "certificate-model",
    title: "What a certificate proves",
    body: "A verdict of the certificate holds for the activity model and the {@pair-parameter|pair parameters} as "
      + "stored, at the declared temperature, and under the stated assumption on the exponential "
      + "and logarithm of the C library.  It is no statement about the real mixture, about the "
      + "engine's double-precision evaluation of the activity coefficients inside a flash, or about "
      + "a unit that contains the liquid.",
  },
  {
    id: "certificate-epsilon",
    title: "Tolerance of the certificate",
    body: "PROVEN STABLE means tm >= -epsilon at every composition, with epsilon declared and "
      + "printed (1e-4 by default); it excludes a further liquid only when its tangent-plane "
      + "distance is below -epsilon.  A liquid whose distance lies between -epsilon and zero is "
      + "certified stable, and the marginal band of the engine's test (the section on the engine's "
      + "test) is a different, narrower statement.",
  },
  {
    id: "certificate-reach",
    title: "Models and feeds the certificate handles",
    body: "The interval enclosure exists today for plain {@nrtl|NRTL} and UNIQUAC; any other model, NRTL with "
      + "ternary terms, or a feed with a zero mole fraction ends in NOT CERTIFIABLE, which the "
      + "operation reports as an error and not as a verdict on the liquid.  For the case of the "
      + "decanter of this section the engine's flash proves its published liquids by default, on "
      + "its own decision threshold of the tangent-plane distance (minus one thousandth, against the "
      + "operation's default of minus one ten-thousandth); the marginal band between that threshold "
      + "and the floor stays the search's announcement, and certifyLiquids no turns the proof off.",
  },
  {
    id: "citation",
    title: "Source of the criterion",
    body: "Michelsen (1982), as cited in the engine's bibliography; the paper was not consulted "
      + "for this chapter, and the equations are re-derived from the chemical potential and checked "
      + "against the engine's tables.",
  },
];

export const PHASES_QUIZ: readonly QuizQuestion[] = [
  {
    id: "equal-fugacities", steps: [3],
    q: "Equal activities of both components are found in two liquid phases. Is the pair thereby shown to be the equilibrium?",
    options: [
      "No: the trivial pair, two identical compositions, satisfies the same equations",
      "Yes: equal chemical potentials are sufficient for equilibrium",
      "Yes, provided the two compositions differ by a few per cent",
      "No, and only because the temperature is free",
    ],
    correct: 0,
    feedback: "The two equations are satisfied by x' = x'' at every composition, so "
      + "convergence to them alone leaves the split unproved; "
      + "equal activities are necessary and insufficient (Equal activities).",
  },
  {
    id: "lever-outside", steps: [2],
    q: "A feed lies just outside the interval between the two coexisting liquids, on the butanol-rich side. The equal-activity pair is substituted into the lever rule. What results?",
    options: [
      "A negative phase fraction for the water-rich liquid: the feed is one liquid",
      "Two liquids in nearly equal amounts",
      "A phase fraction above one for the water-rich liquid",
      "The same fractions as for a feed inside the interval",
    ],
    correct: 0,
    feedback: "For z below x' the lever rule gives a negative fraction of the "
      + "water-rich liquid and a fraction above one of the butanol-rich liquid: the pair solves "
      + "the equations and is the equilibrium of other feeds (Common tangent and the lever rule).",
  },
  {
    id: "tangent-intercept", steps: [2],
    q: "Where does the tangent to g at the feed cut the vertical axis x_1 = 1?",
    options: [
      "At ln a_1 of the feed",
      "At g of the feed",
      "At zero",
      "At ln a_2 of the feed",
    ],
    correct: 0,
    feedback: "The intercepts of the tangent are the log-activities, ln a_2 at "
      + "x_1 = 0 and ln a_1 at x_1 = 1 (Common tangent and the lever rule, derivation).",
  },
  {
    id: "tm-sign", steps: [5],
    q: "The tangent-plane distance is negative at one trial composition. What does it prove?",
    options: [
      "The feed is unstable: a small amount of that composition lowers the Gibbs energy, so a further phase forms",
      "The feed is stable because the trial phase is more stable",
      "Nothing, since tm is always zero at the feed",
      "The two liquids have equal activities",
    ],
    correct: 0,
    feedback: "tm below zero at any composition means the curve lies below the tangent "
      + "at the feed there: splitting off that composition lowers G (Tangent-plane distance).",
  },
  {
    id: "tm-zero-at-feed", steps: [5],
    q: "The distance tm(y) is exactly zero at y = z. What does that establish about stability?",
    options: [
      "Nothing: it is the trivial stationary point; stability is decided by the lowest value over all y",
      "That the feed is stable",
      "That the feed is unstable",
      "That the temperature is the critical one",
    ],
    correct: 0,
    feedback: "At y = z the curve touches its own tangent, so tm is zero for every "
      + "feed, stable or unstable; only a value below zero at another composition decides (Tangent-plane distance).",
  },
  {
    id: "why-minimise", steps: [3, 8],
    q: "Why does the engine's liquid-liquid flash start the equal-activity equations from the incipient phase of the stability test, or from a direct minimisation of G, and never from the feed?",
    options: [
      "An iteration on those equations can converge to the trivial solution, K = 1, with zero residual",
      "Minimisation is always faster",
      "Newton's method is unable to evaluate an activity coefficient",
      "The equal-activity equations are without a solution for water and butanol",
    ],
    correct: 0,
    feedback: "The trivial pair satisfies the equations and is a saddle of the Gibbs energy; "
      + "an iteration started at the feed can stop there.  The incipient phase of the stability test, "
      + "or the minimum of G in the fall-back, starts the iteration away from it, and Newton's method "
      + "on the equations then refines the pair (Equal activities; Liquid-liquid flash from the stability test).",
  },
  {
    id: "search-vs-proof", steps: [7],
    q: "A search from four starts finds no composition with a negative tangent-plane distance. What follows for the feed?",
    options: [
      "Nothing is proven: a composition that no start reached may still lie below the tangent plane",
      "The feed is proven stable, because four starts cover the simplex",
      "The feed is unstable, because the search did not converge",
      "The feed is stable if the lowest value found is close to zero",
    ],
    correct: 0,
    feedback: "A negative value is a proof of instability; a search that finds none has looked "
      + "only where it walked.  Only a bound over every composition, as the certificate gives, "
      + "proves stability (One feed judged three ways).",
  },
  {
    id: "box-split", steps: [7],
    q: "On one box of the simplex the interval lower bound of tm is -0.098, and the threshold is -ln(1 + 1e-4), about -1e-4. What does the certificate do with that box?",
    options: [
      "It declares the feed unstable, since the bound is negative",
      "It cuts the box in two along its widest edge and bounds each half",
      "It discards the box, since the bound is far from zero",
      "It reports the box as unresolved and stops",
    ],
    correct: 1,
    feedback: "A lower bound is a floor under tm, not a value of tm: -0.098 only says that tm "
      + "cannot be proven above the threshold on this box.  A box is cleared when its bound reaches "
      + "the threshold, and otherwise it is cut in two; instability needs tm itself below the "
      + "threshold at a point (One feed judged three ways, worked by hand).",
  },
  {
    id: "exhibit-not-lowest", steps: [7],
    q: "For one feed the certificate exhibits a composition with tm below -epsilon, while the second-order test of the engine finds a lower tm at another composition. What does the difference mean?",
    options: [
      "The certificate is in error, because it must return the lowest value",
      "The second-order test is in error, because a proof outranks a search",
      "Nothing is wrong: the certificate stops at the first box centre that proves instability, and the minimum of tm is another question",
      "The two used different activity models",
    ],
    correct: 2,
    feedback: "UNSTABLE needs one composition with tm below the threshold, and the certificate returns "
      + "the centre of the first box that shows it; the converged minimum of the second-order test "
      + "is a different, deeper point of the same surface (One feed judged three ways).",
  },
  {
    id: "why-route", steps: [8],
    q: "In the liquid-liquid flash of the engine, the Gibbs minimisation by a simplex and the stability-driven route reach the same two liquids. Which difference between them is shown by the measured logs?",
    options: [
      "The simplex needs hundreds of evaluations of G and stops on a tolerance of G, while the stability-driven route reaches round-off in two Newton iterations from the incipient phase of the test",
      "The stability-driven route can enter the trivial pair, which the simplex cannot",
      "The simplex returns a lower Gibbs energy than the stability-driven route",
      "The stability-driven route runs no test of the feed",
    ],
    correct: 0,
    feedback: "Both end at the same G and both start away from the feed.  The difference measured is "
      + "the work: the simplex compares values of G hundreds of times and leaves the activities of "
      + "the two liquids a few parts in ten thousand apart for the Newton to remove, whereas the "
      + "route that reuses the incipient phase of the test needs no evaluation of G in its search "
      + "(Liquid-liquid flash from the stability test).",
  },
];
