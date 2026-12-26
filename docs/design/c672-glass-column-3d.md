# C672 -- the glass column in 3D: a laboratory glass column, moving, coloured and audible

Design, 2026-12-12.  Order (Vítor, 2026-12-12, after seeing the 2.5D SVG
figure): "Na coluna eu disse de vidro!  Porque é que os meus alunos não têm
direito a ver uma coluna foto-realista dinâmica aumentada com cores e som como
se estivessem no laboratório?!"  The same day: "O pistão também pode ser de
vidro aumentado foto-realista!"

This record replaces section 3's decision and slice S6 of
[`c672-glass-column.md`](c672-glass-column.md) (the base design: what the
engine publishes, the chapter, the SVG figure).  The WebGL view is no longer
optional: it is the product.  The SVG stays (section 9).

Every engine fact was read in the tree or measured on 2026-12-12; what was not
measured says NOT MEASURED.  The spike of section 10 was rendered and looked at.

## 0. Decisions in short

| question | decision |
|---|---|
| apparatus | a **pilot glass sieve-plate column of a teaching laboratory**: 0.18 m bore, 0.30 m plate spacing, 9 plates with segmental downcomers, a spherical glass reboiler with an electric heater, a glass coil condenser and a reflux divider.  NOT an Oldershaw column: the engine's tray rating gives a meaningless verdict at that size (measured, section 1). |
| case | NEW `tutorials/steady/distillation/column36_glass_pilot`: `column35` scaled to 1.2346 kmol/h of feed, 10 stages, feed on 5, rated at 0.18 m.  `column35_glass_column` stays the industrial rating case of the SVG. |
| scale of the drawing | TRUE SCALE.  Weir 25 mm, crest 3 to 5 mm, downcomer backup 86 to 92 mm in a 300 mm spacing are visible without the SVG's "heights x 4". |
| glass | one transmissive layer per line of sight (three.js r170 renders only opaque objects into the transmission buffer, measured in the spike): the LIQUID is `MeshPhysicalMaterial` with `transmission`; the shell is a reflective, alpha-blended glass skin; bubbles and froth are opaque instances. |
| colour | toggle "Real glass" (colourless liquids, as benzene and toluene are) / "Augmented" (composition or temperature); an unlit legend band on each plate rim carries the exact legend colour. |
| sound | Web Audio API, synthesised, no files; off until one click; rate and loudness from engine numbers, timbre declared illustrative. |
| stage traffic | drawn TODAY: `L_j`, `V_j` follow exactly from the published `x`, `y`, `D`, `B` by the envelope balance (measured: boil-up reproduced to six figures, section 3.1).  S1 is no longer a blocker for motion; it still owns the weir crest and the per-tray weep flag. |
| honesty | a banner on the canvas: "Steady state.  The engine solved one operating point; the motion shows its flows, not a start-up." |
| shared code | ONE module, the **glass lab kit** `gui/src/ui/glassLab/` (section 7); the column is its first consumer, the adiabatic piston of C679 its second (section 8). |
| fallback | no WebGL2, a software rasteriser, or a failed mount: the existing SVG `GlassColumn.tsx`. |

## 1. The apparatus, and why not an Oldershaw column

"As if in the laboratory" has two honest readings: the bench Oldershaw column
(28 to 50 mm bore, plates about 25 to 30 mm apart, holes about 1 mm) and the
pilot glass plate column of a unit-operations laboratory (150 to 300 mm bore,
plates 150 to 300 mm apart, a spherical glass reboiler).  Both were RUN on the
primary binary, as scratch copies of `column35_glass_column` with only the
flows and the `hydraulics {}` geometry changed:

| scratch case | feed, kmol/h | D, m | spacing, m | weir, mm | holes, mm | exit | what the rating says |
|---|---|---|---|---|---|---|---|
| Oldershaw-like | 0.024 | 0.05 | 0.030 | 3 | 1 | 0 | EVERY tray flagged both "downcomer FLOODS" and "WEEPS" at 48 % of flood; backup 23.2 to 24.5 mm against a limit of 16.5 mm |
| pilot, 15 stages | 1.2346 | 0.15 | 0.30 | 25 | 5 | 0 | 85 to 97 % of flood, crest 3.3 to 5.4 mm, none weeps, Q_R 16.40 kW |
| **pilot, 10 stages, feed on 5** | 1.2346 | **0.18** | 0.30 | 25 | 5 | 0 | 59.1 to 66.8 % of flood, backup 85.8 to 91.6 mm of 162.5, crest 2.9 to 4.8 mm, dP 457 to 473 Pa per tray, u_v 0.66 to 0.67 m/s, F_LV 0.038 to 0.083, none weeps |

The Oldershaw verdict is not physics.  The engine does not refuse (no range
check on `traySpacing`, read at `TrayHydraulics.cpp:188`), but its residual
head `h_r = 12.5e3 / rho_L` (`TrayHydraulics.H:77`), about 15 mm, alone nearly
equals the backup limit `0.5 (spacing + weir)` = 16.5 mm
(`TrayHydraulics.cpp:436`), and the flooding fit is an algebraic form of Fair's
chart (`TrayHydraulics.H:59-64`, `TrayHydraulics.cpp:53-57`), whose curves are
drawn for plate spacings of 150 to 900 mm and holes up to about 6.5 mm (as the
chart is reproduced in the standard design texts; NOT re-read in this session,
`~/Choupo-Literature` is not in the cloud container: slice G2 verifies the page
before the range is printed anywhere).  A 30 mm spacing is a factor of five
outside.  An Oldershaw drawing could therefore show its plates and its
profile, but every hydraulic quantity (level, weeping, flooding) would be
invented.

