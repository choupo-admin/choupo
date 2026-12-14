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
    Bromley (1973) on one excess-Gibbs surface -- see Bromley.H for the
    construction and for what is Bromley's and what is this project's.
\*---------------------------------------------------------------------------*/

#include "thermo/electrolyte/Bromley.H"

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
constexpr double A25 = 0.511;     // Bromley eq. (4a): A at 25 C, log10 base

enum class Origin { fitted, eq14, estimated };

//  One (cation, anion) pair's B and where it came from.
struct PairB
{
    double B = 0.0;
    Origin origin = Origin::estimated;
    double E = 0.0, alpha = 0.0; // eq. (34) of a bivalent sulfate (Table 4); 0 = none
    bool hasRecord = false;      // a pair record exists
    bool declared = false;       // it carries `complexes`
    std::vector<std::string> complexes;
    std::string how;             // the announcement text (origin by name)
};

struct IonRec
{
    bool found = false;
    double B = 0.0, delta = 0.0;
    bool estimated = false;      // the author's own estimate (Table 2 parentheses)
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

IonRec readIon(const std::string& ion)
{
    static std::map<std::string, IonRec> memo;
    auto it = memo.find(ion);
    if (it != memo.end()) return it->second;
    IonRec r;
    if (DictPtr d = readRecord("parameters/Bromley/ions/" + ion + ".dat"))
    {
        auto p = d->subDict("parameters");
        r.B = p->lookupScalar("B");
        r.delta = p->lookupScalar("delta");
        r.estimated = (p->lookupWord("estimated") == "yes");
        r.found = true;
    }
    return memo.emplace(ion, r).first->second;
}

std::string num(double v)
{
    std::ostringstream o;
    o << std::setprecision(5) << v;
    return o.str();
}

//  C698 S5: the side-by-side table evaluates Bromley beside a Pitzer run and
//  must not announce a model the case did not choose.  Per thread.
thread_local int g_quiet = 0;

//  Announce a fact once per process, on the advisory channel and the console.
void say(const std::string& key, const std::string& severity,
         const std::string& locus, const std::string& msg)
{
    if (g_quiet > 0) return;
    if (AdvisoryLog::instance().addAnnouncedOnce(key, "approximation", severity,
                                                 locus, msg)
        && thermoAnnounce(1))
        std::cerr << "[bromley] " << msg << "\n";
}

const PairB& pairB(const std::string& cation, const std::string& anion)
{
    static std::map<std::string, PairB> memo;
    const std::string key = cation + "-" + anion;
    auto it = memo.find(key);
    if (it != memo.end()) return it->second;

    PairB r;
    if (DictPtr d = readRecord("parameters/Bromley/pairs/" + key + ".dat"))
    {
        auto p = d->subDict("parameters");
        r.B = p->lookupScalar("B");
        r.origin = Origin::fitted;
        r.hasRecord = true;
        r.declared = d->found("complexes");
        if (r.declared) r.complexes = d->lookupWordList("complexes");
        r.how = "pair " + key + ": B = " + num(r.B)
              + " kg/mol, a FITTED salt value (pair record; Bromley 1973)";
    }
    else if (DictPtr d = readRecord("parameters/Bromley/sulfates/" + key + ".dat"))
    {
        auto p = d->subDict("parameters");
        r.B = p->lookupScalar("B");
        r.E = p->lookupScalar("E");
        r.alpha = p->lookupScalar("alpha");
        r.origin = Origin::fitted;
        r.how = "pair " + key + ": B = " + num(r.B) + " kg/mol, E = " + num(r.E)
              + ", alpha = " + num(r.alpha) + " -- a FITTED bivalent-sulfate "
                "value of Bromley's eq. (34) (Table 4; ion association inside "
                "the fit)";
    }
    else
    {
        const IonRec c = readIon(cation), a = readIon(anion);
        if (c.found && a.found)
        {
            r.B = c.B + a.B + c.delta * a.delta;
            r.origin = Origin::eq14;
            r.how = "pair " + key + ": B = " + num(r.B)
                  + " kg/mol by eq. (14) from the ion values (B+ + B- + d+ d-)"
                    " -- NOT a fitted salt (Bromley: average error 0.0092 in B)";
            if (c.estimated || a.estimated)
                r.how += "; the author's own ESTIMATE enters ("
                       + std::string(c.estimated ? cation : "")
                       + (c.estimated && a.estimated ? ", " : "")
                       + std::string(a.estimated ? anion : "") + ")";
        }
        else
        {
            r.B = 0.0;
            r.origin = Origin::estimated;
            r.how = "pair " + key + ": ESTIMATED, B = 0 -- no pair record and"
                    " no ion record for "
                  + std::string(!c.found ? cation : "")
                  + (!c.found && !a.found ? " and " : "")
                  + std::string(!a.found ? anion : "")
                  + "; only the 0.06 z+z- term of eq. (4) acts";
        }
    }
    return memo.emplace(key, std::move(r)).first->second;
}

// K(x) = [ln(1+x) + 1/(1+x) - 1]/x^2 and its derivative; series where the
// closed form cancels (series: K = sum_{n>=2} (-1)^n (n-1)/n x^(n-2)).
void kernelK(double x, double& K, double& Kp)
{
    if (x < 0.05)
    {
        K = 0.0; Kp = 0.0;
        double pw = 1.0, prev = 0.0;           // x^(n-2), x^(n-3)
        double sign = 1.0;                     // (-1)^n, n = 2
        for (int n = 2; n < 40; ++n)
        {
            K += sign * (n - 1.0) / n * pw;
            if (n >= 3) Kp += sign * (n - 1.0) * (n - 2.0) / n * prev;
            prev = pw;  pw *= x;  sign = -sign;
        }
        return;
    }
    const double l = std::log1p(x);
    const double S = l + 1.0 / (1.0 + x) - 1.0;
    K  = S / (x * x);
    Kp = 1.0 / (x * (1.0 + x) * (1.0 + x)) - 2.0 * S / (x * x * x);
}

//  Bromley's eq. (34) term, log10 units:  -E alpha sqrt(I) [1 - exp(-alpha sqrt(I))].
double assocTermLog(double E, double alpha, double I)
{
    const double u = std::sqrt(I);
    return -E * alpha * u * (1.0 - std::exp(-alpha * u));
}

//  Q = F/I^2 and h, with F(I) = INT_0^I alpha sqrt(I')(1 - exp(-alpha sqrt(I'))) dI'
//  (u = sqrt(I'): F = 2 alpha INT u^2 (1 - e^{-alpha u}) du).  x = alpha sqrt(I):
//    F = (2/alpha^2) sum_{k>=1} (-1)^(k+1) x^(k+3)/(k! (k+3))     (x < 2)
//    F = 2 alpha [ U^3/3 - (2 - e^{-x}(x^2 + 2x + 2))/alpha^3 ]    (x >= 2).
void assocKernel(double alpha, double I, double& Q, double& h)
{
    const double u = std::sqrt(I), x = alpha * u;
    h = alpha * u * (1.0 - std::exp(-x));
    if (x < 2.0)
    {
        double sum = 0.0, pw = 1.0, fact = 1.0;      // x^(k-1), k!
        for (int k = 1; k < 60; ++k)
        {
            if (k > 1) { fact *= k; pw *= x; }
            sum += ((k % 2) ? 1.0 : -1.0) * pw / (fact * (k + 3.0));
        }
        Q = 2.0 * alpha * alpha * sum;               // F/I^2
        return;
    }
    const double F = 2.0 * alpha * (u * u * u / 3.0
                   - (2.0 - std::exp(-x) * (x * x + 2.0 * x + 2.0)) / (alpha * alpha * alpha));
    Q = F / (I * I);
}

//  B at temperature T by Bromley's eq. (33).  Eq. (4) (plus the eq. (34) term of
//  a sulfate) is LINEAR in B, so "log Gamma_t(I=10) = [1 - 0.0050 (t-25)]
//  log Gamma_25(I=10)" (Meissner, Kusik & Tester 1972) solves in closed form:
//     B(T) (0.6 zz k + 10) = target + A(T) zz s - 0.06 zz k - Eterm(10),
//  s = sqrt(10)/(1+sqrt(10)), k = 10/(1 + 15/zz)^2.  A(T) = 0.511 x the engine's
//  Debye-Hueckel factor (the one PitzerForm::aPhi uses).  At T = 298.15 K the
//  factor is exactly 1 and the target equals log Gamma_25: B(T) == B25.
double bAtT(const PairB& p, double zz, double T)
{
    const double s = std::sqrt(10.0) / (1.0 + std::sqrt(10.0));
    const double k = 10.0 / std::pow(1.0 + 15.0 / zz, 2);
    const double eT = (p.E != 0.0) ? assocTermLog(p.E, p.alpha, 10.0) : 0.0;
    const double logG25 = -A25 * zz * s + (0.06 + 0.6 * p.B) * zz * k + p.B * 10.0 + eT;
    const double target = (1.0 - 0.0050 * (T - 298.15)) * logG25;
    const double A = A25 * SolventProperties::debyeHuckelFactor(T);
    return (target + A * zz * s - 0.06 * zz * k - eT) / (0.6 * zz * k + 10.0);
}

struct PairTable
{
    double T = -1.0;            // the temperature the cached B values belong to
    std::vector<std::string> names;
    std::vector<PairB> pb;      // n*n, [c*n + a] (cation-anion pairs only)
    std::vector<char> set;
};

//  The state-independent frame of one evaluation.
struct Frame
{
    std::vector<std::size_t> cats, ans;
    std::size_t n = 0;
    const PairTable* tab = nullptr;
};

struct Surface
{
    double G = 0.0;
    double P = 0.0;              // g_DH' + sum sum m_c m_a theta'
    double phiNumerator = 0.0;   // I g_DH' - g_DH + sum sum m_c m_a (theta + I theta')
    std::vector<double> lnGamma; // parallel to the state's species
};

double gDH(double I, double a)
{
    const double u = std::sqrt(I);
    return -2.0 * a * (I - 2.0 * u + 2.0 * std::log1p(u));
}

double gDHprime(double I, double a)
{
    const double u = std::sqrt(I);
    return -2.0 * a * u / (1.0 + u);
}

Surface surface(const IonState& st, double T, const Frame& f, bool withGamma)
{
    Surface s;
    const double a = A25 * SolventProperties::debyeHuckelFactor(T) * LN10;
    const double I = st.I;
    const std::size_t n = st.molality.size();
    if (withGamma) s.lnGamma.assign(n, 0.0);
    const double gp = gDHprime(I, a), g0 = gDH(I, a);
    double Sth = 0.0, SthP = 0.0;
    std::vector<double> sumTheta;            // for the per-ion terms, filled lazily
    if (withGamma) sumTheta.assign(n, 0.0);
    for (std::size_t ci : f.cats)
        for (std::size_t ai : f.ans)
        {
            const double mc = st.molality[ci], ma = st.molality[ai];
            if (mc == 0.0 && ma == 0.0) continue;
            const PairB& p = f.tab->pb[ci * f.n + ai];
            const double zc = std::fabs(st.charge[ci]), za = std::fabs(st.charge[ai]);
            const double zz = zc * za, Zb = 0.5 * (zc + za);
            const double c = 0.06 + 0.6 * p.B;
            const double ap = 1.5 / zz;
            double K, Kp;
            kernelK(ap * I, K, Kp);
            const double pref = 2.0 * Zb * Zb * LN10;
            const double th  = pref * (c * zz * K + 0.5 * p.B);
            const double thP = pref * c * zz * ap * Kp;
            double thT = th, thPT = thP;
            if (p.E != 0.0 && I > 0.0)
            {
                double Q, h;
                assocKernel(p.alpha, I, Q, h);
                thT  -= pref * p.E * Q;
                thPT -= pref * p.E * (h / (I * I) - 2.0 * Q / I);
            }
            Sth  += mc * ma * thT;
            SthP += mc * ma * thPT;
            if (withGamma)
            {
                sumTheta[ci] += ma * thT;
                sumTheta[ai] += mc * thT;
            }
        }
    s.G = g0 + Sth;
    s.P = gp + SthP;
    s.phiNumerator = I * gp - g0 + Sth + I * SthP;
    if (withGamma)
        for (std::size_t i = 0; i < n; ++i)
            if (st.charge[i] != 0.0)
                s.lnGamma[i] = 0.5 * st.charge[i] * st.charge[i] * s.P + sumTheta[i];
    return s;
}

//  Build (or reuse) the pair table of this ion set and the frame.
void makeFrame(const IonState& st, double T, Frame& f, PairTable& tab)
{
    const std::size_t n = st.molality.size();
    f.n = n;
    f.cats.clear(); f.ans.clear();
    for (std::size_t i = 0; i < n; ++i)
    {
        if (st.charge[i] > 0.0) f.cats.push_back(i);
        else if (st.charge[i] < 0.0) f.ans.push_back(i);
    }
    if (tab.names != st.name || tab.T != T)
    {
        tab.T = T;
        tab.names = st.name;
        tab.pb.assign(n * n, PairB());
        tab.set.assign(n * n, 0);
    }
    for (std::size_t ci : f.cats)
        for (std::size_t ai : f.ans)
        {
            const std::size_t k = ci * n + ai;
            if (!tab.set[k])
            {
                tab.pb[k] = pairB(st.name[ci], st.name[ai]);
                tab.pb[k].B = bAtT(tab.pb[k],
                                   std::fabs(st.charge[ci] * st.charge[ai]), T);
                tab.set[k] = 1;
            }
        }
    f.tab = &tab;
}

}   // namespace

