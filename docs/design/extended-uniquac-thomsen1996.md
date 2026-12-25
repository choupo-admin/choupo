# Extended UNIQUAC, Thomsen 1996 set -- design note (slices X1, X2)

State 2026-12-23, branch `build/extended-uniquac`.  Theory Guide `sec:extended-uniquac`
(and its paragraph `sec:extended-uniquac-package`).

## What is implemented

* **X1.**  `src/thermo/electrolyte/ExtendedUNIQUAC.{H,cpp}`: one excess Gibbs function
  (Thomsen, Rasmussen & Gani, Chem. Eng. Sci. 51 (1996) 3675, Appendix A1-A8; Thomsen,
  Pure Appl. Chem. 77 (2005) 531, eqs. 1-18) served as a per-ion `AqueousActivity` under the
  set-bound key `extendedUNIQUAC/Thomsen1996`; analytic d ln gamma/dT; self-test.  Records:
  `data/standards/parameters/ExtendedUNIQUAC/Thomsen1996/{set,species,interactions}.dat`.
  The `ionActivity` op prints gamma_pm, phi, a_w, L_phi.
* **X2.**
  * The case's reactive electrolyte package accepts
    `activityModel { ionic extendedUNIQUAC; set Thomsen1996; }`
    (`ThermoPackageBuilder.cpp`, reactive shape).  The set is a parameter family of a per-ion
    model on the molal TREE network (the Pitzer-set shape), not a set-owned network on true
    water (eNRTL's): the builder hands the solver the registered key and no set.  A molecular
    backbone, a second liquid or admitted solids are refused by name on this model.
  * `set.dat` declares `complexes ( );` -- the set's species are water and free ions; the
    solver's existing C697 rule (`AqueousActivity::pairComplexes`) then leaves off every curated
    complex of two set ions (HCl(aq), HSO4-, NaSO4-, KSO4-, Na2SO4(aq)), which the model would
    otherwise refuse by name.
  * THE RULE (`AqueousActivity::heatOfMixing`, generic, default "not supplied"): the heat of
    mixing L = -R T^2 sum_j n_j d ln gamma_j/dT (water and every solved species, per kg of
    water) is added to the liquid enthalpy when the activity model supplies the temperature
    derivative of its own excess Gibbs energy for every interaction.  `ExtendedUNIQUAC`
    supplies it (every u_kl has its ut_kl, A(T) its slope; a species or pair the set lacks is
    refused before any number).  `ReactiveVLE::aqueousHeat` puts it in `excess` at the SAME
    solved state as the reaction heat (one solve), so `ThermoPackage::reactionEnthalpy` and
    therefore `H_liquid_formation` carry it; the run log prints
    `[reaction heats] the heat of mixing IS in the liquid enthalpy ...` (once, with L of the
    first liquid) and the package report line `the activity coefficients' own enthalpy IS
    included ...`.  Other models: unchanged line `... is NOT included (valid at low molality)`.
  * The entropy door (`AqueousCaloric`) prices S = (H - G)/T on the same gammas; its source
    line says L is in H, and `omittedL` becomes the residual of the two.
  * The `ionActivity` op: `validation { bands ( 1 6 ); }` splits the L_phi comparison
    (diagnostics `Lphi_AAD_band<k>_Jmol`) and prints each row.

## Conventions

Molal currency gamma_i = gamma*_i x_w (2005 eq. 4); a_w = x_w gamma_w returned as
phi = -ln a_w / (M_w sum m) with M_w = 18.015e-3 kg/mol, the solver's own (so the solver's a_w IS
the model's); the model's own Debye-Hueckel A(T) (A8), b = 1.5.  L is per kg of APPARENT water
on the tree network (waterRatio = 1).  The energy column `aqueousReactions_kW` reads
reaction heat + L, as it reads reaction heat + H^ex on an eNRTL set.

## Measured numbers

### Acceptance test: NaOH heat of dilution from the ions alone (euniquac02)

L_phi at 25 C, water + Na+ + OH-, against Parker NSRDS-NBS 2 (1965) Table XIV A, all 67 printed
rows (0.000111-22.2 mol/kg).  AAD [J/mol]:

| band | rows | extended UNIQUAC (ions, nothing fitted) | Pitzer NaOH case `enthalpy_naoh_water` (L_phi_fit) |
|---|---|---|---|
| m <= 1 | 28 | 66.5 | 15.9 |
| 1 < m <= 6 | 18 | 64.7 | 23.6 |
| m > 6 | 21 | 3256 | 4101 |
| all | 67 | 1066 | 1298 |

The Pitzer column: the case's own `pitzerActivity` op evaluated at the 67 molalities (one op
per molality, scratch copy of the case, baseline binary); its Na-OH dbeta/dT were fitted to this
table between 0.1 and 6 mol/kg.

