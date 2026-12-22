# pfr06_refusal_unreachable_enthalpy -- how a PFR reports a refused inversion

A refusal witness (C532 c).  The adiabatic bed of pfr04 is fed at 465 K and 15 bar and marched in
100 fixed steps.  At every step the unit recovers the temperature from the enthalpy
(`flashState::specifiedFlash`, PH).  Here that inversion refuses; the PFR catches it and prints

    Converged:     NO
    The outlet-temperature inversion (flashState::specifiedFlash, PH) was refused: ...

then the flowsheet stops by name (`unit 'reactor' failed to converge`).  Before, the exception left
the unit and could end a recycle.

## Where the refusal comes from

It comes from the coarse march, not from the physics.  One step overshoots to a composition and
enthalpy that the package cannot invert, and the search stops at its lower end, 10 K.  The same bed
with 400 steps converges, with its outlet at 468.5 K.  So the case shows how the unit reports a
refused inversion; it does not show a physical state that cannot be reached.  The case name is older
than this finding.  The overshoot depends on where the steps fall: feeds at 460 and 470 K converge
with the same 100 steps.

## What to try

Set `nSteps 400;` in `system/flowsheetDict` and the bed runs.  Remove `integrator RK4;` and the
adaptive default chooses its own steps.
