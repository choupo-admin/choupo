# Design and costing: long detail (moved out of the design-cost pack)

Read from the pack `design-cost.md` §1b.

## Condenser delivering cold liquid: zones grammar

| condenser delivering COLD liquid (a decanter at 25 degC) | the duty SPLIT between condensing and subcooling, and each zone's U, LMTD, area | `condenser { zones ( { name condense; to saturatedLiquid; utility coolingWater; pressureDesign; design {...} } { name subcool; to outlet; utility chilledWater; pressureDesign; design {... shellSide {model Kern;} } } ); }` | two exchangers in series on the column's condensing curve; one utility-allocation row per zone; a utility whose temperatures cross its zone is refused by name (`case-layout.md`, "DECLARED IN ZONES"); case `column47_decanter_subcooler` |
| thermosiphon reboiler boiling a MIXTURE | the mixture-corrected nucleate term, h, U and area on the safe side for nucleation | `reboiler { design { processSide tube; tubePasses 1; boiling { model Chen; mixtureCorrection Palen; thermosiphon { inletLine {...} returnLine {...} } } } }` | Mostinski's coefficient with Palen's F_P and mixture factor F_m replaces Forster-Zuber inside Chen (`h = S h_nb F_m + F h_L`); the boiling range is the package's T_dew - T_bubble unless `boilingRange <K>;`; the sheet adds `F_P`, `h_nb_Mostinski`, `F_m`, `boilingRange`; without the key the run warns NOT on the safe side (`case-layout.md`, "A VERTICAL THERMOSIPHON REBOILER"; Theory Guide sec:thermosiphon-mixture) |
| condenser delivering COLD liquid (a decanter at 25 degC) | the duty SPLIT between condensing and subcooling, and each zone's U, LMTD, area | `condenser { zones ( { name condense; to saturatedLiquid; utility coolingWater; pressureDesign; design {...} } { name subcool; to outlet; utility chilledWater; pressureDesign; design {... shellSide {model Kern;} } } ); }` | two exchangers in series on the column's condensing curve; one utility-allocation row per zone; a utility whose temperatures cross its zone is refused by name (`case-layout.md`, "DECLARED IN ZONES") (the outlet temperature and the overhead composition are read from the column's parts, `overhead` / `condensate`, C589; the reboiler's `sumpLiquid` and `boilup` close beside the bottoms) |

## Tray column, details the engine already prints (E46-E50):
* **By section.** The pass prints `by section: rectifying ... stripping ...` and a table "design by
  section" (D_req, % flood, backup, crest, dP, weep per section); it says whether to build straight
  (< 15 % apart).  There is no key to build two diameters and the per-section D is not a KPI.
* **Standard diameters.** `hydraulics { roundTo 0.15; }` rounds the designed D up to a step and
  RATES the trays at the rounded D in the same run (computed, rounded, rated printed): no second run.
* **Defaults.** Spacing, weir, holes, downcomer, weir length, C_o and flood fraction not written in
  `hydraulics {}` print as `assumed (default)`: announce them to the student; only written keys are declared.
* **Weeping / entrainment.** `K2` is an Eduljee (1959) chart value (Sinnott/Towler weep-point figure),
  not computed; absent => "weeping NOT checked". Entrainment is NOT checked in this pass.
* **Surface tension.** `hydraulics` needs `transport { interface { surfaceTension { model <m>; } } }`
  in the package. Models: `tauPower`, `StoredCorrelation` (record's A tau^n fit, else Brock-Bird
  announced), `BrockBird`. For water/alcohols use `StoredCorrelation`/`tauPower`; Brock-Bird is not for
  associating liquids (Poling 12.8).
* The per-tray dP is not fed back to the stage pressures (rating pass only).

## 2b. The plant tag and the equipment list

Every sized item gets a TAG, the name it answers to in the design sheet, the
cost table and the list (Turton's `XX-YZZ A/B` form, ONE rule in
`src/postProcessing/sizing/EquipmentTag.cpp`, generated unless you declare it):

* `XX` the kind letters (our own convention, not a standard): `P` pump (a
  `ratedMachine` of kind `volumeRate`), `C` compressor, `E` exchanger
  (`shellTubeHX`; a column's condenser and reboiler), `EV` evaporator, `V`
  vessel (drum, reflux drum, gas store), `T` tower shell, `TR` tray stack, `R`
  reactor (`stirredTank`, a `pfr`/`converterShell` shell), `CAT` catalyst
  charge, `TK` tank, `D` spray dryer, `CR` crystalliser, `CY` cyclone, `PX`
  pressure exchanger, `MB` membrane bank, `PSV` relief valve, `PH` header pipe,
  `AH` air handling, `WG` water generator, `M` process machine (kinds
  `batchVolume`, `massRate`), `TP` tablet press, `PK` packaging line.
* `Y` the sector number in the order the flowsheet declares its top-level
  sectors; `1` for a flat case; `0` for an item of a sectored plant that
  belongs to no sector.
* `ZZ` a running number within (sector, letters) in declaration order
  (flowsheet unit order, then the order the sizing produced the items).
* The suffix: N identical parallel items (`perTrain yes;` trains, a tank bank,
  the vessels of a gas store) share ONE number and take `A`, `B`, ...
  (`P-102A` .. `P-102F`); one item standing for several machines in parallel
  (`installed { count 3; }` plus `spare`) is `A/B` (two) or `A-D` (more).
* Declare it: `tag P-201;` in the `sizing` entry (also in a `storage` /
  `gasStorage` / `liquefiedGasStorage` entry).  It wins and the run says
  `[tag] ...` once; on a train family it is the base and the letters follow.
  A unit that realises several items (a column) needs
  `itemTags { shell T-101; condenser E-101; reboiler E-102; trays TR-101;
  refluxDrum V-101; }` (the item words of its sheets); `tag` there is refused.
  A generated number skips the numbers you declared.  Two items with the same
  final tag REFUSE: `tag: items 'A' and 'B' would both be tagged 'V-901'`.

What it writes: a `tag` line on every `design/` sheet; a `tag` column in
`sizing.csv` and `costs.csv`; `"tagNo"` per item (and the `equipmentList`
block) in the result JSON; the golden `equipment` kind pins `tagNo`.  THE
EQUIPMENT LIST is `reports/equipment/equipmentList.csv`, regenerated whole each
run, one row per item: `tag,item,unit,sector,equipment,installed,sizeKey,
sizeValue,sizeUnit,dimensions,pressureDesign,pressureUnit,material,currency,
purchased,bareModule,totalModule,costNote,tagBy` (design temperature is not in
it: no sheet carries one).  The app prints it from Reports (Open equipment list,
A3 landscape).  RUN (`tutorials/plant/swro01_campoDalias`, six trains):

```
tag,item,unit,...,equipment,installed,...
P-101A-D,IntakePump,IntakePump,,ratedMachine,4,utilisation,0.782,...   // 3 running + 1 spare
P-102A,HPpump/train1,HPpump,,ratedMachine,1,utilisation,0.499,...      // ... P-102F = train6
PX-101A,PX/train1,PX,,pressureExchanger,1,...,pressureDesign 75 bar
TK-101,Remineralisation/tank1,...                                      // one tank: no letter
```
and `tutorials/batch/plant/donepezil01_tablets` (flat; `M-101` granulator ..
`TP-101` tablet press, `V-101` binder tank with `D 0.434 m; H 0.652 m`, `E-101`
air heater with 21.6 m2 and its cost).

