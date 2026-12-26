# C218/C219: a chapter that turns extraction stages into a machine

Status: design, 2026-12-25.  EduTools only; no engine change, no shipped case change.  Tool id `extractor-hardware`, title
"Extractor hardware", in `absorption-extraction` right after `hunter-nash`.  ONE chapter.  Engine of the build that ended today
(`make_c1075.log`); all runs are scratch copies under /tmp/claude-0/s/399902235431/scratchpad/c218.lnge (scripts `run.py`, `run2.py`, `hw.py` there).

## The engineering question

Five ideal stages take 99.5 % of the acetic acid out of 10 t/h of water with 20 t/h of MIBK (the shipped case
`steady/absorption/extract03_acetic_acid_mibk_perry`, flows times 100).  The stage model says nothing about the vessel.  How wide must
a column be so that the drops still rise against the water, how tall, and when is a row of mixer-settlers the better machine?

## Bad news first

1. **The engine has no extractor hardware at all** (verified).  `src/unitOperations/separation/Extractor.cpp` has `stages`, the
   shortcut check and `hets` + `hetsSource` (lines 836-856: height = N x HETS, "no stage efficiency enters").  No drop, holdup, slip,
   flooding, diameter, stage efficiency, settler.  `grep -ri interfacial src/` finds no liquid-liquid interfacial tension.  So every
   hardware number of the chapter is RECORDER ARITHMETIC on engine flows, densities and viscosities, declared as such on the page
   (as `c1062_condensing_rows.py` does).  The engine supplies: the cascade (flows, compositions, recovery against N and solvent ratio)
   and, through `propertyPoint` (`rho_liquid_kernel`, `viscosity_liquid`), density and viscosity of both phases at both ends.
2. **Interfacial tension cannot come from the engine.**  Only the surface tension against vapor exists, for 88 of 662 components;
   MIBK has none (`propertyPoint` refuses: "the record has no surfaceTension block").  The difference of the two surface tensions is
   a tempting shortcut and is wrong: water 72.31 and toluene 28.66 mN/m at 20 degC (engine) differ by 43.6; measured interfacial
   tension 35.4 (source R4).  The chapter shows this as the reason why the value is measured, and uses READ values only.
3. **Kumar and Hartland, Thornton, Gayler: none could be read in the original.**  The ETH thesis of Kumar sits behind a script
   barrier (not circumvented); the journal papers are not open.  What WAS read: a public US report (R1) that states and derives the
   slip relation of Gayler, Roberts and Pratt and Thornton's flooding point, and says where it fails.  The chapter names the relation
   "as given in R1".  No drop-size correlation is used: the drop diameter is a DECLARED input, bounded by ten measured runs (R3).
   The Kumar-Hartland part of the brief should be DROPPED.
4. **No measured flooding point could be read as numbers.**  ORNL-3890 (2200 points, pulsed plates) is a scanned coded table;
   ORNL-TM-3140 has mercury-water points only in figures.  What the arithmetic IS held to: ten measured runs of holdup and drop size
   in a stirred column (R3, CC BY 4.0).  Honest wording: "the slip relation is held to seven measured holdups; the flooding point is
   its maximum, derived, not measured here".
5. **A printed column of the source is inconsistent with its own formula** (found by the second route).  R3 prints U_slip; recomputed
   from its own definition U_d/phi + U_c/(1 - phi), flows and the 113 mm diameter, the four equal-flow runs agree within 1.2 %, the six
   unequal-flow runs differ by -22 to +27 % and agree only if the two flows are exchanged.  The holdups follow the header (phi grows
   with the second flow).  The page recomputes slip from the primary numbers and says so in one line; it does not use the printed column.
6. **Marangoni**: supported only as "mass transfer changes coalescence": R1 reports the characteristic velocity of water-acetone-toluene
   2.6 times higher with transfer from solvent to water.  The word Marangoni is not in a read source: use "direction of transfer".
7. **HETS**: no value for this system.  R2 (a review) spans 2 to 4 in up to 5.5 to 12.5 ft for pulsed columns: a factor of up to 75 (0.05 to 3.8 m).
   The chapter teaches that spread; the height of the decision is a pilot number the student must ask for, shown for three declared values.
