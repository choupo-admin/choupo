# column23_extractive_ethanol_water_glycol -- breaking the ethanol/water azeotrope with a solvent

100 kmol/h of **85/15 ethanol/water** (liquid, 345 K, 1.01325 bar) goes to a
40-stage extractive column; **ethylene glycol** (120 kmol/h of recycle plus a
0.5 kmol/h make-up) is fed on stage 3, the mixture on stage 28. The glycol
leaves with the water at the bottom, a 20-stage recovery column takes the
water off the top, and the glycol (cooled to 360 K) goes back. Ethanol comes
off the top at **x = 0.9986**, above the azeotrope (0.885 on this NRTL record,
0.894 measured).

## The lesson

1. **The azeotrope is a ceiling the solvent removes.** The same column with no
   glycol reaches x_D = 0.8714 at R = 3 and 0.8827 at R = 6 and stops; with
   120 kmol/h of glycol it delivers 0.9937 at R = 3 (scratch runs, 75 kmol/h
   of distillate; see the flowsheetDict header).
2. **A fixed make-up fixes the sum of the two distillate rates.** The loop has
   no steady state unless D1 + D2 = feed + make-up. With D2 = 15 the tear grew
   by 0.5 kmol/h per iteration and Wegstein never converged.
3. Closures printed by the run: mass 100.000 %, elements 0.0000 %, plant first
   law 3.6e-12 kW; recycle converged in 3 Wegstein iterations.

Scheme: Seader, Henley & Roper, *Separation Process Principles*, 4th ed.,
Sec. 11.2. Nothing is validated against a measured plant; the glycol pairs are
auto-promoted, unreviewed regressions.
