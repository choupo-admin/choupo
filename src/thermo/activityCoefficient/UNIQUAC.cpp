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
#include "thermo/PredictedPairs.H"
#include "thermo/PredictedTier.H"

#include <algorithm>
#include <cmath>
#include <filesystem>
#include <iostream>
#include <limits>
#include <map>
#include <memory>
#include <sstream>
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
        if (covered[i*n_ + j])
            throw std::runtime_error("UNIQUAC: the pair " + ni + "-" + nj
                + " is declared twice (" + src + "); the parameters used would"
                " depend on the order of the declarations.  Keep one.");
        aMat_[i*n_ + j] = p->lookupScalarOrDefault("a_ij", 0.0);
        aMat_[j*n_ + i] = p->lookupScalarOrDefault("a_ji", 0.0);
        bMat_[i*n_ + j] = p->lookupScalarOrDefault("b_ij", 0.0);
        bMat_[j*n_ + i] = p->lookupScalarOrDefault("b_ji", 0.0);
        cMat_[i*n_ + j] = p->lookupScalarOrDefault("c_ij", 0.0);
        cMat_[j*n_ + i] = p->lookupScalarOrDefault("c_ji", 0.0);
        covered[i*n_ + j] = covered[j*n_ + i] = true;
        // The molecular calorimetric gate, as NRTL's (spec sec.8b): per PAIR
        // and conjunctive -- h^E enters the liquid enthalpy only when EVERY
        // pair of the mixture was fitted to measured heats of mixing.
        if (p->lookupWordOrDefault("calorimetricFit", "false") != "true")
            calFitAll_ = false;
    };

    // Phase 1: inline pairs in the thermoPackage dict.
    if (dict->found("pairs"))
        for (const auto& p : dict->lookupDictList("pairs"))
        {
            applyPair(p, "inline");
            PairResolution r{ "UNIQUAC", p->lookupWord("i"), p->lookupWord("j"), pairSourceOf(p).first,
                              pairSourceOf(p).second, pairSourceOf(p).first == "inline" ? "" : declaredProvSource(p, pairSourceOf(p).second) };
            r.set = p->lookupWordOrDefault("resolvedSet", "");
            if (const DictPtr prov = declaredProvenance(p))
            {
                fillPairAudit(r, prov, r.i + "-" + r.j, r.status == "standard");
                spanGuard_.add("UNIQUAC", findIndex(names, r.i), findIndex(names, r.j),
                               r.i + "-" + r.j, r);
            }
            recordPair(std::move(r));
        }

    // Phase 2: file lookup for any pair not yet covered.
    const std::string pairBase = dict->lookupWordOrDefault("binaryPairsBase", "");

    //  THE PREDICTED TIER (thermo/PredictedPairs.H): a pair NO record holds at
    //  any level is taken from the catalogue's one table of predicted pairs,
    //  and the run says so.  Below every record, so a fitted record wins; not
    //  for a pair the case itself authorises as ideal (its own choice for that
    //  pair stands, and no case that ran before this tier existed moves); not
    //  when the case refuses predictions (`predictedPairs refuse;`).
    const std::string predictedMode = dict->lookupWordOrDefault("predictedPairs", "use");
    if (predictedMode != "use" && predictedMode != "refuse")
        throw std::runtime_error("UNIQUAC: `predictedPairs " + predictedMode
            + ";` -- the word is `use` (the default) or `refuse`.");
    auto takePredicted = [&](const std::string& ni, const std::string& nj) -> bool
    {
        if (predictedMode == "refuse") return false;
        const auto& auth = ApproximationAuthorisation::instance();
        if (auth.wasRead() && auth.authorisesIdealPair(ni, nj)) return false;
        predictedpairs::Hit h;
        if (!predictedpairs::find("UNIQUAC", ni, nj, h)) return false;

        auto p = std::make_shared<Dictionary>("predicted");
        p->insert("i", h.i);      p->insert("j", h.j);
        p->insert("a_ij", h.a_ij); p->insert("b_ij", h.b_ij); p->insert("c_ij", h.c_ij);
        p->insert("a_ji", h.a_ji); p->insert("b_ji", h.b_ji); p->insert("c_ji", h.c_ji);
        applyPair(p, h.shown);

        const std::string key = h.i + "-" + h.j;
        std::ostringstream win;
        win << h.Tmin << "-" << h.Tmax << " K";
        const DictPtr prov = predictedtier::auditProvenance(h.provenance,
            "temperature { min " + std::to_string(h.Tmin) + " K; max "
            + std::to_string(h.Tmax) + " K; }");
        PairResolution r{ "UNIQUAC", h.i, h.j, "predicted", h.shown,
                          prov->lookupWordOrDefault("source", "") };
        fillPairAudit(r, prov, key, true);
        spanGuard_.add("UNIQUAC", findIndex(names, h.i), findIndex(names, h.j), key, r);
        recordPair(std::move(r));

        //  WHAT THE RUN SAYS (thermo/PredictedTier.H, the tier's one voice):
        //  which pair, which method, its family's typical error and its
        //  window, and that a fitted record wins.
        auto err = [&](const char* blk) -> DictPtr {
            return h.familyDict && h.familyDict->found(blk)
                 ? h.familyDict->subDict(blk) : DictPtr{};
        };
        predictedtier::announce({ "UNIQUAC pair", key, h.shown, h.provenance,
            "family " + h.family,
            { predictedtier::describeError(err("bubblePressureError"), "bubble pressure"),
              predictedtier::describeError(err("excessEnthalpyError"), "excess enthalpy") },
            predictedtier::standingSentence(h.verdict, h.verdictText),
            win.str(), "`predictedPairs refuse;` in the activityModel block",
            h.familyDict,
            "constant/parameters/UNIQUAC/" + key + ".dat (fitParameters writes one)" });
        return true;
    };
    std::vector<std::string> idealDefaulted;
    for (std::size_t i = 0; i < n_; ++i)
        for (std::size_t j = i + 1; j < n_; ++j)
        {
            if (covered[i*n_ + j]) continue;

            const std::string fname = alphaPairFilename(names[i], names[j]);
            fs::path file = locatePairFile(fname, pairBase);
            if (file.empty() && takePredicted(names[i], names[j]))
                continue;
            if (file.empty())
            {
                idealDefaulted.push_back(names[i] + "-" + names[j]);
                covered[i*n_ + j] = covered[j*n_ + i] = true;
                calFitAll_ = false;   // an ideal-defaulted pair is unfitted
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

// ---------------------------------------------------------------------------
//  Interval enclosure of ln gamma over a box (C655; Theory Guide
//  sec:stability-certificate).  The formula of gamma() above, split as
//      ln gamma_i = e_i + f_i,
//      e_i = ln(r_i/R) + (z/2) q_i [ln(q_i/r_i) + ln(R/Q)] - q_i ln M_i,
//      f_i = l_i - r_i (Sum_j x_j l_j)/R + q_i [1 - Sum_j t_j tau_ij],
//  with R = Sum r_j x_j, Q = Sum q_j x_j, W_i = Sum_k q_k x_k tau_ki,
//  M_i = W_i/Q (= Sum_j theta_j tau_ji) and t_j = q_j x_j / W_j
//  (= theta_j / Sum_k theta_k tau_kj).  e_i is the part with
//  g^E/RT = Sum_i x_i e_i: the l terms cancel (Sum x_i l_i - Sum phi_i
//  Sum x l = 0) and so do the two residual sums (Sum_i x_i q_i
//  Sum_j theta_j tau_ij / D_j = Q).  Facts that keep the box from blowing up:
//    * R, Q are weighted means of r_j, q_j on the simplex; R/Q a weighted
//      mean of r_j/q_j (weights q_j x_j); (Sum x l)/R one of l_j/r_j (weights
//      r_j x_j); M_i one of tau_ji (weights q_j x_j): each is intersected
//      with the range of its summands;
//    * t_j = u_j/(tau_jj u_j + S_j), u_j = q_j x_j, S_j = Sum_{k!=j} u_k tau_kj,
//      rises with u_j and falls with S_j, so its range is taken at corners.
//  Every ratio is the form UNIQUAC.cpp uses, finite at x_i = 0, so an absent
//  component (exact zero interval, as PresentComponentsCertificate pads it)
//  gets its infinite-dilution ln gamma.  tau_ij = exp(-A_ij/T), A_ij =
//  a + b T + c T^2, is enclosed from the stored parameters (exp widened as
//  core/Interval.H states).
// ---------------------------------------------------------------------------
std::string UNIQUAC::notCertifiableReason() const
{
    for (std::size_t i = 0; i < n_; ++i)
        if (!(r_[i] > 0.0) || !(q_[i] > 0.0))
            return "activity model 'UNIQUAC' with a non-positive r or q has no"
                   " interval enclosure of ln gamma";
    return "";
}

void UNIQUAC::lnGammaInterval(scalar T, const std::vector<Interval>& x,
                              std::vector<Interval>& lnGamma,
                              std::vector<Interval>& excessPart) const
{
    const std::string why = notCertifiableReason();
    if (!why.empty()) throw std::runtime_error("UNIQUAC::lnGammaInterval: " + why);
    if (x.size() != n_)
        throw std::runtime_error("UNIQUAC::lnGammaInterval: x.size() != n_components");
    const std::size_t n = n_;
    const double inf = std::numeric_limits<double>::infinity();
    const Interval iT(T);
    const Interval zh(z_coord_ / 2.0);

    std::vector<Interval> tau(n*n);
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = 0; j < n; ++j)
        {
            const Interval A = Interval(a(i,j)) + Interval(b(i,j)) * iT
                             + Interval(c(i,j)) * iT * iT;
            tau[i*n + j] = iexp(-(A / iT));
        }

    //  Ranges of the summands (weighted-mean bounds).
    double rMin = inf, rMax = -inf, rqMin = inf, rqMax = -inf, lrMin = inf, lrMax = -inf;
    std::vector<Interval> l(n);
    for (std::size_t i = 0; i < n; ++i)
    {
        l[i] = zh * (Interval(r_[i]) - Interval(q_[i])) - (Interval(r_[i]) - Interval(1.0));
        const Interval rq = Interval(r_[i]) / Interval(q_[i]);
        const Interval lr = l[i] / Interval(r_[i]);
        rMin = std::min(rMin, r_[i]);  rMax = std::max(rMax, r_[i]);
        rqMin = std::min(rqMin, rq.lo); rqMax = std::max(rqMax, rq.hi);
        lrMin = std::min(lrMin, lr.lo); lrMax = std::max(lrMax, lr.hi);
    }

    Interval R(0.0), Q(0.0), Sxl(0.0);
    std::vector<Interval> u(n);
    for (std::size_t j = 0; j < n; ++j)
    {
        R   = R + Interval(r_[j]) * x[j];
        u[j] = Interval(q_[j]) * x[j];
        Q   = Q + u[j];
        Sxl = Sxl + x[j] * l[j];
    }
    //  A box with no point of the simplex may make R or Q vanish: any answer
    //  is then true, the range of the summands is the cheapest.
    const Interval Rr = (R.hi > 0.0) ? intersect(R, Interval(rMin, rMax)) : Interval(rMin, rMax);
    Interval Rf = Rr;
    if (!(Rf.lo <= Rf.hi)) Rf = Interval(rMin, rMax);
    Interval RQ = Interval(rqMin, rqMax);
    if (Q.lo > 0.0 && Rf.lo > 0.0)
    {
        const Interval nat = Rf / Q;
        const Interval isec = intersect(nat, RQ);
        if (isec.lo <= isec.hi) RQ = isec;
    }
    Interval xlOverR = Interval(lrMin, lrMax);          // (Sum x l)/R
    if (Rf.lo > 0.0)
    {
        const Interval isec = intersect(Sxl / Rf, xlOverR);
        if (isec.lo <= isec.hi) xlOverR = isec;
    }

    //  W_i, M_i, t_j.
    std::vector<Interval> M(n), t(n);
    for (std::size_t i = 0; i < n; ++i)
    {
        Interval W(0.0), S(0.0);
        double tLo = inf, tHi = -inf;
        for (std::size_t k = 0; k < n; ++k)
        {
            const Interval w = u[k] * tau[k*n + i];
            W = W + w;
            if (k != i) S = S + w;
            tLo = std::min(tLo, tau[k*n + i].lo);
            tHi = std::max(tHi, tau[k*n + i].hi);
        }
        M[i] = Interval(tLo, tHi);
        if (Q.lo > 0.0)
        {
            const Interval isec = intersect(W / Q, M[i]);
            if (isec.lo <= isec.hi) M[i] = isec;
        }
        const Interval& tii = tau[i*n + i];
        //  t_i <= 1/tau_ii: an upper bound only when tau_ii is bounded away
        //  from zero (outward through Interval's division); otherwise none.
        double lo = 0.0;
        double hi = (tii.lo > 0.0) ? (Interval(1.0) / Interval(tii.lo)).hi : inf;
        if (u[i].lo > 0.0)
            lo = std::max(0.0, (Interval(u[i].lo) / (tii * Interval(u[i].lo) + Interval(S.hi))).lo);
        if (u[i].hi > 0.0)
            hi = std::min(hi, (Interval(u[i].hi) / (tii * Interval(u[i].hi) + Interval(S.lo))).hi);
        else
            hi = 0.0;
        t[i] = Interval(lo, std::max(lo, hi));
    }

    lnGamma.assign(n, Interval(0.0));
    excessPart.assign(n, Interval(0.0));
    for (std::size_t i = 0; i < n; ++i)
    {
        const Interval ri(r_[i]), qi(q_[i]);
        const Interval e = ilog(ri / Rf)
                         + zh * qi * (ilog(qi / ri) + ilog(RQ))
                         - qi * ilog(M[i]);
        Interval sumT(0.0);
        for (std::size_t j = 0; j < n; ++j) sumT = sumT + t[j] * tau[i*n + j];
        const Interval f = l[i] - ri * xlOverR + qi * (Interval(1.0) - sumT);
        Interval lg = e + f;
        Interval ee = e;
        if (!(lg.lo == lg.lo) || !(lg.hi == lg.hi)) lg = Interval::entire();
        if (!(ee.lo == ee.lo) || !(ee.hi == ee.hi)) ee = Interval::entire();
        lnGamma[i] = lg;
        excessPart[i] = ee;
    }
}

void UNIQUAC::lnGammaDerivatives(scalar T, const sVector& x,
                                 sVector& dlng_dn, sVector& dlng_dT) const
{
    if (x.size() != n_)
        throw std::runtime_error("UNIQUAC::lnGammaDerivatives: x.size() != n_components");
    spanGuard_.check(T, x);
    const std::size_t n = n_;

    //  tau_ij and its temperature derivative.  A_ij(T) = a + b T + c T^2, so
    //  d tau_ij/dT = tau_ij (a_ij/T^2 - c_ij); b_ij drops out.
    std::vector<scalar> tau(n*n, 1.0), dtau(n*n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = 0; j < n; ++j)
        {
            tau [i*n + j] = std::exp(-(a(i,j) + b(i,j) * T + c(i,j) * T * T) / T);
            dtau[i*n + j] = tau[i*n + j] * (a(i,j) / (T * T) - c(i,j));
        }

    scalar X = 0.0, R = 0.0, Q = 0.0;
    for (std::size_t i = 0; i < n; ++i) { X += x[i]; R += r_[i] * x[i]; Q += q_[i] * x[i]; }

    dlng_dn.assign(n*n, 0.0);
    dlng_dT.assign(n, 0.0);
    // gamma() returns 1 (a zero derivative row) when the sums are not positive.
    if (!(R > 0.0) || !(Q > 0.0) || !(X > 0.0)) return;

    sVector theta(n), l(n);
    scalar L = 0.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        theta[i] = q_[i] * x[i] / Q;
        l[i] = (z_coord_ / 2.0) * (r_[i] - q_[i]) - (r_[i] - 1.0);
        L += x[i] * l[i];
    }
    sVector D(n, 0.0), dD(n, 0.0);
    for (std::size_t m = 0; m < n; ++m)
        for (std::size_t k = 0; k < n; ++k)
        {
            D [m] += theta[k] * tau [k*n + m];
            dD[m] += theta[k] * dtau[k*n + m];
        }

    for (std::size_t i = 0; i < n; ++i)
    {
        if (!(r_[i] > 0.0) || !(q_[i] > 0.0)) continue;
        for (std::size_t k = 0; k < n; ++k)
        {
            // Combinatorial part, in the degree-0 form (the 1/X term: ln(phi_i/x_i)
            // is written ln(r_i X / R) so that Gibbs-Duhem holds in the mole numbers).
            scalar d = 1.0 / X - r_[k] / R
                     + (z_coord_ / 2.0) * q_[i] * (r_[k] / R - q_[k] / Q)
                     - (r_[i] / R) * (l[k] - r_[k] * L / R);
            // Residual part.
            scalar cross = 1.0;
            if (D[i] > 0.0) cross -= tau[k*n + i] / D[i];
            if (D[k] > 0.0) cross -= tau[i*n + k] / D[k];
            for (std::size_t j = 0; j < n; ++j)
                if (D[j] > 0.0)
                    cross += theta[j] * tau[i*n + j] * tau[k*n + j] / (D[j] * D[j]);
            d += q_[i] * q_[k] / Q * cross;
            dlng_dn[i*n + k] = d;
        }
        scalar dT = 0.0;
        if (D[i] > 0.0) dT -= dD[i] / D[i];
        for (std::size_t j = 0; j < n; ++j)
            if (D[j] > 0.0)
                dT -= theta[j] * (dtau[i*n + j] / D[j] - tau[i*n + j] * dD[j] / (D[j] * D[j]));
        dlng_dT[i] = q_[i] * dT;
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
