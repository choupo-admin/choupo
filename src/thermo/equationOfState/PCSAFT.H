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
Class
    Choupo::PCSAFT

Description
    Perturbed-Chain SAFT equation of state -- the NON-ASSOCIATING core
    (hard-sphere + hard-chain + dispersion), exactly the formulation of

        J. Gross & G. Sadowski, "Perturbed-Chain SAFT: An Equation of State
        Based on a Perturbation Theory for Chain Molecules",
        Ind. Eng. Chem. Res. 40 (2001) 1244-1260.

    A molecule is a chain of `m` tangent hard spheres of temperature-INDEPENDENT
    diameter sigma and segment dispersion energy epsilon/k.  The residual
    (molar) Helmholtz energy is

        a_res / RT = a_hc + a_disp                                         (GS 2)

    with the hard-chain reference

        a_hc = m_bar * a_hs - Σ_i x_i (m_i - 1) ln g_hs_ii                 (GS 3)

    the Boublik-Mansoori-Carnahan-Starling-Leland hard-sphere term

        a_hs = (1/ζ0)[ 3 ζ1 ζ2 /(1-ζ3)
                     + ζ2^3 /(ζ3 (1-ζ3)^2)
                     + (ζ2^3/ζ3^2 - ζ0) ln(1-ζ3) ]                         (GS 9)

        ζ_n = (π/6) ρ Σ_i x_i m_i d_i^n ,  n = 0..3                        (GS 8)

    the T-DEPENDENT effective segment diameter (the only T-dependence of d)

        d_i = σ_i [ 1 - 0.12 exp(-3 ε_i/(kT)) ]                            (GS 4)

    the hard-sphere radial distribution at contact

        g_hs_ij = 1/(1-ζ3)
                + (d_i d_j/(d_i+d_j)) 3 ζ2/(1-ζ3)^2
                + (d_i d_j/(d_i+d_j))^2 2 ζ2^2/(1-ζ3)^3                    (GS 10)

    and the two-term dispersion perturbation

        a_disp = -2 π ρ I1(η,m_bar) * m2es3
                 - π ρ m_bar C1(η,m_bar) I2(η,m_bar) * m2e2s3             (GS 16)

        m2es3  = Σ_i Σ_j x_i x_j m_i m_j (ε_ij/kT)   σ_ij^3               (GS 12)
        m2e2s3 = Σ_i Σ_j x_i x_j m_i m_j (ε_ij/kT)^2 σ_ij^3               (GS 13)

        σ_ij = ½(σ_i+σ_j) ,  ε_ij = √(ε_i ε_j)(1 - k_ij)                  (GS 24,25)

        I1 = Σ_{n=0}^6 a_n(m_bar) η^n ,  I2 = Σ_{n=0}^6 b_n(m_bar) η^n    (GS 17,18)
        a_n = a0n + (m_bar-1)/m_bar a1n
                  + (m_bar-1)/m_bar (m_bar-2)/m_bar a2n                    (GS 18)
        (b_n likewise; the universal a0..a2, b0..b2 are GS Table 1)

        C1 = [ 1 + m_bar (8η-2η²)/(1-η)^4
                 + (1-m_bar)(20η-27η²+12η³-2η⁴)/((1-η)(2-η))² ]^{-1}       (GS 13)

        m_bar = Σ_i x_i m_i ,  η = ζ3  (packing fraction)

    The compressibility factor Z = 1 + Z_hc + Z_disp is the density derivative
    Z = ρ (∂(a_res/RT)/∂ρ)_{T,x} + 1; the pressure closes P = Z ρ k T (ρ in
    molecules / m³).  The density at a given (T,P,x) is bracketed and Newton-
    solved WITHIN the physical packing domain (η < ~0.74, the closest-packing
    geometric limit); vapour and liquid roots are the low-η and high-η brackets,
    taken as the lowest and highest bracket.  A requested root that does not
    exist (a van der Waals loop with ONE root, on the other branch) returns
    that root under the asked label and says so: vapourRootIsPseudo /
    liquidRootIsPseudo are true there (C545; before, both were silently
    false), the same contract as the cubics; outside the packing domain the
    solve throws (never a silent clamp -- the no-silent-crutch credo).

    ln φ_i = μ_res_i/RT − ln Z is computed as a CENTRAL NUMERIC mole-number
    derivative of the ANALYTIC a_res at fixed (T, V) -- a deliberate, declared
    choice (the analytic GS Appendix A.3-A.11 derivative is a staged follow-up):
    the physics lives ONCE in a_res, and the derivative cannot disagree with it
    by a transcription error.  The step is h_rel = 1e-6 on each mole number
    of a MAJOR component, and 100 h_rel of the TOTAL for a minor one (below
    1 %; one-sided below the step, so a trace is never made negative --
    C173: a step relative to a trace's own amount collapsed toward
    round-off and put ln φ of a trace nHexane 3.7x off its own a_res);
    verify() MEASURES the step convergence at construction (lnφ recomputed at
    h/10 and 10h must agree -- the central-difference plateau of the step) alongside the ideal-gas limit and the
    Σx·lnφ = g_res/RT (Gibbs-Duhem integral) identity, and the trace limit
    (each component at x = 1e-10 and at 0, held to 1e-4 in ln φ), and the
    constructor REFUSES a parameter set that fails any of them.

    Per-component parameters live in the component's OWN record, one home:

        pcsaft
        {
            m        1.6069;      // segment number [-]          (this example:
            sigma    3.5206;      // segment diameter [Angstrom]  ETHANE, GS
            epsilonK 191.42;      // segment energy eps/k [K]     2001 Table 1)
            source   "Gross & Sadowski, Ind. Eng. Chem. Res. 40 (2001) 1244, Table 1";
        }

    Binary k_ij (optional, default 0 -- announced as `assumedZero`) lives in
    data/standards/parameters/PCSAFT/<i>-<j>.dat, resolved by the same declared
    channel the cubic kij uses.

    ASSOCIATION (Wertheim TPT1, approved 2026-08-02; built with the three
    ratified amendments).  The association contribution to a_res (Chapman et
    al. 1990; working form of Gross & Sadowski, Ind. Eng. Chem. Res. 41
    (2002) 5510):

        a_assoc/RT = Σ_i x_i [ Σ_{A∈sites(i)} ( ln X_i^A − X_i^A/2 ) + M_i/2 ]

    with the site fractions X_i^A (fraction of i NOT bonded at site A)
    solving the mass-action closure

        X_i^A = 1 / ( 1 + ρ Σ_j x_j Σ_{B∈sites(j)} X_j^B Δ^{A_i B_j} )

    and the association strength (σ_ij³ convention, under which the
    published κ^AB were fitted)

        Δ^{A_i B_j} = σ_ij³ g_ij^hs(d⁺) κ^{A_i B_j} [ exp(ε^{A_i B_j}/kT) − 1 ]

    Cross-association in mixtures: Wolbach-Sandler combining rules —
    ε cross arithmetic mean, κ cross geometric mean with the
    (√(σ_i σ_j)/σ_ij)³ correction.  No new fitted binary constant.

    SITE REPRESENTATION IS EXTENSIBLE (ratified amendment 1): internally a
    component carries (nDonor, nAcceptor) integer site counts, all sites of
    a class equivalent; the scheme NAME (Huang-Radosz vocabulary) enters
    ONLY through siteCounts() — 2B = (1,1), 4C = (2,2) — so adding 3B etc.
    is one map entry, never a structural change.  An unknown scheme refuses
    listing the known ones.

    CONSISTENT NESTED TOLERANCES (ratified amendment 2): the density
    bisection resolves η to 1e-12, so the association fixed point beneath
    every P(η) evaluation converges max|ΔX| to assocTol_ = 1e-14 — two
    orders tighter, the outer solver never sees fixed-point noise — and
    both sit far below the 1e-6 relative FD steps of lnφ / H_res.  The
    fixed point is damped successive substitution (Jacobi update, blend ½);
    non-convergence at assocMaxIter_ REFUSES, never returns a partial X.

    WIDENED VALIDATION (ratified amendment 3), all inside verify(): the
    iterative X^A is cross-checked against the CLOSED-FORM pure-fluid
    solution (for nD = nA the closure collapses to a quadratic — the
    internal oracle), the site fractions and the a_assoc share are echoed
    at verbosity >= 3, and a component set with no association block takes
    the EXACT pre-association code path (a_assoc never evaluated), so the
    non-associating corpus is byte-identical by construction — then proven
    by the suite goldens.

    Per-component association parameters extend the SAME pcsaft{} block
    (one home, no new file kind):

        pcsaft
        {
            m           1.0656;    sigma 3.0007;    epsilonK 366.51;
            assocScheme 2B;        // 2B | 4C   (absent = non-associating)
            epsAB_K     2500.7;    // K
            kappaAB     0.034868;
            source      "...primary citation...";
        }

    A partial trio refuses at Component load; the roster of associating
    components is ANNOUNCED at construction ([pcsaft] associating: ...).

    THE SCHEME IS PART OF THE FIT.  A published (epsAB, kappaAB) pair is
    meaningful ONLY under the site scheme it was regressed with -- the
    curator reads the paper's own site count, never assumes one from the
    molecule's chemistry.  Paid for once already: the G&S 2002 water set
    (2 sites, 2B) was first curated as 4C; the PURE density then looked
    fine (+0.6% -- a coincidence that masked the error) while the
    ethanol/water MIXTURE flash collapsed (K_water 0.0044) and pure-water
    Psat left the physical range.  The mixture witness
    (flash20_ethanol_water_pcsaft) is the class of test that catches a
    scheme mismatch; a pure-density anchor alone cannot.

    STILL OUT (staged, per the ratified plan): polar and quadrupolar terms,
    electrolyte PC-SAFT, induced association, association-parameter fitting
    tools, and any COSMO->kij coupling.
