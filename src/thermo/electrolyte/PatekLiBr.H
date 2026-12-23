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
  PatekLiBr -- the salt-water formulation of Patek & Klomfar, Int. J.
  Refrig. 29 (2006) 566: vapour pressure, density, isobaric heat capacity,
  enthalpy and entropy of an aqueous salt solution at vapour-liquid
  equilibrium as EXPLICIT functions of temperature and composition.  The
  coefficients, the window, the crystallisation points and the paper's own
  check values live in the record
  data/standards/parameters/PatekLiBr/LiBr-water.dat; the pure-water vapour
  pressure (Eq. 28) is the tree's water record `vaporPressure` (the same
  equation and numbers, IAPWS SR1-86).  This file holds the EQUATIONS, in
  the paper's variables (x = MOLE fraction of salt, T [K], molar SI):

    Eq. (1)   p(T,x)   = p_s(theta),
              theta    = T - sum a_i x^m_i (xShift - x)^n_i (T/Tc)^t_i
    Eq. (2)   rho(T,x) = (1-x) rho'(T) + rhoc sum a_i x^m_i (T/Tc)^t_i
    Eq. (3-5) Y(T,x)   = (1-x) Y'(T) + Yc sum a_i x^m_i (xShift-x)^n_i
                                              (Tc/(T-T0))^t_i,  Y = cp, h, s
    Eq. (28)  p_s(T)   = pc exp[(Tc/T) sum a_i u^e_i],  u = 1 - T/Tc
    Eqs. (29), (31), (32)  Y'(T) = Yc [1 + sum alpha_i u^beta_i]
    Eq. (30)  cp'(T)   = cpt sum alpha_i u^beta_i (T/Tt)^gamma_i

  GENERIC in the record: every sum is a list of terms (coefficient and
  exponents) of ANY length, read from the record; the reducing constants,
  the T0 and xShift parameters, the molar masses, the window and the
  crystallisation points are the record's.  Another salt fitted in this
  functional form needs a new record and no C++.  SPECIFIC to the paper:
  the functional form above -- which reduced temperature each property
  uses (T/Tc in Eqs. 1-2, Tc/(T-T0) in Eqs. 3-5), the (1-x)-weighted
  pure-water term, Eq. (1)'s shift of the water saturation temperature,
  and the Wagner form of p_s.

  The mass-basis door (`atMass`) is the one the props op reads: it refuses
  outside the window (T, w) and beyond the crystallisation line, stating the
  margin in K; inside, the margin is returned beside the properties.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "core/Dictionary.H"

#include <string>
#include <vector>

namespace Choupo {
namespace electrolyte {

class PatekLiBr
{
public:
    //- sum_i a_i x^m_i (xShift - x)^n_i y^t_i  (n_i = 0 when the block has none).
    struct Terms
    {
        std::vector<scalar> m, n, t, a;
        scalar sum(scalar x, scalar xShift, scalar y) const;
        //- sum / x, term by term (x^(m_i - 1)): finite at x = 0 when every m_i >= 1.
        scalar sumOverX(scalar x, scalar xShift, scalar y) const;
    };

    //- sum_i alpha_i u^beta_i r^gamma_i  (gamma_i = 0 when the block has none).
    struct Series
    {
        std::vector<scalar> beta, gamma, alpha;
        scalar sum(scalar u, scalar r) const;
    };

    //- One measured crystallisation point (record `solubility`), SI.
    struct CrystalPoint { scalar T = 0.0, sdT = 0.0, w = 0.0, sdW = 0.0; };

    //- The distance to the crystallisation line at (T, w).
    struct Margin
    {
        scalar K = 0.0;        // T - T_cryst(w) [K]; > 0 inside
        scalar Tcryst = 0.0;   // the line at this w [K] (the first point's T when atLeast)
        bool   atLeast = false;// w below the first measured point: the line is
                               // colder than its first point, so K is a lower bound
    };

    //- The properties at (T, w) on the mass basis, SI.
    struct MassState
    {
        scalar p = 0.0;      // [Pa]
        scalar rho = 0.0;    // [kg/m3]
        scalar cp = 0.0;     // [J/(kg K)]
        scalar h = 0.0;      // [J/kg]   datum: the record's (IAPWS-95 water)
        scalar s = 0.0;      // [J/(kg K)]
        scalar x = 0.0;      // mole fraction of salt
        Margin margin;
    };

