# packedAbsorber96_refusal_two_loci -- a reaction record has ONE locus

The catalytic bed of `packedAbsorber07_catalytic` with `locus ( bulk catalyst );` instead of `locus catalyst;`.

## Key result

The run exits 2 and prints "a reaction record has ONE `locus`: `liquid` (a homogeneous law, resolved as film and
bulk), `bulk` (the same with an inert film) or `catalyst` (a solid); a reaction acting in the liquid and on a solid is
two records, each with its own law, never an excess-over-bulk form."  No number is produced.

## What it shows

A reaction acts where its law says (the bulk liquid, a solid in the bed, or the film).  One record, one place, one
law: a reaction that acts in two places is written as two records.  A list of loci would hide a second bookkeeping
inside one row (Theory Guide `sec:packedAbsorberReaction`).
