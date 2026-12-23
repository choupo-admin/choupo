# batch27_semibatch_dosing — dose the reactant and the runaway shrinks

The reaction is that of `batch26_cooling_failure`, with the same amounts at the same 330 K. Here A
and the solvent are in the reactor and B is added in 16 equal portions, one every 900 s. The jacket
fails one second after the last portion. How hot does the reactor get?

**338.8 K**<!--golden: kpi reactor T_final-->, a rise of 9 K. The full batch climbs to 375 K<!--golden: @batch/reactor/batch26_cooling_failure kpi reactor T_final--> after its failure at 600 s, and to 404 K
if it fails at the start.

## What to look at

* **The inventory is limited, not the heat.** The total heat of reaction is the same 300 kJ. Dosing
  leaves only a small amount of B unreacted at any moment (column `reactor.n_reactantB` of
  `trajectory.csv`, a saw-tooth).
* **Dosing must be slower than reaction.** Between two portions 53 % of the B present reacts, so the
  saw-tooth settles below two portions.
* **The feed must stop with the cooling.** The recipe moves what is left in the dosing tank out of
  reach at the instant of the failure: an interlock.

## The number to check

The B present just after the last portion is the sum of what survives from all the portions, each
multiplied by r = exp(−8.32×10^-4 × 900) = 0.473 per interval:

    B      = (5/16) / (1 − 0.473)  = 0.593 mol
    rise   = 0.593 × 60000 / 4050  = 8.8 K
    T      = 330 + 8.8             = 338.8 K

The run prints 338.76 K<!--golden: kpi reactor T_final-->.

## What to try

With both failure events moved to 3601 s (after the fifth portion) the reactor reaches 339.7 K: the
heat of nearly the same accumulation goes into a smaller mass. With the events at 1801 s and the
tank emptied into the reactor (`to reactor` in place of `to heldFeed`), the interlock has failed and
the temperature reaches 398.0 K, almost the batch again.

Before it, `batch26_cooling_failure`; after it, `batch28_dosing_vessel_limit` (a dosing vessel that
holds only a quarter of B). Read by the EduTools chapter "Process safety: inherent safety and layers
of protection". Substances and data are invented for teaching.
