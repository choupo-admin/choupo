# henry_mixed02_h2_aniline_nitrobenzene -- H2 in a mixed solvent, against Srebniak Fig. 9

Hydrogen is a mixed-solvent Henry solute over aniline + nitrobenzene
(313.15 K, infinite dilution).  The solvent pair has no activity record in
the catalogue, so it is authorised ideal BY NAME (`idealBinaryPair`):
g^E = 0 and the rule reduces to the log-linear mean
`ln H_mix = x'_AN ln H_AN + x'_NB ln H_NB`.  Theory Guide `sec:henry-mixed`.

## Numbers (313.15 K)

| x'_aniline | H_mix, model (MPa) | Srebniak Fig. 9 (MPa) | model vs figure |
|---|---|---|---|
| 0 (nitrobenzene) | 897.07 | -- | record |
| 0.2713 (25 vol %) | 947.09 | 866.94 | +9.2 % |
| 0.5276 (50 vol %) | 996.92 | 877.19 | +13.7 % |
| 0.7701 (75 vol %) | 1046.48 | 847.98 | +23.4 % |
| 1 (aniline) | 1095.72 | -- | record |

The figure values are READ from the plot and converted from volume % by
`bin/curate/convert_srebniak2017_fig9.py`; their reading error is not zero.

## What this comparison can and cannot say

It cannot discriminate mixing rules.  The paper's mixtures lie BELOW both of
its own pure constants (897 and 1096 MPa) and fall as aniline is added, while
its pure-solvent correlations give H_aniline > H_nitrobenzene.  A mean of the
two constants, log-linear or any other, lies between them, so no rule of this
family can follow that curve.  The gap is a property of the figure against the
paper's own pure data, not evidence for or against the rule.

## What is open

* No independent anchor: Radhakrishnan et al. 1983 is not in hand.
* The liquids are not certifiable: the decorator over the activity surface
  has no interval enclosure, and the run says so.
* The pair aniline-nitrobenzene is ideal by declaration, not by measurement.

Companion: `tutorials/steady/flash/vlle12_h2_aniline_water_separator` uses the
same rule inside a three-phase drum.
