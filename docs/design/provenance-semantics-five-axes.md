# What a number IS: five axes, one responsibility each

**Status: RATIFIED 2026-08-12 (Vítor + the architect, over four exchanges).
AMENDED the next day, by the architect, on measurement: `origin` has FIVE
words, not four (§3.1), and the migration is ~95 values across 72 files, not
thirty (§5).  The amendment is left visible rather than folded in, because how
the first census went wrong is the more useful half.
CONTRACT ONLY — no implementation authorised by this record.  It exists because
the component-bootstrap slice would otherwise mint a new status word per
generated `.dat`, and a vocabulary that drifts cannot be audited.**

---

## 1. Why this had to be settled first

Choupo is about to start GENERATING components: a molecule that is
structurally known but not curated becomes a working `.dat` through a
predictive ladder (groups → Joback → Lee-Kesler → Rowlinson-Bondi →
Ambrose-Walton → UNIFAC for mixtures).

That is the right feature.  It is also the fastest way to destroy the one thing
the project has that breadth-first tools do not: **you can always tell what a
number is.**  Every generated record carries a dozen marked values; get the
marks wrong once and the error is multiplied by every component ever
bootstrapped.

So the semantics is settled BEFORE the first generated file, not after.

---

## 2. What was actually wrong — measured, not assumed

Two separate muddles, both found by counting rather than by reading.

### 2.1 `derived` was never an origin

The tree carried four `origin=` values.  Three of them answer *"how was this
number produced?"*.  One does not:

| mark | occurrences | answers |
|---|---|---|
| `origin=predictive` | 170 371 | how |
| `origin=calculated` | 28 447 | how |
| `origin=measured` | 7 | how |
| **`origin=derived`** | **28 152** | **only that it HAS PARENTS** |

`derived` says nothing about the local operation.  It says the value came from
other values — which is a statement about **dependency**, not about origin, and
it belongs on its own axis.

The proof is one pair of lines from a single record:

```
Tc      722.74;   [origin=predictive method=joback]
omega   0.7887;   [origin=predictive method=lee-kesler]
```

Lee-Kesler ω is computed from Tb, Tc and Pc.  Here all three are Joback
predictions with AAD 10–11 %, so this ω inherits their error.  **The same
method applied to MEASURED Tb/Tc/Pc would be a far better number and would
carry the identical mark.**  Two values of very different trustworthiness,
indistinguishable in the record.

### 2.2 `provenance` as a scalar was doing three jobs

| scalar value | occurrences | what it actually is |
|---|---|---|
| `synthetic` | 6 | provenance (correct) |
| `measured` | 5 | an **origin** |
| `fittedToCase` | 3 | an **origin** + a scope |
| `derivedDiluteVolume` | 3 | an **origin + a method**, fused into one token |
| `derived` | 2 | an origin |
| `asserted` | 2 | an origin |
| `undeclared` | 1 | a null |

Six of twenty-two uses answer the question the axis is named for.

**And the remedy already existed in the tree.**  The BLOCK form of the same key
already separates the axes correctly, and at scale:

```
provenance
{
    origin        ...   (45 uses)
    method        ...   (45 uses)
    methodVersion ...   (40 uses)
}
```

This record therefore **generalises the block form and retires the scalar
shorthand**.  Nothing here is invented.

---

## 3. The five axes

| axis | question it answers | must never carry |
|---|---|---|
| `origin` | what KIND of operation produced this number locally | a method name, a data source, a maturity |
| `method` (+ `methodVersion`) | WHICH operation, and which revision of it | anything about the inputs |
| `from` | which other computational objects it depends on | where data came from |
| `provenance` | where the DATA or EVIDENCE came from (source, DOI, dataset, licence) | how the number was produced |
| `reviewStatus` / `validation` | what MATURITY it has | how it was produced |

One responsibility each.  A value that wants to say two things says them on two
axes.

### 3.1 `origin` — five words

