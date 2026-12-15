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
    Choupo::PackingGPDC

Description
    THE GENERALIZED PRESSURE-DROP CORRELATION (GPDC) WITH THE KISTER-GILL
    FLOOD PRESSURE DROP: an alternative pressure-drop and flood law for a
    packed bed, selected by `hydraulics GPDC;` in the `packing {}` block
    (C715 S4h; Theory Guide sec:packing-gpdc).  It replaces ONLY the
    pressure drop, the flood fraction and the flood refusal of the bed's
    model; holdup, area and films stay the model's.

    Sources, read on the page images:
     - the GPDC as an equation: Wang, C. (2015) PhD dissertation, The
       University of Texas at Austin, Eqs (6-22)-(6-25), printed p. 96-97
       (the curve fit of the GPDC chart that the thesis uses for design;
       the thesis does not say which chart it fitted nor cite the fit):
         CP = 3.8617 x^0.6609 / [1 + 6.3763 x^(0.6609/0.7206) F_LV^0.2898]^0.7206
              * [1 - exp(-0.9093 F_LV^-0.6819)]                        (6-22)
         CP = C_S F_P^0.5 nu_L^0.05                                    (6-23)
         C_S = u_G (rho_G/(rho_L - rho_G))^0.5                         (6-24)
         F_LV = (L_m/G_m)(rho_G/rho_L)^0.5                             (6-25)
       in the GPDC's own units (Perry 9th ed. Eq 14-140): C_S ft/s, F_P
       1/ft, nu_L cSt, x = Delta P/Z in inches of water per foot.
     - the flood: Kister & Gill (1991), Perry's Chemical Engineers' Handbook
       9th ed. (2019), Eq (14-142), p. 14-56:
         Delta P_flood = 0.12 F_P^0.7    (in H2O/ft, F_P in 1/ft)
     - F_P is the packing's own constant (Perry Table 14-14 for structured,
       14-13 for random packings), stated by the record under
       `correlations { GPDC { packingFactor <1/m>; } }`.

    Evaluated at the bed's flow parameter: the flood fraction is
    CP / CP(x_flood, F_LV) = u_G / u_G,flood at the same L/G ratio (CP is
    linear in u_G at fixed F_LV); the pressure drop is the root x of (6-22)
    at the operating CP (CP is monotone increasing in x), defined below the
    flood.  1 in H2O/ft = 249.0889 Pa / 0.3048 m = 817.2 Pa/m.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

namespace Choupo
{

namespace PackingGPDC
{

struct Result
{
    scalar FLV = 0.0;            // flow parameter (6-25), -
    scalar CP = 0.0;             // capacity parameter (6-23), GPDC units
    scalar CPflood = 0.0;        // CP of (6-22) at the Kister-Gill flood drop
    scalar dPflood = 0.0;        // Kister-Gill flood pressure drop, Pa/m
    scalar floodFraction = 0.0;  // CP/CPflood = u_G/u_G,flood at this L/G
    scalar dP = 0.0;             // Pa/m, below the flood (the flood drop at or above it)
    bool   flooded = false;
};

//  The flood pressure drop of Kister & Gill (Perry 9th Eq 14-142), Pa/m, for a
//  packing factor Fp in 1/m.
scalar kisterGillFloodDrop(scalar Fp);

//  CP of Eq (6-22) at a pressure drop dPZ [Pa/m] and flow parameter FLV.
scalar capacityAt(scalar dPZ, scalar FLV);

//  SI inputs: Fp 1/m; superficial velocities m/s; densities kg/m3; muL Pa s.
//  dPfloodOverride > 0 replaces the Kister-Gill drop as the flood criterion
//  (the comparison against a measured criterion); 0 = Kister-Gill.
Result evaluate(scalar Fp, scalar UGs, scalar ULs, scalar rhoG, scalar rhoL,
                scalar muL, scalar dPfloodOverride = 0.0);

} // namespace PackingGPDC

} // namespace Choupo
