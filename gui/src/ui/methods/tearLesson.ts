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
  The tear-stream chapter, as DATA (C535, handbook form), so that the
  arithmetic it states can be recomputed against `tearMath` in
  tests/tearChapter.test.ts.

  THE CHAPTER.  Eight sections, each titled by its quantity or method: the
  sequential solution in declared order, the tear and the fixed-point
  problem, backward edges, cycles and order mistakes, tear variables and the
  cost of a sweep, the minimum number of tears, the iteration matrix under a
  change of cut, and the engine's plan validation with its seven named
  refusals.  The central relation is the criterion for a backward edge,
  pos(consumer) <= pos(producer), derived in the third section; the
  minimum-tear count is derived in the sixth as a minimum feedback arc set.

  Sections 1 to 7 work on three teaching graphs declared in tearMath (named
  boxes and arrows, no thermodynamics) and on small matrices; the engine
  appears in sections 5 and 8, running process03_recycle.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's opening paragraph: its summary. */
export const TEAR_OPENING = "A sequential-modular simulator solves the units once, in the order in which they "
  + "are declared.  A recycle has no first unit, so one stream of each cycle is assumed, the units are "
  + "solved in order, and the stream returned is compared with the stream assumed: that stream is the "
  + "tear, and the comparison is the fixed-point problem x = G(x).  A stream needs a tear exactly when "
  + "it arrives at a unit that has already been solved, that is, when its consumer is at or before its "
  + "producer in the declared order.  For a given order the tear set is therefore forced; the fewest "
  + "tears a flowsheet can be solved with is the minimum over valid orders, which equals the size of a "
  + "minimum feedback arc set of the unit graph.  The engine detects every cycle and refuses an "
  + "inconsistent plan by name; the choice of order, and with it the choice of tears, is the author's.  "
  + "The figures work on three teaching graphs; the engine runs the tutorial recycle process03_recycle.";

