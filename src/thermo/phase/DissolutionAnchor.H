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
    Choupo::DissolutionAnchor

Description
    The `dissolution` anchor of a solid phase (named-phases design sec. 3.1,
    slice S4b): the crystal is placed on the elements datum by the ions it
    dissolves to.  At 298.15 K

        H_s = Sum nu_i hfAq_i - dH_diss          (dissolutionEnthalpy, J/mol)
        S_s = Sum nu_i sAq_i  - dS_diss,
        dS_diss = (dH_diss - dG_diss)/298.15,  dG_diss = -R T ln(10) logK25

    The heat is the CALORIMETRIC one, `calorimetric.dissolutionEnthalpy`.
    `equilibrium.dH` is the slope of K(T) in the speciation and is not read
    here.  A record with no `logK25` has an H and no S: the entropy is
    refused by name, never defaulted.

    The ion sums come from the aqueous-species records (`hfAq`, `sAq`),
    resolved the first time they are asked for.
\*---------------------------------------------------------------------------*/
#pragma once

#include "core/Types.H"

#include <mutex>
#include <optional>
#include <string>
#include <utility>
#include <vector>

namespace Choupo
{

class DissolutionAnchor
{
public:
    //  owner: the component's name; bridge: crystal -> aqueous species.
    DissolutionAnchor(std::string owner, std::string phase,
                      std::vector<std::pair<std::string, scalar>> bridge,
                      scalar dHdiss, std::optional<scalar> logK25);

    const std::string& phase() const { return phase_; }
    const std::vector<std::pair<std::string, scalar>>& bridge() const { return bridge_; }
    scalar dHdiss() const { return dHdiss_; }
    bool   hasEntropy() const { return logK25_.has_value(); }

    scalar h298() const;      // J/mol; refuses by name when an ion has no hfAq
    scalar s298() const;      // J/(mol K); refuses by name without logK25 or sAq

private:
    std::string owner_, phase_;
    std::vector<std::pair<std::string, scalar>> bridge_;
    scalar dHdiss_;
    std::optional<scalar> logK25_;
    mutable std::once_flag hOnce_, sOnce_;
    mutable scalar h298_ = 0.0, s298_ = 0.0;
};

} // namespace Choupo
