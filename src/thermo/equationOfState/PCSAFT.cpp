/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS ; Required legal notices: see NOTICE
\*---------------------------------------------------------------------------*/

#include "PCSAFT.H"

#include "core/Constants.H"
#include "core/Dictionary.H"
#include "solver/LU.H"

#include <algorithm>
#include <array>
#include <cmath>
#include <iostream>
#include <set>
#include <stdexcept>
#include <vector>

namespace Choupo {

// GS 2001 Table 1 -- universal model constants for the dispersion integrals
// I1 (a-matrix) and I2 (b-matrix).  Transcribed verbatim; the m-dependence is
// folded per Eq. 18 at run time.
const std::array<scalar, 7> PCSAFT::a0_ = {
    0.9105631789, 0.6361281449, 2.6861347891, -26.547362491,
    97.759208784, -159.59154087, 91.297774084 };
const std::array<scalar, 7> PCSAFT::a1_ = {
    -0.3084016918, 0.1860531159, -2.5030047259, 21.419793629,
    -65.255885330, 83.318680481, -33.746922930 };
const std::array<scalar, 7> PCSAFT::a2_ = {
    -0.0906148351, 0.4527842806, 0.5962700728, -1.7241829131,
    -4.1302112531, 13.776631870, -8.6728470368 };
const std::array<scalar, 7> PCSAFT::b0_ = {
    0.7240946941, 2.2382791861, -4.0025849485, -21.003576815,
    26.855641363, 206.55133841, -355.60235612 };
const std::array<scalar, 7> PCSAFT::b1_ = {
    -0.5755498075, 0.6995095521, 3.8925673390, -17.215471648,
    192.67226447, -161.82646165, -165.20769346 };
const std::array<scalar, 7> PCSAFT::b2_ = {
    0.0976883116, -0.2557574982, -9.1558561530, 20.642075974,
    -38.804430052, 93.626774077, -29.666905585 };

namespace { constexpr scalar PI = 3.14159265358979323846; }

PCSAFT::PCSAFT(const DictPtr& dict, const std::vector<Component>& comps)
:   n_(comps.size())
{
    m_.resize(n_); sigma_.resize(n_); epsK_.resize(n_);
    kij_.assign(n_ * n_, 0.0);
    for (std::size_t i = 0; i < n_; ++i)
    {
        const auto& c = comps[i];
        if (!c.hasPcsaft())
            throw std::runtime_error("PCSAFT: component '" + c.name()
                + "' carries no `pcsaft { m; sigma; epsilonK; }` block (or a"
                  " non-positive value) -- PC-SAFT needs the three segment"
                  " parameters, curated from a primary source (Gross &"
                  " Sadowski 2001).");
        m_[i]     = c.pcsaftM();
        sigma_[i] = c.pcsaftSigma() * 1.0e-10;             // Angstrom -> m
        epsK_[i]  = c.pcsaftEpsK();
    }

    // Association roster from the SAME records (facts on the component,
    // never a case list -- the resolver posture).  The scheme name becomes
    // (nDonor, nAcceptor) through siteCounts(), the one map entry per scheme.
    nD_.assign(n_, 0); nA_.assign(n_, 0);
    epsABK_.assign(n_, 0.0); kappaAB_.assign(n_, 0.0); scheme_.assign(n_, "");
    std::string roster;
    for (std::size_t i = 0; i < n_; ++i)
    {
        const auto& c = comps[i];
        if (!c.hasPcsaftAssociation()) continue;
        const auto [nd, na] = siteCounts(c.pcsaftAssocScheme());
        nD_[i] = nd;  nA_[i] = na;
        epsABK_[i]  = c.pcsaftEpsABK();
        kappaAB_[i] = c.pcsaftKappaAB();
        scheme_[i]  = c.pcsaftAssocScheme();
        hasAssoc_ = true;
        roster += (roster.empty() ? "" : ", ") + c.name()
                + " (" + scheme_[i] + ")";
    }
    if (hasAssoc_)
        std::cout << "[pcsaft] associating: " << roster
                  << "; cross: Wolbach-Sandler (eps arithmetic, kappa"
                     " geometric with the sigma^3 correction)\n";
    // Optional k_ij from equationOfState { binaryInteractions ( ... ) } -- the
    // same declarative slot the cubic reads; absent pairs stay 0 (announced).
    std::set<std::pair<std::size_t, std::size_t>> declaredPairs;
    if (dict && dict->found("binaryInteractions"))
        for (const auto& p : dict->lookupDictList("binaryInteractions"))
        {
            const std::string ni = p->lookupWord("i"), nj = p->lookupWord("j");
            std::size_t a = n_, b = n_;
            for (std::size_t k = 0; k < n_; ++k)
            {
                if (comps[k].name() == ni) a = k;
                if (comps[k].name() == nj) b = k;
            }
            if (a == n_ || b == n_) throw std::runtime_error("PCSAFT: binaryInteractions references unknown component '" + (a == n_ ? ni : nj) + "' -- a kij is refused by name, never dropped in silence (C245)");
            if (a == b)
                throw std::runtime_error("PCSAFT: binaryInteractions names '" + ni
                    + "' twice in one pair; a k_ii would change the PURE fluid.");
            if (!declaredPairs.insert({ std::min(a, b), std::max(a, b) }).second)
                throw std::runtime_error("PCSAFT: the pair " + ni + "-" + nj + " is"
                    " declared twice in binaryInteractions; the kij used would depend"
                    " on the order of the declarations.  Keep one.");
            kij_[a*n_+b] = kij_[b*n_+a] = p->lookupScalar("kij");
        }

    // Self-consistency gate (glass-box, every construction -- mirrors
    // PitzerHMW/IF97 verify()): the ideal-gas limit and the residual-Gibbs vs
    // Sum x_i ln phi_i identity MUST hold.  A failure means a sign/index bug in
    // a_res or the fugacity derivative -- REFUSE, never run wrong thermo.
    //  Associating systems echo the full verify block (incl. the site
    //  fractions and the closed-form oracle -- the ratified widened
    //  validation); non-associating systems stay silent here, keeping the
    //  pre-association logs byte-identical.
    const scalar dev = verify(hasAssoc_ ? 3 : 0);
    if (!(dev < 1.0e-6))
        throw std::runtime_error("PCSAFT: self-consistency check FAILED (max"
            " rel deviation " + std::to_string(dev) + " > 1e-6: ideal-gas"
            " limit or residual-Gibbs / Sum x_i lnphi identity) -- the"
            " a_res or fugacity derivative has a bug.");
}

// ---- the ONE physics function: reduced residual Helmholtz a_res/(RT) --------
scalar PCSAFT::aRes(scalar T, scalar rho, const sVector& x) const
{
    // T-dependent segment diameters (GS 4) + the four zeta moments (GS 8)
    std::vector<scalar> d(n_);
    scalar mbar = 0.0;
    scalar z0 = 0, z1 = 0, z2 = 0, z3 = 0;
    for (std::size_t i = 0; i < n_; ++i)
    {
        d[i] = sigma_[i] * (1.0 - 0.12 * std::exp(-3.0 * epsK_[i] / T));
        mbar += x[i] * m_[i];
        const scalar c = (PI / 6.0) * rho * x[i] * m_[i];
        z0 += c;  z1 += c * d[i];  z2 += c * d[i]*d[i];  z3 += c * d[i]*d[i]*d[i];
    }
    const scalar eta = z3;
    const scalar om  = 1.0 - eta;                          // (1 - zeta3)

    // hard-sphere a_hs (GS 9)
    const scalar a_hs = (1.0 / z0) * (
          3.0 * z1 * z2 / om
        + z2*z2*z2 / (z3 * om * om)
        + (z2*z2*z2 / (z3*z3) - z0) * std::log(om) );

    // hard-chain correction: g_hs_ii and the Sum x_i (m_i-1) ln g_ii (GS 3,10)
    scalar a_hc_corr = 0.0;
    for (std::size_t i = 0; i < n_; ++i)
    {
        const scalar dd = d[i] * d[i] / (d[i] + d[i]);     // = d_i/2
        const scalar g = 1.0/om + dd * 3.0*z2/(om*om)
                       + dd*dd * 2.0*z2*z2/(om*om*om);
        a_hc_corr += x[i] * (m_[i] - 1.0) * std::log(g);
    }
    const scalar a_hc = mbar * a_hs - a_hc_corr;

    // dispersion (GS 16): the m-mixed integrals and the two double sums
    std::array<scalar, 7> a{}, b{};
    const scalar f1 = (mbar - 1.0) / mbar;
    const scalar f2 = (mbar - 1.0) / mbar * (mbar - 2.0) / mbar;
    for (int n = 0; n < 7; ++n)
    {
        a[n] = a0_[n] + f1 * a1_[n] + f2 * a2_[n];
        b[n] = b0_[n] + f1 * b1_[n] + f2 * b2_[n];
    }
    scalar I1 = 0, I2 = 0, etap = 1.0;
    for (int n = 0; n < 7; ++n) { I1 += a[n]*etap; I2 += b[n]*etap; etap *= eta; }

    const scalar C1 = 1.0 / ( 1.0
        + mbar*(8.0*eta - 2.0*eta*eta)/std::pow(om,4)
        + (1.0-mbar)*(20.0*eta - 27.0*eta*eta + 12.0*std::pow(eta,3)
                      - 2.0*std::pow(eta,4)) / std::pow(om*(2.0-eta),2) );

    scalar m2es3 = 0, m2e2s3 = 0;
    for (std::size_t i = 0; i < n_; ++i)
        for (std::size_t j = 0; j < n_; ++j)
        {
            const scalar sij = 0.5*(sigma_[i]+sigma_[j]);
            const scalar eij = std::sqrt(epsK_[i]*epsK_[j])
                             * (1.0 - kij_[i*n_+j]);
            const scalar pref = x[i]*x[j]*m_[i]*m_[j]*sij*sij*sij;
            m2es3  += pref * (eij / T);
            m2e2s3 += pref * (eij / T) * (eij / T);
        }
    const scalar a_disp = -2.0*PI*rho*I1*m2es3
                        - PI*rho*mbar*C1*I2*m2e2s3;

    //  Association is a strict ADD-ON: with no associating component the
    //  term is never evaluated and the arithmetic below this line is the
    //  exact pre-association code path (byte-identity by construction).
    if (hasAssoc_)
        return a_hc + a_disp + aAssoc(T, rho, x);
    return a_hc + a_disp;
}

// ---- association scheme map: the ONE place a name becomes site counts -------
std::pair<int, int> PCSAFT::siteCounts(const std::string& scheme)
{
    if (scheme == "2B") return {1, 1};     // one donor + one acceptor (alcohols)
    if (scheme == "4C") return {2, 2};     // two + two (water)
    throw std::runtime_error("PCSAFT: unknown assocScheme '" + scheme
        + "' -- known schemes: 2B (1 donor + 1 acceptor), 4C (2 + 2)."
          "  Adding a scheme is one entry in PCSAFT::siteCounts().");
}

// ---- a_assoc/(NkT): Wertheim TPT1 with equivalent sites per class -----------
scalar PCSAFT::aAssoc(scalar T, scalar rho, const sVector& x,
                      std::vector<scalar>* XDout,
                      std::vector<scalar>* XAout,
                      std::vector<scalar>* DeltaOut) const
{
    // d_i and the zeta2/zeta3 moments feeding g_hs (same formulae as aRes;
    // recomputed locally so this term stays self-contained and add-on).
    std::vector<scalar> d(n_);
    scalar z2 = 0.0, z3 = 0.0;
    for (std::size_t i = 0; i < n_; ++i)
    {
        d[i] = sigma_[i] * (1.0 - 0.12 * std::exp(-3.0 * epsK_[i] / T));
        const scalar c = (PI / 6.0) * rho * x[i] * m_[i];
        z2 += c * d[i]*d[i];  z3 += c * d[i]*d[i]*d[i];
    }
    const scalar om = 1.0 - z3;

    // Association strength Delta_ij between a site on i and a site on j
    // (donor-acceptor only; the equivalent-site model makes it one number
    // per component pair).  sigma_ij^3 convention -- the published kappa^AB
    // were fitted under it (see the header).
    std::vector<scalar> Delta(n_ * n_, 0.0);
    for (std::size_t i = 0; i < n_; ++i)
    {
        if (!nD_[i] && !nA_[i]) continue;
        for (std::size_t j = 0; j < n_; ++j)
        {
            if (!nD_[j] && !nA_[j]) continue;
            const scalar dij = d[i]*d[j] / (d[i] + d[j]);
            const scalar g   = 1.0/om + dij * 3.0*z2/(om*om)
                             + dij*dij * 2.0*z2*z2/(om*om*om);
            const scalar sij = 0.5 * (sigma_[i] + sigma_[j]);
            // Wolbach-Sandler cross rules (self-pair: both reduce to own)
            const scalar eps = 0.5 * (epsABK_[i] + epsABK_[j]);
            const scalar kap = std::sqrt(kappaAB_[i] * kappaAB_[j])
                * std::pow(std::sqrt(sigma_[i]*sigma_[j]) / sij, 3);
            Delta[i*n_+j] = sij*sij*sij * g * kap * std::expm1(eps / T);
        }
    }

    // Damped successive substitution (Jacobi update, blend 1/2) on the site
    // fractions -- monotone on this closure (Michelsen 2006).  Converges to
    // assocTol_ = 1e-14 (two orders below the eta bisection -- the nested-
    // tolerance contract); non-convergence REFUSES, never a partial X.
    std::vector<scalar> XD(n_, 1.0), XA(n_, 1.0);
    bool converged = false;
    for (int it = 0; it < assocMaxIter_ && !converged; ++it)
    {
        converged = true;
        std::vector<scalar> nXD(XD), nXA(XA);
        for (std::size_t i = 0; i < n_; ++i)
        {
            if (!nD_[i] && !nA_[i]) continue;
            scalar sD = 0.0, sA = 0.0;
            for (std::size_t j = 0; j < n_; ++j)
            {
                if (!nD_[j] && !nA_[j]) continue;
                sD += x[j] * nA_[j] * XA[j] * Delta[i*n_+j];  // donors on i bond acceptors on j
                sA += x[j] * nD_[j] * XD[j] * Delta[i*n_+j];
            }
            nXD[i] = 0.5 * (XD[i] + 1.0 / (1.0 + rho * sD));
            nXA[i] = 0.5 * (XA[i] + 1.0 / (1.0 + rho * sA));
            if (std::abs(nXD[i] - XD[i]) > assocTol_
             || std::abs(nXA[i] - XA[i]) > assocTol_) converged = false;
        }
        XD.swap(nXD);  XA.swap(nXA);
    }
    if (!converged)
        throw std::runtime_error("PCSAFT: association site-fraction fixed"
            " point did not converge to 1e-14 in 500 iterations -- the"
            " state is numerically pathological (report it; never run on a"
            " partial X).");

    scalar a = 0.0;
    for (std::size_t i = 0; i < n_; ++i)
    {
        if (!nD_[i] && !nA_[i]) continue;
        a += x[i] * ( nD_[i] * (std::log(XD[i]) - 0.5*XD[i])
                    + nA_[i] * (std::log(XA[i]) - 0.5*XA[i])
                    + 0.5 * (nD_[i] + nA_[i]) );
    }
    if (XDout)    *XDout = XD;
    if (XAout)    *XAout = XA;
    if (DeltaOut) *DeltaOut = Delta;
    return a;
}

// Z = 1 + rho (d(a_res/RT)/d rho)_{T,x} -- central difference of the analytic
// a_res (a transparent, documented numeric derivative; the fully-analytic Z of
// GS App. is a named follow-up).
scalar PCSAFT::daRes_dRho(scalar T, scalar rho, const sVector& x) const
{
    const scalar h = rho * 1.0e-6;
    return (aRes(T, rho + h, x) - aRes(T, rho - h, x)) / (2.0 * h);
}

scalar PCSAFT::Z(scalar T_K, scalar P_Pa, const sVector& y) const
{
    const scalar rho = solveDensity(T_K, P_Pa, y, /*liquidRoot*/false);
    return 1.0 + rho * daRes_dRho(T_K, rho, y);
}

// Bracket + Newton on P(rho) = rho k T (1 + rho d ã/d rho) within eta < etaMax.
scalar PCSAFT::solveDensity(scalar T, scalar P, const sVector& x,
                            bool liquidRoot, bool* pseudo) const
{
    if (pseudo) *pseudo = false;
    // eta = (pi/6) rho Sum x_i m_i d_i^3  ->  rho(eta) inverse factor
    std::vector<scalar> d(n_); scalar s = 0.0;
    for (std::size_t i = 0; i < n_; ++i)
    {
        d[i] = sigma_[i]*(1.0 - 0.12*std::exp(-3.0*epsK_[i]/T));
        s += x[i]*m_[i]*d[i]*d[i]*d[i];
    }
    const scalar rhoOfEta = 6.0 / (PI * s);                // rho = eta * this
    const scalar kT = constant::kB * T;
    auto Pof = [&](scalar eta) {
        const scalar rho = eta * rhoOfEta;
        return rho * kT * (1.0 + rho * daRes_dRho(T, rho, x));
    };
    // scan eta for a sign change of P(eta)-P over the physical domain
    const scalar etaMax = 0.74;                            // closest-packing
    const scalar etaLo = 1.0e-10, etaHi = etaMax;
    const int N = 400;
    std::vector<scalar> es(N + 1), fs(N + 1);
    for (int k = 0; k <= N; ++k)
    {
        es[k] = etaLo + (etaHi-etaLo)*k/N;
        fs[k] = Pof(es[k]) - P;
    }
    std::vector<std::pair<scalar,scalar>> roots;           // (etaLeft, etaRight)
    for (int k = 1; k <= N; ++k)
    {
        if (fs[k-1] == 0.0) roots.push_back({es[k-1], es[k-1]});
        else if (fs[k-1]*fs[k] < 0.0) roots.push_back({es[k-1], es[k]});
    }
    //  TWO ROOTS CLOSER THAN THE GRID (C190 item 12).  Near a spinodal the
    //  vapour (or liquid) root and the unstable one approach each other and can
    //  both fall inside ONE interval: P(eta) - P then has the SAME sign at every
    //  sample around them, no sign change is seen, and the scan reports the
    //  other phase's root as if it were this one (a silent root swap).  Where
    //  three consecutive samples bend (a sample extremum) and carry one sign,
    //  the extremum is located by a golden-section search; if it crosses zero
    //  the pair is added as two brackets.
    for (int k = 1; k < N; ++k)
    {
        const scalar a = fs[k-1], b = fs[k], c = fs[k+1];
        if (a == 0.0 || b == 0.0 || c == 0.0) continue;
        if (!((a > 0.0) == (b > 0.0) && (b > 0.0) == (c > 0.0))) continue;   // a bracket exists
        const bool isMin = (b < a && b < c), isMax = (b > a && b > c);
        if (!isMin && !isMax) continue;
        const scalar sgn = isMin ? 1.0 : -1.0;                // minimise sgn * f
        scalar lo = es[k-1], hi = es[k+1];
        const scalar gr = 0.5 * (std::sqrt(5.0) - 1.0);
        scalar x1 = hi - gr*(hi-lo), x2 = lo + gr*(hi-lo);
        scalar f1 = sgn*(Pof(x1)-P), f2 = sgn*(Pof(x2)-P);
        for (int it = 0; it < 60 && (hi-lo) > 1.0e-13; ++it)
        {
            if (f1 < f2) { hi = x2; x2 = x1; f2 = f1; x1 = hi - gr*(hi-lo); f1 = sgn*(Pof(x1)-P); }
            else         { lo = x1; x1 = x2; f1 = f2; x2 = lo + gr*(hi-lo); f2 = sgn*(Pof(x2)-P); }
        }
        const scalar xe = 0.5*(lo+hi);
        const scalar fe = Pof(xe) - P;
        if ((fe > 0.0) != (a > 0.0))                          // the extremum crossed zero
        {
            roots.push_back({es[k-1], xe});
            roots.push_back({xe, es[k+1]});
        }
    }
    std::sort(roots.begin(), roots.end());
    if (roots.empty())
        throw std::runtime_error("PCSAFT: no physical density root at the"
            " requested (T,P) within eta < 0.74 -- the state is outside the"
            " model domain (not a convergence failure).");
    //  ONE root on an isotherm that has a loop (C545): a P(eta) decrease on
    //  the grid marks the vapour spinodal (local max) and the liquid
    //  spinodal (next local min).  A single root below the max is vapour-like,
    //  above the min liquid-like; asked for the other kind, the density
    //  returned is the other branch's and the caller is told.
    if (pseudo && roots.size() == 1)
    {
        int kMax = -1, kMin = -1;
        for (int k = 1; k <= N; ++k)
        {
            if (kMax < 0 && fs[k] < fs[k-1]) kMax = k - 1;
            else if (kMax >= 0 && kMin < 0 && fs[k] > fs[k-1]) kMin = k - 1;
        }
        if (kMax >= 0 && kMin >= 0)
        {
            const scalar r = roots[0].first;
            const bool vapourLike = r < es[kMax];
            const bool liquidLike = r > es[kMin];
            *pseudo = liquidRoot ? vapourLike : liquidLike;
        }
    }
    // vapour = lowest-eta bracket, liquid = highest-eta bracket
    auto br = liquidRoot ? roots.back() : roots.front();
    scalar lo = br.first, hi = br.second;
    for (int it = 0; it < 200; ++it)                       // bisection, RELATIVE stop
    {
        const scalar mid = 0.5*(lo+hi);
        const scalar f = Pof(mid) - P;
        if (std::abs(hi-lo) <= 1.0e-10 * mid) { lo = hi = mid; break; }
        if ((Pof(lo)-P)*f <= 0.0) hi = mid; else lo = mid;
    }
    return polishDensity(T, P, x, 0.5*(lo+hi)*rhoOfEta, br.first*rhoOfEta, br.second*rhoOfEta);
}

// CONTRACT: the Z/molarVolume/H_residual/S_residual family reports ONE
// coherent state -- the VAPOUR root (same as the cubics; ThermoPackage feeds
// H_residual to the VAPOUR enthalpy).  The liquid root is the explicitly
// labelled molarVolumeLiquid below -- never a silent root swap.
scalar PCSAFT::molarVolume(scalar T_K, scalar P_Pa, const sVector& y) const
{
    const scalar rho = solveDensity(T_K, P_Pa, y, /*liquidRoot*/false);
    return constant::Na / rho;                            // m^3 / mol
}

bool PCSAFT::vapourRootIsPseudo(scalar T_K, scalar P_Pa, const sVector& y) const
{
    bool p = false;
    solveDensity(T_K, P_Pa, y, /*liquidRoot*/false, &p);
    return p;
}

bool PCSAFT::liquidRootIsPseudo(scalar T_K, scalar P_Pa, const sVector& y) const
{
    bool p = false;
    solveDensity(T_K, P_Pa, y, /*liquidRoot*/true, &p);
    return p;
}

scalar PCSAFT::molarVolumeLiquid(scalar T_K, scalar P_Pa, const sVector& y) const
{
    const scalar rho = solveDensity(T_K, P_Pa, y, /*liquidRoot*/true);
    return constant::Na / rho;                            // m^3 / mol
}

// ln phi_i = mu_res_i/RT - ln Z, with mu_res_i/RT = [d(n ã)/d n_i]_{T,V} got by
// a central numeric derivative in mole number at FIXED total volume (so rho and
// x both move) -- exact-consistent with the analytic a_res.  The step hRel is
// the production 1e-6 by default; verify() sweeps hRel/10 and 10*hRel to
// confirm the value sits on the central-difference plateau (O(h^2) truncation
// vs O(eps/h) round-off balance).
sVector PCSAFT::lnPhiAt(scalar T, scalar /*P*/, scalar rho, const sVector& x,
                        scalar hRel) const
{
    //  P is UNUSED and stays in the signature on purpose: this overload's
    //  caller has already solved the density from (T, P), and rho is the
    //  state variable the residual Helmholtz derivatives are taken in.  The
    //  parameter documents which (T, P) the rho belongs to; naming it out
    //  says that without pretending it is read.
    const scalar Zc = 1.0 + rho * daRes_dRho(T, rho, x);
    // total moles N and volume V held: pick N=1 => V = N/rho_molar; rho here is
    // number density, work per-molecule consistently.
    scalar ntot = 0.0; for (auto xi : x) ntot += xi;       // = 1
    const scalar V = ntot / rho;                           // "volume" (molecule)
    auto nAtilde = [&](const sVector& nn) {
        scalar N = 0.0; for (auto v : nn) N += v;
        sVector xx(n_); for (std::size_t i=0;i<n_;++i) xx[i]=nn[i]/N;
        return N * aRes(T, N / V, xx);                     // rho' = N/V
    };
    //  THE STEP IS A SHARE OF THE TOTAL, NOT OF THE COMPONENT (2026-10-26,
    //  DEV.md 4c C173).  n*a_res carries no ln n_i term (the ideal part,
    //  which does, is not differenced), so it is smooth in n_i on the scale
    //  of the TOTAL N, and a step relative to n_i itself only shrinks the
    //  difference of two O(1) energies toward round-off: at x_i = 1e-9 the
    //  step was 1e-15 and ln phi of a trace nHexane in liquid propane came
    //  out 3.7x off the derivative of this same a_res (and different again
    //  at x_i = 0).  A MINOR component (n_i < 1 % of N) now steps
    //  100 hRel N: the association fixed point converges each a_res to
    //  ~1e-11, which a smaller step would amplify (measured: 1e-5 in ln phi
    //  of ethanol at infinite dilution in water at 10 hRel N); the O(h^2)
    //  truncation at 1e-4 is ~1e-8.  One whose own amount is below that
    //  step takes the second-order FORWARD difference, so no mole number is
    //  ever made negative.  A major component keeps hRel n_i, bit for bit,
    //  so every answer that never carried a minor component is unchanged.
    //  Gate: check_pcsaft_association arm (d).
    sVector n0(x);
    sVector out(n_);
    scalar f0 = 0.0;
    bool   haveF0 = false;
    for (std::size_t i = 0; i < n_; ++i)
    {
        const scalar h = (n0[i] >= 1.0e-2 * ntot) ? hRel * n0[i]
                                                  : 100.0 * hRel * ntot;
        scalar mu_res;
        if (n0[i] >= h)
        {
            sVector np(n0), nm(n0); np[i]+=h; nm[i]-=h;
            mu_res = (nAtilde(np) - nAtilde(nm)) / (2.0*h);
        }
        else
        {
            if (!haveF0) { f0 = nAtilde(n0); haveF0 = true; }
            sVector n1(n0), n2(n0); n1[i]+=h; n2[i]+=2.0*h;
            mu_res = (-3.0*f0 + 4.0*nAtilde(n1) - nAtilde(n2)) / (2.0*h);
        }
        out[i] = mu_res - std::log(Zc);
    }
    return out;
}

sVector PCSAFT::phi(scalar T_K, scalar P_Pa, const sVector& y) const
{
    const scalar rho = solveDensity(T_K, P_Pa, y, false);
    const sVector lp = lnPhiAt(T_K, P_Pa, rho, y);
    sVector out(n_); for (std::size_t i=0;i<n_;++i) out[i]=std::exp(lp[i]);
    return out;
}

sVector PCSAFT::phiLiquid(scalar T_K, scalar P_Pa, const sVector& y) const
{
    const scalar rho = solveDensity(T_K, P_Pa, y, true);
    const sVector lp = lnPhiAt(T_K, P_Pa, rho, y);
    sVector out(n_); for (std::size_t i=0;i<n_;++i) out[i]=std::exp(lp[i]);
    return out;
}

scalar PCSAFT::H_residualAt(scalar T_K, scalar P_Pa, const sVector& y, bool liquid) const
{
    // H^res = -R T^2 (d(a_res/RT)/dT)_{rho,x} * ... plus (Z-1) RT.  Use the
    // total-T derivative of a_res at fixed rho: H^res/RT = -T (dã/dT)_rho + (Z-1)
    // At the root named: the vapour root for the family contract
    // (ThermoPackage's vapour enthalpy), the liquid root for H_residualLiquid (C410).
    const scalar rho = solveDensity(T_K, P_Pa, y, liquid);
    const scalar hT = T_K * 1.0e-6;
    const scalar dadT = (aRes(T_K+hT, rho, y) - aRes(T_K-hT, rho, y)) / (2.0*hT);
    const scalar Zc = 1.0 + rho * daRes_dRho(T_K, rho, y);
    return constant::R * T_K * ( -T_K * dadT + (Zc - 1.0) );
}

scalar PCSAFT::S_residualAt(scalar T_K, scalar P_Pa, const sVector& y, bool liquid) const
{
    const scalar rho = solveDensity(T_K, P_Pa, y, liquid);   // the root named (C410)
    const scalar hT = T_K * 1.0e-6;
    const scalar aR = aRes(T_K, rho, y);
    const scalar dadT = (aRes(T_K+hT, rho, y) - aRes(T_K-hT, rho, y)) / (2.0*hT);
    //  THE (T, P) DEPARTURE, NOT THE (T, rho) RESIDUAL (2026-10-25, DEV.md
    //  4c C150 R08).  -T (dã/dT)_rho - ã is the residual against the ideal
    //  gas at the SAME DENSITY; ThermoPackage::S_real adds this value to
    //  S_ig(T, P), the ideal gas at the same PRESSURE, so the conversion
    //  s_dep(T, P) = s_res(T, rho) + R ln Z is required (P = Z rho R T: the
    //  ideal gas at (T, P) has density rho Z, and its entropy differs by
    //  R ln Z).  SRK and PR return the departure (Sandler eq. 6.4-31's
    //  R ln(Z - B)); this line used to omit the term, which
    //  docs/design/entropy-glass-box-trace.md §6 recorded as an open
    //  divergence.  check_departure_convention holds all three to
    //  (dH_R/dT)_P = T (dS_R/dT)_P and (dG_R/dP)_T = v - RT/P.
    const scalar Zc = 1.0 + rho * daRes_dRho(T_K, rho, y);
    return constant::R * ( -T_K * dadT - aR + std::log(Zc) );
}

scalar PCSAFT::H_residual(scalar T_K, scalar P_Pa, const sVector& y) const
{
    return H_residualAt(T_K, P_Pa, y, false);
}

scalar PCSAFT::S_residual(scalar T_K, scalar P_Pa, const sVector& y) const
{
    return S_residualAt(T_K, P_Pa, y, false);
}

// The LIQUID root's departures (C410): the same expressions at the high-eta root.
scalar PCSAFT::H_residualLiquid(scalar T_K, scalar P_Pa, const sVector& y) const
{
    return H_residualAt(T_K, P_Pa, y, true);
}

scalar PCSAFT::S_residualLiquid(scalar T_K, scalar P_Pa, const sVector& y) const
{
    return S_residualAt(T_K, P_Pa, y, true);
}

scalar PCSAFT::verify(int verbosity) const
{
    // an equimolar mix (or the single component) at a mild liquid state
    sVector x(n_, 1.0 / n_);
    const scalar T = 298.15;
    scalar maxDev = 0.0;

    // (1) ideal-gas limit: a_res -> 0 as rho -> 0
    const scalar aIdeal = aRes(T, 1.0e10, x);       // rho ~ near-ideal gas
    maxDev = std::max(maxDev, std::abs(aIdeal));

    // (2) Gibbs-Duhem on ln phi at a resolved liquid state: Sum x_i dlnphi_i/dx
    //     -> here the simpler integral test Sum x_i (mu_res_i) internal check:
    //     recompute mu via lnPhiAt and confirm Sum x_i lnphi consistency vs the
    //     bulk residual Gibbs g_res/RT = a_res + (Z-1) - ln Z.
    const scalar P = 1.0e5;
    //  THE STATE CHECKS RUN ON SOME ROOT, NEVER ON NONE (C245 slice 4).  They
    //  ran on the root at (298.15 K, 1 bar) only, and a mixture whose density
    //  solve found no root there SKIPPED them -- the check that refuses a
    //  sign or index bug in a_res passed by not running.  The vapour root of
    //  the dilute state (0.01 bar, where an ideal-gas-like root always exists)
    //  is checked instead, and said; if even that does not resolve, the
    //  construction refuses (maxDev = 1) rather than pass unverified.
    scalar rhoChecked = -1.0;
    try { rhoChecked = solveDensity(T, P, x, true); }
    catch (const std::exception& e)
    {
        if (verbosity >= 3)
            std::cout << "  [PCSAFT verify] no root at 1 bar (" << e.what()
                      << "); the state checks run on the dilute vapour root"
                         " (0.01 bar)\n";
        try { rhoChecked = solveDensity(T, 1.0e3, x, false); }
        catch (const std::exception&) { maxDev = std::max(maxDev, scalar(1)); }
    }
    try {
        if (rhoChecked < 0.0)
            throw std::runtime_error("no density root at 1 bar nor 0.01 bar");
        const scalar rho = rhoChecked;
        const scalar Zc = 1.0 + rho * daRes_dRho(T, rho, x);
        const scalar aR = aRes(T, rho, x);
        const scalar gRes = aR + (Zc - 1.0) - std::log(Zc);   // molar residual G/RT
        const sVector lp = lnPhiAt(T, P, rho, x);
        scalar sum = 0.0; for (std::size_t i=0;i<n_;++i) sum += x[i]*lp[i];
        const scalar dev = std::abs(sum - gRes)
                         / (std::abs(gRes) + 1.0e-12);
        maxDev = std::max(maxDev, dev);

        // (3) STEP CONVERGENCE of the numeric lnphi derivative (Codex gate):
        //     the production step h_rel = 1e-6 must sit on the central-
        //     difference plateau -- lnphi recomputed at h/10 and 10h must
        //     agree with it.  A parameter set for which the derivative has
        //     not converged at the production step is refused.
        const sVector lpFine   = lnPhiAt(T, P, rho, x, 1.0e-7);
        const sVector lpCoarse = lnPhiAt(T, P, rho, x, 1.0e-5);
        scalar stepDev = 0.0;
        for (std::size_t i = 0; i < n_; ++i)
            stepDev = std::max(stepDev,
                std::max(std::abs(lp[i] - lpFine[i]),
                         std::abs(lp[i] - lpCoarse[i])));
        maxDev = std::max(maxDev, stepDev);

        // (3b) THE TRACE LIMIT (C173): each component at x_i = 1e-10 and at
        //      exactly 0 in the same liquid -- ln phi_i must be continuous
        //      into infinite dilution, and agree with the step ten times
        //      smaller.  (Not ten times LARGER: for a strongly associating
        //      trace -- ethanol in water -- 1e-3 is already off the plateau.)
        //      The equimolar test above cannot see a step that collapses with
        //      x_i; this one is where it did.
        if (n_ >= 2)
            for (std::size_t i = 0; i < n_; ++i)
            {
                sVector xt(n_, 1.0 / static_cast<scalar>(n_ - 1));
                xt[i] = 0.0;
                sVector xs(xt);
                xs[i] = 1.0e-10;
                for (std::size_t k = 0; k < n_; ++k)
                    if (k != i) xs[k] *= (1.0 - 1.0e-10);
                try
                {
                    //  ONE density for both: the two compositions differ by
                    //  1e-10, and a second density solve would add its own
                    //  round-off to ln Z, which is not what is tested here.
                    const scalar r0 = solveDensity(T, P, xt, true);
                    const scalar rs = r0;
                    const scalar l0 = lnPhiAt(T, P, r0, xt)[i];
                    const scalar ls = lnPhiAt(T, P, rs, xs)[i];
                    const scalar lf = lnPhiAt(T, P, rs, xs, 1.0e-7)[i];
                    const scalar d  = std::max(std::abs(ls - l0),
                                               std::abs(ls - lf));
                    //  Held to 1e-4 in ln phi (0.01 % in phi): the
                    //  association fixed point's own noise at infinite
                    //  dilution sits below it, the step that collapsed
                    //  with x_i was O(1) above it.  Scaled into maxDev's
                    //  1e-6 by the factor 1e-2.
                    maxDev = std::max(maxDev, 1.0e-2 * d);
                    if (verbosity >= 4)      // not echoed by the constructor
                        std::cout << "  [PCSAFT verify] trace component " << i
                                  << ": ln phi at x = 1e-10 " << ls
                                  << ", at x = 0 " << l0 << ", at h/10 " << lf
                                  << "\n";
                }
                catch (const std::exception&) {}   // no liquid root there
            }
        if (verbosity >= 3)
            std::cout << "  [PCSAFT verify] ideal-limit a_res=" << aIdeal
                      << "; Sum x_i lnphi vs g_res/RT rel dev " << dev
                      << "; lnphi step-convergence (h_rel 1e-7..1e-5) max |dlnphi| "
                      << stepDev << "\n";
    } catch (const std::exception& e) {
        if (verbosity >= 3)
            std::cout << "  [PCSAFT verify] state solve skipped: "
                      << e.what() << "\n";
    }

    // (4) ASSOCIATION oracle (ratified amendment 3): for each associating
    //     component AS A PURE FLUID at (298.15 K, 1 bar, liquid root), the
    //     ITERATIVE site fraction must equal the CLOSED-FORM solution -- for
    //     nD = nA the symmetric closure X = XD = XA collapses to
    //     rho n Delta X^2 + X - 1 = 0, X = (-1 + sqrt(1 + 4 rho n Delta)) /
    //     (2 rho n Delta) -- the internal oracle the fixed point is tested
    //     against.  The site fractions and the a_assoc share are echoed.
    if (hasAssoc_)
    {
        for (std::size_t i = 0; i < n_; ++i)
        {
            if (!nD_[i] && !nA_[i]) continue;
            sVector xi(n_, 0.0);  xi[i] = 1.0;
            try
            {
                const scalar rho = solveDensity(T, 1.0e5, xi, true);
                std::vector<scalar> XD, XA, Delta;
                const scalar aA = aAssoc(T, rho, xi, &XD, &XA, &Delta);
                scalar oracleDev = 0.0;
                if (nD_[i] == nA_[i])
                {
                    // Same Delta, INDEPENDENT solution path: for the pure
                    // symmetric fluid the closure X = 1/(1 + rho n X Delta)
                    // is the quadratic rho n Delta X^2 + X - 1 = 0 -- solve
                    // it in closed form and the damped iteration must have
                    // landed on the same root.
                    const scalar rnD =
                        rho * nA_[i] * Delta[i*n_+i];
                    const scalar Xclosed =
                        (-1.0 + std::sqrt(1.0 + 4.0*rnD)) / (2.0*rnD);
                    oracleDev = std::max(std::abs(XD[i] - Xclosed),
                                         std::abs(XA[i] - Xclosed));
                    maxDev = std::max(maxDev, oracleDev);
                }
                if (verbosity >= 3)
                    std::cout << "  [PCSAFT verify] assoc pure component " << i
                              << " (" << scheme_[i] << "): rho_liq " << rho
                              << " /m3, X^D " << XD[i] << ", X^A " << XA[i]
                              << ", a_assoc " << aA
                              << ", closed-form-vs-iterative dev "
                              << oracleDev << "\n";
            }
            catch (const std::exception& e)
            {
                if (verbosity >= 3)
                    std::cout << "  [PCSAFT verify] assoc oracle skipped for"
                                 " component " << i << ": " << e.what() << "\n";
            }
        }
    }
    return maxDev;
}

// Newton in ln rho on g = ln[P(rho)/P], from the bisected root, inside the
// bracket (header).  dg/dln rho by a central difference of the same P(rho).
scalar PCSAFT::polishDensity(scalar T, scalar P, const sVector& x, scalar rho,
                             scalar rhoLo, scalar rhoHi) const
{
    const scalar kT = constant::kB * T;
    auto g = [&](scalar r) {
        const scalar Pr = r * kT * (1.0 + r * daRes_dRho(T, r, x));
        return (Pr > 0.0) ? std::log(Pr / P) : -1.0e300;
    };
    scalar gr = g(rho);
    for (int k = 0; k < 3 && std::isfinite(gr) && std::abs(gr) > 1.0e-14; ++k)
    {
        const scalar h = 1.0e-5;
        const scalar dg = (g(rho * std::exp(h)) - g(rho * std::exp(-h))) / (2.0 * h);
        if (!(std::abs(dg) > 0.0) || !std::isfinite(dg)) break;
        const scalar rn = rho * std::exp(-gr / dg);
        if (!(rn >= std::min(rhoLo, rhoHi) && rn <= std::max(rhoLo, rhoHi))) break;
        const scalar gn = g(rn);
        if (!(std::abs(gn) < std::abs(gr))) break;
        rho = rn;
        gr = gn;
    }
    return rho;
}

// ---- ANALYTIC d ln phi (C545 slice S3) --------------------------------------
//  Phi(T, r_i) = rho a_res/(NkT), r_i = rho x_i.  Phi depends on the r_i only
//  through seven scalars u = (zeta0, zeta1, zeta2, zeta3, rho, A1, A2), each
//  linear (zeta_k, rho) or quadratic (A1, A2) in r, plus the hard-chain sum;
//  with the kernel Psi(u) the gradient and Hessian are
//      Phi_i  = Psi_a u_a,i
//      Phi_ij = u_a,i Psi_ab u_b,j + Psi_a u_a,ij
//  (Theory Guide sec:pcsaftPhiDerivatives, equations P1-P3).
namespace
{
//  g_hs(zeta2, zeta3, delta) of GS 10 and its partials (hard chain).
struct GHs
{
    scalar g, g2, g3, gd, g22, g23, g33, g2d, g3d;
};

GHs gHs(scalar z2, scalar z3, scalar dl)
{
    const scalar om = 1.0 - z3;
    const scalar t = dl * z2;
    const scalar g = 1.0/om + 3.0*t/(om*om) + 2.0*t*t/(om*om*om);
    const scalar gt  = 3.0/(om*om) + 4.0*t/(om*om*om);
    const scalar gtt = 4.0/(om*om*om);
    GHs o;
    o.g   = g;
    o.g3  = 1.0/(om*om) + 6.0*t/(om*om*om) + 6.0*t*t/(om*om*om*om);
    o.g33 = 2.0/(om*om*om) + 18.0*t/(om*om*om*om)
          + 24.0*t*t/(om*om*om*om*om);
    const scalar gt3 = 6.0/(om*om*om) + 12.0*t/(om*om*om*om);
    o.g2  = gt * dl;
    o.gd  = gt * z2;
    o.g22 = gtt * dl * dl;
    o.g23 = gt3 * dl;
    o.g2d = gtt * dl * z2 + gt;
    o.g3d = gt3 * z2;
    return o;
}

using Arr6 = std::array<scalar, 6>;      // (v, d_eta, d_m, d_eta_eta, d_eta_m, d_m_m)
using Arr7 = std::array<scalar, 7>;

Arr6 prodRule(const Arr6& a, const Arr6& b)
{
    return { a[0]*b[0], a[1]*b[0] + a[0]*b[1], a[2]*b[0] + a[0]*b[2],
             a[3]*b[0] + 2.0*a[1]*b[1] + a[0]*b[3],
             a[4]*b[0] + a[1]*b[2] + a[2]*b[1] + a[0]*b[4],
             a[5]*b[0] + 2.0*a[2]*b[2] + a[0]*b[5] };
}
} // namespace

void PCSAFT::helmholtzDensity(scalar T, const sVector& r, int order,
                              HelmholtzDensity& out) const
{
    const std::size_t n = n_;
    const scalar c6 = 6.0 / PI;

    // segment diameters, d d/dT, and the zeta gradients (GS 4, 8)
    sVector d(n), dp(n);
    std::array<sVector, 4> Zi, ZiT;
    for (int k = 0; k < 4; ++k) { Zi[k].assign(n, 0.0); ZiT[k].assign(n, 0.0); }
    for (std::size_t i = 0; i < n; ++i)
    {
        const scalar ex = std::exp(-3.0 * epsK_[i] / T);
        d[i]  = sigma_[i] * (1.0 - 0.12 * ex);
        dp[i] = -0.12 * sigma_[i] * ex * 3.0 * epsK_[i] / (T * T);
        scalar dk = 1.0;                                  // d^k
        for (int k = 0; k < 4; ++k)
        {
            Zi[k][i] = (PI / 6.0) * m_[i] * dk;
            if (k > 0)
                ZiT[k][i] = (PI / 6.0) * m_[i] * k * (dk / d[i]) * dp[i];
            dk *= d[i];
        }
    }
    std::array<scalar, 4> z{}, zT{};
    scalar rho = 0.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        rho += r[i];
        for (int k = 0; k < 4; ++k) { z[k] += Zi[k][i]*r[i]; zT[k] += ZiT[k][i]*r[i]; }
    }

