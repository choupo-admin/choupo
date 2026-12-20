# EduTools backlog close-out audit (2026-12-20)

Read-only audit. No code was changed. Tree: `claude/choupo-simulator-new-session-s494v2`
at `b9021a2dcd`, merged into the auditor's worktree. Each row of `BACKLOG.tsv` was read
in full (or, for the longest rows, its open clauses), together with its design under
`docs/design/`. Each clause was measured against the tree: `gui/src/ui/methods/registry.ts`,
`curriculumTree.ts`, the tests, `\label`s in `docs/*.tex`, the cases under `tutorials/` and
`git log --grep`. A clause that could not be verified is listed as REMAINS.

Scope: the 14 items named by the coordinator, plus every OPEN or PARTIAL row whose title
begins with "EduTool"/"EduTools" (C525, C588, C633, C656, C665, C666, C722, C745, C747,
C776, C777, C778, C1000). C677 is a "Motor:" row and is included because it was named.

Facts measured once, used below:
* 160 `*Tool.tsx` files, and all 160 are in the handbook list that
  `gui/tests/lessonDocument.test.ts:117` asserts (`comm` is empty). `registry.ts` has
  160 `live` entries and one `planned` entry (`stages-to-hardware`, line 884).
* `curriculumTree.ts` holds no `toWrite:` node: the only match is the `ToWrite`
  interface at line 57. `gui/tests/curriculumTree.test.ts:54` asserts that every live
  tool is a chapter of exactly one node, so there are no orphans.
* The reader-address test is `gui/tests/noReaderAddress.test.ts`. It runs the regex
  `you|your...` over `gui/src`, with four files and the listed directories excluded,
  each with a written reason.
* The tool-id URL boot is `bootTool()` (`registry.ts:2873`). It accepts only a live id
  and has no table of old tool ids. `chapters.ts` aliases chapter slugs only.

Tags: BUILDABLE-NOW (no engine change), WAITS-ENGINE (an engine request), OWNER (only
Vítor can do it).

## Verdicts

C535 | REMAINS:
- The ~80 old pages converted to handbook form: DONE (160/160 asserted, lessonDocument.test.ts:117).
- Second-person address removed: DONE (noReaderAddress.test.ts).
- Gates' DOMAINS for feed-stage, UNIFAC, exergy, pump, compression, COSMO-SAC, PC-SAFT, entropy and temperature: DONE (`bin/curate/check_lesson_knob_domains.py`); the PC-SAFT TYPED 3.328 entry is gone.
- Anecdote tool ids renamed to subject names, with the old URL still working: `which-towel-dries-first` (registry.ts:1337), `why-did-it-not-dry`, `distillation-not-the-villain` are still the ids. BUILDABLE-NOW.
- Case `dryer04_two_rooms` and its recording `twoRoomsDecisionRecorded.json` via `bin/curate/c535_two_rooms_decision.py` do not exist (the script and json are absent; whichTowelFacts.ts:28 says the witness is an interim). BUILDABLE-NOW (laptop record).
- `columnNetworkRecorded.json` was recorded 11-30 (4a7dfaf9fe); the row says column23 now runs fullMESH and the record must be redone. BUILDABLE-NOW (laptop: re-run `bin/curate/c560_column_network_table.py`).
- McCabe-Thiele legend does not follow R and q in the worked examples (state shared with the Explorer): no commit found. BUILDABLE-NOW (verify first).
- Family figures in the catalogue: not verified; the home is now the curricular tree (C674), so the clause may be obsolete. BUILDABLE-NOW (decide or strike).
- Engine findings from the Drying pilot (ConvectiveDryer contact area, kpi a_w in batchDryer, BatchDryer humid heat): WAITS-ENGINE (SESSIONS.md:74, 2026-12-06).
- Vítor sees Drying and the door: OWNER.
- 6 to 8 real students, old version against new: OWNER.

C672 | REMAINS (G1-G6 landed: c75390d993, c3aebde074, 34bdb53ebf, a4d5fcc2b5, 6ee4eb2f2a, e7b1afb7e1, ed84a83510; column35/36 cases; sec:column-as-a-system and sec:glass-lab exist):
- G7 closing (Fable reviewer reads every ILLUSTRATIVE mark against design section 3.2; WASM rebuild): no G7 commit found. BUILDABLE-NOW (reviewer), with the WASM rebuild by the architect.
- S1 engine: MESH per-stage `L_kmol_h`, `V_kmol_h` in `ColumnPublish.cpp` (only ColumnTotalReflux.cpp:564 prints V), and a test that they equal G3's `deriveTraffic`. WAITS-ENGINE (in the design's slice table; no request to Main found in SESSIONS.md, so it must be sent).
- Vítor listens to the sound (G5) and sees the screens: OWNER.

