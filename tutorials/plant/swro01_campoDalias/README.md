# swro01_campoDalias -- a seawater desalination plant from a manufacturer's case study

**The question.** Two pages from a membrane maker describe a 98 664 m3/day
two-pass seawater plant in Almeria: pretreatment, a first pass at 47.2 %
recovery with isobaric energy recovery, a second pass at pH 10 that polishes
the boron, the second pass's concentrate recycled to the first.  What does it
take to turn those two pages into a simulated plant -- and what do the pages
not say?

**What the case is (ion basis since C661).**  The seawater is its ANALYSIS
(Table 2 of the case study): eleven ions, boric acid and silicic acid on
Pitzer-HMW, not a lumped NaCl.  The pH is SOLVED by the package from that
analysis; boron is boric acid and borate split at the solved pH; sodium
hydroxide is DOSED by a unit (`CausticDoser`) until the first-pass permeate
reads pH 10; the modules run on the package's osmotic pressure; nine minerals
are audited at the membrane wall; every unit has a second-law verdict.
`system/flowsheetDict` carries the units and the source of every number.

The numbers below are read from the run of 2026-12-13 (C697: one recycle
iteration from the seeds in `0/`, about seven seconds); `expected` is the authority.

## The answer

| quantity | run | the document |
|---|---|---|
| product | 98 652 m3/day (product mass 1139.06 kg/s at 997.5 kg/m3) | 98 664 |
| first-pass recovery, the document's bookkeeping (permeate at 1000 over feed at 1025 kg/m3) | 47.189 % (46.038 % by mass) | 47.2 % |
| second-pass recovery | 86.54 % (stage a 69.31 %, stage b 56.14 %; 1 - (1 - a)(1 - b)) | 84-90 % |
| intake | 9440.6 m3/h at 1026.51 kg/m3; 42.30 % of it becomes product (mass) | -- |
| product boron | 0.455 mg/L | < 0.5 |
| product dissolved solids (every solute component) | 4.9 mg/L | < 400 |
| pump shaft work | 10 956 kW<!--golden: boundary global W_shaft_kW--> = 2.665 kWh per m3 of product | not stated |

The knobs that give it, solved together: first pass 56.5565 bar (HP pump,
booster, exchanger target), second pass 10.7737 bar, split 0.477516 to the HP
pump, intake 9440.6 m3/h.  The document's 5.52 and 1.03 MPa are TEST
pressures.  The first pass needs less than the 58.06 bar of the lumped case
because the package's osmotic pressure is about 6 % below van't Hoff's.

## The pH is solved, and it does not read 8.2

| where | solved pH | note |
|---|---|---|
| the intake alone (Table 2's totals, a properties run at the same totals) | 7.804 (this run's stream table) | Table 2 prints 8.2 |
| first-pass module inlet (intake + recycled second-pass concentrate) | 8.092 | the same totals in a properties run: 8.092 |
| first-pass permeate, before the caustic | 7.075 | |
| second pass, stage a / stage b inlet | 9.998 / 10.441 | the doser's target is 10 |

The intake does not solve to 8.2 and nothing was tuned to make it: Table 2's
carbonate to bicarbonate ratio (0.044 molar) with 0.49 mmol/L of boron is not
the composition of a pH 8.2 seawater on Pitzer constants, and the scale of the
plant's probe is unknown.  The first pass sees 8.09 because the recycle
returns almost all the caustic.  The stream table prints the same pH: a
stream that carries no solid is speciated as the solution it is,
supersaturated or not, with no mineral allowed to form (before C661 the table
let calcite precipitate in its own speciation and printed 7.43 for this
intake).  Dose: 1809 kg/h of 4 wt % NaOH (0.382 g per
kg of permeate; ASSUMED strength).

## Boron (the owner's hypothesis: boric acid retained 50 %, borate 100 %)

| module | pH | borate fraction | apparent pKa | intrinsic R | observed R |
|---|---|---|---|---|---|
| RO1 | 8.092 | 0.129 | 8.920 (I = 0.73) | 0.565 | 0.460 |
| RO2a | 9.998 | 0.859 | 9.214 | 0.929 | 0.864 |
| RO2b | 10.441 | 0.946 | 9.195 | 0.973 | 0.956 |

Boron: 5.30 mg/L in the intake, 6.41 at the first-pass inlet (the recycle
returns it), 3.36 in the first-pass permeate, 0.455 in the product.  The
sheet's 91 % (pH 8) and 95 % (pH 10) are manufacturer's test figures; the
case does not use them, and with 50 % for the acid the product passes the
0.5 mg/L target with a margin of 9 %.  The apparent pKa at seawater strength,
8.92, is not Dickson's conditional constant (8.60, total scale): printed,
never tuned.  Chloride's observed rejection is 0.99672 in the first pass.

## Saturation index: feed and brine wall (first pass)

