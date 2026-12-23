# membrane30_ro_ion_basis_pitzer

One seawater reverse-osmosis stage on the ION basis: six major ions (Na, K, Mg, Ca, Cl, SO4) as components at 1/1000 of the Campo de Dalias intake (swro01_campoDalias, Table 2, charge closed on chloride), a high-pressure pump (56 bar, eta 0.85) and one bank of TM820E-400 elements (2 vessels x 7 elements, constant rejection tied to chloride, ASSUMED as in swro01).  The activity model is Pitzer-HMW (`ionic pitzerHMW;`).

The membrane's osmotic pressure is the package's (-R T ln a_w / v_w), so the activity model reaches the module through a_w.

## Key numbers (one run, 25 C, I = 0.74 mol/kg in the feed)

| | Pitzer-HMW |
|---|---|
| water recovery of RO1 | 44.728 % |
| pump shaft power | 16.982 kW |
| S_gen, HPpump | 8.599 W/K |
| S_gen, RO1 | 7.061 W/K |

Until 2026-12-23 this case had a twin on the Bromley model; that model was retired from Choupo (git history keeps the twin).

## What held (read from the run's reports)

* mass balance closure 100.000 %, worst element 0.0000 %, energy boundary residual 0.0000 kW (reports/balances/);
* the entropy is PRICED (second law judged HOLDS on both units, reports/laws/units.csv): S = (H - G)/T, G from the one excess-Gibbs surface of the model;
* the heat of dilution is not in H (omittedL, printed, not added).

## Limits

Six ions only (no carbonate or boron: those two are speciation-network species, see swro01); the module extrapolates the spacer correlation (Re 57-102 against its 100-1000 window, announced).
