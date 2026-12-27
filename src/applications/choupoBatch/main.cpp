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
    choupoBatch

Description
    Recipe-driven batch simulator.  Time loop:

        for t in [startTime, endTime] step deltaT:
            for each unit: unit->step(t, dt)
            if (t in writeInterval grid): emit trajectory snapshot baseline: ONE batch unit, no recipe events, no transfers.
    The case dict layout:

        case/
        ├── system/
        │   ├── controlDict      verbosity + (startTime, endTime, deltaT, writeInterval)
        │   └── flowsheetDict    list of batch units with initial state and operation
        └── constant/
            ├── thermoPhysPropDict  the thermophysical system (v2)
            └── reactions        named-reaction library

    Output: trajectory.csv in the case directory.

    Usage:  choupoBatch [case_dir]
\*---------------------------------------------------------------------------*/

#include "core/Advisory.H"
#include "thermo/PropertyDomainError.H"
#include "core/PropertySourceLog.H"
#include "unitOperations/PropertySourceDeclarations.H"
#include "core/AdvisorySummary.H"
#include "core/DivergenceSummary.H"
#include "core/distribution/SizeDistribution.H"
#include "core/Banner.H"
#include "core/Citation.H"
#include "core/Dictionary.H"
#include "core/DisplayUnits.H"
#include "materials/MaterialRegistry.H"
#include "thermo/membrane/MembraneRegistry.H"
#include "thermo/electrochem/EDStackRegistry.H"
#include "thermo/ElementComposition.H"
#include "thermo/henrysLaw/HenrysLawRegistry.H"
#include "thermo/solution/SolutionRegistry.H"
#include "thermo/utility/UtilityCatalogue.H"
#include "thermo/Database.H"
#include "thermo/SealCheck.H"
#include "thermo/ResolvedView.H"
#include "thermo/ThermoAnnounce.H"
#include "thermo/ThermoPackage.H"
#include "thermo/PropertyContext.H"
#include "thermo/ThermoPackageBuilder.H"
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
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "thermo/reaction/ReactionRate.H"
#include "unitOperations/batch/BatchUnitOperation.H"
#include "io/InternalStateIO.H"
#include "io/SolutionWriter.H"
#include "solver/ODE/AdaptiveTimeStep.H"
#include "solver/ODE/EventLocation.H"            // a recipe `when` located inside the step (C1009 E2)
#include "solver/ParallelFor.H"
#include "core/DeferredNotes.H"
#include "solver/SparseLU.H"
#include "result/ComponentIdentity.H"
#include "result/ResultEmitter.H"
#include "postProcessing/panel/PanelPass.H"
#include "postProcessing/views/BatchPublications.H"   // the views a batch run publishes (C477)
#include "postProcessing/views/Views.H"
#include "thermo/liquidProperty/DensityMethod.H"   // the liquid-density methods (C378 pilot)
#include <variant>
#include <algorithm>
#include <cmath>
#include <limits>
#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <sstream>      // std::ostringstream (libc++/WASM needs it explicit)
#include <map>
#include <memory>
#include <stdexcept>
#include <set>
#include "reporting/LawVerdicts.H"
#include "reporting/SecondLawLedger.H"
#include <string>

using namespace Choupo;
namespace fs = std::filesystem;

// Seed each batch vessel's initial holdup from the case's 0/ state -- the
// SINGLE source of truth, in the layout the steady path uses (task #186,
// 2026-09-30): ONE file per vessel at 0/internalStates/<unit>, carrying a
// `holdup {}` block.  A closed batch vessel has no continuous inlet, so its
// holdup is ALL of its authored state.  The block is the vessel's initial
// state VERBATIM (T, P, V, totalMoles, molarComposition, and any key the
// unit's own initial{} reads -- a concentrate tank, an initial loading), or
// the inventory as the engine writes it (`holdupMolar`), re-expressed by the
// ONE reader (InternalStateIO::readHoldups) and inserted as the initial{}
// dict the unit's initialise() already reads.  A unit whose state is NOT a
// 0-D holdup (fixedBedAdsorber: its operation.initial + 0/<name>.profile)
// reads no holdup record, and one declared for it is refused.  The retired
// 0/internalState is refused by name first -- there is no dual reader.
static void seedBatchUnitsFrom0(const std::vector<DictPtr>& unitList,
                                int                          verbosity)
{
    InternalStateIO::refuseRetiredDynamicShape("0", "choupoBatch");
    //  THE BATCH PATH REFUSES A CARRIED QUANTITY (C427 second slice): no batch
    //  vessel models a size distribution, a material's mass or a polymer's
    //  moments, and a recipe transfer would drop it silently -- so one in the
    //  state tree is refused by name, as choupoSolve and the time-integrated
    //  driver refuse it at the unit that does not model it.
    refuseCarriedInStateTree("0", "choupoBatch");

    std::map<std::string, InternalStateIO::HoldupUnit> decl;
    for (const auto& uDict : unitList)
    {
        const std::string uname = uDict->lookupWord("name");
        if (uDict->found("initial"))
            throw std::runtime_error("choupoBatch: unit '" + uname + "' carries an "
                "inline initial{} block -- the initial holdup lives in 0/"
                + InternalStateIO::fileOf(uname, "") + " (a `holdup {}` block,"
                " the single source of truth); move it there and delete it"
                " from flowsheetDict.");
        const std::string utype = uDict->lookupWord("type");
        decl[uname] = { utype, BatchUnitOperation::readsHoldupRecord(utype) };
    }

    const auto holdups =
        InternalStateIO::readHoldups("0", decl, "choupoBatch", verbosity);

    for (const auto& uDict : unitList)
    {
        const std::string uname = uDict->lookupWord("name");
        auto it = holdups.find(uname);
        if (it != holdups.end())
        {
            uDict->insert("initial", it->second);
            continue;
        }
        if (decl.at(uname).readsHoldup)
            throw std::runtime_error("choupoBatch: no 0/"
                + InternalStateIO::fileOf(uname, "") + " -- vessel '" + uname
                + "' starts from a holdup, and it is declared there (a"
                  " `holdup {}` block: T, P, V and the inventory).");
    }
}

namespace {

//  THE IGNITION DELAY FROM THE DENSE OUTPUT (C477, Theory Guide
//  sec:ignition-delay-dense).  tau = the time of the steepest rise of T,
//  max dT/dt, over EVERY accepted integrator step: the step ends and, where
//  the integrator has a dense output, kSubSamples points inside each step.
//  The slope is taken between consecutive samples and tau is the midpoint of
//  the steepest interval, so it does not depend on the write grid.
struct IgnitionTracker
{
    static constexpr int kSubSamples = 8;
    bool   started = false, hasDense = false;
    scalar tLast = 0.0, TLast = 0.0, T0 = 0.0;
    scalar bestSlope = 0.0, tBest = 0.0;
    std::size_t samples = 0;
    void feed(scalar t, scalar T)
    {
        if (!started) { started = true; T0 = T; }
        else if (t > tLast)
        {
            const scalar slope = (T - TLast) / (t - tLast);
            if (slope > bestSlope) { bestSlope = slope; tBest = 0.5 * (t + tLast); }
        }
        tLast = t; TLast = T; ++samples;
    }
    scalar rise() const { return TLast - T0; }
    //  published only when the dense output fed it and T rose by more than 200 K
    bool publishes() const { return started && hasDense && rise() > 200.0 && bestSlope > 0.0; }
};

} // namespace

