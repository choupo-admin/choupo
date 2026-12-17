# column40: column09's tower on moving valve trays, in design mode

The column of column09 (benzene/toluene, 15 stages, feed 370 K at 70 % vapour,
R = 2, D = 50 kmol/h) with the 5 mm sieve deck replaced by 39 mm moving valves
and `diameter` left out, so the hydraulics block DESIGNS the tower at 80 % of
flood.

## What the run gives

* Diameter 1.2219 m<!--golden: kpi column40 diameter-->, equal to the sieve tower's by construction: Fair's flood
  does not see the tray type and the orifice fraction (0.10) is the same.
* 75<!--golden: kpi column40 valvesPerTray--> valves of 39 mm per tray, derived (orifice area over one orifice), on
  14 trays, all with the valves fully open (u_h above the closed balance point).
* Tray stack priced on Turton et al., Table A.1 p. 851, row "Valve" (K1 3.3322,
  K2 0.4838, K3 0.3434; 0.70-10.50 m2): Cp 61 980 EUR, C_BM 81 422 EUR,
  C_TM 96 078 EUR, against the sieve stack's Cp 28 355 EUR (column09): ratio
  2.19.  Both stacks carry F_BM 1 (carbon steel) and F_q 1.314 (14 trays).
* Column pressure drop 18.28 kPa<!--golden: kpi column40 dP_column_kPa--> (sieve tower 12.59 kPa).

## What it does not guarantee

* D comes from entrainment flooding only.  At that diameter the downcomer
  backup reaches 308.2 mm against a limit of 275 mm on 7<!--golden: kpi column40 downcomerFloodStages--> trays: the valve tray's
  wet head is larger than the sieve deck's.  Equal diameter, not equal margin;
  a real design would raise the spacing or the downcomer area.
* Weeping is NOT CHECKED (no valve weep correlation); the run reports only the
  count of trays below the closed balance point (0).

## Declared, with source

* `aerationFactor 0.6`: Klein's beta, UPPER curve of Perry 9th ed. Fig. 14-38b
  (p. 14-43), read at F_va of about 1.15 ft/s (lb/ft3)^0.5 (the run's F_va
  spans 1.04-1.93).  A chart read, one value for the column.
* `valveThickness` 1.88 mm (14 gauge), `valveLegs threeLegs` (Perry Table 14-11),
  carbon steel, sharp orifice (the engine's announced default): hypotheses of
  this case, as in column38.
* `traySpacing 0.50` in the hydraulics block is the one home; `designRules`
  carries the same value and the sizing refuses by name if they disagree
  (probe in `bin/curate/check_costing_refusals.py`).

A comparison of designs, not an anchor: no measured tower is reproduced.
