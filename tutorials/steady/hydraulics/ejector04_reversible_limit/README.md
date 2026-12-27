# ejector04_reversible_limit: the ejector that loses nothing

A check case. It is `ejector01` (which explains what an ejector is) with the nozzle, the mixing and the diffuser all
at an efficiency of 1. No machine does this; the case exists because logic alone says what the answer must be.

**With no load** the jet is accelerated without loss and braked without loss, so it must come back to the pressure it
left: 8 bar. The run gives 800 000 Pa<!--golden: kpi stage1 P_out_zeroLoad-->. An error in the entropy of any state on the way would show here.

**With the load** of `ejector01` the discharge is at 1.24 bar<!--golden: kpi stage1 P_out *1e-5-->, not 8, and entropy is still produced: 7.79 W/K<!--golden: kpi stage1 Sgen_mixing-->, all of
it in the mixing. The nozzle and the diffuser produce none.

## Why the best ejector still wastes work

Momentum is conserved when a fast stream catches a slow one; kinetic energy is not. By hand, for one kilogram of
steam at V and 0.3669 kg of load at rest:

    momentum         1 x V = 1.3669 x V_mixed, so V_mixed = V / 1.3669
    kinetic energy   after / before = 1.3669 x (V / 1.3669)^2 / V^2 = 1 / 1.3669 = 0.7316

The other 26.8 % becomes heat. The run prints 0.7316<!--golden: kpi stage1 kineticFractionKept-->, with a jet of 1172.7 m/s<!--golden: kpi stage1 V_jet--> and a mixture of 857.9 m/s<!--golden: kpi stage1 V_mixed-->
(1172.7 / 1.3669 = 857.9). A turbine driving a compressor has no such step: between the same states, with no loss, it
would lift about 2.5 times the load, because this ejector reaches 0.401<!--golden: kpi stage1 omega_over_reversible--> of what it would.

The discharge temperature is the one of `ejector01`, 423.61 K<!--golden: kpi stage1 T_out-->: the energy that enters is the same, and the enthalpy of
this package's vapor does not depend on the pressure.

## What the model leaves out

The same as `ejector01`: the load at rest, mixing at the suction pressure, equilibrium states, no geometry. The three
efficiencies are declared, here as a limit; no measured ejector is behind the case.