    // dispersion double sums: P1_ij = m_i m_j sigma_ij^3 eps_ij/T, P2 with (eps/T)^2
    sVector P1(n*n), P2(n*n), A1i(n, 0.0), A2i(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = 0; j < n; ++j)
        {
            const scalar sij = 0.5 * (sigma_[i] + sigma_[j]);
            const scalar eij = std::sqrt(epsK_[i]*epsK_[j]) * (1.0 - kij_[i*n+j]);
            const scalar mm = m_[i]*m_[j]*sij*sij*sij;
            P1[i*n+j] = mm * eij / T;
            P2[i*n+j] = mm * (eij / T) * (eij / T);
            A1i[i] += 2.0 * P1[i*n+j] * r[j];
            A2i[i] += 2.0 * P2[i*n+j] * r[j];
        }
    scalar A1 = 0.0, A2 = 0.0;
    for (std::size_t i = 0; i < n; ++i) { A1 += 0.5*r[i]*A1i[i]; A2 += 0.5*r[i]*A2i[i]; }

    const scalar z0 = z[0], z1 = z[1], z2 = z[2], z3 = z[3];
    const scalar om = 1.0 - z3;
    const scalar lo = std::log(om);

    // ---- kernel Psi(u): gradient Pu (7) and Hessian Puu (7x7) ----
    std::array<scalar, 7> Pu{};
    std::array<Arr7, 7> Puu{};
    for (auto& row : Puu) row.fill(0.0);

