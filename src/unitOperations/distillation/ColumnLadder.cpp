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
Namespace
Namespace
    Choupo::columnLadder

Description
    See ColumnLadder.H.
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/ColumnLadder.H"

#include "thermo/SaturationCurves.H"

#include <algorithm>
#include <cstddef>
#include <vector>

namespace Choupo::columnLadder {

solver::NDOptions baseNewtonOptions(int maxIter)
{
    solver::NDOptions o;
    o.tolerance = 1.0e-9;
    o.maxIter   = maxIter;
    o.parallel  = true;
    return o;
}

SaturationRange feedSaturationRange(const ThermoPackage& thermo, scalar P, std::size_t N,
                                    std::size_t n, const std::vector<scalar>& Ffeed,
                                    const std::vector<sVector>& zfeed)
{
    SaturationRange r;
    for (std::size_t i = 0; i < n; ++i)
    {
        bool fed = false;
        for (std::size_t j = 0; j < N && !fed; ++j)
            fed = Ffeed[j] > 0.0 && zfeed[j][i] > 0.0;
        if (!fed) continue;
        const scalar ts = pureSaturationTemperature(thermo, i, P);
        if (!(ts > 0.0)) continue;
        r.tsMin = (r.tsMin > 0.0) ? std::min(r.tsMin, ts) : ts;
        r.tsMax = std::max(r.tsMax, ts);
    }
    return r;
}

} // namespace Choupo::columnLadder
