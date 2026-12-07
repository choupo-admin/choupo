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
    Choupo::Mixer

Description
    Adiabatic mixer: combines N inlet streams into one outlet.
       F_out             = Σ_k F_k
       (F·z)_i,out       = Σ_k F_k · z_i,k                (per component)
       z_i,out           = (F·z)_i,out / F_out
       T_out             solved from the energy balance (adiabatic):
                              Σ_k H(inlet_k)  =  H(outlet at T_out)
                         every H priced as the energy report prices it
                         (`flashState::priceState` + `priceSolids`), the
                         outlet RESOLVED at its own (T_out, P_out, z_out) and
                         published with that equilibrium's vapour fraction
                         (2026-10-24); or DECLARED (`operation { T ...; }`),
                         when the duty it implies is published as Q_kW (C74)
                         and the outlet carries the dominant phase's label.
                         Without formation data on every component the
                         sensible H_liquid balance of the dominant phase.

    Receives its inlets from the Flowsheet's `inputs (...)` list,
    materialised in the augmented dict as a list of sub-dicts in the
    field `inputStreams`.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/UnitOperation.H"

#include <map>
#include <memory>
#include <string>

namespace Choupo {

class Mixer : public UnitOperation
{
public:
    Mixer() = default;

    const std::string& type() const override { return type_; }

    int solve(const DictPtr& dict,
              const ThermoPackage& thermo,
              int verbosity) override;

    //  What it accepts (C188 item 5, slice D): declared.
    UnitAcceptance acceptance() const override;

    std::vector<ProcessStream> producedStreams() const override
    {
        return produced_;
    }

    std::map<std::string, scalar> kpis() const override
    {
        return kpis_;
    }

    //  The view the recycle loop reads (C587 S-C1): closed form, kept only
    //  while the flowsheet records its chain-product tear Jacobian.
    std::shared_ptr<const analytic::ChainView> chainView() const override
    {
        return chainView_;
    }

private:
    inline static const std::string type_ = "mixer";
    std::shared_ptr<const analytic::ChainView> chainView_;   // S-C1, kept after solve
    std::vector<ProcessStream>      produced_;
    std::map<std::string, scalar>   kpis_;
};

} // namespace Choupo
