# screen01_methanol_routes — three routes to methanol, before any laboratory

Methanol can be made from CO and hydrogen (A), from CO2 and hydrogen (B), or by burning methane only
halfway (C). Each route gets its exact proportion of reactants at 525 K and 50 bar. Without any rate
law, what can be said about each one?

Equilibrium lets **A convert 52.9 %**<!--golden: kpi equilA conversion_routeA *100-->, **B 21.2 %**<!--golden: kpi equilB conversion_routeB *100--> and C practically everything. Yet C is the
difficult one.

## What to look at

* **How far it may go.** Routes A and B are limited by equilibrium and need a recycle. Route B also
  makes one mole of water for each mole of methanol.
* **How much heat it makes.** 98.4 kJ<!--golden: kpi stoichA dHrxn_kJ_per_mol *-1--> per mole for A, 58.7<!--golden: kpi stoichB dHrxn_kJ_per_mol *-1--> for B, and 255<!--golden: kpi stoichC dHrxn_kJ_per_mol *-1--> for the two moles of C.
* **Where the atoms prefer to be.** The last reactor takes the feed of C and allows every species.
  All the oxygen ends in water and CO2, and the methanol is 2×10^-10 of the gas. Route C stands only
  if a catalyst stops the reaction halfway.

## The number to check

Route A, CO + 2 H2 → CH3OH, with the conversion X = 0.5293 and 1 mol of CO fed with 2 of H2:

    moles      CO 0.4707, H2 0.9413, methanol 0.5293, total 1.9413
    fractions  0.2424, 0.4849, 0.2727
    K          0.2727 / (0.2424 × 0.4849² × 50²) = 0.001914

The run prints K = 0.001913<!--golden: kpi equilA Kp_routeA-->, from the free energies of formation; the last digit is the rounding of
the fractions.

## What to try

With the three feeds and all the reactors at 575 K instead of 525 K, the conversion of A falls to
20.1 % and that of B to 13.5 %, while C stays complete. Routes A and B want a catalyst that works
cold.

First case of route screening. Read by the EduTools chapters "Screening routes to a product
(methanol)" and "The tree of chemistry: a hundred products, eleven roots". The gas is taken as
ideal, an approximation at 50 bar. Prices are not in the case, and no plant is compared.
