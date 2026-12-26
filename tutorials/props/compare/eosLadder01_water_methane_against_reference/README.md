# eosLadder01_water_methane_against_reference -- one state, four equations

Seven states of methane and water. For each state: the molar volume from SRK, Peng-Robinson and PC-SAFT, and the density from the reference equation of the substance (Setzmann-Wagner 1991 for methane, IAPWS-95 for water) at the same temperature and pressure.

## The rows: which key each number is

Every number below is a golden row of this case, as the engine prints it, on the basis it prints it. `v_molar` is the **vapour (or single) root** of the equation of state, in m3/mol; `v_molar_liq` is the **liquid root**, in m3/mol; the reference equation prints its own density `rho` in kg/m3. The two bases meet in one table at the end of the rows, through the molar mass `MW`, which the first point of each substance prints.

### Methane, 300 K, 10 bar (gas)

| equation | key | value |
|---|---|---|
| SRK | `v_molar` | 2.45360e-03<!--golden: diag ch4_300K_10bar_srk v_molar--> m3/mol |
| Peng-Robinson | `v_molar` | 2.44093e-03<!--golden: diag ch4_300K_10bar_pr v_molar--> m3/mol |
| PC-SAFT | `v_molar` | 2.44878e-03<!--golden: diag ch4_300K_10bar_pcsaft v_molar--> m3/mol |
| reference (Setzmann-Wagner 1991) | `rho` | 6.54154<!--golden: diag ch4_300K_10bar_ref rho--> kg/m3 |

### Methane, 195 K, 50 bar (dense fluid above the critical temperature)

| equation | key | value |
|---|---|---|
| SRK | `v_molar` | 1.42759e-04<!--golden: diag ch4_195K_50bar_srk v_molar--> m3/mol |
| Peng-Robinson | `v_molar` | 1.33626e-04<!--golden: diag ch4_195K_50bar_pr v_molar--> m3/mol |
| PC-SAFT | `v_molar` | 1.34267e-04<!--golden: diag ch4_195K_50bar_pcsaft v_molar--> m3/mol |
| reference (Setzmann-Wagner 1991) | `rho` | 114.94244<!--golden: diag ch4_195K_50bar_ref rho--> kg/m3 |

### Methane, 120 K, 10 bar (liquid)

| equation | key | value |
|---|---|---|
| SRK | `v_molar_liq` | 3.92967e-05<!--golden: diag ch4_120K_10bar_srk v_molar_liq--> m3/mol |
| Peng-Robinson | `v_molar_liq` | 3.48131e-05<!--golden: diag ch4_120K_10bar_pr v_molar_liq--> m3/mol |
| PC-SAFT | `v_molar_liq` | 3.89902e-05<!--golden: diag ch4_120K_10bar_pcsaft v_molar_liq--> m3/mol |
| reference (Setzmann-Wagner 1991) | `rho` | 410.79815<!--golden: diag ch4_120K_10bar_ref rho--> kg/m3 |

### Water, 450 K, 1 bar (vapour)

| equation | key | value |
|---|---|---|
| SRK | `v_molar` | 3.72315e-02<!--golden: diag water_450K_1bar_srk v_molar--> m3/mol |
| Peng-Robinson | `v_molar` | 3.72230e-02<!--golden: diag water_450K_1bar_pr v_molar--> m3/mol |
| PC-SAFT | `v_molar` | 3.71916e-02<!--golden: diag water_450K_1bar_pcsaft v_molar--> m3/mol |
| SRK (second root) | `v_molar_liq` | 2.77943e-05<!--golden: diag water_450K_1bar_srk v_molar_liq--> m3/mol |
| Peng-Robinson (second root) | `v_molar_liq` | 2.45588e-05<!--golden: diag water_450K_1bar_pr v_molar_liq--> m3/mol |
| PC-SAFT (second root) | `v_molar_liq` | 2.17408e-05<!--golden: diag water_450K_1bar_pcsaft v_molar_liq--> m3/mol |
| reference (IAPWS-95) | `rho` | 0.48458<!--golden: diag water_450K_1bar_ref rho--> kg/m3 |

### Water, 298.15 K, 1 bar (liquid)

| equation | key | value |
|---|---|---|
| SRK | `v_molar_liq` | 2.38400e-05<!--golden: diag water_298K_1bar_srk v_molar_liq--> m3/mol |
| Peng-Robinson | `v_molar_liq` | 2.12296e-05<!--golden: diag water_298K_1bar_pr v_molar_liq--> m3/mol |
| PC-SAFT | `v_molar_liq` | 1.95393e-05<!--golden: diag water_298K_1bar_pcsaft v_molar_liq--> m3/mol |
| reference (IAPWS-95) | `rho` | 997.04704<!--golden: diag water_298K_1bar_ref rho--> kg/m3 |

### Water, 600 K, 150 bar (liquid)

