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
Class
    Choupo::electrolyte::Meissner

Description
    Meissner's reduced-activity-coefficient (q) method, props-grade, per ion on
    the molality scale (registered "meissner", `activityModel meissner;`).  It
    IS-A AqueousActivity.  An ENGINEERING correlation, wider in ionic strength
    than Bromley's (to saturation, I ~ 15) but looser, and NOT one excess-Gibbs
    surface in a mixture: it supplies gamma_i and an osmotic coefficient from
    TWO separate correlations, and so it can never feed the caloric door
    (enthalpy and entropy from the activity model REFUSE it, by name).

    WHAT IS WHOSE ---------------------------------------------------------------
    Single salt (Kusik & Meissner 1978, printed in Meissner 1980 eq. (4)):
        Gamma0 = [1 + B (1 + 0.1 I)^q - B] Gamma*,      B = 0.75 - 0.065 q
        log Gamma* = -A sqrt(I) / (1 + C sqrt(I)),      C = 1 + 0.055 q exp(-0.023 I^3)
        Gamma = g(+-)^(1/(z+ z-)).
    q(T): Meissner 1980 eq. (5), q_t = q25 [1 - 0.0027 (t - 25)/(z+ z-)], t in C,
    stated 25-120 C; where a pair carries the cubic q(T) of Cisternas &
    Galleguillos 1989 (eq. 5, T in K) and T is inside the window that cubic was
    fitted on, the cubic is PREFERRED (with the true Debye-Hueckel A(T) it was
    fitted with).  Each choice is announced once per pair.  The eq. (5) rule has
    the WRONG SIGN of d q/dT for NaCl, KCl, KBr, NaBr, BaCl2, NaOH (the cubic
    is the evidence): gamma stays inside the 25 % band, a derived ENTHALPY
    would not -- hence the caloric refusal.
    Mixture, per ion (Kusik & Meissner 1978, handbook eq. 5.28), Gamma0 of every
    cation-anion pair at the TOTAL ionic strength and the pair's own q(T):
        ln g_i = z_i^2 ln10 sum_j V_ij (I_j / I) log Gamma0_ij,
        V_ij = (z_i + z_j)^2 / (2 z_i z_j),   I_j = m_j z_j^2 / 2,
    j over the ions of opposite sign.  Its single-salt limit is
    (nu+ ln g+ + nu- ln g-)/nu = z+ z- ln Gamma0 EXACTLY (an identity, verify()).
    Water: sum(m) phi = sum_ij W_ij Phi_ij(I), with, for one salt, the
    Gibbs-Duhem integral (Meissner 1980 eq. 6, ln where the paper prints log)
        Phi(I) = 2 I/(z+ z-) + 2 INT_0^I I' d ln Gamma0,
    and for a mixture W_ij = (I_i I_j / I^2)(z_i + z_j)^2/(z_i z_j) (handbook
    eq. 5.31, residue r omitted): a SEPARATE correlation, labelled so in the
    run, not the Gibbs-Duhem partner of the per-ion gammas.

    PARAMETERS: data/standards/parameters/Meissner/pairs/<cation>-<anion>.dat
    (q25, max-I class, optional cubic q(T)); a pair with no record is ESTIMATED
    (q = 0: the extended Debye-Hueckel curve) and announced by name.

    Meissner & Tester, IEC Proc. Des. Dev. 11 (1972) 128; Meissner, Kusik &
    Tester, AIChE J. 18 (1972) 661; Meissner, ACS Symp. Ser. 133 (1980) 495;
    Cisternas & Galleguillos, AIChE J. 35 (1989) 1215.
\*---------------------------------------------------------------------------*/

#pragma once

#include "thermo/electrolyte/AqueousActivity.H"

#include <string>

namespace Choupo {
namespace electrolyte {

class Meissner : public AqueousActivity
{
public:
    const std::string& modelName() const override;
    const std::string& pHScale() const override;
    ActivityDomain validityDomain() const override;
    ActivityResult evaluate(const IonState& st, double T) const override;
    void announceParameters(const IonState& st, std::ostream& os) const override;
    PairComplexes pairComplexes(const std::string& cation,
                                const std::string& anion) const override;

    //  log10 Gamma0(I) of the analytic curve for q and the Debye-Hueckel slope A.
    static double logGamma0(double I, double q, double A);

    //  q of a pair at T (K): cubic inside its window, else the eq. (5) rule;
    //  `how` (optional) receives the choice by name.
    static double qAt(const std::string& cation, const std::string& anion,
                      int zc, int za, double T, std::string* how = nullptr);

    //  The self-test printed by the ionActivity op:
    //    devSplit  max |(nu+ ln g+ + nu- ln g-)/nu - z+ z- ln Gamma0| over
    //              1-1, 2-1, 1-2 salts, I = 0.1 .. 9, at 25 and 80 C (identity);
    //    devGD     max |Phi_model - Phi_FD| : sum(m) phi of the model against
    //              2/(z z) + 2 I d ln Gamma0/dI differentiated by finite
    //              difference (Gibbs-Duhem, single salt);
    //    devKCl    |Gamma0(KCl, 80 C, 4 mol/kg) - 0.55571|, the handbook's
    //              printed value (rule eq. 5, A = 0.5107);
    //    devQ100   max |q_100 - printed| over Meissner's Table III (HCl 5.33,
    //              MgCl2 2.61, Al2(SO4)3 0.35).
    struct Check { double devSplit = 0.0, devGD = 0.0, devKCl = 0.0, devQ100 = 0.0; };
    static Check verify(int verbosity = 0);
};

} // namespace electrolyte
} // namespace Choupo
