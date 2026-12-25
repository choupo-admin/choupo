# euniquac07_gypsum_brines_choupo2026 -- gypsum and anhydrite in chloride brines, published set against refitted set

**What it is.**  The same 15 measured solubilities on two extended UNIQUAC sets: `Leal2025`, as
published, and `Choupo2026`, the same set with seven of its calcium and magnesium pairs refitted by
the Choupo project to published solubilities, activities and heats.  Tier: witness.

**How.**  Each operation (`speciate`) puts 0.2 mol of CaSO4 in a brine with 1 kg of water, lets one
solid come to equilibrium (`equilibrate`), and the sulfate that stays dissolved is the solubility.
Both sets use the solubility constants of Leal et al. (Theory Guide `sec:set-solids`).

## What changes

| | Leal2025, mean | Choupo2026, mean |
|---|---|---|
| Gypsum in NaCl, 25 C | 38 % | 15 % |
| Anhydrite in NaCl, 100 C | 235 % | 18 % |
| Gypsum in CaCl2, 25 C | 18 % | 15 % |
| Gypsum in MgCl2, 25 C | 29 % | 34 % |

On the published numbers gypsum and, above all, anhydrite are far too soluble in NaCl.  The refit
brings them down to the size of the error of gypsum in the other brines.  In MgCl2, which was in no
fit, it is slightly worse.

**Agreement is not validation here.**  Three of the four groups took part in the refit.  The test on
sources the fit did not see is in the header of
`data/standards/parameters/ExtendedUNIQUAC/Choupo2026/set.dat`, with its worst results.

## Point by point

**Gypsum in NaCl, 25 C (Marshall & Slusher 1966; in the refit)**

| brine, mol/kg | measured, mol/kg | Leal2025 | dev. | Choupo2026 | dev. |
|---|---|---|---|---|---|
| 0.548 | 0.0372 | 0.0468 | +26 % | 0.0433 | +16 % |
| 1.005 | 0.0457 | 0.0618 | +35 % | 0.0537 | +17 % |
| 2.024 | 0.0540 | 0.0783 | +45 % | 0.0604 | +12 % |
| 4.125 | 0.0560 | 0.0791 | +41 % | 0.0504 | -10 % |
| 6.13 | 0.0489 | 0.0698 | +43 % | 0.0388 | -21 % |

**Anhydrite in NaCl, 100 C (Freyer & Voigt 2004; in the refit)**

| brine, mol/kg | measured, mol/kg | Leal2025 | dev. | Choupo2026 | dev. |
|---|---|---|---|---|---|
| 1.7831 | 0.0249 | 0.0609 | +144 % | 0.0350 | +40 % |
| 2.9849 | 0.0283 | 0.0816 | +189 % | 0.0351 | +24 % |
| 5.0527 | 0.0270 | 0.0991 | +268 % | 0.0284 | +5 % |
| 6.7269 | 0.0239 | 0.1052 | +340 % | 0.0231 | -3 % |

**Gypsum in CaCl2, 25 C (Sun et al. 2015; in the refit)**

| brine, mol/kg | measured, mol/kg | Leal2025 | dev. | Choupo2026 | dev. |
|---|---|---|---|---|---|
| 0.101 | 0.0088 | 0.0083 | -5 % | 0.0088 | +0 % |
| 0.507 | 0.0074 | 0.0075 | +1 % | 0.0095 | +29 % |
| 2.113 | 0.0033 | 0.0018 | -46 % | 0.0038 | +15 % |

**Gypsum in MgCl2, 25 C (Sun et al. 2015; NOT in the refit)**

| brine, mol/kg | measured, mol/kg | Leal2025 | dev. | Choupo2026 | dev. |
|---|---|---|---|---|---|
| 0.251 | 0.0351 | 0.0514 | +47 % | 0.0536 | +53 % |
| 1.018 | 0.0668 | 0.0750 | +12 % | 0.0797 | +19 % |
| 3.311 | 0.0571 | 0.0402 | -30 % | 0.0403 | -29 % |

## Sources

| what | source | file |
|---|---|---|
| set Leal2025 | Leal et al., Appl. Geochem. 180 (2025) 106274, CC BY 4.0 | catalogue |
| set Choupo2026 | the same, seven pairs refitted; sources in its `set.dat` | catalogue |
| gypsum in NaCl | Marshall & Slusher, J. Phys. Chem. 70 (1966) 4015 | `gypsum-NaCl-Marshall1966.dat` |
| anhydrite in NaCl | Freyer & Voigt, Geochim. Cosmochim. Acta 68 (2004) 307 | `anhydrite-NaCl-Freyer2004.dat` |
| gypsum in CaCl2, MgCl2 | Sun, Wang & Yu, J. Chem. Eng. Data 60 (2015) 2559, from the NIST ThermoML Archive | `gypsum-CaCl2-Sun2015.dat`, `gypsum-MgCl2-Sun2015.dat` |

## Heat

`ionActivity` prints the relative molar enthalpy of CaCl2 and MgCl2 at 25 C on both sets
(`heat_*.csv`): the heats of dilution were in the refit too.  The errors are in the header of the set.

## What the case does NOT show

- A design tool for scaling.  Single points are off by more than 50 %; for gypsum or anhydrite in a
  chloride brine the Pitzer model is the accurate choice.
- Calcium and magnesium together: the pair is a placeholder in both sets, and the log says so.  The
  MgCl2 rows contain both ions, so they test the sets with that placeholder in.
- Hot brines.  Above 110 C Choupo2026 is wrong for CaCl2 and MgCl2 (its `set.dat` gives the numbers);
  use Leal2025 there.
- Which solid is stable.  Each operation lets out only the solid that was measured.
