# vacuum02_deep_vacuum_three_stage: 20 mbar, and a condenser that must have something to condense

Some products break down before they boil at 0.1 bar. Their columns run at a few hundredths of a bar. This case takes
air from 20 mbar to the atmosphere, a compression of 50 times, in three ejector stages with a condenser after each.

One stage cannot do it. With these efficiencies its pressure stops at 0.905 bar<!--golden: kpi stage1 P_out_zeroLoad *1e-5--> however much steam it gets.

    motive1, load   -> stage1 -> interCondenser1 (313 K) -> knockOut1 -> condensate1, vent1
    motive2, vent1  -> stage2 -> interCondenser2 (313 K) -> knockOut2 -> condensate2, vent2
    motive3, vent2  -> stage3 -> afterCondenser  (313 K) -> afterDrum -> condensate3, exhaust

The air is that of `vacuum01`, 10.04 kg/h<!--golden: kpi stage1 m_suction *3600-->, **declared**. It is dry: the column is taken to have a heavy overhead whose
vapor in the vent is neglected.

## What to look at

* **The steam.** 29.99<!--golden: kpi stage1 m_motive *3600-->, 17.44<!--golden: kpi stage2 m_motive *3600--> and 19.23 kg/h<!--golden: kpi stage3 m_motive *3600-->, 66.67 kg/h<!--golden: kpi stage1 m_motive & kpi stage2 m_motive & kpi stage3 m_motive *3600--> in all, 6.64 kg per kg of air.
* **The first stage does the hardest part.** It compresses 10 times<!--golden: kpi stage1 compressionRatio-->, the others 2.25<!--golden: kpi stage2 compressionRatio--> times. An equal split would give each of them 3.70.
* **Why not an equal split?** It would put the first condenser at 0.074 bar. Water at 313 K has a vapor pressure of
  0.0733 bar, so nothing would condense there, and the second stage would lift all the steam of the first.

The pressures were varied one pair at a time, with the second near the geometric mean of the first and the atmosphere:

| pressures between the stages, bar | steam, kg/h | first condenser, kW |
|---|---|---|
| 0.20 (two stages) | 91.8 | 19.87 |
| 0.10 and 0.32 | 94.2 | 1.20 |
| 0.12 and 0.37 | 79.4 | 7.49 |
| 0.15 and 0.40 | 70.3 | 13.10 |
| **0.20 and 0.45** (this case) | **66.7** | 19.87<!--golden: kpi interCondenser1 Q_kW *-1--> |
| 0.25 and 0.50 | 68.0 | 26.14 |
| 0.30 and 0.55 | 72.0 | 32.74 |

At 0.10 bar the first condenser only cools the gas, and three stages take more steam than two. The least of the table
lies near 0.20 bar. These are runs of `bin/curate/c777_vacuum_rows.py`, read by the chapter *Vacuum system*.

## The numbers to check

**The first condenser.** The first stage delivers 1.665 kmol/h of steam with 0.348 of air at 0.20 bar. The vent leaves
saturated at 313 K: 7326 / 20 000 = 0.3663<!--golden: stream vent1 water--> of it is water, 0.348 x 0.3663 / 0.6337 = 0.201 kmol/h. The other
1.464 kmol/h are condensate: 26.4 kg/h.

**The exhaust.** 7326 / 101 325 = 0.0723<!--golden: stream exhaust water-->, as in `vacuum01`.

**The energy.** The three condensers take 19.87, 14.57 and 14.78 kW, together the 49.22 kW<!--golden: boundary global Q_boundary_kW *-1--> of the run's balance.

## What the model leaves out

* The three efficiencies of each stage are declared, equal in every stage, and held to no measured ejector. No
  geometry: the case is a balance, not the choice of a machine.
* The start matters. `system/outerDict` finds three steam flows at once, and from a poor start one of them runs to its
  bound and the run ends with an error.
* Below 611.657 Pa the ejector unit refuses, because steam would turn into ice (`ejector07`).
