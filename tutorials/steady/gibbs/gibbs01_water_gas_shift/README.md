# gibbs01_water_gas_shift — equilibrium without writing a reaction

A gas with 0.5 kmol/h of CO and 0.5 kmol/h of steam is held at 800 K and 1 bar until nothing changes any more.
Only the species that may exist (CO, H2O, CO2, H2) and their atoms are declared; no reaction is. What comes out?

The outlet has **33.6 %**<!--golden: kpi wgs y_H2 *100--> each of CO2 and H2 and 16.4 %<!--golden: kpi wgs y_CO *100--> each of CO and H2O: 67 % of the CO was converted.

## What to look at

* **The reaction appears by itself.** The reactor looks for the composition of lowest Gibbs energy that keeps
  the atoms of C, H and O. CO and H2O fall together, CO2 and H2 rise together: that is the water-gas shift.
* **Three numbers describe the equilibrium.** The result holds one potential per element (`lambda_C`,
  `lambda_H`, `lambda_O`). The chemical potential of each species is the sum of the potentials of its atoms.
* **The balance is kept to the last digit.** One mole of gas enters and one leaves, because this reaction does
  not change the number of moles.
* **Heat must be removed**: 3.44 kW<!--golden: kpi wgs Q_kW *-1-->, since the shift is exothermic.

## The number to check

The equilibrium constant from the outlet composition must equal the one from the free energies of formation. At
800 K, ΔG = −9.530 kJ/mol<!--golden: @props/gibbs/reactionEquilibrium01_water_gas_shift_K diag shiftK waterGasShift_T800K_dG_kJ_mol *-1-->:

    from ΔG           K = exp(9530 / (8.3145 × 800)) = 4.19
    from the outlet   K = (0.3359 × 0.3359) / (0.1641 × 0.1641) = 4.19

The run prints the fractions 0.3359<!--golden: kpi wgs y_CO2--> and 0.1641<!--golden: kpi wgs y_water-->.

## What to try

With `T` changed to 600 K the CO left falls from 16.4 % to 7.9 %; at 1100 K it rises to 25.1 %. An exothermic
reaction goes further when cold. With `P` changed to 10 bar nothing moves, because the number of moles is the
same on both sides. With the steam doubled, 85 % of the CO is converted.

Before it, `reactionEquilibrium01_water_gas_shift_K` (the constant from formation data); after it,
`gibbs04_wgs_temperature_sweep`. Read by the EduTools chapters "Gibbs energy and chemical potential" and
"Reaction equilibrium". The check is between two calculations on the same data, not against a measurement.
