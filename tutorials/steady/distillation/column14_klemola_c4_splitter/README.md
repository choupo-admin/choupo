# column14_klemola_c4_splitter — a real column, beside its plant data

An industrial column of 74 trays separates i-butane from n-butane at 6.59 bar. It takes 26 234 kg/h of feed and
gives 8115 kg/h of distillate at a reflux ratio of 11.44. The feed, the flows, the pressure and the tray
efficiency (119 %) are those published for the plant by Klemola and Ilme (1996). Which product compositions and
which reboiler duty does the model give?

The distillate has **92.4 %**<!--golden: kpi splitter x_D_LK *100--> (mol) i-butane and the bottoms 98.2 %<!--golden: kpi splitter x_B_HK *100--> n-butane. The plant measured 91.9 % and 98.0
%.

## What to look at

* **Close boiling points need many trays.** The vapor pressures of the two butanes differ by a factor of 1.4,
  and the whole column spans only 15 K, from 319.8 K<!--golden: kpi splitter T_top--> at the top to 335.1 K<!--golden: kpi splitter T_bottom--> in the reboiler.
* **Reflux is the cost.** Eleven parts of liquid return for each part of product. The reboiler needs 10.13 MW<!--golden: kpi splitter Q_reboiler_kW *1e-3-->;
  the plant reports 10.24 MW.
* **An efficiency above 100 % is possible.** On a wide tray the liquid enters rich and leaves lean, so the vapor
  meets better liquid than the one that leaves. Here 1.191 is a measured input, not a result.

## The number to check

The bottoms follow from the balance on n-butane, once the top is known to keep nearly none of it. In kmol/h:

    bottoms flow      = 452.71 − 142.02          = 310.69
    n-butane in feed  = 305.26,  in distillate   = 142.02 × 0.00012 = 0.02
    fraction          = (305.26 − 0.02) / 310.69 = 0.982

The run prints 0.9825<!--golden: kpi splitter x_B_HK-->.

## What to try

With `murphreeEfficiency` changed to 1.0 the distillate falls only from 92.4 % to 92.3 %: this column has trays
to spare. With `refluxRatio` changed to 9.0 the duty falls to 8.08 MW and the distillate to 91.3 %.

Before it, `column15_klemola_ideal_trays` (the same column with ideal trays); after it,
`column14b_klemola_sizing` (diameter, hydraulics and cost). Read by the EduTools chapters "Case study" and
"Proof and assumption". The two product fractions are compared with the plant's analysis, within 1 %; that tests
the split, not the efficiency. The duty is a comparison only, since the feed temperature was not published and
is an assumption.
