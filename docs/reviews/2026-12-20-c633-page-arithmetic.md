# C633 criterion 6: where an EduTools page computes a physical quantity itself

Date: 2026-12-20.  Item: BACKLOG C633, criterion 6 ("where the page does its own arithmetic and the engine can do it,
move it to the engine"); the closeout audit `docs/audits/2026-12-20-edutools-backlog-closeout.md` recorded that the
criterion had no list.  This is the list.

Rule measured against: zero physics in TypeScript; one quantity, one value.

## 1. How it was measured

`bin/curate/c633_page_arithmetic.py` (read-only, deterministic; two runs print the same bytes) reads every `.ts` and
`.tsx` under `gui/src/ui/methods/` and `gui/src/case/`, removes comments and string literals, and scores each top-level
function on three signals: a transcendental or a power (T), a physical constant typed as a literal (K), the name of a
law or correlation among its identifiers (N).  A ratio, a sum or a rounding never scores.  It prints three views:
functions (default), files (`--files`), chapters (`--chapters`: the component of each tool id and every module it
imports, beside the registry's `origins`).

| measured on this tree | count |
|---|---|
| files read | 777 |
| files with a scoring function | 209 |
| scoring functions | 535 |
| of them in chapters that teach a numerical method or statistics | 93 |
| declared by the function's own text | 78 |
| declared by the file's banner only | 409 |
| with no declaring sentence, outside numeric chapters | 31 |
| chapters (tool ids) mounted | 164 |
| chapters that reach a scoring function | 115 |
| of those, without `page` in the registry's `origins` | 0 |

The script is a WORD SEARCH on the source.  It says where arithmetic is, and whether the file speaks of its own
arithmetic; it does not say that a panel carries its mark.  That half was read: the banners of the 67 files scoring 6
or more outside numeric chapters, the arithmetic lines of twelve tool components, and every function of the 31 with no
declaring sentence.  What was not read is in section 6.

Two limits of the chapter view.  Reach is not use: `heat-pump-cycle` reaches `faultDiagnosisMath.ts` because it imports
a table from a module that imports one function of it.  A module five or more chapters import (the shared plot of
`AdsorptionIsothermsTool.tsx`, imported by 20) is counted for its own chapter only.

## 2. Classes

* **A** the engine already publishes the quantity; the page should read the row.
* **B** the engine publishes nothing of the kind; a request to Main (section 5).
* **C** teaching arithmetic the page declares as its own.  Two kinds: **C-method**, the closed form IS the subject
  (a plate count, a Kremser curve, a chi-square test); **C-mirror**, a model of the engine written again by hand so a
  reader can follow it term by term, held to the engine's number by a test or a gate.
* **D** page physics the reader is not told about, or one quantity with two values.
* **G** geometry, axes and drawing: no physical quantity (not a class of the criterion; listed so the count closes).

## 3. Findings (what was read)

Counts: **A 8** (1 fixed in the first slice, 3 fixed and 1 held by a test in the second; A3, A6, A8 open), **B 6**, **C 21** chapter groups, **D 3** (all fixed or labelled),
**G 22** functions of the 31 undeclared.

### A: the engine already publishes it

| # | chapter | page site | what it computes | engine home | state |
|---|---|---|---|---|---|
| A1 | utilities-heat-quality, Example 3 | `UtilitiesHeatQualityTool.tsx:282` (was `tsatWater`) | boiling temperature of water at the pressure of the three steam records | `SteamTables.cpp:284-285`, diagnostic `Tsat_K` of an isobar | **FIXED**: three operations added to `steamLevels01_utility_ladder_supercritical`, rows read through `utilitiesHeatFacts.ts` |
| A2 | utilities-heat-quality, Examples 4 and 9 | `utilitiesHeatMath.ts:152`; `UtilitiesHeatQualityTool.tsx:313`, `:559` | the same temperature at a pressure set by a control | the same diagnostic | **FIXED** (second slice): the controls read the engine's recorded saturation line (`bin/curate/c633_water_saturation.py`, `gui/src/case/waterSaturation.ts`); between two adjacent rows 1 K apart one declared page step; held within 1 mK of the three golden `Tsat_K` rows |
| A3 | utilities-heat-quality, the exchanger example | `utilitiesHeatMath.ts:187` (`lmtd`), `:199` (`exchanger`) | one counter-current exchanger: heat recovered, LMTD, area from Q = U A LMTD at constant heat-capacity flows | the `heatExchanger` unit (the witness `heatExchanger01_water_water` runs live in `EpsilonNtuTool.tsx`) | open: a live run of that witness with the controls as overrides; marked `page` |
| A4 | fault-diagnosis, the opening story | `faultDiagnosisMath.ts:124` (`psatWater`), `:134` (`absoluteHumidity`); `FaultDiagnosisTool.tsx:116-118`; `FaultFigures.tsx:173-176`, `:502` | saturation pressure of water (Wagner form, coefficients of `water.dat`) and the vapour density at the story's fixed temperatures | `propertyPoint` prints `Psat`; `steamTables` prints psat | **FIXED** (second slice): `psatWater` reads the same recorded rows (one per 0.1 K over the room temperatures; the story's two sensors sit on rows); the vapour density from it stays the page's ideal-gas step, marked |
| A5 | gas-line, flow-in-a-line | `gasLine.ts:85` (`churchill`), `:110` (`gasState`), `:127` (`pExact`), `:139`, `:182` | friction factor, pressure profile, choking pressure and longest line of an isothermal gas line as the flow and length controls move | `Pipe.cpp:217` (`solveGasLine`), `FrictionFactorCorrelation.cpp:286` | **HELD** (second slice): a test holds the page's Re and f to the engine's recorded rows at eight flows (1e-6); P(x) off the defaults stays the page's, a live run with two overrides is open |
| A6 | overpressure | `overpressure.ts:278-368` (`criticalCoefficient`, `gasArea`, `liquidArea`, `fireHeatInput`) | relief areas for gas, liquid and fire | `ReliefArithmetic.H:124-155`, the `reliefValve` sizer | open: the two homes are held equal by `bin/curate/check_relief_valve.py`; the sizer runs in one shipped case (`plant/ammoniaPEQ03_basicDesign`), none of the chapter's two witnesses is a flowsheet (request R4) |
| A7 | bjerrum, Example 7 | `bjerrumBench.ts:199` (`daviesGamma`, A = 0.51 typed); `BjerrumTool.tsx:638` | Davies activity coefficients at ionic strengths the witness does not run | `SpeciationSolver.H:638` (`daviesA`), `gamma_*` diagnostics of a speciation | **FIXED** (second slice): Example 7 reads the engine's `I`, `gamma_HCO3`, `gamma_CO3` from one recorded run of the witness with the chloride of four acid beakers changed (`bin/curate/c633_davies_rows.py`); `daviesGamma` is deleted |
| A8 | property-origins | `propertyOriginsJoback.ts:220` (`antoinePsat_bar`); `PropertyOriginsTool.tsx:265` | vapour pressure from the record's Antoine coefficients | `propertyPoint` prints `Psat` of the same record | open: one more operation in the chapter's live case; marked `page` |

### B: no engine output today (requests in section 5)

| # | chapter | page site | what it computes | request |
|---|---|---|---|---|
| B1 | thermo-experiments, the sealed tank | `experiments/TankBench.tsx:51` and the tool file | quality, level, internal energy and heat along an isochore, linear between engine rows | R1 |
| B2 | how-do-we-know-k | `knowK.ts:326` (`modifiedArrhenius`), `:354-355`, `:452` | the rate constant of a reaction at T from the A, Ea the log announces and the record's b | R2 |
| B3 | letdown, control-valve | `letdown.ts:223`, `:234`, `:256`, `:306`; `controlValveMath.ts` | valve flow fraction, liquid critical-ratio factor, staged drop, authority, installed characteristic | R3 |
| B4 | fluidised-beds | `gui/src/case/fluidisedBeds.ts` (19 functions: `:185` minimum fluidisation, `:288` minimum bubbling, `:457` interchange) | all of the chapter; registry origins `page, assumption` | R5 (the proposal exists: `docs/design/fluidised-bed-hydrodynamics.md`) |
| B5 | laval-nozzle, cold-from-heat | `lavalNozzle.ts:138-403` (16 functions) | isentropic nozzle, normal shock, one-dimensional ejector on a perfect gas | R6 (the ejector unit is already asked: C776 M5) |
| B6 | mixture-equilibrium, problem 3; several | `mixtureEquilibriumFacts.ts:229` and the typed homes of R (the literal 8.314462618 stands in 53 files of the two directories) | the gas constant, typed once per module with one value | R7 |

### C: declared teaching arithmetic

C-mirror (a model of the engine by hand, held to the engine): salt-mixing (`saltMixingMath.ts`, Pitzer-HMW for two
1:1 chlorides, held to recorded engine activity coefficients by `tests/saltMixing.test.ts`); pcsaft-theory
(`gui/src/case/pcSaft.ts`); unifac-theory (`unifacHand.ts:147`); cosmo-sac-theory (`cosmoSacHand.ts`); two-roots
(`gui/src/case/twoRoots.ts:175`, the cubic's roots beside the recorded scan); compression (`compression.ts`, held to
the design sheet); pool-fire (the Watson latent heat of `Component.cpp`, held to a golden); open-molecular-tools
(`openMolecularRrho.ts:69`, the rigid-rotor entropy beside the engine's `S_ig`); reactor-ladder
(`ReactorLadderTool.tsx:513`, van't Hoff between two engine K); route-screening (`routeScreeningMath.ts`, the hand
conversion beside the engine's); mccabe (`McCabeTool.tsx:107`, Fenske with the mean volatility of the engine's curve).

C-method (the closed form is the subject): chromatography (`gui/src/case/chromatography.ts`: retention, moments,
plates, van Deemter, resolution; the engine runs the pulse); adsorption-isotherms and batch-adsorption (fits to the
reader's points); transfer-unit; kremser; entu; one-flux-many-units (unit conversions of coefficients);
correlation-simplicity (dimensional matrix, an invented law); stack-dispersion and pool-fire's radiation (published
consequence models with their sources on the page; the engine is not asked for them); fault-diagnosis apart from A4
(chi-square, reconciliation, toys declared as assumptions); demand-forecast; what-is-entropy (two blocks of Example 1,
the mixing control); mixture-equilibrium problems (Margules on stated numbers); sle-pair (the regression; the engine
fits no pair to solid solubility: `slePairMath.ts` says so).

The 93 functions of the numeric-method chapters (optimisers, linear algebra, Bode, Bayesian optimisation, quasi-Newton,
UF plant models of the virtual laboratory) are C-method by construction.

### D: undeclared, or two values

| # | site | defect | state |
|---|---|---|---|
| D1 | `faultDiagnosisMath.ts:120` | water's molar mass typed as 0.01801528 kg/mol while the record the same file says it follows carries `MW 18.015` (`data/standards/components/water.dat:68`) and six other modules use 18.015: one quantity, two values (1.6e-5 relative; the old test allowed 0.002 g/mol) | **FIXED**: 0.018015, test holds it equal to the record |
| D2 | `KnowKTool.tsx:576` | the row "k of the engine's law at T (Reaction.cpp, modifiedArrheniusRate)" reads as an engine number; the page evaluates it | **LABELLED**: the row says it is evaluated on the page from the announced A, Ea and the record's b.  Lines `:196` and `:612` print the same number under the Example's `page` mark (not relabelled) |
| D3 | `bjerrumBench.ts:199` | Davies' A typed as 0.51 with the engine function named beside it; the engine's `daviesA(T)` is a function of temperature, the page's a constant at 298.15 K | **FIXED** with A7: the page types no A; a test finds the engine's A in the rows (0.51 to two decimals at the case's temperature) |

No chapter draws page arithmetic without `page` in its registry origins (0 of 115), and no panel read lacked its mark.

### G: the 31 functions with no declaring sentence

22 are geometry, ticks, colour scales or 3D scene builders (`plantLayout.ts:542`, `:554`, `:799`, `:1349`, `:1447`;
`hxDatasheet.ts:279`, `:304`; `layoutColour.ts:82`; `lesson.ts:141`; `FaultCharts.tsx:67`; `FaultFigures.tsx:238`;
`heatPumpFigures.tsx:111`, `:120`; `EquilibriumLandscapesTool.tsx:390`; the `experiments/` and `glass*3d/`
builders).  5 are numeric or signal generators (`faultSignals.ts:58`, `:86`; `tearMath.ts:652`;
`controllerKnobs.ts:495`; `knowK.ts:256`).  2 are temperature-unit conversions (`drillSeed.ts:226`,
`ThermometerTrustTool.tsx:345`).  `knowK.ts:165` is a ratio of two engine amounts.  `knowK.ts:326` is B2.

## 4. What was changed in this slice

1. A1: `tutorials/props/thermo/steamLevels01_utility_ladder_supercritical` gains `tsatLP`, `tsatMP`, `tsatHP`
   (`steamTables` isobars at 2.5, 11 and 41 bar); `utilitiesHeatTable.json` regenerated; `utilitiesHeatFacts.ts`
   exports `tsatAtRecordPressure`; Example 3 reads it and is marked engine (recorded) plus page (the difference);
   the lesson's sentence follows; `tests/utilitiesHeatFacts.test.ts` holds the rows, the tool's source and the
   0.02 K agreement of the page's inversion.
   **The six new `expected` rows were written from one run of the primary build's `choupoProps`, not by
   `bin/runTests --record`** (the worktree has no build; the file's header already says so for its other rows).
   Main re-records the case on the built tree.
2. D1: `faultDiagnosisMath.ts:120`, test tightened.
3. D2: the label of `KnowKTool.tsx:576`.

## 4b. What was changed in the second slice (2026-12-20)

1. A2, A4: `bin/curate/c633_water_saturation.py` records the steam tables' saturation line from native runs of a
   scratch copy of `steam05_rigid_tank_isochore` into `gui/src/case/waterSaturationCurve.json`;
   `gui/src/case/waterSaturation.ts` is the one home; `psatWater` and `tsatWater` read it; `tests/waterSaturation.test.ts`.
2. A7, D3: `bin/curate/c633_davies_rows.py` into `gui/src/ui/methods/bjerrumDaviesRecorded.json`; Example 7 of
   `BjerrumTool.tsx` reads it.  The rows are a strong acid: the engine's ionic strength is 0.461 mol/kg where 0.5 mol/kg
   of chloride was set.
3. A5: `tests/gasLine.test.ts` holds the flow control to the recorded rows of `ordersOfMagnitudeCurves.json`.
4. Both recorders ran the primary checkout's `choupoProps`; their `--check` is a build-stage entry of
   `generated_artefacts.py`.
5. Still open: A3 (a live run of `heatExchanger01_water_water` with the controls as overrides; the example's streams
   are constant heat-capacity flows the page declares, so the switch is a rewrite of the example), A6 (R4), A8 (one
   more operation in `estimate_acetone` and a record on a built tree), the P(x) of A5.

## 5. Requests to Main (engine)

* **R1** `steamTables` (or `referenceEoS`): an `isochore { rho ...; from ...; to ...; n ...; }` mode printing, per
  row, T, P, quality, the liquid volume fraction, u and h.  Replaces the page's interpolation in the sealed tank
  (B1; design `docs/design/c679-thermo-virtual-labs.md`, section 7).
* **R2** the rate constant of every reaction at the state of a run, as a diagnostic or a result block
  (`k`, its units, the T and P it was evaluated at; for a fall-off reaction the two limits and the blend).  The log
  announces A and Ea only (B2).
* **R3** a control-valve sizing sheet for the `valve` unit: required flow coefficient, the choked-flow check
  (liquid critical-ratio factor, pressure-recovery factor declared), the flashing or cavitation verdict.  Today
  `src/postProcessing/sizing/` has no valve sizer (B3).
* **R4** the `reliefValve` sizer on a small flowsheet witness for each of the overpressure chapter's two examples
  (the ammonia-loop gas case and the acetone fire case), so the chapter reads the sizer's sheet and
  `overpressure.ts` keeps only its derivations (A6).
* **R5** a fluidised-bed unit or sizer (minimum fluidisation, terminal velocity, regime, bed expansion); the
  proposal is `docs/design/fluidised-bed-hydrodynamics.md` (B4).
* **R6** the nozzle and ejector unit already asked under C776 (M5); the Laval chapter would read the same unit (B5).
* **R7** the physical constants the engine uses (R, g, the standard atmosphere, Faraday) published once in the
  result JSON or in a generated TypeScript module written from `src/core`, so the typed homes of R in the pages (53 files)
  read one (B6).  A ratchet on typed constants can follow; the script's K column is its measurement.
* **R8** `steamTables`: a `saturation { P ...; }` point (the boiling temperature at a pressure without an isobar's
  scan), for A2 as a live run.

## 6. What was not read

The functions of the chapters scoring under 17 in the chapter view (84 chapters, 1 to 9 functions each; the script
lists them: `bin/curate/c633_page_arithmetic.py --chapters`) were classed by their file banner only (every one of them
carries a declaring sentence), not line by line.  A panel-by-panel check that each printed number has its mark was
made for twelve tool components, not for all 164.  No screen was seen.
