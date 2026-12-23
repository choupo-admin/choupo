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
  Liquid-liquid extraction on the triangular diagram, as DATA: the text of
  the handbook chapter the tie-triangle page draws (C535,
  docs/design/c535-handbook-chapter.md).  One step per section, titled by its
  quantity or method.  Each relation is written as the engine evaluates it
  (src/unitOperations/flash/IsothermalFlash.cpp and LiquidLiquidSplit.H for the
  two-liquid equilibrium, src/propertyOps/PropertyScanTernary.cpp for the
  map, src/unitOperations/separation/Extractor.cpp for the cascade); where
  the textbook construction differs, both are given and named.

  No number of a run is typed here: every value of a worked example is read
  from the engine's run by the page (TieTriangleTool.tsx).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The chapter's opening paragraph: its summary. */
export const HUNTER_NASH_OPENING = "Liquid-liquid extraction removes a solute from a carrier liquid "
  + "by contact with a solvent that is only partly miscible with the carrier.  At fixed temperature "
  + "and pressure a ternary mixture is one point of a triangular diagram; mixtures inside the "
  + "two-liquid region separate into an extract and a raffinate joined by a tie line, and every "
  + "material balance is a straight line read by the lever rule.  In a countercurrent cascade of "
  + "equilibrium stages the net flow \\(\\Delta = F - E_1 = R_N - S\\) is the same at every section, so "
  + "every operating line passes through one difference point, and stages are stepped off by "
  + "alternating tie lines with lines through it (the Hunter-Nash construction).  The diagram below "
  + "is the engine's solution for water (carrier), ethanol (solute) and benzene (solvent) at 25 °C "
  + "and atmospheric pressure, in mole fractions, with activity coefficients from UNIFAC: the "
  + "two-liquid map of a ternary scan and the cascade set in the controls.";

