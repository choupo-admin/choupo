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

#include "thermo/electrolyte/ExtendedUNIQUAC.H"

#include "core/Advisory.H"
#include "core/Constants.H"
#include "core/Dictionary.H"
#include "thermo/RecordResolver.H"
#include "thermo/electrolyte/SaltFromCatalogue.H"
#include "thermo/ThermoAnnounce.H"

#include <algorithm>
#include <cmath>
#include <functional>
#include <iomanip>
#include <iostream>
#include <map>
#include <memory>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace electrolyte {

namespace fs = std::filesystem;

namespace {

DictPtr setRecord(const std::string& set, const std::string& file)
{
    const std::string sub = "parameters/ExtendedUNIQUAC/" + set + "/" + file;
    const fs::path p = records::resolveRecord(sub);
    if (p.empty() || !fs::exists(p))
        throw std::runtime_error("extendedUNIQUAC set '" + set + "': " + sub
            + " not found -- a set-owned model reads its parameters from its own"
              " directory only.");
    DictPtr d = Dictionary::fromFile(p.string());
    const std::string conv = d->lookupWordOrDefault("convention", "");
    if (conv != set + "-x")
        throw std::runtime_error("extendedUNIQUAC set '" + set + "': " + sub
            + " declares convention '" + conv + "', not the set's '" + set
            + "-x'; a record of another convention is never mixed into a set.");
    return d;
}

void say(const std::string& key, const std::string& msg)
{
    if (AdvisoryLog::instance().addAnnouncedOnce(key, "approximation", "info",
                                                 "extendedUNIQUAC", msg)
        && thermoAnnounce(1))
        std::cerr << "[extendedUNIQUAC] " << msg << "\n";
}

//  The charge of a set label is the ENGINE's: the aqueous species record
//  of that name (species/<label>.dat, case overlay first), the one home of a
//  species' identity.  The water label is the solvent (charge 0, no record).
//  A label with no engine record keeps its r, q and pairs in the set (the set
//  holds what its paper prints) but is refused by name when used: the
//  engine cannot form a species it has no record of, and no charge is
//  guessed for it.
std::string resolveCharge(const std::string& label, int& z)
{
    try
    {
        const DictPtr rec = findAqueousSpecies(label);
        if (!rec)
            return "has no engine species record (species/" + label + ".dat): the"
                   " engine cannot form it, so its r, q and interactions, printed by"
                   " the set, are not used";
        z = static_cast<int>(std::lround(rec->lookupScalar("z")));
        return "";
    }
    catch (const std::exception& e)
    {
        return std::string("could not be identified: ") + e.what();
    }
}

} // namespace

// ---- loading the set ---------------------------------------------------------

