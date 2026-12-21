# C672 G7: every illustrative mark of the glass column against the design's table

Reviewer: independent general (Fable), 2026-12-20, on the EduTools branch
`claude/choupo-simulator-new-session-s494v2` merged into the worktree (merge
head 59a8a46226).  Standard: `docs/design/c672-glass-column-3d.md` section 3.2 (what
is the engine's "today", what is "page", what waits for S1, what may be
ILLUSTRATIVE and must say so in the legend), section 5 (sound) and the base
design's honesty limits (`docs/design/c672-glass-column.md` section 6).

Read: `gui/src/ui/methods/GlassColumn.tsx`, `GlassColumnTool.tsx`,
`glassColumnLesson.ts`, `glassColumn3d/*`, `gui/src/case/glassColumn.ts`
(the model), `gui/src/ui/glassLab/GlassLabView.tsx` and `soundMap.ts`, the
two fixtures, the EduTools Guide section.  The origin vocabulary
(`originKinds.ts:63`) has four kinds, engine, page, reference, assumption;
"illustrative" is a legend and caption word of this tool, no OriginMark kind,
and the registry's `origins: ["engine", "page"]` equals the marks the page
draws.

Rendered headless (Playwright, chromium with SwiftShader, vite dev server, the
3D view mounted on the two fixtures): WebGL2 starts, the scene draws in the
augmented and schematic modes, no page error.  Two label defects were SEEN
there and are rows 17 and 18.

Severity: S1 = the screen or the text states an origin that is false; S2 = an
illustrative thing is unlabelled, a page number stands unmarked where the
engine's own is in the run, or the drawing departs from the design's table;
OK = allowed and said.

Line numbers are those before the fixes of this slice.

## Table

