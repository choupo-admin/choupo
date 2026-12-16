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
-------------------------------------------------------------------------------
Namespace
    Choupo::packed::highFlux

Description
    The film model at a finite total flux (C715 E4b, `gasFilm highFlux;`).
    Header-only, no engine dependency, so the standalone test builds on it.

    Mass (Taylor & Kooijman 2014, Mass Transfer in Distillation, eqs 3.73-3.82,
    pp. 116-117; the bootstrap 3.50-3.55, pp. 112-113).  In a film of
    thickness l with fluxes N_i counted positive from the interface (0) to
    the bulk (delta), the mass-transfer rate factor and the correction are

        Phi = N_t / (c_t k),       Xi_0 = Phi / (exp Phi - 1)          (3.74, 3.78)
        N_i = x_i0 N_t + c_t k Xi_0 (x_i0 - x_idelta)                  (3.79 with the
                                                                         bootstrap 3.51)

    and for one species through a stagnant one (N_2 = 0)

        N_1 = c_t k ln((1 - x_1delta)/(1 - x_10))                       (3.82).

    Heat (Ackermann's correction, as Treybal 1980, Mass-Transfer Operations
    3ed, eqs 3.67-3.70, p. 79, with Illustration 3.7, pp. 80-81): the
    sensible heat conducted at the interface into the film is

        q_0 = h Xi(Phi_H) (T_0 - T_delta),   Phi_H = sum_i N_i Cp_i / h,

    the same function of its own rate factor (Treybal writes it with the flux
    toward the interface, h Phi/(1 - exp(-Phi)); the sign of Phi flips).

    Xi(0) = 1 exactly; |Phi| below 1e-8 returns 1 - Phi/2 (the next term,
    Phi^2/12, is below 1e-17), elsewhere Phi/expm1(Phi), which keeps full
    relative precision as Phi -> 0.
\*---------------------------------------------------------------------------*/

#ifndef Choupo_HighFluxFilm_H
#define Choupo_HighFluxFilm_H

#include <cmath>

namespace Choupo
{
namespace packed
{
namespace highFlux
{

// Xi(Phi) = Phi / (exp Phi - 1): the film's correction at the interface
inline double xi(double phi)
{
    if (std::fabs(phi) < 1.0e-8) return 1.0 - 0.5*phi;
    return phi/std::expm1(phi);
}

// The flux of species i from the interface into the bulk, per unit area:
// N_i = y_I N_t + c k Xi(N_t/(c k)) (y_I - y_b); ck in kmol/(m2 s).
inline double flux(double ck, double yI, double yb, double Nt)
{
    return yI*Nt + ck*xi(Nt/ck)*(yI - yb);
}

// The frozen factor F such that N_i = ck F (y_I,i - y_b,i) reproduces the
// film above when the carrier is stagnant and the film carries ONE rate
// factor Phi_t = ln(yc_b / yc_I) (eq 3.82 summed over the transferring set,
// yc = 1 - sum of the transferring fractions; exact for one transferring
// species, the equal-coefficient film for several).  It is the high-flux
// generalisation of the linearised drift 1/(1 - ytilde_t): for one species
// F = 1/(1 - y)_logmean.  Returns NaN when the carrier vanishes on either
// side (no stagnant species: the bootstrap is not Stefan's).
inline double stagnantFactor(double yI, double yb, double ytI, double ytb)
{
    const double ycI = 1.0 - ytI, ycb = 1.0 - ytb;
    if (!(ycI > 0.0) || !(ycb > 0.0)) return std::nan("");
    const double dyt = ytI - ytb;
    // Phi_t = ln(ycb/ycI) = log1p(dyt/ycI): no cancellation at small dyt
    const double phi = std::log1p(dyt/ycI);
    const double dy = yI - yb;
    const double scale = std::fabs(yI) + std::fabs(yb);
    if (!(std::fabs(dy) > 1.0e-12*scale) || !(std::fabs(dyt) > 1.0e-14))
        return 2.0/(ycI + ycb);                   // the zero-driving-force limit
    return xi(phi) + yI*phi/dy;
}

// The linearised drift factor of design section 2.3, for comparison.
inline double linearDrift(double ytI, double ytb)
{
    return 1.0/(1.0 - 0.5*(ytI + ytb));
}

} // namespace highFlux
} // namespace packed
} // namespace Choupo

#endif
