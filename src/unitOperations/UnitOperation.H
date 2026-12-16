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
Class
    Choupo::UnitOperation

Description
    Abstract base for every unit operation, with an explicit run-time
    selection ("factory") consistent with VaporPressureModel,
    ActivityModel, EquationOfState and HeatCapacityModel.

    Selection by dictionary:

        UnitOperation::New(unitDict)
            reads `type` from the dictionary (e.g. "cstr", "isothermalFlash",
            "distillationColumn") and returns a default-constructed
            std::unique_ptr<UnitOperation>.

    Built-in types are registered explicitly in registerBuiltins(), which
    the main application must call once at start-up.  Adding a new unit
    operation requires:
        1.  Implement it under  src/unitOperations/<category>/MyOp.{H,cpp}.
        2.  #include it inside UnitOperation.cpp and add a one-line entry
            to UnitOperation::registerBuiltins().
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "core/Types.H"
#include "streams/ProcessStream.H"
#include "result/UnitProfile.H"
#include "result/ColumnParts.H"
#include "result/ClosureVariable.H"
#include "result/HeadlinePointer.H"
#include "unitOperations/UnitAcceptance.H"

#include <functional>
#include <map>
#include <memory>
#include <optional>
#include <string>
#include <utility>
#include <vector>

namespace Choupo {

// The unit-op interface passes the thermodynamics BY REFERENCE only -- a
// forward declaration keeps ThermoPackage.H (and everything it drags) out
// of the 95-unit include fan-out; each .cpp that actually CALLS package
// methods includes thermo/ThermoPackage.H itself (build hygiene 3/6).
class ThermoPackage;
namespace solver { struct JacobianAuditLedger; }   // solver/NewtonND.H
namespace analytic { struct ChainView; }            // analytic/ChainJacobian.H

class UnitOperation
{
public:
    virtual ~UnitOperation() = default;

    virtual const std::string& type() const = 0;

    // Carry out the calculation; print its own report.  Returns 0 on success.
    virtual int solve(const DictPtr& dict,
                      const ThermoPackage& thermo,
                      int verbosity) = 0;

    // Streams produced by the last successful call to solve().  Order is
    // part of each unit-op's contract; the Flowsheet binds them to names
    // via its `outputs (... )` declaration.
    virtual std::vector<ProcessStream> producedStreams() const { return {}; }

    //  THE ANALYTIC VIEW THIS UNIT KEPT AFTER ITS LAST solve() (C587 S-C1,
    //  PROVISIONAL): d(outlet streams)/d(inlet streams) at the solved point,
    //  for the recycle loop's chain-product Jacobian.  Kept ONLY while
    //  analytic::chainRecording() is on (the default path computes nothing
    //  extra); nullptr: this unit has no view and the loop differences it
    //  alone.  The value survives solve() because the unit does.
    virtual std::shared_ptr<const analytic::ChainView> chainView() const
    { return nullptr; }

    //  HOW THIS UNIT MAPS AN EXTENSIVE INVENTORY FROM ITS INLET TO ITS
    //  OUTLETS -- a DECLARED CAPABILITY, never inferred from the class
    //  name (basis spike, counsel 2026-08-03).
    //
    //  ""                          unclassified: nothing may be carried
    //                              through this unit on trust.
    //  "proportionalExtensiveSplit" every outlet is the inlet scaled by one
    //                              common fraction -- the SAME fraction for
    //                              every species, no reaction, no phase
    //                              selection, no per-component spec.  A
    //                              carried species inventory may therefore
    //                              be divided by exactly that fraction: it
    //                              is algebra, not chemistry.
    //
    //  A separator, membrane, filter, adsorber or selective splitter must
    //  NOT declare this: their outlets are not proportional copies, so no
    //  single fraction exists and the inventory cannot be divided without a
    //  model.  The name of the class is irrelevant; what is declared here
    //  is what the contract reads.
    virtual std::string materialMapping() const { return ""; }

    // Key Performance Indicators emitted by this unit at its last solve().
    // Each unit op exposes scalar values useful for outer-driver layers
    // (sensitivity / optimisation / parameter estimation) and for
    // post-processing (sizing, costing).  Default: empty.
    //
    // Typical conventions:
    //    CSTR           :  V_R, T, X_limiting, tau, k, F_out
    //    PFR            :  V_R, T, X, tau
    //    IsothermalFlash:  T, P, V_over_F
    //    AdiabaticFlash :  T_out, V_over_F, Q_required
    //    Heater         :  Q, Q_kW, T_in, T_out, dT
    //    DistillationCol:  nStages, R, D, B, T_top, T_bottom
    //    Mixer / Splitter :  F_total, T_out
    virtual std::map<std::string, scalar> kpis() const { return {}; }

