# C288 -- heat of reaction: what is left of the engine slices, and the chapter

Design record, 2026-12-27, written read-only on branch `eng/c777` at
`da77b918ac` (tree `scratchpad/engc777`).  It CONTINUES
`docs/design/c288-measured-heat-of-reaction.md` (2026-11-10, slice 1 landed as
`2e9f06632b` .. `009789d0ab`); it does not replace it.  The settled contract
*Heat of reaction -- ONE enthalpy base* (`docs/architecture/settled-contracts.md:207`)
and its C288 amendment (a measured heat may correct the duty as a NAMED term;
streams, K and rates stay on the formation datum) are taken as given.

Every number marked RUN was printed by this tree's own binaries on scratch
copies under `scratchpad/c288runs/` (ten runs, listed in section 9).

---

## 0. Decision in one paragraph

Build LESS than the November record planned, in a different order.  The
measurement says three things.  (1) A steady reactor today IGNORES a
`heatOfReaction {}` block without a word (RUN): that is a defect and is fixed
first, with reactor-only reach.  (2) On the shipped records the correction is
small in the unit that matters: 1.4 to 1.7 kJ/mol for the methyl-acetate
witness (0.108 kW on a 1 kmol/h feed, inside the +/- 4.8 kJ/mol that the
tabulated liquid formation enthalpies themselves allow), and about 1.1 kJ/mol
on a 94.5 kJ/mol ethylene-oxide hydration (1.2 % of the cooling duty).  So the
named term is worth building only where it is CHEAP: the isothermal steady
duties and the batch reactor (five duty sites and one report).  (3) The
non-isothermal steady solvers (CSTR `phi(T)`, Van Heerden split, PFR march) and
the dynamic/ctrl ledger are NOT worth building now: they are the expensive
two thirds of the old plan, no shipped case would use them, and the largest
effect found is 4 K on an 8.5 K adiabatic rise.  They get a refusal by name
(steady non-isothermal) and a divergence on the result (dynamic) instead.
A chapter IS needed; it is the applied continuation of `reaction-enthalpy` and
`calorimetry`, not a restatement of them.

---

## 1. What every reactor does today with a declared heat

`heatOfReaction { value; T; phase; method; source; reason; }` is parsed by
`parseDeclaredHeat` and compared by `resolveDeclaredHeat`
(`src/unitOperations/reactor/ReactionHeat.cpp:153-252`).  Only two units call
them.

| unit | reads the block? | duty / temperature formed at | what happens with a block today |
|---|---|---|---|
| `cstr` | NO (no call in `CSTR.cpp`) | `cstrDutyKW` `CSTR.cpp:74`; single `:663`, multi `:1608`; energy equation `phi(T)` `:1276`; closure variable `:1616-1634` | SILENTLY IGNORED.  RUN: `cstr07` with the block gives `Q_kW -0.239613722719`, the same 12 digits as without; the two logs differ only in paths, run id and package hash; no `[reaction heat]` line |
| `pfr` (incl. catalyst bed) | NO; `reactionHeat` at `PFR.cpp:706` is display only | single `PFR.cpp:732`, multi `:1785`; marched enthalpy `:1218`, `:1227`, inlet `:1316`; closure `:1797` | silently ignored (READ, same absence of a call) |
| `conversionReactor` | NO | `ConversionReactor.cpp:324`, `:517`; its own `dH_rxn` print `:336` | silently ignored (READ) |
| `equilibriumReactor` / `REquil` | refuses | `EquilibriumReactor.cpp:1100` | REFUSED by name, `:118` (READ) |
| `gibbsReactor` | refuses | `GibbsReactor.cpp:806` | REFUSED by name, `:187` (READ) |
| `distillationColumn` (reactive) | announces | stage balances | problem-divergence line, `ColumnSpec.cpp:642` (READ) |
| `batchReactor` | yes, `BatchReactor.cpp:489` | adiabatic `heatRate` `:1610`; isothermal record `kind "reaction"` `:2174`; `E += dH xi` `:2271` | delta COMPUTED AND PRINTED, not applied.  RUN (`batch07` + block at 318 K): `declared -5.67 kJ/mol ... against -4.00106 kJ/mol on the formation route at T = 318 K, liquid basis: delta = -1.66894 kJ/mol of extent (computed; not yet applied by this reactor)`; the ledger record stays `E_kJ -24.2228146477` |
| `dynamicCSTR` | yes, `DynamicCSTR.cpp:317` | `dHr` `:860`; mixture-H route below it | same line, not applied (READ: same call) |

