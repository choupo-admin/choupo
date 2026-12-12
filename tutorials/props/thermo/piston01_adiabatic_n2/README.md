# piston01_adiabatic_n2 — an adiabatic gas is not an isentropic gas

`choupoProps` on nitrogen (SRK, vapour root).  One mole at 300 K and 1 bar in an
insulated cylinder, compressed to 10 bar two ways with no heat crossing the wall:
reversibly (`flashSpec` pair `PS`, the entropy kept) and suddenly, all the weights at
once (pair `PH` with `H = h1 + (P2 - P1) v1`, the first law of the closed system
against a constant external pressure).  Then back down to 1 bar the same two ways.

## The lesson

1. The two end states differ in temperature, in the work received and in the entropy:
   the reversible one keeps `s`, the sudden one generates entropy.
2. A step against a constant external pressure is an ENTHALPY target at the final
   pressure; the page forms `H` from two engine numbers (`H_real`, `v_molar` of `start`).
3. The way back down from the reversible end returns to the start only reversibly.

## What to try

Read the rows of `expected`: `T` of `revUp`, `suddenUp`, `revDown`, `suddenDown`, and
`S` of each against `S_real` of `start`.  The EduTool `thermo-experiments` runs this
case live, with the number of lots of weights as a knob.
