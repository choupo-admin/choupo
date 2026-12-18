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

#include "SolventScreen.H"
#include "core/Advisory.H"
#include "solver/StabilityTest.H"
#include "thermo/ApproximationAuthorisation.H"
#include "thermo/Database.H"
#include "thermo/RecordResolver.H"
#include "thermo/ThermoPackage.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/phase/Phase.H"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <queue>
#include <sstream>
#include <stdexcept>

namespace fs = std::filesystem;

namespace Choupo {

namespace {

constexpr scalar MPA = 1.0e3;     // 1 MPa^0.5 = 1000 Pa^0.5

struct Cand
{
    std::string name;
    scalar dD = 0, dP = 0, dH = 0;   // Pa^0.5
    scalar Tref = 0;
    bool estimated = false;
    std::string origin;              // record provenance word, or the estimator
    scalar Ra = 0, RED = 0;
};

struct Blend
{
    int n = 0;                       // 2 or 3 solvents
    std::size_t id[3] = {0, 0, 0};   // indices into the pool
    scalar phi[3] = {0, 0, 0};
    scalar Ra = 0, RED = 0;
    std::string phase = "notChecked";
    bool anyEstimated = false;
};

std::string fmt(scalar v, int prec = 3)
{
    std::ostringstream os;
    os << std::fixed << std::setprecision(prec) << v;
    return os.str();
}

std::string jnum(scalar v)
{
    if (!std::isfinite(v)) return "null";
    char buf[40];
    std::snprintf(buf, sizeof buf, "%.12g", static_cast<double>(v));
    return buf;
}

std::string jstr(const std::string& s)
{
    std::string o = "\"";
    for (char ch : s)
    {
        if (ch == '"' || ch == '\\') o += '\\';
        o += ch;
    }
    return o + "\"";
}

//  HANSEN'S DISTANCE, the one arithmetic of this op (Eq. 8.2, factor 4).
scalar ra(scalar dD, scalar dP, scalar dH, const Cand& t)
{
    const scalar a = dD - t.dD, b = dP - t.dP, c = dH - t.dH;
    return std::sqrt(4.0 * a * a + b * b + c * c);
}

std::vector<std::string> splitCsv(const std::string& line)
{
    std::vector<std::string> out;
    std::string cur;
    for (char ch : line)
    {
        if (ch == ',') { out.push_back(cur); cur.clear(); }
        else cur += ch;
    }
    out.push_back(cur);
    return out;
}

bool yes(const std::string& w) { return w == "yes" || w == "true" || w == "on"; }

} // namespace


int SolventScreen::run(const DictPtr& dict, const ThermoPackage& thermo, int verbosity)
{
    diag_.clear(); head_.clear(); block_.clear();
    const std::string opName = dict->lookupWordOrDefault("name", "solventScreen");
    auto refuse = [&](const std::string& why) -> void
    {
        throw std::runtime_error("solventScreen '" + opName + "': " + why);
    };

    // ---- the target ------------------------------------------------------
    if (!dict->found("target"))
        refuse("declares no `target` -- the solute to be dissolved (any record"
               " carrying `hansen { dD; dP; dH; Tref; [R0]; }`, or a catalogue"
               " substance in the estimates table with `estimated yes;`).");
    if (!database()) refuse("no component Database is available (wiring defect).");
    const std::string targetName = dict->lookupWord("target");
    const bool wantEst = yes(dict->lookupWordOrDefault("estimated", "no"));

    //  The estimates table, read once: name -> row (tier standards-unmeasured).
    std::vector<Cand> estimates;
    std::size_t nPartial = 0;
    {
        const fs::path csv = fs::path(database()->root()) / "groupEstimative" / "hansenEstimates.csv";
        std::ifstream in(csv);
        std::string line;
        if (in.is_open())
        {
            std::getline(in, line);
            while (std::getline(in, line))
            {
                const auto f = splitCsv(line);
                if (f.size() < 11 || f[3] != "standards-unmeasured") continue;
                if (f[4].empty() || f[5].empty() || f[6].empty()) { ++nPartial; continue; }   // a partial triple is no triple
                Cand c;
                c.name = f[0];
                c.dD = std::stod(f[4]) * MPA; c.dP = std::stod(f[5]) * MPA;
                c.dH = std::stod(f[6]) * MPA; c.Tref = 298.15;
                c.estimated = true;
                c.origin = "estimated: " + f[10] + " (" + f[9] + ")";
                estimates.push_back(std::move(c));
            }
        }
    }

    Cand target;
    target.name = targetName;
    scalar R0 = 0;
    std::string r0Source;
    {
        DictPtr td;
        try { td = database()->componentDict(targetName); } catch (...) { td = nullptr; }
        if (td && td->found("hansen"))
        {
            const auto b = Component::readHansenBlock(td->subDict("hansen"), targetName);
            target.dD = b.dD; target.dP = b.dP; target.dH = b.dH; target.Tref = b.Tref;
            target.origin = "measured: record hansen block";
            if (td->found("provenance") && td->subDict("provenance")->found("hansen"))
                target.origin += ", provenance origin "
                    + td->subDict("provenance")->subDict("hansen")->lookupWordOrDefault("origin", "?");
            if (b.hasR0) { R0 = b.R0; r0Source = "the target record's hansen.R0"; }
        }
        else
        {
            const Cand* hit = nullptr;
            for (const auto& e : estimates) if (e.name == targetName) hit = &e;
            if (!hit)
                refuse("the target '" + targetName + "' has no `hansen {}` block in its"
                       " record and no row in the estimates table.  Declare a record"
                       " with `hansen { dD; dP; dH; Tref; [R0]; }` and its source.");
            target = *hit; target.estimated = true;
        }
    }
    if (dict->found("R0"))
    {
        R0 = dict->lookupScalar("R0");
        r0Source = "declared in the op";
    }
    if (!(R0 > 0))
        refuse("no interaction radius: declare `R0 <value>;` (Pa^0.5) or give the target"
               " record `hansen.R0`.  RED = Ra/R0 needs it and a cut-off nobody"
               " measured is not invented.");

    if (!dict->found("T")) refuse("declares no `T` (stated beside every Tref; decides the phase check only).");
    const scalar T = dict->lookupScalar("T");
    const scalar P = dict->lookupScalarOrDefault("P", 101325.0);
    const int blends = static_cast<int>(dict->lookupScalarOrDefault("blends", 0));
    if (blends != 0 && blends != 2 && blends != 3)
        refuse("`blends " + std::to_string(blends) + ";` -- accepted 2 (pairs) or 3 (pairs and triples).");
    const scalar step = dict->lookupScalarOrDefault("step", 0.1);
    const int K = static_cast<int>(std::lround(1.0 / step));
    if (!(step > 0) || K < 3 || K > 50 || std::fabs(K * step - 1.0) > 1e-9)
        refuse("`step` must divide 1 exactly, between 0.02 and 0.333 (volume-fraction grid).");
    const std::size_t top = static_cast<std::size_t>(dict->lookupScalarOrDefault("top", 10));
    if (!dict->found("output")) refuse("declares no `output { file ...; }`.");
    const std::string outFile = dict->subDict("output")->lookupWord("file");
    records::refuseStandardsWrite("solventScreen", "file", outFile);

    // ---- the pool --------------------------------------------------------
    std::vector<Cand> pool;
    auto readMeasured = [&](const std::string& nm) -> bool
    {
        if (nm == targetName) return false;
        DictPtr d;
        try { d = database()->componentDict(nm); } catch (...) { return false; }
        if (!d || !d->found("hansen")) return false;
        Cand c;
        c.name = nm;
        const auto b = Component::readHansenBlock(d->subDict("hansen"), nm);
        c.dD = b.dD; c.dP = b.dP; c.dH = b.dH; c.Tref = b.Tref;
        c.origin = "measured";
        if (d->found("provenance") && d->subDict("provenance")->found("hansen"))
            c.origin += " (" + d->subDict("provenance")->subDict("hansen")->lookupWordOrDefault("origin", "?") + ")";
        pool.push_back(std::move(c));
        return true;
    };
    if (dict->found("solvents"))
    {
        for (const auto& nm : dict->lookupWordList("solvents"))
        {
            if (readMeasured(nm)) continue;
            bool done = false;
            for (const auto& e : estimates) if (e.name == nm) { pool.push_back(e); done = true; }
            if (!done) refuse("solvent '" + nm + "' has no `hansen {}` block and no estimate row.");
        }
    }
    else
    {
        std::vector<std::string> names;
        const fs::path dir = fs::path(database()->root()) / "standards" / "components";
        for (const auto& e : fs::directory_iterator(dir))
        {
            if (e.path().extension() != ".dat") continue;
            std::ifstream in(e.path());
            std::string txt((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
            if (txt.find("\nhansen") == std::string::npos) continue;
            names.push_back(e.path().stem().string());
        }
        std::sort(names.begin(), names.end());
        for (const auto& nm : names) readMeasured(nm);
        if (wantEst)
            for (const auto& e : estimates)
            {
                bool dup = e.name == targetName;
                for (const auto& p : pool) if (p.name == e.name) dup = true;
                if (!dup) pool.push_back(e);
            }
    }
    if (pool.empty()) refuse("the candidate pool is empty.");
    std::size_t nMeas = 0, nEst = 0;
    for (const auto& c : pool) (c.estimated ? nEst : nMeas)++;

    bool anyAway = std::fabs(target.Tref - T) > 0.5;
    for (const auto& c : pool) if (std::fabs(c.Tref - T) > 0.5) anyAway = true;
    if (anyAway)
        AdvisoryLog::instance().add("extrapolation", "warning", "solventScreen '" + opName + "'",
            "the Hansen parameters are held constant at their reference temperature(s) and used at T = "
            + fmt(T, 2) + " K -- no temperature correction exists in this engine");

    // ---- the glass box -----------------------------------------------------
    std::cout << "\n  [solventScreen]  Ra^2 = 4 (dD - dD,t)^2 + (dP - dP,t)^2 + (dH - dH,t)^2"
                 "      Hansen (1967), Eq. 8.2\n"
                 "                   RED = Ra / R0   (inside the sphere when RED < 1)\n"
                 "                   delta_k,mix = sum_i phi_i delta_k,i (k = D, P, H) -- the"
                 " VOLUME-FRACTION RULE, an approximation:\n"
                 "                   no excess volume, each solvent keeps its own split.\n"
              << "  target  " << targetName << "  dD " << fmt(target.dD / MPA, 2) << "  dP "
              << fmt(target.dP / MPA, 2) << "  dH " << fmt(target.dH / MPA, 2) << " MPa^0.5  ("
              << target.origin << ")\n  R0 = " << fmt(R0 / MPA, 3) << " MPa^0.5 (" << r0Source << ")\n"
              << "  pool    " << pool.size() << " solvents: " << nMeas << " measured"
              << (nEst ? ", " + std::to_string(nEst) + " ESTIMATED (group contribution, flagged; " + std::to_string(nPartial) + " partial estimates skipped: a missing contribution leaves no triple)"
                       : std::string(wantEst ? "" : "; `estimated yes;` would add the group-contribution estimates"))
              << "\n  T = " << fmt(T, 2) << " K; parameters HELD at each Tref (no correction exists);"
                 " T decides the phase check only.\n";

    // ---- pure ranking -----------------------------------------------------
    for (auto& c : pool) { c.Ra = ra(c.dD, c.dP, c.dH, target); c.RED = c.Ra / R0; }
    std::vector<std::size_t> order(pool.size());
    for (std::size_t i = 0; i < order.size(); ++i) order[i] = i;
    std::stable_sort(order.begin(), order.end(),
                     [&](std::size_t a, std::size_t b) { return pool[a].RED < pool[b].RED; });
    std::size_t nInside = 0;
    for (const auto& c : pool) if (c.RED < 1.0) ++nInside;

    std::cout << "\n  PURE SOLVENTS ranked by RED (top " << std::min(top * 2, pool.size())
              << " of " << pool.size() << "; the CSV holds all)\n  rank  "
              << std::left << std::setw(26) << "solvent" << std::right << std::setw(8) << "dD"
              << std::setw(8) << "dP" << std::setw(8) << "dH" << std::setw(9) << "Ra"
              << std::setw(8) << "RED" << "  source\n";
    for (std::size_t r = 0; r < std::min(top * 2, pool.size()); ++r)
    {
        const Cand& c = pool[order[r]];
        std::cout << "  " << std::setw(4) << r + 1 << "  " << std::left << std::setw(26)
                  << c.name.substr(0, 25) << std::right << std::setw(8) << fmt(c.dD / MPA, 2)
                  << std::setw(8) << fmt(c.dP / MPA, 2) << std::setw(8) << fmt(c.dH / MPA, 2)
                  << std::setw(9) << fmt(c.Ra / MPA, 3) << std::setw(8) << fmt(c.RED, 3)
                  << "  " << c.origin << (c.RED < 1.0 ? "  inside" : "") << "\n";
    }
    std::cout << "  " << nInside << " of " << pool.size() << " solvents inside the sphere (RED < 1).\n";

    // ---- the phase check: what can decide ----------------------------------
    std::string checkNote;
    bool canCheckModel = false;
    std::size_t liqIdx = 0;
    {
        const auto liquids = thermo.phasesOfType("liquid");
        if (!thermo.hasActivity() || liquids.empty())
            checkNote = "the case declares no liquid activity model";
        else if (thermo.activity().modelName() == "ideal")
            checkNote = "the case's liquid is `ideal` (gamma = 1 can never demix)";
        else { canCheckModel = true; liqIdx = liquids.front(); }
    }
    auto pkgIndex = [&](const std::string& nm) -> long
    {
        for (std::size_t i = 0; i < thermo.n(); ++i) if (thermo.comp(i).name() == nm) return static_cast<long>(i);
        return -1;
    };
    //  Mole fractions need the liquid molar volume: only for set members that
    //  are package components (the route of the package, not a stored datum).
    auto phaseOf = [&](const Blend& b) -> std::string
    {
        if (!canCheckModel) return "notChecked";
        sVector z(thermo.n(), 0.0);
        scalar nsum = 0;
        for (int k = 0; k < b.n; ++k)
        {
            const long ix = pkgIndex(pool[b.id[k]].name);
            if (ix < 0) return "notChecked";
            const scalar V = thermo.liquidMolarVolumeOf(static_cast<std::size_t>(ix), T);
            if (!(V > 0)) return "notChecked";
            const scalar nk = b.phi[k] / V;
            z[static_cast<std::size_t>(ix)] = nk;
            nsum += nk;
        }
        for (auto& v : z) v /= nsum;
        if (b.n == 2 && ApproximationAuthorisation::instance().authorisesIdealPair(
                            pool[b.id[0]].name, pool[b.id[1]].name))
            return "notChecked";
        const auto st = solver::michelsenTPD(thermo.phase(liqIdx), T, P, z);
        return st.unstable ? "twoPhase" : (st.marginal ? "homogeneous(marginal)" : "homogeneous");
    };

    // ---- blends ----------------------------------------------------------------
    std::vector<Blend> best2, best3;
    std::size_t nTwoPhaseSkipped = 0;
    const std::size_t cap = 4000;
    auto scan = [&](int nSolv, std::vector<Blend>& out)
    {
        auto worse = [](const Blend& a, const Blend& b) { return a.RED < b.RED; };
        std::priority_queue<Blend, std::vector<Blend>, decltype(worse)> heap(worse);
        const std::size_t N = pool.size();
        auto consider = [&](Blend b)
        {
            if (heap.size() < cap) heap.push(b);
            else if (b.RED < heap.top().RED) { heap.pop(); heap.push(b); }
        };
        if (nSolv == 2)
        {
            for (std::size_t i = 0; i < N; ++i)
                for (std::size_t j = i + 1; j < N; ++j)
                {
                    Blend bb; bb.n = 2; bb.id[0] = i; bb.id[1] = j; bb.RED = 1e300;
                    for (int a = 1; a < K; ++a)
                    {
                        const scalar f = static_cast<scalar>(a) / K;
                        const scalar dD = (1 - f) * pool[i].dD + f * pool[j].dD;
                        const scalar dP = (1 - f) * pool[i].dP + f * pool[j].dP;
                        const scalar dH = (1 - f) * pool[i].dH + f * pool[j].dH;
                        const scalar r = ra(dD, dP, dH, target) / R0;
                        if (r < bb.RED) { bb.RED = r; bb.phi[0] = 1 - f; bb.phi[1] = f; }
                    }
                    consider(bb);
                }
        }
        else
        {
            for (std::size_t i = 0; i < N; ++i)
                for (std::size_t j = i + 1; j < N; ++j)
                    for (std::size_t l = j + 1; l < N; ++l)
                    {
                        Blend bb; bb.n = 3; bb.id[0] = i; bb.id[1] = j; bb.id[2] = l; bb.RED = 1e300;
                        for (int a = 1; a < K; ++a)
                            for (int c = 1; a + c < K; ++c)
                            {
                                const scalar fj = static_cast<scalar>(a) / K, fl = static_cast<scalar>(c) / K;
                                const scalar fi = 1 - fj - fl;
                                const scalar dD = fi * pool[i].dD + fj * pool[j].dD + fl * pool[l].dD;
                                const scalar dP = fi * pool[i].dP + fj * pool[j].dP + fl * pool[l].dP;
                                const scalar dH = fi * pool[i].dH + fj * pool[j].dH + fl * pool[l].dH;
                                const scalar r = ra(dD, dP, dH, target) / R0;
                                if (r < bb.RED) { bb.RED = r; bb.phi[0] = fi; bb.phi[1] = fj; bb.phi[2] = fl; }
                            }
                        consider(bb);
                    }
        }
        while (!heap.empty()) { out.push_back(heap.top()); heap.pop(); }
        std::reverse(out.begin(), out.end());     // best first
        for (auto& b : out)
        {
            b.Ra = b.RED * R0;
            for (int k = 0; k < b.n; ++k) b.anyEstimated = b.anyEstimated || pool[b.id[k]].estimated;
        }
    };
    auto settle = [&](std::vector<Blend>& v)
    {   //  phase words down the ranking; a twoPhase blend is refused and skipped
        std::vector<Blend> kept;
        for (auto& b : v)
        {
            b.phase = phaseOf(b);
            if (b.phase == "twoPhase") { ++nTwoPhaseSkipped; continue; }
            kept.push_back(b);
            if (kept.size() >= std::max<std::size_t>(top, 50)) break;
        }
        v.swap(kept);
    };
    if (blends >= 2) { scan(2, best2); settle(best2); }
    if (blends >= 3) { scan(3, best3); settle(best3); }

    auto printBlends = [&](const char* title, const std::vector<Blend>& v)
    {
        std::cout << "\n  " << title << " (best point per solvent set, volume fractions, grid step "
                  << fmt(step, 3) << ", top " << std::min(top, v.size()) << ")\n  rank  "
                  << std::left << std::setw(58) << "blend (phi)" << std::right << std::setw(8) << "RED"
                  << "  one liquid?   flag\n";
        for (std::size_t r = 0; r < std::min(top, v.size()); ++r)
        {
            const Blend& b = v[r];
            std::string lab;
            for (int k = 0; k < b.n; ++k)
                lab += (k ? " + " : "") + pool[b.id[k]].name.substr(0, 14) + " " + fmt(b.phi[k], 2);
            std::cout << "  " << std::setw(4) << r + 1 << "  " << std::left << std::setw(58) << lab
                      << std::right << std::setw(8) << fmt(b.RED, 3) << "  " << std::left
                      << std::setw(14) << b.phase << std::right
                      << (b.anyEstimated ? "includes an ESTIMATED solvent" : "") << "\n";
        }
    };
    if (blends >= 2) printBlends("BEST TWO-SOLVENT BLENDS", best2);
    if (blends >= 3) printBlends("BEST THREE-SOLVENT BLENDS", best3);
    if (blends)
    {
        if (!canCheckModel || nTwoPhaseSkipped == 0)
            std::cout << "  ";
        if (!canCheckModel)
            std::cout << "ONE LIQUID? NOT CHECKED -- " << checkNote << ".  DEBT: the pool is the catalogue, not the"
                         " case's thermophysical system; list the solvents in components ( ) with a non-ideal liquid"
                         " model to have the tangent-plane test decide each blend.\n";
        else
            std::cout << "  " << nTwoPhaseSkipped << " blend(s) REFUSED as twoPhase by the case's "
                      << thermo.activity().modelName() << " model (solvents outside the package read `notChecked`).\n";
        std::cout << "  RED < 1 is an affinity inside the solute's sphere, not a solubility; ties near RED = 0 are"
                     " common in a triple, so the ranking is a shortlist for the bench, not a recommendation.\n";
    }

    // ---- diagnostics -------------------------------------------------------------
    diag_["n_pool"] = static_cast<scalar>(pool.size());
    diag_["n_measured"] = static_cast<scalar>(nMeas);
    diag_["n_estimated"] = static_cast<scalar>(nEst);
    diag_["n_inside_pure"] = static_cast<scalar>(nInside);
    diag_["R0_MPa05"] = R0 / MPA;
    diag_["RED_best_pure"] = pool[order[0]].RED;
    if (!best2.empty()) diag_["RED_best_blend2"] = best2.front().RED;
    if (!best3.empty()) diag_["RED_best_blend3"] = best3.front().RED;
    for (std::size_t r = 0; r < std::min<std::size_t>(top, pool.size()); ++r)
        diag_["RED_" + pool[order[r]].name] = pool[order[r]].RED;
    head_ = { "RED_best_pure", "n_inside_pure" };

    // ---- CSV ----------------------------------------------------------------
    {
        std::ofstream csv(outFile);
        if (!csv.is_open()) refuse("cannot open output file '" + outFile + "'");
        csv << "kind,rank,solvent1,solvent2,solvent3,phi1,phi2,phi3,source,dD_MPa05,dP_MPa05,dH_MPa05,Ra_MPa05,RED,one_liquid\n";
        csv << std::setprecision(10);
        for (std::size_t r = 0; r < pool.size(); ++r)
        {
            const Cand& c = pool[order[r]];
            csv << "pure," << r + 1 << ',' << c.name << ",,,1,,," << (c.estimated ? "estimated" : "measured")
                << ',' << c.dD / MPA << ',' << c.dP / MPA << ',' << c.dH / MPA << ',' << c.Ra / MPA
                << ',' << c.RED << ",pure\n";
        }
        auto emit = [&](const char* kind, const std::vector<Blend>& v)
        {
            for (std::size_t r = 0; r < v.size(); ++r)
            {
                const Blend& b = v[r];
                scalar dD = 0, dP = 0, dH = 0;
                for (int k = 0; k < b.n; ++k)
                { dD += b.phi[k] * pool[b.id[k]].dD; dP += b.phi[k] * pool[b.id[k]].dP; dH += b.phi[k] * pool[b.id[k]].dH; }
                csv << kind << ',' << r + 1;
                for (int k = 0; k < 3; ++k) csv << ',' << (k < b.n ? pool[b.id[k]].name : "");
                for (int k = 0; k < 3; ++k) { csv << ','; if (k < b.n) csv << b.phi[k]; }
                csv << ',' << (b.anyEstimated ? "includesEstimated" : "measured")
                    << ',' << dD / MPA << ',' << dP / MPA << ',' << dH / MPA << ',' << b.Ra / MPA
                    << ',' << b.RED << ',' << b.phase << '\n';
            }
        };
        emit("blend2", best2);
        emit("blend3", best3);
    }

    // ---- result block ---------------------------------------------------------
    {
        std::ostringstream j;
        j << "{ \"op\": " << jstr(opName) << ", \"target\": " << jstr(targetName)
          << ", \"R0_Pa05\": " << jnum(R0) << ", \"R0_source\": " << jstr(r0Source)
          << ", \"T_K\": " << jnum(T) << ", \"nMeasured\": " << nMeas << ", \"nEstimated\": " << nEst
          << ", \"parametersHeldAtTref\": true, \"mixtureRule\": \"volume-fraction average\""
          << ", \"oneLiquidChecked\": " << (canCheckModel ? "true" : "false")
          << ", \"csv\": " << jstr(outFile) << ", \"pure\": [";
        for (std::size_t r = 0; r < std::min<std::size_t>(pool.size(), 100); ++r)
        {
            const Cand& c = pool[order[r]];
            j << (r ? ", " : "") << "{ \"solvent\": " << jstr(c.name) << ", \"source\": "
              << jstr(c.estimated ? "estimated" : "measured") << ", \"Ra_Pa05\": " << jnum(c.Ra)
              << ", \"RED\": " << jnum(c.RED) << " }";
        }
        j << "], \"blends\": [";
        bool first = true;
        for (const auto* v : { &best2, &best3 })
            for (std::size_t r = 0; r < std::min(top, v->size()); ++r)
            {
                const Blend& b = (*v)[r];
                j << (first ? "" : ", ") << "{ \"n\": " << b.n << ", \"solvents\": [";
                for (int k = 0; k < b.n; ++k) j << (k ? ", " : "") << jstr(pool[b.id[k]].name);
                j << "], \"phi\": [";
                for (int k = 0; k < b.n; ++k) j << (k ? ", " : "") << jnum(b.phi[k]);
                j << "], \"RED\": " << jnum(b.RED) << ", \"oneLiquid\": " << jstr(b.phase) << " }";
                first = false;
            }
        j << "] }";
        block_ = j.str();
    }
    (void)verbosity;
    return 0;
}

} // namespace Choupo
