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

//  ColumnReactionRate.H -- the net reaction rate of one stage of a reactive column
//  (C715 R0).  The body of the former `rateAt` lambda of the simultaneous solve, moved
//  verbatim so a packed bed can price the same law; nothing is captured.

#ifndef Choupo_ColumnReactionRate_H
#define Choupo_ColumnReactionRate_H

#include "unitOperations/distillation/ColumnSpec.H"

namespace Choupo
{
namespace columnReaction
{

//  Net rate at liquid composition `x`, temperature `T` [K], pressure `P` [Pa] and
//  activity coefficients `gamma`.  A case-written law returns kmol/(kg s) (numerically
//  mol/(g s)), or kmol/(m3 s) when its basis is a volume (a packed bed); the built-in forward/reverse law (with its adsorption form) the same unit.
//  Throws, as the law does, on a non-finite value of a case-written expression.
scalar rate(const columnInternal::ColumnReaction& rx, const ThermoPackage& thermo,
            const sVector& x, scalar T, scalar P, const sVector& gamma);

}   // namespace columnReaction
}   // namespace Choupo

#endif
