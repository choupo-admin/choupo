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
    choupoProps

Description
    Physical-property service + parameter-fitting workbench.

    Unlike choupoSolve / choupoBatch / choupoCtrl, this binary does
    NOT simulate a flowsheet.  It evaluates property functions
    f(T, P, x, params) over points, scans and surfaces, and fits
    parameters to data.

        case/
          system/
            controlDict           -- verbosity, output formatting
            propsDict             -- list of property operations to run
          constant/
            thermoPhysPropDict    -- the thermophysical system

    Usage:   choupoProps [case_dir]
\*---------------------------------------------------------------------------*/

#include "reporting/LawVerdicts.H"
#include "reporting/SecondLawLedger.H"
#include "AadCompare.H"
#include "core/PropertySourceLog.H"
#include "core/AdvisorySummary.H"
#include "core/DivergenceSummary.H"
#include "propertyOps/CurationDossier.H"
#include "core/distribution/SizeDistribution.H"
#include "core/Banner.H"
#include "core/Citation.H"
#include "core/DictAudit.H"
#include "core/DictCanonical.H"
#include "core/DictSetValue.H"
#include "core/Dictionary.H"
#include "result/ResultEmitter.H"
#include "postProcessing/views/Views.H"
#include "postProcessing/views/CaseSummary.H"
#include "core/ThermoResolution.H"
#include "core/Units.H"
#include "curation/AqueousGraph.H"
#include "propertyOps/CasePackage.H"
#include "propertyOps/PropertyOperation.H"
#include "propertyOps/PropsPlan.H"
#include "propertyOps/ConstantEstimator.H"
#include "thermo/Database.H"
#include "PropertyRouteBench.H"
#include "RecordLawChecks.H"
#include "thermo/SealCheck.H"
#include "thermo/PinCheck.H"
#include "thermo/ThermoAnnounce.H"
#include "thermo/ThermoPackage.H"
#include "thermo/PropertyContext.H"
#include "thermo/PropertyVariants.H"   // named variants (C398)
#include "thermo/ResolvedView.H"       // the resolved view (C398)
#include "thermo/ThermoOverride.H"
#include "thermo/ThermoPackageBuilder.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/AqueousVolumetric.H"
#include "propertyOps/PropertyEvaluator.H"   // the liquid-density probe (C378 pilot)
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
#include "thermo/membrane/MembraneRegistry.H"
#include "thermo/membrane/MembraneModuleRegistry.H"
#include "thermo/henrysLaw/HenrysLawRegistry.H"
#include "thermo/liquidProperty/DensityMethod.H"   // the liquid-density methods (C378 pilot)
#include <cmath>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <map>
#include <memory>
#include <set>
#include <sstream>
#include <stdexcept>
#include <string>
#include <cstdio>
using namespace Choupo;
namespace fs = std::filesystem;

// Build-time user-types hook (mirrors choupoSolve).  The normal binary links
// the empty stub (registerUserTypesStub.cpp); bin/buildCode instead links a
// case's own code/, so a student can register a CUSTOM PropertyOperation --
// their OWN property-estimation method -- with no runtime dlopen, no macros.
void registerUserTypes();

namespace {

// NAMED VARIANTS (DEV.md 4c C398): every variant an operation selects with
// `thermo <name>;` is resolved -- an unknown name refused, listing the
// declared ones -- and built by the one builder BEFORE any operation runs,
// and its resolved view printed once, naming every operation that selects
// it.  Each operation then builds its own package from the same merge
// (PropertyOperation::thermoForOp), exactly as an inline fragment does.
void selectNamedVariants(const std::vector<DictPtr>& ops, const DictPtr& system,
                         const Database& db)
{
    std::map<std::string, std::vector<std::string>> by;
    std::vector<std::string> order;
    for (std::size_t k = 0; k < ops.size(); ++k)
    {
        if (!propertyVariants::selectsByName(ops[k])) continue;
        const std::string name = ops[k]->lookupWord("thermo");
        const std::string who  = "operation '" + ops[k]->lookupWordOrDefault("name", "?") + "'";
        if (!by.count(name)) order.push_back(name);
        by[name].push_back(who);
        (void)propertyVariants::body(system, name, who);   // refuses an unknown name now
    }
    for (const auto& name : order)
    {
        const DictPtr body   = propertyVariants::body(system, name, by[name].front());
        const DictPtr merged = mergeThermoOverride(system, body,
            "variant '" + name + "' of constant/thermoPhysPropDict");
        const ThermoPackage pkg = ThermoPackageBuilder::build(merged, db);
        if (thermoAnnounce(2) && announceOnce("resolvedView:variant:" + name))
        {
            resolvedView::Choice c;
            c.system   = "system (constant/thermoPhysPropDict)";
            c.variant  = "variants." + name + " (constant/thermoPhysPropDict)";
            c.fragment = body;
            resolvedView::print(std::cout, "variant '" + name + "'", pkg, merged, c, by[name]);
        }
    }
}

// Emit the pre-solve GAP REPORT: the machine-readable JSON an author-time LLM
// reads to advise the student (which compounds are missing/estimating which
// properties).  Pure read-out of the assembled package -- NO solve, no estimate.
void emitGapReport(const ThermoPackage& thermo, std::ostream& os)
{
    auto js = [](const std::string& s) {     // minimal JSON string escape
        std::string o; o.reserve(s.size() + 2);
        for (char c : s) { if (c == '"' || c == '\\') o += '\\'; o += c; }
        return o;
    };
    bool anyGap = false;
    os << "{\n  \"gapReport\": {\n    \"models\": { \"eos\": \""
       << js(thermo.hasEos() ? thermo.eos().modelName() : "none")
       << "\", \"activity\": \"" << js(thermo.activity().modelName()) << "\" },\n";

    os << "    \"components\": [\n";
    const auto& comps = thermo.components();
    for (std::size_t i = 0; i < comps.size(); ++i)
    {
        const auto& c = comps[i];
        const bool criticals = c.Tc() > 0.0 && c.Pc() > 0.0;
        const bool psat = c.recordsVaporPressure();
        const bool cpig = c.hasCpIdealGas();
        const bool gibbs = c.hasGibbsData();
        const bool vliq = c.Vliq() > 0.0;
        const bool nonvol = c.isNonvolatile();
        const std::string status = c.provenanceFor("status").raw;
        const bool unverified = status.find("UNVERIFIED") != std::string::npos
                             || status.find("ESTIMATE")   != std::string::npos;
        std::vector<std::string> missing;
        if (!criticals)            missing.push_back("criticals");
        if (!psat && !nonvol && !c.isGasOnly()) missing.push_back("vaporPressure");   // C458: gas-only asks none
        if (!cpig)                 missing.push_back("cpIdealGas");
        if (!gibbs)                missing.push_back("standardThermochemistry");
        else if (!c.hasS298())     missing.push_back("standardThermochemistry.s_298");
        if (!missing.empty() || unverified) anyGap = true;
        os << "      { \"name\": \"" << js(c.name()) << "\""
           << ", \"unverified\": " << (unverified ? "true" : "false")
           << ", \"status\": \"" << js(status) << "\""
           << ", \"have\": { \"criticals\": " << (criticals?"true":"false")
           << ", \"vaporPressure\": " << (psat?"true":"false")
           << ", \"cpIdealGas\": " << (cpig?"true":"false")
           << ", \"standardThermochemistry\": " << (gibbs?"true":"false")
           << ", \"vliq\": " << (vliq?"true":"false")
           << ", \"nonvolatile\": " << (nonvol?"true":"false") << " }"
           << ", \"missing\": [";
        for (std::size_t m = 0; m < missing.size(); ++m)
            os << (m?", ":"") << "\"" << missing[m] << "\"";
        os << "]";
        // Which group decompositions the compound carries -- the recipe the LLM
        // forwards to a deterministic estimator (never invents).
        const auto methods = c.groupMethods();
        os << ", \"groups\": [";
        for (std::size_t m = 0; m < methods.size(); ++m)
            os << (m?", ":"") << "\"" << js(methods[m]) << "\"";
        os << "]";
        // MW-sum consistency on the stored Joback decomposition (the best automatic
        // catch for a WRONG decomposition): re-run Joback, compare summed MW to the
        // declared MW.  A guard at the validation boundary -- never the hot path.
        if (c.hasGroups("joback"))
        {
            auto est = ConstantEstimator::New("Joback");
            bool gok = false; std::string ge;
            const auto ce = est->estimate(c.groupsFor("joback"), gok, ge);
            std::string gc = "unknown-group";
            if (gok && c.MW() > 0.0)
            {
                double d = ce.MW - c.MW(); if (d < 0) d = -d;
                const bool ok2 = d / c.MW() < 0.02;
                gc = ok2 ? "mw-ok" : "MW-MISMATCH";
                if (!ok2) anyGap = true;
            }
            os << ", \"groupCheck\": \"" << gc << "\"";
        }
        os << " }" << (i + 1 < comps.size() ? "," : "") << "\n";
    }
    os << "    ],\n";

    os << "    \"modelGaps\": [\n";
    const auto& f = thermo.auditFindings();
    if (!f.empty()) anyGap = true;
    for (std::size_t i = 0; i < f.size(); ++i)
        os << "      { \"model\": \"" << js(f[i].model) << "\", \"component\": \""
           << js(f[i].component) << "\", \"property\": \"" << js(f[i].property)
           << "\", \"kind\": \"" << js(f[i].kind) << "\" }"
           << (i + 1 < f.size() ? "," : "") << "\n";
    os << "    ],\n";

    //  THE REPORT MAY NOT SAY `clean` (ruled by Vitor, 2026-08-11).
    //
    //  On 2026-08-11 an agent test ran this report on a case that could not
    //  execute, and it answered `"verdict": "clean"` -- then the run died on
    //  `liquidHeatCapacity missing`, a field that appears ZERO times in this
    //  file.  `curation-protocol.md` calls this report "the authoritative gap
    //  list" and tells the reader to consult it FIRST.  A permanently-green
    //  verifier is worse than none, and this project has already retired one
    //  (check_true_ions) for exactly this shape.
    //
    //  The honest fix, until dependency closure exists, is NOT to guess harder
    //  -- it is to stop claiming an authority this report does not have.  It
    //  enumerates COMPONENT PROPERTIES from a fixed list; it does not walk the
    //  flowsheet, does not know which unit consumes what, and cannot see a
    //  requirement raised by a consumer at run time.  So it says what it is:
    //
    //      verdict            incomplete-assessment   (never `clean`)
    //      dependencyClosure  not-complete
    //
    //  `has-gaps` stays meaningful and is still worth acting on: a gap found
    //  here is real.  What is removed is the inference in the other direction
    //  -- that finding none means there are none.
    //
    //  The structural remedy, ordered but not built: derive this report from
    //  the SAME requirement machinery that refuses execution, walking
    //  flowsheet -> units -> consumers -> requirements -> available producers,
    //  so a missing datum cannot be invisible here and fatal there.  Until
    //  that exists, no caller may read a silent report as a clean one.
    os << "    \"verdict\": \"" << (anyGap ? "has-gaps" : "incomplete-assessment")
       << "\",\n"
       << "    \"dependencyClosure\": \"not-complete\",\n"
       << "    \"assessmentScope\": \"component properties from a fixed list"
          " (criticals, vaporPressure, cpIdealGas, standardThermochemistry)"
          " plus declared binary-pair coverage.  This report does NOT walk the"
          " flowsheet, does not know which unit consumes which datum, and"
          " cannot see a requirement a consumer raises at run time -- so a run"
          " MAY still fail on a datum absent from this list.\"\n";
    os << "  }\n}\n";
}

} // namespace

