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
-------------------------------------------------------------------------------
    Meissner's reduced-activity-coefficient method -- see Meissner.H for the
    equations and for what is Meissner's and what is this project's.
\*---------------------------------------------------------------------------*/

#include "thermo/electrolyte/Meissner.H"

#include "core/Advisory.H"
#include "thermo/RecordResolver.H"
#include "thermo/ThermoAnnounce.H"
#include "thermo/electrolyte/SaltFromCatalogue.H"
#include "thermo/electrolyte/SolventProperties.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <map>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace electrolyte {

namespace {

const double LN10 = std::log(10.0);
constexpr double A_MEISSNER = 0.5107;   // Kusik & Meissner 1978 / Meissner 1980 eq. (4)

struct PairQ
{
    bool found = false;
    double q25 = 0.0;
    double maxI = 0.0;          // class cap in mol/kg; 0 = unclassified / limited data
    std::string cls;            // the printed class letter
    bool cubic = false;
    double a = 0, b = 0, c = 0, d = 0, Tlo = 0, Thi = 0;
};

DictPtr readRecord(const std::string& sub)
{
    const fs::path p = records::resolveRecord(sub);
    if (p.empty() || !fs::exists(p)) return nullptr;
    static std::map<std::string, DictPtr> memo;
    auto it = memo.find(p.string());
    if (it == memo.end())
        it = memo.emplace(p.string(), Dictionary::fromFile(p.string())).first;
    return it->second;
}

std::string num(double v)
{
    std::ostringstream o;
    o << std::setprecision(5) << v;
    return o.str();
}

void say(const std::string& key, const std::string& severity,
         const std::string& locus, const std::string& msg)
{
    if (AdvisoryLog::instance().addAnnouncedOnce(key, "approximation", severity,
                                                 locus, msg)
        && thermoAnnounce(1))
        std::cerr << "[meissner] " << msg << "\n";
}

const PairQ& pairQ(const std::string& cation, const std::string& anion)
{
    static std::map<std::string, PairQ> memo;
    const std::string key = cation + "-" + anion;
    auto it = memo.find(key);
    if (it != memo.end()) return it->second;
    PairQ r;
    if (DictPtr d = readRecord("parameters/Meissner/pairs/" + key + ".dat"))
    {
        auto p = d->subDict("parameters");
        r.q25 = p->lookupScalar("q25");
        r.cls = p->lookupWord("maxIClass");
        if (r.cls == "a") r.maxI = 3.0;
        else if (r.cls == "b") r.maxI = 4.5;
        else if (r.cls == "c") r.maxI = 9.0;
        else if (r.cls == "d") r.maxI = 15.0;
        r.found = true;
        if (d->found("temperatureCubic"))
        {
            auto t = d->subDict("temperatureCubic");
            r.a = t->lookupScalar("a");  r.b = t->lookupScalar("b");
            r.c = t->lookupScalar("c");  r.d = t->lookupScalar("d");
            r.Tlo = t->lookupScalar("TLo");  r.Thi = t->lookupScalar("THi");
            r.cubic = true;
        }
    }
    return memo.emplace(key, r).first->second;
}

//  q of the pair at T and the Debye-Hueckel slope that goes with the choice.
double qChoice(const std::string& cation, const std::string& anion,
               int zc, int za, double T, double& A, std::string* how)
{
    const PairQ& p = pairQ(cation, anion);
    const std::string key = cation + "-" + anion;
    const double zz = double(zc) * double(za);
    if (!p.found)
    {
        A = A_MEISSNER;
        const std::string m = "pair " + key + ": ESTIMATED, q = 0 -- no pair record; "
            "the extended Debye-Hueckel curve of eq. (4) is all that acts";
        say("meissner:pair:" + key, "warning", "meissner", m);
        if (how) *how = m;
        return 0.0;
    }
    if (p.cubic && T >= p.Tlo && T <= p.Thi)
    {
        A = A_MEISSNER * SolventProperties::debyeHuckelFactor(T);
        const double q = p.a + T * (p.b + T * (p.c + T * p.d));
        const std::string m = "pair " + key + ": q(T) = " + num(q)
            + " from the cubic of Cisternas & Galleguillos (1989), inside its "
              "fitted window " + num(p.Tlo) + "-" + num(p.Thi)
            + " K, with the true Debye-Hueckel A(T)";
        say("meissner:q:" + key + ":cubic", "info", "meissner", m);
        if (how) *how = m;
        return q;
    }
    A = A_MEISSNER;
    const double t = T - 273.15;
    const double q = p.q25 * (1.0 - 0.0027 * (t - 25.0) / zz);
    std::string m = "pair " + key + ": q(T) = " + num(q)
        + " by Meissner's eq. (5), q25 = " + num(p.q25) + " (stated 25-120 C)";
    if (p.cubic)
        m += "; T is outside the cubic's window " + num(p.Tlo) + "-" + num(p.Thi) + " K";
    if (t < 24.5 || t > 120.5)
        m += "; T is OUTSIDE the stated 25-120 C: an extrapolation";
    say("meissner:q:" + key + ":rule", (t < 24.5 || t > 120.5) ? "warning" : "info",
        "meissner", m);
    if (how) *how = m;
    return q;
}

//  ln Gamma* + ln bracket, i.e. ln Gamma0.
double lnGamma0(double I, double q, double A) { return LN10 * Meissner::logGamma0(I, q, A); }

//  INT_0^I ln Gamma0 dI' by composite 5-point Gauss-Legendre in u = sqrt(I')
//  (ln Gamma0 ~ -u near 0: smooth in u).
double intLnGamma(double I, double q, double A)
{
    static const double x[5] = { 0.0, -0.5384693101056831, 0.5384693101056831,
                                 -0.9061798459386640, 0.9061798459386640 };
    static const double w[5] = { 0.5688888888888889, 0.4786286704993665,
                                 0.4786286704993665, 0.2369268850561891,
                                 0.2369268850561891 };
    const double U = std::sqrt(I);
    const int N = 16;
    const double h = U / N;
    double s = 0.0;
    for (int k = 0; k < N; ++k)
    {
        const double mid = (k + 0.5) * h;
        for (int j = 0; j < 5; ++j)
        {
            const double u = mid + 0.5 * h * x[j];
            s += 0.5 * h * w[j] * lnGamma0(u * u, q, A) * 2.0 * u;
        }
    }
    return s;
}

//  Phi = nu m phi of one salt at ionic strength I (Meissner 1980 eq. 6).
double PhiSalt(double I, double q, double A, double zz)
{
    if (I <= 0.0) return 0.0;
    return 2.0 * I / zz + 2.0 * (I * lnGamma0(I, q, A) - intLnGamma(I, q, A));
}

struct Frame
{
    std::vector<std::size_t> cats, ans;
};

void makeFrame(const IonState& st, Frame& f)
{
    for (std::size_t i = 0; i < st.name.size(); ++i)
    {
        if (st.charge[i] > 0.0) f.cats.push_back(i);
        else if (st.charge[i] < 0.0) f.ans.push_back(i);
    }
}

}   // namespace

