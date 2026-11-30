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
File
    src/thermo/CompanionPackages.H

Description
    A UNIT'S SECOND PROPERTY WORLD, BY NAME.  A unit receives ONE
    ThermoPackage (UnitOperation::solve), the one its streams are priced on.
    A device inside a unit that the case declares on another named variant of
    the property dictionary -- today only the overhead decanter of a
    distillation column, `condenser { type decanter; thermo <variant>; }` --
    is built by the flowsheet before the solve (the same builder, the same
    merge, the same resolved view as a unit's own `thermo <name>;`) and
    handed over here, under the key "<unit>.<device>".  The unit asks for it
    by that key; no entry means the device uses the unit's own package.

    The table holds pointers into the flowsheet's package cache, which lives
    as long as the run.  It is written at wiring time only.
\*---------------------------------------------------------------------------*/

#pragma once

#include <map>
#include <string>

namespace Choupo {

class ThermoPackage;

namespace companionPackages {

struct Entry
{
    const ThermoPackage* package = nullptr;
    std::string          variant;        // the variant's name, for the run's announcement
};

inline std::map<std::string, Entry>& table()
{
    static std::map<std::string, Entry> t;
    return t;
}

inline void declare(const std::string& key, const ThermoPackage& pkg, const std::string& variant)
{
    table()[key] = Entry{ &pkg, variant };
}

//  Null package when the device declared none.
inline Entry find(const std::string& key)
{
    const auto it = table().find(key);
    return it == table().end() ? Entry{} : it->second;
}

} // namespace companionPackages
} // namespace Choupo
