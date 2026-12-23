# cstr03_series_selectivity — the wanted product is in the middle

In a stirred tank of 5 L at 350 K, A turns into B (the product) and B turns into C (waste). Both
steps are first order, and the first has a rate constant four times larger. The feed is 1 kmol/h of
pure A. How much B leaves, and is the tank the right size?

The outlet has **0.373 kmol/h of B**, and 90 % of what B was made is still B.

## What to look at

* **Two reactions, one tank.** The table of the log gives the extent of each: 0.03835 mol/s<!--golden: kpi reactor xi_a_to_b_mol_per_s--> for A →
  B and 0.01154 mol/s<!--golden: kpi reactor xi_b_to_c_mol_per_s--> for B → C.
* **B is made and destroyed in the same liquid.** A stirred tank is at its outlet composition
  everywhere, so B that has formed keeps reacting beside fresh A.
* **Conversion is not the goal.** At this size 69 % of A has reacted. A larger tank converts more A
  and wastes more B.

## The number to check

The residence time is 207.8 s<!--golden: kpi reactor tau_s-->. The first step is written 5 A → 3 B, because the invented molar
masses are 30 and 50, so each unit of extent takes five of A.

    A → B   k1 τ = 0.4458     extent = 0.4458 × 0.27778 / (1 + 5 × 0.4458) = 0.03835 mol/s
    B → C   k2 τ = 0.1114     extent = 3 × 0.03835 × 0.1114 / (1 + 0.1114) = 0.01153 mol/s
    B out   3 × 0.03835 − 0.01154 = 0.1035 mol/s = 0.373 kmol/h

The run prints 0.03835<!--golden: kpi reactor xi_a_to_b_mol_per_s--> and 0.01154<!--golden: kpi reactor xi_b_to_c_mol_per_s--> mol/s; the last digit of the second is the rounding of the hand
values.

## What to try

With `V_R` changed to 1.0e-3 m³ the outlet has 0.181 kmol/h of B, and with 12.0e-3 m³ it has 0.399,
close to the maximum. With 40.0e-3 m³ it falls back to 0.300: the tank has become too large. The
best residence time is 1/√(5 k1 k2) = 417 s, about 10 L.

Before it, `conversion02_parallel_selectivity`; after it, `pfr03_series_selectivity` (the same
reactions in a tube, where B is protected). Read by the EduTools chapter "Mole and energy balances
of a chemical reactor". The components and the kinetics are invented for teaching.