The pilot column sits inside the range: spacing 300 mm, 5 mm holes at 10 % of
the active area (the open-area correction is not triggered,
`TrayHydraulics.cpp:168-175`), weir 25 mm = 8 % of the spacing, `F_LV` above
the 0.03 below which the fit is announced as unreliable
(`TrayHydraulics.cpp:355, 717`).  So the choice is the pilot column, and the
page says what it is: "a pilot glass plate column, 0.18 m bore; the plates are
the engine's equilibrium stages".

Base state of the new case (measured, third row): x_D 0.9397, T 356.22 to
381.01 K, Q_R 16.49 kW, boil-up 1.715 kmol/h.  One declared limit goes to the
page's Limits: a weir crest of 3 to 5 mm is small for even liquid distribution
on a real plate; the correlation has no lower bound in the engine.

What the stage model calls things and what is drawn:

| engine (`columnParts`, base design 2.4) | drawn |
|---|---|
| `shell`, stages 1..N-1 | glass sections with flanges, one sieve plate per stage, segmental downcomers alternating sides |
| stage N, `reboiler`, `Q_reboiler_kW` | a spherical glass vessel on a heater, the duty printed on the heater's display |
| `condenser` (total), `Q_condenser_kW` | a glass coil condenser, cooling water in the coil (decoration: the engine prices no coolant) |
| `refluxDrum`, `reflux`, `condensate` | a reflux divider below the condenser; the drum is the divider's small hold-up |
| `distillate`, `bottoms`, feed | glass lines with PTFE valves to three receivers; the feed enters above plate `feedStage` |

At this scale the reflux, R D = 1.2346 kmol/h, is about 0.12 m3/h, some 30 mL/s
(page arithmetic with a liquid density near 810 kg/m3): a STREAM, not a drip.
The page draws a stream whose thickness follows the flow; drops are kept for
weeping.

## 2. Photorealism in three.js r170

Stated plainly: this is physically based real-time rendering, not a path
tracer.  No caustics, no light bent twice.  What the spike reached and what it
did not is in section 10.

**Renderer.**  `THREE.WebGLRenderer({ antialias: true, powerPreference:
"high-performance" })`, `outputColorSpace = SRGBColorSpace`, `toneMapping =
THREE.NeutralToneMapping` (present in r170), exposure 1.0.  The layout view
uses `ACESFilmicToneMapping` (`layoutRenderer.ts:328`); the glass lab does not,
because ACES shifts the hue of saturated colours and here a colour stands for
a number.  `AgXToneMapping` is the fallback if the neutral curve reads flat on
Vítor's screen (one line, decided on the G1 screenshot).

**Light.**  `RoomEnvironment` (addon `three/examples/jsm/environments/
RoomEnvironment.js`) through `PMREMGenerator.fromScene(room, 0.04)` into
`scene.environment`, exactly as `layoutRenderer.ts:397-398`.  No HDR or image
file: licence and offline.  One `DirectionalLight` with `PCFSoftShadowMap`
(1024 x 1024) on the "high" tier, for the apparatus's shadow on the bench.

**Backdrop.**  Glass is only visible by what it bends and reflects.  A modelled
laboratory corner, all opaque geometry and procedural `CanvasTexture`s: bench,
tiled back wall, a steel frame with clamps behind the column.

**The one-layer rule (measured).**  `WebGLRenderer.renderTransmissionPass`
(`node_modules/three/src/renderers/WebGLRenderer.js`) fills the transmission
buffer with the OPAQUE list only (plus back faces of double-sided transmissive
meshes).  The spike's first picture confirmed it: liquid, froth and bubbles
inside a transmissive shell were simply absent.  Hence:

