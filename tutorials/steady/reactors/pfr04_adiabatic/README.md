# pfr04_adiabatic — the temperature is a result

Ethanol and acetic acid (0.5 kmol/h of each) enter a tubular reactor of 5 L at 350 K and form ethyl
acetate and water. The wall is insulated, so the heat of reaction stays in the liquid. How far does
the reaction go, and how warm does the liquid leave?

It leaves at **359.4 K**<!--golden: kpi reactor T_out-->, 9.4 K<!--golden: kpi reactor dT_rise--> warmer, with 77.6 % of the ethanol converted.

## What to look at

* **Two profiles rise together.** Along the tube (reactor profile in the results) composition and
  temperature move side by side. The hottest point is the outlet, as always when nothing is cooled.
* **Heat speeds up the reaction.** At constant temperature the same tube would convert 64.3 %. Nine
  degrees nearly double the rate constant.
* **The brake is the reactant.** The reaction warms itself, but the ethanol runs out, so the
  temperature cannot rise without end.
* **No heat crosses the wall**: the energy report closes with zero duty.

## The number to check

The rate constant at the inlet, and what it would give at constant temperature with a residence time
of 288.3 s<!--golden: kpi reactor tau_s-->:

    k(350 K)     = 10^8 exp(−70000 / (8.3145 × 350))  = 0.003575 1/s
    isothermal   X = 1 − exp(−0.003575 × 288.3)       = 0.643
    k(359.4 K)   = 0.00671 1/s, if the whole tube were that warm:  X = 0.855

The run prints k = 0.003575<!--golden: kpi reactor k_esterification_etac--> 1/s, and its conversion, 0.776, lies between the two limits, as it must.

## What to try

With `V_R` changed to 0.020 m³ the reaction is complete and the rise stops at 12.3 K, the adiabatic
limit of this mixture. With the feed at 370 K instead of 350 K the same 5 L give 99.9 %.

Before it, `pfr01_first_order` (the same tube at constant temperature). Read by the EduTools chapter
"Mole and energy balances of a chemical reactor". The kinetics are illustrative and take the
reaction as irreversible; a real esterification stops at an equilibrium. The heat of reaction is
small, so the effect here is mild.
