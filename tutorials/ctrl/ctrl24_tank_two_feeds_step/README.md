# ctrl24_tank_two_feeds_step -- the tank of tank01, with its holdup

`tank01_two_feeds` balances a mixer at steady state: nothing accumulates.  This
case keeps the accumulation term and asks what the same tank does when one of
its feeds changes.  The tank starts at tank01's converged outlet (0.6 kmol/h
ethanol + 1.4 kmol/h water, 322.55 K, 1.013 bar), a DECLARED geometry
(vertical cylinder, 0.2 m diameter, 0.5 m high; level 0.25 m, holdup
6.70 kg) and a valve drain sized so the initial state is steady (outflow =
inflow = 0.5556 mol/s).  At 600 s the ethanol flow steps up by a third
(0.6 -> 0.8 kmol/h).

The golden at 6000 s: the inflow is **6.111e-4 kmol/s**<!--golden: kpi tank F_in_final-->, the
outflow has reached **6.105e-4 kmol/s**<!--golden: kpi tank F_out_final-->, the tank holds
**0.1210 kmol**<!--golden: kpi tank n_ethanol_final--> of ethanol and
**0.2118 kmol**<!--golden: kpi tank n_water_final--> of water (mole fraction of ethanol 0.364,
the inlet's), the level has risen from 0.25 to **0.357 m**<!--golden: kpi tank level_final-->
and the temperature has not moved (**322.55 K**<!--golden: kpi tank T_final-->).

## What it teaches

1. **The same tank, accumulation kept.**  d(holdup)/dt = in - out, per
   component.  The mixture is ideal as in tank01, so mixing neither heats nor
   cools; the temperature stays at the inlet's, which is itself the proof
   that the energy balance and the ideal-mixture hypothesis agree.
2. **Time constant = holdup / throughput.**  At the start the holdup is 6.70 kg
   (0.2534 kmol) and the throughput 0.5556 mol/s: 456 s.  The measured
   response is slower (63 % of the change in the ethanol held by about
   900 s after the step) because the drain is a valve: the level and so the
   holdup grow too, until the outflow matches the new inflow.  Read both on
   `trajectory.csv`.
3. **Closures.**  `balanceTrajectory.csv` and the KPI rows `balance` hold mass
   (relative 8e-9), the C, H, O element balances (worst 2.2e-8) and energy
   (relative 9e-11) of the whole run; they are in the golden.

## Hypotheses and a limit of the engine

* **One inlet.**  A `mixer` is not a dynamic type, so tank01's two feeds are
  SUMMED into one inlet (`0/feed` = the converged outlet of tank01); the step is on
  the ethanol component flow, which in tank01 is that of feed B.  The enthalpy
  of the two original feeds is carried by the inlet temperature.
* **Ideal liquid:** no heat of mixing (water + ethanol does release some; the
  catalogue's ethanol + water pairs do not carry `calorimetricFit`).
* The drain is an orifice valve (Cv 1.0997e-5 m2, opening 1): self-regulating,
  not a flow-controlled pump.  No controller closes a loop here, only the
  `Signal` that makes the disturbance.
