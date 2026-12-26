# column44_klemola_mvr -- the C4 splitter with a heat pump, and its exergy

The industrial i-butane/n-butane splitter of `column14_klemola_c4_splitter`
(Klemola and Ilme, Ind. Eng. Chem. Res. 35 (1996) 4579; the column block is
column14's, unchanged) with a mechanical-vapour-recompression (MVR) heat
pump: the overhead vapour is compressed until it condenses in the reboiler
coil hotter than the reboiler boils.  Backlog C759.

```
ovhVapour -> mvrCompressor -> reboilerCoil -> mvrValve -> refluxSubcooler -> ovhReflux
```

## Declared values: cited and assumed

Kiss, Flores Landaeta and Infante Ferreira, Energy 47 (2012) 531-542 (the
review of heat-pump distillation, in the literature folder), gives two of the
four:

* CITED, Table 3 note (p. 539): boiler efficiency 0.85 and efficiency of
  electricity conversion 0.42 (primary factor 2.38).  Used here: steam
  duty / 0.85 and shaft work / 0.42.  The earlier grid factor 0.40 was an
  assumption and is replaced.
* ASSUMED, not in Kiss 2012: compressor isentropic efficiency 0.75 (the paper
  gives no machine efficiency, only the resulting COP) and approach
  dTmin = 5 K between the coil's outlet (its cold end, bubble point) and the
  reboiler's boiling temperature 335.085 K (the paper gives the boiling-point
  difference dTb and the lift dTlift of each case, not a heat-exchanger
  approach); the discharge pressure (1100 kPa) is the one that gives 340.16 K
  at that end.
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
| reboiler duty of the column | 10125.6 kW<!--golden: kpi splitter Q_reboiler_kW --> | 10125.6 kW (same column) |
| supplied by the heat pump (coil) | 0 | 7845.2 kW<!--golden: kpi reboilerCoil Q_kW *-1 --> |
| steam trim | 10125.6 kW | 2280.4 kW (22.5 %) |
| column condenser duty | 10526.2 kW<!--golden: kpi splitter Q_condenser_kW *-1 --> | to cooling: 3438.3 kW<!--golden: kpi refluxSubcooler Q_kW *-1 --> (the rest went into the coil) |
| compressor shaft work | 0 | 757.3 kW<!--golden: kpi mvrCompressor W_shaft_kW --> |
| COP (coil duty / work) | -- | 10.36 |
| primary energy (steam/0.85, electricity/0.42, Kiss 2012) | 11912 kW | 4486 kW (-62.3 %) |
| exergy purchased (steam at 400.3 K, shaft work) | 2584 kW | 1339 kW (-48 %) |
| exergy efficiency, W_sep_min / purchased | 7.3 % | 14.1 % |

W_sep_min = 188.6 kW is the engine's least work of separation of the feed
into the two products (`exergyBalance_byUnit.csv`, PLANT row).  The PLANT row
of THIS run also prints eta_II = 0.249: that is W_sep_min over the SHAFT work
only, blind to the steam trim; the 14.1 % above counts both.

## The second-law ledger per unit (engine, T0 = 298.15 K, kW destroyed)

| unit | exergy destroyed |
|---|---|
| column (before and after, the same column) | 1185.7 (ledger efficiency 0.122) |
| compressor | 167.9 |
| reboiler coil | -92.8 (ALARM, see below) |
| valve | 93.8 |
| reflux subcooler | 200.0 |
| heat-pump loop, sum | 368.7 |

The engine's ledger takes each heat at the stream temperature that favours
the unit, so every value is a LOWER BOUND, and a negative one is a violation:
the coil's -92.8 kW (-311 W/K) is the package's entropy of condensing this
mixture at 11 bar being 1.4 % larger than its enthalpy allows at the coil's
cold end (the same value with a `heater` in the coil's place: the phase changer
is not the cause).  It was -46.9 kW on the Watson estimate of the latent heats
that the sourced data of 2026-12 replaced, so that estimate was not the cause
either.  Open engine finding, not hidden.  By hand, the
temperature-difference loss of the coil is T0 Q (1/T_reboiler - 1/T_coil) =
104 kW; and the loss of steam condensing at 400.3 K against the reboiler's
335.1 K, which the engine's ledger does not see because the steam is a
utility, not a unit, is 1468 kW before and 331 kW after.  That is where the
heat pump pays: it takes the purchase of grade out of a step that destroyed
more exergy than the whole column.

## Against Kiss 2012 (a comparison, not an anchor)

Table 3 of the review (p. 539) lists MVR on close-boiling splits: butane /
isobutane dTb 15 K, lift 20 K, COP 6.4, primary-energy saving 69 %; dTb 12.9
K, lift 35.8 K, COP 7.2, 72 %; 1-butene / n-butane dTb 10 K, COP 5.5, 63 %;
propane / propylene dTlift 24.9 K, COP 7.5, 73 %.  Table 2 (p. 538) quotes
COP about 6.44 with 29 % utility savings and 33 % energy savings for two
butane splitters.  Ours: dTb 15 K, lift 21.7 K, COP 10.36, primary-energy
saving 62.3 % (steam trim 22.5 %).  The COP is above the published 6.4-7.5
because it is coil duty over the isentropic-at-0.75 shaft work with a 5 K
approach and no driver or heat-exchanger losses, while the published figures
are of heat-pump designs with their own definitions of lift; the saving is at
the low end because the loop covers only 77.5 % of the reboiler (the rest of
the overhead heat is below the reboiler's temperature).  The two agree in
kind, not in number, and the paper's own cases differ among themselves by
more than the difference of ours.

## The compressor's isentropic end (C1011 E3, 2026-12-26)

At the entropy of the suction the outlet at 11 bar is two-phase: 341.50 K with a
vapour fraction of 0.972<!--golden: kpi mvrCompressor vf_out_isen -->.  Until that date the search stayed on the vapour
branch and answered 337.78 K, below the bubble point; the shaft work was
754.4 kW (now 757.3) and the coil 7842.6 kW (now 7845.2).  Work rises, where one
fluid's falls, because this package's entropy of condensation is 1.4 % larger
than its enthalpy allows (the finding above).

## Reading

* The column destroys 1186 kW against 10126 kW of reboiler heat (11.7 %): the
  distillation itself is not the villain.  Most of the exergy of the steam is
  lost earlier, in the drop from 400 K to the 335 K at which the reboiler boils.
* The lift is small (pressure ratio 1.67, 21.7 K) because the splitter's
  top and bottom differ by 15 K: COP 10.4.
* The heat pump covers 77.5 % of the reboiler.  The rest cannot come from the
  overhead: of the 10526 kW the condenser removes, 3438 kW is subcooling the
  reflux to 18.5 C and flash recondensation at 318 K, below the reboiler's
  temperature.

## Balances (the engine's, from this run)

mass 100.0000 %, elements worst 0.0000 %; every unit's energy closes;
the loop's first law agrees with the
column's condenser: H(ovhVapour) - H(ovhReflux) = 10526.22 kW against
Q_condenser 10526.22 kW, i.e. coil 7845.2 + subcooler 3438.3 - work 757.3.
