# anilinePellet01_effectiveness -- the 5 mm Pd/alumina sphere on the engine's pellet bench

The engine's `thielePellet` operation priced on the nitrobenzene hydrogenation
law of `tutorials/steady/reactors/anilineRate01_amon_klemm` (Amon et al. 1999;
Klemm et al. 2001), at the states the adiabatic bed of
`tutorials/steady/reactors/anilineReactor01_adiabatic_pd` sees: inlet 573.15 K
and outlet 700 K, 300 kPa, hydrogen:nitrobenzene 120.

```
./choupoProps tutorials/props/kinetics/anilinePellet01_effectiveness
```

## What is declared, and what is not a fact

The papers give ONE pellet number: the industrial catalyst is a sphere of
about 5 mm (Klemm 2001, p. 1348).  The rest is a DECLARED CHOICE (the three
`constant/assets/pdSphere5mmTau*.dat`, `origin teachingSurrogate`):

| quantity | value | status |
|---|---|---|
| radius | 2.5 mm | from Klemm's 5 mm |
| particle density | 1300 kg/m3 | choice (gamma-alumina pellet) |
| porosity epsilon_p | 0.45 | choice |
| tortuosity tau | 3 (2 and 5 swept) | choice; conventional range 2-7 |
| pore radius | 100 nm | choice; enters only the Knudsen check below, not a record field |

Fuller's diffusion volume of nitrobenzene (105.41, sum of atomic increments,
Reid et al. Table 11-1) is a case-local `overlayOf` of the catalogue record,
which has none.  Palladium may be an eggshell (not stated): uniform activity
is assumed, so eta is a LOWER estimate.

## The pseudo-first-order constant (by hand, in the case header)

With K_NB p_NB < 0.04 and hydrogen in 120-fold excess the law is first order
in nitrobenzene within 8 %: k_v = k sqrt(p_H2) R T rho_p / (1 + K_H2 sqrt(p_H2))^2,
R T in kPa m3/kmol.  Inlet 209.043 1/s (p_H2 297.5 kPa), outlet 374.748 1/s
(p_H2 292.5 kPa).

## Results (run 2026-12-15)

| op | T, K | tau | D_eff, m2/s | phi (Lambda) | eta |
|---|---|---|---|---|---|
| inlet_tau3 | 573.15 | 3 | 5.613e-06 | 5.086 | 0.1837 |
| outlet_tau3 | 700.0 | 3 | 7.964e-06 | 5.716 | 0.1647 |
| inlet_tau2 | 573.15 | 2 | 8.419e-06 | 4.152 | 0.2215 |
| inlet_tau5 | 573.15 | 5 | 3.368e-06 | 6.566 | 0.1446 |

Each against its closed form (relative deviation 4e-5 to 1e-4, order 2.00).
eta ranges 0.14-0.22 with the bulk diffusivity.  The engine announces that
its route is BULK diffusion alone.  The Knudsen check, by hand: lambda_mfp at
573 K, 300 kPa is about 24 nm, so a 100 nm pore is not in the bulk regime;
D_K = (2/3) r_pore sqrt(8RT/(pi M)) = 2.09e-05 m2/s, Bosanquet
1/(1/D_m + 1/D_K) = 1.34e-05 (0.36 x D_m), D_eff = 2.01e-06 m2/s, phi = 8.49
and the same closed form gives eta = 0.113 at the inlet: inside the design
expectation 0.08-0.14.  eta scales as sqrt(D_eff); the honest band is
**0.11-0.18**.

## The Prater check (reported, not applied)

beta = (-DeltaH) D_eff c_s / (lambda_eff T_s) with DeltaH = -464 kJ/mol,
c_s = 0.52 mol/m3, D_eff = 5.6e-06, lambda_eff 0.3 W/m/K (ASSUMED): beta =
0.008, maximum temperature excess beta T_s = 4.5 K, gamma beta = 0.017: the
pellet is isothermal to the accuracy of this analysis.  Hydrogen's own
gradient (120-fold excess, 7x the diffusivity) is neglected.

## What it is not

Not a measured effectiveness factor: no catalyst data exist in the papers.
Surface films are neglected (the engine says so).
