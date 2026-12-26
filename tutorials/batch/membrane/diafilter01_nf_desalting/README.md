# diafilter01_nf_desalting — washing a small salt out through a membrane

Ten litres of water hold NaCl and MgSO4, 0.02 kmol/m³ of each. They sit behind 5 m² of
nanofiltration membrane at 10 bar. Water is added as fast as it permeates, so the volume is
constant. After 160 s, how much of each salt is left?

**50.2 %**<!--golden: kpi retentate recovery_NaCl *100--> of the NaCl and **99.2 %**<!--golden: kpi retentate recovery_MgSO4 *100--> of the MgSO4 are still in the vessel, after 5.44<!--golden: kpi retentate diavolumes--> diavolumes of
wash water.

## What to look at

* **The clock is the diavolume.** One diavolume is one vessel volume of permeate. The wash depends
  on that number, not on seconds or square metres.
* **The separation is a difference of rejections.** The membrane holds back 87.1 %<!--golden: kpi retentate R_initial_NaCl *100--> of the NaCl and
  99.85 %<!--golden: kpi retentate R_initial_MgSO4 *100--> of the MgSO4 at the start; repeated over five diavolumes, that gap becomes 50 % against 99
  %.
* **The rejection drifts.** As NaCl leaves, the osmotic pressure falls and the flux rises from 233
  to 256<!--golden: kpi retentate J_w_final_LMH--> L/(m² h) (column `retentate.J_w_LMH` of `trajectory.csv`), so the NaCl rejection climbs to
  87.5 %<!--golden: kpi retentate R_final_NaCl *100-->.

## The number to check

At constant volume and constant rejection the solute balance integrates to c/c0 = exp(−(1 − R) N).
With the initial values for NaCl:

    c/c0 = exp(−(1 − 0.8714) × 5.442) = exp(−0.700) = 0.497

The run prints 0.4966<!--golden: kpi retentate washoutIdeal_NaCl--> for this law and 0.5019<!--golden: kpi retentate washoutActual_NaCl--> for the vessel. The gap is the drift of the rejection.

## What to try

With `P_feed` changed to 20 bar the same 160 s pass 11.3 diavolumes and 24.0 % of the NaCl remains.
With `k_film` changed to 3×10^-5 m/s, salt piles up at the membrane: the initial NaCl rejection
drops to 68 %, so each diavolume washes out more.

First case of batch nanofiltration; `diafilter02_fouling_decline` adds a cake. Read by the EduTools
chapter "Batch membrane filtration (UF/NF)". The membrane constants are a teaching set, and no
measured diafiltration is compared.
