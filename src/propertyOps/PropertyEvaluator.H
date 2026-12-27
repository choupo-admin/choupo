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
File
    PropertyEvaluator.H

Description
    One-stop evaluator for the property keywords supported by the
    `propertyScan1D` / `propertyScan2D` ops.  Encapsulates the per-point
    lookup so the scan ops share a single property catalogue.

    Supported keywords:

      Single-value:         T   P
      Molar mass:           MW (the state's composition)   MW_<comp> [kg/kmol]
      Pure / mixture VLE:   Psat_<comp>   T_bubble   T_dew
      Fixed-T VLE (P-x-y):  P_bubble [Pa]   y_eqT_<comp>
      Pure liquid:          Cp_liquid_<comp>   rho_liquid_<comp> [kg/m3]
      Liquid (kernel):      rho_liquid_kernel [kg/m3]  (the C378 methods)
      Activity model:       gamma_<comp>
      Ideal-gas mixture:    H_ig   S_ig   Cp_ig
      Real-gas mixture:     Z   v_molar   H_R   S_R   H_real   S_real
      Liquid diffusivity:   D_L_inf_<solute>_in_<solvent>   D_L_effective
                            (the declared quantity, C398 slice (d)) [m2/s]
                            D_L_effective_<c>   D_L_MS_<i>_<j>   (C329 B2a, three
                            or more components: Wilke reduction; Kooijman-Taylor pair)
      Liquid matrices:      Gamma_<i>_<j>   D_L_Fick_<i>_<j>   (props quantities only;
                            the LAST component of the package takes the change)

      Transport groups:     Pr   Sc   Le   nu   alpha of a liquid or a vapour, with
                            rho_vapour and cp per mass, and Re, Pe on a declared
                            `scales {}` (TransportKeys.H has the list)

    A transport key belongs to ONE phase: a vapour key at a state the package
    places in the liquid is refused by name, and the reverse (C742,
    PhasePlacement.H); `state { liquidAt saturation; }` reads the liquid keys
    on the saturated liquid at T whatever the pressure.

    Throws with a clear, student-readable message if the keyword is
    not in the catalogue, or if the state is missing a piece of data
    that the keyword needs (e.g. Psat for a non-volatile component).
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "core/Types.H"
#include "propertyOps/TransportKeys.H"
#include "thermo/transport/WilkeReduction.H"          // C329 B2a (D_G_effective_<c>)
#include "thermo/transport/LiquidDiffusionMatrix.H"    // C329 B2a (Gamma, Fick matrix)
#include <string>

namespace Choupo {

class ThermoPackage;

namespace propertyOps {

//  WHERE A LIQUID KEY IS READ (C742).  `state`: at (T, P), and refused when
//  the package places that state in the vapour.  `saturation`: on the
//  saturated liquid at T whatever P is, because the case declares
//  `state { liquidAt saturation; }` -- the liquid laws read T alone, and a
//  curve over temperature at one low pressure is that liquid's.
enum class LiquidAt { state, saturation };

//  What an operation declares beside (T, P, composition): where the liquid
//  keys are read, and the two scales of the flow the Reynolds and Peclet keys
//  compare the fluid with (TransportKeys.H).
struct Asked
{
    LiquidAt liquidAt = LiquidAt::state;
    Scales   scales;
};

//  Read `state { liquidAt saturation; }` and `scales { velocity; length; }`
//  from an operation's dictionary.
Asked readAsked(const DictPtr& operation);

scalar evaluateProperty(const std::string& propKey,
                        const ThermoPackage& thermo,
                        scalar T_K,
                        scalar P_Pa,
                        const sVector& xLiquid,
                        const Asked& asked = {});

//  THE UNIT OF A CATALOGUE KEYWORD, beside the catalogue that computes it
//  (DEV.md 4c C168): the SI unit evaluateProperty returns the keyword in,
//  "-" for a pure number, empty for a keyword this catalogue does not know
//  (a caller then publishes no unit -- never a guessed one).  A per-component
//  keyword (`Psat_<comp>`) is matched by its prefix alone; whether the
//  component exists is evaluateProperty's question, not this one's.
std::string propertyUnit(const std::string& propKey);

} // namespace propertyOps
} // namespace Choupo
