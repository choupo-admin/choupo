# vlle09_ll_organic_binodal_witness -- an LL flash whose second liquid is 3.6e-5 of the feed

Water / ethanol / benzene, feed 0.54 / 2 / 97.46 kmol/h at 298.15 K, 1.01325 bar, `phaseSet LL`, three
NRTL pairs the case carries (benzene-water, benzene-ethanol, ethanol-water under `constant/parameters/NRTL/`:
the catalogue's pairs as they stood when the witness was authored, each a declared `variationOf`). The feed lies just inside the
organic side of the binodal: almost all of it is the benzene-rich liquid.

```bash
runCase tutorials/steady/flash/vlle09_ll_organic_binodal_witness
```

## What the run finds

| liquid | fraction of the feed | water | ethanol | benzene |
|---|---|---|---|---|
| water-rich | 3.5924e-5 | 0.957401 | 0.040375 | 0.002223 |
| organic | 0.999964 | 0.005366 | 0.019999 | 0.974635 |

The stability test says the feed is unstable as one liquid (tm -4.58e-3). The split lowers G/RT by only
8.2e-8, below what the Nelder-Mead minimisation resolves (its best split is 3.0e-7 above the feed), so
the flash takes the route from the incipient phase: K-values from the stability test's trial phase,
Rachford-Rice, successive substitution, then the equal-activity Newton (2 iterations, residual 1e-15).

## What this case is the witness of

The equal-activity Newton solves for the composition and fraction of ONE liquid and takes the other
from the mass balance. The liquid taken from the balance is divided by its own fraction of the feed.
When that liquid is the minor one (here 3.6e-5), a change of 1e-9 in the major liquid moves it by
3e-5, the Jacobian is nearly singular and the Newton stalls:

| liquid taken from the balance | condition number of J | Newton |
|---|---|---|
| the minor one (before) | 8.5e7 | stalls at 2e-11, "no step reduces the residual": the run was REFUSED, exit 2 |
| the major one (now) | 389 | 2 iterations to 1e-15 |

The flash now always solves for the liquid with the smaller fraction (`llSplit::polishEqualActivity`,
src/unitOperations/flash/LiquidLiquidSplit.H). The same answer comes from an independent numpy
Newton on the same three pairs: minor fraction 3.592357e-5, the compositions of the table.

## Limits

The case carries its pairs because a second liquid of 3.6e-5 of the feed is a property of these numbers:
on the catalogue's later refit of the three pairs the same feed splits 5.5e-4 and the minimisation finds it
directly, so the route this case witnesses is not reached. The case's pairs put the organic binodal at about 0.0054 water for 0.02 ethanol; that is the fitted
model, not a measurement at this feed. A feed still closer to the binodal (tm above -1e-3) is answered
as one liquid by the stability test's tolerance, which this case does not exercise.
