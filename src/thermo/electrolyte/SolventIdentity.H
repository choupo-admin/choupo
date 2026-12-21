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
Struct
    Choupo::electrolyte::SolventIdentity

Description
    THE SOLVENT'S IDENTITY (C1015).  A fact of the solvent's autoprotolysis
    record, never of the code: the record states, in one block,
        solvent { component water; species H2O; lyonium H; lyate OH; }
    -- the component record (components/<component>.dat), the name the
    solvent carries in speciation states, and its own two ions.

    ONE LOADER, SolventIdentity::load(set) (defined in SpeciationSolver.cpp,
    beside the block's one reader): it reads the block from the
    autoprotolysis record of the chemistry the case resolves -- the eNRTL
    set's own records plus the tree records the set admits, or the tree's
    chemistry/ when no set owns the network.  Two callers, never more:
    SpeciationSolver's constructor (before its activity model is built) and
    the package builder (before the reactive engine exists), which hands the
    value down to what it builds (the ThermoPackage; the stream reconciler
    and the units read it from there).  Nobody below re-loads it.

\*---------------------------------------------------------------------------*/

#ifndef Choupo_electrolyte_SolventIdentity_H
#define Choupo_electrolyte_SolventIdentity_H

#include <string>

namespace Choupo {
namespace electrolyte {

struct SolventIdentity
{
    std::string component;                            // components/<component>.dat
    std::string species;                              // its name in a speciation state
    std::string lyonium;                              // its own cation (water: H)
    std::string lyate;                                // its own anion  (water: OH)

    //  The one loader.  `set` names a set-owned network (eNRTL set); empty
    //  means the tree's chemistry/.  Refuses, naming the record, when the
    //  autoprotolysis record states no block, when two records state it
    //  differently, or when a block does not describe its own reaction.
    static SolventIdentity load(const std::string& set = "");
};

} // namespace electrolyte
} // namespace Choupo

#endif
