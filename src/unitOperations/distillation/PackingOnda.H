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
    Choupo::PackingOnda

Description
    The wetted area and the two film coefficients of a RANDOM packing by Onda,
    Takeuchi & Okumoto, J. Chem. Eng. Japan 1 (1968) 56-62 (C715 S1b; Theory
    Guide sec:packing-onda).  Every equation as printed, SI units (the paper's
    kg/m2 hr and m/hr cancel in every group; g = 9.80665 m/s2); L and G are
    the superficial MASS velocities, a_t the packing's total area, d_p its
    NOMINAL size, sigma_c the critical surface tension of its material:

        a_w/a_t = 1 - exp{ -1.45 (sigma_c/sigma)^0.75 (L/(a_t mu_L))^0.1
                           (L^2 a_t/(rho_L^2 g))^-0.05
                           (L^2/(rho_L sigma a_t))^0.2 }                  (1)
        k_L (rho_L/(mu_L g))^(1/3) = 0.0051 (L/(a_w mu_L))^(2/3)
                           (mu_L/(rho_L D_L))^(-1/2) (a_t d_p)^0.4         (2)
        k_G R T/(a_t D_G) = C (G/(a_t mu_G))^0.7 (mu_G/(rho_G D_G))^(1/3)
                           (a_t d_p)^(-2.0)                                (3)

    C = 5.23, and 2.00 "for Raschig rings and Berl saddles smaller than 15 mm"
    (p. 58, the lower group of Fig. 3).  The engine applies 2.00 when the
    record's nominal size is below 15 mm and says so; it does so for any
    packing, which is the paper's own grouping only for rings and saddles.
    k_G R T is the gas-film coefficient on a concentration driving force, m/s
    (the form every film coefficient of the engine takes).

    WHAT ONDA DOES NOT GIVE: hydraulics.  The paper has no pressure drop, no
    holdup and no flooding point, so `model Onda;` takes them from Billet &
    Schultes (PackingBS) on the SAME record and says so on the run; a record
    without the six Billet-Schultes constants is refused by name.  sigma_c is
    not tabulated in the 1968 paper (its symbol list names it); the engine's
    values are those of Bravo & Fair, Ind. Eng. Chem. Process Des. Dev. 21
    (1982) 162, p. 163: ceramic 0.061, steel 0.075, polyethylene 0.033 N/m.
    Validity: the paper states +-20 % on k_L and +-30 % on k_G (p. 61).
\*---------------------------------------------------------------------------*/

#pragma once

#include "PackingRBF.H"

namespace Choupo
{

class PackingOnda
{
public:
    struct Geometry
    {
        scalar ap = 0.0;          // a_t, m2/m3
        scalar dp = 0.0;          // nominal size, m
        scalar sigmaC = 0.0;      // critical surface tension, N/m
    };

    struct Result
    {
        scalar aw = 0.0;          // wetted area, m2/m3
        scalar kL = 0.0;          // m/s
        scalar kG = 0.0;          // m/s on a concentration driving force
        scalar kGconstant = 0.0;  // 5.23 or 2.00
        scalar ReL = 0.0;         // L/(a_w mu_L)
    };

    //  The constant of Eq (3) for a packing of nominal size dp.
    static scalar kGconstantFor(scalar dp);

    static Result evaluate(const Geometry& g, const PackingRBF::State& s);
};

} // namespace Choupo
