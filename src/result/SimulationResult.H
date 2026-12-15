/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
-------------------------------------------------------------------------------
Struct
    Choupo::SimulationResult

Description
    Output of one simulator pass.  Used by:
      * the OuterDriver layer    — extracts responses from `kpis` for the
                                    next design point;
      * the PostProcessor layer  — sizing and costing read both streams
                                    and kpis (e.g. V_R from a CSTR, Q
                                    from a Heater).

    streams:  full stream registry from the flowsheet
    kpis   :  per-unit key-value pairs declared by each unit op's
                kpis() override (e.g. CSTR exposes V_R, T, X_limiting;
                a column exposes nStages, R, D, T_top, T_bot, etc.).
    converged:  true if every layer of the simulator converged.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Advisory.H"
#include "core/BatchPlanRecords.H"   // the batch plant (C99)
#include "core/BuildingRecords.H"     // the GMP interior (C97)
#include "core/PanelRecords.H"        // the operator panel (C371)
#include "core/ProblemDivergence.H"
#include "core/Dictionary.H"         // DictPtr (unitDicts)
#include "core/FlatUnit.H"
#include "result/HeadlinePointer.H"          // topology, not output -- see that header
#include "core/ResultRecords.H"      // the eight plain records this struct
                                    //   carries.  They are in `core` because
                                    //   the ENGINE produces them and the
                                    //   RESULT carries them -- filed only
                                    //   here, nothing below band 2 could name
                                    //   a diagnostic it computes itself (D7).
#include "core/ThermoResolution.H"
#include "core/Types.H"
#include "streams/ProcessStream.H"
#include "thermo/SaturationCurves.H"
#include "result/ColumnParts.H"      // the column's parts (C589)
#include "result/UnitProfile.H"      // profiles only -- never the unit-op
                                    //   hierarchy (build hygiene).  Moved out
                                    //   of `unitOperations/` with this header:
                                    //   a profile is something the pipeline
                                    //   PRODUCED, and leaving it there made
                                    //   `result` and `unitOperations` include
                                    //   each other (debt D2).
#include "result/ClosureVariable.H"  // closure variables (C174) -- pure data

#include <functional>
#include <map>
#include <memory>
#include <set>
#include <optional>
#include <string>
#include <vector>

namespace Choupo {

class ThermoPackage;   // only through `thermoForPost` below -- never included
class Dictionary;      // only through `thermoForSystem` below


//  `FlatUnit` used to be declared HERE, and that is what made `core` reach up
//  into `streams`, `thermo` and `unitOperations`.  It is topology, it reads
//  nothing, and it now lives in `core/FlatUnit.H` -- which this header
//  includes, so `result.topology` below is unchanged for every reader.








struct SimulationResult
{
    std::map<std::string, ProcessStream>                          streams;
    // Plant-boundary OUTLET aliases: a sector output (BRINE.halite) is COPIED
    // onto the domain boundary name (halite) for reporting/GUI, so `streams`
    // holds both.  The stream-state writer skips these -- the state model stores
    // each stream ONCE, at the level `StreamOwnership` puts it at (arch doc
    // 2.4).  An alias is a LABEL for a stream a sector already owns, never a
    // second state file, which is why a plant OUTLET does not rise.
    std::set<std::string>                                         boundaryAliases;
    // alias/label -> the stream identity it copies (one physical stream,
    // two names; reports count the identity once, under the alias name)
    std::map<std::string,std::string>                              boundaryAliasOf;
    // The same relation read from the STREAM's side, and restricted to the
    // domain's OWN boundary: stream identity -> the outlet name the plant
    // declared for it (`DRYING.DryPowder` -> `Powder`), present only where the
    // two differ.  It is NOT `boundaryAliasOf` inverted: that map also carries
    // the bare SECTOR labels the relabel pass mints (`Cond1`), which name no
    // plant boundary at all.  A report draws the identity as its ROW and this
    // as a COLUMN -- one row per physical stream, the author's boundary name
    // beside it.  Empty on a case whose plant renames nothing.
    std::map<std::string,std::string>                              boundaryOutletLabelOf;
    //  stream name -> the DECLARED utility circuit it belongs to, stamped by
    //  the massBalance report from `streams/UtilityCircuit` -- the ONE home of
    //  that attribution.  A reader that must present the process scope apart
    //  from the utilities (the GUI's material-balance plot is the first, where
    //  ammonia02's cooling water is 99.2 % of the mass and hides everything
    //  else) GROUPS BY THIS instead of re-reading the `utilities` block and
    //  matching stream names for itself -- the second home the first law was
    //  taken out of on 2026-09-05.  Empty unless the case declares a circuit.
    std::map<std::string,std::string>                              utilityCircuitOf;
    std::map<std::string, std::map<std::string, scalar>>           kpis;
    //  the unit each KPI of `kpis` is published in, declared by the unit
    //  (UnitOperation::kpiUnits); a KPI missing here publishes no unit
    std::map<std::string, std::map<std::string, std::string>>      kpiUnits;
    //  each unit's headline POINTERS (UnitOperation::headline(), C736 S1a), as
    //  the unit built them after its solve; resolved against the publications
    //  by views::resolveHeadlines.
    std::map<std::string, std::vector<HeadlinePointer>>            headlinePointers;
    //  the pointers above resolved against the publications, in topology order
    std::vector<ResolvedHeadline>                                  headlines;
    std::vector<FlatUnit>                                          topology;
    //  The dicts the units were BUILT from, in `topology` order, under the
    //  same qualified names (Flowsheet::unitDicts, DEV.md 4c C52).  For the
    //  readers that need a unit's own declarations on a plant whose root
    //  lists no `units` -- the utility allocation's work wires and declared
    //  utilities.  Never emitted.
    std::vector<DictPtr>                                           unitDicts;

