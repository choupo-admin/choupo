# column23_extractive_ethanol_water_glycol -- breaking the ethanol/water azeotrope with a solvent

100 kmol/h of **85/15 ethanol/water** (liquid, 345 K, 1.01325 bar) goes to a
40-stage extractive column; **ethylene glycol** (120 kmol/h of recycle plus a
0.5 kmol/h make-up) is fed on stage 3, the mixture on stage 28. The glycol
leaves with the water at the bottom, a 20-stage recovery column takes the
water off the top, and the glycol (cooled to 360 K) goes back. Ethanol comes
off the top at **x = 0.9989**, above the azeotrope (0.885 on this NRTL record,
0.894 measured: Voutsas et al. 2011, Fluid Phase Equil. 308, 135, Table 5, 351.34 K).

## The lesson

1. **The azeotrope is a ceiling the solvent removes.** The same column with no
   glycol reaches x_D = 0.8714 at R = 3 and 0.8827 at R = 6 and stops; with
   120 kmol/h of glycol it delivers 0.9937 at R = 3 (scratch runs, 75 kmol/h
   of distillate; see the flowsheetDict header).
2. **A fixed make-up fixes the sum of the two distillate rates.** The loop has
   no steady state unless D1 + D2 = feed + make-up. With D2 = 15 the tear grew
   by 0.5 kmol/h per iteration and Wegstein never converged.
3. Closures printed by the run: mass 100.000 %, elements 0.0000 %, plant first
   law 3.6e-12 kW; recycle converged in 3 Wegstein iterations.

Scheme: Seader, Henley & Roper, *Separation Process Principles*, 4th ed.,
Sec. 11.2; Table 11.1 lists ethylene glycol for ethanol/water. The scale
followed is their Example 11.3 (p. 333; acetone/methanol with a WATER solvent,
not this system): S/F 1.5, 28 stages, R 4, recovery column 16 stages, R 2; this
case uses S/F 1.2, 40 and 20 stages, R 1.5 and 2.

Nothing is validated against a measured plant. Both glycol pairs are
auto-promoted NRTL regressions, not reviewed by a person, fitted to bubble
temperature only (in-sample): water/ethylene glycol is graded SEVERE (max
bubble-T deviation 2.49 K), ethanol/ethylene glycol `warning` (max 1.43 K, rms
0.38 K). Read the solvent ratio as indicative: a 2.5 K error on the water/glycol
pair would move the solvent flow the purity needs, not the qualitative lesson.

**Which energy model the columns use.** Both columns run `model fullMESH`, the
rigorous Naphtali-Sandholm MESH: a stage energy balance is solved, so the
vapour and liquid traffic are energy-consistent and the reboiler duty
(2877.40 kW; recovery column 789.79 kW) equals the reboiler's own envelope on
the solver's stage traffic to 2e-10 kW. The constant-molar-overflow (CMO)
model, which this case used before, gave 2876.7 kW: right to 0.03 %, because
its plug is the column's overall first law minus the condenser duty. What CMO
got wrong is the traffic: ethanol, water and ethylene glycol have different
molar latent heats, so the reboiler envelope evaluated on CMO's constant
vapour flow reads 3903.8 kW, which is the envelope on the wrong traffic, not
the duty. The full MESH reads the stage traffic and the duty from one set of
equations and the two agree. x_D(ethanol) is 0.9989 (CMO 0.9986). The full
MESH is seeded by a CMO phase; from the default seed that phase stalls on
this system (|F| = 2.4), so the run takes the announced thermodynamic-profile
retry under `fullMESH` too (Theory Guide, `sec:column-thermo-seed`), and the
CMO phase converges in 6-7 iterations, the full MESH in 4. A full MESH that
does stall now stops in seconds, naming the stage and the equation kind.
