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

    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
-------------------------------------------------------------------------------
Struct
    Choupo::HeadlinePointer

Description
    ONE OF THE ONE TO FOUR NUMBERS THAT MATTER FOR A UNIT (C736 S1a), as a
    POINTER to what the run published: the unit's own KPI, or a key of one of
    its own outlet streams.  Never a value and never a copy (a column's purity
    is `outlet distillate, x_<lightKey>`, not a KPI that repeats it).  A unit
    builds its pointers AFTER its solve, from what THIS model and path
    published (UnitOperation::headline(), the twin of
    PropertyOperation::headline()).  The words (`key`, and the stream or unit
    the pointer resolves to) are the words a `views` entry of postDict uses.

    `outlet` is the position of the stream in the unit's `outputs ( .. )` list
    (the order of the unit's producedStreams()); `port` is the role of that
    position, in words.
\*---------------------------------------------------------------------------*/

#pragma once

#include <cstddef>
#include <string>
#include <utility>

namespace Choupo {

struct HeadlinePointer
{
    enum class Owner { unitKpi, outlet };
    Owner       owner  = Owner::unitKpi;
    std::size_t outlet = 0;       // Owner::outlet: index into the unit's outputs
    std::string port;             // Owner::outlet: "distillate"
    std::string key;              // a kpis() key, or a stream key (F_mass, x_<c>, ..)
    std::string label;            // the words the summary prints

    static HeadlinePointer ofKpi(std::string key, std::string label)
    { return { Owner::unitKpi, 0, std::string(), std::move(key), std::move(label) }; }
    static HeadlinePointer ofOutlet(std::size_t index, std::string port,
                                    std::string key, std::string label)
    { return { Owner::outlet, index, std::move(port), std::move(key), std::move(label) }; }
};

//  A POINTER RESOLVED against what the run published (views::resolveHeadlines).
//  `value` is a copy of the published original named by `source` and `key`;
//  `published` is false, with its `reason`, where the run did not publish it
//  (a failed run or a variant: the summary then shows "not published").
struct ResolvedHeadline
{
    std::string unit;             // the unit that built the pointer
    std::string label;
    std::string source;           // "unit:<unit>" or "stream:<outlet stream>"
    std::string key;
    std::string publishedUnit;    // the unit the original is published in ("" = none)
    std::size_t rank      = 0;    // position in the unit's headline, from 0
    double      value     = 0.0;
    bool        published = false;
    std::string reason;           // when not published
};

//  The cap on a unit's headline: four items, in the order the unit wants them read.
constexpr std::size_t kMaxHeadline = 4;

}   // namespace Choupo