8. C1029 respected: no run with one stage.  `Treybal` Ch. 10 and `Perry` Sec. 15 (already in lessonReferences, PDFs on the laptop) were
   NOT readable here; a builder on the laptop may add a flooding example from them, but nothing below depends on it.

## Measured on the engine (commands: `python3 run.py`, `python3 run2.py`; each run `choupoSolve .` on a copy, 0.5 s)

extract03 with every flow times 100 (feed 10 t/h, 20 wt % acid; solvent 20 t/h), 25 degC, UNIFAC as shipped.  Scaling is exact:
N = 5 gives the shipped compositions to all printed digits (x_E,acid 0.102107, x_R,acid 0.000471).

| ideal stages N | acid recovered | sweeps | N by the unit's shortcut check |
|---|---|---|---|
| 2 | 93.48 % | 42 | 2.00 |
| 3 | 97.77 % | 62 | 3.07 |
| 4 | 99.09 % | 81 | 4.14 |
| 5 | 99.51 % | 98 | 5.18 |
| 6 | 99.64 % | 113 | 6.14 |
| 7 | 99.69 % | 126 | |
| 8 | the engine stops: not converged after 73 sweeps (balance off 4.3e-5) | | |
| 9 | 99.71 % | 147 | |
| 10 | 99.71 % | 157 | 7.85 |

The recovery stops near 99.7 %: the recycled solvent carries 0.1 wt % acid, so the raffinate cannot go below what that solvent leaves.

| solvent/feed by mass (N = 5) | recovery | extract kmol/s | raffinate kmol/s | density difference at the feed end, kg/m3 |
|---|---|---|---|---|
| 1.0 | 95.94 % | 0.05499 | 0.10538 | 994.6 - 842.1 = 152.5 |
| 1.5 | 98.97 % | 0.07329 | 0.10097 | |
| 2.0 | 99.51 % | 0.09106 | 0.09708 | 993.4 - 825.4 = 168.0 |
| 3.0 | 99.70 % | 0.12634 | 0.08956 | 992.9 - 818.8 = 174.1 |

Properties, `choupoProps` `propertyPoint` at 25 degC on the stage compositions of the N = 5 run (case p1 in the scratch folder):

| liquid | density kg/m3 | viscosity mPa s |
|---|---|---|
| raffinate phase, stage 1 (feed end) | 993.4 | 0.8927 |
| extract phase, stage 1 (leaves) | 825.4 | 0.6752 |
| raffinate, stage 5 (leaves) | 991.5 | 0.8882 |
| extract phase, stage 5 (solvent end) | 804.0 | 0.6003 |
| feed | 1006.1 | 0.9047 |
| pure MIBK / pure water | 796.5 / 997.0 | 0.5413 / 0.8899 |

Volume flows (mass flow / density): extract 23.58 t/h = 28.57 m3/h, feed 9.94 m3/h, solvent 25.11 m3/h, raffinate 6.42 t/h = 6.47 m3/h.
The feed end is the loaded end (28.57 + 9.94 = 38.5 m3/h); the column is sized there.  The extract carries 7.4 wt % water: UNIFAC
dissolves too much water in MIBK (known, `props/compare/lle01_acetic_mibk_perry`, verdict `misses`); the page repeats that in one line.

Second system, written by the recorder from extract03 (components water, acetone, toluene; 20 degC; feed 10 t/h with 5 wt % acetone,
solvent 10 t/h toluene): N = 3 recovers 89.42 %, N = 5 96.35 % (121 sweeps), shortcut 3.00 and 5.00.  Engine against the read values
of R4 at 20 degC: water 998.2 / 998.0 kg/m3, toluene 866.4 / 864.0, viscosity toluene 0.590 / 0.586 mPa s, water 1.001 / 0.963 (the
read value is for mutually saturated liquids).  This is the system with a READ interfacial tension, used in sections 2 and 8.

## Recorder arithmetic (`python3 hw.py`; g = 9.80665 m/s2; declared on the page as arithmetic, not as engine output)

