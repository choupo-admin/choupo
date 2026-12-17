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
    Choupo::FreezePath

Description
    THE FREEZE PATH (low-T slice L3, design D7): an aqueous solution cooled
    along a temperature grid, with ICE withdrawn from the speciation as the
    water activity reaches ice's.  The inner problem is the ordinary
    SpeciationSolver (any activity model, the catalogue's or a Pitzer set's
    network, the admitted solids through the SolidEquilibriumService door) at
    molality n_j / W.  The OUTER unknown is ln W, the kg of LIQUID water per
    kg of feed water, solved by Brent and seeded from the previous
    temperature.  Ice is present exactly when

        ln a_w(W, T) = ln a_w,ice(T) = ln( f_ice(T) / Psat,liq(T) ),

    the right side from an actual SolidPhase(water) -- Murphy & Koop 2005 by
    default -- so the freeze path and `freezingPoint` share ONE ice.  Ice is
    never an inner mineral: the speciation Newton every case uses is not
    touched, and a run without ice is a plain speciation.

    Water balance:   W + ice + hydrate water = feed water   (to 1e-10 rel.)
    where hydrate water = W * M_w * Sum_p nuWater_p n_p.  With hydrates and
    no ice, W solves g(W) = W (1 + M_w Sum nu_p n_p(W)) = W_feed.

    Guards (D7):
      (a) INVARIANT POINT -- at a eutectic a_w is flat in W (ice and a salt
          fix the liquid), so a T-march cannot cross it.  When the downward
          W-bracket finds a_w flat above a_w,ice with a solid saturated, the
          path locates T_e by bisection on T, reports the jump (the liquid
          vanishes at T_e) and ENDS there.
      (b) ICE ABSENT WITH HYDRATES -- g(W) must increase with W; at every
          point with a hydrate formed its slope is checked and a
          non-monotone g is refused by name.
      (c) `crystallization equilibrium | fractional;` -- fractional removes
          every solid (ice included) at each step, so the answer depends on
          the step: the run repeats the path at half the step and prints the
          difference.
      (d) `suppress ( ... );` -- minerals kept out of the solid set; the SI of
          each is printed whenever it is above zero (a supersaturation the
          path holds by declaration).

    Dictionary form:
        {
            name      freeze;
            type      freezePath;
            totals    { Na 0.5 mol/kg; Cl 0.5 mol/kg; }     // speciate grammar
            pH        solve;
            temperature { from 273.15; to 253.15; n 40; }   // [K]
            equilibrate { minerals ( halite ); }            // optional
            suppress  ( hydrohalite );                       // optional
            crystallization equilibrium;                     // or fractional
            output    { file freeze.csv; }
        }
\*---------------------------------------------------------------------------*/

#pragma once

#include "PropertyOperation.H"

#include <map>
#include <string>

namespace Choupo {

class FreezePath : public PropertyOperation
{
public:
    const std::string& type() const override
    { static const std::string t = "freezePath"; return t; }

    int run(const DictPtr& dict, const ThermoPackage& thermo,
            int verbosity) override;

    std::map<std::string, scalar> diagnostics() const override
    { return diag_; }

private:
    std::map<std::string, scalar> diag_;
};

} // namespace Choupo
