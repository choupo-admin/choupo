# vacuum01_column_head_two_stage: what is left to pump

A column runs at 0.10 bar. Its condenser turns the vapor at the top into liquid, 3565 kg/h of it. Why does it still
need a pump, and 54.49 kg/h<!--golden: kpi stage1 m_motive & kpi stage2 m_motive *3600--> of steam to drive it?

Because some of the gas at the top never condenses. Air leaks into every vessel that is under vacuum. Here it is
0.348 kmol/h, 10.04 kg/h, and this number is **declared**: nobody measured it. If the air were not taken out, it
would collect in the condenser and the pressure would rise.

    overhead       -> mainCondenser (316 K) -> refluxDrum -> distillate, mainVent
    mainVent       -> ventCondenser (303 K) -> ventDrum   -> ventLiquid, load
    motive1, load  -> stage1 -> interCondenser (313 K) -> knockOut  -> condensate1, vent
    motive2, vent  -> stage2 -> afterCondenser (313 K) -> afterDrum -> condensate2, exhaust

A small condenser on the vent comes first, then two steam ejectors with a condenser after each. `ejector01` explains
the parts of an ejector and `ejector02` why a condenser stands between two of them.

## What to look at

* **Almost nothing reaches the ejectors.** Of the 3613 kg/h that leave the column, 14.60 kg/h<!--golden: kpi stage1 m_suction *3600--> do: 0.40 %.
* **The air never travels alone.** It leaves each condenser saturated with water. At 316 K the vent is 85.8 %<!--golden: stream mainVent water *100--> water
  by moles, and at 303 K it is 42.1 %<!--golden: stream load water *100-->. The vent condenser removes 33.4 kg/h of water for 22.87 kW<!--golden: kpi ventCondenser Q_kW *-1-->, water that
  the steam would otherwise have to lift.
* **The utility report gives the vent condenser chilled water.** It asks for 10 K between the gas at 303 K and the
  water, and cooling water at 298.15 K leaves only 5.
* **The pressures are asked for, the steam is found.** `system/outerDict` adjusts the two motive flows until the
  first stage delivers at 0.37 bar and the second at 1 atm: 28.85 kg/h<!--golden: kpi stage1 m_motive *3600--> and 25.64 kg/h<!--golden: kpi stage2 m_motive *3600-->.
* **Beside the column, the set is small.** The motive steam carries about 30 kW of heat of condensation; the main
  condenser takes 2385 kW<!--golden: kpi mainCondenser Q_kW *-1-->.

## The numbers to check

**The load.** The run puts the vapor pressure of water at 303 K at 0.4210 x 10 000 = 4210 Pa. Each mole of air then
carries 4210 / (10 000 - 4210) = 0.727 mol of water: 0.348 x 0.727 = 0.253 kmol/h, or 4.56 kg/h. With the 10.04 kg/h
of air that is 14.60 kg/h.

**The water around the intercondenser.** In: 28.85 kg/h of steam and 4.56 in the load. Out through the vent:
1.55. The rest is 31.86 kg/h, and the condensate of the run is the same within 0.002 kg/h.

**The exhaust.** It is saturated at 313 K and 1 atm: 7326 / 101 325 = 0.0723<!--golden: stream exhaust water-->.

**The energy.** The run closes: feeds -13 593.4 kW<!--golden: boundary global H_feeds_kW-->, products -16 044.1 kW<!--golden: boundary global H_products_kW-->, and the difference is the
-2450.7 kW<!--golden: boundary global Q_boundary_kW--> of the four condensers.

## What the model leaves out

* The leak is declared. The chapter *Vacuum system* of the EduTools shows how a leak is measured.
* Each ejector is a balance with three declared efficiencies, 0.95, 0.85 and 0.75, the same in both stages, held to no
  measured ejector. There is no geometry, so the case says nothing about how a built set behaves at another load.
* The overhead is water, because the package that prices steam and air holds no organic. With an organic overhead
  the vent carries the vapor of that liquid instead, and the condensate of the ejectors holds two liquids.
* A condenser is a temperature and a duty: no area, no pressure drop.
