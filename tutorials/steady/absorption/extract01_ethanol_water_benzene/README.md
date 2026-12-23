# extract01_ethanol_water_benzene — when more stages do not help

Water with 20 % (mol) ethanol, 100 kmol/h, is washed with 120 kmol/h of benzene in a countercurrent
cascade of five ideal stages at 25 °C. Benzene and water hardly mix, and the ethanol is shared
between them. How much ethanol goes into the benzene?

The extract takes **44.2 %**<!--golden: kpi extractor01 recovery_ethanol *100--> of the ethanol.

## What to look at

* **Ethanol prefers the water.** Between the two products the ratio of ethanol fractions is 0.555<!--golden: kpi extractor01 distribution_ethanol-->.
  Benzene is a poor solvent for it.
* **The two liquids stay apart.** Only 1.0 %<!--golden: kpi extractor01 recovery_water *100--> of the water leaves with the benzene, and 0.24 % of the
  benzene with the water.
* **The extraction factor is the ceiling.** The log gives E = 0.524<!--golden: kpi extractor01 E_shortcut-->, the ability of the solvent to
  carry the solute compared with that of the water. When E is below 1 the recovery cannot exceed
  about E, whatever the number of stages.

## The number to check

The ethanol balance and the ratio, from the stream table (kmol/h):

    ethanol in extract    = 0.4420 × 20         = 8.84
    ethanol in raffinate  = 20 − 8.84           = 11.16
    fractions             = 8.84/129.35 = 0.0683   and   11.16/90.65 = 0.1231
    ratio                 = 0.0683 / 0.1231     = 0.555

The run prints 0.5552<!--golden: kpi extractor01 distribution_ethanol-->, with 129.35 kmol/h<!--golden: stream extract F *3600--> of extract and 90.65 kmol/h<!--golden: stream raffinate F *3600--> of raffinate.

## What to try

With `stages` changed to 10 nothing moves: the recovery stays at 44.2 %. With the benzene doubled to
240 kmol/h (`0/solvent`) it rises to 87.7 %. A cascade that is pinched at one end needs more
solvent, or a better one, not more stages.

Before it, the ternary maps `ternary03_lle_water_ethanol_benzene` and
`nrtl_ternary_ethanol_water_benzene`; after it, `extract02_declared_interior`. Read by the EduTools
chapters "Two phases in counter-current contact" and "Liquid-liquid extraction (Hunter-Nash)". The
equilibrium is predicted by UNIFAC; no measured extraction is compared.
