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
    Choupo::propertyOps

Description
    THE PROPERTY GROUPS OF TRANSPORT as keys of the property bench (DEV.md
    C740): what a dimensionless number is made of, and the number, both from
    one call so a page or a table divides nothing.

      liquid                                 vapour
      kinematic_viscosity_liquid  (nu_L)     kinematic_viscosity  (nu)     m2/s
      thermal_diffusivity_liquid  (alpha_L)  thermal_diffusivity  (alpha)  m2/s
      Pr_liquid                              Pr                            -
      Sc_liquid_<solute>_in_<solvent>        Sc_gas_<i>                    -
      Le_liquid_<solute>_in_<solvent>        Le_gas_<i>                    -
      cp_mass_liquid                         cp_mass_vapour                J/(kg K)
                                             rho_vapour                    kg/m3
    and, on a declared `scales { velocity <u>; length <L>; }`:
      Re_liquid                              Re
      Pe_heat_liquid                         Pe_heat
      Pe_mass_liquid_<solute>_in_<solvent>   Pe_mass_gas_<i>

    THE INPUTS.
      * Liquid density, viscosity, conductivity and diffusivity: the one door
        the units use (thermo/LiquidPropertyDoor.H), for a pure fluid as for a
        mixture.  `<solute>_in_<solvent>` is the value at infinite dilution, so
        the liquid holds the solvent and nothing but the solute beside it.
      * Vapour: the package's density and its `transport { vapour { } }`
        models at (T, P).  `<i>` is the effective diffusivity of a NAMED
        component in the mixture (`D_G_effective_<i>`), never the pair of the
        first two components.
      * cp per mass.  A `pureFluids {}` component: its own formulation, at the
        phase asked.  Otherwise a liquid takes the mole-fraction mean of the
        records' liquid heat capacities (no excess term), and a vapour the
        ideal-gas mean plus the temperature derivative of the residual enthalpy
        of the equation of state (exactly zero for an ideal gas).

    Each input that is refused refuses the group, by the name of both.  The run
    prints, once for each composition and set of sources, the group's formula
    with the numbers that entered it and where each came from.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <string>

namespace Choupo {

class ThermoPackage;

namespace propertyOps {

struct Scales
{
    bool   declared = false;
    scalar velocity = 0.0;      // [m/s]
    scalar length   = 0.0;      // [m]
};

namespace transportKeys {

enum class Phase { none, vapour, liquid };

//  The phase a group key belongs to; `none` for a key that is not one.
Phase phaseOf(const std::string& key);

//  Does the key read `scales {}` (Re and Pe)?
bool readsScales(const std::string& key);

//  SI unit, "-" for a number, "" for a key that is not one of these.
std::string unitOf(const std::string& key);

scalar value(const std::string& key, const ThermoPackage& thermo, scalar T,
             scalar P_Pa, const sVector& z, const Scales& scales);

} // namespace transportKeys
} // namespace propertyOps
} // namespace Choupo
