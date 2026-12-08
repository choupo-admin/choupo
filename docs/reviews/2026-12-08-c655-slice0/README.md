# C655 slice 0 -- the cost of the liquid stability certificate on every shipped two-liquid flash (2026-12-08)

Measured on the EduTools branch (main eb10b27083 merged), native release build, `source etc/bashrc`.  Each case was copied to a
scratch directory and run twice: as shipped ("off"), and with `certifyLiquids yes;` added after its `phaseSet` word ("on").  Wall
time is the median of three whole-process runs, catalogue reading included.

The certificate is the one of C550 S2c: `printLiquidCertificates` in src/unitOperations/flash/IsothermalFlash.cpp, calling
`solver::certifyLiquidStability` with eps 1e-4 and a box budget of 200000.  The cases are every tutorial whose flowsheetDict sets
`phaseSet LL`, `VLLE` or `VLL`: 14 in all.  The lithium plant's settler sector was not run on its own.

| case | components | exit | wall off (s) | wall on (s) | verdict of the published liquids | boxes |
|---|---|---|---|---|---|---|
| extraction01_waterButanol | 2 | 0 | 0.135 | 0.115 | PROVEN STABLE (both liquids) | 103 |
| vlle06_benzene_water_ll_298 | 2 | 0 | 0.121 | 0.123 | PROVEN STABLE | 85 |
| vlle04_two_liquids_decanter | 2 | 0 | 0.032 | 0.032 | PROVEN STABLE | 181 |
| vlle01_waterButanol | 2 | 0 | 0.115 | 0.113 | NOT CERTIFIABLE: UNIQUAC has no interval enclosure of ln gamma | - |
| column31_heteroazeo_muller_marquardt | 3 | 0 | 0.871 | 0.863 | PROVEN STABLE (feed, one liquid, at the decanter state) | 2507 |
| vlle03_audit_artificial | 3 | 0 | 0.042 | 0.083 | PROVEN STABLE | 2791 |
| vlle05_produced_feed | 3 | 0 | 0.028 | 0.068 | PROVEN STABLE | 2791 |
| vlle07_ethanol_benzene_water_azeotrope | 3 | 0 | 0.196 | 0.235 | PROVEN STABLE | 5663 |
| vlle09_ll_organic_binodal_witness | 3 | 0 | 0.115 | 0.161 | PROVEN STABLE | 6295 |
| rcm01_water_ethanol_benzene | 3 | 0 | 0.567 | 0.620 | PROVEN STABLE | 6461 |
| vlle08_ll_local_minimum_witness | 3 | 0 | 0.129 | 0.127 | UNSTABLE at eps 1e-4: tm <= -1.0134e-4 at y = (0.515625, 0.093750, 0.390625) | 294 |
| extract01_ethanol_water_benzene | 3 | 0 | 0.285 | 0.297 | no certificate line: the extractor does not reach the flash unit's certified call | - |
| vlle10_ll_third_liquid_refusal | 3 | 2 | 0.021 | 0.021 | none: the run already refuses (the published liquids are TPD-unstable, tm -8.361e-3) | - |

## What it shows

1. **The cost is no obstacle up to three components.**  The worst case is 6461 boxes.  The added wall time is at most 0.05 s on
   whole runs of 0.03 to 0.9 s, and it is within the run-to-run noise on most cases.  No shipped case has four or more components
   in a two-liquid flash, so the limit for n >= 4 is NOT measured here.  The box budget (200000) bounds the time in every case and
   ends in UNDECIDED, never in a wrong verdict.
2. **The two liquids of a split give the same proof.**  Both published liquids needed the same number of boxes in every case.  At
   equilibrium both liquids share one tangent plane, so one certificate per split suffices.
3. **One model has no enclosure.**  UNIQUAC (vlle01) is not certifiable today.  NRTL is certifiable, and so is every other model used
   in these cases.
4. **The only UNSTABLE verdict is inside the engine's own marginal band.**  On vlle08 the certificate gives tm = -1.0134e-4.  Its
   threshold is eps = 1e-4, while the flash's own decision threshold is tmTol = -1e-3, with a marginal band from -1e-3 to -1e-8
   (src/solver/StabilityTest.H:162-168, 193).  The flash already announces this third liquid as marginal.  The certificate and the
   flash judge on different thresholds, and the default must use ONE band.
5. **Units that call the flash inside their own iteration are not reached.**  The extractor (extract01) never reaches the call;
   columns and other inner calls do not either.  The certificate today sits only at the flash UNIT's published answer.
