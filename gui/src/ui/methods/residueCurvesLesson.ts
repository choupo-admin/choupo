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
  The residue-curve-map chapter, as DATA (C535 handbook form).

  The ternary sequel of the batch still (rayleigh): the same balance, three
  components instead of two, so the pot walks along a curve in a triangle;
  the curves, the points where they start and end, and the lines that
  separate them decide which products a column can make from a given feed.

  Every equilibrium number of the chapter is the ENGINE's (choupoProps,
  propertyPoint: T_bubble and y_eq at each grid composition; the bubble
  point is src/unitOperations/saturation/BubblePoint.cpp,
  BubblePoint::compute, the K-values ThermoPackage::Kvec).  The
  integration, the singular points, their types, the boundaries and the
  lever rule are the chapter's arithmetic over that field, in
  gui/src/case/residueCurves.ts; the design record is
  docs/design/residue-curve-maps.md.

  WHERE THE ENGINE IS NOT THE TEXTBOOK.  (1) The textbook map is drawn for
  a model; the engine's map is drawn for the catalogue's NRTL pairs with an
  ideal-gas vapour, each pair used at the bubble temperatures of the whole
  triangle.  (2) The bubble temperature is a bracketed Newton solve of
  sum K_i x_i = 1 between 200 K and 700 K; a composition for which it does
  not converge, or returns the trivial root K_i = 1, is left out of the field
  and counted, never filled.  (3) The grid of the preset maps is solved for one
  liquid everywhere, so those maps are one-liquid maps and a separate
  liquid-liquid flash checks one temperature; the map of water, ethanol and
  benzene is the heterogeneous one, drawn from the tables of a `ternary` view
  with two declared liquid phases (C627; src/postProcessing/views/Ternary.cpp,
  sec:ternary-heterogeneous of the Theory Guide), and its numbers are that
  run's.  (4) A textbook locates an azeotrope exactly; the
  chapter locates it to a grid cell, refined by a second engine run.

\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's first paragraph: its summary. */
export const RCM_OPENING = "A residue curve is the path followed, on the composition triangle of a "
  + "three-component mixture, by the liquid left in the pot of a simple still, a batch boiled at "
  + "constant pressure with the vapour removed as it forms and no reflux.  A residue curve map is the "
  + "family of such paths.  The pure components and the azeotropes are the points where the paths "
  + "start and end, and the paths that run out of the saddle points divide the triangle into "
  + "distillation regions.  The map decides which products a column can make from a given feed, "
  + "and so whether an azeotropic or an extractive distillation is feasible.  The equilibrium at every "
  + "composition of the map is computed by the engine, with NRTL for the liquid and an ideal-gas "
  + "vapour at one pressure; the curves, the singular points, the boundaries and the lever rule "
  + "are this chapter's arithmetic over that field.";