    //  The unit each KPI is PUBLISHED IN, declared by the unit that computes it
    //  (DEV.md 4c C443): `{ {"N_min", "-"}, {"T_out", "K"} }`, in the units the
    //  numbers in kpis() are held in (SI unless the key says a scale, e.g. Q_kW).
    //  A KPI absent here publishes no unit; a view that names it then declares
    //  the unit itself, said aloud.  Never inferred from the key's spelling:
    //  `N_min` is not minutes and `T_in` is not inches.
    virtual std::map<std::string, std::string> kpiUnits() const { return {}; }

    //  THE ONE TO FOUR NUMBERS THAT MATTER FOR THIS UNIT (C736 S1a), as POINTERS
    //  to what the run published: the unit's own KPI, or a key of one of its
    //  own outlet streams.  Never a value and never a copy: a column's purity
    //  is `outlet distillate, x_<lightKey>`, not a KPI of the same number.
    //  The twin of PropertyOperation::headline(), and built the same way:
    //  asked AFTER solve(), from what THIS model and path published, so a
    //  model that does not publish a number (a CMO column's reboiler duty)
    //  leaves it out.  At most `kMaxHeadline` items, in the order the unit
    //  wants them read.  Default: none.
    //
    //  `outlet` is the position of the stream in the unit's `outputs ( .. )`
    //  list (the order of producedStreams()); `port` is its role in words.
    using HeadlinePointer = Choupo::HeadlinePointer;   // result/HeadlinePointer.H
    virtual std::vector<HeadlinePointer> headline() const { return {}; }

    // ---- CLOSURE VARIABLES (DEV.md 4c C174) -------------------------------
    // The terms this unit published that it computed AS THE REMAINDER of one
    // of its own balances -- so that balance, closed over this unit, cannot
    // be evidence that they are right (result/ClosureVariable.H draws the
    // line between such a term and a duty a single balance merely DEFINES).
    // Each record carries the unit's SECOND ROUTE to the same term when it
    // has one.  Asked after solve(), so a record may depend on the branch
    // the solve took (a CMO column vs a full MESH).  Default: none.
    virtual std::vector<ClosureVariable> closureVariables() const { return {}; }

    // ---- Convergence history ---------------------------------------------
    // Per-iteration residual (or |dx|, whichever the unit's inner loop
    // monitors).  Pushed by the unit op from its solve() loop; consumed
    // by Flowsheet to populate SimulationResult.convergence so the GUI
    // can draw a semilog convergence plot.  Empty for algebraic units.
    void recordResidual(scalar r) { residuals_.push_back(r); }
    const std::vector<scalar>& residuals() const { return residuals_; }
    void clearResiduals() { residuals_.clear(); }

    // 1-D profile of the unit's internal state (axial sweep for PFR,
    // stage table for a column,...).  Default: no profile.  Empty
    // optional means "do not show a profile plot for this unit".
    virtual std::optional<UnitProfile> profile() const { return std::nullopt; }

    //  THE UNIT'S PARTS (C589): the pieces of equipment its model implies and
    //  the named streams between them inside the node (a distillation column:
    //  condenser, reflux drum or decanter, reboiler).  Kept out of the
    //  flowsheet's streams.  Default: none.
    virtual std::optional<ColumnParts> columnParts() const { return std::nullopt; }

    // ---- THE DECLARED INTERIOR (the other direction of the same object) ----
    //
    //  A STATE DIRECTORY IS A RESTARTABLE SNAPSHOT.  In OpenFOAM a time
    //  directory holds one file per FIELD, carrying the boundary conditions
    //  and the internal field together; in Choupo a state view holds one file
    //  per STREAM (the boundary) and, under `internalStates/`, one file per
    //  unit (its interior, one block per kind).  What
    //  `converged/internalStates/<SECTOR>/<unit>` writes, a case may copy
    //  into `0/internalStates/<SECTOR>/<unit>` and OWN -- and then the unit
    //  starts from it instead of from a seed it invents in code.
    //
    //  `readsInteriorKinds()` is the unit's DECLARATION of which kinds it
    //  will read.  It is not decoration: a kind file no unit reads is a
    //  comment sitting in the state directory, and the flowsheet refuses it
    //  by name.  Default empty -- a unit that seeds itself says so by
    //  declaring nothing, and any declared interior for it refuses.
    //
    //  A DECLARED PROFILE THAT DOES NOT SATISFY THE BALANCES IS A SEED, NOT
    //  AN ANSWER.  The unit still solves; the declaration only says where the
    //  iteration starts.  Per the 2026-05-30 rule, the unit ANNOUNCES which
    //  of the two routes it took, both ways.
    virtual std::vector<std::string> readsInteriorKinds() const { return {}; }