**One drop** of the extract phase in the raffinate phase at the feed end (difference 168.0 kg/m3, continuous 993.4 kg/m3, 0.8927 mPa s).
Rigid sphere: weight less buoyancy equals drag, with the drag law the engine itself uses for particles,
C_D = 24/Re (1 + 0.15 Re^0.687) below Re 1000 (`src/unitOperations/hydraulics/PneumaticConveyor.H:86`), solved by substitution.

| drop diameter mm | Stokes mm/s | with the drag law mm/s | Re |
|---|---|---|---|
| 0.05 | | 0.254 | |
| 0.1 | 1.03 | 0.99 | 0.1 |
| 0.2 | 4.10 | 3.63 | 0.8 |
| 0.5 | 25.6 | 15.5 | 8.6 |
| 1 | 102.5 | 35.6 | 40 |
| 2 | 410 | 70.4 | 157 |
| 3 | 923 | 100.7 | 336 |

Stokes is right below 0.2 mm and wrong by a factor of 5.8 at 2 mm.  A real drop is not rigid (inner circulation makes a clean drop
faster, traces of surfactant make it rigid again, a large drop flattens and oscillates): the table is an upper-middle estimate, said so.

**Many drops** (R1 Eq. 6.1): V_d/phi + V_c/(1 - phi) = V_K (1 - phi); V_d, V_c superficial velocities (m/s) of the dispersed and continuous
phase, phi holdup (volume fraction of drops), V_K characteristic velocity (m/s): the mean drop velocity when few drops rise in still liquid.
Flooding = the largest V_d the relation allows at a given V_c (dV_d/dphi = 0), worked on the page:
V_cf = V_K (1 - 2 phi_f)(1 - phi_f)^2, V_df = 2 V_K phi_f^2 (1 - phi_f), phi_f = 2/(3 + sqrt(1 + 8 V_cf/V_df)) (R1 Eqs. 6.4-6.6; rederived here).

Feed end of the shipped separation, organic dispersed (V_c/V_d = 9.94/28.57 = 0.348): phi_f = 0.404.  Curve V_d(phi) at V_K = 50 mm/s and
V_c = 3.39 mm/s: 2.20, 4.12, 7.15, 9.05, 9.74, 9.60, 9.11, 6.92 mm/s at phi = 0.05, 0.1, 0.2, 0.3, 0.4, 0.45, 0.5, 0.6: a maximum, 9.74.

| V_K mm/s (what it stands for) | organic dispersed: V_df + V_cf mm/s, diameter at 50 % of flood | aqueous dispersed (V_c/V_d = 2.874, phi_f = 0.253) |
|---|---|---|
| 100 (free 3 mm drops, no internals) | 19.48 + 6.78; 0.815 m2, 1.02 m | 9.58 + 27.52; 0.577 m2, 0.86 m |
| 50 | 9.74 + 3.39; 1.63 m2, 1.44 m | 4.79 + 13.76; 1.15 m2, 1.21 m |
| 20 (stirred column, order of R3) | 3.90 + 1.36; 4.07 m2, 2.28 m | 1.92 + 5.50; 2.88 m2, 1.92 m |

Holdup at 50 % of flood (smaller root of the relation): 0.115 with the organic phase dispersed, 0.060 with the aqueous; it does not
depend on V_K.  Area per volume a = 6 phi/d (2 mm drops): 345 against 181 m2/m3.  Diameter goes with V_K^(-1/2): 5 times slower drops, 2.2 times wider.

**Ten measured runs** (R3: stirred column 113 mm by 700 mm, six-blade impellers 50 mm, D2EHPA in kerosene dispersed in a nitrate solution;
area 0.01003 m2; 36 L/h = 0.997 mm/s).  Slip and V_K = slip/(1 - phi) recomputed from the printed flows, d32 and phi:

