# gibbs10_ammonia_fugacity — ammonia at 200 bar is not an ideal gas

Nitrogen and hydrogen in the proportion 1 to 3 are brought to equilibrium with ammonia at 700 K and
200 bar. The gas follows the Soave-Redlich-Kwong equation of state, so each species enters with its
fugacity and not with its partial pressure. How much ammonia forms?

The outlet has **32.4 %**<!--golden: kpi ammonia y_NH3 *100--> ammonia. An ideal gas would give 30.0 %.

## What to look at

* **The gas shrinks.** One kmol/h enters and 0.755<!--golden: kpi ammonia F_out_kmol_h--> kmol/h leaves: four molecules become two. This is
  why pressure helps.
* **Fugacity helps too.** At 200 bar ammonia attracts itself and "feels" less than its partial
  pressure, while hydrogen feels more. Equilibrium moves to the side of ammonia.
* **Heat comes out**: 3.68 kW<!--golden: kpi ammonia Q_kW *-1-->. The reactor of a real plant spends much of its design on removing it.

## The number to check

The atoms fix the composition once the outlet flow is known. For 1 kmol/h of feed, each kmol of
ammonia formed reduces the total by one kmol:

    ammonia  = 1 − 0.7554        = 0.2446 kmol/h
    y(NH3)   = 0.2446 / 0.7554   = 0.324
    y(N2)    = (0.25 − 0.2446/2) / 0.7554 = 0.169

The run prints 0.3239<!--golden: kpi ammonia y_NH3--> and 0.1690<!--golden: kpi ammonia y_N2-->.

## What to try

With `SRK` changed to `idealGas` in `constant/thermoPhysPropDict` the ammonia falls to 30.0 %. With
the pressure at 100 bar it is 20.6 %, and at 10 bar only 2.9 %. With the temperature at 600 K it
rises to 60.3 %; a real reactor stays hotter because the catalyst needs it.

Before it in the Gibbs series, `gibbs11_carbon_deposition` (a pure solid); after it,
`gibbs05_adiabatic_flame` (an energy balance). Read by the EduTools chapters "Gibbs reactor and
approach to equilibrium" and "Equilibrium composition maps and the temperature approach". The
equation of state is used without fitted interaction constants, and no measured equilibrium is
compared in this case.
