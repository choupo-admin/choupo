# A regulator that fails wide open

The purge gas of `letdown01_ammonia_flashing`, mostly hydrogen and nitrogen at
140 bar, goes down to a fuel header at 2 bar through a regulating valve. A small
drum behind the valve catches any liquid before the burners. The drum is built
for 5 bar gauge: one valve is all that keeps it from a gas at 140 bar.

The regulator fails and opens fully. What must the relief valve of the drum
pass? Before you run it: more or less than the 95 kg/h of normal operation?

## Result

At the relieving pressure, 6.513 bar<!--golden: equipment FuelDrum/psv values.valve_Regulator_P1_abs--> abs:

| cause | flow, kg/h | area, mm² |
|---|---|---|
| the regulator wide open | 218<!--golden: equipment FuelDrum/psv values.valve_Regulator_W--> | 72.8<!--golden: equipment FuelDrum/psv values.valve_Regulator_A--> |
| the gas outlet blocked | 95.0<!--golden: equipment FuelDrum/psv values.blocked_FuelGas_W--> | 31.4<!--golden: equipment FuelDrum/psv values.blocked_FuelGas_A--> |

The failed regulator governs, and nothing in the process decides its load. The
**size of the valve that was bought** does. The run's flow needs a coefficient
Cv of 0.076; the valve installed has 0.25, three times more.

## Where the load comes from

The pressure falls by 95 % across the valve, so the gas chokes in it. Its
pressure-drop ratio stops at `x = 0.7015`<!--golden: equipment FuelDrum/psv values.valve_Regulator_x--> and the expansion factor at 2/3:

```
W_open = 94.8 Cv P Y sqrt(x M / (T Z))
       = 94.8 x 0.25 x 140 x 0.6667 x sqrt(0.7015 x 7.701 / (253.15 x 1.067)) = 313 kg/h
W      = 313 - 95 = 218 kg/h
```

The burners still take the 95 kg/h<!--golden: equipment FuelDrum/psv values.valve_Regulator_W_normal--> of the run, so the relief valve passes
the rest. If the outlet were also blocked, that would be two failures at once.

A choked valve does not feel the pressure behind it: a drum built for 10 bar
gauge would have the same load, and a smaller relief valve because the gas is
denser at a higher relieving pressure.

## What the case declares

* `Cv 0.25` and `xT 0.70` are on the data sheet of the valve. The simulation
  cannot know them; here they are the author's. A Cv too small to pass the run's
  own flow is refused.
* The drum's volume, 2 m³, is one minute of the gas.
* `notCredible`: a fire. The drum runs dry, and the fire equation counts the
  wall that a liquid wets.

## What to try

1. Set `Cv 0.50;`. The next trim size doubles the valve and raises the load from
   218 to 531 kg/h, because the normal flow is subtracted only once. Someone who
   changes that trim years later changes the relief valve without knowing it.
2. Set `Cv 0.05;` and read the refusal.
3. Replace `xT 0.70;` by `FL 0.90;`. The engine says which factor a gas needs.

## Limits

No fittings around the valve. The gas is relieved at the temperature upstream of
the valve, 253 K, five degrees warmer than after the expansion: 1 % more area.
The volume of gas that the high-pressure loop can keep sending is taken as
unlimited. Nothing here was compared with a measured flow.

Theory: Theory Guide, "A control valve fails open" (`sec:relief-valve-open`).
