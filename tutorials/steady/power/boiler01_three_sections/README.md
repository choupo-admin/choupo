# boiler01_three_sections -- the three sections of a steam generator

A HEAT-RECOVERY steam generator on a DECLARED dry gas: there is no furnace and
no fuel in the case, and nothing in it says how much fuel a boiler saves.  The
gas (N2 0.87, CO2 0.10, O2 0.03 by mole, no water) ENTERS at 1500 K and 1 atm,
8326.4 mol/s (1.5 mol of gas per mol of water).  Water, 5550.93 mol/s, that is
**100 kg/s of steam, a utility boiler of about 360 t/h**, at 80 bar from 378.15 K (steam-table property
method on the record of water), passes three `phaseChanger` units: the
economiser (`subcool 5 K`), the evaporator (`outletState saturatedVapour`) and
the superheater (`outletT 773.15 K`).  The gas gives its heat through three
`heater` units, in the order superheater, evaporator, economiser, each on the
heat wire of its water section.  The duties and every gas temperature are
RESULTS.  Every figure below is a row of the case's `expected` file.

## What the run shows

| section | duty / MW | latent part / MW | water in -> out / K | gas in -> out / K |
|---|---|---|---|---|
| superheater | 64.076<!--golden: kpi superheater Q_kW *0.001--> | 0.000<!--golden: kpi superheater Q_latent_kW *0.001--> | 568.16 -> 773.15<!--golden: kpi superheater T_out--> | 1500 -> 1282.2<!--golden: kpi gasSuperheater T_out--> |
| evaporator | 146.924<!--golden: kpi evaporator Q_kW *0.001--> | 144.153<!--golden: kpi evaporator Q_latent_kW *0.001--> | 563.16 -> 568.16<!--golden: kpi evaporator T_out--> | 1282.2 -> 776.7<!--golden: kpi gasEvaporator T_out--> |
| economiser | 84.333<!--golden: kpi economiser Q_kW *0.001--> | 0.000<!--golden: kpi economiser Q_latent_kW *0.001--> | 378.15 -> 563.16<!--golden: kpi economiser T_out--> | 776.7 -> 461.1<!--golden: kpi gasEconomiser T_out--> |

* Stack temperature: **461.07 K**<!--golden: kpi gasEconomiser T_out--> (a first-law result: the heat the gas has left after the three sections).
* The evaporator's duty is not its latent heat: the 2.770 MW<!--golden: kpi evaporator Q_sensible_kW *0.001--> of difference is the 5 K of sensible heating inside the evaporator that the economiser's `subcool 5 K` leaves to it.  Read `Q_latent_kW`, not `Q_kW`, for the latent heat.
* Shares of the total 295.333 MW (hand check, quotients of the rows above): superheater 21.7 %, evaporator 49.7 %, economiser 28.6 %.
* Hand check of the latent heat: h_fg of steam at 80 bar is 1441.4 kJ/kg, times 100 kg/s = 144.14 MW; the engine's 144.153 MW is its row (the water flow is 100.0000 kg/s at 18.015 g/mol).
* The gas at the evaporator's outlet is 776.73 K, the saturation temperature 568.16 K<!--golden: kpi evaporator Tsat--> : a difference of 208.6 K (hand check, two rows of one run).

## Closures

Mass 100 %, element balance 0.0000 % off, energy per unit held, second law held
(6 units), exergy ledger held.  The global energy boundary: feeds 53.511 MW<!--golden: boundary global H_feeds_kW *0.001-->, products 53.512 MW<!--golden: boundary global H_products_kW *0.001-->, residual -0.0002 % of the 590.7 MW exchanged.  The water streams sit on the steam tables' own datum and the gas streams on the elements datum in the same case; they never mix, so no step is booked.

## Limits (named)

* **Declared gas, no combustion.**  A flue gas of a fired boiler holds 10 to 20 % water; the energy balance is refused when a pure-water stream on the steam tables sits beside a mixture holding water.  So the gas is dry and declared.
* **`subcool 5 K` is a workaround (C1007).**  A phase changer fed a pure saturated liquid made by another phase changer is priced on the vapour branch and books a duty of zero; the economiser therefore stops 5 K below saturation.  The 5 K is a real design variable (the economiser approach), but nothing here reads it as physics.
* **No drum, no blowdown.**  The drum of a boiler (evaporator at quality 0.98 followed by an `adiabaticFlash` with a `blowdown` outlet) runs on a water-only component set but not on this one: the superheater prices the drum's vapour outlet as saturated liquid and books 36.8 kW instead of 11.3 kW per mol/s of water (measured at the earlier size of the case), and the heater then refuses.  The same family as C1007; reported to the engine session.
* **Duties, not areas.**  The sections carry wired duties; no area, no U, no pinch rating.  No circulation, no level, no dynamics.
* **A crossed heat wire is reported, not refused.**  Lower the gas flow far enough and the gas leaves the economiser colder than the water enters it; the run still exits 0, and since lote 45 the second-law line of the heat wire reads VIOLATES (C1008).  Keep the gas flow at or above the shipped 1.5 mol of gas per mol of water.

## Scale

The case ran at 1 mol/s of water (a bench-top 18 g/s) until 20-12 and now runs at 100 kg/s; the gas flow was scaled by the SAME factor (5550.93), so every temperature, share and pinch is the one of the small case (stack 461.07 K, gas after the superheater 1282.2 K, to the sixth digit) and every duty is 5550.93 times larger.

## What to try

Change the gas flow in `0/flueHot` (its three flows together, in the case's fractions; and read the stack temperature fall), the drum pressure in `0/feedwater` and the superheater's `outletT`.
