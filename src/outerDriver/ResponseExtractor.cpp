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

#include <algorithm>
#include <cmath>
#include <ostream>
#include "ResponseExtractor.H"
#include "postProcessing/views/RunPublications.H"

#include <stdexcept>
#include <string>
#include <utility>

namespace Choupo {

namespace {

// Mixture molar mass (kg/kmol) for a stream's composition.  Returns 0 when
// the composition length disagrees with the component list (callers fall
// back to molar F); preserves the historic DesignSpec behaviour exactly.
scalar MW_mix(const SimulationResult& r, const sVector& z)
{
    if (r.componentNames.size() != z.size()) return 0.0;
    scalar mw = 0.0;
    for (std::size_t i = 0; i < z.size(); ++i)
    {
        auto it = r.componentMolarMass.find(r.componentNames[i]);
        if (it != r.componentMolarMass.end()) mw += z[i] * it->second;
    }
    return mw;
}

//  WHERE THE OWNER'S NAME ENDS (DEV.md 4c C69).  A response is `owner.field`
//  -- a unit and one of its KPIs, or a stream and one of its fields -- and an
//  owner in a SECTORED plant is itself dotted (`CONVERTER.Bed1.T_out`).  The
//  name is never split by a rule about names: each dot is tried, left to
//  right, against the result's OWN unit and stream lists, and the first
//  split that names an owner the run actually has wins.  On a flat case the
//  first dot is the only candidate, so every key resolves exactly as it did.
std::pair<std::string, std::string> ownerAndField(const SimulationResult& r,
                                                  const std::string&      key)
{
    for (auto dot = key.find('.'); dot != std::string::npos;
         dot = key.find('.', dot + 1))
    {
        const std::string a = key.substr(0, dot), b = key.substr(dot + 1);
        auto itU = r.kpis.find(a);
        if (itU != r.kpis.end() && itU->second.count(b)) return { a, b };
        if (r.streams.count(a)) return { a, b };
    }
    const auto dot = key.find('.');
    return { key.substr(0, dot), key.substr(dot + 1) };
}

} // anonymous namespace

scalar extractResponse(const SimulationResult& r,
                       const std::string&      key,
                       const std::string&      ctx)
{
    const auto dot = key.find('.');
    if (dot == std::string::npos)
        throw std::runtime_error(ctx + ": response key '" + key
            + "' is not in 'unit.kpi' or 'stream.field' format");

    const auto [a, b] = ownerAndField(r, key);

    // First try unit KPIs.
    auto itU = r.kpis.find(a);
    if (itU != r.kpis.end())
    {
        auto itK = itU->second.find(b);
        if (itK != itU->second.end()) return itK->second;
    }

    // Then stream fields (canonical SI).
    auto itS = r.streams.find(a);
    if (itS != r.streams.end())
    {
        const auto& s = itS->second;
        if (b == "F"     ) return s.F;                    // kmol/s
        if (b == "F_mass") return s.F * MW_mix(r, s.z);   // kg/s
        if (b == "T"     ) return s.T;                    // K
        if (b == "P"     ) return s.P;                    // Pa
        if (b == "vf"    ) return s.vf;                   // -
        //  C629 S1: the stream's SOLVED pH, read from the speciation block
        //  the flowsheet's post-solve pass (or the producing unit) already
        //  wrote -- the one home; no second speciation here.  Refused by
        //  name when the stream carries no valid solved pH.
        if (b == "pH")
        {
            if (s.speciation && s.speciation->pH_valid
                && s.speciation->equilibriumValidHere)
                return s.speciation->pH;
            throw std::runtime_error(ctx + ": stream '" + a + "' has no"
                " solved pH: the block exists only on an all-liquid stream"
                " (vf = 0) of a package with a reactive aqueous network"
                " (thermoPhysPropDict `aqueous` chemistry), and a stream"
                " carried across a model boundary or moved in T/P since its"
                " equilibrium is stale.  Remedy: give the case a reactive"
                " package and read the pH of a liquid stream, e.g."
                " `<stream>.pH` of a mixer outlet.");
        }
        //  C585 S1b (E41): a composition field is read from the stream's
        //  PUBLICATION (the one home): x_<c> | w_<c> | m_<c> | wpct_<c>.
        for (const char* pre : { "x_", "w_", "m_", "wpct_" })
            if (b.rfind(pre, 0) == 0)
            {
                //  C1012 E7: an empty stream has no composition; its component
                //  FLOW is zero and is answered.
                if (s.F == 0.0 && std::string(pre) != "m_"
                    && std::all_of(s.z.begin(), s.z.end(), [](scalar v) { return v == 0.0; })
                    && std::all_of(s.s.begin(), s.s.end(), [](scalar v) { return v == 0.0; }))
                    throw std::runtime_error(ctx + ": stream '" + a + "' is EMPTY (F = 0), so it"
                        " has no composition and '" + b + "' does not exist there.  Remedy: ask for"
                        " a flow (F, F_mass, m_<c>), or limit a mole fraction without its division,"
                        " `terms ( { kpi " + a + ".m_<c>; weight 1 h/kg; } { kpi " + a + ".F; weight"
                        " -<limit * MW> h/kmol; } ); atMost 0;`.");
                for (const auto& pub : views::publicationsOfRun(r))
                    if (pub.name == "stream:" + a)
                    {
                        auto it = pub.diagnostics.find(b);
                        if (it != pub.diagnostics.end()) return it->second;
                    }
                throw std::runtime_error(ctx + ": stream '" + a
                    + "' publishes no '" + b + "' (a component of this case"
                      " is named after the prefix)");
            }
        throw std::runtime_error(ctx + ": unknown stream field '" + b
            + "' (allowed: F (kmol/s) | F_mass (kg/s) | T | P | vf | pH | x_<c> |"
              " w_<c> | m_<c> (kg/s) | wpct_<c> (wt %))");
    }

    throw std::runtime_error(ctx + ": response '" + key
        + "' did not resolve to a unit KPI or to a stream field");
}

Dimensions expectedResponseDimensions(const SimulationResult& r,
                                      const std::string&      key)
{
    const auto dot = key.find('.');
    if (dot == std::string::npos) return Dims::dimensionless;
    const auto [a, b] = ownerAndField(r, key);

    // KPI side: dimensionless (no metadata available).
    if (r.kpis.count(a)) return Dims::dimensionless;

    if (r.streams.count(a))
    {
        if (b == "F"     ) return Dims::molarFlow;
        if (b == "F_mass") return Dims::massFlow;
        if (b == "T"     ) return Dims::temperature;
        if (b == "P"     ) return Dims::pressure;
        if (b == "vf"    ) return Dims::dimensionless;
        if (b.rfind("m_", 0) == 0) return Dims::massFlow;
    }
    return Dims::dimensionless;
}

std::string simulationFailure(const SimulationResult& r)
{
    if (!r.converged)
        return "the simulation did not converge (the flowsheet answered"
               " converged = false: its recycle stopped at recycleMaxIter"
               " or does not close on a tear variable)";
    return {};
}

std::string sweepFailureReason(const std::string& text)
{
    if (text.rfind("the simulation did not converge", 0) == 0)
        return "not_converged";
    if (text.find("budget_exhausted") != std::string::npos)
        return "budget_exhausted";   // a deterministic effort bound, E43
    std::string t = text;
    for (char& c : t)
        if (c == ',' || c == '\n' || c == '\r' || c == '"') c = ' ';
    const std::string pre = "simulator FAILED: ";
    if (t.rfind(pre, 0) == 0) t = t.substr(pre.size());
    //  drop the "<Class> '<name>': " prefix: the refusal itself is the reason
    const auto q = t.find("': ");
    if (q != std::string::npos && q < 60) t = t.substr(q + 3);
    const auto cut = t.find(':');
    if (cut != std::string::npos && cut > 20) t = t.substr(0, cut);
    if (t.size() > 60) t.resize(60);
    while (!t.empty() && t.back() == ' ') t.pop_back();
    for (char& c : t) if (c == ' ') c = '_';   // one pinnable token, no quoting
    return t;
}

void printSweepSummary(std::ostream&                           os,
                       const std::vector<std::string>&         knobs,
                       std::size_t                             nA,
                       std::size_t                             nB,
                       const std::vector<bool>&                ok,
                       const std::vector<std::string>&         responses,
                       const std::vector<std::vector<scalar>>& values)
{
    const std::size_t n = ok.size();
    std::size_t nOk = 0;
    for (bool b : ok) if (b) ++nOk;
    os << "  Summary:  " << nOk << " converged / " << (n - nOk)
       << " failed of " << n << " points.\n";

    // contiguous failed holes, in point order
    std::string holes;
    for (std::size_t p = 0; p < n;)
    {
        if (ok[p]) { ++p; continue; }
        std::size_t q = p;
        while (q + 1 < n && !ok[q + 1]) ++q;
        if (!holes.empty()) holes += ", ";
        holes += (q == p) ? std::to_string(p)
                          : std::to_string(p) + "-" + std::to_string(q);
        p = q + 1;
    }
    if (!holes.empty())
        os << "  Failed holes (point index): " << holes << "\n";

    // knobs the responses did not respond to
    auto moves = [&](std::size_t axis) -> bool
    {
        const std::size_t outer = (axis == 0) ? nB : nA;
        const std::size_t inner = (axis == 0) ? nA : nB;
        for (std::size_t r = 0; r < responses.size(); ++r)
            for (std::size_t o = 0; o < outer; ++o)
            {
                scalar lo = 1e300, hi = -1e300, mag = 0;
                std::size_t cnt = 0;
                for (std::size_t k = 0; k < inner; ++k)
                {
                    const std::size_t p = (axis == 0) ? k * nB + o : o * nB + k;
                    if (p >= n || !ok[p]) continue;
                    const scalar v = values[p][r];
                    if (!(v == v)) continue;
                    lo = std::min(lo, v); hi = std::max(hi, v);
                    mag = std::max(mag, std::abs(v)); ++cnt;
                }
                if (cnt >= 2 && (hi - lo) > 1e-9 * std::max(mag, 1e-300))
                    return true;
            }
        return false;
    };
    //  C585 S1b (E45): a response that does not move along a knob that moves
    //  ANOTHER response.  No physics guessed: the table is read as it is.
    auto movesResp = [&](std::size_t axis, std::size_t r) -> bool
    {
        const std::size_t outer = (axis == 0) ? nB : nA;
        const std::size_t inner = (axis == 0) ? nA : nB;
        for (std::size_t o = 0; o < outer; ++o)
        {
            scalar lo = 1e300, hi = -1e300, mag = 0;
            std::size_t cnt = 0;
            for (std::size_t k = 0; k < inner; ++k)
            {
                const std::size_t p = (axis == 0) ? k * nB + o : o * nB + k;
                if (p >= n || !ok[p] || r >= values[p].size()) continue;
                const scalar v = values[p][r];
                if (!(v == v)) continue;
                lo = std::min(lo, v); hi = std::max(hi, v);
                mag = std::max(mag, std::abs(v)); ++cnt;
            }
            if (cnt >= 2 && (hi - lo) > 1e-6 * std::max(mag, 1e-300))
                return true;
        }
        return false;
    };
    if (nOk >= 2 && responses.size() >= 2)
        for (std::size_t a = 0; a < knobs.size(); ++a)
        {
            if (!moves(a)) continue;           // reported below as a whole
            for (std::size_t r = 0; r < responses.size(); ++r)
                if (!movesResp(a, r))
                    os << "  Response " << responses[r] << " does not depend"
                          " on knob " << knobs[a] << " (identical to 6 figures"
                          " over the converged points): fixed by a balance, or"
                          " read from nothing the knob changes.\n";
        }
    for (std::size_t a = 0; a < knobs.size(); ++a)
    {
        std::size_t cnt = 0;
        for (bool b : ok) if (b) ++cnt;
        if (cnt < 2) break;
        if (!moves(a))
            os << "  Did not respond: no response changed along '" << knobs[a]
               << "' (over the converged points); the knob is read by nothing"
                  " the responses see, or is fixed by a balance.\n";
    }
}

} // namespace Choupo
