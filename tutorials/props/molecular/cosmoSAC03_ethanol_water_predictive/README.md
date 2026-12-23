# cosmoSAC03_ethanol_water_predictive — a mixture predicted from its molecules

COSMO-SAC computes the activity coefficients of a liquid from the electric charge on the surface of
each molecule, with no constant fitted to the pair. Here it predicts the boiling points of ethanol
and water at 1 atm, beside a fitted NRTL model and eleven measured temperatures. Is a prediction
good enough to design a column?

The boiling points are off by **0.96 K**<!--golden: diag cosmo_score aad--> on average and by 1.83 K<!--golden: diag cosmo_score max_abs_resid--> at worst. Yet the model misses the
azeotrope altogether.

## What to look at

* **A good average hides a wrong shape.** In `txy_cosmo.csv` the boiling temperature falls all the
  way to pure ethanol. In `txy_nrtl.csv` it passes a minimum of 351.29 K near 90 % ethanol, as the
  real mixture does.
* **The error is not random.** `parity_cosmo.csv` shows the model too hot at 5 % ethanol (+1.8 K)
  and too cold between 20 % and 80 %, down to −1.6 K.
* **The designer reads the last 10 %.** With the prediction a plain column seems to reach pure
  ethanol; with the fitted model it stops at the azeotrope.

## The number to check

An azeotrope exists near pure ethanol only if traces of water are more volatile than ethanol:
γ∞(water) × P_sat(water) > P_sat(ethanol). At 351.45 K the pressures are 44.2 kPa (steam tables) and
101.3 kPa, so the limit is

    γ∞(water) > 101.3 / 44.2 = 2.29

The last rows of the two CSV files give γ∞ = 1.85 for COSMO-SAC, below the limit and so no
azeotrope, and 2.61 for NRTL, above it.

## What to try

In the operation `txy_nrtl`, with `model NRTL` changed to `model ideal`, the curve also falls
without a minimum, and at 5 % ethanol it boils at 371.4 K instead of 364.3 K. COSMO-SAC gives 363.8
K there: the prediction captures most of the non-ideality, though not its fine balance near pure
ethanol.

Before it, `cosmoSAC01_water_ethanol` (the mechanism, on synthetic profiles). Read by the EduTools
chapters "COSMO-SAC" and "From molecular structure to properties: the open tools". The measured
points did not adjust the model, so the comparison is a test of the prediction, on one pair only.
