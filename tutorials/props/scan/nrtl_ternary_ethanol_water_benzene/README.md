# nrtl_ternary_ethanol_water_benzene

The public extended-NRTL set of ethanol / water / benzene (Theory Guide,
`sec:pairs-benzene-joint`; the model form is `sec:nrtl-ternary`).

* **The set.**  ethanol-water is the catalogue record; the two benzene pairs
  are the named set `ternaryEWB` of `data/standards/parameters/NRTL/benzene-ethanol.dat`
  and `benzene-water.dat`; the six ternary terms are carried by the case
  (`constant/thermoPhysPropDict`).  The three parts are one fit: none is used
  without the others.
* **Where it comes from.**  A least squares outside the engine on the flashed
  layer compositions and on the ethanol distribution
  (`bin/curate/fit_ternary_tielines.py`), fitted to the 12 tie lines at 25 C of
  Bancroft & Hubard, *J. Am. Chem. Soc.* **64** (1942) 347, Table IV; to the
  benzene + water solubility of Jou & Mather (doi:10.1021/je034033g); and to
  the ethanol + benzene bubble temperatures of Wang et al.
  (doi:10.1016/j.fluid.2015.09.030).  The 13 tie lines and the plait point of
  Varteressian & Fenske, *Ind. Eng. Chem.* **28** (1936) 928, Table I, were not
  fitted and judge it.
* **What the engine found** (`data/curation/pairs/ethanol-water-benzene`,
  `curation/engine_verify.py`, 2026-11-30): bubble temperature AAD 0.33 K, max
  0.57 K; ethanol distribution (organic over aqueous) within -24 to +7 % on
  the fitted lines and 0 to +30.0 % on the lines not fitted (band 30 %; the
  most dilute line of Varteressian & Fenske sits at +29.99 %, and the two
  articles differ from each other by 20-25 % there); no third liquid and no
  two-liquid island on a grid of 1/40 at nine temperatures from 298.15 to
  345 K.
* **What this case pins.**  The bubble curve of ethanol + benzene at
  101.33 kPa, five tie-line flashes (`b01`, `b06`, `b12` fitted; `v01`, `v09`
  not fitted) and the two-liquid maps at 298.15 K and 335 K.
* **Limits.**  Tie lines were fitted and judged at 25 C only: the width of the
  two-liquid region at a decanter temperature (the map at 335 K) is the
  model's extrapolation, held by no measurement.  The engine's liquid-liquid
  flash returns one liquid for feeds whose layers would differ by less than
  about 0.2 in mole fraction, so the plait point itself is not resolved by a
  flash; the shortest tie line the engine finds has its midpoint at
  0.396 / 0.295 / 0.309 (ethanol / water / benzene) against the measured plait
  point 0.393 / 0.285 / 0.322.  On the ethanol + benzene binary alone the set
  `binary` of the pair record is better (AAD 0.14 K).