ExtendedUNIQUAC::ExtendedUNIQUAC(const std::string& set)
:   set_(set), name_("extendedUNIQUAC/" + set)
{
    const DictPtr s = setRecord(set, "set.dat");
    if (s->lookupWord("recordType") != "extendedUNIQUACSet"
        || s->lookupWord("name") != set || s->lookupWord("model") != "extendedUNIQUAC")
        throw std::runtime_error("extendedUNIQUAC set '" + set + "': set.dat is not an"
            " extendedUNIQUACSet named '" + set + "' of model extendedUNIQUAC.");
    citation_ = s->lookupWord("citation");
    water_ = s->lookupWord("solvent");
    const DictPtr fx = s->subDict("fixed");
    zc_   = fx->lookupScalar("z");
    b_    = fx->lookupScalar("b");
    Tref_ = fx->lookupScalar("Tref");
    const DictPtr A = fx->subDict("debyeHuckelA");
    a0_ = A->lookupScalar("a0");
    a1_ = A->lookupScalar("a1");
    a2_ = A->lookupScalar("a2");
    aT0_ = A->lookupScalar("T0");
    const auto ar = A->lookupList("Trange");
    if (ar.size() != 2) throw std::runtime_error(name_ + ": debyeHuckelA Trange needs 2 numbers");
    ATlo_ = ar[0]; AThi_ = ar[1];
    const DictPtr w = s->subDict("windows");
    const auto tr = w->lookupList("Trange");
    if (tr.size() != 2) throw std::runtime_error(name_ + ": windows Trange needs 2 numbers");
    Tlo_ = tr[0]; Thi_ = tr[1];
    TrangeSource_ = w->lookupWord("TrangeSource");
    if (w->found("maxMolality"))
    {
        const DictPtr mm = w->subDict("maxMolality");
        for (const auto& k : mm->keys()) maxMolality_[k] = mm->lookupScalar(k);
        maxMolalitySource_ = w->lookupWord("maxMolalitySource");
    }
    const auto ions = s->lookupWordList("ions");
    if (s->found("withheld")) withheld_ = s->lookupWordList("withheld");
    complexesDeclared_ = s->found("complexes");
    if (complexesDeclared_) complexes_ = s->lookupWordList("complexes");

    const DictPtr spd = setRecord(set, "species.dat");
    tables_ = spd->lookupWord("table");
    for (const auto& e : spd->lookupDictList("species"))
    {
        Sp p;
        p.r = e->lookupScalar("r");
        p.q = e->lookupScalar("q");
        const std::string nm = e->lookupWord("name");
        if (nm != water_) p.refused = resolveCharge(nm, p.z);
        if (!(p.r > 0.0) || !(p.q > 0.0))
            throw std::runtime_error(name_ + ": species '" + nm + "' has a non-positive r or q");
        sp_[nm] = p;
    }
    if (!sp_.count(water_))
        throw std::runtime_error(name_ + ": species.dat carries no r, q for the water label '"
            + water_ + "'");
    for (const auto& i : ions)
        if (!sp_.count(i))
            throw std::runtime_error(name_ + ": set.dat lists ion '" + i
                + "' but species.dat carries no r, q for it");

    const DictPtr ud = setRecord(set, "interactions.dat");
    tables_ += "; " + ud->lookupWord("table");
    for (const auto& e : ud->lookupDictList("pairs"))
    {
        const std::string i = e->lookupWord("i"), j = e->lookupWord("j");
        U v;
        v.u0 = e->lookupScalar("u0");
        v.ut = e->lookupScalar("ut");
        if (u_.count({ i, j }))
            throw std::runtime_error(name_ + ": interactions.dat lists " + i + "-" + j + " twice");
        u_[{ i, j }] = v;
        u_[{ j, i }] = v;          // symmetric, u_ij = u_ji (1996 p. 3678)
    }
    //  The set is closed: every pair of its species must be printed.
    for (const auto& a : sp_)
        for (const auto& c : sp_)
            if (!u_.count({ a.first, c.first }))
                throw std::runtime_error(name_ + ": interactions.dat does not print the pair "
                    + a.first + "-" + c.first + " -- a missing interaction is refused, never"
                      " a zero.");

    if (s->found("placeholderPairs"))
        for (const auto& e : s->lookupDictList("placeholderPairs"))
        {
            const auto w2 = e->lookupWordList("species");
            if (w2.size() != 2 || w2[0] == w2[1])
                throw std::runtime_error(name_ + ": set.dat placeholderPairs needs"
                    " `species ( A B );` with two different species");
            for (const auto& x : w2)
                if (!sp_.count(x))
                    throw std::runtime_error(name_ + ": set.dat placeholderPairs names '"
                        + x + "', which is not a species of the set");
            placeholders_.push_back({ w2[0], w2[1], e->lookupWord("reason") });
        }

    //  The solids of the set.  Closed: the ions it can price are its own.
    solids_.kind = "extended UNIQUAC set";
    solids_.set  = set;
    for (const auto& p : sp_)
        if (p.first != water_ && p.second.refused.empty()) solids_.ions.insert(p.first);
    readSetSolids(records::resolveRecord("parameters/ExtendedUNIQUAC/" + set + "/solids.dat"),
                  "extendedUNIQUACSolids", set + "-x", solids_);

    pHScale_ = "free H+ activity on the extended UNIQUAC single-ion scale of "
               + set + ", anchored on H+ (its UNIQUAC terms switched off, so its gamma"
               " is the Debye-Hueckel term; Thomsen, Rasmussen & Gani 1996 p. 3676)";
}

ActivityDomain ExtendedUNIQUAC::validityDomain() const
{
    ActivityDomain d;
    d.I_max       = 0.0;   // the papers state no ionic-strength bound
    d.source      = citation_ + ": no ionic-strength bound stated; the set's"
                    " temperature window and per-solution concentration limits are"
                    " in its set.dat";
    d.subject     = "extended UNIQUAC (" + set_ + ")";
    d.bandLabel   = "stated range";
    d.consequence = "beyond the set's fitted data";
    d.beyondPhrase = "extrapolated beyond";
    return d;
}

