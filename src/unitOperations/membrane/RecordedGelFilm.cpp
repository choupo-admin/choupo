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
\*---------------------------------------------------------------------------*/

#include "RecordedGelFilm.H"

#include "core/Advisory.H"
#include "core/Dimensions.H"
#include "thermo/membrane/MembraneRegistry.H"
#include "transport/TransportModel.H"

#include <cmath>
#include <iostream>
#include <limits>
#include <memory>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace membrane {

namespace {

//  The block `key` of the record file `membrane` was loaded from, or null.
//  `byName` first: it refuses a fitted record whose fingerprints do not match.
DictPtr recordBlock(const std::string& membrane, const std::string& key)
{
    MembraneRegistry::byName(membrane);
    const std::string path = MembraneRegistry::sourcePath(membrane);
    if (path.empty()) return nullptr;
    auto d = Dictionary::fromFile(path);
    return d->found(key) ? d->subDict(key) : nullptr;
}

void say(const std::string& key, const std::string& kind, const std::string& level,
         const std::string& who, const std::string& line, int verbosity)
{
    if (AdvisoryLog::instance().addAnnouncedOnce(key, kind, level, who, line) && verbosity >= 1)
        std::cout << "  [record] " << who << ": " << line << "\n";
}

} // anonymous namespace

void readLawParameters(TransportModel& law, const DictPtr& operation,
                       const std::string& membrane, const std::string& who,
                       int verbosity)
{
    const bool typed = operation->found("transportParameters");
    const DictPtr gel = law.type() == "gelPolarisation" ? recordBlock(membrane, "gel") : nullptr;
    if (typed && gel && operation->subDict("transportParameters")->found("gel"))
        throw std::runtime_error(who + ": `transportParameters { gel {} }` is written in the"
            " operation AND membrane record '" + membrane + "' carries a `gel {}` -- one gel"
            " concentration, two homes.  Remove the operation's block to use the record's, or"
            " name a membrane record without one.");
    if (typed)
    {
        law.readParameters(operation->subDict("transportParameters"));
        return;
    }
    if (!gel) return;
    auto params = std::make_shared<Dictionary>();
    params->insert("gel", gel);
    law.readParameters(params);
    std::ostringstream o;
    o << "gel solute " << law.gelLimit()->solute << ", c_gel " << law.gelLimit()->c_gel
      << " kg/m3 and the sieving coefficients are read from membrane record '" << membrane << "'";
    say("recordGel:" + who, "provenance", "info", who, o.str(), verbosity);
}

scalar filmCoefficient(const TransportModel& law, const DictPtr& operation,
                       const std::string& membrane, scalar area, scalar T,
                       const std::string& who, int verbosity)
{
    const DictPtr film = law.type() == "gelPolarisation" ? recordBlock(membrane, "film") : nullptr;
    const bool assumed = operation->found("filmTransfer");
    if (operation->found("k_film") || !film)
    {
        if (assumed)
            throw std::runtime_error(who + ": `filmTransfer` says why a bench's film coefficient"
                " holds for this unit, and " + (operation->found("k_film")
                    ? "the operation types its own `k_film`: nothing is transferred."
                    : "membrane record '" + membrane + "' carries no `film {}`: there is"
                      " nothing to transfer.") + "  Remove it.");
        if (!operation->found("k_film")) return std::numeric_limits<scalar>::quiet_NaN();
        const scalar k = operation->lookupScalar("k_film", Dims::massTransferCoeff);
        if (film)
        {
            std::ostringstream o;
            o << "k_film " << k << " m/s is the operation's own; the film of membrane record '"
              << membrane << "' (" << film->lookupScalar("k_film") << " m/s) is NOT read";
            say("recordFilm:" + who, "provenance", "info", who, o.str(), verbosity);
        }
        return k;
    }

    const scalar k      = film->lookupScalar("k_film");
    const scalar aBench = film->lookupScalar("area", Dims::area);
    const scalar tBench = film->lookupScalar("T", Dims::temperature);
    const std::string conditions = film->lookupWord("conditions");
    const bool same = std::abs(area / aBench - 1.0) < 1.0e-6 && std::abs(T - tBench) < 0.5;
    std::ostringstream o;
    o << "k_film " << k << " m/s is read from membrane record '" << membrane
      << "', fitted on " << aBench << " m2 at " << tBench << " K (" << conditions << ")";
    if (!same && !assumed)
        throw std::runtime_error(who + ": " + o.str() + ".  This unit has "
            + [&]{ std::ostringstream u; u << area << " m2 at " << T << " K"; return u.str(); }()
            + ".  A film coefficient belongs to a channel and a flow, not to a membrane: say in"
              " words why it holds here, `filmTransfer \"same channel and crossflow velocity\";`"
              " in `operation {}`, or declare this unit's own `k_film`.");
    if (same)
        say("recordFilm:" + who, "provenance", "info", who, o.str(), verbosity);
    else
    {
        o << " and TRANSFERRED to " << area << " m2 at " << T << " K, "
          << area / aBench << " times the area.  ASSUMPTION of the case: "
          << operation->lookupWord("filmTransfer");
        say("recordFilm:" + who, "assumption", "warning", who, o.str(), verbosity);
    }
    return k;
}

} // namespace membrane
} // namespace Choupo
