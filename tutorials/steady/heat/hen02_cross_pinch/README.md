# hen02_cross_pinch — one match across the pinch

The network of `hen01_four_stream_mer` with **one match moved**: the first
exchanger on H1 puts heat into the cold end of C2.  Its hot side (150 → 135 °C)
lies above the pinch (hot side 90 °C) and its cold side (25 → 35 °C) below the cold
pinch (70 °C), so the heat it moves **crosses** the pinch: **30 kW**<!--golden: kpi recH1C2cross Q_kW-->.

Nine unknowns (four areas, four utility duties, the split of H2) are solved by a
`designSpec` for nine terminal temperatures; the two H2 branches leave at the same
temperature, and a cooler follows their mixer (the network needs it now).

## What the run shows

* The targets are those of the same four streams: **107.5 kW**<!--golden: kpi pinch Q_H_min_kW-->
  of heating and **40 kW**<!--golden: kpi pinch Q_C_min_kW-->  of cooling.
* The network uses **137.5 kW**<!--golden: kpi pinch Q_heat_current_kW--> of heating
  and **70 kW**<!--golden: kpi pinch Q_cool_current_kW--> of cooling: both exceed their
  targets by the heat that crossed (the first-law identity the pass already prints:
  excess heating = excess cooling = the crossing heat).
* **Energy closure** is gated (declared synthetic formation datum; `energy=HOLDS`).
* Eight units where seven are the least: the cross match costs a unit and a cooler.
