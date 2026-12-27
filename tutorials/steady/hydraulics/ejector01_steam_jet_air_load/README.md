# ejector01_steam_jet_air_load: a pump with no moving parts

A steam-jet ejector is a tube with a small steam nozzle inside it. Steam at high pressure leaves the nozzle as a
very fast jet at low pressure. The jet drags the surrounding gas along, the two streams mix, and a passage that
slowly widens (the diffuser) brakes the mixture: the speed turns back into pressure. Nothing turns and nothing
needs a motor, which is why ejectors keep the vacuum of condensers and of vacuum columns.

Here 39.6 kg/h of steam at 8 bar and 453.15 K (the *motive* stream) draws 14.5 kg/h of humid air at 0.1 bar and
303 K (the *load*). At what pressure does the mixture leave?

At **0.479 bar**<!--golden: kpi stage1 P_out *1e-5-->: the air is compressed **4.79 times**<!--golden: kpi stage1 compressionRatio-->, not enough to reach the
atmosphere. Each kilogram of steam draws 0.367 kg<!--golden: kpi stage1 omega--> of load (the *entrainment ratio*, always on mass).

## What to look at

* **The pressure is a result.** The case gives both flows and three efficiencies; the unit finds the pressure. To
  ask for a pressure, let a design specification find the steam flow, as `ejector02` and `ejector03` do.
* **The jet is wet and faster than sound.** It leaves the nozzle at 1143 m/s<!--golden: kpi stage1 V_jet--> and 319.0 K<!--golden: kpi stage1 T_nozzleExit-->, with 83.4 %<!--golden: kpi stage1 vf_nozzleExit *100-->
  of it still vapor. After mixing the stream moves at 771 m/s<!--golden: kpi stage1 V_mixed-->, 2.03 times<!--golden: kpi stage1 machEquilibrium_mixed--> the speed of sound.
* **The discharge is hot.** All the energy of the steam is still there: 423.6 K<!--golden: kpi stage1 T_out-->, all vapor.
* **Mixing is where the work is lost.** A fast stream and a slow one become one stream of a single speed. That step
  produces 9.98 W/K<!--golden: kpi stage1 Sgen_mixing--> of the 13.94 W/K<!--golden: kpi stage1 Sgen_total--> of entropy; the nozzle 1.19 W/K<!--golden: kpi stage1 Sgen_nozzle-->, the diffuser 2.78 W/K<!--golden: kpi stage1 Sgen_diffuser-->.
* **There is a ceiling.** With no load at all, these efficiencies give 1.58 bar<!--golden: kpi stage1 P_out_zeroLoad *1e-5-->, whatever the steam flow.
* **Two throats are printed.** The narrowest section of the nozzle has 3.52 mm<!--golden: kpi stage1 d_throat_equilibrium *1000--> if the steam condenses the
  moment it can, 3.46 mm<!--golden: kpi stage1 d_throat_dryVapour *1000--> if it stays dry. A real nozzle lies between, nearer the dry value.

## The numbers to check

**Flows.** Load: 0.250 × 18.015 + 0.275 × 28.013 + 0.073 × 31.999 = 14.543 kg/h. Steam: 2.2 × 18.015 = 39.633 kg/h.
Entrainment ratio 14.543 / 39.633 = 0.3669.

**The jet, from a steam table.** Steam at 8 bar and 180 °C: h = 2792.4 kJ/kg, s = 6.7154 kJ/(kg K). At 0.1 bar the
saturated liquid has h = 191.8 and s = 0.6492, the saturated vapor h = 2583.9 and s = 8.1489.

    vapor fraction   (6.7154 - 0.6492) / (8.1489 - 0.6492) = 0.8089
    enthalpy         191.8 + 0.8089 x 2392.1               = 2126.7 kJ/kg
    drop             2792.4 - 2126.7                       = 665.7 kJ/kg

This case's package treats steam as an ideal gas that condenses at equilibrium, and finds a drop of 687.6 kJ/kg<!--golden: kpi stage1 dh_nozzle_isentropic *0.001-->,
3.3 % more. (A steam table cannot be used here: it prices water alone, and the mixture holds air.) Then

    jet      V = sqrt(2 x 0.95 x 687 646)      = 1143 m/s
    mixture  V = sqrt(0.85) x 1143 / 1.3669    =  771 m/s