**AMENDED 2026-08-12, one day after ratification, by measurement.**  This
section said FOUR.  It was written from a census that counted one spelling of
the key and concluded about the whole vocabulary — see §5, which carries the
correction and the lesson.

* **`measured`** — an experimental determination.
* **`fitted`** — regressed against data.  The data's identity lives in
  `provenance`, never inside this word (which is why `fittedToCase` is retired
  as an origin: it fused the origin with its scope).
* **`predicted`** — a model or correlation.
* **`calculated`** — a definition or an identity.
* **`assumed`** — a STIPULATION.  Not measured, not fitted, not produced by any
  model, not computed from anything: somebody chose it, usually by convention.

**Why `assumed` earns a word of its own**, rather than being folded into
`predicted`.  The boundary question of §3.2 — *would perfect inputs give an
exact result?* — cannot even be asked of it, because there are no inputs.  And
the corpus argues the point in its own words: `parameters/NRTL/benzene-toluene.dat`
carries null coefficients marked

    origin  assumed;   // null coefficients = the IDEALITY ASSUMPTION
                       // (see notes), NOT an estimate

Calling that `predicted` would claim a model that does not exist and would
contradict the record's own comment.  Sixteen values across the catalogue are
`assumed`, most of them adsorption anchors that also declare
`quality teachingOnly;` — a stipulated number, honestly labelled, which is
exactly the thing that must not be laundered into a prediction.

`derived` is **not** an origin and is retired.  Its job moves to `from`.

**And two words move OFF this axis entirely**: `literature` (7) and `standard`
(3) answer *where the value came from*, not *how it was produced*.  They are
`provenance`.  A literature value is normally `origin measured;` with a
`provenance { source ... }` naming the publication — which is the whole point
of keeping the two axes apart.

### 3.2 THE BOUNDARY, and the case that defines it

The line between `calculated` and `predicted` is NOT whether the formula
contains fitted coefficients.  It is:

> **If the inputs were perfect, would this result necessarily be exact?**

* yes → `calculated`
* no → `predicted`

**The exhibit is `K_f`**, the cryoscopic constant, derived as
`R·Tb²·M/ΔHvap`.  That arithmetic is exact and contains not one regressed
coefficient — so a rule phrased as *"exact transformation of the inputs"* would
file it `calculated`.  **That would be wrong.**  The formula embodies the ideal
dilute colligative model; with perfect Tb, M and ΔHvap the answer is still only
as right as that model.  It is `predicted`.

This is not hypothetical: when `K_f` was promoted from reference-only to
derived (2026-08-07) it gave **1.8603 against a declared 1.853** — two
independent primaries 0.39 % apart, recorded as a finding.

`K_f` stays in this record permanently, so nobody again confuses **an exact
formula** with **an exact physical model**.

Worked examples:

| value | operation | origin |
|---|---|---|
| `MW` | Σ nᵢ·Aᵢ — a definition | `calculated` |
| `dH_rxn` | Σ νᵢ·hᵢ — Hess's law, an identity | `calculated` |
| `K_f` | exact arithmetic, ideal-dilute MODEL | **`predicted`** |
| `omega` | Lee-Kesler — an empirical fit | `predicted` |
| `Tc` | Joback — group contribution | `predicted` |

### 3.3 `from` — the dependency graph

A value produced from other values names them:

```
omega  0.7887;
origin        predicted;
method        lee-kesler;
methodVersion "...";
from          ( Tb Tc Pc );
reviewStatus  unreviewed;
```

`origin` describes the **local operation only** — deliberately.  Lee-Kesler
applied to measured inputs and Lee-Kesler applied to Joback inputs are the same
local operation, so they carry the same `origin`, and the whole difference in
trustworthiness comes from `from`.  Re-encoding the inputs' status into
`origin` would give one fact two homes, which is the defect this record exists
to remove.

A rule falls out, and it is machine-checkable:

