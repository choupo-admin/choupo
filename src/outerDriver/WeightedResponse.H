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
Struct
    Choupo::ResponseTerm

Description
    THE one weighted sum of responses of the outer drivers:

        terms ( { kpi <response>; weight <w> [unit]; } ... );

    read by the optimiser's objective (`kind weightedSum;`, C587 S-B4o) and by
    a constraint (`constraints ( { terms ( ... ); atMost 0; } );`, C1012 E5).
    One parser and one sum, so the two blocks cannot drift.

    A term whose response has dimensions (a stream's F, F_mass, m_<c>, T, P)
    needs a weight of the inverse dimensions; a bare number would add unlike
    quantities and is refused (WeightError).
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "core/Dimensions.H"
#include "result/SimulationResult.H"
#include "ResponseExtractor.H"

#include <sstream>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

namespace Choupo {

//  One term: a response (the dotted key every driver reads,
//  ResponseExtractor.H) and its weight.  `weightDims` is what the dictionary
//  declared on the weight (`weight [0 0 1 0 -1] 1;` = s/mol).
struct ResponseTerm
{
    std::string path;
    scalar      weight = 1.0;
    bool        weightHasDims = false;
    Dimensions  weightDims = Dims::dimensionless;
};

//  A weight whose dimensions do not cancel its response's: the declaration is
//  wrong at every point, not one evaluation.
struct WeightError : std::runtime_error { using std::runtime_error::runtime_error; };

//  `where` opens every refusal ("OptimizationDriver: objective weightedSum").
inline std::vector<ResponseTerm> parseResponseTerms(const DictPtr& d, const std::string& where)
{
    if (!d->found("terms") || d->lookupDictList("terms").empty())
        throw std::runtime_error(where +
            " needs a non-empty `terms ( { kpi <response>; weight <w>; } ... );`");
    std::vector<ResponseTerm> out;
    for (const auto& td : d->lookupDictList("terms"))
    {
        ResponseTerm t;
        t.path   = td->lookupWord("kpi");
        t.weight = td->lookupScalar("weight");
        if (td->hasDimensions("weight"))
        {
            t.weightHasDims = true;
            t.weightDims    = td->dimensionsOf("weight");
        }
        for (const auto& o : out)
            if (o.path == t.path)
                throw std::runtime_error(where + " names '" + t.path + "' twice");
        out.push_back(std::move(t));
    }
    return out;
}

//  The sum as it is printed: "weightedSum: 1*a.b + -2*c.d" (canonical SI weights).
inline std::string shownTerms(const std::vector<ResponseTerm>& terms)
{
    std::string shown;
    for (const auto& t : terms)
    {
        if (!shown.empty()) shown += " + ";
        std::ostringstream w; w << t.weight;
        shown += w.str() + "*" + t.path;
    }
    return "weightedSum: " + shown;
}

//  Summed in the order written: one term of weight 1 is bit-equal to the response.
inline scalar weightedResponse(const SimulationResult& r, const std::vector<ResponseTerm>& terms,
                               const std::string& ctx, const std::string& where)
{
    scalar total = 0;
    for (const auto& t : terms)
    {
        scalar v;
        try { v = extractResponse(r, t.path, ctx); }
        catch (const std::exception& e)
        {
            throw std::runtime_error(where + ": term '" + t.path
                + "' is not a response of this run (" + e.what() + ")");
        }
        const Dimensions dv = expectedResponseDimensions(r, t.path);
        if (!dv.isDimensionless()
            && !(t.weightHasDims && t.weightDims == Dims::dimensionless / dv))
            throw WeightError(where + ": term '"
                + t.path + "' is dimensional; its weight must carry"
                " the inverse unit (e.g. `weight [0 0 1 0 -1] 1;` for a molar flow), a bare"
                " number would add unlike quantities");
        total += t.weight * v;
    }
    return total;
}

} // namespace Choupo
