# column30_fullmesh_seed_ladder

`column22` (toluene / n-hexadecane, 20 stages) with D = 51 kmol/h on
`model fullMESH`.

**Before (C557 diagnosis).** The CMO phase that seeds a full MESH had no
retry ladder: three `!fullMeshWord` guards switched off the thermodynamic
retry and the pseudo-transient rungs 2-3, and an explicit `pseudoTransient {}`
was refused. The CMO stopped at its first attempt (80 iterations,
|F| = 5.7e-2, the D < 50 shape: 160 K off on stages 2-17) and the full MESH
started from that unconverged iterate; Levenberg-Marquardt ended at
|F| = 0.163, NOT converged.

**After.** The CMO phase runs the same announced ladder as a `simultaneous`
column (default seed fails, thermodynamic retry fails, rung 2 fails, rung 3
converges in 517 steps) and seeds the full MESH, which converges in 5
iterations (|F| 4.7e-14). Reactive full-MESH columns are unchanged.

**Numbers.** T_top 438.74 K, Q_reboiler 4769.146 kW; the reboiler's own
envelope on the solver's stage traffic gives 4769.146 kW (gap -5.8e-7 kW).

Held by `bin/curate/check_column_diagnosis.py` arm (f6) and the case's golden.
Theory Guide `sec:column-thermo-seed` (seed ladder under `fullMESH`).
