# Verification and validation — what `bin/runTests` actually proves

> **AUTHORITY: LEVEL 2.**  Decided 2026-08-05, closing glossary question **G2**,
> delegated by Vítor.  Authority map: [`README.md`](README.md).

---

## 1. The claim that was being made, and why it was wrong

`bin/runTests` reports, at the end of every run:

```
PASS 421 / FAIL 0 / KNOWN-BROKEN 0 / EXPECTED-FAIL 5
```

and the architecture description called the whole thing **the validation
corpus**. That is not what it is, and the difference is not pedantry.

Almost every case compares against a **self-recorded golden** — an `expected`
file produced by Choupo, from an earlier Choupo run. Passing proves the answer
**has not moved**. It says nothing whatever about whether the answer was ever
right.

In ISO/IEC/IEEE 24765 (SEVOCAB) and in NASA-STD-7009 the two words are
distinct and load-bearing:

* **verification** — are we building the thing correctly? Does the
  implementation match the specification, and does it keep matching?
* **validation** — are we building the correct thing? Does the model agree
  with reality it was not fitted to?

421 PASS is verification. Calling it validation inflates a credibility claim in
front of exactly the reader most likely to check it — and this project has
several physical data whose correctness is explicitly unestablished (NF270's
glucose permeability, carbon steel's six unsourced design assertions, eighteen
uncited aqueous species). A green suite must not be read as covering those.

## 2. The five classes

| class | what a pass proves | most of the corpus? |
|---|---|---|
| **regression** | the answer has not moved from a self-recorded golden | **yes** |
| **verification** | the implementation matches a stated specification, a closed-form result, or a second independent implementation of the same model (code to code: `nanofiltran_geraldesAlves2008`'s part-A anchors are NanoFiltran's numbers -- agreement with a program, never a measurement) | some |
| **architectural gate** | a structural contract holds (`check_*`) | ~150 (census 2026-08-22; the authority is `ls bin/curate/check_*.py`, and this cell drifted 10× once) |
| **expected refusal** | the engine refuses what the doctrine says it must | 5 named + the refusal gates |
| **validation** | agreement with an **independent published result the model was not fitted to** | **a small named subset** |

## 2b. The proofs of nine: a class apart from the anchors (C492, 2026-11-25)

A **proof** is a relation the engine must satisfy for ANY case, measured with no experiment:
scale every feed by 2 and every extensive result doubles while every intensive one is unchanged;
reverse the `components` list and nothing but the order of the printed names moves; write a
pressure in Pa instead of bar; recompute the mass and element closures from the raw state files
with a reader that shares no code with the engine; check that every published stream is
admissible; restart a case from its own written state and end on the same answer.  A proof
proves LOGIC, never physics: it is **not an anchor** (an anchor is a number an independent
experiment or publication states about a model the case was not fitted to, section 3) and the
word *validation* is not claimed for it.  The two are counted apart and shown apart.

Every proof has three states and a fourth is forbidden:

| state | means |
|---|---|
| HOLDS | the relation was exercised on the case and held within its tolerance |
| VIOLATES | it was exercised and broke; triaged as ENGINE, CASE or PROOF (the tool's own error) |
| NOT JUDGED | the proof could not be applied, with the reason named (a size no unit rule scales, a flowsheet the independent reader refuses); never a green tick for a refusal |

| proof | relation | what it found on 2026-11-25 |
|---|---|---|
| T1 homogeneity | every feed x k: extensive results x k, intensive equal; declared sizes scaled by the per-unit rule below | tray-column pressure drop is not degree-one homogeneous (weir loading is per length, not per area): a limit of the proof, now a named NOT JUDGED |
| T2 component order | `components` and every flow table reversed: results equal by name | the key purities followed the list (x_B_HK 0.884 against 0.095, C504); membranes, electrodialysis, PhaseChanger, alpha_mean (C514) |
| T3 unit writing | bar, kmol/h, kg/h, kW rewritten in SI: every result equal to 1e-8 | solver tolerance amplified in two cases (no defect) |
| T4 closure outside | mass and element closure recomputed from `converged/` | claus01, ammonia01: the record MW against its formula (C517); membrane08 first showed 100.03 % and was the PROOF's fault (a unit's `supplies` key makes an outlet a plant feed, C500); the reader now knows it |
| T5 admissibility | flows >= 0, fractions in [0,1] summing to 1, T and P positive | nothing left to find after C498 |
| T6 restart | `converged/` read back as `0/`: same answer | converged/ dropped a declared phase pin (stripper01: 0.7 K, C516); the engine refused its own speciation block (marcilla01) |

