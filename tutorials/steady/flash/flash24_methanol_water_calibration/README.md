# flash24_methanol_water_calibration — the measurements the pair stands on

A 50/50 methanol/water feed (50 kmol/h of each) in one `isothermalFlash`
(`drum`, **350 K**, **1 atm**) priced with the catalogue NRTL pair.  The flash
is flash02's, on another pair; what is new is `system/postDict`: a
`calibration` request that draws the **measured** T-x-y points of the pair
beside the model the case prices with, with the deviations.

The golden: **V/F = 0.4023**<!--golden: kpi drum V_over_F-->,
**K_methanol = 2.0197**<!--golden: kpi drum K_methanol-->,
**K_water = 0.4399**<!--golden: kpi drum K_water-->.

## What the calibration shows

* **The model is not written.**  The request names the unit, the pair, the
  kind (`txy`) and the dataset; the curve is the case's own package, so the
  figure cannot disagree with the drum.
* **The model is asked at each measured point's own x and pressure.**  The
  dataset (`constant/experiments/methanol-water-bubble-je200341c.dat`, Yang,
  Ma & Yin, J. Chem. Eng. Data 2011, doi 10.1021/je200341c, 13 points at
  101.32 kPa; a copy of the one in `evidence01_methanol_water_points`) is at
  101.32 kPa; the drum is at 101.325 kPa by coincidence, and the figure would
  say 101.32 kPa if the drum ran at 5 bar.  The model sits near the data, not
  at the drum's conditions.
* **A validation, said so.**  The pair record's own `evidence` lists this
  dataset with `role validation`: it was held out of the record's fit.  The
  run prints AAD(T) **0.5724 K**, the largest |dT| **2.49 K** at x = 0.152,
  and AAD(y) 0.0123 — the numbers of the record's held-out block, and of
  `evidence01_methanol_water_points` (equal to the print precision of its CSV,
  6e-7 K).
* **A deviation never fails the run.**  A missing file, a pair outside the
  case, or a dataset with no citation is refused by name before the solve.

Outputs: `postProcessing/unit_drum/calibration_methanolWater_*.csv/json`
(T-x-y figure, two deviation figures, a per-dataset table), listed in
`postProcessing/views.index`.  Theory Guide `sec:calibration-evidence`.

## What to try

Change `kind` to `xy`, or point `data` at a second file of your own with the
same columns (`x[methanol]`, `T_bubble`, `y_eq_methanol`) and a `provenance {
citation ...; }`; then run again with `activityModel ideal` in
`constant/thermoPhysPropDict` and read the deviation grow.