Bromley::QuietScope::QuietScope() { ++g_quiet; }
Bromley::QuietScope::~QuietScope() { --g_quiet; }

bool Bromley::hasPairValue(const std::string& cation, const std::string& anion,
                           bool* fitted)
{
    const PairB& p = pairB(cation, anion);
    if (fitted) *fitted = (p.origin == Origin::fitted);
    return p.origin != Origin::estimated;
}

const std::string& Bromley::modelName() const
{
    static const std::string n = "bromley";
    return n;
}

const std::string& Bromley::pHScale() const
{
    static const std::string s =
        "free H+ activity from the one-surface Bromley construction "
        "(single-ion split implicit in the mean-activity correlation)";
    return s;
}

ActivityDomain Bromley::validityDomain() const
{
    ActivityDomain d;
    d.I_max = 6.0;
    d.source = "Bromley 1973, p. 314";
    d.subject = "Bromley";
    d.bandLabel = "stated band";
    d.consequence = "Bromley states the equation is not satisfactory above "
                    "I = 6 mol/kg: extrapolated values are apt to carry a "
                    "large error";
    d.beyondPhrase = "extrapolated beyond";
    d.criterion = "average maximum error 5.1 % in gamma(+-) for strong salts, "
                  "I <= 6; not for bivalent metal sulfates, H2SO4, Zn/Cd halides";
    return d;
}

