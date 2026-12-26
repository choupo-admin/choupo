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
| (props) | liquid viscosity | `liquidViscosity` table, 258-373 K | Widegren & Magee 2007, Table 1 |

## Check it by hand

With F = 2 kmol/h = 0.5556 mol/s and M = 447.411 g/mol:

1. **Pump.** rho(298.15 K) = 1640.95 - 0.9012 x 298.15 = 1372.26 kg/m3, so
   v = 0.447411 / 1372.26 = 3.26039e-4 m3/mol (the run: `v_molar_liq`
   3.26039e-4).  W_shaft = F v dP / eta = 0.5556 x 3.26039e-4 x 3e5 / 0.7 =
   77.63 W (the run: 77.6284 W).  Against the density MEASURED on the dried
   IUPAC sample, 1372.1 kg/m3 (Widegren & Magee 2007, Table 2), the volume
   differs by 0.012 %, inside the 0.1 % uncertainty of the law: this is the
   case's `anchor` row in `expected`.
2. **Heater.** Q / F = 20 kW / 0.5556 mol/s = 36 000 J/mol must equal the
   integral of eq. 1 from the pump's outlet, 298.2164 K, to T_out.  Solving
   that integral by bisection gives T_out = 353.7291 K (the run: 353.729147
   K); the mean Cp over the step is 648.5 J/(mol K).  The heater closes
   against the calorimetric Cp to the solver's tolerance.
3. **Flash.** K = 0, so V/F = 0 at any temperature and pressure: the
   regenerator returns the whole liquid (`lean` 2 kmol/h, `vapour` 0).  Its
   duty is the liquid cooled from 353.729 to 350 K:
   F x integral of Cp = -1.3757 kW (the run: -1.37565 kW).

## What this case shows that is still missing

**The plant's energy report is REFUSED**, by name: the record has no
formation enthalpy (none was measured for this ionic liquid in the sources
read), and the engine prices every stream on the elements datum.  The heater
and the flash solve on the liquid Cp, announced as the sensible path; the
per-unit rows of `reports/balances/energyBalance_byUnit.csv` are `gap`.  An
**adiabatic** flash of this liquid is refused for the same reason: its
(P, H) search prices states on that datum.  The two ways out are written in
`docs/design/nonvolatile-liquid-records.md`, section 4.

## Sources

* Chirico, R.D.; Diky, V.; Magee, J.W.; Frenkel, M.; Marsh, K.N.  Pure Appl.
  Chem. 81 (2009) 791-828, doi:10.1351/PAC-REP-08-09-22 (IUPAC Technical
  Report, Part 2: critical evaluation and recommended values).
* Widegren, J.A.; Magee, J.W.  J. Chem. Eng. Data 52 (2007) 2331-2338,
  doi:10.1021/je700329a.
