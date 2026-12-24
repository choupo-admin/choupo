# euniquac06_nacl_evaporator -- an evaporator on a brine written in its ions

**What it is.**  A brine of 1 mol NaCl per kg of water, with Na and Cl as flowsheet components, is
concentrated in a single-effect evaporator heated by saturated steam at 1.35 bar.  The package is the
reactive electrolyte package on the extended UNIQUAC set of Thomsen, Rasmussen & Gani (1996).  The
boiling-point rise comes from the water activity of the package's own speciation:
a_w(liquor, T) Psat(T) = Psat(T - BPE).  Tier: witness.

## What it prints

| quantity | value |
|---|---|
| boiling temperature | 363.07 K<!--golden: kpi evap T_boil--> |
| boiling-point rise | 2.178 K<!--golden: kpi evap BPE--> |
| vessel pressure | 64367 Pa<!--golden: kpi evap P--> |
| evaporated fraction of the feed (molar) | 0.5392<!--golden: kpi evap V_over_F--> |

## How it is checked

An isothermal flash of the same feed at the vessel's temperature and pressure solves the phase split by
another route, the coupled speciation and vapour-liquid Newton.  It gives an evaporated fraction of
0.53903, against 0.53923 here (0.04 %).

The liquor holds 4.53 mol of dissolved ions per kg of water, 2.27 mol/kg of salt.  The ideal law
K_b m on the same ions gives 0.5129 x 4.532 = 2.324 K, 0.15 K more than the model.  Before 2026-12-24
the unit used that law on any package written in ions, with nothing said.

Theory Guide `sec:extended-uniquac` (paragraph `sec:extended-uniquac-package`).