    // (P1) hard sphere (6/pi) S(zeta)
    const scalar S = 3.0*z1*z2/om + z2*z2*z2/(z3*om*om)
                   + (z2*z2*z2/(z3*z3) - z0) * lo;
    const scalar w1 = -1.0/(z3*z3*om*om) + 2.0/(z3*om*om*om);
    const scalar w2 = 2.0/(z3*z3*z3*om*om) - 4.0/(z3*z3*om*om*om)
                    + 6.0/(z3*om*om*om*om);
    Pu[0] = c6 * (-lo);
    Pu[1] = c6 * 3.0*z2/om;
    Pu[2] = c6 * (3.0*z1/om + 3.0*z2*z2/(z3*om*om) + 3.0*z2*z2*lo/(z3*z3));
    Pu[3] = c6 * (3.0*z1*z2/(om*om) + z2*z2*z2*w1
                  - 2.0*z2*z2*z2*lo/(z3*z3*z3) - (z2*z2*z2/(z3*z3) - z0)/om);
    if (order >= 2)
    {
        scalar H[4][4] = {};
        H[0][3] = 1.0/om;
        H[1][2] = 3.0/om;
        H[1][3] = 3.0*z2/(om*om);
        H[2][2] = 6.0*z2/(z3*om*om) + 6.0*z2*lo/(z3*z3);
        H[2][3] = 3.0*z1/(om*om) + 3.0*z2*z2*w1
                + 3.0*z2*z2*(-2.0*lo/(z3*z3*z3) - 1.0/(z3*z3*om));
        H[3][3] = 6.0*z1*z2/(om*om*om) + z2*z2*z2*w2
                + 6.0*z2*z2*z2*lo/(z3*z3*z3*z3)
                + 4.0*z2*z2*z2/(z3*z3*z3*om) - (z2*z2*z2/(z3*z3) - z0)/(om*om);
        for (int a = 0; a < 4; ++a)
            for (int b = 0; b < 4; ++b)
                Puu[a][b] += c6 * ((a <= b) ? H[a][b] : H[b][a]);
    }

