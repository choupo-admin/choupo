# C1059: a chapter of its own for integer decisions (`minlp`)

Design only; no chapter code.  Base: `bd58a52b3a`.  Request (Vítor, twice): "o MINLP ainda não aparece no
EduTools?", then "avança com o capítulo próprio do MINLP".  Today the subject is steps 20 to 26 of the chapter
`optimizers` (C1001), a page of over thirty sections, and the tree names it only in a label.

Reader: an undergraduate chemical engineer who has never met an integer program.  Leaves the chapter able to
(1) say why rounding a continuous answer is not solving the integer problem, (2) solve a two-variable integer
program by branch and bound on paper, (3) write a yes-or-no decision with a binary variable and a big-M limit
and say why the smallest valid M is the one to use, (4) say what outer approximation does, (5) read what an
integer run of the engine has and has not proved.

---

## 0. Decisions in one table

| item | decision |
|---|---|
| chapter id | `minlp` |
| label (tree and registry) | "Integer decisions (MINLP)" (the group title of today, `MINLP_GROUP_TITLE`, `optimizersLesson.ts:1115`; a reader who looks for either word finds it) |
| blurb | "Whole-number and yes-or-no decisions: rounding, bounds, the search tree, and what a run proves." |
| place in the tree | `curriculumTree.ts:834`, right after `optimizers`, before `global-optimisation`; the label of `optimizers` returns to "Optimizers" and its `why` drops the MINLP clause; `registry.ts:2446` blurb of `optimizers` ends "...; shadow prices; the enumeration of one integer." |
| level / kind / origins | `advanced` (the level of its five siblings in the node; sections 1 to 6 need no earlier chapter), `construction`, `["page", "engine", "reference", "assumption"]` |
| theory link | `sec:minlp-what-is-certified` (kept; it gains two paragraphs, section 9 below) |
| sections | nine, then Problems, Limits, References; a quiz of seven |
| knobs | three steppers over page arithmetic (tree node; cut number; M of the big-M limit) and one selector over recorded rows (start of the neighborhood search).  No slider on physics. |
| engine | not touched.  Recorder `c1001_minlp_runs.py` records more of two runs it already makes (section 8). |

---

## 1. Where this departs from the brief

1. **Two hand problems, not one.**  The brief asks for one problem solved by the tree "and the same problem by
   outer approximation or a clear statement of what that method does with it".  A problem small enough for a
   tree on paper is linear, and on a linear problem outer approximation has nothing to do: its master problem
   is the problem itself.  So the tree is worked on a LINEAR integer program with two integers (reactors in a
   hall, section 2.1 and 2.4) and outer approximation on a CONVEX NONLINEAR program with one integer and one
   continuous variable (evaporator effects, section 2.6), which is also solved by a one-branching tree so the
   two methods meet on one problem.  Both statements are made on the page.
2. **The tree problem is a pure integer program.**  Two integers allow every relaxation to be solved on a
   graph.  A third, continuous, variable would make each node an LP in three dimensions: not paper work.  The
   mixed case (integer and continuous together) is the evaporator and then the engine's columns.
3. **`local-optimum` and `global-optimum` do not move to `minlp`.**  They are linked from `water-network`,
   `global-optimisation`, `active-set-qp` and a Gibbs-energy chapter (`generated/conceptLinks.json`).  A
   reader of the quadratic program who opens "local optimum" should land on the chapter named "Local optima",
   not in the last section of a chapter on integers.  Their home becomes step 1 of `global-optimisation`
   ("Why a blend has several local optima", `globalOptimisationLesson.ts:69`), which already explains both in
   its body.  The other five homes move to `minlp`.
4. **No cross-tool section redirect is built.**  `TOOL_ALIASES` (`registry.ts:3118`) maps a tool id to a tool
   id; `CHAPTER_ALIASES` (`chapters.ts:128`) maps an old section slug to a slug OF THE SAME tool.  The
   withdrawn `electrolyte-engineering` works because the whole tool was redirected and its old slugs were then
   added under the target tool (`chapters.ts:1827`).  `optimizers` stays live, so that route is closed.  Rather
   than a new mechanism in the boot path for seven links that are four days old, `optimizers` keeps ONE short
   section in place of the seven and the seven old slugs alias to it (section 6).
5. **Half a tray is folded into the definition section**, as its example: "each integer value is a different
   set of equations" is the definition's own point, and the recorded run (12.5 read as 12) is its evidence.
6. **The chapter does not open on a column.**  The opening needs a problem whose relaxed answer can be drawn
   and whose roundings can be checked in the head.  The column comes in sections 7 to 9, on recorded runs.
7. **Six method families as a table go; a figure of what each run has covered replaces it** (section 2.9).
   The table's facts (cost, engine keyword, source lines) stay in `INTEGER_FAMILIES`, read by the figure's
   captions and by the tests.

---

## 2. The sections

Notation used on the page, glossed at first use in each section: `x1`, `x2` numbers of units; `z` the cost;
`z_R` the cost of the relaxed problem; `z_F` the cost of a feasible whole-number design; `y` a binary variable.

Origin marks: sections 1 to 6 are `page` arithmetic on declared teaching inputs (mark `assumption` on the
inputs); sections 7 to 9 read recorded engine runs (`engine`) and one paper (`reference`).

### 2.1  "A whole number of reactors: where rounding fails"

*One idea.*  The best fractional answer, rounded, can break a limit, and the best whole-number answer need not
be next to it.

*The problem (declared teaching inputs; no source).*  A batch plant must make at least 21 t/day.  Reactors come
in two sizes.

| | large | small |
|---|---|---|
| capacity, t/day | 4 | 3 |
| price, M EUR | 5 | 4 |
| bays of the hall it takes | 3 | 1 |

The hall has 14 bays.  How many of each, at the least price?

*Formula.*

    minimize   z = 5 x1 + 4 x2
    subject to 4 x1 + 3 x2 >= 21     (capacity)
               3 x1 +   x2 <= 14     (bays)
               x1, x2 whole numbers, >= 0

where `x1` is the number of large reactors, `x2` the number of small ones, `z` the price in M EUR.

*Worked example.*  Without "whole numbers" the answer is where the two limits cross: `x1 = 4.2`, `x2 = 1.4`,
`z = 26.6`.  (Solve `4 x1 + 3 x2 = 21` with `3 x1 + x2 = 14`: `5 x1 = 21`.)  The four whole points around it:

| x1 | x2 | capacity | bays | price | |
|---|---|---|---|---|---|
| 4 | 1 | 19 | 13 | 24 | capacity short |
| 4 | 2 | 22 | 14 | 28 | meets both |
| 5 | 1 | 23 | 16 | 29 | hall too small |
| 5 | 2 | 26 | 17 | 33 | hall too small |

The nearest point, (4, 1), is short of capacity.  The only one that stands costs 28.  Counting every whole
point the hall allows (`x1` from 0 to 4, `x2` from 0 to 14: 75 points, 22 of them meet both limits) the least
price is **27, at three large and three small**, which is none of the four.

*Figure F1, "The whole points and the two limits".*  Axes: `x1` (0 to 5) across, `x2` (0 to 8) up; every whole
point a dot.  The capacity line and the bays line (`Thin`), the region that meets both shaded (`Band`, FLOW at
low opacity), one line of equal price through the relaxed optimum (dashed, DIM).  Marks: the relaxed optimum
(4.2, 1.4) as an open ring labeled 26.6; its four neighbors as small squares, three crossed (LOSS), (4, 2)
filled (REJECT) labeled 28; (3, 3) filled (HEAT) labeled 27.  Question it answers: where is the best whole
point relative to the fractional one?  The reader compares the square of four neighbors with the position of
(3, 3): one step outside it, along the capacity line.  At 390 px: labels only on the three priced points; the
table above carries the rest.

