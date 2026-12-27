# The relief valves of an exchanger: a broken tube and a liquid shut in

The gas cooler of `heatExchanger06_gas_cooler_in_tubes`, unchanged: 100 kmol/h
of nitrogen at 1 atm in 160 tubes of 16 mm bore, cooled by water at 3 bar abs
in the shell. The two sides are built for different pressures, 1 bar gauge for
the tubes and 3 bar gauge for the shell, so each side has its own relief valve,
set at that side's own design pressure (`side tube;` and `side shell;` in
`system/postDict`).

Before you run it: a tube breaks. Which side is in danger, and how much water
crosses, a trickle or a good part of the 27 t/h that flow through the shell?

## Result

| valve | cause | what passes | flow, kg/h | area, mm² |
|---|---|---|---|---|
| tubes | outlet blocked | all the nitrogen | 2801<!--golden: equipment hx/psv_tube values.blocked_hotOut_W--> | 1601<!--golden: equipment hx/psv_tube values.blocked_hotOut_A--> |
| tubes | one tube broken | water | 18036<!--golden: equipment hx/psv_tube values.rupture_W--> | 497<!--golden: equipment hx/psv_tube values.rupture_A--> |
| shell | water shut in and heated | water | 20.5<!--golden: equipment hx/psv_shell values.expansion_W--> | 0.342<!--golden: equipment hx/psv_shell values.expansion_A--> |

On the tube side the blocked outlet governs. The water of the broken tube is
six times the mass of the nitrogen and needs a third of the area, because it is
some four hundred times denser. Load and area are two different questions.

## One broken tube

The tube breaks clean across and the water enters through both ends, 402 mm²<!--golden: equipment hx/psv_tube values.rupture_Ao-->
in all. The shell may reach 4.313 bar<!--golden: equipment hx/psv_tube values.rupture_P_high--> abs, its own accumulated
design pressure; the tube side relieves at 2.220 bar<!--golden: equipment hx/psv_tube values.rupture_P1_abs--> abs:

```
W = 0.61 x 402.1e-6 m2 x sqrt(2 x 996.6 kg/m3 x 209316 Pa) = 5.01 kg/s = 18036 kg/h
```

At the pressure of the run, 3 bar abs, the same hole passes 11010 kg/h<!--golden: equipment hx/psv_tube values.rupture_W_run-->.
The valve is sized for the larger one, because the break may come on the day the
shell is at its limit.

A mental check: a hole of 4 cm², water, two bar behind it. The speed is
`sqrt(2 dP/rho)`, about 20 m/s, less the 0.61 of a sharp edge. Twelve meters
per second through 4 cm² are 5 liters per second.

The opposite break is no cause: the nitrogen side cannot pass 2.220 bar abs and
the shell valve opens at 4.013. The table of the run says `notCause` and gives
no area.

## A liquid shut in

Someone closes both water valves while hot nitrogen keeps flowing. The 86.7 kW<!--golden: equipment hx/psv_shell values.expansion_Phi-->
now heat a liquid that cannot leave:

```
q = beta Q / (rho cp) = 2.75e-4 x 86714 / (996.6 x 4180) = 5.72e-6 m3/s = 0.34 L/min
```

The valve it needs has an opening of 0.34 mm², smaller than any that is made.
What the calculation says is that a valve must exist: without one the pressure
of a full, closed shell rises by several bar for each degree.

The volume of trapped water does not appear. A larger shell holds more water,
which warms more slowly and expands as much in total: the two cancel.

## What the case declares, and what it leaves open

* `dischargeCoefficient 0.61`: the coefficient of a sharp edge. The shape of a
  broken end is a judgement, so there is no default.
* `notCredible`: the shell's outlet blocked by a pump that stops at 2.5 bar
  gauge. This is an invented fact of the exercise; in a plant it is a pump
  curve that someone has read.
* the rest of the family is listed as `NOT DECLARED` or `does not apply`, on the
  screen and in `reports/equipment/reliefScenarios.csv`.

## What to try

1. Set `pressureDesignTube 3.0;`. The two sides are now equally strong, and the
   row of the broken tube says `opens`: the shell at its limit opens the tube
   side's valve and cannot raise the pressure further, so no area is needed.
2. Set `pressureDesignTube` and `pressureDesign` to 3.4. The row says
   `notCause`: raising the weak side is what removes the cause.
3. Put `side tube;` on the thermal expansion with `blockedStream hotTube;`. Read
   why the engine refuses.

## Limits

The load is a steady flow. The first milliseconds after the break, a pressure
wave in a side full of gas, are not here. The nitrogen already in the tubes and
its own flow are not added to the water. Nothing here was compared with a
measured relief load.

Theory: Theory Guide, sections "A broken tube" (`sec:relief-rupture`) and "A
liquid shut in and heated" (`sec:relief-expansion`).
