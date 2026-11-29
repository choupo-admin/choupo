# vlle08_ll_local_minimum_witness -- an LL flash that must not publish a local minimum

Water / ethanol / benzene, feed 55 / 5 / 40 kmol/h at 298.15 K, 1.013 bar, `phaseSet LL`, the three
catalogue NRTL pairs (benzene-water, benzene-ethanol, ethanol-water).

**This case is refused on purpose** (`.expect-nonconvergence`): the run exits 2 and says why.

```bash
runCase tutorials/steady/flash/vlle08_ll_local_minimum_witness
```

## What the flash used to do

Six Nelder-Mead starts stopped in a local minimum of the split and the run exited 0 with it
(mole fractions water / ethanol / benzene, G/RT of the split -0.1197):

| liquid | fraction | water | ethanol | benzene |
|---|---|---|---|---|
| water-rich | 0.841 | 0.969 | 0.0295 | 0.0015 |
| organic | 0.159 | 0.471 | 0.054 | 0.476 |

Its equal-activity Newton converged (residual 6e-16) but to a stationary point that is not an
equilibrium: both liquids are TPD-unstable (tm -0.030). Only a stderr warning said so.

## What it does now

After the minimisation the answer is verified: equal activities to 1e-6 in ln a, and the Michelsen
tangent-plane test of each published liquid stable. When that fails the flash announces a restart,
seeds the Gibbs minimisation and the equal-activity Newton from the negative-TPD trial compositions,
and keeps the verified split of lowest Gibbs energy. If none verifies, the run is refused by name.

Here the restart finds the lower two-liquid stationary split (benzene-rich .007 / .030 / .963, fraction 0.4125;
water-rich .931 / .064 / .0048, G/RT -0.12236, the same as the independent code below), but its liquids
are TPD-unstable too (tm -0.0131, trial .477 / .108 / .415): on this model a **third liquid** is favoured
(three liquids, G/RT -0.12425). `phaseSet LL` cannot represent that, so the run says
"LL flash did not reach equilibrium: ... a third liquid is favoured" and exits 2.

## Independent check

`ll_check.py` (numpy only, the same three NRTL pairs, random-start Nelder-Mead on G/RT of mixing):

| liquids | G/RT | phases (water / ethanol / benzene), fraction |
|---|---|---|
| 2 | -0.12236 | .007/.030/.963 (0.4125); .931/.064/.0048 (0.5875) |
| 3 | -0.12425 | .486/.082/.432 (0.304); .006/.022/.972 (0.275); .952/.045/.0026 (0.421) |

The three-liquid state is 0.0019 lower: the model's equilibrium for this feed has three liquids.
No measured ethanol / water / benzene three-liquid tie triangle is in the archive cache, so the
three-liquid region is a prediction of the fitted pairs, uncompared with data.