| part | material | key parameters |
|---|---|---|
| shell, flanges, flask, condenser jacket | `MeshPhysicalMaterial`, alpha-blended SKIN, never transmissive | `transparent`, `opacity` 0.12 to 0.18, `ior` 1.47 (borosilicate), `roughness` 0.02, `clearcoat` 1, `envMapIntensity` 1.8, `depthWrite false`, `renderOrder` last; inner and outer wall as two surfaces 5 mm apart, ground-glass flange faces `roughness` 0.5 |
| plates, weirs, aprons | same skin, `opacity` 0.35, `roughness` 0.12 | holes: one `InstancedMesh` of `CircleGeometry` |
| liquid on a plate, in downcomers, flask, receivers | `MeshPhysicalMaterial` with `transmission` 1 | `ior` 1.50 (benzene and toluene are both near 1.50 at 20 C: handbook value, G1 cites it), `thickness` = the real depth, `attenuationColor` / `attenuationDistance` 0.07 m augmented, colourless and 2 m in "real glass" |
| bubbles, froth cells, drops | opaque `MeshStandardMaterial`, `roughness` 0.08, `envMapIntensity` 2.2, in ONE `InstancedMesh` each | `IcosahedronGeometry(1, 1)`, 80 triangles; radius 1 to 2.5 mm (the spike's 2 to 5 mm read as popcorn) |
| steel, PTFE, heater | `MeshStandardMaterial` | opaque: they appear, refracted, through the liquid |

r170 has no `transmissionResolutionScale` (the target is set to the full
viewport in the function above), so the cost of transmission is managed by
pixel ratio alone.  No `EffectComposer` in the first version.

**Budget.**

| tier | pixel ratio | bubble + froth instances | triangles | shadows | liquid |
|---|---|---|---|---|---|
| high (laptop, discrete or recent integrated GPU) | min(dpr, 2) | 2500 | <= 250 000 | yes | transmission |
| medium (older laptop, tablet) | min(dpr, 1.5) | 1200 | <= 150 000 | no | transmission |
| low (phone) | 1 | 600 | <= 80 000 | no | tinted skin (no transmission pass) |

Draw calls <= 70 for nine plates (the spike: 58 for two plates built naively).
The tier starts from the viewport width and steps DOWN when the median of 60
frames exceeds 28 ms; below "low" at more than 50 ms the view offers the SVG.
Frame time on real hardware is NOT MEASURED (the container has no GPU; section
10 gives the software-rasteriser numbers): G1 puts a frame-time readout behind
a debug flag and the first screenshot sent to Vítor carries his laptop's number.
The animation loop stops when the tab is hidden and when nothing moves.

## 3. Dynamics: every motion and its engine number

### 3.1 The stage traffic is derivable today (measured)

The base design waits on S1 for `L_j`, `V_j`.  It need not.  For a column with
one feed and two products, the balance on the envelope from the top down to
the cut between stages j and j+1 gives, for any component i (x_D from the
`condensate` stream of `columnParts`, x_B = x of stage N):

    above the feed:   L_j = D (x_D - y_(j+1)) / (y_(j+1) - x_j),   V_(j+1) = L_j + D
    feed and below:   V_(j+1) = B (x_j - x_B) / (y_(j+1) - x_j),   L_j = V_(j+1) + B

These are identities of the engine's converged solution, not a
constant-molar-overflow estimate.  Checked on the fixture
`gui/tests/fixtures/c672_column35_glass_column.json` (benzene): V_15 = 137.954
kmol/h against the KPI `V_boilup_kmol_h` 137.95414805; L_14 = 187.954 against
the `sumpLiquid` stream, 0.0522094856 kmol/s = 187.954 kmol/h; L falls from
99.31 to 92.53 kmol/h down the rectifying section (CMO would draw it flat at
100).  Rules: the origin mark is `page` ("balance on the engine's x, y, D, B")
until S1 publishes `L_kmol_h`, `V_kmol_h`, then the engine's columns replace
it and a test holds the two equal; the component with the largest
`|y_(j+1) - x_j|` is used; below 1e-3 (a pinch) the stage has NO traffic and
draws none; several feeds or a side draw: no derivation, wait for S1.
`glassColumn.ts:109, 132` already carries `hasTraffic`; the SVG's arrows gain
their widths from the same function.

### 3.2 The table

"today" = in the result JSON now; "page" = arithmetic on engine numbers,
marked so; "S1" = waits on the engine slice; ILLUSTRATIVE = not a number of the
engine, said in the legend.

| visual | driven by | source | state |
|---|---|---|---|
| bubbling intensity on plate j (bubble count and speed) | superficial vapour velocity `u_j = V_j R T_j / (P A_net)` | V_j of 3.1, `T`, `P`, `diameter`, declared downcomer fraction; the case's vapour is an ideal gas | page today (0.66 m/s reproduced by hand against the log's `u_v`); S1 publishes `u_vapour` (`TrayHydraulics.H:183-197`) |
| clear liquid depth on a plate | weir height + weir crest | `weirHeight` (the case), `h_ow_mm` | weir today; crest S1.  Until then the liquid stands at the weir and the card says "crest not published" |
| froth height above the liquid | `floodApproach` of the plate | `ColumnHydraulicsPass.cpp:224, 235` | the TRIGGER is the engine's, today; the height is ILLUSTRATIVE (the engine computes no froth height): it rises linearly and touches the plate above at 1.0 |
| downcomer level | `h_backup_mm`, true scale | `ColumnHydraulicsPass.cpp:226, 237` | today |
| liquid falling in a downcomer (film thickness, speed of the ripples) | L_j | 3.1 | page today |
| flooding: froth fills the spacing, liquid carried up, the plate's rim turns to the alarm colour | `floodApproach >= 1`, or the plate listed by `downcomerFloodStages` | `ColumnHydraulicsPass.cpp:72-107` | today; the picture of a flooded column is ILLUSTRATIVE and the banner adds "the stage model does not know: its x, y are still those of an ideal stage" (base design 6.3) |
| weeping drops under a plate | the plate's `weeps` flag | `TrayHydraulics.H:183-197` | S1.  Today only the count `weepingStages` is published: no drops are drawn, the readout shows the count |
| reflux stream from the divider | `reflux.F` | `columnParts`, `ColumnPublish.cpp:718` | today |
| distillate and bottoms running to the receivers | `D`, `B` | `ColumnPublish.cpp:475-488` | today |
| condensate film on the coil | `-Q_condenser_kW`, `condensate.F` | `ColumnPublish.cpp:692` | today; the film's look is ILLUSTRATIVE |
| boiling in the flask (bubble rate, surface agitation) | `Q_reboiler_kW`, `boilup.F` | `ColumnPublish.cpp:693, 722` | today |
| heater display, thermometers at top and bottom | `Q_reboiler_kW`, `T_top`, `T_bottom` | KPIs | today |
| liquid and vapour colour | `x_<light key>`, `y_<light key>` or `T` per stage | `ColumnPublish.cpp:228-231` | today |
| bubble size, froth texture, ripples, the lab, cooling water | nothing | -- | ILLUSTRATIVE, grey in the legend |

Time runs at 1x (a bubble crosses 30 mm of liquid in about 0.1 s) with a pause
and a 1/4x control; the instance counts are capped by the tier, so intensity
is shown by rate up to the cap and by speed and loudness beyond it.

## 4. Augmented colours

* Toggle **Real glass | Augmented**.  Real: every liquid colourless, the
  vapour invisible, as in the laboratory; the lesson of the toggle is that the
  eye sees a column boiling and nothing of the separation.
