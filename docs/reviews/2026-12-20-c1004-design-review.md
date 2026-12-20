# C1004 design review -- turbine and compressor in a 3D cut-away, stage by stage

Kind: INDEPENDENT REVIEW of `docs/design/c1004-turbine-compressor-stages-3d.md`
at `81d036160b` (branch `claude/choupo-simulator-new-session-s494v2`).
Date: 2026-12-20.  The design was read against the code of that commit; the
runs below were made with the primary checkout's `choupoSolve` on scratch
chains in a temporary directory (a throwaway generator over copies of
`compressor01_air`, `turbine01_air`, `rankine05_condensing_cycle`).  Nothing
here is a golden.  The design itself was not edited.

Verdict: the idea is sound and the measured numbers are right.  Two things
block the build as written (findings 1 and 2); the rest are changes to make
before slice 1 is briefed.

## A. What was reproduced

All runs exit 0 with the five laws HOLDS unless said otherwise.

| claim of the design | design | this review | |
|---|---|---|---|
| compressor, one unit 1 -> 16 bar, eta 0.85: T_out, W | 705.99 K, 12.253 kW | 705.99 K, 12.253 kW | equal |
| the same at eta 1 | 646.85 K, 10.415 kW | 646.85 K, 10.415 kW | equal |
| compressor chain of 4: T_out per stage | 374.45, 469.34, 585.98, 727.23 | the same | equal |
| compressor chain: W per stage, sum | 2.234, 2.804, 3.509, 4.370; 12.918 | the same; boundary `W_shaft_kW` 12.9179 | equal |
| stage isentropic works (KPI `W_isen_kW`), sum | 1.899, 2.383, 2.983, 3.715; 10.980 | the same | equal |
| preheat factor, overall efficiency | 1.054, 0.806 | 10.980/10.415 = 1.0542; 10.415/12.918 = 0.8063 | equal |
| intercooled to 298.15 K: stage W, sum, cooler | 2.234 each, 8.938, 2.235 kW | 2.234 each, boundary 8.9376, coolers 2.2346 each | equal |
| turbine 16 -> 1 bar from 1200 K, one unit, eta 0.85 / 1 | 683.23 K, 16.899; 586.37 K, 19.881 | the same | equal |
| turbine chain: T_out, W per stage, sum | 1038.89, 897.35, 772.32, 662.12; 5.401, 4.670, 4.026, 3.457; 17.554 | the same; boundary 17.5542 | equal |
| reheat factor, overall efficiency | 1.039, 0.883 | (6.354+5.495+4.736+4.067)/19.881 = 1.0388; 0.8830 | equal |
| `dS_gen` of the compressor stages | 0.9095 to 0.9146 J/(mol K) | 0.90950, 0.91103, 0.91351, 0.91460 | equal |
| steam chain of 4 from 80 bar, 773.15 K to 0.1 bar: stage 2 condenses, stage 3 refuses | V/F 0.9947 at 404.68 K, 2.8284 bar; "the feed (stream 's2') is not a vapour (vapour fraction 0.994714 ...)", exit 2 | word for word, exit 2, laws NOT JUDGED (RUN_REFUSED) | equal |
| heater refuses without `Q` | "Heater: must specify 'Q'" | `Heater.cpp:91` | equal |

No number differed.  Three things the design does not say were seen in the
same runs and are used below:

* The compressor chain's first law does not close to the digits shown:
  `H_products - H_feeds` = 12.9195 kW against `W_shaft_kW` 12.9179 kW
  (`residual_kW` -0.00165, 0.013 %; per stage 0.0002, 0.0005, 0.0010, 0.0000 kW
  in `energyBalance_byUnit.csv`).  The turbine chain closes to 1e-14.
* The entropy made in compressor stage 1 has two values in one run: KPI
  `dS_gen` 0.90950 J/(mol K) and the ledger's `S_gen_W_per_K` 0.90900 W/K at
  1 mol/s (the ledger also prints `S_gen_without_implied_heat_W_per_K`
  0.90950).  In the turbine chain the two agree.
* A chain needs a `0/` state file for every interstage stream (the run is
  refused otherwise: "0/ COMPLETENESS violated ... MISSING 0/s1"), and the
  copy of `rankine05` needs `tearStreams ( condensate );` removed from
  `system/solverDict` ("UNKNOWN TEAR").

## B. File:line claims

