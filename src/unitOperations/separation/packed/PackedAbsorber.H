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
    Choupo::PackedAbsorber

Description
    The packed gas-liquid contactor (C715 slice S2b, design Revision 1.2
    sections 1-2): a plug-flow packed bed in which the transferring solutes
    cross two films, isothermal, low flux, molecular package.  ONE unit for
    absorption and stripping: the direction is the sign of each solute's
    flux and is a RESULT, reported per solute.

        inputs  ( gasIn liquidIn );  outputs ( gasOut liquidOut );

    The gas enters the bottom (face M), the liquid the top (face 0).  The
    hardware is the `packing {}` block (a catalogue record or inline), the
    diameter and the bed height; the outlets and the recovery are results.

    Per cell: kG, kL and the effective area from the packing correlation at
    the cell's mean state, ONE evaluation per transferring solute (its own
    gas and liquid diffusivities; the hydraulics are asserted bit-equal across
    the solutes), the interfacial slope m = K from the package's Henry
    surface, then packed::solveSection.  Coefficients and pressures are frozen
    inside each Newton solve and refreshed by outer passes.

    `energy isothermal;` (the default) or `energy adiabatic;` (C715 S3b).
    Adiabatic adds per cell the gas, liquid and interface temperatures and the
    solvent transfer (the packed::solveSection thermal block), on the package's
    H_stream_formation surface; the heat of absorption EMERGES from
    W (Hbar^V - Hbar^L) at the interface and is never added as a source.  It
    is refused with `limit dilute;`, a non-ideal activity model, missing film
    heat-conductivity models, or no carrier gas.  Theory Guide
    sec:packedAbsorberEnergy.

    Assumptions announced in every run (isothermal): isothermal at the mean of the two
    inlet temperatures; the solvent and the carrier gas do not transfer;
    ideal-gas vapour; no chemical reaction in the default interface (see below); liquid-side solute mole fraction
    below 0.10; gas-side drift factor 1/(1 - ytilde) frozen per pass.

    `interface molecularHenry;` (default) or `interface speciatedBulk; solutes
    ( NH3 );` (C715 E0b-1, InterfaceModel.H): the bulk liquid of every cell is
    speciated on the package's reactive network (isothermal, Davies, I < 0.5
    mol/kg) and the physical film carries the FREE species, p* = 101325 a/K,
    enhancement 1 (a lower bound for a reacting liquid).  Theory Guide
    sec:speciatedFilm.  Under it a reactive package is accepted for the volatile
    declared; the default interface still refuses a reaction.

    What is refused, by name: a reaction, a reactive package, a non-ideal
    vapour, no transferring solute, a liquid solute above 0.10, a gas whose
    transferring fraction exceeds 0.5, a flooded bed, a liquid inlet below
    the bed's top pressure, a missing transport property, a non-finite or
    non-positive K, segments below 10 or odd, a discretisation error above 1 %.
\*---------------------------------------------------------------------------*/

#pragma once

#include "unitOperations/UnitOperation.H"

#include <map>

namespace Choupo {

class PackedAbsorber : public UnitOperation
{
public:
    const std::string& type() const override { return type_; }

    int solve(const DictPtr& dict,
              const ThermoPackage& thermo,
              int verbosity) override;

    std::vector<ProcessStream>    producedStreams() const override { return produced_; }
    std::map<std::string, scalar> kpis()            const override { return kpis_; }

    //  THE HEADLINE (C736 S1a): for each transferring solute the recovery the
    //  unit already publishes (`recovery_<solute>`, never a second copy) and its
    //  H_OG, then the bed's largest flood fraction.  Read from the keys the
    //  solve published, so a solute with no inlet flow (no recovery) is left out.
    std::vector<HeadlinePointer> headline() const override;
    std::optional<UnitProfile>    profile()         const override { return profile_; }

    UnitAcceptance acceptance() const override;

private:
    int solveResolved(const DictPtr& dict, const ThermoPackage& thermo, int verbosity);

    inline static const std::string type_ = "packedAbsorber";
    std::vector<ProcessStream>       produced_;
    std::map<std::string, scalar>    kpis_;
    std::optional<UnitProfile>       profile_;
};

} // namespace Choupo
