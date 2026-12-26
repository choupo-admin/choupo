# The predicted tier: values a published model predicts, below every record

**Status: BUILT 2026-12-25 for its first member (UNIQUAC pairs); the later
members are ordered, not built.**  Code: `src/thermo/PredictedTier.H` (the
tier's one voice), `src/thermo/PredictedPairs.H` (the first member's lookup),
`src/thermo/activityCoefficient/UNIQUAC.cpp` (where the lookup sits).  Theory
Guide `sec:uniquacPredictedPairs`; witness
`tutorials/props/compare/predictedPair01_ethylAcetate_water`.

## The decision

Vítor, 2026-12-25: extend the standard catalogue with synthetic data from
published models, saying openly where they come from.  One mechanism, by
John Gall's rule: a predicted value is the LOWEST tier of its lookup.  It is
read only when no measured or fitted record exists at any level, so a record
of those kinds, when one arrives, wins by construction, and no case that
already runs on a record can move.

The first member is ONE file, `data/standards/parameters/
UNIQUAC-predicted.dat`: UNIQUAC pairs converted from the original UNIFAC
(the engine's own `UNIFAC.cpp` with the catalogue's group parameters,
Hansen et al. 1991), grouped by family, each family carrying its error
figures.  Not one record per pair: 73 258 files would drown the curated
records they sit beside.  The file name names the model, not the source:
the table's `provenance {}` block names the method, and `verdicts {}` and
`caveat` carry the sentences a run prints, so another source is a data
change.

**A table from HANNA is held back** (licence audit, 2026-12-26).  A first
table converted the excess Gibbs energy of HANNA (Hoffmann et al., Nature
Communications 17 (2026) 3485; code and weights MIT).  Two points are not
cleared in writing: the language model embedded in HANNA states no licence,
so nothing is granted for it; and predictions for pairs that were in HANNA's
training data may carry a database-right exposure.  The owner keeps the
project on the safe side: that table is not in the public tree or its
history, and comes back as a pure data change of this one file if both
points are cleared.

## How a case gets a pair: the three homes and the switch

The tutorial `tutorials/props/compare/predictedPair01_ethylAcetate_water`
declares only the model:

```
equilibrium
{
    formulation gammaGamma;
    liquid       { activityModel { model UNIQUAC; } }
    ...
}
```

and the run takes the FIRST home that holds the pair; the resolved view says
which (`[properties] pair <a>-<b>: <home> (<file>)`):

1. **Declared in the case.**  Inline, typed in the activityModel block
   (`binaryParameters { ethylAcetate-water { i ethylAcetate; j water; a_ij ...; } }`,
   announced `[unreviewed]`), or a record file in the case's own folder,
   `constant/parameters/UNIQUAC/ethylAcetate-water.dat`, found by name:
   `pair ethylAcetate-water: caseLocal (.../constant/parameters/UNIQUAC/ethylAcetate-water.dat)`.
2. **The catalogue's fitted record**, one file per pair,
   `data/standards/parameters/UNIQUAC/<a>-<b>.dat`: `pair <a>-<b>: standard (...)`.
   (Ethyl acetate + water has none today.)
3. **The predicted table**, one file for all predicted pairs:
   `pair ethylAcetate-water: predicted (data/standards/parameters/UNIQUAC-predicted.dat)`,
   with the `[predicted]` block before it:

   ```
   [predicted] UNIQUAC pair ethylAcetate-water: NO measured or fitted record exists, so this is a PREDICTION, read from data/standards/parameters/UNIQUAC-predicted.dat.
       in tests: for this family the prediction beat the ideal solution and group contribution (UNIFAC).
       typical error (family esterCarbonate-water): bubble pressure 6 % (90th percentile 20.29 %), ...
       window: 280-428.15 K (a use outside it is announced).
   ```

