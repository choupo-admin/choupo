# column29b_two_liquid_stages -- the same column, carrying its two liquids

Water + 1-butanol (50/50, 100 kmol/h feed at 340 K, 1 atm) in a 15-stage
column: feed on stage 8, R = 3, distillate 50 kmol/h, `condenser { type
partial; }`, `liquidPhases two;`, `model fullMESH;`, UNIQUAC liquid with an
ideal-gas vapour.  It is the converging twin of `column29_refused_two_liquids`
(same column, one liquid per stage, refused by name).

## What happens

The one-liquid profile seeds a tangent-plane test that puts 12 stages in the
split set; each carries explicit liquid-II and lever-fraction unknowns and the
equal-activity rows, converged by the Newton on the padded system (iso-activity
3e-10, lever rule 0, beta 0.51 to 0.92).  Every split stage sits on the
heteroazeotrope (367.75 K, vapour 0.811 water).  A total condenser would leave
a two-liquid condensate and stays refused.

## Which model

The case ships `model fullMESH;`, the rigorous answer: the reboiler duty
(2493.47 kW) closes the reboiler's envelope on the solver's stage traffic
(2493.47 kW).  Under `model simultaneous;` (constant molar overflow seed of the
same equations) the column also converges, but its reboiler is 2493.47 kW
against an envelope of 2621.60 kW (5 % apart); the gate runs both.

## The data

The UNIQUAC pair is the case's own record in `constant/parameters/UNIQUAC/`:
Winkelman, Kraai and Heeres, *Fluid Phase Equilibria* 284 (2009) 71-79,
doi 10.1016/j.fluid.2009.06.013, Table 2, p. 73.

## How it is held

`bin/curate/check_column_two_liquid.py` (both models, private copies) and
`bin/curate/check_column_analytic_jacobian.py` (the `simultaneous` assembler's
Jacobian against finite differences, on a private copy pinned to
`simultaneous`).
