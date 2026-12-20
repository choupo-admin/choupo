# C1011 design review -- refrigerant law and energy comparison in the heat-pump chapter

Reviewed: `docs/design/c1011-refrigerant-choice.md` at `8556270481`
(branch `design/c1011-refrigerants`).  Date: 2026-12-20.  Independent review
against the code and the primary law text; the design is not edited here.

How this review read things:

* **Law.**  Regulation (EU) 2024/573, Official Journal XHTML, English, fetched
  from `http://publications.europa.eu/resource/celex/32024R0573` and read in
  full for every row the design quotes.  Acts related to it were listed from
  the Publications Office SPARQL endpoint
  (`http://publications.europa.eu/webapi/rdf/sparql`, relations `amends`,
  `corrects`, consolidated versions of CELEX 32024R0573).  The English
  corrigendum and the Portuguese corrigendum were read in full; the
  consolidated text `02024R0573-20240220` (version 000.005) was opened.
* **Engine.**  Thirteen scratch cases outside the tree (copies of
  `heatPump01_ammonia_cycle`), run with the PRIMARY `choupoSolve` (banner
  commit `369bdaa37a`, built 2026-12-20 01:59).  They are measurements for
  this review, not rows to ship.
* **Not re-read by this review:** the Kigali text (section 2.9), the PFAS
  slides (2.10), ISO 817's preview.  Their findings below are about how the
  design labels them, not about their content.

Verdict: the design's structure stands (one chapter, law as dated data, energy
by engine rows, nothing recommended).  It does NOT go to building as written:
five S1 below.  The engine evidence reproduces to the printed digit.

## What was verified and holds

* **Annex IV, points 7, 8, 9, 2(b), 5(c), 1 and the footnote to 9**: every
  date, threshold and capacity limit in the table of section 2.4 equals the
  Official Journal text, EXCEPT point 7(d) (S1-1) and the silent
  normalisation of 7(b) (S3-1).
* **Annex VII**: the ten quantities and the 2015 base value 176 700 479 equal
  the text.  The percentages were recomputed (24.26, 12.26, 5.17, 4.78, 3.84,
  3.47, 3.11, 2.74, 2.38): they agree with the design's rounding.  1000/675 =
  1.481 and 1000/1430 = 0.699 agree.
* **GWP values**: all fifteen rows of section 2.3 equal Annexes I, II and VI
  (HFC-32 675 / 2 690; HFC-134a 1 430 / 4 140; HFC-125 3 500 / 6 740;
  HFC-143a 4 470 / 7 840; HFC-152a 124 / 591; HFC-1234yf 0,501 / 1,81;
  HFC-1234ze 1,37 / 4,94; HCFC-1233zd 3,88 / 14; propane 0,02; butane 0,006;
  isobutane, propene 0 with footnote 3; ammonia 0; dimethyl ether 1 with
  footnote 2).  The report behind each column is as the design says: Annex I
  header footnote 2 (Fourth Report) for the 100-year value of Section 1,
  footnote 3 (Sixth) for the 20-year value, footnote 4 (Sixth) for Sections 2
  and 3; Annex II and III footnote 2 (Sixth); Annex VI footnote 1 (Sixth),
  2 (Fourth), 3 and 4 (ozone assessment 2018).  The mixture example gives
  13,0.
* **Articles**: 2 (scope), 3(42), 5(1), 10(1) and the training topics,
  11(1) second subparagraph, 11(2), 11(3), 11(5) ("up to 4 years"),
  12(15), 13(3), 13(4), 13(5), 16(1), 35(1), 35(5)(a), 35(6), 38; recitals 3,
  7, 8, 16, 19.  Each says what the design says it says.
* **No amending act** exists for 32024R0573 on 2026-12-20 (the `amends`
  relation returns nothing).  NINE corrigenda exist: see S1-1.
