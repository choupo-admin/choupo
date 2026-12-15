# flashSpec04_benzene_toluene_bubble_dew -- the first bubble and the last drop

A liquid of 50 mol % benzene and 50 mol % toluene at 101 325 Pa on the ideal
gamma-phi package (Raoult's law declared, the vapour an ideal gas).  The flash
specified by the pair (P, vapour fraction) asks for the temperature at which the
fraction is 0, 1 and 1/2, three states of ONE feed at ONE pressure.

The golden: the first bubble forms at **365.266 K**<!--golden: diag bubble T--> and
its vapour is **0.7136**<!--golden: diag bubble y_benzene--> benzene; the last
drop of liquid disappears at **371.924 K**<!--golden: diag dew T--> and that liquid is
**0.2910**<!--golden: diag dew x_benzene--> benzene; at a vapour fraction of one half the
temperature is **368.640 K**<!--golden: diag between T-->, the liquid
**0.3892**<!--golden: diag between x_benzene--> and the vapour
**0.6108**<!--golden: diag between y_benzene--> benzene.

## What it teaches

A mixture of two components in two phases has two free intensive variables
(the phase rule, F = C - Pi + 2 = 2): the pressure is given, and one more number
names the state, here the vapour fraction.  The temperature is then a consequence,
and between the bubble and the dew temperature it moves while the two
compositions slide along the two curves, the pair (x, y) at one temperature being
the ends of a tie line.  The state at 370 K of `flash01_benzene_toluene` lies
between the two temperatures printed here.

## Hypotheses

* Ideal liquid (gamma = 1) and ideal-gas vapour: K_i = Psat_i / P.
* The Antoine law of benzene is extrapolated above its declared range
  (287.7 to 354.07 K); the run announces it, and the same extrapolation is in
  `flash01_benzene_toluene`.
