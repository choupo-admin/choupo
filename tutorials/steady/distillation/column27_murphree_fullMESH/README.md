# Real trays inside the full MESH (Murphree vapour efficiency 0.70)

The benzene/toluene column of `column06_fullMESH` with one line added:
`murphreeEfficiency 0.70;`.  `nStages 15` now counts 14 **real trays** and the
reboiler.

## The rows

Neither MESH Newton carries the vapour as an unknown; it is eliminated.  With
an efficiency the elimination is a recursion from the reboiler upwards (stages
count from the top; total condenser, so stage 1 is the top tray):

```
  y_15 = K_15 x_15                               reboiler: an equilibrium device
  y_j  = y_{j+1} + E_MV (K_j x_j - y_{j+1})      trays j = 14 ... 1
```

Every component and enthalpy balance reads this `y_j`.  The summation row
`sum_i y_j,i = 1` still puts each tray's liquid at its bubble point.  Under a
partial condenser stage 1 would be the condenser and stay at equilibrium too.

## What to look at

* `x_D(benzene)`: 0.9459 here against 0.9776 on ideal stages (`column06`).
* The run line `[column] Murphree vapour efficiency E_MV = 0.7 in the MESH rows`:
  it names the trays, the equilibrium devices and the Jacobian used (dense
  finite differences: a tray's vapour depends on every stage below it).
* `column11_murphree`: the same efficiency on the bubble-point method.

## Limits

One declared number for every tray and component.  The efficiency computed
from tray geometry (`efficiency { model ...; }`) is on the bubble-point,
total-reflux and full-MESH paths (`column37_yanagi_efficiency_fullMESH`).  Nothing measured stands behind this case: it is the
witness of the equations, held by `check_murphree_mesh` against the
bubble-point method at the same efficiency.
