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
    Choupo::SweepDriver

Description
    1-D sensitivity sweep over one design variable.  Reads:

        type        sweep;
        parameter
        {
            target   units[0].operation.refluxRatio;
            range    ( 1.5  5.0 );
            nPoints  10;            // or:  values ( 6.9 7.0 7.15 7.3 7.5 );
        }
        responses (column01.T_top  column01.T_bottom  column01.V_strip );
        report
        {
            format   csv;
            file     sweep_results.csv;
        }

    For each value in the grid, the driver:
       1. clones the flowsheetDict template;
       2. writes the target path to the new value;
       3. runs the simulator pass;
       4. extracts the requested scalar responses
            (each response is a dotted "unitName.kpiName");
       5. accumulates rows.

    Result is written to a CSV file in the case directory (default
    `sweep_results.csv`) and summarised on stdout.

    2-D and N-D sweeps will arrive once a single 1-D works end-to-end.
\*---------------------------------------------------------------------------*/

#pragma once

#include "ConstraintSpec.H"
#include "OuterDriver.H"

#include <string>
#include <vector>

namespace Choupo {

class SweepDriver : public OuterDriver
{
public:
    explicit SweepDriver(const DictPtr& outerDict);

    const std::string& type() const override { return type_; }
    //  Honoured in `run()`: the chain runs at every CONVERGED point with its
    //  console table silenced (the diagnostics on stderr are not), so a
    //  response can read a cost or economics KPI.
    std::string postDictPolicy() const override
    { return "applied per CONVERGED sweep point (console table silenced,"
             " KPIs land in each point's result); there is no representative"
             " pass"; }
    int                run () override;

private:
    inline static const std::string type_ = "sweep";

    std::string              targetPath_;
    //  Optional LINKED targets: the SAME swept value is written to every
    //  path here after targetPath_ (2026-08-23, for the Bode case: one
    //  frequency datum lives in the drive, its mirror and the measurement
    //  block, and sweeping them apart would measure a mismatch, not a
    //  process).
    std::vector<std::string> linkedTargets_;
    std::vector<scalar>      grid_;     // the values run, in order
    scalar                   rangeMin_ = 0.0;
    scalar                   rangeMax_ = 0.0;
    std::size_t              nPoints_  = 0;
    std::vector<std::string> responses_;
    // Optional FEASIBILITY MAP (forum #102.6/#103): every constraint is
    // EVALUATED and MARKED on every row (value/bound/residual/satisfied
    // columns + a final `feasible`) -- no point is ever filtered or hidden.
    std::vector<ConstraintSpec> constraints_;
    std::string              reportFile_ = "sweep_results.csv";
};

} // namespace Choupo
