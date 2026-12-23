# letdown01_ammonia_flashing — what a valve does to a liquid near boiling

Liquid ammonia (2940 kmol/h, 253 K) leaves a separator at 140 bar with some hydrogen and nitrogen dissolved in
it. Two valves in series bring it to 20 bar and then to 1 atm, each followed by a drum that separates the gas. A
third valve takes a purge gas from 140 to 2 bar. What comes out of each valve?

After the second valve **5.8 %**<!--golden: kpi ValveLP vf *100--> of the flow is vapor, the temperature has fallen to 239.2 K<!--golden: kpi ValveLP T_out--> and the stream
takes **44 times**<!--golden: kpi ValveLP volumeRatio--> its earlier volume.

## What to look at

* **Two different kinds of gas.** The first valve releases only 0.43 %<!--golden: kpi ValveHP vf *100-->, mostly dissolved hydrogen and nitrogen.
  At the second the pressure falls below the vapor pressure of ammonia, and the ammonia itself boils.
* **Boiling cools the liquid.** The second valve takes in no heat, so the heat of vaporization comes out of the
  liquid: −16.5 K.
* **The first valve warms it.** By 2.5 K<!--golden: kpi ValveHP dT-->: a compressed liquid that gives up pressure without doing work heats up
  a little.
* **Volume is the design problem.** The pipe after the second valve carries 0.93 m³/s<!--golden: kpi ValveLP Q_out-->; the pipe before it, 0.021
  m³/s<!--golden: kpi ValveLP Q_in-->.

## The number to check

The volume after the second valve is that of the vapor plus that of the liquid. With 5.765 % of the mass as
vapor and the densities 0.8771 and 682.4 kg/m³:

    volume   0.05765 / 0.8771 + 0.94235 / 682.4 = 0.0671 m3/kg
    density  1 / 0.0671                         = 14.9 kg/m3
    ratio    662.8 (before) / 14.9              = 44.5

The run prints 14.90 kg/m³<!--golden: kpi ValveLP rho_out--> and 44.48<!--golden: kpi ValveLP volumeRatio-->.

## What to try

With the pressure between the two valves changed from 20 to 5 bar, the first valve releases 0.77 % and the
second 5.4 %; the volume ratio of the last valve falls to 41.5. The final temperature barely moves (239.4 K),
because at 1 atm the ammonia boils where it must.

First case of the valve family; `letdown02_valve_fluid_properties` follows (vapor pressure and heat-capacity
ratio for sizing). Read by the EduTools chapter "Large pressure letdown: throttling, flashing, choked flow and
cavitation". The feed states are those of the plant case `ammoniaPEQ03_basicDesign`; the 2 bar of the purge is a
teaching choice, and no measured valve is compared.
