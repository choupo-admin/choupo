# isotherm01_eval_13x_co2 — how much CO2 zeolite 13X holds, against T and p

The Langmuir isotherm of CO2 on zeolite 13X is given by three constants: a saturation loading of 5.0
mol/kg, an affinity of 9.0 1/bar at 298.15 K and a heat of adsorption of −45 kJ/mol. What is the
loading at 293, 313 and 333 K, between 0.01 and 1 bar?

At 293.15 K and 1 bar the solid holds **4.62 mol/kg**, 92 % of saturation; at 333.15 K and the same
pressure, 2.86 mol/kg.

## What to look at

* **The curve bends early.** In `isotherm_13x_co2.csv`, at 293.15 K, a tenth of a bar already gives
  2.75 mol/kg. Ten times the pressure does not even double it.
* **Heat undoes adsorption.** The affinity falls from 12.27<!--golden: diag eval_13x_co2 b_T0--> 1/bar at 293.15 K to 1.337<!--golden: diag eval_13x_co2 b_T2--> 1/bar at
  333.15 K. Adsorption is exothermic, so 40 K cost a factor of nine.
* **At low pressure it is a straight line.** The initial slope is q_max × b, the Henry constant that
  the log prints per temperature.

## The number to check

Van 't Hoff carries the affinity from 298.15 K to 293.15 K, and Langmuir gives the loading at p = 1
bar:

    b(293.15) = 9.0 exp[(45000/8.3145) (1/293.15 − 1/298.15)]
              = 9.0 × exp(0.3096)                     = 12.27 1/bar
    q         = 5.0 × 12.27 × 1 / (1 + 12.27 × 1)     = 4.623 mol/kg

The run prints 12.27<!--golden: diag eval_13x_co2 b_T0--> 1/bar in the log and 4.6231 mol/kg in the CSV file.

## What to try

With the temperatures of `grid` changed to 273.15, 298.15 and 393.15 K, the loading at 1 bar goes
from 4.90 to 4.50 and 0.504 mol/kg. Loading the bed cold and heating it to 120 °C releases about 4
mol/kg: that is temperature-swing adsorption.

First case of adsorption equilibrium; `isotherm02_fit_jaschik` follows and fits the constants to
measured points. Read by the EduTools chapter "Selection of an adsorbent". The constants are a
representative teaching set, and the run checks the arithmetic of the isotherm, not its agreement
with a measurement.
