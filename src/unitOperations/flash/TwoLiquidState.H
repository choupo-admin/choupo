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
    A VAPOUR-LIQUID ANSWER WHOSE LIQUID SPLITS IN TWO (BACKLOG C1013).

    The flash behind every stream's own equilibrium (`equilibriumAt`,
    `flashDiscardingSupercriticalSplit`) asks for one vapour and ONE liquid.
    On a package that declares two liquids and a vapour that liquid may not
    exist: at the same (T, P, z) two liquids do, with a different vapour
    beside them.  A unit that ends in that flash then priced its outlet on
    the one-liquid state, and the heat of the split appeared in the NEXT unit
    that asks for three phases (aniline01: 1 332 kW of a 21 832 kW cooler).

    `resolveTwoLiquids` closes it at the flash.  A liquid the tangent-plane
    test finds stable leaves the answer untouched, digit for digit.  Where it
    is unstable, the same search a `phaseSet VLLE` unit runs is asked for the
    true state, and the answer is handed back IN THE VAPOUR-LIQUID FORM every
    reader already understands:

        V_over_F   the vapour fraction of the true (three-phase) state
        y          its vapour
        x          the liquid as a whole, both layers together
        twoLiquids the two layers: composition and amount of each

    so a reader of a vapour fraction reads the right one, and `hOfState` /
    `sOfState` price each layer at its own composition.  The stream carries
    what it carried before: T, P, composition and one vapour fraction.

    AN INVARIANT STATE.  Two components in three phases at a given pressure
    have ONE temperature, and there (T, P, z) does not say how much is vapour.
    The answer switches across it, so a search on enthalpy that lands inside
    the jump has no temperature to return; its caller says so
    (`PhaseChanger`, `Heater`).
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "thermo/ThermoPackage.H"

#include <string>

namespace Choupo {

struct FlashSolution;
struct FlashInput;

//  The two layers of the liquid of a vapour-liquid answer.  Amounts are mole
//  fractions of the FEED, so alpha + beta = 1 - V_over_F.
struct LiquidLayers
{
    scalar  alpha = 0.0, beta = 0.0;
    sVector xAlpha, xBeta;
};

namespace flashState {

//  Does this package declare a vapour and two liquids of one non-reactive
//  activity route?  The only packages the question below is put to.
bool declaresTwoLiquids(const ThermoPackage& thermo);

//  Put `fs`, a converged vapour-liquid answer at `in`, on its true state when
//  its liquid splits.  Returns whether it did.
bool resolveTwoLiquids(FlashSolution& fs, const FlashInput& in,
                       const ThermoPackage& thermo);

//  A search on enthalpy at fixed P stopped at T without closing.  When T is
//  the one temperature at which this stream (two components) has a vapour and
//  two liquids, the sentence that says so, with the vapour fraction on each
//  side; empty otherwise.  (T, P, z) does not fix the state there, so no
//  stream can carry it.
std::string threePhaseLineSentence(const ThermoPackage& thermo, const sVector& z,
                                   scalar T, scalar P);

//  What a unit says of an outlet whose liquid is two layers; empty when one.
std::string twoLayersSentence(const FlashSolution& fs, const ThermoPackage& thermo);

} // namespace flashState
} // namespace Choupo
