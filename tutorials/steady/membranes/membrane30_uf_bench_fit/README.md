# membrane30_uf_bench_fit -- an ultrafiltration bench, fitted

The ultrafiltration laboratory's path from the bench to a fitted model (C1009).
First the flux of pure water against the transmembrane pressure gives the water
permeability A_w of the membrane.  Then the flux of PEG solutions on the plateau
gives the film coefficient k and the gel concentration c_gel.  The case does the
first on three kinds of points and the second on generated points only, and says
what each is.

**The reference rig.**  `UF10_labstak` is the declared membrane of
`membrane29_labstak_m20_peg_nacl`: A_w = 6.9444e-11 m/s/Pa = 25.0 L/(m2 h bar)
(`constant/assets/UF10_labstak.dat`), a through-origin slope of one group's
three points, declared and not a datasheet value.

## Run it

```
runCase tutorials/steady/membranes/membrane30_uf_bench_fit props   # the seven fits
runCase tutorials/steady/membranes/membrane30_uf_bench_fit         # the bench on the fitted record
```

## The water permeability

Four operations (`system/propsDict`), each on rows of a transmembrane pressure
`dP` and a measured flux `Jv_measured`:

| operation | the points | what it shows |
|---|---|---|
| `fit_Aw_exact` | the noise-free output of the reference rig, TMP 1 to 6 bar | the fit returns A_w = 6.94454e-11 m/s/Pa<!--golden: diag fit_Aw_exact fit.0.value *1--> against the declared 6.9444e-11: the difference (2e-5 relative) is the osmotic pressure of the 0.001 mol/m3 NaCl trace the grammar needs, 5 Pa against 1e5 Pa |
| `fit_Aw_synthetic` | generated noisy points: TMP 1, 2, 3 bar fitted (two draws each), TMP 4, 5, 6 bar held out | A_w = 7.07369e-11 m/s/Pa<!--golden: diag fit_Aw_synthetic fit.0.value *1--> with a 95 % half-width of 2.08155e-12<!--golden: diag fit_Aw_synthetic fit.0.ci95 *1-->: the declared 6.9444e-11 lies inside it; held-out error 3.64 %<!--golden: diag fit_Aw_synthetic heldOut_AAD_pct *1--> of the flux against a band of 10 % declared before the fit: verdict `validated` |
| `fit_Aw_groupB` | the three MEASURED pure-water fluxes of one student group (TMP 1, 3, 5 bar) | A_w = 7.57797e-11 m/s/Pa<!--golden: diag fit_Aw_groupB fit.0.value *1--> with a half-width of 3.48785e-11<!--golden: diag fit_Aw_groupB fit.0.ci95 *1-->, 46 % of the value; in-sample error 12.0 %<!--golden: diag fit_Aw_groupB inSample_AAD_pct *1--> of the flux: the three points do not lie on a line through the origin |
| `score_NaCl_declared` | the nine measured NaCl rejections of the same group | the rig's DECLARED NaCl rejection (a passage of 0.99, an intrinsic rejection of 0.01) scored, not fitted: mean absolute deviation 12.9 points<!--golden: diag score_NaCl_declared inSample_AAD_pct *1--> of rejection |

In L/(m2 h bar) the values are 25.0003 (exact), 25.47 +- 0.75 (generated),
27.28 +- 12.56 (measured, group B); the declared one is 25.0.

## The film coefficient and the gel concentration

On the plateau the flux does not depend on the pressure: J = k ln(c_gel/C).
Against ln C it is a straight line of slope -k that reaches zero at c_gel.  Two
numbers are fitted, k and c_gel; the generating rig has 3.3889e-6 m/s and
300 kg/m3.

