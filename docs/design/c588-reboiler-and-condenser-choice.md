# C588 -- choose the reboiler and the condenser: one column, every route the engine designs

Design, 2026-12-19.  Item C588 of `BACKLOG.tsv` (Vítor, 2026-12-01, in the
design phase of the IPA/DIPE case): the choice of the type of reboiler and of
condenser taught in the EduTools.  DECIDED in the row: a chapter "Choose the
reboiler and the condenser" in the Distillation family (not a new tool
family), criteria by rule WITH A SOURCE, and the same case run with the
engine's reboiler routes so that area and temperature difference stand side
by side.  Linked to C539 (the design route, no U or LMTD typed by hand).

This design decides: what the engine can and cannot design, the one column
every number comes from, the runs and what each prints, the steps, the
decision table (each row an engine number or a cited rule), the place in the
tree, the homes, the slices, and what the engine lane (Main) owes.

Every number below was measured on 2026-12-19 with the primary binary
(`/home/user/choupo/choupoSolve`, banner commit 41360cebb, NOT the tip of
this tree) on scratch copies of shipped cases, edited as section 10 lists, or
read from a shipped golden `expected` file named with its row.  "Designer's
arithmetic" marks a sum or ratio of mine and is not a claim about the engine.
The design writes no physics and moves no number.

## 0. Bad news first

