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

#include "UNIQUAC.H"
#include "core/Advisory.H"
#include "thermo/ApproximationAuthorisation.H"
#include "thermo/Database.H"
#include "thermo/RecordResolver.H"
#include "core/ThermoResolution.H"
#include "thermo/PairAudit.H"
#include "thermo/PairSets.H"

#include <cmath>
#include <filesystem>
#include <iostream>
#include <map>
#include <memory>
#include <stdexcept>

namespace Choupo {

namespace fs = std::filesystem;

namespace {

std::size_t findIndex(const std::vector<std::string>& names,
                      const std::string& name)
{
    for (std::size_t i = 0; i < names.size(); ++i)
        if (names[i] == name) return i;
    throw std::runtime_error("UNIQUAC: component '" + name
        + "' not found in thermoPackage component list");
}

std::string alphaPairFilename(const std::string& a, const std::string& b)
{
    return (a < b ? a + "-" + b : b + "-" + a) + ".dat";
}

// Locate a UNIQUAC pair file, same precedence as NRTL: per-node, case-root,
// standard library.  Empty path => nothing found.
fs::path locatePairFile(const std::string& pairName, const std::string& nodeBase)
{
    if (!nodeBase.empty())
    {
        fs::path f = fs::path(nodeBase) / "constant" / "parameters" / "UNIQUAC" / pairName;
        if (fs::exists(f)) return f;
    }
    fs::path caseFile = fs::current_path() / "constant" / "parameters" / "UNIQUAC" / pairName;
    if (fs::exists(caseFile)) return caseFile;

    // STRICTLY sealed case: the installation catalogue is FORBIDDEN -- a pair
    // missing from the mirrored constant/parameters/UNIQUAC/ stays missing.
    if (records::sealedStrict()) return {};

    const auto& root = Database::currentRoot();
    if (!root.empty())
    {
        fs::path stdFile = fs::path(root) / "standards" / "parameters" / "UNIQUAC" / pairName;
        if (fs::exists(stdFile)) return stdFile;
        fs::path localFile = fs::path(root) / "local" / "parameters" / "UNIQUAC" / pairName;
        if (fs::exists(localFile)) return localFile;
    }
    return {};
}

} // anonymous

//  tau_ij = exp(-(a_ij + b_ij T + c_ij T^2) / T) (gamma() below): the
//  exponent is a pure number, so A_ij(T) is in kelvin -- a in K, b a pure
//  number, c in 1/K.
const std::map<std::string, std::string>& UNIQUAC::pairParameterUnits()
{
    static const std::map<std::string, std::string> u{
        { "a_ij", "K" },   { "a_ji", "K" },
        { "b_ij", "-" },   { "b_ji", "-" },
        { "c_ij", "1/K" }, { "c_ji", "1/K" } };
    return u;
}

UNIQUAC::UNIQUAC(const DictPtr& dict, const std::vector<std::string>& names)
:   n_(names.size())
{
    r_.assign(n_, 0.0);
    q_.assign(n_, 0.0);
    aMat_.assign(n_*n_, 0.0);
    bMat_.assign(n_*n_, 0.0);
    cMat_.assign(n_*n_, 0.0);

    // ---- Pure-component r, q (structural; glass-box, the student cites them) ----
    if (!dict->found("rq"))
        throw std::runtime_error("UNIQUAC: missing `rq { <comp> { r; q; } ... }` "
            "block -- every component needs its van der Waals volume r and "
            "surface area q");
    auto rq = dict->subDict("rq");
    std::vector<bool> haveRQ(n_, false);
    for (const auto& cname : rq->keys())
    {
        const std::size_t i = findIndex(names, cname);
        auto cd = rq->subDict(cname);
        r_[i] = cd->lookupScalar("r");
        q_[i] = cd->lookupScalar("q");
        if (r_[i] <= 0.0 || q_[i] <= 0.0)
            throw std::runtime_error("UNIQUAC: component '" + cname
                + "' has non-positive r or q");
        haveRQ[i] = true;
    }
    for (std::size_t i = 0; i < n_; ++i)
        if (!haveRQ[i])
            throw std::runtime_error("UNIQUAC: component '" + names[i]
                + "' has no r/q in the `rq {}` block");

    // ---- Binary interaction parameters a_ij [K] (tau_ij = exp(-a_ij/T)) ----
    std::vector<bool> covered(n_*n_, false);
    for (std::size_t i = 0; i < n_; ++i) covered[i*n_ + i] = true;

    auto applyPair = [&](const DictPtr& p, const std::string& src)
    {
        const std::string ni = p->lookupWord("i");
        const std::string nj = p->lookupWord("j");
        const std::size_t i = findIndex(names, ni);
        const std::size_t j = findIndex(names, nj);
        if (i == j)
            throw std::runtime_error("UNIQUAC: pair refers to same component '"
                + ni + "' (" + src + ")");
        aMat_[i*n_ + j] = p->lookupScalarOrDefault("a_ij", 0.0);
        aMat_[j*n_ + i] = p->lookupScalarOrDefault("a_ji", 0.0);
        bMat_[i*n_ + j] = p->lookupScalarOrDefault("b_ij", 0.0);
        bMat_[j*n_ + i] = p->lookupScalarOrDefault("b_ji", 0.0);
        cMat_[i*n_ + j] = p->lookupScalarOrDefault("c_ij", 0.0);
        cMat_[j*n_ + i] = p->lookupScalarOrDefault("c_ji", 0.0);
        covered[i*n_ + j] = covered[j*n_ + i] = true;
    };

    // Phase 1: inline pairs in the thermoPackage dict.
    if (dict->found("pairs"))
        for (const auto& p : dict->lookupDictList("pairs"))
        {
            applyPair(p, "inline");
            PairResolution r{ "UNIQUAC", p->lookupWord("i"), p->lookupWord("j"), pairSourceOf(p).first,
                              pairSourceOf(p).second, pairSourceOf(p).first == "inline" ? "" : pairSourceOf(p).second };
            r.set = p->lookupWordOrDefault("resolvedSet", "");
            recordPair(std::move(r));
        }

    // Phase 2: file lookup for any pair not yet covered.
    const std::string pairBase = dict->lookupWordOrDefault("binaryPairsBase", "");
    std::vector<std::string> idealDefaulted;
    for (std::size_t i = 0; i < n_; ++i)
        for (std::size_t j = i + 1; j < n_; ++j)
        {
            if (covered[i*n_ + j]) continue;

            const std::string fname = alphaPairFilename(names[i], names[j]);
            fs::path file = locatePairFile(fname, pairBase);
            if (file.empty())
            {
                idealDefaulted.push_back(names[i] + "-" + names[j]);
                covered[i*n_ + j] = covered[j*n_ + i] = true;
                recordPair(PairResolution{
                    "UNIQUAC", names[i], names[j],
                    "idealDefault", "ideal-default", "" });
                continue;   // a_ij = a_ji = 0 -> tau = 1 (ideal contribution)
            }

            auto fd = Dictionary::fromFile(file.string());
            //  K3: the record's preferred set (a single block reads untouched).
            bool setNamed = false;
            std::string setUsed;
            fd = pairsets::resolve(fd, "", file.string(), &setUsed, &setNamed);
            const bool isProposed =
                file.string().find("/local/parameters/") != std::string::npos;
            if (isProposed)
            {
                const bool isNew = AdvisoryLog::instance().add(
                    "provenance", "warning", "UNIQUAC " + names[i] + "-" + names[j],
                    "loaded from data/local/parameters -- UNVERIFIED");
                if (isNew)
                    std::cout << "  [local] UNIQUAC binary pair " << names[i]
                              << "-" << names[j]
                              << ": UNVERIFIED local (imported/licensed) data\n";
            }
            if (fd->found("model"))
            {
                const std::string m = fd->lookupWord("model");
                if (m != "UNIQUAC")
                    throw std::runtime_error("UNIQUAC: " + file.string()
                        + " declares model '" + m + "' but case requires UNIQUAC");
            }
            if (!fd->found("parameters"))
                throw std::runtime_error("UNIQUAC: " + file.string()
                    + " missing 'parameters' block");
            applyPair(fd->subDict("parameters"), file.string());
            {
                // Audit path (forum #77-4): UNIQUAC joins the SAME contract as
                // NRTL and Wilson -- one parser, typed origin, validity, override.
                std::string provSource;
                DictPtr provDict;
                if (fd->found("provenance"))
                {
                    provDict   = fd->subDict("provenance");
                    provSource = provDict->lookupWordOrDefault("source", "");
                }
                const std::string tier = isProposed ? "local" :
                    (file.string().find("/standards/") != std::string::npos)
                    ? "standard" : "caseLocal";
                PairResolution r{ "UNIQUAC", names[i], names[j],
                                  tier, file.string(), provSource };
                if (setNamed) r.set = setUsed;
                fillPairAudit(r, provDict, names[i] + "-" + names[j],
                              tier == "standard");
                if (provDict)   // a record's declared span is guarded (C35 item 5)
                    spanGuard_.add("UNIQUAC", i, j, names[i] + "-" + names[j], r);
                recordPair(std::move(r));
            }
        }

    // THE SUBSTITUTION IS AUTHORISED BEFORE IT HAPPENS, OR IT IS REFUSED.
    // Refuse / record / announce all live in ONE home -- NRTL, UNIQUAC and
    // Wilson reach this default by the same route and answer for it the same
    // way.  See thermo/ApproximationAuthorisation.H.
    resolveIdealPairSubstitution("UNIQUAC", idealDefaulted);
}

sVector UNIQUAC::gamma(scalar T, const sVector& x) const
{
    if (x.size() != n_)
        throw std::runtime_error("UNIQUAC::gamma: x.size() != n_components");

    // A pair used outside the temperature span its record declares is
    // ANNOUNCED (thermo/PairAudit.H, PairSpanGuard); no number changes.
    spanGuard_.check(T, x);

    // tau_ij at this T.  A_ij(T) = a_ij + b_ij*T + c_ij*T^2 (Winkelman Eq. 10);
    // tau_ij = exp(-A_ij/T) (Eq. 7).  c = 0 recovers the linear a + b*T form.
    std::vector<scalar> tau(n_*n_, 1.0);
    for (std::size_t i = 0; i < n_; ++i)
        for (std::size_t j = 0; j < n_; ++j)
            tau[i*n_ + j] = std::exp(-(a(i,j) + b(i,j) * T + c(i,j) * T * T) / T);   // tau_ii = exp(0) = 1

    // Segment (phi) and area (theta) fractions.  The segment fraction enters
    // the combinatorial below only through phi_i/x_i and theta_i/phi_i, so
    // only theta is stored (the residual term needs it).
    scalar sumRx = 0.0, sumQx = 0.0;
    for (std::size_t i = 0; i < n_; ++i) { sumRx += r_[i] * x[i]; sumQx += q_[i] * x[i]; }

    sVector theta(n_, 0.0);
    for (std::size_t i = 0; i < n_; ++i)
        theta[i] = (sumQx > 0.0) ? q_[i] * x[i] / sumQx : 0.0;

    // l_i = (z/2)(r_i - q_i) - (r_i - 1)
    sVector l(n_, 0.0);
    for (std::size_t i = 0; i < n_; ++i)
        l[i] = (z_coord_ / 2.0) * (r_[i] - q_[i]) - (r_[i] - 1.0);
    scalar sum_xl = 0.0;
    for (std::size_t i = 0; i < n_; ++i) sum_xl += x[i] * l[i];

    // Residual denominators  D_j = Sum_k theta_k tau_kj
    sVector D(n_, 0.0);
    for (std::size_t j = 0; j < n_; ++j)
    {
        scalar s = 0.0;
        for (std::size_t k = 0; k < n_; ++k) s += theta[k] * tau[k*n_ + j];
        D[j] = s;
    }

    sVector gam(n_, 1.0);
    for (std::size_t i = 0; i < n_; ++i)
    {
        //  THE COMBINATORIAL IS WRITTEN IN THE RATIOS, so an ABSENT component
        //  gets its INFINITE-DILUTION gamma (DEV.md 4c C131, family a).
        //  phi_i/x_i = r_i / Sum_j r_j x_j and theta_i/phi_i =
        //  (q_i/Sum q x)/(r_i/Sum r x) are finite at x_i = 0, and that limit is
        //  the gamma_i^inf a K-value, a stability trial or a dilute end needs.
        //  This branch used to return gamma = 1 for x_i <= 0, so ethanol in
        //  water read 1 at x = 0 and 7.71 at x = 1e-9 (bubbleT02's pair, 350
        //  K); UNIFAC.cpp, which shares this combinatorial, always used the
        //  ratio form.  Wherever x_i > 0 the two forms are the same quantity
        //  (they differ by floating-point rounding only).
        if (!(sumRx > 0.0) || !(sumQx > 0.0) || !(r_[i] > 0.0) || !(q_[i] > 0.0))
        { gam[i] = 1.0; continue; }
        const scalar phiOverX     = r_[i] / sumRx;
        const scalar thetaOverPhi = (q_[i] / sumQx) / (r_[i] / sumRx);

        // Combinatorial part.
        scalar lnGammaC =
              std::log(phiOverX)
            + (z_coord_ / 2.0) * q_[i] * std::log(thetaOverPhi)
            + l[i]
            - phiOverX * sum_xl;

        // Residual part.
        scalar sumThetaTau = 0.0;
        for (std::size_t j = 0; j < n_; ++j) sumThetaTau += theta[j] * tau[j*n_ + i];
        scalar sumFrac = 0.0;
        for (std::size_t j = 0; j < n_; ++j)
            if (D[j] > 0.0) sumFrac += theta[j] * tau[i*n_ + j] / D[j];

        scalar lnGammaR = q_[i] * (1.0 - std::log(sumThetaTau) - sumFrac);

        gam[i] = std::exp(lnGammaC + lnGammaR);
    }
    return gam;
}

//  ANALYTIC DERIVATIVES (the analytic MESH Jacobian of a column on UNIQUAC).
//  With mole numbers n (x = n/N), S_r = sum r n, S_q = sum q n, S_l = sum l n,
//  Q_j = q_j n_j and A_i = sum_j Q_j tau_ji, the formula of gamma() reads
//      ln gamma_i^C = ln r_i + ln N - ln S_r + (z/2) q_i [ln(q_i/r_i) + ln S_r - ln S_q]
//                     + l_i - r_i S_l / S_r
//      ln gamma_i^R = q_i [1 - ln A_i + ln S_q - sum_j Q_j tau_ij / A_j]
//  and is differentiated term by term at N = 1.  tau_ij = exp(-(a + b T + c T^2)/T),
//  so d tau_ij / dT = tau_ij (a_ij / T^2 - c_ij); the combinatorial has no T.
void UNIQUAC::lnGammaDerivatives(scalar T, const sVector& x,
                                 sVector& dlng_dn, sVector& dlng_dT) const
{
    if (x.size() != n_)
        throw std::runtime_error("UNIQUAC::lnGammaDerivatives: x.size() != n_components");
    spanGuard_.check(T, x);
    const std::size_t n = n_;
    std::vector<scalar> tau(n*n, 1.0), dtau(n*n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = 0; j < n; ++j)
        {
            tau [i*n + j] = std::exp(-(a(i,j) + b(i,j) * T + c(i,j) * T * T) / T);
            dtau[i*n + j] = tau[i*n + j] * (a(i,j) / (T * T) - c(i,j));
        }
    scalar Sr = 0.0, Sq = 0.0, Sl = 0.0;
    sVector l(n, 0.0), Q(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        l[i] = (z_coord_ / 2.0) * (r_[i] - q_[i]) - (r_[i] - 1.0);
        Q[i] = q_[i] * x[i];
        Sr += r_[i] * x[i];  Sq += Q[i];  Sl += l[i] * x[i];
    }
    dlng_dn.assign(n * n, 0.0);
    dlng_dT.assign(n, 0.0);
    if (!(Sr > 0.0) || !(Sq > 0.0)) return;
    sVector A(n, 0.0), dA(n, 0.0);                 // A_i = sum_j Q_j tau_ji and its dT
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = 0; j < n; ++j)
        { A[i] += Q[j] * tau[j*n + i];  dA[i] += Q[j] * dtau[j*n + i]; }
    for (std::size_t i = 0; i < n; ++i)
    {
        if (!(r_[i] > 0.0) || !(q_[i] > 0.0)) continue;      // gamma() returns 1 there
        for (std::size_t k = 0; k < n; ++k)
        {
            const scalar comb = 1.0 - r_[k] / Sr
                + (z_coord_ / 2.0) * q_[i] * (r_[k] / Sr - q_[k] / Sq)
                - r_[i] * l[k] / Sr + r_[i] * Sl * r_[k] / (Sr * Sr);
            scalar cross = 0.0;
            for (std::size_t j = 0; j < n; ++j)
                if (A[j] > 0.0) cross += Q[j] * tau[i*n + j] * tau[k*n + j] / (A[j] * A[j]);
            const scalar res = q_[i] * q_[k]
                * (1.0 / Sq - tau[k*n + i] / A[i] - tau[i*n + k] / A[k] + cross);
            dlng_dn[i*n + k] = comb + res;
        }
        scalar s = 0.0;
        for (std::size_t j = 0; j < n; ++j)
            if (A[j] > 0.0)
                s += Q[j] * (dtau[i*n + j] * A[j] - tau[i*n + j] * dA[j]) / (A[j] * A[j]);
        dlng_dT[i] = q_[i] * (-dA[i] / A[i] - s);
    }
}

void injectUniquacRQ(const DictPtr& activityDict,
                     const std::vector<std::string>& names,
                     const std::vector<Component>& comps)
{
    if (!activityDict) return;
    if (activityDict->lookupWordOrDefault("model", "") != "UNIQUAC") return;

    const bool hadRQ = activityDict->found("rq");
    DictPtr rq = hadRQ ? activityDict->subDict("rq")
                       : std::make_shared<Dictionary>("rq");
    for (std::size_t i = 0; i < names.size() && i < comps.size(); ++i)
    {
        if (rq->found(names[i])) continue;            // inline declaration wins
        if (!comps[i].hasUniquac()) continue;         // component .dat has none
        auto cd = std::make_shared<Dictionary>();
        cd->insert("r", comps[i].rUniquac());
        cd->insert("q", comps[i].qUniquac());
        rq->insert(names[i], cd);
    }
    if (!hadRQ) activityDict->insert("rq", rq);
}

} // namespace Choupo
