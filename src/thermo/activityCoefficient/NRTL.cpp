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

#include "NRTL.H"
#include "core/Advisory.H"
#include "core/Constants.H"
#include "thermo/ApproximationAuthorisation.H"
#include "core/ProblemDivergence.H"
#include "core/Origin.H"
#include "core/ThermoResolution.H"
#include "thermo/PairAudit.H"
#include "thermo/PairSets.H"
#include "thermo/Database.H"
#include "thermo/RecordResolver.H"

#include <algorithm>
#include <cmath>
#include <filesystem>
#include <iostream>
#include <limits>
#include <map>
#include <stdexcept>

namespace Choupo {

namespace fs = std::filesystem;

namespace {

std::size_t findIndex(const std::vector<std::string>& names,
                      const std::string& name)
{
    for (std::size_t i = 0; i < names.size(); ++i)
        if (names[i] == name) return i;
    throw std::runtime_error("NRTL: component '" + name
        + "' not found in thermoPackage component list");
}

// Build "<a>-<b>.dat" with components sorted alphabetically.
std::string alphaPairFilename(const std::string& a, const std::string& b)
{
    return (a < b ? a + "-" + b : b + "-" + a) + ".dat";
}

// Try to locate the pair file.  ONE spelling across every tier (Migration 2):
// parameters/NRTL/<pair>.dat, resolved in precedence order
//     0. <nodeBase>/constant/parameters/NRTL/<pair>.dat    (per-node, Item 0b)
//     1. <cwd>/constant/parameters/NRTL/<pair>.dat         (case-local / plant root)
//     2. per-node / case sealed snapshot  constant/propertyData/parameters/NRTL/
//     3. <Database::currentRoot()>/standards/parameters/NRTL/<pair>.dat
//     4. <Database::currentRoot()>/local/parameters/NRTL/<pair>.dat  (private tier)
// Returns empty path if nothing found.  `nodeBase` is the owning node's folder
// (e.g. "SEPARATION") so a sector/unit's PARTICULAR pair resolves before the
// plant root + the standard library -- the per-node walk-up.
fs::path locatePairFile(const std::string& pairName, const std::string& nodeBase,
                        std::string& tierOut)
{
    if (!nodeBase.empty())
    {
        fs::path nodeFile = fs::path(nodeBase)
                            / "constant" / "parameters" / "NRTL" / pairName;
        if (fs::exists(nodeFile)) { tierOut = "perNode"; return nodeFile; }
    }

    fs::path caseFile = fs::current_path()
                        / "constant" / "parameters" / "NRTL" / pairName;
    if (fs::exists(caseFile)) { tierOut = "caseRoot"; return caseFile; }

    // STRICTLY sealed case (constant/propertyManifest): the installation
    // catalogue is FORBIDDEN -- a pair missing from the case's mirrored
    // constant/parameters/NRTL/ resolves idealDefault, and the pair
    // announcement says so aloud (never a silent catalogue read).
    if (records::sealedStrict()) { tierOut = "idealDefault"; return {}; }

    const auto& root = Database::currentRoot();
    if (!root.empty())
    {
        fs::path stdFile = fs::path(root)
                           / "standards" / "parameters" / "NRTL" / pairName;
        if (fs::exists(stdFile)) { tierOut = "standard"; return stdFile; }
        fs::path localFile = fs::path(root)
                           / "local" / "parameters" / "NRTL" / pairName;
        if (fs::exists(localFile)) { tierOut = "local"; return localFile; }
    }
    tierOut = "idealDefault";
    return {};
}

} // anonymous

//  tau_ij = a_ij + b_ij / T and G_ij = exp(-alpha_ij tau_ij) (gamma() below):
//  tau is a pure number, so a is a pure number, b is in kelvin, and alpha is
//  a pure number.
const std::map<std::string, std::string>& NRTL::pairParameterUnits()
{
    static const std::map<std::string, std::string> u{
        { "a_ij", "-" }, { "a_ji", "-" },
        { "b_ij", "K" }, { "b_ji", "K" },
        { "alpha", "-" } };
    return u;
}

NRTL::NRTL(const DictPtr& dict, const std::vector<std::string>& names)
:   n_(names.size())
{
    aMat_.assign(n_*n_, 0.0);
    bMat_.assign(n_*n_, 0.0);
    alphaMat_.assign(n_*n_, 0.0);

    // Track which off-diagonal (i,j) pairs have parameters set so we can
    // fall back to file lookup for the rest.
    std::vector<bool> covered(n_*n_, false);
    for (std::size_t i = 0; i < n_; ++i) covered[i*n_ + i] = true;

    auto applyPair = [&](const DictPtr& p, const std::string& sourceLabel)
    {
        const std::string ni = p->lookupWord("i");
        const std::string nj = p->lookupWord("j");
        const std::size_t i = findIndex(names, ni);
        const std::size_t j = findIndex(names, nj);
        if (i == j)
            throw std::runtime_error("NRTL: pair refers to same component '"
                + ni + "' (" + sourceLabel + ")");
        if (covered[i*n_ + j])
            throw std::runtime_error("NRTL: the pair " + ni + "-" + nj
                + " is declared twice (" + sourceLabel + "); the parameters used would"
                " depend on the order of the declarations.  Keep one.");

        const scalar a_ij  = p->lookupScalarOrDefault("a_ij",  0.0);
        const scalar b_ij  = p->lookupScalarOrDefault("b_ij",  0.0);
        const scalar a_ji  = p->lookupScalarOrDefault("a_ji",  0.0);
        const scalar b_ji  = p->lookupScalarOrDefault("b_ji",  0.0);
        const scalar alpha = p->lookupScalar         ("alpha");

        aMat_    [i*n_ + j] = a_ij;
        aMat_    [j*n_ + i] = a_ji;
        bMat_    [i*n_ + j] = b_ij;
        bMat_    [j*n_ + i] = b_ji;
        alphaMat_[i*n_ + j] = alpha;
        alphaMat_[j*n_ + i] = alpha;

        covered[i*n_ + j] = true;
        covered[j*n_ + i] = true;
        // The molecular calorimetric gate is per-PAIR and conjunctive: H^E is
        // a mixture property, so EVERY pair must carry a measured-H_E refit
        // before the package's excess enthalpy is trusted (spec sec.8b).
        if (p->lookupWordOrDefault("calorimetricFit", "false") != "true")
            calFitAll_ = false;
    };

    auto recordResolution = [&](const std::string& ni, const std::string& nj,
                                const std::string& status, const std::string& source,
                                const std::string& provSource,
                                const DictPtr& provDict = nullptr,
                                const std::string& setName = "")
    {
        PairResolution r{ "NRTL", ni, nj, status, source, provSource };
        r.set = setName;
        fillPairAudit(r, provDict, ni + "-" + nj, status == "standard");
        if (provDict)   // a record's declared span is guarded (C35 item 5)
            spanGuard_.add("NRTL", findIndex(names, ni), findIndex(names, nj),
                           ni + "-" + nj, r);
        recordPair(std::move(r));
    };

    // ---- Ternary terms (case-carried; absent = plain NRTL) ----
    if (dict->found("ternaryTerms"))
    {
        dgMat_.assign(n_*n_*n_, 0.0);
        for (const auto& t : dict->lookupDictList("ternaryTerms"))
        {
            const std::size_t i = findIndex(names, t->lookupWord("i"));
            const std::size_t j = findIndex(names, t->lookupWord("j"));
            const std::size_t k = findIndex(names, t->lookupWord("k"));
            if (i == j || i == k || j == k)
                throw std::runtime_error("NRTL ternaryTerms: i, j, k must be"
                    " three distinct components");
            dgMat_[(i*n_ + j)*n_ + k] = t->lookupScalar("dg");   // J/mol
        }
    }

    // ---- Phase 1: inline `pairs (... )` in the thermoPackage dict ----
    if (dict->found("pairs"))
        for (const auto& p : dict->lookupDictList("pairs"))
        {
            applyPair(p, "inline");
            const auto ps = pairSourceOf(p);   // a record file, else inline (SA-03)
            recordResolution(p->lookupWord("i"), p->lookupWord("j"), ps.first, ps.second, declaredProvSource(p, ps.second),
                             declaredProvenance(p), p->lookupWordOrDefault("resolvedSet", ""));
        }

    // ---- Phase 2: file lookup (case-local then standards) for any pair
    //               not yet covered.
    // HYBRID (Vítor's decision, "see-then-decide"): a pair with no parameters
    // anywhere DEFAULTS TO IDEAL (tau=0 -> no excess-Gibbs contribution) rather
    // than aborting -- so the foundation can be built pair-by-pair (turn on
    // NRTL, see what's missing, fit/add it).  But it is NEVER silent: every
    // ideal-defaulted pair is collected and announced (log + AdvisoryLog), so
    // the student SEES exactly which interactions are unconstrained.
    // Per-node search base (Item 0b): the owning node's folder, injected by
    // the Flowsheet into the unit's `thermo {}` so a sector/unit's PARTICULAR
    // pair resolves before the plant root + the standard library.
    const std::string pairBase = dict->lookupWordOrDefault("binaryPairsBase", "");

    // ACTIVE-SET projection (Codex/Claude design, 2026-07-16; doctrine intact:
    // components stay GLOBAL in streams and package -- only the PAIR MATRIX
    // and its announcement restrict to the declared domain).  When the context
    // declares `activeComponents ( ... )`:
    //   * pairs among ACTIVE components must resolve or the ctor REFUSES --
    //     an ideal assumption between active components is a model FACT and
    //     must live as a record (provenance `source assumedIdeal`), never a
    //     silent default;
    //   * pairs touching an out-of-domain component skip the lookup entirely
    //     and are announced as ONE aggregated outOfContext line;
    //   * gamma() refuses if an out-of-domain component carries real
    //     composition (the declared domain stopped representing the stream).
    activeMask_.assign(n_, true);
    bool hasActiveSet = false;
    if (dict->found("activeComponents"))
    {
        hasActiveSet = true;
        activeMask_.assign(n_, false);
        for (const auto& an : dict->lookupWordList("activeComponents"))
            activeMask_[findIndex(names, an)] = true;   // findIndex refuses unknowns
    }

    std::vector<std::string> idealDefaulted;
    std::size_t outOfContext = 0;
    for (std::size_t i = 0; i < n_; ++i)
        for (std::size_t j = i + 1; j < n_; ++j)
        {
            if (covered[i*n_ + j]) continue;

            if (hasActiveSet && !(activeMask_[i] && activeMask_[j]))
            {
                // outside the declared domain: tau stays 0, alpha harmless,
                // no per-pair lookup, no per-pair noise.
                alphaMat_[i*n_ + j] = alphaMat_[j*n_ + i] = 0.3;
                covered[i*n_ + j] = covered[j*n_ + i] = true;
                ++outOfContext;
                recordResolution(names[i], names[j], "outOfContext",
                                 "out-of-context", "");
                continue;
            }

            const std::string fname = alphaPairFilename(names[i], names[j]);
            std::string tier;
            fs::path file = locatePairFile(fname, pairBase, tier);

            if (file.empty())
            {
                if (hasActiveSet)
                    throw std::runtime_error("NRTL: pair " + names[i] + "-"
                        + names[j] + " is between ACTIVE components of the"
                        " declared domain but has no parameter record.  An"
                        " ideal assumption between active components is a"
                        " model FACT: add a record (a_ij/b_ij = 0, provenance"
                        " `source assumedIdeal;`) under constant/parameters/"
                        "NRTL/ (or the sealed snapshot) and declare it -- no"
                        " silent crutch.");
                // default to ideal: tau=0 (aMat/bMat already 0), alpha harmless
                alphaMat_[i*n_ + j] = alphaMat_[j*n_ + i] = 0.3;
                covered[i*n_ + j] = covered[j*n_ + i] = true;
                idealDefaulted.push_back(names[i] + "-" + names[j]);
                calFitAll_ = false;   // an ideal-defaulted pair is unfitted
                recordResolution(names[i], names[j], "idealDefault",
                                 "ideal-default", "");
                continue;
            }

            auto fileDict = Dictionary::fromFile(file.string());
            //  K3: a record of several named sets answers with its preferred
            //  set; a single-block record is returned untouched (`default`).
            bool setNamed = false;
            std::string setUsed;
            fileDict = pairsets::resolve(fileDict, "", file.string(), &setUsed, &setNamed);

            if (tier == "local")
            {
                const bool isNew = AdvisoryLog::instance().add(
                    "provenance", "warning", "NRTL " + names[i] + "-" + names[j],
                    "loaded from data/local/parameters -- UNVERIFIED");
                if (isNew)
                    std::cout << "  [local] NRTL binary pair " << names[i]
                              << "-" << names[j]
                              << ": UNVERIFIED local (imported/licensed) data\n";
            }

            // Validate model
            if (fileDict->found("model"))
            {
                const std::string declaredModel = fileDict->lookupWord("model");
                if (declaredModel != "NRTL")
                    throw std::runtime_error(
                        "NRTL: " + file.string() + " declares model '"
                        + declaredModel + "' but case requires NRTL");
            }

            // Apply the `parameters` block (or, for backward compat, the
            // file's top-level pair-like entries).
            if (fileDict->found("parameters"))
                applyPair(fileDict->subDict("parameters"),
                          file.string());
            else
                throw std::runtime_error(
                    "NRTL: " + file.string() + " missing 'parameters' block");

            // The file's own provenance.source ("placeholder"/"literature"/
            // "fitted"/...) -- distinguishes a guess from real data.
            std::string provSource;
            if (fileDict->found("provenance"))
                provSource = fileDict->subDict("provenance")
                                 ->lookupWordOrDefault("source", "");
            recordResolution(names[i], names[j], tier, file.string(), provSource,
                             fileDict->found("provenance")
                                 ? fileDict->subDict("provenance") : nullptr,
                             setNamed ? setUsed : std::string());
        }
    // Diagonals stay at 0 (τ_ii = 0, G_ii = 1, α_ii = 0).

    if (outOfContext > 0)
    {
        std::size_t nAct = 0;
        for (std::size_t k = 0; k < n_; ++k) if (activeMask_[k]) ++nAct;
        std::cout << "  [thermo] NRTL active-set domain (" << nAct << "/" << n_
                  << " components active): " << outOfContext
                  << " pair(s) outOfContext (no lookup, tau = 0; out-of-domain"
                     " composition is advisory-checked at evaluation, hard-"
                     "checked at convergence by the route gate)\n";
    }

    // THE SUBSTITUTION IS AUTHORISED BEFORE IT HAPPENS, OR IT IS REFUSED.
    // Refuse / record / announce all live in ONE home -- NRTL, UNIQUAC and
    // Wilson reach this default by the same route and answer for it the same
    // way.  See thermo/ApproximationAuthorisation.H.
    resolveIdealPairSubstitution("NRTL", idealDefaulted);
}

sVector NRTL::gamma(scalar T, const sVector& x) const
{
    if (x.size() != n_)
        throw std::runtime_error("NRTL::gamma: x.size() != n_components");

    // Active-set guard: the mask hides PAIRS, never material.  If an
    // out-of-domain component carries composition, the tau = 0 physics being
    // applied to it is UNCONSTRAINED -- but a hard refusal here would kill
    // honest solver TRANSIENTS (the auto-init tear seed is the flow-averaged
    // aggregate of ALL plant feeds, announced as such, and washes out at
    // convergence).  So: LOUD advisory during evaluation; the HARD assertion
    // lives at the converged state (the lithium route gate checks the
    // converged streams carry no out-of-domain material).
    if (!activeMask_.empty())
        for (std::size_t k = 0; k < n_; ++k)
            if (!activeMask_[k] && x[k] > 1.0e-10)
            {
                const bool isNew = AdvisoryLog::instance().add(
                    "thermo", "warning", "NRTL activeComponents",
                    "out-of-domain component index " + std::to_string(k)
                    + " carries x = " + std::to_string(x[k])
                    + " during evaluation -- tau = 0 (unconstrained) physics"
                    " applied; if this persists at CONVERGENCE the declared"
                    " domain no longer represents the stream (extend"
                    " activeComponents and curate its pairs).");
                if (isNew)
                    std::cout << "  [thermo] NRTL active-set: out-of-domain"
                                 " composition during evaluation (x = "
                              << x[k] << " at index " << k
                              << ") -- transient tolerated, convergence must"
                                 " clear it\n";
            }

    // A pair used outside the temperature span its record declares is
    // ANNOUNCED (thermo/PairAudit.H, PairSpanGuard); no number changes.
    spanGuard_.check(T, x);

    if (!dgMat_.empty()) return gammaTernary(T, x);

    // τ and G at this T
    std::vector<scalar> tau(n_*n_, 0.0);
    std::vector<scalar> G  (n_*n_, 1.0);
    for (std::size_t i = 0; i < n_; ++i)
        for (std::size_t j = 0; j < n_; ++j)
        {
            if (i == j) { tau[i*n_+j] = 0.0; G[i*n_+j] = 1.0; continue; }
            scalar t = a(i,j) + b(i,j) / T;
            tau[i*n_+j] = t;
            G  [i*n_+j] = std::exp(-alpha(i,j) * t);
        }

    // Pre-compute  S_j = Σ_k G_kj x_k    (denominators that appear often)
    sVector S(n_, 0.0);
    for (std::size_t j = 0; j < n_; ++j)
    {
        scalar s = 0.0;
        for (std::size_t k = 0; k < n_; ++k) s += G[k*n_ + j] * x[k];
        S[j] = s;
    }

    // Pre-compute  T_j = Σ_k τ_kj G_kj x_k
    sVector Tsum(n_, 0.0);
    for (std::size_t j = 0; j < n_; ++j)
    {
        scalar s = 0.0;
        for (std::size_t k = 0; k < n_; ++k)
            s += tau[k*n_ + j] * G[k*n_ + j] * x[k];
        Tsum[j] = s;
    }

    sVector lnGamma(n_, 0.0);
    for (std::size_t i = 0; i < n_; ++i)
    {
        // First term: Σ_j τ_ji G_ji x_j / S_i
        scalar termA = (S[i] > 0.0) ? Tsum[i] / S[i] : 0.0;

        // Second term: Σ_j  x_j G_ij / S_j  ·{ τ_ij - T_j / S_j }
        scalar termB = 0.0;
        for (std::size_t j = 0; j < n_; ++j)
        {
            if (S[j] <= 0.0) continue;
            termB += (x[j] * G[i*n_ + j] / S[j])
                   * (tau[i*n_ + j] - Tsum[j] / S[j]);
        }

        lnGamma[i] = termA + termB;
    }

    sVector gam(n_);
    for (std::size_t i = 0; i < n_; ++i) gam[i] = std::exp(lnGamma[i]);
    return gam;
}

//  ---- Analytic derivatives of ln gamma (C545) ------------------------------
//  With  S_j = sum_k G_kj x_k,  T_j = sum_k tau_kj G_kj x_k,  c_j = T_j / S_j:
//      ln gamma_i = c_i + sum_j x_j G_ij (tau_ij - c_j) / S_j
//  dc_j/dx_m = G_mj (tau_mj - c_j) / S_j, so, every x_m independent (ln gamma is
//  degree 0 in x, hence the mole-number form M_im = N d ln gamma_i/d n_m equals D_im;
//  the row mean sum_m x_m D_im, zero by Euler, is subtracted to make M exact),
//      D_im = G_im (tau_im - c_m)/S_m + G_mi (tau_mi - c_i)/S_i
//             - sum_j x_j G_ij G_mj / S_j^2 [ (tau_ij - c_j) + (tau_mj - c_j) ].
//  Temperature (tau' = -b/T^2, G' = -alpha tau' G, primes are d/dT):
//      S_j' = sum_k G'_kj x_k,  T_j' = sum_k (tau' G + tau G')_kj x_k,
//      c_j' = (T_j' - c_j S_j') / S_j
//      d ln gamma_i/dT = c_i' + sum_j x_j { (G'_ij/S_j - G_ij S_j'/S_j^2)
//                                           (tau_ij - c_j)
//                                         + G_ij (tau'_ij - c_j')/S_j }.
void NRTL::lnGammaDerivatives(scalar T, const sVector& x,
                              sVector& dlng_dn, sVector& dlng_dT) const
{
    if (x.size() != n_)
        throw std::runtime_error("NRTL::lnGammaDerivatives: x.size() != n_components");
    //  The ternary term (extended NRTL) makes tau composition dependent; the analytic
    //  form below is the binary-pair NRTL only, so the ternary set takes the announced
    //  finite-difference derivatives of the base class.
    if (!dgMat_.empty())
    {
        ActivityModel::lnGammaDerivatives(T, x, dlng_dn, dlng_dT);
        return;
    }
    spanGuard_.check(T, x);
    const std::size_t n = n_;
    std::vector<scalar> tau(n*n, 0.0), G(n*n, 1.0), dtau(n*n, 0.0), dG(n*n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = 0; j < n; ++j)
        {
            if (i == j) continue;
            const scalar t = a(i,j) + b(i,j) / T;
            tau [i*n+j] = t;
            G   [i*n+j] = std::exp(-alpha(i,j) * t);
            dtau[i*n+j] = -b(i,j) / (T * T);
            dG  [i*n+j] = -alpha(i,j) * dtau[i*n+j] * G[i*n+j];
        }
    sVector S(n, 0.0), Tj(n, 0.0), c(n, 0.0), dS(n, 0.0), dT(n, 0.0), dc(n, 0.0);
    for (std::size_t j = 0; j < n; ++j)
    {
        for (std::size_t k = 0; k < n; ++k)
        {
            const std::size_t kj = k*n + j;
            S [j] += G[kj] * x[k];
            Tj[j] += tau[kj] * G[kj] * x[k];
            dS[j] += dG[kj] * x[k];
            dT[j] += (dtau[kj] * G[kj] + tau[kj] * dG[kj]) * x[k];
        }
        if (S[j] > 0.0)
        {
            c [j] = Tj[j] / S[j];
            dc[j] = (dT[j] - c[j] * dS[j]) / S[j];
        }
    }
    dlng_dn.assign(n*n, 0.0);
    dlng_dT.assign(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        for (std::size_t m = 0; m < n; ++m)
        {
            scalar d = 0.0;
            if (S[m] > 0.0) d += G[i*n+m] * (tau[i*n+m] - c[m]) / S[m];
            if (S[i] > 0.0) d += G[m*n+i] * (tau[m*n+i] - c[i]) / S[i];
            for (std::size_t j = 0; j < n; ++j)
            {
                if (S[j] <= 0.0) continue;
                d -= x[j] * G[i*n+j] * G[m*n+j] / (S[j] * S[j])
                   * ((tau[i*n+j] - c[j]) + (tau[m*n+j] - c[j]));
            }
            dlng_dn[i*n+m] = d;
        }
        {
            scalar mean = 0.0;
            for (std::size_t m = 0; m < n; ++m) mean += x[m] * dlng_dn[i*n+m];
            for (std::size_t m = 0; m < n; ++m) dlng_dn[i*n+m] -= mean;
        }
        scalar d = dc[i];
        for (std::size_t j = 0; j < n; ++j)
        {
            if (S[j] <= 0.0) continue;
            const std::size_t ij = i*n + j;
            d += x[j] * ( (dG[ij] / S[j] - G[ij] * dS[j] / (S[j] * S[j]))
                          * (tau[ij] - c[j])
                        + G[ij] * (dtau[ij] - dc[j]) / S[j] );
        }
        dlng_dT[i] = d;
    }
}

//  EXTENDED NRTL (ternary term).  With mole numbers n_m, N = sum n_m,
//      tau'_ji = tau_ji + (1/RT) sum_m n_m dg_jim / N,   G_ji = exp(-alpha tau'_ji)
//      n G^E/RT = sum_i n_i A_i,   A_i = S_i / D_i,
//      S_i = sum_j tau'_ji G_ji n_j,   D_i = sum_k G_ki n_k      (N = 1: x = n)
//  and ln gamma_l = d(n G^E/RT)/dn_l at N = 1:
//      ln gamma_l = A_l + sum_i n_i (S_i' D_i - S_i D_i') / D_i^2,
//      dtau'_ji/dn_l = (dg_jil - sum_m x_m dg_jim) / RT      (N = 1)
//      S_i' = tau'_li G_li + sum_j n_j G_ji (1 - alpha_ji tau'_ji) dtau'_ji/dn_l
//      D_i' = G_li - sum_k n_k alpha_ki G_ki dtau'_ki/dn_l.
//  (dg_jii = 0 and diagonal terms vanish: tau'_ii = 0 with G_ii = 1.)
sVector NRTL::gammaTernary(scalar T, const sVector& x) const
{
    const scalar RT = constant::R * T;
    const std::size_t n = n_;
    std::vector<scalar> tau(n*n, 0.0), G(n*n, 1.0), dt(n*n*n, 0.0);
    for (std::size_t j = 0; j < n; ++j)
        for (std::size_t i = 0; i < n; ++i)
        {
            if (i == j) continue;
            scalar mean = 0.0;
            for (std::size_t m = 0; m < n; ++m) mean += x[m] * dgMat_[(j*n + i)*n + m];
            tau[j*n + i] = a(j,i) + b(j,i)/T + mean/RT;
            G  [j*n + i] = std::exp(-alpha(j,i) * tau[j*n + i]);
            for (std::size_t l = 0; l < n; ++l)
                dt[(j*n + i)*n + l] = (dgMat_[(j*n + i)*n + l] - mean) / RT;
        }
    sVector S(n, 0.0), D(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = 0; j < n; ++j)
        {
            S[i] += tau[j*n + i] * G[j*n + i] * x[j];
            D[i] += G[j*n + i] * x[j];
        }
    sVector lg(n, 0.0);
    for (std::size_t l = 0; l < n; ++l)
    {
        scalar v = S[l] / D[l];
        for (std::size_t i = 0; i < n; ++i)
        {
            scalar dS = tau[l*n + i] * G[l*n + i];
            scalar dD = G[l*n + i];
            for (std::size_t j = 0; j < n; ++j)
            {
                const scalar d = dt[(j*n + i)*n + l];
                dS += x[j] * G[j*n + i] * (1.0 - alpha(j,i) * tau[j*n + i]) * d;
                dD -= x[j] * alpha(j,i) * G[j*n + i] * d;
            }
            v += x[i] * (dS * D[i] - S[i] * dD) / (D[i] * D[i]);
        }
        lg[l] = v;
    }
    sVector gam(n);
    for (std::size_t i = 0; i < n; ++i) gam[i] = std::exp(lg[i]);
    return gam;
}

scalar NRTL::nGE_RT(scalar T, const sVector& nm) const
{
    const scalar RT = constant::R * T;
    scalar N = 0.0;
    for (scalar v : nm) N += v;
    scalar g = 0.0;
    for (std::size_t i = 0; i < n_; ++i)
    {
        scalar S = 0.0, D = 0.0;
        for (std::size_t j = 0; j < n_; ++j)
        {
            scalar t = 0.0, Gji = 1.0;
            if (j != i)
            {
                scalar mean = 0.0;
                if (!dgMat_.empty())
                    for (std::size_t m = 0; m < n_; ++m)
                        mean += nm[m] / N * dgMat_[(j*n_ + i)*n_ + m];
                t = a(j,i) + b(j,i)/T + mean/RT;
                Gji = std::exp(-alpha(j,i) * t);
            }
            S += t * Gji * nm[j];
            D += Gji * nm[j];
        }
        g += nm[i] * S / D;
    }
    return g;
}

// ---------------------------------------------------------------------------
//  Interval enclosure of ln gamma over a box (C550 S2b1; Theory Guide
//  sec:stability-certificate).  With
//      N_i = sum_j tau_ji G_ji x_j,   D_i = sum_k G_ki x_k,   q_i = N_i/D_i,
//      t_j = x_j / D_j,
//  the formula of gamma() above reads
//      ln gamma_i = q_i + sum_j t_j G_ij (tau_ij - q_j),   g^E/RT = sum_i x_i q_i.
//  Two facts keep the enclosure from blowing up with the box:
//    * q_i is a weighted mean of the tau_ji (weights G_ji x_j >= 0), so it is
//      intersected with [min_j tau_ji, max_j tau_ji] (j = i included, tau_ii = 0);
//    * t_i = x_i / (x_i + S_i), S_i = sum_{k != i} G_ki x_k, rises with x_i and
//      falls with S_i, so its range over the box is taken at the corners and
//      stays inside [0, 1] (G_ii = 1).
//  tau and G are enclosed from the stored a, b, alpha and T (exp widened as
//  core/Interval.H states).
// ---------------------------------------------------------------------------
std::string NRTL::notCertifiableReason() const
{
    if (!dgMat_.empty())
        return "activity model 'NRTL' with ternaryTerms has no interval"
               " enclosure of ln gamma";
    return "";
}

void NRTL::lnGammaInterval(scalar T, const std::vector<Interval>& x,
                           std::vector<Interval>& lnGamma,
                           std::vector<Interval>& excessPart) const
{
    if (!dgMat_.empty())
        throw std::runtime_error("NRTL::lnGammaInterval: " + notCertifiableReason());
    if (x.size() != n_)
        throw std::runtime_error("NRTL::lnGammaInterval: x.size() != n_components");
    const std::size_t n = n_;
    const double inf = std::numeric_limits<double>::infinity();

    std::vector<Interval> tau(n*n, Interval(0.0)), G(n*n, Interval(1.0));
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = 0; j < n; ++j)
        {
            if (i == j) continue;
            tau[i*n + j] = Interval(a(i,j)) + Interval(b(i,j)) / Interval(T);
            G  [i*n + j] = iexp(-(Interval(alpha(i,j)) * tau[i*n + j]));
        }

