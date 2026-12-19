# column24_pressure_swing_acetone_methanol -- Luyben's 2008 pressure-swing design, two pressures, one azeotrope crossed twice

100 kmol/h of **50/50 acetone/methanol** (liquid, 320 K) is mixed with the
recycle and fed to a **52-stage** column at **1.01325 bar (1 atm)**. Its
distillate (x_acetone 0.757, below that pressure's azeotrope, 0.773) is pumped
to **10.1325 bar (10 atm)** and fed to a **62-stage** second column, where the
azeotrope has moved to about x_acetone 0.39. The 10 atm distillate (0.410,
cooled and let down) is the recycle. **Methanol** leaves the bottom of the first
column and **acetone** the bottom of the second, at 0.99996 and 0.99896 mole
fraction. The design is the one of Luyben, *Ind. Eng. Chem. Res.* 47 (2008)
2696-2707 (doi 10.1021/ie701695u), Fig. 2 (p. 2697) and Table 1 (p. 2698),
scaled from his 540 kmol/h feed to 100 kmol/h, so a student can compare it number by
number below.

## The lesson

1. **The azeotrope moves with pressure**: on this NRTL record x_acetone 0.773
   at 1.01325 bar (measured minimum boiling point 55.4 C = 328.55 K, DECHEMA Chemistry
   Data Series Vol. I Part 2a, printed p. 86, 760 mmHg; the azeotrope sits near
   0.77-0.80 acetone there), 0.519 at 5 bar, 0.390 at 10 bar (T-x-y scans of the engine,
   ideal vapour, scratch runs; not rescanned at 10.1325 bar).
2. **Each column crosses the other's azeotrope**: the 1 atm distillate is richer
   in acetone than the 10 atm azeotrope, so the second column can end in pure
   acetone.
3. Every pressure change is a unit: pump, cooler, valve.
4. Closures printed by the run: mass 100.000 %, elements 0.0000 %, plant first
   law -1e-9 kW; recycle converged in 10 Wegstein iterations.

## Design taken from Luyben (2008)

| item | Luyben | this case | where in the paper |
|---|---|---|---|
| pressures | 1 and 10 atm | 1.01325 and 10.1325 bar | p. 2697 |
| stages LP / HP | 52 / 62 | 52 / 62 | Table 1, p. 2698 |
| feed stage LP / HP | 37 / 41 | 37 / 41 | Fig. 2, p. 2697 (his LP column has two feed arrows, fresh and recycle; here the mixed feed enters on 37) |
| reflux ratio LP / HP | 2.84 / 3.11 | 2.84 / 3.11 | p. 2699 |
| distillate LP / HP, per 100 kmol/h fresh feed | 458.7 / 188.4 kmol/h of 540 = 84.94 / 34.89 | 84.94 / 34.89 kmol/h | Fig. 2 |
| specifications | bottoms 99.5 mol % MeOH / 99.4 mol % acetone, distillates 75 / 40 mol % acetone | not specified: R and D are given, purities are results | p. 2697 |

Luyben's loop is specified by purities, this case by R and D, the pair a
`distillationColumn` accepts together with the stage count; his reflux ratios
and distillate rates are the OUTPUT of his purity specifications on his model.
The same R and D on another thermodynamic model therefore land near, not on,
his purities (below).

## Choupo against Luyben (per 100 kmol/h fresh feed; his streams divided by 5.4)

| quantity | Luyben | Choupo | difference |
|---|---|---|---|
| azeotrope 1 atm, x_acetone / T | 0.776 / 328 K (Fig. 1A) | 0.773 / 328.5 K | -0.003 / +0.5 K |
| azeotrope 10 atm, x_acetone / T | 0.375 / 408 K (Fig. 1A) | 0.390 / 406.6 K (at 10 bar) | +0.015 / -1.4 K |
| recycle D2 (kmol/h) | 34.89 (D2/F = 0.349) | 34.89 | 0 (given) |
| LP distillate D1 x_acetone | 0.75 (spec) | 0.7569 | +0.007 |
| HP distillate D2 x_acetone | 0.40 (spec) | 0.4097 | +0.010 |
| LP bottoms x_MeOH | 0.995 (spec) | 0.99996 | +0.005 |
| HP bottoms x_acetone | 0.994 (spec) | 0.99896 | +0.005 |
| LP bottoms / HP bottoms T | 345 K / 418 K | 337.7 K / 416.2 K | -7.3 K / -1.8 K |
| QR1 (kW per 100 kmol/h; MW at 540) | 2926 (15.8 MW, Table 1) or 2735 (14.77 MW, Fig. 2) | 2911.9<!--golden: kpi lpColumn Q_reboiler_kW--> (15.72 MW) | -0.5 % / +6.5 % |
| QC1 | 2796 (15.1 MW, Table 1) or 2793 (15.08, Fig. 2) | 2869.1<!--golden: kpi lpColumn Q_condenser_kW *-1--> (15.49 MW) | +2.6 % |
| QR2 | 1374 (7.42 MW) | 1471.3<!--golden: kpi hpColumn Q_reboiler_kW--> (7.95 MW) | +7.1 % |
| QC2 | 1085 (5.86 MW) | 1245.6<!--golden: kpi hpColumn Q_condenser_kW *-1--> (6.73 MW) | +14.8 % |
| T of condensers | 328 K / 407 K (p. 2698) | 328.5 K / 407.2 K | +0.5 / +0.2 K |

Luyben's own Fig. 2 (QR1 14.77 MW) and Table 1 (15.8 MW) disagree with each
other; both are shown.

### Why the numbers differ

* **Thermodynamics.** Luyben uses UNIQUAC with parameters he does not publish
  (p. 2697; van Laar found no azeotrope); the vapour model is not stated.
  Choupo uses its own NRTL record, regressed on bubble-temperature data near
  1 atm (not reviewed by a human) and an IDEAL vapour. At 1 atm that costs
  almost nothing (azeotrope 0.773 against 0.776). At 10 atm it costs the
  azeotrope position (+0.015, so the HP distillate is richer in acetone than
  his 0.40: with his R and D, 0.410), and the real vapour (phi below 1 for both
  components at 400 K) is absent, which moves relative volatility and
  therefore the high-pressure duties (+7 % and +15 %).
* **Specifications.** Luyben fixes purities and lets R and D follow; here R and D
  are fixed to his values, so the purities (and the distillate compositions
  0.757 and 0.410, against his 0.75 and 0.40) are the model's answer. They
  are above his bottoms specifications (99.996 and 99.896 against 99.5 and 99.4).
* **Energy balance of the columns.** Both columns run `model fullMESH`, the
  rigorous stage-by-stage model: every stage carries its own energy balance,
  so, like his simulator, the vapour and liquid traffic is resolved stage by
  stage and the reboiler's own envelope (V_N h_V + B h_L - L_(N-1) h_L - H of
  the feed) equals the duty, 2911.9 kW (LP) and 1471.3 kW (HP), to 2e-6 kW.
  The duties come out within 0.5 % (QR1, against Table 1) and 7.1 % (QR2) of
  his, for the reasons of the thermodynamics bullet above.
