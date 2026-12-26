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
    WHERE THE PACKAGE PLACES A STATE (T, P, z), for the properties catalogue:
    a transport key that belongs to one phase is not answered at a state that
    is wholly the other one (DEV.md C742).

    The defect it was written for: `viscosity` is the VAPOUR viscosity.  Asked
    of ethylene glycol at 298.15 K and 1 bar, a liquid whose vapour pressure is
    about 12 Pa, it answered 6.74e-6 Pa s at exit 0; the liquid's viscosity is
    2500 times that.  The low-pressure gas models carry no pressure, so
    nothing in them can notice.  A `pureFluids {}` component already refused
    (ThermoPackage::pureFluidVapourTransport); this is the same rule for every
    other package.

    HOW A STATE IS PLACED.  No equation is written here.
      * ONE component: P against its saturation pressure at T, from the one
        home of that pressure (thermo/PureSaturation.H).  On the line, within
        1e-6 of the pressure, both phases exist.  At or above the critical
        temperature there is one fluid phase.
      * A MIXTURE: the isothermal flash of the state
        (unitOperations/flash/StreamEquilibrium.H `equilibriumAt`), the reading
        every report prices an undeclared stream with.  Between bubble and dew
        both phases exist.
    A package that has no vapour, no saturation curve for the component, or
    refuses the state, does not place it.  Then nothing is refused here: a
    state nobody placed is not evidence against the key.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <string>

namespace Choupo {

class ThermoPackage;

namespace propertyOps {

enum class PhasePlace
{
    liquid,      // wholly liquid
    vapour,      // wholly vapour
    both,        // on the saturation line, or between bubble and dew
    fluid,       // one component at or above its critical temperature
    unplaced     // the package does not say
};

struct Placement
{
    PhasePlace  place = PhasePlace::unplaced;
    std::string why;       // the comparison that placed it, for the refusal
    scalar      saturationP = 0.0;   // [Pa] one component below Tc: its line at T; else 0
};

Placement placeState(const ThermoPackage& thermo, scalar T, scalar P_Pa,
                     const sVector& z);

//  Refuse, by name, a key of the VAPOUR at a state placed in the liquid
//  (`requireVapour`), or a key of the LIQUID at a state placed in the vapour
//  (`requireLiquid`).
void requireVapour(const std::string& key, const ThermoPackage& thermo,
                   scalar T, scalar P_Pa, const sVector& z);
void requireLiquid(const std::string& key, const ThermoPackage& thermo,
                   scalar T, scalar P_Pa, const sVector& z);

} // namespace propertyOps
} // namespace Choupo
