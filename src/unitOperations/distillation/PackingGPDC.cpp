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
    Choupo::PackingGPDC -- see PackingGPDC.H for every equation and its source.
\*---------------------------------------------------------------------------*/

#include "PackingGPDC.H"

#include <cmath>
#include <sstream>
#include <stdexcept>

namespace Choupo
{

namespace PackingGPDC
{

namespace
{
constexpr scalar ft = 0.3048;                    // m
constexpr scalar inH2OperFt = 249.0889 / 0.3048; // Pa/m per (in H2O/ft)
}

scalar kisterGillFloodDrop(scalar Fp)
{
    return 0.12 * std::pow(Fp * ft, 0.7) * inH2OperFt;      // Eq 14-142, Fp 1/ft
}

scalar capacityAt(scalar dPZ, scalar FLV)
{
    const scalar x = dPZ / inH2OperFt;                       // in H2O/ft
    const scalar num = 3.8617 * std::pow(x, 0.6609);
    const scalar den = std::pow(1.0 + 6.3763 * std::pow(x, 0.6609 / 0.7206)
                                    * std::pow(FLV, 0.2898), 0.7206);
    return num / den * (1.0 - std::exp(-0.9093 * std::pow(FLV, -0.6819)));   // (6-22)
}

Result evaluate(scalar Fp, scalar UGs, scalar ULs, scalar rhoG, scalar rhoL,
                scalar muL, scalar dPfloodOverride)
{
    if (!(Fp > 0.0) || !(UGs > 0.0) || !(ULs > 0.0) || !(rhoL > rhoG) || !(rhoG > 0.0) || !(muL > 0.0))
    {
        std::ostringstream o;
        o << "GPDC: needs a positive packing factor, gas and liquid loads, densities rho_L > rho_G > 0"
             " and a liquid viscosity; read F_P " << Fp << " 1/m, u_G " << UGs << " m/s, u_L " << ULs
          << " m/s, rho_G " << rhoG << ", rho_L " << rhoL << " kg/m3, mu_L " << muL << " Pa s.";
        throw std::runtime_error(o.str());
    }
    Result r;
    r.FLV = (ULs * rhoL) / (UGs * rhoG) * std::sqrt(rhoG / rhoL);              // (6-25)
    const scalar CS = UGs * std::sqrt(rhoG / (rhoL - rhoG)) / ft;              // (6-24), ft/s
    const scalar nu = muL / rhoL * 1.0e6;                                      // cSt
    r.CP = CS * std::sqrt(Fp * ft) * std::pow(nu, 0.05);                       // (6-23)
    r.dPflood = dPfloodOverride > 0.0 ? dPfloodOverride : kisterGillFloodDrop(Fp);
    r.CPflood = capacityAt(r.dPflood, r.FLV);
    r.floodFraction = r.CP / r.CPflood;
    if (!(r.floodFraction < 1.0))
    {
        r.flooded = true;
        r.dP = r.dPflood;
        return r;
    }
    //  CP rises monotonically with x: bisection in ln x on (1e-6 Pa/m, the flood drop)
    scalar lo = std::log(1.0e-6), hi = std::log(r.dPflood);
    for (int it = 0; it < 200 && hi - lo > 1.0e-12; ++it)
    {
        const scalar mid = 0.5 * (lo + hi);
        if (capacityAt(std::exp(mid), r.FLV) < r.CP) lo = mid; else hi = mid;
    }
    r.dP = std::exp(0.5 * (lo + hi));
    return r;
}

} // namespace PackingGPDC

} // namespace Choupo
