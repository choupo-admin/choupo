# C705 -- The glass adsorption column: several packings, augmented reality

Kind: DESIGN.  Status: DESIGNED 2026-12-13; slices A2, A3, A5 and A4 (2026-12-26) BUILT.  Backlog item C705
(Vítor, 2026-12-13: a glass adsorption column with several kinds of packing
and augmented reality).  Third consumer of the glass lab kit
(`gui/src/ui/glassLab/`), after the distillation column
(`gui/src/ui/methods/glassColumn3d/`) and the piston
(`gui/src/ui/methods/experiments/piston3d/`).  Model document:
[`c672-glass-column-3d.md`](c672-glass-column-3d.md), sections 2, 3.2, 7, 8, 11.

Every number below marked "measured" was taken on 2026-12-13 with the primary
`choupoBatch` on scratch variants of `tutorials/batch/adsorber/batch30_bed_correlations`
(15 % CO2 in N2, 298 K, 1 bar, L = 0.5 m, u = 0.05 m/s; Dax and k_LDF NOT
declared, so the dispersion correlation and the series estimate are the values
the bed integrates).  They are design evidence, not goldens: slice A1
re-measures them on the case it authors.

## 0. Decisions in short

| question | decision |
|---|---|
| apparatus | a laboratory glass column, 50 mm bore, 0.50 m of packed bed, gas in DOWNFLOW (15 % CO2 in N2 at 298 K, 1 bar, 5.9 L/min at u = 0.05 m/s), sintered support, distributor, a differential-pressure gauge across the bed and a CO2 analyser on the outlet with a chart that draws the breakthrough curve. |
| fluid | GAS.  The engine's fixed bed is a gas bed: `c_total = P/(R T)` (`FixedBedAdsorber.cpp:270`) and every correlation is asked with `gasPhase = true` (`:1010`).  A liquid-phase bed (water on granular carbon) is not in the engine and is not drawn. |
| packings | seven presets, each a set of keys the engine READS (section 1): 13X beads of 1, 2 and 4 mm, 13X extrudates, 13X powder, 5A beads, activated-carbon granules.  Rings, saddles, monoliths and structured packings are out: the engine knows a particle as an equivalent sphere with a sphericity, nothing else. |
| dynamics | the engine's, replayed.  One `choupoBatch` run per packing gives 120 instants; the picture interpolates between two engine instants and never invents one. |
| case | NEW `tutorials/batch/adsorber/batch31_glass_bed_packings` (next free number to be confirmed), `flowModel ergun`, `nCells 30`, no declared Dax or k_LDF. |
| pressure drop | the engine's Ergun (`ergunVelocity_`, `FixedBedAdsorber.cpp:1839-1887`), read from KPIs.  The page does NOT evaluate Ergun: one home. |
| profiles in the browser | they do not arrive today: the per-instant profile file is lost for every t > 0 (measured, section 2).  Engine slice E1 repairs it; the first GUI slices need only the trajectory and the KPIs, which arrive today. |
| real glass | the bed does NOT change colour as it loads (13X, 5A and carbon do not).  "Real glass" shows that: only the instruments move.  The colour is the augmented mode's, and says so. |
| centre of the lesson | two columns side by side, two packings, one clock. |

## 1. What the engine distinguishes between packings

A packing is seven numbers and a name.  Each row: the key, where it is read,
what it moves.

