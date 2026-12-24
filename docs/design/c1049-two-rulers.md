# C1049 -- design of the chapter "Choosing an electrolyte model: the two rulers"

DESIGN ONLY, 2026-12-24 (BACKLOG C1049, ordered by Vítor: "explicar isso tudo").  Nothing
built, nothing run.  Checked by the architect on the branch: the refusals of section 1, the
Archer and Thomsen golden rows, the rule that a missing pair is refused.  The chapter is
released with the lot that lands the model.
Branch read: `origin/build/extended-uniquac` at **de7aeb31704ea45a14a270c2d04d39594b14f736**
(main at feee5174f6).  Paths below are on that sha unless marked `main`.
"VERIFIED" = read in code or a record; "CLAIMED" = a comment, README or guide says so and
no code or golden row was found behind it; "FROM MEMORY" = not opened.

> **2026-12-24.**  The set Garcia2006, named below as one of three, was removed from Choupo; the third set
> is now Leal2025 and the case is `euniquac04_nacl_kcl_thomsen1999`.  The text below is as it was written.
> Reason and comparison: [`extended-uniquac-thomsen1996.md`](extended-uniquac-thomsen1996.md), last section.

## 1. What the branch offers today

**Model and keys (VERIFIED).**  One class, `src/thermo/electrolyte/ExtendedUNIQUAC.{H,cpp}`,
registered under three set-bound keys, `src/thermo/electrolyte/AqueousActivity.cpp:256-261`:
`extendedUNIQUAC/Thomsen1996`, `/Thomsen1999`, `/Garcia2006`.  No bare key.

**Sets (VERIFIED, `data/standards/parameters/ExtendedUNIQUAC/<set>/`).**

| set | species other than water | pairs printed | windows declared |
|---|---|---|---|
| Thomsen1996 | H Na K / Cl SO4 NO3 OH (`set.dat:92`); CO3, HCO3 `withheld` (`set.dat:93`) | 36 (`interactions.dat:33-68`): 11 fixed, 25 fitted = 6 ion-water, 8 cation-anion, 1 cation-cation (K-Na), 10 anion-anion incl. 4 self pairs | T 273.15-383.15 K (`set.dat:79`); HCl 6, HNO3 2, OH- 6 mol/kg (`set.dat:82-87`); no ionic-strength bound |
| Thomsen1999 | H Na K NH4 / Cl SO4 HSO4 NO3 OH HCO3 CO3 + CO2aq; NH3aq and NH2COO printed but REFUSED at use, no species record (`set.dat:22-28,103`) | 120 of 15 species (`set.dat:19-20`); footnotes a/b/c: assigned values, incl. u0 2500, ut 0 where "no experimental data were available" (`interactions.dat:13-22`) | same T window and limits (`set.dat:88-98`) |
| Garcia2006 | H Na Ca Ba Sr Mg / OH Cl SO4 CO3 HCO3 + CO2aq (`set.dat:88`); no K | 91 of 13 species | paper 0-250 degC, but SERVED on 273.15-383.15 K because the only A(T) law is the 1996 one (`set.dat:76-85`); no molality limit |

No set has Li, Cs, Br.  The Li/Cs/Mg/Ca/Br fit of the owner is not on the branch.

**Parameter structure (VERIFIED).**  Per ion r, q (`Thomsen1996/species.dat:28-35`); per PAIR
of species u0 and ut, u = u0 + ut (T - 298.15) (`interactions.dat:6`), where "pair" includes
ion-water, cation-anion AND like-sign pairs (K-Na, Cl-SO4, Cl-Cl ...).  H+ is the fixed
reference.  A pair the set does not print is refused, never a zero
(`ExtendedUNIQUAC.cpp:183-185, 224-230`); a species outside the set is refused with the list
of what the set carries (`cpp:206-222`).

**Outputs (VERIFIED).**  Operation `ionActivity`, ONE fully dissociated salt at ONE temperature
over a molality grid (`src/propertyOps/AqueousIonActivity.H:33-63`): CSV `m, gamma_pm, phi,
a_w` and, for this model only, `Lphi_Jmol` (`AqueousIonActivity.cpp:72-78,114`); diagnostics
`gamma_pm_1m/_3m, phi_1m, aw_1m, Lphi_1m/_3m_Jmol`, AADs against a dataset, `bands ( .. )`
for L_phi, and four identities `dev_euq_*` (limiting law, Gibbs-Duhem, partial molar,
enthalpy by finite difference; `ExtendedUNIQUAC.H:167-187`).
In a flowsheet: `activityModel { ionic extendedUNIQUAC; set <set>; }` on the reactive
electrolyte package (`src/thermo/ThermoPackageBuilder.cpp:1147-1175`); the heat of mixing L
enters the liquid enthalpy (`ExtendedUNIQUAC.H:122-126`, Theory Guide
`sec:extended-uniquac-package`, `docs/theoryGuide.tex:12888`).

