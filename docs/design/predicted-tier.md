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
UNIQUAC-predicted-HANNA.dat`: UNIQUAC pairs converted from HANNA's excess
Gibbs energy (Hoffmann et al., Nature Communications 17 (2026) 3485), grouped
by family, each family carrying its published error figures.  Not one record
per pair: eighty thousand files would drown the curated records they sit
beside.

## What every member does (the contract)

* Its table carries a `provenance {}` block on the five axes
  (`provenance-semantics-five-axes.md`): `origin predicted`, `method`,
  `methodVersion`, `source`, `doi`, `licence`, `reviewStatus`.
* Its error figures are `<quantity>Error { median; p90; unit; systems;
  basis; graded; }` blocks, and its validity is a window.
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
* The table holds only families where the stored form beat the ideal
  solution and UNIFAC; NRTL and Wilson have no predicted table.

## What a second member needs, and what to generalise then

A predicted pure-component record built from structure, or a model evaluated
inside the engine, joins by producing the provenance block, the error blocks
and a window, and calling `announce()`.  Generalise when it arrives, not
before: the table registry (`predictedpairs::tableSub`) becomes data rather
than code; the record ledger and the seal tool learn a `predicted` kind; a
component member's values feed the `from` graph of the five-axes contract,
so a value computed from predicted inputs shows it.
