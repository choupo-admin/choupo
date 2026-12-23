# batch26_cooling_failure — the temperature after the jacket stops

A batch reactor holds 5 mol of A, 5 mol of B and 15 mol of solvent at 330 K. The reaction A + B → P
releases 60 kJ per mole of B, and a jacket removes that heat. After 600 s the jacket fails. How hot
does the reactor get? The substances and all their data are invented for teaching.

The mass climbs to **375.0 K**<!--golden: kpi reactor T_final-->, 45 K above the operating temperature, with no more heat leaving.

## What to look at

* **What is left is what heats.** At 600 s, 61 % of B has not reacted. This accumulation is the fuel
  of the runaway (column `reactor.n_reactantB` of `trajectory.csv`).
* **The rise accelerates.** The rate constant grows from 8.3×10^-4 1/s at 330 K, so the temperature
  curve steepens before B runs out.
* **The jacket had done less than half of the work.** It took away 117.9 kJ<!--golden: kpi reactor E_reaction_total_kJ *-1--> of the 300 kJ.

## The number to check

The heat capacity of the charge is 5 × 300 (A and B together) + 15 × 170 = 4050 J/K, and it stays
constant.

    k(330 K)  = 10^8 exp(−70000 / (8.3145 × 330)) = 8.32×10^-4 1/s
    B left    = 5 × exp(−8.32×10^-4 × 600)        = 3.035 mol
    rise      = 3.035 × 60000 / 4050              = 45.0 K
    T         = 330 + 45.0                        = 375.0 K

The run prints 374.96 K<!--golden: kpi reactor T_final-->.

## What to try

With the failure at `time 0` nothing has reacted yet and the reactor reaches 404.1 K: for a batch,
the start is the worst moment. With the failure at 1800 s it reaches only 346.6 K.

First case of runaway safety; `batch27_semibatch_dosing` follows and keeps the accumulation small.
Read by the EduTools chapter "Process safety: inherent safety and layers of protection". The model
has no boiling and no decomposition, so the final temperature is an upper estimate of the reaction
alone, not a forecast for a real vessel.
