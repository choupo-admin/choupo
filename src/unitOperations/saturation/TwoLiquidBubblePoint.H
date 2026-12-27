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
    THE BUBBLE POINT OF A LIQUID THAT SPLITS IN TWO (BACKLOG C1078).

    `BubblePoint::compute` and `BubblePoint::pressure` answer the question for
    ONE liquid of composition x.  Where the liquid-phase model predicts a gap
    and x lies inside it, that liquid does not exist: two liquids do, and the
    first bubble leaves both.  The two carry the same activities, so they boil
    against the SAME vapour, and the boiling point is

        sum_i  p_i( x_alpha(T), T ) = P ,      a_i(x_alpha, T) = a_i(x_beta, T)

    a function of P alone: it does not depend on the overall composition
    while x stays between x_alpha and x_beta (F = 0 at fixed P for a binary).
    A fit that scores a measured boiling point inside the gap against the
    metastable single liquid is scoring a state nobody measured.

    HOW.  The one-liquid answer T1 is the caller's.  Then:

      1. THE SCREEN (two components present).  No test is made when both
         infinite-dilution activity coefficients satisfy |ln gamma_inf| <
         `lnGammaInfNoGap`, or when the activity a_1 = x_1 gamma_1 rises
         monotonically over a grid of x_1 at T1 (a liquid with one stable
         phase at every composition: d ln a_1 / d x_1 > 0 everywhere is the
         binary stability condition).  The infinite-dilution values alone do
         not decide beyond that threshold: measured over 10^5 random NRTL and
         UNIQUAC parameter pairs, a gap exists with both |ln gamma_inf| as
         small as 0.65, and with BOTH NEGATIVE (tau of opposite signs).
      2. THE TEST: Michelsen's tangent plane at (T1, x).  A liquid it does not
         prove unstable keeps T1.
      3. THE SPLIT at T: Rachford-Rice and the equal-activity Newton from the
         incipient liquid (LiquidLiquidSplit.H).
      4. THE TEMPERATURE: a secant on  T_bubble(x_alpha(T)) - T = 0.  At fixed
         T (the pressure question) there is nothing to iterate.
      5. x must lie between the two liquids AT THE ANSWER; otherwise it is one
         liquid there and T1 stands.

    WHAT IT DOES NOT DO: a third liquid; a liquid priced on an equation of
    state (no activity model: the one-liquid answer stands, unjudged); a
    reactive package.  `liquids` says which question was answered.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/saturation/BubblePoint.H"

namespace Choupo::twoLiquidBubble {

//  Below this in BOTH |ln gamma_inf| no NRTL or UNIQUAC pair showed a gap (the
//  smallest found was 0.65; the one-parameter Margules model needs 2).
constexpr scalar lnGammaInfNoGap = 0.6;

struct Liquids
{
    bool    two = false;            // the answer is the boiling point of TWO liquids
    sVector xAlpha, xBeta;          // their compositions there (empty when one)
    scalar  betaFraction = 0.0;     // share of x that is the beta liquid
    scalar  oneLiquidValue = 0.0;   // what the single liquid would have given: T [K] or P [Pa]
};

//  The bubble temperature at P [Pa] and the bubble pressure at T [K] of the
//  liquid x, as ONE liquid where it is one and as two where it splits.  The
//  result is BubblePoint's own, y included; `liquids` (may be null) says which.
BubblePoint::Result temperature(const ThermoPackage& thermo, const sVector& x,
                                scalar P, Liquids* liquids = nullptr);
BubblePoint::PressureResult pressure(const ThermoPackage& thermo, const sVector& x,
                                     scalar T, scalar P_start, Liquids* liquids = nullptr);

} // namespace Choupo::twoLiquidBubble
