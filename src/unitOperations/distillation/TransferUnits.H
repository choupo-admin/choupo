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
    Choupo::transferUnits

Description
    THE HEIGHT OF A TRANSFER UNIT, OF A THEORETICAL STAGE, AND WHERE THE
    RESISTANCE LIES: the one home of the three relations
        H_OG  = H_G + lambda H_L
        HETP  = H_OG ln(lambda)/(lambda - 1)        (H_OG at lambda = 1)
        share = lambda H_L / H_OG                   (the liquid film's)
    with lambda = m G/L, the stripping factor (Rocha, Bravo and Fair 1996
    Eqs 16-17; the absorption factor is A = 1/lambda).  Read by the packing
    correlations (RBF, Billet-Schultes, Delft), the `rateBased` segment, the
    props operation `packingCorrelation` and the packed absorber.

    BedStages adds a bed cell by cell where lambda is not constant.  One cell
    of dN overall gas-phase transfer units at its own lambda is
        dN_th = dN H_OG/HETP = dN (lambda - 1)/ln(lambda)
    theoretical stages, and the bed's equivalent HETP is its height over
    the sum of them.  At a constant lambda this is the closed form above
    (Kremser) exactly; where lambda varies it is the sum of the closed form
    over slices, not a stage-to-stage construction.  The bed's lambda and its
    liquid share are the means weighted by dN, so H_OG, A and the share speak
    of the same transfer units.

    Pure arithmetic: no thermo, no dictionary.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <cmath>

namespace Choupo {
namespace transferUnits {

struct Heights
{
    scalar HOG = 0.0;           // m
    scalar HETP = 0.0;          // m
    scalar liquidShare = 0.0;   // -, the liquid film's part of H_OG
};

inline Heights heights(scalar HG, scalar HL, scalar lambda)
{
    Heights h;
    h.HOG = HG + lambda * HL;
    h.HETP = (std::fabs(lambda - 1.0) < 1.0e-9) ? h.HOG
           : h.HOG * std::log(lambda) / (lambda - 1.0);
    h.liquidShare = lambda * HL / h.HOG;
    return h;
}

class BedStages
{
public:
    //  One cell: the heights of its two films [m], its lambda and its
    //  overall gas-phase transfer units dN = dy/(y - y*).
    void add(scalar HG, scalar HL, scalar lambda, scalar dN)
    {
        const Heights h = heights(HG, HL, lambda);
        const scalar w = std::fabs(dN);
        sumW_ += w;
        sumShare_ += w * h.liquidShare;
        sumLambda_ += w * lambda;
        sumStages_ += dN * h.HOG / h.HETP;
        if (dN < 0.0) reversed_ = true;
        if (!(lambda > 0.0)) reversed_ = true;
    }
    //  Every cell transfers down its own driving force and some do transfer.
    bool   counts() const { return !reversed_ && sumW_ > 0.0 && sumStages_ > 0.0; }
    bool   any() const { return sumW_ > 0.0; }
    scalar transferUnits() const { return sumW_; }
    scalar stages() const { return sumStages_; }
    scalar lambdaMean() const { return sumLambda_ / sumW_; }
    scalar absorptionFactor() const { return sumW_ / sumLambda_; }
    scalar liquidShare() const { return sumShare_ / sumW_; }
    scalar HETP(scalar bedHeight) const { return bedHeight / sumStages_; }

private:
    scalar sumW_ = 0.0, sumShare_ = 0.0, sumLambda_ = 0.0, sumStages_ = 0.0;
    bool   reversed_ = false;
};

} // namespace transferUnits
} // namespace Choupo
