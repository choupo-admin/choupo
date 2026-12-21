# optim19_pooling_two_optima_start2 -- the same pooling problem from a second start

<!-- tutorials-guide: card -->

The problem, the prices, the limits and the carrier streams are those of
`optim18_pooling_two_optima` (read its README first).  Only the `initial`
values differ: A 40, B 0, C 80 kmol/h and every share to product X.

CONVERGED, KKT certificate satisfied, at a DIFFERENT point.  The blend now
goes to X: A = **40.0017**<!--golden: stream A F *3600--> kmol/h and C =
**79.9988**<!--golden: stream C F *3600--> kmol/h, X =
**120.0000**<!--golden: stream X F *3600--> kmol/h (the demand limit), B =
**0.0000**<!--golden: stream B F *3600--> kmol/h; Y receives only a carrier
and a sliver of the bypass (0.0025<!--golden: stream Y F *3600--> kmol/h).

By the balance: toluene in X = 40.0017 x 0.04 + 79.9988 x 0.025 = 3.60 kmol/h
= 0.03 x 120.  Profit = 8 x 120.000 + 14 x 0.0025 - 5 x 40.0017 - 9 x 79.9988
= 40.04 money per hour, against 266.69 of the first start: the engine
certified both and ranks neither; the better one is known here only because
two runs were made.  The active constraints are the toluene limit of X (32 000
per unit mole fraction) and the demand limit of X (1200 per kmol/s = 0.333 per
kmol/h: 8 less the mean cost 5 x 1/3 + 9 x 2/3 = 7.667).  The limit on Y is
also active with a multiplier of 1.35, because Y holds only the carrier and
a sliver of the bypass.

The objective, the multipliers and the certificate numbers are in the run's
printed lines and in `gui/src/case/poolingRuns.json`, not in `expected` (see
the README of the first case); the streams and the closures are.

Source of the problem class: Haverly (1978), see the first case.
