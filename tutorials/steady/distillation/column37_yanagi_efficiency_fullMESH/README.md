# Computed tray efficiency inside the full MESH (Yanagi 14 % sieve tray, finite reflux)

The FRI 14 % hole-area sieve tray of `trayEfficiency01_yanagi14` (Yanagi and
Sakata, Ind. Eng. Chem. Process Des. Dev. 21 (1982) 712-717, Table I: diameter
1.2 m, spacing 0.610 m, weir 0.0508 m, holes 12.7 mm, 13.87 % hole area, weir
0.940 m, downcomer 0.14 m2) on a column with a feed and two products at
FINITE reflux: cyclohexane / n-heptane, 34 kPa, 10 trays and the reboiler,
feed 25 kmol/h of an equimolar liquid at 320 K on stage 6, R = 5, D = 12.5
kmol/h.  The feed, R and D are this case's assumptions (no source); no
measured column at finite reflux with these trays is in hand, so this is a
witness of the loop, not a validation.  Nothing is fitted.

## What it does

`efficiency { model AIChE; lightKey cyclohexane; entrainment FairMedian; }`
on `model fullMESH`.  Each tray's Murphree vapour efficiency is computed from
its geometry, its OWN leaving traffic (V_j, L_j) and the transport properties
of its phases; the full MESH is re-solved at those efficiencies until they stop
moving.  Pass 1 starts at E = 1.  The efficiency is not stored: a restart from
`converged/` re-derives it (proof T6).

## The numbers (native run)

| quantity | value |
|---|---|
| passes of the full MESH | 8 |
| contraction rho per pass | 0.07 to 0.10 |
| fixed-point residual max abs(f(u) - E) | 6.80e-9 |
| E_MV, top tray (stage 1) | 0.707 |
| E_MV, bottom tray (stage 10) | 0.910 |
| E_MV mean | 0.798 |
| whole run | 0.04 s |
| negative-trace vapour trays | 0 |

The efficiency rises down the column because the traffic changes along it and
the liquid load jumps at the feed stage.

## Checks

* One home: the efficiency this loop prints equals the one the total-reflux
  march computes for the same state, to 9.99e-16 over 133 states of
  `trayEfficiency01`-`07` and two condenser layouts
  (`CHOUPO_EFFICIENCY_ONE_HOME=1`, `totalReflux01`).
* Jacobian: `CHOUPO_MURPHREE_AUDIT=1` on this non-uniform map: chain rule
  against dense finite differences, worst row 2.9e-9 (relative to the row's
  largest entry).
* Reflux trend (scratch runs recorded BEFORE C735, the weir-length liquid term; the shape holds, the digits are about 0.03-0.07 lower now), at the vapour traffic held at V = (R+1) D = 75 kmol/h (scratch
  runs): E_MV at the top 0.741 (R 5), 0.726 (10), 0.726 (20), 0.727 (50, 100,
  200, 500); bottom tray 0.976, 0.863, 0.837, 0.826, 0.824, 0.822, 0.821;
  6 passes for R >= 10.  Raising R at the SAME D = 12.5 raises the vapour
  past entrainment flood and the run is refused by name on pass 1 (Fair's psi
  >= 1: the tray has no Murphree efficiency to report), not answered.
  At V = 113 kmol/h and R = 500 the
  top tray gives E_MV 0.586 against 0.583 on the total-reflux case
  `trayEfficiency01` (different composition profile, so only the top tray is
  comparable; the lower trays differ with the liquid composition).
* Balances: mass, element and energy closure are gated as for every column.

## Limits

The liquid diffusivity rule in use is binary: three or more components are
refused under it (the pseudo-binary extension is not built).  A feed with a negative trace of vapour on a tray
(the vapour is clipped and renormalised and the count is published as
`negativeTraceVapourTrays`) is announced, not hidden.  Side draws, two liquid
phases, decanters, reactions and shared streams are refused with the
efficiency.  Weeping is not modelled.
