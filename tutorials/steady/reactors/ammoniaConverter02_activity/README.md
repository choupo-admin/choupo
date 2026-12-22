# `ammoniaConverter02_activity` — one activity fitted to one measurement

The converter of `ammoniaConverter01_industrial`, with one number changed: `activity` in
`constant/reactions`.  Read that README first.  It holds the plant data, the
checks on them and the rate law.

## 1. Why a factor

The untuned law makes 897 kmol/h of ammonia and the plant makes 1302.  The
plant's catalyst and pressure are not those the law was fitted to.  One factor
on the rate is the simplest correction.  It multiplies the forward and the
reverse leg alike, so it moves the rate and leaves the equilibrium alone.

## 2. The fit

* **Fitted to:** the ammonia in the outlet gas, 0.1535 (Table 3 of the paper).
  It is the one measured mole fraction that agrees with the heat balance and
  with argon.
* **Not fitted to:** the three bed outlet temperatures and the other gases.
* **Result:** activity = **2.31993**.  It was found by bisection on this case;
  the engine's outer driver reaches flowsheet variables and not a rate
  parameter, so the number is typed.  The calculated ammonia is
  0.1535<!--golden: kpi bed3 y_NH3_out-->.

## 3. Measured against calculated

| | measured | calculated | difference |
|---|---|---|---|
| outlet NH3 | 0.1535 | 0.1535<!--golden: kpi bed3 y_NH3_out--> | fitted |
| bed 1 outlet, C | 472 | 441.7<!--golden: kpi bed1 T_out +-273.15--> | -30.3 K |
| bed 2 outlet, C | 434 | 446.0<!--golden: kpi bed2 T_out +-273.15--> | +12.0 K |
| bed 3 outlet, C | 401.4 | 413.3<!--golden: kpi bed3 T_out +-273.15--> | +11.9 K |
| outlet N2 | 0.196 | 0.2110 | +0.015 |
| outlet H2 | 0.5447 | 0.5286 | -0.016 |
| outlet CH4 | 0.0178 | 0.0191 | +0.0013 |
| outlet Ar | 0.088 | 0.0879 | -0.0001 |

**One activity does not describe this converter.**  It makes the right amount
of ammonia in the wrong beds.  Bed 1 needs a faster catalyst: it reaches
equilibrium in the plant and stops 42.4<!--golden: kpi bed1 approach_K--> K short
here.  Beds 2 and 3 get work that bed 1 should have done.

A factor of 3 gives 456.6, 441.6 and 413.9 C with 0.1613 ammonia, and a factor
of 5 gives 465.9, 438.8 and 414.3 C with 0.1664 (both run outside the shipped
case).  Bed 1 comes closer, and the outlet then has too much ammonia.  So the
first bed is more active than the last one.  Why is not known from the paper.
A different age, poisoning, uneven flow, or a wrong pressure or temperature
dependence of the law would all look like this.

The differences in N2 and H2 are not the model's: the plant's outlet gas does
not balance with its feed (README of the base case, section 3).

**Do not carry 2.32 to another converter.**  It is a property of this plant, of
this law outside its pressure range, and of the one measurement it was fitted
to.

## 4. Sources

A. Shamiri and N. Aliabadi, Chem. Eng. J. Adv. 8 (2021) 100177,
doi:10.1016/j.ceja.2021.100177.  D. C. Dyson and J. M. Simon, Ind. Eng. Chem.
Fundam. 7 (1968) 605-610.
