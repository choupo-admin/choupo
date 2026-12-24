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
    Choupo::electrolyte::ExtendedUNIQUAC

Description
    The extended UNIQUAC model of Thomsen and co-workers for aqueous
    electrolytes, served through the speciation framework's per-ion
    AqueousActivity contract as a SET-OWNED model: registered under
    `extendedUNIQUAC/<set>` only (the shape of `eNRTL/Austgen1989`), and
    reading its numbers from data/standards/parameters/ExtendedUNIQUAC/<set>/
    alone (case-local overlay honoured through records::resolveRecord).

    ONE EXCESS GIBBS FUNCTION (Thomsen, Rasmussen & Gani, Chem. Eng. Sci. 51
    (1996) 3675, Appendix eqs. A1-A8; Thomsen, Pure Appl. Chem. 77 (2005)
    531, eqs. 1-18), on the mole-fraction scale over water and every ion:

      G^E/RT = G^C/RT + G^R/RT + G^DH/RT
      G^C/RT  = sum_i x_i ln(phi_i/x_i) - (z/2) sum_i q_i x_i ln(phi_i/theta_i)   (A1)
      G^R/RT  = - sum_i x_i q_i ln( sum_k theta_k psi_ki )                       (A3)
      psi_kl  = exp( -(u_kl - u_ll)/T ),  u_kl = u0_kl + ut_kl (T - 298.15)      (A4, A5)
      G^DH/RT = - x_w M_w (4A/b^3) [ ln(1 + b sqrt I) - b sqrt I + b^2 I/2 ]     (A6)
      I       = (1/2) sum_i x_i z_i^2 / (x_w M_w)                               (2005 eq. 7)
      A(T)    = 1.131 + 1.335e-3 (T-273.15) + 1.164e-5 (T-273.15)^2              (A8)

    with z = 10 and b = 1.5 (kg/mol)^0.5.  Water is symmetric (gamma_w -> 1
    pure); an ion is UNSYMMETRIC (gamma*_i -> 1 at infinite dilution in
    water), its combinatorial and residual parts divided by their values at
    x_w = 1 (2005 eq. 17; compendium 2009 eqs. 6.68-6.69):

      ln gamma*_i = ln gamma^C_i - ln gamma^C,inf_i + ln gamma^R_i
                    - ln gamma^R,inf_i - z_i^2 A sqrt I / (1 + b sqrt I)         (2005 eq. 8)
      ln gamma_w  = ln gamma^C_w + ln gamma^R_w
                    + M_w (2A/b^3) [1 + b sqrt I - 1/(1+b sqrt I) - 2 ln(1 + b sqrt I)]  (2005 eq. 9)

    THE CONVENTIONS THE SOLVER SPEAKS, and where they differ from the paper:
      * molality currency: gamma_i(molal) = gamma*_i x_w (2005 eq. 4), with
        x_w the water mole fraction of the ionic solution;
      * the water activity: a_w = x_w gamma_w, returned as the osmotic
        coefficient phi = -ln a_w / (M_w sum_i m_i) so that the solver's
        a_w = exp(-M_w phi sum m) IS x_w gamma_w;
      * M_w = 18.015e-3 kg/mol, the frame's value (SpeciationSolver's a_w,
        ENRTLActivity::Mw); the papers print no number for it;
      * the Debye-Hueckel term is the model's OWN extended form with b = 1.5,
        not the Pitzer-Debye-Hueckel term of the virial kernels; its A is the
        paper's polynomial on the natural-log basis (A8), not the engine's
        A_phi(eps_w, rho_w) -- the parameters were fitted with it.
    The symmetric combinatorial and residual parts are the SAME mathematics
    as the molecular UNIQUAC (src/thermo/activityCoefficient/UNIQUAC.cpp,
    whose tau_ij = exp(-A_ij/T) is psi with A_ij = (u0_ij - u0_jj) + (ut_ij -
    ut_jj)(T - 298.15)); the code is NOT shared because that class is built
    for MOLECULAR components (a pair catalogue, an ideal default for an
    absent pair, the pair audit), all of which an ion set must refuse.  The
    few lines of the two sums are written here, beside their temperature
    derivatives, from the papers' equations.

    THE ENTHALPY.  The partial molal relative enthalpy is L_i = -R T^2
    d ln gamma_i/dT (1996 eq. 6), the relative enthalpy L = sum n_i L_i and
    the apparent relative molal enthalpy of a salt L_phi = L/n_s (1996 eq. 9).
    The temperature derivatives are ANALYTIC (psi and A in T; the
    combinatorial part has none); verify() holds them to a finite
    difference of the Gibbs function.

    REFUSALS.  A species the set does not carry, or a pair it does not
    print, is refused by name -- never a zero.  A label's charge is its
    engine species record's (species/<label>.dat); a species the set prints
    but the engine has no record of keeps its numbers in the set's records
    and is refused by name at use.  A neutral solute with a record (CO2aq)
    is served as the papers treat it: unsymmetric, no Debye-Hueckel term of
    its own (z = 0), in x_w and in the residual and combinatorial sums.  The temperature window and
    the stated concentration limits of the set are announced, never refused.