const ExtendedUNIQUAC::Sp& ExtendedUNIQUAC::species(const std::string& label) const
{
    const auto it = sp_.find(label);
    if (it != sp_.end() && it->second.refused.empty()) return it->second;
    if (it != sp_.end())
        throw std::runtime_error(name_ + ": species '" + label + "' is printed by the set but "
            + it->second.refused + ".  Refused -- nothing of it is half-used.");
    std::string ions;
    for (const auto& p : sp_) ions += " " + p.first;
    std::string why = "is not in the set";
    if (std::find(withheld_.begin(), withheld_.end(), label) != withheld_.end())
        why = "is printed in the set's Table 1 but none of its interactions is (Tables"
              " 2-3 print '*'); it is withheld";
    throw std::runtime_error(name_ + ": species '" + label + "' " + why
        + ".  The set carries:" + ions + ".  Refused -- no zero interaction is"
          " assumed for a species the set does not parameterise.");
}

const ExtendedUNIQUAC::U& ExtendedUNIQUAC::pair(const std::string& a, const std::string& b) const
{
    const auto it = u_.find({ a, b });
    if (it == u_.end())
        throw std::runtime_error(name_ + ": no interaction " + a + "-" + b
            + " in the set -- refused, never a zero.");
    return it->second;
}

double ExtendedUNIQUAC::uAt(const std::string& a, const std::string& b, double T) const
{
    const U& v = pair(a, b);
    return v.u0 + v.ut * (T - Tref_);                       // (A5)
}

void ExtendedUNIQUAC::checkSpecies(const std::vector<std::string>& s) const
{
    if (s.empty() || s[0] != water_)
        throw std::logic_error(name_ + ": species[0] must be the water label '" + water_ + "'");
    for (const auto& l : s) (void)species(l);
}

double ExtendedUNIQUAC::debyeHuckelA(double T) const
{
    const double t = T - aT0_;
    return a0_ + a1_ * t + a2_ * t * t;                     // (A8)
}

double ExtendedUNIQUAC::debyeHuckelAdT(double T) const
{
    return a1_ + 2.0 * a2_ * (T - aT0_);
}

// ---- the excess functions -----------------------------------------------------
//  One pass computes the symmetric C and R parts, the infinite-dilution
//  references of the ions and the Debye-Hueckel term, with the analytic T
//  derivatives beside each.  ln psi is formed directly (never log(psi)), so
//  the H+ energies of 1e10 K give psi = 0 with a finite ln psi.