| operation | the points | k, m/s | c_gel, kg/m3 |
|---|---|---|---|
| `fit_gel_exact` | noise-free, PEG 5, 20, 40 g/L | 3.3889e-6<!--golden: diag fit_gel_exact fit.0.value *1--> | 300<!--golden: diag fit_gel_exact fit.1.value *1--> |
| `fit_gel_upTo40` | 9 noisy points, PEG 5, 20, 40 g/L (the range the groups measured) | 3.44597e-6<!--golden: diag fit_gel_upTo40 fit.0.value *1--> +- 3.429e-7<!--golden: diag fit_gel_upTo40 fit.0.ci95 *1--> | 284.953<!--golden: diag fit_gel_upTo40 fit.1.value *1--> +- 69.58<!--golden: diag fit_gel_upTo40 fit.1.ci95 *1--> |
| `fit_gel_bracket` | 15 noisy points, PEG 20, 60, 100, 130, 150 g/L | 3.2639e-6<!--golden: diag fit_gel_bracket fit.0.value *1--> +- 1.538e-7<!--golden: diag fit_gel_bracket fit.0.ci95 *1--> | 309.61<!--golden: diag fit_gel_bracket fit.1.value *1--> +- 14.98<!--golden: diag fit_gel_bracket fit.1.ci95 *1--> |

The generating numbers lie inside both intervals.  The first design is 4.6 times
less certain of c_gel.  Its nine points against fifteen explain a factor of 1.4;
the rest is WHERE they are.  At 5 to 40 g/L the flux changes little with c_gel, and a
higher c_gel with a lower k draws almost the same line there (correlation
-0.968).

What the plant wants is c_gel/e, the concentration to wash at: 104.8<!--golden: diag fit_gel_upTo40 c_gelOverE_PEG20000 *1--> +- 25.6<!--golden: diag fit_gel_upTo40 c_gelOverE_ci95_PEG20000 *1--> kg/m3
from the first design, 2.6 times above its highest point, and 113.9<!--golden: diag fit_gel_bracket c_gelOverE_PEG20000 *1--> +- 5.5<!--golden: diag fit_gel_bracket c_gelOverE_ci95_PEG20000 *1--> from
the second, inside its range.  The rig's is 110.4.

Each design is judged on the other's points, within 10 % of the flux declared
before the fit: 4.40 %<!--golden: diag fit_gel_upTo40 heldOut_AAD_pct *1--> and 2.64 %<!--golden: diag fit_gel_bracket heldOut_AAD_pct *1-->.  Both pass.  A fit can predict the flux
and still be unsure of c_gel, so read the interval and not only the verdict.

## The fitted record, and the bench on it

`fit_gel_bracket` writes `constant/assets/UF10_labstak_fitted.dat`.  It carries
c_gel and the declared sieving in `gel {}`, and k in `film {}` with the bench it
belongs to: 0.036 m2, 298.15 K, 300 L/h.  Process mode runs the bench at PEG 80 g/L
and 6 bar with `membrane UF10_labstak_fitted;` and types neither.  The flux is
4.4130e-6 m/s<!--golden: kpi modPEG80 J_w_avg *1-->; the declared rig (membrane29) gives 4.475e-6, 1.4 % more.
Change a dataset or the fit block and Process mode refuses the record until the
fit is run again.

A unit of another area must say why the film holds there
(`filmTransfer "...";`); `tutorials/batch/membrane/diafilter07_peg_nacl_fitted_bench`
does.

## The unit error that stopped the first attempt

A feed of water alone leaves the solution-diffusion law no solute: every
modelled flux is 0, chi2 equals the number of points (4 for 4) and the normal
matrix is singular ("check that parameters are independent").  The datasets
therefore declare NaCl at 0.001 mol/m3; its osmotic pressure is about 5 Pa.
The dP column is written in Pa.

## What is declared and what is fitted

* **Fitted:** A_w; then k and c_gel, with A_w held at the declared value.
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
  Gaussian (seed 1009, flux sigma 3 %, in each file's header).  The fit
  announces them as GENERATED: a verdict on them is a statement about the
  machinery, never about physics.  The noise-free PEG points come from a
  membrane a millionth of the rig's: on 0.036 m2 the channel concentrates its own
  feed and the mean flux is 0.1 % below the law's at the inlet.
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
* **No measured flux is fitted with the gel law.**  The group-B conversions carry
  no PEG term.
* **k belongs to this channel and this flow.**  The fit does not say what it is at
  another crossflow.
* The fitted A_w of three points (group B) is a number with a wide interval,
  not a membrane property.

## Balances and energy

A fit closes no balance: no unit runs.  In Process mode the mass and the solutes of
the module close to round-off.  The isothermal duty is not published: the NaCl
record has no liquid heat capacity.
