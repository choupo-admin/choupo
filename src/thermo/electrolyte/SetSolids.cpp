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
#include <cmath>
#include <set>
#include <sstream>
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
    const auto w = withheld.find(phase);
    return "'" + phase + "' has no constant in the " + label() + ", which is closed over"
           " solids: " + (own.empty() ? std::string("it carries no solid")
                                      : "it carries" + own)
         + (w == withheld.end() ? std::string() : "; its solids.dat withholds " + phase
                                                  + ": " + w->second)
         + ".  The catalogue's constant belongs to another liquid and is not read";
}

void readPrintedLnK(const DictPtr& host, const std::string& where, SetSolid& s)
{
    //  A printed log10 K (phreeqcAnalytic) or a printed ln K (toner2017eq32):
    //  the key names the logarithm, the form names the function.
    const bool log10 = host->found("log10K");
    if (!log10 && !host->found("lnK"))
        throw std::runtime_error("Pitzer set: " + where + " carries no `lnK { form ...;"
            " coefficients ( ... ); }` or `log10K { ... }` -- a solid of a set is its"
            " constant");
    const std::string key  = log10 ? "log10K" : "lnK";
    const std::string want = log10 ? "phreeqcAnalytic" : "toner2017eq32";
    const DictPtr k = host->subDict(key);
    s.form = k->lookupWord("form");
    s.coefficients = k->lookupList("coefficients");
    if (s.form != want)
        throw std::runtime_error("Pitzer set: " + where + " `" + key + " { form " + s.form
            + "; }` is not a known printed form (legal: lnK toner2017eq32, log10K"
              " phreeqcAnalytic)");
    if (s.coefficients.size() != 6)
        throw std::runtime_error("Pitzer set: " + where + " " + want + " needs six"
            " coefficients as printed, found " + std::to_string(s.coefficients.size()));
    s.source = host->lookupWordOrDefault("source", "");
}

namespace {

//  DfG, DfH, Cp ( a b c ) and the printed Cp25, which the law must return at
//  Tref: the one check a mistyped a, b or c cannot pass (log K at Tref does
//  not see them).  The tables print Cp to 0.001 and are consistent within
//  0.02 J/(mol K).
FormationState readState(const DictPtr& e, const std::string& where,
                         double Tref, double theta)
{
    FormationState f;
    f.G = e->lookupScalar("DfG");
    f.H = e->lookupScalar("DfH");
    const auto cp = e->lookupList("Cp");
    if (cp.size() != 3)
        throw std::runtime_error(where + ": `Cp ( a b c );` needs three numbers, found "
                                 + std::to_string(cp.size()));
    f.a = cp[0]; f.b = cp[1]; f.c = cp[2];
    const double cp25 = e->lookupScalar("Cp25");
    const double law  = f.a + f.b * Tref + f.c / (Tref - theta);
    if (std::fabs(law - cp25) > 0.02)
    {
        std::ostringstream o;
        o << where << ": Cp ( a b c ) gives " << law << " J/(mol K) at " << Tref
          << " K, the record prints Cp25 " << cp25 << " -- one of the four is wrong";
        throw std::runtime_error(o.str());
    }
    return f;
}

} // namespace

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

    //  The file's form: absent, each solid prints its own `lnK`.
    const std::string form = d->lookupWordOrDefault("form", "");
    const bool formation = (form == "formationProperties");
    if (!form.empty() && !formation)
        throw std::runtime_error(who + ": " + sw + " `form " + form + ";` is not a known"
            " printed form (legal: formationProperties; or no `form` and a `lnK {}` in"
            " each solid)");
    if (formation)
    {
        out.Tref  = d->lookupScalar("Tref");
        out.theta = d->lookupScalar("Theta");
        out.water = d->lookupWordOrDefault("solvent", out.water);
        out.Trange = d->subDict("windows")->lookupList("Trange");
        if (out.Trange.size() != 2)
            throw std::runtime_error(who + ": " + sw + " windows Trange needs 2 numbers");
        const DictPtr st = d->subDict("standardStates");
        for (const auto& k : st->keys())
            out.states[k] = readState(st->subDict(k), sw + " standardStates " + k,
                                      out.Tref, out.theta);
    }

    std::set<std::string> seen;
    const DictPtr sol = d->subDict("solids");
    for (const auto& k : sol->keys())
    {
        SetSolid x;
        x.name = k;
        const DictPtr e = sol->subDict(k);
        if (e->found("aliases")) x.aliases = e->lookupWordList("aliases");
        if (formation)
        {
            x.form   = form;
            x.state  = readState(e, sw + " solid " + k, out.Tref, out.theta);
            x.alpha  = e->lookupScalarOrDefault("alpha", 0.0);
            x.beta   = e->lookupScalarOrDefault("beta", 0.0);
            x.source = e->lookupWord("table");
            const DictPtr c = e->subDict("check");
            x.hasCheck    = true;
            x.checkLogK25 = c->lookupScalar("logK25");
            x.checkTol    = c->lookupScalar("tolerance");
        }
        else
            readPrintedLnK(e, sw + " solid " + k, x);
        std::vector<std::string> names = x.aliases;
        names.push_back(k);
        for (const auto& n : names)
            if (!seen.insert(n).second)
                throw std::runtime_error(who + ": " + sw + " names the solid '" + n
                    + "' twice (as a key or an alias) -- one solid, one constant");
        out.solids.emplace(k, std::move(x));
    }

    if (d->found("withheld"))
        for (const auto& g : d->lookupDictList("withheld"))
        {
            const std::string why = g->lookupWord("reason");
            for (const auto& n : g->lookupWordList("solids"))
            {
                if (seen.count(n))
                    throw std::runtime_error(who + ": " + sw + " both serves and withholds"
                                             " the solid '" + n + "'");
                out.withheld[n] = why;
            }
        }
}

} // namespace electrolyte
} // namespace Choupo
