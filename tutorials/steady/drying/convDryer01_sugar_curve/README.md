# convDryer01_sugar_curve — with the air or against it

Wet sugar (0.20 kg of water per kg of dry solid, 3423 kg/h of dry sugar) and hot air at 420 K are
divided into two equal halves. Each half goes through the same dryer, with 300 m² of contact. In one
the air flows with the solid (co-current), in the other against it (counter-current). Which one
dries further?

The counter-current dryer leaves **0.0047 kg/kg**<!--golden: kpi counter X_final-->, the co-current one 0.0232 kg/kg<!--golden: kpi co X_final-->: five times more
water.

## What to look at

* **The end of the dryer decides.** Co-current, the driest sugar meets used air, cool and humid.
  Counter-current, it meets the fresh air, where the equilibrium moisture is lowest (0.0012 kg/kg<!--golden: kpi co X_equilibrium_inlet_air-->).
* **Most of the area removes little water.** The co-current dryer passes the critical moisture (0.12
  kg/kg) after 6.3 %<!--golden: kpi co position_critical *100--> of its area. All the rest is the falling period.
* **The air pays for the evaporation.** It cools from 420 K to 360 K<!--golden: kpi co T_air_out--> or 354 K<!--golden: kpi counter T_air_out-->; the drier product
  goes with the colder exhaust.

## The number to check

What the solid loses, the air gains. For the co-current dryer, with 0.4754 kg/s of dry sugar and
3.1533 kg/s of dry air (both in the log):

    from the solid  0.4754 × (0.20000 − 0.02318) = 0.0841 kg/s
    into the air    3.1533 × (0.03936 − 0.01270) = 0.0841 kg/s

The run prints 0.0841 kg/s<!--golden: kpi co water_removed_kg_s-->.

## What to try

With `area` changed to 600 m² in both dryers, the co-current one only improves to 0.0206 kg/kg while
the counter-current one reaches 0.0021. More area does not replace a better arrangement.

Before it, `solidDryer02_starved_air` (the air as the limit, without a rate); after it,
`convDryer02_sugar_countercurrent`. Read by the EduTools chapters "Dryer diagnosis" and "Selection
of dryers". The transfer coefficient, the critical moisture and the drying curve are teaching
values, not measured on this sugar. The model keeps the solid at the wet-bulb temperature; real
sugar would warm up near the end.
