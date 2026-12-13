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
Description
    See RunPublications.H.
\*---------------------------------------------------------------------------*/

#include "postProcessing/views/RunPublications.H"

#include "core/Units.H"

#include <cstddef>
#include <map>
#include <string>
#include <utility>
#include <vector>

namespace Choupo {
namespace views {

namespace {

//  A PROFILE COLUMN's unit where its name says it.  KPIs do NOT do this: they
//  carry the unit their unit declared (UnitOperation::kpiUnits, C443).
//  Profile columns are still read this way: DEBT, named in the C443 report.
//
//  The name is split at its underscores and the LONGEST tail that is a
//  registered, linear, dimensioned unit once its parts are joined with `/`
//  wins: `extent_kmol_h` is kmol/h (it was read as `h`, hours, for a column in
//  kilomoles per hour -- C477, 2026-11-25), `flow_kg_h` is kg/h, `dP_column_kPa`
//  is kPa.  A name whose tail would be a COMPOUND the registry does not hold --
//  `r_mol_gcat_s`, mol per gram of catalyst per second -- publishes NO unit
//  (the view's author declares it, said aloud), never the `s` its last word
//  happens to spell: it is recognised by a registered unit word standing before
//  the last word with a word between that is no unit (`mol`, `gcat`).
std::string unitFromName(const std::string& name)
{
    std::vector<std::size_t> us;
    for (std::size_t i = 0; i < name.size(); ++i)
        if (name[i] == '_') us.push_back(i);
    auto registered = [](const std::string& u) {
        const auto spec = units::lookupUnit(u);
        return spec && !spec->affine && spec->dims != Dims::dimensionless;
    };
    for (const std::size_t i : us)
    {
        if (i == us.back()) continue;          // the last word alone: below
        std::string tail = name.substr(i + 1);
        if (tail.empty()) continue;
        for (auto& ch : tail) if (ch == '_') ch = '/';
        if (registered(tail)) return tail;
    }
    //  no compound resolved: the last word alone, unless an earlier word of
    //  the name (not the leading one) is itself a unit -- a compound the
    //  registry lacks, which a last word must not stand for
    if (us.empty() || us.back() + 1 >= name.size()) return std::string();
    const std::string last = name.substr(us.back() + 1);
    if (!registered(last)) return std::string();
    for (std::size_t k = 0; k + 1 < us.size(); ++k)
    {
        const std::size_t e = us[k + 1];
        if (registered(name.substr(us[k] + 1, e - us[k] - 1))) return std::string();
    }
    return last;
}

std::string profileColumnUnit(const std::string& name)
{
    if (name == "stage") return "-";
    if (name == "T") return "K";     // the engine's T is kelvin
    for (const char* p : { "x_", "y_", "z_", "w_", "gamma_" })
        if (name.rfind(p, 0) == 0) return "-";
    return unitFromName(name);
}

} // namespace

std::string profileColumnUnitOf(const std::string& name)
{
    return profileColumnUnit(name);
}

std::vector<Publication> publicationsOfRun(const SimulationResult& r)
{
    std::vector<Publication> out;

    for (const auto& fu : r.topology)
    {
        Publication pub;
        pub.name = "unit:" + fu.name;
        pub.type = fu.type;
        const auto kp = r.kpis.find(fu.name);
        if (kp != r.kpis.end())
            for (const auto& [key, v] : kp->second)
            {
                pub.diagnostics[key] = v;
                //  the unit the UNIT declared (UnitOperation::kpiUnits), never
                //  read off the key's spelling (N_min is not minutes)
                const auto ku = r.kpiUnits.find(fu.name);
                std::string un;
                if (ku != r.kpiUnits.end())
                {
                    const auto k1 = ku->second.find(key);
                    if (k1 != ku->second.end()) un = k1->second;
                }
                pub.units[key] = un;
            }
        const auto pr = r.profiles.find(fu.name);
        if (pr != r.profiles.end() && !pr->second.columns.empty())
        {
            const UnitProfile& up = pr->second;
            auto tableOf = [](const std::string& tname, const std::string& desc,
                              const std::string& xAxis,
                              const std::map<std::string, std::vector<scalar>>& columns)
            {
                PublishedTable t;
                t.name = tname;
                t.description = desc;
                std::vector<const std::vector<scalar>*> cols;
                //  the x axis first, then the other columns in the map's order
                if (columns.count(xAxis))
                {
                    t.columns.push_back({ xAxis, profileColumnUnit(xAxis) });
                    cols.push_back(&columns.at(xAxis));
                }
                for (const auto& [cn, cv] : columns)
                {
                    if (cn == xAxis) continue;
                    t.columns.push_back({ cn, profileColumnUnit(cn) });
                    cols.push_back(&cv);
                }
                const std::size_t nrows = cols.empty() ? 0 : cols.front()->size();
                for (std::size_t i = 0; i < nrows; ++i)
                {
                    std::vector<scalar> row;
                    for (const auto* c : cols) row.push_back(i < c->size() ? (*c)[i] : 0.0);
                    t.rows.push_back(std::move(row));
                }
                return t;
            };
            PublishedTable t = tableOf("profile",
                "the unit's own profile along " + up.xAxis + ", one row per point",
                up.xAxis, up.columns);
            for (const auto& st : up.sideTables)
                pub.tables.push_back(tableOf(st.name, "the unit's " + st.name
                    + " table along " + st.xAxis + ", one row per point", st.xAxis, st.columns));
            pub.tables.push_back(std::move(t));
            //  where the unit marks a position on its axis (the feed stage)
            for (const auto& m : up.markers)
            {
                pub.diagnostics["marker_" + m.label] = m.x;
                pub.units["marker_" + m.label] = up.xAxis == "stage" ? "-" : std::string();
            }
        }
        out.push_back(std::move(pub));
    }

    const auto& names = r.componentNames;
    for (const auto& [name, s] : r.streams)
    {
        Publication pub;
        pub.name = "stream:" + name;
        pub.type = "stream";
        scalar solid = 0.0;
        for (std::size_t i = 0; i < s.s.size(); ++i) solid += s.s[i];
        const scalar total = s.F + solid;
        pub.diagnostics["T"] = s.T;         pub.units["T"] = "K";
        pub.diagnostics["P"] = s.P;         pub.units["P"] = "Pa";
        pub.diagnostics["F"] = total;       pub.units["F"] = "kmol/s";
        pub.diagnostics["vf"] = s.vf;       pub.units["vf"] = "-";
        scalar mass = 0.0;
        std::map<std::string, scalar> flow;       // kmol/s of the overall material
        for (std::size_t i = 0; i < names.size(); ++i)
        {
            const scalar zi = i < s.z.size() ? s.z[i] : 0.0;
            const scalar si = i < s.s.size() ? s.s[i] : 0.0;
            const auto mw = r.componentMolarMass.find(names[i]);
            const scalar n = s.F * zi + si;
            flow[names[i]] = n;
            if (mw != r.componentMolarMass.end()) mass += n * mw->second;
        }
        pub.diagnostics["F_mass"] = mass;   pub.units["F_mass"] = "kg/s";
        for (std::size_t i = 0; i < names.size(); ++i)
        {
            const std::string& c = names[i];
            const auto mw = r.componentMolarMass.find(c);
            pub.diagnostics["x_" + c] = total > 0.0 ? flow[c] / total : 0.0;
            pub.units["x_" + c] = "-";
            if (mw != r.componentMolarMass.end())
            {
                pub.diagnostics["m_" + c] = flow[c] * mw->second;
                pub.units["m_" + c] = "kg/s";
                pub.diagnostics["w_" + c] = mass > 0.0 ? flow[c] * mw->second / mass : 0.0;
                pub.units["w_" + c] = "-";
                //  C585 S1b (E41): the spec of a product is in wt %; the unit
                //  is HERE, never in a sweep CSV header.
                pub.diagnostics["wpct_" + c] = 100.0 * pub.diagnostics["w_" + c];
                pub.units["wpct_" + c] = "wt %";
            }
        }
        out.push_back(std::move(pub));
    }
    return out;
}

} // namespace views
} // namespace Choupo
