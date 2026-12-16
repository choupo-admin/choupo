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
Namespace
    Choupo::views

Description
    See HeadlineResolve.H.
\*---------------------------------------------------------------------------*/

#include "postProcessing/views/HeadlineResolve.H"

#include <map>
#include <stdexcept>

namespace Choupo {
namespace views {

namespace {

std::string publishedKeys(const Publication& p)
{
    std::string s;
    std::size_t n = 0;
    for (const auto& kv : p.diagnostics)
    {
        if (n++ == 30) { s += ", ... (" + std::to_string(p.diagnostics.size() - 30) + " more)"; break; }
        s += (s.empty() ? "" : ", ") + kv.first;
    }
    return s.empty() ? std::string("(none)") : s;
}

} // namespace

std::vector<ResolvedHeadline> resolveHeadlines(
    const std::vector<FlatUnit>&                                topology,
    const std::map<std::string, std::vector<HeadlinePointer>>& pointers,
    const std::vector<Publication>&                             pubs,
    bool                                                        refuseUnpublished)
{
    std::map<std::string, const Publication*> byName;
    for (const auto& p : pubs) byName[p.name] = &p;

    std::vector<ResolvedHeadline> out;
    for (const auto& fu : topology)
    {
        const auto it = pointers.find(fu.name);
        if (it == pointers.end()) continue;
        std::size_t rank = 0;
        for (const auto& hp : it->second)
        {
            if (rank >= kMaxHeadline) break;
            ResolvedHeadline rh;
            rh.unit = fu.name;  rh.label = hp.label;  rh.key = hp.key;  rh.rank = rank++;
            std::string why;
            if (hp.owner == HeadlinePointer::Owner::unitKpi)
                rh.source = "unit:" + fu.name;
            else if (hp.outlet < fu.outs.size())
                rh.source = "stream:" + fu.outs[hp.outlet];
            else
                why = "the unit has " + std::to_string(fu.outs.size()) + " outputs and the pointer names"
                      " output " + std::to_string(hp.outlet + 1) + " (" + hp.port + ")";
            const Publication* pub = nullptr;
            if (why.empty())
            {
                const auto b = byName.find(rh.source);
                if (b == byName.end()) why = rh.source + " is not published by the run";
                else
                {
                    pub = b->second;
                    const auto d = pub->diagnostics.find(hp.key);
                    if (d == pub->diagnostics.end())
                        why = rh.source + " does not publish `" + hp.key + "`; it publishes: " + publishedKeys(*pub);
                    else
                    {
                        rh.value = d->second;  rh.published = true;
                        const auto u = pub->units.find(hp.key);
                        if (u != pub->units.end()) rh.publishedUnit = u->second;
                    }
                }
            }
            if (!rh.published)
            {
                if (refuseUnpublished)
                    throw std::runtime_error("headline of unit '" + fu.name + "' (`" + hp.key + "`, " + hp.label
                        + "): " + why + ".  A unit builds its headline from what its own run published, so"
                          " this is an engine defect, not a case error.");
                rh.reason = why;
            }
            out.push_back(std::move(rh));
        }
    }
    return out;
}

std::vector<ResolvedHeadline> resolveHeadlines(const SimulationResult&         r,
                                               const std::vector<Publication>& pubs,
                                               bool refuseUnpublished)
{
    return resolveHeadlines(r.topology, r.headlinePointers, pubs, refuseUnpublished);
}

} // namespace views
} // namespace Choupo