export const HUNTER_NASH_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Triangular diagram",
    body: "A ternary liquid at fixed temperature and pressure has two independent composition "
      + "variables, so its states fill a plane.  On the equilateral triangle each vertex is a pure "
      + "component, each side a binary mixture, and the fraction of a component in an interior "
      + "point is proportional to the perpendicular distance of the point from the side opposite "
      + "that component's vertex.  In this chapter the carrier (water) is the lower-left vertex, "
      + "the solvent (benzene) the lower-right and the solute (ethanol) the apex.",
    formula: String.raw`x_A + x_C + x_S = 1`,
    where: [
      { sym: "x_A", means: "mole fraction of the carrier, the liquid that holds the solute in the feed",
        unit: "mol/mol" },
      { sym: "x_C", means: "mole fraction of the solute, the component to be transferred",
        unit: "mol/mol" },
      { sym: "x_S", means: "mole fraction of the solvent, the liquid that takes the solute up",
        unit: "mol/mol" },
    ],
    note: "The engine works in moles: every flow of this chapter is a molar flow and every point "
      + "of the diagram a mole fraction.  Handbook diagrams of extraction are commonly drawn in "
      + "mass fractions with mass flows.  The constructions are the same in either basis, provided "
      + "the flows and the fractions share it; a {@tie-line|tie line} or a binodal curve read from a "
      + "mass-fraction chart is a different curve from the one drawn here.",
  },
  {
    n: 2,
    title: "Lever rule and the mixing point",
    body: "The mixture of two streams lies on the straight line that joins them, because each "
      + "{@component-balance|component balance} is linear in the flows.  For the feed \\(F\\) and the solvent \\(S\\) of an "
      + "extractor the mixture is the mixing point \\(M\\); it divides the segment FS in inverse "
      + "proportion to the two flows, so it lies nearer the larger stream.  The same rule applies to "
      + "any stream that separates into two: the three points are collinear and the two arms are "
      + "inversely proportional to the two product flows.",
    formula: String.raw`M = F + S \qquad M\,x_{i,M} = F\,x_{i,F} + S\,x_{i,S} \qquad \frac{S}{F} = \frac{\overline{FM}}{\overline{MS}}`,
    where: [
      { sym: "M", means: "the mixing point: the total of feed and solvent, a point of the diagram "
        + "and not a stream of the flowsheet", unit: "mol/s as a flow; a composition as plotted" },
      { sym: "F", means: "the feed, carrier and solute, entering the cascade at stage 1", unit: "mol/s" },
      { sym: "S", means: "the solvent stream, entering the cascade at stage N", unit: "mol/s" },
      { sym: "x_{i,M}", means: "mole fraction of component i in the mixing point; the second "
        + "subscript names the stream or point throughout the chapter", unit: "mol/mol" },
      { sym: "x_{i,F}", means: "mole fraction of component i in the feed", unit: "mol/mol" },
      { sym: "x_{i,S}", means: "mole fraction of component i in the solvent stream", unit: "mol/mol" },
      { sym: "\\overline{FM} \\,/\\, \\overline{MS}", means: "the two segments into which M divides the "
        + "line FS, measured on the diagram; each is opposite the stream whose flow it is "
        + "proportional to", unit: "a length on the triangle" },
    ],
    note: "The extractor of the engine takes exactly two inlets, the feed and then the solvent "
      + "(src/unitOperations/separation/Extractor.cpp).  The page locates M twice: by the {@lever-rule|lever "
      + "rule} from the two inlet flows and compositions, and as the crossing of the line FS with "
      + "the line that joins the two products.  The two agree to the overall balance of the run.",
  },
  {
    n: 3,
    title: "Binodal curve and tie lines",
    body: "A mixture inside the two-liquid region separates into two liquids, \\(\\alpha\\) and "
      + "\\(\\beta\\), in which every component has the same activity.  The locus of the coexisting "
      + "compositions is the binodal (solubility) curve; the straight segment that joins one "
      + "coexisting pair is a tie line, and the overall composition lies on it by the lever rule.  "
      + "Tie lines are not parallel: their slope follows the distribution ratio \\(K_{D,i}\\) of the "
      + "solute, which varies with composition.",
    formula: String.raw`x_i^{\alpha}\,\gamma_i^{\alpha} = x_i^{\beta}\,\gamma_i^{\beta} \qquad z_i = (1-\beta)\,x_i^{\alpha} + \beta\,x_i^{\beta} \qquad K_{D,i} = \frac{x_i^{E}}{x_i^{R}}`,
    where: [
      { sym: "x_i^{\\alpha}", means: "mole fraction of component i in the liquid named by the "
        + "superscript: the two liquids α and β of the equilibrium, or the extract E and the "
        + "raffinate R once they are named", unit: "mol/mol" },
      { sym: "\\gamma_i^{\\alpha}", means: "{@activity-coefficient|activity coefficient} of component i in that liquid, here "
        + "from {@unifac|UNIFAC} at the temperature of the diagram", unit: "-" },
      { sym: "z_i", means: "overall mole fraction of component i in the mixture that separates",
        unit: "mol/mol" },
      { sym: "\\beta", means: "fraction of the mixture, in moles, that forms liquid β",
        unit: "mol/mol" },
      { sym: "K_{D,i}", means: "distribution ratio of component i between the two liquids of one "
        + "tie line, extract over raffinate, in mole fractions", unit: "-" },
    ],
    note: "The engine tests the mixture for stability, takes the second liquid that the test finds as the start, "
      + "improves the two compositions by {@fixed-point-iteration|successive substitution} and "
      + "finishes with a {@newton-method|Newton iteration} on the "
      + "equal-activity equations above, accepted only when it converges, the two liquids stay "
      + "distinct and the {@gibbs-energy|Gibbs energy} is not raised (IsothermalFlash.cpp, LiquidLiquidSplit.H).  "
      + "The start matters because an iteration from the feed itself can converge to the trivial root in which "
      + "both liquids equal the feed.  Only when this route fails does the engine find the two liquids by minimizing the Gibbs energy of mixing "
      + "with a simplex search from several starting points.  The "
      + "map of the diagram is the ternary scan (PropertyScanTernary.cpp): this flash at every "
      + "interior node of a triangular grid, each node classified as one liquid or two, and the "
      + "tie line of every k-th two-liquid node written out.  The handbook procedure starts from "
      + "measured tie lines and interpolates between them with a conjugate line or a distribution "
      + "curve.  Here every tie line is a computed equilibrium and its two ends are two points of "
      + "the binodal curve; the page joins no curve through them.  The activity coefficients are "
      + "predicted by group contributions, not fitted to measured tie lines of this system.",
  },
  {
    n: 4,
    title: "Plait point",
    body: "Along the binodal curve the two coexisting liquids approach each other as the solute "
      + "content rises, and at the plait point they are identical: the tie line has zero length "
      + "and the distribution ratio of every component is 1.  The plait point is the critical "
      + "point of the ternary mixture at the temperature of the diagram.  It lies on the binodal "
      + "curve, in general not at its maximum solute content, on the side toward which the tie "
      + "lines slope.  An extract or a raffinate cannot be richer in solute than the binodal "
      + "curve allows, and near the plait point the two liquids differ too little to be separated "
      + "by settling.",
    note: "The engine locates no plait point: the scan classifies grid nodes and the flash solves "
      + "tie lines, and neither solves the {@critical-point|critical-point} conditions.  Close to it the Newton "
      + "iteration of the flash returns the trivial root, which the engine recognizes by a "
      + "composition difference below 1e-6 between the two liquids and discards "
      + "(LiquidLiquidSplit.H).  The page reports the shortest tie line the scan published, which "
      + "bounds the plait point on one side only.",
  },
  {
    n: 5,
    title: "Single equilibrium stage",
    body: "In one {@equilibrium-stage|equilibrium stage} the feed and the solvent are mixed and the mixture, if it "
      + "lies inside the two-liquid region, settles into the extract \\(E\\) and the raffinate "
      + "\\(R\\) at the two ends of the tie line through \\(M\\).  The split of the flows follows "
      + "from the lever rule on that tie line.  The {@recovery|recovery} \\(\\eta_i\\) is the fraction of a "
      + "component that leaves in the extract.",
    formula: String.raw`M = E + R \qquad \frac{E}{R} = \frac{\overline{RM}}{\overline{ME}} \qquad \eta_i = \frac{E\,x_{i,E}}{F\,x_{i,F} + S\,x_{i,S}}`,
    where: [
      { sym: "E", means: "the extract, the liquid richer in the solvent; in a cascade \\(E_j\\) leaves "
        + "stage j", unit: "mol/s" },
      { sym: "R", means: "the raffinate, the liquid richer in the carrier; in a cascade \\(R_j\\) "
        + "leaves stage j.  The same letter is the reflux ratio in distillation and the gas "
        + "constant in equilibrium expressions", unit: "mol/s" },
      { sym: "\\overline{RM} \\,/\\, \\overline{ME}", means: "the two segments into which M divides the "
        + "tie line RE", unit: "a length on the triangle" },
      { sym: "x_{i,E}", means: "mole fraction of component i in the extract", unit: "mol/mol" },
      { sym: "\\eta_i", means: "recovery of component i to the extract, as the engine reports it "
        + "(recovery_<component>)", unit: "mol/mol" },
    ],
    note: "With one stage the engine's extractor is one two-liquid flash of the combined inlet "
      + "at the temperature and pressure of the unit (Extractor.cpp).  The flash returns an "
      + "unordered pair of liquids; the engine names as extract the one with the larger mole "
      + "fraction of the declared solvent species (the case's entry operation.solvent, or by default the "
      + "dominant component of the solvent stream).  The engine's recovery divides by all of "
      + "component i fed, in the feed and in the solvent; the usual textbook recovery divides by "
      + "the solute of the feed alone, and the two are equal when the solvent enters free of "
      + "solute.  A mixture the flash finds stable as one liquid leaves whole on the raffinate "
      + "port, and the unit reports how many stages separated (splitStages).",
  },
  {
    n: 6,
    title: "Cascade of extraction stages",
    body: "In a {@countercurrent-contact|countercurrent cascade} of \\(N\\) equilibrium stages the feed enters stage 1 and "
      + "the solvent stage \\(N\\); the raffinate passes from stage 1 to stage \\(N\\) and the "
      + "extract from stage \\(N\\) to stage 1.  The products are the final extract \\(E_1\\), which "
      + "leaves the stage the feed enters, and the final raffinate \\(R_N\\), which leaves the stage "
      + "the solvent enters.  Each stage receives the raffinate of the stage before and the "
      + "extract of the stage after, and its two leaving liquids are in equilibrium.",
    formula: String.raw`R_{j-1} + E_{j+1} = R_j + E_j \qquad R_0 = F \qquad E_{N+1} = S`,
    where: [
      { sym: "R_j", means: "raffinate leaving stage j", unit: "mol/s" },
      { sym: "R_{j-1}", means: "raffinate arriving at stage j from stage j − 1; for stage 1 it is "
        + "the feed, written \\(R_0\\)", unit: "mol/s" },
      { sym: "E_j", means: "extract leaving stage j", unit: "mol/s" },
      { sym: "E_{j+1}", means: "extract arriving at stage j from stage j + 1", unit: "mol/s" },
      { sym: "E_{N+1}", means: "the stream arriving at stage N from the solvent end: the solvent "
        + "stream", unit: "mol/s" },
      { sym: "N", means: "number of equilibrium stages of the cascade", unit: "-" },
    ],
    note: "The engine rates a cascade: the number of stages, the two inlet streams and the "
      + "temperature are given, and \\(E_1\\) and \\(R_N\\) are results.  The textbook design "
      + "problem is the reverse: the raffinate composition is specified and the number of stages "
      + "is sought.  The engine solves the stage equations by successive substitution "
      + "(Extractor.cpp): every extract starts as the solvent stream and every raffinate as the "
      + "feed; the stages are swept from 1 to N, each solved as one two-liquid flash of its two "
      + "arriving streams, and each leaving stream is moved halfway to the flash result "
      + "(relaxation factor 0.5).  The sweeps stop when the overall balance "
      + "|F + S − E_1 − R_N| / (F + S) falls below 1e-8, or after 60 sweeps without improvement, "
      + "in which case the run counts as converged only below 1e-7; the limit is 800 sweeps.  "
      + "The stage compositions published are those of the last flash of each stage and the "
      + "flows are the relaxed ones.  The KPI distribution_<component> is the ratio of the mole "
      + "fractions in the two products, \\(E_1\\) over \\(R_N\\); these two streams leave opposite "
      + "ends of the cascade and are not in equilibrium, so it is not the distribution ratio "
      + "\\(K_{D,i}\\) of a tie line.",
  },
  {
    n: 7,
    title: "Difference point",
    body: "A balance around stages 1 to \\(j\\) gives \\(F + E_{j+1} = E_1 + R_j\\).  The difference "
      + "\\(R_j - E_{j+1}\\) is therefore the same at every section of the cascade: it is the net "
      + "flow \\(\\Delta\\) toward the raffinate end.  On the diagram a difference of two streams lies "
      + "on the line through them, outside the segment, so \\(\\Delta\\), \\(R_j\\) and \\(E_{j+1}\\) are "
      + "collinear for every \\(j\\): every {@operating-line|operating line} passes through the one point \\(\\Delta\\), "
      + "which is found as the crossing of the line through \\(F\\) and \\(E_1\\) with the line through "
      + "\\(R_N\\) and \\(S\\).",
    formula: String.raw`\Delta = F - E_1 = R_j - E_{j+1} = R_N - S \qquad x_{i,\Delta} = \frac{F\,x_{i,F} - E_1\,x_{i,E_1}}{F - E_1}`,
    where: [
      { sym: "\\Delta", means: "the difference point: the net flow that passes every section of "
        + "the cascade toward the raffinate end.  It is negative when the final extract is larger "
        + "than the feed", unit: "mol/s as a net flow" },
      { sym: "E_1", means: "the final extract, leaving stage 1", unit: "mol/s" },
      { sym: "x_{i,\\Delta}", means: "coordinate of the difference point for component i: the net "
        + "flow of the component divided by the total net flow", unit: "mol/mol" },
      { sym: "x_{i,E_1}", means: "mole fraction of component i in the final extract", unit: "mol/mol" },
      { sym: "R_N", means: "the final raffinate, leaving stage N", unit: "mol/s" },
    ],
    note: "\\(\\Delta\\) is a difference of flows and not a mixture, so its coordinates "
      + "\\(x_{i,\\Delta}\\) are not bound to the interval from 0 to 1 and the point usually lies "
      + "outside the triangle.  When the two defining lines are parallel the net flow is zero and "
      + "the point is at infinity; the operating lines are then parallel.  The engine evaluates "
      + "no difference point: its cascade is solved from the stage balances and equilibria "
      + "alone.  The page constructs \\(\\Delta\\) from the four terminal streams of the engine's "
      + "run and draws it when the frame is set to include it.",
  },
  {
    n: 8,
    title: "Stepping off stages (Hunter-Nash)",
    body: "The graphical solution alternates the two relations of a stage.  From the final "
      + "extract \\(E_1\\) the tie line gives \\(R_1\\), the raffinate in equilibrium with it; the line "
      + "through \\(\\Delta\\) and \\(R_1\\) cuts the extract branch of the binodal curve at \\(E_2\\); the "
      + "tie line through \\(E_2\\) gives \\(R_2\\); and so on until a raffinate at or beyond the "
      + "specified \\(R_N\\) is reached.  The number of tie lines drawn is the number of equilibrium "
      + "stages.  The construction needs the tie line through an arbitrary point of the binodal "
      + "curve, which on paper is interpolated between the plotted ones.",
    note: "The page steps on the stages of the engine's cascade and interpolates no tie line.  "
      + "The thick segments are the pairs \\(R_j\\), \\(E_j\\) the engine solved, and each operating "
      + "line is drawn through \\(\\Delta\\) and the engine's \\(R_j\\).  The Hunter-Nash statement is "
      + "that the engine's \\(E_{j+1}\\) lies on that line; the page reports its perpendicular "
      + "distance from it, with the triangle edge as unit, for every section that did not define "
      + "\\(\\Delta\\).  The count of stages for a required raffinate is obtained in the reverse "
      + "sense: the number of stages is set in the controls and \\(R_N\\) is read.",
  },
  {
    n: 9,
    title: "Minimum solvent-to-feed ratio",
    body: "For a specified raffinate, reducing the solvent rate moves \\(M\\) toward \\(F\\) and the "
      + "difference point with it, until an operating line coincides with a tie line.  At that "
      + "{@composition-pinch|pinch} the composition stops changing from stage to stage and the required number of "
      + "stages is infinite: the solvent rate is the minimum.  Each tie line extended to the line "
      + "through \\(S\\) and \\(R_N\\) gives a candidate difference point, and the one that requires "
      + "the largest solvent rate governs.  Commonly it is the tie line that, extended, passes "
      + "through the feed point: the final extract \\(E_{1,\\min}\\) is then its extract end, "
      + "\\(M_{\\min}\\) is the crossing of the line through \\(E_{1,\\min}\\) and \\(R_N\\) with the line "
      + "FS, and the ratio follows from the lever rule.  A working solvent rate is chosen above "
      + "the minimum.",
    formula: String.raw`\left(\frac{S}{F}\right)_{\min} = \frac{\overline{F M_{\min}}}{\overline{M_{\min} S}}`,
    where: [
      { sym: "\\left(\\frac{S}{F}\\right)_{\\min}", means: "minimum solvent-to-feed ratio for the "
        + "specified raffinate, on the molar basis of the diagram", unit: "mol/mol" },
      { sym: "\\overline{F M_{\\min}} \\,/\\, \\overline{M_{\\min} S}", means: "the two segments into "
        + "which the mixing point at minimum solvent, \\(M_{\\min}\\), divides the line FS",
        unit: "a length on the triangle" },
    ],
    note: "The engine evaluates no minimum solvent rate: it rates the cascade it is given.  The "
      + "page applies the construction to the raffinate \\(R_N\\) of the current run with the pinch "
      + "at the feed end.  The tie line through \\(F\\) is not among the published ones, so the page "
      + "uses the two published tie lines whose extensions pass nearest to \\(F\\), one on each "
      + "side, and reports the two ratios as an interval; publishing more tie lines narrows it.  "
      + "A cascade whose own ratio lies inside or just above the interval is close to the pinch: "
      + "its final extract is nearly in equilibrium with the feed and further stages add little.",
  },
  {
    n: 10,
    title: "Assumptions of the engine's extractor",
    body: "The extractor of the engine is a cascade of equilibrium stages: no stage efficiency "
      + "enters and no rate of mass transfer.  It is isothermal at one declared temperature "
      + "(the case's entry operation.temperature, by default the feed temperature) and at the feed pressure; no "
      + "energy balance is solved and the heat of mixing is neglected.  The two liquids are the "
      + "two liquid phases declared in the thermodynamic package of the case, here both on "
      + "UNIFAC.  Flows and compositions are molar.  A stage whose mixture is stable as one liquid "
      + "passes it on as raffinate; a stage for which the stability test finds a separation and "
      + "the flash finds none stops the run with an error, and so does a cascade that fails its "
      + "overall balance.",
    note: "When the flash's tangent-plane test finds that one of the two converged liquids would "
      + "itself separate further, the engine prints a stability warning and keeps the result; the "
      + "page shows the warning above the diagram.  The unit also reports a Kremser estimate of "
      + "the number of stages on solute-free ratios (N_shortcut), computed from the distribution "
      + "at the two ends of its own solution with a geometric-mean extraction factor.  That "
      + "estimate assumes a straight equilibrium line and immiscible solvents and decides "
      + "nothing in the solution.",
  },
];

