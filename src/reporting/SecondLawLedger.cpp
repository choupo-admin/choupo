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
\*---------------------------------------------------------------------------*/

#include "SecondLawLedger.H"
#include "BalanceMath.H"
#include "HeatWireLedger.H"
#include "LawVerdicts.H"
#include "core/Banner.H"
#include "result/EnergyItems.H"
#include "unitOperations/flash/StreamEquilibrium.H"

#include <algorithm>
#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <map>
#include <set>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace reporting {

namespace {

const scalar kR = 8.31446261815324;   // kJ/(kmol K)

struct Row
{
    std::string outcome = "NOT_JUDGED";
    std::string reason;          // the name
    std::string detail;          // the sentence
    std::string heatBasis = "none";
    bool   priced = false;       // S_in, S_out, H_in, H_out known
    bool   nothingToJudge = false;   // no matter transformed: never blocks a group
    scalar Sin = 0.0, Sout = 0.0;        // kW/K
    scalar Hin = 0.0, Hout = 0.0;        // kW
    scalar SQ = 0.0;                     // kW/K, sum Q/T
    scalar Q = 0.0, W = 0.0;             // kW
    scalar Tsrc = 0.0, Tsink = 0.0;      // K
    scalar Sgen = 0.0, SgenNoImplied = 0.0, tol = 0.0;   // kW/K
};

std::string clean(std::string s)
{
    for (char& c : s)
    {
        if (c == ',') c = ';';
        else if (c == '\n' || c == '\t' || c == '"') c = ' ';
    }
    return s.substr(0, 200);
}

std::string num(scalar v, int p = 6)
{
    std::ostringstream o;
    o << std::scientific << std::setprecision(p) << v;
    return o.str();
}

} // namespace