    //  THE RESOLVED TEAR STREAMS -- the qualified, flattened names the outer
    //  loop cut.  Topology, like `topology` above, and here for the same
    //  reason: every reader that needs to know whether a stream is a torn
    //  recycle edge would otherwise recover it by matching the authored bare
    //  word against a qualified name on its LAST DOTTED SEGMENT.  That is the
    //  name identity this project bans, and it misfiles any two streams that
    //  share a leaf name across sectors.  Empty for a tear-free flowsheet.
    std::vector<std::string>                                       tearStreams;
    //  THE LOOP EACH TEAR CUTS (DEV.md 4c C42): the units and the streams of
    //  the material cycle(s) the tear edge closes, as the sequential-plan
    //  validator FOUND them (`Flowsheet::validateSequentialPlan`, the one
    //  home of the cycle detection).  A unit is on the loop when the tear's
    //  consumer reaches it and it reaches the tear's producer; a stream is on
    //  it when its producer and a consumer both are.  Topology, published so
    //  a reader DRAWS the loop rather than re-detecting it.  Keyed by tear.
    struct RecycleLoop
    {
        std::vector<std::string> units;
        std::vector<std::string> streams;
    };
    std::map<std::string, RecycleLoop>                             recycleLoops;
    std::map<std::string, std::vector<scalar>>                     convergence;
    std::map<std::string, UnitProfile>                             profiles;
    std::map<std::string, ColumnParts>                             columnParts;   // C589: a column's parts, never streams
    std::map<std::string, EquipmentSizing>                         sizings;

    //  DID A SIZING PASS RUN AT ALL?  `sizings` being empty means two very
    //  different things -- no pass ran, or a pass ran and sized nothing
    //  because every unit failed -- and the costing pass used to conflate
    //  them, asking "did SizingPass run first?" when the answer was usually
    //  yes and the reasons were already printed above.  The two have
    //  different remedies, so the distinction is carried rather than guessed.
    bool                                                           sizingAttempted = false;

