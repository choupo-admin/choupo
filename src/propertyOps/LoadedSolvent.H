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
    Choupo::LoadedSolvent

Description
    A CO2-loaded reactive solvent on the package's own reactive surface: the
    equilibrium CO2 partial pressure over a liquid of given temperature and
    loading, and the differential heat of absorption, each beside the
    measurement the case carries (C715 E4-0f).

    The liquid is the unloaded solvent (absorbent + water at a mass fraction
    of the pair) plus `loading` mol gas per mol absorbent.  The partial
    pressure is the INCIPIENT one the reactive engine publishes
    (ReactiveVLE::solve with subsaturatedProbe: the fully speciated liquid's
    sum of p_i = a_i/K_i), so it is a property of the liquid alone, never of
    a total pressure.  The heat is -(d(N H_liquid)/dn_gas - h_ig,gas) at
    constant T by a central difference of the package's liquid enthalpy.
    Nothing is fitted: both numbers are what the package's set predicts.

    Dictionary form:
        {
            name      jou40;
            type      loadedSolvent;
            solvent   { absorbent monoethanolamine; gas CO2; water water;
                        massFraction 0.30; }     // of absorbent in absorbent+water
            pressure  1 atm;                     // optional probe pressure
            pPoints   ( { name a1; group within; T 313.15 K; loading 0.203;
                          measured 0.00896 kPa; } ... );
            heatPoints( { name h1; T 313.15 K; loading 0.211;
                          measured 85.3 kJ/mol; } ... );
            output    { file jou40.csv; }
        }
    Each pPoint prints model p, ratio model/measured, the deviation, and
    ln ratio; the groups' AAD of ln p is published (AADlnp_<group>).
    Diagnostics: <name>_p_kPa, <name>_ratio, <name>_dlnp, <name>_q_kJmol,
    <name>_qdev_kJmol, AADlnp_<group>, n_<group>, meanLnRatio_<group>.
\*---------------------------------------------------------------------------*/

#pragma once

#include "PropertyOperation.H"

#include <map>
#include <string>

namespace Choupo {

class LoadedSolvent : public PropertyOperation
{
public:
    const std::string& type() const override
    { static const std::string t = "loadedSolvent"; return t; }
    int run(const DictPtr& dict, const ThermoPackage& thermo, int verbosity) override;
    std::map<std::string, scalar> diagnostics() const override { return diag_; }

private:
    std::map<std::string, scalar> diag_;
};

} // namespace Choupo
