# flash20_ethanol_water_pcsaft — a predicted mixture against a fitted one

The same feed, 30 kmol/h of ethanol and 70 kmol/h of water at 85 °C and 1 atm, is flashed twice. Once with
PC-SAFT, an equation of state that knows only the two pure substances; once with NRTL, whose constants were
fitted to ethanol-water data. Do they give the same vapor?

They do not. PC-SAFT vaporizes **64.9 %**<!--golden: kpi flashPCSAFT V_over_F *100--> of the feed and NRTL **44.6 %**<!--golden: kpi flashNRTL V_over_F *100-->.

## What to look at

* **Water is predicted well.** Its K-value (vapor over liquid fraction) is 0.581<!--golden: kpi flashPCSAFT K_water--> with one model and 0.598<!--golden: kpi flashNRTL K_water--> with
  the other.
* **Ethanol is not.** Its K-value is 11.5<!--golden: kpi flashPCSAFT K_ethanol--> against 3.33<!--golden: kpi flashNRTL K_ethanol-->. The prediction makes ethanol too eager to leave a liquid
  rich in water.
* **Both models know about hydrogen bonds.** PC-SAFT carries an association term, with two bonding sites on each
  molecule. The strength of the bond between ethanol and water is guessed from the pure substances, and there
  the error enters.
* **The calculation costs time.** Two flashes and a diagram take minutes with this equation of state, seconds
  with NRTL.

## The number to check

The flash balance (Rachford-Rice) must give fractions that add up to 1. With the NRTL values, V/F = 0.4460:

    x(ethanol) = 0.30 / [1 + 0.4460 (3.328 − 1)]  = 0.147
    x(water)   = 0.70 / [1 + 0.4460 (0.5983 − 1)] = 0.853
    sum                                           = 1.000

The stream table prints 0.147 for ethanol in `liqNRTL`; the vapor has 3.328 × 0.147 = 0.490.

## What to try

With both temperatures changed to 355.15 K (3 K lower), NRTL vaporizes only 5.9 % of the feed and PC-SAFT still
52.9 %. A drum designed with the wrong model would be wrong by far more than 3 K suggests.

Before it, `compare_vle_etoh_water` (four liquid models against measured points) and `pcsaft03_association_pure`
(association in pure substances). Read by the EduTools chapters "PC-SAFT equation of state" and "From molecular
structure to properties: the open tools". NRTL is the reference here because it was fitted to measurements of
this pair; no measured flash is compared.