    // (P2) dispersion -2 pi A1 I1(eta, mbar) - pi A2 mbar C1 I2
    const scalar eta = z3;
    const scalar mb = c6 * z0 / rho;
    const scalar f1 = (mb - 1.0)/mb, f1p = 1.0/(mb*mb), f1pp = -2.0/(mb*mb*mb);
    const scalar f2 = 1.0 - 3.0/mb + 2.0/(mb*mb);
    const scalar f2p = 3.0/(mb*mb) - 4.0/(mb*mb*mb);
    const scalar f2pp = -6.0/(mb*mb*mb) + 12.0/(mb*mb*mb*mb);
    Arr7 e0{}, e1{}, e2{};
    for (int k = 0; k < 7; ++k)
    {
        e0[k] = std::pow(eta, k);
        e1[k] = (k >= 1) ? k * std::pow(eta, k - 1) : 0.0;
        e2[k] = (k >= 2) ? k * (k - 1) * std::pow(eta, k - 2) : 0.0;
    }
    auto poly = [&](const std::array<scalar, 7>& c0, const std::array<scalar, 7>& c1,
                    const std::array<scalar, 7>& c2) -> Arr6
    {
        Arr6 o{};
        for (int k = 0; k < 7; ++k)
        {
            const scalar a   = c0[k] + f1*c1[k] + f2*c2[k];
            const scalar ap  = f1p*c1[k] + f2p*c2[k];
            const scalar app = f1pp*c1[k] + f2pp*c2[k];
            o[0] += a*e0[k];   o[1] += a*e1[k];  o[2] += ap*e0[k];
            o[3] += a*e2[k];   o[4] += ap*e1[k]; o[5] += app*e0[k];
        }
        return o;
    };
    const Arr6 I1 = poly(a0_, a1_, a2_);
    const Arr6 I2 = poly(b0_, b1_, b2_);
    const scalar om2 = om*om, om4 = om2*om2;
    const scalar pn  = 8.0*eta - 2.0*eta*eta, pn1 = 8.0 - 4.0*eta, pn2 = -4.0;
    const scalar pp  = pn/om4;
    const scalar p1  = pn1/om4 + 4.0*pn/(om4*om);
    const scalar p2  = pn2/om4 + 8.0*pn1/(om4*om) + 20.0*pn/(om4*om2);
    const scalar qn  = 20.0*eta - 27.0*eta*eta + 12.0*eta*eta*eta - 2.0*eta*eta*eta*eta;
    const scalar qn1 = 20.0 - 54.0*eta + 36.0*eta*eta - 8.0*eta*eta*eta;
    const scalar qn2 = -54.0 + 72.0*eta - 24.0*eta*eta;
    const scalar rr  = 2.0 - 3.0*eta + eta*eta, rr1 = -3.0 + 2.0*eta, rr2 = 2.0;
    const scalar qq  = qn/(rr*rr);
    const scalar q1  = qn1/(rr*rr) - 2.0*qn*rr1/(rr*rr*rr);
    const scalar q2  = qn2/(rr*rr) - 4.0*qn1*rr1/(rr*rr*rr)
                     - 2.0*qn*rr2/(rr*rr*rr) + 6.0*qn*rr1*rr1/(rr*rr*rr*rr);
    const scalar D   = 1.0 + mb*pp + (1.0 - mb)*qq;
    const scalar De  = mb*p1 + (1.0 - mb)*q1, Dm = pp - qq;
    const scalar Dee = mb*p2 + (1.0 - mb)*q2, Dem = p1 - q1;
    const Arr6 C = { 1.0/D, -De/(D*D), -Dm/(D*D),
                     2.0*De*De/(D*D*D) - Dee/(D*D),
                     2.0*De*Dm/(D*D*D) - Dem/(D*D),
                     2.0*Dm*Dm/(D*D*D) };
    const Arr6 K = prodRule(C, I2);
    const Arr6 K2 = { mb*K[0], mb*K[1], K[0] + mb*K[2], mb*K[3],
                      K[1] + mb*K[4], 2.0*K[2] + mb*K[5] };
    // lift (eta, mbar) -> (zeta0, zeta3, rho): gradient and symmetric Hessian
    auto lift = [&](const Arr6& G, std::array<scalar, 3>& g,
                    scalar Hh[3][3])
    {
        const scalar m0 = c6/rho, mr = -mb/rho;
        g = { G[2]*m0, G[1], G[2]*mr };
        scalar h[3][3] = {};
        h[0][0] = G[5]*m0*m0;
        h[0][1] = G[4]*m0;
        h[0][2] = G[5]*m0*mr - G[2]*c6/(rho*rho);
        h[1][1] = G[3];
        h[1][2] = G[4]*mr;
        h[2][2] = G[5]*mr*mr + 2.0*G[2]*mb/(rho*rho);
        for (int a = 0; a < 3; ++a)
            for (int b = 0; b < 3; ++b)
                Hh[a][b] = (a <= b) ? h[a][b] : h[b][a];
    };
    std::array<scalar, 3> g1, g2;
    scalar H1[3][3], H2[3][3];
    lift(I1, g1, H1);
    lift(K2, g2, H2);
    const int ix[3] = { 0, 3, 4 };
    for (int a = 0; a < 3; ++a)
        Pu[ix[a]] += -2.0*PI*A1*g1[a] - PI*A2*g2[a];
    Pu[5] = -2.0*PI*I1[0];
    Pu[6] = -PI*K2[0];
    const scalar Psi = c6*S - 2.0*PI*A1*I1[0] - PI*A2*K2[0];

