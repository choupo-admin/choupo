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

#include "SweepDriver.H"
#include "ResponseExtractor.H"
#include "result/ResultEmitter.H"
#include "postProcessing/PostProcessor.H"
#include "streams/StreamOverrides.H"
#include "postProcessing/views/Views.H"

#include "thermo/RecordResolver.H"
#include <algorithm>
#include <cctype>
#include <cmath>
#include <memory>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <sstream>
#include <stdexcept>

namespace Choupo {


namespace {

//  E42 (C585): the sweep's figures.  The run publishes ONE table, `points`
//  (the knob, each response with nan where the point failed, and per response
//  a `<r>_failed` column that sits at the lowest converged value where the
//  point failed, nan elsewhere, so a failed point is MARKED on the curve and
//  not merely missing).  A view names it `op sweep; table points;`.
std::string wordOf(std::string s)
{
    for (char& c : s)
        if (!(std::isalnum(static_cast<unsigned char>(c)) || c == '_')) c = '_';
    return s;
}

views::Publication sweepPublication(const std::vector<std::string>& responses,
                                    const std::vector<scalar>&      grid,
                                    const std::vector<bool>&        ok,
                                    const std::vector<std::vector<scalar>>& vals,
                                    const std::string&              knob,
                                    bool                            withDefaults)
{
    const scalar nan = std::numeric_limits<scalar>::quiet_NaN();
    views::Publication pub;
    pub.name = "sweep";
    pub.type = "sweep";
    PublishedTable t;
    t.name = "points";
    t.description = "one row per sweep point, in the order run";
    t.columns.push_back({"knob", "-"});
    for (const auto& r : responses) t.columns.push_back({r, "-"});
    for (const auto& r : responses) t.columns.push_back({r + "_failed", "-"});
    std::vector<scalar> floorOf(responses.size(), nan);
    for (std::size_t i = 0; i < responses.size(); ++i)
        for (std::size_t k = 0; k < grid.size(); ++k)
            if (ok[k] && i < vals[k].size() && std::isfinite(vals[k][i])
                && !(floorOf[i] <= vals[k][i]))
                floorOf[i] = vals[k][i];
    for (std::size_t k = 0; k < grid.size(); ++k)
    {
        std::vector<scalar> row{grid[k]};
        for (std::size_t i = 0; i < responses.size(); ++i)
            row.push_back(ok[k] && i < vals[k].size() ? vals[k][i] : nan);
        for (std::size_t i = 0; i < responses.size(); ++i)
            row.push_back(ok[k] ? nan : floorOf[i]);
        t.rows.push_back(row);
    }
    pub.tables.push_back(t);
    if (withDefaults)
        for (const auto& r : responses)
        {
            const std::string w = wordOf(r);
            pub.defaultViews +=
                "{ name " + w + "; type series; op sweep; table points; title \""
                + r + " against " + knob + " (a cross marks a point that failed)\";"
                " xAxis { label \"" + knob + "\"; } yAxis { label \"" + r + "\"; } series ("
                " { name value; label \"" + r + "\"; op sweep; table points; x knob; y " + r
                + "; style lines; }"
                " { name failed; label \"failed point\"; op sweep; table points; x knob; y "
                + r + "_failed; style markers; } ); }\n";
        }
    return pub;
}

} // namespace

SweepDriver::SweepDriver(const DictPtr& dict)
{
    auto pdict = dict->subDict("parameter");
    targetPath_  = pdict->lookupWord("target");
    if (pdict->found("linkedTargets"))
        linkedTargets_ = pdict->lookupWordList("linkedTargets");
    if (pdict->found("values"))
    {
        //  C585 S1b (E40): an explicit list, run in the order written.
        if (pdict->found("range") || pdict->found("nPoints"))
            throw std::runtime_error("SweepDriver: 'values' replaces 'range'"
                " and 'nPoints'; declare one or the other");
        grid_ = pdict->lookupList("values");
        if (grid_.size() < 2)
            throw std::runtime_error("SweepDriver: 'values' needs >= 2 entries");
    }
    else
    {
        auto rng     = pdict->lookupList("range");
        if (rng.size() != 2)
            throw std::runtime_error("SweepDriver: 'range' needs (min max)");
        const auto n = static_cast<std::size_t>(pdict->lookupScalar("nPoints"));
        if (n < 2)
            throw std::runtime_error("SweepDriver: nPoints must be >= 2");
        for (std::size_t k = 0; k < n; ++k)
            grid_.push_back(rng[0] + (rng[1] - rng[0])
                * static_cast<scalar>(k) / static_cast<scalar>(n - 1));
    }
    rangeMin_ = *std::min_element(grid_.begin(), grid_.end());
    rangeMax_ = *std::max_element(grid_.begin(), grid_.end());
    nPoints_  = grid_.size();

    responses_   = dict->lookupWordList("responses");
    constraints_ = parseConstraints(dict, "SweepDriver");

    if (dict->found("report"))
    {
        auto rd = dict->subDict("report");
        reportFile_ = rd->lookupWordOrDefault("file", "sweep_results.csv");
        records::refuseStandardsWrite("sweep", "file", reportFile_);
    }
}

int SweepDriver::run()
{
    if (!simulator_)
        throw std::runtime_error("SweepDriver::run: simulator functor not set");
    if (!flowsheetDict_)
        throw std::runtime_error("SweepDriver::run: flowsheetDict not set");

    std::cout << "\n========================  Sensitivity Sweep  =========================\n"
              << "  Target:    " << targetPath_ << "\n"
              << "  Range:     [" << rangeMin_ << ", " << rangeMax_ << "]\n"
              << "  nPoints:   " << nPoints_ << "\n"
              << "  Responses: ";
    for (const auto& r : responses_) std::cout << r << "  ";
    std::cout << "\n  Report:    " << reportFile_
              << "\n=====================================================================\n";

    // Open CSV early so we know if path is writable.
    std::ofstream csv(reportFile_);
    if (!csv)
        throw std::runtime_error("SweepDriver: cannot open '" + reportFile_
            + "' for writing");

    // Header.  Per constraint (the #103 amendment: value, bound, residual
    // and satisfied, never a global string), then the row verdict.
    csv << "point," << targetPath_;
    for (const auto& r : responses_) csv << "," << r;
    for (const auto& c : constraints_)
        csv << "," << c.path << "_value"
            << "," << c.path << "_" << c.opWord()
            << "," << c.path << "_residual"
            << "," << c.path << "_satisfied";
    if (!constraints_.empty()) csv << ",feasible";
    //  C585 S1a: status and reason are APPENDED, never inserted, so every
    //  existing column keeps its name and place.  No units in the header.
    csv << ",status,reason\n" << std::flush;

    // Echo same header to stdout (formatted)
    std::cout << "\n  " << std::setw(6) << "pt"
              << "  " << std::setw(14) << targetPath_;
    for (const auto& r : responses_)
        std::cout << "  " << std::setw(20) << r;
    std::cout << "\n  " << std::string(6 + 16 + 22 * responses_.size(), '-') << "\n";

    // Capture a representative converged pass to emit as the structured JSON
    // result, so a consumer (the GUI flowsheet, a notebook) gets the stream
    // table for ONE point — without it a swept case shows blank "— K — Pa"
    // nodes even though every point solved.  We pick the converged point
    // closest to the MIDDLE of the range (a typical operating point, not an
    // extreme), the same way DesignSpec/Optimization emit their final pass.
    SimulationResult representative;
    bool             haveRep  = false;
    std::size_t      bestDist = nPoints_;
    const std::size_t midK    = (nPoints_ > 0) ? (nPoints_ - 1) / 2 : 0;

    int failures = 0;
    std::vector<bool> okRow(nPoints_, false);
    std::vector<std::vector<scalar>> valRow(nPoints_);
    std::size_t nFeasible = 0, nInfeasible = 0;
    for (std::size_t k = 0; k < nPoints_; ++k)
    {
        const scalar val = grid_[k];

        // Clone the flowsheetDict via re-parse from its source.  The
        // current Dictionary class does not have a deep-copy operator,
        // so we re-read from disk each pass (cheap; cases are tiny).
        auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
        StreamOverrides ov;
        if (targetPath_.rfind("streams.", 0) == 0)
        {
            // Forum #52/#53: a `streams.` target is the driver's hand on
            // stream STATE -- it goes through the override channel onto the
            // seeded registry (works identically over 0/ and legacy), never
            // through the dict, which a 0/ case ignores.
            //   streams.<name>.molarComposition.<c>  (legacy spelling)
            //   -> override "<name>.moleFraction.<c>"
            ov.set(
                StreamOverrides::fromDictPath(targetPath_), val);
        }
        else
            clone->setScalarAtPath(targetPath_, val);
        for (const auto& lp : linkedTargets_)
            clone->setScalarAtPath(lp, val);        // lockstep, same datum

        SimulationResult result;
        std::string pointFailure;
        try
        {
            result = simulator_(clone, ov);
            //  An UNCONVERGED simulation is a failed point (DEV.md 4c C186,
            //  docs/design/a-tear-has-a-pressure.md): its responses are the
            //  last iterate's, not the plant's, and are published as nan.
            pointFailure = simulationFailure(result);
            if (!pointFailure.empty())
                std::cerr << "  [point " << k << "  " << targetPath_ << " = "
                          << val << "]  FAILED -- " << pointFailure << "\n";
        }
        catch (const std::exception& e)
        {
            pointFailure = std::string("simulator FAILED: ") + e.what();
            std::cerr << "  [point " << k << "  " << val << "]  simulator FAILED: "
                      << e.what() << "\n";
        }
        if (!pointFailure.empty())
        {
            ++failures;
            csv << k << "," << val;
            for (std::size_t i = 0; i < responses_.size(); ++i) csv << ",nan";
            for (std::size_t i = 0; i < constraints_.size(); ++i)
                csv << ",nan,nan,nan,0";
            if (!constraints_.empty()) csv << ",0";
            ++nInfeasible;
            csv << ",failed," << sweepFailureReason(pointFailure) << "\n"
                << std::flush;
            valRow[k].assign(responses_.size(),
                             std::numeric_limits<scalar>::quiet_NaN());
            continue;
        }

        // Run the post-processing chain (sizing -> costing -> economics) on
        // this converged point so a response can read a cost/economics KPI
        // (e.g. economics.IRR).  Without this a sweep cannot SEE cost -- the
        // differentiator.  Mirrors OptimizationDriver's per-evaluation chain.
        // The chain's own console output is silenced across the sweep (one
        // run would otherwise print ~nPoints economics tables); the headline
        // scalars land in result.kpis where extractResponse finds them.  The
        // representative point (captured below) is re-emitted with its log
        // visible at the end.
        if (postDict_ && result.converged)
        {
            //  SUPPRESS THE TABLE, NEVER THE DIAGNOSTIC (AS7).
            //
            //  This used to redirect `cerr` into the sink as well.  The stated
            //  intent -- and it is a good one -- is to stop N repetitions of
            //  the economics table from burying the sweep.  But `cerr` is
            //  where the post-processing chain reports that a unit could not
            //  be sized or costed, and it is the ONLY channel it has (the
            //  passes count their failures and both call sites throw the
            //  count away, which is AS6).
            //
            //  So a sweep could plot NPV against feed rate with half the
            //  curve costed on a DIFFERENT equipment set -- no nan, no flag,
            //  nothing to tell the rows apart.  Silencing the one channel
            //  that says "this point is not comparable" is worse than the
            //  noise it avoided: noise is read and ignored, silence is read
            //  as agreement.
            //
            //  `cout` only.  And the catch below no longer swallows the
            //  reason: an exception here means this point's KPIs are absent,
            //  and the reader is told which point and why.
            std::ostringstream sink;
            auto* coutBuf = std::cout.rdbuf(sink.rdbuf());
            try
            {
                auto chain = PostProcessor::buildChain(postDict_);
                for (auto& pp : chain) PostProcessor::runOrThrow(*pp, result);
            }
            catch (const std::exception& e)
            {
                std::cout.rdbuf(coutBuf);
                std::cerr << "[sweep] post-processing FAILED at this point -- "
                             "its post KPIs are absent (nan), so any curve"
                             " drawn through it is comparing points costed"
                             " differently: " << e.what() << "\n";
            }
            std::cout.rdbuf(coutBuf);
        }

        // Keep the converged point nearest the range middle as the GUI's
        // representative stream snapshot.
        if (result.converged)
        {
            const std::size_t d = (k > midK) ? (k - midK) : (midK - k);
            if (!haveRep || d < bestDist)
            {
                representative = result;
                haveRep        = true;
                bestDist       = d;
            }
        }

        // Extract responses
        std::cout << "  " << std::setw(6) << k
                  << "  " << std::fixed << std::setprecision(6)
                  << std::setw(14) << val;
        csv << k << "," << val;
        okRow[k] = true;
        for (const auto& key : responses_)
        {
            scalar v = std::numeric_limits<scalar>::quiet_NaN();
            try { v = extractResponse(result, key, "SweepDriver"); }
            catch (const std::exception& e)
            {
                std::cerr << "  [warning: " << e.what() << "]\n";
            }
            std::cout << "  " << std::scientific << std::setprecision(5)
                      << std::setw(20) << v;
            csv << "," << v;
            valRow[k].push_back(v);
        }
        // Feasibility map: evaluate + MARK every constraint on this row.
        bool rowFeasible = !constraints_.empty();
        for (const auto& c : constraints_)
        {
            const ConstraintEval e = evaluateConstraint(c, result, "SweepDriver");
            if (e.evaluated)
                csv << "," << e.value << "," << c.rhs << "," << e.residual
                    << "," << (e.satisfied ? 1 : 0);
            else
                csv << ",nan," << c.rhs << ",nan,0";
            if (!e.evaluated || !e.satisfied) rowFeasible = false;
        }
        if (!constraints_.empty())
        {
            csv << "," << (rowFeasible ? 1 : 0);
            std::cout << (rowFeasible ? "   feasible" : "   INFEASIBLE");
            if (rowFeasible) ++nFeasible; else ++nInfeasible;
        }
        std::cout << "\n";
        csv << ",converged,\n" << std::flush;   // row on disk before the next point
    }

    csv.close();
    if (failures > 0 && static_cast<std::size_t>(failures) == nPoints_)
        throw std::runtime_error("SweepDriver: every one of the "
            + std::to_string(nPoints_) + " sweep point(s) FAILED (an"
            " unconverged or throwing simulation); no response is reported --"
            " the CSV " + reportFile_ + " holds only nan rows");
    std::cout << "\n  Sweep complete.  " << (nPoints_ - failures)
              << "/" << nPoints_ << " points converged.\n"
              << "  CSV written to: " << reportFile_ << "\n\n";

    printSweepSummary(std::cout, {targetPath_}, nPoints_, 1, okRow,
                      responses_, valRow);
    std::cout << "\n";

    if (!constraints_.empty())
        std::cout << "  Feasibility map: " << nFeasible << " feasible / "
                  << nInfeasible << " infeasible of " << nPoints_
                  << " points (ALL rows in the CSV -- nothing filtered).\n\n";

    //  E42: the sweep's figures (a default per response, or the case's own
    //  `views` in postDict, which name `op sweep; table points;`).
    if (haveRep)
    {
        try
        {
            const bool declared = postDict_ && (postDict_->found("views")
                                                || postDict_->found("references"));
            views::clearStale();
            std::unique_ptr<views::Reader> rd;
            if (declared)
                rd = std::make_unique<views::Reader>(
                    postDict_, std::vector<std::string>{"sweep"}, "postDict");
            else
            {
                auto empty = Dictionary::fromString("views ( );", "sweep views");
                rd = std::make_unique<views::Reader>(
                    empty, std::vector<std::string>{"sweep"}, "postDict");
            }
            representative.postProcessingBlock = rd->evaluate(
                {sweepPublication(responses_, grid_, okRow, valRow, targetPath_, !declared)},
                1);
        }
        catch (const std::exception& e)
        {
            std::cerr << "[sweep] the figures were not drawn: " << e.what() << "\n";
        }
    }

    // Emit the representative point's structured result so downstream
    // consumers (the GUI) have a stream table to draw the flowsheet with.
    if (haveRep)
    {
        if (!constraints_.empty())
        {
            auto& sk = representative.kpis["sweep"];
            sk["feasible_points"]   = static_cast<scalar>(nFeasible);
            sk["infeasible_points"] = static_cast<scalar>(nInfeasible);
            sk["total_points"]      = static_cast<scalar>(nPoints_);
        }
        emitResultJson(std::cout, representative);
    }

    //  A sweep that COMPLETED has produced its result: failed points are data
    //  in the table and the summary.  (Every point failing throws above.)
    return 0;
}

} // namespace Choupo