**The switch.**  `activityModel { model UNIQUAC; predictedPairs refuse; }`
skips home 3; a pair no record holds is then refused (`UNIQUAC: the case
declares UNIQUAC, but 1 binary pair(s) have no parameters ...`) unless the
case authorises it as ideal by name, `approximations { idealBinaryPair {
pairs ( ethylAcetate-water ); reason "..."; } }`, which also wins over the
table when the switch is not set.  Every pair each model can serve, with its
home, is listed in `generated/pairs/<MODEL>.md` (`bin/curate/gen_pair_list.py`).

## The ruler: everything enters, the error decides the warning

Vítor, 2026-12-25 (confirmed in its common-sense form): everything enters
the tier, each group carries its error, and the engine judges it on ONE
ruler, `data/standards/conventions/PredictionRuler-v1.dat`: temperature
2 K; composition, per component, 15 % relative or 0.005 absolute in mass
fraction, whichever is larger; salts in water 5 % in the osmotic coefficient
and 15 % in solubility; heats 10 % with a floor of 100 J/mol; liquid density
3 %.  Judged on typical error: the mean within the ruler and nine points in
ten within twice it.  Levels: green (within) prints nothing beyond
"prediction"; yellow (up to twice) a WARNING; red (above twice) a STRONG
WARNING naming the case-local record to tune; not verified (no figure) a
WARNING.  The record also states that a model is never asked for more than
the laboratories agree among themselves, that use outside the validated
window is a warning whatever the error inside, and that the reference
fluids of utilities and cycles are outside it.  The UNIFAC pair table
states no figure in the ruler's units yet (the private scoreboard scored
temperatures and mass fractions only for the held-back HANNA pairs), so every
pair it serves is `not verified`, a WARNING, until UNIFAC's own figures are
scored.  The one
exception to "everything": a pair whose stored form gets the number of
liquid phases wrong stays out, because no error figure warns of a split
that is not there.

## What every member does (the contract)

* Its table carries a `provenance {}` block on the five axes
  (`provenance-semantics-five-axes.md`): `origin predicted`, `method`,
  `methodVersion`, `source`, `doi`, `licence`, `reviewStatus`.
* Its error figures are `<quantity>Error { median; p90; unit; systems;
  basis; graded; }` blocks, and its validity is a window.
* Its group may carry figures in the ruler's quantities (`<quantity>Error
  { mean; p90; unit; systems; }`); `announce()` judges them on the ruler
  (`judgeAgainstRuler`, one line per quantity it maps) and prints the level.
* A run that reads it calls `predictedtier::announce()`: the `[predicted]`
  block (subject, method, source, typical error, window, "a measured or
  fitted record, when one arrives, wins", how to refuse) and the same
  sentence as a provenance warning on the result; the audit row carries
  `origin predicted` and the window, which the span guard reads.
* A case can refuse the member, and an authorisation the case writes BY NAME
  for the same subject (for pairs, `approximations { idealBinaryPair }`)
  wins over the table: the case's own choice stands.

## Limitations, accepted

* **A strictly sealed case never reads the table.**  The table is read
  through `records::resolveRecord`, which answers nothing from the catalogue
  for a sealed case.  The table is NOT copied into a case by
  `bin/choupo-import` (9 MB for one or two rows); a sealed case that needs a
  predicted pair writes that pair as its own record in
  `constant/parameters/UNIQUAC/`, with the provenance the `[predicted]`
  block printed, and it is then a case record like any other.
* The error figures are optimistic (the model was very probably trained on
  the data that graded it) and the header and every run say so.
* The table holds every pair with a common liquid range except those whose
  stored form gets the number of liquid phases wrong (Vítor, 2026-12-25:
  "why is the table not everything?").  Pairs whose family did no better than
  UNIFAC or an ideal mixture in tests are IN it, in a block that says so,
  and a run prints that verdict; NRTL and Wilson have no predicted table.

## What a second member needs, and what to generalise then

A predicted pure-component record built from structure, or a model evaluated
inside the engine, joins by producing the provenance block, the error blocks
and a window, and calling `announce()`.  Generalise when it arrives, not
before: the table registry (`predictedpairs::tableSub`) becomes data rather
than code; the record ledger and the seal tool learn a `predicted` kind; a
component member's values feed the `from` graph of the five-axes contract,
so a value computed from predicted inputs shows it.