SecondLawCounts writeSecondLaw(const ReportContext& ctx,
                               const std::filesystem::path& balancesDir,
                               const std::vector<SecondLawUnit>& units,
                               scalar T0)
{
    SecondLawCounts n;

    //  One entropy per stream, priced once; a refusal is kept as its text.
    struct SVal
    {
        bool ok = false;
        scalar S = 0.0, H = 0.0;
        std::string name, why;
    };
    std::map<const ProcessStream*, SVal> cache;
    const auto price = [&](const ProcessStream& s) -> const SVal&
    {
        auto it = cache.find(&s);
        if (it != cache.end()) return it->second;
        SVal v;
        if (s.F <= 0.0) { v.ok = true; return cache[&s] = v; }
        bool solid = false;
        for (const scalar x : s.s) if (x > 0.0) solid = true;
        if (solid)
        {
            v.name = "SOLID_NO_ENTROPY_RUNG";
            v.why  = "stream '" + s.name + "' carries a precipitated solid"
                     " and the crystal has no entropy rung";
            return cache[&s] = v;
        }
        try
        {
            if (auto sp = streamSplit(s, ctx.thermo))
                v.S = s.F * flashState::sOfState(*sp, s.T, s.P, s.z, ctx.thermo);
            else
                v.S = s.F * ctx.thermo.S_stream_formation(s.T, s.P, s.vf, s.z);
            v.H = streamH_elements(s, ctx.thermo);
            if (!std::isfinite(v.S) || !std::isfinite(v.H))
                throw std::runtime_error("non-finite entropy or enthalpy");
            v.ok = true;
        }
        catch (const std::exception& ex)
        {
            v.name = "PACKAGE_REFUSES_ENTROPY";
            v.why  = "stream '" + s.name + "': " + ex.what();
        }
        return cache[&s] = v;
    };

    std::vector<Row> rows(units.size());
    for (std::size_t i = 0; i < units.size(); ++i)
    {
        const SecondLawUnit& u = units[i];
        Row& r = rows[i];
        if (u.kind == 1)
        {
            r.reason = "NO_ELEMENTS_DATUM_ENTHALPY";
            r.detail = "a species of this unit has no elements-datum enthalpy (curation gap)";
            continue;
        }
        if (u.kind == 2)
        {
            r.reason = "NO_PROCESS_STREAM";
            r.nothingToJudge = true;
            r.detail = "pure energy node: no process stream to price";
            continue;
        }
        bool anyOut = false;
        for (const ProcessStream* sp : u.outs) if (sp) anyOut = true;
        if (!anyOut)
        {
            r.reason = "NO_MATERIAL_OUTLET";
            r.nothingToJudge = true;
            r.detail = "observation unit: it transforms no matter";
            continue;
        }
        if (!u.boundaryStatus.empty() && u.boundaryStatus != "none")
        {
            r.reason = "MODEL_BOUNDARY";
            r.detail = "the unit prices in its own thermo world ("
                     + u.boundaryStatus + "); the report's package cannot judge it";
            continue;
        }

        scalar scale = 0.0, Fsum = 0.0, Tmax = 0.0, Tmin = 1.0e30;
        bool refused = false;
        for (int side = 0; side < 2 && !refused; ++side)
            for (const ProcessStream* sp : (side ? u.outs : u.ins))
            {
                if (!sp || sp->F <= 0.0) continue;
                const SVal& v = price(*sp);
                if (!v.ok) { r.reason = v.name; r.detail = v.why; refused = true; break; }
                (side ? r.Sout : r.Sin) += v.S;
                (side ? r.Hout : r.Hin) += v.H;
                scale += std::abs(v.S);
                Fsum  += sp->F;
                Tmax = std::max(Tmax, sp->T);
                Tmin = std::min(Tmin, sp->T);
            }
        if (refused) continue;
        if (Fsum <= 0.0)
        {
            r.reason = "NO_FLOW";
            r.nothingToJudge = true;
            r.detail = "every stream of the unit has zero flow";
            continue;
        }
        r.priced = true;
        r.Tsrc = Tmax;  r.Tsink = Tmin;

        bool anyHeat = false;
        int  nNamed = 0;
        auto it = ctx.result.kpis.find(u.name);
        if (it != ctx.result.kpis.end())
            for (const auto& [k, v] : it->second)
            {
                if (!isEnergyItemKpi(k, partsOf(ctx.result.columnParts, u.name))) continue;
                if (isWorkItemKpi(k)) { r.W += v; continue; }
                if (isInternalMediumDutyKpi(k) || u.internalExchanger) continue;
                anyHeat = true;
                r.Q  += v;
                //  C1011: a duty the case named crosses at its own stage's temperature.
                const scalar Tn = namedDutyT(k, partsOf(ctx.result.columnParts, u.name), it->second);
                if (Tn > 0.0) { r.SQ += v / Tn;  ++nNamed; }
                else r.SQ += v > 0.0 ? v / Tmax : v / Tmin;
            }
        const scalar dS = r.Sout - r.Sin;
        r.tol = kSecondLawRelTol * (scale + kR * Fsum);
        r.SgenNoImplied = dS - r.SQ;
        if (anyHeat)
            r.heatBasis = "declared duty at the unit's stream temperature"
                          " (hottest for a heat received; coldest for a heat rejected)"
                        + std::string(nNamed ? "; a stage duty at its stage's temperature" : "");
        else if (u.internalExchanger)
            r.heatBasis = "none (process-to-process exchanger)";
        else if (u.type.find("olumn") != std::string::npos)
        {
            r.reason = "COLUMN_PUBLISHES_NO_DUTY";
            r.detail = "the column publishes no condenser or reboiler duty: two heats"
                       " at two temperatures cannot be read from one net number";
            continue;
        }
        else
        {
            const scalar q = (r.Hout - r.Hin) - r.W;
            const scalar hScale = std::abs(r.Hin) + std::abs(r.Hout)
                                + kR * Fsum * Tmax;
            if (std::abs(q) > 1.0e-9 * hScale)
            {
                r.Q  = q;
                r.SQ = q > 0.0 ? q / Tmax : q / Tmin;
                r.heatBasis = "UNDECLARED heat implied by the first law (dH - W)"
                              " at the unit's stream temperature";
            }
        }
        r.Sgen = dS - r.SQ;
        r.outcome = r.Sgen >= -r.tol ? "HOLDS" : "VIOLATES";
    }

    for (const Row& r : rows)
    {
        if (r.outcome == "HOLDS") ++n.holds;
        else if (r.outcome == "VIOLATES") ++n.violates;
        else ++n.notJudged;
    }

    //  C1008: one row per heat wire.  The rows above judge each end alone.
    std::vector<HeatWireRow> wires;
    {
        std::map<std::string, scalar> dS;
        for (std::size_t i = 0; i < units.size(); ++i)
            if (rows[i].priced) dS[units[i].name] = rows[i].Sout - rows[i].Sin;
        wires = judgeHeatWires(ctx, units, dS);
        writeHeatWires(balancesDir / "heatWires.csv", wires);
    }
    SecondLawCounts nw;
    for (const HeatWireRow& w : wires)
        ++(w.outcome == "HOLDS" ? nw.holds
           : w.outcome == "VIOLATES" ? nw.violates : nw.notJudged);

    //  Groups: each declared sector, then the plant.  S_gen is the SUM of the
    //  members' rows; S_in / S_out are the streams that cross the group's
    //  boundary (an inlet of a member that no member produces, and the
    //  converse).  A group with a member not judged is not judged, and its
    //  partial sum says how many members it covers.
    struct Group { std::string label; std::vector<std::size_t> members; };
    std::vector<Group> groups;
    {
        std::vector<std::string> order;
        std::map<std::string, std::vector<std::size_t>> by;
        for (std::size_t i = 0; i < units.size(); ++i)
            if (!units[i].sector.empty())
            {
                if (!by.count(units[i].sector)) order.push_back(units[i].sector);
                by[units[i].sector].push_back(i);
            }
        for (const auto& s : order) groups.push_back({"SECTOR:" + s, by[s]});
        Group plant;
        plant.label = "PLANT";
        for (std::size_t i = 0; i < units.size(); ++i) plant.members.push_back(i);
        groups.push_back(std::move(plant));
    }
    struct GroupRow
    {
        Row r; int judged = 0, total = 0; bool boundaryPriced = true;
        //  C661 B1: the boundary streams, for the least work of separation.
        std::vector<const ProcessStream*> bIn, bOut;
    };
    std::vector<GroupRow> grows;
    for (const Group& g : groups)
    {
        GroupRow gr;
        std::set<std::string> inN, outN;
        std::map<std::string, const ProcessStream*> ptr;
        bool anyViol = false;
        for (std::size_t i : g.members)
        {
            const Row& r = rows[i];
            if (!r.nothingToJudge) ++gr.total;
            if (r.outcome != "NOT_JUDGED")
            {
                ++gr.judged;
                gr.r.Sgen += r.Sgen;  gr.r.SQ += r.SQ;  gr.r.tol += r.tol;
                gr.r.Q += r.Q;        gr.r.W += r.W;
                if (r.outcome == "VIOLATES") anyViol = true;
            }
            for (std::size_t k = 0; k < units[i].ins.size(); ++k)
            {
                inN.insert(units[i].inNames[k]);
                ptr[units[i].inNames[k]] = units[i].ins[k];
            }
            for (std::size_t k = 0; k < units[i].outs.size(); ++k)
            {
                outN.insert(units[i].outNames[k]);
                ptr[units[i].outNames[k]] = units[i].outs[k];
            }
        }
        for (int side = 0; side < 2; ++side)
            for (const auto& nm : (side ? outN : inN))
            {
                if ((side ? inN : outN).count(nm)) continue;     // internal
                const ProcessStream* sp = ptr[nm];
                if (!sp || sp->F <= 0.0) continue;
                const SVal& v = price(*sp);
                if (!v.ok) { gr.boundaryPriced = false; continue; }
                (side ? gr.r.Sout : gr.r.Sin) += v.S;
                (side ? gr.r.Hout : gr.r.Hin) += v.H;
                (side ? gr.bOut : gr.bIn).push_back(sp);
            }
        if (gr.total == 0)
        {
            gr.r.outcome = "NOT_JUDGED";
            gr.r.reason  = "NOTHING_TO_JUDGE";
            gr.r.detail  = "no member transforms matter";
        }
        else if (gr.judged < gr.total)
        {
            gr.r.outcome = "NOT_JUDGED";
            gr.r.reason  = "MEMBERS_NOT_JUDGED";
            gr.r.detail  = std::to_string(gr.total - gr.judged) + " of "
                         + std::to_string(gr.total)
                         + " units not judged; S_gen is the sum over the judged ones";
        }
        else
            gr.r.outcome = gr.r.Sgen >= -gr.r.tol ? "HOLDS" : "VIOLATES";
        gr.r.heatBasis = anyViol ? "sum of unit rows (a member violates)"
                                 : "sum of unit rows";
        grows.push_back(std::move(gr));
    }

    // ---- balances/entropyBalance_byUnit.csv --------------------------------
    {
        std::ofstream f(balancesDir / "entropyBalance_byUnit.csv");
        f << "unit,type,S_in_W_per_K,S_out_W_per_K,sum_Q_over_T_W_per_K,S_gen_W_per_K,"
             "tolerance_W_per_K,Q_heat_kW,T_heat_received_K,T_heat_rejected_K,"
             "S_gen_without_implied_heat_W_per_K,outcome,reason,detail,heat_basis\n";
        const auto line = [&](const std::string& name, const std::string& type,
                              const Row& r, bool priced, bool judgedNumbers)
        {
            f << name << "," << type << ",";
            if (priced) f << num(1e3 * r.Sin) << "," << num(1e3 * r.Sout) << ",";
            else        f << ",,";
            if (judgedNumbers)
                f << num(1e3 * r.SQ) << "," << num(1e3 * r.Sgen) << ","
                  << num(1e3 * r.tol) << "," << num(r.Q) << ",";
            else f << ",,,,";
            if (judgedNumbers && r.Tsrc > 0.0)
            {
                std::ostringstream t;
                t << std::fixed << std::setprecision(3) << r.Tsrc << "," << r.Tsink;
                f << t.str() << "," << num(1e3 * r.SgenNoImplied) << ",";
            }
            else f << ",,,";
            f << r.outcome << "," << r.reason << "," << clean(r.detail) << ","
              << clean(r.heatBasis) << "\n";
        };
        for (std::size_t i = 0; i < units.size(); ++i)
            line(units[i].name, units[i].type, rows[i], rows[i].priced,
                 rows[i].outcome != "NOT_JUDGED");
        for (std::size_t g = 0; g < groups.size(); ++g)
            line(groups[g].label, "", grows[g].r, grows[g].boundaryPriced,
                 grows[g].judged > 0);

        std::ofstream m(balancesDir / "entropyBalance.meta");
        m << "key,value\n"
          << "engine," << CHOUPO_VERSION << "\n"
          << "law,\"S_gen = S_out - S_in - sum(Q/T) >= -tolerance\"\n"
          << "severity,ALARM\n"
          << "relativeTolerance," << kSecondLawRelTol << "\n"
          << "toleranceScale,\"sum|F s| + R sum F over the unit's streams\"\n"
          << "entropySource,\"the run's package on the formation datum; each phase"
             " of a two-phase stream at its own composition\"\n"
          << "heatTemperature,\"no case declares a source temperature for a bare"
             " duty: a heat received is taken at the unit's hottest stream; a heat"
             " rejected at its coldest; S_gen is therefore a lower bound\"\n"
          << "utilityStreams,\"counted as material: their entropy is in S_in and"
             " S_out; not in sum(Q/T)\"\n"
          << "groups,\"SECTOR and PLANT rows: S_gen summed over members; S_in and"
             " S_out over the streams crossing the group boundary\"\n"
          << "holds," << n.holds << "\nviolates," << n.violates
          << "\nnotJudged," << n.notJudged << "\n";
    }

    // ---- balances/exergyBalance_byUnit.csv ---------------------------------
    {
        std::ofstream f(balancesDir / "exergyBalance_byUnit.csv");
        f << "unit,type,Ex_in_kW,Ex_out_kW,W_kW,Ex_heat_kW,Ex_destroyed_kW,"
             "efficiency,outcome,reason,Ex_boundary_kW,W_sep_min_kW,Ex_residual_kW,"
             "eta_II,W_sep_min_reason\n";
        //  C661 B1 (docs/design/c661-b1-theory.tex, sec:least-work-separation):
        //  the least work of separating the boundary streams' COMPOSITIONS at
        //  (T0, P0), each priced as a liquid through the package (an aqueous
        //  electrolyte through the aqueous caloric door, which refuses by
        //  name).  Utility media are left out: their composition does not
        //  change across the group.
        struct LeastWork
        {
            bool ok = false; scalar W = 0.0; std::string why;
        };
        const auto leastWork = [&](const GroupRow& g) -> LeastWork
        {
            LeastWork lw;
            const scalar P0 = 101325.0;
            const auto gOf = [&](const ProcessStream& s) -> scalar
            {
                for (const scalar x : s.s)
                    if (x > 0.0)
                        throw std::runtime_error("stream '" + s.name
                            + "' carries a precipitated solid (no least-work rung)");
                const scalar h = ctx.thermo.H_stream_formation(T0, P0, 0.0, s.z);
                const scalar sv = ctx.thermo.S_stream_formation(T0, P0, 0.0, s.z);
                const scalar G = s.F * (h - T0 * sv);
                if (!std::isfinite(G))
                    throw std::runtime_error("non-finite G for stream '" + s.name + "'");
                return G;
            };
            //  A component above its critical temperature at T0 has no liquid
            //  there: its liquid leg is a continued numerical surface, not a
            //  state, so the re-pricing "as a liquid" has no meaning for a
            //  stream that carries it (a permanent gas: H2, CO, N2, O2, CH4).
            //  Refused BY NAME and BEFORE any stream is priced, so a gas-phase
            //  plant reads no liquid record for a number it does not print.
            const auto liquidAtT0 = [&](const ProcessStream& s)
            {
                for (std::size_t i = 0; i < s.z.size(); ++i)
                {
                    if (!(s.z[i] > 0.0)) continue;
                    const scalar Tc = ctx.thermo.comp(i).Tc();
                    if (std::isfinite(Tc) && Tc > 0.0 && Tc <= T0)
                        throw std::runtime_error("stream '" + s.name + "' carries "
                            + ctx.thermo.comp(i).name() + " above its critical temperature"
                              " at T0 (no liquid to price it as; no gas-phase least-work rung)");
                }
            };
            try
            {
                for (int side = 0; side < 2; ++side)
                    for (const ProcessStream* sp : (side ? g.bOut : g.bIn))
                        if (sp->category.empty()) liquidAtT0(*sp);
                for (int side = 0; side < 2; ++side)
                    for (const ProcessStream* sp : (side ? g.bOut : g.bIn))
                    {
                        if (!sp->category.empty()) continue;
                        lw.W += (side ? 1.0 : -1.0) * gOf(*sp);
                    }
                lw.ok = true;
            }
            catch (const std::exception& ex)
            {
                lw.why = clean(ex.what());
            }
            return lw;
        };
        std::map<std::string, std::size_t> groupIndex;
        for (std::size_t g = 0; g < groups.size(); ++g) groupIndex[groups[g].label] = g;
        const auto lwLine = [&](const std::string& name, const Row& r, bool judgedNumbers)
        {
            const auto gi = groupIndex.find(name);
            if (gi == groupIndex.end() || !judgedNumbers) { f << ",,,,"; return; }
            const GroupRow& g = grows[gi->second];
            const scalar exB = (r.Hout - T0 * r.Sout) - (r.Hin - T0 * r.Sin)
                             - (r.Q - T0 * r.SQ);
            f << num(exB) << ",";
            const LeastWork lw = leastWork(g);
            if (!lw.ok) { f << ",,," << lw.why; return; }
            f << num(lw.W) << "," << num(exB - lw.W) << ",";
            if (r.W > 0.0) f << num(lw.W / r.W);
            f << ",";
            if (!(r.W > 0.0)) f << "no net shaft work supplied";
        };
        const auto line = [&](const std::string& name, const std::string& type,
                              const Row& r, bool priced, bool judgedNumbers)
        {
            f << name << "," << type << ",";
            if (priced)
                f << num(r.Hin - T0 * r.Sin) << "," << num(r.Hout - T0 * r.Sout) << ",";
            else
                f << ",,";
            if (judgedNumbers)
            {
                const scalar exQ  = r.Q - T0 * r.SQ;
                const scalar dest = T0 * r.Sgen;
                f << num(r.W) << "," << num(exQ) << "," << num(dest) << ",";
                //  Efficiency only where a driving exergy is named: work or
                //  heat exergy SUPPLIED (1 - destroyed/supplied), else work
                //  DELIVERED (delivered / (delivered + destroyed)).
                const scalar fuel = std::max(r.W, 0.0) + std::max(exQ, 0.0);
                scalar eta = -1.0;
                if (fuel > 0.0)                    eta = 1.0 - dest / fuel;
                else if (r.W < 0.0 && dest >= 0.0) eta = -r.W / (-r.W + dest);
                if (eta >= 0.0 && eta <= 1.0)
                {
                    std::ostringstream e;
                    e << std::fixed << std::setprecision(4) << eta;
                    f << e.str();
                }
                f << ",";
            }
            else f << ",,,,";
            f << r.outcome << "," << r.reason << ",";
            lwLine(name, r, judgedNumbers && priced);
            f << "\n";
        };
        for (std::size_t i = 0; i < units.size(); ++i)
            line(units[i].name, units[i].type, rows[i], rows[i].priced,
                 rows[i].outcome != "NOT_JUDGED");
        for (std::size_t g = 0; g < groups.size(); ++g)
            line(groups[g].label, "", grows[g].r, grows[g].boundaryPriced,
                 grows[g].judged == grows[g].total && grows[g].total > 0);

        std::ostringstream t0;
        t0 << std::fixed << std::setprecision(2) << T0;
        std::ofstream m(balancesDir / "exergyBalance.meta");
        m << "key,value\n"
          << "engine," << CHOUPO_VERSION << "\n"
          << "T0_K," << t0.str() << "\n"
          << "exergyOfAStream,\"H - T0 S on the elements datum (no dead-state"
             " composition): only differences across a unit are meaningful\"\n"
          << "exergyOfHeat,\"Q (1 - T0/T) at the temperature the entropy balance used\"\n"
          << "destroyed,\"T0 S_gen (Gouy-Stodola); S_gen from entropyBalance_byUnit.csv\"\n"
          << "efficiency,\"1 - destroyed/(work + heat exergy supplied) where one is"
             " supplied; else work delivered/(work delivered + destroyed); empty"
             " where neither is defined or the value leaves [0;1]\"\n"
          << "Ex_boundary_kW,\"SECTOR and PLANT rows: Ex_out - Ex_in - Ex_heat over"
             " the boundary streams (exergy delivered to the outlets); not the least"
             " work of separation\"\n"
          << "W_sep_min_kW,\"SECTOR and PLANT rows: sum G(outlet) - sum G(inlet), each"
             " boundary stream's composition re-priced as a liquid at (T0, 101325 Pa)"
             " through the package (electrolytes: the aqueous caloric door); blank with"
             " the reason where it refuses\"\n"
          << "Ex_residual_kW,\"Ex_boundary - W_sep_min: residual pressure and heat"
             " leaving with the outlets\"\n"
          << "eta_II,\"W_sep_min / net shaft work supplied (blank where no net work"
             " is supplied)\"\n"
          << "severity,ALARM\n";
    }

    // ---- laws/units.csv and laws/summary.csv -------------------------------
    {
        const std::filesystem::path lawsDir = ctx.outDir("laws", "laws");
        std::filesystem::create_directories(lawsDir);
        std::ofstream f(lawsDir / "units.csv");
        f << "unit,law,value,units,tolerance,outcome,reason,detail\n";
        for (std::size_t i = 0; i < units.size(); ++i)
        {
            const Row& r = rows[i];
            f << units[i].name << ",secondLaw,";
            if (r.outcome != "NOT_JUDGED")
                f << num(1e3 * r.Sgen) << ",W/K," << num(1e3 * r.tol) << ",";
            else
                f << ",W/K,,";
            f << r.outcome << "," << r.reason << "," << clean(r.detail) << "\n";
        }
        //  A heat wire's value is a temperature difference, not an entropy.
        for (const HeatWireRow& w : wires)
        {
            f << w.label << ",heatWire,";
            if (!std::isnan(w.approach)) f << num(w.approach);
            f << ",K," << num(kHeatWireTolK) << "," << w.outcome << ","
              << w.reason << "," << clean(w.detail) << "\n";
        }
        std::ofstream s(lawsDir / "summary.csv");
        const std::string verdict = n.violates > 0 ? "VIOLATES"
                                  : n.notJudged > 0 ? "NOT_JUDGED" : "HOLDS";
        //  A NOT_JUDGED verdict always names its reason: here the units'
        //  own reasons, one row each in units.csv.
        const std::string why = verdict == "NOT_JUDGED"
            ? ",UNITS_NOT_JUDGED," + std::to_string(n.notJudged)
              + " unit(s) not judged; each reason by name in laws/units.csv"
            : ",,";
        //  C736 S0: this ledger writes ONLY its own two rows.  The mass,
        //  elements and energy rows are copied from the decisions the
        //  reports acted on by reporting::writeLawVerdicts, called by the
        //  driver after the chain (LawVerdicts.H).
        const std::string blank = ",laws/summary.csv#";
        //  The heat wires are second-law rows: counted with the units here,
        //  and named when they are what decides the verdict.
        std::string verdict2 = verdict, why2 = why;
        if (nw.violates > 0)
        {
            verdict2 = "VIOLATES";
            why2 = ",HEAT_WIRE_CROSSED," + std::to_string(nw.violates)
                 + " heat wire(s) carry heat from cold to hot; each in balances/heatWires.csv";
        }
        else if (nw.notJudged > 0 && n.violates == 0)
        {
            verdict2 = "NOT_JUDGED";
            why2 = std::string(n.notJudged > 0 ? ",UNITS_NOT_JUDGED," : ",HEAT_WIRES_NOT_JUDGED,")
                 + std::to_string(n.notJudged) + " unit(s) and " + std::to_string(nw.notJudged)
                 + " heat wire(s) not judged; each reason by name in laws/units.csv";
        }
        s << lawSummaryHeader()
          << "secondLaw,ALARM," << n.holds + nw.holds << "," << n.violates + nw.violates << ","
          << n.notJudged + nw.notJudged << "," << verdict2
          << ",balances/entropyBalance_byUnit.csv" << why2
          << ",,second-law ledger tolerance,"
          << (wires.empty() ? "per unit" : "per unit and heat wire") << blank << "secondLaw\n"
          << "exergy,ALARM," << n.holds << "," << n.violates << ","
          << n.notJudged << "," << verdict
          << ",balances/exergyBalance_byUnit.csv" << why
          << ",,,per unit" << blank << "exergy\n";
    }

    // ---- the log: once, with the count -------------------------------------
    if (n.violates > 0)
    {
        std::cout << "  [laws] SECOND LAW ALARM: " << n.violates
                  << " unit(s) destroy entropy beyond tolerance (S_gen < -"
                  << num(kSecondLawRelTol, 0)
                  << " of the unit's entropy throughput):";
        int shown = 0;
        for (std::size_t i = 0; i < units.size(); ++i)
            if (rows[i].outcome == "VIOLATES")
            {
                if (shown++ == 6) { std::cout << " ..."; break; }
                std::cout << " " << units[i].name << " ("
                          << num(1e3 * rows[i].Sgen, 3) << " W/K)";
            }
        std::cout << ".  The run's exit code is unchanged (an alarm).\n";
    }
    for (const HeatWireRow& w : wires)
    {
        if (w.outcome != "VIOLATES" && ctx.verbosity < 2) continue;
        const auto T = [](scalar v)
        {
            std::ostringstream o;
            if (std::isnan(v)) o << "?";
            else o << std::fixed << std::setprecision(2) << v;
            return o.str();
        };
        std::cout << "  [laws] "
                  << (w.outcome == "VIOLATES" ? "SECOND LAW ALARM: heat wire " : "heat wire ")
                  << w.label << ": " << w.outcome
                  << (w.reason.empty() ? "" : " " + w.reason) << "; " << T(w.Q) << " kW from "
                  << w.giver << " (" << T(w.hotIn) << " -> " << T(w.hotOut) << " K) to "
                  << w.taker << " (" << T(w.coldIn) << " -> " << T(w.coldOut) << " K), "
                  << w.arrangement << (w.declared ? "" : " by default")
                  << "; entropy made by the pair " << T(1.0e3 * w.Sgen) << " W/K (not judged).  "
                  << w.detail
                  << (w.outcome == "VIOLATES" ? ".  The run's exit code is unchanged (an alarm).\n" : "\n");
    }
    if (ctx.verbosity >= 2)
    {
        std::ostringstream t0;
        t0 << std::fixed << std::setprecision(2) << T0;
        std::cout << "  [laws] second law (alarm): " << n.holds << " hold, "
                  << n.violates << " violate, " << n.notJudged
                  << " not judged (each with its reason)"
                  << (wires.empty() ? std::string()
                      : "; heat wires: " + std::to_string(nw.holds) + " hold, "
                        + std::to_string(nw.violates) + " violate, "
                        + std::to_string(nw.notJudged) + " not judged")
                  << "; T0 = " << t0.str()
                  << " K -> reports/laws/summary.csv\n";
    }
    return n;
}

