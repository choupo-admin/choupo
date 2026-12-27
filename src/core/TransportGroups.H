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
Namespace
    Choupo::dimensionless

Description
    The transport groups that thermo/Dimensionless.H does not hold, in the same
    namespace, beside its Reynolds, Prandtl and Schmidt numbers.  Stateless
    inline functions, SI throughout, one definition each:

        nu    = mu / rho             (kinematic viscosity, momentum)   [m2/s]
        alpha = k / (rho cp)         (thermal diffusivity, heat)       [m2/s]
        Le    = alpha / D = Sc / Pr  (heat / mass)
        Pe    = u L / (alpha or D)   (carried by the flow / diffused)

    cp is MASS-specific [J/(kg K)], as in the Prandtl number.

    The file is in core because it needs no thermodynamics; the two files may
    become one.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

namespace Choupo {
namespace dimensionless {

//  nu = mu / rho.  mu [Pa s], rho [kg/m3].
inline scalar kinematicViscosity(scalar mu, scalar rho)
{
    return mu / rho;
}

//  alpha = k / (rho cp).  k [W/(m K)], rho [kg/m3], cp MASS-SPECIFIC [J/(kg K)].
inline scalar thermalDiffusivity(scalar k, scalar rho, scalar cp)
{
    return k / (rho * cp);
}

//  Le = alpha / D.  Both [m2/s].
inline scalar lewis(scalar alpha, scalar D)
{
    return alpha / D;
}

//  The same number where only the two groups are at hand: Le = Sc / Pr.
inline scalar lewisFromGroups(scalar Sc, scalar Pr)
{
    return Sc / Pr;
}

//  Pe = u L / diffusivity: alpha gives the thermal Peclet number, D the mass
//  one.  u [m/s], L [m], diffusivity [m2/s].
inline scalar peclet(scalar u, scalar L, scalar diffusivity)
{
    return u * L / diffusivity;
}

} // namespace dimensionless
} // namespace Choupo
