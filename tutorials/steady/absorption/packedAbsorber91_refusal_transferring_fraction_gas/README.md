# packedAbsorber91_refusal_transferring_fraction_gas -- the packed absorber refuses a gas with a large transferring fraction

The gas carries 60 mol % CO2, above the 0.5 bound of the dilute-gas assumption (the gas drift 1/(1-y) is frozen per pass). The unit refuses.  Everything else is `packedAbsorber01_CO2_N2_water_isothermal`.

## Key result

The run exits 2 and prints a sentence containing: "of the gas inlet, above 0.5".  No number is produced.

## What it shows

The unit's bounds are enforced by name, not by a silent default: it is isothermal,
dilute, without reaction, and takes the solvent's properties for the liquid; outside
that it says so.
