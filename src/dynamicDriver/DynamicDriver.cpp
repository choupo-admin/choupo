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
File
    src/dynamicDriver/DynamicDriver.cpp

Description
    THE ONE HOME OF THE DYNAMIC DRIVER -- the time-integrated flowsheet of
    dynamic unit operations connected by streams.  Two applications run it:

        choupoCtrl            the driver + the CONTROL layer (controllers
                              writing manipulated variables at each sample)
        choupoSemiContinuous  the driver alone -- continuous transients,
                              fed-batch, feed & bleed, no control loop

    Extracted VERBATIM from src/applications/choupoCtrl/main.cpp on
    2026-09-20 (Vitor's ruling: "Como e que um aluno sabe que choupoCtrl
    simula um reactor feed and bleed?!  Cria a classe semiContinuous!").
    The extraction moved no digit: every ctrl and unsteady case's stdout,
    trajectory.csv, balanceTrajectory.csv/.meta, reports and instant
    directories compared byte-identical before and after.  What differs
    between the two applications is carried by DynamicDriverConfig -- the
    binary's name (which prefixes every refusal), its banner suffix, its
    usage text, the tag SolutionWriter stamps on each instant -- and nothing
    else; the driver holds no `if (binary == ...)`.

    Record: docs/design/a-class-a-student-can-name.md

    The time loop:

        for t in [startTime, endTime] step deltaT:
            for each controller:  controller.update(t, dt)   (none: no loop)
            for each unit:        unit.step(t, dt)
            if (t in writeInterval grid): emit snapshot

    Case dict layout:

        case/
        ├── system/
        │   ├── controlDict      verbosity + time settings
        │   └── flowsheetDict    units list (+ controllers list under choupoCtrl)
        └── constant/
            ├── thermoPhysPropDict   the thermophysical system
            └── reactions        named-reaction library     [optional]

    Output: trajectory.csv with state variables of every unit plus the
    last CV / MV of every controller.
\*---------------------------------------------------------------------------*/

#include "dynamicDriver/DynamicDriver.H"
#include "thermo/ResolvedView.H"   // the system's view (C398 review row CV-12)
#include "control/Controller.H"
#include "control/SignalController.H"
#include "control/signal/Signal.H"
#include "core/Advisory.H"
#include "core/AdvisorySummary.H"
#include "core/DivergenceSummary.H"
#include "core/ProblemDivergence.H"
#include "core/distribution/SizeDistribution.H"
#include "core/Banner.H"
#include "core/Citation.H"
#include "core/Dictionary.H"
#include "outerDriver/OuterDriver.H"
#include "streams/StreamOverrides.H"
#include "core/DisplayUnits.H"
#include "materials/MaterialRegistry.H"
#include "thermo/membrane/MembraneRegistry.H"
#include "thermo/membrane/MembraneModuleRegistry.H"
#include "thermo/electrochem/EDStackRegistry.H"
#include "thermo/adsorbent/AdsorbentRegistry.H"
#include "thermo/reaction/ReactionRate.H"
#include "unitOperations/UnitOperation.H"
#include "unitOperations/separation/cycloneModel/CycloneModel.H"
#include "unitOperations/reactor/gibbsMethod/GibbsMethod.H"
#include "thermo/henrysLaw/HenrysLawRegistry.H"
#include "thermo/solution/SolutionRegistry.H"
#include "thermo/utility/UtilityCatalogue.H"
#include "thermo/Database.H"
#include "thermo/SealCheck.H"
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
#include "unitOperations/reactor/wallHeatTransfer/BedWallHeatTransfer.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "unitOperations/dynamic/DynamicUnitOperation.H"
#include "unitOperations/flash/StreamEquilibrium.H"   // the C36 #1 saturation refusal
#include "thermo/ElementComposition.H"
#include "io/InternalStateIO.H"
#include "io/SolutionWriter.H"
#include "streams/StreamStateIO.H"
#include "solver/NewtonND.H"
#include "solver/ODE/AdaptiveTimeStep.H"
#include "result/ComponentIdentity.H"
#include "result/ResultEmitter.H"
#include "thermo/liquidProperty/DensityMethod.H"   // the liquid-density methods (C378 pilot)
#include <algorithm>
#include <cmath>
#include <filesystem>
#include <fstream>
#include <functional>
#include "postProcessing/views/BatchPublications.H"   // kpiUnitOfKey, shared with choupoBatch
#include "postProcessing/views/DynamicPublications.H"   // the views a time-integrated run publishes (C487)
#include "postProcessing/views/Views.H"

#include <iomanip>
#include <iostream>
#include <map>
#include <memory>
#include <set>
#include "reporting/BalanceAlarm.H"
#include "reporting/LawVerdicts.H"
#include "reporting/SecondLawLedger.H"
#include <sstream>
#include <stdexcept>
#include <string>

namespace Choupo
{

namespace fs = std::filesystem;

// The streams a unit DECLARES, in port order: `inputs ( ... )` or `in <s>;`
// on the inlet side, `outputs ( ... )` on the outlet side.  The ONE reading of
// the topology words, shared by the seed and the time-directory writer, so
// the file a stream is read from and the file it is written to can never be
// two different names.
static std::vector<std::string> declaredInputs(const DictPtr& uDict)
{
    if (uDict->found("inputs")) return uDict->lookupWordList("inputs");
    if (uDict->found("in"))     return { uDict->lookupWord("in") };
    return {};
}
static std::vector<std::string> declaredOutputs(const DictPtr& uDict)
{
    return uDict->found("outputs") ? uDict->lookupWordList("outputs")
                                   : std::vector<std::string>{};
}

// Seed each dynamic unit's initial holdup + inlets from the case's 0/ state --
// the SINGLE source of truth, in the layout the steady path uses (task #186,
// 2026-09-30, Vitor's ruling):
//
//     0/<stream>                  one file per stream, the canonical
//                                 componentMolarFlows grammar
//     0/internalStates/<unit>     one file per vessel, a `holdup {}` block
//
// A stream has ONE identity -- the name the flowsheet gives it -- and ONE
// file.  This translates those files into the initial{} / inlet{} / inlets{}
// dicts each unit's initialise() already reads and injects them into the unit
// dict, so no unit reads a file.  THE COMPLETENESS CONTRACT, the steady one
// adapted to the class: every stream a unit CONSUMES has its file (missing ->
// refused), every file names a stream of the topology (orphan -> refused),
// every vessel has its holdup (missing -> refused).  A stream nothing consumes
// (a product) may have a file -- a time directory renamed `0/` carries one --
// but its value at t = 0 is its producer's outlet, computed from the
// producer's state, so the file is checked and not used, and that is SAID.
// The retired `0/internalState` + `0/streamFaces` are refused by name first.
// Must run with the CWD already at the case root.  `binaryName` prefixes the
// refusals: the same driver serves more than one application.
static void seedDynamicUnitsFrom0(const std::vector<DictPtr>& unitList,
                                  const std::string&           binaryName,
                                  const ThermoPackage&         thermo,
                                  int                          verbosity)
{
    InternalStateIO::refuseRetiredDynamicShape("0", binaryName);

    std::map<std::string, InternalStateIO::HoldupUnit> decl;
    std::set<std::string> consumed, produced;
    for (const auto& uDict : unitList)
    {
        const std::string uname = uDict->lookupWord("name");
        const std::string utype = uDict->lookupWord("type");
        if (uDict->found("initial") || uDict->found("inlet"))
            throw std::runtime_error(binaryName + ": unit '" + uname + "' carries an "
                "inline initial{}/inlet{} block -- the initial holdup lives in"
                " 0/internalStates/" + uname + " and each inlet's state in the"
                " file of the stream it declares (0/<stream>).  Delete the"
                " inline block from flowsheetDict.");
        decl[uname] = { utype, DynamicUnitOperation::carriesInventory(utype) };
        for (const auto& w : declaredInputs(uDict))  consumed.insert(w);
        for (const auto& w : declaredOutputs(uDict)) produced.insert(w);
    }

    const auto holdups =
        InternalStateIO::readHoldups("0", decl, binaryName, verbosity);

    //  THE STREAM FILES: every file outside internalStates/ names a stream.
    std::error_code ec;
    std::set<std::string> present;
    if (fs::exists("0"))
        for (auto it = fs::recursive_directory_iterator("0", ec);
             it != fs::recursive_directory_iterator(); it.increment(ec))
        {
            const fs::path rel = fs::relative(it->path(), "0", ec);
            if (rel.empty()) continue;
            if (rel.begin()->string() == InternalStateIO::ROOT)
            {
                if (it->is_directory()) it.disable_recursion_pending();
                continue;
            }
            if (!it->is_regular_file()) continue;
            if (rel.filename().string().rfind('.', 0) == 0) continue;  // .gitkeep
            std::string name = rel.generic_string();
            std::replace(name.begin(), name.end(), '/', '.');
            if (!consumed.count(name) && !produced.count(name))
            {
                std::string known;
                for (const auto& w : consumed) known += " " + w;
                for (const auto& w : produced)
                    if (!consumed.count(w)) known += " " + w;
                throw std::runtime_error(binaryName + ": ORPHAN stream file 0/"
                    + rel.generic_string() + " -- no unit of this flowsheet"
                      " declares a stream '" + name + "' (`in`, `inputs` or"
                      " `outputs`).  A stream's state file is named by the"
                      " stream.  The streams of this flowsheet:"
                    + (known.empty() ? std::string(" (none)") : known) + ".");
            }
            present.insert(name);
        }
    for (const auto& w : consumed)
        if (!present.count(w))
            throw std::runtime_error(binaryName + ": MISSING stream state 0/" + w
                + " -- stream '" + w + "' feeds a unit, and its t = 0 state"
                  " (for a routed stream: its value until the first step"
                  " overwrites it) lives in its own file.  Author it in the"
                  " canonical grammar (componentMolarFlows { ... } T ...; P"
                  " ...;).");
    std::map<std::string, ProcessStream> state;
    for (const auto& w : present)
    {
        std::string rel = w;
        std::replace(rel.begin(), rel.end(), '.', '/');
        state[w] = StreamStateIO::readStreamState(fs::path("0") / rel, w, thermo);
        //  C427 spike, criterion S3: no unit of this driver models a carried
        //  quantity, so one in the state is refused here, not dropped.
        if (!state[w].carried.empty())
            throw std::runtime_error("time-integrated driver: stream '" + w
                + "' carries the " + state[w].carried.front().kind + " '"
                + state[w].carried.front().name + "', and no unit of this driver"
                  " models a carried quantity (design record 5b/5d).  Take it"
                  " off the state file, or run the case in choupoSolve.");
        if (!consumed.count(w) && verbosity >= 2)
            std::cout << "  [state] 0/" << rel << ": a product -- nothing"
                         " consumes it, so its value at t = 0 is its"
                         " producer's outlet; the file is read and not used\n";
    }

    //  A PURE AUTHORED INLET ON ITS OWN SATURATION CURVE, WITH NO PHASE
    //  DECLARED, IS REFUSED -- the rule `choupoSolve` applies (DEV.md C36
    //  item 1), applied here to this class's authored inlets (C37 item 5).
    //  An authored inlet is a stream a unit CONSUMES and no unit PRODUCES
    //  (a routed stream's file is only its value until the first step
    //  overwrites it with the producer's outlet, so "declare the phase" is
    //  not a remedy for it).  This driver builds ONE thermophysical world;
    //  the rule and its band are `flashState::undeterminedSaturationRefusal`,
    //  which returns before evaluating K anywhere but at the stream's own T
    //  unless the stream is within the band.  Every offender is collected
    //  before refusing.
    //  Its mirror, a declared phase its own (T, P) contradict beyond the
    //  pure-fluid band, rides the same walk (TD-04).
    {
        std::vector<std::string> undetermined, contradicted;
        for (const auto& w : consumed)
        {
            if (produced.count(w)) continue;
            const ProcessStream& s = state.at(w);
            if (s.F <= 0.0) continue;
            std::string rel = w;
            std::replace(rel.begin(), rel.end(), '.', '/');
            if (s.phasePinned)
            {
                if (auto why = flashState::declaredPhaseBeyondBandRefusal(
                        w, "0/" + rel, s, thermo))
                    contradicted.push_back(*why);
                else if (auto opp = flashState::judgeDeclaredPhase(
                        w, "0/" + rel, s, thermo))
                    contradicted.push_back(*opp);
                continue;
            }
            if (auto why = flashState::undeterminedSaturationRefusal(
                    w, "0/" + rel, s.T, s.P, s.z, thermo))
                undetermined.push_back(*why);
        }
        std::string refusal;
        if (!undetermined.empty())
            refusal = flashState::undeterminedStreamsMessage(undetermined,
                                                             binaryName);
        if (!contradicted.empty())
            refusal += (refusal.empty() ? "" : "\n")
                + flashState::contradictedStreamsMessage(contradicted,
                                                         binaryName);
        if (!refusal.empty()) throw std::runtime_error(refusal);
    }

    //  An inlet{} / inlets{} entry from a stream state, printed at the
    //  precision the retired face translation used, so a migrated case
    //  reproduces its answer to the last bit.
    auto inletText = [&](const ProcessStream& ps, bool withP)
    {
        std::ostringstream in;  in << std::setprecision(17);
        in << "F " << ps.F << "; T " << ps.T;
        if (withP) in << "; P " << ps.P;
        in << "; molarComposition {";
        for (std::size_t i = 0; i < thermo.n(); ++i)
            in << " " << thermo.comp(i).name() << " "
               << (i < ps.z.size() ? ps.z[i] : 0.0) << ";";
        in << " }";
        return in.str();
    };

    for (const auto& uDict : unitList)
    {
        const std::string uname = uDict->lookupWord("name");
        const auto ins = declaredInputs(uDict);

        //  A unit that holds NO inventory (the quasi-steady seam) has no
        //  holdup, and one inlet state PER declared inlet stream.
        if (!decl.at(uname).readsHoldup)
        {
            auto inl = std::make_shared<Dictionary>("inlets");
            for (const auto& w : ins)
                inl->insert(w, Dictionary::fromString(inletText(state.at(w), true), w));
            uDict->insert("inlets", inl);
            continue;
        }

        auto hit = holdups.find(uname);
        if (hit == holdups.end())
            throw std::runtime_error(binaryName + ": no 0/"
                + InternalStateIO::fileOf(uname, "") + " -- vessel '" + uname
                + "' holds an inventory, and the state it starts from is"
                  " declared there (a `holdup {}` block: T, P, V and the"
                  " inventory).");
        uDict->insert("initial", hit->second);

        //  A vessel has ONE feed face: its declared inlet stream.  Refused
        //  HERE, where the inlet is handed over, with the router's own
        //  sentence -- the unit would otherwise refuse first for a feed it
        //  was never given, naming the wrong fault.
        if (ins.size() > 1)
            throw std::runtime_error(binaryName + " routing: unit '" + uname
                + "' (type " + decl.at(uname).type + ") declares "
                + std::to_string(ins.size()) + " inputs, but a vessel has ONE"
                " feed face -- merge the streams in a `mixer` wrapped as"
                " `quasiSteady` in front of it");
        if (ins.size() == 1)
            uDict->insert("inlet",
                Dictionary::fromString(inletText(state.at(ins.front()), false),
                                       "inlet"));
    }
}

int runDynamicDriver(int argc, char** argv, const DynamicDriverConfig& cfg)
try
{
    printBanner(cfg.bannerSuffix.c_str());

    //  Size distributions: tabular AND the continuous laws, explicit as
    //  every other model family here.
    SizeDistribution::registerBuiltins();
    CarriedKind::registerBuiltins();   // the carried-quantity kinds (C427 spike)
    VaporPressureModel::registerBuiltins();
    ActivityModel     ::registerBuiltins();
    electrolyte::AqueousActivity::registerBuiltins();   // aqueous per-ion gamma (Davies)
    electrolyte::AqueousVolumetricModel::registerBuiltins();   // the volumetric-model slot (rung 0/1)
    PureFluidModel    ::registerBuiltins();   liquidProperty::DensityMethod::registerBuiltins();   // pure-fluid models (IF97); the liquid-density methods (C378 pilot)
    EquationOfState   ::registerBuiltins();
    TransportModel    ::registerBuiltins();
    SurfaceTensionModel::registerBuiltins();
    ThermalConductivityModel::registerBuiltins();
    DiffusivityModel      ::registerBuiltins();
    LiquidViscosityModel  ::registerBuiltins();
    LiquidConductivityModel ::registerBuiltins();
    LiquidDiffusivityModel::registerBuiltins();
    HeatCapacityModel ::registerBuiltins();
    Phase             ::registerBuiltins();
    HeatTransferCorrelation::registerBuiltins();
    BedWallHeatTransfer::registerBuiltins();   // a cooled pfr's bed-to-wall U (C69)
    //  The STEADY units too, since the quasi-steady seam (2026-09-30): a
    //  `quasiSteady` block wraps any of them, and a unit is not installed
    //  until everything it constructs is (the choupoBatch/diafilter rule).
    CycloneModel    ::registerBuiltins();
    GibbsMethod     ::registerBuiltins();
    UnitOperation   ::registerBuiltins();
    ReactionRate    ::registerBuiltins();   // LHHW, expression (Arrhenius is the vessel's own)
    DynamicUnitOperation::registerBuiltins();
    //  The CONTROL layer's own factories (Controller, Signal) are registered
    //  by the application that owns that layer -- choupoCtrl's main -- never
    //  here: a driver without a control loop must not register one.

    const char* USAGE = cfg.usage;

    if (handleStandardFlags(argc, argv, USAGE))
        return 0;
    if (argc > 1 && argv[1][0] == '-')
        refuseUnknownOption(argv[1], USAGE);

    const std::string caseDir = (argc > 1) ? argv[1] : ".";
    if (!fs::exists(caseDir))
        throw std::runtime_error("Case directory does not exist: " + caseDir);

    // Database root resolution mirrors choupoBatch.
    const fs::path launchCwd = fs::current_path();
    fs::path dataRoot;
    if (const char* env = std::getenv("CHOUPO_HOME"))
        dataRoot = fs::path(env) / "data";
    else if (fs::exists(launchCwd / "data" / "standards" / "components"))
        dataRoot = launchCwd / "data";
    Database db(dataRoot.empty() ? "" : dataRoot.string());
    fs::current_path(caseDir);

    //  Unguarded + after the chdir -- the choupoSolve shape; see the note in
    //  choupoBatch/main.cpp (2026-08-22).
    MaterialRegistry::loadFrom(dataRoot.string());
    //  The asset catalogues a wrapped steady unit reads (membranes, module
    //  and stack records, adsorbents): same rule as the factories above.
    MembraneRegistry::loadFrom(dataRoot.string());
    MembraneModuleRegistry::loadFrom(dataRoot.string());
    EDStackRegistry::loadFrom(dataRoot.string());
    AdsorbentRegistry::loadFrom(dataRoot.string());
    HenrysLawRegistry::loadFrom(dataRoot.string());

    SolutionRegistry::loadFrom(dataRoot.string());
    UtilityCatalogue::loadFrom(dataRoot.string());
    std::cout << "Case directory: " << fs::current_path().string() << "\n"
              << "Database root:  " << db.root() << "\n\n";

    auto controlDict   = Dictionary::fromFile("system/controlDict");
    auto flowsheetDict = Dictionary::fromFile("system/flowsheetDict");

    //  THE CLASS BOUNDARY, decided on the declared flowsheet before anything
    //  is built (see DynamicDriverConfig::ControlLoop).  Refused one way,
    //  announced the other, silent in neither.
    const bool declaresControllers = flowsheetDict->found("controllers");
    if (cfg.controlLoop == DynamicDriverConfig::ControlLoop::refused
        && declaresControllers)
        throw std::runtime_error(cfg.binaryName + ": this case declares a"
            " control loop (a `controllers` block in system/flowsheetDict);"
            " that is choupoCtrl's class -- set `application choupoCtrl;` in"
            " system/controlDict, or remove the block to simulate the process"
            " open-loop here.");
    //  A `recipe` IS READ BY choupoBatch ONLY (TI-03, 2026-11-12).  Its
    //  actions -- `transfer` between batch vessels through a queue,
    //  `setParameter` on a batch unit, `condition` and `cycle` blocks -- are
    //  written against the batch units and choupoBatch's own event loop; this
    //  driver has no reader for them, so a block here used to be accepted at
    //  exit 0 and never acted on, and the user believed a drain-and-refill (or
    //  whatever it said) had been simulated.  Refused by name, with the grammar
    //  this class offers for a timed change: a `Schedule` controller, which
    //  drives a manipulated variable of a unit from a time table (choupoCtrl).
    //  A PANEL (DEV.md 4c C371): read by choupoBatch in slice S1; the driver
    //  binaries get the same reader in slice S1b.  Until then a declared file
    //  is refused by name, never silently ignored.
    if (fs::exists("system/panelDict"))
        throw std::runtime_error(cfg.binaryName + ": system/panelDict is"
            " present, and only choupoBatch reads a panel in this release (the"
            " time-integrated driver binaries follow in a later slice).  Remove"
            " the file, or run a batch case with `application choupoBatch;`.");
    if (flowsheetDict->found("recipe"))
        throw std::runtime_error(cfg.binaryName + ": system/flowsheetDict declares a"
            " `recipe`, and this binary does not act on a recipe -- its events"
            " (transfer, setParameter, conditions, cycles) are executed only by"
            " choupoBatch, on batch vessels.  Run the case with `application"
            " choupoBatch;` if it is a batch campaign; for a timed change in a"
            " continuous or semi-continuous process (a step in a feed, a"
            " set-point, an opening) declare a `Schedule` controller under"
            " `application choupoCtrl;` (see ctrl05_disturbance_transient).  Or"
            " remove the block.");
    // The case system lives in constant/thermoPhysPropDict.
    if (!fs::exists("constant/thermoPhysPropDict")
        && fs::exists("constant/propertyDict"))
        throw std::runtime_error(
            "this case carries a constant/propertyDict -- the case grammar is"
                " constant/thermoPhysPropDict (bin/curate/migrate_thermoPhysProp.py"
                " converts old cases).");
    const std::string pkgFile = "constant/thermoPhysPropDict";
    auto thermoDict    = Dictionary::fromFile(pkgFile);

    DictPtr reactionsDict;
    if (fs::exists("constant/reactions"))
        reactionsDict = Dictionary::fromFile("constant/reactions");

    DisplayUnits::instance().readFrom(controlDict);
    DisplayUnits::instance().readPrecision(controlDict);

    const int verbosity = static_cast<int>(controlDict->lookupScalarOrDefault("verbosity", 3));
    //  A whole FILE nobody reads is the unread-key defect one level up
    //  (scoping: docs/design/solverdict-consolidation-scope.md): only the
    //  steady flowsheet reads system/solverDict, so its presence in a ctrl
    //  case means every value in it did nothing.  Announced, never refused
    //  -- the unread-keys posture (DEV.md 4b, decided 2026-07-31).
    if (verbosity >= 1 && fs::exists("system/solverDict"))
        std::cerr << "[dict] system/solverDict is present but "
                  << cfg.binaryName << " does not read it -- every value in it had NO effect"
                     " on this run.  Time-integration numerics live in controlDict"
                     " `timeStepping` / `timeSteppingControl {}`"
                     " (rtol, atol, deltaT0, deltaTmax).\n";
    //  The manifest says it verifies its claimed records by sha256.  The
    //  importer did, and the offline gate does; the RUNTIME never did -- so
    //  an edited mirrored record ran and MOVED THE ANSWER while the manifest
    //  went on claiming the catalogue's provenance.  Announced, never
    //  refused: the case belongs to its author, and the stale claim is the
    //  defect, not the edit.
    records::verifySeal(verbosity);

    thermoAnnounceLevel() = verbosity;   // gate the load-phase thermo chorus too
    if (cfg.controlLoop == DynamicDriverConfig::ControlLoop::optionalAnnounced
        && !declaresControllers && verbosity >= 1)
        std::cout << "[class] no controllers declared: an open-loop transient;"
                     " the binary for a process without a control loop is"
                     " choupoSemiContinuous (set `application"
                     " choupoSemiContinuous;` in system/controlDict).  This"
                     " run continues unchanged.\n";
    const std::string application =
        controlDict->lookupWordOrDefault("application", cfg.binaryName);
    const std::string description =
        controlDict->lookupWordOrDefault("description", "");
    //  The case's primary sources, for the result's `citation` block (the ONE
    //  reader, core/Citation.H; DEV.md 4c C171 B).  A malformed list refuses.
    citation::readCaseCitations(*controlDict);

    const scalar startTime     = controlDict->lookupScalarOrDefault("startTime", 0.0);
    const scalar endTime       = controlDict->lookupScalar("endTime");
    const scalar deltaT        = controlDict->lookupScalar("deltaT");
    const scalar writeInterval =
        controlDict->lookupScalarOrDefault("writeInterval", deltaT);

    // ---- timeStepping: OPT-IN adaptive plant integration --------------
    //  ABSENT or `fixed` => today's fixed-RK4 deltaT loop, BYTE-IDENTICAL.
    //  `adaptive` => the controller STILL fires on the fixed deltaT sample
    //  grid (digital control --- the sampler must NOT adapt), but BETWEEN
    //  samples the plant ODE is advanced by the stiff Rosenbrock23 integrator
    //  with the step set by LOCAL ERROR (rtol/atol), the MV held constant.
    //  The two Δt are different and BOTH correct: deltaT is the sample time;
    //  deltaT0..deltaTmax is the integrator's adaptive plant step.
    const std::string timeStepping =
        controlDict->lookupWordOrDefault("timeStepping", "fixed");
    const bool adaptive = (timeStepping == "adaptive");
    solver::AdaptiveSettings adaptSet;
    //  The per-interval runaway guard (C178): one reader, which also refuses
    //  it on a fixed-step run.
    adaptSet.maxSteps = solver::readMaxSteps(controlDict, adaptive);
    if (adaptive)
    {
        DictPtr ts = controlDict->found("timeSteppingControl")
            ? controlDict->subDict("timeSteppingControl") : controlDict;
        adaptSet.rtol      = ts->lookupScalarOrDefault("rtol",      1.0e-6);
        adaptSet.atol      = ts->lookupScalarOrDefault("atol",      1.0e-9);
        adaptSet.deltaT0   = ts->lookupScalarOrDefault("deltaT0",   deltaT);
        adaptSet.deltaTmax = ts->lookupScalarOrDefault("deltaTmax", deltaT);
        adaptSet.maxGrowth = ts->lookupScalarOrDefault("maxGrowth", 4.0);
        adaptSet.verbosity = verbosity;
    }

    std::cout << "Application:       " << application << "\n";
    if (!description.empty())
        std::cout << "Description:       " << description << "\n";
    std::cout << "Verbosity:         " << verbosity      << "\n"
              << "startTime:         " << startTime      << " s\n"
              << "endTime:           " << endTime        << " s\n"
              << "deltaT:            " << deltaT         << " s"
              << (adaptive ? "   (controller SAMPLE time --- held fixed)" : "")
              << "\n"
              << "writeInterval:     " << writeInterval  << " s\n"
              << "timeStepping:      " << timeStepping
              << (adaptive ? "  (Rosenbrock23 between samples, MV held)"
                           : "  (fixed RK4)")
              << "\n";
    if (adaptive)
        std::cout << "  rtol=" << adaptSet.rtol << "  atol=" << adaptSet.atol
                  << "  deltaT0=" << adaptSet.deltaT0 << " s"
                  << "  deltaTmax=" << adaptSet.deltaTmax << " s"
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
    //  ON BY DEFAULT (task #186, 2026-09-30): every writeInterval drops a
    //  `<t>/` directory with the layout of `0/`, as OpenFOAM does;
    //  `solutionControl { write false; }` turns it off.  One home for the
    //  reading, shared with choupoBatch.
    const SolutionControl solutionCtl =
        SolutionWriter::timeDirectoryControl(*controlDict, cfg.binaryName);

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

    //  THE CASE'S DECLARED VIEWS (C487), read as choupoBatch reads them (C477):
    //  the `references` and `views` of system/postDict through views::Reader,
    //  PARSED HERE so that a typo costs no run, resolved after the run against
    //  what the units and controllers published (DynamicPublications.H).  A
    //  case that declares none builds nothing, keeps nothing and writes
    //  nothing.  Under an outerDict the passes are the driver's, not a run to
    //  draw: views there are refused by name, never silently dropped.
    std::unique_ptr<views::Reader> viewReader;
    {
        DictPtr postDictV;
        if (fs::exists("system/postDict"))
            postDictV = Dictionary::fromFile("system/postDict");
        if (postDictV && (postDictV->found("views") || postDictV->found("references")))
        {
            if (fs::exists("system/outerDict"))
                throw std::runtime_error(cfg.binaryName + ": system/postDict"
                    " declares `views`, and system/outerDict makes the run a"
                    " series of passes of an outer driver; views of a driven"
                    " campaign are not read in this release.  Remove one of"
                    " the two, or draw the views from the direct run.");
            viewReader = std::make_unique<views::Reader>(
                postDictV, std::vector<std::string>{}, "postDict", true);
            views::clearStale();
        }
    }

    // =====================================================================
    //  THE CAMPAIGN AS A PURE FUNCTOR (the choupoSolve `simulate` posture):
    //  given a flowsheet dict, build the package, the units and the
    //  controllers FRESH, integrate the campaign, and return the result.
    //  `writeOutputs` gates every artefact (trajectory.csv, instant dirs,
    //  balanceTrajectory.*, the JSON) so an outer driver's inner
    //  evaluations touch nothing on disk; `vb` gates the chatter.  This is
    //  what lets system/outerDict wrap choupoCtrl exactly as it wraps
    //  choupoSolve.
    // =====================================================================
    auto runCampaign = [&](const DictPtr& fsDict, bool writeOutputs, int vb)
        -> SimulationResult
    {
    const int verbosity = vb;
    thermoAnnounceLevel() = vb;
    ThermoPackage thermo = ThermoPackageBuilder::build(thermoDict, db, chemPtr); resolvedView::printSystemOnce(thermo, thermoDict);   // CV-12

    // ---- Build dynamic units -----------------------------------------
    auto unitList = fsDict->lookupDictList("units");
    if (unitList.empty())
        throw std::runtime_error(cfg.binaryName + ": flowsheetDict has no units");

    //  Seed initial holdup + inlet from 0/ INSIDE the functor (an outer driver's dict
    //  clones carry no runtime-inserted blocks, so each pass seeds its own copy); the
    //  authored-inline refusal still fires, a dict already seeded is never re-refused.
    {
        bool needSeed = false;
        for (const auto& uDict : unitList)
            if (!uDict->found("initial") && !uDict->found("inlets"))
            { needSeed = true; break; }
        if (needSeed)
            seedDynamicUnitsFrom0(unitList, cfg.binaryName, thermo, verbosity);
    }

    std::vector<std::unique_ptr<DynamicUnitOperation>> units;
    std::vector<std::string>                            unitNames;
    units.reserve(unitList.size());
    unitNames.reserve(unitList.size());

    for (const auto& uDict : unitList)
        refuseUnitThermoInTimeIntegrated(uDict, cfg.binaryName);   // SA-01
    for (const auto& uDict : unitList)
    {
        const std::string uname = uDict->lookupWord("name");
        const std::string utype = uDict->lookupWord("type");
        auto u = DynamicUnitOperation::New(utype);
        u->setName(uname);
        u->initialise(uDict, thermo, reactionsDict);
        u->declarePropertySources();   // C378 slice 0 (DX-06): as the steady path does
        unitNames.push_back(uname);
        units.push_back(std::move(u));
    }

    auto findUnit = [&](const std::string& nm) -> DynamicUnitOperation*
    {
        for (std::size_t i = 0; i < units.size(); ++i)
            if (unitNames[i] == nm) return units[i].get();
        return nullptr;
    };

    std::cout << "Units in process:";
    for (const auto& n : unitNames) std::cout << "  " << n;
    std::cout << "\n";

    // ---- Unit-to-unit routing (tanks-in-series, ruled 2026-08-24) ------
    //  The steady grammar's own topology declaration -- `in <stream>;` +
    //  `outputs ( <stream> );` on a unit -- now serves the ctrl path too:
    //  matching names form a route a -> b, applied ONE-STEP-EXPLICITLY at
    //  each accepted driver step (b integrates [t, t+dt] on a's outlet AT
    //  t: a transport delay of one driver step, announced below).  No new
    //  grammar.  Units that declare neither are untouched -- an
    //  unconnected case is byte-identical by construction.  A routed
    //  stream's file 0/<stream> is its t = 0 state; an unrouted inlet's
    //  file is its state for the whole run (unless a controller drives it).  Scope, per the ratified proposal:
    //  forward series/parallel routing only -- no implicit-in-time
    //  coupling, no back-pressure, no flow networks.  WIDENED 2026-09-30
    //  by the quasi-steady seam (#185): a LOOP is routable when a vessel
    //  sits on it (its inventory is the loop's time constant, and the
    //  route into it stays one step explicit); a loop of algebraic units
    //  alone is refused below.
    //  PORTS (the quasi-steady seam, 2026-09-30).  A unit may now have
    //  several outlets (`outputs ( a b )`, bound in order) and a unit that
    //  holds no inventory several inlets (`inputs ( a b )`).  A vessel keeps
    //  its ONE feed face: two streams into a tank are merged by a mixer
    //  wrapped as quasiSteady in front of it, never summed here.
    struct CtrlRoute
    {
        std::size_t from = 0, fromPort = 0, to = 0, toPort = 0;
        std::string stream;
    };
    std::vector<CtrlRoute> routes;
    {
        std::map<std::string, std::pair<std::size_t, std::size_t>> producerOf;
        for (std::size_t i = 0; i < unitList.size(); ++i)
            if (unitList[i]->found("outputs"))
            {
                const auto outs = unitList[i]->lookupWordList("outputs");
                if (outs.size() > units[i]->nOutlets())
                    throw std::runtime_error(cfg.binaryName + " routing: unit '"
                        + unitNames[i] + "' (type " + units[i]->type()
                        + ") declares " + std::to_string(outs.size())
                        + " outputs but has " + std::to_string(units[i]->nOutlets())
                        + " outlet(s)");
                for (std::size_t k = 0; k < outs.size(); ++k)
                {
                    const auto& w = outs[k];
                    if (producerOf.count(w))
                        throw std::runtime_error(cfg.binaryName + " routing: stream '"
                            + w + "' is produced by BOTH '"
                            + unitNames[producerOf[w].first] + "' and '"
                            + unitNames[i] + "' -- two connections into one"
                            " name have no meaning on the forward-routing"
                            " path (merge them with a mixer wrapped as"
                            " quasiSteady)");
                    producerOf[w] = { i, k };
                }
            }
        for (std::size_t i = 0; i < unitList.size(); ++i)
        {
            std::vector<std::string> ins;
            const bool algebraic = !units[i]->hasInventory();
            if (unitList[i]->found("inputs"))
            {
                ins = unitList[i]->lookupWordList("inputs");
                if (!algebraic && ins.size() > 1)
                    throw std::runtime_error(cfg.binaryName + " routing: unit '"
                        + unitNames[i] + "' (type " + units[i]->type()
                        + ") declares " + std::to_string(ins.size())
                        + " inputs, but a vessel has ONE feed face -- merge the"
                        " streams in a `mixer` wrapped as `quasiSteady` in"
                        " front of it");
            }
            else if (unitList[i]->found("in"))
                ins = { unitList[i]->lookupWord("in") };
            for (std::size_t port = 0; port < ins.size(); ++port)
            {
                const std::string& src = ins[port];
                auto it = producerOf.find(src);
                if (it == producerOf.end()) continue;   // domain inlet: 0/ face
                if (it->second.first == i)
                    throw std::runtime_error(cfg.binaryName + " routing: unit '"
                        + unitNames[i] + "' declares its own output '" + src
                        + "' as its inlet -- a self-loop needs the recycle"
                        " machinery the steady path owns, not forward routing");
                //  REACH, stated honestly (the check_true_ions discipline):
                //  as of 2026-08-24 this refusal cannot fire in practice --
                //  the only registered dynamic type without a routable
                //  inlet (williamsOttoPlant) owns its own component set and
                //  refuses earlier, at initialise.  It stands for the next
                //  dynamic type, and claims no probe today.
                if (!units[i]->acceptsRoutedInlet())
                    throw std::runtime_error(cfg.binaryName + " routing: unit '"
                        + unitNames[i] + "' (type " + units[i]->type()
                        + ") is the target of routed stream '" + src
                        + "' but has no routable inlet face -- only units that"
                        " model a feed (e.g. dynamicCSTR) can be chained");
                routes.push_back({ it->second.first, it->second.second,
                                   i, port, src });
            }
        }
        for (const auto& r : routes)
        {
            const bool algebraic = !units[r.to]->hasInventory();
            std::cout << "[routing] " << unitNames[r.from] << " -> "
                      << unitNames[r.to] << "  (stream '" << r.stream << "'; "
                      << (algebraic
                          ? "SAME INSTANT: the receiving unit holds no"
                            " inventory and is re-solved on it at every"
                            " accepted state)\n"
                          : "ONE-STEP-EXPLICIT: the downstream unit"
                            " integrates each driver step on the upstream"
                            " outlet at the step's start -- a transport delay"
                            " of one driver step)\n");
        }
    }

    //  The algebraic units are solved in an order where every one of them
    //  sees inlets already brought to the current instant.  A route out of a
    //  vessel is always ready (its outlet is its state); a route between two
    //  algebraic units orders them.  A cycle made ONLY of algebraic units has
    //  no inventory on it, hence no time constant: it is a steady recycle,
    //  which this driver does not solve -- refused by name.
    std::vector<std::size_t> algebraicOrder;
    {
        std::vector<std::size_t> alg;
        for (std::size_t i = 0; i < units.size(); ++i)
            if (!units[i]->hasInventory()) alg.push_back(i);
        std::map<std::size_t, int> indeg;
        for (auto i : alg) indeg[i] = 0;
        for (const auto& r : routes)
            if (indeg.count(r.from) && indeg.count(r.to)) ++indeg[r.to];
        std::vector<std::size_t> ready;
        for (auto i : alg) if (indeg[i] == 0) ready.push_back(i);
        while (!ready.empty())
        {
            const std::size_t u = ready.front();
            ready.erase(ready.begin());
            algebraicOrder.push_back(u);
            for (const auto& r : routes)
                if (r.from == u && indeg.count(r.to) && --indeg[r.to] == 0)
                    ready.push_back(r.to);
        }
        if (algebraicOrder.size() != alg.size())
        {
            std::string loop;
            for (auto i : alg)
                if (indeg[i] > 0) loop += " " + unitNames[i];
            throw std::runtime_error(cfg.binaryName + " routing: the units"
                + loop + " form a loop in which NO unit holds an inventory"
                " (all quasiSteady) -- such a loop has no time constant and"
                " is a steady recycle.  Put a vessel (e.g. dynamicCSTR) on"
                " the loop, or solve it with choupoSolve's tear machinery.");
        }
        if (!algebraicOrder.empty())
        {
            std::cout << "[routing] algebraic (quasi-steady) units solved per"
                         " accepted state, in order:";
            for (auto i : algebraicOrder) std::cout << " " << unitNames[i];
            std::cout << "\n";
        }
    }
    //  A CLOSED LOOP MUST HAVE A UNIT THAT SETS ITS FLOW (TI-02, 2026-11-12).
    //  A constant-volume vessel spills what it is fed and every quasi-steady
    //  unit's outflow is a function of its inflow, so on a loop made only of
    //  such units nothing says how much circulates.  When the loop is fed
    //  from outside (a domain inlet or a stream from another part of the
    //  plant entering one of its units, e.g. the `Feed` of a mixer) the
    //  circulating flow is a BALANCE of that feed and the splits; when a
    //  vessel on it has an outflow law (`volumeMode variable`, `dynamicTank`)
    //  that law sets it; when nothing leaves it the flow is simply the one
    //  the 0/ files declare and stays.  The remaining case -- NO feed, NO
    //  flow-setting unit, and material LEAVING the loop (a permeate, a bleed)
    //  -- has a circulating flow that shrinks by what leaves at every
    //  accepted step, so the answer depends on the time step.  It is a
    //  mis-posed case and is refused here, before integrating, by name.
    {
        const std::size_t nU = units.size();
        std::vector<std::vector<char>> reach(nU, std::vector<char>(nU, 0));
        for (const auto& r : routes) reach[r.from][r.to] = 1;
        for (std::size_t k = 0; k < nU; ++k)
            for (std::size_t i = 0; i < nU; ++i)
                if (reach[i][k])
                    for (std::size_t j = 0; j < nU; ++j)
                        if (reach[k][j]) reach[i][j] = 1;
        std::map<std::string, std::size_t> producer;
        for (std::size_t i = 0; i < unitList.size(); ++i)
            if (unitList[i]->found("outputs"))
                for (const auto& w : unitList[i]->lookupWordList("outputs"))
                    producer[w] = i;
        std::vector<char> seen(nU, 0);
        for (std::size_t i = 0; i < nU; ++i)
        {
            if (seen[i] || !reach[i][i]) continue;
            std::vector<std::size_t> scc;
            std::vector<char> in(nU, 0);
            for (std::size_t j = 0; j < nU; ++j)
                if (j == i || (reach[i][j] && reach[j][i]))
                { scc.push_back(j); in[j] = 1; seen[j] = 1; }
            bool setsFlow = false, fedFromOutside = false;
            std::vector<std::string> leaks, loopStreams;
            for (auto u : scc)
            {
                if (units[u]->setsOutletFlow()) setsFlow = true;
                std::vector<std::string> ins;
                if (unitList[u]->found("inputs"))
                    ins = unitList[u]->lookupWordList("inputs");
                else if (unitList[u]->found("in"))
                    ins = { unitList[u]->lookupWord("in") };
                for (const auto& w : ins)
                {
                    auto it = producer.find(w);
                    if (it == producer.end() || !in[it->second])
                        fedFromOutside = true;
                }
                if (unitList[u]->found("outputs"))
                {
                    const auto outs = unitList[u]->lookupWordList("outputs");
                    for (std::size_t k = 0; k < outs.size(); ++k)
                    {
                        bool stays = false;
                        for (const auto& r : routes)
                            if (r.from == u && r.fromPort == k && in[r.to])
                            { stays = true; loopStreams.push_back(r.stream); }
                        if (!stays) leaks.push_back(outs[k]);
                    }
                }
            }
            if (setsFlow || fedFromOutside || leaks.empty()) continue;
            auto join = [](const std::vector<std::string>& v)
            {
                std::string s;
                for (const auto& w : v) s += (s.empty() ? "" : ", ") + w;
                return s;
            };
            std::vector<std::string> names;
            for (auto u : scc) names.push_back(unitNames[u]);
            throw std::runtime_error(cfg.binaryName + " routing: the loop through"
                " units [" + join(names) + "] (streams " + join(loopStreams)
                + ") has NO unit that sets its circulating flow, no feed"
                " entering it, and material LEAVING it (" + join(leaks) + ").  Every"
                " vessel on it spills what it is fed and every quasi-steady unit's"
                " outflow follows its inflow, so the circulating flow would shrink"
                " by what leaves at every accepted step and the answer would"
                " depend on the time step.  Fix the case so something sets the"
                " flow: feed the loop from outside (a `mixer` wrapped as"
                " `quasiSteady` with a domain inlet in front of a vessel, as"
                " unsteady03_nf_feed_and_bleed_startup does, so the flow is the"
                " balance of feed and splits), or put on it a vessel with an"
                " outflow law (a `dynamicCSTR` with `volumeMode variable` and an"
                " `outflow {}` block, valve or manipulated flow, or a `dynamicTank`).");
        }
    }
    auto applyRoutes = [&]()
    {
        for (auto u : algebraicOrder)
        {
            for (const auto& r : routes)
                if (r.to == u)
                    units[r.to]->setInletStreamAt(r.toPort,
                        units[r.from]->outletStreamAt(r.fromPort));
            units[u]->refresh();
        }
        for (const auto& r : routes)
            if (units[r.to]->hasInventory())
                units[r.to]->setInletStreamAt(r.toPort,
                    units[r.from]->outletStreamAt(r.fromPort));
    };
    //  With algebraic units present the loop is brought to ONE instant
    //  before the first step, so every vessel starts on a feed consistent
    //  with its neighbours.  Without them nothing changes: a vessel chain
    //  keeps its declared t = 0 faces, byte-identical to before the seam.
    if (!algebraicOrder.empty()) applyRoutes();

    // ---- Build controllers -------------------------------------------
    std::vector<std::unique_ptr<Controller>> controllers;
    std::vector<std::string>                  ctrlNames;
    std::vector<std::string>                  ctrlPvUnits, ctrlMvUnits;   // views only
    if (fsDict->found("controllers"))
    {
        auto ctrlList = fsDict->lookupDictList("controllers");
        controllers.reserve(ctrlList.size());
        ctrlNames.reserve(ctrlList.size());
        for (const auto& cDict : ctrlList)
        {
            const std::string cname = cDict->lookupWord("name");
            const std::string ctype = cDict->lookupWord("type");
            //  A routed inlet and a controller actuator on the SAME feed
            //  face would fight silently (the route re-writes the face at
            //  every accepted step, after the controller fired) -- refused
            //  by name, never resolved by ordering.
            if (!routes.empty() && cDict->found("actuator"))
            {
                auto act = cDict->subDict("actuator");
                const std::string tgt = act->lookupWordOrDefault("unit", "");
                for (const auto& r : routes)
                    if (unitNames[r.to] == tgt && act->found("inletField"))
                        throw std::runtime_error(cfg.binaryName + " routing:"
                            " controller '" + cname + "' actuates an inlet"
                            " field of unit '" + tgt + "', whose inlet is"
                            " ROUTED from '" + unitNames[r.from] + "' --"
                            " the route would overwrite the controller at"
                            " every step.  Actuate the UPSTREAM unit's"
                            " inlet, or drop the route.");
            }
            auto c = Controller::New(ctype);
            c->setName(cname);
            c->initialise(cDict, findUnit);
            //  the unit of what it measures and drives, from the labels the
            //  case names (declared views only)
            {
                auto labelOf = [&](const char* blk, const char* key)
                {
                    if (!cDict->found(blk)) return std::string();
                    auto b = cDict->subDict(blk);
                    return b->found(key)
                        ? views::stateLabelUnit(b->lookupWord(key)) : std::string();
                };
                ctrlPvUnits.push_back(labelOf("measurement", "cv"));
                ctrlMvUnits.push_back(labelOf("actuator", "mv"));
            }
            ctrlNames.push_back(cname);
            controllers.push_back(std::move(c));
        }
    }

    if (!controllers.empty())
    {
        std::cout << "Controllers:    ";
        for (const auto& n : ctrlNames) std::cout << "  " << n;
        std::cout << "\n";
    }
    std::cout << "\n";

    // ---- solutionControl writer (on by default) ------------------------
    //  The time directory IS the real physical time (seconds), in the layout
    //  of `0/`: each stream a file, each vessel's holdup under
    //  internalStates/.  A restart needs the plant's state, and that is what
    //  is written; a CONTROLLER's memory (a PID's integral, where a schedule
    //  stands) is not a unit's interior and is not in it -- said once here.
    std::unique_ptr<SolutionWriter> solWriter;
    if (solutionCtl.write && writeOutputs)
    {
        std::vector<std::string> compNames;
        compNames.reserve(thermo.n());
        for (std::size_t i = 0; i < thermo.n(); ++i)
            compNames.push_back(thermo.comp(i).name());
        solWriter = std::make_unique<SolutionWriter>(
            fs::current_path().string(), solutionCtl, std::move(compNames));
        if (fsDict->found("controllers") && vb >= 1)
            std::cout << "[state] the <t>/ directories hold the PLANT's state"
                         " (streams + vessel holdups); a controller's memory"
                         " (a PID's integral, a schedule's clock) is not a"
                         " unit's interior and is not written -- a restart"
                         " from one restarts the loop.\n";
    }

    // ---- RTD tracer-experiment accumulator (2026-08-23) -------------
    //  Declared: `rtd { unit <name>; tracer <component>; }` in controlDict.
    //  The engine integrates the OUTLET tracer molar flow on the SAME
    //  accepted-step trapezoid as the balance ledger (a different
    //  quadrature would make the moments a numerics artefact) and reports
    //  the response moments: area S0 = int n dt, tbar = S1/S0,
    //  sigma2 = S2/S0 - tbar^2.  The case header does the RTD arithmetic
    //  (moment additivity: tbar_out = tbar_in + tau for ANY inlet shape on
    //  a linear vessel) -- the engine measures, it does not deconvolve.
    struct RtdAcc
    {
        bool   on = false;
        DynamicUnitOperation* unit = nullptr;
        std::size_t tracer = 0;
        std::string unitName, tracerName;
        bool   havePrev = false;
        scalar prevT = 0.0, prevN = 0.0, peakN = 0.0;
        scalar S0 = 0.0, S1 = 0.0, S2 = 0.0;
        std::vector<std::pair<scalar,scalar>> trace;   // (t, n_tracer)
    } rtd;
    if (controlDict->found("rtd"))
    {
        auto rd = controlDict->subDict("rtd");
        rtd.unitName   = rd->lookupWord("unit");
        rtd.tracerName = rd->lookupWord("tracer");
        for (const auto& u : units)
            if (u->name() == rtd.unitName) rtd.unit = u.get();
        if (!rtd.unit)
            throw std::runtime_error("rtd: unit '" + rtd.unitName
                + "' is not a dynamic unit of this case -- name one of the"
                " flowsheet's units.");
        bool found = false;
        for (std::size_t i = 0; i < thermo.n(); ++i)
            if (thermo.comp(i).name() == rtd.tracerName)
            { rtd.tracer = i; found = true; }
        if (!found)
            throw std::runtime_error("rtd: tracer '" + rtd.tracerName
                + "' is not a component of this case's thermophysical"
                " system -- declare it there (an RTD tracer is a component"
                " like any other, ideally inert).");
        rtd.on = true;
        std::cout << "[rtd] tracer experiment armed: outlet of '"
                  << rtd.unitName << "', tracer '" << rtd.tracerName
                  << "' -- moments on the accepted-step trapezoid\n";
    }
    // ---- Frequency-response measurement (2026-08-23) -----------------
    //  Declared: `frequencyResponse { unit <u>; tracer <c>; frequency <Hz>;
    //  discardCycles <n>; fitCycles <m>; }`.  The engine samples the outlet
    //  tracer molar flow on the accepted-step grid, discards the start-up
    //  transient, and least-squares fits a + b sin(wt) + c cos(wt) over the
    //  fit window -- amplitude ratio and phase lag against the case's own
    //  declared drive (mean/amplitude/frequency are the CASE's numbers; a
    //  frequency that does not match the drive shows up as a large fit
    //  residual, which is REPORTED, not hidden).
    struct FrAcc
    {
        bool on = false;
        DynamicUnitOperation* unit = nullptr;
        std::size_t tracer = 0;
        std::string unitName, tracerName;
        scalar freqHz = 0.0, tFitStart = 0.0, tFitEnd = 0.0;
        std::vector<std::pair<scalar,scalar>> samples;   // (t, n_tracer)
    } fr;
    if (controlDict->found("frequencyResponse"))
    {
        auto fd = controlDict->subDict("frequencyResponse");
        fr.unitName   = fd->lookupWord("unit");
        fr.tracerName = fd->lookupWord("tracer");
        //  `frequency` XOR `reference <signalController>` -- with a
        //  reference the frequency is READ FROM THE DRIVE, its one home,
        //  which is what lets an outer sweep vary the drive alone.
        const bool hasF = fd->found("frequency");
        const bool hasR = fd->found("reference");
        if (hasF == hasR)
            throw std::runtime_error("frequencyResponse: declare `frequency`"
                " XOR `reference <signalControllerName>` (with a reference"
                " the frequency is read from the drive itself).");
        if (hasF)
            fr.freqHz = fd->lookupScalar("frequency");
        else
        {
            const std::string ref = fd->lookupWord("reference");
            for (const auto& c : controllers)
                if (c->name() == ref)
                    if (auto* sc = dynamic_cast<SignalController*>(c.get()))
                        fr.freqHz = sc->signal()->frequencyHz();
            if (fr.freqHz <= 0.0)
                throw std::runtime_error("frequencyResponse: reference '"
                    + ref + "' is not a Signal controller with a periodic"
                    " signal -- name the sine drive.");
        }
        const scalar nDisc = fd->lookupScalar("discardCycles");
        const scalar nFit  = fd->lookupScalar("fitCycles");
        if (fr.freqHz <= 0.0 || nDisc < 0.0 || nFit <= 0.0)
            throw std::runtime_error("frequencyResponse: frequency and"
                " fitCycles must be positive (discardCycles >= 0).");
        for (const auto& u : units)
            if (u->name() == fr.unitName) fr.unit = u.get();
        if (!fr.unit)
            throw std::runtime_error("frequencyResponse: unit '" + fr.unitName
                + "' is not a dynamic unit of this case.");
        bool found = false;
        for (std::size_t i = 0; i < thermo.n(); ++i)
            if (thermo.comp(i).name() == fr.tracerName)
            { fr.tracer = i; found = true; }
        if (!found)
            throw std::runtime_error("frequencyResponse: tracer '"
                + fr.tracerName + "' is not a component of this case.");
        const scalar period = 1.0 / fr.freqHz;
        fr.tFitStart = nDisc * period;
        fr.tFitEnd   = (nDisc + nFit) * period;
        fr.on = true;
        std::cout << "[frequencyResponse] armed: outlet of '" << fr.unitName
                  << "', tracer '" << fr.tracerName << "', f = " << fr.freqHz
                  << " Hz; fit window [" << fr.tFitStart << ", " << fr.tFitEnd
                  << "] s (" << nDisc << " cycles discarded, " << nFit
                  << " fitted)\n";
    }
    auto frAccept = [&](scalar tNow)
    {
        if (!fr.on || tNow < fr.tFitStart || tNow > fr.tFitEnd) return;
        const ContinuousStream out = fr.unit->outletStream();
        fr.samples.emplace_back(tNow, out.F * out.component(fr.tracer));
    };

    auto rtdAccept = [&](scalar tNow)
    {
        if (!rtd.on) return;
        const ContinuousStream out = rtd.unit->outletStream();
        const scalar n = out.F * out.component(rtd.tracer);   // kmol/s
        if (rtd.havePrev)
        {
            const scalar dt2 = tNow - rtd.prevT;
            if (dt2 > 0.0)
            {
                const scalar nm  = 0.5 * (rtd.prevN + n);
                const scalar tm  = 0.5 * (rtd.prevT + tNow);
                rtd.S0 += nm * dt2;
                rtd.S1 += nm * tm * dt2;
                //  t^2 by the trapezoid of t^2*n, not tm^2*nm -- second
                //  moments are where midpoint shortcuts bite.
                rtd.S2 += 0.5 * (rtd.prevN * rtd.prevT * rtd.prevT
                                 + n * tNow * tNow) * dt2;
            }
        }
        rtd.peakN = std::max(rtd.peakN, n);
        rtd.trace.emplace_back(tNow, n);
        rtd.prevT = tNow; rtd.prevN = n; rtd.havePrev = true;
    };

    // ---- Trajectory CSV header --------------------------------------
    std::ofstream csv;
    if (writeOutputs) csv.open("trajectory.csv");
    if (writeOutputs && !csv)
        throw std::runtime_error(cfg.binaryName + ": cannot open trajectory.csv");
    csv << "t";
    for (const auto& u : units)
        for (const auto& lbl : u->stateLabels())
            csv << "," << u->name() << "." << lbl;
    //  A controller WITHOUT a measurement (a Schedule: hasPV() false) has
    //  no PV and no set-point distinct from what it drives -- it writes ONE
    //  column, its MV.  Until 2026-09-03 every controller wrote the SP/PV/MV
    //  triple, so a schedule published `PV = 0.0` at every instant and a
    //  `PV_final 0` KPI: an absence printed as a measurement of zero, on
    //  the machine surfaces a student plots.  The console echo below had
    //  already made this distinction; the CSV and the KPIs now agree with it.
    for (const auto& c : controllers)
    {
        if (c->hasPV())
            csv << "," << c->name() << ".SP,"
                << c->name() << ".PV,"
                << c->name() << ".MV";
        else
            csv << "," << c->name() << ".MV";
    }
    csv << "\n";

    //  The write grid kept in memory ONLY when views are declared and this is
    //  the direct pass (`writeOutputs`), one record per unit and controller.
    std::vector<views::TimeSeriesRecord> viewHistory;
    if (viewReader && writeOutputs)
    {
        for (const auto& u : units)
        {
            views::TimeSeriesRecord rec;
            rec.name = u->name();
            rec.type = u->type();
            rec.columns = u->stateLabels();
            for (const auto& l : rec.columns)
                rec.columnUnits.push_back(views::stateLabelUnit(l));
            viewHistory.push_back(std::move(rec));
        }
        for (std::size_t ci = 0; ci < controllers.size(); ++ci)
        {
            views::TimeSeriesRecord rec;
            rec.name = controllers[ci]->name();
            rec.type = controllers[ci]->type();
            if (controllers[ci]->hasPV())
            {
                rec.columns = { "SP", "PV", "MV" };
                rec.columnUnits = { ctrlPvUnits[ci], ctrlPvUnits[ci], ctrlMvUnits[ci] };
            }
            else
            {
                rec.columns = { "MV" };
                rec.columnUnits = { ctrlMvUnits[ci] };
            }
            viewHistory.push_back(std::move(rec));
        }
    }

    auto writeSnapshot = [&](scalar t)
    {
        if (!viewHistory.empty())
        {
            std::size_t h = 0;
            for (const auto& u : units)
            {
                auto& rec = viewHistory[h++];
                rec.t.push_back(t);
                rec.rows.push_back(u->stateVector());
            }
            for (const auto& c : controllers)
            {
                auto& rec = viewHistory[h++];
                rec.t.push_back(t);
                if (c->hasPV())
                    rec.rows.push_back({ c->setpoint(), c->lastCV(), c->lastMV() });
                else
                    rec.rows.push_back({ c->lastMV() });
            }
        }
        csv << std::scientific << std::setprecision(8) << t;
        for (const auto& u : units)
            for (auto v : u->stateVector())
                csv << "," << v;
        for (const auto& c : controllers)
        {
            if (c->hasPV())
                csv << "," << c->setpoint()
                    << "," << c->lastCV();
            csv << "," << c->lastMV();
        }
        csv << "\n";

        // OpenFOAM-style real-time instant, in the layout of `0/`: every
        // stream ONE file, every vessel's holdup under internalStates/.
        //
        // The `0/` directory is the AUTHORED initial state (the single source of
        // truth the seed reads back) -- the writer NEVER overwrites it.  Physical
        // transient snapshots are 0.01/ 50/ 100/ ... (t > 0 only).
        if (solWriter && std::abs(t) > 1.0e-9)
        {
            std::vector<InternalStateIO::Holdup> holdups;
            holdups.reserve(units.size());
            for (const auto& u : units)
            {
                DynamicUnitOperation::HoldupRecord r;
                if (!u->holdupRecord(r)) continue;          // no inventory
                InternalStateIO::Holdup h;
                h.unit        = u->name();
                h.equipment   = u->type();
                h.T           = r.T;
                h.P           = r.P;
                h.V           = r.V;
                h.moles       = r.n;
                h.notRestored = r.notRestored;
                // The labelled state vector's other entries ride as extras --
                // derived views (F_in, z_in, ...) for the reader, never read
                // back -- plus the jacket temperature a controller drives.
                const auto labels = u->stateLabels();
                const auto vals   = u->stateVector();
                for (std::size_t i = 0; i < labels.size() && i < vals.size(); ++i)
                {
                    const std::string& lbl = labels[i];
                    if (lbl == "T" || lbl.rfind("n_", 0) == 0) continue;
                    h.extras.emplace_back(lbl, vals[i]);
                }
                const auto cvs = u->availableCVs();
                if (std::find(cvs.begin(), cvs.end(), std::string("T_jacket"))
                        != cvs.end())
                    h.extras.emplace_back("T_jacket", u->getCV("T_jacket"));
                holdups.push_back(std::move(h));
            }

            // Every declared stream, ONE file, named by the stream.  A stream
            // that feeds a unit is written as the value that unit HOLDS on
            // that port (what it integrates the next step on -- the value a
            // restart must start it from); a stream nothing consumes is its
            // producer's outlet.
            auto toProcess = [&](const std::string& nm, const ContinuousStream& c)
            {
                ProcessStream ps;
                ps.name = nm;
                ps.F = c.F;  ps.T = c.T;  ps.P = c.P;
                ps.z = c.z;
                ps.z.resize(thermo.n(), 0.0);
                ps.s.assign(thermo.n(), 0.0);
                ps.vf = 0.0;              // no phase travels on a dynamic stream
                ps.phasePinned = false;
                return ps;
            };
            std::map<std::string, ProcessStream> streams;
            for (std::size_t i = 0; i < units.size(); ++i)
            {
                const auto outs = declaredOutputs(unitList[i]);
                for (std::size_t k = 0; k < outs.size(); ++k)
                    streams[outs[k]] = toProcess(outs[k], units[i]->outletStreamAt(k));
            }
            for (std::size_t i = 0; i < units.size(); ++i)
            {
                const auto ins = declaredInputs(unitList[i]);
                for (std::size_t k = 0; k < ins.size(); ++k)
                    streams[ins[k]] = toProcess(ins[k], units[i]->inletStreamAt(k));
            }
            solWriter->writeDynamicInstant(t, cfg.instantTag, holdups, streams,
                                           thermo);
        }
    };

    // ---- Time loop ---------------------------------------------------
    std::cout << (adaptive
                    ? "Time integration  (adaptive Rosenbrock23 between samples, "
                      "sample dt = "
                    : "Time integration  (RK4 inside units, dt = ")
              << deltaT << " s):\n";
    // ONE width per column, shared by the header and every data row.  A
    // fixed setw(14) let a longer label ("reactor.n_compA", 15 chars)
    // overflow and shift every header to its right: on ctrl01 the drift
    // reached a full column, so the last data column (MV) sat under the
    // TC1.PV label -- a student reads the controller OUTPUT as the
    // MEASUREMENT.  Width = max(14, label + 1); data rows use the same
    // vector, so header and numbers cannot shear again.
    std::vector<std::string> columnLabels;
    for (const auto& u : units)
        for (const auto& lbl : u->stateLabels())
            columnLabels.push_back(u->name() + "." + lbl);
    for (const auto& c : controllers)
    {
        if (c->hasPV()) columnLabels.push_back(c->name() + ".PV");
        columnLabels.push_back(c->name() + ".MV");
    }
    std::vector<int> columnWidths;
    for (const auto& lbl : columnLabels)
        columnWidths.push_back(std::max<int>(14, int(lbl.size()) + 1));

    if (verbosity >= 3)
    {
        std::cout << "      t [s]    ";
        for (std::size_t i = 0; i < columnLabels.size(); ++i)
            std::cout << std::setw(columnWidths[i]) << columnLabels[i];
        std::cout << "\n";
    }

    auto echoLine = [&](scalar t)
    {
        std::cout << "  " << std::setw(9) << std::fixed << std::setprecision(2) << t << "  ";
        std::size_t col = 0;
        for (const auto& u : units)
            for (auto v : u->stateVector())
                std::cout << std::setw(columnWidths[col++])
                          << std::scientific << std::setprecision(5) << v;
        for (const auto& c : controllers)
        {
            if (c->hasPV())
                std::cout << std::setw(columnWidths[col++])
                          << std::scientific << std::setprecision(5)
                          << c->lastCV();
            std::cout << std::setw(columnWidths[col++])
                      << std::scientific << std::setprecision(5) << c->lastMV();
        }
        std::cout << "\n";
    };

    // ---- Balance ledger (material + elements; energy claims honestly) ----
    //  Integrated IN the time loop on ACCEPTED states: fixed-step samples the
    //  post-controller rate on the left and the stepped state on the right of
    //  every dt; adaptive accepts through the state-aware integrator hook.
    //  Availability is a claim: any unit whose snapshot refuses, or a mixed
    //  ODE/non-ODE adaptive interval, withholds the WHOLE ledger naming why.
    struct CtrlBalanceLedger
    {
        bool                     available = true;
        std::string              reason;
        std::vector<std::string> comps;
        sVector N0, Ncur;                 // inventory kmol
        sVector cumIn, cumOut;            // kmol
        sVector prevIn, prevOut;          // kmol/s at the previous sample
        scalar  prevT = 0.0;
        bool    havePrev = false;
        std::string energyReason;         // first refusing energy claim
        //  ---- ENERGY, on exactly the same footing as the material rung ----
        //  A stored functional whose change is measured against what crossed
        //  the boundary.  It exists here only when EVERY unit claims a
        //  physical functional; one refusal withholds the rung and names it,
        //  the same way a dimension mismatch withholds the material one.
        bool    energyAvailable = true;
        scalar  H0 = 0.0, Hcur = 0.0;     // kJ, stored
        scalar  cumHin = 0.0, cumHout = 0.0, cumQ = 0.0;   // kJ
        scalar  prevHin = 0.0, prevHout = 0.0, prevQ = 0.0; // kW
        std::ofstream csv;

        void refuse(const std::string& why)
        { if (available) { available = false; reason = why; } }
    };
    CtrlBalanceLedger ledger;
    if (writeOutputs) ledger.csv.open("balanceTrajectory.csv");
    // Element columns are decided AT INIT: if every loaded formula parses,
    // the trajectory carries per-element series; otherwise the elemental
    // claim is withheld (named in the metadata sidecar, never a zero).
    std::vector<std::string> ledgerElems;      // wide-format element columns
    std::vector<std::map<std::string, scalar>> compAtoms;  // per component
    bool ledgerElemsAvailable = true;
    bool ledgerElemsPartial = false;
    std::string ledgerElemsReason;
    std::vector<ElementalResolution> ledgerElemRes;
    std::vector<char> ledgerElemRelevant;
    // Promote the elemental state for a component that has become part of
    // the accounted set (at init, or at the first accepted snapshot where
    // it carries inventory/flow).  The FINAL meta rewrite carries the
    // promoted truth; the GUI's metadata sovereignty keeps contradictory
    // columns undrawn.
    std::function<void(std::size_t)> markElemRelevant =
        [&](std::size_t i)
    {
        if (i >= ledgerElemRelevant.size() || ledgerElemRelevant[i]) return;
        ledgerElemRelevant[i] = 1;
        const auto& er = ledgerElemRes[i];
        if (er.completeness
            == ElementalResolution::Completeness::unavailable)
        {
            ledgerElemsAvailable = false;
            if (!ledgerElemsReason.empty()) ledgerElemsReason += "; ";
            ledgerElemsReason += ledger.comps[i] + " (" + er.reason + ")";
        }
        else if (er.completeness
                 == ElementalResolution::Completeness::partial)
        {
            ledgerElemsPartial = true;
            if (!ledgerElemsReason.empty()) ledgerElemsReason += "; ";
            ledgerElemsReason += ledger.comps[i] + " (PARTIAL, unaccounted "
                + std::to_string(er.unaccountedMassFraction) + " kg/kg)";
        }
    };
    //  The instantaneous energy rates that ride with the material ones.
    //  Gathered in the SAME sweep, from the SAME snapshots, so the two rungs
    //  can never be sampled at different states.
    struct EnergyRates { scalar hIn = 0, hOut = 0, q = 0, stored = 0; };
    EnergyRates erates;
    auto gatherRates = [&](sVector& in, sVector& out, sVector& inv) -> bool
    {
        in.assign(ledger.comps.size(), 0.0);
        out.assign(ledger.comps.size(), 0.0);
        inv.assign(ledger.comps.size(), 0.0);
        erates = EnergyRates{};
        for (const auto& u : units)
        {
            const auto bs = u->balanceSnapshot();
            if (!bs.materialAvailable)
            { ledger.refuse(u->name() + ": " + bs.materialReason); return false; }
            if (bs.componentNames != ledger.comps)
            { ledger.refuse(u->name() + ": component set differs from the"
                            " ledger's -- no common basis"); return false; }
            if (bs.inventory.size() != ledger.comps.size())
            { ledger.refuse(u->name() + ": inventory dimension "
                            + std::to_string(bs.inventory.size())
                            + " != component set "
                            + std::to_string(ledger.comps.size()));
              return false; }
            for (auto v : bs.inventory)
                if (!std::isfinite(v))
                { ledger.refuse(u->name() + ": non-finite inventory");
                  return false; }
            for (std::size_t i = 0; i < inv.size(); ++i)
                inv[i] += bs.inventory[i];
            for (const auto& fc : bs.faces)
            {
                if (fc.role == BalanceFace::Role::internal_) continue;
                if (fc.molarFlows.size() != ledger.comps.size())
                { ledger.refuse(u->name() + ": face '" + fc.id
                                + "' dimension "
                                + std::to_string(fc.molarFlows.size())
                                + " != component set");
                  return false; }
                for (auto v : fc.molarFlows)
                    if (!std::isfinite(v))
                    { ledger.refuse(u->name() + ": non-finite flow on face '"
                                    + fc.id + "'");
                      return false; }
                auto& acc = (fc.direction == BalanceFace::Direction::in)
                            ? in : out;
                for (std::size_t i = 0; i < acc.size(); ++i)
                    acc[i] += fc.molarFlows[i];
            }
            if (!bs.physicalEnergyAvailable)
            {
                if (ledger.energyReason.empty())
                    ledger.energyReason = u->name() + ": " + bs.energyReason;
                ledger.energyAvailable = false;
            }
            else
            {
                erates.stored += bs.storedEnergy_kJ;
                erates.q      += bs.heatInput_kW;
                for (const auto& fc : bs.faces)
                {
                    if (fc.role == BalanceFace::Role::internal_) continue;
                    if (!std::isfinite(fc.enthalpyFlow_kW))
                    { ledger.energyAvailable = false;
                      if (ledger.energyReason.empty())
                          ledger.energyReason = u->name() + ": non-finite enthalpy"
                              " flow on face '" + fc.id + "'";
                      continue; }
                    ((fc.direction == BalanceFace::Direction::in)
                        ? erates.hIn : erates.hOut) += fc.enthalpyFlow_kW;
                }
                if (!std::isfinite(bs.storedEnergy_kJ)
                    || !std::isfinite(bs.heatInput_kW))
                {
                    ledger.energyAvailable = false;
                    if (ledger.energyReason.empty())
                        ledger.energyReason = u->name() + ": non-finite stored"
                            " energy or heat input";
                }
            }
        }
        return true;
    };
    // Left sample: (re)base the trapezoid AT the current state -- called
    // after every controller fire so no area ever spans an MV discontinuity.
    auto ledgerRebase = [&](scalar tNow)
    {
        if (!ledger.available) return;
        sVector in, out, inv;
        if (!gatherRates(in, out, inv)) return;
        ledger.prevIn = std::move(in);
        ledger.prevOut = std::move(out);
        ledger.prevHin = erates.hIn;
        ledger.prevHout = erates.hOut;
        ledger.prevQ = erates.q;
        ledger.prevT = tNow;
        ledger.havePrev = true;
    };
    // Accepted step: trapezoid from the previous sample to the ACCEPTED
    // state at tNow, then advance the base.
    auto ledgerAccept = [&](scalar tNow)
    {
        if (!ledger.available || !ledger.havePrev) return;
        sVector in, out, inv;
        if (!gatherRates(in, out, inv)) return;
        const scalar dt2 = tNow - ledger.prevT;
        if (dt2 > 0.0)
        {
            for (std::size_t i = 0; i < ledger.comps.size(); ++i)
            {
                ledger.cumIn[i]  += 0.5 * (ledger.prevIn[i]  + in[i])  * dt2;
                ledger.cumOut[i] += 0.5 * (ledger.prevOut[i] + out[i]) * dt2;
            }
            //  SAME trapezoid, same interval, same accepted states: the two
            //  rungs are integrated together or they are integrated
            //  differently, and a difference in quadrature would show up as
            //  a first-law residual that is really a numerics artefact.
            ledger.cumHin  += 0.5 * (ledger.prevHin  + erates.hIn)  * dt2;
            ledger.cumHout += 0.5 * (ledger.prevHout + erates.hOut) * dt2;
            ledger.cumQ    += 0.5 * (ledger.prevQ    + erates.q)    * dt2;
        }
        // Promotion: a component entering the accounted set at t > 0
        // (inventory or boundary flow becomes nonzero) promotes its
        // elemental state from this accepted snapshot on.
        for (std::size_t i = 0; i < ledger.comps.size(); ++i)
            if (!ledgerElemRelevant.empty() && !ledgerElemRelevant[i]
                && (inv[i] != 0.0 || in[i] != 0.0 || out[i] != 0.0))
                markElemRelevant(i);
        ledger.prevIn = std::move(in);
        ledger.prevOut = std::move(out);
        ledger.prevHin = erates.hIn;
        ledger.prevHout = erates.hOut;
        ledger.prevQ = erates.q;
        ledger.prevT = tNow;
        ledger.Ncur = inv;
        ledger.Hcur = erates.stored;
        if (ledger.csv.is_open())
        {
            // MASS and ELEMENTS are the conservation laws; total moles are
            // not (a reaction changes them without violating either).
            scalar mInv = 0, mIn = 0, mOut = 0;
            for (std::size_t i = 0; i < ledger.comps.size(); ++i)
            {
                const scalar MW = thermo.comp(i).MW();
                mInv += inv[i] * MW;
                mIn  += ledger.cumIn[i] * MW;
                mOut += ledger.cumOut[i] * MW;
            }
            scalar m0 = 0;
            for (std::size_t i = 0; i < ledger.comps.size(); ++i)
                m0 += ledger.N0[i] * thermo.comp(i).MW();
            ledger.csv << std::scientific << std::setprecision(9)
                       << tNow << "," << mInv << "," << mIn << ","
                       << mOut << ","
                       << ((mInv - m0) - (mIn - mOut));
            for (const auto& e : ledgerElems)
            {
                scalar aInv = 0, a0 = 0, aIn = 0, aOut = 0;
                for (std::size_t i = 0; i < ledger.comps.size(); ++i)
                {
                    auto it2 = compAtoms[i].find(e);
                    if (it2 == compAtoms[i].end()) continue;
                    const scalar na = it2->second;
                    aInv += na * inv[i];
                    a0   += na * ledger.N0[i];
                    aIn  += na * ledger.cumIn[i];
                    aOut += na * ledger.cumOut[i];
                }
                ledger.csv << "," << aInv << ","
                           << ((aInv - a0) - (aIn - aOut));
            }
            if (ledger.energyAvailable)
                ledger.csv << "," << erates.stored << "," << ledger.cumHin
                           << "," << ledger.cumHout << "," << ledger.cumQ
                           << ","
                           << ((erates.stored - ledger.H0)
                               - (ledger.cumHin - ledger.cumHout + ledger.cumQ));
            ledger.csv << "\n";
        }
    };
    {
        // Initialise from the units' first snapshots.
        bool first = true;
        for (const auto& u : units)
        {
            const auto bs = u->balanceSnapshot();
            if (!bs.materialAvailable)
            { ledger.refuse(u->name() + ": " + bs.materialReason); break; }
            if (first) { ledger.comps = bs.componentNames; first = false; }
        }
        if (ledger.available && !ledger.comps.empty())
        {
            ledger.N0.assign(ledger.comps.size(), 0.0);
            ledger.cumIn.assign(ledger.comps.size(), 0.0);
            ledger.cumOut.assign(ledger.comps.size(), 0.0);
            sVector in, out, inv;
            if (gatherRates(in, out, inv)) ledger.N0 = inv;
            ledger.Ncur = ledger.N0;
            ledger.H0 = erates.stored;
            ledger.Hcur = ledger.H0;
            // Parse every formula ONCE: the element columns exist only when
            // the whole component set decomposes.
            compAtoms.resize(ledger.comps.size());
            std::set<std::string> symbols;
            // The elemental claim is a property of the ACCOUNTED set: a
            //  component whose inventory and faces are zero cannot withdraw
            //  or dilute the seal.  Relevance is decided from the INITIAL
            //  snapshot here; a component that ENTERS later promotes the
            //  state at its first accepted snapshot (never eternal absence).
            ledgerElemRes.resize(ledger.comps.size());
            ledgerElemRelevant.assign(ledger.comps.size(), false);
            for (std::size_t i = 0; i < ledger.comps.size(); ++i)
            {
                ledgerElemRes[i] = elementalCompositionOf(thermo.comp(i));
                const bool relevant = ledger.N0[i] != 0.0
                    || in[i] != 0.0 || out[i] != 0.0;
                if (relevant) markElemRelevant(i);
                if (ledgerElemRes[i].completeness
                    != ElementalResolution::Completeness::unavailable)
                {
                    compAtoms[i] = ledgerElemRes[i].atoms;
                    for (const auto& [sym, na] : ledgerElemRes[i].atoms)
                    { (void) na; symbols.insert(sym); }
                }
            }
            if (ledgerElemsAvailable)
                ledgerElems.assign(symbols.begin(), symbols.end());
            if (ledger.csv.is_open())
            {
                ledger.csv << "t,mass_inventory_kg,mass_in_cum_kg,"
                              "mass_out_cum_kg,mass_residual_kg";
                for (const auto& e : ledgerElems)
                    ledger.csv << ",elem_" << e << "_inventory_kmolatom"
                               << ",elem_" << e << "_residual_kmolatom";
                if (ledger.energyAvailable)
                    ledger.csv << ",energy_stored_kJ,energy_in_cum_kJ,"
                                  "energy_out_cum_kJ,energy_heat_cum_kJ,"
                                  "energy_residual_kJ";
                ledger.csv << "\n";
            }
        }
    }
    // ONE metadata emission -- written at init and REWRITTEN at the end from
    // the ledger's FINAL state, so a mid-run refusal (dimension, NaN, mixed
    // stepping) can never leave a sidecar claiming what the KPIs withdrew.
    auto writeLedgerMeta = [&]()
    {
        if (!writeOutputs) return;
        std::ofstream meta("balanceTrajectory.meta");
        meta << "key,value\n"
             << "material_available," << (ledger.available ? 1 : 0)
             << "\n";
        if (!ledger.available)
            meta << "material_reason,\"" << ledger.reason << "\"\n"
                 << "trajectory_partial,1\n";
        meta << "elements_available,"
             << ((ledger.available && ledgerElemsAvailable) ? 1 : 0)
             << "\n"
             << "elements_partial,"
             << ((ledger.available && ledgerElemsAvailable
                  && ledgerElemsPartial) ? 1 : 0)
             << "\n";
        if (!ledgerElemsAvailable || ledgerElemsPartial)
            meta << "elements_reason,\"" << ledgerElemsReason << "\"\n";
        const bool energyClaimed = ledger.available && ledger.energyAvailable;
        meta << "energy_available," << (energyClaimed ? 1 : 0) << "\n";
        if (energyClaimed)
            meta << "energy_functional,H\n"
                 << "energy_datum,elements-298.15K\n";
        else
            meta << "energy_reason,\""
                 << (ledger.energyReason.empty()
                     ? std::string("no dynamic units expose an energy"
                                   " functional")
                     : ledger.energyReason) << "\"\n";
    };
    writeLedgerMeta();
    // The t = startTime row: inventory at the initial state, zero
    // accumulations and zero residual -- the plot starts at the start.
    if (ledger.available && ledger.csv.is_open() && !ledger.comps.empty())
    {
        scalar m0 = 0;
        for (std::size_t i = 0; i < ledger.comps.size(); ++i)
            m0 += ledger.N0[i] * thermo.comp(i).MW();
        ledger.csv << std::scientific << std::setprecision(9)
                   << startTime << "," << m0 << ",0,0,0";
        for (const auto& e : ledgerElems)
        {
            scalar a0 = 0;
            for (std::size_t i = 0; i < ledger.comps.size(); ++i)
            {
                auto it2 = compAtoms[i].find(e);
                if (it2 != compAtoms[i].end())
                    a0 += it2->second * ledger.N0[i];
            }
            ledger.csv << "," << a0 << ",0";
        }
        if (ledger.energyAvailable)
            ledger.csv << "," << ledger.H0 << ",0,0,0,0";
        ledger.csv << "\n";
    }

    scalar t         = startTime;
    scalar nextWrite = startTime;
    writeSnapshot(t);
    if (verbosity >= 3) echoLine(t);
    nextWrite += writeInterval;

    if (!adaptive)
    {
        // ---- FIXED-STEP RK4 (today's path --- byte-identical) ---------
        while (t < endTime - 1.0e-12)
        {
            scalar dt = deltaT;
            if (t + dt > endTime) dt = endTime - t;

            // Update controllers FIRST so the unit step sees the new MV.
            // (Causality choice: MV at time t acts on dY/dt in [t, t+dt].)
            for (auto& c : controllers) c->update(t, dt);

            // Ledger LEFT sample AFTER the controller fired: no trapezoid
            // area ever crosses an MV discontinuity with the old rate.
            ledgerRebase(t);

            // Advance each unit by dt with the current MV held constant
            // across the RK4 stages (zero-order hold).  Acceptable for
            // typical dt much smaller than the closed-loop time constant.
            for (auto& u : units) u->step(t, dt);

            t += dt;
            ledgerAccept(t);
            rtdAccept(t);
            frAccept(t);
            applyRoutes();     // next step's inlet = this step's outlet

            if (t >= nextWrite - 1.0e-9 || t >= endTime - 1.0e-12)
            {
                writeSnapshot(t);
                if (verbosity >= 3) echoLine(t);
                nextWrite += writeInterval;
            }
        }
    }
    else
    {
        // ---- ADAPTIVE plant integration between FIXED controller samples ----
        //  THE CONTROL SUBTLETY: a digital controller samples at the FIXED
        //  deltaT grid --- it must NOT adapt with the integrator.  So the
        //  controller fires once per sample interval [t_s, t_s+deltaT]; with
        //  the MV then HELD, the adaptive Rosenbrock23 integrator sub-steps
        //  the plant ODE across that interval.  Writes land on the (possibly
        //  finer or coarser) writeInterval grid WITHOUT re-firing the
        //  controller --- the integrator is just clamped to each write time.
        solver::AdaptiveTimeStepper stepper(adaptSet);

        bool printedHeader = false;
        auto onStep = [&](scalar tEnd, scalar hTaken)
        {
            if (verbosity < 3) return;
            if (!printedHeader)
            {
                std::cout << "    [adaptive plant step history]   t [s]"
                          << "        h [s]\n";
                printedHeader = true;
            }
            std::cout << "                                  "
                      << std::setw(11) << std::scientific << std::setprecision(4) << tEnd
                      << "  " << std::setw(11) << hTaken << "\n";
        };

        scalar nextSample = startTime;     // controller fires on this grid
        while (t < endTime - 1.0e-12)
        {
            // Fire the controllers exactly at each sample instant (held MV).
            if (t >= nextSample - 1.0e-9)
            {
                scalar sampleDt = std::min(deltaT, endTime - t);
                for (auto& c : controllers) c->update(t, sampleDt);
                nextSample += deltaT;
            }

            // Advance the plant to the next clean boundary: the earliest of
            // the next controller sample, the next write, and endTime.  The
            // MV is held across this whole sub-interval.
            scalar tNext = std::min({ nextSample, nextWrite, endTime });
            if (tNext <= t + 1.0e-12)
                tNext = std::min(t + deltaT, endTime);

            // Ledger LEFT sample BEFORE any unit advances (post-controller,
            // pre-step): a snapshot taken after a step is not a left edge.
            ledgerRebase(t);

            std::vector<solver::OdeUnit> odeUnits;
            bool anyNonOde = false;
            for (auto& u : units)
            {
                if (u->hasOdeForm())
                {
                    DynamicUnitOperation* up = u.get();
                    odeUnits.push_back({
                        [up]               { return up->odeState(); },
                        [up](const sVector& y){ up->setOdeState(y); },
                        [up](const sVector& y){ return up->odeDerivative(y); },
                        up->odeNPositive(),
                        up->name(), [up](std::size_t i){ return up->odeRowLabel(i); },
                        {}, {}, false, {}, {} });   // no analytic Jacobian: the finite difference
                }
                else
                {
                    anyNonOde = true;
                    u->step(t, tNext - t);   // non-ODE unit: one fixed step
                }
            }
            if (anyNonOde && !odeUnits.empty())
                // No common accepted-step grid exists across the two kinds:
                // the global ledger refuses rather than fabricate a closure.
                ledger.refuse("mixed ODE and non-ODE units under adaptive"
                              " stepping: no common accepted-step grid");
            //  advance() THROWS IntegrationFailure when the integrator gives
            //  up short of tNext (C178): routing, t = tNext and the write
            //  below are never reached for a state that stopped short, and
            //  under an outerDict the throw is a FAILED evaluation.
            if (!odeUnits.empty())
                stepper.advance(odeUnits, t, tNext, onStep,
                    [&](scalar tEnd, scalar /*hTaken*/)
                    { ledgerAccept(tEnd); rtdAccept(tEnd); frAccept(tEnd); });
            else
            {
                ledgerAccept(tNext);
                rtdAccept(tNext);
                frAccept(tNext);
            }
            //  Routing on the DRIVER grid, not the integrator's sub-steps:
            //  the routed inlet is held across each [t, tNext] exactly as
            //  the MVs are (zero-order hold), so the transport delay is
            //  one driver step under either integrator.
            applyRoutes();

            t = tNext;

            if (t >= nextWrite - 1.0e-9 || t >= endTime - 1.0e-12)
            {
                writeSnapshot(t);
                if (verbosity >= 3) echoLine(t);
                nextWrite += writeInterval;
            }
        }
    }

    csv.close();
    std::cout << "\nTrajectory written: trajectory.csv\n";

    // ---- Final summary ----------------------------------------------
    // 150 s used to print as "1.50000e+02 s" -- scientific-notation state
    // bled from an earlier print (the same format-bleed class as the batch
    // TRANSFER amount).  A clock reads in fixed notation.
    std::cout << "\n=========================  Final state at t = "
              << std::fixed << std::setprecision(2) << t << " s  ===\n"
              << std::defaultfloat << std::setprecision(6);
    for (const auto& u : units)
    {
        const auto labels = u->stateLabels();
        const auto vals   = u->stateVector();
        std::cout << "  Unit: " << u->name() << "  (" << u->type() << ")\n";
        for (std::size_t i = 0; i < labels.size(); ++i)
            std::cout << "    " << std::left << std::setw(20) << labels[i]
                      << std::right << std::scientific << std::setprecision(6)
                      << vals[i] << "\n";
    }
    for (const auto& c : controllers)
    {
        std::cout << "  Controller: " << c->name() << "  (" << c->type() << ")\n"
                  << "    SP = " << std::fixed << std::setprecision(4)
                  << c->setpoint();
        if (c->hasPV())
            std::cout << "    PV = " << c->lastCV();
        else
            std::cout << "    PV = (open-loop -- no measurement)";
        std::cout << "    MV = " << c->lastMV() << "\n";
    }
    std::cout << "==================================================\n";

    // ---- Golden-master emission (same rationale as choupoBatch): the final
    //  state + each controller's terminal SP/PV/MV become pinned KPIs.
    {
        SimulationResult result;
        result.converged = true;
        //  The component set this run loaded -- names, molar masses, coverage.
        //  ONE home (result/ComponentIdentity), shared with choupoSolve and
        //  choupoBatch; it serves BOTH binaries that run this driver
        //  (choupoCtrl and choupoSemiContinuous), which is the whole reason
        //  the driver was extracted.
        stampComponentIdentity(result, thermo);
        for (const auto& u : units)
        {
            auto& k = result.kpis[u->name()];
            k["t_end"] = t;
            const auto labels = u->stateLabels();
            const auto vals   = u->stateVector();
            for (std::size_t i = 0; i < labels.size(); ++i)
                k[labels[i] + "_final"] = vals[i];
        }
        for (const auto& c : controllers)
        {
            auto& k = result.kpis[c->name()];
            //  No PV -> no PV_final and no SP_final: a schedule's terminal
            //  value IS its MV_final (see the trajectory header above).
            if (c->hasPV())
            {
                k["SP_final"] = c->setpoint();
                k["PV_final"] = c->lastCV();
            }
            k["MV_final"] = c->lastMV();
        }

        // ---- RTD moments (engine-owned; the case header does the
        //      tau arithmetic) -----------------------------------------
        if (rtd.on)
        {
            if (rtd.S0 <= 0.0)
                throw std::runtime_error("rtd: the outlet of '"
                    + rtd.unitName + "' carried NO '" + rtd.tracerName
                    + "' over the whole run (S0 = 0) -- the experiment"
                    " never happened.  Drive the tracer with a signal"
                    " (e.g. a pulse on inletField componentMolarFlow."
                    + rtd.tracerName + ").");
            const scalar tbar   = rtd.S1 / rtd.S0;
            const scalar sigma2 = rtd.S2 / rtd.S0 - tbar * tbar;
            auto& rk = result.kpis["rtd"];
            rk["area_kmol"] = rtd.S0;
            rk["tbar_s"]    = tbar;
            rk["sigma2_s2"] = sigma2;
            //  Truncation honesty: the tail the run did not integrate.  A
            //  final flow still a large fraction of the peak means tbar and
            //  sigma2 are biased low, and the number says by how much the
            //  experiment was cut, not how much the moments are off.
            rk["truncation_final_over_peak"] =
                (rtd.peakN > 0.0) ? rtd.prevN / rtd.peakN : 0.0;
            //  THE DIMENSIONLESS SPREAD, published because it is the one
            //  number the RTD lesson is ABOUT and the engine was making the
            //  reader divide two KPIs to get it (found by an independent
            //  glass-box reading, 2026-08-24).  sigma2/tbar^2 is a property
            //  of the MEASURED distribution -- no model is assumed by it.
            //  Its reading as 1/N is the tanks-in-series MODEL's, and the
            //  line below states that as an interpretation, never as a
            //  measurement: a real vessel is not N tanks.
            const scalar varRatio = (tbar > 0.0) ? sigma2 / (tbar * tbar) : 0.0;
            rk["variance_ratio"] = varRatio;
            if (writeOutputs)
            {
                std::filesystem::create_directories("reports/rtd");
                std::ofstream ef("reports/rtd/E.csv");
                ef << "t_s,n_tracer_kmol_s,E_per_s\n";
                for (const auto& [tt, nn] : rtd.trace)
                    ef << tt << "," << nn << "," << (nn / rtd.S0) << "\n";
                //  SAY THE ARTEFACT EXISTS.  It was written and never
                //  named, so a reader following the output alone never
                //  learned the E-curve was on disk -- and the curve, not
                //  its moments, is what the RTD lesson is looking at
                //  (found by an independent glass-box reading, 2026-08-24).
                std::cout << "[rtd] response CURVE -> reports/rtd/E.csv"
                             "  (" << rtd.trace.size() << " rows:"
                             " t_s, n_tracer_kmol_s, E_per_s)\n";
            }
            std::cout << "[rtd] response moments: area " << rtd.S0
                      << " kmol, tbar " << tbar << " s, sigma2 " << sigma2
                      << " s^2 (final/peak " << rk["truncation_final_over_peak"]
                      << ")\n";
            std::cout << "[rtd] spread: sigma2/tbar^2 = " << varRatio
                      << " (dimensionless -- a property of the measured"
                      << " distribution).  READ THROUGH the tanks-in-series"
                      << " MODEL this is 1/N, i.e. N = "
                      << ((varRatio > 0.0) ? 1.0 / varRatio : 0.0)
                      << " equal tanks; 1 = one mixed tank, 0 = plug flow."
                      << "  The model is the reading, not the measurement.\n";
        }

        // ---- Frequency-response fit (engine-owned) ----------------------
        if (fr.on)
        {
            if (fr.samples.size() < 8)
                throw std::runtime_error("frequencyResponse: only "
                    + std::to_string(fr.samples.size()) + " sample(s) in the"
                    " fit window -- endTime must reach past (discardCycles +"
                    " fitCycles) periods.");
            //  Normal equations of y ~ a + b sin(wt) + c cos(wt): 3x3,
            //  solved in closed form via solver::gaussSolve.
            const scalar w = 2.0 * M_PI * fr.freqHz;
            std::vector<sVector> A(3, sVector(3, 0.0));
            sVector rhs(3, 0.0);
            for (const auto& [tt, yy] : fr.samples)
            {
                const sVector base = {1.0, std::sin(w*tt), std::cos(w*tt)};
                for (int i = 0; i < 3; ++i)
                {
                    for (int j = 0; j < 3; ++j) A[i][j] += base[i]*base[j];
                    rhs[i] += base[i]*yy;
                }
            }
            const sVector abc = solver::gaussSolve(A, rhs);
            const scalar amp = std::hypot(abc[1], abc[2]);
            //  y = amp*sin(wt + phi): phi = atan2(c, b).
            const scalar phi = std::atan2(abc[2], abc[1]);
            scalar ss = 0.0, sy = 0.0;
            for (const auto& [tt, yy] : fr.samples)
            {
                const scalar fit = abc[0] + abc[1]*std::sin(w*tt)
                                          + abc[2]*std::cos(w*tt);
                ss += (yy - fit) * (yy - fit);
                sy += (yy - abc[0]) * (yy - abc[0]);
            }
            auto& fk = result.kpis["frequencyResponse"];
            fk["frequency_Hz"]     = fr.freqHz;
            fk["out_amplitude_kmol_s"] = amp;
            fk["out_phase_rad"]    = phi;
            fk["out_mean_kmol_s"]  = abc[0];
            //  Fit honesty: the share of the output variance the single
            //  sinusoid does NOT explain -- nonlinearity, leftover
            //  transient, or a frequency that is not the drive's.
            fk["fit_residual_rel"] = (sy > 0.0) ? std::sqrt(ss / sy) : 0.0;
            std::cout << "[frequencyResponse] fit: amplitude " << amp
                      << " kmol/s, phase " << (phi * 180.0 / M_PI)
                      << " deg, mean " << abc[0] << " kmol/s, residual "
                      << fk["fit_residual_rel"] << "\n";
        }

        // ---- Balance-ledger KPIs (engine-owned; the GUI only draws) -----
        reporting::clearLawDecisions();
        bool ledgerBreach = false;
        std::string ledgerBreachDetail;
        const scalar ledgerBand = reporting::massBandPct / 100.0;
        auto fmtG = [](scalar v)
        { std::ostringstream o; o << std::scientific << std::setprecision(4) << v; return o.str(); };
        writeLedgerMeta();   // FINAL state: a mid-run refusal reaches the sidecar
        {
            auto& bk = result.kpis["balance"];
            bk["material_available"] = ledger.available ? 1.0 : 0.0;
            //  The energy rung, on the same footing as the material one: a
            //  claim when every unit's ODE is the exact derivative of a
            //  stored functional, a named refusal otherwise.  It was pinned
            //  at 0.0 with a comment because no dynamic unit could claim it;
            //  the dynamicCSTR now can, on the canonical route.
            const bool energyClaimed = ledger.available && ledger.energyAvailable;
            bk["energy_balance_available"] = energyClaimed ? 1.0 : 0.0;
            if (!ledger.available)
            {
                std::cout << "\n[balance] ledger UNAVAILABLE -- "
                          << ledger.reason << "\n";
                for (const char* law : {"mass", "elements", "energy"})
                {
                    reporting::LawDecision d;
                    d.law = law; d.binary = "DynamicDriver";
                    d.verdict = "NOT_JUDGED"; d.reason = "LEDGER_UNAVAILABLE";
                    d.detail = ledger.reason;
                    reporting::recordLawDecision(d);
                }
            }
            else
            {
                scalar m0 = 0, mF = 0, mIn = 0, mOut = 0;
                for (std::size_t i = 0; i < ledger.comps.size(); ++i)
                {
                    const scalar MW = thermo.comp(i).MW();
                    m0  += ledger.N0[i]     * MW;
                    mF  += ledger.Ncur[i]   * MW;
                    mIn += ledger.cumIn[i]  * MW;
                    mOut+= ledger.cumOut[i] * MW;
                }
                const scalar residual = (mF - m0) - (mIn - mOut);
                const scalar scale = std::max({ std::abs(m0), std::abs(mF),
                                                mIn, mOut, 1.0e-30 });
                bk["mass_kg_initial"]   = m0;
                bk["mass_kg_final"]     = mF;
                bk["mass_kg_in_cum"]    = mIn;
                bk["mass_kg_out_cum"]   = mOut;
                bk["mass_residual_kg"]  = residual;
                bk["mass_closure_rel"]  = std::abs(residual) / scale;
                {   //  C736 S0: the decision acted on below (band 1e-3), stamped
                    reporting::LawDecision d;
                    d.law = "mass"; d.severity = "GROSS"; d.binary = "DynamicDriver";
                    d.band = fmtG(ledgerBand) + " relative"; d.scope = "domain boundary";
                    d.value = fmtG(bk["mass_closure_rel"]);
                    d.verdict = (bk["mass_closure_rel"] <= ledgerBand) ? "HOLDS" : "VIOLATES";
                    reporting::recordLawDecision(d);
                }
                // The verdict word rides the number (choupoBatch prints
                // "(closed)"): a bare 1.8e-15 leaves the student to decide
                // whether that is a pass.  Same band the ledger uses.
                std::cout << "\n[balance] material: M(t)-M(0) = "
                          << std::scientific << std::setprecision(4)
                          << (mF - m0) << " kg vs integral(in-out) = "
                          << (mIn - mOut) << " kg, closure "
                          << bk["mass_closure_rel"]
                          << (bk["mass_closure_rel"] <= ledgerBand
                              ? "  HOLDS (band " : "  VIOLATES GROSS (band ")
                          << std::defaultfloat << ledgerBand << ")\n"
                          << std::scientific;
                //  WHAT THIS CLOSURE CANNOT SEE, said where it is printed
                //  (2026-08-24, an independent glass-box reading of the
                //  tanks-in-series case).  This is a TOTAL-MASS ledger over
                //  the domain boundary.  A routed hand-off is explicit and
                //  one step lagged, so the material a downstream unit
                //  receives is not exactly what the upstream unit emitted
                //  over the same step -- a first-order-in-deltaT
                //  discrepancy INTERNAL to the chain.  Total mass can be
                //  conserved to machine precision while that is happening
                //  (it is, whenever the species share a molar mass), so a
                //  tiny closure here must NOT be read as "every component
                //  is conserved across the chain".  Halve deltaT and the
                //  discrepancy halves: that is how to size it.
                //  A CLOSURE BEYOND THE CONSERVATION BAND IS A FAILED RUN
                //  (C495a, CLAUDE.md rule 4b).  Real defect: ctrl16 with a
                //  hand-written schedule closed at 0.984 (4.3e6 kg created)
                //  and printed only the line above, converged, exit 0.  The
                //  band is the one the steady reports and the gates use
                //  (reporting::massBandPct, a percent); between 1e-6 (the
                //  "closed" word) and it the line is unchanged.
                if (!(bk["mass_closure_rel"] <= ledgerBand))
                {
                    ledgerBreach = true;
                    ledgerBreachDetail =
                        "material ledger: M(t)-M(0) = " + fmtG(mF - m0)
                        + " kg but integral(in-out) = " + fmtG(mIn - mOut)
                        + " kg (in " + fmtG(mIn) + " kg, out " + fmtG(mOut)
                        + " kg); residual " + fmtG(residual) + " kg, closure "
                        + fmtG(bk["mass_closure_rel"]) + " > band "
                        + fmtG(ledgerBand) + ".";
                }
                if (!routes.empty())
                    std::cout << "[balance] NOTE: " << routes.size()
                              << " routed hand-off(s) are explicit and one"
                                 " step lagged.  This closure is the DOMAIN"
                                 " BOUNDARY total mass; it does not audit"
                                 " what crosses a route, where a"
                                 " first-order-in-deltaT discrepancy lives."
                                 "  Halve deltaT to size it.\n";

                // Elements: the SAME resolver truth the ledger promoted --
                // compAtoms (resolver atoms) + the relevance-gated
                // availability/partial flags, so the JSON, the log and the
                // .meta can never diverge (a declared-block component is
                // available; a formula-vs-block DISAGREE stays refused).
                if (!ledgerElemsAvailable)
                {
                    std::cout << "[balance] elemental UNAVAILABLE -- "
                              << ledgerElemsReason << "\n";
                    {
                        reporting::LawDecision d;
                        d.law = "elements"; d.severity = "GROSS"; d.binary = "DynamicDriver";
                        d.verdict = "NOT_JUDGED"; d.reason = "ELEMENTS_UNAVAILABLE";
                        d.detail = ledgerElemsReason;
                        reporting::recordLawDecision(d);
                    }
                }
                else
                {
                    std::map<std::string, scalar> e0, eF, eIn, eOut;
                    for (std::size_t i = 0; i < ledger.comps.size(); ++i)
                    {
                        const scalar present = ledger.N0[i] + ledger.Ncur[i]
                            + ledger.cumIn[i] + ledger.cumOut[i];
                        if (present == 0.0) continue;
                        for (const auto& [sym, na] : compAtoms[i])
                        {
                            e0[sym]  += na * ledger.N0[i];
                            eF[sym]  += na * ledger.Ncur[i];
                            eIn[sym] += na * ledger.cumIn[i];
                            eOut[sym]+= na * ledger.cumOut[i];
                        }
                    }
                    scalar worst = 0.0;
                    for (const auto& [sym, a0] : e0)
                    {
                        const scalar r = std::abs((eF[sym] - a0)
                                        - (eIn[sym] - eOut[sym]))
                            / std::max({ std::abs(a0), std::abs(eF[sym]),
                                         eIn[sym], eOut[sym], 1.0e-30 });
                        bk["element_" + sym + "_closure_rel"] = r;
                        worst = std::max(worst, r);
                    }
                    bk["element_worst_closure_rel"] = worst;
                    //  (a PARTIAL ledger cannot close better than its data: C498)
                    if (!ledgerBreach && !ledgerElemsPartial
                        && !(worst <= ledgerBand))
                    {
                        ledgerBreach = true;
                        ledgerBreachDetail =
                            "element ledger: worst element closure "
                            + fmtG(worst) + " > band " + fmtG(ledgerBand)
                            + " (atoms entered, left and stored do not add up;"
                              " per-element values in balance.element_*_closure_rel).";
                    }
                    if (ledgerElemsPartial)
                        bk["element_balance_partial"] = 1.0;
                    {
                        reporting::LawDecision d;
                        d.law = "elements"; d.severity = "GROSS"; d.binary = "DynamicDriver";
                        d.band = fmtG(ledgerBand) + " relative"; d.scope = "domain boundary";
                        d.value = fmtG(worst);
                        if (ledgerElemsPartial)
                        {
                            d.verdict = "PARTIAL"; d.reason = "PARTIAL-DATA ELEMENT";
                            d.detail = ledgerElemsReason + "; a partial ledger cannot close better than its data (no breach raised)";
                        }
                        else d.verdict = (worst <= ledgerBand) ? "HOLDS" : "VIOLATES";
                        reporting::recordLawDecision(d);
                    }
                    std::cout << "[balance] elements: worst closure "
                              << std::scientific << worst
                              << (ledgerElemsPartial
                                  ? "  (PARTIAL -- " + ledgerElemsReason + ")"
                                  : std::string()) << "\n";
                }
                if (energyClaimed)
                {
                    //  H(t) - H(0)  vs  INTEGRAL(Hdot_in - Hdot_out + Q).
                    //  Not a check on the physics -- the ODE was DERIVED from
                    //  this identity -- but a check that the derivation
                    //  survived the integrator, the controller firings and
                    //  the trapezoid.  A residual here is numerics, and its
                    //  size is the step-size lesson.
                    const scalar dH  = ledger.Hcur - ledger.H0;
                    const scalar net = ledger.cumHin - ledger.cumHout + ledger.cumQ;
                    const scalar res = dH - net;
                    const scalar scale = std::max({ std::abs(ledger.H0),
                                                    std::abs(ledger.Hcur),
                                                    std::abs(ledger.cumHin),
                                                    std::abs(ledger.cumHout),
                                                    std::abs(ledger.cumQ),
                                                    1.0e-30 });
                    bk["energy_functional_H"]   = 1.0;
                    bk["energy_kJ_initial"]     = ledger.H0;
                    bk["energy_kJ_final"]       = ledger.Hcur;
                    bk["energy_kJ_in_cum"]      = ledger.cumHin;
                    bk["energy_kJ_out_cum"]     = ledger.cumHout;
                    bk["energy_kJ_heat_cum"]    = ledger.cumQ;
                    bk["energy_residual_kJ"]    = res;
                    bk["energy_closure_rel"]    = std::abs(res) / scale;
                    {
                        reporting::LawDecision d;
                        d.law = "energy"; d.severity = "ALARM"; d.binary = "DynamicDriver";
                        d.verdict = "NOT_JUDGED"; d.reason = "NO_BAND_IN_DYNAMIC";
                        d.value = fmtG(std::abs(res) / scale); d.scope = "domain boundary";
                        d.detail = "the energy closure is published and printed; no band is applied to it";
                        reporting::recordLawDecision(d);
                    }
                    std::cout << "[balance] energy: H(t)-H(0) = "
                              << std::scientific << std::setprecision(4) << dH
                              << " kJ vs integral(in-out+Q) = " << net
                              << " kJ, closure " << (std::abs(res) / scale)
                              << "  (functional H, elements datum)\n";
                }
                else
                {
                    reporting::LawDecision d;
                    d.law = "energy"; d.severity = "ALARM"; d.binary = "DynamicDriver";
                    d.verdict = "NOT_JUDGED"; d.reason = "ENERGY_UNAVAILABLE";
                    d.detail = ledger.energyReason.empty()
                        ? std::string("no dynamic units expose an energy functional")
                        : ledger.energyReason;
                    reporting::recordLawDecision(d);
                }
                if (!energyClaimed)
                    std::cout << "[balance] energy: UNAVAILABLE -- "
                              << (ledger.energyReason.empty()
                                  ? std::string("no dynamic units expose an"
                                                " energy functional")
                                  : ledger.energyReason) << "\n";
            }
        }
        if (ledgerBreach)
        {
            result.converged = false;
            //  the verdict the driver acted on is the breach itself
            if (!ledgerBreachDetail.empty()
                && ledgerBreachDetail.compare(0, 7, "element") == 0)
            {
                auto it = reporting::lawDecisions().find("elements");
                if (it != reporting::lawDecisions().end())
                {
                    reporting::LawDecision d = it->second;
                    d.verdict = "VIOLATES"; d.detail = ledgerBreachDetail;
                    reporting::recordLawDecision(d);
                }
            }
            const std::string remedy =
                "The run is reported NOT CONVERGED and exits non-zero.  Matter"
                " is created or lost: look for a state driven negative and"
                " clamped, a unit whose ODE does not conserve, or a schedule"
                " that empties a holdup.";
            if (writeOutputs)
                reporting::balanceAlarm("MASS/ELEMENT",
                    "the time-integrated run's own ledger",
                    ledgerBreachDetail, remedy);
            else
                AdvisoryLog::instance().add("balance", "warning",
                    "ledger closure beyond the band", ledgerBreachDetail);
        }
        //  THE END-OF-RUN CAVEAT BLOCK (see core/AdvisorySummary.H).  Every
        //  binary prints it: a caveat surface that exists in one application
        //  and not the others teaches the reader that its ABSENCE means
        //  "nothing to report", which is false in the three that never had it.
        //
        //  UNDER AN OUTER DRIVER THE BLOCK IS PRINTED ONCE, BY THE DRIVER
        //  BRANCH BELOW, SAYING WHICH PASS IT DESCRIBES (2026-09-27, DEV.md
        //  §5 A4).  Until then every pass printed its own block -- a Bode
        //  sweep printed four, each headed "what this run announced" and none
        //  saying which pass it was about -- and, because the log was never
        //  cleared between passes, each was in fact the UNION of every pass
        //  so far.  The driver branch now clears the log per pass, so what
        //  this pass returns in `result.advisories` is THIS pass's.
        //  `writeOutputs` is exactly the direct-path flag (every outer
        //  evaluation passes false), so the direct path is untouched.
        //  THE DECLARED VIEWS are resolved against what the units and
        //  controllers published, and carried on the result as its
        //  `postProcessing` block (the choupoBatch contract, C477).
        if (!viewHistory.empty())
        {
            std::size_t h = 0;
            for (const auto& u : units)
            {
                auto& rec = viewHistory[h++];
                rec.kpis = result.kpis[u->name()];
                for (const auto& [key, x] : rec.kpis)
                {
                    (void)x;
                    std::string un = views::kpiUnitOfKey(key);   // t_end, T_final, n_<c>_final
                    if (un.empty() && key.size() > 6
                        && key.compare(key.size() - 6, 6, "_final") == 0)
                        un = views::stateLabelUnit(key.substr(0, key.size() - 6));
                    rec.kpiUnits[key] = un;
                }
            }
            for (std::size_t ci = 0; ci < controllers.size(); ++ci)
            {
                auto& rec = viewHistory[h++];
                rec.kpis = result.kpis[controllers[ci]->name()];
                rec.kpiUnits["SP_final"] = ctrlPvUnits[ci];
                rec.kpiUnits["PV_final"] = ctrlPvUnits[ci];
                rec.kpiUnits["MV_final"] = ctrlMvUnits[ci];
            }
            result.postProcessingBlock = viewReader->evaluate(
                views::publicationsOfTimeSeries(viewHistory), verbosity);
        }
        result.advisories = AdvisoryLog::instance().entries();
        result.divergences = ProblemDivergence::instance().entries();
        if (writeOutputs)
        {
            printProblemDivergence(ProblemDivergence::instance().entries());
            printAdvisorySummary(result.advisories);
            reporting::writeLawVerdicts(
                reporting::lawsDirFor(std::filesystem::current_path(), false, 0),
                "NO_REPORT", vb);
            emitResultJson(std::cout, result);
        }
        return result;
    }
    };  // runCampaign

    // ---- outerDict: the driver layer over the campaign functor ----------
    //  Present -> the SAME OuterDriver architecture choupoSolve uses wraps
    //  the dynamic campaign: the driver clones + mutates the flowsheet dict
    //  (controller schedules included -- a piecewise-constant control
    //  profile IS a Schedule), each inner evaluation runs silent and
    //  writes nothing, and the driver's representative final pass is
    //  emitted.  Absent -> one direct pass, byte-identical to before.
    if (fs::exists("system/outerDict"))
    {
        auto outerDict = Dictionary::fromFile("system/outerDict");
        OuterDriver::registerBuiltins();
        auto driver = OuterDriver::New(outerDict);
        //  THE CAVEAT BLOCK UNDER AN OUTER DRIVER DESCRIBES ONE NAMED PASS --
        //  choupoSolve's contract, now kept here too (2026-09-27, DEV.md §5
        //  A4).  The log is cleared at the top of every pass, exactly as
        //  choupoSolve's `runSimulation` clears it, so the block reports the
        //  REPRESENTATIVE pass where the driver has one (the replay at its
        //  answer, the last pass it makes) and otherwise the LAST pass --
        //  never the union across passes.
        //
        //  A first per-pass reset was built here earlier the same day and
        //  REVERTED, because it lost facts: Database announced a synthetic or
        //  unreviewed record ONCE PER PROCESS and put its advisory inside that
        //  latch, so every pass after the first dropped it (ctrl20's block
        //  said "none raised" about a run on a synthetic component).  That
        //  loss is closed at its source: `AdvisoryLog::addAnnouncedOnce`
        //  records the entry in EVERY pass that consumes the record and keeps
        //  only the console line once per process (core/Advisory.H, "THE LOG
        //  IS PER PASS"; docs/design/a-fact-raised-once-per-process.md).
        std::size_t nPasses = 0;
        driver->setSimulator([&](const DictPtr& d, const StreamOverrides&)
        {
            ++nPasses;
            AdvisoryLog::instance().clear();
            ProblemDivergence::instance().clear();
            return runCampaign(d, false, std::min(verbosity, 1));
        });
        driver->setFlowsheetDict(flowsheetDict);
        const int rc = driver->run();
        const bool haveRepresentative = driver->hasFinalResult();
        //  WHICH PASS'S RECORD.  The representative pass carries its own
        //  (runCampaign drains the log into `result.advisories` at its end),
        //  and that record is read rather than the log: an integer
        //  enumeration keeps the BEST value's replay, which need not be the
        //  last pass the driver made.  Without a representative pass the log
        //  holds the last pass, which is what the header says.
        std::vector<Advisory>   blockAdvisories;
        std::vector<Divergence> blockDivergences;
        if (haveRepresentative)
        {
            const SimulationResult& rep = driver->finalResult();
            blockAdvisories  = rep.advisories;
            blockDivergences = rep.divergences;
        }
        else
        {
            blockAdvisories  = AdvisoryLog::instance().entries();
            blockDivergences = ProblemDivergence::instance().entries();
        }
        if (verbosity >= 1)
        {
            std::cout << "\n  [caveats] this run made " << nPasses
                      << " simulator pass" << (nPasses == 1 ? "" : "es")
                      << " under the `" << driver->type() << "` outer driver."
                         "  What follows describes "
                      << (haveRepresentative
                            ? "the REPRESENTATIVE pass (the replay at the"
                              " driver's answer)"
                            : "the LAST pass only")
                      << "; the log is cleared per pass, so no other pass's"
                         " advisories are in it.\n";
            printProblemDivergence(blockDivergences);
            printAdvisorySummary(blockAdvisories);
        }
        if (haveRepresentative)
            emitResultJson(std::cout, driver->finalResult());
        return rc;
    }

    {
        const SimulationResult result =
            runCampaign(flowsheetDict, true, verbosity);
        return result.converged ? 0 : 1;
    }
}
catch (const std::exception& e)
{
    std::cerr << "\nERROR: " << e.what() << "\n";
    return 2;
}

} // namespace Choupo
