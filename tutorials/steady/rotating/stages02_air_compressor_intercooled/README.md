# stages02_air_compressor_intercooled -- the same four stages with intercoolers

The compressor of `stages01_air_compressor_chain` with a `phaseChanger`
between stages that returns the gas to 298.15 K (`outletT`; the duty is a
result).  Equal ratio 2 per stage, eta 0.85, 100 kg/s of air (3.466 kmol/s), 1 to 16 bar.
`whole` is the same reference machine (one compressor, eta 1, 1 to 16 bar) on
the twin stream `feedTwin`.  Every figure is a row of `expected`.

## What the run shows

* Every stage takes the same gas (298.15 K, ratio 2) and so does the same work: **7.745**<!--golden: kpi stage1 W_shaft_kW *1e-3--> MW, outlet **374.45**<!--golden: kpi stage1 T_out--> K, in all four stages.
* Total work of the four stages: **30.98**<!--golden: kpi stage1 W_shaft_kW & kpi stage2 W_shaft_kW & kpi stage3 W_shaft_kW & kpi stage4 W_shaft_kW *1e-3--> MW, against 44.78 MW without intercooling (`stages01`, its own rows), and 36.10<!--golden: kpi whole W_isen_kW *1e-3--> MW for the isentropic single machine.  The saving is 30.8% (hand check).
* Each of the three coolers removes **7.746**<!--golden: kpi cooler1 Q_kW *-1e-3--> MW, as much as one stage's work: the heat of compression taken out between stages.  The plant boundary heat is 23.24 MW (three coolers).
* Total work below the isentropic single machine's is not an efficiency above one: the stages compress cooled gas, which is a different path.

## Closures

Mass 100 %, element balance 0.0000 % off, energy boundary residual -2.60 kW
(0.003 % of the energy exchanged), the same outlet-temperature tolerance as in `stages01`.

## What to try

Change an `outletT`; remove one cooler; compare with `compressor03_staged_design`,
which sizes the same idea as a design sheet.