    //  THE TRAINS A PLANT IS BUILT IN (DEV.md 4c C199).  A plant of identical
    //  parallel trains is simulated ONCE at plant flow and sized PER TRAIN:
    //  the physics does not change, the organisation does.  Declared in the
    //  postDict `sizing { trains { count; source; reason; } }`, read by the
    //  sizers whose entry says `perTrain yes;`.  count 0 = none declared.
    struct TrainDeclaration
    {
        int         count = 0;
        std::string source;
        std::string reason;
    };
    TrainDeclaration                                               trains;
    //  WHICH UNITS THE SIZING PASS TRIED AND COULD NOT SIZE, each with the
    //  refusal its sizer gave (2026-10-17, DEV.md 4c C79).  The pass has
    //  always printed them and counted them; a reader downstream -- the plot
    //  plan -- needs to tell "this item was refused by its sizer" from "this
    //  item names nothing", because the first is already a reported failure
    //  and must not cost the run, while the second is a typo.  Keyed by the
    //  sizing entry's name (a unit, or a storage entry).
    std::map<std::string, std::string>                             sizingRefusals;
    std::map<std::string, CostBreakdown>                           costs;
    std::vector<std::string>                                       componentNames;
    // Per-component molar mass in kg/kmol; populated by the
    // application main() from the thermo package before result
    // emission so the JSON layer can derive mass flows (F_mass =
    // F * Sigma z_i * MW_i) without dragging the whole ThermoPackage
    // through the emitter signature.  Empty when not populated; the
    // emitter then skips the F_mass field.
    std::map<std::string, scalar>                                  componentMolarMass;

    //  THE CASE'S DECLARED PACKAGE, ON DEMAND, for a post-processing pass
    //  that must PRICE A PHASE (2026-10-07, DEV.md 4c C44): a storage tank is
    //  sized on the density of the liquid it holds, and an item's inventory
    //  is its volume times the density of what fills it.  The sizing pass had
    //  no route to a density at all -- every residence-time volume is
    //  `N R T / P`, ideal gas, said on the sizing line -- because the package
    //  lives on `runSimulation`'s stack and is gone by the time the chain
    //  runs.
    //
    //  A FUNCTION, NOT A PACKAGE, AND THAT IS DELIBERATE.  Building a package
    //  is not free and may announce itself, so it is built only when a pass
    //  actually ASKS -- a postDict that declares no storage and no inventory
    //  never calls this, and its run is byte-identical to what it was before
    //  this member existed.  The binary that knows the declared dicts sets
    //  it (choupoSolve, once per process, cached); EMPTY elsewhere, and a
    //  pass that needs a density then refuses by name rather than guessing
    //  one.  It is the case's GLOBAL package: a unit with its own `thermo {}`
    //  world is priced on the global one, and the pass that asks says so.
    std::function<std::shared_ptr<const ThermoPackage>()>         thermoForPost;
    //  A DECLARED SYSTEM OTHER THAN THE CASE'S, built on demand against the
    //  case's own component database (2026-10-07, DEV.md 4c C48): an
    //  exchanger design prices its UTILITY side -- cooling water is not one
    //  of an ammonia loop's components -- with the system the utility's own
    //  record declares (`thermophysicalSystem {}` in data/standards/
    //  utilities/<name>.dat).  The records it names are resolved exactly as
    //  the case's are, so a SEALED case must carry them (the seal refuses
    //  by name otherwise, and `bin/choupo-import` grows it).  Same posture
    //  as `thermoForPost`: built only when a pass asks, choupoSolve only,
    //  empty elsewhere -- and a pass that needs it then refuses by name.
    std::function<std::shared_ptr<const ThermoPackage>(
                      const std::shared_ptr<Dictionary>&)>
                                                                   thermoForSystem;
    std::optional<BinaryTxy>                                       txy;
    // Utility consumption summary.  Aggregated across the
    // flowsheet by ProcessStream::category.  Key is the user-defined
    // category (e.g. "LP_steam_170kPa", "coolingWater_298K");
    // value is the total mass flow [kg/s SI] of every stream sharing
    // that category.  Streams with empty category are process streams
    // and do NOT appear here.
    std::map<std::string, scalar>                                  utilities;

    // Computed variables.  Post-processing expressions declared as
    // `variables { Q_total { compute "evap1.Q + evap2.Q"; unit kW; } }` in
    // the flowsheetDict, evaluated by ComputedReport against the KPIs and
    // streams above after the solve.  Stored in canonical SI; the declared
    // `unit` is for display only.
    std::map<std::string, scalar>                                  computed;

