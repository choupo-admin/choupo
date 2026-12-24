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


/*---------------------------------------------------------------------------*\
  DedicatedFormulation -- see DedicatedFormulation.H.

  C776 S3: the lookup runs BEFORE the package's route is assembled
  (ThermoPackageBuilder::buildV2), and the single-salt electrolyte route
  takes the formulation: it then answers the package's water activity,
  liquid enthalpy and entropy over its whole window and refuses a state
  outside it (ElectrolyteActivity, AqueousCaloric).  Theory Guide
  sec:dedicated-flowsheet.
\*---------------------------------------------------------------------------*/

#include "DedicatedFormulation.H"

#include "core/Dictionary.H"
#include "thermo/RecordResolver.H"
#include "thermo/ThermoAnnounce.H"
#include "thermo/electrolyte/PatekLiBr.H"

#include <algorithm>
#include <functional>
#include <iostream>
#include <map>
#include <memory>
#include <set>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

namespace fs = std::filesystem;

std::string num(double v)
{
    std::ostringstream os;
    os << v;
    return os.str();
}

//  ONE entry per KERNEL (a form of equation), none per salt: a second salt on
//  the same form is a second record, not a second entry.  Each loader reads
//  the coefficient record and fills citation, window and its kernel pointer.
using Loader = std::function<void(DedicatedFormulation&, const fs::path&)>;

const std::map<std::string, Loader>& kernels()
{
    static const std::map<std::string, Loader> k = {
        { "PatekLiBr", [](DedicatedFormulation& d, const fs::path& rec)
            {
                const DictPtr r = Dictionary::fromFile(rec.string());
                const fs::path wat = records::resolveRecord("components/water.dat");
                if (wat.empty() || !fs::exists(wat))
                    throw std::runtime_error(d.record + ": components/water.dat was not"
                        " found -- the formulation reads the water vapour pressure,"
                        " Eq. (28), from it.");
                //  The salt's component record carries the datum anchors'
                //  formation data (B_h, B_s, docs/design/libr-water-patek2006.md 5).
                const fs::path sp = records::componentBase(r->lookupWord("salt"));
                const DictPtr saltRec = fs::exists(sp) ? Dictionary::fromFile(sp.string()) : nullptr;
                auto m = std::make_shared<const electrolyte::PatekLiBr>(
                    electrolyte::PatekLiBr::fromRecord(r, Dictionary::fromFile(wat.string()),
                                                       rec.string(), saltRec));
                d.citation = m->citation();
                d.window = num(m->Tmin()) + "-" + num(m->Tmax()) + " K, w(" + m->salt()
                         + ") 0-" + num(m->wMax()) + " kg/kg, above the crystallisation line";
                d.patekLiBr = std::move(m);
            } },
    };
    return k;
}

std::string implemented()
{
    std::string s;
    for (const auto& kv : kernels()) s += (s.empty() ? "" : " | ") + kv.first;
    return s;
}

//  Every registration of `model` this run can see: the case's own
//  constant/parameters/solution/ and, unless sealed, the catalogue's.  Used
//  only to word a refusal.
std::vector<std::vector<std::string>> registeredSets(const std::string& model)
{
    std::vector<fs::path> dirs;
    bool legacy = false;
    const fs::path loc = records::localScanDir("parameters/solution", legacy);
    if (!loc.empty()) dirs.push_back(loc);
    if (!records::sealedStrict()) dirs.push_back(records::standardsRecord("parameters/solution"));
    std::vector<std::vector<std::string>> out;
    std::set<std::string> seen;
    for (const auto& dir : dirs)
        for (const auto& f : records::listDatFiles(dir))
        {
            if (!seen.insert(f.filename().string()).second) continue;
            const DictPtr d = Dictionary::fromFile(f.string());
            if (!d->found("dedicatedFormulation")) continue;
            if (d->subDict("dedicatedFormulation")->lookupWordOrDefault("model", "") != model) continue;
            out.push_back({ d->lookupWord("solute"), d->lookupWord("solvent") });
        }
    return out;
}

void sayDedicatedOnce(const std::string& s)
{
    static std::set<std::string> said;
    if (thermoAnnounce() && said.insert(s).second) std::cout << s;
}

} // anonymous namespace

