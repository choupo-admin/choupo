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
\*---------------------------------------------------------------------------*/

#include "FilmSpeciation.H"

#include "core/Dictionary.H"
#include "core/Identifiers.H"
#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/ENRTLActivity.H"

#include <cmath>
#include <limits>
#include <set>
#include <stdexcept>
#include <map>
#include <memory>

namespace Choupo {
namespace packed {

using electrolyte::SpeciationInput;
using electrolyte::SpeciationReaction;
using electrolyte::SpeciationResult;
using electrolyte::SpeciationSolver;
using electrolyte::SpeciesRow;

namespace {

constexpr scalar Tref = 298.15;     // T for stoichiometry-only expansions
constexpr int    maxDepth = 16;     // formation chains deeper than this refuse

DictPtr scopeBlock(const std::vector<std::string>& records,
                   const std::string& reason)
{
    std::string text = "networkScope restricted;\nnetwork (";
    for (const auto& r : records) text += " " + r;
    text += " );\nreason \"" + reason + "\";\n";
    return Dictionary::fromString(text, "<FilmSpeciation scope>");
}

bool sameMap(const std::map<std::string, scalar>& a,
             const std::map<std::string, scalar>& b)
{
    std::set<std::string> keys;
    for (const auto& [k, v] : a) if (v != 0.0) keys.insert(k);
    for (const auto& [k, v] : b) if (v != 0.0) keys.insert(k);
    for (const auto& k : keys)
    {
        const auto ia = a.find(k);
        const auto ib = b.find(k);
        const scalar va = ia == a.end() ? 0.0 : ia->second;
        const scalar vb = ib == b.end() ? 0.0 : ib->second;
        if (va != vb) return false;
    }
    return true;
}

} // namespace

KineticStep KineticStep::co2Hydroxide()
{
    KineticStep s;
    s.heldRecord  = "CO2aq-formation";
    s.heldSpecies = "CO2aq";
    s.reactants   = { { "CO2aq", 1.0 }, { "OH", 1.0 } };
    s.products    = { { "HCO3", 1.0 } };
    return s;
}

KineticStep KineticStep::co2Carbamate()
{
    KineticStep s;
    s.heldSpecies = "CO2aq";
    s.reactants   = { { "CO2aq", 1.0 }, { "MEA", 2.0 } };
    s.products    = { { "MEACOO", 1.0 }, { "HMEA", 1.0 } };
    s.extraTerms  = { { { "CO2aq", 1.0 }, { "MEA", 1.0 }, { "H2O", 1.0 } } };
    return s;
}

KineticStep KineticStep::carbamateReversion()
{
    KineticStep s;
    s.heldSpecies = "MEACOO";
    s.reactants   = { { "MEACOO", 1.0 }, { "H2O", 1.0 } };
    s.products    = { { "MEA", 1.0 }, { "HCO3", 1.0 } };
    return s;
}

scalar FilmTableau::chargeOfSource(std::size_t step) const
{
    scalar q = 0.0;
    for (std::size_t k = 0; k < transported.size(); ++k)
        q += source.at(step)[k] * charge[k];
    return q;
}

FilmSpeciation::FilmSpeciation(const SpeciationSolver& master,
                               std::vector<KineticStep> steps,
                               scalar solventMW)
:
    model_(master.activity().modelName()),
    set_(master.set()),
    density_(master.solventDensities()),
    steps_(std::move(steps)),
    solventMW_(solventMW)
{
    if (master.restricted())
    {
        for (const auto& r : master.reactions())
            masterRecords_.push_back(r.record);
        masterReason_ = master.restrictionReason();
    }
    //  The twin: built from the model name as the engine builds its own
    //  (ReactiveVLE.cpp:123); the same constructor loads the same tree plus
    //  the case's delta.  A master restriction travels with it.
    //  A set-owned model names itself `<model>/<set>` (ENRTLActivity.cpp:118);
    //  the solver's constructor composes that key from (model, set).
    if (!set_.empty() && model_.size() > set_.size() + 1
        && model_.compare(model_.size() - set_.size() - 1, std::string::npos, "/" + set_) == 0)
        model_.resize(model_.size() - set_.size() - 1);
    twin_ = std::make_unique<SpeciationSolver>(model_, set_);
    for (const auto& [solvent, rho] : density_) twin_->setSolventDensity(solvent, rho);
    if (!masterRecords_.empty())
        twin_->applyNetworkScope(scopeBlock(masterRecords_, masterReason_));

    for (auto& s : steps_)
    {
        if (s.heldRecord.empty())
        {
            //  The network's one record forming the held species (a set's
            //  records carry their paper's stems).
            for (const auto& r : twin_->reactions())
                if (r.species == s.heldSpecies)
                {
                    if (!s.heldRecord.empty())
                        throw std::runtime_error("FilmSpeciation: two records"
                            " of the network form '" + s.heldSpecies + "' ("
                            + s.heldRecord + ", " + r.record + ").");
                    s.heldRecord = r.record;
                }
            if (s.heldRecord.empty())
                throw std::runtime_error("FilmSpeciation: the film holds '"
                    + s.heldSpecies + "' kinetic, but no record of the"
                    " package's speciation network forms it -- nothing to"
                    " hold (is the package's network the one this step is"
                    " written for?).");
        }
        const SpeciationReaction* rec = recordOf(s.heldRecord);
        if (!rec)
            throw std::runtime_error("FilmSpeciation: the film holds '"
                + s.heldRecord + "' kinetic, but the package's speciation"
                " network has no record with that stem -- nothing to hold.");
        if (s.heldSpecies.empty()) s.heldSpecies = rec->species;
        if (s.heldSpecies != rec->species)
            throw std::runtime_error("FilmSpeciation: record '"
                + s.heldRecord + "' forms '" + rec->species + "', not '"
                + s.heldSpecies + "'.");
        scalar nuHeld = 0.0;
        for (const auto& [sp, nu] : s.reactants)
            if (sp == s.heldSpecies) nuHeld += nu;
        if (nuHeld <= 0.0)
            throw std::runtime_error("FilmSpeciation: the rate pathway of '"
                + s.heldRecord + "' must consume its held species '"
                + s.heldSpecies + "' as a reactant.");
        //  The step on masters (held species out) must be nu_held times the
        //  held record's own master list, water included: the tableau is the
        //  record's stoichiometry, the pathway only names the rate's species.
        std::map<std::string, scalar> step;
        scalar stepWater = 0.0;
        for (const auto& [sp, nu] : s.products)
        {
            const SpeciesForm f = form(sp, Tref);
            for (const auto& [m, v] : f.masters) step[m] += nu * v;
            stepWater += nu * f.nuWater;
        }
        for (const auto& [sp, nu] : s.reactants)
        {
            if (sp == s.heldSpecies) continue;
            const SpeciesForm f = form(sp, Tref);
            for (const auto& [m, v] : f.masters) step[m] -= nu * v;
            stepWater -= nu * f.nuWater;
        }
        const SpeciesForm h = form(s.heldSpecies, Tref);
        std::map<std::string, scalar> want;
        for (const auto& [m, v] : h.masters) want[m] = nuHeld * v;
        if (!sameMap(step, want) || stepWater != nuHeld * h.nuWater)
            throw std::runtime_error("FilmSpeciation: the rate pathway of '"
                + s.heldRecord + "' does not balance on the network's masters"
                " against the record itself -- the pathway and the record"
                " describe different reactions.");
    }
}

FilmSpeciation::~FilmSpeciation() = default;

const SpeciationReaction*
FilmSpeciation::recordOf(const std::string& stem) const
{
    for (const auto& r : twin_->reactions())
        if (r.record == stem) return &r;
    return nullptr;
}

const SpeciesRow*
FilmSpeciation::row(const SpeciationResult& s, const std::string& name)
{
    for (const auto& r : s.rows)
        if (r.name == name) return &r;
    return nullptr;
}

SpeciesForm FilmSpeciation::form(const std::string& species, scalar T_K) const
{
    //  Recursive expansion through the twin's network; a name no record
    //  forms is a master (H included).
    struct Expand
    {
        const SpeciationSolver& net;
        scalar T;
        SpeciesForm operator()(const std::string& sp, int depth) const
        {
            if (sp == net.solventIdentity().species) { SpeciesForm w; w.nuWater = 1.0; return w; }
            if (depth > maxDepth)
                throw std::runtime_error("FilmSpeciation: the formation"
                    " chain of '" + sp + "' is deeper than "
                    + std::to_string(maxDepth) + " (a cycle in the records?)");
            SpeciesForm f;
            for (const auto& r : net.reactions())
                if (r.species == sp)
                {
                    f.nuWater = r.nuWater;
                    f.logK = SpeciationSolver::logK_T(r.logK25, r.hasDH, r.dH,
                                                      r.kt, T);
                    for (const auto& [m, nu] : r.masters)
                    {
                        const SpeciesForm g = (*this)(m, depth + 1);
                        for (const auto& [mm, v] : g.masters)
                            f.masters[mm] += nu * v;
                        f.nuWater += nu * g.nuWater;
                        f.logK    += nu * g.logK;
                    }
                    return f;
                }
            f.masters[sp] = 1.0;
            return f;
        }
    };
    return Expand{ *twin_, T_K }(species, 0);
}

scalar FilmSpeciation::apparentOxygen(const SpeciationResult& s) const
{
    if (set_.empty()) return std::numeric_limits<scalar>::quiet_NaN();
    scalar o = s.waterRatio / (electrolyte::ENRTLActivity::Mw * 1.0e-3);   // mol of water per kg of water (Mw in g/mol)
    for (const auto& r : s.rows) o += r.molality * SpeciationSolver::oxygenOfSpecies(r.name);
    return o;
}

SpeciationResult FilmSpeciation::solveTwin(
    const std::map<std::string, scalar>& totals, scalar T_K,
    const SpeciationResult* seed, scalar apparentO) const
{
    SpeciationInput in;
    in.T = T_K;
    in.apparentOxygen = apparentO;
    in.solvePH = true;
    in.stoichiometricTotals = true;
    in.announceClosure = false;
    in.seed = seed;
    for (const auto& [m, v] : totals)
        if (m != twin_->solventIdentity().lyonium) in.totals[SpeciesId(m)] = v;
    return twin_->solve(in, 0);
}

std::map<std::string, scalar>
FilmSpeciation::collapse(const SpeciationResult& s) const
{
    std::map<std::string, scalar> t;
    for (const auto& r : s.rows)
    {
        if (r.name == twin_->solventIdentity().lyonium) continue;
        const SpeciesForm f = form(r.name, Tref);
        for (const auto& [m, nu] : f.masters)
            if (m != twin_->solventIdentity().lyonium) t[m] += nu * r.molality;
    }
    return t;
}

void FilmSpeciation::restrictOn(const SpeciationResult& reference)
{
    std::set<std::string> held;
    for (const auto& s : steps_) held.insert(s.heldRecord);
    admitted_.clear();
    for (const auto& r : twin_->reactions())
        if (!held.count(r.record) && row(reference, r.species))
            admitted_.push_back(r.record);
    for (const auto& s : steps_)
        if (!row(reference, s.heldSpecies))
            throw std::runtime_error("FilmSpeciation: the reference state"
                " carries no '" + s.heldSpecies + "' -- the record '"
                + s.heldRecord + "' the film holds kinetic is not active"
                " there.");
    if (admitted_.empty())
        throw std::runtime_error("FilmSpeciation: the reference state"
            " activates no record besides the held ones -- there is no"
            " equilibrium network left for the film.");

    std::string reason = "C715 film:";
    for (const auto& s : steps_) reason += " " + s.heldRecord;
    reason += steps_.empty() ? " nothing held kinetic"
                             : " held kinetic";
    restricted_ = std::make_unique<SpeciationSolver>(model_, set_);
    for (const auto& [solvent, rho] : density_) restricted_->setSolventDensity(solvent, rho);
    restricted_->applyNetworkScope(scopeBlock(admitted_, reason));

    //  ---- the tableau, from the twin's stoichiometry --------------------
    tableau_ = FilmTableau{};
    tableau_.nHeld = steps_.size();
    for (const auto& s : steps_)
    {
        tableau_.transported.push_back(s.heldSpecies);
        tableau_.charge.push_back(recordOf(s.heldRecord)->z);
    }
    for (const auto& [m, v] : collapse(reference))
    {
        (void)v;
        tableau_.transported.push_back(m);
        tableau_.charge.push_back(twin_->chargeOf(m));
    }
    tableau_.transported.push_back(twin_->solventIdentity().lyonium);
    tableau_.charge.push_back(1.0);

    const std::size_t n = tableau_.transported.size();
    for (std::size_t k = 0; k < steps_.size(); ++k)
    {
        const KineticStep& s = steps_[k];
        std::vector<scalar> src(n, 0.0);
        scalar water = 0.0;
        auto add = [&](const std::string& sp, scalar nu)
        {
            for (std::size_t j = 0; j < tableau_.nHeld; ++j)
                if (tableau_.transported[j] == sp) { src[j] += nu; return; }
            const SpeciesForm f = form(sp, Tref);
            water += nu * f.nuWater;
            for (const auto& [m, v] : f.masters)
            {
                bool placed = false;
                for (std::size_t j = tableau_.nHeld; j < n; ++j)
                    if (tableau_.transported[j] == m)
                    {
                        src[j] += nu * v;
                        placed = true;
                        break;
                    }
                if (!placed && v != 0.0)
                    throw std::runtime_error("FilmSpeciation: step '"
                        + s.heldRecord + "' moves master '" + m + "', which"
                        " the reference state does not carry.");
            }
        };
        for (const auto& [sp, nu] : s.products)  add(sp,  nu);
        for (const auto& [sp, nu] : s.reactants) add(sp, -nu);
        tableau_.source.push_back(std::move(src));
        tableau_.sourceWater.push_back(water);
    }
}

const FilmTableau& FilmSpeciation::tableau() const
{
    if (!restricted_)
        throw std::logic_error("FilmSpeciation::tableau before restrictOn");
    return tableau_;
}

FilmNodeTotals FilmSpeciation::split(const SpeciationResult& eq) const
{
    if (!restricted_)
        throw std::logic_error("FilmSpeciation::split before restrictOn");
    FilmNodeTotals n;
    n.masters = collapse(eq);
    for (const auto& s : steps_)
    {
        const SpeciesRow* r = row(eq, s.heldSpecies);
        const scalar m = r ? r->molality : 0.0;
        n.held.push_back(m);
        for (const auto& [mm, v] : form(s.heldSpecies, Tref).masters)
            if (mm != twin_->solventIdentity().lyonium) n.masters[mm] -= v * m;
    }
    const scalar aO = apparentOxygen(eq);
    if (std::isfinite(aO))
    {
        n.waterO = aO;
        for (const auto& [mm, v] : n.masters) n.waterO -= v * SpeciationSolver::oxygenOfSpecies(mm);
        for (std::size_t k = 0; k < steps_.size(); ++k)
            n.waterO -= n.held[k] * SpeciationSolver::oxygenOfSpecies(steps_[k].heldSpecies);
    }
    return n;
}

SpeciationResult FilmSpeciation::solveNode(const FilmNodeTotals& node,
                                           scalar T_K,
                                           const SpeciationResult* seed) const
{
    if (!restricted_)
        throw std::logic_error("FilmSpeciation::solveNode before restrictOn");
    SpeciationInput in;
    in.T = T_K;
    in.solvePH = true;
    in.stoichiometricTotals = true;
    in.announceClosure = false;
    in.seed = seed;
    for (const auto& [m, v] : node.masters)
        if (m != twin_->solventIdentity().lyonium) in.totals[SpeciesId(m)] = v;
    for (std::size_t k = 0; k < steps_.size(); ++k)
        in.totals[SpeciesId(steps_[k].heldSpecies)] = node.held.at(k);
    //  A true-water set: the node's apparent O = the water basis's (a film
    //  constant) + the O its transported totals carry.
    if (std::isfinite(node.waterO))
    {
        scalar o = node.waterO;
        for (const auto& [m, v] : node.masters)
            if (m != twin_->solventIdentity().lyonium) o += v * SpeciationSolver::oxygenOfSpecies(m);
        for (std::size_t k = 0; k < steps_.size(); ++k)
            o += node.held.at(k) * SpeciationSolver::oxygenOfSpecies(steps_[k].heldSpecies);
        in.apparentOxygen = o;
    }
    return restricted_->solve(in, 0);
}

scalar FilmSpeciation::omega(std::size_t k, const SpeciationResult& node,
                             scalar T_K) const
{
    const KineticStep& s = steps_.at(k);
    scalar logQ = 0.0, logK = 0.0, nuW = 0.0;
    bool zeroProduct = false, zeroReactant = false;
    auto term = [&](const std::string& sp, scalar nu)
    {
        const SpeciesRow* r = row(node, sp);
        const scalar a = (sp == twin_->solventIdentity().species) ? node.aw : (r ? r->activity : 0.0);
        if (a <= 0.0) (nu > 0.0 ? zeroProduct : zeroReactant) = true;
        else logQ += nu * std::log10(a);
        const SpeciesForm f = form(sp, T_K);
        logK += nu * f.logK;
        nuW  += nu * f.nuWater;
    };
    for (const auto& [sp, nu] : s.products)  term(sp,  nu);
    for (const auto& [sp, nu] : s.reactants) term(sp, -nu);
    if (zeroReactant) return std::numeric_limits<scalar>::infinity();
    if (zeroProduct)  return 0.0;
    logQ -= nuW * std::log10(node.aw);
    return std::pow(10.0, logQ - logK);
}

scalar FilmSpeciation::concentration(const SpeciationResult& node,
                                     const std::string& species,
                                     scalar kgwPerM3) const
{
    if (species == twin_->solventIdentity().species) return kgwPerM3 / solventMW_;
    const SpeciesRow* r = row(node, species);
    return (r ? r->molality : 0.0) * kgwPerM3;
}

scalar FilmSpeciation::kprime(std::size_t k, const SpeciationResult& node,
                              scalar kf, scalar kgwPerM3,
                              const std::vector<scalar>& kExtra) const
{
    const KineticStep& s = steps_.at(k);
    auto termOf = [&](scalar kc, const std::vector<std::pair<std::string, scalar>>& orders)
    {
        scalar v = kc, held = 0.0;
        for (const auto& [sp, nu] : orders)
        {
            if (sp == s.heldSpecies) { held += nu; continue; }
            v *= std::pow(concentration(node, sp, kgwPerM3), nu);
        }
        if (held != 1.0)
            throw std::runtime_error("FilmSpeciation::kprime: step '" + s.heldRecord
                + "' is not first order in its held species '" + s.heldSpecies + "'.");
        return v;
    };
    scalar kp = termOf(kf, s.reactants);
    if (kExtra.size() > s.extraTerms.size())
        throw std::logic_error("FilmSpeciation::kprime: more constants than extra terms");
    for (std::size_t t = 0; t < kExtra.size(); ++t)
        kp += termOf(kExtra[t], s.extraTerms[t]);
    return kp;
}

scalar FilmSpeciation::rate(std::size_t k, const SpeciationResult& node,
                            scalar T_K, scalar kf, scalar kgwPerM3,
                            const std::vector<scalar>& kExtra) const
{
    const KineticStep& s = steps_.at(k);
    auto termOf = [&](scalar kc, const std::vector<std::pair<std::string, scalar>>& orders)
    {
        scalar v = kc;
        for (const auto& [sp, nu] : orders)
            v *= std::pow(concentration(node, sp, kgwPerM3), nu);
        return v;
    };
    scalar fwd = termOf(kf, s.reactants);
    if (kExtra.size() > s.extraTerms.size())
        throw std::logic_error("FilmSpeciation::rate: more constants than extra terms");
    for (std::size_t t = 0; t < kExtra.size(); ++t)
        fwd += termOf(kExtra[t], s.extraTerms[t]);
    if (fwd == 0.0) return 0.0;
    return fwd * (1.0 - omega(k, node, T_K));
}

} // namespace packed
} // namespace Choupo
