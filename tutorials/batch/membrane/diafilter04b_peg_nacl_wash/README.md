# diafilter04b: stage 2, constant-volume wash of the concentrate to 20 ppm of NaCl

Initial state: the final state of `diafilter04_peg_nacl_concentrate_wash`
(see its README for the chaining).  Same membrane, same `k_film`, `c_gel`,
sieving and area (declared once, in the stage-1 README).  `mode constantVolume`:
make-up water at the permeate rate, volume held.

## Result

* Run until the NaCl mass fraction reaches 20 ppm: 10 363 s = 2.879 h (the
  case ends there; 10 320 s gives 20.32 ppm, 10 380 s gives 19.87 ppm).
* Diavolumes 3.931; diafiltration volume 174.9 L (`V_permeated`), made up as
  the named inlet (`mass_kg_amend_in` 177.9 kg).
* `washoutActual_NaCl` 0.019902 against `washoutIdeal_NaCl` 0.019917: the
  hand law `exp(-(1-R)N)` holds to 0.07 %.
* Closures: mass 2.7e-14, worst element 2.7e-14 (inside 1e-9); volume constant.

## Hand check

`N = ln(50)/(1 - R_s)`.  With the declared sieving 0.99 (`R_s = 0.01`) the hand
time is `N V_r/(A k)` = 2.893 h (V_r 45.30 L, `J = 12.2` LMH).  The engine
takes 2.879 h (-0.5 %).  The cause is traced to two engine numbers: the
observed rejection is 0.00377, not 0.01 (the engine's own `R_obs_NaCl`; its
origin was not isolated here), so N is 3.931 instead of 3.952; and the two
stages see different volumes (stage 1 closes its volume on the density of
the INITIAL holdup, 45.30 L; stage 2 prices the density of the concentrate,
44.49 L, so `C` is 112.4 g/L and `J` 11.98 L/(m2 h)); the volume ratio and the
flux ratio cancel (44.49/11.98 = 3.714; 45.30/12.2 = 3.713).  Total process
time: 5.135 h + 2.879 h = 8.01 h against the limit of 8 h.
