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

#include "reporting/ElementBalanceReport.H"
#include "reporting/LawVerdicts.H"

#include "reporting/BalanceAlarm.H"
#include "reporting/BalanceMath.H"
#include "reporting/ClosureByConstruction.H"
#include "streams/UtilityCircuit.H"
#include "reporting/Topology.H"
#include "thermo/ElementComposition.H"
#include "thermo/ThermoPackage.H"

#include <algorithm>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <set>
#include <sstream>
#include <map>
#include <stdexcept>

namespace Choupo {

void ElementBalanceReport::run(const DictPtr& /*dict*/,
                               const ReportContext& ctx)
{
    const auto topo = reporting::readTopology(ctx.flowsheetDict, ctx.result);
    const auto& comps = ctx.result.componentNames;
    const std::size_t n = comps.size();

    const std::filesystem::path dir = ctx.outDir("elementBalance", "balances");
    std::filesystem::create_directories(dir);
    const std::filesystem::path path = dir / "elementBalance.csv";

    // ONE shared routine (BalanceMath::elementBoundaryBalance): union of
    // in/out elements, refusals as states, missing streams withheld.
    (void) comps; (void) n;
    // `balanceFeeds`, not `feeds`: a feed consumed only by observer units
    // (bubbleT's `outputs ( )`) is a state under interrogation, not matter
    // crossing a transforming boundary -- counting it raised the ELEMENT
    // BALANCE FAILED banner on a correct saturation case.  The
    // classification has ONE home, reporting::Topology.
    const auto eb = reporting::elementBoundaryBalance(
        topo.balanceFeeds, topo.products, ctx.result, ctx.thermo);

    //  THE SECOND SCOPE, ON THE ATOMS TOO (2026-09-25, Vitor's instruction of
    //  2026-09-24: the utility water should not be cluttering the global mass
    //  AND MOLAR balance).  The mass summary gained a process scope on
    //  2026-09-08 and the ATOM balance did not, which left the sharper half
    //  undone: on the green ammonia plant the cooling water is 3 513 143 kg/h
    //  against 21 306 kg/h of process feed, so the H row was ~99 % coolant and
    //  the O row was ENTIRELY coolant -- and an atom row that is mostly a
    //  conserving circuit closes perfectly whatever the process does.  That is
    //  not a cosmetic complaint: it is a LOSS OF SENSITIVITY, because a leak
    //  of process hydrogen is measured against a denominator a hundred times
    //  too large.
    //
    //  THE SEPARATION IS PRESENTATION, NEVER VALIDATION SCOPE -- the same
    //  sentence the mass report carries, and it binds here identically: the
    //  TOTAL rows below are unchanged, the alarm is still raised on them, and
    //  a case declaring no circuit writes byte-identical output.
    const auto excluded =
        utilityCircuits::excludedStreams(
            utilityCircuits::read(ctx.flowsheetDict),
            ctx.result.boundaryAliasOf);
    reporting::ElementBoundaryBalance ebProc;
    bool haveProcessScope = false;
    if (!excluded.empty())
    {
        std::set<std::string> procFeeds, procProducts;
        for (const auto& s : topo.balanceFeeds)
            if (!excluded.count(s)) procFeeds.insert(s);
        for (const auto& s : topo.products)
            if (!excluded.count(s)) procProducts.insert(s);
        ebProc = reporting::elementBoundaryBalance(
            procFeeds, procProducts, ctx.result, ctx.thermo);
        haveProcessScope = ebProc.available;
    }

    // Data/metadata separation: the CSV stays a REGULAR table (one header,
    // homogeneous rows); status + reasons live in the narrow .meta sidecar
    // (the same contract the Ctrl ledger adopted).  The sidecar is written
    // on EVERY run -- full/partial/unavailable -- so a stale copy from a
    // previous run can never contradict the table.
    const std::filesystem::path metaPath = dir / "elementBalance.meta";
    {
        // key,value declared => EVERY row has exactly two fields; species
        // ride as qualified keys with real CSV escaping on the value.
        auto esc = [](const std::string& v)
        {
            std::string out = "\"";
            for (char c : v) { if (c == '"') out += '"'; out += c; }
            out += "\"";
            return out;
        };
        std::ofstream meta(metaPath);
        meta << "key,value\n"
             << "status,"
             << (!eb.available ? "UNAVAILABLE"
                 : eb.partial ? "PARTIAL" : "FULL") << "\n";
        for (const auto& s : topo.observedFeeds)
            meta << "observedFeed." << s << "," << esc("consumed only by"
                    " observer units (no material outputs declared) --"
                    " excluded from the material boundary") << "\n";
        for (const auto& [nm, why] : eb.refusedSpecies)
            meta << "refusedSpecies." << nm << "," << esc(why) << "\n";
        for (const auto& nm : eb.missingStreams)
            meta << "missingStream." << nm << "," << esc("declared boundary"
                    " stream has no state in the result") << "\n";
        for (const auto& [nm, un] : eb.partialSpecies)
            meta << "partialSpecies." << nm << "," << un << "\n";
    }

    std::ofstream f(path);
    if (!f.is_open())
        throw std::runtime_error("elementBalance: cannot open "
                                 + path.string());
    // The canonical header is ALWAYS written -- an UNAVAILABLE table is a
    // regular CSV with zero data rows, never a schema-less empty file.
    f << "element,in_kmol_atom_h,out_kmol_atom_h,residual_kmol_atom_h,"
         "closure_pct\n";
    if (!eb.available)
    {
        {
            reporting::LawDecision d;
            d.law = "elements"; d.severity = "GROSS"; d.binary = "choupoSolve";
            d.verdict = "NOT_JUDGED"; d.reason = "ELEMENTS_UNAVAILABLE";
            d.band = "100 +- 0.1 %"; d.scope = "plant boundary";
            d.detail = "the elemental claim is withheld (" + std::to_string(eb.refusedSpecies.size())
                + " species refused, " + std::to_string(eb.missingStreams.size())
                + " stream(s) without a state); reasons in elementBalance.meta";
            reporting::recordLawDecision(d);
        }
        f.close();
        if (ctx.verbosity >= 1)
        {
            std::cout << "  [report] elementBalance -> UNAVAILABLE (the"
                         " elemental claim is withheld; mass balance stays"
                         " available):\n";
            for (const auto& [nm, why] : eb.refusedSpecies)
                std::cout << "      " << nm << ": " << why << "\n";
            for (const auto& nm : eb.missingStreams)
                std::cout << "      stream " << nm << ": no state in the"
                             " result\n";
        }
        return;
    }

    scalar worst = 0.0;
    std::string worstSym;
    scalar worstIn = 0.0, worstOut = 0.0;
    for (const auto& [sym, ain] : eb.elemIn)
    {
        const scalar aInH  = ain * 3600.0;
        const scalar aOutH = eb.elemOut.at(sym) * 3600.0;
        const scalar cl = reporting::closurePct(aInH, aOutH);
        if (std::abs(cl - 100.0) > worst)
        { worstSym = sym; worstIn = aInH; worstOut = aOutH; }
        worst = std::max(worst, std::abs(cl - 100.0));
        f << sym << "," << std::scientific << std::setprecision(6)
          << aInH << "," << aOutH << "," << (aOutH - aInH) << ","
          << std::fixed << std::setprecision(4) << cl << "\n";
    }
    //  The PROCESS scope rides the same table under a qualified key, exactly
    //  as the mass summary writes `utility.<name>` and `PROCESS_TOTAL` in its
    //  own component column: one header, homogeneous rows, and one vocabulary
    //  across the two sibling reports.  Every reader that partitions on it is
    //  named in the record; `gui/src/case/elementBalanceSurface.ts` is the
    //  first, and it keeps `rows` meaning what it always meant.
    if (haveProcessScope)
        for (const auto& [sym, ain] : ebProc.elemIn)
        {
            const scalar aInH  = ain * 3600.0;
            const scalar aOutH = ebProc.elemOut.at(sym) * 3600.0;
            f << "process." << sym << "," << std::scientific
              << std::setprecision(6) << aInH << "," << aOutH << ","
              << (aOutH - aInH) << "," << std::fixed << std::setprecision(4)
              << reporting::closurePct(aInH, aOutH) << "\n";
        }
    f.close();
    //  ATOMS ARE NOT CREATED.  An element that does not close is the gravest
    //  error this diagnostic exists to catch (a chemically wrong operation),
    //  and until now it was reported as an informational aside on stdout.
    //  A PARTIAL ledger (a declared composition with unaccounted mass) cannot
    //  close better than its data: it alarms under its own name, which
    //  choupoSolve does not read as a broken run (C498); the mass balance,
    //  which needs no composition, still judges it.
    //  (The RESIN-HOLDUP name that stood here is gone: an ion exchanger's resin
    //  is two named streams since C500, so its plant closes.)
    {
        reporting::LawDecision d;
        d.law = "elements"; d.severity = "GROSS"; d.binary = "choupoSolve";
        d.band = "100 +- 0.1 %"; d.scope = "plant boundary, worst element";
        std::ostringstream v; v << std::fixed << std::setprecision(4)
                                << worst << " %";
        d.value = v.str();
        d.scope += " " + worstSym;
        if (worst > reporting::elementBandPct)
        {
            if (eb.partial) { d.verdict = "PARTIAL"; d.reason = "PARTIAL-DATA ELEMENT";
                              d.detail = "declared compositions carry unaccounted mass; the alarm does not fail the run"; }
            else d.verdict = "VIOLATES";
        }
        else if (eb.partial) { d.verdict = "PARTIAL"; d.reason = "PARTIAL-DATA ELEMENT";
                               d.detail = "declared compositions carry unaccounted mass"; }
        else d.verdict = "HOLDS";
        reporting::recordLawDecision(d);
    }
    if (worst > reporting::elementBandPct)
        reporting::balanceAlarm(
            eb.partial ? "PARTIAL-DATA ELEMENT" : "ELEMENT", "the plant boundary, element " + worstSym,
            "in " + std::to_string(worstIn) + " kmol-atom/h, out "
            + std::to_string(worstOut) + " kmol-atom/h  (off by "
            + std::to_string(worst) + " %)",
            "Atoms are conserved by every operation: an element that does not "
            "close means a reaction stoichiometry, a stream assembly or a "
            "formula is wrong.  Ledger: reports/balances/elementBalance.csv");
    if (ctx.verbosity >= 2)
    {
        std::cout << "  [report] elementBalance -> " << path.string()
                  << "   (worst element closure off by "
                  << std::fixed << std::setprecision(4) << worst << " %"
                  << (eb.partial ? "; PARTIAL -- declared compositions carry"
                                   " unaccounted mass" : "")
                  << ")\n";
        for (const auto& [nm, un] : eb.partialSpecies)
            std::cout << "      PARTIAL " << nm << ": unaccounted "
                      << un << " kg/kg\n";
    }
    //  CLOSURE BY CONSTRUCTION (DEV.md 4c C174): an element term a unit
    //  computed as the remainder of this balance.  No unit in the tree
    //  declares one today (an equilibrium reactor's element constraint is
    //  its model equation, not a remainder -- see
    //  docs/design/no-closure-by-construction.md), so this prints nothing;
    //  it is here so the day one does, the report says so in the same words
    //  the other two balances use.
    reporting::byConstruction::announce(ctx.result, "element", "elementBalance");
}

} // namespace Choupo