| # | item | file:line | verdict | reason | state |
|---|---|---|---|---|---|
| 1 | Lesson step 4 and the EduTools Guide: "the weir crest ... computed by the engine ... (they set the drawn froth and downcomer liquid)" | `glassColumnLesson.ts:96-97`, `eduToolsGuide.tex:341` | S1 | Neither fixture's profile carries `h_ow_mm` (columns: T, dP_Pa, floodApproach, h_backup_mm, sigma, x, y); the 3D liquid stands at the DECLARED weir (`buildColumn.ts:273`, `lq = weir`).  Design 3.2: "crest S1 ... the card says crest not published". | FIXED: text says declared weir; the card says the crest is outside the published profile |
| 2 | Lesson step 2: "where it does not, the card shows no flow" against step 4 "(the card says page)" | `glassColumnLesson.ts:63-66` | S1 | The 3D card shows L and V from the page's balance (`sceneParams.ts:121-122`); only the SVG card shows none.  Two sentences of one chapter contradicted each other. | FIXED |
| 3 | Lesson step 3: "Augmented ... adds ... the arrows of the flows"; step 1 "Arrow widths are proportional ..." with no mode | `glassColumnLesson.ts:85-87, 51` | S1 | Arrows and labels are `kit.schematicOnly` (`buildColumn.ts:359`); augmented adds the colour band only. | FIXED |
| 4 | Schematic label `R` = reflux / D computed in the scene | `buildColumn.ts:459` | S2 | A quotient of the page shown unmarked while the run publishes the KPI `R`. | FIXED: `ColumnScene3d.refluxRatio` = KPI, test holds it |
| 5 | Schematic label `F` = D + B and the feed arrow's width from D + B; the SVG feed arrow the same, under a caption that calls arrow widths the engine's | `buildColumn.ts:452, 462`; `case/glassColumn.ts:167, 563`; `GlassColumn.tsx:226` | S2 | A sum of the page shown as a flow while the run publishes the feed stream. | FIXED: `feedFlow()` reads the one feed stream; where there is none the label says "= D + B (page)" and the SVG caption says so |
| 6 | Schematic labels D, B, F with one decimal (pilot: "0.6 kmol/h", the SVG "0.617") | `buildColumn.ts:460-462` | S2 | One quantity, two renderings; a smaller pilot would read 0.0. | FIXED: one `flowText` (moved to the model module) for the SVG, the labels and the card |
| 7 | Legend on the canvas: "Grey in the picture: froth, bubble size and motion are illustrative." | `GlassColumn3D.tsx:55` | S2 | Section 3.2 lists more that is drawn with no number: froth HEIGHT, film, ripples, the coil, stream thickness, flask level, glassware; section 5 asks for "synthesised sound" in the legend (it was a tooltip only, `GlassLabView.tsx:119`). | FIXED: the full list and what is the engine's stand under the picture |
| 8 | Froth: trigger `floodApproach` (engine), height illustrative | `buildColumn.ts:304-306`, `case/glassColumn.ts:358` | S2 | Allowed; but the reader could not read the trigger: the 3D card had no flood approach, pressure drop or backup (the lesson said it lists them). | FIXED: three engine rows on the card, a note "Froth height: illustrative" |
| 9 | Froth height law | `buildColumn.ts:306` | S2 | Design: "rises linearly and touches the plate above at 1.0".  Code: `top = lq + fh * free * 0.5`: at flood the froth fills HALF the free spacing; a flooded plate is not drawn flooded. | LEFT (a change of the picture; needs the architect's eye on a render at flood) |
| 10 | Flooded plate: red band, froth at its ceiling, sound lowered | `buildColumn.ts:279, 305`, `soundMap.ts:26` | S2 | Design 3.2 asks a banner ("the stage model does not know") and "shape and a hatched band, not colour alone"; none was on screen. | FIXED in part: a flood note names the plates and says x, y, T are still those of an ideal stage; the hatch is LEFT |
| 11 | Drawing scale: the industrial column (1.35 m bore, 0.50 m spacing) drawn as 0.18 m glass | `sceneParams.ts:8-14, 49-51` | S2 | Said in Limits only; on screen the picture read as the case's size. | FIXED: a line above the picture whenever the declared bore differs from the drawn one |
| 12 | Card rows carry `origin` but the view dropped it | `GlassColumn3D.tsx:82` | S2 | "(engine)" / "(page)" computed and not shown; only a note for L, V. | FIXED: every row shows its origin |
| 13 | SVG caption: "the liquid layer on a tray is drawn at a constant depth" said always | `GlassColumn.tsx:256-257` | S2 | False once the profile carries the crest (`liquidIsEngine`, `case/glassColumn.ts:545`); the downcomer level (engine) and the reboiler's drawn level (decoration) unnamed. | FIXED |
| 14 | Bubble count and speed from V_j / V_max | `case/glassColumn.ts:419`, `buildColumn.ts:295` | OK | Design names u_j; V_j / V_max is a ratio of page numbers, said so in the lesson ("relative to the largest") and now in the list under the picture.  `vapourVelocity_ms` is computed and shown nowhere. | note |
| 15 | Downcomer level from `h_backup_mm` as a fraction of the declared spacing | `buildColumn.ts:287`, `case/glassColumn.ts:424` | OK | Engine, true fraction; the card now shows the mm. | |
| 16 | Plate colour (x), reflux line colour (y of stage 1), flask colour (x of stage N), heater display `Q_R`, labels Q_C, Q_R, T_top, T_bot, stage T and x | `buildColumn.ts:184, 277-279, 318, 336, 455-458` | OK | Engine numbers of the state, tweened only between runs. | |
| 17 | Overlay on the canvas hid schematic labels | `GlassColumn3D.tsx:77-88` | S2 | SEEN on the render at 900 px: the legend with a card covered the F label and part of Q_C. | FIXED: the overlay keeps the ramp only; card and list under the picture |
| 18 | Q_C label cut by the top of the frame in the whole-column view | `buildColumn.ts:435` | S2 | SEEN on the render (pilot and industrial). | FIXED: label beside the condenser |
| 19 | Film thickness over the weir, reflux and distillate stream thickness "(ILLUSTRATIVE scale)" | `buildColumn.ts:290-291, 330-332` | OK | Allowed (3.2 last row); now in the list on screen. | |
| 20 | Flask boiling from boil-up / V_max; flask level fixed | `buildColumn.ts:316-326` | OK | Bubble rate follows an engine flow; the level is drawn, now listed. | |
| 21 | Condensate film on the coil driven by Q_C (3.2 row 10) | -- | S2 | The row of the design is not drawn: the coil is static glass. | LEFT (listed as illustrative on screen) |
| 22 | Weeping: "the readout shows the count" (`weepingStages`) | `case/glassColumn.ts:367` | S2 | No drops (right, S1 not landed) and no count anywhere in the 3D view. | LEFT |
| 23 | Sound: boil level Q_R / 1000 kW, drip reflux / 100 kmol/h | `soundMap.ts:15-17, 31-39` | S2 | On the pilot (16.5 kW, 1.23 kmol/h) both voices sit at 1.6 % and 1.2 % of full level: the lesson's "boiling follows the reboiler duty" holds and cannot be heard on the case shown first. | LEFT (a reference per case is a design choice; only Vítor can listen) |
| 24 | Standing banner "Animation of a steady state ..." | `GlassColumn3D.tsx:20` | OK | Design 6. | |
| 25 | Transition banner "moving between two steady states (interpolated, not simulated)"; knobs R, feed stage, stages | `GlassColumnTool.tsx` | S2 | Slice G6 wired the case selector only: no knob re-runs the engine, so no transition and no banner exist.  Not an illustrative mark; recorded because the design's acceptance names it. | LEFT |
| 26 | SVG: bubbles, highlight, exchanger shapes "decoration"; flood gauge, weep drops only on the engine's flag | `GlassColumn.tsx:113, 199-206, 254-258` | OK | Said in the caption; tests hold it. | |
| 27 | Stage labels of the 15-stage schematic | `buildColumn.ts:431-433` | S2 | Readable on the pilot; small and pale on the industrial column at 900 px (seen on the render). | LEFT |
| 28 | Opening number and run line: OriginMark engine / engine+page on a live run | `GlassColumnTool.tsx:123, 139` | OK | Numbers are the model's KPIs of the selected case; never a mix of two cases. | |

## Counts

S1: 3 (all fixed).  S2: 17 (10 fixed, 1 fixed in part, 6 left: rows 9, 21,
22, 23, 25, 27, and the hatch of row 10).  OK: 8.

## What is left, by owner

* Picture (architect's eye first): froth to the plate above at flood approach
  1 (row 9); a hatch on a flooded plate (row 10); larger stage labels on a tall
  column (row 27); a condensate film that follows Q_C (row 21).
* Wiring: the count `weepingStages` beside the picture (row 22); a sound
  reference per case (row 23); the knobs and the transition banner of G6
  (row 25).
* G7's other acceptance items were not part of this reading: `docs/ai` and
  the capability index for the kit, `make wasm-gui`, PDFs.

## Gates

`npx tsc --noEmit -p .` clean; vitest `glassColumn`, `glassColumn3d`,
`glassColumnTool`, `glassLab`, `methodMounting`, `lessonDocument`,
`methodOrigins`, `noReaderAddress`, `conceptLinks`: 147 passed;
`check_lesson_notation`, `check_lesson_absence_claims`,
`check_lesson_typed_numbers`, `check_lesson_symbols`,
`check_lesson_prose_citations`, `check_source_headers`,
`check_origin_vocabulary`, `check_lesson_knob_domains`: OK.

## Rows 9 and 21 closed on renders (architect's general, 2026-12-20, later slice)

The two rows left "for the architect's eye" were changed and then LOOKED AT: Playwright chromium (SwiftShader),
vite dev server, a scratch page mounting `GlassColumn3D` on the two fixtures and on the knob fixture
`gui/tests/fixtures/c672_column36_knobs_R4_N14_f7.json` (trays 7 to 13 at a flood approach of 1.043 to 1.109),
frozen time 3.2 s, 760 x 600.  The scratch page was deleted.

| # | what changed | where |
|---|---|---|
| 9 | Froth law is the design's: `frothLaw(a)` gives `fill = clamp(a, 0, 1)` of the free height (liquid level to the underside of the plate above), so the froth touches the plate above at 1; above 1 a share `0.35 * clamp((a - 1) / 0.25, 0, 1)` of the froth cells rises as drops through the plate above.  Both constants are declared drawing choices.  The state carries the engine's approach unclamped (`K.approach`). | `sceneParams.ts` (`FROTH_LAW`, `frothLaw`, `frothTop`), `buildColumn.ts` |
| 21 | Condensate film on the coil: a liquid sleeve round the coil, beads running down it, drops falling into the dividing funnel, in the colour of the reflux (y of stage 1).  `condensateFilm(Q_C, ref)`: `u = |Q_C| / ref` clamped; thickness 0.6 to 2.4 mm, up to 44 beads, speed, all linear in u.  `ref` is the case's reference duty already used by the sound (twice the default run's reboiler duty). | `sceneParams.ts` (`FILM`, `condensateFilm`), `buildColumn.ts`, `GlassColumn3D.tsx` |

What the first renders showed, and what was fixed because of them:

* The froth cells alone (glassy spheres, some tens a plate) did not read as a froth that fills the spacing, and
  vanished in the whole-column view.  Added a froth BODY: three stacked pale hazes (the froth height, 0.62 and 0.3
  of it), denser at the liquid; cells grow with the fill.  Illustrative, as the cells.
* The flood hatch of G6 was a striped disc on the deck: edge-on and unreadable from the side.  It is now a band of
  diagonal stripes round the glass over the flooded spacing, front faces only (both faces crossed into a grid
  that hid the froth).
* The schematic had no mark of flooding and its labels came out pale grey (mip-mapped 56 px glyphs).  Labels are
  now stroked, unmipped, not tone-mapped; a flooded plate carries red diagonal strokes over its spacing and the
  word "flooded" in its label (shape and text, not colour alone).

Stills (`docs/reviews/c672-stills/`), one judgement each:

* `01-pilot-augmented-upper.png`: pilot, augmented, head and top plates.  Froth bodies stand at about 0.6 of the
  spacing (approach 0.59 to 0.60), clear gap under each plate; the orange film on the coil is visible at this
  distance.  The haze has a flat top: reads as a body, not as foam texture.
* `02-pilot-head-condensate-film.png`: pilot, head view.  The sleeve and its beads read as liquid on the coil
  (u = 0.49); the falling drops at the funnel are too small to see here.
* `03-industrial-schematic.png`: industrial, schematic.  All 15 stage labels, Q_C, Q_R, R, D, B, F legible and
  dark at 760 px; no overlap.
* `04-flooded-augmented-whole.png`: knob fixture, augmented, whole column.  Trays 7 to 13 read as a red-striped
  section, trays 1 to 6 do not; at this size the froth itself is too small to judge.
* `05-flooded-plate8-froth-hatch.png`: knob fixture, plate 8 close.  Froth fills the spacing to the plate above,
  drops carried over from plate 9 show under the deck, the stripes leave the froth visible.
* `06-flooded-schematic.png`: knob fixture, schematic.  "flooded" on labels 7 to 13 and red strokes over those
  spacings; labels legible.

Still weak after this slice: the industrial whole-column view in augmented mode is a thin column on a large wall
(froth and film cannot be read there, only the colour bands and the hatch); the haze has a hard flat top; in
real-glass mode a flooded plate carries no hatch (froth only, by design of that mode); the renders are SwiftShader
at one frozen instant, the motion of the beads and of the carried drops was not seen; no screen in a real browser.
