# packedAbsorber03c_gpdc_near_flood -- the packed bed near its flood point, on the generalised pressure-drop chart

The tower of packedAbsorber03 (1.0 m diameter, 4 m of **Mellapak 250Y**, 2160 kmol/h of water at the top,
30 bar, 298.15 K, Tsai area, Wang films) with two declared changes that belong together: `hydraulics GPDC;`
(pressure drop and flood from the generalised chart, Wang 2015 Eq 6-22, with the Kister-Gill flood drop,
Perry 9th Eq 14-142; holdup, area and films stay Rocha-Bravo-Fair/Tsai/Wang) and a gas load 30 times
packedAbsorber03's (1080 kmol/h of 10 mol % CO2 in N2 instead of 36), which moves the bed from 3e-4 of
flood to 0.83 of flood.  The packing factor of the chart (66 1/m) is the record's: only Mellapak-250Y.dat
carries one.

## Key results (run 2026-12-16)

| quantity | value |
|---|---|
| flow parameter F_LV | 0.231 (inside the chart's 0.005-5; no EXTRAPOLATED line) |
| flood fraction (max over the bed) | 0.825 |
| Kister-Gill flood drop | 801.7 Pa/m |
| gas pressure drop, whole bed | 1151.5 Pa (288 Pa/m) |
| cells above the loading point | 0 of 40 |
| CO2 recovery / N_OG / H_OG | 3.66 % / 0.268 / 14.9 m |
| mass closure / CO2 element closure | 100.000 % / 0 |

For contrast, packedAbsorber03 itself prints a flood fraction of 3e-4 and a pressure drop of 1.1 Pa
(Rocha-Bravo-Fair, a gas load far below its data); its F_LV is far from the chart's centre, which is why this
witness raises the gas load instead of reading the base case's chart value.  At 100 times the base gas
load the bed FLOODS and the run is refused by name (C_P 2.97 against the flood value 1.43, flood drop
801.7 Pa/m); at 30 times it is 0.83 of flood.

## What the numbers say, and what they do not

* The flood fraction is the chart's: the bed floods where the capacity parameter reaches the Kister-Gill
  flood value for the flood drop of 801.7 Pa/m; 0.83 is the largest cell's ratio.
* The recovery is small by construction (L/V = 2 against 60 in packedAbsorber03): the case is a hydraulics
  witness, not a design; do not read its H_OG against packedAbsorber03's (the gas film and the
  Henry-driving force are no longer those of a light gas).
* The chart is a correlation with a stated scatter; the Wang 2015 appendix compares it with measured
  data (the chart floods 5.3 % early and overstates the irrigated drop by 60 % on the data she reports).
* The case does not run packedAbsorber03's Rocha-Bravo-Fair hydraulics at the same load: the one declared
  change is the chart.

## Sources

Mellapak-250Y record: Tsai et al., AIChE J. 57 (2011) 1173, Table 2; Rocha et al., Ind. Eng. Chem. Res.
35 (1996) 1660.  GPDC: C. Wang, PhD dissertation, UT Austin (2015), Eq 6-22; Kister and Gill (1991); Perry 9th
ed. Eq 14-142.  Henry constant and diffusivity of CO2 in water: as packedAbsorber01.