| equation | key | value |
|---|---|---|
| SRK | `v_molar_liq` | 4.07362e-05<!--golden: diag water_600K_150bar_srk v_molar_liq--> m3/mol |
| Peng-Robinson | `v_molar_liq` | 3.60438e-05<!--golden: diag water_600K_150bar_pr v_molar_liq--> m3/mol |
| PC-SAFT | `v_molar_liq` | 2.62815e-05<!--golden: diag water_600K_150bar_pcsaft v_molar_liq--> m3/mol |
| reference (IAPWS-95) | `rho` | 659.40719<!--golden: diag water_600K_150bar_ref rho--> kg/m3 |

### Water, 650 K, 230 bar (near the critical point)

| equation | key | value |
|---|---|---|
| SRK | `v_molar` | 7.08875e-05<!--golden: diag water_650K_230bar_srk v_molar--> m3/mol |
| Peng-Robinson | `v_molar` | 6.55267e-05<!--golden: diag water_650K_230bar_pr v_molar--> m3/mol |
| PC-SAFT | `v_molar` | 1.45906e-04<!--golden: diag water_650K_230bar_pcsaft v_molar--> m3/mol |
| PC-SAFT (second root) | `v_molar_liq` | 3.04966e-05<!--golden: diag water_650K_230bar_pcsaft v_molar_liq--> m3/mol |
| reference (IAPWS-95) | `rho` | 388.49274<!--golden: diag water_650K_230bar_ref rho--> kg/m3 |

### The seven states against the reference, in per cent of density

The density of an equation of state is `MW` / 1000 / v, with `MW` = **18.015**<!--golden: diag water_450K_1bar_srk MW--> kg/kmol for water and **16.043**<!--golden: diag ch4_300K_10bar_srk MW--> for methane.  By hand, water at 450 K and 1 bar with SRK: 0.018015 / 0.0372315 = 0.48387 kg/m3 against 0.48458, that is -0.15 %.  Every entry of the table is this arithmetic on the rows above.

| state | SRK | Peng-Robinson | PC-SAFT |
|---|---|---|---|
| methane, 300 K, 10 bar (gas) | -0.05 % | +0.47 % | +0.15 % |
| methane, 195 K, 50 bar (dense fluid) | -2.2 % | +4.5 % | +4.0 % |
| methane, 120 K, 10 bar (liquid) | -0.6 % | +12 % | +0.2 % |
| water, 450 K, 1 bar (vapour) | -0.15 % | -0.13 % | -0.04 % |
| water, 298.15 K, 1 bar (liquid) | -24 % | -15 % | -7.5 % |
| water, 600 K, 150 bar (liquid) | -33 % | -24 % | +4.0 % |
| water, 650 K, 230 bar (near the critical point) | -35 % | -29 % | -68 % and +52 % (two roots) |

The reference equation is a fit to measurements, far closer to them than any of the three; the table says how far each equation is from it at seven states, and no more.

## Reading the rows

* **Liquid states are read from `v_molar_liq`.** At methane 120 K / 10 bar the vapour root `v_molar` of each cubic is also published (about 5.9e-4 m3/mol) and is NOT the liquid: the liquid rows are the `v_molar_liq` rows above. Quoting `v_molar` for a liquid state would compare a vapour root with a liquid reference.
* **The reference is a density.** The reference rows are `rho` in kg/m3; a molar volume of the same state is `MW / 1000 / rho`.
* **Ratios between equations of state need no molar mass.** At the liquid states the three equations differ among themselves through `v_molar_liq` alone; the spread between the cubics and PC-SAFT is read directly from the rows (water, 600 K, 150 bar: the liquid root of PC-SAFT is the smallest of the three).
* **Roots.** At water, 650 K, 230 bar PC-SAFT publishes TWO roots (`v_molar` and `v_molar_liq`) where SRK and Peng-Robinson publish one: the cubics return one root there, PC-SAFT returns two (the second is the `v_molar_liq` row).

## What the case is for

It puts four ways of pricing the same fluid state on one page: two cubics, PC-SAFT with the catalogue's parameters, and the reference equation of the substance. It is the case of the chapter that weighs which model is worth its cost; it carries no verdict. A comparison is only as good as its states: seven are chosen here, none a fit.

## Hypotheses

* The package is ideal; every operation overrides it with `thermo { equilibrium { formulation phiPhi; equationOfState { model <SRK|PengRobinson|PCSAFT>; } } }`.
* Methane below 250 K is outside the declared `Trange` of its ideal-gas heat capacity (the run announces it); the molar volumes do not depend on that law.
* PC-SAFT parameters are the catalogue's (methane and water carry a `pcsaft` block; water as the 2B associating set).
* No binary interaction is declared: every pair runs k_ij = 0 (announced); the states are pure.

## Run it

`runCase tutorials/props/compare/eosLadder01_water_methane_against_reference`; light (a few seconds).