ActivityResult Bromley::evaluate(const IonState& st, double T) const
{
    ActivityResult r;
    r.A = A25 * SolventProperties::debyeHuckelFactor(T);
    if (std::fabs(T - 298.15) > 0.5)
        say("bromley:T", "info", "bromley",
            "B(T) by Bromley's eq. (33) (log Gamma at I = 10 scaled by "
            "1 - 0.005 (t - 25), Meissner-Kusik-Tester 1972; a correlation of "
            "ACTIVITY data, not calorimetry) with the Debye-Hueckel slope of "
            "the solvent; checked 0-100 C");
    if (T < 273.15 || T > 373.15 + 0.5)
        say("bromley:Trange", "warning", "bromley",
            "T = " + num(T) + " K is outside 0-100 C, the range where eq. (33) "
            "was checked here: an extrapolation");

    static thread_local PairTable tab;
    Frame f;
    makeFrame(st, T, f, tab);
    const std::size_t n = st.molality.size();

    double sumM = 0.0;
    for (std::size_t i = 0; i < n; ++i) sumM += st.molality[i];

    if (st.I <= 0.0 || f.cats.empty() || f.ans.empty())
    {
        r.gamma = [](double) { return 1.0; };
        r.osmotic = []() { return 1.0; };
        r.gammaNamed = [](const std::string&, double) { return 1.0; };
        return r;
    }

    //  The pair announcements are once per pass: after one full round with no
    //  advisory frame open (entries then `accepted`, never promoted), a hot
    //  loop over the SAME ions in the SAME pass skips the lock and the string
    //  building (Advisory.H, PASS GENERATION).
    struct Latch { unsigned long long gen = ~0ULL; std::vector<std::string> names; };
    static thread_local Latch latch;
    const unsigned long long gen = AdvisoryLog::instance().generation();
    const bool latched = latch.gen == gen && latch.names == st.name
                      && !AdvisoryLog::instance().anyFrameOpen();
    if (!latched && g_quiet == 0)
    {
        for (std::size_t ci : f.cats)
            for (std::size_t ai : f.ans)
            {
                const PairB& p = tab.pb[ci * n + ai];
                say("bromley:pair:" + st.name[ci] + "-" + st.name[ai],
                    p.origin == Origin::fitted ? "info" : "warning", "bromley", p.how);
            }
        if (!AdvisoryLog::instance().anyFrameOpen())
        {
            latch.gen = gen;
            latch.names = st.name;
        }
    }

    Surface s = surface(st, T, f, true);
    const double phi = (sumM > 0.0) ? 1.0 + s.phiNumerator / sumM : 1.0;
    r.osmotic = [phi]() { return phi; };

    std::map<std::string, double> lnG;
    for (std::size_t i = 0; i < n; ++i)
        if (st.charge[i] != 0.0) lnG[st.name[i]] = s.lnGamma[i];
    const double P = s.P;
    r.gammaNamed = [lnG = std::move(lnG), P](const std::string& name, double z) -> double
    {
        auto it = lnG.find(name);
        if (it != lnG.end()) return std::exp(it->second);
        return std::exp(0.5 * z * z * P);     // not in the state: DH part only
    };
    r.gamma = [P](double z) { return std::exp(0.5 * z * z * P); };
    return r;
}

