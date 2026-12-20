# rate02_arrhenius_ten_kelvin -- how much faster ten kelvin warmer?

A first-order Arrhenius law written in the case (`constant/reactions`,
`type expression`, Ea 50 kJ/mol, n-butane to isobutane) put on the rate-law
bench at four temperatures.  Read by the chapter `orders-of-magnitude` (step
"Rate and temperature").

| temperature | rate constant, kmol/(m3 s) |
|---|---|
| 298.15 K | **0.1739**<!--golden: diag arrhenius T298_k--> |
| 308.15 K | **0.3347**<!--golden: diag arrhenius T308_k--> |
| 600 K | **4438.1**<!--golden: diag arrhenius T600_k--> |
| 610 K | **5230.7**<!--golden: diag arrhenius T610_k--> |

The ratios are the law's own arithmetic on the rows: k(308.15)/k(298.15) =
1.92 and k(610)/k(600) = 1.18; both equal exp[(Ea/R)(1/T1 - 1/T2)].
The same activation energy gives "a rate doubles every ten kelvin" near room
temperature and far less where a plant runs: the rule of thumb is one point of
a surface in (T, Ea).

## Hypotheses and limits

* k0 (1e8 kmol/(m3 s)) is AUTHOR-SET and cancels in every ratio: the case
  measures how a rate moves with temperature, never how large it is.  The
  bench is a run of the law's own `exp()`: it adds a provenance line, not
  physics.
* The law is written on `x[...]` (the bench refuses `c[i]` by name: it forms
  no concentration) and the report unit must have the law's dimensions.
* The ratio holds for an elementary step with ONE activation energy; a
  mechanism with competing steps does not follow one Arrhenius line.