export const RCM_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Residue curve",
    body: "A pot of liquid of three components is boiled with no column and no reflux, and the vapour "
      + "is taken away as it forms.  The vapour is richer in the more volatile components, so the "
      + "residue changes composition as it shrinks.  The composition of the residue, plotted on the "
      + "triangle through the batch, is a residue curve.  It is the batch still of the binary "
      + "Rayleigh case with one more component, and the balance is the same one.",
    derivation: [
      { step: "Over an instant, the pot of W moles loses \\(\\mathrm{d}W\\) (a negative number) as vapour "
          + "of composition \\(y^{*}\\), in equilibrium with the liquid \\(x\\).  A balance on component "
          + "\\(i\\):",
        eq: String.raw`\mathrm{d}(W x_i) = y_i^{*}\,\mathrm{d}W` },
      { step: "Expanding the left-hand side and collecting the terms in \\(\\mathrm{d}W\\):",
        eq: String.raw`W\,\mathrm{d}x_i = (y_i^{*} - x_i)\,\mathrm{d}W` },
      { step: "The progress of the batch is measured by the fraction of the charge boiled away, a "
          + "warped time that only grows:",
        eq: String.raw`\mathrm{d}\xi = -\frac{\mathrm{d}W}{W}, \qquad \xi = \ln\frac{W_0}{W}` },
    ],
    formula: String.raw`\frac{\mathrm{d}x_i}{\mathrm{d}\xi} = x_i - y_i^{*}(x), \qquad i = 1, 2, 3`,
    where: [
      { sym: "W", means: "moles of liquid in the pot", unit: "mol" },
      { sym: "W_0", means: "moles charged at the start", unit: "mol" },
      { sym: "x_i", means: "mole fraction of component i in the pot liquid" },
      { sym: "y_i^{*}", means: "mole fraction of i in the vapour in equilibrium with that liquid, at "
        + "the {@bubble-point|bubble temperature} and the pressure of the still; the star marks equilibrium" },
      { sym: "\\xi", means: "the warped time: the logarithm of the charge over what is left in the pot; "
        + "it starts at 0 and grows as the pot empties" },
      { sym: "x", means: "the whole liquid composition (x_1, x_2, x_3), on which y* depends" },
      { sym: "i", means: "the component, 1 to 3" },
    ],
    note: "Only two of the three equations are independent, because the fractions sum to one; the "
      + "chapter integrates x_1 and x_2 and takes x_3 as the remainder.  Integration forwards in the "
      + "warped time runs the still; integration backwards gives the liquid from which the still "
      + "would have to start to reach a given residue.  The curves are integrated with fourth-order "
      + "Runge-Kutta on the direction of the right-hand side normalised to a fixed step in mole fraction, "
      + "so the warped time is not a scale of the drawing.",
    leadsTo: {
      tool: "rayleigh", toolLabel: "Batch distillation (Rayleigh)",
      stepTitle: "Rayleigh equation",
      body: "The binary version of the same balance, where the path is a line and its length is one "
        + "integral.",
    },
  },
  {
    n: 2,
    title: "Equilibrium vapour and bubble temperature",
    body: "The vapour composition \\(y^{*}\\) of the residue equation is that of the incipient vapour of "
      + "the liquid \\(x\\) at the pressure of the still.  The engine finds it by solving the bubble "
      + "condition for the temperature \\(T_\\mathrm{b}\\) with a bracketed {@newton-method|Newton iteration} between 200 K "
      + "and 700 K (BubblePoint::compute in src/unitOperations/saturation/BubblePoint.cpp), and then sets "
      + "\\(y_i^{*} = K_i x_i\\).  The {@k-value|K-value} is the {@activity-coefficient|activity-coefficient} form of the package used here, an "
      + "{@nrtl|NRTL} liquid with an ideal-gas vapour: \\(\\gamma_i\\) from the catalogue's NRTL {@pair-parameter|pair parameters}, "
      + "\\(P_i^\\mathrm{sat}\\) from the component's {@vapour-pressure|vapour-pressure} correlation (ThermoPackage::Kvec, "
      + "ThermoPackage::liquidReferenceFugacity in src/thermo/ThermoPackage.cpp; the liquid reference "
      + "carries a saturation {@fugacity|fugacity} coefficient and a {@poynting-factor|Poynting factor} only where the package declares "
      + "a non-ideal vapour, which it does not here).  Validity: one liquid phase at every composition; "
      + "an ideal vapour, adequate at the pressures of the controls only as far as the engine's own "
      + "advisories allow.  A composition for which the iteration does not converge, or returns the "
      + "trivial root with every K equal to 1, is left out of the field and counted.  A textbook "
      + "map is drawn for a fixed model, and states a pressure; the engine's map is that of its own "
      + "catalogue pairs, each of which it reports with its source, fit grade and span.",
    formula: String.raw`\sum_{i=1}^{3} K_i x_i = 1, \qquad y_i^{*} = K_i x_i, \qquad K_i = \frac{\gamma_i(T_\mathrm{b}, x)\,P_i^\mathrm{sat}(T_\mathrm{b})}{P}`,
    where: [
      { sym: "K_i", means: "the K-value of component i: vapour mole fraction over liquid mole fraction at equilibrium" },
      { sym: "x_i", means: "mole fraction of component i in the liquid" },
      { sym: "y_i^{*}", means: "mole fraction of i in the equilibrium vapour" },
      { sym: "T_\\mathrm{b}", means: "the bubble temperature of the liquid at the pressure P", unit: "K" },
      { sym: "\\gamma_i", means: "activity coefficient of i in the liquid, from NRTL at T_b and x" },
      { sym: "P_i^\\mathrm{sat}", means: "{@saturation|saturation pressure} of pure i at T_b, from the component record", unit: "Pa" },
      { sym: "P", means: "pressure of the still, set by the pressure control", unit: "bar" },
    ],
    note: "The engine is asked once per grid composition, through one propertyPoint operation that "
      + "returns T_bubble and every y_eq; the chapter's own arithmetic starts from those numbers.",
  },
  {
    n: 3,
    title: "Boiling temperature along a residue curve",
    body: "The vapour removes what boils easily, so the residue becomes heavier and its bubble "
      + "temperature rises.  This holds at every point of every curve: the arrow on a residue curve "
      + "points towards a higher boiling temperature, and a curve cannot return to a temperature it "
      + "has already passed.  Two curves cannot cross either: at a crossing the pot would have two "
      + "different vapours in equilibrium with one liquid.",
    formula: String.raw`\frac{\mathrm{d}T_\mathrm{b}}{\mathrm{d}\xi} \ge 0`,
    where: [
      { sym: "T_\\mathrm{b}", means: "the bubble temperature of the pot liquid at the pressure of the still", unit: "K" },
      { sym: "\\xi", means: "the warped time of the residue equation" },
    ],
    note: "The chapter checks the property on its own drawing: it reports the largest fall in boiling "
      + "temperature between two consecutive points of any drawn curve.  The figure is small but not "
      + "zero, because the engine's temperatures are interpolated linearly inside each grid cell, "
      + "which leaves the temperature surface slightly creased.",
  },
  {
    n: 4,
    title: "Singular points",
    body: "A residue curve stops moving where the vapour has the composition of the liquid.  That "
      + "happens at the three pure components and at every {@azeotrope|azeotrope}, binary on an edge of the "
      + "triangle or ternary inside it.  These are the singular points, and each is one of three "
      + "kinds.  An unstable node is where curves begin: it boils lower than everything around it.  "
      + "A stable node is where curves end: it boils higher than everything around it.  A saddle boils "
      + "higher than its neighbours in some directions and lower in others, so curves approach it and "
      + "turn away.  The type follows from the signs of the eigenvalues of the {@jacobian|Jacobian} \\(J\\): two "
      + "positive for an unstable node, two negative for a stable node, one of each for a saddle.",
    formula: String.raw`x^{\star} = y^{*}(x^{\star}), \qquad J = \frac{\partial (x - y^{*})}{\partial x}\Big|_{x^{\star}}`,
    where: [
      { sym: "x^{\\star}", means: "a singular point: a liquid composition whose equilibrium vapour has the same composition" },
      { sym: "y^{*}", means: "the equilibrium vapour composition, a function of the liquid composition x" },
      { sym: "x", means: "the liquid composition (x_1, x_2, x_3)" },
      { sym: "J", means: "the 2-by-2 matrix of derivatives of x - y* with respect to x_1 and x_2 at that point" },
    ],
    note: "The chapter reads the type twice and prints both readings: from the boiling temperatures on "
      + "a small ring around the point (all higher, all lower, or mixed), and from the eigenvalues of "
      + "J by finite differences.  Where the two readings differ, the grid is too coarse for that point "
      + "and a finer grid is needed.  A binary azeotrope is found where y - x of one component changes "
      + "sign between two grid points of an edge, a ternary one where the linear interpolant of x - y* "
      + "vanishes inside a grid cell; a second engine run then evaluates a finer set of compositions "
      + "around each azeotrope found.",
  },
  {
    n: 5,
    title: "Distillation boundaries and regions",
    body: "From every saddle that lies on an edge or inside the triangle, a special residue curve runs "
      + "across the triangle: a separatrix, also called a simple distillation boundary.  Curves on one "
      + "side start and end at one pair of nodes, curves on the other side at another pair.  A set of "
      + "curves that share their start and their end is a distillation region.  A map with no boundary "
      + "is one region, and every liquid on it boils down to the same heavy end.",
    note: "Each boundary is drawn by starting a small step from the saddle along the direction of J "
      + "that points into the triangle, and integrating forwards where the boiling temperature rises "
      + "along that direction and backwards where it falls.  The edges of the triangle are residue "
      + "curves too: a binary mixture stays binary in a still.  The regions are found by integrating "
      + "both ways from the seeds of an interior grid and labelling each seed by the pair of nodes at "
      + "which its curve starts and ends.",
  },
  {
    n: 6,
    title: "Lever rule and limiting splits",
    body: "A column with one feed, a distillate and a bottoms obeys an overall material balance, so the "
      + "three compositions lie on one straight line in the triangle, the feed between the two "
      + "products.  The rule that makes the map useful is that the distillate and the bottoms lie, "
      + "approximately, in the same region as the feed.  Two limiting splits follow.  The direct split "
      + "takes the unstable node of the region as the distillate and puts the bottoms where the line "
      + "from that node through the feed leaves the region.  The indirect split takes the stable node as "
      + "the bottoms and puts the distillate where the line from it through the feed leaves the region.",
    formula: String.raw`F = D + B, \qquad F x_F = D x_D + B x_B \;\Rightarrow\; \frac{D}{F} = \frac{\lvert x_F - x_B \rvert}{\lvert x_D - x_B \rvert}`,
    where: [
      { sym: "F", means: "feed flow", unit: "mol/s" },
      { sym: "D", means: "distillate flow", unit: "mol/s" },
      { sym: "B", means: "bottoms flow", unit: "mol/s" },
      { sym: "x_F", means: "feed composition, a point in the triangle" },
      { sym: "x_D", means: "distillate composition" },
      { sym: "x_B", means: "bottoms composition" },
    ],
    note: "The rule holds only approximately.  A column's liquid profile at total reflux follows a "
      + "distillation line, close to a residue curve but not the same curve, and at finite reflux the "
      + "profile departs further.  A boundary is curved while the material-balance line is straight: "
      + "where a boundary bows towards the feed, the line can cross it, and a column can deliver "
      + "products on both sides.  The chapter draws the straight line and the curved boundary; it "
      + "solves no column.",
  },
  {
    n: 7,
    title: "Ways round a boundary",
    body: "A boundary limits a simple column on a fixed mixture at a fixed pressure.  Four changes "
      + "alter that.  A heavy entrainer fed near the top of the column (extractive distillation) can be "
      + "chosen so that the map is a single region: the ethanol, water and ethylene glycol map is one "
      + "region, the glycol its stable node, so no boundary blocks the split.  Whether the entrainer then "
      + "separates the water in a column depends on the {@relative-volatility|relative volatility} it raises, a property "
      + "outside the map.  A heterogeneous entrainer splits into two liquids, and a decanter carries "
      + "the composition across the boundary along a {@tie-line|tie line}; that needs the liquid-liquid split "
      + "inside the map, which the section on the heterogeneous map computes for water, ethanol "
      + "and benzene (the preset maps are one-liquid maps).  Pressure moves azeotropes and can remove "
      + "one, which the pressure control reruns on the engine.  A recycle mixed into the feed moves the "
      + "feed point to the other side of a curved boundary.",
  },
  {
    n: 8,
    title: "Single-liquid assumption",
    body: "Every {@bubble-point|bubble point} of the map is computed for one liquid.  Where the liquid would split "
      + "into two, the true map differs (a heterogeneous azeotrope, a three-phase line) and the "
      + "single-liquid map is wrong there.  The chapter asks the engine's own liquid-liquid flash "
      + "(propertyScanTernary, mode lle, a package with two NRTL liquid phases), over the whole "
      + "triangle, at the lowest bubble temperature of the map, whether any composition splits.  "
      + "Liquid-liquid gaps shrink as temperature rises, so the lowest temperature is the most likely "
      + "to show a split; one temperature is a check, not a proof for the whole map.  "
      + "The heterogeneous map of the last section lifts the assumption for one mixture: there the "
      + "split is part of the equilibrium at every composition.",
  },
  {
    n: 9,
    title: "Comparison with measured azeotropes",
    body: "The engine's binary azeotropes at atmospheric pressure are compared with azeotropes read "
      + "from measured vapour-liquid points of the cited articles.  Each published composition and "
      + "temperature is the reading of the measured series described in the table, not a value the "
      + "article states; a difference of a few tenths of a kelvin is within the pressure difference "
      + "between the measured series and 1.01325 bar.  A fitted pair that is compared with the series "
      + "it was fitted to shows only that the fit and the reading agree; a pair fitted to other data "
      + "gives a held-out comparison.",
  },
  {
    n: 10,
    title: "Heterogeneous map: boiling with two liquids",
    body: "Where the liquid at its bubble temperature is unstable as one phase, it boils as two liquids, "
      + "I and II, under one vapour.  The pot then holds the overall liquid \\(x\\), the two layers "
      + "together, and the residue curve is the same equation written on \\(x\\).  What changes is the "
      + "equilibrium behind \\(y^{*}\\): the vapour is in equilibrium with each liquid at once, and that "
      + "fixes the boiling temperature.  The vapour then depends on \\(x\\) only through the tie line "
      + "that carries it, so every overall liquid on one tie line has the same boiling temperature "
      + "and the same vapour.  The boiling two-liquid region of the map is bounded by an envelope (the "
      + "binodal of the boiling liquid, drawn at the boiling temperature of each tie line, not at one "
      + "temperature) and is crossed by its tie lines.  A heterogeneous azeotrope is the point where "
      + "the vapour has the overall composition of the liquid: the vapour line meets its own tie line.  "
      + "A decanter separates the two liquids of a tie line, and each is a composition of its own: "
      + "the two ends of a tie line can lie in different distillation regions, which a column on the "
      + "overall liquid cannot reach.  The mixture of this section is water, ethanol and benzene at "
      + "atmospheric pressure, the entrainer system of the benzene dehydration of ethanol.  Each number "
      + "below is read from one run of the bundled case in the browser, never typed.",
    derivation: [
      { step: "The balance on the whole pot, both layers together, is the balance of the one-liquid "
          + "still: the pot of \\(W\\) moles loses \\(\\mathrm{d}W\\) as vapour \\(y^{*}\\), and \\(x\\) is "
          + "the overall composition.  With the warped time \\(\\xi\\) of the first section:",
        eq: String.raw`\frac{\mathrm{d}x_i}{\mathrm{d}\xi} = x_i - y_i^{*}(x)` },
      { step: "The overall liquid is the {@lever-rule|lever-rule} sum of the two liquids, with \\(\\beta\\) the fraction "
          + "of liquid II; the vapour is the same from either liquid, which is the condition of "
          + "phase equilibrium between the three phases (equal fugacity of every component):",
        eq: String.raw`x_i = (1-\beta)\,x_i^{\mathrm{I}} + \beta\,x_i^{\mathrm{II}}, \qquad y_i^{*} = K_i^{\mathrm{I}}\,x_i^{\mathrm{I}} = K_i^{\mathrm{II}}\,x_i^{\mathrm{II}}` },
      { step: "The vapour fractions sum to one, which closes the problem and fixes \\(T_\\mathrm{b}\\) "
          + "(three components, three phases, a fixed pressure: one {@phase-rule|degree of freedom}, the position "
          + "along the family of tie lines):",
        eq: String.raw`\sum_{i=1}^{3} y_i^{*} = 1` },
    ],
    formula: String.raw`\frac{\mathrm{d}x_i}{\mathrm{d}\xi} = x_i - y_i^{*}(x), \qquad y_i^{*} = K_i^{\mathrm{I}}\,x_i^{\mathrm{I}} = K_i^{\mathrm{II}}\,x_i^{\mathrm{II}}, \qquad \sum_{i} y_i^{*} = 1`,
    where: [
      { sym: "x_i", means: "mole fraction of component i in the OVERALL liquid of the pot (both layers together)" },
      { sym: "y_i^{*}", means: "mole fraction of i in the vapour; the same vapour is in equilibrium with liquid I and with liquid II" },
      { sym: "\\xi", means: "the warped time of the first section" },
      { sym: "x_i^{\\mathrm{I}}", means: "mole fraction of i in liquid I, the liquid of lower mean molar mass" },
      { sym: "x_i^{\\mathrm{II}}", means: "mole fraction of i in liquid II" },
      { sym: "\\beta", means: "fraction of the overall liquid that is liquid II (the lever fraction), from 0 to 1" },
      { sym: "K_i^{\\mathrm{I}}", means: "K-value of i evaluated on liquid I at the boiling temperature" },
      { sym: "K_i^{\\mathrm{II}}", means: "K-value of i evaluated on liquid II at the same temperature and pressure" },
      { sym: "T_\\mathrm{b}", means: "the boiling temperature of the two liquids under their vapour", unit: "K" },
    ],
    note: "Where the single-liquid relation and this one differ: the textbook map is drawn on the overall "
      + "liquid with the same equation, and the engine does the same.  At each grid node and each point "
      + "of the singular-point search it solves the one-liquid bubble point, applies a tangent-plane "
      + "stability test, and where the liquid is unstable splits it with the package's own "
      + "liquid-liquid flash and moves the temperature until the vapour fractions sum to one.  Inside "
      + "a two-liquid region the boiling temperature is flat along a tie line, so the ring of "
      + "temperatures cannot type a singular point there; the type is read from the eigenvalues of "
      + "the Jacobian only.  The engine solves two liquids at most.  In the engine: "
      + "src/postProcessing/views/Ternary.cpp; Theory Guide section ternary-heterogeneous.",
  },
];