export const HUNTER_NASH_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "ternary",
    title: "Three components",
    body: "The construction requires two independent compositions, which fit in a plane.  A "
      + "mixed solvent or a second solute adds a component, and such systems are solved as "
      + "equations, as the engine's extractor does for any number of components; they are not "
      + "drawn.",
  },
  {
    id: "no-binodal",
    title: "Binodal curve between the published tie-line ends",
    body: "The engine publishes tie-line ends and a classification of grid nodes.  Each end is a "
      + "computed point of the binodal curve; the curve between two ends is not computed, and the "
      + "page draws none.  The plait point and the spinodal curve are likewise outside what the "
      + "scan solves.",
  },
  {
    id: "engine-stages",
    title: "Stage count by rating",
    body: "The staircase is the cascade the engine converged for the number of stages set in the "
      + "controls.  A graphical count for a specified raffinate needs the tie line through an "
      + "arbitrary composition, which the page does not interpolate.  The raffinate reached by a "
      + "given number of stages is read from the run.",
  },
  {
    id: "isothermal",
    title: "One temperature",
    body: "The tie lines and the cascade are computed at one temperature.  The two-liquid region "
      + "changes with temperature and can lose its plait point; the map and the cascade are tied "
      + "to the same temperature on this page, which carries no temperature control.",
  },
  {
    id: "predicted-equilibrium",
    title: "Predicted activity coefficients",
    body: "The two-liquid region is a UNIFAC prediction for water, ethanol and benzene.  It is "
      + "not a regression of measured tie lines of this system, and its solubilities and "
      + "distribution ratios differ from measured ones.  A design uses measured liquid-liquid "
      + "data or parameters fitted to them.",
  },
  {
    id: "minimum-solvent-interval",
    title: "Minimum solvent ratio as an interval",
    body: "The minimum solvent-to-feed ratio of the page takes the pinch at the feed end and "
      + "uses the two published tie lines nearest to the feed point.  A pinch at another tie "
      + "line, where it governs, gives a larger minimum than the interval shown.",
  },
];