double Meissner::logGamma0(double I, double q, double A)
{
    const double u = std::sqrt(I);
    const double B = 0.75 - 0.065 * q;
    const double C = 1.0 + 0.055 * q * std::exp(-0.023 * I * I * I);
    const double lgStar = -A * u / (1.0 + C * u);
    const double br = 1.0 + B * (std::pow(1.0 + 0.1 * I, q) - 1.0);
    return lgStar + std::log10(std::max(br, 1.0e-300));
}

double Meissner::qAt(const std::string& cation, const std::string& anion,
                     int zc, int za, double T, std::string* how)
{
    double A;
    return qChoice(cation, anion, zc, za, T, A, how);
}

const std::string& Meissner::modelName() const
{
    static const std::string n = "meissner";
    return n;
}

const std::string& Meissner::pHScale() const
{
    static const std::string s =
        "free H+ activity from Meissner's per-ion split (eq. 5.28) of the "
        "reduced activity coefficient (single-ion split implicit in the "
        "mean-activity correlation)";
    return s;
}

ActivityDomain Meissner::validityDomain() const
{
    ActivityDomain d;
    d.I_max = 15.0;
    d.source = "Zemaitis et al. 1986, p. 178 (Kusik & Meissner 1978)";
    d.subject = "Meissner";
    d.bandLabel = "stated band";
    d.consequence = "each salt's q was checked only up to the maximum-I class "
                    "printed with it (3-4, 4.5-6, 9 or 15 mol/kg); the run "
                    "announces a pair whose own class is exceeded";
    d.beyondPhrase = "extrapolated beyond";
    d.criterion = "reduced activity coefficient to saturation, 25-120 C by "
                  "eq. (5) (0-150 C 'and higher' in the 1972 paper); extrapolating "
                  "one point at I = 2 to I = 9 gave 18 % average deviation over 59 salts";
    return d;
}

