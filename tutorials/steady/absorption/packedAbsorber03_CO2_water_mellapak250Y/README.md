# packedAbsorber03_CO2_water_mellapak250Y -- CO2 washed out of N2 on a structured packing, with the aqueous laws

The tower of packedAbsorber01 (36 kmol/h of 10 mol % CO2 in N2 at 298.15 K and 30 bar, 2160 kmol/h
of water at the top) on a 1.0 m diameter, 4 m bed of **Mellapak 250Y**, with the effective area of
Tsai et al. (2011) (`effectiveArea Tsai;`) and the film coefficients of Wang (2015)
(`filmCoefficients Wang;`).  Hydraulics (pressure drop, holdup, flooding) are Rocha-Bravo-Fair's;
the bed is solved in space (two films, box scheme, 40 cells), isothermal.

## Key results (run 2026-12-15)

| quantity | Tsai area + Wang films (this case) | default Rocha-Bravo-Fair laws (same case, one run) |
|---|---|---|
| CO2 in the gas, in -> out (mole fraction) | 0.1000 -> 7.068e-3 | 0.1000 -> 1.454e-2 |
| CO2 recovery | 93.59 % | 86.72 % |
| N_OG / H_OG | 7.873 / 0.508 m | 4.553 / 0.878 m |
| gas pressure drop | 1.1 Pa | 1.2 Pa |
| element closure (CO2) | 0 | 0 |

The contrast run is this case with the two law lines deleted (the record's sheet-metal F_SE 0.350
then sets the area).  It is a hand run, not a shipped case; the unit's other numbers are the same
function of the same state.  N_OG x H_OG = 4 m in both.

## What the numbers say, and what they do not

* On measured WATER data the two sets of laws are not equal.  Against Wang (2015, Appendix D, CO2
  into NaOH and the water tables of Mellapak 250Y): Rocha-Bravo-Fair's k_L is about 2.6 times the
  measured value and its effective area is about 75 % off; Tsai's area is within 6-7 % and Wang's
  films are 2-19 % off IN-SAMPLE (her own data).  On the independent Valenz et al. (2011) k_L a for
  Mellapak 250Y, Tsai x Wang has an AAD of 25 %: -55 % at 2.5 m3/(m2 h) rising to +3 % at
  100 m3/(m2 h).  (Props cases `packingAnchor01`, `packingAnchor02`, `packingAnchor03`; Theory Guide
  `sec:packing-tsai`, `sec:packing-wang`, `sec:packing-wang-films`.)
* So the Tsai + Wang recovery is the better-founded of the two numbers for water, with that spread
  and no better: the case is NOT a validation of this column.  The Henry constant and the diffusivity
  of CO2 are those of packedAbsorber01.
* Out of the laws' sample here: Tsai's area is fitted to 2.5-75 m3/(m2 h) of liquid (this bed: 49.7)
  and Wang's k_G to gas velocities of 0.6-2.3 m/s; at 30 bar and this gas rate the superficial
  velocity is 0.01 m/s.  CO2 in water is liquid-film controlled, so k_G moves the answer little, but
  the extrapolation is real.
* Gas pressure drop is a Rocha-Bravo-Fair value at a gas load far below its data: read it as "negligible",
  not as 1.1 Pa.
* `filmCoefficients Wang;` also works under `model BilletSchultes;` on the Raschig Super-Ring records #0.3
  and #0.5 (Wang's mixing-point densities of Table 5.3 are in the records); Billet-Schultes' area
  and hydraulics stay.  Other combinations (Tsai under Billet-Schultes, Wang under Delft or Onda, a
  random record without the densities) are refused by name.

## Sources

* Mellapak-250Y record: Tsai et al., AIChE J. 57 (2011) 1173-1184, Table 2 (geometry); Rocha et al.,
  Ind. Eng. Chem. Res. 35 (1996) 1660, Table 1 (void fraction, F_SE).
* Tsai area: Eq. 21 of the same paper.  Wang films: C. Wang, PhD dissertation, UT Austin (2015),
  Eqs 5-16, 5-17.  Valenz et al., Ind. Eng. Chem. Res. 50 (2011) 12134.
* D of CO2 in water: Versteeg and van Swaaij (1988), as packedAbsorber01.  Henry constant: the
  catalogue's pair (Sander 2015).  Surface tension: water's record law.

## What the unit does NOT do

Isothermal; dilute; no reaction in the film; the liquid's properties are the solvent's.  See
packedAbsorber01 and the Theory Guide `sec:packedAbsorber`.
