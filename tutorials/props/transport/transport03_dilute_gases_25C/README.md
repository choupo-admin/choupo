# transport03_dilute_gases_25C -- transport properties of dilute gases beside reference values

Eight gases at 25 C, then helium, argon and their mixture at 300 K and 700 C.
The case separates what a model gives back because it was fitted to it from what
it predicts.

Run: `runCase tutorials/props/transport/transport03_dilute_gases_25C`.

## 1. Viscosity at 25 C, uPa s

| gas | reference value | standard uncertainty | Chapman-Enskog | deviation | Chung | deviation |
|---|---|---|---|---|---|---|
| helium | 19.8253 | 0.0002 | 20.150<!--golden: diag bench mu_ChapmanEnskog_He *1e+06--> | +1.6<!--golden: diag bench mu_ChapmanEnskog_He *5044059.8629025 +-100--> % | 16.153<!--golden: diag bench mu_Chung_He *1e+06--> | -18.5<!--golden: diag bench mu_Chung_He *5044059.8629025 +-100--> % |
| hydrogen | 8.8997 | 0.0030 | 8.849<!--golden: diag bench mu_ChapmanEnskog_H2 *1e+06--> | -0.6<!--golden: diag bench mu_ChapmanEnskog_H2 *11236333.8090048 +-100--> % | 8.053<!--golden: diag bench mu_Chung_H2 *1e+06--> | -9.5<!--golden: diag bench mu_Chung_H2 *11236333.8090048 +-100--> % |
| methane | 11.0631 | 0.0035 | 11.128<!--golden: diag bench mu_ChapmanEnskog_CH4 *1e+06--> | +0.6<!--golden: diag bench mu_ChapmanEnskog_CH4 *9039057.7686182 +-100--> % | 11.029<!--golden: diag bench mu_Chung_CH4 *1e+06--> | -0.3<!--golden: diag bench mu_Chung_CH4 *9039057.7686182 +-100--> % |
| nitrogen | 17.7494 | 0.0048 | 17.618<!--golden: diag bench mu_ChapmanEnskog_N2 *1e+06--> | -0.7<!--golden: diag bench mu_ChapmanEnskog_N2 *5633993.2617441 +-100--> % | 17.759<!--golden: diag bench mu_Chung_N2 *1e+06--> | +0.1<!--golden: diag bench mu_Chung_N2 *5633993.2617441 +-100--> % |
| argon | 22.5666 | 0.0060 | 22.712<!--golden: diag bench mu_ChapmanEnskog_Ar *1e+06--> | +0.6<!--golden: diag bench mu_ChapmanEnskog_Ar *4431327.7144098 +-100--> % | 22.900<!--golden: diag bench mu_Chung_Ar *1e+06--> | +1.5<!--golden: diag bench mu_Chung_Ar *4431327.7144098 +-100--> % |
| neon | 31.7088 | 0.0100 | 31.110<!--golden: diag bench mu_ChapmanEnskog_neon *1e+06--> | -1.9<!--golden: diag bench mu_ChapmanEnskog_neon *3153698.6577859 +-100--> % | 31.787<!--golden: diag bench mu_Chung_neon *1e+06--> | +0.2<!--golden: diag bench mu_Chung_neon *3153698.6577859 +-100--> % |
| krypton | 25.3062 | 0.0080 | 25.099<!--golden: diag bench mu_ChapmanEnskog_krypton *1e+06--> | -0.8<!--golden: diag bench mu_ChapmanEnskog_krypton *3951600.7934814 +-100--> % | 25.860<!--golden: diag bench mu_Chung_krypton *1e+06--> | +2.2<!--golden: diag bench mu_Chung_krypton *3951600.7934814 +-100--> % |
| xenon | 23.0183 | 0.0072 | 22.957<!--golden: diag bench mu_ChapmanEnskog_Xe *1e+06--> | -0.3<!--golden: diag bench mu_ChapmanEnskog_Xe *4344369.4799355 +-100--> % | 23.610<!--golden: diag bench mu_Chung_Xe *1e+06--> | +2.6<!--golden: diag bench mu_Chung_Xe *4344369.4799355 +-100--> % |

**Reference**: Berg and Moldover, *J. Phys. Chem. Ref. Data* 41 (2012) 043104,
doi:10.1063/1.4765368, Table 1, at zero density.  Helium's value is **calculated
from first principles**, not measured; the other seven are measured ratios to
it (235 ratios, 18 instruments, eleven gases).  The uncertainty is one standard
deviation.