    std::vector<Interval> q(n), t(n);
    for (std::size_t i = 0; i < n; ++i)
    {
        double tLo = inf, tHi = -inf;
        Interval N(0.0), D(0.0), S(0.0);
        for (std::size_t j = 0; j < n; ++j)
        {
            tLo = std::min(tLo, tau[j*n + i].lo);
            tHi = std::max(tHi, tau[j*n + i].hi);
            const Interval gx = G[j*n + i] * x[j];
            N = N + tau[j*n + i] * gx;
            D = D + gx;
            if (j != i) S = S + gx;
        }
        q[i] = Interval(tLo, tHi);
        if (D.lo > 0.0) q[i] = intersect(N / D, q[i]);
        double lo = 0.0, hi = 1.0;
        if (x[i].lo > 0.0)
            lo = std::max(0.0, (Interval(x[i].lo) / (Interval(x[i].lo) + Interval(S.hi))).lo);
        if (S.lo > 0.0)
            hi = std::min(1.0, (Interval(x[i].hi) / (Interval(x[i].hi) + Interval(S.lo))).hi);
        t[i] = Interval(lo, hi);
    }

    lnGamma.assign(n, Interval(0.0));
    for (std::size_t i = 0; i < n; ++i)
    {
        Interval s = q[i];
        for (std::size_t j = 0; j < n; ++j)
            s = s + t[j] * G[i*n + j] * (tau[i*n + j] - q[j]);
        lnGamma[i] = s;
    }
    excessPart = q;
}

} // namespace Choupo
