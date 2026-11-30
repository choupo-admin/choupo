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
    Choupo::IdealSolution

Description
    γ_i = 1 for all components — the Raoult-law limit.
\*---------------------------------------------------------------------------*/

#pragma once

#include "ActivityModel.H"

namespace Choupo {

class IdealSolution : public ActivityModel
{
public:
    explicit IdealSolution(std::size_t n) : n_(n) {}

    std::size_t n() const override { return n_; }

    sVector gamma(scalar /*T_K*/, const sVector& /*x*/) const override
    {
        return sVector(n_, 1.0);
    }

    //  gamma = 1 at every T and x, so every derivative is EXACTLY zero.  Reporting them as
    //  analytic (not the base class's central differences of a constant) is what lets the
    //  column's analytic MESH Jacobian accept an ideal package: the Raoult K = Psat/P has its
    //  whole T-dependence in d ln Psat/dT, which the column adds itself.  The shapes are the
    //  contract of ActivityModel::lnGammaDerivatives: dlng_dn is n*n (row-major M_ik), dlng_dT
    //  is n.
    bool hasAnalyticDerivatives() const override { return true; }
    void lnGammaDerivatives(scalar /*T_K*/, const sVector& /*x*/,
                            sVector& dlng_dn, sVector& dlng_dT) const override
    {
        dlng_dn.assign(n_ * n_, 0.0);
        dlng_dT.assign(n_, 0.0);
    }

    const std::string& modelName() const override { return name_; }

private:
    std::size_t n_;
    inline static const std::string name_ = "ideal";
};

} // namespace Choupo
