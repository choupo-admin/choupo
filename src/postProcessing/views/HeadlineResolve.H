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
Namespace
    Choupo::views

Description
    THE UNITS' HEADLINE POINTERS, RESOLVED (C736 S1a).  A unit's headline() is
    a list of POINTERS (result/HeadlinePointer.H); this reads each one from
    the publications of the run (`publicationsOfRun`), so the value is a copy
    of the published original and equals it by construction.

    THE RULE (design C736 section 2.2, review S2-1).  A pointer is built by the
    unit from what its model and path published, so one that names nothing
    published is an ENGINE defect, and `refuseUnpublished` (a converged direct
    pass) refuses it by name, listing what the source does publish.  On a
    failed run or a variant the pointer is kept with `published = false` and
    its reason, and nothing throws: the summary shows "not published".
    At most kMaxHeadline items per unit, in the unit's own order.
\*---------------------------------------------------------------------------*/

#pragma once

#include "postProcessing/views/Views.H"
#include "result/SimulationResult.H"

#include <map>
#include <vector>

namespace Choupo {
namespace views {

std::vector<ResolvedHeadline> resolveHeadlines(
    const std::vector<FlatUnit>&                                       topology,
    const std::map<std::string, std::vector<HeadlinePointer>>&        pointers,
    const std::vector<Publication>&                                    publications,
    bool                                                               refuseUnpublished);

//  The same over a SimulationResult (its topology and headlinePointers).
std::vector<ResolvedHeadline> resolveHeadlines(const SimulationResult&         r,
                                               const std::vector<Publication>& publications,
                                               bool refuseUnpublished);

} // namespace views
} // namespace Choupo
