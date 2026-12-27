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
    Choupo::Ejector

Description
    Steam-jet ejector, one stage, one-dimensional, adiabatic: a stream at high
    pressure (the MOTIVE) expands through a nozzle, its jet entrains a stream
    at low pressure (the LOAD, or suction), and the mixed stream is slowed in
    a diffuser, where its velocity becomes pressure.  No shaft, no moving part.

    Three parts, each with a DECLARED efficiency.  Mixing is at constant
    pressure, equal to the suction pressure, with the load at rest before it
    mixes.  Per kilogram (omega = kg of load per kg of motive):

      (1) inlets      h_m, s_m ; h_s, s_s           both all vapour
      (2) nozzle      V_j^2/2 = eta_n [h_m - h(P_s, s_m)]
      (3) mixing      V_x = sqrt(eta_x) V_j / (1 + omega)
      (4) energy      h_0 = (h_m + omega h_s)/(1 + omega) ; h_x = h_0 - V_x^2/2
      (5) diffuser    find P_d :  h(P_d, s_x) = h_x + eta_d V_x^2/2
      (6) discharge   the state (P_d, h_0)
      (7) kinetic energy kept by the mixing  eta_x / (1 + omega)
      (8) zero load   (5) from h_x = h_m - eta_x V_j^2/2 : the highest
                      discharge pressure the declared efficiencies allow

    Every state is the package's homogeneous equilibrium state at (P, S) or
    (P, H), asked of `flashState::specifiedFlash`.  The discharge pressure is
    a RESULT: to ask for one, let a designSpec manipulate the motive flow.

    What it is not: there is no geometry, so there is no off-design curve and
    no critical back pressure; the equations are balances with three declared
    efficiencies, held to no measured ejector (the run says so).

    The throat is the maximum of the mass flux along the motive's isentrope,
    found without a speed of sound, and published twice, each row with its
    model in its name: `_equilibrium` (the vapour condenses as soon as it can)
    and `_dryVapour` (it does not condense at all).  A real nozzle condenses
    late and lies between the two.

    Dictionary form:

        {
            name        stage1;
            type        ejector;
            inputs      ( motiveSteam  load );   // motive first, suction second
            outputs     ( discharge );

            operation
            {
                eta_nozzle     0.95;   // jet kinetic energy / isentropic drop
                eta_mixing     0.85;   // kinetic energy kept / that of
                                       //   momentum-conserving mixing
                eta_diffuser   0.75;   // isentropic rise / kinetic energy in
            }
        }

    No efficiency has a default.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/UnitOperation.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {

class Ejector : public UnitOperation
{
public:
    Ejector() = default;

    const std::string& type() const override { return type_; }

    int solve(const DictPtr& dict,
              const ThermoPackage& thermo,
              int verbosity) override;

    //  What it accepts: a vapour at each of its two ports.
    UnitAcceptance acceptance() const override;

    std::vector<ProcessStream> producedStreams() const override
    {
        return produced_;
    }

    std::map<std::string, scalar> kpis() const override
    {
        return kpis_;
    }

    std::map<std::string, std::string> kpiUnits() const override;

    std::vector<HeadlinePointer> headline() const override;

private:
    inline static const std::string type_ = "ejector";
    std::vector<ProcessStream>      produced_;
    std::map<std::string, scalar>   kpis_;
};

} // namespace Choupo