**Not served (VERIFIED).**  Solids, a second liquid, a molecular backbone: refused by name on
this model (`ThermoPackageBuilder.cpp:1162-1172`).  The sets' own solubility constants, Henry
constants, vapour model, pressure terms and standard-state heat capacities are not carried
(`Thomsen1999/set.dat:30-38`, `Garcia2006/set.dat:23-30`).  No excess heat capacity: no second
temperature derivative in `ExtendedUNIQUAC.cpp` (grep), and the design note says so
(`docs/design/extended-uniquac-thomsen1996.md`, last section).  `scalingScan` per-ion columns
do not list the key (`src/propertyOps/ScalingScan.cpp:178-183`).  No boiling-point output.
**Announced, not refused (VERIFIED).**  T outside the window (`cpp:439-445`); OH-, HCl, HNO3
above the stated limits (`cpp:517-536`).
**NOT VERIFIED.**  Whether `speciate` accepts the key for a salt MIXTURE (`Speciate.cpp:315`
reads a word; no case does it).  **CLAIMED and false in code:** `docs/theoryGuide.tex:12783-12785`
says the heat capacity comes from the one function.

**Cases with measured rows (VERIFIED in `expected`).**
* `tutorials/props/electrolyte/euniquac01_nacl_thomsen1996`: NaCl 25 degC against Thomsen 2009
  Table 5.3 (10 rows; gamma AAD 1.869 %, phi 1.285 %), L_phi against Parker 1965 (29 rows, AAD
  54.45 J/mol), 50 and 100 degC against Archer 1992 (5 rows each; gamma 1.875 / 2.254 %, phi
  1.445 / 1.768 %).
* `euniquac02_naoh_ions_thomsen1996`: NaOH L_phi at 25 degC, Parker's 67 rows to 22.2 mol/kg,
  bands at 1 and 6: 66.5 / 64.7 / 3256 J/mol.
* `euniquac04_nacl_kcl_thomsen1999_garcia2006`: NaCl (23 rows) and KCl (20 rows) of Hamer & Wu
  1972 at 25 degC on the three sets: NaCl gamma 2.651 % (1996 = 1999, identical rows), 2.657 %
  (Garcia); KCl 1.943 %.
* `tutorials/steady/thermo/euniquac03_nacl_kcl_heater`: 2 m NaCl + 1 m KCl, 102.6 kW, outlet
  348.136 K, `aqueousReactions_kW` 5.331; no measured row.
The Pitzer twin of euniquac03 (350.87 K) and the Pitzer column of the NaOH table are in the
design note only (scratch runs): NOT printable.

**Beside it, already tracked on main:** Pitzer NaCl at 0/25/50/100 degC against Archer
(`archer01_nacl_cold_to_hot`: gamma AAD 1.070 / 0.187 / 0.166 / 0.291 %); Pitzer KCl at
40/60/80 degC against Snipes 1975 (`pitzer_kcl_temperature_anchor`); Pitzer NaCl at saturation
to 200 degC (`pitzer_nacl_sp77_hot`); Pitzer NaOH L_phi (`enthalpy_naoh_water`); OlssonNaOH
with Parker anchors at 10/15/20 mol/kg (`olsson01_naoh_high_concentration`); eNRTL NaCl in
ethanol-water against Esteso 1989 (`enrtl_mixed_nacl_ethanol_esteso`); amine sets
(`mea01_austgen1989`, `mea03_zhang2011`); on the branch `libr01_patek_absorption`
(130 points, 14 refused outside the window).  Measured 25 degC tables exist under
`data/curation/electrolytes/` for all ten salts and acids/bases of the 1996 set: Na-Cl, K-Cl,
Na-NO3, K-NO3, Na-SO4, K-SO4, Na-OH, K-OH, H-Cl, H-NO3.

## 2. The chapter