ExtendedUNIQUAC::Excess ExtendedUNIQUAC::excess(double T, const std::vector<std::string>& s,
                                                const std::vector<double>& n) const
{
    checkSpecies(s);
    const std::size_t N = s.size();
    std::vector<double> r(N), q(N), zz(N);
    for (std::size_t i = 0; i < N; ++i)
    {
        const Sp& p = species(s[i]);
        r[i] = p.r; q[i] = p.q; zz[i] = p.z;
    }
    double nT = 0.0;
    for (double v : n) nT += v;
    std::vector<double> x(N);
    for (std::size_t i = 0; i < N; ++i) x[i] = n[i] / nT;
    double Rb = 0.0, Qb = 0.0;
    for (std::size_t i = 0; i < N; ++i) { Rb += x[i] * r[i]; Qb += x[i] * q[i]; }
    std::vector<double> th(N);
    for (std::size_t i = 0; i < N; ++i) th[i] = x[i] * q[i] / Qb;

    //  psi_kl and its T derivative, (A4)-(A5).
    std::vector<double> psi(N * N), dpsi(N * N), lnpsi(N * N), dlnpsi(N * N);
    for (std::size_t k = 0; k < N; ++k)
        for (std::size_t l = 0; l < N; ++l)
        {
            const double du  = uAt(s[k], s[l], T) - uAt(s[l], s[l], T);
            const double dut = pair(s[k], s[l]).ut - pair(s[l], s[l]).ut;
            lnpsi[k * N + l]  = -du / T;
            dlnpsi[k * N + l] = -dut / T + du / (T * T);
            psi[k * N + l]    = std::exp(lnpsi[k * N + l]);
            dpsi[k * N + l]   = psi[k * N + l] * dlnpsi[k * N + l];
        }
    std::vector<double> S(N, 0.0), dS(N, 0.0);
    for (std::size_t i = 0; i < N; ++i)
        for (std::size_t k = 0; k < N; ++k)
        {
            S[i]  += th[k] * psi[k * N + i];
            dS[i] += th[k] * dpsi[k * N + i];
        }

    //  Debye-Hueckel (2005 eqs. 7-9).
    const double nw = n[0];
    double half = 0.0;
    for (std::size_t i = 1; i < N; ++i) half += n[i] * zz[i] * zz[i];
    const double I  = 0.5 * half / (nw * Mw);
    const double sI = std::sqrt(I);
    const double X  = b_ * sI;
    const double A  = debyeHuckelA(T), dA = debyeHuckelAdT(T);
    const double b3 = b_ * b_ * b_;
    const double wDH = Mw * (2.0 / b3) * (1.0 + X - 1.0 / (1.0 + X) - 2.0 * std::log1p(X));

    const double hz = 0.5 * zc_;
    const std::size_t w = 0;
    Excess e;
    e.lnGamma.assign(N, 0.0);
    e.dlnGammadT.assign(N, 0.0);
    for (std::size_t i = 0; i < N; ++i)
    {
        //  combinatorial, symmetric (A1 differentiated; 2005 eq. 12, written
        //  with phi_i/x_i = r_i/Rb and phi_i/theta_i = r_i Qb/(q_i Rb), and
        //  the q_i factor carried inside so that q_H = 1e-15 stays finite)
        const double rho = r[i] * Qb / (q[i] * Rb);
        const double lnC = std::log(r[i] / Rb) + 1.0 - r[i] / Rb
                         - hz * (q[i] * std::log(rho) + q[i] - r[i] * Qb / Rb);
        //  residual, symmetric (2005 eq. 16)
        double sumR = 0.0, dsumR = 0.0;
        for (std::size_t j = 0; j < N; ++j)
        {
            sumR  += th[j] * psi[i * N + j] / S[j];
            dsumR += th[j] * (dpsi[i * N + j] / S[j] - psi[i * N + j] * dS[j] / (S[j] * S[j]));
        }
        const double lnR  = q[i] * (1.0 - std::log(S[i]) - sumR);
        const double dlnR = q[i] * (-dS[i] / S[i] - dsumR);

        if (i == w)
        {
            e.lnGamma[i]    = lnC + lnR + A * wDH;                     // 2005 eq. 18
            e.dlnGammadT[i] = dlnR + dA * wDH;
            continue;
        }
        //  infinite-dilution references at x_w = 1 (compendium 2009 eq. 6.69)
        const double rr = r[i] / r[w], rq = r[i] * q[w] / (r[w] * q[i]);
        const double lnCinf = std::log(rr) + 1.0 - rr
                            - hz * (q[i] * std::log(rq) + q[i] - r[i] * q[w] / r[w]);
        const double lnRinf  = q[i] * (1.0 - lnpsi[w * N + i] - psi[i * N + w]);
        const double dlnRinf = q[i] * (-dlnpsi[w * N + i] - dpsi[i * N + w]);
        const double g = sI / (1.0 + X);
        e.lnGamma[i]    = (lnC - lnCinf) + (lnR - lnRinf) - zz[i] * zz[i] * A * g;   // 2005 eq. 17, 8
        e.dlnGammadT[i] = (dlnR - dlnRinf) - zz[i] * zz[i] * dA * g;
    }
    return e;
}