    //  Handed to the unit by the flowsheet, from the case's `0/`, BEFORE
    //  solve().  Keyed by kind.
    void setDeclaredInterior(std::map<std::string, UnitProfile> in)
    { declaredInterior_ = std::move(in); }

    //  The declared interior of one kind, or nullptr when the case declared
    //  none.  A pointer rather than an optional: the profile is the case's,
    //  the unit only reads it.
    const UnitProfile* declaredInterior(const std::string& kind) const
    {
        auto it = declaredInterior_.find(kind);
        return it == declaredInterior_.end() ? nullptr : &it->second;
    }

    //  THE UNIT'S OWN PROFILE OF THE PREVIOUS RECYCLE PASS, held by the
    //  flowsheet (a unit is rebuilt on every pass and keeps nothing) and
    //  handed over BEFORE solve() from the second pass of a run on.  It is
    //  the profile a CONVERGED solve of this same unit published in this same
    //  run -- a unit that fails throws, so no other kind is ever stored.  A
    //  unit may START from it (a convergence aid: announced by the unit, and
    //  a declared interior wins over it); a unit that ignores it is unchanged.
    void setPreviousPassProfile(UnitProfile p) { previousPassProfile_ = std::move(p); }

    //  A PART OF THE UNIT ON ITS OWN PROPERTY VARIANT (the ONE door).  A
    //  sub-block of the unit's `operation {}` that writes `thermo <variant>;`
    //  (a column's `condenser { type decanter; thermo <variant>; }`) is
    //  resolved and built by the flowsheet, by the builder of a unit's own
    //  variant, and handed over here BEFORE solve(), under the sub-block's
    //  name.  The package is the flowsheet's and outlives the unit (a unit
    //  is rebuilt on every pass and keeps nothing); solve()'s `thermo`
    //  stays the package the unit's streams are priced on.
    //
    //  A unit names the sub-blocks it reads a package for in
    //  acceptsCompanion (default: none), so a sub-block nobody reads is
    //  REFUSED BY NAME (companionRefusal, the one sentence) and no package is
    //  built for it: the flowsheet asks before building, setCompanion again
    //  at the hand-over.
    struct Companion
    {
        const ThermoPackage* package = nullptr;
        std::string          variant;      // the variant's name, for the run's announcement
    };
    virtual bool acceptsCompanion(const std::string& /*block*/) const { return false; }
    static std::string companionRefusal(const std::string& type, const std::string& unit,
                                        const std::string& block);
    void setCompanion(const std::string& block, const ThermoPackage& package,
                      const std::string& variant, const std::string& unit);
    //  Null when the case declared none for that sub-block.
    const Companion* companion(const std::string& block) const
    {
        auto it = companions_.find(block);
        return it == companions_.end() ? nullptr : &it->second;
    }

    //  THE UNIT'S JACOBIAN-AUDIT LEDGER FOR THIS RUN, held by the flowsheet
    //  for the same reason (a unit is rebuilt on every pass and keeps
    //  nothing): a Newton that audits a declared structure or an analytic
    //  Jacobian against a dense finite-difference one does it once per unit
    //  per run, and reads the verdict on later passes (solver/NewtonND.H,
    //  JacobianAuditLedger).  Null when the unit runs outside a flowsheet
    //  pass: the unit then audits every solve, as it always did.
    void setJacobianAuditLedger(std::shared_ptr<solver::JacobianAuditLedger> l)
    { jacobianAuditLedger_ = std::move(l); }
    solver::JacobianAuditLedger* jacobianAuditLedger() const { return jacobianAuditLedger_.get(); }
    const UnitProfile* previousPassProfile() const
    { return previousPassProfile_ ? &*previousPassProfile_ : nullptr; }

