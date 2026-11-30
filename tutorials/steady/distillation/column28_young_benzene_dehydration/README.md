# column28_young_benzene_dehydration

Absolute ethanol by Sydney Young's benzene method, as the continuous process
the textbooks describe: a dehydrating column with a cooled decanter and an
entrainer-recovery column whose distillate returns to the dehydrator.  On the
rigorous MESH (`model fullMESH`) and on PUBLIC records only.

## History

* **Young 1902.**  S. Young, *J. Chem. Soc., Trans.* **81** (1902) 707: benzene
  added to strong spirit distils first as a ternary mixture of constant boiling
  point, 64.85 C (338.0 K), ethanol 0.228 / water 0.233 / benzene 0.539 in mole
  fraction (18.5 / 7.4 / 74.1 % by weight, p. 711), which settles in two
  layers; the water leaves with it and anhydrous alcohol stays in the still.
  Young worked in BATCH; he measured the azeotrope and its layers, not a column.
* **The continuous plants (1920-1940).**  The patents of the period make it
  continuous: a dehydrating column with a decanter on its overhead, the
  benzene-rich layer refluxed, the water-rich layer sent to a small recovery
  column (US 1,670,053, Steffens; CH 134603 A; US 1,940,699, Ricard & Guinot;
  US 2,194,851, Guinot, who decants WARM, at the still-head temperature).

## Two thermodynamic zones, one parameter set each

No single NRTL set in the catalogue describes both the boiling trays of this
column (338-351 K) and the tie lines of a decanter at 25 C, so the case uses
one set where each has its data (`constant/thermoPhysPropDict`):

| zone | set | fitted to |
|---|---|---|
| the stages of both columns (the case's system) | binary NRTL: the catalogue ethanol-water record, and the named set `hotVLE` of benzene-water and ethanol-benzene; no ternary term (Theory Guide `sec:pairs-benzene-hot`) | Young's ternary heteroazeotrope, the mutual solubility of benzene + water at 333-353 K (Jou & Mather), the ethanol + benzene bubble temperatures; valid 330-355 K.  The engine finds the azeotrope at 338.24 K, 0.234/0.215/0.551, against 338.00 K, 0.228/0.233/0.539 measured |
| the decanter at 298.15 K (variant `decanter25C`, named by `condenser { thermo decanter25C; }`) | extended NRTL: the named set `ternaryEWB` of the two benzene pairs with six ternary terms (Theory Guide `sec:pairs-benzene-joint`, `sec:nrtl-ternary`) | the tie lines of Bancroft & Hubard (1942), measured at 25 C |

The variant decides the liquid-liquid split of the decanter ONLY; every
enthalpy stays on the column's one surface (Theory Guide
`sec:column-decanter-thermo`).  The practice is that of Mueller & Marquardt
(*Ind. Eng. Chem. Res.* **36** (1997) 5410), who model their ethanol / water /
cyclohexane column with two sets: Table 3, NRTL fitted to liquid-liquid data
at 298.15 K, and Table 4, extended NRTL fitted to p(x,T) data at 333.1 K.

Every set is Choupo's own regression on public measurements, and the case is
sealed: every record it reads is under `constant/`.

## The process

