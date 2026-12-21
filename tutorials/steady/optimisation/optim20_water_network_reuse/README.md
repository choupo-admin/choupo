# optim20_water_network_reuse -- three water-using operations, reuse, minimum fresh water

<!-- tutorials-guide: card -->

A water network with a FIXED CONTAMINANT LOAD.  Three operations (A, B, C)
each take water in, add a fixed amount of one contaminant (phenol, dissolved
in water) and send the water out; each has a limit on the mole fraction of
contaminant at its outlet and, for B, at its inlet.  Fresh water is clean.
The outlet of one operation can be reused as the inlet water of another, so
less fresh water is needed.  The optimiser (`method sqp;`) finds the least
fresh water; the chapter `water-network` compares it with the target that the
page computes from the same declared numbers.

## The network

```
 WA --[opA]--> oA --[spA]--> aB --\
  LA ---^               \          [inB]--> iB --[opB]--> oB   (discharge)
                         \     WB --/          LB ---^
                          \--> aC --[opC]--> oC               (discharge)
                                   LC ---^
```

Each operation is a mixer of its water inlet with a NAMED load stream
(`0/LA`, `0/LB`, `0/LC`: pure phenol, kmol/h, the contaminant the operation
puts into the water).  The load is a declared input of the case, so the mass
the operation adds is a named stream and not an assumption hidden in a unit.

| operation | inlet limit (mole ppm) | outlet limit (mole ppm) | load, kmol/h |
|---|---|---|---|
| A | 0 (fresh water) | 100 | 0.0020 |
| B | 50 | 150 | 0.0030 |
| C | 100 (a branch of the outlet of A) | 400 | 0.0030 |

Contaminant, limits and loads are the case's own (a teaching exhibit; no
published instance is used).  Water is the carrier; concentrations are mole
fractions of phenol, in parts per million.

## The answer

CONVERGED, KKT certificate satisfied (three active outlet limits).  Fresh
water to A is **19.9980**<!--golden: stream WA F *3600--> kmol/h and to B
**16.6623**<!--golden: stream WB F *3600--> kmol/h.  The outlets of B and C are
the discharges (**26.6693**<!--golden: stream oB F *3600--> and
**9.9990**<!--golden: stream oC F *3600--> kmol/h).

Mass closure by the named streams (the page's sum of the golden rows): water
and phenol in, 19.998 + 16.662 + 0.0020 + 0.0030 + 0.0030, equals the two
discharges, 26.669 + 9.999 (the golden mass balance closes at 100 %).  The
no-reuse flow, every operation at its own limiting flow, is 60 kmol/h
(page arithmetic of `bin/curate/c1012_water_target.py`).

## What a golden pins here, and what it cannot

The golden pins the streams of the answer and the closures.  The engine's
result file carries no optimisation block (request E3), so the objective and
the multipliers are printed lines of the run, not golden rows.  The splitter
fraction is a ratio of two weights (`fractions ( $rAB $rAC )`, `rAC` a declared constant), a parametrisation
that keeps every share inside the bounds.

## Not built here

Regeneration (a unit that removes a declared fraction of the contaminant, so
that cleaned water is reused) is not part of this case: no shipped unit
states a declared recovery on a liquid stream without a physical model (design
request E10 of C1012).  The chapter says so and shows no regeneration number.

## What to do

1. Run the case and read the three active constraints.
2. Change a limit in `system/outerDict` and see which operation sets the pinch.
3. Add fresh water to C in `flowsheetDict` and see what the optimiser does.
