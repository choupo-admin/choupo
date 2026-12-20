# boil01_binary_isobaric_charge — a mixture boils over a range of temperature

`choupoProps` on benzene and toluene (ideal gamma-phi, Raoult declared, the package of `flash01`).
One mole under a piston at 101 325 Pa is a CLOSED charge: its overall composition never changes.

* `bub<NN>`, `dew<NN>` (`flashSpec` pair `PVF`, vapour fraction 0 and 1): the first bubble and the
  last drop for the charges 0.1 ... 0.9 benzene (NN = 10 ... 90): the two lines of the T-x-y lens.
* `vf<NN>_<FF>` (`PVF`, 0.25, 0.5, 0.75) for the charges 0.3, 0.5 and 0.7.
* `sub<NN>`, `sup<NN>` (`flashSpec` pair `PH`, `H` typed): the charge 6 000 J/mol below the
  first bubble and above the last drop.

## The lesson

1. The 0.5 charge starts to boil at **365.27 K**<!--golden: diag bub50 T--> with a first bubble
   of **0.7136**<!--golden: diag bub50 y_benzene--> benzene, and the last drop forms at
   **371.92 K**<!--golden: diag dew50 T--> with a liquid of **0.2910**<!--golden: diag dew50 x_benzene-->
   benzene: the first bubble is richer in benzene than the charge, the last drop poorer.
2. Halfway (vapour fraction 0.5) the charge is at **368.64 K**<!--golden: diag vf50_50 T-->.
3. The heat from the first bubble to the last drop is the difference of the two enthalpies of the
   charge, **74 437 J/mol**<!--golden: diag dew50 H--> less **40 666.5 J/mol**<!--golden: diag bub50 H-->
   (the piston's work is inside `H` at constant pressure).
4. The lever rule `z = (1 - V/F) x + (V/F) y` is the page's arithmetic on the rows.

## What to try

Read the rows of `expected`: `T`, `H`, `x_benzene` and `y_benzene` of every `bub*`, `dew*` and `vf*`
row.  The EduTool `thermo-experiments` (Experiment 4) runs this case live.

## Limits

Equilibrium at every state; both phases uniform; a nearly ideal pair (a pair with an azeotrope has
a composition at which the range is zero).
