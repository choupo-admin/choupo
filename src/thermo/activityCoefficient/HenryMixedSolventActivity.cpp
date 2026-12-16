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
\*---------------------------------------------------------------------------*/

#include "HenryMixedSolventActivity.H"

#include "UNIFAC.H"
#include "UNIQUAC.H"
#include "thermo/Component.H"
#include "thermo/Database.H"
#include "thermo/henrysLaw/HenrysLawRegistry.H"

#include <algorithm>
#include <cmath>
#include <stdexcept>

namespace Choupo {

namespace {

const char* const kWho = "thermophysicalPropertySystem: liquid `solutes` group: ";

std::size_t indexIn(const std::vector<std::string>& names, const std::string& w,
                    const char* what)
{
    const auto it = std::find(names.begin(), names.end(), w);
    if (it == names.end())
        throw std::runtime_error(std::string(kWho) + what + " '" + w
            + "' is not a component of the package.");
    return static_cast<std::size_t>(it - names.begin());
}

} // namespace

HenryMixedSolventActivity::HenryMixedSolventActivity(
    const DictPtr& dict, const std::vector<Component>& components)
{
    n_ = components.size();
    for (const auto& c : components) names_.push_back(c.name());
    soluteNames_  = dict->lookupWordList("solutes");
    solventNames_ = dict->lookupWordList("solvents");
    if (soluteNames_.empty())
        throw std::runtime_error(std::string(kWho) + "`components ( ... )` is"
            " empty -- name the dissolved gases of the group.");
    if (solventNames_.empty())
        throw std::runtime_error(std::string(kWho) + "`solvents ( ... )` is"
            " empty -- name the solvents each solute has a Henry record in.");

    soluteSlot_.assign(n_, -1);
    for (const auto& s : soluteNames_)
    {
        const std::size_t i = indexIn(names_, s, "solute");
        if (soluteSlot_[i] >= 0)
            throw std::runtime_error(std::string(kWho) + "solute '" + s
                + "' is listed twice.");
        soluteSlot_[i] = static_cast<int>(roles_.solutes.size());
        roles_.solutes.push_back(i);
    }
    for (const auto& s : solventNames_)
    {
        const std::size_t j = indexIn(names_, s, "solvent");
        if (soluteSlot_[j] >= 0)
            throw std::runtime_error(std::string(kWho) + "'" + s + "' is"
                " declared both a solute and a solvent of the group -- a"
                " component is one or the other.");
        if (std::find(roles_.solvents.begin(), roles_.solvents.end(), j)
            != roles_.solvents.end())
            throw std::runtime_error(std::string(kWho) + "solvent '" + s
                + "' is listed twice.");
        roles_.solvents.push_back(j);
    }

    //  Every (solute, declared solvent) pair is a RECORD, read now (a missing
    //  or malformed one refuses at load, never inside a flash).  v_inf and
    //  margulesA have no published mixed-solvent rule: a record that carries
    //  either is refused here rather than half-applied.
    HenrysLawRegistry::ensureLoaded();
    records_.resize(soluteNames_.size());
    for (std::size_t a = 0; a < soluteNames_.size(); ++a)
        for (const auto& sv : solventNames_)
        {
            const std::string& su = soluteNames_[a];
            if (!HenrysLawRegistry::has(su, sv))
                throw std::runtime_error(std::string(kWho) + "no Henry record"
                    " parameters/Henry/" + su + "-" + sv + ".dat for solute '"
                    + su + "' in the declared solvent '" + sv + "' -- the"
                    " mixed-solvent rule needs one measured constant per"
                    " (solute, solvent); add the record or remove '" + sv
                    + "' from `solvents` (it then stays in the liquid as a"
                      " spectator, outside the ln H weights).");
            const HenrysLaw& hl = HenrysLawRegistry::byPair(su, sv);
            if (hl.v_inf() > 0.0 || hl.margulesA() != 0.0)
                throw std::runtime_error(std::string(kWho) + "the record"
                    " parameters/Henry/" + su + "-" + sv + ".dat carries "
                    + (hl.v_inf() > 0.0 ? "`v_inf`" : "`margulesA`")
                    + " (the single-solvent pressure / concentration"
                      " correction); no mixing rule for it is implemented in a"
                      " mixed solvent.  Use `formulation diluteSolution` for"
                      " that one solvent, or a case record without the term.");
            records_[a].push_back(hl);
        }

    //  The inner model, on the reduced component list.
    //  A Component is not copyable: each of the reduced list is born where
    //  every copy is born, Database::loadComponent (case overlay and pins
    //  applied there), from the root the package itself was loaded from.
    std::vector<Component>   reduced;
    std::vector<std::string> reducedNames;
    const Database db(Database::currentRoot());
    for (std::size_t i = 0; i < n_; ++i)
        if (soluteSlot_[i] < 0)
        {
            reduced.push_back(db.loadComponent(names_[i]));
            reducedNames.push_back(names_[i]);
        }
    DictPtr innerDict = dict->subDict("inner");
    innerDict = injectUnifacGroups(innerDict, reducedNames, reduced);
    injectUniquacRQ(innerDict, reducedNames, reduced);
    inner_ = ActivityModel::New(innerDict, reduced);
    if (inner_->asElectrolyte() || inner_->asHenryMixedSolvent())
        throw std::runtime_error(std::string(kWho) + "the liquid's activity"
            " model '" + inner_->modelName() + "' carries its own solute"
            " reference; the group is implemented around a molecular model.");
    modelName_ = "henryMixedSolvent(" + inner_->modelName() + ")";
}

std::vector<std::string> HenryMixedSolventActivity::spectatorNames() const
{
    std::vector<std::string> out;
    for (std::size_t i = 0; i < n_; ++i)
        if (soluteSlot_[i] < 0
            && std::find(roles_.solvents.begin(), roles_.solvents.end(), i)
               == roles_.solvents.end())
            out.push_back(names_[i]);
    return out;
}

std::string HenryMixedSolventActivity::solventList() const
{
    std::string s = "(";
    for (std::size_t j = 0; j < solventNames_.size(); ++j)
        s += (j ? ", " : "") + solventNames_[j];
    return s + ")";
}

const HenrysLaw& HenryMixedSolventActivity::record(std::size_t i,
                                                   std::size_t j) const
{
    if (!isSolute(i) || j >= solventNames_.size())
        throw std::runtime_error("HenryMixedSolventActivity::record: not a"
            " (group solute, declared solvent) pair");
    return records_[static_cast<std::size_t>(soluteSlot_[i])][j];
}

scalar HenryMixedSolventActivity::referenceFugacity(std::size_t i,
                                                    scalar T) const
{
    return record(i, 0).H(T);
}

HenryMixture::Result HenryMixedSolventActivity::evaluate(scalar T,
                                                         const sVector& xIn) const
{
    //  A search may hand a composition a hair below zero; the kernel refuses
    //  a negative one as malformed, so round-off is cut here (and only that).
    sVector x(n_, 0.0);
    for (std::size_t i = 0; i < n_ && i < xIn.size(); ++i)
        x[i] = xIn[i] > 0.0 ? xIn[i] : 0.0;
    const HenryMixture::Basis b = HenryMixture::basis(x, roles_);
    const sVector gIn = inner_->gamma(T, b.xReduced);
    sVector lnGammaInner(gIn.size());
    for (std::size_t k = 0; k < gIn.size(); ++k)
        lnGammaInner[k] = std::log(std::max<scalar>(gIn[k], 1.0e-300));
    std::vector<sVector> lnH(records_.size()), dH(records_.size());
    for (std::size_t a = 0; a < records_.size(); ++a)
        for (const auto& hl : records_[a])
        {
            lnH[a].push_back(hl.lnH(T));
            dH[a].push_back(hl.dissolutionEnthalpy(T));   // C729 S3: hHenry
        }
    return HenryMixture::evaluate(x, roles_, b, lnH, dH, lnGammaInner, 0);
}

scalar HenryMixedSolventActivity::hHenry(scalar T, const sVector& x) const
{
    scalar sum = 0.0;
    for (std::size_t i = 0; i < n_ && i < x.size(); ++i)
        if (x[i] > 0.0) sum += x[i];
    if (!(sum > 0.0)) return 0.0;
    return evaluate(T, x).hHenry;
}

scalar HenryMixedSolventActivity::excessEnthalpy(scalar T,
                                                 const sVector& xIn) const
{
    sVector x(n_, 0.0);
    scalar sum = 0.0;
    for (std::size_t i = 0; i < n_ && i < xIn.size(); ++i)
    {
        x[i] = xIn[i] > 0.0 ? xIn[i] : 0.0;
        sum += x[i];
    }
    if (!(sum > 0.0)) return 0.0;
    //  The weight the kernel derives (x_S+ - x_H): Gibbs-Helmholtz on the
    //  n_S+ g^E(x'') of G and on the -g^E(x'')/RT inside each solute's
    //  ln H_mix.  Formed from the basis alone (no second inner gamma call).
    const HenryMixture::Basis b = HenryMixture::basis(x, roles_);
    return (b.xSplus - b.xH) * inner_->excessEnthalpy(T, b.xReduced);
}

sVector HenryMixedSolventActivity::gamma(scalar T, const sVector& x) const
{
    scalar sum = 0.0;
    for (std::size_t i = 0; i < n_ && i < x.size(); ++i)
        if (x[i] > 0.0) sum += x[i];
    if (!(sum > 0.0)) return sVector(n_, 1.0);      // no composition: nothing to price
    const HenryMixture::Result r = evaluate(T, x);
    sVector g(n_);
    for (std::size_t i = 0; i < n_; ++i) g[i] = std::exp(r.lnGamma[i]);
    return g;
}

void HenryMixedSolventActivity::requireInDomain(scalar T, const sVector& x,
                                                const std::string& where) const
{
    HenryMixture::requireInDomain(evaluate(T, x), where);
}

std::size_t HenryMixedSolventActivity::dominantSolvent(const sVector& x) const
{
    std::size_t best = roles_.solvents.front();
    scalar xBest = -1.0;
    for (std::size_t j : roles_.solvents)
        if (j < x.size() && x[j] > xBest) { xBest = x[j]; best = j; }
    return best;
}

std::string HenryMixedSolventActivity::notCertifiableReason() const
{
    return "activity model '" + modelName_ + "' prices its Henry solutes by"
           " the mixed-solvent rule, which has no interval enclosure of"
           " ln gamma";
}

} // namespace Choupo
