# utility04_heat_of_oil_and_furnace -- how good is the heat of a furnace, and of a hot-oil loop?

Condensing steam gives its heat at one temperature.  A furnace gas and a hot oil
give theirs while they cool, so no single temperature of the stream describes
them.  This run gives, for each, the duty and the entropy that the stream loses.
Read by the chapter `utilities-heat-quality` (Example 5).

## What the run shows

| supply | cools from, K | to, K | duty, kW |
|---|---|---|---|
| gas of the burner | **1491.18**<!--golden: kpi burner T--> | **434.10**<!--golden: kpi furnace T_out--> | **-200**<!--golden: kpi furnace Q_kW--> |
| hot oil (biphenyl) | 623.15 (given) | **542.61**<!--golden: kpi oilUser T_out--> | **-85.5**<!--golden: kpi oilUser Q_kW--> |

The report `reports/balances/entropyBalance_byUnit.csv` holds the entropy of each
stream before and after: 1409.70 and 1180.16 W/K for the gas, 1376.90 and
1230.15 W/K for the oil.

## By hand

* **One temperature for each supply.**  Tm = duty / entropy lost.  Gas:
  200 000 / 229.55 = 871 K.  Oil: 85 500 / 146.76 = 583 K.
* **Check on the oil.**  With a constant heat capacity Tm is the logarithmic mean of
  the two ends: (623.15 - 542.61) / ln(623.15/542.61) = 582 K.
* **Work-equivalent of one kilowatt**, with the surroundings at 298.15 K: 1 - T0/Tm.
  Gas: 0.658.  Oil: 0.488.
* **Duty of the furnace.**  1 kmol/h of methane gives 802 kJ/mol / 3.6 = 223 kW when it
  burns to vapor; the declared 200 kW are 90 % of it.

## Hypotheses and limits

* **Twice the air of the reaction.**  The heat capacities of the gases are fitted up
  to 1500 K, and this flame is just inside.  A real furnace burns with little excess
  air, its flame is hotter, and its heat is a little better than here.
* **Biphenyl stands for the oil.**  The catalogue's record of the commercial fluid
  carries no heat of formation, so the second law of a unit with it is not judged.
  Biphenyl is one of its two constituents.  Its record is `reviewStatus interim`:
  UNVERIFIED.  Because Tm depends almost only on the two temperatures, the liquid matters
  little.
* **A declared duty.**  The furnace has no surface and the stack temperature is a
  result.  The heat that leaves with the stack gas is not a duty here.
* Ideal gases; the burner is at chemical equilibrium, without loss to the walls.

## Closures

Mass and elements close, the energy closes on the declared duties, and the second law
holds in the three units.
