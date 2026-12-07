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
    THE ONE OPTIONS BUILDER OF A COLUMN'S NEWTON (C566 S6c).

    The simultaneous MESH and the full MESH each declared the same box
    ingredients inline: the tolerance, the parallel finite differences, and
    the saturation range of the components fed that bounds every stage
    temperature in [0.5 Tsat,min, 1.2 Tsat,max].  They are built here once;
    each caller still declares its own layout box, globalisation and
    structure, which differ.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "solver/NewtonND.H"
#include "thermo/ThermoPackage.H"

#include <cstddef>
#include <vector>

namespace Choupo::columnLadder {

//  A column Newton's base: tolerance 1e-9, `maxIter`, parallel finite differences
//  (the MESH residual is a pure function, thread-safe).
solver::NDOptions baseNewtonOptions(int maxIter);

//  The coldest and hottest pure saturation temperature at P of the components fed
//  (0, 0 when none has a saturation curve).
struct SaturationRange { scalar tsMin = 0.0; scalar tsMax = 0.0; };

SaturationRange feedSaturationRange(const ThermoPackage& thermo, scalar P, std::size_t N,
                                    std::size_t n, const std::vector<scalar>& Ffeed,
                                    const std::vector<sVector>& zfeed);

} // namespace Choupo::columnLadder
