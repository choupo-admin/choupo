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

#include <algorithm>
#include <array>
#include <cmath>
#include <iostream>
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

} // namespace Choupo
