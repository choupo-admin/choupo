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
    Choupo::DeclaredSeparator

Description
    declaredSeparator (C1012 E10): one inlet, two outlets, and one DECLARED
    removal fraction per component.

        outputs   ( treated  removed );
        operation { removal { <component> <fraction>; ... } }

        n_i,removed = r_i n_i,in          0 <= r_i <= 1
        n_i,treated = (1 - r_i) n_i,in
        T, P        = the inlet's, on both outlets

    IT PREDICTS NOTHING, AND SAYS SO.  Every other separator of the engine is
    told its hardware and answers with a split.  This one is told the split:
    it exists for the balance of a plant whose separation is not designed yet
    (the regeneration of a used water, before anyone has chosen between a
    stripper, an adsorber and a biological basin), and its report states that
    the fractions are declared, that no equipment, size or consumption is
    implied and that nothing here shows the separation can be done.

    MASS closes by construction, component by component.  ENERGY closes by a
    NAMED duty: both outlets keep the inlet's T and P, so the heat that holds
    them there,

        Q = H(treated) + H(removed) - H(inlet)     [W, + into the unit],

    is computed on the surface the energy report prices the streams
    (`flashState::priceState`) and published.  It is zero for an ideal liquid
    whose removed part stays liquid; it is a latent heat when the removed part
    is a vapour at that T and P.  It is NOT the energy the separation needs.
    Separating a mixture spends work and the case declares none, so the run's
    second-law ledger (reporting/SecondLawLedger.H) marks this unit VIOLATES,
    truly: T0 times the entropy it is short of is the least power a real
    separation with this split would draw.  The number has its home there; the
    unit's report points to it.

    A component of the package that `removal` does not name leaves whole with
    the treated stream, and the run says which.  Refused by name: a missing or
    empty `removal`, a name that is no component, a fraction outside [0, 1],
    an operation key other than `removal`, any number of outlets but two, an
    inlet that carries solids.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/UnitOperation.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {

class DeclaredSeparator : public UnitOperation
{
public:
    DeclaredSeparator() = default;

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

    std::map<std::string, std::string> kpiUnits() const override;

private:
    inline static const std::string type_ = "declaredSeparator";
    std::vector<ProcessStream>      produced_;
    std::map<std::string, scalar>   kpis_;
};

} // namespace Choupo