    // Energy wires.  One entry per direct scalar coupling
    // between unit ops (turbine shaft -> compressor, heater Q from
    // furnace,...).  See struct EnergyWire above.
    std::vector<EnergyWire>                                        energyWires;
    // Utility allocation: per-duty sizing of plant utilities by temperature
    // level (steam grade / cooling water / ...), incl. carried duties.
    // Populated before the result is emitted so the GUI sees it.
    std::vector<UtilityAllocation>                                 utilityAllocation;
    // Batch SEQUENCE timeline (choupoBatch): every recipe action that FIRED
    // (with its trigger -- a time or the `when` condition that tripped) plus
    // unit-reported status events (a rectifier hitting refluxMax).  The
    // machine-readable feed of the recipe sequence/Gantt view; empty for
    // steady runs and recipe-less batch runs.
    struct TimelineEvent
    {
        scalar      t = 0.0;
        std::string kind;      // "recipe" | "status"
        std::string action;    // transfer | setParameter | <status name>
        std::string detail;    // human-readable, pre-formatted
        std::string trigger;   // "time" | "when: <unit.q op v>" | "" (status)
        std::string from;      // acting unit (transfer source; setParameter/
                               //   status unit) -- the Gantt lane
        std::string to;        // transfer destination; empty otherwise
        scalar      tEnd = -1.0;  // > t: a CONTINUOUS action's interval end
                                  //   (dischargeTo / externalOutlet); < 0
                                  //   for instantaneous events.  Last field
                                  //   so existing brace-inits stay valid.
    };
    std::vector<TimelineEvent>                                     timeline;

    // The MATERIAL LEDGER (forum #88): one structured record per material
    // edge of the campaign -- a discrete recipe `transfer` or one step of a
    // continuous `dischargeTo` -- with the per-component amount moved.  The
    // timeline and the Gantt are PROJECTIONS of this; balances read THIS,
    // never reconstructed from strings.
    //  kind is a STABLE ENUM STRING: "discrete" | "continuous" | "external".
    //  tStart/tEnd bound the interval material actually moved (equal for a
    //  discrete event).  The thermodynamic history is preserved EXACTLY where
    //  it matters for energy: H_kJ integrates each package's enthalpy AT ITS
    //  OWN instant and temperature (Sum over packages of n_pkg*h(T_pkg)) --
    //  a single end-temperature stamped on an accumulated dn destroys the
    //  transported enthalpy (forum #99-P0).  When any package's enthalpy is
    //  unavailable, H_valid goes false and H_missing names the species: the
    //  record never carries a decorative number.
    struct TransferRecord
    {
        scalar      tStart = 0.0, tEnd = 0.0;   // s
        std::string from, to;                    // vessels; to may be an
                                                 // "(external boundary)" role
        std::string kind;                        // discrete|continuous|external
        std::string why;                         // the engine's own one-line
                                                 // reason this stream exists
                                                 // (named streams, C258);
                                                 // empty for plain transfers
        std::map<std::string, scalar> dn;        // kmol moved, per component
        scalar      H_kJ    = 0.0;               // integrated transported enthalpy
        bool        H_valid = false;
        std::vector<std::string> H_missing;      // species lacking h(T) data
    };
    std::vector<TransferRecord>                                    transfers;

    // The ENERGY LEDGER (forum #98.3/#99/#101): one structured record per
    // SEGMENT of constant physics on one vessel -- a recipe setParameter
    // closes the running segment and opens a new one, so a record's E_kJ is
    // always the EXACT integral over an interval the stated basis actually
    // covers (#99-1: no representative rate ever substitutes the history --
    // a mean rate is E/(tEnd-tStart), derivable, never stored).  kind is the
    // full canon reserved up front (#99-2) so the campaign balance reads
    // canonical records, never side calculations:
    //     reaction | sensible | latent | mixing | impulse
    //   | externalH | shaftWork | heatLoss
    // Validity carries the SAME monotonic discipline as the material ledger:
    // an unpriceable contribution poisons the segment forever, E_missing
    // names why, and a partial integral is never emitted.  `basis` is the
    // glass-box statement of the physics used (e.g. "isothermal closed
    // vessel at constant P: Q = dH = sum dn_i*h_i(T), elements datum").
    struct EnergyRecord
    {
        scalar      tStart = 0.0, tEnd = 0.0;   // s
        std::string unit;                        // the vessel
        std::string kind;                        // stable enum string (above)
        scalar      E_kJ    = 0.0;               // exact integral, sign: heat
                                                 //   ADDED to the vessel > 0
        bool        E_valid = false;
        std::vector<std::string> E_missing;      // named reasons / species
        std::string basis;                       // physics statement
        // The process temperature a UTILITY must beat to serve this duty
        // -- the segment's WORST-case end (max T for heating, min T for
        // cooling), so the tier pick is always feasible over the whole
        // record.  -1 = unknown (the utility pass skips it, NAMED).
        scalar      T_service_K = -1.0;
        //  true: a NAMED HEAT STREAM (C258) -- heat a modelling assumption
        //  implies (the duty that holds a bed isothermal), booked as its own
        //  record so the first law closes and the stream is the explanation.
        //  The campaign publishes its total as `energy_kJ_stream_<kind>`;
        //  `basis` is the engine's own sentence the screen draws.
        bool        named = false;
    };
    std::vector<EnergyRecord>                                      energyLedger;