| run | Q_c, Q_d L/h | rpm | d32 mm | phi | slip mm/s (printed) | V_K mm/s | a = 6 phi/d32 (printed) m2/m3 | part of flood |
|---|---|---|---|---|---|---|---|---|
| 1 | 36, 36 | 140 | 2.44 | 0.042 | 24.78 (24.62) | 25.87 | 103.3 (104.06) | 0.26 |
| 2 | 36, 36 | 160 | 2.21 | 0.052 | 20.23 (20.47) | 21.34 | 141.2 (139.51) | 0.32 |
| 3 | 36, 36 | 180 | 2.07 | 0.063 | 16.89 (16.78) | 18.03 | 182.6 (183.99) | 0.37 |
| 4 | 36, 36 | 200 | 1.89 | 0.076 | 14.20 (14.28) | 15.37 | 241.3 (239.89) | 0.44 |
| 5 | 36, 30 | 180 | 1.91 | 0.054 | 16.44 (19.22) | 17.38 | 169.6 (170.91) | 0.34 |
| 6 | 36, 42 | 180 | 2.19 | 0.073 | 17.01 (15.01) | 18.35 | 200.0 (198.75) | 0.41 |
| 7 | 36, 48 | 180 | 2.29 | 0.079 | 17.91 (14.14) | 19.45 | 207.0 (205.91) | 0.42 |
| 8 | 30, 36 | 180 | 2.03 | 0.060 | 17.50 (14.81) | 18.62 | 177.3 (178.68) | 0.34 |
| 9 | 42, 36 | 180 | 2.11 | 0.066 | 16.35 (18.57) | 17.51 | 187.7 (189.09) | 0.41 |
| 10 | 48, 36 | 180 | 2.14 | 0.070 | 15.67 (20.21) | 16.85 | 196.3 (194.92) | 0.44 |

Seven runs at 180 rpm: V_K = 18.03 mm/s on average, 16.85 to 19.45 (+-7 %).  With that one number the relation returns the seven holdups
within -8 to +9 % (0.0518 for 0.054; 0.0865 for 0.079; 0.0646 for 0.070).  From 140 to 200 rpm: drops 2.44 to 1.89 mm, V_K 25.9 to 15.4 mm/s
(-41 %, so 41 % less flow at flood, or a column 30 % wider), area 103 to 241 m2/m3 (2.3 times).  Gadolinium extracted (printed): 72.4, 85.9, 89.1, 95.1 %.
The properties of this pair are not printed, so no single-drop velocity is computed for it: the comparison "a stirred column moves drops
of 2 mm at about 20 mm/s, a free rigid drop of 2 mm in the shipped pair makes 70" is across two systems and is worded as an order of size.

**Read numbers used as they are.**  R4, 20 degC: toluene-water 35.4 mN/m (998, 864 kg/m3), butyl acetate-water 13.5 (997.6, 880);
R5: butanol-water 1.75 (985.6, 846; 1.429 and 3.360 mPa s).  Length sqrt(sigma/(delta rho g)) where buoyancy equals interfacial force:
5.19, 3.42 and 1.13 mm (a scale for the largest drop, not a correlation).  R2: settlers scale on flow per horizontal area; axial velocity
not above 10 mm/s; coalescence in a uranium extraction doubled from 10 to 25 degC; mixer-settler stage efficiency 75 % "possible", up to
99 %; a perforated-plate column on water-toluene-diethylamine 2 to 15 % per plate; pulsed-column HETS 2 to 4 in, 7 to 8 in, 13 in, 2.5 ft, 5.5 to 12.5 ft.
Settling arithmetic (drag law, shipped pair): drops of 0.5, 0.2, 0.1, 0.05 mm rise 0.5 m in 32 s, 2.3 min, 8.4 min, 33 min.

## Sections (each: one idea, one worked example on the numbers above, one figure that the text reads)

1. **What the stage model does not ask.**  The extractor block of the case: stages, solvent, temperature.  No diameter, no drop.  Table of
   recovery against N (Example 1: the fifth stage buys 0.42 points, the sixth 0.13, none reaches 99.8 %).  Figure 1: recovery against N
   with the N = 8 gap marked "no result".  Reads: where more stages stop paying; not read: any height.  Links `hunter-nash`, `kremser`
   (stage count), `stages-to-hardware` (the same step for distillation).