Selected rows (measured / extended UNIQUAC, J/mol): 0.000111: 20.9 / 19.6; 0.2: 489.5 / 380.0;
1: 326.4 / 180.9; 3: -92.0 / -32.6; 4: 0.0 / 73.9; 6: 673.6 / 535.7; 6.94: 1209 / 827 (-32 %);
9: 2812 / 1566; 13.9: 8180 / 3575; 22.2: 17824 / 7150 (-60 %).  Pitzer at 22.2: 40300 (+126 %).

**Verdict, as it is.**  Within the set's stated OH- window (6 mol/kg) the ions alone draw the
whole shape -- hump, dip below zero near 3 mol/kg, recrossing -- with ~65 J/mol AAD, but low by
~110-150 J/mol at the hump (0.2-1 mol/kg).  **It fails above 6 mol/kg**: from 6.9 mol/kg on the
model under-predicts by a third rising to 60 % at 22 mol/kg.  Nothing was tuned.

### Second witness: NaCl-KCl brine heater (euniquac03)

2 mol/kg NaCl + 1 mol/kg KCl (water 100 kmol/h), 25 C in, Q = 102.6 kW, out 348.14 K; five
species solved (Na, K, Cl, H, OH; pH 7.57 in, 6.87 out); L = -5116 J/kg water at the inlet;
heater energy closure 100.00 %, raw imbalance 0.0000 kW (engine's `energyBalance_byUnit.csv`);
`aqueousReactions_kW` = 5.33 (reaction heat + L change, inlet to outlet).  Same duty on
pitzerHMW: 350.87 K, and H_in higher by 2.56 kW = -L(25 C) x kg_w (5116 x 1801.5/3600 W): the
difference IS the heat of mixing.

### Existing cases unchanged

Baseline binary (HEAD 02b40c6dc3) against the X2 build, every output file and the run log
compared, run id and timing lines masked: identical for
membrane30_ro_ion_basis_pitzer, membrane30_ro_ion_basis_bromley, basis01_two_unit_chain
(davies), flash21_brine_co2_pitzer, flash17_two_liquids_reactive (davies),
packedAbsorber05_CO2_NaOH_reactive, pitzer_vs_davies_ro_concentrate, pitzer_calcite_brine,
evaporite01_major_salts, enthalpy_naoh_water, mea01_austgen1989 (eNRTL set),
euniquac01_nacl_thomsen1996 (12 cases).

## What the published set does not cover

Water and H+, Na+, K+, Cl-, SO4--, NO3-, OH- only; CO3--, HCO3- withheld (no printed
interaction); no Ca++, Mg++, NH4+, HSO4- (thesis extensions not mixed in), no molecular solute;
273.15-383.15 K; stated limits HCl 6, HNO3 2, OH- 6 mol/kg (and NaOH L_phi fails beyond 6, above);
no standard-state Cp (Table 1 a, b, c not read); no pressure dependence; no excess heat capacity
(second T-derivative not written); no solids, second liquid or molecular backbone on the package.

## X3: two more closed sets (Thomsen1999, Garcia2006)

A set is the species, r, q and u0, ut of ONE paper, read together
(`data/standards/parameters/ExtendedUNIQUAC/<set>/{set,species,interactions}.dat`); the model key
names it; nothing is mixed between sets, because the papers re-fit one another's pairs.

| set | source | species | pairs | window served |
|---|---|---|---|---|
| Thomsen1996 | CES 51 (1996) 3675, Tables 1-3 | 8 (water + 7 ions) | 36 | 273.15-383.15 K |
| Thomsen1999 | CES 54 (1999) 1787, Tables 8-10 | 15 | 120 | 273.15-383.15 K (paper 0-110 C); HCl 6, HNO3 2, OH 6 mol/kg |
| Garcia2006 | Geothermics 35 (2006) 239, Tables 2-4 | 13 | 91 | 273.15-383.15 K (paper fits 0-250 C, 1-1000 bar; A law of 1996 only to 383.15 K) |

Thomsen1999: H2O H Na K NH3aq NH4 Cl SO4 HSO4 NO3 OH CO2aq HCO3 CO3 NH2COO; r, q of 6 species from
Table 8 (p. 1796), 9 from the thesis Table 1 (p. 72).  Garcia2006: H2O CO2aq H Na Ca Ba Sr Mg OH Cl
SO4 CO3 HCO3; bold cells marked; r, q rounded to two decimals; Table 5 pressure parameters not carried;
H+-H2O energy 1e4 (not 1e5) as printed.

Measured on the records: all 36 pairs and the 8 common r, q of Thomsen1996 are in Thomsen1999 with
identical numbers; Garcia2006 against Thomsen1999: 45 common pairs, 24 identical, 21 differ.
NaCl 0.1-6 mol/kg, Garcia2006 against Thomsen1999: gamma +-  at most 0.26 %, phi 0.073 %, a_w 0.017 %,
L_phi 6.7 J/mol.  Against Hamer & Wu 1972 (`euniquac04`): NaCl gamma AAD 2.65 % (1996 = 1999), 2.66 %
(Garcia), phi 1.62 / 1.63 %; KCl 1.94 % / 1.46 % (1996 = 1999).

Refused, by name: NH3aq and NH2COO (no engine species record, so no charge; their parameters are kept
as printed); every species outside the set; K, NH4, NO3 in Garcia2006; Ca, Mg, Ba, Sr in Thomsen1999.
CO2aq (charge 0) is served as an unsymmetric solute with no Debye-Hueckel term of its own.  A salt is
not predicted from its ions: r, q per species plus two numbers per pair; a salt with an ion outside a
set needs a measurement to fit its pairs, not a combining rule.

Not anchored: no ammonium or carbonate activity or osmotic table exists in the tutorials, and none for
Ca, Mg, Ba, Sr; the witness covers only NaCl and KCl.

## 2026-12-24: the set Garcia2006 removed

Decided by the maintainer.  X3 above is kept as it was written.

**Why.**  The paper (Garcia, Thomsen & Stenby, Geothermics 35 (2006) 239-284) is under all rights reserved
and its tables were copied whole; Leal2025 is CC BY 4.0 and prints all 91 pairs.  Compared pair by pair:
38 the same number, 37 equal to the printed rounding, 16 not:

| pair | Garcia2006 | Leal2025 |
|---|---|---|
| Mg-CO2aq, u0 | -581.2 | -581.8011 |
| Mg-SO4, ut | 2.2791 | 3.3276 |
| Mg-Ca, u0 and ut | 155.2324 and 5.1921 | 1 and 1 (placeholder) |
| Mg-CO3 and Mg-HCO3, u0 | 100 | 99 |
| the 11 pairs of H+ with other than water and itself, u0 | 1e10 | 1e9 (both switch the pair off) |

No paper gives a reason for the first three.  The r, q differ by rounding, except q of OH-: 8.88 against
8.8171; the 2005 paper of the series prints 8.88171, a digit too many, and the 2006 one rounds it.

**What is lost, measured.**  Osmotic coefficient of MgSO4, mean |deviation| in %:

| measurement | T / C | points, mol/kg | Garcia2006 | Leal2025 | Choupo2026 |
|---|---|---|---|---|---|
| Yang et al. 2016 (10.1021/acs.jced.6b00239) | 100 | 13, 0.24-4.18 | 29.9 | 22.6 | 13.7 |
| Tammann 1885-87, in Int. Critical Tables 3 (1928) 295 | 100 | 5, 1.0-4.3 | 25.6 | 19.3 | 15.8 |
| Snipes et al. 1975 (10.1021/je60066a027) | 80 | 15, 0.1-2.0 | 23.6 | 20.9 | 11.7 |
| Snipes et al. 1975 | 50 | 15, 0.1-2.0 | 13.9 | 13.0 | 10.2 |
| Yang et al. 2016 | 50 | 14, 0.20-4.31 | 6.8 | 7.5 | 11.8 |

Yang and Snipes were used in the Choupo2026 refit; Tammann was not.  Garcia2006 is the worst of the three
wherever the temperature is high, and nowhere clearly better than both others (Yang at 50 C: 0.7 points
from Leal2025).  For MgSO4 above 50 C none of the three is good.

Calcium with magnesium: only Garcia2006 had a fitted pair.  No measured water activity of CaCl2 + MgCl2 at
25 C was found, so its worth is not known.  At 0.5, 1 and 2 mol/kg of each salt the three sets differ by at
most 0.006 in a_w (0.615, 0.618 and 0.612 at 2 mol/kg; Garcia2006, Leal2025, Choupo2026).

**What a case sees.**  `extendedUNIQUAC/Garcia2006` is refused by name (`retiredActivityModelRefusal`),
with Leal2025 and Choupo2026 as the sets to declare.  The case `euniquac04_nacl_kcl_thomsen1999_garcia2006`
is now `euniquac04_nacl_kcl_thomsen1999` and runs Leal2025 on NaCl in its place.
