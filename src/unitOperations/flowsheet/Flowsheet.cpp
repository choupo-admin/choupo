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
\*---------------------------------------------------------------------------*/

#include "thermo/phase/PurePhase.H"
#include "Flowsheet.H"
#include "core/PropertySourceLog.H"
#include "core/DictAudit.H"
#include "core/Advisory.H"
#include "thermo/ThermoAnnounce.H"
#include "thermo/ResolvedView.H"
#include "core/DisplayUnits.H"
#include "core/ExprEval.H"
#include "thermo/EnthalpyDatum.H"            // missingEnthalpyData: name no-datum species
#include "ModelBoundaryAudit.H"
#include "thermo/ThermoPackageBuilder.H"
#include "streams/SpeciationBlock.H"
#include "streams/StreamOverrides.H"
#include "streams/StreamOwnership.H"
#include "streams/UtilityCircuit.H"
#include "io/InternalStateIO.H"
#include "streams/StreamStateIO.H"
#include "core/distribution/SizeDistribution.H"
#include "core/distribution/SizeGrid.H"
#include <fstream>
#include <functional>   // model-boundary audit (H conserved, T is the readout)

#include <cstdio>   // snprintf for advisory message formatting (no ostringstream)
#include "solver/Convergence.H"
#include "solver/NewtonRaphson.H"
#include "solver/NewtonND.H"
#include "unitOperations/analytic/ChainJacobian.H"
#include "solver/Wegstein.H"
#include "core/InfeasibleTrial.H"
#include "thermo/PropertyDomainError.H"
#include <limits>
#include "solver/DominantEigenvalue.H"
#include "streams/Composition.H"
#include "streams/StreamMass.H"
#include "thermo/utility/UtilityCatalogue.H"
#include "thermo/PropertyContext.H"
#include "thermo/ThermoOverride.H"
#include "unitOperations/flowsheet/VariantSelection.H"   // `thermo <name>;` (C398)
#include "unitOperations/flash/IsothermalFlash.H"
#include "unitOperations/flash/StreamEquilibrium.H"  // equilibriumAt / twoPhaseSplit / hOfState: the ONE home
#include "unitOperations/flowsheet/UnitInputs.H"     // streamToDict, buildAugmentedDict
#include "unitOperations/flowsheet/MemberFolder.H"   // solveCore: feed-flash for the true vf

// The dispatcher for unit-op types lives in UnitOperation::New().
// The Flowsheet no longer needs to know about each derived class.

