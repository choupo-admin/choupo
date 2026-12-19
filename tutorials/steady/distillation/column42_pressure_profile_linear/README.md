# A pressure per stage: the linear profile

`column06_fullMESH` with a declared pressure profile,

```
P                1.01325 bar;                              // stage 1
pressureProfile  { model linear;  trayDrop 0.5 kPa; }
```

Stage 1 is the top tray (total condenser) at `P`; every tray below adds one
`trayDrop`; the reboiler (stage 15) lies at `P + 14 * trayDrop` = 1.08325 bar.
The alternative is `bottom <P_N>;` (the reboiler's pressure; the drop per tray
is then `(P_N - P) / 14`).  Exactly one of the two.

The feed is declared at 1.1 bar (a pumped feed): a stream feed whose own pressure
is below its stage's (stage 8: 1.04825 bar) is refused.

What it changes: every stage's K values, enthalpies and liquid-stability test
use the stage's own pressure; the bottoms leave at the reboiler's pressure; the
distillate, the reflux and the decanter stay at stage 1's pressure (no
condenser drop: no source gives one).  `trayDrop 0 kPa` is column06, to the
last digit.

What it publishes (only when declared): the profile's `P` column [kPa] and the
KPIs `P_top_bar`, `P_bottom_bar`.

What it refuses, by name: `model hydraulic;` (not built), Wang-Henke / packed /
rate-based (total reflux on trays is accepted since C765), a `reaction {}`, a computed `efficiency {}` or
`hydraulics {}`, the sensible-datum enthalpy surface, a stream feed below its
stage's pressure, and a `pressureDesign` below the reboiler's pressure.

Against column06 (uniform pressure): T_bottom 385.06 K against 382.72 K, reboiler
duty 1343.73 kW against 1338.47 kW.

The 0.5 kPa per tray is an input of this tutorial, not a measurement.
Theory Guide, section "The pressure of each stage" (`sec:column-pressure-profile`).
