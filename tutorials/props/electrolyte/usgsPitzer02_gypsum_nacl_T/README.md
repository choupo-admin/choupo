# usgsPitzer02_gypsum_nacl_T -- gypsum in NaCl brine at 25, 70 and 95 C

**What it is.**  The scaling question of every evaporator, reverse-osmosis concentrate and produced
water: how much calcium sulfate a sodium chloride brine holds before gypsum deposits, and how that
moves with salt and temperature.  Calcium sulfate is the classic odd one: its solubility rises
with NaCl to a maximum near 3-4 mol/kg and falls again, and it changes little with temperature.
Twelve measured points of Marshall & Slusher (1966), Table I, from pure water to 6 mol/kg.

The model is the Pitzer set `UsgsPitzer2025`, the USGS Pitzer database with its temperature
functions (Appelo 2015), selected as one closed set: its Ca-SO4 and Na-Cl pairs, its mixing terms
(theta Ca-Na, Cl-SO4; psi Ca-Na-Cl, Ca-Cl-SO4, Ca-Na-SO4, Na-Cl-SO4) and its gypsum constant
(Theory Guide `sec:pitzer-usgs-set`).  Tier: witness.

**How.**  Each operation (`speciate`) puts 0.2 mol of CaSO4 in a NaCl solution with 1 kg of water
and lets gypsum alone come to equilibrium (`equilibrate`); the sulfate that stays dissolved is the
solubility.  Above about 40 C gypsum is metastable with respect to anhydrite: the authors measured
gypsum, and the calculation equilibrates gypsum; the run prints SI_anhydrite, positive at 70 and
95 C, as it should be.

## The numbers

| T, C | NaCl, mol/kg | measured CaSO4, mol/kg | model | dev. | SI anhydrite |
|---|---|---|---|---|---|
| 25 | 0 | 0.0151 | 0.0151 | -0.3 % | -0.35 |
| 25 | 1.005 | 0.0457 | 0.0455 | -0.4 % | -0.32 |
| 25 | 2.024 | 0.0540 | 0.0554 | +2.6 % | -0.29 |
| 25 | 4.125 | 0.0560 | 0.0555 | -0.9 % | -0.20 |
| 25 | 6.13 | 0.0489 | 0.0465 | -4.8 % | -0.10 |
| 70 | 0.0441 | 0.0176 | 0.0182 | +3.4 % | +0.14 |
| 70 | 0.3887 | 0.0317 | 0.0321 | +1.2 % | +0.15 |
| 70 | 2.048 | 0.0546 | 0.0541 | -0.9 % | +0.20 |
| 70 | 4.29 | 0.0575 | 0.0564 | -2.0 % | +0.29 |
| 95 | 0 | 0.0123 | 0.0124 | +0.5 % | +0.37 |
| 95 | 0.973 | 0.0427 | 0.0421 | -1.3 % | +0.40 |
| 95 | 2.043 | 0.0538 | 0.0534 | -0.8 % | +0.43 |

Mean absolute deviation 1.6 %, worst -4.8 % (6.13 mol/kg at 25 C, near halite saturation).  The
maximum of solubility near 4 mol/kg and the small change between 25 and 95 C are both reproduced.

**Not independent.**  Appelo (2015), the file's ref. 3, lists Marshall & Slusher (1966) among the
measurements his appendix compares with (Table 3); his Table 2 names other data for the gypsum and
Ca-SO4 rows (Block & Waters 1968, Blount & Dickson 1969, Freyer & Voigt 2004).  The author of the
fit has seen these points.  For points the set has not seen, see `usgsPitzer01_halite_bitterns`.
The measured values are anchors with a 6 % tolerance; the model's own solubility is pinned to 1e-4
(`n_gypsum`, `expected`).

## Where the set stops

Measured here and in `usgsPitzer01_halite_bitterns`, and read in the records:

* **Ionic strength.**  To about 6 mol/kg (NaCl-CaSO4, this case) the set stays within 5 %.  In the
  Ca-Mg chloride bittern NBT-6 at I = 11 mol/kg it is 10 % high at 26 C, 3 % at 89 C.  The file
  states no ionic-strength limit; take I = 6 as tested for sulfates in NaCl and I = 11 as the
  point where chloride bitterns are off by up to 10 % near 25 C.
* **Temperature.**  The file is distributed for 0 to 200 C (ref. 3).  But only 23 of its 33 pairs,
  2 of its 16 theta (Ca-K, Ca-Na) and 7 of its 41 psi carry a temperature function; the others are
  25 C values the program holds constant.  Each such record says so (`validity` 298.15 K); the run
  announces a pair used away from 25 C (`[pair-span]`), but not a theta or psi term.  Nine solids are 25 C constants only (bloedite,
  kainite, labile salt, leonhardite, leonite, misenite, pentahydrite, polyhalite, schoenite; the
  file's program holds them constant too); glaserite, syngenite and brucite have a single enthalpy.
* **Pressure.**  The engine prices 1 atm.  Above 100 C the file's program puts the solution at the
  vapour pressure and corrects each log K by its molar volumes; that term is not applied here.
* **Ions missing.**  Only H, Li, Na, K, Mg, Ca, Sr, Ba, Cl, Br, SO4, OH, HSO4.  Carbonate and
  bicarbonate, borate, silica, iron, manganese, MgOH+ and dissolved gases are in the file but NOT in
  the set, because a Pitzer set cannot yet own its own speciation constants and the tree's are not
  the file's (log K of HCO3- formation 10.329 against the file's 10.3393).  A case with any other
  ion is refused by name (the set is closed).
* **Single ions.**  The file's program puts single-ion activities on the MacInnes scale; the engine
  does not.  Salts, solubility products and water activity are the same on both; a single-ion
  gamma and the pH are not.

## Sources

* Marshall, W.L.; Slusher, R. (1966). Thermodynamics of calcium sulfate dihydrate in aqueous sodium
  chloride solutions, 0-110 C.  J. Phys. Chem. 70, 4015-4027, doi:10.1021/j100884a044.
* Appelo, C.A.J. (2015). Principles, caveats and improvements in databases for calculating
  hydrogeochemical reactions in saline waters from 0 to 200 C and 1 to 1000 atm.  Appl. Geochem.
  55, 62-71, doi:10.1016/j.apgeochem.2014.11.007 (ref. 3 of the set's file).
* The set: USGS `pitzer.dat`, PHREEQC 3.8.6 (2025), under the USGS User Rights Notice (`NOTICE`).
