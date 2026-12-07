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
Namespace
    Choupo::columnLayout

Description
    WHERE EVERY UNKNOWN AND EVERY ROW OF A COLUMN'S NEWTON SITS (C566 S5).

    The unknown vector of the simultaneous MESH is

        N stage blocks | extents | D | decanter

    a stage block being
        cmo   (n)   : x_0..x_{n-2} | T
        full  (n+2) : x_0..x_{n-2} | T | V | L
    and, padded for `liquidPhases two;` (n more per block):
        ...base block | xII_0..xII_{n-2} | beta
    The tail holds, in this order: the nExtents equilibrium-form reaction
    extents (none for a kinetic reaction: its extent is computed), the
    distillate rate D (full MESH with a boil-up or bottoms-rate specification)
    and the decanter's 2n unknowns [R, w, x_org, x_aq].  The rows follow the
    same positions: stage rows, then the extents' equilibrium rows, the
    distillate balance, the decanter's rows (n iso-activity, n-1 lever, 1 reflux).

    This file is the ONE home of that map: the unpack/pack of a stage block,
    the box and the typical sizes of the Newton, and the names (in the
    column's words) of every row and unknown, read by the diagnosis and by
    the largest-residual print.  It moves no number.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <cstddef>
#include <string>
#include <vector>

namespace Choupo::columnLayout {

struct Layout
{
    enum class Kind { cmo, full } kind = Kind::cmo;
    std::size_t N = 0;                  // stages
    std::size_t n = 0;                  // components
    std::size_t blockSize = 0;          // base unknowns per stage: n (cmo) or n + 2 (full)
    bool        padded = false;         // n more per block: xII and beta (two liquids)
    std::size_t nExtents = 0;           // equilibrium-form reaction extents (0 when kinetic)
    bool        distillateUnknown = false;   // full MESH, boil-up or bottoms-rate spec: D in the tail
    std::size_t nDecanter = 0;          // 2 n when the condenser is a decanter, else 0
    bool        partialCondenser = false;
    int         feedStage = -1;         // first (or only) feed stage, 0-based, -1 unknown
    std::vector<std::string> comp;      // component names

    std::size_t stride() const { return blockSize + (padded ? n : 0); }
    std::size_t extentsOffset() const { return N * stride(); }
    std::size_t distillateOffset() const { return extentsOffset() + nExtents; }
    std::size_t decanterOffset() const
    { return distillateOffset() + ((kind == Kind::full && distillateUnknown) ? 1 : 0); }
    std::size_t size() const { return decanterOffset() + nDecanter; }

    //  Position of unknown (or row) `i` of stage block `j`.
    std::size_t col(std::size_t j, std::size_t i) const { return j * stride() + i; }
    std::size_t row(std::size_t j, std::size_t i) const { return j * stride() + i; }

    //  Stage j's composition (the last fraction by difference) and temperature.
    void unpackStage(const sVector& u, std::size_t j, sVector& x, scalar& T) const;
    //  The same, with the vapour and liquid flows of the full MESH.
    void unpackStage(const sVector& u, std::size_t j, sVector& x, scalar& T,
                     scalar& V, scalar& L) const;
    //  Writes stage j's x_0..x_{n-2} and T into u.
    void packStage(sVector& u, std::size_t j, const sVector& x, scalar T) const;

    //  THE BOX of the bounded Newton.  Fractions in [0, 1]; when `tsMax > 0` the
    //  stage temperature in [min(0.5 tsMin, 0.9 Tref_j), max(1.2 tsMax, 1.1 Tref_j)];
    //  full MESH: V, L >= 0 and, with D in the tail, D >= 0; a decanter's R >= 1e-6,
    //  w in [0,1] and the two layers in [0,1].  `lower`/`upper` are sized to size().
    void box(sVector& lower, sVector& upper, scalar tsMin, scalar tsMax,
             const sVector& Tref) const;
    //  Typical sizes (finite-difference and step scales): fractions 0.1, T 300 K,
    //  extents `flowScale`, the decanter's R max(Rseed, 1), w 0.5, layers 0.1.
    //  `typ` is filled for the cmo kind only (the full MESH sets none).
    void typX(sVector& typ, scalar flowScale, scalar Rseed) const;

    //  Names in the column's words, never as a row number.
    std::string stageWord(std::size_t j) const;
    std::string compName(std::size_t i) const;
    std::string rowName(std::size_t row) const;
    std::string unknownName(std::size_t col) const;
};

} // namespace Choupo::columnLayout
