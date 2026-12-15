# column38: the Klemola splitter with the tray efficiency COMPUTED

Column14's measured plant (Klemola and Ilme, Ind. Eng. Chem. Res. 35 (1996)
4579-4586, doi:10.1021/ie960390r: i-butane / n-butane, 74 valve trays, full
MESH, subcooled reflux) with the Murphree efficiency of column14 (the measured
1.191, a number given) replaced by `efficiency { model AIChE; }`: each tray's
E_MV is computed from the two-pass valve-tray geometry of Table 1, its own
traffic and the transport properties of its phases, and the MESH is re-solved
until the efficiencies stop moving (7 passes, residual 1.1e-9).  The run
says the hydraulics are not run (no Klein valve keys are declared).

## Sources and pages

* Klemola and Ilme Table 2 (p. 4580): measured products, `constant/reference/
  klemola1996_table2.csv` (as column14).
* Table 4 (p. 4584) and the observed averages of the text (pp. 4580-4581):
  `constant/reference/klemola1996_table4.csv`.  The AIChE row is Klemola's own
  run on their properties: a comparison, not an anchor.
* Table 1: the two-pass geometry in `flowsheetDict`.

## Hypotheses (stated, not fitted to the efficiency)

* Fuller diffusion volumes: overlay from Poling, Prausnitz and O'Connell, Table
  11-1, in `constant/components`.
* The liquid viscosity of C3-C5 uses the n-butane law (NIST WebBook / Younglove
  and Ely 1987, max error 0.13 %) stood over the other C3-C5 components: an
  announced overlay.

## What the run shows (mean over 74 trays, dry quantities)

| | N_tG | N_tL | N_tOG | E_OG |
|---|---|---|---|---|
| Klemola, AIChE row | 2.56 | 4.20 | 1.57 | 79 % |
| Klemola, observed | 2.22 | 7.39 | 1.71 | 81.6 % |
| Choupo, liquid load per flow path (default) | 5.586 | 5.540 | 2.877 | 94.3 % |
| Choupo, per width (4.744 m) | 2.768 | 5.540 | 1.885 | 84.8 % |

* The per-width reading of the AIChE liquid term puts N_tG within +8 % of
  Klemola's AIChE value; the per-path reading (the engine default) is 2.2
  times too large.  The default is not changed here (it would move the Yanagi
  goldens); the evidence is recorded for the slice that decides it.
* N_tL, 5.54 against 4.20 (AIChE row), is unexplained: it rests on the liquid
  viscosity and diffusivity hypotheses above.
* E_MV mean 1.409 (1.279 at stage 1 to 1.496 at stage 74) is above the measured
  1.191: no entrainment, AIChE eddy mixing.
* The purities cannot discriminate the efficiency: i-butane top 93.92 against
  93.5 wt % (+0.45 %), n-butane bottoms 97.98 against 98.1 (-0.12 %), the same
  as column14 at E = 1.191; the reboiler, 9.765 against 10.24 MW (-4.6 %), is a
  comparison.
* Budget: 17 s wall multithreaded, 30.7 s on one core, at the 30 s limit.
  28 trays carry a negative trace vapour flow (worst -8.4e-16), printed, not
  clamped.

The views are in `system/postDict` (`table_dry_efficiency`, `table_murphree`).
