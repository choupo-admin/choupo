# column26b_butanol_water_decanter_split -- a decanter whose water layer is split

The column of `column26_butanol_water_decanter` (30 kmol/h water + 70 kmol/h
1-butanol at 370 K, 1 atm; 10 stages, `model fullMESH;`, feed on stage 5,
distillate 28 kmol/h; UNIQUAC liquid with the liquid-liquid fit of Winkelman,
Kraai and Heeres, *Fluid Phase Equilibria* 284 (2009) 71-79, Table 2;
ideal-gas vapour), with ONE difference: the decanter's return policy.

    condenser
    {
        type    decanter;
        T       313.15 K;
        reflux  organic;        // the butanol layer returns whole
        aqueous                 // the water layer is split
        {
            reflux   0.30;      // 30 % of it returns, the rest is the distillate
            returnT  353.15 K;  // the recycle is heated before it enters
        }
    }

## What it shows

Plants with a heteroazeotropic overhead seldom send a whole layer away: the
entrainer-rich layer is refluxed in full and part of the other layer is
returned too, often warmed, so that the reflux is larger than the lever rule
of the two layers alone gives.  The block named after the OTHER layer declares
that policy:

* `reflux <fraction>;` -- the share of that layer returned (`none` or no block:
  the whole layer leaves, column26's behaviour, number for number);
* `product <flow>;` -- instead of the share, the layer's product as a molar
  flow.  It IS the column's distillate; the share returned becomes a result and
  the degree of freedom is closed by `refluxRatio`;
* `returnT <T>;` -- optional: the recycle is heated to this temperature.

Each form replaces exactly ONE row of the decanter's rows in the column's
Newton, the reflux-ratio row:

| policy | row |
|---|---|
| whole other layer leaves (default) | R (1 - w) - w = 0 |
| `reflux f` | R (1 - f) w_s - (w_w + f w_s) = 0 |
| `product` + `refluxRatio` | R - R_declared = 0 |

(w_w, w_s: the fractions of the condensate that are the whole layer and the
split layer.)  The reflux is two liquids returned side by side: its
composition is their flow-weighted sum and its enthalpy is priced layer by
layer, each at its own return temperature.

## Numbers of this run

| | column26 (whole layer) | this case |
|---|---|---|
| condensate, kmol/h | 64.01 | 67.93 |
| organic layer, kmol/h (all returned) | 36.01 | 27.93 |
| aqueous layer, kmol/h | 28.00 | 40.00 |
| aqueous returned, kmol/h | 0 | 12.00 at 353.15 K |
| distillate, kmol/h (declared) | 28.00 | 28.00 |
| reflux ratio R = reflux / distillate (a result) | 1.2862 | 1.4261 |
| condenser, kW | -869.31 | -905.72 |
| return heater `Q_refluxHeater_kW`, kW | -- | 10.30 |
| reboiler, kW | 900.33 | 926.44 |

The distillate is the water layer in both (water 0.982562, the binodal at
313.15 K) and the bottoms are the same 96.5 % butanol, because the distillate
rate is the same: what the split buys is reflux, and it is paid in duty.

## What is refused, by name

* a `product` larger than the layer (a `refluxRatio` below the lever ratio of
  the layers): the layer cannot supply it;
* `product` without `refluxRatio`; `product` and `distillateRate` that disagree;
  `reflux` and `product` in one block;
* `refluxRatio` beside a declared share (the share fixes the reflux);
* a share of 1 (both layers returned whole: no distillate);
* `returnT` below the decanter temperature, or for a layer none of which returns.

## What it does NOT model

A product drawn from both layers (the distillate would be two liquids), a
volumetric product flow, the heater as a sized exchanger.  The analytic MESH
Jacobian does not carry the split policy's row: the run announces coloured
finite differences.

## Target

No published target; logic checks only (MinMax):

* mass, element and energy closure of the plant (reports/balances): the three
  duties sum to the enthalpy change of the streams, 926.44 - 905.72 + 10.30 =
  31.02 kW;
* the reboiler duty read on the reboiler's own envelope from the solved stage
  traffic equals the one from the overall balance (926.437853 kW both), which
  holds only if the return heater's duty is the one the top tray saw;
* with `aqueous { reflux none; }` the run reproduces column26 (R 1.28622858,
  reboiler 900.3337 kW);
* the liquid-liquid closure of the decanter, about 5e-15.