**Where they live.**  `bin/curate/proofs.py` (T1-T6, one loop: copy, transform, run, compare),
`proofs_closure.py` (the independent reader of T4), `proofs_time.py` (T3, T4 and T6 for
`choupoBatch`, `choupoCtrl` and `choupoSemiContinuous`; a measurement, nothing pinned).  The
corpus verdict is held by the gate **`check_proofs`** (NIGHTLY tier: `bin/runTests --nightly`;
printed DEFERRED by name in every other run): per proof, every VIOLATES must be a row of
`bin/curate/proofs_ledger.tsv` with a reason and a date; a row whose case no longer violates
fails until it is deleted; the NOT JUDGED count of each (proof, reason class) is pinned and may
neither rise (a proof went blind) nor fall without lowering the pin; a proof that crashes is
the class `tool error`, pinned at 0.  Measured 2026-11-25 on the laptop, three cases at a time at
nice 12: **526 s** for 377 cases and six proofs.  The cheap pair (T4, T5), which runs no engine,
is NOT in the ordinary sweep: T4 reads every converged state (160 s on one process) and T5's
subject is refused by the engine itself since C498, so by rule 4e(4) it has no defect left to
catch.

**The T1 domain is a per-unit rule, never a blanket one** (`UNIT_RULES` in `proofs.py`).  A size
the case declares is SCALED with the feed where it is extensive (a volume, a duty, a flow rate,
the `vessels` of identical parallel vessels), left alone where the model reads it only as
an intensive length (the mechanism for a cross section, D x sqrt k, exists but no rule claims it yet), and anything not named keeps the case NOT JUDGED with the unit type and the
key in the reason.  A size is never silently left unscaled: the first run of the rule marked
`UA`, `vessels` and a heater's `Q_recovery_max_kW` wrong in turn, each showing as a VIOLATES the
hand check traced to the proof, not the engine.  The rules and their hand checks are in
`docs/audits/2026-11-25-proofs-t1-rules.md`.

NOT done in this slice: the proofs panel of the GUI and its EduTool (C492, after 2 December);
the proofs computed by the engine per run (the second-law ledger, C491).

## 3. The validation subset, named — and recounted (2026-08-08)

> **This section undercounted, in exactly the way §1 warns about.**  It named
> seven system-level cases and called the subset "small and named" while the
> props corpus carried a property-surface validation battery nobody had
> enumerated — six 1-1 salts against the Hamer & Wu NBS tables among them.
> Found on the validation loop's first iteration, whose planned first case
> turned out to already exist.  The list below is now recounted by
> `check_validation_subset` every suite run; a validation-op case missing
> from it fails the gate.

**A — system-level anchors** (a flowsheet or trajectory against an
independent published result):

| case | anchor |
|---|---|
| `steady/flowsheets/cavett01_recycle_train` | Rosen & Pauls **specification** verbatim, plus solver behaviour on it (Wegstein defeated, Newton 7 iterations). **SPECIFICATION-ONLY, corrected 2026-08-10:** this row used to read "products beside the published APR/FLOWTRAN tables", and the case carries no such table and nothing that compares against one — the claim lived in the case's `controlDict` description, was copied here, and went stale in both homes at once. The missing anchor is now named in the case's own header |
| `ctrl/ctrl12_williams_otto` | Williams & Otto published x\* — **CHECKED since 2026-08-10**: six `anchor` rows carry the published steady state (Schindler & Bortz arXiv:2004.07614 restating Williams & Otto 1960), band 3 % set by the citation's own two-decimal rounding on m_G = 0.22; observed agreement ≤ 1.31 % |
| `ctrl/ctrl13_williams_otto_step` | the paper's Fig. 2 step response |
| `ctrl/ctrl14_williams_otto_pi` | the paper's Fig. 4 PI shape |
| `ctrl/ctrl16_williams_otto_optimal` | §5.3 optimum at 99.1 % of the published collocation value — the gap stated and measured |
| `props/steam/steam01_if97_verification` | the IAPWS IF-97 release's own verification tables |
| `plant/lithiumBrinePlant` | element closure across four thermo worlds (structural anchor) |
| `steady/distillation/column14_klemola_c4_splitter` | **The first distillation column held to a MEASURED industrial plant (C239, 2026-11-08).** Klemola & Ilme, Ind. Eng. Chem. Res. 35 (1996) 4579, Table 2: a 74-tray i-butane / n-butane splitter on its own specification and measured E_MV = 1.191. Two `anchor` rows carry the measured MAJOR key in each product (distillate i-butane, bottoms n-butane; mole fractions from the printed wt %), band 1 % = the table's own key-closure error (record 5.4), observed +0.45 % and +0.24 %. **PARTIAL, and said so:** the two MINOR keys DISAGREE (distillate n-butane 44 % below, bottoms i-butane 54 % above the printed value) and carry no anchor row, by the seawater precedent; the model's values are pinned self-recorded and the disagreement is explained in the case's `expected` (the paper's own balance does not support the printed bottoms i-butane: it implies 0.69 wt %, not 0.3). Endpoint anchor only: the paper has no measured profile, and the 10.24 MW duty is deliberately not anchored (constant molar overflow solves no stage energy balance) |
| `steady/distillation/column46_jakobsson_dehexaniser` | **A second measured industrial column, 25 components (C1017, 2026-12-20).** Jakobsson et al., Distillation & Absorption 2002, paper 32-4, Table 2 and Figure 1: a 40-tray dehexaniser at its own rates. Four `anchor` rows: n-pentane and n-hexane in the distillate, cyclohexane in the bottoms (band 4 %, the distance of the paper's own reference run from its n-hexane), and the bottoms temperature (1 K, this case's choice; the paper gives no uncertainty). Observed: +0.2 %, -1.1 %, -3.5 %, -0.2 K. One number is fitted (E_MV = 0.767, on n-hexane against 2-methylhexane) and the feed phase is inferred. **PARTIAL:** benzene misses by 23 % and 34 % (no SRK interaction parameters) and is not an anchor; the efficiency is not predicted. |
| `steady/distillation/column31_heteroazeo_muller_marquardt` | **A measured laboratory heteroazeotropic column (C563, 2026-11-30).** Müller & Marquardt, Ind. Eng. Chem. Res. 36 (1997) 5410-5418, Table 2, the low-purity steady state SS2: two `anchor` rows on the bottoms (ethanol 0.891, water 0.109, band the paper's GC +/-0.005). They certify the branch (cyclohexane gone from the stripping section, bottoms beside the ethanol/water azeotrope of the set), not the tray efficiency. Tray 1 vapour and the decanter liquid are OPEN (up to 0.044; the paper's two measurements of one stream differ by 0.077). The column's NRTL is the paper's Table 4 WITHOUT its ternary terms. SS1 is refused by the engine and is not anchored. |

