# optim22_pooling_limits_in_flows -- the pooling problem with its quality limits written as balances

<!-- tutorials-guide: card -->

The problem of `optim18_pooling_two_optima` (three feeds, one pool, a bypass,
two products with a limit on toluene) without its two carrier streams.

## What is new against `optim18`

A limit on a mole fraction needs a product: an empty stream has no
composition, so `optim18` keeps a trickle of benzene on each blender.  Here
the same limit is a balance,

    (toluene in X, kg/h)  -  0.03 x 92.141 x (flow of X, kmol/h)  <=  0

written with `terms ( ... ); atMost 0;` in `system/outerDict`.  It says the
same for every product that exists, and an empty product satisfies it.  A
blender with nothing coming in gives an empty product.  The two shares of each
splitter are one unknown (`complement`).

## By hand

| | the blend at its limit | profit per kmol | at full demand |
|---|---|---|---|
| Y | 2/3 of B, 1/3 of C (1.5 %) | 14 - 37/3 = 5/3 | 160 x 5/3 = 266.67 |
| X | 1/3 of A, 2/3 of C (3 %) | 8 - 23/3 = 1/3 | 120 x 1/3 = 40 |

The case takes **106.67**<!--golden: stream B F *3600--> kmol/h of B and
**53.33**<!--golden: stream C F *3600--> of C, all for Y:
**160.00**<!--golden: stream Y F *3600--> kmol/h, the first row.

## Three answers, each with its optimality conditions satisfied

| start: A, B, C (kmol/h), sPX, sCX | the answer | profit |
|---|---|---|
| 10, 90, 90, 0.1, 0.1 | the blend for Y | 266.67 |
| 40, 0, 80, 1, 1 | the blend for X | 40 |
| 50, 50, 50, 0.5, 0.5 | make nothing | 0 |

With every share at one half both products get the same blend, which must meet
the limit of Y.  The cheapest costs 12.33 per kmol and sells for 11 on
average, so the best flow is zero, and at zero flow the shares do not matter.
Some starts stop without an answer (A 100, B 100, C 0, shares 0.5).

## What to do

1. Run the three starts of the table.
2. Replace `kpi Y.F; atMost 160 kmol/h;` by `equals 100 kmol/h`.  Read the line
   `d(objective)/d(Y.F ...)`, divide it by 3600 and compare it with 5/3.
3. Put `kpi X.F; equals 20 kmol/h` in place of the limit on X.  Predict the
   sign of its price before you run.
