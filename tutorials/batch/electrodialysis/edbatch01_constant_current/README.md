# edbatch01_constant_current — a fixed current meets a falling limit

Five litres of 0.1 mol/kg NaCl are desalted by a stack of seven cell pairs, into five litres of 0.5
mol/kg NaCl. Both tanks recirculate and the current is held at 3.5 A for 2000 s. How much salt
leaves the dilute tank, and does the current keep doing useful work to the end?

**86.2 %**<!--golden: kpi rig demin_actual *100--> of the salt is removed. Faraday's law at a constant efficiency promises 91.4 %<!--golden: kpi rig demin_ideal *100-->: the run
falls behind after 1591 s<!--golden: kpi rig t_overLimiting_s-->.

## What to look at

* **The limit comes down to the current.** The current density stays at 175 A/m²<!--golden: kpi rig i_density_final-->. The limiting value
  falls from 641 A/m²<!--golden: kpi rig i_lim_initial--> to 88.2 A/m²<!--golden: kpi rig i_lim_final--> as the dilute tank empties (columns `rig.i_A_per_m2` and
  `rig.i_lim_A_per_m2` of `trajectory.csv`).
* **After the crossing, the straight line bends.** At the membrane face no salt is left to carry the
  extra current, so the current efficiency falls from 0.90 to 0.45 and the removal slows.
* **The voltage tells the operator.** At constant current it climbs from 3.6 V to 9.0 V<!--golden: kpi rig U_final--> because
  dilute water conducts badly.

## The number to check

Faraday's law with an efficiency of 0.9 and seven pairs in series:

    n removed = 0.9 N I t / F = 0.9 × 7 × 3.5 × 2000 / 96485 = 0.457 mol
    fraction  = 0.457 / 0.500 mol in the tank              = 0.914

The run prints 0.9141<!--golden: kpi rig demin_ideal--> as the ideal removal. The same line would empty the tank at 2188 s; the real
tank never empties.

## What to try

With the current changed to 2.5 A the limit is never met within 2000 s: the removal is 65.3 %,
exactly Faraday's value, and the energy falls from 1.94 kWh/m³<!--golden: kpi rig specificEnergy_kWh_per_m3--> to 1.02 kWh/m³. With the flow at 250
L/h the film is thinner and the crossing moves to 1689 s.

Only case of its family; `edbatch02_constant_voltage` is the same rig at a fixed voltage. Read by
the EduTools chapters "Operator panels and alarms" and "Separation of time scales". The stack record
follows a published bench unit; no measured batch run is compared.
