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
    reagentDoser (C629 S2b): brings ONE liquid inlet to a target pH by
    dosing a titrant whose flow is the unit's ANSWER.

        outputs  ( adjusted  dose );     supplies ( dose );

    outputs[0] is the dosed stream; outputs[1] is the titrant stream the
    unit computed, which ENTERS the plant (hence `supplies`, the softener's
    form, C500): the plant's mass and element ledgers count it as a feed.

    POLICY ONLY.  The unit decides which inlet, which titrant and the bound.
    The dose is the law's: ThermoPackage::doseReactiveToPH, i.e.
    electrolyte::doseToPH (the root in the dose of the net charge
    Q(x) = kg_water * sum z_i m_i at the IMPOSED pH; Theory Guide
    sec:dose-to-ph).  No chemistry is written here.

    ENERGY AND STATE, the engine's one door.  H_in = priceState(inlet) +
    priceState(titrant at its own T, the process P); the outlet is the
    (P, H) state `flashState::specifiedFlash` returns for the mixed
    material, exactly the calls the adiabatic mixer makes.  The law is
    evaluated at a temperature, so the two are iterated: law at T, flash of
    its answer, law again when the temperature moved more than 1e-3 K.

    WHAT T_out INCLUDES.  This package's liquid enthalpy carries the heat of
    the aqueous reactions (C631: sum of reaction progress times dH_r =
    R T^2 d ln K / dT of the K(T) the law solves with, counted from each
    component's reference form), so T_out is the temperature of the
    NEUTRALISED stream and is a KPI.  The run prints the term's change
    across the unit in kW.  Still NOT in it, and announced by the package:
    the activity coefficients' own enthalpy and the heat of solution of the
    volatile solutes.

    The outlet carries the speciation block of the confirming `pH solve`
    speciation at (T_out, the mixed material): its pH against the target is
    the second route to the same number (`pH_residual`).

    Refused, each naming the remedy: `pH solve;`; `supplies` missing or not
    outputs[1]; a titrant component outside the package or with no bridge
    to the aqueous masters; an inlet that is not all liquid, carries solids
    or no solvent water; an answer whose outlet flashes.  The law refuses
    its own (wrong direction, bound not reached, no equivalents).  An inlet
    already at the target is NOT refused: dose 0, announced.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/UnitOperation.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {

class ReagentDoser : public UnitOperation
{
public:
    ReagentDoser() = default;

    const std::string& type() const override { return type_; }

    int solve(const DictPtr& dict,
              const ThermoPackage& thermo,
              int verbosity) override;

    UnitAcceptance acceptance() const override;

    std::vector<ProcessStream> producedStreams() const override
    {
        return produced_;
    }

    std::map<std::string, scalar> kpis() const override
    {
        return kpis_;
    }

private:
    inline static const std::string type_ = "reagentDoser";
    std::vector<ProcessStream>      produced_;
    std::map<std::string, scalar>   kpis_;
};

} // namespace Choupo