> **A value can never be more trustworthy than what it depends on.**

A record marking ω as resting on measured inputs while `Tc` is Joback is
refusable.

### 3.4 Confidence is COMPUTED, never stored

No `confidence` / `lowConfidence` / `tier` field on a descendant.  That would be
a stored derivative of the `from` graph — the arity sin, with every way to
drift silently.  The graph is walked instead.

**And the graph shows something a label cannot.**  The bootstrap ladder's real
shape:

```
Psat        <- Ambrose-Walton
 |- Tc      <- Joback
 |- Pc      <- Joback
 `- omega   <- Lee-Kesler
              |- Tb  <- Joback
              |- Tc  <- Joback
              `- Pc  <- Joback
```

Four inputs, **one root**.  The errors are not independent — independent errors
partly cancel, correlated ones do not.  So the honest statement is not
*"Psat: estimated"*, nor even *"Psat depends on four estimates"*.  It is
**"Psat depends on one fragmentation"**.

This is the pedagogical payload: *a decision taken at one scale crosses
properties, models and units and can survive all the way to the process
answer.*  A generic "estimated" tag hides exactly that.

---

## 4. What this makes ASKABLE (and what is NOT authorised here)

The `from` graph turns a vague question into a specific one: instead of *"can I
trust this column?"*, **"how does the answer move when the fragmentation
moves?"** — and that is ONE perturbation, not four, precisely because the four
are correlated.  Choupo already has the outer drivers to run it.

**No uncertainty-quantification feature is authorised by this record.**  What
is claimed is narrower and worth stating on its own: the semantics makes the
question formulable **without inventing independences that do not exist**.
Perturbing Tc, Pc, Tb and ω as four independent errors would be arithmetic
built on a falsehood, and before `from` there was nothing in the record that
could have told anyone so.

---

## 5. Migration scope — measured

The scale fear was checked twice, and both times it dissolved:

* the **170 371** `origin=predictive` marks are almost entirely in
  `data/groupEstimative/`, in the derived-number half that the lake reform
  deletes anyway.  **The lake reform IS the vocabulary migration.**
* the curated catalogue uses `origin=` **7 times**; the scalar `provenance`
  shorthand appears **22 times**.

**CORRECTION, 2026-08-12.**  "On the order of thirty" was wrong, and the way it
was wrong matters more than the number.

The census above counted the COMMENT form (`origin=predictive`) and the SCALAR
shorthand (`provenance measured;`).  It never counted the **block form** —
`origin <word>;` inside a `provenance {}` — which is the very form §2.2 praised
as *"already doing this right"*.  Praising a form and never reading its values
is how a census misses the largest population it was written to find.

Measured properly, `data/standards/` carries **73 block-form occurrences across
72 files**, in **eight distinct words**:

| word | uses | where it belongs |
|---|---|---|
| `estimated` | 40 | → `predicted` |
| `assumed` | 16 | **stays** — a fifth origin (§3.1) |
| `literature` | 7 | → `provenance`, not an origin |
| `measured` | 4 | already right |
| `standard` | 3 | → `provenance`, not an origin |
| `regressed` | 1 | → `fitted` |
| `definition` | 1 | → `calculated` |
| `asserted` | 1 | still open (§6) |

So the curated migration is ~95 values across ~72 files, not thirty — and one
of the eight forced an amendment to the scheme itself rather than a rename.

The conclusion nonetheless SURVIVES the correction, and that is worth saying
plainly: there is still no renaming campaign, the lake's 170 thousand still go
with the lake reform, and ~95 values across 72 files is a bounded, mechanical
migration.  What changed is that the scheme was incomplete, and it was caught
by counting BEFORE the first generated file — which is the only reason this
record exists at all.

### 5.1 SECOND CORRECTION, 2026-09-03 — the same miss, one nesting level out

**The paragraph above is wrong, and it is wrong the way §5 says a census goes
wrong.**  It reads:

