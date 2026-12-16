# packedAbsorber95_refusal_reactive_film_slow_regime -- the reactive film refuses the slow regime

The scrubber of `packedAbsorber05_CO2_NaOH_reactive` (0.3 m, 3 m of 25 mm metal Pall rings, `interface reactiveFilm;`)
fed with a liquor of 1e-4 mol/kg NaOH and a gas of 0.01 mol % CO2 in N2.  The pseudo-first-order constant
k' = k_f c_OH is then about 1 s^-1: the reaction does not complete inside the film (Ha = sqrt(k' D)/k_L about 0.15)
and the liquid holdup cannot keep the bulk at equilibrium either (Da_b = k' h_L/(k_L a_e) about 2).

## Key result

The run exits 2 and prints, at the first cell, "`interface reactiveFilm;` refused at cell 1 of 20" with
"Ha = 0.1549 < 3 AND Da_b = k' h_L / (k_L a_e) = 2.112 < 10".  No number is produced.

## What it shows

The column's bulk is at FULL chemical equilibrium and only the film holds CO2aq + OH- -> HCO3- kinetic
(Theory Guide `sec:reactiveFilmColumn`).  In the slow regime unreacted CO2aq would accumulate in the holdup, which
this unit does not represent, so the hypothesis is checked in EVERY cell and refused with both numbers.  The bound
10 on Da_b is a declared modelling bound, printed with its reason.