\*---------------------------------------------------------------------------*/

#pragma once

#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/Component.H"

#include <array>
#include <string>
#include <utility>
#include <vector>

namespace Choupo {

class PCSAFT : public EquationOfState
{
public:
    PCSAFT(const DictPtr& dict, const std::vector<Component>& comps);

    std::size_t n() const override { return n_; }

    sVector phi       (scalar T_K, scalar P_Pa, const sVector& y) const override;
    sVector phiLiquid (scalar T_K, scalar P_Pa, const sVector& y) const override;
    scalar  molarVolume(scalar T_K, scalar P_Pa, const sVector& y) const override;
    bool    hasLiquidRoot() const override { return true; }
    //  C545: true when the isotherm has a van der Waals loop at (T, P) and its
    //  ONLY density root belongs to the OTHER branch (below the vapour
    //  spinodal pressure: liquid asked, vapour-like root returned; above the
    //  liquid spinodal pressure: the reverse).  The density returned is the
    //  same one either way; the flag says what the label means.
    bool    vapourRootIsPseudo(scalar T_K, scalar P_Pa, const sVector& y) const override;
    bool    liquidRootIsPseudo(scalar T_K, scalar P_Pa, const sVector& y) const override;
    scalar  molarVolumeLiquid(scalar T_K, scalar P_Pa, const sVector& y) const override;
    scalar  Z         (scalar T_K, scalar P_Pa, const sVector& y) const override;
    scalar  H_residual(scalar T_K, scalar P_Pa, const sVector& y) const override;
    scalar  S_residual(scalar T_K, scalar P_Pa, const sVector& y) const override;
    scalar  H_residualLiquid(scalar T_K, scalar P_Pa, const sVector& y) const override;
    scalar  S_residualLiquid(scalar T_K, scalar P_Pa, const sVector& y) const override;

