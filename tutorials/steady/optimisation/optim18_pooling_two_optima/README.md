# optim18_pooling_two_optima -- one pool, two blended products, two answers

<!-- tutorials-guide: card -->

A pooling problem on two real hydrocarbons.  Three feeds, one pool, two
blended products with a quality limit each, a bypass.  The problem is not
convex: the quality of the pool times the flow sent on is the product of two
unknowns.  The optimiser (`method sqp;`, the engine's own KKT certificate)
reaches DIFFERENT answers from different starts, and each one is certified.
This case is the first start; `optim19_pooling_two_optima_start2` is the
same problem from the second.

## The plant

```
 A (4 % toluene)  --\
                     [pool] --[splitP]--> pX --\
 B (1 % toluene)  --/                          [blendX] --> X
                              \--> pY --\     /
 C (2.5 %), bypass --[splitC]--> cX -----+---+
                              \--> cY --[blendY] --> Y
 KX, KY: carrier stream of pure benzene on each blender
```

Benzene is the carrier and TOLUENE plays the part of the quality that is
limited (the part sulfur plays in a refinery blend: the limit is on the mole
fraction of the tracked component).  The analogy is only that: no species of
this case is sulfur, and a limit in mole per cent of toluene is not a limit in
weight per cent of sulfur.

| item | value |
|---|---|
| feed quality A, B, C (mole fraction toluene) | 0.04, 0.01, 0.025 |
| price of a kmol, feeds A, B, C | 5, 14, 9 |
| price of a kmol, products X, Y | 8, 14 |
| limit on toluene in X, Y | 0.03, 0.015 |
| demand (upper bound) X, Y | 120, 160 kmol/h |

The profit is the revenue of X and Y less the cost of A, B and C, each a price
times a flow in kmol/h (`weightedSum`, `sense maximise`).  Seven variables: the
three feed flows (0 to 300 kmol/h) and four split shares (0 to 1).

## The carrier stream

Each blender has one more inlet, `KX` and `KY`: a NAMED carrier of pure
benzene, 0.001 kmol/h each.  Without it a product that receives nothing is an
empty stream, whose composition is undefined: a limit on its mole fraction is
refused by name.
With it no product is ever empty, so the mole fraction of a product is always
defined and the optimiser can walk through the corner where one product
receives only a carrier.  The carrier is an input of the case (`0/KX`, `0/KY`)
and is priced as part of the products it leaves in: it moves the profit by
well under a tenth of a per cent (measured below).

## The first start: feeds at 50 kmol/h, every share one half

CONVERGED, KKT certificate satisfied.  The feeds end at A =
**0.0000**<!--golden: stream A F *3600--> kmol/h, B =
**106.6650**<!--golden: stream B F *3600--> kmol/h and C =
**53.3340**<!--golden: stream C F *3600--> kmol/h; Y receives everything
(160.0000<!--golden: stream Y F *3600--> kmol/h) and X only its carrier
(0.0010<!--golden: stream X F *3600--> kmol/h).  The pool is pure B, so its
quality is that of B.  Y sits on both of its limits (toluene 0.015 and demand
160), which are the two active constraints.

By the balance (the page's arithmetic, recomputed from the flows above):
toluene in Y = 106.665 x 0.01 + 53.334 x 0.025 = 2.40 kmol/h = 0.015 x 160.
Profit = 14 x 160.000 + 8 x 0.001 - 14 x 106.665 - 9 x 53.334 = 266.69
money per hour, equal to the engine's `best objective` (266.692, the sum of
price x flow in `bin/curate/c1012_pooling_runs.py` agrees to 1e-6).

The two multipliers read as prices, and can be checked by hand:

* `Y.F <= 160`: 6000 per kmol/s = 1.667 per kmol/h.  One more kmol/h of Y
  sells at 14 and is made of two thirds B and one third C at 14 and 9:
  14 - (2/3 x 14 + 1/3 x 9) = 1.667.
* `Y.x_toluene <= 0.015`: 53 334 per unit mole fraction.  Allowing more
  toluene lets 10 667 kmol/h per unit of limit move from B (1 %) to C (2.5 %)
  at a saving of 14 - 9 = 5 each: 5 x 160 / 0.015 = 53 333.

## What a golden pins here, and what it cannot

The golden (`expected`) pins the streams of the answer and the closures of
every blender.  The engine's result file carries no optimisation block today,
so the objective, the multipliers and the five certificate numbers are NOT
golden rows: they are the printed lines of the run and the recorded file
`gui/src/case/poolingRuns.json` (generator `bin/curate/c1012_pooling_runs.py`,
`--check` in the build stage).  Request E3 of C1012 (an `optimisation` block
in the result JSON) would make them rows.  Streams that are zero at the
optimum carry an absolute band (`abs:1e-9`) in `expected`, because a relative
band on round-off is not a claim.

## Measured before the case was fixed (S0, C1012)

The carrier size, from the recorded runs (both starts, CONVERGED each time,
KKT certificate each time; objective in money per hour):

| carrier per blender, kmol/h | first start | second start |
|---|---|---|
| 1e-2 | 266.920 | 40.372 |
| 1e-3 (shipped) | 266.692 | 40.037 |
| 1e-4 | 266.669 | 40.004 |

All three certify both optima; the shipped size is the middle one.  The
profit of the pure problem (no carrier) is 266.667 = 800/3 and 40.000 by
hand; the carrier adds its own revenue and nothing else.

Starts that end in the active-set QP's refusal.  From the second start's
neighbourhood with a sliver sent to Y (shares 0.95/0.05 on A 40, B 0, C 80, and
0.90/0.10 on A 60, B 0, C 60) the run ends `stopped (QP subproblem failed:
activeSetQP: active-set did not settle within 200 working-set changes
(possible cycling or ill-conditioned QP))`, after the first trace row, with
25 simulator runs, `returned point is INFEASIBLE`.  The engine prints no
working-set history, only that sentence and the one iteration row before it,
so the sequence of working sets is NOT recorded here: it needs an engine
print (request E12).  A stopped run is recorded as stopped, with no objective
and no point: its `best objective` line is an iterate that violates a
constraint (request E9), and "the best of N starts" is taken over CONVERGED
runs only.

## What to do

1. Run this case (`runCase optim18_pooling_two_optima`) and read the
   multipliers, then check them by hand as above.
2. Run `optim19_pooling_two_optima_start2`: a different point, a different
   profit, also certified.
3. Edit the `initial` values of either case (for example the shares 0.95/0.05
   above) and see what the active-set QP does.  The engine certifies each run
   it converges and says nothing about the points it did not visit.

## Source

The problem CLASS (pooling: a pool of blended feeds whose quality is a
variable, so the quality limits of the products are bilinear) is due to
Haverly, C. A., "Studies of the behavior of recursion for the pooling
problem", ACM SIGMAP Bulletin 25 (1978) 19-28.  The instance here is
Choupo's own (its own feeds, prices and limits); no number of Haverly's
instance is used.