int main(int argc, char** argv)
try
{
    //  One run per process, or per WASM run_case (C378 slice 0).
    PropertySourceLog::instance().clear();
    printBanner("  batch");

    // Registries shared with choupoSolve.
    //  Size distributions: tabular AND the continuous laws, explicit as
    //  every other model family here.
    SizeDistribution::registerBuiltins();
    CarriedKind::registerBuiltins();   // the carried-quantity kinds (C427 spike)
    VaporPressureModel::registerBuiltins();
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
    ReactionRate    ::registerBuiltins();   // Arrhenius, LHHW, expression
    BatchUnitOperation::registerBuiltins();

    static const char* USAGE =
        "Usage: choupoBatch [options] [case-directory]\n"
        "\n"
        "  Batch / time-dependent solver, driven by the `recipe` block of the\n"
        "  case's flowsheetDict.  With no case directory it runs the current\n"
        "  directory.\n"
        "\n"
        "  --version, -V     print the banner (which carries version and commit)\n"
        "  --describe-units  print every vessel type's declared acceptance as JSON\n"
        "  --help, -h        this text\n";

    if (handleStandardFlags(argc, argv, USAGE))
        return 0;
    if (argc > 1 && std::string(argv[1]) == "--describe-units")   // C188 item 5
    {
        std::vector<std::pair<std::string, UnitAcceptance>> units;
        for (const auto& t : BatchUnitOperation::availableTypes())
            units.emplace_back(t, BatchUnitOperation::New(t)->acceptance());
        describeAcceptancesJson(std::cout, units);
        return 0;
    }
    if (argc > 1 && argv[1][0] == '-')
        refuseUnknownOption(argv[1], USAGE);

    const std::string caseDir = (argc > 1) ? argv[1] : ".";
    if (!fs::exists(caseDir))
        throw std::runtime_error("Case directory does not exist: " + caseDir);

    // Resolve the database BEFORE entering the case dir.
    const fs::path launchCwd = fs::current_path();
    fs::path dataRoot;
    if (const char* env = std::getenv("CHOUPO_HOME"))
        dataRoot = fs::path(env) / "data";
    else if (fs::exists(launchCwd / "data" / "standards" / "components"))
        dataRoot = launchCwd / "data";
    Database db(dataRoot.empty() ? "" : dataRoot.string());

    fs::current_path(caseDir);

    //  Registry loads run UNGUARDED and AFTER entering the case, the shape
    //  choupoSolve always had: each loadFrom is existence-guarded on the
    //  standards side and scans the case-local constant/ tier by walking up
    //  from the CWD -- so a SEALED case run with the catalogue hidden still
    //  reads its own mirrored records.  Until 2026-08-22 this block was
    //  guarded by !dataRoot.empty() and ran BEFORE the chdir: hidden-mode
    //  skipped every registry entirely, one decision in four homes with two
    //  answers (found when no sealed case with utility golden rows survived
    //  a re-seal).
    MaterialRegistry::loadFrom(dataRoot.string());
    //  The membrane asset records: needed since `batchDiafilter` gave this
    //  binary a membrane to host.  A registry a unit reads must be loaded by
    //  every binary that can construct that unit -- otherwise the unit is
    //  registered, the case is valid, and the run dies on an empty catalogue.
    MembraneRegistry::loadFrom(dataRoot.string());
    //  The `kind edStack` records: needed since `batchElectrodialysis` gave
    //  this binary a stack to host.  Same rule as the line above -- a
    //  registry a unit reads must be loaded by every binary that can
    //  construct that unit, or the unit is registered, the case is valid,
    //  and the run dies on an empty catalogue.
    EDStackRegistry::loadFrom(dataRoot.string());
    HenrysLawRegistry::loadFrom(dataRoot.string());
    SolutionRegistry::loadFrom(dataRoot.string());
    UtilityCatalogue::loadFrom(dataRoot.string());
    std::cout << "Case directory: " << fs::current_path().string() << "\n"
              << "Database root:  " << db.root() << "\n\n";

    // ---- Required dictionaries ----------------------------------------
    auto controlDict   = Dictionary::fromFile("system/controlDict");
    auto flowsheetDict = Dictionary::fromFile("system/flowsheetDict");
    // The case system lives in constant/thermoPhysPropDict.
    if (!fs::exists("constant/thermoPhysPropDict")
        && fs::exists("constant/propertyDict"))
        throw std::runtime_error(
            "this case carries a constant/propertyDict -- the case grammar is"
                " constant/thermoPhysPropDict (bin/curate/migrate_thermoPhysProp.py"
                " converts old cases).");
    const std::string pkgFile = "constant/thermoPhysPropDict";
    auto thermoDict    = Dictionary::fromFile(pkgFile);

    // ---- Optional dictionaries ----------------------------------------
    DictPtr reactionsDict;
    if (fs::exists("constant/reactions"))
        reactionsDict = Dictionary::fromFile("constant/reactions");

    DisplayUnits::instance().readFrom(controlDict);
    DisplayUnits::instance().readPrecision(controlDict);

    const int verbosity = static_cast<int>(controlDict->lookupScalarOrDefault("verbosity", 3));
    //  A whole FILE nobody reads is the unread-key defect one level up
    //  (scoping: docs/design/solverdict-consolidation-scope.md): only the
    //  steady flowsheet reads system/solverDict, so its presence in a batch
    //  case means every value in it did nothing.  Announced, never refused
    //  -- the unread-keys posture (DEV.md 4b, decided 2026-07-31).
    if (verbosity >= 1 && fs::exists("system/solverDict"))
        std::cerr << "[dict] system/solverDict is present but choupoBatch"
                     " does not read it -- every value in it had NO effect"
                     " on this run.  Batch numerics live in each unit's"
                     " `solver {}` block (integrator, rtol) and in"
                     " controlDict `timeStepping` /"
                     " `timeSteppingControl {}`.\n";
    //  The manifest says it verifies its claimed records by sha256.  The
    //  importer did, and the offline gate does; the RUNTIME never did -- so
    //  an edited mirrored record ran and MOVED THE ANSWER while the manifest
    //  went on claiming the catalogue's provenance.  Announced, never
    //  refused: the case belongs to its author, and the stale claim is the
    //  defect, not the edit.
    records::verifySeal(verbosity);

    thermoAnnounceLevel() = verbosity;   // gate the load-phase thermo chorus too
    const std::string application =
        controlDict->lookupWordOrDefault("application", "choupoBatch");
    const std::string description =
        controlDict->lookupWordOrDefault("description", "");
    //  The case's primary sources, for the result's `citation` block (the ONE
    //  reader, core/Citation.H; DEV.md 4c C171 B).  A malformed list refuses.
    citation::readCaseCitations(*controlDict);

    //  THE CASE'S DECLARED VIEWS (C477), read as choupoSolve reads them: the
    //  `references` and `views` of system/postDict through views::Reader,
    //  PARSED HERE so that a typo costs no run, resolved after the run against
    //  what the vessels published (BatchPublications.H).  A case that declares
    //  none builds nothing, keeps nothing and writes nothing.
    std::unique_ptr<views::Reader> viewReader;
    {
        DictPtr postDictV;
        if (fs::exists("system/postDict"))
            postDictV = Dictionary::fromFile("system/postDict");
        if (postDictV && (postDictV->found("views") || postDictV->found("references")))
        {
            viewReader = std::make_unique<views::Reader>(
                postDictV, std::vector<std::string>{}, "postDict", true);
            views::clearStale();
        }
    }

    // Time settings
    const scalar startTime     = controlDict->lookupScalarOrDefault("startTime",     0.0);
    const scalar endTime       = controlDict->lookupScalar("endTime");
    const scalar deltaT        = controlDict->lookupScalar("deltaT");
    //  THE WRITE GRID (C477).  `uniform` (the default, byte-identical to every
    //  earlier run): a point every writeInterval.  `log`: points spaced evenly in
    //  log t from `writeStart` [s], `writePerDecade` (default 10) per decade, the
    //  last at endTime -- an ignition runs over microseconds to milliseconds and a
    //  uniform grid either misses the ramp or writes thousands of idle rows.  The
    //  states between steps come from the dense output (free stepping), so the
    //  grid costs nothing but its rows.  Refused by name where it cannot hold.
    const std::string writeSpacing =
        controlDict->lookupWordOrDefault("writeSpacing", "uniform");
    if (writeSpacing != "uniform" && writeSpacing != "log")
        throw std::runtime_error("choupoBatch: writeSpacing '" + writeSpacing
            + "' is not known; it is `uniform` (a point every writeInterval, the"
              " default) or `log` (with writeStart and writePerDecade)");
    const bool logWrite = (writeSpacing == "log");
    if (!logWrite && (controlDict->found("writeStart") || controlDict->found("writePerDecade")))
        throw std::runtime_error("choupoBatch: writeStart / writePerDecade belong to"
            " `writeSpacing log;` and are read by nothing on a uniform grid");
    std::vector<scalar> logGrid;
    scalar logSpacing0 = 0.0;
    if (logWrite)
    {
        if (controlDict->found("writeInterval"))
            throw std::runtime_error("choupoBatch: `writeSpacing log;` sets the write"
                " grid; `writeInterval` is the uniform grid's and must be removed");
        if (!controlDict->found("writeStart"))
            throw std::runtime_error("choupoBatch: `writeSpacing log;` needs `writeStart`"
                " [s], the first write point after startTime (> startTime, < endTime)");
        const scalar wStart = controlDict->lookupScalar("writeStart");
        const scalar perDec = controlDict->lookupScalarOrDefault("writePerDecade", 10.0);
        if (!(wStart > startTime) || !(wStart < endTime))
            throw std::runtime_error("choupoBatch: writeStart (" + std::to_string(wStart)
                + " s) must lie between startTime and endTime");
        if (!(wStart > 0.0))
            throw std::runtime_error("choupoBatch: writeStart must be > 0 on a log grid");
        if (!(perDec >= 1.0) || perDec != std::floor(perDec))
            throw std::runtime_error("choupoBatch: writePerDecade must be a positive"
                " integer, got " + std::to_string(perDec));
        if (controlDict->lookupWordOrDefault("timeStepping", "fixed") != "adaptive")
            throw std::runtime_error("choupoBatch: `writeSpacing log;` needs `timeStepping"
                " adaptive;` (the fixed-step loop writes on multiples of deltaT)");
        for (int k = 0;; ++k)
        {
            const scalar g = wStart * std::pow(10.0, static_cast<scalar>(k) / perDec);
            if (g >= endTime * (1.0 - 1.0e-9)) break;
            logGrid.push_back(g);
        }
        logGrid.push_back(endTime);
        logSpacing0 = wStart * (std::pow(10.0, 1.0 / perDec) - 1.0);
    }
    const scalar writeInterval = logWrite ? logSpacing0
        : controlDict->lookupScalarOrDefault("writeInterval", deltaT);
    //  The next write point after w: one home for every advance of the grid.
    const auto advanceWrite = [&](scalar w) -> scalar
    {
        if (!logWrite) return w + writeInterval;
        const auto it = std::upper_bound(logGrid.begin(), logGrid.end(),
                                         w * (1.0 + 1.0e-9) + 1.0e-300);
        return it == logGrid.end() ? endTime + writeInterval : *it;
    };

    // ---- timeStepping: OPT-IN adaptive (error-controlled) stepping ----
    //  ABSENT or `fixed` => today's fixed-RK4 deltaT loop, BYTE-IDENTICAL.
    //  `adaptive` => the stiff Rosenbrock23 integrator sub-steps each
    //  write/event interval with the step set by LOCAL ERROR (rtol/atol),
    //  starting LOW (deltaT0) and growing/shrinking automatically.  The
    //  trajectory + instant dirs still land on the CLEAN writeInterval grid.
    const std::string timeStepping =
        controlDict->lookupWordOrDefault("timeStepping", "fixed");
    const bool adaptive = (timeStepping == "adaptive");
    solver::AdaptiveSettings adaptSet;
    bool deltaTmaxDeclared = false;
    bool atolDeclared      = false;
    //  The per-interval runaway guard (C178): one reader, which also refuses
    //  it on a fixed-step run.
    adaptSet.maxSteps = solver::readMaxSteps(controlDict, adaptive);
    if (adaptive)
    {
        // Keys may sit in a `timeSteppingControl {}` sub-dict OR flat in
        // controlDict (the flat form keeps the simple cases terse).
        DictPtr ts = controlDict->found("timeSteppingControl")
            ? controlDict->subDict("timeSteppingControl") : controlDict;
        adaptSet.rtol      = ts->lookupScalarOrDefault("rtol",      1.0e-6);
        atolDeclared       = ts->found("atol");
        adaptSet.atol      = ts->lookupScalarOrDefault("atol",      1.0e-9);
        adaptSet.deltaT0   = ts->lookupScalarOrDefault("deltaT0",   deltaT);
        //  deltaTmax: declared => a hard cap on the step.  Absent => the
        //  step is capped at writeInterval ONLY where a vessel needs the write
        //  grid as its step boundary (settled below, `freeStep`); a run of
        //  batchReactors steps freely and writes by dense output (C471).
        deltaTmaxDeclared = ts->found("deltaTmax");
        adaptSet.deltaTmax = ts->lookupScalarOrDefault("deltaTmax",
                                  logWrite ? endTime - startTime : writeInterval);
        adaptSet.maxGrowth = ts->lookupScalarOrDefault("maxGrowth", 4.0);
        adaptSet.verbosity = verbosity;
    }

    std::cout << "Application:       " << application << "\n";
    if (!description.empty())
        std::cout << "Description:       " << description << "\n";
    std::cout << "Verbosity:         " << verbosity      << "\n"
              << "startTime:         " << startTime      << " s\n"
              << "endTime:           " << endTime        << " s\n"
              << "deltaT:            " << deltaT         << " s\n"
              << "writeInterval:     " << writeInterval  << " s\n"
              << "timeStepping:      " << timeStepping
              << (adaptive ? "  (Rosenbrock23, error-controlled)" : "  (fixed RK4)")
              << "\n"
              << (logWrite ? "writeSpacing:      log -- " + std::to_string(logGrid.size())
                             + " points from " + std::to_string(logGrid.front())
                             + " s to endTime (writeInterval above is its first spacing)\n"
                           : std::string());
    if (adaptive)
        std::cout << "  rtol=" << adaptSet.rtol << "  atol=" << adaptSet.atol
                  << "  deltaT0=" << adaptSet.deltaT0 << " s"
                  << "  deltaTmax="
                  << adaptSet.deltaTmax << " s"
                  << (deltaTmaxDeclared ? " (declared)" : " (default)")
                  << "  maxGrowth=" << adaptSet.maxGrowth
                  << (adaptSet.maxSteps > 0
                        ? "  maxSteps=" + std::to_string(adaptSet.maxSteps)
                          + " per interval (declared)"
                        : std::string())
                  << "\n";
    std::cout << "reactions library: "
              << (reactionsDict ? "loaded" : "not present")
              << "\n\n";

    // ---- solutionControl: OpenFOAM-style REAL-TIME time directories -----
    //  ON BY DEFAULT (task #186): every writeInterval drops a `<t>/` with the
    //  layout of `0/` (each vessel's holdup under internalStates/);
    //  `solutionControl { write false; }` turns it off.  trajectory.csv is
    //  ALWAYS written.  One home for the reading, shared with the dynamic
    //  driver.
    const SolutionControl solutionCtl =
        SolutionWriter::timeDirectoryControl(*controlDict, "choupoBatch", true);

    //  ---- the cadence of the <t>/ directories (DEV.md 4c C471) ------------
    //  trajectory.csv keeps EVERY write point (writeInterval: it is the probe,
    //  one cheap row each).  A `<t>/` directory is a whole restartable state
    //  (one file per unit, every species), and a 253-species mechanism run on
    //  a 2500-point grid wrote 2500 of them.  So the directories have their own
    //  cadence: every dirEvery-th write point.  Declared as
    //  `solutionControl { interval T; }` (a whole multiple of writeInterval,
    //  refused otherwise); absent => every write point while the run has at
    //  most kMaxDefaultDirs of them, and otherwise the coarsest whole
    //  multiple of writeInterval that keeps the count at kMaxDefaultDirs or
    //  below (this default applies to EVERY choupoBatch run: 20 shipped cases
    //  write fewer directories than before).  The last instant (endTime, or
    //  the stop of `repeat untilCSS`) is always written, and a restart from any
    //  `<t>/` is unchanged -- on a free-stepped run, within the interpolation
    //  error of the state it was taken from.
    constexpr std::size_t kMaxDefaultDirs = 100;
    std::size_t dirEvery = 1;
    {
        const scalar nGrid = logWrite ? static_cast<scalar>(logGrid.size() + 1)
                                      : (endTime - startTime) / writeInterval;
        if (logWrite && solutionCtl.interval > 0.0)
            throw std::runtime_error("choupoBatch: solutionControl { interval T; } counts"
                " whole multiples of writeInterval and a log grid has none; drop it (the"
                " <t>/ cadence then keeps at most 100 directories)");
        if (solutionCtl.interval > 0.0)
        {
            const scalar ratio = solutionCtl.interval / writeInterval;
            const scalar k = std::round(ratio);
            if (k < 1.0 || std::abs(ratio - k) > 1.0e-6 * std::max(1.0, k))
                throw std::runtime_error("choupoBatch: solutionControl {"
                    " interval " + std::to_string(solutionCtl.interval)
                    + "; } must be a whole multiple of writeInterval ("
                    + std::to_string(writeInterval) + " s): the <t>/ directories"
                      " are written at write points, never between them.");
            dirEvery = static_cast<std::size_t>(k);
        }
        else if (nGrid > static_cast<scalar>(kMaxDefaultDirs) + 1.0e-6)
            dirEvery = static_cast<std::size_t>(
                std::ceil(nGrid / static_cast<scalar>(kMaxDefaultDirs) - 1.0e-9));
    }
    std::ostringstream dirCadence;
    if (logWrite) dirCadence << "log grid"; else dirCadence << dirEvery * writeInterval << " s";
    if (solutionCtl.write && dirEvery > 1)
        std::cout << "solutionControl:   <t>/ every " << dirEvery
                  << " write points (" << dirCadence.str() << ")"
                  << (solutionCtl.interval > 0.0 ? " (declared interval)"
                                                 : " (default: at most 100 directories)")
                  << "; trajectory.csv keeps every write point, and the last"
                     " instant is always written\n\n";

    // ---- Build thermo package ----------------------------------------
    // v2 contract (thermophysicalPropertySystem): the BUILDER owns the ONE
    // exhaustive dispatch -- an implemented formulation assembles, any
    // other shape gets a NAMED refusal; the main never decides.  Routed by
    // content: manifest
    // (components + propertyMethods) -> builder; flat form -> legacy reader.
    // ACTIVE-CHEMISTRY SELECTION (constant/chemistryDict): the same
    // context chain, nearest owner wins; optional.
    ChemistrySystem chem = resolveChemistryContext("constant");
    const ChemistrySystem* chemPtr = chem.present ? &chem : nullptr;
    if (thermoDict->lookupWordOrDefault("recordType", "")
        != "thermophysicalPropertySystem")
        throw std::runtime_error("constant/thermoPhysPropDict must declare"
            " `recordType thermophysicalPropertySystem;` (the ONE case"
            " grammar).");
    ThermoPackage thermo = ThermoPackageBuilder::build(thermoDict, db, chemPtr);
    resolvedView::printSystemOnce(thermo, thermoDict);   // C398 review row CV-12

    // ---- Build batch units from flowsheetDict ------------------------
    auto unitList = flowsheetDict->lookupDictList("units");
    if (unitList.empty())
        throw std::runtime_error("choupoBatch: flowsheetDict has no units");

    std::vector<std::unique_ptr<BatchUnitOperation>> units;
    std::vector<std::string>                          unitNames;
    std::vector<std::string>                          dischargeToName;  // "" = none
    units.reserve(unitList.size());
    unitNames.reserve(unitList.size());

    // Seed initial holdup from 0/ (single source of truth; inline initial{} is
    // retired) BEFORE each vessel initialises itself.
    seedBatchUnitsFrom0(unitList, verbosity);

    for (const auto& uDict : unitList)
        refuseUnitThermoInTimeIntegrated(uDict, "choupoBatch");   // SA-01
    for (const auto& uDict : unitList)
    {
        const std::string uname = uDict->lookupWord("name");
        const std::string utype = uDict->lookupWord("type");
        auto u = BatchUnitOperation::New(utype);
        u->setName(uname);
        propertySourceDeclarations::declareFor(utype, uname);   // C378 slice 0
        u->initialise(uDict, thermo, reactionsDict);
        u->attachThermo(&thermo);   // phase (b): H-equality chargeFrom
        unitNames.push_back(uname);
        // Continuous discharge wiring: a unit (e.g. a still) may
        // route what it sheds each step to a receiver vessel.
        dischargeToName.push_back(uDict->lookupWordOrDefault("dischargeTo", ""));
        units.push_back(std::move(u));
    }

    // Resolve dischargeTo names to unit indices (-1 = none).
    // Campaign inventory datum (forum #88): the ALL-phase per-component
    // inventory summed over every vessel, BEFORE any event fires.  Internal
    // transfers cancel exactly; with no external feeds/removals mid-campaign
    // the final inventory must equal this to integration accuracy -- checked
    // and REPORTED at the end (mass closure in kg via the component MWs;
    // reactions conserve mass, not moles).
    sVector inventory0(thermo.n(), 0.0);
    for (const auto& u : units)
    {
        const sVector inv = u->materialInventory();
        for (std::size_t i = 0; i < thermo.n() && i < inv.size(); ++i)
            inventory0[i] += inv[i];
    }

    // Per-VESSEL initial enthalpy (energy balance): priced NOW, through the
    // vessel's OWN rung-aware hook (a crystalliser's magma splits dissolved
    // liquid vs solid-rung crystal; a fluid vessel prices as one liquid) --
    // a global mole sum cannot do that, and neither can a one-rung price.
    struct VesselH0 { scalar H0 = 0.0; bool ok = true; std::string why; };
    std::vector<VesselH0> vesselH0(units.size());
    for (std::size_t i = 0; i < units.size(); ++i)
        vesselH0[i].H0 =
            units[i]->vesselEnthalpy(vesselH0[i].ok, vesselH0[i].why);

    std::vector<int> dischargeToIdx(units.size(), -1);
    for (std::size_t i = 0; i < units.size(); ++i)
    {
        if (dischargeToName[i].empty()) continue;
        auto it = std::find(unitNames.begin(), unitNames.end(), dischargeToName[i]);
        if (it == unitNames.end())
            throw std::runtime_error("Unit '" + unitNames[i] + "' dischargeTo '"
                + dischargeToName[i] + "' is not a unit in the list");
        dischargeToIdx[i] = static_cast<int>(it - unitNames.begin());
    }

    std::cout << "Units in campaign:";
    for (const auto& n : unitNames) std::cout << "  " << n;
    std::cout << "\n\n";

    // ---- Recipe events: optional, time-triggered. ------------
    //   recipe
    //   (
    //       { time 400;  action transfer;     from reactor;  to still; }
    //       { time 700;  action setParameter; unit still;    key F_vap;  value 2.0e-6; }
    //       { when { unit tank; quantity c_b_NaCl; op le; value 3.4e-4; }  action end; }
    //   );
    //
    // Each entry carries `action` and one trigger, `time` or `when`.
    // Remaining keys depend on the action.  Timed events are sorted at
    // startup; each step of the time loop fires every pending event with
    // time ≤ t.
    struct RecipeEvent { scalar time; DictPtr dict; };
    //  `tolerance` [s]: how closely an adaptive run locates the instant the
    //  condition starts to hold (solver/ODE/EventLocation.H).
    struct CondEvent   { DictPtr when; DictPtr dict; scalar tolerance; bool fired = false; };
    auto findUnit = [&](const std::string& nm) -> BatchUnitOperation*
    {
        for (std::size_t i = 0; i < units.size(); ++i)
            if (unitNames[i] == nm) return units[i].get();
        throw std::runtime_error("Recipe: unit '" + nm + "' not found"
            " in units list");
    };
    auto findUnitIdx = [&](const std::string& nm) -> std::size_t
    {
        for (std::size_t i = 0; i < units.size(); ++i)
            if (unitNames[i] == nm) return i;
        throw std::runtime_error("Recipe: unit '" + nm + "' not found"
            " in units list");
    };

    // Validate an event's action + params (shared by time- and condition-
    // triggered events).
    auto validateAction = [&](const DictPtr& ed)
    {
        const std::string action = ed->lookupWord("action");
        if (action == "transfer")
        {
            findUnit(ed->lookupWord("from"));
            findUnit(ed->lookupWord("to"));     // catch typos up front
        }
        else if (action == "setParameter")
        {
            findUnit(ed->lookupWord("unit"));
            ed->lookupWord  ("key");
            ed->lookupScalar("value");
        }
        else if (action == "end")
        {
            //  It stops the whole campaign: a word that would narrow it to a
            //  vessel, or carry a value, is read by nothing.
            for (const char* k : { "unit", "key", "value", "from", "to", "fraction" })
                if (ed->found(k))
                    throw std::runtime_error(std::string("Recipe action `end` stops the"
                        " whole campaign and takes no other key; `") + k + "` would be"
                        " read by nothing.  Write `{ when { ... } action end; }`.");
        }
        else
            throw std::runtime_error("Recipe event has unknown action '"
                + action + "'.  Supported: transfer, setParameter, end.");
    };

    //  WHAT A `when` MAY READ.  T, total, n_<comp> and x_<comp> of the holdup,
    //  and every column the unit itself writes to trajectory.csv
    //  (`trajectoryExtras()`), under the same name and in the same unit.  The
    //  four holdup words keep their meaning if a unit publishes a namesake.
    auto isHoldupQuantity = [&](const std::string& q)
    {
        if (q == "T" || q == "total") return true;
        if (q.rfind("n_", 0) != 0 && q.rfind("x_", 0) != 0) return false;
        for (std::size_t i = 0; i < thermo.n(); ++i)
            if (thermo.comp(i).name() == q.substr(2)) return true;
        return false;
    };
    auto validateWhen = [&](const DictPtr& w)
    {
        const std::string un = w->lookupWord("unit");
        const std::string q  = w->lookupWord("quantity");
        const std::string op = w->lookupWord("op");
        w->lookupScalar("value");
        const BatchUnitOperation* u = findUnit(un);
        if (op != "gt" && op != "ge" && op != "lt" && op != "le")
            throw std::runtime_error("Recipe `when`: unknown op '" + op
                + "' (use gt, ge, lt, le)");
        if (isHoldupQuantity(q)) return;
        const auto columns = u->trajectoryExtras();
        if (std::none_of(columns.begin(), columns.end(),
                         [&](const auto& kv) { return kv.first == q; }))
        {
            std::ostringstream o;
            o << "Recipe `when`: '" << un << "' has no quantity '" << q
              << "'.  It can be T, total, n_<component>, x_<component>";
            if (columns.empty()) o << " (this unit publishes no column of its own)";
            else
            {
                o << ", or a column the unit writes to trajectory.csv:";
                for (const auto& kv : columns) o << " " << kv.first;
            }
            throw std::runtime_error(o.str());
        }
        //  The columns are numbers in the unit's own units and carry no
        //  dimension the reader could convert to.
        if (w->hasDimensions("value"))
            throw std::runtime_error("Recipe `when`: `value` carries a unit, and"
                " the column '" + q + "' of '" + un + "' is compared as"
                " trajectory.csv prints it.  Write the bare number in the"
                " column's own unit.");
    };

    std::vector<RecipeEvent> events;       // time-triggered
    std::vector<CondEvent>   condEvents;   // condition-triggered (`when {... }`)
    if (flowsheetDict->found("recipe"))
    {
        for (const auto& ed : flowsheetDict->lookupDictList("recipe"))
        {
            validateAction(ed);
            if (ed->found("when"))           // condition-triggered
            {
                auto w = ed->subDict("when");
                if (ed->found("time"))
                    throw std::runtime_error("Recipe event carries both `time` and"
                        " `when`: it has one trigger.  Write two events, or put the"
                        " time out of it.");
                validateWhen(w);
                scalar tol = 1.0e-6 * writeInterval;
                if (w->found("tolerance"))
                {
                    if (!adaptive)
                        throw std::runtime_error("Recipe `when`: `tolerance` says how"
                            " closely the event is located inside a step, and this run"
                            " is `timeStepping fixed` (or declares none): there the"
                            " event acts at the end of the step of deltaT in which it"
                            " happens.  Declare `timeStepping adaptive;` or delete"
                            " `tolerance`.");
                    tol = w->lookupScalar("tolerance", Dims::time);
                    if (!(tol > 0.0))
                        throw std::runtime_error("Recipe `when`: `tolerance` is a time"
                            " above zero [s]");
                }
                condEvents.push_back({ w, ed, tol, false });
            }
            else                             // time-triggered
                events.push_back({ ed->lookupScalar("time"), ed });
        }
        std::sort(events.begin(), events.end(),
                  [](const RecipeEvent& a, const RecipeEvent& b)
                  { return a.time < b.time; });

        std::cout << "Recipe events (" << (events.size() + condEvents.size())
                  << "):\n";
        for (const auto& e : events)
            std::cout << "  t = " << std::setw(8) << e.time
                      << " s  action = " << e.dict->lookupWord("action") << "\n";
        for (const auto& c : condEvents)
            std::cout << "  when " << c.when->lookupWord("unit") << "."
                      << c.when->lookupWord("quantity") << " "
                      << c.when->lookupWord("op") << " "
                      << c.when->lookupScalar("value")
                      << "  action = " << c.dict->lookupWord("action") << "\n";
        std::cout << "\n";
    }

// ---- A6: DECLARED CYCLES (forum 2026-08-01, design note section 7) ----
//  A cyclic process is STRUCTURE, not a hand-unrolled event list.  The
//  case declares one period and its steps; the driver expands them into
//  the same RecipeEvent stream the hand-written form produces, so every
//  ledger, amendment and balance downstream is byte-identical to the
//  unrolled case -- the grammar buys structure and the CSS verdict, and
//  changes no physics.  batch23_tsa_cycles is the hand-unrolled witness
//  this must reproduce.
std::size_t cycleCount = 0;
scalar      cyclePeriod = 0.0;
bool        untilCSS = false;
scalar      cssTolerance = 0.0;   // 0 = not declared
if (flowsheetDict->found("cycle"))
{
    auto cy = flowsheetDict->subDict("cycle");
    cyclePeriod = cy->lookupScalar("period");
    if (cyclePeriod <= 0.0)
        throw std::runtime_error("cycle: period must be > 0 s");

    //  ---- A6 item 4: `repeat untilCSS;` --------------------------------
    //  `repeat N;` says how many cycles to RUN.  `repeat untilCSS;` says
    //  what to run UNTIL -- the cyclic steady state itself becomes the
    //  stopping condition, which is what a student actually wants to ask
    //  of a TSA bed: not "run three cycles" but "settle, and tell me how
    //  many that took".  batch23 made the question visible (qbar 0.3151 ->
    //  0.2415 -> 0.1748, ratio ~0.9, NOT converged); this answers it.
    //
    //  TWO THINGS ARE MANDATORY, and both refuse rather than default.
    //  A tolerance, because whether a bed has converged is a modelling
    //  judgement the engine must never invent (the same rule the tri-state
    //  verdict already follows).  And a CAP, because a bed that never
    //  settles would otherwise run to endTime with nobody saying why -- the
    //  cap is what turns "it stopped" into a statement.
    //  `repeat` may hold a NUMBER or the word `untilCSS`, so the ENTRY's own
    //  type decides which branch runs.
    //
    //  The first version asked `lookupWordOrDefault("repeat", "")` and
    //  reasoned in a comment that "a numeric entry cannot match the
    //  sentinel".  It cannot -- it THROWS: that helper defaults only when the
    //  key is ABSENT, and calls lookupWord otherwise.  So every existing
    //  case declaring `repeat 3;` died on entry, which batch23 reported
    //  immediately.  Reading the variant asks the question that was actually
    //  meant: is this entry a word?
    const bool repeatIsWord =
        cy->found("repeat")
        && std::holds_alternative<std::string>(cy->entryValue("repeat"));
    if (repeatIsWord && cy->lookupWord("repeat") == "untilCSS")
    {
        untilCSS = true;
        if (!cy->found("cssTolerance"))
            throw std::runtime_error("cycle: `repeat untilCSS;` needs a"
                " `cssTolerance` -- it IS the stopping condition, and"
                " whether a bed has converged is the case's judgement, not"
                " a number the engine picks.");
        if (!cy->found("maxCycles"))
            throw std::runtime_error("cycle: `repeat untilCSS;` needs a"
                " `maxCycles` cap -- a bed that never settles must stop"
                " somewhere, and the run has to be able to say it stopped"
                " because it ran out of cycles rather than because it"
                " converged.");
        cssTolerance = cy->lookupScalar("cssTolerance");
        if (cssTolerance <= 0.0)
            throw std::runtime_error("cycle.cssTolerance must be > 0");
        const scalar capN = cy->lookupScalar("maxCycles");
        if (capN < 2.0 || capN != std::floor(capN))
            throw std::runtime_error("cycle: maxCycles must be a whole"
                " number >= 2 -- a CSS verdict compares two completed"
                " boundaries, so one cycle can never produce one.");
        cycleCount = static_cast<std::size_t>(capN);
    }
    else
    {
        if (repeatIsWord)
            throw std::runtime_error("cycle: `repeat " + cy->lookupWord("repeat")
                + ";` is not a form this engine knows -- write a positive whole"
                  " number of cycles, or the word `untilCSS`.");
        const scalar repeatN = cy->lookupScalar("repeat");
        if (repeatN < 1.0 || repeatN != std::floor(repeatN))
            throw std::runtime_error("cycle: repeat must be a positive"
                " whole number of cycles, or the word `untilCSS`");
        cycleCount = static_cast<std::size_t>(repeatN);
    }
    if (!cy->found("steps"))
        throw std::runtime_error("cycle: needs a `steps ( ... )` list --"
            " the events of ONE period, each with a time in [0, period)");
    //  Every step's time is WITHIN one period; the driver adds k*period.
    //  A step at or beyond the period would silently belong to the next
    //  cycle, so it refuses rather than quietly shifting.
    std::vector<DictPtr> steps;
    for (const auto& sd : cy->lookupDictList("steps"))
    {
        validateAction(sd);
        if (sd->lookupWord("action") == "end")
            throw std::runtime_error("cycle: `action end` in a step would stop the"
                " campaign in the first period; put it in the `recipe ( ... )` list,"
                " or stop by `repeat untilCSS;`");
        if (sd->found("when"))
            throw std::runtime_error("cycle: a step may not carry a"
                " `when {}` condition -- a declared cycle is a TIME"
                " structure, and a condition-triggered event belongs in"
                " the `recipe ( ... )` list beside it");
        const scalar st = sd->lookupScalar("time");
        if (st < 0.0 || st >= cyclePeriod)
            throw std::runtime_error("cycle: step time "
                + std::to_string(st) + " s is outside [0, period = "
                + std::to_string(cyclePeriod) + ") -- a step's time is"
                " its offset WITHIN one period, never absolute");
        steps.push_back(sd);
    }
    for (std::size_t k = 0; k < cycleCount; ++k)
        for (const auto& sd : steps)
            events.push_back({ static_cast<scalar>(k) * cyclePeriod
                               + sd->lookupScalar("time"), sd });
    std::sort(events.begin(), events.end(),
              [](const RecipeEvent& a, const RecipeEvent& b)
              { return a.time < b.time; });
    std::cout << "Declared cycle: " << (untilCSS ? "until CSS, at most " : "")
              << cycleCount << " x "
              << cyclePeriod << " s (" << steps.size()
              << " step(s) per period) -> " << (cycleCount * steps.size())
              << " expanded event(s); campaign covers "
              << (static_cast<scalar>(cycleCount) * cyclePeriod)
              << " s of cycling.\n";
}

    // ---- solutionControl writer (on by default) ------------------------
    //  The time directory IS the real physical time (seconds).  Component
    //  names label each vessel's holdup inventory in <t>/internalStates/.
    std::unique_ptr<SolutionWriter> solWriter;
    if (solutionCtl.write)
    {
        std::vector<std::string> compNames;
        compNames.reserve(thermo.n());
        for (std::size_t i = 0; i < thermo.n(); ++i)
            compNames.push_back(thermo.comp(i).name());
        solWriter = std::make_unique<SolutionWriter>(
            fs::current_path().string(), solutionCtl, std::move(compNames));
    }

    // ---- Trajectory CSV: header --------------------------------------
    // (t, T) per unit on the write grid -- post-processed into the ignition
    // delay (time of max dT/dt) printed with the final state.  Cheap: one
    // pair per snapshot.
    std::vector<std::vector<std::pair<scalar, scalar>>> tempTrace(units.size());
    //  The vessels' write grid kept in memory ONLY when views are declared.
    std::vector<IgnitionTracker> ign(units.size());   // C477: tau from the dense output
    std::vector<views::BatchVesselRecord> viewHistory;
    if (viewReader)
    {
        viewHistory.resize(units.size());
        for (std::size_t u = 0; u < units.size(); ++u)
        {
            viewHistory[u].name = units[u]->name();
            viewHistory[u].type = units[u]->type();
            viewHistory[u].dropTimeZero = logWrite;   // a log axis cannot draw t = 0
            for (std::size_t i = 0; i < thermo.n(); ++i)
                viewHistory[u].componentNames.push_back(thermo.comp(i).name());
        }
    }
    std::ofstream csv("trajectory.csv");
    if (!csv)
        throw std::runtime_error("choupoBatch: cannot open trajectory.csv");
    csv << "t";
    for (const auto& unit : units)
        for (std::size_t i = 0; i < thermo.n(); ++i)
            csv << "," << unit->name() << ".n_" << thermo.comp(i).name();
    for (const auto& unit : units)
        csv << "," << unit->name() << ".T";
    for (const auto& unit : units)
        for (const auto& [k, v] : unit->trajectoryExtras())
            csv << "," << unit->name() << "." << k;
    csv << "\n";

    //  THE OPERATOR PANEL's read-only copy of what is written (DEV.md 4c C371,
    //  slice S1).  Kept in memory ONLY when the case declares
    //  `system/panelDict`; each value is rounded through the CSV's own `%.8e`,
    //  so a fact says what a reader of trajectory.csv would see.  The panel is
    //  read after the time loop, from this copy, and holds no handle on a unit.
    const bool panelOn = fs::exists("system/panelDict");
    PublishedSeries panelSeries;
    if (panelOn)
    {
        //  The unit of each column where THIS writer knows it: `t` is the
        //  integrator's time in s, `.n_<c>` and `.T` are the vessel's
        //  BatchState::n [kmol] and ::T [K] (BatchUnitOperation.H).  A
        //  `trajectoryExtras()` key carries no declared unit: "".
        auto addCol = [&](const std::string& label, const char* unit)
        {
            panelSeries.labels.push_back(label);
            panelSeries.units.push_back(unit);
        };
        addCol("t", "s");
        for (const auto& unit : units)
            for (std::size_t i = 0; i < thermo.n(); ++i)
                addCol(unit->name() + ".n_" + thermo.comp(i).name(), "kmol");
        for (const auto& unit : units)
            addCol(unit->name() + ".T", "K");
        //  The `trajectoryExtras()` columns are added at the FIRST snapshot,
        //  from the same evaluation the CSV writes: a unit's extras may ask
        //  the property door, and a second call made only because a panel is
        //  declared changed the run's own liquid-properties table (its count
        //  of evaluations), which the panel promises never to do (check_panel
        //  arm (a); found 2026-11-18 when the door began counting the rig's
        //  densities).
    }
    bool panelExtrasLabelled = false;

    std::size_t snapshotCount = 0;     // the t = start snapshot is #0
    //  Is the snapshot being written at t one that gets a <t>/ ?  Asked once,
    //  by writeSnapshot, after the cycle bookkeeping and the events of the
    //  instant: a `repeat untilCSS` stop or a recipe `action end;` makes its own
    //  instant due, so an answer given to a unit any earlier could be wrong
    //  (C706).  The stops are decided further down, hence this flag.
    bool lastInstant_ = false;
    auto dirDueNow = [&](scalar t) -> bool
    {
        return (snapshotCount % dirEvery == 0) || t >= endTime - 1.0e-12
               || lastInstant_;
    };
    //  Every unit's clock note.
    auto noteAdvanced = [&](scalar t)
    {
        for (auto& unit : units) unit->noteTimeAdvanced(t);
    };
    auto writeSnapshot = [&](scalar t)
    {
        for (std::size_t u = 0; u < units.size(); ++u)
            tempTrace[u].emplace_back(t, units[u]->state().T);
        csv << std::scientific << std::setprecision(8) << t;
        for (const auto& unit : units)
            for (auto v : unit->state().n) csv << "," << v;
        for (const auto& unit : units)
            csv << "," << unit->state().T;
        //  A non-finite extra is a value the unit WITHHOLDS at this instant
        //  (CI-00: a closure ratio with no scale yet): an EMPTY cell, so the
        //  file stays rectangular and nobody reads a number that is not one.
        //  ONE evaluation of each unit's extras per instant, shared by the CSV
        //  and the panel's copy (see the note at the panel's columns).
        std::vector<std::vector<std::pair<std::string, scalar>>> extras;
        extras.reserve(units.size());
        for (const auto& unit : units)
        {
            extras.emplace_back();
            for (const auto& kv : unit->trajectoryExtras())
                extras.back().emplace_back(kv.first, kv.second);
        }
        if (viewReader)
            for (std::size_t u = 0; u < units.size(); ++u)
            {
                auto& h = viewHistory[u];
                h.t.push_back(t);
                h.T.push_back(units[u]->state().T);
                h.n.emplace_back(units[u]->state().n.begin(), units[u]->state().n.end());
                if (h.extraNames.empty())
                    for (const auto& kv : extras[u]) h.extraNames.push_back(kv.first);
                std::vector<scalar> ex;
                for (const auto& kv : extras[u])
                    ex.push_back(std::isfinite(kv.second) ? kv.second
                                 : std::numeric_limits<scalar>::quiet_NaN());
                h.extras.push_back(std::move(ex));
            }
        for (const auto& ex : extras)
            for (const auto& [k, v] : ex)
            {
                csv << ",";
                if (std::isfinite(v)) csv << v;
            }
        csv << "\n";

        if (panelOn)
        {
            std::vector<scalar> prow;
            prow.reserve(panelSeries.labels.size());
            auto keepRounded = [&](scalar v)
            {
                char buf[64];
                std::snprintf(buf, sizeof buf, "%.8e", v);
                prow.push_back(std::strtod(buf, nullptr));
            };
            keepRounded(t);
            for (const auto& unit : units)
                for (auto v : unit->state().n) keepRounded(v);
            for (const auto& unit : units) keepRounded(unit->state().T);
            if (!panelExtrasLabelled)
            {
                for (std::size_t u = 0; u < units.size(); ++u)
                    for (const auto& kv : extras[u])
                    {
                        panelSeries.labels.push_back(units[u]->name() + "." + kv.first);
                        panelSeries.units.push_back("");
                    }
                panelExtrasLabelled = true;
            }
            for (const auto& ex : extras)
                for (const auto& [k, v] : ex) keepRounded(v);
            panelSeries.rows.push_back(std::move(prow));
        }

        // OpenFOAM-style real-time instant, in the layout of `0/`: each
        // vessel's holdup at t under internalStates/ (a closed batch vessel
        // has no stream).  A vessel whose state is MORE than its holdup says
        // so in the record (`notRestored`), and a restart from it refuses.
        // A unit's own files of the instant (the fixed bed's axial profile)
        // are handed to the writer, which publishes them with the directory.
        //
        // The `0/` directory is the AUTHORED initial state (the single source of
        // truth the seed reads back) -- the writer NEVER overwrites it.  Physical
        // transient snapshots are t > 0 only (50/ 100/ ...).
        //  A directory at every dirEvery-th write point (and always at the
        //  last instant); trajectory.csv above has already taken this one.
        const bool dirDue = dirDueNow(t);
        ++snapshotCount;
        if (solWriter && dirDue && std::abs(t) > 1.0e-9)
        {
            std::vector<InternalStateIO::Holdup> holdups;
            holdups.reserve(units.size());
            std::vector<std::pair<std::string, std::string>> unitFiles;
            for (const auto& unit : units)
            {
                for (auto& file : unit->instantFiles(t))
                    unitFiles.push_back(std::move(file));
                const auto& s = unit->state();
                InternalStateIO::Holdup h;
                h.unit        = unit->name();
                h.equipment   = unit->type();
                h.T           = s.T;
                h.P           = s.P;          // already canonical SI (Pa)
                h.V           = s.V;
                h.moles.assign(s.n.begin(), s.n.end());
                h.extras      = unit->trajectoryExtras();
                h.notRestored = unit->holdupNotRestored();
                holdups.push_back(std::move(h));
            }
            solWriter->writeDynamicInstant(t, "batch", holdups, {}, thermo,
                                           unitFiles);
        }
    };

    // ---- Time loop ---------------------------------------------------
    // Console columns mirror trajectory.csv: moles per (unit, component),
    // then T per unit -- an adiabatic runaway's WHOLE POINT is T(t), so it
    // is printed, not csv-only.  Widths adapt to each label (a name like
    // `reactor.ethylAcetate` overflows a fixed setw(13) and the header
    // tokens mash into one unreadable string), with 2 spaces of separation.
    std::vector<std::string> colLabels;
    for (const auto& unit : units)
        for (std::size_t i = 0; i < thermo.n(); ++i)
            colLabels.push_back(unit->name() + "." + thermo.comp(i).name());
    for (const auto& unit : units)
        colLabels.push_back(unit->name() + ".T[K]");
    std::vector<int> colWidth;
    colWidth.reserve(colLabels.size());
    std::size_t ruleLen = 0;
    for (const auto& l : colLabels)
    {
        colWidth.push_back(std::max<int>(13, static_cast<int>(l.size()) + 2));
        ruleLen += static_cast<std::size_t>(colWidth.back());
    }

    //  The stiff scheme the vessels declared (C474).  Before, the sweep
    //  was Rosenbrock23 whatever `solver { integrator Rodas4; }` said.
    //  One sweep, one scheme: two vessels declaring different ones refuse.
    {
        std::string declared;
        for (const auto& u : units)
        {
            if (!u->hasOdeForm()) continue;
            const std::string d = u->odeStiffIntegratorDeclared();
            if (d.empty()) continue;
            if (!declared.empty() && declared != d)
                throw std::runtime_error("the adaptive sweep integrates every ODE vessel"
                    " with ONE scheme, and the vessels declare `integrator " + declared
                    + ";` and `integrator " + d + ";`.  Declare the same one on both.");
            declared = d;
        }
        {
            std::size_t nHermite = 0, nOde = 0;
            for (const auto& u : units)
                if (u->hasOdeForm())
                {
                    ++nOde;
                    if (u->odeDenseHermiteDeclared()) ++nHermite;
                }
            if (nHermite > 0 && nHermite < nOde)
                throw std::runtime_error("the vessels of this run disagree on `solver { denseOutput ...; }`:"
                    " " + std::to_string(nHermite) + " of " + std::to_string(nOde) + " declare `hermite`.  The"
                    " write grid has one interpolant per run; declare the same value on every vessel.");
            adaptSet.denseHermite = nHermite > 0;
        }
        if (!declared.empty())
        {
            adaptSet.integrator = declared;
            for (const auto& u : units)
                if (u->hasOdeForm() && u->odeStiffIntegratorDeclared().empty() && verbosity >= 1)
                {
                    std::cerr << "  [integrator] vessel '" << u->name() << "' declares no"
                                 " stiff scheme and is integrated with " << declared
                              << ", the one its neighbour declares (one sweep, one scheme).\n";
                    break;
                }
        }
    }
    std::cout << (adaptive
                    ? "Time integration  (adaptive " + adaptSet.integrator + ", deltaT0 = "
                    : "Time integration  (RK4, dt = ")
              << (adaptive ? adaptSet.deltaT0 : deltaT) << " s):\n"
              << "      t [s]  ";
    for (std::size_t c = 0; c < colLabels.size(); ++c)
        std::cout << std::setw(colWidth[c]) << colLabels[c];
    std::cout << "\n  ---------  "
              << std::string(ruleLen, '-') << "\n";

    auto echoLine = [&](scalar t)
    {
        std::cout << "  " << std::setw(9) << std::fixed << std::setprecision(2) << t << "  ";
        std::size_t c = 0;
        for (const auto& unit : units)
            for (auto v : unit->state().n)
                std::cout << std::setw(colWidth[c++]) << std::scientific
                          << std::setprecision(5) << v;
        for (const auto& unit : units)
            std::cout << std::setw(colWidth[c++]) << std::fixed
                      << std::setprecision(2) << unit->state().T;
        std::cout << "\n";
    };

    // Every FIRED action is recorded here with its trigger -- the
    // machine-readable sequence the result JSON's `timeline` carries (the
    // recipe sequence/Gantt feed).  The trigger says WHY it fired: the
    // scheduled time, or the `when` condition that tripped.
    std::vector<SimulationResult::TimelineEvent> timeline;
    // The MATERIAL LEDGER (forum #88): every material edge as a structured
    // record; the timeline/Gantt are projections, balances read THIS.
    std::vector<SimulationResult::TransferRecord> transfers;
    std::vector<std::string> transferTriggers;   // per DISCRETE record, in order
    // Continuous dischargeTo edges: ONE ledger record per (from,to) pair,
    // amounts ACCUMULATED per component over the campaign (a per-dt record
    // would be thousands of rows saying nothing new); kind carries the
    // interval.  Discrete recipe transfers stay one record each.
    std::map<std::size_t, std::size_t> contSlot;   // unit idx -> transfers slot
    std::map<std::size_t, std::size_t> ventSlot;   // unit idx -> transfers slot
    sVector externalOut;                            // kmol, per component
    //  Datum amendments (A5 feed switching): declared matter that entered
    //  (amendIn) or left (amendOut) the campaign datum when a recipe
    //  setParameter re-declared an open-boundary unit's feed commitment.
    //  Ledgered as `feedAmendment` records; the closures below read them
    //  so an amended declaration never reads as a leak.
    sVector amendIn, amendOut;                      // kmol, per component
    // Enthalpy of ONE package at ITS OWN (T, n) -- kJ, elements datum.  The
    // integral of these per-package values is the TRANSPORTED enthalpy the
    // energy balance will read (forum #99-P0: a single end-temperature
    // stamped on an accumulated dn destroys this history).  A species with
    // no formation route marks the record invalid, NAMED -- never decorative.
    auto packageH = [&](const BatchState& pkg, bool& ok,
                        std::vector<std::string>& missing) -> scalar
    {
        const scalar nTot = pkg.totalMoles();
        if (nTot <= 0.0) { ok = true; return 0.0; }
        sVector z(thermo.n(), 0.0);
        for (std::size_t i = 0; i < thermo.n() && i < pkg.n.size(); ++i)
        {
            z[i] = pkg.n[i] / nTot;
            if (z[i] > 0.0 && !thermo.hasEnthalpyDatum(i))
            {
                const std::string nm = thermo.comp(i).name();
                if (std::find(missing.begin(), missing.end(), nm) == missing.end())
                    missing.push_back(nm);
                ok = false;
            }
        }
        if (!ok) return 0.0;
        //  A producer that integrated the enthalpy its package carried
        //  across its boundary face hands that integral over (BatchState::
        //  hasH, C258) -- never re-priced at one (n, T), which cannot hold
        //  a window whose outlet flow reversed.  The datum check above
        //  still runs: a species with no formation route poisons it alike.
        if (pkg.hasH) return pkg.H_kJ;
        try
        {
            //  Priced in the package's OWN phase.  pkg.vf is 0 for every
            //  vessel content and condensate (the historic default) and 1
            //  for a gas package (the fixed bed's effluent); pricing a gas
            //  on the liquid leg costs Hvap per mole, and the residual it
            //  produces reads exactly like a first-law violation.
            return thermo.H_stream_formation(pkg.T, pkg.P > 0 ? pkg.P : 1.0e5,
                                   pkg.vf, z) * nTot;   // J/mol * kmol = kJ
        }
        catch (const std::exception&)
        {
            rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
            // Datum present but the evaluation itself threw: the record is
            // just as unpriceable, and the poison must be NAMED so the
            // monotonic-validity invariant below (poisoned <=> H_missing
            // non-empty) holds on this path too.
            const std::string why = "(enthalpy evaluation failed)";
            if (std::find(missing.begin(), missing.end(), why) == missing.end())
                missing.push_back(why);
            ok = false;
            return 0.0;
        }
    };
    auto addPackage = [&](SimulationResult::TransferRecord& tr, scalar tNow,
                          const BatchState& pkg)
    {
        tr.tEnd = tNow;
        for (std::size_t c = 0; c < thermo.n() && c < pkg.n.size(); ++c)
            if (pkg.n[c] != 0.0) tr.dn[thermo.comp(c).name()] += pkg.n[c];
        bool pkgOk = true;
        const scalar h = packageH(pkg, pkgOk, tr.H_missing);
        // Validity is MONOTONIC (forum #101): once ONE package could not be
        // priced, the record's integrated H has lost a parcel FOREVER -- a
        // later priceable package must never resurrect it.  packageH names
        // every poison it meets, so "ever poisoned" is exactly "H_missing
        // non-empty"; that also separates 'first package' from 'integral
        // numerically zero', which the old H_kJ==0.0 test conflated.
        if (!pkgOk || !tr.H_missing.empty())
        {
            tr.H_valid = false;
            tr.H_kJ    = 0.0;      // a partial integral is never emitted
        }
        else
        {
            tr.H_kJ  += h;
            tr.H_valid = true;
        }
    };
    auto recordContinuous = [&](std::size_t i, scalar tNow, const BatchState& pkg)
    {
        if (pkg.totalMoles() <= 0.0) return;
        auto it = contSlot.find(i);
        if (it == contSlot.end())
        {
            SimulationResult::TransferRecord tr;
            tr.tStart = tNow; tr.tEnd = tNow;
            tr.from = unitNames[i];
            tr.to   = unitNames[static_cast<std::size_t>(dischargeToIdx[i])];
            tr.kind = "continuous";
            // FIRST activation of this declared edge: say so on the console.
            // The receiver used to start filling with no line explaining why
            // -- the recipe header lists its events, the discrete transfer
            // gets a starred line, and then matter appears in the receiver
            // "from nowhere" (a first-week student's words, near enough).
            // One line per edge, at its first hand-off, naming the
            // DECLARATION that drives it.
            if (verbosity >= 2)
                std::cout << "  * t=" << std::fixed << std::setprecision(2)
                          << tNow << "s   continuous discharge begins: '"
                          << tr.from << "' -> '" << tr.to
                          << "'  (the unit's declared `dischargeTo "
                          << tr.to << ";` -- accumulates every step)\n"
                          << std::defaultfloat << std::setprecision(6);
            contSlot[i] = transfers.size();
            transfers.push_back(std::move(tr));
            it = contSlot.find(i);
        }
        addPackage(transfers[it->second], tNow, pkg);
    };
    // A vessel that sheds material with NO receiver is an EXTERNAL outlet --
    // an UNROUTED PRODUCT stream, not an emission (forum #99: '(vented)'
    // turned product into a vent).  The role is neutral and explicit.
    //  Format a number the way the surrounding stream would, for the
    //  optional terms spliced into the balance line.
    auto fmtNum = [](scalar v)
    { std::ostringstream o; o << v; return o.str(); };
    auto recordVented = [&](std::size_t i, scalar tNow, const BatchState& pkg)
    {
        if (pkg.totalMoles() <= 0.0) return;
        if (externalOut.size() != thermo.n()) externalOut.assign(thermo.n(), 0.0);
        for (std::size_t c = 0; c < thermo.n() && c < pkg.n.size(); ++c)
            externalOut[c] += pkg.n[c];
        auto it = ventSlot.find(i);
        if (it == ventSlot.end())
        {
            SimulationResult::TransferRecord tr;
            tr.tStart = tNow; tr.tEnd = tNow;
            tr.from = unitNames[i];
            tr.to   = "(external boundary)";   // no receiver declared: the
                                               //   distillate leaves the plant
            tr.kind = "external";
            tr.why  = units[i]->continuousDischargeWhy();
            ventSlot[i] = transfers.size();
            transfers.push_back(std::move(tr));
            it = ventSlot.find(i);
        }
        addPackage(transfers[it->second], tNow, pkg);
    };
    //  THE ONE BOUNDARY DRAIN (unified 2026-08-30; debt #15).  Every
    //  DatumAmendment a unit queues -- a re-declared feed commitment, a
    //  diafilter's make-up solvent -- crosses the campaign boundary
    //  through this lambda, called on every accepted step AND right after
    //  a recipe setParameter (the queue is a swap, so the second drain of
    //  a window finds it empty).  The amendment carries its own KIND WORD
    //  (a wash-water make-up and a re-declared feed are different events,
    //  and the timeline must not call them the same thing) and its own
    //  RECORD SHAPE: `accumulate` extends one ledger record per
    //  (unit, kind, direction) in place -- one record per vessel, not one
    //  per step -- while a discrete declaration gets its own record and
    //  its own timeline entry, exactly as before the unification.
    std::map<std::string, std::size_t> amendSlot;
    //  NAMED STREAMS (C258): total mass per kind, per direction, of the
    //  amendments a unit flags `named` -- published as campaign KPIs so the
    //  screen can draw each as its own bar (matter an ASSUMPTION creates or
    //  destroys, booked as a stream so the balance closes).
    std::map<std::string, scalar> namedInKg, namedOutKg;
    auto drainAmendments = [&](std::size_t i, scalar tNow,
                               const std::string& trigger)
    {
        for (auto& am : units[i]->takeDatumAmendments())
        {
            if (am.pkg.totalMoles() <= 0.0) continue;
            if (am.named)
            {
                scalar kg = 0.0;
                for (std::size_t c = 0;
                     c < thermo.n() && c < am.pkg.n.size(); ++c)
                    kg += am.pkg.n[c] * thermo.comp(c).MW();
                (am.into ? namedInKg : namedOutKg)[am.kind] += kg;
            }
            sVector& tgt = am.into ? amendIn : amendOut;
            if (tgt.size() != thermo.n()) tgt.assign(thermo.n(), 0.0);
            for (std::size_t c = 0;
                 c < thermo.n() && c < am.pkg.n.size(); ++c)
                tgt[c] += am.pkg.n[c];

            const std::string from = am.into ? "(external boundary)"
                                             : unitNames[i];
            const std::string to   = am.into ? unitNames[i]
                                             : "(external boundary)";
            if (am.accumulate)
            {
                const std::string key = unitNames[i] + "\x1f" + am.kind
                                      + (am.into ? "\x1fI" : "\x1fO");
                auto it = amendSlot.find(key);
                if (it == amendSlot.end())
                {
                    SimulationResult::TransferRecord tr;
                    tr.tStart = tNow; tr.tEnd = tNow;
                    tr.from = from; tr.to = to;
                    tr.kind = am.kind;
                    tr.why  = am.why;
                    amendSlot[key] = transfers.size();
                    transfers.push_back(std::move(tr));
                    it = amendSlot.find(key);
                }
                addPackage(transfers[it->second], tNow, am.pkg);
            }
            else
            {
                SimulationResult::TransferRecord tr;
                tr.tStart = tNow; tr.tEnd = tNow;
                tr.from = from; tr.to = to;
                tr.kind = am.kind;
                addPackage(tr, tNow, am.pkg);
                std::ostringstream ad;
                ad << "FEED AMENDMENT " << am.pkg.totalMoles() << " kmol "
                   << tr.from << " -> " << tr.to << " (" << am.why << ")";
                timeline.push_back({ tNow, "recipe", am.kind,
                                     ad.str(), trigger, tr.from, tr.to });
                transfers.push_back(std::move(tr));
            }
        }
    };
    //  THE RECIPE'S OWN END (`action end;`), and how it came.
    bool        recipeEnded = false;
    std::string recipeEndedBy;
    auto fireEvent = [&](const DictPtr& ed, scalar tNow,
                         const std::string& trigger)
    {
        const std::string action = ed->lookupWord("action");
        if (action == "transfer")
        {
            const std::string fromN = ed->lookupWord("from");
            const std::string toN   = ed->lookupWord("to");
            // PARTIAL transfer: `fraction` (0..1) of the source
            // moves; default 1.0 == empty the source.
            const scalar frac = ed->lookupScalarOrDefault("fraction", 1.0);
            BatchUnitOperation* src = findUnit(fromN);
            BatchUnitOperation* dst = findUnit(toN);
            BatchState pkg = src->discharge(frac);
            dst->chargeFrom(pkg);
            if (verbosity >= 2)
            {
                // The fixed/precision(2) set for the TIMESTAMP was bleeding
                // into the amount: 0.0185 kmol printed as "0.02 kmol" while
                // the result JSON recorded 0.0185 -- one event, two numbers,
                // and a student balancing by hand from the console starts
                // 8 % off.  Format the amount on its own terms.
                std::cout << "  * t=" << std::fixed << std::setprecision(2)
                          << tNow << "s   recipe: TRANSFER "
                          << std::defaultfloat << std::setprecision(6)
                          << pkg.totalMoles() << " kmol ("
                          << std::fixed << std::setprecision(2)
                          << (frac * 100.0) << "%) from '" << fromN
                          << "' to '" << toN << "'  (T_src="
                          << pkg.T << " K)\n";
                std::cout << std::defaultfloat << std::setprecision(6);
            }
            std::ostringstream d;
            d << "TRANSFER " << pkg.totalMoles() << " kmol ("
              << (frac * 100.0) << "%) " << fromN << " -> " << toN;
            SimulationResult::TransferRecord tr;
            tr.tStart = tNow; tr.tEnd = tNow;
            tr.from = fromN; tr.to = toN; tr.kind = "discrete";
            addPackage(tr, tNow, pkg);
            transferTriggers.push_back(trigger);        // timeline derives from the ledger
            transfers.push_back(std::move(tr));
        }
        else if (action == "setParameter")
        {
            const std::string uN  = ed->lookupWord("unit");
            const std::string key = ed->lookupWord("key");
            const scalar      val = ed->lookupScalar("value");
            // An instantaneous T jump is an ENERGY INTERVENTION: the unit
            // itself prices it as a canonical `impulse` ledger record
            // (phase (e), #99-3) -- a state difference on the elements
            // datum, never a teleported temperature the balance forgets.
            findUnit(uN)->setOperationParameter(key, val);
            if (verbosity >= 2)
                std::cout << "  * t=" << std::fixed << std::setprecision(2)
                          << tNow << "s   recipe: SET " << uN << "."
                          << key << " = " << val << "\n";
            std::ostringstream d;
            d << "SET " << uN << "." << key << " = " << val;
            timeline.push_back({ tNow, "recipe", "setParameter", d.str(), trigger, uN, "" });
            //  A parameter change may AMEND the campaign datum itself (the
            //  fixed bed's feed commitment is declared matter): the unit
            //  prices each amendment as a package and the ledger records
            //  it against the external boundary -- the balance reads a
            //  record where it would otherwise see a jump.
            drainAmendments(findUnitIdx(uN), tNow, trigger);
        }
        else if (action == "end")
        {
            recipeEnded   = true;
            recipeEndedBy = trigger;
            timeline.push_back({ tNow, "recipe", "end", "END OF THE CAMPAIGN",
                                 trigger, "", "" });
            if (verbosity >= 1)
            {
                std::ostringstream o;
                o << "  * t=" << std::setprecision(10) << tNow
                  << "s   recipe: END of the campaign (" << trigger << ")\n";
                std::cout << o.str();
            }
        }
    };
    // A time trigger's description carries the SCHEDULED time; the entry's
    // `t` is the instant the mutation was APPLIED (in fixed-step the event
    // lands on the next grid boundary -- recording the schedule as `t` made
    // the Gantt lie about when the state actually changed, forum #87-P1).
    auto timeDesc = [](scalar tSched) -> std::string
    {
        std::ostringstream d;
        d << "time (scheduled " << tSched << " s)";
        return d.str();
    };
    // The `when` trigger's own description (for the timeline record).
    auto whenDesc = [](const DictPtr& w) -> std::string
    {
        std::ostringstream d;
        d << "when: " << w->lookupWord("unit") << "." << w->lookupWord("quantity")
          << " " << w->lookupWord("op") << " " << w->lookupScalar("value");
        return d.str();
    };

    // Resolve a `when` quantity on a unit's current state, and test the
    // comparison.  What it may name is judged once, by validateWhen.
    auto quantityOf = [&](const std::string& uname, const std::string& q) -> scalar
    {
        const BatchState& s = findUnit(uname)->state();
        if (q == "T")     return s.T;
        if (q == "total") return s.totalMoles();
        if (!isHoldupQuantity(q))
        {
            for (const auto& [k, v] : findUnit(uname)->trajectoryExtras())
                if (k == q) return v;
            throw std::runtime_error("Recipe `when`: '" + uname + "' stopped"
                " publishing the column '" + q + "' during the run");
        }
        const std::size_t i = thermo.indexOf(q.substr(2));
        const scalar    amt = (i < s.n.size()) ? s.n[i] : 0.0;
        if (q[0] == 'n') return amt;
        const scalar tot = s.totalMoles();
        return tot > 0.0 ? amt / tot : 0.0;
    };
    auto condTrue = [&](const DictPtr& w) -> bool
    {
        const scalar lhs = quantityOf(w->lookupWord("unit"), w->lookupWord("quantity"));
        const scalar rhs = w->lookupScalar("value");
        const std::string op = w->lookupWord("op");
        if (op == "gt") return lhs >  rhs;
        if (op == "ge") return lhs >= rhs;
        if (op == "lt") return lhs <  rhs;
        if (op == "le") return lhs <= rhs;
        throw std::runtime_error("Recipe `when`: unknown op '" + op
            + "' (use gt, ge, lt, le)");
    };

    //  The same comparison as a MARGIN, for the event location: positive when
    //  the condition holds, and on the scale of the value it is asked for.
    auto condMargin = [&](const DictPtr& w) -> scalar
    {
        const scalar lhs = quantityOf(w->lookupWord("unit"), w->lookupWord("quantity"));
        const scalar rhs = w->lookupScalar("value");
        if (!std::isfinite(lhs)) return -std::numeric_limits<scalar>::infinity();
        const scalar up  = (w->lookupWord("op")[0] == 'g') ? lhs - rhs : rhs - lhs;
        const scalar g   = (rhs != 0.0) ? up / std::abs(rhs) : up;   // against zero, the difference itself
        //  `ge` and `le` hold AT the value, where the difference is zero.
        return condTrue(w) ? std::max(g, std::numeric_limits<scalar>::min())
                           : std::min(g, 0.0);
    };

    const auto endsCampaign = [](const DictPtr& ed)
    { return ed->lookupWord("action") == "end"; };
    const bool endDeclared =
        std::any_of(events.begin(), events.end(),
                    [&](const RecipeEvent& e) { return endsCampaign(e.dict); })
        || std::any_of(condEvents.begin(), condEvents.end(),
                    [&](const CondEvent& c) { return endsCampaign(c.dict); });

    scalar t = startTime;
    scalar nextWrite = startTime;
    std::size_t nextEvent = 0;

    // Start every vessel's energy-ledger clock at startTime BEFORE the
    // initial events, so a t=0 recipe charge lands on an already-open
    // (empty) segment boundary instead of an unstamped one.
    for (auto& unit : units) unit->setRunWindow(startTime, endTime);
    noteAdvanced(startTime);

    // ---- A6: per-cycle state snapshots + the CSS verdict ------------------
    //  Captured at each declared cycle boundary, from the unit's OWN
    //  cycleState() (which excludes the monotone ledger accumulators -- see
    //  BatchUnitOperation::cycleState).  The verdict is tri-state and the
    //  tolerance is the CASE's: the engine never picks a number that decides
    //  whether a bed "has converged".
    std::vector<std::vector<sVector>> cycleSnaps;   // [cycle][unit] -> state
    std::size_t nextCycleIdx = 1;                   // boundary k*period

    //  THE CSS NORM HAS ONE HOME.  It is asked twice -- once per boundary as
    //  the `untilCSS` stopping test, once at the end as the reported verdict
    //  -- and two transcriptions of the same norm would be the arity sin
    //  inside the feature built to answer a convergence question.  Returns
    //  the worst relative change over the units, or -1 when fewer than two
    //  boundaries have been captured.
    std::string cssWorstUnit;
    auto cssRelativeChange = [&]() -> scalar
    {
        if (cycleSnaps.size() < 2) return -1.0;
        const auto& a = cycleSnaps[cycleSnaps.size() - 2];
        const auto& b = cycleSnaps.back();
        scalar worst = 0.0;
        cssWorstUnit.clear();
        for (std::size_t i = 0; i < b.size() && i < a.size(); ++i)
        {
            scalar num = 0.0, den = 0.0;
            for (std::size_t j = 0; j < b[i].size() && j < a[i].size(); ++j)
            {
                const scalar d = b[i][j] - a[i][j];
                num += d * d;
                den += b[i][j] * b[i][j];
            }
            const scalar rel = std::sqrt(num)
                             / std::max(std::sqrt(den), 1.0e-30);
            if (rel > worst)
            {
                worst = rel;
                cssWorstUnit = (i < unitNames.size()) ? unitNames[i]
                                                      : std::string();
            }
        }
        return worst;
    };

    //  Set when `untilCSS` stops the campaign early, so the end-of-run report
    //  can say WHY it stopped rather than leaving the reader to infer it from
    //  a short trajectory.
    bool        cssStopped = false;
    std::size_t cssStoppedAtCycle = 0;
    auto captureCycleBoundary = [&](scalar tNow)
    {
        if (cycleCount == 0) return;
        while (nextCycleIdx <= cycleCount
               && tNow >= static_cast<scalar>(nextCycleIdx) * cyclePeriod
                          - 1.0e-9)
        {
            std::vector<sVector> snap;
            snap.reserve(units.size());
            for (const auto& u : units) snap.push_back(u->cycleState());
            cycleSnaps.push_back(std::move(snap));
            ++nextCycleIdx;

            //  `repeat untilCSS;` -- the verdict is the stopping condition.
            //  Tested HERE, at the boundary, because that is the only place
            //  the comparison is meaningful: a cyclic state repeats period to
            //  period, not step to step.
            if (untilCSS && !cssStopped)
            {
                const scalar rel = cssRelativeChange();
                if (rel >= 0.0 && rel <= cssTolerance)
                {
                    cssStopped = true;
                    lastInstant_ = true;
                    cssStoppedAtCycle = cycleSnaps.size();
                    if (verbosity >= 1)
                        std::cout << "[cycle] CSS reached after "
                                  << cssStoppedAtCycle << " cycle(s): "
                                  << std::scientific << rel << std::fixed
                                  << " <= the declared " << cssTolerance
                                  << " (worst unit '" << cssWorstUnit
                                  << "') -- the campaign stops here rather"
                                     " than running the declared cap of "
                                  << cycleCount << ".\n";
                }
            }
        }
    };

    // Fire any events scheduled at or before startTime BEFORE the
    // initial snapshot, so the very first row of trajectory.csv
    // already reflects them.
    while (!recipeEnded && nextEvent < events.size() && events[nextEvent].time <= startTime)
    {
        fireEvent(events[nextEvent].dict, startTime,
                  timeDesc(events[nextEvent].time));
        ++nextEvent;
    }
    // Condition-triggered events already satisfied at startTime.
    for (auto& c : condEvents)
        if (!recipeEnded && !c.fired && condTrue(c.when)) { fireEvent(c.dict, startTime, whenDesc(c.when)); c.fired = true; }
    if (recipeEnded)
        throw std::runtime_error("The recipe ends the campaign at its start, t = "
            + std::to_string(startTime) + " s (" + recipeEndedBy + "): there is no run."
              "  The condition already holds in the initial state.");

    writeSnapshot(t);
    if (verbosity >= 3) echoLine(t);
    nextWrite = advanceWrite(nextWrite);
    for (std::size_t u = 0; u < units.size(); ++u)
        if (units[u]->type() == "batchReactor") ign[u].feed(t, units[u]->state().T);
    std::vector<scalar> routeN0(units.size(), 0.0);       // the route species' inventory at start
    for (std::size_t u = 0; u < units.size(); ++u)
        if (units[u]->hasRouteIntegral())
            routeN0[u] = units[u]->state().n[static_cast<std::size_t>(units[u]->routeSpecies())];

    // Continuous discharge routing: hand each unit's per-step sheddings
    // (e.g. a still's condensed vapour) to its `dischargeTo` receiver, so a
    // distillate-receiver tank fills up step by step.  Runs BEFORE
    // noteTimeAdvanced: the hand-off belongs to the step just committed
    // (the still's segVapH_/segLatent_ accumulate at hand-off), so the
    // clock-note -- and the temporal-demand samples taken there -- must
    // see it, or every sample window lags its hand-off by one step and the
    // final one is lost (found by the recipe01 profile reconciliation).
    auto routeDischarges = [&](scalar tNow)
    {
        for (std::size_t i = 0; i < units.size(); ++i)
            if (dischargeToIdx[i] >= 0)
            {
                const BatchState pkg = units[i]->takeContinuousDischarge(tNow);
                recordContinuous(i, tNow, pkg);
                units[dischargeToIdx[i]]->chargeFrom(pkg);
            }
            else
                recordVented(i, tNow, units[i]->takeContinuousDischarge(tNow));

        //  ... and what they drew IN (or re-declared) over the same window.
        //  AFTER the discharge, so a vessel that sizes its make-up on what
        //  it just lost has already lost it.
        for (std::size_t i = 0; i < units.size(); ++i)
            drainAmendments(i, tNow, "");
    };

    // Recipe events whose trigger has elapsed.  Runs AFTER noteTimeAdvanced:
    // an event's segment boundary (notifyStateWillChange/Changed) stamps
    // lastTime_, which must already hold the committed step time.
    //  `slack`: a timed event this close after tNow is due (0 under a fixed
    //  step, which only ever lands on its own grid).
    //  Under an adaptive run a condition that holds at tNow acts at tNow, also
    //  when another event of this same instant made it hold: the passes repeat
    //  until none is left (each fires once).
    auto fireDueEvents = [&](scalar tNow, scalar slack)
    {
        while (!recipeEnded && nextEvent < events.size()
               && events[nextEvent].time <= tNow + slack)
        {
            fireEvent(events[nextEvent].dict, tNow,
                      timeDesc(events[nextEvent].time));
            ++nextEvent;
        }
        for (bool again = true; again; )
        {
            again = false;
            for (auto& c : condEvents)
                if (!recipeEnded && !c.fired && condTrue(c.when))
                {
                    fireEvent(c.dict, tNow, whenDesc(c.when));
                    c.fired = true;
                    again   = adaptive;
                }
        }
    };
    //  Does an `end` act at tNow?  Asked BEFORE the units take their clock
    //  note, because the last instant is written whole, whatever the cadence.
    auto endIsDue = [&](scalar tNow, scalar slack)
    {
        if (!endDeclared) return false;
        for (std::size_t k = nextEvent; k < events.size() && events[k].time <= tNow + slack; ++k)
            if (endsCampaign(events[k].dict)) return true;
        return std::any_of(condEvents.begin(), condEvents.end(), [&](const CondEvent& c)
            { return !c.fired && endsCampaign(c.dict) && condTrue(c.when); });
    };

    if (!adaptive)
    {
        for (const auto& u : units)
            if (u->hasRouteIntegral())
                throw std::runtime_error("choupoBatch: `routeIntegral` needs `timeStepping"
                    " adaptive;` (it integrates the rates on the integrator's dense output)");
        // ---- FIXED-STEP RK4 (today's path --- byte-identical) ---------
        while (t < endTime - 1.0e-12 && !cssStopped && !recipeEnded)
        {
            scalar dt = deltaT;
            if (t + dt > endTime) dt = endTime - t;

            for (auto& unit : units) unit->step(t, dt);
            t += dt;
            routeDischarges(t);
            lastInstant_ = lastInstant_ || endIsDue(t, 0.0);
            noteAdvanced(t);
            captureCycleBoundary(t);

            // Fire any events whose trigger has just elapsed.  Pedagogical
            // simplification: we do not cut dt to land exactly on the
            // trigger time --- events fire at the next step boundary
            // after t_trigger.  With the typical dt of 0.5-1.0 s this is
            // an O(dt) error in event timing, negligible at the trajectory
            // resolution writeInterval typically asks for.  An adaptive run
            // locates them.
            fireDueEvents(t, 0.0);

            if (t >= nextWrite - 1.0e-9 || t >= endTime - 1.0e-12 || recipeEnded)
            {
                writeSnapshot(t);
                if (verbosity >= 3) echoLine(t);
                nextWrite = advanceWrite(nextWrite);
            }
        }
    }
    else
    {
        // ---- ADAPTIVE Rosenbrock23 (opt-in) ---------------------------
        //  The integrator's LOCAL ERROR sets the step.  We advance to the
        //  NEXT boundary in {writeInterval grid, recipe-event time, endTime}
        //  --- the step is clamped so it NEVER overshoots a write/event time;
        //  the instant + trajectory rows still land on the clean grid.  ODE-
        //  form units (batchReactor) go through the stiff sweep; any non-ODE
        //  vessel (a still) takes ONE fixed step over the sub-interval.
        //  The species rows' absolute tolerance (DEV.md 4c C471).  A declared
        //  `atol` is uniform over every row, as ever.  ABSENT, a batchReactor's
        //  species rows get 1e-12 of that vessel's initial total kmol (T keeps
        //  the 1e-9 floor, in K): the old uniform 1e-9 kmol is 4e-5 in mole
        //  fraction on a 2.5e-5 kmol vessel, leaves ppm radicals out of the
        //  error test, and let an ignition run fire 2 us early.
        std::vector<scalar> initTotal(units.size(), 0.0);
        for (std::size_t i = 0; i < units.size(); ++i)
            initTotal[i] = units[i]->state().totalMoles();
        for (std::size_t i = 0; i < units.size(); ++i)
        {
            if (units[i]->type() != "batchReactor" || initTotal[i] <= 0.0) continue;
            if (!atolDeclared)
            {
                if (verbosity >= 1)
                    std::cout << std::defaultfloat << std::setprecision(4)
                              << "  [adaptive] atol on the species rows of '"
                              << units[i]->name() << "': " << 1.0e-12 * initTotal[i]
                              << " kmol = 1e-12 of its initial inventory ("
                              << initTotal[i] << " kmol); temperature row "
                              << adaptSet.atol << " K (declare `atol` to set"
                                 " one value for every row)\n";
            }
            else if (adaptSet.atol > 1.0e-9 * initTotal[i] && verbosity >= 1)
                std::cout << std::defaultfloat << std::setprecision(4)
                          << "  [adaptive] WARNING: the declared atol "
                          << adaptSet.atol << " is above 1e-9 of the inventory of '"
                          << units[i]->name() << "' (" << initTotal[i]
                          << " kmol): trace species of that vessel are not"
                             " error-controlled\n";
        }
        std::size_t jacAnnounced = 0;    // analytic-Jacobian audits printed
        std::vector<std::size_t> vesselAuditAnnounced;   // per vessel (independent run): audits printed
        bool vesselAuditIntro = false;                   // the one-time audit paragraph
        bool vesselThreadsAnnounced = false;
        bool jacMixedAnnounced = false;   // the mixed-sweep warning, once

        // Glass-box step history: print the adaptive step as it grows/shrinks.
        bool printedHeader = false;
        auto onStep = [&](scalar tEnd, scalar hTaken)
        {
            if (verbosity < 3) return;
            if (!printedHeader)
            {
                std::cout << "    [adaptive step history]   t [s]"
                          << "        h [s]\n";
                printedHeader = true;
            }
            std::cout << "                            "
                      << std::setw(11) << std::scientific << std::setprecision(4) << tEnd
                      << "  " << std::setw(11) << hTaken << "\n";
        };

        //  FREE STEPPING (DEV.md 4c C471).  The step used to be cut at every
        //  write point, so a run of 2500 write points took 2500 steps whatever
        //  the error asked for.  When every vessel is a batchReactor (a closed
        //  ODE whose state is exactly the packed vector, and nothing that reads
        //  the clock between steps) the integrator steps by its error alone,
        //  stopping exactly only at a recipe event and at endTime, and each
        //  write point inside an accepted step is produced by DENSE OUTPUT:
        //  the cubic Hermite interpolant of the step (Theory Guide
        //  sec:batch-dense-output).  Anything else keeps the write grid as the
        //  step boundary, as before.
        bool freeStep = condEvents.empty() && cycleCount == 0;
        for (std::size_t i = 0; i < units.size(); ++i)
            freeStep = freeStep && units[i]->type() == "batchReactor"
                       && units[i]->hasOdeForm() && dischargeToIdx[i] < 0;
        if (freeStep && !deltaTmaxDeclared) adaptSet.deltaTmax = 0.0;   // no cap
        solver::AdaptiveTimeStepper stepper(adaptSet);
        stepper.wantDense(freeStep && !adaptSet.denseHermite);

        //  INDEPENDENT VESSELS (DEV.md 4c C473 g, Theory Guide
        //  sec:batch-vessels-separate).  Two or more ODE vessels of a run that
        //  share nothing -- no material route (dischargeTo), no recipe event,
        //  no condition or cycle that reads them together -- are integrated
        //  EACH ON ITS OWN STEP, the sweep that used to pack them into one
        //  vector and give them ONE step (the fastest vessel's) is kept for a
        //  coupled run and as `solver { vessels coupled; }`.  The test is the
        //  free-stepping one above (every unit a closed batchReactor, no
        //  discharge, no condition, no cycle) plus: no recipe event at all.
        std::size_t nOdeVessels = 0;
        bool vesselsCoupledDeclared = false;
        for (const auto& u : units)
            if (u->hasOdeForm())
            {
                ++nOdeVessels;
                vesselsCoupledDeclared = vesselsCoupledDeclared || u->odeVesselsCoupledDeclared();
            }
        const bool perVessel = freeStep && nOdeVessels >= 2 && events.empty()
                               && !vesselsCoupledDeclared;
        //  ROUTE INTEGRALS (C477): the dense-output quadrature lives in the coupled
        //  free-stepping callback below, so a vessel that declares them needs
        //  that path -- refused by name where it does not hold.
        std::vector<std::vector<scalar>> routeA(units.size());   // running totals at the last accepted step end
        bool anyRoute = false;
        for (std::size_t u = 0; u < units.size(); ++u)
            if (units[u]->hasRouteIntegral())
            {
                anyRoute = true;
                routeA[u].assign(units[u]->trajectoryExtras().size() - 1, 0.0);
            }
        if (anyRoute && (!freeStep || perVessel))
            throw std::runtime_error("choupoBatch: `routeIntegral` needs the free-stepping"
                " adaptive path with the vessel integrated on its own (every unit a"
                " batchReactor, no recipe event, condition, cycle or discharge, one"
                " vessel): the route totals are integrated on the integrator's dense"
                " output, which the write-grid-bounded and the per-vessel paths do not give");
        std::size_t coupledInterp = 0, coupledStraight = 0;   // rows (per vessel) of the coupled sweep, and the straight-line ones
        std::vector<std::unique_ptr<solver::AdaptiveTimeStepper>> vesselSteppers;
        if (perVessel)
            for (std::size_t v = 0; v < nOdeVessels; ++v)       // built here, in this thread
            {
                vesselSteppers.push_back(std::make_unique<solver::AdaptiveTimeStepper>(adaptSet));
                vesselSteppers.back()->wantDense(!adaptSet.denseHermite);
            }
        if (verbosity >= 1)
            std::cout << (freeStep
                ? "  [adaptive] free stepping: the step is set by the error"
                  " (deltaTmax "
                  + std::string(deltaTmaxDeclared ? "declared" : "not capped")
                  + "); trajectory.csv rows and <t>/ states between steps come"
                    + (adaptSet.denseHermite
                        ? " from the step's cubic Hermite interpolant (`solver { denseOutput hermite; }`)\n"
                        : " from the integrator's own dense output (stage polynomial of Rodas4 /"
                          " Rosenbrock23, extrapolated polynomial of seulex; RK4 and EulerSI keep"
                          " the cubic Hermite)\n")
                : "  [adaptive] the write grid is the step boundary (this run"
                  " has a vessel, an event or a cycle that reads the clock at"
                  " each write point); deltaTmax defaults to writeInterval\n");
        bool vesselsKeyDeclared = false;
        for (const auto& u : units)
            if (u->hasOdeForm()) vesselsKeyDeclared = vesselsKeyDeclared || u->odeVesselsKeyDeclared();
        //  A declared `vessels` key that nothing reads is said, never silent.
        if (verbosity >= 1 && vesselsKeyDeclared && !(freeStep && nOdeVessels >= 2))
            std::cout << "  [adaptive] `solver { vessels ...; }` is declared and has NO EFFECT here: "
                      << (nOdeVessels < 2
                            ? "the run has one ODE vessel"
                            : "the vessels are not all closed batchReactors without a dischargeTo, a"
                              " condition or a cycle, so they are integrated as the sweep they always"
                              " were")
                      << "\n";
        if (verbosity >= 1 && !freeStep && adaptSet.denseHermite)
            std::cout << "  [adaptive] `solver { denseOutput hermite; }` has no effect here: the write grid is"
                         " the step boundary, so no row is interpolated\n";
        if (verbosity >= 1 && freeStep && nOdeVessels >= 2)
        {
            if (perVessel)
                std::cout << "  [adaptive] " << nOdeVessels << " independent vessels integrated"
                             " separately (each its own step)\n";
            else
                std::cout << "  [adaptive] " << nOdeVessels << " vessels integrated TOGETHER"
                             " (one step for all): "
                          << (vesselsCoupledDeclared
                                ? "a vessel declares `solver { vessels coupled; }`"
                                : "the recipe has " + std::to_string(events.size())
                                  + " event(s), which act on the vessels at times they share"
                                  + (vesselsKeyDeclared
                                        ? " (the declared `vessels independent;` has no effect)"
                                        : std::string()))
                          << "\n";
        }

        //  LOCATING A `when` needs every vessel to be able to go back: the ODE
        //  vessels can (their state is the packed vector), one that steps
        //  itself cannot.  With one of those in the run a condition acts at
        //  the boundary that ends the interval, and that is said.
        const bool canLocate = nOdeVessels == units.size();
        if (!condEvents.empty() && !canLocate)
        {
            for (const auto& c : condEvents)
                if (c.when->found("tolerance"))
                    throw std::runtime_error("Recipe `when`: `tolerance` asks for the"
                        " event to be located inside the step, and a vessel of this run"
                        " integrates itself and cannot go back to it.  Delete"
                        " `tolerance`: the event then acts at the write point that"
                        " follows it, up to writeInterval late.");
            if (verbosity >= 1)
            {
                std::ostringstream o;
                o << "  [event] the `when` events of this recipe act at the write"
                     " point that follows them, up to " << writeInterval
                  << " s late: a vessel of this run integrates itself and cannot"
                     " go back inside a step\n";
                std::cout << o.str();
            }
        }
        else if (!condEvents.empty() && verbosity >= 1)
            for (const auto& c : condEvents)
            {
                std::ostringstream o;
                o << "  [event] " << whenDesc(c.when) << ": located inside the"
                     " step, to " << c.tolerance << " s"
                  << (c.when->found("tolerance") ? " (declared)\n"
                        : " (1e-6 of writeInterval; `tolerance` in the `when` sets it)\n");
                std::cout << o.str();
            }
        const auto watching = [&]
        {
            return canLocate && std::any_of(condEvents.begin(), condEvents.end(),
                                            [](const CondEvent& c) { return !c.fired; });
        };

        while (t < endTime - 1.0e-12 && !cssStopped && !recipeEnded)
        {
            // Next clean boundary: the earliest of the next write, the next
            // pending recipe event, and endTime.  The integrator lands HERE.
            scalar tNext = std::min(nextWrite, endTime);
            if (freeStep) tNext = endTime;      // writes come from dense output
            if (nextEvent < events.size())
                tNext = std::min(tNext, events[nextEvent].time);
            if (tNext <= t + 1.0e-12) tNext = std::min(t + writeInterval, endTime);

            // Collect ODE-form units for the stiff sweep; step the rest fixed.
            std::vector<solver::OdeUnit> odeUnits;
            std::vector<std::size_t> odeToUnit;     // packed vessel -> its index in `units`
            std::size_t unitLoopIdx = 0;
            for (auto& unit : units)
            {
                const std::size_t thisUnitIdx = unitLoopIdx++;
                if (unit->hasOdeForm())
                {
                    odeToUnit.push_back(thisUnitIdx);
                    BatchUnitOperation* up = unit.get();
                    odeUnits.push_back({
                        [up]               { return up->odeState(); },
                        [up](const sVector& y){ up->setOdeState(y); },
                        [up](const sVector& y){ return up->odeDerivative(y); },
                        up->odeNPositive(),
                        up->name(), [up](std::size_t i){ return up->odeRowLabel(i); },
                        {}, {}, false, {}, {} });   // the analytic Jacobian, if any, below
                    if (!atolDeclared && up->type() == "batchReactor")
                    {
                        const std::size_t ui = static_cast<std::size_t>(
                            std::find_if(units.begin(), units.end(),
                                [up](const auto& x) { return x.get() == up; })
                            - units.begin());
                        if (initTotal[ui] > 0.0)
                            odeUnits.back().atolSpecies = 1.0e-12 * initTotal[ui];
                    }
                    //  The unit's analytic Jacobian, when it declared one
                    //  (`solver { jacobian analytic; }`); the sweep uses it
                    //  only if every unit of the sweep has one.
                    if (up->hasOdeJacobian())
                    {
                        odeUnits.back().jacobian =
                            [up](const sVector& y, const sVector& f0, const sVector& typ)
                            { return up->odeJacobian(y, f0, typ); };
                        odeUnits.back().jacobianScale =
                            [up](const sVector& y) { return up->odeJacobianScale(y); };
                        odeUnits.back().auditExclusions =
                            [up](const sVector& y, const sVector& sc)
                            { return up->odeAuditExclusions(y, sc); };
                        //  ... and its sparse form, used when it is the
                        //  sweep's only unit (`linearSolver sparse | auto`).
                        odeUnits.back().sparse = up->odeSparseLinear();
                        odeUnits.back().linearKey = up->odeLinearSolverKey();
                        odeUnits.back().pattern = up->odeSparsePattern();
                        odeUnits.back().sparseJacobian =
                            [up](const sVector& y, const sVector& f0, const sVector& typ,
                                 solver::SparseJacobian& J)
                            { up->odeJacobianSparse(y, f0, typ, J); };
                    }
                }
                else
                    unit->step(t, tNext - t);   // non-ODE vessel: one fixed step
            }
            //  A sweep with SOME units declaring `jacobian analytic;` and some
            //  not integrates on the finite difference (the global matrix is
            //  analytic only when every block is): the declared key is then
            //  read by nothing, and that is announced once, never silent.
            {
                //  Counted on the DECLARED key: a vessel whose analytic
                //  Jacobian is its own default says nothing when a neighbour
                //  without one sends the sweep to the difference.
                std::size_t nJac = 0, nDeclared = 0;
                for (const auto& u : odeUnits) nJac += u.jacobian ? 1 : 0;
                for (const auto& unit : units)
                    if (unit->hasOdeForm() && unit->odeJacobianDeclared()) ++nDeclared;
                if (!perVessel && nDeclared > 0 && nJac < odeUnits.size() && !jacMixedAnnounced)
                {
                    jacMixedAnnounced = true;
                    std::cerr << "  [jacobian] WARNING: " << nDeclared << " of the "
                              << odeUnits.size() << " vessels integrated together"
                                 " declare `jacobian analytic;` and the others"
                                 " supply none, so the adaptive sweep builds its"
                                 " Jacobian by FINITE DIFFERENCE for all of them --"
                                 " the key has no effect on this run.\n";
                }
            }
            //  advance() THROWS IntegrationFailure when the integrator gives
            //  up short of tNext (C178): the clock, the routing, the recipe
            //  events and the write below are never reached for a state that
            //  stopped short.
            if (perVessel && !odeUnits.empty())
            {
                //  Each vessel on its own AdaptiveTimeStepper: its own step
                //  history, Jacobian and LU, its error control alone.  The
                //  vessels are spread over `solver { threads N; }` (default
                //  allowed CPUs - 2, CHOUPO_THREADS caps it); a vessel reads
                //  and writes only itself, so the bits are the same at any
                //  thread count.  The write points inside each vessel's steps
                //  are produced by the same cubic Hermite dense output as the
                //  coupled sweep and RECORDED; the writes, the clock notes and
                //  the echo are replayed AFTER the join, in vessel order, so
                //  nothing the driver owns is touched by two threads.
                const std::size_t nV = odeUnits.size();
                struct VesselRun
                {
                    std::vector<scalar>  tw;      // write points strictly inside the interval
                    std::vector<sVector> y;       // the vessel's state at each
                    std::vector<std::pair<scalar, scalar>> steps;   // (t, h) per accepted step
                    sVector yEnd;                 // its state at tNext
                    std::exception_ptr error;     // why it stopped short, if it did
                    scalar tReached = 0.0;        // the end of its last accepted step
                    deferred::Capture::Buffer notes;   // one-time notices, flushed in vessel order
                };
                std::vector<VesselRun> runs(nV);
                //  Serial warm-up: one right-hand side and one Jacobian of every
                //  vessel, so every lazily resolved piece of the thermodynamics
                //  and every first-use announcement happens here, in vessel
                //  order, and the threads below only READ shared data.
                for (auto& ou : odeUnits)
                {
                    const sVector y0 = ou.pack();
                    const sVector f0 = ou.derivative(y0);
                    sVector typ(y0.size());
                    for (std::size_t i = 0; i < y0.size(); ++i)
                        typ[i] = std::max(std::abs(y0[i]), 1.0e-12);
                    if (ou.sparseJacobian && ou.pattern)
                    {
                        solver::SparseJacobian Jw;
                        ou.sparseJacobian(y0, f0, typ, Jw);
                    }
                    else if (ou.jacobian)
                        (void) ou.jacobian(y0, f0, typ);
                }
                std::size_t declaredThreads = 0;
                std::set<std::size_t> threadValues;
                for (const auto& u : units)
                    if (u->hasOdeForm())
                    {
                        declaredThreads = std::max(declaredThreads, u->odeThreadsDeclared());
                        threadValues.insert(u->odeThreadsDeclared());
                    }
                if (threadValues.size() > 1 && verbosity >= 1 && !vesselThreadsAnnounced)
                {
                    vesselThreadsAnnounced = true;
                    std::cout << "  [adaptive] the vessels declare different `solver { threads N; }` (";
                    bool firstV = true;
                    for (auto v : threadValues)
                    { std::cout << (firstV ? "" : ", ") << (v ? std::to_string(v) : std::string("none")); firstV = false; }
                    std::cout << "): the largest, " << declaredThreads << ", is used for the whole run\n";
                }
                const std::size_t nThreads = solver::workerThreads(
                    declaredThreads, nV, "the independent vessels of choupoBatch");
                if (verbosity >= 3 && nThreads > 1)
                    std::cerr << "  [adaptive] the independent vessels run on " << nThreads
                              << " threads (`solver { threads N; }`, default allowed CPUs - 2;"
                                 " the results are the same bits at any count)\n";
                const scalar nextWrite0 = nextWrite;
                const auto tVesselsStart = std::chrono::steady_clock::now();
                //  A vessel that fails keeps its error and the time it reached
                //  (it does not throw out of its thread); the first failure IN
                //  TIME is rethrown after the replay.  On ONE thread the
                //  vessels still to run are integrated only to that time (not
                //  to the end): they could not be written past it anyway.
                scalar tFirstFail = std::numeric_limits<scalar>::infinity();
                struct VesselCancelled {};
                solver::parallelFor(nV, nThreads, [&](std::size_t u)
                {
                    const std::vector<solver::OdeUnit> one{odeUnits[u]};
                    const solver::OdeUnit& ou = one[0];
                    VesselRun& R = runs[u];
                    deferred::Capture captureNotes(R.notes);
                    const scalar tStop = tNext;
                    R.tReached = t;
                    if (nThreads == 1 && tFirstFail <= t) return;
                    sVector yPrev = ou.pack(), fPrev;
                    bool fPrevValid = false;
                    scalar nw = nextWrite0;
                    std::size_t nInterp = 0, nStraight = 0;   // interpolated rows, and those that took the straight line
                    const solver::AdaptiveTimeStepper::StepCallback onStepV =
                        [&R, wantHist = (verbosity >= 3)](scalar tEnd, scalar hTaken)
                        { R.tReached = tEnd; if (wantHist) R.steps.emplace_back(tEnd, hTaken); };
                    const solver::AdaptiveTimeStepper::StepCallback denseV =
                        [&](scalar tEnd, scalar hTaken)
                    {
                        const scalar tol   = 1.0e-9 * writeInterval;
                        const scalar tPrev = tEnd - hTaken;
                        const sVector yNew = ou.pack();       // the accepted state
                        sVector fNew;
                        bool haveF = false;
                        //  C477: the ignition tracker of THIS vessel (its own thread)
                        if (units[odeToUnit[u]]->type() == "batchReactor")
                        {
                            IgnitionTracker& tr = ign[odeToUnit[u]];
                            for (int k = 1; k < IgnitionTracker::kSubSamples; ++k)
                            {
                                std::vector<sVector> sub;
                                if (!vesselSteppers[u]->denseAt(static_cast<scalar>(k)
                                        / IgnitionTracker::kSubSamples, sub)) break;
                                tr.hasDense = true;
                                tr.feed(tPrev + hTaken * k / IgnitionTracker::kSubSamples,
                                        sub[0].back());
                            }
                            tr.feed(tEnd, yNew.back());
                        }
                        while (nw < tStop - tol && nw <= tEnd + tol)
                        {
                            const scalar tw = nw;
                            const bool exact = tw >= tEnd - tol;
                            const scalar s  = exact ? 1.0 : (tw - tPrev) / hTaken;
                            //  The integrator's OWN dense output of this step
                            //  (C473 h) where it has one; else the cubic Hermite.
                            std::vector<sVector> own;
                            const bool haveOwn = !exact && vesselSteppers[u]->denseAt(s, own);
                            if (!exact && !haveOwn && !haveF)
                            {
                                if (!fPrevValid) fPrev = ou.derivative(yPrev);
                                fNew = ou.derivative(yNew);
                                haveF = true;
                            }
                            const scalar s2 = s * s, s3 = s2 * s;
                            const scalar h00 = 2.0 * s3 - 3.0 * s2 + 1.0;
                            const scalar h10 = s3 - 2.0 * s2 + s;
                            const scalar h01 = -2.0 * s3 + 3.0 * s2;
                            const scalar h11 = s3 - s2;
                            sVector yw = yNew;
                            if (!exact)
                            {
                                //  As the coupled sweep: the cubic Hermite of the
                                //  whole vector, the straight line between the
                                //  ends if a species row would come out negative.
                                bool negative = false;
                                for (std::size_t i = 0; i < yw.size(); ++i)
                                {
                                    yw[i] = haveOwn ? own[0][i]
                                          : h00 * yPrev[i] + h10 * hTaken * fPrev[i]
                                          + h01 * yNew[i]  + h11 * hTaken * fNew[i];
                                    if (i < ou.nPositive && yw[i] < 0.0) negative = true;
                                }
                                ++nInterp;
                                if (negative)
                                {
                                    ++nStraight;
                                    for (std::size_t i = 0; i < yw.size(); ++i)
                                        yw[i] = (1.0 - s) * yPrev[i] + s * yNew[i];
                                }
                            }
                            R.tw.push_back(tw);
                            R.y.push_back(std::move(yw));
                            nw = advanceWrite(nw);
                        }
                        yPrev = yNew;
                        if (haveF) { fPrev = fNew; fPrevValid = true; }
                        else fPrevValid = false;
                        //  One thread: once an earlier vessel has failed at tFirstFail,
                        //  nothing past it can be written, so the vessel stops here.
                        if (nThreads == 1 && tEnd >= tFirstFail) throw VesselCancelled{};
                    };
                    try { vesselSteppers[u]->advance(one, t, tStop, onStepV, denseV); }
                    catch (const VesselCancelled&) {}
                    catch (const std::exception&)
                    {
                        R.error = std::current_exception();
                        if (nThreads == 1) tFirstFail = std::min(tFirstFail, R.tReached);
                    }
                    //  Rows whose interpolant would have driven a species negative took
                    //  the straight line between the step's ends (positive, atoms kept,
                    //  but only first-order): counted, and announced once per vessel
                    //  through the deferred notes (flushed in vessel order).
                    if (nStraight > 0)
                        deferred::note(&R, [name = ou.name, nStraight, nInterp]
                        {
                            std::cerr << "  [dense] vessel '" << name << "': " << nStraight << " of "
                                      << nInterp << " interpolated rows took the straight line between"
                                         " the step's ends (the dense output would have driven a species"
                                         " row negative)\n";
                        });
                    R.yEnd = ou.pack();
                });
                //  One-time notices the threads raised, in vessel order.
                for (std::size_t u = 0; u < nV; ++u) deferred::Capture::flush(runs[u].notes);

                if (std::getenv("CHOUPO_ODE_STATS"))      // the WALL of the vessels' integration (a diagnostic)
                    std::cout << "[ode-stats] vessels=" << nV << " threads=" << nThreads
                              << " | wall[ms]: vesselsIntegrate "
                              << std::chrono::duration<double, std::milli>(
                                     std::chrono::steady_clock::now() - tVesselsStart).count() << "\n";
                //  The glass-box step history, one vessel after the other.
                if (verbosity >= 3)
                    for (std::size_t u = 0; u < nV; ++u)
                    {
                        std::cout << "    [adaptive step history of '" << odeUnits[u].name
                                  << "']   t [s]        h [s]\n";
                        for (const auto& [te, hs] : runs[u].steps)
                            std::cout << "                            "
                                      << std::setw(11) << std::scientific << std::setprecision(4) << te
                                      << "  " << std::setw(11) << hs << "\n";
                    }
                //  The analytic-Jacobian audits, one vessel after the other
                //  (the very first at verbosity >= 1, the rest at >= 3).
                vesselAuditAnnounced.resize(nV, 0);
                for (std::size_t u = 0; u < nV; ++u)
                {
                    const auto& aj = vesselSteppers[u]->analyticAudit();
                    for (std::size_t k = vesselAuditAnnounced[u]; k < aj.audits.size(); ++k)
                    {
                        const auto& a = aj.audits[k];
                        const bool first = !vesselAuditIntro;
                        vesselAuditAnnounced[u] = k + 1;
                        if (verbosity >= (first ? 1 : 3)) vesselAuditIntro = true;
                        if (verbosity < (first ? 1 : 3)) continue;
                        std::ostringstream os;
                        os << "  [jacobian] vessel '" << odeUnits[u].name << "': analytic Jacobian #"
                           << a.jacobian << " AUDITED at t = " << std::scientific
                           << std::setprecision(4) << a.t << " s: worst column d("
                           << odeUnits[u].rowLabel(a.row) << ")/d(" << odeUnits[u].rowLabel(a.col)
                           << ") " << std::setprecision(3) << a.worst
                           << " of the column's scale from the finite difference (tolerance "
                           << aj.tolerance << ")\n";
                        if (first)
                            os << "             each vessel's Jacobian is ANALYTIC, audited against"
                                  " the dense finite difference at analytic Jacobians 1, 2, 4, 8,"
                                  " ...; a column above the tolerance refuses the run\n";
                        if (k == 0 && aj.sparse && aj.lu)
                            os << "             W = I - h d J is factored SPARSE on the vessel pattern: "
                               << aj.pattern->n << " rows, " << aj.lu->nnzPattern() << " entries, "
                               << aj.lu->nnzFactor() << " in L+U after minimum-degree ordering\n";
                        std::cout << os.str();
                    }
                }

                //  The replay: each write point, in order, with every vessel
                //  committed to ITS state at that time.
                std::size_t nRows = runs[0].tw.size();
                for (std::size_t u = 1; u < nV; ++u) nRows = std::min(nRows, runs[u].tw.size());
                for (std::size_t u = 0; u < nV; ++u)
                    for (std::size_t k = 0; k < nRows; ++k)
                        if (runs[u].tw[k] != runs[0].tw[k])
                            throw std::logic_error("choupoBatch: vessels '" + odeUnits[0].name + "' and '"
                                + odeUnits[u].name + "' recorded different write points; the independent"
                                " integration must put every vessel on the same output grid (engine defect)");
                //  A vessel that failed is written up to the last time EVERY
                //  vessel had passed (what the coupled sweep wrote before its
                //  failure), then its error, the FIRST in time, is thrown.
                for (std::size_t k = 0; k < nRows; ++k)
                {
                    const scalar tw = runs[0].tw[k];
                    for (std::size_t u = 0; u < nV; ++u) odeUnits[u].commit(runs[u].y[k]);
                    routeDischarges(tw);
                    noteAdvanced(tw);
                    writeSnapshot(tw);
                    if (verbosity >= 3) echoLine(tw);
                    nextWrite = advanceWrite(nextWrite);
                }
                std::size_t failIdx = nV;
                for (std::size_t u = 0; u < nV; ++u)
                    if (runs[u].error && (failIdx == nV || runs[u].tReached < runs[failIdx].tReached))
                        failIdx = u;
                if (failIdx < nV) std::rethrow_exception(runs[failIdx].error);
                for (std::size_t u = 0; u < nV; ++u) odeUnits[u].commit(runs[u].yEnd);
            }
            else if (!odeUnits.empty())
            {
                //  Dense output (free stepping only): called by advance() with
                //  the units already committed to the ACCEPTED state at tEnd.
                //  Every write point strictly inside the step and short of the
                //  interval's end (which the code below writes from the
                //  committed state, as always) is interpolated, written, and
                //  the accepted state restored.
                std::vector<sVector> yPrev, fPrev;
                bool fPrevValid = false;
                if (freeStep)
                    for (const auto& ou : odeUnits) yPrev.push_back(ou.pack());
                const solver::AdaptiveTimeStepper::StepCallback dense =
                    !freeStep ? solver::AdaptiveTimeStepper::StepCallback{}
                    : solver::AdaptiveTimeStepper::StepCallback(
                        [&](scalar tEnd, scalar hTaken)
                {
                    const scalar tol   = 1.0e-9 * writeInterval;
                    const scalar tPrev = tEnd - hTaken;
                    std::vector<sVector> yNew, fNew;
                    for (const auto& ou : odeUnits) yNew.push_back(ou.pack());
                    //  C477: the ignition trackers, from the integrator's dense output
                    for (int k = 1; k < IgnitionTracker::kSubSamples; ++k)
                    {
                        std::vector<sVector> sub;
                        if (!stepper.denseAt(static_cast<scalar>(k) / IgnitionTracker::kSubSamples, sub)) break;
                        for (std::size_t u = 0; u < odeUnits.size(); ++u)
                            if (units[odeToUnit[u]]->type() == "batchReactor")
                            {
                                ign[odeToUnit[u]].hasDense = true;
                                ign[odeToUnit[u]].feed(tPrev + hTaken * k / IgnitionTracker::kSubSamples,
                                                       sub[u].back());
                            }
                    }
                    for (std::size_t u = 0; u < odeUnits.size(); ++u)
                        if (units[odeToUnit[u]]->type() == "batchReactor")
                            ign[odeToUnit[u]].feed(tEnd, yNew[u].back());
                    //  Route integrals: Simpson (4 intervals) on the dense output over
                    //  [tPrev, tPrev + sEnd h], the rates at the packed states of vessel u.
                    auto routeStepIntegral = [&](std::size_t u, scalar sEnd) -> std::vector<scalar>
                    {
                        BatchUnitOperation* up = units[odeToUnit[u]].get();
                        std::vector<std::vector<scalar>> r;
                        for (int k = 0; k <= 4; ++k)
                        {
                            const scalar sk = sEnd * k / 4.0;
                            sVector y;
                            if (k == 0) y = yPrev[u];
                            else if (k == 4 && sEnd >= 1.0 - 1.0e-12) y = yNew[u];
                            else
                            {
                                std::vector<sVector> own;
                                if (!stepper.denseAt(sk, own))
                                    throw std::runtime_error("choupoBatch: `routeIntegral` needs the"
                                        " integrator's dense output (Rosenbrock23, Rodas4 or seulex),"
                                        " and this vessel's integrator gives none");
                                y = own[u];
                            }
                            r.push_back(up->routeRates(y));
                        }
                        std::vector<scalar> I(r[0].size(), 0.0);
                        for (std::size_t q = 0; q < I.size(); ++q)
                            I[q] = hTaken * sEnd / 12.0
                                 * (r[0][q] + 4.0 * r[1][q] + 2.0 * r[2][q] + 4.0 * r[3][q] + r[4][q]);
                        return I;
                    };
                    bool interpolated = false;
                    while (nextWrite < tNext - tol && nextWrite <= tEnd + tol)
                    {
                        const scalar tw = nextWrite;
                        const bool exact = tw >= tEnd - tol;
                        const scalar s  = exact ? 1.0 : (tw - tPrev) / hTaken;
                        //  The integrator's OWN dense output of this step (C473
                        //  h) where it has one; else the cubic Hermite.
                        std::vector<sVector> own;
                        const bool haveOwn = !exact && stepper.denseAt(s, own);
                        if (!exact && !haveOwn && fNew.empty())
                        {
                            if (!fPrevValid)
                            {
                                fPrev.clear();
                                for (std::size_t u = 0; u < odeUnits.size(); ++u)
                                    fPrev.push_back(odeUnits[u].derivative(yPrev[u]));
                            }
                            for (std::size_t u = 0; u < odeUnits.size(); ++u)
                                fNew.push_back(odeUnits[u].derivative(yNew[u]));
                        }
                        const scalar s2 = s * s, s3 = s2 * s;
                        const scalar h00 = 2.0 * s3 - 3.0 * s2 + 1.0;
                        const scalar h10 = s3 - 2.0 * s2 + s;
                        const scalar h01 = -2.0 * s3 + 3.0 * s2;
                        const scalar h11 = s3 - s2;
                        for (std::size_t u = 0; u < odeUnits.size(); ++u)
                        {
                            sVector yw = yNew[u];
                            if (!exact)
                            {
                                //  The cubic Hermite of the WHOLE vector: every
                                //  linear invariant of the network (each
                                //  element's atoms) is carried exactly, since
                                //  a . f = 0 at both ends.  If any species row
                                //  comes out negative the whole vector takes the
                                //  straight line between the ends instead:
                                //  positive and, being a convex combination of
                                //  two states with the same atoms, conserving
                                //  too.
                                bool negative = false;
                                for (std::size_t i = 0; i < yw.size(); ++i)
                                {
                                    yw[i] = haveOwn ? own[u][i]
                                          : h00 * yPrev[u][i] + h10 * hTaken * fPrev[u][i]
                                          + h01 * yNew[u][i]  + h11 * hTaken * fNew[u][i];
                                    if (i < odeUnits[u].nPositive && yw[i] < 0.0)
                                        negative = true;
                                }
                                ++coupledInterp;
                                if (negative)
                                {
                                    ++coupledStraight;
                                    for (std::size_t i = 0; i < yw.size(); ++i)
                                        yw[i] = (1.0 - s) * yPrev[u][i] + s * yNew[u][i];
                                }
                            }
                            odeUnits[u].commit(yw);
                            if (anyRoute && units[odeToUnit[u]]->hasRouteIntegral())
                            {
                                auto part = routeStepIntegral(u, s);
                                for (std::size_t q = 0; q < part.size(); ++q)
                                    part[q] += routeA[odeToUnit[u]][q];
                                units[odeToUnit[u]]->setRouteCumulative(part);
                            }
                        }
                        interpolated = interpolated || !exact;
                        routeDischarges(tw);
                        noteAdvanced(tw);
                        writeSnapshot(tw);
                        if (verbosity >= 3) echoLine(tw);
                        nextWrite = advanceWrite(nextWrite);
                    }
                    if (interpolated)
                        for (std::size_t u = 0; u < odeUnits.size(); ++u)
                            odeUnits[u].commit(yNew[u]);
                    //  the route totals at the accepted step end
                    if (anyRoute)
                        for (std::size_t u = 0; u < odeUnits.size(); ++u)
                            if (units[odeToUnit[u]]->hasRouteIntegral())
                            {
                                const auto full = routeStepIntegral(u, 1.0);
                                for (std::size_t q = 0; q < full.size(); ++q)
                                    routeA[odeToUnit[u]][q] += full[q];
                                units[odeToUnit[u]]->setRouteCumulative(routeA[odeToUnit[u]]);
                            }
                    // The accepted state ends this step and starts the next.
                    yPrev = yNew;
                    if (!fNew.empty()) { fPrev = fNew; fPrevValid = true; }
                    else fPrevValid = false;
                });
                if (watching())
                {
                    //  A pending `when`: the interval ends where the first of
                    //  them starts to hold, if that is before tNext.
                    scalar tol = std::numeric_limits<scalar>::infinity();
                    for (const auto& c : condEvents)
                        if (!c.fired) tol = std::min(tol, c.tolerance);
                    const auto margin = [&]
                    {
                        scalar g = -std::numeric_limits<scalar>::infinity();
                        for (const auto& c : condEvents)
                            if (!c.fired) g = std::max(g, condMargin(c.when));
                        return g;
                    };
                    const auto ev = solver::advanceToEvent(stepper, odeUnits, t, tNext,
                                                           tol, margin, onStep);
                    if (ev.found)
                    {
                        tNext = ev.t;
                        if (verbosity >= 1)
                        {
                            std::ostringstream o;
                            o << "  [event] ";
                            bool first = true;
                            for (const auto& c : condEvents)
                                if (!c.fired && condTrue(c.when))
                                {
                                    o << (first ? "" : "; ") << whenDesc(c.when);
                                    first = false;
                                }
                            o << "  -- LOCATED at t = " << std::setprecision(10) << ev.t
                              << " s, at most " << std::setprecision(3) << ev.width
                              << " s late (" << ev.trials << " trial integrations)\n";
                            std::cout << o.str();
                        }
                    }
                }
                else
                    stepper.advance(odeUnits, t, tNext, onStep, dense);
                //  The analytic-Jacobian audits of this interval, announced
                //  (the first at verbosity >= 1, the rest at >= 3).
                const auto& aj = stepper.analyticAudit();
                const auto label = [&odeUnits](std::size_t i) -> std::string
                {
                    for (const auto& u : odeUnits)
                    {
                        const std::size_t rows = u.pack().size();
                        if (i < rows) return u.rowLabel(i) + " of '" + u.name + "'";
                        i -= rows;
                    }
                    return "row " + std::to_string(i);
                };
                for (; jacAnnounced < aj.audits.size(); ++jacAnnounced)
                {
                    const auto& a = aj.audits[jacAnnounced];
                    if (verbosity < (jacAnnounced == 0 ? 1 : 3)) continue;
                    std::ostringstream os;
                    os << "  [jacobian] adaptive sweep: analytic Jacobian #" << a.jacobian
                       << " AUDITED at t = " << std::scientific << std::setprecision(4) << a.t
                       << " s: worst column d(" << label(a.row) << ")/d(" << label(a.col) << ") "
                       << std::setprecision(3) << a.worst
                       << " of the column's scale from the finite difference (tolerance "
                       << aj.tolerance << ")\n";
                    if (jacAnnounced == 0)
                        os << "             the sweep's Jacobian is ANALYTIC (every unit supplies"
                              " one), block-diagonal over the units; audited"
                              " against the dense finite difference at analytic Jacobians 1, 2,"
                              " 4, 8, ...; a column above the tolerance refuses the run\n";
                    if (jacAnnounced == 0 && aj.sparse && aj.lu)
                        os << "             W = I - h d J is factored SPARSE on the vessel pattern (the union of the vessels' patterns when there are several): "
                           << aj.pattern->n << " rows, " << aj.lu->nnzPattern() << " entries, "
                           << aj.lu->nnzFactor() << " in L+U after minimum-degree ordering\n";
                    std::cout << os.str();
                }
            }

            t = tNext;
            routeDischarges(t);
            lastInstant_ = lastInstant_ || endIsDue(t, 1.0e-9);
            noteAdvanced(t);
            captureCycleBoundary(t);
            fireDueEvents(t, 1.0e-9);

            if (t >= nextWrite - 1.0e-9 || t >= endTime - 1.0e-12 || recipeEnded)
            {
                writeSnapshot(t);
                if (verbosity >= 3) echoLine(t);
                nextWrite = advanceWrite(nextWrite);
            }
        }
        if (coupledStraight > 0)
            std::cerr << "  [dense] " << coupledStraight << " of " << coupledInterp
                      << " interpolated vessel rows took the straight line between the step's ends"
                         " (the dense output would have driven a species row negative)\n";
    }

    csv.close();
    std::cout << "\nTrajectory written: trajectory.csv\n";

    //  What the recipe asked for and the run did not reach.  An `end` that never
    //  came leaves t_end = endTime, which is then NOT the time to the target.
    for (const auto& c : condEvents)
        if (!c.fired)
            std::cout << (endsCampaign(c.dict) && !recipeEnded ? "  WARNING  " : "  ")
                      << "[recipe] never happened: " << whenDesc(c.when) << ", action "
                      << c.dict->lookupWord("action")
                      << (recipeEnded ? "  (the campaign had ended)\n"
                          : endsCampaign(c.dict)
                              ? "  -- the run stopped at endTime, so t_end is not the"
                                " time to that target\n"
                              : "\n");
    if (recipeEnded && nextEvent < events.size())
        std::cout << "  [recipe] " << (events.size() - nextEvent)
                  << " timed event(s) were due after the end of the campaign and did"
                     " not act\n";

    // ---- Final state summary ----------------------------------------
    // ---- ignition delay (time of max dT/dt on the write grid) ----------
    // Reported whenever a unit's temperature rose by > 200 K -- the
    // shock-tube convention nearest to the pressure/temperature-rise tangent
    // criterion used by the experiments (Slack 1977; O Conaire 2004).
    for (std::size_t u = 0; u < units.size(); ++u)
    {
        const auto& tr = tempTrace[u];
        if (ign[u].publishes())
        {
            //  C477: the dense-output value, published as the KPI tauIgnition
            std::cout << "\n  Ignition delay, " << units[u]->name()
                      << ":  tau_ign (max dT/dt) = " << std::scientific
                      << std::setprecision(3) << ign[u].tBest << " s   (from the integrator's dense output, "
                      << ign[u].samples << " samples, T rose " << std::fixed << std::setprecision(0)
                      << ign[u].rise() << " K; no longer the write grid; published as the KPI"
                         " tauIgnition)\n";
            continue;
        }
        if (tr.size() < 3 || (tr.back().second - tr.front().second) < 200.0)
            continue;
        scalar best = 0.0, tIgn = 0.0;
        for (std::size_t k = 1; k < tr.size(); ++k)
        {
            const scalar dt = tr[k].first - tr[k-1].first;
            if (dt <= 0) continue;
            const scalar d = (tr[k].second - tr[k-1].second) / dt;
            if (d > best) { best = d; tIgn = tr[k].first; }
        }
        std::cout << "\n  Ignition delay, " << units[u]->name()
                  << ":  tau_ign (max dT/dt) = " << std::scientific
                  << std::setprecision(3) << tIgn << " s   (grid resolution "
                      << (tr[1].first - tr[0].first) << " s; the WRITE GRID value -- this path has no dense"
                         " output, so it is not published as a KPI)\n";
    }

    std::cout << "\n=========================  Final state at t = " << t << " s  ===\n";
    for (const auto& unit : units)
    {
        const auto& s = unit->state();
        const scalar nTot = s.totalMoles();
        std::cout << "  Unit: " << unit->name() << "  (" << unit->type() << ")\n"
                  << std::defaultfloat << std::setprecision(4)
                  << "    T = " << s.T << " K   P = " << (s.P * 1.0e-5)
                  << " bar   V = " << s.V << " m³\n"
                  << "    Total moles = " << nTot << " kmol\n"
                  << "    Composition (mole fractions):\n";
        for (std::size_t i = 0; i < thermo.n(); ++i)
        {
            const scalar x = (nTot > 0) ? s.n[i] / nTot : 0.0;
            std::cout << "      " << std::left << std::setw(14)
                      << thermo.comp(i).name() << std::right << std::fixed
                      << std::setprecision(6) << x << "\n";
        }
    }
    std::cout << "==================================================\n";

    // ---- Golden-master emission -------------------------------------
    //  The forum lesson (fitNRTL01, chi^2 100x off with nothing red): a case
    //  without a numerical referee can break in silence.  The FINAL state of
    //  every vessel becomes the result JSON's per-unit KPI block, so
    //  `runTests --record` pins it like any steady case -- trajectories stay
    //  in trajectory.csv; the golden guards where they END.
    {
        SimulationResult result;
        result.converged = true;
        //  The component set this run loaded, on the same terms as every
        //  other binary that emits a SimulationResult (result/
        //  ComponentIdentity).  Without it the emitted `components` array
        //  was EMPTY and no molar mass reached any reader, so a batch result
        //  could be read only in the engine's molar units -- and an absent
        //  map is indistinguishable from a package that carries none.
        stampComponentIdentity(result, thermo);
        for (const auto& unit : units)
        {
            auto& k = result.kpis[unit->name()];
            const auto& st = unit->state();
            k["t_end"]            = t;
            k["T_final"]          = st.T;
            k["P_final"]          = st.P;
            k["totalMoles_final"] = st.totalMoles();
            for (std::size_t i = 0; i < thermo.n(); ++i)
                k["n_" + thermo.comp(i).name() + "_final"] = st.n[i];
            for (const auto& [key, v] : unit->kpis())
                k[key] = v;                     // unit-specific verdicts (rectifier x_D, R, D)
            {
                const std::size_t ui = static_cast<std::size_t>(&unit - &units[0]);
                if (ign[ui].publishes())
                {
                    k["tauIgnition"] = ign[ui].tBest;     // C477: the dense-output delay [s]
                    result.kpiUnits[unit->name()]["tauIgnition"] = "s";
                }
                if (unit->hasRouteIntegral())
                {
                    //  the closure of the quadrature: what the routes (and `other`) add up to
                    //  against what the vessel's inventory of the species actually gained
                    const auto ex = unit->trajectoryExtras();
                    const std::size_t sp = static_cast<std::size_t>(unit->routeSpecies());
                    const scalar formed = ex.back().second;
                    const scalar dn = st.n[sp] - routeN0[ui];
                    k["cum" + thermo.comp(sp).name() + "_closure_kmol"] = formed - dn;
                    std::cout << "\n  [routes] " << unit->name() << ": net " << thermo.comp(sp).name()
                              << " formed by route [kmol]:";
                    for (std::size_t q = 0; q + 1 < ex.size(); ++q)
                        std::cout << "  " << ex[q].first.substr(ex[q].first.find('_') + 1) << " "
                                  << std::scientific << std::setprecision(4) << ex[q].second;
                    std::cout << "\n           closure: sum of routes " << std::scientific
                              << std::setprecision(6) << formed << " against the inventory's own change "
                              << dn << " kmol (difference " << formed - dn
                              << ", the quadrature error)\n";
                }
            }
            for (const auto& ev : unit->statusEvents())
                timeline.push_back(ev);         // qualitative state changes
        }
        // ---- Timeline: the MATERIAL rows are DERIVED from the ledger ----
        //  (forum #99-P0: two parallel writes drift; the ledger is canonical.
        //  setParameter/status rows are not material and stay direct.)
        {
            std::size_t d = 0;
            for (const auto& tr : transfers)
            {
                //  feedAmendment rows were timelined at fire time (they
                //  carry the trigger + the unit's own why-text there).
                if (tr.kind == "feedAmendment") continue;
                std::ostringstream det;
                scalar nTot = 0.0;
                for (const auto& [c, v] : tr.dn) nTot += v;
                if (tr.kind == "discrete")
                {
                    det << "TRANSFER " << nTot << " kmol " << tr.from
                        << " -> " << tr.to;
                    timeline.push_back({ tr.tEnd, "recipe", "transfer",
                        det.str(),
                        d < transferTriggers.size() ? transferTriggers[d] : "",
                        tr.from, tr.to });
                    ++d;
                }
                else
                {
                    det << (tr.kind == "external" ? "EXTERNAL OUTLET "
                                                  : "CONTINUOUS ")
                        << nTot << " kmol " << tr.from << " -> " << tr.to
                        << " over [" << tr.tStart << ", " << tr.tEnd << "] s";
                    // The trigger names WHY this edge exists.  It used to be
                    // the empty string, so the JSON said one recipe action
                    // happened while the timeline carried two -- and the
                    // second gave no mechanism.  A continuous edge is driven
                    // by the unit's own declaration, not by a recipe event.
                    timeline.push_back({ tr.tStart, "recipe",
                        tr.kind == "external" ? "externalOutlet"
                                              : "dischargeTo",
                        det.str(),
                        tr.kind == "external"
                            ? "unrouted product (no dischargeTo declared)"
                            : "unit declaration: dischargeTo " + tr.to,
                        tr.from, tr.to, tr.tEnd });
                }
            }
        }

        // ---- Campaign mass balance (forum #88) --------------------------
        //  Per-component moles can legitimately change (reactions); MASS in
        //  kg cannot.  Closure is |m_final - m_0| / m_0 -- a transfer bug, a
        //  phase the inventory hook misses, or a stoichiometry*MW error all
        //  go RED here.
        {
            sVector inventoryF(thermo.n(), 0.0);
            for (const auto& u : units)
            {
                const sVector inv = u->materialInventory();
                for (std::size_t i = 0; i < thermo.n() && i < inv.size(); ++i)
                    inventoryF[i] += inv[i];
            }
        // ---- A6: the CSS verdict, tri-state and DECLARED ----------------
        //  CONVERGED when the relative change between the last two cycle
        //  boundaries falls below a tolerance the CASE declares; NOT-YET
        //  with the measured value otherwise; UNAVAILABLE when no cycles
        //  were declared.  The engine never invents the tolerance: whether
        //  a bed "has converged" is a modelling judgement, not a default.
            if (cycleCount >= 2 && cycleSnaps.size() >= 2)
            {
                auto& ck2 = result.kpis["campaign"];
                //  ONE norm, the same the stopping test used -- see
                //  cssRelativeChange above.  Recomputing it here with its own
                //  loop is exactly the duplication this feature exists to detect
                //  in a bed, and it would be free to drift.
                const scalar worst = cssRelativeChange();
                const std::string& worstUnit = cssWorstUnit;
                ck2["css_relative_change"] = worst;
                ck2["css_cycles_completed"] = static_cast<scalar>(cycleSnaps.size());
                auto cy2 = flowsheetDict->subDict("cycle");
                if (cy2->found("cssTolerance"))
                {
                    const scalar tol = cy2->lookupScalar("cssTolerance");
                    if (tol <= 0.0)
                        throw std::runtime_error("cycle.cssTolerance must be > 0");
                    ck2["css_tolerance"] = tol;
                    ck2["css_converged"] = (worst <= tol) ? 1.0 : 0.0;
                    if (untilCSS)
                    {
                        //  `repeat untilCSS;` asked a question; the run must say
                        //  which answer it got.  Reaching the cap WITHOUT
                        //  converging is not a crash -- the trajectory is a
                        //  physically valid campaign and every other KPI in it is
                        //  real -- but it means the case's own question went
                        //  unanswered, so it is published and announced rather
                        //  than left to be inferred from a short run.
                        ck2["css_stopped_at_cap"] = cssStopped ? 0.0 : 1.0;
                        ck2["css_cycles_run"] =
                            static_cast<scalar>(cssStopped ? cssStoppedAtCycle
                                                           : cycleSnaps.size());
                        if (!cssStopped && verbosity >= 1)
                            std::cout << "[cycle] `repeat untilCSS;` ran its full"
                                         " declared cap of " << cycleCount
                                      << " cycle(s) WITHOUT reaching the"
                                         " tolerance -- the campaign is valid and"
                                         " its KPIs are real, but the question the"
                                         " case asked (where is the cyclic steady"
                                         " state?) is UNANSWERED.  Raise"
                                         " maxCycles, or accept that this bed does"
                                         " not settle at this tolerance.\n";
                    }
                    if (verbosity >= 1)
                        std::cout << "[cycle] CSS " << (worst <= tol
                                ? "CONVERGED" : "NOT YET CONVERGED")
                                  << ": ||x_k - x_(k-1)||/||x_k|| = "
                                  << std::scientific << worst << std::fixed
                                  << " vs the case's declared tolerance " << tol
                                  << " (worst unit '" << worstUnit << "', over "
                                  << cycleSnaps.size() << " cycle boundaries)\n";
                }
                else if (verbosity >= 1)
                    std::cout << "[cycle] CSS verdict UNAVAILABLE -- the cycle"
                                 " ran and the change between the last two"
                                 " boundaries is " << std::scientific << worst
                              << std::fixed << " (worst unit '" << worstUnit
                              << "'), but no `cssTolerance` is declared and the"
                                 " engine does not invent one: whether that is"
                                 " converged is the case's judgement.\n";
            }
            else if (cycleCount > 0 && verbosity >= 1)
                std::cout << "[cycle] CSS verdict UNAVAILABLE -- a verdict needs"
                             " at least TWO completed cycle boundaries to compare"
                             " (declared " << cycleCount << ", captured "
                          << cycleSnaps.size() << ").\n";

            auto& ck = result.kpis["campaign"];
            //  1: t_end is the instant the recipe's `end` was reached.
            //  0: it was declared and never came; t_end is endTime.
            if (endDeclared) ck["ended_by_recipe"] = recipeEnded ? 1.0 : 0.0;
            scalar m0 = 0.0, mF = 0.0, mOut = 0.0;
            scalar mAmendIn = 0.0, mAmendOut = 0.0;
            for (std::size_t i = 0; i < thermo.n(); ++i)
            {
                m0  += inventory0[i] * thermo.comp(i).MW();
                mF  += inventoryF[i] * thermo.comp(i).MW();
                if (i < externalOut.size())
                    mOut += externalOut[i] * thermo.comp(i).MW();
                if (i < amendIn.size())
                    mAmendIn  += amendIn[i]  * thermo.comp(i).MW();
                if (i < amendOut.size())
                    mAmendOut += amendOut[i] * thermo.comp(i).MW();
            }
            // Robust closure (forum #99-P1): absolute residual normalised by
            // a robust scale -- mass created from an EMPTY initial inventory
            // can never read as closed.  Datum amendments (A5) enter as the
            // ledgered records they are: matter drawn from the boundary
            // joins the initial side, matter returned to it joins the final
            // side.
            const scalar residual_kg =
                std::abs(mF + mOut + mAmendOut - m0 - mAmendIn);
            const scalar scale_kg    = std::max({ m0 + mAmendIn,
                                                  mF + mOut + mAmendOut,
                                                  1.0e-12 });
            const scalar rel         = residual_kg / scale_kg;
            ck["mass_kg_initial"]      = m0;
            ck["mass_kg_final"]        = mF;
            ck["mass_kg_external_out"] = mOut;
            for (const auto& [kd, kg] : namedInKg)
                ck["mass_kg_stream_in_" + kd] = kg;
            for (const auto& [kd, kg] : namedOutKg)
                ck["mass_kg_stream_out_" + kd] = kg;
            if (!amendIn.empty() || !amendOut.empty())
            {
                ck["mass_kg_amend_in"]  = mAmendIn;
                ck["mass_kg_amend_out"] = mAmendOut;
            }
            // Molar totals are INFORMATIVE only: total moles are NOT a
            // conserved quantity in a reacting campaign (the laws are mass
            // and elements) -- the GUI shows them without a closure claim.
            {
                scalar n0 = 0.0, nF = 0.0, nOut = 0.0;
                for (std::size_t i = 0; i < thermo.n(); ++i)
                {
                    n0 += inventory0[i];
                    nF += inventoryF[i];
                    if (i < externalOut.size()) nOut += externalOut[i];
                }
                ck["moles_kmol_initial"]      = n0;
                ck["moles_kmol_final"]        = nF;
                ck["moles_kmol_external_out"] = nOut;
                if (!amendIn.empty() || !amendOut.empty())
                {
                    scalar nAIn = 0.0, nAOut = 0.0;
                    for (auto v : amendIn)  nAIn  += v;
                    for (auto v : amendOut) nAOut += v;
                    ck["moles_kmol_amend_in"]  = nAIn;
                    ck["moles_kmol_amend_out"] = nAOut;
                }
            }
            ck["mass_residual_kg"]     = residual_kg;
            ck["mass_closure_rel"]     = rel;
            ck["transfers_logged"]     = static_cast<scalar>(transfers.size());
            // Ledger H-validity census (forum #101): the energy balance can
            // only ever integrate records whose per-package enthalpy history
            // is intact, so the split is a first-class campaign verdict.
            std::size_t nHValid = 0;
            for (const auto& tr : transfers)
                if (tr.H_valid) ++nHValid;
            ck["transfers_H_valid"]   = static_cast<scalar>(nHValid);
            ck["transfers_H_invalid"] =
                static_cast<scalar>(transfers.size() - nHValid);

            // Per-ELEMENT closure (reactions conserve elements, not moles;
            // total mass can close over a chemically WRONG stoichiometry).
            // Formulas parse as Element[count] runs; an unparseable formula
            // names itself and withholds the elemental claim (never silent).
            //  THE shared parser (src/thermo/ElementComposition) validates
            //  against the real periodic table and reads the full grammar
            //  (groups, hydrates, ionic charge, D/T isotopes): a lumped toy
            //  species whose "formula" is A/B/X is NOT an element and must
            //  not fabricate an elemental claim.
            //  Resolution is per COMPONENT (formula first, then a declared
            //  elementalComposition{}): unavailable withholds the claim;
            //  PARTIAL (declared with unaccounted mass) keeps the declared
            //  elements usable but the campaign never stamps a complete
            //  elemental closure -- the verdict falls back to mass.
            std::map<std::string, std::string> parseReason;
            std::vector<std::pair<std::string, scalar>> partialSpecies;
            // ONE resolution per component, cached -- residual and inventory
            // consume the same truth.  PARTIAL is a property of the
            // ACCOUNTED set only: it is collected below from the components
            // that actually participate (inventory / external-out /
            // declared residual), exactly like the UNAVAILABLE filter -- an
            // absent component can never withdraw the seal of a balance
            // that does not contain it.
            std::vector<ElementalResolution> elemRes(thermo.n());
            std::set<std::size_t> partialRelevant;
            for (std::size_t ci = 0; ci < thermo.n(); ++ci)
            {
                elemRes[ci] = elementalCompositionOf(thermo.comp(ci));
                if (elemRes[ci].completeness
                    == ElementalResolution::Completeness::unavailable)
                    parseReason[thermo.comp(ci).formula()] =
                        elemRes[ci].reason;
            }
            auto markPartial = [&](std::size_t ci)
            {
                if (elemRes[ci].completeness
                    == ElementalResolution::Completeness::partial)
                    partialRelevant.insert(ci);
            };
            auto atomsOf = [&](std::size_t ci)
                -> const std::map<std::string, scalar>&
            {
                static const std::map<std::string, scalar> kEmpty;
                return elemRes[ci].completeness
                    == ElementalResolution::Completeness::unavailable
                    ? kEmpty : elemRes[ci].atoms;
            };
            std::vector<std::string> unparsed;
            std::map<std::string, scalar> elem0, elemF;
            //  NO declared-residual discount exists (C258, 2026-11-09): a
            //  modelling assumption that creates or destroys matter is booked
            //  as a NAMED STREAM (DatumAmendment::named, an unrouted outlet),
            //  so the balances below close on their own and are judged raw.
            for (std::size_t i = 0; i < thermo.n(); ++i)
            {
                const scalar aIn  = (i < amendIn.size())  ? amendIn[i]  : 0.0;
                const scalar aOut = (i < amendOut.size()) ? amendOut[i] : 0.0;
                const scalar present = inventory0[i] + inventoryF[i]
                    + (i < externalOut.size() ? externalOut[i] : 0.0)
                    + aIn + aOut;
                if (present == 0.0) continue;
                markPartial(i);
                const auto el = atomsOf(i);
                if (el.empty())
                {
                    const auto& fr = thermo.comp(i).formula();
                    unparsed.push_back(thermo.comp(i).name()
                        + (parseReason.count(fr)
                            ? " (" + parseReason.at(fr) + ")" : ""));
                    continue;
                }
                for (const auto& [sym, na] : el)
                {
                    //  amendments enter like the mass closure: drawn-in
                    //  matter on the initial side, returned matter on the
                    //  final side (both are ledgered records).
                    elem0[sym] += na * (inventory0[i] + aIn);
                    elemF[sym] += na * (inventoryF[i] + aOut
                        + (i < externalOut.size() ? externalOut[i] : 0.0));
                }
            }
            scalar elemWorst = 0.0;
            //  CI-00b (2026-11-13): A FLOOR NEVER DECIDES A VERDICT.  An
            //  element whose total is not above what the campaign's own
            //  arithmetic resolves -- machine epsilon times the campaign's
            //  total atoms, the size of the round-off any row of the state
            //  carries -- has no relative closure: its absolute residual is
            //  published (kmol of atoms) and printed, and it stays out of
            //  element_worst_closure_rel.  (It used to divide by a floor of
            //  1e-15 kmol, so 7e-22 kmol of a round-off species read as an
            //  oxygen closure of 1.4e-6 and a correct run was NON-CONVERGED.)
            std::vector<std::pair<std::string, scalar>> belowResolution;
            scalar elemResolution = 0.0;
            if (unparsed.empty())
            {
                scalar atomsTotal = 0.0;
                for (const auto& [sym, a0] : elem0)
                    atomsTotal += std::max(a0, elemF[sym]);
                elemResolution =
                    std::numeric_limits<scalar>::epsilon() * atomsTotal;
                for (const auto& [sym, a0] : elem0)
                {
                    const scalar aF = elemF[sym];
                    if (!(std::max(a0, aF) > elemResolution))
                    {
                        ck["element_" + sym + "_residual_kmolatom"] = aF - a0;
                        belowResolution.emplace_back(sym, aF - a0);
                        continue;
                    }
                    //  max(a0, aF) > resolution > 0 here: no floor needed.
                    const scalar r  = std::abs(aF - a0) / std::max(a0, aF);
                    ck["element_" + sym + "_closure_rel"] = r;   // RAW, shown
                    elemWorst = std::max(elemWorst, r);
                }
                if (!belowResolution.empty() && verbosity >= 1)
                {
                    std::cout << "[campaign] element(s) below the campaign's"
                                 " resolution (total not above eps x "
                              << std::scientific << elemResolution
                                 / std::numeric_limits<scalar>::epsilon()
                              << " kmol of atoms = " << elemResolution
                              << " kmol):";
                    for (const auto& [sym, res] : belowResolution)
                        std::cout << " " << sym << " (residual " << res
                                  << " kmol)";
                    std::cout << std::fixed << " -- no relative closure, not"
                                 " in the worst element, not in the verdict.\n";
                }
                ck["element_worst_closure_rel"] = elemWorst;
                for (const auto ci : partialRelevant)
                    partialSpecies.emplace_back(thermo.comp(ci).name(),
                        elemRes[ci].unaccountedMassFraction);
                if (!partialSpecies.empty())
                {
                    ck["element_balance_partial"] = 1.0;
                    if (verbosity >= 1)
                    {
                        std::cout << "[campaign] elemental balance PARTIAL"
                                     " -- declared compositions carry"
                                     " unaccounted mass:";
                        for (const auto& [nm3, un] : partialSpecies)
                            std::cout << " " << nm3 << " (" << un
                                      << " kg/kg)";
                        std::cout << "  -- no complete elemental closure is"
                                     " stamped; the verdict rides the"
                                     " DECLARED elements only.\n";
                    }
                }
            }
            else if (verbosity >= 1)
            {
                std::cout << "[campaign] elemental balance UNAVAILABLE -- "
                             "unparseable formula on: ";
                for (const auto& u2 : unparsed) std::cout << u2 << " ";
                std::cout << "\n";
            }

            // A genuine leak is a FAILURE, not a log line (forum #99-P1):
            // the run reports non-convergence and exits nonzero.
            //  The TRUE invariant of a reacting campaign is the ELEMENTS
            //  (they close at 1e-15 here); total mass is only as consistent
            //  as the catalogue's Sum(nu*MW) = 0, and curated MWs from mixed
            //  sources drift at ~1e-5 (found live on wgs/ignition: elements
            //  1e-15, mass 1.8e-5 -- a curation note, not a leak).  Verdict:
            //  elements when available; mass only when they are not.
            constexpr scalar tolClosure = 1.0e-6;
            //  PARTIAL keeps the ELEMENTAL verdict on the declared atoms:
            //  they are real conservation constraints, and falling back to
            //  raw mass at 1e-6 would flag the documented catalogue MW
            //  drift (~1e-5) as a leak in the same breath as the printed
            //  "curation note, not a leak".  The unaccounted fraction is
            //  DECLARED unverifiable -- that is exactly what the PARTIAL
            //  stamp communicates.
            const bool leak = unparsed.empty()
                ? (elemWorst > tolClosure)
                : (rel > tolClosure);
            if (unparsed.empty() && elemWorst <= tolClosure
                && rel > tolClosure && verbosity >= 1)
                std::cout << "[campaign] NOTE: total mass drifts "
                          << std::scientific << rel << std::fixed
                          << " while every element closes -- the catalogue MWs"
                             " are inconsistent with the stoichiometry at that"
                             " level (Sum(nu*MW) != 0); a curation note, not a"
                             " leak.\n";
            if (leak) result.converged = false;
            //  C736 S0: the decision JUST ACTED ON, stamped for the one verdict
            //  writer.  Elements judge when every species parses; mass judges
            //  only when they cannot; band 1e-6 relative either way.
            {
                std::ostringstream sc; sc << std::scientific << std::setprecision(3);
                reporting::LawDecision dm, de;
                dm.law = "mass"; de.law = "elements";
                dm.severity = de.severity = "GROSS";
                dm.binary = de.binary = "choupoBatch";
                dm.band = de.band = "1e-6 relative";
                dm.scope = de.scope = "campaign boundary";
                if (unparsed.empty())
                {
                    sc << elemWorst;
                    de.value = sc.str();
                    de.verdict = leak ? "VIOLATES"
                               : (!partialSpecies.empty() ? "PARTIAL" : "HOLDS");
                    if (de.verdict == "PARTIAL")
                    {
                        de.reason = "PARTIAL-DATA ELEMENT";
                        de.detail = "declared compositions carry unaccounted mass; the verdict is on the declared atoms";
                    }
                    std::ostringstream sm; sm << std::scientific << std::setprecision(3) << rel;
                    dm.verdict = "NOT_JUDGED"; dm.reason = "JUDGED_BY_ELEMENTS";
                    dm.value = sm.str();
                    dm.detail = "the true invariant of a reacting campaign is the elements; total mass is judged only when they cannot be";
                }
                else
                {
                    sc << rel;
                    dm.value = sc.str();
                    dm.verdict = leak ? "VIOLATES" : "HOLDS";
                    de.verdict = "NOT_JUDGED"; de.reason = "ELEMENTS_UNPARSED";
                    de.detail = std::to_string(unparsed.size()) + " species without a parsed formula; mass judged instead";
                }
                reporting::recordLawDecision(dm);
                reporting::recordLawDecision(de);
            }
            if (verbosity >= 2 && (!amendIn.empty() || !amendOut.empty()))
                std::cout << "\n[campaign] datum amendments (A5 feed"
                             " switching): drawn from the boundary "
                          << mAmendIn << " kg, returned to it " << mAmendOut
                          << " kg -- ledgered feedAmendment records, read"
                             " by the closures below (never discounted"
                             " silently).";
            if (verbosity >= 2)
                //  THE PRINTED EQUATION IS THE ARITHMETIC THAT DECIDED.
                //  It used to omit the drawn-in and returned amendment
                //  terms, which the verdict above HAS always used -- so a
                //  campaign that draws matter from the boundary (a
                //  diafilter's make-up solvent, a fixed bed's re-declared
                //  feed) printed `m0 = mF + external` with tens of
                //  kilograms unaccounted, read as a visibly false equation,
                //  and then said "(closed)".  A reader who checks the line
                //  by eye must reach the verdict the code reached.
                std::cout << "\n[campaign] mass balance: m0 = " << m0
                          << (mAmendIn != 0.0
                                ? " + drawn-in " + fmtNum(mAmendIn) : "")
                          << " kg = mF " << mF << " + external " << mOut
                          << (mAmendOut != 0.0
                                ? " + returned " + fmtNum(mAmendOut) : "")
                          << " kg, closure " << std::scientific << rel
                          << (unparsed.empty()
                                ? ", worst element " : ", elements n/a ")
                          << (unparsed.empty() ? elemWorst : 0.0) << std::fixed
                          << (belowResolution.empty() ? ""
                                : " (" + std::to_string(belowResolution.size())
                                  + " element(s) below resolution, not in it)")
                          << (leak ? "  <-- LEAK: reported NON-CONVERGED"
                                   : "  (closed)")
                          << "\n";
        }
        //  Temporal demand samples, drained per unit alongside the record
        //  collection below; the utilities block reconciles + emits them.
        std::map<std::string,
                 std::vector<BatchUnitOperation::DemandSample>> demandByUnit;
        // ---- ENERGY ledger + campaign energy balance (phase (a),
        //      forum #98.3 as amended by #99-1..5 and gated by #101) -------
        //  Q = dH per closed constant-P segment is an EXACT state
        //  difference; the balance claims a verdict ONLY when every piece
        //  is ledgered and priceable -- otherwise it reports UNAVAILABLE
        //  naming each missing piece (never a decorative closure).
        {
            auto& ek = result.kpis["campaign"];
            std::vector<std::string> eMissing;

            for (std::size_t i = 0; i < units.size(); ++i)
            {
                auto recs = units[i]->energyRecords(t);
                std::map<std::string, scalar> kindTotal;
                std::size_t seg = 0;
                for (const auto& er : recs)
                {
                    if (er.E_valid)
                    {
                        result.kpis[unitNames[i]]
                            ["E_" + er.kind + "_seg"
                                  + std::to_string(seg) + "_kJ"] = er.E_kJ;
                        kindTotal[er.kind] += er.E_kJ;
                    }
                    else
                    {
                        eMissing.push_back("unit '" + er.unit + "': "
                            + (er.E_missing.empty() ? std::string("E invalid")
                                                    : er.E_missing.front()));
                    }
                    ++seg;
                }
                for (const auto& [kind, tot] : kindTotal)
                    result.kpis[unitNames[i]]["E_" + kind + "_total_kJ"] = tot;
                //  NAMED HEAT STREAMS (C258): the campaign publishes each
                //  one's total so the screen draws it as its own bar.
                for (const auto& er : recs)
                    if (er.named && er.E_valid)
                        ek["energy_kJ_stream_" + er.kind] += er.E_kJ;
                result.energyLedger.insert(result.energyLedger.end(),
                                           recs.begin(), recs.end());
                //  Temporal demand samples (ratified 2026-08-03): drained
                //  HERE, reconciled against the exact records below.
                for (auto& s : units[i]->takeDemandSamples())
                    demandByUnit[unitNames[i]].push_back(std::move(s));
                const std::string gap = units[i]->energyLedgerGap();
                if (!gap.empty())
                    eMissing.push_back("unit '" + unitNames[i] + "' ("
                        + units[i]->type() + "): " + gap);
            }

            std::size_t eValid = 0;
            for (const auto& er : result.energyLedger)
                if (er.E_valid) ++eValid;
            ek["energy_records_valid"]   = static_cast<scalar>(eValid);
            ek["energy_records_invalid"] =
                static_cast<scalar>(result.energyLedger.size() - eValid);

            // Gates that keep the balance honest.  Since phase (b) the
            // charge conserves H by construction (T_mix solved from
            // H-equality), so internal transfers cancel EXACTLY in the
            // vessel sum and need no gate -- what gates is each occasion a
            // charge FELL BACK to the molar-T average (announced by the
            // vessel, drained here), an EXTERNAL record whose transported
            // H could not be priced, and an instantaneous setParameter T
            // (an un-ledgered impulse until phase (e)).
            for (const auto& u2 : units)
                for (const auto& fb : u2->chargeFallbacks())
                    eMissing.push_back(fb);
            scalar Hext = 0.0;   // kJ leaving with unrouted external outlets
                                 // (+ signed datum amendments, A5)
            for (const auto& tr : transfers)
            {
                if (tr.kind != "external" && tr.kind != "feedAmendment"
                    && tr.kind != "externalIntake")
                    continue;
                //  A feedAmendment record drawn IN from the boundary
                //  carries enthalpy INTO the datum -- signed by direction.
                const scalar sgn =
                    ((tr.kind == "feedAmendment" || tr.kind == "externalIntake")
                     && tr.to != "(external boundary)") ? -1.0 : 1.0;
                if (tr.H_valid) Hext += sgn * tr.H_kJ;
                else eMissing.push_back(
                    std::string(tr.kind == "external"
                        ? "external outlet '" : "datum amendment '")
                    + tr.from + "' -> " + tr.to + ": transported H"
                    " unpriceable" + (tr.H_missing.empty() ? ""
                       : " (" + tr.H_missing.front() + ")"));
            }

            // Per-vessel dH between the campaign endpoints, each priced at
            // the vessel's OWN (T, P) with the SAME pricing the material
            // ledger uses.
            scalar dHsum = 0.0;
            scalar dHabs = 0.0;   // Sum |dH_vessel|: how much enthalpy MOVED
                                  // -- the honest scale for the closure when
                                  // the signed sum cancels to ~0 (a pure
                                  // transfer campaign must not read 0/0).
            for (std::size_t i = 0; i < units.size(); ++i)
            {
                bool okF = true;
                std::string whyF;
                const scalar HF = units[i]->vesselEnthalpy(okF, whyF);
                if (!vesselH0[i].ok)
                    eMissing.push_back("unit '" + unitNames[i]
                        + "' (initial): " + vesselH0[i].why);
                if (!okF)
                    eMissing.push_back("unit '" + unitNames[i]
                        + "' (final): " + whyF);
                if (vesselH0[i].ok && okF)
                {
                    dHsum += HF - vesselH0[i].H0;
                    dHabs += std::abs(HF - vesselH0[i].H0);
                }
            }

            if (!eMissing.empty())
            {
                // Dedup, order-preserving: a segment's reboiler+condenser
                // records legitimately share one poison reason -- name it
                // once.
                std::vector<std::string> uniq;
                for (const auto& m2 : eMissing)
                    if (std::find(uniq.begin(), uniq.end(), m2) == uniq.end())
                        uniq.push_back(m2);
                ek["energy_balance_available"] = 0.0;
                {
                    reporting::LawDecision d;
                    d.law = "energy"; d.severity = "ALARM"; d.binary = "choupoBatch";
                    d.verdict = "NOT_JUDGED"; d.reason = "ENERGY_BALANCE_UNAVAILABLE";
                    d.detail = uniq.front() + (uniq.size() > 1 ? " (+" + std::to_string(uniq.size() - 1) + " more)" : "");
                    reporting::recordLawDecision(d);
                }
                if (verbosity >= 1)
                {
                    std::cout << "[campaign] energy balance UNAVAILABLE --"
                                 " missing pieces:\n";
                    for (const auto& m2 : uniq)
                        std::cout << "    - " << m2 << "\n";
                }
            }
            else
            {
                scalar Q = 0.0;
                for (const auto& er : result.energyLedger) Q += er.E_kJ;
                // First law over the whole campaign: what the vessels
                // gained = what the jackets supplied - what left with
                // the external outlets (internal moves cancel; the
                // H-equality charge guarantees it).
                const scalar res   = dHsum + Hext - Q;
                const scalar scale = std::max({ dHabs, std::abs(Q),
                                                std::abs(Hext), 1.0e-12 });
                ek["energy_balance_available"] = 1.0;
                ek["energy_dH_vessels_kJ"]     = dHsum;
                ek["energy_Q_ledger_kJ"]       = Q;
                ek["energy_H_external_kJ"]     = Hext;
                ek["energy_residual_kJ"]       = std::abs(res);
                ek["energy_closure_rel"]       = std::abs(res) / scale;
                {
                    reporting::LawDecision d;
                    std::ostringstream sc; sc << std::scientific << std::setprecision(3) << std::abs(res) / scale;
                    d.law = "energy"; d.severity = "ALARM"; d.binary = "choupoBatch";
                    d.verdict = "NOT_JUDGED"; d.reason = "NO_BAND_IN_BATCH";
                    d.value = sc.str(); d.scope = "campaign";
                    d.detail = "the campaign energy residual is published (energy_closure_rel), no band is applied to it";
                    reporting::recordLawDecision(d);
                }
                if (verbosity >= 2)
                    std::cout << "[campaign] energy balance: dH_vessels = "
                              << dHsum << " kJ + external " << Hext
                              << " kJ = Q_ledger " << Q
                              << " kJ, closure "
                              << std::scientific << std::abs(res) / scale
                              << std::fixed
                              << "  (residual is the INTEGRATION + mix-solve"
                                 " honesty -- all terms are state functions)\n";
            }
        }
        // ---- CAMPAIGN UTILITIES (phase (f), forum #98.3-6 as amended by
        //      #99-5): each VALID ledger record with a known service T is
        //      allocated to a catalogue utility by the SAME pick rule the
        //      steady report uses (UtilityCatalogue::pickForDuty -- tightest
        //      feasible margin at the record's worst-case T).  Mass uses the
        //      catalogue's phase-aware dutyPerKg (condensing steam is latent,
        //      never cp*dT); campaign cost = Sum E * price.  Records that
        //      cannot be served are LISTED, never silently dropped.
        {
            constexpr scalar dTminUtil = 10.0;   // approach [K], declared below
            auto& uk = result.kpis["campaign"];
            struct UtilAgg { scalar E_kJ = 0.0, kg = 0.0, eur = 0.0; };
            std::map<std::string, UtilAgg> byUtil;
            std::vector<std::string> unserved;
            //  ONE allocator: the temporal profile below INHERITS each
            //  record's pick, never re-picks.
            std::vector<std::string> recUtil(result.energyLedger.size());
            for (const auto& er : result.energyLedger)
            {
                if (!er.E_valid || er.E_kJ == 0.0) continue;
                if (er.T_service_K < 0.0)
                {
                    unserved.push_back("unit '" + er.unit + "' " + er.kind
                        + ": no service temperature on the record");
                    continue;
                }
                const bool heating = er.E_kJ > 0.0;
                const Utility* u = UtilityCatalogue::pickForDuty(
                                       heating, er.T_service_K, dTminUtil);
                if (!u)
                {
                    std::ostringstream why;
                    why << "unit '" << er.unit << "' " << er.kind << " ("
                        << (heating ? "heating" : "cooling") << " at "
                        << er.T_service_K << " K): no catalogue utility"
                        " adequate";
                    unserved.push_back(why.str());
                    continue;
                }
                auto& a = byUtil[u->name];
                a.E_kJ += std::abs(er.E_kJ);
                a.kg   += std::abs(er.E_kJ) * 1000.0 / u->dutyPerKg;
                a.eur  += std::abs(er.E_kJ) * 1.0e-6 * u->cost;   // kJ->GJ
                recUtil[static_cast<std::size_t>(
                    &er - result.energyLedger.data())] = u->name;
            }
            scalar totalEur = 0.0;
            for (const auto& [nm, a] : byUtil)
            {
                uk["utility_" + nm + "_kJ"]  = a.E_kJ;
                uk["utility_" + nm + "_kg"]  = a.kg;
                uk["utility_" + nm + "_eur"] = a.eur;
                totalEur += a.eur;
            }
            if (!byUtil.empty()) uk["utility_cost_eur_total"] = totalEur;
            if (verbosity >= 2 && (!byUtil.empty() || !unserved.empty()))
            {
                std::cout << "[campaign] utilities (approach dTmin = "
                          << dTminUtil << " K; catalogue dutyPerKg is"
                          " phase-aware):\n";
                for (const auto& [nm, a] : byUtil)
                    std::cout << "    " << nm << ": " << a.E_kJ << " kJ, "
                              << a.kg << " kg, " << a.eur << " EUR\n";
                if (!byUtil.empty())
                    std::cout << "    TOTAL: " << totalEur << " EUR\n";
                for (const auto& m2 : unserved)
                    std::cout << "    UNSERVED: " << m2 << "\n";
            }

            // ---- TEMPORAL demand (phase (f) second half, ratified
            //      2026-08-03, second-opinion review): a demand STAIRCASE
            //      on the accepted-step grid.  The exact ledger stays the
            //      ONLY authority: each record's window sum of samples must
            //      CLOSE against its E_kJ (tolerance declared below) or
            //      that record's profile is REFUSED -- the record stands,
            //      the staircase does not lie.  Units without a sampler
            //      contribute nothing and their records are LISTED as
            //      unprofiled, so a partial staircase never reads total.
            {
                struct Row
                {
                    scalar tS, tE, dE; bool rateDef;
                    std::string unit, kind, util;
                };
                std::vector<Row> rows;
                std::vector<std::string> unprofiled, refused;
                bool anyImpulse = false;
                std::vector<char> used;   // per-unit sample used flags
                for (std::size_t r = 0; r < result.energyLedger.size(); ++r)
                {
                    const auto& er = result.energyLedger[r];
                    if (!er.E_valid || er.E_kJ == 0.0) continue;
                    auto it = demandByUnit.find(er.unit);
                    std::vector<const BatchUnitOperation::DemandSample*> win;
                    if (it != demandByUnit.end())
                        for (const auto& s : it->second)
                            if (s.kind == er.kind
                                && s.tStart >= er.tStart - 1.0e-9
                                && s.tEnd   <= er.tEnd   + 1.0e-9)
                                win.push_back(&s);
                    if (win.empty())
                    {
                        unprofiled.push_back("unit '" + er.unit + "' "
                            + er.kind + " [" + std::to_string(er.tStart)
                            + ".." + std::to_string(er.tEnd) + "] s ("
                            + std::to_string(er.E_kJ) + " kJ)");
                        continue;
                    }
                    scalar sum = 0.0;
                    for (auto* s : win) sum += s->dE_kJ;
                    //  DECLARED tolerance: 1e-6 relative (the isothermal
                    //  reaction sampler telescopes exactly; anything worse
                    //  is a sampler bug, and the profile is refused).
                    const scalar tol =
                        std::max(1.0e-6 * std::abs(er.E_kJ), 1.0e-9);
                    if (std::abs(sum - er.E_kJ) > tol)
                    {
                        refused.push_back("unit '" + er.unit + "' " + er.kind
                            + ": profile sum " + std::to_string(sum)
                            + " kJ vs exact record "
                            + std::to_string(er.E_kJ)
                            + " kJ -- profile REFUSED, the record stands");
                        continue;
                    }
                    const std::string util =
                        recUtil[r].empty() ? "-" : recUtil[r];
                    for (auto* s : win)
                    {
                        if (!s->rateDefined) anyImpulse = true;
                        rows.push_back({s->tStart, s->tEnd, s->dE_kJ,
                                        s->rateDefined, er.unit, er.kind,
                                        util});
                    }
                }

                if (!rows.empty() || !unprofiled.empty() || !refused.empty())
                {
                    namespace fs = std::filesystem;
                    fs::create_directories("reports/utilities");
                    std::ofstream csv("reports/utilities/utilityDemand.csv");
                    csv << "tStart_s,tEnd_s,unit,eventType,utility,"
                           "deltaEnergy_kJ,averageRate_kW\n"
                        << std::setprecision(12);
                    for (const auto& w : rows)
                    {
                        csv << w.tS << "," << w.tE << "," << w.unit << ","
                            << w.kind << "," << w.util << "," << w.dE << ",";
                        if (w.rateDef && w.tE > w.tS)
                            csv << (w.dE / (w.tE - w.tS));
                        csv << "\n";     // impulse: rate column EMPTY
                    }

                    //  Peaks per utility, from the DEFINED-rate staircase
                    //  only (impulses carry no rate and are excluded, with
                    //  the warning below).  Sum of step functions on the
                    //  union grid -- the honest staircase, no resampling.
                    std::map<std::string,
                             std::vector<std::pair<scalar, scalar>>> evs;
                    for (const auto& w : rows)
                        if (w.rateDef && w.tE > w.tS && w.util != "-")
                        {
                            const scalar rate =
                                std::abs(w.dE) / (w.tE - w.tS);
                            evs[w.util].push_back({w.tS, +rate});
                            evs[w.util].push_back({w.tE, -rate});
                        }
                    for (auto& [nm, ev] : evs)
                    {
                        std::sort(ev.begin(), ev.end());
                        scalar run = 0.0, peak = 0.0, tPeak = 0.0;
                        for (const auto& [tv, dr] : ev)
                        {
                            run += dr;
                            if (run > peak) { peak = run; tPeak = tv; }
                        }
                        uk["utility_" + nm + "_peak_kW"]  = peak;
                        uk["utility_" + nm + "_t_peak_s"] = tPeak;
                    }

                    std::ofstream meta("reports/utilities/utilityDemand.meta");
                    meta << "# temporal demand reconciliation -- the exact"
                            " ledger is the authority; every profiled"
                            " record's window sum closed within the declared"
                            " tolerance (1e-6 rel)\n"
                         << "profiledRows " << rows.size() << "\n"
                         << "unprofiledRecords " << unprofiled.size() << "\n";
                    for (const auto& m2 : unprofiled)
                        meta << "UNPROFILED " << m2 << "\n";
                    meta << "refusedProfiles " << refused.size() << "\n";
                    for (const auto& m2 : refused)
                        meta << "REFUSED " << m2 << "\n";
                    if (anyImpulse)
                        meta << "WARNING impulsive energy present without a"
                                " modelled duration: excluded from every"
                                " peak KPI -- peak-based equipment sizing"
                                " cannot see it\n";

                    if (verbosity >= 2)
                    {
                        std::cout << "[campaign] temporal demand: "
                                  << rows.size() << " sample row(s) ->"
                                     " reports/utilities/utilityDemand.csv";
                        for (const auto& [nm, ev] : evs)
                        {
                            (void)ev;
                            std::cout << "; peak " << nm << " = "
                                      << uk["utility_" + nm + "_peak_kW"]
                                      << " kW";
                        }
                        std::cout << "\n";
                        for (const auto& m2 : unprofiled)
                            std::cout << "    UNPROFILED: " << m2 << "\n";
                        for (const auto& m2 : refused)
                            std::cout << "    " << m2 << "\n";
                        if (anyImpulse)
                            std::cout << "    WARNING: impulsive energy has"
                                         " no modelled duration -- excluded"
                                         " from the peak KPIs\n";
                    }
                }
                (void)used;
            }
        }
        result.transfers = std::move(transfers);
        std::stable_sort(timeline.begin(), timeline.end(),
            [](const SimulationResult::TimelineEvent& a,
               const SimulationResult::TimelineEvent& b) { return a.t < b.t; });
        result.timeline = std::move(timeline);
        //  THE END-OF-RUN CAVEAT BLOCK (see core/AdvisorySummary.H).  Every
        //  binary prints it: a caveat surface that exists in one application
        //  and not the others teaches the reader that its ABSENCE means
        //  "nothing to report", which is false in the three that never had it.
        //  THE OPERATOR PANEL (DEV.md 4c C371, slice S1): read AFTER the time
        //  loop, from the read-only copy of the published series; reports FACTS
        //  about the panel the case declared and never a grade.  A malformed
        //  panel refuses by name (exit 2).  It is not an advisory: nothing in a
        //  panel changes a number, and the caveat block says how far the
        //  numbers can be trusted.
        if (panelOn)
        {
            panel::Context pctx;
            for (const auto& u : units) pctx.units.push_back(u->name());
            pctx.controllers = panel::controllersOf(*flowsheetDict);
            pctx.hasRecipe   = flowsheetDict->found("recipe");
            auto panelDict   = Dictionary::fromFile("system/panelDict");
            result.panel     = panel::evaluate(*panelDict, panelSeries, pctx);
            if (verbosity >= 1)
                for (const auto& l : result.panel.logLines)
                    std::cout << l << "\n";
        }
        //  THE DECLARED VIEWS are resolved against what the vessels published,
        //  and carried on the result as its `postProcessing` block.
        if (viewReader)
        {
            for (std::size_t u = 0; u < units.size(); ++u)
            {
                auto kp = result.kpis.find(units[u]->name());
                if (kp != result.kpis.end()) viewHistory[u].kpis = kp->second;
            }
            result.postProcessingBlock = viewReader->evaluate(
                views::publicationsOfBatchRun(viewHistory), verbosity);
        }
        result.advisories = AdvisoryLog::instance().entries();
        result.divergences = ProblemDivergence::instance().entries();
        printProblemDivergence(ProblemDivergence::instance().entries());
        printAdvisorySummary(result.advisories);
        reporting::writeLawVerdicts(reporting::lawsDirFor(fs::current_path(), false, 0),
                                    "NO_REPORT", verbosity);
        emitResultJson(std::cout, result);
        // A campaign leak reported non-converged must FAIL the process
        // (forum #99-P1: a LEAK line with exit 0 is not "going red").
        if (!result.converged) return 1;
    }

    return 0;
}
catch (const std::exception& e)
{
    std::cerr << "\nERROR: " << e.what() << "\n";
    return 2;
}