The energy report prints nothing about a declaration: `energyBalance_byUnit.csv`
header at `src/reporting/EnergyBalanceReport.cpp:97-98`, credited step `:701`,
plant residual `Hfeeds + Qext - Hprods` at `:1154`.  RUN: `cstr07` with the
block reports `residual 0.0000 kW`, `energy=HOLDS`.  The balance closes because
the declared value is not in it.

Four more facts found on the way (each RUN unless said):

* **A wrong word in slice 1.**  With a block, the log prints, one line before
  the correct one, `WARNING ... dict dH_rxn = -5.67 kJ/mol disagrees ... (the
  dict value is IGNORED)`.  `resolveDeclaredHeat` hands the declared value to
  `reactionHeat` as its `dictOverride` (`ReactionHeat.cpp:234-235`), so the
  bare-key cross-check fires on a block that has no `dH_rxn`.
* **The formation route moved since November.**  Methyl-acetate
  esterification, liquid: -7.540 kJ/mol at 298.15 K on 2026-11-10 (the old
  record, its section 5.2); today -4.30294 at 298.15 K, -4.00106 at 318 K,
  -3.71064 at 333.15 K.  The delta against Popken's -5.67 changed SIGN
  (+1.87 then, -1.37 now).  `batch02_adiabatic`'s own header records the same
  for ethyl acetate: -26.06 then -2.74 kJ/mol at 320 K.  The measured value did
  not move.
* **One reaction, two answers, when a liquid rung is missing.**  Propylene
  oxide + water -> 1,2-propanediol on catalogue records (the diol's `dHf_298`
  is a Joback estimate and it has no `Tb`/`HvapTb`): `batchReactor` runs it as
  THERMALLY NEUTRAL at exit 0 with a warning (`ReactionHeat.cpp:144-151`,
  branch (c)); `cstr` refuses the run, exit 2, `Watson dHvap requires Tc, Tb
  and HvapTb`.  A reaction near -85 kJ/mol run as zero is a wrong answer at
  exit 0.  Not C288's to fix; told to Main in section 8.
* **Slice 1 landed without rule 3.**  `heatOfReaction` appears in no
  `docs/ai/` file and in neither guide (grep: only design and decision
  records, and the unrelated `thiele` key).

---

## 2. How large is the correction (the measurement that sizes the slices)

| reaction, liquid, 298.15 K | engine formation route | other values | difference |
|---|---|---|---|
| methanol + acetic acid -> methyl acetate + water | -4.303 (RUN) | van 't Hoff -5.67; liquid formation table -5.42; a correlation -6.51 (all Popken et al. 2000, as transcribed in the November record; paper not on this machine) | -1.37 at 298.15 K, -1.67 if the value is placed at 318 K |
| same, from the records' own check values | -- | `liquidHf298` of methyl acetate -445.89 +/- 4.70, methanol -239.50 +/- 1.10, water -285.83 +/- 0.04 (`data/standards/components/*.dat`), acetic acid liquid -484.3 (quoted in `PLAN.md:127`, no check value in its record): Hess sum -7.92 +/- 4.8 (hand, quadrature) | every value above lies inside this band |
| ethanol + acetic acid -> ethyl acetate + water | -2.74 at 320 K (case header, READ) | Hess on check values -2.75 +/- 0.85 (hand) | 0.0 |
| ethylene oxide + water -> ethylene glycol | -94.52 (RUN, scratch case) | Hess on check values -93.43 +/- 2.11 (hand; the two organic check values are derived from the gas datum, so this is a consistency, not an anchor) | -1.09, 1.2 % |

What it does to a duty (1 kJ/mol on 1 kmol/h of extent is 0.278 kW):

* `cstr07` (isothermal 333.15 K, extent 0.0645674 mol/s, RUN): correction
  `C = xi delta = 0.0645674 x (-1.66894) = -0.10776 kW`; `Q_kW` would go from
  -0.2396 to -0.3474 kW (+45 %).  Large in per cent, 108 W in fact.