export const TEAR_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Sequential solution in declared order",
    body: "The engine takes the flattened unit list and executes it once per pass in declared order.  It "
      + "does not topologically sort the list and does not decide which unit is ready.  When a unit is "
      + "reached, its inlet streams are read from the stream registry; the result is correct only if "
      + "every inlet is a feed of the domain, the outlet of a unit earlier in the list, or a declared "
      + "tear.  The engine checks this once the tear list is final and the state of every stream has been "
      + "read from the case's 0/ directory, and before any unit is solved: a plan that violates it is "
      + "refused by name (the seven refusals are listed in the last section) and writes no converged/ "
      + "state.  The refusal replaced an earlier behaviour in which a unit whose feed had not been "
      + "computed read the seed value in 0/ and returned a plausible number at exit code 0.  The standard "
      + "treatment of the ordering of a sequential-modular flowsheet is the partitioning, precedence "
      + "ordering and tearing material of Westerberg, Hutchison, Motard and Winter (1979, Process "
      + "Flowsheeting).",
    note: "In the engine: Flowsheet::validateSequentialPlan in src/unitOperations/flowsheet/Flowsheet.cpp "
      + "validates the order against the declared tears, and a refusal is raised before any unit is "
      + "solved.",
  },
  {
    n: 2,
    title: "Tear stream and the fixed-point problem",
    defines: [
      { id: "tear-stream", name: "Tear stream",
        terms: ["tear stream", "tear streams"] },
    ],
    body: "In a cycle every unit needs the output of another, so no unit has all its feeds known.  Cutting "
      + "one stream of the cycle, the tear stream, leaves a chain that can be solved from one end to the other.  The cut "
      + "stream then has two roles: an assumed input x at the head of the chain and a computed output "
      + "G(x) at its tail, where G is one pass through the flowsheet in declared order.  The recycle is "
      + "converged when the two agree, x = G(x), or equivalently when the tear {@residual|residual} r(x) = G(x) - x "
      + "vanishes.  The default solver of the engine applies {@newton-method|Newton's method} to r with a {@finite-difference-jacobian|finite-difference} "
      + "{@jacobian|Jacobian}; Wegstein's method and {@fixed-point-iteration|direct substitution}, with or without relaxation, are selected "
      + "with `recycleSolver`.  The tear vector is the whole state of the cut stream: its flow, "
      + "composition, temperature and pressure.",
    derivation: [
      { step: "Cut one stream of each cycle.  The units can then be solved in a single pass from the "
          + "assumed tear to the returned tear.",
        eq: String.raw`x_{\mathrm{assumed}} \;\longrightarrow\; \text{one pass in declared order} \;\longrightarrow\; G(x_{\mathrm{assumed}})`},
      { step: "The assumption is consistent when the stream returned equals the stream assumed.",
        eq: String.raw`x = G(x)`},
      { step: "In residual form, with the iteration of the default solver.",
        eq: String.raw`r(x) = G(x) - x = 0, \qquad J_{r}\,\Delta x = -\,r(x)`},
    ],
    formula: String.raw`x = G(x) \qquad\qquad r(x) = G(x) - x`,
    where: [
      { sym: "x", means: "the tear vector: flow, composition, temperature and pressure of the cut stream" },
      { sym: "G", means: "one pass through the flowsheet in declared order, from the assumed tear to the returned tear" },
      { sym: "x_{\\mathrm{assumed}}", means: "the tear vector handed to the first unit of the chain" },
      { sym: "r", means: "the tear residual, the difference between the returned and the assumed tear" },
      { sym: "J_{r}", means: "the Jacobian of the residual with respect to the tear vector" },
      { sym: "\\Delta x", means: "the Newton step in the tear vector" },
    ],
    note: "In the engine: the recycle outer loop in Flowsheet.cpp; the Newton branch packs the tear vector "
      + "as component flows, temperature and pressure, the Wegstein branch as flow, mole fractions, "
      + "temperature and pressure.  The relaxation and Wegstein chapters treat the iteration itself.",
  },
  {
    n: 3,
    title: "Backward edges",
    body: "Because the units are solved in declared order, a stream needs a cut exactly when it arrives at "
      + "a unit that has already been solved.  Each unit has a position in the list; a stream runs from "
      + "the position of its producer to the position of its consumer.  It is backward when the consumer "
      + "is at or before the producer; a consumer at the same position is a unit that feeds on its own "
      + "outlet, a cycle of one unit.  A forward stream needs no cut and the engine refuses it as a tear "
      + "(FORWARD TEAR).  A backward stream that lies on a cycle must be declared, and one that is not "
      + "declared is refused (MISSING TEAR).  For a given order the tear set is therefore not a choice: "
      + "it is the set of backward edges that close cycles.  The statement is the premise of the "
      + "ordering methods of the sequential-modular literature, where the tear set follows from the "
      + "precedence order (Barkley and Motard 1972; Upadhye and Grens 1975).",
    derivation: [
      { step: "Number the units in the declared order.  A stream from producer p to consumer c is "
          + "read after it is written only if the consumer is later in the list.",
        eq: String.raw`\text{forward} \iff \mathrm{pos}(c) > \mathrm{pos}(p)`},
      { step: "Every stream not forward is read before it is written in the same pass.  A one-unit "
          + "cycle, c = p, belongs to this case.",
        eq: String.raw`\text{backward} \iff \mathrm{pos}(c) \le \mathrm{pos}(p)`},
      { step: "A backward stream on a cycle must be assumed, and no forward stream may be assumed, so "
          + "the declared tears are the backward streams that close a cycle.",
        eq: String.raw`T(\pi) = \{\, e : \mathrm{pos}(c_{e}) \le \mathrm{pos}(p_{e}) \ \text{and } e \text{ lies on a cycle} \,\}`},
    ],
    formula: String.raw`\text{backward} \iff \mathrm{pos}(c) \le \mathrm{pos}(p)`,
    where: [
      { sym: "\\mathrm{pos}", means: "the position of a unit in the declared list; the first unit has position 0" },
      { sym: "p", means: "the producing unit of a stream" },
      { sym: "c", means: "the consuming unit of a stream" },
      { sym: "T(\\pi)", means: "the tear set forced by the order pi" },
      { sym: "\\pi", means: "an order of the units" },
      { sym: "e", means: "a stream between two units" },
      { sym: "c_{e}", means: "the consumer of stream e" },
      { sym: "p_{e}", means: "the producer of stream e" },
    ],
    note: "In the engine: the ordered walk of validateSequentialPlan compares positions, with the "
      + "comparison written as less than or equal so that a unit consuming its own outlet counts as "
      + "backward.",
  },
  {
    n: 4,
    title: "Cycles and declaration-order mistakes",
    body: "A backward stream arises for two different reasons.  It may close a material cycle, a real "
      + "recycle that needs a tear and an iteration; or the flowsheet may be acyclic at that stream and "
      + "the units merely declared in the wrong order, which needs the units moved.  A tear declared for "
      + "the second case supplies an artificial iteration that settles on the producer's value, so the "
      + "number can come out right while the plan claims a recycle the plant does not have; an "
      + "undeclared one leaves the consumer reading the seed in 0/.  The two cases are told apart by "
      + "reachability over all the streams of the plant, forward and backward alike, since a loop may "
      + "close through another backward stream.  The engine enumerates the cycle through the stream, "
      + "quotes it, and names the two outcomes differently.",
    derivation: [
      { step: "Take a backward stream from producer p to consumer c.  The stream closes a cycle exactly "
          + "when p can be reached from c by following streams.",
        eq: String.raw`e = (p \to c) \text{ lies on a cycle} \iff p \in \mathrm{Reach}(c)`},
      { step: "If it does, it is a recycle and a tear; if not, the producer is declared too late and the "
          + "unit has to move.",
        eq: String.raw`p \notin \mathrm{Reach}(c) \;\Rightarrow\; \text{order mistake}`},
    ],
    formula: String.raw`e = (p \to c) \text{ lies on a cycle} \iff p \in \mathrm{Reach}(c)`,
    where: [
      { sym: "e", means: "a stream from the producing unit p to the consuming unit c" },
      { sym: "p", means: "the producer of the stream" },
      { sym: "c", means: "the consumer of the stream" },
      { sym: "\\mathrm{Reach}(c)", means: "the set of units reachable from c by following streams" },
    ],
    note: "In the engine: the ordered walk reports MISSING TEAR for an undeclared backward stream on a "
      + "cycle and INVALID ORDER for one on no cycle; the second also prints a valid order, found by "
      + "the method of the last section.",
  },
  {
    n: 5,
    title: "Tear variables and the cost of a sweep",
    body: "Every torn stream adds unknowns to the outer problem, and their number depends on the solver.  "
      + "The Wegstein branch packs the total flow, every mole fraction, the temperature and the pressure, "
      + "N_c + 3 values per torn stream.  The Newton branch packs the component flows, the temperature "
      + "and the pressure, N_c + 2 values, since the fractions are redundant with the total flow.  A "
      + "sweep is one pass through the flowsheet.  A Wegstein iteration costs one sweep however long "
      + "the vector is.  A Newton iteration builds its Jacobian by central differences, which perturbs "
      + "each unknown up and down and so costs two sweeps per unknown, plus the evaluation at the "
      + "base point; a variable pressed against a bound is differenced on one side.  The number of "
      + "iterations differs between the solvers and is read from the engine in the example; the "
      + "cost per iteration follows from the relations below.",
    derivation: [
      { step: "Variables per torn stream, Wegstein and Newton branches.",
        eq: String.raw`n_{W} = N_{t}\,(N_{c} + 3) \qquad n_{N} = N_{t}\,(N_{c} + 2)`},
      { step: "A central difference of the residual in unknown j needs two evaluations, each a sweep.",
        eq: String.raw`\frac{\partial r}{\partial x_{j}} \approx \frac{r(x + h\,e_{j}) - r(x - h\,e_{j})}{2h}`},
      { step: "The Jacobian of the Newton branch costs two sweeps per unknown; a Wegstein iteration "
          + "costs one sweep.",
        eq: String.raw`s_{N} = 2\,n_{N} \qquad s_{W} = 1`},
    ],
    formula: String.raw`n_{W} = N_{t}\,(N_{c} + 3) \qquad n_{N} = N_{t}\,(N_{c} + 2) \qquad s_{N} = 2\,n_{N}`,
    where: [
      { sym: "N_{t}", means: "the number of torn streams" },
      { sym: "N_{c}", means: "the number of components of the flowsheet" },
      { sym: "n_{W}", means: "the number of tear variables of the Wegstein branch" },
      { sym: "n_{N}", means: "the number of tear variables of the Newton branch" },
      { sym: "r", means: "the tear residual" },
      { sym: "x_{j}", means: "the j-th tear variable" },
      { sym: "e_{j}", means: "the unit vector of the j-th tear variable" },
      { sym: "h", means: "the finite-difference step, of the order of the square root of the machine precision times the scale of the variable" },
      { sym: "s_{N}", means: "the sweeps spent on the Jacobian of one Newton iteration" },
      { sym: "s_{W}", means: "the sweeps spent in one Wegstein iteration" },
    ],
    note: "In the engine: the two packings are in Flowsheet.cpp (the Wegstein pack and the Newton pack "
      + "of the recycle loop), and the central difference is fdJacobian in src/solver/NewtonND.cpp.  The "
      + "Newton branch prints its variable count, `Newton over 1 tear stream(s), 6 variables`.",
  },
  {
    n: 6,
    title: "Minimum number of tears",
    body: "Counting loops and cutting one stream of each overstates the need when cycles share a stream: "
      + "one cut at a shared stream opens both.  In a sequential-modular solver the cut must be a "
      + "backward stream, so whether the shared stream can be cut depends on the order.  The fewest "
      + "tears of a flowsheet is the minimum of |T(pi)| over the valid orders pi, and the derivation "
      + "shows it equals the size of a minimum feedback arc set of the unit graph, the smallest set of "
      + "streams whose removal leaves no cycle.  Finding a minimum feedback arc set is NP-hard in "
      + "general (Karp 1972); the flowsheets of a plant are small enough that the problem is solved "
      + "exactly, and the tearing algorithms of Upadhye and Grens (1972) and of Pho and Lapidus (1973) "
      + "address it.  The figures search all N_u! orders exhaustively.",
    derivation: [
      { step: "Remove the tears T(pi) of a valid order pi.  Every remaining stream is forward, so no cycle "
          + "remains: T(pi) is a feedback arc set.",
        eq: String.raw`\tau \;\ge\; \phi \qquad\text{where } \tau = \min_{\pi\ \mathrm{valid}} \lvert T(\pi) \rvert`},
      { step: "Conversely, let F be a minimum feedback arc set and order the units by a topological "
          + "order of the graph without F.  Every stream outside F is forward, so the backward streams "
          + "lie in F, and each stream of F closes a cycle because F is minimal.  The order is valid "
          + "and has at most phi tears.",
        eq: String.raw`\tau \;\le\; \phi`},
      { step: "Hence the fewest tears equals the minimum feedback arc set.",
        eq: String.raw`\tau = \phi = \min\{\, \lvert F \rvert : F \ \text{a feedback arc set of the unit graph} \,\}`},
    ],
    formula: String.raw`\tau = \phi = \min\{\, \lvert F \rvert : F \ \text{a feedback arc set} \,\}`,
    where: [
      { sym: "\\tau", means: "the fewest tears over the valid orders" },
      { sym: "\\phi", means: "the size of a minimum feedback arc set of the unit graph" },
      { sym: "\\pi", means: "an order of the units" },
      { sym: "T(\\pi)", means: "the tear set forced by the order pi" },
      { sym: "F", means: "a set of streams whose removal leaves the unit graph without a cycle" },
      { sym: "N_{u}", means: "the number of units" },
    ],
    note: "In the engine: the engine takes the order and the tears as given; the minimum is not searched.  "
      + "`tearSelection auto` is named in the contract and deferred.",
  },
  {
    n: 7,
    title: "Equal-count tear sets and the iteration matrix",
    body: "Two tear sets of the same size are not equally good by count alone, and the graph does not rank "
      + "them.  For a flowsheet with a single loop a derived result applies to direct substitution and "
      + "to relaxation: the asymptotic rate does not depend on where the loop is cut.  Let J_k be the "
      + "Jacobian of unit k with respect to its inlet, evaluated at the converged state.  Cutting at "
      + "the inlet of unit k gives the iteration matrix J_(k-1) ... J_1 J_n ... J_k, a cyclic "
      + "permutation of the same product, and the nonzero eigenvalues of AB and BA coincide (Horn and Johnson, Matrix Analysis, "
      + "the section on eigenvalues of products).  What changes with the cut is the size of the tear "
      + "vector, the quality of the first guess the author can give, and the range of the nonlinearity "
      + "over which the iteration is carried.  The weighted criteria of Upadhye and Grens (1975) rank "
      + "tear sets of equal count by such quantities.  A flowsheet with several loops lacks this "
      + "invariance, because the cut changes which loops the iteration matrix couples.",
    derivation: [
      { step: "For one loop through units 1 to n, cut at the inlet of unit k.  One pass applies units "
          + "k, k+1, ..., n, 1, ..., k-1 in turn, so its Jacobian at the fixed point is the ordered "
          + "product.",
        eq: String.raw`M_{k} = J_{k-1} \cdots J_{1}\,J_{n} \cdots J_{k}`},
      { step: "Write M_k = A B with A = J_(k-1)...J_1 and B = J_n...J_k.  The cut at the inlet of "
          + "unit 1 applies the same factors in the cyclic order B A.",
        eq: String.raw`M_{k} = A\,B \qquad M_{1} = B\,A`},
      { step: "The nonzero eigenvalues of AB and BA are the same, so the spectral radius governing "
          + "direct substitution is independent of the cut.",
        eq: String.raw`\rho(A\,B) = \rho(B\,A)`},
    ],
    formula: String.raw`\rho(A\,B) = \rho(B\,A)`,
    where: [
      { sym: "J_{1}", means: "the Jacobian of the first unit of the loop with respect to its inlet", unit: "-" },
      { sym: "J_{k-1}", means: "the Jacobian of unit k-1 of the loop", unit: "-" },
      { sym: "J_{n}", means: "the Jacobian of the last unit of the loop", unit: "-" },
      { sym: "J_{k}", means: "the Jacobian of the k-th unit of the loop with respect to its inlet stream" },
      { sym: "M_{k}", means: "the iteration matrix of direct substitution when the loop is cut at the inlet of unit k" },
      { sym: "A", means: "the product J_(k-1) ... J_1 of the Jacobians of the units before unit k" },
      { sym: "B", means: "the product J_n ... J_k of the Jacobians of unit k and the units after it" },
      { sym: "M_{1}", means: "the iteration matrix when the loop is cut at the inlet of unit 1" },
      { sym: "\\rho", means: "the spectral radius, the largest absolute eigenvalue" },
    ],
    note: "In the engine: the tear Jacobian of the Newton branch is built numerically at the tear, "
      + "so the product above appears as a finite-difference matrix rather than as a formula.",
  },
  {
    n: 8,
    title: "Plan validation and the named refusals",
    body: "The engine validates the plan once the tear list is final and the state has been read and "
      + "seeded from 0/, and before any unit is solved, so a refused plan writes no converged/ state.  "
      + "The findings are collected and printed as one list, each with its remedy.  Seven refusals are "
      + "named.  MISSING TEAR: a backward stream on a cycle that is not declared; the message quotes "
      + "the cycle and the declaration that closes it.  INVALID ORDER: a backward stream on no cycle, a "
      + "declaration-order mistake, followed by a valid order to paste.  FORWARD TEAR: a declared tear "
      + "that is consumed only after its producer.  OFF-CYCLE TEAR: a declared tear that points "
      + "backward but lies on no cycle.  INLET TEAR: a declared tear that is a domain inlet and has no "
      + "producer.  UNCONSUMED TEAR: a declared tear that no unit consumes.  UNKNOWN TEAR: a declared "
      + "name that is not a stream of the graph.  The valid order printed with INVALID ORDER is the "
      + "order of the units with the declared tears removed: a unit is released when every stream it "
      + "consumes is a feed, a declared tear or the outlet of a unit already placed, and ties go to the "
      + "lowest declared index.  A valid plan is announced with its cuts, `[plan] material recycle: "
      + "tear 'x' cuts ...`, so that the recycle structure is stated rather than implied.  The engine "
      + "detects every cycle and names it; the choice of cut stays with the author, and the selection "
      + "of tears by the engine itself is deliberately deferred.",
    note: "In the engine: validateSequentialPlan in Flowsheet.cpp, two passes: the ordered walk, then "
      + "the declared-tear pass.  The sentences printed are the engine's own and are quoted unchanged "
      + "in Example 8.",
  },
];