export const RCM_LIMITS: readonly LessonLimit[] = [
  {
    id: "one-liquid",
    title: "Single liquid phase",
    body: "The homogeneous mixtures of this chapter, the presets of the map above, are one-liquid "
      + "maps: every bubble point the engine returns for them is computed for a single liquid.  Where "
      + "the liquid would split into two, the true map is different and the one-liquid map is wrong "
      + "there; the engine's liquid-liquid flash is asked at the lowest bubble temperature of the map "
      + "only.  The water, ethanol and benzene section is the heterogeneous one: it carries the "
      + "split inside the equilibrium, and it solves two liquids at most.",
  },
  {
    id: "binodal-gap",
    title: "Open ends of the binodal",
    body: "The boiling two-liquid envelope of the heterogeneous map is the set of the two liquids of "
      + "the grid nodes that boil as two liquids, each at its own boiling temperature.  The table "
      + "carries two branches that do not close near the plait point, the composition where the "
      + "two liquids become one: the shortest tie line in the table ends each branch, and the "
      + "plait point, where a tie line has length zero, is not in the table.  The drawing shows the "
      + "gap as it is, with the run's figures given with this limit; the chapter does not close the envelope.  This is a limit of the "
      + "engine's binodal table, not a property of the mixture.",
  },
  {
    id: "no-column",
    title: "Splits from geometry",
    body: "The splits drawn are the limiting splits the rule allows, from the geometry of the map "
      + "alone.  Whether a column reaches them, at which reflux and with how many stages, is a "
      + "column calculation outside this chapter.",
  },
  {
    id: "total-reflux",
    title: "Residue curves and column profiles",
    body: "A residue curve is the path of a batch still.  A column profile at total reflux is a "
      + "distillation line, close to it but different, and at finite reflux the profile differs more.",
  },
  {
    id: "grid",
    title: "Grid resolution",
    body: "The engine is evaluated at the compositions of a triangular grid and the chapter "
      + "interpolates linearly between them (gui/src/case/residueCurves.ts).  An azeotrope is located "
      + "to about one grid cell, and to a tenth of a cell on an edge (a quarter inside) after the "
      + "refinement run.  An azeotrope within one cell of a pure component escapes the search, and two "
      + "singular points closer than a cell may be read as one.",
  },
  {
    id: "pairs",
    title: "Pair parameters of this ternary",
    body: "Each preset uses the catalogue's NRTL pairs, many of them regressions to one laboratory's "
      + "data over a narrow temperature range, used here outside it.  The engine reports each pair it "
      + "extrapolates, and the chapter prints those sentences.  An azeotrope that appears or "
      + "disappears in the model may differ in the plant.",
  },
  {
    id: "ideal-vapour",
    title: "Ideal-gas vapour and vapour-pressure correlations",
    body: "The vapour is an ideal gas and the pure-component vapour pressures are the catalogue's "
      + "correlations; at the higher pressures of the pressure control both are used outside the "
      + "ranges they were fitted on, which the engine announces.",
  },
];