    //  ANALYTIC d ln phi (C545 slice S3; Theory Guide
    //  sec:pcsaftPhiDerivatives; the convention and identities are in
    //  EquationOfState.H).  The Helmholtz-density formulation: Phi(T, rho_i) =
    //  rho a_res/(NkT) with its gradient and Hessian in the partial densities
    //  (hard sphere, hard chain, dispersion), then the implicit density step
    //  at the density solveDensity returns for the root asked (a pseudo-root
    //  is the other branch's density, priced as the cubics price theirs: the
    //  formulas hold at whatever density solves P(rho) = P).  Hard chain +
    //  dispersion + Wertheim association (slice S4: Michelsen's Q function,
    //  X from the aAssoc fixed point, one 2n x 2n solve).  phi, Z and
    //  H_residual are NOT touched: no PC-SAFT case moves.
    bool hasAnalyticPhiDerivatives() const override { return true; }
    void lnPhiDerivatives(scalar T_K, scalar P_Pa, const sVector& y,
                          bool liquidRoot, sVector& dlnphi_dn,
                          sVector& dlnphi_dT,
                          sVector& dlnphi_dP) const override;

    //  ln phi_i = Phi_i - ln(P/(rho kT)) from the ANALYTIC gradient of the
    //  Helmholtz density (no numeric derivative anywhere), at the root asked,
    //  the density polished on the analytic pressure (smooth in T, P, x).
    //  The handle of the gate check_phi_derivatives: the engine's own numeric
    //  ln phi is noise-limited (about 1e-6 in a low-pressure liquid), so the
    //  gate differences THIS function and holds it to phi() at 1e-5.
    sVector lnPhiAnalytic(scalar T_K, scalar P_Pa, const sVector& y,
                          bool liquidRoot) const;

    const std::string& modelName() const override { return name_; }
    std::vector<std::string> requiredComponentProperties() const override
    {
        return {"pcsaft.m", "pcsaft.sigma", "pcsaft.epsilonK"};
    }

