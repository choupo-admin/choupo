# pipe01_water_line — where the pressure of a water line goes

Water at 27 °C and 5 bar flows at 2000 kmol/h (36 t/h) through 50 m of steel pipe of 0.1 m, with two
elbows, an open globe valve and a rise of 2 m. At what pressure does it arrive?

It arrives at **4.63 bar**<!--golden: kpi P1 P_out *1e-5-->: the line takes 0.370 bar<!--golden: kpi P1 deltaP *1e-5-->.

## What to look at

* **The rise takes half.** Of the 0.370 bar, 0.195<!--golden: kpi P1 dP_elevation *1e-5--> is height, 0.096<!--golden: kpi P1 dP_fittings *1e-5--> is fittings and 0.079<!--golden: kpi P1 dP_friction *1e-5--> is
  friction along 50 m of wall.
* **One valve is worth more than the pipe.** The globe valve has a loss coefficient of 10, against
  1.8 for the two elbows and 9.6 for the whole straight pipe.
* **The flow is turbulent.** The Reynolds number is 149<!--golden: kpi P1 reynolds *1e-3-->×10^3 and the Darcy friction factor 0.0193<!--golden: kpi P1 frictionFactorDarcy-->.
* **Pressure is a result.** The case gives the pipe and the flow; the outlet pressure follows.

## The number to check

With a density of 996.7 kg/m³ and a velocity of 1.278 m/s, the kinetic term (half the density times
the velocity squared) is 814.6 Pa.

    friction   0.01929 × (50/0.1) × 814.6  =  7.86 kPa
    fittings   (2 × 0.9 + 10) × 814.6      =  9.61 kPa
    height     996.7 × 9.807 × 2           = 19.55 kPa
    total                                  = 37.02 kPa

The run prints 37.02 kPa<!--golden: kpi P1 deltaP *1e-3-->.

## What to try

With the flow doubled to 4000 kmol/h the friction goes from 7.9 to 29.5 kPa, a little less than four
times, while the height term stays. With `D` changed to 0.08 m the friction triples, to 24.2 kPa.
With the globe valve replaced by an open gate valve (K = 0.2) the whole line takes 29.0 kPa.

First case of pipe flow; `pipe09_isothermal_gas_line` follows (a gas, and choking). Read by the
EduTools chapters "Flow of a fluid in a line", "What makes a model useful?" and "Orders of
magnitude". The friction factor is Churchill's correlation, and no measured line is compared.
