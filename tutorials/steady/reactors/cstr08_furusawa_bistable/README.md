# cstr08_furusawa_bistable — one reactor, three possible temperatures

Propylene oxide reacts with water to give propylene glycol in an insulated stirred tank of 1.27 L. The feed
enters at 284.3 K. The rate law is the one measured by Furusawa, Nishimura and Miyauchi (1969). At which
temperature does the reactor work?

At any of **3**<!--golden: kpi reactor steadyStates--> temperatures: 292.5 K, 302.4 K or 336.8 K<!--golden: kpi reactor T_out-->. The feed, the volume and the insulation are the same
in all of them.

## What to look at

* **Cold and almost idle, or hot and nearly complete.** At 292.5 K only 14 % of the oxide reacts; at 336.8 K, 91
  %. The log lists the three temperatures.
* **Two curves, three crossings.** The heat released grows with temperature like an S and then stops, because
  the oxide runs out. The heat carried away by the liquid is almost a straight line. They can cross three times.
* **The middle state does not last.** There a small rise in temperature releases more heat than the flow
  removes, so the reactor runs away to the hot state; a small fall sends it to the cold one.
* **The start decides.** The case reports the state nearest to `T_guess`, 340 K. A real reactor chooses in the
  same way, by how it was started.

## The number to check

The hot state must satisfy both balances. With k = 0.009834<!--golden: kpi reactor k_hydration_PO--> 1/s at 336.8 K and a residence time of 987.9 s<!--golden: kpi reactor tau_s-->:

    mole balance     X = kτ/(1 + kτ) = 9.715/10.715      = 0.907
    energy balance   full conversion would heat by 57.9 K (log: 342.2 K)
                     0.907 × 57.9                        = 52.5 K

The run prints a rise of 52.5 K<!--golden: kpi reactor dT_rise-->.

## What to try

With `T_guess` changed to 290 the same reactor reports the cold state, with 0.000394 mol/s of reaction instead
of 0.00252. With the feed at 278 K instead of 284.3 K only one state is left, the cold one: the hot state has
gone.

First case of reactor multiplicity; `cstr06_jacketed` follows, with a coolant. Read by the EduTools chapter
"Multiple steady states of an adiabatic CSTR (Van Heerden)". The rate law is measured, but the result does not
reproduce the experiment: at this residence time the authors saw only the cold state. The model releases about
24 % more heat than they measured, because it takes the liquid as ideal.
