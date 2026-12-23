# column02_simultaneous — all the stages of a column, solved together

A mixture of 50 kmol/h of benzene and 50 kmol/h of toluene, near its boiling point, enters stage 8
of a column with 15 ideal stages at 1 atm. The reflux ratio is 2 and half of the feed leaves at the
top. How pure are the two products, and what does the separation cost in heat?

Each product is **98.1 %**<!--golden: kpi column01 x_D_LK *100--> pure. The reboiler needs 1325 kW<!--golden: kpi column01 Q_reboiler_kW--> and the condenser removes 1304 kW.

## What to look at

* **The profile tells which stages work.** The table in the log goes from 354.2 K at the top to
  382.9 K<!--golden: kpi column01 T_bottom--> at the reboiler. Temperature and composition move together: at fixed pressure a boiling
  binary has one temperature per composition.
* **The heat goes in at the bottom and out at the top.** The two duties are almost equal: the
  separation uses the heat by letting it fall from 383 K to 354 K, not by consuming it.
* **Five iterations.** All the balances and equilibria of the 15 stages form one system, solved by
  Newton's method. The log prints the count and the residual.

## The number to check

The operating line of the upper section is a balance between a stage and the top:

    y2 = R/(R+1) x1 + xD/(R+1) = (2/3) × 0.9529 + 0.9813/3 = 0.9624

The log prints 0.9623 as the benzene fraction of the vapor of stage 2. With the feed at its bubble
point the boilup is (R + 1) D = 3 × 50 = 150 kmol/h; the run prints 150.1<!--golden: kpi column01 V_boilup_kmol_h--> kmol/h, because the feed
enters 0.3 K below boiling.

## What to try

With `refluxRatio` changed to 3 the products reach 99.1 % and the reboiler takes 1757 kW: a third
more heat for one point of purity. With `feedStage` changed to 4 the purity drops to 95.7 % at the
same heat.

Before it, `column01_benzene_toluene` (the same column with a hotter feed, solved stage by stage);
after it, `column06_fullMESH` (an energy balance on each stage). Read by the EduTools chapters
"Distillation (McCabe-Thiele)", "Shortcut column design (FUG)", "Feed-stage location" and
"Distillation column control". Raoult's law, an ideal vapor and constant molar overflow; no measured
column is compared.
