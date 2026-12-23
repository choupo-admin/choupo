# pumpSystem01_operating_point — the flow a pump and a pipe agree on

A pump with 2 kW at the shaft and an efficiency of 0.65 pushes water at 25 °C through 50 m of 0.1 m
pipe, with fittings and a rise of 2 m. The flow is swept from 0.4 to 1.6 kmol/s. At which flow does
the pump give exactly the pressure that the line asks for?

The two curves cross near **0.984 kmol/s**, about 64 m³/h, at 0.73 bar.

## What to look at

* **The pump offers less as the flow grows.** In `sweep_pumpSystem.csv` the column `pump01.dP` falls
  from 1.80 to 0.45 bar. The power is fixed, so more flow means less pressure for each cubic metre.
* **The line asks for more.** The column `P1.deltaP` grows from 0.29 to 1.59 bar. It has a constant
  part, the 2 m of height, and a part that grows with nearly the square of the flow.
* **The crossing is where the system settles.** At a smaller flow the pump has pressure to spare and
  the flow grows; at a larger one it falls short.
* **The CSV does not pick the point.** The difference of the two columns changes sign between 0.9
  and 1.0 kmol/s; a straight line between them gives 0.984.

## The number to check

At 1 kmol/s the volume flow of water is 1000 mol/s × 1.8067×10^-5 m³/mol = 0.018067 m³/s.

    pump    0.65 × 2000 W / 0.018067 m3/s = 71 950 Pa
    line    24.15 + 31.13 + 19.56 kPa     = 74 840 Pa

The run prints 71.96 kPa<!--golden: kpi pump01 dP *1e-3--> for the pump and 74.84 kPa<!--golden: kpi P1 deltaP *1e-3--> for the line: 1 kmol/s is slightly too much
flow.

## What to try

With `W_shaft` changed to 3.0 kW the crossing moves to about 1.16 kmol/s: half as much power again
gives only 18 % more flow. With the globe valve partly closed (K = 50 in place of 10) it falls to
about 0.71 kmol/s, which is how a control valve works.

Before it, `pump02_pressure_spec`; after it, `pump04_manufacturer_curve` (a real pump curve and its
suction limit). Read by the EduTools chapters "Centrifugal pump in its system" and "Control valves:
installed characteristic and gain". A constant shaft power is a simple model of a pump, not the
curve of a manufacturer.
