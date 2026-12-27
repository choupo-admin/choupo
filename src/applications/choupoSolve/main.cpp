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
Application
    choupoSolve

Description
    Three-layer simulator driver:

        case/
          system/
            controlDict    -- meta-control (verbosity)
            flowsheetDict  -- topology: units + connections (state in 0/)
            solverDict     -- per-unit-op solver options              [opt]
            outerDict      -- outer driver (sweep / optim / fit / PE)  [opt]
            postDict       -- post-processing chain (sizing, costing)  [opt]
          constant/
            thermoPhysPropDict  -- the thermophysical system
            reactions      -- named-reaction library                  [opt]

    Layer 1 (always):   one simulator pass via Flowsheet
    Layer 2 (optional): outerDict → wrap the pass in an outer algorithm
    Layer 3 (optional): postDict  → augment the result (sizing, cost, …)

    Usage:   choupoSolve [case_dir]
\*---------------------------------------------------------------------------*/

#include "core/distribution/SizeDistribution.H"
#include "core/PropertySourceLog.H"
#include "core/Banner.H"
#include "core/Citation.H"
#include "core/DictAudit.H"
#include "core/Dictionary.H"
#include "core/DisplayUnits.H"
#include "result/ComponentIdentity.H"
#include "result/ResultEmitter.H"
#include "core/Advisory.H"
#include "reporting/BalanceAlarm.H"
#include "core/AdvisorySummary.H"
#include "core/DivergenceSummary.H"
#include "result/SimulationResult.H"
#include "streams/StreamOwnership.H"
#include "streams/StreamStateIO.H"
#include "core/ThermoResolution.H"
#include "streams/StreamMass.H"
#include "materials/MaterialRegistry.H"
#include "thermo/henrysLaw/HenrysLawRegistry.H"
#include "thermo/solution/SolutionRegistry.H"
#include "thermo/membrane/MembraneRegistry.H"
#include "thermo/electrochem/EDStackRegistry.H"
#include "thermo/membrane/MembraneModuleRegistry.H"
#include "thermo/adsorbent/AdsorbentRegistry.H"
#include "thermo/utility/UtilityCatalogue.H"
#include "outerDriver/OuterDriver.H"
#include "outerDriver/EvaluationPool.H"
#include "io/DesignSheetWriter.H"
#include "io/EquipmentListWriter.H"
#include "io/ReliefScenarioWriter.H"
#include "postProcessing/layout/PlantLayout.H"
#include "postProcessing/layout/BuildingLayout.H"
#include "postProcessing/layout/LineSheets.H"
#include "postProcessing/layout/NozzleSchedule.H"
#include "io/InternalStateIO.H"
#include "postProcessing/PostProcessor.H"
#include "postProcessing/views/Calibration.H"
#include "postProcessing/views/RunPublications.H"
#include "postProcessing/views/HeadlineResolve.H"
#include "postProcessing/views/CaseSummary.H"
#include "postProcessing/views/Ternary.H"
#include "reporting/Report.H"
#include "reporting/LawVerdicts.H"
#include "reporting/SecondLawLedger.H"
#include "reporting/UtilityAllocationReport.H"
#include "thermo/PropertyContext.H"
#include "io/SolutionWriter.H"
#include "solver/Convergence.H"
#include "solver/DominantEigenvalue.H"
#include "thermo/Database.H"
#include "thermo/SealCheck.H"
#include "thermo/ThermoAnnounce.H"
#include "thermo/ResolvedView.H"     // the resolved view (C398)
#include "thermo/PropertyVariants.H"  // named variants of the property dictionary (C398)
#include "unitOperations/flowsheet/VariantSelection.H"   // sector dictionaries' variants (C398)
#include "thermo/ThermoPackageBuilder.H"
#include "thermo/SaturationCurves.H"
#include "thermo/ThermoPackage.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/AqueousVolumetric.H"
#include "thermo/pureFluid/PureFluidModel.H"
#include "thermo/SurfaceTensionModel.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/transport/TransportModel.H"
#include "thermo/transport/ThermalConductivityModel.H"
#include "thermo/transport/DiffusivityModel.H"
#include "thermo/transport/LiquidViscosityModel.H"
#include "thermo/transport/LiquidConductivityModel.H"
#include "thermo/transport/LiquidDiffusivityModel.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include "thermo/phase/Phase.H"
#include "unitOperations/heatTransfer/htc/HeatTransferCorrelation.H"
#include "unitOperations/reactor/wallHeatTransfer/BedWallHeatTransfer.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "thermo/reaction/ReactionRate.H"
#include "unitOperations/UnitOperation.H"
#include "unitOperations/separation/cycloneModel/CycloneModel.H"
#include "unitOperations/reactor/gibbsMethod/GibbsMethod.H"
#include "unitOperations/flowsheet/Flowsheet.H"
#include "io/RestartTears.H"          // --restart-tears
#include "thermo/liquidProperty/DensityMethod.H"   // the liquid-density methods (C378 pilot)
#include <algorithm>
#include <cctype>
#include <filesystem>
#include <fstream>
#include <cstdlib>
#include <iostream>
#include <sstream>
#include <map>
#include <memory>
#include <stdexcept>
#include <set>
#include <string>
#include <vector>

using namespace Choupo;
namespace fs = std::filesystem;

// Build-time hook for user-defined unit operations.  A case may
// ship C++ in its `code/` folder that defines new unit-op types and
// registers them here.  The normal binary links an EMPTY stub
// (registerUserTypesStub.cpp); `bin/buildCode` instead links the case's
// own.cpp files under `code/` --- which provide this function --- against
// libchoupo.so, so the new types are available WITHOUT runtime dlopen
// or macro magic.  See bin/buildCode and CLAUDE.md §"case-local code".
void registerUserTypes();

namespace Choupo { extern bool g_trialFailureBudgetActive; }
using Choupo::g_trialFailureBudgetActive;
//  Where a REFUSED run (exit 2) writes its laws verdict (C532 slice 2); empty
//  until the case is entered as a run (not init0, lint or manifest).
static fs::path g_refusedLawsDir;
static fs::path g_restartCase;   // --restart-tears, a single direct pass only (io/RestartTears.H)
// --------------------------------------------------------------------------
//   One simulator pass: load thermo + run flowsheet → SimulationResult.
//   Reusable from the outer-driver layer (varies flowsheetDict each call).

