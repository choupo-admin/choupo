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
File
    src/thermo/PureSaturation.H

Description
    THE SATURATION RELATION OF A PURE COMPONENT ON A PACKAGE, T at P and P at
    T: the ONE home of every saturation temperature or pressure the engine
    publishes for a pure fluid.

    A pure fluid has one saturation line per package, the one on which the
    package's own K-value is 1.  Which equation draws it:

      pureFluidMethod    the component has a declared `pureFluids {}` method:
                         the method's own line inside its window (IF97 region
                         4, a Helmholtz equation's Maxwell solution);
      equationOfState    formulation phiPhi: ln phi_L(T,P) = ln phi_V(T,P),
                         the two roots of the equation of state;
      vapourPressure     every other package: Psat(T) = P on the record's
                         correlation.  There K = Psat phi_sat Poynting/(phi P)
                         is 1 at P = Psat by construction.

    Before this file a valve solved ln K = 0 and a phase changer inverted the
    record's correlation.  On propane + Peng-Robinson at 3.45 bar they gave
    263.17 K and 262.23 K, and the "saturated vapour" of the second was a
    liquid to the flash that read it.

    A SINGLE-ROOT STATE IS NOT SATURATION.  Where the equation of state has
    one volume root, phi_L and phi_V are the same number (or one is a
    pseudo-root), so K = 1 says nothing.  The search accepts only a state with
    two distinct, real roots.

    No value is returned without the reason (`SaturationMiss`), so a unit's
    refusal can say the true one.

    NOT this relation, on purpose: `ThermoPackage::Psat`, the record's (or the
    method's) vapour-pressure CURVE, which is a term of the gamma-phi K-value
    and the property `Psat_<component>`; and
    `saturationCurveSeed` (thermo/SaturationCurves.H), a starting guess.

    Theory Guide: sec:pure-saturation.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <cstddef>
#include <optional>
#include <string>

namespace Choupo {

class ThermoPackage;

enum class SaturationLaw { pureFluidMethod, equationOfState, vapourPressure };

enum class SaturationMiss
{
    none,           // there is a value
    noCurve,        // nothing in the package gives this component a line
    aboveCritical,  // at or above the component's critical point
    belowBracket,   // below the lowest temperature searched
    noTwoRoots,     // the equation of state shows no two-phase state there
    notConverged    // two roots, but ln K = 0 was not met within the noise
};

struct PureSaturation
{
    std::optional<scalar> value;                 // [K] or [Pa]
    SaturationLaw  law  = SaturationLaw::vapourPressure;
    SaturationMiss why  = SaturationMiss::none;
    scalar         Tlow = 0.0;                   // lowest T searched [K]
};

//  Which equation answers for component i on this package.
SaturationLaw saturationLaw(const ThermoPackage& thermo, std::size_t i);

//  T [K] at which pure component i saturates at P [Pa].
PureSaturation pureSaturationTemperature(const ThermoPackage& thermo,
                                         std::size_t i, scalar P_Pa);

//  P [Pa] at which pure component i saturates at T [K].
PureSaturation pureSaturationPressure(const ThermoPackage& thermo,
                                      std::size_t i, scalar T_K);

//  The same pressure [Pa] for a reader that needs a number for a species above
//  its own critical temperature too (a dissolved gas in a pump's NPSH sum):
//  the relation where it has a value, the continued vapour-pressure curve
//  (announced by the curve itself) where it has none.
scalar saturationPressureOrCurve(const ThermoPackage& thermo, std::size_t i,
                                 scalar T_K);

} // namespace Choupo
