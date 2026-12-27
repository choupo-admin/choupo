# hen03_area_optimisation — the network of hen01, its sizes chosen by cost

`hen01_four_stream_mer` sizes its exchangers with a rule: no approach below 20 K.
This case keeps the same nine units and the same four streams and drops the rule.
The optimizer (`system/outerDict`, `method sqp`) chooses the four areas, the split
of H2 and the three utility duties at the **least yearly cost**; the four outlet
temperatures are equalities.

The cost, in thousand EUR per year, is linear: 0.432 per kW of medium-pressure
steam (heater of C1), 0.3456 per kW of low-pressure steam (heater of C2), 0.01152
per kW of cooling water and 1.2 per m² of exchanger.  The first three are the
prices of the utility records over 8000 h; the last is a declared teaching value.

## What the run shows

* The search ends CONVERGED, with its KKT certificate, at 70.01 thousand EUR a year.
  The network of `hen01` costs 73.17 at the same prices.
* Heating **80.578 kW**<!--golden: kpi pinch Q_heat_current_kW--> and cooling
  **13.078 kW**<!--golden: kpi pinch Q_cool_current_kW-->, against 107.5 and 40 kW with
  the 20 K rule.  The pinch pass still runs at 20 K and says that the network is
  below that target: an exchanger works with a smaller approach.
* Areas: H1-C1 **12.861 m²**<!--golden: kpi recH1C1 area-->, H1-C2
  **0.97138 m²**<!--golden: kpi recH1C2 area-->, H2-C2
  **13.616 m²**<!--golden: kpi recH2C2 area-->, H2-C1
  **6.5249 m²**<!--golden: kpi recH2C1 area-->: 33.97 m² where the rule gave 28.37.
* Heating minus cooling is 67.5 kW in both networks: the first law of the four streams.

## By hand

One degree more on C1 is 2.5 kW more steam: 2.5 × 0.432 = 1.08 thousand EUR a year.
The run prints 1.0799 as the price of that condition.  For C2: 3 × 0.3456 = 1.037.
For H1, whose outlet a cooler closes: −2 × 0.01152 = −0.02304.

`bin/curate/c1012_hen_optimum.py` solves the same problem in closed form with a
direct search and no engine: 70.02 thousand EUR, areas within 0.01 m².

## Limits

The certificate is local.  The structure is not chosen: an exchanger that is not
worth its area goes to its lower bound (0.1 m²) and stays in the flowsheet.  The
cost has no charge per unit, and the heaters and the cooler pay no area.

## Try

Change the four `weight 1.2` of the areas to 0.6: the cooler stops.  To 1.6: the
exchanger of H1 and C2 goes to its bound.
