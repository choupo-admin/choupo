# ejector05_low_ratio_converging_nozzle: a small lift, a slower jet

A check case. Steam at 8 bar draws steam at 5.5 bar (`ejector01` explains what an ejector is), as when a little
high-pressure steam is used to raise the pressure of spent steam so that it can be used again.

A gas that expands in a nozzle reaches the speed of sound at the narrowest section when the pressure falls to roughly
half. Here it falls only to 0.69 of the start (5.5 / 8). The jet stays slower than sound, the nozzle only narrows, and
its exit is its smallest section. The run says so, prints `nozzleChoked` 0<!--golden: kpi stage1 nozzleChoked--> and an area ratio of 1<!--golden: kpi stage1 areaRatio_nozzle_equilibrium-->.

The mixture leaves at 6.12 bar<!--golden: kpi stage1 P_out *1e-5-->: 1.113 times<!--golden: kpi stage1 compressionRatio--> the suction, with 0.4545 kg<!--golden: kpi stage1 omega--> of load per kg of steam.

## The numbers to check

Both streams are water, so the ratio of the masses is that of the moles: 1.0 / 2.2 = 0.4545. The drop without loss is
75.54 kJ/kg<!--golden: kpi stage1 dh_nozzle_isentropic *0.001-->, against 687.6 in `ejector01`.

    jet       sqrt(2 x 0.95 x 75 543)      = 378.9 m/s
    mixture   sqrt(0.85) x 378.9 / 1.4545  = 240.1 m/s

The run prints 378.9<!--golden: kpi stage1 V_jet--> and 240.1 m/s<!--golden: kpi stage1 V_mixed-->, 0.47<!--golden: kpi stage1 machEquilibrium_mixed--> of the speed of sound.

The largest pressure these efficiencies can give, with no load, is 6.91 bar<!--golden: kpi stage1 P_out_zeroLoad *1e-5-->; the discharge is already at 88.6 %<!--golden: kpi stage1 P_out_over_zeroLoad *100--> of it.
The steam can never reach the 8 bar it started from, because each part loses something.

## What the model leaves out

The same as `ejector01`: three declared efficiencies held to no measured ejector, the load at rest, mixing at the
suction pressure, equilibrium states, no geometry. The humid air of `ejector01` could not be used at this pressure:
part of its water would be liquid, and the unit refuses a load that is not all vapor.
