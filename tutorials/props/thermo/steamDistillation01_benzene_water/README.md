# steamDistillation01_benzene_water — two liquids boiling under one vapour

```bash
runCase tutorials/props/thermo/steamDistillation01_benzene_water
```

**What this witnesses.**  Water and benzene are nearly immiscible, so a pot that
holds both boils where the two vapour pressures ADDED reach the pressure, below
the boiling point of either liquid alone: the principle of steam distillation.
The case heats an equimolar charge at constant pressure, one isothermal
three-phase flash per grid value (`phaseSplitScan` with `phaseSet VLLE`, the
flash unit's own solver), on the catalogue NRTL pair benzene-water (fitted to
measured mutual solubilities and tie lines) with an ideal-gas vapour.

**What the run shows.**  For two components at a fixed pressure the three phases
coexist at ONE temperature, so the scan brackets it between two neighbouring
grid values, and the first row with vapour gives the vapour of that boiling.

| pressure | last grid value with two liquids | first with vapour | benzene in that vapour | vapour, mol/mol of charge | pure water boils at | pure benzene boils at |
|---|---|---|---|---|---|---|
| 101 325 Pa | 342.44<!--golden: csv boil_atm.csv 22:T--> K | 342.46<!--golden: csv boil_atm.csv 23:T--> K | 0.7013<!--golden: csv boil_atm.csv 23:x_V_benzene--> | 0.7127<!--golden: csv boil_atm.csv 23:V--> | 373.12<!--golden: csv txy_atm.csv 0:T_bubble--> K | 353.25<!--golden: csv txy_atm.csv 10:T_bubble--> K |
| 50 kPa | 324.00<!--golden: csv boil_50kPa.csv 20:T--> K | 324.05<!--golden: csv boil_50kPa.csv 21:T--> K | 0.7418<!--golden: csv boil_50kPa.csv 21:x_V_benzene--> | 0.6738<!--golden: csv boil_50kPa.csv 21:V--> | 354.47<!--golden: csv txy_50kPa.csv 0:T_bubble--> K | 331.95<!--golden: csv txy_50kPa.csv 10:T_bubble--> K |

The composition scans `txy_atm` and `txy_50kPa` (`propertyScan1D`, `T_bubble`)
give the same boiling from the evaluator's own bisection: one temperature and
one vapour at every composition inside the gap, 342.47<!--golden: csv txy_atm.csv 5:T_bubble--> K with
0.7006<!--golden: csv txy_atm.csv 5:y_eq_benzene--> of benzene at 101 325 Pa and 324.01<!--golden: csv txy_50kPa.csv 5:T_bubble--> K with
0.7417<!--golden: csv txy_50kPa.csv 5:y_eq_benzene--> at 50 kPa.  That temperature is the upper end of a
bisection 0.02 K wide and its vapour is evaluated 0.05 K above it
(`src/propertyOps/PropertyEvaluator.cpp`, `findHetero`), which is why the two
routes agree to a few hundredths of a kelvin and to the third decimal of the
vapour and no closer.

One grid step above the plateau the benzene-rich liquid is gone: the vapour is
richer in benzene than the charge, so benzene leaves first, and the vapour
stands over the water-rich liquid.  `boil_atm_above` follows the charge from
there on a one-kelvin grid to its dew point (the last liquid is gone between
354 and 355 K).  The operations `psat`, `psat_atm` and `psat_50kPa` print the
vapour pressures of the two pure liquids, which the hand rule adds: the sum
reaches the pressure about 0.2 K below the engine's bracket at 101 325 Pa and
about 0.1 K below it at 50 kPa (page arithmetic of the EduTool, not a row of
this case), because the flash multiplies each vapour pressure by the activity
of its liquid, slightly below one with a little of the other liquid dissolved.

**A measured point.**  The pair record of the case
(`constant/parameters/NRTL/benzene-water.dat`, provenance of its ternary set)
quotes Young (1902), p. 710: water + benzene boil at 69.25 °C with 8.83 weight
per cent of water in the distillate; the point was judged against the model and
kept out of the fit.  69.25 °C is 342.40 K, 0.05 K below the middle of the
bracket above.

**The windows, and what lies outside them (stated plainly).**  The grids cover
the windows in which the three-phase search answers this charge at every grid
value.  Outside them, measured on 2026-12-20 with this case's records:

* at 101 325 Pa between about 342.82 and 343.98 K the search publishes the
  whole charge as ONE vapour of the feed composition, where the neighbouring
  rows (342.80 K and 344 K) hold a vapour over the water-rich liquid; the same
  happens for a 90/10 water/benzene charge just above the plateau;
* at 20 kPa part of the grid around the plateau is REFUSED by name (the flash
  did not converge, or the two liquids are near copies);
These are filed for the engine session (BACKLOG C1002).  Nothing in `expected`
pins a row from those regions.

**Not modelled.**  The steam that heats the charge and supplies the latent heat
of the organic, and the efficiency of vaporisation of a real still with open
steam: every row is an equilibrium state.  The vapour pressure of benzene is
evaluated inside the window of its record at both plateaus and extrapolated,
with an announcement, above 354.07 K (rows of `psat`).

**Read by.**  The EduTool chapter `steam-distillation` (through the generated
table `gui/src/ui/methods/steamDistillationTable.json`).

**Golden.**  `expected` was assembled on 2026-12-20 from a run of the primary
checkout's `choupoProps` in the recorder's own row format (`diag` rows from the
result block, `csv` cells authored), because the worktree that authored the
case had no native build; `bin/runTests --record` on a built tree replaces it.
