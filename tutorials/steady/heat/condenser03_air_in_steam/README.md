# condenser03_air_in_steam -- air in the steam of a surface condenser, in two zones

Exhaust steam with air in it, 3.6 kmol/h (1 mol/s) at 0.1 bar and 330 K: water 99 %, air 1 % by mole (O2 21 %, N2 79 % of the air).  **1 % is exaggerated on purpose, to make the vent visible; a tight condenser leaks far less.**  The package is the dilute-solution one: water on the pure-liquid rung, O2, N2 and CO2 on Henry's law in water, an ideal-gas vapour.  The flowsheet has four units:

1. `condenser` (main zone, `outletT 318 K`) and `hotwellDrum` (an `isothermalFlash` at 318 K and 0.1 bar): the liquid is the `hotwell`, the vapour is the `airVent`.
2. `airCooler` (air-cooling zone, `outletT 303 K`) and `airZoneDrum` (an `isothermalFlash` at 303 K): the vent alone crosses this second, colder zone, as it does in the equipment (a shrouded part of the bundle).  Its liquid is the `drain`, its vapour the `ventOut`.

The hotwell therefore stays near the steam temperature, and the cold zone sees only the vent.  Every figure below is a row of the case's `expected` file.

## What the run shows

| stream | total / kmol/h | water / kmol/h (hand check) | O2 mole fraction (hotwell, drain: in 1e-9) |
|---|---|---|---|
| hotwell (318 K) | 2.8475<!--golden: stream hotwell F *3600--> | 2.8475 | 15.95<!--golden: stream hotwell O2 *1e9--> |
| airVent (318 K) | 0.7525<!--golden: stream airVent F *3600--> | 0.7165 | 0.01005<!--golden: stream airVent O2--> |
| drain of the air zone (303 K) | 0.6903<!--golden: stream drain F *3600--> | 0.6903 | 252.0<!--golden: stream drain O2 *1e9--> |
| ventOut (303 K) | 0.0622<!--golden: stream ventOut F *3600--> | 0.0262 | 0.1216<!--golden: stream ventOut O2--> |

* The air leaves with steam: all 0.0360 kmol/h of air goes out through the vent, and the vent leaving the cold zone is 42.1 %<!--golden: stream ventOut water *100--> steam by mole, 58 % air.  The main zone alone would send 0.7165 kmol/h of steam out with the air (the airVent row); the cold zone returns 0.6903 kmol/h of it as the `drain`, and 0.0262 kmol/h (0.73 % of the steam fed) is lost with the vent.  Steam per mole of air in the vent: 0.7165 / 0.0360 = 19.9 after the main zone, 0.0262 / 0.0360 = 0.73 after the cold zone (both at the temperature beside them: 318 K and 303 K; the quotient moves fast with the kelvin below saturation).
* Duties: main zone 35.01 kW<!--golden: kpi condenser Q_kW *-1-->, air-cooling zone 8.613 kW<!--golden: kpi airCooler Q_kW *-1-->.  The vapour fraction leaving the main zone is 0.2090<!--golden: kpi condenser vf_out-->, leaving the cold zone's flash 0.0826<!--golden: kpi airZoneDrum V_over_F-->.
* Where the dissolved oxygen leaves: the hotwell carries 4.54e-8 kmol/h of O2 (its fraction times its flow, hand check), the drain of the air zone 1.74e-7 kmol/h, together 2.2e-7 kmol/h, against 7.56e-3 kmol/h of O2 that leaves in the vent.  The cold drain is richer in oxygen per mole than the hotwell (oxygen is more soluble in water at the lower temperature) but is a much smaller stream; it is a NAMED outlet so that its oxygen can be read, not lost in an average.

## Closures

Mass 100 %, element balance 0.0000 % off, energy per unit held (4 units), second law held, exergy ledger held.  The global energy boundary: feeds -238.33 kW<!--golden: boundary global H_feeds_kW-->, products -281.96 kW<!--golden: boundary global H_products_kW-->, boundary heat -43.62 kW<!--golden: boundary global Q_boundary_kW--> (the two duties above; the streams sit on the elements datum).

## Limits (named)

* **No film coefficient with air.**  `model geometry;` with a non-condensable in the feed is refused (no liquid density for the mixture), so the two zones are specified by an outlet temperature, not by area; the duty is a result of the outlet temperature, not of the tubes.
* **The pressure is an input.**  Both flashes sit at 0.1 bar; nothing makes the condenser pressure follow the cooling water or the air leak, and no ejector is modelled.
* **A two-zone flowsheet, not a bundle.**  The air-cooling zone is a second condenser and flash chosen at 303 K, a declared temperature; the case does not say how much of a real bundle that is.
* **Henry's law and an ideal-gas vapour.**  Oxygen is a dilute solute; the numbers are read at 0.1 bar and 303-318 K, inside the window of the oxygen record (273 to 373 K).  The log carries one advisory, the vapour pressure of water asked at 647 K by a solver iterate (a transit, not the answer); no Henry advisory fires, every converged temperature is inside the window.
* **1 % air is a teaching exaggeration.**  No leak figure is claimed.

## What to try

Change the cold zone's `outletT` (303 K) in `system/flowsheetDict`, in the condenser AND in `airZoneDrum`'s `T` together, or the air fraction in `0/exhaust`, and read the steam in `ventOut`.