    // gradients of u with respect to r_i
    std::array<sVector, 7> Ui;
    for (int k = 0; k < 4; ++k) Ui[k] = Zi[k];
    Ui[4].assign(n, 1.0);
    Ui[5] = A1i;
    Ui[6] = A2i;

    // (P3) hard chain: sum_i r_i (1 - m_i) ln g_ii(zeta2, zeta3, d_i/2)
    sVector L(n), L2(n), L3(n), Ld(n), ci(n);
    std::vector<GHs> gg(n);
    scalar Phi = Psi;
    for (std::size_t i = 0; i < n; ++i)
    {
        gg[i] = gHs(z2, z3, d[i]/2.0);
        L[i]  = std::log(gg[i].g);
        L2[i] = gg[i].g2/gg[i].g;
        L3[i] = gg[i].g3/gg[i].g;
        Ld[i] = gg[i].gd/gg[i].g;
        ci[i] = r[i]*(1.0 - m_[i]);
        Phi  += ci[i]*L[i];
    }
    scalar cL2 = 0.0, cL3 = 0.0;
    for (std::size_t i = 0; i < n; ++i) { cL2 += ci[i]*L2[i]; cL3 += ci[i]*L3[i]; }
    out.Phi = Phi;
    out.Phi_i.assign(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        scalar v = 0.0;
        for (int a = 0; a < 7; ++a) v += Pu[a]*Ui[a][i];
        out.Phi_i[i] = v + (1.0 - m_[i])*L[i] + cL2*Zi[2][i] + cL3*Zi[3][i];
    }
    if (order < 2)
    {
        if (hasAssoc_) assocDensity(T, r, 1, d, dp, z, zT, Zi, ZiT, out);
        return;
    }

