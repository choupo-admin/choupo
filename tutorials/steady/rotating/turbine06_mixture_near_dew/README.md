# turbine06_mixture_near_dew -- a mixture turbine at the dew point

`perUnitThermo01_srk_nrtl`'s ethanol/water vapour (25 + 25 kmol/h, phase gas)
at 420 K, 6 bar, 3 kW extracted, eta 0.80, SRK in the turbine.  The discharge is
417.53 K, 5.526 bar, V/F = 0.9971: two-phase, a hair below the dew point.

## What the run does

The expansion takes its states through the (P, S) / (P, H) door.  The turbine
announces that the discharge condenses (V/F 0.9971) and publishes the outlet as
a two-phase stream.

## The lesson

Before, this case stopped with `inner Newton on T(S) did not converge`.  At a
fixed pressure S(T) of a mixture has a kink at its dew point: the slope is
about 0.15 J/(mol K) per K on the dry side and 21 to 29 J/(mol K) per K in the
0.02 K sliver of two-phase states just below it, where the root lies.  A
central difference of +-0.5 K straddles the kink and returns about half the
local slope, so a Newton step overshoots to the mirror point and 2-cycles until
its iteration limit.  A Newton method needs a derivative that describes the
function where the root is; a function with a kink does not have one.  The door
solves the state itself and never differentiates across the kink.

## What to try

Move the feed temperature a few kelvin: every case in the band that used to
fail now runs.  Compare with `turbine03_wet_expansion_gammaphi`.
