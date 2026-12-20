# heatPump01_ammonia_cycle -- the vapour-compression cycle: the heat pump and the refrigerator are one machine

Ammonia (pure, on its reference equation, Gao et al. 2023, valid 195.49 to 725 K)
round a closed loop of four units: an **expansion valve** (isenthalpic, no work, no
heat), an **evaporator** (a `phaseChanger` to saturated vapour), an adiabatic
**compressor** (`P_out`, isentropic efficiency 0.75) and a **condenser** (a
`phaseChanger` to saturated liquid).  The loop circulates **1 kg/s** (the feed is `componentMassFlows`, 3600 kg/h).  The two pressures
are the specification, the saturation pressures of the evaporating (263.15 K) and
condensing (308.15 K) temperatures, read from the companion properties case
`props/thermo/refEoS03_ammonia_dome` (2.906396 and 13.499922 bar).  The work and both
duties are RESULTS.  The liquid is the tear (Wegstein, q = 0): the loop is slaved.

**Read by** the EduTool chapter `heat-pump-cycle` (C776, "How a heat pump works", live): it runs this case with five knobs
(each an override of one dictionary line; the two pressures come from the properties case below) and draws the T-s and log P-h
diagrams on the dome of `refEoS03_ammonia_dome`.  The valve `P`, the compressor `P_out` and `eta`, and the two `outletState` lines each stand
alone on a line of `system/flowsheetDict`, so that the page's overrides find them.

## What the run gives

* compressor shaft work **297.36 kW**<!--golden: kpi compressor W_shaft_kW-->
* evaporator duty **+1084.39 kW**<!--golden: kpi evaporator Q_kW--> (heat picked up at 263.15 K)
* condenser duty **-1381.76 kW**<!--golden: kpi condenser Q_kW--> (heat rejected at 308.15 K)
* first law of the loop: W + Q_evaporator + Q_condenser = 0, the engine's boundary heat 5.8e-11 kW<!--golden: boundary global Q_boundary_kW-->
  (`globalEnergyBoundary`, round-off); "more heat out than work in" is this line: the heat delivered is
  the work PLUS the heat picked up.
* compressor outlet **402.88 K**<!--golden: kpi compressor T_out--> (isentropic 373.51 K<!--golden: kpi compressor T_out_isen-->)
* vapour fraction after the valve **0.1634**<!--golden: kpi expansionValve vf-->; the valve keeps
  the enthalpy (511.56 kW on both sides, `reports/streams/streamTable.csv`) and the temperature falls 45 K because part of the liquid flashes
* COP, cooling = Q_e/W = 3.647 and heating = -Q_c/W = 4.647 (page arithmetic, one function in the
  chapter; the engine prints no COP); Carnot between the run's own temperatures 5.85 and 6.85
* second law (`reports/balances/exergyBalance_byUnit.csv`, T0 298.15 K): exergy destroyed in the valve
  20.41, evaporator 0.000, compressor 57.13, condenser 30.75 kW (sum 108.29); exergy of the cold 144.23 and
  of the rejected heat 44.84 kW; 144.23 + 44.84 + 108.29 = 297.36 kW, the shaft work.  The entropy made by the compressor is read from the
  entropy ledger (`reports/balances/entropyBalance_byUnit.csv`, 191.62 W/K) and nowhere else: the unit's own `dS_gen` is per mole
  (J/(mol K)) and is not a view column.  The ledger's PLANT
  "efficiency" counts both heats as product; a refrigerator sells only the first, a heat pump only the second.

## Hand check