> Praising a form and never reading its values is how a census misses the
> largest population it was written to find.

That is exactly what happened again.  The corrected census counted `origin` as
a DIRECT CHILD of a `provenance {}` block.  It did not count the PER-VALUE
blocks nested one level deeper —

    provenance
    {
        MW { origin literature; ... }
        Tc { origin literature; ... }
        Pc { origin literature; ... }
    }

— which is the form `src/propertyOps/EstimateComponent.cpp` writes for every
value it derives, and the form the Explorer's component inspector was taught to
read on 2026-09-03.  Recounted at both depths:

**census: 2522 direct + 7688 per-value = 10210 across 44849 files**

(the files grew on 2027-01-01, when the predicted compounds joined `data/standards/components/`: their entries state `origin` and, apart from it, `confidence`, and are held by `check_predicted_catalogue`;)

(recounted 2026-12-26, C1073: the closed Pitzer set `parameters/Pitzer/UsgsPitzer2025/`, 91 records (its pairs, theta, psi and set.dat), each stating `origin fitted` once in its provenance block, the USGS pitzer.dat values: +91 direct, +0 per-value, +91 files; and, before it,

(recounted 2026-12-25, the prediction ruler `conventions/PredictionRuler-v1.dat` declares `origin assumed` as a direct child (+1 direct, +1 file); and, before it,

(recounted 2026-12-25, the predicted tier: the predicted-pairs table `parameters/UNIQUAC-predicted.dat` declares `origin predicted` as a direct child (+1 direct, +1 file), and sixty-nine component records gain a per-value `uniquac` entry, `origin predicted`, for r and q derived from structure (+69 per-value; four of them had no `provenance {}` block: +4 files); and, before it,

(recounted 2026-12-22, C536: the liquid heat capacities of six records (benzene, ethanol, methylAcetate, nButanol, nHexane, toluene) each state `origin literature` (Zábranský): +0 direct, +6 per-value, +1 file; and, before it,

(recounted 2026-11-19, the NASA species-table home `standards/thermoTables/NASA-TP-2002-211556/`: 858 records, one per species, each carrying three per-value entries (the coefficients, H and S at 298.15 K, all `literature` from NASA/TP-2002-211556, public domain): +0 direct, +2574 per-value, +858 files; and, before it,

(recounted 2026-11-14, DEV.md 4c C398 slice (e): two packing records (`assets/SulzerBX.dat`, `assets/MontzB1-250.dat`) carry a `provenance {}` block whose entries are not origin words the census counts: +0 direct, +0 per-value, +2 files; and, before it,

(recounted 2026-11-14, DEV.md 4c C398 slice (b), review row SL-09: the 74 per-property provenance entries a curation tool had filed inside a record's `cosmo {}` (73) or `pcsaft {}` (1) block -- where neither the provenance reader nor this census looked -- are moved into those 55 records' own `provenance {}` blocks: +74 per-value, no new file, no direct entry.  The per-law provenance the slice introduces lives only in a tutorial's case-local record, outside this census's domain; and, before it,

(recounted 2026-11-13, DEV.md 4c C378 density pilot: one new solution-law record (`parameters/solution/NaOH-water.dat`, the Olsson 1997 density law) declares `origin literature` as a direct child: +1 direct, +1 file; and, before it,

(recounted 2026-11-13, review finding ES-01: six chemistry records (`H2Maln`, `HMaln`, `Maln`, `H2Glut`, `HGlut`, `Glut` -formation) gain a per-value `estimated` entry for `dH`, the word of the least certain formation enthalpy their reaction enthalpy is the difference of (written by `bin/curate/species_c373.py`): +6 per-value, +6 files; and, before it,

(recounted 2026-11-13, DEV.md 4c C198: twenty-six boron records (eight binary pairs re-sourced and eighteen mixing terms new, Felmy & Weare 1986) each declare `origin literature` as a direct child: +26 direct, +26 files; four chemistry records (the polyborates and the Ca and Mg borate pairs) gain a per-value `derived` entry for `logK25`: +4 per-value, +4 files; and, before it,

(recounted 2026-11-12, DEV.md 4c C376: fourteen aqueous-species records gain a `provenance {}` block of per-value `estimated` entries for the entropies, and for the diprotic anions' enthalpies, that Shock 1995 marks as estimated (`species/HPropn`, `HBut`, `H2Maln`, `HGlyc`, `HLac` and their ions): +18 per-value blocks across 14 files, no direct entry.)

(recounted 2026-11-01: sixteen catalogue records re-sourced from NASA/TP-2002-211556, DEV.md 4c C170 item 4, each adds three per-value `literature` blocks and gains a `provenance {}` it lacked: +48 per-value, +16 files; and, before it,
2026-10-31: the six functional membrane classes of DEV.md 4c C189
slice 3 each add one `origin assumed;` A_w and one file) against the "~95 values across 72 files" above.  Two of the four numbers the
first correction got right stayed right (`assumed` 16, `standard` 3); the
population it was written to find was one level further in.

**THE LARGEST WORD IS THE ONE THE CONTRACT SAYS IS NOT AN ORIGIN.**
`literature` accounts for 1784 of the 2208, and §3.1 rules it off this axis
entirely — it answers *where the value came from*, which is `provenance`'s
question.  So the biggest population is not a rename but a restructuring, on
records that are ChemSep imports carrying their own licence notes.  "Bounded
and mechanical" does not describe it.

**AND THE FIVE WORDS AND THE ENGINE DISAGREE.**  §3.1 offers `predicted` for
what the tree spells `predictive` (356) *and* `estimated` (54).  `core/Origin.H`
holds those as two enum values, and `CLAUDE.md` records the separation as
deliberate — forum #67, "a distinct class; collapsing it into `estimated`
contradicted the resolution-priority ladder".  Collapsing them is therefore a
SCIENTIFIC CLASSIFICATION decision, not a spelling one, and it is **reserved**.

**What is done instead of the migration.**  `bin/curate/check_origin_census.py`
recounts at every depth on every run and requires the line above to equal what
it finds.  The size of this migration is this record's central claim; it has
been wrong twice, each time by counting at one depth, so it is now a DERIVED
number with a gate behind it.  A doc is not exempt from arity — this record
said so about other people's numbers before it was true of its own.

**THE FIFTH WORD WAS ALREADY BEING MINTED.**  `src/propertyOps/EstimateComponent.cpp`
writes `origin estimated;` into every component it generates, at three sites.
That is a generator producing new files in a vocabulary the scheme did not
contain, which is precisely the failure this record was written to prevent —
and it was one commit away from being multiplied by every bootstrapped
component.

---

## 6. What is deliberately NOT settled

* **Whether a rolled-up confidence is ever SHOWN** (as opposed to stored — that
  is refused above).  Walking the graph to a single displayed verdict is a
  presentation decision nobody has taken.
* **Where `from` is enforced.**  Whether an unmarked derived value is refused,
  announced, or silently allowed during a transition period is an
  implementation ruling, not a semantic one.
* **UQ**, per §4.
* **Whether `asserted` survives** as an origin.  It appears twice and neither
  use was examined; it may be `measured` with no citation, which is a different
  and worse thing that the honesty doctrine already has a name for.

---

## 7. Sequencing this unblocks

1. this contract (here)
2. `RowlinsonBondi` — the one missing rung of the predictive ladder; without a
   liquid Cp route no bootstrapped component is usable at all
3. `choupo-bootstrap-component` — lake structure + groups → a reviewable `.dat`
   in the case, every value marked on the five axes, and the engine's refusal
   naming this command (the estimation stays at CURATION time; the runtime
   resolver remains rejected)
4. isopropanol as the first witness — closing the case that blocked the
   2026-08-11 agent test
