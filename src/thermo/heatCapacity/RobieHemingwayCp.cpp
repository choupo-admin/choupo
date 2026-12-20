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

#include "RobieHemingwayCp.H"
#include "core/Advisory.H"

#include <cmath>
#include <iostream>
#include <stdexcept>

namespace Choupo {

RobieHemingwayCp::RobieHemingwayCp(const DictPtr& dict)
{
    owner_ = dict->lookupWordOrDefault("owner", "");
    const std::string who = "robieHemingway Cp"
        + (owner_.empty() ? std::string() : " of '" + owner_ + "'");

    const auto c = dict->lookupList("coefficients");
    if (c.size() != 5)
        throw std::runtime_error(who + ": 'coefficients' must be the 5 values"
            " (A1 A2 A3 A4 A5) of Cp = A1 + A2 T + A3 T^-2 + A4 T^-0.5 + A5 T^2"
            " [J/(mol K)]; write 0 for a column the table leaves blank");
    A1_ = c[0]; A2_ = c[1]; A3_ = c[2]; A4_ = c[3]; A5_ = c[4];

    //  The source prints a range beside every row, so the record states it.
    const auto r = dict->lookupList("Trange");
    if (r.size() != 2 || !(r[0] > 0.0) || !(r[1] > r[0]))
        throw std::runtime_error(who + ": 'Trange' must hold (Tmin Tmax) in K,"
            " 0 < Tmin < Tmax, the range the table prints beside the row");
    Tmin_ = r[0]; Tmax_ = r[1];
}

void RobieHemingwayCp::requirePositive(scalar T)
{
    if (!(T > 0.0))
        throw std::runtime_error("robieHemingway Cp: asked at T <= 0 K");
}

void RobieHemingwayCp::noteRange(scalar T) const
{
    if (T >= Tmin_ && T <= Tmax_) return;
    if (announcedOutside_.done()) return;

    deferred::note(&announcedOutside_, [this, T]
    {
        if (!announcedOutside_.claim()) return;
        const std::string who = owner_.empty() ? "robieHemingway Cp"
                                               : "component '" + owner_ + "'";
        const std::string msg = "crystal Cp evaluated at T = " + std::to_string(T)
            + " K, outside its Trange (" + std::to_string(Tmin_) + " "
            + std::to_string(Tmax_) + ") K -- extrapolated, still returned";
        AdvisoryLog::instance().add("validity", "warning", who, msg);
        std::cerr << "[cp] " << who << ": " << msg << "\n";
    });
}

scalar RobieHemingwayCp::Cp(scalar T) const
{
    requirePositive(T);
    noteRange(T);
    return A1_ + A2_*T + A3_/(T*T) + A4_/std::sqrt(T) + A5_*T*T;
}

scalar RobieHemingwayCp::H(scalar T, scalar r) const
{
    requirePositive(T);  requirePositive(r);
    noteRange(T);        noteRange(r);
    return A1_*(T - r) + 0.5*A2_*(T*T - r*r) - A3_*(1.0/T - 1.0/r)
         + 2.0*A4_*(std::sqrt(T) - std::sqrt(r)) + A5_/3.0*(T*T*T - r*r*r);
}

scalar RobieHemingwayCp::S(scalar T, scalar r) const
{
    requirePositive(T);  requirePositive(r);
    noteRange(T);        noteRange(r);
    return A1_*std::log(T/r) + A2_*(T - r) - 0.5*A3_*(1.0/(T*T) - 1.0/(r*r))
         - 2.0*A4_*(1.0/std::sqrt(T) - 1.0/std::sqrt(r)) + 0.5*A5_*(T*T - r*r);
}

} // namespace Choupo