* **What `model simultaneous` would have assumed.** `simultaneous` is the
  constant-molar-overflow (CMO) MESH Newton: the vapour flow is the same on
  every stage (V = (R+1) D, liquid change only at the feed), so no stage energy
  balance is solved. Its reboiler duty is still the column's overall first law
  minus the condenser duty, which here gives 2909.7 and 1467.0 kW, within 0.3 %
  of the full MESH; but CMO assumes equal molar latent heats, and acetone
  (about 31 kJ/mol) and methanol (about 35 kJ/mol) differ by about 12 %
  (17 % of the smaller). The reboiler's own envelope on CMO traffic then
  disagreed with its duty (3335 kW against 2910 kW in the LP column; 1271 kW
  against 1467 kW in the HP column), the whole difference being carried by the
  reboiler, and the run announced the energy closure as by construction, not
  verified. `fullMESH` removes the difference: envelope equals duty. Use
  `simultaneous` for a fast, well-behaved column whose components have similar
  latent heats; use `fullMESH` when a duty or a stage profile is the result
  being read. (The LP column's full MESH does not converge from the CMO seed
  and is re-solved from the thermodynamic profile; the run announces it.)
* **Pressure.** 10.1325 bar here is his 10 atm; only the azeotrope scan above
  was made at 10 bar.
* **Feed.** Fig. 2 shows two feed arrows on his LP column (stages 37 and
  42; which is the fresh feed and which the recycle is not readable); here the
  mixed stream f1 enters on 37.
* **Bottoms temperature.** The LP bottoms are 337.7 K here against his 345 K
  (p. 2698 lists temperatures of the reflux drums, 328 and 407 K; the bottoms
  values are read from his Fig. 2). A 99.5 % methanol bottoms at 1 atm boils
  near 338 K on this record, so the gap is a difference of the readings or of
  the model, not resolved here.

Both studies are SIMULATIONS (his: a commercial flowsheet simulator, p. 2697);
neither number set is a measurement.

No measured 10 bar azeotrope is in hand: 0.390 is the model's shape, within
0.015 of Luyben's 0.375 at 10 atm (also model output). The 1 and 10 atm pair is
Luyben's for this very system (the scheme is also Seader, Henley & Roper,
*Separation Process Principles*, 4th ed., Sec. 11.4, Fig. 11.23b, whose own
Example 11.5 is ethanol/benzene at 30 and 106 kPa, a different system).

Weak point: the vapour is ideal at 10 atm and the acetone/methanol record was
fitted near 1 atm; read the high-pressure composition and duties as a shape,
not a measurement. The previous design of this case (40/40 stages, R = 6,
D = 81 and 31 kmol/h) gave purities of 0.9967 and duties 1.7 and 1.4 times
higher; it is kept in the git history.
