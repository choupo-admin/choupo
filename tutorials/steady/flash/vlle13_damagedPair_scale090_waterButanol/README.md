# vlle13_damagedPair_scale090_waterButanol -- the decanter of vlle01 with its UNIQUAC pair damaged on purpose (scale 0.9)

**This record is DAMAGED on purpose.** `constant/parameters/UNIQUAC/nButanol-water.dat` is the cited pair of `vlle01_waterButanol` (Winkelman, Kraai and Heeres, Fluid Phase Equilibria 284 (2009) 71-79, Table 2) with all six coefficients (`a_ij b_ij c_ij a_ji b_ji c_ji`) multiplied by **0.9**. It is a synthetic teaching record: the origin word `synthetic`, with a `method` line saying how it was scaled, and `curation "case-local only; NOT catalogue data"`. It never goes under `data/standards/`. What the cited pair gives is `vlle01_waterButanol`, run on the same feed at the same T and P.

## Run it

`runCase tutorials/steady/flash/vlle13_damagedPair_scale090_waterButanol`; fast. The feed, the temperature (320 K), the pressure (1.013 bar), the flash and the topology are those of `vlle01_waterButanol`; the one change is the scale of the pair.

## What the run gives

The feed splits in two liquids. The fraction of the feed that lands in the butanol-rich phase is **0.4615**<!--golden: kpi decanter01 betaFraction--> (the undamaged pair, `vlle01_waterButanol`: **0.4123**<!--golden: @steady/flash/vlle01_waterButanol kpi decanter01 betaFraction-->), the butanol-rich stream carries **46.15**<!--golden: kpi decanter01 F_beta *3600--> kmol/h and the water-rich stream **53.85**<!--golden: kpi decanter01 F_alpha *3600--> kmol/h, out of **100.00**<!--golden: kpi decanter01 F_in *3600--> kmol/h fed (mass, element and energy closures are gated like every shipped case).

The stability test of the run prints `tm_min = -2.4618e-02` (the run log, not a golden row; scale 1.0 prints -4.0006e-02). The more negative, the stronger the push to split; as the pair is weakened the minimum approaches zero and the two liquids approach each other in composition. The butanol-rich fraction of the feed rises with the weakening (the lever rule: the butanol-rich phase gets poorer in butanol, so more of it is needed to carry the same butanol).

## Hypotheses

* The pair is scaled coefficient by coefficient; the temperature dependence A(T) = a + bT + cT^2 and the structural r, q of the catalogue are unchanged.
* Isothermal two-liquid flash by direct Gibbs minimisation (the phase set LL), as in `vlle01_waterButanol`.
* A damaged record says how a result moves with a parameter; it says nothing about water and butanol.

## Siblings

The scales 0.9, 0.8, 0.7 and 0.5 are `vlle13` to `vlle16`; the cited pair (scale 1) is `vlle01_waterButanol`.
