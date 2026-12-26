# predictedPair01_ethylAcetate_water -- a predicted pair at work

**Status: ONE INDEPENDENT ANCHOR.**  The pair is a PREDICTION (the original
UNIFAC, evaluated by the engine and converted to UNIQUAC); the anchor is a measurement the prediction did not use as a fit
target in this tree: the boiling point of the ethyl acetate + water
heteroazeotrope at 760 mm (Merriman 1913).

## The question

The catalogue holds no fitted UNIQUAC record for ethyl acetate + water.  Before
the predicted tier, a UNIQUAC case with this pair either stopped (the pair has
no parameters) or ran it as ideal because the author authorised that, and the
ideal solution predicts ONE liquid and a bubble pressure of about 73 kPa at
343.55 K.  What does the catalogue's predicted pair give, and how far is it
from the measurement?

## What the case declares

`constant/thermoPhysPropDict`: `gammaGamma`, two named liquid phases, UNIQUAC,
ideal-gas vapour, and NO pair: no `binaryParameters`, no record in
`constant/parameters/UNIQUAC/`.  The pair is found in the catalogue's
predicted-pairs table, `data/standards/parameters/UNIQUAC-predicted.dat`,
and the run says so before anything else:

```
  [predicted] UNIQUAC pair ethylAcetate-water: NO measured or fitted record exists, so this is a PREDICTION, read from data/standards/parameters/UNIQUAC-predicted.dat.
      method: UNIFAC (original, VLE) group contribution evaluated by Choupo's engine with the catalogue's group parameters, converted to UNIQUAC a + bT (+ cT^2) ...
      source: Fredenslund, Jones & Prausnitz, AIChE J. 21 (1975) 1086 (method); Hansen, Rasmussen, Fredenslund, Schiller & Gmehling, Ind. Eng. Chem. Res. 30 (1991) 2352 (group parameters)
      in tests: for this family UNIFAC beat the ideal solution.
      typical error (family esterCarbonate-water): bubble pressure 6.25 %, graded on its class (18 measured systems), the figure of UNIFAC itself; ...
      WARNING (PredictionRuler-v1, not verified): nothing to check it against.
      window: 280-428.15 K (a use outside it is announced).
      A measured or fitted record, when one arrives, wins.  To refuse: `predictedPairs refuse;` in the activityModel block.
```

The family has no system scored against the ruler
(`data/standards/conventions/PredictionRuler-v1.dat`: 2 K, 15 % in mass
fraction, judged on the mean and on nine points in ten within twice it), so
the pair is `not verified`, a WARNING besides the announcement: an unknown
error is not taken as a small one.  A green family prints nothing more than
the announcement; yellow (up to twice the ruler) a WARNING; red a STRONG
WARNING naming the case-local record to tune.  The announcement rides the
result as a provenance note and the WARNING as a provenance warning, and the pair's
audit row reads `status predicted`, `origin predictive`, with the method and
the window.  r and q come from the two component records (both group sums).

## What it gives

| quantity | predicted pair | measured |
|---|---|---|
| liquids at 298.15 K | two: x_ethylAcetate = 0.837 and 0.0138 | two (the pair is partially miscible) |
| liquids at 343.55 K | two: x_ethylAcetate = 0.798 and 0.0181 | two |
| bubble pressure of either layer at 343.55 K | 100.01 kPa (both layers, the same to the digit shown) | 101.325 kPa (Merriman: 70.38 C at 760 mm) |
| vapour at the heteroazeotrope, y_ethylAcetate | 0.6873 | 0.6885 (Merriman: 8.47 % water by mass) |

The heteroazeotrope boils where the two layers, in equilibrium with each other,
reach the system pressure together.  Both layers give the same bubble pressure
(iso-activity: the split is right), and that pressure is 1.3 % below the
measured 101.325 kPa; the vapour composition is 0.0012 below the measured one.
Both are inside the family's typical error (6.25 % in bubble pressure).  The
case runs at 343.55 K (70.4 C); Merriman's 70.38 C is 343.53 K, and 0.02 K
moves the pressure by about 0.07 %, far less than the difference read.

## The anchor

R. W. Merriman, "The azeotropic mixtures of ethyl acetate, ethyl alcohol, and
water at pressures above and below the atmospheric pressure. Part I",
J. Chem. Soc., Trans. 103 (1913) 1790-1801, doi:10.1039/ct9130301790,
Table I (p. 1796), row 760.0 mm: azeotropic mixture 8.47 % water (mean of 5
values), boiling point 70.38 C.  Scan openly available (Zenodo record 2362685,
CC0, the licence stated on the record, checked 2026-12-26).  The mole fractions above are computed from the mass percentage with the
catalogue's molar masses.

`expected` holds the two bubble pressures as `anchor` rows at 101.325 kPa
with the band 6.25e-2: the median bubble-pressure error the table states for
this family.  Every other row is the run's
own record (regression).

## How to read it

* The pair is a prediction with a stated error, not a fit: the agreement here
  is one point, one family, and UNIFAC's group parameters were very probably
  fitted to data that include this system.  It shows the mechanism and the order of magnitude, not
  a validation of the table.
* Add `predictedPairs refuse;` to the activityModel block and the run stops,
  naming the pair and the four ways out (a record, a fit, UNIFAC, or an
  authorised ideal pair).
* Put a fitted record in `constant/parameters/UNIQUAC/ethylAcetate-water.dat`
  (or let the catalogue gain one) and that record wins; the `[predicted]` block
  disappears.

## Run

`runCase tutorials/props/compare/predictedPair01_ethylAcetate_water` (under a
second).