Evaporator duty from the properties case: m (h_V(263.15 K) - h_L(308.15 K)) =
1 kg/s (1 595 949.5 - 511 555.5 J/kg) = 1084.394 kW; the engine prints 1084.394 kW, equal to 1e-6
relative (an `anchor` row of `expected`).  Both pressures are `psat` of that case, the same number in both.
The property surface itself is held by the record's own check values (the run prints checkValues 100,
checksReproduced 100).  No experimental anchor is claimed for the cycle (MinMax: the model family's
anchor is the reference equation's publication).

(The design note of C776 typed the pressures to four digits, 2.908 and 13.50 bar, which put the evaporator at 263.164 K and break the
identity above.  Taking the pressures from the properties case closes it.)

## The rescale to 1 kg/s (C1010 S1a-1) and what moved

The case first circulated 1 mol/s (0.01703 kg/s).  The feeds are now `componentMassFlows` 3600 kg/h, one number for the mass
whatever the molar mass.  Every golden row of `expected` falls in one of three sets, held by `gui/tests/heatPumpScaleGoldens.test.ts`
against the rows as they were (`gui/tests/fixtures/c1010_heatpump_goldens_before.json`):

* **equal** (47 rows, to 1e-9 relative; intensive): the four stream temperatures; the compressor's `P_in`, `P_out`, `T_in`, `T_out`,
  `T_out_isen`, `dS_gen` (molar), `dT`, `dT_isen`, `eta_isen`, `ratio`; the condenser's and evaporator's `P`, `T_in`, `T_out`, `Tsat`,
  `vf_in`, `vf_out`; the valve's `P_in`, `P_out`, `T_in`, `T_out`, `dP`, `dT`, `rho_in`, `rho_out`, `rho_L_out`, `rho_V_out`, `vf`,
  `volumeRatio`, `x_mass_out`; `noBoundary`; the utility temperatures; the two `liquidDensity` sources.  The COP, the Carnot values
  and the lever-rule fraction are unchanged.
* **scaled by the mass factor 1/0.01703 = 58.7199** (32 rows, to 1e-6 relative; extensive): the stream `F` of the four streams (now 0.0587199 kmol/s);
  the compressor's `F`, `W_isen`, `W_isen_kW`, `W_shaft`, `W_shaft_kW`; the condenser's `F`, `Q`, `Q_kW`, `Q_latent_kW`, `Q_sensible_kW`; the
  evaporator's `F`, `Q`, `Q_kW`, `Q_latent_kW`; the valve's `F`, `Q_in`, `Q_out`, `massFlow` (0.01703 to 1); the `boundary global` rows
  `H_feeds_kW`, `H_products_kW`, `residual_denom_kW`, `W_shaft_kW`; the utility duties and costs of the condenser, evaporator and compressor.
  The evaporator `Q_kW` anchor row was re-derived by hand (above), not scaled.
* **round-off** (2 rows, both below 1e-9 kW): the evaporator's `Q_sensible_kW` (7.1e-15 to -4.5e-13 kW) and the `boundary global`
  `Q_boundary_kW` (1.0e-12 to 5.8e-11 kW); a ratio of these is not a result.

The compressor's `dS_gen` view column (once labelled W/K) is gone from `system/postDict`: the KPI is per mole, and the entropy the compressor
makes is one quantity with one home, the entropy ledger.

## The knob domain of the chapter (measured, C776 A0)

The chapter's five knobs are overrides of this case: evaporating temperature (240 to 283.15 K),
condensing temperature (298.15 to 343.15 K), compressor isentropic efficiency (0.60 to 1.00), superheat
at the evaporator exit (0 to 10 K, `superheat <dT> K` in place of `outletState saturatedVapour`) and subcooling at the
condenser exit (0 to 10 K, `subcool <dT> K`).  The saturation pressures come from the properties case
(`evapMin evapMax condMin condMax` rows).  The domain is the largest box, tried on the two ends of
each knob, whose 32 corners all exit 0 and converge, whose compressor outlet stays at or below 725 K (the top of
Gao2023's window) and whose log carries NO "EXTRAPOLATED" line.  The smallest lift of the domain is 15 K
(283.15 to 298.15 K); the evaporating temperature starts at ammonia's normal boiling point 239.82 K,
rounded up to 240 K, so there is no vacuum evaporator.

Why not wider: the compressor solve brackets its outlet temperature above the printed one, so a corner can
print an outlet below 725 K and still extrapolate.  At evaporating 240 K, condensing 353.15 K, eta 0.60 and
10 K superheat the outlet is 723.7 K and the log carries 11 EXTRAPOLATED lines (the iterate visits 728.6 K); at
condensing 363.15 K and eta 0.60 the outlet is 732.7 K (29 lines).  Narrowing any one of three knobs removes it (each
checked at that corner): condensing 343.15 K (688.9 K, 0 lines), eta 0.65 (693.7 K, 0 lines) or superheat 5 K
(711.8 K, 0 lines).  The box takes the first.  The freezer problem of the design (223.15 K, 333.15 K, eta 0.6,
outlet 736 K) is outside the range and is dropped or re-posed inside it.

The 32 corners (evaporating T_e and condensing T_c as asked, eta, superheat SH, subcooling SC; all exit 0, converged,
0 EXTRAPOLATED lines; COP = Q_e/W; Carnot = T_e/(T_c - T_e) on the run's printed saturation temperatures; the bound
COP < Carnot holds at every corner):

| T_e / K | T_c / K | eta | SH | SC | outlet T / K | W / kW | Q_e / kW | COP_c | Carnot |
|---|---|---|---|---|---|---|---|---|---|
| 240 | 298.15 | 0.60 | 0 | 0 | 497.0 | 570.7 | 1101.1 | 1.930 | 4.127 |
| 240 | 298.15 | 0.60 | 0 | 10 | 497.0 | 570.7 | 1148.5 | 2.013 | 4.127 |
| 240 | 298.15 | 0.60 | 10 | 0 | 516.1 | 596.5 | 1123.8 | 1.884 | 4.127 |
| 240 | 298.15 | 0.60 | 10 | 10 | 516.1 | 596.5 | 1171.2 | 1.963 | 4.127 |
| 240 | 298.15 | 1.00 | 0 | 0 | 404.8 | 342.4 | 1101.1 | 3.216 | 4.127 |
| 240 | 298.15 | 1.00 | 0 | 10 | 404.8 | 342.4 | 1148.5 | 3.354 | 4.127 |
| 240 | 298.15 | 1.00 | 10 | 0 | 420.4 | 357.9 | 1123.8 | 3.140 | 4.127 |
| 240 | 298.15 | 1.00 | 10 | 10 | 420.4 | 357.9 | 1171.2 | 3.272 | 4.127 |
| 240 | 343.15 | 0.60 | 0 | 0 | 665.6 | 1001.6 | 873.6 | 0.872 | 2.327 |
| 240 | 343.15 | 0.60 | 0 | 10 | 665.6 | 1001.6 | 927.0 | 0.925 | 2.327 |
| 240 | 343.15 | 0.60 | 10 | 0 | 688.9 | 1045.5 | 896.3 | 0.857 | 2.327 |
| 240 | 343.15 | 0.60 | 10 | 10 | 688.9 | 1045.5 | 949.7 | 0.908 | 2.327 |
| 240 | 343.15 | 1.00 | 0 | 0 | 520.7 | 601.0 | 873.6 | 1.454 | 2.327 |
| 240 | 343.15 | 1.00 | 0 | 10 | 520.7 | 601.0 | 927.0 | 1.542 | 2.327 |
| 240 | 343.15 | 1.00 | 10 | 0 | 538.8 | 627.3 | 896.3 | 1.429 | 2.327 |
| 240 | 343.15 | 1.00 | 10 | 10 | 538.8 | 627.3 | 949.7 | 1.514 | 2.327 |
| 283.15 | 298.15 | 0.60 | 0 | 0 | 332.4 | 108.8 | 1154.2 | 10.613 | 18.877 |
| 283.15 | 298.15 | 0.60 | 0 | 10 | 332.4 | 108.8 | 1201.6 | 11.048 | 18.877 |
| 283.15 | 298.15 | 0.60 | 10 | 0 | 345.2 | 114.2 | 1182.0 | 10.351 | 18.877 |
| 283.15 | 298.15 | 0.60 | 10 | 10 | 345.2 | 114.2 | 1229.4 | 10.766 | 18.877 |
| 283.15 | 298.15 | 1.00 | 0 | 0 | 316.3 | 65.3 | 1154.2 | 17.688 | 18.877 |
| 283.15 | 298.15 | 1.00 | 0 | 10 | 316.3 | 65.3 | 1201.6 | 18.414 | 18.877 |
| 283.15 | 298.15 | 1.00 | 10 | 0 | 327.7 | 68.5 | 1182.0 | 17.251 | 18.877 |
| 283.15 | 298.15 | 1.00 | 10 | 10 | 327.7 | 68.5 | 1229.4 | 17.943 | 18.877 |
| 283.15 | 343.15 | 0.60 | 0 | 0 | 476.3 | 427.7 | 926.7 | 2.167 | 4.719 |
| 283.15 | 343.15 | 0.60 | 0 | 10 | 476.3 | 427.7 | 980.1 | 2.292 | 4.719 |
| 283.15 | 343.15 | 0.60 | 10 | 0 | 494.4 | 449.1 | 954.5 | 2.125 | 4.719 |
| 283.15 | 343.15 | 0.60 | 10 | 10 | 494.4 | 449.1 | 1007.8 | 2.244 | 4.719 |
| 283.15 | 343.15 | 1.00 | 0 | 0 | 414.6 | 256.6 | 926.7 | 3.611 | 4.719 |
| 283.15 | 343.15 | 1.00 | 0 | 10 | 414.6 | 256.6 | 980.1 | 3.819 | 4.719 |
| 283.15 | 343.15 | 1.00 | 10 | 0 | 428.9 | 269.5 | 954.5 | 3.542 | 4.719 |
| 283.15 | 343.15 | 1.00 | 10 | 10 | 428.9 | 269.5 | 1007.8 | 3.740 | 4.719 |

These are scratch runs (recorded here, not goldens): the W and Q_e columns are the 32 recorded runs of the chapter's fixture at the former
0.01703 kg/s divided by 0.01703 (the cycle is linear in the flow; the W of five corners was re-run natively at 1 kg/s and agrees to six digits), the other
columns are intensive and did not move; the chapter's corner test re-walks the fixture.  Superheat adds
duty at the evaporator (heat taken from the cold space beyond the latent heat) and costs work; subcooling adds
duty for no work.

## What the case does not carry

No pressure drop, no approach in the exchangers (the evaporator exits at exactly the evaporating
temperature), an adiabatic compressor with one isentropic efficiency, saturated exits unless a knob says
otherwise; no two stages, economiser, compressor map, defrost or part load.  The auto-allocated utility line of
the evaporator (it prints a steam duty at 263 K) is a feature of the default utility allocation, not of the
cycle: the chapter reads the unit KPIs, never the utility table.  The stream table and the entropy and exergy
ledgers (`reports/streams`, `reports/balances`) carry the specific enthalpy and entropy of the four states and
the exergy per unit; the views of `system/postDict` can read only unit KPIs and stream T, P, F and vapour fraction.
