# ionicLiquid01_nonvolatile_heater_flash

An ionic liquid as what it is in a process: a **liquid that does not
evaporate**.  The component is the IUPAC reference ionic liquid,
1-hexyl-3-methylimidazolium bis[(trifluoromethyl)sulfonyl]amide,
[C6mim][NTf2] (`data/standards/components/C6mimNTf2.dat`).  Its vapour
pressure, measured by Knudsen effusion, is 0.17 Pa at 494 K; its record holds
only liquid properties: no critical constants, no boiling point, no ideal-gas
heat capacity, no vapour-pressure law.

## The flowsheet

    feed  2 kmol/h (894.8 kg/h), 298.15 K, 1 bar
      -> P1  pump, dP 3 bar, eta 0.7
      -> H1  heater, Q 20 kW
      -> F1  isothermal flash, 350 K, 5 kPa (a vacuum regenerator)
      -> lean (liquid) + vapour

## What each unit reads from the record

| unit | property | law in the record | source |
|---|---|---|---|
| P1 | liquid density | `liquidDensity`: rho = 1640.95 - 0.9012 T kg/m3, 258-373 K | Chirico et al. 2009, eq. 2 (IUPAC evaluation) |
| H1, F1 | liquid heat capacity | `liquidHeatCapacity`: eq. 1, a degree-5 polynomial, 190-370 K | Chirico et al. 2009, eq. 1 (adiabatic calorimetry) |
| F1 | K-value | `role nonvolatile;`: K = 0 | Knudsen vapour pressure, Chirico et al. 2009 p. 802 |
| all | enthalpy datum | `assumedEnthalpyDatum pureLiquid;`: h = 0 at 298.15 K, conserved-only | none measured; an identity |
| (props) | liquid viscosity | `liquidViscosity` table, 258-373 K | Widegren & Magee 2007, Table 1 |

## Check it by hand

With F = 2 kmol/h = 0.5556 mol/s, M = 447.411 g/mol, and the liquid's
enthalpy h(T, P) = (assumed 0) + integral of eq. 1 from 298.15 K + v (1 - alpha T)
(P - 0.1 MPa), v = M / rho(T) and alpha = 0.9012 / rho(T) from the density law
(the pressure term of a liquid whose laws were measured at 0.1 MPa):

1. **Pump.** rho(298.15 K) = 1640.95 - 0.9012 x 298.15 = 1372.26 kg/m3, so
   v = 3.26039e-4 m3/mol (the run: `v_molar_liq` 3.26039e-4) and
   W_shaft = F v dP / eta = 77.63 W.  The discharge is the state whose h rose
   by W_shaft / F: the loss (23.3 W) and the part alpha T of the useful work
   (10.6 W) warm the liquid, the rest is the pressure term, so T_out = 298.2467 K
   (the run: 298.246691 K).  Against the density MEASURED on the dried IUPAC
   sample, 1372.1 kg/m3 (Widegren & Magee 2007, Table 2), the volume differs
   by 0.012 %, inside the 0.1 % uncertainty of the law: the case's `anchor`
   row in `expected`.
2. **Heater.** Q / F = 36 000 J/mol at 4 bar from 298.2467 K: solving
   h(T_out) - h(T_in) = 36 000 J/mol by bisection gives 353.7604 K (the run:
   353.760370 K).  The heater closes against the calorimetric Cp.
3. **Flash.** K = 0, so V/F = 0 at any temperature and pressure: the
   regenerator returns the whole liquid (`lean` 2 kmol/h, `vapour` 0).  Its
   duty is F [h(350 K, 5 kPa) - h(353.760 K, 4 bar)] = -1.4436 kW (the run:
   -1.44357 kW), the same number in the unit, the energy report and the
   cooling-water allocation.

## The energy balance, on an assumed datum

The record has no measured formation enthalpy, so it declares
`assumedEnthalpyDatum pureLiquid;`: h = 0 for the pure liquid at 298.15 K,
`origin assumed`.  That constant cancels from every balance because the
component is conserved in every unit, which the flowsheet checks after each
one; the run and `reports/balances/energyBalance_byUnit.csv` say so.  The
plant balance closes (`globalEnergyBoundary`: residual below 1e-7 kW on
21.5 kW exchanged).  Gate `check_assumed_enthalpy_datum` repeats this case with the
constant at -400 and +1000 kJ/mol and finds every row unchanged, and shows a
reactor that consumes the liquid refused by name.  Its entropy and exergy rows are refused: no
entropy of formation is assumed.

## Sources

* Chirico, R.D.; Diky, V.; Magee, J.W.; Frenkel, M.; Marsh, K.N.  Pure Appl.
  Chem. 81 (2009) 791-828, doi:10.1351/PAC-REP-08-09-22 (IUPAC Technical
  Report, Part 2: critical evaluation and recommended values).
* Widegren, J.A.; Magee, J.W.  J. Chem. Eng. Data 52 (2007) 2331-2338,
  doi:10.1021/je700329a.
