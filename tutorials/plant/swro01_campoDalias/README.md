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

The numbers below are read from the run of 2026-12-12 (20 recycle
iterations, about seventeen minutes); `expected` is the authority.

## The answer

| quantity | run | the document |
|---|---|---|
| product | 98 665.2 m3/day | 98 664 |
| first-pass recovery, the document's bookkeeping (permeate at 1000 over feed at 1025 kg/m3) | 47.199 % (46.048 % by mass) | 47.2 % |
| second-pass recovery | 86.61 % (stage a 69.33 %, stage b 56.22 %) | 84-90 % |
| intake | 9448 m3/h at 1026.51 kg/m3; 42.29 % of it becomes product (mass) | -- |
| product boron | 0.445 mg/L | < 0.5 |
| product dissolved solids (every solute component) | 4.8 mg/L | < 400 |
| pump shaft work | 10 878 kW = 2.646 kWh per m3 of product | not stated |

The knobs that give it, solved together: first pass 56.1358 bar (HP pump,
booster, exchanger target), second pass 10.7723 bar, split 0.477288 to the HP
pump, intake 9448.3 m3/h.  The document's 5.52 and 1.03 MPa are TEST
pressures.  The first pass needs less than the 58.06 bar of the lumped case
because the package's osmotic pressure is about 6 % below van't Hoff's.

## The pH is solved, and it does not read 8.2

