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


//  E42 (C585): the figures of the outer sweeps -- ONE home for the
//  `points` publication, read by SweepDriver (one curve) and GridSweepDriver
//  (one curve per value of knob A).

#pragma once

#include "core/PublishedTable.H"
#include "postProcessing/views/Views.H"

#include <cctype>
#include <cmath>
#include <limits>
#include <sstream>
#include <string>
#include <vector>

namespace Choupo {

//  E42 (C585): the sweep's figures.  The run publishes ONE table, `points`
//  (the knob, each response with nan where the point failed, and per response
//  a `<r>_failed` column that sits at the lowest converged value where the
//  point failed, nan elsewhere, so a failed point is MARKED on the curve and
//  not merely missing).  A view names it `op sweep; table points;`.
inline std::string wordOf(std::string s)
{
    for (char& c : s)
        if (!(std::isalnum(static_cast<unsigned char>(c)) || c == '_')) c = '_';
    return s;
}

inline views::Publication sweepPublication(const std::vector<std::string>& responses,
                                    const std::vector<scalar>&      grid,
                                    const std::vector<bool>&        ok,
                                    const std::vector<std::vector<scalar>>& vals,
                                    const std::string&              knob,
                                    bool                            withDefaults)
{
    const scalar nan = std::numeric_limits<scalar>::quiet_NaN();
    views::Publication pub;
    pub.name = "sweep";
    pub.type = "sweep";
    PublishedTable t;
    t.name = "points";
    t.description = "one row per sweep point, in the order run";
    t.columns.push_back({"knob", "-"});
    for (const auto& r : responses) t.columns.push_back({r, "-"});
    for (const auto& r : responses) t.columns.push_back({r + "_failed", "-"});
    std::vector<scalar> floorOf(responses.size(), nan);
    for (std::size_t i = 0; i < responses.size(); ++i)
        for (std::size_t k = 0; k < grid.size(); ++k)
            if (ok[k] && i < vals[k].size() && std::isfinite(vals[k][i])
                && !(floorOf[i] <= vals[k][i]))
                floorOf[i] = vals[k][i];
    for (std::size_t k = 0; k < grid.size(); ++k)
    {
        std::vector<scalar> row{grid[k]};
        for (std::size_t i = 0; i < responses.size(); ++i)
            row.push_back(ok[k] && i < vals[k].size() ? vals[k][i] : nan);
        for (std::size_t i = 0; i < responses.size(); ++i)
            row.push_back(ok[k] ? nan : floorOf[i]);
        t.rows.push_back(row);
    }
    pub.tables.push_back(t);
    if (withDefaults)
        for (const auto& r : responses)
        {
            const std::string w = wordOf(r);
            pub.defaultViews +=
                "{ name " + w + "; type series; op sweep; table points; title \""
                + r + " against " + knob + " (a cross marks a point that failed)\";"
                " xAxis { label \"" + knob + "\"; } yAxis { label \"" + r + "\"; } series ("
                " { name value; label \"" + r + "\"; op sweep; table points; x knob; y " + r
                + "; style lines; }"
                " { name failed; label \"failed point\"; op sweep; table points; x knob; y "
                + r + "_failed; style markers; } ); }\n";
        }
    return pub;
}


//  One CURVE per value of knob A: the table `points` has one row per value of
//  knob B (column `knob`) and, per response and per A value, the column
//  `<r>_A<i>` (nan where the point failed) and `<r>_A<i>_failed` (at that
//  curve's lowest converged value where the point failed, nan elsewhere).
//  Points are indexed pt = i * nB + j (A outer, B inner), as the driver runs.
inline views::Publication gridSweepPublication(
    const std::vector<std::string>&         responses,
    const std::vector<scalar>&              aVals,
    const std::vector<scalar>&              bVals,
    const std::vector<bool>&                ok,
    const std::vector<std::vector<scalar>>& vals,
    const std::string&                      aName,
    const std::string&                      bName,
    bool                                    withDefaults)
{
    const scalar nan = std::numeric_limits<scalar>::quiet_NaN();
    const std::size_t nB = bVals.size();
    views::Publication pub;
    pub.name = "sweep";
    pub.type = "sweep";
    PublishedTable t;
    t.name = "points";
    t.description = "one row per value of knob B; per response, one column per"
                    " value of knob A (a curve), and a _failed column marking"
                    " its failed points";
    t.columns.push_back({"knob", "-"});
    auto col = [](const std::string& r, std::size_t i, bool failed)
    { return r + "_A" + std::to_string(i) + (failed ? "_failed" : ""); };
    for (const auto& r : responses)
        for (std::size_t i = 0; i < aVals.size(); ++i)
        {
            t.columns.push_back({col(r, i, false), "-"});
            t.columns.push_back({col(r, i, true), "-"});
        }
    for (std::size_t j = 0; j < nB; ++j) t.rows.push_back({bVals[j]});
    for (std::size_t ri = 0; ri < responses.size(); ++ri)
        for (std::size_t i = 0; i < aVals.size(); ++i)
        {
            scalar floorV = nan;
            for (std::size_t j = 0; j < nB; ++j)
            {
                const std::size_t pt = i * nB + j;
                if (ok[pt] && ri < vals[pt].size() && std::isfinite(vals[pt][ri])
                    && !(floorV <= vals[pt][ri]))
                    floorV = vals[pt][ri];
            }
            for (std::size_t j = 0; j < nB; ++j)
            {
                const std::size_t pt = i * nB + j;
                t.rows[j].push_back(ok[pt] && ri < vals[pt].size() ? vals[pt][ri] : nan);
                t.rows[j].push_back(ok[pt] ? nan : floorV);
            }
        }
    pub.tables.push_back(t);
    if (withDefaults)
        for (std::size_t ri = 0; ri < responses.size(); ++ri)
        {
            const std::string& r = responses[ri];
            std::string v = "{ name " + wordOf(r) + "; type series; op sweep; table points;"
                " title \"" + r + " against " + bName + ", one curve per value of " + aName
                + " (a cross marks a point that failed)\";"
                " xAxis { label \"" + bName + "\"; } yAxis { label \"" + r + "\"; } series (";
            for (std::size_t i = 0; i < aVals.size(); ++i)
            {
                std::ostringstream lab; lab << aName << " = " << aVals[i];
                v += " { name A" + std::to_string(i) + "; label \"" + lab.str()
                   + "\"; op sweep; table points; x knob; y " + col(r, i, false)
                   + "; style lines; }"
                   " { name A" + std::to_string(i) + "_failed; label \"failed point\";"
                   " op sweep; table points; x knob; y " + col(r, i, true)
                   + "; style markers; }";
            }
            pub.defaultViews += v + " ); }\n";
        }
    return pub;
}

} // namespace Choupo