\*---------------------------------------------------------------------------*/

#pragma once

#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/SetSolids.H"

#include <functional>
#include <map>
#include <string>
#include <utility>
#include <vector>

namespace Choupo {
namespace electrolyte {

class ExtendedUNIQUAC : public AqueousActivity
{
public:
    explicit ExtendedUNIQUAC(const std::string& set);

    ActivityDomain validityDomain() const override;
    const std::string& modelName() const override { return name_; }
    const std::string& pHScale() const override { return pHScale_; }
    ActivityResult evaluate(const IonState& st, double T) const override;
    std::string domainNote(const IonState& st) const override;
    std::string placeholderNote(
        const std::function<bool(const std::string&)>& present) const override;
    void announceParameters(const IonState& st, std::ostream& os) const override;
    //  X2: every interaction of the set carries its ut term (u = u0 + ut
    //  (T - 298.15)) and A(T) its derivative, so the heat of mixing is always
    //  supplied: L of the state per kg of water, relativeEnthalpy below on
    //  n_w = waterRatio/M_w and n_j = m_j.
    HeatOfMixing heatOfMixing(const IonState& st, double T) const override;
    //  X2: the set carries free ions only (set.dat `complexes ( );`): for any
    //  two of its ions the association is in the parameters, so the tree
    //  network's complex of those two ions is not formed beside it.
    PairComplexes pairComplexes(const std::string& a, const std::string& b) const override;
    //  The same declaration for a complex of the set's ions that is not
    //  written as two of them: CaOH+ is Ca++ - H+ + water in the network.
    bool leavesOut(const std::string& complex) const override;

    //  The set is closed: it owns the whole liquid, so it prices the solids of
    //  its own record and no other (SetSolids.H).
    const SetSolids* setSolids() const override { return &solids_; }

    //  The water molar mass of the frame [kg/mol] (see Description).
    static constexpr double Mw = 18.015e-3;

    //  The excess functions on explicit amounts.  `species[0]` must be the
    //  set's water label ("H2O"); the others are ion labels of the set.  n in
    //  mol (any scale).  ln gamma: rational, gamma_w for water and gamma*_i
    //  for ions.  dlnGammadT: their analytic temperature derivatives [1/K].
    struct Excess
    {
        std::vector<double> lnGamma, dlnGammadT;
    };
    Excess excess(double T, const std::vector<std::string>& species,
                  const std::vector<double>& n) const;

    //  n G*/RT: the unsymmetric excess Gibbs function, evaluated from the
    //  G expressions (A1, A3, A6) minus sum_ions n_i (ln gamma^C,inf_i +
    //  ln gamma^R,inf_i) -- NOT from the ln gammas, so that verify() tests
    //  one against the other.
    double nGstarRT(double T, const std::vector<std::string>& species,
                    const std::vector<double>& n) const;