double ExtendedUNIQUAC::nGstarRT(double T, const std::vector<std::string>& s,
                                 const std::vector<double>& n) const
{
    checkSpecies(s);
    const std::size_t N = s.size();
    std::vector<double> r(N), q(N), zz(N);
    for (std::size_t i = 0; i < N; ++i)
    {
        const Sp& p = species(s[i]);
        r[i] = p.r; q[i] = p.q; zz[i] = p.z;
    }
    double nT = 0.0;
    for (double v : n) nT += v;
    double Rb = 0.0, Qb = 0.0;
    for (std::size_t i = 0; i < N; ++i) { Rb += n[i] * r[i] / nT; Qb += n[i] * q[i] / nT; }
    double G = 0.0;
    //  (A1): sum n_i ln(phi_i/x_i) - (z/2) sum n_i q_i ln(phi_i/theta_i)
    for (std::size_t i = 0; i < N; ++i)
        G += n[i] * std::log(r[i] / Rb)
           - 0.5 * zc_ * n[i] * q[i] * std::log(r[i] * Qb / (q[i] * Rb));
    //  (A3): - sum n_i q_i ln( sum_k theta_k psi_ki )
    for (std::size_t i = 0; i < N; ++i)
    {
        double Si = 0.0;
        for (std::size_t k = 0; k < N; ++k)
        {
            const double du = uAt(s[k], s[i], T) - uAt(s[i], s[i], T);
            Si += (n[k] * q[k] / (nT * Qb)) * std::exp(-du / T);
        }
        G -= n[i] * q[i] * std::log(Si);
    }
    //  (A6), times n_T: - n_w M_w (4A/b^3) [ ln(1 + b sqrt I) - b sqrt I + b^2 I/2 ]
    double half = 0.0;
    for (std::size_t i = 1; i < N; ++i) half += n[i] * zz[i] * zz[i];
    const double I = 0.5 * half / (n[0] * Mw);
    const double X = b_ * std::sqrt(I);
    G -= n[0] * Mw * (4.0 * debyeHuckelA(T) / (b_ * b_ * b_))
         * (std::log1p(X) - X + 0.5 * X * X);
    //  minus the ions' infinite-dilution C and R references (unsymmetric G*)
    const std::size_t w = 0;
    for (std::size_t i = 1; i < N; ++i)
    {
        const double rr = r[i] / r[w], rq = r[i] * q[w] / (r[w] * q[i]);
        const double lnCinf = std::log(rr) + 1.0 - rr
                            - 0.5 * zc_ * (q[i] * std::log(rq) + q[i] - r[i] * q[w] / r[w]);
        const double lnpsiWI = -(uAt(s[w], s[i], T) - uAt(s[i], s[i], T)) / T;
        const double psiIW   = std::exp(-(uAt(s[i], s[w], T) - uAt(s[w], s[w], T)) / T);
        const double lnRinf  = q[i] * (1.0 - lnpsiWI - psiIW);
        G -= n[i] * (lnCinf + lnRinf);
    }
    return G;
}

double ExtendedUNIQUAC::relativeEnthalpy(double T, const std::vector<std::string>& s,
                                         const std::vector<double>& n) const
{
    const Excess e = excess(T, s, n);
    double d = 0.0;
    for (std::size_t i = 0; i < s.size(); ++i) d += n[i] * e.dlnGammadT[i];
    return -constant::R * T * T * d;                          // 1996 eqs. 6 and 9
}

double ExtendedUNIQUAC::apparentRelativeEnthalpy(double T, const std::string& cation, int nuc,
                                                 const std::string& anion, int nua,
                                                 double m) const
{
    const std::vector<std::string> s{ water_, cation, anion };
    const std::vector<double> n{ 1.0 / Mw, nuc * m, nua * m };   // per kg of water
    return relativeEnthalpy(T, s, n) / m;                          // 1996 eq. 9: L = n_s L_phi
}

// ---- the AqueousActivity contract -------------------------------------------