ActivityResult Meissner::evaluate(const IonState& st, double T) const
{
    ActivityResult r;
    r.A = A_MEISSNER;
    Frame f;
    makeFrame(st, f);
    const std::size_t n = st.molality.size();

    if (st.I <= 0.0 || f.cats.empty() || f.ans.empty())
    {
        r.gamma = [](double) { return 1.0; };
        r.osmotic = []() { return 1.0; };
        r.gammaNamed = [](const std::string&, double) { return 1.0; };
        return r;
    }

    //  ionic-strength contributions I_i = m_i z_i^2 / 2
    std::vector<double> Ii(n, 0.0);
    double sumM = 0.0, I = 0.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        Ii[i] = 0.5 * st.molality[i] * st.charge[i] * st.charge[i];
        sumM += st.molality[i];
        I += Ii[i];
    }

    std::vector<double> lnG(n, 0.0);
    double PhiSum = 0.0;
    for (std::size_t ci : f.cats)
        for (std::size_t ai : f.ans)
        {
            if (Ii[ci] == 0.0 && Ii[ai] == 0.0) continue;
            const int zc = int(std::lround(st.charge[ci]));
            const int za = int(std::lround(-st.charge[ai]));
            double A = A_MEISSNER;
            std::string how;
            const double q = qChoice(st.name[ci], st.name[ai], zc, za, T, A, &how);
            const PairQ& pq = pairQ(st.name[ci], st.name[ai]);
            if (pq.maxI > 0.0 && st.I > pq.maxI)
                say("meissner:cap:" + st.name[ci] + "-" + st.name[ai], "warning",
                    "meissner", "pair " + st.name[ci] + "-" + st.name[ai]
                    + ": I = " + num(st.I) + " mol/kg is above this salt's maximum-I class "
                    + pq.cls + " (" + num(pq.maxI) + " mol/kg): an extrapolation");
            const double lg = LN10 * Meissner::logGamma0(st.I, q, A);   // ln Gamma0_ij
            const double V = 0.5 * double(zc + za) * double(zc + za) / (double(zc) * za);
            // eq. (5.28): ln g_i = z_i^2 sum_j V_ij (I_j/I) ln Gamma0_ij
            lnG[ci] += double(zc) * zc * V * (Ii[ai] / st.I) * lg;
            lnG[ai] += double(za) * za * V * (Ii[ci] / st.I) * lg;
            // eq. (5.31): W_ij = (I_i I_j / I^2)(z_i + z_j)^2/(z_i z_j)
            const double W = (Ii[ci] * Ii[ai] / (st.I * st.I))
                           * double(zc + za) * double(zc + za) / (double(zc) * za);
            PhiSum += W * PhiSalt(st.I, q, A, double(zc) * za);
        }

    const bool single = (f.cats.size() == 1 && f.ans.size() == 1);
    say(single ? "meissner:aw:single" : "meissner:aw:mixture", "info", "meissner",
        single ? "water activity: ONE salt, the osmotic coefficient is the "
                 "Gibbs-Duhem integral of ln Gamma0 (Meissner 1980 eq. 6), the "
                 "partner of the mean activity"
               : "water activity: a MIXTURE, the osmotic coefficient is Meissner's "
                 "eq. (5.31) weighted sum of the single-salt water activities -- a "
                 "SEPARATE correlation, NOT the Gibbs-Duhem partner of the per-ion "
                 "gammas (eq. 5.28); its residue r is omitted");
    const double phi = (sumM > 0.0) ? PhiSum / sumM : 1.0;
    r.osmotic = [phi]() { return phi; };

    std::map<std::string, double> lnMap;
    for (std::size_t i = 0; i < n; ++i)
        if (st.charge[i] != 0.0) lnMap[st.name[i]] = lnG[i];
    const double I0 = st.I;
    const double lgDH = LN10 * Meissner::logGamma0(I0, 0.0, A_MEISSNER);
    r.gammaNamed = [lnMap = std::move(lnMap), lgDH](const std::string& name, double z) -> double
    {
        auto it = lnMap.find(name);
        if (it != lnMap.end()) return std::exp(it->second);
        return std::exp(z * z * lgDH);        // not in the state: extended DH (q = 0)
    };
    r.gamma = [lgDH](double z) { return std::exp(z * z * lgDH); };
    return r;
}

void Meissner::announceParameters(const IonState& st, std::ostream& os) const
{
    os << "  [meissner] ACTIVE pair values for this ion set (q, Meissner method, "
          "25 C values; each T choice is announced in the run):\n";
    for (std::size_t i = 0; i < st.name.size(); ++i)
        for (std::size_t j = 0; j < st.name.size(); ++j)
            if (st.charge[i] > 0.0 && st.charge[j] < 0.0)
            {
                const PairQ& p = pairQ(st.name[i], st.name[j]);
                os << "      " << st.name[i] << "-" << st.name[j];
                if (p.found)
                    os << "  q25 = " << num(p.q25) << "  [class " << p.cls
                       << (p.cubic ? ", cubic q(T)" : "") << "]\n";
                else
                    os << "  ESTIMATED (q = 0)\n";
            }
}

