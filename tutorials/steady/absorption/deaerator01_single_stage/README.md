# deaerator01_single_stage -- one equilibrium contact of feedwater with steam

Feedwater, 1000 kmol/h at 333.15 K and 1 bar, carries dissolved gases (mole: O2 4.8e-6, N2 8.7e-6, CO2 2.4e-7; the O2 value is the order of an air-saturated water, about 8.5 mg/kg).  Saturated steam, 85 kmol/h, is fixed by its PRESSURE (1 bar) and `vaporFraction 1`, not by a temperature typed beside a pressure.  A `mixer` joins them and an `adiabaticFlash` at 1 bar splits the mixed stream into the `deaerated` water and a named `vent`.  The package is the dilute-solution one (water on the pure-liquid rung, the three gases on Henry's law in water).  Every figure below is a row of the case's `expected` file.

## What the run shows

* The mixed stream settles at **372.72 K**<!--golden: stream mixed T--> (inside the 273-373 K window of the oxygen record, so every K-value comes from the fitted law and not from an extrapolation of it), with a vapour fraction of 0.01092<!--golden: kpi dea V_over_F-->.
* The vent carries 11.849 kmol/h<!--golden: stream vent F *3600--> of vapour (1.2 % of the mixed stream), almost all steam (water 0.99884<!--golden: stream vent water--> by mole); the deaerated water is 1073.16 kmol/h<!--golden: stream deaerated F *3600-->.
* Residual oxygen, left by ONE equilibrium contact at this vent: a mole fraction of 2.915e-9 in the deaerated water, quoted from the row `stream deaerated O2` (2.915<!--golden: stream deaerated O2 *1e9--> x 1e-9).  In mass terms (hand check: x times 31.998 / 18.015 g/mol, the records' molar masses) that is about 4.7 ug/kg, against 8.5 mg/kg in the feedwater: 99.94 % of the oxygen leaves with the vent.  The vent's oxygen mole fraction is 4.048<!--golden: stream vent O2 *1e4--> x 1e-4.
* The Henry quotient (hand check, two rows of one run): H = y P / x = 4.048e-4 x 1e5 Pa / 2.915e-9 = 1.389e10 Pa, 3.2 times the reference value of the record at 298.15 K (4.4e9 Pa); a one-stage deaerator obeys x = y P / H.
* What one contact says: the gases leave in proportion to the vent, so more steam means a larger vent and a lower residual.  Only this one run is shipped; no figure of the residual is a guarantee.

## Closures

Mass 100 %, element balance 0.0000 % off, second law held (2 units), exergy ledger held.  The energy verdict is NOT_JUDGED by construction: neither the mixer nor the flash declares a duty (the flash is adiabatic), so there is no per-unit duty to judge, and the log says so.  The first law is carried by the global energy boundary instead: feeds -84314.56 kW<!--golden: boundary global H_feeds_kW-->, products -84314.56 kW<!--golden: boundary global H_products_kW-->, boundary heat 0 kW<!--golden: boundary global Q_boundary_kW-->, no residual.

## Limits (named)

* **One equilibrium contact, not trays or a spray.**  A real unit is limited by mass transfer into falling water; the flash is the thermodynamic limit of one contact at this vent.  No guarantee figure is claimed.
* **Inside the window, and the log's Henry advisory.**  The converged temperature is inside the oxygen record's window (273 to 373 K).  The log nevertheless prints a Henry advisory ("evaluated at T = 406 K, ABOVE the fitted Trange"): it names an iterate of the solver's enthalpy search, not the answer.  Read the temperature of the stream table.  Above 373 K the van't Hoff law with a constant heat of solution is an extrapolation, and the measured Henry constant of oxygen passes through a maximum near the normal boiling point; a deaerator at higher pressure is outside this record.
* **CO2 is a molecular Henry solute here.**  In real feedwater most of it is bicarbonate, which a deaerator does not strip; the reactive package is the tool for that, not used.
* **Heating alone starts the degassing.**  Water saturated with air at 298 K and heated to 333 K is already supersaturated; offered to the `stripper` this feedwater is refused as "not a liquid".
* **Counter-current staging is not built.**  A two-stage chain (a heater section over a stripping section) does not run: the mixer's enthalpy flash stops on a near-pure-water plateau, and `adiabaticFlash` takes one feed only.

## What to try

Change the steam in `0/steam` (read the vent and the residual oxygen move) or the feedwater temperature and oxygen in `0/feedwater`.  Keep the pressure in `0/steam`, the mixer and the flash equal, and the steam's temperature at the saturation temperature of that pressure.