    //- One reproduced check value of the paper (record `checks`).
    struct CheckRow
    {
        scalar x = 0.0, T = 0.0;
        std::string property;    // p rho cp h s
        scalar got = 0.0, want = 0.0, unit = 0.0;   // unit = one last printed digit
    };

    //- The salt's constants on the engine datum (elements at 298.15 K, 0.1 MPa).
    //  A solution of n_s mol salt in n_w mol water is, on the engine datum,
    //      H = n_w h_w(T) + n_s [Phi_H(T, m) + B_h],
    //      S = n_w s_w(T) + n_s [Phi_S(T, m) + B_s],
    //  with h_w, s_w the ENGINE's water and Phi_H, Phi_S the formulation's
    //  apparent molar quantities (below).  B_h and B_s are computed from the
    //  record's `saltDatum`, which names the rows of the record's `anchors`; they
    //  are never literals here.  Not established -> the accessor refuses by name.
    //
    //  B_h: at an NBS dilution row Phi_H,engine(T25, m(n)) = DfH(n), so
    //      B_h = DfH(n) - Phi_H(T25, m(n)).
    //  B_s: on the third-law scale, for a salt of nu ions (1:1 here, m+- = m),
    //      Phi_S,engine(T25, m) = S(ai) + PhiL(m)/T25 - nu R ln(m gamma+- / m°) + nu R phi,
    //      PhiL(m(n)) = DfH(n) - DfH(ai) (NBS), gamma+- and phi interpolated
    //      LINEARLY IN m (ln gamma+- and phi) between the two printed rows of the
    //  record's activity table that bracket m(n); B_s = Phi_S,engine - Phi_S(T25, m(n)).
    struct SaltDatum
    {
        bool   hEstablished = false, sEstablished = false;
        scalar Bh = 0.0;          // [J/mol salt]
        scalar Bs = 0.0;          // [J/(mol salt K)]
        scalar T = 0.0;           // [K] the anchor's temperature
        scalar mAnchor = 0.0;     // [mol/kg] the anchor's molality
        scalar nAnchor = 0.0;     // [mol water / mol salt] the anchor row
        scalar DfHAnchor = 0.0;   // [J/mol salt] the anchor's apparent DfH
        //  the entropy anchor's pieces (set when sEstablished)
        scalar SIdeal = 0.0;      // [J/(mol K)] S of the salt, ideal state ai
        scalar PhiLAnchor = 0.0;  // [J/mol] DfH(n) - DfH(ai)
        scalar lnGammaAnchor = 0.0, phiAnchor = 0.0;   // interpolated at mAnchor
        scalar mLo = 0.0, mHi = 0.0;                   // [mol/kg] the bracketing rows
        scalar nu = 0.0;          // ions per formula unit
        scalar PhiSEngineAnchor = 0.0;  // [J/(mol K)] Phi_S on the engine's scale at the anchor
        std::string hSource, sSource;   // the rows and pages the constants come from
        std::string hOwed, sOwed; // why it is NOT established (empty when it is)
    };

    PatekLiBr() = default;

    //- Read the formulation record and the water record (its `vaporPressure`);
    //  refuses by name a missing block, a length mismatch, reducing constants
    //  that disagree, and any check value off by more than one unit of its last
    //  printed digit.  With the salt's component record (`saltRec`, e.g.
    //  components/LiBr.dat) the salt datum is loaded from the record's
    //  `saltDatum` and `anchors`; without it, Bh() and Bs() refuse.
    static PatekLiBr fromRecord(const DictPtr& rec, const DictPtr& waterRec,
                                const std::string& where,
                                const DictPtr& saltRec = nullptr);

    const std::string& citation() const { return citation_; }
    const std::string& solubilityCitation() const { return solCitation_; }
    const std::string& salt() const { return salt_; }