int main(int argc, char** argv)
try
{
    //  One run per process, or per WASM run_case (C378 slice 0).
    PropertySourceLog::instance().clear();
    static const char* USAGE =
        "Usage: choupoProps [options] [case-directory]\n"
        "\n"
        "  Property evaluation and the props BENCH.  With no case directory it\n"
        "  runs the current directory.\n"
        "\n"
        "  --gap-report            assemble the thermo package, emit the\n"
        "                          pre-solve gap report, and exit without solving\n"
        "  --plan                  check the declared ORDER of the propsDict's\n"
        "                          operations (no read of a later write) and exit\n"
        "  --file-traffic          print the keys each operation type reads and\n"
        "                          writes a file through, and exit\n"
        "  --canonical-hash FILE   the computational seal's canonical hash\n"
        "  --canonical-dump FILE   the parsed content the hash is taken over\n"
        "  --aqueous-graph [OUT]   write the aqueous equilibrium graph as JSON\n"
        "  --family [NAME]         print the aqueous family index, or one family\n"
        "  --property-route-bench MANIFEST [OUT]\n"
        "                          every liquid-property route over every\n"
        "                          component record, values as hexfloats\n"
        "                          (default OUT build/propertyRouteBench/bench.tsv)\n"
        "  --record-law-checks [OUT]\n"
        "                          every record law's `check {}` value read back\n"
        "                          through the law (C398 U3; default OUT\n"
        "                          build/recordLawChecks/checks.tsv)\n"
        "  --version, -V           print the banner (version and commit)\n"
        "  --help, -h              this text\n";

    if (handleStandardFlags(argc, argv, USAGE))
    {
        //  The banner has NOT been printed yet in this binary (it is held
        //  back so --gap-report leaves stdout clean for its JSON consumer),
        //  so --version has to ask for it here.  The other three print it
        //  first thing and this branch is silent in them.
        printBanner("  props");
        return 0;
    }

    bool gapReport = false, planOnly = false, fileTraffic = false;
    for (int gi = 1; gi < argc; ++gi)
    {
        const std::string a = argv[gi];
        if (a == "--gap-report")   gapReport   = true;
        if (a == "--plan")         planOnly    = true;
        if (a == "--file-traffic") fileTraffic = true;
    }

    // Catalogue-wide aqueous queries -- no case, no solver.  They read the
    // SAME records the engine reads (records::scanRecordDir, same precedence,
    // same sealing), which is why there is no second chemistry parser in
    // Python or TypeScript: downstream tooling formats this JSON instead.
    for (int gi = 1; gi < argc; ++gi)
    {
        const std::string a = argv[gi];
        //  The computationalSeal surface (sealing-schema migration, ratified
        //  2026-08-03).  ONE implementation: the importer and the migration
        //  script shell out HERE instead of re-implementing the
        //  canonicalization in Python -- a second parser would be the
        //  arity sin at the seal's own foundation.
        if (a == "--canonical-hash" || a == "--canonical-dump")
        {
            if (gi + 1 >= argc)
            {
                std::cerr << "choupoProps " << a << " <file.dat>\n";
                return 2;
            }
            const std::string f = argv[gi + 1];
            if (a == "--canonical-dump")
                std::cout << canonical::dump(*Dictionary::fromFile(f)) << "\n";
            else
                std::cout << canonical::sha256OfFile(f) << "  " << f << "\n";
            return 0;
        }
        //  ONE writer for a value a student saves from the app (C590):
        //  bin/choupo-set and the local bridge both land here.
        //    --set-value [--dry-run] [--json] <case> <file:path> <value [unit]>
        if (a == "--set-value")
        {
            bool dry = false, json = false;
            std::vector<std::string> pos;
            for (int k = gi + 1; k < argc; ++k)
            {
                const std::string x = argv[k];
                if (x == "--dry-run") dry = true;
                else if (x == "--json") json = true;
                else pos.push_back(x);
            }
            if (pos.size() < 3)
            {
                std::cerr << "choupo-set [--dry-run] [--json] <case> <path> <value [unit]>\n"
                             "  path: units[0].operation.refluxRatio   (system/flowsheetDict)\n"
                             "        0/feed:T                          (T or P of a stream file)\n";
                return 2;
            }
            std::string value = pos[2];
            for (std::size_t k = 3; k < pos.size(); ++k) value += " " + pos[k];
            try
            {
                const auto r = dictedit::setCaseValue(pos[0], pos[1], value, !dry);
                if (json)
                {
                    auto esc = [](const std::string& x)
                    {
                        std::string o;
                        for (char c : x)
                        {
                            if (c == '"' || c == '\\') o += '\\';
                            if (c == '\n') { o += "\\n"; continue; }
                            o += c;
                        }
                        return o;
                    };
                    std::cout << "{\"file\":\"" << esc(r.file) << "\",\"path\":\""
                              << esc(r.path) << "\",\"old\":\"" << esc(r.edit.oldToken)
                              << "\",\"new\":\"" << esc(r.edit.newToken)
                              << "\",\"oldLine\":\"" << esc(r.edit.oldLine)
                              << "\",\"newLine\":\"" << esc(r.edit.newLine)
                              << "\",\"written\":" << (r.written ? "true" : "false")
                              << "}\n";
                }
                else
                    std::cout << r.file << ": " << r.path << " " << r.edit.oldToken
                              << " -> " << r.edit.newToken
                              << (r.written ? "  (written)" : "  (dry run)") << "\n";
            }
            catch (const std::exception& e)
            {
                std::cerr << e.what() << "\n";
                return 1;
            }
            return 0;
        }
        if (a == "--aqueous-graph" || a == "--family")
        {
            // Resolve the catalogue root exactly as a case run would (CHOUPO_HOME
            // or the cwd walk) -- these queries have no case to do it for them.
            const Database catalogue;
            (void)catalogue;
        }
        if (a == "--aqueous-graph")
        {
            const std::string out = (gi + 1 < argc && argv[gi + 1][0] != '-')
                                  ? argv[gi + 1] : "generated/aqueousGraph.json";
            const auto g = electrolyte::AqueousGraph::build();
            std::filesystem::create_directories(
                std::filesystem::path(out).parent_path());
            g.writeJson(out);
            std::cout << "aqueous graph -> " << out << "  ("
                      << g.species().size() << " species, "
                      << g.reactions().size() << " equilibria, "
                      << g.parameters().size() << " parameters)\n";
            for (const auto& f : g.findings()) std::cout << "  [finding] " << f << "\n";
            return 0;
        }
        if (a == "--family")
        {
            const auto g = electrolyte::AqueousGraph::build();
            if (gi + 1 >= argc || argv[gi + 1][0] == '-')
            { g.printFamilyIndex(); return 0; }
            return g.printFamily(argv[gi + 1]);
        }
    }

    if (!gapReport && !fileTraffic) printBanner("  props");   // clean stdout for the JSON consumer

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
    PropertyOperation ::registerBuiltins();
    ConstantEstimator ::registerBuiltins();   // estimateComponent's `model` slot
    registerUserTypes();          // case-local property ops (empty by default)

    //  THE CHARACTERISATION BENCH of the liquid-property routes (DEV.md 4c
    //  C378 slice 0; PropertyRouteBench.H).  A flag, not a props operation:
    //  it registers no factory name and reads no case.
    for (int gi = 1; gi < argc; ++gi)
        if (std::string(argv[gi]) == "--property-route-bench")
        {
            if (gi + 1 >= argc)
            {
                std::cerr << "choupoProps --property-route-bench <manifest> [out]\n";
                return 2;
            }
            const std::string outPath = (gi + 2 < argc && argv[gi + 2][0] != '-')
                ? argv[gi + 2] : "build/propertyRouteBench/bench.tsv";
            return propertyRouteBench::run(argv[gi + 1], outPath);
        }

    //  THE CHECK VALUES OF THE RECORDS' LAWS (DEV.md 4c C398 U3;
    //  RecordLawChecks.H).  A flag like the bench: it reads no case.
    for (int gi = 1; gi < argc; ++gi)
        if (std::string(argv[gi]) == "--record-law-checks")
        {
            const std::string outPath = (gi + 1 < argc && argv[gi + 1][0] != '-')
                ? argv[gi + 1] : "build/recordLawChecks/checks.tsv";
            return recordLawChecks::run(outPath);
        }

    //  THE FILE-TRAFFIC TABLE, as the engine holds it (src/propertyOps/
    //  PropsPlan.cpp): one line per slot, `type<TAB>read|write<TAB>key<TAB>
    //  kind<TAB>default`, `type<TAB>none` for a row with no slot, and
    //  `type<TAB>UNTABLED` for a registered type the table does not carry.
    //  A tool that needs what an op reads or writes asks here instead of
    //  keeping a second copy (bin/curate/check_props_order.py does).
    if (fileTraffic)
    {
        auto kindWord = [](propsPlan::Traffic t) {
            switch (t)
            {
                case propsPlan::Traffic::file:         return "file";
                case propsPlan::Traffic::record:       return "record";
                case propsPlan::Traffic::proposal:     return "proposal";
                case propsPlan::Traffic::membraneName: return "membraneName";
            }
            return "?";
        };
        for (const auto& type : PropertyOperation::availableTypes())
        {
            const propsPlan::OpSlots* row = propsPlan::slotsFor(type);
            if (!row) { std::cout << type << "\tUNTABLED\n"; continue; }
            if (row->reads.empty() && row->writes.empty())
                std::cout << type << "\tnone\n";
            for (const auto* list : { &row->reads, &row->writes })
                for (const auto& sl : *list)
                    std::cout << type << "\t" << (list == &row->reads ? "read" : "write")
                              << "\t" << sl.key << "\t" << kindWord(sl.kind) << "\t"
                              << sl.fallback << "\n";
        }
        return 0;
    }

    // Resolve argv[0] before any chdir.  Symlinks are fine; weakly_canonical
    // tolerates non-existent suffixes which fs::canonical does not.
    const fs::path argv0 = fs::weakly_canonical(fs::absolute(fs::path(argv[0])));

    // Args: the case directory (defaults to cwd) + optional flags.
    //   --gap-report : assemble the thermo package, emit the pre-solve GAP REPORT
    //                  (the artifact an author-time LLM reads), and exit -- NO solve.
    fs::path caseArg;   // gapReport already parsed above (before the banner)
    for (int i = 1; i < argc; ++i)
    {
        const std::string a = argv[i];
        if (a == "--gap-report" || a == "--plan" || a == "--file-traffic") continue;
        if (a.rfind("--liquid-density-probe=", 0) == 0) continue;   // the C378 probe (below)
        //  A FLAG IS NOT A FILENAME.  This loop used to take the first
        //  non-`--gap-report` argument as the case directory, whatever it
        //  looked like, so a mistyped flag became a directory name and the
        //  run died complaining about a directory nobody asked for -- or,
        //  worse, silently ran the current one.  The catalogue-wide queries
        //  (--canonical-hash, --aqueous-graph, --family) all returned long
        //  before here, so anything still starting with `-` is unknown.
        if (!a.empty() && a[0] == '-') refuseUnknownOption(a, USAGE);
        if (caseArg.empty()) caseArg = a;
    }
    const fs::path caseDir = caseArg.empty() ? fs::current_path() : caseArg;
    if (!fs::is_directory(caseDir))
        throw std::runtime_error("choupoProps: not a directory: "
                                 + caseDir.string());
    fs::current_path(caseDir);

    // Locate the data root (which contains standards/components).  The
    // Database expects `data/`, NOT `data/standards/`, so we hand it the
    // parent.  Same fallback chain as choupoSolve.
    fs::path dataRoot;
    if (const char* env = std::getenv("CHOUPO_HOME"))
    {
        fs::path p = fs::path(env) / "data";
        if (fs::is_directory(p / "standards" / "components")) dataRoot = p;
    }
    if (dataRoot.empty())
    {
        fs::path here = argv0.parent_path();
        while (!here.empty() && here != here.root_path())
        {
            if (fs::is_directory(here / "data" / "standards" / "components"))
            { dataRoot = here / "data"; break; }
            here = here.parent_path();
        }
    }
    Database db(dataRoot.empty() ? "" : dataRoot.string());
    //  The membrane records (kind NF/RO assets), read by the poreTransport
    //  bench (DEV.md 4c C138).  A sealed case with the catalogue hidden
    //  reads its own constant/assets/ alone, as in choupoSolve.
    MembraneRegistry::loadFrom(dataRoot.string());
    MembraneModuleRegistry::loadFrom(dataRoot.string());   // the membraneShortlist op (C189 slice 5)
    //  The Henry records (C729 S5).  Every Henry use reads the registry
    //  through HenrysLawRegistry::has/byPair, which loads only what loadFrom
    //  ARMED (the data root, the seal, the case-local dirs).  choupoProps
    //  never armed it, so the registry stayed empty here while choupoSolve,
    //  the dynamic driver and the C++ harnesses (which call loadFrom) saw
    //  every record: a mixed-solvent `solutes` group refused "no Henry
    //  record" in a props case although the builder had parsed its line.
    //  Armed here, after the chdir, so the case-local scan sees the case.
    HenrysLawRegistry::loadFrom(dataRoot.string());

    // --- Dictionaries ---------------------------------------------------
    //  Cascade resolution (folder cascade), identical to choupoSolve: a sector node
    //  may omit the controlDict / thermoPhysPropDict it inherits from a PARENT
    //  folder level --- walk UP the tree until found (capped).  The propsDict
    //  is NEVER inherited: it IS the node's own analyses.  Without this a
    //  composite sector (e.g. esterification2sector/REACTION) is a CLI dead-end.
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

    auto controlDict = Dictionary::fromFile(resolveUp("system/controlDict"));
    const int verbosity = static_cast<int>(controlDict->lookupScalarOrDefault("verbosity", 3));

    //  THE FOURTH BINARY.  choupoSolve, choupoBatch and choupoCtrl have each
    //  called this since the runtime seal check was built; choupoProps never
    //  did, so 93 sealed cases -- the whole props corpus, which is exactly
    //  where records are curated, fitted and edited -- ran with the manifest
    //  claiming a provenance nothing verified.  Reproduced 2026-09-12 by
    //  changing Tc, Pc and omega in a sealed case's own mirrored H2 record:
    //  exit 0, the answer moved, and not one line was printed.  The comment
    //  at choupoSolve's call site describes that failure exactly; it had been
    //  fixed in three places out of four.
    records::verifySeal(verbosity);

    thermoAnnounceLevel() = verbosity;   // gate the load-phase thermo chorus too
    //  A whole FILE nobody reads is the unread-key defect one level up
    //  (scoping: docs/design/solverdict-consolidation-scope.md; Vitor's
    //  2026-08-02 ruling: solver options ignored in silence must not exist).
    //  The props bench has no flowsheet solve, so system/solverDict is never
    //  read here.  Announced, never refused -- the unread-keys posture.
    if (verbosity >= 1 && fs::exists("system/solverDict"))
        std::cerr << "[dict] system/solverDict is present but choupoProps"
                     " does not read it -- every value in it had NO effect"
                     " on this run.  The props bench has no flowsheet"
                     " numerics; steady solver options belong to a"
                     " choupoSolve case.\n";
    const std::string description =
        controlDict->lookupWordOrDefault("description", "");
    //  The case's primary sources, for the result's `citation` block (the ONE
    //  reader, core/Citation.H; DEV.md 4c C171 B).  A malformed list refuses.
    citation::readCaseCitations(*controlDict);
    if (verbosity >= 2 && !description.empty())
        std::cout << "Description:       " << description << "\n"
                  << std::string(56, '-') << "\n";

    //  A PANEL READS A TIME-INTEGRATED RUN (DEV.md 4c C371): the property
    //  bench has no time axis, so a declared file is refused by name.
    if (fs::exists("system/panelDict"))
    {
        std::cerr << "\nERROR: choupoProps: system/panelDict is present, and a"
                     " panel reads a time-integrated run -- the property bench"
                     " has no time axis to read it over.  Remove the file.\n";
        return 2;
    }
    auto propsDict = Dictionary::fromFile("system/propsDict");

    //  THE ORDER IS AN ENGINE FACT (DEV.md 4c C172 slice 2): the operations
    //  run in DECLARED order and are never re-sorted, so one that reads a
    //  file a LATER one writes would read a previous run's leftovers.
    //  Refused here, by name, before operation [0] spends anything -- the
    //  properties analogue of Flowsheet::validateSequentialPlan.  The case's
    //  other half (a Flowsheet beside this propsDict, C152) is the writer a
    //  `writtenBy { <key> process; }` names; `runCase <case> process` runs
    //  the application unless that is choupoProps, then choupoSolve.
    if (!gapReport)
    {
        const auto ops = propsDict->lookupDictList("operations");
        std::vector<std::string> names;
        for (std::size_t k = 0; k < ops.size(); ++k)
            names.push_back(ops[k]->lookupWordOrDefault("name",
                ops[k]->lookupWord("type") + "_" + std::to_string(k)));
        propsPlan::ProcessHalf process;
        process.present = fs::exists("system/flowsheetDict");
        const std::string app = controlDict->lookupWordOrDefault("application", "");
        process.binary = (app.empty() || app == "choupoProps") ? "choupoSolve" : app;
        const auto findings = propsPlan::validate(ops, names, process, verbosity);
        if (!findings.empty())
        {
            std::string msg = "choupoProps: the operations in system/propsDict run"
                " in DECLARED order, and an operation may read only a file the"
                " case carries, one an EARLIER operation writes, or one it declares"
                " the process run writes.  " + std::to_string(findings.size())
                + " finding(s):";
            for (const auto& f : findings) msg += "\n  - " + f;
            throw std::runtime_error(msg);
        }
        if (planOnly) return 0;
    }
    ThermoResolutionLog::instance().clear();
    AdvisoryLog::instance().clear();   // capture binary-pair provenance
    //  The divergence record is per-pass for the same reason: an outer
    //  driver evaluating many design points must not carry a
    //  substitution from a point it has already left.
    ProblemDivergence::instance().clear();
    ThermoPackage thermo;
    DictPtr v2Authored;   // the authored system (fit ops mutate a copy)
    // The case system lives in constant/thermoPhysPropDict.
    std::string pkgPath = resolveUp("constant/thermoPhysPropDict");
    if (!fs::exists(pkgPath) && fs::exists(resolveUp("constant/propertyDict")))
        throw std::runtime_error(
            "this case carries a constant/propertyDict -- the case grammar is"
                " constant/thermoPhysPropDict (bin/curate/migrate_thermoPhysProp.py"
                " converts old cases).");
    ChemistrySystem chem;
    const ChemistrySystem* chemPtr = nullptr;
    if (fs::exists(pkgPath))
    {
        auto sel = Dictionary::fromFile(pkgPath);
        // A system may `inherits` a parent context -- resolve the chain ONCE
        // here; every op then receives the RESOLVED authored object.
        if (sel->found("inherits"))
        {
            std::set<std::string> visited;
            sel = resolvePropertyContext(
                fs::path(pkgPath).parent_path().string(), visited);
        }
        // ACTIVE-CHEMISTRY SELECTION (constant/chemistryDict): the same
        // context chain, nearest owner wins; optional.
        chem = resolveChemistryContext(fs::path(pkgPath).parent_path().string());
        if (chem.present) chemPtr = &chem;
        // The AUTHORED dict is preserved -- a fitParameters op mutates a
        // COPY of it by the NAMED path (equilibrium.liquid.activityModel.
        // binaryParameters.<i>-<j>.<coef>) and rebuilds per iteration, so
        // the fit varies the SOURCE grammar itself.
        bool v2Native = false;
        bool aqNative = false;
        //  THE SAME REFUSAL choupoSolve gives (main.cpp, "the ONE case
        //  grammar").  Here it was a silent skip: a thermoPhysPropDict
        //  without `recordType` fell through both branches, the package was
        //  never assembled, and the run continued with ZERO components --
        //  announcing "Thermo package: 0 components" as though that were a
        //  package.  Every op that reads thermo then reads nothing.  Found by
        //  authoring the first case for vaporPressureFit and forgetting the
        //  line; the whole 303-case corpus declares it, so nothing had ever
        //  taken this path.
        if (sel->lookupWordOrDefault("recordType", "")
                != "thermophysicalPropertySystem")
            throw std::runtime_error("constant/thermoPhysPropDict must"
                " declare `recordType thermophysicalPropertySystem;`"
                " -- the ONE case grammar.  Without it the package is not"
                " assembled at all and every operation that needs thermo"
                " reads an empty one.");
        {
            v2Authored = sel;
            if (sel->found("aqueousProperties"))
            {
                aqNative = true;    // the speciation ops read the
                                    // AUTHORED surface (caseAqueousSurface)
                // Validate the surface EAGERLY: a bad model/basis refuses
                // at LOAD, not only when a speciation op reads it -- a
                // declaration nothing checks would be decorative.
                (void)propertyOps::aqueousSurfaceOf(sel);
            }
            else
                v2Native = true;    // build()'s ONE dispatch: native for a
                                    // claimed formulation, NAMED refusal else
        }
        if (aqNative)
        {
            // Speciation surface: the ops read the authored
            // aqueousProperties block themselves (caseAqueousSurface); the
            // ThermoPackage here is just the ideal solvent BASIS over the
            // declared components -- assembled natively, no synthesized text.
            if (verbosity >= 2)
                std::cout << "Property package:  " << pkgPath
                          << "   (electrolyte speciation: aqueousProperties,"
                             " NATIVE surface)\n";
            auto idealAct = std::make_shared<Dictionary>("activityModel");
            idealAct->insert("model", std::string("ideal"));
            auto idealEos = std::make_shared<Dictionary>("equationOfState");
            idealEos->insert("model", std::string("idealGas"));
            thermo.assembleTwoPhase(sel->lookupWordList("components"),
                                    idealAct, idealEos, "gammaPhi", db);
        }
        else if (v2Native)
        {
            // NATIVE path (migration step 1-2): build() dispatches the
            // authored v2 grammar to buildV2 -- no translated intermediate.
            if (verbosity >= 2)
                std::cout << "Property package:  INLINE in the case"
                             "   (v2 grammar, NATIVE assembly)\n";
            thermo = ThermoPackageBuilder::build(sel, db, chemPtr);
            if (thermoAnnounce(2) && announceOnce("resolvedView:system"))   // C398
                resolvedView::print(std::cout, "system", thermo, sel,
                    resolvedView::systemChoice(sel), {});
        }
    }

    // GAP REPORT mode: emit the pre-solve gap JSON the author-time LLM consumes,
    // then exit -- never runs an operation (the artifact is read-only honesty).
    if (gapReport)
    {
        emitGapReport(thermo, std::cout);
        return 0;
    }

    //  THE LIQUID-DENSITY PROBE (C378 pilot): the kernel's liquid density of
    //  this case's package at the states of a file (`T P name x name x ...`
    //  per line, K and Pa), printed to the last bit (%.17g) -- what the
    //  demonstrations and the behavioural witness compare a unit's number
    //  with.  A refusal prints its message.  Through the props bench key, so
    //  the probe is the bench's caller of the kernel, not a new one.
    for (int gi = 1; gi < argc; ++gi)
    {
        const std::string a = argv[gi];
        if (a.rfind("--liquid-density-probe=", 0) != 0) continue;
        std::ifstream in(a.substr(std::string("--liquid-density-probe=").size()));
        if (!in) throw std::runtime_error("choupoProps: cannot read " + a);
        std::string line;
        while (std::getline(in, line))
        {
            std::istringstream ls(line);
            double T = 0, P = 0;
            if (!(ls >> T >> P)) continue;
            sVector x(thermo.n(), 0.0);
            std::string nm; double v;
            while (ls >> nm >> v) x[thermo.indexOf(nm)] = v;
            try
            {
                char b[64];
                std::snprintf(b, sizeof b, "%.17g",
                    propertyOps::evaluateProperty("rho_liquid_kernel", thermo, T, P, x));
                std::cout << "probe\t" << line << "\t" << b << "\n";
            }
            catch (const std::exception& e)
            { std::cout << "probe\t" << line << "\tREFUSED\t" << e.what() << "\n"; }
        }
        return 0;
    }

    if (verbosity >= 2)
    {
        //  hasEos() is not decoration: a package assembled for a LIQUID-only
        //  job carries no equation of state, and eos() then dereferences a
        //  null.  The banner did it unguarded and SEGFAULTED -- before any
        //  operation ran, and with stdout still buffered, so the user saw not
        //  even the header: an empty terminal and exit 139.  The gap report
        //  three hundred lines up had the guard all along.
        std::cout << "Thermo package:    " << thermo.n() << " components, EoS = "
                  << (thermo.hasEos() ? thermo.eos().modelName()
                                      : std::string("none (no vapour phase in this package)"))
                  << "\n";
        std::cout << "  components:     ";
        for (std::size_t i = 0; i < thermo.n(); ++i)
            std::cout << thermo.comp(i).name() << " ";
        std::cout << "\n\n";
    }

    // Auditability (B2): the WHY behind each decision.  Pull the op's declared
    // model, rationale, and source/provenance so the result JSON -- and the GUI
    // decision ledger -- can show whether a choice is justified (fitted /
    // literature) or an undeclared guess.
    auto opProvenance = [](const DictPtr& opDict) -> std::map<std::string, std::string>
    {
        std::map<std::string, std::string> p;
        // Which model did this op use? (per-op thermo override, else its own model word)
        //  (The flat `thermo { activityModel ...; }` form is refused by name by the
        //  override merge, ThermoOverride.H; no propsDict writes it.)
        if (opDict->found("model"))
            p["model"] = opDict->lookupWordOrDefault("model", "");
        if (opDict->found("rationale")) p["rationale"] = opDict->lookupWordOrDefault("rationale", "");
        std::string src = opDict->lookupWordOrDefault("source", "");
        if (src.empty() && opDict->found("provenance"))
            src = opDict->subDict("provenance")->lookupWordOrDefault("source", "");
        p["source"] = src.empty() ? "undeclared" : src;
        return p;
    };

    // --- Run each operation in order ------------------------------------
    int overallRc = 0;
    auto opsList = propsDict->lookupDictList("operations");
    struct OpResult { std::string name, type; std::map<std::string, scalar> diag;
                      std::map<std::string, std::string> prov;
                      std::vector<std::string> head;
                      //  The CURATION axis (maturity), kept apart from
                      //  `diag` (numbers) and `prov` (where the data came
                      //  from) -- see PropertyOperation::curation().  NOT
                      //  `validation`: that key is already this document's
                      //  top-level overlay AAD table.
                      std::map<std::string, std::string> val;
                      //  each diagnostic's unit as the op declares it
                      //  (diagnosticUnit; "" = none, not emitted), and the
                      //  op's own return code (DEV.md 4c C154: a reader
                      //  tells the RUN status from the status of the
                      //  EVIDENCE, so a non-zero rc travels per op).
                      std::map<std::string, std::string> units;
                      int rc = 0;
                      std::vector<PropertyOperation::InactiveProperty> inactive; };
    std::vector<OpResult> opResults;
    std::map<std::string, std::vector<std::string>> opBlocks;


    //  THE VIEWS (DEV.md 4c C147/C149): the propsDict's `views` and
    //  `references`, PARSED BEFORE THE OPERATIONS RUN -- what the dict alone
    //  can refute (the grammar, a reference file, an operation the propsDict
    //  does not declare) is refused before the run it guards is spent.  Each
    //  operation's default views and every name of a published thing are
    //  resolved after them (views::Reader::evaluate).
    std::vector<views::Publication> publications;
    std::unique_ptr<views::Reader> viewReader;
    {
        std::vector<std::string> declared;
        for (std::size_t k = 0; k < opsList.size(); ++k)
            declared.push_back(opsList[k]->lookupWordOrDefault("name",
                opsList[k]->lookupWord("type") + "_" + std::to_string(k)));
        viewReader = std::make_unique<views::Reader>(propsDict, declared);
    }
    selectNamedVariants(opsList, v2Authored, db);   // C398: before any operation runs
    for (std::size_t k = 0; k < opsList.size(); ++k)
    {
        const auto& opDict = opsList[k];
        const std::string opType = opDict->lookupWord("type");
        const std::string opName =
            opDict->lookupWordOrDefault("name", opType + "_" + std::to_string(k));

        if (verbosity >= 2)
            std::cout << ">>>  Operation [" << k << "]:  " << opName
                      << "   (type = " << opType << ")\n";

        auto op = PropertyOperation::New(opType);
        op->setAuthoredV2(v2Authored);
        op->setDatabase(&db);
        const int rc = op->run(opDict, thermo, verbosity);
        if (rc != 0)
        {
            std::cerr << "*** Operation '" << opName << "' returned rc = "
                      << rc << "\n";
            overallRc = rc;
        }
        //  A HEADLINE IS A POINTER INTO THE DIAGNOSTICS.  It tells the GUI
        //  which numbers ARE the answer, so naming a key the op did not
        //  publish asks it to emphasise nothing.  Three ops did: kinetics1D
        //  named `chi2` on a path that publishes R2, estimateComponent named
        //  the four critical constants on a density estimate that publishes
        //  none of them, pitzerActivity named all four AADs when a case gives
        //  it the data for one.  45 of 139 op results across the props
        //  corpus pointed at something absent.
        //
        //  This is the op's own contract with itself, so it is a REFUSAL, not
        //  a warning: it can only be wrong in the C++, never in a case, and
        //  any case exercising the op will surface it in the suite.
        const auto diags = op->diagnostics();
        for (const auto& h : op->headline())
            if (!diags.count(h))
                throw std::runtime_error("operation '" + opName + "' (type "
                    + opType + ") declares the headline diagnostic '" + h
                    + "', which it did not publish.  A headline names which"
                      " of the diagnostics ARE the answer -- derive it from"
                      " what this run actually produced (see Kinetics1D.H),"
                      " never a fixed list covering every path.");
        const auto opProv = opProvenance(opDict);

        //  THE OP'S OWN DICT IS A PURE PARAMETER FILE, so an unread key in it
        //  is a silent instruction (the postDict argument of 2026-08-27,
        //  applied one binary over).  `temperature01` declared `points 25;`
        //  inside `vary {}` -- PropertyScan1D reads `n`, else `step`, else
        //  defaults 21 -- so the case ran 21 points and said nothing.
        //
        //  MEASURED BEFORE SHIPPING, over every props case in the corpus
        //  (97 cases, 11 with findings, four classes), and each class was
        //  understood and closed before this went in -- so a shipped tutorial
        //  never warns on every run, which is what teaches a reader to skip
        //  the warnings.  The corpus is silent behind it.
        dictAudit::report(
            dictAudit::auditTree(*opDict,
                "propsDict operations[" + std::to_string(k) + "] '"
                + opName + "'"),
            verbosity);

        opResults.push_back({ opName, opType, diags, opProv,
                              op->headline(), op->curation(), {}, rc, op->inactiveProperties() });
        for (const auto& kv : diags)
        {
            const std::string u = op->diagnosticUnit(kv.first);
            if (!u.empty()) opResults.back().units[kv.first] = u;
        }
        {
            views::Publication pub{ opName, opType, diags, {}, {}, op->publishedTables(), {} };
            for (const auto& kv : diags)
            {
                pub.units[kv.first] = op->diagnosticUnit(kv.first);
                const std::string lab = op->diagnosticLabel(kv.first);
                if (!lab.empty()) pub.labels[kv.first] = lab;
            }
            pub.defaultViews = op->defaultViews(opName);
            publications.push_back(std::move(pub));
        }
        //  The op's OWN top-level block, if it publishes one (2026-10-20,
        //  PropertyOperation::resultBlock): grouped by block name, emitted
        //  beside the validation table below.
        if (const auto blk = op->resultBlock(); !blk.first.empty())
            opBlocks[blk.first].push_back(blk.second);
    }
    //  The property dictionary's VARIANTS, audited after every operation ran
    //  (C398): a variant no operation selected is announced as never read.
    if (v2Authored)
        if (const DictPtr vb = propertyVariants::variantsBlock(v2Authored))
            dictAudit::report(dictAudit::auditTree(*vb,
                "constant/thermoPhysPropDict variants"), verbosity);

    // --- Experimental datasets: echo each to a CSV in the case dir -------
    // "See, then decide": raw LAB data must be overlaid on the model curves so
    // the student chooses a model from EVIDENCE.  We declare datasets in the
    // propsDict `experimental ( ... )` list (dict-on-disk, no GUI upload) and
    // echo each as `exp_<name>.csv`; the GUI's CSV harvest picks it up through
    // the existing channel (no new transport) and renders it as overlay points.
    struct ExpDataset { std::string name, kind, component, source, citation;
                        std::size_t nPoints = 0; };
    std::vector<ExpDataset> expDatasets;

    // Validation weapon: AAD of each named model vs the measured dataset.
    struct ValBlock { std::string name, abscissa; std::vector<AadRecord> recs; };
    std::vector<ValBlock> validation;

    // SI unit label of a dataset column from its declared source unit -- so the
    // AAD pass classifies by UNIT (affine -> temperature/K; dimensionless ->
    // fraction; pressure -> Pa; else -> "SI"), not by a name guess.
    auto siLabel = [](const std::string& u) -> std::string
    {
        if (u == "-" || u == "frac" || u == "[-]" || u == "dimensionless"
            || u == "none" || u == "mol/mol") return "-";
        auto sp = units::lookupUnit(u);
        if (sp && sp->affine) return "K";
        if (u == "Pa" || u == "kPa" || u == "bar" || u == "mbar"
            || u == "atm" || u == "MPa") return "Pa";
        return "SI";
    };
    if (propsDict->found("experimental"))
    {
        // The dataset's `name` names its FILE (exp_<name>.csv), so two entries
        // sharing one name write over each other: the second dataset's points
        // land in the first one's file and the overlay then draws the same
        // curve twice under two labels.  These are list entries, not dict
        // keys, so the parser's duplicate-key refusal never sees them.
        // Checked BEFORE the loop -- refusing halfway leaves the first
        // dataset's CSV already on disk.
        {
            std::set<std::string> datasetNames;
            for (const auto& e : propsDict->lookupDictList("experimental"))
            {
                const std::string nm = e->lookupWord("name");
                if (!datasetNames.insert(nm).second)
                    throw std::runtime_error("propsDict: two `experimental`"
                        " entries are both named '" + nm + "' -- the name is"
                        " the CSV's filename (exp_" + nm + ".csv), so the"
                        " second would overwrite the first and both overlays"
                        " would draw the same points.  Give each dataset its"
                        " own name.");
            }
        }
        for (const auto& e : propsDict->lookupDictList("experimental"))
        {
            const std::string name = e->lookupWord("name");
            // `dataset` is OPTIONAL (docs/ai/patterns.md S12): an experimental
            // entry with only `models ( ... )` is a pure MODEL-vs-MODEL overlay
            // -- the GUI reads `models` straight from the propsDict and overlays
            // the model curves; there is no lab dataset for the engine to emit.
            // (Was lookupWord("dataset") with NO default, OUTSIDE the try below,
            // so a dataset-less entry aborted the whole run -- the bug.)
            const std::string dsPath = e->lookupWordOrDefault("dataset", "");
            const std::string kind = e->lookupWordOrDefault("kind", "txy");
            const std::string comp = e->lookupWordOrDefault("component", "");
            if (dsPath.empty()) continue;   // model-only comparison: nothing to emit here
            try
            {
                auto ds = Dictionary::fromFile(dsPath);   // relative to the case dir
                ExpDataset rec;
                rec.name = name; rec.kind = kind; rec.component = comp;
                std::vector<AadRecord> aadRecs; std::string aadAbs;   // filled in the columns branch

                if (ds->found("columns"))
                {
                    // Self-describing format: write EVERY column (so the GUI's
                    // overlay has y too -> the x-y / T-y views get their lab
                    // points), each converted to canonical SI by its unit.
                    auto cols = ds->lookupDictList("columns");
                    auto grid = ds->lookupList("data");
                    const std::size_t ncc = cols.size();
                    if (ncc < 2 || grid.empty() || grid.size() % ncc != 0)
                        throw std::runtime_error("dataset 'columns'+'data' grid mismatch");
                    std::vector<std::string> cname(ncc), cunit(ncc);
                    for (std::size_t j = 0; j < ncc; ++j)
                    { cname[j] = cols[j]->lookupWord("name"); cunit[j] = cols[j]->lookupWord("unit"); }
                    auto conv = [](scalar v, const std::string& u) -> scalar
                    {
                        if (u == "frac" || u == "-" || u == "[-]" || u == "dimensionless"
                            || u == "none" || u == "mol/mol") return v;
                        auto sp = units::lookupUnit(u);
                        if (!sp) return v;
                        return sp->affine ? units::affineToK(v, u) : v * sp->factor;
                    };
                    std::ofstream csv("exp_" + name + ".csv");
                    for (std::size_t j = 0; j < ncc; ++j) csv << (j ? "," : "") << cname[j];
                    csv << "\n";
                    const std::size_t rows = grid.size() / ncc;
                    for (std::size_t r = 0; r < rows; ++r)
                    {
                        for (std::size_t j = 0; j < ncc; ++j)
                            csv << (j ? "," : "") << conv(grid[r * ncc + j], cunit[j]);
                        csv << "\n";
                    }
                    rec.nPoints = rows;
                    csv.close();   // flush before the AAD pass re-reads it

                    // Validation weapon: AAD of each named model vs this measured
                    // dataset.  COLUMNS FORMAT ONLY -- the legacy 2-column branch
                    // writes values RAW (not canonical SI), so trusting them here
                    // would yield a plausible but catastrophically wrong AAD; that
                    // branch is left out (no validation emitted) by construction.
                    auto models = e->found("models") ? e->lookupWordList("models")
                                                     : std::vector<std::string>{};
                    if (!models.empty())
                    {
                        std::vector<std::string> siu(ncc);
                        for (std::size_t j = 0; j < ncc; ++j) siu[j] = siLabel(cunit[j]);
                        std::vector<std::string> mpaths;
                        for (const auto& mn : models)
                        {
                            std::string p;
                            for (const auto& od : opsList)
                                if (od->lookupWordOrDefault("name", "") == mn && od->found("output"))
                                { p = od->subDict("output")->lookupWordOrDefault("file", ""); break; }
                            mpaths.push_back(p);
                        }
                        aadRecs = computeAad("exp_" + name + ".csv", siu, mpaths, models);
                        aadAbs  = cname[0];
                    }
                }
                else
                {
                auto flat = ds->lookupList("data");
                if (flat.empty() || flat.size() % 2 != 0)
                    throw std::runtime_error("dataset 'data' must be a flat even list");

                // Column headers chosen so the GUI's findColumn aliases match
                // the model-scan axes (x[<comp>] / T_bubble / c_<comp>).
                std::string c0, c1;
                if (kind == "kinetics") { c0 = "time"; c1 = comp.empty() ? "c" : "c_" + comp; }
                else /* txy/xy/scan */  { c0 = comp.empty() ? "x" : "x[" + comp + "]"; c1 = "T_bubble"; }

                std::ofstream csv("exp_" + name + ".csv");
                csv << c0 << "," << c1 << "\n";
                for (std::size_t k = 0; k + 1 < flat.size(); k += 2)
                    csv << flat[k] << "," << flat[k + 1] << "\n";
                rec.nPoints = flat.size() / 2;
                }

                // Provenance (B1): the entry's `source` + the dataset file's own
                // `provenance { source; citation; }` block -- so un-cited / made-up
                // data is visible, not silently as polished as a defended set.
                rec.source = e->lookupWordOrDefault("source", "");
                if (ds->found("provenance"))
                {
                    auto pv = ds->subDict("provenance");
                    if (rec.source.empty()) rec.source = pv->lookupWordOrDefault("source", "");
                    rec.citation = pv->lookupWordOrDefault("citation", "");
                }
                if (rec.source.empty()) rec.source = "undeclared";
                expDatasets.push_back(rec);

                if (verbosity >= 2)
                    std::cout << ">>>  Experimental dataset '" << name << "' ("
                              << rec.nPoints << " points, kind " << kind
                              << ", source " << rec.source << ") -> exp_" << name << ".csv\n";

                // Validation table (AAD vs measured) + store for the JSON emit.
                if (!aadRecs.empty())
                {
                    if (verbosity >= 2)
                    {
                        std::cout << ">>>  Comparison '" << name << "' (abscissa "
                                  << aadAbs << ", " << rec.nPoints << " measured pts):\n";
                        for (const auto& a : aadRecs)
                        {
                            if (a.property.empty())
                            { std::cout << "       " << std::left << std::setw(12) << a.model
                                        << " --  status: " << a.status
                                        << (a.note.empty() ? "" : " (" + a.note + ")")
                                        << " -- no AAD\n" << std::right; continue; }
                            std::cout << "       " << std::left << std::setw(11) << a.model
                                      << std::setw(13) << a.property << std::right << ": ";
                            if (a.hasAbs || a.hasRel)
                            {
                                if (a.hasAbs) std::cout << "AAD " << a.aadAbs << " " << a.unit;
                                if (a.hasRel) std::cout << (a.hasAbs ? "  rel " : "AAD rel ")
                                                        << a.aadRelPct << "%";
                                std::cout << "   (" << a.nUsed << "/" << a.nMeas << " pts)";
                                if (a.status != "ok") std::cout << "  [" << a.status << "]";
                            }
                            else std::cout << "no AAD  [" << a.status << "]";
                            std::cout << "\n";
                            if (a.nOutOfRange > 0)
                                std::cout << "       [!] " << a.nOutOfRange << " of " << a.nMeas
                                          << " measured pts outside model range -- EXCLUDED\n";
                        }
                    }
                    validation.push_back({ name, aadAbs, aadRecs });
                }
            }
            catch (const std::exception& ex)
            {
                // Never halt a run over a bad dataset -- warn and skip.
                std::cerr << "*** experimental '" << name << "': " << ex.what()
                          << " (skipped)\n";
            }
        }
    }

    // --- The post-processing dictionary: plots and tables -----------------
    //  After every operation and every experimental dataset, before the
    //  machine channel opens (its console tables are for a human).
    std::string postProcessingBlock;
    postProcessingBlock = viewReader->evaluate(publications, verbosity);

    //  C736 S2a: THE CASE SUMMARY, built last from the operations' publications.
    std::string summaryBlock, summaryLog;
    const std::string summaryRunId = summary::newRunId();
    {
        summary::PropsInput si;
        si.propsDict = propsDict;  si.description = description;  si.runId = summaryRunId;
        si.converged = (overallRc == 0);
        si.publications = publications;
        for (const auto& orr : opResults) si.headlines.push_back({ orr.name, orr.head });
        si.logOut = &summaryLog;
        summaryBlock = summary::buildProps(si);
        summary::writeFile(fs::current_path().string(), summaryBlock);
        if (verbosity >= 1) std::cout << "\n" << summaryLog;
    }

    // --- Structured result emitter (JSON) -------------------------------
    // D-c (forum #67/#73): announced BEFORE the JSON stream opens -- an
    // announcement inside the result block corrupts the machine channel.
    announceProvenanceConsumption(ThermoResolutionLog::instance().entries());

    //  THE VERDICT BEFORE THE MACHINE CHANNEL -- the same order the other
    //  three binaries use, and for the same reason choupoSolve records at
    //  its own call site: a reader who stops at the human-readable output
    //  must still meet the divergence banner and the caveat block, and
    //  until 2026-08-30 this binary buried both BELOW a wall of JSON.  The
    //  JSON between the markers is unchanged; every consumer extracts it by
    //  the markers, not by position.
    printProblemDivergence(ProblemDivergence::instance().entries());
    printAdvisorySummary(AdvisoryLog::instance().entries());

    //  C413: the end check of a case that pins the catalogue (a no-op for every
    //  other case); throws under strict, which exits 1 below.  BEFORE the
    //  result block (C613): its `[pins]` lines go to stderr, and the browser's
    //  log merges stderr into stdout line by line, so a line printed while the
    //  JSON was open split it and the Studies tab read "no result".
    //  choupoSolve's emitter does the same (ResultEmitter.cpp).
    records::finalizePins();

    std::cout << "\n<<<Choupo:result-begin>>>\n{\n";
    std::cout << "  \"binary\": \"choupoProps\",\n";
    //  How to cite this run (DEV.md 4c C171 B): the ONE emitter both result
    //  streams share.  TEXT, read by no golden row kind -- it carries the commit.
    std::cout << "  " << citationJson() << ",\n";
    std::cout << "  \"caseDir\": \"" << caseDir.string() << "\",\n";
    std::cout << "  \"components\": [";
    for (std::size_t i = 0; i < thermo.n(); ++i)
        std::cout << (i ? ", " : "") << "\""
                  << thermo.comp(i).name() << "\"";
    std::cout << "],\n";
    //  Same guard as the banner and the gap report: no vapour phase, no
    //  equation of state, and the GUI reads this JSON -- so the second
    //  unguarded eos() would have crashed the run right where the structured
    //  result is emitted, which is the worst possible place to lose stdout.
    std::cout << "  \"eos\": \""
              << (thermo.hasEos() ? thermo.eos().modelName() : std::string("none"))
              << "\",\n";
    std::cout << "  \"operations\": [";
    for (std::size_t k = 0; k < opsList.size(); ++k)
        std::cout << (k ? ", " : "") << "\""
                  << opsList[k]->lookupWordOrDefault("name",
                       opsList[k]->lookupWord("type") + "_" + std::to_string(k))
                  << "\"";
    std::cout << "],\n";

    // Per-operation diagnostics (fit stats, scan counts, ...) -- the GUI
    // Fit view reads these (chi2, reduced chi2, RMS, per-parameter stderr +
    // t95 CI, the correlation matrix, the condition-number proxy).
    std::cout << "  \"operationResults\": [";
    for (std::size_t k = 0; k < opResults.size(); ++k)
    {
        const auto& orr = opResults[k];
        std::cout << (k ? ", " : "") << "\n    { \"name\": \"" << orr.name
                  << "\", \"type\": \"" << orr.type << "\", \"diagnostics\": {";
        std::size_t i = 0;
        for (const auto& [key, val] : orr.diag)
        {
            // Drop non-finite values (a NaN stderr from an ill-conditioned
            // fit) -- "nan"/"inf" tokens are invalid JSON; absence => GUI "--".
            if (!std::isfinite(val)) continue;
            //  jsonNumber: the machine channel's own precision (12 significant
            //  digits), never the console table's leftover fixed(4).
            std::cout << (i++ ? ", " : "") << "\"" << key << "\": " << jsonNumber(val);
        }
        std::cout << "}";
        if (!orr.head.empty())
        {
            std::cout << ", \"headline\": [";
            for (std::size_t h = 0; h < orr.head.size(); ++h)
                std::cout << (h ? ", " : "") << "\"" << orr.head[h] << "\"";
            std::cout << "]";
        }
        //  UNITS -- the op's own unit of each diagnostic it declares one for
        //  (the diagnosticUnit the views hold every series to), so a reader
        //  draws a number with its unit and never guesses one.
        if (!orr.units.empty())
        {
            std::cout << ", \"units\": {";
            std::size_t u = 0;
            for (const auto& [key, val] : orr.units)
                if (orr.diag.count(key) && std::isfinite(orr.diag.at(key)))
                    std::cout << (u++ ? ", " : "") << "\"" << key << "\": " << jsonEscape(val);
            std::cout << "}";
        }
        //  RC -- only when the op returned non-zero: absent means it ran to
        //  its end (a refusal throws, and the run then publishes nothing).
        if (orr.rc != 0) std::cout << ", \"rc\": " << orr.rc;
        std::cout << ", \"provenance\": {";
        std::size_t j = 0;
        for (const auto& [key, val] : orr.prov)
            std::cout << (j++ ? ", " : "") << "\"" << key << "\": \"" << val << "\"";
        std::cout << "}";
        //  CURATION -- emitted only when the op claims maturity at all, so
        //  an absent object means "this op makes no such claim" and an empty
        //  one is never printed to be mistaken for one.  jsonEscape, because
        //  an acceptance ORIGIN is a curator's sentence and will contain
        //  punctuation the raw `prov` loop above would not survive.
        //  INACTIVE PROPERTIES (DEV.md 4c C154): record values the op read
        //  and did not use, with the record and the reason; absent when none.
        if (!orr.inactive.empty())
        {
            std::cout << ", \"inactiveProperties\": [";
            for (std::size_t q = 0; q < orr.inactive.size(); ++q)
                std::cout << (q ? ", " : "") << "{ \"source\": "
                          << jsonEscape(orr.inactive[q].source) << ", \"key\": "
                          << jsonEscape(orr.inactive[q].key) << ", \"reason\": "
                          << jsonEscape(orr.inactive[q].reason) << " }";
            std::cout << "]";
        }
        if (!orr.val.empty())
        {
            std::cout << ", \"curation\": {";
            std::size_t v = 0;
            for (const auto& [key, val] : orr.val)
                std::cout << (v++ ? ", " : "") << "\"" << key << "\": "
                          << jsonEscape(val);
            std::cout << "}";
        }
        std::cout << " }";
    }
    std::cout << "\n  ]";

    // Binary-pair resolution provenance (feeds the GUI foundation navigator +
    // pair-coverage matrix): where each NRTL pair came from + its source tag.
    const auto& resln = ThermoResolutionLog::instance().entries();
    //  problemDivergence -- the separate channel, on this binary too.  A
    //  props run assembles the same thermo package a flowsheet does, and an
    //  ideal-defaulted pair is the same substitution here as there.
    std::cout << ",\n  \"problemDivergence\": [";
    {
        const auto& dv = ProblemDivergence::instance().entries();
        for (std::size_t i = 0; i < dv.size(); ++i)
            std::cout << (i ? "," : "") << "\n    { \"kind\": "
                      << jsonEscape(dv[i].kind)
                      << ", \"locus\": "     << jsonEscape(dv[i].locus)
                      << ", \"requested\": " << jsonEscape(dv[i].requested)
                      << ", \"solved\": "    << jsonEscape(dv[i].solved)
                      << ", \"reason\": "    << jsonEscape(dv[i].reason) << " }";
        std::cout << (dv.empty() ? "]" : "\n  ]");
    }
    //  C736 S0: a properties run balances no plant.  Its laws are NOT_APPLICABLE
    //  by the run's own kind, stated by the binary and copied (an operation's
    //  own closures, closure_max, are in its headline).
    {
        reporting::clearLawDecisions();
        for (const char* law : {"mass", "elements", "energy", "secondLaw", "exergy"})
        {
            reporting::LawDecision d;
            d.law = law; d.binary = "choupoProps"; d.verdict = "NOT_APPLICABLE";
            d.reason = "PROPERTIES_RUN";
            d.detail = "a properties run evaluates operations on one package; it has no plant boundary to balance";
            reporting::recordLawDecision(d);
        }
        reporting::writeLawVerdicts(
            reporting::lawsDirFor(std::filesystem::current_path(), false, 0),
            "NO_REPORT", 0);
        std::cout << ",\n  \"verdicts\": " << reporting::lawVerdictsJson();
    }
    // advisories (forum #75-1/#77-6): the ONE shared emitter.
    std::cout << advisoriesJson(AdvisoryLog::instance().entries());
    std::cout << PropertySourceLog::instance().json();
    std::cout << ",\n  \"thermoResolution\": [";
    for (std::size_t i = 0; i < resln.size(); ++i)
    {
        const auto& p = resln[i];
        std::cout << (i ? "," : "") << "\n    { \"model\": " << jsonEscape(p.model)
                  << ", \"i\": " << jsonEscape(p.i) << ", \"j\": " << jsonEscape(p.j)
                  << ", \"status\": " << jsonEscape(p.status)
                  << ", \"source\": " << jsonEscape(p.source)
                  << ", \"provSource\": " << jsonEscape(p.provSource)
                  << pairResolutionAuditJson(p, jsonEscape) << " }";
    }
    std::cout << "\n  ]";

    // componentCoverage: which thermo capabilities each component carries, so
    // the props Foundation view shows ready-vs-gap (no Antoine -> no VLE) just
    // like a flowsheet case.  Read straight from the base thermo package.
    std::cout << ",\n  \"componentCoverage\": [";
    for (std::size_t i = 0; i < thermo.n(); ++i)
    {
        const auto& c = thermo.comp(i);
        auto b = [](bool v){ return v ? "true" : "false"; };
        std::cout << (i ? "," : "") << "\n    { \"name\": \"" << c.name() << "\""
                  << ", \"criticals\": "   << b(c.Tc() > 0.0 && c.Pc() > 0.0)
                  << ", \"psat\": "        << b(c.recordsVaporPressure())
                  << ", \"vliq\": "        << b(c.Vliq() > 0.0)
                  << ", \"cpIdealGas\": "  << b(c.hasCpIdealGas())
                  << ", \"gibbs\": "       << b(c.hasS298())
                  << ", \"nonvolatile\": " << b(c.isNonvolatile()) << " }";
    }
    std::cout << "\n  ]";

    // componentProvenance: per-value Origin + method/validity/uncertainty parsed
    // from each component's .dat `provenance {}` block (the keystone, 2026-06-06).
    // PARSE-IF-PRESENT: a component with no block emits hasProvenance:false + an
    // empty fields[] (the honest "unattributed" state).  DATA boundary only --
    // never the solver hot path.  Validation (AAD) stays its own sibling channel
    // (the GUI joins them); folding it here is deferred (data-integrity risk).
    {
        auto esc = [](const std::string& s)
        {
            std::string o = "\"";
            for (char ch : s)
            {
                switch (ch)
                {
                    case '"':  o += "\\\""; break;
                    case '\\': o += "\\\\"; break;
                    case '\n': o += "\\n";  break;
                    case '\r': o += "\\r";  break;
                    case '\t': o += "\\t";  break;
                    default:
                        if (static_cast<unsigned char>(ch) >= 0x20) o += ch;  // drop ASCII controls; pass UTF-8
                }
            }
            o += "\"";
            return o;
        };
        std::cout << ",\n  \"componentProvenance\": [";
        for (std::size_t i = 0; i < thermo.n(); ++i)
        {
            const auto& c = thermo.comp(i);
            std::cout << (i ? "," : "") << "\n    { \"name\": " << esc(c.name())
                      << ", \"hasProvenance\": " << (c.hasProvenance() ? "true" : "false")
                      << ", \"fields\": [";
            std::size_t j = 0;
            for (const auto& [field, oi] : c.provenance())
            {
                std::cout << (j++ ? "," : "") << "\n      { \"field\": " << esc(field)
                          << ", \"origin\": " << esc(originToWord(oi.origin))
                          << ", \"method\": " << (oi.method.empty() ? "null" : esc(oi.method))
                          << ", \"methodVersion\": " << (oi.methodVersion.empty() ? "null" : esc(oi.methodVersion))
                          << ", \"validity\": "
                          << (oi.hasValidity
                                ? "[" + std::to_string(oi.validityMin) + "," + std::to_string(oi.validityMax) + "]"
                                : std::string("null"))
                          << ", \"uncertainty\": " << (oi.uncertainty.empty() ? "null" : esc(oi.uncertainty))
                          << ", \"raw\": " << (oi.raw.empty() ? "null" : esc(oi.raw))
                          << " }";
            }
            std::cout << "] }";
        }
        std::cout << "\n  ]";
    }

    // Experimental-dataset provenance (B1): name/kind/component + source +
    // citation + nPoints, so the decision ledger can show whether the lab data
    // a model was judged against is cited or an undeclared paste.
    std::cout << ",\n  \"experimentalDatasets\": [";
    for (std::size_t i = 0; i < expDatasets.size(); ++i)
    {
        const auto& d = expDatasets[i];
        std::cout << (i ? "," : "") << "\n    { \"name\": " << jsonEscape(d.name)
                  << ", \"kind\": " << jsonEscape(d.kind)
                  << ", \"component\": " << jsonEscape(d.component)
                  << ", \"source\": " << jsonEscape(d.source)
                  << ", \"citation\": " << jsonEscape(d.citation)
                  << ", \"nPoints\": " << d.nPoints << " }";
    }
    std::cout << "\n  ]";

    // Validation weapon: AAD of each model vs measured data (additive array; the
    // GUI/consumers may ignore it).  A number is emitted ONLY when status=="ok"
    // (or a coverage-flagged variant); otherwise JSON null + the status reason --
    // a wrong AAD is worse than no AAD.
    {
        //  jsonNumber: the same 12 significant digits as every other number
        //  on the machine channel (a fresh ostringstream defaulted to 6).
        auto numOrNull = [](bool has, double v) -> std::string
        { return has ? jsonNumber(v) : std::string("null"); };
        std::cout << ",\n  \"validation\": [";
        for (std::size_t i = 0; i < validation.size(); ++i)
        {
            const auto& vb = validation[i];
            std::cout << (i ? "," : "") << "\n    { \"dataset\": " << jsonEscape(vb.name)
                      << ", \"abscissa\": " << jsonEscape(vb.abscissa) << ", \"aad\": [";
            for (std::size_t j = 0; j < vb.recs.size(); ++j)
            {
                const auto& a = vb.recs[j];
                std::cout << (j ? "," : "") << "\n      { \"model\": " << jsonEscape(a.model)
                          << ", \"property\": " << (a.property.empty() ? "null" : jsonEscape(a.property))
                          << ", \"kind\": " << (a.kind.empty() ? "null" : jsonEscape(a.kind))
                          << ", \"aadAbs\": " << numOrNull(a.hasAbs, a.aadAbs)
                          << ", \"aadAbsUnit\": " << (a.hasAbs ? jsonEscape(a.unit) : std::string("null"))
                          << ", \"aadRelPct\": " << numOrNull(a.hasRel, a.aadRelPct)
                          << ", \"nMeas\": " << a.nMeas << ", \"nUsed\": " << a.nUsed
                          << ", \"nOutOfRange\": " << a.nOutOfRange
                          << ", \"nNearZeroSkipped\": " << a.nNearZeroSkipped
                          << ", \"nNonFinite\": " << a.nNonFinite
                          << ", \"status\": " << jsonEscape(a.status) << " }";
            }
            std::cout << " ] }";
        }
        std::cout << "\n  ]";
    }

    //  The ops' OWN top-level blocks (PropertyOperation::resultBlock), one
    //  array per block name, each element the op's object as it spelt it.
    //  Absent when no op in the run publishes one -- an empty array would
    //  read as "the block ran and found nothing".
    for (const auto& [blockName, objects] : opBlocks)
    {
        std::cout << ",\n  " << jsonEscape(blockName) << ": [";
        for (std::size_t i = 0; i < objects.size(); ++i)
            std::cout << (i ? ",\n    " : "\n    ") << objects[i];
        std::cout << "\n  ]";
    }

    //  The post-processing dictionary's items (DEV.md 4c C147): titles,
    //  units, series roles and sources; the numbers are the CSVs under
    //  postProcessing/<op>/.  Absent when the run has no view.
    if (!postProcessingBlock.empty())
        std::cout << ",\n  \"postProcessing\": " << postProcessingBlock;
    if (!summaryBlock.empty())
    {
        //  Indented: the result's outer "}" stays the one column-0 brace the readers key on.
        std::string indented;
        for (char c : summaryBlock) { indented += c; if (c == '\n') indented += "  "; }
        std::cout << ",\n  \"summary\": " << indented;
    }

    std::cout << "\n}\n<<<Choupo:result-end>>>\n";

    //  THE CURATION DOSSIER -- written last, so it records the run that
    //  actually happened.  It is a work record with evidence semantics and is
    //  structurally out of the resolver's reach; nothing in it is promoted.
    {
        const auto paths = CurationDossier::instance().write();
        for (const auto& pth : paths)
            std::cout << "\n[curation] dossier written: " << pth
                      << "   (evidence record -- NOT runtime data, and nothing"
                         " promoted; review it, then\n"
                         "           bin/curate/promote-from-dossier to admit a"
                         " property to data/standards/)\n";
    }

    return overallRc;
}
catch (const std::exception& e)
{
    std::cerr << "*** choupoProps fatal error: " << e.what() << "\n";
    return 1;
}
