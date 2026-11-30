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
    Choupo::HeatCapacityModel

Description
    Abstract base for pure-component molar heat capacity Cp(T) [J/(mol·K)].
    Used both for ideal-gas Cp and for liquid Cp (two independent instances
    per component).  Concrete models register via the usual factory.

    Not exercised by the isothermal flash; included now so that adiabatic
    flash, reactors and heat exchangers can use it without a re-design.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "core/Types.H"

#include <functional>
#include <map>
#include <memory>
#include <string>

namespace Choupo {

class HeatCapacityModel
{
public:
    virtual ~HeatCapacityModel() = default;

    // Cp at temperature T [K]   -- units: J/(mol·K)
    virtual scalar Cp(scalar T_K) const = 0;

    // Sensible enthalpy ∫_{Tref}^{T} Cp(T') dT'  -- units: J/mol
    virtual scalar H (scalar T_K, scalar Tref_K) const = 0;

    // Sensible entropy ∫_{Tref}^{T} Cp(T')/T' dT'  -- units: J/(mol·K).
    // Used together with the standard-state s°(298.15) to compute the
    // total absolute entropy at T, which the Gibbs reactor needs.
    virtual scalar S (scalar T_K, scalar Tref_K) const = 0;

    virtual const std::string& modelName() const = 0;

    //  The fit's DECLARED upper temperature [K], or 0 when the record states
    //  none (C377: the electrolyte package asks it, to hand water above the
    //  window to the reference equation).  Default: no window known.
    virtual scalar windowTmax() const { return 0.0; }

    //  Does the law's DECLARED validity window contain [Tlo, Thi]?  (C536:
    //  the 298.15 K liquid bridge is carried from Tb by Kirchhoff only over
    //  heat capacities whose windows cover the whole path, so that the
    //  bridge never integrates an extrapolated law; a law that declares no
    //  window answers false.)  Asks the window only: evaluates nothing,
    //  announces nothing.
    virtual bool windowCovers(scalar /*Tlo*/, scalar /*Thi*/) const
    { return false; }

    using Factory = std::function<std::unique_ptr<HeatCapacityModel>(const DictPtr&)>;
    static void registerModel(const std::string& name, Factory f);
    static std::unique_ptr<HeatCapacityModel> New(const DictPtr& dict);
    static void registerBuiltins();
    //  Is `name` a registered type of this family?  (C398 slice (b): a
    //  record law's name doubles as its type when it names one.)
    static bool hasModel(const std::string& name);

private:
    static std::map<std::string, Factory>& registry();
};

} // namespace Choupo
