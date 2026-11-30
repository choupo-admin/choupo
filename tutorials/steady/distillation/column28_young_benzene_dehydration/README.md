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

## What is public here

* ethanol-water: the catalogue NRTL record.
* benzene-water and ethanol-benzene: the named set `ternaryEWB` of the two
  catalogue pair records, with the six ternary terms carried in
  `constant/thermoPhysPropDict` (extended NRTL; Theory Guide
  `sec:pairs-benzene-joint`, `sec:nrtl-ternary`).  The set is Choupo's own
  regression on the tie lines of Bancroft & Hubard (1942, 25 C), the benzene +
  water solubility of Jou & Mather and the ethanol + benzene bubble
  temperatures of Wang et al.; its witness is
  `tutorials/props/scan/nrtl_ternary_ethanol_water_benzene`.
* The case is sealed: every record it reads is under `constant/`.

## The process

| unit | what it is | specifications |
|---|---|---|
| `column28` | dehydrator, 40 stages, 1.01325 bar; spirit 5.49 kmol/h (ethanol 0.8554) and the recycle on stage 8, benzene make-up on stage 2; decanter at 298.15 K, the whole benzene-rich layer refluxed | water-rich layer 2.62 kmol/h; make-up 0.003 kmol/h |
| `recovery` | entrainer-recovery column, 9 stages, feed (the water-rich layer) on stage 4, total condenser | distillate 1.8221 kmol/h (= 2.62 - 0.7979, the feed's water at 99.5 mol %); reflux ratio 1.5 |

One tear, the stream `recycle` (Wegstein).  The dehydrator's reflux ratio, the
boil-up and every duty are results.

The two changes against the first version of this case (one column, decanter
at 335 K), each taken from the sources below:

1. **The decanter is cooled to 25 C.**  The public set's tie lines were fitted
   at 25 C only; at 335 K the layers were an extrapolation next to the model's
   plait point.  A subcooled decanter is the textbook practice (table, row 2).
2. **The water-rich layer is no longer a product.**  It goes to the recovery
   column and what is not water returns, so the process has two outlets only:
   ethanol and water.

## What the model says (this run)

| quantity | value |
|---|---|
| dry ethanol, 4.6951 kmol/h, 351.39 K | ethanol 0.99936, benzene 6.4e-4, water below 1e-9 |
| water, 0.7979 kmol/h, 371.79 K | water 0.9950, ethanol 0.0050, no benzene |
| ethanol recovered dry, whole process | 99.91 % of the feed's ethanol (4.6921 of 4.6961 kmol/h) |
| ethanol leaving the dehydrator dry, per pass | 81.4 % of what enters it (4.6921 of 5.7613 kmol/h) |
| top vapour (337.86 K) | 0.330 / 0.162 / 0.508 |
| benzene-rich layer at 298.15 K, 0.866 of the condensate | 0.318 / 0.122 / 0.560 |
| water-rich layer, 2.62 kmol/h | 0.408 / 0.422 / 0.170 |
| recycle, 1.8221 kmol/h | 0.585 / 0.170 / 0.245 |
| reflux ratio of the dehydrator (result) | 6.46 |
| reboilers | 221.6 kW (dehydrator) + 53.7 kW (recovery) |
| stage liquids that split | none, in either column (tangent-plane test) |

Effect of the two changes together (same spirit, same 40 stages):

| | one column, 335 K (first version) | two columns, 298.15 K (this case) |
|---|---|---|
| ethanol recovered dry | 73.3 % | 99.91 % |
| dry ethanol | 3.4479 kmol/h, 0.99904 | 4.6951 kmol/h, 0.99936 |
| benzene make-up | 0.3408 kmol/h (6 % of the feed) | 0.003 kmol/h |
| reflux ratio | 4.84 | 6.46 |
| reboiler duty | 141.5 kW | 275.3 kW in all |
| decanter layers | 0.525/0.333/0.142 and 0.335/0.046/0.619, extrapolated | 0.408/0.422/0.170 and 0.318/0.122/0.560, between two measured tie lines |

The decanter's cooling alone, without the recovery column, is worth 83.7 % of
the ethanol dry (73.3 % at 335 K): one column, decanter at 298.15 K, bottoms
0.99900 ethanol, reflux 6.45, benzene make-up 0.32 kmol/h.  This is a
constant-molar-overflow DESIGN figure of the scratch tool, not an engine run.
The recovery column brings it to 99.91 % and the make-up to 0.003 kmol/h.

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
| 1 | overhead vapour | "approaching" the ternary azeotrope (SHR p. 344): measured 338.0 K, 0.228/0.233/0.539 (Young); the public set's own azeotrope 337.53 K, 0.284/0.189/0.528 | 337.86 K, 0.330/0.162/0.508 | met in temperature (0.3 K above the set's azeotrope); drier than the azeotrope by 0.03 in water, as a whole-layer reflux requires |
| 2 | decanter temperature | subcooled, 298 K (DM p. 372, design 2; Perry Fig. 13-49; MM p. 5413); 305-315 K in a plant (KS p. 1302) | 298.15 K | met |
| 3 | water-rich layer | measured at 25 C (BH Table IV, rows 11 and 12): 0.411/0.456/0.133 and 0.418/0.372/0.211.  At the azeotrope's own tie line, 64 C, by another model: 0.439/0.498/0.063 (SHR p. 344) | 0.408/0.422/0.170 | met against the measurement (between rows 11 and 12, within 0.01 in ethanol).  NOT SHR's layer: this decanter sits on an upper tie line (as DM's designs 1 and 2, Fig. 8.13), SHR quotes the azeotrope's |
| 4 | benzene-rich layer | BH rows 11 and 12: 0.293/0.126/0.581 and 0.331/0.166/0.503.  SHR p. 344: 0.184/0.026/0.790 | 0.318/0.122/0.560 | met against the measurement; not SHR's tie line (row 3) |
| 5 | reflux ratio | r = L/D, the whole liquid returned over the entrainer-lean distillate (DM eq. 8.8, p. 369), bounded below by the lever ratio phi of the layers (eqs 8.7 and 8.11, pp. 368-369); 1.1-1.5 times a minimum of 12.23 with the decanter subcooled to 298 K, i.e. 13.5-18 (DM pp. 372-373) | 6.46 = 16.918 kmol/h of benzene-rich layer over 2.62 kmol/h of water-rich layer | SAME DEFINITION, NOT MET: 6.46 is DM's r at its lower bound r = phi (the clean split); DM's 13.5-18 return part of the water-rich layer too.  With V = (r + 1) D (DM eq. 8.12, p. 373) and V/B = 4.26, DM's distillate is 0.22-0.29 of the bottoms; here it is 0.56 (2.62 / 4.695).  The miss is the SIZE OF THE WATER-RICH DRAW, set by the tie line the decanter sits on (row 3), not the definition.  See Limits |
| 6 | boil-up | reboil ratio V/B = 4.26 (DM p. 373) | 4.18 for the dehydrator in the rigorous run, read from the solved stage traffic (KPIs `V_boilup_kmol_h` = 19.61 and `boilupRatio` = 4.177; B = 4.695 kmol/h).  The constant-molar-overflow relaxation the specifications came from was designed at 4.26 | met within 2 % |
| 7 | dehydrator bottoms | 99.9 mol % ethanol (DM p. 370); "nearly pure" (SHR p. 346) | 99.936 mol % | met |
| 8 | fate of the water-rich layer | to an entrainer-recovery column whose distillate returns to the azeotropic column; water 99.5 mol % (SHR p. 346; DM p. 370) | built so; water 99.50 mol % | met |
| 9 | ethanol dry per pass | not printed; derived from the layer of row 3 (SHR's 0.88 or BH's 0.49 mol of ethanol per mol of water, with this spirit): 85-92 % once through | 0.97 mol/mol in the layer; 81.4 % per pass | BELOW the derived 85-92 %: this layer is richer in ethanol than the derived ones (row 3), so more ethanol goes to the recovery column and round the recycle; the whole process still recovers 99.91 % (row 10) |
| 10 | ethanol recovery, process | two outlets only: 99.9 % with the water at 99.5 mol % (DM p. 370, derived); Perry Fig. 13-49: 83.0 kmol/h of bottoms from 85.6 of ethanol fed, 97 % | 99.91 % | met |
| 11 | steady states | several for the same specifications (SHR p. 347; Perry Ex. 13-10) | the interiors are declared | see Limits |
| 12 | two liquids on the trays | avoided (SHR p. 344) | none | met |

## Limits, said plainly

* **The reflux ratio 6.46 is half the 13.5-18 of Doherty & Malone** (row 5),
  on the same definition (L/D, DM eq. 8.8, p. 369).  The decanter can now
  return part of the water-rich layer (`aqueous { product <flow>; }` with
  `refluxRatio`), and this was tried on scratch copies of this case with the
  same 2.62 kmol/h draw: at r = 8 the process converges (same products, same
  layers, every stage one liquid) but the boil-up ratio rises from 4.18 to
  5.05 and the dehydrator's reboiler from 221.6 to 268.1 kW; at r = 10 and
  13.5 the run does NOT converge: the tangent-plane test finds stage 1
  marginally unstable (tm -2e-4 and -1.6e-3 at 337.8 K) and the two liquids it
  is split into differ by 1e-4 in mole fraction (0.389/0.054/0.557), i.e. the
  stage sits at a critical point of the set's surface at the column's top
  temperature.  The set was fitted to tie lines at 25 C only; where its
  two-liquid region ends at 338 K has no measurement behind it here.  DM reach
  13.5-18 at V/B = 4.26 with a distillate about half of this one (row 5),
  which needs a decanter on a lower, more water-rich tie line than this
  overhead gives.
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
* **The recovery column is sized to leak.**  Nine stages give water at 99.5
  mol %; fourteen or more give water with under 0.06 % ethanol, and the loop
  then dries until the recovery column's distillate nears its distillation
  boundary.
* **Steam.**  275.3 kW for 4.6951 kmol/h of ethanol (2.74 hl/h at 0.7893 kg/L)
  is about 164 kg of steam per hectolitre (latent heat 2200 kJ/kg), from a
  spirit already at 0.8554.  It is NOT comparable with the 300-350 kg/hl of
  the patents, which count the whole apparatus from a 5-7 % mash.
* The vapour is an ideal gas; the benzene Cp and vapour-pressure records are
  used 1-3 K beyond their declared ranges at the bottom (announced in the log).
