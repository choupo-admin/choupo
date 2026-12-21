# C656 -- where logic reaches, the hammer need not: what a run proves, what it assumes, and where the band breaks

Design, 2026-12-19.  Item C656 of `BACKLOG.tsv` (Vítor, 2026-12-08, "onde
chega a lógica não precisa de chegar o martelo ... isto até dava um EduTool
introdutório"): an introductory chapter on what logic guarantees (mass,
element and energy balances, the second law, the phase rule, the checks the
engine prints on every run), what only a measurement gives, how far an
assumed efficiency and correlations carry a prediction (about +/-20 %), and
where that band breaks (the wrong number of phases from bad parameters, near
the critical point, electrolytes outside their range).  Vítor's page rule:
plain language, schemes, "the tricks nobody tells".  The row's purpose: the
page that says what can and cannot be asked of a simulator; the MinMax
validation (BRAIN, "Validation overall") explained to a beginner.

This design decides: one chapter, its place, its steps, the run behind every
claim, the cases to build, the slices and the requests to Main.

Every number below was measured on 2026-12-19 with the primary binaries
(`/home/user/choupo/choupoSolve`, `choupoProps`; banner commit 41360cebb, NOT
the tip of this tree, 1ee2cacc99) on scratch copies outside `tutorials/`
(recipes in section 10), or read from a shipped golden `expected` file named
with its row.  "Designer's arithmetic" marks a ratio the designer computed.
The design writes no physics and moves no number.

## 0. Bad news first

