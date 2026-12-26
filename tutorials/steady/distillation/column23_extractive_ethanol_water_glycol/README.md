# column23_extractive_ethanol_water_glycol -- breaking the ethanol/water azeotrope with a solvent

100 kmol/h of **85/15 ethanol/water** (liquid, 345 K, 1.01325 bar) goes to a
40-stage extractive column; **ethylene glycol** (120 kmol/h of recycle plus a
0.5 kmol/h make-up) is fed on stage 3, the mixture on stage 28. The glycol
leaves with the water at the bottom, a 20-stage recovery column takes the
water off the top, and the glycol (cooled to 360 K) goes back. Ethanol comes
off the top at **x = 0.9993**, above the azeotrope (0.885 on this NRTL record,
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
auto-promoted NRTL regressions, not reviewed by a person, judged on the data
they were fitted to. Water/ethylene glycol, bubble temperatures only, is graded
SEVERE (max deviation 2.49 K). Ethanol/ethylene glycol is fitted to bubble
temperatures and heats of mixing (max 1.27 K, rms 0.37 K). Read the solvent ratio as indicative: a 2.5 K error on the water/glycol
pair would move the solvent flow the purity needs, not the qualitative lesson.

**Which energy model the columns use.** Both columns run `model fullMESH`, the
rigorous Naphtali-Sandholm MESH: a stage energy balance is solved, so the
vapour and liquid traffic are energy-consistent and the reboiler duty
(2817.05<!--golden: kpi extractiveColumn Q_reboiler_kW--> kW; recovery column 778.92<!--golden: kpi recoveryColumn Q_reboiler_kW--> kW) equals the reboiler's own envelope on
the solver's stage traffic to 2e-10 kW. The constant-molar-overflow (CMO)
model, which this case used before, gave 2878.28 kW on the water and ethanol records of that day, on which the MESH gave 2878.78 kW: right to 0.02 %, because
its plug is the column's overall first law minus the condenser duty. What CMO
got wrong is the traffic: ethanol, water and ethylene glycol have different
molar latent heats, so the reboiler envelope evaluated on CMO's constant
vapour flow reads 3893.2 kW, which is the envelope on the wrong traffic, not
the duty. The full MESH reads the stage traffic and the duty from one set of
equations and the two agree. x_D(ethanol) is 0.9993 (CMO 0.9991). The full
MESH is seeded by a CMO phase; from the default seed that phase stalls on
this system (|F| = 2.4), so the run takes the announced thermodynamic-profile
retry under `fullMESH` too (Theory Guide, `sec:column-thermo-seed`), and the
CMO phase converges in 6-7 iterations, the full MESH in 4. A full MESH that
does stall now stops in seconds, naming the stage and the equation kind.

**The trace of ethanol in the recovered glycol.** The recovery column strips
ethanol to a mole fraction of about 5e-16. That number is zero for every
purpose (one molecule in 2e15) and follows the last digits of the stage
traffic, so its reference row carries an absolute band, 1e-12, instead of a
relative one: the row still fails if ethanol really appears in the glycol.

## The ternary map (`system/postDict`, C542)

`postDict` asks for the ethanol / water / glycol triangle with the package the
columns priced with (`ternary`; see its header for what it computes and what it
does not): the residue curves (36, all from a node to a node), the singular
points, both columns' stage profiles as paths, and each column's lever line.
Read from the run (`postProcessing/ternary_ethanolWaterGlycol/`):

- **Pure ethanol and pure water are saddles, glycol the stable node** (470.51 K),
  and the **ethanol/water azeotrope is the unstable node**, 351.29 K at
  x(ethanol) = 0.8946 at 1.01325 bar (measured 0.894 at 351.34 K: Voutsas et al.
  2011, Table 5).  Every residue curve leaves the azeotrope and ends at the
  glycol corner: with glycol the heavy node, the azeotrope stops being a wall.
- **No distillation boundary exists here**, because the only azeotrope sits on an
  edge and glycol does not form one.  (Boundaries are not drawn by this slice.)
- **The lever line closes**: distillate, total feed (mixture plus glycol) and
  bottoms are collinear to 6e-16 (extractive) and 4e-13 (recovery), flow residual
  0; a miss above 1e-6 would be printed as a finding.
- The path is the one-liquid VLE profile the column solved; ethanol, water and
  glycol are miscible, so no liquid-liquid check is lost.

The golden pins the singular points (T, azeotrope x, type) and the lever closure
(`csv` rows on `singular.csv` and `closure.csv`).  Theory Guide
`sec:ternary-case-view`.