ActivityResult ExtendedUNIQUAC::evaluate(const IonState& st, double T) const
{
    ActivityResult res;
    res.A = debyeHuckelA(T) / std::log(10.0);      // echoed on the log10 basis
    const std::string who = name_;
    res.gamma = [who](double) -> double
    {
        throw std::logic_error(who + ": a charge-only gamma does not exist on this set;"
                               " the solver must ask by name (gammaNamed).");
    };
    if (!(T >= Tlo_ && T <= Thi_))
    {
        std::ostringstream o;
        o << name_ << " used at T = " << std::fixed << std::setprecision(2) << T
          << " K, outside the set's window " << Tlo_ << "-" << Thi_
          << " K (" << citation_ << ", " << TrangeSource_ << "; A law (A8)): extrapolated";
        say(name_ + "/T/" + std::to_string(static_cast<int>(std::lround(T * 100))), o.str());
    }
    //  Pure water: phi = 1 exactly, and the caller sees that this model gives
    //  the osmotic coefficient (the log's sentence on a_w reads it).
    res.osmotic = []() { return 1.0; };
    if (st.name.empty()) return res;

    std::vector<std::string> s{ water_ };
    std::vector<double> n{ st.waterRatio / Mw };
    double sumM = 0.0;
    for (std::size_t k = 0; k < st.name.size(); ++k)
    {
        s.push_back(st.name[k]);
        n.push_back(st.molality[k]);
        sumM += st.molality[k];
        const int z = species(st.name[k]).z;
        if (std::lround(st.charge[k]) != z)
            throw std::runtime_error(name_ + ": species '" + st.name[k] + "' arrives with charge "
                + std::to_string(st.charge[k]) + " but the set's label has charge "
                + std::to_string(z));
    }
    const Excess e = excess(T, s, n);
    double nT = 0.0;
    for (double v : n) nT += v;
    double nIons = 0.0;
    for (std::size_t i = 1; i < n.size(); ++i) nIons += n[i];
    const double lnxw = -std::log1p(nIons / n[0]);
    auto g = std::make_shared<std::map<std::string, double>>();
    for (std::size_t i = 1; i < s.size(); ++i)
        (*g)[s[i]] = std::exp(e.lnGamma[i] + lnxw);          // 2005 eq. 4: gamma_m = gamma* x_w
    res.gammaNamed = [g, who](const std::string& name, double) -> double
    {
        const auto it = g->find(name);
        if (it == g->end())
            throw std::logic_error(who + ": no gamma for '" + name + "' in this pass's state.");
        return it->second;
    };
    const double lnaw = lnxw + e.lnGamma[0];
    const double phi = sumM > 0.0 ? -lnaw / (Mw * sumM) : 1.0;
    res.osmotic = [phi]() { return phi; };
    return res;
}

AqueousActivity::HeatOfMixing ExtendedUNIQUAC::heatOfMixing(const IonState& st, double T) const
{
    HeatOfMixing h;
    h.supplied = true;
    if (st.name.empty()) return h;
    std::vector<std::string> s{ water_ };
    std::vector<double> n{ st.waterRatio / Mw };
    for (std::size_t k = 0; k < st.name.size(); ++k)
    {
        s.push_back(st.name[k]);
        n.push_back(std::max(st.molality[k], 0.0));
    }
    h.perKgWater = relativeEnthalpy(T, s, n);
    return h;
}

AqueousActivity::PairComplexes ExtendedUNIQUAC::pairComplexes(const std::string& a,
                                                              const std::string& b) const
{
    PairComplexes pc;
    if (sp_.count(a) == 0 || sp_.count(b) == 0 || a == water_ || b == water_) return pc;
    pc.hasRecord = true;
    pc.declared  = complexesDeclared_;
    pc.complexes = complexes_;
    //  A species the set carries with its own r, q and interactions (HSO4-
    //  and HCO3- of a set that has them) is one of the model's species, not
    //  an association held inside the ion-ion energies: it is formed.
    for (const auto& s : sp_)
        if (s.first != water_ && s.second.refused.empty()) pc.complexes.push_back(s.first);
    return pc;
}

bool ExtendedUNIQUAC::leavesOut(const std::string& complex) const
{
    const auto it = sp_.find(complex);
    return complexesDeclared_ && (it == sp_.end() || !it->second.refused.empty())
        && std::find(complexes_.begin(), complexes_.end(), complex) == complexes_.end();
}

std::string ExtendedUNIQUAC::domainNote(const IonState& st) const
{
    std::map<std::string, double> m;
    for (std::size_t k = 0; k < st.name.size(); ++k) m[st.name[k]] += st.molality[k];
    std::ostringstream o;
    auto over = [&](const std::string& what, double v, double lim)
    {
        o << (o.tellp() > 0 ? "; " : "") << what << " " << v << " mol/kg above the "
          << lim << " mol/kg below which " << set_ << " regards it fully dissociated"
             " (" << maxMolalitySource_ << ")";
    };
    const auto get = [&](const char* k) { return m.count(k) ? m.at(k) : 0.0; };
    if (maxMolality_.count("OH") && get("OH") > maxMolality_.at("OH"))
        over("OH-", get("OH"), maxMolality_.at("OH"));
    if (maxMolality_.count("HCl") && std::min(get("H"), get("Cl")) > maxMolality_.at("HCl"))
        over("HCl", std::min(get("H"), get("Cl")), maxMolality_.at("HCl"));
    if (maxMolality_.count("HNO3") && std::min(get("H"), get("NO3")) > maxMolality_.at("HNO3"))
        over("HNO3", std::min(get("H"), get("NO3")), maxMolality_.at("HNO3"));
    return o.str();
}

