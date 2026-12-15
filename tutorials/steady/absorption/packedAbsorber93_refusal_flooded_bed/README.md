# packedAbsorber93_refusal_flooded_bed -- the packed absorber refuses a flooded bed

The bed diameter is 0.12 m instead of 0.6 m, so the gas velocity floods the packing. The unit refuses; a flooded bed has no pressure drop to report.  Everything else is `packedAbsorber01_CO2_N2_water_isothermal`.

## Key result

The run exits 2 and prints a sentence containing: "the packed bed FLOODS".  No number is produced.

## What it shows

The unit's bounds are enforced by name, not by a silent default: it is isothermal,
dilute, without reaction, and takes the solvent's properties for the liquid; outside
that it says so.