double Bromley::excessGibbs(const IonState& st, double T) const
{
    static thread_local PairTable tab;
    Frame f;
    makeFrame(st, T, f, tab);
    return surface(st, T, f, false).G;
}

void Bromley::announceParameters(const IonState& st, std::ostream& os) const
{
    os << "  [bromley] ACTIVE pair values for this ion set (B in kg/mol, "
          "Bromley 1973, 25 C):\n";
    for (std::size_t i = 0; i < st.name.size(); ++i)
        for (std::size_t j = 0; j < st.name.size(); ++j)
            if (st.charge[i] > 0.0 && st.charge[j] < 0.0)
            {
                const PairB& p = pairB(st.name[i], st.name[j]);
                const char* o = p.origin == Origin::fitted ? "fitted (Table 1)"
                              : p.origin == Origin::eq14   ? "eq. (14), ion values"
                                                           : "ESTIMATED";
                os << "      " << st.name[i] << "-" << st.name[j]
                   << "  B = " << num(p.B) << "  [" << o << "]\n";
            }
}

AqueousActivity::PairComplexes Bromley::pairComplexes(
    const std::string& cation, const std::string& anion) const
{
    PairComplexes pc;
    DictPtr d = readRecord("parameters/Bromley/pairs/" + cation + "-" + anion + ".dat");
    if (!d) return pc;
    pc.hasRecord = true;
    pc.declared = d->found("complexes");
    if (pc.declared) pc.complexes = d->lookupWordList("complexes");
    return pc;
}

