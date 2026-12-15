# packedAbsorber94_refusal_davies_ionic_strength -- the speciated film refuses a liquid beyond the activity model's domain

The wash water of `packedAbsorber04_NH3_water_speciated` is replaced by 1.1 mol/kg hydrochloric acid
(HCl, a declared component of the package, not a volatile).  The first cell's bulk liquid then has an ionic
strength of about 0.93 mol/kg, beyond the Davies trust range (about 0.5 mol/kg, the activity model's own
declared domain).  The free-species activity the film needs would be an extrapolation, so the unit refuses.

## Key result

The run exits 2 and prints a sentence containing "`interface speciatedBulk;` refused at cell" and
"lies beyond the activity model's declared domain", with the cell and the ionic strength.  No number is produced.

## What it shows

The check I < 0.5 is made in EVERY cell, on the solver's own `activityBeyondDomain` flag (the model's declared
domain, never a number typed in the unit); a concentrated case is directed to `ionic pitzerHMW`.
