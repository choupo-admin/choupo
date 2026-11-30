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

#pragma once

//  The grade of a fit from its largest relative error, in per cent:
//  clean <= c < warning <= w < severe <= s < refused, with ( c w s ) the
//  case's own `grade { limits_pct ( c w s ); }`.  ONE home, shared by
//  electrolyteFit and electrolyteMixingFit.

#include "core/Types.H"

#include <stdexcept>
#include <string>

namespace Choupo
{
namespace fitGrade
{

inline int gradeOf(scalar maxPct, const sVector& lim)
{
    if (maxPct <= lim[0]) return 0;
    if (maxPct <= lim[1]) return 1;
    if (maxPct <= lim[2]) return 2;
    return 3;
}

inline const char* gradeWord(int g)
{
    static const char* w[] = { "clean", "warning", "severe", "refused" };
    return w[g];
}

inline void requireLimits(const sVector& lim, const std::string& op)
{
    if (lim.size() != 3 || !(lim[0] > 0 && lim[0] < lim[1] && lim[1] < lim[2]))
        throw std::runtime_error(op + ": `grade { limits_pct ( c w s ); }`"
            " needs three increasing positive numbers (the upper limits of"
            " clean, warning and severe, in per cent).");
}

} // namespace fitGrade
} // namespace Choupo