// --------------------------------------------------------------------------
static SimulationResult runSimulation(const DictPtr&     flowsheetDict,
    const Database&    db,
    const DictPtr&     packageDict,       // THE authored v2 system (required)
    const ChemistrySystem* chem,          // constant/chemistryDict (may be null)
    const DictPtr&     solverDict,        // may be null
    const DictPtr&     reactionsDict,     // may be null
    int                verbosity,
    const SolutionControl* solutionCtl = nullptr,  // null => feature OFF
    bool               init0 = false,
    bool               init0Force = false,
    const StreamOverrides& overrides = StreamOverrides{},
    bool               lint = false,
    bool               manifest = false)
{
    // Fresh advisory sink for this pass (so a sweep/optim gets per-pass
    // advisories, and the result carries this pass's).  Cleared BEFORE the
    // thermo build so a thermo-level advisory (e.g. NRTL ideal-defaulted pairs)
    // is captured.
    //
    // The clear starts a new PASS, not a new PROCESS.  A record-level fact
    // whose console line is printed once per process (an unreviewed record,
    // a local-tier component, an estimated D0) is re-RECORDED by every pass
    // that consumes the record -- `AdvisoryLog::addAnnouncedOnce` keeps the
    // per-process latch for the line and a per-pass one for the entry, and
    // this clear resets only the second.  So the caveat block an outer
    // driver prints for ONE named pass lists every fact that pass consumed,
    // not only those it happened to raise first (core/Advisory.H, "THE LOG
    // IS PER PASS"; docs/design/a-fact-raised-once-per-process.md).
    AdvisoryLog::instance().clear();
    ThermoResolutionLog::instance().clear();   // per-pass binary-pair provenance
    //  The divergence record is per-pass for the same reason: an outer
    //  driver evaluating many design points must not carry a
    //  substitution from a point it has already left.
    ProblemDivergence::instance().clear();

    if (!packageDict)
        throw std::runtime_error("choupoSolve: no constant/thermoPhysPropDict"
            " -- every case declares its thermophysical system (v2 grammar).");
    ThermoPackage thermo = ThermoPackageBuilder::build(packageDict, db, chem);
    if (thermoAnnounce(2) && announceOnce("resolvedView:system"))   // C398: before the solve
        resolvedView::print(std::cout, "system", thermo, packageDict,
            resolvedView::systemChoice(packageDict), {});

    // Run-block (integrity teeth): refuse to SOLVE on an UNVERIFIED estimate of a
    // REQUIRED property unless the package opts in with `acceptUnverified true;`.
    requireVerifiedOrThrow(thermo.auditFindings(),
        packageDict->lookupWordOrDefault("acceptUnverified", "false") == "true");

    //  THE CONVERGENCE CONTRACT, declared by the case and installed here --
    //  the one place that holds both the built package and system/solverDict.
    //  Absent block => the documented defaults, announced by the solver on
    //  first use.  An unknown key inside the block REFUSES by name (a
    //  declared control the solver does not implement is not a decoration).
    //  Contract: solver/Convergence.H.
    {
        bool convDefaulted = true;
        const auto conv = solver::readConvergenceControls(solverDict,
            "reactiveEquilibrium", solver::ConvergenceControls{},
            convDefaulted);
        thermo.setReactiveConvergence(conv, convDefaulted);
    }

    Flowsheet flowsheet;
    flowsheet.setStreamOverrides(overrides);
    flowsheet.setInit0Mode    (init0, init0Force);
    flowsheet.setLintMode     (lint);
    flowsheet.setManifestMode (manifest);
    flowsheet.setSolverDict   (solverDict);
    flowsheet.setReactionsDict(reactionsDict);
    flowsheet.setDatabase     (&db);          // per-unit thermo overrides
    // The AUTHORED v2 system is the base every per-unit thermo{} FRAGMENT
    // merges onto.
    flowsheet.setAuthoredV2(packageDict);

    // ---- Solution-directory (OpenFOAM-style per-iteration writer) ---------
    //  Installed ONLY when controlDict carried `solutionControl{ write true; }`.
    //  Absent => `solutionCtl == nullptr` => no hooks => byte-identical run.
    //  The writer is built HERE because the flattened component names come
    //  from the just-built thermo; it outlives solve() (stack-scoped).
    std::unique_ptr<SolutionWriter> solWriter;
    if (solutionCtl && solutionCtl->write)
    {
        std::vector<std::string> compNames;
        compNames.reserve(thermo.n());
        for (std::size_t i = 0; i < thermo.n(); ++i)
            compNames.push_back(thermo.comp(i).name());
        solWriter = std::make_unique<SolutionWriter>(
            fs::current_path().string(), *solutionCtl, std::move(compNames));

        const int interval = std::max(1, solutionCtl->writeInterval);
        SolutionControl ctl = *solutionCtl;   // capture by value for the closure
        // Recycle tolerance, for the instant header (read where the solver does).
        // recycleTol lives in solverDict (the numerical home) with the
        // flowsheetDict as fallback -- the same precedence the solver's own
        // recScalar uses, so the instant header always reports the tolerance
        // the recycle loop actually ran with.
        const scalar recTol =
            (solverDict && solverDict->found("recycleTol"))
            ? solverDict->lookupScalar("recycleTol")
            : flowsheetDict->lookupScalarOrDefault("recycleTol", 1.0e-5);

        flowsheet.setInstantCallback(
            [&solWriter, interval, recTol]
            (int it, const char* solver, scalar residual,
             scalar massResidual, scalar energyResidual, bool converged,
             const std::map<std::string, ProcessStream>& streams,
             const std::vector<std::string>& tears,
             const std::vector<FlatUnit>& units)
            {
                // Cadence: always write the seed and the final converged
                // instant; otherwise every `writeInterval`-th iteration.
                const bool isSeed   = (std::string(solver) == "seed");
                const bool onCadence = (it % interval == 0);
                if (!isSeed && !converged && !onCadence) return;
                SolutionInstantMeta m;
                m.iteration      = it;
                m.solver         = solver;
                m.tearResidual   = residual;
                m.massResidual   = massResidual;
                m.energyResidual = energyResidual;
                m.tolerance      = recTol;
                m.converged      = converged;
                solWriter->writeInstant(m, streams, tears, units);
            });

        if (ctl.startFrom == "latestTime")
            flowsheet.setRestartHook(
                [&solWriter, &thermo]
                (std::map<std::string, ProcessStream>& streams,
                 const std::vector<std::string>& tears) -> int
                {
                    return solWriter->restartFromLatest(streams, tears, thermo);
                });
    }

    restartTears::Session restart(g_restartCase, thermo.identity(), !init0 && !lint && !manifest);
    if (restart.record()) flowsheet.setTearRestart(restart.record());
    flowsheet.setTearSnapshotHook(restart.hook());
    int rc = flowsheet.solve(flowsheetDict, thermo, verbosity);
    restart.finish(rc == 0 && !flowsheet.tearRestartApplied());

    // Lint / --manifest: solve() returned at a validate-and-stop seam -- there
    // is no simulation result to assemble (and no T-x-y sweep to run).
    if (lint || manifest)
    {
        SimulationResult r;
        r.converged = (rc == 0);
        return r;
    }

    SimulationResult r;
    r.streams     = flowsheet.streams();
    r.boundaryAliases = flowsheet.boundaryAliases();
    r.boundaryAliasOf  = flowsheet.boundaryAliasOf();
    r.boundaryOutletLabelOf = flowsheet.boundaryOutletLabelOf();
    r.kpis        = flowsheet.unitKpis();  r.kpiUnits = flowsheet.unitKpiUnits();  r.headlinePointers = flowsheet.unitHeadlines();   // C736 S1a
    r.topology    = flowsheet.topology();  r.unitDicts = flowsheet.unitDicts();   // C52
    r.tearStreams = flowsheet.tearStreams();
    r.recycleLoops = flowsheet.recycleLoops();
    r.energyWires = flowsheet.energyWires();
    r.modelBoundaries = flowsheet.modelBoundaries();
    r.convergence = flowsheet.unitResiduals();
    // GLOBAL recycle-closure curves: the same physical, feed-normalised mass /
    // energy tear residuals the CLI plot reads from residuals.dat, surfaced as
    // two named convergence curves so the GUI's convergence plot draws the
    // global mass/energy closure alongside the per-unit inner residuals.  Empty
    // for a tear-free flowsheet (no recycle loop) -> the GUI silently drops
    // empty curves, so only recycle cases gain the two extra lines.
    if (!flowsheet.globalMassResiduals().empty())
        r.convergence["Mass balance (global)"] = flowsheet.globalMassResiduals();
    if (!flowsheet.globalEnergyResiduals().empty())
        r.convergence["Energy balance (global)"] = flowsheet.globalEnergyResiduals();
    r.profiles    = flowsheet.unitProfiles();  r.columnParts = flowsheet.unitParts();  r.closuresByConstruction = flowsheet.closuresInTopologyOrder();   // C174
    r.converged   = (rc == 0);
    if (flowsheet.tearRestartApplied())
    {
        r.restartApplied = true;
        r.restartRecord  = restartTears::recordPath(g_restartCase).filename().string();
        r.restartIterationsSkipped = flowsheet.tearRestartIterationsSkipped();
    }
    r.advisories  = AdvisoryLog::instance().entries();   // drain this pass's advisories
    r.divergences = ProblemDivergence::instance().entries();   // separate channel
    r.thermoResolution = ThermoResolutionLog::instance().entries();  // pair provenance

    // D-c (forum #67/#69, shared impl per #73-3): announced on EVERY
    // consumption, independent of verbosity.
    if (announceProvenanceConsumption(r.thermoResolution))
        r.advisories = AdvisoryLog::instance().entries();   // refresh
    //  The loaded component set's identity -- names, molar masses, thermo
    //  coverage.  ONE home (result/ComponentIdentity), shared with the other
    //  three binaries that emit a SimulationResult; it used to be this block,
    //  here and nowhere else, so a batch or dynamic run published an empty
    //  `components` array and no molar mass at all.
    stampComponentIdentity(r, thermo);

    // Utility consumption aggregation.  Walk every stream
    // and bucket its mass flow by its `category` tag; streams with
    // empty category are skipped (process streams).  The same logic
    // is also printed inside Flowsheet::solve --- here we lift it
    // into SimulationResult so the structured JSON output, the GUI
    // and any OuterDriver can consult it programmatically.
    for (const auto& [name, s] : r.streams)
    {
        if (s.category.empty()) continue;
        r.utilities[s.category] += F_mass(s, thermo);
    }

    // Binary T-x-y diagram: useful in the GUI for any 2-component
    // VLE system.  Reference P is the first stream's P (typically the
    // feed pressure).  Skip cheaply if not a 2-component package or
    // if the package has no vapor phase (e.g. an LL-only extraction
    // case --- bubble-T calls would dereference a null EoS).
    //
    // A bubble/dew envelope is ONLY physical when the two components form a
    // genuine VLE.  Three guards (QA finding T4) keep us from shipping a
    // garbage envelope the GUI would plot:
    //
    //   (1) BOTH components must be VOLATILE (carry a vapour-pressure model and
    //       not be flagged nonvolatile).  A nonvolatile solute --- sucrose, a
    //       salt, a polymer repeat unit --- has no bubble/dew point, so the
    //       envelope is undefined (e.g. solidDryer01_sugar: water + sucrose).
    //
    //   (2) The PHYSICS of the unit must be phase equilibrium.  Single-phase
    //       rotating equipment (turbine / compressor / pump) and pure-transport
    //       contexts have no VLE envelope in their model; a 2-gas package
    //       (turbine01_air: N2 + O2) would otherwise drive bubble-T to the
    //       solver bracket floor and emit mole fractions far outside [0,1].
    //
    //   (3) The computed envelope must be VALID --- every vapour mole fraction
    //       in [0,1] (a small slack for round-off).  A y outside that range is
    //       a diverged / clamped solve; we never ship out-of-range fractions.
    bool allVolatile = (thermo.n() == 2);
    for (std::size_t i = 0; i < thermo.n() && allVolatile; ++i)
    {
        const auto& c = thermo.comp(i);
        if (!c.hasVaporPressure() || c.isNonvolatile()) allVolatile = false;
    }

    // A txy envelope is part of the physics only for phase-equilibrium units;
    // it is meaningless for single-phase rotating equipment and pure transport.
    // We emit ONLY when EVERY unit in the flattened flowsheet is an
    // equilibrium-capable type (no turbine/compressor/pump in the path).
    static const std::set<std::string> kNonEquilibrium =
        { "turbine", "compressor", "pump",
          // pass-5: a hydraulics/solids case has no business drawing a
          // distillation diagram -- the txy sweep on pipe02 was pure noise.
          "pipe", "pneumaticConveyor", "cyclone", "bagFilter",
          "gasSolidSplitter", "declaredSeparator", "solidDryer", "sprayDryer",
          "electricLoad" };
    bool equilibriumPhysics = !r.topology.empty();
    for (const auto& u : r.topology)
        if (kNonEquilibrium.count(u.type)) equilibriumPhysics = false;

    if (allVolatile && equilibriumPhysics && !r.streams.empty()
        && !thermo.phasesOfType("vapor").empty())
    {
        try {
            // Announce the sweep BEFORE it runs: the bubble-T scan visits
            // temperatures far from the operating point, so any model-range
            // warnings it triggers (e.g. a Henry-pair Trange guard) must be
            // attributable to THIS diagnostic, not to the case's own state.
            if (verbosity >= 2)
                std::cout << "[txy] scanning bubble/dew T across composition"
                             " for the T-x-y diagram (an internal diagnostic"
                             " sweep -- any model-range warnings below come"
                             " from this scan, NOT your operating point).\n";

            BinaryTxy t = binaryTxy(thermo, r.streams.begin()->second.P, 31);

            // Guard (3): reject an envelope with any out-of-range vapour mole
            // fraction --- a sign the inner bubble-T solve diverged or hit the
            // bracket floor.  Better no plot than a mole fraction of 170.
            constexpr scalar slack = 1.0e-6;
            bool yValid = !t.yDew.empty();
            for (scalar y : t.yDew)
                if (y < -slack || y > 1.0 + slack) { yValid = false; break; }

            // Guard (4): THE SOLVER'S VERDICT, never a symptom (DEV.md 4c
            // C186 item 6).  This guard used to look for a T pinned at the
            // 200 K bracket floor at EVERY point, so a curve wrong at SOME
            // points was published (measured by the review: 20 of 29 bubble
            // points unconverged at 200 K, sum K x = 1.526, the true bubble T
            // 191.9 K).  binaryTxy now judges each composition on the
            // Newton's own final residual against kTxyAcceptResidual (the ONE
            // home, SaturationCurves.H): above it the point is dropped, inside
            // it but short of the Newton's 1e-8 it is drawn.  Both are COUNTED
            // aloud here (stderr + the caveat block), and a diagram left with
            // fewer than half of the compositions it set out to draw is
            // refused by name -- a stated default: an envelope that is mostly
            // gaps reads as a complete one.
            const std::size_t nDropped  = t.xUnconverged.size();
            const std::size_t nAccepted = t.xAcceptedUnconverged.size();
            const std::size_t nKept     = t.xBubble.size();
            std::ostringstream ps;
            ps.precision(6);
            ps << t.P / 1.0e5;
            bool enoughPoints = nKept > 0;
            if (nDropped > 0)
            {
                std::ostringstream xs;
                xs.precision(4);
                for (std::size_t k = 0; k < nDropped; ++k)
                    xs << (k ? ", " : "") << t.xUnconverged[k];
                enoughPoints = nKept > 0 && 2 * nKept >= static_cast<std::size_t>(t.nAttempted);
                const std::string msg =
                    "T-x-y diagram at P = " + ps.str() + " bar: the"
                    " bubble-T Newton did not converge at "
                    + std::to_string(nDropped) + " of "
                    + std::to_string(t.nAttempted) + " compositions (x_"
                    + t.comp1 + " = " + xs.str() + ") -- an unconverged solve"
                    " is not a point, so they are dropped; "
                    + (enoughPoints
                        ? std::to_string(nKept) + " points are drawn."
                        : "the " + std::to_string(nKept) + " that remain are"
                          " fewer than half, so the diagram is REFUSED.")
                    + "  (The bubble-T bracket is 200..700 K: a mixture that"
                      " boils outside it has no point here.)";
                std::cerr << "[txy] " << msg << "\n";
                AdvisoryLog::instance().add("solver", "warning",
                    "T-x-y diagram", msg);
            }
            if (nAccepted > 0 && enoughPoints)
            {
                std::ostringstream ws;
                ws.precision(2);
                ws << std::scientific << t.worstAcceptedResidual;
                std::ostringstream tol;
                tol.precision(0);
                tol << std::scientific << kTxyAcceptResidual;
                const std::string msg =
                    "T-x-y diagram at P = " + ps.str() + " bar: "
                    + std::to_string(nAccepted) + " of "
                    + std::to_string(t.nAttempted) + " points accepted at"
                    " |sum K x - 1| <= " + tol.str() + " although the bubble-T"
                    " Newton did not meet its 1e-8; worst |f| = " + ws.str()
                    + ".  At a typical slope that is well under 1e-3 K, so the"
                    " curve is drawn -- but the Newton's own test was not met"
                    " there, which is what a K with numerical noise above"
                    " 1e-8 looks like.";
                std::cerr << "[txy] " << msg << "\n";
                AdvisoryLog::instance().add("solver", "info",
                    "T-x-y diagram", msg);
            }
            if (nDropped == 0 && nKept == 0 && verbosity >= 2)
                std::cout << "[txy] T-x-y block omitted: no composition was"
                             " attempted.\n";
            if (enoughPoints && yValid) r.txy = std::move(t);
        } catch (const std::exception& e) {
            // Some thermo combinations (e.g. azeotropes near pure-component
            // bounds) can fail the inner Newton; the diagram is omitted.  The
            // reason is said (DEV.md 4c C131): a trivial K = 1 root on a
            // phi-phi package used to be published as a flat diagram, and an
            // omission nobody explains reads as "nothing to draw".
            if (verbosity >= 2)
                std::cout << "[txy] T-x-y block omitted: " << e.what() << "\n";
        }
    }
    return r;
}

