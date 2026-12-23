# bjerrum01_carbonate_pH — the forms of carbonate, beaker by beaker

Forty-four beakers of water at 25 °C each hold 1 mmol/kg of total carbonate. They differ only in the
hydrochloric acid or the sodium added. For each one, what is the pH, and how is the carbon shared
between dissolved CO2, bicarbonate and carbonate?

The pH runs from 2.33<!--golden: diag acid_5p0 pH--> to 11.74<!--golden: diag base_8p0 pH-->. Dissolved CO2 and bicarbonate are equal at **pH 6.34**; bicarbonate
and carbonate are equal at **pH 10.26**.

## What to look at

* **The pH is a result.** Each beaker is a recipe; the charge balance closes it and gives the pH.
  Sodium bicarbonate alone (`base_1p0`) comes out at 8.27<!--golden: diag base_1p0 pH-->, sodium carbonate (`base_2p0`) at 10.52<!--golden: diag base_2p0 pH-->.
* **The crossings sit just below the two pK values.** These are 6.352 and 10.329. The shift is the
  work of the activity coefficients, larger for the doubly charged carbonate.
* **The solution buffers near a pK.** Around pH 6.3, 0.1 mmol/kg of sodium moves the pH by 0.17;
  around pH 8.3 a fifth of that moves it by 0.35.

## The number to check

The second equilibrium, HCO3- = CO3-- + H+ with log K = −10.329, in the beaker `base_5p0` at pH
11.45<!--golden: diag base_5p0 pH-->:

    activity ratio  = 10^(11.4496 − 10.329)       = 13.20
    molality ratio  = 13.20 × γ(HCO3)/γ(CO3)
                    = 13.20 × 0.9213 / 0.7205     = 16.9
    from the run    = 0.9440 / 0.05592 mmol/kg    = 16.9

The run prints 0.9440 mmol/kg<!--golden: diag base_5p0 m_CO3 *1000--> of carbonate and 0.05592 mmol/kg<!--golden: diag base_5p0 m_HCO3 *1000--> of bicarbonate.

## What to try

With `T` changed to 333.15 K, once in the `variables` block, all 44 beakers move. The first crossing
goes from pH 6.34 to 6.28 and the second from 10.26 to 10.06: both equilibrium constants depend on
temperature, the second one more.

Before it, `composition02_nacl_dilute` (a strong salt); after it, `pb82_calcite_open_co2` (an open
gas and a solid). Read by the EduTools chapter "Carbonate speciation against pH (Bjerrum)". Activity
coefficients by Davies, constants from a public-domain database; no measured titration is compared.