export const TEAR_LIMITS: readonly LessonLimit[] = [
  {
    id: "graphs-are-teaching",
    title: "Teaching graphs",
    body: "The three flowsheets of the figures are named boxes and named arrows declared in the "
      + "chapter's own module, with no thermodynamics and no Choupo case read to draw them.  The "
      + "verdicts beside them are graph theory over those graphs; the engine's own contract is "
      + "exercised on the bundled case of the last section, and where the two differ the engine "
      + "governs.",
  },
  {
    id: "no-ranking",
    title: "Ranking of tear sets",
    body: "The chapter computes the fewest tears a valid order can reach.  Between plans of equal "
      + "count the convergence depends on how much the stream moves round the loop, on whether the loop "
      + "amplifies a disturbance and on whether the author can give a good first guess of its state, "
      + "none of which is in the graph.  The engine declines that judgement as well: `tearSelection "
      + "auto` is named in the contract and deliberately deferred.",
  },
  {
    id: "material-only",
    title: "Material cycles",
    body: "A unit may also depend on a duty computed by a unit declared later, such as a condenser that "
      + "preheats the feed of its own column.  That is a feedback loop too, and it forces the recycle "
      + "outer loop even when no material tear exists; the engine detects it automatically and it is "
      + "never declared in tearStreams.  A material tear needs a first guess that the author owns; a "
      + "duty starts at zero and converges by successive substitution.",
  },
  {
    id: "flat-only",
    title: "Flat flowsheets",
    body: "The graphs of the figures are flat.  A sectored case is a plant containing sectors that hold "
      + "units, and a recycle may lie inside one sector or run between two.  The engine flattens the "
      + "tree to one solver problem before the plan is validated, so the contract is the same, with "
      + "the sector prefix on every name and the flattened order as the order.",
  },
  {
    id: "no-lag",
    title: "Tear and delay",
    body: "Using the previous iteration's value of a forward stream on purpose would be a separate, "
      + "explicit feature, and the engine says so in the refusal of a forward tear.  A tear is the cut "
      + "that makes a cyclic graph solvable and serves no other purpose.",
  },
  {
    id: "linear-single-loop",
    title: "Invariance of the iteration matrix",
    body: "The equality of spectral radii under a change of cut holds for one loop and for the "
      + "linearisation at the converged state.  Far from the fixed point a nonlinear unit map gives "
      + "different iterates for different cuts, and the engine's Newton branch, whose rate is "
      + "quadratic, does not follow the linear rate of direct substitution.",
  },
];

