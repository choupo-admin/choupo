# anilineReactor01_adiabatic_pd -- an adiabatic nitrobenzene hydrogenation bed with the 5 mm pellet factor

Adiabatic `pfr` with Ergun on the Amon/Klemm law of
`anilineRate01_amon_klemm`, the rate multiplied by the first-order sphere
effectiveness factor written in its `definitions` (`constant/reactions`):
eta = (1/phi)(coth 3 phi - 1/(3 phi)), phi = (R_p/3) sqrt(k_v/D_eff), k_v at the
LOCAL T and p[H2], D_eff = 5.612606e-06 m2/s x (T/573.15)^1.75 -- the value of
`tutorials/props/kinetics/anilinePellet01_effectiveness` (inlet_tau3), which
names the pellet choices (porosity 0.45, tortuosity 3, particle density 1300
kg/m3: declared, not in the papers; uniform Pd assumed).

Feed 10 kmol/h nitrobenzene, 300 C, 300 kPa, H2:NB 120 and 200 (the third
unit is the 120 bed at eta = 1).  Bed 1.5 m diameter, 5 mm particles,
voidage 0.4, bulk density 780 kg/m3 (declared); volumes sized for X >= 99.99 %.

## Results

| bed | H2:NB | V, m3 | mass, kg | L, m | X_NB | T_out, K (C) | dP, bar |
|---|---|---|---|---|---|---|---|
| bed120 (pellet) | 120 | 1.8 | 1404 | 1.02 | 99.9949 % | 700.27 (427.1) | 0.089 |
| bed200 (pellet) | 200 | 3.2 | 2496 | 1.81 | 99.9909 % | 651.11 (378.0) | 0.342 |
| bed120_eta1 | 120 | 0.3 | 234 | 0.17 | 99.9955 % | 700.27 | 0.015 |

WHSV of bed120: 1231 kg NB/h / 1404 kg = 0.88 kg/kg/h.  **The pellet costs a
factor 6.0 in catalyst** at 120 (1404 against 234 kg; the factor is
1/eta_effective, eta 0.18 at the inlet).  eta at the bed inlet: rate_in
0.05415 (pellet) / 0.29468 (eta = 1) kmol/kg/h = 0.1837 = the bench's
closed form 0.18374 at the same state (one number, one home).
Both outlets stay below Ullmann's 460 C ceiling (427 C at 120, 378 C at 200).

## Heat of reaction and the adiabatic rise by hand

DeltaH_r(298 K, ideal gas) = 2(-241.826) + 87.1 - 67.5 = -464.05 kJ/mol
(`dHf_298` of water, aniline, nitrobenzene records).  Per 10 kmol/h:
4.64e6 kJ/h = 1289 kW.  The unit's Q = 0 (second-route gap 2.5e-7 kW), so
dT = 1289 kW / (sum F cp) = 127.1 K for 1210 kmol/h: the implied mean cp is
30.2 J/mol/K, in line with hydrogen-rich gas (H2 29-30).

## What the run announces and why it stays

* `[pellet] ... NO pellet is resolved ... eta = 1`: the engine applies no
  effectiveness factor of its own (PFR.cpp:1069-1073); the correction is the
  formula's, in `definitions`.  Left standing deliberately.
* T 698.0 K is above the law's 548-698 K window (outlet 700.27 K, 2 K above):
  extrapolated and ANNOUNCED.  300 kPa is also outside the fitted pressures.
* eta is a LOWER estimate (uniform Pd); with Knudsen diffusion in a 100 nm
  pore the bench gives 0.113 instead of 0.184, which would make the bed
  larger by about 60 %.  The pellet is isothermal (Prater check in the bench
  case's README) and hydrogen's gradient is neglected.

Closures (every run): mass 100.000 %, worst element 0.0000 %, energy
verified by a second route in all three units.
