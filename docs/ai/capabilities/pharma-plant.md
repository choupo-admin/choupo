# Capabilities: Pharmaceutical (oral solid dose) plant and batch manufacture

A section of the capability index ([`docs/ai/capabilities.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities.md), served at
https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities.md), which explains the four answers
(Computes, Balances only, Checks, Missing) and the typed names (`unit:`, `op:`,
`pass:`, `key:`, `pack:` ...).  Look a concept up; do not read end to end.

The two worked plants are `tutorials/batch/plant/donepezil01_tablets` (wet
granulation, fluid-bed drying) and `tutorials/batch/plant/apalutamide01_tablets`
(spray-dried dispersion with acetone recovery, roller compaction).  Both are
`choupoSolve` cases: a steady material balance per kg of product, with a
batch plan, sizing, clean utilities, costing and economics on top
(`pack:batch-plant`).

### Batch plan, lots, campaigns, Gantt chart (scheduling, cycle time, number of batches)
* Computes: `pass:batchPlan` turns the steady balance into lots: lot size,
  lots a year, the cycle of every stage, the limiting cycle, campaigns, the
  busy hours and occupancy of every stage, parallel units in and out of
  phase, the first campaign's Gantt (`reports/batchPlan/gantt.csv`; the app
  draws it).  Several products on the same stages with a declared
  `key:campaignOrder`.  The purified water and effluent volume of cleaning
  (`key:cleaning`).
* Checks: refuses a plan that cannot run (a stage busier than its train's
  `key:availableTime`, campaigns that do not fit); announces an under-used
  stage or an idle train.
* Missing: a scheduling optimiser (the order is the student's decision),
  the size of an intermediate store between trains, labour that follows the
  plan, a recipe integrated in time inside the plant (that is
  `choupoBatch`, a separate case).
* Witness: `tutorials/batch/plant/donepezil01_tablets`.

### Machine utilisation (does one machine carry the lot? equipment rating, capacity check)
* Checks: `sizer:ratedMachine` compares the load the plan puts on a machine
  with the vendor rating YOU declare, for `kind:batchVolume` (blender,
  granulator, coating pan), `kind:massRate` (mill, roller compactor),
  `kind:tabletPress`, `kind:packagingLine` and `kind:volumeRate` (pump);
  utilisation is published per machine; above 1 the item is refused
  (`FAILED`), above `key:announceAbove` it is announced; `key:installed`
  declares machines in parallel.
* Missing: any machine model (a rated machine has no physics, no
  correlation cost and no place on the plot plan: its price is a quote, its
  place is a room).
* Witness: `tutorials/batch/plant/apalutamide01_tablets`.

### Tablet compression (tablet press, compaction, tabletting, tablet hardness)
* Balances only: in the flowsheet the press is a `unit:splitter` (product
  and rejects).
* Checks: `kind:tabletPress` holds the press's tablets per hour (stations x
  turret speed x compressions per revolution) against the lot, the tablet
  mass and the stage time of the batch plan; optionally (DEV.md 4c C270) on
  the formulation's minimum DWELL TIME (`key:dwell`: the speed capped at
  L/(pi D t_min), the lower capacity used), a declared OEE
  (`key:effectiveness`), and the COMPACTION PRESSURE and punch force a
  target tensile strength needs, from fitted Heckel and Ryshkewitch-Duckworth
  constants (`key:compaction`, one material).  Witness
  `tutorials/batch/plant/tabletPress01_dwell_and_force`.
* Computes (on ONE material, outside the plant): `op:compactionFit` fits the
  Heckel, Kawakita and Ryshkewitch-Duckworth models to compaction data you
  supply, on the linear region you declare, with standard errors.  Witnesses
  `tutorials/props/powder/compaction01_mcc` and
  `tutorials/props/powder/compaction02_dcpd_brittle`.
* Missing: a physical press unit in the FLOWSHEET (the press there is a
  mass split; the sizer's compaction check inverts declared fitted curves and
  predicts no hardness beyond them); any mixing rule for the compaction
  parameters of a blend; any prediction of the minimum dwell a powder needs.
* Witness (press as a machine): `tutorials/batch/plant/donepezil01_tablets`.

### Granulation (wet granulation, high-shear granulator, roller compaction, dry granulation)
* Balances only: the granulator or roller compactor is a `unit:mixer`
  (binder solution plus powder, or powder alone).
* Checks: the granulator as `kind:batchVolume`, the roller compactor as
  `kind:massRate`.
* Missing: granule growth, granule size distribution, binder-to-powder
  ratio physics, compact ribbon density.
* Witnesses: `tutorials/batch/plant/donepezil01_tablets` (wet),
  `tutorials/batch/plant/apalutamide01_tablets` (roller compaction).

### Drying (fluid-bed dryer, tray dryer, coating dryer, LOD)
* Computes: `unit:solidDryer` dries a hygroscopic solid with a real hot-air
  stream against its sorption isotherm (the component's `key:sorption`
  block): outlet temperature from the energy balance, water evaporated,
  wet-bulb floor, and which limit binds (isotherm, heat or saturation).
  `unit:evaporativeDryer` for free surface water, `unit:convectiveDryer` on a
  drying curve, `batchUnit:batchDryer` in time.
* Missing: fluid-bed hydrodynamics (minimum fluidisation, bed height,
  elutriation); a fluid-bed dryer is a `unit:solidDryer` with a stated basis.
* Witnesses: `tutorials/batch/plant/donepezil01_tablets` (fluid-bed dryer),
  `tutorials/steady/drying/solidDryer01_sugar`,
  `tutorials/batch/drying/dryer02_characteristic_curves`.

### Spray drying (spray dryer, amorphous solid dispersion, atomiser)
* Computes: `unit:sprayDryer`: atomisation, droplet drying, outlet gas
  temperature and powder moisture, with several solvents and several solids
  (drug plus polymer); chamber models `marshall`, `langrishKockel`, `chen`;
  sized by `sizer:sprayDryer`.  Solvent recovery downstream with
  `unit:phaseChanger` (condenser) and `unit:isothermalFlash`.
* Witnesses: `tutorials/batch/plant/apalutamide01_tablets` (acetone, nitrogen
  loop), `tutorials/steady/drying/sprayDryer01_sugar`.
* Linear algebra without the pain: the EduTool `linear-algebra-without-pain` (why every Newton step is a linear solve; LU as the receipt of elimination, pivoting, conditioning, a column's block-tridiagonal Jacobian, the positive-definite bowl, steepest descent against conjugate gradient; page arithmetic on toy matrices, engine claims cited by file:line; Choupo has no conjugate-gradient solver)
* How much water a dryer must remove and the heat that takes, and which dryer by heat supply (hot gas, heated wall, radiation) and vapour destination (carrier gas, condenser under vacuum, superheated steam): the first chapter of the Drying family, the EduTool `drying-balance`; its convective route is an engine run of `tutorials/steady/drying/solidDryer01_sugar`, its contact route under vacuum a balance of the page (the engine has no contact or vacuum dryer).
* Which of two wet things dries first, and whether the humid one ever gets as dry (the Equilibrium chapter of the Drying family, the EduTool `which-towel-dries-first`: the student predicts before the engine runs, two trays of wet sugar in two warm air streams stand in for towels, the rate while the surface is wet is the room the air has left, the floor is the moisture in balance with the air; every number an engine run of `tutorials/batch/drying/dryer01_sucrose_tray`, run once for each air stream).  Theory Guide `sec:drying-two-rooms`.
* Why a dryer left the product wet (air, clock or isotherm; wet against dry basis; the floor of humid air; tray loading, the last percent, the spray chamber): the EduTool `why-did-it-not-dry` ("Why did it not dry?") and the drying page `drying` (with its card "the day of a tray dryer": the engine's drying time inside a cycle of load, dry, unload and clean, three handling times declared by the reader, Theory Guide `sec:drying-tray-day`), every number an engine run of `tutorials/steady/drying/solidDryer01_sugar`, `tutorials/steady/drying/solidDryer02_starved_air`, `tutorials/steady/drying/evapDryer02_energy_limited`, `tutorials/steady/drying/sprayDryer01_sugar`, `tutorials/steady/drying/sprayDryer06_rea` and `tutorials/batch/drying/dryer01_sucrose_tray`; the verdict only orders the engine's kpis against printed tolerances (`gui/src/ui/methods/dryingBalance.ts`).  Theory Guide `sec:drying-three-ceilings`, `sec:drying-loading-tail-chamber`.
* When to open a plate-and-frame filter press (Ruth's constant-pressure law, the cycle as filtration, washing and a dead time, the average rate over the whole cycle and its flat maximum, the loss from opening early or late): the EduTool `filter-press-cycle` ("When do I open the press?"), K_p, B, the wash and the cycle read from an engine run of `tutorials/steady/solids/filter02_caco3_pressWashing` and six more runs of it drawn on the page's curve; the optimum is the page's algebra on the engine's constants (`gui/src/ui/methods/filterCycle.ts`; engine lines `src/unitOperations/solids/CakeFilter.cpp`:336-406).  Theory Guide `sec:cakeFilter-batchPress`.
* Whether equal fugacities prove a phase split, and how a missing phase is found (the molar Gibbs energy of mixing of a binary with its two humps, the common tangent and the lever rule on a feed you move, the activities whose equality has a trivial and a true solution, Michelsen's tangent-plane distance tm(y) along a trial composition): the EduTool `how-many-phases` ("How many phases? Gibbs energy and the tangent plane"), every curve a table of the engine's run of `tutorials/props/scan/binary04_tangent_plane_water_nbutanol` (`propertyScanBinary` with its optional `stability` block; tables `gmix`, `binodal`, `activity`, `binodalActivity`, `tpd`, `stationary`; the engine's own Michelsen test (src/solver/StabilityTest.cpp) is called, not re-implemented); the page's tm and lever rule are arithmetic on the engine's activities (`gui/src/ui/methods/phaseTangent.ts`).  Theory Guide `sec:tangent-plane`.
* Why a cubic equation of state returns a liquid root and a vapour root, and which one the engine takes (the van der Waals loop of a subcritical isotherm, the spinodals from `beta = h(u)`, Maxwell's equal areas as equal fugacity, superheated liquid and subcooled vapour, the root picker `CubicEoS::pickRoot` that returns the root of the NAMED phase and a labelled pseudo-root at that phase's spinodal): the EduTool `two-roots` ("Why does a fluid have two roots?", family Phase equilibrium with `how-many-phases`), five cards and a quiz on propane with `PengRobinson` under `formulation phiPhi`.  The loop is the page's live algebra with the engine's constants; the vapour-label `Z`, the cubic's saturation pressure `P_bubble` and the pseudo-root advisories are RECORDED `propertyScan1D` runs (`bin/curate/c547_two_roots_table.py` -> `gui/src/case/twoRootsRecorded.json`), and the page's roots equal the engine's to 1e-7 on all 714 recorded points.  No measured vapour pressure is on the page; theory: `sec:cubic-two-roots`.

* The liquid-liquid flash (`phaseSet LL`) verifies its answer before publishing it: equal activities to 1e-6 in ln a and the Michelsen tangent-plane test of both liquids (src/unitOperations/flash/IsothermalFlash.cpp); a failure is announced and restarted from the negative-TPD trial composition, and a split that still does not verify is refused by name ("LL flash did not reach equilibrium"), e.g. a feed whose equilibrium has three liquids (witness `tutorials/steady/flash/vlle10_ll_third_liquid_refusal`).  A published liquid whose tangent-plane tm lies in the marginal band [-1e-3, -1e-8) with a distinct trial is ACCEPTED, not "verified": the regime line, the restart NOTE and one advisory say "a published liquid is marginal" with tm and the trial composition (answer unchanged; witness `tutorials/steady/flash/vlle08_ll_local_minimum_witness`; Theory Guide `sec:tpd-marginal`).  Theory Guide `sec:ll-verified`.
* The LL flash's equal-activity Newton solves for the MINOR liquid and eliminates the major one by the mass balance (src/unitOperations/flash/LiquidLiquidSplit.H, polishEqualActivity), so a second liquid of 1e-5 of the feed is solved, not refused; witness `tutorials/steady/flash/vlle09_ll_organic_binodal_witness`. A refusal prints the Newton's own residual, iterations and reason.
* Choosing a dryer type: the EduTool `dryer-selection` ("Which dryer for which
  product") draws the nine common types (spray, rotary, fluidised bed, tray,
  belt, drum, freeze, flash, agitated vacuum) and walks a selection tree (feed form, heat sensitivity,
  scale, batch or continuous, then three warnings: can it burn, is it sticky, what stands before
  and after) to one or two or three types, each rule read at its page
  from Mujumdar, Perry, van 't Land and Towler, with "not cited" where they are
  silent; the habitual tables are transcribed and shown (Mujumdar Tables 1.1,
  1.5, 1.6, van 't Land Tables 3.1 and 3.2, Towler Table 10.7, the drum dryer in
  Perry Table 12-46 against Mujumdar);
  the types the engine models open their case
  (`tutorials/steady/drying/sprayDryer01_sugar`,
  `tutorials/steady/drying/convDryer01_sugar_curve`,
  `tutorials/steady/drying/solidDryer01_sugar`,
  `tutorials/batch/drying/dryer01_sucrose_tray`, and for the flash dryer
  `tutorials/steady/drying/evapDryer01_nacl`, which has no residence time or duct; the agitated
  vacuum dryer has no unit near it).

### Blending, milling, screening, coating, packaging
* Balances only: blenders and coating pans are `unit:mixer`; mills, screens
  and packaging lines are `unit:splitter`.  The coating suspension's water is
  dried by a `unit:solidDryer` with its own air heater.
* Checks: each as a rated machine (`kind:batchVolume`, `kind:massRate`,
  `kind:packagingLine`).
* A size-reducing mill with a particle-size distribution exists as
  `unit:mill` (a breakage population balance on the case's `key:sizeGrid`,
  see section 2); the tablet plant's mill box is still a `unit:splitter`.
  A screen, a classifier and a hydrocyclone on the same grid exist as
  `unit:screen`, `unit:classifier` and `unit:hydrocyclone` (section 2).
  A cake filter, a thickener and a sedimenting centrifuge on a slurry exist as
  `unit:cakeFilter`, `unit:thickener` and `unit:sedimentingCentrifuge` (section 2).
* Missing: blend uniformity and segregation, coating film thickness and
  weight gain kinetics.
* Witness: `tutorials/batch/plant/apalutamide01_tablets`.

### Clean utilities: HVAC air changes and purified water (cleanroom air, AHU, PW generator)
* Computes: `pass:cleanUtilities`: per room, supply air = air changes per
  hour of its grade x room volume (`key:changesPerHour`, rates YOU declare
  and cite), fan power and the sensible heating and cooling duty of the
  fresh air (`key:hvac`); purified water demand per lot, the peak overlap in
  the plan's Gantt, the generator and the storage (`key:purifiedWater`), with
  the cleaning water of the batch plan joining the same ledger.  The supply
  air of each grade is priced by a quote (`key:hvacGrade`,
  `key:valuePerSupplyAir`).
* Checks: refuses a grade with no declared air-change rate.
* Missing: humidity and latent load, room heat gains, filter pressure drop
  beyond the declared fan rise; no air-change table is shipped.  The PW
  generator and tank are sized but not costed (quote them).
* Witness: `tutorials/batch/plant/donepezil01_tablets`.

### GMP building, room grades, airlocks, pressure cascade (cleanroom layout, gowning, personnel and material flows)
* Checks: `key:building` in `system/layoutDict`: floors, rooms with grade
  A|B|C|D|CNC and pressure, airlocks as rooms with a regime, doors, stairs,
  lifts, personnel/material/waste flows.  A building that cannot exist is
  refused (overlapping rooms, a door with no shared wall, equipment that does
  not fit its room); a GMP rule broken is announced (cascade step, airlock
  regime, grade change without an airlock, ungowned entry, containment, flow
  crossings, ATEX against ignition, no escape route).
* Missing: particle-count classification, door widths, travel distances.
* Witness: `tutorials/batch/plant/donepezil01_tablets` (`pack:layout`).

### Operator panel of a batch run (alarms, limits, displays, operator interface)
* Checks: `key:elements` in `system/panelDict` of a `choupoBatch` case, read
  after the time loop: number, bar, trend and lamp displays over published columns, each with
  a reason, limits with their source and reason, alarms with the action they
  ask for, messages.  A malformed panel is refused by name; the engine reports
  FACTS: a quantity not published or constant over the run, a scale that hides
  the run, a limit outside its scale, a limit violated at k of n written
  instants and from when, a limit the run never approached, a controller no
  element shows, several alarms on one quantity, the count of active alarms,
  the instants a message would fire.  Never a grade.
* Seen in the GUI: the Panel view (read-only: number, bar, trend, lamp at a
  time cursor, limits drawn, colour only for an alarm the engine reports, the
  facts as written; `?panel=` pop-out; User Guide `sec:panelWorkspace`).
* Missing: editing it in the GUI (a later slice), a draft tool, the driver binaries
  (`choupoCtrl`, `choupoSemiContinuous`), a dimension per column; alarm
  practice is good practice, not verified against a standard.
* Witness: `tutorials/batch/electrodialysis/edbatch01_constant_current`.

### API synthesis, crystallisation, isolation (batch reactor, filtration, centrifuge)
* Computes: in `choupoBatch`, `batchUnit:batchReactor` (kinetics, heat,
  dosing), `batchUnit:batchCrystalliser`, `batchUnit:batchStill`; steady
  `unit:crystalliser` and `unit:cstr`.
* Isolation: `unit:cakeFilter` (rotary drum or cyclic press, cake and medium
  resistance, washing) and `unit:sedimentingCentrifuge` (tubular bowl or disc
  stack, Sigma theory, cut size) exist in `choupoSolve` on cycle-averaged
  streams (section 2, solid-liquid separation row; witnesses
  `tutorials/steady/solids/filter02_caco3_pressWashing` and
  `tutorials/steady/solids/centrifuge01_tubularBowl_geankoplis`).  Their
  limits are that row's `Missing:` list (no constant-rate or centrifugal
  filtration, no centrifuge drive power or sizing); a pharmaceutical filter
  dryer or a basket centrifuge is not modelled, so use `unit:splitter` for
  those and say it is a balance.
* Computes, steady `unit:crystalliser` with `operation { saturation
  speciated; }`: ONE product salt crystallised from a liquor of several
  salts (common ion and the multi-ion Pitzer mixing terms), the saturation
  index of every other admitted solid published, a second solid past its
  saturation refused by name ([`docs/ai/unit-ops.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/unit-ops.md), Theory Guide
  `sec:cryst-speciated`).  Missing there: two salts crystallising in one
  unit, a population balance on this route, a mixed solvent, a hydrate
  product.
* Missing: coupling a `choupoBatch` recipe to the batch plan of a
  `choupoSolve` plant.
* Witnesses: `tutorials/batch/reactor/batch01_first_order`,
  `tutorials/batch/reactor/batch27_semibatch_dosing`,
  `tutorials/batch/crystallisation/batch13_nacl_pitzer`.