    // Self-consistency verification (glass-box, run once at construction, echoed
    // at verbosity >= 3): (1) a_res -> 0 as rho -> 0; (2) analytic ln phi vs a
    // central numeric derivative of a_res; (3) Gibbs-Duhem Sum x_i dlnphi_i = 0.
    // Returns the max relative deviation across the checks.
    scalar verify(int verbosity = 0) const;

private:
    //  The Helmholtz density Phi = rho a_res/(NkT) as a function of the
    //  partial number densities r_i = rho x_i [1/m^3] and T, with its
    //  derivatives: order 1 fills Phi, Phi_i; order 2 adds Phi_ij (n*n,
    //  row-major, m^3), Phi_T and Phi_iT.  Hard sphere + hard chain +
    //  dispersion and, when the package associates, Wertheim (assocDensity).
    struct HelmholtzDensity
    {
        scalar  Phi = 0.0;
        sVector Phi_i, Phi_ij, Phi_iT;
        scalar  Phi_T = 0.0;
    };
    void helmholtzDensity(scalar T, const sVector& r, int order,
                          HelmholtzDensity& out) const;
    void assocDensity(scalar T, const sVector& r, int order,
                      const sVector& d, const sVector& dp,
                      const std::array<scalar, 4>& z,
                      const std::array<scalar, 4>& zT,
                      const std::array<sVector, 4>& Zi,
                      const std::array<sVector, 4>& ZiT,
                      HelmholtzDensity& out) const;

    // One body for both roots (C410): H^R / S^R at the root named.
    scalar H_residualAt(scalar T_K, scalar P_Pa, const sVector& y, bool liquid) const;
    scalar S_residualAt(scalar T_K, scalar P_Pa, const sVector& y, bool liquid) const;
    // ---- pure-component parameters (from each component's pcsaft{} block) ----
    std::size_t         n_;
    std::string         name_ = "PCSAFT";
    std::vector<scalar> m_;          // segment number
    std::vector<scalar> sigma_;      // segment diameter [m]
    std::vector<scalar> epsK_;       // epsilon/k [K]
    std::vector<scalar> kij_;        // n*n, symmetric, default 0

    // ---- association (Wertheim TPT1; see the header block) -------------------
    bool                     hasAssoc_ = false;
    std::vector<int>         nD_, nA_;      // donor/acceptor site counts (0 = none)
    std::vector<scalar>      epsABK_;       // association energy eps^AB/k [K]
    std::vector<scalar>      kappaAB_;      // association volume [-]
    std::vector<std::string> scheme_;       // scheme name, for announcements

    //  Consistent nested tolerances (ratified amendment 2): X fixed point two
    //  orders tighter than the 1e-12 eta bisection above it.
    static constexpr scalar assocTol_     = 1.0e-14;
    static constexpr int    assocMaxIter_ = 500;

    //  The ONE place a scheme name becomes site counts (ratified amendment 1).
    //  Throws on an unknown scheme, listing the known ones.
    static std::pair<int, int> siteCounts(const std::string& scheme);

    //  a_assoc/(NkT) at (T, rho, x); optionally exposes the converged site
    //  fractions (indexed by component; 1.0 for non-associating components)
    //  and the n*n association-strength matrix Delta [m^3] -- the oracle in
    //  verify() solves the pure-fluid closure in CLOSED FORM from the same
    //  Delta and must land where the iteration landed.
    scalar aAssoc(scalar T, scalar rho, const sVector& x,
                  std::vector<scalar>* XD = nullptr,
                  std::vector<scalar>* XA = nullptr,
                  std::vector<scalar>* DeltaOut = nullptr) const;

    // ---- GS Table 1 universal dispersion constants (a0..a2, b0..b2) ----------
    static const std::array<scalar, 7> a0_, a1_, a2_, b0_, b1_, b2_;

    // Reduced residual Helmholtz a_res/(RT) and its density derivative, at a
    // number density rho [molecules/m^3].  These are the ONE source of the
    // physics; Z, P, phi and the departures all differ this function.
    scalar aRes    (scalar T, scalar rho, const sVector& x) const;
    scalar daRes_dRho(scalar T, scalar rho, const sVector& x) const;

    // Solve rho at (T,P,x) starting from a packing-fraction seed (vapour: low
    // eta; liquid: high eta).  Refuses (throws) outside the physical domain.
    scalar solveDensity(scalar T, scalar P, const sVector& x, bool liquidRoot,
                        bool* pseudo = nullptr) const;

    // The bracketed root polished by Newton in ln rho (C245 slice 4): the
    // bisection that finds it stops on a RELATIVE width, and at most three
    // Newton steps on g(ln rho) = ln[P(rho)/P] follow, each kept only when
    // it stays inside [rhoLo, rhoHi] and |g| falls.  On a dilute vapour the
    // old ABSOLUTE stop on eta (1e-12) left the density ~1e-8 relative off.
    scalar polishDensity(scalar T, scalar P, const sVector& x, scalar rho,
                         scalar rhoLo, scalar rhoHi) const;

    // ln phi_i at a resolved density: central numeric d(n*aRes)/dn_i at fixed
    // (T,V).  hRel is the relative mole-number step (default the production
    // 1e-6; verify() sweeps it to measure the convergence plateau).
    sVector lnPhiAt(scalar T, scalar P, scalar rho, const sVector& x,
                    scalar hRel = 1.0e-6) const;
};

} // namespace Choupo
