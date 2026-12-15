# packedAbsorber92_refusal_packing_constants_missing -- the packed absorber refuses missing packing constants

The packing dictionary gives specificArea and voidFraction but not the Billet-Schultes constants. The unit refuses rather than default them.  Everything else is `packedAbsorber01_CO2_N2_water_isothermal`.

## Key result

The run exits 2 and prints a sentence containing: "BilletSchultes".  No number is produced.

## What it shows

The unit's bounds are enforced by name, not by a silent default: it is isothermal,
dilute, without reaction, and takes the solvent's properties for the liquid; outside
that it says so.
