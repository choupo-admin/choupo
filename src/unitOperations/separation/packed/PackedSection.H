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
    Choupo::packed::solveSection

Description
    The packed-section kernel (C715 slice S2a, design Revision 1.2 section
    2.3): pure numerics on per-cell coefficient arrays, no thermodynamics, no
    packing record, no unit.  A section of M cells, gas rising and liquid
    falling in plug flow, n_s transferring solutes, the carrier gas and the
    solvent confined (N = 0).  Cell k = 0 is the TOP; the gas inlet is the
    face below cell M-1, the liquid inlet the face above cell 0.

    Unknowns per cell and solute: the gas component flow leaving upward G, the
    liquid component flow leaving downward L, the cell transfer W (kmol/s,
    positive LIQUID -> GAS, so absorption has W < 0).  Rows (box scheme, the
    average of a cell's inlet and outlet mole fractions):

        G_k - G_{k+1} - W_k                      = 0
        L_k - L_{k-1} + W_k                      = 0
        W_k - A_k Ky (m xbar - ybar)             = 0,
        1/Ky = 1/(ky drift) + m/kx

    The interface is eliminated in closed form (linear equilibrium at fixed T);
    `drift` is the gas-side factor 1/(1 - ytilde_t), supplied by the caller and
    1 under the declared dilute limit.  `dilute = true` freezes the total flows
    at the inlets (y = G_s/G_in, x = L_s/L_in), so the model is exactly linear
    (the external note's test A); `dilute = false` uses the running totals and
    is solved by Newton with the analytic block-tridiagonal Jacobian.
    Stripping is the same equations with the opposite sign of m x - y.
\*---------------------------------------------------------------------------*/

#ifndef Choupo_PackedSection_H
#define Choupo_PackedSection_H

#include <string>
#include <vector>

namespace Choupo
{
namespace packed
{

struct SectionInput
{
    int nCells = 0;
    int nSpecies = 0;
    std::vector<double> gasInlet;      // [s] solute flows entering at the bottom, kmol/s
    std::vector<double> liquidInlet;   // [s] solute flows entering at the top, kmol/s
    double gasInert = 0.0;             // non-transferring gas flow (carrier), kmol/s
    double liquidInert = 0.0;          // non-transferring liquid flow (solvent), kmol/s
    // per cell and species, index k*nSpecies + s
    std::vector<double> area;          // A_k = a_e A_T dz, m2
    std::vector<double> ky, kx;        // kmol/(m2 s)
    std::vector<double> m;             // y* = m x
    std::vector<double> drift;         // 1/(1 - ytilde_t); empty means 1
    bool dilute = true;
    double tol = 1e-12;                // inf-norm of the residual relative to the solute scale
    int maxIter = 60;
};

struct SectionResult
{
    bool converged = false;
    int iterations = 0;                // Newton steps taken
    double residual = 0.0;             // inf-norm of the rows at the answer, kmol/s
    std::string message;
    std::vector<double> G, L, W;       // [k*nSpecies + s]
    std::vector<double> yBar, xBar;    // the box averages used by the rate law
    std::vector<double> yI, xI;        // interface compositions, computed afterwards
};

SectionResult solveSection(const SectionInput& in);

} // namespace packed
} // namespace Choupo

#endif