C673 | REMAINS (laval-nozzle is live in Pressure and flow, sec:laval-nozzle):
- Over- and under-expanded jets are named but not drawn (lavalNozzleLesson.ts:351). BUILDABLE-NOW.
- References are only bibliographic records; Perry 6 and HEI not cited. BUILDABLE-NOW (laptop, with `~/Choupo-Literature`).
- Ejector efficiencies assumed and unmeasured; an engine ejector is C777: WAITS-ENGINE (C777).
- Data finding C678 (N2/O2 ideal-gas Cp): WAITS-ENGINE (C678 OPEN).
- Vítor validates: OWNER.

C674 | REMAINS (no `toWrite` node left; no orphans, by curriculumTree.test.ts:54; the one-home tree replaces the shelves whose labels contradicted each other; S2+S3 home landed, 01a0a2f635 and others; the step-0 entry chapters all written, C747):
- The "engine flagged N caveats" banner at the entry of Drying, Thermodynamics and Reactors: the row leaves to a later slice a sentence on each entry page saying which laws are flagged and why they do not touch the page's number. `EngineCaveats.tsx` has no such text. BUILDABLE-NOW.
- Drying entry: references copied and not re-read; the superheated-steam column has no verified source. BUILDABLE-NOW (laptop literature).
- Vítor validates the Drying entry (the mould): OWNER.

C679 | REMAINS (L1 piston and P1 3D landed: ca3bee235b; thermo-experiments live; case props/thermo/piston01_adiabatic_n2):
- L2 heat pump: the heat-pump-cycle chapter (C776 A1-A3) covers the cycle, but there is no bench inside thermo-experiments. BUILDABLE-NOW, or strike it as covered by heat-pump-cycle (architect decides).
- L3 sealed tank (`steam04_rigid_tank_isochore`, sec:isochore-two-phase). BUILDABLE-NOW (design section 7: no engine needed).
- L4 throttling valve (`throttle01_gas_inversion`, sec:isenthalpic-gas). BUILDABLE-NOW.
- L5 binary boiled under a piston (`boil01_binary_isobaric_charge`, sec:isobaric-boiling-range). BUILDABLE-NOW.
- The design's own status line ("DESIGN, nothing built") is stale. BUILDABLE-NOW (one line).

