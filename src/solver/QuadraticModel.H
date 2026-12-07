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
-------------------------------------------------------------------------------
Namespace
    Choupo::solver

Description
    A quadratic model m(u) = c + g.u + 1/2 u'Hu of a scalar response,
    fitted to points u_k (rows) with values y_k.  Built for the quadratic
    search of MADS (C587 A.5); every rule is Choupo's own (the reference
    derivative-free code's model, Conn & Le Digabel 2013, was NOT read).

      p points, n variables, q = (n+1)(n+2)/2 coefficients.
        p <  n + 1 : no model (kind None).
        n + 1 <= p < q : minimum-Frobenius-norm model through the points
            (kind MFN): H = sum_k lambda_k u_k u_k', the interpolation
            system [K/2 P; P' 0][lambda; (c,g)] = [y; 0], K_ij = (u_i.u_j)^2,
            P rows (1, u_k').
        p >= q : least squares on the monomials by Householder QR (kind LS).
      A system whose smallest pivot is below 1e-10 of the largest is
      refused (kind Degenerate): all integers at the mesh floor, points on
      a line, a repeated point.

    The caller passes coordinates already scaled by the frame (C587 A.5),
    so the pivot test sees the same size for every variable.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <string>
#include <vector>

namespace Choupo::solver {

struct QuadraticModel
{
    enum class Kind { None, Degenerate, MFN, LS } kind = Kind::None;
    std::size_t n = 0;
    scalar  c = 0.0;
    sVector g;                      // n
    std::vector<sVector> H;         // n x n, symmetric
    int     nPoints = 0;
    std::string note;               // why a model was not built

    bool ok() const { return kind == Kind::MFN || kind == Kind::LS; }
    scalar eval(const sVector& u) const;
    std::string label() const;      // "LS 9" | "MFN 4" | "none (...)"
};

//  Fit to the points `U` (each of size n) and the values `y`.
QuadraticModel fitQuadratic(const std::vector<sVector>& U, const sVector& y);

//  Glass-box self-check: an exact quadratic in n = 2 and n = 3 is
//  reproduced by the LS model at 6 random points to 1e-10, and the MFN model
//  reproduces its own data.  Returns the worst error; throws on a miss.
scalar verifyQuadraticModel(int verbosity = 0);

} // namespace Choupo::solver
