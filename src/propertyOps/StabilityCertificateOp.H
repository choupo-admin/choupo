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
-------------------------------------------------------------------------------
Class
    Choupo::StabilityCertificateOp

Description
    The props operation that EXPOSES the stability certifier (C550 S2b2;
    solver::certifyLiquidStability, Theory Guide
    \\ref{sec:stability-certificate}).  For ONE declared liquid composition at
    (T, P), with the case's activity model, it proves that no trial
    composition lowers the tangent-plane distance below -eps (PROVEN STABLE),
    or exhibits one that does (UNSTABLE, with the point and tm), or says that
    the box budget ran out (UNDECIDED), or refuses a model that has no
    interval enclosure (NOT CERTIFIABLE).  A search (the Michelsen test, the
    flash) that finds nothing proves nothing; this proves, for the model and
    parameters as stored.

        {
            name        stab;
            type        stabilityCertificate;
            state       { T 298.15 K;  P 1 bar;
                          composition { water 0.3; ethanol 0.6; benzene 0.1; } }
            eps         1e-4;        // optional, dimensionless, default 1e-4
            maxBoxes    200000;      // optional, default 200000
        }

    The composition is in MOLES and normalised.  The model is the case's
    first liquid activity model (or the op's own `thermo {}` override).
    An ideal model, or NRTL with ternaryTerms, is REFUSED by name (a non-zero
    exit), never answered with a made-up verdict.

    PUBLISHED: the verdict sentence and the two lines of assumptions on every
    run (the libm assumption among them); diagnostics verdict (0 proven
    stable, 1 unstable, 2 undecided), eps, boxes, boxBudget, unresolved,
    pending, narrowest, lowestBound, and for UNSTABLE tm_lower, tm_upper and
    y_<component>.  "Proven" is for the model and parameters as stored, at
    (T, P): not for the real mixture and not for a unit using the phase.
\*---------------------------------------------------------------------------*/

#pragma once

#include "PropertyOperation.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {

class StabilityCertificateOp : public PropertyOperation
{
public:
    const std::string& type() const override
    { static const std::string t = "stabilityCertificate"; return t; }
    int run(const DictPtr& dict, const ThermoPackage& thermo,
            int verbosity) override;
    std::map<std::string, scalar> diagnostics() const override
    { return diag_; }
    std::vector<std::string> headline() const override
    { return headline_; }
    std::string diagnosticUnit(const std::string& key) const override;

private:
    std::map<std::string, scalar> diag_;
    std::vector<std::string>      headline_;   // derived from what the run published
};

} // namespace Choupo