**B — property-surface anchors** (a model surface against measured data), with
the INDEPENDENCE each case's own header claims — fit-consistency is a real
check but it is NOT validation, and conflating them inflates exactly the
credibility claim this document exists to deflate:

| case | anchor | independence |
|---|---|---|
| `props/electrolyte/pitzer_gamma_hamer_wu` | Hamer & Wu, J. Phys. Chem. Ref. Data 1 (1972) — six 1-1 salts, γ± AAD 0.1–0.7 %. **Since 2026-08-10 the agreement is CHECKED, not asserted:** 15 `anchor` rows carry the paper's own γ±(1 m), γ±(3 m) and φ(1 m) for the five independent salts, so a model that drifted off the table now fails the suite instead of leaving the header's claim standing | **independent** for five salts; the Li–Cl pair was refit to this table — that arm is fit-consistency, per the case's own header, and it is deliberately given **no anchor row**: anchoring it would claim validation from the data the parameters already saw |
| `props/electrolyte/pitzer_kcl_temperature_anchor` | Snipes, Manly & Ensor, J. Chem. Eng. Data 20 (1975) 287, Table V p. 290 — KCl γ± at 40/60/80 °C and 1/2/4 mol/kg against the tree's Pitzer-HMW K–Cl pair (Appelo 2015 at 25 °C, linear slopes fitted to Parker's 25 °C enthalpies): errors 0.3–1.0 % at 40 °C, 1.4–4.0 % at 60 °C, 2.7/5.3/8.9 % at 80 °C, plain rows (the 6 % band the retired Bromley rows held is not carried: 80 °C, 4 m is outside it); MgSO₄ 25 °C against the table's Pitzer-derived column, 4.8–5.8 %, plain rows | **independent** for KCl — the values come from measured heats of dilution the slopes never saw; it says plainly that the linear slopes miss at 80 °C and 4 mol/kg. MgSO₄ is a consistency row (a Pitzer-derived column) |
| `props/electrolyte/pitzer_lphi_silvester1978` | Part 1: L_φ of eight Pitzer pairs against Silvester & Pitzer (1978) eq. (9) evaluated with the paper's own numbers (AAD 0.4–1.4 %); part 2: Snipes, Manly & Ensor (1975) measured Φ_L at 40 and 60 °C (KCl, MgCl₂, Na₂SO₄) | part 1 **fit-consistency** — an identity to the same paper's coefficients; part 2 **independent** (a source the slopes never saw) and it says plainly that the slopes miss: KCl at 40 °C 55 % AAD, at 60 °C 94 % (a declared extrapolation) |
| `props/electrolyte/pitzer_gamma_kim_frederick` | Hamer & Wu (1972) evaluated tables for NaClO3, NaClO4, LiClO4 against the Kim & Frederick (1988) pair records, no refitting. **fit-consistency, NOT validation:** Kim & Frederick fitted these salts to those very tables; the osmotic-coefficient AADs (0.06, 0.07, 0.40 %) are read against the paper's own fit SD (0.00032, 0.00101, 0.00157), gamma± AADs 0.27, 0.35, 2.85 % (gamma was not fitted). The witness found a misprint in the paper's Table I (NaClO4 beta0 printed 0.25446, 0.05446 reproduces the table; the record carries 0.05446). | fit-consistency |
| `props/electrolyte/enthalpy_naoh_water` | Parker (1965) measured Φ_L, calorimetric | independent |
| `props/electrolyte/enrtl_mixed_nacl_ethanol_esteso` | Esteso — NaCl γ± in ethanol–water, predictive | independent |
| `props/electrolyte/pitzer_seawater_verify` | published seawater benchmarks (the S3 forum's own no-go gate). **DISAGREES, found 2026-08-10:** with γ± now published rather than hand-combined in a header, four of the six salts (MgCl₂, CaCl₂, Na₂SO₄, MgSO₄) sit 2–4 % **below** their quoted bands — the E_theta term was activated and only the two 1-1 salts were re-checked. Unresolved and untuned; the case header and `VALIDATION.md` carry it. The single-salt PIN A does agree, and carries the anchor row | independent |
| `props/electrolyte/farelo_nacl_nh4cl` | Farelo saturation data | independent |
| `props/electrolyte/farelo_licl_range` | Hamer & Wu range for LiCl | **fit-consistency** — the pair was refit to it |
| `props/electrolyte/pitzer_nacl_sp77_hot` | Silvester & Pitzer (1977) Table V, 25–200 °C | **fit-consistency** — the coefficients are the same paper's Table IV, verbatim |
| `props/electrolyte/pitzer_koh_holmes_mesmer_T` | Holmes & Mesmer, J. Chem. Thermodyn. 30 (1998) 311, Table 1 — KOH(aq) osmotic coefficients MEASURED isopiestically at 383.25, 413.12, 443.09 K (a subset of the rows) | **fit-consistency** — the K-OH temperature series is regressed on the same paper's smoothed Table 4 (323–423 K), a curve the authors built from these very rows; AAD 5.8e-3, 8.5e-3, 8.7e-3 against their s(phi) 2.4–3.4e-3; 298–323 K has no measurement |
| `props/electrolyte/pitzer01_nacl` | Parker (1965) Φ_L, NaCl series | **fit-consistency** — the op's own prose pins the AAD against "the same curated Parker series"; found by the gate's first run, then re-verified against the case rather than my first guess (which had the wrong anchor AND the wrong class) |
| `props/electrolyte/euniquac01_nacl_thomsen1996` | NaCl on the extended UNIQUAC set Thomsen1996: γ± and φ at 25 °C against Thomsen (2009) Table 5.3 (AAD 1.87 %, 1.29 %); at 50 and 100 °C against Archer (1992) Tables 9–10 (γ± 1.87 %, 2.25 %; φ 1.44 %, 1.77 %); L_φ at 25 °C against Parker (1965) (AAD 54 J/mol). Nothing is fitted in the case | Archer rows **independent** (the set's NaCl fit used Clarke & Glew 1985); the 25 °C activity and L_φ rows are not claimed independent: the set was fitted to activity and thermal data, and the overlap with these tables is not established |
| `props/electrolyte/euniquac02_naoh_ions_thomsen1996` | NaOH L_φ at 25 °C from the ions alone, set Thomsen1996, against Parker (1965) Table XIV A, 67 rows to 22.2 mol/kg. AAD 67 J/mol up to 1 mol/kg, 65 J/mol from 1 to 6, and **3256 J/mol above 6 mol/kg, where the model FAILS** (−60 % at 22.2 mol/kg, beyond the set's own OH⁻ window) | not claimed independent below 6 mol/kg (the set was fitted to thermal data; overlap with this table not established); above it an extrapolation, printed as it is |
| `props/electrolyte/euniquac04_nacl_kcl_thomsen1999_garcia2006` | NaCl (23 rows, 0.1–6 mol/kg) and KCl (20 rows, 0.1–4.5 mol/kg) at 25 °C against Hamer & Wu (1972) Tables 16 and 28, on the sets Thomsen1996, Thomsen1999 and Garcia2006: NaCl γ± AAD 2.65–2.66 %, φ 1.62–1.63 %; KCl γ± 1.94 %, φ 1.46 % | not claimed independent: nothing is fitted in the case, but the overlap of the sets' own data with this evaluation is not established |
| `props/compare/compare_vle_etoh_water` | Carey & Lewis (1932) ethanol–water VLE at 101.3 kPa, 12 points | independent — ideal / NRTL / UNIFAC / **Wilson** (on flash03's inline pair, its first measured anchor: T_bubble AAD 0.276 K vs NRTL's 0.349 K). **The eight AADs are PINNED since 2026-08-12** (`aad` rows), which is how two false claims about the UNIFAC arm were found — see §3b |
| `props/electrolyte/fpd01_nacl_freezing` | Hall, Sterner & Bodnar 1988 eq. 2 (regression of their measured ice liquidus, ±0.030 K) at 0.5–2 mol/kg + dilute-limit slope vs the derived K_f | independent, four points of a fit; AAD 0.62 % (1.9 % low before lowT E1: A_phi frozen at 0 C, ice without ΔCp); the old 0.046 % was against a Bodnar 1993 value 0.06 K below Hall |
| `props/electrolyte/archer01_nacl_cold_to_hot` | Archer, J. Phys. Chem. Ref. Data 21 (1992) 793, Tables 9–10 — γ±/φ at 273/298/323/373 K (interim transcription from the owner-provided paper) | **cross-evaluation** — Archer's tables are his own fitted equation's check values, and his database overlaps SP77's corpora: two independent fits of overlapping data, stronger than fit-consistency, weaker than raw measurement. The 273 K arm measures the announced below-window extrapolation fpd01 stands on: γ± AAD 1.05 % at 0 °C vs 0.17–0.29 % inside the window |
| `props/electrolyte/pb82_calcite_open_co2` | Plummer & Busenberg, GCA 46 (1982) 1011 — measured junction-corrected pH 6.004 ± 0.005 at calcite equilibrium, 25 °C / 0.956 atm PCO₂ (their model: 6.011) | **split, stated in the case**: the K's are LINEAGE (PHREEQC's carbonate block is this paper), but the measured pH independently tests the ASSEMBLY — gas pin + chained carbonate + ion pairs + Davies + electroneutrality + SI = 0 ceiling end to end. Engine: 6.029 — 0.025 above the electrode, the size an activity-model difference (Davies vs their Truesdell–Jones) predicts at I = 0.027; reported, not tuned. **CHECKED since 2026-08-12:** an `anchor` row carries the measured 6.004 with the band set to that explained offset, beside the self-recorded row on 6.02946 — both ends pinned, so a drift away from the electrode fails as an anchor disagreement and an unexplained drift toward it fails as a moved golden |

**How much of this table is CHECKED, stated because the difference is the
whole point of the document.**  `check_validation_subset` recounts
*membership*: a validation-op case missing from the table fails.  It does not
and cannot check the *claims* in the right-hand columns — those are prose, and
prose about a number goes stale silently, which is precisely how the cavett01
row above came to assert a comparison that does not exist in the case.  The
`anchor` row (2026-08-10) is the mechanism that converts one of these claims
into something the suite falsifies, and today exactly five cases use it:
`pitzer_gamma_hamer_wu` (15 rows), `ctrl12_williams_otto` (6),
`flash09_n2ch4_stryjek` (2), `pitzer_seawater_verify` (1) and
`pb82_calcite_open_co2` (1, added 2026-08-12 — the first anchor whose band is
the case's own EXPLAINED deviation rather than the citation's precision, and
the first paired with a self-recorded row on the same key so that both ends
are pinned).  The
Wiebe-Henry candidate from the same queue resolved the OTHER way, and the
resolution is the record: the `H2-NH3` Henry pair is FITTED to Wiebe &
Tremearne's Table I — the only dataset — so a Wiebe anchor would claim
validation from the fit's own training data (the LiCl circularity); no row
was authored, and no document claimed otherwise (checked).  **Every other row here is still a claim in
prose** — and the very first attempt to anchor one of them found it false
(the seawater row above), which is the argument for anchoring the rest.  Anchoring the rest is worth doing
and is not a campaign to start unasked; what is recorded here is the honest
count, so nobody reads this table as machine-verified.

Synthetic datasets (`*synthetic*.dat`) are teaching surrogates and may never
appear in this section; the gate refuses them by name.  The corrected axis
reading: the subset is materially larger than the seven this section carried,
still a small minority of the corpus, and now recounted rather than
remembered.

## 3a. The architectural witness tier, and the testing ladder (ruled 2026-08-10)

The full corpus answers *"did we break any historical case?"*.  For months it
was also being used to answer a different question — *"does each simulator
class still traverse the architecture?"* — after every local edit, which
turned prudence into a trial-and-error loop (small change → full regression →
small correction → full regression).  Vítor's ruling ended that: the second
question gets its own machinery, and the full regression returns to being a
**confirmation at closure, never a discovery tool**.

**The tier**: `tutorials/WITNESSES` declares one representative case per
execution class — fifteen today — and `bin/runTests --witnesses` runs exactly
those through the same per-case checks as the full sweep (NaN/inf guard,
goldens, anchors; the full-sweep-only gate arms are skipped, as for any
explicit case selection).  Minutes, not three quarters of an hour.
Gate `check_witness_tier` keeps the declaration resolvable (existing case,
golden present, classes and cases unique); representativeness is an
architect's review call and deliberately not gated.

**The FAST SET, a rung between the witnesses and the sweep (added 2026-09-07,
task #84 slice 1).**  Twelve execution classes do not cover the corpus's
SHAPE: an adsorber change, a psychrometrics change and a hydraulics change all
pass `--witnesses` untouched, because none of those is an execution class.
`tutorials/FASTSET` declares one representative case per tutorial FAMILY (the
directory a case's siblings share; each plant is its own family), and
`bin/runTests --fast` runs those 59 through the same per-case checks and then
FOUR CONSERVATION gates — mass-closure, element-balance,
closure-ledger-pinned, energy-boundary-pinned — scoped to that same pass.
Measured 2026-09-07: **15.4 s**.  The conservation gates are there because a
golden pins what a run PRINTS, so a stable wrong answer passes by
construction; conservation is the class of defect no golden can see.  What it
exists to reclaim was measured too: across one builder day nine full sweeps
were run and FOUR of them were INTERMEDIATE — run to find out whether the work
was going well, not to authorise a commit — about 140 min of a 571-min day
spent on the wrong rung.  The list is DECLARED (a tracked file a human
reviews) and its COMPLETENESS is GATED (`check_fastset` recomputes the family
set from the tree and refuses when a walked family has no line): derived was
rejected because "the cheapest case per family" is not stable — two complete
runs of the same 598 items on one day measured 42.5 and 31.3 min — and
hand-kept alone was rejected because a family added without a line does not
fail, it just stops running.  `--fast` **authorises no commit** and says so in
its own verdict line.

**The NIGHTLY tier (C419, 2026-11-17).**  Three gates are not run by the
per-batch sweep, `--gui`, `--fast`, `--scope` or `--witnesses`: the
regressed-pairs gate (re-fits every regressed pair), the gate self-test (tests
gates by sabotage) and gates-judge-tracked (re-proves the gates read the tracked
tree).  They are listed as `NIGHTLY` lines in `bin/curate/suite_lanes.txt` (the
one list).  They are never skipped silently: every run prints
`DEFERRED  <gate>  (nightly tier; ...)` for each and the tally line ends
`/ DEFERRED n`.  `bin/runTests --nightly` is the full sweep plus them; CI's
full tier and a release run it.  `bin/runTests --list-nightly` names them.

**The ladder**:

1. **While editing** — only the directly affected tests: the touched case,
   the relevant `check_*` contract/refusal gates.
2. **A coherent change closed** — the witness of the affected class.
3. **A bounded slice closed** — `runTests --witnesses` across all classes;
   `runTests --fast` beside it when the slice's blast radius is a FAMILY of
   the corpus rather than an execution class (an adsorber, a psychrometric, a
   hydraulic change), and after any slice as the cheap "is anything dark?"
   pass.
4. **Campaign closure, a release TAG, or a genuinely cross-cutting change** —
   the full regression, once, and IN CHUNKS (`bin/runTests <directory>`
   expands a directory of cases).  **`main` advances on rung 3**, amended
   2026-08-14: `main` is the development line and not a release, and a sweep
   that a killed container never finishes verifies nothing while blocking the
   work.  What is given up — interactions between slices caught at the tag
   rather than at the advance — is recorded in `DEV.md` §6a with the evidence
   for both sides.

**The sweep's economy (DEV.md 4c C394, 2026-11-14).**  Rung 3 comes before
rung 4 by construction: the full sweep (no argument) refuses to start unless
`bin/runTests --fast` passed on the same tree (a stamp over HEAD, the diff and
the untracked files, `build/fastStamp.json`; `--no-fast-stamp` overrides it
and the verdict says so).  On the sweep, a verdict that depends only on named
inputs -- the regressed-pairs gate, each curation fit -- is printed `REUSED`
with its key and date when none of them changed, and counted apart from PASS;
`--no-reuse`, the hosted tiers and a release run everything.  What a REUSED
line proves is what the PASS it repeats proved, on inputs shown byte-identical
(the engine's compiled objects, the data trees, the harness): it is evidence
reused while it still describes what enters `main`, the rule of CLAUDE.md
§10, not a new observation.  The developer guide's "The sweep's economy" and
`bin/curate/suite_reuse.py` hold the detail.

**Two deviations from the ruling's text, stated rather than silent.**
(a) There is no `validation/` directory and none was created: a witness is a
ROLE, not an address — the same decision the tree made when `components/`
stayed physically flat and when stream roles became topology-inferred.
Migrating fifteen cases would have broken paths, goldens, seals and
`listCases` for zero physics.  (b) A case may be a teaching tutorial AND a
witness (`column13` is both); what the ruling's separation actually forbids —
complicating a tutorial into an "everything case", or minting a duplicate
case for a role an existing one carries — is enforced by review, and the
refusal of duplication is the arity doctrine applied to cases.

## 3b. The `aad` row: an overlay's comparison becomes falsifiable (2026-08-12)

§3 says prose about a number goes stale silently, and that the `anchor` row
exists because it had.  It had again — in the very case §3's table B cites for
Wilson's first measured anchor.

`compare_vle_etoh_water` overlays four models on Carey & Lewis's 12 measured
points and publishes an AAD per model — the headline result of the whole
`compare_*` family, and the number a student reads to decide which model to
trust.  That table was emitted in a **top-level `"validation"` block** of the
result JSON, while `bin/runTests` could read `kpis`, `streams` and
`operationResults[].diagnostics` and nothing else.  So no golden row could
reach an AAD, and **every AAD in the corpus was pinned by nothing**.

What survived instead was the case header, and two of its claims were false:

| claim in the header | the case's own output |
|---|---|
| original UNIFAC, T_bubble AAD **~2.6 K** | **0.407 K** |
| UNIFAC azeotrope misplaced to x_eth **~0.77** (measured 0.894) | **0.888** |

Six times off and 0.12 in mole fraction, both in the direction that made the
predictive method look worse than it is — and both published, for as long as
the arm has existed, with the suite green throughout.  A third claim was an
attribution (the a_mn table "matches Poling 5th ed. Table 8-24") against a
record that declares a different source in its own header; it was dropped
rather than kept as an unverified endorsement.

Three things now hold.  `bin/runTests` has an **`aad` kind** —
`aad <dataset> <model>.<property>.<statistic>` — reading the validation block,
so the same one-column-per-axis rule that gave `diag` its home gives the
overlay table one.  `--record` auto-generates those rows, so the *next*
overlay case gets them without anyone remembering.  And
`check_overlay_aad_pinned` requires **published ⇒ pinned and pinned ⇒
published** on every non-plant overlay case: an AAD the run emits and no row
pins is a failure, and a row matching nothing is a failure too, because a row
that matches nothing reads as coverage it does not give.  Sabotage-verified
three ways; pinning the old 2.6 makes the suite FAIL.

`compare_kinetics_order` was in a worse state and is fixed by the same slice:
it shipped **no golden at all**, so its entire lesson — order 2 fits the
measured batch data 7× better than order 1 — was a smoke pass.  It now pins
its two ops' fit statistics and its four AADs.

**These are self-recorded rows, never `anchor` rows, and the distinction is
not a formality.**  An AAD is a statistic derived from the model and the
published dataset *together*: no primary published it, so no primary can be
quoted for it.  What an `aad` row pins is that the agreement has not MOVED —
regression over a validation statistic.  Anchoring this case still means
carrying a Carey & Lewis point and comparing the model AT it, and that row
has not been authored.  The `anchor` count in §3 moved for a different reason
the same day — `pb82_calcite_open_co2`, below — not because of anything here.

## 4. What this changes, and what it does not

Changed: the corpus is named the **verification and regression corpus**, with a
named validation subset. `architecture-description.md` §1 and its V7 viewpoint,
`CLAUDE.md` §6, and the thermoTest README no longer say the suite *validates*
what it verifies.

Not changed: no test, no golden, no case. This is a naming decision, and
renaming a claim that was too strong costs nothing but the claim.

**Deliberately not built: a per-case `class` field in `controlDict`.** It would
be a 421-case migration whose only consumer is this table, and the table is
short because the validation subset is genuinely short. If the subset grows past
what a reader can hold, revisit it — that is the condition, stated so the
absence is a decision and not an oversight.


---

## 6. The reopening rule (ruled by Vítor, 2026-08-08)

**Low external-validation coverage is not architectural incompleteness.
Architectural decisions are reopened only when an external-validation failure
demonstrates that the settled architecture cannot represent the required
physics without duplication, exception, or silent fallback.**

Two separate questions, never to be conflated:

* **ARCHITECTURE** — do we know how the pieces fit together?  As of
  2026-08-08: yes.  The last open deficit — solids — closed the same day the
  rule was written: the C2 spike PASSED review and the target
  solid-equilibrium architecture was RATIFIED
  ([`solid-equilibrium-spike.md`](../design/solid-equilibrium-spike.md) §7),
  with the ruling's own words: **the Choupo architecture is consolidated** —
  what remains is implementation (flash integration, the C3 grammar, the
  authorised migration), curation and external validation.
* **VALIDATION** — have we independently demonstrated the pieces produce the
  right physical answers?  Still very incompletely (§3's named subset).

The trigger clause is deliberately stated in this project's own DETECTABLE
vocabulary: duplication is what the arity doctrine hunts, exception is what
the special-case bans hunt, silent fallback is what the no-silent-crutch
gates hunt.  A claimed architectural failure must therefore present evidence
of a kind the machinery can recognise — a disagreement with experiment, by
itself, is a MODEL or DATA finding, and reopens nothing.  This rule exists so
that low validation coverage can never become psychological evidence that the
simulator needs redesign.

---

## 7. Episodes worth keeping — evidence that the machinery CONSTRAINS

A verification suite can be an ornament: run, green, cited, and never once the
reason a change was different from what it would otherwise have been.  The
claim this project wants to be able to make is the stronger one — that the
machinery *binds*.  A claim like that is not established by describing the
suite; it is established by episodes where the suite refused something and the
work changed as a result.  They are recorded here as they happen, because
reconstructing them afterwards from a commit log is exactly the kind of
remembered-once fact this project no longer accepts.

### E1 — a native-clean, WASM-broken defect, and the green that had to be voided (2026-08-11)

The last engine slice before the release freeze (the volumetric-model slot and
`standardStateVolumes`, rung 1) compiled cleanly with `g++`, passed its own
gate, and passed a **full 468-case regression**.  It was also broken.

`AqueousVolumetric.cpp` used `std::make_unique` without including `<memory>`.
GNU libstdc++ lends the declaration transitively; Emscripten's libc++ does not.
So the native binary and every test that runs it were correct, and the
WebAssembly build — the one the browser GUI loads — would have failed, at a
point where nothing in the tutorial corpus could have noticed.

Three things about this episode are the evidence, and each is separable:

1. **A gate that exists for exactly this caught it.**  `check_std_includes`
   flagged the missing header on the sweep.  It is not a compiler warning and
   it is not a test failure; it is a check written because *the two toolchains
   disagree about what a header lends*, and a green native suite cannot see the
   disagreement.  The defect was found by a rule, not by luck.

2. **The fix invalidated the green that preceded it.**  The regression had
   already passed on the tree *without* the include.  A one-line header change
   is as safe an edit as exists, and the temptation — the whole reason this is
   worth writing down — is to let the earlier green stand for the later tree.
   It does not.  A regression result attaches to the exact tree that produced
   it, and the tree changed.

3. **So the landing gate was re-run against the tree that actually landed**,
   and the release commit is the head that carries the passing run, not its
   parent.  That is what makes the claim "468 PASS at `b330f389`" a statement
   about a specific object rather than a mood.

The general rule the episode illustrates is the one this project keeps paying
for in different costumes: **a check that cannot see the failure mode must not
be quoted as though it could.**  A native regression is silent about a
cross-toolchain header contract, in the same way that a permanently-green gate
was silent about its own deleted inputs, and a hand-compiled count was silent
about the tree drifting underneath it.  What distinguishes this episode is that
the silence had already been anticipated and given a gate — which is the form
the argument takes when it works.

### E2 — a mirrored number, "corrected" against the wrong source of truth (2026-08-11)

While correcting demonstrably false public claims before the release, I found
the site's homepage carrying `data-inv` fallback literals of 288 runnable cases
and 255 regression checks.  The development tree holds 341 and 307.  I judged
the literals stale and refreshed them.

They were not stale.  `check_release_identity` refuses any such literal that
disagrees with `generated/releases/v2607.json` — the inventory counted from a
worktree of the *released tag* — because the pages describe **the release**,
not the development line.  The literals exist so the static HTML is truthful
with JavaScript disabled, and a gate recounts them every run precisely so the
copy can never become an independent home.  I broke a deliberate mirror, and
the full regression caught it at 467 PASS / 2 FAIL.

**The rule, stated so it generalises: a number is only stale relative to the
source of truth it is supposed to mirror.**  I checked the value against the
tree in front of me instead of asking what the value was a copy *of*.  The
gate's own docstring stated the contract; reading it before touching the value
would have answered the question in one line.

Two things make this worth keeping for the evidence dossier rather than filing
as an ordinary slip.

First, **it is the same defect as a stale scientific datum, arrived at from the
opposite direction.** This project's provenance doctrine exists because a value
without a named source cannot be audited — and a *documentation* claim is
subject to the identical discipline. 288 was not a number someone had failed to
update; it was a correctly-sourced mirror of a named artefact, and the error was
to treat it as unsourced. Provenance applies to what the project says about
itself exactly as it applies to what it says about a fluid.

Second, **the episode is only visible because the mirror was gated.** An
ungated fallback literal would have accepted my "correction" silently and the
homepage would have described the wrong tree indefinitely — with no failure
anywhere, because nothing else in the repository knows what those two numbers
are supposed to be. The gate did not merely catch a typo; it was the only
witness that a source-of-truth relationship existed at all.

The corrected sentence stands on its own merits — "Every tutorial ships an
`expected` golden-master file" was false, and 307 of 341 do — but it now leads
with the qualitative claim and quotes the release's own ratio, so both literals
stay pure mirrors of the artefact they answer to.
