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
Description
    THE VOLUME OF A STREAM WHOSE PHASES MOVE TOGETHER (homogeneous, no slip):

        Q = m_L / rho_L + m_V / rho_V          [m3/s]      rho = m / Q

    One home for the machines and the valve, which publish it as `massFlow`,
    `Q_in`, `Q_out`, `rho_in`, `rho_out`, `volumeRatio`.  The split (vapour
    fraction, x, y) is the caller's; the vapour density is
    `ThermoPackage::density`, the liquid's the property door's, over the
    components that HAVE a liquid density (`pricedDensity`, the choice the
    storage tank makes: H2 and N2 dissolved in liquid ammonia have none), said
    once per run.  A density that cannot be had THROWS; the caller publishes
    nothing and prints the reason.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <string>

namespace Choupo {

class ThermoPackage;

namespace homogeneousVolume {

struct End
{
    scalar m     = 0;     // [kg/s]
    scalar Q     = 0;     // [m3/s]
    scalar rhoL  = 0;     // [kg/m3]  0: no liquid
    scalar rhoV  = 0;     // [kg/m3]  0: no vapour
    scalar xMass = 0;     // vapour mass fraction
    scalar rho() const { return m / Q; }
};

//  `who` heads the note about components left out ("valve", "compressor").
//  F [kmol/s]; vf the molar vapour fraction (1e-12 of an edge is that edge);
//  x, y the phase compositions (either is unread when its phase is absent).
End of(const std::string& who, const ThermoPackage& thermo, scalar F,
       scalar T, scalar P, scalar vf, const sVector& x, const sVector& y);

} // namespace homogeneousVolume
} // namespace Choupo
