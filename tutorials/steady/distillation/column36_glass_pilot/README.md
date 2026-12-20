# column36_glass_pilot -- the pilot glass sieve-plate column (C672 G2)

`column35_glass_column` scaled to the size of a teaching-laboratory pilot
column: 1.2346 kmol/h of an equimolar benzene / toluene feed (liquid, 364.2 K,
1 atm), 10 stages (the tenth is the spherical reboiler, so 9 sieve plates),
feed on stage 5, R = 2, D = 0.6173 kmol/h, full MESH, rated at a DECLARED 0.18 m
bore, 0.30 m plate spacing, 25 mm weir, 5 mm holes.  It is the case behind the
3D glass column (design `docs/design/c672-glass-column-3d.md`, section 1).
Theory Guide: `sec:column-as-a-system`.

Run: `choupoSolve tutorials/steady/distillation/column36_glass_pilot`.

## Numbers the run prints (base point)

| quantity | value | where it is shown |
|---|---|---|
| D = B | 0.6173 kmol/h | stream table, KPIs, Products block |
| x_D(benzene) = x_B(toluene) | 0.93977 | profile, Products, KPIs |
| T_top (vapour leaving stage 1) / T_bottom | 356.22 K / 381.01 K | profile, KPIs |
| distillate and reflux (condensate) T | 354.48 K | stream table, `columnParts` |
| Q_condenser / Q_reboiler | -16.438 kW / 16.659 kW | KPIs |
| boil-up | 1.7163 kmol/h | KPIs, `columnParts` boilup stream |
| flood approach | 59.1 to 66.9 % (worst on stage 9) | rating table |
| weir crest | 2.9 to 4.8 mm | rating table |
| downcomer backup | 85.8 to 91.7 mm of 162.5 mm | rating table |
| vapour velocity | 0.66 to 0.67 m/s | rating table |
| weeping / flooded trays | none / none | rating table |

Closures printed by the run: global mass closure 100.000 %; worst element
closure off by 0.0000 %; global energy residual 0.0000 kW (0.000 %); the
reboiler duty verified by its own envelope on the solver's stage traffic, gap
-1.4e-13 kW against a tolerance of 1.0e-05 kW.

Note: the Products block of the log prints the distillate at 356.22 K (the
vapour leaving stage 1, its dew point), the stream table prints 354.48 K (the
condensate, subcooled by the reflux temperature of the full MESH).  Both are
the engine's; they are two different streams of the condenser.

## Control ranges (measured 2026-12-12)

See the header of `system/flowsheetDict`: reflux 1.0 to 5 (all trays weep at
R <= 1.5; flood approach crosses 1 between R = 3 and 4), feed stage 2 to 9,
stages 6 to 20 with the feed on N/2.  Each state exits 0.

## Limits

A weir crest of 3 to 5 mm is small for an even liquid distribution on a real
plate; the engine's correlation has no lower bound for it.  The rating runs
after the solution and is not fed back; the plates are the engine's equilibrium
stages.
