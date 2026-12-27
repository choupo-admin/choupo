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
\*---------------------------------------------------------------------------*/

#include "propertyOps/PhasePlacement.H"

#include "core/Advisory.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/PureSaturation.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/flash/PureSaturationPlateau.H"
#include "unitOperations/flash/StreamEquilibrium.H"

#include <cmath>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace propertyOps {

namespace {

//  Relative, on the saturation pressure.  Two published laws of one fluid put
//  the line up to half a per cent apart (water: the record's own law against
//  the reference formulation's), so a state this near is not placed at all.
constexpr scalar onTheLine = 1.0e-2;

Placement placePure(const ThermoPackage& thermo, std::size_t i, scalar T, scalar P)
{
    Placement r;
    const PureSaturation s = pureSaturationPressure(thermo, i, T);
    std::ostringstream w;
    if (s.value)
    {
        const scalar ps = *s.value;
        r.saturationP = ps;
        r.place = P > ps * (1.0 + onTheLine) ? PhasePlace::liquid
                : P < ps * (1.0 - onTheLine) ? PhasePlace::vapour
                                             : PhasePlace::both;
        w << "the saturation pressure of " << thermo.comp(i).name()
          << " at that T is " << ps << " Pa";
    }
    else if (s.why == SaturationMiss::aboveCritical)
    {
        r.place = PhasePlace::fluid;
        w << "T is at or above the critical temperature of "
          << thermo.comp(i).name() << ", " << thermo.comp(i).Tc() << " K";
    }
    r.why = w.str();
    return r;
}

Placement placeMixture(const ThermoPackage& thermo, scalar T, scalar P,
                       const sVector& z)
{
    Placement r;
    std::string deferred;                // the package's refusal, not ours to publish
    const auto fs = flashState::equilibriumAt(T, P, z, false, 0.0, thermo,
                                              "phase placement", "placement", &deferred);
    if (!fs) return r;
    if (fs->liquidLiquid)
    {
        r.place = PhasePlace::liquid;
        r.why   = "the flash of the composition gives two liquids and no vapour";
        return r;
    }
    const scalar v = fs->threePhase ? fs->betaVapor : fs->V_over_F;
    r.place = v <= 1.0e-9       ? PhasePlace::liquid
            : v >= 1.0 - 1.0e-9 ? PhasePlace::vapour
                                : PhasePlace::both;
    r.why = "the isothermal flash of the composition gives a vapour fraction of "
          + std::string(r.place == PhasePlace::liquid ? "0" : r.place == PhasePlace::vapour ? "1"
                                                                            : std::to_string(v));
    return r;
}

[[noreturn]] void refuse(const std::string& key, const char* owner, const char* placed,
                         const std::string& why, const std::string& instead,
                         scalar T, scalar P)
{
    std::ostringstream m;
    m << "property '" << key << "' belongs to the " << owner
      << ", and at T = " << T << " K, P = " << P << " Pa the package places this"
         " composition in the " << placed << " (" << why << ").  " << instead;
    throw PropertyDomainError(PropertyDomainError::Kind::invalidState, m.str());
}

} // namespace

Placement placeState(const ThermoPackage& thermo, scalar T, scalar P,
                     const sVector& z)
{
    //  A question about the state, not a state the run publishes: what a
    //  correlation has to say on the way is said where a value is printed.
    AdvisoryFrame trial("phase placement", true);
    try
    {
        if (const auto only = flashState::soleComponent(z))
            return placePure(thermo, *only, T, P);
        return placeMixture(thermo, T, P, z);
    }
    catch (const std::exception&)
    {
        return {};      // the package refuses the state: not placed, and no number
    }                   // is taken from the refusal (the key asks its own question)
}

void requireVapour(const std::string& key, const ThermoPackage& thermo,
                   scalar T, scalar P, const sVector& z)
{
    const Placement p = placeState(thermo, T, P, z);
    if (p.place == PhasePlace::liquid)
        refuse(key, "VAPOUR", "LIQUID", p.why,
               "Ask the liquid key of the same property, or a state the package"
               " places in the vapour.", T, P);
}

void requireLiquid(const std::string& key, const ThermoPackage& thermo,
                   scalar T, scalar P, const sVector& z)
{
    const Placement p = placeState(thermo, T, P, z);
    if (p.place == PhasePlace::vapour)
        refuse(key, "LIQUID", "VAPOUR", p.why,
               "Raise the pressure, ask the vapour key of the same property, or"
               " declare `liquidAt saturation;` in the `state {}` block to read"
               " the saturated liquid at that T.", T, P);
}

} // namespace propertyOps
} // namespace Choupo
