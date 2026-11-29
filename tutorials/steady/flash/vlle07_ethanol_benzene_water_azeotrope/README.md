# vlle07_ethanol_benzene_water_azeotrope -- three phases of ethanol + benzene + water

**The heteroazeotrope here is a PREDICTION from LLE-fitted pairs.**  The three catalogue pairs were fitted
independently (ethanol-water and benzene-ethanol to bubble temperatures, benzene-water to tie lines, because
the archive cache holds no benzene-water VLLE or bubble series).  The model's three-phase point
(339.6 K at 1.01325 bar for this feed) and its vapour (0.249 water / 0.143 ethanol / 0.608 benzene) stand
UNCOMPARED until a primary measurement is read; no remembered number is cited.

```bash
runCase tutorials/steady/flash/vlle07_ethanol_benzene_water_azeotrope
```

Scanning the same feed: two liquids and no vapour up to 339.0 K, three phases at 339.6 K, vapour plus one
liquid at 340.2 K.  At 339.6 K: water-rich liquid 0.922 / 0.072 / 0.006, benzene-rich liquid 0.030 / 0.060 / 0.909
(water / ethanol / benzene, mole fractions).
