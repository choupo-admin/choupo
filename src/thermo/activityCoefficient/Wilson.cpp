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

#include "Wilson.H"
#include "core/PropertySourceLog.H"
#include "core/Advisory.H"
#include "thermo/ApproximationAuthorisation.H"
#include "core/Constants.H"
#include "core/ThermoResolution.H"
#include "thermo/PairAudit.H"
#include "thermo/PairSets.H"
#include "thermo/Database.H"

#include <atomic>
#include <cmath>
#include <filesystem>
#include <iostream>
#include <map>
#include <stdexcept>
#include <string>

namespace Choupo {

namespace fs = std::filesystem;

namespace {

std::size_t findIndex(const std::vector<std::string>& names,
                      const std::string& name)
{
    for (std::size_t i = 0; i < names.size(); ++i)
        if (names[i] == name) return i;
    throw std::runtime_error("Wilson: component '" + name
        + "' not found in thermoPackage component list");
}

std::string alphaPairFilename(const std::string& a, const std::string& b)
{
    return (a < b ? a + "-" + b : b + "-" + a) + ".dat";
}

fs::path locatePairFile(const std::string& pairName)
{
    fs::path caseFile = fs::current_path()
                        / "constant" / "parameters" / "Wilson" / pairName;
    if (fs::exists(caseFile)) return caseFile;

    const auto& root = Database::currentRoot();
    if (!root.empty())
    {
        fs::path stdFile = fs::path(root)
                           / "standards" / "parameters" / "Wilson" / pairName;
        if (fs::exists(stdFile)) return stdFile;
        fs::path localFile = fs::path(root)
                           / "local" / "parameters" / "Wilson" / pairName;
        if (fs::exists(localFile)) return localFile;
    }
    return {};
}

} // anonymous

//  Lambda_ij = (V_j / V_i) exp(-A_ij / (R T)) with R in J/(mol K) (gamma()
//  below): A_ij is a molar energy, J/mol.
const std::map<std::string, std::string>& Wilson::pairParameterUnits()
{
    static const std::map<std::string, std::string> u{
        { "A_ij", "J/mol" }, { "A_ji", "J/mol" } };
    return u;
}

Wilson::Wilson(const DictPtr& dict, const std::vector<Component>& comps)
:   n_(comps.size())
{
    Amat_.assign(n_*n_, 0.0);
    idealPair_.assign(n_*n_, false);
    V_.assign(n_,    0.0);

    // Molar volumes straight from the components -- self-configured AT
    // construction (no post-construction setMolarVolumes two-phase dance).
    // Throw LOUD on a missing Vliq (no silent crutch).
    std::vector<std::string> names;  names.reserve(n_);
    for (std::size_t i = 0; i < n_; ++i)
    {
        names.push_back(comps[i].name());
        if (comps[i].Vliq() <= 0.0)
            throw std::runtime_error("Wilson: component '" + comps[i].name()
                + "' has Vliq <= 0 -- add 'Vliq' to its data/components/*.dat");
        V_[i] = comps[i].Vliq();
        { static std::atomic<unsigned> seen{0}; PropertySourceLog::instance().parameterOnce(seen, "Wilson activity model", "the molar-volume ratio V_j/V_i in Lambda_ij"); }
    }

    std::vector<bool> covered(n_*n_, false);
    for (std::size_t i = 0; i < n_; ++i) covered[i*n_ + i] = true;

    auto record = [&](const std::string& ni, const std::string& nj,
                      const std::string& status, const std::string& source,
                      const std::string& provSource,
                      const DictPtr& provDict = nullptr,
                      const std::string& setName = "")
    {
        PairResolution r{ "Wilson", ni, nj, status, source, provSource };
        r.set = setName;
        fillPairAudit(r, provDict, ni + "-" + nj, status == "standard");
        if (provDict)   // a record's declared span is guarded (C35 item 5)
            spanGuard_.add("Wilson", findIndex(names, ni), findIndex(names, nj),
                           ni + "-" + nj, r);
        recordPair(std::move(r));
    };

    auto applyPair = [&](const DictPtr& p, const std::string& sourceLabel)
    {
        const std::string ni = p->lookupWord("i");
        const std::string nj = p->lookupWord("j");
        const std::size_t i = findIndex(names, ni);
        const std::size_t j = findIndex(names, nj);
        if (i == j)
            throw std::runtime_error("Wilson: pair refers to same component '"
                + ni + "' (" + sourceLabel + ")");
        if (covered[i*n_ + j])
            throw std::runtime_error("Wilson: the pair " + ni + "-" + nj
                + " is declared twice (" + sourceLabel + "); the parameters used would"
                " depend on the order of the declarations.  Keep one.");

        Amat_[i*n_ + j] = p->lookupScalar("A_ij");
        Amat_[j*n_ + i] = p->lookupScalar("A_ji");

        covered[i*n_ + j] = true;
        covered[j*n_ + i] = true;
    };

    // ---- Phase 1: inline pairs ---------------------------------------
    if (dict->found("pairs"))
        for (const auto& p : dict->lookupDictList("pairs"))
        {
            applyPair(p, "inline");
            record(p->lookupWord("i"), p->lookupWord("j"), pairSourceOf(p).first, pairSourceOf(p).second,
                   declaredProvSource(p, pairSourceOf(p).second),
                   declaredProvenance(p), p->lookupWordOrDefault("resolvedSet", ""));
        }

    // ---- Phase 2: file lookup for any uncovered pair -----------------
    // HYBRID (mirrors NRTL, Vítor's "see-then-decide"): a pair with no
    // parameters anywhere DEFAULTS TO IDEAL (Λ_ij = Λ_ji = 1 -> that binary
    // contributes nothing) instead of aborting, so Wilson can be turned on in
    // a multi-component package and the missing pairs fitted/added later.
    // Never silent: each ideal-defaulted pair is announced + recorded.
    std::vector<std::string> idealDefaulted;
    for (std::size_t i = 0; i < n_; ++i)
        for (std::size_t j = i + 1; j < n_; ++j)
        {
            if (covered[i*n_ + j]) continue;

            const std::string fname = alphaPairFilename(names[i], names[j]);
            fs::path file = locatePairFile(fname);

            if (file.empty())
            {
                idealPair_[i*n_ + j] = idealPair_[j*n_ + i] = true;
                covered[i*n_ + j] = covered[j*n_ + i] = true;
                idealDefaulted.push_back(names[i] + "-" + names[j]);
                record(names[i], names[j], "idealDefault", "ideal-default", "");
                continue;
            }

            auto fileDict = Dictionary::fromFile(file.string());
            //  K3: the record's preferred set (a single block reads untouched).
            bool setNamed = false;
            std::string setUsed;
            fileDict = pairsets::resolve(fileDict, "", file.string(), &setUsed, &setNamed);
            const bool isProposed =
                file.string().find("/local/parameters/") != std::string::npos;
            if (isProposed)
            {
                const bool isNew = AdvisoryLog::instance().add(
                    "provenance", "warning", "Wilson " + names[i] + "-" + names[j],
                    "loaded from data/local/parameters -- UNVERIFIED");
                if (isNew)
                    std::cout << "  [local] Wilson binary pair " << names[i]
                              << "-" << names[j]
                              << ": UNVERIFIED local (imported/licensed) data\n";
            }

            if (fileDict->found("model"))
            {
                const std::string declaredModel = fileDict->lookupWord("model");
                if (declaredModel != "Wilson")
                    throw std::runtime_error(
                        "Wilson: " + file.string() + " declares model '"
                        + declaredModel + "' but case requires Wilson");
            }

            if (fileDict->found("parameters"))
                applyPair(fileDict->subDict("parameters"), file.string());
            else
                throw std::runtime_error(
                    "Wilson: " + file.string() + " missing 'parameters' block");

            std::string provSource;
            if (fileDict->found("provenance"))
                provSource = fileDict->subDict("provenance")
                                 ->lookupWordOrDefault("source", "");
            const std::string tier = isProposed ? "local" :
                (file.string().find("/standards/") != std::string::npos) ? "standard" : "caseRoot";
            record(names[i], names[j], tier, file.string(), provSource,
               fileDict->found("provenance")
                   ? fileDict->subDict("provenance") : nullptr,
               setNamed ? setUsed : std::string());
        }

    // THE SUBSTITUTION IS AUTHORISED BEFORE IT HAPPENS, OR IT IS REFUSED.
    // Refuse / record / announce all live in ONE home -- NRTL, UNIQUAC and
    // Wilson reach this default by the same route and answer for it the same
    // way.  See thermo/ApproximationAuthorisation.H.
    resolveIdealPairSubstitution("Wilson", idealDefaulted);

    //  THE VOLUME RATIO NEEDS ONE TEMPERATURE (C378, TR-12).  Lambda_ij =
    //  (V_j / V_i) exp(-A_ij / R T) reads the records' `Vliq` as volumes at
    //  25 C, the convention a Wilson pair is regressed under.  A record that
    //  states its datum at another temperature (`VliqT`) would enter the
    //  ratio at a different temperature from its partner, and a cryogen has
    //  no liquid at 25 C at all.  An ideal-defaulted pair never reads the
    //  ratio (Lambda = 1), so only a pair that carries parameters is
    //  refused -- by name, with the remedy.  No shipped Wilson record names
    //  a component that states `VliqT`.
    for (std::size_t i = 0; i < n_; ++i)
        for (std::size_t j = 0; j < n_; ++j)
        {
            if (i == j || idealPair_[i*n_ + j]) continue;
            for (const std::size_t k : { i, j })
                if (comps[k].hasVliqT() && comps[k].VliqT() != 298.15)
                    throw std::runtime_error("Wilson: pair " + names[i] + "-"
                        + names[j] + " reads the molar-volume ratio at 25 C,"
                        " but component '" + names[k] + "' states its Vliq at"
                        " VliqT = " + std::to_string(comps[k].VliqT()) + " K."
                        "  A volume ratio between two temperatures is not"
                        " the one the pair was regressed with.  Use NRTL or"
                        " UNIQUAC for this pair, or give the record a 25 C"
                        " volume from a measurement.");
        }
}


sVector Wilson::gamma(scalar T, const sVector& x) const
{
    // A pair used outside the temperature span its record declares is
    // ANNOUNCED (thermo/PairAudit.H, PairSpanGuard); no number changes.
    spanGuard_.check(T, x);

    const scalar RT = constant::R * T;

    // Λ matrix at this T
    std::vector<scalar> L(n_*n_, 1.0);
    for (std::size_t i = 0; i < n_; ++i)
        for (std::size_t j = 0; j < n_; ++j)
        {
            if (i == j) { L[i*n_+j] = 1.0; continue; }
            // Ideal-defaulted pair (no params): Λ = 1, no interaction.
            if (idealPair_[i*n_+j]) { L[i*n_+j] = 1.0; continue; }
            L[i*n_+j] = (V_[j] / V_[i]) * std::exp(-Amat_[i*n_+j] / RT);
        }

    // Pre-compute  S_i = Σ_j x_j Λ_ij
    sVector S(n_, 0.0);
    for (std::size_t i = 0; i < n_; ++i)
    {
        scalar s = 0.0;
        for (std::size_t j = 0; j < n_; ++j) s += x[j] * L[i*n_+j];
        S[i] = s;
    }

    sVector lnGamma(n_, 0.0);
    for (std::size_t i = 0; i < n_; ++i)
    {
        scalar sum2 = 0.0;
        for (std::size_t k = 0; k < n_; ++k)
        {
            if (S[k] > 0.0)
                sum2 += x[k] * L[k*n_+i] / S[k];
        }
        lnGamma[i] = 1.0 - std::log(S[i]) - sum2;
    }

    sVector gam(n_);
    for (std::size_t i = 0; i < n_; ++i) gam[i] = std::exp(lnGamma[i]);
    return gam;
}

void Wilson::lnGammaDerivatives(scalar T, const sVector& x,
                                sVector& dlng_dn, sVector& dlng_dT) const
{
    if (x.size() != n_)
        throw std::runtime_error("Wilson::lnGammaDerivatives: x.size() != n_components");
    spanGuard_.check(T, x);
    const std::size_t n = n_;
    const scalar RT = constant::R * T;

    //  Lambda_ij and dLambda_ij/dT = Lambda_ij A_ij / (R T^2).  A_ij is constant
    //  in T; the diagonal and ideal-defaulted pairs are Lambda = 1, derivative 0.
    std::vector<scalar> L(n*n, 1.0), dL(n*n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = 0; j < n; ++j)
        {
            if (i == j || idealPair_[i*n + j]) continue;
            L [i*n + j] = (V_[j] / V_[i]) * std::exp(-Amat_[i*n + j] / RT);
            dL[i*n + j] = L[i*n + j] * Amat_[i*n + j] / (RT * T);
        }

    scalar X = 0.0;
    sVector S(n, 0.0), dS(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        X += x[i];
        for (std::size_t j = 0; j < n; ++j)
        {
            S [i] += x[j] * L [i*n + j];
            dS[i] += x[j] * dL[i*n + j];
        }
    }

    // The degree-0 form carries ln(S_i / X): the 1/X term (1 on the simplex).
    const scalar invX = (X > 0.0) ? 1.0 / X : 0.0;
    dlng_dn.assign(n*n, 0.0);
    dlng_dT.assign(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        for (std::size_t m = 0; m < n; ++m)
        {
            scalar d = invX;
            if (S[i] > 0.0) d -= L[i*n + m] / S[i];
            if (S[m] > 0.0) d -= L[m*n + i] / S[m];
            for (std::size_t k = 0; k < n; ++k)
                if (S[k] > 0.0)
                    d += x[k] * L[k*n + i] * L[k*n + m] / (S[k] * S[k]);
            dlng_dn[i*n + m] = d;
        }
        scalar dT = 0.0;
        if (S[i] > 0.0) dT -= dS[i] / S[i];
        for (std::size_t k = 0; k < n; ++k)
            if (S[k] > 0.0)
                dT -= x[k] * (dL[k*n + i] / S[k] - L[k*n + i] * dS[k] / (S[k] * S[k]));
        dlng_dT[i] = dT;
    }
}

} // namespace Choupo
