# usgsPitzer01_halite_bitterns -- halite in magnesium-calcium chloride bitterns, 0 to 100 C

**What it is.**  How much rock salt a concentrated chloride brine still dissolves, and how that
changes from the freezing point to the boiling point: the question behind evaporation ponds, salt
caverns, brine disposal and a crystalliser's mother liquor.  Two bitterns measured by the U.S.
Geological Survey (Clynne & Potter 1984, Open-File Report 84-217, an open report):

* **NBT-6**: NaCl 5, KCl 5, MgCl2 10, CaCl2 10 g per 100 g; at halite saturation the ionic strength
  is about 11 mol/kg;
* **WIPP-A**: NaCl 8.43, KCl 4.75, MgCl2 11.37, CaCl2 0.14, Na2SO4 0.43 g per 100 g; about 8.5 mol/kg.

The model is the Pitzer set `UsgsPitzer2025`, the USGS Pitzer database with its temperature
functions (Appelo 2015), selected as one closed set: its pairs, theta and psi terms, its
Debye-Hueckel slope and its own halite constant (Theory Guide `sec:pitzer-usgs-set`).  Tier: witness.

**How.**  Each operation (`speciate`) holds 1 kg of the starting bittern's water with the bittern's
salts and 2.5 mol of NaCl more than can dissolve; halite comes to equilibrium (`equilibrate`), and
the sodium left in solution is the solubility.

## The numbers

Measured: Table 2 of the report, "Experimental", S = g of NaCl dissolved beyond the bittern's own per
100 g of saturated solution.  m_Na is total sodium per kg of water, calculated from S and Table 1
(`constant/experiments/`).

| bittern | T, C | measured S | model S | measured m_Na, mol/kg | model m_Na | dev. |
|---|---|---|---|---|---|---|
| NBT-6 | 25.66 | 0.78 | 1.32 | 1.414 | 1.550 | +9.6 % |
| NBT-6 | 38.42 | 1.25 | 1.69 | 1.532 | 1.642 | +7.2 % |
| NBT-6 | 52.31 | 1.70 | 2.15 | 1.645 | 1.760 | +7.0 % |
| NBT-6 | 70.85 | 2.43 | 2.83 | 1.831 | 1.935 | +5.7 % |
| NBT-6 | 88.62 | 3.28 | 3.54 | 2.051 | 2.118 | +3.3 % |
| NBT-6 | 99.36 | 3.98 | 3.98 | 2.235 | 2.235 | -0.0 % |
| WIPP-A | 0.37 | 2.80 | 3.60 | 2.665 | 2.861 | +7.4 % |
| WIPP-A | 21.07 | 3.50 | 3.92 | 2.836 | 2.940 | +3.7 % |
| WIPP-A | 47.71 | 4.47 | 4.76 | 3.076 | 3.148 | +2.3 % |
| WIPP-A | 74.26 | 5.50 | 5.75 | 3.337 | 3.401 | +1.9 % |
| WIPP-A | 98.86 | 6.45 | 6.71 | 3.583 | 3.652 | +1.9 % |

Mean deviation in m_Na 4.5 %, worst +9.6 %.  The measurement's own error is 0.1 to 0.2 %.

**What to read in it.**

* The slope is right: the model gives the rise of solubility with temperature in both brines
  (NBT-6, 0.78 to 3.98 g measured, 1.32 to 3.98 computed).  The error is at the cold end.
* The error grows where the brine is richest in CaCl2 and MgCl2 and coldest: +9.6 % in NBT-6 at
  26 C, I = 11 mol/kg, against +1.9 % in WIPP-A near 100 C.  In NBT-6 a third of the chloride is
  calcium's, and the mixing terms that act there carry little temperature in the file: theta
  Ca-Mg and Mg-Na and psi Ca-Mg-Cl none, psi Na-Mg-Cl and Na-Ca-Cl one coefficient each
  (`theta/`, `psi/`).
* The deviation in S, the salt added, looks larger (up to +70 % at 26 C in NBT-6) because S is a
  small difference between two large numbers; m_Na is the quantity a mass balance uses.
* WIPP-A at 0.37 C: the model has sylvite just at saturation as well (SI +0.003 in the run); the
  report saw only halite.  Near 0 C this bittern sits close to the halite-sylvite boundary.

**An independent comparison.**  Appelo (2015), the file's ref. 3, names in its Table 2 the data
each fitted row rests on: halite on Pabalan & Pitzer (1987) and Clarke & Glew (1985), psi Na-Mg-Cl
and Na-K-Cl on halite-bischofite and halite-sylvite solubilities compiled by Linke & Seidell (1958).
Clynne & Potter (1984) is not among them, so these eleven points did not shape the set.  The
model's own solubility is pinned to 1e-4 (`n_halite`); the measured values are anchors with a 12 %
tolerance (`expected`).

## Where the set stops

Read in `data/standards/parameters/Pitzer/UsgsPitzer2025/set.dat` and in
`tutorials/props/electrolyte/usgsPitzer02_gypsum_nacl_T/README.md`: up to 200 C at 1 atm (the
engine has no pressure); the ions H, Li, Na, K, Mg, Ca, Sr, Ba, Cl, Br, SO4, OH, HSO4 only (no
carbonate, borate, silica, iron); single-ion activities and pH on another convention than the
file's program.

## Sources

* Clynne, M.A.; Potter, R.W., II (1984). NaCl solubility in NBT-6 and WIPP-A, 0-100 degrees C.
  U.S. Geological Survey Open-File Report 84-217, 8 p.  https://pubs.usgs.gov/of/1984/0217/report.pdf
* Appelo, C.A.J. (2015). Principles, caveats and improvements in databases for calculating
  hydrogeochemical reactions in saline waters from 0 to 200 C and 1 to 1000 atm.  Appl. Geochem.
  55, 62-71, doi:10.1016/j.apgeochem.2014.11.007 (ref. 3 of the set's file).
* The set: USGS `pitzer.dat`, PHREEQC 3.8.6 (2025), under the USGS User Rights Notice (`NOTICE`).