Checked and right: `IsentropicCore.H:65-74`, `:79-94`, `:122-131`;
`IsentropicCore.cpp:360`; `Turbine.cpp:64-78`, `:81-84`, `:86-95`, `:96-100`,
`:106-111`, `:186-201`, `:202-204`, `:207-238`, `:243-266`, `:275-289`;
`Compressor.cpp:67-83`, `:100-101` (the test is on 102), `:143-145`,
`:218-221`, `:227-241`, `:249-257`; `Compressor.H:104-106`;
`PhaseChanger.cpp:286`, `:421-422`; `curriculumTree.ts:172`, `:403-404`;
`rankineCycleFacts.ts:100-104`, `:173-174`; `rankineCycleLesson.ts:241-255`;
`ExperimentFrame.tsx:38`, `:59`, `:96`; `glass3dParts.ts:48`, `:85`;
`Throttle3D.tsx:15-20`; `throttleScene.ts:42`; `registry.ts:532`;
`sec:turbine-pout` (`theoryGuide.tex:39717`), `sec:compressor-design`
(`:40187`), `sec:rotating` (`userGuide.tex:2068`); no `surge`, velocity
triangle, degree of reaction or stage loading under `src/`.

Drifted (finding 16): `Turbine.cpp:122-123` is `:125-126`; `:150-151` is
`:154`; `:172-173` is `:175`; `IsentropicCore.cpp:426` is not a door call
(the PH calls are at `:451` and `:468`).

## C. Findings

### 1. S1 -- the overall efficiency and the two factors cannot follow the live knobs

Evidence: section 4.2 makes stage efficiency, overall ratio and inlet
temperature LIVE overrides of the four-stage case; section 5.1 says the
whole-machine reference (one unit over the overall ratio, at eta 1) "is not a
second unit of these cases: it is a row set of the recorded table"; sections
4.3 (experiments 1 and 2) and 5.3 show the overall efficiency and the reheat
and preheat factors.  Both need the isentropic work of the WHOLE machine at
the knob's values (10.415 kW and 19.881 kW at the defaults), and the recorded
table holds it at the defaults only.  Off the defaults the page would have to
compute an isentropic expansion itself (forbidden) or show a factor built on
a stale denominator.

Change: the reference is a unit of the shipped case.  Each of `stages01`,
`stages03` (and `stages04`) carries a twin feed and one more unit, `whole`, on
the same overall `P_out` with `eta 1`; the knobs write the same value to both
feeds and to `whole`'s `P_out`, and the efficiency override addresses
occurrences 1..N only.  Its `W_isen_kW` (compressor) or `W_gen_kW` (turbine)
is the denominator, an engine number of the same run.  One home is kept: the
recorded N = 4 rows are that case's own run.  If the plant boundary work of
the case is to stay the machine's, publish the chain's sum from the stage
KPIs (finding 3) and say so in the README.

### 2. S1 -- E1 is not small and its specification misses the acceptance contract

Evidence:
* The inlet rule is the unit's declared acceptance, not a line in the
  turbine: `UnitAcceptance.H:104-112` holds two booleans (`liquid`,
  `vapour`); "vapour only refuses any liquid (vf < 1)".  A "two-phase above a
  minimum vapour fraction" is new grammar of the acceptance contract, used by
  every unit's pre-solve judgement of an authored inlet.
* Gates pin today's rule and would go red: `check_unit_acceptance.py:955-975`
  arm (o) "turbine / compressor are not vapour-only", arm (n) and sabotage
  S10 (`:187-189`, `:883-892`); `check_pure_fluid_phase_asked.py:57-68` arm
  (e) READS `Turbine.cpp` and requires both inlet calls to carry
  `DensityPhase::Vapour` (`Turbine.cpp:125-126`), which E1 replaces.
* Generated text follows the declaration: `docs/ai/unit-ops.md:1208-1219`
  (from `--describe-units`), the rankine chapter's limit `wet-inlet`
  (`rankineCycleLesson.ts:249-255`) and the "tenth of a kelvin" rule of its
  sources (`rankineCycleFacts.ts:110`).
* The design leaves the default of `minInletQuality` open.  Any default
  below 1 changes what every one of the 18 flowsheets with a turbine accepts.