C705 | REMAINS (A1-A3, A5, A6 landed; batch31_glass_bed_packings; glass-adsorber live):
- A4 augmented and schematic modes (q/q* per cell, zone of mass transfer): WAITS-ENGINE C706 (SESSIONS.md:5323, 2026-12-13; C706 OPEN).
- E2: the gauge reads the centre of cell 1: WAITS-ENGINE C706.
- Pick a particle (its cell's c, q, P): needs the per-instant profile, WAITS-ENGINE C706.
- Knobs for superficial velocity (0.02-0.15 m/s) and feed CO2 fraction (0.05-0.30) (design section 4). BUILDABLE-NOW.

C720 | REMAINS (F0-F5c landed: 41581b6f10, c67d00934e, 8a3594599a, f67a851c0b, 9810f0c1cc):
- F5d: `plug-flow-reactor` home, and fold `levenspiel` step 1 (design :822). It waits for C747 X1. BUILDABLE-NOW, after X1.

C721 | REMAINS (G1-G3 landed in 33435daa52, with b416cf9fa0, bc0a917a6d, fdc4d7f303; C745 closed the Lewis number of the chart):
- G4-G5, the property numbers (Pr, Sc, Le, ...) from the engine: WAITS-ENGINE C740, C741, C742 (SESSIONS.md:5351, 2026-12-15 04:00).

C722 | REMAINS (census, design, G gate, slices A-D and the nine unassigned rows landed: 3a2ed128ac, d34b52f60c, d848ca9158, 21d7cb8014, d09971dccd, 3e4101778b):
- Slice Z: one mechanical pass over unit strings (design N9, :407). BUILDABLE-NOW.
- Slice T: the non-lesson text that says duty is Q in kJ/kmol, bar and kmol/h (design :30-37). Make it say what the engine prints. BUILDABLE-NOW.
- `bin/curate/lesson_notation_debt.tsv` still holds 7 rows. BUILDABLE-NOW (inside Z/T or with reasons).

C755 | REMAINS (F0, H0, S1a, A1 steps 1-7 landed: 1126a46b5e, 252c342b57, cefb03318e, 9af506e710, 0c481e71d9; stages-to-hardware is `planned`):
- S0 sources: read Perry 9th Sec. 14, Kister, Treybal, Seader; write each heuristic row with its page or strike it. BUILDABLE-NOW (Fable or Opus, laptop literature).
- A2a, steps on engine runs and sources already read (Perry Eq 14-142, Danckwerts, Austgen, Tsai). BUILDABLE-NOW, except steps 11-12.
- Steps 11-12 need R9: packedAbsorber prints `lambda_<c>`, `HETP_equivalent_<c>` and the liquid-film share (absent: only an internal `filmShare` profile column, PackedAbsorber.cpp:1066). WAITS-ENGINE R9 (SESSIONS.md:5372, 2026-12-16 01:10).
- A2b, the two heuristic tables: after S0. BUILDABLE-NOW, after S0.
- Bed-height designSpec on packedAbsorber03: no designSpec in any absorption case. WAITS-ENGINE C715 (row waits_on; C715 OPEN, S4h/E2/E4 open).
- Theory Guide `sec:stages-to-hardware`, EduTools Guide, docs/ai, `status: "live"`, tree placement: come with A2.

C766 | REMAINS (engine solventScreen, case solvent04, tool solvent-screen; Explorer link ad54950ce2):
- A test of one phase with the solvents in `components()`. BUILDABLE-NOW.
- pH and solutes beyond solvents: no engine request found. WAITS-ENGINE (to be asked).
- Screen and rebuilt WASM (`make wasm-gui`; the live run in the browser has not been exercised): OWNER, with the WASM build by the architect.

C604 | CLOSE. The one actionable clause, the goldens of the two new cases by `--record`, is in 02138a9b2b. The row itself puts the other two out of scope: ultrapure-water chemistry beyond pH "fica fora enquanto o motor não a imprime", and the oil/furnace ladder "continua aritmética da página".

C598 | REMAINS (doors 1 and 2 built: 4f4b0ab047):
- Door 3: the Drying chapter "Chart" opens the psychrometric chart at the stream's pressure (the tool already takes `&P=&T=&Y=`). BUILDABLE-NOW.

C288 | REMAINS (slice 1 landed 2633bd976; the reaction-enthalpy chapter is live):
- Slices 2-3: correct the reactor duty by the named term, and its own line in the energy report. WAITS-ENGINE (no request found in SESSIONS.md; it must be sent).
- Slice 4: the EduTool reads that line. BUILDABLE-NOW, after 2-3. The scope goes to Vítor (the row says "âmbito ao Vítor"): OWNER.

C677 | REMAINS: an engine row (rigorous rate-based columns with reaction). WAITS-ENGINE C329 (THESIS) and the Main lane. No EduTools piece.

C525 | REMAINS (K0, K1, K2 landed: 01f9a80e58, f51e55f73d, cfbe385b37; economics-from-zero live):
- 16 concept-link debt rows "C525 K2: the home of this concept is new" in `gui/tests/conceptLinkDebt.tsv`: the neighbour marks are not placed. BUILDABLE-NOW.
- Tornado read on economics05 because economics04 is not re-recorded. BUILDABLE-NOW (laptop record, if wanted).
- R0's Portuguese script for Vítor: by Vítor's order to the coordinator, no Portuguese scripts. Strike it.
- Screen: OWNER.

C588 | REMAINS (K1, K2 landed: d7d40650d3; reboiler-condenser-choice live; partial-condenser and total-condenser now homed in columnSystemLesson.ts:118-119):
- A one-number test with calculated-to-bought. BUILDABLE-NOW.
- Marks in column-case-study, column-design and column-system (none of them names `reboiler-condenser-choice` today). BUILDABLE-NOW.
- Area-against-ΔT chart. BUILDABLE-NOW.
- Main requests E1 (one home for a column exchanger's utility) and E3-E7: WAITS-ENGINE (design c588, requests section; row waits C539 PARTIAL).

C633 | REMAINS (reviews A, B, C and corrections landed: 3fd17fb0ea, 8ee2bc70fb, 96662ba161, 57be57e768, 18e96f1770, eebfe38b9b):
- Criterion 2: every number inherited from old pages re-read in the primary source, or withdrawn. BUILDABLE-NOW (laptop literature).
- Criterion 3 (notation) is C722. Criterion 6 (page arithmetic moved to the engine) has no list. BUILDABLE-NOW (measure first).
- Criterion 7: a session with real students. OWNER.

C656 | REMAINS (design c656 and its independent review decided: fa983caf3f):
- L0a: case `steady/flash/vlle12_pair_strength_one_liquid` and its variants. BUILDABLE-NOW.
- L0b: `hxWorkflow3_tube_correlation_pair`. BUILDABLE-NOW.
- L1: chapter `logic-and-measurement`, steps 1-7, 10, 11, sec:logic-and-measurement. BUILDABLE-NOW.
- L2: steps 8-9, after C666 K0a; densities wait for N1. WAITS-ENGINE N1 (SESSIONS.md:5397, 2026-12-19 16:27); the root-count part is BUILDABLE-NOW.

C665 | REMAINS (K1, K2 landed; orders-of-magnitude live):
- N1 (molar mass of a state: air, and latent heats per kg of organics): WAITS-ENGINE (SESSIONS.md:5397).
- The Moody curve and the Turton cost curve are not drawn: their facts modules export no static data. BUILDABLE-NOW (record static tables by a generator).
- Screen: OWNER.

C666 | REMAINS (design and review decided: fa983caf3f):
- K0a cases (`props/compare/eosLadder01_...`, the activity-model copies). BUILDABLE-NOW.
- K0b generators (`bin/curate/model_appetite.py`). BUILDABLE-NOW.
- K1 chapter `choosing-a-model`, steps 1-4, 7-9, 12. BUILDABLE-NOW.
- K2: steps 5, 6, 10, 11. WAITS-ENGINE N1 (SESSIONS.md:5397), and after C656 L0.

C745 | CLOSE. 8c346623d8: psychro02_air_water on modifiedEucken (thermoPhysPropDict:43), golden re-recorded (Lewis_last 0.850543 -> 0.907365), chartDecisionRecorded.json re-read, README with the reason. The row's `waits_on C740` is not a clause of this row.

C747 | REMAINS (all eleven entry chapters live; no toWrite left; moves M1-M8 done: degrees-of-freedom in processFormulation, fugacity in gibbsChemicalPotential, vapour-pressure in pureFluidStates, speciation in ionicSolutions, time-constant in tankResponse, k-value/bubble/dew in phasesInContact, equilibrium-constant in reactionEquilibrium, newton-method in equationsToResult; P8b/P11b debt paid: 5a449148c0; reactionEquilibrium01 golden recorded: a202e262fa):
- X1: homes on the entry chapters that declare none (design :915). No commit found. BUILDABLE-NOW.
- 98-line `conceptLinkDebt.tsv` and 30-line `conceptDuplicateDebt.tsv`: the rows this item owns are not separated from the others. BUILDABLE-NOW (measure per item).

C776 | REMAINS (A0-A3 landed: heatPump01_ammonia_cycle, heat-pump-cycle live: 4f7de9349e):
- B0: case `heatPump02_water_vacuum_cycle` (absent). BUILDABLE-NOW.
- B1: chapter `cold-from-heat` in reduced form (sec:cold-from-heat). BUILDABLE-NOW.
- B2-B3, the complete form (LiBr/water, NH3/water): WAITS-ENGINE M1-M6 (SESSIONS.md:5398 and 5406, 2026-12-19).
- The two saturation temperatures of a pure fluid on phi-phi with no pureFluids kernel: WAITS-ENGINE (SESSIONS.md:5398).

C777 | REMAINS:
- An engine `ejector` operation: WAITS-ENGINE (SESSIONS.md:5406, M5).
- The vacuum-system chapter: after the engine operation. Its design is not written: BUILDABLE-NOW (design only).

C778 | CLOSE. da36f47fa8 does every clause: the diagnosis is written in the commit body, the chapter is rewritten on one thread, and the conclusion "questions to ask before signing" has seven questions, each linked to the section that answers it (SINES_QUESTIONS, blockDomId). Vítor's reading is not a clause.

C1000 | REMAINS (design, independent review and the architect's decisions landed: 9eca1d84bc; no `chemical-competition` entry in registry.ts):
- K1: steps 1-6, the industry cost curve and the marginal producer (`bin/curate/c779_cost_curve.py`, `chemicalCompetition*`, sec:chemical-competition). BUILDABLE-NOW.
- K2: steps 7-10, including geography (decision D-5/S2-10: a freight-per-tonne knob, one ad valorem duty knob, and the two-region equilibrium solved as a transport problem). BUILDABLE-NOW.
- K3: steps 11-13, quiz, problems, marks. BUILDABLE-NOW.
- Screen: OWNER.

## (1) BUILDABLE-NOW, ordered by size (smallest first)

1. **C679 design status line.** Replace "Status: DESIGN, nothing built" in `docs/design/c679-thermo-virtual-labs.md:3` with what landed: L1 (ca3bee235b), and P1 the 3D piston. Text only. The text gates are the reach.
2. **C766 one-phase test.** Add to `gui/tests/solventScreen*.test.ts` (or the case's README pin) a test that the screen keeps one liquid phase with the solvents listed in `components()`, read from the recorded run of `solvent04_screen_polystyrene`. No engine change.
3. **C588 one-number test and marks.** `gui/tests/reboilerCondenserChoice.test.ts`: the duty or area that both reboiler-condenser-choice and calculated-to-bought show must be equal. Place marks of its homes (nucleate-boiling, thermosiphon-circulation, film-condensation) in `columnCaseStudyLesson.ts`, `columnDesignLesson.ts` and `columnSystemLesson.ts`. Regenerate concept links (brief section 4).
4. **C598 door 3.** In the Drying chapter "Chart" (`psychroLesson.ts`/`PsychroTool.tsx`), open the chart at the stream's pressure through the existing `&P=&T=&Y=` seed. Add a vitest that the seeded P reaches the chart.
5. **C722 slices Z and T.** Z: normalise the unit strings of every `where` glossary to the engine's ASCII (`m3`, `J/(mol K)`, `-`) by one script pass, then re-run `check_lesson_notation`. T: correct the non-lesson text named at `docs/design/c722-notation-per-branch.md:30-37` so it says duty in kW (+ added), P in Pa and flows in kmol/s, as the goldens print. Pay or give a reason for the 7 rows of `lesson_notation_debt.tsv`.
6. **C535 tool-id aliases.** Add a `TOOL_ALIASES` map next to `bootTool()` (`registry.ts:2873`) so an old `?tool=` resolves to a new id. Rename `which-towel-dries-first` -> `equilibrium-moisture`, `why-did-it-not-dry` -> `dryer-diagnosis` and `distillation-not-the-villain` -> a subject id. Update `MethodToolId`, `curriculumTree.ts`, `chapters.ts` keys, `lessonReferences.json` and the generated files. Test: the old URL boots the new tool.
7. **C674 caveat sentence on entry pages.** For drying-balance, thermodynamic-system and reactor-balances, add one sentence under the caveat banner. It names the flagged laws (Antoine of N2/O2/Ar outside its window, water Cp(l), IF97 above Tc) and says why the page's number does not read them. Each claim is held by a test over the recorded caveat list (`case/engineCaveats.ts`).
8. **C747 X1, then C720 F5d.** X1: measure the entry chapters that declare no `defines`, and add `defines` only, with no prose rewritten. F5d: home `plug-flow-reactor` (terms "plug-flow reactor", not "PFR") and fold `levenspiel` step 1 (design c720 :818-822). Regenerate concept links. Pay the matching debt rows.
9. **C525 neighbour marks.** Pay the 16 `conceptLinkDebt.tsv` rows "C525 K2: the home of this concept is new". Mark equity-return, depreciation, working-capital, internal-rate-of-return and payback-time in plant-cost, plant-running-cost, economics-errors and product-to-investment, as rules L1-L8 allow.
10. **C705 velocity and CO2-fraction knobs.** In `GlassAdsorberTool.tsx` and `gui/src/case/glassBed.ts`, add superficial velocity 0.02-0.15 m/s and feed CO2 0.05-0.30 (N2 = 1 - CO2), written as dict overrides of `batch31_glass_bed_packings` (a miss throws). Declare both in `DOMAINS`. Test that the override hits a declared key and that the KPIs equal one recorded run.
11. **C673 jets drawn.** In `LavalNozzleTool.tsx`, draw the over- and under-expanded jet schematics from the `Regime` that `lavalNozzle.ts:269` already returns. Remove the "named here and not drawn" limit sentence. Test the regime-to-figure mapping.
12. **C535 laptop records.** Re-run `bin/curate/c560_column_network_table.py` on column23's fullMESH and commit `gui/src/case/columnNetworkRecorded.json` with the diff explained. Check whether the McCabe-Thiele legend follows R and q in the worked examples, and fix the shared state if it does not.
13. **C665 static curves.** A generator under `bin/curate/` exports the Moody curve (from pipe cases' golden rows or a recorded native scan) and the Turton cost curve (plant-cost's function over the in-range sizes) as static json. Add `_e()` rows and REUSE rows, and draw them in `OrdersOfMagnitudeTool.tsx` charts C4/C5.
14. **C755 S0 sources** (Fable/Opus, laptop literature). Write section 5 of `docs/design/c733-c755-column-design-chapters.md`: each heuristic row of tray-vs-packing and absorber type with book and page, or struck. Plan OCR for Kister or strike its rows.
15. **C755 A2a** (after S0 for A2b). `stagesToHardware{Lesson,Facts}.ts` steps 8-10 and the steps on runs and read sources. Home `physical-and-chemical-absorption`, sec:stages-to-hardware, EduTools Guide, docs/ai. Set the tool `live` in the Distillation node after equilibrium-or-rate-based. Steps 11-12 stay out until R9.
16. **C535 dryer04_two_rooms** (laptop). Case `tutorials/batch/drying/dryer04_two_rooms` (choupo-record skill): two trays in two gas states, one run, or two sibling cases if the batch driver takes one dryer per flowsheet. Write `bin/curate/c535_two_rooms_decision.py` to the shape at `whichTowelDecision.ts:24-27`, record the json, and retire the interim witness.
17. **C679 L3, L4, L5** (in series). The sealed tank (`steam04_rigid_tank_isochore`), the valve (`throttle01_gas_inversion`) and the binary under a piston (`boil01_binary_isobaric_charge`), each a bench in `experiments/`. Each has a Theory Guide subsection and a golden-recorded case, per the slice table at design section 10. L2: the architect strikes it as covered by heat-pump-cycle, or builds a bench.
18. **C776 B0 + B1.** Case `heatPump02_water_vacuum_cycle` with closures, then chapter `cold-from-heat` in reduced form (coldFromHeat{Lesson,Facts}.ts, ColdFromHeatTool.tsx, steps B-1..B-7). It imports laval-nozzle's entrainment function and adds sec:cold-from-heat. The box saying what is not run names M1-M6.
19. **C656 L0a, L0b, L1.** Cases `vlle12_pair_strength_one_liquid` (damaged pair, documented) and `hxWorkflow3_tube_correlation_pair`, then chapter `logic-and-measurement` steps 1-7, 10, 11, with the one-number tests against rankine-cycle, how-many-phases and column-case-study.
20. **C666 K0a, K0b, K1.** Cases `eosLadder01_...` and activity-model copies, `bin/curate/model_appetite.py`, then chapter `choosing-a-model` steps 1-4, 7-9, 12.
21. **C1000 K1, K2, K3.** The chapter `chemical-competition` as section 8 of its design gives it, with the architect's decisions on the review: the cost curve and marginal producer, then the scale, integration and geography steps (freight and duty knobs, two-region transport problem), then the reference steps, quiz and problems.
22. **C672 G7 and C633 criterion 2** (reviewers, laptop literature). G7: a Fable reviewer reads every ILLUSTRATIVE mark of the glass column against design section 3.2, and the architect rebuilds the WASM. C633: re-read every inherited number in its primary source, or withdraw it.

## (2) Rows that can be set DONE now

| item | closing commit |
|---|---|
| C745 | 8c346623d8 (psychro02 on modifiedEucken, golden re-recorded) |
| C778 | da36f47fa8 (Sines PTA on one thread, conclusion of seven linked questions) |
| C604 | 02138a9b2b (the two new goldens recorded by runTests; the row's other clauses are out of scope by its own wording) |

No other audited row closes. Each still holds at least one BUILDABLE-NOW, WAITS-ENGINE or OWNER piece listed above.
