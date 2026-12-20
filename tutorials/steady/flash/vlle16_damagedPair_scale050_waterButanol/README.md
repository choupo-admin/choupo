# vlle16_damagedPair_scale050_waterButanol -- the decanter of vlle01 with its UNIQUAC pair damaged on purpose (scale 0.5)

**This record is DAMAGED on purpose.** `constant/parameters/UNIQUAC/nButanol-water.dat` is the cited pair of `vlle01_waterButanol` (Winkelman, Kraai and Heeres, Fluid Phase Equilibria 284 (2009) 71-79, Table 2) with all six coefficients (`a_ij b_ij c_ij a_ji b_ji c_ji`) multiplied by **0.5**. It is a synthetic teaching record: the origin word `synthetic`, with a `method` line saying how it was scaled, and `curation "case-local only; NOT catalogue data"`. It never goes under `data/standards/`. What the cited pair gives is `vlle01_waterButanol`, run on the same feed at the same T and P.

## Run it

`runCase tutorials/steady/flash/vlle16_damagedPair_scale050_waterButanol`; fast. The feed, the temperature (320 K), the pressure (1.013 bar), the flash and the topology are those of `vlle01_waterButanol`; the one change is the scale of the pair.

## What the run gives

The feed does NOT split: the run prints `tm_min = 1.4055e-12` (the run log, not a golden row; scale 1.0 prints -4.0006e-02), `unstable = no`, and proves the liquid stable. The whole feed leaves in ONE liquid: the water-rich slot carries **100.00**<!--golden: stream waterRich F *3600--> kmol/h of the **100.00**<!--golden: stream feed F *3600--> kmol/h fed, the butanol-rich slot **0.00**<!--golden: stream butanolRich F *3600--> kmol/h, and the split fraction is **0.0**<!--golden: kpi decanter01 betaFraction-->.

Read the stream names for what they are here: the slot called `waterRich` holds the single liquid, the 80/20 mixture, not a water-rich phase (a report line of the run that describes it by the weight fraction of butanol is describing that one liquid). The exhibit: a pair too weak to carry a miscibility gap gives a decanter with nothing to separate; nothing in the run is an error: the closure holds, the exit code is 0, and the stability certificate says so.

## Hypotheses

* The pair is scaled coefficient by coefficient; the temperature dependence A(T) = a + bT + cT^2 and the structural r, q of the catalogue are unchanged.
* Isothermal two-liquid flash by direct Gibbs minimisation (the phase set LL), as in `vlle01_waterButanol`.
* A damaged record says how a result moves with a parameter; it says nothing about water and butanol.

## Siblings

The scales 0.9, 0.8, 0.7 and 0.5 are `vlle13` to `vlle16`; the cited pair (scale 1) is `vlle01_waterButanol`.