/** The published azeotropes the page compares against, read from MEASURED
 *  points of the cited articles (located through the NIST/TRC ThermoML
 *  Archive and kept in the corpus as bubble-point evidence files).  The
 *  reading -- linear interpolation between the two measured points where
 *  y - x changes sign, or the lowest measured bubble temperature where the
 *  article's series has no vapour -- is this page's, done once and written
 *  in docs/design/residue-curve-maps.md section 6. */
export interface PublishedAzeotrope {
  pair: readonly [string, string];
  /** Mole fraction of pair[0] at the azeotrope, as read. */
  x: string;
  T_K: string;
  P_kPa: number;
  how: string;
  cite: string;
  doi: string;
}

export const PUBLISHED_AZEOTROPES: readonly PublishedAzeotrope[] = [
  {
    pair: ["ethanol", "water"], x: "0.901 to 0.914", T_K: "351.26", P_kPa: 101.3,
    how: "the lowest measured bubble temperature of the series (the article "
      + "reports no vapour for it); both compositions are reached at 351.26 K",
    cite: "Kamihama, Matsuda, Kurihara, Tochigi, Oba, J. Chem. Eng. Data 57 (2012) 339-344",
    doi: "10.1021/je2008704",
  },
  {
    pair: ["isopropanol", "water"], x: "0.685", T_K: "353.11", P_kPa: 100.0,
    how: "where the measured y - x changes sign, between x = 0.658 and 0.716",
    cite: "Orchillés, Miguel, González-Alfaro, Llopis, Vercher, Martínez-Andreu, "
      + "J. Chem. Thermodyn. 110 (2017) 16-24",
    doi: "10.1016/j.jct.2017.02.005",
  },
  {
    pair: ["methylAcetate", "methanol"], x: "0.668", T_K: "326.79", P_kPa: 101.3,
    how: "where the measured y - x changes sign, between x = 0.647 and 0.737",
    cite: "Zhang, Hu, Zhang, Zhang, Sun, Sun, Li, Fluid Phase Equilib. 401 (2015) 1-8",
    doi: "10.1016/j.fluid.2015.04.018",
  },
  {
    pair: ["acetonitrile", "water"], x: "0.693", T_K: "349.65", P_kPa: 101.3,
    how: "where the measured y - x changes sign, between x = 0.594 and 0.696",
    cite: "Li, Li, Zheng, Peng, Liu, J. Chem. Thermodyn. 138 (2019) 366-373",
    doi: "10.1016/j.jct.2019.07.006",
  },
];

