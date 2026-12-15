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

/*---------------------------------------------------------------------------*\
  ENRTLMixedAqueous -- Austgen et al. 1989 eqs 6-12 (Ind. Eng. Chem. Res. 28,
  pp. 1063-1065).  See the header for the model, the two derivative
  conventions and the declared choices.
\*---------------------------------------------------------------------------*/

#include "thermo/electrolyte/ENRTLMixedAqueous.H"

#include <stdexcept>
#include <utility>

namespace Choupo {
namespace electrolyte {

namespace {

// Physical constants (SI, CODATA 2018 exact where exact).
constexpr double kNA  = 6.02214076e23;
constexpr double kE   = 1.602176634e-19;
constexpr double kB   = 1.380649e-23;
constexpr double kEps0 = 8.8541878128e-12;
constexpr double kPi  = 3.14159265358979323846;

// Forward-mode dual number: value and ONE directional derivative.  Exact to
// round-off; used for the unserved exact derivative, the frozen-fraction
// cross-check and d/dT.
struct Dual
{
    double v = 0.0, d = 0.0;
    Dual() = default;
    Dual(double value, double deriv = 0.0) : v(value), d(deriv) {}
};
inline Dual operator+(const Dual& a, const Dual& b) { return { a.v + b.v, a.d + b.d }; }
inline Dual operator-(const Dual& a, const Dual& b) { return { a.v - b.v, a.d - b.d }; }
inline Dual operator-(const Dual& a) { return { -a.v, -a.d }; }
inline Dual operator*(const Dual& a, const Dual& b) { return { a.v * b.v, a.d * b.v + a.v * b.d }; }
inline Dual operator/(const Dual& a, const Dual& b)
{ return { a.v / b.v, (a.d * b.v - a.v * b.d) / (b.v * b.v) }; }
inline Dual& operator+=(Dual& a, const Dual& b) { a = a + b; return a; }
inline Dual& operator-=(Dual& a, const Dual& b) { a = a - b; return a; }
inline Dual exp(const Dual& a) { const double e = std::exp(a.v); return { e, e * a.d }; }
inline Dual log(const Dual& a) { return { std::log(a.v), a.d / a.v }; }
inline Dual sqrt(const Dual& a) { const double r = std::sqrt(a.v); return { r, 0.5 * a.d / r }; }
inline Dual pow15(const Dual& a) { const double r = std::sqrt(a.v); return { a.v * r, 1.5 * r * a.d }; }

// Second-order (hyper-dual) number: value, two directional derivatives and
// their mixed second derivative.  Direction a is the inner mole-number seed of
// the refined derivative; direction b carries an outer Dual's seed (T or n),
// so the refined reference has its own exact d/dT (C715 E4-H).
struct HD
{
    double v = 0.0, a = 0.0, b = 0.0, ab = 0.0;
    HD() = default;
    HD(double value, double da = 0.0, double db = 0.0, double dab = 0.0)
        : v(value), a(da), b(db), ab(dab) {}
};
inline HD operator+(const HD& x, const HD& y) { return { x.v + y.v, x.a + y.a, x.b + y.b, x.ab + y.ab }; }
inline HD operator-(const HD& x, const HD& y) { return { x.v - y.v, x.a - y.a, x.b - y.b, x.ab - y.ab }; }
inline HD operator-(const HD& x) { return { -x.v, -x.a, -x.b, -x.ab }; }
inline HD operator*(const HD& x, const HD& y)
{
    return { x.v * y.v, x.a * y.v + x.v * y.a, x.b * y.v + x.v * y.b,
             x.ab * y.v + x.a * y.b + x.b * y.a + x.v * y.ab };
}
// f(x) from f, f', f'' at x.v
inline HD chain(const HD& x, double f, double f1, double f2)
{ return { f, f1 * x.a, f1 * x.b, f1 * x.ab + f2 * x.a * x.b }; }
inline HD operator/(const HD& x, const HD& y)
{ const double iv = 1.0 / y.v; return x * chain(y, iv, -iv * iv, 2.0 * iv * iv * iv); }
inline HD& operator+=(HD& x, const HD& y) { x = x + y; return x; }
inline HD& operator-=(HD& x, const HD& y) { x = x - y; return x; }
inline HD exp(const HD& x) { const double e = std::exp(x.v); return chain(x, e, e, e); }
inline HD log(const HD& x) { return chain(x, std::log(x.v), 1.0 / x.v, -1.0 / (x.v * x.v)); }

inline HD lift(double s) { return HD(s); }
inline HD lift(const Dual& s) { return HD(s.v, 0.0, s.d, 0.0); }
template<class S> S innerDerivative(const HD& h);
template<> double innerDerivative<double>(const HD& h) { return h.a; }
template<> Dual innerDerivative<Dual>(const HD& h) { return Dual(h.a, h.ab); }

inline double value(double a) { return a; }
inline double value(const Dual& a) { return a.v; }
inline double value(const HD& a) { return a.v; }
inline double pow15(double a) { return a * std::sqrt(a); }
using std::exp;
using std::log;
using std::sqrt;

template<class S>
S aPhiT(const S& T, const S& D, const S& d)
{
    // A_phi = (1/3)(2 pi N_A d)^(1/2) (e^2 / (4 pi eps0 D k T))^(3/2)   [(kg/mol)^(1/2)]
    const S lB = S(kE * kE / (4.0 * kPi * kEps0 * kB)) / (D * T);   // Bjerrum length [m]
    return S(1.0 / 3.0) * sqrt(S(2.0 * kPi * kNA) * d) * pow15(lB);
}

} // namespace

// ---------------------------------------------------------------------------
void ENRTLMixedAqueousParameters::allocate()
{
    const std::size_t n = size();
    tauMM.assign(n * n, ENRTLTau{});
    alphaMM.assign(n * n, 0.2);
    tauMCA.assign(n * n * n, ENRTLTau{});
    tauCAM.assign(n * n * n, ENRTLTau{});
    alphaCAM.assign(n * n * n, 0.2);
}

void ENRTLMixedAqueousParameters::setMoleculePair(std::size_t i, std::size_t j, ENRTLTau tij,
                                                  ENRTLTau tji, double alpha)
{
    tauMM[mm(i, j)] = tij;
    tauMM[mm(j, i)] = tji;
    alphaMM[mm(i, j)] = alphaMM[mm(j, i)] = alpha;
}

void ENRTLMixedAqueousParameters::setIonPair(std::size_t m, std::size_t c, std::size_t a,
                                             ENRTLTau tmca, ENRTLTau tcam, double alpha)
{
    tauMCA[mca(m, c, a)] = tmca;
    tauCAM[mca(m, c, a)] = tcam;
    alphaCAM[mca(m, c, a)] = alpha;
}

// ---------------------------------------------------------------------------
ENRTLMixedAqueous::ENRTLMixedAqueous(ENRTLMixedAqueousParameters p)
    : p_(std::move(p))
{
    const std::size_t n = p_.size();
    if (n == 0 || p_.species[0].charge != 0 || !p_.species[0].solvent)
        throw std::invalid_argument("ENRTLMixedAqueous: species 0 must be water, a solvent");
    if (p_.tauMM.size() != n * n || p_.alphaMM.size() != n * n || p_.tauMCA.size() != n * n * n
        || p_.tauCAM.size() != n * n * n || p_.alphaCAM.size() != n * n * n)
        throw std::invalid_argument("ENRTLMixedAqueous: parameter tables not allocated");
    for (std::size_t i = 0; i < n; ++i)
    {
        const auto& sp = p_.species[i];
        if (sp.charge == 0) molecules_.push_back(i);
        else if (sp.charge > 0) cations_.push_back(i);
        else anions_.push_back(i);
        if (sp.solvent)
        {
            if (sp.charge != 0 || !(sp.molarMass > 0.0))
                throw std::invalid_argument("ENRTLMixedAqueous: solvent '" + sp.name
                                            + "' must be a molecule with a molar mass");
            solvents_.push_back(i);
        }
        if (sp.charge != 0 && !(sp.bornRadius > 0.0))
            throw std::invalid_argument("ENRTLMixedAqueous: ion '" + sp.name + "' has no Born radius");
    }
    if (cations_.empty() != anions_.empty())
        throw std::invalid_argument("ENRTLMixedAqueous: cations without anions or the reverse");
    //  Refined: eqs 22-25 of Hessen et al. 2010 (p. 3641) take alpha_mc,ac = alpha_cm; this
    //  kernel takes alpha_ca,m.  Equal only if each molecule's ion pairs share one alpha.
    if (p_.derivative == ENRTLDerivative::refinedBollas2008)
        for (std::size_t m : molecules_)
        {
            double a0 = -1.0;
            for (std::size_t c : cations_)
                for (std::size_t a : anions_)
                {
                    const double al = p_.alphaCAM[p_.mca(m, c, a)];
                    if (a0 < 0.0) a0 = al;
                    else if (std::abs(al - a0) > 1e-15)
                        throw std::invalid_argument("ENRTLMixedAqueous [refined]: molecule '"
                            + p_.species[m].name + "' has ion pairs with different alphas ("
                            + std::to_string(a0) + ", " + std::to_string(al) + "); Hessen et al."
                              " 2010 eqs 22-25 (alpha_mc,ac = alpha_cm) are not implemented"
                              " for that case.");
                }
        }
}

double ENRTLMixedAqueous::aPhi(double T, double D, double d) { return aPhiT<double>(T, D, d); }

double ENRTLMixedAqueous::bornFactorSI(double T, double Ds, double Dw)
{
    // Eq 8 (p. 1063): (e^2/(2kT)) (1/D_s - 1/D_w) sum x_i z_i^2 / r_i x 10^-2, Gaussian e with r
    // in m (the 10^-2 is cm per m).  In SI: e^2 / (8 pi eps0 k T) (1/D_s - 1/D_w) / r_i.
    return kE * kE / (8.0 * kPi * kEps0 * kB * T) * (1.0 / Ds - 1.0 / Dw);
}

// ---------------------------------------------------------------------------
// Eq 9 (p. 1063) and its Y-held derivative.  The local terms are a sum over SITES:
//   molecule site m           weight X_m,        neighbours j: every species
//   cation site (c, a')       weight X_c Y_a',   neighbours j: molecules and anions
//   anion site (a, c')        weight X_a Y_c',   neighbours j: molecules and cations
// each contributing W_s S_s with S_s = sum_j X_j G_js tau_js / sum_j X_j G_js.  With
// every G and tau (functions of Y and T only) held, d(n g)/dn_i =
//   C_i [ sum_{s centred on i} (W_s / X_i) S_s + sum_s W_s G_is (tau_is - S_s) / D_s ].
// The site parameters (eq 9's "with" block, p. 1063):
//   G_cm = sum_a Y_a G_ca,m,  alpha_cm = sum_a Y_a alpha_ca,m,  tau_cm = -ln G_cm / alpha_cm
//   G_am = sum_c Y_c G_ca,m,  alpha_am likewise,                tau_am = -ln G_am / alpha_am
//   tau_mc,ac = tau_cm - tau_ca,m + tau_m,ca     tau_ma,ca = tau_am - tau_ca,m + tau_m,ca
//   G_mc,ac = exp(-alpha_ca,m tau_mc,ac)         G_ma,ca = exp(-alpha_ca,m tau_ma,ca)
//   ion pair-ion pair: tau = 0, G = 1 (p. 1064).
template<class S>
S ENRTLMixedAqueous::localTerms(const S& T, const std::vector<S>& x, const std::vector<S>& Ycat,
                                const std::vector<S>& Yan, std::vector<S>* lnGammaLocal) const
{
    const std::size_t n = p_.size();
    std::vector<S> X(n), acc(n, S(0.0));
    for (std::size_t i = 0; i < n; ++i)
        X[i] = x[i] * S(double(std::abs(p_.species[i].charge == 0 ? 1 : p_.species[i].charge)));

    auto tauAt = [&](const ENRTLTau& t) { return S(t.a) + S(t.b) / T; };

    // G_cm, tau_cm (index [c*n + m]) and G_am, tau_am (index [a*n + m]).
    std::vector<S> Gim(n * n, S(1.0)), tauIm(n * n, S(0.0));
    for (std::size_t m : molecules_)
    {
        for (std::size_t c : cations_)
        {
            S G(0.0), al(0.0);
            for (std::size_t a : anions_)
            {
                const std::size_t k = p_.mca(m, c, a);
                G += Yan[a] * exp(-S(p_.alphaCAM[k]) * tauAt(p_.tauCAM[k]));
                al += Yan[a] * S(p_.alphaCAM[k]);
            }
            Gim[c * n + m] = G;
            tauIm[c * n + m] = -log(G) / al;
        }
        for (std::size_t a : anions_)
        {
            S G(0.0), al(0.0);
            for (std::size_t c : cations_)
            {
                const std::size_t k = p_.mca(m, c, a);
                G += Ycat[c] * exp(-S(p_.alphaCAM[k]) * tauAt(p_.tauCAM[k]));
                al += Ycat[c] * S(p_.alphaCAM[k]);
            }
            Gim[a * n + m] = G;
            tauIm[a * n + m] = -log(G) / al;
        }
    }

    S g(0.0);
    std::vector<S> Gj(n), tj(n);
    std::vector<char> elig(n);
    // One site: weight W, centre i with share w (= W / X_i), neighbours in Gj/tj/elig.
    auto site = [&](const S& W, std::size_t centre, const S& share)
    {
        S Dn(0.0), Nm(0.0);
        for (std::size_t j = 0; j < n; ++j)
            if (elig[j]) { Dn += X[j] * Gj[j]; Nm += X[j] * Gj[j] * tj[j]; }
        const S Ss = Nm / Dn;
        g += W * Ss;
        acc[centre] += share * Ss;
        for (std::size_t j = 0; j < n; ++j)
            if (elig[j]) acc[j] += W * Gj[j] * (tj[j] - Ss) / Dn;
    };

    for (std::size_t m : molecules_)
    {
        for (std::size_t j = 0; j < n; ++j)
        {
            elig[j] = 1;
            if (p_.species[j].charge == 0)
            {
                if (j == m) { Gj[j] = S(1.0); tj[j] = S(0.0); }
                else
                {
                    tj[j] = tauAt(p_.tauMM[p_.mm(j, m)]);
                    Gj[j] = exp(-S(p_.alphaMM[p_.mm(j, m)]) * tj[j]);
                }
            }
            else { Gj[j] = Gim[j * n + m]; tj[j] = tauIm[j * n + m]; }
        }
        site(X[m], m, S(1.0));
    }
    for (std::size_t c : cations_)
        for (std::size_t ap : anions_)
        {
            for (std::size_t j = 0; j < n; ++j)
            {
                const int z = p_.species[j].charge;
                elig[j] = (z <= 0);
                if (z < 0) { Gj[j] = S(1.0); tj[j] = S(0.0); }
                else if (z == 0)
                {
                    const std::size_t k = p_.mca(j, c, ap);
                    tj[j] = tauIm[c * n + j] - tauAt(p_.tauCAM[k]) + tauAt(p_.tauMCA[k]);
                    Gj[j] = exp(-S(p_.alphaCAM[k]) * tj[j]);
                }
            }
            site(X[c] * Yan[ap], c, Yan[ap]);
        }
    for (std::size_t a : anions_)
        for (std::size_t cp : cations_)
        {
            for (std::size_t j = 0; j < n; ++j)
            {
                const int z = p_.species[j].charge;
                elig[j] = (z >= 0);
                if (z > 0) { Gj[j] = S(1.0); tj[j] = S(0.0); }
                else if (z == 0)
                {
                    const std::size_t k = p_.mca(j, cp, a);
                    tj[j] = tauIm[a * n + j] - tauAt(p_.tauCAM[k]) + tauAt(p_.tauMCA[k]);
                    Gj[j] = exp(-S(p_.alphaCAM[k]) * tj[j]);
                }
            }
            site(X[a] * Ycat[cp], a, Ycat[cp]);
        }

    if (lnGammaLocal)
    {
        lnGammaLocal->assign(n, S(0.0));
        for (std::size_t i = 0; i < n; ++i)
        {
            const int z = p_.species[i].charge;
            (*lnGammaLocal)[i] = S(double(z == 0 ? 1 : std::abs(z))) * acc[i];
        }
    }
    return g;
}

// ---------------------------------------------------------------------------
template<class S>
S ENRTLMixedAqueous::evaluate(const S& T, const std::vector<S>& n, const ENRTLSolventState& s,
                              const std::vector<S>& D, const std::vector<S>& dens, bool frozen,
                              ENRTLMixedAqueousTerms* out) const
{
    (void)s;
    const std::size_t ns = p_.size();
    S ntot(0.0);
    for (const S& v : n) ntot += v;
    if (!(value(ntot) > 0.0)) throw std::invalid_argument("ENRTLMixedAqueous: empty mixture");
    std::vector<S> x(ns);
    for (std::size_t i = 0; i < ns; ++i) x[i] = n[i] / ntot;

    // A fraction the served convention holds constant (Bollas et al. 2008 pp. 1609-1611).
    auto hold = [&](const S& v) { return frozen ? S(value(v)) : v; };

    // Charge fractions Y (eq 9: X_a / sum X_a', X_c / sum X_c'); uniform where the group is
    // absent (the value is then never weighted by a nonzero amount).
    std::vector<S> Ycat(ns, S(0.0)), Yan(ns, S(0.0));
    auto charges = [&](const std::vector<std::size_t>& group, std::vector<S>& Y)
    {
        S sum(0.0);
        for (std::size_t i : group) sum += n[i] * S(double(std::abs(p_.species[i].charge)));
        for (std::size_t i : group)
            Y[i] = value(sum) > 0.0 ? hold(n[i] * S(double(std::abs(p_.species[i].charge))) / sum)
                                    : S(1.0 / double(group.size()));
    };
    charges(cations_, Ycat);
    charges(anions_, Yan);

    // Mixed solvent on the solvent-only basis (design note section 3).
    S mass(0.0), nsol(0.0);
    for (std::size_t i : solvents_) { mass += n[i] * S(p_.species[i].molarMass); nsol += n[i]; }
    if (!(value(nsol) > 0.0)) throw std::invalid_argument("ENRTLMixedAqueous: no solvent present");
    S Ds(0.0), invds(0.0), Ms(0.0);
    for (std::size_t i : solvents_)
    {
        const S w  = hold(n[i] * S(p_.species[i].molarMass) / mass);
        const S xs = hold(n[i] / nsol);
        Ds += w * D[i];
        invds += w / dens[i];
        Ms += xs * S(p_.species[i].molarMass);
    }
    const S ds = S(1.0) / invds;
    const S Aphi = aPhiT<S>(T, Ds, ds);

    // Eq 7: n g_PDH/RT = -n (1000/M_s)^(1/2) (4 A_phi I_x / rho) ln(1 + rho I_x^(1/2)).
    S Ix(0.0);
    for (std::size_t i = 0; i < ns; ++i)
    {
        const double z = p_.species[i].charge;
        if (z != 0.0) Ix += S(0.5 * z * z) * x[i];
    }
    S pdh(0.0);
    if (value(Ix) > 0.0)
        pdh = -ntot * sqrt(S(1000.0) / Ms) * S(4.0 / p_.rho) * Aphi * Ix
              * log(S(1.0) + S(p_.rho) * sqrt(Ix));

    // Eq 8 in SI (see bornFactorSI): ions only.
    const S bornF = S(kE * kE / (8.0 * kPi * kEps0 * kB)) / T * (S(1.0) / Ds - S(1.0) / D[0]);
    S born(0.0);
    for (std::size_t i = 0; i < ns; ++i)
    {
        const double z = p_.species[i].charge;
        if (z != 0.0) born += bornF * n[i] * S(z * z / p_.species[i].bornRadius);
    }

    // Eq 9 and the normalisation at x_w -> 1, current Y.
    const S nrtl = ntot * localTerms<S>(T, x, Ycat, Yan, nullptr);
    std::vector<S> xw(ns, S(0.0)), lnInf;
    xw[0] = S(1.0);
    if (p_.derivative == ENRTLDerivative::refinedBollas2008)
        lnInf = refinedReference<S>(T, n);
    else
        localTerms<S>(T, xw, Ycat, Yan, &lnInf);
    S ref(0.0);
    for (std::size_t i = 0; i < ns; ++i)
        if (!p_.species[i].solvent) ref += n[i] * lnInf[i];

    const S total = pdh + born + nrtl - ref;
    if (out)
    {
        out->pdh = value(pdh); out->born = value(born); out->nrtl = value(nrtl);
        out->reference = value(ref); out->total = value(total);
        out->Ds = value(Ds); out->ds = value(ds); out->Ms = value(Ms);
        out->Aphi = value(Aphi); out->Ix = value(Ix);
    }
    return total;
}

// ---------------------------------------------------------------------------
template<class S>
S ENRTLMixedAqueous::nrtlExtensive(const S& T, const std::vector<S>& n) const
{
    const std::size_t ns = p_.size();
    S ntot(0.0);
    for (const S& v : n) ntot += v;
    std::vector<S> x(ns), Ycat(ns, S(0.0)), Yan(ns, S(0.0));
    for (std::size_t i = 0; i < ns; ++i) x[i] = n[i] / ntot;
    auto charges = [&](const std::vector<std::size_t>& group, std::vector<S>& Y)
    {
        S sum(0.0);
        for (std::size_t i : group) sum += n[i] * S(double(std::abs(p_.species[i].charge)));
        for (std::size_t i : group)
            Y[i] = value(sum) > 0.0 ? n[i] * S(double(std::abs(p_.species[i].charge))) / sum
                                    : S(1.0 / double(group.size()));
    };
    charges(cations_, Ycat);
    charges(anions_, Yan);
    return ntot * localTerms<S>(T, x, Ycat, Yan, nullptr);
}

template<class S>
std::vector<S> ENRTLMixedAqueous::refinedDerivative(const S& T, const std::vector<S>& n) const
{
    const std::size_t ns = p_.size();
    const HD Th = lift(T);
    std::vector<HD> nh(ns);
    std::vector<S> out(ns);
    for (std::size_t k = 0; k < ns; ++k)
    {
        for (std::size_t i = 0; i < ns; ++i) nh[i] = lift(n[i]);
        nh[k].a = 1.0;
        out[k] = innerDerivative<S>(nrtlExtensive<HD>(Th, nh));
    }
    return out;
}

template<class S>
std::vector<S> ENRTLMixedAqueous::refinedReference(const S& T, const std::vector<S>& n) const
{
    const std::size_t ns = p_.size();
    S sol(0.0);
    for (std::size_t i = 1; i < ns; ++i) sol += n[i];
    //  r_i: the current solute ratios; uniform when there is no solute (as Y is).
    std::vector<S> r(ns, S(0.0));
    for (std::size_t i = 1; i < ns; ++i)
        r[i] = value(sol) > 0.0 ? n[i] / sol : S(1.0 / double(ns - 1));
    //  The derivative at n_w = 1, n_i = delta r_i is linear in delta to leading order (measured:
    //  slope up to 2.4e4, second-order coefficient ~5e5 on the C715 test states), so a two-point
    //  Richardson leaves ~c2 delta 2 delta ~ 1e-6.  Three points (delta, 2 delta, 4 delta) remove
    //  the delta and delta^2 terms: L = (8 f(d) - 6 f(2d) + f(4d)) / 3, residual ~c3 8 delta^3.
    constexpr double delta = 1.0e-6;
    std::vector<S> n1(ns), n2(ns), n4(ns);
    n1[0] = n2[0] = n4[0] = S(1.0);
    for (std::size_t i = 1; i < ns; ++i)
    {
        n1[i] = S(delta) * r[i]; n2[i] = S(2.0 * delta) * r[i]; n4[i] = S(4.0 * delta) * r[i];
    }
    const std::vector<S> f1 = refinedDerivative<S>(T, n1), f2 = refinedDerivative<S>(T, n2),
                         f4 = refinedDerivative<S>(T, n4);
    std::vector<S> out(ns);
    for (std::size_t i = 0; i < ns; ++i) out[i] = (S(8.0) * f1[i] - S(6.0) * f2[i] + f4[i]) / S(3.0);
    return out;
}

void ENRTLMixedAqueous::refinedPieces(double T, const std::vector<double>& n,
                                      std::vector<double>& dNrtl, std::vector<double>& lnInf) const
{
    dNrtl = refinedDerivative<double>(T, n);
    lnInf = refinedReference<double>(T, n);
}

double ENRTLMixedAqueous::chargeImbalance(const std::vector<double>& n) const
{
    double net = 0.0, tot = 0.0;
    for (std::size_t i = 0; i < p_.size(); ++i)
    {
        const double z = p_.species[i].charge;
        net += z * n[i];
        tot += std::abs(z) * n[i];
    }
    return tot > 0.0 ? std::abs(net) / tot : 0.0;
}

// ---------------------------------------------------------------------------
ENRTLMixedAqueousTerms ENRTLMixedAqueous::terms(double T, const std::vector<double>& n,
                                                const ENRTLSolventState& s) const
{
    ENRTLMixedAqueousTerms t;
    evaluate<double>(T, n, s, s.D, s.density, false, &t);
    return t;
}

void ENRTLMixedAqueous::lnGammaServed(double T, const std::vector<double>& n,
                                      const ENRTLSolventState& s,
                                      std::vector<double>& lnGamma) const
{
    const std::size_t ns = p_.size();
    ENRTLMixedAqueousTerms t;
    evaluate<double>(T, n, s, s.D, s.density, false, &t);

    double ntot = 0.0;
    for (double v : n) ntot += v;
    std::vector<double> x(ns), Ycat(ns, 0.0), Yan(ns, 0.0);
    for (std::size_t i = 0; i < ns; ++i) x[i] = n[i] / ntot;
    auto charges = [&](const std::vector<std::size_t>& group, std::vector<double>& Y)
    {
        double sum = 0.0;
        for (std::size_t i : group) sum += n[i] * std::abs(p_.species[i].charge);
        for (std::size_t i : group)
            Y[i] = sum > 0.0 ? n[i] * std::abs(p_.species[i].charge) / sum : 1.0 / double(group.size());
    };
    charges(cations_, Ycat);
    charges(anions_, Yan);

    std::vector<double> lnLoc, lnInf, xw(ns, 0.0);
    if (servesRefined(n))
        refinedPieces(T, n, lnLoc, lnInf);           // Hessen et al. 2010: Y live
    else
    {
        localTerms<double>(T, x, Ycat, Yan, &lnLoc);
        xw[0] = 1.0;
        localTerms<double>(T, xw, Ycat, Yan, &lnInf);
    }

    // PDH ln gamma (eq 7 differentiated with A_phi, M_s held; Chen & Evans 1986):
    //   -(1000/M_s)^(1/2) A_phi [ (2 z^2/rho) ln(1 + rho I^(1/2)) + (z^2 I^(1/2) - 2 I^(3/2))/(1 + rho I^(1/2)) ]
    const double sI = std::sqrt(t.Ix), Ax = std::sqrt(1000.0 / t.Ms) * t.Aphi;
    const double bornF = bornFactorSI(T, t.Ds, s.D[0]);
    lnGamma.assign(ns, 0.0);
    for (std::size_t i = 0; i < ns; ++i)
    {
        const double z2 = double(p_.species[i].charge) * p_.species[i].charge;
        double v = lnLoc[i];
        if (t.Ix > 0.0)
            v += -Ax * ((2.0 * z2 / p_.rho) * std::log(1.0 + p_.rho * sI)
                        + (z2 * sI - 2.0 * t.Ix * sI) / (1.0 + p_.rho * sI));
        if (z2 > 0.0) v += bornF * z2 / p_.species[i].bornRadius;
        if (!p_.species[i].solvent) v -= lnInf[i];
        lnGamma[i] = v;
    }
}

void ENRTLMixedAqueous::lnGammaServedByDifferentiation(double T, const std::vector<double>& n,
                                                       const ENRTLSolventState& s,
                                                       std::vector<double>& lnGamma) const
{
    const std::size_t ns = p_.size();
    std::vector<Dual> D(ns), dens(ns);
    for (std::size_t i = 0; i < ns; ++i)
        if (p_.species[i].solvent) { D[i] = Dual(s.D[i]); dens[i] = Dual(s.density[i]); }
    lnGamma.assign(ns, 0.0);
    std::vector<Dual> nd(ns);
    for (std::size_t k = 0; k < ns; ++k)
    {
        for (std::size_t i = 0; i < ns; ++i) nd[i] = Dual(n[i], i == k ? 1.0 : 0.0);
        lnGamma[k] = evaluate<Dual>(Dual(T), nd, s, D, dens, true, nullptr).d;
    }
}

void ENRTLMixedAqueous::lnGammaExact(double T, const std::vector<double>& n,
                                     const ENRTLSolventState& s,
                                     std::vector<double>& lnGamma) const
{
    const std::size_t ns = p_.size();
    std::vector<Dual> D(ns), dens(ns);
    for (std::size_t i = 0; i < ns; ++i)
        if (p_.species[i].solvent) { D[i] = Dual(s.D[i]); dens[i] = Dual(s.density[i]); }
    lnGamma.assign(ns, 0.0);
    std::vector<Dual> nd(ns);
    for (std::size_t k = 0; k < ns; ++k)
    {
        for (std::size_t i = 0; i < ns; ++i) nd[i] = Dual(n[i], i == k ? 1.0 : 0.0);
        lnGamma[k] = evaluate<Dual>(Dual(T), nd, s, D, dens, false, nullptr).d;
    }
}

double ENRTLMixedAqueous::dnGstarRTdT(double T, const std::vector<double>& n,
                                      const ENRTLSolventState& s) const
{
    const std::size_t ns = p_.size();
    std::vector<Dual> D(ns), dens(ns), nd(ns);
    for (std::size_t i = 0; i < ns; ++i)
    {
        nd[i] = Dual(n[i]);
        if (p_.species[i].solvent)
        {
            D[i] = Dual(s.D[i], s.dDdT[i]);
            dens[i] = Dual(s.density[i], s.dDensitydT[i]);
        }
    }
    return evaluate<Dual>(Dual(T, 1.0), nd, s, D, dens, false, nullptr).d;
}

} // namespace electrolyte
} // namespace Choupo
