# diafilter07: the bench fit taken to the plant

`diafilter06_peg_nacl_to_targets` runs 1000 L of PEG 20 000 and salt with a film
coefficient and a gel concentration that somebody declared.  Here they come from a
bench: a fit writes them into a membrane record, with their uncertainty, and the
campaign reads the record.

## Run it

```
runCase tutorials/batch/membrane/diafilter07_peg_nacl_fitted_bench props   # the fit
runCase tutorials/batch/membrane/diafilter07_peg_nacl_fitted_bench         # the campaign
```

The bench points are GENERATED, not measured (`source synthetic`): the engine's own
flux on the declared rig of `membrane29_labstak_m20_peg_nacl` with 3 % of noise.
The fit is `fit_gel_bracket` of `membrane30_uf_bench_fit`, whose README compares it
with a poorer design.  It gives k = 3.2639e-6 m/s<!--golden: diag fit_gel_bracket fit.0.value *1--> +- 1.538e-7<!--golden: diag fit_gel_bracket fit.0.ci95 *1--> and
c_gel = 309.61 kg/m3<!--golden: diag fit_gel_bracket fit.1.value *1--> +- 14.98<!--golden: diag fit_gel_bracket fit.1.ci95 *1-->.

## What the campaign reads

```
operation
{
    membrane     UF10_labstak_fitted;     // the record the fit wrote
    transport    gelPolarisation;
    ...
    area         5.072;                   // m2
    filmTransfer "the same channel and the same crossflow velocity as the bench: ...";
}
```

There is no `k_film` and no `transportParameters {}`: both are in the record.  The
gel concentration belongs to the polymer.  The film coefficient belongs to a channel
and a flow, and this one was measured on 0.036 m2.  Taking it to 5.072 m2, 141 times
the area, is an assumption, so the case has to write it.  The run prints it and lists
it with its warnings.  Without `filmTransfer` the engine refuses to run.

Change a bench point, the fit block or the record and the campaign refuses the
record until the fit is run again.

The recipe switches at c_gel/e of the FITTED record, 113.899 kg/m3<!--golden: kpi retentate c_gelOverE_PEG20000 *1-->, typed in kmol/m3.
If you fit other points, take the new value from the fit's report.

## Result

| | on the fit | by hand | on the declared rig (`diafilter06`) |
|---|---|---|---|
| the switch, s | 19055.83<!--golden: kpi retentate arc1_tEnd_s *1--> | 19055.84, `int dV/(A J)` with `J = k ln(c_g V/m)` | 18487.53 |
| volume at the switch, L | 43.8989<!--golden: kpi retentate V_final_m3 *1000--> | 43.8989, `m e/c_gel` | 45.3051 |
| flux of the wash, L/(m2 h) | 11.7500<!--golden: kpi retentate arc2_J_w_mean_LMH *1--> | 11.7500: at c_gel/e the flux IS k | 12.2000 |
| the end, s | 29478.48<!--golden: kpi retentate t_end *1--> | 29478.48, the switch plus `N V/(A k)` | 28847.28 |

The fit makes the campaign 2.2 % longer than the rig that generated its points.
That is the noise of the bench, carried to the plant.

## Limits

* Nothing here is measured.  The case shows how a fit reaches a plant, not that this
  plant would take 8.19 h.
* The intervals of k and c_gel are not carried into the time: the run uses the fitted
  values.
* Nothing tests the film's transfer to the larger area.

## Closures

Mass and every element close to round-off.  The energy balance is not claimed: the
pump work is not on the ledger.
