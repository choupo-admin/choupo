# equil02_methanol_declared_pathways — equilibrium depends on what is allowed

A synthesis gas (70 % H2, 25 % CO, 5 % CO2) at 525 K and 50 bar goes to three reactors that all
reach equilibrium. One may form any of six species. One is allowed only the synthesis of methanol
and the water-gas shift. One has these two and methanation as well. What does each give?

With only the first two reactions, **61.0 %**<!--golden: kpi declared conversion_methanolSynthesis *100--> of the CO becomes methanol. With everything allowed
there is practically no methanol: the gas is 45.1 %<!--golden: kpi gibbs y_CH4 *100--> methane and 42.7 %<!--golden: kpi gibbs y_water *100--> water.

## What to look at

* **Methanol is not the most stable product.** Methane and water are. Methanol is made only because
  the catalyst does not let methane form.
* **The list of reactions is a statement about the catalyst.** The program cannot check it; it
  computes what follows from it.
* **A complete list equals no list.** The reactor with three reactions and the one with none give
  the same outlet: three reactions are all that six species of three elements can have.
* **The shift runs backwards.** Its conversion is −0.87 %, because the feed has CO2 and no water.

## The number to check

Methanol synthesis, CO + 2 H2 → CH3OH, in the restricted reactor. The outlet fractions are 0.1435
CO, 0.5653 H2 and 0.2193 methanol:

    K = 0.2193 / (0.1435 × 0.5653² × 50²) = 0.001913

The run prints 0.001913<!--golden: kpi declared Kp_methanolSynthesis-->, computed from the free energies of formation.

## What to try

With `temperatureApproach` changed to 20, a common way of saying that a real reactor stops short of
equilibrium, the conversion to methanol falls from 61.0 to 44.2 %. With the feed at 100 bar the run
stops: so much water would form with methanation that part of it would condense, and this reactor
handles only a gas.

Before it, `equil01_reforming` (a list of reactions); after it,
`equil03_ammonia_oxidation_declared_pathways`. Read by the EduTools chapter "Equilibrium over
declared reactions". The gas is taken as ideal, an approximation at 50 bar. No measured reactor is
compared.