*Why not "list all 75"?*  One closing sentence, with the count that makes listing hopeless: ten such decisions
of ten values each are 10^10 points (`integerCosts`, already in the facts file).  That sentence is the hook
for sections 3 and 4.

### 2.2  "Mixed-integer nonlinear program: the kinds of decision"

*One idea.*  Some decisions move by any amount, some by whole units, and each value of a whole-unit decision is
a different set of equations.

*Home of:* `mixed-integer-program`, `integer-variable` (moved from `optimizers`, terms unchanged).

*Formula* (as Theory Guide `eq:minlp-class`):

    minimize f(x, y)   subject to   g(x, y) <= 0,   x real,   y whole numbers

where `x` holds the continuous decisions (a reflux ratio, a flow), `y` the integer ones, `f` the cost and `g`
the limits.  Names by what is in it: all linear with integers, a mixed-integer LINEAR program (section 1);
nonlinear, a mixed-integer NONLINEAR program (MINLP).

*Three kinds of integer decision*, one line and one shipped or page example each: a COUNT (stages of a column,
effects of an evaporator, reactors), a POSITION (the feed stage), a YES OR NO (a unit exists or not; section 5).

*Worked example (engine, recorded; today's step 21).*  A stage adds `2c + 3` unknowns and as many equations
(the derivation of today's step 21 is kept as it is).  For benzene and toluene, 7 per stage: 84 at 12 stages,
91 at 13 (`stageBlock`).  A case written with `nStages 12.5;` runs, ends with exit code 0 and simulates 12
stages; no line of the log names the count (`halfTray()`).

*Figure F2, "Between two counts there is nothing".*  Axes: the stage count as written (11 to 14, continuous)
across; the number of equations of the column up (77 to 98).  A staircase (`Thin`, INK) with treads at 77, 84,
91, 98; a ring at 12.5 on the tread of 84 with a drop line; the open and closed ends of each tread drawn.
Question: what does the engine solve at 12.5?  The reader compares the written 12.5 with the tread it stands
on.  This replaces `HalfTrayCard`'s table.

*Kept as a small table* (it is a classification, and a table is its right form): the four shipped cases split
into integer and continuous decisions with the method each declares (`MinlpCasesCard`), with one added column,
"kind" (count / position).

### 2.3  "The relaxed problem gives a bound"

*One idea.*  Dropping "whole" makes the problem larger and easier; its answer cannot be beaten by any
whole-number design, and any feasible whole-number design closes the bracket from the other side.

*Home of:* `continuous-relaxation` (moved; terms "continuous relaxation", "relaxed problem").  *Links to, does
not redefine:* `optimality-gap`, `convex-relaxation` (`global-optimisation`).

*Formula.*

    z_R  <=  z*  <=  z_F

where `z*` is the least cost over whole-number designs, `z_R` the least cost of the relaxed problem (the same
limits, the integers allowed any value), `z_F` the cost of any whole-number design that meets the limits.  Two
conditions, said in the body: the left side holds when the relaxed problem is solved to its GLOBAL minimum,
which is the case for a linear program and for a convex one, and is not known for a column (section 9); the
bracket is for a minimum (for a maximum the sides swap, as in the pooling chapter).

*Worked example.*  Reactors: `z_R = 26.6`, `z_F = 28` at (4, 2).  Prices are whole numbers of M EUR, so the
optimum is 27 or 28: two candidates left from 22 feasible points, before any search.  And (4, 1) at 24 lies
BELOW the bound: a design cheaper than the bound must break a limit, without checking which.

*Figure F3, "The bracket on the price axis".*  One horizontal axis, price from 23 to 30 M EUR.  Marks: 24
(crossed, LOSS, "(4, 1): breaks a limit"), 26.6 (a wall, INK, "no design to the left meets the limits"), 27
and 28 as dots (the only whole prices inside), 28 labeled "(4, 2): meets both".  The band from 26.6 to 28
shaded.  Question: how much is left to search after one relaxed solve and one rounding?  The reader compares
the width of the band with the 22 feasible points of F1.

### 2.4  "Branch and bound by hand"

*One idea.*  Split on a fractional variable, bound each half by its relaxed problem, close every half that is
empty, whole, or no better than the best design in hand.

*Home of:* `incumbent` (new; terms "incumbent", "best design in hand").  *Links to:* `branch-and-bound`
(home `global-optimisation`, "Branch and bound on the pool quality", where the split is on a continuous
interval).  The body says in one sentence what is the same (bound, split, close) and what differs (here the
split removes the strip between two whole numbers, where no design lives, so nothing is lost).

*The three reasons a node closes* (the rule, as a three-line list): its relaxed problem has no solution; its
relaxed answer is whole (it becomes the incumbent if cheaper); its bound is not below the incumbent.

*Rules of this run*, stated so the tree is reproducible: open the node with the lowest bound first; branch on
the variable whose fraction is nearest one half.

*Worked example: the whole tree* (five relaxed problems, each solvable on F1):

| node | added | relaxed answer | bound | verdict |
|---|---|---|---|---|
| 1 | none | (4.2, 1.4) | 26.6 | branch on `x2` (fraction 0.4 against 0.2) |
| 2 | `x2 <= 1` | none | none | closed: empty.  Capacity needs `x1 >= 4.5`; the hall allows `x1 <= 4.33` |
| 3 | `x2 >= 2` | (3.75, 2) | 26.75 | branch on `x1` |
| 4 | `x2 >= 2`, `x1 <= 3` | (3, 3) | 27 | closed: whole.  Incumbent 27 |
| 5 | `x2 >= 2`, `x1 >= 4` | (4, 2) | 28 | closed: 28 is not below 27 |

Answer: 3 large and 3 small, 27 M EUR, PROVED the least, with five small problems in place of 75 points.  Each
node's arithmetic is one or two lines and is shown in a derivation block (node 3: with `x2 = 2`, capacity
gives `x1 = 15/4`; node 4: with `x1 = 3`, capacity gives `x2 = 3`; node 5: with `x1 = 4`, `x2 = 2` already
gives 22 t/day).  The bound rises down the tree (26.6, 26.75, 27): adding a limit cannot lower a minimum.

*Figure F4, "The tree, node by node".*  Two panels (`Panels`, stacked at 390 px).  Left: the tree, five boxes
joined by `Thin` lines, each box with the added limit on its edge, the relaxed answer and the bound inside; box
colors by verdict (branched INK outline; empty LOSS; whole and incumbent HEAT; closed by bound REJECT).  Right:
F1's lattice with the region of the node in view shaded and its relaxed answer ringed.  STEPPER (knob 1): node
1 to 5; at each step the left panel reveals the node and the right panel cuts the region.  Question: what does
each split remove, and why may each closed box stay closed?  The reader compares, at node 3, the strip
`1 < x2 < 2` removed on the right with the fact that it holds no dot.

*Check printed under the figure (page arithmetic, both ways):* "By listing: 75 points, 22 meet both limits,
least price 27 at (3, 3), next 28 at (0, 7) and (4, 2).  By the tree: 27 at (3, 3)."

### 2.5  "Yes-or-no decisions: the binary variable and the big-M limit"

*One idea.*  A unit that exists or not is a variable that is 0 or 1; a limit `x <= M y` ties a flow to it, and
the M chosen decides how good the relaxed bound is.

*Home of (new):* `binary-variable` (terms "binary variable", "binary variables", "0-1 variable"),
`fixed-charge` (terms "fixed charge", "fixed charges"), `big-m-constraint` (terms "big-M limit", "big-M
constraint", "big-M").

*The problem (declared teaching inputs).*  A plant needs `D` kmol/h of solvent.  Fresh solvent costs 5 EUR/kmol.
A recovery unit, if installed, costs 60 EUR/h whatever it treats (the fixed charge) plus 2 EUR/kmol recovered,
and treats at most 40 kmol/h.

*Formula.*

    minimize   z = 5 (D - x) + 2 x + 60 y
    subject to 0 <= x <= M y,   x <= D,   y = 0 or 1

where `x` is the flow recovered (kmol/h), `y` is 1 if the unit is installed, `M` any number no smaller than the
largest `x` can be (here 40, the unit's capacity).  With `y = 0` the limit forces `x = 0`; with `y = 1` it
leaves `x` free up to `M`.

*Worked example A (the decision).*  `y = 0`: `z = 5 D`.  `y = 1`: `z = 60 + 2 D`.  Equal at `D = 20`.  At
`D = 30`: 150 against 120, install.  At `D = 15`: 75 against 90, buy.

*Worked example B (the relaxed problem and M).*  With `y` allowed between 0 and 1, the cheapest `y` for a given
`x` is `y = x / M`: the relaxed unit pays the fraction `x/M` of the fixed charge, so each kmol recovered costs
`2 + 60/M`.

| M | cost per kmol recovered | relaxed `y` at D = 30 | `z_R` at D = 30 | `z_R` at D = 15 |
|---|---|---|---|---|
| 40 | 3.5 | 0.75 | 105 | 52.5 |
| 100 | 2.6 | 0.3 | 78 | 39 |
| 400 | 2.15 | 0.075 | 64.5 | 32.25 |
| 1000 | 2.06 | 0.03 | 61.8 | 30.9 |

True optimum: 120 at `D = 30`, 75 at `D = 15`.  Every row is a valid bound; the row of the smallest valid M is
the closest (105 against 120).  With M = 1000 the relaxed unit is nearly free (3 % of the charge), the bound is
half the true cost, and a tree closes almost no node by bound.  With one binary the tree has two leaves either
way; with thirty binaries a weak bound is the difference between a few hundred nodes and 2^30.

*Figure F5, "The fixed charge and its relaxed shadow".*  Axes: recovered flow `x` (0 to 40 kmol/h) across; cost
of recovering it (0 to 150 EUR/h) up.  Curves: the true cost, a dot at the origin and the line `60 + 2 x`
starting with an open ring at (0, 60) (INK); the cost of buying the same flow, `5 x` (DIM); the relaxed cost
for the M in view, the straight line from the origin to the point (M, 60 + 2 M), drawn inside the plot (HEAT).
KNOB 2: M in {40, 100, 400, 1000}.  Question: how much of the fixed charge does the relaxed problem pay?  The
reader compares, at `x = 30`, the height of the relaxed line with the true line (the gap is the unpaid part of
the 60), and sees that only M = 40 makes the two touch, at the capacity.  The crossing of the true line with
`5 x` at `x = 20` is marked: the break-even of example A.

*Logic as limits on binaries* (a three-row list, no example each): at most one of two units, `y1 + y2 <= 1`;
B only if A, `yB <= yA`; exactly one of three routes, `y1 + y2 + y3 = 1`.  One closing sentence: process
synthesis (choosing the units of a flowsheet) is written almost entirely with such variables.

### 2.6  "A nonlinear case: evaporator effects, by a tree and by outer approximation"

*One idea.*  When the relaxed problem is convex, its bound is still true; a tree uses it directly, and outer
approximation replaces the curved limit by tangent lines collected one design at a time.

*Home of (new):* `outer-approximation` (terms "outer approximation", "outer-approximation").

*The problem (declared teaching inputs; the steam rule is an ASSUMPTION and is marked so).*  An evaporator train
removes 10 t/h of water.  With `N` effects each tonne of steam removes `0.8 N` tonnes (teaching rule), so the
steam needed is `12.5 / N` t/h.  Steam costs 20 EUR/t; each effect costs 18 EUR/h of capital charge.  `N` from
1 to 8.

*Formula.*

    minimize   z = 18 N + 20 S
    subject to S >= 12.5 / N,   S >= 0,   N whole, 1 to 8

where `N` is the number of effects, `S` the steam rate (t/h, continuous), `z` the cost in EUR/h.  The region
above the curve `S = 12.5/N` is convex.

*Worked example A (the tree).*  Relaxed: `N = sqrt(20 x 12.5 / 18) = 3.727`, `S = 3.354`, `z_R = 134.16`.
Branch: `N <= 3` gives `N = 3`, `z = 137.33`; `N >= 4` gives `N = 4`, `z = 134.5`.  Both whole: **four
effects, 134.5 EUR/h**, three relaxed solves.  For ONE integer in a convex problem the two whole numbers around
the relaxed answer are enough; that is the reasoning behind "relax, then try the neighbors", and it carries the
word convex (section 8 uses the same move on a problem that is not known to be convex).

*Worked example B (outer approximation), from the design in service, two effects.*

| step | design tried | its cost | best so far | tangent added | linear problem's answer | bound |
|---|---|---|---|---|---|---|
| 1 | N = 2, S = 6.25 | 161 | 161 | `S >= 12.5 - 3.125 N` | N = 4, S = 0 | 72 |
| 2 | N = 4, S = 3.125 | 134.5 | 134.5 | `S >= 6.25 - 0.7813 N` | N = 3, S = 3.906 | 132.1 |
| 3 | N = 3, S = 4.167 | 137.33 | 134.5 | `S >= 8.333 - 1.389 N` | N = 4, S = 3.125 | 134.5 |

Bound and best meet at 134.5: four effects, three designs evaluated out of eight.  The tangent at `N_k` is
`S >= 25/N_k - (12.5/N_k^2) N` (the curve's value and slope at `N_k`).  Step 1's linear problem answers "four
effects and no steam": the one tangent it holds lets `S` fall to zero there.  72 is far below every real cost
and is still a valid bound.  Each new tangent cuts that false corner away.  Two alternating problems: with the
integers fixed, a continuous problem (here one division); with the tangents collected, a LINEAR problem with
integers (solved here by trying its eight values, in general by the tree of section 4).

*Figure F6, "The curved limit and its tangents".*  Axes: `N` (1 to 8) across, `S` (0 to 13 t/h) up.  The curve
`S = 12.5/N` (INK) with the eight whole designs as dots on it; the region above lightly shaded; the tangents
collected so far (`Thin`, HEAT), the polygon they bound outlined; the linear problem's answer as a ring
(below the curve until the last step); one line of equal cost through it (dashed, DIM).  STEPPER (knob 3):
step 1 to 3.  Beside it a two-mark strip: bound and best-so-far on the cost axis (72 and 161; 132.1 and 134.5;
134.5 and 134.5).  Question: why is the linear problem's answer too cheap, and why does that stop?  The reader
compares the ring's distance below the curve from step to step: the polygon is always OUTSIDE the true region
(the method's name) and closes on it where it matters.

*One sentence on scale:* with one integer the saving is small (three designs of eight); the method earns its
keep when one tangent constrains many integers at once.

### 2.7  "The integer space of a column: every pair, and a walk over the pairs"

*One idea.*  A flowsheet integer has no relaxed value to bound with, so the engine evaluates whole points:
all of them, or a walk that stops when no neighbor is better.

*Home of:* `integer-enumeration`, `integer-neighbourhood` (moved, terms unchanged).

*Why no tree here (what IS):* a column of 12.5 stages cannot be simulated (section 2), so the engine holds the
integers and solves the continuous problem at each whole point (`src/solver/IntegerSearch.H:31-40`).

*Formula* (Theory Guide `eq:integer-value-function`): `v(y) = min over x of f(x, y)` subject to the limits;
the search is over `v` on the grid of `y`, where `y = (N, feed stage)` and `x` is the reflux ratio.

*Worked example (engine, recorded: `optim17_integer_search_column`).*  Stages 10 to 34, feed stage 3 to 24:
550 pairs; objective `N + 1000 V_strip`; distillate purity at least 0.98.  The walk: 68 pairs solved (12.4 %
of 550), 933 simulations; ends at 18 stages, feed on stage 9, R = 2.228, objective 43.47.  Every pair: 550
solved or tried, 16 023 simulations (17 times the walk's), the same design.  Of the 550, 284 gave a column
that meets the purity, 89 did not meet it, 177 gave no state.  First start, read from the log: from (12, 7) at
60.37, steps of 6 stages and 5 feed positions to (18, 7) at 45.65, steps of 3 and 2 to (18, 9) at 43.47, then
the eight pairs one step away in one or both integers, none better (43.58, 43.83, 43.87, 43.98, 43.59, 44.35,
44.86, 43.96).  The enumeration of ONE integer (`optim06`, section 6 of `optimizers`) is linked, with its
result against the direct search of `optim07` (0.088 % above, same 14 stages: `enumerationAgainstMads`).

*Figure F7, "The map of 550 pairs and the walk over it".*  Axes: number of stages (10 to 34) across, feed
stage (3 to 24) up; one cell per pair (13 px at 390 px width).  Cell fill: the objective of the exhaustive run
on a single-hue scale clipped at 43.5 to 60 (solved); hatched (did not meet the purity); empty with a center
dot (no state); the triangle where the feed stage is at or below the last stage outlined and labeled once.
Over it, for the start in view: the pairs the walk solved as rings, numbered by block of the log; the marked
best-so-far points joined by `Thin` arrows; the final 3 x 3 block around (18, 9) outlined.  SELECTOR (knob 4):
start 1, 2, 3, all.  Question: how much of the map did the walk see, and what lies around its answer?  The
reader compares the 68 rings with the 550 cells, and the 3 x 3 outline (what the walk's last line covers) with
the whole valley of low cost running up and to the right (longer column, lower feed).  Legend: `Key`.

*What the recorder keeps today and what it must add:* section 8.

### 2.8  "The column of 1993: a superstructure and its relaxation"

*One idea.*  A column CAN be given a relaxed form, by spreading the reflux and the feeds over candidate
stages; its relaxed answer points at a region of the integer space, and only that region is then visited.

*Home of (new):* `superstructure` (terms "superstructure", "superstructures").  The method itself (shares, the
relaxed stage count) is section 16 of `optimizers` and is LINKED, not repeated; step 18 there (MT1 as the
largest witness of the relaxation) stays there.

*Formula.*  Relaxed stage count `N_relaxed = sum over candidates k of r_k (N_s - k + 1)`, where `r_k` is the
share of the reflux returned to candidate stage `k` (the shares add to 1) and `N_s` the stages of the
superstructure; at a corner (one share equal to 1) it is an ordinary column.  As in today's step 22.

*Worked example (engine recorded; paper as reference).*  Problem MT1 (Viswanathan and Grossmann 1993): two
feeds, benzene purity 0.999 at the top and 0.001 at the bottom.  Superstructure of 39 stages, 38 reflux
candidates, 37 candidates for each feed: 2 + 38 + 37 + 37 = 114 variables in the relaxed problem.  Ordinary
columns in the posed space: 17 575 (`mt1Counts`).  Relaxed answer: 25.54 active stages, objective 27.540.
Neighborhood built around it: stage counts 24 to 27, each feed one stage either side.  Best ordinary column
found: 26 stages, R = 1.890, objective 27.890.  The paper prints 30 trays and 30.646 in its own form
(31.646 in the engine's count, which includes the reboiler).  All numbers through `mt1Facts`, `mt1Counts`,
`mt1Visited` (unchanged), so step 18 of `optimizers` and this section print one value.  The split is fixed by
the two purities before any search (`mt1Split`; today's problem P2) and is kept as a one-line remark.

*Figure F8a, "One column, many candidate stages".*  A column drawn as 39 thin trays (vertical); on its left the
two feeds, each fanned by faint lines to its 37 candidates; at the top the reflux fanned to its 38 candidates;
at an example corner the fans collapse to one line each and the trays above the reflux stage are grayed
("carry no liquid: not part of the column").  Two states side by side (`Panels`): relaxed (fans, shares as
line weights) and corner (single lines).  Question: how can a count become continuous?  The reader compares
the grayed trays in the two states.  If the recorder can keep the relaxed shares (section 8, item R3) the line
weights are the recorded shares; until then the relaxed panel draws equal weights and says "start of the
relaxation", which is `mt1Start()` (20.5 active stages, R = 1.8).

*Figure F8b, "How much of the space was visited"* (reuses `Mt1StripCard`'s content as a figure).  One axis,
stage count 3 to 39.  Marks: the relaxed 25.54 (ring); the four counts 24 to 27 as blocks whose height is the
number of feed placements run and whose fill is the verdict of the recorded run (skipped, none met the
purities, some met them: `mt1Visited().rows`); 26 flagged as the best; 30 flagged "the paper's design".  Under
it a bar of 17 575 units with the visited part filled (`percentOfSpace`).  Question: is the best column inside
or on the edge of what was visited, and how far is the paper's design from it?  The reader compares the
position of 26 inside the block 24 to 27 with the distance to 30, and the sliver of the bar.

### 2.9  "What the end of a run certifies"

*One idea.*  Three different sentences can end an integer run; which one applies depends on what was covered
and on whether the bound used is a true bound.

*Formula.*  The bracket of section 3 again, with its condition made explicit: `z_R <= z*` needs the GLOBAL
minimum of the relaxed problem.  Sections 1 to 6: linear or convex, the bracket holds, the answers are proved.
MT1: the relaxed column is solved by a local method, so 27.540 "bounds nothing unless the relaxation found its
global minimum" (the engine's own sentence, `OptimizationDriverColumn.cpp:1364`, read by the recorder).

*The three sentences* (kept from today's step 25, each with the run that earns it):

1. "No other point of the box is better, as each subproblem was solved": every pair tried (`optim06`,
   `optim17` exhaustive).
2. "No point one step away in one or two integers is better": the walk (`optim17`).
3. "The best of the points visited": relaxation and neighbors (`optim13`, `14`, `15`), direct search on the
   lattice (`optim07`), rounding inside a surrogate.

Under each, the same condition: each subproblem is solved by a local method, and a point that gave no state is
counted unknown, never worse (the engine's sentences, recorded in `integerSearch.*.claim`).

*What the engine runs, as what IS* (one paragraph): the engine searches integers in five ways (the five
`origin: "engine"` rows of `INTEGER_FAMILIES`): all values of one integer, all points or a walk for several,
direct search on the lattice, a relaxed column followed by its neighbors, rounding inside a surrogate.  The
tree of section 4 and the tangents of section 6 are worked by this page's arithmetic.  (Verified: `grep` for
branch and bound, outer approximation and MILP over `src/` finds one hit, the comment at
`src/solver/IntegerSearch.H:39-40`, which says why.)

*Figure F9, "What each ending covers".*  Three small copies of one 9 x 7 lattice (`Panels`), same fictitious
answer point in each.  (a) every dot filled: "the whole box".  (b) a scattered path of filled dots and a 3 x 3
outline around the answer: "the answer's neighbors".  (c) a 4 x 3 block of filled dots with the answer on its
edge: "the points visited", with a small arrow outward labeled "not looked at".  Under each, its sentence and
its cases.  Question: which part of the box does the last line of the log speak for?  The reader compares the
filled dots with the outline.  It replaces `CertifiesCard`'s and `IntegerFamiliesCard`'s tables; the families'
cost column moves into the captions.  A fourth, small panel repeats F3's bracket with the left wall drawn
dashed and the label "a wall only if the relaxed minimum is global": the MT1 pair 27.540 and 27.890.

*Check questions* inline: the seven of the quiz (section 3).

---

## 3. The quiz of seven

Keys computed from the same functions as the prose; option order by the `place()` helper of
`globalOptimisationLesson.ts`.

1. `q-minlp-below-bound` (new).  "The relaxed reactors problem costs 26.6.  The nearest whole design, four
   large and one small, costs 24.  What follows from 24 < 26.6 alone?"
   **Key:** it breaks a limit; no design that meets the limits costs less than the relaxed answer.
   Tempting: "It is the optimum, being cheaper" (cheaper reads as better); "The relaxed problem was solved
   wrongly" (a number below a "minimum" looks like an error); "Nothing: a bound applies to fractional designs
   only" (confuses which set is inside which).
2. `q-minlp-bracket` (new).  "Bound 26.6; the design (4, 2) meets both limits at 28; prices are whole numbers.
   Which prices can the optimum have?"  **Key:** 27 or 28.
   Tempting: "Any value from 26.6 to 28" (forgets the prices are whole); "28 only" (takes the first feasible
   design for the best); "26 or 27" (rounds the bound down).
3. `q-minlp-prune` (new).  "The incumbent costs 27.  An open node has the relaxed answer (4, 2) at 28.  What is
   done with it?"  **Key:** closed: nothing under it can cost less than 28.
   Tempting: "It replaces the incumbent, being whole" (whole is not enough); "It is branched further" (the
   habit of the previous steps); "It is kept as a second answer" (a tree returns the proved best).
4. `q-minlp-big-m` (new).  "At D = 30 the relaxed cost is 105 with M = 40 and 61.8 with M = 1000; the true
   optimum is 120.  Which statement holds?"  **Key:** both are valid bounds, and the smallest valid M gives the
   closer one.
   Tempting: "M = 1000 is the safe choice and costs nothing" (it is valid, and that is the trap); "M = 1000
   gives a wrong answer" (the integer answer is unchanged); "M = 40 is invalid because the bound moved" (a
   tighter bound is not a different problem).
5. `q-minlp-oa-first` (new).  "After the first tangent the linear problem answers four effects, no steam, 72
   EUR/h.  Why is 72 below every real cost?"  **Key:** one tangent lies below the curve everywhere else, so
   the linear problem allows less steam than four effects need.
   Tempting: "The tangent was computed at the wrong design" (any design gives a valid tangent); "72 is the
   cost of four effects" (reads the capital charge alone); "The linear problem has no solution" (an absurd
   answer is taken for none).
6. `q-minlp-whole-box` (kept as it is).  Which run can state that its answer is the best over the whole box.
7. `q-minlp-bound` (kept as it is).  Relaxed 27.540 against best 27.890 on MT1: what follows.  Paired on
   purpose with question 2: the same two numbers of a bracket, and here the left one is not a wall.

Today's `q-minlp-product`, `q-minlp-edge`, `q-minlp-split`, `q-minlp-share` become recall items of the
Problems section (their texts and computed keys are kept; `MINLP_RECALL` grows from four to eight).

---

## 4. Four problems with worked solutions

**P1. The other branching order.**  Solve the reactors problem again, branching first on `x1`.
*Solution.*  Node 1: (4.2, 1.4), 26.6.  `x1 >= 5`: the hall needs 15 bays, empty.  `x1 <= 4`: (4, 5/3), 26.67.
Branch on `x2`: `x2 <= 1` empty (as node 2 of the text); `x2 >= 2`: (3.75, 2), 26.75.  Branch on `x1`:
`x1 <= 3`: (3, 3), 27, incumbent; `x1 >= 4`: (4, 2), 28, closed.  Seven nodes in place of five, the same
answer.  The order of branching changes the work, never the result.

**P2. The demand moves.**  (a) 22 t/day.  (b) 24 t/day.
*Solution.*  (a) The limits cross at `5 x1 = 20`: (4, 2), whole, 28.  One relaxed solve; a whole relaxed
answer is the optimum.  (b) `5 x1 = 18`: (3.6, 3.2), 30.8.  `x1 >= 4`: capacity needs `x2 >= 8/3`, the hall
allows `x2 <= 2`, empty.  `x1 <= 3`: (3, 4), 31, whole.  Three nodes; three large and four small, 31 M EUR.
(Listing agrees: 28 at (4, 2) with 20 feasible points; 31 at (3, 4) with 17.)

**P3. The recovery unit at 25 kmol/h.**  Decide; give the relaxed bound with M = 40 and with M = 400.
*Solution.*  `y = 0`: 125.  `y = 1`: 60 + 50 = 110.  Install.  Relaxed: (2 + 60/40) x 25 = 87.5 with
`y = 0.625`; (2 + 60/400) x 25 = 53.75 with `y = 0.0625`.  Gaps to 110: 22.5 and 56.25 EUR/h.

**P4. Reading the walk.**  From the recorded run of `optim17`: what share of the pairs did the walk solve, how
many simulations did it save against solving every pair, and what does its last line not cover?
*Solution.*  68 of 550, 12.4 %.  933 against 16 023 simulations: 5.8 %.  The last line speaks for the eight
pairs around (18, 9); the other 482 pairs are covered only by the exhaustive run, which ends on the same
design.  The agreement was measured on this column and is not a property of the walk.

Today's P1 ("Cost of certainty on MT1") is kept as a fifth, optional problem if the builder has room; today's
P2 (the split by the balance) becomes the remark in section 8 and a recall item.

---

## 5. Limits and references

*Limits* (`MINLP_LIMITS`): the three of today (`minlp-local`, `minlp-truncation`, `minlp-unknown`), unchanged,
plus: `minlp-teaching-inputs` ("The reactors, the recovery unit and the evaporators are made-up examples: the
prices, the capacities and the steam rule of 0.8 N are declared on the page and come from no source");
`minlp-tree-cost` ("A tree can grow to every combination: the bound decides how much is closed, and the
problems here were chosen small").

*References* (`lessonReferences.json`, key `minlp`):

| reference | in the file today | state |
|---|---|---|
| Viswanathan and Grossmann (1993), Ind. Eng. Chem. Res. 32(11), 2942-2949, doi 10.1021/ie00023a069 | yes (`optimizers`) | verified there (Crossref; bibliographic record only) |
| Kraemer, Kossack and Marquardt (2009), Ind. Eng. Chem. Res. 48(14), 6749-6764, doi 10.1021/ie900143e | yes (`optimizers`) | verified there |
| Biegler, Grossmann and Westerberg (1997), Systematic Methods of Chemical Process Design | yes (`optimizers`) | verified there (catalogue) |
| Audet and Dennis (2006), SIAM J. Optim. 17(1), 188-217 | yes (`optimizers`) | verified there |
| Land and Doig (1960), An automatic method of solving discrete programming problems, Econometrica 28(3), 497-520, doi 10.2307/1910129 | no | verified for this design on Crossref 2026-12-24: authors, title, journal, volume, issue, year, first page 497.  The LAST page (520) is from memory, not from the record: the builder confirms it or prints the first page only |
| Dakin (1965), A tree-search algorithm for mixed integer programming problems, The Computer Journal 8(3), 250-255, doi 10.1093/comjnl/8.3.250 | no | verified on Crossref 2026-12-24: all fields |
| Duran and Grossmann (1986), An outer-approximation algorithm for a class of mixed-integer nonlinear programs, Mathematical Programming 36(3), 307-339, doi 10.1007/BF02592064 | no | verified on Crossref 2026-12-24: all fields |
| Trespalacios and Grossmann (2014), Review of mixed-integer nonlinear and generalized disjunctive programming methods, Chemie Ingenieur Technik 86(7), 991-1012, doi 10.1002/cite.201400037 | no | verified on Crossref 2026-12-24: all fields |

None of the four new papers was READ for this design; each note in the JSON says "bibliographic record only"
and the page cites them for the method's origin, never for a number.  The page's numbers come from its own
arithmetic and from recorded runs.

---

## 6. What happens to `optimizers`

*Stays:* step 6 (the enumeration of `optim06`), steps 16 to 19 (the relaxed column, its runs, MT1 as witness,
the tricks), the KKT group.  Step 6 gains one closing sentence linking to `minlp`.

*Goes:* steps 20 to 26, `INTEGER_FAMILIES`, `MINLP_RECALL`, `MINLP_PROBLEMS`, `OPT_MINLP_LIMITS`,
`OPT_MINLP_QUIZ`, the nine cards of `OptimizersMinlpCards.tsx`, and their mount (`OptimizersTool.tsx:771-780`).

*In their place, ONE step, n = 20, "Integer decisions: a chapter of their own"*, three sentences: the integer
decisions of this chapter's cases (stage counts, feed stages) are the subject of the chapter Integer decisions
(MINLP); it starts from a problem solved by hand, then reads the runs of `optim06`, `optim07`, `optim14` and
`optim17`; a list of seven links, one per old section, each opening the section of `minlp` that now holds it.
No card.

*Step numbers are printed* (`lessonStep.tsx:281`), so the KKT steps 27 to 32 are renumbered 21 to 26 and
`titleOf(...)`/`section(...)` calls and the tests that name them follow.

*Old addresses.*  `CHAPTER_ALIASES["optimizers"]` gains seven keys, all to the pointer's slug
`integer-decisions-a-chapter-of-their-own`:
`what-a-mixed-integer-nonlinear-program-is`, `why-half-a-tray-cannot-be-simulated`,
`a-continuous-stand-in-the-relaxation`, `searching-several-integer-variables`,
`the-column-of-1993-how-much-of-the-space-was-visited`, `what-the-end-of-a-run-certifies`,
`recall-and-what-the-integer-answers-are-worth`.  The pointer's seven links map each to:

| old section of `optimizers` | section of `minlp` |
|---|---|
| What a mixed-integer nonlinear program is | 2 |
| Why half a tray cannot be simulated | 2 |
| A continuous stand-in: the relaxation | 3 (the idea), 8 (the column's relaxed form) |
| Searching several integer variables | 7 |
| The column of 1993 | 8 |
| What the end of a run certifies | 9 |
| Recall | Problems |

*Concept homes.*

| concept | today | after | linked from (generated/conceptLinks.json) |
|---|---|---|---|
| `mixed-integer-program` | `optimizers` 20 | `minlp` 2 | `column-network` |
| `integer-variable` | `optimizers` 20 | `minlp` 2 | `column-network` |
| `continuous-relaxation` | `optimizers` 22 | `minlp` 3 | none |
| `integer-enumeration` | `optimizers` 23 | `minlp` 7 | none (`OptimizersTool.tsx` names the id: the builder checks that use) |
| `integer-neighbourhood` | `optimizers` 23 | `minlp` 7 | none |
| `global-optimum` | `optimizers` 25 | `global-optimisation` 1 | none |
| `local-optimum` | `optimizers` 25 | `global-optimisation` 1 | `water-network`, `global-optimisation`, `active-set-qp`, one Gibbs-energy chapter |
| `incumbent`, `binary-variable`, `fixed-charge`, `big-m-constraint`, `outer-approximation`, `superstructure` | none | `minlp` 4, 5, 5, 5, 6, 8 | new |
| `branch-and-bound`, `optimality-gap`, `convex-relaxation` | `global-optimisation` | unchanged; `minlp` links | |

Care for the builder: `convex-relaxation` carries `not: ["continuous relaxation"]`; the new terms must not
shadow existing ones (`tests/conceptLinks.test.ts`, `conceptDuplicateDebt.tsv`); `superstructure` is used in
the prose of `optimizers` 16 to 18 and `column-network`, which will now link to `minlp` 8: read those marks on
screen.  After the move, regenerate `generated/conceptLinks.json` and `docs/ai/edutools-concepts.md`.

---

## 7. Page arithmetic: one home, and the tests that hold it

New file `gui/src/ui/methods/minlpMath.ts` (origin `page`; no physics; inputs are the declared constants of
`minlpLesson.ts`):

- `lp2(c, rows, bounds)`: the minimum of a two-variable linear program by vertex enumeration in rational or
  exact-enough arithmetic; returns "empty" or the vertex and cost.
- `tree(problem, rule)`: best-bound-first branch and bound; returns the nodes with added limit, relaxed
  answer, bound, verdict.  Rules: `"nearest-half"` (text) and `"x1-first"` (P1).
- `listAll(problem, box)`: every whole point of a box with feasibility and cost.
- `fixedCharge(D, M)`: both integer costs, the relaxed cost and `y`.
- `evaporator`: the eight designs, the relaxed optimum, `outerApproximation(start)` returning the steps of the
  table of 2.6.

Every number of sections 1 to 6, of the quiz and of P1 to P3 is printed FROM these functions, once each.

`gui/tests/minlp.test.ts` holds (values from the design's check, section 10):

1. Reactors: `listAll` over 0..4 x 0..14 gives 75 points, 22 feasible, least 27 at (3, 3), next two 28 at
   (0, 7) and (4, 2); `tree("nearest-half")` gives exactly the five nodes of 2.4 with bounds 26.6, none,
   26.75, 27, 28 and verdicts branch, empty, branch, whole, closed; the tree's answer equals `listAll`'s.
2. The four roundings: (4, 1) and (5, 1), (5, 2) infeasible, (4, 2) at 28; the optimum is not among them.
3. P1: seven nodes, same answer.  P2: demand 22, one node, (4, 2), 28; demand 24, three nodes, (3, 4), 31;
   both equal `listAll`.
4. A property test: for every demand from 12 to 30 the tree's answer equals `listAll`'s.
5. Fixed charge: the eight relaxed values of the table of 2.5; break-even at D = 20; every relaxed value is at
   most the integer optimum; the relaxed value falls as M rises.
6. Evaporator: the eight costs; relaxed 3.727 and 134.16; the three steps of the table (designs 2, 4, 3;
   bounds 72, 132.125, 134.5; best 161, 134.5, 134.5); every bound at most the true optimum; the tangents lie
   on or below the curve at all eight designs.
7. Engine facts: today's `optimizersMinlp.test.ts` H1 to H8 and the golden-row tests move unchanged to
   `gui/tests/minlpEngineFacts.test.ts`; added: the map has 550 cells whose status counts are 284, 89, 177
   and whose best equals the golden design; every row of the walk appears in the map with the same objective
   to the recorded digits where both solved; the walk's rows carry start and block, 68 in all, three starts.
8. One quantity, one value: step 18 of `optimizers` and section 8 of `minlp` print the same objective (today's
   test, re-pointed); the Theory Guide's rounded values agree.
9. Structure: nine steps, seven quiz questions with computed keys, the homes of section 6, the seven aliases
   of `optimizers` resolve to its pointer, `usSpelling` clean, no "you/your" in `minlpLesson.ts`.
10. Figures: each of F1 to F9 renders at 1280 and 390 px with no overlapping labels (the pattern of
    `tests/c1030Batch5a.test.ts`).

---

## 8. Recorder changes (`bin/curate/c1001_minlp_runs.py`)

Measured on a native run of a copy of `optim17` (base tree's binary, 2026-12-24): the log prints, in order,
`-- start k`, then blocks headed `-- one integer moved` or `-- two integers moved`, each row with its status
and, where it applies, `<- best so far`; `integer_search.csv` holds one line per subproblem in the same order.

Today (`run_integer_search`, lines 300-333) the walk keeps `rows` = {stages, feed, status, objective} with no
order information beyond the list's, and the exhaustive run keeps only `around` (the nine pairs about the
best) and `leastByStages` (24 rows).  For F7:

- **R1 (walk).**  Read the LOG rows, not only the csv: each row gains `start` (1 to 3), `block` (running index
  of the heading it stands under, 0 for the start's own point), `move` (`"start"`, `"one"`, `"two"`) and
  `bestSoFar` (true where the log marks it).  Recorded today's run for reference: start 1 has 20 rows in 6
  blocks, marks at (12, 7), (18, 7), (18, 9); starts 2 and 3 open on pairs that gave no state, (22, 10) and
  (16, 17).
- **R2 (every pair).**  Keep the whole map: `exhaustive.map = { stages: [10..34], feeds: [3..24],
  status: [[...]], objective: [[...]] }` (550 cells; objective to four decimals, null where there is no
  state).  `around` and `leastByStages` stay (other code reads them) and a `--check` assertion holds them to
  the map.  Cost: none in run time; the exhaustive run is already made.
- **R3 (optional, F8a).**  If the log of `optim14` prints the reflux and feed shares at the relaxed answer,
  keep them as three vectors.  NOT verified in this design (the MT1 run is long and was not repeated); without
  them F8a draws the start of the relaxation, as section 2.8 says.

The centers the walk moves between are NOT printed for starts 2 and 3 (no `best so far` mark appears after
start 1, since the mark is global).  F7 therefore joins only marked points and numbers the blocks.  A log line
naming each block's center would make the whole path a recorded fact; that is an engine change, its own slice,
told to Main, not part of this chapter.

Output file: renamed `gui/src/ui/methods/minlpTable.json` (the entry `optimizersMinlpTable` of
`bin/curate/generated_artefacts.py:168` follows).  `MINLP_RECORD_COMMIT` is updated to the commit of the build
that recorded.

---

## 9. Guides (rule §3 of CLAUDE.md)

- **Theory Guide**, `sec:minlp-what-is-certified` (`docs/theoryGuide.tex:23995`): two new paragraphs with
  labels, placed before "How the engine searches".  `\paragraph{A bound from the relaxed problem, and the
  search tree.}\label{sec:minlp-bound-and-tree}`: the bracket `z_R <= z* <= z_F` with its condition, the three
  closing rules, the reactors tree as a worked table, the statement that the engine runs no tree and why
  (cross-reference to `sec:integer-search`).  `\paragraph{Binary variables and outer
  approximation.}\label{sec:minlp-binary-and-oa}`: the fixed-charge limit `x <= M y`, the relaxed cost
  `v + F/M` per unit, the tangent `S >= 25/N_k - (12.5/N_k^2) N`, the three-step table.  Both say "worked in
  the EduTool, by its own arithmetic; declared teaching inputs".  New `\cite`s: Land and Doig, Dakin, Duran
  and Grossmann.  References stay inside the manual (`check_guides_static`).
- **EduTools Guide** (`docs/eduToolsGuide.tex:2275-2294`): the paragraph "A group on integer decisions (steps
  20 to 26)..." leaves the entry of `optimizers`, replaced by one sentence; a new entry
  `\subsection*{Integer decisions (MINLP) \quad(\code{tool=minlp})}` with the nine sections in one paragraph
  and the Theory labels by the manual's macro.
- **`docs/ai/edutools.md`** lines 215 and 256: a line for `minlp`; `optimizers` line trimmed.
  `docs/ai/edutools-concepts.md` and the capability index: regenerated.  `docs/tutorials-catalogue.md`: the
  rows of optim06, 07, 13, 14, 15, 17 gain "EduTool: `minlp`" where they name `optimizers` for the integer
  reading.
- **PDFs** rebuilt (Theory, EduTools); zero undefined references.
- **BRAIN.md**: a "what changed last" entry; the EduTool count in FACTS regenerates.

---

## 10. The design's own check (scratch script, output verbatim)

The hand problems were solved two ways before this file was written: by listing every whole point, and by the
methods the page shows.

    == A. reactors: min 5 x1 + 4 x2 ; 4 x1 + 3 x2 >= 21 ; 3 x1 + x2 <= 14 ; x >= 0 integer
    brute force over x1 0..4, x2 0..14: 75 points, 22 feasible; best five:
      [(27, 3, 3), (28, 0, 7), (28, 4, 2), (29, 1, 6), (30, 2, 5)]
    four roundings of (4.2, 1.4):
      (4, 1) cap 19 bays 13 cost 24 infeasible     (4, 2) cap 22 bays 14 cost 28 feasible
      (5, 1) cap 23 bays 16 cost 29 infeasible     (5, 2) cap 26 bays 17 cost 33 infeasible
    tree (best bound first, branch on the fraction nearest one half):
      node 1 root              x = (21/5, 7/5)  z = 133/5 = 26.6    branch x2
      node 2 x2 <= 1           no solution                           infeasible
      node 3 x2 >= 2           x = (15/4, 2)    z = 107/4 = 26.75   branch x1
      node 4 x2 >= 2, x1 <= 3  x = (3, 3)       z = 27              integer
      node 5 x2 >= 2, x1 >= 4  x = (4, 2)       z = 28              pruned by bound
      incumbent 27 at (3, 3)
    == B. evaporator: min 18 N + 20 S ; S >= 12.5/N ; S >= 0 ; N in 1..8 integer
    enumeration (N, S, cost): (1, 12.5, 268.0) (2, 6.25, 161.0) (3, 4.1667, 137.333) (4, 3.125, 134.5)
      (5, 2.5, 140.0) (6, 2.0833, 149.667) (7, 1.7857, 161.714) (8, 1.5625, 175.25)
    relaxed N* = 3.7268, S* = 3.3541, cost 134.164 ; N<=3: 137.333 ; N>=4: 134.5
    OA 1: N=2 S=6.2500 cost 161.000 best 161.000 | cut S >= 12.5000 - 3.12500 N | master N=4 S=0.0000 bound 72.000
    OA 2: N=4 S=3.1250 cost 134.500 best 134.500 | cut S >= 6.2500 - 0.78125 N  | master N=3 S=3.9062 bound 132.125
    OA 3: N=3 S=4.1667 cost 137.333 best 134.500 | cut S >= 8.3333 - 1.38889 N  | master N=4 S=3.1250 bound 134.500
    == C. recovery unit: buy at 5, recover at 2 + fixed 60, capacity 40
    D 15  y=0: 75   y=1: 90   relaxed {M 40: 52.5, 100: 39.0, 400: 32.25, 1000: 30.9}
    D 25  y=0: 125  y=1: 110  relaxed {M 40: 87.5, 100: 65.0, 400: 53.75, 1000: 51.5}
    D 30  y=0: 150  y=1: 120  relaxed {M 40: 105.0, 100: 78.0, 400: 64.5, 1000: 61.8}
    == P2: demand 22: root (4, 2) whole, 28 (listing: 28, 20 feasible)
           demand 24: root (18/5, 16/5) 30.8 ; x1 <= 3: (3, 4) 31 ; x1 >= 4: no solution (listing: 31, 17 feasible)
    == P1: x1 first: (4.2, 1.4) 26.6 ; x1>=5 none ; x1<=4 (4, 5/3) 80/3 ; x2<=1 none ; x2>=2 (15/4, 2) 26.75 ;
           x1<=3 (3, 3) 27 ; x1>=4 (4, 2) 28 : seven nodes

Engine numbers quoted in sections 2.7 and 4 (P4) were read from `optimizersMinlpTable.json` and from one
native run of a copy of `optim17` on the base tree's binary (68 subproblems of 550, 933 simulations, best
43.47141 at 18 / 9 / 2.228425: equal to the table).

---

## 11. Files and slices for the builder

Owned (new): `gui/src/ui/methods/minlpLesson.ts`, `minlpMath.ts`, `MinlpTool.tsx`, `MinlpFigures.tsx`,
`gui/tests/minlp.test.ts`.
Moved with `git mv`, then edited: `optimizersMinlpFacts.ts` to `minlpFacts.ts`; `optimizersMinlpTable.json`
to `minlpTable.json`; `OptimizersMinlpCards.tsx` to `MinlpCards.tsx` (keeps `MinlpCasesCard`, the recall and
problems cards; the rest become figures); `gui/tests/optimizersMinlp.test.ts` to
`gui/tests/minlpEngineFacts.test.ts`.
Edited: `optimizersLesson.ts` (steps 20 to 26 out, pointer in, KKT renumbered, imports),
`OptimizersTool.tsx`, `OptimizersRelaxationFigures.tsx` (import path), `globalOptimisationLesson.ts` (two
`defines` on step 1), `registry.ts` (entry, union type at line 68, blurbs), `curriculumTree.ts:834`,
`chapters.ts` (seven aliases), `MethodsWorkspace.tsx:916` (mount), `lessonReferences.json`,
`bin/curate/c1001_minlp_runs.py`, `bin/curate/generated_artefacts.py:168`, the guides of section 9,
`BRAIN.md`, generated files.

Slices (each about 60 tool calls):

1. **Move.**  The `git mv`s, the registry entry, the tree, the mount, a `minlp` page that shows today's seven
   steps unchanged, the pointer in `optimizers`, renumbering, aliases, concept homes.  Evidence: vitest of the
   moved tests, concept tests, alias test; both pages open in a headless browser.
2. **By hand.**  `minlpMath.ts`, sections 1 to 6 with F1 to F6 and the three steppers, quiz questions 1 to 5,
   P1 to P3, references.  Evidence: `minlp.test.ts` items 1 to 6, pictures at 1280 and 390 px.
3. **Engine sections.**  Recorder R1 and R2 (one long run, alone), sections 7 to 9 with F7 to F9, P4.
   Evidence: items 7 to 10, `generated_artefacts --check`.
4. **Guides.**  Section 9, PDFs, BRAIN.

Validation by reach: `gui/` and a curation script only, no `src/`, no case, no golden: the GUI vitest suite,
the lesson gates, `generated_artefacts --check`, `--gui`.

Acceptance (the four of rule §3): Theory Guide paragraphs with labels; the chapter's Theory link opens
`sec:minlp-what-is-certified`; EduTools Guide, `docs/ai` and catalogue updated; PDFs rebuilt.

---

## 12. Open doubts

1. The steam rule `0.8 N` is a teaching assumption standing where a multiple-effect balance would be.  It is
   declared and marked, and the section is about the method, not the evaporator; if the architect reads it as
   a constant standing in for a property (CLAUDE.md §2), the fallback is the same mathematics on a purely
   economic count (`cost = a N + b / N` with `b` declared as "duty cost at one unit").
2. Level `advanced` puts a first-contact chapter under an advanced badge.  `core` would fit sections 1 to 6;
   the siblings of its tree node are all advanced.
3. F7 at 390 px: 25 cells in about 330 px is 13 px per cell; the numbered rings of the walk may crowd around
   (18, 9).  The builder may show block numbers only for the start in view and drop them in "all".
4. R3 (relaxed shares of MT1) is unverified; F8a has a stated fallback.
5. The last page of Land and Doig (520) is not in the Crossref record read here.
6. Whether `superstructure` as a new concept home creates unwanted links in `column-network` and in steps 16
   to 18 of `optimizers` is only visible after regenerating the links.
7. `optim17`'s 177 pairs with no state include the pairs whose feed stage lies at or below the last stage
   (`feedOutside` in the facts file); F7 outlines that triangle from the declared ranges, and the builder
   checks that the two counts are consistent before labeling it.

---

## 13. The architect's review (2026-12-24): these points overrule the sections above

1. **Smallest valid M (2.5, F5, quiz 4, P3).**  The design calls 40, the unit's capacity, the smallest valid M.
   It is not: `x <= D` also holds, so `M = min(D, 40)` is valid, and with it the relaxed problem costs exactly the
   true optimum (checked: 75 at D = 15, 100 at D = 20, 110 at D = 25, 120 at D = 30).  This is the best lesson of
   the section: a limit read from the problem can make the relaxed answer whole.  The table and knob 2 take
   M in {30, 40, 100, 400, 1000} at D = 30; quiz 4 says "the smaller of the two", P3 adds M = 25 (110, no gap).
2. **Why node 2 is empty (2.4).**  "The hall allows `x1 <= 4.33`" is true only at `x2 = 1`.  The reason that covers
   the whole half: three times the capacity limit less four times the hall limit leaves `5 x2 >= 7`, so
   `x2 >= 1.4` in every relaxed design.  P2 (b): the same step gives `5 x2 >= 16`, `x2 >= 3.2`, hence `x1 <= 3.6`.
3. **No unmeasured counts (2.5).**  "A few hundred nodes" for thirty binaries has no source; the sentence says that
   a weak bound closes few nodes, and that thirty binaries have 2^30 combinations.
4. **Level `core`** (doubt 2): the subject is in an undergraduate course of process optimization, and `registry.ts`
   defines `core` so.  The siblings keep theirs.
5. **The steam rule stays** (doubt 1), marked as an assumption.
6. **No renaming of files that work.**  `optimizersMinlpFacts.ts`, `optimizersMinlpTable.json` and
   `c1001_minlp_runs.py` keep their names in this item; a rename is a mechanical commit of the architect's at the end.
7. **Two builders.**  A: slices 1, 2 and 4.  B: slice 3 (recorder, facts, the figures F7, F8a, F8b, F9 in a file of
   their own), mounted after A's page exists.
