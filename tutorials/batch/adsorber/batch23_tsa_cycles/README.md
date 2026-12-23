# batch23_tsa_cycles — three temperature-swing cycles, not yet repeating

An adiabatic bed of zeolite 13X (0.5 m, 0.01 m²) removes CO2 from helium. Each cycle lasts 7200 s:
3600 s of cold feed (15 % CO2, 298.15 K), then 3600 s of hot, clean purge gas (400 K). After three
cycles, does the bed return to the same state at the end of each cycle?

**Not yet**: at the end of the third cycle 0.1746 mol/kg<!--golden: kpi bed qbar_CO2_final --> of CO2 is left on the solid, and the state
still differs from that of the previous cycle by 2.07 %<!--golden: kpi campaign css_relative_change *100-->, against a declared tolerance of 0.1 %.

## What to look at

* **The heat of adsorption cuts the bed short.** In the first load the outlet passes 5 % of the feed
  at 771 s<!--golden: kpi bed t_breakthrough_5pct_CO2-->. An isothermal bed would hold until about 3042 s<!--golden: kpi bed t_stoichiometric_CO2-->. A warm solid holds less.
* **The purge does not finish.** Column `bed.qbar_CO2` of `trajectory.csv` reads 0.309, 0.240 and
  0.175 mol/kg at 7200, 14400 and 21600 s.
* **The swing is what the bed is paid for.** In the third cycle the load brings the mean loading to
  0.842 mol/kg and the purge takes it down to 0.175: more leaves than entered, so the cycle is still
  drifting.

## The number to check

The isothermal, stoichiometric time that the real bed misses by so much:

    c_in = 0.15 × 10^5 / (8.3145 × 298.15)        = 6.051 mol/m3
    q*   = 5 × 9 × 0.15 / (1 + 9 × 0.15)         = 2.872 mol/kg
    t_st = (L/u)(ε + rho_b q*/c_in) = 10 (0.4 + 640 × 2.872/6.051) = 3042 s

The run prints 3042.0 s<!--golden: kpi bed t_stoichiometric_CO2-->.

## What to try

With `repeat` changed to 6 (and `endTime` to 43200 s) the loading at the end of the cycles settles
at 0.167 mol/kg from the fourth cycle on, and the log reports the cyclic steady state as converged.
With the purge at 450 K instead of 400 K the bed is left cleaner, 0.093 mol/kg after three cycles.

Before it, `batch21_tsa_hot_purge` (one hot purge); after it, `batch24_tsa_until_css` (cycles until
the state repeats). Read by the EduTools chapters "Adsorption as an operation" and "Scale-up of a
fixed-bed adsorber". The isotherm is a teaching set, not design data.