1. **"About +/-20 %" is not a number the engine holds, and the measurement
   does not support it as a band.**  What the runs give: an assumed turbine
   efficiency of 0.70 where 0.85 is true moves the shaft work by -17.6 %
   (16.005 against 19.435 kW, designer's arithmetic); two tube-side
   correlations 14 % apart in Nusselt number move an exchanger's duty by
   2.2 %; the packing correlations of C733 sit between 7.5 % and 74 % from
   the measured points; a pair parameter 30 % off moves a decanter's product
   by +91 %.  The error of an assumption is NOT a constant of the trade: it
   is what the flowsheet's logic makes of it.  The chapter teaches that, with
   the four numbers, and quotes Vítor's "about 20 %" for the one case where
   it holds (the efficiency), not as a rule.  Decision D3.
2. **The phase rule is not a verdict of the engine.**  `reports/laws/
   summary.csv` judges five laws: `mass`, `elements`, `energy`, `secondLaw`,
   `exergy` (measured on three cases).  A phase-rule verdict is planned
   (C639, named in the row of C657) and absent from `src/` (searched:
   "phase rule" occurs in three unit files as comments).  The chapter COUNTS
   the phase rule on the page for its two-liquid case and links
   `{@phase-rule|...}`; it shows no engine verdict for it (request N1).
3. **The energy verdict is often `NOT_JUDGED`.**  `vlle01_waterButanol`:
   "no unit declares an energy duty; so no first-law closure is claimed"
   (`EnergyBalanceReport.cpp:882`); the sized exchanger `hxWorkflow2_rate_
   designed`: `energy ... NOT_JUDGED` as well.  This is honest and it is a
   teaching point (step 6: a verdict has three values), but a beginner's
   chapter that promises "the energy balance always closes" would be false on
   two of its own four cases.  The claim is made on `rankine05_condensing_
   cycle`, where `energy` is `HOLDS` on 4 of 4 units.
4. **The certificate proves the wrong answer, by design, and the page must
   say so in one sentence a beginner can read.**  With the UNIQUAC pair of
   `vlle01_waterButanol` scaled by 0.5 the engine returns ONE liquid and
   prints "liquids PROVEN STABLE ... proven for the model and parameters as
   stored" (`StabilityCertificate.cpp:316`).  The mathematics is proven; the
   mixture has two liquids.  This is the centre of the chapter, and it is
   also the easiest sentence to misread as a defect of the engine.
5. **Second law and energy are `ALARM`, not `GROSS`.**  The summary's
   severity column says so; a violation does not stop a run.  And an
   efficiency above one is refused at the INPUT ("Turbine: eta must satisfy
   0 < eta <= 1 (got 1.100000)", `Turbine.cpp:99`, exit 2), before any
   entropy is counted.  The page says which of the two it shows.
6. **The mass verdict of the steam cycle is `NOT_APPLICABLE`** ("closed
   cycle; the per-unit balances carry the verification").  The process
   closure "100.000 %" is shown on the tank and the decanter, not on the
   cycle.
7. **Near the critical point the tree has no shipped case with a reference
   beside a model.**  The exhibit of step 8 is the new case of C666's slice
   K0a (`eosLadder01`); this chapter depends on it and on request N1 of C665
   (a molar-mass key) for densities on one basis.  If N1 is late, step 8
   ships with the count of density ROOTS only (two against one), which needs
   no molar mass.
8. **"Casting out nines" has no single name in the engine.**  The log calls
   them `[laws]`, the file `reports/laws/`, BACKLOG "provas dos nove" (C532,
   C657).  The page uses the engine's word, "laws", and gives the Portuguese
   expression once, in the lead, as Vítor's (D4).
9. Not run or seen by the designer: any screen; the WASM engine on the
   damaged copies; `tank01_two_feeds` (its numbers are `process-
   formulation`'s and are read, not re-measured); the panel of C657b (not
   built).

## 1. The principle, as rules a builder can check

Two kinds of sentence come out of one run.  "The balances close" is proven
for ANY input.  "The split is 41 kmol/h" is as good as the parameters.  The
page never lets the first kind lend its certainty to the second.

* **L-1  Every sentence on the page is tagged.**  `proves` (a law's verdict,
  an identity, a certificate: true whatever the parameters), `assumes` (an
  efficiency, a correlation, a pair parameter: an input a measurement must
  supply) or `measures` (an `anchor` row: a number that came from a
  laboratory or a plant).  The lesson module carries the tag per exhibit;
  the tool draws the three with three marks; a test fails on an exhibit
  with no tag.
* **L-2  A verdict is read, never restated.**  `HOLDS`, `VIOLATES`,
  `NOT_JUDGED`, `NOT_APPLICABLE` and the `reason` come from
  `reports/laws/summary.csv` of the run (or the `verdicts` array of the
  result JSON), through one reader (`gui/src/case/secondLawSurface.ts`
  already reads that file).  No verdict is typed.
* **L-3  An assumption is shown as a knob with the law's bound on it.**  The
  efficiency slider runs over (0, 1]; the value at 1 is labeled as the
  ceiling logic gives; a value above 1 is a live refusal.
* **L-4  "The band" is always two numbers:** the change of the assumption
  and the change of the answer, from two runs.  The page prints no
  percentage that is not the ratio of two engine values, in one function
  marked `page`.
* **L-5  A broken band is shown by the SAME closure.**  Wherever the answer
  is wrong in kind (a phase gone, a root too many), the mass closure of that
  run is printed beside it, equal to the right run's.
* **L-6  Beginner's language.**  No symbol before its sentence; every
  equation glossed (`where`); no "you"; no sentence of absence
  (`check_lesson_absence_claims`): item 2 above is written as what the
  summary DOES judge.

## 2. One chapter: `logic-and-measurement`

**D1: one chapter**, handbook form, tool id `logic-and-measurement`, title
"What a run proves and what it assumes", lead line: "Where logic reaches,
the hammer need not."  Label "Proof and assumption".

**Place (D2).**  Node `how-choupo-works`, THIRD child after `case-assembly`
and `run-log`: the case that is read, the log that is written, what the
result is worth.  The node's `line` and `intro` say "two pages"/"Two
chapters" today (`curriculumTree.ts:99-100`) and become three; `entry` stays
`case-assembly`.  `seeAlso` from `balances` (after `process-formulation`)
and from `regression-validation` (beside C666's chapter).  Reasons against
branch 1: the chapter uses a turbine, an exchanger, a decanter and a brine;
it is about the simulator, not about balances.

### The steps

Eleven.  Tags of rule L-1 in brackets.

**1. One run, five verdicts.**  [proves]  Live run of
`steady/power/rankine05_condensing_cycle` (0.13 s native; already live in
`rankine-cycle`).  The table the engine writes (`reports/laws/summary.csv`):
`elements HOLDS 0.0000 %` (band "100 +- 0.1 %"), `energy HOLDS` on 4 of 4
units (band "100 +- 0.5 %"), `secondLaw HOLDS` 4 of 4, `exergy HOLDS` 4 of
4, `mass NOT_APPLICABLE (CLOSED_CYCLE)`.  The step shows the file as it is
and names its columns: law, severity, verdict, value, band, scope.
Home: `law-verdict`.

**2. Mass and elements: what goes in comes out.**  [proves]  The tank of
`process-formulation` by link (its closure, its two damaged copies), and the
decanter of step 7: `mass HOLDS 100.0000 %`, `elements HOLDS 0.0000 %`.  One
scheme (a box, arrows in, arrows out), one sentence: no parameter of any
model appears in these two lines.  Marks `{@balance-closure|...}`,
`{@element-balance|...}`, `{@system-boundary|...}`.

**3. Energy and the second law, unit by unit.**  [proves]  The same run of
step 1, `reports/laws/units.csv`: `feedPump secondLaw 1.145651e-01 W/K
HOLDS`, `boiler 3.486193e+01`, `steamTurbine 1.075290e+01` (golden row
`kpi steamTurbine dS_gen 10.7528997309`), each with its tolerance.  The
entropy made is positive in every unit; the sign is the law, the size is
the assumption of step 4.  Link `what-is-entropy`, `what-is-exergy`.

**4. An assumed efficiency.**  [assumes]  The turbine's `eta` as a knob on
the live case (line 78 of its `flowsheetDict`; domain (0, 1] declared in
`check_lesson_knob_domains.py` for THIS facts module; `rankineCycleFacts.ts`
already declares `turbineEta` 0 to 1).  Measured:

| eta | `W_gen_kW` | energy | second law |
|---|---|---|---|
| 0.60 | 13.7189 | HOLDS | HOLDS |
| 0.70 | 16.0053 | HOLDS | HOLDS |
| 0.85 (the case) | 19.4350 (golden `W_gen_kW`) | HOLDS | HOLDS |
| 1.00 | 22.8648 | HOLDS | HOLDS |
| 1.10 | refused, exit 2: "Turbine: eta must satisfy 0 < eta <= 1 (got 1.100000)" | NOT_JUDGED (RUN_REFUSED) | NOT_JUDGED |

Logic gives the ceiling (22.86 kW, the reversible machine) and the floor;
every value between passes every law; which one the machine has is a test
bench's answer.  A guess of 0.70 for a true 0.85 is 17.6 % short: this is
the "about 20 %" of the row, and the only place the page says it.  The
quiz asks for the work at eta 0.5 before the slider shows it (the work is
linear in eta: the engine's four values are in the ratio of the etas to
six digits, designer's arithmetic).

**5. A correlation.**  [assumes]  `steady/heat/hxWorkflow2_rate_designed`
run twice, the tube side on `Gnielinski` (the case) and on `DittusBoelter`
(line 64 of its `flowsheetDict`; both registered in
`HeatTransferCorrelation.cpp:75-76`).  Measured, same geometry
(`area 30.5852894383`):

| | `Nu_tube` | `U` | `Q_kW` | `T_hot_out` |
|---|---|---|---|---|
| Gnielinski (golden) | 416.604 | 4132.25 | 1888.39 | 314.938 |
| Dittus-Boelter (scratch) | 357.774 | 3932.30 | 1847.06 | 315.268 |
| ratio (designer's arithmetic) | 0.859 | 0.952 | 0.978 | |

Fourteen per cent in the correlation, five in the overall coefficient, two
in the duty.  Two reasons, both logic, both drawn: the tube film is one of
several resistances in series (`{@overall-heat-transfer-coefficient|...}`),
and the duty is capped by the energy balance of the streams, so an
exchanger near its cap barely feels its coefficient.  The trick nobody
tells: ask how much of the answer the uncertain number controls before
asking how uncertain it is.  Needs case L0b (the second variant as a
shipped case, so the page reads golden rows).

**6. A verdict has three values.**  [proves]  The decanter's summary:
`energy ... NOT_JUDGED, NO_UNIT_DECLARES_DUTIES, "no unit declares an energy
duty; so no first-law closure is claimed"`.  The engine says when it did
not judge.  A green tick that means "not looked at" is the failure this
column exists to prevent; the step shows the three (four with
`NOT_APPLICABLE`) and where each appeared on this page.

**7. Where the band breaks: the number of phases.**  [assumes, and the
closure beside it: L-5]  `steady/flash/vlle01_waterButanol`: 100 kmol/h of
80/20 water/1-butanol at 320 K.  Measured, five models and five strengths
of one pair:

| liquid model | butanol-rich product, kmol/h | mass closure | certificate |
|---|---|---|---|
| UNIQUAC, the case's cited pair | 41.2292 | 100.000 % | PROVEN STABLE |
| NRTL, catalogue pair | 40.5265 | 100.000 % | PROVEN STABLE |
| UNIFAC, groups | 39.3374 | 100.000 % | NOT CERTIFIABLE |
| ideal | 0.0000 (one liquid) | 100.000 % | NOT CERTIFIABLE |
| Wilson | refused: pair "held by NO level of the cascade" | - | - |
| UNIQUAC pair x 0.9 | 46.1487 | 100.000 % | PROVEN STABLE |
| UNIQUAC pair x 0.8 | 54.6067 | 100.000 % | PROVEN STABLE |
| UNIQUAC pair x 0.7 | 78.7452 | 100.000 % | PROVEN STABLE |
| UNIQUAC pair x 0.5 | 0.0000 (one liquid) | 100.000 % | PROVEN STABLE |

Three independent sources of parameters agree within 5 %; a 10 % error in
the pair is 12 % in the product, 30 % is 91 %, and at 50 % the second
liquid is gone, with every balance closed and the stability of the one
liquid PROVEN "for the model and parameters as stored".  The band did not
widen; the answer changed in kind.  The phase rule is counted on the page
for both answers (two components, two liquids at fixed T and P against one)
with `{@phase-rule|...}` and `{@tangent-plane-distance|...}`; the engine's
`tm_min` is shown going from -4.0006e-02 (scale 1) through -1.3467e-03
(scale 0.7) to 1.4e-12 (scale 0.5): the proof's own number crossing zero.
Needs case L0a.  `leadsTo` `how-many-phases`.

**8. Where the band breaks: near the critical point.**  [assumes against
measures]  Golden rows of C666's `eosLadder01` (slice K0a there).  Water at
450 K and 1 bar: three equations of state within 0.1 % of the reference
equation.  Water at 650 K and 230 bar: the reference has one density root
(388.49 kg/m3); two cubics are 29 and 35 % low; PC-SAFT returns two roots,
a liquid and a vapour, where the fluid has one phase.  One figure: the
deviation against distance from the critical point, three models.  The
sentence: far from the critical point the choice of equation is a detail;
near it the choice is the answer.  Mark `{@critical-point|...}`,
`{@equation-of-state|...}`; `leadsTo` C666 `choosing-a-model`.

**9. Where the band breaks: an electrolyte outside its range.**  [assumes]
Golden rows of `props/electrolyte/davies01_band_edge` (owned by
`electrolyte-models`, read through its data module): `gamma_Na` of NaCl
under Davies and under Pitzer-HMW: 0.821203 and 0.820867 at 0.05 mol/kg;
0.790679 and 0.657172 at 1; 3.59623 and 0.990763 at 6.  Inside its range
the simple law is the measured one to four digits; six units further it is
a factor 3.6 away, and the run still closes its charge and its mass.  The
engine's advisory beyond I of about 0.5 (named in the case's description;
its text in the log was not read by the designer) is quoted from the run.  Mark `{@ionic-strength|...}`, `{@pitzer-
equations|...}`.

**10. What only a measurement gives.**  [measures]  The `anchor` rows: one
measured number per model family on the path the family shares (BRAIN,
"Validation overall": MinMax).  Exhibit, from `columnCaseStudyTable.json`:
the butane splitter's distillate key, engine `x_D_LK 0.924342416452`
against the plant's `anchor` 0.919174.  The count of cases that carry an
anchor is read from the FACTS generator's output (51 today; generated,
never typed).  A golden row without `anchor` pins what a run PRINTS:
"unchanged", not "right" (CLAUDE.md §2), said to the beginner in those two
words.  Home: `validation-anchor`.

**11. Reading a result, in order.**  A RECALL step, the scheme of the page
folded into four questions asked of any run, exhibits hidden until asked:
Which laws were judged, and which were not (1, 6)?  Which inputs are
assumptions, and what bound does logic put on each (4)?  How much of the
answer does each control (5, 7)?  Which number was ever measured (10)?
Under it, "the tricks nobody tells", three lines, each a mark to its step:
a closed balance says nothing about a parameter (7); an error shrinks or
explodes on its way to the answer (5, 7); "not judged" is an answer (6).

### Charts and schemes

S1 the two kinds of sentence (a run box with two exits: laws, numbers).
S2 the turbine's work against eta with the ceiling at 1 and the refused
region hatched (step 4).  S3 resistances in series with the tube film
highlighted (step 5).  S4 butanol-rich product against the pair's scale,
with the mass closure as a flat line at 100 % above it (step 7): the
picture of the chapter.  S5 deviation against distance from the critical
point (step 8).  S6 the two activity coefficients against molality, log x
(step 9).  `dataviz` skill; inline SVG in the tool, as its neighbours
draw theirs.

### Quiz (five) and problems (three)

Keys computed from the facts module.  Q1 which verdicts of step 1 would
change if the turbine's efficiency were halved (none).  Q2 the work at eta
0.5, typed before the slider (page arithmetic on two golden-backed runs).
Q3 the duty's change for a 14 % change of the film coefficient: larger,
equal or smaller (5).  Q4 the mass closure of the run that lost a phase
(7).  Q5 which of four rows is an anchor (10).  Problems with worked
solutions on engine rows: P1 a vendor quotes eta 0.92 for the turbine:
which law can refute it and which cannot (4); P2 the decanter must deliver
40 kmol/h within 10 %: how well must the pair be known (table of 7, read as
a sensitivity); P3 a brine at 4 mol/kg and the simple law: what the run
says, what to do (9; shared with C666 P4, one solution, two links).

## 3. The engine can and cannot (measured)

| the page needs | today | how |
|---|---|---|
| verdicts of five laws per run | YES | `reports/laws/summary.csv`, result JSON `verdicts` |
| entropy made per unit with tolerance | YES | `reports/laws/units.csv` |
| a refusal of eta > 1 by name | YES, exit 2 | `Turbine.cpp:99` |
| the same exchanger on two correlations | YES | one word in `flowsheetDict` |
| phase count against the pair's strength | YES | pair record in the case |
| a certificate of the liquid's stability | YES for UNIQUAC and NRTL here; NOT CERTIFIABLE for ideal and UNIFAC | printed by the flash |
| a phase-rule verdict | NO | N1 |
| a reference beside a model near the critical point | not shipped | C666 K0a |
| the panel of checks (residual over tolerance) | NO | C657b; the page reads the CSV |
| the damaged copies in the browser | not verified | R0 |

## 4. Homes of concepts

Checked against `generated/conceptLinks.json` (118 concepts).  MARKED, homed
elsewhere: `balance-closure`, `element-balance`, `component-balance`,
`system-boundary`, `steady-state` (process-formulation), `phase-rule`
(phases-in-contact), `tangent-plane-distance` (how-many-phases),
`critical-point` (pure-fluid-states), `equation-of-state` (two-roots),
`overall-heat-transfer-coefficient` (heat-between-two-streams),
`nusselt-number` (dimensionless-groups), `ionic-strength` (ionic-
solutions), `pitzer-equations` (electrolyte-models), `uniquac`, `nrtl`,
`unifac`.

New homes:

| id | home step | terms | why here |
|---|---|---|---|
| `law-verdict` | 1 | verdict, holds, not judged | the engine's judgement of a law on a run; `run-log` describes the log, no chapter defines the verdict |
| `model-assumption` | 4 | assumption, assumed efficiency | an input no law fixes; the word the whole page turns on |
| `validation-anchor` | 10 | anchor, measured value | the MinMax unit; used in READMEs and in 51 cases, homed nowhere |

NOT homed here, though the page uses them: `isentropic-efficiency` (its
home is `compression` or `rankine-cycle`; neither declares it today:
recorded as a debt row with this reason, or homed by a one-line slice in
`rankine-cycle` before L1); `entropy-generation` (home `what-is-entropy`,
same treatment); `stability-certificate` (home `how-many-phases`, whose
limits already describe it).

## 5. Slices

Sonnet, own worktree, section 0 of the builder brief first, about 60 tool
calls each.

* **R0 (reviewer, Fable or Opus, no code).**  Re-run section 10; run the
  three refusals and the scaled-pair copies on the WASM engine or say they
  are recorded; check that the summary's `verdicts` are in the result JSON
  the browser gets; read `process-formulation`, `run-log` and
  `thermodynamic-system` for sentences this chapter would repeat; decide D2
  and D3.  Acceptance: a section 12 here.
* **L0a (case).**  `steady/flash/vlle12_pair_strength_one_liquid` (name to
  the builder): the decanter of `vlle01` with the case-local UNIQUAC pair
  scaled by 0.5, its README stating that the record is DAMAGED on purpose
  and what the cited pair gives; plus, as `variants` or sibling cases by the
  builder's reading of the grammar (`choupo-record` skill), the scales 0.9,
  0.8, 0.7 and the models NRTL, UNIFAC, ideal.  A damaged record never goes
  under `data/standards/`.  Acceptance: goldens by `--record`; the mass and
  element closures gated like every shipped case; catalogue "read by".
* **L0b (case).**  `steady/heat/hxWorkflow3_tube_correlation_pair` or a
  variant of `hxWorkflow2`: the same exchanger on Dittus-Boelter.
  Acceptance as L0a; `check_one_number` green (area equal in both).
* **L1 (chapter, steps 1 to 7, 10, 11).**  `logicAndMeasurement{Lesson,
  Facts}.ts`, `LogicAndMeasurementTool.tsx`, registry (blurb at most twelve
  words), workspace, tree (D2: the node's `line` and `intro`), the test
  lists of the brief, `logicAndMeasurementOneNumber.test.ts` (the turbine's
  work with `rankine-cycle`; the decanter with `how-many-phases`; the
  splitter with `column-case-study`), knob domain for `turbineEta`.
  Acceptance: CLAUDE.md §3 (Theory Guide `\subsection` with
  `\label{sec:logic-and-measurement}` citing the laws report and the
  certificate section `sec:stability-certificate`; Theory link; EduTools
  Guide + catalogue + `docs/ai`; PDFs by the architect); the gates and
  tests of the brief section 4; BRAIN entry with a WEAK line.
* **L2 (steps 8 and 9, quiz, problems).**  After C666 K0a (and N1 of C665
  for densities; without it the root count only).  The three homes checked
  by `conceptLinks.test.ts`; marks in the neighbours that use "anchor" and
  "verdict" (rule L4 decides which).

Order: R0; L0a and L0b in parallel; L1; L2.  C666's K2 reads L0a and L0b.

## 6. Requests to Main (engine lane; none is built by this design)

| id | request | blocks |
|---|---|---|
| N1 | a phase-rule verdict in `reports/laws/summary.csv` (C639), or a written decision that it stays a page count | nothing; item 2 |
| N2 | the certificate's sentence "proven for the model and parameters as stored" is the right one; put the same clause in the result JSON's verdict so the browser can show it without parsing the log | step 7 reads a log line otherwise |
| N3 | `energy NOT_JUDGED` on a sized exchanger that computes its own duty (`hxWorkflow2`): confirm it is intended (the unit computes Q but "declares" no duty) | nothing; a question the measurement raised |
| N4 | the molar-mass key (N1 of C665) | densities of step 8 |
| N5 | C657b (the panel of checks) would replace the table of step 1 with the engine's own figure | nothing |

## 7. Risks

* A beginner reads step 7 as "the simulator is unreliable".  The step's
  first line is the three agreeing models; the damaged pair is labeled
  damaged in the case's name, its README and the page.
* The chapter sits before any thermodynamics in the tree and uses an
  activity model, an equation of state and an electrolyte.  Each appears as
  a named box with one sentence and a link; no equation of any of them is on
  the page (L-6).  R0 reads it as a first-year student would.
* Four cases feed one page; a re-record of any moves it.  The one-number
  test is the guard.

## 8. What stays out

Statistics of measurement error; reconciliation (owned by `data-
reconciliation`); the choice between models (C666); the derivation of any
law (owned by `thermodynamic-system`, `what-is-entropy`); the certificate's
method (owned by `how-many-phases`); kinetics as an assumption (one line in
step 11's links to `how-do-we-know-k`); the Portuguese proverb beyond the
lead.

## 9. Decisions (the architect's; R0 may overturn with evidence)

* D1 one chapter.  D2 third chapter of `how-choupo-works`.
* D3 "about 20 %" appears once, on the efficiency; the page's rule is "two
  numbers, from two runs" (L-4).
* D4 the engine's word "laws"; the proverb in the lead, attributed.
* D5 the damaged pair ships as a tutorial case with its damage in the name;
  it is the ONLY shipped case whose parameters are wrong on purpose, and
  `docs/tutorials-catalogue.md` says so in its row.
* D6 steps 8 and 9 read cases owned by C666 and by `electrolyte-models`.

## 10. The measurement, reproducible

`CHOUPO_HOME=/home/user/choupo`, binaries of commit 41360cebb, scratch
copies, 2026-12-19.

* **Steam cycle.**  Copy of `steady/power/rankine05_condensing_cycle`;
  line 78 of `system/flowsheetDict` (`eta 0.85;` of `steamTurbine`) set to
  0.60, 0.70, 0.85, 1.00, 1.10.  `W_gen_kW` from the result JSON:
  13.7188547978, 16.0053305974, 19.4350442968, 22.8647579963; 1.10 exit 2.
  `reports/laws/summary.csv` and `units.csv` read from the 0.85 run.
* **Exchanger.**  Copy of `steady/heat/hxWorkflow2_rate_designed`; line 64,
  `tubeSide { model Gnielinski; }` to `DittusBoelter`.  From the result
  JSON: `Nu_tube 416.603846461 / 357.774062052`, `U 4132.24602727 /
  3932.29861734`, `Q_kW 1888.39447754 / 1847.05996545`, `T_hot_out
  314.937997236 / 315.267769922`, `T_cold_out 311.297345387 /
  311.050008574`, `Re_tube 71696.3575727` in both.
* **Decanter.**  Copy of `steady/flash/vlle01_waterButanol`.  Models: the
  `activityModel` block of `constant/thermoPhysPropDict` set to `model
  ideal;`, `model UNIFAC;`, or `model NRTL;` / `model Wilson;` with
  `constant/parameters` removed (catalogue pair).  Strength: the six
  numbers `a_ij b_ij c_ij a_ji b_ji c_ji` of
  `constant/parameters/UNIQUAC/nButanol-water.dat` multiplied by 0.9, 0.8,
  0.7, 0.5.  Read: the `butanolRich F` line of the final stream table,
  `tm_min` of the stability test (-4.0006e-02, -2.4618e-02, -1.1245e-02,
  -1.3467e-03, 1.4055e-12 for scale 1 to 0.5; NRTL -3.0175e-02; UNIFAC
  -2.7654e-02; ideal 8.3e-17), "global closure 100.000 %", and the
  `[flash] liquids ...` line.
* **Equation of state and electrolyte.**  Section 10 of
  `docs/design/c666-which-models-are-worth-it.md`; `expected` of
  `props/electrolyte/davies01_band_edge` (rows `davies_m* gamma_Na`,
  `hmw_m* gamma_Na`).

## 11. Review (the designer's own, against the code, 2026-12-19)

* Each quoted engine sentence was produced by a run of this session; the
  source lines were found by `grep` for the turbine refusal
  (`Turbine.cpp:99`), the energy reason (`EnergyBalanceReport.cpp:882`), the
  certificate's words (`StabilityCertificate.cpp:316`) and the two `[laws]`
  lines (`SecondLawLedger.cpp:609`, `LawVerdicts.cpp:145`).
* The scaled pair multiplies the temperature terms too (b, c): at 320 K the
  scale is therefore a scale of the whole interaction energy; the page says
  "the pair's strength", not "one parameter".
* The claim "three sources agree within 5 %" is 41.23, 40.53, 39.34:
  spread 4.6 % of the largest (designer's arithmetic).  None of the three is
  held to a measured tie line in this case; the README of `vlle01` cites
  Winkelman et al. 2009 for the pair.  The page claims agreement, not
  accuracy (`electrolyte-side-by-side` step "Agreement is not accuracy" is
  linked).
* `units.csv` gives the turbine 10.75 W/K and the per-unit entropy CSV of
  the 0.70 run 21.51 W/K: different runs, consistent with more
  irreversibility at lower efficiency; the design quotes each with its run.
* Not checked: that a browser run can scale a case-local pair record (the
  Tool run path overrides dictionary entries; a record under
  `constant/parameters/` may be out of its reach, hence L0a ships the
  variants as cases); that `rankine05` accepts eta exactly 1 in the WASM
  build; that the knob-domain gate accepts a second facts module declaring
  the same case's knob.
* The chapter names no product of another vendor; no engine number is
  written into a rule of section 1.

## Independent review (2026-12-19)

Reviewer: Opus, independent of the designer, on `c47cf47795` (EduTools
branch merged per section 0 of the builder brief).  Re-runs on scratch copies
under `/tmp/claude-0/s/399902235431/scratchpad/rev/` with the primary
binaries (banner commit 41360cebb), load 18 to 23 on 4 cores, nothing timed:
`rankine05` at eta 0.70, 0.85, 1.00, 1.10; `hxWorkflow2` on Gnielinski and
on DittusBoelter; `vlle01` as shipped, with the UNIQUAC pair x 0.5, and with
Wilson; `davies01_band_edge`.

### Confirmed against the code

* Turbine ladder: `W_generated 16.005 / 19.435 / 22.865 kW` at 0.70 / 0.85 /
  1.00 ("W_isen would be 22.865 kW" on every run; linear in eta to ten
  digits).  At 1.10, exit 2, log: `ERROR: Turbine: eta must satisfy 0 < eta
  <= 1 (got 1.100000)` (`Turbine.cpp:97-100`), and `reports/laws/summary.csv`
  writes ALL FIVE laws `NOT_JUDGED, RUN_REFUSED` with that sentence as the
  detail (the design's table names energy and second law only).
* `rankine05` summary at 0.85, as printed: `mass NOT_APPLICABLE
  CLOSED_CYCLE`, `elements HOLDS 0.0000 %` band `100 +- 0.1 %`, `energy
  HOLDS` 4/0/0, `secondLaw HOLDS` 4/0/0, `exergy HOLDS` 4/0/0.
* Exchanger: Gnielinski `U 4132.2`, `Q 1888.39 kW` (goldens `Nu_tube
  416.603846461`, `U 4132.24602727`, `Q_kW 1888.39447754`); DittusBoelter
  `U 3932.3`, `Q 1847.06 kW`; area 30.59 m2 in both; summary `mass HOLDS,
  elements HOLDS, energy NOT_JUDGED NO_UNIT_DECLARES_DUTIES, secondLaw HOLDS,
  exergy HOLDS`.  `HeatTransferCorrelation.cpp:75-76` confirmed.
* Decanter: as shipped, final `butanolRich F = 41.2292 kmol/h`, `tm_min
  -4.0006e-02`, `[flash] liquids PROVEN STABLE: tm >= -1e-03 for every trial
  composition (193 boxes of 200000); proven for the model and parameters as
  stored, at (T = 320 K, P = 101300 Pa)`; pair x 0.5: `F = 0.0000`, `tm_min
  1.4055e-12`, PROVEN STABLE (153 boxes), global closure 100.000 %; Wilson:
  exit 2, `Wilson pair 'nButanol-water' is held by NO level of the cascade`
  (`PairByName.H:169`).  The words "parameters as stored" are built at
  `StabilityCertificate.cpp:327`, not 316 (316 is the verdict's name).
* Law verdicts per case, read from the runs: `vlle01` mass HOLDS
  100.0000 %, elements HOLDS 0.0000 %, energy NOT_JUDGED
  (NO_UNIT_DECLARES_DUTIES, detail "no unit declares an energy duty; so no
  first-law closure is claimed": the CSV turns the source's comma into a
  semicolon, `EnergyBalanceReport.cpp:883`), secondLaw HOLDS 1, exergy
  HOLDS 1 (identical at scale 0.5).  `hxWorkflow2` as above.  `rankine05`
  as above.  `davies01` is a choupoProps case: its advisory is "Davies
  activity at I = 0.50 mol/kg -- beyond its ~0.5 mol/kg trust range;
  speciation and SI are INDICATIVE (use Pitzer for quantitative work)" (the
  sentence step 9 left unread).

### How the pair is scaled (for L0a)

The pair is a CASE-LOCAL record, `constant/parameters/UNIQUAC/nButanol-water.dat`
(found by name, `binaryParameters { nButanol-water { } }` in
`thermoPhysPropDict`, C433).  The reviewer multiplied the six numbers
`a_ij b_ij c_ij a_ji b_ji c_ji` in a copy.  The builder writes, per scale, a
new case whose record carries the scaled numbers AND an honest provenance:
the origin word `assumed` (the vocabulary has no `synthetic`; the `method` line says the pair was scaled on purpose) (vocabulary in use, e.g.
`batch11_adsorber_henry/.../henrySorbent/CO2.dat`), a `method` line
"Winkelman et al. 2009 Table 2 pair with every coefficient multiplied by
0.5: damaged on purpose for a teaching exhibit", and `curation "case-local
only; NOT catalogue data"`.  It must NOT keep `origin literature` and the
Winkelman citation as the record's origin, and its `propertyManifest` hash
changes with it.  The browser's Tool run path overrides dictionary entries,
not a record file, so the scales ship as cases (as the design says).

### S1 (blocks building)

1. **The proposed concept terms would flood rule L4.**  `law-verdict` with
   terms "verdict, holds, not judged" and `model-assumption` with
   "assumption": "holds" occurs in 136 lesson files, "assumption" in 74,
   "verdict" in 27 (including `sentence-to-decision`, whose "verdict" is a
   fit's verdict, and `run-log`'s "Convergence verdict"), "anchor" in 19
   (`validation-anchor`).  Rule L4 (`conceptLinks.test.ts:207-211`, a
   case-folded whole-word match on every term) would demand a mark or a
   reasoned debt row in each.  Before L1: terms specific to the concept
   ("law verdict", "NOT_JUDGED", "assumed efficiency", "validation anchor",
   "anchor row"), and `law-verdict`'s card distinguishes it from the
   convergence verdict of `run-log`.

### S2 (must be corrected in a slice)

1. **The "measures" tag cannot be "an anchor row".**  Rule L-1 defines
   `measures` as an `anchor` row, "a number that came from a laboratory or
   a plant".  `rankine05`'s three anchor rows (`W_gen_kW 19.45`, `vf
   0.8896`, `Q_kW -38.34`) are a HAND steam-table calculation (header of its
   `expected`, lines 2-7): logic, not measurement.  Anchors in the tree are
   of at least three kinds (hand calculation, published table or model
   value, measurement; C666 section 0 item 5 finds the Dortmund anchors are
   model values).  The tag must be read from the anchor's provenance, and
   step 10's "51 cases carry an anchor" must not be glossed as "51 measured
   cases".  The same case can then show both kinds on one page: the turbine
   anchor as a proof by hand, the butane splitter as a measurement.
2. **Step 1 shows the summary "as it is", and as it is it shows one quantity
   on two scales.**  `elements HOLDS` prints `value 0.0000 %` (the worst
   element's DEVIATION, `ElementBalanceReport.cpp:220-222`) under `band 100
   +- 0.1 %` (a CLOSURE), while `mass` prints `100.0000 %` under the same
   band, and `process-formulation` defines closure as 100 out/in.  A
   beginner reads "0.0000 % against 100 +- 0.1 %" as a failure.  Request
   N6 to Main (the elements value printed as a closure, or the band as a
   deviation), or the page explains it once; the scope field also prints
   "worst element " with an empty element symbol on these cases.
3. **Step 5's explanation is wrong in one clause.**  "An exchanger near its
   cap barely feels its coefficient": the run prints `effectiveness
   0.500654`, `NTU 1.005` (`hx` block of the log): not near any cap.  The
   attenuation is d ln Q / d ln U = 0.446 from the two runs (designer's
   form, reviewer's arithmetic), the slope of effectiveness against NTU at
   NTU 1; the series resistances give the first attenuation (14 % -> 4.8 %
   in U), the effectiveness-NTU curve the second (4.8 % -> 2.2 % in Q).  Both
   numbers the engine prints; the step reads them.
4. **L-3's "a value above 1 is a live refusal" conflicts with the knob
   gate.**  `check_lesson_knob_domains.py` exists so that a slider never
   invites a refusal ("the student meets a refusal the page invited").  The
   eta slider stops at 1; the 1.10 refusal is a separate damaged copy run
   by a button (the form `process-formulation` uses), or a recorded run.
   Also: `rankine-cycle` ALREADY has this slider live (`rankineCycleFacts.ts:95`,
   `turbineEta`, min 0.6, max 1, declared in `DOMAINS` at line 152); step 4
   reads its runs through that facts module rather than declaring the knob a
   second time.
5. **Step 9 calls a model the measurement.**  "Inside its range the simple
   law is the measured one to four digits": Pitzer-HMW is a model; the case
   README says the comparison is "weaker than an independent measurement".
   Under L-1 that step is `assumes` against `assumes`, unless it reads
   `electrolyte-models`' measured Hamer & Wu rows, or states that Pitzer-HMW
   is held to Hamer & Wu for NaCl at +0.03 % (`pitzer_gamma_hamer_wu`).
   Also, `davies01` is NOT read by `electrolyte-models` (no file under
   `gui/src` names it): "owned by electrolyte-models, read through its data
   module" is false; the one-number partner is C666 step 8 only.
6. **Overlap with `process-formulation` and `how-many-phases`: the
   sentences exist; the chapter must link them, not restate them.**
   `process-formulation` step 6 already says "It does not prove that the
   equations are the right ones: a model with a wrong property closes as
   well", and its limit "Closure is not validity" is the chapter's thesis in
   one line.  `how-many-phases` already holds the certificate's scope ("holds
   for the model and the parameters as stored ... and for no real mixture",
   step "Stability test of the engine" and limit "What a certificate
   proves") and runs `vlle01` as its route case (`HowManyPhasesTool.tsx:67`).
   So: step 2 and step 7's certificate sentence are links with one line
   each; step 7's NEW content (the scaled pair, the closure flat at 100 %
   while the product moves) stays and is the chapter's reason to exist;
   `process-formulation`'s limit gains a `leadsTo` here.  `run-log` step 7
   ("Advisory, divergence and refusal", exit 2) owns the refusal: step 4
   and step 9 link it.  The overlap does not justify folding the chapter.
7. **The certificate's tolerance is printed per run and differs from the
   neighbour's default.**  `vlle01` prints `tm >= -1e-03`; `how-many-phases`
   says "1e-4 by default".  Step 7's "the proof's own number crossing zero"
   must read epsilon from the run: a pair scale between 0.7 and 0.5 could
   give -1e-3 < tm_min < 0, a second liquid certified away.
8. **The process closure of the scaled runs is identical by construction**
   (L-5 shows it beside the answer): good, but the design must name that
   the mass HOLDS verdict at scale 0.5 is the SAME row as at scale 1; read
   from each run, not copied.

### S3 (nits)

* `StabilityCertificate.cpp:316` -> 327 for the quoted words.
* Step 1 says "0.13 s native": a timing; drop it (the brief says the page
  shows no seconds as a property).
* The phase-rule count on the page prints `F = C - P + 2`, the home's
  equation (`phases-in-contact`): rule D2 lists it unless marked.
* `vlle01`'s golden is `butanolRich F 0.0114525507776` kmol/s; the page's
  kmol/h is a `page` conversion.
* The log prints the butanol-rich line TWICE (the start value 41.1953 from
  `0/`, then the result); the reader takes the final stream table.

### Architect's decisions needed

* Terms of the three new homes (S1-1).
* N6 to Main: the elements verdict on the closure scale, or a page note
  (S2-2).
* Whether step 10 shows two kinds of anchor (S2-1).
* D3 stands: on the measurements the "about 20 %" holds for the efficiency
  only (17.6 %); 2.2 %, 7.5 to 74 % and +91 % are the other three.  D2 (third
  child of `how-choupo-works`) stands: the overlap is with branch 1 and with
  thermodynamics, and the chapter is about the run, which is that node's
  subject.

## Architect's decisions on the review (2026-12-19)

1. S1 accepted: the homes' TERMS are narrowed to the engine's own words:
   `law-verdict` has the terms "law verdict" and "verdict of the laws";
   `model-assumption` "declared assumption"; `validation-anchor` "anchor row".
   No home lists "holds", "assumption", "verdict" or "anchor" alone.
2. The tag `measures` is given only to a row whose source is a measurement;
   rankine05's anchors are tagged `hand check` (a steam-table calculation).
3. The summary's two scales (elements as a deviation under a closure band) are
   explained on the page in one sentence and asked of Main as N6.
4. Step 5's clause is corrected: effectiveness 0.50 at NTU 1.0, attenuation
   d ln Q / d ln U = 0.446 (page arithmetic on the two runs).
5. The efficiency ladder REUSES the eta slider of `rankine-cycle` (its facts
   function and its DOMAINS row); the refused 1.10 is a separate button on a
   recorded run with the engine's sentence, never a slider position.
6. Step 9 calls Pitzer-HMW a model; no file is said to read `davies01`.
7. Steps 2 and 7 link `process-formulation` (closure is not validity) and
   `how-many-phases` (the certificate's scope); the scaled pair is this
   chapter's own content.  Epsilon of the certificate is read from the run.
8. The damaged pair is a case-local record with the origin word `assumed` (the vocabulary has no `synthetic`; the `method` line says the pair was scaled on purpose), a
   `method` line saying it was scaled on purpose and by how much, and
   `curation "case-local only; NOT catalogue data"`; one case per scale.
9. "About 20 %" appears once, on the efficiency; the rule is two numbers from
   two runs.

Order: L0a || L0b; L1; L2 (after C666's K0a).
