# totalReflux03_glass_pilot -- the pilot glass column at total reflux

The column of `column36_glass_pilot` (nine sieve plates, 0.18 m bore, and the
flask) with the distillate valve shut: benzene and toluene boil in the flask,
every mole of vapour returns as reflux, nothing enters and nothing leaves.  It
is the laboratory experiment that measures the efficiency of the plates, and
the total-reflux mode of the 3D glass column in the web app.  Theory Guide:
`sec:total-reflux`.

Run: `choupoSolve tutorials/steady/distillation/totalReflux03_glass_pilot`.

## How to read it

1. The compositions of the liquids leaving the top and the bottom plate are
   `x_topTray_LK` and `x_bottomTray_LK`; the mean relative volatility between
   them is `alpha_mean`.
2. Fenske's equation gives `theoreticalStages_trays`, the equilibrium stages
   that would climb from one to the other.
3. Eight plates stand between the two samples of a nine-plate column; the
   ratio is `overallTrayEfficiency`.

Raise `boilupRate` and run again: the efficiency falls, steeply when the
plates come near flood.  The ranges that run are in the header of
`system/flowsheetDict`.

## Limits

The plate efficiency is computed (AIChE method, entrainment included), not
measured; the method was made for industrial plates.  Weeping is flagged by
the rating and is not in the efficiency.  With no stream crossing the
boundary the first law closes by construction (condenser duty = reboiler
duty), which the run says.
