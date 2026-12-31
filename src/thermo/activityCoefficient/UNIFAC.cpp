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

#include "UNIFAC.H"
#include "core/Advisory.H"

#include "core/Dictionary.H"
#include "thermo/Component.H"
#include "thermo/Database.H"
#include "thermo/ApproximationAuthorisation.H"
#include "thermo/RecordResolver.H"

#include <cmath>
#include <filesystem>
#include <iostream>
#include <map>
#include <memory>
#include <set>
#include <stdexcept>

namespace Choupo {

namespace { const double Z = 10.0; }   // UNIFAC lattice coordination number

UNIFAC::UNIFAC(const DictPtr& dict, const std::vector<std::string>& names,
               const std::string& table)
:   name_(table), names_(names)
{
    namespace fs = std::filesystem;
    const std::size_t N = names.size();

    // ---- load the published R_k/Q_k + a_mn tables through the SAME case-local
    //      resolver ladder NRTL's pairs use: constant/parameters/UNIFAC/ first
    //      (the sealed snapshot), else the standards catalogue.  Unsealed, this
    //      returns the standards path unchanged; sealed, the case reads only its
    //      own tier (an absent table is refused loudly, never a catalogue read).
    const fs::path groupsFile = records::resolveRecord("parameters/" + table + "/groups.dat");
    const fs::path interFile  = records::resolveRecord("parameters/" + table + "/interactions.dat");
    if (groupsFile.empty() || interFile.empty())
        throw std::runtime_error(
            table + ": the group tables (parameters/" + table + "/groups.dat +"
            " interactions.dat) are NOT in this SEALED case's constant/ tree"
            " -- re-run `bin/choupo-import`.");
    auto gdict = Dictionary::fromFile(groupsFile.string());
    auto idict = Dictionary::fromFile(interFile.string());

    std::map<std::string, double> Rmap, Qmap;
    std::map<std::string, std::string> mainMap;
    for (const auto& sg : gdict->lookupDictList("subgroups"))
    {
        const std::string nm = sg->lookupWord("name");
        Rmap[nm]    = sg->lookupScalar("R");
        Qmap[nm]    = sg->lookupScalar("Q");
        mainMap[nm] = sg->lookupWord("mainGroup");
    }
    for (const auto& it : idict->lookupDictList("interactions"))
        a_[{ it->lookupWord("i"), it->lookupWord("j") }] = it->lookupScalar("a");

    // ---- per-component group decomposition (from the activityModel dict) ----
    DictPtr gblk = dict->found("groups") ? dict->subDict("groups") : nullptr;
    std::vector<std::map<std::string, int>> compGroups(N);
    std::set<std::string> used;
    std::vector<std::string> groupless;
    hasGroups_.assign(N, false);
    for (std::size_t i = 0; i < N; ++i)
    {
        if (gblk && gblk->found(names[i]))
        {
            for (const auto& g : gblk->lookupDictList(names[i]))
            {
                const std::string gn = g->lookupWord("group");
                const int c = static_cast<int>(g->lookupScalarOrDefault("count", 1.0));
                compGroups[i][gn] += c;
                used.insert(gn);
                hasGroups_[i] = true;
            }
        }
        else
            // Forum #67 (census: zero affected cases at the time): a UNIFAC
            // package with a participating component that has no
            // decomposition is an ERROR with a remedy -- the old announced
            // gamma = 1 quietly turned a group-contribution model into "ideal
            // for whoever lacks data".
            //
            // THAT REFUSAL STANDS.  What changed on 2026-08-12 is only that it
            // now has an authorised exit, because the first affected case
            // arrived: Luyben's acetone flowsheet carries H2, and there is no
            // UNIFAC group for hydrogen -- none exists, and inventing one
            // would be fabrication rather than approximation.  The decision is
            // collected and made ONCE below, so the refusal can name every
            // offending component at once instead of the first one it meets.
            groupless.push_back(names[i]);
    }

    //  The ONE decision: unauthorised refuses (naming the paths), authorised
    //  runs at gamma = 1 (the `hasGroups_` branch in gamma()) and RIDES the
    //  result as a recorded divergence.  Same contract as an ideal binary
    //  pair; see src/thermo/ApproximationAuthorisation.H.
    if (!groupless.empty())
        resolveGrouplessComponents(table, groupless);

    // ---- active subgroup list (sorted -> deterministic) + parameters --------
    for (const auto& s : used)
    {
        if (!Rmap.count(s))
            throw std::runtime_error(table + ": subgroup '" + s +
                "' is not in data/standards/parameters/" + table + "/groups.dat -- add"
                " it (with a cited R_k/Q_k) or fix the group name in the"
                " component's `groups { unifac (...) }` block.");
        sgIndex_[s] = subgroupList_.size();
        subgroupList_.push_back(s);
        Rk_.push_back(Rmap[s]);
        Qk_.push_back(Qmap[s]);
        mainOf_.push_back(mainMap[s]);
    }
    const std::size_t G = subgroupList_.size();

    // ---- a_mk per SUBGROUP pair, dense, so the hot path does no string lookups.
    //      An absent pair is 0 (announced below), exactly as the map lookup
    //      it replaces treated it.
    aSub_.assign(G * G, 0.0);
    for (std::size_t m = 0; m < G; ++m)
        for (std::size_t k = 0; k < G; ++k)
        {
            const auto it = a_.find({ mainOf_[m], mainOf_[k] });
            if (it != a_.end()) aSub_[m * G + k] = it->second;
        }

    // ---- nu_, r_i, q_i, l_i, pure group composition X^(i) -------------------
    nu_.assign(N, std::vector<int>(G, 0));
    r_.assign(N, 0.0); q_.assign(N, 0.0); l_.assign(N, 0.0);
    Xpure_.assign(N, std::vector<double>(G, 0.0));
    for (std::size_t i = 0; i < N; ++i)
    {
        double tot = 0.0;
        for (const auto& kv : compGroups[i])
        { const std::size_t k = sgIndex_[kv.first]; nu_[i][k] = kv.second; tot += kv.second; }
        for (std::size_t k = 0; k < G; ++k)
        {
            r_[i] += nu_[i][k] * Rk_[k];
            q_[i] += nu_[i][k] * Qk_[k];
            if (tot > 0.0) Xpure_[i][k] = nu_[i][k] / tot;
        }
        l_[i] = (Z / 2.0) * (r_[i] - q_[i]) - (r_[i] - 1.0);
    }

    //  ---- A MISSING a_mn IS AN APPROXIMATION, AND IT WAS SILENT -----------
    //
    //  `Psi` reads `a_mn` from the table and falls back to 0.0 when the pair
    //  is absent, which makes Psi = 1: the ATHERMAL, ideal contribution for
    //  that group interaction.  So a mixture whose groups the published table
    //  does not connect was being priced as partly ideal, with no crash, no
    //  NaN, and a gamma that looks entirely reasonable.  That is precisely
    //  the shape the ProblemDivergence contract exists to catch, and UNIFAC
    //  was on its own list of UNCOVERED downgrades.
    //
    //  MEASURED ON THIS CATALOGUE before the announcement was written: 245
    //  components carry groups, giving 29 890 binary combinations, of which
    //  671 (2.2 %) touch at least one of the 30 main-group pairs missing from
    //  the 210 in play.  Small, and not nothing -- and invisible either way.
    //
    //  ANNOUNCED, NOT REFUSED, and the reason is that the gap is in the
    //  PUBLISHED TABLE.  Hansen 1991 genuinely does not report every
    //  main-group pair; a fluorocarbon beside an ester is a hole in the
    //  literature, not a hole in this catalogue, and no curation act can fill
    //  it.  Refusing would make 671 usable-with-a-caveat systems unusable.
    //  Same posture as the extrapolated sub-273 K Antoine and the sub-band
    //  Davies: the engine states what it did and judges nothing.
    //
    //  AT CONSTRUCTION, never in `Psi`.  The absence is a property of the
    //  SYSTEM -- which components, which groups -- and is known once the
    //  group set is built.  `Psi` runs inside every iteration of every flash;
    //  an announcement there would be the 102-identical-paragraphs defect
    //  this project already paid for.
    {
        std::set<std::string> mains(mainOf_.begin(), mainOf_.end());
        std::vector<std::string> gaps;
        for (const auto& m : mains)
            for (const auto& k : mains)
            {
                if (m == k) continue;
                if (a_.find({ m, k }) == a_.end())
                    gaps.push_back(m + "/" + k);
            }
        if (!gaps.empty() && table != "UNIFAC")
            throw std::runtime_error(table + ": the table is published complete"
                " and has no a_mn for " + gaps.front() + " -- the record is"
                " damaged; restore it from the source it names.");
        if (!gaps.empty())
        {
            //  Name the COMPONENTS too: a reader who is told "CF2/CCOO is
            //  missing" still has to work out which of their substances
            //  carries which group, and a caveat that needs homework is one
            //  that gets skipped.
            std::set<std::string> carriers;
            for (std::size_t i = 0; i < N; ++i)
                for (std::size_t k = 0; k < G; ++k)
                    if (nu_[i][k] > 0)
                        for (const auto& g : gaps)
                            if (g.substr(0, g.find('/')) == mainOf_[k])
                            { carriers.insert(names[i]); break; }
            std::string gapList;
            for (std::size_t n = 0; n < gaps.size() && n < 6; ++n)
                gapList += (n ? ", " : "") + gaps[n];
            if (gaps.size() > 6)
                gapList += ", ... (" + std::to_string(gaps.size()) + " in all)";
            std::string who;
            for (const auto& c : carriers)
                who += (who.empty() ? "" : ", ") + c;

            const std::string msg =
                "UNIFAC: the published interaction table has no a_mn for "
                + gapList + " -- each is taken as 0, which is Psi = 1, the "
                "ATHERMAL (ideal) contribution for that group interaction. "
                "The affected component(s): " + who + ".  This is a gap in "
                "Hansen (1991), not in this catalogue: no curation act fills "
                "it, and the alternative to announcing it is pricing part of "
                "this mixture as ideal without saying so.";
            //  THE ECHO ASKS THE LOG WHETHER THIS HAS BEEN SAID.  The
            //  package is rebuilt once per outer iteration and once per
            //  finite-difference perturbation, so "announce once per
            //  construction" is not once -- the first version of this printed
            //  the paragraph twice on a two-point scan.  `AdvisoryLog` is the
            //  only thing in the process that outlives every rebuild and can
            //  answer the question; its `add` returns false for a repeat.
            //  Same fix as VaporPressureModel::noteRange, and the same
            //  lesson: a guard scoped to an object the caller recreates in a
            //  loop guards nothing.
            if (AdvisoryLog::instance().add("approximation", "warning",
                                            "UNIFAC group interactions", msg))
                std::cerr << "[unifac] " << msg << "\n";
        }
    }

    if (table == "UNIFAC2")
    {
        const std::string msg =
            "UNIFAC2: the original UNIFAC equations with the complete interaction"
            " table of Hayer, Wendel, Mandt, Hasse & Jirasek, Chem. Eng. J. 504"
            " (2025) 158667.  Every a_mn is a PREDICTION of a matrix-completion"
            " model trained on measured activity coefficients; no pair is"
            " missing, and none is a value of Hansen (1991).";
        if (AdvisoryLog::instance().add("thermo", "info", "UNIFAC2", msg))
            std::cerr << "[unifac2] " << msg << "\n";
    }
}

std::vector<double> UNIFAC::psiMatrix(scalar T) const
{
    //  Psi(m,k) = exp(-a_{main(m),main(k)} / T), built ONCE per temperature
    //  and shared by every lnGammaGroups call of one gamma() evaluation.
    //  Same main group -> 1 (a = 0); absent pair -> a = 0 -> Psi = 1.
    const std::size_t G = subgroupList_.size();
    std::vector<double> psi(G * G, 1.0);
    for (std::size_t m = 0; m < G; ++m)
        for (std::size_t k = 0; k < G; ++k)
            if (mainOf_[m] != mainOf_[k])
                psi[m * G + k] = std::exp(-aSub_[m * G + k] / T);
    return psi;
}

std::vector<double> UNIFAC::lnGammaGroups(const std::vector<double>& X,
                                          const std::vector<double>& psi) const
{
    const std::size_t G = subgroupList_.size();
    auto Psi = [&](std::size_t m, std::size_t k) -> double { return psi[m * G + k]; };

    double qsum = 0.0;
    for (std::size_t m = 0; m < G; ++m) qsum += Qk_[m] * X[m];
    std::vector<double> theta(G, 0.0);
    for (std::size_t m = 0; m < G; ++m) theta[m] = (qsum > 0.0) ? Qk_[m] * X[m] / qsum : 0.0;

    //  den_m = sum_n theta_n Psi_nm does not depend on k: once, not once per k (O(G^2), not O(G^3)).
    std::vector<double> den(G, 0.0);
    for (std::size_t m = 0; m < G; ++m)
        for (std::size_t nn = 0; nn < G; ++nn) den[m] += theta[nn] * Psi(nn, m);

    std::vector<double> ln(G, 0.0);
    for (std::size_t k = 0; k < G; ++k)
    {
        double s1 = 0.0;
        for (std::size_t m = 0; m < G; ++m) s1 += theta[m] * Psi(m, k);
        double s2 = 0.0;
        for (std::size_t m = 0; m < G; ++m)
            if (den[m] > 0.0) s2 += theta[m] * Psi(k, m) / den[m];
        ln[k] = (s1 > 0.0) ? Qk_[k] * (1.0 - std::log(s1) - s2) : 0.0;
    }
    return ln;
}

sVector UNIFAC::gamma(scalar T, const sVector& x) const
{
    const std::size_t N = names_.size(), G = subgroupList_.size();
    sVector g(N, 1.0);

    //  AN AUTHORISED GROUPLESS COMPONENT IS A TRUE INERT DILUENT (C552).  It has
    //  r = q = 0 but l = 1, so letting it into the sums below diluted
    //  sum x_j r_j and added x_g to sum x_j l_j: the OTHER components' activities
    //  moved with its mole fraction while its own gamma stayed 1, and the model
    //  broke Gibbs-Duhem.  The grouped components are therefore priced on the
    //  groupless-free composition x' = x restricted to grouped components and
    //  renormalised (combinatorial and residual alike); the groupless one keeps 1.
    sVector xp(N, 0.0);
    double sg = 0.0;
    for (std::size_t i = 0; i < N; ++i) if (hasGroups_[i]) sg += x[i];
    if (!(sg > 0.0)) return g;                  // nothing with a surface: all 1
    for (std::size_t i = 0; i < N; ++i) if (hasGroups_[i]) xp[i] = x[i] / sg;

    double sumrx = 0.0, sumqx = 0.0, sumlx = 0.0;
    for (std::size_t i = 0; i < N; ++i)
    { sumrx += r_[i] * xp[i]; sumqx += q_[i] * xp[i]; sumlx += xp[i] * l_[i]; }

    // mixture group mole fractions
    std::vector<double> Xmix(G, 0.0); double gtot = 0.0;
    for (std::size_t i = 0; i < N; ++i)
        for (std::size_t k = 0; k < G; ++k) Xmix[k] += nu_[i][k] * xp[i];
    for (std::size_t k = 0; k < G; ++k) gtot += Xmix[k];
    for (std::size_t k = 0; k < G; ++k) if (gtot > 0.0) Xmix[k] /= gtot;
    const std::vector<double> psi = psiMatrix(T);
    const std::vector<double> lnGmix = lnGammaGroups(Xmix, psi);

    for (std::size_t i = 0; i < N; ++i)
    {
        if (!hasGroups_[i]) { g[i] = 1.0; continue; }

        // combinatorial (Staverman-Guggenheim)
        double lnC = 0.0;
        if (sumrx > 0.0 && sumqx > 0.0 && r_[i] > 0.0 && q_[i] > 0.0)
        {
            const double phi_over_x   = r_[i] / sumrx;                 // phi_i / x_i
            const double theta_over_phi = (q_[i] / sumqx) / (r_[i] / sumrx);
            lnC = std::log(phi_over_x) + (Z / 2.0) * q_[i] * std::log(theta_over_phi)
                + l_[i] - phi_over_x * sumlx;
        }

        // residual
        const std::vector<double> lnGpure = lnGammaGroups(Xpure_[i], psi);
        double lnR = 0.0;
        for (std::size_t k = 0; k < G; ++k)
            if (nu_[i][k] > 0) lnR += nu_[i][k] * (lnGmix[k] - lnGpure[k]);

        g[i] = std::exp(lnC + lnR);
    }
    return g;
}

//  Analytic derivatives (C545, Theory Guide sec:unifacDerivatives).  Placed after gamma()
//  so no line above moves; never calls gamma() or lnGammaGroups.
std::vector<double> UNIFAC::dPsiMatrix(scalar T, const std::vector<double>& psi) const
{
    const std::size_t G = subgroupList_.size();
    std::vector<double> dpsi(G * G, 0.0);
    for (std::size_t m = 0; m < G; ++m)
        for (std::size_t k = 0; k < G; ++k)
            if (mainOf_[m] != mainOf_[k])
            {
                const std::size_t ix = m * G + k;
                dpsi[ix] = psi[ix] * aSub_[ix] / (T * T);
            }
    return dpsi;
}

void UNIFAC::lnGammaDerivatives(scalar T, const sVector& x,
                               sVector& dlng_dn, sVector& dlng_dT) const
{
    const std::size_t N = names_.size(), G = subgroupList_.size();
    if (x.size() != N)
        throw std::runtime_error("UNIFAC::lnGammaDerivatives: x.size() != n_components");
    dlng_dn.assign(N * N, 0.0);
    dlng_dT.assign(N, 0.0);

    //  Inert-diluent rule (C552, sec:unifacDerivatives): gamma() prices the grouped
    //  components on x' = grouped x renormalised, so the mole-number derivative is
    //  M_ik = (N/N') M'_ik for grouped i, k (M' on x'), zero in the rows and columns of
    //  a groupless component, and d ln gamma/dT is the one at x'.
    double Nall = 0.0, Ngr = 0.0;
    for (std::size_t i = 0; i < N; ++i)
    { Nall += x[i]; if (hasGroups_[i]) Ngr += x[i]; }
    if (!(Ngr > 0.0)) return;
    const double scaleN = Nall / Ngr;           // N / N'
    sVector xs(N, 0.0);
    for (std::size_t i = 0; i < N; ++i) if (hasGroups_[i]) xs[i] = x[i] / Ngr;

    double S_r = 0.0, S_q = 0.0, S_l = 0.0;
    for (std::size_t i = 0; i < N; ++i)
    {
        S_r += r_[i] * xs[i];
        S_q += q_[i] * xs[i];
        S_l += xs[i] * l_[i];
    }
    // gamma() gives 1 to every component when none with a surface is present.
    if (!(S_r > 0.0) || !(S_q > 0.0)) return;

    // Psi, dPsi/dT (one pass each) and the component-level arrays
    //   e_ip = nu_ip Q_p,  a_in = sum_p e_ip Psi_pn,  a'_in = sum_p e_ip dPsi_pn/dT.
    const std::vector<double> psi  = psiMatrix(T);
    const std::vector<double> dpsi = dPsiMatrix(T, psi);
    std::vector<double> e(N * G, 0.0), a(N * G, 0.0), ap(N * G, 0.0);
    for (std::size_t i = 0; i < N; ++i)
        for (std::size_t p = 0; p < G; ++p)
        {
            e[i * G + p] = nu_[i][p] * Qk_[p];
            if (!(e[i * G + p] > 0.0)) continue;
            for (std::size_t n = 0; n < G; ++n)
            {
                a [i * G + n] += e[i * G + p] * psi [p * G + n];
                ap[i * G + n] += e[i * G + p] * dpsi[p * G + n];
            }
        }

    // theta_n = sum_j x_j e_jn / S_q;  E_n = sum_m theta_m Psi_mn = sum_j x_j a_jn / S_q.
    std::vector<double> theta(G, 0.0), E(G, 0.0), Ep(G, 0.0);
    for (std::size_t j = 0; j < N; ++j)
        for (std::size_t n = 0; n < G; ++n)
        {
            theta[n] += xs[j] * e [j * G + n] / S_q;
            E    [n] += xs[j] * a [j * G + n] / S_q;
            Ep   [n] += xs[j] * ap[j * G + n] / S_q;
        }

    for (std::size_t i = 0; i < N; ++i)
    {
        // gamma() pins an authorised groupless component at 1: its row is zero.
        if (!hasGroups_[i]) continue;

        // Residual part, composition (R1): degree 0 in x, no homogeneity term.
        for (std::size_t k = 0; k < N; ++k)
        {
            if (!hasGroups_[k]) continue;       // groupless column: zero
            double acc = 0.0;
            acc += q_[i] * q_[k];
            for (std::size_t n = 0; n < G; ++n)
            {
                if (!(E[n] > 0.0)) continue;
                acc -= (e[i * G + n] * a[k * G + n] + e[k * G + n] * a[i * G + n]) / E[n];
                acc += theta[n] * a[i * G + n] * a[k * G + n] / (E[n] * E[n]);
            }
            dlng_dn[i * N + k] = acc / S_q;
        }

        // Residual part, temperature (R2).  refT is minus the derivative of the
        // pure-component reference  ref_i = - sum_p e_ip ln(a_ip / q_i).
        double dT = 0.0, refT = 0.0;
        for (std::size_t n = 0; n < G; ++n)
        {
            if (!(E[n] > 0.0)) continue;
            dT -= e[i * G + n] * Ep[n] / E[n];
            dT -= theta[n] * ap[i * G + n] / E[n];
            dT += theta[n] * a[i * G + n] * Ep[n] / (E[n] * E[n]);
            if (e[i * G + n] > 0.0 && a[i * G + n] > 0.0)
                refT += e[i * G + n] * ap[i * G + n] / a[i * G + n];
        }
        dT += refT;
        dlng_dT[i] = dT;

        // Combinatorial part, composition (no temperature dependence).
        if (r_[i] > 0.0 && q_[i] > 0.0)
            for (std::size_t k = 0; k < N; ++k)
            {
                if (!hasGroups_[k]) continue;
                const double V_k = r_[k] / S_r, F_k = q_[k] / S_q;
                // (C1): the leading 1 is the homogeneity term of ln(r_i / S_r).
                dlng_dn[i * N + k] += 1.0 - V_k + (Z / 2.0) * q_[i] * (V_k - F_k)
                                    - (r_[i] / S_r) * (l_[k] - V_k * S_l);
            }
    }
    for (auto& v : dlng_dn) v *= scaleN;       // M = (N/N') M'
}


DictPtr injectUnifacGroups(const DictPtr& activityDict,
                        const std::vector<std::string>& names,
                        const std::vector<Component>& comps)
{
    // Forum #69: the AUTHORED dict is validated and NEVER mutated; the
    // injection lands on a DEEP COPY each consumer owns.  Idempotence falls
    // out of the architecture (two construction paths -> two private copies),
    // not out of a marker key an author could write to bypass the refusal --
    // the `groupsInjected` hack lasted one commit and deserved less.
    if (!activityDict) return activityDict;
    const std::string modelWord = activityDict->lookupWordOrDefault("model", "");
    //  Two group-contribution models, two decomposition keys: the Dortmund
    //  subgroups are NOT the original's (OH split p/s/t, ring c-CH2, ...), so
    //  `unifacDortmund` is its own key and the original `unifac` is never
    //  reused for it (DEV.md 4c C408 (c)).
    //  The completed tables (UNIFAC2, UNIFACDortmund2) keep the subgroups of
    //  the model they complete, hence its key.
    const bool dortmund = (modelWord == "UNIFACDortmund" || modelWord == "UNIFACDortmund2");
    if (modelWord != "UNIFAC" && modelWord != "unifac" && modelWord != "UNIFAC2" && !dortmund)
        return activityDict;
    const std::string key = dortmund ? "unifacDortmund" : "unifac";
    if (activityDict->found("groups"))
        throw std::runtime_error(modelWord
            + ": an inline `groups {}` block in the "
            "activity model is RETIRED -- the decomposition lives in each "
            "component's .dat (`groups { " + key + " (...) }`); use a case-local "
            "component overlay for a pedagogical alternative.");
    if (activityDict->found("groupsInjected"))
        throw std::runtime_error("UNIFAC: `groupsInjected` is not an authorable "
            "key (it was a one-commit implementation marker, retired).");

    if (names.size() != comps.size())
        throw std::runtime_error("UNIFAC injection: names/components size "
            "mismatch (" + std::to_string(names.size()) + " vs "
            + std::to_string(comps.size()) + ") -- a builder invariant broke");
    DictPtr out = activityDict->deepCopy();
    DictPtr gblk = std::make_shared<Dictionary>("groups");
    bool any = false;
    for (std::size_t i = 0; i < names.size(); ++i)
    {
        if (!comps[i].hasGroups(key)) continue;
        std::vector<DictPtr> gl;
        for (const auto& [g, n] : comps[i].groupsFor(key))
        {
            auto e = std::make_shared<Dictionary>("g");
            e->insert("group", std::string(g));
            e->insert("count", static_cast<scalar>(n));
            gl.push_back(e);
        }
        gblk->insert(names[i], EntryValue(gl));
        any = true;
    }
    if (any) out->insert("groups", EntryValue(gblk));
    return out;
}

} // namespace Choupo
