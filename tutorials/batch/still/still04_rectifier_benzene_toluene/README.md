# still04_rectifier_benzene_toluene — a column on top of the batch still

A pot holds 1 mol of an equal mixture of benzene and toluene at 1.013 bar. It boils 1.5×10^-6 kmol/s
into a column of three ideal stages with a total condenser, at a constant reflux ratio R = 3. What
purity comes over, and how does it change in 600 s?

The distillate starts at 94.9 % benzene and ends at **90.6 %**<!--golden: kpi still xD_benzene_final *100-->. The receiver has collected 0.225
mol<!--golden: kpi receiver totalMoles_final *1000-->, at 93.1 % benzene.

## What to look at

* **The purity drifts at constant reflux.** The pot loses its benzene, so the same column has poorer
  liquid to work on. Column `still.xD_benzene` of `trajectory.csv` falls from the first instant.
* **The receiver remembers.** Its composition is the average of everything that came over, so it
  stays above the purity of the last drop.
* **Reflux is paid in time and heat.** Three quarters of the vapor returns to the column. The
  reboiler gives 28.8 kJ<!--golden: kpi still E_reboiler_total_kJ--> to deliver 0.225 mol, four times the vapor actually kept.

## The number to check

The product rate follows from the boilup and the reflux, and the pot from the balance:

    D            = V / (R + 1) = 1.5×10^-6 / 4        = 3.75×10^-7 kmol/s
    collected    = 3.75×10^-7 × 600                   = 2.25×10^-4 kmol
    benzene left = 0.5000 − 0.2095 (in the receiver) = 0.2905 mol

The run prints 0.2905 mol<!--golden: kpi still n_benzene_final *1000--> of benzene in the pot and 0.2095 mol<!--golden: kpi receiver n_benzene_final *1000--> in the receiver.

## What to try

With `refluxRatio` changed to 10 the distillate still holds 96.4 % benzene after 600 s, but only
0.082 mol is collected. With `nStages` and `refluxRatio` both changed to 0 the column disappears:
0.90 mol comes over at 55 % benzene, a simple distillation.

Before it, `still01_benzene_toluene` (the pot alone); after it, `still05_rectifier_constant_xD` (the
reflux raised to hold the purity). Read by the EduTools chapter "Batch distillation (Rayleigh)".
Raoult's law and ideal stages; no measured batch is compared.