* Augmented, one encoding at a time, **composition | temperature** (the base
  design's rule, 4.2): the liquid's `attenuationColor`, a faint additive haze
  in the vapour space (`y` or `T`), and an UNLIT band on each plate's rim
  (`MeshBasicMaterial`, `toneMapped = false`) with exactly the legend colour.
  The band is the reading; the liquid's body colour depends on the light path
  and is not.
* Ramp: one sequential, colour-blind-safe ramp from the kit's `colourRamp.ts`,
  shared with the SVG through `rampPosition` (`glassColumn.ts:296`) so the two
  views show one colour for one number; no red-green; the legend is an HTML
  overlay with unit and end values (mole fraction 0 to 1; kelvin from `T_top`
  to `T_bottom`).  Flooding uses shape (froth) and a hatched band, not colour
  alone.

## 5. Sound (Web Audio API, synthesised)

No sound until the student presses "Sound" (browser autoplay policy): that
click creates the `AudioContext` and calls `resume()`.  The button shows the
state; a second click mutes.  Rate and loudness follow engine numbers; timbre
is declared ILLUSTRATIVE in the legend ("synthesised sound").

    noise  = AudioBufferSourceNode (2 s of white noise, loop)        one, shared
    master = GainNode(0.5) -> DynamicsCompressorNode -> destination

    bubbling bed, one per audible plate (the picked plate, else the three nearest the camera):
        noise -> BiquadFilterNode(bandpass, 500-900 Hz, Q 1.2) -> GainNode g_bed -> master
        g_bed = clamp(u_j / u_flood,j)^2 x 1/(1 + d^2)        d = camera distance, m
    bubble blips (voice pool of 12, Poisson, rate = min(40/s, k V_j)):
        OscillatorNode(sine, f0 -> 1.4 f0 in 40 ms) -> GainNode(envelope 3 ms up, 50 ms down) -> master
        f0 = 3.26 / r  Hz with r in m (Minnaert's bubble resonance)  => 1.3 kHz at r = 2.5 mm
    boiling in the flask:
        noise -> BiquadFilterNode(lowpass, 250 Hz) -> GainNode g_boil -> master
        OscillatorNode(0.7 Hz) -> GainNode(0.3 g_boil) -> g_boil.gain          (the roll of the boil)
        g_boil = Q_reboiler_kW / Q_ref ;  blips at 200-500 Hz, rate from boilup.F
    reflux and downcomer trickle:
        noise -> BiquadFilterNode(highpass, 2 kHz) -> BiquadFilterNode(bandpass, 4 kHz, Q 3) -> GainNode g_tr -> master
        g_tr from reflux.F
    weeping drop (S1, flagged plates only):  sine 1.8 -> 0.9 kHz, 40 ms
    flooding (floodApproach >= 1):  g_bed to its ceiling, band centre down to 300 Hz

`u_flood,j = u_j / floodApproach_j` (page arithmetic).  The mappings are pure
functions in `soundMap.ts` and are what the tests hold; the node graph is
tested against a stub `AudioContext`.

## 6. Interaction

* Orbit, zoom, pan: `OrbitControls`, limits so the camera stays in the room;
  two preset views (whole apparatus; one plate).
* Pick: `Raycaster` on the plates, the flask, the condenser.  The card is the
  base design's (4.2): T, x, y, K, the traffic and its origin, the rating; it
  is an HTML overlay, keyboard reachable (the plate list is also a focusable
  list beside the canvas, arrows move the pick).
* Knobs: R, feed stage, number of stages (and pressure, as the base design),
  each a live WASM run through `useEngineSeries` (`engineSeries.ts:109`) with
  the dictionary overrides of `feedStage.ts:231-238`.  WASM time of the case:
  NOT MEASURED (0.03 s native, base design 0).
* Transition: when a run returns, every visual parameter is interpolated from
  the old state to the new in 1.2 s; a change of `nStages` rebuilds the plates
  with a cut.  While it runs the banner reads "moving between two steady
  states (interpolated, not simulated)".
* The standing banner: "Steady state: the engine solved one operating point.
  The motion shows its flows; it is not a start-up or a response."

## 7. The glass lab kit (`gui/src/ui/glassLab/`)

One module for every "augmented glass" apparatus.  It knows nothing of columns
or pistons.

A consumer passes in:

* `build(kit) -> { update(state, dt), dispose() }`: a function that creates
  its meshes with the kit's materials and registers pickable objects;
* `state`: a plain numeric record derived from an engine run by the
  consumer's own pure model (`glassColumn.ts`, `pistonModel.ts`); the kit
  interpolates between two states and never invents one;
* `fallback`: the React node shown without WebGL (the SVG);
* `legend`, `banner`: React nodes; `onPick(id)`.

It gets back, as the `kit` argument and the `GlassLabView` props:

| piece | file | content |
|---|---|---|
| lazy modules | `modules.ts` | `import("three")`, `OrbitControls`, `RoomEnvironment` in one promise (the pattern of `PlantLayout3D.tsx:96-108`) |
| mount | `mountGlassLab.ts` | renderer, tone mapping, environment, backdrop, camera, controls, the frame loop with `onFrame`, visibility pause, `snapshot()` to PNG, `dispose()` |
| materials | `materials.ts` | `glassSkin()`, `groundGlass()`, `liquid({ tint, real })`, `bubble()`, `steel()`, `ptfe()`, `legendBand(colour)`; the one-layer rule is enforced here: only `liquid` is transmissive |
| quality | `quality.ts` | the tiers of section 2, the step-down rule (pure) |
| colour | `colourRamp.ts` | the shared ramp; `setAugmented(on)` |
| motion | `tween.ts` | interpolation of numeric records (pure); honours reduced motion |
| instances | `instances.ts` | one pool each for bubbles, froth cells, drops |
| sound | `labSound.ts`, `soundMap.ts` | `enable()`, `mute()`, voices `bed`, `blip`, `boil`, `trickle`, `drop`, `thud`, `hiss`, each with `set({ rate, level, pitch })` |
| view | `GlassLabView.tsx` | the canvas, the toolbar (Real glass / Augmented, Sound, Pause, snapshot), the WebGL2 probe and fallback, `useReducedMotion` (as `PlotsWorkspace.tsx:58`) |

## 8. Second consumer: the adiabatic piston (C679 L1), a sketch

Built today as SVG (`gui/src/ui/methods/experiments/PistonBench.tsx`,
`pistonModel.ts`, `usePistonRun.ts`; case `props/thermo/piston01_adiabatic_n2`).
On the kit, with no engine change:

| visual | `PistonResult` field (`pistonModel.ts:86`) | state |
|---|---|---|
| a vertical glass cylinder, an insulating jacket drawn as a clear sleeve, a steel piston with a platform | -- | apparatus |
| piston height after each step | `path[k].v` x the drawn amount / bore area | engine x a declared scale (for instance 0.01 mol in a 40 mm bore: 198 mm at the start state) |
| weights on the platform: all at once, or in 2, 4, 8 lots, one by one | `spec.steps`, the step pressures `stepPressures()` (`pistonModel.ts:109`) | engine; each lot's mass `dP A / g` is page arithmetic, printed (about 115 kg in all for 1 to 10 bar on that bore: said, not hidden) |
| "reversible": fine sand poured on the platform | `reversible` | the end state is the engine's; the sand is ILLUSTRATIVE |
| gas tint by temperature, toggle colourless | `path[k].T` | engine; nitrogen is colourless and "real glass" shows that |
| pressure gauge needle, thermometer column | `path[k].P`, `path[k].T` | engine |
| counters: work received, entropy generated | `work`, `workReversible`, `Sgen` | engine |
| sound: the thud of each lot, a hiss on expansion | level from the step's pressure rise | synthesised (`thud`: sine 90 to 45 Hz, 120 ms, plus a 30 ms noise burst through a 800 Hz lowpass) |

Honesty: the engine gives the equilibrium state after each step, nothing
between.  The piston moves by interpolation and does NOT bounce: an
oscillation would be invented dynamics.  The banner says "each rest position
is an engine state; the motion between them is drawn".  Free expansion
(`volumeRatio`) removes a pin instead of adding weights.  The piston is one
slice (P1) after G1 and G5, owned by the C679 lane.

## 9. Fallbacks, and why the SVG stays

* **No WebGL2** (r170 has no WebGL1 path), a thrown renderer, or a lost
  context that does not return: `GlassLabView` shows the consumer's fallback,
  the SVG, with one line: "3D view unavailable on this device; this is the
  same run as a drawing."  The wording follows `PlantLayout3D.tsx:219`.
* **Too slow** (more than 50 ms a frame on the low tier, as a software
  rasteriser gives): the same switch, offered, not forced.
* **Reduced motion** (`prefers-reduced-motion`): one still frame, rendered on
  demand when the camera or the pick moves; transitions cut; sound is
  unaffected because it is opt-in.
* **The SVG stays** for what it does better: a vector figure for Vítor's
  slides, a phone on a weak connection, a machine without WebGL, a page that
  vitest can test without a browser, and print.  Both views read ONE model
  object (`glassColumn.ts`), so a number cannot differ between them.  The 3D
  view adds a PNG snapshot for slides.

## 10. The spike (rendered and looked at, 2026-12-12)

Throwaway, not committed: `scratch/c672-spike/tray.html`, `tray2.html`,
`shoot.cjs`, `shoot2.cjs` in the design worktree.  three r170 loaded from
`https://cdn.jsdelivr.net/npm/three@0.170.0/` (reachable; no fallback used),
headless Chromium through Playwright, `deviceScaleFactor` 1, renderer string
"ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader
driver)", WebGL2.

| picture | what is in it | what was seen |
|---|---|---|
| `tray-glass.png` (first attempt: shell, plates, liquid, bubbles ALL transmissive) | transmission works under SwiftShader: the wall stripes and the steel rod behind the tube are displaced and softened | the liquid, the froth and the bubbles are ABSENT: the finding behind the one-layer rule |
| `tray2-augmented.png` (shell as skin, liquid transmissive, opaque instances) | two plates, amber and blue liquid with the wall refracted inside them, white froth, holes, weir and apron | reads as a glass tube with liquid; NOT yet a photograph: froth cells too large and chalk-white, the wall has no thickness or bright edge, no shadow on the bench, the room is flat |
| `tray2-real.png` (`mode=real`) | the same with colourless liquid | the liquid is almost invisible, as it should be: the toggle teaches |

Frame interval under SwiftShader (software, no GPU), 900 x 700: 183 ms with
plain alpha materials, 283 to 333 ms with transmission; 390 x 700: 200 to 233
ms.  These are not device numbers; they say transmission costs about 1.6 to
1.8 times a plain frame, and that a software rasteriser must fall back to the
SVG.  Frame time on a laptop GPU and a phone: NOT MEASURED.

Bundle: the GUI has no `dist` in the tree and was not built.  As a proxy,
`esbuild --bundle --minify` of an entry that uses what the column needs
(`WebGLRenderer`, `PMREMGenerator`, `MeshPhysicalMaterial`, `InstancedMesh`,
`Raycaster`, `OrbitControls`, `RoomEnvironment`) against
`gui/node_modules/three` 0.170.0: 528 435 bytes, 132 638 gzip.  The `three`
chunk is the one the layout view already downloads; G1 reports the real
`vite build` figure.

## 11. Slices

One general each, about 60 tool calls, Sonnet unless said.  G-slices are the
3D product; S1 to S5 of the base design stand, S6 is replaced by G1 to G7.

| slice | owns | acceptance |
|---|---|---|
| **G1 kit core** | `gui/src/ui/glassLab/` (all but sound), `gui/tests/glassLab*.test.ts`, a demo scene of one plate | vitest: ramp, tween, quality step-down, "only `liquid` is transmissive" over the material registry, fallback chosen when the WebGL2 probe fails; Playwright screenshots at 900 x 700 and 390 x 700 READ BY THE ARCHITECT (wall thickness, bright edges, bench shadow, froth cells 1 to 2.5 mm); the `vite build` chunk size reported; `--gui` |
| **G2 case** (uses the `choupo-record` skill) | `tutorials/steady/distillation/column36_glass_pilot/`, its goldens, `gui/tests/fixtures/c672_column36_glass_pilot.json` | every closure inside tolerance at record; control ranges measured into the header as `column35`'s are; Fair's chart range read in the source and cited; the case's cases + reach from `bin/integrate --plan` |
| **G3 model** | `gui/src/case/glassColumn.ts` (adds `deriveTraffic`, `columnScene3d`), `gui/tests/glassColumn.test.ts` | on the fixture: derived V_N = `V_boilup_kmol_h` and L_(N-1) = `sumpLiquid` within 1e-6 relative; a pinch gives no traffic; two feeds give none; true-scale geometry from the declared `hydraulics {}`; no hydraulics in the run -> no levels, no froth |
| **G4 column renderer** | `gui/src/ui/methods/glassColumn3d/` (`buildColumn.ts`, `GlassColumn3D.tsx`) | screenshots (whole apparatus, one plate, real glass, augmented, a flooded state at R = 5 of the measured range) read by the architect and sent to Vítor with the state named; pick card numbers equal the fixture's; SVG shown when the probe fails |
| **G5 sound** | `glassLab/labSound.ts`, `soundMap.ts`, tests | vitest on the mappings and on the node graph with a stub `AudioContext`; no context exists before the click; Vítor listens (only he can) |
| **G6 interaction** | `GlassColumn3D.tsx`, the tool's wiring (after base S4) | knobs re-run the engine; transition and both banners present; reduced motion gives a still; keyboard pick; lesson gates; `--gui` |
| **G7 closing** (Fable reviewer) | guides, `docs/ai`, WASM | the four items below whole; the reviewer reads every ILLUSTRATIVE mark against section 3.2 |
| **P1 piston** (C679 lane) | `gui/src/ui/methods/experiments/` | section 8; after G1 and G5 |
| **S1 engine** (base design, unchanged in content) | `ColumnPublish.cpp`, `ColumnWangHenke.cpp`, `ColumnHydraulicsPass.cpp` | now also the test that the engine's `L_kmol_h`, `V_kmol_h` equal G3's derivation |

CLAUDE.md section 3, per slice:

| item | where it is paid |
|---|---|
| (1) guide section with a label | G2: Theory Guide `sec:column-as-a-system` (`theoryGuide.tex:40417`) gains the pilot case, the validity range of the rating and the traffic identities of 3.1 as implemented; G7: EduTools Guide section `\label{sec:glass-lab}` (the kit: what is engine, what is illustrative, the sound mappings) |
| (2) the tool's Theory link | G6: the tool's link opens `sec:column-as-a-system`; `gui/src/case/modelDocs.ts` unchanged (no new block) |
| (3) Tutorials Guide, `docs/tutorials-catalogue.md`, `docs/ai`, capability index | G2 for the case; G7 for `docs/ai/edutools.md` and the capability index (the 3D view, the kit) |
| (4) PDFs rebuilt | G2 and G7; `make wasm-gui` in G7 |

## 12. Risks

| risk | answer |
|---|---|
| "photorealistic" promised, real-time PBR delivered | section 2 says what it is; the G1 screenshot is judged before G4 starts; no claim on a page |
| the motion is read as a dynamic simulation | the standing banner; the transition banner; no start-up, no oscillation, no bounce anywhere |
| illustrative froth and sound read as measurements | grey legend entries; the pick card shows only engine and page numbers |
| phones | low tier without the transmission pass; SVG offered above 50 ms a frame |
| nobody in the session hears the sound or sees a GPU frame | Vítor is sent the page the moment G4 and G5 exist, state named |
| traffic derivation near a pinch | the 1e-3 guard; S1 replaces it |
| the pilot column's small weir crest | in Limits; G2 may raise the liquid load or narrow the weir, inside the chart's range |

## 11. Review and spike 2 (independent reviewer, 2026-12-12)

The architect's verdict on the spike of section 10 was "not photorealistic: a
plastic toy".  This section challenges the rendering choices of section 3
against the source of three 0.170.0 (`gui/node_modules/three`, version read
from its `package.json`), and records a second spike that was rendered, looked
at and iterated five times.  All paths below are under
`gui/node_modules/three/`.

### 11.1 The transmission claim, against the source

| claim of section 3 | verdict | source |
|---|---|---|
| the transmission buffer holds the OPAQUE list only | HOLDS | `src/renderers/WebGLRenderer.js:1528`: the pass calls `renderObjects( opaqueObjects, ... )` and nothing else for whole objects; the background is drawn first (`:1509`) |
| plus back faces of double-sided transmissive meshes | HOLDS, with a condition the design omits | `:1533-1570`: only when `material.side === DoubleSide` (`:1546`) and only when the extension `WEBGL_multisampled_render_to_texture` is ABSENT (`:1533`); where it is present the back faces are not added |
| r170 has no `transmissionResolutionScale` | HOLDS | no occurrence in `WebGLRenderer.js`; the target is sized to the full viewport every frame (`:1499`), 4 samples, mip-mapped, half float (`:1473-1483`) |
| "hence bubbles and froth are OPAQUE instances and the shell is a skin" | DOES NOT FOLLOW | see below |

What the design missed is the routing and the draw order.  A material goes to
the transmissive list when `transmission > 0`, else to the transparent list
when `transparent === true`, else to the opaque list
(`src/renderers/webgl/WebGLRenderLists.js:111-121`).  The main pass then draws
opaque, transmissive, transparent, in that order
(`WebGLRenderer.js:1447-1449`).  So an alpha-blended object is absent from the
transmission buffer (it is not refracted by the liquid) but it is drawn AFTER
the liquid, on top of it, and it is seen, provided the liquid does not write
depth (`depthWrite: false` on the transmissive material; by default it writes
depth and hides everything inside itself).  The one-layer rule is therefore
right about refraction and wrong as a reason to make bubbles opaque: bubbles,
froth, plates, downcomers and the wall can all be truly see-through, as
alpha-blended materials, with ONE transmissive layer (the liquid) under them.

Three more facts of the source that changed the recipe:

* **`opacity` kills reflections.**  With ordinary blending the whole fragment,
  specular included, is scaled by alpha: a clear wall cannot have a strong
  highlight.  The fragment shader of `MeshPhysicalMaterial` ends with
  `opaque_fragment`, `tonemapping_fragment`, `premultiplied_alpha_fragment`
  (`src/renderers/shaders/ShaderLib/meshphysical.glsl.js:221-225`) and exposes
  `totalDiffuse` and `totalSpecular` (`:194-195`).  Replacing the first and
  dropping the last gives, under premultiplied blending,
  `specular + diffuse * tint * a + behind * (1 - a)` with `a` a Fresnel term:
  reflections add at full strength however clear the body is.
* **Tone mapping happens per fragment unless a composer owns it.**  Without
  `OutputPass` the additive reflection is tone-mapped BEFORE it is blended over
  an already tone-mapped wall (`:222`), which exaggerates it; with the
  composer the sum is tone-mapped once.  The two tiers therefore do not look
  the same (seen: `tray-low.png` has brighter streaks than `tray-augmented.png`).
* **`GTAOPass` draws every mesh the camera sees with a normal material**
  (`examples/jsm/postprocessing/GTAOPass.js:340-346`; `overrideVisibility`,
  `:507`, hides points and lines only), so glass would occlude like a solid.
  The see-through objects sit on layer 1 and the pass is given a second camera
  restricted to layer 0.

A defect of my own first pictures, worth keeping: `PMREMGenerator.fromScene`
(`src/extras/PMREMGenerator.js:106`) renders the room with the room's own
lights.  Captured before any light exists, the environment is a black room
with four bright panels: black steel, a black bench.  The capture needs a
temporary light.

### 11.2 What holds in the design, what changed

Holds: no image or HDR file, the room as the environment, instancing, one
transmissive layer, the tier table as a structure, the "real / augmented"
toggle, "illustrative froth" marked as such.

Changed:

| design | spike 2 | why |
|---|---|---|
| shell = reflective alpha skin, no thickness | one `LatheGeometry` with a 5 mm wall, inner and outer surface, buttress ends, drawn double-sided with the Fresnel-alpha patch; separate ground end faces, green | four surfaces give the double edge line by which the eye reads thickness; the cut edge is where borosilicate looks green |
| bubbles and froth opaque `MeshStandardMaterial` | the same patched material, instanced, `depthWrite: false`, drawn after the liquid | 11.1: they need not be opaque |
| liquid `ior` 1.50, writes depth | `ior` 1.36 in the spike (value of the case's mixture belongs to G1), `depthWrite: false` | the liquid must not hide what is inside it |
| striped test wall | tiled wall, epoxy bench, retort stand with clamps, window, softbox, ceiling strips; the room is the PMREM source | glass is seen only by what it reflects |
| no post-processing | MSAA x4 target, GTAO on the opaque layer, bloom, `OutputPass` (ACES, sRGB), SMAA | shadows under the stand, soft highlights, clean edges |
| froth cells 1 to 2.5 mm radius | 1.3 to 4.3 mm, 1700 a plate | at 0.44 mm a pixel anything smaller is noise, not bubbles (seen in iteration 1) |

### 11.3 The recipe of the best picture

Files: `scratch/c672-spike2/tray.html`, `shoot.cjs`, `tray-real.png`,
`tray-close.png` (NOT committed: the architect kept the repository free of spike files; the recipe below is the record, and G4 rebuilds the picture from it); 1200 x 900, `deviceScaleFactor` 1, animation
clock at 3.7 s.  three 0.170.0 by import map from
`https://cdn.jsdelivr.net/npm/three@0.170.0/`; `shoot.cjs` answers those URLs
from `gui/node_modules/three` (same version) unless `--cdn` is given.

* **Renderer.** `outputColorSpace` sRGB, `ACESFilmicToneMapping`, exposure
  1.0, `PCFSoftShadowMap`.
* **Light.** One `DirectionalLight` 2.3 from the window side, shadow map
  2048, radius 5; `scene.environment` = PMREM of the room itself, intensity
  0.75, captured under a temporary `HemisphereLight` 2.2.  Light panels are
  `MeshBasicMaterial` with HDR colour (window 11 to 13.5, softbox 7, strips 9).
* **See-through material** (`glassy` in the spike): `MeshPhysicalMaterial`,
  white, `transparent`, `premultipliedAlpha`, `depthWrite: false`, patched so
  that `a = base + rim * (1 - |n.v|)^power` and the output is
  `totalSpecular + totalDiffuse * tint * a`.

  | part | base | rim | power | tint | roughness | ior | envMapIntensity |
  |---|---|---|---|---|---|---|---|
  | wall (double-sided lathe) | 0.02 | 0.95 | 3.2 | `#07120e` | 0.03 | 1.47 | 3.4 |
  | ground end faces | 0.6 | 0.3 | 2 | `#5fc9a4` | 0.35 | 1.47 | 0.8 |
  | plate (extruded disc with real holes, 4 mm) | 0.22 | 0.5 | 2.5 | `#a8c8be` | 0.3 | 1.47 | 1.8 |
  | downcomer tube | 0.06 | 0.8 | 2.2 | `#24443a` | 0 | 1.47 | 3.0 |
  | bubbles in the liquid (front faces) | 0.04 | 0.8 | 1.8 | `#505c60` | 0 | 1.6 | 2.6 |
  | froth cells (front faces) | 0.018 | 0.6 | 2.6 | `#b4c2c8` | 0 | 1.45 | 2.2 |
  | meniscus ring | 0.05 | 0.7 | 1.5 | `#3a4a4a` | 0 | 1.36 | 3.0 |

* **Liquid.** `MeshPhysicalMaterial`, `transmission` 1, `ior` 1.36,
  `thickness` 0.07, `depthWrite: false`; a lathe whose profile climbs 3.5 mm
  at the wall; the free surface is rippled on the CPU.  Real:
  `attenuationColor` `#f2f8fa`, distance 1.5 m.  Augmented: hue by
  composition, distance 0.075 m.
* **Order.** `renderOrder`: plates 1, tubes 2, liquid 3, bubbles 4, froth 5,
  meniscus 6, wall 10, end faces 11.  No per-instance sorting: with small
  alphas and additive reflections the order inside a cloud does not show.
* **Post.** `EffectComposer` on a half-float target with 4 samples:
  `RenderPass`, `GTAOPass` (layer-0 camera; radius 0.09, 16 samples; denoise
  radius 6, 2 rings), `UnrealBloomPass` (strength 0.3, radius 0.5, threshold
  1.25), `OutputPass`, `SMAAPass`.
* **Shadows.** Stand, clamps, plates and froth cast; nothing see-through
  receives.

Frame time, software rasteriser only (SwiftShader, mean of 6 frames after a
warm-up, each closed by a `readPixels`):

| picture | size | chain | ms a frame |
|---|---|---|---|
| far, augmented / real | 1200 x 900 | full | 1796 / 1696 |
| close, augmented / real | 1200 x 900 | full | 2047 / 1959 |
| low tier | 1200 x 900 | no composer, no shadows, 840 instances a plate | 501 |
| low tier, phone | 390 x 700 | the same | 266 |

Frame time on a laptop GPU and on a phone: NOT MEASURED.  The ratio is the
only usable number: the full chain costs about 3.5 times the low tier.  Low
tier: 68 draw calls for two plates.

Degrade path, in the order things are dropped: GTAO (the most expensive pass,
and it only darkens the stand and the bench); MSAA on the composer target
(keep SMAA); bloom; the shadow map; then the composer altogether (renderer
`antialias`, which changes the look as said in 11.1: lower the glass
`envMapIntensity` by about a third there); then icosahedron detail 2 to 1 and
half the instances; last, the liquid loses `transmission` and becomes one more
patched alpha body, which removes the full-viewport transmission pass.  The
see-through recipe itself costs no pass and survives every tier.

### 11.4 What still falls short of a photograph

Judged on the committed pictures against a photograph of a glass sieve-plate
column:

* The wall does not refract: the tiles behind the tube are not displaced or
  compressed near the silhouette, which is the strongest cue of a real tube.
  Alpha blending cannot do it; a second, own screen-space refraction pass
  (render the contents to a target, sample it from the wall's shader) can, and
  is the next thing to try.
* The liquid shows almost no lens effect in these views and its surface is
  nearly invisible under the froth; in "real" mode the liquid is read from the
  bubbles and the meniscus line only.
* Froth is separate spheres.  Real froth is cells sharing films, with liquid
  between them and a ragged, moving top; the centre of the layer here still
  turns into a pale mass with no depth.
* Reflections are hard-edged rectangles of the light panels, and too regular;
  no dust, no fingerprints, no joint, no ground-glass texture on the plate.
* Everything is in focus.  A depth-of-field pass was not used because its
  depth render treats glass as solid (the same trap as GTAO).
* No caustics, no coloured shadow of the liquid, no shadow of the glass.
* The bright rim asked for is a DARK rim against the white tiles, as in a
  real laboratory with a white wall; a bright rim needs a darker backdrop.
* Nobody has seen it move on a GPU: bubble speed and wobble are untested by
  eye.

## 13. One drawing scale, and the whole view of the industrial column (2026-12-25)

Sections 7 and 11 let the bore and the plate spacing carry two scales: every
shell was drawn 0.18 m wide and every spacing 0.30 m.  For the industrial
column (1.35 m bore, 0.50 m spacing) that is 1 to 7.5 across and 1 to 1.67
along.  Seen in a browser at 1280 px, the whole view was a thread 20 px wide:
"Whole column" existed, and nothing could be read in it.

* **Decision.**  `columnLayout` takes ONE scale from the bore (drawn 0.18 m over
  declared) and carries spacing, weir and downcomer level with it.  The pilot
  stays at 1 to 1, unchanged.  The industrial column is drawn at 1 to 7.5:
  spacing 66.7 mm, weir 6.67 mm.  Parts with no declared length (joints,
  bubbles, clearances, arrow gaps) shrink with the spacing (`layout.fine`); the
  head is shorter (`layout.head`).  The flask and the head follow no scale and
  the page says so.
* **Reading it.**  Every stage carries its number beside the glass, at a fixed
  size on the screen; the numbers thin out when they would touch.  The
  industrial column opens on the whole view, 640 px high.  "Close view, plate N"
  is always there (the plate last clicked, else the feed plate); before, a way
  to a plate existed only after a click on one.
* **Narrow page.**  The camera of the closely drawn column no longer steps back
  for a tall picture, and stands further back in the schematic, whose labels are
  wider than the glass; the ramp legend stands above the picture instead of over
  the head.
* **A defect found on the way.**  On the low quality tier the liquid kept the
  colour it was built with, so on a phone every plate of a column was one green.
  `createMaterialKit().setWeights` now moves the tint of the skin that stands for
  the liquid (`gui/src/ui/glassLab/materials.ts`); test in `glassLab.test.ts`.
* Seen in a headless browser with a software rasteriser at 1280 and 390 px, in
  the augmented and schematic modes.  Not seen on a graphics card or a telephone.
