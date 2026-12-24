# euniquac05_halite_gypsum_leal2025 -- halite and gypsum in water on the set Leal2025, against measured solubilities

**What it is.**  The solubility of two salts from 0 to 100 C with an electrolyte model whose activity
coefficients AND solubility constants come from one source: the extended UNIQUAC set
`extendedUNIQUAC/Leal2025` (Leal et al., Applied Geochemistry 180 (2025) 106274).  A solubility
constant is valid only with the activity coefficients it was derived with (Theory Guide
`sec:set-solids`); under this set no solid's constant is read from the catalogue.  Nothing is
fitted.  Tier: witness.

**How.**  Each operation (`speciate`) puts more salt in 1 kg of water than dissolves, lets the solid
come to equilibrium (`equilibrate`), and what stays dissolved is the solubility.  ln K(T) is formed
from the Gibbs energy, enthalpy and heat capacity Cp = a + b T + c/(T - 200) of the ions, of water
and of the solid (`data/standards/parameters/ExtendedUNIQUAC/Leal2025/solids.dat`).

## Sources

| what | source | where |
|---|---|---|
| set Leal2025 | Leal et al., Appl. Geochem. 180 (2025) 106274, CC BY 4.0 | Tables 1-3, pp. 19-22 |
| halite | Farelo, von Brachel & Offermann, Can. J. Chem. Eng. 71 (1993) 141-146, visual polythermal method, stated +- 0.13 K and +- 0.6 g/kg | Table 1, p. 142 |
| gypsum | CRC Handbook of Chemistry and Physics, 82nd ed. (2001), a compilation; its references are Marshall & Slusher (1966) and Knacke & Gans (1977), not read here | p. 8-104, row CaSO4 |

## Against the measurements

Halite, 19 points: mean deviation 0.27 % (0.017 mol/kg), worst +0.52 % (0.034 mol/kg) at 362.1 K.
The model is above every point and drifts up with temperature.  2.0 g/kg at the hot end is three
times the uncertainty the paper states: a real, small error of the model, not scatter.

| T / K | measured, mol/kg | model, mol/kg | deviation |
|---|---|---|---|
| 293.1 | 6.134 | 6.136 | +0.02 % |
| 297.6 | 6.136 | 6.153 | +0.28 % |
| 302.0 | 6.161 | 6.172 | +0.19 % |
| 304.3 | 6.178 | 6.183 | +0.09 % |
| 307.8 | 6.189 | 6.201 | +0.19 % |
| 311.5 | 6.207 | 6.221 | +0.22 % |
| 313.9 | 6.217 | 6.234 | +0.28 % |
| 318.1 | 6.246 | 6.260 | +0.22 % |
| 321.5 | 6.264 | 6.281 | +0.27 % |
| 323.4 | 6.280 | 6.293 | +0.21 % |
| 327.8 | 6.309 | 6.323 | +0.23 % |
| 333.7 | 6.357 | 6.366 | +0.14 % |
| 338.1 | 6.380 | 6.400 | +0.31 % |
| 339.2 | 6.387 | 6.408 | +0.34 % |
| 344.4 | 6.423 | 6.450 | +0.42 % |
| 349.9 | 6.471 | 6.497 | +0.40 % |
| 353.3 | 6.499 | 6.526 | +0.42 % |
| 358.0 | 6.539 | 6.568 | +0.45 % |
| 362.1 | 6.572 | 6.606 | +0.52 % |

Gypsum, 12 points: mean deviation 1.6 % (2.3e-4 mol/kg), worst -4.4 % at 100 C.  The model has the
measured maximum near 40 C, is up to 2.2 % high from 30 to 70 C, and falls too fast above 80 C.
It is also 2.5 % high at 0 C and 1.9 % low at 10 C.

| T / C | compiled, mol/kg | model, mol/kg | deviation |
|---|---|---|---|
| 0 | 0.01280 | 0.01313 | +2.53 % |
| 10 | 0.01406 | 0.01380 | -1.85 % |
| 20 | 0.01487 | 0.01478 | -0.56 % |
| 25 | 0.01509 | 0.01516 | +0.50 % |
| 30 | 0.01531 | 0.01544 | +0.87 % |
| 40 | 0.01546 | 0.01570 | +1.54 % |
| 50 | 0.01524 | 0.01557 | +2.18 % |
| 60 | 0.01479 | 0.01512 | +2.21 % |
| 70 | 0.01420 | 0.01442 | +1.53 % |
| 80 | 0.01354 | 0.01354 | -0.01 % |
| 90 | 0.01273 | 0.01254 | -1.52 % |
| 100 | 0.01199 | 0.01147 | -4.36 % |

**Gypsum above 40-50 C is the metastable solid.**  Between those two operations the log's SI of
anhydrite turns from negative to positive: anhydrite dissolves less, and given time it is what
remains.  Only gypsum is let out of solution here, because the measurements are of gypsum.

## What the case does NOT show

- Only pure water.  Gypsum in NaCl brine, anhydrite, barite and celestite are served by the set and
  not compared with a measurement here.
- Calcium and magnesium together: the set prints their interaction as a placeholder (its `set.dat`).
- Pressure: the set prints alpha and beta for its solids; they are carried and not applied, and the
  log says so.
- The heat of dissolution.  An extended UNIQUAC package with an admitted solid is refused in a
  flowsheet, because the heat of crystallisation from the set's own numbers is not built.