| mineral | first element, bulk | last element, bulk | last element, WALL |
|---|---|---|---|
| calcite | +0.802 | +1.038 | **+1.048** |
| aragonite | +0.658 | +0.894 | **+0.904** |
| gypsum | -0.595 | -0.368 | -0.349 |
| anhydrite | -0.925 | -0.687 | -0.667 |
| celestite | -0.873 | -0.663 | -0.645 |
| fluorite | -1.264 | -0.987 | -0.975 |
| brucite | -2.911 | -2.938 | -2.950 |
| barite (Monnin 1999) | -0.713 | -0.537 | -0.522 |
| amorphous silica (Marshall & Chen 1982) | -2.543 | -2.298 | -2.286 |

What to read.  (1) At the last station the wall is more saturated than the
bulk for every mineral except brucite (wall -2.950, bulk -2.938: left as
measured; the wall is more concentrated in magnesium but its solved pH is
lower).  (2) Calcium carbonate is the ONLY scale above saturation in the first
pass (calcite +1.05, aragonite +0.90 at the wall): the plant needs an
antiscalant or an acid dose for carbonate, and nothing for sulfate, fluoride,
barium or silica at 46 % recovery.  Gypsum and barite are each ONE row, judged
on the constant fitted with this case's Pitzer coefficients (gypsum log K
-4.6006, Appelo 2015; barite -10.005, Monnin 1999), as the run prints; with
the ion pairs of the ion-pairing database no longer counted beside those
coefficients (C697) the sulfates sit 0.3 to 0.4 nearer saturation than this
table said before (gypsum -0.737 -> -0.349 at the last wall).  (3) The table's first element already sits at 8 % recovery, so it
is the module's feed as the plant solves it.  At the INTAKE's own totals the pH
solves to 7.804 in this run's stream table.  A separate properties run at the
intake's totals is not quoted (its earlier values predate C697 and were
removed); for seawater at pH 8.2 given, calcite reads inside the published
+0.6 to +0.8 of surface seawater in
`tutorials/props/electrolyte/pitzer_calcite_brine`.
(4) THE SECOND PASS IS SUPERSATURATED IN BRUCITE: at pH 10.5 to 10.7 the
second stage's bulk reads +0.42 at its inlet and +1.15 at its end (+1.24 at
the wall), and calcite reaches +0.07 at the last wall.  The magnesium that
leaks through the first pass meets the caustic.  The document does not
mention it; the run shows it.  This is the practical reason a boron-removal
pass is watched for magnesium hydroxide scaling: the pH that turns boric acid
into borate is the pH at which Mg(OH)2 leaves solution, so the pass's pH is
held as low as the boron target allows, and the last elements of the last
stage are the ones inspected.

## Energy, first and second law

Shaft work: HP pump 8591 kW<!--golden: kpi HPpump W_shaft_kW--> (efficiency 0.85: Voutchkov 2012, p. 365), booster
424 kW, second-pass pump 1614 kW, intake 328 kW (0.80 each, ASSUMED).  No motor
losses, no pretreatment or post-treatment loads, no product delivery.

The exchanger is ADIABATIC: it recovers 52.21 bar on 5267 m3/h<!--golden: kpi PX Q_HPin_m3h--> (7561 kW<!--golden: kpi PX recoveredPower_kW-->), and
the 424 kW it dissipates warm both outlets by 0.035 K.  Flows balanced to
6e-6; leakage 52.7 m3/h; the membrane feed's salinity up 1.8 %.

THE MEMBRANES ARE ISOTHERMAL -- a stated hypothesis.  The pressure energy
dissipated in each module appears as HEAT REMOVED (RO1 6843 kW, RO2a 894 kW,
RO2b 197 kW); a real module keeps it and its permeate leaves about 1.2 K
warmer (6843 kW on 1315 kg/s of permeate).

| unit | exergy destroyed, kW | | unit | exergy destroyed, kW |
|---|---|---|---|---|
| RO1 | 2698 | | Pass2Pump | 322 |
| HPpump | 1295 | | RO2b | 202 |
| RO2a | 952 | | Booster | 85 |
| FeedMix | 514 | | IntakePump | 66 |
| PX | 500 | | CausticDoser | 19 |

All 19 units are JUDGED and hold.  PLANT: work in 10 956 kW, destroyed
6653 kW, minimum work of separation 4242 kW = 1.032 kWh/m3, second-law
efficiency 0.388.

Closures of that run: mass 100.000 % (the three module remainders verified by
their second route); every element 100.0000 %; energy at the boundary
+0.11 kW of 21 650 kW exchanged; two unit residuals, both named: FeedMix
-0.19 kW of 231 kW (recycle lag, see `system/solverDict`) and PX +0.15 kW.

## Four plots to read the plant by

