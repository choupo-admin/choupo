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
    Choupo::DissolutionAnchor (implementation) -- see DissolutionAnchor.H
\*---------------------------------------------------------------------------*/

#include "thermo/phase/DissolutionAnchor.H"

#include "core/Constants.H"
#include "thermo/electrolyte/SaltFromCatalogue.H"

#include <cmath>
#include <stdexcept>

namespace Choupo {

DissolutionAnchor::DissolutionAnchor(std::string owner, std::string phase,
    std::vector<std::pair<std::string, scalar>> bridge, scalar dHdiss,
    std::optional<scalar> logK25)
  : owner_(std::move(owner)), phase_(std::move(phase)), bridge_(std::move(bridge)),
    dHdiss_(dHdiss), logK25_(logK25)
{}

scalar DissolutionAnchor::h298() const
{
    std::call_once(hOnce_, [this]
    {
        double hf = 0.0, cp = 0.0;
        std::string missing;
        if (!electrolyte::ionAqReference(bridge_, hf, cp, &missing))
            throw std::runtime_error("Component '" + owner_ + "': the enthalpy of"
                " solidPhases." + phase_ + " is Sum nu hfAq - dissolutionEnthalpy,"
                " and aqueous species '" + missing + "' carries no `hfAq`"
                " (species/" + missing + ".dat)");
        h298_ = hf - dHdiss_;
    });
    return h298_;
}

scalar DissolutionAnchor::s298() const
{
    if (!logK25_)
        throw std::runtime_error("Component '" + owner_ + "': solidPhases."
            + phase_ + " has no `equilibrium { logK25 }`, so its dissolution has"
            " an enthalpy and no Gibbs energy; the crystal's entropy is not"
            " available");
    std::call_once(sOnce_, [this]
    {
        double sAq = 0.0;
        std::string missing;
        if (!electrolyte::ionAqEntropy(bridge_, sAq, &missing))
            throw std::runtime_error("Component '" + owner_ + "': the entropy of"
                " solidPhases." + phase_ + " is Sum nu sAq - dS_diss, and aqueous"
                " species '" + missing + "' carries no `sAq`"
                " (species/" + missing + ".dat)");
        const scalar dG = -constant::R * 298.15 * std::log(10.0) * *logK25_;
        s298_ = sAq - (dHdiss_ - dG) / 298.15;
    });
    return s298_;
}

} // namespace Choupo
