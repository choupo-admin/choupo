# vlle08_ll_local_minimum_witness -- an LL flash that publishes a MARGINAL liquid and says so

Water / ethanol / benzene, feed 55 / 5 / 40 kmol/h at 298.15 K, 1.013 bar, `phaseSet LL`, the three
NRTL pairs the case carries in `constant/parameters/NRTL` (ethanol-water: the 2026-12 sealed pair).

**This case runs and exits 0, and the run announces that a published liquid is marginal.**  It used
to be a refusal witness (exit 2, "a third liquid is favoured") on the older ethanol-water pair; the
pair was re-sealed on 2026-12-01 and the same feed now ends differently.  It is also the witness of
the old defect: the flash used to stop in a local minimum of the split and publish it silently.

```bash
runCase tutorials/steady/flash/vlle08_ll_local_minimum_witness
```

## What the flash does

1. Six Nelder-Mead starts minimise the Gibbs energy of the split; the equal-activity Newton converges
   (1e-15), but the liquids are TPD-unstable (tm -3.97e-02): the first split is a stationary point that
   is not an equilibrium.  The run says so and restarts.
2. The restart seeds the minimisation and the Newton from the negative-TPD trial compositions and accepts
   a split with equal activities (5e-15) and **tm -1.376e-04 in both liquids**, G/RT -0.1300:

| liquid | fraction | water | ethanol | benzene |
|---|---|---|---|---|
| water-rich | 0.5907 | 0.9273 | 0.0674 | 0.0052 |
| organic | 0.4093 | 0.0055 | 0.0248 | 0.9697 |

3. A negative tm at a distinct composition proves that a further liquid lowers G, so the answer is NOT
   called verified.  tm lies in the marginal band [-1e-3, -1e-8): the regime line, the NOTE and the
   closing advisory say "a published liquid is marginal: ... a further liquid at (water 0.509,
   ethanol 0.0953, benzene 0.396) has tm = -1.376e-04 ... above the refusal threshold -1.0e-3".
   The answer stands: the Gibbs energy at stake (3e-7 in G/RT, below) is far inside the activity
   model's own uncertainty.  A liquid with tm below -1e-3 is refused instead: see
   `vlle10_ll_third_liquid_refusal`, the same system at another feed.

## Independent check

`ll_check.py` (numpy only, the pairs of `constant/parameters/NRTL`, random-start Nelder-Mead on G/RT of
mixing, then a 400-point tpd grid from each published liquid):

| liquids | G/RT | phases (water / ethanol / benzene), fraction |
|---|---|---|
| 2 | -0.1299727 | .9273/.0674/.0052 (0.5907); .0055/.0248/.9697 (0.4093) |
| 3 | -0.1299730 | .9277/.0672/.0052 (0.5881); .509/.095/.396 (0.0044); .0054/.0247/.9698 (0.4075) |

Under this model the feed has three liquids, the third one 0.0044 of the feed and 3e-7 in G/RT below
the published two.  The grid minimum of tpd from either published liquid is -1.5e-4 at (.51/.095/.395)
(the engine's -1.376e-04, with the compositions typed to six digits here).  No measured ethanol / water /
benzene three-liquid tie triangle is in the archive cache, so the third liquid is a prediction of the
fitted pairs, uncompared with data.

The golden `expected` was written by hand from a run (not by `--record`).