1. **The profile along a pressure vessel** (Plots, unit RO1, RO2a or RO2b; `reports/unitOperations/<unit>/profile.csv`):
   feed and transmembrane pressure, the osmotic pressure difference at the wall, the net driving pressure
   `NDP = J_w / A_w` (the flux law read backwards), the permeate flux, the polarisation factor and the bulk
   solute.  The driving pressure falls along the vessel because the brine concentrates and the wall's osmotic
   pressure climbs toward the applied pressure; the flux falls with it and the polarisation rises where the
   crossflow slows.  The last element works hardest against the osmotic pressure.
2. **Boron against pH** (Explore, species distribution, family boron, master BOH4, with a marker at each pass's
   solved pH, kpi `split_pH`): boric acid passes a seawater membrane, borate does not.  At the first pass's pH
   (about 8) boron is almost all boric acid and goes through; the second pass runs at pH 10 where it is borate and
   is rejected.  The pH is the lever, not a membrane property.
3. **Saturation indices** (`reports/unitOperations/<unit>/scaling.csv`, the generic CSV plot with the SI = 0
   line): station 0 is the feed, station k the exit of module k, bulk and wall.  The wall reaches saturation first,
   and a mineral above zero at the wall of the last module is the one an antiscalant or a lower recovery must
   defend against.
4. **The second law** (Plots, Second law): exergy destroyed by unit, and the plant's work against the least work of
   separating its boundary streams, `W_sep_min`.  It shows how far desalination as built sits from its
   thermodynamic minimum and which unit wastes the difference.

## Open, said plainly

1. `converged/` DROPS TRACE COMPONENTS, SO `0/` IS WRITTEN FROM THE RESULT.
   The stream writer leaves a component out of `componentMolarFlows` when its
   share is very small: `converged/conc2` carries no barium (6.4e-7 kmol/h,
   0.148 % of the intake's), so a restart from `converged/` is accepted at
   iteration 0 and then exits 1 on the barium balance at the plant boundary.
   `0/` here was written from the converged run's result (every component,
   barium included, temperature and pressure): the run closes the loop from
   it in one iteration, about seven seconds, and every element closes to
   0.0000 %.  The writer is an engine defect on the backlog (C684), not this
   case's to fix.  The four settings were solved open-loop (both tears cut,
   one flowsheet pass per step) and move together.
2. The recycle cannot be closed below about 1e-6 (`system/solverDict`:
   recycleTol 2e-6, measured).
3. Barium is not a Dalias measurement (45 nmol/kg, Roy-Barman et al. 2019);
   silica is 0.3 mg/L as silicic acid, rejected like the salt (ASSUMED).
4. The membranes' intrinsic chloride rejections (0.997828; 0.993798) are DATA
   typed with their source in the flowsheet.

**Six trains, one building (DEV.md 4c C199).**  The case study says six skids of
16 442 m3/day, and an industrial SWRO plant is built so: identical trains, each
with its own high-pressure pump, its own array of pressure exchangers and its
own vessel racks.  The flowsheet is solved ONCE at plant flow (six identical
trains in parallel carry six times a train's flow) and the SIZING is done per
train: `system/postDict` declares `trains { count 6; ... }` and the pumps, the
exchanger arrays and the vessel banks yield items `train1` .. `train6` with
their per-train numbers beside the plant's.  A pump is rated by the largest
machine one make builds (Sulzer MSD-RO, 1600 m3/h: one per train at 50 % load,
plus a declared spare), the exchanger array is 7 devices of the Energy Recovery
PX Q650 window per train under its 83 bar limit (a DECLARED installed count,
`installed { count 7; }` in `system/postDict`: on the ion basis the
low-pressure flow is 879 m3/h per train, 5.95 devices of flow, and the sizing
rule ceil(Q_LP / 147.6 m3/h) alone would give 6; it gave 7 at the lumped
case's 888 m3/h, and a flow that moves by 1 % does not remove a device from a
plant), and each pass's vessels stand
in racks (233 vessels of 7.64 m in 5 racks of four tiers, the loading clearance
of one vessel length at the east end of each bank).  The 42 items stand in the
four rooms of one reverse-osmosis building in `system/layoutDict`.  What the
open sources did not give -- the rack pitch, the aisle, the loading clearance --
is declared `assumed` and says so.

Backlog item C670 will make the flowsheet ONE train at its physical scale and
the plant six of it; until then the flowsheet carries the six trains' sum.

Record: `docs/design/a-desalination-plant-is-trains-and-racks.md`.  Gates:
`bin/curate/check_swro_plant.py` (this case's numbers, recomputed from its
streams; its refusal fixtures run on the lumped plant kept as the gate's host,
`bin/curate/fixtures/swroLumpedHost`), `bin/curate/check_boron_split.py` (the
rated-test boron split with a declared pH, a feature this case no longer
uses, on the same host).
