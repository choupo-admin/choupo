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

#include "unitOperations/HomogeneousVolume.H"

#include "thermo/LiquidPropertyDoor.H"
#include "thermo/PricedDensity.H"
#include "thermo/ThermoPackage.H"

#include <cmath>
#include <iomanip>
#include <iostream>
#include <stdexcept>

namespace Choupo {
namespace homogeneousVolume {

namespace {

scalar molarMass(const ThermoPackage& thermo, const sVector& c)      // kg/kmol
{
    scalar m = 0.0, s = 0.0;
    for (std::size_t i = 0; i < thermo.n(); ++i)
        if (i < c.size() && c[i] > 0.0) { m += c[i] * thermo.comp(i).MW(); s += c[i]; }
    return s > 0.0 ? m / s : 0.0;
}

scalar liquidRho(const std::string& who, const ThermoPackage& thermo,
                 scalar T, scalar P, const sVector& x)
{
    const auto sel = pricedDensity::select(thermo, T, P, x, DensityPhase::Liquid);
    if (!(sel.keptFraction > 0.0))
        throw std::runtime_error("no component of the liquid has a liquid density");
    static bool announced = false;
    if (sel.droppedFraction > 0.0 && !announced)
    {
        std::cout << "[" << who << "] liquid density priced without "
                  << sel.dropped << " (mole fraction "
                  << std::scientific << std::setprecision(3)
                  << sel.droppedFraction << std::fixed
                  << "): no liquid density exists for them at " << T
                  << " K; their mass is carried at the density of the rest\n";
        announced = true;
    }
    return liquidProperty::evaluate(thermo, liquidProperty::Property::density,
                                    T, P, sel.zPriced, nullptr, sel.dropped).value;
}

} // namespace

End of(const std::string& who, const ThermoPackage& thermo, scalar F,
       scalar T, scalar P, scalar vf, const sVector& x, const sVector& y)
{
    constexpr scalar edge = 1.0e-12;
    const scalar beta = vf <= edge ? 0.0 : vf >= 1.0 - edge ? 1.0 : vf;
    End e;
    const scalar mV = beta > 0.0 ? beta * F * molarMass(thermo, y) : 0.0;
    const scalar mL = beta < 1.0 ? (1.0 - beta) * F * molarMass(thermo, x) : 0.0;
    e.m = mL + mV;
    if (mL > 0.0) { e.rhoL = liquidRho(who, thermo, T, P, x);  e.Q += mL / e.rhoL; }
    if (mV > 0.0)
    {
        e.rhoV = thermo.density(T, P, y, DensityPhase::Vapour);
        e.Q += mV / e.rhoV;
    }
    e.xMass = e.m > 0.0 ? mV / e.m : 0.0;
    if (!(e.Q > 0.0) || !std::isfinite(e.Q))
        throw std::runtime_error("non-physical volumetric flow");
    return e;
}

} // namespace homogeneousVolume
} // namespace Choupo
