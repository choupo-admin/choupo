# adiabaticFlash08_if97_trace_stall_rescue — the stall that creeps instead of freezing

IAPWS-IF97 water with 1e-4 ethylene glycol, a liquid at 372.756 K and 1.2 bar,
let down adiabatically to 1 bar: the outlet is at the mixture's bubble point,
about 372.7587 K, a window a millikelvin wide.

## The lesson

1. The enthalpy in T is continuous but about 1e7 J/mol per K steep where the
   vapour fraction leaves zero.  Newton oscillates between 372.7584 and
   372.7596 K (residual -0.09 and +1e4 J/mol), then creeps in steps of about
   1e-6 K with the residual stuck near -0.0717 J/mol until the budget is gone.
2. Its last step is NOT below 1e-6 K, so the first form of the rescue (see
   `adiabaticFlash07_bubble_point_stall`) did not recognise it.  The stall
   signature now also includes a Newton that used its whole declared budget,
   when that budget is at least 20 iterations; a smaller declared budget
   (`maxIter 3`) is the user's limit and still reports NOT converged.
3. The rescue bisects the sign-change bracket already held.  A trial the
   package refuses on the hot side (IF97 cannot price a liquid that has lost
   its water) counts as above the root.  The run announces the rescue.

## What to try

Feed 372.758 K behaves the same; 372.764 K was already rescued by the first
form.  Set `verbosity 3` to see the iteration trace.