2. **Which liquid becomes drops.**  Image: oil shaken in water.  Two flows: 28.6 m3/h of solvent phase, 9.9 of water phase.  Rule: disperse
   the larger flow (more area: 345 against 181 m2/m3), keep the phase that wets the internals continuous.  Example 2: both choices from the
   table.  Exception: R1 reports that when the dispersed phase wets the plates the slip rises with holdup and the relation no longer fits.
   Figure 2: the column drawn twice, drops rising or falling, interface at top or bottom.
3. **One drop: buoyancy against drag.**  Hand example first: a 0.1 mm drop, Stokes, 1.03 mm/s, with small numbers; then 2 mm, where Stokes says
   410 mm/s and the drag law 70.  Example 3.  Figure 3: velocity against diameter, log-log, Stokes line and drag-law curve, the three scale
   lengths of section 8 as marks.  Not shown: circulation, oscillation.  Links `solid-liquid-separation` and `fluidised-beds` (terminal
   velocity has its home there: one paragraph and the link, no second derivation), `dimensionless-groups` (Re).
4. **Many drops: holdup and slip.**  Image: people on a crowded stair.  Definition of superficial velocity, holdup, slip; the relation of R1;
   Example 4: run 3 of the measured table by hand (0.997/0.063 + 0.997/0.937 = 16.89 mm/s).  Figure 4: seven measured holdups against the
   holdups from one V_K (parity), and V_K against rpm.  Reads: +-9 %; one V_K per stirrer speed, not per column.
5. **Flooding is the top of a curve.**  Figure 5: V_d against phi at fixed V_c, maximum at phi_f; control A moves V_c/V_d over recorded ratios
   (0.2, 0.348, 1, 2.874, 5) and the curve and phi_f move.  Example 5: phi_f = 2/(3 + sqrt(1 + 8 x 0.348)) = 0.404 and V_df = 9.74 mm/s.
   States: derived, not measured here; R1 lists authors who found V_K not constant.
6. **Diameter.**  Example 6: 28.57 m3/h / (0.5 x 9.74 mm/s) = 1.63 m2, 1.44 m.  Figure 6: diameter against V_K for both choices of the
   dispersed phase, with the stirred range of R3 and the free-drop values shaded.  Control B: part of flood 0.4, 0.5, 0.6, 0.7 (declared).
   Reads: the machine sets V_K; stirring harder widens the column.
7. **Capacity against area: the trade of every agitated extractor.**  The four runs at 140 to 200 rpm: area 2.3 times, V_K -41 %, extraction
   72 to 95 %.  Example 7.  Figure 7: area and V_K against rpm on two panels.  Link `diffusion-and-films`, `one-flux-many-units`
   (the coefficient that multiplies a), `transfer-unit` (height = H x N).
8. **Height: efficiency and HETS.**  A real mixer-settler stage is 75 to 99 % of an ideal one: 5 ideal stages are 6 or 7 units.  A plain
   perforated plate at 2 to 15 %: 33 to 250 plates.  HETS read in one review spans 0.05 to 3.8 m.  Example 8: 5 x 0.2, 0.5, 1.0 m = 1, 2.5,
   5 m (the engine prints this product with `hets` and its source; one recorded run with `hetsSource` naming R2).  Figure 8: bars of the read
   HETS and efficiencies on a log axis.  Scale lengths 5.2, 3.4, 1.1 mm for the three test pairs: low interfacial tension gives small drops,
   much area, slow settling.  Link `packing-correlations` (the same lesson for gas-liquid).
9. **Mixer-settlers, settling, and choosing.**  Image: a salad dressing left to stand.  Example 9: 38.5 m3/h through settlers that give
   0.1 mm drops 8.4 min: 5.4 m3 each, 7 units 38 m3 of liquid, against 4.07 m2 x 2.5 m = 10 m3 for the stirred column.  Figure 9: time to
   rise 0.5 m against drop size (32 s to 33 min).  Decision table (few rows, each rule with its exception): few stages and large flow or
   solids -> mixer-settlers (exception: solvent inventory, haze from hard stirring); many stages, small footprint -> agitated column
   (exception: low interfacial tension, emulsions); very easy systems -> column without moving parts (exception: tall, few stages per metre);
   density difference small or liquids that degrade -> centrifugal machine (named only; R2 reviews them; no arithmetic).
   The exceptions with their numbers: density difference 152 instead of 174 kg/m3 at solvent/feed 1 (drops 12 % slower in Stokes' range, and
   zero at the plait point, link `hunter-nash`); direction of transfer (factor 2.6, R1); surfactant and solids at the interface (R2).