    // ---- second order: Phi_ij, Phi_T, Phi_iT ----
    for (int a = 0; a < 3; ++a)
        for (int b = 0; b < 3; ++b)
            Puu[ix[a]][ix[b]] += -2.0*PI*A1*H1[a][b] - PI*A2*H2[a][b];
    for (int a = 0; a < 3; ++a)
    {
        Puu[5][ix[a]] += -2.0*PI*g1[a];  Puu[ix[a]][5] += -2.0*PI*g1[a];
        Puu[6][ix[a]] += -PI*g2[a];      Puu[ix[a]][6] += -PI*g2[a];
    }
    Arr7 UT{};
    for (int k = 0; k < 4; ++k) UT[k] = zT[k];
    UT[5] = -A1/T;  UT[6] = -2.0*A2/T;
    std::array<sVector, 7> UiT;
    for (int k = 0; k < 4; ++k) UiT[k] = ZiT[k];
    for (int k = 4; k < 7; ++k) UiT[k].assign(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        UiT[5][i] = -A1i[i]/T;
        UiT[6][i] = -2.0*A2i[i]/T;
    }
    // W[a][j] = sum_b Puu[a][b] Ui[b][j];  PuuUT[a] = sum_b Puu[a][b] UT[b]
    std::array<sVector, 7> W;
    Arr7 PuuUT{};
    for (int a = 0; a < 7; ++a)
    {
        W[a].assign(n, 0.0);
        for (int b = 0; b < 7; ++b)
        {
            PuuUT[a] += Puu[a][b]*UT[b];
            for (std::size_t j = 0; j < n; ++j) W[a][j] += Puu[a][b]*Ui[b][j];
        }
    }
    out.Phi_ij.assign(n*n, 0.0);
    out.Phi_iT.assign(n, 0.0);
    out.Phi_T = 0.0;
    for (int a = 0; a < 7; ++a) out.Phi_T += Pu[a]*UT[a];
    for (std::size_t i = 0; i < n; ++i)
    {
        for (std::size_t j = 0; j < n; ++j)
        {
            scalar v = 0.0;
            for (int a = 0; a < 7; ++a) v += Ui[a][i]*W[a][j];
            out.Phi_ij[i*n+j] = v + Pu[5]*2.0*P1[i*n+j] + Pu[6]*2.0*P2[i*n+j];
        }
        scalar v = 0.0;
        for (int a = 0; a < 7; ++a) v += Ui[a][i]*PuuUT[a] + Pu[a]*UiT[a][i];
        out.Phi_iT[i] = v;
    }

