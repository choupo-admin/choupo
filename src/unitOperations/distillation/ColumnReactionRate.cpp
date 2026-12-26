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

//  ColumnReactionRate.cpp -- see ColumnReactionRate.H.

#include "unitOperations/distillation/ColumnReactionRate.H"

#include <algorithm>
#include <cmath>

namespace Choupo
{
namespace columnReaction
{

scalar rate(const columnInternal::ColumnReaction& rx, const ThermoPackage& thermo,
            const sVector& xj, scalar Tj, scalar P, const sVector& gam)
{
    const std::size_t n = thermo.n();
    if (rx.kineticExpr)
    {
        //  The law WRITTEN in the case (C233): T, P, x[i] and the activities
        //  a[i] = gamma_i x_i the package prices at this stage.  Returns
        //  kmol/(kg s), numerically mol/(g s) -- the unit the extent multiplies
        //  by the catalyst mass in grams -- or kmol/(m3 s) for a law per liquid
        //  volume (a packed bed): amountPerKmol = 1 asks for kmol, where the
        //  default answers in mol/(m3 s), 1000 times the extent (C677 S1).
        //  A non-finite value (a_MeOH -> 0) throws from the law; the trial
        //  wrapper turns it into an infeasible trial, never a floor.
        sVector act(n, 0.0);
        for (std::size_t i = 0; i < n; ++i) act[i] = gam[i] * xj[i];
        RateState st;
        st.T = Tj; st.P = P; st.x = &xj; st.act = &act; st.amountPerKmol = 1.0;
        return rx.exprLaw->netRate(thermo, st);
    }
    const scalar Rg = 8.314462;
    const scalar kf = rx.kfA * std::exp(-rx.kfEa / (Rg * Tj));
    const scalar kr = rx.krA * std::exp(-rx.krEa / (Rg * Tj));
    scalar af = 1.0, ar = 1.0, sumA = 0.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        scalar a = std::max(gam[i] * xj[i], 0.0);
        if (rx.adsorption) a = rx.Kads[i] * a / thermo.comp(i).MW();   // a'_i
        sumA += a;
        if (rx.order[i] != 0.0) af *= std::pow(a, rx.order[i]);
        if (rx.nu[i]  >  0.0) ar *= std::pow(a, rx.nu[i]);
    }
    scalar r = kf * af - kr * ar;
    // sumA == 0 only when every activity is zero, and then af = ar = 0: the rate is zero.
    if (rx.adsorption) r = (sumA > 0.0) ? r / (sumA * sumA) : 0.0;
    return r;
}

}   // namespace columnReaction
}   // namespace Choupo