**Id** `two-electrolyte-rulers` (the first choice, `electrolyte-model-choice`, is the id of the tree node).  **Title** "Choosing an electrolyte model: the two rulers".
**Opening question.**  A membrane concentrate, a brine preheater, a caustic evaporator and an
amine absorber all hold ions in a solvent.  Why is one model not used for the four, and by
what questions is one chosen?

**Place.**  LAST chapter of the node "Electrolyte activity models" (after `electrolyte-temperature`).
It argues from what the four earlier chapters establish (what is measured, the equations, a
closed set, a temperature window) and links to them by concept marks instead of repeating.
The node `intro` and section 7 of `electrolyte-models` point forward to it.
* `electrolyte-models` section 7: SHORTENED to its own content only -- the Davies threshold
  shown beside the selection -- plus two sentences ("for a salt with a table the table decides;
  for any other solution the use decides") and a `leadsTo` to this chapter.  It stops listing
  Pitzer / eNRTL / Edwards / dedicated formulations and their fields.
* `electrolyte-side-by-side` section 1 ("What each model is for"): REDUCED to one paragraph
  that says why these two are run on the same salt, with a `leadsTo` here.  It stops
  describing the rulers, the 15-40 degC field and the dedicated formulations.  (Its opening
  already carries the withdrawal of the two one-parameter correlations; that stays there.)
* The reach table (section 6 below) exists in ONE module, `electrolyteChoiceFacts.ts`; neither
  older chapter restates it.

**Sections (one question each).**

1. **Two rulers on one salt: how fine, and for how many?**
   Claim: fineness is distance from the salt's own measured table; reach is how many systems
   one set of numbers serves.  On NaCl at 25 degC, on the SAME rows, the Pitzer record is the
   finer; the set of 1996 was fitted to a whole family at 0-110 degC at once and stands a few
   per cent off.  Both are in-sample at 25 degC (said once, link to the limit "in-sample" of
   `electrolyte-models`).
   Evidence: two `ionActivity` runs on the 23 Hamer & Wu rows.  **Figure 1**: deviation
   delta(m) of gamma_pm and of phi, both models (a deviation plot: a 2 % gap is invisible on
   the gamma curves).

2. **What are the numbers of each ruler, and whose are they?**
   Claim: Pitzer keeps numbers per SALT (and per mixture); extended UNIQUAC keeps r, q per ION
   and u0, ut per PAIR of species -- ion-water, cation-anion and like-sign.  A set therefore
   grows by ion, and each new ion brings its pairs with what is already there; the pair of a
   cation and an anion comes from data on that salt.  What a user of a closed set gets without
   adding a number is every solution of the set's ions, mixtures included, because the authors
   printed the cross pairs.  The sentence "a salt is born from its two ions" is NOT written.
   Evidence: the set records.  **Figure 2**: the lower triangle of Thomsen1996 (8 species, 36
   cells) by kind (fixed / ion-water / cation-anion / like-sign), with three overlays: the
   cells NaCl-water reads; the cells added by KCl in the mixture (K-water, K-Cl, K-Na); the
   row a cation outside the set would need -- shown empty, with the engine's own refusal line
   from a live run (`cation Li`).

3. **Why is a set never mixed with another?**
   Claim: the pairs were fitted together; a later paper re-prints and re-fits pairs of an
   earlier one, so each set has a name and is used whole.  Evidence: 1996 and 1999 give
   identical NaCl and KCl rows; 1999 and Garcia2006 differ in 21 of their 45 shared pairs
   (count generated from the records) and move NaCl by far less than either stands from the
   table.  Small table, no figure.  The consequence for a solid is the gypsum double count of
   `electrolyte-parameter-sets`: linked, not repeated.

4. **Broad in temperature: with data, and beyond the data?**
   Claim: two different things.  WITH data: every pair of the set carries ut, so the whole set
   moves with temperature to 110 degC; a Pitzer pair moves only if its record carries terms
   (count: the single home is `electrolyte-temperature`).  Where a Pitzer record does carry
   them (NaCl), it stays the finer ruler at 50 and 100 degC.  BEYOND data: both models answer
   and announce; an announcement is not a measurement.
   Evidence: NaCl against Archer at 50/100 degC, both models; KCl against Snipes at 40/60/80
   degC, both models.  **Figure 3**: deviation of gamma_pm against temperature, KCl at four
   molalities and NaCl at 1 and 3 mol/kg, both rulers, with the set's window shaded and the
   run's announcement quoted at the first point outside.  The text states the outcome the runs
   give, whichever ruler it favours.

5. **Broad in concentration: where does each stop, and what serves beyond?**
   Claim: reach in temperature says nothing of reach in molality.  The 1996 set states 6 mol/kg
   for OH-; on NaOH it draws the shape of the heat of dilution inside that limit and falls
   short beyond.  An exact, very concentrated mixture has a formulation of its own (NaOH-water,
   LiBr-water): the finest ruler, for one mixture; it stops at its window and at any third
   component.
   Evidence: `euniquac02` bands; Olsson anchors at 10/15/20 mol/kg; `libr01` refusals.
   **Figure 4**: L_phi of NaOH at 25 degC to 22 mol/kg: Parker's rows, the set's curve, the
   dedicated formulation's points, the 6 mol/kg limit as a line.

6. **Another solvent, and a salt nobody measured?**
   Claim: (a) a second solvent or an amine: eNRTL with a named set; the Pitzer records and the
   three extended UNIQUAC sets of the engine have water as their solvent.  (b) A salt with no
   data: every model of the engine stops by name; the remedy is a measurement and a fit
   (`isopiestic-method`, `electrolyteFit`).
   Evidence: Esteso rows by ethanol content; three refusal lines (a cation outside the set; a
   pair with no eNRTL record; a Pitzer pair with no record).  **Figure 5 (the reach map)**:
   five rows (temperature with data, temperature beyond data, concentration, other solvents, a
   salt with no data) by four columns (Pitzer, extended UNIQUAC, eNRTL, dedicated formulation);
   each cell one of four marks -- held to a measurement in the tree / served and announced /
   stops by name / one mixture only -- and names its case.  This is the ONLY home of the
   comparison table.

7. **What does one function buy?**
   Claim: gamma, phi, a_w and the heat of mixing come from one excess Gibbs function with its
   own temperature dependence, so an energy balance and a phase equilibrium cannot disagree;
   the price is that the heat is as coarse as the rest.  (How the Pitzer packages treat the
   heat of dilution is section 5 of `electrolyte-side-by-side`: linked.)
   Evidence: NaCl L_phi against Parker; the four identities; the brine heater, where the heat
   of mixing is 5.33 kW in a duty of 102.6 kW.  **Figure 6**: L_phi of NaCl at 25 degC, model
   and Parker's 29 rows.

8. **How is the choice made?**
   Claim: five questions in order: is it one of the mixtures with a formulation of its own? is
   there a second solvent or an amine? is it a water near 25 degC with many ions, solids and a
   membrane (Pitzer; Davies below about 0.1 mol/kg)? are all ions inside one closed set and
   does the task need 0-110 degC or the heat of mixing (extended UNIQUAC)? otherwise measure
   and fit.  **Figure 7**: the questions as a path, each exit naming the declaration a case
   writes and the chapter that treats it.

Limits (list): every comparison is at the rows named; evaluated tables are not raw data;
in-sample at 25 degC; one salt per run, so the mixture is served but held to no measured row
here; the dedicated formulations are compared on heats only.

## 3. Figures and tables: what stands behind each

All runs are `ionActivity`, composed by a data module and run live (the pattern of
`electrolyteSideBySideData.ts`); a test holds each headline number equal to the golden row named.
"TODAY" = producible from a binary of the branch; on screen only after the lot's WASM rebuild.

| # | runs or files | today? | missing |
|---|---|---|---|
| F1 | `pitzerHMW` and `extendedUNIQUAC/Thomsen1996`, Na/Cl, 298.15 K, 0.1-6 mol/kg, dataset `data/curation/electrolytes/Na-Cl` (23 rows).  Goldens: euniquac04 `nacl25_thomsen1996 gamma_AAD_pct`, `phi_AAD_pct`; Pitzer on these 23 rows is the run of the side-by-side case (its golden in `pitzer_gamma_hamer_wu` is on 8 rows: do not mix the two) | yes | -- |
| F2 | `Thomsen1996/{species,interactions}.dat` through a new generator `bin/curate/c1049_set_matrix.py` -> `electrolyteChoiceSets.json` (cells, kinds, counts 36/25/11; shared-pair differences between sets, the 21 of 45); refusal line from a live run `cation Li; anion Cl` | yes | -- |
| T3 | euniquac04 goldens `gamma_pm_1m`, `gamma_pm_3m`, `Lphi_1m_Jmol` for the three sets; counts from the generator.  The README's "0.26 %", "0.073 %" are prose, not rows: recompute as page arithmetic on the two live curves or leave out | yes | -- |
| F3 | NaCl: both models at 323.15 and 373.15 K against `archer92_tables9_10.dat` (goldens: archer01 `nacl_50C/100C`, euniquac01 `nacl50_archer/nacl100_archer`).  The two copies of the Archer file have DIFFERENT blobs (d1c4ff57 on the branch, eb940bb9 on main): the builder first proves the 323 and 373 K rows equal.  KCl: `extendedUNIQUAC/Thomsen1996`, K/Cl, 313.15 / 333.15 / 353.15 K against `pitzer_kcl_temperature_anchor/constant/experiments/snipes1975_kcl_{313,333,353}K.dat`; Pitzer side = that case's goldens | yes; 3 new runs (one per temperature) | a temperature sweep at fixed molality would make it one op (comfort, not a blocker) |
| F4 | `extendedUNIQUAC/Thomsen1996`, Na/OH, 298.15 K, 0.0001-22.3 mol/kg, dataset `phiL_25C_parker1965_naoh.dat`, `bands (1 6)` (= euniquac02, goldens `Lphi_AAD_band0/1/2_Jmol`); OlssonNaOH points = olsson01 anchor rows `Lphi_m{10,15,20}_T025` | yes | the Pitzer curve above 6 mol/kg is NOT drawn (no tracked run); see R3 |
| F5 | cells from facts: euniquac01/02/04, archer01, pitzer_kcl_temperature_anchor, pitzer_nacl_sp77_hot, enrtl_mixed_nacl_ethanol_esteso (`AAD_wt*_pct`), olsson01, libr01 (`n_refused`), the three refusal runs | yes | the cells "extended UNIQUAC x solids" and "x beyond 110 degC against data" read "stops by name" / "announced" until R1, R2 |
| F6 | Na/Cl, 298.15 K, dataset `parker1965_phiL_nacl.dat` (= euniquac01 `nacl25_phiL`, goldens `Lphi_AAD_abs_Jmol`, `Lphi_1m_Jmol`) | yes | -- |
| F7 | no number; declarations quoted from the cases named | yes | -- |
| F8 (waits) | boiling-point elevation of NaCl, KCl, NaOH under each ruler against a measured table | no | an operation output in kelvin for any registered model (R1) and a tracked measured table |
| F9 (waits) | NaCl-KCl-water solubility under the set, beside the Pitzer curve of `salt-mixing` | no | solids on the set with the set's own constants (R2) |
| F10 (waits) | osmotic coefficient above the fitted range against data none of the models saw | no | the private study as a tracked case (R1) |

Seven figures can be made today; three wait.  The brine-heater sentence of section 7 uses only
euniquac03's own goldens (`Q_kW`, `aqueousReactions_kW`, `T_out`); the Pitzer outlet waits (R3).

## 4. Examples, problems, quiz

Worked examples sit in sections 1, 4, 5, 7 (one number read off each figure and what it costs).

Problems, each a decision:
1. **A membrane concentrate at 25 degC.**  Water activity of NaCl at 1 mol/kg under the two
   rulers (goldens `aw_1m`: pitzer_gamma_hamer_wu and euniquac04) -> the difference in osmotic
   pressure (page arithmetic, the function of `electrolyte-models` section 6, imported) against
   a pump margin; and which ruler carries the solids the scaling check needs.  Decision: Pitzer.
2. **A brine preheater, 25 to 75 degC.**  The share of the duty that is heat of mixing
   (euniquac03 goldens) against the tolerance of an energy balance.  Decision: a model whose
   enthalpy carries it.
3. **A caustic evaporator, 10 to 50 % by mass.**  Convert to molality, place it against the
   set's stated limit, read the band beyond 6 mol/kg and the anchors of the dedicated
   formulation.  Decision: the dedicated formulation; then the question it raises: what
   happens to the model when the liquor carries chloride as well?
4. **A lithium brine at 60 degC.**  Which of the three sets holds Li (none: read from the
   generated set table), what the Pitzer pair carries, what the run says.  Decision: which
   measurement to commission and which operation fits it (`electrolyteFit`; `farelo_licl_range`
   as the place where such data sit).

Quiz (seven; the misconception each catches):
1. The finer ruler is the better choice for every task.  (fineness is not reach)
2. A model with parameters per ion predicts any salt of two known ions.  (the pair comes from
   data on the salt; what comes without a new number is a solution inside a closed set)
3. Two published sets can be merged to cover more ions.  (pairs re-fitted between papers)
4. A model valid to 110 degC is valid to saturation.  (temperature reach is not molality reach)
5. A run that prints a number is inside the data.  (announced is not refused; read the window)
6. Pitzer is a 25 degC model.  (the window belongs to the record, pair by pair)
7. A formulation written for one mixture is a better general model.  (a third component stops it)

## 5. What waits, and the requests to the engine owner (by what each unlocks)

The chapter stays `status: "planned"` (listed in `UNDER_CONSTRUCTION`, out of the tree) until
the lot lands; its `theory:` label `sec:extended-uniquac` exists only on the branch.  The
building slice works on a tree that holds the branch.

* **R1 -- the comparison as a tracked case** (unlocks the headline of sections 1 and 4, F8,
  F10): the rulers on the same measured rows with held-out sources, 25-200 degC and above, and
  a boiling-point elevation in kelvin from `ionActivity` (or an op beside it) for any
  registered model.  Until then the chapter says "a few per cent" from its own runs and prints
  no study number.
* **R2 -- solids on a set, with the set's own constants** (unlocks "to saturation", F9, and one
  measured mixture row; today refused at `ThermoPackageBuilder.cpp:1166-1172`).