/** The problems at the foot of the chapter; the ids are stable. */
export const HUNTER_NASH_QUIZ: readonly QuizQuestion[] = [
  {
    id: "triangle", steps: [1],
    q: "Why is a ternary liquid at fixed temperature and pressure represented on a plane?",
    options: [
      "Three mole fractions that sum to one leave two independent compositions",
      "Extraction uses more stages than distillation",
      "The temperature varies along the cascade",
      "The solvent is a gas",
    ],
    correct: 0,
    feedback: "Carrier, solute and solvent fractions sum to one, so two of them fix the "
      + "composition and the states fill a triangle.",
  },
  {
    id: "mixing", steps: [2],
    q: "Where does the mixture of two streams lie on the triangular diagram?",
    options: [
      "On the straight line joining them, nearer the larger stream",
      "At the center of the triangle",
      "On the plait point",
      "On the nearest side",
    ],
    correct: 0,
    feedback: "Each component balance is linear in the flows, so the mixture divides the "
      + "segment in inverse proportion to the two flows: the lever rule.",
  },
  {
    id: "tie-lines", steps: [3, 4],
    q: "How do the tie lines of a ternary two-liquid region behave as the solute content rises?",
    options: [
      "They stay parallel",
      "Their slope changes with composition and their length falls to zero at the plait point",
      "They all pass through the solvent vertex",
      "They coincide with the operating lines",
    ],
    correct: 1,
    feedback: "The distribution ratio of the solute varies with composition, so the slope "
      + "varies; at the plait point the two liquids are identical.",
  },
  {
    id: "delta", steps: [7],
    q: "The difference point of a cascade lies outside the triangle.  Is the construction in error?",
    options: [
      "Yes: a composition cannot lie outside the triangle",
      "No: it is a difference of flows, and its coordinates are not bound to the interval 0 to 1",
      "Yes: the feed composition is wrong",
      "Only when the solvent is pure",
    ],
    correct: 1,
    feedback: "The difference point is the net flow through every section, not a mixture; a "
      + "negative coordinate is a net flow of that component in the opposite sense.",
  },
  {
    id: "stepping", steps: [8],
    q: "How is one stage stepped off in the Hunter-Nash construction?",
    options: [
      "A tie line between an extract and its raffinate, then a line through the difference point to the next extract",
      "Two operating lines and the diagonal",
      "A vertical line from the feed point",
      "A line from the plait point to the solvent vertex",
    ],
    correct: 0,
    feedback: "Equilibrium along the tie line, then the balance along the line through the "
      + "difference point, alternately.",
  },
  {
    id: "minimum-solvent", steps: [9],
    q: "What happens to the number of stages as the solvent rate is reduced to its minimum for a specified raffinate?",
    options: [
      "It falls to one",
      "It becomes infinite, because an operating line coincides with a tie line",
      "It is unchanged",
      "The two-liquid region disappears",
    ],
    correct: 1,
    feedback: "At the pinch the composition stops changing from stage to stage, so no finite "
      + "number of stages reaches the specified raffinate.",
  },
];