**Problems (4, worked).**  P1 diameter for solvent/feed 3 (flows from the table: extract 0.12634 kmol/s; the recorder stores its volume flow).
P2 holdup of run 7 from V_K = 18.03 mm/s and the two flows (0.0865; measured 0.079).  P3 aqueous phase dispersed: diameter and area, and which
to choose.  P4 the toluene pair: free drop of 2 mm (recorder row), flood, diameter at 10 t/h each, and the height for N = 5 at a declared HETS.
**Quiz (7).**  (1) flooding means: the continuous phase can no longer pass the drops [tempting: column full of liquid, it always is]; (2) doubling
drop size in Stokes' range: 4 times [2 times: linear thinking]; (3) at 2 mm Stokes overestimates by: about 6 [10 %: "laws are nearly right"];
(4) more stirring: more area, less capacity [both more]; (5) phi_f depends on: the flow ratio only [on density difference: that sets V_K, not
phi_f]; (6) the engine's 5 stages are: ideal, the machine needs more [real plates]; (7) low interfacial tension: small drops, good transfer, hard
settling [always good].

## Place, files, recorder

* Tree: `absorption-extraction`, after `hunter-nash`, label "Extractor"; why: "From ideal extraction stages to a machine: drops, flooding,
  diameter, height, mixer-settlers."  seeAlso from the `stages-to-hardware` node.  Registry blurb: "Drops, flooding, diameter and height of a
  liquid-liquid extractor."
* Recorder `bin/curate/c218_extractor_rows.py` (`--check` re-runs N = 5 and the property points): 8 cascade runs on N (2 to 10 without 8; the
  refusal of 8 recorded as a row with its message), 4 on solvent ratio, 1 with `hets`, 2 toluene runs, 2 `choupoProps` runs (about 20 points):
  17 engine runs, under 30 s.  Then the arithmetic above (drop table, curves at five flow ratios, flood, diameters, ten measured runs typed
  once in the recorder with their source), all into `extractorHardwareTable.json`.  Cases are copies of extract03 in a temporary folder.
* Tests: balances of every run, slip of runs 1 to 4 within 1.5 % of the printed, holdups within 10 %, phi_f formula against the maximum of
  the curve found numerically, directions (more rpm: more area, lower V_K), counts.
* Theory Guide `sec:extractor-hardware-read` beside the extractor's section: what the engine computes (`Extractor.cpp:836-856` height;
  KPIs 749-781; shortcut 826-829), then the declared arithmetic (drop balance with the constants of `PneumaticConveyor.H:86`, the slip
  relation, the flooding point derived) marked "not implemented in the engine".  EduTools Guide section; docs/ai; PDFs.

## References (verified here unless said)

R1 Burkhart, L. (1979). Survey of simulation methods for modeling pulsed sieve-plate extraction columns. UCRL-15101, Ames Laboratory.
   doi 10.2172/6037742 (Crossref: title, author, 1979 matched; PDF text read, section 6.1-6.2).
R2 Geier, R. G. (compiler); Browne, L. M. (1977). Solvent extraction equipment evaluation study. Part 1. Review of the literature.
   BNWL-2186 (Pt. 1). doi 10.2172/7310396 (Crossref matched; section 3.5.2 and the HETS and efficiency lines read; OCR text, re-read each
   number on the PDF page before it is typed).
R3 Torkaman, Rovais, Asadollahzadeh, Torab-Mostaedi, Saremi (2024). Scientific Reports 14, 4902. doi 10.1038/s41598-024-52961-0
   (Crossref matched; CC BY 4.0; Table 1 and the apparatus paragraph read through Europe PMC, PMC10901875).
R4 Ravandeh, Khooshechin (2025). Scientific Reports 15, 25903. doi 10.1038/s41598-025-10084-0 (Crossref matched; CC BY 4.0; Table 2 read;
   the row labels were lost in the XML and were matched by value to R5: the builder reads them on the page).
