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
-------------------------------------------------------------------------------
Class
    Choupo::AqueousIonActivity   (property operation `ionActivity`)

Description
    gamma(+-)(m), osmotic coefficient phi(m) and water activity a_w(m) of ONE
    fully dissociated salt, by ANY per-ion aqueous activity model of the
    registry (`davies`, `pitzerHMW`, `edwardsPitzer`, `bromley`), through the
    SAME AqueousActivity::evaluate the speciation kernel calls -- the curve a
    student sees here is the surface a flowsheet will use.  (pitzerActivity is
    the Pitzer SINGLE-SALT kernel with the L_phi enthalpy curves; this one
    asks the per-ion interface.)

        {
            name      gamma_nacl;
            type      ionActivity;
            model     bromley;               // registry name of the model
            cation    Na;   anion Cl;
            temperature 298.15;              // K, optional
            molality  { from 0.1; to 6.0; n 60; }
            validation { dataset "constant/experiments/hamer_wu_1972.dat";
                         series nacl; }      // optional; gamma / phi rows
            output    { file bromley_nacl.csv; }
        }

    CSV columns: m, gamma_pm, phi, a_w.  Diagnostics: gamma_pm_1m, gamma_pm_3m,
    phi_1m, aw_1m, gamma_AAD_pct / phi_AAD_pct (+ counts) when a dataset is
    given, and for `model bromley` the self-test deviations dev_bromley_eq4,
    dev_bromley_eq5, dev_bromley_gibbsDuhem (Bromley::verify).
    For `model extendedUNIQUAC/<set>` (one excess Gibbs function WITH its own
    temperature dependence) the CSV gains Lphi_Jmol, the apparent relative
    molal enthalpy; the diagnostics gain Lphi_1m_Jmol, Lphi_3m_Jmol, the
    self-test dev_euq_DHLL, dev_euq_gibbsDuhem, dev_euq_partialMolar,
    dev_euq_enthalpyFD (ExtendedUNIQUAC::verify), and, when the dataset
    declares `phiLUnit "cal/mol";` (or "J/mol") and carries `phiL` rows,
    Lphi_AAD_abs_Jmol and Lphi_nMeas.
\*---------------------------------------------------------------------------*/

#pragma once

#include "propertyOps/PropertyOperation.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {

class AqueousIonActivity : public PropertyOperation
{
public:
    const std::string& type() const override
    { static const std::string t = "ionActivity"; return t; }

    int run(const DictPtr& dict, const ThermoPackage& thermo, int verbosity) override;

    std::map<std::string, scalar> diagnostics() const override { return diag_; }

    std::vector<std::string> headline() const override
    {
        std::vector<std::string> h;
        for (const char* k : { "gamma_AAD_pct", "phi_AAD_pct" })
            if (diag_.count(k)) h.push_back(k);
        return h;
    }

private:
    std::map<std::string, scalar> diag_;
};

} // namespace Choupo
