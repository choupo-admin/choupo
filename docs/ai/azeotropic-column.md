# Designing an azeotropic column (stage 1 procedure)

Read from the separations pack (`docs/ai/packs/separations.md` §7b). For a
ternary with an azeotrope (entrainer, extractive or heteroazeotropic column,
`distillationColumn` `model simultaneous|fullMESH`). The rule: you never
invent a stage count, a reflux or a draw. The diagram and the balances give
the product rates; the rest are CHOICES, declared, then decided on a surface
the engine computes.

Why no shortcut: `shortcutColumn` holds every alpha constant at the feed
bubble point and splits two keys; an azeotrope is alpha = 1 and a distillation
boundary is a product the column cannot reach, so its N and R mean nothing
here. The floor comes instead from the props operation `minimumReflux`
(boundary value method on the case's own K-values, §3): homogeneous binary or
ternary, constant molar overflow. A column with a decanter is NOT covered yet
(backlog); for it no floor is known beforehand and the grid of step 4 starts wide.

## 1. Feasibility on the ternary map

Declare `ternary` in `system/postDict` (grammar: `docs/ai/dict-syntax.md`,
"The ternary map of a process case"):
```
ternary ( { name map; components ( ethanol water benzene ); units ( column ); residueCurves on; } );
```
The map needs NO column: with `pressure 1.01325 bar;` declared in place of `units`, any three-component
`choupoSolve` case with one solved pass (a feed stream and a flash) draws it
(`tutorials/steady/flash/rcm01_water_ethanol_benzene`); `units ( column )` adds the column's profile.
It draws, with the case's OWN package, the residue curves, the singular
points (pure components and azeotropes, each with T and type: stable node,
unstable node, saddle), the column's stage profile and its lever line. The
curves depend on the package and the pressure only, so the first run with the
initial choices of step 3 already gives the map. Write in `DESIGN.md`:
- the singular points as PRINTED by the run (never from memory), and which
  measured azeotrope each is held against;
- where the feed sits and in which distillation region. The view does not
  draw the boundaries (`boundaries` is refused): read a boundary as the
  residue curve that runs into a saddle, and say it was read from the curves;
- the reachable products: distillate and bottoms lie on one straight line
  through the total feed, each at an end of residue curves of ONE region. A
  product across a boundary is not reachable by this column alone; a decanter
  (two liquids) or a second feed (entrainer) is what crosses it.

## 2. The balances on the diagram

- Lever rule: `D/F = (z - x_B)/(x_D - x_B)` on the component that defines the
  split; `B = F - D`. These rates are numbers of the balance, not choices.
- Decanter: the tie line at the DECANTER temperature fixes the two layers.
  The map does not draw it (`decanter` is refused); get it from `lleTieLines`
  (or `propertyScanTernary`) under `choupoProps` at that T (pack `props`),
  with a parameter set fitted at that temperature, named.
- Water balance: every mole of feed water leaves in the water-rich layer, so
  `draw_min = F z_water / x_water,layer`. With a recovery column that returns
  the rest of the layer, the draw is ABOVE this minimum and is a FREE
  specification; the boil-up is very sensitive to it. Say so in `DESIGN.md`.
- In the column: `distillateRate` is the water-rich layer; the entrainer
  make-up equals its losses; `refluxRatio` beside a decanter is refused (R is
  a result and large, lever rule `w = 1 - D/V`); the feed enters a few stages
  below the top.
- Start: a declared `stageProfile` also seeds the decanter; a stalled default
  start is marched by retry rung 3, announced.

## 3. Initial values, as choices

Stages, feed stage(s), reflux (homogeneous column only) and draw each go in
`DESIGN.md` with a reason and the label
`initial choice for the balances; decided in stage 3`. A reason is a source
(a text's worked column, with page) or a stated argument ("enough stages for
the profile to follow the residue curve from the bottoms to the azeotrope");
never an unexplained number. They exist to close the balances of stages 1-2.

For a HOMOGENEOUS column the source is one `minimumReflux` operation in the
stage-1 props case (`system/propsDict`), at the products of the balance of §2:
```
{ name rmin;  type minimumReflux;  state { P 1 atm; }
  feed       { composition { methanol 0.40; isopropanol 0.20; water 0.40; }  q 1; }
  distillate { methanol 0.99; water 0.005; }   // nComponents - 1 fractions; the trace is a declaration
  bottoms    { methanol 0.005; }               // ONE fraction; the rest is the overall balance
  refluxFactor 1.5; }                          // no default: the STUDENT's choice
```
It prints and publishes `feasible`, `r_min`, and at `refluxFactor * r_min` the
`N_total` (reboiler included) and `feedStage` (from the top), with the two
section profiles and the `scan` of feasibility against reflux as tables and a
default figure. Use it in this order: (1) run it and SHOW the figure and the
`scan` table; (2) the student picks `refluxFactor` (a text's first estimate is
1.5 for a homogeneous column); (3) write `N_total`, `feedStage` and
`r = refluxFactor * r_min` into `DESIGN.md` as the initial values, source
"minimumReflux, constant molar overflow"; (4) the grid of §4 is then a CHECK
around that point, not a search. Limits to state every time: no energy balance
(the rigorous column's reflux at the same purity will differ, sometimes by tens
of percent), one liquid per stage (not tested), a distillate trace changes the
answer. `feasible 0` ("infeasible at every reflux of the scan") is a finding
about the PRODUCTS (a distillation boundary, or a trace the other section
cannot reach): show it to the student and go back to §1; never repair it by
changing a product silently. The verdict belongs to the MODEL: acetone + water on UNIFAC
(an estimate; no fitted pair is shipped) has a minimum-boiling azeotrope near x_acetone 0.978
(0.044 K under pure acetone, `tutorials/props/compare/acetone04_acetone_water_vle`), so a
distillate of 98 mol % or more is infeasible there and 97-97.7 % gives r_min 4.6-5.9, while the
literature describes a tangent pinch (no azeotrope) at 1 atm; the answer near pure acetone is
decided in the fourth decimal of y - x, say so. `marchesNotEnded` above 0 means some profile was
cut by `maxStages` before its pinch: raise `maxStages` before trusting an
"infeasible" there. Example: `tutorials/props/compare/minReflux03_benzene_toluene_xylene`.

## 4. Stage 3: a declared grid, every point shown

`gridSweep` takes exactly TWO knobs, so the third axis (stage count) is one
declared run per value of `nStages`. Declare the grid in `DESIGN.md` BEFORE
running it. Homogeneous azeotropic column, `system/outerDict`:
```
type gridSweep;
parameters ( { target units[0].operation.refluxRatio;    range ( 1.0 8.0 );          nPoints 8; }
             { target units[0].operation.distillateRate; range ( 0.0100 0.0125 );    nPoints 6; } );   // raw SI, kmol/s
responses ( column.x_B_ethanol  column.Q_reboiler_kW  column.boilupRatio );
report { format csv; file grid_N40.csv; }
```
Decanter column (no reflux knob): a `sweep` of the draw per (stages, feed
stage), same `responses`, plus `column.stagesUnstable`:
```
type sweep;
parameter { target units[0].operation.distillateRate; range ( 0.00050 0.00075 ); nPoints 11; }
```
Two traps, both seen in a real run. (1) A `sweep`/`gridSweep` on `nStages` refuses every N whose declared `stageProfile` has another stage count (`carries 20 stages and this column declares nStages 15`): each N needs ITS OWN seed. `choupo-init0` writes none for a column and the default seed may not converge (§6); resample a solved profile to the new N yourself, outside the engine, and say so in `DESIGN.md`. (2) With BOTH product draws fixed, the product purity is a number of the OVERALL balance, identical (six figures) at every N: `x_B_<c>` is then no response, only the duty moves with N. Compute the balance limit (for the decanter column the water-layer draw has the minimum `F z_water / x_water,layer`) BEFORE proposing the grid, and keep the points inside it. A grid can also mix two kinds of solution (all stages ONE liquid at one N, a few stages in TWO liquids at another): read `stagesTwoLiquids` (published only when a stage splits; absent means none did) beside the duty.

A point that fails or does not converge is a `nan` row, never skipped: show
the whole table, holes included (a hole is information: the edge of the
feasible region). The student chooses the point from the surface; you record
the choice and its reason.

## 5. The check, afterwards

Only AFTER the student's case is written, compare with the nearest shipped
case and say where they differ (brief, tutorial rule). The witness of the
draw's sensitivity is the README of
`tutorials/steady/distillation/column28_young_benzene_dehydration`: with the
same stages and feed, a 7 % smaller draw nearly halved the boil-up ratio
(7.95 to 4.23).

## 6. Cold decanter: CMO seed, fullMESH answer

A decanter column is often solved first with `model simultaneous` (CMO) and then with `fullMESH`; copy `converged/internalStates/<unit>` to `0/internalStates/<unit>` (the run prints `interior read from 0/ ...`) or just change the word. They are NOT the same physics: CMO has no stage energy balance, so a reflux returned at 25 C condenses nothing on stage 1; `fullMESH` does, the stage-1 liquid changes composition and can become unstable as ONE liquid. The run is then refused (`stage 1 liquid ... is unstable as ONE liquid ... tm = ...`) although the Newton converged, and the log's last lines can contradict (`NOT converged ... ||F|| = 3e-10` beside `Converged: NO`): read the refusal, not the residual. The way out is a DESIGN change the student must choose, never yours: heat the returned layer with `condenser { ... organic { returnT 333.15 K; } }` (the block is named after the layer that returns; its duty is the KPI `Q_refluxHeater_kW`, and in `utilityAllocation` it appears as `(unit T unknown)`, `allocated false`: no utility is assigned to it), or let stage 1 carry two liquids (`liquidPhases two;`). Grammar: `dict-syntax.md`, the decanter block.
