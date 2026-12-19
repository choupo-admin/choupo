# ctrl25_tank_imposed_outflow_step -- the tank of ctrl24 with its outlet imposed by a pump

`ctrl24_tank_two_feeds_step` drains the tank through a valve: the level
self-regulates.  This case changes ONE hypothesis, the outlet law.  The outflow
is imposed (`mode flow`, a flow-controlled pump holding 5.5556e-4 kmol/s, the
initial inflow) and the same step is applied at 600 s: the ethanol flow goes up
by a third (0.6 -> 0.8 kmol/h), so the inflow rises by 5.5556e-5 kmol/s.

With nothing to bring the difference back to zero the moles held integrate it:
a ramp whose slope is the flow imbalance (read on `trajectory.csv`: the sum of
`tank.n_ethanol` and `tank.n_water` rises by 5.5556e-5 kmol per second after the
step).  The level rises with it, from 0.25 m to about 0.41 m at 3000 s; it is
not a perfect straight line because the contents grow richer in ethanol, whose
molar volume is larger.  The run stops at 3000 s, before the 0.5 m of the tank.

## What it teaches

1. **Accumulation with an imposed outlet is an integrator.**  dn/dt = F_in - F_out
   is constant after the step; nothing regulates the level.  A level held by a
   pump needs a controller (see `ctrl21_tank_level_control`).
2. **Same tank, other outlet law.**  Against ctrl24 (valve) the level of ctrl24
   settles near 0.357 m; here it keeps rising.
3. **Closures.**  `balanceTrajectory.csv` holds mass, element and energy of the
   whole run.

Read by the EduTool "The tank in time" (`tank-response`).  Same limits as ctrl24:
ideal liquid (no heat of mixing), one lumped inlet.
