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
    Choupo::RobieHemingwayCp

Description
    The heat capacity of a mineral in the form Robie & Hemingway tabulate
    (U.S. Geological Survey Bulletin 2131, 1995, "Coefficients for heat
    capacity equations", A1..A5 in the columns' own order):

        Cp(T) = A1 + A2 T + A3 T^-2 + A4 T^-0.5 + A5 T^2      [J/(mol K)]

    The record holds the published coefficients.  A polynomial in T cannot
    hold the T^-2 and T^-0.5 terms, and refitting them would store an
    approximation to somebody else's correlation with the original discarded.
    All five coefficients are required; a blank column of the table is 0.

    H and S are the closed-form integrals.  With r = Tref:

        H = A1 (T - r) + A2/2 (T^2 - r^2) - A3 (1/T - 1/r)
            + 2 A4 (T^0.5 - r^0.5) + A5/3 (T^3 - r^3)
        S = A1 ln(T/r) + A2 (T - r) - A3/2 (T^-2 - r^-2)
            - 2 A4 (T^-0.5 - r^-0.5) + A5/2 (T^2 - r^2)

SourceFiles
    RobieHemingwayCp.cpp

\*---------------------------------------------------------------------------*/

#pragma once

#include "core/DeferredNotes.H"

#include "HeatCapacityModel.H"

#include <string>

namespace Choupo {

class RobieHemingwayCp : public HeatCapacityModel
{
public:
    explicit RobieHemingwayCp(const DictPtr& dict);

    scalar Cp(scalar T) const override;
    scalar H (scalar T, scalar Tref) const override;
    scalar S (scalar T, scalar Tref) const override;
    const std::string& modelName() const override { return name_; }
    scalar windowTmax() const override { return Tmax_; }

private:
    void noteRange(scalar T) const;      // announced outside Trange, never refused
    static void requirePositive(scalar T);

    scalar A1_ = 0, A2_ = 0, A3_ = 0, A4_ = 0, A5_ = 0;
    scalar Tmin_ = 0.0, Tmax_ = 0.0;
    deferred::OnceFlag announcedOutside_;
    std::string owner_;
    std::string name_ = "robieHemingway";
};

} // namespace Choupo
