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
* Valve hydraulics.  NOT in Table 1, so declared and not read from the paper:
  valve thickness t_u 1.88 mm (14 gauge), three-leg valves (R_vw 1.230),
  carbon steel (7849 kg/m3), sharp orifice (the engine's assumed default).
  The dry head of a partly open valve is a force balance and scales with the
  thickness: 36 / 45 / 63 mm of liquid at t_u 1.5 / 1.88 / 2.64 mm (S2b's
  three runs), so the dry head, the column pressure drop and the regime split
  carry that uncertainty; the efficiency does not read them.
* Aeration factor beta 0.60: Klein's UPPER curve (Perry Fig. 14-38b), read at
  this column's F_va of 1.16-1.41 ft/s (lb/ft3)^0.5.  The curve is flat there
  (about 0.68 / 0.61 / 0.57 at 0.5 / 1.0 / 2.5), so one column value costs
  little; it is the beta curve, not the froth-density curve (about 0.2-0.3
  there, which would halve the wet head).
* The 2 mm deck thickness, 39 mm orifice, 772 valves per tray and the two
  downcomer areas (0.86 m2 each: the sum of the two side downcomers, and the
  one centre downcomer) are Table 1.

## What the run shows

### Hydraulics (74 trays, Klein valves, beta 0.60)

| quantity | Choupo | Klemola and Ilme |
|---|---|---|
| regimes (closed / partly open / fully open) | 0 / 52 / 22 | not reported |
| smallest closed balance point U_CBP | 0.916 m/s | not reported |
| flood approach, column MEAN | 80.1 % (Fair, net area, F_LV per pass) | about 70 % (Glitsch method on the bubbling area, p. 4584) |
| flood approach, worst tray | 82.5 % (stage 7) | not reported |
| flood approach, top tray | 70.2 % (stage 1) | not reported |
| column pressure drop | 37.70 kPa (0.51 kPa/tray) | not reported |
| downcomer backup, worst | 225 mm against a 325.5 mm limit | not reported |

* The 70 % is Klemola's AVERAGE over the trays, so it is set against the
  column mean, 80.1 %, not against the top tray (70.2 %, which matches only by
  coincidence: the top tray carries less vapour).  The two numbers are not the
  same quantity: the paper's is a Glitsch jet-flood factor on the bubbling
  area, ours Fair's approach on the net area (tower less the largest
  downcomer).  The 10-point gap is a difference of definitions as much as of
  hydraulics; it is a comparison, not an anchor.
* Weeping is not checked (no valve weep correlation); 0 trays are below their
  closed balance point.  Klemola reports no tray or column pressure drop (the
  feed pressure of Table 2 is a line pressure), so the 37.70 kPa has nothing
  measured to be set against.
* The dry head depends on the t_u hypothesis above (36 / 45 / 63 mm); the
  wet-head beta is flat.

### Column pressure drop against the one-pressure assumption (A2)

The MESH holds 658.6 kPa on every stage.  A 37.70 kPa drop puts the reboiler
near 696.3 kPa, 5.7 % above.  With the engine's Antoine laws (n-butane for the
bottoms, x = 0.98) the saturation temperature at 696.3 kPa is 337.2 K against
334.9 K at 658.6 kPa: the bottom temperatures of this case read about 2.4 K
LOW; the same shift on the i-butane-rich top, were the top at that pressure,
is 2.3 K.  The top is the measured pressure, so it is unaffected; the column's
top-to-bottom temperature span (15.3 K) would be about 2.4 K larger.  An
estimate on the pure-component bubble points, not a re-run of the MESH, which
stays at one pressure (the paper gives no profile to put a drop on).

### Efficiency (mean over 74 trays, dry quantities)

| | N_tG | N_tL | N_tOG | E_OG |
|---|---|---|---|---|
| Klemola, AIChE row | 2.56 | 4.20 | 1.57 | 79 % |
| Klemola, observed | 2.22 | 7.39 | 1.71 | 81.6 % |
| Choupo, liquid load per weir length (Perry 13-77) | 2.758 | 5.565 | 1.876 | 84.7 % |
| Choupo, other reading: liquid load per flow path (Treybal 6.61, q/Z) | 5.558 | 5.565 | 2.860 | 94.2 % |

* Since C735 the AIChE liquid term takes the load per unit weir length
  (Perry 13-77), not per flow path.  On the present run the gas transfer number is
  2.758 instead of 5.558, +8 % against Klemola's AIChE value (the per-path reading is 2.2 times too large);
  N_tOG is 1.876 instead of 2.860; E_OG 84.7 instead of 94.2 %.
* N_tL, 5.57 against 4.20 (AIChE row), is unexplained: it rests on the liquid
  viscosity and diffusivity hypotheses above.
* E_MV mean 1.276 (1.160 at stage 1 to 1.364 at stage 74; was 1.409, 1.279 to
  1.496) against the measured 1.191: +7 %, no entrainment, AIChE eddy mixing.
* The purities cannot discriminate the efficiency: i-butane top 93.91 against
  93.5 wt % (+0.44 %), n-butane bottoms 97.98 against 98.1 (-0.12 %), the same
  as column14 at E = 1.191; the reboiler, 10.12 against 10.24 MW (-1.1 %), is
  a comparison and not an anchor: the plant's feed temperature is not printed, and
  it is worth more than that gap (column14, section 8).
* Budget: 24.5 s wall multithreaded (measured under the load of a sweep;
  17 s before the hydraulics).  On 18 trays a trace component's
  vapour flow comes out negative at round-off (worst n-pentane, -4e-16 kmol/s); the
  efficiency and the hydraulics read it as zero, and the run says so.

The views are in `system/postDict` (`table_dry_efficiency`, `table_murphree`).
