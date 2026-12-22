# Heat on a stage: a side reboiler and an intercooler

The benzene/toluene column of `column06_fullMESH` (15 stages, feed on stage 8,
reflux ratio 2, distillate 50 kmol/h) with heat on two of its trays:

```
stageHeat
(
    { name intercooler;  stage 4;   duty -150 kW;  utility coolingWater; }
    { name sideReboiler; stage 12;  duty  300 kW;  utility steamLP; }
);
```

A positive duty heats the stage, a negative one cools it.

## What it does

Each duty is one term in the energy balance of its stage, and nowhere else:

```
L(j-1) hL(j-1) + V(j+1) hV(j+1) + F hF + Q  =  L(j) hL(j) + V(j) hV(j)
```

Read the vapour flow from the bottom up (first figure):

* the reboiler sends up 122 kmol/h;
* the side reboiler on stage 12 boils more liquid: 153 kmol/h leave it;
* the intercooler on stage 4 condenses part of the vapour: 163 kmol/h arrive
  and 148 kmol/h leave.

The top does not change much. The reflux ratio and the distillate rate fix the
flows above the intercooler, so the condenser duty stays at -1320 kW.

## Result

| | `column06` | this case |
|---|---|---|
| condenser duty [kW] | -1321.3 | -1319.9 |
| stage duties [kW] | none | -150 and +300 |
| reboiler duty [kW] | 1338.5 | 1187.5 |
| benzene in the distillate (mole fraction) | 0.9776 | 0.9825 |

The reboiler gives what is left: 1338.5 - 300 + 150 = 1188.5 kW, and the rest
of the difference is the small change of the products.

## Read it as an engineer

* A side reboiler does not save heat. It moves heat to a colder place: stage 12
  is at 379.4 K, the reboiler at 383.0 K. That pays when a cheaper hot stream
  can serve 379 K and not 383 K. With one steam level, as here, it pays nothing.
* It has a price. The trays below stage 12 see less vapour and separate less.
* An intercooler under a fixed reflux ratio costs heat: every kW it removes is
  made again in the reboiler. In return the trays between the two see more
  liquid and more vapour and separate more. That is why the distillate is purer
  here than in `column06`.

## What the run checks

* The plant's first law closes with the condenser, the two stage duties and the
  reboiler.
* The reboiler duty agrees with the reboiler's own balance.
* `Q_stage_kW` in the stage profile is the heat each stage took, read back from
  the solved flows and enthalpies: -150 on stage 4, 300 on stage 12, zero on
  the others.

## Limits

* `model fullMESH;` only. The other models have no stage energy balance and
  refuse the key.
* Stage 1 and the reboiler stage are refused.
* The duty is given. The area and the cost of the exchangers are not computed,
  and a stage duty cannot be wired to another unit yet.
* The duties are inputs of this tutorial, not data of a real column.

Theory Guide, section "Heat on a stage" (`sec:column-stage-heat`).
