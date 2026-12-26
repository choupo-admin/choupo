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
kmol, NaCl 0.017112 kmol (1 g/L), PEG 2.5e-4 kmol (5 g/L).  These moles
occupy V0 = 0.99973 m3 at the density the package gives them.

## How the two stages are chained (choice and reason)

`batchDiafilter` has one `mode` per unit (`concentration` or `constantVolume`)
and no run-time parameter (`setOperationParameter` is not overridden), so one
unit cannot switch from the first to the second.  A recipe `transfer`
into a second unit was built and tried: the receiving unit filters (and makes
up solvent) from t = 0, so its permeated volume, diavolumes and recoveries
count five hours of idle pure-water permeation.  The two stages are therefore
TWO cases: stage 2's `0/internalStates/retentate` holds the moles of the last
instant this case writes, copied with their digits.  The volume is not
handed over, it follows from the moles: stage 2 begins at the 45.31<!--golden: kpi retentate V_final_m3 *1000--> L this
case ends at, because the unit asks for the density of the liquid it holds at
every instant (`check_diafiltration` compares the two).  Engine
gap, for the architect: a `mode` change by recipe (`setParameter`) in
`batchDiafilter` would make this one case.

## Closures (campaign, printed and gated)

Mass and every element (H, O for water; Na, Cl for NaCl; C for PEG) close to
round-off, below 1e-15: what leaves is the difference of what the vessel held.

## Hand check against the quadrature of the design note

With `J = k ln(c_g/C)`, `C = m/V`, m = 5000 g, from V0 to `V_r = m/(c_g/e)`
(Simpson, 20 000 intervals):

* `t_conc` from the unit's V0 to `V_r` = 45.305 L (C* = 110.364 g/L):
  18 487.6 s (5.1354 h).  The case ends at 18 487 s, 0.6 s before C*: the
  engine holds 45.314<!--golden: kpi retentate V_final_m3 *1000--> L, 110.34 g/L, a volume 22.06<!--golden: kpi retentate concentrationFactor--> times smaller than the
  charge.  With V0 = 1 m3 exactly the quadrature gives 18 491.4 s (5.1365 h),
  the 5.14 h of the report.
* The hand law integrated to 18 487 s gives 45.31427 L; the engine's volume
  is 1e-6 of that away, which is its integration error at `rtol 1e-9`.
* `J` at the end: engine 12.2025<!--golden: kpi retentate J_w_final_LMH--> L/(m2 h); hand `k ln(e) = 12.2` at C*.

The liquid gets denser as the polymer concentrates, from 999.12<!--golden: kpi retentate rho_initial_kgm3--> to
1016.92<!--golden: kpi retentate rho_final_kgm3--> kg/m3, while the permeate leaves at 998.27 kg/m3.  The volumes of this
liquid add, so `dV/dt = -Q_p` holds and the hand law needs no density.  The
area (5.072 m2) is an input here, not a result.
