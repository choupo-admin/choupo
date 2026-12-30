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

#include "CognacTable.H"
#include "core/Advisory.H"
#include "core/Dictionary.H"
#include "thermo/RecordResolver.H"

#include <cmath>
#include <filesystem>
#include <iomanip>
#include <iostream>
#include <map>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

const char* const recordHome = "parameters/COGNAC/table.dat";

std::string remedy()
{
    return "  Write the table with `bin/curate/cognac_table.py --case <case>"
           " --structure <component>=<SMILES> ...` (run with a Python that has"
           " the COGNAC package and torch; the package path by --cognac or"
           " CHOUPO_COGNAC).";
}

std::string caseRecord()
{
    const std::filesystem::path p = records::resolveRecord(recordHome);
    if (p.empty() || !std::filesystem::exists(p))
        throw std::runtime_error(
            std::string("COGNAC: the case has no table of predicted parameters,"
                        " constant/") + recordHome + ".  The engine does not run"
            " the network." + remedy());
    return p.string();
}

} // namespace

//  The record's groups restricted to the components of this model, in the
//  model's order; each atom is its own main group (Psi_kk = 1 only).
UNIFACDortmund::GroupTable CognacTable::readTable(const std::string& file,
                                                  const std::vector<std::string>& names)
{
    auto rec = Dictionary::fromFile(file);
    std::map<std::string, std::vector<int>> groupsOf;
    for (const auto& c : rec->lookupDictList("components"))
    {
        std::vector<int> ids;
        for (scalar v : c->lookupList("groups")) ids.push_back(static_cast<int>(v));
        groupsOf[c->lookupWord("name")] = ids;
    }
    std::string missing;
    for (const auto& n : names)
        if (!groupsOf.count(n)) missing += (missing.empty() ? "" : ", ") + n;
    if (!missing.empty())
        throw std::runtime_error(
            "COGNAC: component(s) " + missing + " have no structure and no row in "
            + file + "; the table holds only the components it was written for,"
            " and a table is never extended by hand." + remedy());

    const auto rows = rec->lookupDictList("groups");
    std::vector<int> pick;                            // record ids, model order
    for (const auto& n : names)
        for (int id : groupsOf[n]) pick.push_back(id);
    const std::size_t G = pick.size(), Gall = rows.size();

    GroupTable t;
    t.a.assign(G * G, 0.0); t.b.assign(G * G, 0.0); t.c.assign(G * G, 0.0);
    for (std::size_t m = 0; m < G; ++m)
    {
        const std::size_t id = static_cast<std::size_t>(pick[m]);
        if (id >= Gall || static_cast<std::size_t>(rows[id]->lookupScalar("id")) != id)
            throw std::runtime_error("COGNAC: " + file + ": group " + std::to_string(id)
                                     + " is not the row of that id (the record is corrupt)."
                                     + remedy());
        const auto& r = rows[id];
        t.groups.push_back(r->lookupWord("component") + ":" + r->lookupWord("atom"));
        t.R.push_back(r->lookupScalar("R"));
        t.Q.push_back(r->lookupScalar("Q"));
        t.mainGroup.push_back(static_cast<int>(m));
        const std::vector<scalar> a = r->lookupList("a"), b = r->lookupList("b"),
                                  c = r->lookupList("c");
        if (a.size() != Gall || b.size() != Gall || c.size() != Gall)
            throw std::runtime_error("COGNAC: " + file + ": the a, b, c rows of group "
                                     + std::to_string(id) + " do not have one entry per group.");
        for (std::size_t k = 0; k < G; ++k)
        {
            const std::size_t col = static_cast<std::size_t>(pick[k]);
            t.a[m * G + k] = a[col]; t.b[m * G + k] = b[col]; t.c[m * G + k] = c[col];
        }
    }
    t.nu.assign(names.size(), std::vector<int>(G, 0));
    std::size_t k = 0;
    for (std::size_t i = 0; i < names.size(); ++i)
        for (std::size_t j = 0; j < groupsOf[names[i]].size(); ++j) t.nu[i][k++] = 1;
    return t;
}