| property | key | read at | enters |
|---|---|---|---|
| adsorbent material | `operation.adsorbent <name>;` | `FixedBedAdsorber.cpp:275-276` | the bulk density and the isotherm records of the pair |
| packed bulk density | `adsorbent { rho_bulk }` (identity record) | `:277`; record `data/standards/assets/zeolite13X.dat` (640), `zeolite5A.dat` (700), `activatedCarbon.dat` (480 kg/m3) | solid inventory, retention factor `eps + rho_b q*/c_in` (`:3729-3730`), stoichiometric time |
| isotherm | pair record `parameters/adsorption/equilibria/<adsorbent>/<species>.dat` (Langmuir, van't Hoff) | `ads_->has`, `ads_->isotherm` (`:578-587`) | capacity, front speed, self-sharpening |
| particle diameter | `adsorbent { dParticle }` (case-local identity: sample data) | `Adsorbent.cpp:46-47`, `FixedBedAdsorber.cpp:284` | Ergun; Re, the film coefficient, the dispersion correlation (`:1010`); the particle radius of the series k_LDF |
| sphericity | `adsorbent { sphericity }`, default 1 | `Adsorbent.cpp:49`, `FixedBedAdsorber.cpp:285` | Ergun ONLY, as `d_e = sphericity * dParticle` (`:1886`).  The correlations take `dParticle` unchanged (`:1010`) |
| bed voidage | `operation.eps` | `:214` | Ergun (`eps^3`), interstitial velocity, retention factor, `rho_p = rho_b/(1-eps)` (`:1097`) |
| particle porosity, tortuosity | `transportCorrelations.series.<sp> { epsP; tauP; }` | `:529-530` | macropore term of 1/k_LDF (Ruthven 1984 eq 8.41, Glueckauf's 15; `BedTransportCorrelations.H`) |
| crystal diffusion | `series.<sp>.micropore { DcOverRc2 }` | `:541-544` | micropore term of 1/k_LDF; absent = macropore-controlled particle |
| k_LDF | `kLDF.k.<sp>` declared, else the series estimate | `:350-398`; filled from the series at `:558-563` | width of the mass-transfer zone |
| axial dispersion | `Dax` declared, else `transportCorrelations.dispersion { model }` | `:225-230`, `:465-469` | width of the zone |
| pressure drop | `flowModel ergun; P_out` | `:232-237`; coefficients in ONE home, `unitOperations/hydraulics/packedBed/ErgunEquation.H:69-78` | pressure along the bed, and through it the loading |

A declared Dax or k_LDF always wins (`:428-431`); the glass case declares
neither, so the packing's own numbers decide the front.

### 1.1 The presets, measured

Ergun closure, 30 cells, Edwards-Richardson dispersion, Wakao-Funazkri film,
series k_LDF.  13X: `epsP 0.35`, `tauP 3`, `DcOverRc2 1e-3 1/s`; carbon:
`epsP 0.6`, no micropore term.  t in seconds; LUB = L (1 - t_5 / t_st).

| preset | keys moved | dP (Pa) | k_LDF (1/s) | film / macro / micro share | t_5 | t_st | t_95 | t_5/t_st | LUB (m) | mean q at the end (mol/kg) |
|---|---|---|---|---|---|---|---|---|---|---|
| 13X beads 2 mm | reference | 101.6 | 0.01135 | 0.04 / 0.20 / 0.76 | 2747 | 3040 | 3386 | 0.904 | 0.048 | 2.873 |
| 13X beads 4 mm | `dParticle 4 mm` | 28.5 | 0.00672 | 0.08 / 0.47 / 0.45 | 2581 | 3040 | 3589 | 0.849 | 0.076 | 2.873 |
| 13X beads 1 mm | `dParticle 1 mm` | 381.0 | 0.01383 | 0.02 / 0.06 / 0.92 | 2791 | 3040 | 3336 | 0.918 | 0.041 | 2.875 |
| 13X extrudates | `dParticle 1.6 mm; sphericity 0.87; eps 0.36` | 313.1 | 0.01254 | 0.03 / 0.13 / 0.84 | 2770 | 3040 | 3359 | 0.911 | 0.044 | 2.874 |
| 13X powder 0.2 mm | `dParticle 0.2 mm` | 8671.8 | 0.01494 | 0.00 / 0.00 / 1.00 | 2857 | 3040 | 3372 | 0.940 | 0.030 | 2.925 |
| 5A beads 2 mm | adsorbent, `rho_bulk 700` | 101.6 | 0.01152 | 0.04 / 0.19 / 0.77 | 2538 | 2857 | 3229 | 0.888 | 0.056 | 2.468 |
| carbon granules 2 mm | adsorbent, `rho_bulk 480`, no micropore | 101.6 | 0.4992 | 0.27 / 0.73 / 0.00 | 389 | 432 | 479 | 0.900 | 0.050 | 0.540 |

Every run closed its CO2 balance to 1e-13 relative.

What the table teaches, and the page must say in these words:

* **Halving the bead halves nothing but the pressure drop's comfort.**  4 mm to
  1 mm: the pressure drop rises 13 times (28.5 to 381 Pa), the breakthrough
  time gains 8 % (2581 to 2791 s).  The crystal controls the uptake (micropore
  share 0.45 to 0.92), so a smaller bead cannot sharpen the front further.
* **Powder is not a packing.**  8.7 kPa over half a metre; the front is the
  sharpest (LUB 0.030 m) and the bed even holds more (2.925 against 2.873
  mol/kg) because its inlet runs at a higher pressure.  This is why adsorbents
  are sold as beads and extrudates.
* **The material decides the capacity, the particle decides the price.**  Carbon
  breaks through in 389 s against 2747 s for 13X at the same pressure drop.
* **The stoichiometric time does not see the particle** (3040 s for every 13X
  bead): it is the isotherm's and the bulk density's.

Hand check of the reference pressure drop (eps 0.4, d 2 mm, mu 1.721e-5 Pa s,
rho 1.227 kg/m3, u 0.05 m/s): viscous 181.4 Pa/m + inertial 25.2 Pa/m = 206.6
Pa/m, 103.3 Pa over 0.5 m.  The KPI `deltaP_first_to_out_Pa` reads 101.6: it
starts at the first cell's CENTRE (`FixedBedAdsorber.cpp:3663`), half a cell
short (103.3 x 59/60 = 101.6).  Slice E2 publishes the inlet face.

### 1.2 What is declared, and how the page says it

* `epsP`, `tauP`, `DcOverRc2` and the extrudate's `eps 0.36` are ASSUMED
  teaching values of a sample (as `batch30` states them, with `scope` and
  `source`); `dParticle` and `sphericity` are sample data and live in the case.
  The page prints "assumed sample data" beside them.
* Every isotherm record used is `quality teachingOnly;` (the records' own
  word).  The readout carries it.
* The extrudate is authored as its volume-equivalent sphere: a cylinder
  1.6 x 3.2 mm has d_v = (1.5 d^2 L)^(1/3) = 2.31 mm and sphericity
  pi d_v^2 / (pi d L + pi d^2/2) = 0.83.  The page shows this arithmetic
  ("page" origin) and writes `dParticle 2.31 mm; sphericity 0.83;`.  The
  measured row above used 1.6 mm and 0.87 and is replaced in A1.  The drawn
  cylinder is therefore NOT illustrative in the pressure drop; in the uptake
  rate the engine sees only d_v (`:1010`), and the card says so.
* ILLUSTRATIVE, grey in the legend: surface texture, colour of the material,
  the random arrangement, wall channelling (the engine is one-dimensional; the
  bore is 12.5 particle diameters at 4 mm), attrition, the choice of downflow
  (the engine has no gravity and no fluidisation check).

## 2. The dynamics are the engine's

What `fixedBedAdsorber` publishes, per run of `choupoBatch`:

| output | content | resolution | reaches the browser |
|---|---|---|---|
| `trajectory.csv` | `c_out_<i>`, `y_out_<i>`, `qbar_<i>` (bed-mean loading), holdup `n_<i>`, `T` (`trajectoryExtras`, `FixedBedAdsorber.cpp:3573-3600`) | one row per `writeInterval` | YES: `solverWorker.js:603-607`, parsed at `WasmAdapter.ts:250-252` (the `breakthrough` chapter draws from it, `BreakthroughTool.tsx:509-590`) |
| KPIs | `t_breakthrough_5pct_`, `t_50_`, `t_breakthrough_95pct_`, `t_stoichiometric_`, `retention_factor_`, `Pe`, `P_first_cell_Pa`, `P_mid_cell_Pa`, `P_last_cell_Pa`, `deltaP_first_to_out_Pa`, `corr_*`, `mass_closure_` (`:3643-3760`) | crossings from the internal sampler (`solver.samplingInterval`, `:135`), not from the written rows | YES |
| `<t>/<unit>.profile` | z, P (Ergun), c_i, q_i, T (thermal) for every cell (`writeProfile_`, `:2699-2744`) | `nCells` x one file per time directory | NO, and not on disk either |

**Closed by C706** (slice E1 below): every `<t>/` a run writes now holds
`<unit>.profile`, handed by the unit to `SolutionWriter::writeDynamicInstant`,
the function that erased it (not the steady writer cited below).  The defect
as measured then follows.

**Measured defect.**  The log announces "axial profiles: `<t>/bed.profile`
every writeInterval = 100 s".  After the run, 42 time directories exist and
`find . -name '*.profile'` returns `0/bed.profile` alone.  The unit writes its
file into `<t>/` (`:2767`) and the driver then publishes the instant by
removing the directory and renaming a temporary one over it
(`SolutionWriter.cpp:645`; cause read, not instrumented: E1 confirms it).  The
holdup record even says of itself that it "does not carry the axial bed
profile".  A restart and this page both need it.

Once the file survives, the browser has a road for it: the worker harvests
every file under a numeric directory (`solverWorker.js:459-472`), keeps up to
400 instants (`:492`) and posts them as `instants` (`:587-590`,
`WasmAdapter.ts:284, 346`).  Slice A3 shows that the adapter's parser keeps
`<t>/<unit>.profile`, or extends it.

**Cost, measured (native, one core).**

| closure | cells | wall time |
|---|---|---|
| constant velocity | 30 | 1.1 s |
| constant velocity | 100 | 4.0 s |
| Ergun | 30 | 3.2 to 8.6 s by packing |
| Ergun | 100 | 45.9 s |

Decision: Ergun at 30 cells.  The mesh costs 1.3 % of the breakthrough time on
the reference (2747 s at 30 cells, 2783 s at 100) and the page prints the
engine's own `numerical_dispersion_ratio` beside the curve.  The WASM time is
NOT measured here: A1 measures it in the browser and, above 15 s per packing,
lowers `nCells` with the ratio shown, never silently.

Time control the page writes: `endTime = 1.4 t_st` of the slower packing
(t_st from a first run's KPI), `writeInterval = endTime/120`: 121 trajectory
rows and 120 profiles of 30 cells.

## 3. The scene on the kit

True scale.  Bore 50 mm, bed 0.50 m, glass wall 3.5 mm.

Particles: only the layer against the glass is visible, so only it is drawn.
Wall layer count ~ pi D L / (0.866 d^2), of which the camera-facing half is
instanced: 4 mm 2 800, 2.31 mm extrudates 8 500, 2 mm 11 300, 1 mm 45 000.
`quality.ts` gains `packingInstances` (high 12 000, medium 6 000, low 3 000;
today `instances` is 2 500 for bubbles, `quality.ts:30`).  Above the cap the
bed is a PACKING SKIN: an opaque procedural material on the bed cylinder that
draws jittered discs at the true pitch.  Powder is always a skin (0.2 mm is a
third of a pixel in a 900 px view) and the card says "grains below the
resolution of the picture".  Both carry the per-cell colour.  The kit's
one-layer rule holds: nothing here is transmissive but nothing needs to be.

| visual | driven by | source | state |
|---|---|---|---|
| particle size and shape, to scale | `dParticle`, `sphericity` (cylinder 1.6 x 3.2 mm for the extrudate) | the case's adsorbent identity, `Adsorbent.cpp:46-49` | case input; arrangement ILLUSTRATIVE |
| bed height, bore | `L`, `area` | `FixedBedAdsorber.cpp:212-213` | case input |
| differential-pressure gauge (digital, Pa) | `deltaP_first_to_out_Pa`, then E2's inlet-face value | `:3663` | today, half a cell short and said; E2 |
| inlet and outlet pressure displays | `P_first_cell_Pa`, `P_out_boundary_Pa` | `:3659-3662` | today |
| rotameter float on the feed | `u * area` at the feed state | `:215` | case input; float position ILLUSTRATIVE scale |
| analyser display, outlet CO2 | `bed.y_out_CO2` at the cursor's instant | `:3581-3582` | today |
| chart recorder: the breakthrough curve drawn up to the cursor | `bed.y_out_CO2` against t | trajectory | today |
| marks on the chart at 5 %, 50 %, 95 % and the stoichiometric step | the four KPIs | `:3732-3735` | today |
| counter "bed loaded" | `bed.qbar_CO2` over the feed-equilibrium loading recovered from `retention_factor_` | `:3594-3599`, `:3729-3730` | today; the ratio is page arithmetic |
| AUGMENTED: particle colour by q/q* of its cell | `q_<i>` per cell | profile, `:2738-2739` | E1 |
| AUGMENTED: a legend strip beside the bed, gas c/c_in per cell | `c_<i>` per cell | profile, `:2731-2733` | E1 |
| AUGMENTED: two rings and a bracket, the mass-transfer zone | z where c/c_in crosses 0.95 and 0.05, by linear interpolation on the engine's profile | page, on E1's profile | E1 |
| AUGMENTED: the stoichiometric front, a thin plane | z = L t / t_st | geometry over the KPI, as `BreakthroughTool` does for the square wave | today |
| SCHEMATIC: the bed in section with c(z)/c_in and q(z)/q* as two curves, the breakthrough curve, the zone's width, LUB | profile, trajectory, KPIs | as above; LUB from `lubScaleupMath.ts` (one home) | curve and LUB today; profiles E1 |
| sound: gas flow, voice `hiss` (`labSound.ts:10`) | level from u over the knob's maximum | case input | level engine-side; timbre ILLUSTRATIVE |
| sound: one `blip` when the outlet crosses 5 % | `t_breakthrough_5pct_` | KPI | today |
| thermometer, thermal wave | -- | the case is isothermal by declaration (`:216`) | NOT drawn; section 7 |
| colour of the adsorbent, dust, the lab, the tubing | nothing | -- | ILLUSTRATIVE |

Not drawn, and why: bubbles (a dry gas bed does not bubble); a U-tube
manometer with water at a typed density (a constant standing in for a
property; the digital gauge shows the engine's pascals instead, and 8.7 kPa
would need 0.9 m of tube); Bourdon gauges (100 Pa does not move one).

Banner: "The engine integrated this bed in time.  The picture replays its 120
instants and interpolates between two of them."  Real-glass note: "This
adsorbent does not change colour as it loads.  What you see moving is the
instruments."

## 4. Interaction

* **Choose**: packing (seven presets, each listing the keys it writes),
  superficial velocity 0.02 to 0.15 m/s, feed CO2 fraction 0.05 to 0.30 (the
  page writes both fractions, CO2 and N2 = 1 - CO2).  Run.
* **Time**: a cursor over 0 to `endTime`; play at a stated rate ("1 s = 100 s");
  pause; reduced motion gives a still at the cursor.  The scene state at the
  cursor is `tween.ts` between the two neighbouring engine instants.
* **Read** (one home, `gui/src/case/glassBed.ts`): breakthrough time (KPI);
  stoichiometric time (KPI); capacity used at breakthrough t_5/t_st (page);
  LUB (page); zone length at the cursor (page on the profile, E1); pressure
  drop (KPI); loading counter.  Each with its origin mark.
* **Compare**: two columns in ONE scene, one clock, two engine runs
  (`useMethodRunSweep`, `methodRun.ts:379`); a table of the two packings and
  their ratio; both curves on one chart.  Default pair: 13X beads 4 mm against
  1 mm (same material, the particle alone).  Second suggested pair: 13X against
  carbon.
* **Pick**: a particle (its cell's c, q, P), the gauge, the analyser, the
  support.  Keyboard pick as in the column.
* **Predict first**: before Run, one question ("which bed breaks through
  first, and which costs more pressure?"), answered by the run.

What the user sees twice and must be equal (CLAUDE.md section 2, one quantity
one value): the breakthrough time (chart mark, readout, comparison table), the
pressure drop (gauge, readout, table), the loading (counter, schematic).  All
come from `glassBed.ts`; a vitest holds the three surfaces to it, and
`check_one_number` reads the case's published outputs.

## 5. What the engine lacks, and what is the page's arithmetic

Engine slices (the Main lane):

| slice | what | evidence |
|---|---|---|
| **E1** simple fix | `<t>/<unit>.profile` survives for every t > 0: the unit writes into the instant the writer publishes (a hook the driver calls with the temporary directory), not beside it | the defect of section 2 named in a gate that READS a run's output: profile count = time directory count on `batch30`; a restart from an instant that carries the profile is its own later slice |
| **E2** | KPIs `P_inlet_face_Pa` and `deltaP_bed_Pa` (inlet face to outlet), and the same two as trajectory columns; under `constantVelocity` an announced estimate `corr_deltaP_Ergun_Pa` from `ergun::coefficients` at the feed state | hand value 103.3 Pa on the reference; `deltaP_first_to_out_Pa` kept (goldens) |
| **E3** observation, its own slice | a case-local adsorbent identity named as a catalogue one (`zeolite5A`) prints "isotherms from the standards catalogue" and is then refused for having no isotherm record (seen 2026-12-13 on a scratch case; not investigated) | reproduce, then decide |

Not asked of the engine by this item: a liquid-phase bed; a packing shape
beyond the equivalent sphere; wall effects; a thermal glass bed.

Page arithmetic, each under a "page" origin mark: c/c_in and q/q*
normalisation; q* at the feed from the engine's retention factor; the zone's
two positions by interpolation on the profile; LUB and utilisation; the
extrudate's equivalent diameter and sphericity; drawn particle counts; the
ratio column of the comparison.  Nothing else: no isotherm, no Ergun, no
correlation is evaluated by the page.

## 6. Slices

One general each, about 60 tool calls, Sonnet; E-slices belong to the Main
lane.  Order = what the professor can use first.

| slice | owns | acceptance |
|---|---|---|
| **A1 case and model** (uses the `choupo-record` skill) | `tutorials/batch/adsorber/batch31_glass_bed_packings/` with the three case-local identities and pair records and its goldens; `gui/src/case/glassBed.ts` (presets as dict overrides, readouts, scene state per instant); `gui/tests/glassBed.test.ts`; a fixture of one run | CO2 mass closure and the campaign's element closures inside tolerance at record; every preset's override hits a declared key (a miss THROWS, as `BreakthroughTool.tsx:260-340`); the table of 1.1 re-measured into the case header; the WASM time of one run measured in the browser and written down; if a word override (`adsorbent`) is not supported by `methodRun.ts:251`, the case ships three sibling dictionaries and the header says so; reach from `bin/integrate --plan` |
| **A2 the glass bed, real mode** | `gui/src/ui/methods/glassBed3d/` (`buildBed.ts`, `GlassBed3D.tsx`, `sceneParams.ts`); kit: `quality.ts` (`packingInstances`), `instances.ts` (wall-layer scatter, pure), `materials.ts` (packing skin, registered non-transmissive); registry entry `glass-adsorber` (status live, origins engine, page, assumption) and its place in `curriculumTree.ts` after "Bed" | vitest: scatter count and cap, skin chosen above the cap, gauge and analyser equal the fixture, fallback when the WebGL2 probe fails; screenshots at 900 x 700 and 390 x 700 READ BY THE ARCHITECT (4 mm, 1 mm, extrudates, powder) and sent to Vítor with the state named; `--gui` |
| **A3 time and comparison** | `GlassBed3D.tsx`, the tool page `GlassAdsorberTool.tsx` | cursor, play, pause, reduced motion; two beds on one clock from two runs; the comparison table; the three one-number tests of section 4; lesson gates; `--gui`.  THE PROFESSOR CAN USE THE TOOL FROM HERE, on trajectory and KPIs alone |
| **E1** (Main) | `FixedBedAdsorber.cpp`, `choupoBatch/main.cpp`, `SolutionWriter` | section 5 |
| **A4 augmented and schematic** (after E1).  BUILT 2026-12-26: the reader of the profile files is `gui/src/case/bedProfiles.ts` (the adapter dropped them), the marks are `glassBed3d/overlay.ts`; the schematic is a flat drawing (`BedSchematic.tsx`), not twins of the scene, so it also serves a device without WebGL2; the lesson has the section on the zone, from `bin/curate/c705_profile_rows.py` | `buildBed.ts`, `schematicShapes` reuse, the adapter if its parser drops the profile | particle colour equals the legend colour of the cell's q/q* on the fixture; zone positions by interpolation tested on a synthetic profile; schematic curves equal the profile; screenshots of the three modes at one instant read by the architect |
| **A5 sound** | `soundMap.ts` (a gas voice), tests | mapping tested with the stub `AudioContext`; no context before the click; Vítor listens |
| **E2** (Main) | `FixedBedAdsorber.cpp`, goldens of the Ergun cases | section 5; then the gauge reads `deltaP_bed_Pa` and the "half a cell" note goes |
| **A6 closing** (Fable reviewer) | guides, `docs/ai`, WASM | the four items below whole; every ILLUSTRATIVE mark read against section 3 |

CLAUDE.md section 3:

| item | where it is paid |
|---|---|
| (1) Theory Guide section with a label | A1: `ch:adsorption` (`theoryGuide.tex:35332`) gains `\label{sec:packing-of-a-fixed-bed}`: what each packing number enters, as implemented (Ergun with sphericity x diameter, the series k_LDF, the dispersion correlation), validity (gas, equivalent sphere, one dimension), sources as `BedTransportCorrelations.H` cites them.  A6: EduTools Guide `\label{sec:edu-glass-adsorber}` beside `sec:glass-lab` (`eduToolsGuide.tex:331`) |
| (2) the tool's Theory link | A2: the registry entry's `theory: "sec:packing-of-a-fixed-bed"`; `gui/src/case/modelDocs.ts` unchanged (no new block) |
| (3) Tutorials Guide, `docs/tutorials-catalogue.md`, `docs/ai`, capability index | A1 for the case; A6 for `docs/ai/edutools.md` and the capability index |
| (4) PDFs rebuilt | A1 and A6; `make wasm-gui` after E1 and E2 land |

## 7. Later, not in this item

A thermal glass bed (`energyBalance adiabatic`, the temperature wave ahead of
the concentration front, a thermometer row; the engine has it,
`FixedBedAdsorber.cpp:725-800`, `batch20_thermal_breakthrough`); regeneration
by hot purge (`batch21`); the pulse of the chromatography chapter in glass.

## 8. Rejected

* A liquid-phase bed with flowing-water sound: the engine has no liquid bed.
* Rings, saddles, structured packing: the engine cannot tell them apart; they
  would be decoration presented as a choice.
* A bed that darkens as it loads in "real glass": it would teach a colour
  change that does not happen.
* Ergun or any correlation evaluated by the page for a livelier gauge: a
  second home for an engine number.
* A U-tube manometer with water at 1000 kg/m3: a constant standing in for a
  property.
* All 140 000 beads of 2 mm that fill the bore instanced: only the wall layer is seen.
* Ergun on 100 cells in the browser: 46 s native per packing, twice for a
  comparison.
* Waiting for E1 before anything ships: the breakthrough curve, the gauge and
  the comparison need only what arrives today.

## 9. Risks

| risk | mitigation |
|---|---|
| WASM time of an Ergun run unknown | measured in A1 before A2 starts; the fallback is fewer cells, shown |
| the front looks alike for every 13X bead (micropore control) | it is the lesson; the default pair is chosen for the pressure drop, and 13X against carbon shows the capacity |
| assumed sample data read as measured | "assumed sample data" and `teachingOnly` on the readout, tested |
| the packing skin looks painted | A2's screenshots are read before A3; the instanced layer is kept wherever the cap allows |
| E1 slips | A2, A3, A5 do not depend on it |
