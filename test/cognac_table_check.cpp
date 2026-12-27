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
Test
    cognac_table_check -- the engine reproduces the COGNAC package on its tables

    For each record given (test/fixtures/cognac/<mixture>/constant/parameters/COGNAC/
    table.dat, written by bin/curate/cognac_table.py), the model is built from
    the record (`CognacTable`, the UNIFACDortmund equations) and its `checks`
    are re-evaluated: ln gamma and h^E at 5 compositions x 3 temperatures,
    computed by the package's own evaluator of the same table.  Prints the
    largest |d ln gamma| and the largest relative d h^E per record; exit 1 if
    either is above 1e-8 (the load itself refuses above that).

    g++ -std=c++17 -O1 -pthread -I src -I . test/cognac_table_check.cpp \
        -L build/<arch>/ -lchoupo -Wl,-rpath,build/<arch> -o /tmp/cognac_check
    /tmp/cognac_check test/fixtures/cognac/<mixture>/constant/parameters/COGNAC/table.dat
\*---------------------------------------------------------------------------*/

#include "core/Dictionary.H"
#include "thermo/activityCoefficient/CognacTable.H"

#include <cstdio>
#include <exception>
#include <string>
#include <vector>

int main(int argc, char** argv)
{
    using namespace Choupo;
    int bad = 0;
    std::printf("%-70s %6s %14s %14s\n", "record", "comps", "max|dlnGamma|", "max rel dhE");
    for (int a = 1; a < argc; ++a)
    {
        const std::string file = argv[a];
        try
        {
            std::vector<std::string> names;
            for (const auto& c : Dictionary::fromFile(file)->lookupDictList("components"))
                names.push_back(c->lookupWord("name"));
            CognacTable model(file, names);
            const double dl = model.checkLnGammaDiff(), dh = model.checkExcessEnthalpyDiff();
            std::printf("%-70s %6zu %14.3e %14.3e\n", file.c_str(), names.size(), dl, dh);
            if (!(dl <= 1e-8) || !(dh <= 1e-8)) ++bad;
        }
        catch (const std::exception& e)
        {
            std::printf("%s: REFUSED: %s\n", file.c_str(), e.what());
            ++bad;
        }
    }
    return bad ? 1 : 0;
}
