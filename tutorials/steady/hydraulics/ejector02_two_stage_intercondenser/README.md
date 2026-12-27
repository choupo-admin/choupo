# ejector02_two_stage_intercondenser: condense between the stages

An ejector uses a jet of steam to drag a gas from a low pressure to a higher one (`ejector01` explains the parts).
One stage of `ejector01` lifts its humid air from 0.1 bar to about half a bar. To reach the atmosphere, plants put
stages in series, and between them a condenser. Why the condenser?

Because the second stage would otherwise have to lift the first stage's steam as well. Here the condenser turns
24.7 kg/h of the 36.8 kg/h that leave the first stage into water, and the second stage draws only 12.1 kg/h.

The two stages take 22.25<!--golden: kpi stage1 m_motive *3600--> and 34.41 kg/h<!--golden: kpi stage2 m_motive *3600--> of steam at 8 bar, **56.66 kg/h**<!--golden: kpi stage1 m_motive & kpi stage2 m_motive *3600--> in all, for 14.54 kg/h<!--golden: kpi stage1 m_suction *3600--> of
load: 3.90 kg of steam per kg of load. `ejector03` does the same duty in one stage with 141.1 kg/h<!--golden: @steady/hydraulics/ejector03_single_stage_to_atmosphere kpi stage1 m_motive *3600-->; two stages with a
condenser save **60 %** of the steam.

    motive1, load -> stage1 -> d1 -> interCondenser -> d1cold -> knockOut -> condensate
                                                                          -> vent
    motive2, vent -> stage2 -> d2

## What to look at

* **The pressures are asked for, the steam is found.** `system/outerDict` adjusts the two steam flows until the first
  stage leaves at 0.30 bar and the second at 1 atm.
* **The condenser costs little.** It gives 18.14 kW<!--golden: kpi interCondenser Q_kW *-1--> to the cooling water and works at 313 K, an ordinary temperature,
  because the first stage has already raised the pressure: at 0.1 bar the water in the load would condense only
  when colder.
* **The air is not gone.** All of it leaves through the vent, with some steam: 24.4 %<!--golden: stream vent water *100--> of the vent is water vapor.
* **The second stage draws 0.351 kg<!--golden: kpi stage2 omega--> per kg of steam, the first 0.654<!--golden: kpi stage1 omega-->**, because it compresses 3.38 times<!--golden: kpi stage2 compressionRatio-->, not 3.

## The numbers to check

**The water.** Into the first stage go 1.2349 kmol/h of steam and 0.2500 of water vapor in the load, 1.4849 in all.
Out come 1.3725 as condensate (all of it water to five digits) and 0.2442 × 0.4604 = 0.1124 in the vent: 1.4849.

**The vent.** It leaves the drum in equilibrium with water at 313 K, whose vapor pressure is 0.0733 bar. Its water
fraction is 0.0733 / 0.300 = 0.244.

**The steam.** (22.25 + 34.41) / 14.543 = 3.896 kg per kg of load; against `ejector03`, 1 − 56.66 / 141.08 = 0.60.

**The energy.** The only exchange with the outside is the condenser: the products carry −241.536 kW<!--golden: boundary global H_products_kW *-1-->, the feeds
−223.396 kW<!--golden: boundary global H_feeds_kW *-1-->, and the difference is the −18.140 kW of the condenser.

## What the model leaves out

* Each ejector is a balance with three **declared** efficiencies (0.95, 0.85, 0.75), held to no measured ejector; the
  load is at rest before it mixes, every state is at phase equilibrium, there is no geometry.
* The same 0.75 of the diffuser is used in both stages and in `ejector03`. The faster the mixture, the more a real
  diffuser loses, and the single stage is the fastest: its efficiency should be lower, so the comparison is
  **favorable to the single stage** (the table of one normal shock is in the README of `ejector01`).
* 0.30 bar between the stages is a choice; no optimum was searched. The condenser has a temperature and a duty, not
  an area, and no pressure drop. No air leaks in along the way.
