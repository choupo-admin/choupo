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
    Choupo::membrane

Description
    THE GEL AND THE FILM A MEMBRANE RECORD CARRIES (C1009 E4).

    A fit of `model gelPolarisation` (propertyOps/FitParametersMembrane.cpp)
    writes, beside the record's water permeability, two blocks:

        gel
        {
            solute    PEG20000;
            c_gel     299.1;            // kg/m3, FITTED
            sieving   { PEG20000 0.0; NaCl 0.99; }
            source    "...";
        }
        film
        {
            k_film      3.4e-6;         // m/s, FITTED
            area        0.036 m2;       // of the bench it was fitted on
            T           298.15 K;
            conditions  "...";          // its channel and its flow, in words
        }

    and this is the one place a unit reads them from.  The record's name is
    already in the unit's `membrane <name>;`, so nothing else selects them: a
    case that writes no `transportParameters {}` gets the record's gel, and one
    that writes no `k_film` gets the record's film.  The registry has checked
    the record's fingerprints before either is read
    (thermo/membrane/FittedRecord.H).

    A FILM COEFFICIENT BELONGS TO A CHANNEL AND A FLOW, not to a membrane.
    Taking one measured on 0.036 m2 to a unit of 5 m2 is an assumption, and the
    case states it in words, `filmTransfer "same channel and crossflow
    velocity";`.  It is required when the unit's area or temperature is not the
    bench's, printed on the run and listed with its announcements.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "core/Types.H"

#include <string>

namespace Choupo {
namespace membrane {

class TransportModel;

//  Hand `law` its parameters: the operation's `transportParameters {}`, or
//  the gel block of the membrane record when the operation writes none.
//  Refuses a gel in both places.
void readLawParameters(TransportModel& law, const DictPtr& operation,
                       const std::string& membrane, const std::string& who,
                       int verbosity);

//  The constant film coefficient [m/s]: the operation's `k_film`, or the
//  record's film.  NaN when neither exists (the caller refuses in its own
//  words).
scalar filmCoefficient(const TransportModel& law, const DictPtr& operation,
                       const std::string& membrane, scalar area, scalar T,
                       const std::string& who, int verbosity);

} // namespace membrane
} // namespace Choupo