// ---------------------------------------------------------------------------
Bromley::Check Bromley::verify(int verbosity)
{
    Check chk;
    Bromley model;
    struct Salt { const char* c; const char* a; int zc, za, nuc, nua; };
    const Salt salts[] = { {"Na", "Cl", 1, 1, 1, 1},
                           {"Ca", "Cl", 2, 1, 1, 2},
                           {"Na", "SO4", 1, 2, 2, 1} };
    const double Is[] = { 0.1, 0.5, 1.0, 2.0, 3.0, 4.5, 6.0 };
    for (const Salt& s : salts)
    {
        const double B = pairB(s.c, s.a).B;
        const double zz = s.zc * s.za;
        const double ap = 1.5 / zz;
        for (double I : Is)
        {
            // molality from I = (1/2) m nu zz
            const int nu = s.nuc + s.nua;
            const double m = 2.0 * I / (nu * zz);
            IonState st;
            st.name = { s.c, s.a };
            st.charge = { double(s.zc), double(-s.za) };
            st.molality = { s.nuc * m, s.nua * m };
            st.I = I;
            ActivityResult ar = model.evaluate(st, 298.15);
            const double lg = (s.nuc * std::log(ar.gammaNamed(s.c, s.zc))
                             + s.nua * std::log(ar.gammaNamed(s.a, -s.za))) / nu;
            // eq. (4), log10, as printed
            const double u = std::sqrt(I);
            const double eq4 = -A25 * zz * u / (1.0 + u)
                             + (0.06 + 0.6 * B) * zz * I / std::pow(1.0 + ap * I, 2)
                             + B * I;
            chk.devEq4 = std::max(chk.devEq4, std::fabs(lg / LN10 - eq4));
            // eq. (5)-(7); ln 10 exact where the paper prints 2.303
            const double sigma = 3.0 / (u * u * u)
                * (1.0 + u - 1.0 / (1.0 + u) - 2.0 * std::log1p(u));
            const double x = ap * I;
            const double psi = 2.0 / x * ((1.0 + 2.0 * x) / std::pow(1.0 + x, 2)
                                          - std::log1p(x) / x);
            const double omphi = LN10 * A25 * zz * (u / 3.0) * sigma
                               - LN10 * (0.06 + 0.6 * B) * zz * (I / 2.0) * psi
                               - LN10 * B * I / 2.0;
            chk.devEq5 = std::max(chk.devEq5, std::fabs((1.0 - ar.osmotic()) - omphi));
        }
    }

    // Gibbs-Duhem on a 4-ion mixture (one pair by eq. 14, one fitted)
    {
        IonState st;
        st.name = { "Na", "Ca", "Cl", "SO4" };
        st.charge = { 1.0, 2.0, -1.0, -2.0 };
        st.molality = { 0.7, 0.4, 1.3, 0.35 };
        auto Iof = [&](const IonState& s)
        {
            double I = 0.0;
            for (std::size_t i = 0; i < s.molality.size(); ++i)
                I += 0.5 * s.charge[i] * s.charge[i] * s.molality[i];
            return I;
        };
        st.I = Iof(st);
        ActivityResult ar = model.evaluate(st, 298.15);
        auto Gat = [&](std::size_t i, double dm)
        {
            IonState q = st;
            q.molality[i] += dm;
            q.I = Iof(q);
            return model.excessGibbs(q, 298.15);
        };
        double sumM = 0.0, sumMlng = 0.0;
        for (std::size_t i = 0; i < 4; ++i)
        {
            const double h = 1.0e-3;
            auto D = [&](double hh) { return (Gat(i, hh) - Gat(i, -hh)) / (2.0 * hh); };
            const double fd = (4.0 * D(h / 2.0) - D(h)) / 3.0;
            const double lng = std::log(ar.gammaNamed(st.name[i], st.charge[i]));
            chk.devGD = std::max(chk.devGD, std::fabs(lng - fd));
            sumM += st.molality[i];
            sumMlng += st.molality[i] * lng;
        }
        const double phiGD = 1.0 - (model.excessGibbs(st, 298.15) - sumMlng) / sumM;
        chk.devGD = std::max(chk.devGD, std::fabs(ar.osmotic() - phiGD));
    }
    if (verbosity >= 1)
        std::cout << "  [bromley] self-test: eq.(4) " << std::scientific
                  << std::setprecision(2) << chk.devEq4 << ", eq.(5) "
                  << chk.devEq5 << " (1-1, 2-1, 1-2 salts, I 0.1-6); Gibbs-Duhem "
                  << "by finite difference of G on a 4-ion mixture "
                  << chk.devGD << std::defaultfloat << "\n";
    return chk;
}

} // namespace electrolyte
} // namespace Choupo
