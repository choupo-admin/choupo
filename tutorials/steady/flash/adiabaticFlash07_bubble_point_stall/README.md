# adiabaticFlash07_bubble_point_stall — a (P,H) flash whose enthalpy is steep

Water with 1e-4 ethylene glycol, liquid at 373.0 K and 1.2 bar, let down
adiabatically to 1 bar.  The outlet is at the bubble point: **372.7587 K**
with **0.0446 %** vapour (a drop of 0.2413 K).  The mixture's bubble line
sits at 1 bar a little above 372.7586 K, so the whole answer lies inside a
temperature window about a millikelvin wide.

## The lesson

1. In temperature, the enthalpy is continuous but very steep where the vapour
   fraction leaves zero: about 1.5e7 J/mol per K, against 75 J/mol per K in the
   liquid.  A Newton step in T then lands on the far side of the root, the
   bracket cuts it back, and the steps shrink to 1e-10 K with the residual
   stuck near 0.07 J/mol.
2. Before the stall rescue the search ended there: 100 iterations, residual
   0.665 J/mol against 0.01, "NOT CONVERGED", outlet shown at the feed
   temperature, exit 2.  Feed at 373.1 K gave the same (residual 0.078).
3. Now, only after Newton has failed, the search bisects the sign-change
   bracket it already holds: 33 more flashes, residual 0.003 J/mol, converged.
   The run announces it (a solver advisory and a line in the log); a case that
   converges by Newton prints nothing new.
4. If the bracket ever reached the floor of 1e-9 K with the residual still
   above the tolerance, the midpoint is accepted only when the residual is
   no larger than the slope times the bracket width (the residual then comes
   from the steepness, not from a missing root), and says so as a warning;
   otherwise the flash is refused as before.

## What to try

Move the feed to 372.756, 372.758 or 372.764 K and compare the iteration
counts in the log (set `verbosity 3`).
