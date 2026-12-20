# eosLadder02_co2_cubics_against_reference -- two cubics against the Span-Wagner equation

Three states of carbon dioxide: the molar volume from SRK and Peng-Robinson, and the density from the reference equation of Span and Wagner (1996) at the same temperature and pressure.

## The rows: which key each number is

Every number below is a golden row of this case, as the engine prints it, on the basis it prints it. `v_molar` is the **vapour (or single) root** of the equation of state, in m3/mol; `v_molar_liq` is the **liquid root**, in m3/mol; the reference equation prints its own density `rho` in kg/m3. The two bases are not mixed on this page: no density percentage is quoted here, because converting a molar volume to a density needs the molar mass, and a golden row holds what the engine prints.

### Carbon dioxide, 310 K, 10 bar (gas)

| equation | key | value |
|---|---|---|
| SRK | `v_molar` | 2.46273e-03<!--golden: diag co2_310K_10bar_srk v_molar--> m3/mol |
| Peng-Robinson | `v_molar` | 2.44974e-03<!--golden: diag co2_310K_10bar_pr v_molar--> m3/mol |
| reference (Span-Wagner 1996) | `rho` | 17.87776<!--golden: diag co2_310K_10bar_ref rho--> kg/m3 |

### Carbon dioxide, 310 K, 80 bar (dense fluid just above the critical temperature)

| equation | key | value |
|---|---|---|
| SRK | `v_molar` | 1.41982e-04<!--golden: diag co2_310K_80bar_srk v_molar--> m3/mol |
| Peng-Robinson | `v_molar` | 1.33306e-04<!--golden: diag co2_310K_80bar_pr v_molar--> m3/mol |
| reference (Span-Wagner 1996) | `rho` | 327.71170<!--golden: diag co2_310K_80bar_ref rho--> kg/m3 |

### Carbon dioxide, 280 K, 60 bar (liquid)

| equation | key | value |
|---|---|---|
| SRK | `v_molar_liq` | 5.60185e-05<!--golden: diag co2_280K_60bar_srk v_molar_liq--> m3/mol |
| Peng-Robinson | `v_molar_liq` | 4.96436e-05<!--golden: diag co2_280K_60bar_pr v_molar_liq--> m3/mol |
| reference (Span-Wagner 1996) | `rho` | 904.67817<!--golden: diag co2_280K_60bar_ref rho--> kg/m3 |

## Reading the rows

* **The liquid state is read from `v_molar_liq`.** At 280 K / 60 bar the cubics also publish a vapour root `v_molar` (not a liquid; not quoted).
* **The reference is a density** (`rho`, kg/m3); no density percentage is formed on this page (it needs the molar mass, which a golden row does not hold).
* **PC-SAFT is not run.** The catalogue carries no PC-SAFT block for carbon dioxide; asking for it is a refusal, so this case holds the two cubics only. The refusal is the engine's own and is shown in the chapter, not recorded here.
* The Peng-Robinson molar volume is the smaller of the two cubics in all three rows; the gap is widest in the dense and the liquid state (read it from the rows).

## Hypotheses

* Ideal base package; each operation overrides it by `thermo { equilibrium { formulation phiPhi; equationOfState { model SRK | PengRobinson; } } }`.
* Pure fluid: no binary interaction enters.

## Run it

`runCase tutorials/props/compare/eosLadder02_co2_cubics_against_reference`; light (a few seconds).

