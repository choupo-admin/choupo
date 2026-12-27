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
    Choupo::HeatExchanger

Description
    Two-stream heat exchanger, solved by the effectiveness-NTU method ---
    the classic RATING problem: given the hardware (area + overall
    coefficient U), what comes out?

    Hardware-only operation block (the credo): `area` and `U` (plus an
    optional `flow counter|co`).  The outlet temperatures, the duty Q and
    the LMTD are RESULTS, never specs.  "I need T_hot_out = X" is a
    DesignSpec that manipulates `$area` (or `$U`) with a target on this
    unit's T_hot_out KPI.

    This is the TWO-STREAM exchanger (heat moves between two process
    streams); the single-stream `heater` (a furnished duty Q on one
    stream) is a separate, simpler unit.  The split is by the number of
    process streams, not by folklore.

    Method (eps-NTU, sensible heat, no phase change):

        C_h = m_h Cp_h,   C_c = m_c Cp_c        (heat-capacity rates, W/K)
        C_min = min, C_max = max, C_r = C_min/C_max
        NTU   = U A / C_min
        counter:  eps = (1 - e^{-NTU(1-C_r)}) / (1 - C_r e^{-NTU(1-C_r)})
        co:       eps = (1 - e^{-NTU(1+C_r)}) / (1 + C_r)
        Q     = eps C_min (T_h,in - T_c,in)
        T_h,out = T_h,in - Q/C_h,   T_c,out = T_c,in + Q/C_c

    THE OUTLET STATE IS NOT THAT TEMPERATURE.  The two lines above are only
    the initial guess: each outlet is the state whose enthalpy, priced by
    the case's own package, is H_in -+ Q/n -- a bracket walked outward from
    the guess and a bisection, the vapour fraction read at the answer.  A
    PURE stream whose target lies inside its latent jump leaves AT Tsat(P)
    with its quality PINNED (flash/PureSaturationPlateau.H).  An end of the
    bracket the package cannot price (IF97 below its window, for instance)
    is a WALL: it keeps its last finite value and the other end walks on
    (review TD-15, 2026-11-13: a condensing steam fell back to its sensible
    300 K and published a latent heat as its own closure gap).  Only when
    no finite bracket exists, or the package has no enthalpy datum for the
    stream, does the outlet fall back to the eps-NTU temperature -- and
    that is ANNOUNCED in the advisory log, and `H_closure_gap_kW` carries
    the difference.  So the outlet carries the duty the unit computed; the
    duty itself stays the SENSIBLE eps-NTU's (assumption 1), and a side
    that changes phase is announced too.

    ASSUMPTIONS (glass-box --- stated, not hidden):
      1. sensible heat only, no phase change.  Each stream's Cp is held
         constant across the exchanger but is evaluated at that stream's
         own MEAN temperature, in two passes: an inlet-temperature seed,
         then a re-evaluation at 0.5*(T_in + T_out).  (This line said
         "evaluated at the inlet" until 2026-08-31, when an audit read the
         code against it; the eps-NTU lesson had the two-pass mean right
         and this header did not.);
      2. `flow` is a CLOSED set --- `counter`/`countercurrent` (the
         default) or `co`/`cocurrent`/`parallel`; any other word is
         refused by name, with the accepted set in the message.  A silent
         fallback to counter-current, the optimistic arrangement, would
         undersize the exchanger at exit 0.  `passes >= 2` selects the
         1-shell/2N-tube-pass relation;
      3. no heat loss to surroundings (Q_hot = Q_cold).

    Inputs (hot  cold );   outputs (hotOut  coldOut );
\*---------------------------------------------------------------------------*/

#pragma once

#include "unitOperations/UnitOperation.H"

#include <map>

namespace Choupo {

class HeatExchanger : public UnitOperation
{
public:
    const std::string& type() const override { return type_; }

    int solve(const DictPtr& dict,
              const ThermoPackage& thermo,
              int verbosity) override;

    //  What it accepts (C188 item 5, slice D): declared.
    UnitAcceptance acceptance() const override;

    std::vector<ProcessStream>    producedStreams() const override { return produced_; }
    std::map<std::string, scalar> kpis()            const override { return kpis_; }

    std::map<std::string, std::string> kpiUnits() const override
    {
        return { {"Q", "W"}, {"Q_kW", "kW"}, {"LMTD", "K"}, {"NTU", "-"},
                 {"effectiveness", "-"}, {"C_r", "-"}, {"T_hot_in", "K"},
                 {"T_hot_out", "K"}, {"T_cold_in", "K"}, {"T_cold_out", "K"},
                 {"tubeID", "m"}, {"tubeSideInput", "-"} };
    }
    std::optional<UnitProfile>    profile()         const override { return profile_; }

private:
    inline static const std::string type_ = "heatExchanger";
    std::vector<ProcessStream>       produced_;
    std::map<std::string, scalar>    kpis_;
    std::optional<UnitProfile>       profile_;
};

} // namespace Choupo