AqueousActivity::PairComplexes Meissner::pairComplexes(
    const std::string& cation, const std::string& anion) const
{
    PairComplexes pc;
    DictPtr d = readRecord("parameters/Meissner/pairs/" + cation + "-" + anion + ".dat");
    if (!d) return pc;
    pc.hasRecord = true;
    pc.declared = d->found("complexes");
    if (pc.declared) pc.complexes = d->lookupWordList("complexes");
    return pc;
}

// ---------------------------------------------------------------------------
Meissner::Check Meissner::verify(int verbosity)
{
    Check chk;
    Meissner model;
    struct Salt { const char* c; const char* a; int zc, za, nuc, nua; };
    const Salt salts[] = { {"Na", "Cl", 1, 1, 1, 1},
                           {"Ca", "Cl", 2, 1, 1, 2},
                           {"Na", "SO4", 1, 2, 2, 1} };
    const double Is[] = { 0.1, 0.5, 1.0, 2.0, 3.0, 4.5, 6.0, 9.0 };
    const double Ts[] = { 298.15, 353.15 };
    auto mkState = [](const Salt& s, double I, double T)
    {
        const int nu = s.nuc + s.nua;
        const double zz = s.zc * s.za;
        const double m = 2.0 * I / (nu * zz);
        IonState st;
        st.name = { s.c, s.a };
        st.charge = { double(s.zc), double(-s.za) };
        st.molality = { s.nuc * m, s.nua * m };
        st.I = I;
        st.T = T;
        return st;
    };
    for (const Salt& s : salts)
        for (double T : Ts)
        {
            double A;
            const double q = qChoice(s.c, s.a, s.zc, s.za, T, A, nullptr);
            const int nu = s.nuc + s.nua;
            const double zz = s.zc * s.za;
            for (double I : Is)
            {
                ActivityResult ar = model.evaluate(mkState(s, I, T), T);
                const double lg = (s.nuc * std::log(ar.gammaNamed(s.c, s.zc))
                                 + s.nua * std::log(ar.gammaNamed(s.a, -s.za))) / nu;
                chk.devSplit = std::max(chk.devSplit,
                    std::fabs(lg - zz * LN10 * logGamma0(I, q, A)));
            }
            // Gibbs-Duhem: Phi = nu m phi against 2/zz + 2 I d lnGamma0/dI (FD)
            for (double I : { 0.5, 2.0, 5.0 })
            {
                auto Phi = [&](double x)
                {
                    IonState st = mkState(s, x, T);
                    return model.evaluate(st, T).osmotic() * (st.molality[0] + st.molality[1]);
                };
                auto lng = [&](double x) { return LN10 * logGamma0(x, q, A); };
                const double h = 1.0e-3 * I;
                auto D = [&](auto fn, double hh) { return (fn(I + hh) - fn(I - hh)) / (2.0 * hh); };
                const double dPhi = (4.0 * D(Phi, h / 2.0) - D(Phi, h)) / 3.0;
                const double dl = (4.0 * D(lng, h / 2.0) - D(lng, h)) / 3.0;
                const double rhs = 2.0 / zz + 2.0 * I * dl;
                chk.devGD = std::max(chk.devGD, std::fabs(dPhi - rhs));
            }
        }
    {
        // KCl, 80 C, 4 mol/kg: the handbook's printed column, 0.55571
        double A;
        const double q = qChoice("K", "Cl", 1, 1, 353.15, A, nullptr);
        chk.devKCl = std::fabs(std::pow(10.0, logGamma0(4.0, q, A)) - 0.55571);
    }
    {
        struct T3 { const char* c; const char* a; int zc, za; double printed; };
        const T3 rows[] = { {"H", "Cl", 1, 1, 5.33}, {"Mg", "Cl", 2, 1, 2.61},
                            {"Al", "SO4", 3, 2, 0.35} };
        for (const T3& r : rows)
            chk.devQ100 = std::max(chk.devQ100,
                std::fabs(qAt(r.c, r.a, r.zc, r.za, 373.15) - r.printed));
    }
    if (verbosity >= 1)
        std::cout << "  [meissner] self-test: eq.(5.28) split identity "
                  << std::scientific << std::setprecision(2) << chk.devSplit
                  << " (1-1, 2-1, 1-2 salts, I 0.1-9, 25 and 80 C); Gibbs-Duhem by "
                  << "finite difference " << chk.devGD << "; KCl 80 C 4 m vs 0.55571 "
                  << chk.devKCl << "; Table III q_100 " << chk.devQ100
                  << std::defaultfloat << "\n";
    return chk;
}

} // namespace electrolyte
} // namespace Choupo
