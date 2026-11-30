# zRoots01_propane_pr -- the two labelled roots of one cubic

`runCase tutorials/props/molecular/zRoots01_propane_pr` (under `choupoProps`)

A cubic equation of state has up to three real volume roots at one (T, P).
`Z` (and its explicit name `Z_vapour`) is the compressibility of the
vapour-label root; `Z_liquid` is the liquid-label root of the SAME cubic at
the same T, P and composition.

Propane, Peng-Robinson, 320 K:

| P | Z_vapour | Z_liquid | what it is |
|---|---|---|---|
| 12 bar | 0.81574 | 0.04356 | two real roots (the liquid one is metastable) |
| 30 bar | 0.55289 | 0.10528 | one real root (liquid); the vapour label is the announced PSEUDO-root |

At 30 bar the run prints the EoS's pseudo-root advisory: `Z_vapour` there is
the vapour spinodal's value, an extrapolation, not a state of that phase.

Exercise: check `Z_liquid = P v_molar_liq / (R T)` from the printed
`v_molar_liq`.