    // chain second derivatives, with c_i = r_i (1 - m_i)
    sVector LT(n);
    scalar cL22 = 0.0, cL23 = 0.0, cL33 = 0.0, cLT = 0.0;
    scalar cA = 0.0, cB = 0.0;     // sums of the zeta2 / zeta3 rows of Phi_iT
    for (std::size_t i = 0; i < n; ++i)
    {
        const scalar g = gg[i].g;
        const scalar L22 = gg[i].g22/g - L2[i]*L2[i];
        const scalar L23 = gg[i].g23/g - L2[i]*L3[i];
        const scalar L33 = gg[i].g33/g - L3[i]*L3[i];
        const scalar L2d = gg[i].g2d/g - L2[i]*Ld[i];
        const scalar L3d = gg[i].g3d/g - L3[i]*Ld[i];
        const scalar dlt = dp[i]/2.0;
        LT[i] = L2[i]*zT[2] + L3[i]*zT[3] + Ld[i]*dlt;   // dL_i/dT at fixed r
        cL22 += ci[i]*L22;  cL23 += ci[i]*L23;  cL33 += ci[i]*L33;
        cLT  += ci[i]*LT[i];
        cA += ci[i]*(L22*zT[2] + L23*zT[3] + L2d*dlt);
        cB += ci[i]*(L23*zT[2] + L33*zT[3] + L3d*dlt);
    }
    out.Phi_T += cLT;
    for (std::size_t i = 0; i < n; ++i)
    {
        const scalar a2i = (1.0 - m_[i])*L2[i], a3i = (1.0 - m_[i])*L3[i];
        for (std::size_t j = 0; j < n; ++j)
        {
            const scalar a2j = (1.0 - m_[j])*L2[j], a3j = (1.0 - m_[j])*L3[j];
            out.Phi_ij[i*n+j] += a2i*Zi[2][j] + Zi[2][i]*a2j
                               + a3i*Zi[3][j] + Zi[3][i]*a3j
                               + cL22*Zi[2][i]*Zi[2][j]
                               + cL23*(Zi[2][i]*Zi[3][j] + Zi[3][i]*Zi[2][j])
                               + cL33*Zi[3][i]*Zi[3][j];
        }
        out.Phi_iT[i] += (1.0 - m_[i])*LT[i] + cA*Zi[2][i] + cL2*ZiT[2][i]
                       + cB*Zi[3][i] + cL3*ZiT[3][i];
    }
    if (hasAssoc_) assocDensity(T, r, 2, d, dp, z, zT, Zi, ZiT, out);
}

//  Wertheim association in the Helmholtz density (C545 slice S4; Theory Guide
//  sec:pcsaftPhiDerivatives).  Michelsen's Q function with the site fractions
//  X from the engine's own fixed point (aAssoc):
//      Q = sum_i r_i [nD_i (ln XD_i - XD_i + 1) + nA_i (ln XA_i - XA_i + 1)]
//          - (1/2) sum_ij r_i r_j W_ij Delta_ij ,  W_ij = aD_i aA_j + aA_i aD_j,
//  aD = nD XD, aA = nA XA.  At the closure dQ/dX = 0 and Q = rho a_assoc, so
//  the first derivatives are explicit (X held) and the second need ONE dense
//  2n x 2n solve, written on the closure divided by r_i n_i
//  (G_Di = 1/XD_i - 1 - sum_j r_j aA_j Delta_ij), non-singular at r_i = 0.
//  Delta_ij = cD_ij g_ij expm1(eps_ij/T): the n^4 tensor Delta_ij,kl is never
//  formed (it contracts to scalars times outer products of zeta2,k and zeta3,k).
//  Adds to out.Phi, Phi_i (order 1) and Phi_ij, Phi_T, Phi_iT (order 2).
void PCSAFT::assocDensity(scalar T, const sVector& r, int order,
                          const sVector& d, const sVector& dp,
                          const std::array<scalar, 4>& z,
                          const std::array<scalar, 4>& zT,
                          const std::array<sVector, 4>& Zi,
                          const std::array<sVector, 4>& ZiT,
                          HelmholtzDensity& out) const
{
    const std::size_t n = n_;
    scalar rho = 0.0;
    for (std::size_t i = 0; i < n; ++i) rho += r[i];
    sVector x(n);
    for (std::size_t i = 0; i < n; ++i) x[i] = r[i] / rho;
    std::vector<scalar> XD, XA;
    aAssoc(T, rho, x, &XD, &XA);                    // converged or throws

    auto on = [&](std::size_t i) { return nD_[i] || nA_[i]; };
    sVector aD(n), aA(n), ek(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        aD[i] = nD_[i] * XD[i];
        aA[i] = nA_[i] * XA[i];
        if (on(i))
            ek[i] = nD_[i] * (std::log(XD[i]) - XD[i] + 1.0)
                  + nA_[i] * (std::log(XA[i]) - XA[i] + 1.0);
    }

    //  pair tables: cD E (Delta/g), E, E', g and partials, d_ij and its T-slope
    const std::size_t nn = n * n;
    sVector cDE(nn, 0.0), cD(nn, 0.0), E(nn, 0.0), Ep(nn, 0.0), dijT(nn, 0.0);
    sVector Dl(nn, 0.0), W(nn, 0.0), rW(nn, 0.0);
    std::vector<GHs> gg(nn, GHs{1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0});
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = 0; j < n; ++j)
        {
            const std::size_t ij = i*n + j;
            W[ij]  = aD[i]*aA[j] + aA[i]*aD[j];
            rW[ij] = r[i]*r[j]*W[ij];
            if (!on(i) || !on(j)) continue;
            const scalar dsum = d[i] + d[j];
            const scalar dij = d[i]*d[j] / dsum;
            dijT[ij] = (dp[i]*d[j]*d[j] + d[i]*d[i]*dp[j]) / (dsum*dsum);
            gg[ij] = gHs(z[2], z[3], dij);
            const scalar sij = 0.5 * (sigma_[i] + sigma_[j]);
            const scalar eps = 0.5 * (epsABK_[i] + epsABK_[j]);
            const scalar kap = std::sqrt(kappaAB_[i] * kappaAB_[j])
                * std::pow(std::sqrt(sigma_[i]*sigma_[j]) / sij, 3);
            cD[ij]  = sij*sij*sij * kap;
            E[ij]   = std::expm1(eps / T);
            Ep[ij]  = -(eps / (T*T)) * std::exp(eps / T);
            cDE[ij] = cD[ij] * E[ij];
            Dl[ij]  = cDE[ij] * gg[ij].g;
        }

    // ---- first order ----
    scalar Q = 0.0, A2 = 0.0, A3 = 0.0;             // A2 = sum rW cDE g2, A3 likewise
    for (std::size_t i = 0; i < n; ++i)
    {
        Q += r[i]*ek[i];
        for (std::size_t j = 0; j < n; ++j)
        {
            const std::size_t ij = i*n + j;
            Q  -= 0.5*rW[ij]*Dl[ij];
            A2 += rW[ij]*cDE[ij]*gg[ij].g2;
            A3 += rW[ij]*cDE[ij]*gg[ij].g3;
        }
    }
    out.Phi += Q;
    for (std::size_t k = 0; k < n; ++k)
    {
        scalar s = 0.0;
        for (std::size_t j = 0; j < n; ++j) s += W[k*n+j]*Dl[k*n+j]*r[j];
        out.Phi_i[k] += ek[k] - s - 0.5*(A2*Zi[2][k] + A3*Zi[3][k]);
    }
    if (order < 2) return;

    // ---- second order, X held ----
    scalar S22 = 0.0, S23 = 0.0, S33 = 0.0;
    scalar Sa = 0.0, Sb = 0.0, S2p = 0.0, S3p = 0.0, QT = 0.0;
    sVector B2(n, 0.0), B3(n, 0.0), C2(n, 0.0), C3(n, 0.0);   // C: dG_D rows
    sVector F2(n, 0.0), F3(n, 0.0);                            // F: dG_A rows
    sVector DT(nn, 0.0);
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = 0; j < n; ++j)
        {
            const std::size_t ij = i*n + j;
            const GHs& g = gg[ij];
            const scalar w = rW[ij]*cDE[ij];
            S22 += w*g.g22;  S23 += w*g.g23;  S33 += w*g.g33;
            const scalar gT = g.g2*zT[2] + g.g3*zT[3] + g.gd*dijT[ij];
            const scalar ga = g.g22*zT[2] + g.g23*zT[3] + g.g2d*dijT[ij];
            const scalar gb = g.g23*zT[2] + g.g33*zT[3] + g.g3d*dijT[ij];
            Sa += w*ga;  Sb += w*gb;
            S2p += rW[ij]*cD[ij]*Ep[ij]*g.g2;
            S3p += rW[ij]*cD[ij]*Ep[ij]*g.g3;
            DT[ij] = cD[ij]*(gT*E[ij] + g.g*Ep[ij]);
            QT -= 0.5*rW[ij]*DT[ij];
            const scalar wk = r[j]*W[ij]*cDE[ij];            // row i, sum over j
            B2[i] += wk*g.g2;  B3[i] += wk*g.g3;
            C2[i] += r[j]*aA[j]*cDE[ij]*g.g2;  C3[i] += r[j]*aA[j]*cDE[ij]*g.g3;
            F2[i] += r[j]*aD[j]*cDE[ij]*g.g2;  F3[i] += r[j]*aD[j]*cDE[ij]*g.g3;
        }

    sVector Qkl(nn), QkT(n);
    for (std::size_t k = 0; k < n; ++k)
    {
        for (std::size_t l = 0; l < n; ++l)
            Qkl[k*n+l] = -W[k*n+l]*Dl[k*n+l]
                - (B2[k]*Zi[2][l] + B3[k]*Zi[3][l])
                - (B2[l]*Zi[2][k] + B3[l]*Zi[3][k])
                - 0.5*(S22*Zi[2][k]*Zi[2][l]
                       + S23*(Zi[2][k]*Zi[3][l] + Zi[3][k]*Zi[2][l])
                       + S33*Zi[3][k]*Zi[3][l]);
        scalar s = 0.0;
        for (std::size_t j = 0; j < n; ++j) s += W[k*n+j]*DT[k*n+j]*r[j];
        QkT[k] = -s - 0.5*(Sa*Zi[2][k] + Sb*Zi[3][k] + A2*ZiT[2][k]
                           + A3*ZiT[3][k] + S2p*Zi[2][k] + S3p*Zi[3][k]);
    }

    // ---- implicit step: dG/dX (2n x 2n), dG/d r_k, dG/dT ----
    const std::size_t m = 2*n;
    std::vector<sVector> J(m, sVector(m, 0.0));
    std::vector<sVector> Gk(m, sVector(n, 0.0));     // dG_a / d r_k
    sVector GT(m, 0.0), wgt(m);
    for (std::size_t i = 0; i < n; ++i)
    {
        J[i][i]     = -1.0/(XD[i]*XD[i]);
        J[n+i][n+i] = -1.0/(XA[i]*XA[i]);
        wgt[i] = r[i]*nD_[i];  wgt[n+i] = r[i]*nA_[i];
        for (std::size_t j = 0; j < n; ++j)
        {
            J[i][n+j] = -Dl[i*n+j]*r[j]*nA_[j];
            J[n+i][j] = -Dl[i*n+j]*r[j]*nD_[j];
            GT[i]   -= DT[i*n+j]*r[j]*aA[j];
            GT[n+i] -= DT[i*n+j]*r[j]*aD[j];
        }
        for (std::size_t k = 0; k < n; ++k)
        {
            Gk[i][k]   = -Dl[i*n+k]*aA[k] - (C2[i]*Zi[2][k] + C3[i]*Zi[3][k]);
            Gk[n+i][k] = -Dl[i*n+k]*aD[k] - (F2[i]*Zi[2][k] + F3[i]*Zi[3][k]);
        }
    }
    std::vector<std::size_t> piv;
    solver::luFactor(J, piv);
    std::vector<sVector> Xk(n);                      // dX/d r_k
    for (std::size_t k = 0; k < n; ++k)
    {
        sVector b(m);
        for (std::size_t a = 0; a < m; ++a) b[a] = -Gk[a][k];
        Xk[k] = solver::luSolve(J, piv, b);
    }
    sVector bT(m);
    for (std::size_t a = 0; a < m; ++a) bT[a] = -GT[a];
    const sVector XT = solver::luSolve(J, piv, bT);

    for (std::size_t k = 0; k < n; ++k)
    {
        for (std::size_t l = 0; l < n; ++l)
        {
            scalar v = Qkl[k*n+l];
            for (std::size_t a = 0; a < m; ++a) v += wgt[a]*Gk[a][k]*Xk[l][a];
            out.Phi_ij[k*n+l] += v;
        }
        scalar v = QkT[k];
        for (std::size_t a = 0; a < m; ++a) v += wgt[a]*Gk[a][k]*XT[a];
        out.Phi_iT[k] += v;
    }
    out.Phi_T += QT;
}

