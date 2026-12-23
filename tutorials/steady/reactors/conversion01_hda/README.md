# conversion01_hda — a reactor when only the conversion is known

Toluene (100 kmol/h) reacts with hydrogen (300 kmol/h) to give benzene and methane, at 900 K and 35
bar: C7H8 + H2 → C6H6 + CH4. The rate is not known, only that 75 % of the toluene reacts in one
pass. What leaves the reactor, and how much heat must be removed?

The outlet carries 75 kmol/h<!--golden: kpi reactor extent_kmol_h--> of benzene, and **1008 kW**<!--golden: kpi reactor Q_kW *-1--> must be removed.

## What to look at

* **One number does the work.** With the conversion of toluene and the balanced equation, every
  outlet flow follows. No volume appears: this reactor cannot say how large it is.
* **Hydrogen is in excess.** Three times the need is fed, and 225 kmol/h leaves unused. The excess
  protects the reactor from coke, and it must be separated and recycled.
* **Moles are conserved here, by accident.** Two molecules give two molecules, so 400 kmol/h<!--golden: kpi reactor F_out_kmol_h--> enter
  and leave. The atoms are always conserved: `reports/balances/elementBalance.csv` shows it.
* **The heat of reaction is a result.** It comes from the heats of formation at 900 K, −48.37
  kJ/mol; it is not typed in the case.

## The number to check

    reacted  0.75 × 100              = 75 kmol/h = 20.83 mol/s
    toluene  100 − 75 = 25           benzene = methane = 75 kmol/h
    heat     20.83 × 48.37 kJ/mol    = 1008 kW

The run prints 1008 kW<!--golden: kpi reactor Q_kW *-1-->, with 48.37 kJ/mol<!--golden: kpi reactor dHrxn_kJ_per_mol *-1-->.

## What to try

With `conversion` changed to 0.90 the heat rises to 1209 kW, in proportion. With the hydrogen
reduced to 50 kmol/h the run stops: toluene is no longer the limiting reactant, and 75 % of it would
need more hydrogen than there is.

First case of reactor selectivity; `conversion02_parallel_selectivity` follows with a second,
unwanted reaction. Read by the EduTools chapter "Mole and energy balances of a chemical reactor".
The conversion is given by the case, so nothing here predicts it or compares it with a measurement.