* **Engine, section 3.3 and 3.4**: the ten Peng-Robinson rows at P1 were
  re-run with the design's pressures and reproduce (COP, discharge and
  isentropic temperatures, vapour fraction, VHC, valve share, and the last
  column): propane valve 264.098 K against evaporator `Tsat` 263.151 K,
  `Q_sensible_kW` -2.030, ledger row -3.016e-3 kW, the "BELOW its dew point"
  advisory with g(V=1) = -0.0285142.  Carbon dioxide: Span-Wagner subcritical
  exit 0, COP 4.310, VHC 14 863, valve T = `Tsat`; Peng-Robinson
  `saturatedLiquid` at 80 bar exit 2 with the quoted sentence; Peng-Robinson
  cooler at 90 bar exit 0, COP 2.771, `Tsat` 245.027 K against valve
  263.329 K, evaporator -1.051 kW; Span-Wagner cooler at 90 bar exit 2 with
  the quoted `T_sat asked at p = 9000000` sentence.
* **Code locators**: `PhaseChanger.cpp:95-107` (`saturationT` calls
  `pureSaturationTemperature`), `SpecifiedFlash.cpp:465-466` and `:481`,
  `Compressor.cpp:153`, `ReferencePureFluid.cpp:114-117`,
  `Compressor.cpp:225` (KPI block, no density), `Valve.cpp:319-322`,
  `heatPumpCycleFacts.ts:174-180`, `theoryGuide.tex:28106`,
  `eduToolsGuide.tex:1192`, `docs/ai/edutools.md:38`,
  `c776-...md:597`, `R1234yf.dat:14-15`, `CO2.dat:50` all open on the lines
  claimed.
* **E3**: four fluids print `T_out_isen` below the condenser's `Tsat`
  (isobutane 303.9, butane 304.6, R-1234yf 304.3, R-1234ze(E) 305.8 against
  308.15 K).  Confirmed.

## S1 -- must change before any slice starts

### S1-1.  The regulation HAS been corrected; one quoted row is stale, and the design's remark on it is the uncorrected misprint

Evidence.  Corrigendum of 24.3.2025, OJ L 2025/90271, all 24 languages
including English, ELI
`http://data.europa.eu/eli/reg/2024/573/corrigendum/2025-03-24/oj`
(CELEX 32024R0573R(05), cellar `80ed0483-0883-11f0-b1a3-01aa75ed71a1`),
point 14: Annex IV, point 7(d), for "fluorinated greenhouse gases with a GWP
of 750 for chillers above 12 kW" read "fluorinated greenhouse gases with a
GWP of 750 **or more** for chillers above **a rated capacity of** 12 kW".
The design's row 7(d) quotes the uncorrected text and adds "(the row prints
no "or more")".  Section 2.1 says "Not checked: whether L1 has been amended
or corrected".  It has, nine times:

| CELEX | date | languages |
|---|---|---|
| 32024R0573R(01) | 2024-02-28 | ES |
| R(02) | 2024-04-25 | PL |
| R(03) | 2024-11-19 | CS DA DE ET FR IT NL |
| R(04) | 2024-12-17 | PT ES (PT: Article 11(7); Annex IV 7(b) "igual ou inferior a 12 kW"; 8(e)) |
| R(05) | 2025-03-24 | all, including EN (14 points) |
| R(06) | 2025-05-07 | DE HU NL |
| R(07) | 2025-06-18 | DE |
| R(08) | 2025-07-01 | GA |
| R(09) | 2026-02-04 | IT |