sVector PCSAFT::lnPhiAnalytic(scalar T, scalar P, const sVector& y,
                              bool liquidRoot) const
{
    sVector x = y;
    scalar sum = 0.0;
    for (auto v : x) sum += v;
    for (auto& v : x) v /= sum;                     // degree-0 form
    scalar rho = solveDensity(T, P, x, liquidRoot);
    //  Newton in ln rho on the ANALYTIC pressure P/kT = rho - Phi + sum r_j
    //  Phi_j, from the engine's density (which is a root of a numerically
    //  differentiated pressure, good to about 1e-8): the root becomes smooth in
    //  (T, P, x), so a finite difference of this function is not root noise.
    const scalar kT = constant::kB * T;
    sVector r(n_);
    HelmholtzDensity h;
    for (int it = 0; it < 8; ++it)
    {
        for (std::size_t i = 0; i < n_; ++i) r[i] = rho * x[i];
        helmholtzDensity(T, r, 2, h);
        scalar Pk = rho - h.Phi, s = 0.0;
        for (std::size_t j = 0; j < n_; ++j)
        {
            Pk += r[j] * h.Phi_i[j];
            scalar pj = 1.0;
            for (std::size_t i = 0; i < n_; ++i) pj += r[i] * h.Phi_ij[i*n_+j];
            s += x[j] * pj;
        }
        const scalar g = std::log(Pk * kT / P);
        const scalar dg = rho * kT * s / P;
        if (!(dg > 0.0) || std::abs(g) < 1.0e-15) break;
        rho *= std::exp(-g / dg);
    }
    for (std::size_t i = 0; i < n_; ++i) r[i] = rho * x[i];
    helmholtzDensity(T, r, 1, h);
    const scalar lnZ = std::log(P / (rho * constant::kB * T));
    sVector out(n_);
    for (std::size_t i = 0; i < n_; ++i) out[i] = h.Phi_i[i] - lnZ;
    return out;
}

//  M_ik = rho Phi_ik + 1 - p_i p_k / s,  dlnphi_i/dP = p_i/(rho kT s) - 1/P,
//  dlnphi_i/dT = Phi_iT + 1/T - [p_i/(rho kT s)] P_T, with
//  p_j = 1 + sum_i r_i Phi_ij (= (1/kT) dP/dr_j), s = sum x_j p_j, and
//  P_T = P/T + kT (-Phi_T + sum_j r_j Phi_jT)  (design P5-P7).
void PCSAFT::lnPhiDerivatives(scalar T, scalar P, const sVector& y,
                              bool liquidRoot, sVector& dlnphi_dn,
                              sVector& dlnphi_dT, sVector& dlnphi_dP) const
{
    sVector x = y;
    scalar sum = 0.0;
    for (auto v : x) sum += v;
    for (auto& v : x) v /= sum;                     // degree-0 form
    const std::size_t n = n_;
    const scalar rho = solveDensity(T, P, x, liquidRoot);
    const scalar kT = constant::kB * T;
    sVector r(n);
    for (std::size_t i = 0; i < n; ++i) r[i] = rho * x[i];
    HelmholtzDensity h;
    helmholtzDensity(T, r, 2, h);

    sVector p(n, 1.0);
    scalar s = 0.0;
    for (std::size_t j = 0; j < n; ++j)
    {
        for (std::size_t i = 0; i < n; ++i) p[j] += r[i]*h.Phi_ij[i*n+j];
        s += x[j]*p[j];
    }
    if (!(s > 0.0))
        throw std::runtime_error("PCSAFT: lnPhiDerivatives at a state with"
            " (dP/drho)_x <= 0 (an unstable density: the spinodal)");
    dlnphi_dn.assign(n*n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t k = 0; k < n; ++k)
            dlnphi_dn[i*n+k] = rho*h.Phi_ij[i*n+k] + 1.0 - p[i]*p[k]/s;
    scalar PT = P / T - kT*h.Phi_T;
    for (std::size_t j = 0; j < n; ++j) PT += kT*r[j]*h.Phi_iT[j];
    dlnphi_dT.assign(n, 0.0);
    dlnphi_dP.assign(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        const scalar vbar = p[i] / (rho*kT*s);       // Vbar_i/kT [1/Pa]
        dlnphi_dP[i] = vbar - 1.0/P;
        dlnphi_dT[i] = h.Phi_iT[i] + 1.0/T - vbar*PT;
    }
}

} // namespace Choupo
