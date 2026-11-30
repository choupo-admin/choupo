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
| `column28` | dehydrator, 40 stages, 1.01325 bar; spirit 5.49 kmol/h (ethanol 0.8554) and the recycle on stage 8, benzene make-up on stage 2; decanter at 298.15 K, the whole benzene-rich layer refluxed | water-rich layer 2.62 kmol/h; make-up 0.003 kmol/h |
| `recovery` | entrainer-recovery column, 9 stages, feed (the water-rich layer) on stage 4, total condenser | distillate 1.8221 kmol/h (= 2.62 - 0.7979, the feed's water at 99.5 mol %); reflux ratio 1.5 |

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

## What the model says (this run)

| quantity | value |
|---|---|
| dry ethanol, 4.6951 kmol/h, 351.40 K | ethanol 0.99936, benzene 6.4e-4, water 5e-8 |
| water, 0.7979 kmol/h, 371.79 K | water 0.9950, ethanol 0.0050, no benzene |
| ethanol recovered dry, whole process | 99.91 % of the feed's ethanol (4.6921 of 4.6961 kmol/h) |
| ethanol leaving the dehydrator dry, per pass | 81.5 % of what enters it (4.6921 of 5.7594 kmol/h) |
| top vapour (339.16 K) | 0.322 / 0.140 / 0.538 |
| benzene-rich layer at 298.15 K, 0.929 of the condensate | 0.315 / 0.119 / 0.566 |
| water-rich layer, 2.62 kmol/h | 0.407 / 0.425 / 0.168 |
| recycle, 1.8221 kmol/h | 0.584 / 0.175 / 0.241 |
| reflux ratio of the dehydrator (result) | 13.15 |
| boil-up ratio V/B of the dehydrator (result) | 7.95 |
| reboilers | 421.6 kW (dehydrator) + 53.7 kW (recovery) |
| stage liquids that split | none, in either column (tangent-plane test on the stages' own set) |

What the hot set moved, same specifications, same 40 + 9 stages:

| | one set everywhere (`ternaryEWB`, previous version) | two zones (this case) |
|---|---|---|
| top vapour | 337.86 K, 0.330/0.162/0.508 | 339.16 K, 0.322/0.140/0.538 |
| benzene-rich share of the condensate | 0.866 | 0.929 |
| reflux ratio (result) | 6.46 | 13.15 |
| boil-up ratio V/B | 4.18 | 7.95 |
| reboilers, in all | 275.3 kW | 475.3 kW |
| water-rich layer | 0.408/0.422/0.170 | 0.407/0.425/0.168 |
| benzene-rich layer | 0.318/0.122/0.560 | 0.315/0.119/0.566 |
| products, recovery | 0.99936 ethanol, 99.91 % | the same |

The products and the layers hardly move: the decanter reads the same set as
before.  The reflux doubles because the hot set's overhead carries less water
(0.140 against 0.162): the water-rich layer is then 0.071 of the condensate
instead of 0.134, and drawing the same 2.62 kmol/h of it takes twice the
overhead.  The first version (one column, 335 K) recovered 73.3 % of the
ethanol with 0.3408 kmol/h of benzene make-up.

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
| 1 | overhead vapour | "approaching" the ternary azeotrope (SHR p. 344): measured 338.0 K, 0.228/0.233/0.539 (Young); the stage set's own azeotrope 338.24 K, 0.234/0.215/0.551 | 339.16 K, 0.322/0.140/0.538 | benzene met; 0.9 K above the set's azeotrope and drier than it by 0.075 in water, richer by 0.09 in ethanol: the overhead sits on an upper tie line, not the azeotrope's (rows 3 and 5) |
| 2 | decanter temperature | subcooled, 298 K (DM p. 372, design 2; Perry Fig. 13-49; MM p. 5413); 305-315 K in a plant (KS p. 1302) | 298.15 K | met |
| 3 | water-rich layer | measured at 25 C (BH Table IV, rows 11 and 12): 0.411/0.456/0.133 and 0.418/0.372/0.211.  At the azeotrope's own tie line, 64 C, by another model: 0.439/0.498/0.063 (SHR p. 344) | 0.407/0.425/0.168 | met against the measurement (between rows 11 and 12 in water and benzene, within 0.01 in ethanol).  NOT SHR's layer: this decanter sits on an upper tie line (as DM's designs 1 and 2, Fig. 8.13), SHR quotes the azeotrope's |
| 4 | benzene-rich layer | BH rows 11 and 12: 0.293/0.126/0.581 and 0.331/0.166/0.503.  SHR p. 344: 0.184/0.026/0.790 | 0.315/0.119/0.566 | met against the measurement in ethanol and benzene; water 0.007 below row 11; not SHR's tie line (row 3) |
| 5 | reflux ratio | r = L/D, the whole liquid returned over the entrainer-lean distillate (DM eq. 8.8, p. 369), bounded below by the lever ratio phi of the layers (eqs 8.7 and 8.11, pp. 368-369); 1.1-1.5 times a minimum of 12.23 with the decanter subcooled to 298 K, i.e. 13.5-18 (DM pp. 372-373) | 13.15 = 34.466 kmol/h of benzene-rich layer over 2.62 kmol/h of water-rich layer | within 3 % of the lower end of DM's range, at r = phi (the clean split).  It was 6.46 with one set everywhere.  NOT the same design: DM's distillate is 0.22-0.29 of the bottoms, here it is 0.56 (row 6) |
| 6 | boil-up | reboil ratio V/B = 4.26 (DM p. 373) | 7.95 for the dehydrator, read from the solved stage traffic (KPIs `V_boilup_kmol_h` = 37.32 and `boilupRatio` = 7.948; B = 4.695 kmol/h) | NOT MET, 1.9 times DM's.  With V = (r + 1) D (DM eq. 8.12, p. 373) the same r on a distillate twice DM's gives twice the boil-up.  The size of the water-rich draw is set by the tie line the decanter sits on (row 3).  See Limits |
| 7 | dehydrator bottoms | 99.9 mol % ethanol (DM p. 370); "nearly pure" (SHR p. 346) | 99.936 mol % | met |
| 8 | fate of the water-rich layer | to an entrainer-recovery column whose distillate returns to the azeotropic column; water 99.5 mol % (SHR p. 346; DM p. 370) | built so; water 99.50 mol % | met |
| 9 | ethanol dry per pass | not printed; derived from the layer of row 3 (SHR's 0.88 or BH's 0.49 mol of ethanol per mol of water, with this spirit): 85-92 % once through | 0.96 mol/mol in the layer; 81.5 % per pass | BELOW the derived 85-92 %: this layer is richer in ethanol than the derived ones (row 3), so more ethanol goes to the recovery column and round the recycle; the whole process still recovers 99.91 % (row 10) |
| 10 | ethanol recovery, process | two outlets only: 99.9 % with the water at 99.5 mol % (DM p. 370, derived); Perry Fig. 13-49: 83.0 kmol/h of bottoms from 85.6 of ethanol fed, 97 % | 99.91 % | met |
| 11 | steady states | several for the same specifications (SHR p. 347; Perry Ex. 13-10) | the interiors are declared | see Limits |
| 12 | two liquids on the trays | avoided (SHR p. 344) | none | met at this draw; not at half of it (Limits) |

## Limits, said plainly

* **The boil-up is 1.9 times that of Doherty & Malone, and the draw that
  would halve it puts two liquids on the top trays** (rows 5, 6, 12).  The
  water balance fixes the draw: the feed's 0.794 kmol/h of water leaves in a
  layer that is 0.425 water, so 2.62 kmol/h of it; DM's distillate, about half
  of that, needs a layer near 0.65 water, which is the tie line of the
  azeotrope itself (Bancroft & Hubard row 8: 0.317/0.649/0.034).  Tried on
  scratch copies of this case, decanter split by `aqueous { product <flow>; }`
  with `refluxRatio`:
  - draw 2.62 kmol/h, r = 8 and 10: REFUSED by name, r is below the lever
    ratio of the layers (13.15) and the water-rich layer cannot supply the
    draw.
  - draw 2.62 kmol/h, r = 13.5, 15 and 18: converged, same products and
    layers, every stage one liquid; boil-up ratio 8.14, 8.99 and 10.69,
    dehydrator reboiler 432.0, 477.0 and 567.2 kW.  More reflux than the clean
    split buys nothing here.  (r = 13.5 and 15 were started from this case's
    converged interior; from the declared one the feasibility message above
    fires on an iterate.)
  - draw 1.31 kmol/h (recovery distillate 0.5121 kmol/h), r = 10, 13.5 and
    18: NOT converged.  The top of the column goes to the stage set's
    heteroazeotrope (338.24 K) and its liquids split: stage 1 at r = 10;
    stages 1-3 at r = 13.5, after which stage 4 is found unstable (tm -0.041)
    and the run is refused; stages 1-5 at r = 18, where the second pass of
    the recycle stops at |F| = 1.3e-2.  The set of split stages is fixed
    during a solve; a set that follows the solve is architecture item C566.
  - draw 1.31 kmol/h at r = 8 or with the whole benzene-rich layer refluxed,
    and draws of 1.6-2.4 kmol/h with the whole layer refluxed: the first pass
    of the recycle converges, the second does not (no cause named by the
    diagnosis).
  The shipped case is therefore the clean split at the draw the upper tie
  line allows: every stage one liquid, at the price of the boil-up.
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
* **Steam.**  475.3 kW for 4.6951 kmol/h of ethanol (2.74 hl/h at 0.7893 kg/L)
  is about 284 kg of steam per hectolitre (latent heat 2200 kJ/kg), from a
  spirit already at 0.8554.  It is NOT comparable with the 300-350 kg/hl of
  the patents, which count the whole apparatus from a 5-7 % mash.
* The vapour is an ideal gas; the benzene Cp and vapour-pressure records are
  used 1-3 K beyond their declared ranges at the bottom (announced in the log).
