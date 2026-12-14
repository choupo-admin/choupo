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
    Choupo::electrolyte::Bromley

Description
    Bromley's (1973) ion-interaction activity model on ONE excess-Gibbs surface,
    per ion, on the molality scale (registered "bromley").  It IS-A
    AqueousActivity, so `activityModel bromley;` routes every per-ion gamma and
    the osmotic coefficient through it.  An ENGINEERING family: a 25 C
    correlation (Bromley's eq. 4, B from Table 1 or from the ion values of
    Table 2 by eq. 14), simpler and narrower than Pitzer's, with a stated
    ionic-strength band (6 mol/kg).

    WHAT IS BROMLEY'S AND WHAT IS THIS PROJECT'S -------------------------------
    Bromley's single-salt equation (4), his osmotic coefficient (5)-(7) and
    his ion additivity (14) are his.  His multicomponent equations (16)-(22)
    are NOT Gibbs-Duhem exact (he says so: "reasonably accurate if B is a
    slowly varying function of I") and give no osmotic coefficient, so they
    cannot feed the speciation kernel, whose a_w and whose caloric door need
    a phi and an ln gamma_i from ONE surface.  This class therefore DEFINES
    the mixture surface (the Theory Guide section sec:bromley-engineering
    says it is ours):

        G_ex/(w R T) = g_DH(I) + sum_c sum_a m_c m_a theta_ca(I)
        g_DH(I)      = -2 a [ I - 2 sqrt(I) + 2 ln(1 + sqrt(I)) ],  a = ln10 A
        theta_ca(I)  = (2 Zbar_ca^2 / I^2) INT_0^I ln g(+-),SR,ca(I') dI',
                       Zbar = (|z_c| + |z_a|)/2

    where ln g(+-),SR is the pair's own eq. (4) minus its Debye-Hueckel
    term.  Derivation: for one salt G/(w R T) = nu m (1/m) INT ln g(+-) dm
    and nu_c nu_a m^2 = I^2/(|z_c z_a| Zbar^2); for eq. (4) the integral is
    closed form,

        theta_ca = 2 Zbar^2 ln10 [ (0.06 + 0.6 B) z z K(a_p I) + B/2 ],
        a_p = 1.5/(z z),  K(x) = [ln(1+x) + 1/(1+x) - 1]/x^2.

    So a single salt returns eq. (4) and eq. (5) EXACTLY (verify() proves it
    to round-off), and Bromley's Zbar^2 weighting of (18)-(20) falls out of
    the construction instead of being assumed.  The difference from his
    printed (16)-(22) is the theta' term he neglects.  Then, from the same G,

        ln g_i = (z_i^2/2) [ g_DH' + sum sum m_c m_a theta'_ca ]
                 + sum_(j opposite sign) m_j theta_ij
        phi - 1 = [ I g_DH' - g_DH + sum sum m_c m_a (theta + I theta') ] / sum m

    (Gibbs-Duhem exact: ln g_i is dG/dm_i by construction).  Like-sign pairs
    carry no term (Bromley: "ignore interactions between like charged
    species").

    PARAMETERS: per (cation, anion) the pair's B in precedence
      1. a pair record  data/standards/parameters/Bromley/pairs/<c>-<a>.dat
         (Table 1, fitted to that salt's data);
      2. eq. (14) from the two ion records  .../ions/<ion>.dat  (Table 2:
         B = B+ + B- + d+ d-); announced by name as NOT a fitted salt;
      3. ESTIMATED, B = 0, announced by name.  Nothing is silent.
    Each origin is printed once per run.

    TEMPERATURE (this slice): B is the 25 C value at every T and the
    Debye-Hueckel slope follows the solvent (0.511 x the engine's
    Born-Bjerrum factor); a T beyond +-0.5 K of 25 C is announced.  B(T) by
    Bromley's eq. (33) is the next slice.

    Bromley, L. A., AIChE J. 19 (1973) 313-320.
\*---------------------------------------------------------------------------*/

#pragma once

#include "thermo/electrolyte/AqueousActivity.H"

#include <string>

namespace Choupo {
namespace electrolyte {

class Bromley : public AqueousActivity
{
public:
    const std::string& modelName() const override;
    const std::string& pHScale() const override;
    ActivityDomain validityDomain() const override;
    ActivityResult evaluate(const IonState& st, double T) const override;
    void announceParameters(const IonState& st, std::ostream& os) const override;
    PairComplexes pairComplexes(const std::string& cation,
                                const std::string& anion) const override;

    //  G_ex/(w R T) of the surface for the frozen state (dimensionless, per
    //  kg of water).  Public so that the Gibbs-Duhem check differentiates
    //  the SAME surface the gammas are derived from.
    double excessGibbs(const IonState& st, double T) const;

    //  The self-test, run once by the property op that prints Bromley curves:
    //    devEq4   max |log10 g(+-) model - Bromley eq. (4)|  for a 1-1 (NaCl),
    //             a 2-1 (CaCl2) and a 1-2 (Na2SO4) salt, I = 0.1 .. 6;
    //    devEq5   the same for phi against eq. (5)-(7);
    //    devGD    max over a 4-ion mixture of |ln g_i - dG/dm_i| and
    //             |phi - [1 - (G - sum m_i ln g_i)/sum m]| (finite difference
    //             of G, Richardson-extrapolated).
    struct Check { double devEq4 = 0.0, devEq5 = 0.0, devGD = 0.0; };
    static Check verify(int verbosity = 0);

    //  C698 S5.  Does Bromley carry a B for this pair (a fitted salt, a
    //  bivalent-sulfate row or eq. (14) from the two ion records)?  False
    //  when it would be the ESTIMATED B = 0.  Announces nothing.
    static bool hasPairValue(const std::string& cation, const std::string& anion,
                             bool* fitted = nullptr);

    //  While alive on a thread, evaluate() announces nothing (the side-by-side
    //  table runs Bromley beside a Pitzer case that did not choose it).
    struct QuietScope { QuietScope(); ~QuietScope(); QuietScope(const QuietScope&) = delete; QuietScope& operator=(const QuietScope&) = delete; };
};

} // namespace electrolyte
} // namespace Choupo