#include <algorithm>
#include <cmath>
#include <filesystem>
#include <iomanip>
#include <iostream>
#include <map>
#include <optional>
#include <memory>
#include <set>
#include <sstream>
#include <stdexcept>
#include "thermo/pureFluid/PureFluidModel.H"
#include "thermo/electrolyte/ElectrolyteModel.H"
#include "thermo/electrolyte/ReactiveVLE.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include "thermo/liquidProperty/ExperimentsFile.H"
#include "thermo/henrysLaw/HenrysLawRegistry.H"
#include "UnitSequence.H"   // C568
namespace Choupo {

bool g_trialFailureBudgetActive = false;   // E43: set by choupoSolve under an outer driver

namespace {

//  THE PERMANENT-GAS SCREEN, WITH ONE HOME.
//
//  A stream whose spec does not pin a phase and whose T exceeds every present
//  component's critical temperature cannot form a liquid: it is a permanent
//  gas / supercritical single phase, so vf = 1.  Cheap and
//  thermo-context-INDEPENDENT (Tc is a global constant), which is why it
//  belongs in the resolver and never in the file reader (the reader stays
//  thermo-free and reads only pins).
//
//  IT WAS APPLIED ONCE, TO THE AUTHORED STREAMS, AND THE STREAMS THAT NEED IT
//  MOST ARE CREATED AFTERWARDS.  `choupo-init0` propagates estimates through
//  the topology well after the resolver has run, so every internal and outlet
//  file it writes was left at the default vf = 0 -- liquid.  On a styrene
//  reactor loop that means 0/reactorIn was written as LIQUID ethylbenzene and
//  steam at 900 K and 1.2 bar, a state no fluid can occupy, and the run then
//  proved it impossible fifteen times over (`IMPOSSIBLE INLET PHASE`, with a
//  Rachford-Rice residual) about a file the tool itself had just produced.
//  Two tools disagreeing about one file, and the silent one was the writer.
//
//  Extracted rather than copied: a second transcription of this screen would
//  drift, and both copies would keep answering.
void screenPermanentGas(ProcessStream& s, const ThermoPackage& thermo)
{
    if (s.vf > 1.0e-6 || s.T <= 0.0) return;     // pinned/computed vapour, or no T
    scalar maxTc = 0.0; bool allHaveTc = true, anyPresent = false;
    for (std::size_t i = 0; i < thermo.n() && i < s.z.size(); ++i)
    {
        if (s.z[i] <= 0.0) continue;
        anyPresent = true;
        const scalar tci = thermo.comp(i).Tc();
        if (tci > 0.0) { if (tci > maxTc) maxTc = tci; }
        else { allHaveTc = false; break; }        // missing Tc -> do not screen
    }
    if (anyPresent && allHaveTc && s.T > maxTc)
        s.vf = 1.0;                               // above every Tc: no liquid possible
}

} // namespace


namespace {

// (The `state`-based stream spec -- saturatedVapour / vaporFraction -- and
//  its two solvers, invertPsat() and solveStateForVf(), were readers of the
//  RETIRED flowsheetDict `streams {}` block.  That block is refused loudly
//  now (stream-state migration, 2026-07-10: one home, no dual reader), so
//  the solvers lost their only caller and go with it.  If a saturated-state
//  spec returns, it returns through the 0/ grammar -- where the code is not
//  this code.  See docs/architecture/stream-state-architecture.md.)


void printStream(const ProcessStream& s, const ThermoPackage& thermo)
{
    const auto& du = DisplayUnits::instance();
    // Flow: molar (kmol/s SI) or mass (kg/s SI, derived via MW_mix).
    const bool mass = du.flowBasis() == FlowBasis::Mass;
    const Dimensions Fdims = mass ? Dims::massFlow : Dims::molarFlow;
    const auto [F_disp, F_lbl] = mass
        ? du.convert(F_mass(s, thermo), Dims::massFlow)
      : du.convert(s.F,               Dims::molarFlow);
    const auto [T_disp, T_lbl] = du.convert(s.T, Dims::temperature);
    const auto [P_disp, P_lbl] = du.convert(s.P, Dims::pressure);
    const int pF    = du.precisionFor(Fdims);
    const int pT    = du.precisionFor(Dims::temperature);
    const int pP    = du.precisionFor(Dims::pressure);
    const int pComp = du.compositionPrecision();

    // vf: fixed 3 decimals normally, but 3 significant digits (scientific
    // below 1e-4) when 0 < vf < 0.01 -- a tiny-but-real vapour fraction must
    // never display as 0.000 next to a two-phase verdict.
    char vfbuf[16];
    std::snprintf(vfbuf, sizeof(vfbuf),
                  (s.vf > 0.0 && s.vf < 0.01) ? "%.3g" : "%.3f",
                  static_cast<double>(s.vf));

    std::cout << "    " << std::left << std::setw(20) << s.name
              << " F = " << std::fixed << std::setprecision(pF)
              << std::setw(9) << F_disp << " " << F_lbl
              << "   T = " << std::setw(7) << std::setprecision(pT) << T_disp << " " << T_lbl
              << "   P = " << std::setw(7) << std::setprecision(pP) << P_disp << " " << P_lbl
              << "   vf = " << vfbuf;

    // Solid phase: a powder / captured-solids stream carries its
    // mass in s[] (kmol/s of solid per species), NOT in the molar fluid
    // flow F.  Without this, a pure-solids stream prints F = 0 and looks
    // empty --- so print the solid mass flow explicitly when present.
    scalar solidMass = 0.0;
    for (std::size_t i = 0; i < s.s.size() && i < thermo.n(); ++i)
        solidMass += s.s[i] * thermo.comp(i).MW();          // kg/s
    if (solidMass > 0.0)
    {
        const auto [sm_disp, sm_lbl] = du.convert(solidMass, Dims::massFlow);
        std::cout << "   solids = " << std::setprecision(pF) << sm_disp << " " << sm_lbl;
    }
    std::cout << "\n";

    // Composition: x_i (mole fractions, the stored z) when molar basis,
    // w_i (mass fractions, derived as z_i * MW_i / Sigma_j z_j * MW_j)
    // when mass basis.  Labels switch too so the student sees `x_` or
    // `w_` and knows which set she is looking at.
    // A solids-carrying stream with (near-)zero fluid flow: the mole-fraction
    // line describes an EMPTY fluid phase -- label it so 'silica=0.0000' is
    // never read as 'no silica here' beside 41 kg/h of solids (student pass-4).
    if (solidMass > 0.0 && s.F < 1.0e-12)
        std::cout << "      (fluid phase empty -- the solids above ARE the stream)\n";
    else if (solidMass > 0.0)
        std::cout << "      (mole fractions below are the FLUID phase only --"
                     " the solids ride their own channel, listed above)\n";
    reportCarried(std::cout, s, "      ");   std::cout << "      " << std::setprecision(pComp);
    if (mass)
    {
        const scalar mw_mix = MWmix(s.z, thermo);
        for (std::size_t i = 0; i < s.z.size(); ++i)
        {
            const scalar wi = (mw_mix > 0)
                ? s.z[i] * thermo.comp(i).MW() / mw_mix
              : 0.0;
            std::cout << "w_" << thermo.comp(i).name() << "=" << wi << "  ";
        }
    }
    else
    {
        for (std::size_t i = 0; i < s.z.size(); ++i)
            std::cout << thermo.comp(i).name() << "=" << s.z[i] << "  ";
    }
    std::cout << "\n";
}


// ---------------------------------------------------------------------------
// A tear stream declared inside a composite node.  Collected by
// flattenNode during recursive expansion and handed back to
// Flowsheet::solve, which seeds streams_[] with the initial guess and
// adds the qualified name to the outer-loop iteration list.  Internal
// recycle in a sector then works exactly like a flat-case recycle,
// with the tear name namespaced by its composite path.
struct CompositeTear
{
    std::string   qualifiedName;       // e.g. "FERMENTATION.Recycle"
    ProcessStream initial;              // initial guess from the 0/ state
    bool          hasInitial = true;    // false: resolve AFTER the manifest-based
                                        // 0/ seeding (topology-first reader,
                                        // forum #83 -- flatten no longer requires
                                        // pre-seeded streams)
};

//  Recursively flatten a flowsheet node into leaf units (sectored-layout step 2/3).
//
//  A node is COMPOSITE (`members` + `connections` + `boundary`) or LEAF
//  (`type`).  We walk the tree, emitting one synthesised unit dict per LEAF
//  with a fully-qualified name (plant.sector.unit) and cabling each inlet to
//  its source per the `connections` at each level.  Returns this node's
//  boundary-outlet map { outlet -> global stream }, so its parent can resolve
//  `<member>/<outlet>` references.
//    nsPrefix : namespace prefix for stream/unit names ("" at the root,
//                 "concentration." inside the plant's first member,...).
//    folderPath : filesystem prefix to locate member folders ("" at the root
//                 [cwd is the case dir], "concentration/" one level down).
//    inletMap : this node's boundary-inlet name -> the global stream feeding it.
//    outTears : OUT.  Each composite (root + recursive members) appends its
//                 own `tearStreams` here, seeded from the 0/ state when it is
//                 already readable at flatten time.  Internal recycle within a
//                 sector becomes a flat-case-style tear after flattening.
//    thermo   : needed to interpret stream state (units, composition).
// ---------------------------------------------------------------------------
// Where a member lives on disk and how its dict is opened: ONE rule, in
// unitOperations/flowsheet/MemberFolder.H, shared with the model-boundary
// auditor (extracted 2026-09-03 -- it was a `static` here, unreachable).

std::map<std::string,std::string> flattenNode(const DictPtr&                                  dict,
    const std::string&                              nsPrefix,
    const std::string&                              folderPath,
    const std::map<std::string,std::string>&        inletMap,
    std::vector<DictPtr>&                           units,
    std::vector<CompositeTear>&                     outTears,
    const ThermoPackage&                            thermo,
    const std::map<std::string, ProcessStream>&     streamReg,
    const DictPtr&                                  rootSystem = nullptr)   // C398: variants
{
    // Stream state never lives in a flowsheetDict -- at ANY level of the
    // plant/sector tree.  The root reader refuses its own block in solve(); a
    // nested sub-flowsheet must refuse just as loudly, naming the node.
    if (dict->found("streams"))
        throw std::runtime_error("Flowsheet: the sub-flowsheet '"
            + (nsPrefix.empty() ? std::string("<root>")
                                : nsPrefix.substr(0, nsPrefix.size() - 1))
            + "' (" + (folderPath.empty() ? std::string("case root")
                                          : folderPath)
            + ") carries a `streams {}` block -- stream state lives in "
              "per-stream 0/ files, never in a flowsheetDict.  Author the "
              "state as 0/<stream> files (bin/choupo-init0 materialises the "
              "rest) and delete the block.  "
              "See docs/architecture/stream-state-architecture.md.");

    // A composite lists its MEMBERS by folder name under `sectors` (UPPERCASE
    // composite sub-flowsheets) and/or `units` (lowercase dignified unit ops --
    // a leaf folder with a `type`).  Both are folder references flattened here;
    // the keyword is the author's SEMANTIC label (a plant has sectors; a
    // flowsheet has units), and a member's real kind is read from its own dict
    // (has `sectors`/`units` -> composite; has `type` -> leaf unit).
    std::vector<std::string> members; propertyVariants::refuseNodeThermo(dict, nsPrefix.empty() ? std::string("the plant's flowsheetDict") : "sector '" + nsPrefix.substr(0, nsPrefix.size() - 1) + "'");   // C402
    if (dict->found("sectors"))
        for (const auto& s : dict->lookupWordList("sectors")) members.push_back(s);
    if (dict->found("units"))
        for (const auto& u : dict->lookupWordList("units")) members.push_back(u);

    // ---- Named-edge connection grammar (stream-state architecture) ---------
    //  A physical stream is a NAMED graph edge with ONE stable identity: the
    //  connection KEY is the stream ID (== its `0/` state filename); `from`/`to`
    //  are producer/consumer PORTS, never identities.  Grammar (the ONLY one --
    //  the anonymous list was retired with the corpus, forum #55 D3):
    //      connections { liquor { from BRINE/liquor; to EXTRACTION/liquor; } }
    struct Edge { std::string name, from, to; };
    std::vector<Edge> edges;
    if (dict->found("connections"))
    {
        const auto& cv = dict->entryValue("connections");
        if (std::holds_alternative<DictPtr>(cv))          // named-edge dict
        {
            auto cd = std::get<DictPtr>(cv);
            for (const auto& key : cd->keys())
            {
                auto e = cd->subDict(key);
                edges.push_back({ key, e->lookupWordOrDefault("from",""),
                                       e->lookupWordOrDefault("to","") });
            }
        }
        else
            throw std::runtime_error("Flowsheet: `connections ( { from; to; } )` "
                "-- the ANONYMOUS list grammar -- was retired (constitution 2.2: "
                "a stream is a NAMED edge whose key is its identity and its 0/ "
                "filename).  Write\n"
                "    connections\n"
                "    {\n"
                "        <streamName> { from <unit>/<port>; to <unit>/<port>; }\n"
                "        <feedName>   { to <unit>/<port>; }     // inlet\n"
                "        <outName>    { from <unit>/<port>; }   // outlet\n"
                "    }\n"
                "An edge that carries a member's output takes the producing "
                "PORT's name; the root may rename a boundary outlet.");
    }
    // port (SECTOR/streamOrChild-port) -> the NAMED edge it belongs to.
    std::map<std::string,std::string> edgeFrom, edgeTo;
    for (const auto& e : edges)
    {
        if (!e.name.empty() && !e.from.empty()) edgeFrom[e.from] = e.name;
        if (!e.name.empty() && !e.to.empty())   edgeTo[e.to]     = e.name;
    }

    // Tear streams declared at THIS composite's level: bare name (as
    // used in connections within this node) -> qualified name (used in
    // the global streams_ registry and the outer-loop iteration).
    std::map<std::string,std::string> tearMap;
    if (dict->found("tearStreams"))
    {
        auto tearNames = dict->lookupWordList("tearStreams");
        for (const auto& bareName : tearNames)
        {
            const std::string qname = nsPrefix.empty()
                                    ? bareName
                                    : nsPrefix + bareName;
            tearMap[bareName] = qname;
            if (streamReg.count(qname))
                // the tear's initial state was seeded from 0/ (the new model)
                outTears.push_back({ qname, streamReg.at(qname) });
            else
                // Not resolvable at flatten time.  In a 0/ case the manifest-
                // based seeding runs AFTER flattening (topology-first reader,
                // forum #83), so defer: solve() resolves it post-seed and
                // throws the honest "no initial guess" there if still missing.
                outTears.push_back({ qname, ProcessStream{}, false });
        }
    }

    auto sourceFor = [&](const std::string& target) -> std::string {
        for (const auto& e : edges)
            if (e.to == target)
                return e.from;
        return "";
    };

    // memberOutletMaps[member][outlet] = the global stream the member produces.
    std::map<std::string, std::map<std::string,std::string>> memberOutletMaps;

    // Resolve a connection endpoint to a GLOBAL stream name.  A bare name is a
    // boundary inlet of THIS node (fed by the parent via inletMap); `member/port`
    // is a member output (the member must already have been processed --- members
    // are listed in flow order).
    auto resolveGlobal = [&](const std::string& ep) -> std::string {
        auto p = ep.find('/');
        if (p == std::string::npos)
        {
            auto it = inletMap.find(ep);
            if (it != inletMap.end()) return it->second;
            // Tear stream: a bare name declared in this composite's
            // `tearStreams` resolves to its initial-guess global name on
            // the first pass; subsequent passes use whatever the producing
            // unit wrote into the same global slot.  Same single-name
            // pattern that flat recycle cases use.
            auto tit = tearMap.find(ep);
            if (tit != tearMap.end()) return tit->second;
            throw std::runtime_error("Flowsheet: boundary inlet '" + ep
                + "' of node '" + nsPrefix + "' is not fed by the parent");
        }
        const std::string ch = ep.substr(0, p), port = ep.substr(p + 1);
        auto cit = memberOutletMaps.find(ch);
        if (cit == memberOutletMaps.end() || !cit->second.count(port))
            throw std::runtime_error("Flowsheet: connection source '" + ep
                + "' is an unknown member output (wrong order or name?)");
        return cit->second.at(port);
    };

    for (const auto& member : members)
    {
        std::string memberBase;   // resolved by readMemberDict below
        // GUARD (forum 2026-07-03, reproducibility): a purely-NUMERIC sector
        // name collides with the OpenFOAM-style instant directories (0/ 1/ 2/)
        // the SolutionWriter puts at the case root -- and .gitignore excludes
        // purely-numeric dirs, so a sector named e.g. `2024` would have its
        // system/ + constant/ SILENTLY IGNORED on commit (data loss).  Refuse
        // it loudly; sector names must carry at least one non-digit.
        if (!member.empty()
            && member.find_first_not_of("0123456789") == std::string::npos)
            throw std::runtime_error("Flowsheet: sector/member name '" + member
                + "' is purely numeric -- it would collide with the "
                  "OpenFOAM-style instant directories (0/ 1/ 2/) and be "
                  "gitignored.  Rename it with at least one letter.");
        DictPtr cd;
        // DUAL-READER (sector-folder discipline).  A member node carries its
        // flowsheetDict in one of two places, tried in this order:
        //   (1) <member>/flowsheetDict        -- the LEAN layout: the dict rises
        //       to the node root, no sparse per-node system/ wrapper, so each
        //       branch is still an independently-runnable case (its dict + the
        //       inherited constant/ + controlDict via the cascade).  This is the
        //       ChemicalPlantTutorial pilot's layout.
        //   (2) <member>/system/flowsheetDict -- the original layout, KEPT for
        //       backwards-compat: the other sectored cases (esterification2sector,
        //       twoSectorDemo) load UNCHANGED via this fallback.
        // The two are never both present for a given node; if neither exists the
        // member must be an inline block in the parent dict.
        cd = readMemberDict(dict, folderPath, member, memberBase);   // + the variables scope

        // Stream state never lives in a flowsheetDict -- refuse a member's
        // `streams {}` block just as loudly as the root's, naming the node.
        if (cd->found("streams"))
            throw std::runtime_error("Flowsheet: the sub-flowsheet '"
                + nsPrefix + member + "' (" + memberBase + ") carries a "
                "`streams {}` block -- stream state lives in per-stream 0/ "
                "files, never in a flowsheetDict.  Author the state as "
                "0/<stream> files (bin/choupo-init0 materialises the rest) "
                "and delete the block.  "
                "See docs/architecture/stream-state-architecture.md.");

        // The member's INTERFACE PORTS.  With named edges there is NO boundary{}:
        // a port `member/p` referenced as a connection `to` is an inlet, as a
        // `from` an outlet -- topology is the truth.  A legacy boundary{} block
        // is still honoured during migration.
        std::vector<std::string> inlets;
        if (cd->found("boundary") && cd->subDict("boundary")->found("inlets"))
            inlets = cd->subDict("boundary")->lookupWordList("inlets");
        else
            for (const auto& e : edges)
            {
                const std::string pre = member + "/";
                if (e.to.rfind(pre, 0) == 0) inlets.push_back(e.to.substr(pre.size()));
            }

        std::map<std::string,std::string> memberInletMap;
        std::vector<std::string> qins;
        for (const auto& inl : inlets)
        {
            const std::string inletPort = member + "/" + inl;
            std::string g;
            auto et = edgeTo.find(inletPort);
            if (et != edgeTo.end())
            {
                // NAMED edge feeds this port.  The physical STREAM is the edge
                // name (namespaced by this domain).  A to-only edge (no `from`)
                // is an EXTERNAL feed -> the edge name IS the global source
                // stream (seeded from 0/); a from+to edge is internal -> resolve
                // the producer (whose edge-named output equals this same name).
                const Edge* ne = nullptr;
                for (const auto& e : edges) if (e.name == et->second) { ne = &e; break; }
                auto teIt = tearMap.find(ne->name);
                if (teIt != tearMap.end())
                    // TEAR edge: the producer is DOWNSTREAM (a recycle back-edge),
                    // not yet flattened -- read the tear's recycle slot instead.
                    g = teIt->second;
                else if (!ne->from.empty())
                    g = resolveGlobal(ne->from);            // internal: the producer
                else
                {
                    // to-only edge = this domain's INLET.  Fed by the PARENT
                    // (inletMap) when nested; an EXTERNAL feed (the edge name)
                    // only at the root, where no parent feeds it.
                    auto im = inletMap.find(ne->name);
                    g = (im != inletMap.end()) ? im->second : (nsPrefix + ne->name);
                }
            }
            else
            {
                const std::string src = sourceFor(inletPort);
                if (src.empty())
                    throw std::runtime_error("Flowsheet: member inlet '" + inletPort
                        + "' is not cabled by any connection");
                g = resolveGlobal(src);
            }
            memberInletMap[inl] = g;
            qins.push_back(g);
        }

        if (cd->found("type"))            // LEAF
        {
            const std::string qname = nsPrefix + member;

            // -----------------------------------------------------------
            //  Utility-port wiring validation.  Instantiate a throwaway
            //  unit op of this type so we can query its `utilityPorts()`;
            //  warn (non-fatal) when a process stream is cabled to a
            //  utility port or a utility stream is cabled to a process
            //  port.  Caught early it saves a student a confusing run.
            // -----------------------------------------------------------
            try {
                auto probe = UnitOperation::New(cd->lookupWord("type"));
                if (probe)
                {
                    const std::string thisType = cd->lookupWord("type");
                    const auto utilPorts = probe->utilityPorts();
                    std::set<std::size_t> utilPortSet(utilPorts.begin(),
                                                     utilPorts.end());
                    for (std::size_t i = 0; i < inlets.size(); ++i)
                    {
                        const std::string& g = qins[i];
                        auto sit = streamReg.find(g);
                        const bool srcIsUtility = (sit != streamReg.end())
                                                  && !sit->second.category.empty();
                        const bool portIsUtility = utilPortSet.count(i) > 0;

                        // Multi-effect cabling is PHYSICALLY CORRECT: effect-1
                        // vapour heats effect-2, so an evaporator's `Steam` port
                        // legitimately receives a sister evaporator's vapour
                        // outlet -- a process stream by nature (it is real
                        // material that leaves as the next condensate, not a
                        // utility tapped off the plant header).  Suppress the
                        // "expects a UTILITY stream" warning exactly for that
                        // case: this unit is an evaporator and the source
                        // endpoint is another evaporator member's outlet.
                        bool multiEffectVapour = false;
                        if (portIsUtility && !srcIsUtility
                            && thisType == "evaporator")
                        {
                            const std::string ep =
                                sourceFor(member + "/" + inlets[i]);
                            const auto slash = ep.find('/');
                            if (slash != std::string::npos)
                            {
                                const std::string srcMember = ep.substr(0, slash);
                                const std::string srcBase =
                                    resolveMemberBase(folderPath, srcMember);
                                const std::string sysPath = srcBase + "system/flowsheetDict";
                                const std::string leanP   = srcBase + "flowsheetDict";
                                std::string srcType;
                                if      (std::filesystem::exists(leanP))
                                    srcType = Dictionary::fromFile(leanP)
                                              ->lookupWordOrDefault("type", "");
                                else if (std::filesystem::exists(sysPath))
                                    srcType = Dictionary::fromFile(sysPath)
                                              ->lookupWordOrDefault("type", "");
                                else if (dict->found(srcMember))
                                    srcType = dict->subDict(srcMember)
                                              ->lookupWordOrDefault("type", "");
                                multiEffectVapour = (srcType == "evaporator");
                            }
                        }

                        if (portIsUtility && !srcIsUtility && !multiEffectVapour)
                            std::cerr << "WARNING: unit '" << qname
                                      << "' input '" << inlets[i] << "' (index "
                                      << i << ") expects a UTILITY stream but is"
                                      << " cabled to a process stream '" << g
                                      << "' (no `category` -- did you forget"
                                      << " `utility <name>;`?)\n";
                        else if (!portIsUtility && srcIsUtility)
                            std::cerr << "WARNING: unit '" << qname
                                      << "' input '" << inlets[i] << "' (index "
                                      << i << ") is a process port but a utility"
                                      << " stream '" << g << "' (category="
                                      << sit->second.category
                                      << ") is cabled to it\n";
                    }
                }
            } catch (const std::exception&) {
                // Unknown type or probe failure: the regular leaf-build
                // code below will surface the same error with full
                // diagnostic context, so swallow here.
            }

            std::vector<std::string> outlets;
            if (cd->found("boundary") && cd->subDict("boundary")->found("outlets"))
                outlets = cd->subDict("boundary")->lookupWordList("outlets");
            else
                for (const auto& e : edges)
                {
                    const std::string pre = member + "/";
                    if (e.from.rfind(pre, 0) == 0) outlets.push_back(e.from.substr(pre.size()));
                }
            std::vector<std::string> qouts;
            std::map<std::string,std::string> omap;
            for (const auto& o : outlets)
            {
                // STREAM IDENTITY = the NAMED EDGE this output port feeds.
                // A named connection `stream { from member/port; ... }` makes the
                // physical stream `stream` (namespaced by this domain); the port
                // is only an endpoint.  Absent a named edge (legacy anonymous
                // list) fall back to the port-qualified name <prefix>.<unit>.<port>.
                const std::string srcEp = member + "/" + o;
                std::string finalQ = qname + "." + o;
                auto ef = edgeFrom.find(srcEp);
                if (ef != edgeFrom.end())
                {
                    finalQ = nsPrefix + ef->second;
                    // A named edge that IS a tear: the producer writes into the
                    // recycle slot so the next pass reads the updated value.
                    auto tit = tearMap.find(ef->second);
                    if (tit != tearMap.end()) finalQ = tit->second;
                }
                // OVERRIDE when a connection routes this output to a tear stream
                // of THIS composite: write directly into the tear's slot.
                for (const auto& e : edges)
                {
                    if (e.from != srcEp) continue;
                    const std::string toEp = e.to;
                    if (toEp.find('/') != std::string::npos) continue;
                    auto tit = tearMap.find(toEp);
                    if (tit != tearMap.end()) { finalQ = tit->second; break; }
                }
                qouts.push_back(finalQ);
                omap[o] = finalQ;
            }
            memberOutletMaps[member] = omap;

            auto u = std::make_shared<Dictionary>(qname);
            u->insert("name", std::string(qname));
            //  THE OWNING SECTOR, STAMPED WHERE IT IS KNOWN.  `nsPrefix` is
            //  the parent chain with a trailing dot ("" at the plant root,
            //  "EXTRACTION." one level down, "A.B." two).  This is the only
            //  place in the engine that holds the hierarchy in hand; every
            //  reader downstream sees a flat list of dotted names, and a
            //  reader that recovered the sector by splitting the last dot
            //  would be doing name identity.  Empty at the root, so a flat
            //  case gains no key and its dict is unchanged.
            if (!nsPrefix.empty())
                u->insert("sector", nsPrefix.substr(0, nsPrefix.size() - 1));
            u->insert("type", cd->entryValue("type")); propertyVariants::refuseInlineFragment(cd, "unit '" + qname + "'");   // C402
            for (const char* k : { "operation", "model", "thermo", "utility" })   // utility: C52, read by the allocation
                if (cd->found(k)) u->insert(k, cd->entryValue(k));
            //  A UNIT'S INLINE `thermo {}` NO LONGER READS (C402): it was refused above
            //  (refuseInlineFragment), so the stamp of its experiments/ folder that
            //  stood here is gone.  A table pin in a unit's own variant reads the
            //  experiments/ of the dictionary that declares it (resolvePropertyContext's
            //  stamp; review row TG-19, held by check_table_laws (j)); no walk up.
            //  (The experiments/ folder is recorded by the engine under a key no
            //  dictionary can write; a hand-written `experimentsDir` is refused by name.)
            if (propertyVariants::selectsByName(u))   // `thermo <name>;` (C398): VariantSelection.H
                flowsheetVariants::resolve(u, flowsheetVariants::nodeSystem(
                    memberBase.substr(0, memberBase.size() - 1), rootSystem), qname);
            // reaction: PER-NODE resolution (Item 0 of the props foundation).
            // A sector/unit's kinetics live WITH it (its own constant/reactions),
            // not only the plant root.  Resolve the named reference HERE from
            // the member's folder (same pattern as dryingCurve/crystallisation)
            // and carry the resolved sub-dict; the CSTR/PFR read an inline
            // `reaction {}` sub-dict, and buildAugmentedDict only does the global
            // lookup when `reaction` is still a string -- so a sub-dict here wins
            // and a bare name still falls through to the global library.
            if (cd->found("reaction"))
            {
                const auto& rv = cd->entryValue("reaction");
                bool resolved = false;
                if (std::holds_alternative<std::string>(rv))
                {
                    const std::string rn = std::get<std::string>(rv);
                    // Walk UP from the unit's own folder through its parent
                    // composites (the sector, then the plant root), taking the
                    // FIRST constant/reactions that defines this reaction.  This
                    // mirrors the thermoPackage / component-overlay cascade: a
                    // reaction declared at the SECTOR that owns it
                    // (e.g. FERMENTATION/constant/reactions -> sucroseToEthanol)
                    // is found by the leaf unit below it during a whole-plant
                    // run -- not only when it sits in the unit's own folder.
                    std::filesystem::path node =
                        std::filesystem::path(memberBase);
                    for (int up = 0; up < 6 && !resolved; ++up)
                    {
                        const std::filesystem::path rp = node / "constant" / "reactions";
                        if (std::filesystem::exists(rp))
                        {
                            auto rlib = kineticsLibrary::materialise(Dictionary::fromFile(rp.string()), thermo);
                            if (rlib->found(rn))
                            {
                                u->insert("reaction", rlib->entryValue(rn));
                                resolved = true;
                                break;
                            }
                        }
                        if (!node.has_parent_path() || node.parent_path() == node) break;
                        node = node.parent_path();
                    }
                }
                if (!resolved) u->insert("reaction", rv);  // bare name -> global library
            }
            // reactions ( r1 r2 ... ): the SAME per-node walk-up as the single `reaction`
            // above, so a sector that owns its kinetics is visible from the root.  An
            // UNRESOLVED list is left for the global library (buildAugmentedDict 3a): it
            // was DROPPED until 2026-10-10, and a unit folder at the plant root (whose
            // walk-up never reaches the case's constant/reactions) failed with "missing
            // sub-dictionary 'reaction'" (greenAmmonia03_basicDesign, DEV.md 4c C57).
            if (cd->found("reactions") && !cd->hasDictList("reactions"))
            {
                const auto names = cd->lookupWordList("reactions");
                std::vector<DictPtr> resolvedList;
                resolvedList.reserve(names.size());
                std::filesystem::path node = std::filesystem::path(memberBase);
                DictPtr rlib;
                for (int up = 0; up < 6; ++up)
                {
                    const std::filesystem::path rp = node / "constant" / "reactions";
                    if (std::filesystem::exists(rp)) { rlib = kineticsLibrary::materialise(Dictionary::fromFile(rp.string()), thermo); break; }
                    if (!node.has_parent_path() || node.parent_path() == node) break;
                    node = node.parent_path();
                }
                if (rlib)
                {
                    bool all = true;
                    for (const auto& rn : names)
                    {
                        if (!rlib->found(rn)) { all = false; break; }
                        auto rd = rlib->subDict(rn);
                        if (!rd->found("name")) rd->insert("name", EntryValue(rn));
                        resolvedList.push_back(rd);
                    }
                    if (all && !resolvedList.empty())
                        u->insert("reactions", EntryValue(resolvedList));
                }
                if (!u->found("reactions")) u->insert("reactions", cd->entryValue("reactions"));
            }
            // dryingCurve: the kinetics live WITH the unit (its own
            // constant/dryingKinetics), not the sector --- so resolve the
            // named reference HERE, from the member's folder, and carry the
            // resolved sub-dict (buildAugmentedDict leaves a sub-dict alone).
            if (cd->found("dryingCurve"))
            {
                const auto& dv = cd->entryValue("dryingCurve");
                bool resolved = false;
                if (std::holds_alternative<std::string>(dv))
                {
                    const std::string dk = memberBase + "constant/dryingKinetics";
                    if (std::filesystem::exists(dk))
                    {
                        auto dlib = Dictionary::fromFile(dk);
                        const std::string dn = std::get<std::string>(dv);
                        if (dlib->found(dn)) { u->insert("dryingCurve", dlib->entryValue(dn)); resolved = true; }
                    }
                }
                if (!resolved) u->insert("dryingCurve", dv);  // leave for global resolution
            }
            // crystallisation: same pattern as dryingCurve --- the
            // nucleation / growth kinetics live with the unit in its
            // own constant/crystallisation library.  Resolve from the
            // member's folder when running a parent composite (the
            // plant root doesn't carry per-unit kinetics) so the
            // Crystalliser(MSMPR) finds its sucroseKinetics block.
            if (cd->found("crystallisation"))
            {
                const auto& kv = cd->entryValue("crystallisation");
                bool resolved = false;
                if (std::holds_alternative<std::string>(kv))
                {
                    const std::string kp = memberBase + "constant/crystallisation";
                    if (std::filesystem::exists(kp))
                    {
                        auto klib = Dictionary::fromFile(kp);
                        const std::string kn = std::get<std::string>(kv);
                        if (klib->found(kn)) { u->insert("crystallisation", klib->entryValue(kn)); resolved = true; }
                    }
                }
                if (!resolved) u->insert("crystallisation", kv);  // leave for global resolution
            }
            // binaryPairs: PER-NODE resolution (Item 0b).  If this node owns a
            // constant/binaryPairs folder, hand its base path to the unit's
            // thermo so NRTL searches the node FIRST (a sector/unit's
            // PARTICULAR pair beats the plant root + the standard library).
            // Carried via the per-unit `thermo {}` override (thermoFor), so it
            // only affects units that actually own local pairs.
            {
                // WALK UP, like the reaction libraries above.  A PARTICULAR pair is
                // usually owned by the SECTOR that needs it, not by the leaf unit --
                // that is what "the data lives with the sector that owns it" means.
                // Looking only at the unit's own folder made the sector's pair
                // invisible from a whole-plant run, and the standard library won
                // silently.  Nearest owner wins; the standard library is the floor.
                //  The owning node is found by MemberFolder.H's nearestPairBase
                //  -- ONE rule, shared with the model-boundary auditor since
                //  2026-09-03 (it had its own copy and read one level too few).
                const std::string ownerStr =
                    nearestPairBase(memberBase.substr(0, memberBase.size() - 1));
                std::filesystem::path node(ownerStr);
                if (!ownerStr.empty())
                {
                    {
                        DictPtr th = u->found("thermo")
                            ? u->subDict("thermo")
                            : std::make_shared<Dictionary>("thermo");
                        th->insert("binaryPairsBase", node.string());
                        // Active-set projection rides the SAME walk-up: the
                        // node that owns the pair base may also declare the
                        // context's active domain -- forward it so the pair
                        // matrix + announcement restrict to it (components
                        // stay GLOBAL; ThermoPackage pushes it into every
                        // activity block).
                        {
                            const std::filesystem::path cpd =
                                node / "constant" / "thermoPhysPropDict";
                            if (std::filesystem::exists(cpd))
                            {
                                auto cd = Dictionary::fromFile(cpd.string());
                                if (cd->found("activeComponents")
                                    && !th->found("activeComponents"))
                                    th->insert("activeComponents",
                                               cd->entryValue("activeComponents"));
                            }
                        }
                        if (!u->found("thermo")) u->insert("thermo", EntryValue(th));
                    }
                }
            }
            // PER-UNIT PROPERTY CONTEXT (F2): hand the unit the `constant/` base of
            // the NEAREST ancestor that owns a constant/thermoPhysPropDict -- its own
            // local override, else its SECTOR's world (sectors/<S>/constant, which
            // `inherits` the plant), else the plant's.  thermoFor resolves the
            // inherits chain; this is the F2 replacement for an inline thermo{} and
            // is what gives a nested unit (sectors/BRINE/unitOperations/crystNaCl)
            // its sector's thermo world without repeating it on the unit.
            {
                std::string base = memberBase.substr(0, memberBase.size() - 1);
                for (int up = 0; up < 8 && !base.empty(); ++up)
                {
                    // G7: both grammar names anchor a property context (v2
                    // first is resolvePropertyContext's job; HERE either name
                    // marks the owning node).
                    if (std::filesystem::exists(base + "/constant/thermoPhysPropDict"))
                    { u->insert("propertyContextBase", std::string(base + "/constant")); break; }
                    const auto slash = base.rfind('/');
                    if (slash == std::string::npos) break;
                    base = base.substr(0, slash);
                }
            }
            if (qins.size() == 1) u->insert("in", std::string(qins[0]));
            else                  u->insert("inputs", EntryValue(qins));
            u->insert("outputs", EntryValue(qouts));
            units.push_back(u);
        }
        else if (cd->found("sectors") || cd->found("units"))   // COMPOSITE member -> recurse
        {
            // A composite member lists its own members by `sectors` (sub-domains)
            // AND/OR `units` (unit ops) -- a sector with a SINGLE unit (BRINE ->
            // unitOperations/crystNaCl) is `units ( crystNaCl )`, still composite.
            memberOutletMaps[member] = flattenNode(cd, nsPrefix + member + ".", memberBase,
                memberInletMap, units, outTears, thermo, streamReg, rootSystem);
        }
        else
            throw std::runtime_error("Flowsheet: member '" + member
                + "' is neither a leaf (`type`) nor a composite (`sectors`/`units`)");
    }

    // This node's boundary-outlet map: connections whose `to` is a bare name.
    // A bare name that's actually a TEAR (this composite's own internal recycle)
    // is NOT a boundary outlet -- it's internal -- so we skip it; the parent
    // never sees it.
    std::map<std::string,std::string> myOutletMap;
    for (const auto& e : edges)
    {
        // NAMED outlet edge: from-only (`from member/port;` no `to`) -- the edge
        // NAME is the domain-outlet stream, aliased to the producer's resolved
        // output.  (A from+to edge is internal; a to-only edge is a feed.)
        if (!e.name.empty() && !e.from.empty() && e.to.empty())
        {
            if (tearMap.count(e.name)) continue;
            myOutletMap[e.name] = resolveGlobal(e.from);
        }
        // Legacy anonymous: `to` is a bare boundary-outlet name, `from` a port.
        else if (e.to.find('/') == std::string::npos && !e.to.empty()
                 && e.from.find('/') != std::string::npos)
        {
            if (tearMap.count(e.to)) continue;
            myOutletMap[e.to] = resolveGlobal(e.from);
        }
    }
    return myOutletMap;
}


// ---------------------------------------------------------------------------
//  Energy-wire resolution (Option C just-wiring).  The consumer
//  unit declares `energyInputs ( { from <srcUnit>.<srcPort>; kind <work|heat>;
//  target <operation-key>; } );`.  The producer declares
//  `energyOutputs ( { name <srcPort>; kind <...>; expression <expr>; } );`.
//  Before the consumer's solve(), we evaluate the expression in the
//  producer's local scope (its operation values + its KPIs) and write
//  the resulting scalar into the consumer's `operation.<target>` key.
//  The unit's solve() then reads it exactly as if the user had written it.
//
//  Returns the list of resolved wires for bookkeeping (the EnergyStreams
//  report).  Throws on a mis-declared wire (missing endpoint, kind
//  mismatch, or unsolved producer).
// ---------------------------------------------------------------------------
std::vector<EnergyWire> resolveEnergyInputs(const DictPtr&                                          udict,
    const std::vector<DictPtr>&                             units,
    const std::map<std::string,std::map<std::string,scalar>>& unitKpis)
{
    std::vector<EnergyWire> resolved;
    if (!udict->found("energyInputs")) return resolved;

    // A shaft NODE sums several work inputs onto one target: e.g. a generator
    // on a gas-turbine shaft receives the turbine's gross work (+) AND the
    // compressor's load (-), netting to the power delivered.  So when a SECOND
    // energyInput targets a key already written this pass, we ACCUMULATE
    // instead of overwriting.  (One input -> plain set, as before.)
    std::set<std::string> writtenTargets;
    auto applyToTarget = [&](const std::string& target, scalar value)
    {
        auto oper = udict->subDict("operation");
        if (writtenTargets.count(target))
            value += oper->lookupScalarOrDefault(target, 0.0);   // shaft sum
        udict->setScalarAtPath("operation." + target, value);
        oper->setDimensions(target, Dims::power);
        writtenTargets.insert(target);
    };

    const std::string consumerName = udict->lookupWord("name");
    auto eins = udict->lookupDictList("energyInputs");
    bool anyFeederDraws = false;   // C481: a feeder that DRAWS power (publishes drawsPower)
    for (const auto& ein : eins)
    {
        // "<srcUnit>.<srcPort>"
        const std::string from   = ein->lookupWord("from");
        const std::string target = ein->lookupWord("target");
        const std::string kind   = ein->lookupWordOrDefault("kind", "work");
        //  C1008: how the two ends of a HEAT wire run past each other.  Read
        //  by the second-law ledger only (reporting/HeatWireLedger.H).
        const std::string arrangement = ein->lookupWordOrDefault("arrangement", "");
        if (!arrangement.empty()
            && (kind != "heat" || (arrangement != "counterCurrent" && arrangement != "coCurrent")))
            throw std::runtime_error("Flowsheet: energyInput '" + from + "' on unit '"
                + consumerName + "': `arrangement " + arrangement
                + "` --- write counterCurrent or coCurrent, on a `kind heat` wire");

        const auto dot = from.find('.');
        if (dot == std::string::npos)
            throw std::runtime_error("Flowsheet: energyInput on unit '"
                + consumerName + "' has malformed `from " + from
                + "` --- expected `<unit>.<port>`");
        const std::string srcUnit = from.substr(0, dot);
        const std::string srcPort = from.substr(dot + 1);

        // Find the source unit's declaration.
        DictPtr srcDict;
        for (const auto& u : units)
            if (u->lookupWord("name") == srcUnit) { srcDict = u; break; }
        if (!srcDict)
            throw std::runtime_error("Flowsheet: energyInput on unit '"
                + consumerName + "' refers to source unit '" + srcUnit
                + "' which is not declared");

        // Distillation columns expose two INTRINSIC heat ports --- the
        // condenser (rejected heat, +; heats the consumer) and the reboiler
        // (heat demand, -; a unit supplying it is cooled).  No energyOutputs
        // block needed: the value IS the column's duty KPI.  Heat integration
        // wires onto a column the SAME consumer-side way as every other
        // energy link, so the student learns one rule.  Forward links only:
        // the column must already have solved (a feedback link --- e.g. the
        // condenser preheating the column's own feed --- is an energy tear,
        // handled in a later step).
        const std::string srcType = srcDict->lookupWordOrDefault("type", "");
        if ((srcType == "distillationColumn" || srcType == "shortcutColumn")
            && (srcPort == "condenser" || srcPort == "reboiler"))
        {
            if (kind != "heat")
                throw std::runtime_error("Flowsheet: heat-link '" + from + " -> "
                    + consumerName + "' must be `kind heat` --- a column's "
                    + srcPort + " is a heat port");
            const auto& km = unitKpis.count(srcUnit) ? unitKpis.at(srcUnit)
                                                     : std::map<std::string,scalar>{};
            const std::string kpiKey =
                (srcPort == "condenser") ? "Q_condenser_kW" : "Q_reboiler_kW";
            auto it = km.find(kpiKey);
            // FORWARD link: the column has already solved this pass -> use its
            // duty.  FEEDBACK link (the column is downstream of this consumer,
            // e.g. its condenser preheats the column's own feed): the duty is
            // not known yet on the first pass -> use 0 as the initial guess.
            // `unitKpis` PERSISTS across recycle sweeps, so on later passes
            // `it` finds the previous pass's value and the energy tear
            // converges by successive substitution (the outer loop is forced
            // on when a feedback link is present; see the solve dispatch).
            const scalar dutyKW = (it != km.end()) ? it->second : 0.0;
            // Heat available to the consumer: condenser rejects (+ heats),
            // reboiler demands (- cools whoever supplies it).  kW -> W.
            const scalar value = -dutyKW * 1000.0;
            applyToTarget(target, value);
            EnergyWire w;
            w.fromUnit = srcUnit;  w.fromPort = srcPort;
            w.toUnit   = consumerName;  w.toTarget = target;
            w.kind     = "heat";  w.value = value;
            w.arrangement = arrangement;
            resolved.push_back(std::move(w));
            continue;
        }

        //  C1016: a stage duty of the column is not a heat port yet; said by name.
        if (srcType == "distillationColumn" && srcDict->found("operation")
            && srcDict->subDict("operation")->hasDictList("stageHeat"))
            for (const auto& e : srcDict->subDict("operation")->lookupDictList("stageHeat"))
                if (e->lookupWordOrDefault("name", "") == srcPort)
                    throw std::runtime_error("Flowsheet: energyInput on unit '" + consumerName
                        + "' reads `from " + from + "`, and '" + srcPort + "' is a `stageHeat` entry of"
                          " the column.  A stage duty cannot be wired to another unit yet; only"
                          " `condenser` and `reboiler` can.  Declare a `utility` in the entry instead.");

        // Locate the matching energyOutputs entry on the source.
        if (!srcDict->found("energyOutputs"))
            throw std::runtime_error("Flowsheet: source unit '" + srcUnit
                + "' has no `energyOutputs` block, but '" + consumerName
                + "' tries to read its port '" + srcPort + "'");
        auto eouts = srcDict->lookupDictList("energyOutputs");
        DictPtr eout;
        for (const auto& eo : eouts)
            if (eo->lookupWord("name") == srcPort) { eout = eo; break; }
        if (!eout)
            throw std::runtime_error("Flowsheet: source unit '" + srcUnit
                + "' declares no energyOutputs port named '" + srcPort + "'");

        // Validate kind match (typed ports: a `work` wire cannot connect
        // to a `heat` input --- caught here, at build time).
        const std::string srcKind = eout->lookupWordOrDefault("kind", "work");
        if (srcKind != kind)
            throw std::runtime_error("Flowsheet: energy wire '" + from
                + " -> " + consumerName + "." + target + "' kind mismatch"
                  " --- producer is '" + srcKind + "', consumer expects '"
                + kind + "'");

        // Build the resolver scope: producer's operation values FIRST
        // (the hardware spec --- e.g. turbine.operation.W_shaft), then its
        // KPIs (results --- e.g. eta_isen, T_out).  Dotted identifiers are
        // not supported  (local scope only); the user can build
        // any cross-unit dependency via DesignSpec.
        DictPtr srcOper = srcDict->subDict("operation");
        const auto& srcKpiMap = unitKpis.count(srcUnit)
                                ? unitKpis.at(srcUnit)
                              : std::map<std::string,scalar>{};

        auto resolve = [&](const std::string& name) -> scalar
        {
            if (srcOper->found(name))
                return srcOper->lookupScalar(name);
            auto it = srcKpiMap.find(name);
            if (it != srcKpiMap.end()) return it->second;
            throw std::runtime_error("Flowsheet: energy expression on '"
                + srcUnit + "." + srcPort + "' references unknown identifier"
                  " '" + name + "' (not in producer's operation or KPIs)");
        };

        const std::string expr = eout->lookupWord("expression");
        const scalar value = evalExpr(expr, resolve);

        {
            auto dpIt = srcKpiMap.find("drawsPower");
            if (kind == "work" && dpIt != srcKpiMap.end() && dpIt->second > 0.5)
                anyFeederDraws = true;
        }

        // Inject into the consumer's operation block (summing onto the target
        // if a shaft node receives several work inputs); applyToTarget also
        // marks the entry's dimensions so `lookupScalar(..., Dims::power)`
        // accepts it.
        applyToTarget(target, value);

        EnergyWire w;
        w.fromUnit = srcUnit;
        w.fromPort = srcPort;
        w.toUnit   = consumerName;
        w.toTarget = target;
        w.kind     = kind;
        w.value    = value;
        w.arrangement = arrangement;
        resolved.push_back(std::move(w));
    }
    //  The direction the wires carry, told to the consumer every pass (any-of
    //  over its wires): the one fact a passive sink cannot read from a number.
    if (udict->found("operation") && udict->lookupWordOrDefault("type", "") == "electricLoad")
        udict->setScalarAtPath("operation.drawsPower", anyFeederDraws ? 1.0 : 0.0);
    return resolved;
}

//  Admissibility of a published outlet (C498).  Relative tolerance on the
//  scale of the unit's own throughput; see the guard in runUnit.
namespace {
constexpr double kAdmitRel = 1.0e-6;

double inletThroughput(const std::map<std::string, ProcessStream>& streams,
                       const DictPtr& udict)
{
    std::vector<std::string> names;
    if (udict->found("in"))          names.push_back(udict->lookupWord("in"));
    else if (udict->found("inputs")) names = udict->lookupWordList("inputs");
    double sum = 0.0;
    for (const auto& n : names)
    {
        auto it = streams.find(n);
        if (it != streams.end() && std::isfinite(it->second.F))
            sum += std::fabs(it->second.F);
    }
    return sum;
}

std::optional<std::string> outletInadmissible(const ProcessStream& s,
                                              const ThermoPackage& thermo,
                                              double inletF)
{
    auto num = [](double v) {
        std::ostringstream o; o << std::setprecision(6) << v; return o.str(); };
    auto cname = [&](std::size_t i) {
        return i < thermo.components().size() ? thermo.components()[i].name()
                                              : std::string("#") + std::to_string(i); };
    if (!std::isfinite(s.F) || !std::isfinite(s.T) || !std::isfinite(s.vf))
        return std::string("has a non-finite total flow, temperature or vapour fraction (F = ")
            + num(s.F) + ", T = " + num(s.T) + ", vf = " + num(s.vf) + ")";
    for (std::size_t i = 0; i < s.z.size(); ++i)
        if (!std::isfinite(s.z[i]))
            return "has a non-finite mole fraction of component '" + cname(i) + "'";
    //  scale: the unit's inlet throughput, or its own outlet's when it has none
    const double scale = (inletF > 0.0) ? inletF : std::fabs(s.F);
    if (s.F < -kAdmitRel * scale)
        return "has a NEGATIVE total flow, F = " + num(s.F * 3600.0) + " kmol/h";
    for (std::size_t i = 0; i < s.z.size(); ++i)
    {
        const double flow = s.F * s.z[i];
        if (flow < -kAdmitRel * scale)
            return "has a NEGATIVE flow of component '" + cname(i) + "', "
                + num(flow * 3600.0) + " kmol/h (mole fraction " + num(s.z[i])
                + ", unit throughput " + num(scale * 3600.0) + " kmol/h)";
    }
    if (s.vf < -kAdmitRel || s.vf > 1.0 + kAdmitRel)
        return "has a vapour fraction outside [0, 1], vf = " + num(s.vf);
    return std::nullopt;
}
} // namespace

//  Trial sweeps (quiet: a Newton probe or a Wegstein iterate) that met a
//  NEGATIVE outlet pressure and handled it as before; reset when a recycle
//  solve starts, announced when it ends.
//  E43: the tear Newton's trial-failure budget is ACTIVE only under an outer
//  driver (set by choupoSolve); a plain run is byte-identical to before.
std::size_t g_trialPressureClamps = 0;
//  THE METER (C587 S-C1): unit solves by unit name since the tear Newton
//  began.  A count, never a clock.  Printed only when the case DECLARES
//  `recycleJacobian`, so a run that does not is byte-identical.
std::map<std::string, std::size_t> g_unitSolves;
std::string g_trialPressureFirst;   void requireAssumedDatumConserved(const DictPtr&, const std::vector<std::string>&, const std::map<std::string,ProcessStream>&, const ThermoPackage&, const std::string&, const std::string&);   // end of file

// ---------------------------------------------------------------------------
//  Execute a single unit op, register its produced streams under the
//  user-given names.  Used both in single-pass and Wegstein-outer modes.
// ---------------------------------------------------------------------------
void runUnit(const DictPtr&                                          udict,
             std::map<std::string,ProcessStream>&                     streams,
             std::map<std::string,std::map<std::string,scalar>>&      unitKpis,
             std::map<std::string,std::map<std::string,std::string>>& unitKpiUnits,
             std::map<std::string,std::vector<scalar>>&               unitResiduals,
             std::map<std::string,UnitProfile>&                       unitProfiles, std::map<std::string,ColumnParts>& unitParts, std::map<std::string,std::vector<HeadlinePointer>>& unitHeadlines, std::map<std::string,std::vector<ClosureVariable>>& unitClosures,
             std::map<std::string,std::shared_ptr<solver::JacobianAuditLedger>>& unitJacobianAudits,
             const std::map<std::string,
                            std::map<std::string,UnitProfile>>&       declaredInteriors,
             const ThermoPackage&                                     thermo,
             const DictPtr&                                           solverDict,
             const DictPtr&                                           reactionsDict,
             const DictPtr&                                           dryingDict,
             const DictPtr&                                           crystDict,
             const DictPtr&                                           sizeGridDict,
             int                                                      verbosity,
             int                                                      unitIdx,
             bool                                                     quiet,
             const std::vector<Flowsheet::CompanionWorld>*            companions = nullptr)
{
    const std::string uname  = udict->lookupWord("name");
    const std::string utype  = udict->lookupWord("type"); const unitSequence::Mark sequenceMark(uname, utype);   // C568
    // Some unit ops (the passive shaft sinks like `electricLoad`) carry
    // no process streams across their boundary — only an energy wire.
    // Missing `outputs` is harmless for those: the producedStreams()
    // contract returns an empty list and the iteration below skips
    // cleanly.  Default to an empty list when omitted.
    std::vector<std::string> outputs;
    if (udict->found("outputs"))
        outputs = udict->lookupWordList("outputs");

    if (!quiet)
    {
        std::cout << "\n>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>\n"
                  << ">>>  Unit [" << unitIdx << "]:  " << uname
                  << "   (type = " << utype << ")\n";
        std::cout << ">>>  ";
        if (udict->found("inputs"))
        {
            std::cout << "Inputs: ";
            for (const auto& n : udict->lookupWordList("inputs"))
                std::cout << n << "  ";
        }
        else if (udict->found("in"))
            std::cout << "Input: " << udict->lookupWord("in");
        else
            std::cout << "(no process streams; energy-wire only)";
        std::cout << "  →  ";
        for (const auto& on : outputs) std::cout << on << "  ";
        // Thermo-model provenance (the cascade made LOUD): which model this
        // unit runs, and whether it INHERITS the global package or carries a
        // LOCAL `thermo {}` override.  Inheritance-by-omission is otherwise
        // invisible; glass-box says show it.  See CLAUDE.md sec.10.
        std::cout << "\n>>>  thermo: ";
        if (udict->found("thermo"))
        {
            std::cout << "LOCAL override —";
            auto th = udict->subDict("thermo");
            for (const auto& k : th->keys())
            {
                if (k == propertyVariants::selectedKey()) { std::cout << " variant '" << th->lookupWord(k) << "' of the property dictionary:"; continue; }
                std::string m = "?";
                try { m = th->subDict(k)->lookupWordOrDefault("model", "?"); }
                catch (const std::exception&) {}
                std::cout << " " << k << "=" << m;
            }
            std::cout << "  (components inherited)";
        }
        else
            std::cout << "inherited (global package)";
        std::cout << "\n>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>\n\n";
    }

    auto augmented = buildAugmentedDict(udict, utype, streams, thermo, solverDict, reactionsDict, dryingDict, crystDict);
    //  THE CASE'S SIZE GRID (C361), handed to every unit: one that writes a
    //  size distribution of its own (a crystalliser, a spray dryer, a mill)
    //  writes it on these classes.  Absent unless the case declares one, so
    //  every case written before it reaches its units unchanged.
    if (sizeGridDict && !augmented->found("sizeGrid"))
        augmented->insert("sizeGrid", sizeGridDict);

    auto unit = UnitOperation::New(utype);

    //  A COMPUTED INLET THIS UNIT'S OWN WORLD PLACES ACROSS THE LINE (review
    //  TD-17).  Judged HERE, at the hand-over, because only here are both
    //  worlds known: `thermo` is the unit's own, and the producer's is
    //  stamped on the stream (below, on every outlet).  A unit that declares
    //  ONE inlet phase (its acceptance, per port where it declares ports)
    //  refuses a pure stream its world puts beyond the band on the other
    //  side; the sentence has one home, flashState::heldPhaseBeyondBandRefusal.
    //  An authored inlet was refused before any unit ran.
    {
        const UnitAcceptance acc = unit->acceptance();
        std::vector<std::string> ins;
        if (udict->found("inputs")) ins = udict->lookupWordList("inputs");
        else if (udict->found("in")) ins.push_back(udict->lookupWord("in"));
        for (std::size_t k = 0; acc.declared && k < ins.size(); ++k)
        {
            const auto& ph = (k < acc.ports.size()) ? acc.ports[k].phases
                                                    : acc.phases;
            if (ph.liquid == ph.vapour) continue;       // holds no one phase
            const auto st = streams.find(ins[k]);
            if (st == streams.end() || st->second.authoredInlet) continue;
            if (auto why = flashState::heldPhaseBeyondBandRefusal(
                    utype + " '" + uname + "'", st->second, ph.liquid, thermo))
                throw std::runtime_error(*why);
        }
    }

    //  WHAT THE CASE DECLARES THIS UNIT STARTS FROM
    //  (0/internalStates/<SECTOR>/<unit>, one block per kind).
    //  Handed over BEFORE solve so the unit can seed its own interior from it
    //  -- and announce which of the two routes it took.  A unit that declares
    //  no readable kind never sees one: the flowsheet refused the file at the
    //  flatten seam.
    {
        auto di = declaredInteriors.find(uname);
        if (di != declaredInteriors.end()) unit->setDeclaredInterior(di->second);
    }
    //  THE PARTS OF THIS UNIT ON THEIR OWN PROPERTY VARIANT (a column's
    //  decanter), built before the solve by selectNamedVariants: the one door.
    if (companions)
        for (const auto& c : *companions) unit->setCompanion(c.block, *c.package, c.variant, uname);
    //  THE PROFILE THIS UNIT CONVERGED TO ON THE PREVIOUS RECYCLE PASS of this
    //  run (`unitProfiles` is emptied when a solve begins and written only
    //  after a unit returned converged).  The unit decides whether to start
    //  from it, and announces it when it does; on a first or single pass
    //  there is none.
    {
        auto pp = unitProfiles.find(uname);
        if (pp != unitProfiles.end()) unit->setPreviousPassProfile(pp->second);
    }
    //  THE UNIT'S JACOBIAN AUDITS OF THIS RUN: one ledger per unit, made on
    //  its first pass and handed to every later one, so a structure or an
    //  analytic Jacobian is measured against the dense finite differences
    //  once per unit per run (the unit announces a verdict it only read).
    {
        auto& led = unitJacobianAudits[uname];
        if (!led) led = std::make_shared<solver::JacobianAuditLedger>();
        unit->setJacobianAuditLedger(led);
    }

    // Silence inner logs during outer Wegstein iterations except the last one
    int vUsed = quiet ? 0 : verbosity;
    //  The unit being solved, for the liquid-property sources (C378).
    PropertySourceLog::Scope propertyScope(unit->type(), uname);
    int rc = unit->solve(augmented, thermo, vUsed);
    ++g_unitSolves[uname];
    //  The view the unit kept for the chain-product tear Jacobian (S-C1);
    //  taken only while the loop is recording.
    if (analytic::chainRecording())
        analytic::recordChainView(uname, unit->chainView());
    if (rc != 0)
        throw std::runtime_error("Flowsheet: unit '" + uname
            + "' failed to converge");

    //  ---- A key nobody read is a key that did nothing --------------------
    //
    //  The unit has now consulted everything it was ever going to consult, so
    //  anything still unread in its `operation {}` block had no effect on the
    //  answer above -- while the author believes it did (`murphreeEficiency
    //  0.70;` parses, sits there, and the column runs ideal-tray: distillate
    //  toluene 0.94 instead of 2.47 kmol/h, nothing said).  THE WHOLE TREE of
    //  the block is walked, not its first level: `geometry { dZ 6 m; }` for
    //  `dz` is as dead as a key at the top (DictAudit.H `auditTree`).
    //  Only on the LAST pass: a recycle re-solves each unit many times, and
    //  the same slip announced once per Wegstein iteration is noise that
    //  teaches the reader to scroll past it.
    if (!quiet && augmented->found("operation"))
    {
        const auto findings = dictAudit::auditTree(*augmented->subDict("operation"),
                                               "unit '" + uname + "' operation{}");
        dictAudit::report(findings, verbosity);
    }

    auto produced = unit->producedStreams();
    if (produced.size() < outputs.size())
        throw std::runtime_error("Flowsheet: unit '" + uname + "' produced "
            + std::to_string(produced.size()) + " streams but "
            + std::to_string(outputs.size()) + " names declared");

    // Inherit P from first input if unit did not set it
    scalar P_inherit = 1.0;
    if (udict->found("in"))
        P_inherit = streams.at(udict->lookupWord("in")).P;
    else if (udict->found("inputs"))
        P_inherit = streams.at(udict->lookupWordList("inputs").front()).P;

    //  Inlet speciation captured BEFORE registration (an in-place name
    //  would overwrite it) -- the transport contract below reads it.
    std::shared_ptr<const ProcessStream::Speciation> inletBlock;
    const ProcessStream* inletS = nullptr;
    if (udict->found("in"))
    {
        auto itIn = streams.find(udict->lookupWord("in"));
        if (itIn != streams.end())
        {
            inletS     = &itIn->second;
            inletBlock = itIn->second.speciation;
        }
    }

    for (std::size_t k = 0; k < outputs.size(); ++k)
    {
        ProcessStream s = produced[k];
        s.name = outputs[k];
        //  P == 0 is the sentinel "this unit did not set a pressure" (every
        //  cstr and pfr publishes it by design): the outlet inherits the
        //  first inlet's.  P < 0 is a DIFFERENT fact -- a pipe whose drop
        //  exceeds its inlet -- and is never the inlet's pressure.  An
        //  ACCEPTED pass refuses it by name; a TRIAL sweep (a Newton
        //  probe or a Wegstein iterate, quiet) may legitimately visit it
        //  on its way, keeps the old handling and is counted so the end
        //  of the solve announces it (docs/design/a-negative-pressure-is-
        //  refused.md).
        if (s.P < 0.0)
        {
            if (quiet)
            {
                ++g_trialPressureClamps;
                if (g_trialPressureClamps == 1)
                    g_trialPressureFirst = "unit '" + uname + "' stream '"
                        + outputs[k] + "' published " + std::to_string(s.P * 1.0e-5)
                        + " bar from an inlet at "
                        + std::to_string(P_inherit * 1.0e-5) + " bar";
                //  A trial that publishes a negative pressure is an INFEASIBLE
                //  trial, never the inlet's pressure standing in for it
                //  (DEV.md 4c C245 slice 2, audit H16): the Newton line search
                //  shortens the step, Wegstein falls back to direct
                //  substitution, and a seed that is itself infeasible refuses.
                throw InfeasibleTrial("unit '" + uname + "' (" + utype
                    + "): outlet stream '" + outputs[k] + "' would have a"
                    + " NEGATIVE pressure, P = "
                    + std::to_string(s.P * 1.0e-5) + " bar, from an inlet at "
                    + std::to_string(P_inherit * 1.0e-5) + " bar");
            }
            else
            {
                std::ostringstream m;
                m << "unit '" << uname << "' (" << utype << "): outlet stream '"
                  << outputs[k] << "' has a NEGATIVE pressure, P = "
                  << std::fixed << std::setprecision(4) << s.P * 1.0e-5
                  << " bar, from an inlet at " << P_inherit * 1.0e-5
                  << " bar -- the pressure drop exceeds the inlet pressure, so"
                  << " there is no physical outlet state, and substituting the"
                  << " inlet pressure would report a pressure the unit did not"
                  << " compute.  Reduce the drop (a larger diameter, a shorter"
                  << " line, a lower flow) or add a pump or a valve to a fixed"
                  << " pressure.";
                throw std::runtime_error("Flowsheet: " + m.str());
            }
        }
        //  ---- ADMISSIBILITY OF THE OUTLET (DEV.md 4c C498; external review
        //  R-011, R-012) -------------------------------------------------
        //  A stream is a total flow, a composition and a vapour fraction; a
        //  unit that publishes a NEGATIVE component flow, a vapour fraction
        //  outside [0, 1] or a non-finite number has not computed a state
        //  that exists.  cstr01_first_order with the feed acid cut from 0.5
        //  to 0.1 kmol/h published an acid mole fraction of -0.357 and the
        //  run said "converged"; the same problem scaled by 1e-5 was clipped
        //  to zero and created 44 % of mass.  ONE guard here, where every
        //  unit's outlets pass, so no unit has to remember it.
        //  THE THRESHOLD IS RELATIVE, never a mol/s floor: roundoff and the
        //  inner solvers' stopping tests are relative to the size of what
        //  flows, so a negative flow is admitted only up to kAdmitRel times
        //  the unit's own inlet throughput (the sum of its inlets' total
        //  flows; a unit with no inlet -- a source -- is measured against its
        //  own outlet's total flow, so a zero-feed unit divides by nothing and
        //  an absolute floor is never needed).  A floor in mol/s would hide
        //  a real fault in exactly the small-scale problem it was set for.
        //  On a TRIAL sweep it is an InfeasibleTrial, as the negative pressure
        //  above (the line search shortens the step); on an accepted pass it
        //  is refused by unit, stream, component and value.
        if (auto why = outletInadmissible(s, thermo, inletThroughput(streams, udict)))
        {
            if (quiet)
                throw InfeasibleTrial("unit '" + uname + "' (" + utype
                    + "): outlet stream '" + outputs[k] + "' " + *why);
            throw std::runtime_error("Flowsheet: unit '" + uname + "' (" + utype
                + "): outlet stream '" + outputs[k] + "' " + *why
                + " -- the unit published a state that does not exist, so the"
                + " run is refused rather than reported as converged.");
        }
        //  C559 S2, the OUTLET arm of the declared-phase verdict: an outlet a
        //  producer publishes with a pinned single phase gets the question an
        //  authored inlet gets (`declaredPhaseVerdict`).  ANNOUNCED, once per
        //  stream and run, never refused: measured over the shipped steam
        //  cases, six publish a chest condensate pinned liquid at the
        //  steam's own T (on the saturation line to 4e-4 K in the settled
        //  runs, up to 0.1 K off in an iterate), so a refusal would reject
        //  shipped cases for rounding at the line.
        if (!quiet && s.phasePinned && s.F > 0.0
            && (s.vf <= 0.0 || s.vf >= 1.0))
        {
            static std::set<std::string> announcedOutlets;
            const std::string key = uname + "/" + outputs[k];
            if (announcedOutlets.insert(key).second)
            {
                const auto v = flashState::declaredPhaseVerdict(outputs[k],
                    "outlet of unit '" + uname + "'", s, thermo);
                if (v.kind != flashState::DeclaredPhaseVerdict::Kind::match)
                    AdvisoryLog::instance().add("model", "warning",
                        "stream '" + outputs[k] + "'",
                        "OUTLET " + v.message + "  (Announced, not refused: "
                        "a producer's published pin, C559 S2.)");
            }
        }
        if (s.P <= 0.0) s.P = P_inherit;
        s.producedBy      = uname;                       // TD-17: who, and
        s.producedInWorld = flashState::pureWorldName(thermo, s.z, s.T);  // where
        streams[outputs[k]] = s;
    }

    //  ---- Basis carriage across the unit (basis-reconciliation spike S2,
    //  ratified 2026-08-03; docs/design/basis-reconciliation-spike.md) ----
    //  (a) ORIGIN: a block the unit itself attached to an outlet is the
    //      chemistry it SOLVED there -- stamp who answered for it.
    //  (b) TRANSPORT: a composition-preserving unit under a LOCAL
    //      `thermo {}` override whose world does NOT resolve the case's
    //      chemistry carries its inlet's block as MATTER.  Without this
    //      the post-solve pass re-derives the outlet's block with the
    //      GLOBAL package -- the silent respeciation across a model
    //      boundary the spike forbids: the unit's own world is molecular,
    //      so the block it outputs must be carried, not re-asked in a
    //      world the unit is not running.
    {
        const bool overrideWorld = udict->found("thermo");
        const bool worldResolves = thermo.hasReactiveEquilibrium()
                                || thermo.hasElectrolyte();
        for (std::size_t k = 0; k < outputs.size(); ++k)
        {
            auto& s = streams[outputs[k]];
            if (s.speciation && s.speciation->origin.empty())
            {
                auto b = std::make_shared<ProcessStream::Speciation>(
                    *s.speciation);
                b->origin = "solved:" + uname;
                b->solvedT = s.T;          // the state it was solved AT
                b->solvedP = s.P;
                b->equilibriumValidHere = true;   // solved here, by definition
                s.speciation = std::move(b);
            }
            else if (!s.speciation && inletBlock && inletS
                     && overrideWorld && !worldResolves
                     && unit->materialMapping() == "proportionalExtensiveSplit"
                     && inletS->F > 0.0)
            {
                //  A PROPORTIONAL SPLIT DIVIDES THE INVENTORY, exactly.
                //  Every outlet is the inlet scaled by one common fraction
                //  (the unit DECLARES that -- materialMapping, never its
                //  class name), so each species amount is scaled by the
                //  same number.  This is algebra on extensive quantities,
                //  not a thermodynamic hypothesis: refusing it would force
                //  the author around a limitation the engine does not have,
                //  and letting the post-solve pass re-derive instead would
                //  replace known arithmetic with a model-dependent answer.
                //  The composition must be UNCHANGED -- a proportional
                //  split cannot move z; if it did, the fraction is not
                //  common to every species and this contract does not hold.
                bool proportional = true;
                for (std::size_t i = 0;
                     proportional && i < s.z.size() && i < inletS->z.size(); ++i)
                    proportional = std::abs(s.z[i] - inletS->z[i]) <= 1.0e-9;
                const scalar frac = s.F / inletS->F;
                if (proportional && frac >= 0.0 && frac <= 1.0 + 1.0e-9)
                {
                    auto b = std::make_shared<ProcessStream::Speciation>(
                        *inletBlock);
                    for (auto& fl : b->flows) fl.second *= frac;
                    b->origin = "transportedAndSplit:" + uname;
                    const scalar solvedT = b->solvedT > 0.0 ? b->solvedT
                                                            : inletS->T;
                    const scalar solvedP = b->solvedP > 0.0 ? b->solvedP
                                                            : inletS->P;
                    const bool moved =
                        std::abs(s.T - solvedT) > 1.0e-9 * std::max(solvedT, 1.0)
                     || (solvedP > 0.0 && std::abs(s.P - solvedP)
                         > 1.0e-9 * std::max(solvedP, 1.0));
                    b->solvedT = solvedT;
                    b->solvedP = solvedP;
                    b->equilibriumValidHere = !moved;
                    //  An INTENSIVE equilibrium reading survives a split
                    //  untouched -- halving a brine does not move its pH --
                    //  so pH is withheld only if the STATE moved, exactly
                    //  as for a straight transport.
                    if (moved) { b->pH = 0.0; b->pH_valid = false; }
                    s.speciation = std::move(b);
                    if (!quiet && verbosity >= 2)
                        std::cout << "  [basis] unit '" << uname << "': species"
                                     " inventory SPLIT to '" << outputs[k]
                                  << "' by the declared proportional fraction "
                                  << frac << " (algebraic; chemistry not"
                                     " re-run)\n";
                }
            }
            else if (!s.speciation && inletBlock && inletS
                     && overrideWorld && !worldResolves
                     && outputs.size() == 1)
            {
                //  Composition preserved?  The heater/pump class: one
                //  material in, one out, F and z untouched (T/P free).
                bool same = std::abs(s.F - inletS->F)
                          <= 1.0e-9 * std::max(inletS->F, 1.0e-30);
                for (std::size_t i = 0;
                     same && i < s.z.size() && i < inletS->z.size(); ++i)
                    same = std::abs(s.z[i] - inletS->z[i]) <= 1.0e-9;
                if (same)
                {
                    auto b = std::make_shared<ProcessStream::Speciation>(
                        *inletBlock);
                    b->origin = "transported:" + uname;

                    //  THE AMOUNTS TRAVEL; THE EQUILIBRIUM CLAIM MAY NOT.
                    //  The block stays a true material inventory -- the
                    //  transport conserved every species exactly -- but it
                    //  is only still an EQUILIBRIUM here if the state it
                    //  was solved at is the state it now sits in.  A pump
                    //  at constant T and P leaves it valid; a heater does
                    //  not, and no amount of provenance stamping makes a
                    //  313 K equilibrium into a 332 K one.
                    const scalar solvedT = b->solvedT > 0.0 ? b->solvedT
                                                            : inletS->T;
                    const scalar solvedP = b->solvedP > 0.0 ? b->solvedP
                                                            : inletS->P;
                    const bool tMoved = std::abs(s.T - solvedT)
                                        > 1.0e-9 * std::max(solvedT, 1.0);
                    const bool pMoved = solvedP > 0.0
                                     && std::abs(s.P - solvedP)
                                        > 1.0e-9 * std::max(solvedP, 1.0);
                    b->solvedT = solvedT;
                    b->solvedP = solvedP;
                    b->equilibriumValidHere = !(tMoved || pMoved);
                    if (!b->equilibriumValidHere)
                    {
                        //  Every equilibrium-DERIVED quantity stops being
                        //  reported for the new state.  pH is the one this
                        //  block carries; inheriting it would publish a
                        //  number nothing here computed.
                        b->pH       = 0.0;
                        b->pH_valid = false;
                    }
                    s.speciation = std::move(b);
                    if (!quiet && verbosity >= 2)
                    {
                        std::cout << "  [basis] unit '" << uname
                                  << "': species amounts TRANSPORTED across"
                                     " the model boundary (local world"
                                     " resolves no chemistry; chemistry not"
                                     " re-run)\n";
                        if (tMoved || pMoved)
                            std::cout << "  [basis] unit '" << uname
                                      << "': the carried block is NO LONGER"
                                         " an equilibrium here -- solved at "
                                      << solvedT << " K, the stream is now at "
                                      << s.T << " K.  Amounts stand as a"
                                         " material inventory; pH and every"
                                         " other equilibrium-derived value are"
                                         " WITHHELD (a unit able to"
                                         " re-equilibrate would have to"
                                         " restore them).\n";
                    }
                }
            }
        }
    }

    //  A NAME MUST MEAN WHAT IT SAYS.  Outlets are bound POSITIONALLY --
    //  produced[k] takes the name outputs[k] -- so when a unit emits two
    //  liquids the case decides which is which by the ORDER it wrote them.
    //  Nothing checked that.  The liquid-liquid flash returns alpha/beta in
    //  an order set by its seeding bias (`llAlphaRichComp`, an INITIAL-GUESS
    //  bias that defaults to the first component), so `outputs ( aqueous
    //  organic )` is correct today by an accident of component order: declare
    //  the organic first in thermoPhysPropDict and the water-rich phase
    //  silently leaves through the nozzle labelled `organic`.
    //
    //  The check compares the PAIR rather than testing either against a
    //  threshold: whichever is called `aqueous` must hold more of the solvent
    //  than the one called `organic`.  No invented constant, no opinion about
    //  how aqueous is aqueous enough -- just the ordering the two names
    //  assert.  It fires only when BOTH names appear, which is exactly the
    //  swap it exists to catch.
    {
        auto idxOf = [&](const char* nm) -> std::size_t
        {
            for (std::size_t k = 0; k < outputs.size(); ++k)
                if (outputs[k] == nm) return k;
            return outputs.size();
        };
        const std::size_t ia = idxOf("aqueous"), io = idxOf("organic");
        if (ia < outputs.size())
        {
            //  The solvent is the package's aqueous solvent -- its ONE home
            //  (ThermoPackage::aqueousSolventName: the DECLARED one, water by
            //  default), never a name recognised here (SystemClassifier
            //  doctrine: no `if (name == "water")` anywhere) -- the index a
            //  reactive package's config carries, from the same one reader.
            //  thermo.n() when the system carries none.
            const std::size_t wi = thermo.findAqueousSolvent();
            //  NO SOLVENT AT ALL and an outlet still called `aqueous`.
            //  vlle03_audit_artificial did exactly this -- three synthetic
            //  components compA/compB/compC and `outputs ( vapor aqueous
            //  organic )` -- and the check above SKIPPED, because there was
            //  no water to compare.  A name that asserts a property the
            //  system cannot have is worse than a generic one: it reads as
            //  information and carries none, and the guard that should catch
            //  a swap goes quiet exactly where the names mean least.
            if (wi >= thermo.n())
                throw std::runtime_error("Flowsheet: unit '" + uname
                    + "' names an outlet 'aqueous', but this system has no"
                      " solvent -- no declared aqueous solvent and no water"
                      " among the components.  The name asserts a phase the"
                      " system cannot have.  Use neutral names (liquidA /"
                      " liquidB) for liquids that are not aqueous and"
                      " organic.");
            {
                const auto xw = [&](std::size_t k)
                { return wi < streams[outputs[k]].z.size()
                       ? streams[outputs[k]].z[wi] : 0.0; };
                if (io < outputs.size() && xw(ia) < xw(io))
                    throw std::runtime_error("Flowsheet: unit '" + uname
                        + "' outlet named 'aqueous' carries LESS "
                        + thermo.comp(wi).name() + " (x = "
                        + std::to_string(xw(ia)) + ") than the one named"
                          " 'organic' (x = " + std::to_string(xw(io))
                        + ").  Outlets are bound in the order they are"
                          " declared, and a two-liquid unit returns its"
                          " phases in an order set by the solver's seeding --"
                          " so these two names are the wrong way round."
                          "  Swap them in `outputs ( ... )`.");
            }
        }
    }

    // Capture KPIs declared by this unit op (empty if it didn't override kpis()).
    requireAssumedDatumConserved(udict, outputs, streams, thermo, uname, utype);   unitKpis[uname] = unit->kpis();  unitKpiUnits[uname] = unit->kpiUnits();  unitHeadlines[uname] = unit->headline();   // C736 S1a
    recordClosureVariables(unitClosures, uname, *unit);   // C174

    // Convergence history (per-iteration residuals).  Empty for algebraic
    // units; pushed by iterative ones via UnitOperation::recordResidual.
    // For tear-stream Wegstein passes the unit op is invoked multiple
    // times: keep the latest history so the GUI sees the final pass.
    const auto& rh = unit->residuals();
    if (!rh.empty()) unitResiduals[uname] = rh;

    // Internal 1-D profile (PFR axial sweep, future column stage table).
    // Same overwrite-on-each-pass policy as residuals.
    if (auto p = unit->profile(); p.has_value())
        unitProfiles[uname] = *p;
    if (auto cp = unit->columnParts(); cp.has_value())
        unitParts[uname] = *cp;        // C589: same overwrite-per-pass rule

    // Demand-driven input writeback.  If the unit op reported
    // how much it consumed of each input (e.g. evaporator's heating-
    // chest demand), AND the corresponding stream was declared as
    // demand-driven (state saturatedVapour without an F), copy the
    // computed F back to the stream registry so the Streams panel
    // shows the actual demand instead of zero.
    auto consumed = unit->consumedInputs();
    if (!consumed.empty() && udict->found("inputs"))
    {
        auto inputNames = udict->lookupWordList("inputs");
        for (const auto& [idx, F_kmol_s] : consumed)
        {
            if (idx >= inputNames.size()) continue;
            auto& stream = streams.at(inputNames[idx]);
            if (stream.demandDriven) stream.F = F_kmol_s;
        }
    }
}

// ---------------------------------------------------------------------------
//  Pack / unpack the tear-stream vector for Wegstein
//  Per tear stream we expose:  [F,  z_0, z_1,..., z_{n-1},  T]
// ---------------------------------------------------------------------------
// ---- Author-declared stream bounds (Slice 2) -------------------------------
// A stream block may carry an optional `bounds {}` sub-dict with absolute
// per-variable cages, reusing the {min;max}+unit grammar of DesignSpec:
//     bounds { F { min 0 kmol/h; max 20 kmol/h; }  T { min 300 K; max 420 K; } }
// These are OPTIONAL aids: a TEAR iterate is clamped into the cage and the
// clamp is ANNOUNCED when it binds (no silent crutch -- a bound active at the
// solution means the spec, not the solver, is the constraint).  Slice 2 reads
// absolute F/T bounds on tear streams; relative/rating bounds + non-tear +
// per-component bounds are later slices.
// A bound is either ABSOLUTE (lo/hi are SI values, e.g. `max 20 kmol/h`) or
// RELATIVE (Slice 3): `reference <alias>; max 120 %;` -- lo/hi are FRACTIONS of
// a FROZEN reference value (the `%` unit makes 120 % parse to 1.2).  The
// reference must be a frozen quantity (feedTotal / feedMax / feedMin /
// feedMean / <feed>.T / <feed>.F), NEVER the moving iterate.  resolveRelative()
// turns a relative bound into concrete SI lo/hi once the feeds are frozen, so
// all downstream cage/check logic sees plain SI.
struct VarBound
{
    bool hasMin = false, hasMax = false;
    scalar lo = 0.0, hi = 0.0;          // SI (absolute, or resolved relative)
    bool relative = false;
    // How the relative bound combines with the frozen reference:
    //   additive=false  MULTIPLICATIVE -- loRel/hiRel are dimensionless
    //                   FRACTIONS (flow, a ratio scale): lo = loRel * ref.
    //   additive=true   ADDITIVE       -- loRel/hiRel are signed SI OFFSETS
    //                   (temperature, an interval scale): lo = ref + loRel.
    // The student chose this (small round): flow SCALES (x), temperature
    // SHIFTS (+/- K).  The kind is fixed by the bounded variable + the value's
    // dimensions (a dimensionless value on a T bound is a parse error).
    bool additive = false;
    scalar loRel = 0.0, hiRel = 0.0;    // fraction (additive=false) or SI offset (true)
    std::string reference;
};
struct StreamBounds { VarBound F, T; bool any = false; };

static VarBound parseVarBound(const DictPtr& bd, const char* key)
{
    VarBound vb;
    if (!bd->found(key)) return vb;
    auto sub = bd->subDict(key);
    if (sub->found("reference"))
    {
        vb.relative  = true;
        vb.reference = sub->lookupWord("reference");
        if (vb.reference == "iterateMean" || vb.reference == "iterate"
            || vb.reference == "current")
            throw std::runtime_error("Flowsheet: bounds `reference " + vb.reference +
                "` is forbidden -- a relative bound must use a FROZEN reference"
                " (feedTotal / feedMax / feedMin / feedMean / <feed>.F / <feed>.T),"
                " never the moving iterate (it would oscillate and hurt convergence).");
        // The combination kind is fixed by the bounded variable (student round):
        //  - FLOW is a ratio scale -> MULTIPLICATIVE: min/max are dimensionless
        //    FRACTIONS (`min 0.1; max 8;` = 0.1x..8x).  No `%` token (common in
        //    dict comments); 5 % is simply 0.05.
        //  - TEMPERATURE is an interval scale -> ADDITIVE: min/max are signed K
        //    OFFSETS (`min -10 K; max +15 K;` = [ref-10, ref+15]).  A fraction of
        //    T is meaningless, so a dimensionless value is REJECTED here by the
        //    dimension check (lookupScalar with Dims::temperature throws).
        if (std::string(key) == "F")
        {
            vb.additive = false;
            if (sub->found("min")) { vb.hasMin = true; vb.loRel = sub->lookupScalar("min"); }
            if (sub->found("max")) { vb.hasMax = true; vb.hiRel = sub->lookupScalar("max"); }
        }
        else if (std::string(key) == "T")
        {
            vb.additive = true;
            // The offset MUST carry an explicit temperature unit (K).  A bare
            // number would be silently taken as canonical SI (the dict's "raw
            // SI" convention), so a student who wrote `min 0.9` meaning a
            // fraction would get a 0.9 K offset -- exactly the silent surprise
            // the students' rejection guards against.  dimensionsOf() throws if
            // no unit was declared; we turn that into a clear message.
            auto kOffset = [&](const char* mk) -> scalar {
                Dimensions d;
                try { d = sub->dimensionsOf(mk); }
                catch (const std::exception&)
                {
                    throw std::runtime_error(std::string("Flowsheet: relative T bound '")
                        + mk + "' must be a signed K OFFSET with an explicit unit"
                        " (e.g. " + mk + " -10 K), not a bare number -- a fraction of"
                        " temperature is meaningless (T is an interval scale).");
                }
                if (d != Dims::temperature)
                    throw std::runtime_error(std::string("Flowsheet: relative T bound '")
                        + mk + "' must be a temperature offset in K, e.g. " + mk + " -10 K.");
                return sub->lookupScalar(mk);   // SI: K offset
            };
            if (sub->found("min")) { vb.hasMin = true; vb.loRel = kOffset("min"); }
            if (sub->found("max")) { vb.hasMax = true; vb.hiRel = kOffset("max"); }
        }
        else
            throw std::runtime_error(std::string("Flowsheet: a relative bound is not"
                " supported for '") + key + "' (only F as a fraction, T as a K offset)."
                "  Use an absolute bound, e.g. " + key + " { min ..; max ..; }.");
    }
    else
    {
        if (sub->found("min")) { vb.hasMin = true; vb.lo = sub->lookupScalar("min"); }
        if (sub->found("max")) { vb.hasMax = true; vb.hi = sub->lookupScalar("max"); }
    }
    return vb;
}

//  PARKED, deliberately: the enforcement below (resolve/apply/checkAt
//  Solution) is wired and reachable, but nothing FILLS the bounds map --
//  the reader rode the retired `streams {}` block and the cage returns, if
//  ever, through the 0/ grammar.  Kept beside the machinery it feeds so the
//  two cannot drift apart while they wait.
[[maybe_unused]] static StreamBounds parseStreamBounds(const DictPtr& streamDict)
{
    StreamBounds b;
    if (streamDict && streamDict->found("bounds"))
    {
        auto bd = streamDict->subDict("bounds");
        b.F = parseVarBound(bd, "F");
        b.T = parseVarBound(bd, "T");
        b.any = b.F.hasMin || b.F.hasMax || b.T.hasMin || b.T.hasMax;
    }
    return b;
}

// Resolve a relative bound's FROZEN reference to an SI value.  `field` is 'F'
// or 'T' so the feed aggregate is taken of the right quantity (feedMax of T =
// the hottest feed).  Feeds = the non-tear streams carrying flow.
static scalar resolveReferenceValue(const std::string& ref, char field,
    const std::map<std::string,ProcessStream>& streams,
    const std::set<std::string>& tearSet)
{
    if (ref == "feedTotal")
    {
        if (field != 'F')
            throw std::runtime_error("Flowsheet: bounds reference `feedTotal` is a"
                " flow sum -- use feedMax / feedMin / feedMean for a T bound.");
        scalar sum = 0.0;
        for (const auto& [nm, s] : streams) if (!tearSet.count(nm)) sum += s.F;
        return sum;
    }
    if (ref == "feedMax" || ref == "feedMin" || ref == "feedMean")
    {
        scalar acc = (ref == "feedMax") ? -1e300 : (ref == "feedMin") ? 1e300 : 0.0;
        std::size_t n = 0;
        for (const auto& [nm, s] : streams)
        {
            if (tearSet.count(nm) || s.F <= 0.0) continue;        // real feeds only
            const scalar v = (field == 'T') ? s.T : s.F;
            ++n;
            if      (ref == "feedMax") acc = std::max(acc, v);
            else if (ref == "feedMin") acc = std::min(acc, v);
            else                       acc += v;
        }
        if (n == 0)
            throw std::runtime_error("Flowsheet: bounds reference `" + ref +
                "` has no feeds to aggregate.");
        return (ref == "feedMean") ? acc / static_cast<scalar>(n) : acc;
    }
    const auto dot = ref.find('.');                              // <feed>.F / <feed>.T
    if (dot != std::string::npos)
    {
        const std::string fn = ref.substr(0, dot), fld = ref.substr(dot + 1);
        auto it = streams.find(fn);
        if (it == streams.end())
            throw std::runtime_error("Flowsheet: bounds reference `" + ref +
                "` names an unknown stream '" + fn + "'.");
        if (fld == "F") return it->second.F;
        if (fld == "T") return it->second.T;
        throw std::runtime_error("Flowsheet: bounds reference `" + ref +
            "` field must be .F or .T.");
    }
    throw std::runtime_error("Flowsheet: bounds reference `" + ref + "` unknown -- use"
        " feedTotal / feedMax / feedMin / feedMean / <feed>.F / <feed>.T.");
}

// Turn a stream's RELATIVE bounds into concrete SI lo/hi against the frozen
// feeds.  Called once per solve (and once per sweep point, since SweepDriver
// re-parses + re-solves -- so a relative band auto-scales across the sweep).
static void resolveStreamBounds(StreamBounds& b,
    const std::map<std::string,ProcessStream>& streams,
    const std::set<std::string>& tearSet)
{
    auto res = [&](VarBound& vb, char field) {
        if (!vb.relative) return;
        const scalar r = resolveReferenceValue(vb.reference, field, streams, tearSet);
        // ADDITIVE (T, interval scale): ref + offset.  MULTIPLICATIVE (F, ratio
        // scale): fraction * ref.
        if (vb.additive)
        {
            if (vb.hasMin) vb.lo = r + vb.loRel;
            if (vb.hasMax) vb.hi = r + vb.hiRel;
        }
        else
        {
            if (vb.hasMin) vb.lo = vb.loRel * r;
            if (vb.hasMax) vb.hi = vb.hiRel * r;
        }
        if (vb.hasMin && vb.hasMax && vb.lo > vb.hi)
            throw std::runtime_error("Flowsheet: relative bound min > max after"
                " resolving against its reference.");
    };
    res(b.F, 'F');
    res(b.T, 'T');
}

// Clamp a tear stream into its author cage (total F + T), announcing each
// bind.  Composition z is untouched -- clamping the total flow scales every
// component flow together, preserving the mixture.  F is shown in kmol/h (the
// basis authors write); T in K.
static void applyStreamBounds(ProcessStream& s, const StreamBounds& b,
                              const std::string& name, bool announce)
{
    auto clamp1 = [&](scalar& v, const VarBound& vb, const char* var,
                      scalar disp, const char* unit) {
        if (vb.hasMax && v > vb.hi)
        {
            if (announce)
                std::cout << "  [bound] tear '" << name << "': " << var
                          << " caged to your max " << std::fixed << std::setprecision(3)
                          << vb.hi * disp << " " << unit
                          << " during the recycle solve (author bound)\n";
            v = vb.hi;
        }
        else if (vb.hasMin && v < vb.lo)
        {
            if (announce)
                std::cout << "  [bound] tear '" << name << "': " << var
                          << " caged to your min " << std::fixed << std::setprecision(3)
                          << vb.lo * disp << " " << unit
                          << " during the recycle solve (author bound)\n";
            v = vb.lo;
        }
    };
    clamp1(s.F, b.F, "F", 3600.0, "kmol/h");
    clamp1(s.T, b.T, "T", 1.0, "K");
}

// Post-convergence sanity check: does the PHYSICAL converged stream value
// violate an author bound?  The cage shapes the SEARCH, but the recycle stream
// is an OUTPUT (the splitter computes it), so the converged value is physical
// and may lie outside the cage -- which is the meaningful signal: the cage
// excludes the physical solution, so the spec (not the solver) is the limit.
// Loud WARN, never silent, never faked.
// Format a scalar to 3 decimals without <sstream> (clang/WASM dislikes
// std::ostringstream in this TU); used to build advisory-message strings.
static std::string num3(scalar v)
{
    char buf[32];
    std::snprintf(buf, sizeof(buf), "%.3f", static_cast<double>(v));
    return std::string(buf);
}

static void checkBoundsAtSolution(const ProcessStream& s, const StreamBounds& b,
                                  const std::string& name)
{
    auto chk = [&](scalar v, const VarBound& vb, const char* var,
                   scalar disp, const char* unit) {
        if (vb.hasMax && v > vb.hi * (1.0 + 1e-6))
        {
            const std::string msg = std::string("converged ") + var + " = "
                + num3(v * disp) + " " + unit + " EXCEEDS your max "
                + num3(vb.hi * disp) + " " + unit
                + " -- the bound excludes the physical solution; widen it or revisit the spec";
            std::cout << "  [bound] WARNING: tear '" << name << "': " << msg << "\n";
            AdvisoryLog::instance().add("bound", "warning", "tear '" + name + "'", msg);
        }
        if (vb.hasMin && v < vb.lo * (1.0 - 1e-6))
        {
            const std::string msg = std::string("converged ") + var + " = "
                + num3(v * disp) + " " + unit + " is BELOW your min "
                + num3(vb.lo * disp) + " " + unit
                + " -- the bound excludes the physical solution";
            std::cout << "  [bound] WARNING: tear '" << name << "': " << msg << "\n";
            AdvisoryLog::instance().add("bound", "warning", "tear '" + name + "'", msg);
        }
    };
    chk(s.F, b.F, "F", 3600.0, "kmol/h");
    chk(s.T, b.T, "T", 1.0, "K");
}

sVector packTears(const std::vector<std::string>& tears,
                  const std::map<std::string,ProcessStream>& streams)
{
    sVector v;
    for (const auto& name : tears)
    {
        const auto& s = streams.at(name);
        v.push_back(s.F);
        for (auto z : s.z) v.push_back(z);
        v.push_back(s.T);
        //  PRESSURE IS A TEAR VARIABLE (DEV.md 4c C186 (5)).  Carried in
        //  BAR in this vector: the Wegstein test is the absolute L2 norm of
        //  the whole vector (kmol/s, K), and a pressure in pascals would
        //  make 1e-5 mean 10 micropascals while F and T are held to 1e-5 of
        //  their own units.
        v.push_back(s.P / 1.0e5);
    }
    //  THE SOLIDS OF A TEAR ON THE CASE'S SIZE GRID (C361 slice 3).  F and z
    //  are the FLUID's, so a solids recycle (a closed grinding circuit) was
    //  judged converged on its temperature alone.  When a tear carries a
    //  distribution on the grid, its class molar flows (total solid kmol/s
    //  x mass fraction) are appended AFTER every tear's [F, z, T, P] block --
    //  so the per-tear stride the pressure check reads is unchanged -- and a
    //  case without a grid packs exactly what it packed before.
    for (const auto& name : tears)
    {
        const auto& s = streams.at(name);
        if (!s.psd.onGrid()) continue;
        scalar sTot = 0.0;
        for (auto x : s.s) sTot += x;
        for (auto w : s.psd.massFrac) v.push_back(sTot * w);
    }
    return v;
}

// Unpack a Wegstein tear vector [F, z_0..z_{nC-1}, T, P] per tear back onto the
// streams.  Negative total flows / fractions are floored to zero (a PHYSICAL
// bound, F >= 0, z_i >= 0).  Per the "no silent crutch" credo this clip is
// announced -- but only when `announce` is set (the loop passes it on the
// ACCEPTED extrapolated step, never silently): a tear whose accelerated step
// overshoots negative tells the student the recycle is struggling, and a
// negative at the converged step signals an ill-posed spec.
void unpackTears(const std::vector<std::string>& tears,
                 std::map<std::string,ProcessStream>& streams,
                 const sVector& v,
                 std::size_t nComp,
                 bool announce = false,
                 const std::map<std::string,StreamBounds>* bounds = nullptr)
{
    std::size_t off = 0;
    for (const auto& name : tears)
    {
        auto& s = streams.at(name);
        if (announce && v[off] < 0.0)
            std::cout << "  [bound] tear '" << name << "': total flow "
                      << std::scientific << std::setprecision(2) << v[off]
                      << " floored to 0 (physical: F >= 0)\n";
        s.F = std::max(v[off], 0.0);                 ++off;
        scalar zsum = 0.0;
        for (std::size_t i = 0; i < nComp; ++i)
        {
            if (announce && v[off] < 0.0)
                std::cout << "  [bound] tear '" << name << "': component " << i
                          << " fraction " << std::scientific << std::setprecision(2)
                          << v[off] << " floored to 0 (physical: z_i >= 0)\n";
            s.z[i] = std::max(v[off], 0.0);
            zsum  += s.z[i];
            ++off;
        }
        if (zsum > 0.0) for (auto& z : s.z) z /= zsum;
        if (announce && v[off] <= 0.0)
            std::cout << "  [bound] tear '" << name << "': temperature "
                      << std::fixed << std::setprecision(2) << v[off]
                      << " K is non-physical (T > 0) -- check the spec\n";
        s.T = v[off];                                 ++off;
        s.P = v[off] * 1.0e5;                         ++off;
        // Author absolute bounds (after the physical floors).
        if (bounds)
        {
            auto it = bounds->find(name);
            if (it != bounds->end() && it->second.any)
                applyStreamBounds(s, it->second, name, announce);
        }
    }
    //  The grid solids block packTears appends (C361 slice 3): the class
    //  flows set the distribution, and their sum rescales every solid
    //  component in proportion (one population).
    for (const auto& name : tears)
    {
        auto& s = streams.at(name);
        if (!s.psd.onGrid()) continue;
        const std::size_t nc = s.psd.massFrac.size();
        if (off + nc > v.size()) break;
        scalar tot = 0.0, sOld = 0.0;
        std::vector<scalar> c(nc, 0.0);
        for (std::size_t k = 0; k < nc; ++k) { c[k] = std::max(v[off + k], 0.0); tot += c[k]; }
        off += nc;
        for (auto x : s.s) sOld += x;
        if (tot > 0.0 && sOld > 0.0)
        {
            for (auto& x : s.s) x *= tot / sOld;
            for (std::size_t k = 0; k < nc; ++k) s.psd.massFrac[k] = c[k] / tot;
        }
    }
}

scalar normL2(const sVector& a, const sVector& b)
{
    scalar s = 0.0;
    for (std::size_t i = 0; i < a.size(); ++i)
    {
        scalar d = a[i] - b[i];
        s += d * d;
    }
    return std::sqrt(s);
}

// ---------------------------------------------------------------------------
//   Physical, feed-normalised tear residuals (mass + energy)
// ---------------------------------------------------------------------------
//   The scaled L2 tear residual |r|2 (relative to per-tear flow/T scales) is the
//   number the Newton/Wegstein solvers converge on, but it mixes flows and
//   temperatures into one dimensionless figure.  For the convergence PLOT we
//   want two PHYSICAL curves a student recognises: the recycle MASS imbalance
//   and the recycle ENERGY imbalance, each normalised by a plant-inlet scale so
//   it is dimensionless and O(1) at the start, marching to ~0 at convergence.
//
//   For a torn stream the SM sweep computes G(x) from the assumed x.  The tear
//   mismatch on that stream is (computed - assumed).  Summed over tears and
//   normalised:
//     massResidual   = Sigma_tears |Fmass_computed - Fmass_assumed| / Mfeed
//     energyResidual = Sigma_tears |Hdot_computed   - Hdot_assumed| / Efeed
//   where Hdot = F * H_blendPerNaturalPhase(T,P,vf,z) is the stream enthalpy FLOW
//   (kmol/s * J/mol).  The per-stream `.H` field is NOT maintained during the
//   recycle sweeps (Flowsheet fills it only AFTER convergence), so the enthalpy
//   is recomputed HERE from (T,P,vf,z) via the SAME per-natural-phase formation-
//   reference call on both sides -- the absolute datum cancels in the difference
//   anyway, but using one consistent evaluator keeps the residual honest.
//
//   The normalisers (a STABLE, non-zero scale -- see computeFeedScales) are the
//   total plant-inlet mass flow and a representative inlet energy scale; the
//   ratios are therefore the imbalance as a FRACTION of what enters the plant.
struct TearImbalance
{
    scalar mass   = 0.0;   // normalised mass imbalance   [-]
    scalar energy = 0.0;   // normalised energy imbalance [-]
};

// The plant-inlet normalisers.  Feeds are the Dirichlet streams: consumed by a
// unit but produced by none (and carrying flow).  massScale = sum of feed mass
// flows.  energyScale is built to be STABLE and NON-ZERO regardless of the
// enthalpy reference: it is the larger of (a) the absolute feed enthalpy flow
// sum and (b) a temperature-driven floor  Mfeed_molar * R * Tmean  (an
// ideal-gas-ish energy scale ~ n*R*T).  Choosing the max guards the degenerate
// case where the feed enthalpies happen to sum to ~0 by the reference choice
// (e.g. all feeds at the datum T) -- there the R*T floor keeps the denominator
// physically meaningful instead of exploding the ratio.
struct FeedScales { scalar mass = 1.0; scalar energy = 1.0; };

FeedScales computeFeedScales(const std::map<std::string, ProcessStream>& streams,
                             const std::vector<FlatUnit>&                units,
                             const std::set<std::string>&                tearSet,
                             const ThermoPackage&                        thermo)
{
    // Produced set: any stream that is an OUTLET of some unit.
    std::set<std::string> produced;
    for (const auto& u : units)
        for (const auto& o : u.outs) produced.insert(o);

    scalar mFeed = 0.0;       // total feed mass flow            [kg/s]
    scalar eFeedAbs = 0.0;    // |sum of feed enthalpy flows|    [W-basis]
    scalar molarFeed = 0.0;   // total feed molar flow           [kmol/s]
    scalar tAcc = 0.0; std::size_t nT = 0;

    for (const auto& [name, s] : streams)
    {
        if (tearSet.count(name)) continue;          // a tear is not a feed
        if (produced.count(name)) continue;          // produced => interior/product
        if (s.F <= 0.0) continue;                    // empty placeholder
        mFeed     += F_mass(s, thermo);
        // Feed enthalpy flow from (T,P,vf,z) -- the stream `.H` is not yet
        // populated when this runs (pre-recycle), so recompute it here.  Use the
        // per-natural-phase blend (handles solutes; see computeTearImbalance).
        scalar h = 0.0;
        try { h = thermo.H_blendPerNaturalPhase(s.T, s.P, s.vf, s.z); }   // AUTHORIZED-BLEND: tear-residual feed scale
        catch (const std::exception&) { rethrowHardRefusal(); h = 0.0; }
        eFeedAbs  += s.F * h;                          // kmol/s * J/mol
        molarFeed += s.F;
        tAcc += s.T; ++nT;
    }

    FeedScales fs;
    fs.mass = std::max(mFeed, 1.0e-12);              // never divide by zero
    const scalar Tmean = (nT > 0) ? tAcc / static_cast<scalar>(nT) : 298.15;
    // n*R*T floor: R = 8.314 J/(mol K); molarFeed in kmol/s -> *1 keeps the
    // SAME kmol/s * J/mol basis as F*H above (units consistent within the ratio).
    const scalar rtFloor = std::max(molarFeed, 1.0e-12) * 8.314 * Tmean;
    fs.energy = std::max(std::abs(eFeedAbs), rtFloor);
    fs.energy = std::max(fs.energy, 1.0e-12);
    return fs;
}

// Compare the COMPUTED tear streams (post-sweep, in `computed`) against the
// ASSUMED ones (the pre-sweep snapshot in `assumed`) and return the physical,
// feed-normalised mass & energy imbalance.  Both maps must hold every tear.
TearImbalance computeTearImbalance(
    const std::map<std::string, ProcessStream>& assumed,
    const std::map<std::string, ProcessStream>& computed,
    const std::vector<std::string>&             tears,
    const ThermoPackage&                        thermo,
    const FeedScales&                           fs)
{
    // Enthalpy FLOW [kmol/s * J/mol] from (T,P,vf,z) at the formation datum.
    // Recomputed here because the stream `.H` is unpopulated mid-recycle.  Use
    // the per-natural-phase H_stream (the SAME call Flowsheet uses to fill the
    // converged stream H), NOT the strict ideal-gas H_stream_formation: the
    // latter THROWS for a solute like sucrose that carries no idealGasHeatCapacity
    // block (it has no gas phase).  The blend lets each species contribute from
    // its own tabulated phase, so a sucrose-bearing recycle yields a real number.
    // A thermo failure (rare, ill-posed probe) contributes 0 to that tear's
    // energy term rather than aborting the residual.
    auto hDot = [&](const ProcessStream& s) -> scalar {
        try { return s.F * thermo.H_blendPerNaturalPhase(s.T, s.P, s.vf, s.z); }   // AUTHORIZED-BLEND: tear-residual energy norm
        catch (const std::exception&) { rethrowHardRefusal(); return 0.0; }
    };
    scalar dMass = 0.0, dEnergy = 0.0;
    for (const auto& t : tears)
    {
        auto ia = assumed.find(t), ic = computed.find(t);
        if (ia == assumed.end() || ic == computed.end()) continue;
        const ProcessStream& a = ia->second;
        const ProcessStream& c = ic->second;
        dMass   += std::abs(F_mass(c, thermo) - F_mass(a, thermo));
        dEnergy += std::abs(hDot(c) - hDot(a));
    }
    TearImbalance r;
    r.mass   = dMass   / fs.mass;
    r.energy = dEnergy / fs.energy;
    return r;
}

} // anonymous namespace

// ===========================================================================
//   Per-unit thermo override
// ===========================================================================
//   A unit may carry a `thermo {... }` block selecting different models
//   (e.g. a high-P compressor wants SRK; a non-ideal-liquid column wants
//   NRTL).  We rebuild a ThermoPackage = the global COMPONENTS + the unit's
//   override MODELS, build it once, and cache it.  Units without an override
//   (the overwhelming majority) keep using the global thermo unchanged.
//  A per-unit thermo{} world builds its OWN ThermoPackage, so it also needs
//  the case's declared convergence contract -- otherwise a case that declares
//  `reactiveEquilibrium { ... }` in system/solverDict would have it honoured
//  by the global package and silently ignored by the unit that overrides the
//  world, which is the same defect as ignoring the declaration outright.
//  One reader, one home: solver/Convergence.H.
void Flowsheet::applyReactiveConvergence(ThermoPackage& pkg) const
{
    bool defaulted = true;
    const auto conv = solver::readConvergenceControls(solverDict_,
        "reactiveEquilibrium", solver::ConvergenceControls{}, defaulted);
    pkg.setReactiveConvergence(conv, defaulted);
}

const ThermoPackage& Flowsheet::thermoFor(const std::string&   uname,
                                          const DictPtr&       udict,
                                          const ThermoPackage& global)
{
    // A `thermo {}` that carries only per-node AUXILIARIES (binaryPairsBase /
    // activeComponents -- synthesized by the constant/parameters walk-up at
    // wiring time) selects NO world: it must not eclipse the unit's property
    // context (F2).  Only a thermo{} naming a MODEL is a world override.
    const bool hasThermoBlock = udict->found("thermo");
    auto declaresWorld = [](const DictPtr& th)
    {
        // A thermo{} carrying any system block IS a world/config override;
        // the non-grammar keys stay listed only to reach the
        // mergeThermoOverride refusal (loud), never to be silently treated
        // as auxiliaries.
        return th->found("equilibrium") || th->found("caloric")
            || th->found("volumetric") || th->found("transport")
            || th->found("pureFluids")
            || th->found("activityModel") || th->found("phases")
            || th->found("equationOfState") || th->found("propertyMethods")
            || th->found("chemistry");
    };
    const bool hasThermo  = hasThermoBlock
                            && declaresWorld(udict->subDict("thermo"));
    const bool hasContext = udict->found("propertyContextBase");
    if (!hasThermo && !hasContext)
        return global;
    if (!db_)
    {
        //  NO PROPERTY DATABASE WAS HANDED TO THIS FLOWSHEET, so the world the
        //  unit declares cannot be built: it runs on the system's package, and
        //  the run says so (once per unit) instead of letting the declaration
        //  read as honoured.
        if (announceOnce("thermoFor:noDatabase:" + uname))
            std::cerr << "[thermo] unit '" << uname << "' declares its own property world (a variant or"
                         " a sector dictionary), and this flowsheet holds no property database to build"
                         " it from: the unit runs on the SYSTEM's package.\n";
        return global;
    }

    auto it = unitThermo_.find(uname);
    if (it != unitThermo_.end()) return *it->second;

    // Per-unit override: the thermo{} FRAGMENT (typed system grammar)
    // merges onto the node's EFFECTIVE authored system -- the root's, or
    // the node's resolved property context when it has one -- then builds
    // via the ONE dispatch.  COMPONENTS STAY GLOBAL; the per-node
    // auxiliaries ride alongside.
    if (hasThermo)
    {
        DictPtr effBase;
        if (hasContext)
        {
            std::set<std::string> vis;
            effBase = resolvePropertyContext(
                udict->lookupWord("propertyContextBase"), vis);
        }
        else
            effBase = authoredV2_;
        if (effBase && isV2System(effBase))
        {
            auto mergedV2 = mergeThermoOverride(effBase,
                udict->subDict("thermo"), "unit '" + uname + "'");
            std::vector<std::string> gnames;
            gnames.reserve(global.n());
            for (std::size_t i = 0; i < global.n(); ++i)
                gnames.push_back(global.comp(i).name());
            mergedV2->insert("components", EntryValue(gnames));
            const std::string base = hasContext
                ? udict->lookupWord("propertyContextBase")
                : std::string("constant");
            if (const auto nodeDir = flowsheetVariants::nodeDirOf(base))
                mergedV2->insert("binaryPairsBase", *nodeDir);
            ChemistrySystem nodeChem = resolveChemistryContext(base);
            auto tpn = std::make_unique<ThermoPackage>(
                ThermoPackageBuilder::build(mergedV2, *db_,
                    nodeChem.present ? &nodeChem : nullptr));
            applyReactiveConvergence(*tpn);
            printFragmentView(uname, udict->subDict("thermo"), mergedV2, *tpn, base);
            const ThermoPackage& refn = *tpn;
            unitThermo_[uname] = std::move(tpn);
            return refn;
        }
    }

    // Per-node CONTEXT (no fragment): the resolved authored chain builds
    // via the ONE dispatch -- COMPONENTS STAY GLOBAL; the per-node
    // auxiliaries (binaryPairsBase, the node's chemistryDict) ride alongside.
    if (hasContext)
    {
        std::set<std::string> vis;
        DictPtr ctx = resolvePropertyContext(
            udict->lookupWord("propertyContextBase"), vis);
        if (ctx && isV2System(ctx))
        {
            auto pkg = ctx->deepCopy();
            std::vector<std::string> gnames;
            gnames.reserve(global.n());
            for (std::size_t i = 0; i < global.n(); ++i)
                gnames.push_back(global.comp(i).name());
            pkg->insert("components", EntryValue(gnames));
            const std::string pcb = udict->lookupWord("propertyContextBase");
            if (const auto nodeDir = flowsheetVariants::nodeDirOf(pcb))
                pkg->insert("binaryPairsBase", *nodeDir);
            ChemistrySystem nodeChem = resolveChemistryContext(pcb);
            auto tpn = std::make_unique<ThermoPackage>(
                ThermoPackageBuilder::build(pkg, *db_,
                    nodeChem.present ? &nodeChem : nullptr));
            applyReactiveConvergence(*tpn);
            printContextView(pcb, ctx, *tpn);   // once per sector dictionary (C398)
            const ThermoPackage& refn = *tpn;
            unitThermo_[uname] = std::move(tpn);
            if (thermoAnnounce())
                std::cout << "  [context] " << uname
                          << ": property context built NATIVELY from the"
                             " authored v2 chain (components stay global)\n";
            return refn;
        }
    }

    throw std::runtime_error("Flowsheet::thermoFor: unit '" + uname
        + "' declares a thermo{}/context override, but no authored"
          " thermophysicalPropertySystem is available as its base -- an"
          " override is a fragment of the case's system and needs one.");
}

// ===========================================================================
//   Flowsheet::solve
// ===========================================================================

int Flowsheet::solve(const DictPtr& dict,
                     const ThermoPackage& thermo,
                     int verbosity)
{
    // Reset per-run state (stream registry + per-unit KPI table + per-
    // unit residual history + per-unit 1-D profiles).
    streams_.clear();
    topology_.clear();  unitDicts_.clear();
    unitKpis_.clear();  unitKpiUnits_.clear();  unitHeadlines_.clear();
    unitResiduals_.clear();
    globalMassResiduals_.clear();
    globalEnergyResiduals_.clear();
    unitProfiles_.clear();  unitParts_.clear();  unitClosures_.clear();  unitJacobianAudits_.clear();

    //  ---- A solverDict key nobody reads is refused (DEV.md 4c C246 (3)) ----
    //  The steady binary reads exactly these top-level entries of
    //  system/solverDict: the tear list, the recycle numerics, two
    //  convergence blocks, and one block per unit TYPE (merged into that
    //  unit's dict by buildAugmentedDict).  Anything else is an instruction
    //  the author believes is in force and nothing reads -- the C235 class
    //  "a declared field the hot path did not honour".
    if (solverDict_)
    {
        static const std::set<std::string> recycleKeys = {
            "tearStreams", "recycleSolver", "recycleTol", "optimisationRecycleTol", "recycleMaxIter",
            "recycleWegsteinQmin", "recycleWegsteinQmax",
            "recycleDELambdaMax", "recycleDEMinCosine", "recycleDELambdaTol",
            "recycleDEDamping", "recycleRelaxation", "recycleMaxStep", "recycleJacobian",
            "reactiveEquilibrium", "modelBoundaryClosure"};
        const auto types = UnitOperation::availableTypes();
        for (const auto& k : solverDict_->keys())
        {
            if (recycleKeys.count(k)) continue;
            if (std::find(types.begin(), types.end(), k) != types.end()) continue;
            std::string acc;
            for (const auto& a : recycleKeys) acc += (acc.empty() ? "" : ", ") + a;
            throw std::runtime_error("system/solverDict: '" + k + "' is not a"
                " key choupoSolve reads.  Accepted at the top level: " + acc
                + ", or the name of a unit type (a block of that type's"
                  " numerics, e.g. `distillationColumn { ... }`).  A declared"
                  " key nothing reads is refused rather than ignored.");
        }
    }

    // ---- Seed the stream registry --------------------------------------
    //  Inlet stream state comes from the case's 0/ directory (one file per
    //  stream); a node cabled by a parent inherits its inlets from the
    //  parent's persisted state instead.
    std::map<std::string,StreamBounds> streamBounds;   // optional author cages

    // ---- Stream state ---------------------------------------------------
    //  The COMPLETE initial state lives in `0/` -- one file per stream in
    //  canonical componentFlows grammar
    //  (docs/architecture/stream-state-architecture.md).  This is the disk
    //  truth a topological drill-in materialises a member 0/ from.
    // Topology-first reader (forum #83): read the raw 0/ tree ONCE, keyed by
    // its dotted RELATIVE PATH (the file's identity) -- no basename step, no
    // seeding yet.  The actual seeding happens AFTER flattening, when the
    // canonical manifest (streamId -> path) exists: each graph stream is read
    // from its EXACT manifest path, and the manifest is compared against the
    // file set BEFORE the solve (missing/orphan is fatal pre-solve, so an
    // invalid 0/ can never contaminate the seeds it is rejected for).
    bool seededFrom0 = false;
    std::map<std::string, ProcessStream> rawState;   // dotted path -> state
    if (std::filesystem::exists("0") && std::filesystem::is_directory("0"))
    {
        rawState    = StreamStateIO::readStateDir("0", thermo);
        seededFrom0 = !rawState.empty();
    }

    // A flowsheetDict declares TOPOLOGY only -- one carrying stream STATE
    // refuses loudly, never a silent fallback, never a second source of
    // truth beside 0/.
    if (dict->found("streams"))
        throw std::runtime_error(std::string("Flowsheet: this flowsheetDict "
            "carries a `streams {}` block -- the legacy steady stream-state "
            "reader does not exist.  Stream state lives in per-stream 0/ files ")
            + (seededFrom0
                ? "(this case HAS a 0/ tree; the block would silently shadow "
                  "it -- delete the block)."
                : "(author the domain inlets as 0/ files and run "
                  "bin/choupo-init0 to materialise the rest; then delete the "
                  "block).  See docs/architecture/stream-state-architecture.md."));
    // (Stream bounds{} rode only the retired reader; the cage returns, if
    //  ever, through the 0/ grammar -- streamBounds stays empty until then.)

    // (The phase-resolution Tc screen runs AFTER the manifest-based seeding
    //  below -- the streams to screen do not exist in the registry yet.)

    // ---- Read execution sequence & tear-stream declaration -------------
    //  A flowsheetDict is a flowsheet node: a LEAF if it carries
    //  `type` directly (one unit op --- "a unit op is a flowsheet of one"),
    //  a COMPOSITE if it carries a `units (...)` list.  For a leaf we
    //  synthesise the one-unit list here, so the rest of solve() is
    //  unchanged; single- vs multi-input is decided by the boundary size
    //  (1 inlet -> the `in` feed/composition path; >1 -> `inputs`/
    //  inputStreams), matching what buildAugmentedDict expects.
    std::vector<std::pair<std::string,std::string>> outletAliases;  // member output -> parent boundary outlet
    std::vector<DictPtr> units;
    // Tears collected from composite-level `tearStreams` declarations.
    // Empty for flat / leaf cases; populated by flattenNode for composites.
    std::vector<CompositeTear> compositeTears;
    // FLAT case: `units ( { ... } { ... } )` -- INLINE unit blocks (a dict list).
    // If `units` is instead a WORD list (bare folder names -- dignified units),
    // it falls through to the composite path below, exactly like `sectors`.
    // Mixed root REFUSES (forum #91): `units` + `sectors` on the same root
    // used to let the inline-units branch short-circuit the composite path
    // and silently DROP the sectors (found live: a case ran green with a
    // whole sector discarded).  Joining the two lists is not a fix -- order,
    // ownership and boundary semantics would be lost; a future heterogeneous
    // root will be ONE ordered `members (...)` list, decided at the forum.
    if (dict->found("units") && dict->found("sectors"))
        throw std::runtime_error("Flowsheet: this root declares BOTH `units` "
            "and `sectors` -- the two lists cannot coexist (the inline-units "
            "path silently discarded the sectors).  Put every member in ONE "
            "list: `units ( m1 m2 ... );` of folder names resolves each "
            "member's real kind (leaf or composite) from its own dict.");
    if (dict->hasDictList("units"))
    {
        units = dict->lookupDictList("units"); for (const auto& iu : units) propertyVariants::refuseInlineFragment(iu, "unit '" + iu->lookupWordOrDefault("name", "?") + "'");   // C402
    }
    else if (dict->found("type"))
    {
        const std::string nodeName = dict->lookupWordOrDefault("name", "node");
        auto u = std::make_shared<Dictionary>(nodeName);
        u->insert("name", std::string(nodeName));
        u->insert("type", dict->entryValue("type")); propertyVariants::refuseInlineFragment(dict, "unit '" + nodeName + "'");   // C402
        for (const char* k : { "operation", "model", "dryingCurve", "crystallisation", "thermo", "reaction", "utility" })
            if (dict->found(k)) u->insert(k, dict->entryValue(k));
        // A standalone unit MENTIONS its streams directly (sequential-modular:
        // a unit is defined by the streams it consumes and produces).  Preferred
        // grammar: `inputs ( ... ); outputs ( ... );` on the leaf itself; a
        // legacy `boundary { inlets; outlets; }` block is still accepted.
        std::vector<std::string> inlets, outlets;
        if (dict->found("boundary"))
        {
            auto b = dict->subDict("boundary");
            if (b->found("inlets"))  inlets  = b->lookupWordList("inlets");
            if (b->found("outlets")) outlets = b->lookupWordList("outlets");
        }
        else
        {
            if (dict->found("inputs"))     inlets = dict->lookupWordList("inputs");
            else if (dict->found("in"))    inlets = { dict->lookupWord("in") };
            if (dict->found("outputs"))    outlets = dict->lookupWordList("outputs");
        }
        if (inlets.empty() && outlets.empty())
            throw std::runtime_error("Flowsheet: standalone unit '" + nodeName
                + "' must MENTION its streams -- `inputs ( ... ); outputs ( ... );`"
                " (a sequential-modular unit is defined by its streams)");
        if (inlets.size() == 1) u->insert("in", std::string(inlets[0]));
        else                    u->insert("inputs",  EntryValue(inlets));
        u->insert("outputs", EntryValue(outlets));
        units = { u };
    }
    else if (dict->found("sectors") || dict->found("units"))
    {
        // COMPOSITE node (sectored-layout step 2/3): flatten the members TREE
        // recursively into namespaced leaf units, cabling per `connections` at
        // each level.  A member may itself be composite --- flattenNode recurses
        // (plant -> sector -> unit), so the same code lights up a sector run
        // alone OR the whole plant.  The root's boundary inlets ARE the source
        // streams already seeded above.
        std::map<std::string,std::string> rootInletMap;
        if (dict->found("boundary"))
        {
            auto b = dict->subDict("boundary");
            if (b->found("inlets"))
                for (const auto& inl : b->lookupWordList("inlets"))
                    rootInletMap[inl] = inl;
        }
        // Tear designation may live in solverDict (the clean home); flattenNode
        // reads tearStreams off the flowsheetDict, so surface the solverDict list
        // onto the in-memory root dict before flattening (root only -- nested
        // composites keep their own tearStreams in their own dict).
        if (solverDict_ && solverDict_->found("tearStreams") && !dict->found("tearStreams"))
            dict->insert("tearStreams", solverDict_->entryValue("tearStreams"));
        // In a 0/ case the registry is still empty here (topology-first
        // reader): hand flattenNode the raw path-keyed state instead.  It
        // only uses the registry for tear lookups by qualified name (which
        // EQUALS the dotted path for a sector-owned tear) and for the
        // utility-port cabling ADVISORY -- never for stream identity.
        auto outMap = flattenNode(dict, "", "", rootInletMap, units,
                                  compositeTears, thermo,
                                  seededFrom0 ? rawState : streams_, authoredV2_);
        for (const auto& [outlet, src] : outMap)
            outletAliases.emplace_back(src, outlet);
    }
    else
    {
        throw std::runtime_error("Flowsheet: node has neither a `units (...)`"
            " list, a `members (...)` list, nor a `type` (leaf node)");
    }
    selectNamedVariants(units, thermo);   // `thermo <name>;` resolved and built before the solve (C398)

    //  CHEMISTRY IS DECLARED BY THE CASE, READ BY THE UNITS (settled
    //  2026-07-25/26).  A unit that names an activity model or a mineral set
    //  at its TOP level had that declaration silently DROPPED: the unit build
    //  copies a whitelist of keys (operation / model / thermo / reaction /
    //  ...) and anything outside it falls on the floor.  Reproduced on
    //  flash16 -- `activityModel { model pitzerHMW; }` beside the unit's
    //  `operation` block ran to exit 0 on the case's declared davies, with
    //  the file saying otherwise.
    //
    //  check_no_unit_chemistry kept the CORPUS free of it; nothing stopped a
    //  student writing it.  A gate that cleans the corpus is not the same as
    //  an engine that refuses the input.
    {
        static const std::map<std::string, const char*> forbiddenUnitKeys = {
            { "activityModel", "the case's constant/thermoPhysPropDict" },
            { "formulation",   "the case's constant/thermoPhysPropDict" },
            { "components",    "the case's constant/thermoPhysPropDict" },
            { "minerals",      "the case's constant/chemistryDict" },
            { "chemistry",     "the case's constant/chemistryDict" },
            { "speciation",    "the case's constant/chemistryDict" },
        };
        for (const auto& u : units)
        {
            if (!u) continue;
            for (const auto& [key, home] : forbiddenUnitKeys)
                if (u->found(key))
                    throw std::runtime_error("Flowsheet: unit '"
                        + u->lookupWordOrDefault("name", "?") + "' declares `"
                        + key + "` at its own level -- chemistry is declared"
                          " by the CASE and read by the units, never chosen by"
                          " one.  It belongs in " + std::string(home)
                        + ".  A per-unit THERMO override is legal and goes"
                          " inside `thermo { ... }`, which replaces the models"
                          " for that unit alone; written here the declaration"
                          " was silently dropped and the unit ran on the"
                          " case's models.");
        }
    }
    // Record the flattened unit interface (name / type / resolved in+out
    // stream names) so the per-unit reports can iterate the real equipment
    // even for a composite plant.  Works uniformly: the units-list, the
    // synthesised leaf, and the flattened composite all land in `units`.
    for (const auto& u : units)
    {
        FlatUnit fu;  refuseInletKeys(u);        // C1085
        fu.name = u->lookupWordOrDefault("name", "?");
        fu.type = u->lookupWordOrDefault("type", "");
        fu.sector = u->lookupWordOrDefault("sector", "");
        if (u->found("inputs"))   fu.ins = u->lookupWordList("inputs");
        else if (u->found("in"))  fu.ins = { u->lookupWord("in") };
        if (u->found("outputs"))  { fu.outs = u->lookupWordList("outputs"); if (u->found("supplies")) fu.supplies = u->lookupWordList("supplies"); }   // C500
        topology_.push_back(std::move(fu));  unitDicts_.push_back(u);   // C52: the dicts beside the topology
    }

    // ---- Manifest-based 0/ seeding (topology-first reader, forum #83) ---
    //  The flat topology now exists, so the canonical manifest
    //  (streamId -> relative path) is constructible -- the SAME
    //  StreamOwnership::canonicalManifest the converged/ writer and the
    //  post-run validator use, so the three can never disagree.  Each graph
    //  stream is seeded from its EXACT manifest path; a basename never
    //  participates in identity (A/feed and B/feed are two streams).
    //  COMPLETENESS is enforced HERE, before the solve: a graph stream with
    //  no state file (MISSING) or a state file no graph stream owns (ORPHAN)
    //  is fatal -- except under choupo-init0, whose whole purpose is to
    //  materialise the missing files (it keeps its own accounting).
    //  The manifest is a function of the TOPOLOGY alone, so it is built here
    //  unconditionally -- an incomplete or absent 0/ is exactly the state
    //  `choupo-init0` and `--manifest` are asked about, and they need the
    //  answer before there is a file to read.
    std::map<std::string, std::filesystem::path> canonicalPaths;
    {
        std::set<std::string> names;
        for (const auto& u : topology_)
        {
            for (const auto& i : u.ins)  names.insert(i);
            for (const auto& o : u.outs) names.insert(o);
        }
        // Pre-solve mirror of the post-solve boundaryAliases_: a parent's
        // RENAME of a member outlet (src != alias) is a label, not a file.
        std::set<std::string> aliases;
        for (const auto& [src, alias] : outletAliases)
            if (src != alias) aliases.insert(alias);

        canonicalPaths =
            StreamOwnership::canonicalManifest(topology_, names, aliases);
    }

    //  WHERE A STREAM'S STATE FILE GOES, for a message that has to name it.
    //  Two refusals used to spell the path by DOTTING the qualified stream
    //  name (`0/FERMENTATION.Recycle`), which is a second derivation of the
    //  ownership rule and named a file that has never existed at that address.
    //  They ask the manifest now, and fall back to the bare name only for a
    //  stream the manifest does not carry (there is then nothing to name).
    auto statePathOf = [&](const std::string& id) -> std::string
    {
        auto it = canonicalPaths.find(id);
        return it == canonicalPaths.end() ? id : it->second.generic_string();
    };

    //  `--manifest`: PUBLISH the one home's answer and stop.  A tool that must
    //  put a stream file somewhere (bin/choupo-drill) asks the engine instead
    //  of re-deriving the rule -- the third replica of this rule was written
    //  by exactly such a tool and got it wrong on its first outing.  Fenced so
    //  a reader can find it in the banner, TAB-separated so a tool can parse
    //  it without a grammar.
    if (manifestMode_)
    {
        std::cout << "[manifest] begin\n";
        for (const auto& [id, p] : canonicalPaths)
            std::cout << id << "\t" << p.generic_string() << "\n";
        std::cout << "[manifest] end\n";
        return 0;
    }

    if (seededFrom0)
    {
        const auto& manifest = canonicalPaths;
        std::vector<std::string> missing, orphan;
        std::set<std::string> claimed;
        for (const auto& [id, p] : manifest)
        {
            std::string key;                      // dotted spelling of the path
            for (const auto& seg : p)
                key += (key.empty() ? "" : ".") + seg.string();
            auto it = rawState.find(key);
            if (it == rawState.end()) { missing.push_back(p.generic_string()); continue; }
            claimed.insert(key);
            ProcessStream s = it->second;
            s.name = id;
            streams_[id] = std::move(s);
        }
        for (const auto& [key, s] : rawState)
        { (void) s; if (!claimed.count(key)) orphan.push_back(key); }

        if ((!missing.empty() || !orphan.empty()) && !init0_)
        {
            //  A RELOCATION IS ANNOUNCED, NEVER SILENT (2026-09-07).  The
            //  ownership rule is a function of the WHOLE topology -- add a
            //  consumer in another sector and the file's level rises -- so a
            //  MISSING path whose file sits at a DIFFERENT path is not two
            //  independent faults but ONE move, and saying so is the
            //  difference between a remedy and a puzzle.  The pairing is by
            //  FILE NAME, which is the one part the rule never changes; an
            //  ambiguous name (two orphans, same base) is reported as the
            //  plain MISSING/ORPHAN pair rather than guessed at.
            std::map<std::string, std::vector<std::string>> orphanByBase;
            for (const auto& o : orphan)
                orphanByBase[o.substr(o.rfind('.') + 1)].push_back(o);
            std::set<std::string> movedFrom;
            std::vector<std::string> moves;
            for (const auto& m : missing)
            {
                const std::string base = m.substr(m.rfind('/') + 1);
                auto it = orphanByBase.find(base);
                if (it == orphanByBase.end() || it->second.size() != 1) continue;
                std::string from = it->second.front();
                for (auto& c : from) if (c == '.') c = '/';
                movedFrom.insert(it->second.front());
                moves.push_back("  RELOCATED  0/" + from + "  ->  0/" + m
                    + "  (the same file, at the level that now contains every "
                      "endpoint of its stream)\n");
            }

            std::string msg = "Flowsheet: 0/ COMPLETENESS violated BEFORE the "
                "solve (graph stream IDs != 0/ state files):\n";
            for (const auto& m : moves) msg += m;
            for (const auto& m : missing)
            {
                const std::string base = m.substr(m.rfind('/') + 1);
                auto it = orphanByBase.find(base);
                if (it != orphanByBase.end() && it->second.size() == 1)
                    continue;                       // already named as a move
                msg += "  MISSING  0/" + m + "  (graph stream, no state file)\n";
            }
            for (auto o : orphan)
            {
                if (movedFrom.count(o)) continue;   // already named as a move
                for (auto& c : o) if (c == '.') c = '/';
                msg += "  ORPHAN   0/" + o + "  (state file, no graph stream)\n";
            }
            msg += "An invalid 0/ must never contaminate the seeds -- fix the "
                   "state tree (bin/choupo-init0 materialises missing files; a "
                   "RELOCATED file is moved with `mv`, its contents unchanged).";
            throw std::runtime_error(msg);
        }
        if (verbosity >= 2)
            std::cout << "[state] seeded " << claimed.size()
                      << " stream(s) from 0/ via the canonical manifest\n";
    }

    // ---- Phase resolution, layer 1: the Tc screen -----------------------
    //  (Vítor's rule + the ChatGPT design forum, ClaudeChat s.48/51.)  A
    //  stream whose spec does NOT pin the phase and whose T exceeds every
    //  present component's critical temperature cannot form a liquid: it is a
    //  permanent gas / supercritical SINGLE phase, so vf = 1.  This screen is
    //  cheap and thermo-context-INDEPENDENT (Tc is a global constant), so it
    //  belongs HERE in the resolver -- never in the file reader (the reader
    //  stays thermo-free; it reads only pins).  Sub-critical resolution by a
    //  flash, in the consuming unit's effective context, is layer 2 (a later
    //  increment); until then a non-pinned sub-critical stream keeps vf = 0.
    for (auto& [nm, s] : streams_) { (void) nm; screenPermanentGas(s, thermo); }

    // Snapshot the AUTHORED state names (what 0/ supplied) BEFORE any tear
    // auto-seeding -- choupo-init0 must distinguish what the author wrote
    // from what the engine estimated.
    std::set<std::string> authoredStates;
    for (const auto& [nm0, s0] : streams_) { (void) s0; authoredStates.insert(nm0); }

    // Tear designation is a NUMERICAL property: read it from solverDict (the
    // clean home) with a fallback to the flowsheetDict for un-migrated cases.
    std::vector<std::string> tears;
    if (solverDict_ && solverDict_->found("tearStreams"))
        tears = solverDict_->lookupWordList("tearStreams");
    else if (dict->found("tearStreams"))
        tears = dict->lookupWordList("tearStreams");
    // Composite tears (from any composite level inside the sector
    // expansion): seed streams_ with the initial guess and add the
    // qualified name to the outer-loop tear list.  After this, internal
    // recycle in a sector iterates exactly like flat-case recycle.
    for (auto& ct : compositeTears)
    {
        // Deferred tear (topology-first reader): flattenNode found no
        // pre-seeded state.  The manifest-based seeding above has run by now
        // -- if the tear is STILL absent from the registry, the case
        // genuinely lacks an initial guess.
        if (!ct.hasInitial && !streams_.count(ct.qualifiedName))
            throw std::runtime_error("Flowsheet: tear stream '"
                + ct.qualifiedName + "' has no initial guess -- no 0/ state "
                "file supplies it (author 0/" + statePathOf(ct.qualifiedName)
                + " or run "
                "bin/choupo-init0)");
        if (ct.hasInitial && !streams_.count(ct.qualifiedName))
            streams_[ct.qualifiedName] = std::move(ct.initial);
        // Dedupe: a recycle the author ALSO named in `tearStreams` (a named-edge
        // root recycle detected here as a composite tear) must be torn ONCE.
        // Double-adding it made the outer Newton carry two identical tear slots
        // for one stream -- the phantom copy started unseeded and drove a fixed-D
        // column below B=0.
        if (std::find(tears.begin(), tears.end(), ct.qualifiedName) == tears.end())
            tears.push_back(ct.qualifiedName);
    }

    //  THE TEAR LIST IS FINAL HERE, which is why the plan validator below is
    //  allowed to read it -- so this is where it is stamped for every reader
    //  downstream.  Recovering it later from the authored `tearStreams ( ... )`
    //  words means matching a qualified name against a bare one on its last
    //  dotted segment; that is name identity, and it misfiles any two streams
    //  sharing a leaf name across two sectors.
    tears_ = tears;

    // ---- Sequential-plan validation (tear/order contract, 2026-07-25) ----
    //  Runs once the tear list is FINAL: AFTER 0/ is seeded, BEFORE any unit
    //  solves, so a refusal writes no converged/.  -init0 keeps its own
    //  honest accounting (UNREACHED names the same problem in its phase);
    //  --lint reports the findings merged with its own list at the bail.
    std::vector<std::string> planFindings;
    if (!init0_)
        planFindings = validateSequentialPlan(tears, verbosity, &recycleLoops_);
    if (!init0_ && !lint_ && !planFindings.empty())
    {
        std::string msg = "Flowsheet: the declared unit order is not a valid "
            "sequential plan:\n";
        for (const auto& f : planFindings) msg += "  " + f + "\n";
        msg += "The plan contract: every material input is a domain inlet, an "
               "output of an EARLIER unit, or a declared tear closing a real "
               "cycle.  See docs/ai/case-layout.md.";
        throw std::runtime_error(msg);
    }

    // ---- Declared UTILITY CIRCUITS (2026-09-08) -------------------------
    //  A case may DECLARE that a pair of boundary streams is an auxiliary
    //  circuit -- cooling water, a hot-oil loop -- so the plant's material
    //  SUMMARY can be presented on process matter as well as on everything.
    //  THE SEPARATION IS PRESENTATION, NEVER VALIDATION SCOPE: nothing here
    //  removes a stream from any physical check.
    //
    //  The STRUCTURAL half runs here, where the flattened topology is final
    //  and before any unit solves, so a false declaration refuses before a
    //  solve rather than after it.  The CONSERVATION half needs an answer and
    //  runs below, once the plan has converged.
    std::vector<UtilityCircuit> utilityCircuitDecls;
    if (!init0_)
    {
        utilityCircuitDecls = utilityCircuits::read(dict);
        utilityCircuits::validateTopology(utilityCircuitDecls, topology_);
        if (verbosity >= 2)
            for (const auto& c : utilityCircuitDecls)
                std::cout << "  [utilities] circuit '" << c.name
                          << "' declared: " << c.supply << " -> " << c.ret
                          << " (service " << c.service << ")"
                          << (c.note.empty() ? std::string()
                                             : "  -- " + c.note)
                          << "\n";
    }

    // ---- The DECLARED INTERIORS (0/internalStates/<SECTOR>/<unit>) --------
    //  A STATE DIRECTORY IS A RESTARTABLE SNAPSHOT: `0/` carries one file per
    //  stream (the boundary) and, under `internalStates/`, one file per unit
    //  (its interior, one block per kind), the way an OpenFOAM time directory
    //  carries a field's boundary conditions and its internal field in one
    //  file.  Read HERE, where the topology is final and every sector is
    //  stamped, so the reader looks at exactly the addresses the
    //  `converged/` writer produces.
    //
    //  Two refusals, and they are the two halves of the same contract: the
    //  READER refuses a file that answers to no unit (an orphan, the same
    //  posture as an orphan stream file), and this loop refuses a KIND no
    //  unit reads -- a declared field nobody reads is a comment, and a
    //  comment that looks like state is worse than no state at all.
    declaredInteriors_.clear();
    if (!init0_)
    {
        //  IDENTITY IS (kind, sector, name), NEVER NAME ALONE (2026-09-06).
        //  Nothing forbids a stream and a unit sharing a name, and with the
        //  interiors under their own root the two live at different paths
        //  (`<view>/<SECTOR>/Flash` is the stream, `<view>/internalStates/
        //  <SECTOR>/Flash` the interior) and are different objects.  The
        //  homonym is not refused -- refusing it would make a name carry a
        //  meaning it does not have -- but it is SAID, once, so a reader who
        //  opens the two files knows they were never one.
        if (verbosity >= 2)
        {
            std::set<std::string> streamNames;
            for (const auto& u : topology_)
            {
                for (const auto& i : u.ins)  streamNames.insert(i);
                for (const auto& o : u.outs) streamNames.insert(o);
            }
            std::set<std::string> said;
            for (const auto& u : topology_)
            {
                if (!streamNames.count(u.name) || !said.insert(u.name).second)
                    continue;
                std::cout << "  [names] stream '" << u.name << "' and unit '"
                          << u.name << "' share a name"
                          << (u.sector.empty() ? std::string()
                                               : " in " + u.sector)
                          << "; they are different objects at different paths"
                             " (<view>/" << (u.sector.empty() ? "" : "<SECTOR>/")
                          << "<name> is the stream, <view>/"
                          << InternalStateIO::ROOT << "/"
                          << (u.sector.empty() ? "" : "<SECTOR>/")
                          << "<name> the unit's interior)\n";
            }
        }

        //  C587 S-B4b: an outer driver's in-memory seed replaces 0/'s files for
        //  this pass (InternalStateIO::setSeedOverride), announced.
        if (const auto* ov = InternalStateIO::seedOverride())
        {
            declaredInteriors_ = *ov;
            if (verbosity >= 1)
                std::cout << "  [seed] interiors handed by the outer driver (in memory) replace"
                             " 0/internalStates for this pass\n";
        }
        else
            declaredInteriors_ = InternalStateIO::read("0", topology_, verbosity);
        for (const auto& [uname, byKind] : declaredInteriors_)
        {
            //  The unit's own declaration of what it will read.  Asked of the
            //  class, never of a table here: a second list of kinds would be
            //  a second home for the same fact.
            std::string utype;
            for (const auto& fu : topology_) if (fu.name == uname) utype = fu.type;
            const std::vector<std::string> reads =
                UnitOperation::interiorKindsRead(utype);

            for (const auto& [kind, prof] : byKind)
            {
                (void)prof;
                if (std::find(reads.begin(), reads.end(), kind) != reads.end())
                    continue;
                std::string can;
                for (const auto& k : reads) can += (can.empty() ? "" : ", ") + k;
                throw std::runtime_error(
                    "Flowsheet: 0/ declares an interior `" + kind + "` for unit '"
                    + uname + "' (type " + utype + "), and NOTHING reads it."
                      "  A declared field nobody reads is a comment sitting in"
                      " the state directory."
                    + (can.empty()
                         ? "  This unit type reads no declared interior at all"
                           " -- it seeds its own, and says so on every run."
                         : "  It reads: " + can + ".")
                    + "  Remove the file, or declare the kind the unit reads.");
            }
        }
        //  ---- INTERIOR COMPLETENESS: a SEPARATE check, and named as one ----
        //
        //  The STREAM completeness contract above counts streams and skips
        //  the `internalStates/` subtree BY NAME (2026-09-06).  This counts
        //  UNITS, and it is deliberately not folded into that one: the two
        //  count different objects, and a check that counts both would have to
        //  choose one refusal message for two different faults.
        //
        //  WHAT IT REFUSES, and why it is exactly this much.  A unit that
        //  reads an interior and finds none SEEDS ITSELF and says so on every
        //  run -- that is the 2026-05-30 rule working (an auto-init is allowed
        //  when it is honest and announced), so it is not a fault and is not
        //  refused.  But once a case DECLARES an interior tree, it has taken
        //  ownership of the interior half of its own snapshot, and a second
        //  unit in that case that reads one and is missing from the tree is a
        //  restart that silently re-invents half of what it claims to restore
        //  -- the very defect the state view exists to end.  So: a declared
        //  interior tree must be COMPLETE for the units that read one.
        //
        //  A unit that reads NONE gains no entry, no count and no refusal.
        {
            //  TWO COUNTS, TWO QUESTIONS, AND THEY ARE NOT THE SAME NUMBER:
            //  `readers` counts UNITS, `missing` counts (unit, kind) PAIRS.
            //  They coincide only while every reader declares exactly one
            //  kind, which is true of every type today and is not a fact to
            //  build an arithmetic on -- subtracting one from the other is
            //  the category error that reads right until the first unit
            //  reads two.
            std::vector<std::string> readers;         // units that read one
            std::vector<std::string> missing;         // (unit, kind) not declared
            std::size_t declaredReaders = 0;          // readers lacking nothing
            for (const auto& fu : topology_)
            {
                const std::vector<std::string> reads =
                    UnitOperation::interiorKindsRead(fu.type);
                if (reads.empty()) continue;
                readers.push_back(fu.name);

                auto it = declaredInteriors_.find(fu.name);
                std::size_t lacked = 0;
                for (const auto& kind : reads)
                {
                    if (it != declaredInteriors_.end() && it->second.count(kind))
                        continue;
                    ++lacked;
                    missing.push_back("  MISSING  0/"
                        + InternalStateIO::fileOf(fu.name, fu.sector)
                        + "  (unit '" + fu.name + "', type " + fu.type
                        + ", reads `" + kind + "`)");
                }
                if (lacked == 0) ++declaredReaders;
            }

            if (!declaredInteriors_.empty() && !missing.empty())
            {
                std::string msg = "Flowsheet: 0/ declares an interior for some"
                    " units and not for every unit that READS one -- an"
                    " incomplete snapshot restarts half the plant from the"
                    " answer and re-invents the other half in code:\n";
                for (const auto& m : missing) msg += m + "\n";
                msg += "Materialise the missing ones: copy them from "
                       "converged/internalStates/ after a run of this case "
                       "(`bin/choupo-init0` writes the seed of a unit that "
                       "publishes one -- the extractor -- and names the units "
                       "that read an interior and publish none, such as the "
                       "distillation column: for those, copy or hand-write "
                       "a `stageProfile` block, see docs/ai/stream-state.md "
                       "section 7).  "
                       "Removing the whole 0/internalStates/ tree is also "
                       "valid: every unit then seeds itself and announces it.";
                throw std::runtime_error(msg);
            }

            //  THE COUNT IS SAID EVEN WHEN NOTHING IS WRONG.  A reader who
            //  cannot see how many units start from a declared interior
            //  cannot tell a restart from a fresh run.
            if (verbosity >= 2 && !readers.empty())
                std::cout << "  [state] interiors: " << declaredReaders
                          << " of " << readers.size()
                          << " unit(s) that read one are declared in 0/"
                          << (missing.empty()
                                ? ""
                                : " -- the rest seed themselves, each saying so")
                          << "\n";
        }

        //  A LINT RUN REPORTS WHAT THE CASE DECLARES, per unit -- the whole
        //  point of a read-only pass is to say what the solve would use.
        if (lint_)
            for (const auto& [uname, byKind] : declaredInteriors_)
                for (const auto& [kind, prof] : byKind)
                    std::cout << "  [lint] unit '" << uname
                              << "' declares its interior in 0/: " << kind
                              << " (" << prof.columns.size() << " column"
                              << (prof.columns.size() == 1 ? "" : "s")
                              << " over `" << prof.xAxis << "`)\n";
    }

    // ---- Auto-seed unguessed tears (honest feed propagation) -----------
    //  A tear named in `tearStreams` normally carries its own initial guess
    //  as a 0/ state file (process03_recycle does).  If the author
    //  OMITTED it, seed it from the FEED AGGREGATE -- a physically-defensible
    //  guess derived from the actual feeds (the fresh material entering the
    //  loop), never a magic universal constant (the "1 kg/s"
    //  anti-pattern).  Per "no silent crutch" the seed is ANNOUNCED, with a
    //  nudge: an explicit hand-written guess converges faster.
    {
        std::set<std::string> tearSet(tears.begin(), tears.end());
        for (const auto& t : tears)
        {
            if (streams_.count(t)) continue;            // author supplied a guess
            scalar Ftot = 0.0, Tw = 0.0;
            const ProcessStream* tmpl = nullptr;
            sVector zsum;
            for (const auto& [nm, s] : streams_)
            {
                if (tearSet.count(nm) || s.F <= 0.0) continue;   // skip tears + empties
                if (!tmpl) tmpl = &s;
                if (zsum.size() < s.z.size()) zsum.resize(s.z.size(), 0.0);
                for (std::size_t i = 0; i < s.z.size(); ++i) zsum[i] += s.F * s.z[i];
                Tw   += s.F * s.T;
                Ftot += s.F;
            }
            if (!tmpl || Ftot <= 0.0)
                throw std::runtime_error("Flowsheet: tear stream '" + t +
                    "' has no initial guess and no feed to propagate from --"
                    " author its initial guess as a 0/" + statePathOf(t)
                    + " state file.");
            ProcessStream seed = *tmpl;     // inherit P, vf, vector sizes, sane fields
            seed.name = t;
            seed.F = Ftot;
            seed.T = Tw / Ftot;
            seed.z = zsum;
            for (auto& zi : seed.z) zi /= Ftot;   // flow-averaged composition
            streams_[t] = std::move(seed);
            const std::string imsg = "no guess supplied -- seeded from the feed aggregate (F="
                + num3(Ftot * 3600.0) + " kmol/h, T=" + num3(Tw / Ftot)
                + " K).  An explicit guess in `streams." + t + "` will converge faster.";
            std::cout << "  [init] tear '" << t << "': " << imsg << "\n";
            AdvisoryLog::instance().add("init", "info", "tear '" + t + "'", imsg);
        }
    }

    // ---- Outer-driver stream overrides (forum #52/#53) -------------------
    //  The driver's declared hand on stream state, applied to the SEEDED
    //  registry -- never a dict, so it works identically over 0/ and legacy.
    //  Only a BOUNDARY stream (a domain inlet) or an explicitly declared tear
    //  seed may be manipulated: an internal stream's state is a guess the
    //  solver overwrites, so steering it means nothing and is refused.
    if (!streamOverrides_.empty())
    {
        // Who produces what, from the flat unit list (the role rule).
        std::set<std::string> producedSet;
        for (const auto& u : units)
            if (u->found("outputs"))
                for (const auto& o : u->lookupWordList("outputs"))
                    producedSet.insert(o);
        const std::set<std::string> tearSet(tears.begin(), tears.end());

        for (const auto& [path, val] : streamOverrides_.all())
        {
            const auto dot = path.find('.');
            const std::string snm   = path.substr(0, dot);
            const std::string field = (dot == std::string::npos)
                                      ? std::string() : path.substr(dot + 1);
            auto it = streams_.find(snm);
            if (it == streams_.end())
                throw std::runtime_error("stream override '" + path
                    + "': no stream named '" + snm + "' in this domain");
            if (producedSet.count(snm) && !tearSet.count(snm))
                throw std::runtime_error("stream override '" + path + "': '"
                    + snm + "' is an INTERNAL/OUTLET stream -- its state is a "
                    "guess the solver overwrites, so steering it means nothing."
                    "  Manipulable: a domain inlet, or a tear declared in "
                    "solverDict `tearStreams`.");
            ProcessStream& st = it->second;
            const bool isTear = tearSet.count(snm) > 0;
            scalar base = 0.0;
            if      (field == "F") base = st.F;
            else if (field == "T") base = st.T;
            else if (field == "P") base = st.P;
            if      (field == "F") st.F = val;
            else if (field == "T") st.T = val;
            else if (field == "P") st.P = val;
            else if (field.rfind("moleFraction.", 0) == 0)
            {
                const std::string comp = field.substr(13);
                const std::size_t ci = thermo.indexOf(comp);
                if (val < 0.0 || val > 1.0)
                    throw std::runtime_error("stream override '" + path
                        + "': a mole fraction must lie in [0,1]");
                // Set this component's fraction; rescale the OTHERS to 1-val.
                const scalar rest = 1.0 - st.z[ci];
                for (std::size_t i = 0; i < st.z.size(); ++i)
                    st.z[i] = (i == ci) ? val
                            : (rest > 0.0 ? st.z[i] * (1.0 - val) / rest : 0.0);
            }
            else
                throw std::runtime_error("stream override '" + path
                    + "': unknown field '" + field + "' (F | T | P | "
                    "moleFraction.<component>)");
            // Observability (forum #53 pitfall 6): base -> applied, and the
            // target's ROLE.  A tear-seed manipulation is INITIALISATION-ONLY
            // -- announced as such; after this the recycle solver owns the
            // stream, so the knob steers where the iteration STARTS, never a
            // physical plant condition.
            if (verbosity >= 2)
            {
                std::cout << "  [driver] stream override ("
                          << (isTear ? "TEAR SEED, initialisation-only" : "inlet")
                          << "): " << snm << "." << field;
                if (field.rfind("moleFraction.", 0) == 0)
                    std::cout << " = " << val << "\n";
                else
                    std::cout << ": " << base << " -> " << val << " (SI)\n";
            }
        }
    }

    // ---- choupo-init0: materialise 0/ instead of solving -----------------
    if (init0_)
    {
        return runInit0(units, thermo, verbosity, authoredStates, tears);
    }

    //  AUTHORED INLETS, marked once before any unit runs (DEV.md C33): a
    //  stream no unit produces is a domain inlet, and a unit that reads its
    //  inlet's phase may resolve it at its own (T, P, z) -- see
    //  `flashState::resolvedInletVaporFraction`.  Tears are produced, so
    //  they are not marked.  Nothing about the stream itself changes here.
    //  (Above the lint seam since C36 item 1, so the two refusals below --
    //  facts about the DECLARATION -- are ones `choupo-lint` raises too.)
    {
        std::set<std::string> producedHere;
        for (const auto& fu : topology_)
            for (const auto& o : fu.outs) producedHere.insert(o);
        for (auto& [nm, s] : streams_)
            s.authoredInlet = !producedHere.count(nm);
    }

    //  THE ONE SIZE AXIS (DEV.md 4c C361; docs/design/c361-solids-processing.md).
    //  When the case declares `sizeGrid {}`, every AUTHORED inlet that carries
    //  a size distribution is put on its classes here, once, before any unit
    //  runs: a declared law is INTEGRATED over the classes, a table on other
    //  classes is RE-BINNED (uniform in ln x inside each of its classes), and
    //  each mapping says its mass closure and how much lay above xMax.  No
    //  grid declared: nothing here runs, and no stream is touched.
    sizeGridDict_ = dict->found("sizeGrid") ? dict->subDict("sizeGrid") : nullptr;
    if (sizeGridDict_)
    {
        const SizeGrid grid = SizeGrid::fromDict(sizeGridDict_);
        for (auto& [nm, s] : streams_)
        {
            if (!s.authoredInlet || s.psd.empty()) continue;
            if (!s.psd.declaredLaw && grid.sameAs(s.psd.edges)) continue;
            SizeGridMapReport rep;
            std::string how;
            std::vector<scalar> w;
            if (s.psd.declaredLaw)
            {
                auto law = SizeDistribution::New(
                    std::const_pointer_cast<Dictionary>(s.psd.declaredLaw));
                w = grid.mapLaw(*law, &rep);
                how = "law " + law->type() + " integrated in its mass basis";
            }
            else if (s.psd.onGrid())
            {
                w = grid.mapTable(s.psd.edges, s.psd.massFrac, &rep);
                how = "table re-binned from its declared edges";
            }
            else
            {
                w = grid.mapTable(inferSizeEdges(s.psd.diameter), s.psd.massFrac, &rep);
                how = "table re-binned from edges INFERRED at the geometric "
                      "midpoints of its sizes (declare `edges` to give them)";
            }
            //  A grid that leaves more than 1 % of a declared powder above
            //  its top edge does not describe that powder: refused, because
            //  folding a tenth of the feed into one class would make every
            //  size-dependent rate downstream wrong at exit 0.
            if (rep.foldedAbove > 0.01)
                throw std::runtime_error("sizeGrid: " + std::to_string(
                    100.0 * rep.foldedAbove) + " % of the solids of stream '"
                    + nm + "' lie above the grid's top edge xMax = "
                    + std::to_string(grid.xMax()) + " m.  The grid must cover "
                    "the feed's top size: raise `xMax` in system/flowsheetDict's "
                    "`sizeGrid {}` (up to 1 % is folded into the top class and "
                    "announced).");
            s.psd.diameter = grid.representative();
            s.psd.massFrac = w;
            s.psd.edges    = grid.edges();
            s.psd.declaredLaw.reset();
            std::cout << "  [psd-grid] " << nm << ": " << how << " onto "
                      << grid.nClasses() << " classes; sum in "
                      << std::setprecision(12) << rep.inputSum << ", out "
                      << rep.outputSum << std::setprecision(6);
            if (rep.foldedAbove > 1e-6)   // below a ppm it is the law's own tail
                std::cout << "; " << rep.foldedAbove
                          << " of the mass lay above xMax and is folded into the "
                             "top class (raise xMax to resolve it)";
            std::cout << "\n";
        }
    }

    //  A PURE AUTHORED INLET ON ITS OWN SATURATION CURVE, WITH NO PHASE
    //  DECLARED, IS REFUSED (DEV.md C36 item 1).  The rule and its band live
    //  in ONE home, `flashState::undeterminedSaturationRefusal`; it is APPLIED
    //  here, once, because this is where the engine decides which streams are
    //  DECLARATIONS: `equilibriumAt` is also asked about trial states inside
    //  a unit's search and about produced streams, for which "declare the
    //  phase" is not a remedy anyone can apply.  Checked in the case's global
    //  thermophysical world, the one the stream table and the energy report
    //  resolve the stream in -- AND in the world of each unit that CONSUMES
    //  it under its own `thermo {}` (or property context), because that is
    //  the world the unit resolves its inlet in (`resolvedInletVaporFraction`
    //  in the unit's package): a saturation curve that the global package
    //  places a millikelvin away may pass through the stream in the unit's
    //  (DEV.md C37 item 5).  A unit's own world is asked only for a PURE,
    //  authored, unpinned inlet -- the only stream the rule can refuse --
    //  and `thermoFor` builds that world once and caches it for the solve.
    //  Every offender is collected before refusing.  Its mirror rides the
    //  same walk: a pure-fluid stream whose DECLARED phase its own (T, P)
    //  contradict beyond the band (`declaredPhaseBeyondBandRefusal`, TD-04).
    {
        std::vector<std::string> undetermined, contradicted;
        std::set<std::string> refusedGlobally;
        auto isCandidate = [&](const std::string& nm, const ProcessStream& s)
        {
            return s.authoredInlet && !s.phasePinned && s.F > 0.0
                && canonicalPaths.count(nm);
        };
        auto isPinnedInlet = [&](const std::string& nm, const ProcessStream& s)
        {
            return s.authoredInlet && s.phasePinned && s.F > 0.0
                && canonicalPaths.count(nm);
        };
        for (const auto& [nm, s] : streams_)
        {
            if (isPinnedInlet(nm, s))
            {
                if (auto why = flashState::declaredPhaseBeyondBandRefusal(
                        nm, "0/" + statePathOf(nm), s, thermo))
                {
                    contradicted.push_back(*why);
                    refusedGlobally.insert(nm);
                }
                else if (auto opp = flashState::judgeDeclaredPhase(
                        nm, "0/" + statePathOf(nm), s, thermo))
                {
                    contradicted.push_back(*opp);
                    refusedGlobally.insert(nm);
                }
            }
            if (!isCandidate(nm, s)) continue;
            if (auto why = flashState::undeterminedSaturationRefusal(
                    nm, "0/" + statePathOf(nm), s.T, s.P, s.z, thermo))
            {
                undetermined.push_back(*why);
                refusedGlobally.insert(nm);
            }
        }
        std::map<std::string, DictPtr> unitDictOf;
        for (const auto& u : units)
            unitDictOf[u->lookupWordOrDefault("name", "")] = u;
        for (const auto& fu : topology_)
        {
            std::vector<std::string> pureInlets;
            for (const auto& in : fu.ins)
            {
                const auto st = streams_.find(in);
                if (st == streams_.end() || refusedGlobally.count(in)
                    || !(isCandidate(in, st->second)
                         || isPinnedInlet(in, st->second))
                    || !flashState::soleComponent(st->second.z)) continue;
                pureInlets.push_back(in);
            }
            const auto ud = unitDictOf.find(fu.name);
            if (pureInlets.empty() || ud == unitDictOf.end()) continue;
            const ThermoPackage& world = thermoFor(fu.name, ud->second, thermo);
            if (&world == &thermo) continue;            // the global world: done
            for (const auto& in : pureInlets)
            {
                const auto& s = streams_.at(in);
                const std::string own = "  (Checked in the OWN thermophysical"
                    " world of unit '" + fu.name + "', which consumes it.)";
                if (s.phasePinned)
                {
                    if (auto why = flashState::declaredPhaseBeyondBandRefusal(
                            in, "0/" + statePathOf(in), s, world))
                        contradicted.push_back(*why + own);
                    else if (auto opp = flashState::judgeDeclaredPhase(
                            in, "0/" + statePathOf(in), s, world, own))
                        contradicted.push_back(*opp);
                }
                else if (auto why = flashState::undeterminedSaturationRefusal(
                        in, "0/" + statePathOf(in), s.T, s.P, s.z, world))
                    undetermined.push_back(*why + own);
            }
        }
        std::string refusal;
        if (!undetermined.empty())
            refusal = flashState::undeterminedStreamsMessage(undetermined);
        if (!contradicted.empty())
            refusal += (refusal.empty() ? "" : "\n")
                     + flashState::contradictedStreamsMessage(contradicted);
        if (!refusal.empty()) throw std::runtime_error(refusal);
    }
    checkAuthoredInletAcceptance(units, thermo, planFindings);   // C188: FlowsheetAcceptance.cpp

    // ---- choupo-lint: validate and stop (read-only, same seam) -----------
    //  Everything above this line reads the disk and composes in memory;
    //  everything below solves or writes.  Lint therefore inherits the whole
    //  load-and-compose validation (grammar refusals, thermo build, topology
    //  flattening, 0/ completeness, tear resolution) and adds only what the
    //  regular path defers to execution time -- then stops.
    if (lint_)
    {
        return runLint(units, verbosity, tears, planFindings);
    }

    // ---- Resolve RELATIVE bounds against the now-frozen feeds (Slice 3) -
    //  Feeds + tears are settled, so the feed aggregates (feedTotal/feedMax/
    //  feedMin/feedMean) and per-feed references are stable.  A relative band
    //  becomes concrete SI lo/hi here; downstream cage/check logic is unchanged.
    if (!streamBounds.empty())
    {
        std::set<std::string> tearSet(tears.begin(), tears.end());
        for (auto& [nm, b] : streamBounds)
            resolveStreamBounds(b, streams_, tearSet);
    }

    std::cout << "\n================  Flowsheet topology  ================\n";
    // Every graph stream prints here, OUTLETS included -- 0/ carries the
    // complete initial state, so a flash's product streams appear with their
    // SEEDED values (a "vapor" stream at vf = 0 before the solve is the
    // seed, not the answer).  The old header said "case inlets" over that
    // list, which mislabelled two thirds of it on the very first tutorial.
    std::cout << "Initial stream state (all graph streams, seeded from 0/):\n";
    for (const auto& [name, s] : streams_) printStream(s, thermo);
    // C630: an authored feed whose phase the case did not pin keeps its
    // seeded vf here; its equilibrium is resolved lazily at the first unit
    // that reads it (settled contract: no pre-run resolution stage, C629).
    {
        std::string unresolved;
        for (const auto& [name, s] : streams_)
            if (s.authoredInlet && !s.phasePinned && s.F > 0.0)
                unresolved += (unresolved.empty() ? "" : ", ") + name;
        if (!unresolved.empty())
            std::cout << "    note: vf of the authored feed(s) [" << unresolved
                      << "] is the seed, not a flash; each is resolved at the"
                         " first unit that reads it (see the final table).\n";
    }
    if (!tears.empty())
    {
        std::cout << "Tear streams (initial guesses):\n";
        for (const auto& t : tears) printStream(streams_.at(t), thermo);
    }
    std::cout << "------------------------------------------------------\n";

    // Drying-curve library (constant/dryingKinetics): drying KINETICS ---
    // the characteristic drying curve + critical moisture --- loaded lazily
    // here, kept SEPARATE from the material's equilibrium sorption isotherm
    // (which lives on the component.dat).  Same split between
    // the sorption isotherm and the drying-rate curve.
    if (!dryingKineticsDict_ && std::filesystem::exists("constant/dryingKinetics"))
        dryingKineticsDict_ = Dictionary::fromFile("constant/dryingKinetics");

    // Crystallisation-kinetics library (constant/crystallisation): nucleation
    // + growth kinetics that set the PSD, lazily loaded, kept SEPARATE from
    // the solute's equilibrium solubility curve (which lives on the.dat).
    if (!crystallisationDict_ && std::filesystem::exists("constant/crystallisation"))
        crystallisationDict_ = Dictionary::fromFile("constant/crystallisation");

    // Energy wires: clear from any previous solve; we accumulate as
    // each unit's wires are resolved, so the final list reflects the last
    // pass (the only relevant one for reports).  The resolve step happens
    // just BEFORE each consumer's runUnit() call --- the producer must
    // already be solved (units are in topological order in single-pass; in
    // recycle the tear iteration converges values that propagate through).
    energyWires_.clear();

    // Feedback heat-links (energy tears): a unit's energyInput `from
    // <col>.<port>` (kind heat) where the producer column is listed AFTER this
    // consumer.  The duty is unknown when the consumer solves, so it is NOT a
    // forward link --- it is a FEEDBACK loop (e.g. a condenser preheating the
    // column's OWN feed).  Detecting any forces the recycle outer loop on (even
    // with no material tears); it converges by successive substitution
    // (resolveEnergyInputs uses the persisted previous-pass duty, 0 on pass 1).
    struct EFeedback { std::string consumer, col, kpiKey; };
    std::vector<EFeedback> feedbackEnergy;
    {
        std::map<std::string,int> uidx;
        for (int i = 0; i < static_cast<int>(units.size()); ++i)
            uidx[units[i]->lookupWord("name")] = i;
        for (int i = 0; i < static_cast<int>(units.size()); ++i)
        {
            if (!units[i]->found("energyInputs")) continue;
            const std::string cons = units[i]->lookupWord("name");
            for (const auto& ein : units[i]->lookupDictList("energyInputs"))
            {
                if (ein->lookupWordOrDefault("kind", "work") != "heat") continue;
                const std::string fr = ein->lookupWordOrDefault("from", "");
                const auto dot = fr.find('.');
                if (dot == std::string::npos) continue;
                const std::string col = fr.substr(0, dot), port = fr.substr(dot + 1);
                if (port != "condenser" && port != "reboiler") continue;
                auto pit = uidx.find(col);
                if (pit == uidx.end() || pit->second <= i) continue;   // forward / self
                feedbackEnergy.push_back({ cons, col,
                    port == "condenser" ? "Q_condenser_kW" : "Q_reboiler_kW" });
            }
        }
    }
    // Current feedback-duty vector (kW), read from the persisted KPIs --- the
    // G(x) of the energy tear; used for the outer-loop convergence test.
    auto energyVec = [&]() {
        sVector v;
        for (const auto& e : feedbackEnergy)
        {
            auto u = unitKpis_.find(e.col);
            scalar q = 0.0;
            if (u != unitKpis_.end()) { auto k = u->second.find(e.kpiKey); if (k != u->second.end()) q = k->second; }
            v.push_back(q);
        }
        return v;
    };

    // The plan's convergence verdict (numerical honesty, 2026-07-25): a
    // recycle loop that exhausts its iterations without meeting the tear
    // tolerance is a FAILED solve -- the WARNING alone let a non-converged
    // state return exit 0, get reported, and be written to converged/.
    // Single-pass (tear-free) flowsheets are converged by construction; a
    // unit that fails still throws (exit 2), as before.
    bool planConverged = true;

    // ===================  Single-pass mode  =============================
    if (tears.empty() && feedbackEnergy.empty())
    {
        int unitIdx = 0; unitSequence::beginSingle();   // C568
        for (const auto& udict : units)
        {
            auto wires = resolveEnergyInputs(udict, units, unitKpis_);
            for (auto& w : wires) energyWires_.push_back(std::move(w));
            runUnit(udict, streams_, unitKpis_, unitKpiUnits_, unitResiduals_, unitProfiles_, unitParts_, unitHeadlines_, unitClosures_, unitJacobianAudits_,
                    declaredInteriors_,
                    thermoFor(udict->lookupWord("name"), udict, thermo),
                    solverDict_, reactionsDict_, dryingKineticsDict_, crystallisationDict_,
                    sizeGridDict_, verbosity, unitIdx++, /*quiet=*/false,
                    companionsOf(udict->lookupWord("name")));
        }
        // Solution-directory tap for a TEAR-FREE flowsheet: there is no recycle
        // loop, so the single pass IS the converged answer --- emit it as the
        // lone instant 0 (pseudo-time 0, residual 0, converged).  This makes a
        // feed-forward branch (e.g. CONCENTRATION run standalone: a double-effect
        // evaporator + crystalliser, no recycle) write its own instant in place,
        // exactly like a recycle case writes its march.  Empty `tears` => no
        // tear flags, the per-branch bucketing still applies.
        if (onInstant_)
            onInstant_(0, "singlePass", 0.0, /*mass=*/0.0, /*energy=*/0.0,
                       /*converged=*/true, streams_, tears, topology_);
    }
    // ===================  Recycle outer loop  ===========================
    else
    {
        // Recycle numerics live in solverDict (clean home), flowsheetDict as a
        // fallback for un-migrated cases.
        auto recScalar = [&](const char* k, scalar def) {
            if (solverDict_ && solverDict_->found(k)) return solverDict_->lookupScalar(k);
            return dict->lookupScalarOrDefault(k, def);
        };
        auto recWord = [&](const char* k, const std::string& def) {
            if (solverDict_ && solverDict_->found(k)) return solverDict_->lookupWord(k);
            return dict->lookupWordOrDefault(k, def);
        };
        const int    maxOuter = static_cast<int>(recScalar("recycleMaxIter", 100));
        const scalar tearTol  = recScalar("recycleTol", 1.0e-5);
        // Default to Newton-on-tears; `recycleSolver Wegstein;` keeps
        // the fixed-point accelerator.  Both converge to the same tear
        // solution (the recycle fixed point is unique).
        std::string recSolver = recWord("recycleSolver", "Newton");
        // An energy heat-link feedback is a scalar fixed-point -> converge it
        // by Wegstein successive substitution (the Newton-on-tears step is for
        // material recycle Jacobians).  Wegstein handles any material tears too.
        if (!feedbackEnergy.empty() && recSolver != "Wegstein"
            && recSolver != "directSubstitution")
        {
            std::cout << "  (energy heat-link feedback present -> Wegstein successive substitution)\n";
            recSolver = "Wegstein";
        }

        //  The selector was a two-way if whose ELSE took any other word as
        //  Newton; a misspelt solver ran the default in silence.  Refuse.
        const bool recDE     = (recSolver == "DominantEigenvalue");
        const bool recDirect = (recSolver == "directSubstitution");
        if (recSolver != "Newton" && recSolver != "Wegstein" && !recDE && !recDirect)
            throw std::runtime_error(
                "recycleSolver '" + recSolver + "' is not known.  Accepted: "
                "Newton, Wegstein, DominantEigenvalue, directSubstitution.");
        //  A TEAR THAT CARRIES A SIZE DISTRIBUTION IS NOT NEWTON'S (C361
        //  slice 3).  packTears/unpackTears put the class flows of a gridded
        //  tear into the vector the fixed-point loop below iterates; the
        //  Newton-on-tears step differentiates the FLUID block alone, so on a
        //  dry solids recycle (F = 0) it has no variable to perturb ("no
        //  feasible perturbation for variable 0": measured on circuit01) and
        //  could only ever converge on the fluid.  Refuse by name, before
        //  solving, rather than let that path exist.
        if (recSolver == "Newton")
            for (const auto& tn : tears)
            {
                auto it = streams_.find(tn);
                if (it != streams_.end() && it->second.psd.onGrid())
                    throw std::runtime_error(
                        "recycleSolver Newton cannot converge tear '" + tn + "': it "
                        "carries a particle-size distribution on the case's size "
                        "grid, whose class flows only the fixed-point loop iterates "
                        "(the Newton step differentiates the fluid block, and a dry "
                        "solids recycle has none).  Declare `recycleSolver "
                        "directSubstitution;` or `recycleSolver Wegstein;` (the "
                        "solvers that carry the class flows; DominantEigenvalue runs "
                        "the same loop).");
            }
        //  THE RELAXATION RUNG (DEV.md 4c C246 (2)): the fixed factor w of
        //  x+ = (1 - w) x + w G(x), 0 < w <= 1, the OpenFOAM `relaxationFactors`
        //  idea on the tear loop.  It belongs to direct substitution only:
        //  Wegstein chooses its own factor (w = 1 - q) per variable and Newton
        //  needs none, so declaring it beside either would be a number the
        //  engine never reads -- refused by name.  Default 1 = plain
        //  substitution, i.e. today's behaviour.
        //  THE TEAR JACOBIAN (C587 S-C1).  `recycleJacobian` finiteDifference
        //  (the default: Newton differentiates whole loop sweeps),
        //  `chain` (the chain product of the units' own sensitivities,
        //  audited against the finite differences once) or `chainUnaudited`
        //  (the same, the audit skipped).  Newton's alone: refused beside
        //  another solver, never a number nobody reads.
        const bool recJacDeclared = (solverDict_ && solverDict_->found("recycleJacobian"))
                                 || dict->found("recycleJacobian");
        const std::string recJac = recWord("recycleJacobian", "finiteDifference");
        if (recJacDeclared)
        {
            if (recJac != "finiteDifference" && recJac != "chain" && recJac != "chainUnaudited")
                throw std::runtime_error("recycleJacobian '" + recJac + "' is not known."
                    "  Accepted: finiteDifference, chain, chainUnaudited.");
            if (recSolver != "Newton")
                throw std::runtime_error("recycleJacobian is declared but recycleSolver is '"
                    + recSolver + "': the tear Jacobian belongs to `recycleSolver Newton;` only.");
        }
        scalar recRelax = 1.0;
        {
            const bool declared = (solverDict_ && solverDict_->found("recycleRelaxation"))
                               || dict->found("recycleRelaxation");
            if (declared)
            {
                recRelax = recScalar("recycleRelaxation", 1.0);
                if (!recDirect)
                    throw std::runtime_error(
                        "recycleRelaxation is declared but recycleSolver is '"
                        + recSolver + "': the fixed relaxation factor belongs to"
                        " `recycleSolver directSubstitution;` only (Wegstein"
                        " picks its own factor, w = 1 - q; Newton uses none).");
                if (!(recRelax > 0.0 && recRelax <= 1.0))
                    throw std::runtime_error(
                        "recycleRelaxation must lie in (0, 1] (x+ = (1-w) x +"
                        " w G(x); w > 1 over-relaxes and 0 never moves); got "
                        + std::to_string(recRelax) + ".");
                if (verbosity >= 1)
                    std::cout << "  [aid] recycle relaxation w = " << recRelax
                              << " (system/solverDict recycleRelaxation): x+ = (1-w) x + w G(x)\n";
            }
        }

        // One SM sweep through every unit (quiet during iteration).
        g_trialPressureClamps = 0;
        g_trialPressureFirst.clear();
        auto sweep = [&](bool quiet)
        {
            energyWires_.clear(); unitSequence::beginSweep(quiet);   // re-accumulate per sweep; C568
            int unitIdx = 0;
            for (const auto& udict : units)
            {
                auto wires = resolveEnergyInputs(udict, units, unitKpis_);
                for (auto& w : wires) energyWires_.push_back(std::move(w));
                runUnit(udict, streams_, unitKpis_, unitKpiUnits_, unitResiduals_, unitProfiles_, unitParts_, unitHeadlines_, unitClosures_, unitJacobianAudits_,
                        declaredInteriors_,
                        thermoFor(udict->lookupWord("name"), udict, thermo),
                        solverDict_, reactionsDict_, dryingKineticsDict_, crystallisationDict_,
                        sizeGridDict_, verbosity, unitIdx++, quiet,
                        companionsOf(udict->lookupWord("name")));
            }
        };

        // ---- Feed-normalisers for the physical residual plot --------------
        //  Computed ONCE from the frozen feeds (tears excluded), used to turn
        //  each iteration's tear mass/energy mismatch into a dimensionless,
        //  plant-relative residual.  Computed whenever there is a recycle loop:
        //  the GLOBAL mass / energy closure residuals are accumulated every
        //  outer iteration (globalMassResiduals_ / globalEnergyResiduals_) so
        //  the GUI convergence plot can draw them WITHOUT the solution-directory
        //  writer being installed -- the same physical residual the CLI plot
        //  reads from residuals.dat.  The cost is one tear-stream enthalpy/mass
        //  comparison per outer iteration (no extra sweep).
        const std::set<std::string> feedTearSet(tears.begin(), tears.end());
        const FeedScales feedScales =
            computeFeedScales(streams_, topology_, feedTearSet, thermo);

        // ---- Solution-directory: restart + seed (opt-in, default off) ----
        //  The hooks are empty unless main.cpp installed them (solutionControl
        //  write true;).  When empty, this whole block is two null-tests ---
        //  zero behavioural change, byte-identical stdout.
        //
        //  Restart FIRST (reseeds the tear streams from solution/latest/streamFaces
        //  and resets the acceleration history --- it is NOT restored; the
        //  recycle fixed point is unique to topology+feeds, so we converge to
        //  the SAME answer along a possibly different path), then write 0/ as
        //  the seed reflecting the (possibly resumed) tear state.
        int itBase = 0;   // iteration offset; >0 after a restart
        if (onRestart_)
        {
            const int resumed = onRestart_(streams_, tears);
            if (resumed >= 0)
            {
                // The restart hook (restartFromLatest) has ALREADY announced
                // the truthful reseed count / any missing tears; here we only
                // state the bookkeeping it can't know (history reset + base).
                itBase = resumed;
                std::cout << "  RESTART from instant " << resumed
                          << " -- acceleration history reset; iteration count"
                             " resumes at " << resumed << ".\n";
            }
        }
        if (onInstant_)
            onInstant_(itBase, "seed", 0.0, /*mass=*/0.0, /*energy=*/0.0,
                       false, streams_, tears, topology_);

        // Final-instant state, set by whichever branch runs, emitted after the
        // final logged sweep (the converged answer == the canonical result).
        bool        finalConverged = false;
        scalar      finalResidual  = 0.0;
        int         finalIteration = itBase;
        int         finalIterations = 0;   // solver iterations ("converged in N"); finalIteration is the INSTANT, N + 1
        const char* finalSolver    = "recycle";

        //  PRESSURE IS A TEAR VARIABLE (DEV.md 4c C186 (5), record
        //  docs/design/a-tear-has-a-pressure.md).  A loop whose units drop
        //  the pressure and nothing in it sets one (a mixer takes the lowest
        //  inlet P, a pipe drops it, a splitter returns it) has NO
        //  pressure-consistent steady state: each pass returns a lower P than
        //  it was handed.  P rides in the tear vector, so the test sees it;
        //  when the loop does not converge this names every tear whose
        //  pressure is the reason, with the assumed and the returned value.
        //  `stride` = variables per tear; P is the last of them.
        auto namePressureFailures = [&](const sVector& assumed,
                                        const sVector& returned,
                                        std::size_t stride, scalar toBar)
        {
            for (std::size_t ti = 0; ti < tears.size(); ++ti)
            {
                const std::size_t k = ti * stride + stride - 1;
                if (k >= assumed.size() || k >= returned.size()) break;
                const scalar rel = std::abs(returned[k] - assumed[k]) * toBar
                                 / std::max(std::abs(assumed[k]) * toBar, 1.0);
                if (rel > tearTol)
                {
                    std::ostringstream m;
                    m << "tear '" << tears[ti] << "': the loop does not close"
                      << " on PRESSURE -- it is handed " << std::fixed
                      << std::setprecision(4) << assumed[k] * toBar
                      << " bar and returns " << returned[k] * toBar
                      << " bar (relative change " << std::scientific
                      << std::setprecision(2) << rel << ").  A recycle with a"
                      << " pressure drop and nothing in the loop that sets a"
                      << " pressure (a pump, compressor or valve to a fixed P)"
                      << " has no pressure-consistent steady state; the"
                      << " answer is refused, not reported as converged.";
                    std::cout << "  [recycle] " << m.str() << "\n";
                    std::cerr << "[recycle] " << m.str() << "\n";
                    AdvisoryLog::instance().add("recycle", "error",
                        "tear '" + tears[ti] + "'", m.str());
                }
            }
        };

        //  EXACT TEAR RESTART (opt-in, `--restart-tears`; io/RestartTears.H): a
        //  trusted record seeds the tears bit for bit and the iteration is
        //  skipped; the final pass below is then the whole solve.
        tearRestartApplied_ = false;
        std::string restartSolverName;
        if (tearRestart_)
        {
            const std::string why = restartTears::seed(*tearRestart_, tears, streams_, bool(onInstant_));
            if (!why.empty())
                std::cout << "[restart] the record is not used: " << why << " -- the full recycle solve runs.\n";
            else
            {
                tearRestartApplied_ = true;
                restartSolverName = tearRestart_->solver;
                finalConverged = tearRestart_->converged;  finalResidual = tearRestart_->residual;
                finalIteration = tearRestart_->iteration;  finalSolver = restartSolverName.c_str();
                finalIterations = tearRestart_->iterations;
                tearRestartSkipped_ = finalIterations;
                std::cout << "Recycle restart: " << tears.size() << " tear stream(s) seeded bit for bit from a converged"
                             " run's record (the tears are the exact values it entered its last pass with; the"
                             " non-tear unit state and fields such as carried quantities, speciation and enthalpies"
                             " come from 0/, as in any run).  Build, inputs, package and catalogue files verified;"
                             " its " << finalIterations << " " << restartSolverName << " iteration(s) are skipped, and"
                             " the final pass checks that the record is a fixed point of these inputs.\n";
            }
        }
        if (tearRestartApplied_) {}
        else if (recSolver == "Wegstein" || recDE || recDirect)
        {
            const std::string accName = recDE ? "DominantEigenvalue"
                                      : recDirect ? "DirectSubstitution" : "Wegstein";
            std::cout << "Recycle outer loop (" << accName << " over "
                      << tears.size() << " tear stream(s)):\n"
                      << "   it    |Δtear|2     |F_tear|                      γ-info\n"
                      << "  ----  -----------  ----------\n";
            const scalar qmin = recScalar("recycleWegsteinQmin", -1.0);
            const scalar qmax = recScalar("recycleWegsteinQmax",  0.0);
            //  qmin > qmax would reach std::clamp(lo > hi), undefined behaviour:
            //  refused by name.  A non-default bound is announced (C453).
            if (qmin > qmax)
                throw std::runtime_error(
                    "recycleWegsteinQmin (" + std::to_string(qmin)
                    + ") exceeds recycleWegsteinQmax (" + std::to_string(qmax)
                    + "): the Wegstein factor q is clamped to [qmin, qmax], so"
                    " qmin must not exceed qmax (defaults -1 and 0).");
            if (recSolver == "Wegstein" && verbosity >= 1
                && (qmin != -1.0 || qmax != 0.0))
                std::cout << "  [aid] Wegstein q clamped to [" << qmin << ", " << qmax
                          << "] (system/solverDict recycleWegsteinQmin/Qmax; default [-1, 0])\n";
            sVector x = packTears(tears, streams_);
            solver::Wegstein accel(x.size(), qmin, qmax);
            //  A tear's pressure entry (bar, the last of its [F, z.., T, P] block) cannot be
            //  negative at a fixed point: the accelerator withholds a step toward one
            //  (solver/Wegstein.H; C390 sweep fix).
            std::vector<char> positiveEntries(x.size(), 0);
            {
                const std::size_t stride = thermo.n() + 3;
                for (std::size_t t = 0; t < tears.size(); ++t)
                    if ((t + 1) * stride <= positiveEntries.size())
                        positiveEntries[t * stride + stride - 1] = 1;
            }
            accel.setPositiveEntries(positiveEntries);
            //  THE CLAMP IS COUNTED, NEVER SILENT (C22).  Per tear (the last bucket is the
            //  solids grid appended after the [F, z.., T, P] blocks): the secants formed and
            //  how many were cut UP to qMin or DOWN to qMax, over the whole loop.
            const std::size_t tearStride = thermo.n() + 3;
            std::vector<long> clUpd(tears.size() + 1, 0), clLo(tears.size() + 1, 0),
                              clHi(tears.size() + 1, 0);
            //  Dominant-eigenvalue aid (opt-in): the paper's method (Orbach &
            //  Crowe 1971, derived in solver/DominantEigenvalue.H); every
            //  number is declared in solverDict and a defaulted one is
            //  ANNOUNCED as such.
            std::unique_ptr<solver::FixedPointAccelerator> deAccel;
            solver::DominantEigenvalueOptions deOpts;
            if (recDE)
            {
                auto isDefault = [&](const char* k) {
                    return !(solverDict_ && solverDict_->found(k));
                };
                solver::DominantEigenvalueOptions& o = deOpts;
                o.lambdaMax = recScalar("recycleDELambdaMax", o.lambdaMax);
                o.minCosine = recScalar("recycleDEMinCosine", o.minCosine);
                o.lambdaTol = recScalar("recycleDELambdaTol", o.lambdaTol);
                o.alpha     = recScalar("recycleDEDamping",   o.alpha);
                if (!(o.alpha > 0.0 && o.alpha <= 1.0))
                    throw std::runtime_error("recycleDEDamping must lie in (0, 1] (Orbach & Crowe Eq 18); got "
                                             + std::to_string(o.alpha) + ".");
                if (!(o.lambdaMax > 0.0 && o.lambdaMax < 1.0))
                    throw std::runtime_error("recycleDELambdaMax must lie in (0, 1) (Orbach & Crowe Eq 11); got "
                                             + std::to_string(o.lambdaMax) + ".");
                deAccel = solver::FixedPointAccelerator::New("DominantEigenvalue", x.size(), o);
                std::cout << "  [aid] dominant-eigenvalue method (Orbach & Crowe 1971): lambda = ||dX_n||/||dX_n-1|| (Eq 17); "
                             "move X <- X_n-1 + alpha dX_n/(1-lambda) (Eq 18) once two successive lambda agree within "
                          << o.lambdaTol * 100.0 << " %" << (isDefault("recycleDELambdaTol") ? " (default)" : "")
                          << "; alpha = " << o.alpha << (isDefault("recycleDEDamping") ? " (default)" : "")
                          << "; |lambda| <= " << o.lambdaMax << (isDefault("recycleDELambdaMax") ? " (default)" : "")
                          << ", |cos| >= " << o.minCosine << (isDefault("recycleDEMinCosine") ? " (default)" : "")
                          << "; at least three iterations between moves; a refused move falls back to direct substitution, announced.\n";
            }
            // Energy-tear values ride via unitKpis_ (plain successive
            // substitution, not accelerated): the column overwrites its duty
            // KPI each sweep, resolveEnergyInputs reads the previous one.
            sVector prevE = energyVec();

            bool converged = false; int outerIt = 0; scalar lastDelta = 0.0;
            //  The last image G(x) a sweep returned, and whether the sweep that
            //  produced it was the one just before: an extrapolated iterate
            //  whose sweep is INFEASIBLE (a unit throws InfeasibleTrial) is a
            //  rejected extrapolation -- direct substitution from that image
            //  stands in, the aid's memory is cleared, and it is counted and
            //  announced.  A seed, or a substitution step, that is itself
            //  infeasible has nothing to fall back on and refuses by name.
            sVector gPrev; bool haveImage = false; int rejectedExtrap = 0;
            for (outerIt = 0; outerIt < maxOuter; ++outerIt)
            {
                // Snapshot the ASSUMED tear streams (pre-sweep) so the physical
                // mass/energy imbalance can compare computed-vs-assumed below.
                // Always taken: the GLOBAL closure residual feeds the GUI plot,
                // not just the (opt-in) solution-directory writer.
                std::map<std::string, ProcessStream> assumedTears;
                for (const auto& t : tears) assumedTears[t] = streams_.at(t);
                try { sweep(/*quiet=*/true); }
                catch (const InfeasibleTrial& e)
                {
                    if (!haveImage)
                    {
                        //  An ACCEPTED pass from the same tear states the
                        //  refusal by name when the reason is a negative
                        //  pressure (the unit, the stream, the drop, the
                        //  remedy); any other reason falls through to ours.
                        sweep(/*quiet=*/false);
                        throw std::runtime_error(
                            std::string("Flowsheet: the recycle ")
                            + (outerIt == 0 ? "seed" : "direct-substitution step")
                            + " is infeasible and there is no earlier iterate"
                              " to fall back on: " + e.what());
                    }
                    ++rejectedExtrap;
                    std::cout << "  " << std::setw(4) << outerIt
                              << "  [rejected extrapolation] " << e.what()
                              << " -- direct substitution from the last image\n";
                    unpackTears(tears, streams_, gPrev, thermo.n(),
                                /*announce=*/false, &streamBounds);
                    x = gPrev;
                    haveImage = false;
                    accel = solver::Wegstein(x.size(), qmin, qmax);
                    accel.setPositiveEntries(positiveEntries);
                    if (recDE)
                        deAccel = solver::FixedPointAccelerator::New(
                            "DominantEigenvalue", x.size(), deOpts);
                    continue;
                }
                sVector gx = packTears(tears, streams_);
                gPrev = gx; haveImage = true;
                lastDelta = normL2(gx, x);
                const TearImbalance imb = computeTearImbalance(
                    assumedTears, streams_, tears, thermo, feedScales);
                globalMassResiduals_.push_back(imb.mass);
                globalEnergyResiduals_.push_back(imb.energy);
                // Energy-tear convergence: RELATIVE (duties are ~1e6 W, so an
                // absolute L2 tol would never trip).
                sVector curE = energyVec();
                bool eConv = true; scalar eRel = 0.0;
                for (std::size_t i = 0; i < curE.size(); ++i)
                {
                    const scalar d = std::abs(curE[i] - prevE[i]) / std::max(1.0, std::abs(curE[i]));
                    if (d > eRel) eRel = d;
                    if (d > tearTol) eConv = false;
                }
                //  `ProcessStream::F` is kmol/s and the column below is
                //  labelled kmol/h -- printed raw, this table was out by a
                //  factor of 3600 for every reader of a converging recycle.
                //  Every other kmol/h print in this file converts (see the
                //  stream table and the plan banner); this one did not.
                scalar Ftear = 0.0;
                for (const auto& t : tears) { Ftear += streams_[t].F * 3600.0; } unitSequence::tearIter(outerIt, lastDelta, tears.size());   // C568
                std::cout << "  " << std::setw(4) << outerIt
                          << "  " << std::scientific << std::setprecision(3) << std::setw(11) << lastDelta
                          << "  " << std::fixed << std::setprecision(4) << std::setw(10) << Ftear << "  kmol/h";
                if (!feedbackEnergy.empty())
                    std::cout << "   |dQ/Q|=" << std::scientific << std::setprecision(2) << eRel;
                std::cout << "\n";
                // Solution-directory tap: streams_ is in the post-sweep state
                // for this outer iteration.  Cadence + final-always are decided
                // by the installed callback (empty => no-op).
                if (onInstant_)
                    onInstant_(itBase + outerIt + 1, (recDirect ? "directSubstitution" : "wegstein"), lastDelta,
                               imb.mass, imb.energy,
                               false, streams_, tears, topology_);
                if (lastDelta < tearTol && eConv) { converged = true; ++outerIt; break; }
                sVector x_next;
                if (recDirect)
                {
                    x_next = x;
                    for (std::size_t i = 0; i < x.size(); ++i)
                        x_next[i] = (1.0 - recRelax) * x[i] + recRelax * gx[i];
                }
                else
                    x_next = deAccel ? deAccel->step(x, gx) : accel.step(x, gx);
                if (recSolver == "Wegstein" && !deAccel)
                {
                    const std::vector<char>& st = accel.lastStatus();
                    std::vector<long> itUpd(tears.size() + 1, 0), itCut(tears.size() + 1, 0);
                    for (std::size_t i = 0; i < st.size(); ++i)
                    {
                        if (st[i] == 0) continue;
                        const std::size_t t = std::min(i / tearStride, tears.size());
                        ++itUpd[t]; ++clUpd[t];
                        if (st[i] == 2) { ++clLo[t]; ++itCut[t]; }
                        if (st[i] == 3) { ++clHi[t]; ++itCut[t]; }
                    }
                    long nCut = 0, nUpd = 0;
                    std::string who;
                    for (std::size_t t = 0; t <= tears.size(); ++t)
                    {
                        nCut += itCut[t]; nUpd += itUpd[t];
                        if (itCut[t] > 0)
                            who += (who.empty() ? "" : ", ")
                                 + (t < tears.size() ? "'" + tears[t] + "'" : std::string("solids grid"))
                                 + " " + std::to_string(itCut[t]) + "/" + std::to_string(itUpd[t]);
                    }
                    if (nCut > 0 && verbosity >= 2)
                        std::cout << "        -> Wegstein q clamped to [" << qmin << ", " << qmax
                                  << "] on " << nCut << " of " << nUpd << " updates (" << who << ")\n";
                }
                if (deAccel && !deAccel->note().empty())
                    std::cout << "        -> " << deAccel->note() << "\n";
                // announce: this is an ACCEPTED extrapolated step, so a clip
                // here is a real event (overshoot), not a silent crutch.
                unpackTears(tears, streams_, x_next, thermo.n(), /*announce=*/true, &streamBounds);
                x = x_next;
                prevE = curE;
            }
            if (recSolver == "Wegstein" && !deAccel && verbosity >= 1)
                for (std::size_t t = 0; t <= tears.size(); ++t)
                    if (clUpd[t] > 0)
                        std::cout << "  [aid] Wegstein q clamped to [" << qmin << ", " << qmax
                                  << "] in " << (clLo[t] + clHi[t]) << " of " << clUpd[t]
                                  << " updates on "
                                  << (t < tears.size() ? "tear '" + tears[t] + "'"
                                                       : std::string("the solids grid"))
                                  << " (" << clLo[t] << " up to qMin, " << clHi[t]
                                  << " down to qMax)\n";
            if (rejectedExtrap > 0)
                std::cout << "  [recycle] " << rejectedExtrap
                          << " extrapolated step(s) met an infeasible sweep and"
                             " were replaced by direct substitution.\n";
            std::cout << "  ----  -----------  ----------\n";
            if (converged)
                std::cout << "Recycle converged in " << outerIt
                          << " " << accName << " iteration(s)  (|Δtear|2 = "
                          << std::scientific << std::setprecision(3) << lastDelta << ").\n";
            else
                std::cout << "WARNING: recycle did NOT converge in " << maxOuter
                          << " iterations (last |Δtear|2 = " << std::scientific << lastDelta << ").\n";
            if (!converged)
            {
                sVector xl = packTears(tears, streams_);
                try
                {
                    sweep(/*quiet=*/true);
                    namePressureFailures(xl, packTears(tears, streams_),
                                         thermo.n() + 3, 1.0);
                }
                catch (const InfeasibleTrial& e)
                {
                    std::cout << "  [recycle] the last iterate has no feasible image: "
                              << e.what() << "\n";
                }
            }
            finalConverged = converged;
            finalResidual  = lastDelta;
            // The converged final instant is a SEPARATE point (its residual is
            // the post-convergence sweep, not the last iterate's), so it takes
            // the NEXT iteration number -- otherwise it collides with the last
            // marched iteration (both would land on the same x and the residual
            // plot shows two values at one iteration / a vertical plunge).
            finalIteration = itBase + outerIt + 1;
            finalIterations = outerIt;
            finalSolver    = recDE ? "dominantEigenvalue"
                           : recDirect ? "directSubstitution" : "wegstein";
        }
        else   // Newton-on-tears  (the EO-flavoured step: r(x) = G(x) − x = 0)
        {
            // Tear variables = per stream the component MOLAR FLOWS F_i and T.
            // These are independent coordinates: the (F, z_i) parametrisation
            // would be redundant (Σz=1) and need re-normalising onto the
            // simplex each step, so we tear on the unconstrained component
            // flows instead.  (Redundancy alone does not make the Jacobian
            // singular -- the surplus direction maps to a benign eigenvalue
            // -1 -- it is just wasteful.)  One residual eval = one SM sweep.
            const std::size_t nc = thermo.n();
            auto packFlow = [&]() -> sVector {
                sVector v;
                for (const auto& name : tears) {
                    const auto& s = streams_.at(name);
                    for (std::size_t i = 0; i < nc; ++i)
                        v.push_back(s.F * (i < s.z.size() ? s.z[i] : 0.0));
                    v.push_back(s.T);
                    v.push_back(s.P);   // pressure is a tear variable (C186 (5))
                }
                return v;
            };
            // `announce` is set ONLY on the final accepted unpack (after the
            // Newton solve), never on the thousands of finite-difference
            // Jacobian probes -- those transient negatives are numerical
            // machinery, not a crutch.  A negative component flow AT the
            // converged solution is the meaningful signal (no-silent-crutch):
            // the spec is giving this tear a non-physical composition.
            auto unpackFlow = [&](const sVector& v, bool announce = false,
                                  bool trial = false) {
                std::size_t off = 0;
                for (const auto& name : tears) {
                    auto& s = streams_.at(name);
                    scalar F = 0.0; std::vector<scalar> Fi(nc);
                    for (std::size_t i = 0; i < nc; ++i) {
                        const scalar raw = v[off++];
                        //  A TRIAL iterate with a negative flow is infeasible,
                        //  not clipped (C245 slice 2, audit H14): the Newton
                        //  shortens the step.  Only the final, announced
                        //  unpack floors.
                        if (trial && raw < 0.0)
                            throw InfeasibleTrial("tear '" + name + "': "
                                + thermo.comp(i).name() + " flow "
                                + std::to_string(raw) + " < 0");
                        if (announce && raw < 0.0)
                            std::cout << "  [bound] tear '" << name << "': "
                                      << thermo.comp(i).name() << " flow "
                                      << std::scientific << std::setprecision(2) << raw
                                      << " floored to 0 at the converged solution"
                                      << " (physical: flow >= 0) -- the spec may be ill-posed\n";
                        Fi[i] = std::max(raw, 0.0); F += Fi[i];
                    }
                    s.F = F;
                    for (std::size_t i = 0; i < nc; ++i) s.z[i] = (F > 0.0) ? Fi[i] / F : 0.0;
                    if (announce && v[off] <= 0.0)
                        std::cout << "  [bound] tear '" << name << "': temperature "
                                  << std::fixed << std::setprecision(2) << v[off]
                                  << " K is non-physical (T > 0) -- check the spec\n";
                    if (trial && !(v[off] > 0.0))
                        throw InfeasibleTrial("tear '" + name
                            + "': temperature " + std::to_string(v[off])
                            + " K <= 0");
                    if (trial && v[off + 1] < 0.0)
                        throw InfeasibleTrial("tear '" + name
                            + "': pressure " + std::to_string(v[off + 1])
                            + " Pa < 0");
                    s.T = v[off++];
                    s.P = v[off++];
                    // Author absolute bounds (after the physical floors).
                    auto bit = streamBounds.find(name);
                    if (bit != streamBounds.end() && bit->second.any)
                        applyStreamBounds(s, bit->second, name, announce);
                }
            };
            sVector x0 = packFlow();
            // Characteristic scales so the residual is RELATIVE: flows by the
            // tear's total flow, T by T.  Without this the absolute tolerance
            // is dominated by the large variables (T ~ 365) and a tiny tear
            // flow converges only loosely (the latent under-convergence the
            // old Wegstein default also had).
            sVector scale(x0.size(), 1.0);
            {
                std::size_t off = 0;
                for (std::size_t t = 0; t < tears.size(); ++t)
                {
                    scalar Ftot = 0.0;
                    for (std::size_t i = 0; i < nc; ++i) Ftot += x0[off + i];
                    Ftot = std::max(Ftot, 1.0e-12);
                    for (std::size_t i = 0; i < nc; ++i) scale[off + i] = Ftot;
                    off += nc;
                    scale[off] = std::max(std::abs(x0[off]), 1.0);   // T
                    off += 1;
                    scale[off] = std::max(std::abs(x0[off]), 1.0);   // P
                    off += 1;
                }
            }
            std::cout << "Recycle outer loop (Newton over " << tears.size()
                      << " tear stream(s), " << x0.size() << " variables):\n"
                      << "   it    |r|2 (relative)  alpha\n"
                         "  ----  -----------  -----\n";
            //  E43 (C585): a BOUNDED effort.  A trial iterate on which a unit
            //  fails is counted; past the budget the solve stops, by name, so
            //  one hopeless point cannot occupy a sweep for minutes.  A count,
            //  never a clock: the same point stops at the same trial on any
            //  machine.  Key `recycleTrialFailureBudget` (default 40).
            const std::size_t trialFailureBudget = static_cast<std::size_t>(
                recScalar("recycleTrialFailureBudget", g_trialFailureBudgetActive ? 40.0 : 1.0e18));
            std::size_t trialFailures = 0;
            std::string lastTrialCause;
            auto budgetStop = [&]() {
                if (trialFailures > trialFailureBudget)
                    throw std::runtime_error(
                        "budget_exhausted: the recycle Newton met "
                        + std::to_string(trialFailures) + " trial tear iterates on which a"
                        " unit failed (budget " + std::to_string(trialFailureBudget)
                        + ", key recycleTrialFailureBudget); last cause: " + lastTrialCause);
            };
            //  FROZEN-AT-ZERO COMPONENTS (proof584 P5).  Empty until a first
            //  Newton fails to probe a zero-seeded component (see the catch
            //  below); then the components the seed holds at exactly zero and
            //  the units cannot carry are held at zero (identity row r = x).
            std::vector<char> frozen;
            auto residual = [&](const sVector& xin) -> sVector {
                sVector x = xin;
                for (std::size_t i = 0; i < frozen.size(); ++i)
                    if (frozen[i]) x[i] = 0.0;
                unpackFlow(x, /*announce=*/false, /*trial=*/true);
                //  A unit that throws on a TRIAL iterate is an infeasible
                //  trial: the Newton shortens the step.  Nothing is swallowed
                //  -- the reason travels in the exception and the final,
                //  accepted sweep below still raises its own error visibly.
                //  Past the budget no unit is run: every further trial is
                //  refused at once (cheap), the Newton ends, and the stop is
                //  reported below by name.
                if (trialFailures > trialFailureBudget)
                    throw InfeasibleTrial("recycle trial-failure budget spent");
                try { if (unitSequence::state().fdActive) { unitSequence::ProbeScope probeScope(xin); sweep(/*quiet=*/true); } else sweep(/*quiet=*/true); }   // C568
                catch (const InfeasibleTrial& e)
                { ++trialFailures; lastTrialCause = e.what(); throw; }
                catch (const std::exception& e)
                {
                    rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
                    ++trialFailures; lastTrialCause = e.what();
                    throw InfeasibleTrial(std::string("a unit failed on a"
                        " trial tear iterate: ") + e.what());
                }
                sVector gx = packFlow();
                sVector r(x.size());
                for (std::size_t i = 0; i < x.size(); ++i)
                    r[i] = (gx[i] - x[i]) / scale[i];   // relative residual
                for (std::size_t i = 0; i < frozen.size(); ++i)
                    if (frozen[i]) r[i] = xin[i] / scale[i];   // identity row
                return r;
            };
            solver::NDOptions ndo;
            ndo.tolerance = tearTol;
            ndo.maxIter   = maxOuter; ndo.onJacobianBegin = [&](const sVector& x) { unitSequence::fdBegin(x); }; ndo.onJacobianEnd = []() { unitSequence::fdEnd(); };   // C568
            //  THE TEAR NEWTON TAKES THE ARMIJO CONTRACT (C245 slice 2): the
            //  residual's own scale is typX, flows and P are boxed at >= 0
            //  (P at a positive floor when it was seeded positive), T at a
            //  tenth of its seed; a negative trial is an InfeasibleTrial.
            {
                constexpr scalar inf = std::numeric_limits<scalar>::infinity();
                ndo.globalisation = solver::Globalisation::armijo;
                ndo.typX  = scale;
                //  `recycleMaxStep f;` (DEV.md 4c C246 (3)): no tear unknown
                //  moves more than f x its own scale in one Newton step --
                //  Newton's honest analogue of a relaxation factor.  Absent =
                //  no cap, as before.
                if ((solverDict_ && solverDict_->found("recycleMaxStep"))
                    || dict->found("recycleMaxStep"))
                {
                    const scalar f = recScalar("recycleMaxStep", 0.0);
                    if (!(f > 0.0))
                        throw std::runtime_error("recycleMaxStep must be > 0"
                            " (a fraction of each tear unknown's scale per"
                            " Newton step); got " + std::to_string(f) + ".");
                    ndo.maxStep.resize(scale.size());
                    for (std::size_t i = 0; i < scale.size(); ++i)
                        ndo.maxStep[i] = f * scale[i];
                    if (verbosity >= 1)
                        std::cout << "  [aid] tear Newton step cap = " << f
                                  << " x scale per unknown (system/solverDict"
                                     " recycleMaxStep)\n";
                }
                ndo.lower.assign(x0.size(), 0.0);
                ndo.upper.assign(x0.size(), inf);
                for (std::size_t t = 0; t < tears.size(); ++t)
                {
                    const std::size_t kT = t * (nc + 2) + nc;
                    ndo.lower[kT]     = 0.1 * std::max(x0[kT], 0.0);
                    ndo.lower[kT + 1] = (x0[kT + 1] > 0.0)
                                      ? std::min(1.0, 0.5 * x0[kT + 1]) : 0.0;
                }
            }
            //  ---- THE CHAIN-PRODUCT TEAR JACOBIAN (C587 S-C1, PROVISIONAL) ----
            //  `recycleJacobian chain;`.  d G / d x is accumulated FORWARD through
            //  one sweep: S[stream] = d(stream's F_i.., T, P) / d x, exactly as the
            //  sweep mutates streams_.  A unit with an analytic view (flash, full-MESH
            //  column) contributes its block d outlet / d inlet; any other unit is
            //  differenced ALONE -- one unit solve per perturbed inlet variable that
            //  moves with x, central -- never the whole loop.  Announced per unit.
            //  Refused to the whole-loop differences, by name, when the loop carries
            //  an energy wire or a unit throws.
            if (recJac != "finiteDifference")
            {
                if (recJac == "chainUnaudited") ndo.denseAudit = false;
                std::set<std::string> chainAnnounced;
                bool chainAuditPending = (recJac == "chain");
                ndo.denseJacobian = [&](const sVector& xin, std::vector<sVector>& J)
                {
                    const bool auditBlocks = chainAuditPending;
                    chainAuditPending = false;
                    const std::size_t m = nc + 2, nx = xin.size();
                    sVector x = xin;
                    for (std::size_t i = 0; i < frozen.size(); ++i)
                        if (frozen[i]) x[i] = 0.0;
                    std::string refusal;
                    try
                    {
                        unpackFlow(x, false, true);
                        using Rows = std::vector<sVector>;
                        std::map<std::string, Rows> S;
                        for (std::size_t t = 0; t < tears.size(); ++t)
                        {
                            Rows r(m, sVector(nx, 0.0));
                            for (std::size_t k = 0; k < m; ++k) r[k][t * m + k] = 1.0;
                            S[tears[t]] = r;
                        }
                        auto vars = [&](const std::string& nm) {
                            const auto& s = streams_.at(nm);
                            sVector v(m);
                            for (std::size_t i = 0; i < nc; ++i)
                                v[i] = s.F * (i < s.z.size() ? s.z[i] : 0.0);
                            v[nc] = s.T; v[nc + 1] = s.P;
                            return v;
                        };
                        auto setVars = [&](const std::string& nm, const sVector& v) {
                            auto& s = streams_.at(nm);
                            scalar F = 0.0;
                            for (std::size_t i = 0; i < nc; ++i) F += v[i];
                            s.F = F;
                            for (std::size_t i = 0; i < nc; ++i) s.z[i] = (F > 0.0) ? v[i] / F : 0.0;
                            s.T = v[nc]; s.P = v[nc + 1];
                        };
                        auto nonzero = [&](const sVector& r) {
                            for (scalar a : r) if (a != 0.0) return true;
                            return false;
                        };
                        energyWires_.clear();
                        analytic::clearChainViews();
                        analytic::setChainRecording(true);
                        int unitIdx = 0; unitSequence::beginProbe();   // C568
                        for (const auto& udict : units)
                        {
                            const std::string uname = udict->lookupWord("name");
                            auto wires = resolveEnergyInputs(udict, units, unitKpis_);
                            if (!wires.empty())
                                throw std::runtime_error("unit '" + uname + "' takes an energy wire");
                            for (auto& w : wires) energyWires_.push_back(std::move(w));
                            std::vector<std::string> ins, outs;
                            if (udict->found("inputs")) ins = udict->lookupWordList("inputs");
                            else if (udict->found("in")) ins.push_back(udict->lookupWord("in"));
                            if (udict->found("outputs")) outs = udict->lookupWordList("outputs");
                            auto runOne = [&]() {
                                runUnit(udict, streams_, unitKpis_, unitKpiUnits_, unitResiduals_, unitProfiles_, unitParts_, unitHeadlines_, unitClosures_, unitJacobianAudits_,
                                        declaredInteriors_,
                                        thermoFor(uname, udict, thermo),
                                        solverDict_, reactionsDict_, dryingKineticsDict_, crystallisationDict_,
                                        sizeGridDict_, verbosity, unitIdx, /*quiet=*/true,
                                        companionsOf(uname));
                            };
                            analytic::clearChainViews();
                            runOne();
                            std::vector<std::string> outsPresent;
                            for (const auto& o : outs) if (streams_.count(o)) outsPresent.push_back(o);
                            std::vector<std::string> live;     // inputs that move with x
                            for (const auto& i : ins)
                            {
                                auto it = S.find(i);
                                if (it == S.end()) continue;
                                bool any = false;
                                for (const auto& r : it->second) if (nonzero(r)) any = true;
                                if (any) live.push_back(i);
                            }
                            std::map<std::string, Rows> Snew;
                            for (const auto& o : outsPresent) Snew[o] = Rows(m, sVector(nx, 0.0));
                            if (live.empty())
                            {
                                for (const auto& o : outsPresent) S[o] = Snew[o];
                                ++unitIdx; continue;
                            }
                            std::shared_ptr<const analytic::ChainView> view;
                            std::string why = "no analytic view";
                            {
                                const auto& cv = analytic::chainViews();
                                auto it = cv.find(uname);
                                if (it != cv.end() && it->second)
                                {
                                    if (!it->second->available) why = it->second->why;
                                    else
                                    {
                                        const auto& v0 = *it->second;
                                        auto vb = std::make_shared<analytic::ChainView>(v0);
                                        if (vb->inStreams.size() == 1 && vb->inStreams[0].empty() && ins.size() == 1)
                                            vb->inStreams[0] = ins[0];
                                        const auto& v = *vb;
                                        bool covers = (v.nComp == nc);
                                        for (const auto& o : outsPresent)
                                            if (std::find(v.outStreams.begin(), v.outStreams.end(), o) == v.outStreams.end()) covers = false;
                                        for (const auto& i : live)
                                            if (std::find(v.inStreams.begin(), v.inStreams.end(), i) == v.inStreams.end()) covers = false;
                                        if (covers) view = vb; else why = "the view does not cover this unit's streams";
                                    }
                                }
                            }
                            //  ONE BLOCK d outlet / d inlet, by name; the
                            //  accumulation is the same whatever made it.
                            auto accumulate = [&](const analytic::ChainView& v)
                            {
                                for (std::size_t ko = 0; ko < v.outStreams.size(); ++ko)
                                {
                                    auto sn = Snew.find(v.outStreams[ko]);
                                    if (sn == Snew.end()) continue;
                                    for (std::size_t a = 0; a < m; ++a)
                                        for (std::size_t ki = 0; ki < v.inStreams.size(); ++ki)
                                        {
                                            auto si = S.find(v.inStreams[ki]);
                                            if (si == S.end()) continue;
                                            for (std::size_t b = 0; b < m; ++b)
                                            {
                                                const scalar l = v.L[ko * m + a][ki * m + b];
                                                if (l == 0.0) continue;
                                                for (std::size_t j = 0; j < nx; ++j)
                                                    sn->second[a][j] += l * si->second[b][j];
                                            }
                                        }
                                }
                            };
                            //  DIFFERENCED ALONE: one unit solve per perturbed inlet
                            //  variable that moves with x (two: central).  The block
                            //  holds only the perturbed columns (`perturbed`).
                            std::vector<std::vector<char>> perturbed;
                            auto differenceAlone = [&]()
                            {
                                auto d = std::make_shared<analytic::ChainView>();
                                d->available = true; d->nComp = nc;
                                d->regime = "differenced alone";
                                d->inStreams = live; d->outStreams = outsPresent;
                                d->L.assign(outsPresent.size() * m, sVector(live.size() * m, 0.0));
                                perturbed.assign(live.size(), std::vector<char>(m, 0));
                                const auto base = streams_;
                                analytic::setChainRecording(false);   // no view is wanted of a probe
                                for (std::size_t ki = 0; ki < live.size(); ++ki)
                                {
                                    const std::string& i = live[ki];
                                    const sVector v0 = vars(i);
                                    scalar Ftot = 0.0;
                                    for (std::size_t q = 0; q < nc; ++q) Ftot += v0[q];
                                    for (std::size_t b = 0; b < m; ++b)
                                    {
                                        if (!nonzero(S[i][b])) continue;
                                        const scalar typ = (b < nc) ? std::max(Ftot, 1.0e-12)
                                                                    : std::max(std::abs(v0[b]), 1.0);
                                        const scalar h = 1.0e-5 * typ;
                                        const bool oneSided = (b < nc) && (v0[b] - h < 0.0);
                                        sVector vp = v0, vm = v0;
                                        vp[b] += h; if (!oneSided) vm[b] -= h;
                                        setVars(i, vp); runOne();
                                        std::vector<sVector> op;
                                        for (const auto& o : outsPresent) op.push_back(vars(o));
                                        streams_ = base;
                                        std::vector<sVector> om;
                                        if (oneSided) { for (const auto& o : outsPresent) om.push_back(vars(o)); }
                                        else
                                        {
                                            setVars(i, vm); runOne();
                                            for (const auto& o : outsPresent) om.push_back(vars(o));
                                            streams_ = base;
                                        }
                                        const scalar den = oneSided ? h : 2.0 * h;
                                        for (std::size_t q = 0; q < outsPresent.size(); ++q)
                                            for (std::size_t a = 0; a < m; ++a)
                                                d->L[q * m + a][ki * m + b] = (op[q][a] - om[q][a]) / den;
                                        perturbed[ki][b] = 1;
                                    }
                                }
                                analytic::setChainRecording(true);
                                return d;
                            };
                            if (view)
                            {
                                if (chainAnnounced.insert(uname).second)
                                    std::cout << "  [recycle] chain Jacobian: unit '" << uname
                                              << "' by its analytic view (" << view->regime << ")\n";
                                //  THE BLOCK AUDIT (`chain`, first Jacobian only): the
                                //  view against the same unit differenced alone, the
                                //  largest |L_view - L_fd| over the perturbed columns,
                                //  relative to the row's largest |L_fd|.  A number,
                                //  never a refusal.
                                if (auditBlocks)
                                {
                                    const auto d = differenceAlone();
                                    scalar mis = 0.0; std::string where;
                                    for (std::size_t q = 0; q < outsPresent.size(); ++q)
                                    {
                                        const auto ko = static_cast<std::size_t>(std::find(view->outStreams.begin(),
                                            view->outStreams.end(), outsPresent[q]) - view->outStreams.begin());
                                        for (std::size_t a = 0; a < m; ++a)
                                        {
                                            scalar rowMax = 0.0;
                                            for (std::size_t c = 0; c < d->L[q * m + a].size(); ++c)
                                                rowMax = std::max(rowMax, std::abs(d->L[q * m + a][c]));
                                            for (std::size_t ki = 0; ki < live.size(); ++ki)
                                            {
                                                const auto kv = static_cast<std::size_t>(std::find(view->inStreams.begin(),
                                                    view->inStreams.end(), live[ki]) - view->inStreams.begin());
                                                for (std::size_t b = 0; b < m; ++b)
                                                {
                                                    if (!perturbed[ki][b]) continue;
                                                    const scalar lv = view->L[ko * m + a][kv * m + b];
                                                    const scalar lf = d->L[q * m + a][ki * m + b];
                                                    const scalar e = rowMax > 0.0 ? std::abs(lv - lf) / rowMax   // relative to the row's largest entry
                                                                                  : std::abs(lv - lf);          // an all-zero row has no scale: absolute
                                                    if (std::abs(lv - lf) > 0.0 && e > mis)
                                                    {
                                                        mis = e;
                                                        where = "d " + outsPresent[q] + "[" + std::to_string(a) + "] / d "
                                                              + live[ki] + "[" + std::to_string(b) + "]: view "
                                                              + std::to_string(lv) + ", differenced " + std::to_string(lf);
                                                    }
                                                }
                                            }
                                        }
                                    }
                                    std::cout << "  [recycle] chain audit: unit '" << uname
                                              << "' view vs differenced alone, max relative mismatch "
                                              << std::scientific << std::setprecision(3) << mis
                                              << std::defaultfloat << (where.empty() ? "" : " (" + where + ")") << "\n";
                                }
                                accumulate(*view);
                            }
                            else
                            {
                                const auto d = differenceAlone();
                                std::size_t cols = 0;
                                for (const auto& pk : perturbed) for (char c : pk) cols += c;
                                accumulate(*d);
                                if (chainAnnounced.insert(uname).second)
                                    std::cout << "  [recycle] chain Jacobian: unit '" << uname
                                              << "' differenced ALONE (" << why << "): "
                                              << cols << " perturbed inlet variable(s) per Jacobian\n";
                            }
                            for (const auto& o : outsPresent) S[o] = Snew[o];
                            ++unitIdx;
                        }
                        analytic::setChainRecording(false);
                        J.assign(nx, sVector(nx, 0.0));
                        for (std::size_t t = 0; t < tears.size(); ++t)
                        {
                            auto it = S.find(tears[t]);
                            if (it == S.end()) throw std::runtime_error("tear '" + tears[t] + "' is produced by no unit");
                            for (std::size_t k = 0; k < m; ++k)
                            {
                                const std::size_t r = t * m + k;
                                for (std::size_t j = 0; j < nx; ++j)
                                    J[r][j] = (it->second[k][j] - (r == j ? 1.0 : 0.0)) / scale[r];
                            }
                        }
                        for (std::size_t i = 0; i < frozen.size(); ++i)
                            if (frozen[i])
                            {
                                for (std::size_t j = 0; j < nx; ++j) { J[i][j] = 0.0; J[j][i] = 0.0; }
                                J[i][i] = 1.0 / scale[i];
                            }
                        return;
                    }
                    catch (const InfeasibleTrial& e) { refusal = e.what(); }
                    catch (const std::exception& e) { refusal = e.what(); }
                    analytic::setChainRecording(false);
                    //  REFUSED: the whole-loop central differences of this step,
                    //  announced (never a silent switch).
                    std::cout << "  [recycle] chain Jacobian refused (" << refusal
                              << "): this step uses whole-loop finite differences\n";
                    J.assign(nx, sVector(nx, 0.0));
                    for (std::size_t j = 0; j < nx; ++j)
                    {
                        const scalar h = 1.0e-6 * std::max(std::abs(xin[j]), scale[j]);
                        sVector xp = xin, xm = xin;
                        xp[j] += h; xm[j] = std::max(xin[j] - h, 0.0);
                        unitSequence::fdBegin(xin); const sVector rp = residual(xp), rm = residual(xm); unitSequence::fdEnd();   // C568
                        for (std::size_t i = 0; i < nx; ++i)
                            J[i][j] = (rp[i] - rm[i]) / (xp[j] - xm[j]);
                    }
                };
            }
            ndo.onIter = [&](const solver::NDTrace& tr) { unitSequence::tearIter(tr.iteration, tr.normF, tears.size());   // C568
                //  alpha = the backtracking factor newtonND applied to the
                //  step taken FROM this iterate (1 = the full Newton step).
                //  Dropped here until 2026-09-27 (DEV.md §5 A3).
                std::cout << "  " << std::setw(4) << tr.iteration
                          << "  " << std::scientific << std::setprecision(3)
                          << std::setw(11) << tr.normF;
                {   // own stream: the console's format state stays as it was
                    std::ostringstream a; a << tr.alpha;
                    std::cout << "  " << a.str() << "\n";
                }
                // GLOBAL closure residual.  `tr.normF` describes the iterate
                // `tr.x`; the last residual call inside newtonND left streams_
                // at a line-search probe, NOT at tr.x.  Re-sync to tr.x (one
                // extra sweep) so the physical mass/energy imbalance compares
                // the ASSUMED tear (tr.x) against its image G(tr.x), matching
                // the reported residual.  Done EVERY outer iteration so the GUI
                // convergence plot has the global curves even when the
                // solution-directory writer is off; the writer (when installed)
                // reuses the same imbalance.
                residual(tr.x);   // place streams_ exactly at G(tr.x)
                // Decode the ASSUMED tear streams from tr.x (same layout as
                // packFlow: per tear, nc component flows, T, P) to measure
                // the physical computed-vs-assumed mass/energy imbalance.
                std::map<std::string, ProcessStream> assumedTears;
                {
                    std::size_t off = 0;
                    for (const auto& name : tears)
                    {
                        ProcessStream a = streams_.at(name);   // template (P, etc.)
                        scalar F = 0.0; std::vector<scalar> Fi(nc);
                        for (std::size_t i = 0; i < nc; ++i)
                        { Fi[i] = std::max(tr.x[off++], 0.0); F += Fi[i]; }
                        a.F = F;
                        a.z.assign(nc, 0.0);
                        for (std::size_t i = 0; i < nc; ++i)
                            a.z[i] = (F > 0.0) ? Fi[i] / F : 0.0;
                        a.T = tr.x[off++];
                        a.P = tr.x[off++];
                        // a.vf carries over from the template (computed) as
                        // the phase proxy; computeTearImbalance recomputes
                        // the enthalpy from (T,P,vf,z) consistently on both
                        // sides, so we need not set a.H here.
                        assumedTears[name] = a;
                    }
                }
                const TearImbalance imb = computeTearImbalance(
                    assumedTears, streams_, tears, thermo, feedScales);
                globalMassResiduals_.push_back(imb.mass);
                globalEnergyResiduals_.push_back(imb.energy);
                // Solution-directory tap (cadence/final decided by the
                // installed callback; empty => no-op).
                if (onInstant_)
                    onInstant_(itBase + tr.iteration + 1, "newtonOnTears",
                               tr.normF, imb.mass, imb.energy,
                               false, streams_, tears, topology_);
            };
            g_unitSolves.clear();
            solver::NDResult res;
            try { res = solver::newtonND(residual, x0, ndo); }
            catch (const InfeasibleTrial& e0)
            {
              bool retried = false;
              try
              {
                //  A component the seed holds at exactly zero cannot be
                //  perturbed upward when a unit refuses it (an absorber's
                //  liquid takes no N2): the Newton then has no probe for that
                //  variable.  It is held at zero, ANNOUNCED, and the Newton is
                //  run again; a seed that omits a component the loop cannot
                //  carry is the right seed (docs/ai/packs/recycles.md 3).
                frozen.assign(x0.size(), 0);
                std::string names;
                for (std::size_t t = 0; t < tears.size(); ++t)
                    for (std::size_t i = 0; i < nc; ++i)
                        if (x0[t * (nc + 2) + i] == 0.0)
                        { frozen[t * (nc + 2) + i] = 1;
                          names += " " + thermo.comp(i).name(); }
                if (names.empty()) { frozen.clear(); throw; }
                std::cout << "  [aid] recycle Newton: a probe of a zero-seeded"
                             " component was refused by a unit; held at zero:"
                          << names << "  (the seed names what the loop carries)\n";
                retried = true;
                res = solver::newtonND(residual, x0, ndo);
              }
              catch (const InfeasibleTrial& e)
              {
                (void) e0; (void) retried;
                budgetStop();
                //  The seed (or every probe around it) is infeasible: refuse
                //  by name.  An ACCEPTED pass from the seed names a negative
                //  pressure in full when that is the reason.
                unpackFlow(x0, /*announce=*/false, /*trial=*/false);
                sweep(/*quiet=*/false);
                throw std::runtime_error(
                    std::string("Flowsheet: the recycle Newton cannot start:"
                                " the seed tear has no feasible neighbourhood: ")
                    + e.what());
              }
            }
            budgetStop();
            unpackFlow(res.x, /*announce=*/true);   // accepted solution: clips here are real
            std::cout << "  ----  -----------\n";
            if (res.converged)
                std::cout << "Recycle converged in " << res.iterations
                          << " Newton iteration(s)  (|r|2 = "
                          << std::scientific << std::setprecision(3) << res.residual << ").\n";
            else
                std::cout << "WARNING: recycle Newton did NOT converge in " << maxOuter
                          << " iterations (last |r|2 = " << std::scientific << res.residual << ").\n";
            if (recJacDeclared)
            {
                std::size_t tot = 0;
                for (const auto& kv : g_unitSolves) tot += kv.second;
                std::cout << "  [recycle] recycleJacobian " << recJac << ": " << tot
                          << " unit solves in the Newton, " << res.jacobianEvals
                          << " residual evaluations in its Jacobians; by unit:";
                for (const auto& kv : g_unitSolves)
                    std::cout << " " << kv.first << "=" << kv.second;
                std::cout << "\n";
                if (recJac == "chain")
                    std::cout << "  [recycle] chain audit: the whole tear Jacobian against the"
                                 " whole-loop finite differences at iteration 0, max relative"
                                 " mismatch " << std::scientific << std::setprecision(3)
                              << res.analyticMismatch << std::defaultfloat << "\n";
            }
            if (!res.converged)
            {
                try
                {
                    residual(res.x);   // streams_ now at G(x)
                    namePressureFailures(res.x, packFlow(), nc + 2, 1.0e-5);
                }
                catch (const InfeasibleTrial& e)
                {
                    std::cout << "  [recycle] the best iterate has no feasible image: "
                              << e.what() << "\n";
                }
            }
            finalConverged = res.converged;
            finalResidual  = res.residual;
            // NEXT iteration number for the converged instant (see the Wegstein
            // branch): the marched iterations wrote itBase+1 .. itBase+iters, so
            // the final converged point is itBase+iters+1 -- never the same x as
            // the last iterate (which caused two values at iteration N / the
            // vertical drop in the residual plot).
            finalIteration = itBase + res.iterations + 1;
            finalIterations = res.iterations;
            finalSolver    = "newtonOnTears";
        }

        // One final pass with full logging (common to both solvers).
        std::cout << "\n----- Final pass with full unit logging -----\n";
        // Snapshot the converged tear streams so the FINAL instant's physical
        // residuals reflect the (near-zero) mismatch of this last sweep.  Taken
        // always: the final point is the converged tail of the GUI plot's
        // global mass/energy curves (and the writer reuses it when installed).
        std::map<std::string, ProcessStream> finalAssumedTears;
        for (const auto& t : tears)
            if (streams_.count(t)) finalAssumedTears[t] = streams_.at(t);
        if (onTearSnapshot_ && !tearRestartApplied_ && finalConverged)
        {
            restartTears::Record rec;   // x_k, what the final sweep below is entered with
            rec.solver = finalSolver; rec.converged = true; rec.residual = finalResidual;
            rec.iteration = finalIteration; rec.iterations = finalIterations; rec.tears = finalAssumedTears;
            onTearSnapshot_(rec);
        }
        sweep(/*quiet=*/false);
        if (tearRestartApplied_)
        {
            //  THE LAST GUARD of a restart (io/RestartTears.H, 3b): the seeded x
            //  against the published outlets G(x), measured as the loop that
            //  wrote the record measured it (Newton: the L2 norm of the
            //  residual relative to the tear's own scales; the fixed-point
            //  family: the L2 norm of the packed tears) and held to the same
            //  tolerance.  A record that is not a fixed point of THESE inputs
            //  (a catalogue record or a data/local file the identity does not
            //  name, a unit reading a file outside the package) is not a
            //  solution: the run is NOT converged and says why.  It is never
            //  re-solved in this process.
            scalar r2 = 0.0;
            if (restartSolverName == "newtonOnTears")
            {
                const std::size_t nc = thermo.n();
                for (const auto& t : tears)
                {
                    const ProcessStream& a = finalAssumedTears.at(t);
                    const ProcessStream& g = streams_.at(t);
                    scalar Ftot = 0.0;
                    std::vector<scalar> xa(nc, 0.0), xg(nc, 0.0);
                    for (std::size_t i = 0; i < nc; ++i)
                    {
                        xa[i] = a.F * (i < a.z.size() ? a.z[i] : 0.0);
                        xg[i] = g.F * (i < g.z.size() ? g.z[i] : 0.0);
                        Ftot += xa[i];
                    }
                    Ftot = std::max(Ftot, 1.0e-12);
                    for (std::size_t i = 0; i < nc; ++i)
                    { const scalar d = (xg[i] - xa[i]) / Ftot; r2 += d * d; }
                    const scalar dT = (g.T - a.T) / std::max(std::abs(a.T), 1.0);
                    const scalar dP = (g.P - a.P) / std::max(std::abs(a.P), 1.0);
                    r2 += dT * dT + dP * dP;
                }
                r2 = std::sqrt(r2);
            }
            else
                r2 = normL2(packTears(tears, finalAssumedTears), packTears(tears, streams_));
            finalResidual = r2;
            const bool fixedPoint = (r2 <= tearTol);
            std::cout << "Recycle restart check: the seeded tears against the final pass's outlets, |r|2 = "
                      << std::scientific << std::setprecision(3) << r2 << (fixedPoint ? " <= " : " > ")
                      << "recycleTol " << tearTol << (fixedPoint ? " -- a fixed point of these inputs.\n" : ".\n");
            if (!fixedPoint)
            {
                finalConverged = false;
                std::ostringstream m;
                m << "the restart record is not a fixed point of these inputs (residual "
                  << std::scientific << std::setprecision(3) << r2 << " > tol " << tearTol
                  << "): a record the engine trusted no longer describes this case (a file the package"
                     " identity does not name, such as data/local or a record a unit reads itself,"
                     " has changed).  The result is NOT converged; run without --restart-tears.";
                std::cout << "  [restart] " << m.str() << "\n";
                std::cerr << "[restart] " << m.str() << "\n";
                AdvisoryLog::instance().add("restart", "error", "recycle restart", m.str());
            }
        }
        if (g_trialPressureClamps > 0)
        {
            //  Not silent: the accepted pass above did NOT meet a negative
            //  pressure (it would have refused), but the iteration did.
            const std::string msg = "trial pressure clamped "
                + std::to_string(g_trialPressureClamps)
                + " time(s) during the recycle iteration (a unit published a"
                  " negative outlet pressure on a trial sweep, which was rejected"
                  " as an infeasible trial -- never replaced by the inlet's"
                  " pressure); the accepted pass did not.  First: "
                + g_trialPressureFirst + ".";
            std::cout << "  [pressure] " << msg << "\n";
            AdvisoryLog::instance().add("pressure", "warning", "recycle solve", msg);
        }
        const TearImbalance finalImb = computeTearImbalance(
            finalAssumedTears, streams_, tears, thermo, feedScales);
        globalMassResiduals_.push_back(finalImb.mass);
        globalEnergyResiduals_.push_back(finalImb.energy);

        // Solution-directory: write the converged final instant (tagged
        // converged true;).  This is the canonical result that feeds the JSON
        // and reports/.  Always written (off-cadence is fine), so a restart
        // and the answer are never confused with a mid-convergence snapshot.
        //
        // R3 (pseudo-time must advance): when the recycle converged in ZERO
        // outer iterations (a restart whose seed was already the fixed point),
        // finalIteration == itBase == the seed instant's number.  Writing the
        // final there would OVERWRITE the seed (remove_all+rename) and `latest`
        // would never advance, so repeated restarts would stall.  Bump the
        // final by one so each restart cleanly advances (and is idempotent).
        if (onInstant_)
        {
            const int finalInstNum =
                (finalIteration == itBase) ? itBase + 1 : finalIteration;
            onInstant_(finalInstNum, finalSolver, finalResidual,
                       finalImb.mass, finalImb.energy,
                       finalConverged, streams_, tears, topology_);
        }

        // Author bounds vs the PHYSICAL converged values (Slice 2): the cage
        // shaped the search; here we check whether the physical solution
        // actually respects the author's cage, and WARN loudly if not.
        for (const auto& t : tears)
        {
            auto it = streamBounds.find(t);
            if (it != streamBounds.end() && it->second.any && streams_.count(t))
                checkBoundsAtSolution(streams_.at(t), it->second, t);
        }

        planConverged = finalConverged;
    }

    // ---- Composite boundary outlets (sectored-layout step 2): alias the chosen
    //      member outputs under the parent's boundary-outlet names, so a
    //      parent (the plant) can cable `<sector>/<outlet>` next. ---------
    for (const auto& [src, alias] : outletAliases)
        // A named-edge outlet's producer output IS the edge name (src == alias):
        // that is the stream IDENTITY, not a boundary rename -- don't mark it as
        // an alias (else the state writer would skip its file).  Only a genuine
        // rename (legacy anonymous: BRINE.halite -> halite) is a boundary alias.
        if (streams_.count(src) && src != alias)
        {
            streams_[alias] = streams_.at(src);
            boundaryAliases_.insert(alias);
            boundaryAliasOf_[alias] = src;
            //  The same fact read the other way round, and it is the one a
            //  REPORT needs: this stream leaves the domain, under the name its
            //  author gave the boundary.  `boundaryAliasOf_` cannot answer it,
            //  because the bare-label pass below fills the SAME map with
            //  sector-level labels a plant never declared (`Cond1`, `Magma`),
            //  and a table drawing those as plant names would invent a
            //  boundary the case does not have.
            boundaryOutletLabelOf_[src] = alias;
        }

    // ---- Reconcile named-edge LABELS with the streams that carry them ----
    //  The 0/ reader seeds every state file under its BARE name (`liquor`), but a
    //  stream PRODUCED inside a sector is written back under its QUALIFIED name
    //  (`BRINE.liquor`) -- the label and the identity part company.  The bare copy
    //  then survives as a fossil of the initial GUESS: harmless to the solve, which
    //  never reads it, and poisonous to the report, which prints it as though it
    //  were the answer.  It stayed invisible only because a plant's 0/ is usually
    //  materialised FROM a converged run, so the fossil happened to equal the
    //  solution.  Perturb the seed and the fossil shows.
    //
    //  Point each label at the stream it names.  Only when the match is
    //  UNAMBIGUOUS (exactly one `<sector>.<label>`); a domain inlet has no producer
    //  and therefore no qualified counterpart, so it is untouched.
    {
        // Candidate bare labels: every base that exactly ONE qualified stream
        // carries.  Two kinds are (re)pointed at the stream they name:
        //   * an EXISTING bare entry -- refreshed in place;
        //   * an ABSENT one -- CREATED, because the author's connection KEY is
        //     the bare edge name (`reactorOut`, not `REACTION.reactorOut`) and
        //     the report + goldens speak the author's vocabulary.  The
        //     topology-first reader seeds by manifest ID only, so without this
        //     the label would exist solely as an accident of the old reader.
        // Either way it is a LABEL (boundaryAliases_), never a second state
        // file -- the canonical manifest skips aliases.
        // A bare name that IS a real graph stream (someone produces or
        // consumes it AS SPELLED) is NEVER a label slot: a top-level `feed`
        // next to a sector-internal `A.feed` is two different streams
        // (forum #87-P0) -- hijacking the real one with a label copy of the
        // qualified twin corrupted the registry.
        std::set<std::string> topoNames;
        for (const auto& fu : topology_)
        {
            for (const auto& i : fu.ins)  topoNames.insert(i);
            for (const auto& o : fu.outs) topoNames.insert(o);
        }
        std::map<std::string, std::pair<std::string,int>> byBase;  // base -> (qualified, hits)
        for (const auto& [other, os] : streams_)
        {
            (void) os;
            const auto dot = other.rfind('.');
            if (dot == std::string::npos) continue;
            auto& e = byBase[other.substr(dot + 1)];
            e.first = other; ++e.second;
        }
        for (const auto& [bare, m] : byBase)
        {
            if (m.second != 1) continue;                      // ambiguous: no label
            if (topoNames.count(bare)) continue;              // a REAL stream, not a label slot
            streams_[bare] = streams_.at(m.first);
            streams_[bare].name = bare;
            boundaryAliases_.insert(bare);       // a label, not a second state file
            boundaryAliasOf_[bare] = m.first;
        }
    }

    // ---- Declared utility circuits: the CONSERVATION half ---------------
    //  Component-wise conservation across the declared pair is NECESSARY and
    //  NOT SUFFICIENT, and it is not a law of utilities -- a cooling tower
    //  with makeup, evaporation, drift and blowdown does not conserve across
    //  two streams and is a real plant.  What a failure contradicts is the
    //  two-stream DECLARATION, and the refusal says so (UtilityCircuit.cpp).
    //
    //  Checked against the CONVERGED state only: a non-converged registry is
    //  not an answer, and refusing a declaration on the strength of one would
    //  accuse the case of something the solver has not finished saying.
    if (!utilityCircuitDecls.empty() && planConverged)
        utilityCircuits::validateConservation(utilityCircuitDecls, streams_,
                                              thermo);

    // ---- THE STATE AN UNPINNED INLET SHOWS IS THE STATE IT MEANS (2026-10-03)
    //
    //  An unpinned (T, P, z) MEANS its own equilibrium (R-E1/R-E2); the first
    //  law has priced it that way since 2026-08-09 and every unit that goes
    //  through `flashState::resolveStreamThermalState` reads it that way.
    //  The stream TABLE and the result JSON did not: they printed `s.vf`, which
    //  for a domain inlet that declares no pin is the struct's default 0.
    //  Measured on flash01 with its (over-specified) `vaporFraction` line
    //  removed: the feed printed vf = 0.000 and H = 37 807 J/mol (1050 kW, a
    //  liquid) while the first law used 1325.78 kW -- 275 kW of disagreement
    //  about one stream between two surfaces of one run -- and the energy
    //  report then accused the feed of an IMPOSSIBLE liquid label, reading
    //  the same default.  Four readers of one stream, two answers.
    //
    //  So, before anything prints: every UNPINNED stream that NO UNIT PRODUCES
    //  (a domain inlet, or an authored state nothing consumes) is resolved
    //  ONCE at its own (T, P, z) through the one home, and `vf` carries that
    //  answer from here on -- to the table, the JSON, the energy report's
    //  label check and its pricing, which then agree by construction.  A
    //  stream a unit PRODUCED already carries that unit's resolved answer (a
    //  re-flash is idempotent, R-E1), and re-resolving it in the GLOBAL world
    //  would overwrite a per-unit thermo world's answer with another world's,
    //  so produced streams are left as their producer left them.  A PINNED
    //  stream is a declaration and is never re-solved (R-E2).  A resolution
    //  the package refuses, or that does not converge, leaves the carried
    //  value and is announced by `equilibriumAt` itself.
    //
    //  WHAT THIS DOES NOT DO.  It does not change what a unit read DURING the
    //  solve: that is layer 2 (resolution in the consuming unit's own world,
    //  stream-state-architecture.md), which the units adopt through
    //  `flashState::resolvedInletVaporFraction` -- every inlet `vf` reader but
    //  the ones DEV.md C33 lists as left, each with its reason (2026-10-04).
    //  This pass is the SURFACE the run shows and the report reads.  Gates:
    //  check_overspecified_stream arm (d), check_inlet_resolution arm (i).
    //  WHICH SEARCH A STREAM'S EQUILIBRIUM MEANS (2026-10-05, DEV.md C35
    //  item 4).  A stream fed to a unit that resolves its inlet with a search
    //  richer than vapour-liquid -- a `phaseSet VLLE` isothermalFlash --
    //  carries that unit's dict from here on, so the resolution below, the H
    //  pass and the energy report all ask the unit's OWN search
    //  (`flashState::consumerRecipe` -> `IsothermalFlash::
    //  inletEquilibriumOptions`, the call the unit makes on its feed).
    //  Stamped after the solve because a produced stream is replaced by its
    //  producer on every pass.  Measured on vlle03 under a datum: the
    //  vapour-liquid search read its feed as ONE liquid where the unit finds
    //  a vapour and two liquids, and the duty charged 186.48 kW to an
    //  identity operation.  ONLY a stream that means its own equilibrium is
    //  stamped: an AUTHORED inlet, or one a three-phase search published.
    //  A heater's or a mixer's outlet keeps the vapour-liquid state its
    //  producer priced (DEV.md C37 item 4, `flashState::
    //  consumerSearchApplies`).
    {
        std::map<std::string, DictPtr> unitDictOf;
        for (const auto& u : units)
            unitDictOf[u->lookupWordOrDefault("name", "")] = u;
        for (const auto& fu : topology_)
        {
            if (fu.type != "isothermalFlash") continue;
            const auto ud = unitDictOf.find(fu.name);
            if (ud == unitDictOf.end()) continue;
            for (const auto& in : fu.ins)
            {
                auto st = streams_.find(in);
                if (st == streams_.end()) continue;
                //  A produced stream keeps its producer's answer unless a
                //  three-phase search published it (DEV.md C37 item 4).
                if (!flashState::consumerSearchApplies(st->second)) continue;
                if (IsothermalFlash::inletEquilibriumOptions(
                        ud->second, thermo, st->second.T, st->second.P,
                        st->second.z))
                    st->second.equilibriumConsumer = ud->second;
            }
        }
    }

    std::map<std::string, FlashSolution> resolvedInlet;   // handed to the H pass below
    {
        std::set<std::string> produced;
        for (const auto& fu : topology_)
            for (const auto& o : fu.outs) produced.insert(o);
        //  A boundary LABEL is not a stream of its own: it is a second NAME
        //  for the stream it points at (`vapor` -> `SEPARATION.vapor`), minted
        //  by the alias passes above under a bare or boundary name that is in
        //  no unit's `outs`.  Resolving it here would re-solve a PRODUCED
        //  stream in the global world -- measured on esterification2sector,
        //  whose NRTL flash vapour (58.9 kmol/h) came back a subcooled
        //  liquid under the global ideal model and was priced 596 kW low as
        //  a product.  A label takes its source's answer, below, and nothing
        //  else.
        for (auto& [nm, s] : streams_)
        {
            if (s.phasePinned || produced.count(nm) || s.F <= 0.0
                || boundaryAliases_.count(nm)) continue;
            const auto recipe = flashState::consumerRecipe(s, thermo);
            //  A discarded split (above every present Tc) leaves this
            //  unpinned stream the one fluid phase it can be: the vapour
            //  leg, as `resolvedInletVaporFraction` reads it (DEV.md 4c C40).
            bool discarded = false;
            auto fs = flashState::equilibriumAt(s.T, s.P, s.z, false, s.vf,
                                                thermo, "stream '" + nm + "'",
                                                "streamState", nullptr,
                                                recipe ? &*recipe : nullptr,
                                                &discarded);
            if (!fs) { if (discarded) s.vf = 1.0; continue; }
            //  The VAPOUR share, whatever the answer's kind: a three-phase
            //  answer's `V_over_F` is its alpha LIQUID fraction.
            s.vf = flashState::vapourFractionOf(*fs);
            resolvedInlet.emplace(nm, *fs);
        }
        //  The label of a resolved inlet carries the inlet's answer (the
        //  label of a produced stream already carries its producer's).
        for (const auto& [alias, src] : boundaryAliasOf_)
        {
            const auto it = resolvedInlet.find(src);
            if (it == resolvedInlet.end() || !streams_.count(alias)) continue;
            streams_.at(alias).vf = streams_.at(src).vf;
            streams_.at(alias).equilibriumConsumer =
                streams_.at(src).equilibriumConsumer;
            resolvedInlet.emplace(alias, it->second);
        }
    }

    // ---- Stream enthalpy (post-solve, formation reference) ----------
    //  Computed BEFORE the summary table is printed (moved here 2026-10-03
    //  from after the utility table, which read none of it), so that the
    //  table, the JSON and the report draw one resolved state.
    // Choupo-native datum: each component contributes from its OWN
    // tabulated rung (standardThermochemistry.referenceState --
    // idealGas / pureLiquid / pureSolid; there is no `phase` key here),
    // applying the right phase transition at 298 K only when the
    // stream's phase differs from the natural one.  This carries the
    // heat of formation: h_out − h_in across a reactor IS the heat of
    // reaction at the reactor T, exactly the energy-balance contract.
    //
    // Crucially this does NOT require a Cp_ig for components that are
    // never gas (sucrose, glucose, NaCl,...).  Their tabulated Hf in
    // the solid phase is used directly; the dissolved-solute path uses
    // Cp_liquid as the sensible heat from 298 K.
    for (auto& [name, s] : streams_)
    {
        try
        {
            // A two-phase stream's enthalpy is the sum of its equilibrium
            // PHASES (the split), not H_stream's blend-by-z over the overall
            // z --- the two differ by the latent heat of separation, which
            // otherwise surfaces as a spurious ~0.4 % energy-balance
            // non-closure on a two-phase feed (its shown H would not match
            // the flash duty's H_in).  Recover the split by flashing at
            // (T,P,z); single-phase streams keep the cheap pure-phase form.
            // ONE enthalpy surface everywhere: the published .H uses the SAME
            // canonical elements-datum form (h_ig − ΔHvap_latent(T)) that the
            // energy-balance report reads (H_stream_formation), so the number
            // the student SEES on the stream and the number that closes the
            // balance are byte-identical -- not two latent models that differ
            // by ∫cpLiq-vs-Watson and silently disagree.
            //
            //  THROUGH THE ONE HOME (2026-10-03).  This block used to call
            //  `solveCore` itself and blend the split by hand -- a third
            //  reader of one state beside `reporting/BalanceMath.H` (which
            //  resolves through `flashState::twoPhaseSplit` and prices through
            //  `hOfState`) and the units.  The two differed exactly where the
            //  one home has learnt something since: a two-phase root above
            //  every present Tc, which the report DISCARDS (2026-09-08) and
            //  this block blended; a resolved precipitate, which the report
            //  moves onto the solid rung (R-E3) and this block priced as
            //  dissolved.  One call now; the JSON's H and the report's H are
            //  the same arithmetic.  An inlet resolved by the pass above hands
            //  its solution on rather than being flashed twice.
            std::optional<FlashSolution> sp;
            if (auto it = resolvedInlet.find(name); it != resolvedInlet.end())
            {
                if (flashState::isSplit(it->second))
                    sp = it->second;
            }
            else if ((s.vf > 1.0e-9 && s.vf < 1.0 - 1.0e-9)
                     || s.equilibriumConsumer
                     //  C1013: a liquid may be two layers on such a package.
                     || (s.vf <= 1.0e-9 && s.F > 0.0
                         && flashState::declaresTwoLiquids(thermo)))
            {
                //  A stream fed to a VLLE unit is resolved with that unit's
                //  search whatever its carried vf, as the energy report
                //  resolves it (`reporting::streamSplit`): one state.
                const auto recipe = flashState::consumerRecipe(s, thermo);
                sp = flashState::twoPhaseSplit(s.T, s.P, s.z, s.phasePinned, s.vf,
                                               thermo, "stream '" + name + "'",
                                               "streamState", nullptr,
                                               recipe ? &*recipe : nullptr);
            }
            s.H = sp ? flashState::hOfState(*sp, s.T, s.P, s.z, thermo)
                     : thermo.H_stream_formation(s.T, s.P, s.vf, s.z);
            s.H_valid = std::isfinite(s.H);
        }
        catch (const std::exception& e)
        {
            rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
            // LOUD fallback (forum 2026-06-28; no silent crutch): a species could
            // not be placed on the formation datum.  Announce it ONCE per distinct
            // cause (the kernel names the species), then fall back to the SENSIBLE
            // datum so the stream enthalpy is VALID and the boundary balance CLOSES
            // -- the missing formation reference cancels in h_out - h_in for a
            // conserved species; only a reacting / crystallising one would be
            // mis-counted, and THAT is exactly what the announcement flags.  Never
            // silent: the user sees the downgrade, never a hidden one.
            if (AdvisoryLog::instance().add("thermo", "warning", "enthalpy-gap", e.what()))
                std::cerr << "[thermo] enthalpy GAP (formation datum): " << e.what()
                          << "\n          -> using the per-natural-phase BLEND for"
                             " this stream (a degraded datum: it drifts from the"
                             " canonical surface and never enters a closed"
                             " balance; fix the species data to close it).\n";
            try { s.H = thermo.H_blendPerNaturalPhase(s.T, s.P, s.vf, s.z); s.H_valid = std::isfinite(s.H); }   // AUTHORIZED-BLEND: announced degraded .H fallback
            catch (const std::exception&) { rethrowHardRefusal(); s.H_valid = false; }
        }
        // Record WHICH present species (if any) have no elements-datum enthalpy
        // -- so a downstream consumer (the energy-balance report, the GUI
        // energy plot) can tell a missing-DATA skip (refuse + name it) from a
        // composition skip (z_i = 0, legitimately silent), instead of seeing a
        // bare H_valid = false and quietly dropping the stream.
        s.H_missing = missingEnthalpyData(s.z, s.s, thermo);
        // Total FLOW enthalpy [kW]: the fluid (F*H) PLUS the crystalline phase
        // (s[] on the solid datum, Σ s[i]*h°(solid,T) -- the SAME leg the energy
        // report's solidH_elements uses).  A solid product (sucrose Powder) keeps
        // its mass in s[], not F*H, so without this the boundary balance is short
        // by the crystal formation enthalpy and the GUI plot does not close.
        try
        {
            scalar solidH = 0.0;            // kW
            for (std::size_t i = 0; i < s.s.size() && i < thermo.n(); ++i)
                if (s.s[i] > 0.0)
                    solidH += s.s[i] * thermo.purePhase(i, "solid").h(s.T);
            s.H_flow_kW = (s.H_valid ? s.F * s.H : 0.0) + solidH;
            s.H_flow_valid = std::isfinite(s.H_flow_kW)
                          && (s.H_valid || solidH != 0.0);
        }
        catch (const std::exception&)
        {
            rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
            s.H_flow_valid = false;
        }
    }

    // ---- Summary -------------------------------------------------------
    std::cout << "\n================  Flowsheet summary  ================\n";
    std::cout << "Final stream table (all registered streams):\n";
    for (const auto& [name, s] : streams_) printStream(s, thermo);
    std::cout << "======================================================\n\n";

    // ---- Utility consumption ---------------------------------
    //  Aggregate by ProcessStream::category.  Streams without a
    //  category are process streams and do not appear in the report.
    //  Multiple streams sharing a category (e.g. two heaters tapping
    //  the same plant header) are summed automatically.
    std::map<std::string, scalar> utilityTotals;
    for (const auto& [name, s] : streams_)
    {
        if (s.category.empty()) continue;
        utilityTotals[s.category] += F_mass(s, thermo);
    }
    if (!utilityTotals.empty())
    {
        std::cout << "================  Utility consumption  ===============\n";
        std::cout << "  category                              kg/s        kg/h\n";
        std::cout << "  -----------------------------------  --------  ----------\n";
        for (const auto& [cat, kg_s] : utilityTotals)
        {
            std::cout << "  " << std::left << std::setw(37) << cat
                      << std::right
                      << std::fixed << std::setprecision(4)
                      << std::setw(8)  << kg_s
                      << std::setw(12) << kg_s * 3600.0 << "\n";
        }
        std::cout << "======================================================\n\n";
    }

    // ---- Stream SPECIATION (post-solve, same posture as the enthalpy) -----
    //  A reactive case's streams should show BOTH bases: the apparent
    //  components that ARE the state, and the species the model resolves in
    //  them.  The producing unit already attaches its own solved speciation to
    //  its liquid outlet -- but that leaves the INLETS blank, and a feed whose
    //  chemistry nobody reports is exactly the stream a student most wants to
    //  compare against.  So every stream that carries a liquid gets one here,
    //  the same way every stream gets an enthalpy here.
    //
    //  It stays REPORT-ONLY.  This does not touch z/F/s -- it decomposes them
    //  -- and the stream file writer verifies the closure on read.
    if (thermo.hasReactiveEquilibrium())
        for (auto& [name, s] : streams_)
        {
            if (s.speciation) continue;         // the unit already solved it
            //  A stream must be essentially ALL LIQUID to carry a block
            //  written here.  All-vapour has no aqueous phase at all; a
            //  TWO-PHASE stream has one, but this pass cannot name it -- it
            //  speciates the material AS IT IS, as a liquid, and does not
            //  flash (deliberately: flashing would describe the liquid that
            //  WOULD FORM, a different material).  So on a 30 %-vapour feed
            //  it produced a block claiming ALL the acid in solution, with
            //  the pH of a fully-liquid stream -- the vapour fraction
            //  changing nothing -- and the closure check waved it through
            //  because both sides used the total.  A report that cannot say
            //  which material it describes does not get written.
            //
            //  (This line was fixed once, in 6328479c, and a later commit
            //  re-applied over a stale tree put the old one back.  The reader
            //  refuses such a file, so the engine was writing output it would
            //  not read -- and no test noticed, because the gate exercised
            //  the READER on a hand-written file.  Case (h) there now runs
            //  the round trip.)
            if (s.vf >= 1e-6) continue;
            try
            {
                //  Speciate the material AS IT IS, as a liquid -- NOT a flash.
                //  Running the flash here would describe the liquid that WOULD
                //  FORM, which is a different material from the one the stream
                //  file carries, and the decomposition would not collapse back
                //  onto it: the closure check caught exactly that on the feed
                //  (2026-07-27).  A report describes the stream in front of it.
                const auto* cfg = thermo.reactiveConfig();
                if (!cfg) continue;
                sVector nApp(thermo.n(), 0.0);
                for (std::size_t i = 0; i < thermo.n() && i < s.z.size(); ++i)
                    nApp[i] = s.F * s.z[i] + (i < s.s.size() ? s.s[i] : 0.0);
                //  ONE pH PER STREAM (C661 C1).  A stream that carries NO
                //  solid is the solution as it stands, supersaturated or
                //  not: it is speciated with no mineral allowed to form,
                //  which is what the membrane module and a properties run
                //  solve for the same totals.  Letting the admitted minerals
                //  precipitate here described the liquid that WOULD FORM:
                //  on the Campo Dalias intake (calcite index +0.45) the
                //  table printed pH 7.43 beside the module's 7.85 and listed
                //  a calcite the stream does not carry.  A stream that DOES
                //  carry a solid keeps the coupled route: its solver
                //  re-decides what is precipitated.
                bool carriesSolid = false;
                for (const auto v : s.s)
                    if (v > 0.0) { carriesSolid = true; break; }
                const auto sr = carriesSolid
                    ? thermo.speciateReactiveAsLiquid(s.T, nApp)
                    : thermo.speciateReactivePlain(s.T, nApp);
                const std::size_t wi = cfg->solventIdx;
                const scalar kgw = (wi < nApp.size())
                    ? nApp[wi] * thermo.comp(wi).MW() : 0.0;
                s.speciation = speciationBlock(thermo, sr, kgw, sr.pH);
                //  WHO ANSWERED.  This pass is the most common producer of
                //  blocks in the corpus and left `origin` blank, so an
                //  empty mark meant two different things: "written before
                //  the spike" and "written here".  It stamps itself, and
                //  says REPORTED rather than SOLVED-BY-A-UNIT: no unit
                //  performed this equilibrium: the reporting pass
                //  speciated the material as it stands.
                if (s.speciation)
                {
                    auto b = std::make_shared<ProcessStream::Speciation>(
                        *s.speciation);
                    b->origin  = "reported:postSolve";
                    b->solvedT = s.T;
                    b->solvedP = s.P;
                    b->equilibriumValidHere = true;   // solved AT this state
                    s.speciation = std::move(b);
                }
            }
            catch (const std::exception&)
            {
                //  A stream the chemistry cannot resolve keeps no speciation.
                //  Silent by design: this is a REPORT, and refusing the whole
                //  run because one stream's decomposition is unavailable would
                //  put a diagnostic in charge of the answer.
            }
        }

    //  ---- The SAME two bases, on the NON-reactive electrolyte path --------
    //
    //  A Pitzer or eNRTL package resolves ions too -- that is what a molality
    //  model IS -- but it carries no equilibrium NETWORK, so the pass above
    //  (guarded by hasReactiveEquilibrium) skipped it entirely.  The result:
    //  every crystalliser and evaporator brine in the corpus reported its
    //  apparent components and NOT ONE ion, while the reactive flashes
    //  reported both.  Same architecture, two behaviours -- and the rule is
    //  the architecture's, not the reactive path's: where the package
    //  resolves ions, the stream shows both bases.
    //
    //  Here the species set comes from COMPLETE DISSOCIATION through each
    //  component's DECLARED bridge (`aqueousMapping`, or the legacy
    //  `dissociatesTo` converted at load) -- never from a name.  It is the
    //  same `m = A n` the basis-rank test validates, so the block closes by
    //  construction rather than by two roundings agreeing.
    //
    //  No pH: there is no H+ network to solve one from, and inventing a
    //  neutral 7 would be a number with no model behind it.  The network
    //  field says `completeDissociation` so a reader can tell this block from
    //  one an equilibrium network produced.
    else
    {
        //  THE PACKAGE MUST RESOLVE IONS -- a declared bridge is not enough.
        //  A molecular gammaPhi package can perfectly well CONTAIN NaCl and
        //  treat it as a lumped solute; its record still declares
        //  `dissociatesTo`, so testing the components alone would have put an
        //  ion decomposition on every stream of the lithium-brine plant,
        //  whose global world is ideal-molecular and whose Pitzer physics
        //  lives in per-unit overrides.  That is inventing chemistry the
        //  world in force does not do.  `hasElectrolyte()` asks the model, not
        //  the substance: it is true exactly when the activity model works in
        //  molality with charges.
        bool anyBridge = false;
        for (std::size_t i = 0; i < thermo.n(); ++i)
            if (thermo.comp(i).hasAqueousMapping()) { anyBridge = true; break; }
        if (anyBridge && thermo.hasElectrolyte())
            for (auto& [name, st] : streams_)
            {
                (void)name;
                if (st.speciation) continue;
                if (st.vf >= 1e-6) continue;      // same rule as above: a
                                                  // part-vapour stream has no
                                                  // nameable aqueous phase here
                std::map<std::string, scalar> flows;   // species -> kmol/s
                bool any = false;
                for (std::size_t i = 0; i < thermo.n() && i < st.z.size(); ++i)
                {
                    //  THE FLUID ONLY.  st.s is the CRYSTAL the crystalliser
                    //  already decided to precipitate, and dissolving it here
                    //  would report a solid as ions in solution -- exactly the
                    //  flash16 error the phase-speciation contract was written
                    //  against (58.9 % of the calcium sat among the aqueous
                    //  species).  The reactive pass may add st.s because its
                    //  solver re-decides what precipitates and moves the
                    //  minerals back out; there is no such solver here, so the
                    //  solid stays where the unit put it.
                    const scalar n_i = st.F * st.z[i];
                    if (n_i == 0.0) continue;
                    const auto& c = thermo.comp(i);
                    if (!c.hasAqueousMapping()) continue;
                    for (const auto& m : c.aqueousMapping())
                    { flows[m.species.key] += m.nu * n_i; any = true; }
                }
                if (!any) continue;
                auto sp = std::make_shared<ProcessStream::Speciation>();
                sp->network  = "completeDissociation";
                sp->basis    = "stoichiometric";
                sp->pH_valid = false;
                for (const auto& [nm, v] : flows) sp->flows.emplace_back(nm, v);
                st.speciation = sp;
            }
    }

    // ---- Model-boundary audit (H conserved, T is the model-dependent readout)
    // Where adjacent units use different thermo models, make the enthalpy the
    // two models disagree about VISIBLE -- it is held, never silently absorbed
    // into a T-nudge.  Refuses across a speciation change.  See energy.md sec.7.
    modelBoundaries_ = computeModelBoundaries(units, streams_,
        [&](const DictPtr& u) -> const ThermoPackage&
        { return thermoFor(u->lookupWord("name"), u, thermo); });
    printModelBoundaries(modelBoundaries_, verbosity);  refuseDatumFlips(modelBoundaries_);   // K1: a datum flip ENDS the run, by name

    // Non-zero on a non-converged recycle: the caller (runSimulation) maps
    // this to result.converged = false, so reports and the converged/ writer
    // are skipped and the process exits 1 -- the WARNING above names the
    // failure; the exit code now agrees with it.
    return planConverged ? 0 : 1;
}

// ===========================================================================
//  choupo-init0 -- materialise 0/ by explicit propagation (arch step 2).
//
//  The author supplies the DOMAIN INLETS (and any cycle-breaking seeds); this
//  pass walks the flat unit list in flow order and writes an initial-state
//  file for every stream the author did not.  The estimates are deliberately
//  naive -- a unit's outputs get its MIXED inlet state with the flow split
//  evenly -- because they are GUESSES the solver will overwrite; what matters
//  is that they exist ON DISK, announced and inspectable, instead of being
//  invented silently in memory.  A stream trapped inside an unseeded recycle
//  cannot be propagated from the feeds (that is only honest on an acyclic
//  graph), so it is a FATAL asking for a seed, never a magic constant.
// ===========================================================================
int Flowsheet::runInit0(const std::vector<DictPtr>&     units,
                        const ThermoPackage&            thermo,
                        int                             verbosity,
                        const std::set<std::string>&    authored,
                        const std::vector<std::string>& tears)
{
    namespace fs = std::filesystem;

    // ---- The flat graph: who consumes / produces each stream --------------
    auto inputsOf = [](const DictPtr& u) {
        std::vector<std::string> in;
        if (u->found("in"))          in.push_back(u->lookupWord("in"));
        else if (u->found("inputs")) in = u->lookupWordList("inputs");
        return in;
    };
    auto outputsOf = [](const DictPtr& u) {
        return u->found("outputs") ? u->lookupWordList("outputs")
                                   : std::vector<std::string>{};
    };

    std::map<std::string, std::string>              producerOf;
    std::map<std::string, std::vector<std::string>> consumersOf;
    //  The sector each unit was STAMPED with at the flatten seam, read off the
    //  same flattened dicts `solve` reads it from -- so the pre-solve world
    //  and the post-solve one file a stream under the same sector.  Nothing
    //  here splits a unit NAME (2026-09-06).
    StreamOwnership::SectorOfUnit sectorOfUnit;
    std::set<std::string> graphStreams;
    for (const auto& u : units)
    {
        const std::string uname = u->lookupWordOrDefault("name", "unit");
        const std::string usec  = u->lookupWordOrDefault("sector", "");
        if (!usec.empty()) sectorOfUnit[uname] = usec;
        for (const auto& si : inputsOf(u))
        {
            graphStreams.insert(si);
            consumersOf[si].push_back(uname);
        }
        for (const auto& so : outputsOf(u))
        {
            graphStreams.insert(so);
            producerOf[so] = uname;
        }
    }
    const bool caseHasSectors = !sectorOfUnit.empty();

    // ---- Where each stream's 0/ file lives: THE ownership rule, in its ONE
    //  home (StreamOwnership::ownershipPath -- D1, forum #55).  This replica
    //  used to re-derive it and got it wrong on its first outing.
    auto pathOf = [&](const std::string& nm) -> fs::path {
        return fs::path("0")
             / StreamOwnership::ownershipPath(nm, producerOf, consumersOf,
                                              sectorOfUnit, caseHasSectors);
    };

    // ---- Every INLET must be authored: it is a boundary spec, not a guess --
    std::vector<std::string> missingInlets;
    for (const auto& nm : graphStreams)
        if (!producerOf.count(nm) && !authored.count(nm))
            missingInlets.push_back(nm);
    if (!missingInlets.empty())
    {
        std::cerr << "\nERROR: choupo-init0: a domain INLET is a boundary "
                     "specification the author must write -- it cannot be "
                     "estimated from nothing:\n";
        for (const auto& m : missingInlets)
            std::cerr << "  MISSING INLET  " << pathOf(m).generic_string()
                      << "  (stream '" << m << "')\n";
        return 1;
    }

    // ---- Propagate: a unit whose inputs are all known estimates its outputs.
    std::set<std::string> known;
    for (const auto& nm : graphStreams)
        if (streams_.count(nm)) known.insert(nm);      // authored + tear seeds

    std::set<std::string> generated;
    std::map<std::string, std::string> noEstimate;   // stream -> producing unit
    bool progress = true;
    while (progress)
    {
        progress = false;
        for (const auto& u : units)
        {
            const auto ins  = inputsOf(u);
            const auto outs = outputsOf(u);
            if (outs.empty()) continue;
            bool ready = true;
            for (const auto& si : ins) if (!known.count(si)) { ready = false; break; }
            if (!ready) continue;
            bool anyUnknown = false;
            for (const auto& so : outs) if (!known.count(so)) { anyUnknown = true; break; }
            if (!anyUnknown) continue;

            // Mixed inlet state: flows add, T flow-weighted, P the lowest inlet.
            //  THE SOLIDS COUNT (DEV.md 4c C208 (1)).  The mix used to read only
            //  the FLUID flow F: a stream carrying nothing but solids (a powder,
            //  the tablets of a tablet plant) has F = 0, so the mix had no flow,
            //  no weight for T and an empty composition, and the file written
            //  was `componentMolarFlows {}` with `T 0 K`, which the run then
            //  refuses.  The solid molar flows s[] are summed beside the fluid
            //  ones and T is weighted by them when no inlet has a fluid flow;
            //  where any inlet carries fluid, T stays the fluid-weighted mean it
            //  always was (so every case with a fluid estimate is unchanged).
            //  An outlet whose inlets carry NO material at all has no honest
            //  state to estimate and is REFUSED below, never written at T 0 K.
            ProcessStream mix;
            mix.z.assign(thermo.n(), 0.0);
            mix.s.assign(thermo.n(), 0.0);
            scalar Tw = 0.0, Pmin = 0.0, Ts = 0.0, Fsolid = 0.0;
            for (const auto& si : ins)
            {
                const auto& st = streams_.at(si);
                for (std::size_t i = 0; i < st.z.size() && i < mix.z.size(); ++i)
                    mix.z[i] += st.F * st.z[i];
                scalar sTot = 0.0;
                for (std::size_t i = 0; i < st.s.size() && i < mix.s.size(); ++i)
                {
                    mix.s[i] += st.s[i];
                    sTot     += st.s[i];
                }
                Tw    += st.F * st.T;
                Ts    += sTot * st.T;
                Fsolid += sTot;
                mix.F += st.F;
                mix.vf += st.F * st.vf;
                Pmin = (Pmin <= 0.0) ? st.P : std::min(Pmin, st.P);
            }
            if (mix.F > 0.0)
            {
                for (auto& zi : mix.z) zi /= mix.F;
                mix.T  = Tw / mix.F;
                mix.vf = std::min(1.0, std::max(0.0, mix.vf / mix.F));
            }
            else if (Fsolid > 0.0)
                mix.T = Ts / Fsolid;        // solids only: their own T
            mix.P = (Pmin > 0.0) ? Pmin : 101325.0;

            if (mix.F <= 0.0 && Fsolid <= 0.0)
            {
                //  Nothing flows in: there is no state to estimate.
                for (const auto& so : outs)
                    if (!known.count(so) && !noEstimate.count(so))
                        noEstimate[so] = u->lookupWordOrDefault("name", "unit");
                continue;
            }

            const scalar nOut = scalar(outs.size());
            const scalar Fout = (outs.empty() ? 0.0 : mix.F / nOut);
            for (const auto& so : outs)
            {
                if (known.count(so)) continue;
                ProcessStream est = mix;
                est.name = so;
                est.F    = Fout;
                for (auto& si : est.s) si /= nOut;
                //  SCREEN THE ESTIMATE THE MOMENT IT EXISTS.  See
                //  screenPermanentGas: the resolver's pass ran long before
                //  this propagation, so without this the files init0 writes
                //  are exactly the ones the screen never reached.
                screenPermanentGas(est, thermo);
                //  UNIT-AWARE COMPOSITION (proof584 P6).  The mix above is
                //  unit-agnostic; an absorber cascade holds the solvent and
                //  the Henry solutes in the liquid and every other component
                //  in the gas (KremserAcceptance), so a seed that carries N2
                //  in the rich liquid is one the unit REFUSES.  Its outlets
                //  (gas, liquid) are re-composed from that rule, announced.
                if (u->lookupWordOrDefault("type", "") == "absorber"
                    && ins.size() == 2 && outs.size() == 2)
                {
                    const ThermoPackage& ut = thermoFor(
                        u->lookupWordOrDefault("name", "unit"), u, thermo);
                    //  (C729 S2: a mixed-solvent Henry group leaves this name
                    //  empty, so no absorber seed is re-composed for it; the
                    //  absorber itself refuses such a package by name.)
                    const std::string& solv = ut.solventName();
                    if (!solv.empty())
                    {
                        const bool isLiquidOut = (so == outs[1]);
                        sVector fl(thermo.n(), 0.0);
                        for (const auto& si : ins)
                        {
                            const auto& st = streams_.at(si);
                            for (std::size_t i = 0; i < fl.size() && i < st.z.size(); ++i)
                            {
                                const bool liq = ut.comp(i).name() == solv
                                    || (ut.comp(i).role() == "solute"
                                        && HenrysLawRegistry::has(ut.comp(i).name(), solv));
                                if (liq == isLiquidOut) fl[i] += st.F * st.z[i];
                            }
                        }
                        scalar tot = 0.0;
                        for (auto f : fl) tot += f;
                        if (tot > 0.0)
                        {
                            est.F = tot;
                            for (std::size_t i = 0; i < fl.size(); ++i) est.z[i] = fl[i] / tot;
                            std::cout << "  [init0] " << so
                                      << ": composed for absorber '"
                                      << u->lookupWordOrDefault("name", "unit")
                                      << "' (liquid = solvent + Henry solutes, gas = the rest;"
                                         " an estimate, not a result)\n";
                        }
                    }
                }
                streams_[so] = est;
                known.insert(so);
                generated.insert(so);
                progress = true;
            }
        }
    }

    // ---- A stream whose producer receives NO material has no state ---------
    //  (DEV.md 4c C208 (1)): the tool used to write it with `T 0 K` and an
    //  empty composition, which the run then refuses.  Refused HERE, by name,
    //  with the one remedy -- write the file by hand.
    {
        std::vector<std::string> unestimable;
        for (const auto& [nm, producer] : noEstimate)
            if (!known.count(nm)) unestimable.push_back(nm + "|" + producer);
        if (!unestimable.empty())
        {
            std::cerr << "\nERROR: choupo-init0: these streams cannot be "
                         "estimated -- every inlet of the unit that produces "
                         "them carries NO material (no fluid flow and no solid "
                         "flow), so there is no flow, composition or "
                         "temperature to propagate.  Writing one anyway would "
                         "be a state at T 0 K, which the run refuses.  Write "
                         "the file yourself:\n";
            for (const auto& e : unestimable)
            {
                const auto bar = e.find('|');
                const std::string nm = e.substr(0, bar);
                std::cerr << "  NO ESTIMATE  " << pathOf(nm).generic_string()
                          << "  (stream '" << nm << "', produced by unit '"
                          << e.substr(bar + 1) << "')\n";
            }
            return 1;
        }
    }

    // ---- Anything still unknown sits inside an unseeded recycle ------------
    std::vector<std::string> stuck;
    for (const auto& nm : graphStreams) if (!known.count(nm)) stuck.push_back(nm);
    if (!stuck.empty())
    {
        std::cerr << "\nERROR: choupo-init0: these streams sit inside a RECYCLE "
                     "the feeds cannot reach (propagation is only honest on an "
                     "acyclic graph).  Break the cycle: declare a tear in "
                     "solverDict `tearStreams ( ... );` (its seed is then "
                     "derived and persisted), or author the file yourself:\n";
        for (const auto& m : stuck)
            std::cerr << "  UNREACHED  " << pathOf(m).generic_string()
                      << "  (stream '" << m << "')\n";
        return 1;
    }

    // ---- Persist: every non-authored state becomes a 0/ file ---------------
    //  A tear the engine auto-seeded is persisted too (arch 2.5: "a tear
    //  carries its seed here").  An authored file is NEVER rewritten; --force
    //  regenerates existing INTERNAL/OUTLET files, never an inlet.
    std::size_t nWritten = 0, nKept = 0;
    for (const auto& nm : graphStreams)
    {
        const bool isInlet = !producerOf.count(nm);
        const fs::path f = pathOf(nm);
        if (authored.count(nm) && !generated.count(nm))
        {
            const bool isTearSeed =
                std::find(tears.begin(), tears.end(), nm) != tears.end();
            if (fs::exists(f)) { ++nKept; continue; }        // authored on disk
            if (!isTearSeed && isInlet) continue;              // legacy inlet: written below
        }
        if (fs::exists(f) && !init0Force_)
        {
            if (verbosity >= 2)
                std::cout << "  [init0] kept      " << f.generic_string()
                          << "  (exists; --force regenerates)\n";
            ++nKept;
            continue;
        }
        if (fs::exists(f) && isInlet) { ++nKept; continue; }  // never touch an inlet
        if (!streams_.count(nm)) continue;

        fs::create_directories(f.parent_path());
        StreamStateIO::writeStreamState(streams_.at(nm), thermo, f);
        {
            std::ofstream app(f, std::ios::app);
            app << "\n// generated by choupo-init0 -- an initial ESTIMATE "
                   "propagated from the authored inlets;\n"
                   "// the solver overwrites it.  Edit freely; "
                   "choupo-init0 never overwrites without --force.\n";
        }
        if (verbosity >= 1)
            std::cout << "  [init0] wrote     " << f.generic_string()
                      << "  (" << (isInlet ? "inlet"
                                 : producerOf.count(nm) && !consumersOf.count(nm)
                                   ? "outlet estimate" : "internal estimate")
                      << ")\n";
        ++nWritten;
    }

    // ---- The INTERIOR half of the state view ------------------------------
    //  A STATE DIRECTORY IS A RESTARTABLE SNAPSHOT, and until today this tool
    //  materialised only the boundary: every stream got a file and every unit
    //  that starts from an interior went on inventing one in code.  A unit
    //  that READS an interior now gets one written for it, under
    //  `0/internalStates/<SECTOR>/<unit>`.
    //
    //  WHAT IS WRITTEN IS THE UNIT'S OWN SEED (the 2026-05-30 rule).  The
    //  profile comes from `UnitOperation::seedInterior`, which the unit builds
    //  with the same function its `solve()` starts from, so materialising it
    //  changes no answer -- it moves a guess that was invisible in C++ onto
    //  disk where the student can read it, edit it and own it.  A unit that
    //  reads no interior gets NO file: a declared field nobody reads is a
    //  comment sitting in the state directory, and the run refuses it.
    std::size_t nInterior = 0, nInteriorKept = 0;
    bool anyReaderWithoutSeed = false;
    {
        std::map<std::string, std::map<std::string, UnitProfile>> seeds;
        std::vector<std::string> couldNotSeed, publishesNoSeed;
        for (const auto& u : units)
        {
            const std::string uname = u->lookupWordOrDefault("name", "unit");
            const std::string utype = u->lookupWordOrDefault("type", "");
            const std::vector<std::string> reads =
                UnitOperation::interiorKindsRead(utype);
            if (reads.empty()) continue;

            try
            {
                std::unique_ptr<UnitOperation> op = UnitOperation::New(utype);
                std::vector<ProcessStream> inputs;
                for (const auto& si : inputsOf(u))
                {
                    auto it = streams_.find(si);
                    if (it == streams_.end())
                        throw std::runtime_error("its input stream '" + si
                            + "' has no state to seed from");
                    inputs.push_back(it->second);
                }
                auto s = op->seedInterior(u, inputs, thermo);
                if (!s.empty()) seeds[uname] = std::move(s);
                //  A UNIT THAT READS ONE AND PUBLISHES NO SEED IS NAMED.
                //  Writing nothing and saying nothing would let this tool's
                //  claim ("the interiors of the units that read one") go
                //  quietly false for a type that has not published its seed
                //  yet -- the silence this whole feature exists to end, one
                //  layer up.
                else
                {
                    publishesNoSeed.push_back("unit '" + uname + "' (" + utype + ")");
                    anyReaderWithoutSeed = true;
                }
            }
            catch (const std::exception& e)
            {
                //  ANNOUNCED, NEVER FATAL.  This tool exists to materialise a
                //  state tree; a unit whose seed cannot be built from what the
                //  case declares still runs (it seeds itself, and says so), so
                //  refusing here would withhold every OTHER file over one
                //  unit's incomplete dict.
                couldNotSeed.push_back(uname + ": " + e.what());
            }
        }
        if (!seeds.empty())
            nInterior = InternalStateIO::writeSeeds(
                "0", topology_, seeds, init0Force_, verbosity, nInteriorKept);
        for (const auto& m : couldNotSeed)
            std::cout << "  [init0] no interior seed for unit '" << m
                      << "' -- the unit will seed itself at run time and say"
                         " so\n";
        for (const auto& m : publishesNoSeed)
            std::cout << "  [init0] " << m << " reads an interior and"
                         " publishes no seed for it -- nothing is written"
                         " (the unit seeds itself in code and announces it;"
                         " a seed invented here would not be the unit's own)\n";
    }

    std::cout << "\n[init0] 0/ materialised: " << graphStreams.size()
              << " graph streams == " << (nWritten + nKept)
              << " state files  (" << nWritten << " written, "
              << nKept << " kept)\n";
    //  SAID EVEN WHEN IT IS ZERO -- and the line counts FILES, because that
    //  is what this tool writes.  Calling them "units that read one" would be
    //  false for the reader that publishes no seed: it reads one, it gets no
    //  file, and it is named on its own line above.  The two zeros mean
    //  different things and the sentence says which.
    std::cout << "[init0] interiors: " << nInterior << " written, "
              << nInteriorKept << " kept"
              << ((nInterior + nInteriorKept) == 0
                    ? (anyReaderWithoutSeed
                         ? " -- the unit(s) named above read one and publish"
                           " no seed yet"
                         : " -- no unit here starts from a declared interior")
                    : "")
              << "\n";
    std::cout << "[init0] no simulation was run -- `choupoSolve` solves from "
                 "this state.\n";
    return 0;
}

// ===========================================================================
//  Sequential-plan validation (the tear/order contract, settled 2026-07-25).
//
//  The solver executes the flattened unit list IN DECLARED ORDER -- it never
//  topologically sorts.  Since the 0/ completeness contract pre-seeds EVERY
//  stream into the registry, a unit that consumes a stream before its
//  producer has run this sweep silently reads the 0/ seed: the historical
//  "input stream not in registry" guard can no longer fire.  Two bug classes
//  share that mechanism -- an undeclared recycle tear, and an acyclic
//  flowsheet whose units are declared out of order -- and both used to
//  produce a WRONG answer with exit 0.
//
//  The contract validated here (it subsumes "graph minus tears is acyclic",
//  and additionally validates the order itself, which is what the solver
//  actually consumes):
//
//    * every material input is (a) a domain inlet, (b) an output of an
//      EARLIER unit, or (c) a declared tear;
//    * every declared tear is a BACKWARD edge that closes a REAL material
//      cycle (a forward tear needs no cut; a backward tear off any cycle is
//      an order mistake being compensated by an artificial iteration).
//
//  Findings are COLLECTED and reported as one list, each remedy-bearing; an
//  order mistake also gets a valid declaration order to paste.  A valid plan
//  with tears ANNOUNCES its cycles and cuts -- the recycle structure is
//  shown, never implicit.
// ===========================================================================
std::vector<std::string> Flowsheet::validateSequentialPlan(
    const std::vector<std::string>& tears,
    int verbosity,
    std::map<std::string, SimulationResult::RecycleLoop>* loopsOut) const
{
    std::vector<std::string> findings;
    const std::size_t n = topology_.size();

    // ---- Plan preconditions: one name per unit, one producer per stream.
    //  (The subsumption argument -- order implies acyclicity -- needs the
    //  single-producer property; a duplicate silently overwrites the first
    //  producer's stream in the registry.)
    std::map<std::string, std::size_t> producerIdx;   // stream -> producing unit
    {
        std::set<std::string> seen;
        for (std::size_t i = 0; i < n; ++i)
        {
            const auto& fu = topology_[i];
            if (!seen.insert(fu.name).second)
                findings.push_back("DUPLICATE unit name '" + fu.name
                    + "' -- unit names key the stream registry, KPIs and"
                      " reports; two units cannot share one name.");
            for (const auto& o : fu.outs)
            {
                auto [it, fresh] = producerIdx.emplace(o, i);
                if (!fresh)
                    findings.push_back("stream '" + o + "' is produced by"
                        " BOTH '" + topology_[it->second].name + "' and '"
                        + fu.name + "' -- the second silently overwrites the"
                        " first; every stream has exactly one producer.");
            }
        }
    }

    // ---- Unit adjacency over ALL material edges (every consumer counts;
    //      the first-consumer map is for file ownership, never for this).
    std::vector<std::set<std::size_t>> adj(n);
    for (std::size_t i = 0; i < n; ++i)
        for (const auto& s : topology_[i].ins)
        {
            auto p = producerIdx.find(s);
            if (p != producerIdx.end()) adj[p->second].insert(i);
        }

    // BFS path from -> to over adj (empty when unreachable).  Used both to
    // decide "does this backward edge close a cycle?" (edge P->C is on a
    // cycle iff C reaches P) and to NAME the cycle in the message.
    auto pathBetween = [&](std::size_t from, std::size_t to)
        -> std::vector<std::size_t>
    {
        std::vector<int> parent(n, -1);
        std::vector<std::size_t> q{from};
        parent[from] = static_cast<int>(from);
        for (std::size_t qi = 0; qi < q.size(); ++qi)
            for (std::size_t w : adj[q[qi]])
                if (parent[w] < 0)
                { parent[w] = static_cast<int>(q[qi]); q.push_back(w); }
        if (from != to && parent[to] < 0) return {};
        std::vector<std::size_t> path;
        for (std::size_t v = to;; v = static_cast<std::size_t>(parent[v]))
        { path.push_back(v); if (v == from) break; }
        std::reverse(path.begin(), path.end());
        return path;
    };
    auto cycleString = [&](const std::vector<std::size_t>& path,
                           const std::string& tearStream)
    {
        // path is consumer..producer; the tear edge closes it back
        std::string s;
        for (std::size_t k = 0; k < path.size(); ++k)
            s += (k ? " -> " : "") + topology_[path[k]].name;
        s += " --" + tearStream + "--> " + topology_[path.front()].name;
        return s;
    };

    // ---- The ordered walk: every non-tear input must already exist -------
    const std::set<std::string> tearSet(tears.begin(), tears.end());
    bool orderMistake = false;
    std::set<std::string> produced;
    for (std::size_t i = 0; i < n; ++i)
    {
        for (const auto& s : topology_[i].ins)
        {
            if (tearSet.count(s)) continue;              // judged below
            auto p = producerIdx.find(s);
            if (p == producerIdx.end()) continue;        // domain inlet
            if (produced.count(s))      continue;        // earlier output
            // BACKWARD edge, undeclared: missing tear (edge on a cycle) or
            // plain declaration-order mistake (edge acyclic).
            const auto cyc = pathBetween(i, p->second);  // consumer ~> producer?
            if (!cyc.empty())
                findings.push_back("MISSING TEAR: stream '" + s
                    + "' closes the material cycle  "
                    + cycleString(cyc, s)
                    + "  but is not declared a tear.  Declare it"
                      " (solverDict: tearStreams ( " + s + " );) and give it"
                      " a 0/ seed (bin/choupo-init0 derives one).");
            else
            {
                findings.push_back("INVALID ORDER: unit '" + topology_[i].name
                    + "' consumes stream '" + s + "' but is declared BEFORE"
                      " its producer '" + topology_[p->second].name
                    + "', and the edge lies on no cycle -- it would silently"
                      " read the 0/ seed instead of the computed stream."
                      "  This is a declaration-order mistake, not a recycle.");
                orderMistake = true;
            }
        }
        for (const auto& o : topology_[i].outs) produced.insert(o);
    }

    // ---- Declared-tear pass: each tear must be a backward edge on a real
    //      cycle.  (Under the order criterion a redundant tear cannot exist:
    //      every backward edge MUST be declared, and a forward one refuses.)
    for (const auto& t : tears)
    {
        auto p = producerIdx.find(t);
        std::vector<std::size_t> consumers;
        for (std::size_t i = 0; i < n; ++i)
            for (const auto& s : topology_[i].ins)
                if (s == t) consumers.push_back(i);
        if (p == producerIdx.end())
        {
            findings.push_back(consumers.empty()
                ? "UNKNOWN TEAR: '" + t + "' is declared a tear but is not a"
                  " stream of this graph (nothing produces or consumes it) --"
                  " check the spelling in tearStreams."
                : "INLET TEAR: '" + t + "' is declared a tear but has no"
                  " producer -- it is a domain INLET, not a recycle; remove"
                  " it from tearStreams.");
            continue;
        }
        if (consumers.empty())
        {
            findings.push_back("UNCONSUMED TEAR: '" + t + "' is declared a"
                " tear but no unit consumes it -- an outlet needs no cut;"
                " remove it from tearStreams.");
            continue;
        }
        // Backward consumers: declared at or before the producer's slot
        // (a unit consuming its own output is a genuine 1-unit cycle).
        std::vector<std::size_t> backward;
        for (auto c : consumers) if (c <= p->second) backward.push_back(c);
        if (backward.empty())
        {
            findings.push_back("FORWARD TEAR: '" + t + "' (producer '"
                + topology_[p->second].name + "') is only consumed AFTER its"
                " producer -- a forward stream needs no cut; remove it from"
                " tearStreams.  (Deliberate lagging of a forward stream would"
                " be a separate, explicit feature, never a tear.)");
            continue;
        }
        bool onCycle = false;
        for (auto c : backward)
            if (!pathBetween(c, p->second).empty()) { onCycle = true; break; }
        //  THE LOOP THIS TEAR CUTS, published (DEV.md 4c C42).  Every unit a
        //  backward consumer reaches that itself reaches the producer is on a
        //  cycle through this edge; a stream is on the loop when its producer
        //  and one of its consumers both are.  The same adjacency the
        //  decision above walked -- this is that finding written down, not a
        //  second detection.
        if (onCycle && loopsOut)
        {
            auto reach = [&](std::size_t from, bool forward)
            {
                std::vector<char> seen(n, 0);
                std::vector<std::size_t> q{from};
                seen[from] = 1;
                for (std::size_t qi = 0; qi < q.size(); ++qi)
                    for (std::size_t w = 0; w < n; ++w)
                    {
                        const bool edge = forward ? adj[q[qi]].count(w) > 0
                                                  : adj[w].count(q[qi]) > 0;
                        if (edge && !seen[w]) { seen[w] = 1; q.push_back(w); }
                    }
                return seen;
            };
            const auto toProducer = reach(p->second, /*forward=*/false);
            std::vector<char> onLoop(n, 0);
            for (auto c : backward)
            {
                const auto fromConsumer = reach(c, /*forward=*/true);
                for (std::size_t u = 0; u < n; ++u)
                    if (fromConsumer[u] && toProducer[u]) onLoop[u] = 1;
            }
            auto& loop = (*loopsOut)[t];
            for (std::size_t u = 0; u < n; ++u)
                if (onLoop[u]) loop.units.push_back(topology_[u].name);
            for (const auto& [s, prod] : producerIdx)
            {
                if (!onLoop[prod]) continue;
                for (std::size_t u = 0; u < n; ++u)
                    if (onLoop[u]
                        && std::find(topology_[u].ins.begin(),
                                     topology_[u].ins.end(), s)
                           != topology_[u].ins.end())
                    { loop.streams.push_back(s); break; }
            }
        }
        if (!onCycle)
        {
            findings.push_back("OFF-CYCLE TEAR: '" + t + "' points backwards"
                " (producer '" + topology_[p->second].name + "' is declared"
                " after consumer '" + topology_[backward.front()].name
                + "') but lies on NO material cycle -- a declaration-order"
                  " mistake compensated by an artificial iteration.  Fix the"
                  " unit order instead of declaring a tear.");
            orderMistake = true;
        }
    }

    // ---- A valid order to paste, when the problem is (also) the order ----
    //  Kahn over the graph MINUS the tear edges, preferring the author's own
    //  declared order among the ready units, so the suggestion is minimal.
    if (orderMistake)
    {
        std::vector<std::set<std::size_t>> fwd(n);
        std::vector<std::size_t> indeg(n, 0);
        for (std::size_t i = 0; i < n; ++i)
            for (const auto& s : topology_[i].ins)
            {
                if (tearSet.count(s)) continue;
                auto p = producerIdx.find(s);
                if (p != producerIdx.end() && p->second != i
                    && fwd[p->second].insert(i).second) ++indeg[i];
            }
        std::vector<std::size_t> order;
        std::set<std::size_t> ready;
        for (std::size_t i = 0; i < n; ++i) if (indeg[i] == 0) ready.insert(i);
        while (!ready.empty())
        {
            const std::size_t v = *ready.begin();   // lowest declared index
            ready.erase(ready.begin());
            order.push_back(v);
            for (auto w : fwd[v]) if (--indeg[w] == 0) ready.insert(w);
        }
        if (order.size() == n)
        {
            std::string s = "A valid declaration order:  ";
            for (std::size_t k = 0; k < order.size(); ++k)
                s += (k ? "  " : "") + topology_[order[k]].name;
            findings.push_back(s);
        }
    }

    // ---- Announce a valid recycle plan (glass-box: the cut is shown) -----
    if (findings.empty() && !tears.empty() && verbosity >= 2)
        for (const auto& t : tears)
        {
            auto p = producerIdx.find(t);
            if (p == producerIdx.end()) continue;
            for (std::size_t i = 0; i < n; ++i)
            {
                const auto& ins = topology_[i].ins;
                if (std::find(ins.begin(), ins.end(), t) == ins.end()
                    || i > p->second) continue;
                const auto cyc = pathBetween(i, p->second);
                if (!cyc.empty())
                    std::cout << "[plan] material recycle: tear '" << t
                              << "' cuts  " << cycleString(cyc, t) << "\n";
                break;
            }
        }

    return findings;
}

// ===========================================================================
//  choupo-lint -- validate the composed case WITHOUT solving it.
//
//  By the time solve() reaches the lint seam, the loud path has already
//  validated the dict grammar, the thermo package (every component resolved),
//  flattening the sectors (all topology cabling), the 0/ COMPLETENESS
//  contract and the tear resolution -- a defect in any of those threw before
//  we got here.  What remains are the checks the regular path only surfaces
//  DURING execution (an unknown unit type errors at that unit's turn) or not
//  at all (duplicate names), plus the topology-inferred stream ROLES, printed
//  so the author can confirm the graph says what they think it says.
//
//  Findings are COLLECTED and reported as ONE list: a lint tool describes
//  the whole state of the case, not just the first defect it meets.
// ===========================================================================
int Flowsheet::runLint(const std::vector<DictPtr>&     units,
                       int                             verbosity,
                       const std::vector<std::string>& tears,
                       const std::vector<std::string>& planFindings)
{
    namespace fs = std::filesystem;
    // The sequential-plan verdict (duplicate names/producers, missing tears,
    // order mistakes) was computed in solve() -- ONE home, shared with the
    // normal run -- and is merged ahead of lint's own findings here.
    std::vector<std::string> findings = planFindings;

    // ---- 0/ presence -------------------------------------------------------
    //  The completeness diff above only runs when a 0/ tree exists; a case
    //  with NO 0/ at all sails past it -- and would fail at the first unit's
    //  "input stream not in registry".  Name the real rule instead.
    if (!fs::exists("0") || !fs::is_directory("0"))
        findings.push_back("no 0/ state directory -- a steady case carries its"
            " COMPLETE initial state in 0/, one file per stream (author the"
            " domain inlets; bin/choupo-init0 materialises the rest).");

    // ---- Unit types + duplicate unit names ---------------------------------
    //  Probe the factory for EVERY flattened unit up front (the regular path
    //  defers this to each unit's execution turn; flattenNode's utility-port
    //  probe deliberately swallows it).  New()'s message lists the available
    //  types, so the finding is remedy-bearing as-is.
    //
    //  A case shipping its own `code/` (bin/buildCode) legitimately declares
    //  types this binary does not carry -- registerUserTypes() only fills in
    //  inside the case-local build.  There an unknown type is a WARNING with
    //  the honest limitation, not a refusal (lint with the buildCode binary
    //  validates those types for real).
    bool hasLocalCode = false;
    if (fs::exists("code") && fs::is_directory("code"))
        for (const auto& e : fs::directory_iterator("code"))
            if (e.path().extension() == ".cpp") { hasLocalCode = true; break; }
    std::size_t nWarnings = 0;
    for (const auto& u : units)
    {
        const std::string uname = u->lookupWordOrDefault("name", "?");
        try { UnitOperation::New(u->lookupWordOrDefault("type", "")); }
        catch (const std::exception& e)
        {
            if (hasLocalCode)
            {
                std::cerr << "WARNING: unit '" << uname << "' has a type not"
                    " in the built-in registry, and this case ships its own"
                    " code/ -- the type is presumably registered by"
                    " bin/buildCode's case-local binary, which this lint"
                    " cannot see.  Lint with that binary to validate it.\n";
                ++nWarnings;
            }
            else
                findings.push_back("unit '" + uname + "': " + e.what());
        }
    }

    // ---- Producer / first-consumer maps (roles print only -- duplicate
    //      producers and names are the sequential-plan validator's job).
    std::map<std::string, std::string> producerOf, firstConsumerOf;
    for (const auto& fu : topology_)
    {
        for (const auto& o : fu.outs)
            producerOf.emplace(o, fu.name);
        for (const auto& i : fu.ins)
            if (!firstConsumerOf.count(i)) firstConsumerOf[i] = fu.name;
    }

    // ---- Stream roles (the topology rule, printed for confirmation) --------
    //  no producer -> INLET; producer + consumer -> INTERNAL; producer only
    //  -> OUTLET (stream-state architecture: role is inferred from topology,
    //  never declared).  A declared tear is flagged on its own line.
    if (verbosity >= 1)
    {
        const std::set<std::string> tearSet(tears.begin(), tears.end());
        std::set<std::string> names;
        for (const auto& fu : topology_)
        {
            for (const auto& i : fu.ins)  names.insert(i);
            for (const auto& o : fu.outs) names.insert(o);
        }
        std::size_t w = 8;
        for (const auto& nm : names) w = std::max(w, nm.size());
        std::cout << "\n[lint] stream roles inferred from the topology"
                     " (no producer -> INLET; producer+consumer -> INTERNAL;"
                     " producer only -> OUTLET):\n";
        std::size_t nIn = 0, nInt = 0, nOut = 0;
        for (const auto& nm : names)
        {
            const bool hasProd = producerOf.count(nm) > 0;
            const bool hasCons = firstConsumerOf.count(nm) > 0;
            const char* role = !hasProd ? "INLET   "
                             : (hasCons ? "INTERNAL" : "OUTLET  ");
            if (!hasProd) ++nIn; else if (hasCons) ++nInt; else ++nOut;
            std::cout << "  " << role << "  " << std::left << std::setw(int(w))
                      << nm << "  "
                      << (hasProd ? producerOf.at(nm) : std::string("(boundary)"))
                      << " -> "
                      << (hasCons ? firstConsumerOf.at(nm) : std::string("(boundary)"))
                      << (tearSet.count(nm) ? "   [declared tear]" : "")
                      << "\n";
        }
        std::cout << "[lint] " << units.size() << " unit(s), " << names.size()
                  << " stream(s): " << nIn << " inlet / " << nInt
                  << " internal / " << nOut << " outlet"
                  << (tears.empty() ? std::string()
                                    : ", " + std::to_string(tears.size())
                                      + " declared tear(s)") << "\n";
    }

    // ---- Verdict -----------------------------------------------------------
    if (!findings.empty())
    {
        std::cerr << "\nERROR: choupo-lint: the case will not run as"
                     " declared:\n";
        for (const auto& f : findings) std::cerr << "  " << f << "\n";
        return 1;
    }
    std::cout << "\n[lint] case OK -- grammar, thermo package, topology,"
                 " 0/ completeness and unit types all check out"
              << (nWarnings == 0 ? std::string(".")
                                 : " (" + std::to_string(nWarnings)
                                   + " warning(s) above -- limits of what this"
                                     " binary can see).")
              << "\n[lint] no simulation was run.\n";
    return 0;
}

// ===========================================================================
//   Named variants of the property dictionary (DEV.md 4c C398, slice (a))
// ===========================================================================
//  Placed at the end of the file so no line a lesson cites above it moved.
void Flowsheet::selectNamedVariants(std::vector<DictPtr>& units,
                                    const ThermoPackage& global)
{
    //  An inline unit of the root writes `thermo <name>;` against the case
    //  system (a folder unit was resolved by flattenNode against its node's).
    for (const auto& u : units)
        if (propertyVariants::selectsByName(u))
            flowsheetVariants::resolve(u, authoredV2_, u->lookupWordOrDefault("name", "?"));

    //  A SUB-BLOCK of a unit's operation that selects a variant (a column's
    //  decanter: VariantSelection.H, subBlockSelectors).  Asked of the unit's
    //  CLASS first: a sub-block no unit reads a package for is refused by name
    //  before anything is resolved or built (UnitOperation::acceptsCompanion).
    //  Then the name resolves against the unit's NODE dictionary (the case
    //  system, or the sector's own), by the same resolve() as the unit itself.
    companions_.clear();
    for (const auto& u : units)
        for (const auto& [bname, b] : flowsheetVariants::subBlockSelectors(u))
        {
            const std::string uname = u->lookupWordOrDefault("name", "?");
            const std::string utype = u->lookupWordOrDefault("type", "");
            if (!UnitOperation::New(utype)->acceptsCompanion(bname))
                throw std::runtime_error(UnitOperation::companionRefusal(utype, uname, bname));
            if (!db_)
                throw std::runtime_error("unit '" + uname + "', `" + bname + " { thermo ...; }`: this"
                    " flowsheet holds no property database, so the variant's package cannot be built;"
                    " the sub-block would silently run on the unit's own package.");
            DictPtr sys = authoredV2_;
            if (u->found("propertyContextBase"))
            {
                const std::string pcb = u->lookupWord("propertyContextBase");
                sys = flowsheetVariants::nodeSystem(
                    flowsheetVariants::nodeDirOf(pcb).value_or(pcb), authoredV2_);
            }
            propertyVariants::refuseInlineFragment(b, "unit '" + uname + "', `" + bname + " { }`");   // C402
            flowsheetVariants::resolve(b, sys, uname + "." + bname);
        }

    //  Which units use each sector dictionary (no world of their own): the
    //  sector's view names them (SA-04).
    contextSelectors_.clear();
    for (const auto& u : units)
    {
        if (!u->found("propertyContextBase")) continue;
        bool ownWorld = false;
        if (u->found("thermo") && std::holds_alternative<DictPtr>(u->entryValue("thermo")))
            for (const auto& k : u->subDict("thermo")->keys())
                if (k == "equilibrium" || k == "caloric" || k == "volumetric"
                    || k == "transport" || k == "pureFluids") { ownWorld = true; break; }
        if (!ownWorld)
            contextSelectors_[u->lookupWord("propertyContextBase")]
                .push_back(u->lookupWordOrDefault("name", "?"));
    }

    //  Who selects which variant -- the view names them all.
    variantSelectors_.clear();
    unitSelectedVariants_.clear();
    std::vector<DictPtr> selecting;
    for (const auto& u : units)
    {
        bool has = false;
        for (const auto& k : u->keys()) if (k == "thermo") { has = true; break; }
        if (!has || !std::holds_alternative<DictPtr>(u->entryValue("thermo"))) continue;
        const DictPtr th = u->subDict("thermo");
        bool named = false;
        for (const auto& k : th->keys()) if (k == propertyVariants::selectedKey()) { named = true; break; }
        if (!named) continue;
        variantSelectors_[th->lookupWord(propertyVariants::selectedKey())]
            .push_back("unit '" + u->lookupWordOrDefault("name", "?") + "'");
        unitSelectedVariants_.insert(th->lookupWord(propertyVariants::selectedKey()));
        selecting.push_back(u);
    }
    //  A SUB-BLOCK ON ITS OWN VARIANT: counted among the variant's selectors
    //  here, built below by the same thermoFor.
    struct SubSelecting { std::string unit, block; DictPtr holder; };
    std::vector<SubSelecting> subSelecting;
    for (const auto& u : units)
        for (const auto& [bname, b] : flowsheetVariants::subBlockSelectors(u))
        {
            const std::string uname = u->lookupWordOrDefault("name", "?");
            const DictPtr th = b->subDict("thermo");
            variantSelectors_[th->lookupWord(propertyVariants::selectedKey())]
                .push_back("`" + bname + " { }` of unit '" + uname + "'");
            auto holder = std::make_shared<Dictionary>(uname + "." + bname);
            holder->insert("name", uname + "." + bname);
            holder->insert("thermo", EntryValue(th));
            if (u->found("propertyContextBase"))
                holder->insert("propertyContextBase", u->entryValue("propertyContextBase"));
            subSelecting.push_back({ uname, bname, holder });
        }
    //  EVERY VARIANT THE RUN USES IS RESOLVED COMPLETE BEFORE ANY CALCULATION
    //  (ruling point 1): each selecting unit's package is built now, by the
    //  one builder, and cached for the solve.
    for (const auto& u : selecting)
    {
        const std::string uname = u->lookupWordOrDefault("name", "?");
        const ThermoPackage& pkg = thermoFor(uname, u, global);
        //  AN EMPTY VARIANT (review row SA-06): a variant that changes nothing
        //  declares no world, so thermoFor hands the unit its base package (the
        //  system's, or its sector's) and printed no view of the variant.  The
        //  view is printed here, on that base, as the property binary does.
        const DictPtr th = u->subDict("thermo");
        bool ownWorld = false;
        for (const auto& k : th->keys())
            if (k != propertyVariants::selectedKey() && k != "binaryPairsBase"
                && k != "activeComponents") { ownWorld = true; break; }
        if (ownWorld || !db_) continue;
        if (u->found("propertyContextBase"))
        {
            std::set<std::string> vis;
            const std::string pcb = u->lookupWord("propertyContextBase");
            printFragmentView(uname, th, resolvePropertyContext(pcb, vis), pkg, pcb);
        }
        else
            printFragmentView(uname, th, authoredV2_, pkg, "constant");
    }
    //  The sub-blocks' packages: built by the same thermoFor (cached in
    //  unitThermo_ for the run under "<unit>.<sub-block>") and kept per unit;
    //  runUnit hands them to the unit instance of each pass (setCompanion).
    for (const auto& s : subSelecting)
        companions_[s.unit].push_back({ s.block,
            &thermoFor(s.unit + "." + s.block, s.holder, global),
            s.holder->subDict("thermo")->lookupWord(propertyVariants::selectedKey()) });
}

void Flowsheet::printFragmentView(const std::string& uname, const DictPtr& fragment,
                                  const DictPtr& merged, const ThermoPackage& pkg,
                                  const std::string& base)
{
    if (base != "constant" && !flowsheetVariants::isRootContext(base, authoredV2_))
        flowsheetVariants::contexts().used.insert(flowsheetVariants::canonicalDir(base));
    if (!thermoAnnounce(2)) return;
    std::string vname;
    for (const auto& k : fragment->keys())
        if (k == propertyVariants::selectedKey()) vname = fragment->lookupWord(k);
    const std::string file = (base == "constant" ? std::string("constant")
                                                 : base) + "/thermoPhysPropDict";
    if (!announceOnce("resolvedView:" + (vname.empty() ? "inline:" + uname
                                                       : "variant:" + vname + "@" + file)))
        return;
    resolvedView::Choice c;
    c.system   = base == "constant" ? std::string("system (constant/thermoPhysPropDict)")
                                    : "system of " + file;
    c.variant  = vname.empty() ? "inline thermo{} of unit '" + uname + "'"
                               : "variants." + vname + " (" + file + ")";
    c.fragment = fragment;
    //  A variant only parts of units selected prices no stream: no boundary.
    c.partOfUnitOnly = !vname.empty() && unitSelectedVariants_.count(vname) == 0;
    //  A SECTOR BASE that `inherits` its parent (review row SA-02): a block
    //  the sector file does not declare came from the parent, and the view
    //  says so -- the same reading printContextView gives the sector itself.
    if (base != "constant" && std::filesystem::exists(file))
    {
        c.localFile = Dictionary::fromFile(file);
        const std::string rel = c.localFile->lookupWordOrDefault("inherits", "");
        c.inherited = rel.empty() ? c.system
                                  : "the parent system, through `inherits \"" + rel + "\"`";
    }
    const std::vector<std::string> by = vname.empty()
        ? std::vector<std::string>{ "unit '" + uname + "'" }
        : variantSelectors_[vname];
    resolvedView::print(std::cout, vname.empty() ? "inline thermo{} of unit '" + uname + "'"
                                                 : "variant '" + vname + "'",
                        pkg, merged, c, by);
}

void Flowsheet::printContextView(const std::string& constantDir, const DictPtr& resolved,
                                 const ThermoPackage& pkg)
{
    //  The root system's own dictionary, reached as a context by a folder
    //  unit of a sectored case, is the system the binary already printed.
    if (flowsheetVariants::isRootContext(constantDir, authoredV2_)) return;
    const std::string dir = flowsheetVariants::canonicalDir(constantDir);
    flowsheetVariants::contexts().used.insert(dir);
    if (!thermoAnnounce(2) || !announceOnce("resolvedView:context:" + dir)) return;
    const std::string file = constantDir + "/thermoPhysPropDict";
    resolvedView::Choice c;
    c.system = "sector dictionary " + file;
    if (std::filesystem::exists(file))
    {
        c.localFile = Dictionary::fromFile(file);
        const std::string rel = c.localFile->lookupWordOrDefault("inherits", "");
        c.inherited = rel.empty() ? c.system
                                  : "the parent system, through `inherits \"" + rel + "\"`";
    }
    //  THE UNITS THAT USE THIS DICTIONARY, by name (review row SA-04): every
    //  unit whose property context is this sector's and that names no world
    //  of its own (selectNamedVariants counts them before the solve).
    std::vector<std::string> by;
    for (const auto& u : contextSelectors_[constantDir]) by.push_back("unit '" + u + "'");
    if (by.empty()) by.push_back("the units of this sector that name no thermo of their own");
    resolvedView::print(std::cout, "sector dictionary " + file, pkg, resolved, c, by);
}


//  A COMPONENT ON AN ASSUMED ENTHALPY DATUM IS CONSERVED, OR THE RUN STOPS
//  (2026-12-26).  Its datum is an identity that cancels only across a unit
//  that neither creates nor consumes it; a unit that did -- a reaction, a
//  dissociation, a speciation -- is refused here, by name, before any
//  balance prices it.  Skipped at once when no component carries one, so
//  no other case computes anything new.
namespace {   // the declaration beside g_trialPressureFirst is in this file's unnamed namespace
void requireAssumedDatumConserved(const DictPtr& udict, const std::vector<std::string>& outputs,
                                  const std::map<std::string,ProcessStream>& streams,
                                  const ThermoPackage& thermo, const std::string& uname,
                                  const std::string& utype)
    {
        std::vector<std::size_t> assumed;
        for (std::size_t i = 0; i < thermo.n(); ++i)
            if (thermo.comp(i).hasAssumedEnthalpyDatum()) assumed.push_back(i);
        if (!assumed.empty())
        {
            std::vector<std::string> ins;
            if (udict->found("inputs")) ins = udict->lookupWordList("inputs");
            else if (udict->found("in")) ins.push_back(udict->lookupWord("in"));
            const auto amount = [&](const std::string& nm, std::size_t i)
            {
                const auto it = streams.find(nm);
                if (it == streams.end()) return 0.0;
                const ProcessStream& s = it->second;
                scalar a = (i < s.z.size()) ? s.F * s.z[i] : 0.0;
                if (i < s.s.size()) a += s.s[i];
                return a;
            };
            for (std::size_t i : assumed)
            {
                scalar fin = 0.0, fout = 0.0;
                for (const auto& nm : ins)     fin  += amount(nm, i);
                for (const auto& nm : outputs) fout += amount(nm, i);
                if (std::abs(fout - fin) > 1.0e-9 * std::max({ fin, fout, 1.0e-12 }))
                    throw std::runtime_error("Flowsheet: unit '" + uname + "' ("
                        + utype + ") changes the amount of '" + thermo.comp(i).name()
                        + "' (in " + std::to_string(fin * 3600.0) + " kmol/h, out "
                        + std::to_string(fout * 3600.0) + " kmol/h).  "
                        + thermo.comp(i).assumedDatumRefusal("the enthalpy of this unit"));
            }
        }
    }


} // namespace
} // namespace Choupo
