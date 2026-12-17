# column44_klemola_mvr -- the C4 splitter with a heat pump, and its exergy

The industrial i-butane/n-butane splitter of `column14_klemola_c4_splitter`
(Klemola and Ilme, Ind. Eng. Chem. Res. 35 (1996) 4579; the column block is
column14's, unchanged) with a mechanical-vapour-recompression (MVR) heat
pump: the overhead vapour is compressed until it condenses in the reboiler
coil hotter than the reboiler boils.  Backlog C759.

```
ovhVapour -> mvrCompressor -> reboilerCoil -> mvrValve -> refluxSubcooler -> ovhReflux
```

## Declared assumptions (the paper is silent; no cited MVR source in the literature folder)

* compressor isentropic efficiency 0.75; approach dTmin = 5 K between the
  coil's outlet (its cold end, bubble point) and the reboiler's boiling
  temperature 335.085 K; the discharge pressure (1100 kPa) is the one that
  gives 340.16 K at that end.
* primary energy: steam from a boiler at 0.85, electricity from a grid at
  0.40 (primary factor 2.5).
* exergy of the purchased steam at the steamLP record's own temperature,
  400.3 K, T0 = 298.15 K.

## What the engine cannot do yet

A column publishes only its products and side draws (`ColumnPublish.cpp`
lines 488-509): not its top vapour V1 = (R+1) D, not its reflux.  Its
reboiler duty is a heat PORT that cools one supplier (docs/ai/energy.md
sec. 4), so a stream cannot supply a part of it.  The loop is therefore built
BESIDE the column: `0/ovhVapour` is declared at the column's own top state
(distillate composition, V1 = 1766.8 kmol/h, T_top, P_top) and the first law
of the loop is checked against the column's own condenser (below).  The steam
trim is computed here, not wired.

## Before and after

| | column14 (before) | column44 (after) |
|---|---|---|
| reboiler duty of the column | 9762.2 kW<!--golden: kpi splitter Q_reboiler_kW --> | 9762.2 kW (same column) |
| supplied by the heat pump (coil) | 0 | 7468.9 kW<!--golden: kpi reboilerCoil Q_kW *-1 --> |
| steam trim | 9762.2 kW | 2293.3 kW (23.5 %) |
| column condenser duty | 10153.0 kW<!--golden: kpi splitter Q_condenser_kW *-1 --> | to cooling: 3438.3 kW<!--golden: kpi refluxSubcooler Q_kW *-1 --> (the rest went into the coil) |
| compressor shaft work | 0 | 754.4 kW<!--golden: kpi mvrCompressor W_shaft_kW --> |
| COP (coil duty / work) | -- | 9.90 |
| primary energy (steam/0.85, electricity/0.40) | 11485 kW | 4584 kW (-60 %) |
| exergy purchased (steam at 400.3 K, shaft work) | 2491 kW | 1340 kW (-46 %) |
| exergy efficiency, W_sep_min / purchased | 7.6 % | 14.1 % |

W_sep_min = 188.6 kW is the engine's least work of separation of the feed
into the two products (`exergyBalance_byUnit.csv`, PLANT row).  The PLANT row
of THIS run also prints eta_II = 0.250: that is W_sep_min over the SHAFT work
only, blind to the steam trim; the 14.1 % above counts both.

## The second-law ledger per unit (engine, T0 = 298.15 K, kW destroyed)

| unit | exergy destroyed |
|---|---|
| column (before and after, the same column) | 1137.3 (ledger efficiency 0.127) |
| compressor | 165.5 |
| reboiler coil | -46.9 (ALARM, see below) |
| valve | 90.2 |
| reflux subcooler | 203.5 |
| heat-pump loop, sum | 412.8 |

The engine's ledger takes each heat at the stream temperature that favours
the unit, so every value is a LOWER BOUND, and a negative one is a violation:
the coil's -46.9 kW (-157 W/K) is the package's entropy of condensing this
mixture at 11 bar being 0.7 % larger than its enthalpy allows at the coil's
cold end (the same value with a `heater` in the coil's place: the phase changer
is not the cause).  Open engine finding, not hidden.  By hand, the
temperature-difference loss of the coil is T0 Q (1/T_reboiler - 1/T_coil) =
99 kW; and the loss of steam condensing at 400.3 K against the reboiler's
335.1 K, which the engine's ledger does not see because the steam is a
utility, not a unit, is 1415 kW before and 332 kW after.  That is where the
heat pump pays: it takes the purchase of grade out of a step that destroyed
more exergy than the whole column.

## Reading

* The column destroys 1137 kW against 9762 kW of reboiler heat (11.6 %): the
  distillation itself is not the villain.  Most of the exergy of the steam is
  lost earlier, in the drop from 400 K to the 335 K at which the reboiler boils.
* The lift is small (pressure ratio 1.67, 21.7 K) because the splitter's
  top and bottom differ by 15 K: COP 9.9.
* The heat pump covers 76.5 % of the reboiler.  The rest cannot come from the
  overhead: of the 10153 kW the condenser removes, 3438 kW is subcooling the
  reflux to 18.5 C and flash recondensation at 318 K, below the reboiler's
  temperature.

## Balances (the engine's, from this run)

mass 100.0000 %, elements worst 0.0000 %; every unit's energy closes
(compressor within 0.17 kW of 754.4); the loop's first law agrees with the
column's condenser: H(ovhVapour) - H(ovhReflux) = 10152.97 kW against
Q_condenser 10152.97 kW, i.e. coil 7468.9 + subcooler 3438.3 - work 754.4.
