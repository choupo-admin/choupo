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
    Choupo::SolventScreen

Description
    Which solvent, for ANY solute of the database: every candidate solvent of
    the catalogue ranked by the Hansen relative energy difference, and the
    blends of two and of three that fall inside the solute's sphere (C766,
    Vitor 2026-12-16; the three-solvent triangle of C533 joins here).

        Ra^2  = 4 (dD - dD,t)^2 + (dP - dP,t)^2 + (dH - dH,t)^2     Hansen 1967 Eq. 8.2
        RED   = Ra / R0                       inside the solubility sphere when < 1
        delta_k,mix = sum_i phi_i delta_k,i   k = D, P, H, volume fractions

    THE POOL.  Default: every catalogue record that carries a MEASURED
    `hansen {}` block (read through the Database's own resolver, case overlays
    first).  `estimated yes;` adds the group-contribution estimates of
    data/groupEstimative/hansenEstimates.csv (tier standards-unmeasured:
    Stefanis-Panayiotou 2008, first order), every such row FLAGGED `estimated`
    in the run, the CSV and the result block -- the two kinds are never mixed
    without a mark.  `solvents ( ... )` replaces the pool by a declared list.

    THE RADIUS.  `R0` (Pa^0.5) declared in the op, else the target record's own
    `hansen.R0`; with neither, the op REFUSES: a cut-off nobody measured is
    not invented, and RED needs it.

    THE BLENDS.  `blends 2;` or `blends 3;` scans every pair (every triple) of
    the pool over the volume-fraction grid of step `step` (default 0.1, every
    fraction at least one step) and keeps, per solvent set, the best point.
    The rule is the volume-fraction average, an approximation printed on every
    run (no excess volume; each solvent keeps its own split).  IS THE BLEND ONE
    LIQUID?  Where every solvent of the set is a component of the case's
    thermophysical system under a non-ideal liquid model, Michelsen's
    tangent-plane test answers per blend (`homogeneous`; a `twoPhase` blend is
    REFUSED and skipped, as hansenMixture refuses it).  Everywhere else the
    word is `notChecked`, and the run names the debt: the catalogue-wide pool
    is not in the case's package, so no activity model was asked.

    Ra is an affinity, not a solubility; the parameters are held at each
    record's Tref and T decides the phase check alone.

SourceFiles
    SolventScreen.cpp

\*---------------------------------------------------------------------------*/

#pragma once

#include "PropertyOperation.H"

#include <map>
#include <string>
#include <utility>
#include <vector>

namespace Choupo {

class SolventScreen : public PropertyOperation
{
public:
    const std::string& type() const override { return type_; }

    int run(const DictPtr& dict,
            const ThermoPackage& thermo,
            int verbosity) override;

    std::map<std::string, scalar> diagnostics() const override { return diag_; }
    std::vector<std::string> headline() const override { return head_; }
    std::pair<std::string, std::string> resultBlock() const override
    { return { "solventScreens", block_ }; }

private:
    std::string type_ = "solventScreen";
    std::map<std::string, scalar> diag_;
    std::vector<std::string> head_;
    std::string block_;
};

} // namespace Choupo