* **R3 -- two tracked rows**: the Pitzer twin of euniquac03, and L_phi of a Pitzer pair through
  `ionActivity` (the Pitzer curve of F4).
* **R4 -- heat capacity**: the second temperature derivative and the standard-state a, b, c;
  and the sentence at `docs/theoryGuide.tex:12783-12785` corrected meanwhile.
* **R5 -- reach of the 1999 and 2006 sets**: species records for NH3(aq) and the carbamate ion;
  an A(T) law above 110 degC for Garcia2006.
* **R6 -- the Li/Cs/Mg/Ca/Br fit as a named, closed, tracked set** (changes problem 4).
* **R7 -- two answers**: does `speciate` take the key for a mixture; which lot carries the model.

## 6. The strongest objection, and the answer

*"The chapter is named after a ruler the engine barely has.  On the branch the 'broad' model
is narrower than Pitzer in three of the five meanings: no solids, water only, 110 degC; and on
the one salt where both carry temperature (NaCl) the fine ruler is finer at 100 degC too.  A
student who reads the runs will conclude the coarse ruler is simply worse."*

Answer.  The design does not argue that the coarse ruler is better; it argues from what the
runs show, and the reach map (F5) is built from cases, not from the published model's claims.
The three things the branch really adds are each given a section with evidence: every pair of
a set moves with temperature (section 4, KCl, where the Pitzer record's linear slopes are known
to drift), every solution of the set's ions is served with no number from the case (section 2,
F2), and the heat comes from the same function (section 7).  What the published model does
beyond the engine (solids, gases, other solvents) is said once, as the cited papers' scope, and
the cells stay "stops by name" until R2 and R5 land -- so the page becomes stronger by landing
engine work, never by rewording.  If the KCl runs of F3 also favour Pitzer, the chapter's
conclusion in section 8 stands unchanged: the choice is by reach, and the fourth question
("all ions inside one set, and temperature or heat needed") is then the only door to the
coarse ruler.

## Facts of the brief that the branch qualifies

1. "Two numbers per cation-anion pair; the mixture is free": the sets also carry two numbers
   per ion-water pair and per like-sign pair (K-Na, Cl-SO4, Cl-Cl ...), fitted; a mixture reads
   them, and an absent pair is refused.  The mixture is free to the USER of a closed set.
   Thomsen1999 also assigns u0 2500, ut 0 to pairs "with no experimental data".
2. "26 of 78 pairs differ (thesis 1997 / paper 1999)": not in the tree.  The tree shows 1996
   inside 1999 unchanged (36 pairs) and 21 of 45 shared pairs different between 1999 and
   Garcia2006 (README prose; needs the generator to be printable).
3. "Pitzer, 15-40 degC": the engine's NaCl record carries temperature functions and is held to
   Archer at 0-100 degC and to saturation at 200 degC; the limit is per record.
4. "Extended UNIQUAC: saturation, solids, heats, other solvents": on the branch, solids and a
   second solvent are refused, heat = L only, window 0-110 degC, NH3 refused.
5. "The published set covers NH4, CO3, HCO3 with CO2 and NH3": that is Thomsen1999; the key in
   the brief (Thomsen1996) withholds CO3 and HCO3 and has no NH4.