    //  The relative enthalpy L = -R T^2 d(n G*/RT)/dT [J] from the analytic
    //  derivatives (sum_i n_i L_i, 1996 eq. 9).
    double relativeEnthalpy(double T, const std::vector<std::string>& species,
                            const std::vector<double>& n) const;

    //  Apparent relative molal enthalpy L_phi [J/mol] of one fully
    //  dissociated salt (nu_c cations, nu_a anions) at molality m [mol/kg].
    double apparentRelativeEnthalpy(double T, const std::string& cation, int nuc,
                                    const std::string& anion, int nua, double m) const;

    //  The Debye-Hueckel A of the set at T [(kg/mol)^0.5] and dA/dT.
    double debyeHuckelA(double T) const;
    double debyeHuckelAdT(double T) const;

    //  THE SELF-TEST of the set, run by the property op that prints it:
    //    devDHLL       max over 1-1, 1-2 and 2-1 salts of the set of
    //                  |ln gamma_pm / (-|z+ z-| A sqrt I) - 1| and
    //                  |(phi - 1) / (-|z+ z-| A sqrt I / 3) - 1|, each ratio
    //                  extrapolated to I = 0 from I = 1e-4, 2.5e-5, 6.25e-6 by
    //                  two Richardson steps in sqrt I (the limiting law);
    //    devGibbsDuhem max over a mixture of every usable species of the set
    //                  (the seven ions of Thomsen1996 at fixed amounts, any
    //                  other species of a set at 0.1 mol/kg) of
    //                  |sum_j n_j d ln a_j| / sum_j |n_j d ln a_j| for a
    //                  perturbation of each species (water included);
    //    devPartial    max |ln gamma_k - d(n G*/RT)/dn_k| over the same mixture
    //                  (each activity IS the derivative of the ONE function);
    //    devEnthalpy   max |L_analytic - L_FD| / max(|L|, 1 J) with L_FD
    //                  = -R T^2 d(n G*/RT)/dT by a Richardson central
    //                  difference, at 273.15, 298.15, 343.15 and 383.15 K.
    struct Check
    {
        double devDHLL = 0.0, devGibbsDuhem = 0.0, devPartial = 0.0, devEnthalpy = 0.0;
    };
    Check verify(int verbosity = 0) const;

private:
    //  `refused` non-empty: printed by the set, not usable by the engine
    //  (no engine species record); the text says why, at use.
    struct Sp { double r = 0.0, q = 0.0; int z = 0; std::string refused; };
    struct U  { double u0 = 0.0, ut = 0.0; };

    std::string set_, name_, pHScale_;
    //  set.dat `citation`, windows `TrangeSource`, `maxMolalitySource`; the
    //  species and interactions records' `table`: what the messages cite.
    std::string citation_, TrangeSource_, maxMolalitySource_, tables_;
    double zc_ = 10.0, b_ = 1.5, Tref_ = 298.15;
    double a0_ = 0.0, a1_ = 0.0, a2_ = 0.0, aT0_ = 273.15, ATlo_ = 0.0, AThi_ = 0.0;
    double Tlo_ = 0.0, Thi_ = 0.0;
    std::string water_ = "H2O";
    std::map<std::string, double> maxMolality_;
    std::vector<std::string> withheld_;
    //  set.dat `placeholderPairs`: pairs the paper prints without a fit.
    struct Placeholder { std::string a, b, reason; };
    std::vector<Placeholder> placeholders_;
    bool complexesDeclared_ = false;
    std::vector<std::string> complexes_;
    SetSolids solids_;
    std::map<std::string, Sp> sp_;
    std::map<std::pair<std::string, std::string>, U> u_;   // both orders stored

    const Sp& species(const std::string& label) const;
    const U&  pair(const std::string& a, const std::string& b) const;
    double uAt(const std::string& a, const std::string& b, double T) const;
    void checkSpecies(const std::vector<std::string>& species) const;
};

} // namespace electrolyte
} // namespace Choupo