| where | solved pH | note |
|---|---|---|
| the intake alone (Table 2's totals, a properties run at the same totals) | 7.850 | Table 2 prints 8.2 |
| first-pass module inlet (intake + recycled second-pass concentrate) | 8.158 | the same totals in a properties run: 8.158 |
| first-pass permeate, before the caustic | 7.079 | |
| second pass, stage a / stage b inlet | 9.998 / 10.442 | the doser's target is 10 |

The intake does not solve to 8.2 and nothing was tuned to make it: Table 2's
carbonate to bicarbonate ratio (0.044 molar) with 0.49 mmol/L of boron is not
the composition of a pH 8.2 seawater on Pitzer constants, and the scale of the
plant's probe is unknown.  The first pass sees 8.16 because the recycle
returns almost all the caustic.  The stream table prints the same pH: a
stream that carries no solid is speciated as the solution it is,
supersaturated or not, with no mineral allowed to form (before C661 the table
let calcite precipitate in its own speciation and printed 7.43 for this
intake).  Dose: 1783 kg/h of 4 wt % NaOH (0.377 g per
kg of permeate; ASSUMED strength).

## Boron (the owner's hypothesis: boric acid retained 50 %, borate 100 %)

| module | pH | borate fraction | apparent pKa | intrinsic R | observed R |
|---|---|---|---|---|---|
| RO1 | 8.158 | 0.146 | 8.927 (I = 0.69) | 0.573 | 0.468 |
| RO2a | 9.998 | 0.859 | 9.214 | 0.929 | 0.864 |
| RO2b | 10.442 | 0.946 | 9.195 | 0.973 | 0.956 |

Boron: 5.30 mg/L in the intake, 6.38 at the first-pass inlet (the recycle
returns it), 3.30 in the first-pass permeate, 0.445 in the product.  The
sheet's 91 % (pH 8) and 95 % (pH 10) are manufacturer's test figures; the
case does not use them, and with 50 % for the acid the product passes the
0.5 mg/L target with a margin of 11 %.  The apparent pKa at seawater strength,
8.93, is not Dickson's conditional constant (8.60, total scale): printed,
never tuned.  Chloride's observed rejection is 0.99672 in the first pass.

## Saturation index: feed and brine wall (first pass)

| mineral | feed, properties run at the module inlet's totals | first element, bulk | last element, bulk | last element, WALL |
|---|---|---|---|---|
| calcite | +0.709 | +0.775 | +1.003 | **+1.014** |
| aragonite | +0.565 | +0.631 | +0.859 | **+0.870** |
| gypsum | -0.981 | -0.932 | -0.753 | -0.737 |
| anhydrite | -1.264 | -1.213 | -1.022 | -1.006 |
| celestite | -1.211 | -1.165 | -1.002 | -0.986 |
| fluorite | -1.314 | -1.225 | -0.931 | -0.917 |
| brucite | -2.811 | -2.792 | -2.745 | -2.752 |
| barite (Monnin 1999) | -0.995 | -0.956 | -0.818 | -0.804 |
| amorphous silica (Marshall & Chen 1982) | not run | -2.547 | -2.303 | -2.291 |

What to read.  (1) At the last station the wall is more saturated than the
bulk for every mineral except brucite (wall -2.752, bulk -2.745: left as
measured; the wall is more concentrated in magnesium but its solved pH is
lower).  (2) Calcium carbonate is the ONLY scale above saturation in the first
pass (calcite +1.01, aragonite +0.87 at the wall): the plant needs an
antiscalant or an acid dose for carbonate, and nothing for sulfate, fluoride,
barium or silica at 46 % recovery.  (3) The properties run and the plant agree
on the feed (the module's first element already sits at 8 % recovery).  At the
INTAKE's own totals and solved pH 7.850: calcite +0.450, gypsum -0.958; at pH
8.2 given: calcite +0.782, inside the published +0.6 to +0.8 of surface
seawater (`tutorials/props/electrolyte/pitzer_calcite_brine`).
(4) THE SECOND PASS IS SUPERSATURATED IN BRUCITE: at pH 10.5 to 10.7 the
second stage's bulk reads +0.41 at its inlet and +1.13 at its end (+1.23 at
the wall), and calcite reaches +0.06 at the last wall.  The magnesium that
leaks through the first pass meets the caustic.  The document does not
mention it; the run shows it.  This is the practical reason a boron-removal
pass is watched for magnesium hydroxide scaling: the pH that turns boric acid
into borate is the pH at which Mg(OH)2 leaves solution, so the pass's pH is
held as low as the boron target allows, and the last elements of the last
stage are the ones inspected.

## Energy, first and second law

Shaft work: HP pump 8516 kW (efficiency 0.85: Voutchkov 2012, p. 365), booster
422 kW, second-pass pump 1612 kW, intake 328 kW (0.80 each, ASSUMED).  No motor
losses, no pretreatment or post-treatment loads, no product delivery.

The exchanger is ADIABATIC: it recovers 51.80 bar on 5272 m3/h (7510 kW), and
the 421 kW it dissipates warm both outlets by 0.035 K.  Flows balanced to
4e-5; leakage 52.7 m3/h; the membrane feed's salinity up 1.8 %.

THE MEMBRANES ARE ISOTHERMAL -- a stated hypothesis.  The pressure energy
dissipated in each module appears as HEAT REMOVED (RO1 6751 kW, RO2a 894 kW,
RO2b 196 kW); a real module keeps it and its permeate leaves about 1.2 K
warmer (6751 kW on 1315 kg/s of permeate).

| unit | exergy destroyed, kW | | unit | exergy destroyed, kW |
|---|---|---|---|---|
| RO1 | 2678 | | Pass2Pump | 323 |
| HPpump | 1286 | | RO2b | 202 |
| RO2a | 952 | | Booster | 84 |
| FeedMix | 515 | | IntakePump | 66 |
| PX | 496 | | CausticDoser | 18 |

All 19 units are JUDGED and hold.  PLANT: work in 10 878 kW, destroyed
6621 kW, minimum work of separation 4212 kW = 1.025 kWh/m3, second-law
efficiency 0.387.

Closures of that run: mass 100.000 % (the three module remainders verified by
their second route); every element 100.0000 %; energy at the boundary
-0.18 kW of 21 490 kW exchanged; two unit residuals, both named: FeedMix
0.32 kW of 235 kW (recycle lag, see `system/solverDict`) and PX -0.14 kW.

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

1. A RESTART FROM THE CONVERGED STATE FAILS ITS BARIUM BALANCE.  Seeded from
   `converged/`, the recycle is accepted at iteration 0 (1.07e-6) and the run
   then exits 1: barium at the plant boundary off by 0.149 %, which is
   6.5e-7 kmol/h (the stored `spentBrine` does not belong to the stored
   `brine`: the two were written from different iterates).  From the seeds in
   `0/` (20 iterations) every element closes to 0.0000 %.  `0/` therefore
   holds the SEEDS of the 20-iteration run, not its converged state, and the
   run costs seventeen minutes.  An engine defect, on the backlog; not this
   case's to fix.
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
