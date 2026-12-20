# valve03_propane_letdown_evaporator — one boiling temperature, shown twice

The cold side of a propane chiller on Peng-Robinson.  Liquid propane
(36 kmol/h, 300 K, 13.8 bar) is throttled to 3.45 bar and then boiled to
saturated vapour at that pressure.

| | T (K) | vapour fraction |
|---|---|---|
| after the valve | **263.170** | 0.2449 |
| after the evaporator | **263.170** | 1 |

The evaporator takes 129.77 kW, all of it latent: propane enters already at
its boiling temperature.  Figures are the case's `expected` rows.

## The lesson

1. A pure fluid boils at one temperature at each pressure.  Two units at
   3.45 bar must show the same one.
2. On an equation of state that temperature is where the liquid and the
   vapour have equal fugacity, ln phi_L = ln phi_V.  It is a result of
   Peng-Robinson, not a number read from a vapour-pressure table.
3. The record's vapour-pressure curve passes 3.45 bar at 262.232 K.  The
   0.94 K between the two is the model error of the cubic.  Mixing the two
   numbers in one flowsheet would make a "saturated vapour" that the same
   package calls a liquid.

Theory Guide: "The saturation line of a pure component".

## What to try

Change the pressure of the valve and watch both temperatures move together.
Raise it above 42.48 bar, propane's critical pressure: there is no boiling
temperature any more, and the evaporator refuses and says why.