Other points of R(05) that touch what the design cites: Article 10(1)
introductory wording (cross-references 8(2) -> 8(1); the words the design
quotes are unchanged), Article 13(6) (the shortage exemption for reclaimed
gas under 13(4)/(5)), Article 13(19) (see S2-1), Article 32.  The
consolidated text `02024R0573-20240220`, version 000.005, carries the
correction (its 7(d) reads "GWP of 750 or more for chillers above a rated
capacity of 12 kW") and still prints "150 GWP or more" in 7(b).

Decision.  Row 7(d) is rewritten from the corrected text and the remark is
deleted.  `refrigerantLaw.json` records, per source: the act's ELI, the
consolidated version identifier read (`02024R0573-20240220 — 000.005`) and
the LIST of corrigenda and amending acts found on `readOn` with their CELEX
numbers.  "Re-read from the consolidated text" stops being a later task of S2
and becomes the entry condition of the law slice.  The Official Journal act
plus the English corrigendum is what binds; the consolidated text is the
reading aid and says so of itself ("has no legal effect").

### S1-2.  The product standard the design calls current is superseded

Evidence.  IEC 60335-2-40, **Edition 8.0, 2024-12**, publisher's free preview
`https://assets.vde-verlag.de/iec-normen/preview-pdf/info_iec60335-2-40%7Bed8.0%7Db.pdf`,
Foreword: "This eighth edition cancels and replaces the seventh edition
published in 2022.  This edition constitutes a technical revision."  Its
listed changes are (a) Clause 12, (b) Clause 19, (c) Clause 20, (d) Clause
21, (e) Clause 22 and (f) "Annex LL has been deleted and replaced by a
reference to IEC TS 63542:2024"; none of them is about charge limits.  The
design (sections 1, 2.1 L2, 2.7) presents edition 7.0 as the standard and
never mentions an eighth.

Decision.  The page states the fact in its true tense: the coverage of
flammability classes A2 and A3 and the new charge limits ENTERED with edition
7.0 (2022-05), quoted from that foreword; the edition in force at the IEC is
8.0 (2024-12), quoted from its foreword; both forewords are sources with
their own locators.  The same preview's scope gives a sentence the chapter
can use and the design did not read: "This standard does not take into
account refrigerants other than group A1, A2L, A2 and A3 as defined by ISO
817.  Flammable refrigerants are limited to those of a molar mass of more
than or equal to 42 kg/kmol" (so ammonia, a class B fluid, is outside that
product standard, and so are hydrogen and methane).  Which edition the
European EN adopts, and whether it is cited in the Official Journal under a
directive, stays "not read" and is said so on screen.

### S1-3.  The 334 g -> 988 g propane figure does not ship

Evidence.  Section 2.7 takes it from a news item (L7) and proposes to quote it
"labelled as a secondary report".  The project rule is "cite the PRIMARY"
(CLAUDE.md section 7); `check_lesson_references` admits a reference only with
a `verified` record whose method is crossref, pdf, catalogue or official
(`bin/curate/check_lesson_references.py:20-22`), which a news item cannot
carry.  The figure is also conditional (room size, airflow, tightness
class) and on a safety matter.  A search for a free primary of Annex GG found
none; the previews of editions 7.0 and 8.0 stop before the annex.

Decision.  No charge in grams and no charge formula appears on the page, in
the JSON or in the Theory Guide until Annex GG is read in a bought or
library copy (the owner's institution is the route; that is a fact only
Vítor holds).  The page says in words what the foreword says (coverage
added, limits raised subject to named measures) and stops.  L7 is removed
from the sources table.  The same rule removes the law-firm note of
1 December 2026 in section 2.10: the page states the PFAS proposal's stage
only from the Agency's own documents, and "not read" beyond the June 2026
slides.

### S1-4.  Section 3 of CLAUDE.md is not met per slice

Evidence.  CLAUDE.md section 3: "Every new capability, in the same slice:
Theory Guide section with a `\label` ... the block's Theory/F1 link ...
Tutorials Guide + catalogue + the `docs/ai` file + capability index; PDFs
rebuilt.  Every brief lists these four as acceptance."  The design's S2
acceptance has none of the four; S1 has catalogue rows only; all of section
5.5 is parked in S3, AFTER the recommended path makes the law group "live".
A live group with no Theory Guide section is exactly the state the rule
forbids.

Decision.  Three landing slices, each with its four:

* **L (law half, live)**: `refrigerantLaw.json`, `refrigerantLawFacts.ts`,
  steps F1, F7, F8, F9, F11, the homes they need, the gate;
  Theory Guide `\subsection` with `\label{sec:refrigerant-law}` whose table
  is GENERATED from the JSON (S2-4); the group's Theory link opens it;
  EduTools Guide paragraph; `docs/ai/edutools.md` and the capability index;
  PDFs rebuilt; BRAIN row.  No Tutorials Guide row (no case).
* **S1 (cases)**: Tutorials Guide + `docs/tutorials-catalogue.md` rows and
  READMEs in the same slice as the cases; PDFs rebuilt.
* **E (energy half, live)**: F2-F6, F10; Theory Guide
  `\label{sec:refrigerant-choice}` (VHC, ledger share, reduced condensing
  temperature as implemented); link; guides; PDFs.

S3 as a slice disappears; "the owner reads the law part first" is an
acceptance line of slice L.