| unit | what it is | specifications |
|---|---|---|
| `column28` | dehydrator, 40 stages, 1.01325 bar; the ethanol-water azeotrope (Doherty & Malone's feed, Fig. 8.13: 5.3123 kmol/h, ethanol 0.884) and the recycle on stage 8, benzene make-up on stage 2; decanter at 298.15 K, the whole benzene-rich layer refluxed | water-rich layer 1.97 kmol/h (a FREE specification, see Limits); make-up 0.003 kmol/h |
| `recovery` | entrainer-recovery column, 9 stages, feed (the water-rich layer) on stage 4, total condenser | distillate 1.353 kmol/h, chosen so the water leaves above 99.5 mol % and the ethanol above 99.9 mol % (also a sensitive lever); reflux ratio 1.5 |

One tear, the stream `recycle` (Wegstein).  The dehydrator's reflux ratio, the
boil-up and every duty are results.

The changes against the first version of this case (one column, decanter at
335 K, one set everywhere), each taken from the sources below:

1. **The decanter is cooled to 25 C**, the temperature of the measured tie
   lines.  A subcooled decanter is the textbook practice (table, row 2).
2. **The water-rich layer is no longer a product.**  It goes to the recovery
   column and what is not water returns, so the process has two outlets only:
   ethanol and water.
3. **The stages read the hot set.**  Until this version the 25 C tie-line set
   priced the boiling trays too, an extrapolation of 40-50 K.

## What the flowsheet shows

In the GUI the dehydrator carries its decanter as a box above the column top: the overhead
vapour goes up into it, the benzene-rich (organic) layer comes back down as reflux, the
water-rich layer leaves as `aqueousLayer`, and the cold utility cools the decanter.  Selecting it lists
T, the condensate, reflux and draw flows and each layer's composition, all as the column
published them (`decanter*` KPIs).  The column's profile plot starts at the decanter (stage 0),
with both liquids per component, the aqueous one dashed.

## What the model says (this run)

Feed on Doherty & Malone's basis (the binary azeotrope, ethanol 0.884).

| quantity | value |
|---|---|
| dry ethanol, 4.6983 kmol/h, 351.40 K | ethanol 0.99933, benzene 6.4e-4, water 3e-5 |
| water, 0.617 kmol/h, 372.70 K | water 0.9985, ethanol 0.0015, no benzene |
| ethanol recovered dry, whole process | 99.98 % of the feed's ethanol (4.6952 of 4.6961 kmol/h) |
| ethanol leaving the dehydrator dry, per pass | 85.5 % of what enters it (4.6952 of 5.4927 kmol/h) |
| top vapour (339.12 K) | 0.316 / 0.143 / 0.540 |
| benzene-rich layer at 298.15 K, 0.8995 of the condensate | 0.307 / 0.111 / 0.583 |
| water-rich layer, 1.97 kmol/h | 0.405 / 0.435 / 0.160 |
| recycle, 1.353 kmol/h | 0.589 / 0.179 / 0.233 |
| reflux ratio of the dehydrator, organic layer over water-rich draw (result) | 8.95 |
| boil-up ratio V/B of the dehydrator (result) | 4.18 (V = 19.66 kmol/h) |
| reboilers | 222.1 kW (dehydrator) + 40.0 kW (recovery) |
| stage liquids that split | none, in either column (tangent-plane test on the stages' own set) |

Mass and element balances close (global closure 100.000 %), the energy
residual of the plant boundary is zero to the printed digits, and the run
restarts from its own state.

The previous version fed rectified spirit (ethanol 0.8554) and drew 2.62
kmol/h of water-rich layer: V/B 7.95, reboilers 475.3 kW.  Nothing in the
chemistry changed; the specification did (next section).

## The boil-up is hypersensitive to the water-rich draw

The draw of the water-rich layer is NOT fixed by the water balance: the
recycle returns part of that water, so the draw is a free specification, and
the dehydrator's boil-up ratio V/B follows it steeply.  Same case, same
stages, same feed and make-up, only the draw changed (the recovery
distillate moved with it, = draw - the feed's water at 99.5 mol %):

| feed | water-rich draw, kmol/h | V/B of the dehydrator |
|---|---|---|
| rectified spirit (0.8554) | 2.62 | 7.95 |
| rectified spirit (0.8554) | 2.44 | 4.23 |
| azeotrope (0.884) | 2.0336 | 6.17 |
| azeotrope (0.884) | 1.97 | 4.33 (recovery distillate 1.3507) |
| azeotrope (0.884), the shipped case | 1.97 | 4.18 (recovery distillate 1.353) |

A change of the draw by 7 % moves V/B by a factor 1.9; the recovery column's
distillate, by 0.2 %, moves it by 4 % again (4.33 to 4.18) and the water in
the ethanol from 2e-5 to 9e-4 at 1.358 kmol/h.  This is the sensitivity of a
heteroazeotropic loop, and DM state it (p. 373): the reflux ratio and the
distillate move against each other from one decanter tie line to another.
The shipped values are the ones that reproduce DM's operating reboil ratio
(4.26 for their designs 1 and 2, footnote 4, p. 373) within 2 %.


## Against the textbooks, row by row

Sources: **SHR** Seader, Henley & Roper, *Separation Process Principles*, 4th
ed. (2016), section 11.6, pp. 343-347; **DM** Doherty & Malone, *Conceptual
Design of Distillation Systems* (2001), section 8.4, pp. 367-375; **Perry**
*Perry's Chemical Engineers' Handbook*, 9th ed., Example 13-10 and Fig. 13-49,
pp. 13-34 to 13-36; **BH** Bancroft & Hubard, *J. Am. Chem. Soc.* **64** (1942)
347, Table IV; **KS** Kovach & Seider, *AIChE J.* **33** (1987) 1300, p. 1302;
**MM** Mueller & Marquardt, *Ind. Eng. Chem. Res.* **36** (1997) 5410, p. 5413.

| # | quantity | expected (source) | this case | verdict |
|---|---|---|---|---|
| 1 | overhead vapour | "approaching" the ternary azeotrope (SHR p. 344): measured 338.0 K, 0.228/0.233/0.539 (Young); the stage set's own azeotrope 338.24 K, 0.234/0.215/0.551 | 339.12 K, 0.316/0.143/0.540 | benzene met; 0.9 K above the set's azeotrope and drier than it by 0.07 in water, richer by 0.08 in ethanol: the overhead sits on an upper tie line, not the azeotrope's (rows 3 and 5) |
| 2 | decanter temperature | subcooled, 298 K (DM p. 372, design 2; Perry Fig. 13-49; MM p. 5413); 305-315 K in a plant (KS p. 1302) | 298.15 K | met |
| 3 | water-rich layer | measured at 25 C (BH Table IV, rows 11 and 12): 0.411/0.456/0.133 and 0.418/0.372/0.211.  At the azeotrope's own tie line, 64 C, by another model: 0.439/0.498/0.063 (SHR p. 344) | 0.405/0.435/0.160 | met against the measurement (between rows 11 and 12 in water and benzene, within 0.01 in ethanol).  NOT SHR's layer: this decanter sits on an upper tie line (as DM's designs 1 and 2, Fig. 8.13), SHR quotes the azeotrope's |
| 4 | benzene-rich layer | BH rows 11 and 12: 0.293/0.126/0.581 and 0.331/0.166/0.503.  SHR p. 344: 0.184/0.026/0.790 | 0.307/0.111/0.583 | met against the measurement in ethanol and benzene; water 0.015 below row 11; not SHR's tie line (row 3) |
| 5 | reflux ratio | DM's r includes the water-rich reflux (eq. 8.10, p. 369): r = phi + lambda_lean (1 + phi), bounded below by the lever ratio phi of the layers (eqs 8.7, 8.11); rmin = 8.78, 12.23 and 17.31 for designs 1, 2, 3 (p. 372), optimum 1.1-1.5 rmin | 8.95 = the lever ratio phi of the layers (0.8995 / 0.1005), the whole benzene-rich layer refluxed and no water-rich reflux (lambda_lean = 0) | the case runs at its own phi, the clean split, below DM's design-1 optimum (9.7-13.2) because it does not add water-rich reflux; the reflux is a result.  The lever ratio, not r, is the comparable number (it depends on the tie line only) |
| 6 | boil-up | reboil ratio s = V/B = 4.26 for designs 1 and 2, 4.94 for design 3 (DM p. 373, footnote 4) | 4.18 (KPIs `V_boilup_kmol_h` = 19.66, `boilupRatio` = 4.184; B = 4.698 kmol/h) | met within 1.8 %.  DM print no distillate D: the draw 1.97 kmol/h and the recovery distillate are this case's own specifications, chosen so that V/B lands on DM's (the table above shows how sharply it depends on them).  V = (r + 1) D holds: 9.95 x 1.97 = 19.6 |
| 7 | dehydrator bottoms | 99.9 mol % ethanol (DM p. 370); "nearly pure" (SHR p. 346) | 99.933 mol % | met |
| 8 | fate of the water-rich layer | to an entrainer-recovery column whose distillate returns to the azeotropic column; water 99.5 mol % (SHR p. 346; DM p. 370) | built so; water 99.85 mol % | met |
| 9 | ethanol dry per pass | not printed; derived from the layer of row 3 (SHR's 0.88 or BH's 0.49 mol of ethanol per mol of water, with this spirit): 85-92 % once through | 0.93 mol/mol in the layer; 85.5 % per pass | within the derived 85-92 %; the whole process recovers 99.98 % (row 10) |
| 10 | ethanol recovery, process | two outlets only: 99.9 % with the water at 99.5 mol % (DM p. 370, derived); Perry Fig. 13-49: 83.0 kmol/h of bottoms from 85.6 of ethanol fed, 97 % | 99.98 % | met |
| 11 | steady states | several for the same specifications (SHR p. 347; Perry Ex. 13-10) | the interiors are declared | see Limits |
| 12 | two liquids on the trays | avoided (SHR p. 344) | none | met at this draw; not at the draws that halve the boil-up of the old feed (Limits) |

## Design

A first equipment design of both columns, written by the run
(`system/postDict`, the `hydraulics {}` blocks of `system/flowsheetDict`;
sheets under `design/`).  Sieve trays with the geometry of `column17`
(spacing 0.50 m, weir 50 mm, 5 mm holes at 10 % of the active area, one
downcomer of 12 % of the tower, weir 0.77 D); the diameter of each section is
a RESULT, the smallest at which no tray passes 80 % of its flooding velocity.
Nothing below was tuned.

| | dehydrator, rectifying | dehydrator, stripping | recovery, rectifying | recovery, stripping | correlation and source |
|---|---|---|---|---|---|
| trays (stages) | 7 (1-7) | 32 (8-39) | 3 (1-3) | 5 (4-8) | a stage with vapour traffic; the reboiler is not a tray |
| required diameter, m | 0.420 | 0.426 | 0.151 | 0.145 | u = 0.80 u_flood on the net area; u_flood = C_SB (sigma/20)^0.2 sqrt((rho_L - rho_V)/rho_V), Souders & Brown (1934) with Fair's capacity parameter (1961) in the fit of Lygeros & Magoulas (1986) |
| tower built at, m | 0.426 | 0.426 | 0.151 | 0.151 | straight at the wider section (the two differ by 1.3 % and 4.0 %) |
| tower area, m2 | 0.1423 | 0.1423 | 0.0178 | 0.0178 | pi D^2 / 4 |
| downcomer area (each), m2 | 0.0171 | 0.0171 | 0.0021 | 0.0021 | 12 % of the tower (declared) |
| net / active / hole area, m2 | 0.1252 / 0.1082 / 0.0108 | same | 0.0157 / 0.0135 / 0.0014 | same | tower less one / two downcomers; holes 10 % of active (declared) |
| worst tray, % of flood | 78.0 | 80.0 (stage 29) | 80.0 (stage 1) | 73.8 | as the diameter row |
| downcomer backup, mm (limit 275) | 184.1 | 188.6 | 186.0 | 176.4 | h_b = (h_w + h_ow) + h_t + h_dc, limit 0.5 (spacing + weir); Sinnott, Chemical Engineering Design |
| weir crest, mm | 9.0 - 9.2 | 9.0 - 10.7 | 2.8 - 3.0 | 2.5 - 4.3 | Francis, h_ow = 750 (L_w / (rho_L l_w))^(2/3), as Sinnott prints it |
| hole velocity over weep point (lowest) | 1.66 | 1.50 | 1.92 | 1.45 | u_h,min = (K2 - 0.90 (25.4 - d_h)) / sqrt(rho_V), K2 = 30.7 declared from the weep chart (Sinnott); none weeps |
| pressure drop per tray, Pa | 887 - 981 | 782 - 980 | 913 - 987 | 836 - 920 | h_t = h_d + h_w + h_ow + h_r, h_d = 51 (u_h / C_o)^2 rho_V / rho_L, C_o = 0.84 declared (Liebson, Kelley & Bullington 1957), h_r = 12.5e3 / rho_L (Sinnott) |

Column pressure drop: 37.2 kPa (dehydrator), 7.3 kPa (recovery).  The stage
equations stay at the declared 1.01325 bar: the rating is a pass after the
solve, and a 37 kPa drop over 39 trays is not small beside 1 atm (by hand,
Clausius-Clapeyron on ethanol: the bottom would boil about 8 K hotter); the column is not re-solved on it.

| item | size | basis and source |
|---|---|---|
| dehydrator shell | D 0.426 m, H 21.7 m, 3.09 m3, wall 3.3 mm, 753 kg | (nTrays - 1) x spacing + 1.2 m disengagement + 1.5 m sump (engine defaults, announced); ASME thin wall at 2 bar |
| dehydrator condenser (cooling to 25 C) | 29.9 m2 | A = Q / (U LMTD), Q = 224.5 kW the column's own; U = 500 W/m2/K and LMTD = 15 K DECLARED, a first estimate |
| dehydrator reboiler | 13.9 m2 | Q = 222.1 kW; U = 800, LMTD = 20 K declared |
| decanter vessel | NOT SIZED | the run says so by name: a liquid-liquid settler is not sizeable yet (backlog C571) |
| recovery shell | D 0.151 m, H 6.2 m, 0.110 m3, wall 3.1 mm, 72 kg | as the dehydrator's |
| recovery condenser | 2.48 m2 | Q = 37.2 kW; U = 500, LMTD = 30 K declared |
| recovery reboiler | 2.50 m2 | Q = 40.0 kW; U = 800, LMTD = 20 K declared |
| recovery reflux drum | 0.0177 m3 (D 0.196 m, H 0.587 m) | condensate 5.88e-5 m3/s x 300 s declared residence time, L/D = 3 |

What a designer would say of these numbers, as they came out:

* **Both towers are too narrow for trays.**  0.43 m and 0.15 m: a usual
  heuristic keeps trays for towers above about 0.6 m (the engine does not
  check it); at this throughput (5.3 kmol/h of
  feed) the columns would be packed.  The table is the tray rating of the
  flowsheet as specified, not a recommendation to build it.
* **The recovery column's weir crest is 2.5-4.3 mm**, under the 6-10 mm usually
  asked for an even flow over the weir (a heuristic the engine does not
  check).
* **Three recovery trays have F_LV below 0.03**, where the fit of Fair's
  chart bends the wrong way; the run says so, and those flood numbers are to
  be read off the chart.
* **Surface tension** is Brock & Bird per component with the Butler mixing
  rule on the case's own NRTL (the default); the Brock-Bird form is for
  non-polar liquids and is not checked here against measured ethanol or
  water values.  It enters as (sigma/20)^0.2.
* **No tray liquid splits in this solution**, so every tray is priced at its
  one liquid's composition.  Where a stage does hold two liquids, each layer
  is priced at its own composition (Theory Guide `sec:transport-gammagamma`);
  that path is not exercised by this case.
* The costs the run prints for the recovery column's items are EXTRAPOLATED
  below the correlations' ranges (the run flags each).

## Limits, said plainly

* **The draw and the recovery distillate are free specifications, and V/B
  is hypersensitive to them** (table above).  DM print no distillate, so
  the earlier statement that "DM's distillate is 0.22-0.29 of the bottoms"
  was this case's own derivation, not a published number; and the earlier
  claim that the water balance fixes the draw at 2.62 kmol/h was wrong: the
  feed's water (0.794 kmol/h, 0.616 with the azeotrope feed) is the net,
  and 0.794 / 0.425 = 1.87 kmol/h would be the draw with no recycled water;
  the rest of the layer is water that the recycle brings back.  The shipped
  numbers are those at which the loop reproduces DM's reboil ratio, not a
  design optimum.
* **Start far from the solution and the loop fails.**  Moving the draw or
  the recovery distillate by a few per cent from another converged state, in
  one step, did not converge (the top stages' liquids split, or the second
  pass of the recycle stalls); the case declares the converged interior and
  recycle of THIS specification (`0/internalStates/`, `0/recycle`).  The set
  of split stages is fixed during a solve; a set that follows the solve is
  architecture item C566.  Tried earlier on scratch copies of the old spec:
  draw 2.62 kmol/h with r = 8 and 10 REFUSED by name (r below the lever
  ratio, 13.15 at that draw); r = 13.5, 15 and 18 converged to the same
  products with V/B 8.14, 8.99 and 10.69 (more reflux than the clean split
  buys nothing); draw 1.31 kmol/h not converged at any r tried.  A larger
  reflux on the recovery column does not lower the ethanol in its water
  (0.5 % at 2.5): only its distillate does, at the price of water in the
  dry ethanol (1.358 kmol/h: water 9e-4, ethanol 99.85 %).


* **The decanter works high on the binodal.**  Its layers lie between the last
  two measured tie lines of Bancroft & Hubard, where the two liquids differ by
  0.09 in ethanol only; a small error in the set there moves the lever ratio a
  great deal.
* **More than one steady state.**  From the engine's default seed the
  dehydrator alone converges to a column whose benzene ends near stage 14 and
  whose bottoms keeps water (first version of this case; Rovaglio & Doherty,
  *AIChE J.* **36** (1990) 39).  The case declares both interiors
  (`0/internalStates/`) so that the run is the designed process.
* **The make-up fixes the benzene in the ethanol.**  Benzene leaves the
  process only with the ethanol, so 0.003 kmol/h of make-up IS 0.064 mol % in
  the product; a smaller make-up gives a purer product and a stiffer problem.
* **The recovery column is sized to leak.**  Nine stages with the distillate above give water at 99.85
  mol %; fourteen or more give water with under 0.06 % ethanol, and the loop
  then dries until the recovery column's distillate nears its distillation
  boundary.
* **Steam.**  262.1 kW for 4.6983 kmol/h of ethanol (2.74 hl/h at 0.7893 kg/L)
  is about 157 kg of steam per hectolitre (latent heat 2200 kJ/kg), from a
  spirit already at 0.884.  It is NOT comparable with the 300-350 kg/hl of
  the patents, which count the whole apparatus from a 5-7 % mash.
* The vapour is an ideal gas; the benzene Cp and vapour-pressure records are
  used 1-3 K beyond their declared ranges at the bottom (announced in the log).