**The energy.** No heat and no shaft: what leaves is what entered. Steam −144.536 kW and load −16.768 kW make
−161.304 kW<!--golden: boundary global H_products_kW *-1-->, the enthalpy of the discharge in the stream table.

**The diffuser.** The mixture carries 770.93² / 2 = 297 169 J/kg of kinetic energy, and 0.75 of it, 222 877 J/kg, is
recovered as an enthalpy rise without loss. The run's own states give −10 792 916 + 11 015 793 = 222 877 J/kg. The
discharge pressure is the one at which that rise is reached at constant entropy.

## Where the three efficiencies come from

They are **declared**, and the unit has no default for them. 0.95 (nozzle) and 0.85 (mixing) are the values assumed
by the EduTools chapter on nozzles. 0.75 (diffuser) was chosen for this case a little below what one normal shock
is worth: the mixture is supersonic and must become subsonic, and the simplest way is one shock across the whole
passage, followed by a braking without loss. That can be computed, for any mixed stream:

<!-- c777:one-normal-shock -->
| mixed stream | speed / m/s | pressure behind the shock / Pa | worth, as a diffuser efficiency | declared |
|---|---|---|---|---|
| ejector01, the case of this page | 770.9 | 40856 | 0.763 | 0.75 |
| ejector02, first stage | 637.3 | 27417 | 0.880 | 0.75 |
| ejector02, second stage | 696.1 | 92983 | 0.846 | 0.75 |
| ejector03, one stage to 1 atm | 955.3 | 64013 | 0.629 | 0.75 |
| ejector01 with no load | 1053.8 | 78933 | 0.569 | 0.75 |
<!-- c777:end -->

It is a reference, not a bound: a passage that slows the stream before the shock, or several weaker shocks, loses
less. The faster the mixture, the more one shock costs, so the same 0.75 is severe for the first stage of
`ejector02` and generous for the single stage of `ejector03`.

## Two models of the same ejector

The EduTools chapter works the same balance, with the same meaning of the three efficiencies, for a dry perfect gas.
This unit takes its states from the property package at equilibrium. On the duty of this case:

<!-- c777:page-vs-unit -->
| | PAGE: dry perfect gas, k = 1.312, diffuser 0.75 | UNIT: equilibrium states, diffuser 0.75 | PAGE as shipped, diffuser 0.85 | UNIT, diffuser 0.85 |
|---|---|---|---|---|
| enthalpy drop of the steam without loss / (kJ/kg) | 569.2 | 687.6 | 569.2 | 687.6 |
| jet velocity / m/s | 1040 | 1143 | 1040 | 1143 |
| temperature of the jet / K | 174.5 | 319.0 | 174.5 | 319.0 |
| compression ratio at the entrainment ratio 0.367 | 3.342 | 4.788 | 3.834 | 5.719 |
| entrainment ratio at the compression ratio 4.788 | 0.216 | 0.367 | 0.274 | 0.449 |
| kg of steam per kg of load, from 0.1 bar to 1 atm | 29.98 | 9.700 | 13.47 | 5.899 |
| compression ratio with no load | 12.44 | 15.81 | 15.90 | 21.42 |
<!-- c777:end -->

Same balance, same efficiencies, two property models. At equilibrium the steam condenses inside the nozzle and
releases its latent heat, so the jet carries more energy; the cold, wet mixture then needs less enthalpy for the
same pressure ratio; and the load has its own molar mass. **No measurement in hand says which is nearer a real
ejector.** The chapter as shipped uses 0.85 for the diffuser, which is why both values are in the table.

## What the model leaves out

* It is a balance with three declared efficiencies, **held to no measured ejector**. The discharge pressure is what
  the efficiencies imply, not the performance of a machine that was built.
* The load is at rest before it mixes, and all the mixing happens at the suction pressure.
* Every state is at phase equilibrium. Real steam has very little time in a nozzle, and condenses late.
* There is no geometry: the unit does not say what an ejector built for this duty would do on another one.
* Steam is an ideal gas (the 3.3 % above). The log also warns that the gas solubilities are used above their fitted
  temperatures; no liquid exists there, so no number depends on them.

The numbers inside the unit are found again, one state at a time, by `tutorials/props/thermo/flashSpec05_ejector01_chain`.
