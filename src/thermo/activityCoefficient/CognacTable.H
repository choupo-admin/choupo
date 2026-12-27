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
    Choupo::CognacTable

Description
    COGNAC activity coefficients, selected with `model COGNAC;`.  COGNAC
    (Hoffmann, Schmitt, Hasse & Jirasek 2026, arXiv:2610.36440, MIT licence)
    is a graph neural network that gives every atom of a molecule its own size
    parameters R and Q and every pair of atoms its own a, b, c; with each atom
    a group that occurs once, the equations are those of modified UNIFAC
    (Dortmund) without change.  The engine never runs the network: the case
    carries the table the network wrote for its components,
    constant/parameters/COGNAC/table.dat (written by bin/curate/cognac_table.py,
    a curation act), and this class evaluates it with the equations of
    UNIFACDortmund (the same code, not a copy).

    At load it (1) refuses by name a component with no row in the table, with
    the command that writes one; (2) re-evaluates the `checks` the curation
    tool stored (ln gamma and h^E the package computed on the same table) and
    refuses a difference above 1e-8 in ln gamma or 1e-8 relative in h^E; (3)
    announces that the parameters are PREDICTED, by which weights (file and
    sha-256), and for which components.  docs/ai/thermo.md (COGNAC).
\*---------------------------------------------------------------------------*/

#pragma once

#include "UNIFACDortmund.H"

#include <string>
#include <vector>

namespace Choupo {

class CognacTable : public UNIFACDortmund
{
public:
    //  The case's record, constant/parameters/COGNAC/table.dat.
    CognacTable(const DictPtr& dict, const std::vector<std::string>& componentNames);

    //  An explicit record file (the test program).
    CognacTable(const std::string& recordFile, const std::vector<std::string>& componentNames);

    //  h^E = -R T^2 sum_i x_i d ln gamma_i / dT, from the analytic slope
    //  (the combinatorial part does not depend on T).  J/mol.
    scalar excessEnthalpy(scalar T_K, const sVector& x) const override;

    //  The largest differences the load found against the stored checks.
    double checkLnGammaDiff() const { return maxLnGammaDiff_; }
    double checkExcessEnthalpyDiff() const { return maxHeRelDiff_; }

private:
    //  The record's groups restricted to the components of this model, in
    //  the model's order; each atom is its own main group (Psi_kk = 1 only).
    static GroupTable readTable(const std::string& file,
                                const std::vector<std::string>& componentNames);

    double maxLnGammaDiff_ = 0.0, maxHeRelDiff_ = 0.0;
    void verifyAndAnnounce(const std::string& recordFile);
};

} // namespace Choupo