1. **The engine designs two reboilers, not four.**  The row names vertical
   and horizontal thermosiphon, kettle and forced circulation.  The design
   route (`src/postProcessing/sizing/ShellTubeHX.cpp`) has a KETTLE (a pool
   on the outside of the bundle: `processSide shell;` with `boiling { model
   Rohsenow | Mostinski | Cooper; }`, comment block `:637-660`, vapour space
   `:971-1011`) and a VERTICAL THERMOSIPHON (`processSide tube;` with
   `boiling { model Chen; thermosiphon { inletLine {...} returnLine {...} }
   }`, `:677`, `:866-905`, grammar `:1194-1226`, `:1393-1437`).  A horizontal
   thermosiphon and a pumped (forced-circulation) loop are not routes: the
   Theory Guide says so (`docs/theoryGuide.tex:43545-43547`, "Not modelled: a
   horizontal thermosiphon, subcooled boiling, flow instability, a sump level
   other than the upper tubesheet, the lines' sizing"); the only occurrences
   of "forced-circulation" in `src/` are two cost-curve comments for
   evaporators and crystallisers (`src/postProcessing/costing/Turton.cpp:102,
   :113`).  The chapter compares TWO routes with numbers and NAMES the other
   two as types the engine leaves to the designer (section 8).
2. **No selection rule in the tree carries a source of its own.**  The task's
   rule is that a criterion with no source already in the tree is struck.
   The tree holds the rules in two places and neither cites per rule:
   * `docs/design-heuristics.md:315-316` and its LaTeX twin
     `docs/designGuide.tex:1001-1011`: "prefer shell-side condensation ... U
     800-1500 for organics"; "kettle (U 800-1200) for wide turndown and dirty
     bottoms; thermosiphon (U 1000-1500) cheaper but needs a temperature
     difference above a few degrees and stable circulation; cap the heat flux
     below the critical 30-40 kW/m2";
   * `docs/designGuide.tex:2768-2786` (layout): vertical thermosiphon "the
     common choice for clean service", kettle at grade as the bottoms pump's
     suction vessel, forced circulation for "viscous or fouling bottoms, or
     too little head".
   The guide's only attribution is its closing list of books
   (`docs/design-heuristics.md:757-769`), with no page and no rule-to-book
   map.  What the tree HAS read is equations, not selection criteria: Serth &
   Lestina 2014, secs. 9.2-9.3, 9.5.2, 9.5.6, 10.3.5, 10.5 and Examples 9.1,
   9.7, 10.4 (`docs/theoryGuide.tex:52512-52520`); Chen 1966 p. 326; Palen
   1988, Palen & Small 1964, Mostinski 1963 and Fair 1960 are marked NOT read
   (case headers of `column32_kettle_reboiler_boiling` and
   `column32b_thermosiphon_reboiler`).  **Consequence: every criterion of the
   row that the engine cannot put a number on is struck from the decision
   table until slice S0 reads a source** (section 5; the literature folder is
   not in this session).  The table of section 3 therefore has engine rows
   only, and section 3 says which criteria are empty.
3. **Two of the guide's numbers are contradicted by the engine on this
   column.**  (a) "Critical 30-40 kW/m2": the engine's critical flux here is
   158.6 kW/m2 for the kettle's bundle (331.2 for one tube) and 74.2 kW/m2
   for the thermosiphon (goldens, section 2).  (b) "Thermosiphon cheaper":
   on the same duty the thermosiphon needs 64.59 m2 against the kettle's
   45.14 m2, and the engine's bare-module cost follows the area, 128 126
   against 116 601 EUR.  The page shows the run; the guide's sentence is
   Main's to correct or source (request E6).
4. **The cost cannot rank the two types.**  One purchased-cost curve prices
   every shell-and-tube exchanger (`Turton.cpp:83-85`, K = 4.3247, -0.3030,
   0.1634, selected at `:287` for `shellTubeHX`), on the area alone; the
   weight is 30 kg per m2 of area (`ShellTubeHX.cpp:567-571`).  The kettle's
   enlarged shell (0.997 m against a 0.467 m bundle shell) is sized and
   printed but not priced.  The chapter shows the two costs as "the engine's
   cost of the AREA" and says in one sentence what the curve reads.
5. **The utility in the bill is not always the utility in the design.**
   Measured twice.  (a) Condenser designed on `chilledWater` (62.62 kg/s,
   LMTD 72.30 K, area 30.94 m2): the run's `utilityAllocation` still bills
   `coolingWater`, -1315.09 kW, 31.46 kg/s, 1.894 EUR/h.  (b) Column at
   1.6 bar with the reboiler designed on `steamLP` (LMTD 2.70 K, 603.2 m2):
   the allocation bills `steamMP`, 728.6 kW, 39.34 EUR/h.  The design block's
   `utility` and the allocator's level are two homes of one quantity
   (CLAUDE.md paragraph 2, "one quantity, one value").  Until Main decides
   (request E1) the chapter shows NO utility bill beside a design whose
   utility differs from the allocated one, and the "refrigerant" criterion of
   the row has no cost number.
6. **The reboiler duty of the witness column is a constant-molar-overflow
   remainder.**  The run says so: the column's own envelope reads 772.53 kW
   against the published 679.41 kW (`kpi column25 Q_reboiler_ownEnvelope_kW`
   and `Q_reboiler_kW`, rows 16-17 of both goldens), "the energy the CMO
   approximation does not conserve inside the column, all of it carried by
   the reboiler".  Both routes are designed for the SAME 679.41 kW, so the
   comparison holds; the absolute area is 12 % light of the envelope's duty.
   The page prints both rows and the engine's sentence.
7. **Two case headers state results, and one is contradicted by the run.**
   `column32b_thermosiphon_reboiler/system/postDict` says "Try `returnLine {
   diameter 0.154 m; ... }`: the return line chokes the loop, the circulation
   falls and the exit vapour fraction rises".  Measured: at 0.1541 m the
   engine REFUSES ("the all-liquid Reynolds number in the tubes is 2676,
   below the 3000 at which the tube friction factor of the loop's pressure
   balance starts ... Fewer or narrower tubes, or larger lines").  At
   0.2027 m the sentence holds (circulation 22.26 -> 12.91 kg/s, exit vapour
   fraction 0.0809 -> 0.1395).  `column32_kettle_reboiler_boiling`'s header
   carries result numbers ("h_nb goes from 858 to 2405 W/m2/K and the bundle
   from 116 tubes to 76"), which the builder brief forbids in a header
   (request E3).  The Cooper variant was NOT run by this design.
8. **The condenser's subcooling zone has no shipped witness.**  The grammar
   is in `src/postProcessing/sizing/ColumnSize.cpp:178-235` (`zones ( {name
   condense; to saturatedLiquid; ...} {name subcool; to outlet; ...} )`) and
   the Theory Guide has `sec:condenser-zones` (`docs/theoryGuide.tex:43597`),
   but no `postDict` under `tutorials/` declares `zones (` (searched).  A
   scratch run of the witness column with two zones was refused correctly:
   "the outlet (354.247899 K, the distillate's temperature) is not below the
   overhead's bubble point: there is no subcooling zone to design".  How a
   column declares a subcooled outlet was not found by this design.  The
   subcooler is OUT of the first version (request E4).
9. **Two condenser films are extrapolations and the engine says so.**  A
   vertical condensing film here has Re_film about 2300, above the 1800 the
   run names ("wavy/turbulent film is v2; result is the laminar Nusselt
   extrapolation, NOT clamped"); and every condenser of this binary overhead
   carries "the condensing vapour is a MIXTURE: its vapour-side resistance is
   not credited, so this design is NOT on the safe side".  Both sentences go
   on the page verbatim from the run.
10. **`naturalConvection 250 W/m2/K` is an input**, not a result
    (`ShellTubeHX.cpp:1323-1331`); the page marks `h_nc` as declared.
11. No screen of anything was seen.  The WASM bundle was not run; every
    measurement is native.

## 1. The principle, as rules a builder can check

A type of exchanger is chosen by what each type does with the SAME duty, the
same fluid and the same heating or cooling level; the engine designs each and
prints why one grows, or refuses.

* **RC-1  One column.**  Every number is the column `column25` of
  `steady/distillation/column32_kettle_reboiler_boiling` (the kettle) and of
  `column32b_thermosiphon_reboiler` (the thermosiphon): the two flowsheets
  are equal key for key and only the reboiler's `design {}` block differs.
  A test holds the shared rows equal (`Q_reboiler_kW`, `Q_condenser_kW`,
  `T_sat`, `LMTD`, every condenser row).
* **RC-2  A row of the decision table is an engine number or a cited rule.**
  `source: "engine"` names case and row; `source: "rule"` names a
  bibliography key that exists AND a section recorded as read.  A row with
  neither does not render (a test fails on it).
* **RC-3  A refusal is a result.**  Where the engine does not size an item,
  the page prints the engine's sentence, read from the run's advisory, in
  place of the number.  No text of a refusal is typed in the lesson.
* **RC-4  One knob at a time.**  A comparison moves one key (the heating
  utility, the column pressure, the return-line diameter, the condenser
  type, the orientation) from the base.
* **RC-5  The model is named beside the film.**  Each film coefficient shows
  its correlation and whether an input was declared (`h_nc`, a typed
  `utilitySideFilm 8000`), from the `basis` row.
* **RC-6  No bill beside a design the allocator overrode** (bad news 5),
  until E1 is decided.

## 2. The chapter: `reboiler-condenser-choice`

* Tool id `reboiler-condenser-choice` (not in `registry.ts`: searched, zero
  hits); title "Choose the reboiler and the condenser" (the row's); label
  "Reboiler and condenser"; blurb within twelve words.
* **Place in the tree**: node `distillation`
  (`gui/src/ui/methods/curriculumTree.ts:394-420`), child AFTER
  `column-design` ("Design", `:404`) and before `feed-stage`: `column-design`
  ends with the two duties and a reboiler area on a DECLARED U (its symbols
  `A_r`, `U_r`, `columnDesignLesson.ts:266-276`); this chapter takes those
  two duties and designs the exchangers.  `seeAlso` from the node
  `sizing-selection` (`:534-545`, beside `compressor-choice` and
  `dryer-selection`) and from the heat-transfer node that holds
  `heat-between-two-streams`.  `column-case-study` marks the new homes in its
  utilities step; it is not rewritten.
* Theory Guide: a `\subsection` with `\label{sec:reboiler-condenser-choice}`
  that POINTS to `sec:kettle-boiling` (`:43285`), `sec:thermosiphon-reboiler`
  (`:43424`) and `sec:condenser-zones` (`:43597`) and adds only the
  comparison; `theory:` of the registry entry is the new label.

### The witness, as shipped (goldens)

Column: benzene/toluene, 15 stages, feed on 8, reflux ratio 2.0, distillate
50 kmol/h, 1.01325 bar (`system/flowsheetDict`).  Heating `steamLP` (400.3 K
on the tube-side property row), cooling `coolingWater` (25 to 35 C by its
record).

| row (`equipment column25/reboiler values.*`) | kettle (`column32_...`) | thermosiphon (`column32b_...`) |
|---|---|---|
| `Q_kW` | 679.408 | 679.408 |
| `T_sat` K | 381.514 | 381.514 |
| `LMTD` K | 18.786 | 18.786 |
| `h_boiling` W/(m2 K) | 1384.80 (`h_nb` 857.89, `F_b` 1.4758, `F_c` 0.8963, `h_nc` 250 declared) | 1962.11 (`h_mic` 945.28, `h_mac` 1016.83, `F_Chen` 2.1521, `S_Chen` 0.6226) |
| heating-side film | `h_tube` 8000 (TYPED `utilitySideFilm`) | `h_shell` 9449.89 (computed, Nusselt film on vertical tubes) |
| `U` / `U_clean` | 807.69 / 1089.11 | 906.60 / 1310.32 (`U_sensible` 315.11) |
| `A` m2 / `nTubes` / `tubeLength` m | 45.143 / 116 / 4.877 | 64.589 / 332 / 2.438 |
| `q_flux` W/m2 | 15 173 | 16 158 (inside; 13 474 outside) |
| `q_CHF` W/m2 | 158 584 (`q_CHF_tube` 331 167, `phi_b` 0.4789) | 74 150 |
| `fluxOverCHF` | 0.0957 | 0.1817 |
| `dT_excess` K | 10.957 | 8.235 |
| shell | `kettleShellID` 0.9970 m, bundle `shellID` 0.4671 m, `vapourLoadingOverAllowable` 1.0000 | `shellID` 0.6629 m |
| circulation | the pool | `circulationRate` 22.257 kg/s, `exitVapourFraction` 0.0809, `mdot_tube` (boiled) 1.8012 kg/s |
| sensible zone | none (`T_process_in` = `T_process_out`) | `sensibleFraction` 0.3895, `L_sensible` 0.949 m of 2.438, `dP_sat` 23 946 Pa, `dTdP_sat` 3.439e-4 K/Pa |
| limits | critical flux | `massFluxOverMist` 0.1020, critical flux |
| `cost.purchased` / `cost.bareModule` EUR | 35 441 / 116 601 | 38 944 / 128 126 |

The thermosiphon's pressure balance, as printed (`dP_*` rows, the unit is
the row's own): liquid leg 11.4100 against two-phase static head 3.2078 +
acceleration 1.8686 + friction in the boiling zone 0.7015 + in the sensible
zone 0.0353 + inlet line 2.9182 + return line 2.6786 = 11.4100 (designer's
arithmetic on the six rows; the page sums them in one `page` function and a
test holds the sum to the liquid leg within the row tolerance).

Condenser of both cases (`equipment column25/condenser values.*`): `Q_kW`
-1315.09, `T_process_in` 355.689 (dew), `T_process_out` 354.248 (bubble),
`LMTD` 51.700, `F` 0.9991, `h_shell` 1012.13 (Nusselt, horizontal tubes,
`N_rows` 8, `Re_film` 25.19), `h_tube` 10 266.8 (Gnielinski), `U` 600.46 /
`U_clean` 875.61, `A` 42.614 m2, 146 tubes, `dP_tube` 52.92,
`mdot_utility` 31.46 kg/s, bare module 115 041 EUR.

A third correlation on the same column: `column17_exchanger_design`
(Rohsenow with a declared C_sf) gives `A` 55.262 m2, `U` 661.79, 142 tubes,
`q_CHF` 331 167 at the same LMTD 18.786 (golden rows
`equipment column17/reboiler values.*`).  Three boiling laws, one pool:
45.1 m2 (Mostinski with Palen's factors), 55.3 m2 (Rohsenow).

### The runs beside the witness (scratch; each one key from the base)

| run | one change | kettle | thermosiphon |
|---|---|---|---|
| V1 | reboiler `utility steamLP` -> `steamMP` | LMTD 75.69 K; `A` 7.783 m2, 20 tubes, `U` 1257.8, `h_boiling` 3583.4, `q_flux` 95 197, `fluxOverCHF` 0.287, `dT_excess` 26.57, `kettleShellID` 0.809 against bundle 0.223 m; bare module 95 599 EUR | NOT SIZED: "the design flux 8.088e+04 W/m2 is at or above Palen's critical heat flux of a vertical thermosiphon 7.469e+04 W/m2 -- name a colder heating utility" |
| V2 | column `P` 1.01325 -> 1.3 bar (T_sat 390.10 K, duty 705.2 kW) | LMTD 10.20; `A` 103.52 m2, 266 tubes, `U` 672.2, `fluxOverCHF` 0.063 | `A` 194.74 m2, 1001 tubes, `U` 710.5, circulation 23.60 kg/s, x_e 0.0796, sensible 0.4095 |
| V3 | column `P` -> 1.6 bar (T_sat 397.60 K, duty 728.6 kW) | LMTD 2.70; `A` 603.2 m2, 1550 tubes, `U` 447.8, `dT_excess` 2.08 | NOT SIZED: "the thermosiphon's loop delivers the duty at NO tube count up to 131072 -- either the pressure balance has no root below an exit vapour fraction of 0.98 ..., or the sensible zone takes the whole driving force (a hotter utility, or shorter tubes)" |
| V4 | column `P` -> 0.3 bar (T_sat 345.03 K, duty 581.9 kW) | LMTD 55.27; `A` 10.897 m2, 28 tubes, `fluxOverCHF` 0.264, `kettleShellID` 1.145 against bundle 0.257 m | `A` 16.147 m2, 83 tubes, `fluxOverCHF` 0.838, x_e 0.2378, `massFluxOverMist` 0.618, circulation 6.298 kg/s, `dTdP_sat` 9.111e-4 K/Pa |
| V5 | `returnLine diameter` 0.2545 -> 0.2027 m | -- | circulation 12.91 kg/s, x_e 0.1395, `A` 69.65 m2, 358 tubes |
| V6 | `returnLine diameter` -> 0.1541 m | -- | NOT SIZED: Reynolds 2676 below 3000 (bad news 7) |
| V7 | `boiling { model Chen; }` with `processSide shell;` | NOT SIZED: "`boiling { model Chen; }` is flow boiling INSIDE vertical tubes (a thermosiphon) and the process side is the shell.  Declare `processSide tube;`, or a pool model (Rohsenow, Mostinski, Cooper) for a kettle" | the same sentence from the thermosiphon case with `processSide shell;` |

Every refused run exits 0 with the item listed as not sized and the sentence
"Nothing was substituted -- an assumed value here would be priced into the
capital cost as though it were the author's".  V2-V4 change the column too
(the duty moves with the pressure): the page states the duty of each.  In V3
the allocator bills `steamMP` (bad news 5): no bill is shown.

Condenser runs (the kettle case; the reboiler is untouched):

| run | one change | result |
|---|---|---|
| C1 | `condenser { type partial; }` in the column | `Q_condenser_kW` -888.42 (was -1315.09), `Q_reboiler_kW` 691.10; condenser `T_process_in` 357.778 -> `T_process_out` 355.689 K, `LMTD` 53.49, `U` 612.07, `A` 27.436 m2, 94 tubes, cooling water 21.25 kg/s |
| C2 | `orientation verticalTube;` (vapour still on the shell) | `h_shell` 525.94 (was 1012.13), `U` 379.48, `A` 67.131 m2, 230 tubes, `Re_film` 2296.6 with the engine's WARNING (bad news 9) |
| C3 | `processSide tube;` + `orientation verticalTube;` (coolant on the shell, `shellSide { model Kern; }`) | process film 520.46, coolant film 5126.45, `U` 324.82, `A` 78.806 m2, 270 tubes, `Re_film` 2344.7, same WARNING |
| C4 | `processSide tube;` with `orientation horizontalTube;` | NOT SIZED: "condensation INSIDE horizontal tubes is a stratified or annular two-phase flow, not a falling film, and Nusselt's film does not describe it.  Condense on the OUTSIDE of horizontal tubes (`processSide shell;`) or in VERTICAL tubes" (`ShellTubeHX.cpp:1512-1518`) |
| C5 | condenser `utility chilledWater` | `LMTD` 72.30, `A` 30.939 m2, 106 tubes, 62.62 kg/s, `dP_tube` 366.82 (was 52.92), `h_tube` 18 930.9; the BILL does not move (bad news 5) |
| C6 | `zones ( condense subcool )` | NOT SIZED: no subcooling at a bubble-point outlet (bad news 8) |

The column accepts three condenser types, `total`, `partial`, `decanter`
(`src/unitOperations/distillation/ColumnCommon.cpp:76-121`); the decanter is
a two-liquid split of the condensate (`ColumnDecanter.cpp`) taught by the
azeotropic chapters, and is linked, not run here.

### The steps (nine)

Each step: the question, the engine's numbers with their case and row, the
links.  `{@id|text}` marks go to the homes of section 4.

**1. What the column hands over.**  Two duties and four temperatures, all
results of the column: `Q_condenser_kW` -1315.09, `Q_reboiler_kW` 679.41
(with the own-envelope row 772.53 and the engine's sentence, bad news 6),
the overhead from its dew point 355.69 K to its bubble point 354.25 K, the
pool at 381.51 K.  Nobody types a duty or a temperature
(`ColumnSize.cpp:78-96`).  Marks: `bubble-point`, `dew-point`, `latent-heat`.

**2. The level of the utility and the temperature difference.**  Steam at
400.3 K against a pool at 381.51 K: `LMTD` 18.786 K; cooling water against
the overhead: 51.700 K.  Mark `log-mean-difference`,
`overall-heat-transfer-coefficient`; link to `utilities-heat-quality` for
the levels.  No new number.

**3. The kettle: a pool around a bundle.**  The nucleate coefficient of one
tube (`h_nb` 857.89), the bundle (`F_b` 1.4758), the mixture (`F_c` 0.8963,
`boilingRange` 1.256 K), the convective part declared (`h_nc` 250): 
`h_boiling` 1384.80.  The flux 15.17 kW/m2 against the bundle's critical
flux 158.58 (one tube 331.17 times `phi_b` 0.4789).  The shell: 0.997 m for
a bundle that fits in 0.467 m, because the vapour must leave the surface
(`u_vapour_surface` 0.128 m/s, `vapourLoadingOverAllowable` 1.0000).
NEW HOMES `nucleate-boiling`, `critical-heat-flux`.  Beside it, the same
pool on Rohsenow (column17): 55.26 m2.  The spread between two laws is the
margin a designer takes (RC-5).

**4. The thermosiphon: a loop driven by a density difference.**  The six
pressure terms and their sum against the liquid leg; the circulation 22.257
kg/s for 1.8012 kg/s boiled (ratio 12.36, `page`), so the exit vapour
fraction 0.0809 is a RESULT; the liquid enters subcooled by the head
(rows `dP_sat` 23 946 Pa, `dTdP_sat` 3.439e-4 K/Pa, `T_boilingZone` 385.44
against `T_sat` 381.51 K; how the engine combines them is read from
`sec:thermosiphon-reboiler`, not restated by the designer) and 38.95 % of
the tube only heats it
(`U_sensible` 315.11 against `U_boiling` 906.60); Chen's two terms.  Two
limits: mist flow 0.102 of its bound, critical flux 0.182.
NEW HOME `thermosiphon-circulation`.  Marks: `subcooling`, `vapour-quality`,
`friction-factor`, `reynolds-number`.

**5. Side by side, same duty.**  The table of the witness.  The thermosiphon
has the higher boiling coefficient (1962 against 1385) and the higher U (907
against 808) and still needs 43 % more area (64.59 against 45.14 m2, `page`
ratio): the sensible zone.  The kettle needs a shell twice its bundle.  The
engine's cost of the two areas, with the sentence of bad news 4.  Predict
first: which is larger?

**6. Less temperature difference, more.**  Runs V1, base, V2, V3 as one
chart, area against LMTD on log axes (four points per route, the refused
ones drawn as a named gap): at 75.7 K the kettle is 7.8 m2 at 29 % of its
critical flux and the thermosiphon is refused on its critical flux; at
10.2 K 103.5 against 194.7 m2; at 2.7 K 603 m2 against a refusal.  The
reader moves ONE knob: the heating utility (a word), or the column pressure.
LIVE (section 5, K1).

**7. Under vacuum.**  Run V4 (0.3 bar): the saturation line is 2.65 times
steeper in K per Pa (9.111e-4 against 3.439e-4, `page` ratio), the
thermosiphon runs at 84 % of its critical flux and 62 % of the mist bound
with an exit vapour fraction of 0.238, and the kettle's shell is 1.145 m for
a 0.257 m bundle.  Both are sized; the margins are what moved.

**8. The condenser: where the vapour condenses and how much of it.**  Total
against partial (C1: the duty falls by 426.7 kW, `page`, and the distillate
leaves as vapour; the partial condenser is one more equilibrium stage, by
mark to its home); horizontal against vertical (the base, C2, C3: 1012, 526
and 520 W/(m2 K) and 42.6, 67.1 and 78.8 m2) with the engine's warning at
Re_film about 2300 and its refusal of C4; a colder coolant (C5: area down
27 %, water flow doubled, tube pressure drop times 6.9, `page` ratios; no
bill, RC-6); the mixture warning verbatim.  NEW HOME `film-condensation`.
The decanter by link.

**9. The decision, and what the engine leaves to the designer.**  The table
of section 3, then four named types or duties the engine does not design
(horizontal thermosiphon, forced circulation, the subcooler, a condenser
film above Re 1800), each with the engine's own sentence where one exists.

### Quiz (five) and problems (three)

Quiz, keys computed from the rows: (1) which route has the larger U and
which the larger area, and why; (2) the exit vapour fraction is declared or
computed; (3) which limit refuses the thermosiphon on MP steam; (4) what the
kettle's second diameter is for; (5) which orientation the engine refuses
inside tubes, and its reason.

Problems with worked solutions on rows: (P1) from `Q_kW`, `U`, `LMTD` and
`F` recover `A_required` of both routes (44.777 and 64.510 m2, goldens) and
say why the thermosiphon's is not Q/(U LMTD) with one U; (P2) sum the six
pressure terms and find the term the return line of V5 changed; (P3) LIVE:
raise the column pressure until the thermosiphon is refused and read which
of the two reasons the engine gives.

## 3. The decision table

Each row is rendered only if its `source` resolves (RC-2).

| criterion (the row's list) | kettle | vertical thermosiphon | source |
|---|---|---|---|
| available temperature difference, large (75.7 K) | 7.78 m2, 29 % of critical flux | refused: critical flux | engine, V1 |
| available temperature difference, design (18.8 K) | 45.14 m2 | 64.59 m2 | engine, goldens |
| available temperature difference, small (10.2 K; 2.7 K) | 103.5 m2; 603.2 m2 | 194.7 m2; refused | engine, V2, V3 |
| vaporised fraction | all the boil-up, from a pool | 0.081 of the circulation, a result of the lines | engine, goldens |
| vacuum (0.3 bar) | sized; shell 4.5 times the bundle | sized at 84 % of critical flux, 62 % of mist bound | engine, V4 |
| what the loop needs | nothing | two lines; refused below Re 3000 or with no root | engine, V5, V6 |
| fouling allowance carried | `U_clean` 1089 -> `U` 808 with the declared resistances | 1310 -> 907 | engine, goldens (the resistances are INPUTS) |
| cost | 116 601 EUR for 45.14 m2 | 128 126 EUR for 64.59 m2 | engine, goldens (area only: bad news 4) |
| fouling: which side is cleaned, which type tolerates dirt | EMPTY | EMPTY | struck: no sourced rule (S0) |
| thermal sensitivity (hold-up, wall temperature limit) | `T_wall` 392.47 K | `T_wall` 393.67 K | engine for the wall; the hold-up and the rule are struck (S0) |
| turndown, stability of circulation | EMPTY | EMPTY | struck (S0); the engine names instability as not modelled |
| elevation, the bottoms pump's suction | EMPTY | EMPTY | struck (S0); `docs/designGuide.tex:2768-2786` is unsourced |
| horizontal thermosiphon, forced circulation | not a route | not a route | engine (bad news 1) |

Condenser:

| criterion | result | source |
|---|---|---|
| total or partial | -1315.1 against -888.4 kW; 42.6 against 27.4 m2 | engine, C1 |
| horizontal shell side, vertical shell side, vertical in tubes | 1012 / 526 / 520 W/(m2 K); 42.6 / 67.1 / 78.8 m2 | engine, base, C2, C3 |
| in horizontal tubes | refused | engine, C4 |
| colder coolant | 30.9 m2, twice the flow | engine, C5 (no bill) |
| subcooled reflux | EMPTY | bad news 8 |
| refrigerant level and its cost | EMPTY | bad news 5 |
| decanter | a column condenser type | engine, by link |

## 4. Homes of concepts

Checked against `generated/conceptLinks.json` (118 concepts, 872 links): none
of the ids below exists; mentions counted in the lesson modules today.

| id | step | terms | mentions today |
|---|---|---|---|
| `nucleate-boiling` | 3 | "nucleate boiling", "pool boiling" | 0 modules |
| `critical-heat-flux` | 3 | "critical heat flux" | 0 |
| `thermosiphon-circulation` | 4 | "thermosiphon", "circulation rate" | 1 ("thermosiphon") |
| `film-condensation` | 8 | "film condensation", "condensate film" | 0 |

`partial-condenser` / `total-condenser`: 6 and 10 modules mention them
(`columnSystemLesson.ts`, `columnControlLesson.ts`, `mccabeLesson.ts`,
`ponchonLesson.ts`, `fugLesson.ts`, `equilibriumOrRateBasedLesson.ts`).  The
home belongs to `column-system`, not here: slice K2's first act is to find
the sentence of `columnSystemLesson.ts` that defines them (rule L8) and add
the `defines` there; if no sentence defines them, the home is step 8 of this
chapter and the report says so.

Marked, not moved (homes verified in the generated file):
`overall-heat-transfer-coefficient` (heat-between-two-streams),
`log-mean-difference` (entu), `bubble-point`, `dew-point` (phases-in-contact),
`latent-heat`, `subcooling`, `vapour-quality` (pure-fluid-states),
`reynolds-number`, `nusselt-number` (dimensionless-groups), `friction-factor`
(flow-in-a-line), `six-tenths-rule` is NOT marked (no size exponent is shown).

"Kettle" has 3 modules and "fouling" 13: neither gets a home here (the kettle
is a device, described in step 3; fouling belongs to
`heat-between-two-streams`, whose builder decides).

## 5. Slices

House rules of C747 section 5 and of `docs/architecture/edutools-builder-brief.md`
apply unchanged.  Sonnet builds; reviews are Fable (Opus if Fable is out).

| slice | content | owns | waits |
|---|---|---|---|
| R0 | independent review of THIS document against the code: every `file:line`, the runs of section 10 repeated, the Cooper variant run, the place in the tree | this file | nothing |
| S0 | a reader WITH `~/Choupo-Literature` (Main's side): find one primary or handbook section on the SELECTION of reboiler and condenser types, read it, record book, section and pages in `docs/designGuide.tex` beside each rule of `:1001-1011` and `:2768-2786` it supports, strike or correct the rest (bad news 3), add the `\bibitem` if new | the two guide passages | nothing; the chapter does not wait for it |
| K1 | the chapter, steps 1 to 7: `reboilerCondenserChoice{Lesson,Facts}.ts`, the tool, a generated table of the two goldens (`bin/curate/c588_reboiler_table.py --check`, pattern of `c754_case_study_table.py`), recorded native runs V1-V7 (`c588_reboiler_runs.py`, pattern of `c733_packing_runs.py`, refusal sentences read from the run), live knobs: heating utility (WordOverride on the reboiler's `utility`, occurrence to be measured), column `P` (ScalarOverride in `system/flowsheetDict`, domain 0.3 to 1.6 bar: four points measured native, all exit 0), return-line `diameter` (0.1541 to 0.2545 m: three points measured), each declared in `DOMAINS` of `check_lesson_knob_domains.py` with its corners run; registry, workspace, tree, homes `nucleate-boiling`, `critical-heat-flux`, `thermosiphon-circulation`, Theory Guide subsection, EduTools Guide section, catalogue "read by" of the three cases, BRAIN, BACKLOG progress | the chapter's modules; shared files as C747 3.3 | R0 |
| K2 | steps 8 and 9, runs C1-C5, the decision table with RC-2's test, quiz, problems, home `film-condensation`, the `defines` for the condenser types (section 4), marks in `column-case-study`, `column-design`, `column-system`, the one-number test with `calculated-to-bought` (it reads `column17/condenser`, `calculatedToBoughtMath.ts:45`) and `column-design` | same modules; three neighbour lessons for marks | K1; S0 only for the struck rows (they render when S0 lands) |

Acceptance beyond the nine of C747 and the four of CLAUDE.md paragraph 3:

1. RC-1 to RC-6, each with a test; the report lists every number the reader
   sees with case and row, and every number seen twice.
2. No refusal sentence and no engine number is a literal in the lesson
   module (`check_lesson_typed_numbers`).
3. The chapter after K1 is a complete chapter on the reboiler (lead, limits,
   references, guides); K2 extends it.
4. K1's first act: repeat V1-V7 with the primary binary and report any
   number that differs from section 2 with its cause; and run the three
   knobs' corners on the WASM bundle if the task gives one, else say so.

No new case is needed: every number is a shipped golden or a one-key variant
of a shipped case.

## 6. Requests to Main (engine lane; none is built by this design)

| id | request | why | blocks |
|---|---|---|---|
| E1 | one home for the utility of a column exchanger: the `utility` of its `designRules` block and the level `utilityAllocation` bills are two values (measured: chilled water designed, cooling water billed; LP steam designed, MP steam billed) | bad news 5 | the cost of a coolant or steam level on the page (RC-6) |
| E2 | the kettle's shell in the cost (or a sentence in the `basis` row saying the curve reads the area alone) | bad news 4 | nothing: the page says it |
| E3 | headers of `column32_kettle_reboiler_boiling` and `column32b_thermosiphon_reboiler`: result numbers out of the header; the "try 0.154 m" sentence corrected to what the run does | bad news 7 | nothing |
| E4 | a shipped witness of `zones ( condense subcool )` with a subcooled outlet, and where the outlet temperature is declared | bad news 8 | the subcooler row |
| E5 | decision: are a horizontal thermosiphon and a pumped loop wanted as routes (C565 follow-up) | bad news 1; the row names four types | nothing: the chapter names two as not designed |
| E6 | `docs/design-heuristics.md:316`: "critical 30-40 kW/m2" and "thermosiphon ... cheaper" against the engine's 74 to 159 kW/m2 and its areas on this column | bad news 3 | nothing |
| E7 | the wavy and turbulent condensate film the run calls "v2" | bad news 9 | nothing: the warning is shown |

## 7. Risks

* The WASM bundle may predate C565 or refuse differently: K1's first act.
* A re-record of the two cases moves every number: the table is generated
  and the tests compare rows, not literals.
* S0 may find that the guide's rules have no source the project may cite:
  the struck rows then stay struck, and the chapter is still complete on
  the engine's eight rows.
* The live pressure knob changes the column, not only the exchanger: the
  page shows the duty of each point (section 2), or the reader compares
  areas at different duties.

## 8. What stays out

Horizontal thermosiphons and forced circulation as designs; the sizing of
the two lines; flow instability; internal (stab-in) reboilers; air-cooled
condensers; the vent and the control of a partial condenser (column-control
is the neighbour); the subcooler (until E4); refrigeration cycles (the
`heatPump01` case and its chapter); any rule of practice typed as prose
(they live in the Design Heuristics guide, and render here only by RC-2).

## 9. Decisions (the architect's; R0 may overturn with evidence)

1. One chapter, nine steps, two slices; no new case.
2. Two reboiler routes with numbers; the other two named, not simulated.
3. The decision table renders engine rows only until S0.
4. No utility bill beside an overridden design until E1.
5. The chapter sits after `column-design`.

Rejected alternatives: a tool family of its own (the row decided a chapter);
new cases for the variants (each is one key from a shipped case, and a live
knob or a recorded run shows it); the guide's selection rules typed into the
decision table without a source (bad news 2); a section inside
`column-design` (that chapter ends at the two duties and a declared U, and
nine steps do not fit in it); a section inside `column-case-study` (its
column is the measured splitter, sized on a sibling case, with no
thermosiphon twin).

## 10. The measurement, reproducible

Scratch copies of `tutorials/steady/distillation/column32_kettle_reboiler_boiling`
(K) and `column32b_thermosiphon_reboiler` (T), `source etc/bashrc` of the
primary checkout, `choupoSolve` in the case directory; rows read from
`reports/design/sizing.csv`, refusals from the `[not sized]` lines of the
log, bills from `utilityAllocation` of the result.

| run | edit (one `sed` on the named file) |
|---|---|
| V1 | `system/postDict`, inside the `reboiler` block: `steamLP` -> `steamMP` (K and T) |
| V2, V3, V4 | `system/flowsheetDict`: `P 1.01325 bar` -> `1.3`, `1.6`, `0.3 bar` (K and T) |
| V5, V6 | T `system/postDict`: `returnLine { diameter 0.2545 m` -> `0.2027`, `0.1541` |
| V7 | K: `model Mostinski;` -> `model Chen;`; T: the reboiler's `processSide tube;` -> `shell;` |
| C1 | K `system/flowsheetDict`: `condenser { type partial; }` added to `operation` |
| C2 | K: `orientation horizontalTube;` -> `verticalTube;` |
| C3 | K: condenser `processSide shell;` -> `tube;`, `tubeSide { model Gnielinski; }` -> `shellSide { model Kern; }`, orientation vertical |
| C4 | as C3 with the orientation left horizontal |
| C5 | K: condenser `utility coolingWater;` -> `chilledWater;` |
| C6 | K: the condenser block rewritten as two zones on cooling water |

All runs exit 0.  `heat/reboiler_water_copper` (a flowsheet reboiler unit:
`q_nucleate` 88 997 W/m2, `q_CHF` 1 253 961, `chf_margin` 0.0710,
`dT_excess` 8.63 K, area 1.257 m2) and `heat/condenser01_film_nusselt`
(`h_condensation` 9693.1, `U_overall` 3383.4, `Re_film` 32.4) were run and
read; they are single units on water with declared areas, not design
routes, and the chapter links to them without reading their numbers.

## 11. Review (the designer's own, against the code, 2026-12-19)

* Routes: `ShellTubeHX.cpp:637-660` (kettle), `:677`, `:866-905`
  (thermosiphon), `:1194-1226` (the mismatch refusals), `:2309-2311` (the
  "no tube count" refusal), `:1506-1518` (orientation), `:1323-1331`
  (`naturalConvection`): opened.  Line numbers are of the merged tree at
  3fe7190a5b plus the EduTools branch.
* Condenser types: `ColumnCommon.cpp:76-121`: opened.
* Zones: `ColumnSize.cpp:178-235`: opened; no witness found by
  `grep -rl "zones *(" tutorials --include=postDict`.
* Cost: `Turton.cpp:83-92, :287`: opened; the comment at `:92` on exchanger
  kinds was not read to its end and E2 is worded accordingly.
* NOT verified: the units of the `dP_*` rows (read as printed); the Cooper
  variant; the WASM bundle; any screen; the content of any book (none is in
  this session); `column18_partial_condenser` was not opened (C1 was run on
  the witness column instead, by RC-1).
* The ratios in steps 4 to 8 are the designer's arithmetic and are computed
  again by the page from the rows.

## Independent review (2026-12-19)

Reviewer: an independent general (Opus), on the merged tree at
`4b62712a16` (this branch + `claude/choupo-simulator-new-session-s494v2`),
primary binary `/home/user/choupo/choupoSolve` through
`/home/user/choupo/etc/bashrc`, scratch copies of the two cases under the
session's scratchpad (never under `tutorials/`), every run edited by one
string replacement as section 10 lists.  Rows read from
`reports/design/sizing.csv`, refusals and bills from the log.

**What holds.**  Every `file:line` opened (`ShellTubeHX.cpp:567-571, 637-660,
677, 866-870, 971-975, 1194-1226, 1323-1331, 1393-1437, 1506-1518,
2309-2311`; `Turton.cpp:83-92, 102, 113, 287`; `ColumnCommon.cpp:76-121`;
`ColumnSize.cpp:78-96, 178-235`; `theoryGuide.tex:43285, 43424, 43545-43547,
43597, 52512-52520`; `design-heuristics.md:315-316, 757-769`;
`designGuide.tex:1001-1011, 2768-2786`; `curriculumTree.ts:394-420,
534-545`; `columnDesignLesson.ts:266-276`) says what the design says it
says.  Every number of the witness table, of V1-V7 and of C1-C5 was
reproduced to the printed digits (kettle 45.1434 m2 / 116 tubes / U 807.687;
thermosiphon 64.5885 / 332 / 906.6; V1 7.78335 m2; V2 103.519 and 194.738;
V3 603.209; V4 10.8967 and 16.1471, fluxOverCHF 0.838036, x_e 0.237795;
V5 12.9098 kg/s, x_e 0.139523, 69.6467 m2; C1 -888.416 kW, 27.4363 m2;
C2 525.938, 67.1314 m2, Re_film 2296.64; C3 520.456, 78.8064 m2; C5
30.9388 m2, 62.6235 kg/s, dP_tube 366.822).  All runs exit 0.  Bad news 5 is
confirmed in both forms (C5 bills `coolingWater` 31.4615 kg/s, 1.8937 EUR/h;
the 1.6 bar column bills `steamMP` 39.344 EUR/h for a design on `steamLP`;
at 1.3 bar the bill is still `steamLP`).  The refusal sentences, verbatim
from the runs (each followed by "Nothing was substituted -- an assumed value
here would be priced into the capital cost as though it were the author's."):

* V1 thermosiphon: "the design flux 8.088e+04 W/m2 is at or above Palen's
  critical heat flux of a vertical thermosiphon 7.469e+04 W/m2 -- name a
  colder heating utility."
* V3 thermosiphon: "the thermosiphon's loop delivers the duty at NO tube
  count up to 131072 -- either the pressure balance has no root below an
  exit vapour fraction of 0.98 (the inlet or the return line cannot carry the
  circulation that the vapour rate |Q|/h_fg needs: enlarge it), or the
  sensible zone takes the whole driving force (a hotter utility, or shorter
  tubes)."
* V6 (0.1541 m): "the all-liquid Reynolds number in the tubes is 2676, below
  the 3000 at which the tube friction factor of the loop's pressure balance
  starts (and Chen's convective term is turbulent) -- the circulation is too
  slow for this method.  Fewer or narrower tubes, or larger lines."  The
  header's own value, 0.154 m, gives the same sentence with 2667.
* V7 (both cases): "`boiling { model Chen; }` is flow boiling INSIDE vertical
  tubes (a thermosiphon) and the process side is the shell.  Declare
  `processSide tube;`, or a pool model (Rohsenow, Mostinski, Cooper) for a
  kettle."
* C4: "condensation INSIDE horizontal tubes is a stratified or annular
  two-phase flow, not a falling film, and Nusselt's film does not describe
  it.  Condense on the OUTSIDE of horizontal tubes (`processSide shell;`) or
  in VERTICAL tubes (`orientation verticalTube;`)."

**The Cooper variant (not run by the design).**  `model Mostinski;` ->
`model Cooper;` alone is REFUSED: "`pressureFactor` belongs to `model
Mostinski;`; Cooper's pressure function is its own.  Delete it."  With
`pressureFactor` deleted it is refused again: "`mixtureCorrection Palen;` is
calibrated on the Mostinski correlation and is not conservative on any other
(Serth & Lestina 2014 sec. 9.2.2, Example 9.2 c).  With `model Cooper;` use
`mixtureCorrection ThomeShakir;`."  With both changes it sizes: `h_nb`
2404.58, `F_c` 0.970874, `F_b` 1.40639, `h_boiling` 3533.27, `U` 1251.56,
`A` 29.5767 m2, 76 tubes, `q_flux` 23 511.6, `q_CHF` 201 255,
`fluxOverCHF` 0.1168, `kettleShellID` 0.935 m.  The header's "858 to 2405
W/m2/K and the bundle from 116 tubes to 76" is therefore TRUE, but its
instruction ("Try it here, with `mixtureCorrection ThomeShakir;`") omits the
deletion of `pressureFactor` and, followed as written, meets a refusal.

**The selection-rule claim (bad news 2).**  Verified: `docs/designGuide.tex`
holds zero `\cite` (grep count 0); the reboiler and condenser sentences of
`design-heuristics.md:315-316` and `designGuide.tex:1004-1011, 2770-2786`
carry no attribution; the guide's book list (`design-heuristics.md:757-769`)
maps no rule to a book.  Two further unsourced rule sites the design does not
name: `design-heuristics.md:807` and `designGuide.tex:4230` ("Kettle/
thermosiphon reboiler; shell-side condenser ... U_cond 1000-3000 W/m2K;
dT_min 5-10 C").

### S1 (blocks building)

None.  The engine facts, the witness and the runs stand; K1 can start.

### S2 (must be corrected in a slice)

1. **The return-line knob cannot be a `ScalarOverride` as the case is
   written.**  `applyScalarOverride` (`gui/src/case/methodRun.ts:153-157`)
   matches `^[ \t]*<key>[ \t]+<number>...;` at the START of a line; in
   `column32b_thermosiphon_reboiler/system/postDict:114-115` both `diameter`
   keys sit inside one-line blocks (`returnLine  { diameter 0.2545 m;
   equivalentLength 15.24 m; }`), so the override finds zero matches and
   throws.  K1 must either rewrite the two line blocks over several lines in
   the shipped case (a change to a case's inputs: re-record that case, reach
   = that case) and then use `occurrence 2`, or drop the knob to the recorded
   runs V5/V6.  The other two knobs are posable: the column `P` is unique at
   line start in `system/flowsheetDict:53` (`unit: "bar"`), and the heating
   utility is a `WordOverride` on `utility` with `occurrence: 2` (the
   condenser's `coolingWater` is occurrence 1) in both cases.
2. **V1's kettle cost is an extrapolation and the run says so.**  The
   `validity` WARNING "size A = 7.783 is OUTSIDE the correlation range [10,
   1000] -- cost EXTRAPOLATED" is not in the design; step 6 and the decision
   table must carry it beside the 95 599 EUR (or not show that cost).
3. **The pressure knob moves the trays, not only the exchanger.**  At 1.3 bar
   the run warns "1 tray(s) weep", at 1.6 bar "5 tray(s) weep" (both cases).
   Risk 4 names only the duty; the page must print the column's own warning
   at those points, or the knob's domain must stop where the column stays
   sound (`check_lesson_knob_domains` domain reason).
4. **E2 is already answered by the engine.**  The kettle's `basis` row reads
   "the kettle shell is SIZED for vapour disengagement ... and is NOT what is
   costed (the cost is the bundle shell's)".  Bad news 4 and E2 should quote
   that sentence (RC-3: the engine's text, not the designer's), and E2 drops
   to nothing.
5. **E3 widens.**  Besides the "0.154 m" sentence, the kettle header's "Try
   it here, with `mixtureCorrection ThomeShakir;`" is refused as written
   (`pressureFactor` must go too).  If the chapter shows the Cooper point
   (recommended: it makes "three laws, one pool" 29.6 / 45.1 / 55.3 m2, the
   spread step 3 is about), its recorded run carries both edits.
6. **`DOMAINS` declares numeric knobs only** (`check_lesson_knob_domains.py`
   reads `min:`/`max:`); the heating-utility word knob has no domain row.
   K1 must list its words (steamLP, steamMP, and steamHP only if run) and
   test each corner, not cite the gate for it.

### S3 (nits)

* Bad news 2 omits the two further unsourced rule sites above; S0 should
  cover them.
* The node intro of `distillation` and of `sizing-selection` type no count,
  so no prose count moves; the decision table's "`T_wall`" rows are
  goldens, keep them generated like the rest.
* V1 row: `h_nb` 3102.53 and `mdot_utility` 0.34124 kg/s are printed too;
  harmless.

### Architect's decisions needed

1. Return-line knob: reformat the shipped thermosiphon case (re-record) or
   keep V5/V6 as recorded runs only.
2. Pressure knob domain: 0.3-1.6 bar with the weeping warning shown, or a
   narrower domain where no tray weeps.
3. Whether the Cooper point (29.6 m2) enters step 3.
4. E1 (one home for the utility of a column exchanger) stays the engine
   lane's; RC-6 holds meanwhile.

## Architect's decisions on the review (2026-12-19)

1. The return-line diameter is NOT a live knob: V5/V6 stay recorded runs (no
   case is reformatted for a knob).  Live knobs: the heating utility (a word
   override, occurrence 2) and the column pressure.
2. The pressure knob's domain is the range in which no tray weeps, measured
   by K1 on scratch and declared in DOMAINS with that reason; the 1.3 and
   1.6 bar rows of the table stay as recorded runs with the weeping count
   shown beside them.
3. The Cooper point ENTERS step 3 as a recorded run, with the engine's two
   refusal sentences quoted before the run that sizes (a model word drags its
   companions: that is the lesson).
4. V1's kettle cost is shown with the engine's own extrapolation warning.
5. The decision table carries engine rows only; a rule of the guides with no
   source is not on the page (S0 stays open for a reader with the literature).
6. E1, E3 (widened to the Cooper instruction), E4-E7 go to Main; E2 is
   answered by the engine's `basis` row, which the page quotes.

Order: K1 (steps 1-7) then K2 (steps 8-9, table, quiz, problems), one builder.