R5 Ardestani, Ghaemi, Safdari, Hemmati (2022). RSC Advances, doi 10.1039/d1ra08723a (PMC8981092, Table 3 read).  NOT checked on Crossref
   and its license was not found in the XML: verify both, or drop the butanol row.
Not used because unread: Thornton, Gayler-Roberts-Pratt, Kumar-Hartland originals; Treybal Ch. 10; Perry Sec. 15.

## Risks

* The whole hardware half is arithmetic outside the engine.  The page must say so once, plainly, at section 3, and CLAUDE section 2
  ("one quantity, one value") holds: every number shown twice comes from the one table.
* The rigid-sphere drag law for a liquid drop is a model choice with no anchor in this chapter; the measured anchor is on holdup only,
  in another liquid pair.  V_K for the shipped pair is therefore a RANGE (20 to 100 mm/s) and the diameter a range (1.0 to 2.3 m).  The
  decision the student takes is "which machine and what to ask the pilot plant", with a number for each case, not one certified diameter.
* R2 is a nuclear-fuel review of 1977 read as OCR; R3 and R4 are recent papers from one group.  None is a handbook.  If the laptop session
  reads Perry Sec. 15, a design fraction of flood and typical HETS by machine can replace the declared ones.
* UNIFAC puts 7.4 wt % water in the extract: the volume flow of the dispersed phase is a little high.  Said in the limits.
* Possible gate conflict: reference R5 (license); the phrase "characteristic velocity" needs a concept entry.

## Engine findings (nothing fixed)

1. extract03 with `stages 8` does not converge (73 sweeps, balance off 4.304e-5, best 2.147e-5) while 7, 9 and 10 converge (126, 147, 157
   sweeps); flows times 100, nothing else changed.  The error text suggests the feed may not split, which is not the cause.
2. The unit's shortcut check prints N = 7.85 for a cascade of 10 (recovery pinched by the acid in the solvent); it is labeled a check, but
   a reader sees two stage counts that differ by 2.
3. The report prints "Solvent / feed = 0.42" with no basis; it is molar; the case's own text says 2 by mass.  One quantity, two values on screen.
4. The header reads "Stages (theoretical, HARDWARE)": the two words contradict each other for a reader.
5. No liquid-liquid interfacial tension anywhere; `surface_tension` refused for MIBK (no block); 88 of 662 components have one.
6. `propertyPoint` aborts the whole run when one declared key cannot be produced for one point (fatal on the first point), so a recorder
   cannot ask "where available".
7. No LL settler or decanter sizing: `DrumSize.cpp` prices drops in vapor only; decanter cases are equilibrium splits.

## What the chapter changed (2026-12-25)

- **Measured columns with the chapter's own liquids exist.**  This note says of HETS "no value for this system".  R2, Table 42 (page 5-2), lists seven
  test columns, 1 to 12 in. wide, with methyl isobutyl ketone, water and acetic acid: HETS 2.2 to 10.0 in. (0.056 to 0.25 m) and
  throughputs of 2140 to 8100 lb/(ft2 h).  For the 30 t/h of the example these loads give 0.98 to 1.91 m, a second route to the range 1.02 to 2.28 m
  of the declared characteristic velocities.  Both are on the page; the heights of figure 8 are now four of these and three of metals.
- The `hets` run declares 9 in. (0.2286 m, the widest of those columns, 12 in.) and prints 1.143 m.
- The butanol row is dropped: its article (RSC Advances 2022) is CC BY-NC.  Two pairs of liquids are left.
- Plates at 15 % are 34, not 33 (rounded up).  50 % of flooding has a read source: Redon, in R2, page 2-64.
- R1 prints equation 6.5 with the square on the holdup, not on the bracket; the derivation and its equation 6.6 need (1 - phi)^2.
- R2, page 5-1, prints 37 in. where its Table 42 has 3.7 in.; 81 % of a compartment of 3 in. gives 3.7.
- The characteristic velocity is called "characteristic velocity of the drops": the dimensionless-groups chapter uses the short name in another sense.
