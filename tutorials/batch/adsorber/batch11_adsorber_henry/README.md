# batch11_adsorber_henry — uptake in a closed vessel, with an exact answer

A closed vessel at 298.15 K has 10 L of gas space holding 1 mol of CO2, and 1 kg of clean sorbent.
The sorbent follows Henry's law, q = K p with K = 0.4 mol/(kg bar), and takes the gas up at a rate k
(q* − q), with k = 0.05 1/s. How much CO2 is adsorbed after 60 s, and how fast is the approach to
equilibrium? The sorbent is invented for teaching.

After 60 s the sorbent holds **0.4966 mol/kg**<!--golden: kpi adsorber q_CO2_final-->, half of the gas, and the pressure has fallen from
2.479 bar to 1.248 bar<!--golden: kpi adsorber P_final *1e-5-->.

## What to look at

* **The gas and the solid share one balance.** In `trajectory.csv` the gas loses exactly what the
  solid gains; the total stays at 1 mol.
* **The driving force shrinks from both sides.** While q rises, the falling pressure lowers q*. The
  vessel therefore settles about twice as fast as the rate constant alone suggests (0.0996 1/s in
  the log, against k = 0.05 1/s).
* **One mole of gas in, half a mole left.** Equilibrium stops the uptake, not the kinetics: after 60
  s, six time constants, almost nothing moves.

## The number to check

The system is linear, so it has a closed form. With α = K R T / V = 0.4×10^-5 × 8.3145 × 298.15 /
0.010 = 0.9916 1/kg and m = 1 kg:

    q_inf = α n0 / (1 + α m)  = 0.9916 / 1.9916            = 0.4979 mol/kg
    k_eff = k (1 + α m)       = 0.05 × 1.9916              = 0.09958 1/s
    q(60) = q_inf (1 − e^(−k_eff t)) = 0.4979 (1 − e^−5.975) = 0.4966 mol/kg

The run prints 0.4966 mol/kg<!--golden: kpi adsorber q_CO2_final-->.

## What to try

With `m_ads` changed to 2.0 kg, the loading falls to 0.332 mol/kg, yet the total uptake rises to
0.665 mol: more sorbent takes more gas and is less loaded. With the rate constant doubled to 0.10
1/s, the loading after 60 s barely moves (0.498 mol/kg), because equilibrium was already close.

First case of the adsorption vessels; `batch09_adsorber_co2` follows with a Langmuir isotherm. Read
by the EduTools chapter "Adsorption as an operation: a fluid, a solid and a capacity".
