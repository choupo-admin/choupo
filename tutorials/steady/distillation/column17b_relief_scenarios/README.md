# The relief valve of a column: which cause sets its size

The benzene and toluene column of `column17_exchanger_design` (15 stages,
reflux ratio 2, 50 kmol/h of distillate at 1 atm), unchanged, with one
pressure-relief valve on its shell. A relief valve opens by itself when the
pressure reaches its set pressure, here 2 bar gauge, the design pressure of
the shell. It must pass whatever the column makes at that moment.

Three causes are declared in `system/postDict`: the cooling of the condenser
fails, the distillate line is blocked, the bottoms line is blocked. The engine
computes the three and keeps the largest **area**.

Before you run it: which of the three asks for the largest valve, and by how
much?

## Result

At the relieving pressure, 3.22<!--golden: equipment column17/psv_shell values.cooling_P1_abs--> bar abs:

| cause | what passes the valve | flow, kg/h | area, mm² |
|---|---|---|---|
| cooling failure | overhead vapour at 398.7 K<!--golden: equipment column17/psv_shell values.cooling_T1--> | 13198<!--golden: equipment column17/psv_shell values.cooling_W--> | 3840<!--golden: equipment column17/psv_shell values.cooling_A--> |
| bottoms blocked | toluene, liquid | 4573<!--golden: equipment column17/psv_shell values.blocked_bottoms_W--> | 105<!--golden: equipment column17/psv_shell values.blocked_bottoms_A--> |
| distillate blocked | benzene, liquid | 3940<!--golden: equipment column17/psv_shell values.blocked_distillate_W--> | 88.8<!--golden: equipment column17/psv_shell values.blocked_distillate_A--> |

The failed condenser governs. Its flow is three times that of the blocked
bottoms and its area is 36 times larger: a kilogram of vapour needs far more
room than a kilogram of liquid.

## Where the load comes from

In the run the condenser removes 1312 kW<!--golden: equipment column17/psv_shell values.cooling_Qc-->. When it stops, that heat leaves
as latent heat of the overhead vapour, which has the composition of the
distillate and sits at its dew point at the relieving pressure:

```
W = Qc M / lambda = 1311.58 kJ/s x 78.801 kg/kmol / 28192 kJ/kmol = 3.666 kg/s = 13198 kg/h
```

That is 12 % more than the 11820 kg/h<!--golden: equipment column17/psv_shell values.cooling_W_overhead--> of vapour that leaves the top of the
column in normal operation. Two things make the difference, and only one is
physics:

* the latent heat falls as the pressure rises, from 30871 to 28192 kJ/kmol<!--golden: equipment column17/psv_shell values.cooling_lambda-->
  on the same correlation: 9.5 %;
* the column's own balance divides by 31478 kJ/kmol<!--golden: equipment column17/psv_shell values.cooling_lambda_run-->, the latent heat of
  this case's ideal-gas package, and the valve reads the correlation of the
  substance records: 2 %.

## Why it is an upper bound

The run prints three facts beside the load and gives no credit for any of
them:

* the reboiler supplies 684 kW<!--golden: equipment column17/psv_shell values.cooling_Q_reboiler-->, about half of what the condenser removes.
  Alone it would boil 7478 kg/h<!--golden: equipment column17/psv_shell values.cooling_W_reboiler--> at the relieving pressure;
* it could not even do that: the bottoms boil at 427.8 K<!--golden: equipment column17/psv_shell values.cooling_T_bottoms--> there and the steam
  arrives at 400.3 K<!--golden: equipment column17/psv_shell values.cooling_T_utility-->;
* the feed brings the other half of the heat as vapour (a fraction of 0.697<!--golden: equipment column17/psv_shell values.cooling_feed_feed_vf-->
  in the run), and at the relieving pressure it would arrive as a liquid,
  because it boils there at 410.1 K<!--golden: equipment column17/psv_shell values.cooling_feed_feed_T_bubble-->.

So the real load is smaller and nobody knows it without a dynamic calculation.
A valve is sized on the bound, and the facts say how much is margin.

## The causes nobody computed

A valve fails on the cause left off its list, so the run prints a row for
every cause of the family and writes the table in
`reports/equipment/reliefScenarios.csv`. Here a failed feed valve is **not
credible**, for the reason the case gives (the feed is pumped from a tank at
1 bar). A fire, a broken tube and a liquid shut in are **not declared**: nobody
has judged them yet. Try adding a fire to `notCredible` with your own reason,
and ask whether you would sign it.

## What is not here

No measured column stands behind these numbers. The vapour pressure curves
are used above the range they were fitted in (benzene's ends at 354 K). The
area is the one required; no commercial size is chosen, and the valve has no
price. Theory Guide, *Relief-valve sizing*.