std::filesystem::path lawsDirFor(const std::filesystem::path& caseDir,
                                 bool postProcessingLayout, int instant)
{
    if (postProcessingLayout)
        return caseDir / "postProcessing" / "laws" / std::to_string(instant);
    return caseDir / "reports" / "laws";
}

void writeLawsNotJudged(const std::filesystem::path& lawsDir,
                        const std::string& reason,
                        const std::string& detail,
                        int verbosity)
{
    try
    {
        std::filesystem::create_directories(lawsDir);
        //  A units.csv left by an earlier pass would describe another run.
        std::error_code ec;
        std::filesystem::remove(lawsDir / "units.csv", ec);
        std::ofstream s(lawsDir / "summary.csv");
        const std::string tail = ",,,,NOT_JUDGED,," + reason + "," + clean(detail) + ",,,,\n";
        s << lawSummaryHeader()
          << "mass,GROSS"     << tail
          << "elements,GROSS" << tail
          << "energy,ALARM"   << tail
          << "secondLaw,ALARM" << tail
          << "exergy,ALARM"   << tail;
        if (verbosity >= 1)
            std::cout << "  [laws] NOT JUDGED for this run (" << reason << "): "
                      << detail << "  -> " << (lawsDir / "summary.csv").string()
                      << "\n";
    }
    catch (const std::exception& ex)
    {
        std::cout << "  [laws] NOT JUDGED for this run (" << reason
                  << "), and the verdict file could not be written: "
                  << ex.what() << "\n";
    }
}

} // namespace reporting
} // namespace Choupo