std::string ExtendedUNIQUAC::placeholderNote(
    const std::function<bool(const std::string&)>& present) const
{
    std::string note;
    for (const auto& p : placeholders_)
        if (present(p.a) && present(p.b))
            note += (note.empty() ? "" : "  ") + name_ + ": " + p.a + " and " + p.b
                  + " are together in this solution and the set has no fitted"
                    " interaction for them (" + p.reason + ").  The result is not a"
                    " prediction of the model.";
    return note;
}

void ExtendedUNIQUAC::announceParameters(const IonState& st, std::ostream& os) const
{
    std::vector<std::string> s{ water_ };
    for (const auto& nm : st.name) s.push_back(nm);
    os << "  " << name_ << " parameters in play (" << citation_ << ", "
       << tables_ << "):\n";
    for (const auto& l : s)
    {
        const Sp& p = species(l);
        os << "    " << std::setw(4) << l << "  r " << p.r << "  q " << p.q << "\n";
    }
    for (std::size_t i = 0; i < s.size(); ++i)
        for (std::size_t j = 0; j <= i; ++j)
        {
            const U& v = pair(s[i], s[j]);
            os << "    u(" << s[i] << "," << s[j] << ") = " << v.u0 << " + " << v.ut
               << " (T - " << Tref_ << ") K\n";
        }
}

// ---- the self-test --------------------------------------------------------------