    // Solver "speak-up" advisories (bound active at the solution, rating
    // exceeded, auto-init) -- the same events printed to the log, carried here
    // so the GUI surfaces them.  Drained from AdvisoryLog after each pass.
    std::vector<Advisory>                                          advisories;
    //  PROBLEM DIVERGENCE -- a DIFFERENT channel from the advisories above,
    //  deliberately.  An advisory qualifies the answer ("extrapolated 3 K");
    //  a divergence says the answer is to a different question (a declared
    //  NRTL pair that ran ideal, a rigorous column replaced by a shortcut).
    //  Merging them would bury the one line that changes what the number
    //  means among nine that do not.  Drained from ProblemDivergence after
    //  each pass, exactly as the advisories are.
    std::vector<Divergence>                                        divergences;
    // Binary-pair resolution provenance: where each activity-model pair came
    // from (inline / per-node file / plant-root / standard library / ideal-
    // default) + the file's own provenance.source.  Feeds the GUI foundation
    // navigator + pair-coverage matrix.  Drained from ThermoResolutionLog.
    std::vector<PairResolution>                                    thermoResolution;
    std::vector<ComponentCoverage>                                 componentCoverage;
    // Model-boundary audit: where adjacent units use different thermo models,
    // the enthalpy they disagree about (or a refusal across a speciation
    // change).  Populated by the Flowsheet; surfaced in the run log AND here.
    std::vector<ModelBoundaryFinding>                             modelBoundaries;
    // Per-unit ENERGY CLOSURE with the model-boundary step accounted
    // separately: the raw imbalance, the declared step, and what remains.
    // Populated by the energyBalance report (which computes the step from
    // the unit's DECLARED thermo world, assembled by the report itself --
    // see reporting/ModelBoundaryLedger.H on why that duplication is
    // deliberate).  Emitted as `energyClosures` in the result JSON.
    std::vector<EnergyClosureRecord>                              energyClosures;
    //  CLOSURE VARIABLES (DEV.md 4c C174, result/ClosureVariable.H): every
    //  term a unit published that it computed AS THE REMAINDER of one of its
    //  own balances, with the unit's second route where it has one.  Filled
    //  by the binary from Flowsheet::unitClosures(); read by the balance
    //  reports (which stamp their per-unit rows from it) and emitted as
    //  `closuresByConstruction`.  Empty when no unit declares one -- an
    //  absence that means "none", never "not asked".
    std::vector<ClosureVariable>                                  closuresByConstruction;
    // THE PLANT-BOUNDARY FIRST LAW, as the energyBalance report decided it:
    //   Σ H(feeds) + Q_boundary = Σ H(products) + residual.
    // Stamped by the report (the ONE home of that arithmetic -- which
    // duties count as boundary heat, which are internal, which are already a
    // feed) and emitted as `globalEnergyBoundary` in the result JSON so the
    // GUI DRAWS it.  Until 2026-09-05 the GUI re-derived Q from the utility
    // allocation and showed the flagship at 372.5 kW (1.79 %) where this
    // ledger closes at 34.4 kW (0.163 %): the two cooling duties no utility
    // served were simply absent from its sum.  `present` is false until the
    // report runs; a reader that finds it false says the report did not run
    // and computes nothing in its place.
    struct GlobalEnergyBoundary
    {
        bool   present       = false;
        scalar H_feeds_kW    = 0.0;
        scalar Q_boundary_kW = 0.0;
        //  Q_boundary_kW, TOLD APART (2026-09-12).  The steady-flow energy
        //  equation is  dH = Q - W, and until now the ledger carried only
        //  the sum of its right-hand side -- so no reader could draw the
        //  equation, only its total.  These two are an ADDITIVE
        //  decomposition and `Q_heat_kW + W_shaft_kW == Q_boundary_kW`
        //  EXACTLY, by construction: the report accumulates the work items
        //  and DERIVES the heat by subtraction (the `phases {}` rule --- one
        //  side stored, the other derived, so two roundings cannot drift
        //  apart).  `Q_boundary_kW` keeps its meaning and its value to the
        //  last bit, so every golden recorded before this exists is
        //  unaffected.
        //
        //  SIGN: both keep the convention of every energy item in this
        //  engine --- POSITIVE = energy ADDED to the process streams.  A
        //  turbine's shaft work is therefore NEGATIVE here, and the textbook
        //  W (work done BY the fluid) is  -W_shaft_kW.  One convention,
        //  stated; a reader that wants the other negates.
        scalar Q_heat_kW     = 0.0;
        scalar W_shaft_kW    = 0.0;
        scalar H_products_kW = 0.0;
        scalar residual_kW   = 0.0;
        scalar residual_pct  = 0.0;
        //  A PERCENTAGE NEEDS A SCALE, AND SOME PLANTS DO NOT SUPPLY ONE
        //  (2026-09-08).  When the denominator collapses to the numerical
        //  floor the ratio is not a small number, it is not a number: the
        //  triple-effect evaporator published -6.16e14 % from a -6162.5 kW
        //  residual over a 1e-9 kW "scale".  `residual_pct_available` false
        //  means every reader must print the ABSOLUTE residual and say the
        //  percentage is unavailable -- never draw the ratio anyway.  Same
        //  rule as the by-unit closure column: an absent number is an empty
        //  field, never a number.
        //  WHAT residual_pct IS A PERCENTAGE OF.  Published so a reader DRAWS
        //  the basis instead of restating it: the GUI used to spell the
        //  formula out in its own prose, which goes quietly false the day the
        //  basis moves -- and it moved on 2026-09-08.
        scalar      residual_denom_kW = 0.0;
        std::string residual_basis;      // e.g. "energy exchanged (sum|duties| + |Q|)"
        int    n_feeds       = 0;
        int    n_products    = 0;
        int    n_gap         = 0;     // boundary streams with no enthalpy datum (skipped, announced)
        bool   residual_pct_available = true;
        bool   noBoundary    = false; // a fully closed loop: the first law is vacuous here
        std::string datum;            // the enthalpy reference every term is on ("elements")
    };
    GlobalEnergyBoundary                                          globalEnergyBoundary;
    //  THE PLANT-BOUNDARY MATERIAL SUMMARY, IN TWO SCOPES (2026-09-08).
    //  Stamped by the massBalance report -- the ONE home of that arithmetic,
    //  on the same rule `globalEnergyBoundary` was put under on 2026-09-05:
    //  the engine decides and the GUI draws.
    //
    //  The TOTAL scope is what the report has always published: every
    //  boundary stream, utilities included.  The PROCESS scope appears only
    //  when the case DECLARES a utility circuit (`utilities ( ... )` in the
    //  flowsheetDict), and is the same balance with the declared circuits'
    //  supply and return left out.  Both travel, because the second is a
    //  presentation of the first and a reader must be able to see both:
    //  ammonia02's cooling water is 99.2 % of the mass in its own balance, so
    //  its 100.0000 % closure passed by DILUTION -- a 1 % loss of syngas
    //  would have read as 0.008 %.
    //
    //  THE SEPARATION IS PRESENTATION, NEVER VALIDATION SCOPE: the per-unit
    //  balances, the element balance and the energy balance keep covering
    //  every stream.  `present` is false until the report runs; `declared`
    //  false means no circuit was declared and the process scope IS the total
    //  one (the fields are then equal, never invented).
    //
    //  The JSON block is emitted only when `declared` -- so a case with no
    //  `utilities` block writes byte-for-byte what it wrote before this
    //  existed, and the block's PRESENCE answers "was anything declared".
    struct GlobalMassBoundary
    {
        bool   present            = false;
        bool   declared           = false;   // a `utilities` block was read
        int    n_circuits         = 0;
        scalar total_in_kg_per_h  = 0.0;
        scalar total_out_kg_per_h = 0.0;
        scalar total_closure_pct  = 0.0;
        scalar process_in_kg_per_h  = 0.0;
        scalar process_out_kg_per_h = 0.0;
        scalar process_closure_pct  = 0.0;
        //  What the declaration removed from the presented summary, and what
        //  share of the total it was -- the number that says whether the
        //  total closure was a statement about the process at all.
        scalar utility_excluded_kg_per_h = 0.0;
        scalar utility_fraction_pct      = 0.0;
        //  A closure needs a boundary.  Both flags follow the report's own
        //  `n/a` rule: nothing crossing means there is no closure to state,
        //  and 0/0 printed as 0.0000 reads as the gravest violation possible.
        bool   total_closure_available   = true;
        bool   process_closure_available = true;
    };
    GlobalMassBoundary                                            globalMassBoundary;
    // Economic appraisal: the headline scalars + the full year-by-year DCF
    // table, populated by EconomicsPass.  `present` is false until the pass
    // runs.  The .ods / .csv cash-flow spreadsheet is built from this.
    EconomicsSummary                                              economics;
    //  The plant layout check's conclusion (DEV.md 4c C75); empty unless the
    //  case declares `system/layoutDict` (`postProcessing/layout/PlantLayout`).
    PlantLayoutRecord                                             layout;
    //  The GMP interior (DEV.md 4c C97); empty unless `system/layoutDict`
    //  declares `building {}` (`postProcessing/layout/BuildingLayout`).
    BuildingRecord                                                building;
    //  The batch plant designed on this material balance (DEV.md 4c C99);
    //  empty unless the postDict declares `batchPlan {}`
    //  (`postProcessing/BatchPlanPass`).
    BatchPlanRecord                                               batchPlan;
    //  The operator panel a case declared in `system/panelDict` and the
    //  FACTS about it (DEV.md 4c C371); empty (`present` false) unless the
    //  case declares one (`postProcessing/panel/PanelPass`).
    PanelRecord                                                   panel;
    //  THE DECLARED VIEWS of this run (C271): the JSON object views::Reader
    //  returns for a steady case whose `system/postDict` carries `views`;
    //  emitted as the result's top-level `postProcessing` block, empty (and
    //  not emitted) for every other case.
    std::string                                                   postProcessingBlock;
    //  C736 S2a: the case summary (postProcessing/views/CaseSummary.H), a JSON
    //  object built last from what the run published; empty = none.
    std::string                                                   summaryBlock;
    bool                                                           converged = true;
    //  A run seeded from `--restart-tears` says so (and is not a plain run: the
    //  iteration-time history and advisories of a full solve are not re-emitted).
    //  Emitted as the `restart` block only when `restartApplied`; absent otherwise.
    bool                                                           restartApplied = false;
    std::string                                                    restartRecord;
    int                                                            restartIterationsSkipped = 0;

    //  ---- Provenance seal, tri-state (forum 2026-08-02) -----------------
    //  The manifest's claim and its RETRACTION must travel together.  Until
    //  now verifySeal() returned a divergence count that all three binaries
    //  discarded, so the divergence lived on stderr and nowhere else -- and
    //  a golden recorded from a diverged run was byte-indistinguishable
    //  from one recorded from a verified run, while every report and
    //  converged/ directory inherited the release name.
    //
    //    "verified"  a manifest exists and every claimed record hashes as
    //                claimed -- this case reproduces the release it names
    //    "diverged"  a manifest exists and sealDivergedRecords lists what
    //                no longer matches
    //    "unsealed"  no manifest -- NO CLAIM IS MADE, which is NOT the same
    //                as passing (reporting "no divergences" for a case that
    //                sealed nothing would be the lie this field ends)
    std::string                                sealVerdict = "unsealed";
    std::vector<std::string>                   sealDivergedRecords;
};

} // namespace Choupo