CognacTable::CognacTable(const DictPtr& /*dict*/, const std::vector<std::string>& names)
:   CognacTable(caseRecord(), names)
{}

CognacTable::CognacTable(const std::string& file, const std::vector<std::string>& names)
:   UNIFACDortmund("COGNAC", names, readTable(file, names))
{
    verifyAndAnnounce(file);
}

scalar CognacTable::excessEnthalpy(scalar T, const sVector& x) const
{
    sVector dn, dT;
    lnGammaDerivatives(T, x, dn, dT);
    scalar s = 0.0;
    for (std::size_t i = 0; i < x.size(); ++i) s += x[i] * dT[i];
    return -8.314462618 * T * T * s;
}

void CognacTable::verifyAndAnnounce(const std::string& file)
{
    auto rec = Dictionary::fromFile(file);
    const auto prov = rec->subDict("provenance");

    //  The stored checks cover the record's whole component list; they are
    //  re-evaluated only when this model prices exactly that list.
    std::vector<std::string> recNames;
    std::map<std::string, std::string> structure;
    for (const auto& c : rec->lookupDictList("components"))
    {
        recNames.push_back(c->lookupWord("name"));
        structure[recNames.back()] = c->lookupWord("structure");
    }
    std::size_t nChecked = 0;
    if (recNames == names() && rec->found("checks"))
    {
        const auto chk = rec->subDict("checks");
        const double Rpkg = chk->lookupScalar("gasConstant");
        for (const auto& p : chk->lookupDictList("points"))
        {
            const scalar T = p->lookupScalar("T");
            const std::vector<scalar> x = p->lookupList("x"), lg = p->lookupList("lnGamma");
            const sVector g = gamma(T, x);
            for (std::size_t i = 0; i < g.size(); ++i)
                maxLnGammaDiff_ = std::max(maxLnGammaDiff_, std::abs(std::log(g[i]) - lg[i]));
            //  The package's h^E uses its own gas constant: compare d(gE/RT)/dT.
            const double he = p->lookupScalar("hE");
            const double mine = excessEnthalpy(T, x) / 8.314462618 * Rpkg;
            maxHeRelDiff_ = std::max(maxHeRelDiff_, std::abs(mine - he) / std::max(std::abs(he), 1.0));
            ++nChecked;
        }
        if (maxLnGammaDiff_ > 1e-8 || maxHeRelDiff_ > 1e-8)
        {
            std::ostringstream os;
            os << "COGNAC: " << file << ": the engine does not reproduce the values the"
               << " package stored for this table (largest |d ln gamma| " << maxLnGammaDiff_
               << ", largest relative d h^E " << maxHeRelDiff_ << ", limit 1e-8).  The"
               << " record was edited after it was written, or the equations differ."
               << remedy();
            throw std::runtime_error(os.str());
        }
    }

    std::string comps;
    for (const auto& n : names())
        comps += (comps.empty() ? "" : ", ") + n + " (" + structure[n] + ")";
    std::ostringstream msg;
    msg << "COGNAC activity coefficients for " << comps << ": the parameters are a"
        << " PREDICTION, not a fit to measurements of this mixture.  Method: "
        << prov->lookupWord("method") << "; weights " << prov->lookupWord("weights")
        << " (sha-256 " << prov->lookupWord("weightsSha256").substr(0, 16) << "...), package "
        << prov->lookupWord("package") << ", licence " << prov->lookupWord("license")
        << "; " << prov->lookupWord("citation") << ".  Table: " << file << " ("
        << subgroups().size() << " atom groups), evaluated with the modified-UNIFAC"
        << " (Dortmund) equations of the engine; ";
    if (nChecked)
        msg << "it reproduces the package's own values at " << nChecked
            << " stored points (largest |d ln gamma| " << std::scientific
            << std::setprecision(1) << maxLnGammaDiff_ << ").";
    else
        msg << "the stored checks are for the record's full component list and were not re-run.";
    if (AdvisoryLog::instance().add("thermo", "info", "COGNAC", msg.str()))
        std::cerr << "  [predicted] " << msg.str() << "\n";
}

} // namespace Choupo