// --------------------------------------------------------------------------
int main(int argc, char** argv)
try
{
    //  One run per process, or per WASM run_case (C378 slice 0).
    PropertySourceLog::instance().clear();
    printBanner("");

    //  Size distributions: tabular AND the continuous laws, explicit as
    //  every other model family here.
    SizeDistribution::registerBuiltins();
    CarriedKind::registerBuiltins();   // the carried-quantity kinds (C427 spike)
    VaporPressureModel::registerBuiltins();
    solver::FixedPointAccelerator::registerBuiltins();   // recycle accelerators beside Wegstein
    ActivityModel   ::registerBuiltins();
    electrolyte::AqueousActivity::registerBuiltins();   // aqueous per-ion gamma (Davies)
    electrolyte::AqueousVolumetricModel::registerBuiltins();   // the volumetric-model slot (rung 0/1)
    PureFluidModel    ::registerBuiltins();   liquidProperty::DensityMethod::registerBuiltins();   // pure-fluid models (IF97); the liquid-density methods (C378 pilot)
    EquationOfState ::registerBuiltins();
    TransportModel  ::registerBuiltins();
    SurfaceTensionModel::registerBuiltins();
    ThermalConductivityModel::registerBuiltins();
    DiffusivityModel      ::registerBuiltins();
    LiquidViscosityModel  ::registerBuiltins();
    LiquidConductivityModel ::registerBuiltins();
    LiquidDiffusivityModel::registerBuiltins();
    HeatCapacityModel ::registerBuiltins();
    Phase           ::registerBuiltins();
    HeatTransferCorrelation::registerBuiltins();
    BedWallHeatTransfer::registerBuiltins();   // a cooled pfr's bed-to-wall U (C69)
    CycloneModel    ::registerBuiltins();
    GibbsMethod     ::registerBuiltins();
    UnitOperation   ::registerBuiltins();
    ReactionRate    ::registerBuiltins();   // Arrhenius, LHHW, expression (before the case's own)
    registerUserTypes();          // case-local unit ops AND rate laws (empty by default)
    OuterDriver     ::registerBuiltins();
    PostProcessor   ::registerBuiltins();
    Report          ::registerBuiltins();

    // Flags: the USAGE text below is their one list (and lines here are cited).
    static const char* USAGE =
        "Usage: choupoSolve [options] [case-directory]\n"
        "\n"
        "  Steady-state solver.  With no case directory it solves the current\n"
        "  directory.\n"
        "\n"
        "  -init0, --init0   materialise 0/ from the authored inlets instead of\n"
        "                    solving; never overwrites without --force\n"
        "  --force           let -init0 regenerate existing estimates\n"
        "  -lint,  --lint    validate the case and stop, without solving\n"
        "  --manifest        print the canonical stream manifest (streamId TAB\n"
        "                    relative state path) and stop -- where each\n"
        "                    stream's 0//converged/ file lives, per the ONE\n"
        "                    ownership rule; works on an incomplete 0/\n"
        "  --layout-draft    solve, then write a DRAFT system/layoutDict from the\n"
        "                    sized items (flow order, one area per sector); never\n"
        "                    overwrites without --force (bin/choupo-layout --draft)\n"
        "  --restart-tears   opt-in, recycle cases: keep/reuse the exact converged tears\n"
        "                    (<case>/converged.restart); a stale record is named\n"
        "  --describe-units  print every unit type's declared acceptance as JSON\n"
        "  --version, -V     print the banner (which carries version and commit)\n"
        "  --help, -h        this text\n";

    if (handleStandardFlags(argc, argv, USAGE))
        return 0;

    bool init0Mode = false, init0Force = false, lintMode = false;
    bool manifestMode = false;
    bool layoutDraftMode = false, restartTearsMode = false;
    std::string caseDir = ".";
    for (int a = 1; a < argc; ++a)
    {
        const std::string arg = argv[a];
        if      (arg == "-init0" || arg == "--init0") init0Mode = true;
        else if (arg == "--force")                    init0Force = true;
        else if (arg == "-lint"  || arg == "--lint")  lintMode = true;
        else if (arg == "--manifest")                 manifestMode = true;
        else if (arg == "--layout-draft")             layoutDraftMode = true;
        else if (arg == "--restart-tears")            restartTearsMode = true;
        else if (arg == "--describe-units") { describeUnitsJson(std::cout); return 0; }  // C188 item 5
        //  A FLAG IS NOT A FILENAME.  The catch-all this replaces turned any
        //  unrecognised argument into a case directory, so `--lnt myCase`
        //  ran the SOLVE with the lint silently dropped, at exit 0.
        else if (!arg.empty() && arg[0] == '-') refuseUnknownOption(arg, USAGE);
        else caseDir = arg;
    }
    if (!fs::exists(caseDir))
        throw std::runtime_error("Case directory does not exist: " + caseDir);

    // Resolve the database BEFORE entering the case dir.
    const fs::path launchCwd = fs::current_path();
    fs::path dataRoot;
    if (const char* env = std::getenv("CHOUPO_HOME"))
        dataRoot = fs::path(env) / "data";
    else if (fs::exists(launchCwd / "data" / "standards" / "components"))
        dataRoot = launchCwd / "data";
    // Enter the case dir BEFORE constructing the Database.  A SEALED case
    // (constant/propertyManifest; legacy constant/propertyData/) is then
    // detected -- the record resolver walks up from HERE -- so the Database
    // skips the catalogue-root requirement and the engine consults ONLY the
    // case.  dataRoot stays absolute (from launchCwd).
    fs::current_path(caseDir);
    Database db(dataRoot.empty() ? "" : dataRoot.string());

    // Load the registries.  A SEALED case with the catalogue hidden has an
    // EMPTY dataRoot -- every directory-scan registry reads the case's OWN
    // MIRRORED constant/<sub>/ closure via the record resolver (assets/ for
    // materials/membranes/adsorbents, parameters/Henry/ for Henry, ...), so
    // they must ALL load unconditionally: loadFrom("") scans the case-local
    // dir alone (sealed), and the empty standards path is fs::exists-guarded.
        MaterialRegistry::loadFrom(dataRoot.string());
    MembraneRegistry::loadFrom(dataRoot.string());
    MembraneModuleRegistry::loadFrom(dataRoot.string());   // kind membraneModule (2026-09-15)
    EDStackRegistry::loadFrom(dataRoot.string());          // kind edStack (2026-09-16)
    AdsorbentRegistry::loadFrom(dataRoot.string());
    HenrysLawRegistry::loadFrom(dataRoot.string());
    SolutionRegistry::loadFrom(dataRoot.string());
    UtilityCatalogue::loadFrom(dataRoot.string());

    std::cout << "Case directory: " << fs::current_path().string() << "\n"
              << "Database root:  " << db.root() << "\n\n";

    // ---- Required dictionaries -----------------------------------------
    //  Cascade resolution (folder cascade): a sector / unit node may omit the
    //  thermoPhysPropDict or controlDict it inherits from a PARENT folder level ---
    //  walk UP the tree until the file is found (capped, to stay within the
    //  plant).  The flowsheetDict is NEVER inherited: it IS the node.
    auto resolveUp = [](const std::string& rel) -> std::string {
        fs::path p = fs::current_path();
        for (int up = 0; up < 6; ++up)
        {
            if (fs::exists(p / rel)) return (p / rel).string();
            if (!p.has_parent_path()) break;
            p = p.parent_path();
        }
        return rel;   // fall back to the local path (fromFile reports the error)
    };

    // DUAL-READER (sector-folder discipline, mirrors Flowsheet's child loader).
    // A case's flowsheetDict is in one of two places, tried in order:
    //   (1) <caseRoot>/flowsheetDict        -- the LEAN layout (the dict at the
    //       node root, no sparse system/ wrapper).  A branch of a sectored plant
    //       (e.g. .../ChemicalPlantTutorial/CONCENTRATION) is then itself a
    //       runnable case: open it directly and it solves with its own frozen
    //       inlets, writing its OWN instants in place.
    //   (2) <caseRoot>/system/flowsheetDict -- the original layout, KEPT for
    //       backwards-compat (every flat tutorial + the composite ROOTs).
    // The flowsheetDict is NEVER inherited from a parent (it IS the node), so
    // there is no resolveUp here -- only this local two-place lookup.
    //  A PANEL READS A TIME-INTEGRATED RUN (DEV.md 4c C371).  A steady solve
    //  has no time axis; silently ignoring a declared file is the unread-key
    //  defect, so it is refused by name.
    if (fs::exists("system/panelDict"))
    {
        std::cerr << "\nERROR: choupoSolve: system/panelDict is present, and a"
                     " panel reads a time-integrated run -- a steady solve has"
                     " no time axis to read it over.  Run the case with"
                     " `application choupoBatch;` if it is a batch run, or"
                     " remove the file.\n";
        return 2;
    }
    const std::string flowsheetPath =
        fs::exists("flowsheetDict") ? "flowsheetDict" : "system/flowsheetDict";
    auto flowsheetDict = Dictionary::fromFile(flowsheetPath);
    auto controlDict   = Dictionary::fromFile(resolveUp("system/controlDict"));  bindNodeToAncestorVariables(flowsheetDict, flowsheetPath);  // C66: MemberFolder.H

    // Verbosity is read HERE (before any thermo load) so the 0-silent contract
    // covers the LOAD phase too: the package/builder announcement chorus below
    // is gated at >= 2, same threshold as the flash's seed line.
    const int verbosity = static_cast<int>(controlDict->lookupScalarOrDefault("verbosity", 3));
    //  The mirror of the batch/ctrl solverDict lint (Vitor's 2026-08-02
    //  ruling: solver options ignored in silence must not exist): the
    //  transient time-solver keys belong to choupoBatch/choupoCtrl's
    //  controlDict grammar, and the steady binary never reads them -- so
    //  their presence here means every value in them did nothing.
    if (!init0Mode && !lintMode && !manifestMode)
        g_refusedLawsDir = reporting::lawsDirFor(fs::current_path(),
            controlDict->lookupWordOrDefault("reportsLayout", "reports")
                == "postProcessing", 0);
    //  Announced, never refused -- the unread-keys posture.
    for (const char* k : { "timeStepping", "timeSteppingControl" })
        if (verbosity >= 1 && controlDict->found(k))
            std::cerr << "[dict] controlDict `" << k << "` is present but"
                         " choupoSolve does not read it -- it is transient"
                         " (choupoBatch / choupoCtrl) time-solver grammar,"
                         " and every value in it had NO effect on this"
                         " steady run.\n";
    //  The manifest says it verifies its claimed records by sha256.  The
    //  importer did, and the offline gate does; the RUNTIME never did -- so
    //  an edited mirrored record ran and MOVED THE ANSWER while the manifest
    //  went on claiming the catalogue's provenance.  Announced, never
    //  refused: the case belongs to its author, and the stale claim is the
    //  defect, not the edit.
    records::verifySeal(verbosity);

    thermoAnnounceLevel() = verbosity;

    // Property-package architecture: a case SELECTS a propertyPackage (the builder
    // assembles the ThermoPackage from the new records, reads zero old salt files)
    // XOR carries a thermoPackage (the legacy reader).  Mirrors choupoProps.
    DictPtr packageDict;
    ChemistrySystem chem;                 // constant/chemistryDict selection
    const ChemistrySystem* chemPtr = nullptr;
    {
        // The case system lives in constant/thermoPhysPropDict (the *Dict
        // convention: flowsheetDict / solverDict / controlDict) -- one v2
        // record (recordType thermophysicalPropertySystem; schemaVersion 1)
        // the builder assembles natively by its equilibrium.formulation.  It
        // carries more than thermodynamics (transport, chemistry, solids); the
        // v1 propertyDict/thermoPackage grammars are refused (see below).
        std::string pkgPath = resolveUp("constant/thermoPhysPropDict");
        if (!fs::exists(pkgPath) && fs::exists(resolveUp("constant/propertyDict")))
            throw std::runtime_error(
                "this case carries a constant/propertyDict -- the case grammar is"
                " constant/thermoPhysPropDict (bin/curate/migrate_thermoPhysProp.py"
                " converts old cases).");
        if (fs::exists(pkgPath))
        {
            auto sel = Dictionary::fromFile(pkgPath);
            // ACTIVE-CHEMISTRY SELECTION (constant/chemistryDict): the same
            // context chain, nearest owner wins; optional.
            chem = resolveChemistryContext(
                fs::path(pkgPath).parent_path().string());
            if (chem.present) chemPtr = &chem;
            // A case-level thermoPhysPropDict may itself `inherit` a parent
            // context: a
            // projected local unit run (choupo-project) points at the plant
            // context this way, copying no property data.
            if (sel->found("inherits"))
            {
                std::set<std::string> visited;
                sel = resolvePropertyContext(
                    fs::path(pkgPath).parent_path().string(), visited);
            }
            if (sel->lookupWordOrDefault("recordType", "")
                    != "thermophysicalPropertySystem")
                throw std::runtime_error("constant/thermoPhysPropDict must"
                    " declare `recordType thermophysicalPropertySystem;`"
                    " -- the ONE case grammar.");
            // The AUTHORED v2 dict IS the package source -- build()'s ONE
            // dispatch assembles a claimed formulation natively and gives
            // every other shape a NAMED refusal.
            packageDict = sel;
            if (verbosity >= 2)
                std::cout << "Property package:  INLINE in the case"
                             "   (v2 grammar, NATIVE assembly)\n";
        }
    }

    // ---- CURATION-PHASE guard ------------------------------------------
    // A composite case (sectors via `children`) whose streams are not yet
    // wired (no `connections`) is still in the THERMO-PHYSICAL PROPERTY
    // CURATION phase -- there is nothing to simulate yet.  Say so clearly and
    // exit cleanly (a valid state, NOT an error), instead of throwing
    // "child inlet not cabled" from deep in the flattener.
    bool connsEmpty = !flowsheetDict->found("connections");
    if (!connsEmpty)
    {
        const auto& cv = flowsheetDict->entryValue("connections");
        connsEmpty = std::holds_alternative<DictPtr>(cv)
            ? std::get<DictPtr>(cv)->keys().empty()
            : flowsheetDict->lookupDictList("connections").empty();
    }
    if (flowsheetDict->found("sectors") && connsEmpty)
    {
        std::cout <<
          "\n================================================================\n"
          "  This case is in the THERMO-PHYSICAL PROPERTY CURATION phase.\n"
          "  Its sectors are defined, but their streams are NOT wired yet\n"
          "  (the flowsheet has no `connections`).  There is nothing to\n"
          "  simulate.  Curate the per-sector properties first (choupoProps);\n"
          "  add the `connections` to assemble the plant, then simulate.\n"
          "================================================================\n\n";
        //  A law that cannot be judged says so (C532): nothing was solved.
        reporting::writeLawsNotJudged(
            reporting::lawsDirFor(fs::current_path(),
                controlDict->lookupWordOrDefault("reportsLayout", "reports")
                    == "postProcessing", 0),
            "NOTHING_TO_SIMULATE",
            "curation phase: the sectors are not wired (no connections); no"
            " pass ran", verbosity);
        return 0;
    }

    // ---- Optional dictionaries -----------------------------------------
    DictPtr solverDict;
    if (fs::exists("system/solverDict"))
        solverDict = Dictionary::fromFile("system/solverDict");

    // reactions: the named-reaction library.  CASCADES UP the parent chain,
    // SYMMETRICALLY with constant/thermoPhysPropDict and the component overlays --
    // so a branch of a sectored plant run STANDALONE
    // (./choupoSolve .../ChemicalPlantTutorial/FERMENTATION) still finds a
    // reaction (e.g. sucroseToEthanol) declared at a HIGHER folder level.
    // Before this, only thermo/components walked up and reactions did not, so
    // the bare reference threw "reaction '<name>' not in constant/reactions".
    // The cascade is LOUD: we record WHERE the file came from (LOCAL vs a named
    // parent) and print it below -- never a silent find (no-silent-crutch).
    DictPtr     reactionsDict;
    std::string reactionsOrigin;          // "" = not present; else the path used
    {
        fs::path here = fs::current_path();
        fs::path found;
        fs::path p = here;
        for (int up = 0; up < 6; ++up)
        {
            if (fs::exists(p / "constant/reactions")) { found = p / "constant/reactions"; break; }
            if (!p.has_parent_path()) break;
            p = p.parent_path();
        }
        if (!found.empty())
        {
            reactionsDict = Dictionary::fromFile(found.string());
            // Describe the origin relative to the run dir: LOCAL when it sits at
            // this node, otherwise "inherited from <parent>/constant/reactions".
            const fs::path owner = found.parent_path().parent_path();  // dir holding constant/
            reactionsOrigin = (owner == here)
                ? "LOCAL (constant/reactions)"
                : ("inherited from " + owner.filename().string()
                   + "/constant/reactions");
        }
    }

    DictPtr outerDict;
    if (fs::exists("system/outerDict"))
        outerDict = Dictionary::fromFile("system/outerDict");
    if (restartTearsMode)   // a single direct pass only: an outerDict runs many
    { if (outerDict) std::cout << "[restart] --restart-tears is not used under an outerDict.\n"; else g_restartCase = fs::current_path(); }

    DictPtr postDict;
    if (fs::exists("system/postDict"))
        postDict = Dictionary::fromFile("system/postDict");

    //  THE CASE'S DECLARED VIEWS (C271): `references` and `views` in
    //  system/postDict, the very grammar choupoProps reads from its propsDict
    //  (views::Reader).  PARSED HERE, before the solve, so a typo in the
    //  grammar or a reference file that is missing costs no run; the unit and
    //  stream names exist only once the flowsheet is flattened, so they are
    //  held to the run when the views are resolved, after the post chain.  A
    //  case that declares none builds nothing and writes nothing.
    std::unique_ptr<views::Reader> viewReader;
    std::vector<views::calibration::Request> calibrationRequests;   // C541
    std::vector<views::ternary::Request> ternaryRequests;           // C542
    //  E42 (C585): a `sweep` driver draws its OWN table (`op sweep; table
    //  points;`, SweepDriver.cpp), so `views` and `references` are read there.
    const bool sweepReadsViews = outerDict && postDict
        && outerDict->lookupWordOrDefault("type", "") == "sweep"
        && !postDict->found("calibration") && !postDict->found("ternary");
    //  Q1 (proof2): an `optimization` driver ends on ONE representative pass
    //  (the replay at the optimum), so the views are drawn on THAT pass, once,
    //  announced (below, after the driver).  Any other outer driver refuses.
    const bool optimiserReadsViews = outerDict && postDict
        && outerDict->lookupWordOrDefault("type", "") == "optimization"
        && !postDict->found("calibration") && !postDict->found("ternary");
    if (postDict && !sweepReadsViews
        && (postDict->found("views") || postDict->found("references")
                     || postDict->found("calibration") || postDict->found("ternary")))
    {
        if (fs::exists("system/outerDict") && !optimiserReadsViews)
            throw std::runtime_error("system/postDict declares `views`, and the case"
                " runs under an outerDict: a view draws ONE solved pass, an outer"
                " driver makes many.  Declare the views in a case without an outerDict.");
        viewReader = std::make_unique<views::Reader>(postDict, std::vector<std::string>{},
                                                     "postDict", true);
        //  C541: the `calibration` request expands into ordinary views, parsed
        //  here with the rest (a missing dataset costs no run).
        if (postDict->found("calibration"))
        {
            calibrationRequests = views::calibration::parse(postDict);
            viewReader->addViews(views::calibration::expandedViews(calibrationRequests),
                                 "postDict calibration");
        }
        //  C542: the `ternary` request expands into ordinary views the same way.
        if (postDict->found("ternary"))
        {
            ternaryRequests = views::ternary::parse(postDict);
            //  its views are added by views::ternary::publish, after the run: only then is
            //  it known whether the package boils as two liquids (C627: binodal, tie lines)
        }
        views::clearStale();
    }

    //  THE PLANT LAYOUT (2026-10-17, DEV.md 4c C75).  Optional; absent, no
    //  line of any output changes.  Read here, checked after the sizing pass
    //  (the footprints ARE the sized items' own dimensions).  A DRAFT run
    //  refuses BEFORE solving when a layout exists and --force was not given:
    //  a student's layout is never overwritten by a tool's proposal.
    DictPtr layoutDict;
    if (fs::exists("system/layoutDict"))
        layoutDict = Dictionary::fromFile("system/layoutDict");
    if (layoutDraftMode && layoutDict && !init0Force)
        throw std::runtime_error(
            "--layout-draft: system/layoutDict already exists and is never"
            " overwritten without --force (which carries its separation"
            " tables, wind and hazard declarations into the new draft)");

    //  Check the layout against one finished pass (after its sizing), or --
    //  in draft mode -- write the draft first and then check THAT, so the
    //  run proves the proposal parses and holds.
    auto applyLayout = [&](SimulationResult& res) {
        if (layoutDraftMode)
        {
            //  Nothing sized, nothing to place: refused BEFORE a file is
            //  written, so a failed sizing pass never leaves an empty draft.
            if (res.sizings.empty())
                throw std::runtime_error(
                    "--layout-draft: this run sized nothing, and a layout places"
                    " SIZED items -- declare a sizing pass (`system/postDict`,"
                    " `sizing { units ( ... ); }`), or read the sizing table"
                    " above for the units that FAILED to size");
            const std::string txt =
                plantLayout::draft(res, init0Force ? layoutDict.get() : nullptr);
            std::ofstream f("system/layoutDict");
            f << txt;
            f.close();
            std::cout << "\n[layout] wrote a DRAFT system/layoutDict -- a"
                         " proposal the student must own: every position in it"
                         " is the tool's, and no size, distance, wind or zone"
                         " was invented\n";
            layoutDict = Dictionary::fromFile("system/layoutDict");
        }
        if (!layoutDict) return;
        res.layout = plantLayout::evaluate(*layoutDict, res, verbosity);
        //  THE LINE LIST (DEV.md 4c C207): one sized specification per routed pipe;
        //  absent `lineDesign {}`, nothing is computed and nothing is published.
        lineSheets::evaluate(*layoutDict, res, verbosity);
        //  THE NOZZLE SCHEDULES (DEV.md 4c C444): the ends of those lines on the
        //  items, with the flange class and the manways; absent `nozzleDesign {}`,
        //  nothing is computed and nothing is published.
        nozzleSchedule::evaluate(*layoutDict, res, verbosity);
        //  THE GMP INTERIOR (DEV.md 4c C97): `building {}`, checked against
        //  the plot plan just checked; absent, an empty record and no output.
        res.building = buildingLayout::evaluate(*layoutDict, res.layout, verbosity);
        dictAudit::report(dictAudit::auditTree(*layoutDict, "layoutDict"),
                          verbosity);
    };

    // controlDict `reports {... }` block: chemical-engineering
    // report objects (streamTable, massBalance, energyBalance,...) that
    // write CSV into the case's report directory after a converged solve.
    DictPtr reportsDict;
    if (controlDict->found("reports"))
        reportsDict = controlDict->subDict("reports");

    // Report-output layout.  DEFAULT `reports` => the original `reports/<kind>/`
    // tree (every existing case keeps it unchanged).  Opt-in
    // `reportsLayout postProcessing;` (the sector-folder pilot) => the
    // CHT-faithful `postProcessing/<n>/<kind>/` tree, where <n> is the solved
    // instant (the converged pseudo-time).  This keeps the derived reports OUT
    // of the way of the instant `streams` field files and gitignores cleanly.
    const std::string reportsLayout =
        controlDict->lookupWordOrDefault("reportsLayout", "reports");

    // controlDict `solutionControl {... }` block (OpenFOAM-style solution
    // directory).  ABSENT => the feature is OFF and the run is byte-identical
    // to before.  Present with `write true;` => durable per-recycle-iteration
    // stream snapshots in NUMBERED TIME DIRECTORIES at the case root (0/ 1/ ...
    // next to constant/ system/ and the sector folders), opt-in restart, purge
    // ring-buffer, + a per-unit byUnit/ projection.
    SolutionControl solutionCtl;            // defaults: write=false (OFF)
    bool haveSolutionCtl = false;
    if (controlDict->found("solutionControl"))
    {
        auto sc = controlDict->subDict("solutionControl");
        solutionCtl.write =
            (sc->lookupWordOrDefault("write", "false") == "true");
        solutionCtl.writeInterval =
            static_cast<int>(sc->lookupScalarOrDefault("writeInterval", 5));
        solutionCtl.purgeWrite =
            static_cast<int>(sc->lookupScalarOrDefault("purgeWrite", 3));
        solutionCtl.startFrom =
            sc->lookupWordOrDefault("startFrom", "startTime");
        solutionCtl.flushEach =
            (sc->lookupWordOrDefault("flushEach", "true") == "true");
        solutionCtl.byUnit =
            (sc->lookupWordOrDefault("byUnit", "true") == "true");
        haveSolutionCtl = solutionCtl.write;
        if (solutionCtl.write)
            std::cout << "solutionControl:   ON (write every "
                      << solutionCtl.writeInterval << " iter, purgeWrite "
                      << solutionCtl.purgeWrite << ", startFrom "
                      << solutionCtl.startFrom << ", byUnit "
                      << (solutionCtl.byUnit ? "true" : "false")
                      << ") -> instant dirs at the case root\n";
    }

    // (verbosity was read right after controlDict loaded, before the thermo
    //  package announcements -- see above.)
    const std::string application =
        controlDict->lookupWordOrDefault("application", "choupoSolve");
    const std::string description =
        controlDict->lookupWordOrDefault("description", "");
    //  The case's primary sources, for the result's `citation` block (the ONE
    //  reader, core/Citation.H; DEV.md 4c C171 B).  A malformed list refuses.
    citation::readCaseCitations(*controlDict);

    // Pull display-unit + precision preferences out of controlDict.
    DisplayUnits::instance().readFrom(controlDict);
    DisplayUnits::instance().readPrecision(controlDict);

    //  THE OUTER DRIVER IS BUILT BEFORE THE RUN HEADER, so that the header
    //  can say what the driver will DO with a postDict -- a fact only the
    //  driver knows (`OuterDriver::postDictPolicy`).  Construction reads the
    //  outerDict and nothing else; the simulator functor and the dicts are
    //  handed over in the outerDict branch below, exactly as before.
    std::unique_ptr<OuterDriver> driver;
    if (outerDict) driver = OuterDriver::New(outerDict);
    g_trialFailureBudgetActive = (outerDict != nullptr);

    std::cout << "Application:       " << application << "\n";
    if (!description.empty())
        std::cout << "Description:       " << description << "\n";
    const std::string summaryRunId = summary::newRunId();   // C736 S2a: stamped in the summary
    std::cout << "Run id:            " << summaryRunId << "\n";
    std::cout << "Verbosity:         " << verbosity << "\n";
    std::cout << "outerDict:         "
              << (outerDict ? "loaded — outer driver active" : "not present (single pass)")
              << "\npostDict:          ";
    //  A SENTENCE THAT IS TRUE FOR THE DRIVER ACTUALLY LOADED (2026-09-26).
    //  This line read `loaded -- post-processing active` for every case that
    //  carried the file, and under a `designSpec` the chain was never built:
    //  the case ran to exit 0 with no sizing, no cost and no `design/`, under
    //  a header saying the opposite -- the 2026-08-04 banner trap (a banner
    //  describing a model that is not running).  The single-pass path runs
    //  the chain once on its one result; every outer driver states its own
    //  policy, and a driver that does not run the chain SAYS so here rather
    //  than being described by a word it does not honour.
    if (!postDict)
        std::cout << "not present";
    else if (!driver)
        std::cout << "loaded — post-processing chain applied once, on the"
                     " single pass";
    else
        std::cout << "loaded — post-processing chain " << driver->postDictPolicy()
                  << " (`" << driver->type() << "` driver)";
    std::cout << "\nsolverDict:        "
              << (solverDict ? "loaded" : "not present (built-in defaults)")
              << "\nreactions library: "
              << (reactionsDict ? ("loaded — " + reactionsOrigin) : "not present")
              << "\n";

    // ---- Simulator functor reusable by outer driver --------------------
    //  HOW MANY PASSES the run made.  Counted HERE, at the one door every
    //  pass goes through, rather than added to `OuterDriver` -- the drivers
    //  would each have to maintain it, which is five homes for one number.
    //  The end-of-run caveat block quotes it so a reader of a swept run knows
    //  the block describes ONE pass out of N (see the outerDict branch).
    std::size_t nPasses = 0;
    std::shared_ptr<const ThermoPackage> postThermo;   // see `thermoForPost`
    std::map<const Dictionary*, std::shared_ptr<const ThermoPackage>>
        systemThermo;                                   // see `thermoForSystem`
    auto simulate = [&](const DictPtr& flowDictForRun,
                        const StreamOverrides& overrides) {
        ++nPasses;
        auto r = runSimulation(flowDictForRun, db, packageDict,
                               chemPtr, solverDict, reactionsDict, verbosity,
                               haveSolutionCtl ? &solutionCtl : nullptr,
                               false, false, overrides);
        // Size plant utilities for every duty HERE, so BOTH the direct path and
        // the outer-driver passes carry it.  The outer driver (DesignSpec /
        // recycle / sweep) emits the result JSON itself and previously skipped
        // allocation -> the GUI's utilities/duty-stubs were empty for any case
        // with an outerDict.  Cheap; only on a converged pass.
        if (r.converged) r.utilityAllocation = allocateUtilities(r, flowDictForRun);
        //  THE DECLARED PACKAGE, FOR A PASS THAT MUST PRICE A PHASE (C44).
        //  Built on the FIRST request and kept for the process -- the
        //  declaration does not change between an outer driver's passes --
        //  so a postDict that never asks (no storage, no inventory) builds
        //  nothing and prints nothing more than it did before.
        r.thermoForPost = [&postThermo, &packageDict, &db, chemPtr]()
            -> std::shared_ptr<const ThermoPackage>
        {
            if (!postThermo)
                postThermo = std::make_shared<const ThermoPackage>(
                    ThermoPackageBuilder::build(packageDict, db, chemPtr));
            return postThermo;
        };
        //  A DECLARED SYSTEM OTHER THAN THE CASE'S (C48): an exchanger
        //  design's utility side.  Built on request against the case's own
        //  database (so a sealed case resolves its records as it resolves its
        //  own), cached per declaration for the process; no chemistry -- a
        //  utility's fluid carries none.
        r.thermoForSystem = [&systemThermo, &db](const DictPtr& sys)
            -> std::shared_ptr<const ThermoPackage>
        {
            if (!sys) return nullptr;
            auto it = systemThermo.find(sys.get());
            if (it != systemThermo.end()) return it->second;
            auto pkg = std::make_shared<const ThermoPackage>(
                ThermoPackageBuilder::build(sys, db, nullptr));
            systemThermo[sys.get()] = pkg;
            return pkg;
        };
        return r;
    };

    //  A STEADY RUN WHOSE MASS OR ELEMENT BALANCE BREAKS THE BAND IS NOT
    //  CONVERGED (C498, review R-012).  The reports have just raised their red
    //  alarm (reporting::balanceAlarm records the law); a state that creates
    //  or loses matter or atoms is not a solution, whatever the unit solvers
    //  said, so the run says so, exits non-zero and writes no converged/.  The
    //  ENERGY closure stays an alarm: shipped cases pin an open one by name.
    //  Under an outerDict the reports run once, on the driver's representative
    //  pass, so this verdict is that pass's; the evaluations before it are not
    //  closure-checked for steady cases (OptimizationDriver::closureViolated
    //  says so once).
    auto conservationBroken = [&](SimulationResult& result) -> bool {
        const auto& laws = reporting::alarmedLaws();
        if (!result.converged) return false;
        if (!laws.count("MASS") && !laws.count("ELEMENT")) return false;
        result.converged = false;
        std::cerr << "\n  RUN NOT CONVERGED: the"
                  << (laws.count("MASS") ? " MASS" : "")
                  << (laws.count("ELEMENT") ? " ELEMENT" : "")
                  << " balance at the plant boundary breaks the conservation band"
                     " (alarm above); a state that creates or loses matter is not"
                     " a solution.\n";
        return true;
    };

    // ---- controlDict reports{} chain (reusable by both paths) ----------
    // Chemical-engineering report objects writing the per-domain tree +
    //.ods into reports/.  Runs on the direct pass AND on an outer
    // driver's representative pass (the replay at the optimum).
    //  The solved instant <n> of the postProcessing/<report>/<n>/ tree: the
    //  highest-numbered instant dir at the case root (the converged
    //  pseudo-time), or 0 when solutionControl wrote no instants.
    auto solvedInstant = [&]() -> int {
        int instant = 0;
        if (reportsLayout != "postProcessing") return instant;
        std::error_code ec;
        for (const auto& e : fs::directory_iterator(fs::current_path(), ec))
        {
            if (!e.is_directory()) continue;
            const std::string nm = e.path().filename().string();
            if (nm.empty() || !std::all_of(nm.begin(), nm.end(),
                    [](char c){ return std::isdigit(static_cast<unsigned char>(c)); }))
                continue;
            if (!fs::exists(e.path() / "streamFaces")) continue;
            try { instant = std::max(instant, std::stoi(nm)); }
            catch (const std::exception&) {}
        }
        return instant;
    };
    //  A LAW THAT CANNOT BE JUDGED SAYS SO, NEVER SILENTLY (C532 slice 2):
    //  every path of a steady run that does not reach the second-law ledger
    //  writes laws/summary.csv with the reason by name.
    auto lawsNotJudged = [&](const std::string& reason, const std::string& detail) {
        reporting::writeLawsNotJudged(
            reporting::lawsDirFor(fs::current_path(),
                reportsLayout == "postProcessing", solvedInstant()),
            reason, detail, verbosity);
    };

    //  C736 S0: THE ONE WRITER of the mass / elements / energy rows, called
    //  after the chain AND after conservationBroken (the decisions it copies
    //  are the ones the reports and the driver acted on).
    auto finishLaws = [&]() {
        reporting::writeLawVerdicts(
            reporting::lawsDirFor(fs::current_path(),
                reportsLayout == "postProcessing", solvedInstant()),
            "NO_REPORT", verbosity);
    };

    auto runReports = [&](SimulationResult& result) {
        reporting::clearLawDecisions();
        if (!result.converged)
        {
            lawsNotJudged("RUN_NOT_CONVERGED",
                "the pass did not converge: no report ran and no balance of it"
                " is a balance");
            return;
        }
        // THE THREE BALANCES ARE DEFAULT DIAGNOSTICS of every converged
        // steady run -- conservation is the curriculum, so none of them may
        // depend on each case discovering an opt-in block.  elementBalance
        // led (2026-07-19); massBalance and energyBalance joined 2026-08-02
        // (roadmap #7, corpus impact measured across the full suite first).
        // A declared block keeps full control (including `enabled false;` to
        // opt out).  Refusal posture differs by provenance, deliberately:
        // a DECLARED energyBalance keeps its hard ERROR on a missing
        // enthalpy datum (the author asked for a verdict and cannot have
        // one), while the DEFAULT instance reports UNAVAILABLE with the
        // named reasons -- absence of curated data is not an error of a
        // case that never claimed an energy closure, and a default
        // diagnostic must be honest without being accusatory (the
        // elementBalance precedent, exactly).
        std::set<std::string> declaredKinds;
        if (reportsDict)
            for (const auto& key : reportsDict->keys())
            {
                try {
                    declaredKinds.insert(reportsDict->subDict(key)
                        ->lookupWordOrDefault("type", key));
                } catch (const std::exception&) {}
            }
        ThermoPackage thermoForReports;
        thermoForReports = ThermoPackageBuilder::build(packageDict, db, chemPtr);
        const bool postProc = (reportsLayout == "postProcessing");
        const fs::path reportsDir =
            fs::current_path() / (postProc ? "postProcessing" : "reports");
        fs::create_directories(reportsDir);
        // The solved instant <n> for the postProcessing/<report>/<n>/ tree:
        // the highest-numbered instant dir at the case root (the converged
        // pseudo-time), or 0 when solutionControl wrote no instants.
        const int instant = solvedInstant();
        //  The laws' verdict of THIS pass: an older one is removed first, so
        //  what stands after the chain was written by it (C532 slice 2).
        const fs::path lawsDir =
            reporting::lawsDirFor(fs::current_path(), postProc, instant);
        { std::error_code ec; fs::remove(lawsDir / "summary.csv", ec); }
        reporting::clearLawDecisions();
        //  The last four members are the model-boundary auditor's own reach
        //  into the DECLARED thermo (Report.H): the record home, the authored
        //  system a per-unit `thermo {}` fragment merges onto, the active
        //  chemistry, and the declared closure controls.  Handed over as
        //  DICTS and a Database -- never as an assembled package -- so the
        //  audit builds its own world instead of borrowing the one it audits.
        ReportContext rctx{
            result, thermoForReports, flowsheetDict, reportsDir, verbosity,
            postProc, instant, &db, packageDict, chemPtr, solverDict
        };
        if (verbosity >= 2)
            std::cout << "\nReports (-> " << reportsDir.string() << "):\n";
        auto chain = reportsDict
            ? Report::buildChain(reportsDict)
            : std::vector<std::pair<std::unique_ptr<Report>, DictPtr>>{};
        if (!declaredKinds.count("massBalance"))
            chain.emplace_back(Report::New("massBalance"),
                Dictionary::fromString("", "<default massBalance>"));
        if (!declaredKinds.count("energyBalance"))
            chain.emplace_back(Report::New("energyBalance"),
                Dictionary::fromString("onMissingDatum unavailable;",
                                       "<default energyBalance>"));
        if (!declaredKinds.count("elementBalance"))
            chain.emplace_back(Report::New("elementBalance"),
                Dictionary::fromString("", "<default elementBalance>"));
        //  ONE FAILING REPORT MUST NOT SILENCE THE REST.  This loop had no
        //  guard, so the first report to throw killed every report after it
        //  AND the rest of the run -- and said nothing about the ones that
        //  never ran.  Asking for four reports and getting one, with an error
        //  naming only the second, reads as "the fourth produced nothing"
        //  rather than "the fourth was never reached".  Absence read as a
        //  result, one layer out.
        //
        //  A report is post-processing over an answer that is already
        //  computed and already written; its failure cannot invalidate the
        //  solution.  So each is caught, named, and the chain continues --
        //  and the count is stated at the end, because a reader who scrolled
        //  past one red line must still learn that something is missing.
        std::vector<std::string> reportFailures;
        for (auto& [rep, opts] : chain)
        {
            try { rep->run(opts, rctx); }
            catch (const std::exception& e)
            {
                reportFailures.push_back(rep->type());
                std::cerr << "  [report] " << rep->type() << " FAILED: "
                          << e.what() << "\n";
            }
        }
        if (!reportFailures.empty())
        {
            std::cerr << "  ^ " << reportFailures.size() << " report(s) failed"
                         " and produced NO artefact:";
            for (const auto& r : reportFailures) std::cerr << " " << r;
            std::cerr << "\n    The others ran; the solution is unaffected"
                         " (a report draws, it does not solve).\n";
            AdvisoryLog::instance().add("reporting", "warning", "report chain",
                std::to_string(reportFailures.size()) +
                " report(s) failed and produced no artefact");
        }
        if (!fs::exists(lawsDir / "summary.csv"))
        {
            const bool failed = std::find(reportFailures.begin(),
                reportFailures.end(), "energyBalance") != reportFailures.end();
            //  C736 S0: the reason belongs to the ENERGY row and to the two
            //  rows the energy report's ledger writes; a mass or element row
            //  that was judged stays (the verdicts writer copies it).
            const std::string why = failed
                ? "the energyBalance report failed before the second-law ledger"
                  " (its error is in the log)"
                : "the energyBalance report did not run (`enabled false;` in"
                  " controlDict reports); the ledger is written by it";
            for (const char* law : {"energy", "secondLaw", "exergy"})
            {
                if (reporting::lawDecisions().count(law)) continue;
                reporting::LawDecision d;
                d.law = law; d.binary = "choupoSolve"; d.verdict = "NOT_JUDGED";
                d.reason = "NO_ENERGY_BALANCE"; d.detail = why;
                reporting::recordLawDecision(d);
            }
        }
    };

    // ---- converged/ writer (stream-state architecture, 2026-07-06) ------
    //  Persist the converged steady state as one file per stream, canonical
    //  componentFlows grammar, under converged/SECTOR/.../stream.  This is the
    //  disk truth a topological drill-in materialises a child 0/ from
    //  (docs/architecture/stream-state-architecture.md).  Only on convergence.
    //  OWNERSHIP (arch doc 2.4, 2026-09-07): a stream lives FLAT at the LOWEST
    //  LEVEL of the case whose subtree contains EVERY ENDPOINT of it -- its own
    //  sector when both ends are inside one, `MAIN/` when it crosses two or
    //  when the domain boundary is one of its ends.  DO NOT RESTATE THE RULE
    //  BELOW: this comment is prose and the answer comes from the one home,
    //  `StreamOwnership::canonicalManifest`.
    auto sectorOwnedPaths = [](const SimulationResult& result)
        -> std::map<std::string, fs::path>
    {
        // THE one rule is StreamOwnership::canonicalManifest (forum #83) --
        // the same call the pre-solve reader makes, so the writer, the
        // validator and the reader can never disagree about which file
        // carries which stream.  Here we only project the result's names.
        std::set<std::string> names;
        for (const auto& [name, s] : result.streams)
        { (void) s; names.insert(name); }
        return StreamOwnership::canonicalManifest(
            result.topology, names, result.boundaryAliases);
    };

    auto writeConverged = [&](const SimulationResult& result) {
        if (!result.converged) return;
        ThermoPackage tp;
        tp = ThermoPackageBuilder::build(packageDict, db, chemPtr);
        const fs::path dir = fs::current_path() / "converged";
        fs::remove_all(dir);                 // stale state must never linger
        StreamStateIO::writeStateDir(result.streams, tp, dir, sectorOwnedPaths(result));

        //  THE DIVERGENCE TRAVELS WITH THE STATE, not only with the log.
        //  `converged/` is the disk truth a drill-in materialises a child `0/`
        //  from, and a child inheriting numbers without inheriting the
        //  statement of WHICH PROBLEM produced them inherits a falsehood.
        //  Written ALWAYS, empty list included: the file's absence would then
        //  mean "an older Choupo wrote this", never "nothing diverged".
        //  The 0/-completeness validator reads bodies, not names
        //  (`looksLikeStreamState`), so this record is invisible to it.
        {
            std::ofstream f(dir / "problemDivergence");
            f << "recordType problemDivergence;\n\n"
              << "//  The problem SOLVED, where it differed from the problem\n"
              << "//  POSED.  A substitution ran instead of what the case\n"
              << "//  declares (and was authorised to); a declaredApproximation\n"
              << "//  is what the case asked for, recorded because a stream\n"
              << "//  table cannot show it.  An empty list is a real answer.\n\n"
              << "divergences\n(\n";
            for (const auto& d : result.divergences)
                f << "    {\n"
                  << "        kind      " << d.kind      << ";\n"
                  << "        locus     \"" << d.locus     << "\";\n"
                  << "        requested \"" << d.requested << "\";\n"
                  << "        solved    \"" << d.solved    << "\";\n"
                  << "        reason    \"" << d.reason    << "\";\n"
                  << "    }\n";
            f << ");\n";
        }

        //  WHAT HAPPENS INSIDE THE EQUIPMENT, into the SAME state view, right
        //  after the streams.  A state directory is a RESTARTABLE SNAPSHOT:
        //  an OpenFOAM time directory holds one file per FIELD carrying its
        //  boundary conditions AND its internal field, and until 2026-09-06
        //  Choupo's held only the boundary half while the interiors sat in a
        //  separate top-level `internalStates/` view.  A state view carries
        //  its streams flat and, under `<view>/internalStates/`, ONE file per
        //  unit with one block per kind (2026-09-06, the one-file-per-unit
        //  amendment); `converged/` was removed and rebuilt whole three lines
        //  above, so nothing stale can survive beside these.  A failure is SAID and never fatal -- the
        //  answer is already computed.  A `T_K` profile (van Heerden, Merkel)
        //  is an analysis over a swept parameter, not equipment state; the
        //  writer skips and announces it.
        //  WHICH KINDS EACH TYPE READS, asked of the CLASS and handed to
        //  the writer as data.  `applications/` is where the two sides may
        //  meet: `io` must not include `unitOperations` (the reverse edge
        //  exists and a cycle would close), and the writer must not keep a
        //  table of its own -- the header sentence it prints in every file
        //  depends on the answer, so a stale copy would be a wrong
        //  instruction in every interior the run writes.
        std::map<std::string, std::vector<std::string>> readsByType;
        for (const auto& u : result.topology)
            if (!readsByType.count(u.type))
                readsByType[u.type] = UnitOperation::interiorKindsRead(u.type);

        try {
            InternalStateIO::write(dir.string(), result, verbosity,
                                   readsByType);
        } catch (const std::exception& e) {
            std::cerr << "\nWARNING: the unit interiors were not written into"
                         " converged/:\n  " << e.what() << "\n";
        }

        if (verbosity >= 2)
            std::cout << "[state] wrote converged/ -- (sector-owned, componentFlows)"
                      << "  + problemDivergence (" << result.divergences.size()
                      << ")\n";
    };

    //  THE EQUIPMENT SPECIFICATION SHEETS.  One dictionary per physical item
    //  under `design/<SECTOR>/<unit>/<tag>`, written whenever a sizing pass
    //  produced anything -- the same posture as `converged/`: removed and
    //  rewritten whole, never edited, never read back.
    //
    //  It rides here rather than inside `SizingPass` because the pass is a
    //  PostProcessor and a PostProcessor's contract is to augment the result;
    //  the sheet is a projection of the finished result, and it needs the
    //  costs, which a LATER pass adds.
    auto writeDesignSheets = [&](const SimulationResult& result) {
        if (!result.converged) return;
        try {
            //  Built HERE, from the same declaration `writeConverged` builds
            //  from, because the port mass flows are `F_massTotal` and that
            //  needs the package's molar masses AND its solid indices.
            ThermoPackage tp;
            tp = ThermoPackageBuilder::build(packageDict, db, chemPtr);
            DesignSheetWriter::write(fs::current_path().string(), result,
                                     tp, verbosity);
            //  THE LINE SHEETS (C207), after `write()` rebuilt `design/` whole.
            DesignSheetWriter::writeLineSheets(fs::current_path().string(), result,
                                               verbosity);
            //  THE EQUIPMENT LIST, beside the sheets it recounts: it needs
            //  the costs a later pass adds, so it is written here too.
            EquipmentListWriter::write(fs::current_path().string(), result,
                                       verbosity);
            ReliefScenarioWriter::write(fs::current_path().string(), result,
                                        verbosity);
        } catch (const std::exception& e) {
            //  A sheet that cannot be written must SAY so and must not kill
            //  the run: the answer is already computed and the reports are
            //  already on screen.  The same posture the report chain took
            //  when one failing member used to kill every report after it.
            std::cerr << "\nWARNING: the equipment specification sheets were"
                         " not written:\n  " << e.what() << "\n";
        }
    };

    // ---- 0/ COMPLETENESS validator (arch doc rule 8.2, no heuristics) ------
    //  When the case ran from a `0/` state directory, the graph's stream IDs
    //  must correspond EXACTLY to the state files: N declared streams == N files.
    //  A MISSING file (a graph stream with no state) or an ORPHAN file (a state
    //  with no graph stream) is FATAL -- the completeness contract.  Skipped for
    //  the legacy streams{} path (no 0/).
    auto validate0 = [&](const SimulationResult& result) -> bool {
        if (!fs::exists("0") || !fs::is_directory("0")) return true;
        auto owned = sectorOwnedPaths(result);              // stream -> 0/ path
        std::set<std::string> expected, actual;
        for (const auto& [nm, p] : owned) expected.insert(p.generic_string());
        for (const auto& e : fs::recursive_directory_iterator("0"))
        {
            if (!e.is_regular_file() || e.path().filename() == "manifest.dat") continue;
            std::ifstream probe(e.path());
            std::string body((std::istreambuf_iterator<char>(probe)), {});
            if (!StreamStateIO::looksLikeStreamState(body)) continue;  // not a state file
            actual.insert(fs::relative(e.path(), "0").generic_string());
        }
        std::vector<std::string> missing, orphan;
        for (const auto& x : expected) if (!actual.count(x)) missing.push_back(x);
        for (const auto& x : actual)   if (!expected.count(x)) orphan.push_back(x);
        if (missing.empty() && orphan.empty())
        {
            if (verbosity >= 2)
                std::cout << "[state] 0/ complete: " << expected.size()
                          << " graph stream IDs == " << actual.size() << " state files\n";
            return true;
        }
        std::cerr << "\nERROR: 0/ COMPLETENESS violated (graph stream IDs != 0/ state files):\n";
        for (const auto& m : missing) std::cerr << "  MISSING  0/" << m << "  (graph stream, no state file)\n";
        for (const auto& o : orphan)  std::cerr << "  ORPHAN   0/" << o << "  (state file, no graph stream)\n";
        return false;
    };

    int finalRc = 0;

    // ---- choupo-init0: materialise 0/ and leave.  No solve, no reports, no
    //      converged/ writer, no result JSON -- this is a PREPARATION step.
    if (init0Mode)
    {
        auto r = runSimulation(flowsheetDict, db, packageDict,
                               chemPtr, solverDict, reactionsDict, verbosity,
                               nullptr, true, init0Force);
        return r.converged ? 0 : 1;
    }

    // ---- --manifest: publish where every stream's state file lives and
    //      leave.  Read-only, and deliberately BEFORE the 0/ completeness
    //      check, because the tools that ask (choupo-drill materialising a
    //      child 0/) ask precisely when the tree is not yet complete.
    if (manifestMode)
    {
        auto r = runSimulation(flowsheetDict, db, packageDict,
                               chemPtr, solverDict, reactionsDict, verbosity,
                               nullptr, false, false, StreamOverrides{},
                               /*lint=*/false, /*manifest=*/true);
        return r.converged ? 0 : 1;
    }

    // ---- choupo-lint: validate the case and leave.  Same discipline as
    //      init0 -- no solve, no reports, no converged/ writer, no JSON --
    //      but strictly READ-ONLY: nothing on disk is touched.
    if (lintMode)
    {
        auto r = runSimulation(flowsheetDict, db, packageDict,
                               chemPtr, solverDict, reactionsDict, verbosity,
                               nullptr, false, false, StreamOverrides{},
                               /*lint=*/true);
        return r.converged ? 0 : 1;
    }

    if (outerDict)
    {
        // Layer 2: outer driver controls the simulator.  (The old
        // streams{}-steering guard is gone with the legacy reader: a dict
        // carrying `streams {}` now REFUSES inside the Flowsheet itself.)
        //
        // outerDriver + builder propertyPackage works with NO extra wiring:
        // runSimulation() rebuilds the package from packageDict on EVERY
        // evaluation (ThermoPackageBuilder::build above), so each pass is a
        // pure function of its inputs.  No concrete driver mutates the
        // thermo dict -- Sweep/GridSweep/DesignSpec/Optimization clone and
        // mutate the flowsheetDict only.  Fitting drivers that vary property
        // PARAMETERS between passes are a separate feature (they will
        // deepCopy the manifest and rebuild per evaluation, same semantics).
        //  `driver` was constructed above the run header (see there).
        //  C561 slice a: THE OPTIMISER'S FINITE-DIFFERENCE GRADIENT IS THE
        //  RECYCLE TEAR'S NOISE unless the tear is tight (process05: relative
        //  gradient error 2.4e-2 at the shipped recycleTol 1e-5, 1.2e-4 at
        //  1e-10, same wall time).  Inside an optimisation run every pass
        //  uses `optimisationRecycleTol` (solverDict; default 1e-10) when
        //  that is tighter than the case's own value, and the run SAYS so.
        //  A sweep or a plain solve is untouched.
        if (driver->type() == "optimization")
        {
            const scalar caseTol =
                (solverDict && solverDict->found("recycleTol"))
                ? solverDict->lookupScalar("recycleTol")
                : flowsheetDict->lookupScalarOrDefault("recycleTol", 1.0e-5);
            const scalar optTol =
                (solverDict && solverDict->found("optimisationRecycleTol"))
                ? solverDict->lookupScalar("optimisationRecycleTol") : 1.0e-10;
            if (optTol < caseTol)
            {
                if (!solverDict)
                    solverDict = Dictionary::fromString("recycleTol 1e-10;",
                                                        "<optimisation>");
                if (solverDict->found("recycleTol"))
                    solverDict->setScalarAtPath("recycleTol", optTol);
                else
                    solverDict->insert("recycleTol", optTol, Dimensions{});
                std::cout << "optimisation: recycle tear tolerance " << optTol
                          << " (case " << caseTol << ") so the finite-difference"
                             " gradient is not the tear's noise; applies only"
                             " where the flowsheet has a recycle"
                             " (`optimisationRecycleTol` in system/solverDict"
                             " sets it)\n";
            }
        }
        EvaluationPool::setHost("choupoSolve", haveSolutionCtl);   // C587 A.3
        driver->setSimulator     (simulate);
        driver->setFlowsheetDict (flowsheetDict);
        driver->setPostDict      (postDict);   // may be null; drivers that don't need it ignore
        finalRc = driver->run();

        // Layer 3b: reports{} on the driver's representative pass (the
        // replay at the optimum).  The driver already emitted the JSON
        // result; here we add the per-domain report tree +.ods.  Drivers
        // without a single representative pass (sweep, fit) skip this.
        bool haveRepresentative = false;
        std::vector<Advisory>          outerAdvisories;
        std::vector<Divergence>        outerDivergences;  SimulationResult representative;  // C66: kept for the result block (OuterDriver.H)
        if (driver->hasFinalResult())
        {
            SimulationResult& r = representative;  r = driver->finalResult();
            if (viewReader && optimiserReadsViews)
            {
                std::cout << "[views] drawn once, on the optimiser's final"
                             " (optimal) pass -- not on each evaluation\n";
                auto runPubs = views::publicationsOfRun(r);
                r.postProcessingBlock = viewReader->evaluate(runPubs, verbosity);
            }
            applyLayout(r);
            if (r.layout.present() && driver->emitsRepresentativeJson())
                std::cout << "[layout] checked on the representative pass; the"
                             " `" << driver->type() << "` driver emitted that"
                             " pass's result block before the check, so the"
                             " layout block is NOT in it\n";
            runReports(r);
            if (conservationBroken(r)) finalRc = 1;
            finishLaws();
            if (!validate0(r)) finalRc = 1;
            writeConverged(r);
            writeDesignSheets(r);
            //  Refresh after the reports/sizing, exactly as the direct path
            //  does: a rating warning raised by a post-processing pass is
            //  raised AFTER the pass that produced the result drained the log.
            outerAdvisories  = AdvisoryLog::instance().entries();
            outerDivergences = ProblemDivergence::instance().entries();
            haveRepresentative = true;
        }
        else if (reportsDict && !reportsDict->keys().empty())
        {
            //  A DECLARED REPORT THAT DOES NOT RUN MUST SAY SO.  Skipping the
            //  chain here is deliberate -- a sweep has no single representative
            //  pass -- but the case ASKED for these reports, and until
            //  2026-09-04 it was told nothing at all.
            //
            //  That silence is not cosmetic.  The flagship sugar plant declares
            //  `massBalance {}`, is driven by a SweepDriver, and therefore
            //  never printed a closure -- while its spray dryer was creating
            //  2948 kg/h of water out of nothing (a 113 % plant closure).  The
            //  ONE instrument that catches a violation of conservation was
            //  switched off, silently, on exactly the case that needed it, and
            //  a student met it on the live site before any of us did.
            //
            //  Announced, not repaired: whether a sweep SHOULD report on its
            //  final point is a design decision, and inventing a
            //  "representative pass" here would answer it by accident.
            std::string named;
            for (const auto& k : reportsDict->keys())
                named += (named.empty() ? "" : ", ") + k;
            const std::string msg =
                "this case declares reports { " + named + " } and an outer"
                " driver that has no single representative pass, so NONE of"
                " them ran.  Nothing here has been verified by those reports"
                " -- a declared balance that does not run is not a balance.";
            AdvisoryLog::instance().add("reporting", "warning",
                                        "outer driver", msg);
            std::cout << "\n  [reports] " << msg << "\n";
        }

        if (!haveRepresentative)
        {
            //  No single pass stands for the run, so no law is judged on it;
            //  the driver's own table carries each point's convergence flag.
            lawsNotJudged("NO_REPRESENTATIVE_PASS",
                "the `" + driver->type() + "` outer driver made many passes and"
                " none represents the run: no report ran (run one point as a"
                " plain case to judge its laws)");
            //  No representative pass: the sinks are cleared at the top of
            //  every pass, so what they hold now is the LAST pass the driver
            //  made.  That is what gets reported, and the header below says
            //  so -- see WHICH PASS, immediately after this block.
            outerAdvisories  = AdvisoryLog::instance().entries();
            outerDivergences = ProblemDivergence::instance().entries();
        }

        //  THE END-OF-RUN CAVEAT BLOCK RUNS UNDER AN OUTER DRIVER TOO
        //  (2026-09-07).  Until today the only `printAdvisorySummary` call
        //  site in this file sat inside the `else` below, so every case that
        //  ships an outerDict printed neither the divergence banner nor the
        //  caveat block.  `core/AdvisorySummary.H` states the contract in its
        //  own words -- "silence from this block must mean 'the engine raised
        //  nothing', never 'the block did not run'" -- and under an outerDict
        //  the block did not run.  gibbs04_wgs_temperature_sweep carried four
        //  advisories saying its returned vapour pressures were not vapour
        //  pressures, and said nothing on screen.  Its sibling defect, a
        //  declared `reports {}` that silently did not run, was fixed on
        //  2026-09-04 in the branch just above; its two neighbours were left.
        //
        //  WHICH PASS.  An outer driver runs the simulator many times, and
        //  this block reports exactly ONE of those passes, named:
        //
        //    * a driver with a representative pass (optimisation, designSpec)
        //      reports THAT pass -- it is the answer the run is about;
        //    * a driver without one (sweep, grid, Pareto) reports its LAST
        //      pass, because the advisory sink is cleared per pass by design
        //      and that is the pass it holds.
        //
        //  It is NOT the union across passes.  Two reasons, both already
        //  written down here: `AdvisorySummary.H` (THE PATH IS NOT THE
        //  ANSWER, 2026-08-24) rejects enumerating advisories from states the
        //  run visited and left, because ninety-nine near-identical sentences
        //  are read by nobody -- a sweep's other design points are that class
        //  at the outer level; and the same header states it is "a PARTITION,
        //  NOT A DEDUPLICATION", while a union across passes could only be
        //  read after deduplicating four identical sentences per point.  Each
        //  pass's own advisories already ride in that pass's own result JSON,
        //  where a reader who wants the whole sweep can read the whole sweep.
        //  RESERVED for Vitor (task #77): whether a sweep should also write
        //  `converged/` and `problemDivergence` at all.
        if (verbosity >= 1)
        {
            //  Passes a forked evaluation pool ran in its children (C587):
            //  counted by the pool, not by `simulate` in this process.
            const std::size_t allPasses = nPasses + EvaluationPool::remotePasses();
            std::cout << "\n  [caveats] this run made " << allPasses
                      << " simulator pass" << (allPasses == 1 ? "" : "es")
                      << " under the `" << driver->type() << "` outer driver."
                         "  What follows describes "
                      << (haveRepresentative
                            ? "the REPRESENTATIVE pass (the replay at the"
                              " driver's answer)"
                            : "the LAST pass only")
                      << "; every other pass's advisories ride in that pass's"
                         " own result block.\n";
            printProblemDivergence(outerDivergences);
            printAdvisorySummary(outerAdvisories);
        }
        //  C736 S2a: the optimiser's summary of the FINAL pass goes ONLY to the file;
        //  the JSON carries a pointer to it (design 2.1, per driver).
        if (haveRepresentative)
        {
            summary::SteadyInput si{ representative, postDict, description, summaryRunId };
            si.driver = "optimiser";
            si.refuseUnpublished = representative.converged;
            representative.advisories = outerAdvisories;
            const std::string js = summary::buildSteady(si);
            summary::writeFile(fs::current_path().string(), js);
            representative.summaryBlock = "{ \"runId\": \"" + summaryRunId + "\", \"driver\": \"optimiser\", "
                "\"file\": \"reports/summary/summary.json\" }";
        }
        if (haveRepresentative && !driver->emitsRepresentativeJson()) { representative.advisories = outerAdvisories; representative.divergences = outerDivergences; emitResultJson(std::cout, representative); }  // C66: the result block written AFTER the reports and the caveats, as on the direct path (OuterDriver.H, emitsRepresentativeJson)
        //  THE POSTDICT IS AUDITED UNDER AN OUTER DRIVER TOO (2026-09-26).
        //  The audit below the direct path was the ONLY site, so a postDict
        //  under any outer driver was never audited: a dead key in a sizing
        //  block of a swept or design-spec'd case read as an active setting.
        //  The audit is over KEYS, not over a result, so it does not depend
        //  on which pass ran the chain -- the reads accumulate on this one
        //  DictPtr across every pass the driver made (the same reason the
        //  direct path audits once, after the chain, and not inside
        //  `buildChain`).  Under a driver that does NOT run the chain
        //  (gridSweep) every key is unread and the audit says so, which is
        //  the true statement about that run.
        if (postDict)
            dictAudit::report(dictAudit::auditTree(*postDict, "postDict"),
                              verbosity);
    }
    else
    {
        // Direct: one simulator pass
        auto result = simulate(flowsheetDict, StreamOverrides{});
        finalRc = result.converged ? 0 : 1;

        // Layer 3: optional post-processing on the result.
        //  THE LAYOUT IS CHECKED BEFORE THE ECONOMICS (2026-10-17, DEV.md 4c
        //  C82): it needs the sized items, and the economics may price its
        //  plot area as land.  So the layout runs where the chain reaches
        //  `economics`, or after the chain when there is none -- once either
        //  way.  A case with no layoutDict is untouched (`applyLayout`
        //  returns at once), and the sizing it reads is complete by then.
        bool layoutApplied = false;
        bool postChainFailed = false;
        if (postDict)
        {
            auto chain = PostProcessor::buildChain(postDict);
            for (auto& pp : chain)
            {
                //  `cleanUtilities` reads the building the layout checked,
                //  so the layout runs before it as well (DEV.md 4c C195).
                if (!layoutApplied && (pp->type() == "economics"
                                       || pp->type() == "cleanUtilities"))
                {
                    applyLayout(result);
                    layoutApplied = true;
                }
                //  The count a pass returns used to be DISCARDED here (C208):
                //  a missing REQUIRED PRICE ended at exit 0 with no appraisal (a refused
                //  SIZER does not fail the run: see PostProcessor.H).
                //  Exit 2 is the refusal code this binary already uses; the
                //  chain still runs on, so every table the case asked for
                //  is printed before the run is declared failed.
                if (PostProcessor::failsRunOn(*pp, pp->run(result)))
                    postChainFailed = true;
            }
        }
        if (!layoutApplied) applyLayout(result);

        //  THE POST-PROCESSING BLOCKS GET THE SAME AUDIT the units get.
        //  `dictAudit` was wired at exactly one site -- each unit's
        //  `operation {}` -- and postDict was outside it, which is where the
        //  defect that prompted this was found: a `costing {}` declaring
        //  `targetYearCEPCI 800;` priced the plant at the DEFAULT index of
        //  820 and said nothing.  2.5 % of the capital cost, silent, on a
        //  number the author believed they had set.  postDict is a pure
        //  PARAMETER file -- every key in it belongs to the pass named above
        //  it -- so the scope argument that keeps this pass off the case file
        //  at large does not apply here.
        //
        //  Audited AFTER the chain has run (the passes read at construction
        //  AND at run) and ONCE for the whole tree: the outer drivers rebuild
        //  their chain per evaluation from this same DictPtr, so the reads
        //  accumulate on these objects and one audit at the end sees them all
        //  -- where auditing inside buildChain would repeat itself per sweep
        //  point.
        dictAudit::setRefusedItems(result.sizingRefusals);
        if (postDict)
            dictAudit::report(dictAudit::auditTree(*postDict, "postDict"),
                              verbosity);

        //  THE DECLARED VIEWS are resolved against what the run published
        //  (units and streams), after the post chain so that anything it wrote
        //  is on disk, and carried on the result as its `postProcessing` block.
        if (viewReader)
        {
            auto runPubs = views::publicationsOfRun(result);
            views::calibration::publish(calibrationRequests, result, runPubs, verbosity);
            views::ternary::publish(ternaryRequests, result, runPubs, verbosity, viewReader.get());
            result.postProcessingBlock = viewReader->evaluate(runPubs, verbosity);
        }

        //  THE UNITS' HEADLINES (C736 S1a): each unit's pointers resolved against
        //  what the run published.  A pointer to something unpublished is refused
        //  by name on a converged pass; a failed pass keeps it as "not published".
        {
            const auto headPubs = views::publicationsOfRun(result);
            result.headlines = views::resolveHeadlines(result, headPubs, result.converged);
            if (verbosity >= 1 && !result.headlines.empty())
            {
                std::cout << "\n[headline] the numbers that matter, by unit (pointer -> published value)\n";
                for (const auto& h : result.headlines)
                {
                    std::cout << "  " << h.unit << ": " << h.label << " = ";
                    if (h.published)
                        std::cout << h.value << (h.publishedUnit.empty() ? "" : " " + h.publishedUnit)
                                  << "   <- " << h.source << " " << h.key << "\n";
                    else
                        std::cout << "not published (" << h.reason << ")\n";
                }
            }
        }

        //  solverDict AND outerDict GET THE SAME AUDIT, and the corpus was
        //  MEASURED before the wiring shipped -- the method the DictAudit
        //  header prescribes for itself.  Across the 47 cases that carry
        //  either file it found TEN keys, every one of them the same benign
        //  class: five recycle cases declaring `recycleWegsteinQmin/Qmax`
        //  beside `recycleSolver Newton;`, so the Wegstein branch is never
        //  entered and the bounds never read.  Dead configuration that reads
        //  as an active setting -- exactly what this pass is for.  Those five
        //  cases were commented out in the same commit, so a shipped tutorial
        //  does not print a warning on every run: noise teaches the reader to
        //  skip the warnings, which is the failure this pass exists to
        //  prevent.
        if (solverDict)
            dictAudit::report(dictAudit::auditTree(*solverDict, "solverDict"),
                              verbosity);
        if (outerDict)
            dictAudit::report(dictAudit::auditTree(*outerDict, "outerDict"),
                              verbosity);
        //  The property dictionary's VARIANTS get the same audit (C398): a
        //  variant no unit selected is announced as never read, and so is a
        //  key inside a selected variant that nothing consulted.
        if (packageDict)
            if (const DictPtr vb = propertyVariants::variantsBlock(packageDict))
                dictAudit::report(dictAudit::auditTree(*vb,
                    "constant/thermoPhysPropDict variants"), verbosity);
        flowsheetVariants::auditSectorVariants(verbosity);   // and each sector's


        // Layer 3b: controlDict `reports {... }` chain.
        runReports(result);
        if (conservationBroken(result)) finalRc = 1;
        finishLaws();
        if (!validate0(result)) finalRc = 1;
        writeConverged(result);
        writeDesignSheets(result);
        if (postChainFailed && finalRc == 0) finalRc = 2;

        // (utility allocation now done inside `simulate` -- carried on every
        // pass, direct + outer -- so the GUI always has it.)

        // Refresh advisories: the post-processing (sizing) may have added
        // rating warnings AFTER the simulate() pass drained the log.  Re-draining
        // captures the flowsheet advisories + any from the post chain.
        result.advisories = AdvisoryLog::instance().entries();
        result.divergences = ProblemDivergence::instance().entries();

        //  THE END-OF-RUN CAVEAT BLOCK.  Printed BEFORE the JSON so a reader
        //  who stops at the human-readable output still meets it, and after
        //  the reports so it is the last thing on screen.  It reprints what
        //  the log already holds -- no second source of truth.
        if (verbosity >= 1)
        {
            //  The divergence block comes FIRST: a reader must learn which
            //  problem was solved before reading how well it was solved.
            printProblemDivergence(result.divergences);
            printAdvisorySummary(result.advisories);
        }

        // Structured-result emitter: any downstream consumer (the
        // browser GUI; a shell script with `awk`; a Python notebook)
        // can extract the result block from stdout between the two
        // marker lines without re-parsing the iteration log.
        //  C736 S2a: THE CASE SUMMARY, built last from what the run made.
        {
            summary::SteadyInput si{ result, postDict, description, summaryRunId };
            si.refuseUnpublished = result.converged;
            std::string summaryLog;
            si.logOut = &summaryLog;
            result.summaryBlock = summary::buildSteady(si);
            summary::writeFile(fs::current_path().string(), result.summaryBlock);
            if (verbosity >= 1) std::cout << "\n" << summaryLog;
        }
        emitResultJson(std::cout, result);
    }

    return finalRc;
}
catch (const std::exception& e)
{
    //  Flush the narration BEFORE the error line: the buffered cout tail is
    //  exactly the glass-box evidence leading up to a refusal, and losing it
    //  on the one path where the reader needs it most turned out to be the
    //  default behaviour (found 2026-08-09 debugging the SLE flash -- the
    //  run's own [sle] lines died in the buffer while the ERROR printed).
    std::cout.flush();
    std::cerr << "\nERROR: " << e.what() << "\n";
    //  A refused run judges no law, and says so (never silent): the
    //  refusal's first line is the detail.
    if (!g_refusedLawsDir.empty())
    {
        std::string first = e.what();
        first = first.substr(0, first.find('\n'));
        reporting::writeLawsNotJudged(g_refusedLawsDir, "RUN_REFUSED", first);
    }
    return 2;
}
