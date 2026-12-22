# membrane30_uf_bench_fit -- the water permeability of the bench membrane, fitted

Step one of the ultrafiltration laboratory's path from the bench to a fitted
model (C1009).  The student measures the flux of pure water against the
transmembrane pressure and fits the water permeability A_w of the membrane.
This case does it on three kinds of points and says what each is.

**The reference rig.**  `UF10_labstak` is the declared membrane of
`membrane29_labstak_m20_peg_nacl`: A_w = 6.9444e-11 m/s/Pa = 25.0 L/(m2 h bar)
(`constant/assets/UF10_labstak.dat`), a through-origin slope of one group's
three points, declared and not a datasheet value.

## Run it

```
runCase tutorials/steady/membranes/membrane30_uf_bench_fit
```

Four operations (`system/propsDict`), each a membrane fit of `solutionDiffusion`
on rows of a transmembrane pressure `dP` and a measured flux `Jv_measured`:

| operation | the points | what it shows |
|---|---|---|
| `fit_Aw_exact` | the noise-free output of the reference rig, TMP 1 to 6 bar | the fit returns A_w = 6.94454e-11 m/s/Pa<!--golden: diag fit_Aw_exact fit.0.value *1--> against the declared 6.9444e-11: the difference (2e-5 relative) is the osmotic pressure of the 0.001 mol/m3 NaCl trace the grammar needs, 5 Pa against 1e5 Pa |
| `fit_Aw_synthetic` | generated noisy points: TMP 1, 2, 3 bar fitted (two draws each), TMP 4, 5, 6 bar held out | A_w = 7.07369e-11 m/s/Pa<!--golden: diag fit_Aw_synthetic fit.0.value *1--> with a 95 % half-width of 2.08155e-12<!--golden: diag fit_Aw_synthetic fit.0.ci95 *1-->: the declared 6.9444e-11 lies inside it; held-out error 3.64 %<!--golden: diag fit_Aw_synthetic heldOut_AAD_pct *1--> of the flux against a band of 10 % declared before the fit: verdict `validated` |
| `fit_Aw_groupB` | the three MEASURED pure-water fluxes of one student group (TMP 1, 3, 5 bar) | A_w = 7.57797e-11 m/s/Pa<!--golden: diag fit_Aw_groupB fit.0.value *1--> with a half-width of 3.48785e-11<!--golden: diag fit_Aw_groupB fit.0.ci95 *1-->, 46 % of the value; in-sample error 12.0 %<!--golden: diag fit_Aw_groupB inSample_AAD_pct *1--> of the flux: the three points do not lie on a line through the origin |
| `score_NaCl_declared` | the nine measured NaCl rejections of the same group | the rig's DECLARED NaCl rejection (a passage of 0.99, an intrinsic rejection of 0.01) scored, not fitted: mean absolute deviation 12.9 points<!--golden: diag score_NaCl_declared inSample_AAD_pct *1--> of rejection |

In L/(m2 h bar) the values are 25.0003 (exact), 25.47 +- 0.75 (generated),
27.28 +- 12.56 (measured, group B); the declared one is 25.0.

## The unit error that stopped the first attempt

A feed of water alone leaves the solution-diffusion law no solute: every
modelled flux is 0, chi2 equals the number of points (4 for 4) and the normal
matrix is singular ("check that parameters are independent").  The datasets
therefore declare NaCl at 0.001 mol/m3; its osmotic pressure is about 5 Pa.
The dP column is written in Pa.

## What is declared and what is fitted

* **Fitted:** A_w only.
* **Declared, not fitted:** the NaCl rejection.  The gel law's observed
  rejection is (1 - S)/(1 - S + S e) with S = 0.99: 2e-3 at 20 L/(m2 h) and
  below 4e-5 at 68 L/(m2 h), never negative.  A conductivity reading with any
  noise cannot tell that from zero, and the measured sets print -4 % to -22 %
  (group B) and +6 % to -7 % (group A), which the law cannot produce; the data
  files record the calibration (made in water without PEG) as the only
  supported reason.  The case scores the declared rejection on group B's nine
  values and does not repair them.
* **The generated datasets** (`constant/experimental/synthetic_*.dat`,
  `source synthetic`) come from `bin/curate/c1009_synthetic_bench.py`: the
  engine's exact flux of the reference rig at declared points times a seeded
  Gaussian (seed 1009, flux sigma 3 %, rejection sigma 0.02, each in the
  file's header).  The fit announces them as GENERATED: a verdict on them is a
  statement about the machinery, never about physics.  Two further designs are
  written for the gel-law fit and read by nothing yet: PEG 5, 20, 40 g/L (the
  range the groups measured) and PEG 20 to 150 g/L (brackets c_gel/e).
* **The measured tables** `m20_group{A,B}_*.dat` are copies of those of
  membrane29, as printed.  Group B's three water points and nine rejections
  are converted column by column in `m20_groupB_water_fit.dat` and
  `m20_groupB_nacl_rejection.dat` (their headers say how).  Group A is NOT
  read: it has no pure-water point and two pressure columns the report does
  not tell apart, and choosing one would repair a number the file forbids
  repairing.

## Limits

* **Synthetic data.**  The generated points come from the model they are fitted
  with: they price the machinery (a noise level, a range of pressures), not
  the membrane.  The noise-free plateau of the reference law is exactly flat,
  which no measured set shows; the virtual bench is the model.
* **Declared sieving.**  The NaCl rejection is an input; its negative
  measured values are shown, not explained by this model.
* **The gel fit waits for engine item E4.**  `model gelPolarisation` is not a
  law the fit evaluates; the plateau parameters k and c_gel are not fitted
  here.  The group-B conversions carry no PEG term.
* The fitted A_w of three points (group B) is a number with a wide interval,
  not a membrane property.

## Balances and energy

A fit closes no mass, element or energy balance: no unit runs.  The case reports
none and pins the fit's own rows.
