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
    Choupo::LeithLicht

Description
    Leith & Licht (1972) cyclone model --- the "new theoretical approach"
    with turbulent radial back-mixing:

        η(d) = 1 − exp[ −2 (C ψ)^(1/(2n+2)) ]
        ψ    = ρ_p d^2 Q / (18 μ D_c^3)            (inertia / Stokes number)
        n    = 1 − (1 − 0.67 D_c^0.14)(T/283)^0.3  (vortex exponent)

    C is the geometric-configuration constant (dimensionless).  `C <value>;`
    in the operation sets it (what a FitParameters calibration tunes);
    otherwise it is COMPUTED from the declared geometry (all seven lengths,
    `designConstant`); with no geometry declared the Lapple standard design's
    402.9 is used and the run announces it.  d50 is found by bisection on
    η = 0.5 (base default).
\*---------------------------------------------------------------------------*/

#pragma once

#include "CycloneModel.H"

namespace Choupo {

class LeithLicht : public CycloneModel
{
public:
    const std::string& type() const override { return type_; }
    void   readParameters(const DictPtr& oper) override;
    scalar gradeEfficiency(scalar d, const CycloneContext& c) const override;
    std::string assumedDesignConstants(const CycloneContext& c) const override;

    // Leith & Licht (1972) C from the cyclone's seven lengths.
    static scalar designConstant(const CycloneContext& c);
private:
    scalar constantFor(const CycloneContext& c) const;

    inline static const std::string type_ = "LeithLicht";
    static constexpr scalar C_lapple_ = 402.88;   // Lapple standard design
    bool   C_given_ = false;     // `C` declared in the operation
    scalar C_ = C_lapple_;       // geometric configuration constant
};

} // namespace Choupo
