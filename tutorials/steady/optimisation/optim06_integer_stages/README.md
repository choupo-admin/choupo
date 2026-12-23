# optim06_integer_stages — how many stages should the column have?

A column must split 100 kmol/h of an equal mixture of benzene and toluene so that the distillate has
at least 98 % benzene. The number of stages may be 8 to 14 and the reflux ratio 1.5 to 6. Which
choice needs the least vapor from the reboiler?

**14 stages**<!--golden: kpi enumeration best_value-->, the most allowed, with a reflux ratio of 2.90<!--golden: kpi column01 R--> and 125 kmol/h<!--golden: kpi column01 V_boilup_kmol_h--> of vapor.

## What to look at

* **There is no half stage.** The number of stages is an integer, so the run tries each value and,
  for each, finds the best reflux. `integer_enumeration.csv` shows them all.
* **Too few stages cannot do it.** With 9, 10 or 11 stages even a reflux of 6 does not reach 98 %;
  with 8 the feed stage would fall outside the column. Only 3<!--golden: kpi enumeration values_converged_feasible--> of the 7<!--golden: kpi enumeration values_total--> values work.
* **Each stage saves less.** From 12 to 13 stages the vapor falls from 200 to 150 kmol/h, and from
  13 to 14 to 125 kmol/h.
* **The purity sits on its limit.** At the best point it is 98.0 %<!--golden: kpi column01 x_D_LK *100-->: a purer product would cost vapor
  and nobody asked for it.

## The number to check

The vapor made in the reboiler is the vapor of the top minus the vapor that comes with the feed. At
370 K the feed is 69.7 % vapor:

    top section   (R + 1) D = 3.899 × 50 = 195.0 kmol/h
    with the feed 0.697 × 100            =  69.7 kmol/h
    reboiler      195.0 − 69.7           = 125.3 kmol/h

The run prints 125.2 kmol/h<!--golden: kpi column01 V_boilup_kmol_h-->.

## What to try

With `max` changed to 18 for the number of stages, the best choice is 18, with 93.5 kmol/h. The
answer is always the largest number allowed, because the objective counts heat and not the price of
the column. A real optimum needs both.

First case of integer variables; `optim07_mads_mixed_column` follows and moves both variables in a
single search. Read by the EduTools chapter "Optimisation of a flowsheet". Raoult's law, an ideal
vapor and constant molar overflow; no measured column is compared.