    //  ---- the paper's equations, molar, no window ------------------------
    scalar ps(scalar T) const;                     // Eq. (28) [Pa], extrapolated below Tt
    scalar theta(scalar T, scalar x) const;        // Eq. (1)  [K]
    scalar p  (scalar T, scalar x) const { return ps(theta(T, x)); }
    scalar rho(scalar T, scalar x) const;          // Eq. (2)  [mol/m3]
    scalar cp (scalar T, scalar x) const;          // Eq. (3)  [J/(mol K)]
    scalar h  (scalar T, scalar x) const;          // Eq. (4)  [J/mol]
    scalar s  (scalar T, scalar x) const;          // Eq. (5)  [J/(mol K)]
    scalar rhoWater(scalar T) const;               // Eq. (29) [mol/m3]
    scalar cpWater (scalar T) const;               // Eq. (30) [J/(mol K)]
    scalar hWater  (scalar T) const;               // Eq. (31) [J/mol]
    scalar sWater  (scalar T) const;               // Eq. (32) [J/(mol K)]

    //  ---- the SALT's apparent molar quantities, paper's datum -------------
    //  Phi_Y(T, m) = [Y_solution - n_w Y'(T)] / n_s = [Y(T,x) - (1-x) Y'(T)] / x
    //             = Yc sum a_i x^(m_i - 1) (xShift-x)^n_i (Tc/(T-T0))^t_i,
    //  Y = h, s; per mole of salt; m the molality [mol/kg water, on the
    //  record's M_water].  Finite at m = 0 (every m_i >= 1, held at load).
    scalar PhiH(scalar T, scalar molality) const;  // [J/mol salt]
    scalar PhiS(scalar T, scalar molality) const;  // [J/(mol salt K)]
    scalar xOfMolality(scalar molality) const;
    scalar molalityOfX(scalar x) const;

    //  ---- the salt datum (see SaltDatum) ---------------------------------
    scalar Bh() const;                             // refuses when not established
    scalar Bs() const;                             // refuses when not established
    const SaltDatum& saltDatum() const { return datum_; }

    //  ---- composition (Eqs. 6-8) --------------------------------------
    scalar xOfW(scalar w) const;
    scalar wOfX(scalar x) const;
    scalar molarMass(scalar x) const { return x * Msalt_ + (1.0 - x) * Mw_; }   // [kg/mol]
    scalar Msalt() const { return Msalt_; }
    scalar Mwater() const { return Mw_; }

    //  ---- the window and the crystallisation line ---------------------
    scalar Tmin() const { return Tmin_; }
    scalar Tmax() const { return Tmax_; }
    scalar wMax() const { return wMax_; }
    const std::vector<CrystalPoint>& crystallisation() const { return cryst_; }   // sorted by w
    //- The margin to crystallisation at (T, w); refuses (throws) when w is
    //  beyond the last measured point, where no margin can be stated.
    Margin crystallisationMargin(scalar T, scalar w) const;

    //- THE door: window, crystallisation, then the properties per kg.
    MassState atMass(scalar T, scalar w) const;

    //- The paper's check values as reproduced at load.
    const std::vector<CheckRow>& checks() const { return checks_; }

private:
    std::string citation_, solCitation_, salt_;
    scalar Msalt_ = 0.0, Mw_ = 0.0;
    scalar Tc_ = 0.0, pc_ = 0.0, Tt_ = 0.0, T0_ = 0.0, xShift_ = 0.0;
    scalar rhoc_ = 0.0, cpt_ = 0.0, hc_ = 0.0, sc_ = 0.0;
    Terms pT_, rhoT_, cpT_, hT_, sT_;
    Series rhoW_, cpW_, hW_, sW_;
    //  Eq. (28) from the water record.
    scalar psTc_ = 0.0, psPc_ = 0.0;
    std::vector<scalar> psE_, psA_;
    scalar Tmin_ = 0.0, Tmax_ = 0.0, wMax_ = 0.0;
    std::vector<CrystalPoint> cryst_;
    std::vector<CheckRow> checks_;
    SaltDatum datum_;

    scalar Tcryst_(scalar w) const;
    void loadSaltDatum_(const DictPtr& rec, const DictPtr& saltRec, const std::string& where);
};

} // namespace electrolyte
} // namespace Choupo
