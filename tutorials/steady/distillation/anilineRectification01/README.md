# anilineRectification01 -- finishing column of the aniline plant

Item C723, slice A5.  The dry aniline of `anilineDewatering01_decanter` (its
stream `anilineDry`: 132.3956 kmol/h at 455.22 K, 1 atm; aniline 0.997397,
water 0.0025085, nitrobenzene 9.448e-5 mole fraction, from that case's
converged run) is rectified in a 20-stage full-MESH column at 0.4 bar:
aniline overhead as the product, the nitrobenzene to the bottoms as in
Ullmann's Encyclopedia ("Aniline", Fig. 3 d and p. 470).  The two columns are
two cases, not one flowsheet: the feed here is the other case's result,
let down to 0.4 bar and brought to 422 K (a declared state, 0.4 K below the
422.37 K bubble point the run prints).  A plant makes that state by heat
exchange with the hot products; no exchanger is modelled between the cases.

## Specification and the answer (pinned in `expected`)

`refluxRatio 3.0` and `distillateRate 131.90 kmol/h` (of 132.3956 fed).
Reflux ratio 3 is a declared choice: with it the nitrobenzene requirement is
met with margin and the profile is pinched only at the ends.

| quantity | value | Ullmann p. 470 specification |
|---|---|---|
| product, aniline (mass, by difference) | 99.951 % | min 99.9 %: MET |
| product, water | 488 ppm by mass | max 500 ppm: MET (narrowly: all the water of the feed goes overhead) |
| product, nitrobenzene | 1.01 ppm by mass (mole fraction 7.7e-7) | max 2 ppm: met, but see the pair below |
| bottoms | 0.4956 kmol/h at 425.36 K, x_nitrobenzene 0.0250 (all water gone) | -- |
| condenser (total) | -6579.88 kW | -- |
| reboiler | 6582.74 kW, VERIFIED by the reboiler's own envelope (same value) | -- |

Mass, element and energy closures: mass 100.000 %, worst element 0.0000 %,
plant first-law residual 0.0000 kW.  The bottoms stream is a 0.5 kmol/h
purge (0.38 % of the feed) that carries the nitrobenzene and about 45 kg/h of
aniline; the aniline recovered in the product is 99.6 %.

## Why 0.4 bar

The column is a VACUUM column to keep the bottoms below aniline's 1 atm
boiling point (457.5 K; the dewatering bottoms of the feed are at 455.22 K):
at 0.4 bar the bottoms are at 425.4 K, 32 K cooler, which is what a vacuum
column buys against thermal degradation of the amine.  0.4 bar is also the
LOWEST pressure at which the whole column stays inside the window where
aniline's Antoine line is fitted (420.7 K and above): the top is at 424.89 K,
the bottom at 425.36 K.  At 0.3 bar the column ran too (top 415.97 K) but
entirely on the CONTINUED vapour pressure, 4.7 K below the fitted window,
which the run announces; that run is not the case.  The only extrapolated
evaluation left in this run is the 298.15 K enthalpy datum
(`[psatContinued]`), not a column state.

## Two things that rest on no measurement

1. **Nitrobenzene pairs are IDEAL (gamma = 1), declared in `approximations`
   of `thermoPhysPropDict`.**  No primary pair record is in hand for
   aniline-nitrobenzene or water-nitrobenzene.  The 2 ppm figure is therefore
   a COMPARISON of an ideal-pair result with a specification, not a
   prediction.  The relative volatility is set by the two vapour pressures
   (the nitrobenzene Antoine line is inside its range here); a real pair
   could move the result.  Margin: 1.01 against 2 ppm, a factor 2.0.
2. **The aniline-water pair is the case's own UNIQUAC record**, fitted by the
   engine to mutual-solubility data (fit-consistency only).  The water goes
   overhead with the aniline: the column cannot lower it below the feed's
   486 ppm, so the 500 ppm specification is met by the dewatering column,
   not by this one.  A purer product needs a water vent; none is modelled.

## What the printout says twice

The column summary line prints "Distillate ... T = 424.89 K", the top
stage's vapour (dew point); the drawn stream `distillate` is the condensed
liquid at its bubble point, 422.35 K.  Both are right and they are two
states; the stream table is the product's.  `certifyLiquids` is not set:
no second liquid phase exists in this column (water at 0.0025 mole fraction
overhead, none below stage 1).

Sealed: `constant/propertyManifest` (`bin/choupo-import --pin`).
