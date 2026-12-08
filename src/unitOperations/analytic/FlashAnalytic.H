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
    Choupo::analytic::FlashAnalytic

Description
    The two-phase isothermal flash (vapour-liquid, non-reactive) as an
    analytic unit at a FIXED regime (C587 design B.2, B.5).  PROVISIONAL.

    State      l_i, v_i                     [kmol/s]   (2n)
    Inlet      f_i = F z_i                  [kmol/s]   (n)
    Design     T [K], P [Pa]                           (2)

    Rows (2n, square in State):
        material_i     f_i - l_i - v_i                          = 0
        equilibrium_i  y_i - K_i(T, P, x, y) x_i                = 0
    with x = l / sum(l), y = v / sum(v).  The sum-to-one condition of the
    phases is built in; sum_i of the equilibrium rows is the Rachford-Rice
    condition.

    Outlets (functions, B.2): liquid port (l, T, P) then vapour port
    (v, T, P).  T and P pass through unchanged, so their entries sit on the
    Design columns.

    Derivatives: the Inlet block and the material rows are analytic
    constants; the K-dependent equilibrium rows are central finite
    differences of the package's own Kvec (declared finiteDifference, so the
    sensitivities carry that error: C587 B.3).  The feed's T and P are not
    variables: the split does not read them (only the duty does, and heat
    ports are not implemented by this slice).

    Scales: 1 for the equilibrium rows, the feed total for the material
    rows -- constants of this view; the flash has no Newton of its own on
    these rows.
\*---------------------------------------------------------------------------*/

#pragma once

#include "unitOperations/analytic/AnalyticUnit.H"
#include "unitOperations/flash/IsothermalFlash.H"

namespace Choupo::analytic
{

class FlashAnalytic : public AnalyticUnit
{
public:
    //  `sol` must be a converged VL two-phase solution of `in`.
    FlashAnalytic(const FlashInput& in, const FlashSolution& sol,
                  const ThermoPackage& thermo);

    //  The regime this view can describe; false names the reason.
    static bool describes(const FlashSolution& sol, const FlashOptions& opts,
                          bool reactivePackage, std::string& why);

    const std::vector<Variable>& variables() const override { return vars_; }
    const std::vector<Row>&      rows() const override { return rows_; }
    std::string regime() const override { return regime_; }
    Status residual(const sVector& v, sVector& r) const override;
    Status jacobian(const sVector& v, unsigned blocks,
                    std::vector<Entry>& J) const override;
    Derivative derivativeOf(std::size_t col) const override;
    Status outlet(const sVector& v, sVector& o) const override;
    Status outletJacobian(const sVector& v, std::vector<Entry>& G) const override;
    sVector solvedPoint() const override { return v0_; }
    std::vector<Port> inlets()  const override;
    std::vector<Port> outlets() const override;

    //  Residual evaluations spent so far (finite differences).
    std::size_t residualCalls() const override { return calls_; }

private:
    const ThermoPackage&  thermo_;
    std::size_t           n_;
    std::vector<Variable> vars_;
    std::vector<Row>      rows_;
    std::string           regime_;
    sVector               v0_;
    std::size_t           nActive_ = 0;
    mutable std::size_t   calls_ = 0;
};

} // namespace Choupo::analytic
