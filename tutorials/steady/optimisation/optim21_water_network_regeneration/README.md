# optim21_water_network_regeneration -- the same three operations, with a used water cleaned and used again

<!-- tutorials-guide: card -->

The three water-using operations of `optim20_water_network_reuse` (same
phenol loads, same limits) with a REGENERATION step between them: part of the
used water loses 90 % of its phenol and is used again.  The optimiser chooses
the three fresh waters and the three splits.

## What is new against the reuse case

| | reuse (`optim20`) | regeneration (this case) |
|---|---|---|
| used water of A | to B or to C, as it is | to B, to C, or cleaned and then to B |
| used water of B | discharged | discharged or reused in C |
| the bill | fresh water | fresh water + 0.2 per kmol treated |
| the limits | mole fractions | balances (`terms`), so a branch may carry nothing |
| the splits | two weights | one unknown each (`complement`) |

The regeneration is a `declaredSeparator`: the 90 % is written by the case, no
equipment stands behind it, and the phenol leaves in the stream `removed`.

## By hand

Operation A must take clean water and may leave at 100 ppm (parts per million,
mole basis): 0.0020 / 100e-6 = 20 kmol/h.  Send all of it to regeneration: it
comes back at 10 ppm.  In B it may pick up phenol until 150 ppm:

    (0.0002 + 0.0030) / 150e-6 = 21.33 kmol/h,  so B asks 1.33 of fresh water.

C needs 0.0030 / (400 - 100)e-6 = 10 kmol/h at 100 ppm: two parts of B's outlet
at 150 ppm and one part of fresh water, 3.33 kmol/h.  In all
20 + 1.33 + 3.33 = 24.67 kmol/h, where reuse alone needs 36.67.

The run gives **19.998**<!--golden: stream WA F *3600--> to A,
**1.332**<!--golden: stream WB F *3600--> to B and
**3.332**<!--golden: stream WC F *3600--> to C.  They are a little below the
hand figures because the engine's mole fraction counts the phenol in the
stream.  The regeneration takes **20.000**<!--golden: stream aR F *3600-->
kmol/h and removes **0.0018**<!--golden: stream removed F *3600--> of phenol.

## When it pays

Each kmol treated loses 90 ppm of phenol, and B needs 90 / 150 = 0.6 kmol less
fresh water for it.  So regeneration pays while treating a kmol costs less than
0.6 kmol of fresh water.  The case takes 0.2, a figure of its own.

## What to do

1. Change the weight of `aR.F` in `system/outerDict` to 0.7 and read the
   flow sent to regeneration.
2. Change the removal from 0.90 to 0.50 and predict the new fresh water.
3. Start from WA 30, WB 30, WC 10, sAB 0.2, sXC 1, sBC 1.  The run converges, its
   optimality conditions hold, and the bill is 36.00 instead of 28.66.  Discharge
   half of the water of B and give B 10 kmol/h less fresh water, by hand: what
   happens to the total, and what does that say about the point?
