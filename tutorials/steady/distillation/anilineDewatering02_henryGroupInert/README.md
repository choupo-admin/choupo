# anilineDewatering02_henryGroupInert -- a Henry group whose solute is absent is inert

Item C732.  The flowsheet, feed and column of `anilineDewatering01_decanter`,
unchanged, with ONE edit to the package: hydrogen is listed as a component and
as the solute of a mixed-solvent Henry group (`solutes { components ( H2 );
solvents ( aniline water ); }`, C729), and no stream carries any.  The question
the case answers: does declaring the group change anything when its solute is
absent?  It must not, and `expected` is the golden of
`anilineDewatering01_decanter` copied unchanged, so every pinned number
(streams, duties, the decanter layers, R) is held to that case's values.

## What it caught

Before C732 this package refused the run: `decanter: a layer trial has gamma
x <= 0 for 'nitrobenzene'`.  Two defects, both at the decanter:

1. The heterogeneous start (`columnDecanter::heterogeneousSeed`) tries the
   feed, the equimolar mixture and blended pairs until one is two liquids at
   the decanter temperature.  The synthetic candidates spread moles onto every
   component, hydrogen included; with 1/n of a supercritical gas every blended
   candidate was a vapour at 40 C, so the first two-liquid candidate was the
   pure aniline-water pair, the start carried no nitrobenzene, and the decanter
   rows had ln(gamma x) of zero at the seed.  The synthetic candidates are now
   built over the components that can form a layer (a group solute never is);
   with no group they are the candidates built before, number for number.
2. The decanter's equal-activity rows took ln(gamma x) of every component; a
   component that no feed carries is zero in both layers at the solution, where
   that logarithm does not exist.  Its row is now the identity
   x_org - x_aq = 0, and the published distillate carries it as exactly zero.

## The answer

The same as `anilineDewatering01_decanter` to round-off (run 2026-12-15):
anilineDry 0.0367765457395 kmol/s at 455.215739595 K in both; reboiler
1109.04672407 against 1109.04672406 kW; x_nitrobenzene on every stage equal to
11 significant figures.  The PATH differs and is announced: the package's K is
not gamma x R(T) for a Henry solute, so the MESH Jacobian is by finite
differences, and the stage-stability certificate reports NOT CERTIFIABLE (the
mixed-solvent rule has no interval enclosure of ln gamma).  The CMO seed
phase converges on its first Newton here, where the shipped case climbs its
retry ladder (798 iterations) to the same column.  Those five path rows (two
round-off residuals of the decanter, the two certificate counts and
`retryHistoryStartsAt`) are this case's own in `expected`; every other row is
the shipped golden.

## With hydrogen fed (not pinned)

With 0.05 kmol/h of H2 added to `0/feed` the column converges (full MESH, 5
iterations); the hydrogen that reaches the column (0.0412 kmol/h in the organic
layer) leaves entirely overhead in the decanter's water draw (x_H2 1.0e-3),
none in the dry aniline.  That draw is a liquid at 40 C and 1 atm holding far
more hydrogen than its solubility: the decanter has no vent, and the distillate
bubble point is reported as not converged.  A vent on the decanter is a later
slice.
