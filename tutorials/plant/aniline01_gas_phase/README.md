# aniline01_gas_phase -- the gas-phase aniline plant (C723 A6) -- WORK IN PROGRESS

**State (2026-12-15): NOT CONVERGED; no golden; not in the guides.**  The case
is committed as a state note for the next slice.  Read "Blocker" first.

## What the case is

Ullmann (Kahl et al. 2011, p. 468-470, Fig. 3): nitrobenzene sprayed into a
120-fold hydrogen recycle, an adiabatic Pd/alumina bed (300 C, 3 bar), the
effluent raising steam to 160 C, cooled to 40 C and separated under pressure
into recycle gas, crude aniline and crude waste water; the crude aniline
dewatered (column with an overhead decanter) and finished under vacuum.
Pieces reused, copied with their provenance: the rate law with the pellet
factor (anilineReactor01_adiabatic_pd, `constant/reactions`), the
aniline-water UNIQUAC pair (aniline01_water_lle), hydrogen as a mixed-solvent
Henry solute (vlle12_h2_aniline_water_separator, C729), the dewatering column
(anilineDewatering01_decanter) and the finishing column
(anilineRectification01).  Flowsheet and declared choices: header of
`system/flowsheetDict`.

## What converges (the hydrogen loop, measured 2026-12-15)

Tear `recycleGas`, Newton on 6 variables, 4 iterations (relative residual
4.0e-2, 4.3e-3, 2.9e-5, 1.8e-9), about 8 s from the init0 seeds.  With the
make-up at 419 kmol/h and BFW 3100 kmol/h (the files now hold 418.56 and
3180, re-sized from that run and not yet re-run to the end):

| quantity | plant | stand-alone piece |
|---|---|---|
| bed inlet H2:NB | 123.2 (419 make-up) | 120 (anilineReactor01 bed120) |
| bed inlet water vapour | 2.9 mol % (the 40 C separator's saturation) | none (dry hydrogen) |
| bed outlet T | 692.1 K (419.0 C) | 700.27 K (427.1 C) |
| X_NB | 99.9897 % | 99.9949 % |
| bed dP | 0.110 bar (D 5.50 m, L 1.017 m) | 0.089 bar (D 1.5 m, L 1.019 m) |
| steam generator duty | 38.07 MW | -- |
| cooler duty (160 -> 40 C) | 22.38 MW | -- |
| recycle compressor | 540 kW at eta 0.75, 2.900 -> 2.999 bar | -- |
| purge (0.1 % of the gas) | 16.66 kmol/h, 96.9 % H2 | -- |
| H2 in the organic layer / water layer | 0.052 / about 0.0002 kmol/h | vlle12 (10 bar) |
| organic layer | 173.69 kmol/h (aniline 76.25 %) | 173.57 kmol/h (anilineDewatering01, 1 atm decanter) |

The bed runs 8 K cooler than the stand-alone bed because its gas is not dry
hydrogen: the recycle carries the separator's water and aniline vapour (a
higher heat capacity per mole) and the ratio was 123, not 120.  Closures of
the loop-only run: mass 100.000 % (process scope 99.9993 %, residual
0.12 kg/h on 17 376 kg/h), worst element 0.0000 %, energy residual -0.069 kW
on 138 657 kW exchanged.

The separator is a drum and its boot: VL at 40 C / 2.9 bar, then the
condensate split LL at the same T and P.  The one-step VLLE flash on this
95 % hydrogen feed did not verify (tpdNewton and the Gibbs multi-start both
refused, announced), while the same flash converges on vlle12's 14 %
hydrogen feed.

## Blocker (an engine defect, two honest attempts, stopped by rule)

The dewatering column (`distillationColumn`, `fullMESH`, `condenser { type
decanter; }`) refuses with `decanter: a layer trial has gamma x <= 0 for
'nitrobenzene' (infeasible trial)`.  Attempts: (1) a 40 C degasser at
1.05 bar ahead of the column (residual x_H2 8e-5); (2) a 379 K, 1 atm
degasser (residual x_H2 5e-6).  Diagnosis, measured on a scratch copy of
anilineDewatering01_decanter (no hydrogen in its feed):
* as shipped: converges; heterogeneous start "the three-phase (VLLE) flash at
  372.46 K", condensate seed nitrobenzene 0.002373;
* the same case with `H2` added to the package as a `solutes` component
  (solvents aniline water nitrobenzene, or aniline water): FAILS with the
  same message; the start falls back to "the edge of the two-liquid region at
  373.15 K" with nitrobenzene 0 in the seed.
So the presence of a mixed-solvent Henry solute group in the package (not
the hydrogen in the feed) breaks the decanter column's heterogeneous start.
Needs an engine slice (ColumnDecanter seed with a Henry-solute package);
the finishing column has not been reached yet.
