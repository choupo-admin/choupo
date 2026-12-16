# packedAbsorber97_refusal_ka_and_rate -- one transformation has one law

The catalytic bed of `packedAbsorber07_catalytic` with an `equilibrium { Ka 1.0; }` block written beside its `kinetics`.

## Key result

The run exits 2 and prints "the reaction declares BOTH `kinetics` (a rate) and `equilibrium` (K_a): one transformation
has one law.  Keep the rate or the equilibrium, not both (one locus and one law per reaction record)."  No number is
produced.

## What it shows

A rate and a K_a for the same reaction are two statements of the same transformation, and the engine does not choose
between them silently.  The case must keep one (Theory Guide `sec:packedAbsorberReaction`).