**The Chapman-Enskog column is a fit-consistency check, not a prediction.**  The
theory needs a diameter `sigma` and a depth `eps/k` per molecule.  Those used
here are Svehla's (1962, NASA TR R-132, Table I(a); each record in
`constant/components/` cites the page), and they were fitted to *viscosities*
measured before 1962.  The column shows that the old constants still return the
viscosity at 25 C within 2 %.  It does not show that the theory can predict a
viscosity nobody has measured.  For helium, `eps/k` came from quantum mechanics
and `sigma` from a graph of measured viscosities.

**Chung** reads only the critical temperature, the critical pressure and the
acentric factor.  Six gases are within 3 %.  Helium and hydrogen are far too
low: their critical points are those of quantum fluids, and the size and the
attraction deduced from them are wrong.  The run does not announce this.

## 2. What nothing was fitted to

| quantity | reference value | engine | deviation |
|---|---|---|---|
| conductivity of helium, 300 K, mW/(m K) | 156.66 | 157.62<!--golden: diag He_300K thermal_conductivity *1000--> | +0.6<!--golden: diag He_300K thermal_conductivity *638.3250351 +-100--> % |
| conductivity of argon, 300 K, mW/(m K) | 17.83 | 17.81<!--golden: diag Ar_300K thermal_conductivity *1000--> | -0.1<!--golden: diag Ar_300K thermal_conductivity *5608.5249579 +-100--> % |
| viscosity of He + Ar, equimolar, 300 K, uPa s | 23.67 | 23.87<!--golden: diag HeAr_300K viscosity *1e+06--> | +0.8<!--golden: diag HeAr_300K viscosity *4224757.0764681 +-100--> % |
| conductivity of He + Ar, equimolar, 300 K, mW/(m K) | 54.36 | 60.23<!--golden: diag HeAr_300K thermal_conductivity *1000--> | +10.8<!--golden: diag HeAr_300K thermal_conductivity *1839.5879323 +-100--> % |

**Reference**: Kestin, Knierim, Mason, Najafi, Ro and Waldman, *J. Phys. Chem.
Ref. Data* 13 (1984) 229, doi:10.1063/1.555703, Tables 1, 3 and 10.  The tables
are the authors' correlation of measurements, with an estimated accuracy of
0.3 to 0.4 % in viscosity and 0.7 % in conductivity from 50 to 1000 K.

* A monatomic gas carries heat only by the motion of its atoms, so its
  conductivity follows from its viscosity and its molar mass.  This holds.
* The viscosity of the mixture is above that of both pure gases, in the
  reference and by Wilke's rule.  The equimolar mixture is within 1 %; with 75 %
  of helium the same rule is 2 % high (`bin/curate/c1088_kinetic_rows.py`, which
  also runs 25 and 75 % and the temperatures between 300 K and 700 C).
* The conductivity of the mixture does not hold.  The engine takes for it the
  interaction factors of the viscosity (Wassiljewa's form, Mason and Saxena's
  choice), and for a light and a heavy gas the result is about a tenth too high.

## 3. The same constants at 700 C

| quantity, 973.15 K | reference value | engine | deviation |
|---|---|---|---|
| viscosity of helium, uPa s | 45.41 | 43.41<!--golden: diag He_973K viscosity *1e+06--> | -4.4<!--golden: diag He_973K viscosity *2202158.1149527 +-100--> % |
| viscosity of argon, uPa s | 54.65 | 51.18<!--golden: diag Ar_973K viscosity *1e+06--> | -6.3<!--golden: diag Ar_973K viscosity *1829826.1665142 +-100--> % |
| conductivity of helium, mW/(m K) | 354.70 | 338.18<!--golden: diag He_973K thermal_conductivity *1000--> | -4.7<!--golden: diag He_973K thermal_conductivity *281.9283902 +-100--> % |
| conductivity of argon, mW/(m K) | 42.80 | 39.95<!--golden: diag Ar_973K thermal_conductivity *1000--> | -6.7<!--golden: diag Ar_973K thermal_conductivity *2336.4485981 +-100--> % |

The fitted constants agree near room temperature and leave the reference as the
gas heats: the engine's viscosity rises too slowly.  The conductivity follows
the viscosity and is low by about as much.

## How the reference values are held

The engine reads none of them: the bench has no place for a reference value.
They are in `constant/experiments/`, and eleven of them are `anchor` rows at the
end of `expected`, with a band of 2 %: the eight viscosities of section 1 (fit
consistency) and the first three rows of section 2.  The last row of section 2
and section 3 have no anchor, because they do not hold.

## Limits

* The dilute-gas laws have no pressure in them.  At 25 C and 1 bar the density
  term of the reference table is below 0.15 % for every gas.
* The bench also prints the conductivity of the eight gases by two Eucken forms
  and an equimolar mixture of all of them.  For the polyatomic gases and for
  that mixture no reference value is in the case.

Theory Guide `eq:chapman-enskog`.  Sister case, the same models beside each
other only: `transport02_chapman_enskog`.
