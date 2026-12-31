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

#include "ActivityModel.H"
#include "core/RegistryRefusal.H"
#include "IdealSolution.H"
#include "HenryMixedSolventActivity.H"
#include "NRTL.H"
#include "UNIFAC.H"
#include "UNIFACDortmund.H"
#include "CognacTable.H"
#include "UNIQUAC.H"
#include "Wilson.H"
#include "CosmoSac.H"
#include "ElectrolyteActivity.H"
#include "thermo/Component.H"

#include <iostream>
#include <map>
#include <set>
#include <memory>
#include <stdexcept>

namespace Choupo {

std::map<std::string, ActivityModel::Factory>& ActivityModel::registry()
{
    static std::map<std::string, Factory> r;
    return r;
}

void ActivityModel::registerModel(const std::string& name, Factory f)
{
    registry()[name] = std::move(f);
}

std::map<std::string, std::map<std::string, std::string>>&
ActivityModel::pairUnits()
{
    static std::map<std::string, std::map<std::string, std::string>> u;
    return u;
}

void ActivityModel::registerPairParameterUnits(
    const std::string& model, const std::map<std::string, std::string>& units)
{
    pairUnits()[model] = units;
}

std::string ActivityModel::pairParameterUnit(const std::string& model,
                                             const std::string& key)
{
    const auto m = pairUnits().find(model);
    if (m == pairUnits().end()) return {};
    const auto k = m->second.find(key);
    return k == m->second.end() ? std::string() : k->second;
}

void ActivityModel::lnGammaDerivatives(scalar T, const sVector& x,
                                       sVector& dlng_dn, sVector& dlng_dT) const
{
    static std::set<std::string> announced;
    if (announced.insert(modelName()).second)
        std::cout << "  [thermo] finite-difference derivatives for "
                  << modelName() << " (no analytic ln gamma derivatives)\n";

    const std::size_t nc = x.size();
    auto lng = [&](scalar Tv, const sVector& xv)
    {
        const sVector g = gamma(Tv, xv);
        sVector l(nc);
        for (std::size_t i = 0; i < nc; ++i) l[i] = std::log(g[i]);
        return l;
    };
    dlng_dn.assign(nc * nc, 0.0);
    dlng_dT.assign(nc, 0.0);
    //  mole numbers n = x (N = 1): add h to n_k, renormalise, M_ik = d ln gamma_i / d n_k
    for (std::size_t j = 0; j < nc; ++j)
    {
        const scalar h = 1.0e-6;
        const bool central = x[j] > 2.0 * h;
        auto at = [&](scalar d)
        {
            sVector xp = x;
            xp[j] += d;
            scalar s = 0.0;
            for (auto v : xp) s += v;
            for (auto& v : xp) v /= s;
            return lng(T, xp);
        };
        const sVector up = at(h);
        const sVector dn = at(central ? -h : 0.0);
        const scalar den = central ? 2.0 * h : h;
        for (std::size_t i = 0; i < nc; ++i)
            dlng_dn[i * nc + j] = (up[i] - dn[i]) / den;
    }
    const scalar hT = 1.0e-5 * T;
    const sVector up = lng(T + hT, x);
    const sVector dn = lng(T - hT, x);
    for (std::size_t i = 0; i < nc; ++i)
        dlng_dT[i] = (up[i] - dn[i]) / (2.0 * hT);
}

std::unique_ptr<ActivityModel>
ActivityModel::New(const DictPtr& dict,
                     const std::vector<Component>& components)
{
    const std::string modelName = dict->lookupWord("model");
    //  The Henry-aware decorator of a liquid's `solutes` group (C729 S2).
    //  It is WRITTEN BY THE BUILDER around the liquid's own model and is not
    //  a model a case selects, so it is not in the registry (the registry is
    //  what a case may write, and what the schema and the reference list).
    if (modelName == "henryMixedSolvent" && dict->found("inner"))
        return std::make_unique<HenryMixedSolventActivity>(dict, components);
    auto it = registry().find(modelName);
    if (it == registry().end())
        throw std::runtime_error(registryRefusal::message(
            "activity model", modelName, registryRefusal::keysOf(registry())));
    return it->second(dict, components);
}

// Component LABELS from the resolved components -- for the name-only models that
// need only labels for their pair lookups (NRTL/UNIFAC/UNIQUAC).  Models that
// need component DATA (Wilson's Vliq, the salt's electrolyte{}) take the whole
// vector and self-configure in their constructors -- no post-construction dance.
static std::vector<std::string> namesOf(const std::vector<Component>& comps)
{
    std::vector<std::string> ns; ns.reserve(comps.size());
    for (const auto& c : comps) ns.push_back(c.name());
    return ns;
}

void ActivityModel::registerBuiltins()
{
    registerModel("ideal",
        [](const DictPtr&, const std::vector<Component>& comps)
            -> std::unique_ptr<ActivityModel>
        { return std::make_unique<IdealSolution>(comps.size()); });

    registerModel("NRTL",
        [](const DictPtr& d, const std::vector<Component>& comps)
            -> std::unique_ptr<ActivityModel>
        { return std::make_unique<NRTL>(d, namesOf(comps)); });
    registerPairParameterUnits("NRTL", NRTL::pairParameterUnits());

    registerModel("Wilson",
        [](const DictPtr& d, const std::vector<Component>& comps)
            -> std::unique_ptr<ActivityModel>
        { return std::make_unique<Wilson>(d, comps); });   // self-sets molar volumes
    registerPairParameterUnits("Wilson", Wilson::pairParameterUnits());

    // Electrolyte activity (pitzer / eNRTL) is NO LONGER an activityModel option:
    // an electrolyte case SELECTS a propertyPackage and the ThermoPackageBuilder
    // assembles the ElectrolyteActivity directly (the legacy configure()/(comps,model)
    // ctor path was retired 2026-06-30).  A thermoPackage `activityModel { model
    // pitzer; }` now fails loudly at ActivityModel::New -- which is correct.

    registerModel("UNIFAC",
        [](const DictPtr& d, const std::vector<Component>& comps)
            -> std::unique_ptr<ActivityModel>
        { return std::make_unique<UNIFAC>(d, namesOf(comps)); });

    // The same equations with the completed tables of Hayer et al. (2025).
    registerModel("UNIFAC2",
        [](const DictPtr& d, const std::vector<Component>& comps)
            -> std::unique_ptr<ActivityModel>
        { return std::make_unique<UNIFAC>(d, namesOf(comps), "UNIFAC2"); });
    registerModel("UNIFACDortmund2",
        [](const DictPtr& d, const std::vector<Component>& comps)
            -> std::unique_ptr<ActivityModel>
        { return std::make_unique<UNIFACDortmund>(d, namesOf(comps), "UNIFACDortmund2"); });

    // Modified UNIFAC (Dortmund): Gmehling, Li & Schiller 1993 Tables III-IV.
    registerModel("UNIFACDortmund",
        [](const DictPtr& d, const std::vector<Component>& comps)
            -> std::unique_ptr<ActivityModel>
        { return std::make_unique<UNIFACDortmund>(d, namesOf(comps)); });

    // COGNAC: the case's table of per-atom modified-UNIFAC parameters, written
    // by the network at curation time, evaluated by the UNIFACDortmund code.
    registerModel("COGNAC",
        [](const DictPtr& d, const std::vector<Component>& comps)
            -> std::unique_ptr<ActivityModel>
        { return std::make_unique<CognacTable>(d, namesOf(comps)); });

    registerModel("UNIQUAC",
        [](const DictPtr& d, const std::vector<Component>& comps)
            -> std::unique_ptr<ActivityModel>
        { return std::make_unique<UNIQUAC>(d, namesOf(comps)); });
    registerPairParameterUnits("UNIQUAC", UNIQUAC::pairParameterUnits());

    // COSMO-SAC 2002 (NIST benchmark variant); surface data per component's
    // `cosmo {}` block -- needs the full Component objects (like Wilson).
    registerModel("cosmoSAC",
        [](const DictPtr& d, const std::vector<Component>& comps)
            -> std::unique_ptr<ActivityModel>
        { return std::make_unique<CosmoSac>(d, comps); });
}

} // namespace Choupo
