# diafilter05: 1000 L of PEG 20 000 + NaCl, concentrated and washed in one run

The industrial problem of the ultrafiltration laboratory (C702), the way a
plant runs it: ONE vessel concentrates 1000 L of PEG 20 000 at 5 g/L with NaCl
at 1000 ppm to `C* = c_g/e`, and then washes the concentrate at constant volume
until the salt is below 20 ppm.  The charge, the membrane, the film, the gel law
and the area are those of `diafilter04_peg_nacl_concentrate_wash` (its README
says where each number comes from).

## How one unit does both

`mode concentration` is how the run STARTS.  The recipe changes the make-up
ratio while the vessel filters:

```
recipe
(
    { time 18487; action setParameter; unit retentate; key diafiltrateRatio; value 1; }
);
```

`diafiltrateRatio` is `Q_d/Q_p`, the make-up water over the permeate, by volume.
0 concentrates (`mode concentration`), 1 holds the level (`mode constantVolume`),
and a number between does both at once.  Each stretch at one ratio is an ARC, and
the run publishes each arc's own numbers, `arc1_...` and `arc2_...`, beside those
of the whole run.

## Result

| | arc 1, concentration | arc 2, wash | the run |
|---|---|---|---|
| clock | 0 to 18 487 s | 18 487 to 28 850 s | 8.01 h |
| volume, L | 999.73<!--golden: kpi retentate arc1_V_initial_m3 *1000--> to 45.314<!--golden: kpi retentate arc1_V_final_m3 *1000--> | 45.314<!--golden: kpi retentate arc2_V_final_m3 *1000-->, held | 22.06<!--golden: kpi retentate concentrationFactor--> times smaller |
| permeate, L | 954.42<!--golden: kpi retentate arc1_V_permeated_m3 *1000--> | 178.16<!--golden: kpi retentate arc2_V_permeated_m3 *1000--> | 1132.58<!--golden: kpi retentate V_permeated_m3 *1000--> |
| make-up water, kg | 0<!--golden: kpi retentate arc1_m_diafiltrate_kg--> | 177.67<!--golden: kpi retentate arc2_m_diafiltrate_kg--> | 177.67<!--golden: kpi campaign mass_kg_amend_in--> |
| diavolumes | 0<!--golden: kpi retentate arc1_diavolumes--> | 3.932<!--golden: kpi retentate arc2_diavolumes--> | 3.932<!--golden: kpi retentate diavolumes--> |
| mean flux, L/(m2 h) | 36.64<!--golden: kpi retentate arc1_J_w_mean_LMH--> | 12.20<!--golden: kpi retentate arc2_J_w_mean_LMH--> | |
| salt kept | 0.04549<!--golden: kpi retentate arc1_recovery_NaCl--> | 0.01990<!--golden: kpi retentate arc2_recovery_NaCl--> | 9.051e-4<!--golden: kpi retentate recovery_NaCl--> |

The product is 45.3 L with all the polymer (110.34 g/L) and 19.66 ppm of salt.

## The two ways to make one product

`diafilter04` and `diafilter04b` are the same process in two runs, the second
started from the last moles of the first.  This run gives their numbers, arc by
arc, within 1e-6 (gate `check_diafiltration`).  The pair stays, because a run
started from another run's last state is what shows that the volume a run prints is
the volume of the liquid it holds.

## Hand check

* Arc 1 follows `dV/dt = -A k ln(c_g V/m)`.  Integrated by hand to 18 487 s it
  gives 45.31427 L; the run is 1e-6 below, its integration error at `rtol 1e-9`.
* Arc 2 has a constant flux, `J = k ln(c_g V/m)` = 12.2025<!--golden: kpi retentate J_w_final_LMH--> L/(m2 h), so
  `N = J A t/V` = 3.9317 and the make-up is `J A t` = 178.16 L, 177.675 kg of water.
* The salt kept over the whole run is `exp[-(1 - R)(N + ln(V0/V))]` for a constant
  rejection against the bulk.  With the rejection of the start,
  1.68e-4<!--golden: kpi retentate R_initial_NaCl-->, that is 8.899e-4<!--golden: kpi retentate washoutIdeal_NaCl-->; the run keeps
  9.051e-4<!--golden: kpi retentate washoutActual_NaCl-->, 1.7 % more, because the rejection climbs to
  0.0037<!--golden: kpi retentate R_final_NaCl--> as the flux falls.  Both are ratios of AMOUNTS.  The salt per
  liter falls 22 times less, because the volume fell 22 times.

## Closures

Mass and every element close to round-off (below 1e-14) across the switch: the
permeate is what the vessel lost plus what was made up, and the make-up is
counted at the ratio that held while each liter permeated.

Nothing here is held to a measured run.  The film, the gel concentration and the
sieving are those of the laboratory problem, declared.
