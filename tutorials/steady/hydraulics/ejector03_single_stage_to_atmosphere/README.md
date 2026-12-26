# ejector03_single_stage_to_atmosphere: what one stage costs

The same ejector and the same humid air as `ejector01` (which explains the parts), but now the mixture must leave at
1 atm: a compression of 10.13 times<!--golden: kpi stage1 compressionRatio--> in a single stage. How much steam does it take?

**141.1 kg/h**<!--golden: kpi stage1 m_motive *3600--> of steam at 8 bar for 14.54 kg/h<!--golden: kpi stage1 m_suction *3600--> of load, **9.70**<!--golden: kpi stage1 steamPerLoad--> kg per kg. `ejector01` compresses 4.79 times
with 2.73<!--golden: @steady/hydraulics/ejector01_steam_jet_air_load kpi stage1 steamPerLoad--> kg per kg.

## What to look at

* **The steam grows much faster than the pressure.** Twice the compression takes 3.6 times the steam. More steam per kg
  of load means a faster mixture (955 m/s<!--golden: kpi stage1 V_mixed--> against 771), and that speed is what the diffuser turns into pressure.
* **There is a wall.** With no load at all these efficiencies give 1.58 bar<!--golden: kpi stage1 P_out_zeroLoad *1e-5-->. The discharge is already at 64.1 %<!--golden: kpi stage1 P_out_over_zeroLoad *100--> of
  that, and the closer it comes, the more steam each kilogram of load needs. `system/outerDict` finds the flow because
  the pressure rises with the steam, all the way to that ceiling and never past it.
* **Stages with a condenser between them** do this duty with 60 % less steam: read `ejector02` next.

## The numbers to check

    entrainment ratio   14.543 / 141.075             = 0.1031 kg/kg
    jet                 the same nozzle as ejector01 = 1143 m/s
    mixture             sqrt(0.85) x 1143.0 / 1.1031 =  955.3 m/s
    energy              7.8309 kmol/h of steam at -236 513 J/mol and 0.598 of load at -100 947 J/mol
                        make -531.25 kW, and the discharge carries the same

The run prints 0.1031<!--golden: kpi stage1 omega-->, 1143.0 m/s<!--golden: kpi stage1 V_jet-->, 955.3 m/s<!--golden: kpi stage1 V_mixed--> and −531.25 kW<!--golden: boundary global H_products_kW *-1-->.

## What the model leaves out

The three efficiencies are **declared** (0.95, 0.85, 0.75) and held to no measured ejector; the load is at rest before
it mixes; every state is at phase equilibrium; there is no geometry. In this case one of the three is generous. The
mixture moves at 2.51 times<!--golden: kpi stage1 machEquilibrium_mixed--> the speed of sound; one normal shock at that speed, with no other loss, would be worth a
diffuser efficiency of 0.63, not 0.75. With that value the same steam gives 0.73 bar, and even with no load at all one
shock at full speed gives 0.88 bar: such a stage never reaches the atmosphere. The table is in the README of
`ejector01`.