    //  THE SEED THIS UNIT WOULD USE IF THE CASE DECLARED NOTHING, published
    //  so `choupo-init0` can MATERIALISE it as a `0/internalStates/` file.
    //
    //  WHAT IT MUST RETURN IS THE UNIT'S OWN SEED, never a better one
    //  invented for the file (the 2026-05-30 rule: a solver aid is the
    //  student's to own, and a tool that quietly improves it hands back a
    //  crutch nobody chose).  The unit therefore builds it from the SAME
    //  function its `solve()` starts from -- one home, or the file and the
    //  run drift apart the first time either is touched.
    //
    //  `inputs` are the unit's inlet streams in the order the case wired
    //  them, taken from the state `choupo-init0` has just propagated; the
    //  dict is the unit's own block (its `operation` sub-dict is where a
    //  stage count lives).  Keyed by kind, exactly like `declaredInterior`.
    //  Default empty -- a unit that reads no interior materialises none, and
    //  a unit that reads one and cannot build a seed from these inputs says
    //  so by throwing (the tool announces the skip; it is never fatal).
    virtual std::map<std::string, UnitProfile>
    seedInterior(const DictPtr&                    unitDict,
                 const std::vector<ProcessStream>& inputs,
                 const ThermoPackage&              thermo) const
    {
        (void)unitDict; (void)inputs; (void)thermo;
        return {};
    }

    // Demand-driven INPUT flows the unit op computed during solve().
    // Used to push a utility stream's actual consumption back into the
    // Flowsheet's stream registry, so the Streams panel reflects what
    // was really used (e.g. effect1's heating-steam demand) and not
    // a placeholder zero.  The key is the input-stream index (matching
    // the unit's `inputs (... )` list); the value is F in canonical
    // SI (kmol/s).  Default: empty (no writeback).
    virtual std::map<std::size_t, scalar> consumedInputs() const { return {}; }

    // Input indices that a unit declares as utility-typed (0-based, matching
    // the order of `boundary.inlets` in the case's flowsheetDict).  A port
    // listed here is contract to accept ONLY a stream marked as a utility
    // (`category` non-empty, typically populated by `utility <name>;`).  The
    // Flowsheet emits a non-fatal warning at wiring time if a non-utility
    // stream is cabled to such a port, or a utility stream is cabled to a
    // process port — guards a typical student mistake (steam header on a
    // feed inlet, raw-juice on a steam chest).
    //
    // Defaults to empty (all inputs are process-side) — opt in per unit op
    // that has a clearly hardware-distinct utility line.  Typical overrides:
    //     Evaporator     → { 1 }      // input 1 is the heating-side stream
    //     DynamicCSTR    → { 1 }      // input 1 is the jacket stream
    virtual std::vector<std::size_t> utilityPorts() const { return {}; }

    // ---- WHAT THIS UNIT ACCEPTS (DEV.md 4c C188 item 5) --------------------
    //  The unit's DECLARATION of the inlet phases, solvent and components its
    //  model is written for (unitOperations/UnitAcceptance.H;
    //  docs/design/what-a-unit-accepts.md).  Read by the flowsheet's pre-solve
    //  pass on every AUTHORED inlet, by the unit's own solve on the stream it
    //  is handed (`checkAcceptance`, the one place such a refusal is written),
    //  and by `choupoSolve --describe-units`.  Default: accepts every phase,
    //  models every component -- an unmigrated unit behaves as before.
    virtual UnitAcceptance acceptance() const { return {}; }

    // ---- Run-time selection (explicit registry) ----------------------------
    using Factory = std::function<std::unique_ptr<UnitOperation>()>;

    static void registerType(const std::string& name, Factory f);

    // Construct a unit op given a unit-block dictionary that contains a
    // `type <word>;` entry.
    static std::unique_ptr<UnitOperation> New(const DictPtr& unitDict);

    // Construct directly from a type name.
    static std::unique_ptr<UnitOperation> New(const std::string& type);

    // Register all built-in unit-operation types.  Call once at start-up.
    static void registerBuiltins();

    // Diagnostics: list registered type names.
    static std::vector<std::string> availableTypes();

    //  WHICH KINDS A TYPE READS, asked of the CLASS -- the one home for the
    //  question, so no caller keeps a table of its own.  Two callers want it
    //  and neither may re-derive it: the flowsheet refuses a declared field
    //  nobody reads, and the `converged/` interior writer conditions the
    //  sentence it prints in every file's header on the answer.  An
    //  unregistered or unconstructible type reads nothing -- the caller that
    //  cares about the type being unknown says so itself.
    static std::vector<std::string> interiorKindsRead(const std::string& type);

private:
    std::vector<scalar>                    residuals_;
    std::map<std::string, UnitProfile>     declaredInterior_;
    std::optional<UnitProfile>             previousPassProfile_;
    std::map<std::string, Companion>       companions_;
    std::shared_ptr<solver::JacobianAuditLedger> jacobianAuditLedger_;
    static std::map<std::string, Factory>& registry();
};

} // namespace Choupo
