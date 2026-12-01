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

#include "GridSweepDriver.H"
#include "ResponseExtractor.H"
#include "SweepPublication.H"
#include "result/ResultEmitter.H"
#include "postProcessing/views/Views.H"

#include "thermo/RecordResolver.H"
#include <algorithm>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <memory>
#include <stdexcept>

namespace Choupo {

namespace {

GridSweepDriver::Axis readAxis(const DictPtr& pd, const char* which)
{
    GridSweepDriver::Axis ax;
    ax.target  = pd->lookupWord("target");
    if (pd->found("values"))
    {
        //  C585 S1b (E40): an explicit list, run in the order written.
        if (pd->found("range") || pd->found("nPoints"))
            throw std::runtime_error(std::string("GridSweepDriver: ") + which
                + " 'values' replaces 'range' and 'nPoints'; declare one or the other");
        ax.vals = pd->lookupList("values");
        if (ax.vals.size() < 2)
            throw std::runtime_error(std::string("GridSweepDriver: ") + which
                + " 'values' needs >= 2 entries");
    }
    else
    {
        auto rng   = pd->lookupList("range");
        if (rng.size() != 2)
            throw std::runtime_error(std::string("GridSweepDriver: ") + which
                + " 'range' needs (min max)");
        const auto n = static_cast<std::size_t>(pd->lookupScalar("nPoints"));
        if (n < 2)
            throw std::runtime_error(std::string("GridSweepDriver: ") + which
                + " nPoints must be >= 2");
        for (std::size_t k = 0; k < n; ++k)
            ax.vals.push_back(rng[0] + (rng[1] - rng[0])
                * static_cast<scalar>(k) / static_cast<scalar>(n - 1));
    }
    ax.min = *std::min_element(ax.vals.begin(), ax.vals.end());
    ax.max = *std::max_element(ax.vals.begin(), ax.vals.end());
    ax.n   = ax.vals.size();
    return ax;
}

} // namespace

GridSweepDriver::GridSweepDriver(const DictPtr& dict)
{
    auto params = dict->lookupDictList("parameters");
    if (params.size() != 2)
        throw std::runtime_error(
            "GridSweepDriver: 'parameters' needs exactly TWO entries "
            "( {target;range;nPoints} {target;range;nPoints} ) --- the two-knob "
            "surface is the cap (3+ is unviewable; use 'sweep' for one knob)");

    a_ = readAxis(params[0], "axis A");
    b_ = readAxis(params[1], "axis B");

    responses_ = dict->lookupWordList("responses");

    if (dict->found("report"))
    {
        auto rd = dict->subDict("report");
        reportFile_ = rd->lookupWordOrDefault("file", "gridsweep_results.csv");
        records::refuseStandardsWrite("gridSweep", "file", reportFile_);
    }
}

int GridSweepDriver::run()
{
    if (!simulator_)
        throw std::runtime_error("GridSweepDriver::run: simulator functor not set");
    if (!flowsheetDict_)
        throw std::runtime_error("GridSweepDriver::run: flowsheetDict not set");

    const std::size_t total = a_.n * b_.n;

    std::cout << "\n========================  Grid Sweep (2-D)  =========================\n"
              << "  Axis A:    " << a_.target
              << "   [" << a_.min << ", " << a_.max << "]  x " << a_.n << "\n"
              << "  Axis B:    " << b_.target
              << "   [" << b_.min << ", " << b_.max << "]  x " << b_.n << "\n"
              << "  Grid:      " << a_.n << " x " << b_.n << " = " << total << " points\n"
              << "  Responses: ";
    for (const auto& r : responses_) std::cout << r << "  ";
    std::cout << "\n  Report:    " << reportFile_
              << "\n=====================================================================\n";

    std::ofstream csv(reportFile_);
    if (!csv)
        throw std::runtime_error("GridSweepDriver: cannot open '" + reportFile_
            + "' for writing");

    csv << "point," << a_.target << "," << b_.target;
    for (const auto& r : responses_) csv << "," << r;
    csv << ",status,reason\n" << std::flush;   // C585 S1a: appended last

    int failures = 0;
    std::vector<bool> okRow(total, false);
    std::vector<std::vector<scalar>> valRow(total);
    std::string failText;
    std::size_t pt = 0;
    SimulationResult representative;   // the converged point nearest the grid middle
    bool             haveRep = false;
    std::size_t      bestDist = 0;
    const std::size_t midPt = total / 2;
    for (std::size_t i = 0; i < a_.n; ++i)
    {
        const scalar va = a_.vals[i];

        for (std::size_t j = 0; j < b_.n; ++j, ++pt)
        {
            const scalar vb = b_.vals[j];

            // Re-parse the template each pass (Dictionary has no deep copy;
            // cases are tiny).  Write BOTH targets, then run.
            auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
            clone->setScalarAtPath(a_.target, va);
            clone->setScalarAtPath(b_.target, vb);

            SimulationResult result;
            bool converged = true;
            failText.clear();
            try { result = simulator_(clone, StreamOverrides{}); }
            catch (const std::exception& e)
            {
                std::cerr << "  [point " << pt << "  A=" << va << " B=" << vb
                          << "]  simulator FAILED: " << e.what() << "\n";
                converged = false;
                failText = std::string("simulator FAILED: ") + e.what();
                ++failures;
            }
            //  An UNCONVERGED simulation is a failed point too (DEV.md 4c
            //  C186, docs/design/a-tear-has-a-pressure.md): read through the
            //  ONE home, named with its coordinates, published as nan.
            if (converged)
            {
                if (const std::string why = simulationFailure(result);
                    !why.empty())
                {
                    std::cerr << "  [point " << pt << "  A=" << va << " B=" << vb
                              << "]  FAILED -- " << why << "\n";
                    converged = false;
                    failText = why;
                    ++failures;
                }
            }

            csv << pt << "," << va << "," << vb;
            if (!converged)
            {
                // Honest hole: emit the row with nan responses, never skip.
                for (std::size_t r = 0; r < responses_.size(); ++r) csv << ",nan";
                valRow[pt].assign(responses_.size(),
                                  std::numeric_limits<scalar>::quiet_NaN());
            }
            else
            {
                for (const auto& key : responses_)
                {
                    scalar v = std::numeric_limits<scalar>::quiet_NaN();
                    try { v = extractResponse(result, key, "GridSweepDriver"); }
                    catch (const std::exception& e)
                    {
                        std::cerr << "  [warning: " << e.what() << "]\n";
                    }
                    csv << "," << v;
                    valRow[pt].push_back(v);
                }
                okRow[pt] = true;
                const std::size_t d = (pt > midPt) ? (pt - midPt) : (midPt - pt);
                if (!haveRep || d < bestDist)
                {
                    representative = result;
                    haveRep = true;
                    bestDist = d;
                }
            }
            if (converged) csv << ",converged,\n";
            else csv << ",failed," << sweepFailureReason(failText) << "\n";
            csv << std::flush;      // a killed run keeps the rows done
        }
    }

    csv.close();
    if (failures > 0 && static_cast<std::size_t>(failures) == total)
        throw std::runtime_error("GridSweepDriver: every one of the "
            + std::to_string(total) + " grid point(s) FAILED (an unconverged"
            " or throwing simulation); no response is reported -- the CSV "
            + reportFile_ + " holds only nan rows");
    std::cout << "\n  Grid sweep complete.  " << (total - static_cast<std::size_t>(failures))
              << "/" << total << " points converged.\n"
              << "  CSV written to: " << reportFile_ << "\n";
    printSweepSummary(std::cout, {a_.target, b_.target}, a_.n, b_.n, okRow,
                      responses_, valRow);
    std::cout << "\n";

    //  E42: the grid's figures, one curve per value of knob A (a default per
    //  response, or the case's own `views` in postDict naming
    //  `op sweep; table points;`), failed points marked.
    if (haveRep)
    {
        try
        {
            const bool declared = postDict_ && (postDict_->found("views")
                                                || postDict_->found("references"));
            views::clearStale();
            auto src = declared ? postDict_
                                : Dictionary::fromString("views ( );", "sweep views");
            views::Reader rd(src, std::vector<std::string>{"sweep"}, "postDict");
            representative.postProcessingBlock = rd.evaluate(
                {gridSweepPublication(responses_, a_.vals, b_.vals, okRow, valRow,
                                      a_.target, b_.target, !declared)}, 1);
        }
        catch (const std::exception& e)
        {
            std::cout << "[gridSweep] the case's `views` were NOT drawn (" << e.what()
                      << ").  A view that names a unit operation draws one pass; a"
                         " sweep draws `op sweep; table points;` views.  Its own"
                         " default figures are drawn instead.\n";
            if (postDict_)
            {
                postDict_->noteForeignBlock("views");
                postDict_->noteForeignBlock("references");
            }
            try
            {
                views::clearStale();
                auto empty = Dictionary::fromString("views ( );", "sweep views");
                views::Reader rd2(empty, std::vector<std::string>{"sweep"}, "postDict");
                representative.postProcessingBlock = rd2.evaluate(
                    {gridSweepPublication(responses_, a_.vals, b_.vals, okRow, valRow,
                                          a_.target, b_.target, true)}, 1);
            }
            catch (const std::exception& e2)
            {
                std::cerr << "[gridSweep] the figures were not drawn: " << e2.what() << "\n";
            }
        }
        emitResultJson(std::cout, representative);
    }

    //  Completed grid = a result; failed points are rows of the table.
    //  (Every point failing throws above.)
    return 0;
}

} // namespace Choupo
