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
  ENRTLMixedAqueous -- the electrolyte-NRTL excess Gibbs energy of a MIXED
  solvent electrolyte solution as Austgen, Rochelle, Peng & Chen write it,
  Ind. Eng. Chem. Res. 28 (1989) 1060-1073, eqs 6-12 (pp. 1063-1065), for the
  set `Austgen1989` (MEA-CO2-H2O).  Kernel only: pure functions of
  (T, n, solvent properties); no speciation, no records (C715 E4-0c; the
  wiring is E4-0d, the caloric side E4-0e).

  ONE G* (per mole of solution, over RT):
      G* / RT = g_PDH (eq 7) + g_Born (eq 8) + g_NRTL (eq 9)
              - sum_{i unsymmetric} x_i ln gamma_i^inf
  ln gamma_i^inf is eq 9's local coefficient of i at x_w -> 1, taken at the
  CURRENT charge fractions Y (the normalisation p. 1063 asks for: "Equation 9
  must be normalized to reflect the proper reference states").  Solvents
  (water, MEA) are symmetric (gamma -> 1 in the pure liquid); ions and the
  molecular solutes (CO2) are unsymmetric (gamma* -> 1 at infinite dilution
  in WATER, p. 1062).

  TWO derivatives of the same G* (design note E4-0a Rev 1, section 1.4, and
  its review S1-2):
    * SERVED, lnGammaServed: the derivative Table IV was REGRESSED with, the
      Chen-Evans 1986 / Mock 1986 convention as Bollas, Chen & Barton,
      AIChE J. 54 (2008) 1608, pp. 1609-1611 state it: the charge fractions
      Y_c, Y_a held constant (and with them G_cm, G_am, alpha_cm, alpha_am,
      tau_cm, tau_am, tau_ma,ca, tau_mc,ac), the mixed-solvent D_s, d_s and
      M_s not differentiated, Born on the ions only.  These are all
      homogeneous of degree 0 in n, so sum_i n_i ln gamma_i(served) = n G* / RT
      (Euler) holds; the differential Gibbs-Duhem relation does not.
    * EXACT, lnGammaExact (UNSERVED): eq 11, d(n G* / RT)/dn_i with everything
      differentiated, by forward-mode dual numbers (exact to round-off).  It
      is the finite-difference oracle's target and the "other convention"
      E4-0f prints.  Serving it would be a refit, not this paper.
  d(nG* / RT)/dT at fixed n (dnGstarRTdT) is the same under both conventions;
  E4-0e turns it into H^ex = -R T^2 d(G* / RT)/dT.

  Physical choices the paper leaves open (design note section 3, declared):
    * D_s = sum_s w_s D_s over the SOLVENTS (mass fractions on the solvent-only
      basis; p. 1063 cites Scauflaire et al. 1989 for the mass-fraction rule);
      the MEA in it is the free molecular MEA, a molecular species of the speciated liquid;
    * 1/d_s = sum_s w_s / d_s;  M_s = sum_s x'_s M_s (solvent-only mole
      fractions);
    * A_phi = (1/3)(2 pi N_A d_s)^(1/2) (e^2 / (4 pi eps0 D_s k T))^(3/2).
  SECOND CONVENTION (C715 E4-H), `derivative = refinedBollas2008`: the
  refined eNRTL of Bollas, Chen & Barton (2008) as Hessen, Haug-Warberg &
  Svendsen, Chem. Eng. Sci. 65 (2010) 3638, pp. 3640-3641 and Appendix A
  apply it.  Same G expression (p. 3640); the short-range term is
  differentiated with Y, G_cm, G_am, alpha_cm, alpha_am LIVE; the PDH and
  Born terms keep D_s, d_s, M_s undifferentiated (p. 3641); the unsymmetric
  reference is the x_w -> 1 limit of the REFINED short-range derivative at
  the current ion ratios (Appendix A eqs 30, 32), subtracted from the
  derivative.  G* carries that reference, so Euler and H^ex still come from
  ONE G*.  The limit: the same derivative at n_w = 1, n_i = delta r_i,
  three-point Richardson over delta = 1e-6, 2e-6, 4e-6 (measured against
  an independent ratio-10 extrapolation: 1e-9 relative).  Eqs 22-25 use
  alpha_cm where this kernel uses alpha_ca,m; they agree when each
  molecule's ion pairs share one alpha, and the refined switch refuses a
  parameter set where they do not.
  The refined ln gamma exists on the ELECTRONEUTRAL compositions only
  (C715, 2026-12-15): the Y-live derivative carries X_a / sum_c' X_c' and
  X_c / sum_a' X_a' (Bollas et al. 2008 eq 6, p. 1611, the 1/sum X_c'' terms),
  which equal Y_a and Y_c when the charges balance and grow without bound when
  one sign is missing.  Measured at a speciation cold start (HCO3- 4.97 mol/kg,
  H+ 1e-7 the only cation, MEAH+ 0): ln gamma(MEAH+) = -3.20e6, scaling exactly
  as sum X_a / sum X_c (-3.20e4 at H+ 1e-5); at the same state made neutral it
  is -1.07, so an ABSENT ion is not the cause and its limit is already right.
  At a state whose relative charge imbalance |sum z n| / sum |z| n exceeds
  kRefinedNeutrality the served ln gamma is the Chen-Evans (Y-held) derivative
  of the same G expression, a seed for the solver that calls there, never an
  answer: a speciation converges on a neutral state, where the refined value
  is served.  The adapter announces every such call.
  The ion pair-ion pair parameters are zero, as Austgen fixes them (p. 1064,
  "Following Chen and Evans (1986), all ion pair-ion pair parameters were
  fixed at zero"); the kernel does not carry them.
\*---------------------------------------------------------------------------*/

#pragma once

#include <array>
#include <cmath>
#include <string>
#include <vector>

namespace Choupo {
namespace electrolyte {

// tau = a + b / T (Austgen eq 12, p. 1065), T in kelvin.
struct ENRTLTau
{
    double a = 0.0;
    double b = 0.0;
};

struct ENRTLMixedAqueousSpecies
{
    std::string name;
    int    charge     = 0;        // 0: a molecule
    bool   solvent    = false;    // symmetric reference (pure liquid); else unsymmetric
    double molarMass  = 0.0;      // g/mol (read for solvents: mass fractions, M_s)
    double bornRadius = 3.0e-10;  // m, ions only (p. 1064: "default values of 3 A")
};

// Everything the kernel needs besides T, n and the solvent properties.
// Species 0 MUST be water (the reference solvent).  Index maps are dense over
// the species list; entries for pairs that do not exist are never read.
// Which derivative of the one G* is served (see the header).
enum class ENRTLDerivative
{
    chenEvans1986,       // Y held: the regression convention of Austgen 1989 (default)
    refinedBollas2008    // Y live in the short range: Hessen et al. 2010
};

struct ENRTLMixedAqueousParameters
{
    std::vector<ENRTLMixedAqueousSpecies> species;
    double rho = 14.9;                       // closest approach (p. 1064)
    ENRTLDerivative derivative = ENRTLDerivative::chenEvans1986;

    // molecule-molecule: tau_{i,j}, alpha_{i,j}  [i*nS + j]
    std::vector<ENRTLTau> tauMM;
    std::vector<double>   alphaMM;
    // molecule - ion pair: tau_{m,ca}, tau_{ca,m}, alpha_{ca,m}  [(m*nS + c)*nS + a]
    std::vector<ENRTLTau> tauMCA;
    std::vector<ENRTLTau> tauCAM;
    std::vector<double>   alphaCAM;

    std::size_t size() const { return species.size(); }
    // Size the tables (zero tau, alpha 0.2) once `species` is filled.
    void allocate();
    std::size_t mm (std::size_t i, std::size_t j) const { return i * size() + j; }
    std::size_t mca(std::size_t m, std::size_t c, std::size_t a) const
    { return (m * size() + c) * size() + a; }
    // Set the molecule-molecule pair (i,j) both ways (tau_ij, tau_ji, one alpha).
    void setMoleculePair(std::size_t i, std::size_t j, ENRTLTau tij, ENRTLTau tji, double alpha);
    // Set the molecule - ion pair (m; c,a): tau_{m,ca}, tau_{ca,m}, alpha.
    void setIonPair(std::size_t m, std::size_t c, std::size_t a,
                    ENRTLTau tmca, ENRTLTau tcam, double alpha);
};

// The solvents' properties at T, with their temperature slopes (for d/dT).
// Indexed like the species list; read for solvents only.
struct ENRTLSolventState
{
    std::vector<double> D;        // static relative permittivity [-]
    std::vector<double> dDdT;     // [1/K]
    std::vector<double> density;  // pure liquid mass density [kg/m3]
    std::vector<double> dDensitydT;
};

// The pieces of n G* / RT (extensive; sum = total).
struct ENRTLMixedAqueousTerms
{
    double pdh = 0.0, born = 0.0, nrtl = 0.0, reference = 0.0, total = 0.0;
    double Ds = 0.0, ds = 0.0, Ms = 0.0, Aphi = 0.0, Ix = 0.0;
};

class ENRTLMixedAqueous
{
public:
    explicit ENRTLMixedAqueous(ENRTLMixedAqueousParameters p);

    const ENRTLMixedAqueousParameters& parameters() const { return p_; }

    // n G* / RT and its pieces at (T, n).
    ENRTLMixedAqueousTerms terms(double T, const std::vector<double>& n,
                                 const ENRTLSolventState& s) const;
    double nGstarRT(double T, const std::vector<double>& n, const ENRTLSolventState& s) const
    { return terms(T, n, s).total; }

    // SERVED ln gamma (regression convention, closed form; see the header).
    // Rational scale: ln gamma_i for solvents, ln gamma_i* for solutes.
    void lnGammaServed(double T, const std::vector<double>& n, const ENRTLSolventState& s,
                       std::vector<double>& lnGamma) const;

    // UNSERVED: the same convention obtained by differentiating n G* / RT with
    // Y, D_s, d_s and M_s frozen (forward-mode dual) -- the closed form's check.
    void lnGammaServedByDifferentiation(double T, const std::vector<double>& n,
                                        const ENRTLSolventState& s,
                                        std::vector<double>& lnGamma) const;

    // UNSERVED: eq 11 exactly, d(n G* / RT)/dn_i with every dependence kept.
    void lnGammaExact(double T, const std::vector<double>& n, const ENRTLSolventState& s,
                      std::vector<double>& lnGamma) const;

    // Relative charge imbalance |sum z_i n_i| / sum |z_i| n_i (0 when no ion is present).
    double chargeImbalance(const std::vector<double>& n) const;
    // Above this imbalance the refined ln gamma is not defined; see the header.
    static constexpr double kRefinedNeutrality = 1.0e-3;
    // True when lnGammaServed returns the refined derivative at n.
    bool servesRefined(const std::vector<double>& n) const
    {
        return p_.derivative == ENRTLDerivative::refinedBollas2008
               && chargeImbalance(n) <= kRefinedNeutrality;
    }

    // Refined convention only: the two short-range pieces of the served ln gamma,
    // d(n g_NRTL)/dn_i with Y live, and its x_w -> 1 limit (the unsymmetric reference).
    void refinedPieces(double T, const std::vector<double>& n,
                       std::vector<double>& dNrtl, std::vector<double>& lnInf) const;

    // d(n G* / RT)/dT at fixed n [1/K]; reads dDdT and dDensitydT.
    double dnGstarRTdT(double T, const std::vector<double>& n, const ENRTLSolventState& s) const;

    // A_phi [(kg/mol)^(1/2)] of a solvent with permittivity D and density d [kg/m3].
    static double aPhi(double T, double D, double d);

    // Born term of eq 8 per unit of sum x_i z_i^2 / r_i, SI form [m]:
    // e^2 / (8 pi eps0 k T) (1/D_s - 1/D_w).
    static double bornFactorSI(double T, double Ds, double Dw);

private:
    ENRTLMixedAqueousParameters p_;
    std::vector<std::size_t> molecules_, cations_, anions_, solvents_;

    template<class S>
    S evaluate(const S& T, const std::vector<S>& n, const ENRTLSolventState& s,
               const std::vector<S>& D, const std::vector<S>& dens, bool frozen,
               ENRTLMixedAqueousTerms* out) const;

    // n g_NRTL with the charge fractions live (eq 9 / Hessen eq 16).
    template<class S>
    S nrtlExtensive(const S& T, const std::vector<S>& n) const;
    // d(n g_NRTL)/dn_k, every k, Y live (second-order numbers inside).
    template<class S>
    std::vector<S> refinedDerivative(const S& T, const std::vector<S>& n) const;
    // Its x_w -> 1 limit at the current solute ratios (Richardson in delta).
    template<class S>
    std::vector<S> refinedReference(const S& T, const std::vector<S>& n) const;

    // Eq 9's local terms differentiated with Y held (the Chen-Evans form):
    // C_i [ sum_{sites s centred on i} w_s S_s + sum_s W_s G_is (tau_is - S_s)/D_s ].
    // Returns per-species ln gamma^lc and g^lc (per mole) at the mole fractions x.
    template<class S>
    S localTerms(const S& T, const std::vector<S>& x, const std::vector<S>& Ycat,
                 const std::vector<S>& Yan, std::vector<S>* lnGammaLocal) const;
};

} // namespace electrolyte
} // namespace Choupo
