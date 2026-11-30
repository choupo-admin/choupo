# turbine04_wet_expansion_deeper -- 5 kW out of a wet feed, still two-phase

The feed of `turbine03_wet_expansion_gammaphi` (ethanol 0.3 / water 0.7 vapour,
460 K, 8 bar, NRTL gamma-phi) with **5 kW** extracted, eta 1.  The discharge is
1.849 bar, 380.95 K, V/F = 0.9736 (5.1e-4 kg/s of condensate), `dS_gen` zero to
the door's tolerance.

## What the run does

An expansion takes its isentropic state at (P_out, S_in) and its real state at
(P_out, H_out) through the one state-inversion door
(`flashState::specifiedFlash`, pairs PS and PH), the same door a pure-fluid
steam turbine uses.  Measured on this feed (eta 1): W_shaft 4.5 kW gives V/F
0.9800 (385.80 K, 2.171 bar), 4.8 kW 0.9762, 5 kW 0.9736, 6 kW 0.9606
(371.39 K, 1.328 bar), 8 kW 0.9345 (352.83 K, 0.658 bar).

## The lesson

This case used to be a refusal witness: the old run said the 5 kW discharge
was a subcooled liquid at 357.87 K and 1.83 bar.  That state cannot exist: at
eta 1 the discharge is isentropic, and a liquid at 358 K cannot carry the
entropy of a vapour at 460 K and 8 bar.  The old inner Newton on S(T) crossed
the dew point, where dS/dT jumps from about 0.15 to about 20 J/(mol K) per K
(a kink), converged to nothing and the outer search followed it; the "refusal"
was that defect (it also refused at 4.5 kW).  By the second law no admissible
expansion of a vapour (eta <= 1) ends fully liquid: a lower eta only leaves a
hotter, drier exhaust.  The refusal for a fully condensed discharge stays in the
code as a guard (`refuseFullyCondensed`); no tutorial reaches it.

## What to try

Raise `W_shaft` and watch V/F fall; set `eta` below 1 and the real exhaust is
hotter than the isentropic one.  See `turbine06_mixture_near_dew` for the other
face of the same defect.
