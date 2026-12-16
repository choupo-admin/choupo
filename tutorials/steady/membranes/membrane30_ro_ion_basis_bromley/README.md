# membrane30_ro_ion_basis_bromley

One seawater reverse-osmosis stage on the ION basis: six major ions (Na, K, Mg, Ca, Cl, SO4) as components at 1/1000 of the Campo de Dalias intake (swro01_campoDalias, Table 2, charge closed on chloride), a high-pressure pump (56 bar, eta 0.85) and one bank of TM820E-400 elements (2 vessels x 7 elements, constant rejection tied to chloride, ASSUMED as in swro01).  The activity model is Bromley (1973), the engineering family: one `ionic bromley;` line, pair records from data/standards/parameters/Bromley/.

Its twin is membrane30_ro_ion_basis_pitzer: the SAME flowsheet, the one word in constant/thermoPhysPropDict that names the ionic model is the only difference.  The membrane's osmotic pressure is the package's (-R T ln a_w / v_w), so the model reaches the module through a_w.

## Key numbers (one run each, 25 C, I = 0.74 mol/kg in the feed)

| | Pitzer-HMW | Bromley |
|---|---|---|
| water recovery of RO1 | 44.728 % | 44.646 % |
| pump shaft power | 16.982 kW | 16.982 kW |
| S_gen, HPpump | 8.599 W/K | 8.603 W/K |
| S_gen, RO1 | 7.061 W/K | 7.023 W/K |

The two families agree on recovery to 0.07 points and on the entropy generated to 0.5 %: at seawater strength both price a_w within the engineering band.  Bromley is NOT a substitute where Pitzer's mixing terms matter (high ionic strength, strong asymmetric mixtures); the case shows only that the engineering family runs a flowsheet.

## What held (read from the run's reports)

* mass balance closure 100.000 %, worst element 0.0000 %, energy boundary residual 0.0000 kW (reports/balances/);
* the entropy is PRICED (second law judged HOLDS on both units, reports/laws/units.csv): S = (H - G)/T, G from the one excess-Gibbs surface of the model;
* the heat of dilution is not in H (omittedL, printed, not added); for bromley the run says its temperature slope is a correlation of activity data (eq. 33, Meissner-Kusik-Tester), not calorimetry, and the sign of omittedL is not reliable.

## Limits

Six ions only (no carbonate or boron: those two are speciation-network species, see swro01); the module extrapolates the spacer correlation (Re 57-102 against its 100-1000 window, announced); the Bromley pair set is announced pair by pair in the run (fitted salt values; sulfates by Table 4).
