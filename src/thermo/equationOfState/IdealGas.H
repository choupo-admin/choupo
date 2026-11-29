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
    Choupo::IdealGas

Description
    φ_i = 1, v = R T / P.
\*---------------------------------------------------------------------------*/

#pragma once

#include "EquationOfState.H"
#include "core/Constants.H"

namespace Choupo {

class IdealGas : public EquationOfState
{
public:
    explicit IdealGas(std::size_t n) : n_(n) {}

    std::size_t n() const override { return n_; }

    sVector phi(scalar, scalar, const sVector&) const override
    {
        return sVector(n_, 1.0);
    }

    bool isIdeal() const override { return true; }

    // phi = 1: every derivative of ln phi is zero (exact, not finite-difference).
    bool hasAnalyticPhiDerivatives() const override { return true; }
    void lnPhiDerivatives(scalar, scalar, const sVector&, bool,
                          sVector& dlnphi_dn, sVector& dlnphi_dT,
                          sVector& dlnphi_dP) const override
    {
        dlnphi_dn.assign(n_ * n_, 0.0);
        dlnphi_dT.assign(n_, 0.0);
        dlnphi_dP.assign(n_, 0.0);
    }

    scalar molarVolume(scalar T_K, scalar P_Pa, const sVector&) const override
    {
        // R [J/(mol·K)] · T [K] / P [Pa]  =  v [m³/mol].
        return constant::R * T_K / P_Pa;
    }

    const std::string& modelName() const override { return name_; }

private:
    std::size_t n_;
    inline static const std::string name_ = "idealGas";
};

} // namespace Choupo
