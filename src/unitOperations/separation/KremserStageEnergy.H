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
Description
    ONE home for the stage energy rows of the Kremser columns (C707 S2).

    `Absorber` and `Stripper` close the first law of every stage on the SAME
    surface the energy report prices: the stage's liquid and vapour leave at
    the stage temperature, each priced by `ThermoPackage::H_stream_formation`
    (the elements datum, the species' own heat capacity, and for a Henry
    solute the heat of solution inside the liquid enthalpy, C707 S1).  Until
    C707 these columns solved a lumped-Cp tridiagonal of their own
    (solvent Cp for the liquid, feed-gas Cp for the vapour, a source term
    dHdiss per mole transferred), which is not the derivative of that surface
    and left -28 .. +20 kW on the cases.

    Row j (stage 1 = top, N = bottom), in W:

        r_j = L_{j-1} h_L(T_{j-1}, x_{j-1}) + V_{j+1} h_V(T_{j+1}, y_{j+1})
            - L_j h_L(T_j, x_j)             - V_j h_V(T_j, y_j)

    with L_0 the liquid feed, V_{N+1} the gas feed, and the flows and
    compositions of every stage built from the SAME solved solute rows as the
    mass balance, so the stage sum telescopes to the outlet balance.  The
    Newton step keeps the tridiagonal structure: the Jacobian takes
    d h / d T by a one-kelvin difference of the same surface at the stage's
    own composition (not a constant Cp).  The stop is on max |r_j| in W
    against the heat capacity flow of the stage times 1 mK.
\*---------------------------------------------------------------------------*/

#pragma once

#include "thermo/ThermoPackage.H"

#include <algorithm>
#include <cmath>
#include <vector>

namespace Choupo {

struct KremserEnergyFeeds
{
    scalar        L = 0.0, T_L = 0.0;   // liquid feed (enters stage 1)
    scalar        V = 0.0, T_V = 0.0;   // gas feed (enters stage N)
    const sVector* x = nullptr;
    const sVector* y = nullptr;
};

//  Stage flows (mol/s per species and stage; liquid leaves a stage downward,
//  gas upward) in, residual rows and Jacobian band out.  Returns max |r_j|
//  and writes `tol` (the 1 mK equivalent in W) so the caller can stop.
inline scalar kremserStageEnergy(const ThermoPackage&  thermo,
                                 scalar                P,
                                 const std::vector<std::vector<scalar>>& liqMol,
                                 const std::vector<std::vector<scalar>>& gasMol,
                                 const std::vector<scalar>& T,
                                 const KremserEnergyFeeds&  feed,
                                 std::vector<scalar>& r,
                                 std::vector<scalar>& dLow,    // dr_j/dT_{j-1}
                                 std::vector<scalar>& dDiag,   // dr_j/dT_j
                                 std::vector<scalar>& dUp,     // dr_j/dT_{j+1}
                                 scalar&               tol)
{
    const int N = static_cast<int>(T.size());
    const std::size_t n = thermo.n();
    std::vector<scalar> Lj(N, 0.0), Vj(N, 0.0), hL(N), hV(N), cL(N), cV(N);
    std::vector<sVector> xj(N, sVector(n, 0.0)), yj(N, sVector(n, 0.0));
    for (int j = 0; j < N; ++j)
    {
        for (std::size_t i = 0; i < n; ++i) { Lj[j] += liqMol[i][j]; Vj[j] += gasMol[i][j]; }
        for (std::size_t i = 0; i < n; ++i)
        {
            xj[j][i] = (Lj[j] > 0.0) ? liqMol[i][j] / Lj[j] : 0.0;
            yj[j][i] = (Vj[j] > 0.0) ? gasMol[i][j] / Vj[j] : 0.0;
        }
        const scalar dT = 1.0;
        if (Lj[j] > 0.0)
        {
            hL[j] = thermo.H_stream_formation(T[j], P, 0.0, xj[j]);
            cL[j] = thermo.H_stream_formation(T[j] + dT, P, 0.0, xj[j]) - hL[j];
        }
        else { hL[j] = 0.0; cL[j] = 0.0; }
        if (Vj[j] > 0.0)
        {
            hV[j] = thermo.H_stream_formation(T[j], P, 1.0, yj[j]);
            cV[j] = thermo.H_stream_formation(T[j] + dT, P, 1.0, yj[j]) - hV[j];
        }
        else { hV[j] = 0.0; cV[j] = 0.0; }
    }
    const scalar hLfeed = thermo.H_stream_formation(feed.T_L, P, 0.0, *feed.x);
    const scalar hVfeed = thermo.H_stream_formation(feed.T_V, P, 1.0, *feed.y);

    r.assign(N, 0.0); dLow.assign(N, 0.0); dDiag.assign(N, 0.0); dUp.assign(N, 0.0);
    scalar rmax = 0.0, cap = 0.0;
    for (int j = 0; j < N; ++j)
    {
        const scalar in_L = (j == 0)     ? feed.L * hLfeed : Lj[j - 1] * hL[j - 1];
        const scalar in_V = (j == N - 1) ? feed.V * hVfeed : Vj[j + 1] * hV[j + 1];
        r[j]     = in_L + in_V - Lj[j] * hL[j] - Vj[j] * hV[j];
        dDiag[j] = -(Lj[j] * cL[j] + Vj[j] * cV[j]);
        if (j > 0)     dLow[j] = Lj[j - 1] * cL[j - 1];
        if (j < N - 1) dUp[j]  = Vj[j + 1] * cV[j + 1];
        rmax = std::max(rmax, std::abs(r[j]));
        cap  = std::max(cap, -dDiag[j]);
    }
    tol = 1.0e-3 * cap;
    return rmax;
}

} // namespace Choupo
