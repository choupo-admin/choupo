# packedAbsorber90_refusal_concentrated_liquid -- the packed absorber refuses a concentrated liquid

The liquid inlet is a 15 mol % CO2 solution held liquid by a phase pin. The unit assumes a dilute liquid (solute below 0.10 mole fraction) and refuses.  Everything else is `packedAbsorber01_CO2_N2_water_isothermal`.

## Key result

The run exits 2 and prints a sentence containing: "concentrated liquid: the solute CO2 reaches the liquid mole fraction".  No number is produced.

## What it shows

The unit's bounds are enforced by name, not by a silent default: it is isothermal,
dilute, without reaction, and takes the solvent's properties for the liquid; outside
that it says so.
