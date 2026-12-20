# hxWorkflow2b_rate_designed_dittus_boelter -- the same exchanger, the tube-side film on Dittus-Boelter

`hxWorkflow2_rate_designed` rates a fixed 105-tube, 2-pass bundle with the tube-side film on Gnielinski. This sibling changes ONE word, `tubeSide { model DittusBoelter; }`; the geometry, the streams, the shell law (Kern) and the flow arrangement are the same. The difference between the two runs is the law's alone.

## Run it

`runCase tutorials/steady/heat/hxWorkflow2b_rate_designed_dittus_boelter`; fast.

## What the run gives (against `hxWorkflow2_rate_designed`)

| quantity | Dittus-Boelter (this case) | Gnielinski (`hxWorkflow2_rate_designed`) |
|---|---|---|
| tube-side Reynolds number | 71696.4<!--golden: kpi hx Re_tube--> | 71696.4<!--golden: @steady/heat/hxWorkflow2_rate_designed kpi hx Re_tube--> |
| tube-side Nusselt number | 357.77<!--golden: kpi hx Nu_tube--> | 416.16<!--golden: @steady/heat/hxWorkflow2_rate_designed kpi hx Nu_tube--> |
| overall U, W/(m2 K) | 3932.3<!--golden: kpi hx U--> | 4129.6<!--golden: @steady/heat/hxWorkflow2_rate_designed kpi hx U--> |
| duty Q, kW | 1847.06<!--golden: kpi hx Q_kW--> | 1885.22<!--golden: @steady/heat/hxWorkflow2_rate_designed kpi hx Q_kW--> |
| hot outlet, K | 315.268<!--golden: kpi hx T_hot_out--> | 314.963<!--golden: @steady/heat/hxWorkflow2_rate_designed kpi hx T_hot_out--> |
| cold outlet, K | 311.050<!--golden: kpi hx T_cold_out--> | 311.278<!--golden: @steady/heat/hxWorkflow2_rate_designed kpi hx T_cold_out--> |
| heat-transfer area, m2 | 30.585<!--golden: kpi hx area--> | 30.585<!--golden: @steady/heat/hxWorkflow2_rate_designed kpi hx area--> |

The Reynolds number and the area are equal in the two cases (same bundle, same flow): the area is a property of the geometry, never of the film law. The left column is the golden of this case; the right column is read from the golden of `hxWorkflow2_rate_designed`. The Nusselt number changes by itself; U, Q and the outlets follow from it through the resistances, the shell side being unchanged.

## Hypotheses

* The geometry is a fixed given (`model geometry;`), the bundle designed in `hxWorkflow1_design_from_duty`; the case rates it, it does not size it.
* Single-phase clean service; both films are correlations, each with its own validity window.