export const RCM_QUIZ: readonly QuizQuestion[] = [
  {
    id: "temperature-rises", steps: [1, 3],
    q: "Following a residue curve in the direction the batch runs, what happens to the bubble "
      + "temperature of the pot liquid?",
    options: [
      "It stays constant, because the pressure of the still is fixed",
      "It falls, because the pot loses material",
      "It never falls: the vapour removes what boils easily and the residue gets heavier",
      "It rises and falls in turn as the curve passes a saddle",
    ],
    correct: 2,
    feedback: "The vapour is richer in the more volatile components, so the liquid left behind "
      + "boils higher and higher.  The arrow on a residue curve therefore points to higher "
      + "temperature, and two curves cannot cross (sections Residue curve and Boiling temperature "
      + "along a residue curve).",
  },
  {
    id: "node-types", steps: [4],
    q: "Where do residue curves begin and end on the triangle?",
    options: [
      "They begin at the stable node and end at the unstable node",
      "They begin at the unstable node, the lowest-boiling point of its neighbourhood, and end at a stable node",
      "They begin and end at saddles, which are the extremes of temperature",
      "They begin at the feed composition and end at the pure heavy component",
    ],
    correct: 1,
    feedback: "Curves leave the unstable node (lowest boiling around it) and arrive at a stable "
      + "node (highest boiling around it); a saddle is approached and then left, since it is higher "
      + "in some directions and lower in others.",
  },
  {
    id: "boundary", steps: [5, 6],
    q: "A feed lies in one distillation region.  Why is a distillation boundary a limit to what a "
      + "simple column can make from it?",
    options: [
      "The products lie approximately in the feed's region, so a boundary stops a simple column",
      "The boundary is a wall of solid material that the vapour cannot cross",
      "The boundary fixes the reflux ratio the column must use",
      "A boundary only matters when the mixture has two liquid phases",
    ],
    correct: 0,
    feedback: "The distillate and bottoms lie in the same region as the feed, with the three points "
      + "on a straight material-balance line.  Boundaries come from saddles and divide the triangle "
      + "into regions; only the curvature of a boundary lets a column deliver products on both sides.",
  },
  {
    id: "crossing", steps: [7],
    q: "Which of these can move a feed to the other side of a distillation boundary?",
    options: [
      "Raising the reflux ratio of the same column on the same mixture",
      "Adding more stages to the same column",
      "Changing the pressure, or adding an entrainer, or mixing a recycle into the feed",
      "Reading the map at a finer grid",
    ],
    correct: 2,
    feedback: "A boundary limits a simple column on a fixed mixture at a fixed pressure.  Pressure "
      + "moves azeotropes, an entrainer changes the map, and a recycle moves the feed point; reflux, "
      + "stages and grid fineness change none of these.",
  },
  {
    id: "tie-line-lever", steps: [10],
    q: "A tie line joins liquid I, with a water mole fraction of 0.80, to liquid II, with 0.10.  An overall "
      + "liquid with a water mole fraction of 0.20 lies on it.  What fraction of that liquid is liquid II?",
    options: ["0.14", "0.50", "0.75", "0.86"],
    correct: 3,
    feedback: "The lever rule on the water mole fraction: the overall value is "
      + "(1 - beta)(0.80) + beta(0.10), so beta = (0.80 - 0.20)/(0.80 - 0.10) = 0.857, about 0.86.  The "
      + "fraction of liquid I is the remainder, 0.14: the overall liquid lies nearer liquid II, which is "
      + "therefore the larger layer (section Heterogeneous map: boiling with two liquids).",
  },
  {
    id: "hetero-freedom", steps: [10],
    q: "A ternary mixture boils as two liquids under one vapour at a fixed pressure.  How many degrees "
      + "of freedom has that state, and how many remain at a heterogeneous azeotrope, where the vapour "
      + "has the overall composition of the liquid?",
    options: ["Two, then one", "One, then none", "None, then none", "Three, then two"],
    correct: 1,
    feedback: "The phase rule gives C - pi + 2 = 3 - 3 + 2 = 2 degrees of freedom, and fixing the "
      + "pressure leaves 1: one parameter selects the tie line, and with it the boiling temperature and "
      + "the vapour.  The azeotrope adds one condition, that the tie line passes through its own vapour, "
      + "which leaves 0: an isolated point, as in the table of singular points.",
  },
  {
    id: "decanter-boundary", steps: [10, 5],
    q: "Why can a decanter move a composition across a distillation boundary that a column cannot cross?",
    options: [
      "The decanter heats the liquid above the boundary's temperature",
      "The boundary is a property of the vapour, which the decanter removes",
      "It separates the liquids along a tie line, and their compositions lie on both sides",
      "It lowers the pressure, which moves every boundary",
    ],
    correct: 2,
    feedback: "A boundary limits the paths of vaporisation and condensation.  A liquid-liquid split follows "
      + "a tie line, a path the boundary does not constrain, so the two liquids can lie in different "
      + "distillation regions, as in the worked example on the decanter.",
  },
];