### S1-5.  The gate `check_dated_readings` as specified cannot be built, and would not have caught the one real defect on the table

Evidence.  (a) It "reads the vitest snapshot of the step": the tree tracks no
snapshot (`git ls-files | grep -c '__snapshots__\|\.snap$'` = 0), and a text
gate in the PRE lane reads tracked files.  (b) CLAUDE.md section 2: "A gate
names the real defect it would have caught."  The design names a
hypothetical ("an Annex IV date typed into prose, left behind by an
amendment").  A real one now exists, S1-1: a row quoted from a text that a
corrigendum had changed 21 months earlier.  The gate as specified checks
FORM (source, locator, quote, `readOn` present) and passes that row.  (c) Its
fourth clause (a legal number in the lesson module outside a facts call)
overlaps `check_lesson_typed_numbers.py`, which already holds typed literals
to their home, and a year pattern "2020 to 2050 beside January" will hit
history the lesson legitimately tells (1 January 2019, Kigali).

Decision.  Split it in two and say what each catches:

1. **PRE, text, file-only** `check_dated_readings`: for every file declared a
   dated reading, each row has `source`, `locator`, `quote`; each source has
   `readOn`, the version identifier read and the list of corrigenda and
   amending acts seen (S1-1); every `quote` is not from a source marked
   `secondary`; the facts module exports the `readOn` string and the step
   components import it (a grep of the import and of the rendering call, no
   snapshot); no row's `date`, `threshold` or GWP value appears as a literal
   in `heatPumpCycleLesson.ts`, `coldFromHeatLesson.ts` or a `.tsx` (the
   literals to look for are READ from the JSON, not a year regex).  Defect
   named: S1-3 of this review (a secondary figure on its way to the page)
   and the second home of a legal number.  Sabotages: delete `readOn`; mark a
   quoted row's source `secondary`; type one JSON date into a step body.
2. **NIGHTLY, network, warning** `check_law_currency`: asks the Publications
   Office endpoint for the acts that correct or amend each CELEX in the file
   and for its consolidated versions, and compares with the recorded list.
   Defect named: S1-1, which this query finds in one call (it is the query
   this review ran).  A warning, never a red, and never in the PRE lane (a
   gate must not depend on the network).  The age warning of the design
   folds into it.

## S2 -- should change

### S2-1.  Two rules a reader of "what may be sold, and from when" needs are missing

Evidence, Official Journal text as corrected.  Article 13(19): "The putting
into operation of any equipment or utilisation of any product listed in
points 2(b), 4, 5(c), 7(b), (c) and (d), 8(b) to (e), 9(b) to (f) ... of
Annex IV after the respective prohibition date ... shall be prohibited unless
the operator can provide evidence that: (a) the relevant safety requirements
at the particular location do not permit ...; or (b) the equipment or
product was placed on the market before the relevant prohibition date".
Article 11(1), fifth subparagraph: one year after each Annex IV date,
subsequent supply of equipment lawfully placed before it is allowed "only if
evidence is provided" of that.  Also: Annex IV's headings limit points 7 to
9 to STATIONARY equipment, and Article 11(1) exempts military equipment.

Decision.  Add the two as rows of section 2.4's "around the table" and of the
JSON; problem P1 of section 5.1 ("a 6 kW split ... on 1 February 2027") is
unanswerable without them, because "sold on a date" is not "placed on the
market on a date".  The quiz item "whether a monobloc heat pump of 10 kW
sold on a given date may contain a given fluid" is reworded to "placed on
the market".

### S2-2.  E1 misstates the engine's verdict on the carbon-dioxide run

Evidence.  Scratch re-run (Peng-Robinson, cooler `outletT 308.15 K`, 90 bar):
`reports/balances/exergyBalance_byUnit.csv`, evaporator row, outcome
`VIOLATES`; `reports/laws/summary.csv`: `secondLaw ... VIOLATES`, `exergy ...
VIOLATES` (3 hold, 1 violates).  The process exit is 0.  The design (section
6, E1) says the row came "in a run that exits 0" and asks "whether a negative
`Ex_destroyed_kW` should have been a verdict other than HOLDS (the propane
run printed -0.003 kW, the carbon dioxide run -1.051 kW)".  For carbon
dioxide the verdict already is other than HOLDS; only propane's -0.003 kW
(3.9e-5 of the shaft work) holds, inside the ledger's tolerance.

Decision.  Rewrite the E1 tail: the question to the engine session is whether
a law verdict VIOLATES should leave exit 0, not whether the ledger noticed.
Also say in section 3.3's method that the transcritical scratch case had its
`system/postDict` view removed: with the shipped view the run exits 2
("unit operation 'condenser' (phaseChanger) publishes no diagnostic
'Tsat'"), which S1's transcritical cases will meet.

### S2-3.  The recorder's refusal rule is testable, but only one of its three clauses discriminates, and its inputs are mis-stated

Evidence.  Scratch table at P1 (valve `T_out` minus evaporator `Tsat`, K;
count of dew/bubble advisories in the log; smallest `Ex_destroyed_kW`):

| fluid | dT, K | advisories | min ledger row, kW |
|---|---|---|---|
| propane | +0.947 | 3 | -3.0e-3 |
| propene | +0.120 | 6 | -4.5e-5 |
| R-32 | +0.155 | 6 | -4.5e-5 |
| R-134a | +0.058 | 3 | -5.8e-6 |
| R-1234ze(E) | +0.044 | 3 | -3.5e-6 |
| butane | -0.021 | 3 | +2.6e-2 |
| ammonia (cubic) | -0.301 | 3 | +1.4 |
| isobutane | -0.130 | **0** | **+0.14** |
| dimethyl ether | -0.057 | **0** | **+0.084** |
| R-1234yf | -0.009 | **0** | **+0.004** |
| carbon dioxide (Span-Wagner, subcritical) | 0.000 | 0 | +2.6e-8 |

Three defective rows carry no advisory and no negative ledger row; only the
temperature clause refuses them.  Its margin is sound: the smallest defect
is 3.4e-5 relative (R-1234yf) against the 1e-6 tolerance, and the clean rows
give exactly zero.  But (i) the design says the recorder "reads ONLY goldens
and the two ledger files": the ledger files and the log are run output,
tracked nowhere (`git ls-files` holds no `reports/`), and `expected` pins
neither ledger rows nor advisories (heatPump01's `expected`: 55 kpi, 8
stream, 6 boundary, 12 utility rows).  The precedent
`bin/curate/c776_heatpump_fixtures.py` RUNS the engine on scratch copies at
the build stage.  (ii) Nothing checks the HIGH-pressure end: the condenser's
`Tsat` is from the same second home, and the valve inlet is single-phase, so
no temperature pair exposes it.

Decision.  The recorder runs each case (build stage, as c776 does) and
refuses a row unless: valve `T_out` = evaporator `Tsat` to 1e-6 relative;
evaporator `Q_sensible_kW` <= 1e-9 x |Q|; the evaporator's and the
condenser's `Tsat` equal the two saturation temperatures of the companion
props run ON THE SAME PACKAGE at the two pressures to 1e-6 relative; every
ledger outcome is HOLDS and every `Ex_destroyed_kW` >= -1e-9 x shaft work;
no dew/bubble advisory.  Its `--selftest` feeds it a propane case on the
unfixed path (or a fixture of this review's propane result block) and
expects the refusal: that is the sabotage.  E1's closing evidence gains the
line "the phase changer's `Tsat` on a phi-phi package is the equation of
state's own (fugacity equality), the vapour-pressure correlation is not
consulted", because the design leaves open WHICH of the two homes wins and
the companion-run rule only works with that one.

### S2-4.  Numbers the student would see twice, with no single home named

1. **The law table in the Theory Guide** (section 5.5: "the law as a dated
   table") is a second home of every date, threshold and GWP, typed in TeX,
   read by neither gate.  Decision: generated from `refrigerantLaw.json` by a
   `bin/curate` script registered in `generated_artefacts` (precedent:
   `bin/curate/c560_column_network_tex.py`), with `readOn` printed in the
   caption.
2. **VHC** appears in F2, F3, F10, quiz and problem P2 and is today a
   product formed "by the facts function" from two engine rows; the suction
   volume for 1 MW is a second derived number.  Zero physics in TypeScript
   means the product is formed once.  Decision: until E2 lands, the RECORDER
   writes `VHC_kJ_m3` into `refrigerantCyclesTable.json` with its two
   operands and the tag "saturated suction only"; the facts function reads
   it; after E2/E6 it is an engine KPI and the recorder copies it.
3. **"heat, kJ/kg" and `Q_kW` at 1 kg/s** are the same digits under two
   units: both read the one row `condenser Q_kW` and the label says "per kg
   circulated, 1 kg/s".
4. **The two pressures of each case** live in the case header, in
   `flowsheetDict` and in the table; for heatPump01 an `anchor` row ties them
   to the props case (README:42).  S1's acceptance gains the same anchor per
   case.
5. **The ammonia row**: F2's ammonia numbers and the chapter's existing live
   cycle at the declared point must be one read (`heatPump01`'s golden), and
   the Peng-Robinson ammonia row beside it must be labelled so that 4.647 and
   4.638 are not read as one quantity with two values.
6. **Carnot bounds** (6.85, 5.55, 8.52: recomputed here, correct) come from
   `carnot()` on the two `Tsat` KPIs, not from the declared temperatures.

### S2-5.  The summary sentence of section 4 is false outside the table

"Every fluid that passes the 150 threshold is either flammable, toxic or
high-pressure" is offered as "the owner's question answered".  The design's
own GWP table carries R-1233zd (Annex II, 3,88), which the chapter does not
cycle and which this reviewer RECALLS (not read) as a non-flammable,
low-toxicity, low-pressure fluid.  Decision: the sentence is scoped to "of
the eleven fluids in this table" and the limits box names that the table is
not the market; R-1233zd either leaves the GWP table or stays with the
remark that it is listed for the threshold arithmetic only.  The sentence
also waits for the safety-class column (S2-6): without classes read, "is
flammable" for the two tetrafluoropropenes has no source.

### S2-6.  Safety classes: no free legal primary for ISO 817 was found; what can be cited instead

Searched.  The regulation assigns no class (its Annexes carry GWP only).
ISO 817:2024's preview stops before clause 6 and the table.  EN 378-1: not
open.  The joint factsheet of the UN Environment Programme's OzonAction and
the American society that maintains Standard 34 ("Update on New Refrigerants
Designations and Safety Classifications", May 2025 edition listed at
`https://www.unep.org/ozonaction/resources/factsheet/update-new-refrigerants-designations-and-safety-classifications-may-2025`,
repository handle `https://wedocs.unep.org/20.500.11822/29025`) exists and is
free; both hosts answered 403 to this session, so its table was NOT read
here, and the society's copy carries a no-reproduction notice.  It gives
Standard 34 safety groups, the system ISO 817 shares, not ISO 817's own
table.

Decision.  (a) The column is titled by what is read: "safety group (Standard
34, as listed in the UNEP factsheet of <edition>)" if a builder with
ordinary web access reads the factsheet, cell by cell, with the edition date
as `readOn`; it is cited, not reproduced as a table image.  (b) If it cannot
be read, the column stays out of the page (an empty safety column on a
safety step is worse than none) and F9 says in words only what the read
texts say: the regulation's recital 16 ("toxic, flammable or highly
pressurised"), the product standard's scope sentence of S1-2.  (c) A second,
legal and free primary exists for the HAZARD, not the class: the harmonised
classification of Annex VI to Regulation (EC) No 1272/2008 (flammable gas
and acute toxicity categories for propane, butane, isobutane, ammonia,
dimethyl ether).  It was NOT opened in this review; if used, it is its own
column under its own name, never mapped to A3 or B2L by the page.  (d) The
"working expectation" list of section 2.8 is deleted from the design before
it becomes a brief: a builder who sees recalled classes in the design will
type them.

### S2-7.  Reference URLs must be https

`check_lesson_references` rule 2: "every URL is https".  The design's ELI
(`http://data.europa.eu/eli/reg/2024/573/oj`) and fetch address are http.
Decision: sources are recorded as `https://data.europa.eu/eli/...` (the same
resource), with the corrigendum's ELI beside it.

### S2-8.  Shipping the law half first: accepted, on other grounds than the one given

The split is sound: nothing in F7-F9 and F11 needs an engine row, and E1 has
been open since C776.  The reason given ("the first prohibitions for small
heat pumps apply on 1 January 2027") is a calendar, not a technical reason,
and a teaching page has no deadline; it must not be the reason a law page
goes live before the owner has read it.  Conditions: S1-1 to S1-5 closed;
F9 written under S2-6 (b) if classes are unread; the group's title and first
step say that the energy comparison is coming and why it is not there (the
owner asked for both halves; a law-only group must not read as the answer to
"why some gases are better"); F10 does not ship as a half-empty table.

## S3 -- notes

1. **7(b)** prints "with a GWP of 150 GWP or more" in the Official Journal
   and still in consolidated version 000.005; the design writes "150 or
   more" under "word for word where quoted".  The JSON `quote` field carries
   the text as printed.
2. **Article 13(3)** applies to "fluorinated greenhouse gases" (not Annex I
   only) and its first sentence (equipment of 40 t CO2 equivalent or more)
   predates 2025; **13(5)**'s reclaimed/recycled exemption has no end date;
   13(3) and 13(5) exempt military equipment and cooling below -50 °C.
   One line each if the rows are shown.
3. **Portuguese text**: corrigendum R(04) of 17.12.2024 fixed the Portuguese
   Annex IV 7(b) and 8(e).  The page is English; if a Portuguese quotation is
   ever shown, it comes from the corrected text.
4. **1 kg/s basis: accepted.**  Reasons (ii) and (iii) of section 3.1 hold
   (an intensive table loses nothing; a fixed duty would be a flow typed
   from a first run).  The fixed-duty question is answered by VHC, under
   S2-4 item 2.
5. **Section 3.2**: `propane.dat` does carry a `reviewStatus autoPromoted`,
   but inside a fitted sub-block (line 93), not at record level; "none
   declared" is right for the record and should say "at record level".
6. **Binary and source differ**: line numbers were read at `e5c34c9423`, the
   scratch binary's banner says `369bdaa37a`.  The lines cited are the same
   in the worktree at `8556270481`; the brief to the engine session should
   name the commit the binary was built from.
7. **Antoine extrapolation advisories** ("vapour pressure evaluated at T =
   369.83 K, OUTSIDE its declared Trange", four in the propane run) should
   vanish with E1 if the phi-phi path stops consulting the correlation; if
   they remain, S1's recorder treats them as a column, not as silence.
8. **E3 closing evidence** ("isobutane prints `T_out_isen` = 308.15 K") holds
   only when the condensing pressure is the package's own psat(308.15 K);
   word it as "`T_out_isen` = the condenser's `Tsat`, vapour fraction below
   one".
9. **Kigali (2.9) and PFAS (2.10)** were read by the design through a
   summarising fetch and slides; they enter the JSON only after the builder
   reads Article 2J in the treaty text and the Agency's own page, as the
   design already says for the first.
10. **Naming**: the design keeps to ISO 817 numbers and chemical names; the
    review found no product or brand in it.  `R1234yf.dat:15` names a
    third-party library in `reviewReason`; if the review-state column prints
    that string on screen it must be mapped to plain words first.

## Gates and tests named, per slice

| slice | gate or test | what it reads | sabotage |
|---|---|---|---|
| L | `check_dated_readings` (PRE) | `refrigerantLaw.json`, facts module, lesson modules, `.tsx` | delete `readOn`; mark a quoted source `secondary`; type a JSON date into a step |
| L | `check_law_currency` (NIGHTLY, warning) | Publications Office endpoint against the recorded corrigenda list | drop R(05) from the recorded list |
| L | `check_lesson_references` (exists) | sources with `verified` records, https | an http ELI |
| L | generated TeX table `--check` | JSON against `docs/theoryGuide.tex` block | edit one date in the TeX |
| L | vitest: facts booleans (below 150, below 750, fluorinated) from annex rows; quota quotients | JSON | |
| S1 | recorder `--check` and `--selftest` (S2-3) | runs of the cases, companion props runs | the propane result block of this review |
| S1 | balances: mass, element, energy closure of every new case in every `bin/runTests` mode; `anchor` rows on both pressures | goldens | |
| S1 | `check_one_number` on the ammonia row against heatPump01's README | published outputs | |
| E | vitest: F2 and F10 strings equal per fluid; VHC read, not formed | generated table | |
| E | `check_lesson_typed_numbers` | lesson literals against goldens | |