DedicatedFormulationLookup lookupDedicatedFormulation(
    const std::vector<std::string>& components, const std::string& setName,
    const std::string& setFile, const std::string& offWord,
    const std::string& generalModel)
{
    DedicatedFormulationLookup l;
    l.setName = setName;
    l.setFile = setFile;
    l.components = components;
    if (!offWord.empty() && offWord != "off")
        throw std::runtime_error("thermophysicalPropertySystem: `dedicatedFormulation "
            + offWord + ";` -- the key takes one word, `off` (the engine finds a"
            " dedicated formulation for the exact component set by itself; the key"
            " only switches that off).");
    l.off = offWord == "off";

    const std::string reg = "parameters/solution/" + setFile + ".dat";
    const fs::path rp = records::resolveRecord(reg);
    if (rp.empty() || !fs::exists(rp)) return l;
    const DictPtr rd = Dictionary::fromFile(rp.string());
    if (!rd->found("dedicatedFormulation")) return l;
    const DictPtr block = rd->subDict("dedicatedFormulation");
    for (const auto& k : block->keys())
        if (k != "model")
            throw std::runtime_error(reg + " dedicatedFormulation: unknown word '" + k
                + "'.  The block reads `model <kernel>;` alone; the coefficients are"
                  " parameters/<kernel>/" + setFile + ".dat.");
    const std::string model = block->lookupWord("model");
    l.registeredModel = model;

    if (l.off)
    {
        sayDedicatedOnce("[dedicated formulation] " + setName + ": " + model + " is registered ("
            + reg + ") and SWITCHED OFF by this case (`dedicatedFormulation off;`) --"
            " nothing reads it; a property operation that asks for it is refused.\n");
        return l;
    }

    const auto it = kernels().find(model);
    if (it == kernels().end())
        throw std::runtime_error(reg + ": dedicatedFormulation model '" + model
            + "' is not a kernel this engine implements (" + implemented() + ").");
    auto d = std::make_shared<DedicatedFormulation>();
    d->model = model;
    d->registration = reg;
    d->record = "parameters/" + model + "/" + setFile + ".dat";
    const fs::path cp = records::resolveRecord(d->record);
    if (cp.empty() || !fs::exists(cp))
        throw std::runtime_error(reg + " registers the dedicated formulation " + model
            + " for " + setName + ", and its coefficient record " + d->record
            + " was not found (a sealed case carries it under constant/" + d->record + ").");
    it->second(*d, cp);
    l.found = d;
    sayDedicatedOnce("[dedicated formulation] " + setName + ": " + model + " -- " + d->citation
        + "\n[dedicated formulation]     valid " + d->window + "; registered " + reg
        + ", coefficients " + d->record + ".\n");
    (void)generalModel;   // named by announceDedicatedFormulationUse, after the route is built
    return l;
}

void announceDedicatedFormulationUse(const DedicatedFormulationLookup& l,
                                     bool flowsheetAdapter, const std::string& generalModel)
{
    if (!l.found) return;
    const DedicatedFormulation& d = *l.found;
    if (flowsheetAdapter)
        sayDedicatedOnce("[dedicated formulation]     ANSWERS this package (the general model "
            + generalModel + " is not consulted for these): the water activity a_w = p(T,x)/p_s(T)"
              " (Eq. 1; the water's VLE over the solution, " + d.patekLiBr->salt()
            + " non-volatile), the liquid enthalpy n_w h_w + n_s (Phi_H + B_h) and entropy"
              " n_w s_w + n_s (Phi_S + B_s), h_w and s_w the engine's liquid water."
              "  A state outside " + d.window + " is REFUSED, never handed to another model."
              "  Switch off: `dedicatedFormulation off;` in constant/thermoPhysPropDict.\n");
    else
        sayDedicatedOnce("[dedicated formulation]     serves the property operations that"
            " ask for it; this package's route has no adapter for it, so its activity and"
              " enthalpy remain " + generalModel + ".  Switch off: `dedicatedFormulation off;`"
              " in constant/thermoPhysPropDict.\n");
}

void refuseDedicatedFormulation(const DedicatedFormulationLookup* l,
                                const std::string& model, const std::string& who)
{
    if (!l)
        throw std::runtime_error(who + ": needs the dedicated formulation " + model
            + ", and this package was assembled without the lookup (a package"
              " built outside ThermoPackageBuilder::build).");
    if (l->off && l->registeredModel == model)
        throw std::runtime_error(who + ": needs the dedicated formulation " + model
            + " of " + l->setName + ", and this case switched it off"
              " (`dedicatedFormulation off;` in constant/thermoPhysPropDict).  Remove"
              " the key to use it.");
    std::string msg = who + ": needs the dedicated formulation " + model
        + ", and this package's component set " + l->setName + " has ";
    if (!l->registeredModel.empty())
        msg += "the dedicated formulation " + l->registeredModel + ", not " + model + ".";
    else
    {
        msg += "none (parameters/solution/" + l->setFile + ".dat registers none).";
        const auto sets = registeredSets(model);
        for (const auto& s : sets)
        {
            std::string missing, extra;
            for (const auto& c : s)
                if (std::find(l->components.begin(), l->components.end(), c) == l->components.end())
                    missing += (missing.empty() ? "" : ", ") + c;
            for (const auto& c : l->components)
                if (std::find(s.begin(), s.end(), c) == s.end())
                    extra += (extra.empty() ? "" : ", ") + c;
            msg += "  " + model + " is registered for exactly {" + s[0] + ", " + s[1] + "}";
            if (!missing.empty()) msg += ": missing from `components ( ... )`: " + missing;
            if (!extra.empty()) msg += (missing.empty() ? ": " : "; ") + std::string("not in its set: ") + extra;
            msg += ".";
        }
        if (sets.empty()) msg += "  No set registers " + model + ".";
    }
    throw std::runtime_error(msg);
}

} // namespace Choupo
