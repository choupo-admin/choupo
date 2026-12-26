# diafilter04b: stage 2, constant-volume wash of the concentrate to 20 ppm of NaCl

Initial state: the final state of `diafilter04_peg_nacl_concentrate_wash`
(see its README for the chaining).  The same process in one run is
`diafilter05_peg_nacl_one_run`.  Same membrane, same `k_film`, `c_gel`,
sieving and area (declared once, in the stage-1 README).  `mode constantVolume`:
make-up water at the permeate rate, volume held.

## Result

* The NaCl mass fraction starts at 987 ppm and reaches 20 ppm at 10 318 s =
  2.866 h.  The case ends at 10 363 s (2.879 h), at 19.66 ppm.
* Diavolumes 3.932<!--golden: kpi retentate diavolumes-->; the make-up is 178.2<!--golden: kpi retentate V_permeated_m3 *1000--> L of water, 177.7<!--golden: kpi retentate m_diafiltrate_kg--> kg, booked as the
  named inlet `mass_kg_amend_in`.  The permeate has the same volume and weighs
  177.7<!--golden: kpi retentate m_permeated_kg--> kg: the 45 g more are the salt washed out.
* `washoutActual_NaCl` 0.019898<!--golden: kpi retentate washoutActual_NaCl--> against `washoutIdeal_NaCl` 0.019898<!--golden: kpi retentate washoutIdeal_NaCl-->: the hand law
  `exp(-(1-R)N)` is exact here, because the polymer sets the flux, the polymer
  does not leave, and so the rejection of the salt does not move.
* The volume is held at 45.31<!--golden: kpi retentate V_final_m3 *1000--> L, the volume `diafilter04` ended at.  Mass and
  every element close to round-off.

## Hand check

`N = ln(50)/(1 - R_s)`.  With the declared sieving 0.99 (`R_s = 0.01`) that is
3.952 diavolumes, and the hand time is `N V_r/(A k)` = 2.893 h (V_r 45.305 L,
`J = 12.2` L/(m2 h)).  The engine needs 3.915 diavolumes and 2.866 h, 0.9 %
less, for two reasons:

* The rejection against the BULK is 0.0037<!--golden: kpi retentate R_final_NaCl-->, not 0.01.  The sieving is declared at
  the wall, and the film makes the wall richer in salt than the bulk:
  `R_obs = R/(R + (1 - R) exp(J/k))` = 0.01/(0.01 + 0.99 x 2.719) = 0.0037.
  That takes 0.6 %.
* The wash starts at 987 ppm, not 1000: the salt per liter is almost the same in
  the concentrate and in the charge, and the concentrate is denser.  That takes
  0.3 %.

Total time to 20 ppm: 5.135 h + 2.866 h = 8.00 h, against the limit of 8 h.
