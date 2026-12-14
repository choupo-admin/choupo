# diafilter04: 1000 L of PEG 20 000 + NaCl, stage 1 (concentration to C*)

The industrial problem of the ultrafiltration laboratory (C702): 1000 L of
PEG 20 000 at 5 g/L with NaCl at 1000 ppm, a product with NaCl at most 20 ppm
and PEG as concentrated as the process allows.  Stage 1 (this case)
concentrates on the gel law to `C* = c_g/e`; stage 2 is the sibling case
`diafilter04b_peg_nacl_wash` (constant-volume wash).  The pair is read as one
process.

## What is declared, and from where

| quantity | value | home |
|---|---|---|
| membrane record, `A_w` | 25.0 L/(m2 h bar) | `constant/assets/UF10_labstak.dat`, a copy of the one of `tutorials/steady/membranes/membrane29_labstak_m20_peg_nacl` |
| `k_film` | 3.3889e-6 m/s = 12.2 L/(m2 h) | same case, same value |
| `c_gel` | 300 kg/m3 | same case, same value |
| sieving PEG / NaCl | 0 / 0.99 | same case |
| PEG 20 000 record | `constant/components/PEG20000.dat` | copy of membrane29's |
| area | 5.072 m2 | the hand design of the problem (design note C702, section 6.1) |
| transmembrane pressure | 5 bar | the solution report's pressure; above the plateau threshold, so the flux is `k ln(c_g/C)` |

The charge (`0/internalStates/retentate`) is 1000 L nominal: water 55.1123
kmol, NaCl 0.017112 kmol (1 g/L), PEG 2.5e-4 kmol (5 g/L).  The unit's own
density gives V0 = 0.99973 m3.

## How the two stages are chained (choice and reason)

`batchDiafilter` has one `mode` per unit (`concentration` or `constantVolume`)
and no run-time parameter (`setOperationParameter` is not overridden), so one
unit cannot switch from the first to the second.  A recipe `transfer`
into a second unit was built and tried: the receiving unit filters (and makes
up solvent) from t = 0, so its permeated volume, diavolumes and recoveries
count five hours of idle pure-water permeation.  The two stages are therefore
TWO cases: stage 2's `0/internalStates/retentate` is the final state of this
case's `trajectory.csv` (last row), copied with its digits.  The hand-over
is not a transcription of a different number: totalMoles and mole fractions
are those moles, and the volume is the one the unit prints here.  Engine
gap, for the architect: a `mode` change by recipe (`setParameter`) in
`batchDiafilter` would make this one case.

## Closures (campaign, printed and gated)

Mass 3.6e-15, worst element 3.7e-15 (H, O for water; Na, Cl for NaCl; C for
PEG, zero), all far inside 1e-9.

## Hand check against the quadrature of the design note

With `J = k ln(c_g/C)`, `C = m/V`, m = 5000 g, from V0 to `V_r = m/(c_g/e)`
(Simpson, 20 000 intervals):

* `V_r` 45.30 L; the engine ends at 45.30 L (`V_final_m3` 0.0453022), C = 110.37 g/L.
* `VCF` 22.07; engine 22.068.
* `t_conc` with V0 = 0.99973 m3 (the unit's volume): 18 487.6 s (5.1354 h);
  engine run, C* reached at 18 487 s (5.1353 h); the case is ended there.
  With V0 = 1 m3 exactly the quadrature gives 18 491.4 s (5.1365 h), the 5.14 h of the report.
* `J` at the end: engine 12.1993 L/(m2 h); hand `k ln(e) = 12.2`.

The difference engine against quadrature is 0.6 s, the integrator's
tolerance.  The area (5.072 m2) is an input here, not a result.