export const TEAR_QUIZ: readonly QuizQuestion[] = [
  {
    id: "which-edges", steps: [3],
    q: "A flowsheet with a recycle is solved in the declared order.  Which streams may be declared as tears?",
    options: [
      "Any stream of the cycle, since all of them close the loop",
      "Only the streams that carry the largest flow",
      "Only the streams that point backward in the declared order",
      "Only the feed streams of the domain",
    ],
    correct: 2,
    feedback: "A stream needs a cut only if it arrives at a unit that has already been solved, that is, "
      + "if pos(consumer) <= pos(producer).  A forward stream is already in order and is refused as a "
      + "tear (FORWARD TEAR).",
  },
  {
    id: "backward-not-recycle", steps: [4],
    q: "A stream points backward in the declared order, but the consumer cannot reach the producer by "
      + "following the plant's streams.  What does the plan require?",
    options: [
      "A tear on that stream, so that the iteration settles",
      "The producer declared before the consumer, since the order is the mistake",
      "A better seed for the stream in 0/",
      "Wegstein's method in place of Newton's",
    ],
    correct: 1,
    feedback: "With no cycle through the stream, the defect is the declaration order.  The engine reports "
      + "INVALID ORDER and prints a valid order; a tear would replace the mistake by an artificial "
      + "iteration.",
  },
  {
    id: "newton-cost", steps: [5],
    q: "A plant carries 5 components and 2 torn streams.  How many sweeps does the central-difference "
      + "Jacobian of one Newton iteration cost?",
    options: ["14", "16", "35", "28"],
    correct: 3,
    feedback: "n_N = N_t (N_c + 2) = 2 (5 + 2) = 14 variables, and two sweeps per variable give "
      + "s_N = 2 n_N = 28 sweeps.  The figure 14 is the variable count, 16 the Wegstein count "
      + "2 (5 + 3).",
  },
  {
    id: "extra-tear", steps: [5],
    q: "A plant with 5 components and one torn stream gains a second torn stream.  What does the second "
      + "tear add to the Jacobian of one Newton iteration (sweeps) and to the Wegstein tear vector "
      + "(variables)?",
    options: [
      "14 sweeps and 8 variables",
      "14 sweeps and 7 variables",
      "10 sweeps and 8 variables",
      "16 sweeps and 7 variables",
    ],
    correct: 0,
    feedback: "The Newton branch adds N_c + 2 = 7 variables and so 2 x 7 = 14 sweeps; the Wegstein "
      + "branch adds N_c + 3 = 8 variables and no sweep per iteration.",
  },
  {
    id: "fewest-tears", steps: [6],
    q: "Two cycles share one stream that points forward in the declared order.  How can both be opened "
      + "by a single tear?",
    options: [
      "By declaring the shared stream; the engine accepts it",
      "By reordering the units so that the shared stream points backward, then declaring it once",
      "Not at all: each cycle needs its own tear",
      "By setting `tearSelection auto`",
    ],
    correct: 1,
    feedback: "The cut must be a backward stream, so the shared stream can be cut only in an order in "
      + "which it is backward.  The fewest tears is a property of the order.",
  },
  {
    id: "invariance", steps: [7],
    q: "A loop of two units has the Jacobians J1 = [[0.6, 0.1], [0.2, 0.5]] and J2 = [[0.5, 0.3], "
      + "[0.1, 0.4]].  Cut at the inlet of unit 1, the iteration matrix J2 J1 has spectral radius "
      + "0.468.  What is the spectral radius when the loop is cut at the inlet of unit 2?",
    options: ["0.285", "0.310", "0.570", "0.468"],
    correct: 3,
    feedback: "The cut at the inlet of unit 2 gives J1 J2, a cyclic permutation of the same product.  Both matrices "
      + "have trace 0.57 and determinant 0.0476, so the eigenvalues are 0.468 and 0.102 at either cut.",
  },
  {
    id: "invalid-order", steps: [4, 8],
    q: "In the graph of two independent loops the units are declared in the order mix2, react2, sep2, "
      + "mix1, react1, sep1, recycleA and recycleB are declared as tears, and the stream inter runs from "
      + "sep1 to mix2.  What does the engine report?",
    options: [
      "A valid plan with the two tears recycleA and recycleB",
      "A valid plan with the three tears recycleA, recycleB and inter",
      "INVALID ORDER on inter, since it points backward and lies on no cycle",
      "FORWARD TEAR on inter",
    ],
    correct: 2,
    feedback: "inter runs from sep1 to mix2 and mix2 is declared first, so inter is backward; no path "
      + "leads from mix2 back to sep1, so it closes no cycle.  Its producer is declared too late; the "
      + "two recycles are torn correctly and the order is refused.",
  },
];
