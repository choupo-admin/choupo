# C672 -- the glass column: a distillation column drawn with its inside visible

Design, 2026-12-12.  Request (Vítor, 2026-12-12): "Uma destilação visualizada
num tipo de equipamento era mesmo fixe!  Até podia ficar feito tipo 3D em vidro
a ver tudo lá dentro!"  Companion of C674 (the curriculum tree and the entry
chapters): the step-0 review found that the Distillation family has no chapter
on THE COLUMN AS A SYSTEM before McCabe-Thiele.  The glass column is the figure
of that chapter.

Every engine fact below was read in the tree or measured on a run of the
primary binary on 2026-12-12; what was not measured says so.

**Changed the same day, on Vítor's order after he saw the 2.5D figure** ("Na
coluna eu disse de vidro! ... uma coluna foto-realista dinâmica aumentada com
cores e som como se estivessem no laboratório"): the WebGL view is the
PRODUCT, designed in [`c672-glass-column-3d.md`](c672-glass-column-3d.md).
Section 3 and slice S6 below are rewritten accordingly; sections 1, 2 and 4
to 6 stand.

## 0. Decisions in short

| question | decision |
|---|---|
| 3D or 2.5D | **3D, WebGL** (Vítor's order, 2026-12-12): a laboratory glass column that moves, is coloured and sounds, `c672-glass-column-3d.md`.  The 2.5D SVG cut-away, built first, STAYS as the figure for slides and the fallback without WebGL. |
| which column | benzene + toluene, 15 equilibrium stages, `model fullMESH`, sieve trays RATED at a declared diameter: a new case `column35_glass_column` made of `column06_fullMESH` (the column) and `column09_tray_hydraulics` (the property dictionary and the `hydraulics {}` block). |
| live or recorded | LIVE: one engine run per knob state (the full MESH with hydraulics took 0.03 s native on the scratch case). |
| where it lives | new tool `column-system`, "The column as a system", the FIRST step of the `distillation` family, ahead of `flash-operating-line`. |
| engine work | one small slice: the full MESH and Wang-Henke do not publish the stage traffic `L_j`, `V_j`, and the hydraulics pass keeps the weir crest, the vapour velocity and the weep flag in the log only. |

## 1. The student's task

**Given a feed and a column (stages, feed stage, reflux ratio, pressure),
close the overall balances by hand, predict how temperature and composition
vary from the condenser to the reboiler, and check both against the engine's
column, tray by tray.**

What the glass shows that steel hides: the composition and the temperature are
PROFILES, not two product numbers; the two sections carry different traffic;
the duties are set by the internal flows; and a column can separate on paper
while its trays flood or weep.

## 2. What the engine publishes (measured)

### 2.1 Per stage, in the run's `profiles.<unit>.columns`

| quantity | key | full MESH | CMO / Wang-Henke | where |
|---|---|---|---|---|
| stage index (1 = top tray, N = reboiler) | `stage` | yes | yes | `ColumnPublish.cpp:225-227`, `ColumnWangHenke.cpp:586` |
| temperature, K | `T` | yes | yes | `ColumnPublish.cpp:228`, `ColumnWangHenke.cpp:587` |
| liquid mole fraction | `x_<component>` | yes | yes | `ColumnPublish.cpp:230`, `ColumnWangHenke.cpp:590` |
| vapour mole fraction | `y_<component>` | yes | yes (`K x`) | `ColumnPublish.cpp:231`, `ColumnWangHenke.cpp:591` |
| feed stage | `markers: [{x, "feed"}]` | yes | yes | `ColumnPublish.cpp:234` |
| liquid stability (tangent-plane distance) | `tpd` | yes | yes | `ColumnLiquidStability.cpp:206` |
| approach to flooding (fraction) | `floodApproach` | with `hydraulics {}` | same | `ColumnHydraulicsPass.cpp:224, 235` |
| tray pressure drop, Pa | `dP_Pa` | with `hydraulics {}` | same | `ColumnHydraulicsPass.cpp:225, 236` |
| downcomer backup, mm of liquid | `h_backup_mm` | with `hydraulics {}` | same | `ColumnHydraulicsPass.cpp:226, 237` |
| surface tension used, N/m | `sigma` | with `hydraulics {}` | same | `ColumnHydraulicsPass.cpp:230, 238` |
| **liquid and vapour flow leaving the stage** | -- | **NOT PUBLISHED** | only two section values | see 2.3 |
| **stage pressure** | -- | not published: the column is solved at ONE pressure | same | `ColumnPublish.cpp:978` passes a scalar `P` to the hydraulics pass |
| stage efficiency | `E_MV` | only the total-reflux model | -- | `ColumnTotalReflux.cpp:569` |

The hydraulics pass computes more per tray than it publishes.  `TrayHydraulics::Stage`
(`TrayHydraulics.H:183-197`) holds the flow parameter `F_LV`, Fair's `C_SB`,
`uVapour`, `uFlood`, the heads `h_d`, `h_ow` (weir crest), `h_r`, `h_t`, the
downcomer `h_dc`, `h_b`, `h_bMax`, the hole velocity and its weep minimum, the
flags `weeps` and `downcomerFloods`.  Only four of them reach the profile
(`ColumnHydraulicsPass.cpp:224-239`); the rest is the printed table of the log.

### 2.2 Per column, in `kpis.<unit>`

`nStages`, `feedStage`, `R`, `D`, `B`, `T_top`, `T_bottom` (`ColumnPublish.cpp:475-488`);
`x_D_LK`, `x_B_HK` (`:489`); `Q_condenser_kW`, `Q_reboiler_kW` (`:692-693`),
`Q_reboiler_ownEnvelope_kW` (`:785`); `V_boilup_kmol_h`, `boilupRatio`
(`:722-723`); the feed's `feed_<name>_q`, `_T_bubble`, `_T_dew` (`:471-473`);
`murphreeEfficiency` when declared (`:468`).  With `hydraulics {}`: `diameter`,
`nTrays`, `floodApproach_max`, `floodStage`, `dP_column_kPa`,
`downcomerBackup_max_mm`, `downcomerFloodStages`, `weepingStages`
(`ColumnHydraulicsPass.cpp:72-107`).

### 2.3 The gap: the stage traffic

Wang-Henke publishes four numbers, `V_rect`, `L_rect`, `V_strip`, `L_strip`
(`ColumnWangHenke.cpp:717-720`, kmol/s): exact for CMO, where the traffic is
constant per section.  The full MESH, whose point is that `L_j` and `V_j` vary,
publishes none per stage; only the total-reflux model writes `V_kmol_h`
(`ColumnTotalReflux.cpp:570`).  The vectors exist at the publish site (they
are handed to the hydraulics pass as `Vs`, `Ls`, `ColumnPublish.cpp:978`,
`ColumnWangHenke.cpp:865`).  Slice S1 publishes them.

### 2.4 The top and the bottom of the column are already published as parts

`columnParts.<unit>` (`Flowsheet.cpp:1702`; written by `publishColumnTop` /
`publishColumnBottom`, `ColumnPublish.cpp:718, 801`, `ColumnWangHenke.cpp:832,
840`) carries the parts `shell`, `condenser` (variant `total`/`partial`/
`decanter`, `dutyKpi Q_condenser_kW`), `refluxDrum`, `reboiler` (`dutyKpi
Q_reboiler_kW`) and the internal streams `overhead`, `condensate`, `reflux`,
`boilup`, `sumpLiquid`, each with `F`, `T`, `P`, `vf` and composition.  The
flowsheet canvas already reads it (`gui/src/case/columnPartsView.ts`,
`gui/src/ui/ColumnPartNode.tsx`).  The reflux and boil-up arrows of the figure
are these streams; nothing is recomputed on the page.

### 2.5 A scratch run (evidence that the case exists in the engine)

`column09_tray_hydraulics` with `model fullMESH;` and `diameter 1.4;` added
(feed 100 kmol/h equimolar, 370 K, 1 atm, 70 % vapour; N = 15, feed on 8,
D = 50 kmol/h), three reflux ratios, each exit 0:

| R | x_D (benzene) | T_top, K | T_bottom, K | Q_C, kW | Q_R, kW | boil-up, kmol/h | flood max | weeping trays |
|---|---|---|---|---|---|---|---|---|
| 1.2 | 0.8123 | 361.65 | 375.73 | -989.3 | 346.0 | 36.35 | 0.442 | 6 |
| 2.0 | 0.9356 | 356.41 | 380.83 | -1319.2 | 682.5 | 70.96 | 0.593 | 6 |
| 4.0 | 0.9915 | 353.69 | 383.37 | -2173.4 | 1540.5 | 160.0 | 0.982 | 0 |

At R = 2 the temperature step between neighbouring stages is 2.5 to 2.9 K on
stages 1-4, 0.6 K across the feed (stages 7-8), 2.0 K on stages 12-14: the
profile is steepest in the middle of each section and flat at the feed.  These
are the predictions of section 4.  `column06_fullMESH` itself refuses a
`hydraulics {}` block ("the flooding correlation needs the surface tension"):
its property dictionary has no surface-tension model, which is why the new
case takes `column09`'s `constant/`.

### 2.6 How existing pages read a column

`gui/src/case/feedStage.ts:274` `readColumnRun(RunResult)` reads the KPIs and
the profile of the first column in a run; `FeedStageTool.tsx:337` drives live
runs through `useEngineSeries(case, points, key, "choupoSolve")` with dictionary
overrides (`feedStage.ts:231-238`: `nStages`, `feedStage`, `refluxRatio` in
`system/flowsheetDict`, `T` in `0/feed`), witness case
`steady/distillation/column02_simultaneous` (`feedStage.ts:213`).  The glass
column uses the same two mechanisms; it adds no adapter.

## 3. What 3D the GUI has, and why the glass column is not built on it

* Library: plain `three` `^0.170.0` (`gui/package.json:34`); no React wrapper.
* Where: `gui/src/ui/plotting/layoutRenderer.ts` (1651 lines, `mountLayoutScene`
  at `:313`, `WebGLRenderer` at `:325`, `OrbitControls` at `:1395`),
  `layoutInteract.ts` (700), `gmpBuildingRenderer.ts`, and the standalone
  export `gui/src/export/layoutViewer.ts`.
* Lazy: yes, twice.  The tools are `lazy()` chunks (`MethodsWorkspace.tsx:421-425`)
  and three.js with nine addons is a dynamic import inside
  `PlantLayout3D.tsx:96-105` ("a case without a layout never downloads them").
* WebGL absent: the page says so and keeps its tables (`PlantLayout3D.tsx:219`).
* Bundle cost: NOT MEASURED (the worktree has no `gui/dist`).  S6 measures the
  chunk before anything is decided on it.

`mountLayoutScene` takes a `LayoutScene` (a plot plan: items, roads, racks,
pipes).  What a glass column could reuse is the module loader, the orbit
controls and the glass `shell` material rule (`layoutRenderer.ts:303-310`), not
the scene builder.  A 3D column is therefore a new renderer of a few hundred
lines, not a reuse.

**First decision (morning of 2026-12-12): 2.5D SVG**, for five reasons: every
engine number varies along one axis, the height; an SVG goes into slides; a
click on an SVG element is testable without a browser; phones and machines
without WebGL get the same page; no new chunk.  The figure was built on them
(`gui/src/ui/methods/GlassColumn.tsx`).

**Overridden by Vítor the same day, having seen it.**  The order is a
photorealistic, dynamic glass column, augmented with colour and sound, "as if
in the laboratory".  The architect's reading of what the first decision got
wrong: it judged the figure as a chart (which axis carries a number) when the
request was for an APPARATUS the student recognises from the laboratory;
recognition, motion and sound are what make a profile something that happens
in a vessel.  The decision now:

* **The 3D glass column is the product**, on a shared module, the glass lab
  kit, that the adiabatic piston of C679 also uses.  Design, the measured
  spike and the slices: [`c672-glass-column-3d.md`](c672-glass-column-3d.md).
* **Its apparatus is a pilot glass plate column and a new lab-scale case**
  (`column36_glass_pilot`), because the tray rating is inside its
  correlations there and is not at bench (Oldershaw) size; `column35` remains
  the industrial rating case of this document.
* **The SVG stays**, for the reasons that were true of it: slides (a vector
  figure Vítor can project), phones on a weak connection, machines without
  WebGL (the 3D view falls back to it), print, and tests without a browser.
  Reasons 1 and 5 no longer decide: a third dimension carries no number, but
  it carries the apparatus; and the `three` chunk is one the layout view
  already ships (size in the 3D design, section 10).
* Both views read the ONE model object of section 5.2, so no number can
  differ between them.

## 4. The chapter: "The column as a system"

Tool id `column-system`, registry `kind: "construction"`, `status: "live"`,
origins `engine`, `page`, `reference`, `assumption`; `theory:
"sec:column-as-a-system"`.  First step of `METHOD_FAMILIES` `distillation`
(`gui/src/ui/methods/registry.ts:383-396`); the family intro's chapter count
follows.  It is built on the C674 mold as `drying-balance` realises it
(`dryingBalanceLesson.ts`: opening, steps titled by their quantity, limits,
open problems on new states with the worked solution apart from the statement;
`DryingBalanceTool.tsx`; `dryingBalanceFacts.ts`).

### 4.1 Order of the steps

1. **The system.**  The glass column, unlabelled numbers hidden: feed, two
   products, a condenser that removes heat, a reboiler that supplies it, reflux
   returned to the top, boil-up returned to the bottom.  Why reflux exists: a
   tray needs a liquid to contact the vapour; above the feed the only source of
   liquid is condensed overhead.
2. **Overall balances** (page arithmetic, checked against the engine's streams).
   `F = D + B`;  `F z_i = D x_D,i + B x_B,i`.  On the scratch run:
   50 x 0.9356 + 50 x 0.0644 = 50.00 kmol/h of benzene, the feed's 50.
3. **The condenser and the reflux drum.**  Total condenser:
   `V_1 = (R + 1) D`, `L_0 = R D`; `Q_C = V_1 (h_V,1 - h_L,D)`.  Read against
   `columnParts.streams.overhead`, `.condensate`, `.reflux` and `Q_condenser_kW`.
   The engine's sign is stated once: `Q_condenser_kW` is negative (heat leaves).
4. **The reboiler.**  `L_(N-1) = V_N + B`; boil-up ratio `V_N / B`
   (`boilupRatio`); `Q_R`.
5. **The overall energy balance.**  `F h_F + Q_R = D h_D + B h_B + |Q_C|`.
   The feed's thermal state decides how the two duties differ: with the 70 %
   vapour feed of the scratch run `Q_R` is 682 kW against a `|Q_C|` of 1319 kW.
   The page says where the engine's `Q_R` comes from (the full MESH: the
   reboiler's own envelope, `Q_reboiler_ownEnvelope_kW`, equal to the overall
   remainder; CMO: the remainder only, a closure by construction).
6. **Inside: the profiles.**  The glass column in full: colour by composition
   or by temperature, the traffic arrows, the pick.  The stage as the repeating
   element: "each tray is the flash of the next chapter".
7. **What the trays can pass.**  Flood approach and weeping from the rating
   pass, on the same figure, with the limit of section 6 stated beside it.
8. **Limits** and **Problems**.

### 4.2 The figure: what is drawn, and from which number

| drawn | engine number | origin mark |
|---|---|---|
| one tray per stage 1..N-1; the reboiler as stage N; the total condenser outside the count | `nStages`, the `stage` column | engine |
| the feed nozzle on its tray | `feedStage` / the `feed` marker; `feed_<name>_q` beside it | engine |
| liquid colour on each tray | `x_<light key>` (mode "composition") or `T` (mode "temperature") | engine |
| vapour-space colour above each tray | `y_<light key>` or the same `T` | engine |
| width of the down-arrow (liquid) and up-arrow (vapour) at each tray | `L_kmol_h`, `V_kmol_h` (S1) | engine |
| reflux and boil-up arrows, with their flows | `columnParts.streams.reflux`, `.boilup` | engine |
| condenser and reboiler, each with its duty in kW | `Q_condenser_kW`, `Q_reboiler_kW` | engine |
| distillate and bottoms, flow and composition | the outlet streams | engine |
| clear-liquid height on a tray = weir height + weir crest, mm, on a stated exaggerated scale | `weirHeight` (the case) + `h_ow_mm` (S1) | engine |
| downcomer level | `h_backup_mm` against the tray spacing | engine |
| a rim gauge per tray, 0 to 1 | `floodApproach` | engine |
| drops under a tray | ONLY where the engine's `weeps` flag is set (S1) | engine |
| bubbles, froth texture, the glass highlight, the shape of the exchangers, the pipe runs, the drum | nothing | decoration, said in the legend |

One encoding at a time: a two-position switch "composition | temperature".
One legend, with its unit: mole fraction of the light key, 0 to 1; or kelvin
from `T_top` to `T_bottom` of the current run, the two end values printed.  A
sequential, colour-blind-safe ramp; no red-to-green.  The arrow widths carry a
scale bar in kmol/h.  The liquid-height scale is printed ("heights x 4").

**Picking a tray** opens a card, every number engine-marked (`OriginMark`,
`gui/src/ui/methods/origin.tsx`): stage, T; x_i and y_i of each component;
`K_i = y_i / x_i` (page arithmetic on two engine numbers, marked `page`); L and
V leaving; the page's own balance of that stage, `V_(j+1) + L_(j-1) + F_j -
V_j - L_j`, shown with its residual; and, when rated, flood approach, pressure
drop, backup, weir crest, the weep flag.  The card of the feed tray adds q.
The condenser and reboiler are pickable the same way (their streams and duty).

Beside the figure, the same profile as two small plots (T against stage, x and
y against stage) with the picked stage marked: the drawing and the plot are
two views of one table, and the plot is what the later chapters use.

### 4.3 What the student does

Four controls, each a dictionary scalar of the case, each state one engine
run (the mechanism of `feedStage.ts:231-238`):

| control | key | range (to be fixed on the case by S2) |
|---|---|---|
| reflux ratio | `refluxRatio` | about 1.0 to 5 |
| feed stage | `feedStage` | 2 to N-1 |
| number of stages | `nStages` | 6 to 30 |
| pressure | `P` of the column and of the feed | 0.5 to 5 bar |

The distillate rate stays fixed (D = 50 kmol/h): the student sees that R and N
move the PURITY while the overall balance fixes the split.  That is the first
thing a column teaches and the reason the rate is not a control here.

**Predict first** (each prediction is asked before the run is shown; the
answer is the run, with the number):

1. *Where does the temperature change fastest?*  Where the composition does:
   mid-section, not at the ends, not at the feed (scratch run: 2.9 K per stage
   on stages 2-3, 0.6 K across the feed).  Hand-over to column control's
   temperature-sensing tray.
2. *Reflux falls from 2 to 1.2: what happens to the top?*  x_D 0.936 -> 0.812,
   T_top 356.4 -> 361.6 K, and Q_R halves (682 -> 346 kW).  Purity is bought
   with heat.
3. *Reflux rises to 4.*  x_D 0.991, Q_R 1541 kW, and the trays run at 98 % of
   flood in the 1.4 m shell: the separation improves until the column cannot
   pass the traffic.
4. *The feed moved three stages up.*  A band of trays of one colour appears: a
   pinch, stages that do nothing.  Hand-over to `feed-stage`.
5. *More stages at the same reflux.*  The ends sharpen, the duties do not move
   (they are fixed by R and D); diminishing return.  Hand-over to `mccabe` and
   `fug` (minimum reflux, minimum stages).
6. *Pressure rises.*  Every temperature rises and the colour gradient
   flattens: relative volatility falls.  Hand-over to `column-design`
   (pressure from the coolant).

### 4.4 Worked example and problems

Worked example: the base state of the case, carried through steps 2-5 with
the engine's streams, every number a live reading (so it cannot go stale), the
hand arithmetic shown line by line and the residual against the engine stated.

Problems (open, on NEW states, statement and worked solution apart; the
solution's numbers come from recorded engine runs of the same case at the
problem's state, pinned by a test, as in `dryingBalanceFacts.ts`):

1. A different feed composition and distillate rate: D, B and the bottoms
   composition from a stated x_D.  Balances only.
2. Given R and D: V_1, L_0, and Q_C from a latent heat the statement gives;
   compare with the engine and explain the difference (sensible heat, mixture).
3. A saturated-vapour feed instead of a liquid one: which duty changes, and by
   about how much?  Overall energy balance.
4. From a printed temperature profile (a table in the statement): locate the
   feed stage and the tray a temperature controller should read.
5. The same column at a stated higher reflux in a stated diameter: will it
   flood?  Scaling of the vapour velocity with (R + 1) D; checked on the run.

### 4.5 Hand-over

* To `flash-operating-line`: "pick any tray: the liquid and the vapour leaving
  it are in equilibrium.  The next chapter solves that one stage."  The picked
  tray's T, x, y are the flash chapter's opening numbers (a link carrying the
  stage's state where the flash page accepts one; otherwise the numbers quoted).
* To `mccabe`: the profile plot of x and y against stage is redrawn as y
  against x; the staircase is this column's stages.  The step 3 relation
  `V_1 = (R + 1) D` is the rectifying operating line's slope `R / (R + 1)`.
* To `ponchon-savarit`: step 5's energy balance is its difference points.

## 5. Shape of the code (for the builders)

### 5.1 Case

`tutorials/steady/distillation/column35_glass_column`: benzene + toluene,
100 kmol/h equimolar; `model fullMESH`; 15 stages, feed on 8, R = 2,
D = 50 kmol/h, 1.01325 bar; `column09`'s `constant/` (it carries the surface
tension the rating needs) and its `hydraulics {}` block with a DECLARED
`diameter` (rating: a control then moves the flood approach, not the shell).
The feed is a saturated liquid declared by pressure and vapour fraction, so
that the pressure control does not silently change q; S2 confirms the feed
grammar and fixes the diameter so the base state sits near 0.7 of flood with
no weeping tray, and records the control ranges inside which the run stays at
exit 0.  The numbers of section 2.5 are from the 70 % vapour feed and are
evidence, not the case's goldens.

### 5.2 Reading and model, pure and tested

`gui/src/case/glassColumn.ts`: `readGlassColumn(RunResult): GlassColumn | null`
(stages with T, x, y, L, V, hydraulics; top and bottom parts from
`columnParts`; duties; feed) and `glassGeometry(model, options)` returning
plain shapes (tray ellipses, liquid heights, arrow widths, colours as numbers
in [0, 1]).  The SVG component and, later, any WebGL view draw from this ONE
object.  No physics on the page: balances shown are sums of engine numbers.

### 5.3 Figure

`gui/src/ui/methods/GlassColumn.tsx`: an SVG with a `viewBox`, portrait, the
exchangers stacked above and below on narrow screens and beside the shell on
wide ones.  Up to 30 trays; above that the tray spacing compresses and the
bubbles are dropped.  Keyboard: trays are focusable, arrows move the pick.

## 6. Honesty limits (printed on the page, in Limits and in the legend)

1. **A drawn tray is an equilibrium stage**, not a real tray.  The case
   declares no efficiency, so a real column needs more trays than are drawn;
   `equilibrium-or-rate-based` is where efficiency is taught.
2. **The count.**  `nStages` counts the reboiler as the last stage and does
   not count the total condenser (the engine's own run line says so).
3. **The hydraulics is a rating AFTER the solution.**  The stage model never
   sees it: a tray drawn at 98 % of flood still separates on the page as an
   ideal stage, and one past 100 % would too.  The engine's own case header
   says it: "a column that floods separates nothing, and the stage equations
   never notice."
4. **One pressure.**  The column is solved at a single pressure; the rated
   tray pressure drop is shown and is NOT fed back into the stage temperatures.
5. **Liquid height** is the clear-liquid head the correlation gives (weir plus
   crest); a real tray carries a froth several times deeper.  Bubbles and
   froth are decoration.
6. **Weeping** is drawn only where the engine's check flags it, and the check
   exists only when the case declares the weep constant `K2`.
7. **Steady state.**  Nothing moves in time; any animation of the arrows is a
   reading aid, off by default and never a dynamic simulation.
8. **Trays only.**  Packing is not drawn in this item.  The packed models
   publish a profile along the height (`z`, `P`, `HETP`, `dP_Pa_per_m`,
   `ColumnTotalReflux.cpp:957-963`); a glass packed bed is a later item.
9. Model or decoration, as a rule of the page: anything coloured, sized or
   numbered comes from the engine; anything grey and textured is decoration.

## 7. Slices

Each slice is one general, one worktree, about 60 tool calls, Sonnet unless
said.  The four criteria of CLAUDE.md section 3 are listed per slice as what
that slice owes of them; C672 is not done until all four are whole (S5).

### S1 -- engine: publish the stage traffic and the tray heads

* `L_kmol_h`, `V_kmol_h` per stage in the profile of the full MESH
  (`ColumnPublish.cpp:225-234`) and of Wang-Henke (`ColumnWangHenke.cpp:576-591`);
  from the hydraulics pass (`ColumnHydraulicsPass.cpp:224-239`) also
  `h_ow_mm`, `u_vapour`, `u_flood` and `weeps` (0/1), zero on non-tray stages
  as the existing columns are.
* Evidence: on `column06_fullMESH`, the stage balance re-read from the
  published profile, `V_(j+1) + L_(j-1) + F_j - V_j - L_j`, closes on every
  stage to the solver's tolerance; `L_1 = R D` and `V_N =
  V_boilup_kmol_h`; on `column09`, the new columns equal the printed table.
* Reach: every column case's result gains columns.  Read `bin/integrate
  --plan` first; if goldens pin whole profiles this is a path every column
  goes through and is validated as such, alone, with the reason written.
  Report the suite with the balances it held.
* Section 3: (1) Theory Guide, the distillation chapter's "what a column run
  publishes" text gains the new columns, labelled; (2) no new block, the
  existing Theory link unchanged; (3) `docs/ai` column file and capability
  index list the new profile columns; (4) PDFs rebuilt; `make wasm-gui` after
  landing.

### S2 -- the case and the reading module

* `column35_glass_column` (section 5.1), its goldens recorded with every
  closure inside tolerance (the full MESH closes its own energy balance);
  `gui/src/case/glassColumn.ts` with tests on a recorded result of the case
  (stage count, feed marker, traffic, the page's stage balance residual, the
  parts and duties) and on a result WITHOUT hydraulics (the model degrades to
  no heights and no gauges, never to invented ones).
* The control ranges measured: a table of exit codes over the four controls,
  kept in the case header.
* Section 3: (1) Theory Guide `\label{sec:column-as-a-system}` opened with the
  balances of 4.1 steps 2-5 as implemented and their validity; (2) --; (3)
  Tutorials Guide entry and `docs/tutorials-catalogue.md` row for the case,
  `docs/ai` and capability index; (4) PDFs rebuilt.

### S3 -- the figure

* `GlassColumn.tsx` from the model object: trays, colours, legend with units,
  arrows with a scale bar, exchangers with duties, the pick card with origin
  marks, the composition/temperature switch, keyboard pick, the narrow layout.
* Evidence: vitest on the rendered SVG (one tray element per stage; the feed
  nozzle on the marked stage; the legend's end values equal the run's; a pick
  shows the stage's engine numbers; drops only on flagged trays; nothing drawn
  for hydraulics when the run has none).  `--gui` because `gui/` moved.
* A headless screenshot at phone and desktop widths, sent to Vítor the moment
  it exists, state named ("figure only, no chapter yet").
* Section 3: (1) --; (2) --; (3) `docs/ai` GUI file names the component; (4) --.

### S4 -- the chapter

* `columnSystemLesson.ts`, `columnSystemFacts.ts`, `ColumnSystemTool.tsx` on
  the mold; four live controls through `useEngineSeries`; the six predictions;
  the worked example on live readings; five problems with solutions from
  recorded runs pinned by a test; registry entry and the family's first step;
  hand-over links.  References verified (a standard separations textbook's
  chapter on the column balances, read in `~/Choupo-Literature` via
  `INDEX.md`; none invented).
* Evidence: the lesson gates (references, symbols, typed numbers, knob
  domains, scan roots, prose citations, method tools, origins), the
  chapter-order test, typecheck, `--gui`.
* Section 3: (1) the Theory Guide section completed (profiles, the rating and
  its limits); (2) the tool's Theory link opens `sec:column-as-a-system`;
  (3) Tutorials Guide and catalogue point to the chapter, EduTools guide
  entry, `docs/ai`, capability index; (4) PDFs rebuilt.

### S5 -- closing: independent reading, WASM, guides whole

* A reviewer (Fable) who has not seen this design solves the five problems on
  paper from the page alone and recomputes every number of the worked example
  (the C674 criterion), then reads the Limits against section 6.  Findings
  fixed in the slice.  `make wasm-gui`; the page run in the WASM build; all
  four section 3 criteria checked whole; BRAIN row and BACKLOG by the
  architect.

### S6 -- replaced: the 3D glass column (slices G1 to G7)

Vítor gave the word on 2026-12-12.  S6 is no longer one optional slice: it is
the product, cut into G1 (the glass lab kit), G2 (the pilot-scale case), G3
(the model: stage traffic derived from the published profile, true-scale
geometry), G4 (the column renderer), G5 (sound), G6 (interaction and the
transition between steady states), G7 (closing), with P1 (the piston on the
kit) in the C679 lane.  Files, acceptance and the four documentation items of
each: [`c672-glass-column-3d.md`](c672-glass-column-3d.md), section 11.  S1
keeps its content and loses its urgency: the traffic is derivable today
(section 3.1 there); S1 still owns the weir crest and the per-tray weep flag.

## 8. Risks

| risk | what happens | answer |
|---|---|---|
| S1 moves goldens of every column case | a wide re-record for a display need | read the plan first; if whole profiles are pinned, publish the new columns under a view the goldens do not print, or take the full sweep with its reason; decided by the reach, not by convenience |
| a control state the full MESH does not converge (low reflux, few stages) | a blank column | S2 measures the ranges; outside them the page shows the engine's refusal by name, never a stale drawing |
| the pressure control changes the feed's state | a duty moves for a reason the student was not shown | feed declared saturated at the column pressure; `feed_<name>_q` always on the feed card |
| the figure reads as hydraulics | a student believes the stage model knows about flooding | section 6 items 3-5 on the page; decoration grey; the flood gauge labelled "rating" |
| colour carries the lesson alone | lost on a projector or to a colour-blind reader | numbers on pick, end values on the legend, the profile plot beside it |
| phones | 30 trays in 600 px | portrait `viewBox`, bubbles dropped above a tray count, exchangers stacked |
| WebGL absent | the 3D view cannot start | it falls back to the SVG of S3 (3D design, section 9) |
| bundle size | the 3D view downloads `three` | the chunk the layout view already ships; proxy measurement 528 kB, 133 kB gzip (3D design, section 10); G1 reports the real build |
| "3D" expected, 2.5D delivered | HAPPENED 2026-12-12: Vítor asked for glass and was shown a drawing | the 3D design; a request for an apparatus is judged as an apparatus, not as a chart |
| no screen seen by the architect | a page that passes tests and reads badly | S3 screenshot to Vítor; S5 reviewer works from the rendered page |