Change: E1 is an architecture item (designer, reviewer, slices: CLAUDE.md
section 1), briefed with these points fixed:
(a) default `minInletQuality 1` -- today's behaviour, no shipped case and no
golden moves; `stages04` declares its own value; a liquid stays refused;
(b) a dry inlet keeps `H_real` / `S_real` with `DensityPhase::Vapour` bit for
bit (the wet branch is entered only when the resolved vf < 1), so arm (e) is
extended, not removed;
(c) the wet inlet is priced by the function the energy report already uses
for that stream (`flashState::hOfState` / `sOfState` on the stream's state;
for a pure fluid the state is (P, vf), since (T, P) names none on the
plateau), not by a second formula inside the turbine: one home;
(d) the acceptance struct gains the clause, `--describe-units` prints it,
`check_unit_acceptance` gains an arm (wet inlet above the declared minimum
runs, below it refuses, a liquid refuses) with its sabotage;
(e) the compressor is NOT changed;
(f) witness as the design says, plus: stage 3's `H_in` equals stage 2's
published `H` of `s2` (the defect E1 exists to avoid is the 0.5 % of latent
heat hidden when a wet stream is priced as vapour).
Until E1 is designed, slice S4 has no date; the chapter must not wait for it
(finding 12).

### 3. S2 -- sums shown to the reader have an engine home; use it

Evidence: the design sums the four stage works on the page ("one function,
marked `page`").  The engine prints the same quantity:
`globalEnergyBoundary/W_shaft_kW` = 12.9178736617 (chain), 8.93761223558
(intercooled), -17.5542317507 (turbine); the cooler duties are `Q_heat_kW`
-6.7037715518.

Change: total shaft work and total cooler duty are read from the boundary
row; the page's own sum of the stage KPIs is a hand check held equal by a
test.  (With the `whole` unit of finding 1 in the same case the boundary sum
would include it: then keep the reference on its own shipped case run with
the same overrides, or accept the page sum and tag it; decide in the brief,
not in the builder.)  What stays page arithmetic, each tagged `page` and in
ONE function: the sum of stage isentropic works, the two factors, the overall
efficiency (quotients of engine numbers of one run).  That is the project's
practice (`origins: ["engine", "page", ...]`) and is acceptable; no state
function may be evaluated in TypeScript.

### 4. S2 -- entropy made per stage: two homes, two values

Evidence: section 4.1 puts KPI `dS_gen` on the stage card and draws the h-s
line from the ledger's `S_out`.  Compressor stage 1: KPI 0.90950, ledger
`S_out - S_in` = `S_gen_W_per_K` 0.90900 (run above); the reader sees a step
on the diagram that is not the number on the card.

Change: one home, the ledger (`S_in`, `S_out`, `S_gen_W_per_K`,
`entropyBalance_byUnit.csv`), on card, diagram and text; the KPI `dS_gen` is
not shown.  Add both to `check_one_number` for the three cases.

### 5. S2 -- the compressor chain's energy residual shows at the digits displayed

Evidence: 12.9195 kW (stream `H`) against 12.9179 kW (work), run above; cause
`IsentropicCore.cpp:263` and `:385` (T(H) tolerance 1.0 J/mol off the door;
1e-3 on the pure route, 1e-9 on the mixture door).  The README hand check of
5.1 ("sum of stage works = H_in - H_out of the chain") and the `BalanceStrip`
would show 12.918 against 12.920.

Change: the hand check is written against the engine's own
`residual_kW` / `residual_pct` row and its band (0.5 %), the strip prints
that residual as an engine number, and the h-s line uses stream `H` only (not
`H_in + W`).  Tightening the tolerance moves the last digits of all 43
flowsheets with a compressor: a separate backlog item, not part of C1004.

### 6. S2 -- "preheat factor" and "reheat factor" have no source in hand

Evidence: section 3 (V1) says no turbomachinery text was read; `grep -i
"reheat factor\|preheat factor"` over `docs/` and `gui/src/` finds the design
only; S2 creates homes `reheat-factor` and `preheat-factor` and a Theory
Guide section "sources by existing `\cite` keys".  No existing key covers
them.  The reheat factor (sum of stage isentropic drops over the machine's
isentropic drop, above 1) is standard.  The compressor's ratio is named
differently across texts and some define a factor the other way up; this
reviewer could not open a text to settle it.

Change: before S2, one primary text read IN HAND for each definition, with
page: the reheat factor and the small-stage (polytropic) efficiency of both
machines (candidates: Dixon and Hall, Fluid Mechanics and Thermodynamics of
Turbomachinery, chapter 1; Saravanamuttoo, Rogers and Cohen, Gas Turbine
Theory, the chapter on shaft power cycles); equal pressure ratios as the
minimum-work split of intercooled compression (an undergraduate
thermodynamics text, e.g. Moran and Shapiro, or Smith, Van Ness and Abbott);
the moisture loss rule (Baumann, 1921, through a text that states it).  If
the compressor ratio has no agreed name in the text read, the chapter states
the ratio and does not name it; no home `preheat-factor`.  The page counts
are for the architect to verify: they are from memory here.

### 7. S2 -- the equal-ratio rule: acceptable as a spec writer, with one home

Judgement asked: is the `page` function `P_k = P_in r^(k/N)` acceptable or
should the case carry it?  It writes an INPUT (as a slider writes a number)
and the readout is the engine's `ratio`; that is acceptable.  The defect is
that the rule would live in three places: the shipped case's literals (2, 4,
8, 16 bar), the Python generator of 5.2, and the TypeScript function, with a
test demanding the live N = 4 run equals the recorded row.

