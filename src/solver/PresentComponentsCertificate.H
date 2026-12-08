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
Function
    Choupo::solver::certifyPresentLiquidStability

Description
    The stability certificate on the PRESENT components only (C655).
    certifyLiquidStability refuses a feed with a component at z <= 0, but a
    published liquid of a many-component case often has one (a component the
    feed never carried).  That is no loss: a trial composition holding an
    absent component has a tangent-plane distance of +infinity (its
    h_i = ln(z_i gamma_i) is -infinity), so the proof on the reduced simplex
    of the present components IS the proof on the full one.

    The adaptor wraps the model: the reduced vector is padded with zeros to
    the full length, the model's own gamma and interval enclosure of ln gamma
    are evaluated there, and the present components' entries are returned.
    The model is never copied or changed.  A model that cannot enclose its
    ln gamma answers NOT CERTIFIABLE with its own reason, as before.

\*---------------------------------------------------------------------------*/

#pragma once

#include "solver/StabilityCertificate.H"

namespace Choupo::solver {

//  `x` is a liquid composition of the model's full length, summing to 1
//  (entries <= 0 are the absent components).  Fewer than two present
//  components: NOT CERTIFIABLE with that reason.
StabilityCertificate certifyPresentLiquidStability(
    const ActivityModel& model, scalar T_K, scalar P_Pa, const sVector& x,
    const StabilityCertificateOptions& opt = StabilityCertificateOptions());

} // namespace Choupo::solver
