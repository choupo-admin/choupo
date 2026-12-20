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

#include "IntegerSearch.H"

#include <algorithm>
#include <cmath>
#include <map>
#include <set>
#include <stdexcept>

namespace Choupo {
namespace solver {

namespace
{

//  a better than b: Solved by f, then Infeasible by violation, then Failed.
bool better(const IntegerTrial& a, const IntegerTrial& b)
{
    if (a.status != b.status) return a.status < b.status;
    if (a.status == IntegerTrial::Status::Solved)     return a.f < b.f;
    if (a.status == IntegerTrial::Status::Infeasible) return a.violation < b.violation;
    return false;
}

scalar halton(long i, long base)
{
    scalar r = 0.0, f = 1.0;
    for (; i > 0; i /= base) { f /= static_cast<scalar>(base); r += f * static_cast<scalar>(i % base); }
    return r;
}

} // namespace

IntegerSearchResult integerSearch(const IntegerBlock& solve, const IntVector& start,
                                  const IntVector& lo, const IntVector& hi,
                                  const IntegerSearchOptions& opts)
{
    const std::size_t n = start.size();
    if (n == 0 || lo.size() != n || hi.size() != n)
        throw std::runtime_error("integerSearch: start, lo and hi must have one entry"
                                 " per integer variable");
    IntegerSearchResult R;
    R.combinations = 1.0;
    for (std::size_t j = 0; j < n; ++j)
    {
        if (lo[j] > hi[j]) throw std::runtime_error("integerSearch: an empty range");
        R.combinations *= static_cast<double>(hi[j] - lo[j] + 1);
    }

    std::map<IntVector, std::size_t> done;       // z -> its place in R.trials
    bool budget = false;
    const IntegerTrial* best = nullptr;
    R.trials.reserve(static_cast<std::size_t>(std::max(1, opts.maxSubproblems)));

    //  Solves the z not solved yet, within the budget; false when it ran out.
    auto run = [&](const std::vector<IntVector>& zs, const sVector& warm, const std::string& why)
    {
        std::vector<IntVector> send;
        std::set<IntVector>    seen;
        for (const IntVector& z : zs)
        {
            if (done.count(z) || !seen.insert(z).second) continue;
            if (static_cast<int>(R.trials.size() + send.size()) >= opts.maxSubproblems)
            { budget = true; break; }
            send.push_back(z);
        }
        if (send.empty()) return;
        std::vector<IntegerTrial> got = solve(send, warm);
        if (got.size() != send.size())
            throw std::runtime_error("integerSearch: the solver answered a different"
                                     " number of subproblems than it was asked");
        for (std::size_t k = 0; k < got.size(); ++k)
        {
            got[k].z = send[k];
            if (got[k].status == IntegerTrial::Status::Solved && !std::isfinite(got[k].f))
                got[k].status = IntegerTrial::Status::Failed;
            done[send[k]] = R.trials.size();
            R.trials.push_back(got[k]);          // reserved: no reallocation
            if (!best || better(R.trials.back(), *best)) best = &R.trials.back();
        }
        if (opts.onBlock) opts.onBlock(got, why, best);
    };

    R.exhaustive = opts.mode == IntegerSearchOptions::Mode::Exhaustive
                || (opts.mode == IntegerSearchOptions::Mode::Auto
                    && R.combinations <= static_cast<double>(opts.enumerateUpTo));
    if (R.exhaustive)
    {
        if (R.combinations > static_cast<double>(opts.maxSubproblems))
            throw std::runtime_error("integerSearch: the exhaustive search has "
                + std::to_string(static_cast<long long>(R.combinations))
                + " combinations and maxSubproblems is "
                + std::to_string(opts.maxSubproblems));
        std::vector<IntVector> all;
        IntVector z = lo;
        for (;;)
        {
            all.push_back(z);
            std::size_t j = n;
            while (j > 0 && z[j - 1] == hi[j - 1]) { z[j - 1] = lo[j - 1]; --j; }
            if (j == 0) break;
            ++z[j - 1];
        }
        run(all, {}, "every combination");
        //  A subproblem with no state from the common start may have one from its
        //  neighbour's solution: each failed z is tried once more beside the best
        //  solved one, and again while that keeps opening new neighbours.
        std::set<std::pair<IntVector, IntVector>> tried;
        for (bool opened = true; opened;)
        {
            opened = false;
            std::map<IntVector, std::vector<IntVector>> from;      // neighbour -> failed z
            for (const auto& t : R.trials)
            {
                if (t.status != IntegerTrial::Status::Failed) continue;
                const IntegerTrial* nb = nullptr;
                for (std::size_t j = 0; j < n; ++j)
                    for (int sgn : {1, -1})
                    {
                        IntVector c = t.z;
                        c[j] += sgn;
                        const auto it = done.find(c);
                        if (it == done.end()) continue;
                        const IntegerTrial& s = R.trials[it->second];
                        if (s.status == IntegerTrial::Status::Solved && !s.x.empty()
                            && !tried.count({t.z, c}) && (!nb || better(s, *nb))) nb = &s;
                    }
                if (nb) { from[nb->z].push_back(t.z); tried.insert({t.z, nb->z}); }
            }
            for (const auto& [src, zs] : from)
            {
                std::vector<IntegerTrial> got = solve(zs, R.trials[done[src]].x);
                for (std::size_t k = 0; k < got.size(); ++k)
                {
                    got[k].z = zs[k];
                    if (got[k].status == IntegerTrial::Status::Failed) continue;
                    IntegerTrial& slot = R.trials[done[zs[k]]];
                    slot = got[k];
                    opened = true;
                    if (better(slot, *best)) best = &slot;
                }
                if (opts.onBlock) opts.onBlock(got, "failed before, from a neighbour", best);
            }
        }
        for (const auto& t : R.trials) R.unknown += t.status == IntegerTrial::Status::Failed;
        R.complete = true;
        R.reason   = "every combination solved";
    }
    else
    {
        static const long primes[] = {2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37};
        if (n > std::size(primes))
            throw std::runtime_error("integerSearch: at most "
                + std::to_string(std::size(primes)) + " integer variables");
        const IntegerTrial* bestStart = nullptr; // where the winning descent ended
        std::vector<IntVector> lastRing;
        for (int s = 0; s < std::max(1, opts.starts) && !budget; ++s)
        {
            IntVector z = start;
            if (s > 0)
                for (std::size_t j = 0; j < n; ++j)
                    z[j] = lo[j] + std::min(hi[j] - lo[j], static_cast<long>(
                        halton(s, primes[j]) * static_cast<scalar>(hi[j] - lo[j] + 1)));
            for (std::size_t j = 0; j < n; ++j) z[j] = std::clamp(z[j], lo[j], hi[j]);
            run({z}, {}, "start " + std::to_string(s + 1));
            if (!done.count(z)) break;
            const IntegerTrial* at = &R.trials[done[z]];
            IntVector step(n);
            for (std::size_t j = 0; j < n; ++j) step[j] = std::max(1L, (hi[j] - lo[j]) / 4);

            while (!budget)
            {
                auto inside = [&](const IntVector& c)
                {
                    for (std::size_t j = 0; j < n; ++j) if (c[j] < lo[j] || c[j] > hi[j]) return false;
                    return true;
                };
                //  The best of a ring of neighbours, solved as one block.
                auto poll = [&](const std::vector<IntVector>& ring, const std::string& why)
                {
                    const IntegerTrial* from = at;
                    run(ring, from->x, why);
                    for (const IntVector& c : ring)
                        if (auto it = done.find(c); it != done.end()
                            && better(R.trials[it->second], *at)) at = &R.trials[it->second];
                    return at != from;
                };
                std::vector<IntVector> axial;
                for (std::size_t j = 0; j < n; ++j)
                    for (int sgn : {1, -1})
                    {
                        IntVector c = at->z;
                        c[j] += sgn * step[j];
                        if (inside(c)) axial.push_back(c);
                    }
                if (poll(axial, "one integer moved")) continue;
                if (budget) break;
                if (*std::max_element(step.begin(), step.end()) > 1)
                {
                    for (long& v : step) v = std::max(1L, v / 2);
                    continue;
                }
                std::vector<IntVector> pairs;
                for (std::size_t j = 0; j < n; ++j)
                    for (std::size_t k = j + 1; k < n; ++k)
                        for (int a : {1, -1})
                            for (int b : {1, -1})
                            {
                                IntVector c = at->z;
                                c[j] += a; c[k] += b;
                                if (inside(c)) pairs.push_back(c);
                            }
                if (poll(pairs, "two integers moved")) continue;
                if (budget) break;
                if (!bestStart || better(*at, *bestStart))
                {
                    bestStart = at;
                    lastRing  = axial;
                    lastRing.insert(lastRing.end(), pairs.begin(), pairs.end());
                }
                break;
            }
        }
        //  The claim is about `best`: the ring around it was solved whole only if
        //  the descent that ended there did so.
        R.complete = !budget && bestStart && !better(*best, *bestStart);
        if (R.complete) best = bestStart;        // of two equal ones, the one proved
        R.reason = budget ? "the budget of subproblems ran out"
                          : "no better neighbour from any start";
        if (R.complete)
            for (const IntVector& c : lastRing)
                R.unknown += R.trials[done[c]].status == IntegerTrial::Status::Failed;
    }
    R.subproblems = static_cast<int>(R.trials.size());
    if (best)
    {
        R.best  = *best;
        R.found = best->status == IntegerTrial::Status::Solved;
    }
    return R;
}

} // namespace solver
} // namespace Choupo