ExtendedUNIQUAC::Check ExtendedUNIQUAC::verify(int verbosity) const
{
    Check c;
    //  (a) the Debye-Hueckel limiting law, I -> 0: ratio(I) - 1 = O(sqrt I).
    struct Salt { const char* c; int nc; const char* a; int na; };
    const Salt salts[] = { { "Na", 1, "Cl", 1 }, { "K", 1, "OH", 1 }, { "Na", 2, "SO4", 1 },
                           { "H", 1, "NO3", 1 } };
    const double T0 = 298.15;
    //  A species the set does not carry (or cannot use) takes no part: the
    //  test is of THIS set's function, over the species it serves.
    auto usable = [this](const std::string& l)
    { const auto it = sp_.find(l); return it != sp_.end() && it->second.refused.empty(); };
    for (const auto& sa : salts)
    {
        if (!usable(sa.c) || !usable(sa.a)) continue;
        const int zc = species(sa.c).z, za = -species(sa.a).z;
        const int nu = sa.nc + sa.na;
        auto ratios = [&](double I, double& rg, double& rp)
        {
            const double m = 2.0 * I / (sa.nc * zc * zc + sa.na * za * za);
            IonState st;
            st.name = { sa.c, sa.a };
            st.charge = { double(zc), double(-za) };
            st.molality = { sa.nc * m, sa.na * m };
            st.I = I; st.T = T0;
            const ActivityResult ar = evaluate(st, T0);
            const double lng = (sa.nc * std::log(ar.gammaNamed(sa.c, zc))
                              + sa.na * std::log(ar.gammaNamed(sa.a, -za))) / nu;
            const double lim = -double(zc * za) * debyeHuckelA(T0) * std::sqrt(I);
            rg = lng / lim;
            rp = (ar.osmotic() - 1.0) / (lim / 3.0);
        };
        //  Two Richardson steps in h = sqrt I (h, h/2, h/4) remove the O(h)
        //  and O(h^2) terms; I = 1e-4 keeps phi - 1 far above the round-off of
        //  ln a_w (at I ~ 1e-7 that round-off alone is ~1e-3 of phi - 1).
        const double I1 = 1.0e-4;
        double g[3], p[3];
        for (int k = 0; k < 3; ++k) ratios(I1 / std::pow(4.0, k), g[k], p[k]);
        auto extrapolate = [](const double* v)
        {
            const double r1 = 2.0 * v[1] - v[0], r2 = 2.0 * v[2] - v[1];
            return (4.0 * r2 - r1) / 3.0;
        };
        c.devDHLL = std::max({ c.devDHLL, std::fabs(extrapolate(g) - 1.0),
                               std::fabs(extrapolate(p) - 1.0) });
    }

    //  The mixture of (b), (partial) and (c): every usable species of the
    //  set.  The seven ions of the first set keep their amounts (electrically
    //  neutral together); any other species of a set enters at 0.1 mol/kg
    //  (the identities need no electroneutrality).
    std::vector<std::string> s{ water_ };
    std::vector<double> n0{ 1.0 / Mw };
    const std::vector<std::pair<std::string, double>> base{
        { "Na", 1.0 }, { "K", 0.5 }, { "H", 0.01 }, { "Cl", 1.1 }, { "SO4", 0.15 },
        { "NO3", 0.1 }, { "OH", 0.01 } };
    for (const auto& b : base)
        if (usable(b.first)) { s.push_back(b.first); n0.push_back(b.second); }
    for (const auto& p : sp_)
        if (p.first != water_ && usable(p.first)
            && std::find(s.begin(), s.end(), p.first) == s.end())
        { s.push_back(p.first); n0.push_back(0.1); }
    const std::size_t N = s.size();
    auto lnA = [&](const std::vector<double>& n, double T)
    {
        const Excess e = excess(T, s, n);
        double nT = 0.0;
        for (double v : n) nT += v;
        std::vector<double> a(N);
        for (std::size_t k = 0; k < N; ++k) a[k] = std::log(n[k] / nT) + e.lnGamma[k];
        return a;
    };
    //  (b) Gibbs-Duhem: sum_k n_k d ln a_k = 0 for a change of any one n_j.
    //  Each term n_k d ln a_k is a Richardson-combined central difference
    //  (steps h and h/2, h = 1e-3 n_j): the truncation is then O(h^4) and the
    //  round-off of n_w ln a_w stays far below the smallest term.
    for (std::size_t j = 0; j < N; ++j)
    {
        auto diff = [&](double h)
        {
            auto np = n0, nm = n0;
            np[j] += h; nm[j] -= h;
            const auto ap = lnA(np, T0), am = lnA(nm, T0);
            std::vector<double> d(N);
            for (std::size_t k = 0; k < N; ++k) d[k] = ap[k] - am[k];
            return d;
        };
        const double h = 1.0e-3 * n0[j];
        const auto d1 = diff(h), d2 = diff(0.5 * h);
        double sum = 0.0, norm = 0.0;
        for (std::size_t k = 0; k < N; ++k)
        {
            const double t = n0[k] * (8.0 * d2[k] - d1[k]) / 3.0;
            sum += t; norm += std::fabs(t);
        }
        c.devGibbsDuhem = std::max(c.devGibbsDuhem, std::fabs(sum) / norm);
    }
    //  (partial) ln gamma_k = d(n G*/RT)/dn_k, Richardson central difference.
    {
        const Excess e = excess(T0, s, n0);
        for (std::size_t k = 0; k < N; ++k)
        {
            auto d = [&](double h)
            {
                auto np = n0, nm = n0;
                np[k] += h; nm[k] -= h;
                return (nGstarRT(T0, s, np) - nGstarRT(T0, s, nm)) / (2.0 * h);
            };
            const double h = 1.0e-3 * n0[k];
            const double fd = (4.0 * d(0.5 * h) - d(h)) / 3.0;
            c.devPartial = std::max(c.devPartial, std::fabs(e.lnGamma[k] - fd));
        }
    }
    //  (c) the enthalpy: analytic against -R T^2 d(n G*/RT)/dT.
    for (double T : { 273.15, 298.15, 343.15, 383.15 })
    {
        const double La = relativeEnthalpy(T, s, n0);
        auto d = [&](double h)
        { return (nGstarRT(T + h, s, n0) - nGstarRT(T - h, s, n0)) / (2.0 * h); };
        const double h = 0.05;
        const double Lfd = -constant::R * T * T * (4.0 * d(0.5 * h) - d(h)) / 3.0;
        c.devEnthalpy = std::max(c.devEnthalpy,
                                 std::fabs(La - Lfd) / std::max(std::fabs(La), 1.0));
    }
    if (verbosity >= 2)
        std::cout << "  " << name_ << " self-test: DH limiting law " << std::scientific
                  << std::setprecision(2) << c.devDHLL << ", Gibbs-Duhem " << c.devGibbsDuhem
                  << ", ln gamma = d(nG*/RT)/dn " << c.devPartial
                  << ", enthalpy analytic vs FD " << c.devEnthalpy << std::defaultfloat << "\n";
    return c;
}

} // namespace electrolyte
} // namespace Choupo
