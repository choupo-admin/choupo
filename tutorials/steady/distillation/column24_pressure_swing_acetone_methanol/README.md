# column24_pressure_swing_acetone_methanol -- two columns, two pressures, one azeotrope crossed twice

100 kmol/h of **50/50 acetone/methanol** (liquid, 320 K) is mixed with the
recycle and fed to a 40-stage column at **1.01325 bar**. Its distillate
(x_acetone 0.768, just below that pressure's azeotrope, 0.773) is pumped to
**10 bar** and fed to a second 40-stage column, where the azeotrope has moved
to x_acetone 0.39. The 10 bar distillate (0.398, cooled and let down) is the
recycle. **Methanol** leaves the bottom of the first column and **acetone**
the bottom of the second, **both at 0.9967 mole fraction**.

## The lesson

1. **The azeotrope moves with pressure**: on this NRTL record x_acetone 0.773
   at 1.01325 bar, 0.519 at 5 bar, 0.390 at 10 bar (T-x-y scans of the engine,
   ideal vapour; scratch runs).
2. **Each column crosses the other's azeotrope**: the 1 bar distillate is richer
   in acetone than the 10 bar azeotrope, so the second column can end in pure
   acetone.
3. Every pressure change is a unit: pump, cooler, valve.
4. Closures printed by the run: mass 100.000 %, elements 0.0000 %, plant first
   law -1.4e-9 kW; recycle converged in 3 Wegstein iterations.

Weak point: the vapour is ideal at 10 bar and the acetone/methanol record was
fitted near 1 atm; read the 10 bar composition as a shape, not a measurement.
Scheme: Seader, Henley & Roper, *Separation Process Principles*, 4th ed.,
Sec. 11.4.