* `batch07` (RUN): segment heat -24.223 kJ over 6.528 mol; correction
  -10.90 kJ; jacket -35.12 kJ.
* The same reactor adiabatic: rise about 8.5 K on the formation route, about
  12.3 K with the declared heat (hand estimate with cp 100 J/(mol K), NOT a
  run).
* An ethylene-oxide hydrator: 1.09 kJ/mol on 94.5, 1.2 % of the cooling duty.

Reading: where the heat is large the catalogue is right to about 1 %; where
the correction is large in per cent the duty is tiny and the measurement's own
band (three published values 1.1 kJ/mol apart, a Hess band of 4.8) contains
it.  By the precision rule this witness shows a named term working, not a
defect corrected.  The cases where a measured heat really decides a design are
those with no usable formation datum (lumps, estimated records), and there the
declared value already IS the heat in `batchReactor` and `dynamicCSTR`
(`resolveDeclaredHeat`, `overrideForResolver`), with no correction needed.

---

## 3. The engine design: smallest honest change

Unchanged from the November record and not reopened: the grammar; the bare
`dH_rxn` key; `delta` evaluated once at the declared `(T, phase)` and applied
as a constant (a Kirchhoff shift with the model's own heat capacities); the
refusals of `equilibriumReactor` and `gibbsReactor`; the column's divergence.

Changed:

**3.1 One helper, not five formulas.**  In `ReactionHeat.{H,cpp}`:
`scalar declaredHeatCorrectionKW(corrections, extents_mol_per_s)` returning
`C = SUM_j xi_j delta_j`, and `publishDeclaredHeatKpis(kpis, names,
corrections, extents)` writing, ONLY when a correction is active:
`Q_formationRoute_kW`, `Q_declaredHeatCorrection_kW`,
`dHrxnDeclared_<r>_kJ_per_mol`, `dHrxnFormation_<r>_kJ_per_mol` (at the
declared T), `dHrxnCorrection_<r>_kJ_per_mol`.  `Q_kW` is the corrected duty
and `Q_kW - Q_declaredHeatCorrection_kW == Q_formationRoute_kW` exactly (added,
never apportioned).  The three per-reaction KPIs are published as soon as the
block is RESOLVED, applied or not, so that a recorder never parses a log.

**3.2 Where it is applied (isothermal duties only).**

| unit | site | change |
|---|---|---|
| `conversionReactor` | `ConversionReactor.cpp:324`, `:517` | `Q_W += C`; `Q_reaction_kW` carries it, `Q_sensible_kW` does not |
| `cstr`, `thermalMode` isothermal | `CSTR.cpp:663`, `:1608` | `Q_kW = cstrDutyKW(...) + C` |
| `pfr`, isothermal | `PFR.cpp:732`, `:1785` (isothermal branch) | same |
| `batchReactor`, isothermal | `BatchReactor.cpp:2174` | the `reaction` record becomes `dH_state + C_segment`; a second record `kind "declaredReactionHeat"`, `named = true`, `E_kJ = -C_segment` (the C258 named-stream precedent), so the campaign closure is unchanged in form |
| `batchReactor`, adiabatic `liquidDH` | `BatchReactor.cpp:1610` | `heatRate += ((dHT ? (*dHT)[jr] : rxn.dH) + delta_j) * r_r * V`; the same named record with the integrated `-C` |

**3.3 Where it is refused or announced, with the reason in the message.**

* `cstr` and `pfr` in any non-isothermal mode with an ACTIVE correction:
  refused by name ("the declared heat is applied to isothermal duties only;
  run the reactor isothermal, or a `conversionReactor`, or a `batchReactor`").
  Lifting it means editing `phi(T)`, the saturated bracket, the Van Heerden
  split and the closure variable in `CSTR.cpp`, and adding a state to the PFR
  march: the fragile part of two solvers that some sixty shipped cases go
  through, for an effect of 4 K at most on the one witness.  Not built until a
  case needs it.
* `batchReactor` adiabatic `gasConstantV` / `gasConstantP` with an active
  correction: refused (its balance has no per-reaction heat; a gas-phase
  formation heat is the reliable one).
* `dynamicCSTR`: today's "computed; not yet applied" line ALSO goes to the
  problem-divergence channel (`ProblemDivergence::instance().add`, as the
  column does), so the result file says the declared heat was not used.  The
  ctrl ledger (`DynamicDriver`, `BalanceSnapshot`) is not touched: all sixteen
  dynamic cases that declare a heat are datum-less toys where the declared
  value already is the heat, and the ledger is a path 33 cases go through.

**3.4 The energy report: a third kind, written only when active.**

* `src/result/EnergyItems.H`: `isDatumCorrectionKpi(k)` true for
  `Q_declaredHeatCorrection_kW`; it is NOT an energy item (never heat, never
  work, never sent to a utility).
* Per unit (`EnergyBalanceReport.cpp`): `dH = Q - C`, `supplied = Q`, so the
  raw imbalance is `-C`.  The report credits `-C` read from the unit's KPI as
  a step of its own, kept apart from the model-boundary step (`:701`), and
  takes the verdict and the alarm on the remainder.  The row says `declared
  (not reproduced)`: it is an input times a published extent, not an audit.
  The column `declaredHeat_step_kW` is appended after `byConstruction` ONLY
  when some unit of the flowsheet has an active correction.
* Plant boundary (`:1154`): `residual = Hfeeds + Qext - Hprods - C_total`; the
  row `declared_heat_of_reaction` in `globalEnergyBoundary.csv` and the JSON
  field `declaredHeatCorrection_kW` ONLY when active.
* One new file, only when active: `reports/balances/declaredHeatOfReaction.csv`
  (unit, reaction, declared, T, phase, method, source, formation at T, delta,
  extent, C).  One home for the sentence a reader needs.
* At verbosity >= 2: `unit 'R1' -- raw imbalance X kW EXPLAINED by a declared
  heat of reaction: <reaction> declared Y kJ/mol (<method>, <source>) against
  Z on the formation route at T; remaining W kW`.

Written only when active because every shipped golden then stays byte for
byte, including the twelve cases whose manifest pins the whole catalogue; the
price is a column that exists in some runs only, and readers already select
columns by name.

**3.5 Why the closure still holds and nothing is hidden.**  Before the report
knows the term, a corrected reactor leaves a per-unit remainder of `-C` and a
plant residual of `-C`: the alarm fires and `--record` refuses the witness.
That is the sabotage of the gate, for free: (i) drop `C` from the residual
line; (ii) add `C` to `Q_kW` without the KPI; (iii) publish the KPI with the
wrong sign (remainder `2C`).  `check_energy_closure` gains one arm: a non-zero
`declared_heat_of_reaction` row requires the per-reaction KPIs and the detail
file.  `check_campaign_closure` gains the named record.  New gate
`check_declared_heat` (reads published outputs only): every block in the tree
has its six fields, no reaction carries both forms, and for each active unit
`Q_kW - Q_declaredHeatCorrection_kW = Q_formationRoute_kW`,
`C = SUM xi_j delta_j` and `delta = declared - formation`, the same value in
the KPI, the per-unit column, the boundary row and the detail file (rule "one
quantity, one value").

**3.6 Goldens.**  Existing cases: ZERO rows move in every slice, by
construction (every new output is conditional on an active block and no
shipped case declares one); slice B proves it on the sweep it rides.  New
goldens only:

* `tutorials/steady/reactors/cstr09_measured_heat_methylAcetate` (copy of
  `cstr07`, its case-local records and pins copied): `Q_kW` about -0.3474,
  `Q_formationRoute_kW` -0.2396137, `Q_declaredHeatCorrection_kW` about
  -0.10776, `dHrxnDeclared` -5.67, `dHrxnFormation` -4.00106,
  `dHrxnCorrection` -1.66894 (estimates from the runs of section 1; the slice
  prints the real ones).
* `tutorials/batch/reactor/batch35_measured_heat_methylAcetate` (copy of
  `batch07`): jacket about -35.12 kJ, named record about +10.90 kJ.

Both goldens will move whenever the thermodynamics session changes a liquid
enthalpy of the four species; `Q_kW` moves LESS than the formation route does
(only by the Kirchhoff shift 318 -> 333 K), which is the property being
bought, and the case headers say so.

---

## 4. The chapter: needed, and what it must not repeat

Already taught, and to be LINKED, not restated (the duplicate ledger of C720
judges restated equations):

* `reaction-enthalpy` (live; `registry.ts:2259`): the degree sign, Kirchhoff,
  the engine's evaluation, isothermal heat by two paths, adiabatic rise,
  the balance on the elements datum, ammonia 298-800 K, gas phase.
* `standard-state` (`registry.ts:2272`): elements as the zero.
* `calorimetry` (`registry.ts:700`): formation enthalpy from a heat of
  combustion; heat of neutralization against Parker.
* `vanheerden`, `process-safety`, `layers-of-protection`: what an exotherm
  does to stability and to a cooling failure.

Not taught anywhere: a LIQUID-phase heat (latent heats in the sum), a heat of
reaction as a small difference of large numbers with the tolerance of each
record, the reaction calorimeter and the van 't Hoff slope as two
measurements, what the engine does when a measured value is declared, and the
cooling duty that follows.  So: ONE new page.

**Identity.**  id `heat-of-reaction`; label "Heat of reaction: computed,
measured, and the cooling it sets"; discipline Reaction engineering; kind
construction; level core; origins engine, page, reference, assumption.
Reader: a second-year undergraduate; every section opens with one sentence a
lay reader can follow.  Question: *how well is the heat of a reaction known,
and what does that uncertainty do to the cooling a reactor needs?*

**Place and links.**  `curriculumTree.ts`, node `ideal-reactors`
(`:395-409`), a child placed before `vanheerden`, label "Heat of reaction".
`seeAlso` rows added in `chemical-equilibrium` (after `reaction-enthalpy`,
`:242`), in the node of `calorimetry` (`:166`) and in `process-safety`
(`:813`).  Links both ways with `reaction-enthalpy`, `calorimetry`,
`standard-state`, `vanheerden`, `process-safety`.

**Sections (nine), each with its figure.**

1. *One reaction, five numbers.*  Methyl-acetate esterification: gas-phase
   sum, engine liquid at 298.15 K (-4.30), the van 't Hoff value (-5.67), the
   liquid formation table (-5.42), and the heat the case's own rate law
   implies, `Ea - Ea_rev = 60.47 - 63.73 = -3.26 kJ/mol`
   (`cstr07/constant/reactions`).  Figure: five bars on one axis with the
   Hess band of section 5 behind them.
2. *Where the heat comes from.*  Elements as the common zero, Hess as a path
   through them, on ethylene-oxide hydration because its ladder is tall
   (-94.5).  Figure: level ladder elements -> reactants -> products.  Hand:
   three numbers from the records; run: `reactionGibbs`.  Two sentences and a
   link to `standard-state`; no derivation.
3. *Gas or liquid.*  The same reaction priced on ideal-gas and on liquid
   legs; each latent heat enters with its stoichiometric number.  Figure: the
   ladder of section 2 with the vaporization steps drawn.  The acetic-acid
   vapour pairs as the example of one latent heat that moves a liquid heat of
   reaction by a factor (history: -26.06 and -2.74 for ethyl acetate, both in
   `batch02_adiabatic`'s header).
4. *Temperature.*  Engine values at 298.15, 318 and 333.15 K (-4.30, -4.00,
   -3.71): the slope is the difference of heat capacities, about +0.017
   kJ/(mol K).  Figure: the line, with the level error of section 5 as a band
   to show that the slope is the smaller problem.  Link to `reaction-enthalpy`
   for Kirchhoff.
5. *A small difference of large numbers.*  The four liquid formation
   enthalpies sum to about 1455 kJ/mol in magnitude; the answer is 4 to 8.
   The records' own tolerances give +/- 4.8 kJ/mol for methyl acetate and
   +/- 2.1 on 93.4 for the hydration.  Figure: two stacked bars to scale and
   the two error bars.  CONTROL A: the error placed on one species' formation
   enthalpy (-4, -2, 0, +2, +4 kJ/mol), read from recorded runs.
6. *How it is measured.*  A heat-flow reaction calorimeter is a jacketed
   batch reactor held at one temperature: heat removed over moles reacted.
   Run: `batch07`, -24.223 kJ over 6.528 mol = -3.711 kJ/mol, the engine
   returning its own formation value (an identity, said as such).  The van 't
   Hoff route: the slope of ln K against 1/T.  The bomb calorimeter by link to
   `calorimetry`.  The one anchored agreement of the page: heat of
   neutralization, engine 56.36 against 55.84 kJ/mol measured (+0.94 %,
   `neutralisation01_hcl_naoh_heat`, Parker 1965, already verified in
   `lessonReferences.json`).  Figure: the vessel with its heat arrow and the
   integrated curve of the run.
7. *What the reactor does with it.*  Isothermal: duty = extent x heat
   (`cstr07`: 0.064567 mol/s x -3.711 = -0.2396 kW, hand beside run).
   Adiabatic: temperature rise (`batch02_adiabatic`, 320 -> 322.6 K).  On the
   elements datum the engine needs no heat-of-reaction term at all: one
   sentence and a link.  Figure: the two reactors side by side with their
   energy arrows.
8. *When the measurement and the tables disagree.*  The declared block, the
   delta at the declared temperature, the corrected duty and the line in the
   energy report: `cstr09` and `batch35`.  The balance open by 0.108 kW
   without the name and closed with it.  Placing the measured value at 298.15
   or at 318 K changes the delta from -1.37 to -1.67: a measurement needs its
   temperature.  CONTROL B: the declared value (-4.0, -5.0, -5.67, -6.5, -7.9
   kJ/mol) over recorded runs of `cstr09`.  Figure: the energy report as a
   bar: streams, named term, duty.
9. *What the size does to the cooling.*  Per kmol/h of extent, 1 kJ/mol is
   0.278 kW.  Three cases in one table: the esterification (45 % of a 0.24 kW
   duty), the hydration (1.2 % of 26 kW per kmol/h), and a product whose
   formation enthalpy is a group estimate (1,2-propanediol: the engine cannot
   price its liquid; the practice is to measure).  The cooling-failure
   reactor of `batch26` with its heat 10 % lower and higher (case-local
   fictitious records edited by the recorder): final temperature against
   heat.  Figure: that curve, with the technical limit of `process-safety`.

Worked examples: one per section (nine), each by hand beside the run.
Problems (four, with solutions): Hess for the hydration from three records;
the tolerance of a heat from four tolerances; the duty of a 5 t/h reactor
with a heat 3 kJ/mol off; choosing between two measured values at different
temperatures.  Quiz of seven.

**Recorded runs.**  Recorder `bin/curate/c288_reaction_heat_rows.py` (pattern
of `c1040_calorimetry_rows.py`, with `--check`), writing
`gui/src/ui/methods/heatOfReactionTable.json`:

| rows | runs |
|---|---|
| sections 1-5 | `choupoProps` `reactionGibbs` in a scratch case: the two esterifications and the hydration, phases all ideal gas and all pure liquid, at 298.15, 318, 333.15, 350 K; control A: the same with one case-local record's `dHf_298` shifted by -4, -2, +2, +4 kJ/mol |
| section 6 | `batch07_lhhw_methylAcetate` as shipped; `neutralisation01_hcl_naoh_heat` as shipped |
| section 7 | `cstr07_lhhw_methylAcetate`, `batch02_adiabatic` as shipped |
| section 8 | `cstr09` and `batch35` as shipped; control B: `cstr09` with five declared values; the block placed at 298.15 K |
| section 9 | scratch hydration case (ideal mixture, catalogue records) at 298.15 K; `batch26_cooling_failure` with the heat scaled 0.9, 1.0, 1.1 |

About 45 runs, each under a few seconds.  Every figure and every number of
the page comes from this table; TypeScript holds no formula beyond selecting
rows.

**House rules checked in the design.**  No "you"; no product, competitor or
data-bank name (the origin words of two records name a commercial source in
comments: the page quotes values, not those words); sources: Parker 1965 and
Stoessel 2020 are in `lessonReferences.json`; Popken, Gotze and Gmehling 2000
is cited by the shipped cases and was read by the November designer, and is
TO BE READ again by the builder before a number of it is printed (the paper is
not on this machine); a calorimetric esterification heat is TO BE FOUND, and
until then the page says "van 't Hoff", never "calorimetric"; the only
agreement claimed as measured is the neutralization.

**Acceptance (rule 3).**  Theory Guide `\label{sec:heat-of-reaction-measured}`
(the named term as implemented, its validity, the Kirchhoff carry, the
refusals); `modelDocs.ts` link; `docs/eduToolsGuide.tex`; tutorials guide and
catalogue rows for `cstr09` and `batch35`; `docs/ai/energy.md` and the
capability index; PDFs rebuilt.

---

## 5. Building slices, in order

| # | slice | files owned | smallest evidence | reach |
|---|---|---|---|---|
| A | The silent hole closed and slice 1 documented.  `cstr`, `pfr`, `conversionReactor` call `parseDeclaredHeat` / `resolveDeclaredHeat`; with an active block they announce on the problem-divergence channel that it is not applied (isothermal) or refuse (non-isothermal); the per-reaction KPIs published when resolved; the false `dict dH_rxn ... IGNORED` warning removed for a block; `dynamicCSTR`'s line also on the divergence channel; `docs/ai/energy.md` and the grammar page describe the block | `src/unitOperations/reactor/{ReactionHeat.H,ReactionHeat.cpp,CSTR.cpp,PFR.cpp,ConversionReactor.cpp}`, `src/unitOperations/dynamic/DynamicCSTR.cpp` (one call), `docs/ai/energy.md`, `docs/ai/case-layout.md` | scratch `cstr07` + block: the divergence is in the result; scratch adiabatic copy: refusal; `batch07` + block: one line, no warning; `bin/runTests` on the reactor, batch-reactor, ctrl and unsteady cases: byte-identical | reactor cases only (no report, no thermo, no record); this session can validate it |
| B | The report's third kind: `isDatumCorrectionKpi`, per-unit step and conditional column, boundary row and JSON field, detail file, the sentence; `check_energy_closure` arm | `src/result/EnergyItems.H`, `src/reporting/EnergyBalanceReport.cpp`, `bin/curate/check_energy_closure.py` | a unit-level fixture that publishes the KPI by hand closes; without the KPI the remainder is `-C`; zero golden rows moved | a path every steady case goes through: FULL SWEEP by rule.  Handed to Main to ride a lote that sweeps anyway; not launched for this alone |
| C | Isothermal steady duties and the witness: `conversionReactor`, `cstr` and `pfr` isothermal apply `C`; `cstr09_measured_heat_methylAcetate`; gate `check_declared_heat`; settled contract amended; Theory Guide section; tutorials guide and catalogue | the three reactor files, `ReactionHeat.*`, the new case, `bin/curate/check_declared_heat.py`, `bin/suite_lanes.txt`, `docs/architecture/settled-contracts.md`, `docs/theoryGuide.tex`, `docs/tutorials-catalogue.md` | `cstr09` end to end: `Q_kW - C = Q_formationRoute` to the last digit, hand value in the header, energy HOLDS with the row, the three sabotages of 3.5 each red | reactor cases + the new case; needs B landed |
| D | Batch: isothermal record + named record, adiabatic `liquidDH`; refusal on the gas routes; `batch35_measured_heat_methylAcetate`; `check_campaign_closure` arm | `src/unitOperations/batch/BatchReactor.cpp`, `src/result/SimulationResult.H` (one kind word), `src/choupoBatch/main.cpp` only if the kind list is closed there, the new case, the gate | `batch35`: jacket = state difference + C, campaign closure unchanged, named record present; suppression of the record turns the closure red | `choupoBatch` reactor cases + the new case |
| E | The chapter (section 4) | `gui/src/ui/methods/{HeatOfReactionTool.tsx,heatOfReactionLesson.ts,heatOfReactionFacts.ts,heatOfReactionFigures.tsx,heatOfReactionQuiz.ts,heatOfReactionTable.json}`, `registry.ts`, `curriculumTree.ts`, `lessonReferences.json`, `gui/src/case/modelDocs.ts`, `generated/methodTools.json`, `bin/curate/c288_reaction_heat_rows.py`, `gui/tests/heatOfReaction*.test.ts`, `docs/eduToolsGuide.tex`, `docs/theoryGuide.tex` (its own section) | recorder `--check` green; the chapter's tests; the lesson gates; the page read at 1280 px as pictures | `gui/` and its recorder; sections 1-7 and 9 need nothing from A-D, section 8 needs C and D |

NOT BUILT, with the reason in section 0: the non-isothermal steady energy
equations (old slice 2, second half), the `gasConstantV` batch route, the
dynamic and ctrl ledger (old slice 4), the routing of the conversion and
equilibrium reactors' own `dHrxn` displays through the resolver and the
estimate advisory (old slice 6; golden-moving, its own item).

If E must go live before C and D land, section 8 is written on what slice A
gives (the delta as KPIs, "computed, not applied") and gains its duty figure
later; the page then says plainly that the engine does not yet apply it.

---

## 6. Open questions not settled here

1. Popken's -5.67: at 298.15 K (the paper's reference) or at the centre of its
   interval, 318 K?  0.30 kJ/mol, 18 % of the correction.  Needs the paper.
2. The uncertainty of that van 't Hoff value.  If it is 1.5 kJ/mol or more,
   the witness's delta is inside its own measurement and the case header must
   say so.
3. A calorimetric liquid-phase esterification or hydration heat with a
   stated uncertainty: none in the repository.  It would be the chapter's
   second anchor.
4. Whether `bin/integrate --plan` really answers "full sweep" for slice B;
   if it scopes `EnergyBalanceReport.cpp` to less, B can land with C.
5. The liquid heat of acetic acid has no `liquidHf298` check in its record;
   the Hess band of section 2 uses the value quoted in `PLAN.md`.  A check
   value belongs to the thermodynamics session (`data/standards/`).
6. What a steady reactor does with a bare `dH_rxn` and a species without
   formation data (no shipped case; not run).

## 7. For Main (found, not fixed)

* `batchReactor` runs a reaction whose liquid rung cannot be priced as
  thermally neutral at exit 0 (propylene oxide hydration on catalogue
  records), where `cstr` refuses the same reaction.  One reaction, two
  behaviours; the first is a wrong answer at exit 0 in adiabatic mode.
* `1,2-propanediol` has no `Tb`/`HvapTb`, so no liquid enthalpy.
* The `liquidHf298` checks of ethylene oxide and ethylene glycol are derived
  from the gas datum and the record's own vapour pressure; they cannot serve
  as measured anchors.

## 8. What this record changes in the November one

Its sections 1.2 (non-isothermal rows), 3.5 (ctrl ledger) and slices 4 and 6
are withdrawn with a number; its section 3.4 option "written only when
non-zero" is taken; its witness numbers are stale (delta +1.87 then, -1.67
now); the rest stands.

## 9. Checked by a run, and by reading only

By a run (this tree's binaries, scratch copies):

1. `cstr07` as shipped: `Q_kW -0.239613722719`, extent 0.0645674184105 mol/s.
2. `cstr07` + block: identical `Q_kW`, no line about the block, energy HOLDS.
3. `batch07` as shipped: formation -3.71064 kJ/mol at 333.15 K; record
   `E_kJ -24.2228146477`.
4. `batch07` + block at 318 K: formation -4.00106, delta -1.66894, the false
   `dict dH_rxn` warning, "not yet applied", ledger unchanged.
5. `batch07` + block at 298.15 K: formation -4.30294, delta -1.36706.
6. Ethylene-oxide hydration, scratch batch case: -94.52 kJ/mol at 298.15 K.
7. Propylene-oxide hydration, scratch batch case: thermally neutral, exit 0.
8. The same in an adiabatic `cstr`: refused, exit 2.
(Two more starts failed for want of `CHOUPO_HOME` and gave nothing.)

By reading only: `pfr` and `conversionReactor` ignore the block (no call);
the two refusals and the column's line; `dynamicCSTR` prints the batch
reactor's line; every `file:line` of the report; that no shipped case
declares a block (grep: none) and that 17 reaction files carry a live
`dH_rxn`, sixteen dynamic and one batch, all datum-less toys; the Popken values (from the
November record and the case headers, not from the paper); the adiabatic
rises 8.5 and 12.3 K and every Hess band (hand arithmetic); the claim that no
golden moves (by construction, to be proved by each slice's own runs).
