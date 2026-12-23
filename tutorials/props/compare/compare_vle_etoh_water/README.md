# compare_vle_etoh_water — four liquid models against measured boiling points

The bubble temperature and the vapor composition of ethanol and water at 1 atm are computed over the
whole composition range with four models of the liquid: ideal, NRTL, UNIFAC and Wilson. The twelve
points measured by Carey and Lewis (1932) are drawn on the same plot. Which models can be trusted
for this pair?

The ideal liquid misses the boiling points by **5.50 K**<!--golden: aad etoh_water_1atm txy_ideal.T_bubble.aadAbs--> on average; NRTL misses them by **0.11 K**<!--golden: aad etoh_water_1atm txy_nrtl.T_bubble.aadAbs-->.

## What to look at

* **The azeotrope decides.** The measured curve touches the diagonal at 89.4 % ethanol and 78.15 °C.
  In `txy_ideal.csv` the vapor is always richer in ethanol than the liquid, so the ideal model
  promises pure ethanol by plain distillation.
* **The three real models agree on it.** Vapor and liquid become equal at about 0.899 (NRTL), 0.896
  (UNIFAC) and 0.876 (Wilson).
* **A prediction can compete.** UNIFAC reads only the groups of the two molecules. It misses the
  boiling points by 0.23 K<!--golden: aad etoh_water_1atm txy_unifac.T_bubble.aadAbs--> and the vapor fraction by 0.0053<!--golden: aad etoh_water_1atm txy_unifac.y_eq_ethanol.aadAbs-->, the smallest of the four.
* **Data are tested too.** The measured set passes the Herington area test before any model is
  judged on it.

## The number to check

Herington compares the area deviation D with J = 150 ΔT / T_min. The interior points boil between
78.15 °C (351.30 K) and 95.50 °C:

    J       = 150 × (95.50 − 78.15) / 351.30 = 7.41
    |D − J| = |9.63 − 7.41|                  = 2.2, below the limit of 10

The run prints J = 7.408<!--golden: diag consistency_etoh_water herington_J--> and D = 9.625<!--golden: diag consistency_etoh_water herington_D-->: the set passes.

## What to try

With the pressure of the operation `txy_nrtl` changed to 0.2 bar, the lowest boiling point falls
from 351.3 K to 315.2 K while the azeotrope of this model stays near 90 % ethanol: vacuum cools the
column but does not cross the azeotrope.

Before it, `flash01_benzene_toluene` (a pair close to ideal); after it,
`flash20_ethanol_water_pcsaft` (an equation of state for both phases). Read by the EduTools chapters
"A liquid mixture and its vapour" and "Consistency of property data". This is a comparison with one
measured set: it does not prove that the NRTL constants, fitted elsewhere, are independent of
similar data.