Change: (a) the generator records the `P_out` it wrote in every row; (b) the
TypeScript function is held to those rows by a test (the generator is the
home); (c) at the case's own ratio the knob writes nothing (the rule of
`glassColumnKnobs.ts`); (d) the equality "live N = 4 against recorded N = 4"
is on the band of its kind of number, not bit-equal (WASM against native,
BRAIN C384).

### 8. S2 -- intercooling: the optimum split is missing, and it is the lesson

Evidence: experiment 3 only switches coolers on at equal ratios; the page
rule hides the reason equal ratios are chosen.  Measured here, two stages
1 -> 16 bar, eta 0.85, cooled to 298.15 K, by interstage pressure: 2 bar
10.490 kW, 3 bar 10.007, 4 bar 9.907, 6 bar 10.106, 8 bar 10.490 kW: the
minimum is at sqrt(1 x 16) = 4 bar and the curve is symmetric in the ratio.

Change: one more experiment on a recorded sweep of a two-stage intercooled
chain (rows of the generated table): predict the interstage pressure of least
work, read the engine's curve.  State with it that "every stage returns to
the first one's work" holds because the package is an ideal gas cooled to the
inlet temperature (dry air: no condensate in the coolers, a limit).

### 9. S2 -- the steam bench needs two limits it does not name

Evidence: the limits of 4.3 say "moisture changes no efficiency".  After E1
the chain is an EQUILIBRIUM wet expansion with a constant stage efficiency.
In a real machine the steam supersaturates and condensation starts below the
saturation line (the Wilson line), and wet stages lose efficiency (Baumann:
about one per cent per per cent of mean moisture).  Experiment 4 asks "where
does the steam start to condense" and answers with the first stage whose
exhaust is wet, which depends on how the pressure was split (stage 2 of 4
here).

Change: experiment 4 reads the PRESSURE at which the expansion line crosses
saturation, bracketed between two stage exhausts and narrowed by the recorded
N = 12 run, and says the stage number is a property of the split; the two
limits are written with their source (finding 6).  For a wet stage
`T_out_isen` equals `T_out` (both on the plateau: 318.96 K in the one-unit
run), so the card shows the isentropic quality or enthalpy there, not two
equal temperatures (needs E2-like output: the isentropic `vf`; add to the
request).

### 10. S2 -- E2 and E3 reach every rotating case; land them with E1, once

Evidence: 18 flowsheets carry a turbine and 43 a compressor; `expected`
files pin KPI rows by name (`turbine01_air/expected:10-14`).  A new KPI
changes what every one of those runs prints.  E3 also has an unstated
surface: on a wet outlet the volume is that of the two phases
(`vf v_g + (1 - vf) v_f`), on the state the outlet is priced on, and a pure
phase's `v` goes through `ThermoPackage::purePhase` (CLAUDE.md section 6).

Change: E2 (`W_isen`, `W_isen_kW` on the turbine; add the isentropic outlet
`vf` for a pure fluid) and E3 are specified as above and landed in one engine
slice with one reach statement (the rotating cases plus every flowsheet with
either unit), not as three landings.  Drop the fallback "the page divides
`W_gen_kW` by `eta_isen`": until E2, the turbine's isentropic work is read
from the `whole` unit and the stage bars show real work only.  E3 is not
needed by any experiment; it may wait.

### 11. S2 -- the h-s line is in flows, the reader expects specific values

