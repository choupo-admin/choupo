# turbine05_exhaust_moisture_advisory -- a wet exhaust above its moisture limit

The feed of `turbine03_wet_expansion_gammaphi` (ethanol 0.3 / water 0.7 vapour,
460 K, 8 bar, NRTL gamma-phi) with **4.2 kW** extracted.  The discharge is
2.387 bar, 388.74 K, V/F = 0.9839: 1.2 % liquid by mass.  The operation block
declares `maxExhaustMoisture 0.01` (liquid mass fraction; default 0.12).

## What the run does

Besides the `the discharge CONDENSES ...` line it prints an ADVISORY:
`exhaust moisture 1.2 % above the 1.0 % erosion limit of the last stages: real
designs reheat ... or drain the liquid between stages; the numbers here are the
ideal equilibrium expansion and are NOT changed by this advisory`.  Nothing is
refused and no number moves; the golden rows are the discharge state.

## The lesson

Condensation inside an expander is not free: liquid droplets erode the last
stages, so steam turbines are held to a limit on exhaust moisture (design
practice, about 12 %).  The engine announces the moisture and leaves the
remedy (reheat, interstage drain, a smaller expansion) to the student.  Only
the advisory is new: the mixture's narrow dew-bubble window (4.0 to 4.3 kW)
means this binary reaches 1.2 % at most, hence the lowered declared limit.

## What to try

Remove `maxExhaustMoisture` (default 0.12): the advisory disappears.  Raise
`W_shaft` and watch the moisture grow (`turbine04_wet_expansion_deeper` is the
same feed at 5 kW, V/F 0.9736).
