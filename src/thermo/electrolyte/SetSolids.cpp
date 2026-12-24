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

#include "thermo/electrolyte/SetSolids.H"

#include "thermo/electrolyte/SaltFromCatalogue.H"

#include <algorithm>
#include <stdexcept>

namespace Choupo {
namespace electrolyte {

namespace fs = std::filesystem;

const SetSolid* SetSolids::solid(const std::string& phase) const
{
    auto it = solids.find(phase);
    if (it != solids.end()) return &it->second;
    for (const auto& [k, s] : solids)
        if (std::find(s.aliases.begin(), s.aliases.end(), phase) != s.aliases.end())
            return &s;
    return nullptr;
}

std::string SetSolids::whyNotPriced(const std::string& phase) const
{
    std::string own;
    for (const auto& [k, s] : solids) own += " " + k;
    return "'" + phase + "' has no constant in the " + label() + ", which is closed over"
           " solids: " + (own.empty() ? std::string("it carries no solid")
                                      : "it carries" + own)
         + ".  The catalogue's constant belongs to another liquid and is not read";
}

void readPrintedLnK(const DictPtr& host, const std::string& where, SetSolid& s)
{
    if (!host->found("lnK"))
        throw std::runtime_error("Pitzer set: " + where + " carries no `lnK { form ...;"
            " coefficients ( ... ); }` -- a solid of a set is its constant");
    const DictPtr k = host->subDict("lnK");
    s.form = k->lookupWord("form");
    s.coefficients = k->lookupList("coefficients");
    if (s.form != "toner2017eq32")
        throw std::runtime_error("Pitzer set: " + where + " `lnK { form " + s.form
            + "; }` is not a known printed form (legal: toner2017eq32)");
    if (s.coefficients.size() != 6)
        throw std::runtime_error("Pitzer set: " + where + " toner2017eq32 needs six"
            " coefficients a0..a5 as printed, found "
            + std::to_string(s.coefficients.size()));
    s.source = host->lookupWordOrDefault("source", "");
}

void readSetSolids(const fs::path& file, const std::string& recordType,
                   const std::string& convention, SetSolids& out)
{
    if (file.empty() || !fs::exists(file)) return;
    const DictPtr& d = parsedOnce(file);
    const std::string sw = file.string(), who = out.label();
    if (d->lookupWordOrDefault("recordType", "") != recordType)
        throw std::runtime_error(who + ": " + sw + " is not `recordType " + recordType + ";`");
    const std::string conv = d->lookupWordOrDefault("convention", "");
    if (conv != convention)
        throw std::runtime_error(who + " [R-P2]: " + sw + " carries `convention " + conv
            + ";`, not the set's `convention " + convention + ";`");
    out.declared = true;

    std::set<std::string> seen;
    const DictPtr sol = d->subDict("solids");
    for (const auto& k : sol->keys())
    {
        SetSolid x;
        x.name = k;
        const DictPtr e = sol->subDict(k);
        if (e->found("aliases")) x.aliases = e->lookupWordList("aliases");
        readPrintedLnK(e, sw + " solid " + k, x);
        std::vector<std::string> names = x.aliases;
        names.push_back(k);
        for (const auto& n : names)
            if (!seen.insert(n).second)
                throw std::runtime_error(who + ": " + sw + " names the solid '" + n
                    + "' twice (as a key or an alias) -- one solid, one constant");
        out.solids.emplace(k, std::move(x));
    }
}

} // namespace electrolyte
} // namespace Choupo