Evidence: section 4.1 draws "the h-s line ... from the stream `H` and the
ledger's `S_out`": those are kW and W/K.  A steam student compares with a
Mollier chart in kJ/kg and kJ/(kg K) (the anchors of `rankine05` are in those
units); dividing by `F_mass` on the page is one more page step repeated for
every point.

Change: the generator writes specific `h` and `s` per station into the table
from the engine's rows (one division, in the generator, recorded); the live
run uses the same one function in `machineStagesFacts.ts`, tagged `page`, and
the axis says which.  The datum of `H` (elements) is named on the axis.

### 12. S2 -- slices S1 and S2 are each two slices; go-live must not hang on E1

Evidence: S1 = three cases with goldens, READMEs, manifests, the generator
with `--check` and `REUSE.toml`, the table, the facts module with tests, the
catalogue, the Tutorials Guide, the capability file and a User Guide
paragraph.  S2 = lesson, tool, SVG strip, h-s line, knobs with domains, four
experiments, quiz, problems, limits, four homes, a Theory Guide section and
an EduTools Guide section.  Neither fits about 60 tool calls.  S4 bundles the
steam bench with the chapter going live.

Change: S1a cases, goldens, READMEs, catalogue, capability file, User Guide;
S1b generator, table, facts and tests (needs the `0/` seeds and, for steam,
the tear removal noted in A); S2a lesson text, homes, Theory Guide section
(CLAUDE.md section 3: label, source, validity; the `turbine` and `compressor`
Theory links stay on their own sections, which is right since no block is
new); S2b the tool with the SVG strip and knobs; S3 the glass scene; S3b
go-live (tree, counts, references, BRAIN, BACKLOG) with the steam bench named
as a limit; S4 steam after E1, whenever it lands.  Each brief lists the four
items of section 3.

### 13. S3 -- knob domains after E1 and with eight overrides

The steam knobs (superheat, ratio) can drive an inlet below `minInletQuality`
or put the exhaust above the moisture advisory: the declared domain of each
knob must be measured, as the glass column's were.  Eight scalar overrides in
one live run (four `eta`, four `P_out`) are untried (the design says so):
measure it in S2b before the knobs are designed around it, and measure the
WASM time of the five-unit run.

### 14. S3 -- experiment 1 compares machines at different temperatures

The compressor starts at 298.15 K and the turbine at 1200 K.  For an ideal
gas the two factors depend on the ratio, the stage count and cp/R, so the
comparison is fair, but cp of air moves between 300 and 1200 K; one sentence
in the limits.

### 15. S3 -- the generator's scratch copies

Section 5.2 "rewrites the unit list": it must also materialise a `0/` file
per stream and write a `flowsheetDict` header that carries no result number
(`check_header_numbers` reads shipped cases only, but the scratch copy
inherits `compressor01_air`'s description, which then appears in
`summary.json` as "10 kW shaft, eta 0.75" on a 16 bar chain: rewrite it).

### 16. S3 -- line citations to correct in the design

`Turbine.cpp:122-123` -> `:125-126`; `:150-151` -> `:154`; `:172-173` ->
`:175`; `IsentropicCore.cpp:426` -> `:451` and `:468`; `Compressor.cpp:100-101`
-> `:101-102`.

## D. Answers to the six questions

(a) Numbers computed in TypeScript: the equal-ratio split (an input:
acceptable with finding 7); sums, the two factors and the overall efficiency
(quotients and sums of engine numbers: acceptable when tagged, sums moved to
the boundary row where one exists, finding 3); `W_gen/eta` (drop, finding
10); specific h and s (finding 11).  As written, the live knobs would have
forced a state calculation or a stale denominator (finding 1): that is the
one forbidden case.

(b) One quantity, one value: entropy made (finding 4), chain work against
the enthalpy rise (finding 5), the pressure split (finding 7).

(c) Physics: right.  Overall efficiency below the stage's for a compressor
and above it for a turbine, the factors above 1, the limit with many stages
being the polytropic view, and the equal-ratio optimum (measured, finding 8)
all hold on the engine.  Missing: the sources (finding 6), the optimum as an
experiment (8), the wet-steam limits (9).

(d) E1 is right in physics and wrong in size and specification (finding 2);
with default 1 nothing shipped moves.  E2 and E3 are small in code and wide
in reach (finding 10).

(e) Not as sliced (finding 12).

(f) Overreach: none; V1 is rightly outside.  Missing: findings 1, 8, 9.
